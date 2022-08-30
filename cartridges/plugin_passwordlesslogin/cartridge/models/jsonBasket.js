'use strict';

/**
 * Returns an array of product line items in the basket
 @param {dw.order.LineItemCtnr} basket - current basket
 * @returns {Object} an array
 */
const getProductLineItems = (basket) => {
    var lineItems = [];

    var productLineItems = basket.getProductLineItems().iterator();
    while (productLineItems !== null && productLineItems.hasNext()) {
        var productLineItem = productLineItems.next();
        var lineItem = {
            pid: productLineItem.productID,
            qty: productLineItem.quantityValue,
            uuid: productLineItem.UUID,
            parentUuid: productLineItem.parent ? productLineItem.parent.UUID : null,
            priceValue: productLineItem.priceValue,
            adjustedPrice: productLineItem.adjustedPrice.value,
            currencyCode: productLineItem.adjustedPrice.currencyCode,
            optionProductLineItem: productLineItem.optionProductLineItem,
            bundledProductLineItem: productLineItem.bundledProductLineItem,
            bonusProductLineItem: productLineItem.bonusProductLineItem,
            custom: {}
        };

        Object.keys(productLineItem.getCustom()).forEach((key) => { // eslint-disable-line no-loop-func
            lineItem.custom[key] = productLineItem.custom[key];
        });

        lineItems.push(lineItem);
    }

    return lineItems;
};

/**
 * @param {dw.order.LineItemCtnr} basket - current basket
 * @constructor
 */
function JsonBasket(basket) {
    const Logger = require('dw/system/Logger');
    const sessionHelpers = require('*/cartridge/scripts/helpers/sessionHelpers');

    if (!basket) {
        this.basketObject = null;
        this.jsonBasket = null;
    } else {
        try {
            this.basketObject = {
                productLineItems: getProductLineItems(basket),
                custom: {},
                sessionAttributes: sessionHelpers.getSessionVars()
            };
            // save basket custom attributes
            Object.keys(basket.getCustom()).forEach((key) => {
                this.basketObject.custom[key] = basket.custom[key];
            });
        } catch (ex) {
            Logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
        }
        this.jsonBasket = JSON.stringify(this.basketObject);
    }
}

module.exports = JsonBasket;
