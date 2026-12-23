# Firebase setup — Kokan Rides

Firebase project: `kokan-rides`

This guide covers local configuration for the Customer and Driver Flutter apps. Firebase registrations in the console do **not** by themselves connect the apps; each app still needs generated FlutterFire options and runtime initialization.

## Registered app identifiers

| App | Platform | Application identifier |
|---|---|---|
| Customer | Android | `com.kokanrides.customer` |
| Driver | Android | `com.kokanrides.driver` |
| Customer | iOS | `com.kokanrides.customer` |
| Driver | iOS | `com.kokanrides.driver` |

Keep these identifiers stable. Changing them later requires registering new Firebase apps and updating store listings/build configuration.

## Security: files and secrets

- Do not commit `google-services.json`, `GoogleService-Info.plist`, service-account JSON, signing keys, payment secrets, or real customer/driver documents to this repository.
- Keep downloaded Firebase configuration files in the matching local app directories only when following the platform build setup. Use the repository's ignore rules to prevent accidental commits.
- Firebase client API keys are not server secrets, but restrict them in Google Cloud where appropriate. Never put privileged service-account credentials in a mobile app.
- The Firestore rules currently deny all client reads/writes. Do not loosen them to public access to make an app appear to work.

## Configure FlutterFire on a development computer

Install Flutter and the Firebase CLI, sign in to the intended Google account, and install the FlutterFire CLI:

```bash
firebase login
dart pub global activate flutterfire_cli
```

For the Customer app:

```bash
cd apps/customer_app
flutter pub get
flutterfire configure --project=kokan-rides --platforms=android,ios
```

For the Driver app:

```bash
cd ../driver_app
flutter pub get
flutterfire configure --project=kokan-rides --platforms=android,ios
```

When prompted, select the matching registered app identifiers listed above. Review the generated `lib/firebase_options.dart` and platform configuration. Do not copy Customer options into the Driver app or vice versa.

## Runtime initialization

After FlutterFire configuration has generated `lib/firebase_options.dart`, initialize Firebase before calling `runApp`:

```dart
WidgetsFlutterBinding.ensureInitialized();
await Firebase.initializeApp(
  options: DefaultFirebaseOptions.currentPlatform,
);
```

Import `firebase_core` and the generated `firebase_options.dart`. This initialization step must be added separately to each app's entry point and then verified with a real build; it is not yet claimed as completed by this setup document.

## Authentication test configuration

Phone sign-in is enabled in the Firebase console. A configured test phone number and fixed test code are for development only; they do not send a real SMS. Never ship test numbers/codes in a release build. Before production, verify SMS region policy, quotas, abuse protection, billing requirements, and real-device OTP behavior.

## Current implementation status

- Firebase Android/iOS app registrations: completed manually in the Firebase console by the project operator.
- Phone provider: enabled; a test phone number was reportedly added.
- Firestore database: created in the console; current rules are deny-all.
- Flutter Firebase SDK dependencies: added to both Flutter app manifests on `phase-1-admin-ui`.
- FlutterFire CLI configuration files, app initialization, Auth UI/flows, Firestore repositories, Storage access, FCM, backend deployment, and emulator/device tests: **not yet completed**.
- Do not treat the project as production-ready until rules and backend functions have been reviewed, emulator-tested, deployed, and exercised on Android and iOS.
