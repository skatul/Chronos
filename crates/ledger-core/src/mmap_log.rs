// SPDX-License-Identifier: Apache-2.0
//! Append-only memory-mapped segment store with zero-copy replay tracks.

use crate::sbe::{LedgerFrame, SbeFixedPayload, SbeTemplateId};
use memmap2::{Mmap, MmapMut, MmapOptions};
use std::fs::{File, OpenOptions};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering, fence};
use thiserror::Error;

pub const SEGMENT_HEADER_BYTES: usize = 64;
pub const SEGMENT_MAGIC: [u8; 8] = *b"CHRNSBE1";

#[derive(Debug, Error)]
pub enum LedgerError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Segment capacity exhausted ({0} frames)")]
    SegmentFull(u64),
    #[error("Invalid segment magic header")]
    InvalidMagic,
    #[error("CRC32C checksum mismatch at sequence {seq}")]
    CorruptFrame { seq: u64 },
}

#[repr(C, align(64))]
struct SegmentSuperblock {
    magic: [u8; 8],
    capacity_frames: u64,
    write_seq: AtomicU64,
    _pad: [u8; 40],
}

pub struct MmapLedgerWriter {
    _file: File,
    mmap: MmapMut,
    capacity_frames: u64,
    next_seq: u64,
}

impl MmapLedgerWriter {
    pub fn create(path: impl AsRef<Path>, capacity_frames: u64) -> Result<Self, LedgerError> {
        let frame_bytes = usize::try_from(capacity_frames).unwrap_or(usize::MAX) * 64;
        let total_bytes = SEGMENT_HEADER_BYTES + frame_bytes;
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(true)
            .open(path)?;
        file.set_len(total_bytes as u64)?;

        // SAFETY: File is exclusively opened and pre-sized above.
        let mut mmap = unsafe { MmapOptions::new().len(total_bytes).map_mut(&file)? };

        // SAFETY: Superblock is 64-byte aligned at offset 0 of page-aligned mmap region.
        let sb = unsafe { &mut *mmap.as_mut_ptr().cast::<SegmentSuperblock>() };
        sb.magic = SEGMENT_MAGIC;
        sb.capacity_frames = capacity_frames;
        sb.write_seq = AtomicU64::new(0);

        Ok(Self {
            _file: file,
            mmap,
            capacity_frames,
            next_seq: 1,
        })
    }

    #[inline(always)]
    pub fn append(
        &mut self,
        ingest_ns: u64,
        template_id: SbeTemplateId,
        payload: SbeFixedPayload,
        flags: u16,
    ) -> Result<u64, LedgerError> {
        if self.next_seq > self.capacity_frames {
            return Err(LedgerError::SegmentFull(self.capacity_frames));
        }

        let seq = self.next_seq;
        let offset = SEGMENT_HEADER_BYTES + ((seq - 1) as usize) * 64;
        let frame = LedgerFrame::new(seq, ingest_ns, template_id, payload, flags);

        // SAFETY: offset is bounds-checked above against capacity_frames and 64-byte aligned.
        unsafe {
            let dst = self.mmap.as_mut_ptr().add(offset).cast::<LedgerFrame>();
            std::ptr::write(dst, frame);
        }

        fence(Ordering::Release);
        // SAFETY: Superblock lives at offset 0 for lifetime of self.mmap.
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.store(seq, Ordering::Release);

        self.next_seq += 1;
        Ok(seq)
    }

    pub fn flush_sync(&self) -> Result<(), LedgerError> {
        self.mmap.flush()?;
        Ok(())
    }
}

pub struct MmapLedgerReader {
    _file: File,
    mmap: Mmap,
    capacity_frames: u64,
}

impl MmapLedgerReader {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, LedgerError> {
        let file = File::open(path)?;
        // SAFETY: Segment files are append-only; caller reads bounded by committed_seq().
        let mmap = unsafe { MmapOptions::new().map(&file)? };
        if mmap.len() < SEGMENT_HEADER_BYTES {
            return Err(LedgerError::InvalidMagic);
        }
        // SAFETY: Superblock fits within verified length >= 64 bytes.
        let sb = unsafe { &*mmap.as_ptr().cast::<SegmentSuperblock>() };
        if sb.magic != SEGMENT_MAGIC {
            return Err(LedgerError::InvalidMagic);
        }
        Ok(Self {
            _file: file,
            mmap,
            capacity_frames: sb.capacity_frames,
        })
    }

    #[inline(always)]
    #[must_use]
    pub fn committed_seq(&self) -> u64 {
        // SAFETY: Superblock verified during open().
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.load(Ordering::Acquire).min(self.capacity_frames)
    }

    #[inline(always)]
    pub fn frame_at(&self, seq: u64) -> Result<&LedgerFrame, LedgerError> {
        if seq == 0 || seq > self.committed_seq() {
            return Err(LedgerError::SegmentFull(seq));
        }
        let offset = SEGMENT_HEADER_BYTES + ((seq - 1) as usize) * 64;
        // SAFETY: seq <= committed_seq <= capacity_frames ensures offset + 64 <= mmap.len().
        let frame = unsafe { &*self.mmap.as_ptr().add(offset).cast::<LedgerFrame>() };
        if !frame.verify_crc() {
            return Err(LedgerError::CorruptFrame { seq });
        }
        Ok(frame)
    }

    pub fn replay_zero_copy<F>(&self, target_seq: u64, mut handler: F) -> Result<u64, LedgerError>
    where
        F: FnMut(&LedgerFrame),
    {
        let limit = target_seq.min(self.committed_seq());
        for seq in 1..=limit {
            let frame = self.frame_at(seq)?;
            handler(frame);
        }
        Ok(limit)
    }
}
