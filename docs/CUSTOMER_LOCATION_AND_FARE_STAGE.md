# Customer pickup/drop and published fare configuration

## Implemented in this stage

- Customer Home now has editable pickup and drop address fields.
- Basic validation prevents empty or identical pickup/drop text.
- Customer app loads the latest published fare configuration through the authenticated callable `getPublishedFareConfigs`.
- Ride category cards show the configured minimum fare and per-kilometre rate when available.
- The customer UI does not invent fallback prices when no admin fare config has been published.

## Important distinction

This is address text entry and a published rate display, **not yet a Google Maps integration or a final fare quote**. The current UI deliberately does not calculate a trip total from an assumed distance. Pickup/drop coordinates, place autocomplete, map pin selection, route distance/duration, ETA, and route-based total fare remain to be implemented.

## Required Google Maps setup

Before enabling maps:
1. Create separate restricted Android and iOS API keys for the Customer app.
2. Enable Maps SDK for Android/iOS, Places API (New), and Routes API in Google Cloud.
3. Configure billing and restrict each key by the exact Android package + signing SHA fingerprints or iOS bundle identifier.
4. Keep server-side Routes API credentials in Firebase Secret Manager; never ship a server key in Flutter.
5. Add native platform folders and configure Google Maps API keys in Android manifest/iOS AppDelegate or plist as required.
6. Implement Places autocomplete and selected place coordinates, then calculate route distance/duration server-side and apply the latest fare configuration on the server.

## Fare config behavior

- Only published fare configs are returned.
- Latest published config per each of the five allowed categories is selected.
- Customer app displays minimum fare and per-km rate as indicative pricing details, not a guaranteed total.
- Admin must publish rates for categories before customers see amounts.
- The final booking quote must be server-computed and stored as a fare snapshot; do not accept client-submitted totals.

## Verification status

No Google Maps API key or billing configuration was provided, so Maps/Places/Routes are not active. No Flutter analyze/build, Firebase emulator tests, Functions build or deployment were run for this stage.
