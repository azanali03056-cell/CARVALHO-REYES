# Security Specification — Carvalho & Reyes Studio

## 1. Data Invariants

1. **Private User Profiles (`/users/{userId}`)**: A profile contains PII (`email`). Only the owning authenticated user (`request.auth.uid == userId`) or a verified studio admin may read or update it. No shadow keys or privilege fields (`role`, `isAdmin`) are permitted. `uid` and `createdAt` are immutable after creation.
2. **Saved Items (`/users/{userId}/saved/{slug}`)**: Only the owning user may list, read, create, or delete their bookmarked case studies and journal entries. `ownerId` must equal `userId` and `request.auth.uid`, and `slug` must match the document ID.
3. **Private Notes (`/users/{userId}/notes/{noteId}`)**: Only the owning user may list, read, create, update, or delete their private notes. `ownerId` and `createdAt` are immutable; updates may only modify `text` and `updatedAt`.
4. **Project Inquiries (`/inquiries/{inquiryId}`)**: Contains client PII (`email`, `name`, `brief`). Create is allowed for authenticated users (with `ownerId == request.auth.uid`) or guests (with `ownerId == 'guest'`), always forced to `status == 'received'` and server timestamps (`request.time`). Read, list, and delete are strictly restricted to the owning authenticated user (`resource.data.ownerId == request.auth.uid`) or a verified admin. Clients cannot modify `status` (only admins can transition `status`).
5. **Discussions (`/discussions/{slug}/comments/{commentId}`)**: Publicly readable (`get`, `list`) so visitors can read studio discussion. Creating a comment requires authentication with `authorId == request.auth.uid`, `slug == path slug`, and `createdAt == request.time`. Only the author or verified admin may delete a comment. Comments are immutable on update.
6. **Newsletter (`/newsletter/{subId}`)**: Contains subscriber `email` (PII). Create allowed for authenticated users (`subId == request.auth.uid && ownerId == request.auth.uid`) or guests (`ownerId == 'guest'`). Read, list, and delete strictly restricted to owning user or verified admin.
7. **Admins (`/admins/{adminId}`)**: Client writes are completely forbidden. Read allowed only by the matching UID (`isSignedIn() && request.auth.uid == adminId`). Studio admin identity also accepts verified email `azanali03056@gmail.com` ONLY when `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Profile Create**: `{ uid: "other-user", displayName: "Mallory", email: "m@example.com", company: "", role: "", preferredCity: "New York", createdAt: serverTime, updatedAt: serverTime }` sent by `alice` to `/users/alice` → **DENY**.
2. **Shadow Privilege Field on Profile**: `{ ...validProfile, isAdmin: true }` → **DENY** (`hasOnly` rejection).
3. **PII Read Leak on Foreign Profile**: `bob` requests `GET /users/alice` → **DENY**.
4. **Unverified Admin Email Spoof**: User with `{ email: "azanali03056@gmail.com", email_verified: false }` requests `LIST /inquiries` → **DENY**.
5. **Guest Inquiry Status Escalation**: Unauthenticated user creates `/inquiries/inq1` with `status: "scheduled"` → **DENY**.
6. **Blanket Inquiry Scraping**: Non-admin signed-in user runs unbounded `LIST /inquiries` → **DENY**.
7. **Owner Mutation on Note Update**: `alice` updates `/users/alice/notes/n1` changing `ownerId` to `"bob"` → **DENY**.
8. **Fake Timestamp Injection**: `alice` creates `/discussions/fennimore-hotel/comments/c1` with `createdAt: Timestamp(2020)` instead of `request.time` → **DENY**.
9. ** Oversized Payload / Denial of Wallet**: `alice` creates a note with a 5,000-char `text` field (> 2000 limit) → **DENY**.
10. **ID Poisoning**: `alice` creates `/users/alice/saved/` with ID `"bad id with spaces!@#" + "a".repeat(200)` → **DENY** (`isValidId` failure).
11. **Forged Comment Author**: `bob` creates `/discussions/orla-swim/comments/c9` with `authorId: "alice"` → **DENY**.
12. **Client Write to `/admins`**: Authenticated non-admin writes `{ active: true }` to `/admins/mallory` → **DENY**.

## 3. Red Team Audit Checklist

- Default-deny catch-all at top of `match /databases/{database}/documents`.
- Every `is string` check paired with `.size()` boundary.
- Every `create` uses `hasAll()` AND `hasOnly()` matching `firebase-blueprint.json`.
- Every `update` wraps with `isValid[Entity](incoming())`, uses `diff().affectedKeys().hasOnly()`, protects immutable fields (`ownerId`, `uid`, `createdAt`), and checks `updatedAt == request.time`.
- `request.auth.token.email` checks ALWAYS verify `request.auth.token.email_verified == true`.
- Array `services` bounded by `.size() >= 1 && .size() <= 8` and element type check `services[0] is string`.
- Zero `allow list: if isSignedIn();` blanket list rules on PII collections.
