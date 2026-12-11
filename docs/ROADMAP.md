# Chronos Community Roadmap

Chronos is shaped openly by its contributors under [GOVERNANCE.md](../GOVERNANCE.md). Items labeled **`Good First Issue`** are self-contained entry points ideal for first-time PRs; items labeled **`RFC`** require an approved design proposal before merging.

---

## Current Milestone: `v1.1` — Ergonomics, Streaming & Multi-Language Parity

| Area | Initiative | Difficulty | Link / Location |
| :--- | :--- | :--- | :--- |
| **Core Engine (`ledger-core`)** | Rolling segment rotation & manifest index (`.idx`) | `RFC` | `crates/ledger-core/src/mmap_log.rs` |
| **Core Engine (`ledger-core`)** | Deterministic ChaCha20 PRNG seed helper (`segment_uuid ^ seq_num`) | `Good First Issue` | `crates/ledger-core/src/replay.rs` |
| **CLI (`chronos-cli`)** | `export --format jsonl/csv` for inspecting windows in Jupyter/Polars | `Good First Issue` | `crates/chronos-cli/src/main.rs` |
| **CLI (`chronos-cli`)** | `tail --follow` live ring-buffer watcher for staging/ops | `Help Wanted` | `crates/chronos-cli/src/main.rs` |
| **Python Client** | Optional PyPI packaging (`pyproject.toml`) + Polars/NumPy zero-copy buffer view | `Good First Issue` | `clients/python/` |
| **C++23 Client** | `CMakeLists.txt` package export + `find_seq_at_or_after_ns` binary search | `Good First Issue` | `clients/cpp/` |
| **Go Client** | `FindSeqAtOrAfterNs` binary search + `IterFrames` iterator (`iter.Seq`) | `Good First Issue` | `clients/go/chronosledger/` |
| **Java 21 Client** | Maven/Gradle `pom.xml` wrapper & JUnit runner for `LedgerReaderTest` | `Good First Issue` | `clients/java/` |
| **New SDKs** | Community readers for **Zig**, **C#/.NET (`MemoryMappedFile`)**, or **Julia** | `Help Wanted` | `clients/` |

---

## Future Horizon (`v1.2+`)

- **Wait-Free PCAP Importer**: CLI tool `chronos-cli import-pcap` converting legacy UDP captures into deterministic `CHRNSBE1` segments.
- **Linux `io_uring` Archival Shipper**: Asynchronous S3 / object-storage segment sealing without blocking the strategy writer thread.
- **Multi-Instrument Replay Combiner**: K-way timestamp merge iterator over multiple symbol `.seg` tracks (`aapl.seg`, `nvda.seg`, `es.seg`).
- **TUI Replay Debugger**: Terminal timeline inspector (`ratatui`) for interactive frame-by-frame stepping over SSH.

Want to claim an item or propose something new? Open an issue in [`.github/ISSUE_TEMPLATE`](../.github/ISSUE_TEMPLATE) and say hello!
