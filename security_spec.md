# Security Specification — Hệ thống Quản lý Đoàn viên xã Trung Kênh

## 1. Data Invariants
1. Default-deny catch-all at root (`match /{document=**} { allow read, write: if false; }`).
2. All authenticated writes require `request.auth != null` with a Firebase Auth issued account (`<username>@qldv-trungkenh.local`) or verified backup admin (`thiep.atb@gmail.com`).
3. Bootstrap admin is `admin@qldv-trungkenh.local` (issued Admin account) and verified backup `thiep.atb@gmail.com`. Additional admins require an `/admins/{uid}` document created by an existing admin.
4. Non-admin officers require an active `/accessGrants/{emailKey}` entry created by an admin, mapping their issued account email (`<username>@qldv-trungkenh.local`) to a `userId`, `role` (`SCHOOL_OFFICER` or `VILLAGE_OFFICER`), `scope`, and optional `branchId`.
5. Officers can only read/write `members`, `fees`, `transfers`, and `evaluations` matching their assigned `branchId` (when set) or `branchScope` (when `branchId == ''`).
6. Branch creation/update/deletion, member deletion, user management, and access grant management are strictly Admin-only.
7. `/users/{userId}` PII is readable only by Admin or the linked officer themselves (`myGrant().userId == userId`). Shared stamps/signatures live in non-PII `/signingAssets/{assetId}`.
8. Every write validates strict keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), string/number types, boundary limits, ID regex `^[a-zA-Z0-9_\-]+$`, and server timestamp `request.time` for `updatedAt` (and `createdAt` on `/admins`).
9. Document sizes stay well under 1MB: base64 images are bounded to `<= 350000` characters and overlay arrays to `<= 10` items.

## 2. The "Dirty Dozen" Attack Payloads (All MUST yield PERMISSION_DENIED)
1. **Unauthenticated read of `/members`**: No auth token → rejected.
2. **Email spoofing**: `{ email: "thiep.atb@gmail.com", email_verified: false }` accessing `/admins` → rejected.
3. **Self-assigned Admin**: New user calling `setDoc('/admins/{ownUid}', ...)` → rejected.
4. **Shadow/ghost field on `/branches`**: Create branch with `{ ..., isVerified: true }` → rejected by `hasOnly`.
5. **ID poisoning**: Create `/members/{'a'.repeat(300)}` or `/members/bad$id` → rejected by `isValidId()`.
6. **Value poisoning on `/members`**: Update `fullName` to 500 chars or a boolean → rejected by `isValidMember()`.
7. **Cross-branch officer read**: Village officer assigned to `cd-thon-a` querying `/members` in `cd-thon-b` → rejected by `allow list`.
8. **Cross-branch officer write**: Officer assigned to `cd-thon-a` creating a fee for `branchId: 'cd-thon-b'` → rejected.
9. **Blanket `/users` read by officer**: Non-admin listing `/users` → rejected.
10. **Officer privilege escalation**: Officer updating their own `/accessGrants/{emailKey}` to `role: 'ADMIN'` → rejected.
11. **Client-forged timestamp**: Creating/updating `/branches/{id}` with `updatedAt: new Date('2099-01-01')` instead of `serverTimestamp()` → rejected.
12. **Oversized image / unbounded array DoS**: Uploading `photoUrl` > 350,000 chars or `reviewSlip.overlays` with > 10 items → rejected.
