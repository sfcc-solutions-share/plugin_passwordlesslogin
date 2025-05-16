'use strict';

var Logger = require('dw/system/Logger');
var config = require('*/cartridge/scripts/config/scapiConfig');
var helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');

var log = Logger.getLogger('plugin_passwordlesslogin', 'plugin_passwordlesslogin.authController');

var viewData = {
    restoredVars: false,
    authSuccess: false
};

/**
 * Middleware validating custom auth credentials
 * @param {Object} req - Request object
 * @param {Object} res - Response object
 * @param {Function} next - Next call in the middleware chain
 * @returns {void}
 */
const authController = (req, res, next) => {
    var svcAuth = helpers.getEncodedServiceCredentials(
        config.SERVICE_IDS.INTERNAL_CONTROLLER
    );
    var headerAuth = req.httpHeaders.get('x-sf-custom-auth');

    if (!headerAuth || !svcAuth || headerAuth !== svcAuth) {
        var statusCode = 401;
        // if credentials have not been set, error with status code 501
        if (!svcAuth || !headerAuth) {
            statusCode = 501;
        }
        log.error(
            'Error validating service credentials! Please verify "plugin_pwdless.internal-controller.cred" credentials; status code: ' +
                statusCode
        );
        res.setStatusCode(statusCode);
        res.json(viewData);
        this.emit('route:Complete', req, res);
    } else {
        viewData.authSuccess = true;
        res.setViewData(viewData);
        next();
    }
};

module.exports = {
    authController
};
