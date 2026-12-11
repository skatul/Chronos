// SPDX-License-Identifier: Apache-2.0
use criterion::{
    BatchSize, BenchmarkId, Criterion, Throughput, black_box, criterion_group, criterion_main,
};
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
                    ingest_ns(seq),
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    payload(seq),
                    0,
                )
                .unwrap();
        }
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    group.bench_with_input(
        BenchmarkId::new("zero_copy_replay", count),
        &count,
        |b, &n| {
            b.iter(|| {
                let mut acc = 0i64;
                reader
                    .replay_zero_copy(n, |frame| {
                        acc = acc.wrapping_add(frame.payload.price_mantissa);
                    })
                    .unwrap();
                black_box(acc)
            });
        },
    );

    group.finish();
}

fn bench_warmed_append(c: &mut Criterion) {
    c.bench_function("chronos_sbe_mmap/append_one_warmed_no_fsync", |b| {
        b.iter_batched(
            || {
                let tmp = NamedTempFile::new().expect("temp segment");
                let mut writer = MmapLedgerWriter::create(tmp.path(), 1024).unwrap();
                for seq in 0..64 {
                    writer
                        .append(
                            ingest_ns(seq),
                            SbeTemplateId::MarketDataIncrementalRefresh,
                            payload(seq),
                            0,
                        )
                        .unwrap();
                }
                (tmp, writer)
            },
            |(tmp, mut writer)| {
                black_box(
                    writer
                        .append(
                            ingest_ns(64),
                            SbeTemplateId::MarketDataIncrementalRefresh,
                            payload(64),
                            0,
                        )
                        .unwrap(),
                );
                (tmp, writer)
            },
            BatchSize::SmallInput,
        )
    });
}

fn ingest_ns(seq: u64) -> u64 {
    1_765_428_600_000_000_000 + seq * 100
}

fn payload(seq: u64) -> SbeFixedPayload {
    SbeFixedPayload {
        price_mantissa: 1_384_800 + (seq as i64 % 16) * 100,
        qty: 500,
        side: (seq % 2) as u8,
        action_or_type: 0,
        venue_id: 1,
        ref_id: seq,
        aux_a: 1001,
        aux_b: 0,
    }
}

criterion_group!(benches, bench_append_and_replay, bench_warmed_append);
criterion_main!(benches);
