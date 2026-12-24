# Driver Earnings and Payout Reconciliation

## Earnings ledger
- A fare quote snapshots the commission percentage from the published fare configuration.
- Ride booking stores that commission percentage inside the immutable fare snapshot.
- When the current scheduled-ride completion flow marks a ride completed, a `driverEarnings/{rideId}` record is created in the same Firestore transaction.
- Gross fare, commission percentage, platform fee and driver earning are stored as a calculation snapshot.
- Driver earnings are calculated as gross fare less the configured commission percentage.
- Driver app can view the latest 100 earning records and totals: recorded, marked paid and pending.
- Driver earnings statement callable returns weekly (last 7 days) and monthly (last 30 days) summaries plus up to the latest 500 ledger rows.
- Driver can export those available rows as a CSV file using the device share sheet. This is a convenience statement, not a tax invoice or audited settlement certificate.
- Admin can view latest 200 earning records.
- Admin driver-wise settlement summary groups the latest 1,000 ledger rows by driver, showing ride count, gross fares, driver earnings, paid/pending amounts and disputed ride count. Admin can export this bounded summary as CSV.

## Admin reconciliation
- Admin confirms customer cash/UPI collection as confirmed, pending or disputed.
- Admin can set payout state: not ready, ready, on hold or paid.
- Maker-checker control: an admin prepares a payout by setting it to ready; a different admin must mark it paid after customer payment is confirmed and a transaction reference is supplied.
- Payout references are claimed transactionally in a dedicated collection and cannot be reused for a different ride.
- A payout already marked paid is locked against being reset or paid again.
- Preparation and approval admin UIDs are retained on the earning record and exposed in the admin workspace.
- Driver app has a payout history view for the latest 100 records marked paid, showing amount, ride ID, paid timestamp and transaction reference.
- When an admin marks a payout paid, the backend writes a persistent in-app notification under the driver's private user notification collection and attempts a push notification to registered device tokens. Driver can view the latest 100 notifications and mark them read.
- Every admin update is written to `adminAuditLogs`.
- Driver-facing totals are derived from recorded earning rows, not a bank balance.

## Critical limitations
- No payment gateway or bank/UPI payout API is connected. Payout history only displays ledger entries marked paid by an admin; it does not independently verify a bank credit.
- Push notifications are best-effort and may fail if permission or FCM token setup is missing. Persistent in-app notification centre currently records payout completion notifications; other ride events are not yet wired to it. No notification delivery receipt or unread badge is implemented.
- Driver selects cash/UPI in the current trip completion UI; this is not proof that customer paid.
- Admin must verify cash/UPI collection manually before confirming it.
- Admin manually transfers driver funds outside the app and records the transaction reference.
- Commission percentage is copied from the fare configuration at quote time. The current launch business model (commission vs subscription/pass) is not finally approved; do not publish a driver commission until business/legal review and explicit owner approval.
- No driver bank account/UPI onboarding or encrypted payout destination vault yet.
- Current completion callable supports scheduled rides only. Ride Now dispatch and completion are not production-ready.
- Old rides completed before ledger creation have no automatic earning row and need a controlled migration/reconciliation if historical totals are required.
- Latest-100/200 screens, latest-500 driver CSV statements and latest-1,000 admin summaries are bounded lists, not complete accounting statements or lifetime totals. Date-range filters, pagination and a full immutable accounting journal are still required for production reconciliation.

## Safety and accounting
- No payout should be initiated from this UI; it is an admin reconciliation record only.
- Before launch, independently test maker-checker approval and duplicate-reference guards, add immutable accounting journal entries, full-period reconciliation, role separation and a tested payment provider integration. Current payout records still depend on admins accurately entering the real bank/UPI transaction reference.
- Review applicable tax, invoicing, aggregator and driver settlement requirements with a qualified professional.

## Commits
- Earnings ledger and callables: `a9f651b603c69407b1270879c723854ef0a58d2a`
- Admin earnings workspace: `e535b8227b727631ae6a628fc2bdb73679d50426`
- Admin navigation: `c7fdf87ace8b8049a77616f25f5c8c5537ecf720`
- Driver earnings panel: `3f8bcbdd71de6bc66d247faa1ab6cdedbf3ea14b`
- Driver home integration: `82ed746ef7eec4f5e08ebb6321f8a3b2fd2a728a`
- Firestore index: `48479611f8027b93b51fa39ee2acb9d32f0d15a1`

## Verification
Source committed on `phase-1-admin-ui`. No build, static analysis, automated tests, Firestore index deployment or Cloud Functions deployment has been run.


## Ride lifecycle notification centre
- Customer and driver accounts use the private `users/{uid}/notifications` subcollection for persistent notification records.
- Driver and customer apps can load the latest 100 records and mark individual notifications read.
- Current persisted ride events include booking created, scheduled driver assignment, driver acceptance, cancellation, ride start and ride completion. Payout completion is also persisted for the driver.
- Customer app has a notification entry point in the app bar; driver app has a notification centre panel.
- These lifecycle records are currently in-app only. Push delivery is still explicitly best-effort for payout completion; ride lifecycle events are not all wired to FCM. No unread badge, bulk mark-read, pagination or notification retention policy is implemented.
- Ride Now driver dispatch and lifecycle are not production-ready, so this event list reflects the existing backend flows and not a completed real-time dispatch system.


## Admin announcement management
- Admin can send a title and message to all accounts, drivers only or customers only.
- Announcement delivery creates private in-app notification records for up to 450 matching users per send and writes an announcement record plus an admin audit record.
- Admin can view the latest 100 announcement records and recipient counts.
- Broadcasts are in-app only. SMS, email and push delivery are not implemented by this workspace.
- The 450-recipient cap is deliberate to keep each Firestore batch below its write limit. Larger audiences require repeat sends or a paginated background broadcast worker before launch.
- Admin must review audience and message carefully; there is no recall or edit-after-send feature.


## Notification templates and scheduled announcements
- Admin workspace includes reusable starter templates for maintenance, safety reminders and service-restored notices. Templates populate editable text; they do not send automatically.
- Admin may send immediately or schedule an in-app announcement up to 90 days ahead.
- A backend scheduler checks queued announcements every five minutes and processes up to ten due announcements per run.
- Each announcement dispatch processes at most 450 matching user accounts in one Firestore batch. Larger audiences are flagged as truncated and need a future paginated worker before production.
- Announcement status and recipient count are stored for admin history. Failed dispatches are marked failed for review; automatic retry and cancellation/edit controls are not implemented.
- Scheduler and Firestore composite index require deployment before scheduled delivery can operate. This feature has not been deployed or runtime-tested.
