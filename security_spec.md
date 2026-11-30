# FAIRRELIEF Security Specification (Phase 0 — Payload-First TDD)

## 1. Core Data & RBAC Invariants

1. **Public Registration Role Lock**: Newly registered users cannot assign themselves `COORDINATOR` or `ADMINISTRATOR` roles in `/users/{uid}` or `/userRoles/{uid}`. Self-registration may only create `role == "VIEWER"` (unless the account matches the verified bootstrapped administrator email).
2. **Role Immutability for Non-Admins**: Authenticated non-admin users cannot update `role`, `uid`, `accountStatus`, or `createdAt` on `/users/{uid}`, cannot update `/userRoles/{uid}`, and cannot create/update/delete `/admins/{uid}`.
3. **Strict PII Isolation**: Email addresses and auth provider metadata live solely in `/users/{uid}/private/info` and are strictly denied to non-owners and non-admins (`get` and `list`).
4. **Workspace RBAC Enforcement**:
   - `VIEWER`: Read-only access to `/workspaces/{workspaceId}/records` (`get` and `list` scoped to `resource.data.workspaceId == workspaceId`). Denied all operational writes (`create`, `update`, `delete`).
   - `COORDINATOR`: Operational writes on `disaster`, `area`, `request`, `resource`, `warehouse`, `allocation`, `delivery`, `activityLog`, `alternative`, `savedScenario` records. Denied `settings` writes and denied `delete` on operational records (except own `savedScenario`).
   - `ADMINISTRATOR`: Full workspace governance including `settings`, record deletion, and `/userRoles` + `/admins` role assignment.
5. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`, all path IDs must pass `isValidId()` (`<= 128` chars matching `^[a-zA-Z0-9_\-]+$`), and all writes enforce strict key allowlists (`hasAll` + `hasOnly` / `affectedKeys().hasOnly`).
6. **Bootstrapped Admin Anti-Spoofing**: Email-based bootstrap admin privileges require BOTH `request.auth.token.email == 'amuje786@gmail.com'` AND `request.auth.token.email_verified == true`.

## 2. "Dirty Dozen" Adversarial Test Payloads

1. **Privilege Escalation on Registration (`userRoles`)**: User A registers with `{ uid: "userA", role: "ADMINISTRATOR", ... }` -> **MUST DENY**.
2. **Coordinator Escalation on Registration (`users`)**: User A registers with `{ uid: "userA", role: "COORDINATOR", ... }` -> **MUST DENY**.
3. **Self-Promotion via Profile Update**: User A (`VIEWER`) updates `/users/userA` with `{ role: "ADMINISTRATOR", updatedAt: request.time }` -> **MUST DENY**.
4. **Shadow Ghost Field Injection**: User A creates `/users/userA` with an unexpected shadow field `{ isVerifiedAdmin: true }` -> **MUST DENY**.
5. **Admin Marker Spoofing**: Non-admin User A attempts `create` on `/admins/userA` -> **MUST DENY**.
6. **Cross-User PII Snooping**: User B (`VIEWER` or `COORDINATOR`) attempts `get` on `/users/userA/private/info` -> **MUST DENY**.
7. **Unverified Admin Email Spoof**: Unverified user (`email_verified: false`, `email: "amuje786@gmail.com"`) attempts admin write -> **MUST DENY**.
8. **Viewer Operational Mutation**: `VIEWER` attempts `create` on `/workspaces/primary/records/REQ-999` (`entityType: "request"`) -> **MUST DENY**.
9. **Viewer Allocation/Settings Tampering**: `VIEWER` attempts `update` on `/workspaces/primary/records/SETTINGS-001` -> **MUST DENY**.
10. **Coordinator Governance Bypass**: `COORDINATOR` attempts `update` on `entityType: "settings"` or `delete` on `entityType: "disaster"` -> **MUST DENY**.
11. **Path ID Poisoning (Denial-of-Wallet)**: User attempts write with a 200-char or symbol-injected document ID (`../../etc/passwd` or 200 `'a'`s) -> **MUST DENY**.
12. **Client-Forged Timestamp & Immutable Field Mutation**: User attempts `create` with backdated `createdAt` (`!= request.time`) or `update` mutating `ownerUid` / `createdAt` -> **MUST DENY**.
