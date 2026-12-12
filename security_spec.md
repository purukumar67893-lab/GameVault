# GameVault Firestore Security Specification

## 1. Data Invariants
1. Public catalog collections (`/games`, `/categories`) are readable by all visitors (`get`, `list`) but writable (`create`, `update`, `delete`) strictly by verified administrators (`isAdmin()`).
2. `isAdmin()` requires `request.auth != null`, `request.auth.token.email_verified == true`, and either the bootstrapped super-admin email (`purusinha6567890@gmail.com`) or an existing record in `/admins/{request.auth.uid}`.
3. All document IDs (`gameId`, `categoryId`, `uid`, `subscriberId`, `messageId`, `docId`) must pass `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, `<= 128` chars) on single-document operations (`get`, `create`, `update`, `delete`).
4. PII collections (`/subscribers`, `/contactMessages`) strictly forbid public `get` and `list` reads; only verified admins may read, update, or delete PII records.
5. Public `create` on `/subscribers` and `/contactMessages` must enforce strict key allowlists (`hasAll` + `hasOnly`), type/length bounds, regex email validation, initial `status == 'new'` on contact messages, and server timestamp integrity (`createdAt == request.time`).
6. Game documents enforce strict schema types, bounded arrays (`tags.size() <= 8`, `screenshots.size() <= 8`, `platforms.size() <= 6`, `authorizedMirrors.size() <= 6`), valid HTTPS/local asset URLs, immutable `createdBy` and `createdAt` on update, and `updatedAt == request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Game Injection**: Non-admin POST to `/games/hacked-game` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: "purusinha6567890@gmail.com"` and `email_verified: false` attempting `create` on `/games/test` -> `PERMISSION_DENIED`.
3. **Self-Assigned Admin Escalation**: Regular signed-in user attempting `create` on `/admins/{uid}` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Game**: Admin attempting `create` on `/games/test` with extra ghost key `{ isOfficialPartner: true }` -> `PERMISSION_DENIED`.
5. **1MB String Resource Poisoning**: Admin attempting `create` on `/games/test` with `title` length `> 140` or `description` length `> 5000` -> `PERMISSION_DENIED`.
6. **Oversized Document ID Poisoning**: Creating `/subscribers/<200-char-invalid-id>` -> `PERMISSION_DENIED`.
7. **PII Subscriber Scraping**: Anonymous or non-admin user calling `list` or `get` on `/subscribers` -> `PERMISSION_DENIED`.
8. **Contact Message PII Leak**: Non-admin user calling `get` or `list` on `/contactMessages` -> `PERMISSION_DENIED`.
9. **Contact Message Status Shortcutting**: Public user creating `/contactMessages/msg1` with `status: "reviewed"` -> `PERMISSION_DENIED`.
10. **Timestamp Spoofing**: Public user creating `/subscribers/sub1` with backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
11. **Immutable Field Mutation**: Admin updating `/games/game1` and altering `createdAt` or `createdBy` -> `PERMISSION_DENIED`.
12. **XSS / `javascript:` URL Injection**: Admin attempting to set `officialDownloadUrl: "javascript:alert(1)"` -> `PERMISSION_DENIED`.
