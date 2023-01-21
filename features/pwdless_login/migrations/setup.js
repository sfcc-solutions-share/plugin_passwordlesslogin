const path = require('path');
const PWDLESS_LOGIN_META = 'pwdless_login_meta';

module.exports = {
    beforeAll: async function ({ env, logger, helpers, vars }) {
        const { siteArchiveExportJSON } = helpers;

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

        // if plugin_slas is in the cartridge path, see if we can get the public client ID from the sfcc-slas-auth-cred service credential
        if (vars.isSlasPluginEnabled) {
            // get site export archive
            try {
                logger.info('Exporting services');
                var archive = await siteArchiveExportJSON(env, { global_data: { services: true } });
                var document = archive.get('services.xml');
                var serviceCredentials = document.services && document.services['service-credential'] ? document.services['service-credential'] : [];
                if (serviceCredentials && serviceCredentials.length) {
                    var slasAuthCred = serviceCredentials.find((cred) => cred.$['service-credential-id'] === 'sfcc-slas-auth-cred');
                    if (slasAuthCred && slasAuthCred['user-id'].length && slasAuthCred['user-id'][0]) {
                        logger.info(`Setting slasPublicClientId to ${slasAuthCred['user-id'][0]}`);
                        vars.slasPublicClientId = slasAuthCred['user-id'][0];
                    }
                }
            } catch (e) {
                logger.debug(e);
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
