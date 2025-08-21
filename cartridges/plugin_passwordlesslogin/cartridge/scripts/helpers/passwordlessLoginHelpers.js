'use strict';

const Cookie = require('dw/web/Cookie');
const LocalServiceRegistry = require('dw/svc/LocalServiceRegistry');
const Site = require('dw/system/Site');
const StringUtils = require('dw/util/StringUtils');

const currentSite = Site.getCurrent();

/**
 * get logger
 * @param {string} logCategory - the category of the logger
 * @returns {dw.system.Logger} logger instance
 */
const getLogger = (logCategory) => {
    const Logger = require('dw/system/Logger');
    return Logger.getLogger('plugin_passwordlesslogin', logCategory || 'general');
};

/**
 * get site preference value by name
 * @param {string} name - site preference name
 * @returns {string|null} the site preference
 */
const getSitePreference = (name) => {
    if (!name || !currentSite || !currentSite.preferences) return null;
    var sitePrefValue = Object.hasOwnProperty.call(currentSite.preferences.custom, name) ? currentSite.getCustomPreferenceValue(name) : null;
    if (sitePrefValue && Object.hasOwnProperty.call(sitePrefValue, 'value')) {
        sitePrefValue = sitePrefValue.value;
    }
    return sitePrefValue;
};

/**
 * gets default locale
 * @return {string} the current locale
 */
const getCurrentLocale = () => {
    var locale = request && request.locale ? request.locale : null;
    if (!locale) {
        locale = currentSite.getDefaultLocale();
    }

    if (locale === 'default') {
        locale = require('dw/web/Resource').msg('config.defaultLocale', 'config', 'en_US');
    }

    return locale;
};

const getCallbackUrl = () => {
    const URLAction = require('dw/web/URLAction');
    const URLUtils = require('dw/web/URLUtils');

    const logger = getLogger('getCallbackUrl');
    const locale = getCurrentLocale();
    const siteId = currentSite.getID();

    const action = 'PasswordlessLogin-Callback';

    // optional, used to set the hostname if http-host and https-host do not exist in the alias configuration
    const hostName = getSitePreference('hostname');

    try {
        if (siteId && locale) {
            if (hostName) {
                return URLUtils.https(new URLAction(action, siteId, locale, hostName)).toString();
            }
            return URLUtils.https(new URLAction(action, siteId, locale)).toString();
        }
    } catch (ex) {
        logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }
    return URLUtils.https(action).toString();
};

/**
 * Parse passwordless login callback post
 * @param {dw.system.Request} req - request object
 * @returns {Object} parsed JSON body
 */
const parsePasswordlessLoginCallback = (req) => {
    const Request = require('dw/system/Request');
    const logger = getLogger('parsePasswordlessLoginCallback');
    var parsedBody = {};
    if (!req) return parsedBody;
    var requestBody = null;

    // updated to support req as an instance of dw.system.Request or as the SFRA req wrapper object
    if (req instanceof Request && req.httpParameterMap) {
        requestBody = req.httpParameterMap.requestBodyAsString;
    } else if (req.body) {
        requestBody = req.body;
    }
    if (!requestBody) return parsedBody;
    try {
        parsedBody = JSON.parse(requestBody);
    } catch (ex) {
        logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }
    return parsedBody;
};

/**
 * Validates the SLAS token via the JWKS
 * @param {string} jwt - the JWT token to validate
 * @return {boolean} true if the token is valid, false otherwise
 */
const validateSLASToken = (jwt) => {
    const CacheMgr = require('dw/system/CacheMgr');
    const CertificateUtils = require('dw/crypto/CertificateUtils');
    const Encoding = require('dw/crypto/Encoding');
    const JWS = require('dw/crypto/JWS');
    const JWSHeader = require('dw/crypto/JWSHeader');
    const logger = getLogger('validateSLASToken');
    const scapiConfig = require('*/cartridge/scripts/config/scapiConfig');
    const scapiModel = require('*/cartridge/models/scapiModel');

    try {
        const jwtParts = jwt.split('.');
        if (jwtParts.length !== 3) {
            logger.error('Invalid JWT format - must have 3 parts');
            return false;
        }

        const encodedHeader = jwtParts[0];
        const encodedPayload = jwtParts[1];

        const jwsHeader = JWSHeader.parseEncoded(encodedHeader);
        const kid = jwsHeader.toMap().get('kid');

        if (!kid) {
            logger.error('JWT header missing kid');
            return false;
        }

        // Get JWKS from cache or fetch from slas
        const jwksCache = CacheMgr.getCache(scapiConfig.JWKS_CACHE_NAME);
        const jwksCacheKey = scapiConfig.JWKS_CACHE_KEY_PREFIX + '-' + kid;
        var jwk = jwksCache.get(jwksCacheKey, () => {
            const jwksResponse = scapiModel.getJWKS();
            if (jwksResponse.success) {
                const jwks = JSON.parse(jwksResponse.jwks);

                // Find the matching key by kid; SLAS rotates keys and provides a key set
                jwk = jwks.keys.find(key => key.kid === kid);
                if (jwk) {
                    return JSON.stringify(jwk);
                }
            }
            throw new Error('Failed to retrieve JWKS keys from SLAS service; cannot validate');
        });
        if (!jwk) {
            logger.error('No matching key found in JWKS for kid: ' + kid);
            return false;
        }

        // Parse the public key from JWK (needs string form)
        const publicKey = CertificateUtils.parsePublicKeyFromJWK(jwk);

        const jws = JWS.parse(jwt);

        const isValid = jws.verify(publicKey);

        if (isValid) {
            const base64urlDecode = (str) => {
                let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
                while (base64.length % 4) {
                    base64 += '=';
                }
                return Encoding.fromBase64(base64);
            };

            const payloadJson = base64urlDecode(encodedPayload);
            const payload = JSON.parse(payloadJson);

            // Check expiration
            const currentTime = Math.floor(Date.now() / 1000);
            if (payload.exp && payload.exp < currentTime) {
                logger.error('JWT has expired');
                return false;
            }

            return true;
        }
        logger.error('JWT signature verification failed');
        return false;
    } catch (error) {
        logger.error('Error validating JWT: ' + error.toString());
        return false;
    }
};

/**
 * Validates the callback from the passwordless login
 * @param {Object} parsedBody - the parsed request object
 * @param {string} slasCallbackToken - the JWT received from the SLAS service
 * @returns {Object} results object
 */
const validateCallback = (parsedBody, slasCallbackToken) => {
    const CustomerMgr = require('dw/customer/CustomerMgr');

    const logger = getLogger('validateCallback');
    const email = parsedBody.email_id || null;
    const login = parsedBody.login_id || null;
    const token = parsedBody.token || null;
    const customerId = parsedBody.customer_id || null;
    const pwdlessCustomer = login ? CustomerMgr.getCustomerByLogin(login) : null;

    const isSlasCallbackTokenValid = validateSLASToken(slasCallbackToken);

    // check that the token contains only digits
    const isTokenValid = token && /^\d+$/.test(token);

    const pwdlessCustomerEmail = pwdlessCustomer && pwdlessCustomer.profile ? pwdlessCustomer.profile.email : null;
    const pwdlessCustomerId = pwdlessCustomer ? pwdlessCustomer.ID : null;
    logger.debug('isSlasCallbackTokenValid: {0}, isTokenValid: {1}, email: {2}, customerId: {3}, pwdlessCustomerId: {4}, pwdlessCustomerEmail: {5}', isSlasCallbackTokenValid, isTokenValid, email, customerId, pwdlessCustomerId, pwdlessCustomerEmail);

    const success = !!(isSlasCallbackTokenValid && isTokenValid && email && customerId
        && pwdlessCustomerEmail
        && pwdlessCustomerId
        && String(pwdlessCustomerEmail).toLowerCase() === String(email).toLowerCase()
        && pwdlessCustomerId === customerId);

    return {
        success,
        email,
        token,
        pwdlessCustomer
    };
};

/**
 * Checks if the email value entered is correct format
 * @param {string} email - email string to check if valid
 * @returns {boolean} Whether email is valid
 */
const validateEmail = (email) => {
    var regex = /^[\w.%+-]+@[\w.-]+\.[\w]{2,6}$/;
    return regex.test(email);
};

/**
 * Searches customer profiles
 * @param {string} email - email to search profiles for
 * @returns {Object} a plain javascript object of matching profiles and external profile ID, if applicable
 */
const searchProfiles = (email) => {
    const CustomerMgr = require('dw/customer/CustomerMgr');
    const Resource = require('dw/web/Resource');

    const result = [];
    const profiles = CustomerMgr.searchProfiles('email = {0}', null, email).asList().toArray();
    if (profiles.length) {
        for (var i = 0; i < profiles.length; i++) {
            var profile = profiles[i];
            var credentials = profile.getCredentials();
            if (!credentials.isEnabled()) continue; // eslint-disable-line no-continue

            var profileObject = {
                email: email,
                login: credentials.getLogin(),
                externalProfileIds: [],
                oauthProvider: '',
                buttonText: Resource.msg('button.text.login.brand', 'login', null),
                buttonClass: '',
                buttonIcon: ''
            };

            var externalProfiles = profile.getCustomer().getExternalProfiles().toArray();
            if (externalProfiles.length) {
                profileObject.externalProfileIds = externalProfiles.map((extProfile) => String(extProfile.authenticationProviderID).toLowerCase());

                // set button text
                if (profileObject.externalProfileIds.length === 1) {
                    profileObject.oauthProvider = profileObject.externalProfileIds[0];
                    profileObject.buttonText = Resource.msg('button.text.login.' + profileObject.oauthProvider, 'login', null);
                    profileObject.buttonClass = `oauth-${profileObject.oauthProvider}`;
                    profileObject.buttonIcon = Resource.msg('button.icon.' + profileObject.oauthProvider, 'login', null);
                } else {
                    profileObject.buttonText = Resource.msgf('button.text.login.multi', 'login', null, profileObject.externalProfileIds.join(', '));
                }
            }

            result.push(profileObject);
        }
    }

    // updates results so that empty oAuthProvider (ecom login) is first and the IDPs are sorted desc (salesforce, google, facebook)
    result.sort((a, b) => (a.oauthProvider > b.oauthProvider) ? 1 : -1).reverse();
    result.unshift(result.pop()); // move last index to first position

    return result;
};

/**
 * Handles the authentication for passwordless login
 * @param {Object} params - an object containing login and email
 * @returns {Object} results object
 */
const handleAuth = ({ login, email }) => {
    const CustomerMgr = require('dw/customer/CustomerMgr');
    const Resource = require('dw/web/Resource');
    const status = {
        OK: 'OK',
        ERROR: 'ERROR',
        MULTI: 'MULTI',
        NOT_FOUND: 'NOT_FOUND'
    };
    const result = {
        status: status.OK,
        loginId: null,
        error: null,
        profiles: []
    };
    const logger = getLogger('handleAuth');
    const errorMessage = Resource.msg('error.message.passwordlesslogin.form', 'login', null);

    if (!login && (!email || !validateEmail(email))) {
        result.status = status.ERROR;
        result.error = errorMessage;
        return result;
    }

    var loginId = login || null;
    if (!loginId && email) {
        result.profiles = searchProfiles(email);
        // if we have more than 1 matching profile, have customer select correct login
        if (result.profiles.length === 1 && result.profiles[0] && result.profiles[0].login) {
            loginId = result.profiles[0].login;
        } else if (result.profiles.length > 1) {
            result.status = status.MULTI;
            result.message = Resource.msg('msg.passwordless.login.multi.heading', 'login', null);
            return result;
        }
    }

    // error if login has not been set
    if (!loginId) {
        logger.debug('email {0} or login {1} not found in the system', email, login);
        result.status = status.NOT_FOUND;
        result.error = errorMessage;
        return result;
    }

    // error if no profile is found for the login
    const pwdlessCustomer = CustomerMgr.getCustomerByLogin(loginId);
    if (!pwdlessCustomer) {
        logger.debug('getCustomerByLogin {0} not found in the system', loginId);
        result.status = status.NOT_FOUND;
        result.error = errorMessage;
        return result;
    }

    result.loginId = loginId;
    return result;
};

/**
 * Sends the email with passwordless login instructions
 * @param {string} email - email for passwordless login
 * @param {string} passwordlessToken - password less token
 * @param {Object} passwordlessCustomer - the customer requesting passwordless login
 */
const sendPasswordlessLoginEmail = (email, passwordlessToken, passwordlessCustomer) => {
    const Resource = require('dw/web/Resource');
    const emailHelpers = require('*/cartridge/scripts/helpers/emailHelpers');

    var objectForEmail = {
        passwordlessToken: passwordlessToken || '',
        firstName: passwordlessCustomer && passwordlessCustomer.profile ? passwordlessCustomer.profile.firstName : null,
        passwordlessCustomer: passwordlessCustomer
    };

    var emailObj = {
        to: email,
        subject: Resource.msg('msg.passwordless.login.subject', 'login', null),
        from: Site.current.getCustomPreferenceValue('customerServiceEmail') || 'no-reply@salesforce.com',
        type: emailHelpers.emailTypes.passwordlessLoginToken
    };

    emailHelpers.sendEmail(emailObj, '/account/password/passwordlessLoginEmail', objectForEmail);
};

/**
 * save cookies to HTTP response
 * @param {string[]} cookieStrings - array of set-Cookie header strings
 * @returns {Object} plain javascript object with cookie names and values
 */
const convertCookieStringsToObject = (cookieStrings) => {
    const logger = getLogger('convertCookieStringsToObject');
    var cookieObject = {};
    if (!cookieStrings || !cookieStrings.length) {
        logger.error('cookieStrings is empty or not an array');
        return cookieObject;
    }
    cookieStrings.toArray().forEach(function (cookieString) {
        var cookieParts = cookieString.split(';');
        var nameValue = cookieParts.shift().split('=');
        var name = nameValue.shift();
        var value = nameValue.join('=');
        value = decodeURIComponent(value);
        var newCookie = { value: value };
        cookieParts.forEach(function (part) {
            var sides = part.split('=');
            var key = sides.shift().trim().toLowerCase();
            value = sides.join('=');
            if (key === 'path') {
                newCookie.path = value;
            } else if (key === 'max-age') {
                newCookie.maxAge = parseInt(value, 10);
            }
        });
        cookieObject[name] = newCookie;
    });
    return cookieObject;
};

/**
 * Creates the cookie
 * @param {string}name - cookie to be created
 * @param {string}value - refresh_token to be set as value
 * @param {number}age - age of the cookie
 * @returns {dw.web.Cookie} - new persistent cookie
 */
const createCookie = (name, value, age) => {
    var newCookie = new Cookie(name, value);
    newCookie.setHttpOnly(false);
    newCookie.setSecure(true);
    if (age) {
        newCookie.setMaxAge(age);
    }
    newCookie.setPath('/');
    return newCookie;
};

/**
 * Retrieves cookie
 * @param {string}name - cookie to retrieve
 * @returns {dw.web.Cookie} retrieved refresh_token cookie
 */
const getCookie = (name) => {
    var refreshTokenCookie;
    var cookies = request.getHttpCookies();
    var cookieCount = cookies.getCookieCount();
    for (var i = 0; i < cookieCount; i++) {
        if (name === cookies[i].getName()) {
            refreshTokenCookie = cookies[i];
            break;
        }
    }
    return refreshTokenCookie;
};

/**
 * Removes cookie
 * @param {string} name - cookie to be removed
 * @param {dw.system.Response} resp - response object
 */
const removeCookie = (name, resp) => {
    var cookies = request.getHttpCookies();
    var cookieCount = cookies.getCookieCount();
    for (var i = 0; i < cookieCount; i++) {
        if (name === cookies[i].getName()) {
            var cookie = cookies[i];
            cookie.value = '';
            cookie.setMaxAge(0);
            cookie.setPath('/');
            resp.addHttpCookie(cookie);
            break;
        }
    }
};

/**
 *
 * @param {Object[]} cookiesToSet - cookies to be added to response object.
 * @property {string} cookieToSet.value - value of cookie.
 * @property {number} cookieToSet.maxAge - time to live for cookie.
 * @param {Object} response - response object to set the cookies to. {dw.system.Response} if SLAS was triggered from onSession.
 * {res.base} if SLAS was triggered from Login Page.
 * @param {string[]} requiredCookies - array of required cookie names to check
 * @returns {boolean} true if all required cookies were set, false otherwise
 */
const setCookiesToResponse = (cookiesToSet, response, requiredCookies) => {
    const config = require('*/cartridge/scripts/config/scapiConfig');
    var requiredCookiesSet = !(requiredCookies && requiredCookies.length);
    var setCookieNames = [];

    Object.keys(cookiesToSet).forEach(function (key) {
        var value = cookiesToSet[key].value + '';
        var maxAge = cookiesToSet[key].maxAge || null;
        if (!maxAge) {
            switch (key) {
                case config.REFRESH_TOKEN_COOKIE_NAME_REGISTERED:
                case config.REFRESH_TOKEN_COOKIE_NAME_GUEST:
                    maxAge = config.REFRESH_TOKEN_COOKIE_AGE;
                    break;
                case config.USID_COOKIE_NAME:
                    maxAge = config.USID_COOKIE_AGE;
                    break;
                case config.ACCESS_TOKEN_COOKIE_NAME:
                    maxAge = config.ACCESS_TOKEN_COOKIE_AGE;
                    break;
                default:
                    maxAge = null;
                    break;
            }
        }
        response.addHttpCookie(createCookie(key, value, maxAge));
        setCookieNames.push(key);
    });

    if (requiredCookies && requiredCookies.length) {
        requiredCookiesSet = requiredCookies.every(function (cookieName) {
            return setCookieNames.indexOf(cookieName) !== -1;
        });
    }

    return requiredCookiesSet;
};

/**
 * create cookie string
 * @param {Object} cookieObject - the cookie object to convert
 * @returns {string} cookie string
 */
const getCookieString = (cookieObject) => {
    var cookieString = '';
    if (cookieObject && Object.keys(cookieObject).length) {
        Object.keys(cookieObject).forEach((cookieName) => {
            if (cookieName && cookieObject[cookieName]) {
                cookieString += '; ' + cookieName + '=' + cookieObject[cookieName].value;
            }
        });
    }
    return cookieString;
};

/**
 * get usid from guest refresh token if cookie is present
 * @returns {Object} javascript results object
 */
const getUsidFromRefreshCookie = () => {
    const config = require('*/cartridge/scripts/config/scapiConfig');
    const result = { usid: null };
    var usidCookie = getCookie(config.USID_COOKIE_NAME);

    if (usidCookie && usidCookie.value) {
        result.usid = usidCookie.value;
    }

    return result;
};

/**
 * get base64 service credentials for specified service ID
 * @param {string} serviceId - service ID
 * @returns {string} base64 encoded service credentials
 */
const getEncodedServiceCredentials = (serviceId) => {
    var service = LocalServiceRegistry.createService(serviceId, {});
    if (
        service
        && service.configuration
        && service.configuration.credential
        && service.configuration.credential.user
        && service.configuration.credential.password
    ) {
        return StringUtils.encodeBase64(
            service.configuration.credential.user
            + ':'
            + service.configuration.credential.password
        );
    }

    return '';
};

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
    Object.keys(customAttributes).forEach(function (key) {
        sessionObj.custom[key] = customAttributes[key];
    });
    Object.keys(privacyAttributes).forEach(function (key) {
        sessionObj.privacy[key] = privacyAttributes[key];
    });
    return sessionObj;
};

/**
 * Parse request body
 @param {Object|dw.system.Request} req - request object
 * @returns {Object} parsed JSON body
 */
const parseRequestBody = (req) => {
    const logger = getLogger('parseRequestBody');
    var parsedBody = {};
    if (!req) return parsedBody;
    var requestBody = null;

    // updated to support req as an instance of dw.system.Request or as the SFRA req wrapper object
    if (req instanceof dw.system.Request && req.httpParameterMap) {
        requestBody = req.httpParameterMap.requestBodyAsString;
    } else if (req.body) {
        requestBody = req.body;
    }
    if (!requestBody) return parsedBody;
    try {
        parsedBody = JSON.parse(requestBody);
    } catch (ex) {
        logger.error(ex.toString() + ' in ' + ex.fileName + ':' + ex.lineNumber);
    }
    return parsedBody;
};

/**
 * restore session variables from custom cache
 * @param {Object} sessionVars - session variables to restore
 */
const restoreSessionVars = (sessionVars) => {
    if (!sessionVars || !Object.keys(sessionVars).length) return;

    // restore custom variables
    if (sessionVars.custom) {
        Object.keys(sessionVars.custom).forEach(function (key) {
            session.custom[key] = sessionVars.custom[key];
        });
    }

    // restore privacy variables
    if (sessionVars.privacy) {
        Object.keys(sessionVars.privacy).forEach(function (key) {
            session.privacy[key] = sessionVars.privacy[key];
        });
    }
};

/**
 * call internal controller to set session variables and collect all required cookies to apply to the response
 * @param {Object} cookiesToSet - cookies from auth result
 * @returns {Object} - cookies to be set
 */
const transferSessionVars = (cookiesToSet) => {
    const config = require('*/cartridge/scripts/config/scapiConfig');
    const scapiModel = require('*/cartridge/models/scapiModel');

    // call internal controller and save session variables to new session
    var authorizationHeader = getEncodedServiceCredentials(
        config.SERVICE_IDS.INTERNAL_CONTROLLER
    );

    if (!authorizationHeader) {
        throw new Error(
            'Service credentials were not set for "plugin_pwdless.internal-controller.cred", session attributes will not be restored!'
        );
    }

    var parameters = {
        authorizationHeader,
        cookieString: getCookieString(cookiesToSet),
        sessionVars: getSessionVars()
    };

    // call the controller service
    var svcResponse = scapiModel.saveSessionVars(parameters);
    if (svcResponse.status === 200) {
        return convertCookieStringsToObject(svcResponse.headers.get('set-cookie'));
    }

    if (svcResponse.status === 302) {
        var responseCookies = convertCookieStringsToObject(svcResponse.headers.get('set-cookie'));
        parameters.cookieString = getCookieString(responseCookies);
        svcResponse = scapiModel.saveSessionVars(parameters);
        if (svcResponse.ok) {
            // we want to return the original cookies from the 302 redirect
            return responseCookies;
        }
    }

    return cookiesToSet;
};

module.exports = {
    convertCookieStringsToObject,
    createCookie,
    getCallbackUrl,
    getCookie,
    getCurrentLocale,
    getEncodedServiceCredentials,
    getLogger,
    getSessionVars,
    getSitePreference,
    getUsidFromRefreshCookie,
    handleAuth,
    parsePasswordlessLoginCallback,
    parseRequestBody,
    removeCookie,
    restoreSessionVars,
    searchProfiles,
    sendPasswordlessLoginEmail,
    setCookiesToResponse,
    transferSessionVars,
    validateCallback,
    validateEmail,
    validateSLASToken
};
