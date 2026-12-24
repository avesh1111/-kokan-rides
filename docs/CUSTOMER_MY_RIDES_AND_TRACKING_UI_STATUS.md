# Customer My Rides, Start OTP and Tracking UI

## Implemented
- Added authenticated `listMyRideBookings` callable; it returns only rides whose `customerUid` matches the signed-in customer, newest first, capped at 50.
- Added CustomerRideHistoryService and a My Rides screen with ride category, booking type, pickup/drop labels, schedule time, fare, payment state and ride status.
- Booking confirmation now navigates to the My Rides tab.
- For an accepted scheduled ride, Customer can request and display the six-digit start OTP from the backend.
- Added Active Ride Tracking screen; it refreshes the tracking snapshot every 15 seconds while the screen is open and displays last-known coordinates plus freshness state.
- Customer tracking request remains authenticated and customer-ownership checked by the callable.

## Current limitations
- Tracking screen currently displays coordinates and status, not a moving Google Map marker.
- Driver location service currently publishes one position when invoked; periodic/background driver GPS publishing is not wired into an active trip screen. Therefore tracking may show no location or stale location.
- My Rides list refreshes manually/on screen entry; it is not a realtime Firestore listener.
- Start OTP is currently available only for accepted scheduled rides. Ride Now lifecycle is not yet implemented.
- If the OTP dialog is closed, backend currently prevents reissuing a new code for 10 minutes; the customer should keep the code visible until the driver enters it. A secure re-display mechanism is not implemented.
- Driver identity/photo/vehicle profile and call action are not yet returned in customer ride tracking.
- Payment remains pending; no cash/UPI receipt verification or online payment gateway.
- Composite Firestore index for customerUid + createdAt may be required.
- No build, tests, emulator, deployment or physical-device verification has been performed.

## Commits
- Customer ride history callable: `e7b0a7b8eb1f2dc614f793c67cfe4f600f7043d5`
- Customer ride history service: `944374887c1c962f042d808ef377c2474ef101ed`
- Customer My Rides / OTP / tracking UI: `a83a951e9f457903a6ad7ae6c99f0fe6fa02dc76`
- Main navigation and booking confirmation integration: `720f8e834faf15ba9b14acfcca62210f66547596`
