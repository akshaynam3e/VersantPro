# VersantPro payment-only overlay

This ZIP is a **delta against the attached `VersantPro-main(3).zip` backup**, not a full replacement of the GitHub repository. It preserves the backed-up leaderboard/profile Cloud Functions by adding PhonePe exports in a separate `functions/phonepe.js` module and appending one `require` line to `functions/index.js`.

## Apply it

1. Keep the downloaded backup unchanged.
2. Extract this payment-only ZIP into the root of a fresh working copy of the same GitHub repository, allowing only the included paths to merge/overwrite.
3. Review `functions/index.js`, `functions/package.json`, `firestore.rules`, `home.html`, `_headers`, and `.gitignore` in GitHub's diff. Do not replace the repository with this overlay ZIP.
4. Commit/push only after reviewing the diff. The payment system is not activated by uploading code.
5. See `PHONEPE-SETUP.md` before configuring a dedicated Firebase staging project. Do not deploy until secrets, merchant account, and HTTPS webhook are configured and UAT is complete.

## Files in this overlay

Updated from the attached backup: `.gitignore` (ignore dependencies), `_headers` (allow Firebase Functions under CSP), `home.html` (one Premium link), `firestore.rules` (private billing records and own-user entitlement reads only), `functions/index.js` (load isolated payment exports), `functions/package.json` (official PhonePe SDK dependency).

Added: `functions/phonepe.js`, `functions/package-lock.json`, `premium.html`, `payment-return.html`, `js/payment-mock.js`, `js/payment-return.js`, and the payment setup/integration notes.

No other practice module, authentication page, profile behavior, leaderboard behavior, or website redesign file is included.

## Current scope and blockers

The checkout price is fixed at ₹79 (7900 paise), renewal is manual, and Premium activates only after server-side PhonePe order-status verification confirms the exact amount. Returning from checkout or backing out is handled by a signed-in recovery page. No secrets are in the overlay. It is sandbox-first, has not been deployed, and is not ready to accept production payments. Practice quota and feature access enforcement are separate implementation work and are not included.

The inherited Node 20 backend currently has eight moderate npm audit findings in production dependencies. npm reports that the suggested Firebase Admin SDK upgrade requires Node 22; this overlay preserves Node 20 and the existing Admin SDK version pending a separately tested runtime upgrade.
