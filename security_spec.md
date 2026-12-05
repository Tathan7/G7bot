# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Verified Identity**: No unauthenticated or unverified (`email_verified != true`) user may read or write any workspace, task, member, invite, or contribution document.
2. **No Blanket Reads / List Scraping**: `/workspaces` has no `allow list`; `/workspaces/{workspaceId}/invites` has no `allow list`. Users discover joined workspaces only via their private `/users/{userId}/workspaces` subcollection (`uid == request.auth.uid`).
3. **Master Gate Membership**: Every read or mutation on `/workspaces/{workspaceId}` and its subcollections (`tasks`, `contributions`, `members`) requires the caller to have an active member document at `/workspaces/{workspaceId}/members/$(request.auth.uid)`.
4. **Atomic Creation & Invite Redemption**: Creating a workspace requires simultaneously creating the owner's `/members/$(request.auth.uid)` record (`existsAfter`). Joining as a member requires presenting an active `/invites/$(inviteCode)` token (`exists` + `active == true`).
5. **Immutable Identity & Timestamps**: `ownerId`, `createdBy`, `authorUid`, `createdAt`, and `id` cannot change after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Strict Schema & Bounds**: Every string has `.size()` caps, every array (`resolvedAlarmIds`, `points`) has `.size()` caps and element type checks, and every `create`/`update` enforces `keys().hasAll(...)`, `keys().hasOnly(...)`, and `affectedKeys().hasOnly(...)`.
7. **PII Isolation**: No email addresses or private user metadata are stored inside `/workspaces`, `/members`, `/tasks`, or `/contributions`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Workspace Read**: `get(/workspaces/ws_1)` with `request.auth == null`.
2. **Unverified Email Spoof**: `create(/workspaces/ws_1)` with `email_verified: false`.
3. **Blanket Workspace List Scraping**: `list(/workspaces)` by any signed-in user.
4. **Invite Code Enumeration**: `list(/workspaces/ws_1/invites)` by any signed-in user (even a member).
5. **Non-Member Task Injection**: `create(/workspaces/ws_1/tasks/t1)` by signed-in user who has no `/members/$(uid)` doc.
6. **Bogus Invite Join**: `create(/workspaces/ws_1/members/attacker)` with `inviteCode: "fake_code"` not present in `/invites`.
7. **Privilege Escalation on Join**: `create(/workspaces/ws_1/members/attacker)` with `role: "owner"` when not the workspace owner.
8. **Shadow Field Injection (Ghost Field)**: `create(/workspaces/ws_1/tasks/t1)` with extra key `isAdminApproved: true`.
9. **Immutable Field Tampering**: `update(/workspaces/ws_1)` changing `ownerId` from Ethan's UID to attacker's UID.
10. **Client Clock Spoofing**: `create(/workspaces/ws_1/contributions/c1)` with backdated `createdAt` instead of `request.time`.
11. **ID Poisoning / Resource Exhaustion**: `create(/workspaces/ws_1/tasks/<200-char-invalid-id>)` or `points` list with `> 100` items.
12. **Cross-User Workspace Index Read**: `list(/users/other_uid/workspaces)` by signed-in attacker.
