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
    const JsonBasketModel = require('*/cartridge/models/jsonBasket');

    if (!args) return;
    const profile = args.profile || null;
    const basket = args.basket || null;

    if (!profile) return;

    const savedData = {
        basket: new JsonBasketModel(basket).basketObject,
        sessionAttributes: getSessionVars(),
        redirectUrl: args.redirectUrl || null
    };

    require('dw/system/Transaction').wrap(function () {
        profile.custom.pwdlessData = JSON.stringify(savedData); // eslint-disable-line no-param-reassign
    });
};

/**
 * set saved data from profile attribute
 * @returns {Object} plain javascript object
 */
const getSavedData = () => {
    var savedData = {};
    try {
        var profile = customer.profile;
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
 * Can product be added to cart?
 * @param {string} productId - product ID
 * @return {boolean} - true/false
 */
const canProductBeAdded = (productId) => {
    const ProductInventoryMgr = require('dw/catalog/ProductInventoryMgr');
    const ProductMgr = require('dw/catalog/ProductMgr');

    var product = ProductMgr.getProduct(productId);
    if (!product) {
        return false;
    }

    if (!product.isAssignedToSiteCatalog()) {
        Logger.warn('SKU is not assigned to the SFCC site catalog: {0})', product.ID);
        return false;
    }

    var isDefaultInStock = ProductInventoryMgr.getInventoryList() ? ProductInventoryMgr.getInventoryList().getDefaultInStockFlag() : false;
    if (product.availabilityModel && product.availabilityModel.inventoryRecord) {
        return (product.availabilityModel.inventoryRecord.perpetual || product.availabilityModel.inventoryRecord.ATS.value > 0);
    }

    return isDefaultInStock;
};

/**
 * recreates basket from JSON string
 * @param {dw.system.Request} req - request object
 * @returns {Object} plain javascript object
 */
const restoreData = (req) => {
    const basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    const cartHelpers = require('*/cartridge/scripts/cart/cartHelpers');

    const results = {
        basketResults: null,
        redirectUrl: null
    };

    const basket = require('dw/order/BasketMgr').getCurrentOrNewBasket();
    const savedData = getSavedData();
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

        // Attempt to add all products
        if (savedData.basket && Object.keys(savedData.basket).length) {
            results.basketResults = savedData.basket.productLineItems.map((product) => {
                if (!canProductBeAdded(product.pid)) {
                    return {
                        error: true,
                        message: 'Product could not be added to cart: ' + product.pid
                    };
                }

                // see if a storeId exists in the custom attributes
                var storeId = product.custom && product.custom.fromStoreId ? product.custom.fromStoreId : null;

                return cartHelpers.addProductToCart(
                    basket,
                    product.pid,
                    product.qty || 1,
                    [],
                    [],
                    storeId,
                    req);
            });

            cartHelpers.ensureAllShipmentsHaveMethods(basket);
            basketCalculationHelpers.calculateTotals(basket);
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
    getSessionVars: getSessionVars,
    restoreData: restoreData,
    restoreSessionVars: restoreSessionVars,
    saveData: saveData
};
