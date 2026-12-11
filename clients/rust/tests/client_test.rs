// SPDX-License-Identifier: Apache-2.0
use chronos_client::ReplayCursor;
use ledger_core::mmap_log::MmapLedgerWriter;
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use tempfile::NamedTempFile;

#[test]
fn test_replay_cursor_forward_backward_and_timestamp_seek() {
    let tmp = NamedTempFile::new().unwrap();
    {
        let mut writer = MmapLedgerWriter::create(tmp.path(), 32).unwrap();
        for seq in 1..=10u64 {
            writer
                .append(
                    1_765_428_600_000_000_000 + seq * 100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: 1_384_800 + seq as i64 * 100,
                        qty: 100 * seq as i32,
                        side: 0,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: seq,
                        aux_a: 1001,
                        aux_b: 0,
                    },
                    0,
                )
                .unwrap();
        }
        writer.flush_sync().unwrap();
    }

    let mut cursor = ReplayCursor::open(tmp.path(), 4).unwrap();
    let s0 = cursor.seek_sequence(0).unwrap();
    assert_eq!(s0.seq_num, 0);

    let s5_forward = cursor.seek_sequence(5).unwrap();
    let _s10 = cursor.seek_sequence(10).unwrap();
    let s5_backward = cursor.seek_sequence(5).unwrap();
    assert_eq!(s5_forward, s5_backward);

    let ts_hit = cursor
        .seek_timestamp_ns(1_765_428_600_000_000_450)
        .unwrap()
        .expect("timestamp should match seq 5");
    assert_eq!(ts_hit, s5_forward);
}
