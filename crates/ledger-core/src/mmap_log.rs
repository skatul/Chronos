// SPDX-License-Identifier: Apache-2.0
//! Append-only memory-mapped segment store with zero-copy replay tracks.
#![allow(clippy::cast_ptr_alignment)]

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
    #[error("Segment capacity cannot be represented on this platform ({0} frames)")]
    CapacityTooLarge(u64),
    #[error("Truncated segment: expected at least {expected} bytes, found {actual}")]
    TruncatedSegment { expected: usize, actual: usize },
    #[error("CRC32C checksum mismatch at sequence {seq}")]
    CorruptFrame { seq: u64 },
}

fn segment_size(capacity_frames: u64) -> Result<usize, LedgerError> {
    let frame_count = usize::try_from(capacity_frames)
        .map_err(|_| LedgerError::CapacityTooLarge(capacity_frames))?;
    frame_count
        .checked_mul(std::mem::size_of::<LedgerFrame>())
        .and_then(|frame_bytes| SEGMENT_HEADER_BYTES.checked_add(frame_bytes))
        .ok_or(LedgerError::CapacityTooLarge(capacity_frames))
}

fn frame_offset(seq: u64) -> Result<usize, LedgerError> {
    let frame_index = usize::try_from(seq.checked_sub(1).ok_or(LedgerError::SegmentFull(seq))?)
        .map_err(|_| LedgerError::SegmentFull(seq))?;
    frame_index
        .checked_mul(std::mem::size_of::<LedgerFrame>())
        .and_then(|offset| SEGMENT_HEADER_BYTES.checked_add(offset))
        .ok_or(LedgerError::SegmentFull(seq))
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
    /// Create a preallocated ledger segment.
    ///
    /// # Errors
    ///
    /// Returns an error if the requested capacity exceeds the platform's address
    /// space or if the segment file cannot be created or mapped.
    pub fn create(path: impl AsRef<Path>, capacity_frames: u64) -> Result<Self, LedgerError> {
        let total_bytes = segment_size(capacity_frames)?;
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(true)
            .open(path)?;
        let file_size = u64::try_from(total_bytes)
            .map_err(|_| LedgerError::CapacityTooLarge(capacity_frames))?;
        file.set_len(file_size)?;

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

    /// Append one SBE frame and publish its sequence to readers.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::SegmentFull`] when the segment has no remaining
    /// frame slots.
    #[inline]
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
        let offset = frame_offset(seq)?;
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

    /// Flush mapped writes to the operating system.
    ///
    /// # Errors
    ///
    /// Returns an I/O error if the mapping cannot be flushed.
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
    /// Open a committed ledger segment for read-only access.
    ///
    /// # Errors
    ///
    /// Returns an error if the file cannot be mapped, its magic is invalid, or
    /// its declared capacity exceeds the mapped file length.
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
        let capacity_frames = sb.capacity_frames;
        let expected_len = segment_size(capacity_frames)?;
        if mmap.len() < expected_len {
            return Err(LedgerError::TruncatedSegment {
                expected: expected_len,
                actual: mmap.len(),
            });
        }
        Ok(Self {
            _file: file,
            mmap,
            capacity_frames,
        })
    }

    #[inline]
    #[must_use]
    pub fn committed_seq(&self) -> u64 {
        // SAFETY: Superblock verified during open().
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq
            .load(Ordering::Acquire)
            .min(self.capacity_frames)
    }

    /// Return a frame after validating its CRC32C checksum.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::SegmentFull`] for a sequence outside the committed
    /// range and [`LedgerError::CorruptFrame`] for a checksum mismatch.
    #[inline]
    pub fn frame_at(&self, seq: u64) -> Result<&LedgerFrame, LedgerError> {
        if seq == 0 || seq > self.committed_seq() {
            return Err(LedgerError::SegmentFull(seq));
        }
        let offset = frame_offset(seq)?;
        // SAFETY: seq <= committed_seq <= capacity_frames ensures offset + 64 <= mmap.len().
        let frame = unsafe { &*self.mmap.as_ptr().add(offset).cast::<LedgerFrame>() };
        if !frame.verify_crc() {
            return Err(LedgerError::CorruptFrame { seq });
        }
        Ok(frame)
    }

    /// Replay frames in sequence order without copying their payloads.
    ///
    /// # Errors
    ///
    /// Returns an error if a frame is outside the committed range or fails CRC32C
    /// validation.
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
