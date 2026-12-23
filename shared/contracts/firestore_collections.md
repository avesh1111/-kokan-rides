# Initial Firestore collection model

| Collection | Document ID | Purpose | Client access direction |
|---|---|---|---|
| users | Firebase UID | Customer/driver basic profile and role | Owner-scoped reads; sensitive writes via backend |
| driverApplications | Firebase UID | Onboarding and document review state | Owner submit/read; reviewer access via admin backend |
| vehicles | vehicle ID | Five category catalogue and display metadata | Published read-only; admin writes via backend |
| fareConfigs | version ID | Category rates and effective period | Published read-only; admin writes via backend |
| rides | ride ID | Booking, assignment and lifecycle | Participant-scoped reads; state writes via backend |
| driverLocations | driver UID | Current online/active-ride location | Restricted, time-limited authorized access |
| paymentLedger | payment ID | Payment attempts, verified results and reconciliation | Owner/authorized admin reads; backend writes |
| wallets | user UID | Ledger-derived wallet balance | Owner reads; backend-only mutations |
| promoCodes | promo ID | Offer rules and eligibility | Published read-only; admin writes via backend |
| promoRedemptions | redemption ID | Usage and abuse prevention | Backend-only writes |
| adminAuditLogs | event ID | Privileged action audit trail | Authorized admin reads; backend-only writes |
| appConfig | config ID | Branding, languages and remote UI config | Published read-only; admin writes via backend |

This is a logical starting schema. Indexes, retention, data minimization, access rules and migration strategy must be reviewed against the implemented queries before production deployment.
