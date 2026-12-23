# Admin driver document review

## Flow

1. An administrator signs into the web panel using Firebase Authentication.
2. The pending queue is loaded through the admin-claim-protected `listPendingDriverApplications` callable.
3. Selecting a pending application calls `getDriverDocumentReviewLinks`.
4. The callable checks the caller's `admin: true` custom claim, confirms the application is still pending, validates the four stored object paths and rechecks each object's existence, declared content type and size.
5. It returns V4 signed read URLs that expire after five minutes. URLs are held in browser memory only and are not written to Firestore.
6. The admin can inspect image previews or open PDF previews in the browser. Approve/Reject still uses the protected `setDriverApproval` callable and writes an audit record.

## Privacy and security notes

- The Storage bucket remains private; this workflow does not make objects public or add download tokens.
- Signed URLs are bearer links: anyone who obtains one can access that object until expiry. Do not copy them into chat, logs, tickets or analytics.
- Use only on a trusted admin device/network. Sign out when finished.
- Links are short-lived (five minutes), but browsers may retain rendered content in memory/history. Avoid shared devices.
- The callable returns links only for pending applications and exact paths inside that driver's UID folder.
- The preview workflow does not authenticate the identity document, verify the person, inspect file signatures, or perform malware scanning. Admin must compare original details and use the official verification process.
- The web UI currently enables decision controls after secure links are issued, not after proving that a human inspected every page. Admin review remains a human responsibility.

## Required setup and validation

- Admin custom claim `admin: true` must be provisioned through a controlled owner process.
- Firebase Functions must have permission to sign V4 URLs for the configured bucket. Verify service-account signing permissions in the target environment.
- Test with synthetic documents in the Firebase Emulator/local test environment before production rollout.
- Verify expired URLs stop working, non-admin callers are denied, non-pending applications are denied, malformed/foreign UID paths are denied, and missing/oversized/unsupported objects fail.
- The signed URL API may require Google service-account signing configuration not available in every local emulator setup. If local signing is unavailable, test the authorization and metadata logic separately and verify URL generation in a controlled staging project.

## Deployment status

This code and documentation are committed to `phase-1-admin-ui`. It has not been built, emulator-tested, security-reviewed, or deployed. The production Storage bucket and Functions remain unchanged. Do not use real identity documents until the security review and deployment checklist are complete.
