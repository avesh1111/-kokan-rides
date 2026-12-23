# Driver registration screen

The Driver app now has a registration form UI at `lib/screens/driver_registration_screen.dart`.

## Form fields
- Full name
- One of the five launch vehicle categories: Bike, Auto, E-Rickshaw, Car, Taxi
- Vehicle registration number
- Vehicle make/model
- Aadhaar, Driving Licence, Vehicle RC and vehicle photo attachments

## Implementation notes
- Uses the signed-in Firebase Auth UID for Storage object paths. It never accepts a UID from a form field.
- Uses Firebase Storage `putData` and then calls the `submitDriverApplication` callable with object paths.
- Adds `cloud_functions` and `file_picker` dependencies to the Driver app.
- Each selected file is limited in the UI to 8 MB. Server-side Storage rules must enforce size and MIME type independently.

## Not ready for real document collection
Do not connect this screen to production or collect real Aadhaar/licence/RC data yet:
1. Current Storage rules are deny-all; private per-user upload and admin-only read rules have not been implemented or emulator-tested.
2. The callable currently validates path shape but does not verify that each Storage object exists, belongs to the authenticated UID, or has an approved content type/size.
3. Admin document viewing, access audit, retention/deletion and breach-response policies are not implemented.
4. The screen is not yet wired into the Driver app's main navigation/auth state.
5. Flutter dependency resolution, analyzer, emulator and device tests have not been run.

Before production, implement and test all server-side controls above. Do not make the bucket public or use public download URLs for identity documents.
