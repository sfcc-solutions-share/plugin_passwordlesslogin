'use strict';

const { PWDLESS_LOGIN } = require('../../utils/constants');
const {
    addToSiteCartridgePath,
    getLocaleIds,
    getTenant,
    removeSiteFromCartridgePath,
    updateSitePreferences,
    uuid4
} = require('../../utils/featureHelpers');

const SCRIPT_NAME = '[passwordless login script]';
const SLAS_CLIENT_NAME = 'Passwordless Private Client';

/**
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {object} args.vars
 * @returns {Promise<void>}
 */
async function upsertSLASClient({ env, logger, vars }) {
    var tenant = getTenant(env, vars);

    // these may be undefined
    var clientID = vars.pwdlessClientID;
    var clientSecret = vars.pwdlessClientSecret;

    try {
        var sites = await env.ocapi.get('sites');
        var siteIDs = sites.data.data.map(s => s.id);

        var callbackUris = [];
        var redirectUris = ['http://localhost:3000/callback'];
        logger.debug(`Adding channels ${siteIDs}`);
        for (const siteId of siteIDs) {
            const localeIds = await getLocaleIds({ env, logger }, siteId);
            localeIds.forEach((localeId) => {
                callbackUris.push(`https://${env.server}/on/demandware.store/Sites-${siteId}-Site/${localeId}/PasswordlessLogin-Callback`);
            });
        }

        if (!clientID) { // create new values
            logger.debug('Generating client ID and secret');
            clientID = uuid4();
            clientSecret = uuid4().replace(/-/g, '');
            logger.debug(`ClientID ${clientID} generated`);
        }

        var client = {
            clientId: clientID,
            name: SLAS_CLIENT_NAME,
            secret: clientSecret,
            isPrivateClient: 'true',
            channels: siteIDs,
            scopes: [
                'c_passwordlessLogin_r',
                'sfcc.pwdless_login',
                'sfcc.session_bridge',
                'sfcc.shopper-baskets-orders.rw'
            ],
            redirectUri: redirectUris,
            callbackUri: callbackUris
        };

        try {
            await env.scapi.get(`shopper/auth-admin/v1/tenants/${tenant}`);
        } catch (e) {
            if (e.response && e.response.status === 400 && e.response.data.exception_name === 'TenantNotFoundException') {
                // need to create the tenant
                logger.info('Creating SLAS tenant...');
                await env.scapi.put(`shopper/auth-admin/v1/tenants/${tenant}`, {
                    instance: tenant,
                    description: process.env.SFCC_SLAS_TENANT_DESC || 'Tenant for API Access',
                    merchantName: process.env.SFCC_SLAS_TENANT_MERCHANT_NAME || 'Salesforce',
                    contact: process.env.SFCC_SLAS_TENANT_CONTACT || 'Admin User',
                    emailAddress: process.env.SFCC_SLAS_TENANT_EMAIL || 'admin@salesforce.com'
                });
            } else {
                logger.warn(`Unable to manage SLAS client automatically: ${e.message}`);
                return;
            }
        }

        logger.info(`Updating SLAS client ${clientID}...`);
        try {
            let resp = await env.scapi.get(`shopper/auth-admin/v1/tenants/${tenant}/clients/${clientID}`);
            var existingRedirects = resp.data.redirectUri.split('|');
            if (existingRedirects.length) {
                existingRedirects.forEach((r) => {
                    if (r && !client.redirectUri.includes(r)) {
                        client.redirectUri.push(r);
                    }
                });
            }
            var existingCallbacks = resp.data.callbackUri.split('|');
            if (existingCallbacks.length) {
                existingCallbacks.forEach((c) => {
                    if (c && !client.callbackUri.includes(c)) {
                        client.callbackUri.push(c);
                    }
                });
            }
            var existingScopes = resp.data.scopes.split(' ');
            if (existingScopes.length) {
                existingScopes.forEach((s) => {
                    if (s && !client.scopes.includes(s)) {
                        client.scopes.push(s);
                    }
                });
            }
            client.name = resp.data.name || SLAS_CLIENT_NAME;
        } catch (e) {
            /* ignore if we don't have it */
        }

        logger.info('Updating client...');
        logger.debug(client);
        await env.scapi.put(`shopper/auth-admin/v1/tenants/${tenant}/clients/${clientID}`, client);

        // if successful set the vars to continue; otherwise these will be queried/assumed to be correct
        vars.pwdlessClientID = clientID;
        vars.pwdlessClientSecret = clientSecret;
    } catch (e) {
        logger.debug(e);
        logger.warn('Unable to manage SLAS client automatically');
    }
}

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
        logger.info(`Adding OCAPI shop configs for client ID: ${vars.pwdlessClientID}`);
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
            isSlasPluginEnabled: vars.isSlasPluginEnabled,
            shortCode: env.shortCode,
            orgId: vars.orgID,
            storefrontPassword: vars.storefrontPassword || ''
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
        c_shortCode: env.shortCode,
        c_orgId: vars.orgID,
        c_restoreSessionAttributes_SLAS: false,
        c_saveRefreshToken_Always: true,
        c_supportMultiSite: true,
        c_use_dwsgst: true
    });

    // get current site cartridges
    const siteInfo = await env.ocapi.get(`sites/${vars.siteId}`);
    const cartridges = siteInfo.data.cartridges.split(':');

    // update cartridge paths
    await removeSiteFromCartridgePath({ env, logger }, 'plugin_passwordlesslogin', [vars.siteId]);
    await removeSiteFromCartridgePath({ env, logger }, 'plugin_slas_lite', [vars.siteId]);
    if (vars.isSlasPluginEnabled) {
        // remove plugin_slas if it exists and re-add in correct order
        await removeSiteFromCartridgePath({ env, logger }, 'plugin_slas', [vars.siteId]);
    }

    if (vars.isSlasPluginEnabled) {
        let data = {
            name: 'plugin_slas',
            position: 'first'
        };
        if (cartridges.includes('plugin_cartridge_merge')) {
            data.position = 'before';
            data.target = 'plugin_cartridge_merge';
        }
        await addToSiteCartridgePath({ env, logger }, 'plugin_slas', vars.siteId, data);
    }

    // add plugin_passwordlesslogin to the site cartridge path
    let data = {
        name: 'plugin_passwordlesslogin',
        position: 'first'
    };

    if (vars.isSlasPluginEnabled) {
        data.position = 'before';
        data.target = 'plugin_slas';
    } else if (cartridges.includes('plugin_cartridge_merge')) {
        data.position = 'before';
        data.target = 'plugin_cartridge_merge';
    }
    await addToSiteCartridgePath({ env, logger }, 'plugin_passwordlesslogin', vars.siteId, data);

    // add plugin_slas_lite to the site cartridge path
    if (!vars.isSlasPluginEnabled) {
        await addToSiteCartridgePath({ env, logger }, 'plugin_slas_lite', vars.siteId, {
            name: 'plugin_slas_lite',
            position: 'before',
            target: 'plugin_passwordlesslogin'
        });
    }
};

/**
 * Updates site settings for passwordless login
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {import('@SalesforceCommerceCloud/b2c-tools').B2C_MIGRATION_HELPERS} args.helpers
 * @param {object} args.vars
 * @param {boolean} [updateSlasClient=true]
 * @return {Promise<void>}
 */
module.exports = async function ({ env, logger, helpers, vars }, updateSlasClient = true) {
    if (!vars.pwdlessClientID || !vars.pwdlessClientSecret || !vars.pwdlessLoginCallbackSecretKey || !env.shortCode || !vars.orgID) {
        logger.error(`${SCRIPT_NAME} Could not continue missing at least 1 of the below environment variables.\n
            SFCC_VARS__pwdlessClientID (${vars.pwdlessClientID})\n
            SFCC_VARS__pwdlessClientSecret (${vars.pwdlessClientSecret})\n
            SFCC_VARS__pwdlessLoginCallbackSecretKey (${vars.pwdlessLoginCallbackSecretKey})\n
            SFCC_SHORT_CODE (${env.shortCode})\n
            SFCC_ORGANIZATION_ID (${vars.orgID})`);
    } else {
        if (updateSlasClient) {
            // attempt to manage the SLAS client automatically
            await upsertSLASClient({ env, logger, vars });
        }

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

const getSlasAuthService = ({ slasPrivateClientId, slasPrivateClientSecret, isSlasPluginEnabled }) => {
    if (!isSlasPluginEnabled && slasPrivateClientId && slasPrivateClientSecret) {
        return `<service-credential service-credential-id="plugin_slas.scapi.auth.cred">
            <user-id>${slasPrivateClientId}</user-id>
            <password><![CDATA[${slasPrivateClientSecret}]]></password>
        </service-credential>`;
    }
    return '';
};

const PASSWORDLESS_SERVICES = (config) => `<?xml version="1.0" encoding="UTF-8"?>
    <services xmlns="http://www.demandware.com/xml/impex/services/2014-09-26">
        ${getSlasAuthService(config)}
        <service-credential service-credential-id="plugin_pwdless.scapi.auth.cred">
            <url>https://${config.shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/${config.orgId}/oauth2/passwordless</url>
            <user-id>${config.slasPrivateClientId}</user-id>
            <password><![CDATA[${config.slasPrivateClientSecret}]]></password>
        </service-credential>

        <service-credential service-credential-id="plugin_slas.internal-controller.cred">
            <url/>
            <user-id>storefront</user-id>
            <password><![CDATA[${config.storefrontPassword}]]></password>
        </service-credential>
    </services>`;
