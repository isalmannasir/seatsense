# ADR 0001: Seat holds with conditional updates in Postgres

Status: accepted (SeatSense MVP)

## Context
Spec section 10: inventory must never double-sell. Holds need a timer and automatic release. The spec suggests Redis + DB transactions.

## Decision
Keep the source of truth in Postgres: one `EventSeat` row per seat per event with `status`, `holdId` and `heldUntil`.
A hold is a single transaction that runs `UPDATE ... WHERE id IN (...) AND (status = 'AVAILABLE' OR (status = 'HELD' AND heldUntil < now()))`
and commits only if the updated count equals the number of seats asked for; otherwise it rolls back. Postgres row locks make two concurrent holds on one seat serialise, so exactly one wins.
Expiry needs no job: an expired hold counts as available in every read and is overwritten by the next hold.

## Consequences
- No Redis needed for correctness; fewer moving parts on Vercel + Neon.
- At on-sale spikes, add a Redis queue and seat-map cache in front (spec FAQ). Not needed for the MVP.
