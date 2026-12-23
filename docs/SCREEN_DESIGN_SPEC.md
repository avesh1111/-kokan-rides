# Kokan Rides — Screen Design Specification (Approval Draft)

**Brand:** Kokan Rides  
**Tagline:** Your Ride, Your Kokan  
**Design status:** Approval draft — implementation must wait for the owner's screen-design approval.  
**Reference:** The owner's supplied KR logo and UI screenshots. Preserve the logo identity and the established visual direction.

## 1. Shared design system

- **Palette:** Charcoal Black for navigation and dark surfaces; Emerald Green for primary actions, selected states and live status; White / soft neutral grey for light surfaces.
- **Modes:** Light mode is the default. Dark mode is user-selectable and must preserve contrast and semantic status colours.
- **Typography:** Clear, modern sans-serif; large readable fare and primary action labels; consistent Hindi and Marathi line-height and wrapping.
- **Brand placement:** KR logo on launch, login and app identity surfaces. Do not redraw or distort the supplied mark.
- **Language:** English, हिंदी and मराठी. First-launch selection plus a persistent language switch on every page.
- **Ride categories:** Exactly Bike, Auto, E-Rickshaw, Car (private 4–5 seat car), Taxi (black-and-yellow passenger van/tempo). Taxi must never use the ordinary private-car visual.
- **Navigation:** Customer uses a simple bottom navigation; Driver uses task-first bottom navigation; Admin uses desktop left sidebar with responsive drawer on smaller screens.
- **States:** Every data-driven screen needs loading, empty, error, offline and permission-denied states. Confirmations for destructive or money-affecting actions.

## 2. Customer Android app — screen inventory

### C01. Splash and language
KR logo centered on charcoal/white branded background, short tagline, then language selection (English / हिंदी / मराठी). Save selection for future launches; allow changing it later.

### C02. Phone login
Phone number field, country code +91, consent links to Terms and Privacy, Send OTP button. OTP entry has resend timer and clear error states. No password-only login.

### C03. Home / book a ride
Map is the main canvas. Pickup and destination fields are prominent at top; current-location recenter control on map. Five ride cards appear in a compact horizontal/vertical selector with distinct category artwork. Show estimated fare “from ₹…” only when an admin-published rate is available. Bottom primary action: “See rides”. No parcel, tour, pool or outstation entry points.

### C04. Set pickup and destination
Search places, map pin adjustment, current location, recent/saved places. Show selected addresses in separate pickup/drop rows and validate that both are serviceable before proceeding.

### C05. Ride selection and fare review
Five ride options with category name, vehicle visual, seats, ETA, distance and estimated total fare. Fare breakdown is expandable (base, distance/time components, applicable night charge, taxes if configured). Show cancellation terms before confirmation. Customer confirms one category and sees the final quoted amount before requesting.

### C06. Finding a driver
Map and clear “Finding your driver” status with cancel action and cancellation policy. Do not imply a driver is assigned until backend confirms acceptance.

### C07. Driver assigned / live tracking
Driver photo/name, rating, vehicle type, registration number, verified status, pickup ETA and live map. Contact controls only through configured safe channels. Show ride-start OTP only to customer and never expose it before driver arrival/ride start flow.

### C08. Ride in progress
Live route/map, driver and vehicle summary, trip status, safety/SOS entry point, share-trip control. SOS must be disabled or clearly marked unavailable until the real escalation workflow is configured and tested.

### C09. Ride completed / payment
Final fare and itemized bill. Cash or configured UPI option. Payment status must come from verified backend/provider state; never mark UPI paid based only on client tap.

### C10. Rating and feedback
1–5 stars, optional reason/comment, submit and skip where allowed. One rating per completed ride.

### C11. Ride history and ride detail
Upcoming/active and past rides, status, route, fare, payment status, driver summary and receipt. Reopen support/complaint flow for eligible rides.

### C12. Wallet and offers
Wallet ledger (not just a manually editable balance), promo code entry, offer eligibility and terms. No fake balance or unverified cashback claims.

### C13. Profile, language and settings
Name, phone, profile photo, saved places, language, theme, notification preferences, support, Terms, Privacy, logout and account deletion request.

## 3. Driver Android app — screen inventory

### D01. Splash, language and login
Matching KR identity, language selector and phone OTP login.

### D02. Driver onboarding
Step-by-step profile and document capture: name, photo, Aadhaar, driving licence, vehicle RC, vehicle photo, selected vehicle category, bank/UPI payout details and consent. Explain why each document is collected and how it is protected.

### D03. Application status
Pending review / approved / rejected with actionable missing-document reason. A pending or rejected driver cannot go online or receive ride requests.

### D04. Driver home
Large Online/Offline toggle with explicit server-confirmed status; today's earnings, completed rides and rating; map and task-first navigation. Show a clear offline reason if approval, location permission, connectivity or account status blocks online mode.

### D05. Incoming ride request
Timed request card with pickup/drop summary, distance, estimated fare and Accept / Decline. Countdown and request expiry must be server-authoritative. Do not reveal unnecessary customer personal data before acceptance.

### D06. Navigate to pickup
Map route, pickup details, customer contact through safe configured channel, arrival action and cancel/report issue flow.

### D07. Verify ride start
Enter customer-provided ride OTP. Server validates OTP and state before ride starts.

### D08. Active trip
Navigation, trip state, safety/support access and end-trip action. Driver cannot arbitrarily change the agreed fare.

### D09. Complete ride and collect payment
Show server-calculated final fare, cash/UPI instructions and payment status. Driver cash collection confirmation is recorded; UPI success is verified by provider.

### D10. Earnings and payout
Daily/weekly/monthly earnings, commission breakdown, ride ledger, payout account and payout request/status. Clear distinction between gross fare, platform commission and driver net earnings.

### D11. Driver profile and settings
Documents and verification state, vehicle, payout details, language, theme, support, policies and logout.

## 4. Admin web panel — screen inventory (25 modules)

Desktop layout: charcoal left sidebar, white content canvas, emerald primary actions, top bar with language/theme/account. Responsive tablet layout uses collapsible sidebar. All financial and operational actions show confirmation and audit history.

1. **Admin Login:** secure sign-in, MFA-ready flow, session expiry.
2. **Main Dashboard:** live summary cards for active rides, online approved drivers, pending approvals, customers, revenue and platform commission; date filters.
3. **All Konkan Live Driver Map:** map with online/offline/occupied states and category filters; only consented, active location data.
4. **Driver Management:** searchable driver table, profile, documents, status and history.
5. **Pending Driver Approvals:** document preview, approve/reject with reason, audit trail.
6. **Customer Management:** searchable customers, account status, ride history and support flags.
7. **All Ride Management:** ride table, live/complete/cancelled filters, ride detail and event timeline.
8. **Five Ride Category Reports:** separate Bike, Auto, E-Rickshaw, Car and Taxi metrics.
9. **Rate Setting:** per category base fare, per-km, per-minute and minimum fare; preview before publish.
10. **Commission Setting:** per-category commission percentage and effective date.
11. **Cancellation and Night Charges:** configurable customer/driver cancellation rules and night surcharge window/rate; show policy preview.
12. **Vehicle Add / Edit / Delete / Active-Off:** manage exactly the five launch categories and their display metadata.
13. **Logo and Branding Editor:** upload/preview approved logo variants; preserve original identity.
14. **App Name and Tagline Editor:** update remotely configurable labels with preview.
15. **Theme Colour Editor:** edit approved palette tokens and contrast preview.
16. **Vehicle Image Editor:** upload and preview correct category images; Taxi uses black-and-yellow passenger van/tempo.
17. **Mobile Preview:** preview customer/driver branding and selected language/theme.
18. **Offers and Promo Codes:** create, schedule, limit, pause and audit offers.
19. **First Ride Offer:** eligibility, amount/type, expiry and budget caps.
20. **Refer and Earn:** referral rules, anti-abuse limits and reward ledger.
21. **Push Notifications:** targeted templates, audience preview, consent-aware delivery and send logs.
22. **Payments and Payouts:** transaction status, reconciliation, refunds and payout processing.
23. **Earnings and Commission Reports:** date/category/driver breakdown with export and reconciliation totals.
24. **Language Management:** English, Hindi and Marathi strings, missing-translation review and publish.
25. **Admin Settings and Permissions:** role-based access, permission matrix, admin users, security settings and immutable audit log.

## 5. Shared interaction and safety rules

- A ride is not “booked” until the backend creates it successfully; it is not “assigned” until a driver accepts and the server confirms.
- Server owns fare calculation, commission, ride state transitions, driver eligibility and payment verification.
- Accepted booking fare is frozen; newly published rates affect future bookings only.
- Driver approval is enforced in backend rules/functions, not just hidden UI.
- Never display fabricated drivers, map movement, ratings, earnings, payment success or ride availability.
- Show service unavailable when no approved online driver is available in the requested area.
- Every admin rate, approval, payout, refund and permission change is audited.
- SOS is only represented as operational after contacts, escalation and tests are complete.

## 6. Approval checkpoints

Please review the screen inventory and visual direction before implementation. Approval should cover:
1. Shared palette, layout and navigation.
2. Customer screens C01–C13.
3. Driver screens D01–D11.
4. Admin modules 1–25.

After approval, implementation can proceed screen group by screen group. This document is a design specification, not a claim that any app or backend is already built.
