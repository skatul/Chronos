# Chronos Ledger — Setup, Build & Operations Guide

## 1. Prerequisites
- **Rust Toolchain**: Stable Rust (2024 edition) with `rustfmt` and `clippy` (auto-pinned by `rust-toolchain.toml`).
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

# 4. Run full Rust test suite and Apache-2.0 license check
make test && make license-check
```

## 3. Linux Kernel Tuning for Real-Time Production
```bash
# Reserve 2 MB hugepages (example: 2048 pages = 4 GB)
sudo sysctl -w vm.nr_hugepages=2048

# Allow mlock() without hitting default 64 KB RLIMIT_MEMLOCK
ulimit -l unlimited

# Verify host readiness with chronos-cli
chronos-cli doctor
```

## 4. Managing Segments via CLI
```bash
chronos-cli init --segment /var/lib/chronos/live/nvda.seg --capacity 1000000
chronos-cli inspect --segment /var/lib/chronos/live/nvda.seg
chronos-cli verify --segment /var/lib/chronos/live/nvda.seg
chronos-cli replay --segment /var/lib/chronos/live/nvda.seg --to 4200
chronos-cli bisect --segment /var/lib/chronos/live/nvda.seg
chronos-cli seal --segment /var/lib/chronos/live/nvda.seg
```
