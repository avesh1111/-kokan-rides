# Driver document backend verification

## What the callable checks

Before `submitDriverApplication` writes a pending application, the backend checks all four required Firebase Storage objects:

- `aadhaar`
- `drivingLicense`
- `vehicleRc`
- `vehiclePhoto`

Each path must be inside `driverDocuments/{authenticated-uid}/`, use the matching document-key filename prefix, and contain only the allowed filename characters. The backend then reads the object metadata from the configured default Storage bucket and checks:

- the object exists and is readable by the Admin SDK;
- the returned object name exactly matches the submitted path;
- size is greater than zero and no more than 8 MiB;
- Aadhaar, driving licence and vehicle RC metadata declares PDF, JPEG or PNG;
- vehicle photo metadata declares JPEG or PNG only.

The callable accepts object paths, not public download URLs. It does not trust client-supplied review state. The application is written as `pending` only after these checks pass.

## Important security boundary

These checks verify object existence, path ownership convention, declared MIME metadata and size. They do **not** prove that an uploaded file's bytes match its declared MIME type, that the document is genuine, or that the person/vehicle details are authentic. Storage metadata can be supplied by the uploader. Add server-side file-signature inspection and malware/content scanning before treating documents as safe or authentic. Human/admin review is still required.

## Test plan before deployment

Run Firebase Emulator Suite tests (with the Storage and Functions emulators configured) for:

1. all four valid objects present and metadata within limits -> application is created as pending;
2. each required object missing in turn -> callable fails and no application is created;
3. object under another driver's UID -> rejected;
4. wrong filename prefix or malformed path -> rejected;
5. zero-byte object and object larger than 8 MiB -> rejected;
6. unsupported MIME metadata -> rejected;
7. vehicle photo declared as PDF -> rejected;
8. PDF/JPEG/PNG metadata for the three identity/vehicle documents -> accepted when all other checks pass;
9. approved application resubmission -> rejected;
10. pending/rejected application resubmission -> allowed after all four new/current objects pass checks.

Also test that client Storage rules prevent listing, updating and deleting private driver documents. Never use production customer documents as test fixtures.

## Deployment status

This change is committed to `phase-1-admin-ui` only. It has not been compiled, emulator-tested, or deployed. The deployed Firebase Functions and Storage rules remain unchanged. Do not enable real driver document collection until emulator tests pass and the rules/functions have been reviewed and deployed deliberately.
