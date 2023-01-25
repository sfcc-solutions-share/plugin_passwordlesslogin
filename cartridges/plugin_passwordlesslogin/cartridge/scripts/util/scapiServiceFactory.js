'use strict';

/* API Modules */
const Logger = require('dw/system/Logger');

/* Script Modules */
const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');
const slasConfig = require('*/cartridge/scripts/config/SLASConfig');

/* ***************************************************
 * private functions
 * **************************************************/

const ScapiServiceFactory = {
    ACTIONS: {
        ACCESS_TOKEN: 'ACCESS_TOKEN',
        AUTH_PWDLESS_CUSTOMER: 'AUTH_PWDLESS_CUSTOMER',
        BASKET_MERGE: 'BASKET_MERGE',
        OCAPI_SESSION_BRIDGE: 'OCAPI_SESSION_BRIDGE',
        PWDLESS_ACCESS_TOKEN: 'PWDLESS_ACCESS_TOKEN'
    },
    PATHS: {
        ACCESS_TOKEN: 'token',
        AUTH_PWDLESS_CUSTOMER: 'login',
        BASKET_MERGE: 'baskets/actions/merge',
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
        const requestContainer = {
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

        if (requestParams.usid) {
            requestContainer.data.usid = requestParams.usid;
        }

        return requestContainer;
    },

    /**
     * builds request container for passwordless access token
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildPwdlessAccessTokenRequestContainer: function (requestParams) {
        const requestContainer = {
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

        if (requestParams.usid) {
            requestContainer.data.usid = requestParams.usid;
        }

        return requestContainer;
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
    },

    /**
     * builds request container SLAS token calls
     * used for the following:
     *      a) guest access token using private client ID (passwordless login)
     *      b) refresh token for private client ID (passwordless login)
     *      c) refresh token for public client ID (if using combined with plugin_slas)
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildSlasAccessTokenRequestContainer: function (requestParams) {
        const ScapiServiceMgr = require('*/cartridge/scripts/services/scapiServiceMgr');

        const requestContainer = {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.ACCESS_TOKEN,
            path: ScapiServiceFactory.PATHS.ACCESS_TOKEN,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.FORM
            },
            data: {
                channel_id: scapiConfig.SCAPI_CHANNEL_ID,
                redirect_uri: slasConfig.REDIRECT_URI
            }
        };

        if (Object.keys(requestParams).length) {
            Object.keys(requestParams).forEach((key) => {
                requestContainer.data[key] = requestParams[key];
            });
        }

        /**
            Auth should support
                a) guest access token using private client ID: BASIC clientId:clientSecret
                b) refresh token for private client ID: BASIC clientId:clientSecret
                c) refresh token for public client ID: No Auth, include public client ID as param
         */
        if (scapiConfig.SLAS_CONFIGS.IS_SLAS_PLUGIN_ENABLED) {
            requestContainer.authentication = 'NONE';

            const scapiService = ScapiServiceMgr.getScapiService(scapiConfig.SERVICE_IDS.AUTH);
            if (scapiService.configuration && scapiService.configuration.credential && scapiService.configuration.credential.user) {
                requestContainer.data.client_id = scapiService.configuration.credential.user;
            }
        }

        return requestContainer;
    },

    /**
     * builds request container for SCAPI merge baskets call
     @param {string} accessToken - customer's JWT access token
     * @returns {Object} the request container
     */
    buildMergeBasketRequestContainer: function (accessToken) {
        return {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.BASKET_MERGE,
            path: ScapiServiceFactory.PATHS.BASKET_MERGE,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.JSON,
                Authorization: 'Bearer ' + accessToken
            },
            params: {
                siteId: scapiConfig.SCAPI_CHANNEL_ID,
                createDestinationBasket: 'true',
                productItemMergeMode: 'sum_quantities'
            }
        };
    }
};

module.exports = ScapiServiceFactory;
