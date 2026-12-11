# Chronos — Setup, Build & Operations Guide

## 1. Prerequisites
- **Rust Toolchain**: Rust 1.87+ (2024 edition) with `rustfmt` and `clippy` (auto-pinned by `rust-toolchain.toml`).
- **Build tools**: A C toolchain for native dependencies and building the C ABI.
- **Polyglot Clients (Optional)**:
  - C++23: `g++ >= 13` or `clang++ >= 17`
  - Python: `python >= 3.12` + `pytest`
  - Go: `go >= 1.23`
  - Java: Temurin JDK 21+
- **Supply-Chain Audit**: `cargo install cargo-deny --locked`

## 2. Quick Start Build & Hook Installation
```bash
# 1. Enable local pre-commit & pre-push quality/SPDX hooks
./scripts/install-hooks.sh

# 2. Build the Rust core library, C11 ABI shared object, and chronos-cli
make build

# 3. Install chronos-cli onto PATH
make cli

# 4. Run Rust tests, lint, and dependency/license checks
make test && make lint && make license-check
```

All Cargo build, test, and release commands use the checked-in `Cargo.lock` with `--locked` for reproducible dependency resolution.

## 3. Linux Host Information

The current ledger uses ordinary file-backed `mmap`; it does not request hugepages or lock memory with `mlock`. Hugepage and memlock settings are not prerequisites for Chronos. Tune them only when your complete application and deployment configuration use those facilities, and validate the effect on the target host.

```bash
# Display the host architecture and Linux hugepage setting, when available
chronos-cli doctor
```

## 4. Benchmarking for low-latency deployments

The Criterion benchmarks measure a warmed single-frame append without `fsync` and zero-copy replay throughput. They do not establish append tail latency, durability latency, end-to-end strategy latency, or a production SLA. Benchmark the exact workload on the target hardware and kernel. For meaningful comparisons, use an otherwise idle bare-metal host, pin the process/IRQ affinity as appropriate, keep CPU frequency and power settings consistent, and record CPU, kernel, compiler, storage, and benchmark configuration alongside results.

Run locally with:

```bash
make bench
```

The `HFT Performance Benchmarks` workflow runs on demand and weekly. Set the repository Actions variable `CHRONOS_PERF_RUNNER` to a label assigned to a dedicated Linux benchmark runner to keep results off shared hosted VMs. If unset, it uses `ubuntu-24.04`; those results are suitable for smoke/comparison use only, not latency certification. Criterion output is uploaded as a workflow artifact.

The build, CI, and release workflows also accept runner-label overrides:

- `CHRONOS_CI_RUNNER` for Rust core CI (Linux runner with Rust toolchain support).
- `CHRONOS_RELEASE_LINUX_X64_RUNNER`, `CHRONOS_RELEASE_LINUX_ARM64_RUNNER`, and `CHRONOS_RELEASE_MACOS_ARM64_RUNNER` for matching-architecture release runners.
- `CHRONOS_RELEASE_PUBLISH_RUNNER` for the release/SBOM publishing job.

Each override is a single Actions runner label; the runner must have the corresponding OS/architecture and be permitted to access the repository. When unset, GitHub-hosted runners are used.

## 5. Managing Segments via CLI
```bash
chronos-cli init --segment /var/lib/chronos/live/nvda.seg --capacity 1000000
chronos-cli inspect --segment /var/lib/chronos/live/nvda.seg
chronos-cli verify --segment /var/lib/chronos/live/nvda.seg
chronos-cli replay --segment /var/lib/chronos/live/nvda.seg --to 4200
chronos-cli bisect --segment /var/lib/chronos/live/nvda.seg
chronos-cli seal --segment /var/lib/chronos/live/nvda.seg
```
