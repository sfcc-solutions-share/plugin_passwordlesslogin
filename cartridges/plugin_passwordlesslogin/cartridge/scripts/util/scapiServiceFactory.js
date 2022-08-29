'use strict';

/* API Modules */
const Logger = require('dw/system/Logger');

/* Script Modules */
const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');

/* ***************************************************
 * private functions
 * **************************************************/

const ScapiServiceFactory = {
    ACTIONS: {
        AUTH_PWDLESS_CUSTOMER: 'AUTH_PWDLESS_CUSTOMER',
        PWDLESS_ACCESS_TOKEN: 'PWDLESS_ACCESS_TOKEN',
        OCAPI_SESSION_BRIDGE: 'OCAPI_SESSION_BRIDGE'
    },
    PATHS: {
        AUTH_PWDLESS_CUSTOMER: 'login',
        PWDLESS_ACCESS_TOKEN: 'token'
    },
    CONTENT_TYPES: {
        FORM: 'application/x-www-form-urlencoded',
        JSON: 'application/json'
    },

    /* ***************************************************
     * Other Getters
     * **************************************************/

    getLogger: function (method) {
        var categoryName = method !== null ? method : 'scapi-service-general';
        var fileName = 'scapi-service';

        return Logger.getLogger(fileName, categoryName);
    },

    /* ***************************************************
     * Build requestContainer helpers
     * **************************************************/
    /**
     * builds request container for passwordless login auth customer
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildPwdlessAuthCustomerRequestContainer: function (requestParams) {
        return {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.AUTH_PWDLESS_CUSTOMER,
            path: ScapiServiceFactory.PATHS.AUTH_PWDLESS_CUSTOMER,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.FORM
            },
            data: {
                channel_id: scapiConfig.SCAPI_CHANNEL_ID,
                mode: scapiConfig.PWDLESS_LOGIN_MODE,
                callback_uri: scapiConfig.PWDLESS_LOGIN_CALLBACK_URI,
                locale: scapiConfig.LOCALE_ID,
                user_id: requestParams.loginId
            }
        };
    },

    /**
     * builds request container for passwordless access token
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildPwdlessAccessTokenRequestContainer: function (requestParams) {
        return {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.PWDLESS_ACCESS_TOKEN,
            path: ScapiServiceFactory.PATHS.PWDLESS_ACCESS_TOKEN,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.FORM
            },
            data: {
                grant_type: scapiConfig.PWDLESS_LOGIN_GRANT_TYPE,
                hint: scapiConfig.PWDLESS_LOGIN_HINT,
                pwdless_login_token: requestParams.token
            }
        };
    },

    /**
     * builds request container for OCAPI session bridge service call
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildSessionBridgeRequestContainer: function (requestParams) {
        const requestContainer = {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.OCAPI_SESSION_BRIDGE,
            serviceUrl: scapiConfig.OCAPI_SESSION_BRIDGE_URI_SLAS,
            headers: {
                Authorization: 'Bearer ' + requestParams.accessToken
            }
        };

        /*
            If we have the client IP, send it to the session bridge API so the resulting session has the correct IP.
            This is required for client IP related services (ie. geolocation) to have the correct information.
            Otherwise, since the call to the session bridge originates from the server, the server IP would be stored in the session.
          */
        if (requestParams.ipAddress && scapiConfig.CLIENT_IP_HEADER_NAME) {
            requestContainer.headers[scapiConfig.CLIENT_IP_HEADER_NAME] = requestParams.ipAddress;
        }
        return requestContainer;
    }
};

module.exports = ScapiServiceFactory;
