# Chronos — Deterministic Replay Architecture

**License**: [Apache License 2.0](../LICENSE) · **Binary Spec**: [`WIRE_FORMAT.md`](./WIRE_FORMAT.md)

## 1. Problem: Why Raw UDP PCAPs Fail Production Post-Mortems
Standard low-latency systems capture raw UDP multicast packets via `tcpdump` / `solar_capture` PCAP files. When a strategy panics in production:
1. **Unstructured & Slow**: Replaying 100 GB of raw PCAP requires re-parsing Ethernet/IP/UDP headers and venue framing before touching strategy logic.
2. **State Separation**: Market data packets live in PCAPs while internal order state, risk checks, and timer ticks live in text logs—destroying exact causality.
3. **Non-Determinism**: Wall-clock syscalls (`clock_gettime`), thread scheduling jitter, and unordered NIC rings make it impossible to reproduce race conditions bit-for-bit.

## 2. Solution: Append-Only, Zero-Copy Memory-Mapped Tracks
Chronos replaces unstructured PCAP + text logs with a **unified, single-writer, multi-reader memory-mapped binary log** implemented in Rust:

```text
  Writer Thread (Pinned Core)                  Reader / Replay / Bisector Processes
  ───────────────────────────                  ────────────────────────────────────
  frame = LedgerFrame::new(...)                committed = write_seq.load(Acquire)
  ptr::write(mmap_base + offset, frame)        slice: &[LedgerFrame] = frames_slice(1, committed)
  write_seq.store(seq, Release)  ────────────► partition_point(ingest_ns)  [O(log N) seek]
                                               frame.verify_crc()          [Castagnoli CRC32C]
                                               state.step_without_hash()   [Deterministic L2]
```

- **64-Byte Cache-Line Aligned Frames**: Every event (`MarketData`, `NewOrderSingle`, `ExecutionReport`, `StrategyPanicEvent`) occupies one exact 64-byte line (`#[repr(C, align(64))]`). No deserialization, no heap allocation, no pointer chasing.
- **Unified Causal Stream**: Market data, strategy order emissions, fills, and invariant violations are serialized onto the same monotonic `seq_num` + `ingest_ns` timeline.
- **OS Page Cache Sharing & Batching**: Production writers publish sequences using `Ordering::Release` atomic stores (`append` per frame or `append_batch` per burst), while sidecar archivers and replay engines read directly from contiguous `&[LedgerFrame]` slices mapped from the kernel page cache.

## 3. Five Rules for Bit-for-Bit Deterministic Replay
1. **Virtual Clock Injection**: Strategies never call `Instant::now()` or `clock_gettime()`. All time queries read `frame.ingest_ns` from the current SBE frame.
2. **Seeded PRNG Only**: Any randomized jitter/tie-breaking reads from a deterministic ChaCha20 PRNG seeded by `segment_uuid ^ seq_num`.
3. **Single-Threaded Track Pinning**: Deterministic state machines execute on a pinned core with no background thread mutation.
4. **CRC32C Hardware Integrity**: Castagnoli CRC32C detects silent NIC/DMA/disk bit-flips prior to state application.
5. **Instrument-Scoped Books**: Market-data `payload.aux_a` is the `instrument_id` (the existing schema `symbolId` slot), paired with `venue_id`. Replay maintains independent books for each pair and never compares BBOs across symbols or venues.
6. **Canonical FNV-1a State Hashing**: Deterministic replay runs compute an FNV-1a 64-bit state digest across sequence number, net inventory, `PanicCode`, and sorted instrument/venue books—proving bit-exact equivalence across architectures (`x86_64` and `aarch64`). For multi-frame passes (`replay_range` / `replay_indices`), Chronos evaluates `step_without_hash` in $O(\log M)$ per frame and executes `recompute_hash` once at completion, reducing batch replay complexity from $O(N \cdot M)$ to $O(N \log M + M)$.

## 4. Rolling Segment Sets

`MmapLedgerRotatingWriter` creates non-overwriting, capacity-bounded numbered segments and resumes the final partial segment after process restart. `MmapLedgerSetReader` concatenates an ordered set of segments into a logical sequence so replay and ddmin continue across local sequence resets. Storage durability remains the caller's responsibility: configure the rolling writer with a persistent workspace or mounted durable volume and export data when the container filesystem is ephemeral.

## 5. Automated Root-Cause Isolation (`ddmin`)
When an incident triggers `PanicCode::CrossedBookNegativeSpread`, `InventoryBreach`, `StaleCancelRace`, or `StrategyPanicEvent`, `bisect_panic_cause` executes **delta debugging (`ddmin`)** directly over mapped frames with reusable scratch buffers—typically shrinking millions of frames down to 2–12 causal trigger packets in milliseconds.
