'use strict';

const Logger = require('dw/system/Logger');

const config = require('*/cartridge/scripts/config/SLASConfig');
const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');
const scapiModel = require('*/cartridge/models/scapiModel');

/**
 * SLAS guest login using client credentials grant flow
 * @param {Object} res - response object
 * @param {Object} req - request object
 * @returns {boolean} - returns result of login
 */
function loginGuest(res, req) {
    // if refresh token cookie is not found for guest user, build a new one and drop in the browser. And, establish the guest session.
    var accessTokenResult = scapiModel.getSLASUserAccessToken({
        grant_type: config.GRANT_TYPE_ACCESS_TOKEN
    });

    if (accessTokenResult
        && accessTokenResult.responseObject
        && accessTokenResult.responseObject.access_token
        && accessTokenResult.responseObject.refresh_token) {
        // save updated refresh token
        helpers.saveRefreshCookie(res, config.REFRESH_TOKEN_COOKIE_NAME_GUEST, accessTokenResult.responseObject.refresh_token);

        // exchange JWT into a new session dwsid
        var sessionBridgeResult = helpers.executeSessionBridge(res, req, accessTokenResult.responseObject.access_token);
        return sessionBridgeResult.success;
    }
    return false;
}

/**
 * Handles guest login using SLAS
 * @param {Object} res - response object
 * @param {Object} req - request object
 * @returns {{boolean}} - returns result of login
 */
exports.handleGuest = function handleGuest(res, req) {
    if (!res) {
        Logger.error('Cannot establish session bridge without Response object');
        return false;
    }

    // retrieve guest user's refresh_token cookie
    var guestRefreshTokenCookie = helpers.getCookie(config.REFRESH_TOKEN_COOKIE_NAME_GUEST);

    // if no guest refresh token exists, login
    if (!guestRefreshTokenCookie || !guestRefreshTokenCookie.value) {
        return loginGuest(res, req);
    }

    if (guestRefreshTokenCookie && guestRefreshTokenCookie.value) {
        var refreshTokenResult = scapiModel.getSLASUserAccessToken({
            refresh_token: guestRefreshTokenCookie.value,
            grant_type: config.GRANT_TYPE_REFRESH_TOKEN
        });

        if (refreshTokenResult
            && refreshTokenResult.responseObject
            && refreshTokenResult.responseObject.access_token
            && refreshTokenResult.responseObject.refresh_token) {
            // save updated refresh token
            helpers.saveRefreshCookie(res, config.REFRESH_TOKEN_COOKIE_NAME_GUEST, refreshTokenResult.responseObject.refresh_token);

            // exchange JWT into a new session dwsid
            var sessionBridgeResult = helpers.executeSessionBridge(res, req, refreshTokenResult.responseObject.access_token);
            return sessionBridgeResult.success;
        }
        Logger.info('Exception: Could not retrieve access token from refresh token , check the service response');
        return loginGuest(res, req);
    }

    return true;
};
