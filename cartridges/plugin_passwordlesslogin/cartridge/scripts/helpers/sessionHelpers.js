'use strict';
/* global session */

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

module.exports = {
    getSessionVars: getSessionVars,
    restoreSessionVars: restoreSessionVars
};
