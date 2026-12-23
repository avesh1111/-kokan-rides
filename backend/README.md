# Kokan Rides backend foundation

## Planned Firebase services
- Firebase Authentication: phone OTP for customer and driver identities.
- Cloud Firestore: profiles, driver applications, vehicles, fare configuration, rides, payment ledger and audit events.
- Cloud Functions: privileged state transitions, dispatch, fare quotes, payment verification and admin operations.
- Cloud Storage: private driver verification documents and approved brand/vehicle media.
- Firebase Cloud Messaging: booking and operational notifications.

## Required environment setup before integration
Create separate Firebase projects for development, staging and production. Register separate Android app IDs for customer and driver, and a web app for admin. Keep service-account credentials, payment secrets and provider credentials in managed server secrets only. Do not commit google-services.json, service account keys, signing keys, API secrets or real personal documents.

## Security invariants
1. A driver is ineligible for dispatch until server-side admin approval.
2. Clients cannot write fare quotes, commission values, payment success, ride assignment or privileged status transitions.
3. A quote is stored as a server-generated immutable snapshot on booking acceptance.
4. Admin operations require verified custom claims and are audited.
5. Driver identity documents are private and accessible only to the owner and authorized reviewers.
6. Payment state is updated only after verified provider webhook/callback processing.
7. Location access is limited to active ride/online driver use and appropriate authorization.

## Current state
Rules in this directory are a deny-by-default security starting point, not a deployed or production-tested configuration. They intentionally block client access until callable/server endpoints and narrowly scoped read rules are implemented and tested. No Firebase project is connected yet.
