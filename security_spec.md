# CampusQueue Security Specification (Phase 0)

## Data Invariants
1. **Default Student Role**: Any newly registered user in `/users/{uid}` must have `role == 'student'` unless they are verified admins. Non-admins can never modify their `role`.
2. **Protected Admin Allowlist**: Only verified admins (bootstrapped owner email `suriyakriz30janani@gmail.com` or verified email listed in `/admins/{emailDocId}`) can read the full `/admins` list or create/update/delete admin records.
3. **Public Queue Isolation (Zero PII)**: `/services`, `/counters`, and `/queueStats` contain zero personally identifiable information (no names, emails, or UIDs). Only admins can mutate `/services` and `/counters`.
4. **Atomic Token Generation**: Creating `/tokens/{tokenId}` requires `studentUid == request.auth.uid`, `email_verified == true`, `status == 'waiting'`, `createdAt == request.time`, valid deterministic `tokenId`, existing service, matching `queueStats` update via `getAfter()`, and matching `activeLocks/{uid}_{serviceId}` creation via `getAfter()`.
5. **One Active Token Per Service Per Student**: Enforced by `/activeLocks/{uid}_{serviceId}` doc inside Firestore transactions and rules.
6. **Student Token Scoping**: Students can `get` and `list` only tokens where `resource.data.studentUid == request.auth.uid`. Students can only cancel their own `waiting` token (atomically deleting their active lock and updating `queueStats`). Terminal statuses (`completed`, `skipped`, `cancelled`) cannot be modified by students.
7. **Admin Queue Operations**: Only admins can call next (`waiting -> serving`), complete (`serving -> completed`), skip (`serving/waiting -> skipped`), or cancel any token.
8. **Temporal Integrity**: All `createdAt`, `updatedAt`, `calledAt`, `completedAt`, and `addedAt` fields written during mutations must match `request.time`.

## The "Dirty Dozen" Attack Payloads
1. **Self-Assigned Admin on Signup**: Student writes `/users/{uid}` with `{ role: "admin" }` -> DENIED.
2. **Role Escalation Update**: Student updates `/users/{uid}` changing `role` from `"student"` to `"admin"` -> DENIED.
3. **Student Edits Admins Collection**: Student writes `/admins/me_example_com` -> DENIED.
4. **Unverified Admin Email Spoof**: User with `email: "suriyakriz30janani@gmail.com"` and `email_verified: false` attempts admin write -> DENIED.
5. **Cross-Student Token Read**: Student A requests `get /tokens/svc_2026-12-22_001` owned by Student B -> DENIED.
6. **Unscoped Token List Scraping**: Student A calls `list /tokens` without `where('studentUid', '==', uid)` -> DENIED.
7. **Shadow Field Injection on Token Create**: Student adds `isPriority: true` to `/tokens/{tokenId}` -> DENIED.
8. **Timestamp Forgery**: Student creates token with client-forged past `createdAt` -> DENIED.
9. **State Shortcutting on Token Create**: Student creates token directly with `status: "serving"` -> DENIED.
10. **Student Modifies Service / Counter**: Student updates `/services/library` `avgServiceMinutes` or opens `/counters/lib-1` -> DENIED.
11. **Standalone QueueStats Tampering**: Student increments/decrements `/queueStats/library` `waitingCount` without matching atomic token creation or cancellation -> DENIED.
12. **Terminal State Mutation**: Student attempts to re-open a `cancelled` or `completed` token back to `waiting` -> DENIED.
