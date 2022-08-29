'use strict';
/* global request */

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

module.exports = {
    SERVICE_IDS: {
        PWDLESS_LOGIN: 'sfcc-slas-scapi-passwordless-login',
        OCAPI_SESSION_BRIDGE: 'sfcc-slas-ocapi-session-bridge'
    },
    SCAPI_CHANNEL_ID: currentSite.ID,
    LOCALE_ID: getCurrentLocale(),
    PWDLESS_LOGIN_GRANT_TYPE: 'client_credentials',
    PWDLESS_LOGIN_HINT: 'pwdless_login',
    PWDLESS_LOGIN_MODE: 'callback',
    PWDLESS_LOGIN_CALLBACK_URI: require('dw/web/URLUtils').https('PasswordlessLogin-Callback').toString(),
    OCAPI_SESSION_BRIDGE_URI_SLAS: getSitePreference('ocapiSessionBridgeURI_SLAS'),

    // The header name set in Customer CDN settings -> Client IP Header Name. Allows B2C to retrieve the client IP during session bridging.
    CLIENT_IP_HEADER_NAME: getSitePreference('clientIPHeaderName')
};
