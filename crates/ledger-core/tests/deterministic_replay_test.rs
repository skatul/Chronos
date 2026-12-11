// SPDX-License-Identifier: Apache-2.0
use ledger_core::mmap_log::{
    LedgerError, MmapLedgerReader, MmapLedgerRotatingWriter, MmapLedgerSetReader, MmapLedgerWriter,
};
use ledger_core::replay::{PanicCode, bisect_panic_cause, replay_indices, replay_range};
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
    assert_eq!(reader.verify_all().unwrap(), 100);

    let seqs: Vec<u64> = (1..=100).collect();
    let run_a = replay_indices(&reader, &seqs, 1000).unwrap();
    let run_b = replay_range(&reader, 1, 100, 1000).unwrap();
    assert_eq!(run_a.state_hash, run_b.state_hash);
    assert!(!run_a.panicked);

    let mut zero_copy_count = 0u64;
    reader
        .replay_zero_copy(100, |_| {
            zero_copy_count += 1;
        })
        .unwrap();
    assert_eq!(zero_copy_count, 100);

    // Flip 1 bit in frame 42 on disk and verify deterministic CRC32C halt
    let mut bytes = std::fs::read(&path).unwrap();
    let corrupt_offset = 64 + 41 * 64 + 40;
    bytes[corrupt_offset] ^= 0x01;
    std::fs::write(&path, bytes).unwrap();

    let reader_corrupt = MmapLedgerReader::open(&path).unwrap();
    let err = reader_corrupt.frame_at(42).unwrap_err();
    assert!(matches!(err, LedgerError::CorruptFrame { seq: 42 }));
    assert!(matches!(
        reader_corrupt.verify_all().unwrap_err(),
        LedgerError::CorruptFrame { seq: 42 }
    ));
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
fn test_open_append_batch_timestamp_seek_and_high_volume_replay() {
    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();
    let total = 50_000u64;

    {
        let mut writer = MmapLedgerWriter::create(&path, total).unwrap();
        let batch: Vec<_> = (1..=25_000u64)
            .map(|seq| {
                (
                    1_765_428_600_000_000_000 + seq * 100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: if seq % 2 == 0 {
                            1_384_000 + (seq as i64 % 32) * 100
                        } else {
                            1_388_000 + (seq as i64 % 32) * 100
                        },
                        qty: 100 + (seq as i32 % 500),
                        side: (seq % 2) as u8,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: seq,
                        aux_a: 0,
                        aux_b: 0,
                    },
                    0,
                )
            })
            .collect();
        let published = writer.append_batch(&batch).unwrap();
        assert_eq!(published, Some((1, 25_000)));
        writer.flush_sync().unwrap();
    }

    {
        let mut resumed = MmapLedgerWriter::open_append(&path).unwrap();
        assert_eq!(resumed.next_seq(), 25_001);
        let batch: Vec<_> = (25_001..=total)
            .map(|seq| {
                (
                    1_765_428_600_000_000_000 + seq * 100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: if seq % 2 == 0 {
                            1_384_000 + (seq as i64 % 32) * 100
                        } else {
                            1_388_000 + (seq as i64 % 32) * 100
                        },
                        qty: 100 + (seq as i32 % 500),
                        side: (seq % 2) as u8,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: seq,
                        aux_a: 0,
                        aux_b: 0,
                    },
                    0,
                )
            })
            .collect();
        let published = resumed.append_batch(&batch).unwrap();
        assert_eq!(published, Some((25_001, total)));
        resumed.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    assert_eq!(reader.committed_seq(), total);
    assert_eq!(reader.verify_all().unwrap(), total);

    let target_ns = 1_765_428_600_000_000_000 + 37_500 * 100 - 25;
    assert_eq!(
        reader.find_seq_at_or_after_ns(target_ns).unwrap(),
        Some(37_500)
    );
    assert_eq!(
        reader
            .find_seq_at_or_after_ns(1_765_428_600_000_000_000 + total * 100 + 1)
            .unwrap(),
        None
    );

    let st1 = replay_range(&reader, 1, total, 10_000).unwrap();
    let st2 = replay_range(&reader, 1, total, 10_000).unwrap();
    assert_eq!(st1, st2);
    assert_eq!(st1.seq_num, total);
    assert!(!st1.panicked);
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

#[test]
fn test_replay_partitions_books_by_instrument_and_venue() {
    let mut state = ledger_core::replay::ReplayState::default();
    let frame = |seq, instrument_id, venue_id, side, price| {
        let mut frame = ledger_core::sbe::LedgerFrame::new(
            seq,
            seq,
            SbeTemplateId::MarketDataIncrementalRefresh,
            SbeFixedPayload {
                price_mantissa: price,
                qty: 100,
                side,
                action_or_type: 0,
                venue_id,
                ref_id: seq,
                aux_a: instrument_id,
                aux_b: 0,
            },
            0,
        );
        frame.crc32c = frame.compute_crc32c();
        frame
    };

    state.step(&frame(1, 1001, 1, 0, 100), 1000);
    state.step(&frame(2, 2002, 1, 1, 90), 1000);
    state.step(&frame(3, 1001, 2, 1, 90), 1000);
    assert!(!state.panicked);
    assert_eq!(state.books.len(), 3);

    state.step(&frame(4, 1001, 1, 1, 90), 1000);
    assert!(state.panicked);
    assert_eq!(state.panic_code, PanicCode::CrossedBookNegativeSpread);
    assert!(state.panic_reason.contains("instrument 1001 venue 1"));
}

#[test]
fn test_rotating_segments_resume_replay_and_ddmin_across_boundaries() {
    let directory = tempfile::tempdir().expect("segment directory");
    let payload = |seq, side, price| SbeFixedPayload {
        price_mantissa: price,
        qty: 100,
        side,
        action_or_type: 0,
        venue_id: 7,
        ref_id: seq,
        aux_a: 42,
        aux_b: 0,
    };
    let make_entry = |seq, side, price| {
        (
            1_765_428_600_000_000_000 + seq * 100,
            SbeTemplateId::MarketDataIncrementalRefresh,
            payload(seq, side, price),
            0,
        )
    };

    {
        let mut writer = MmapLedgerRotatingWriter::open(directory.path(), "chronos", 2).unwrap();
        assert_eq!(
            writer
                .append(
                    1_765_428_600_000_000_100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    payload(1, 0, 100),
                    0,
                )
                .unwrap(),
            1
        );
        assert_eq!(
            writer
                .append(
                    1_765_428_600_000_000_200,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    payload(2, 1, 110),
                    0,
                )
                .unwrap(),
            2
        );
        assert_eq!(
            writer
                .append(
                    1_765_428_600_000_000_300,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    payload(3, 1, 90),
                    0,
                )
                .unwrap(),
            3
        );
        writer.flush_sync().unwrap();
    }

    {
        let mut writer = MmapLedgerRotatingWriter::open(directory.path(), "chronos", 2).unwrap();
        assert_eq!(writer.committed_seq(), 3);
        assert_eq!(
            writer.current_path(),
            directory.path().join("chronos-0002.seg")
        );
        assert_eq!(
            writer
                .append_batch(&[
                    make_entry(4, 1, 120),
                    make_entry(5, 0, 80),
                    make_entry(6, 0, 70),
                ])
                .unwrap(),
            Some((4, 6))
        );
        assert_eq!(
            writer.current_path(),
            directory.path().join("chronos-0003.seg")
        );
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerSetReader::open_rolling(directory.path(), "chronos").unwrap();
    assert_eq!(reader.committed_seq(), 6);
    let state = replay_range(&reader, 1, 6, 1000).unwrap();
    assert!(state.panicked);
    assert_eq!(state.seq_num, 3);
    assert!(state.panic_reason.contains("seq #3"));

    let report = bisect_panic_cause(&reader, 1000).unwrap();
    assert_eq!(report.total_frames, 6);
    assert_eq!(report.minimal_seqs, vec![1, 3]);
}
