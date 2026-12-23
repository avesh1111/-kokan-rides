# Driver App authentication and approval gate

## Added app flow

1. Flutter app calls `Firebase.initializeApp()` before creating the UI.
2. `FirebaseAuth.authStateChanges()` routes signed-out users to the phone OTP login screen.
3. Signed-in users call the admin-independent `getDriverAccessStatus` callable using their own Firebase ID token.
4. Drivers without an application are routed to the registration form.
5. Pending/rejected applications see a status screen and cannot access Driver Home.
6. Approved but suspended accounts see a suspension screen and cannot access Driver Home.
7. Only approved + active accounts reach Driver Home.
8. The Online switch calls `setDriverAvailability`; the server rechecks approval and account status before writing presence.

The app does not trust a client-supplied UID or a client-side approval flag.

## Native Firebase setup still required

The repository does not currently contain the native Flutter Android/iOS platform folders or the real Firebase config files. Before a Flutter build:
- Run Flutter platform scaffolding for Android and iOS if not already generated.
- Place the downloaded Android `google-services.json` at `apps/driver_app/android/app/google-services.json`.
- Configure the Google Services Gradle plugin as required by the FlutterFire setup instructions.
- Place iOS `GoogleService-Info.plist` in the Runner target and enable required capabilities.
- Confirm package/bundle identifiers match `com.kokanrides.driver`.
- Never commit service-account keys or private credentials. The Android/iOS client configuration files contain public app identifiers but should still be reviewed before public commits.
- Ensure Firebase Phone Auth is enabled and the production SMS configuration/quotas are ready.

## Operational caveats

- Driver Registration now refreshes the access gate after submitting an application.
- Driver Home's online switch calls the server; it no longer locally flips the state.
- Sign-out should be accompanied by a server-side offline update before production release. App termination, network loss and stale presence need heartbeat/expiry handling.
- Ride dispatch must independently require approved + active status and fresh online presence. That dispatch service is not implemented yet.
- Earnings, trip history and ride request panels are not live data.
- No Flutter analyze/build, emulator test, iOS build, device test or Firebase deployment was run for this commit series.
