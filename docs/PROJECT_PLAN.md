# Kokan Rides — Production Project Plan

**Tagline:** Your Ride, Your Kokan  
**Region:** Konkan, Maharashtra  
**Brand:** User-provided KR logo; charcoal black, emerald green and white. Light mode default, dark mode selectable.

## Systems
- Customer Android app: OTP login, pickup/drop, live map, five ride types, fare estimate, booking, driver tracking, ride-start OTP, cash/UPI, ratings, history, wallet, offers, profile, SOS and location sharing.
- Driver Android app: OTP login, registration, document uploads, vehicle selection, admin approval, online/offline, timed requests, navigation, ride OTP, completion, earnings and payout requests.
- Admin web panel: secure login and roles, dashboard, live Konkan driver map, driver/customer/ride management, approvals, category reports, pricing, commission/subscription plans, cancellation/night charges, vehicle catalog, branding/theme/media editor, mobile preview, offers, referrals, push notifications, payments, payouts, finance reports, languages, policy/content publishing and permissions. Admin-editable settings must be remotely configurable with validation, preview, effective dates, version history, rollback and audit logs; do not hardcode business values in apps. See `docs/ADMIN_CONFIGURATION_CATALOG.md`.

## Exactly five launch ride categories
1. Bike
2. Auto
3. E-Rickshaw
4. Car — private 4–5 seat car
5. Taxi — black-and-yellow passenger van/tempo, visually distinct from private car

Parcel, tours, packages, pool rides and outstation features are excluded from launch.

## UI direction
Use the user's supplied screenshots as the visual reference: clean white/light customer UI with emerald accents and matching charcoal dark mode; driver dashboard with clear online state, earnings and ride-request card; desktop admin with left navigation, KPI cards and live map. Keep the KR logo consistent. English, Hindi and Marathi must be available on every system and changeable at any time.

## Proposed stack
- Flutter customer and driver Android apps
- React + TypeScript admin web
- Firebase Authentication, Firestore, Cloud Functions, Storage and Cloud Messaging
- Google Maps Platform
- Razorpay/UPI with server-side payment verification

## Owner requirement: editable admin control centre
The Admin Panel is the central control centre for operational and business configuration. The owner/authorized admins must be able to edit prices and fare rules, commission or driver pass plans, cancellation/night charges, vehicle categories and their images/seats/labels, app name/tagline/logo/brand assets, theme tokens, languages/translations, offers/referrals, notification templates, support/policy content, service zones and operational switches without publishing a new mobile-app build. Changes are validated, previewed, permission-gated, effective-dated, versioned, auditable and reversible. The five agreed vehicle categories remain the launch set; the admin catalog must support adding a new category later, subject to backend support, regulatory approval and a controlled publish process. Admin configuration cannot create a new executable app feature that has not been developed; new feature code still requires a software release. Never allow an admin edit to bypass server-side fare, payment, driver-approval or safety controls.

## Security and production requirements
- Drivers cannot receive or accept rides until admin approval.
- Fare, commission, ride matching and ride state transitions are server-authoritative.
- Fare is frozen for an accepted booking.
- Payment completion is verified server-side through provider callbacks/webhooks.
- Admin actions are permission-checked and audited.
- Secrets never ship inside mobile apps.
- SOS is only shown as operational after its real escalation/contact workflow is configured and tested.

## Repository layout
```
apps/customer_app/       # Flutter customer app
apps/driver_app/         # Flutter driver app
apps/admin_panel/        # React + TypeScript admin
backend/functions/       # Firebase Cloud Functions
backend/firestore.rules
backend/storage.rules
backend/firestore.indexes.json
shared/contracts/
shared/assets/
docs/
```

## Delivery phases
1. Screen-by-screen UI approval.
2. Firebase environments, schema, security rules and secrets.
3. Authentication, profiles and driver approval.
4. Customer booking, driver workflow and transactional matching.
5. Admin management and audit logs.
6. Maps, OTP, notifications and payment sandbox integration.
7. Automated/device/security tests and Konkan pilot.
8. Signed APKs and Play Store AAB after compliance checks.

## Live launch configuration still needed
Firebase project and billing/quotas; Android application IDs and signing key; restricted Google Maps API keys and billing; OTP provider configuration; Razorpay merchant account and webhook secret; production domain/hosting; support and SOS escalation contacts; privacy policy, terms, cancellation/refund policy and Play Console declarations.

**Status:** This document is the project baseline only. No production backend, live integration, tested APK or Play Store-ready AAB is claimed until implemented and verified.
