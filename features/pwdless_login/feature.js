'use strict';

const { removeSiteFromCartridgePath, updateSitePreferences } = require('../utils/featureHelpers');
const { PWDLESS_LOGIN } = require('../utils/constants');
const { uuid4, getTenant } = require('../utils/featureHelpers');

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

const getInstalledSites = async (env) => {
    var installedSites = [];
    try {
        const sites = await env.ocapi.get('sites');
        for (let site of sites.data.data) {
            var siteInfo = await env.ocapi.get(`sites/${site.id}`);
            var cartridges = siteInfo.data.cartridges.split(':');
            if (cartridges.includes('plugin_passwordlesslogin')) {
                installedSites.push(site.id);
            }
        }
    } catch (e) {
        // ignore
    }
    return installedSites;
};

module.exports = {
    featureName: 'Passwordless Login',
    secretVars: [
        'pwdlessClientSecret',
        'pwdlessLoginCallbackSecretKey',
        'storefrontPassword'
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

        // ensure we have access to additional data API resources for sites and cartridge updates
        await ensureDataPermissions({ env, logger, helpers, vars });

        // set list of sites
        let sites = await env.ocapi.get('sites');
        let siteIds = sites.data.data.map(s => s.id);
        let defaultSite = siteIds && siteIds.length ? siteIds[0] : null;
        let installedSites = await getInstalledSites(env);
        if (installedSites.length) {
            defaultSite = installedSites[0];
        }
        let defaultClientId = uuid4();
        let defaultClientSecret = uuid4().replace(/-/g, '');
        let defaultCallbackSecret = uuid4().replace(/-/g, '');
        let defaultStorefrontPassword = uuid4().replace(/-/g, '');

        // ensure vars are set in non-interactive mode (CI)
        // so the questions do not throw an exception and fail the run
        if (!process.stdin.isTTY) {
            if (!vars.siteId && defaultSite) {
                vars.siteId = defaultSite;
            }
            if (!vars.pwdlessClientID) {
                vars.pwdlessClientID = defaultClientId;
            }
            if (!vars.pwdlessClientSecret) {
                vars.pwdlessClientSecret = defaultClientSecret;
            }
            if (!vars.pwdlessLoginCallbackSecretKey) {
                vars.pwdlessLoginCallbackSecretKey = defaultCallbackSecret;
            }
            if (!vars.storefrontPassword) {
                vars.storefrontPassword = defaultStorefrontPassword;
            }
            vars.deleteClientOnFeatureRemoval = false;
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
                message: 'SLAS Private Client ID?',
                default: defaultClientId
            },
            {
                name: 'pwdlessClientSecret',
                message: 'SLAS Private Client Secret?',
                default: defaultClientSecret,
                type: 'password',
                mask: '*'
            },
            {
                name: 'pwdlessLoginCallbackSecretKey',
                message: 'Passwordless Login Callback Secret Key (user generated)?',
                default: defaultCallbackSecret,
                type: 'password',
                mask: '*'
            },
            {
                name: 'storefrontPassword',
                message: 'Storefront Password?',
                default: defaultStorefrontPassword,
                type: 'password',
                mask: '*'
            },
            {
                name: 'orgID',
                message: 'Instance Org ID?'
            },
            {
                name: 'deleteClientOnFeatureRemoval',
                message: 'Delete SLAS Private Client ID on feature removal?',
                type: 'confirm',
                default: false
            }
        ];
    },

    excludeMigrations: [
        '^_.*'
    ],

    /**
     * cleanup tasks. This feature lifecycle function is called right before the state is updated on the instance
     * @param {Object} vars variables
     */
    finish: async function ({ vars }) {
        // delete vars so that they do not default on subsequent runs
        delete vars.appliedSites;
        delete vars.siteId;
        delete vars.isSlasPluginEnabled;
    },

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
        var installedSites = await getInstalledSites(env);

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
        if (vars.deleteClientOnFeatureRemoval) {
            await deleteSLASClient({ env, logger, vars });
        }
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
