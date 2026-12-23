# Mobile authentication service notes

The Customer and Driver apps each contain a small Firebase Phone Auth service.

- Phone numbers are validated in E.164 format before requesting an OTP.
- OTP verification signs in with Firebase Authentication.
- The service does not create user profiles, grant roles, approve drivers, or write booking/payment data.
- Customer/Driver role assignment and driver approval must be performed by trusted server code after checking the authenticated UID.
- Firebase must be initialized with each app's own generated FlutterFire options before this service is used.
- On-device OTP, test-number, quota, and abuse-protection behavior still needs verification.

Files:
- Customer: `lib/services/customer_auth_service.dart`
- Driver: `lib/services/driver_auth_service.dart`

Do not treat this as a complete login screen or production-authentication sign-off.
