# Driver Bank / UPI Payout Profile

## Driver app
- Added a payout profile form to Driver Home.
- Driver can enter account holder name and choose Bank Transfer or UPI.
- Bank mode validates bank name, 9–18 digit account number and IFSC format.
- UPI mode validates a UPI ID format.
- Driver can retrieve their own payout profile through an authenticated callable.
- Account number is obscured while entering and masked in the admin list.

## Backend and admin
- `saveMyPayoutProfile` writes to private `driverPayoutProfiles/{driverUid}`.
- `getMyPayoutProfile` only returns the signed-in driver's own details.
- `listDriverPayoutProfilesAdmin` requires an admin claim and returns masked account number, account holder name, bank, IFSC, UPI ID, preferred method and verification status.
- Admin panel has a Payout Profiles page with latest 200 profiles.

## Security and verification caveats
- Firestore data is protected by Firebase/Google managed encryption at rest and TLS in transit; this is not application-level field encryption or a dedicated payment vault.
- Do not store UPI PIN, OTP, card PIN, passwords or internet banking credentials.
- Full account number is returned only to the authenticated driver who owns the profile. Admin listing masks it.
- Bank ownership / penny-drop verification, UPI validation with provider, admin approve/reject workflow, access audit for any future sensitive reveal, and automated payouts are not implemented.
- Do not mark a driver payout as paid until the transfer is actually completed and independently reconciled.
- Production launch should use a regulated payment/payout provider and a security review; consider tokenizing bank details rather than keeping raw account numbers in application documents.

## Commits
- Backend payout profile callables: `03363f6e18cac5e5e4d4d8e06843c3f7ef1dc727`
- Driver payout form: `3fa312f8cee1e81008a69ebc5409a295850cacfa`
- Driver home integration: `57dbbff0aea0f790f9214248529dbb50cf9e636b`
- Admin masked profile list: `123a09503ed3d2f8556c97fac0c97fc878bed8a4`
- Admin navigation: `945612279e1ec8f4f229b03e706b70570e307205`

## Verification
Source committed on `phase-1-admin-ui`. No build, static analysis, automated tests, Firebase deployment or live bank/UPI verification has been run.
