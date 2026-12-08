# Zerash account and subscription integration setup

## Current implementation stage

The repository now includes a Firebase email/password account page:
- `login.html` — registration and sign-in interface.
- `firebase-config.js` — browser Firebase Web App configuration placeholders.
- `firebase-auth.js` — Firebase Authentication registration, email verification, sign-in and sign-out.
- Homepage and pricing page navigation include an Account link.

The account page will not connect until a Firebase project is configured. No payment is taken and no paid subscription entitlement is activated by this stage.

## Configure Firebase Authentication

1. Open the Firebase Console and create or select a project dedicated to Zerash Universal Workstation.
2. In Project settings, add a Web App.
3. Copy the Web App configuration values into `firebase-config.js`:
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`
4. In Authentication → Sign-in method, enable Email/Password.
5. In Authentication → Settings → Authorized domains, add `cidic-world.github.io`.
6. Commit the updated `firebase-config.js` and wait for GitHub Pages to redeploy.
7. Open `https://cidic-world.github.io/bondohmidudi-universal-workstation/login.html` and test registration, verification email, sign-in and sign-out.

The Firebase Web App config is intended to be used in a browser. Never add Firebase service-account JSON, private keys, M-Pesa consumer secrets, passkeys, or other server credentials to this repository.

## What remains before M-Pesa

The next backend stage must:
1. Verify Firebase ID tokens on the Cloudflare Worker, including the verified-email claim.
2. Store payment attempts and subscription entitlements in a server-side database (for example Cloudflare D1).
3. Initiate Daraja sandbox STK Push requests from the Worker only.
4. Accept and validate Safaricom callback results, correlate each callback with a pending transaction, and make processing idempotent.
5. Activate or extend a subscription only after confirmed successful payment.
6. Expose an authenticated entitlement endpoint for the workstation.

An STK Push request being accepted is not proof of payment. Never grant a paid plan from a browser-side plan selection or an unverified callback.

## Billing behaviour

The initial M-Pesa implementation should support user-initiated monthly renewals. Do not describe this as automatic recurring billing unless a separate supported recurring-payment arrangement is configured and approved.
