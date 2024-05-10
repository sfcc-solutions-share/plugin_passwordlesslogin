'use strict';

const crypto = require('crypto');

/**
 * add cartridge name to the site cartridge path
 * @param env
 * @param logger
 * @param vars
 * @param {string} cartridgeName - the cartridge name to add
 * @param {string} siteId - the site ID to add the cartridge to
 * @param {Object} data - the request body for the request
 */
const addToSiteCartridgePath = async ({ env, logger }, cartridgeName, siteId, data) => {
    try {
        let siteInfo = await env.ocapi.get(`sites/${siteId}`);
        let cartridges = siteInfo.data.cartridges.split(':');

        if (cartridges.includes(cartridgeName)) {
            return;
        }

        logger.info(`Adding ${cartridgeName} to ${siteId}`);
        await env.ocapi.post(`sites/${siteId}/cartridges`, data);
    } catch (e) {
        logger.error(`error adding ${cartridgeName} to cartridge path`);
    }
};

/**
 * remove cartridge name from the cartridge paths
 * @param env
 * @param logger
 * @param vars
 * @param {string} cartridgeName - the cartridge name to remove
 * @param {Array} siteIds - the site IDs to remove the cartridge from
 */
const removeSiteFromCartridgePath = async ({ env, logger }, cartridgeName, siteIds = []) => {
    try {
        logger.info(`Removing ${cartridgeName} from site cartridge paths`);
        for (let siteId of siteIds) {
            let siteInfo = await env.ocapi.get(`sites/${siteId}`);
            let cartridges = siteInfo.data.cartridges.split(':');

            if (!cartridges.includes(cartridgeName)) {
                continue;
            }

            logger.info(`Removing ${cartridgeName} from ${siteId}`);
            await env.ocapi.delete(`sites/${siteId}/cartridges/${cartridgeName}`);
        }
    } catch (e) {
        logger.error(`error removing ${cartridgeName} from cartridge path`);
    }
};

/**
 * attempt to set the instance type
 * @param env
 */
const getInstanceType = (env) => {
    if (!env || !env.server) return 'sandbox';
    if (env.server.includes('dx.commercecloud')) return 'sandbox';
    if (env.server.includes('staging')) return 'staging';
    if (env.server.includes('development')) return 'development';
    if (env.server.includes('production')) return 'production';
    return 'sandbox';
};

/**
 * update site preferences
 * @param env
 * @param logger
 * @param {Array} siteIds - an array of site IDs to update
 * @param {string} sitePreferenceGroup - the site preference group
 * @param {Object} reqBody - the OCAPI request body
 * @param {string} instance - the instance type (sandbox, staging, development, production)
 */
const updateSitePreferences = async ({ env, logger }, siteIds = [], sitePreferenceGroup, reqBody = {}, instance) => {
    try {
        if (!siteIds.length || !sitePreferenceGroup) {
            logger.error('error updating site preferences, check req parameters');
        }
        const instanceType = instance || getInstanceType(env);
        for (let siteId of siteIds) {
            logger.info(`Updating preferences for ${siteId}`);
            await env.ocapi.patch(`/sites/${siteId}/site_preferences/preference_groups/${sitePreferenceGroup}/${instanceType}`, reqBody);
        }
    } catch (e) {
        logger.error('error updating site preferences');
    }
};

/**
 * create UUID for private client ID and secret
 * @returns {string} UUID
 */
const uuid4 = () => {
    var rnd = crypto.randomBytes(16);
    rnd[6] = (rnd[6] & 0x0f) | 0x40;
    rnd[8] = (rnd[8] & 0x3f) | 0x80;
    rnd = rnd.toString('hex').match(/(.{8})(.{4})(.{4})(.{4})(.{12})/);
    rnd.shift();
    return rnd.join('-');
};

const getTenant = (env, vars) => {
    if (vars.orgID) {
        return vars.orgID.replace('f_ecom_', '');
    }
    return env.server.split('.').shift().replace('-', '_');
};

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

module.exports = {
    addToSiteCartridgePath,
    removeSiteFromCartridgePath,
    updateSitePreferences,
    uuid4,
    getTenant,
    getLocaleIds
};
