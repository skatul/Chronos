# Production Use Case: Order-Book Replay Checks

This case study describes how Chronos's replay checks helped identify order-book correctness bugs in a live backend.

## Context

After enabling replay checks scoped by `(instrument_id, venue_id)`, the backend surfaced two issues that had not been obvious from the UI.

## Issues identified

- **Missing L2 Delete deltas:** When top-of-book prices shifted, delete deltas were missing and stale levels remained in the book.
- **Stale Kraken depth:** The Kraken WebSocket feed occasionally retained unpruned depth-10 levels, which could cause a crossed best bid and offer (`bid > ask`) in memory.

## Why it mattered

Both problems affected the in-memory order-book state, even when they were not apparent in the UI. Instrument- and venue-scoped replay checks helped expose these inconsistencies in the live backend, providing concrete cases to investigate and correct.

## Takeaway

Deterministic replay checks can help validate market-data handling against the state maintained by an application, including stale-depth and delete-delta behavior that may be difficult to spot through UI inspection alone.
