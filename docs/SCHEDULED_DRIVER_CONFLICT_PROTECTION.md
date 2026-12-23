# Scheduled Driver Double-Booking Protection

## Implemented
- Admin assignment checks the selected driver's existing scheduled rides in `driver_assigned` and `driver_accepted` states before saving a new assignment.
- Driver acceptance repeats the same check, so an earlier assignment cannot be accepted if it now conflicts with another confirmed/assigned booking.
- The check runs inside the Firestore transaction used to update the ride.
- A conflict rejects the assignment/acceptance with a clear `failed-precondition` message; the ride is not silently double-booked.
- Existing ride is excluded when an admin reassigns the same booking.
- Admin UI success copy now explains that the driver must still accept the assignment.

## Conflict window
- Uses scheduled pickup timestamp plus estimated trip duration.
- Adds a one-hour operational buffer after the estimated trip duration.
- If an old ride has no usable scheduled time, it is treated conservatively as a conflict.
- If duration is missing, a one-hour estimated duration is used (minimum 30 minutes).
- This is a first-pass scheduling guard, not a route-aware availability calendar. Travel time from the driver's previous drop-off to the next pickup is not calculated yet.

## Important limitations / next improvements
- Firestore composite index may be required for the query on driverUid + bookingType + status; deploy the index definition if Firebase reports an index requirement.
- Verify transaction query conflict behavior under concurrent admin assignments with emulator/load tests.
- Add route-aware deadhead travel buffer, shift hours, driver breaks, and manual override workflow with audit reason.
- No automated tests, emulator tests, deployment or real-driver test has been run.
