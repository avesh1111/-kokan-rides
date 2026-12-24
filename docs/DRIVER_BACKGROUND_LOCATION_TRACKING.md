# Driver Background Location Tracking — Implementation Plan

## Current behaviour (verified in this branch)

- The driver app uses the `geolocator` package.
- `DriverScheduledRidesPanel` starts `DriverRideLocationService.startForegroundSharing(rideId)` when an `in_progress` ride is rendered and after the start OTP succeeds.
- The panel stops sharing after successful ride completion and before a driver-initiated cancellation.
- The UI explicitly tells the driver that GPS is shared while Kokan Rides is open.
- This is **foreground-only app-driven sharing**. It is not a persistent Android background service and must not be described as continuous background tracking.

## Required product behaviour

1. Location collection is permitted only for the authenticated, assigned driver while a ride is `in_progress`.
2. Do not collect or upload location while offline, idle, merely online, or for a ride that is only assigned/accepted.
3. Stop location updates immediately after ride completion, cancellation, sign-out, loss of assignment, or a server-side ride-state change.
4. If the app is backgrounded during an active ride, a clearly disclosed Android foreground service may continue location sharing after the driver grants the required OS permissions. The persistent notification must identify Kokan Rides and make the active-ride tracking status visible.
5. Do not request Android `ACCESS_BACKGROUND_LOCATION` by default. First implement and validate an Android foreground service using foreground-service location permission and runtime location permission. Only request background location if a later tested platform requirement genuinely needs it and the Play policy justification is satisfied.
6. iOS needs a separate, explicit location-background-mode implementation and permission explanation; Android behaviour must not be assumed to work on iOS.
7. No hidden tracking, no location collection before a ride starts, and no location upload after the ride ends.

## Implementation gates before enabling background mode

- Add/verify native Android project files and manifest. This repository currently has no `apps/driver_app/android/app/src/main/AndroidManifest.xml` at the inspected branch path, so native foreground-service declarations cannot safely be added yet.
- Confirm Flutter plugin and Android Gradle versions, minimum/target SDK, and whether a maintained foreground-task/location plugin supports the project's exact versions.
- Implement a single ride-scoped tracking controller that owns service start/stop and is idempotent across widget rebuilds.
- On service start, re-check authenticated UID and active ride state with the backend. Backend remains authoritative; client ride state alone is insufficient.
- Continue sending location through the existing authenticated `updateMyActiveRideLocation` callable. Preserve server checks that the caller is the assigned driver and the ride is active.
- On service restart/process recreation, do not resume tracking solely from cached ride IDs. Revalidate the active ride with the backend first.
- Use bounded update intervals and distance filters, handle denied/revoked permissions, GPS disabled, stale fixes, network loss, and battery restrictions.
- Keep a visible in-app tracking indicator and persistent Android notification while tracking. Provide an explicit stop/error state when permission or service availability prevents tracking.
- Test on physical Android devices across app foreground/background, screen locked, force-stop, reboot, permission downgrade, ride completion/cancellation, network loss, and multiple ride transitions.
- Add iOS implementation and device tests separately before claiming cross-platform background tracking.

## Privacy and retention

- Explain to drivers before they go online and again when a ride begins that location is shared with the customer/admin for the active ride.
- Collect only the minimum location precision and frequency needed for live ride progress.
- Define a documented retention/deletion period for raw GPS points; do not retain indefinitely by default.
- Restrict customer access to the assigned ride's current location and admin access by role; audit privileged access.
- Avoid putting raw coordinates in logs, crash reports, analytics, or notification payloads.

## Release status

**Not implemented or runtime-tested as a background service.** The current safe behaviour remains foreground-only. Do not enable background permissions or advertise background tracking until the native Android/iOS work, privacy notice, backend lifecycle checks, and physical-device test matrix above are complete.
