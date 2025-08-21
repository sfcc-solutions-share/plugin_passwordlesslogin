'use strict';

const PWDLESS_LOGIN = {
    SITE_PREF_GROUP: 'PasswordlessLogin'
};

const HYBRID_AUTH_PREF = ({ slasPrivateClientId, slasPrivateClientSecret }) => `<?xml version="1.0" encoding="UTF-8"?>
<preferences xmlns="http://www.demandware.com/xml/impex/preferences/2007-03-31">
    <standard-preferences>
        <all-instances>
            <preference preference-id="HybridAuth_DntSyncEnabled">true</preference>
            <preference preference-id="HybridAuth_Enabled">true</preference>
            <preference preference-id="HybridAuth_SLASPrivateClientId">${slasPrivateClientId}</preference>
            <preference preference-id="HybridAuth_SLASPrivateClientSecret">${slasPrivateClientSecret}</preference>
            <preference preference-id="HybridAuth_SLASPublicClientIdEnabled">false</preference>
            <preference preference-id="HybridAuth_ShopperContextEnabled">true</preference>
        </all-instances>
    </standard-preferences>
</preferences>`;

module.exports = {
    PWDLESS_LOGIN,
    HYBRID_AUTH_PREF
};
