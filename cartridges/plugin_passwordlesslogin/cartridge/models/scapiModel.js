'use strict';

/* globals request, response */

/**
 * Model for SCAPI Services
 * @module models/scapiModel
 */

/* Script Modules */
const Logger = require('dw/system/Logger').getLogger('SCAPI_API');
const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');
const ScapiServiceFactory = require('*/cartridge/scripts/util/scapiServiceFactory');
const ScapiServiceMgr = require('*/cartridge/scripts/services/scapiServiceMgr');
const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');

const ScapiModel = ({
    /**
     * Return SCAPI response for passwordless login auth customer
     * @param {string} loginId - Customer's login ID
     * @returns {Object} service response object
     */
    authPasswordlessCustomer: function (loginId) {
        var result = {
            success: false,
            usid: null
        };

        try {
            if (!loginId) return result;

            var pwdlessRequestParams = {
                loginId: loginId
            };

            // get usid from guest refresh token if cookie is present
            var usidResult = helpers.getUsidFromRefreshCookie();
            if (usidResult && usidResult.usid) {
                result.usid = usidResult.usid;
                pwdlessRequestParams.usid = usidResult.usid;
            }

            var requestContainer = ScapiServiceFactory.buildPwdlessAuthCustomerRequestContainer(pwdlessRequestParams);
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.PWDLESS_LOGIN);
            var serviceResult = scapiService.call(requestContainer);
            if (serviceResult.isOk()) {
                result.success = true;
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }
        return result;
    },

    /**
     * Return SCAPI response for passwordless access token
     * @param {string} token - customer's passwordless login token
     * @param {string} usid - guest usid
     * @returns {Object} service response object
     */
    getPasswordlessAccessToken: function (token, usid) {
        var result = {
            success: false,
            responseObject: null,
            accessToken: null,
            refreshToken: null
        };

        try {
            if (!token) return result;
            var requestContainer = ScapiServiceFactory.buildPwdlessAccessTokenRequestContainer({
                token: token,
                usid: usid
            });
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.PWDLESS_LOGIN);
            var serviceResult = scapiService.call(requestContainer);
            var serviceObject = serviceResult ? serviceResult.getObject() : null;
            if (serviceResult.isOk() && serviceObject && serviceObject.responseObject) {
                result.success = true;
                result.responseObject = serviceObject.responseObject;
                result.accessToken = serviceObject.responseObject.access_token;
                result.refreshToken = serviceObject.responseObject.refresh_token;
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }
        return result;
    },

    /**
     * Service call to exchange JWT into a new session
     * @param {string} accessToken - customer's JWT access token to exchange
     * @param {string} ipAddress - customer's ip address
     * @returns {Object} service response object
     */
    getSessionBridge: function (accessToken, ipAddress) {
        var result = {
            success: false,
            cookies: null
        };

        try {
            if (!accessToken) return result;
            var requestContainer = ScapiServiceFactory.buildSessionBridgeRequestContainer({
                accessToken: accessToken,
                ipAddress: ipAddress
            });
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.OCAPI_SESSION_BRIDGE);
            var serviceResult = scapiService.call(requestContainer);
            var serviceObject = serviceResult ? serviceResult.getObject() : null;
            if (serviceResult.isOk() && serviceObject && serviceObject.cookies) {
                result.success = true;
                result.cookies = serviceObject.cookies;
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }
        return result;
    },

    /**
     * Service call to get SLAS access or refresh token
     * @param {Object} requestParams - request data
     * @returns {Object} service response object
     */
    getSLASUserAccessToken: function (requestParams) {
        var result = {
            success: false,
            responseObject: null
        };

        try {
            var requestContainer = ScapiServiceFactory.buildSlasAccessTokenRequestContainer(requestParams);
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.AUTH);
            var serviceResult = scapiService.call(requestContainer);
            var serviceObject = serviceResult ? serviceResult.getObject() : null;
            if (serviceResult.isOk() && serviceObject && serviceObject.responseObject) {
                result.success = true;
                result.responseObject = serviceObject.responseObject;
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }
        return result;
    },

    /**
     * Service call to merge guest basket with registered user basket
     * @param {string} accessToken - customer's JWT access token
     * @returns {Object} service response object
     */
    mergeBasket: function (accessToken) {
        var result = {
            success: false,
            responseObject: null
        };

        try {
            if (!accessToken) return result;
            var requestContainer = ScapiServiceFactory.buildMergeBasketRequestContainer(accessToken);
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.BASKETS);
            var serviceResult = scapiService.call(requestContainer);
            var serviceObject = serviceResult ? serviceResult.getObject() : null;
            if (serviceResult.isOk() && serviceObject && serviceObject.responseObject) {
                result.success = true;
                result.responseObject = serviceObject.responseObject;
            }
        } catch (e) {
            Logger.error(e.toString() + ' in ' + e.fileName + ':' + e.lineNumber);
        }
        return result;
    }
});

module.exports = ScapiModel;
