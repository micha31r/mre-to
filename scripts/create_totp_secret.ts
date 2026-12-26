import { computeTotpCode, createTotpSecret, findTotpStep } from "../server/totp.ts";


const secret = createTotpSecret();

console.log(`
Add this key to your authenticator app, as a time-based one:

  ${secret}

Or open this link in a password manager:

  otpauth://totp/mre.to:admin?secret=${secret}&issuer=mre.to

The app should now show ${computeTotpCode(secret, findTotpStep(Date.now()))}.
Then set the key as ADMIN_TOTP_SECRET.
`);
