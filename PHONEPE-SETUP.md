# PhonePe + Firebase Premium setup

This is a **sandbox-first implementation scaffold**, not an activated merchant integration. It contains no PhonePe credentials, has not been deployed, and does not collect live payments. Current Firebase project settings still need confirmation before any deployment. Keep all testing in PhonePe sandbox and a dedicated Firebase staging project.

## What the code does

- `createPremiumOrder` requires Firebase Authentication, fixes the amount server-side at 7,900 paise (₹79), creates a pending order bound to that user's UID, then asks the official PhonePe Node SDK for a hosted checkout URL.
- The browser redirect grants nothing. The return page calls `checkPremiumOrder`, which looks up the caller-owned order with PhonePe and only grants the server-owned `premiumEntitlements/{uid}` record after the order status is `COMPLETED` and amount is exactly ₹79.
- `phonepeWebhook` uses the official SDK `validateCallback()` with configured callback username/password; it treats the authenticated webhook as a signal and checks the order directly with PhonePe before activation. Firebase's Admin SDK is the only writer to payment and entitlement documents.
- Each successful manual renewal extends the current entitlement by one calendar month (or begins one month from now if expired). No mandate or automatic renewal is created.
- Payment order documents and entitlements cannot be written or directly read by browser clients. An authenticated user can read only their own entitlement document. Order checks use a callable function that verifies ownership.
- The page explicitly does not claim that unlimited practice, quotas, or premium-only feature gates are already enforced. Those must be implemented separately before marketing them as included.

## Required PhonePe merchant configuration

Complete PhonePe Business merchant onboarding under the real legal owner and provide the website and required business documents truthfully. Do not use another person's PAN or account to bypass employment policy, KYC, or ownership requirements. Obtain the enabled Standard Checkout API credentials from the merchant portal and configure a HTTPS webhook URL for the deployed `phonepeWebhook` function, using a callback username/password. Confirm the exact credentials, environment, merchant account, webhook events, and permitted business/website with PhonePe.

The official Node SDK is `@phonepe-pg/pg-sdk-node` (pinned by package-lock, range starts at 2.0.6). Its documented `validateCallback(username,password,authorizationHeader,rawBodyString)` must be used with the untouched request body. Do not replace it with a guessed HMAC implementation.

## Prepare a dedicated Firebase staging project

From the project root, first confirm the project ID in the Firebase console and login. Never copy this site's apparent Firebase project ID blindly into a production deployment. This project currently has no `.firebaserc`.

```sh
cd /path/to/VersantPro-redesign
firebase login
firebase use --add
```

Choose a dedicated staging Firebase project and review the selected alias. In `functions`, install exactly the committed dependencies:

```sh
cd functions
npm ci
cd ..
```

Set non-secret runtime parameters in `functions/.env.<STAGING_PROJECT_ID>` (do not commit this local file):

```dotenv
PHONEPE_ENV=sandbox
PHONEPE_CLIENT_VERSION=1
PREMIUM_REDIRECT_BASE=https://versantpro.in/payment-return.html
```

Use the actual deployed website origin. Add that origin to Firebase Auth's authorized domains and confirm Firebase Hosting/static deployment serves both `premium.html` and `payment-return.html` at those paths.

Set secrets with Firebase CLI prompts so credentials are not placed in source code, terminal command history, or browser JavaScript:

```sh
firebase functions:secrets:set PHONEPE_CLIENT_ID
firebase functions:secrets:set PHONEPE_CLIENT_SECRET
firebase functions:secrets:set PHONEPE_WEBHOOK_USERNAME
firebase functions:secrets:set PHONEPE_WEBHOOK_PASSWORD
```

Use sandbox credentials only. The Firebase project must have Blaze billing enabled for Cloud Functions, and PhonePe API/network access must be approved. Deploy only to staging after reviewing the selected project:

```sh
firebase deploy --only functions,firestore:rules --project <STAGING_PROJECT_ID>
```

Configure the PhonePe sandbox webhook to the actual deployed HTTPS `phonepeWebhook` endpoint and its matching callback credentials. Test callbacks with PhonePe's supported sandbox/UAT tools. Secrets should be rotated if they were ever exposed.

## UAT and go-live gates

Before production: complete PhonePe merchant onboarding and UAT; verify official production credentials and callback configuration; test success, user cancellation/back, pending, failed, duplicate callbacks, delayed callbacks, duplicate status checks, refund events, amount mismatch, and wrong-account access; exercise Firestore rules in the emulator; confirm every callable function and deployed route; establish support/refund handling and appropriate customer terms/privacy notices; complete a security review; verify the site's Premium feature gates actually enforce the advertised benefits; then explicitly select the production Firebase project and production PhonePe environment. Production is intentionally not selected by this scaffold.

No deployment or payment activation has been performed. The website should be treated as non-production until these gates are complete.

## Failure and recovery behavior

If checkout initiation fails, the order remains non-activating and the user is told to retry; if the user closes or backs out, the user can return to the status page with the order reference and check again. A status API outage is reported as temporary and does not grant Premium. A PhonePe `COMPLETED` response with a mismatched amount is marked for review, and no entitlement is granted. The webhook validates callback authenticity and retries via PhonePe if reconciliation fails; users can also recheck. If a payment is genuinely captured but remains unresolved, support should investigate in PhonePe's portal and initiate an appropriate refund through the merchant's approved workflow; no automatic refund code is included.

## Official references

- PhonePe Node SDK: https://github.com/PhonePe/phonepe-pg-sdk-node
- SDK installation and integration: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/integration-steps
- SDK order status fields: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/api-reference-node-js/order-status-api
- SDK callback verification: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/api-reference-node-js/webhook-handling
- UAT checklist: https://developer.phonepe.com/payment-gateway/uat-testing-go-live/uat-checklist
- Checkout API references and prior endpoint notes: `PHONEPE-INTEGRATION-NOTES.md`
