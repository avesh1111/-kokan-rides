# Scheduled Ride Booking — implementation status

## Implemented
- Customer booking card now offers Ride Now and Schedule Ride.
- Scheduled booking asks for pickup date and local time.
- Customer UI blocks times less than 30 minutes ahead.
- Backend independently validates scheduledAt and accepts only 30 minutes to 30 days in advance.
- Ride booking callable stores bookingType and scheduledAt, sets initial status to scheduled, and writes a ride audit event.
- Ride Now retains the existing searching status.
- Both booking types require a valid, unexpired, customer-owned fare quote.

## Important limitations
- This creates a scheduled booking record only. It does not yet dispatch or reserve a driver, send reminders, or guarantee driver availability.
- Scheduled fare is based on the fare quote calculated at booking time; no future-date/time surcharge or fare revalidation is implemented.
- Railway station pickup/drop is not a dedicated searchable place type yet. Current location picker is map-based; Places search, station suggestions and saved station metadata remain future work.
- Customer cancellation/reschedule, driver accept/decline workflow, scheduled rides admin calendar, notifications and support-agent manual booking are not implemented.
- No build, automated test, Firebase emulator test, deployment or device test has been run.

## Commits
- Backend validation and scheduled ride persistence: `b706daf151ecda9a02b660a208b7d1f8ad4ecad2`
- Customer booking service: `4b4012b3a1554c8aefaa9efcdc75b0dd50dbc05f`
- Customer UI: `0d8bbe09cf7f2263348ff1ef2f12d135f468d73b`
