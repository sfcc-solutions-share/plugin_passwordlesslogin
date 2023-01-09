const path = require('path');

const { getInstanceFeatureState } = require('@SalesforceCommerceCloud/b2c-tools/lib/features');
const PWDLESS_LOGIN_META = 'pwdless_login_meta';

module.exports = {
    beforeAll: async function ({ env, logger, helpers, vars }) {
        // init vars
        if (!vars.appliedSites) {
            vars.appliedSites = [];
        }

        if (!vars.appliedSites.includes(vars.siteId)) {
            vars.appliedSites.push(vars.siteId);
        }

        // set isSlasPluginEnabled based on cartridge path
        vars.isSlasPluginEnabled = false;
        vars.slasPublicClientId = null;
        if (vars.siteId) {
            let siteInfo = await env.ocapi.get(`sites/${vars.siteId}`);
            let cartridges = siteInfo.data.cartridges.split(':');
            if (cartridges.includes('plugin_slas')) {
                vars.isSlasPluginEnabled = true;
            }
        }

        // if plugin_slas is in the cartridge path, see if we can get the public client ID from the feature
        if (vars.isSlasPluginEnabled) {
            const featureState = await getInstanceFeatureState(env);
            if (featureState && featureState.features) {
                const slasFeature = featureState.features.find((f) => f.featureName === 'Plugin SLAS');
                if (slasFeature && slasFeature.vars && slasFeature.vars.slasClientID) {
                    vars.slasPublicClientId = slasFeature.vars.slasClientID;
                }
            }
        }

        // run this import every time
        logger.info('==== RUNNING PASSWORDLESS LOGIN META MIGRATIONS ====');
        await helpers.siteArchiveImport(env, path.join(__dirname, PWDLESS_LOGIN_META));
        logger.info('==== FINISHED PASSWORDLESS LOGIN META MIGRATIONS ====');
    },

    afterAll: async function (args) {
        const { vars } = args;

        // run the passwordless login setup script
        await require('./_passwordless_login_setup')(args);

        // delete vars so that they do not default on subsequent runs
        delete vars.siteId;
        delete vars.isSlasPluginEnabled;
        delete vars.slasPublicClientId;
    }
};
