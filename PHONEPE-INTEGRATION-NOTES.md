# PhonePe Standard Checkout implementation notes

Documentation reviewed on 2026-12-06. Verify the contract against the merchant account's currently enabled PhonePe product and UAT configuration before production.

## Official references

- Website checkout intro: https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-integration-website
- Website integration steps: https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/integration-steps
- Official Node SDK repository: https://github.com/PhonePe/phonepe-pg-sdk-node
- Node SDK integration: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/integration-steps
- Node SDK order status fields: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/api-reference-node-js/order-status-api
- Node SDK webhook/callback verification: https://developer.phonepe.com/payment-gateway/backend-sdk/nodejs-be-sdk/api-reference-node-js/webhook-handling
- PhonePe UAT checklist: https://developer.phonepe.com/payment-gateway/uat-testing-go-live/uat-checklist
- Other website API references: OAuth https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/authorization ; initiate payment https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/create-payment/initiate-payment ; order status https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/order-status

## Confirmed details

- PhonePe merchant onboarding and dashboard-issued Client ID, Client Secret, Client Version, and webhook callback credentials are required. The official Node package is `@phonepe-pg/pg-sdk-node`; npm metadata showed version 2.0.6 at review time.
- The Node SDK initializes `StandardCheckoutClient` using credentials and `Env.SANDBOX` or `Env.PRODUCTION`. Website checkout uses `StandardCheckoutPayRequest.builder()` with merchant order ID, amount in paise, and redirect URL, then `client.pay(request)` yields a hosted redirect URL. The browser redirect is not payment proof.
- ₹79 is 7900 paise. The server creates the amount; client input cannot set price or UID.
- `getOrderStatus(merchantOrderId)` returns fields including PhonePe `order_id`, `state` (PENDING/FAILED/COMPLETED), `amount` in paise, `expire_at`, `metaInfo`, and `payment_details`. It does not return the merchant order ID. The merchant-order binding therefore comes from querying by the server-stored order ID, then checking owner and exact expected amount.
- The official SDK callback verifier is `validateCallback(username,password,authorizationHeader,responseBodyString)`. Pass the configured callback username/password, Authorization header, and untouched raw body. SDK event names include `CHECKOUT_ORDER_COMPLETED`, `CHECKOUT_ORDER_FAILED`, `PG_REFUND_COMPLETED`, `PG_REFUND_FAILED`, and `PG_REFUND_ACCEPTED`. Do not substitute an unverified hand-written signature algorithm.
- PhonePe recommends HTTPS, idempotent handling, and status API recovery if webhook notifications are missed. The implementation treats an authenticated webhook as a signal and verifies status server-to-server before granting access.
- Refund API references in the website API docs: `POST /payments/v2/refund` and `GET /payments/v2/refund/{merchantRefundId}/status`. This scaffold does not initiate refunds automatically.

## Project constraints and current implementation

- Existing client uses Firebase Auth/Firestore (`versantpro-7a2af`). Functions runtime is Node.js 20 with Firebase Admin 12.7 and Firebase Functions 6.1.1.
- The project has no `.firebaserc`; do not deploy until the correct dedicated staging project is selected and confirmed.
- Payment integration files are sandbox-first. No PhonePe credentials are included, no live payment is possible from the current checkout until secrets and webhook configuration are properly set, and no deployment has occurred.
- Firestore rules permit a user to read only their own entitlement document and deny client writes to billing orders and entitlements. Callables authenticate UID and verify order ownership.
- No practice quotas or Premium feature enforcement exist yet. `dailyXP` is only a leaderboard scoring cap.
- The YouPI-PG README describes that project as experimental and not certified, audited, or production-ready; it is not used here.
- For detailed secret setup, failure recovery, staging instructions, and go-live blockers, see `PHONEPE-SETUP.md`.
