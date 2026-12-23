# Customer App authentication and profile bootstrap

## Implemented flow

1. Customer app runs `Firebase.initializeApp()` before showing the UI.
2. Firebase Auth session stream routes signed-out users to `CustomerLoginScreen`.
3. OTP verification signs the user in through Firebase Phone Auth.
4. Authenticated users call `ensureCustomerProfile` with their Firebase ID token.
5. The callable creates/updates a minimal `users/{uid}` profile with role `customer`, phone number, and active account status.
6. If the UID already has a non-customer role (for example driver), the callable refuses to overwrite it.
7. Only after profile bootstrap succeeds does Customer Home open.
8. Customer Home now offers sign out, which returns the app to the OTP login screen.

## Security boundary

- The client never chooses the UID or role; the callable derives UID and verified phone number from Firebase Auth.
- Customer profile bootstrap does not create bookings or bypass booking eligibility checks.
- Firestore client rules remain deny-all. Future customer profile edits and booking actions should be callable/backend mediated or protected by narrowly scoped rules.
- Driver and customer roles are mutually exclusive under this bootstrap callable. If the product later intentionally supports one phone account with both roles, implement an explicit role-membership model rather than silently overwriting `users/{uid}.role`.

## Still required before production

- Native Android/iOS Firebase platform folders and config files are not currently present in the repository. Add Android `google-services.json` and iOS `GoogleService-Info.plist` locally and configure Gradle/Pods.
- Confirm package/bundle IDs match `com.kokanrides.customer`.
- Verify Phone Auth SMS quotas, app verification, and production provider setup.
- Add emulator tests for unauthenticated rejection, customer profile creation, repeated idempotent calls, role-conflict rejection, and verified phone number mapping.
- Customer Home remains a UI scaffold: pickup/drop selection, Maps, fare estimates, booking, payments, history and SOS are not connected.
- No Flutter analyze/build, emulator tests, physical-device tests, iOS build or Firebase deployment were run for this change.
