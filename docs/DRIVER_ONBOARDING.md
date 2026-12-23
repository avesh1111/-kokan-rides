# Driver onboarding and verification workflow

## Application flow

1. Driver signs in with Firebase Phone Authentication.
2. The app collects legal name, selected vehicle category, vehicle registration number and model.
3. Driver uploads Aadhaar, driving licence, vehicle RC and vehicle photo to private Cloud Storage objects under `driverDocuments/{firebaseUid}/...`.
4. The app calls `submitDriverApplication` with profile fields and the four Storage object paths (not download URLs).
5. The callable derives the UID and phone number from the verified Firebase Auth context. It ignores any client attempt to set approval state or role.
6. New applications are stored as `pending`; Admin reviews them using the protected `setDriverApproval` callable.
7. Only server-side approved status may enable driver availability or dispatch eligibility.

## Callable contract

`submitDriverApplication` input:

```json
{
  "driverName": "Driver legal name",
  "vehicleNumber": "MH-XX-AB-1234",
  "vehicleModel": "Vehicle model",
  "category": "bike",
  "documents": {
    "aadhaar": "driverDocuments/FIREBASE_UID/aadhaar.jpg",
    "drivingLicense": "driverDocuments/FIREBASE_UID/driving_license.jpg",
    "vehicleRc": "driverDocuments/FIREBASE_UID/vehicle_rc.jpg",
    "vehiclePhoto": "driverDocuments/FIREBASE_UID/vehicle_photo.jpg"
  }
}
```

Allowed categories: `bike`, `auto`, `e_rickshaw`, `car`, `taxi`.

The callable checks authentication, required strings, allowed category, required document keys and that every object path is scoped to the authenticated UID. It writes a pending application and a basic driver role marker. It does not accept public URLs, approve the driver, validate government document authenticity, or upload files.

## Required before real use

- Implement and test private Storage upload rules for the four document types, with strict file size and MIME checks.
- Add server-side document existence checks before accepting the application.
- Add admin review UI and a secure document viewer with access logging.
- Ensure dispatch and online status are enforced server-side against `driverApprovalStatus == approved`; a client-side toggle is never sufficient.
- Add validation appropriate to supported Indian vehicle registration formats and required fields for each vehicle category.
- Establish a retention/deletion policy for Aadhaar and other identity documents; collect only what the business legally needs and restrict staff access.
- Emulator-test unauthorized calls, malformed paths, duplicate submissions, approved-driver resubmission, and all approval transitions.
- Review the existing `setDriverApproval` callable and all custom-claim bootstrap processes before production deployment.

## Status

The callable foundation is committed on `phase-1-admin-ui`; it has not yet been compiled, emulator-tested or deployed. Storage remains deny-all until the dedicated private upload policy is implemented. Do not collect real identity documents through this unfinished workflow.
