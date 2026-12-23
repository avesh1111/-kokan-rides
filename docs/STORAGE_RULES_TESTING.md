# Firebase Storage rules tests

## Run locally

Prerequisites: Node.js 20, npm, Firebase CLI, and dependencies installed.

From the repository root:

```sh
cd backend/functions
npm install
npm test
```

The test script returns to the repository root, starts the Storage Emulator through `firebase emulators:exec`, loads `backend/storage.rules`, runs `tests/storage.rules.test.cjs`, and shuts the emulator down afterward.

The test suite uses the Firebase Emulator Suite only. It does not connect to the production `kokan-rides` Storage bucket and does not upload real identity documents.

## Coverage

- Four allowed driver document filename prefixes and supported content types.
- Driver UID folder isolation and anonymous upload denial.
- Invalid names, unsupported MIME types, and PDF vehicle-photo rejection.
- Zero-byte and over-8-MiB upload rejection.
- Exact-object get access for owner/admin and denial for another driver.
- Client list/delete denial.
- Default-deny behavior for unrelated paths.

## Limitations

These are Storage Security Rules tests only. They do not test the callable's Admin SDK metadata verification, Firestore transaction behavior, malware scanning, document authenticity, or the mobile app's upload flow. The tests have been committed but have **not** been run in this environment. A successful local run is required before deploying rules or functions.

## Expected result

The Node test runner should report all test cases passing. Any emulator/rules compilation failure must be fixed before production rollout. Do not use real customer or driver identity documents as fixtures.
