'use strict';

/* API Includes */
const Logger = require('dw/system/Logger');
const Transaction = require('dw/system/Transaction');

/**
 * collects session custom and privacy variables
 * so that they can be restored after session bridge and redirect establishes new session cookie
 * @returns {Object} plain javascript object
 */
const getSessionVars = () => {
    var sessionObj = { custom: {}, privacy: {} };
    if (!session) return sessionObj;

    var customAttributes = session.getCustom();
    var privacyAttributes = session.getPrivacy();
    Object.keys(customAttributes).forEach((key) => (sessionObj.custom[key] = customAttributes[key]));
    Object.keys(privacyAttributes).forEach((key) => (sessionObj.privacy[key] = privacyAttributes[key]));
    return sessionObj;
};

/**
 * restore session variables from custom cache
 * @param {Object} sessionAttributes - object with session attributes
 */
const restoreSessionVars = (sessionAttributes) => {
    if (!sessionAttributes || !Object.keys(sessionAttributes).length) return;

    // restore custom variables
    if (sessionAttributes.custom) {
        Object.keys(sessionAttributes.custom).forEach((key) => (session.custom[key] = sessionAttributes.custom[key]));
    }

    // restore privacy variables
    if (sessionAttributes.privacy) {
        Object.keys(sessionAttributes.privacy).forEach((key) => (session.privacy[key] = sessionAttributes.privacy[key]));
    }
};

/**
 * save basket data save that the basket can be recreated after a successful session bridge
 * @param {Object} args - arguments
 * @param {dw.customer.Profile} args.profile - passwordless customer's profile
 * @param {dw.order.Basket} args.basket - current basket
 * @param {string} args.redirectUrl - the redirect endpoint
 * @param {Object} args.req - Request object
 * @param {dw.order.Basket} args.basket - current basket
 */
const saveData = (args) => {
    if (!args) return;
    const profile = args.profile || null;

    if (!profile) return;

    const savedData = {
        sessionAttributes: getSessionVars(),
        redirectUrl: args.redirectUrl || null,
        usid: args.usid || null
    };

    require('dw/system/Transaction').wrap(function () {
        profile.custom.pwdlessData = JSON.stringify(savedData); // eslint-disable-line no-param-reassign
    });
};

/**
 * set saved data from profile attribute
 * @param {dw.customer.Profile} profileIn - customer profile
 * @returns {Object} plain javascript object
 */
const getSavedData = (profileIn) => {
    var savedData = {};
    try {
        var profile = profileIn || customer.profile;
        var jsonData = Object.hasOwnProperty.call(profile.custom, 'pwdlessData')
            && profile.custom.pwdlessData ? profile.custom.pwdlessData : null;
        if (jsonData) {
            savedData = JSON.parse(jsonData);
        }
    } catch (ex) {
        savedData = {};
    }
    return savedData;
};

/**
 * recreates basket from JSON string
 * @returns {Object} plain javascript object
 */
const restoreData = () => {
    const results = {
        basketResults: null,
        redirectUrl: null
    };

    const savedData = getSavedData(customer.profile);
    if (!savedData || !Object.keys(savedData).length) {
        return results;
    }

    Transaction.begin();
    try {
        // set return url
        if (savedData.redirectUrl) {
            results.redirectUrl = savedData.redirectUrl;
        }

        // restore session custom attributes
        if (savedData.sessionAttributes && Object.keys(savedData.sessionAttributes).length) {
            restoreSessionVars(savedData.sessionAttributes);
        }

        // clear profile custom attribute after products are added to cart
        customer.profile.custom.pwdlessData = null;

        Transaction.commit();
    } catch (ex) {
        Transaction.rollback();
        Logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }

    // log product errors but don't error out
    if (results.basketResults && results.basketResults.length) {
        var errors = results.basketResults.filter((result) => result.error).map((result) => result.message).join(' | ');
        if (errors) {
            Logger.warn('Could not add one or more products to the cart. ' + errors);
        }
    }

    return results;
};

module.exports = {
    getSavedData: getSavedData,
    getSessionVars: getSessionVars,
    restoreData: restoreData,
    restoreSessionVars: restoreSessionVars,
    saveData: saveData
};
