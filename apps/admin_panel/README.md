# Kokan Rides Admin Panel

Responsive React + TypeScript + Vite admin interface.

## Run locally

```bash
npm install
cp .env.example .env.local
# Fill the VITE_FIREBASE_* values from Firebase Console > Project settings > Web app.
npm run dev
```

## Build

```bash
npm run build
```

## Driver approvals integration

The Approvals workspace now signs in through Firebase Email/Password Authentication and calls two callable Cloud Functions in `us-central1`:

- `listPendingDriverApplications` — admin-claim protected; returns up to 100 pending applications.
- `setDriverApproval` — admin-claim protected; writes approved/rejected status and an audit log.

The browser does not read Firestore directly. Firestore client rules remain deny-all. An account must already have the server-side custom claim `admin: true`; a normal Firebase sign-in is not enough. Do not expose or invoke the project-owner bootstrap helper from this UI.

The pending list shows application metadata only. Document previews are not yet integrated; do not approve a driver until the original documents have been reviewed through a secure process.

## Firebase setup

1. Register a Firebase Web app in the `kokan-rides` project.
2. Copy its public web configuration into a local `.env.local` using `.env.example`.
3. Enable Email/Password Authentication only if that is the chosen admin sign-in method.
4. Provision an admin custom claim using the controlled owner/IAM process. Do not share passwords, OTPs, service-account JSON, or private keys.
5. Deploy callable functions and the Firestore index only after tests and review.

## Not production-ready yet

KPI values, map markers, ride rows and operational status on the main dashboard remain illustrative. Approval callable integration is committed but not compiled or emulator-tested here. Functions are not deployed, and the web app has not been built or hosted. Firebase environment values are intentionally not committed.
