// SPDX-License-Identifier: Apache-2.0
use ledger_core::mmap_log::{LedgerError, MmapLedgerReader};
use ledger_core::sbe::{LedgerFrame, SbeTemplateId};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DeterministicBookState {
    pub seq_num: u64,
    pub bids: BTreeMap<i64, i32>,
    pub asks: BTreeMap<i64, i32>,
    pub net_position: i64,
    pub state_hash: u64,
}

impl DeterministicBookState {
    pub fn apply(&mut self, frame: &LedgerFrame) {
        self.seq_num = frame.seq_num;
        if frame.sbe_header.template_id == SbeTemplateId::MarketDataIncrementalRefresh as u16 {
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
        } else if frame.sbe_header.template_id == SbeTemplateId::ExecutionReport as u16 {
            let exec_type = frame.payload.action_or_type;
            if exec_type == 1 || exec_type == 2 {
                let delta = i64::from(frame.payload.qty);
                if frame.payload.side == 0 {
                    self.net_position += delta;
                } else {
                    self.net_position -= delta;
                }
            }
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

pub struct ReplayCursor {
    reader: MmapLedgerReader,
    checkpoints: BTreeMap<u64, DeterministicBookState>,
    checkpoint_stride: u64,
}

impl ReplayCursor {
    pub fn open(path: impl AsRef<Path>, checkpoint_stride: u64) -> Result<Self, LedgerError> {
        Ok(Self {
            reader: MmapLedgerReader::open(path)?,
            checkpoints: BTreeMap::new(),
            checkpoint_stride: checkpoint_stride.max(1),
        })
    }

    pub fn seek_sequence(
        &mut self,
        target_seq: u64,
    ) -> Result<DeterministicBookState, LedgerError> {
        let (start_seq, mut state) = self
            .checkpoints
            .range(..=target_seq)
            .next_back()
            .map_or((0, DeterministicBookState::default()), |(k, v)| {
                (*k, v.clone())
            });

        for seq in (start_seq + 1)..=target_seq {
            let frame = self.reader.frame_at(seq)?;
            state.apply(frame);
            if seq % self.checkpoint_stride == 0 {
                self.checkpoints.insert(seq, state.clone());
            }
        }
        Ok(state)
    }
}
