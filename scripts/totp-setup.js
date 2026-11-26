// Generates an ADMIN_TOTP_SECRET and the details to add it to an authenticator
// app (1Password, Google Authenticator, Authy...). Run: npm run totp-setup
//
// Nothing is sent anywhere: add the secret to your app by hand (or paste the
// otpauth:// link into a password manager that accepts it), then set it as
// ADMIN_TOTP_SECRET in Vercel and redeploy.

import { base32Encode, totpCode, totpCounter } from '../src/totp.js';

const secret = base32Encode(crypto.getRandomValues(new Uint8Array(20)));
const uri = `otpauth://totp/mre.to:admin?secret=${secret}&issuer=mre.to&algorithm=SHA1&digits=6&period=30`;

console.log(`
ADMIN_TOTP_SECRET=${secret}

In your authenticator app, add an account by entering a setup key:
  Account: mre.to admin
  Key:     ${secret.match(/.{1,4}/g).join(' ')}
  Type:    Time-based

Or, in a password manager that takes otpauth links:
  ${uri}

The app should show ${await totpCode(secret, totpCounter(Date.now()))} right now (it changes every 30 seconds).
`);
