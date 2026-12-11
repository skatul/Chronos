// SPDX-License-Identifier: Apache-2.0
use ledger_core::mmap_log::{LedgerError, MmapLedgerReader, MmapLedgerWriter};
use ledger_core::replay::{PanicCode, bisect_panic_cause, replay_indices};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use tempfile::NamedTempFile;

#[test]
fn test_deterministic_zero_copy_replay_and_crc_fault() {
    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    {
        let mut writer = MmapLedgerWriter::create(&path, 1024).unwrap();
        for i in 1..=100u64 {
            writer
                .append(
                    1_765_428_600_000_000_000 + i * 150,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: if i % 2 == 0 {
                            1_384_000 + (i as i64 % 5) * 100
                        } else {
                            1_385_000 + (i as i64 % 5) * 100
                        },
                        qty: 500,
                        side: (i % 2) as u8,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: i,
                        aux_a: 1001,
                        aux_b: 0,
                    },
                    0,
                )
                .unwrap();
        }
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    assert_eq!(reader.committed_seq(), 100);

    let seqs: Vec<u64> = (1..=100).collect();
    let run_a = replay_indices(&reader, &seqs, 1000).unwrap();
    let run_b = replay_indices(&reader, &seqs, 1000).unwrap();
    assert_eq!(run_a.state_hash, run_b.state_hash);
    assert!(!run_a.panicked);

    // Flip 1 bit in frame 42 on disk and verify deterministic CRC32C halt
    let mut bytes = std::fs::read(&path).unwrap();
    let corrupt_offset = 64 + 41 * 64 + 40;
    bytes[corrupt_offset] ^= 0x01;
    std::fs::write(&path, bytes).unwrap();

    let reader_corrupt = MmapLedgerReader::open(&path).unwrap();
    let err = reader_corrupt.frame_at(42).unwrap_err();
    assert!(matches!(err, LedgerError::CorruptFrame { seq: 42 }));
}

#[test]
fn test_delta_debugging_bisects_crossed_book_panic() {
    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    {
        let mut writer = MmapLedgerWriter::create(&path, 64).unwrap();
        let mut ts = 1_765_428_600_000_000_000u64;
        let mut add_md = |side: u8, px: i64, qty: i32| {
            ts += 200;
            writer
                .append(
                    ts,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: px,
                        qty,
                        side,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: ts,
                        aux_a: 1001,
                        aux_b: 0,
                    },
                    0,
                )
                .unwrap();
        };

        add_md(0, 1_384_800, 600);
        add_md(0, 1_384_600, 1200);
        add_md(1, 1_385_300, 500);
        add_md(0, 1_385_200, 400); // Bid $138.52
        add_md(1, 1_384_800, 350); // Crossing Ask $138.48 -> Crossed book panic
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    let report = bisect_panic_cause(&reader, 1000).unwrap();
    assert_eq!(report.panic_code, PanicCode::CrossedBookNegativeSpread);
    assert_eq!(report.minimal_seqs, vec![4, 5]);
}

#[test]
fn test_reader_rejects_truncated_segment_and_oversized_capacity() {
    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    assert!(matches!(
        MmapLedgerWriter::create(&path, u64::MAX),
        Err(LedgerError::CapacityTooLarge(u64::MAX))
    ));

    let writer = MmapLedgerWriter::create(&path, 1).unwrap();
    writer.flush_sync().unwrap();
    drop(writer);
    std::fs::OpenOptions::new()
        .write(true)
        .open(&path)
        .unwrap()
        .set_len(64)
        .unwrap();

    assert!(matches!(
        MmapLedgerReader::open(&path),
        Err(LedgerError::TruncatedSegment {
            expected: 128,
            actual: 64
        })
    ));
}
