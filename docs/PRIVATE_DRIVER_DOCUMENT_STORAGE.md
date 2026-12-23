# Private Firebase Storage rules for driver documents

The Storage rules now define a narrow path for driver identity and vehicle documents.

## Allowed path and access

Path: `driverDocuments/{authenticatedDriverUid}/{documentType}_{timestamp}_{safeFileName}`

- A signed-in driver may create files only in their own UID folder.
- Only the four expected document prefixes are accepted: `aadhaar`, `drivingLicense`, `vehicleRc`, `vehiclePhoto`.
- Maximum object size: 8 MiB; empty objects are rejected.
- Accepted MIME metadata: PDF, JPEG, PNG. Vehicle photo is restricted to JPEG/PNG.
- A driver can read an exact object in their own folder.
- An authenticated user with the server-assigned `admin == true` custom claim can read an exact object in any driver's folder.
- Client list, overwrite and delete are denied. Other bucket paths remain denied.

## Important limitations

Storage rules validate declared MIME metadata, not the actual bytes or document authenticity. The trusted backend must independently verify object existence, owner path, size and metadata before accepting an application. Consider malware/content scanning and image/PDF parsing controls before production.

The current registration client uploads files before it calls `submitDriverApplication`. If the callable fails, orphaned uploads may remain. Add a controlled cleanup job and audit trail before production. Do not enable broad public URLs or bucket-wide listing.

## Required emulator test matrix

Run Firebase Storage Emulator tests before deploying these rules:

1. Unauthenticated upload/read: denied.
2. Driver A upload to Driver A folder with valid name/type/size: allowed.
3. Driver A upload to Driver B folder: denied.
4. Unsupported prefix, invalid extension metadata, zero-byte or over-8-MiB object: denied.
5. Vehicle photo uploaded as PDF: denied.
6. Driver A reads Driver A exact object: allowed.
7. Driver A reads Driver B object: denied.
8. Admin custom claim reads exact object: allowed.
9. Client list, overwrite and delete: denied.
10. Any non-driverDocuments path: denied.

## Deployment status

Rules are committed to the feature branch only. They have not been run in the Firebase Emulator or deployed to the user's Firebase project. Keep current deployed rules unchanged until emulator tests pass and the rules are explicitly reviewed.
