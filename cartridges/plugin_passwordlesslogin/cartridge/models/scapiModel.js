'use strict';

/**
 * Model for SCAPI Services
 * @module models/scapiModel
 */

/* Script Modules */
const Logger = require('dw/system/Logger').getLogger('SCAPI_API');
const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');
const ScapiServiceFactory = require('*/cartridge/scripts/util/scapiServiceFactory');
const ScapiServiceMgr = require('*/cartridge/scripts/services/scapiServiceMgr');

const ScapiModel = ({
    /**
     * Return SCAPI response for passwordless login auth customer
     * @param {string} loginId - Customer's login ID
     * @returns {Object} service response object
     */
    authPasswordlessCustomer: function (loginId) {
        var result = {
            success: false
        };

        try {
            if (!loginId) return result;

            var requestContainer = ScapiServiceFactory.buildPwdlessAuthCustomerRequestContainer({ loginId: loginId });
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
     * @returns {Object} service response object
     */
    getPasswordlessAccessToken: function (token) {
        var result = {
            success: false,
            responseObject: null,
            accessToken: null
        };

        try {
            if (!token) return result;
            var requestContainer = ScapiServiceFactory.buildPwdlessAccessTokenRequestContainer({ token: token });
            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.PWDLESS_LOGIN);
            var serviceResult = scapiService.call(requestContainer);
            var serviceObject = serviceResult ? serviceResult.getObject() : null;
            if (serviceResult.isOk() && serviceObject && serviceObject.responseObject) {
                result.success = true;
                result.responseObject = serviceObject.responseObject;
                result.accessToken = serviceObject.responseObject.access_token;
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
    }
});

module.exports = ScapiModel;
