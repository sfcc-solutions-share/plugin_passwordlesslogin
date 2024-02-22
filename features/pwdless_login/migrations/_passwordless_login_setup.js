const { PWDLESS_LOGIN } = require('../../utils/constants');
const { addToSiteCartridgePath, updateSitePreferences } = require('../../utils/featureHelpers');

const SCRIPT_NAME = '[passwordless login script]';

/**
 * Add OCAPI Shop API Client ID
 * @param env
 * @param logger
 * @param helpers
 * @param vars
 */
const addOcapiClientId = async ({ env, logger, helpers, vars }) => {
    const { siteArchiveExportJSON, siteArchiveImportJSON } = helpers;

    var archive;
    var document;
    try {
        archive = await siteArchiveExportJSON(env, { global_data: { ocapi_settings: true } });
        if (archive) {
            archive.delete('ocapi-settings/wapi_data_config.json');
            document = archive.get('ocapi-settings/wapi_shop_config.json');
        }
    } catch (e) {
        archive = new Map(); // eslint-disable-line no-undef
        logger.debug(e);
    }

    // make sure Shop API exists
    if (!document || !document._v) { // eslint-disable-line no-underscore-dangle
        document = { _v: '19.5' };
    }
    if (!document.clients) {
        document.clients = [];
    }
    var client = document.clients.find((c) => c.client_id === vars.pwdlessClientID);
    if (!client) {
        logger.info(`Adding passwordless login private client ID: ${vars.pwdlessClientID}`);
        document.clients.push(SHOP_API(vars.pwdlessClientID));
        archive.set('ocapi-settings/wapi_shop_config.json', document);
        await siteArchiveImportJSON(env, archive);
    }
};

/**
 * update and import service definitions
 * @param env
 * @param logger
 * @param helpers
 * @param vars
 */
const importServiceDefinitions = async ({ env, logger, helpers, vars }) => {
    const { siteArchiveImportText } = helpers;

    logger.info(`${SCRIPT_NAME} Updating and importing service credentials`);

    var xmlMapping = [
        'services.xml',
        PASSWORDLESS_SERVICES({
            slasPrivateClientId: vars.pwdlessClientID,
            slasPrivateClientSecret: vars.pwdlessClientSecret,
            slasPublicClientId: vars.slasPublicClientId,
            isSlasPluginEnabled: vars.isSlasPluginEnabled,
            shortCode: env.shortCode,
            orgId: vars.orgID
        })
    ];
    await siteArchiveImportText(env, new Map([xmlMapping])); // eslint-disable-line no-undef
};

/**
 * update cartridge path and site preferences per applicable site
 * @param env
 * @param logger
 * @param helpers
 */
const updateCartridgePathAndSitePreferences = async ({ env, logger, vars }) => {
    if (!vars.siteId) return;

    // import passwordless login site preferences
    logger.info(`${SCRIPT_NAME} Updating site preferences on: ${vars.siteId}`);
    await updateSitePreferences({ env, logger }, [vars.siteId], PWDLESS_LOGIN.SITE_PREF_GROUP, {
        c_enablePasswordlessLogin: true,
        c_passwordlessLoginCallbackSecretKey: vars.pwdlessLoginCallbackSecretKey,
        c_isSlasPluginEnabled: vars.isSlasPluginEnabled,
        c_ocapiSessionBridgeURI_SLAS: `https://${env.server}/s/${vars.siteId}/dw/shop/v22_4/sessions`,
        c_redirectURI_SLAS: `https://${env.server}/on/demandware.store/Sites-${vars.siteId}-Site/default/SLASCallback-RetrieveCode`
    });

    // update cartridge paths
    var cartridgePathReqData = {
        name: PWDLESS_LOGIN.CARTRIDGE_NAME,
        position: 'before',
        target: 'app_storefront_base'
    };
    if (vars.isSlasPluginEnabled) {
        cartridgePathReqData.target = 'plugin_slas';
    }
    await addToSiteCartridgePath({ env, logger }, PWDLESS_LOGIN.CARTRIDGE_NAME, vars.siteId, cartridgePathReqData);
};

/**
 * Updates site settings for passwordless login
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {import('@SalesforceCommerceCloud/b2c-tools').B2C_MIGRATION_HELPERS} args.helpers
 * @param {object} args.vars
 * @return {Promise<void>}
 */
module.exports = async function ({ env, logger, helpers, vars }) {
    if (!vars.pwdlessClientID || !vars.pwdlessClientSecret || !vars.pwdlessLoginCallbackSecretKey || !env.shortCode || !vars.orgID) {
        logger.error(`${SCRIPT_NAME} Could not continue missing at least 1 of the below environment variables.\n
            SFCC_VARS__pwdlessClientID\n
            SFCC_VARS__pwdlessClientSecret\n
            SFCC_VARS__pwdlessLoginCallbackSecretKey\n
            SFCC_SHORT_CODE\n
            SFCC_ORGANIZATION_ID`);
    } else {
        // add OCAPI Shop API client ID
        await addOcapiClientId({ env, logger, helpers, vars });

        // update and import service definitions
        await importServiceDefinitions({ env, logger, helpers, vars });

        // set passwordless login site preferences and cartridge path
        await updateCartridgePathAndSitePreferences({ env, logger, vars });
    }
};

const SHOP_API = (clientId) => ({
    client_id: clientId,
    resources: [
        {
            resource_id: '/sessions',
            methods: ['post'],
            read_attributes: '(**)',
            write_attributes: '(**)'
        }
    ]
});

const getSlasAuthService = ({ slasPrivateClientId, slasPrivateClientSecret, slasPublicClientId, isSlasPluginEnabled, shortCode, orgId }) => {
    if (!isSlasPluginEnabled && slasPrivateClientId && slasPrivateClientSecret) {
        return `<service-credential service-credential-id="sfcc-slas-auth-cred">
            <url>https://${shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${orgId}/oauth2</url>
            <user-id>${slasPrivateClientId}</user-id>
            <password><![CDATA[${slasPrivateClientSecret}]]></password>
        </service-credential>`;
    }
    if (isSlasPluginEnabled && slasPublicClientId) {
        return `<service-credential service-credential-id="sfcc-slas-auth-cred">
            <url>https://${shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${orgId}/oauth2</url>
            <user-id>${slasPublicClientId}</user-id>
            <password/>
        </service-credential>`;
    }
    return '';
};

const PASSWORDLESS_SERVICES = (config) => `<?xml version="1.0" encoding="UTF-8"?>
    <services xmlns="http://www.demandware.com/xml/impex/services/2014-09-26">
        ${getSlasAuthService(config)}
        <service-credential service-credential-id="sfcc-slas-scapi-cred-baskets">
            <url>https://${config.shortCode}.api.commercecloud.salesforce.com/checkout/shopper-baskets/v1/organizations/${config.orgId}</url>
            <user-id/>
            <password/>
        </service-credential>

        <service-credential service-credential-id="sfcc-slas-scapi-passwordless-cred">
            <url>https://${config.shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${config.orgId}/oauth2/passwordless</url>
            <user-id>${config.slasPrivateClientId}</user-id>
            <password><![CDATA[${config.slasPrivateClientSecret}]]></password>
        </service-credential>

        <service-profile service-profile-id="sfcc-slas-auth-http">
            <timeout-millis>5000</timeout-millis>
            <rate-limit-enabled>false</rate-limit-enabled>
            <rate-limit-calls>0</rate-limit-calls>
            <rate-limit-millis>0</rate-limit-millis>
            <cb-enabled>true</cb-enabled>
            <cb-calls>3</cb-calls>
            <cb-millis>10000</cb-millis>
        </service-profile>

        <service service-id="sfcc-slas-auth">
            <service-type>HTTPForm</service-type>
            <enabled>true</enabled>
            <log-prefix>sfcc-slas-auth</log-prefix>
            <comm-log-enabled>true</comm-log-enabled>
            <force-prd-enabled>false</force-prd-enabled>
            <mock-mode-enabled>false</mock-mode-enabled>
            <profile-id>sfcc-slas-auth-http</profile-id>
            <credential-id>sfcc-slas-auth-cred</credential-id>
        </service>

        <service service-id="sfcc-slas-ocapi-session-bridge">
            <service-type>HTTP</service-type>
            <enabled>true</enabled>
            <log-prefix>sfcc-slas-ocapi-session</log-prefix>
            <comm-log-enabled>true</comm-log-enabled>
            <force-prd-enabled>false</force-prd-enabled>
            <mock-mode-enabled>false</mock-mode-enabled>
            <profile-id>sfcc-slas-auth-http</profile-id>
            <credential-id/>
        </service>

        <service service-id="sfcc-slas-scapi-baskets">
            <service-type>HTTP</service-type>
            <enabled>true</enabled>
            <log-prefix>sfcc-slas-scapi-baskets</log-prefix>
            <comm-log-enabled>true</comm-log-enabled>
            <force-prd-enabled>false</force-prd-enabled>
            <mock-mode-enabled>false</mock-mode-enabled>
            <profile-id>sfcc-slas-auth-http</profile-id>
            <credential-id>sfcc-slas-scapi-cred-baskets</credential-id>
        </service>

        <service service-id="sfcc-slas-scapi-passwordless-login">
            <service-type>HTTP</service-type>
            <enabled>true</enabled>
            <log-prefix>scapi-passwordless-login</log-prefix>
            <comm-log-enabled>true</comm-log-enabled>
            <force-prd-enabled>false</force-prd-enabled>
            <mock-mode-enabled>false</mock-mode-enabled>
            <profile-id>sfcc-slas-auth-http</profile-id>
            <credential-id>sfcc-slas-scapi-passwordless-cred</credential-id>
        </service>

    </services>`;
