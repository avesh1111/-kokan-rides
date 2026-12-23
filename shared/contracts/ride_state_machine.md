# Ride lifecycle contract

## States
`requested` → `searching` → `assigned` → `driver_arrived` → `in_progress` → `completed`

Permitted terminal alternatives: `cancelled_by_customer`, `cancelled_by_driver`, `expired`, `no_driver_available`.

## Authority
- Client apps may request an action; they do not directly set the resulting ride state.
- A trusted backend validates actor identity, role, current state, eligibility and transition preconditions.
- Driver assignment requires an approved driver who is online, available and eligible for the requested vehicle category.
- Ride start requires a valid customer-provided OTP checked by the backend.
- Completion requires a valid active ride and a server-calculated final fare.
- Payment status is independent from ride status and can only be confirmed by trusted payment verification or an audited cash-collection confirmation.

## Fare snapshot
At quote/booking time store category, rate-config version, distance/time assumptions, line items, currency, quoted total and timestamp. Once a driver accepts, the accepted fare snapshot is immutable. Later rate changes apply only to future bookings.

## Audit events
Record actor, action, ride ID, prior state, new state, server timestamp and safe metadata for each privileged transition. Never store OTP values, payment secrets or unnecessary personal data in audit payloads.
