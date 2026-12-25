# ResQnexus Firestore Security Specification

## Core Invariants
1. **Default-Deny Baseline**: Global `match /{document=**} { allow read, write: if false; }` at top level. Every permission is explicit.
2. **Verified Identity**: All authenticated mutations require `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Privilege**: Users creating `/users/{userId}` can ONLY set `role == 'survivor'`. Elevated `responder` status requires an admin-issued `/verifiedResponders/{uid}` document with `active == true`. Admin status requires either `/admins/{uid}` existence or the verified runtime owner email (`priyakanuru007@gmail.com` with `email_verified == true`).
4. **PII Split Collection Isolation**: Email, phone, blood group, medical notes, and emergency contact live strictly in `/users/{userId}/private/info` — readable and writable ONLY by the owning `userId` (or verified admin).
5. **Explicit Key & Type Validation**: Every `create` validates `keys().hasAll(...)` AND `keys().hasOnly(...)` with strict string/number/enum/timestamp bounds. Every `update` validates `isValid[Entity]()`, `affectedKeys().hasOnly(...)`, immutable identity fields (`ownerUid`, `uid`, `createdAt`), and `request.time` temporal integrity.
6. **Terminal State Locking**: A distress beacon marked `rescued` cannot transition back to `active`, `dispatched`, or `en_route`. A `responderApplication` marked `approved` or `rejected` cannot be reopened by the applicant.
7. **Zero Client Query Trust**: Every `allow list` enforces `resource.data` predicates (`resource.data.ownerUid == request.auth.uid`, `resource.data.applicantUid == request.auth.uid`, or verified responder/admin check).
8. **No Over-Sized Payloads**: All IDs match `isValidId()` (`^[a-zA-Z0-9_-]{1,128}$`) and all strings/numbers enforce explicit max length/bounds.

## Dirty Dozen Adversarial Test Cases
1. Unauthenticated read of `/users/alice/private/info` → **DENY**.
2. Authenticated non-owner (`bob`) reading `/users/alice/private/info` → **DENY**.
3. Self-escalating role: `alice` creating `/users/alice` with `role: 'admin'` or `role: 'responder'` → **DENY**.
4. Ghost field shadow update: `alice` updating `/users/alice` with extra field `isVerified: true` → **DENY**.
5. Email spoof attack: unverified user (`email_verified: false`) with email `priyakanuru007@gmail.com` accessing `/verifiedResponders` → **DENY**.
6. Client self-granting `/verifiedResponders/bob` without admin role → **DENY**.
7. Applicant approving own `/responderApplications/app1` (`status: 'approved'`) → **DENY**.
8. Non-owner reading/listing another user's `/beacons` without being a verified responder or admin → **DENY**.
9. Rolling back a `rescued` beacon to `active` → **DENY**.
10. Value poisoning: updating `beacons/b1.peopleCount` to `99999` or string `"10"` → **DENY**.
11. Timestamp spoofing: creating a beacon with client-backdated `createdAt != request.time` → **DENY**.
12. Unverified survivor writing to `/dispatchGateways/{logId}` → **DENY**.
