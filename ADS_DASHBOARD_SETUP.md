# Zerash Advertising Dashboard — activation

Dashboard: `/ads-admin.html`

## Security model

The dashboard uses the existing Firebase Authentication project and Firestore. Signing up for an ordinary Zerash account does **not** grant dashboard access. A user must sign in with a verified Firebase email and have an administrator approval document at `admins/{Firebase Auth UID}` with `enabled: true`.

Firestore rules enforce the same check on every campaign and quotation operation. Hiding the dashboard in the browser is not the security boundary.

## One-time Firebase Console setup (required before dashboard use)

1. Open Firebase Console for project `zerash-universal-workstation`.
2. Enable Cloud Firestore and create the database in production mode if it does not exist.
3. In Firestore Rules, publish the exact contents of `firestore.rules` from this repository.
4. In Firebase Storage, enable the default bucket. Publish the exact contents of storage.rules from this repository under Storage → Rules. This allows public reads of campaign creative files and restricts uploads/deletes to verified, explicitly approved admins.
5. In Firebase Authentication → Users, create or identify the owner account. Require that its email is verified.
6. Copy the account's Firebase **UID** from the Authentication users table.
7. In Firestore Data, create collection `admins`, then create a document whose document ID is exactly that UID.
8. Add a boolean field `enabled` with value `true`. Do not create this document from the browser dashboard.
9. Sign in through `https://zerashcalculator.store/login.html` using the approved Zerash account, then return to `https://zerashcalculator.store/ads-admin.html`. The dashboard intentionally has no separate login form and uses the existing Firebase session.

To approve another administrator, create their Firebase Authentication account, verify their email, then manually create `admins/{their UID}` with `enabled: true`. To revoke access, delete that admin document or set `enabled: false`.

## Dashboard capabilities

- Create, edit, schedule, pause, activate and archive direct advertising campaigns.
- Set advertiser, headline, description, HTTPS destination, image or video creative, CTA and homepage/workstation placements.
- Use a direct HTTPS media URL or upload JPG, PNG, WEBP, GIF, MP4, WEBM or OGG files from the dashboard. Upload limits: 8 MB per image and 50 MB per video.
- Create and track advertising quotations in KES.
- Edit quotation status and terms.
- View local browser counters separately from Google AdSense reporting.

## Important notes

- Google AdSense remains unchanged and is not controlled by this dashboard.
- An active, scheduled Zerash campaign targeting a banner takes priority and is rendered directly in that homepage or workstation banner. The AdSense creative in that same slot is hidden while the Zerash campaign is displayed. If no eligible Zerash campaign exists, the AdSense slot remains available.
- The current local direct-ad counters are browser-local diagnostics, not central billing-grade analytics. Google revenue and official impressions/clicks remain in AdSense.
- Do not store payment card details, passwords, service-account keys or other secrets in campaign or quotation documents.
- Approve only suitable, lawful, age-appropriate advertiser campaigns. Review the destination and creative before activating.
- Firebase Console administrator approval and Firestore Rules publication are mandatory. Until these are completed, dashboard access and data operations remain denied.
