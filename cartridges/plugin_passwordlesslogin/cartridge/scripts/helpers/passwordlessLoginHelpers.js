'use strict';

/**
 * Parse passwordless login callback post
 * @param {dw.system.Request} req - request object
 * @returns {Object} parsed JSON body
 */
const parsePasswordlessLoginCallback = (req) => {
    const Logger = require('dw/system/Logger');
    if (!req || !req.body) return {};
    var parsedBody = {};
    try {
        parsedBody = JSON.parse(req.body);
    } catch (ex) {
        Logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }
    return parsedBody;
};

/**
 * Checks if the email value entered is correct format
 * @param {string} email - email string to check if valid
 * @returns {boolean} Whether email is valid
 */
const validateEmail = (email) => {
    var regex = /^[\w.%+-]+@[\w.-]+\.[\w]{2,6}$/;
    return regex.test(email);
};

/**
 * Searches customer profiles
 * @param {string} email - email to search profiles for
 * @returns {Object} a plain javascript object of matching profiles and external profile ID, if applicable
 */
const searchProfiles = (email) => {
    const CustomerMgr = require('dw/customer/CustomerMgr');
    const Resource = require('dw/web/Resource');

    const result = [];
    const profiles = CustomerMgr.searchProfiles('email = {0}', null, email).asList().toArray();
    if (profiles.length) {
        for (var i = 0; i < profiles.length; i++) {
            var profile = profiles[i];
            var credentials = profile.getCredentials();
            if (!credentials.isEnabled()) continue; // eslint-disable-line no-continue

            var profileObject = {
                email: email,
                login: credentials.getLogin(),
                externalProfileIds: [],
                oauthProvider: '',
                buttonText: Resource.msg('button.text.login.brand', 'login', null),
                buttonClass: '',
                buttonIcon: ''
            };

            var externalProfiles = profile.getCustomer().getExternalProfiles().toArray();
            if (externalProfiles.length) {
                profileObject.externalProfileIds = externalProfiles.map((extProfile) => String(extProfile.authenticationProviderID).toLowerCase());

                // set button text
                if (profileObject.externalProfileIds.length === 1) {
                    profileObject.oauthProvider = profileObject.externalProfileIds[0];
                    profileObject.buttonText = Resource.msg('button.text.login.' + profileObject.oauthProvider, 'login', null);
                    profileObject.buttonClass = `oauth-${profileObject.oauthProvider}`;
                    profileObject.buttonIcon = Resource.msg('button.icon.' + profileObject.oauthProvider, 'login', null);
                } else {
                    profileObject.buttonText = Resource.msgf('button.text.login.multi', 'login', null, profileObject.externalProfileIds.join(', '));
                }
            }

            result.push(profileObject);
        }
    }

    // updates results so that empty oAuthProvider (ecom login) is first and the IDPs are sorted desc (salesforce, google, facebook)
    result.sort((a, b) => (a.oauthProvider > b.oauthProvider) ? 1 : -1).reverse();
    result.unshift(result.pop()); // move last index to first position

    return result;
};

/**
 * Sends the email with passwordless login instructions
 * @param {string} email - email for passwordless login
 * @param {string} passwordlessToken - password less token
 * @param {Object} passwordlessCustomer - the customer requesting passwordless login
 */
const sendPasswordlessLoginEmail = (email, passwordlessToken, passwordlessCustomer) => {
    const Resource = require('dw/web/Resource');
    const Site = require('dw/system/Site');
    const URLUtils = require('dw/web/URLUtils');
    const emailHelpers = require('*/cartridge/scripts/helpers/emailHelpers');

    var objectForEmail = {
        passwordlessToken: passwordlessToken,
        firstName: passwordlessCustomer ? passwordlessCustomer.profile.firstName : null,
        url: URLUtils.https('PasswordlessLogin-Login', 'token', passwordlessToken),
        passwordlessCustomer: passwordlessCustomer
    };

    var emailObj = {
        to: email,
        subject: Resource.msg('msg.passwordless.login.subject', 'login', null),
        from: Site.current.getCustomPreferenceValue('customerServiceEmail') || 'no-reply@salesforce.com',
        type: emailHelpers.emailTypes.passwordlessLoginToken
    };

    emailHelpers.sendEmail(emailObj, '/account/password/passwordlessLoginEmail', objectForEmail);
};

/**
 * save cookies to HTTP response
 * @param {Array} cookieStrings - array of set-Cookie header strings
 * @param {dw.system.Response} res - response object
 */
const addCookiesToResponse = (cookieStrings, res) => {
    const Cookie = require('dw/web/Cookie');

    cookieStrings.toArray().forEach(function (cookieString) {
        var cookieParts = cookieString.split(';');
        var nameValue = cookieParts.shift().split('=');
        var name = nameValue.shift();
        var value = nameValue.join('=');
        value = decodeURIComponent(value);
        var newCookie = new Cookie(name, value);
        cookieParts.forEach(function (part) {
            var sides = part.split('=');
            var key = sides.shift().trim().toLowerCase();
            value = sides.join('=');
            if (key === 'path') {
                newCookie.setPath(value);
            } else if (key === 'max-age') {
                newCookie.setMaxAge(parseInt(value, 10));
            } else if (key === 'secure') {
                newCookie.setSecure(true);
            } else if (key === 'httponly') {
                newCookie.setHttpOnly(true);
            } else if (key === 'version') {
                newCookie.setVersion(value);
            }
        });
        res.addHttpCookie(newCookie);
    });
};

module.exports = {
    addCookiesToResponse: addCookiesToResponse,
    parsePasswordlessLoginCallback: parsePasswordlessLoginCallback,
    searchProfiles: searchProfiles,
    sendPasswordlessLoginEmail: sendPasswordlessLoginEmail,
    validateEmail: validateEmail
};
