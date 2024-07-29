'use strict';

const path = require('path');
const PWDLESS_LOGIN_META = '_pwdless_login_meta';

module.exports = {
    beforeAll: async function ({ env, logger, helpers, vars }) {
        // set isSlasPluginEnabled based on cartridge path
        vars.isSlasPluginEnabled = false;
        if (vars.siteId) {
            try {
                let siteInfo = await env.ocapi.get(`sites/${vars.siteId}`);
                let cartridges = siteInfo.data.cartridges.split(':');
                if (cartridges.includes('plugin_slas')) {
                    vars.isSlasPluginEnabled = true;
                }
            } catch (e) {
                logger.warn(`error determining if plugin_slas is present for siteId: ${vars.siteId}`);
            }
        }

        // run this import every time
        logger.info('==== RUNNING PASSWORDLESS LOGIN META MIGRATIONS ====');
        await helpers.siteArchiveImport(env, path.join(__dirname, PWDLESS_LOGIN_META));
        logger.info('==== FINISHED PASSWORDLESS LOGIN META MIGRATIONS ====');
    },

    afterAll: async function (args) {
        // run the passwordless login setup script
        await require('./_passwordless_login_setup')(args, true);
    }
};
