# Kokan Rides — Admin Editable Configuration Catalogue

**Owner requirement:** The Admin Panel must be the control centre for Kokan Rides. Business settings and content should be editable without requiring a new Android/iOS app release wherever the feature is already supported by the shipped app and backend.

## 1. Editable areas

| Area | Admin controls |
|---|---|
| Brand identity | App display name, tagline, approved logo variants, favicon, splash artwork, contact/support details |
| Theme | Light/dark mode availability, approved colour tokens, typography scale and contrast preview |
| Vehicle catalogue | Add a future category, edit name/description/icon/image/seat count, enable/disable, sort order, supported service zones |
| Fare | Per category and zone: base fare, minimum fare, per-km, per-minute, waiting, toll/parking handling, night window/surcharge, tax configuration and dynamic-pricing cap |
| Driver earnings | Commission or zero-commission pass model, plan type, price, duration, eligibility, category/zone scope, effective dates, grace period and renewal rules |
| Cancellation | Customer/driver cancellation fee, valid reasons, time windows, waiver rules and policy text |
| Offers | Promo codes, first-ride offers, eligibility, budget, usage limits, schedule, pause/resume |
| Referral | Reward amount/type, qualifying events, limits, anti-abuse settings and expiry |
| Service operations | Service zones, operating hours, supported categories, temporary pause/maintenance notices |
| Content and policies | Customer/driver terms links and versions, fare/cancellation explanation, safety guidance, support FAQ and grievance contacts |
| Languages | English/Hindi/Marathi strings, translation review, publish and rollback |
| Notifications | Push templates, audience, schedule, localization and send history |
| Payments | Enabled payment methods, provider configuration status, refund/payout controls and reconciliation views |
| Admin governance | Admin users, role/permission matrix, approval requirements, session/security settings and audit history |

## 2. Vehicle category behaviour

The agreed launch catalogue remains exactly:
1. Bike
2. Auto
3. E-Rickshaw
4. Car (private 4–5 seat)
5. Taxi (black-and-yellow passenger van/tempo)

The catalogue data model and admin UI must support future category creation. Adding a category is not merely changing a label: the backend must validate that the category has an approved fare configuration, driver onboarding/document requirements, dispatch compatibility, maps/routing treatment, customer/driver translations and applicable regulatory permissions before it can be published. New categories begin as **Draft/Disabled** and are invisible to customers until all required checks pass. Existing ride records retain the category and fare snapshot they were created with.

## 3. Publishing workflow for every critical setting

1. Authorized admin edits a draft; role permissions are checked server-side.
2. Form validates ranges, required fields, category/zone compatibility and legal guardrails.
3. Admin previews customer and driver impact, including a fare breakdown where relevant.
4. Admin confirms publish, optionally with an effective date/time.
5. Backend writes a new immutable configuration version and audit event (actor, before/after values, reason, timestamp).
6. Apps fetch the latest published configuration; cache safely and show a clear error if required config is unavailable.
7. Admin can inspect version history and roll back by publishing a prior configuration as a new version.

Money-affecting settings must never silently rewrite an existing quote, accepted ride, completed ride, payment or driver ledger. Accepted rides use their saved fare and policy snapshots. New settings apply only from their effective time to eligible future activity.

## 4. Security and safeguards

- Never expose privileged configuration writes directly to unauthenticated clients.
- Enforce admin role and fine-grained permissions in Cloud Functions, not only by hiding buttons.
- Require stronger confirmation / optional second-person approval for fare, commission, subscription, payout, refund, payment-provider and legal-policy changes.
- Record immutable audit events; do not allow normal admins to edit or delete audit history.
- Validate all uploaded logos/images for type and size; store them in controlled Firebase Storage paths and publish only approved assets.
- Do not let editable theme colours remove contrast or make safety/financial warnings unreadable.
- Do not let an admin publish unsupported payment methods, unconfigured SOS contacts, unstaffed 24x7 support claims or unapproved vehicle classes.
- Keep secrets (Maps server key, payment webhook secrets, service credentials) in Secret Manager. Never display or store them as ordinary editable text in the admin UI.
- Terms and policy text must be versioned and require explicit review/approval. Keep original Kokan Rides wording; do not copy Ola/Uber legal text.
- Keep an emergency feature/zone/category kill switch, with reason and audit log.

## 5. What “editable” does and does not mean

**Editable without app rebuild:** values, prices, percentages, plan schedules, supported catalogue metadata, images, brand labels, theme tokens, translations, offer rules, notification copy, service zones and policy/content versions—provided the installed app already supports rendering and enforcing those settings.

**Still requires a software release:** a genuinely new capability or workflow not present in the installed apps/backend (for example a new dispatch algorithm, new payment integration, new safety feature, new vehicle-specific document-verification flow or new screen interaction). The Admin Panel must not pretend that changing a setting creates code that does not exist.

## 6. Implementation status (honest baseline)

This document defines the required product behaviour; it does not claim all controls are implemented today. Existing branch work includes a basic fare configuration backend and initial admin dashboard/driver approval workspace. The current customer fare quote implementation supports only base fare, per-kilometre, per-minute and minimum fare for the five hard-coded launch categories. Full category/zone configuration, new-category publishing, full branding editor, policy CMS, subscription/pass plans, config version history/rollback and fine-grained permissions remain to be implemented and tested.

Before launch, verify Maharashtra transport licensing/fare requirements and obtain legal review for each customer/driver policy.
