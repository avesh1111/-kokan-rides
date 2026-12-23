# Kokan Rides — Revised Customer App and Admin Requirements

**Revision:** Owner-provided requirements, 24 December 2026  
**Status:** Product scope update. This document records the requested experience; it does not claim these features are already implemented or production-tested.

## 1. Customer app

### 1.1 Login and language
- Login using Indian mobile number (+91) and OTP.
- Language selector with English, Hindi and Marathi.
- Let the customer change language later in settings; remember the selection.

### 1.2 Pickup and drop
- Set pickup and destination by map pin and place search.
- Show selected locations clearly before booking.
- Railway-station pickup/drop must be supported for scheduled bookings; station can be selected as either pickup or destination.
- Show fare estimate, applicable charges and availability before final confirmation.

### 1.3 Ride categories
The owner's latest requested customer-facing choices are:
1. Bike
2. Auto
3. Eco vehicle

“Eco vehicle” is a display/category label pending exact vehicle definition. Until confirmed, treat it as a configurable category and do not assume it means every type of electric vehicle. Existing backend code currently has a five-category allowlist; implementation must reconcile that older code with this revised three-choice customer scope before deployment. Do not expose Car or Taxi in the customer app unless the owner re-adds them.

### 1.4 Booking types
Customer should choose one of these booking modes:

**A. Ride Now**
- Immediate pickup/drop booking.
- Nearby eligible drivers receive timed requests.
- Booking is confirmed only after a driver accepts.

**B. Schedule Ride**
- Book for a future date and time.
- Include railway-station transfers (for example, home-to-station or station-to-home).
- Collect pickup, drop, scheduled pickup time, passenger/contact details and category.
- Show a clear “scheduled request” state; do not promise a driver until one is assigned/confirmed under the scheduling policy.
- Backend must prevent double assignment and handle driver availability, rescheduling and cancellation.

**C. Hourly / Full-Day Rental**
- Offer hourly and full-day rental choices for supported categories (initial request mentions Eco and Auto).
- Before confirmation show included hours/km, extra-hour charge, extra-km charge, waiting, overtime, permitted service area, break/parking/toll treatment, cancellation terms and total estimate.
- Admin must configure which categories can offer rentals. Do not show unsupported category/mode combinations.
- Rental trip start/end and final billing must be handled as a distinct booking type, not ordinary point-to-point fare logic.

### 1.5 Driver details and live tracking
After a driver is assigned, show:
- Driver's verified profile photo and name.
- Vehicle category and registration number.
- Driver live location and trip status on map.
- Call option using a privacy-conscious/approved contact method.
- Clear states for searching, assigned, arriving, in-trip, completed and cancelled.

Do not show fabricated live movement or claim a driver is assigned before server confirmation. Protect personal data and expose contact details only as needed for the ride.

### 1.6 Payment
- Cash.
- UPI.
- UPI must show “paid” only after provider/server verification. Cash collection may be recorded by the driver and reconciled.

### 1.7 Offline / low-connectivity assistance
The app should provide an **Offline Help / Call Customer Care** option when internet is unavailable:
- Display a configured customer-care phone number using the phone's native call action.
- Show a short instruction that the customer can call support to request a manual booking.
- Support agent manually checks driver availability, confirms the trip and records it through an authenticated admin/agent workflow.
- When connectivity returns, app may sync safe non-sensitive state and show the support booking reference if available.

**Important limitation:** A mobile app cannot independently create or dispatch an online ride booking through the platform when it has no internet connection. The offline option is a phone call to staffed customer care, not an offline automatic booking. Do not claim 24x7 support until real staffing, call routing, escalation and logs are operational. A telephone call may incur the user's carrier charges.

## 2. Admin Panel

### 2.1 Driver verification and access
- View new driver applications and uploaded documents securely.
- Review driver identity, licence, vehicle registration and vehicle details.
- Approve or reject with a reason.
- Suspend/block and reactivate drivers with reason and audit trail.
- Only approved and active drivers may go online or receive ride requests.
- Keep document access restricted and time-limited; document preview does not itself prove authenticity.

### 2.2 Fare management
Admin can independently configure Bike, Eco and Auto rates:
- Minimum fare.
- Per-kilometre rate.
- Waiting charge.
- Also provide booking-mode-specific pricing for Ride Now, Scheduled Ride and Hourly/Full-Day Rental.
- Rental controls should include package hours/km, extra hour, extra km and other approved charges.
- Preview fare examples before publishing.
- Use effective dates and version history. A new fare applies only to future eligible quotes/bookings; accepted bookings retain their fare snapshot.
- Fare changes must respect Maharashtra's applicable aggregator licensing and fare requirements.

### 2.3 Commission setting
- Configure commission independently by category and, where needed, booking mode/zone.
- Support a zero-commission/pass plan as a separate configurable earning model if commercially selected.
- Show driver gross fare, platform deduction, adjustments and net earnings transparently.
- No hidden deductions; record all changes and ledger entries.

### 2.4 Live dashboard and map
- Show currently online/available drivers by category.
- Show rides in progress and their live map locations.
- Show searching, scheduled, assigned, completed and cancelled ride counts.
- Filters for Bike, Eco and Auto, service area and time.
- Only show real-time positions from opted-in/authorized drivers; never use sample data as live data.

### 2.5 Promo codes / coupons
- Create, edit, pause and expire coupon codes.
- Configure discount type (fixed amount or percentage), maximum discount, minimum fare, eligible category/booking mode, new/existing customer eligibility, validity dates, total/per-user usage limits and budget cap.
- Preview customer-facing terms before publishing.
- Prevent stacking/abuse and record redemption/refund adjustments.

## 3. Admin-wide editability
The above should connect to the editable Admin Configuration Catalogue. Prices, category availability, supported booking modes, rental packages, commissions, promo codes, language text and customer-care contact should be configurable without app rebuild where the shipped app/backend already supports them. New software capabilities still require code changes and a release.

## 4. Required backend work before production
- Replace or formally reconcile the old five-category allowlist with the owner's revised Bike/Auto/Eco customer scope.
- Add separate booking type and state handling for immediate, scheduled and rental trips.
- Build scheduled-ride reservation/driver assignment workflow with concurrency protection, reminders and cancellation/reschedule rules.
- Build rental fare calculator and final trip reconciliation.
- Add verified call/contact handling and driver live-location updates.
- Add UPI payment provider integration and server-side webhook verification.
- Add support-agent/manual-booking workflow, customer-care number configuration, support ticket and call/booking audit records.
- Add admin controls for category-specific fare, waiting, rentals, commission and promo coupons.
- Complete admin live dashboard from real Firestore/backend data.
- Test security rules, functions, failure states, duplicate requests, offline recovery and device builds.

## 5. Open product definition to confirm before implementation
**Owner clarification received:** “Eco Vehicle” means **all electric vehicles (EVs)**, not only E-Rickshaws. Treat Eco as an umbrella customer-facing category for eligible electric vehicle types (for example, electric rickshaw, electric auto and other approved electric passenger vehicles). Each EV subtype must have its own admin-managed subtype, seating capacity, vehicle/photo/document requirements, fare configuration and service-zone eligibility. Only passenger-carrying EV classes that are legally permitted, insured and approved for the platform may be activated. Do not include electric two-wheelers under Eco by assumption; Bike remains a separate ride category unless the owner later changes that rule.
