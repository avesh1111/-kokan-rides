# Ride Cancellation and Cancellation Fee Workflow

## Customer cancellation
- Customer can cancel only their own ride.
- Allowed states: scheduled, searching, driver_assigned, driver_accepted.
- In-progress and completed rides cannot be cancelled through this callable.
- When a driver has already been assigned/accepted, the current configurable-policy placeholder computes 10% of quoted fare, capped at ₹100.
- This amount is recorded as pending admin review only. No payment is collected and no automatic deduction is made.
- Before driver assignment, no cancellation fee is recorded.

## Driver cancellation
- Assigned driver can cancel only a ride assigned to their UID and only while status is driver_assigned or driver_accepted.
- Driver must provide a reason.
- No automatic driver penalty is charged. Admin may review operational behaviour separately.
- Ride state becomes cancelled. Automatic reassignment/re-dispatch is not implemented.

## Security and audit
- Callable checks authentication, actor role and exact customer/driver ownership.
- Transaction checks current ride state before changing it.
- Cancellation actor, reason, previous/new state and fee snapshot are audit logged.
- Admin can list up to 200 recent cancelled rides and mark a cancellation fee as waived, upheld or not applicable with a note. Changes are audit logged.

## Important policy/legal caveat
The 10% capped at ₹100 is a provisional implementation inspired by the central aggregator guideline framework, not a confirmed final Kokan Rides policy. Applicability, valid-reason exceptions, customer disclosures, driver settlement and Maharashtra licensing conditions must be legally reviewed before launch. The admin review does not collect a fee or settle money.

## Not implemented
- Cancellation by customer after ride has started, safety emergency flow, automatic dispatch/reassignment, driver penalty collection, payment gateway debit/refund, notifications and cancellation analytics.
- Ride Now dispatch is not yet fully operational.
- No 24/7 support or emergency response should be advertised until staffed.

## Commits
- Cancellation callable: `1a56c4170722ec9bd7a9d4fe852eec79ae91d082`
- Customer service: `633465e5667314665dbf29fdc2269284498aa2cb`
- Customer UI: `14587ccff61693fb011d13c2a55dee9da7839442`
- Driver service: `5139613600c890adaed1130200421d29a328303e`
- Driver UI: `7003a2ad8bdc16c42d295c38489d33d50cc0b37c`
- Admin review backend: `eef9e8353d8176c9bd4c91a9d3393a994f71eee5`

## Verification
Source committed on `phase-1-admin-ui`. No build, static analysis, automated test, Firestore index deployment or Cloud Functions deployment has been performed.
