'use strict';

/* API Modules */
const Logger = require('dw/system/Logger');
const URLUtils = require('dw/web/URLUtils');

/* Script Modules */
const config = require('*/cartridge/scripts/config/scapiConfig');

/* ***************************************************
 * private functions
 * ************************************************* */

const ScapiServiceFactory = {
    ACTIONS: {
        AUTH_PWDLESS_CUSTOMER: 'AUTH_PWDLESS_CUSTOMER',
        PWDLESS_ACCESS_TOKEN: 'PWDLESS_ACCESS_TOKEN',
        MERGE_BASKET: 'MERGE_BASKET',
        SAVE_SESSION_VARS: 'SAVE_SESSION_VARS'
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
     * ************************************************* */

    getLogger: function (method) {
        var categoryName = method !== null ? method : 'scapi-service-general';
        var fileName = 'scapi-service';

        return Logger.getLogger(fileName, categoryName);
    },

    /* ***************************************************
     * Build requestContainer helpers
     * ************************************************* */
    /**
     * builds jwks get request
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildJWKSRequest: function (requestParams) {
        const requestContainer = {
            requestMethod: 'GET',
            serviceUrl: config.SLAS_JWKS_ENDPOINT,
        };

        return requestContainer;
    },
    /**
     * builds request container for passwordless login auth customer
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildPwdlessAuthCustomerRequestContainer: function (requestParams) {
        const requestContainer = {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.AUTH_PWDLESS_CUSTOMER,
            serviceUrl: `${config.SCAPI_PWDLESS_ENDPOINT}/${ScapiServiceFactory.PATHS.AUTH_PWDLESS_CUSTOMER}`,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.FORM
            },
            data: {
                channel_id: config.SCAPI_CHANNEL_ID,
                mode: config.PWDLESS_LOGIN_MODE,
                callback_uri: config.PWDLESS_LOGIN_CALLBACK_URI,
                locale: config.LOCALE_ID,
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
            serviceUrl: `${config.SCAPI_PWDLESS_ENDPOINT}/${ScapiServiceFactory.PATHS.PWDLESS_ACCESS_TOKEN}`,
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.FORM
            },
            data: {
                grant_type: config.PWDLESS_LOGIN_GRANT_TYPE,
                hint: config.PWDLESS_LOGIN_HINT,
                pwdless_login_token: requestParams.token
            }
        };

        if (requestParams.usid) {
            requestContainer.data.usid = requestParams.usid;
        }

        return requestContainer;
    },

    /**
     * builds request container for merge basket
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildMergeBasketRequestContainer: function (requestParams) {
        return {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.MERGE_BASKET,
            serviceUrl: config.SCAPI_BASKET_MERGE_ENDPOINT,
            headers: {
                Authorization: `Bearer ${requestParams.token}`,
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.JSON
            },
            params: {
                siteId: config.SCAPI_CHANNEL_ID,
                createDestinationBasket: true,
                productItemMergeMode: 'sum_quantities'
            }
        };
    },

    /**
     * builds request container for internal controller set session variables
     * @param {Object} requestParams request parameter object
     * @returns {Object} the request container
     */
    buildSaveSessionVarsRequestContainer: function (requestParams) {
        return {
            requestMethod: 'POST',
            action: ScapiServiceFactory.ACTIONS.SAVE_SESSION_VARS,
            serviceUrl: URLUtils.https('SLASSessionHelper-SaveSession').toString(),
            headers: {
                'Content-Type': ScapiServiceFactory.CONTENT_TYPES.JSON,
                'x-sf-custom-auth': requestParams.authorizationHeader,
                Cookie: requestParams.cookieString
            },
            data: {
                sessionVars: requestParams.sessionVars,
            }
        };
    }
};

module.exports = ScapiServiceFactory;
