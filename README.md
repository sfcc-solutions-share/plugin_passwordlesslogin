# [Passwordless Login](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-passwordless-login.html) #

## Support

### :warning: PLEASE READ BEFORE USING THIS CARTRIDGE :warning: ###

This cartridge is maintained by the **Salesforce Community**. Salesforce Commerce Cloud and Salesforce Platform Technical Support do not support this project or its setup. Enhancements and defect resolution will be driven by the Salesforce Community. You are invited to [log an issue](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/issues/new/choose) or [submit a pull-request](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/compare) to advance this project.

----

## Overview

Passwordless login is a way to verify a user’s identity without using a password. It offers protection against the most prevalent cyberattacks, such as phishing and brute-force password cracking. Passwordless login systems use authentication methods that are more secure than regular passwords, including magic links, one-time codes, registered devices or tokens, and biometrics.

Please review the [Passwordless Login documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-passwordless-login.html) for more details.

With the Passwordless Login plug-in cartridge, you get the following benefits:

1. Allow shoppers to login without a password. An email is sent to your shopper with a link to login.
   - **Note**: This cartridge can also be customized to send an SMS message if SMS is preferred over email.
2. Passwordless Login works for ECOM registered customers, as well as customers that registered via an Identity Provider (IDP).
3. Existing guest carts will be merged with the registered customer cart after successful session bridge.
4. Existing guest `session.custom` and `session.private` attributes will be restored after successful session bridge.
   - **Note**: Please ensure only necessary session attributes are restored for your specific implementation.

### Screenshots

#### Sign in with Email
![Sign in with Email](docs/images/sign-in-with-email.png)

#### Sign in with Email - Modal
![Sign in with Email](docs/images/sign-in-with-email-modal.png)

#### If Multiple Matching Customers are Found
![Sign in with Email](docs/images/multiple-accts-modal.png)

### Stand-alone from plugin_slas

> Note: This cartridge was integrated as a stand-alone cartridge to plugin_slas. plugin_slas is **_NOT_** a prerequisite to take advantage of Passwordless Login.

Because `plugin_slas` and `plugin_passwordlesslogin` both utilize the SLAS APIs and session bridging, there are several shared metadata between the two cartridges. Shared metadata are outlined below.

#### Shared Metadata
| Attribute Name                   | Object            |
|----------------------------------|-------------------|
| clientIPHeaderName               | SitePreferences   |
| ocapiSessionBridgeURI_SLAS       | SitePreferences   |
| redirectURI_SLAS                 | SitePreferences   |
| sfcc-slas-auth                   | ServiceConfig     |
| sfcc-slas-ocapi-session-bridge   | ServiceConfig     |
| sfcc-slas-scapi-baskets          | ServiceConfig     |
| sfcc-slas-auth-cred              | ServiceCredential |
| sfcc-slas-scapi-cred-baskets     | ServiceCredential |
| sfcc-slas-auth-http              | ServiceProfile    |

#### Using `plugin_slas` + `plugin_passwordlesslogin`
If you are using `plugin_slas` alongside `plugin_passwordlesslogin`, there are a few settings you will need to double-check. Those are outlined below. There is a site preference (`isSlasPluginEnabled`) that allows you to specify if you are using `plugin_slas`. This function drives how the SLAS guest auth, access token, and refresh tokens are obtained. If you are using `plugin_slas`, a _**public**_ SLAS client ID is used but if you are not using `plugin_slas`, the `plugin_passwordlesslogin` cartridge assumes a _**private**_ SLAS client ID will be used.

1. Update `isSlasPluginEnabled` to true/yes if you are using `plugin_slas`. This determines how the guest access token is obtained. If `isSlasPluginEnabled` is true or the `app.plugin.slas.login` hook exists, `plugin_slas` will handle obtaining the guest access token onSession via a _**public**_ SLAS Client ID. If `isSlasPluginEnabled` is false, `plugin_passwordlesslogin` will handle obtaining the guess access token onSession via a _**private**_ SLAS client ID.
2. Update the `sfcc-slas-auth-cred` to use your SLAS client ID.
   - If you are using `plugin_slas`, set `User` field to your SLAS _**public**_ `client ID`
   - If you are NOT using `plugin_slas`:
     - Set `User` field to your SLAS _**private**_ `client ID`
     - Set `Password` field to your SLAS _**private**_ `client secret`.

### API Requests Outline
Below are the API requests needed for Passwordless Login.

In version 1.1.0, the SCAPI [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) endpoint is now used to restore guest baskets. In order for the `mergeBasket` endpoint to work correctly, you must pass the SLAS unique shopper ID (`usid`) returned in the guest access token response in both the `authorizePasswordlessCustomer` and `getPasswordLessAccessToken` requests.

When the guest JWT access token is decoded, it will contain a `gsid` and `usid` value. In order for `mergeBasket` call to restore the basket, the JWT access token returned from the `getPasswordLessAccessToken` must include those same `gsid` and `usid` values that were present in the guest JWT.

1. Obtain guest access token (required for [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) API call).
   - > **Note**: The `usid` value returned in [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken) responses will be passed in the Passwordless Login API calls below. This is required for the [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) API call to work successfully.
   - If using `plugin_slas` or for _**public**_ SLAS client IDs, this is done in two steps:
     1. [authorizeCustomer](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=authorizeCustomer)
     2. [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken), `grant_type` = `authorization_code_pkce`
   - For _**private**_ SLAS client IDs, this is done in a single step using your `client ID` and `client secret` for HTTP Basic authentication:
     1. [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken), `grant_type` = `client_credentials`
2. [authorizePasswordlessCustomer](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=authorizePasswordlessCustomer)
    - The `usid` value returned from the guest [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken) response should be passed as the `usid` key.
3. [getPasswordLessAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getPasswordLessAccessToken)
   - The `usid` value returned from the guest [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken) response should be passed as the `usid` key.
4. [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket): Merge data from the guest shopper's basket into the current shopper's active basket and delete the previous shopper's basket.
5. [Session Bridge](https://documentation.b2c.commercecloud.salesforce.com/DOC1/topic/com.demandware.dochelp/OCAPI/current/shop/Resources/Sessions.html): Exchanges a valid JWT returned from `getPasswordLessAccessToken` into a new session (`dwsid`)
6. [refreshToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken): To obtain a refresh token for longer duration times, you will want to call `oauth2/token` using the _same_ client ID you used in step 1 to obtain the guest access token. Ref: [~lines 160-172](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/blob/main/cartridges/plugin_passwordlesslogin/cartridge/scripts/util/scapiServiceFactory.js#L160). When refreshing the access token with a private client ID and client secret the refresh token is not regenerated. However, when refreshing the access token with a public client ID, the refresh token is always regenerated. The old refresh token is voided with every refresh call, so the refresh token on the client needs to be replaced to always store the new refresh token.
   - > **Note**: Refresh tokens for registered customers are only implemented if `plugin_slas` is enabled.
   - If using a _**public**_ SLAS client ID (i.e.: `plugin_slas`), you will pass `client_id` in the body of the request and remove the Authorization header.
   - If using a _**private**_ SLAS client ID, the Authorization Header will use Basic authentication with a base64-encoded string composed of the private client ID and client secret, separated by a colon (`:`): `BASIC clientId:clientSecret`.

## Cartridge Installation

**Note**: Requires minimum compatibility mode 21.2.

### Install and Upload the Cartridge

1. Clone this repository. The name of the top-level directory is `plugin_passwordlesslogin`.
2. From the `plugin_passwordlesslogin` directory, run `npm install`. This command installs all of the package dependencies.
3. From the `plugin_passwordlesslogin` directory, `npm run compile:scss`.
4. From the `plugin_passwordlesslogin` directory, `npm run compile:js`.

For more information on uploading the cartridge, see the following topic on the B2C Commerce Infocenter: [Upload Code for SFRA](https://documentation.b2c.commercecloud.salesforce.com/DOC2/index.jsp?topic=%2Fcom.demandware.dochelp%2Fcontent%2Fb2c_commerce%2Ftopics%2Fsfra%2Fb2c_uploading_code.html).

### Automated or Manual Configuration
Installation can be [automated](#automated-installation) via [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools) or [configured manually](#manual-installation).

### Automated Installation via [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools)

If you are using [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools) in your project, the following installation tasks are automated:

1. Create SLAS Private Client ID
2. Update Open Commerce Shop API Settings
3. Import all metadata
   - update and import Service Credentials
   - update and import Site Preferences
4. Update cartridge paths for selected site

#### Required Administration Tasks
To get started using the b2c-tools installation script, you will need to ensure the following tasks are completed prior to running the script commands:
1. Configure an Account Manager Client ID that:
    - Has `Roles` > `Commerce Cloud Developer Experience` > `Sandbox API User` with "All Sandboxes" scope.<br/>
      ![Account Manager Client ID](docs/images/client-api-user.png)
    - Set "Default Scopes" to:
   ```txt
      mail
      roles
      tenantFilter
      profile
      openId
      ```
    - Set "Token Endpoint Auth Method" to `client_secret_post`.
    - Set "Access Token Format" to `JWT`.
2. Configure the minimum configurations needed for Open Commerce Data API Settings
    - Go to **Administration** > **Site Development** > **Open Commerce API Settings**
    - Select **Data API** and **Global** from the available select boxes.
    - Update the **Data API** settings as follows:
    ```json
    {
        "_v": "19.5",
        "clients": [
            {
                "client_id": "[-------OCAPI Client ID-------]",
                "resources": [
                    {
                        "methods": ["get"],
                        "resource_id": "/code_versions",
                        "read_attributes": "(**)",
                        "write_attributes": "(**)"
                    },
                    {
                        "methods": ["patch", "delete"],
                        "resource_id": "/code_versions/*",
                        "read_attributes": "(**)",
                        "write_attributes": "(**)"
                    },
                    {
                        "methods": ["post"],
                        "resource_id": "/jobs/*/executions",
                        "read_attributes": "(**)",
                        "write_attributes": "(**)"
                    },
                    {
                        "methods": ["get"],
                        "resource_id": "/jobs/*/executions/*",
                        "read_attributes": "(**)",
                        "write_attributes": "(**)"
                    }
                ]
            }
        ]
    }
    ```
3. Setup Your .env File
   - Rename the example file 'sample.env' to '.env' in the root of the repository.
   - Open the .env file and edit the following information. Please update these values to reflect your sandbox environment's configuration properties.
   - Refer to [Configuration Values documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/commerce-api-configuration-values.html) for help setting the _short code_ and _organization ID_.
   ```
    SFCC_CONFIG=../dw.json
    SFCC_SHORT_CODE=qw1ert23
    SFCC_ORGANIZATION_ID=f_ecom_abcd_001
    SFCC_SLAS_TENANT_MERCHANT_NAME=Salesforce
    SFCC_SLAS_TENANT_DESC=Tenant for API Access
    SFCC_SLAS_TENANT_CONTACT=Admin User
    SFCC_SLAS_TENANT_EMAIL=admin@salesforce.com
    ```
4. Ensure your Account Manager **Client ID** and **Client Secret** created/updated in Step 1 are available to b2c-tools in one of the following ways:
   1. Environment Variables
      - `SFCC_CLIENT_ID=db96c6bd-201a-43b2-9a38-3b96f5863ddb`
      - `SFCC_CLIENT_SECRET=p@ssw0rd`
   2. CLI Arguments (see `b2c-tools --help`)
      - `b2c-tools --client-id db96c6bd-201a-43b2-9a38-3b96f5863ddb --client-secret p@ssw0rd`
   3. A `dw.json` configuration file (path can be changed with the `--config` option):
   ```json
    {
        "name": "abcd-001",
        "active": true,
        "hostname": "abcd-001.dx.commercecloud.salesforce.com",
        "username": "test@salesforce.com",
        "password": "...",
        "code-version": "version1",
        "client-id": "...",
        "client-secret": "..."
    }
    ```

#### Automated Commands
Once the [Required Administration Tasks](#required-administration-tasks) above are completed, you are ready to run the install scripts listed below:
```shell
# deploy passwordless login feature
# 1. creates SLAS private client
# 2. updates and imports service definitions and site preferences
# 3. add cartridge to cartridge path
# 4. updates OCAPI settings
npm run pwdless:deploy

# get raw configuration of passwordless feature
# displays generated client ID and secret, applied sites
npm run pwdless:get

#{
#  "featureName": "Passwordless Login",
#  "lastModified": "2022-08-30T07:16:53.402Z",
#  "creationDate": "2022-08-30T07:16:53.401Z",
#  "vars": {
#    "orgID": "f_ecom_abcd_001",
#    "pwdlessClientID": "b3ffdb7c-9903-43ee-9e96-9c7da542116w",
#    "pwdlessClientSecret": "1385da826da0410f8f54674c01e8e552",
#    "appliedSites": [
#      "RefArch"
#    ]
#  }
#}

# remove feature
# 1. removes from cartridge path
# 2. disables site preference
# 3. deletes SLAS private client
npm run pwdless:remove
```

### Manual Installation

#### Create SLAS Private Client ID

Before installing the Passwordless Login plug-in cartridge, you must complete the following administration tasks using the SLAS Admin endpoints of the B2C Commerce API. Instructions for each task are provided in the [Passwordless Login API documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-passwordless-login.html#configure-a-slas-private-client).

1. [Set Up an API Client for SLAS Admin Use](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html#create-a-slas-client)
2. [Request an Access Token](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html#get-a-slas-admin-token)
3. [Create a SLAS Tenant](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html#create-a-slas-tenant)
4. [Set Up a Private Client with the `sfcc.pwdless_login` and `sfcc.shopper-baskets-orders.rw` scopes](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html#example-request:-create-a-private-slas-client)
   - required scopes: `sfcc.pwdless_login` and `sfcc.shopper-baskets-orders.rw`
   - `redirectUri` array in your request must include a URL like this: `https://$HOST/on/demandware.store/Sites-$SITE-Site/default/SLASCallback-RetrieveCode`. The value of redirectUri must match the site preference for Redirect URI - SLAS Login, which is set later in Business Manager.
   - `callbackUri` array in your request must include a URL like this: `https://$HOST/on/demandware.store/Sites-$SITE-Site/default/PasswordlessLogin-Callback`. The Callback URI field does not support wildcards. Always include the full URL for a callback, including the protocol and each applicable locale for your site.

#### Example request for setting up a private client ID
```txt
curl "https://$SFCC_SCAPI_SHORTCODE.api.commercecloud.salesforce.com/shopper/auth-admin/v1/tenants/$SFCC_SCAPI_TENANTID/clients/$SLAS_CLIENT_ID" \
--request 'PUT'
--header 'Content-Type: application/json' \
--header 'Authorization: Bearer $SFCC_ACCESS_TOKEN' \
--data-raw '{
    "clientId": "'"$SLAS_CLIENT_ID"'",
    "secret": "'"$SLAS_CLIENT_SECRET"'",
    "isPrivateClient": true,
    "name": "Passwordless Private Client",
    "channels": [
        "RefArch",
        "RefArchGlobal"
    ],
    "scopes": [
        "sfcc.pwdless_login",
        "sfcc.shopper-baskets-orders.rw"
    ],
    "callbackUri": [
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/default/PasswordlessLogin-Callback",
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/en_US/PasswordlessLogin-Callback"
    ],
    "redirectUri": [
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/default/SLASCallback-RetrieveCode",
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/en_US/SLASCallback-RetrieveCode"
    ]
}'
```

#### Configure Cartridge in Business Manager

To configure the plug-in cartridge, log in to Business Manager as an Administrator and perform the following tasks:

#### Update Cartridge Path

This plugin requires the `app_storefront_base` cartridge.

1. Log in to Business Manager.
2. Go to **Administration** > **Sites** > **Manage Sites**.
3. Select the site that you want to use Passwordless Login.
4. Click the **Settings** tab.
5. In the **Cartridges** field, add the new cartridge path: `plugin_passwordlesslogin`. It must be added _before_ the path for `app_storefront_base`. Example path: `plugin_passwordlesslogin:app_storefront_base`

##### Optional: plugin_slas
If you are using this cartridge alongside the [plugin_slas cartridge](https://github.com/SalesforceCommerceCloud/plugin_slas] cartridge), your cartridge path should be `plugin_passwordlesslogin:plugin_slas:app_storefront_base`
#### Import services.xml

1. Go to **Administration** > **Operations** > **Import & Export**.
2. Under **Import & Export Files**, click **Upload**.
3. Click **Choose File**.
4. Go to `plugin_passwordlesslogin/features/pwdless_login/migrations/pwdless_login_services`.
5. Select `services.xml`.
6. Click **Upload**.
7. After the file has completed uploading, click **Back**.
8. Under **Services**, click **Import**.
9. Select `services.xml` and click **Next**.
10. After the file has finished validating, click **Next**.
11. Select **MERGE** and click **Import**.

#### Update Service Credentials

> Note: These values can also be provided by editing the configuration in [services.xml](features/pwdless_login/migrations/pwdless_login_services/services.xml) prior to importing the file.

To configure the service credentials, you will need the following configuration values:

-   The _short code_ for your B2C Commerce instance. (Example: `qw1ert23`)
-   The _organization ID_ for your B2C Commerce instance. (Example: `f_ecom_abcd_001`)
-   The _private client ID_ used when setting up the private client in the [Create SLAS Private Client ID](#create-slas-private-client-id) step. (Example: `da422690-7800-41d1-8ee4-3ce983961078`)

For more information about the short code and organization ID, see [Commerce API Configuration Values](https://developer.salesforce.com/docs/commerce/commerce-api/guide/commerce-api-configuration-values.html). For more information about the client ID, see the [SLAS Admin API documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html).

To update your configuration, follow these steps:

1. Go to **Administration** > **Operations** > **Services**.
2. Select the **Credentials** tab.
3. Click on `sfcc-slas-scapi-passwordless-cred` to edit the credential.
4. Set `URL` to `https://{shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/{orgId}/oauth2/passwordless`, replacing `{shortCode}` and `{orgId}` with your short code and organization ID, respectively.
5. Set `User` to your SLAS private `client ID`.
6. Set `Password` to your SLAS private `client secret`.
7. Click **Apply** to save the changes.
8. Click on `sfcc-slas-auth-cred` to edit the credential.
9. Set `URL` to `https://{shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/{orgId}/oauth2`, replacing `{shortCode}` and `{orgId}` with your short code and organization ID, respectively.
10. Update `User`/`Password`
    - If you are using `plugin_slas`, set `User` field to your SLAS _**public**_ `client ID`
    - If you are _NOT_ using `plugin_slas`:
        - Set `User` field to your SLAS _**private**_ `client ID`.
        - Set `Password` field to your SLAS _**private**_ `client secret`.
11. Click **Apply** to save the changes.
12. Click on `sfcc-slas-scapi-cred-baskets` to edit the credential.
13. Set `URL` to `https://{shortCode}.api.commercecloud.salesforce.com/checkout/shopper-baskets/v1/organizations/{orgId}`, replacing `{shortCode}` and `{orgId}` with your short code and organization ID, respectively.

#### Import system-objecttype-extensions.xml

1. Go to **Administration** > **Site Development** > **Import & Export**.
2. Under **Import & Export Files**, click **Upload**.
3. Click **Choose File**.
4. Go to `plugin_passwordlesslogin/features/pwdless_login/migrations/pwdless_login_meta/meta`.
5. Select `system-objecttype-extensions-passwordless-login.xml`.
6. Click **Upload**.
7. After the file has completed uploading, click **Back**.
8. Under **Meta Data**, click **Import**.
9. Select `system-objecttype-extensions-passwordless-login.xml` and click **Next**.
10. After the file has finished validating, click **Import**.

#### Update Passwordless Login Plugin Custom Preferences

To configure the custom preferences, you will need the following configuration values:

-   The _hostname_ of your B2C Commerce instance. (Example: `abcd-001.dx.commercecloud.salesforce.com`)
-   The _site ID_ for the site you are configuring. (Example: `RefArch`)
-   The _OCAPI version_ you are using. (Example: `v22_4`)

To update your configuration, follow these steps:

1. Go to **Merchant Tools** > **Site Preferences** > **Custom Preferences** > **Passwordless Login**.
2. Set **Enable Passwordless Login** (`enablePasswordlessLogin`) to **Yes**.
3. Set **SFCC OCAPI Session Bridge URI** (`ocapiSessionBridgeURI_SLAS`) to `https://{hostName}/s/{siteId}/dw/shop/{ocapiVersion}/sessions`, replacing `{hostName}`, `{siteId}`, and `{ocapiVersion}` with the hostname, site ID, and OCAPI version, respectively.
4. Set **Plugin SLAS Enabled?** (`isSlasPluginEnabled`) to **Yes** if you are using this cartridge in combination with the `plugin_slas` cartridge.
5. Set **Redirect URI - SLAS Login** (`redirectURI_SLAS`) to the redirect URI you previously configured (e.g: `https://{hostName}/on/demandware.store/Sites-{siteId}-Site/default/SLASCallback-RetrieveCode`)
6. Set **Passwordless Login Callback Secret Key** (`passwordlessLoginCallbackSecretKey`). This key is appended to the call back URL as a querystring parameter. It is used to [verify the authenticity](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/blob/main/cartridges/plugin_passwordlesslogin/cartridge/scripts/helpers/passwordlessLoginHelpers.js#L39) of the callback request.

#### Enable IP/Geolocation tracking

To enable client IP-based services, such as geo-location, you must set a custom Client IP Header Name. Otherwise, B2C Commerce will use the network connection source address (ie. your CDN).

1. Go to **Merchant Tools** > **SEO** > **Customer CDN Settings**.
2. In the Dynamic Content section, enter `x-client-ip` in the Client IP Header Name and click Save.

**Note**: `x-client-ip` is the default Client IP Header Name set in this plugin. If you have already set a different value in the Client IP Header Name field in Business Manager, you should instead update the `Client IP Header Name` property in Custom Preferences to match what is already set.

#### Update Open Commerce Shop API Settings

1. Go to **Administration** > **Site Development** > **Open Commerce API Settings**.
2. Select **Shop API** from the available select boxes.
3. Update the **Shop API** settings as follows:
    ```json
    {
        "_v": "19.5",
        "clients": [
            {
                "client_id": "[-------Passwordless Private Client ID-------]",
                "resources": [
                    {
                        "resource_id": "/sessions",
                        "methods": ["post"],
                        "read_attributes": "(**)",
                        "write_attributes": "(**)"
                    }
                ]
            }
        ]
    }
    ```

----

## Troubleshooting Checklist
Below is a checklist to help troubleshoot potential issues.

1. [ ] Configured private client ID with `sfcc.pwdless_login` and `sfcc.shopper-baskets-orders.rw` scopes.
2. [ ] Ensure `callbackUri` have been configured on your private client ID. The Callback URI field does not support wildcards. Always include the full URL for a callback, including the protocol and each applicable locale for your site.
3. [ ] Ensure [OCAPI shop API](#update-open-commerce-shop-api-settings) includes the `/sessions` resource for your **Private Client ID**.
4. [ ] Ensure your Private **Client ID** and **Client Secret** have been set in your [service credentials](#update-service-credentials).
5. [ ] Temporarily remove storefront password protection on your site. This is required in order for the POST callback to work.
   - **Administration** > **Sites** > **Manage Sites** > Click on Site Name (ex: `RefArch`) > **Site Status** tab > Site Status = **Online**
6. [ ] Ensure **Passwordless Login Callback Secret Key** (`passwordlessLoginCallbackSecretKey`) site preference has been set. This key is appended to the call back URL as a querystring parameter. It is used to [verify the authenticity](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/blob/main/cartridges/plugin_passwordlesslogin/cartridge/scripts/helpers/passwordlessLoginHelpers.js#L39) of the callback request.

## Contributing

### Lint and Build your code

Before committing code to this project, please run the following scripts and ensure they run without error.
1. `npm run lint`
2. `npm run compile:scss`
3. `npm run compile:js`

## :tada: :raised_hands: Thank You :raised_hands: :tada:

A special thank you to [Charles Lavery ](https://github.com/clavery/) for creating [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools) which allows for the fully automated installation of this cartridge, including creating the SLAS private client :rocket: Thank you!

## License

Licensed under the current NDA and licensing agreement in place with your organization. (This is explicitly **not** open source licensing.)

### Support

**This project should not be treated as Salesforce Product.** It is a tool and strategy for B2C projects. Customers and partners implement this at-will with no expectation of roadmap, technical support, defect resolution, production-style SLAs.

This project is maintained by the **Salesforce Community**. Salesforce Commerce Cloud or Salesforce Platform Technical Support do not support this project or its setup.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.

For feature requests or bugs, please open a [GitHub issue](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/issues).
