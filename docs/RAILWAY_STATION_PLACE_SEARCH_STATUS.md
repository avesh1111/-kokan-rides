# Railway Station and Place Search — status

## Implemented on phase-1-admin-ui
- Added authenticated Cloud Function `searchRidePlaces`.
- Uses Google Places API (New) Text Search through a server-side secret; API key is not sent to the mobile app.
- Customer location picker now supports typed search for addresses, landmarks and railway stations.
- Search results show name/address; results classified by Google as train/transit stations display a train icon.
- Selecting a result moves the map pin to its coordinates. Customer confirms the final pickup/drop point.
- Map pin selection and current-location selection remain available.

## Required Firebase / Google Cloud setup before runtime use
1. Enable Places API (New) in the Google Cloud project linked to Firebase.
2. Ensure Google Maps Platform billing and API restrictions are configured appropriately.
3. Set the Cloud Functions secret named `GOOGLE_MAPS_SERVER_KEY` to a server key restricted to Places API (New). Never put this key in Flutter assets, source control or chat.
4. Deploy the callable function and test it with an authenticated customer account.
5. Ensure Android/iOS Google Maps SDK keys are separately configured and restricted to their respective app identifiers.

## Limitations
- Search language is currently English (India region bias); Hindi/Marathi localization remains to be added.
- Station classification depends on Google's returned place types; some stations may not be tagged as railway stations.
- No dedicated station-only filter, recent/favourite places, route-aware station selection or service-zone validation yet.
- Place search is not an offline feature; map pin selection still requires map tiles/network in normal use.
- No build, API integration test, emulator test, deployment or physical-device test has been run.
