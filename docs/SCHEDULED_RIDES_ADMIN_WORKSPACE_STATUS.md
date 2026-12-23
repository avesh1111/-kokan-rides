# Scheduled Rides Admin Workspace — status

## Implemented
- Added protected callable `listScheduledRideBookings`, returning the next 100 scheduled or driver-assigned rides ordered by pickup time.
- Added protected callable `assignScheduledRideDriver`.
- Assignment transaction checks that the ride is a future scheduled booking, driver application exists, driver and user approval are approved, account is active, and driver's category matches the ride.
- Assignment writes driver UID, status `driver_assigned`, admin actor, reason, timestamp and ride audit event.
- Admin Panel → Rides now opens the Scheduled Rides workspace.
- Workspace lists upcoming rides and shows category, scheduled time, route coordinates/place labels, fare snapshot and current assigned UID.
- Admin can assign or reassign using a Driver UID and mandatory reason.

## Safety and limitations
- This is an admin assignment record, not a driver-confirmed acceptance. No driver push notification, in-app offer, acceptance/decline, availability reservation, double-booking prevention or automatic dispatch is implemented.
- Assignment does not verify that the driver has no overlapping scheduled ride. Admin must confirm availability out of band before assigning.
- Driver matching currently checks top-level category only. Eco subtype matching and service-zone checks are not yet integrated.
- The customer booking quote currently stores coordinates; readable place labels may not be present in all older/new bookings.
- The list is limited to 100 records; pagination and date filters are not implemented.
- No build, automated test, Firebase emulator test, deployment or device test has been run.

## Commits
- Backend listing and guarded assignment: `f71512c929793c4c961bd3411b9d33af8479010f`
- Admin workspace: `ff29b1a4434c823eca4ab17dc186c35979faa5fa`
- Admin navigation: `56b6af990eb84c9a9c87bdc2f697b0be20b938ea`
