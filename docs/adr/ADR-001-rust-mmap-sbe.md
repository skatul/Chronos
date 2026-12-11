# ADR-001: Rust Zero-Copy Memory-Mapped SBE Event Store

- **Status**: Accepted
- **License**: Apache-2.0
- **Context**: Production strategy panics cannot be reproduced deterministically from raw UDP PCAPs.
- **Decision**: Standardize on a Rust 2024 core engine (`ledger-core`) with 64-byte `#[repr(C, align(64))]` SBE frames over POSIX `mmap`, Castagnoli CRC32C framing, delta-debugging (`ddmin`) bisection, `cargo-deny` Apache-2.0 supply-chain gating, and a frozen C11 ABI serving C++23, Python 3.12, Go 1.23, and Java 21 FFM clients.
- **Consequences**: Sub-150 ns append/replay latency with zero GC jitter, Miri UB checks in CI, and permissive community adoption.
