# Customer map pin picker

## Implemented

- Added `google_maps_flutter` and `geolocator` dependencies.
- Added `LocationPickerScreen` for selecting pickup and drop by moving the map under a fixed pin.
- Added a current-location button with runtime location permission handling.
- Customer Home opens the picker for both pickup and drop.
- Customer Home passes selected coordinates to the authenticated `createFareQuote` callable.
- A returned quote is displayed with fare, route distance and estimated duration.
- The UI explicitly says that the estimate does not create a booking.

## Initial map position

The map opens over the Konkan region (initial camera target near 17.0005, 73.3120). Users can pan and zoom to another location. This is only an initial viewport, not a service-area boundary.

## Native platform configuration required

This repository currently has no generated Flutter `android/` or `ios/` platform folders. After creating them with Flutter tooling, configure:

### Android

- Add the Google Maps Android SDK key to `android/app/src/main/AndroidManifest.xml` as the `com.google.android.geo.API_KEY` metadata value.
- Add location permissions to the manifest:
  - `android.permission.ACCESS_FINE_LOCATION`
  - `android.permission.ACCESS_COARSE_LOCATION`
- Restrict the Android key to the customer package ID `com.kokanrides.customer` and the release/debug signing certificate SHA fingerprints.

### iOS

- Add the Maps SDK for iOS key using the official Google Maps Flutter setup in `AppDelegate` (or the current platform-specific setup for the generated Flutter version).
- Add `NSLocationWhenInUseUsageDescription` to `Info.plist`.
- Restrict the iOS key to bundle ID `com.kokanrides.customer`.

### Google Cloud

- Enable Maps SDK for Android and Maps SDK for iOS for the mobile map display.
- Enable Routes API for server-side route calculations.
- Configure a separate server-only key for Routes API in Firebase Secret Manager as `GOOGLE_MAPS_SERVER_KEY`.
- Apply API restrictions, billing budgets/alerts and quotas. Never put the server key in Flutter or commit keys to Git.

## Current limitations

- The selected point is stored as latitude/longitude. Human-readable address / Places autocomplete and reverse geocoding are not yet connected.
- The app has no verified generated native platform folders or API key, so map rendering cannot be claimed as working yet.
- Route quote requires the backend function deployment and server secret.
- Backend currently requests DRIVE routing for all five categories; category-specific mode and service-area policy must be resolved before production.
- Location permission denied or GPS disabled does not crash the picker; user can still manually pan the map.
- No Flutter dependency resolution, analyze, device test, Firebase deploy or Google Maps live test was performed for this commit.

## Safe setup checklist

1. Generate Flutter Android/iOS platform folders in a trusted development environment.
2. Register/review package and bundle identifiers.
3. Add restricted mobile map keys to native platform config.
4. Set the server-only Routes key as a Firebase secret.
5. Deploy and test the fare callable in staging.
6. Test GPS denied, GPS disabled, map selection, no-route response, expired quote and all five category fare configurations.
