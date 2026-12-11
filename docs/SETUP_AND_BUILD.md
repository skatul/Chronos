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
# 1. Enable local pre-commit, commit-msg & pre-push branch/quality/SPDX hooks
./scripts/install-hooks.sh

# 2. Generate Cargo.lock on first checkout if not yet committed
make lock

# 3. Build the Rust core library, C11 ABI shared object, and chronos-cli
make build

# 4. Install chronos-cli onto PATH
make cli

# 5. Run Rust tests, lint, and dependency/license checks
make test && make lint && make license-check
```

When `Cargo.lock` is checked into the repository, all Cargo build, test, benchmark, and release commands automatically enforce `--locked` for reproducible dependency resolution.

### Repository Branch Protection (`main`)
To block direct commits/pushes to `main` on GitHub and require all CI workflows to pass before merging PRs, apply the checked-in ruleset once as a repository administrator:

```bash
gh api repos/<owner>/<repo>/rulesets \
  --method POST \
  --input .github/rulesets/main-branch-protection.json
```

## 3. Linux Host Information

The current ledger uses ordinary file-backed `mmap`; it does not request hugepages or lock memory with `mlock`. Hugepage and memlock settings are not prerequisites for Chronos. Tune them only when your complete application and deployment configuration use those facilities, and validate the effect on the target host.

```bash
# Display the host architecture and Linux hugepage setting, when available
chronos-cli doctor
```

## 4. Benchmarking for low-latency deployments

The Criterion benchmark suite (`crates/ledger-core/benches/sbe_throughput.rs`) exercises varied segment sizes (`1,000` to `2,000,000` frames), batch and warmed single-frame appends without `fsync`, zero-copy replay (CRC32C-verified and unchecked), multi-depth deterministic order-book replay (`10`, `100`, `1,000` levels), `O(log N)` nanosecond timestamp seeks, and delta-debugging panic bisection. They do not establish production SLAs or end-to-end strategy latency. Benchmark the exact workload on the target hardware and kernel, using an idle bare-metal host with consistent CPU frequency, power settings, and IRQ/process affinity.

Run locally with:

```bash
make bench
# Or quick smoke pass:
make bench-quick
```

The `Chronos Performance Benchmarks` workflow runs a quick pass on Pull Requests to `main`, and runs the full varied-size suite on demand and weekly. Set the repository Actions variable `CHRONOS_PERF_RUNNER` to a label assigned to a dedicated Linux benchmark runner to keep results off shared hosted VMs. If unset, it uses `ubuntu-24.04`; those results are suitable for smoke/comparison use only, not latency certification. Criterion output is uploaded as a workflow artifact.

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
chronos-cli seek --segment /var/lib/chronos/live/nvda.seg --ts-ns 1765428600000400000
chronos-cli replay --segment /var/lib/chronos/live/nvda.seg --from 1 --to 4200
chronos-cli bisect --segment /var/lib/chronos/live/nvda.seg
chronos-cli seal --segment /var/lib/chronos/live/nvda.seg
```
