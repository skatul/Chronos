// SPDX-License-Identifier: Apache-2.0
use clap::{Parser, Subcommand};
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::replay::{bisect_panic_cause, replay_range};
use std::path::PathBuf;
use std::process::ExitCode;

#[derive(Parser)]
#[command(
    name = "chronos-cli",
    version,
    about = "Chronos Management & Replay CLI"
)]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Pre-allocate a 64-byte cache-aligned memory-mapped segment
    Init {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long, default_value_t = 65536)]
        capacity: u64,
    },
    /// Inspect superblock metadata and committed sequence range
    Inspect {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Audit every frame in a segment for Castagnoli CRC32C integrity
    Verify {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Deterministically replay frames across a sequence range without copying payloads
    Replay {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long, default_value_t = 1)]
        from: u64,
        #[arg(long)]
        to: Option<u64>,
        #[arg(long, default_value_t = 1000)]
        max_inventory: i64,
    },
    /// Binary-search the first sequence at or after a nanosecond timestamp
    Seek {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long)]
        ts_ns: u64,
    },
    /// Isolate minimal causal packet sequence triggering a panic via delta debugging
    Bisect {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long, default_value_t = 1000)]
        max_inventory: i64,
    },
    /// Seal a segment read-only (chmod 0444) after an incident
    Seal {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Display host architecture and optional Linux hugepage information
    Doctor,
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match run(cli) {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("error: {err}");
            ExitCode::FAILURE
        }
    }
}

fn run(cli: Cli) -> Result<(), Box<dyn std::error::Error>> {
    match cli.command {
        Commands::Init { segment, capacity } => {
            let writer = MmapLedgerWriter::create(&segment, capacity)?;
            writer.flush_sync()?;
            println!(
                "Initialized segment {} ({} frames, {} bytes)",
                segment.display(),
                capacity,
                64 + capacity * 64
            );
        }
        Commands::Inspect { segment } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let committed = reader.committed_seq();
            println!("Segment: {}", segment.display());
            println!(
                "Magic: CHRNSBE1 · Capacity: {} · Committed Sequences: {committed}",
                reader.capacity_frames()
            );
            if committed > 0 {
                let first = reader.frame_at(1)?;
                let last = reader.frame_at(committed)?;
                println!(
                    "Window: {} ns .. {} ns (delta {} ns)",
                    first.ingest_ns,
                    last.ingest_ns,
                    last.ingest_ns.saturating_sub(first.ingest_ns)
                );
            }
        }
        Commands::Verify { segment } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let committed = reader.verify_all()?;
            println!("CRC32C OK: verified {committed} frames cleanly.");
        }
        Commands::Replay {
            segment,
            from,
            to,
            max_inventory,
        } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let target = to.unwrap_or_else(|| reader.committed_seq());
            let st = replay_range(&reader, from, target, max_inventory)?;
            println!(
                "Replayed seq {}..={} (last={}) · digest=0x{:016x} · pos={} · panicked={}",
                from, target, st.seq_num, st.state_hash, st.net_position, st.panicked
            );
            if st.panicked {
                println!("Panic ({:?}): {}", st.panic_code, st.panic_reason);
            }
        }
        Commands::Seek { segment, ts_ns } => {
            let reader = MmapLedgerReader::open(&segment)?;
            match reader.find_seq_at_or_after_ns(ts_ns)? {
                Some(seq) => {
                    let frame = reader.frame_at(seq)?;
                    println!(
                        "Found seq #{seq} at ingest_ns={} (template_id={})",
                        frame.ingest_ns, frame.sbe_header.template_id
                    );
                }
                None => {
                    println!("No committed frame at or after {ts_ns} ns.");
                }
            }
        }
        Commands::Bisect {
            segment,
            max_inventory,
        } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let report = bisect_panic_cause(&reader, max_inventory)?;
            println!(
                "Bisected {} frames -> {:?} ({} checks · {:?} · digest=0x{:016x})",
                report.total_frames,
                report.minimal_seqs,
                report.iterations,
                report.panic_code,
                report.reproduced_hash
            );
        }
        Commands::Seal { segment } => {
            let mut perms = std::fs::metadata(&segment)?.permissions();
            perms.set_readonly(true);
            std::fs::set_permissions(&segment, perms)?;
            println!("Sealed segment {} read-only.", segment.display());
        }
        Commands::Doctor => {
            println!("Chronos Host Diagnostics:");
            println!(
                "  ARCH: {} / OS: {}",
                std::env::consts::ARCH,
                std::env::consts::OS
            );
            if let Ok(hp) = std::fs::read_to_string("/proc/sys/vm/nr_hugepages") {
                println!("  vm.nr_hugepages: {}", hp.trim());
            } else {
                println!("  vm.nr_hugepages: N/A (non-Linux host)");
            }
            println!("  File-backed mmap is used; Chronos does not enable hugepages or mlock.");
        }
    }
    Ok(())
}
