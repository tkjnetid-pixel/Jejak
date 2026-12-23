# Security Specification — Bima Bros Firestore Rules

## 1. Data Invariants
1. **No PII on Public Leaderboard**: `/leaderboard/{userId}` stores only `uid`, `displayName`, scores, coins, stars, level counters, `seasonTheme`, and server timestamps. Emails, phone numbers, and tokens are strictly forbidden.
2. **Owner-Only Mutations**: Only an authenticated, email-verified user (`request.auth.uid == userId`) can create, update, or delete their own `/leaderboard/{userId}` or `/users/{userId}/private/progress` documents.
3. **Immutable Identity & Timestamps**: `uid` and `createdAt` can never change after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Monotonic Leaderboard Progression**: Score (`totalScore`), coins (`totalCoins`), stars (`totalStars`), `levelsCleared`, and `highestLevel` on `/leaderboard/{userId}` cannot decrease on update, preventing corrupted/downgraded overwrites.
5. **Bounded Queries & Strict Sizes**: `allow list` on `/leaderboard` enforces `request.query.limit <= 50`. Every string, integer, map, and document ID is strictly type- and size-bounded.
6. **Zero Shadow Fields**: Both `create` (`hasAll` + `hasOnly`) and `update` (`affectedKeys().hasOnly`) reject any unexpected field.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Leaderboard Write**: Create `/leaderboard/user1` with `request.auth == null` → `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/leaderboard/user1` with `email_verified: false` → `PERMISSION_DENIED`.
3. **Identity Spoofing**: Authenticated as `alice`, attempt to create `/leaderboard/bob` with `uid: "bob"` → `PERMISSION_DENIED`.
4. **Shadow/Ghost Field Injection**: Valid payload plus `isAdmin: true` → `PERMISSION_DENIED`.
5. **PII Leak Attempt**: Signed-in `bob` attempts `get` on `/users/alice/private/progress` → `PERMISSION_DENIED`.
6. **Unbounded List Scraping**: `list` query on `/leaderboard` without `limit <= 50` (e.g. `limit: 500`) → `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/leaderboard/<150-char string with spaces/symbols>` → `PERMISSION_DENIED`.
8. **Score Overflow / Negative Value**: Update `totalScore: -500` or `totalScore: 999999999999` → `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create with `createdAt: 2020-01-01T00:00:00Z` instead of `request.time` → `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Update `createdAt` or `uid` on existing `/leaderboard/alice` → `PERMISSION_DENIED`.
11. **Invalid Enum Value**: Set `seasonTheme: "galaxy"` → `PERMISSION_DENIED`.
12. **Unbounded Map Injection**: Write 60 keys into `levelRecords` on `/users/alice/private/progress` → `PERMISSION_DENIED`.

## 3. Master Relationship Map
- Master Source of Truth for public rankings: `/leaderboard/{userId}` (keyed by Firebase Auth UID).
- Master Source of Truth for personal saves: `/users/{userId}/private/progress` (strictly scoped to owner UID).
- No subcollection lists require cross-document `get()` calls in `allow list`.
