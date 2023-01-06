'use strict';

const base = module.superModule || {};
const getSEOUrlScoped = base.getSEOUrl || null;

/**
 * Puts together the SEO URL from the httpPath and httpQueryString of a request
 * The httpPath will look like /on/demandware.store/Sites-RefArch-Site/en_US/Login-Show
 * @param {string} httpPath - the http path from the request url. This is the relative non SEO-optimized path
 * @param {string} queryString - the query string from the request url
 * @returns {dw.web.URL} url - the SEO optimized url path for the current page
 */
base.getSEOUrl = function (httpPath, queryString) {
    const Encoding = require('dw/crypto/Encoding');
    const URLAction = require('dw/web/URLAction');
    const URLParameter = require('dw/web/URLParameter');
    const URLUtils = require('dw/web/URLUtils');

    // if urlHelpers exist in plugin_slas, use it
    if (typeof getSEOUrlScoped === 'function') {
        return getSEOUrlScoped(httpPath, queryString);
    }

    var pathParts = httpPath.substr(1).split('/');

    // If there are 3 or less parts to the httpPath there is probably no specified controller so we direct to the home page
    if (pathParts.length <= 3) {
        return URLUtils.httpsHome();
    }

    // The action (aka the controller start node) is always the final part of the httpPath
    var action = new URLAction(pathParts[pathParts.length - 1]);

    var urlParts = [];
    if (queryString) {
        var qsParts = queryString.split('&');
        urlParts = qsParts.map(function (qsParam) {
            var paramParts = qsParam.split('=');

            if (paramParts[1]) {
                // The query parameter is a key/value pair, e.g. `?foo=bar`

                var key = paramParts[0];
                // if there are `=` characters in the parameter value, rejoin them
                paramParts.shift();
                var value = paramParts.join('=');

                return new URLParameter(key, value);
            }

            // The query parameter is not a key/value pair, e.g. `?queryparam`
            return new URLParameter(undefined, qsParam, false);
        });
    }
    urlParts.unshift(action);
    return Encoding.fromURI(URLUtils.url.apply(URLUtils, urlParts).toString());
};

module.exports = base;
