# Admin driver management

## Protected Cloud Functions

- `listDriverManagement`: requires the Firebase Auth custom claim `admin: true`; returns up to 200 driver application records ordered by last update.
- `setDriverAccountStatus`: requires the same admin claim, an approved driver, a valid `active` or `suspended` status, and a non-empty audit reason (maximum 500 characters). Updates the application and user profile in a Firestore transaction and creates an audit log.

The UI provides search and filters for all, approved, pending, suspended and rejected records. Only approved drivers expose Activate/Reactivate or Suspend controls. Confirmation is required before a change.

## Status semantics

- `reviewStatus` records the verification decision (pending, approved, rejected).
- `accountStatus` records the platform account access state (active or suspended).
- `driverAccountStatus` is mirrored to the user profile for trusted server-side checks.
- These controls do not change online/offline availability, delete a driver, or erase ride history.
- Rejected/pending drivers cannot be activated by this function.

## Critical enforcement still required

The Admin callable writes account status, but the driver app and ride-dispatch backend must also enforce it. Before real launch:
1. Driver app must read the authoritative status from a trusted backend and prevent suspended drivers from going online.
2. Dispatch/ride assignment must reject drivers unless verification is approved **and** account status is active.
3. Existing authenticated sessions should be refreshed/revalidated after suspension; don't rely only on a cached client-side flag.
4. Add emulator tests for non-admin denial, pending/rejected activation denial, active/suspended transitions, reason validation, transaction updates and audit-log creation.

Firestore client rules remain deny-all; the app should not write these status fields directly.

## Current implementation status

Code is committed on `phase-1-admin-ui`; no build, emulator test, security review or deployment has been completed. The list is capped at 200 and does not yet implement pagination. The workspace shows the current account status; it does not claim to show live online/offline state.

## Server-enforced online availability

The `setDriverAvailability` callable is now added for the signed-in driver:
- It derives the driver UID from Firebase Authentication; the client cannot choose another UID.
- Going online requires both the driver application and user profile to say `reviewStatus/driverApprovalStatus = approved` and `accountStatus/driverAccountStatus = active`.
- The server writes presence to `driverPresence/{uid}` and mirrors the online flag on the driver application.
- Going offline is permitted for an authenticated driver even if the account is no longer eligible to receive rides.
- Approval sets account status to active; rejection sets it to suspended.

A Dart `DriverAvailabilityService` client wrapper now calls this function. It is not yet wired into the Driver Home toggle because the Flutter app still lacks Firebase initialization/auth-state routing and the login screen is not connected to `main.dart`. The visible online toggle remains demo-only until that integration is completed.

**Dispatch is not implemented yet.** When ride assignment is built, its server-side query/transaction must independently verify approved + active status and fresh online presence. Never trust a client-provided online flag or use the presence document alone as proof of eligibility. Add heartbeat/stale-presence expiry before launch.

No emulator tests, Flutter build, Functions build, deployment, or live Firebase verification were run for this change.
