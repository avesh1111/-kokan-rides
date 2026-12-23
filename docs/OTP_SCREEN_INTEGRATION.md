# Phone OTP screens — integration status

This phase adds the user-facing OTP screen layer for the Customer and Driver apps. It is intentionally kept separate from the existing home-screen widgets until Firebase app configuration and initialization are present.

## Required before enabling the screen

1. Run FlutterFire CLI for both Android/iOS app targets and generate each app's `firebase_options.dart`.
2. Add `Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform)` before `runApp`.
3. Enable Phone provider in Firebase Authentication and configure authorized domains / platform setup as applicable.
4. Connect the login screen as the app's unauthenticated route and route authenticated users based on trusted backend profile/approval state.
5. Test with Firebase Console test phone numbers first; then verify real SMS quota, billing and abuse protection before production.

## Security rules

- Never let the app decide that a user is an approved driver based on local state.
- Driver approval must be read from a trusted server-written profile or callable endpoint.
- A signed-in driver whose approval state is not `approved` must remain in onboarding/pending state and must not be allowed to go online.
- Do not collect Aadhaar/RC/licence documents until private Storage rules, admin-only access, retention/deletion policy and audit logging have been implemented and tested.
- Do not commit `google-services.json`, `GoogleService-Info.plist`, API secrets or service-account credentials to a public repository.

## Current limitations

The OTP service classes already exist, but Firebase initialization and generated platform options are not in the repository. The new screens therefore cannot yet be considered runnable or production-connected. This commit does not send SMS, authenticate users, create profiles, or approve drivers by itself.
