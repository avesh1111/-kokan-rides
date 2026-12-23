# Server-side route-based fare quotes

## Added

- Callable Cloud Function: `createFareQuote`.
- Flutter client wrapper: `FareQuoteService`.
- The customer sends category and pickup/drop coordinates only.
- The backend calls Google Routes API and computes distance, duration and fare.
- The backend selects the newest published fare configuration for the selected category.
- Quote is stored in `fareQuotes` with a two-minute expiry and a fare-config snapshot reference.
- The callable requires Firebase Authentication.

## Fare formula

`max(minimumFare, baseFare + distanceKm × perKm + durationMinutes × perMinute)`, rounded up to the next rupee.

This stage does not yet apply optional night charges, tolls, waiting charges, discounts, taxes, surge pricing or category-specific routing modes. Those must be specified and implemented before a customer quote is treated as final.

## Secret configuration

Set the Functions secret through the Firebase CLI in a trusted terminal:

```bash
firebase functions:secrets:set GOOGLE_MAPS_SERVER_KEY
```

Use a server-only Google Maps Platform key. Enable Routes API, restrict the key to the Routes API, and set suitable quotas and billing alerts. Do not add the key to Flutter, Git, app config or chat.

Deploy the Functions code only after reviewing the Firebase project and staging environment:

```bash
firebase deploy --only functions:createFareQuote,functions:getPublishedFareConfigs
```

A composite Firestore index may be requested for the category/status/createdAt query; create only the exact index reported by the Firebase error for the deployed query.

## Important production safeguards still required

- Validate pickup/drop against allowed service areas and prevent implausible coordinate inputs.
- Confirm route policy for bike/auto/e-rickshaw (current Routes request uses DRIVE).
- Add toll/night/cancellation/discount policy and fare versioning.
- At booking acceptance, revalidate quote expiry and store an immutable fare snapshot.
- Add abuse controls, rate limits, idempotency, monitoring and cost quotas.
- The current quote is an indicative estimate; it does not create a ride booking.
- Do not expose signed or server API credentials to client apps.

## Not yet verified

No Google Maps server key was supplied, no secret was set, and no Firebase deployment or emulator test was performed. The callable cannot return live quotes until the secret, Routes API, billing, Firebase project setup and required indexes are configured.
