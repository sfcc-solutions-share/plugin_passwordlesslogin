#!/bin/bash
# Start the SLAS Passwordless Login Flow
set -euo pipefail

SHORTCODE='kv7kzm78'
REALM='zzte'
INSTANCE='053'
ORGID="f_ecom_${REALM}_${INSTANCE}"
SITE='RefArch'

SLAS_PRIVATE_CLIENT_ID='REDACTED'
SLAS_PRIVATE_CLIENT_SECRET='REDACTED'

LOGIN='shopper@salesforce.com'
CALLBACK_URL='https://webhook.site/d156a41e-4c05-46d1-ba23-cd57b9c1c807'
OCAPI_VERSION='v24_5'
OCAPI_HOST="${REALM}-${INSTANCE}.dx.commercecloud.salesforce.com"
OCAPI_PATH="s/$SITE/dw/shop/$OCAPI_VERSION"
OCAPI_BASE="https://$OCAPI_HOST/$OCAPI_PATH"
SCAPI_BASE="https://$SHORTCODE.api.commercecloud.salesforce.com/shopper/auth/v1/organizations/$ORGID/oauth2/passwordless"

# 1. Request a passwordless login auth
echo "Passwordless login auth request"
curl "$SCAPI_BASE/login" \
    -i \
    -u "$SLAS_PRIVATE_CLIENT_ID:$SLAS_PRIVATE_CLIENT_SECRET" \
    -d "channel_id=$SITE" \
    -d 'locale=en-us' \
    -d 'mode=callback' \
    -d "callback_uri=$CALLBACK_URL" \
    --data-urlencode "user_id=$LOGIN"

# 2. Get the token from the redirect POST endpoint
echo "Paste the code from your POST endpoint:"
read PWDLESS_LOGIN_TOKEN

# 3. Exchange the passwordless token for a Shopper JWT
echo "Exchange the passwordless token for a Shopper JWT"
RESPONSE=$(
    curl "$SCAPI_BASE/token" \
        -X 'POST' \
        -u "$SLAS_PRIVATE_CLIENT_ID:$SLAS_PRIVATE_CLIENT_SECRET" \
        -d 'grant_type=client_credentials' \
        -d 'hint=pwdless_login' \
        -d "pwdless_login_token=$PWDLESS_LOGIN_TOKEN"
)
TOKEN=$(echo $RESPONSE | jq -r '.access_token')
CUSTOMER_ID=$(echo $RESPONSE | jq -r '.customer_id')
echo "Shopper JWT:" $TOKEN
echo "Customer ID:" $CUSTOMER_ID

#4. Get Session Bridge
echo "Get Session Bridge"
curl "$OCAPI_BASE/sessions" \
    -X 'POST' \
    -H "Authorization: Bearer $TOKEN" \
    -c -
