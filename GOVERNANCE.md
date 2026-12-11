# Chronos Community Governance

Chronos is an open, community-governed project under the Apache License 2.0. No single vendor controls the roadmap or release cadence.

## Roles
1. **Contributors**: Anyone submitting pull requests, bug reports, benchmarks, or documentation improvements.
2. **Area Reviewers**: Trusted community engineers with merge review authority over specific client SDKs (`clients/*`) or documentation.
3. **Core Maintainers**: Stewards responsible for `crates/ledger-core`, `crates/chronos-cli`, SBE wire compatibility, security releases, and release sign-offs.

## Decision-Making & Consensus
- **No Direct Additions to `main`**: Repository branch rules in `.github/rulesets/main-branch-protection.json` forbid direct commits, direct pushes, force pushes, and unreviewed merges on `main` (zero bypass actors). Apply on GitHub via:
  `gh api repos/<owner>/<repo>/rulesets --method POST --input .github/rulesets/main-branch-protection.json`
- **Routine PRs**: Require 1 approving review from an Area Reviewer or Core Maintainer, CODEOWNERS approval for protected paths, resolved review threads, and all green CI gates (Clippy, Miri, ASan, `cargo-deny`, polyglot matrix, PR governance).
- **Wire Protocol & ABI Changes (RFCs)**: Any breaking or binary-layout change requires an open RFC issue with a **7-calendar-day community comment window** and lazy consensus (at least 2 Core Maintainer `+1` votes and zero unresolved blocking objections).
- **Becoming a Maintainer**: Active contributors with sustained high-quality PRs and reviews over 90+ days may be nominated by any existing Core Maintainer and confirmed by a 2/3 majority vote.

## Release Cadence
- Semantic versioning (`vMAJOR.MINOR.PATCH`) managed via tagged GitHub releases.
- Minor releases ship monthly or upon community consensus; security patches ship immediately.
