'use strict';

const server = require('server');
const csrfProtection = require('*/cartridge/scripts/middleware/csrf');

/**
 * creates error response based on source
 * @param {string} source - the source of the request (form or select-modal)
 * @param {string} errorMessage - error message
 * @returns {Object} error response based on source
 */
const createErrorResponse = (source, errorMessage) => {
    const errResp = { success: false };
    if (source === 'form') {
        errResp.fields = {
            loginEmail: errorMessage
        };
        return errResp;
    }
    errResp.error = [errorMessage];
    return errResp;
};

/**
 * PasswordlessLogin-Auth : PasswordlessLogin-Auth endpoint will render the shopper's account page. Once a shopper logs in they will see is a dashboard that displays profile, address, payment and order information.
 * @name PasswordlessLogin-Auth
 * @function
 * @memberof PasswordlessLogin
 * @param {middleware} - server.middleware.https
 * @param {middleware} - csrfProtection.validateAjaxRequest
 * @param {querystringparameter} - rurl - redirect url. The value of this is a number. This number then gets mapped to an endpoint set up in oAuthRenentryRedirectEndpoints.js
 * @param {httpparameter} - loginEmail - The email associated with the shopper's account.
 * @param {httpparameter} - csrf_token - a CSRF token
 * @param {category} - sensitive
 * @param {returns} - json
 * @param {serverfunction} - post
 *
 */
server.post(
    'Auth',
    server.middleware.https,
    csrfProtection.validateAjaxRequest,
    function (req, res, next) {
        const HashMap = require('dw/util/HashMap');
        const CustomerMgr = require('dw/customer/CustomerMgr');
        const Logger = require('dw/system/Logger');
        const Resource = require('dw/web/Resource');
        const Template = require('dw/util/Template');
        const URLUtils = require('dw/web/URLUtils');
        const accountHelpers = require('*/cartridge/scripts/helpers/accountHelpers');
        const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');
        const restoreDataHelpers = require('*/cartridge/scripts/helpers/restoreDataHelpers');
        const scapiModel = require('*/cartridge/models/scapiModel');

        var email = req.form.loginEmail;
        var login = req.form.login || null;
        var source = req.form.source || 'form';
        var reentryEndpoint = req.querystring.reentryEndpoint || 1;
        var profiles = [];

        if (!login && (!email || !helpers.validateEmail(email))) {
            res.json(createErrorResponse(source, Resource.msg('error.message.passwordlesslogin.form', 'login', null)));
            return next();
        }

        var receivedMsgHeading = Resource.msg('msg.passwordless.login.received.heading', 'login', null);
        var buttonText = Resource.msg('msg.passwordless.token.button', 'login', null);
        var redirectUrl = accountHelpers.getLoginRedirectURL(reentryEndpoint, req.session.privacyCache, false);

        var template = new Template('account/components/passwordlessMsgBody');
        var receivedMsgBodyParams = new HashMap();
        receivedMsgBodyParams.profiles = [];
        receivedMsgBodyParams.reentryEndpoint = reentryEndpoint;

        // get customer profiles matching this email address
        if (!login) {
            profiles = helpers.searchProfiles(email);
            // if we have more than 1 matching profile, have customer select correct login
            if (profiles.length === 1 && profiles[0] && profiles[0].login) {
                login = profiles[0].login;
            } else if (profiles.length > 1) {
                receivedMsgBodyParams.profiles = profiles;
                res.json({
                    success: true,
                    receivedMsgHeading: Resource.msg('msg.passwordless.login.multi.heading', 'login', null),
                    receivedMsgBody: template.render(receivedMsgBodyParams).text
                });
                return next();
            }
        }

        // error if login has not been set
        if (!login) {
            res.json(createErrorResponse(source, Resource.msg('error.message.passwordlesslogin.auth', 'login', null)));
            return next();
        }

        const authResult = scapiModel.authPasswordlessCustomer(login);
        if (authResult.success) {
            // save session data to profile custom attribute
            try {
                var passwordlessCustomer = CustomerMgr.getCustomerByLogin(login);
                if (passwordlessCustomer && passwordlessCustomer.profile) {
                    restoreDataHelpers.saveData({
                        usid: authResult.usid || null,
                        profile: passwordlessCustomer.profile,
                        redirectUrl: redirectUrl
                    });
                }
            } catch (ex) {
                Logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
            }

            res.json({
                success: true,
                showTokenForm: true,
                usid: authResult.usid || null,
                receivedMsgHeading: receivedMsgHeading,
                receivedMsgBody: template.render(receivedMsgBodyParams).text,
                buttonText: buttonText,
                redirectUrl: URLUtils.url('PasswordlessLogin-Login').toString()
            });
        } else {
            res.json(createErrorResponse(source, Resource.msg('error.message.passwordlesslogin.auth', 'login', null)));
        }
        return next();
    }
);

/**
 * PasswordlessLogin-Callback : This endpoint is called as the callback for Passwordless Login auth calls
 * @name PasswordlessLogin-Callback
 * @function
 * @memberof PasswordlessLogin
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - post
 */
server.post('Callback',
    server.middleware.https,
    function (req, res, next) {
        const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');

        var parsedBody = helpers.parsePasswordlessLoginCallback(req);
        var secretKey = req.querystring.key || null;
        var { success, token, email, pwdlessCustomer } = helpers.validateCallback(parsedBody, secretKey);

        if (success) {
            helpers.sendPasswordlessLoginEmail(email, token, pwdlessCustomer);
        }

        res.json({
            success: success
        });
        next();
    }
);

/**
 * PasswordlessLogin-RestoreData : This endpoint is called after a successful session bridge to re-create the guest basket
 * @name PasswordlessLogin-RestoreData
 * @function
 * @memberof PasswordlessLogin
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.get('RestoreData',
    server.middleware.https,
    function (req, res, next) {
        // restore the guest basket, session attributes, and set redirect URL
        const result = require('*/cartridge/scripts/helpers/restoreDataHelpers').restoreData();

        const redirectUrl = result && result.redirectUrl ? result.redirectUrl : require('*/cartridge/scripts/helpers/accountHelpers').getLoginRedirectURL(req.querystring.rurl, req.session.privacyCache, false);
        res.redirect(redirectUrl);
        return next();
    }
);

/**
 * PasswordlessLogin-Login : This endpoint is called from customer email or sms and will contain passwordless login token
 * @name PasswordlessLogin-Login
 * @function
 * @memberof PasswordlessLogin
 * @param {middleware} - server.middleware.https
 * @param {serverfunction} - get
 */
server.use('Login',
    server.middleware.https,
    function (req, res, next) {
        const BasketMgr = require('dw/order/BasketMgr');
        const Logger = require('dw/system/Logger');
        const Resource = require('dw/web/Resource');
        const URLUtils = require('dw/web/URLUtils');
        const cartMergeService = require('*/cartridge/scripts/services/CartMergeService');
        const config = require('*/cartridge/scripts/config/SLASConfig');
        const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');
        const scapiModel = require('*/cartridge/models/scapiModel');
        const slasAuthHelper = require('*/cartridge/scripts/helpers/slasAuthHelper');

        var source = req.querystring.source || req.form.source || 'form';
        var token = req.querystring.token || req.querystring.Token || req.form.token;
        var usid = req.querystring.usid || req.form.usid || null;
        var errorMessage = Resource.msg('error.passwordless.login.failure', 'login', null);
        var cookiesToRemove = [config.REFRESH_TOKEN_COOKIE_NAME_GUEST];
        var isTokenValid = token && /^\d{8}$/.test(token);

        // error out if token is not present
        if (!token || !isTokenValid) {
            errorMessage = Resource.msg('error.message.token.invalid', 'login', null);
            if (source === 'ajax') {
                res.json({
                    success: false,
                    error: [errorMessage]
                });
                return next();
            }
            res.render('/error', {
                message: errorMessage
            });
            return next();
        }

        // if user session ID (usid) is not passed, see if we can get the usid from the refresh cookie
        // NOTE: we can not refresh a guest token if "authorizePasswordlessCustomer"
        // has already executed using the same usid so this will most likely fail
        if (!usid) {
            var usidResult = helpers.getUsidFromRefreshCookie();
            if (usidResult && usidResult.usid) {
                usid = usidResult.usid;
            }
        }

        // call SCAPI for access token
        const authResult = scapiModel.getPasswordlessAccessToken(token, usid);
        if (!authResult || !authResult.accessToken) {
            if (source === 'ajax') {
                res.json({
                    success: false,
                    error: [errorMessage]
                });
                return next();
            }
            res.render('/error', {
                message: errorMessage
            });
            return next();
        }

        var ocapiSessionBridgeCookies = {};
        try {
            ocapiSessionBridgeCookies = slasAuthHelper.getOCAPISessionBridge(authResult.accessToken, req.remoteAddress);
            if (BasketMgr.getCurrentBasket() && usid) {
                cartMergeService.mergeBasket(authResult.accessToken);
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }

        var cookiesToSet = ocapiSessionBridgeCookies;
        if (config.SAVE_REFRESH_TOKEN_ALWAYS) {
            cookiesToSet[config.REFRESH_TOKEN_COOKIE_NAME_REGISTERED] = {
                value: authResult.refreshToken,
                maxAge: authResult.refreshTokenExpiresIn
            };
        }

        cookiesToSet[config.SESSION_GUARD_COOKIE_NAME] = {
            value: 1,
            maxAge: config.SESSION_GUARD_COOKIE_AGE
        };

        cookiesToSet[config.ACCESS_TOKEN_COOKIE_NAME] = {
            value: authResult.accessToken,
            maxAge: config.ACCESS_TOKEN_COOKIE_AGE
        };

        slasAuthHelper.setCookiesToResponse(cookiesToSet, res.base);

        cookiesToRemove.forEach(function (cookie) {
            slasAuthHelper.removeCookie(cookie, res.base);
        });

        // this needs to be a redirect, so we're in the new session with the logged in customer
        var redirectUrl = URLUtils.https('PasswordlessLogin-RestoreData').toString();
        if (source === 'ajax') {
            res.json({
                success: true,
                redirectUrl: redirectUrl
            });
            return next();
        }

        res.redirect(redirectUrl);
        return next();
    }
);

module.exports = server.exports();
