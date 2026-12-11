# Production Incident Replay Runbook

## Trigger Conditions
- Strategy invariant panic (`StrategyPanicEvent` Template 201 emitted)
- Risk gate emergency kill-switch activation
- CRC32C segment corruption alert

## Step 1: Seal & Verify Fault Segment
```bash
chronos-cli seal --segment /var/lib/chronos/live/active.seg
chronos-cli verify --segment /var/lib/chronos/live/active.seg
```

## Step 2: Run Automated Delta-Debugging Bisector
```bash
chronos-cli bisect --segment /var/lib/chronos/live/active.seg
```
The bisector applies `ddmin` over SBE frame indices to shrink millions of frames down to the exact minimal causal packet sequence (typically 2–12 frames) that reproduces the identical `state_hash` and `panic_code`.

## Step 3: Promote Minimal Repro to Regression CI
Commit the minimal `.seg` repro fixture into `crates/ledger-core/tests/` so every future community PR replays the exact production panic in < 1 ms.
