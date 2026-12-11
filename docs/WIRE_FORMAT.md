# Chronos — Wire Format & SBE Binary Specification

**Version**: `CHRNSBE1` (SBE Schema ID `1`, Version `3`) · **License**: [Apache License 2.0](../LICENSE)

Chronos segments (`.seg`) are fixed-stride, little-endian, 64-byte aligned binary files designed for direct POSIX `mmap` access across Rust, C11, C++23, Python, Go, and Java 21 without heap deserialization.

---

## 1. Segment File Layout

```text
Byte Offset
0x0000 ┌──────────────────────────────────────────────────────────────┐
       │ 64-Byte Segment Superblock (CHRNSBE1)                        │
0x0040 ├──────────────────────────────────────────────────────────────┤
       │ 64-Byte LedgerFrame #1 (Sequence 1)                          │
0x0080 ├──────────────────────────────────────────────────────────────┤
       │ 64-Byte LedgerFrame #2 (Sequence 2)                          │
0x00C0 ├──────────────────────────────────────────────────────────────┤
       │ ... up to capacity_frames * 64 bytes                         │
       └──────────────────────────────────────────────────────────────┘
```

### Segment Superblock (Offset `0x00..0x40`, 64 Bytes)

| Offset | Size | Field | Type | Semantics |
| :--- | :--- | :--- | :--- | :--- |
| `0` | 8 | `magic` | `[u8; 8]` | ASCII `"CHRNSBE1"` |
| `8` | 8 | `capacity_frames` | `u64` (LE) | Pre-allocated frame capacity |
| `16` | 8 | `write_seq` | `AtomicU64` (LE) | Highest published `1`-based sequence (`0` = empty) |
| `24` | 40 | `_pad` | `[u8; 40]` | Zero-initialized reserved superblock padding |

Total expected file length in bytes: `64 + capacity_frames * 64`. Readers reject files smaller than 64 bytes, invalid magic headers, or files truncated below `64 + capacity_frames * 64`.

---

## 2. `LedgerFrame` Binary Layout (64 Bytes, `align(64)`)

Every record fits in a single 64-byte L1 cache line (`size_of::<LedgerFrame>() == 64`, `align_of::<LedgerFrame>() == 64`).

| Offset | Size | Field | Type | Description |
| :--- | :--- | :--- | :--- | :--- |
| `0` | 8 | `seq_num` | `u64` (LE) | `1`-based monotonic frame sequence |
| `8` | 8 | `ingest_ns` | `u64` (LE) | Deterministic nanosecond timestamp |
| `16` | 4 | `crc32c` | `u32` (LE) | Castagnoli CRC32C checksum (see §3) |
| `20` | 2 | `frame_flags` | `u16` (LE) | Bitflags (excluded from CRC) |
| `22` | 2 | `reserved` | `u16` (LE) | Reserved (`0`, excluded from CRC) |
| `24` | 2 | `sbe_header.block_length` | `u16` (LE) | Fixed SBE block length (`32`) |
| `26` | 2 | `sbe_header.template_id` | `u16` (LE) | SBE template ID (`46`, `99`, `100`, `201`) |
| `28` | 2 | `sbe_header.schema_id` | `u16` (LE) | SBE schema ID (`1`) |
| `30` | 2 | `sbe_header.version` | `u16` (LE) | SBE schema version (`3`) |
| `32` | 8 | `payload.price_mantissa` | `i64` (LE) | Fixed-point price mantissa (or spread on panic) |
| `40` | 4 | `payload.qty` | `i32` (LE) | Quantity (or net inventory on panic) |
| `44` | 1 | `payload.side` | `u8` | `0 = BID`, `1 = ASK` (or `PanicCode` on `201`) |
| `45` | 1 | `payload.action_or_type` | `u8` | Update action (`2 = Delete`), `ExecType` (`1/2 = Fill`), etc. |
| `46` | 2 | `payload.venue_id` | `u16` (LE) | Venue identifier |
| `48` | 8 | `payload.ref_id` | `u64` (LE) | Exchange timestamp / `clOrdId` / trigger sequence |
| `56` | 4 | `payload.aux_a` | `i32` (LE) | Instrument ID for template `46`; template-specific for other messages |
| `60` | 4 | `payload.aux_b` | `i32` (LE) | Level / strategy / latency / state hash low bits |

Canonical XML definition lives in [`schemas/hft_ledger_sbe.xml`](../schemas/hft_ledger_sbe.xml).

For template `46`, `payload.aux_a` is the schema's `symbolId` field at offset 24. This reuses the existing 32-byte fixed block and does not change the segment format or schema version. The field remains template-specific for other messages.

---

## 3. Castagnoli CRC32C Integrity Range

To allow mutable post-write metadata (`frame_flags` / `reserved`) without breaking hardware checksums, `crc32c` covers:

1. Bytes **`[0..16]`** (`seq_num` + `ingest_ns`), followed immediately by
2. Bytes **`[24..64]`** (`sbe_header` + `payload`).

Bytes **`[16..24]`** (`crc32c`, `frame_flags`, `reserved`) are excluded. Polynomial: reflected Castagnoli (`0x82F63B78`).

---

## 4. SBE Templates

| `template_id` | Name | Replay State Effect |
| :--- | :--- | :--- |
| `46` | `MarketDataIncrementalRefresh` | Uses `payload.aux_a` as `instrument_id` and `payload.venue_id` as `venue_id`; updates that `(instrument_id, venue_id)` book and checks crossed BBO within that book only. Deletes a level if `action_or_type == 2` or `qty <= 0`. |
| `99` | `NewOrderSingle` | Recorded on timeline for causal ordering & bisection (`seq_num`, `ingest_ns`). |
| `100` | `ExecutionReport` | On `action_or_type == 1` or `2` (Partial/Fill), adjusts `net_position` and `cash_mantissa`, then checks `abs(net_position) <= max_inventory`. |
| `201` | `StrategyPanicEvent` | Immediately marks `ReplayState::panicked = true` with `PanicCode` from `payload.side`. |

---

## 5. Single-Writer / Multi-Reader Memory Ordering

1. **Writer** writes all 64 bytes of `LedgerFrame #seq` to `offset = 64 + (seq - 1) * 64`.
2. **Writer** executes `write_seq.store(seq, Ordering::Release)` (or publishes `last_seq` once at the end of `append_batch`).
3. **Readers** execute `committed = write_seq.load(Ordering::Acquire).min(capacity_frames)` and only read frames in `1..=committed`.
4. Readers always validate `crc32c` on untrusted or active segments before applying state transitions.

## 6. Rolling Segment Sets

`MmapLedgerRotatingWriter` writes numbered files such as `chronos-0001.seg` and `chronos-0002.seg`, rotating at the configured per-segment capacity. It resumes the last partial segment and refuses to overwrite an existing segment. `MmapLedgerSetReader::open_rolling` reads these files in numeric order and exposes one logical 1-based sequence across segment boundaries; replay and ddmin operate on that logical sequence. Segment capacity is fixed per rolling set.

The directory is chosen by the caller. Use a persistent workspace or mounted durable volume rather than an ephemeral directory such as `/tmp`; cloud-container rebuilds still require exporting/replicating files to durable object storage.
