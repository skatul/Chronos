// SPDX-License-Identifier: Apache-2.0
use criterion::{BenchmarkId, Criterion, Throughput, black_box, criterion_group, criterion_main};
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use tempfile::NamedTempFile;

fn bench_append_and_replay(c: &mut Criterion) {
    let mut group = c.benchmark_group("chronos_sbe_mmap");
    let count: u64 = 100_000;
    group.throughput(Throughput::Elements(count));

    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    {
        let mut writer = MmapLedgerWriter::create(&path, count).unwrap();
        for seq in 0..count {
            writer
                .append(
                    1_765_428_600_000_000_000 + seq * 100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: 1_384_800 + (seq as i64 % 16) * 100,
                        qty: 500,
                        side: (seq % 2) as u8,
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

    let reader = MmapLedgerReader::open(&path).unwrap();
    group.bench_with_input(BenchmarkId::new("zero_copy_replay", count), &count, |b, &n| {
        b.iter(|| {
            let mut acc = 0i64;
            reader
                .replay_zero_copy(n, |frame| {
                    acc = acc.wrapping_add(frame.payload.price_mantissa);
                })
                .unwrap();
            black_box(acc)
        });
    });

    group.finish();
}

criterion_group!(benches, bench_append_and_replay);
criterion_main!(benches);
