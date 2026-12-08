# Zerash Workstation — M-Pesa sandbox Worker

This is a separate Cloudflare Worker. It does not replace or modify the calculator's AI Worker or any calculator features.

## What it provides

- Firebase ID-token verification using the Zerash Firebase project.
- Email-verified account requirement for checkout.
- Server-side plan/amount validation.
- Daraja sandbox STK Push initiation.
- A callback endpoint protected by a long random callback path token, with final transaction status independently checked through Daraja STK Push Query before any payment-state change.
- Payment-attempt matching against the Daraja request IDs, amount and phone.
- A database-enforced checkout initiation limit of three attempts per account in a rolling ten-minute window.
- Atomic D1 payment/entitlement writes, duplicate-callback protection, and protection against older payment callbacks overwriting newer subscription state.
- D1-backed payment history and 30-day subscription entitlements.
- An authenticated subscription-status endpoint.

A browser request or an STK Push acceptance never activates a paid plan. The callback must match the stored Daraja request IDs and payment details, and the Worker must independently confirm the final result with Daraja's sandbox STK Push Query endpoint before it can activate an entitlement. Payment-state and entitlement writes are committed together through a D1 batch. Monthly renewal is user-initiated; this does not implement automatic recurring billing.

## 1. Create a Cloudflare D1 database

In a terminal, open this folder:

```powershell
cd path\to\bondohmidudi-universal-workstation\payments-worker
npx wrangler d1 create zerash-workstation-payments
```

Copy the database ID returned by Wrangler. The D1 binding is already configured in `wrangler.jsonc` using the database ID supplied for this project. It exposes the database to the Worker as `env.DB`.

Create the tables in the remote D1 database:

```powershell
npx wrangler d1 execute zerash-workstation-payments --remote --file=./schema.sql
```

## 2. Create Daraja sandbox credentials

Use the official [Safaricom Daraja developer portal](https://developer.safaricom.co.ke/). An appropriately authorised adult account holder should manage any developer registration or business/payment credentials. Create a sandbox app and use only its sandbox credentials for this development stage.

Do not put consumer secrets, passkeys, or callback tokens in GitHub or browser code.

## 3. Add Worker secrets

From this folder, use Wrangler to add each secret when the adult account holder has obtained the sandbox values:

```powershell
npx wrangler secret put DARAJA_CONSUMER_KEY
npx wrangler secret put DARAJA_CONSUMER_SECRET
npx wrangler secret put DARAJA_SHORTCODE
npx wrangler secret put DARAJA_PASSKEY
npx wrangler secret put CALLBACK_TOKEN
npx wrangler secret put PUBLIC_WORKER_URL
npx wrangler secret put PLUS_AMOUNT_KES
npx wrangler secret put PROFESSIONAL_AMOUNT_KES
```

- `CALLBACK_TOKEN`: use a long random value; it becomes part of the callback URL.
- `PUBLIC_WORKER_URL`: the deployed Worker origin, for example `https://zerash-workstation-payments.YOUR-SUBDOMAIN.workers.dev`.
- `PLUS_AMOUNT_KES` and `PROFESSIONAL_AMOUNT_KES`: whole-number KES sandbox test amounts. They must be set on the server; the browser cannot choose the amount.
- The Worker is intentionally hard-coded to Safaricom's sandbox API host. Do not change it to production during this development phase.

The non-secret variables `FIREBASE_PROJECT_ID`, `DARAJA_ENV` and `ALLOWED_ORIGINS` are already in `wrangler.jsonc`.

## 4. Install and deploy

```powershell
npm install
npx wrangler deploy
```

The health check is:

```
GET https://YOUR-WORKER-URL/health
```


## 5. Connect the GitHub Pages pricing page

The pricing page is wired to Firebase Authentication and this Worker through the root-level `subscriptions.js` module.

After deploying the Worker to the sandbox environment:

1. Copy its `workers.dev` origin (without a trailing path).
2. Open the repository's root `payments-config.js`.
3. Replace the `https://YOUR-PAYMENTS-WORKER.workers.dev` placeholder with the actual Worker origin.
4. Commit the change to `main` and wait for GitHub Pages to publish.
5. Sign in at `/login.html`, then open `/plans.html`.
6. Choose Plus or Professional and enter a Daraja sandbox test phone number. The page requests the authenticated checkout and checks the subscription endpoint while waiting for the callback.

The browser never supplies the amount. The Worker reads `PLUS_AMOUNT_KES` or `PROFESSIONAL_AMOUNT_KES` from server-side configuration. The USD prices displayed on the plans page are proposed product prices; they are not converted automatically into the sandbox KES test amounts.

The page shows an active plan only when the authenticated subscription endpoint returns an active D1-backed entitlement. An STK Push acceptance alone does not activate a plan.

## 5. API contract

Authenticated checkout:

```
POST /api/checkout
Authorization: Bearer FIREBASE_ID_TOKEN
Content-Type: application/json

{"plan":"plus","phoneNumber":"2547XXXXXXXX"}
```

Authenticated entitlement:

```
GET /api/subscription
Authorization: Bearer FIREBASE_ID_TOKEN
```

Daraja callback:

```
POST /api/mpesa/callback/CALLBACK_TOKEN
```

The callback endpoint is called by Safaricom; it does not accept a browser-supplied payment success claim.

## 6. Important limitations

- Sandbox only; no real money is charged.
- The plan amounts are configured server-side in KES and are test values, not an automatic conversion of the USD prices on the plans page.
- Subscription periods are 30 days after confirmed payment; renewals require a new user-initiated checkout.
- Before any live launch, the system needs adult business-account ownership, production onboarding, security review, monitoring, refund/cancellation handling, and legal/privacy review.
- Do not share credentials in chat, screenshots, source code, or GitHub.
