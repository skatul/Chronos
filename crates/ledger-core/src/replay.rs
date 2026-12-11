// SPDX-License-Identifier: Apache-2.0
//! Deterministic L2 order-book state machine, FNV-1a 64-bit state hashing,
//! and delta-debugging (ddmin) causal panic bisector written in pure Rust.

use crate::mmap_log::{LedgerError, MmapLedgerReader};
use crate::sbe::{LedgerFrame, SbeTemplateId};
use std::collections::BTreeMap;

#[repr(u8)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PanicCode {
    None = 0,
    CrossedBookNegativeSpread = 1,
    InventoryBreach = 2,
    StaleCancelRace = 3,
    ChecksumMismatch = 4,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReplayState {
    pub seq_num: u64,
    pub ingest_ns: u64,
    pub bids: BTreeMap<i64, i32>,
    pub asks: BTreeMap<i64, i32>,
    pub net_position: i64,
    pub cash_mantissa: i128,
    pub panicked: bool,
    pub panic_code: PanicCode,
    pub panic_reason: String,
    pub state_hash: u64,
}

impl Default for ReplayState {
    fn default() -> Self {
        Self {
            seq_num: 0,
            ingest_ns: 0,
            bids: BTreeMap::new(),
            asks: BTreeMap::new(),
            net_position: 0,
            cash_mantissa: 0,
            panicked: false,
            panic_code: PanicCode::None,
            panic_reason: String::new(),
            state_hash: 0xcbf2_9ce4_8422_2325,
        }
    }
}

impl ReplayState {
    pub fn step(&mut self, frame: &LedgerFrame, max_inventory: i64) {
        self.seq_num = frame.seq_num;
        self.ingest_ns = frame.ingest_ns;

        let tid = frame.sbe_header.template_id;
        if tid == SbeTemplateId::MarketDataIncrementalRefresh as u16 {
            let book = if frame.payload.side == 0 {
                &mut self.bids
            } else {
                &mut self.asks
            };
            if frame.payload.action_or_type == 2 || frame.payload.qty <= 0 {
                book.remove(&frame.payload.price_mantissa);
            } else {
                book.insert(frame.payload.price_mantissa, frame.payload.qty);
            }
        } else if tid == SbeTemplateId::ExecutionReport as u16 {
            let exec_type = frame.payload.action_or_type;
            if exec_type == 1 || exec_type == 2 {
                let qty = i64::from(frame.payload.qty);
                let px = i128::from(frame.payload.price_mantissa);
                if frame.payload.side == 0 {
                    self.net_position += qty;
                    self.cash_mantissa -= px * i128::from(qty);
                } else {
                    self.net_position -= qty;
                    self.cash_mantissa += px * i128::from(qty);
                }
            }
        } else if tid == SbeTemplateId::StrategyPanicEvent as u16 {
            self.panicked = true;
            self.panic_code = match frame.payload.side {
                1 => PanicCode::CrossedBookNegativeSpread,
                2 => PanicCode::InventoryBreach,
                3 => PanicCode::StaleCancelRace,
                _ => PanicCode::ChecksumMismatch,
            };
            self.panic_reason = format!("Explicit panic frame at seq #{}", frame.seq_num);
        }

        if !self.panicked {
            if let (Some((&best_bid, _)), Some((&best_ask, _))) =
                (self.bids.iter().next_back(), self.asks.iter().next())
            {
                if best_ask < best_bid {
                    self.panicked = true;
                    self.panic_code = PanicCode::CrossedBookNegativeSpread;
                    self.panic_reason = format!(
                        "Crossed BBO at seq #{}: bid {} > ask {}",
                        frame.seq_num, best_bid, best_ask
                    );
                }
            }
        }

        if !self.panicked && self.net_position.abs() > max_inventory {
            self.panicked = true;
            self.panic_code = PanicCode::InventoryBreach;
            self.panic_reason = format!(
                "Inventory breach at seq #{}: net {} > +/-{}",
                frame.seq_num, self.net_position, max_inventory
            );
        }

        self.recompute_hash();
    }

    fn recompute_hash(&mut self) {
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        let mix = |hash: &mut u64, v: u64| {
            *hash ^= v;
            *hash = hash.wrapping_mul(0x0100_0000_01b3);
        };
        mix(&mut h, self.seq_num);
        mix(&mut h, self.net_position.cast_unsigned());
        mix(&mut h, self.panic_code as u64);
        for (px, qty) in &self.bids {
            mix(&mut h, px.cast_unsigned());
            mix(&mut h, i64::from(*qty).cast_unsigned());
        }
        for (px, qty) in &self.asks {
            mix(&mut h, px.cast_unsigned());
            mix(&mut h, i64::from(*qty).cast_unsigned());
        }
        self.state_hash = h;
    }
}

/// Replay the requested ledger sequences into deterministic state.
///
/// # Errors
///
/// Returns an error when a requested sequence is outside the segment's committed
/// range or when an error other than a checksum failure prevents reading it.
pub fn replay_indices(
    reader: &MmapLedgerReader,
    indices: &[u64],
    max_inventory: i64,
) -> Result<ReplayState, LedgerError> {
    let mut state = ReplayState::default();
    for &seq in indices {
        match reader.frame_at(seq) {
            Ok(frame) => {
                state.step(frame, max_inventory);
                if state.panicked {
                    break;
                }
            }
            Err(LedgerError::CorruptFrame { seq: bad_seq }) => {
                state.seq_num = bad_seq;
                state.panicked = true;
                state.panic_code = PanicCode::ChecksumMismatch;
                state.panic_reason = format!("CRC32C failure at seq #{bad_seq}");
                state.recompute_hash();
                break;
            }
            Err(other) => return Err(other),
        }
    }
    Ok(state)
}

#[derive(Debug, Clone)]
pub struct BisectionReport {
    pub total_frames: u64,
    pub minimal_seqs: Vec<u64>,
    pub iterations: usize,
    pub panic_code: PanicCode,
    pub reproduced_hash: u64,
}

/// Delta-debugging (ddmin) causal packet minimizer over memory-mapped SBE frames.
///
/// # Errors
///
/// Returns an error if reading any candidate frame fails.
pub fn bisect_panic_cause(
    reader: &MmapLedgerReader,
    max_inventory: i64,
) -> Result<BisectionReport, LedgerError> {
    let total = reader.committed_seq();
    let all_seqs: Vec<u64> = (1..=total).collect();
    let full = replay_indices(reader, &all_seqs, max_inventory)?;
    if !full.panicked || total == 0 {
        return Ok(BisectionReport {
            total_frames: total,
            minimal_seqs: Vec::new(),
            iterations: 0,
            panic_code: PanicCode::None,
            reproduced_hash: full.state_hash,
        });
    }

    let target_code = full.panic_code;
    let mut candidate: Vec<u64> = (1..=full.seq_num).collect();
    let mut iterations = 0usize;
    let mut n = 2usize;

    while candidate.len() >= 2 {
        let chunk_size = candidate.len().div_ceil(n);
        let mut reduced = false;

        for i in 0..n {
            let start = i * chunk_size;
            if start >= candidate.len() {
                break;
            }
            let end = (start + chunk_size).min(candidate.len());
            let mut complement = Vec::with_capacity(candidate.len() - (end - start));
            complement.extend_from_slice(&candidate[..start]);
            complement.extend_from_slice(&candidate[end..]);

            if !complement.is_empty() {
                iterations += 1;
                let res = replay_indices(reader, &complement, max_inventory)?;
                if res.panicked && res.panic_code == target_code {
                    candidate = complement;
                    reduced = true;
                    break;
                }
            }
        }

        if reduced {
            n = n.saturating_sub(1).max(2);
        } else {
            if n >= candidate.len() {
                break;
            }
            n = (n * 2).min(candidate.len());
        }
    }

    let minimal_state = replay_indices(reader, &candidate, max_inventory)?;
    Ok(BisectionReport {
        total_frames: total,
        minimal_seqs: candidate,
        iterations,
        panic_code: target_code,
        reproduced_hash: minimal_state.state_hash,
    })
}
