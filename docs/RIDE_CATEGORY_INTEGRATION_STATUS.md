# Revised ride-category integration — implementation notes

## Commits on `phase-1-admin-ui`
- Driver registration UI: `d3bc944abf2a2a08e5f4790123a66ae423c4a6c6`
- Backend category validation: `a8b481c69cf43221753e1c66983826ffe03fed35`
- Customer ride selector: `ac7f6743368726e43359479dc49eb70743b71c73`

## Changes made
- Customer home selector now presents only Bike, Auto and Eco.
- Customer fare quote request sends `bike`, `auto` or `eco` and reads matching published fare config keys.
- Driver registration now offers Bike, Auto and Eco; selecting Eco reveals a subtype selector for Electric Rickshaw, Electric Auto, Electric Passenger Car and Other Electric Passenger Vehicle.
- Driver registration sends `vehicleSubtype` for Eco applications.
- Cloud Function driver application validation accepts only Bike/Auto/Eco and validates Eco subtype against the explicit allowlist; the subtype is stored with the application.

## Important limitations / next integration work
- Eco subtypes are currently a code allowlist, not yet loaded dynamically from Admin Panel. The catalogue JSON is a contract only; it is not a live database-backed catalogue.
- Current fare calculation uses the top-level `eco` category. Separate subtype-specific fares, seat capacities, vehicle document profiles and service-zone eligibility still need implementation.
- Existing legacy applications and fare configuration documents using `e_rickshaw`, `car` or `taxi` need a reviewed migration. Do not delete or rewrite historical records.
- Scheduled rides, railway-station bookings, hourly/full-day rental, live tracking, call masking, UPI verification and offline call-centre booking remain separate workstreams.
- These commits were written to the feature branch only. No deployment, Flutter build, TypeScript build, emulator test or device test is claimed.

## Safety
Do not publish any Eco subtype until its vehicle class, documents, insurance, service area, fare rules and Maharashtra legal eligibility have been reviewed and approved.
