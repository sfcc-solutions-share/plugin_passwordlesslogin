'use strict';

const server = require('server');
server.extend(module.superModule);

const config = require('*/cartridge/scripts/config/SLASConfig');
const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');

/**
 * Login-Logout : This endpoint is called to log shopper out of the session
 * @name Base/Login-Logout
 * @function
 * @memberof Login
 * @param {category} - sensitive
 * @param {serverfunction} - get
 */

server.prepend('Logout', function (req, res, next) {
    // delete slas refresh token cookie
    helpers.removeCookie(config.REFRESH_TOKEN_COOKIE_NAME_GUEST, res.base);
    helpers.removeCookie(config.SESSION_GUARD_COOKIE_NAME, res.base);
    next();
});

module.exports = server.exports();
