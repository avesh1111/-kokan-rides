# Live Ride Tracking Foundation

## Implemented on phase-1-admin-ui
- Added authenticated callable `updateMyActiveRideLocation`.
- The callable accepts ride ID, latitude, longitude and optional accuracy; validates coordinate ranges and accuracy.
- Only the UID assigned to an accepted/in-progress scheduled ride can publish location.
- Added customer callable `getCustomerRideTracking`; it returns ride status and the latest driver location only when the signed-in customer owns that ride.
- Added CustomerRideTrackingService to retrieve a typed tracking snapshot.
- Added DriverRideLocationService to request location permission, read the current high-accuracy position and publish it to the assigned ride.
- Added Geolocator dependency to Driver app.
- Direct Firestore access remains denied by current rules; these features use authenticated Cloud Functions and Admin SDK.

## Privacy and safety boundaries
- Location is not a public feed; customer access is checked against `customerUid`.
- Driver access is checked against `driverUid` and ride status.
- Location is only accepted for `driver_accepted` or `in_progress` scheduled rides.
- This is a location-sharing foundation, not a complete continuous tracking experience.

## Remaining before customer-visible live map
- Connect DriverRideLocationService to an actual trip-start/active-ride screen and publish location periodically while the trip is active.
- Add stop-sharing on trip completion/cancellation and retention/deletion policy.
- Connect CustomerRideTrackingService to the customer booking confirmation/active ride screen with periodic refresh or realtime listener.
- Render driver marker on Google Map and display last-updated/stale-location state.
- Add driver photo, vehicle details and call action from verified driver profile.
- Define active trip state transitions and start-trip OTP before opening continuous tracking.
- Add rate limiting/throttling and validate location freshness.
- Test permissions, background location behavior, battery impact, emulator and physical devices.
- Deploy Cloud Functions only after review and index/config checks.

## Important status
- No live location has been tested on a physical device.
- Driver service currently publishes a single current position when called; it does not yet run a background/continuous stream.
- Customer service fetches a snapshot when called; it does not yet subscribe or poll automatically.
- No APK/iOS build or Firebase deployment has been performed.
