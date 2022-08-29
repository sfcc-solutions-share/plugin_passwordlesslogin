'use strict';

const ScapiServiceUtils = {
    /**
     * Handle session bridge response
     * @param {Object} serviceResponse - service response
     * @returns {Object} - parsed result object
     */
    handleSessionBridgeResponse: function (serviceResponse) {
        var responseObject = {
            success: false,
            cookies: null
        };
        if (!serviceResponse) return responseObject;

        var cookies = serviceResponse.responseHeaders.get('set-cookie') ? serviceResponse.responseHeaders.get('set-cookie') : serviceResponse.responseHeaders.get('Set-Cookie');
        if (cookies) {
            responseObject.success = true;
            responseObject.cookies = cookies;
        }

        return responseObject;
    }
};

module.exports = ScapiServiceUtils;
