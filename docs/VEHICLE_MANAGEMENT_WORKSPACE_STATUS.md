# Vehicle Management Workspace — status

## Implemented on feature branch
- Added Admin Panel → Vehicles workspace.
- Admin can create a new Eco passenger EV subtype with unique ID, display name, seat capacity and optional Storage object path.
- New subtypes are always created disabled.
- Admin can list catalogue entries and request enable/disable with a reason.
- Cloud Functions enforce admin custom claim and write audit events.
- Server refuses activation until fare configuration, driver document profile, service-zone approval and legal review flags are all true.
- Catalogue reads expose readiness flags and basic metadata only.

## Current limitations
- Image upload is not implemented; UI accepts only an optional Storage path. Do not enter public URLs or secrets.
- Existing subtype name, seat capacity and image path cannot yet be edited; only creation and status changes are available.
- There is no admin workflow yet to mark readiness flags approved. This is intentional: activation stays blocked until proper fare/document/zone/legal review workflows exist.
- Existing four sample subtype IDs in the static JSON contract are not automatically seeded into Firestore.
- Customer app and driver registration still use a static subtype allowlist; they do not yet fetch the Firestore catalogue. Newly created types therefore will not appear in those apps yet.
- No Flutter/Vite/TypeScript build, emulator test, deployment or device test has been run.

## Commits
- Backend callables: `a120e125a3fd7e090c6c7aedfc010b6c5acf84d8`
- Admin workspace: `2726c4a9ee0781bf30ef7a1213bc0a48cbaee267`
- Admin navigation: `80c8873c16b734051b78825a7d66d6968e741837`
