# Chronos

**An append-only, memory-mapped SBE event store and deterministic replay engine written in Rust for low-latency trading systems.**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](./LICENSE)

Chronos addresses the deterministic replay gap in algorithmic trading and real-time event systems. Instead of relying on unstructured raw UDP `pcap` files separate from application logs, Chronos writes market data, order submissions, execution reports, and panic invariants into a unified, 64-byte cache-line aligned memory-mapped segment (`CHRNSBE1`). It is a ledger and replay component, not an exchange connectivity stack, order router, or risk system.

## Key Capabilities
- **Memory-Mapped Log (`crates/ledger-core`)**: Single-writer, multi-reader `mmap` segments with acquire/release atomic cursors and zero-copy replay.
- **64-Byte Cache-Line SBE Framing**: Exact `#[repr(C, align(64))]` frames matching FIX Simple Binary Encoding (SBE) with hardware-accelerated Castagnoli `CRC32C` verification.
- **Deterministic Replay & Delta-Debugging Bisector (`ddmin`)**: Reconstructs L2 order book state, net inventory, and canonical FNV-1a 64-bit state digests, and automatically minimizes millions of frames down to the exact causal trigger packets.
- **Frozen C11 ABI & Polyglot Clients**: Official zero-copy readers for **Rust**, **C++23**, **Python 3.12+**, **Go 1.23+**, and **Java 21+** (`MemorySegment`).
- **Operations CLI (`crates/chronos-cli`)**: Initialize, inspect, verify, replay, bisect, and seal ledger segments.

Chronos stores nanosecond-resolution event timestamps; that is not a guarantee of nanosecond end-to-end latency. Actual latency depends on hardware, kernel, storage, workload, and deployment configuration. Use the Criterion benchmark workflow on dedicated, controlled hardware before making production performance commitments. The benchmark results are measurements, not universal service-level guarantees.

## Repository Layout
```
chronos/
├── crates/
│   ├── ledger-core/          # Core Rust zero-copy mmap engine, SBE framing, replay & C11 ABI
│   └── chronos-cli/          # CLI tool: init, inspect, verify, replay, bisect, seal, doctor
├── clients/
│   ├── rust/                 # Rust ReplayCursor client crate
│   ├── cpp/                  # Header-only C++23 std::span client
│   ├── python/               # Zero-copy memoryview + mmap reader
│   ├── go/                   # syscall.Mmap segment shipper & reader
│   └── java/                 # Java 21 Project Panama MemorySegment reader
├── schemas/                  # Canonical FIX SBE XML wire schema
├── docs/                     # Architecture, Setup & Build, Incident Runbook, ADRs
├── .githooks/                # Local pre-commit & pre-push quality/SPDX hooks
└── .github/                  # Community governance, CI, Miri/ASan, performance & multi-arch release pipelines
```

## Quick Start (Rust)
```bash
# 1. Install local Git hooks (rustfmt, clippy, SPDX headers, tests)
./scripts/install-hooks.sh

# 2. Build the Rust workspace in release mode (LTO + abort-on-panic)
make build

# 3. Run Rust unit and integration tests
make test

# 4. Run the Criterion throughput benchmark
make bench

# 5. Install chronos-cli and inspect host information
make cli
chronos-cli doctor
```

The TypeScript/Vite demonstration workbench has been removed; the repository contains no TypeScript sources or npm build toolchain. Cross-language client checks run in the separate GitHub Actions client matrix. See [Setup & Build](./docs/SETUP_AND_BUILD.md) for controlled benchmarking and custom-runner configuration.

## CLI Example
```bash
# Allocate a 1,000,000-frame memory-mapped segment
chronos-cli init --segment /tmp/nvda.seg --capacity 1000000

# Audit Castagnoli CRC32C checksums across all frames
chronos-cli verify --segment /tmp/nvda.seg

# Deterministically replay to sequence #4200
chronos-cli replay --segment /tmp/nvda.seg --to 4200

# Isolate minimal causal trigger frames for a production panic
chronos-cli bisect --segment /tmp/nvda.seg
```

## Community & Governance
Chronos is community-managed open source software licensed under the **Apache License 2.0**. Contributions of all kinds—bug fixes, benchmarks, client SDK improvements, and RFCs—are warmly welcomed!

- [Contributing Guide](./CONTRIBUTING.md)
- [Community Governance](./GOVERNANCE.md)
- [Code of Conduct](./CODE_OF_CONDUCT.md)
- [Security Policy](./SECURITY.md)
- [Setup & Build Guide](./docs/SETUP_AND_BUILD.md)
- [Architecture Specification](./docs/ARCHITECTURE.md)
