# Contributing to Chronos

Thank you for helping build Chronos! This project is community-managed under the **Apache License 2.0**, and we welcome first-time contributors, systems engineers, quant developers, and polyglot SDK maintainers.

---

## Where to Start (Pick a Track)

| Interest Area | Starter Ideas | Files to Explore |
| :--- | :--- | :--- |
| **Rust Core Engine** | Deterministic ChaCha20 RNG helper, SIMD CRC optimizations, zero-copy iterators | [`crates/ledger-core/`](./crates/ledger-core/) |
| **Operations CLI** | Add `export --format jsonl/csv`, `tail --follow`, or richer `inspect` histograms | [`crates/chronos-cli/`](./crates/chronos-cli/) |
| **Polyglot SDKs** | Timestamp binary search parity (`C++23` / `Go`), PyPI / CMake / Maven packaging | [`clients/`](./clients/) & [`docs/POLYGLOT_CLIENTS.md`](./docs/POLYGLOT_CLIENTS.md) |
| **Benchmarks & Performance** | Mixed-workload bursts, NUMA/affinity guides, latency histograms | [`crates/ledger-core/benches/`](./crates/ledger-core/benches/) |
| **Docs & Tutorials** | Language-specific walkthroughs, architecture diagrams, incident replay case studies | [`docs/`](./docs/) |

Look at [`docs/ROADMAP.md`](./docs/ROADMAP.md) for tagged **`Good First Issue`** items, or open an issue to ask maintainers before starting larger work.

---

## Getting Started

1. **Fork** the repository on GitHub and clone your fork locally.
2. **Install local Git hooks** right after cloning (enforces `rustfmt`, `clippy`, SPDX headers, DCO, and blocks accidental commits to `main`):
   ```bash
   ./scripts/install-hooks.sh
   ```
3. **Create a feature branch**—direct commits and pushes to `main` are blocked by both local Git hooks and GitHub branch protection rules:
   ```bash
   git checkout -b feat/my-improvement
   ```
4. **Generate/verify the lockfile and run the baseline suite**:
   ```bash
   make lock test lint
   ```

---

## Pull Request Requirements

- **Protected `main` Branch**: All changes enter `main` through a Pull Request with linear history, at least one approving review (plus `CODEOWNERS` on protected paths), and green CI gates (`Core Rust CI`, `Miri`, `ASan`, `Polyglot Client Matrix`, `Performance Smoke`, `PR Governance`).
- **License Header**: Every new source file must begin with `// SPDX-License-Identifier: Apache-2.0` (or `# SPDX-License-Identifier: Apache-2.0` for Python/Shell).
- **Formatting & Lints**: Code must pass `cargo fmt --all -- --check` and `cargo clippy --workspace --all-targets -- -D warnings`.
- **No Unchecked Unsafe**: Any new `unsafe` block in `ledger-core` must include a `// SAFETY:` comment explaining the upheld invariant and pass `cargo +nightly miri test --locked -p ledger-core --lib`.
- **Tests Required**: Include deterministic unit/integration tests with every bug fix or feature. For panic-replay bugs, add a minimal fixture or unit test reproducing the FNV-1a `state_hash`.
- **Conventional Commits & DCO**: Format commit headers and PR titles using Conventional Commits (`feat(scope): summary`, `fix(cli): summary`, `docs(readme): summary`) and sign off commits (`git commit -s`) under Apache-2.0 Section 5.

---

## Proposing Wire Format or Architecture Changes
Changes to `crates/ledger-core/src/sbe.rs`, `schemas/hft_ledger_sbe.xml`, or `crates/ledger-core/include/chronos_ledger.h` require an **RFC Issue** using the Community RFC template and approval from two Core Maintainers (after the 7-day community comment window described in [`GOVERNANCE.md`](./GOVERNANCE.md)).
