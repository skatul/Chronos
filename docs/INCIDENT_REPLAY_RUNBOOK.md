# Production Incident Replay Runbook

## Trigger Conditions
- Strategy invariant panic (`StrategyPanicEvent` Template `201` emitted)
- Crossed BBO (`CrossedBookNegativeSpread`) or risk limit trigger (`InventoryBreach`)
- Castagnoli `CRC32C` segment corruption alert (`CorruptFrame`)

## Step 1: Seal & Verify Fault Segment
```bash
chronos-cli seal --segment /var/lib/chronos/live/active.seg
chronos-cli inspect --segment /var/lib/chronos/live/active.seg
chronos-cli verify --segment /var/lib/chronos/live/active.seg
```

## Step 2: Seek to Failure Window & Replay Deterministically
Locate the exact nanosecond window in $O(\log N)$ time and inspect state hashes before the fault:
```bash
chronos-cli seek --segment /var/lib/chronos/live/active.seg --ts-ns 1765428600000400000
chronos-cli replay --segment /var/lib/chronos/live/active.seg --from 1 --to 4200
```

## Step 3: Run Automated Delta-Debugging Bisector
```bash
chronos-cli bisect --segment /var/lib/chronos/live/active.seg
```
The bisector applies `ddmin` over SBE frame indices to shrink millions of frames down to the exact minimal causal packet sequence (typically 2–12 frames) that reproduces the identical `state_hash` and `panic_code`.

## Step 4: Promote Minimal Repro to Regression CI
Commit the minimal `.seg` repro fixture or unit test into `crates/ledger-core/tests/` so every future community PR replays the exact production panic in `< 1 ms`.
