# Chronos Ledger — Deterministic Replay Architecture

**License**: [Apache License 2.0](../LICENSE)

## 1. Problem: Why Raw UDP PCAPs Fail Production Post-Mortems
Standard HFT systems capture raw UDP multicast packets via `tcpdump` / `solar_capture` PCAP files. When a strategy panics in production:
1. **Unstructured & Slow**: Replaying 100 GB of raw PCAP requires re-parsing Ethernet/IP/UDP headers and venue framing before touching strategy logic.
2. **State Separation**: Market data packets live in PCAPs while internal order state, risk checks, and timer ticks live in text logs—destroying exact causality.
3. **Non-Determinism**: Wall-clock syscalls (`clock_gettime`), thread scheduling jitter, and unordered NIC rings make it impossible to reproduce race conditions bit-for-bit.

## 2. Solution: Append-Only, Zero-Copy Memory-Mapped Tracks
Chronos Ledger replaces unstructured PCAP + text logs with a **unified, single-writer, multi-reader memory-mapped binary log** implemented in Rust:
- **64-Byte Cache-Line Aligned Frames**: Every event (`MarketData`, `NewOrderSingle`, `ExecutionReport`, `StrategyPanicEvent`) occupies an exact multiple of 64 bytes (`#[repr(C, align(64))]`). No deserialization, no heap allocation, no pointer chasing.
- **Unified Causal Stream**: Market data, strategy order emissions, fills, and invariant violations are serialized onto the same monotonic `seq_num` + `ingest_ns` timeline.
- **OS Page Cache Sharing**: Production writers append via `MAP_SHARED` with release memory fences (`std::sync::atomic::fence(Ordering::Release)`). Sidecar archivers and replay debuggers read directly out of the kernel page cache with zero copies.

## 3. Five Rules for Bit-for-Bit Deterministic Replay
1. **Virtual Clock Injection**: Strategies never call `Instant::now()` or `clock_gettime()`. All time queries read `frame.ingest_ns` from the current SBE frame.
2. **Seeded PRNG Only**: Any randomized jitter/tie-breaking reads from a deterministic ChaCha20 PRNG seeded by `segment_uuid ^ seq_num`.
3. **Single-Threaded Track Pinning**: Deterministic state machines execute on a pinned core with no background thread mutation.
4. **CRC32C Hardware Integrity**: Castagnoli CRC32C detects silent NIC/DMA/disk bit-flips prior to state application.
5. **Canonical FNV-1a State Hashing**: Every frame produces a 64-bit state digest across sorted order book levels, inventory, and cash—proving replay equivalence across machines.
