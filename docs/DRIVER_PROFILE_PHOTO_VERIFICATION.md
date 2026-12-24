# Driver Profile Photo Upload and Verification

## Implemented
- Driver registration now requires a separate Driver Profile Photo in addition to Aadhaar, Driving Licence, Vehicle RC and Vehicle Photo.
- Profile photo is selected as an image and uploaded to the driver's private Storage path under `driverDocuments/{uid}/profilePhoto_...`.
- Backend submission validation requires the profile photo object and checks image/jpeg or image/png metadata and the existing 8 MB size limit.
- Admin secure document review links now include Driver Profile Photo alongside the four existing items.
- Admin Approval Workspace includes a dedicated Driver Profile Photo preview.
- Customer driver-details callable creates a short-lived five-minute signed URL for the approved driver's profile photo.
- Customer tracking screen shows the signed profile photo when available, otherwise a neutral default avatar.
- Customer receives only the photo URL and public ride details; identity document paths and private documents remain excluded.

## Important migration / operational notes
- Applications submitted before this change do not contain `documents.profilePhoto`; admin document preview will not load all five files for those old applications. Such applicants need to resubmit with a profile photo, or admin/backend migration handling must be added before processing legacy applications.
- Existing approved drivers may not have profile photos; customer view safely falls back to a default avatar.
- Signed profile photo URL expires after five minutes. Customer screen currently loads details once when opened; it does not refresh the URL automatically after expiry.
- Storage rules, signed URL signing credentials, Firebase Functions and native app configuration must be deployed/configured and verified before production use.
- Profile photo content is not visually verified automatically. Admin must inspect it during manual review.
- No Flutter/web build, static analysis, automated test, Firebase deploy or device test has been performed.

## Commits
- Driver registration upload: `69789b19ee87f49e9e7ad0fe60fd4ced388f9dd4`
- Backend validation and signed URL: `2b4075923d3b07bf08aca8cc3a3ee501e55a482c`
- Admin review preview: `70bcc98117bb1c3c67e188df5b7c56af78358fc7`
- Customer service: `7bba071f63959e952ea8cbe155bf7911ddaf148f`
- Customer UI: `e6806bca1dabd8b31ffa939fdb6217252f00c5b1`
