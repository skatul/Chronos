# Contributing to Chronos

Thank you for helping build Chronos! This project is community-managed under the **Apache License 2.0**, and we welcome contributions from systems engineers, quant developers, and tooling maintainers.

## Getting Started
1. Fork the repository and clone your fork locally.
2. Enable the repository Git hooks immediately after cloning:
   ```bash
   ./scripts/install-hooks.sh
   ```
3. Always create a feature branch before committing—direct commits and pushes to `main` are blocked by local Git hooks and GitHub branch protection rules:
   ```bash
   git checkout -b feat/my-improvement
   ```
4. Generate/verify the lockfile and run the baseline test suite:
   ```bash
   make lock test lint
   ```

## Pull Request Requirements
- **Protected `main` Branch**: All changes must enter `main` through a Pull Request with green CI checks (Core Rust CI, Miri, ASan, Polyglot Client Matrix, Performance Smoke, and PR Governance), linear history, and at least one approving review.
- **License Header**: Every new source file must begin with:
  `// SPDX-License-Identifier: Apache-2.0` (or `# SPDX-License-Identifier: Apache-2.0` for Python/Shell).
- **Formatting & Lints**: Code must pass `cargo fmt --all -- --check` and `cargo clippy --workspace --all-targets -- -D warnings`.
- **No Unchecked Unsafe**: Any new `unsafe` block in `ledger-core` must include a `// SAFETY:` comment explaining the upheld invariant and pass `cargo +nightly miri test`.
- **Tests Required**: All bug fixes and features must include deterministic unit/integration tests. For panic-replay bugs, include a minimal `.seg` test fixture or unit test reproducing the state hash.
- **Conventional Commits & DCO**: Format PR titles and commits using Conventional Commits (`feat(scope): ...`) and sign off your commits (`git commit -s`) to certify your contribution complies with Apache-2.0 Section 5.

## Proposing Wire Format or Architecture Changes
Changes to `crates/ledger-core/src/sbe.rs`, `schemas/hft_ledger_sbe.xml`, or the C11 ABI (`chronos_ledger.h`) require an **RFC Issue** using the Feature RFC template and approval from two core maintainers before merging.
