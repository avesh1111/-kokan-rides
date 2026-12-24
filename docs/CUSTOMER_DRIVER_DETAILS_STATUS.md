# Customer Driver Details

## Implemented
- Added authenticated callable `getCustomerRideDriverDetails`.
- The callable verifies the signed-in customer owns the ride.
- Driver details are returned only after a driver is assigned and while the ride is assigned, accepted or in progress.
- It reads the matching driver application and returns only approved profile fields: driver name, phone number, vehicle number, vehicle model and category.
- Aadhaar, driving licence, RC paths, document URLs and other private verification material are never returned.
- Customer tracking screen displays driver name, vehicle model/category, registration number and a Call action using the device dialer.
- Added `url_launcher` dependency for the call action.

## Not yet implemented
- Driver profile photo is not collected in the current driver registration flow. The screen uses a neutral avatar; no photo is fabricated.
- No masked/relay calling; the Call action opens the driver's stored phone number in the phone dialer.
- Driver details are not shown before assignment or after ride completion/cancellation.
- This callable and UI have not been built, deployed or tested against Firebase. Driver application must have `reviewStatus: approved` for details to be returned.

## Commits
- Backend callable: `1888dd9fa047e6606860b1d253e5e1fead0f7e79`
- Customer service: `c0d664e7c8665b929ca614c6875664cf3e3eff1b`
- Customer UI: `2b062294f1bcc95935c6396fd26f6bffcfab3817`
- Dialer dependency: `7324f6a3254604a8af2621dd8aa15412159aec66`
