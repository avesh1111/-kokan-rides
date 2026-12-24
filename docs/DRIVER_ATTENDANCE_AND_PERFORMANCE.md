# Driver Attendance and Performance

## What is recorded
- Each approved driver going from offline to online opens one `driverOnlineSessions` record.
- Going offline closes the active session and records its duration in seconds.
- Repeated online requests do not create duplicate sessions while the presence record is already online.
- Driver attendance and performance is exposed through authenticated callable functions:
  - `getMyDriverPerformance`: the signed-in driver can read their own summary.
  - `listDriverPerformanceAdmin`: admin-only report across the latest 200 driver profiles, latest 1,000 sessions and latest 1,000 earnings records.

## Metrics
- Online hours and session count: last 30 days, based on online/offline actions.
- Completed rides and earnings: based on available `driverEarnings` ledger records. Older completed rides without a ledger record are not included.
- Rating and rating count: values on the driver application record.
- Admin payout figures are ledger statuses; they do not prove that a bank or UPI transfer settled.

## Important limitations
- This is an availability-session tracker, not verified attendance or proof that a driver was physically ready to accept a ride.
- If the app is closed, killed, or loses connectivity while online, the session can remain open until the driver next sends an offline update. The current implementation does not have a scheduled stale-session closer.
- No background GPS monitoring is introduced by this feature.
- Session records are created/closed by the trusted callable; direct client writes should remain blocked by Firestore rules.
- No admin manual attendance correction workflow is included yet.
- Metrics are bounded by the latest records fetched (200 sessions per driver, 1,000 sessions and 1,000 earnings in the admin report), not an unlimited lifetime aggregate.

## Operational follow-up
Before production, deploy reviewed Firestore rules and Functions, add automated tests for repeated toggles and interrupted sessions, decide a stale-session timeout policy, and validate performance aggregates against the final ride/payment ledger.
