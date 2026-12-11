// SPDX-License-Identifier: Apache-2.0
//! Zero-copy 64-byte cache-line aligned SBE binary frame representation.

use core::mem::{align_of, size_of};

pub const FRAME_ALIGNMENT: usize = 64;
pub const SBE_SCHEMA_ID: u16 = 1;
pub const SBE_SCHEMA_VERSION: u16 = 3;
pub const SBE_BLOCK_LENGTH: u16 = 32;

#[repr(u16)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SbeTemplateId {
    MarketDataIncrementalRefresh = 46,
    NewOrderSingle = 99,
    ExecutionReport = 100,
    StrategyPanicEvent = 201,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SbeMessageHeader {
    pub block_length: u16,
    pub template_id: u16,
    pub schema_id: u16,
    pub version: u16,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SbeFixedPayload {
    pub price_mantissa: i64,
    pub qty: i32,
    pub side: u8,
    pub action_or_type: u8,
    pub venue_id: u16,
    pub ref_id: u64,
    pub aux_a: i32,
    pub aux_b: i32,
}

impl SbeFixedPayload {
    /// Instrument identifier for `MarketDataIncrementalRefresh` frames.
    ///
    /// This is the existing `aux_a` wire slot at payload offset 24; its meaning
    /// remains template-specific for other message types.
    #[inline]
    #[must_use]
    pub const fn instrument_id(&self) -> i32 {
        self.aux_a
    }
}

/// Exact 64-byte L1 cache-line aligned ledger frame mapped directly on disk & RAM.
#[repr(C, align(64))]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LedgerFrame {
    pub seq_num: u64,
    pub ingest_ns: u64,
    pub crc32c: u32,
    pub frame_flags: u16,
    pub reserved: u16,
    pub sbe_header: SbeMessageHeader,
    pub payload: SbeFixedPayload,
}

const _: () = assert!(size_of::<LedgerFrame>() == 64);
const _: () = assert!(align_of::<LedgerFrame>() == 64);

impl LedgerFrame {
    #[must_use]
    pub fn new(
        seq_num: u64,
        ingest_ns: u64,
        template_id: SbeTemplateId,
        payload: SbeFixedPayload,
        frame_flags: u16,
    ) -> Self {
        let mut frame = Self {
            seq_num,
            ingest_ns,
            crc32c: 0,
            frame_flags,
            reserved: 0,
            sbe_header: SbeMessageHeader {
                block_length: SBE_BLOCK_LENGTH,
                template_id: template_id as u16,
                schema_id: SBE_SCHEMA_ID,
                version: SBE_SCHEMA_VERSION,
            },
            payload,
        };
        frame.crc32c = frame.compute_crc32c();
        frame
    }

    #[inline]
    #[must_use]
    pub fn as_bytes(&self) -> &[u8; 64] {
        // SAFETY: LedgerFrame is #[repr(C, align(64))] with zero uninitialized padding bytes.
        unsafe { &*core::ptr::from_ref(self).cast::<[u8; 64]>() }
    }

    /// Computes Castagnoli CRC32C over bytes `[0..16]` (`seq_num`, `ingest_ns`)
    /// and bytes `[24..64]` (`sbe_header`, `payload`), leaving bytes `[16..24]`
    /// (`crc32c`, `frame_flags`, `reserved`) outside the digest.
    #[inline]
    #[must_use]
    pub fn compute_crc32c(&self) -> u32 {
        let bytes = self.as_bytes();
        let head = crc32c::crc32c(&bytes[0..16]);
        crc32c::crc32c_append(head, &bytes[24..64])
    }

    #[inline]
    #[must_use]
    pub fn verify_crc(&self) -> bool {
        self.crc32c == self.compute_crc32c()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use core::mem::offset_of;

    #[test]
    fn frame_layout_and_field_offsets_match_wire_spec() {
        assert_eq!(size_of::<SbeMessageHeader>(), 8);
        assert_eq!(size_of::<SbeFixedPayload>(), 32);
        assert_eq!(size_of::<LedgerFrame>(), 64);
        assert_eq!(align_of::<LedgerFrame>(), 64);

        assert_eq!(offset_of!(LedgerFrame, seq_num), 0);
        assert_eq!(offset_of!(LedgerFrame, ingest_ns), 8);
        assert_eq!(offset_of!(LedgerFrame, crc32c), 16);
        assert_eq!(offset_of!(LedgerFrame, frame_flags), 20);
        assert_eq!(offset_of!(LedgerFrame, reserved), 22);
        assert_eq!(offset_of!(LedgerFrame, sbe_header), 24);
        assert_eq!(offset_of!(LedgerFrame, payload), 32);
    }

    #[test]
    fn crc32c_verifies_and_detects_single_bit_flips() {
        let mut frame = LedgerFrame::new(
            7,
            1_765_428_600_000_000_123,
            SbeTemplateId::ExecutionReport,
            SbeFixedPayload {
                price_mantissa: 1_384_950,
                qty: 250,
                side: 1,
                action_or_type: 2,
                venue_id: 4,
                ref_id: 999,
                aux_a: -12,
                aux_b: 42,
            },
            0x0001,
        );

        assert!(frame.verify_crc());
        assert_eq!(frame.as_bytes().len(), 64);

        // Mutating frame_flags preserves CRC, while payload/header mutations invalidate it.
        frame.frame_flags = 0x0002;
        assert!(frame.verify_crc());

        frame.payload.qty ^= 1;
        assert!(!frame.verify_crc());
        frame.payload.qty ^= 1;
        assert!(frame.verify_crc());

        frame.seq_num ^= 1 << 17;
        assert!(!frame.verify_crc());
    }
}
