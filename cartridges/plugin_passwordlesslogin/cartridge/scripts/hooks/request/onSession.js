'use strict';

/* global request, response, session */

/**
 * The onSession hook is called for every new session in a site. For performance reasons the hook function should be kept short.
 *
 */
const HookMgr = require('dw/system/HookMgr');
const Status = require('dw/system/Status');
const config = require('*/cartridge/scripts/config/SLASConfig');
const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');
const urlHelper = require('*/cartridge/scripts/helpers/urlHelper');

/**
 * Checks to see if there is a session guard in place. This guard is used in refresh token login flows
 * to stop loops caused by the post-login session bridge creating a new dwsid.
 * @returns {boolean} boolean value suggesting if session guard is active.
 */
function isSessionGuardActive() {
    var dwsidCookie = helpers.getCookie(config.DWSID_COOKIE_NAME);
    var sessionGuardCookie = helpers.getCookie(config.SESSION_GUARD_COOKIE_NAME);

    /*
        Session guard is active if:
            a) a dwsid cookie exists. If there is no dwsid cookie, ECOM will assign a brand new dwsid and we should log in.
            b) a cc-sg cookie exists.
            c) the cc-sg cookie is younger than 30 minutes
    */
    var activeSessionGuard =
        dwsidCookie &&
        sessionGuardCookie &&
        sessionGuardCookie.maxAge < config.SESSION_GUARD_COOKIE_AGE;

    // Session guard has been used to block loop. Can now remove the session guard cookie
    helpers.removeCookie(config.SESSION_GUARD_COOKIE_NAME, response);

    return activeSessionGuard;
}

/**
 * The onSession hook is called for every new session in a site. For performance reasons the hook function should be kept short.
 * This hook is only triggered if a dwsid is either expired or is missing.
 * @returns {dw/system/Status} status - return status
 */
exports.onSession = function () {
    var isStorefrontSession = !!(session && session.userName === 'storefront');
    var isNotRegisteredUser = !session.customer.profile;
    var isGetRequest = request.httpMethod === 'GET';
    var isSlasPluginEnabled = config.IS_SLAS_PLUGIN_ENABLED;
    var isSCAPI = request.isSCAPI();

    /**
     Only run login if:
     a) plugin_slas is not enabled (presence of "app.plugin.slas.login" hook)
     b) the request url is not excluded in SLASConfig.CONTROLLERS_TO_EXCLUDE
     c) there is no active session guard
     d) the request is for a storefront (in other words, not a business manager session)
     e) user is not already logged in
     f) the request is a GET request. Other request types are excluded
     g) the request is NOT originating from SCAPI
     */
    if (
        !isSlasPluginEnabled &&
        helpers.isValidRequestURI(request.httpPath) &&
        !isSessionGuardActive() &&
        isStorefrontSession &&
        isNotRegisteredUser &&
        isGetRequest &&
        !isSCAPI
    ) {
        // Execute guest login process
        HookMgr.callHook('app.plugin.pwdless.login', 'handleGuest', response, request);

        // Guest refresh token and login trigger a session bridge, which creates a new session (a new dwsid cookie)
        // We redirect to the same page so that it re-renders in the context of the new session
        response.redirect(urlHelper.getSEOUrl(request.httpPath, request.httpQueryString));
    }
    return new Status(Status.OK);
};
