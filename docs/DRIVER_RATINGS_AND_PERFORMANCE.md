# Driver Ratings, Customer Reviews and Performance

## Implemented
- Customer can submit a 1–5 star rating after a ride is completed.
- Optional written feedback is limited to 500 characters.
- Backend checks authentication, ride ownership, completed status and assigned driver.
- One review per ride is enforced transactionally using the ride ID as the review document ID.
- Backend updates the approved driver's aggregate rating total, count and average.
- Driver detail callable returns aggregate average rating and review count.
- Admin Driver Management shows rating average, number of reviews and recent customer feedback (up to 50).
- Added a Firestore composite index for driver review history.

## Security and operational notes
- Customer review write is authenticated and scoped to the customer's own completed ride.
- Admin review history is protected by the existing server-side admin claim.
- Ratings are not yet shown inside the Driver App.
- No automated low-rating suspension or penalty is applied. Admin must review feedback and use the existing audited suspend/reactivate control if action is justified.
- No reply, dispute, moderation, abusive-language detection or review removal workflow exists yet.
- A driver rating is based on submitted reviews only; no reviews means "Not rated yet", not zero stars.
- Existing rides completed before this feature can still be reviewed if they have a valid assigned driver, unless already reviewed.

## Commits
- Review submit and aggregation: `fabc169740d5f7fd4b1e37759fd4ed2e90637637`
- Customer review service: `46b1f32b637b1cecff84f020488b81e214016da8`
- Customer review form: `bf8f147a198774f0fb2bc93f63489452fb6d2fea`
- Admin rating fields: `ee5b3dee14993ca0bb7fa4a46e47ac096b859201`
- Admin review history API: `e4c7fcd92c106c308578f4a283f26b62406b5190`
- Admin performance UI: `64867dd4f4dd67057b94ac74de23f79ae810754c`
- Admin feedback UI: `1c8f50f462c3f226741cd40e5bd9c6fdeb997438`
- Admin feedback styles: `f436a957ff9394bc4e6d47389a22deac31feeb3f`
- Firestore index: `221d61fe31d9a15fbb53b21f1c0540588862f306`

## Verification status
- GitHub source commits only. Flutter/TypeScript builds, static analysis, automated tests, Firebase index deployment and Cloud Functions deployment have not been run.
