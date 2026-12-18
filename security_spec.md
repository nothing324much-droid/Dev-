# Eleven Voice AI — Firestore Security Specification

## 1. Data Invariants
- Every `/projects/{projectId}` document belongs to an authenticated, email-verified owner (`ownerId == request.auth.uid`), with `ownerId` and `createdAt` immutable after creation.
- Every `/voicePresets/{presetId}` document belongs to an authenticated, email-verified owner (`ownerId == request.auth.uid`), with `ownerId` and `createdAt` immutable after creation.
- All document IDs match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
- All string fields have explicit bounded `.size()` limits matching `firebase-blueprint.json`.
- `createdAt` and `updatedAt` are strictly enforced against `request.time`.

## 2. Adversarial Payloads (Dirty Dozen)
1. Unauthenticated read or write on `/projects/{id}` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified == false`) attempt to create a project -> `PERMISSION_DENIED`.
3. Identity spoofing (`ownerId` set to another user's UID on create) -> `PERMISSION_DENIED`.
4. Shadow field injection (`{ ...validProject, isAdmin: true }`) on create or update -> `PERMISSION_DENIED`.
5. Oversized `text` (`> 5000` chars) or `title` (`> 120` chars) -> `PERMISSION_DENIED`.
6. Invalid document ID (`project..id` or > 128 chars) -> `PERMISSION_DENIED`.
7. Client-forged `createdAt` timestamp not equal to `request.time` -> `PERMISSION_DENIED`.
8. Mutating `ownerId` or `createdAt` during an update -> `PERMISSION_DENIED`.
9. Invalid `engine` enum (`"other"` instead of `"elevenlabs"` or `"gemini"`) -> `PERMISSION_DENIED`.
10. Blanket `list` query without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
11. Reading or deleting another user's `/projects/{id}` or `/voicePresets/{id}` -> `PERMISSION_DENIED`.
12. Negative or non-numeric `durationSec` -> `PERMISSION_DENIED`.
