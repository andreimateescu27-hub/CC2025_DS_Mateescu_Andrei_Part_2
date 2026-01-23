// OIDC config for react-oidc-context
export const OIDC_CONFIG = {
  authority: "https://cognito-idp.us-east-1.amazonaws.com/us-east-1_gCHhcLxej", // https://cognito-idp.<region>.amazonaws.com/<userPoolId>
  client_id: "1tbt01ksjrnube7ffs3fritj30", // your app client id
  redirect_uri: "https://d93rm2hazmsbe.cloudfront.net",  // must match callback URL in Cognito
  response_type: "code",
  scope: "openid email profile",        
};

// Your Cognito domain (for logout)
export const COGNITO_DOMAIN = "https://us-east-1gchhclxej.auth.us-east-1.amazoncognito.com";
// e.g. https://my-domain.auth.eu-central-1.amazoncognito.com 
// You can find it in the Cognito User Pool console under "Managed Login" > "Domain".

// Logout redirect (must be in allowed logout URLs)
export const LOGOUT_URI = "https://d93rm2hazmsbe.cloudfront.net";

// Express backend
export const API_BASE = "https://bh8d31ooz9.execute-api.us-east-1.amazonaws.com";
