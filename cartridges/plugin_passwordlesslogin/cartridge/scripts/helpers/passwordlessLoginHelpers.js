'use strict';

/* globals response */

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
 * Validates the callback from the passwordless login
 * @param {Object} parsedBody - the parsed request object
 * @param {string} secretKey - a secret key that must be present in the querystring of the request
 * @returns {Object} results object
 */
const validateCallback = (parsedBody, secretKey) => {
    const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');
    const CustomerMgr = require('dw/customer/CustomerMgr');

    const email = parsedBody.email_id || null;
    const login = parsedBody.login_id || null;
    const token = parsedBody.token || null;
    const customerId = parsedBody.customer_id || null;
    const pwdlessCustomer = CustomerMgr.getCustomerByLogin(login);

    // check that secret key is valid
    const isSecretKeyValid = secretKey && decodeURIComponent(secretKey) === scapiConfig.CALLBACK_SECRET_KEY;

    // check that the token contains only digits
    const isTokenValid = token && /^\d+$/.test(token);

    const success = !!(isSecretKeyValid && isTokenValid && email && customerId
        && pwdlessCustomer
        && pwdlessCustomer.profile
        && String(pwdlessCustomer.profile.email).toLowerCase() === String(email).toLowerCase()
        && pwdlessCustomer.ID === customerId);

    return {
        success,
        email,
        token,
        pwdlessCustomer
    };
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
    const restoreDataHelpers = require('*/cartridge/scripts/helpers/restoreDataHelpers');

    var url = URLUtils.https('PasswordlessLogin-Login', 'token', passwordlessToken);
    const savedData = restoreDataHelpers.getSavedData(passwordlessCustomer.profile);
    if (savedData && savedData.usid) {
        url = url.append('usid', savedData.usid);
    }

    var objectForEmail = {
        passwordlessToken: passwordlessToken,
        firstName: passwordlessCustomer ? passwordlessCustomer.profile.firstName : null,
        url: url,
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

/**
 * Creates the cookie
 * @param {string} name - cookie to be created
 * @param {string} value - refresh_token to be set as value
 * @param {string} age - age of the cookie
 * @returns {{dw.web.Cookie}} - new persistent cookie
 */
function createCookie(name, value, age) {
    const Cookie = require('dw/web/Cookie');
    var newCookie = new Cookie(name, value);
    newCookie.setHttpOnly(false); // set as required for PWA hybrid solution
    newCookie.setSecure(true);
    newCookie.setMaxAge(age);
    newCookie.setPath('/');
    return newCookie;
}

/**
 * Retrieves cookie
 * @param {string}name - cookie to retrieve
 * @returns {dw.web.Cookie} retrieved cookie
 */
const getCookie = (name) => {
    var cookie;
    var cookies = request.getHttpCookies();
    var cookieCount = cookies.getCookieCount();
    for (var i = 0; i < cookieCount; i++) {
        if (name === cookies[i].getName()) {
            cookie = cookies[i];
            break;
        }
    }
    return cookie;
};

/**
 * Removes cookie
 * @param {string} name - cookie to be removed
 * @param {dw.system.Response} resp - response object
 */
function removeCookie(name, resp) {
    var cookies = request.getHttpCookies();
    var cookieCount = cookies.getCookieCount();
    for (var i = 0; i < cookieCount; i++) {
        if (name === cookies[i].getName()) {
            var cookie = cookies[i];
            cookie.value = '';
            cookie.setMaxAge(0);
            cookie.setPath('/');
            resp.addHttpCookie(cookie);
            break;
        }
    }
}

/**
 *  Check if the request URI is valid to be considered for guest login or registered user's token refresh
 *  @param {{string}}requestURI - the request URI
 *  @returns {{boolean}} indicating if the request URI is valid for guest login
 */
const isValidRequestURI = (requestURI) => {
    const excludedURIs = require('*/cartridge/scripts/config/SLASConfig').CONTROLLERS_TO_EXCLUDE;
    for (var i = 0; i < excludedURIs.length; i++) {
        if (requestURI.indexOf(excludedURIs[i]) !== -1) {
            return false;
        }
    }
    return true;
};

/**
 * saves session guard and refresh token cookie
 * @param {Object} res - response object
 * @param {string} refreshTokenName - refresh token name
 * @param {string} refreshToken - refresh token value
 */
const saveRefreshCookie = (res, refreshTokenName, refreshToken) => {
    const config = require('*/cartridge/scripts/config/SLASConfig');

    // save the session guard cookie
    res.addHttpCookie(createCookie(config.SESSION_GUARD_COOKIE_NAME, 1, config.SESSION_GUARD_COOKIE_AGE));

    // save updated refresh token
    res.addHttpCookie(createCookie(refreshTokenName, refreshToken, config.REFRESH_TOKEN_COOKIE_AGE));
};

/**
 * exchange JWT into a new session dwsid
 * @param {Object} res - response object
 * @param {Object} req - request object
 * @param {string} accessToken - SLAS access token
 * @returns {Object} results object
 */
const executeSessionBridge = (res, req, accessToken) => {
    const Request = require('dw/system/Request');
    const scapiModel = require('*/cartridge/models/scapiModel');

    const result = { success: false };
    if (!accessToken) return result;

    // exchange JWT into a new session dwsid
    var remoteAddress = req instanceof Request ? req.httpRemoteAddress : req.remoteAddress;
    const jwtResult = scapiModel.getSessionBridge(accessToken, remoteAddress);

    // add the cookies to the current response object
    if (jwtResult.success && jwtResult.cookies) {
        addCookiesToResponse(jwtResult.cookies, res);
        return jwtResult;
    }

    require('dw/system/Logger').error('Exception: Could not establish session using session bridge, check the service response');
    return result;
};

/**
 * get usid from guest refresh token if cookie is present
 * @returns {Object} javascript results object
 */
const getUsidFromRefreshCookie = () => {
    const slasConfig = require('*/cartridge/scripts/config/SLASConfig');
    const scapiModel = require('*/cartridge/models/scapiModel');

    const result = { usid: null };
    const guestRefreshTokenCookie = getCookie(slasConfig.REFRESH_TOKEN_COOKIE_NAME_GUEST);
    if (!guestRefreshTokenCookie || !guestRefreshTokenCookie.value) {
        return result;
    }

    const refreshTokenResult = scapiModel.getSLASUserAccessToken({
        refresh_token: guestRefreshTokenCookie.value,
        grant_type: slasConfig.GRANT_TYPE_REFRESH_TOKEN
    });
    if (refreshTokenResult
        && refreshTokenResult.responseObject
        && refreshTokenResult.responseObject.usid
        && refreshTokenResult.responseObject.refresh_token) {
        // save updated refresh token
        response.addHttpCookie(
            createCookie(
                slasConfig.REFRESH_TOKEN_COOKIE_NAME_GUEST,
                refreshTokenResult.responseObject.refresh_token,
                slasConfig.REFRESH_TOKEN_COOKIE_AGE
            )
        );

        result.usid = refreshTokenResult.responseObject.usid;
    }

    return result;
};

module.exports = {
    addCookiesToResponse,
    createCookie,
    executeSessionBridge,
    getCookie,
    getUsidFromRefreshCookie,
    removeCookie,
    isValidRequestURI,
    parsePasswordlessLoginCallback,
    saveRefreshCookie,
    searchProfiles,
    sendPasswordlessLoginEmail,
    validateCallback,
    validateEmail
};
