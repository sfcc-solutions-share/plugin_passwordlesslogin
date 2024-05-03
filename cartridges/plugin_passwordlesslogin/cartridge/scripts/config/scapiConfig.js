'use strict';

const Site = require('dw/system/Site');
const currentSite = Site.getCurrent();

/**
 * get site preference value by name
 * @param {string} name - site preference name
 * @returns {string|null} the site preference
 */
const getSitePreference = (name) => {
    if (!name || !currentSite || !currentSite.preferences) return null;
    var sitePrefValue = Object.hasOwnProperty.call(currentSite.preferences.custom, name) ? currentSite.getCustomPreferenceValue(name) : null;
    if (sitePrefValue && Object.hasOwnProperty.call(sitePrefValue, 'value')) {
        sitePrefValue = sitePrefValue.value;
    }
    return sitePrefValue;
};

/**
 * gets default locale
 * @return {string} the current locale
 */
const getCurrentLocale = () => {
    var locale = request && request.locale ? request.locale : null;
    if (!locale) {
        locale = currentSite.getDefaultLocale();
    }

    if (locale === 'default') {
        locale = require('dw/web/Resource').msg('config.defaultLocale', 'config', 'en_US');
    }

    return locale.toLowerCase().replace('_', '-');
};

const CALLBACK_SECRET_KEY = getSitePreference('passwordlessLoginCallbackSecretKey');

module.exports = {
    SERVICE_IDS: {
        AUTH: 'sfcc-slas-auth',
        BASKETS: 'sfcc-slas-scapi-baskets',
        PWDLESS_LOGIN: 'sfcc-slas-scapi-passwordless-login',
        OCAPI_SESSION_BRIDGE: 'sfcc-slas-ocapi-session-bridge'
    },
    SCAPI_CHANNEL_ID: currentSite.ID,
    LOCALE_ID: getCurrentLocale(),
    PWDLESS_LOGIN_GRANT_TYPE: 'client_credentials',
    PWDLESS_LOGIN_HINT: 'pwdless_login',
    PWDLESS_LOGIN_MODE: 'callback',
    CALLBACK_SECRET_KEY: CALLBACK_SECRET_KEY,
    PWDLESS_LOGIN_CALLBACK_URI: require('dw/web/URLUtils').https('PasswordlessLogin-Callback', 'key', CALLBACK_SECRET_KEY).toString(),
    OCAPI_SESSION_BRIDGE_URI_SLAS: getSitePreference('ocapiSessionBridgeURI_SLAS'),

    // The header name set in Customer CDN settings -> Client IP Header Name. Allows B2C to retrieve the client IP during session bridging.
    CLIENT_IP_HEADER_NAME: getSitePreference('clientIPHeaderName'),

    SLAS_CONFIGS: {
        // is plugin_slas cartridge being used? skip pwdless on session hook and use logic from plugin_slas
        IS_SLAS_PLUGIN_ENABLED: getSitePreference('isSlasPluginEnabled') || require('dw/system/HookMgr').hasHook('app.plugin.slas.login'),

        // The service endpoint to get access token and refresh token
        CALL_TYPE_OAUTH2_TOKEN: 'token',

        // Request parameter value for grant_type for the call to get access token from refresh token
        GRANT_TYPE_REFRESH_TOKEN: 'refresh_token',

        // Request parameter value for grant_type for the call to get access token for private client
        GRANT_TYPE_ACCESS_TOKEN: 'client_credentials',

        // THe dwsid cookie
        DWSID_COOKIE_NAME: 'dwsid',

        // session guard cookie name. This is set when a login occurs to stop guest sessions from refreshing while the existing session is active
        SESSION_GUARD_COOKIE_NAME: 'cc-sg',

        // The maximum age of this cookie. This must be less than the minimum age of a session (30 minutes) so that the guard is not active when the session expires.
        SESSION_GUARD_COOKIE_AGE: 30 * 60,

        // refresh token cookie name for registered users
        REFRESH_TOKEN_COOKIE_NAME_REGISTERED: 'cc-nx',

        // refresh token cookie name for guest users
        REFRESH_TOKEN_COOKIE_NAME_GUEST: 'cc-nx-g',

        // The maximum age of cookie . This is set to match the currently 90 day expiration of refresh token cookie
        REFRESH_TOKEN_COOKIE_AGE: 90 * 24 * 60 * 60,

        // The value for 'redirect_uri' parameter in guest and registered user login calls
        REDIRECT_URI: getSitePreference('redirectURI_SLAS'),

        // The custom preference to always drop refresh token cookies in browser during registered user login
        SAVE_REFRESH_TOKEN_ALWAYS: getSitePreference('saveRefreshToken_Always'),

        // controllers to exclude for guest login and token refresh
        CONTROLLERS_TO_EXCLUDE: [
            '__Analytics',
            '__SYSTEM',
            'ConsentTracking-Check',
            'ConsentTracking-GetContent',
            'ConsentTracking-SetConsent',
            'ConsentTracking-SetSession',
            'PasswordlessLogin-Callback',
            'PasswordlessLogin-RestoreData',
            'SLASSessionHelper-SaveSession',
            'TestHelper-TestGeoLocationSlasExclude'
        ]
    }
};
