# Customer Support, Complaints and Refund Review

## Implemented
- Customer can submit a support ticket from each ride card in My Rides.
- Supported categories: ride issue, driver behaviour, fare/payment, lost item, safety concern and other.
- Customer must own the ride; description must be 10–1500 characters.
- Tickets are stored in `supportTickets` with customer, ride, assigned driver, category, description, status and refund review fields.
- Customer can see a ticket ID immediately after submission.
- Admin-only callable lists the latest 200 tickets.
- Admin Support & Refunds workspace displays ticket, ride/customer/driver IDs, complaint text and submission date.
- Admin can update ticket status (open, investigating, resolved, rejected), refund review status (not requested, under review, approved, declined, processed), refund amount and resolution note.
- Every admin ticket update is recorded in `adminAuditLogs`.
- Added Firestore index for customer ticket history.
- Corrected review submission transaction ordering so all Firestore reads occur before writes.

## Refund and support boundaries
- This is a complaint intake and refund-decision record workflow only.
- Selecting Approved or Processed does not move money or call a payment gateway.
- Actual refunds require a configured payment provider and finance reconciliation; no gateway has been connected.
- No customer ticket status timeline/list screen, email/SMS/push alerts, attachments, support-agent roles, SLA timer or 24/7 service promise yet.
- No automated safety escalation or emergency response process is connected. Safety complaints require a staffed operational process before launch.

## Commits
- Backend support and admin callables: `4742e33bd619e1539703c95f7539ee743edf18be`
- Customer support service: `bb79aa8820306985e751e4ffe7ab39075aab2255`
- Customer complaint form: `96397646d8e659bc7eb5151730e56c87e9975149`
- Admin workspace: `7972dc5ed4fed66511e77b0ee721031c5bb11ae1`
- Admin navigation: `eb7cca88b887e5a1b35a47e6dfcc44eeb1f543bd`
- Admin styles: `a931842d8b201a6d7bd90d362d1b185661786d79`
- Firestore index: `6e7ab4a971f61e328d430b89cea6a67452d211a6`
- Review transaction fix: `36762d19242f7297053856aea9fbfe415f22d94b`

## Verification
- Source committed on `phase-1-admin-ui`.
- Builds, static analysis, automated tests, Firestore index deployment and Cloud Functions deployment have not been run.


## Admin customer management
- Admin can list the latest 200 customer account records and filter by active or suspended status.
- Customer details show phone number, account UID, account creation/update times and up to the latest 50 rides.
- Admin may suspend or reactivate a customer account with a mandatory reason; each change is recorded in adminAuditLogs.
- Suspended customer accounts are blocked from creating new ride bookings. Existing ride records are retained, and this status control does not delete data or automatically cancel existing rides.
- Customer profile bootstrap preserves an existing accountStatus rather than resetting it to active, preventing a suspended account from being silently reactivated at sign-in.
- This workspace currently displays the verified phone number/UID rather than a full name or email because the customer profile flow does not yet collect those fields.
- Customer list and ride history are bounded (200 accounts / 50 rides). Search is over the currently loaded customer records only.


## Live admin dashboard
- The Dashboard workspace reads operational metrics from the protected `getAdminLiveDashboard` callable instead of rendering hard-coded sample figures.
- It reports today's ride records, currently online driver presence records, total customer accounts, active ride records, completed rides today and platform fees recorded in today's driver earnings ledger.
- The latest ten rides for today are displayed with pickup/drop labels, category, quoted fare and status.
- The workspace refreshes on entry and every 30 seconds, with a manual refresh control.
- Queries are capped at 5,000 records for bounded operational reads; totals based on those bounded snapshots may be incomplete at larger scale. Customer total uses Firestore count aggregation.
- Platform fees are ledger-recorded amounts, not proof of bank settlement or collected revenue.
- Live map pins, continuous driver movement and realtime streaming are not part of this dashboard update.
- The callable and workspace are committed but have not been deployed or runtime-tested against Firebase.


## Admin live driver location view
- A protected admin callable returns online-presence count and fresh GPS positions associated with accepted/in-progress rides.
- The workspace refreshes the feed every 15 seconds and filters GPS updates older than five minutes.
- Each location row includes driver name, category, vehicle number, ride status, coordinates and a link to open the coordinate in Google Maps.
- Current driver location publishing is only wired for accepted/in-progress scheduled rides; it is not continuous online-driver background tracking. Therefore online-driver count can exceed visible location pins.
- This iteration is a coordinate/location list with external map links, not an embedded interactive map. Background location permissions, broader Ride Now lifecycle tracking and embedded map rendering remain separate implementation work.
- The callable and UI are committed but have not been deployed or tested against live Firebase data.


## Driver active-ride GPS stream update
- Replaced the driver's 15-second timer-based location polling with a ride-scoped Geolocator position stream while the active ride screen is running.
- GPS publishing is limited to the active ride IDs already accepted by the backend callable; updates are throttled to at most one server write per ten seconds and use a 15-metre distance filter.
- The stream is stopped when the ride is completed/cancelled or the driver panel is disposed.
- This is a foreground-only improvement, not Android/iOS background tracking. Repository inspection found no checked-in native Android manifest/Gradle project files for the driver app, so a background location service, Android foreground-service notification, iOS background modes and platform permission declarations cannot be safely enabled in this code-only state.
- Before background tracking is added, native Flutter platform projects must be generated/verified and the required Android/iOS permission disclosure and user consent flow must be reviewed. Background tracking should run only for a clearly active ride, stop immediately on completion/cancellation, and comply with platform store policies.
- This code has not been built or tested on a device.
