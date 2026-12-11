// SPDX-License-Identifier: Apache-2.0
//! Append-only memory-mapped segment store with zero-copy replay tracks.
#![allow(clippy::cast_ptr_alignment)]

use crate::sbe::{LedgerFrame, SbeFixedPayload, SbeTemplateId};
use memmap2::{Mmap, MmapMut, MmapOptions};
use std::fs::{self, File, OpenOptions};
use std::path::{Path, PathBuf};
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
    #[error("Invalid rolling segment capacity: {0}")]
    InvalidRollingCapacity(u64),
    #[error("Rolling segment prefix must be a single filename component")]
    InvalidRollingPrefix,
    #[error("Segment {path} has capacity {actual}, expected {expected}")]
    CapacityMismatch {
        path: PathBuf,
        expected: u64,
        actual: u64,
    },
    #[error("Cannot append after incomplete segment {0}")]
    IncompleteSegment(PathBuf),
    #[error("Rolling segment indexes must be contiguous starting at 1")]
    SegmentIndexGap,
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
    /// Create a preallocated ledger segment, truncating any existing file at
    /// `path`. Use [`Self::create_new`] when existing data must be preserved.
    ///
    /// # Errors
    ///
    /// Returns an error if the requested capacity exceeds the platform's address
    /// space or if the segment file cannot be created or mapped.
    pub fn create(path: impl AsRef<Path>, capacity_frames: u64) -> Result<Self, LedgerError> {
        Self::create_inner(path.as_ref(), capacity_frames, false)
    }

    /// Create a new segment without replacing an existing file.
    ///
    /// # Errors
    ///
    /// Returns an error if the path already exists, the requested capacity
    /// exceeds the platform's address space, or the file cannot be mapped.
    pub fn create_new(path: impl AsRef<Path>, capacity_frames: u64) -> Result<Self, LedgerError> {
        Self::create_inner(path.as_ref(), capacity_frames, true)
    }

    fn create_inner(
        path: &Path,
        capacity_frames: u64,
        exclusive: bool,
    ) -> Result<Self, LedgerError> {
        let total_bytes = segment_size(capacity_frames)?;
        let mut options = OpenOptions::new();
        options.read(true).write(true);
        if exclusive {
            options.create_new(true);
        } else {
            options.create(true).truncate(true);
        }
        let file = options.open(path)?;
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
        let batch_len =
            u64::try_from(entries.len()).map_err(|_| LedgerError::CapacityTooLarge(u64::MAX))?;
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

/// Append across numbered segment files, rotating when the configured capacity
/// is reached. Segment files are named `<prefix>-0001.seg`, `<prefix>-0002.seg`,
/// and so on; existing segments are resumed without truncation.
pub struct MmapLedgerRotatingWriter {
    directory: PathBuf,
    prefix: String,
    capacity_frames: u64,
    segment_index: u64,
    prior_frames: u64,
    writer: MmapLedgerWriter,
}

impl MmapLedgerRotatingWriter {
    /// Open or create a numbered rolling segment set.
    ///
    /// # Errors
    ///
    /// Returns an error for zero capacity, invalid/non-contiguous existing
    /// segments, a capacity mismatch, or an I/O failure.
    pub fn open(
        directory: impl AsRef<Path>,
        prefix: impl Into<String>,
        capacity_frames: u64,
    ) -> Result<Self, LedgerError> {
        if capacity_frames == 0 {
            return Err(LedgerError::InvalidRollingCapacity(capacity_frames));
        }
        let directory = directory.as_ref().to_path_buf();
        let prefix = prefix.into();
        if Path::new(&prefix)
            .file_name()
            .and_then(|name| name.to_str())
            != Some(prefix.as_str())
        {
            return Err(LedgerError::InvalidRollingPrefix);
        }
        fs::create_dir_all(&directory)?;
        let paths = rolling_segment_paths(&directory, &prefix)?;
        let Some((last_index, last_path)) = paths.last() else {
            let segment_index = 1;
            let writer = MmapLedgerWriter::create_new(
                rolling_segment_path(&directory, &prefix, segment_index),
                capacity_frames,
            )?;
            return Ok(Self {
                directory,
                prefix,
                capacity_frames,
                segment_index,
                prior_frames: 0,
                writer,
            });
        };

        let mut prior_frames = 0u64;
        for (position, (index, path)) in paths.iter().enumerate() {
            if *index != position as u64 + 1 {
                return Err(LedgerError::SegmentIndexGap);
            }
            let reader = MmapLedgerReader::open(path)?;
            if reader.capacity_frames() != capacity_frames {
                return Err(LedgerError::CapacityMismatch {
                    path: path.clone(),
                    expected: capacity_frames,
                    actual: reader.capacity_frames(),
                });
            }
            let committed = reader.committed_seq();
            let is_last = position + 1 == paths.len();
            if !is_last && committed != capacity_frames {
                return Err(LedgerError::IncompleteSegment(path.clone()));
            }
            prior_frames = prior_frames
                .checked_add(committed)
                .ok_or(LedgerError::CapacityTooLarge(u64::MAX))?;
        }

        let last_reader = MmapLedgerReader::open(last_path)?;
        if last_reader.committed_seq() < capacity_frames {
            let writer = MmapLedgerWriter::open_append(last_path)?;
            return Ok(Self {
                directory,
                prefix,
                capacity_frames,
                segment_index: *last_index,
                prior_frames: prior_frames - last_reader.committed_seq(),
                writer,
            });
        }

        let segment_index = last_index
            .checked_add(1)
            .ok_or(LedgerError::CapacityTooLarge(*last_index))?;
        let writer = MmapLedgerWriter::create_new(
            rolling_segment_path(&directory, &prefix, segment_index),
            capacity_frames,
        )?;
        Ok(Self {
            directory,
            prefix,
            capacity_frames,
            segment_index,
            prior_frames,
            writer,
        })
    }

    #[inline]
    #[must_use]
    pub fn committed_seq(&self) -> u64 {
        self.prior_frames + self.writer.next_seq() - 1
    }

    #[inline]
    #[must_use]
    pub fn current_path(&self) -> PathBuf {
        rolling_segment_path(&self.directory, &self.prefix, self.segment_index)
    }

    fn rotate_if_full(&mut self) -> Result<(), LedgerError> {
        if self.writer.next_seq() <= self.capacity_frames {
            return Ok(());
        }
        self.prior_frames = self
            .prior_frames
            .checked_add(self.capacity_frames)
            .ok_or(LedgerError::CapacityTooLarge(u64::MAX))?;
        self.segment_index = self
            .segment_index
            .checked_add(1)
            .ok_or(LedgerError::CapacityTooLarge(self.segment_index))?;
        self.writer = MmapLedgerWriter::create_new(
            rolling_segment_path(&self.directory, &self.prefix, self.segment_index),
            self.capacity_frames,
        )?;
        Ok(())
    }

    /// Append one frame and return its logical sequence across all segments.
    ///
    /// # Errors
    ///
    /// Returns an error if creating a rotated segment or appending the frame
    /// fails.
    pub fn append(
        &mut self,
        ingest_ns: u64,
        template_id: SbeTemplateId,
        payload: SbeFixedPayload,
        flags: u16,
    ) -> Result<u64, LedgerError> {
        self.rotate_if_full()?;
        let local_seq = self.writer.append(ingest_ns, template_id, payload, flags)?;
        self.prior_frames
            .checked_add(local_seq)
            .ok_or(LedgerError::CapacityTooLarge(u64::MAX))
    }

    /// Append a batch, splitting it at segment boundaries. Each segment-sized
    /// portion is committed independently.
    ///
    /// # Errors
    ///
    /// Returns an error if any segment creation or batch append fails. Earlier
    /// portions may already be committed; use [`Self::committed_seq`] to inspect
    /// progress before retrying.
    pub fn append_batch(
        &mut self,
        entries: &[(u64, SbeTemplateId, SbeFixedPayload, u16)],
    ) -> Result<Option<(u64, u64)>, LedgerError> {
        if entries.is_empty() {
            return Ok(None);
        }
        let first_logical = self
            .committed_seq()
            .checked_add(1)
            .ok_or(LedgerError::CapacityTooLarge(u64::MAX))?;
        let mut offset = 0usize;
        while offset < entries.len() {
            self.rotate_if_full()?;
            let available = self.capacity_frames - self.writer.next_seq() + 1;
            let take = usize::try_from(available)
                .unwrap_or(usize::MAX)
                .min(entries.len() - offset);
            self.writer.append_batch(&entries[offset..offset + take])?;
            offset += take;
        }
        Ok(Some((first_logical, self.committed_seq())))
    }

    /// Flush the current segment's mapped writes to the operating system.
    ///
    /// # Errors
    ///
    /// Returns an I/O error if the mapping cannot be flushed.
    pub fn flush_sync(&self) -> Result<(), LedgerError> {
        self.writer.flush_sync()
    }
}

fn rolling_segment_path(directory: &Path, prefix: &str, index: u64) -> PathBuf {
    directory.join(format!("{prefix}-{index:04}.seg"))
}

fn rolling_segment_paths(
    directory: &Path,
    prefix: &str,
) -> Result<Vec<(u64, PathBuf)>, LedgerError> {
    let stem = format!("{prefix}-");
    let mut paths = Vec::new();
    for entry in fs::read_dir(directory)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        let Some(index) = name
            .strip_prefix(&stem)
            .and_then(|suffix| suffix.strip_suffix(".seg"))
            .and_then(|number| number.parse::<u64>().ok())
        else {
            continue;
        };
        if index == 0 {
            return Err(LedgerError::SegmentIndexGap);
        }
        paths.push((index, path));
    }
    paths.sort_unstable_by_key(|(index, _)| *index);
    for (position, (index, _)) in paths.iter().enumerate() {
        if *index != position as u64 + 1 {
            return Err(LedgerError::SegmentIndexGap);
        }
    }
    Ok(paths)
}

pub struct MmapLedgerReader {
    _file: File,
    mmap: Mmap,
    capacity_frames: u64,
}

struct SegmentSpan {
    logical_start: u64,
    logical_end: u64,
    reader: MmapLedgerReader,
}

/// Read a caller-ordered set of segments as one logical, 1-based frame stream.
///
/// Segment-local sequence numbers restart at 1; replay APIs expose the
/// concatenated logical sequence instead.
pub struct MmapLedgerSetReader {
    segments: Vec<SegmentSpan>,
    committed_seq: u64,
}

impl MmapLedgerSetReader {
    /// Open segments in logical order. Empty segments are ignored.
    ///
    /// # Errors
    ///
    /// Returns an error if any segment is invalid or the aggregate sequence
    /// count overflows.
    pub fn open<P: AsRef<Path>>(paths: &[P]) -> Result<Self, LedgerError> {
        let mut segments = Vec::with_capacity(paths.len());
        let mut committed_seq = 0u64;
        for path in paths {
            let reader = MmapLedgerReader::open(path)?;
            let count = reader.committed_seq();
            if count == 0 {
                continue;
            }
            let logical_start = committed_seq
                .checked_add(1)
                .ok_or(LedgerError::CapacityTooLarge(u64::MAX))?;
            committed_seq = committed_seq
                .checked_add(count)
                .ok_or(LedgerError::CapacityTooLarge(u64::MAX))?;
            segments.push(SegmentSpan {
                logical_start,
                logical_end: committed_seq,
                reader,
            });
        }
        Ok(Self {
            segments,
            committed_seq,
        })
    }

    /// Open numbered rolling segments from a directory in index order.
    ///
    /// # Errors
    ///
    /// Returns an error if the directory cannot be read or any segment is
    /// invalid.
    pub fn open_rolling(directory: impl AsRef<Path>, prefix: &str) -> Result<Self, LedgerError> {
        let paths = rolling_segment_paths(directory.as_ref(), prefix)?
            .into_iter()
            .map(|(_, path)| path)
            .collect::<Vec<_>>();
        Self::open(&paths)
    }

    #[inline]
    #[must_use]
    pub fn committed_seq(&self) -> u64 {
        self.committed_seq
    }

    fn segment_for_seq(&self, seq: u64) -> Result<&SegmentSpan, LedgerError> {
        if seq == 0 || seq > self.committed_seq {
            return Err(LedgerError::SegmentFull(seq));
        }
        let idx = self
            .segments
            .partition_point(|segment| segment.logical_end < seq);
        self.segments.get(idx).ok_or(LedgerError::SegmentFull(seq))
    }
}

/// Abstraction over a single segment or a logically concatenated segment set.
pub trait LedgerFrameSource {
    fn committed_seq(&self) -> u64;

    /// Visit a 1-based logical sequence range. Returning `false` stops iteration.
    ///
    /// # Errors
    ///
    /// Returns an error if the requested sequence range is invalid or outside
    /// the committed range.
    fn visit_range(
        &self,
        start_seq: u64,
        end_seq: u64,
        visitor: &mut dyn FnMut(&LedgerFrame, u64) -> bool,
    ) -> Result<(), LedgerError>;

    /// Get an unvalidated frame by logical sequence number.
    ///
    /// # Errors
    ///
    /// Returns [`LedgerError::SegmentFull`] when the sequence is outside the
    /// committed range.
    fn frame_at_logical(&self, seq: u64) -> Result<(&LedgerFrame, u64), LedgerError>;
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

impl LedgerFrameSource for MmapLedgerReader {
    fn committed_seq(&self) -> u64 {
        MmapLedgerReader::committed_seq(self)
    }

    fn visit_range(
        &self,
        start_seq: u64,
        end_seq: u64,
        visitor: &mut dyn FnMut(&LedgerFrame, u64) -> bool,
    ) -> Result<(), LedgerError> {
        let frames = self.frames_slice(start_seq, end_seq)?;
        for (idx, frame) in frames.iter().enumerate() {
            if !visitor(frame, start_seq + idx as u64) {
                break;
            }
        }
        Ok(())
    }

    fn frame_at_logical(&self, seq: u64) -> Result<(&LedgerFrame, u64), LedgerError> {
        let frame = self
            .frames_slice(seq, seq)?
            .first()
            .ok_or(LedgerError::SegmentFull(seq))?;
        Ok((frame, seq))
    }
}

impl LedgerFrameSource for MmapLedgerSetReader {
    fn committed_seq(&self) -> u64 {
        self.committed_seq
    }

    fn visit_range(
        &self,
        start_seq: u64,
        end_seq: u64,
        visitor: &mut dyn FnMut(&LedgerFrame, u64) -> bool,
    ) -> Result<(), LedgerError> {
        if start_seq == 0 {
            return Err(LedgerError::SegmentFull(0));
        }
        if end_seq < start_seq {
            return Ok(());
        }
        if end_seq > self.committed_seq {
            return Err(LedgerError::SegmentFull(end_seq));
        }
        for segment in &self.segments {
            let overlap_start = start_seq.max(segment.logical_start);
            let overlap_end = end_seq.min(segment.logical_end);
            if overlap_start > overlap_end {
                continue;
            }
            let local_start = overlap_start - segment.logical_start + 1;
            let local_end = overlap_end - segment.logical_start + 1;
            for (idx, frame) in segment
                .reader
                .frames_slice(local_start, local_end)?
                .iter()
                .enumerate()
            {
                if !visitor(frame, overlap_start + idx as u64) {
                    return Ok(());
                }
            }
        }
        Ok(())
    }

    fn frame_at_logical(&self, seq: u64) -> Result<(&LedgerFrame, u64), LedgerError> {
        let segment = self.segment_for_seq(seq)?;
        let local_seq = seq - segment.logical_start + 1;
        let frame = segment
            .reader
            .frames_slice(local_seq, local_seq)?
            .first()
            .ok_or(LedgerError::SegmentFull(seq))?;
        Ok((frame, seq))
    }
}
