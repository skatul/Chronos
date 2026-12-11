// SPDX-License-Identifier: Apache-2.0
//! 30-second runnable quickstart demonstrating append_batch, O(log N) nanosecond
//! timestamp seek, deterministic L2 replay, and ddmin causal panic bisection.

use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::replay::{bisect_panic_cause, replay_range};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let seg_path = std::env::temp_dir().join("chronos_quickstart.seg");
    let total_frames = 10_000u64;
    let base_ns = 1_765_428_600_000_000_000u64;

    let mut entries = Vec::with_capacity(usize::try_from(total_frames)?);
    for seq in 1..=total_frames {
        let level = i64::try_from(seq % 16).unwrap_or(0);
        // Normal bids: $138.00..$138.15; normal asks: $139.00..$139.15
        // Fault trigger: seq 5_100 places an aggressive bid at $138.95,
        // and seq 7_502 posts a crossing ask at $138.80 -> Crossed BBO panic.
        let (side, price_mantissa) = match seq {
            5_100 => (0u8, 1_389_500),
            7_502 => (1u8, 1_388_000),
            _ if seq % 2 == 0 => (0u8, 1_380_000 + level * 100),
            _ => (1u8, 1_390_000 + level * 100),
        };
        entries.push((
            base_ns + seq * 1_000,
            SbeTemplateId::MarketDataIncrementalRefresh,
            SbeFixedPayload {
                price_mantissa,
                qty: 250,
                side,
                action_or_type: 0,
                venue_id: 1,
                ref_id: seq,
                aux_a: 1001,
                aux_b: 0,
            },
            0u16,
        ));
    }

    let mut writer = MmapLedgerWriter::create(&seg_path, total_frames)?;
    writer.append_batch(&entries)?;
    writer.flush_sync()?;
    drop(writer);

    let reader = MmapLedgerReader::open(&seg_path)?;
    let verified = reader.verify_all()?;
    let target_ns = base_ns + 7_502 * 1_000 - 500;
    let seek_seq = reader.find_seq_at_or_after_ns(target_ns)?;
    let replay_state = replay_range(&reader, 1, verified, 10_000)?;
    let report = bisect_panic_cause(&reader, 10_000)?;

    println!("Chronos Quickstart Segment: {}", seg_path.display());
    println!("  Verified frames  : {verified} (Castagnoli CRC32C OK)");
    println!("  O(log N) seek    : ts={target_ns} ns -> seq #{seek_seq:?}");
    println!(
        "  Full replay      : panicked={} ({:?}) at seq #{} · digest=0x{:016x}",
        replay_state.panicked,
        replay_state.panic_code,
        replay_state.seq_num,
        replay_state.state_hash
    );
    println!(
        "  ddmin bisection  : {} frames -> {:?} ({} replay checks · digest=0x{:016x})",
        report.total_frames, report.minimal_seqs, report.iterations, report.reproduced_hash
    );
    println!();
    println!("Inspect further with chronos-cli:");
    println!(
        "  cargo run -p chronos-cli -- inspect --segment {}",
        seg_path.display()
    );
    println!(
        "  cargo run -p chronos-cli -- bisect  --segment {}",
        seg_path.display()
    );

    Ok(())
}
