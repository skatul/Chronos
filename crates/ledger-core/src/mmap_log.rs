// SPDX-License-Identifier: Apache-2.0
//! Append-only memory-mapped segment store with zero-copy replay tracks.
#![allow(clippy::cast_ptr_alignment)]

use crate::sbe::{LedgerFrame, SbeFixedPayload, SbeTemplateId};
use memmap2::{Mmap, MmapMut, MmapOptions};
use std::fs::{File, OpenOptions};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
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

    /// Re-open an existing preallocated ledger segment to resume appending after
    /// the highest committed sequence number.
    ///
    /// # Errors
    ///
    /// Returns an error if the file cannot be opened, has an invalid superblock,
    /// or is shorter than its declared frame capacity.
    pub fn open_append(path: impl AsRef<Path>) -> Result<Self, LedgerError> {
        let file = OpenOptions::new().read(true).write(true).open(path)?;
        // SAFETY: File exists and will be exclusively mutated by this writer.
        let mmap = unsafe { MmapOptions::new().map_mut(&file)? };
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
        let committed = sb.write_seq.load(Ordering::Acquire).min(capacity_frames);
        Ok(Self {
            _file: file,
            mmap,
            capacity_frames,
            next_seq: committed.saturating_add(1),
        })
    }

    #[inline]
    #[must_use]
    pub fn capacity_frames(&self) -> u64 {
        self.capacity_frames
    }

    #[inline]
    #[must_use]
    pub fn next_seq(&self) -> u64 {
        self.next_seq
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

        // SAFETY: Superblock lives at offset 0 for lifetime of self.mmap; Release store publishes prior frame write.
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.store(seq, Ordering::Release);

        self.next_seq += 1;
        Ok(seq)
    }

    /// Append a contiguous batch of SBE frames with a single atomic cursor
    /// publication at the end of the batch, returning `(first_seq, last_seq)`.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::SegmentFull`] if the batch would exceed segment
    /// capacity without modifying the published cursor.
    pub fn append_batch(
        &mut self,
        entries: &[(u64, SbeTemplateId, SbeFixedPayload, u16)],
    ) -> Result<Option<(u64, u64)>, LedgerError> {
        if entries.is_empty() {
            return Ok(None);
        }
        let batch_len = u64::try_from(entries.len())
            .map_err(|_| LedgerError::CapacityTooLarge(u64::MAX))?;
        let first_seq = self.next_seq;
        let last_seq = first_seq
            .checked_add(batch_len - 1)
            .ok_or(LedgerError::SegmentFull(self.capacity_frames))?;
        if last_seq > self.capacity_frames {
            return Err(LedgerError::SegmentFull(self.capacity_frames));
        }

        let start_offset = frame_offset(first_seq)?;
        // SAFETY: start_offset + entries.len() * 64 <= mmap.len() and base pointer is 64-byte aligned.
        unsafe {
            let mut dst = self
                .mmap
                .as_mut_ptr()
                .add(start_offset)
                .cast::<LedgerFrame>();
            for (idx, &(ingest_ns, template_id, payload, flags)) in entries.iter().enumerate() {
                let seq = first_seq + idx as u64;
                let frame = LedgerFrame::new(seq, ingest_ns, template_id, payload, flags);
                std::ptr::write(dst, frame);
                dst = dst.add(1);
            }
        }

        // SAFETY: Superblock lives at offset 0 for lifetime of self.mmap; Release store publishes batch writes.
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.store(last_seq, Ordering::Release);

        self.next_seq = last_seq + 1;
        Ok(Some((first_seq, last_seq)))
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
    pub fn capacity_frames(&self) -> u64 {
        self.capacity_frames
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

    /// Return a contiguous zero-copy slice of committed [`LedgerFrame`] records
    /// for `[start_seq, end_seq]` without validating individual checksums.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::SegmentFull`] if `start_seq == 0` or `end_seq`
    /// exceeds the segment's committed sequence cursor.
    #[inline]
    pub fn frames_slice(
        &self,
        start_seq: u64,
        end_seq: u64,
    ) -> Result<&[LedgerFrame], LedgerError> {
        if start_seq == 0 {
            return Err(LedgerError::SegmentFull(0));
        }
        if end_seq < start_seq {
            return Ok(&[]);
        }
        let committed = self.committed_seq();
        if end_seq > committed {
            return Err(LedgerError::SegmentFull(end_seq));
        }
        let count = usize::try_from(end_seq - start_seq + 1)
            .map_err(|_| LedgerError::CapacityTooLarge(end_seq))?;
        let offset = frame_offset(start_seq)?;
        // SAFETY: start_seq >= 1, end_seq <= committed <= capacity_frames ensures
        // offset + count * 64 <= mmap.len(), and base mmap is page-aligned (>= 64B).
        let ptr = unsafe { self.mmap.as_ptr().add(offset).cast::<LedgerFrame>() };
        Ok(unsafe { std::slice::from_raw_parts(ptr, count) })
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

    /// Verify Castagnoli CRC32C checksums across all committed frames via
    /// contiguous slice iteration, returning the committed sequence count.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::CorruptFrame`] on the first frame whose checksum
    /// fails validation.
    pub fn verify_all(&self) -> Result<u64, LedgerError> {
        let committed = self.committed_seq();
        let slice = self.frames_slice(1, committed)?;
        for (idx, frame) in slice.iter().enumerate() {
            if !frame.verify_crc() {
                return Err(LedgerError::CorruptFrame {
                    seq: 1 + idx as u64,
                });
            }
        }
        Ok(committed)
    }

    /// Find the earliest sequence number whose `ingest_ns` is at or after
    /// `target_ns` using `O(log N)` binary search over the mapped segment.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::CorruptFrame`] if the matched frame fails CRC32C
    /// validation.
    pub fn find_seq_at_or_after_ns(&self, target_ns: u64) -> Result<Option<u64>, LedgerError> {
        let committed = self.committed_seq();
        let slice = self.frames_slice(1, committed)?;
        let idx = slice.partition_point(|frame| frame.ingest_ns < target_ns);
        if let Some(frame) = slice.get(idx) {
            let seq = 1 + idx as u64;
            if !frame.verify_crc() {
                return Err(LedgerError::CorruptFrame { seq });
            }
            Ok(Some(seq))
        } else {
            Ok(None)
        }
    }

    /// Replay frames `1..=min(target_seq, committed)` in sequence order with
    /// CRC32C verification and zero payload copies.
    ///
    /// # Errors
    ///
    /// Returns an error if a frame is outside the committed range or fails CRC32C
    /// validation.
    pub fn replay_zero_copy<F>(&self, target_seq: u64, handler: F) -> Result<u64, LedgerError>
    where
        F: FnMut(&LedgerFrame),
    {
        let limit = target_seq.min(self.committed_seq());
        self.replay_zero_copy_range(1, limit, handler)
    }

    /// Replay frames in `[start_seq, end_seq]` with CRC32C verification and
    /// zero per-frame atomic cursor loads.
    ///
    /// # Errors
    ///
    /// Returns an error if `start_seq == 0`, `end_seq` exceeds `committed_seq()`,
    /// or any frame fails CRC32C validation.
    pub fn replay_zero_copy_range<F>(
        &self,
        start_seq: u64,
        end_seq: u64,
        mut handler: F,
    ) -> Result<u64, LedgerError>
    where
        F: FnMut(&LedgerFrame),
    {
        let slice = self.frames_slice(start_seq, end_seq)?;
        for (idx, frame) in slice.iter().enumerate() {
            if !frame.verify_crc() {
                return Err(LedgerError::CorruptFrame {
                    seq: start_seq + idx as u64,
                });
            }
            handler(frame);
        }
        Ok(u64::try_from(slice.len()).unwrap_or(u64::MAX))
    }

    /// Replay frames `1..=min(target_seq, committed)` without per-frame CRC32C
    /// recomputation (for pre-verified or sealed segments).
    ///
    /// # Errors
    ///
    /// Returns an error if the segment slice bounds cannot be constructed.
    pub fn replay_zero_copy_unchecked<F>(
        &self,
        target_seq: u64,
        mut handler: F,
    ) -> Result<u64, LedgerError>
    where
        F: FnMut(&LedgerFrame),
    {
        let limit = target_seq.min(self.committed_seq());
        let slice = self.frames_slice(1, limit)?;
        for frame in slice {
            handler(frame);
        }
        Ok(limit)
    }
}
