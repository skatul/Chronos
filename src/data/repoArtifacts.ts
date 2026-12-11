// Imports the real Rust, client SDK, documentation, license, and GitHub workflow files directly from disk.
import licenseApache from '../../LICENSE?raw';
import readmeMd from '../../README.md?raw';
import contributingMd from '../../CONTRIBUTING.md?raw';
import codeOfConductMd from '../../CODE_OF_CONDUCT.md?raw';
import governanceMd from '../../GOVERNANCE.md?raw';
import securityMd from '../../SECURITY.md?raw';
import denyToml from '../../deny.toml?raw';
import rustToolchainToml from '../../rust-toolchain.toml?raw';
import workspaceCargoToml from '../../Cargo.toml?raw';
import makefileRaw from '../../Makefile?raw';

import ledgerCoreCargoToml from '../../crates/ledger-core/Cargo.toml?raw';
import ledgerCoreLibRs from '../../crates/ledger-core/src/lib.rs?raw';
import ledgerCoreSbeRs from '../../crates/ledger-core/src/sbe.rs?raw';
import ledgerCoreMmapRs from '../../crates/ledger-core/src/mmap_log.rs?raw';
import ledgerCoreReplayRs from '../../crates/ledger-core/src/replay.rs?raw';
import ledgerCoreFfiRs from '../../crates/ledger-core/src/ffi.rs?raw';
import ledgerCoreHeaderH from '../../crates/ledger-core/include/chronos_ledger.h?raw';
import ledgerCoreTestRs from '../../crates/ledger-core/tests/deterministic_replay_test.rs?raw';
import ledgerCoreBenchRs from '../../crates/ledger-core/benches/sbe_throughput.rs?raw';

import cliCargoToml from '../../crates/chronos-cli/Cargo.toml?raw';
import cliMainRs from '../../crates/chronos-cli/src/main.rs?raw';
import sbeSchemaXml from '../../schemas/hft_ledger_sbe.xml?raw';

import clientRustCargoToml from '../../clients/rust/Cargo.toml?raw';
import clientRustLibRs from '../../clients/rust/src/lib.rs?raw';
import clientRustTestRs from '../../clients/rust/tests/client_test.rs?raw';
import clientCppHpp from '../../clients/cpp/include/chronos_ledger.hpp?raw';
import clientCppTest from '../../clients/cpp/tests/test_chronos_ledger.cpp?raw';
import clientPyInit from '../../clients/python/chronos_ledger/__init__.py?raw';
import clientPyTest from '../../clients/python/tests/test_replay.py?raw';
import clientGoMod from '../../clients/go/go.mod?raw';
import clientGoLedger from '../../clients/go/chronosledger/ledger.go?raw';
import clientGoTest from '../../clients/go/chronosledger/ledger_test.go?raw';
import clientJavaReader from '../../clients/java/src/main/java/io/chronos/LedgerReader.java?raw';
import clientJavaTest from '../../clients/java/src/test/java/io/chronos/LedgerReaderTest.java?raw';

import docArchMd from '../../docs/ARCHITECTURE.md?raw';
import docSetupMd from '../../docs/SETUP_AND_BUILD.md?raw';
import docRunbookMd from '../../docs/INCIDENT_REPLAY_RUNBOOK.md?raw';
import docAdr001Md from '../../docs/adr/ADR-001-rust-mmap-sbe.md?raw';

import hookPreCommit from '../../.githooks/pre-commit?raw';
import hookPrePush from '../../.githooks/pre-push?raw';
import hookInstaller from '../../scripts/install-hooks.sh?raw';

import ghCodeowners from '../../.github/CODEOWNERS?raw';
import ghPrTemplate from '../../.github/PULL_REQUEST_TEMPLATE.md?raw';
import ghIssueBug from '../../.github/ISSUE_TEMPLATE/bug_report.md?raw';
import ghIssueRfc from '../../.github/ISSUE_TEMPLATE/feature_rfc.md?raw';
import ghCiCore from '../../.github/workflows/ci-core-rust.yml?raw';
import ghCiClients from '../../.github/workflows/ci-clients-matrix.yml?raw';
import ghRelease from '../../.github/workflows/release.yml?raw';

export type ArtifactCategory =
  | 'core'
  | 'clients'
  | 'tests'
  | 'docs'
  | 'playbooks'
  | 'licensing'
  | 'hooks';

export interface RepoArtifact {
  id: string;
  path: string;
  title: string;
  language: string;
  category: ArtifactCategory;
  summary: string;
  content: string;
}

export const REPO_ARTIFACTS: RepoArtifact[] = [
  // COMMUNITY & LICENSING
  {
    id: 'readme',
    path: 'README.md',
    title: 'Project README & Community Overview',
    language: 'markdown',
    category: 'licensing',
    summary: 'Open-source entry point covering architecture, quickstart, CLI usage, and community links.',
    content: readmeMd,
  },
  {
    id: 'license-apache',
    path: 'LICENSE',
    title: 'Apache License 2.0',
    language: 'text',
    category: 'licensing',
    summary: 'Permissive Apache-2.0 license with explicit patent grant for open-source and production adoption.',
    content: licenseApache,
  },
  {
    id: 'contributing',
    path: 'CONTRIBUTING.md',
    title: 'Community Contributing Guide',
    language: 'markdown',
    category: 'licensing',
    summary: 'PR guidelines, SPDX header policy, DCO sign-off, and RFC workflow for contributors.',
    content: contributingMd,
  },
  {
    id: 'governance',
    path: 'GOVERNANCE.md',
    title: 'Community Governance Charter',
    language: 'markdown',
    category: 'licensing',
    summary: 'Defines Contributors, Area Reviewers, Core Maintainers, RFC consensus, and release cadence.',
    content: governanceMd,
  },
  {
    id: 'code-of-conduct',
    path: 'CODE_OF_CONDUCT.md',
    title: 'Contributor Covenant Code of Conduct',
    language: 'markdown',
    category: 'licensing',
    summary: 'Community behavior standards and enforcement guidelines.',
    content: codeOfConductMd,
  },
  {
    id: 'security',
    path: 'SECURITY.md',
    title: 'Security Policy & Coordinated Disclosure',
    language: 'markdown',
    category: 'licensing',
    summary: 'Vulnerability disclosure process and supported release versions.',
    content: securityMd,
  },
  {
    id: 'cargo-deny',
    path: 'deny.toml',
    title: 'cargo-deny Supply Chain & License Guard',
    language: 'toml',
    category: 'licensing',
    summary: 'Blocks copyleft/GPL transitive crates and vulnerable advisories in CI and pre-push hooks.',
    content: denyToml,
  },

  // CORE RUST ENGINE & CLI
  {
    id: 'rust-cargo',
    path: 'Cargo.toml',
    title: 'Workspace Cargo Manifest (Apache-2.0)',
    language: 'toml',
    category: 'core',
    summary: 'Rust 2024 workspace configuring ledger-core, chronos-cli, and clients/rust.',
    content: workspaceCargoToml,
  },
  {
    id: 'rust-toolchain',
    path: 'rust-toolchain.toml',
    title: 'Pinned Rust Toolchain',
    language: 'toml',
    category: 'core',
    summary: 'Pins stable Rust with rustfmt, clippy, and rust-src.',
    content: rustToolchainToml,
  },
  {
    id: 'rust-core-cargo',
    path: 'crates/ledger-core/Cargo.toml',
    title: 'Core Crate Cargo Manifest (rlib + cdylib + staticlib)',
    language: 'toml',
    category: 'core',
    summary: 'Builds native Rust library plus C ABI shared and static libraries.',
    content: ledgerCoreCargoToml,
  },
  {
    id: 'rust-lib',
    path: 'crates/ledger-core/src/lib.rs',
    title: 'Core Crate Entry Point (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Enforces unsafe_op_in_unsafe_fn and strict Clippy pedantic lints.',
    content: ledgerCoreLibRs,
  },
  {
    id: 'rust-sbe',
    path: 'crates/ledger-core/src/sbe.rs',
    title: 'Zero-Copy 64B Cache-Aligned SBE Framing (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Compile-time verified #[repr(C, align(64))] SBE frame layout with Castagnoli CRC32C.',
    content: ledgerCoreSbeRs,
  },
  {
    id: 'rust-mmap',
    path: 'crates/ledger-core/src/mmap_log.rs',
    title: 'Append-Only Memory-Mapped Segment Log (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Zero-copy mmap writer & reader with acquire/release atomic cursor fences.',
    content: ledgerCoreMmapRs,
  },
  {
    id: 'rust-replay',
    path: 'crates/ledger-core/src/replay.rs',
    title: 'Deterministic State Machine & ddmin Bisector (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Pure Rust L2 order-book state machine, FNV-1a state hashing, and delta-debugging panic bisector.',
    content: ledgerCoreReplayRs,
  },
  {
    id: 'rust-ffi',
    path: 'crates/ledger-core/src/ffi.rs',
    title: 'Stable C11 ABI Exports (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Exposes the Rust mmap engine as a frozen C ABI shared library for polyglot clients.',
    content: ledgerCoreFfiRs,
  },
  {
    id: 'c-abi-header',
    path: 'crates/ledger-core/include/chronos_ledger.h',
    title: 'Frozen C11 ABI Header',
    language: 'c',
    category: 'core',
    summary: 'C header consumed by C++23, Go, Python, and Java clients.',
    content: ledgerCoreHeaderH,
  },
  {
    id: 'rust-cli-cargo',
    path: 'crates/chronos-cli/Cargo.toml',
    title: 'Rust CLI Crate Manifest',
    language: 'toml',
    category: 'core',
    summary: 'Cargo manifest for the chronos-cli management binary.',
    content: cliCargoToml,
  },
  {
    id: 'rust-cli-main',
    path: 'crates/chronos-cli/src/main.rs',
    title: 'Rust Management CLI (chronos-cli)',
    language: 'rust',
    category: 'core',
    summary: 'Implements init, inspect, verify, replay, bisect, seal, and doctor subcommands.',
    content: cliMainRs,
  },
  {
    id: 'sbe-xml',
    path: 'schemas/hft_ledger_sbe.xml',
    title: 'FIX SBE Schema Specification',
    language: 'xml',
    category: 'core',
    summary: 'Canonical FIX Simple Binary Encoding XML schema defining fixed 32-byte root blocks.',
    content: sbeSchemaXml,
  },

  // CLIENTS & TESTS
  {
    id: 'client-rust-cargo',
    path: 'clients/rust/Cargo.toml',
    title: 'Rust Client SDK Manifest',
    language: 'toml',
    category: 'clients',
    summary: 'Rust client crate manifest under Apache-2.0.',
    content: clientRustCargoToml,
  },
  {
    id: 'client-rust',
    path: 'clients/rust/src/lib.rs',
    title: 'Rust Client SDK (Deterministic Time-Travel Cursor)',
    language: 'rust',
    category: 'clients',
    summary: 'Zero-copy ReplayCursor & checkpoint track manager for Rust strategies.',
    content: clientRustLibRs,
  },
  {
    id: 'test-rust-client',
    path: 'clients/rust/tests/client_test.rs',
    title: 'Rust Client Cursor Test Suite',
    language: 'rust',
    category: 'tests',
    summary: 'Tests forward and backward seek consistency on ReplayCursor.',
    content: clientRustTestRs,
  },
  {
    id: 'test-rust',
    path: 'crates/ledger-core/tests/deterministic_replay_test.rs',
    title: 'Rust Core Integration & Bisection Test Suite',
    language: 'rust',
    category: 'tests',
    summary: 'Verifies mmap append, CRC32C bit-flip isolation, deterministic hashing, and ddmin bisection.',
    content: ledgerCoreTestRs,
  },
  {
    id: 'rust-bench',
    path: 'crates/ledger-core/benches/sbe_throughput.rs',
    title: 'Rust Criterion Latency & Throughput Benchmark',
    language: 'rust',
    category: 'tests',
    summary: 'Measures nanoseconds-per-frame append and zero-copy mmap replay throughput.',
    content: ledgerCoreBenchRs,
  },
  {
    id: 'client-cpp',
    path: 'clients/cpp/include/chronos_ledger.hpp',
    title: 'C++23 Header-Only Zero-Copy Client',
    language: 'cpp',
    category: 'clients',
    summary: 'C++23 RAII mmap client using std::span and MAP_POPULATE.',
    content: clientCppHpp,
  },
  {
    id: 'test-cpp',
    path: 'clients/cpp/tests/test_chronos_ledger.cpp',
    title: 'C++23 Verification Test',
    language: 'cpp',
    category: 'tests',
    summary: 'Validates 64-byte alignment static_asserts and zero-copy range replay.',
    content: clientCppTest,
  },
  {
    id: 'client-python',
    path: 'clients/python/chronos_ledger/__init__.py',
    title: 'Python 3.12+ Zero-Copy Memoryview Client',
    language: 'python',
    category: 'clients',
    summary: 'Zero-copy Python mmap + memoryview reader for quant research.',
    content: clientPyInit,
  },
  {
    id: 'test-python',
    path: 'clients/python/tests/test_replay.py',
    title: 'Python Pytest Zero-Copy Suite',
    language: 'python',
    category: 'tests',
    summary: 'Tests struct alignment, memoryview slicing, and bounds checking.',
    content: clientPyTest,
  },
  {
    id: 'client-go-mod',
    path: 'clients/go/go.mod',
    title: 'Go Module Manifest',
    language: 'text',
    category: 'clients',
    summary: 'Go 1.23 module definition for chronosledger.',
    content: clientGoMod,
  },
  {
    id: 'client-go',
    path: 'clients/go/chronosledger/ledger.go',
    title: 'Go 1.23+ Segment Shipper & Reader Client',
    language: 'go',
    category: 'clients',
    summary: 'Zero-allocation syscall.Mmap reader for replay orchestrators.',
    content: clientGoLedger,
  },
  {
    id: 'test-go',
    path: 'clients/go/chronosledger/ledger_test.go',
    title: 'Go Test Suite',
    language: 'go',
    category: 'tests',
    summary: 'Verifies mmap segment decoding and zero-allocation frame reads.',
    content: clientGoTest,
  },
  {
    id: 'client-java',
    path: 'clients/java/src/main/java/io/chronos/LedgerReader.java',
    title: 'Java 21+ Off-Heap MemorySegment Client',
    language: 'java',
    category: 'clients',
    summary: 'Zero-GC off-heap MemorySegment reader using Project Panama FFM API.',
    content: clientJavaReader,
  },
  {
    id: 'test-java',
    path: 'clients/java/src/test/java/io/chronos/LedgerReaderTest.java',
    title: 'Java 21 JUnit 5 FFM Test',
    language: 'java',
    category: 'tests',
    summary: 'Validates MemorySegment little-endian off-heap reads across mapped SBE frames.',
    content: clientJavaTest,
  },

  // DOCUMENTATION & BUILD
  {
    id: 'root-makefile',
    path: 'Makefile',
    title: 'Root Build, Test & Verification Makefile',
    language: 'makefile',
    category: 'docs',
    summary: 'Single-command build targets for setup, hooks, release build, CLI install, tests, and Miri.',
    content: makefileRaw,
  },
  {
    id: 'doc-arch',
    path: 'docs/ARCHITECTURE.md',
    title: 'Architecture & Deterministic Replay Specification',
    language: 'markdown',
    category: 'docs',
    summary: 'Deep dive into PCAP replacement, 64B cache-line segments, and deterministic replay rules.',
    content: docArchMd,
  },
  {
    id: 'doc-setup-build',
    path: 'docs/SETUP_AND_BUILD.md',
    title: 'Setup, Build & Production Deployment Guide',
    language: 'markdown',
    category: 'docs',
    summary: 'Complete setup walkthrough for Linux production hosts, Rust build flags, and hugepage tuning.',
    content: docSetupMd,
  },
  {
    id: 'doc-runbook',
    path: 'docs/INCIDENT_REPLAY_RUNBOOK.md',
    title: 'Production Incident Replay Runbook',
    language: 'markdown',
    category: 'docs',
    summary: 'Step-by-step runbook for sealing, bisecting, and regressing production panics.',
    content: docRunbookMd,
  },
  {
    id: 'doc-adr-001',
    path: 'docs/adr/ADR-001-rust-mmap-sbe.md',
    title: 'ADR-001: Rust Zero-Copy Memory-Mapped SBE Store',
    language: 'markdown',
    category: 'docs',
    summary: 'Architecture Decision Record documenting Rust core + C11 ABI choice.',
    content: docAdr001Md,
  },

  // GIT HOOKS & GITHUB PIPELINES
  {
    id: 'hook-pre-commit',
    path: '.githooks/pre-commit',
    title: 'Git Hook: pre-commit (Fmt, Clippy, Apache-2.0 SPDX)',
    language: 'bash',
    category: 'hooks',
    summary: 'Enforces rustfmt, Clippy pedantic, and SPDX headers on staged commits.',
    content: hookPreCommit,
  },
  {
    id: 'hook-pre-push',
    path: '.githooks/pre-push',
    title: 'Git Hook: pre-push (Tests, Bench & cargo-deny)',
    language: 'bash',
    category: 'hooks',
    summary: 'Runs workspace tests, benchmark compile checks, and Apache-2.0 license audits.',
    content: hookPrePush,
  },
  {
    id: 'hook-installer',
    path: 'scripts/install-hooks.sh',
    title: 'Git Hooks Setup Script',
    language: 'bash',
    category: 'hooks',
    summary: 'Configures core.hooksPath to .githooks.',
    content: hookInstaller,
  },
  {
    id: 'gh-ci-core',
    path: '.github/workflows/ci-core-rust.yml',
    title: 'GitHub Action: Core Rust CI, Miri, ASan & License Gate',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Runs rustfmt, Clippy, tests, bench compile, Miri UB check, ASan, cargo-deny, and shellcheck.',
    content: ghCiCore,
  },
  {
    id: 'gh-ci-clients',
    path: '.github/workflows/ci-clients-matrix.yml',
    title: 'GitHub Action: Polyglot Client Matrix (C++23 / Python / Go / Java)',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Automated cross-language ABI tests across C++23, Python 3.12, Go 1.23, and Java 21.',
    content: ghCiClients,
  },
  {
    id: 'gh-release',
    path: '.github/workflows/release.yml',
    title: 'GitHub Action: Multi-Arch Build & Versioned Release Pipeline',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Builds Linux x86_64/arm64 + macOS tarballs, SHA256 checksums, CycloneDX SBOM, SLSA L3 attestations, GitHub Releases, and crates.io publish.',
    content: ghRelease,
  },
  {
    id: 'gh-codeowners',
    path: '.github/CODEOWNERS',
    title: 'Community CODEOWNERS',
    language: 'text',
    category: 'playbooks',
    summary: 'Community maintainer review gates for core wire format, schemas, and workflows.',
    content: ghCodeowners,
  },
  {
    id: 'gh-pr-template',
    path: '.github/PULL_REQUEST_TEMPLATE.md',
    title: 'Pull Request Checklist Template',
    language: 'markdown',
    category: 'playbooks',
    summary: 'DCO sign-off, SPDX, hooks, and safety checklist for community PRs.',
    content: ghPrTemplate,
  },
  {
    id: 'gh-issue-bug',
    path: '.github/ISSUE_TEMPLATE/bug_report.md',
    title: 'Bug Report Issue Template',
    language: 'markdown',
    category: 'playbooks',
    summary: 'Standard bug report template capturing OS, Rust version, and expected vs observed state hash.',
    content: ghIssueBug,
  },
  {
    id: 'gh-issue-rfc',
    path: '.github/ISSUE_TEMPLATE/feature_rfc.md',
    title: 'Community RFC Issue Template',
    language: 'markdown',
    category: 'playbooks',
    summary: 'Structured RFC template for community wire-format and architecture proposals.',
    content: ghIssueRfc,
  },
];
