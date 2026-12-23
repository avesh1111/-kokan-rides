# Customer ride request creation

## Implemented

- Added authenticated callable `createRideBooking`.
- Customer app calls it only after receiving a fare quote.
- Backend loads the quote from Firestore; client cannot submit its own fare, distance, duration, driver UID or ride status.
- Backend checks quote ownership, category, required quote fields, single-use status and two-minute expiry.
- A Firestore transaction creates a `rides/{rideId}` record with `status: searching`, a fare snapshot and independent `paymentStatus: pending`.
- The same transaction marks the quote as used and creates a ride audit event.
- Customer UI now offers **Confirm ride request** in the fare estimate dialog and shows the resulting ride reference.

## Transaction and authority

The server creates the ride ID and sets the initial state. Quote use is single-use and transactionally tied to booking creation. A failed/expired quote does not create a ride. The client never writes directly to the ride collection.

## Ride document fields

- `customerUid`
- `category`
- `pickup` / `drop` coordinates
- `distanceMeters` / `estimatedDurationSeconds`
- `fareSnapshot.quoteId`, `fareConfigId`, `quotedFare`, `currency`, `quotedAt`
- `status: searching`
- `paymentStatus: pending`
- `driverUid: null`
- server timestamps

## Not yet implemented

- This callable creates a request but does not yet search or assign a driver.
- No push notification or real-time customer booking status screen is connected yet.
- No booking cancellation workflow or no-driver timeout worker exists yet.
- Driver eligibility, location freshness, distance radius, category match, atomic offer/accept and dispatch retry logic are still required.
- Payment collection is not implemented; pending is only the initial status.
- Firestore rules remain restrictive; this callable is the only intended write path for this operation.

## Production checks still required

- Deploy only to a staging Firebase project after reviewing project ID and functions.
- Test expired, reused, foreign-owned, malformed and valid quote cases with the Firebase Emulator Suite.
- Confirm composite indexes and function region/latency.
- Add abuse protection, rate limits, idempotency for network retries, monitoring and alerting.
- Validate the quote and accepted fare snapshot against final cancellation/night/toll policies.
- No Functions build, emulator test, deployment or real device test was run for this code change.
