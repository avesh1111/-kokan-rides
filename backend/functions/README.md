# Firebase Functions

## Included callable foundations
- `setDriverApproval`: admin-claim protected driver review decision; updates application/profile and creates an audit event in one transaction.
- `publishFareConfig`: admin-claim protected validation and publication of a versioned category rate record, with audit event.
- `grantAdminClaim`: project-owner-claim protected bootstrap helper. It is intentionally unusable until a trusted project owner claim is provisioned out-of-band. Remove or replace this helper after bootstrap.

## Setup
1. Create a Firebase development project.
2. Copy `.firebaserc.example` to `.firebaserc` and replace the project ID locally. Do not commit real project identifiers if the project is private.
3. In `backend/functions`, run `npm install` then `npm run build`.
4. Run Firebase emulators from the repository root.
5. Assign the initial project-owner claim through a trusted Admin SDK environment, not from a mobile client.

## Important security notes
- Callable functions require Firebase Authentication and custom claims. The initial admin/projectOwner claim must be provisioned out-of-band by a trusted operator.
- The Firestore and Storage rules currently deny all direct client access. Add collection-specific, tested read rules before connecting app clients.
- No customer/driver OTP UI is wired to Firebase Auth yet.
- No driver dispatch, route distance calculation, payment gateway, webhook, refunds, wallet ledger or production rate calculator is implemented yet.
- Never use client-submitted distance as the source of fare truth. Integrate a trusted route provider and validate route data server-side before adding quote/booking functions.
- Deploy only after emulator tests, security review and Firebase project configuration. No Firebase deployment has been performed by this commit.
