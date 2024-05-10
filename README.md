# [Passwordless Login](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-passwordless-login.html) #

### :warning: PLEASE READ BEFORE USING THIS CARTRIDGE :warning: ###

This cartridge is maintained by the **Salesforce Community**. Salesforce Commerce Cloud and Salesforce Technical Support do not support this project or its setup. Enhancements and defect resolution will be driven by the Salesforce Community. You are invited to [log an issue](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/issues/new/choose) or [submit a pull-request](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/compare) to advance this project.

----

## Table of Contents
<details open><summary>Click to open/close</summary>

- [Overview](#overview)
  - [Screenshots](#screenshots)
- [plugin_slas Compatibility](#plugin_slas-compatibility)
  - [Using plugin_slas + plugin_passwordlesslogin](#using-plugin_slas--plugin_passwordlesslogin)
- [API Requests Outline](#api-requests-outline)
    - [Shell Script with Passwordless Login API Requests](#shell-script-with-passwordless-login-api-requests)
- [Cartridge Installation](#cartridge-installation)
  - [Get Started](#get-started)
  - [Install and Upload the Cartridges](#install-and-upload-the-cartridges)
  - [Automated or Manual Configuration](#automated-or-manual-configuration)
  - [Automated Installation via b2c-tools](#automated-installation-via-b2c-tools)
    - [Required Administration Tasks](#required-administration-tasks)
    - [Automated Commands](#automated-commands)
  - [Manual Installation](#manual-installation)
    - [Create SLAS Private Client ID](#create-slas-private-client-id)
    - [Configure Cartridges in Business Manager](#configure-cartridges-in-business-manager)
    - [Import zipped metadata via Site Import & Export](#import-zipped-metadata-via-site-import--export)
    - [Import singular metadata files via Import & Export](#import-singular-metadata-files-via-import--export)
      - [Import Services](#import-services)
      - [Import Passwordless Login Metadata](#import-passwordless-login-metadata)
      - [Import SLAS Metadata](#import-slas-metadata)
    - [Update Service Credentials](#update-service-credentials)
    - [Update Passwordless Login Custom Preferences](#update-passwordless-login-custom-preferences)
    - [Enable IP/Geolocation tracking](#enable-ipgeolocation-tracking)
    - [Update Open Commerce Shop API Settings](#update-open-commerce-shop-api-settings)
- [Troubleshooting Checklist](#troubleshooting-checklist)
</details>

## Overview

Passwordless login is a way to verify a user's identity without using a password. It offers protection against the most prevalent cyberattacks, such as phishing and brute-force password cracking. Passwordless login systems use authentication methods that are more secure than regular passwords, including magic links, one-time codes, registered devices or tokens, and biometrics.

Please review the [Passwordless Login documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/slas-passwordless-login.html) for more details.

With the Passwordless Login plug-in cartridge, you get the following benefits:

1. Allow shoppers to login without a password. An email is sent to your shopper with a single-use code to login.
   - **Note**: This cartridge can also be customized to send an SMS message if SMS is preferred over email.
2. Passwordless Login works for registered customers, as well as customers that registered via an Identity Provider (IDP).
3. Existing guest carts will be merged with the registered customer cart after successful session bridge.
4. Existing guest `session.custom` and `session.private` attributes will be restored after successful session bridge.
   - **Note**: Please ensure only necessary session attributes are restored for your specific implementation.

### Screenshots

#### Sign in with Single-Use Code
![Sign in with Single-Use Code](docs/images/sign-in-with-code.png)

#### Sign in with Single-Use Code Modal
![Sign in with Single-Use Code Modal](docs/images/sign-in-with-code-modal.png)

#### If Multiple Matching Customers are Found
![Sign in with Email](docs/images/multiple-accts-modal.png)

#### Submit Single-Use Code
![Submit Single-Use Code](docs/images/submit-code.png)

## plugin_slas Compatibility

> :information_source: Note: plugin_slas is **_NOT_** a prerequisite to take advantage of Passwordless Login.

### Supported Version:
[7.3.0](https://github.com/SalesforceCommerceCloud/plugin_slas/releases/tag/v7.3.0)

Because `plugin_slas` and `plugin_passwordlesslogin` both utilize the SLAS APIs for session bridging, cart merge service, and restoring custom attributes, the metadata and much of the functionality is shared between the two repositories. Included in this repository is a cartridge, `plugin_slas_lite`, which includes the code you need for establishing a guest `usid` that is needed for merging carts. If you are already using `plugin_slas`, you can ignore the `plugin_slas_lite` cartridge.

#### Using `plugin_slas` + `plugin_passwordlesslogin`
If you are using `plugin_slas` alongside `plugin_passwordlesslogin`, there are a few settings you will need to double-check. Those are outlined below. There is a site preference (`isSlasPluginEnabled`) that allows you to specify if you are using `plugin_slas`. This preference drives how the SLAS guest auth, access token, and refresh tokens are obtained.

1. Update `isSlasPluginEnabled` to true/yes if you are using `plugin_slas`.
2. If you are using `plugin_slas`, you do not need the included `plugin_slas_lite` cartridge.
3. Update the `plugin_slas.scapi.auth.cred` to use your SLAS client ID.
   - If you are using a public client ID:
     - `User`: your _**public**_ client ID
   - If you are using a private client ID:
     - `User`: your _**private**_ client ID
     - `Password`: your _**private**_ client secret

## API Requests Outline
Below are the API requests needed for Passwordless Login.

The SCAPI [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) endpoint is used to restore guest baskets. In order for the `mergeBasket` endpoint to work correctly, you must pass the SLAS unique shopper ID (`usid`) returned in the guest access token response to the `authorizePasswordlessCustomer` request.

When the guest JWT access token is decoded, it will contain a `gsid` and `usid` value. In order for `mergeBasket` call to restore the basket, the JWT access token returned from the `getPasswordLessAccessToken` must include those same `gsid` and `usid` values that were present in the guest JWT.

1. Obtain guest access token (required for [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) API call).
   - > **Note**: The `usid` value returned in [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken) responses will be passed in the Passwordless Login API calls below. This is required for the [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket) API call to work successfully.
   - For _**public**_ SLAS client IDs, this is done in two steps:
     1. [authorizeCustomer](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=authorizeCustomer)
     2. [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken), `grant_type` = `authorization_code_pkce`
   - For _**private**_ SLAS client IDs, this is done in a single step using your `client ID` and `client secret` for HTTP Basic authentication:
     1. [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken), `grant_type` = `client_credentials`
2. [authorizePasswordlessCustomer](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=authorizePasswordlessCustomer)
    - The `usid` value returned from the guest [getAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken) response should be passed as the `usid` key.
3. [getPasswordLessAccessToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getPasswordLessAccessToken)
4. [mergeBasket](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-baskets?meta=mergeBasket): Merge data from the guest shopper's basket into the current shopper's active basket and delete the previous shopper's basket.
5. [Session Bridge](https://developer.salesforce.com/docs/commerce/b2c-commerce/references/ocapi-shop-api?meta=Exchange%2BJWT): Exchanges a valid JWT returned from `getPasswordLessAccessToken` into a new session (`dwsid`)
6. [refreshToken](https://developer.salesforce.com/docs/commerce/commerce-api/references/shopper-login?meta=getAccessToken): To obtain a refresh token for longer duration times, you will want to call `oauth2/token` using the _same_ client ID you used in step 1 to obtain the guest access token. When refreshing the access token with a private client ID and client secret, the refresh token is **_not_** regenerated. However, when refreshing the access token with a public client ID, the refresh token is always regenerated. The old refresh token is voided with every refresh call, so the refresh token on the client needs to be replaced to always store the new refresh token.
   - > **Note**: Refresh tokens for registered customers are only implemented if `plugin_slas` is enabled.
   - If using a _**public**_ SLAS client ID, you will pass `client_id` in the body of the request and remove the Authorization header.
   - If using a _**private**_ SLAS client ID, the Authorization Header will use Basic authentication with a base64-encoded string composed of the private client ID and client secret, separated by a colon (`:`): `BASIC clientId:clientSecret`.

### Shell Script with Passwordless Login API Requests
[passwordless-login.sh](docs/scripts/passwordless-login.sh) is a shell script that demonstrates the API requests needed for Passwordless Login. This script uses `curl` to make the API requests. You can run this script in your terminal to see the API requests in action.

## Cartridge Installation

**Note**: Requires minimum compatibility mode 21.2.

### Get Started

The repo contains three cartridges:

1. `plugin_passwordlesslogin`: This cartridge includes the SFRA implementation for the passwordless login implementations.
2. `plugin_slas_lite`: This cartridge includes the code needed for integrating with SLAS, which includes session bridging, merge basket, and restoring sessions variables. If you are already using `plugin_slas`, you can ignore the `plugin_slas_lite` cartridge and use the [supported version](#supported-version) of `plugin_slas` instead.

| **Cartridge Name**         | **Description**                            | SFRA w/o `plugin_slas` | SFRA with `plugin_slas` | PWA-Kit / Composable |
|----------------------------|--------------------------------------------|------------------------|-------------------------|----------------------|
| `plugin_passwordlesslogin` | SFRA implementation for passwordless login | :heavy_check_mark:     | :heavy_check_mark:      | :heavy_check_mark:   |
| `plugin_slas_lite`         | SLAS service integrations                  | :heavy_check_mark:     | :x:                     | :x:                  |

### Install and Upload the Cartridges

1. Clone this repository. The name of the top-level directory is `plugin_passwordlesslogin`
2. Open a command prompt to the top-level folder in the `plugin_passwordlesslogin` repository
3. Edit the `paths` property in the `package.json` file. This property should contain relative paths to the local directories containing the Storefront Reference Architecture repository and the repositories of the other supported plugins. For example:
```
  "paths": {
    "base": "../storefront-reference-architecture/cartridges/app_storefront_base/",
    "applepay": "../plugin-applepay/cartridges/plugin_applepay/",
    "datadownload": "../plugin_datadownload/cartridges/plugin_datadownload",
    "giftregistry": "../plugin_giftregistry/cartridges/plugin_giftregistry",
    "instorepickup": "../plugin_instorepickup/cartridges/plugin_instorepickup/",
    "productcompare": "../plugin_productcompare/cartridges/plugin_productcompare",
    "sitemap": "../plugin_sitemap/cartridges/plugin_sitemap",
    "wishlist": "../plugin_wishlists/cartridges/plugin_wishlists",
    "commercepayments": "../plugin_commercepayments/cartridges/plugin_commercepayments"
  }
```
**Note**: If you don't want to use a supported plugin, remove the reference to the plugin from the `paths` property.
4. Enter the following command: `npm install`. (This command installs all of the package dependencies required for this plugin.)
5. Enter the following command: `npm run compile:js`.
6. Enter the following command: `npm run compile:scss`.
7. Create a `dw.json` file in the root directory of the repository. Providing a [WebDAV access key from BM](https://help.salesforce.com/s/articleView?id=cc.b2c_access_keys_for_business_manager.htm&type=5) in the `password` field is optional, as you will be prompted if it is not provided.
```json
{
    "hostname": "abcd-001.dx.commercecloud.salesforce.com",
    "username": "AM username like me.myself@company.com",
    "password": "your_webdav_access_key",
    "code-version": "version_to_upload_to"
}
```
8. Enter the following command: `npm run uploadCartridge`.

For more information on uploading the cartridge, see the following topic: [Get Started with SFRA](https://developer.salesforce.com/docs/commerce/sfra/guide/b2c-build-sfra.html).

### Automated or Manual Configuration
Installation can be [automated](#automated-installation-via-b2c-tools) via [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools) or [configured manually](#manual-installation).

### Automated Installation via [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools)

If you are using [b2c-tools](https://github.com/salesforceCommerceCloud/b2c-tools) in your project, the following installation tasks are automated:

1. Create SLAS Private Client ID
2. Update Open Commerce Shop API (OCAPI) Settings
3. Import all metadata
   - update and import service credentials
   - update and import site preferences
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
        "client-secret": "...",
        "shortCode": "qw1ert23"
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
4. [Set Up a Private Client with the required scopes](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html#example-request:-create-a-private-slas-client)
   - required scopes:
     - `c_passwordlessLogin_r`
     - `sfcc.pwdless_login`,
     - `sfcc.session_bridge`
     - `sfcc.shopper-baskets-orders.rw`
   - `redirectUri` array in your request must include a URL like this: `http://localhost:3000/callback`. The value of redirectUri must match the site preference for Redirect URI - SLAS Login, which is set later in Business Manager.
   - `callbackUri` array in your request must include a URL like this: `https://$HOST/on/demandware.store/Sites-$SITE-Site/default/PasswordlessLogin-Callback`. The Callback URI field does not support wildcards. Always include the full URL for a callback, including the protocol and each applicable locale for your site.

##### Example request for setting up a private client ID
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
        "c_passwordlessLogin_r",
        "sfcc.pwdless_login",
        "sfcc.session_bridge",
        "sfcc.shopper-baskets-orders.rw"
    ],
    "callbackUri": [
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/default/PasswordlessLogin-Callback",
        "https://abcd-001.dx.commercecloud.salesforce.com/on/demandware.store/Sites-RefArch-Site/en_US/PasswordlessLogin-Callback",
        "https://kv7kzm78.api.commercecloud.salesforce.com/custom/passwordless-login/v1/organizations/f_ecom_abcd_001/callback"
    ],
    "redirectUri": [
        "http://localhost:3000/callback",
        "https://*.mobify-storefront.com/callback"
    ]
}'
```

#### Configure Cartridges in Business Manager

To configure the plug-in cartridge, log in to Business Manager as an Administrator and perform the following tasks:

This plugin requires the `app_storefront_base` cartridge.

1. Log in to Business Manager.
2. Go to **Administration** > **Sites** > **Manage Sites**.
3. Select the site that you want to use Passwordless Login.
4. Click the **Settings** tab.
5. In the **Cartridges** field, add `plugin_passwordlesslogin` and `plugin_slas_lite` to the cartridge path. They must be added _before_ the path for `app_storefront_base`.
   - Example paths:
     - SFRA w/o plugin_slas: `plugin_slas_lite:plugin_passwordlesslogin:plugin_cartridge_merge:app_storefront_base`
     - SFRA with plugin_slas: `plugin_passwordlesslogin:plugin_slas:plugin_cartridge_merge:app_storefront_base`

#### Import zipped metadata via Site Import & Export
To import all required metadata in a single zipped file, follow the steps below:

1. Zip the [_pwdless_login_meta](./features/pwdless_login/migrations/_pwdless_login_meta) folder by running `npm run siteimport:zip` from the root of the repo (or manually zip the folder)
2. Log in to Business Manager
3. Go to **Administration** > **Site Development** > **Site Import & Export**
4. Click **Browse**
5. Select the `_pwdless_login_meta.zip` file from the root of the repo
6. Click **Upload**
7. Select `instance/_pwdless_login_meta.zip`
8. Click **Import**
9. Click **OK**

> NOTE: If you experience any issues zipping the `_pwdless_login_meta` site import directory, you can import the individual metadata files via the regular metadata import by following the [import services.xml](#import-services) and steps below:

#### Import singular metadata files via Import & Export
To import the metadata files individually, follow the steps below:

##### Import Services

1. Go to **Administration** > **Operations** > **Import & Export**.
2. Under **Import & Export Files**, click **Upload**.
3. Click **Choose File**.
4. Go to `plugin_passwordlesslogin/features/pwdless_login/migrations/_pwdless_login_meta/services.xml`.
5. Select `services.xml`.
6. Click **Upload**.
7. After the file has completed uploading, click **Back**.
8. Under **Services**, click **Import**.
9. Select `services.xml` and click **Next**.
10. After the file has finished validating, click **Next**.
11. Select **MERGE** and click **Import**.

##### Import Passwordless Login Metadata

1. Go to **Administration** > **Site Development** > **Import & Export**
2. Under **Import & Export Files**, click **Upload**
3. Click **Choose File**
4. Go to `plugin_passwordlesslogin/features/pwdless_login/migrations/_pwdless_login_meta/meta/system-objecttype-extensions-passwordless-login.xml`
5. Select `system-objecttype-extensions-passwordless-login.xml`
6. Click **Upload**.
7. After the file has completed uploading, click **Back**.
8. Under **Meta Data**, click **Import**.
9. Select `system-objecttype-extensions-passwordless-login.xml` and click **Next**.
10. After the file has finished validating, click **Import**.

##### Import SLAS Metadata
>> :warning: Repeat the [Import Passwordless Login Metadata](#import-passwordless-login-metadata) steps for the `plugin_passwordlesslogin/features/pwdless_login/migrations/_pwdless_login_meta/meta/system-objecttype-extensions-plugin-slas.xml` file if you do not already have plugin_slas installed.

#### Update Service Credentials

> Note: These values can also be provided by editing the configuration in [services.xml](features/pwdless_login/migrations/_pwdless_login_meta/services.xml) prior to importing the file.

To configure the service credentials, you will need the following configuration values:

-   The _short code_ for your B2C Commerce instance. (Example: `kv7kzm78`)
-   The _organization ID_ for your B2C Commerce instance. (Example: `f_ecom_abcd_001`)
-   The _private client ID_ used when setting up the private client in the [Create SLAS Private Client ID](#create-slas-private-client-id) step. (Example: `da422690-7800-41d1-8ee4-3ce983961078`)

For more information about the short code and organization ID, see [Commerce API Configuration Values](https://developer.salesforce.com/docs/commerce/commerce-api/guide/commerce-api-configuration-values.html). For more information about the client ID, see the [SLAS Admin API documentation](https://developer.salesforce.com/docs/commerce/commerce-api/guide/authorization-for-shopper-apis.html).

To update your configuration, follow these steps:

1. Go to **Administration** > **Operations** > **Services**
2. Select the **Credentials** tab
3. Click `plugin_pwdless.scapi.auth.cred` to edit the credential
4. Set `URL` to `https://{shortCode}.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/{orgId}/oauth2/passwordless`, replacing `{shortCode}` and `{orgId}` with your short code and organization ID, respectively
5. Set `User` to your SLAS private `client ID`
6. Set `Password` to your SLAS private `client secret`
7. Click **Apply** to save the changes
8. Click `plugin_slas.scapi.auth.cred` to edit the credential
9. Update `User`/`Password`
    - If you are using a public client ID:
        - `User`: your _**public**_ client ID
    - If you are using a private client ID:
        - `User`: your _**private**_ client ID
        - `Password`: your _**private**_ client secret
10. Click **Apply** to save the changes
11. Click `plugin_slas.internal-controller.cred` to edit the credential.
12. Set `User` to `storefront`
13. Set `Password` to your storefront password.
> :warning: The `"plugin_slas.internal-controller.cred"` `User` and `Password` credentials (Steps 12 and 13) are **required** _even if_ storefront password protection is not enabled on your site. :warning:
>
> The `SLASSessionHelper-SaveSession` controller must be password protected to prevent bad actors from arbitrarily setting session custom / privacy attributes.
>
> If password protection is enabled on your site, these values are:
> `User` = `storefront` > `Password` = the value set at **Administration** > **Sites** > **Manage Sites** > _Select Site Name_ > **Site Status** > **Password**
>
> If password protection is _not_ enabled, the `User` and `Password` values can be anything you choose as long as they are not blank values.

#### Update Passwordless Login Custom Preferences

To update your configuration, follow these steps:

1. Go to **Merchant Tools** > **Site Preferences** > **Custom Preferences** > **Passwordless Login**
2. Set **Enable Passwordless Login** (`enablePasswordlessLogin`) to **Yes**.
3. Set **Plugin SLAS Enabled?** (`isSlasPluginEnabled`) to **Yes** if you are using this cartridge in combination with the `plugin_slas` cartridge.
4. Set **Passwordless Login Callback Secret Key** (`passwordlessLoginCallbackSecretKey`). This key is appended to the call back URL as a querystring parameter. It is used to [verify the authenticity](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/blob/main/cartridges/plugin_passwordlesslogin/cartridge/scripts/helpers/passwordlessLoginHelpers.js#L39) of the callback request.

To update your `plugin_slas` configuration, follow these steps:

1. Go to **Merchant Tools** > **Site Preferences** > **Custom Preferences** > **SLAS Plugin Configurations**
2. Set **SCAPI Short Code** (`shortCode)` for your B2C Commerce instance (Example: `kv7kzm78`)
3. Set **OrgId** (`orgId`) for your B2C Commerce instance. (Example: `f_ecom_zzte_053`)
4. If you have a custom IDP, set **Redirect URI - SLAS Login** (`redirectURI_SLAS`) to the redirect URI you previously configured
5. Set **Always Save Refresh Token** (`saveRefreshToken_Always`) as needed. If the refresh token cookie for a registered user needs to be saved always, such as in a phased launch setup with PWA Kit, set the value to **Yes**. If the refresh token cookie needs to be saved only when user has selected **Remember Me**, set the value to **No**
6. Set SFCC OCAPI Version (`ocapiVersion`) to the version of OCAPI you are using. For example, `v24_5`
7. Set **Restore Session Attributes** (`restoreSessionAttributes_SLAS`) to **Yes** if you want to restore session attributes after session bridging. If set to **No**, session attributes will not be restored after session bridging.
8. If your B2C Commerce instance has multiple sites under a single domain, set the **Support Multi-Site** (`supportMultiSite`) property to `Yes`. This setting ensures that the site ID is appended to cookies when they are created. Example: `cc-nx-g_RefArch`. **Note**: If you are using **Plugin SLAS** with a PWA Kit hybrid deployment, _Support Multi-Site_ property is **required** to be set to `Yes` and you must manually update your PWA Kit to load the appropriate refresh token cookies.
9. Ensure that **Use session signature** (`use_dwsgst`) is set to **Yes**

#### Enable IP/Geolocation tracking

To enable client IP-based services, such as geo-location, you must set a custom Client IP Header Name. Otherwise, B2C Commerce uses the network connection source address (your CDN).

1. Go to **Merchant Tools** > **SEO** > **Customer CDN Settings**.
2. In the Dynamic Content section, enter `x-client-ip` in the Client IP Header Name and click Save.

> The default Client IP Header Name that is set in the plug-in is `x-client-ip`. If you have already set a different value in the Client IP Header Name field in Business Manager, update the **Client IP Header Name** (`clientIPHeaderName`) property in Custom Preferences to match what is already set.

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

1. [ ] Configured private client ID with `sfcc.pwdless_login`, `sfcc.session_bridge`, `sfcc.shopper-baskets-orders.rw` scopes. For composable implementations, ensure the `c_passwordlessLogin_r` scope is included.
2. [ ] Ensure `callbackUri` have been configured on your private client ID. The Callback URI field does not support wildcards. Always include the full URL for a callback, including the protocol and each applicable locale for your site.
3. [ ] Ensure [OCAPI shop API](#update-open-commerce-shop-api-settings) includes the `/sessions` resource for your **Private Client ID**.
4. [ ] Ensure your Private **Client ID** and **Client Secret** have been set in your [service credentials](#update-service-credentials).
5. [ ] Temporarily remove storefront password protection on your site. This is required in order for the POST callback to work.
   - **Administration** > **Sites** > **Manage Sites** > Click on Site Name (ex: `RefArch`) > **Site Status** tab > Site Status = **Online**
6. [ ] Ensure **Passwordless Login Callback Secret Key** (`passwordlessLoginCallbackSecretKey`) site preference has been set. This key is appended to the call back URL as a querystring parameter. It is used to [verify the authenticity](https://github.com/SalesforceCommerceCloud/plugin_passwordlesslogin/blob/main/cartridges/plugin_passwordlesslogin/cartridge/scripts/helpers/passwordlessLoginHelpers.js#L39) of the callback request.
7. [ ] If you are using `plugin_slas`, ensure the `isSlasPluginEnabled` is set to **Yes**.
8. [ ] Ensure the `use_dwsgst` site preference is set to true.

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
