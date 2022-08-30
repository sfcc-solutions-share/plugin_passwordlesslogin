'use strict';
/* global customer */

/* API Includes */
const Logger = require('dw/system/Logger');
const Transaction = require('dw/system/Transaction');

/**
 * save basket data save that the basket can be recreated after a successful session bridge
 * @param {dw.customer.Profile} profile - passwordless customer's profile
 * @param {dw.order.Basket} currentBasket - current basket
 */
const saveBasketData = (profile, currentBasket) => {
    const JsonBasketModel = require('*/cartridge/models/jsonBasket');

    if (!profile || !currentBasket) {
        return;
    }

    var jsonBasket = new JsonBasketModel(currentBasket).jsonBasket;

    require('dw/system/Transaction').wrap(function () {
        profile.custom.basketData = jsonBasket; // eslint-disable-line no-param-reassign
    });
};

const getBasketData = () => {
    var basketData = {};
    try {
        var profile = customer.profile;
        var jsonData = Object.hasOwnProperty.call(profile.custom, 'basketData')
            && profile.custom.basketData ? profile.custom.basketData : null;
        if (jsonData) {
            basketData = JSON.parse(jsonData);
        }
    } catch (ex) {
        basketData = {};
    }
    return basketData;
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
 */
const recreateBasket = (req) => {
    const basketCalculationHelpers = require('*/cartridge/scripts/helpers/basketCalculationHelpers');
    const cartHelpers = require('*/cartridge/scripts/cart/cartHelpers');
    const sessionHelpers = require('*/cartridge/scripts/helpers/sessionHelpers');

    const basket = require('dw/order/BasketMgr').getCurrentOrNewBasket();
    const basketObject = getBasketData();
    if (!basketObject || !Object.keys(basketObject).length) {
        return;
    }

    var results;

    Transaction.begin();
    try {
        // restore session custom attributes
        if (basketObject.sessionAttributes && Object.keys(basketObject.sessionAttributes).length) {
            sessionHelpers.restoreSessionVars(basketObject.sessionAttributes);
        }

        // Attempt to add all products
        results = basketObject.productLineItems.map((product) => {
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

        // clear profile custom attribute after products are added to cart
        customer.profile.custom.basketData = null;

        Transaction.commit();
    } catch (ex) {
        Transaction.rollback();
        Logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }

    // log product errors but don't error out
    var errors = results.filter((result) => result.error).map((result) => result.message).join(' | ');
    if (errors) {
        Logger.warn('Could not add one or more products to the cart. ' + errors);
    }
};

module.exports = {
    saveBasketData: saveBasketData,
    recreateBasket: recreateBasket
};
