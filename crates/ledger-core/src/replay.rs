// SPDX-License-Identifier: Apache-2.0
//! Deterministic L2 order-book state machine, FNV-1a 64-bit state hashing,
//! and delta-debugging (ddmin) causal panic bisector written in pure Rust.

use crate::mmap_log::{LedgerError, LedgerFrameSource};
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

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct BookKey {
    pub instrument_id: i32,
    pub venue_id: u16,
}

#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct OrderBook {
    pub bids: BTreeMap<i64, i32>,
    pub asks: BTreeMap<i64, i32>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReplayState {
    pub seq_num: u64,
    pub ingest_ns: u64,
    pub books: BTreeMap<BookKey, OrderBook>,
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
            books: BTreeMap::new(),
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
    /// Apply one frame without recomputing the full order-book FNV-1a digest.
    /// Call [`ReplayState::recompute_hash`] once after completing a batch pass.
    #[inline]
    pub fn step_without_hash(&mut self, frame: &LedgerFrame, max_inventory: i64) {
        self.step_without_hash_at(frame, max_inventory, frame.seq_num);
    }

    /// Apply a frame while reporting a caller-provided logical sequence number.
    #[inline]
    pub fn step_without_hash_at(
        &mut self,
        frame: &LedgerFrame,
        max_inventory: i64,
        logical_seq: u64,
    ) {
        self.seq_num = logical_seq;
        self.ingest_ns = frame.ingest_ns;

        let tid = frame.sbe_header.template_id;
        if tid == SbeTemplateId::MarketDataIncrementalRefresh as u16 {
            let key = BookKey {
                instrument_id: frame.payload.instrument_id(),
                venue_id: frame.payload.venue_id,
            };
            let book = self.books.entry(key.clone()).or_default();
            let levels = if frame.payload.side == 0 {
                &mut book.bids
            } else {
                &mut book.asks
            };
            if frame.payload.action_or_type == 2 || frame.payload.qty <= 0 {
                levels.remove(&frame.payload.price_mantissa);
            } else {
                levels.insert(frame.payload.price_mantissa, frame.payload.qty);
            }
            if !self.panicked {
                if let (Some((&best_bid, _)), Some((&best_ask, _))) =
                    (book.bids.iter().next_back(), book.asks.iter().next())
                {
                    if best_ask < best_bid {
                        self.panicked = true;
                        self.panic_code = PanicCode::CrossedBookNegativeSpread;
                        self.panic_reason = format!(
                            "Crossed BBO at seq #{} for instrument {} venue {}: bid {} > ask {}",
                            logical_seq, key.instrument_id, key.venue_id, best_bid, best_ask
                        );
                    }
                }
            }
            if self
                .books
                .get(&key)
                .is_some_and(|book| book.bids.is_empty() && book.asks.is_empty())
            {
                self.books.remove(&key);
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
            self.panic_reason = format!("Explicit panic frame at seq #{logical_seq}");
        }

        if !self.panicked && self.net_position.abs() > max_inventory {
            self.panicked = true;
            self.panic_code = PanicCode::InventoryBreach;
            self.panic_reason = format!(
                "Inventory breach at seq #{}: net {} > +/-{}",
                logical_seq, self.net_position, max_inventory
            );
        }
    }

    #[inline]
    pub fn step(&mut self, frame: &LedgerFrame, max_inventory: i64) {
        self.step_without_hash(frame, max_inventory);
        self.recompute_hash();
    }

    pub fn recompute_hash(&mut self) {
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        let mix = |hash: &mut u64, v: u64| {
            *hash ^= v;
            *hash = hash.wrapping_mul(0x0100_0000_01b3);
        };
        mix(&mut h, self.seq_num);
        mix(&mut h, self.net_position.cast_unsigned());
        mix(&mut h, self.panic_code as u64);
        mix(&mut h, self.books.len() as u64);
        for (key, book) in &self.books {
            mix(&mut h, i64::from(key.instrument_id).cast_unsigned());
            mix(&mut h, u64::from(key.venue_id));
            mix(&mut h, 0x4249_4453);
            mix(&mut h, book.bids.len() as u64);
            for (px, qty) in &book.bids {
                mix(&mut h, px.cast_unsigned());
                mix(&mut h, i64::from(*qty).cast_unsigned());
            }
            mix(&mut h, 0x4153_4b53);
            mix(&mut h, book.asks.len() as u64);
            for (px, qty) in &book.asks {
                mix(&mut h, px.cast_unsigned());
                mix(&mut h, i64::from(*qty).cast_unsigned());
            }
        }
        self.state_hash = h;
    }
}

/// Replay a contiguous logical sequence range `[start_seq, end_seq]` directly
/// from mapped memory with zero sequence-list heap allocations and `O(1)` final
/// state digest computation. A single segment uses its local sequence numbers;
/// a segment set uses its concatenated logical sequence.
///
/// # Errors
///
/// Returns [`LedgerError::SegmentFull`] if `start_seq == 0` or `end_seq` exceeds
/// the source's committed cursor. Checksum mismatches halt cleanly inside the
/// returned [`ReplayState`] with [`PanicCode::ChecksumMismatch`].
pub fn replay_range<R: LedgerFrameSource>(
    reader: &R,
    start_seq: u64,
    end_seq: u64,
    max_inventory: i64,
) -> Result<ReplayState, LedgerError> {
    let mut state = ReplayState::default();
    reader.visit_range(start_seq, end_seq, &mut |frame, expected_seq| {
        if !frame.verify_crc() {
            state.seq_num = expected_seq;
            state.panicked = true;
            state.panic_code = PanicCode::ChecksumMismatch;
            state.panic_reason = format!("CRC32C failure at seq #{expected_seq}");
            return false;
        }
        state.step_without_hash_at(frame, max_inventory, expected_seq);
        !state.panicked
    })?;
    state.recompute_hash();
    Ok(state)
}

/// Replay the requested logical ledger sequences into deterministic state.
///
/// # Errors
///
/// Returns an error when a requested sequence is outside the source's committed
/// range.
pub fn replay_indices<R: LedgerFrameSource>(
    reader: &R,
    indices: &[u64],
    max_inventory: i64,
) -> Result<ReplayState, LedgerError> {
    let mut state = ReplayState::default();
    if indices.is_empty() {
        return Ok(state);
    }

    let committed = reader.committed_seq();

    for &seq in indices {
        if seq == 0 || seq > committed {
            return Err(LedgerError::SegmentFull(seq));
        }
        let (frame, logical_seq) = reader.frame_at_logical(seq)?;
        if !frame.verify_crc() {
            state.seq_num = logical_seq;
            state.panicked = true;
            state.panic_code = PanicCode::ChecksumMismatch;
            state.panic_reason = format!("CRC32C failure at seq #{logical_seq}");
            break;
        }
        state.step_without_hash_at(frame, max_inventory, logical_seq);
        if state.panicked {
            break;
        }
    }
    state.recompute_hash();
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
/// On a segment set, `minimal_seqs` contains concatenated logical sequence
/// numbers rather than segment-local sequence numbers.
///
/// # Errors
///
/// Returns an error if reading any candidate frame fails.
pub fn bisect_panic_cause<R: LedgerFrameSource>(
    reader: &R,
    max_inventory: i64,
) -> Result<BisectionReport, LedgerError> {
    let total = reader.committed_seq();
    let full = replay_range(reader, 1, total, max_inventory)?;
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
    let mut complement = Vec::with_capacity(candidate.len());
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
            complement.clear();
            complement.extend_from_slice(&candidate[..start]);
            complement.extend_from_slice(&candidate[end..]);

            if !complement.is_empty() {
                iterations += 1;
                let res = replay_indices(reader, &complement, max_inventory)?;
                if res.panicked && res.panic_code == target_code {
                    std::mem::swap(&mut candidate, &mut complement);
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sbe::SbeFixedPayload;

    fn md_frame(seq: u64, side: u8, px: i64, qty: i32, action_or_type: u8) -> LedgerFrame {
        LedgerFrame::new(
            seq,
            1_765_428_600_000_000_000 + seq * 100,
            SbeTemplateId::MarketDataIncrementalRefresh,
            SbeFixedPayload {
                price_mantissa: px,
                qty,
                side,
                action_or_type,
                venue_id: 1,
                ref_id: seq,
                aux_a: 0,
                aux_b: 0,
            },
            0,
        )
    }

    fn exec_frame(seq: u64, side: u8, px: i64, qty: i32) -> LedgerFrame {
        LedgerFrame::new(
            seq,
            1_765_428_600_000_000_000 + seq * 100,
            SbeTemplateId::ExecutionReport,
            SbeFixedPayload {
                price_mantissa: px,
                qty,
                side,
                action_or_type: 2,
                venue_id: 1,
                ref_id: seq,
                aux_a: 0,
                aux_b: 0,
            },
            0,
        )
    }

    #[test]
    fn step_and_batch_hash_are_bit_identical() {
        let frames = [
            md_frame(1, 0, 1_384_800, 400, 0),
            md_frame(2, 1, 1_385_100, 300, 0),
            exec_frame(3, 0, 1_384_900, 200),
            md_frame(4, 0, 1_384_800, 0, 2),
        ];

        let mut single = ReplayState::default();
        let mut batched = ReplayState::default();
        for f in &frames {
            single.step(f, 1000);
            batched.step_without_hash(f, 1000);
        }
        batched.recompute_hash();

        assert_eq!(single, batched);
        assert_eq!(single.net_position, 200);
        assert!(!single.panicked);
    }

    #[test]
    fn crossed_book_and_inventory_breach_trigger_expected_panics() {
        let mut crossed = ReplayState::default();
        crossed.step(&md_frame(1, 0, 1_385_200, 100, 0), 1000);
        crossed.step(&md_frame(2, 1, 1_384_900, 100, 0), 1000);
        assert!(crossed.panicked);
        assert_eq!(crossed.panic_code, PanicCode::CrossedBookNegativeSpread);

        let mut breach = ReplayState::default();
        breach.step(&exec_frame(1, 0, 1_384_900, 600), 500);
        assert!(breach.panicked);
        assert_eq!(breach.panic_code, PanicCode::InventoryBreach);
    }
}
