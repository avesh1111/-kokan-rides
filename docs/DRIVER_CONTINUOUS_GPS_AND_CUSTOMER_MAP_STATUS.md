# Driver Continuous GPS and Customer Map Marker

## Implemented
- Driver scheduled ride panel starts GPS publishing after OTP-verified trip start.
- GPS position is published immediately and then every 15 seconds while the Driver scheduled ride panel remains open and the ride is in progress.
- When the driver app is reopened and an in-progress scheduled ride is loaded, the active ride card starts foreground GPS publishing again.
- Driver location publishing uses the authenticated `updateMyActiveRideLocation` callable; the backend checks assigned driver identity and accepted/in-progress state.
- Driver panel cancels the periodic timer after successful ride completion and when the panel is disposed.
- Customer tracking screen now renders a Google Map with a driver marker using the latest location snapshot.
- Customer screen refreshes the snapshot every 15 seconds and shows a stale-location warning when the last update is older than two minutes.

## Limitations and requirements
- This is foreground-only tracking. GPS publishing stops when the Driver panel/app is closed or backgrounded; Android/iOS background location service and native permission configuration are not implemented.
- Driver GPS updates are attempted every 15 seconds; network failures are currently ignored after the initial attempt and the next timer tick retries.
- Google Maps native API keys and platform restrictions must be configured in Android/iOS before map rendering works.
- Customer map refreshes a callable snapshot every 15 seconds; it is not a realtime socket/Firestore listener.
- No route polyline, ETA, driver profile photo, vehicle details or call button yet.
- No build, analyzer, automated tests, emulator test, deployment or physical-device verification has been performed.

## Commits
- Driver foreground GPS publishing: `4f8187d7b4e388d1a5094572de884170f12902b4`
- Customer Google Map driver marker: `f3b931e26af1c6ecc09e1e53b9c60c1969fb7261`
