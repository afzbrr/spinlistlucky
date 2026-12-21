# Security Specification — Spin List Realtime

## Data Invariants
1. A participant can only exist under `/rooms/main/participants/{participantId}` where `participantId` is a normalized lowercase slug (`^[a-z0-9_-]+$`, max 64 chars) equal to `normalizedName`.
2. Duplicate participant names (case/whitespace insensitive) are rejected because Firestore `create` fails if the deterministic `participantId` document already exists.
3. No participant can join once the room timer has expired (`request.time >= room.endsAt`) or been manually closed (`room.status == 'closed'`).
4. Participant documents are immutable once created (`allow update: if false`).
5. Room documents must pass strict schema validation (`hasAll` and `hasOnly` of the 12 defined fields), server timestamp enforcement (`updatedAt == request.time`), and action-based `affectedKeys().hasOnly(...)` update gates.
6. Room `pinHash` stores only a salted SHA-256 hex digest (`^[a-f0-9]{64}$`), never a plaintext PIN.
7. Winner logs are strictly bounded in field types and sizes, with `wonAt == request.time`, and are immutable after creation.
8. No personally identifiable information (email, phone, address) is stored in any collection.

## Dirty Dozen Test Payloads (Expected: PERMISSION_DENIED)
1. **Shadow field on participant**: `{ name: "Budi", normalizedName: "budi", joinedAt: serverTimestamp(), joinedAtMs: 1700000000000, isAdmin: true }`
2. **Oversized participant name**: `{ name: "A".repeat(200), normalizedName: "a", joinedAt: serverTimestamp(), joinedAtMs: 1700000000000 }`
3. **Spoofed timestamp on participant**: `{ name: "Budi", normalizedName: "budi", joinedAt: new Date("2020-01-01"), joinedAtMs: 1700000000000 }`
4. **Mismatched ID vs normalizedName**: doc ID `budi`, payload `normalizedName: "andi"`
5. **Poisoned doc ID**: doc ID `"../admin/" + "x".repeat(200)`
6. **Join after timer expired**: participant `create` when `room.status == 'running'` and `request.time >= room.endsAt`
7. **Join when closed**: participant `create` when `room.status == 'closed'`
8. **Update participant name**: `update` on `/rooms/main/participants/budi`
9. **Shadow field on room update**: `update` adding `extraFlag: true`
10. **Invalid durationMinutes**: `update` setting `durationMinutes: 9999`
11. **Invalid pinHash format**: `update` setting `pinHash: "1234"` (plaintext instead of 64-char SHA-256 hex)
12. **Delete room document**: `delete` on `/rooms/main`
