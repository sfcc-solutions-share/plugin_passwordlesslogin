'use strict';

const Site = require('dw/system/Site');
const currentSite = Site.getCurrent();

const helpers = require('*/cartridge/scripts/helpers/passwordlessLoginHelpers');

const ORG_ID = helpers.getSitePreference('orgId');
const SHORT_CODE = helpers.getSitePreference('shortCode');

module.exports = {
    SERVICE_IDS: {
        SCAPI: 'plugin_pwdless.scapi',
        INTERNAL_CONTROLLER: 'plugin_pwdless.internal-controller',
        PWDLESS_LOGIN: 'plugin_pwdless.scapi.auth'
    },
    JWKS_CACHE_NAME: 'slasJWKS',
    JWKS_CACHE_KEY_PREFIX: `jwks-${ORG_ID}`,
    ORG_ID: ORG_ID,
    SHORT_CODE: SHORT_CODE,
    SCAPI_CHANNEL_ID: currentSite.ID,
    LOCALE_ID: helpers.getCurrentLocale().toLowerCase().replace('_', '-'),
    PWDLESS_LOGIN_GRANT_TYPE: 'client_credentials',
    PWDLESS_LOGIN_HINT: 'pwdless_login',
    PWDLESS_LOGIN_MODE: 'callback',
    PWDLESS_LOGIN_CALLBACK_URI: helpers.getCallbackUrl(),
    SLAS_JWKS_ENDPOINT: `https://${SHORT_CODE}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${ORG_ID}/oauth2/jwks`,
    SCAPI_PWDLESS_ENDPOINT: `https://${SHORT_CODE}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${ORG_ID}/oauth2/passwordless`,
    SCAPI_BASKET_MERGE_ENDPOINT: `https://${SHORT_CODE}.api.commercecloud.salesforce.com/checkout/shopper-baskets/v1/organizations/${ORG_ID}/baskets/actions/merge`,
    REFRESH_TOKEN_COOKIE_NAME_REGISTERED: 'cc-nx_' + currentSite.ID,
    REFRESH_TOKEN_COOKIE_NAME_GUEST: 'cc-nx-g_' + currentSite.ID,
    REFRESH_TOKEN_COOKIE_AGE: 90 * 24 * 60 * 60,
    USID_COOKIE_NAME: 'usid_' + currentSite.ID,
    USID_COOKIE_AGE: 90 * 24 * 60 * 60,
    ACCESS_TOKEN_COOKIE_NAME: 'cc-at_' + currentSite.ID,
    ACCESS_TOKEN_COOKIE_AGE: 30 * 60
};
