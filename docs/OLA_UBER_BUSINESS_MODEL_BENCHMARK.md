# Kokan Rides — Ola/Uber business model benchmark

**Decision:** Kokan Rides will use Ola and Uber as public-market operating benchmarks. Kokan Rides retains its own brand, KR logo, visual identity, UI and original written policies. This document is a benchmark, not a copy of either company's proprietary code, contract or copyrighted wording.

## Product identity stays original
- Brand: Kokan Rides
- Tagline: Your Ride, Your Kokan
- KR logo and charcoal/emerald/white design remain.
- Customer, Driver and Admin interfaces remain Kokan Rides designs.
- Launch vehicle categories remain exactly Bike, Auto, E-Rickshaw, Car (private 4–5 seat), Taxi (passenger van/tempo).

## Public market references reviewed (24 December 2026)

### Ola
- PTI/Business Standard reported on 17 June 2025 that Ola announced a pan-India zero-percent ride-commission model for autos, bikes and cabs, allowing drivers to retain their full ride fare.
- Public report does not disclose one universal subscription/pass price for every city/category. Do not assume a fixed pass amount.

### Uber
- Uber's India Auto SaaS announcement (17 February 2025) described no trip-level commission for Auto, direct cash/UPI payment to driver, no Uber cancellation fee under that model, and driver/customer agreement on the final fare.
- Recent reporting (Fortune India, December 2026) describes Uber driver passes that can vary by city/category, including earning-based and postpaid options; Uber has not disclosed a universal pass price.
- Uber's published India Flat Fare addendum (last modified 9 February 2026) describes a best-effort estimated offer, not guaranteed driver acceptance; driver can accept/reject and matching is not guaranteed.

## Regulatory baseline to verify before launch
The Ministry of Road Transport and Highways published Motor Vehicle Aggregator Guidelines 2025 on 1 July 2025. The guidelines state that State Governments may adopt the revised guidelines within three months and may add provisions. Maharashtra-specific adoption, licence conditions, category approvals and applicable fare orders must be confirmed with the competent Maharashtra authority before launch.

Relevant 2025 central guideline clauses include:
- Clause 14.6: disclose driver fare and aggregator apportioned fare in the app and on the website.
- Clause 14.7: passenger live-location sharing through journey completion.
- Clause 14.12–14.13: 24x7 control room and call centre requirements.
- Clause 17.3: dynamic pricing range described as 50% below to 2x the applicable base fare.
- Clause 17.4: for driver-onboarded vehicles, driver receives at least 80% of applicable fare (including driver-fare costs); settlement daily, weekly or fortnightly as agreed.
- Clause 17.5: aggregator-owned vehicles have a separate minimum driver share rule.
- Clause 18: cancellation penalty/fee of 10% of fare, capped at ₹100, only for cancellation without a valid reason identified by aggregator and clearly published.
- Clause 17.7: where State fare is not determined, base fare notification to State Government is contemplated.
These are central guideline provisions, not a substitute for checking Maharashtra's current adopted rules, licence conditions, fare orders and vehicle-class permissions. Do not encode these as live legal rules until verified for Maharashtra and each vehicle category.

## Kokan Rides policy architecture to implement

### Driver earning models (admin-configurable, not hardcoded)
1. **Zero-commission subscription/pass:** driver keeps ride fare; pays a clearly disclosed platform pass fee (daily/weekly/monthly/earnings-based). Support prepaid and, if approved, postpaid.
2. **Commission plan:** a separately configurable percentage only if commercially selected and legally permitted for the relevant category/state.
3. Show driver gross fare, platform fee/commission, taxes/withholdings where applicable, adjustments, net payable and settlement status for each trip.
4. No hidden deductions. Any fee/pass change must be disclosed before the next plan period/ride and recorded in an audit log.
5. Admin must be able to enable/disable a model per city/zone/category, with effective dates and a version history.

### Customer fare engine
- Per category and service zone: base fare, minimum fare, distance rate, time rate, waiting charge, toll/parking treatment, cancellation charge, night fee and applicable taxes.
- Upfront estimate with a transparent fare breakdown; final charge reconciled to actual route and approved adjustments.
- Dynamic pricing must have an admin-controlled cap and clear customer disclosure; enforce the legally applicable state/category limits.
- Freeze quote/fare version on acceptance; future rate changes must not alter an accepted booking.
- Do not copy Ola/Uber live prices: prices vary by city, category, time, route, supply/demand and applicable state fare orders. Kokan Rides must set its own Konkan rates using approved local fare orders and a documented cost/market study.

### Booking and dispatch
- Best-effort nearby driver matching; only approved, active, online drivers in the correct category.
- Timed offer, accept/decline, atomic single-driver assignment, retry and no-driver outcome.
- Customer sees that matching is not guaranteed until a driver accepts.
- Start trip with server-verified OTP; completion and final fare server-authoritative.

### Cancellation, safety and support
- Publish valid cancellation reasons and the fee/penalty before the customer or driver confirms.
- Never penalize a documented safety, emergency, breakdown or other policy-valid reason.
- Record reason, evidence, actor, timestamps and appeal path.
- SOS, live location, masked contact, incident escalation, lost property, complaints, refunds and account suspension need real operational workflows—not just UI controls.
- Publish grievance officer details, 24x7 support/control-room plan and emergency escalation only when staffing and procedures exist.

### Terms and legal documents (write original Kokan Rides documents)
Create separate, internally consistent documents:
- Customer Terms of Use
- Driver Partner Agreement / SaaS or Commission Schedule
- Privacy Notice and data retention/deletion policy
- Fare, cancellation, refund and payment policy
- Safety, SOS and incident response policy
- Driver onboarding, document verification and deactivation/appeal policy
- Grievance redressal and escalation policy
- Insurance, accident and liability disclosures
Do not copy Ola/Uber clauses verbatim or use their logos, screenshots, trade dress, source code or confidential material. Use public facts as a benchmark and have India transport counsel review the final documents.

## Implementation status
This file records the requested business direction and the public benchmark. It does not change live rates, driver deductions, pass fees or legal terms. The current fare backend still has a basic configurable base/per-km/per-minute/minimum fare and a commission field. It needs the full fare breakdown, pass/subscription ledger, category/zone controls, settlement records and legal-policy configuration before this model is production-ready.
