# Contributing to Chronos Ledger

Thank you for helping build Chronos Ledger! This project is community-managed under the **Apache License 2.0**, and we welcome contributions from systems engineers, quant developers, and tooling maintainers.

## Getting Started
1. Fork the repository and clone your fork locally.
2. Enable the repository Git hooks immediately after cloning:
   ```bash
   ./scripts/install-hooks.sh
   ```
3. Verify your Rust toolchain and run the baseline test suite:
   ```bash
   make test
   make lint
   ```

## Pull Request Requirements
- **License Header**: Every new source file must begin with:
  `// SPDX-License-Identifier: Apache-2.0` (or `# SPDX-License-Identifier: Apache-2.0` for Python/Shell).
- **Formatting & Lints**: Code must pass `cargo fmt --all -- --check` and `cargo clippy --workspace --all-targets -- -D warnings`.
- **No Unchecked Unsafe**: Any new `unsafe` block in `ledger-core` must include a `// SAFETY:` comment explaining the upheld invariant and pass `cargo +nightly miri test`.
- **Tests Required**: All bug fixes and features must include deterministic unit/integration tests. For panic-replay bugs, include a minimal `.seg` test fixture or unit test reproducing the state hash.
- **Developer Certificate of Origin (DCO)**: Sign off your commits (`git commit -s`) to certify your contribution complies with Apache-2.0 Section 5.

## Proposing Wire Format or Architecture Changes
Changes to `crates/ledger-core/src/sbe.rs`, `schemas/hft_ledger_sbe.xml`, or the C11 ABI (`chronos_ledger.h`) require an **RFC Issue** using the Feature RFC template and approval from two core maintainers before merging.
