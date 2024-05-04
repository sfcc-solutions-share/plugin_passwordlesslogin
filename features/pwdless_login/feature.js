const crypto = require('crypto');
const { removeSiteFromCartridgePath, updateSitePreferences } = require('../utils/featureHelpers');
const { PWDLESS_LOGIN } = require('../utils/constants');

const SLAS_CLIENT_NAME = 'Passwordless Private Client';

/**
 * create UUID for private client ID and secret
 * @returns {string} UUID
 */
function uuid4() {
    var rnd = crypto.randomBytes(16);
    rnd[6] = (rnd[6] & 0x0f) | 0x40;
    rnd[8] = (rnd[8] & 0x3f) | 0x80;
    rnd = rnd.toString('hex').match(/(.{8})(.{4})(.{4})(.{4})(.{12})/);
    rnd.shift();
    return rnd.join('-');
}

/**
 * Retrieve all applicable locales for the given site ID
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {string} siteId - the site ID
 * @returns {Promise<string[]>}
 */
const getLocaleIds = async ({ env, logger }, siteId) => {
    const localeIds = ['default', 'en_US'];
    try {
        const locales = await env.ocapi.get(`sites/${siteId}/locale_info/locales`);
        if (locales.data && locales.data.hits && locales.data.hits.length) {
            locales.data.hits.forEach((locale) => {
                let localeId = locale.id.replace('-', '_');
                if (localeIds.indexOf(localeId) === -1) {
                    localeIds.push(localeId);
                }
            });
        }
    } catch (e) {
        logger.debug(e);
        logger.warn(`Error retrieving locale IDs for site: ${siteId}`);
    }

    return localeIds;
};

const getTenant = (env, vars) => {
    if (vars.orgID) {
        return vars.orgID.replace('f_ecom_', '');
    }
    return env.server.split('.').shift().replace('-', '_');
};

/**
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {import('@SalesforceCommerceCloud/b2c-tools').B2C_MIGRATION_HELPERS} args.helpers
 * @returns {Promise<void>}
 */
async function ensureDataPermissions({ env, logger, helpers }) {
    try {
        const { ensureDataAPIPermissions } = helpers;

        // ensure we have access to additional data API resources for sites and cartridge updates
        await ensureDataAPIPermissions(env, DATA_API_RESOURCES, async () => {
            var sites = await env.ocapi.get('sites');
            if (sites.data.count === 0) {
                return true;
            }
            var firstSiteID = sites.data.data[0].id;
            await env.ocapi.get(`sites/${firstSiteID}`);
            await env.ocapi.post(`sites/${firstSiteID}/cartridges`, {
                name: 'test_cartridge',
                position: 'last'
            });
            await env.ocapi.delete(`sites/${firstSiteID}/cartridges/test_cartridge`);
            return true;
        });
    } catch (e) {
        logger.debug(e);
        logger.warn('Unable to update data permissions');
    }
}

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
        var redirectUris = [];
        logger.debug(`Adding channels ${siteIDs}`);
        for (const siteId of siteIDs) {
            redirectUris.push(`https://${env.server}/on/demandware.store/Sites-${siteId}-Site/default/SLASCallback-RetrieveCode`);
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
                'sfcc.pwdless_login',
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
            existingRedirects.forEach((r) => {
                if (!client.redirectUri.includes(r)) {
                    client.redirectUri.push(r);
                }
            });
            var existingCallbacks = resp.data.callbackUri.split('|');
            existingCallbacks.forEach((c) => {
                if (!client.callbackUri.includes(c)) {
                    client.callbackUri.push(c);
                }
            });
            var existingScopes = resp.data.scopes.split(' ');
            existingScopes.forEach((s) => {
                if (!client.scopes.includes(s)) {
                    client.scopes.push(s);
                }
            });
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
 * Delete SLAS client ID on feature removal
 * @param {object} args
 * @param {import('@SalesforceCommerceCloud/b2c-tools').Environment} args.env
 * @param {import('@SalesforceCommerceCloud/b2c-tools').logger} args.logger
 * @param {import('@SalesforceCommerceCloud/b2c-tools').B2C_MIGRATION_HELPERS} args.helpers
 * @param {object} args.vars
 * @returns {Promise<void>}
 */
async function deleteSLASClient({ env, logger, vars }) {
    var tenant = getTenant(env, vars);
    var clientID = vars.pwdlessClientID;
    if (!clientID) {
        logger.warn('could not delete Passwordless Client Id; Client Id not available');
        return;
    }

    try {
        logger.info(`Removing client ID ${clientID}`);
        await env.scapi.delete(`shopper/auth-admin/v1/tenants/${tenant}/clients/${clientID}`);
    } catch (e) {
        logger.debug(e);
        logger.warn(`Unable to remove SLAS client ID ${clientID}`);
    }
}

module.exports = {
    featureName: 'Passwordless Login',
    secretVars: [
        'pwdlessClientSecret',
        'pwdlessLoginCallbackSecretKey'
    ],

    /**
     *
     * @param {Environment} env
     * @param logger
     * @param helpers
     * @param vars
     * @returns {*[]}
     */
    // eslint-disable-next-line no-unused-vars
    questions: async function ({ env, logger, helpers, vars }) {
        if (!vars.orgID) {
            if (process.env.SFCC_ORGANIZATION_ID) {
                vars.orgID = process.env.SFCC_ORGANIZATION_ID;
            } else if (env.server && env.server.includes('dx.commercecloud')) {
                // derive it from hostname for sandboxes
                vars.orgID = 'f_ecom_' + env.server.split('.').shift().replace('-', '_');
            }
        }

        // attempt to manage the SLAS client automatically (create or update channels)
        // if failed clientID/secret will assume to be correct or queried for
        await ensureDataPermissions({ env, logger, helpers, vars });
        await upsertSLASClient({ env, logger, helpers, vars });

        // set list of sites
        let sites = await env.ocapi.get('sites');
        let siteIds = sites.data.data.map(s => s.id);
        let defaultSite = siteIds && siteIds.length ? siteIds[0] : null;

        // if the job has run at least once, use different defaults
        if (vars.appliedSites) {
            defaultSite = vars.appliedSites[vars.appliedSites.length - 1];
        }

        // ensure vars are set in non-interactive mode (CI)
        // so the questions do not throw an exception and fail the run
        if (!process.stdin.isTTY) {
            if (!vars.siteId && defaultSite) {
                vars.siteId = defaultSite;
            }
        }

        return [
            // short code is now a core variable of the environment: env.shortCode
            // sandbox default is in package.json and CI/CD environment vars
            {
                name: 'siteId',
                message: 'Which site?',
                type: 'list',
                choices: siteIds,
                default: defaultSite
            },
            {
                name: 'pwdlessClientID',
                message: 'SLAS Private Client ID?'
            },
            {
                name: 'pwdlessClientSecret',
                message: 'SLAS Private Client Secret?',
                type: 'password',
                mask: '*'
            },
            {
                name: 'pwdlessLoginCallbackSecretKey',
                message: 'Passwordless Login Callback Secret Key (user generated)?',
                default: uuid4().replace(/-/g, ''),
                type: 'password',
                mask: '*'
            },
            {
                name: 'orgID',
                message: 'Instance Org ID?'
            }
        ];
    },

    excludeMigrations: [
        '^_.*'
    ],
    /**
     * (Optional) Will remove the feature from the instance
     *
     * @param {Environment} env
     * @param logger
     * @param helpers
     * @param vars
     */
    // eslint-disable-next-line no-unused-vars
    remove: async function ({ env, logger, helpers, vars }) {
        // get installed sites
        var installedSites = [];
        const sites = await env.ocapi.get('sites');
        for (let site of sites.data.data) {
            var siteInfo = await env.ocapi.get(`sites/${site.id}`);
            var cartridges = siteInfo.data.cartridges.split(':');
            if (cartridges.includes(PWDLESS_LOGIN.CARTRIDGE_NAME)) {
                installedSites.push(site.id);
            }
        }

        if (installedSites.length) {
            // remove from cartridge paths
            await removeSiteFromCartridgePath({ env, logger }, 'plugin_passwordlesslogin', installedSites);
            await removeSiteFromCartridgePath({ env, logger }, 'plugin_slas_lite', installedSites);

            // disable site preference
            await updateSitePreferences({ env, logger }, installedSites, PWDLESS_LOGIN.SITE_PREF_GROUP, {
                c_enablePasswordlessLogin: false
            });
        }

        // remove SLAS Client ID
        await deleteSLASClient({ env, logger, vars });
    }
};

const DATA_API_RESOURCES = [
    {
        resource_id: '/sites',
        methods: ['get'],
        read_attributes: '(**)'
    },
    {
        resource_id: '/sites/**',
        methods: ['get', 'put', 'post', 'delete', 'patch'],
        read_attributes: '(**)',
        write_attributes: '(**)'
    }
];
