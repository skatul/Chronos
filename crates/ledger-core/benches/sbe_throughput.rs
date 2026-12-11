// SPDX-License-Identifier: Apache-2.0
use criterion::{BatchSize, BenchmarkId, Criterion, Throughput, criterion_group, criterion_main};
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::replay::{bisect_panic_cause, replay_range};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use std::hint::black_box;
use tempfile::NamedTempFile;

const SEGMENT_FRAME_COUNTS: [u64; 5] = [1_000, 10_000, 100_000, 1_000_000, 2_000_000];

#[inline]
fn ingest_ns(seq: u64) -> u64 {
    1_765_428_600_000_000_000 + seq * 100
}

#[inline]
fn market_payload(seq: u64, depth: u64) -> SbeFixedPayload {
    let side = (seq % 2) as u8;
    let level = i64::try_from(seq % depth.max(1)).unwrap_or(0);
    let price_mantissa = if side == 0 {
        1_380_000 + level * 10
    } else {
        1_400_000 + level * 10
    };
    SbeFixedPayload {
        price_mantissa,
        qty: 100 + i32::try_from(seq % 900).unwrap_or(0),
        side,
        action_or_type: 0,
        venue_id: 1,
        ref_id: seq,
        aux_a: 1001,
        aux_b: 0,
    }
}

fn build_populated_segment(count: u64, depth: u64) -> (NamedTempFile, MmapLedgerReader) {
    let tmp = NamedTempFile::new().expect("temp segment");
    let mut writer = MmapLedgerWriter::create(tmp.path(), count).expect("create segment");

    let chunk_size = 65_536u64;
    let mut seq = 1u64;
    while seq <= count {
        let end = (seq + chunk_size - 1).min(count);
        let batch: Vec<_> = (seq..=end)
            .map(|s| {
                (
                    ingest_ns(s),
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    market_payload(s, depth),
                    0,
                )
            })
            .collect();
        writer.append_batch(&batch).expect("append batch");
        seq = end + 1;
    }
    writer.flush_sync().expect("flush segment");
    let reader = MmapLedgerReader::open(tmp.path()).expect("open reader");
    (tmp, reader)
}

fn bench_replay_varied_sizes(c: &mut Criterion) {
    let mut group = c.benchmark_group("chronos_zero_copy_replay_varied_sizes");
    group.sample_size(20);

    for &count in &SEGMENT_FRAME_COUNTS {
        let (_tmp, reader) = build_populated_segment(count, 64);
        group.throughput(Throughput::Elements(count));

        group.bench_with_input(BenchmarkId::new("crc_verified", count), &count, |b, &n| {
            b.iter(|| {
                let mut acc = 0i64;
                reader
                    .replay_zero_copy(n, |frame| {
                        acc = acc.wrapping_add(frame.payload.price_mantissa);
                    })
                    .expect("zero-copy crc replay");
                black_box(acc)
            });
        });

        group.bench_with_input(
            BenchmarkId::new("unchecked_slice", count),
            &count,
            |b, &n| {
                b.iter(|| {
                    let mut acc = 0i64;
                    reader
                        .replay_zero_copy_unchecked(n, |frame| {
                            acc = acc.wrapping_add(frame.payload.price_mantissa);
                        })
                        .expect("zero-copy unchecked replay");
                    black_box(acc)
                });
            },
        );
    }

    group.finish();
}

fn bench_append_varied_volumes(c: &mut Criterion) {
    let mut group = c.benchmark_group("chronos_append_varied_volumes");
    group.sample_size(20);

    for &batch_count in &[1_000u64, 10_000, 100_000] {
        let entries: Vec<_> = (1..=batch_count)
            .map(|s| {
                (
                    ingest_ns(s),
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    market_payload(s, 32),
                    0,
                )
            })
            .collect();

        group.throughput(Throughput::Elements(batch_count));
        group.bench_with_input(
            BenchmarkId::new("batch_append", batch_count),
            &batch_count,
            |b, &n| {
                b.iter_batched(
                    || {
                        let tmp = NamedTempFile::new().expect("temp segment");
                        let writer =
                            MmapLedgerWriter::create(tmp.path(), n).expect("create segment");
                        (tmp, writer)
                    },
                    |(tmp, mut writer)| {
                        black_box(writer.append_batch(&entries).expect("append batch"));
                        (tmp, writer)
                    },
                    BatchSize::SmallInput,
                );
            },
        );
    }

    group.throughput(Throughput::Elements(1));
    group.bench_function("append_one_warmed_no_fsync", |b| {
        b.iter_batched(
            || {
                let tmp = NamedTempFile::new().expect("temp segment");
                let mut writer = MmapLedgerWriter::create(tmp.path(), 1024).expect("create");
                for seq in 1..=64u64 {
                    writer
                        .append(
                            ingest_ns(seq),
                            SbeTemplateId::MarketDataIncrementalRefresh,
                            market_payload(seq, 16),
                            0,
                        )
                        .expect("warmup append");
                }
                (tmp, writer)
            },
            |(tmp, mut writer)| {
                black_box(
                    writer
                        .append(
                            ingest_ns(65),
                            SbeTemplateId::MarketDataIncrementalRefresh,
                            market_payload(65, 16),
                            0,
                        )
                        .expect("single append"),
                );
                (tmp, writer)
            },
            BatchSize::SmallInput,
        );
    });

    group.finish();
}

fn bench_orderbook_replay_varied_depths(c: &mut Criterion) {
    let mut group = c.benchmark_group("chronos_orderbook_replay_100k");
    group.sample_size(15);
    let count = 100_000u64;
    group.throughput(Throughput::Elements(count));

    for &depth in &[10u64, 100, 1_000] {
        let (_tmp, reader) = build_populated_segment(count, depth);
        group.bench_with_input(BenchmarkId::new("book_levels", depth), &depth, |b, _| {
            b.iter(|| {
                let state = replay_range(&reader, 1, count, 100_000).expect("deterministic replay");
                black_box(state.state_hash)
            });
        });
    }

    group.finish();
}

fn bench_timestamp_seek_and_bisect(c: &mut Criterion) {
    let mut seek_group = c.benchmark_group("chronos_timestamp_seek_log_n");
    for &count in &[1_000u64, 100_000, 1_000_000] {
        let (_tmp, reader) = build_populated_segment(count, 32);
        let target_ns = ingest_ns((count * 7) / 10) - 10;
        seek_group.throughput(Throughput::Elements(1));
        seek_group.bench_with_input(BenchmarkId::new("frames", count), &count, |b, _| {
            b.iter(|| black_box(reader.find_seq_at_or_after_ns(target_ns).expect("seek")));
        });
    }
    seek_group.finish();

    let mut bisect_group = c.benchmark_group("chronos_ddmin_bisect_varied_volume");
    bisect_group.sample_size(10);
    for &count in &[1_000u64, 10_000, 100_000] {
        let tmp = NamedTempFile::new().expect("temp segment");
        let mut writer = MmapLedgerWriter::create(tmp.path(), count).expect("create");
        let mid = count / 2;
        for seq in 1..=count {
            let (side, px) = if seq == mid {
                (0u8, 1_395_000i64)
            } else if seq == mid + 17 {
                (1u8, 1_394_000i64)
            } else if seq % 2 == 0 {
                (0u8, 1_380_000 + i64::try_from(seq % 16).unwrap_or(0) * 10)
            } else {
                (1u8, 1_400_000 + i64::try_from(seq % 16).unwrap_or(0) * 10)
            };
            writer
                .append(
                    ingest_ns(seq),
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: px,
                        qty: 200,
                        side,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: seq,
                        aux_a: 0,
                        aux_b: 0,
                    },
                    0,
                )
                .expect("append bisect frame");
        }
        writer.flush_sync().expect("flush");
        let reader = MmapLedgerReader::open(tmp.path()).expect("open");

        bisect_group.throughput(Throughput::Elements(count));
        bisect_group.bench_with_input(BenchmarkId::new("frames", count), &count, |b, _| {
            b.iter(|| black_box(bisect_panic_cause(&reader, 100_000).expect("bisect")));
        });
    }
    bisect_group.finish();
}

criterion_group!(
    benches,
    bench_replay_varied_sizes,
    bench_append_varied_volumes,
    bench_orderbook_replay_varied_depths,
    bench_timestamp_seek_and_bisect
);
criterion_main!(benches);
