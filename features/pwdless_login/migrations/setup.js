'use strict';

const path = require('path');
const PWDLESS_LOGIN_META = '_pwdless_login_meta';

module.exports = {
    beforeAll: async function ({ env, logger, helpers }) {
        // run this import every time
        logger.info('==== RUNNING PASSWORDLESS LOGIN META MIGRATIONS ====');
        await helpers.siteArchiveImport(env, path.join(__dirname, PWDLESS_LOGIN_META));
        logger.info('==== FINISHED PASSWORDLESS LOGIN META MIGRATIONS ====');
    },

    afterAll: async function (args, updateSlasClient = true) {
        // run the passwordless login setup script
        const { logger, vars } = args;
        const siteId = vars.siteId || '';
        logger.info(`==== RUNNING PASSWORDLESS LOGIN SCRIPT ${siteId ? `(${siteId})` : ''} ====`);
        await require('./_passwordless_login_setup')(args, updateSlasClient);
        logger.info(`==== FINISHED PASSWORDLESS LOGIN SCRIPT ${siteId ? `(${siteId})` : ''} ====`);
    }
};
