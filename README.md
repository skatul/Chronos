# Chronos

**An append-only, zero-copy memory-mapped SBE event store and deterministic replay engine written in Rust for low-latency trading and real-time systems.**

[![Core Rust CI](https://github.com/skatul/Chronos/actions/workflows/ci-core-rust.yml/badge.svg)](https://github.com/skatul/Chronos/actions/workflows/ci-core-rust.yml)
[![Polyglot Client Matrix](https://github.com/skatul/Chronos/actions/workflows/ci-clients-matrix.yml/badge.svg)](https://github.com/skatul/Chronos/actions/workflows/ci-clients-matrix.yml)
[![Performance Benchmarks](https://github.com/skatul/Chronos/actions/workflows/performance.yml/badge.svg)](https://github.com/skatul/Chronos/actions/workflows/performance.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)
[![Rust 1.87+](https://img.shields.io/badge/Rust-1.87%2B%20(2024%20Edition)-orange.svg)](./rust-toolchain.toml)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

---

## Why Chronos?

When an algorithmic strategy panics or misprices in production, engineers normally stitch together two disconnected artifacts: raw UDP `tcpdump` / `pcap` packet captures and unstructured text logs. Reproducing the exact race condition or crossed-book sequence becomes guesswork.

**Chronos closes the deterministic replay gap.** It records market data, order submissions, fills, and risk panics into a single **64-byte cache-line aligned, POSIX memory-mapped SBE binary log (`CHRNSBE1`)**, paired with an automated **delta-debugging (`ddmin`) bisector** that shrinks millions of events down to the minimal causal trigger packets.

```text
  Market Data / Orders / Fills / Panics
                  │
                  ▼  MmapLedgerWriter (append / append_batch + Acquire/Release cursor)
  ┌───────────────┴─────────────────────────────────────────────────────────┐
  │  64B Superblock  │  64B SBE Frame #1  │  64B SBE Frame #2  │  ...       │  POSIX mmap (.seg)
  └───────────────┬─────────────────────────────────────────────────────────┘
                  │  Zero-Copy OS Page Cache + Castagnoli CRC32C
        ┌─────────┼────────────────┬──────────────────┬──────────────────┐
        ▼         ▼                ▼                  ▼                  ▼
   Rust SDK   C++23 View      Python 3.12+         Go 1.23+          Java 21 FFM
  (ddmin/CLI) (std::span)     (memoryview)      (syscall.Mmap)    (MemorySegment)
```

| Capability | Raw UDP `pcap` + Text Logs | **Chronos (`CHRNSBE1`)** |
| :--- | :--- | :--- |
| **Event Ordering** | Separate files; clock skew across logs | Unified `seq_num` + `ingest_ns` monotonic stream |
| **Parsing Overhead** | Re-parse L2/L3/L4 & venue framing | Exact `#[repr(C, align(64))]` SBE zero-copy reads |
| **Timestamp Lookup** | Linear scan over multi-GB captures | `O(log N)` binary search directly in mapped RAM |
| **Corruption Detection** | Optional packet CRC only | Per-frame Castagnoli `CRC32C` digest verification |
| **Root-Cause Isolation** | Manual log grep & replay scripts | Automated `ddmin` bisection with canonical FNV-1a hash |
| **Language Ecosystem** | Ad-hoc scripts per desk | Rust core + frozen C11 ABI + C++23, Python, Go, Java 21 |

> **Scope & Benchmark Note**: Chronos is an embedded ledger and deterministic replay engine—not an exchange connectivity stack, order router, or risk gateway. Nanosecond timestamps indicate timestamp resolution, not guaranteed end-to-end latency; run Criterion benchmarks on your target bare-metal hardware to characterize your workload.

---

## 30-Second Quickstart

Try the interactive panic-injection and causal bisection demo immediately:

```bash
# Clone the repository
git clone https://github.com/skatul/Chronos.git
cd Chronos

# Generate Cargo.lock (if not yet present), run tests, and launch the live demo
make lock test
cargo run -p ledger-core --example quickstart_panic_bisect
```

The example writes a 10,000-frame `.seg` ledger containing a crossed-book fault, runs an `O(log N)` nanosecond timestamp seek, executes the `ddmin` bisector to isolate the exact 2 trigger frames, and prints ready-to-run `chronos-cli` commands.

### Build & Manage with `chronos-cli`

```bash
# Install local quality & branch-protection hooks (required for contributors)
./scripts/install-hooks.sh

# Build release binaries (LTO + abort-on-panic) and install chronos-cli
make build cli

# Inspect, verify integrity, seek by timestamp, replay, and bisect
chronos-cli init    --segment /tmp/nvda.seg --capacity 1000000
chronos-cli inspect --segment /tmp/nvda.seg
chronos-cli verify  --segment /tmp/nvda.seg
chronos-cli seek    --segment /tmp/nvda.seg --ts-ns 1765428600000400000
chronos-cli replay  --segment /tmp/nvda.seg --from 1 --to 4200
chronos-cli bisect  --segment /tmp/nvda.seg
chronos-cli seal    --segment /tmp/nvda.seg
```

---

## Rolling Persistent Segments

For streams that exceed a segment's frame capacity or must resume after process restart, use `MmapLedgerRotatingWriter` and `MmapLedgerSetReader`. The writer creates numbered segments without truncating existing files, resumes a partial final segment, and exposes a continuous logical sequence to replay and ddmin:

```rust
use ledger_core::mmap_log::{MmapLedgerRotatingWriter, MmapLedgerSetReader};
use ledger_core::replay::replay_range;

let directory = "/var/lib/chronos/market-data"; // Use a persistent/mounted volume.
let mut writer = MmapLedgerRotatingWriter::open(directory, "chronos", 16_384)?;
// Append frames; instrument_id is stored in payload.aux_a for market-data events.
writer.flush_sync()?;

let reader = MmapLedgerSetReader::open_rolling(directory, "chronos")?;
let state = replay_range(&reader, 1, reader.committed_seq(), 1_000)?;
```

`MmapLedgerWriter::create` remains available for explicitly creating/replacing one segment. The rotating writer instead uses exclusive creation, requires numbered segments to be contiguous and all but the final segment to be full, and keeps segment capacity consistent on restart. A local persistent volume survives process restarts but not necessarily container rebuilds; export or replicate segments to durable object storage when required.

---

## Polyglot Zero-Copy Examples

All official SDKs map the same 64-byte `CHRNSBE1` wire layout with Castagnoli `CRC32C` verification. See the [Polyglot Client Guide](./docs/POLYGLOT_CLIENTS.md) and [Binary Wire Format Spec](./docs/WIRE_FORMAT.md).

<details open>
<summary><strong>Rust (Core Engine &amp; ReplayCursor)</strong></summary>

```rust
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::replay::{bisect_panic_cause, replay_range};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};

let mut writer = MmapLedgerWriter::create("/tmp/demo.seg", 1024)?;
writer.append(1_765_428_600_000_000_000, SbeTemplateId::MarketDataIncrementalRefresh, payload, 0)?;
writer.flush_sync()?;

let reader = MmapLedgerReader::open("/tmp/demo.seg")?;
let state = replay_range(&reader, 1, reader.committed_seq(), 1_000)?;
let report = bisect_panic_cause(&reader, 1_000)?;
println!("digest=0x{:016x}, minimal_seqs={:?}", state.state_hash, report.minimal_seqs);
```

</details>

<details>
<summary><strong>C++23 (Header-Only std::span &amp; Castagnoli CRC32C)</strong></summary>

```cpp
#include "chronos_ledger.hpp"

chronos::MmapReplayView view("/tmp/demo.seg");
view.replay_range_verified(1, view.committed_seq(), [](const chronos::LedgerFrame& frame) {
    // Direct 64-byte cache-line aligned view inside mmap with CRC32C check
});
```

</details>

<details>
<summary><strong>Python 3.12+ (Zero-Copy memoryview + mmap)</strong></summary>

```python
from chronos_ledger import MmapSegmentReader

with MmapSegmentReader("/tmp/demo.seg") as reader:
    for frame in reader.iter_frames(verify_crc=True):
        print(frame.seq_num, frame.template_id, frame.price_mantissa, frame.qty)
```

</details>

<details>
<summary><strong>Go 1.23+ (syscall.Mmap + Hardware Castagnoli CRC32C)</strong></summary>

```go
reader, err := chronosledger.OpenSegment("/tmp/demo.seg")
if err != nil { log.Fatal(err) }
defer reader.Close()

var frame chronosledger.LedgerFrame
if err := reader.ReadFrameVerified(1, &frame); err != nil { log.Fatal(err) }
```

</details>

<details>
<summary><strong>Java 21+ (Project Panama MemorySegment)</strong></summary>

```java
try (LedgerReader reader = new LedgerReader(Path.of("/tmp/demo.seg"))) {
    if (reader.verifyFrameCrc(1)) {
        System.out.println(reader.priceMantissaAt(1) + " x " + reader.qtyAt(1));
    }
}
```

</details>

---

## Performance Benchmarks

Run the Criterion suite across varied segment sizes (`1,000` to `2,000,000` frames), batch/warmed appends, multi-depth order books, `O(log N)` timestamp seeks, and `ddmin` panic bisection:

```bash
make bench          # Full varied-size Criterion suite
make bench-quick    # Fast smoke benchmark pass
```

See [Setup, Build & Benchmarking Guide](./docs/SETUP_AND_BUILD.md) for bare-metal tuning and `CHRONOS_PERF_RUNNER` configuration.

---

## Documentation Index

| Guide | Audience | Purpose |
| :--- | :--- | :--- |
| [Architecture Specification](./docs/ARCHITECTURE.md) | Systems & Quant Engineers | Memory model, 5 determinism rules, `ddmin` bisection & FNV-1a hashing |
| [Wire Format & SBE Spec](./docs/WIRE_FORMAT.md) | SDK Authors & Protocol Engineers | Exact byte offsets for superblock, 64B `LedgerFrame`, SBE templates & CRC32C |
| [Polyglot Clients Guide](./docs/POLYGLOT_CLIENTS.md) | App & Strategy Developers | Usage, C11 ABI linking, and test commands for Rust, C++23, Python, Go & Java 21 |
| [Setup, Build & Benchmarking](./docs/SETUP_AND_BUILD.md) | DevOps & Latency Engineers | Toolchains, branch protection ruleset, CLI operations & Criterion runners |
| [Incident Replay Runbook](./docs/INCIDENT_REPLAY_RUNBOOK.md) | Production / On-Call SREs | Step-by-step sealing, verification, timestamp seek, bisection & regression CI |
| [Community Roadmap](./docs/ROADMAP.md) | Contributors & Adopters | Upcoming milestones, RFC tracks, and `good-first-issue` opportunities |
| [ADR-001](./docs/adr/ADR-001-rust-mmap-sbe.md) | Architects | Rationale for Rust 2024 + POSIX `mmap` + SBE + C11 ABI |

---

## Contributing & Community

Chronos is **100% open source under the [Apache License 2.0](./LICENSE)** and community-governed—free for commercial and production use with zero proprietary restrictions.

Whether you want to optimize SIMD CRC checks, build a new client SDK (Zig, C#, Julia), expand benchmarks, or sharpen docs, your PR is welcome!

1. **Read the [Contributing Guide](./CONTRIBUTING.md)** & [Community Governance](./GOVERNANCE.md).
2. **Explore the [Roadmap](./docs/ROADMAP.md)** or open an issue using our [Bug / RFC Templates](./.github/ISSUE_TEMPLATE).
3. **Install Git hooks (`./scripts/install-hooks.sh`)** and develop on a feature branch (direct commits/pushes to `main` are blocked; all merges require green CI + peer review).

- [Contributing Guide](./CONTRIBUTING.md) · [Governance](./GOVERNANCE.md) · [Code of Conduct](./CODE_OF_CONDUCT.md) · [Security Policy](./SECURITY.md) · [Support](./SUPPORT.md)
