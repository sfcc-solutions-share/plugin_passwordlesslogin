const path = require('path');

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

        // run this import every time
        logger.info('==== RUNNING PASSWORDLESS LOGIN META MIGRATIONS ====');
        await helpers.siteArchiveImport(env, path.join(helpers.CONFIG.MIGRATIONS_DIR, PWDLESS_LOGIN_META));
        logger.info('==== FINISHED PASSWORDLESS LOGIN META MIGRATIONS ====');
    },

    afterAll: async function (args) {
        const { vars } = args;

        // run the passwordless login setup script
        await require('./_passwordless_login_setup')(args);

        // delete vars so that they do not default on subsequent runs
        delete vars.siteId;
    }
};
