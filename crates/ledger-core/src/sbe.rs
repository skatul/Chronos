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

/// Exact 64-byte L1 cache-line aligned ledger frame mapped directly on disk & RAM.
#[repr(C, align(64))]
#[derive(Debug, Clone, Copy)]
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

    #[inline(always)]
    #[must_use]
    pub fn as_bytes(&self) -> &[u8; 64] {
        // SAFETY: LedgerFrame is #[repr(C, align(64))] with zero uninitialized padding bytes.
        unsafe { &*core::ptr::from_ref(self).cast::<[u8; 64]>() }
    }

    #[inline(always)]
    #[must_use]
    pub fn compute_crc32c(&self) -> u32 {
        let bytes = self.as_bytes();
        let head = crc32c::crc32c(&bytes[0..16]);
        crc32c::crc32c_append(head, &bytes[24..64])
    }

    #[inline(always)]
    #[must_use]
    pub fn verify_crc(&self) -> bool {
        self.crc32c == self.compute_crc32c()
    }
}
