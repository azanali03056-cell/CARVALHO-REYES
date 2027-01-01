# Security Specification — Carvalho & Reyes Studio

## 1. Data Invariants

1. **Private User Profiles (`/users/{userId}`)**: A profile contains PII (`email`). Only the owning authenticated user (`request.auth.uid == userId`) or a verified studio admin may read or update it. No shadow keys or privilege fields (`role`, `isAdmin`) are permitted. `uid` and `createdAt` are immutable after creation.
2. **Saved Items (`/users/{userId}/saved/{slug}`)**: Only the owning user may list, read, create, or delete their bookmarked case studies and journal entries. `ownerId` must equal `userId` and `request.auth.uid`, and `slug` must match the document ID.
3. **Private Notes (`/users/{userId}/notes/{noteId}`)**: Only the owning user may list, read, create, update, or delete their private notes. `ownerId`, `projectSlug`, `projectTitle`, and `createdAt` are immutable; updates may only modify `text` and `updatedAt`.
4. **Project Inquiries (`/inquiries/{inquiryId}`)**: Contains client PII (`email`, `name`, `brief`, `referenceUrl`). Create is allowed for authenticated users (with `ownerId == request.auth.uid`) or guests (with `ownerId == 'guest'`), always forced to `status == 'received'`, `studioReply == ''`, and server timestamps (`request.time`). Read, list, and delete are strictly restricted to the owning authenticated user (`resource.data.ownerId == request.auth.uid`) or a verified admin. Clients can update their own active brief's `brief`, `budget`, `start`, `attachedSlugs`, `referenceUrl`, and `updatedAt` only when `status != 'archived'`, without mutating `status` or `studioReply`. Only admins may update `status`, `assignedCity`, and `studioReply`.
5. **Discussions (`/discussions/{slug}/comments/{commentId}`)**: Publicly readable (`get`, `list`) so visitors can read studio discussion. Creating a comment requires authentication with `authorId == request.auth.uid`, `slug == path slug`, and `createdAt == request.time`. Only the author or verified admin may delete a comment. Comments are immutable on update.
6. **Newsletter (`/newsletter/{subId}`)**: Contains subscriber `email` (PII). Create allowed for authenticated users (`subId == request.auth.uid && ownerId == request.auth.uid`) or guests (`ownerId == 'guest'`). Read, list, and delete strictly restricted to owning user or verified admin.
7. **Studio CMS Case Studies (`/case_studies/{slug}`) & Journal Dispatches (`/journal_posts/{slug}`)**: Publicly readable (`get`, `list`) so all visitors see published studio cases and journal entries. Create, update, and delete are strictly restricted to verified admins (`isAdmin()`), enforcing full schema validation (`hasAll`, `hasOnly`), slug immutability, and server timestamps.
8. **Admins (`/admins/{adminId}`)**: Client writes are completely forbidden. Read allowed only by the matching UID (`isSignedIn() && request.auth.uid == adminId`). Studio admin identity also accepts verified email `azanali03056@gmail.com` ONLY when `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Profile Create**: `{ uid: "other-user", displayName: "Mallory", email: "m@example.com", company: "", role: "", preferredCity: "New York", createdAt: serverTime, updatedAt: serverTime }` sent by `alice` to `/users/alice` → **DENY**.
2. **Shadow Privilege Field on Profile**: `{ ...validProfile, isAdmin: true }` → **DENY** (`hasOnly` rejection).
3. **PII Read Leak on Foreign Profile**: `bob` requests `GET /users/alice` → **DENY**.
4. **Unverified Admin Email Spoof**: User with `{ email: "azanali03056@gmail.com", email_verified: false }` requests `LIST /inquiries` → **DENY**.
5. **Guest Inquiry Status Escalation**: Unauthenticated user creates `/inquiries/inq1` with `status: "scheduled"` or non-empty `studioReply` → **DENY**.
6. **Client Escalation on Own Brief**: Signed-in owner updates `/inquiries/inq1` modifying `status` or `studioReply` → **DENY** (`affectedKeys().hasOnly(...)` & field equality rejection).
7. **Blanket Inquiry Scraping**: Non-admin signed-in user runs unbounded `LIST /inquiries` → **DENY**.
8. **Owner Mutation on Note Update**: `alice` updates `/users/alice/notes/n1` changing `ownerId` to `"bob"` → **DENY**.
9. **Fake Timestamp Injection**: `alice` creates `/discussions/fennimore-hotel/comments/c1` with `createdAt: Timestamp(2020)` instead of `request.time` → **DENY**.
10. **Oversized Payload / Denial of Wallet**: `alice` creates a note with a 5,000-char `text` field (> 2000 limit) → **DENY**.
11. **Non-Admin CMS Publish**: Authenticated non-admin creates `/case_studies/fake-case` → **DENY**.
12. **Client Write to `/admins`**: Authenticated non-admin writes `{ active: true }` to `/admins/mallory` → **DENY**.

## 3. Red Team Audit Checklist

- Default-deny catch-all at top of `match /databases/{database}/documents`.
- Every `is string` check paired with `.size()` boundary.
- Every `create` uses `hasAll()` AND `hasOnly()` matching `firebase-blueprint.json`.
- Every `update` wraps with `isValid[Entity](incoming())`, uses `diff().affectedKeys().hasOnly()`, protects immutable fields (`ownerId`, `uid`, `slug`, `createdAt`), and checks `updatedAt == request.time`.
- `request.auth.token.email` checks ALWAYS verify `request.auth.token.email_verified == true`.
- Array `services`, `attachedSlugs`, `disciplines` bounded by `.size()` and element type checks.
- Zero `allow list: if isSignedIn();` blanket list rules on PII collections.
