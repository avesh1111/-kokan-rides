# Fare Management Workspace — implementation status

## Changes
- Added `apps/admin_panel/src/FareManagementWorkspace.tsx`.
- Connected the workspace to Admin Panel → Rate Settings.
- Admin selects Bike, Auto or Eco and enters base fare, per-km, per-minute, minimum fare, waiting charge and commission percentage.
- Publish calls the authenticated `publishFareConfig` Cloud Function. Backend validates numeric values and commission <= 100%, writes a new fare configuration document and admin audit event.
- Published fare reads now include waiting charge and commission metadata.
- Each publish creates a new configuration record; customer quotes retain their referenced fare configuration snapshot.

## Important limits
- The admin form starts blank and does not yet load the existing published configuration into editable fields. This avoids presenting an unverified stale value as current; next iteration should add a secure admin read/history endpoint and prefill from the latest version.
- Waiting charge is stored and returned but not yet applied in quote calculation or final ride settlement.
- Fare config is currently category-level only. Eco subtypes, booking mode (Ride Now / Schedule / Rental), zone, effective date and future-only scheduling are not yet modelled.
- Commission is saved as metadata; no driver settlement or deduction ledger currently applies it.
- No emulator, TypeScript build, browser test, deployment or APK build has been run. Do not treat this feature as production-ready until tested.
