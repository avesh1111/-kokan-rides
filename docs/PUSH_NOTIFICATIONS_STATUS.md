# Push Notifications — scheduled ride updates

## Implemented on phase-1-admin-ui
- Added callable `registerMyDeviceToken` and `unregisterMyDeviceToken`; authenticated users can register only their own FCM token.
- Device tokens are stored under `users/{uid}/deviceTokens/{sha256(token)}`; raw token is not used as document ID.
- Customer and Driver apps request notification permission, retrieve FCM token, register it through the callable and register refreshed tokens.
- Both apps display foreground FCM messages as in-app SnackBars.
- Backend uses Firebase Admin Messaging to notify a driver when Admin assigns a scheduled ride.
- Backend notifies the customer when the assigned driver accepts the scheduled ride.
- Invalid/unregistered FCM tokens are cleaned up.
- Push delivery failures are logged and do not roll back or make a successful ride assignment/acceptance appear to fail.

## Required setup before real delivery
- Enable Firebase Cloud Messaging for the Firebase project.
- Complete Android native Firebase configuration and ensure notification permission/channel setup for target Android versions.
- Complete iOS APNs key/certificate configuration in Firebase Console and native iOS project setup.
- Deploy updated Cloud Functions.
- Install updated app builds, grant notification permission and sign in to register device tokens.
- Test foreground, background and terminated app delivery on physical Android/iOS devices.

## Limitations
- Notification tap routing/deep links to the exact ride detail screen are not implemented.
- Customer notification is sent on driver acceptance; customer is not yet notified of decline/reassignment.
- Admin UI does not yet display FCM delivery receipts or token/device diagnostics.
- No build, automated tests, emulator tests, function deployment or physical-device notification test has been run.
- Native Android/iOS project directories and Firebase config files are still absent from the repository; therefore runtime delivery is not yet verified.

## Commits
- FCM send helper: `be4351ed28cc463eef1d9ef5502b747d9c5f0bbe`
- Secure token registration: `e008e481e5d5c551b1db0c7f36e6b4ccd3e7523a`
- Assignment and acceptance push: `bf5a7e717f6aa8b81cee8c5bb894da71158fa7d8`
- Customer FCM service: `db36e621535877262626225b7ec76aa62824981a`
- Driver FCM service: `f65dd518972d284c70b3a22799ffda25834c6fdc`
- Customer app integration: `fd1ae07278a2c17980719297bff2cbd5f1d144f4`
- Driver app integration: `929862239b56c4981b822c9dfc2e7bdc8996eeb2`
- Safe delivery failure handling: `3392666cc53907551cb3c9778eaed1a0faebe967`
