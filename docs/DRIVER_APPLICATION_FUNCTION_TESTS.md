# Driver application callable integration tests

## Run

From the repository root, use Node.js 20, install dependencies in `backend/functions`, and run:

```sh
cd backend/functions
npm install
npm test
```

The command starts Auth, Functions, Firestore and Storage emulators, then runs both the Storage rules suite and the driver application callable suite.

## Callable scenarios covered

- Four existing objects with accepted metadata -> callable returns pending and Firestore stores the application.
- Missing required Storage object -> callable rejects and no application document is created.
- A path under another UID's folder -> rejected.
- Existing approved application -> resubmission rejected and approved status preserved.
- Unsupported ride category -> rejected.

The test creates disposable Auth emulator users and uploads synthetic test bytes only to the Storage Emulator. It does not use the production Firebase project for test uploads.

## Test environment assumptions

- Firebase project ID: `kokan-rides`
- Auth emulator: `127.0.0.1:9099`
- Firestore emulator: `127.0.0.1:8080`
- Storage emulator: `127.0.0.1:9199`
- Functions emulator: `127.0.0.1:5001`
- Callable region: `us-central1`
- Default Storage bucket: `kokan-rides.firebasestorage.app`

If Firebase CLI changes emulator environment behavior or the configured default bucket, update the test constants to match the emulator startup output and project configuration.

## Limitations and rollout gate

The tests are committed but have not been executed in this workspace. They do not test mobile file-picker behavior, genuine identity verification, file-signature inspection, malware scanning, admin UI integration, or production deployment. Run the suite and fix any emulator/runtime issues before deploying Functions or Storage rules. Continue to keep real driver onboarding disabled until security review and deployment are complete.
