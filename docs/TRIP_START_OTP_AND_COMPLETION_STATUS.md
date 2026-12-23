# Trip Start OTP and Ride Completion

## Implemented
- Customer callable `getMyRideStartOtp` issues a six-digit code only for the signed-in customer's own accepted scheduled ride.
- Only a SHA-256 hash of the start code is stored on the ride document; the raw code is returned only to the authenticated customer who owns the ride.
- Code validity is 10 minutes; repeat issue is throttled during that period.
- Driver callable `startRideWithOtp` validates assigned driver, ride state, code expiry and code hash before moving the ride to `in_progress`.
- Incorrect code attempts are persisted; five incorrect attempts block further attempts for that issued code.
- Successful start deletes the stored OTP hash and attempt counter, records start timestamp and writes an audit event.
- Customer receives a push notification when the trip starts (delivery depends on FCM configuration).
- Driver callable `completeMyRide` allows only the assigned driver to complete an `in_progress` scheduled ride.
- Completion records completion timestamp, fare from the saved quote snapshot, selected payment method (cash/UPI), and leaves payment status `pending`.
- Customer receives a trip-completed push notification with amount and payment method.
- Driver app inbox now keeps assigned, accepted and in-progress scheduled rides visible; it exposes Accept/Decline, OTP verification/start, and Complete Ride controls.
- Customer lifecycle service can retrieve the start code for its own accepted scheduled ride.

## Important boundaries
- This workflow currently covers scheduled bookings only. Immediate `Ride Now` dispatch/start/completion is not implemented.
- Customer-facing screen to display the start OTP is not yet wired into the customer UI; the authenticated service/backend are ready but UI integration remains.
- Final fare is the accepted quoted fare snapshot; waiting time, tolls, extra distance and adjustments are not calculated here.
- Selecting cash/UPI records the intended payment method only. No payment gateway or cash/UPI receipt verification exists; payment remains pending.
- Admin settlement/reconciliation and driver earnings ledger are not implemented.
- Location sharing must be connected to active trip lifecycle and stopped on completion (completion deletes the last location).
- No tests, emulator runs, builds, Firebase deployment or physical-device verification have been performed.

## Commits
- Lifecycle callables: `14478322fa199be957822426b0e004d62380d91f`
- Persist OTP attempt counter: `c42d6d26d181710ca35d8fa467f7d2d131fef3eb`
- Driver inbox lifecycle statuses: `889bfa5b058b769fb288bb24ed7e42a83c99503a`
- Customer lifecycle service: `f6740e668339dbdb641a9197940b8df194be34ba`
- Driver lifecycle service: `924cf79fcdd2cef5ee9c9bd400afe041c8dd98d4`
- Driver ride model: `24b8c2a6e886e68461427c63963cff25434c3dd4`
- Driver UI: `f86a61f3c706203793b9cd3836e18615eb75cde5`
- Driver inbox lifecycle status payload: `4133dcbae4c71a4628ae7971bf601997aba07f4b`
