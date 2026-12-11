# SPDX-License-Identifier: Apache-2.0
"""Chronos Python zero-copy client (mmap + memoryview)."""

from __future__ import annotations

import mmap
import os
import struct
from dataclasses import dataclass
from typing import Iterator

SEGMENT_MAGIC = b"CHRNSBE1"
FRAME_SIZE = 64
SUPERBLOCK_SIZE = 64

FRAME_STRUCT = struct.Struct("<QQIHHHHHHqiBBHQii")
assert FRAME_STRUCT.size == FRAME_SIZE


def _build_crc32c_table() -> tuple[int, ...]:
    poly = 0x82F63B78
    table: list[int] = []
    for i in range(256):
        c = i
        for _ in range(8):
            c = ((c >> 1) ^ poly) if (c & 1) else (c >> 1)
        table.append(c)
    return tuple(table)


_CRC32C_TABLE = _build_crc32c_table()


def crc32c_frame_bytes(frame_bytes: memoryview | bytes) -> int:
    """Compute Castagnoli CRC32C over bytes [0..16] and [24..64]."""
    c = 0xFFFFFFFF
    table = _CRC32C_TABLE
    for b in frame_bytes[0:16]:
        c = table[(c ^ b) & 0xFF] ^ (c >> 8)
    for b in frame_bytes[24:64]:
        c = table[(c ^ b) & 0xFF] ^ (c >> 8)
    return c ^ 0xFFFFFFFF


@dataclass(slots=True, frozen=True)
class LedgerFrame:
    seq_num: int
    ingest_ns: int
    crc32c: int
    frame_flags: int
    template_id: int
    price_mantissa: int
    qty: int
    side: int
    action_or_type: int
    venue_id: int
    ref_id: int
    aux_a: int
    aux_b: int


class MmapSegmentReader:
    """Zero-copy Python reader over Chronos .seg files using OS mmap."""

    def __init__(self, path: str | os.PathLike[str]) -> None:
        self._fd = os.open(path, os.O_RDONLY)
        self._mm: mmap.mmap | None = None
        self._mv: memoryview | None = None
        try:
            st = os.fstat(self._fd)
            if st.st_size < SUPERBLOCK_SIZE:
                raise ValueError("Segment file smaller than 64-byte superblock")
            self._mm = mmap.mmap(self._fd, 0, access=mmap.ACCESS_READ)
            self._mv = memoryview(self._mm)
            if self._mv[:8].tobytes() != SEGMENT_MAGIC:
                raise ValueError("Invalid Chronos segment magic header")
            self._capacity = int.from_bytes(self._mv[8:16], "little", signed=False)
            if len(self._mv) < SUPERBLOCK_SIZE + self._capacity * FRAME_SIZE:
                raise ValueError("Truncated Chronos segment")
        except Exception:
            self.close()
            raise

    def capacity_frames(self) -> int:
        return self._capacity

    def committed_seq(self) -> int:
        assert self._mv is not None
        return min(int.from_bytes(self._mv[16:24], "little", signed=False), self._capacity)

    def frame_at(self, seq_num: int, *, verify_crc: bool = False) -> LedgerFrame:
        if seq_num < 1 or seq_num > self.committed_seq():
            raise IndexError(f"Sequence {seq_num} out of bounds")
        assert self._mv is not None
        offset = SUPERBLOCK_SIZE + (seq_num - 1) * FRAME_SIZE
        if offset + FRAME_SIZE > len(self._mv):
            raise ValueError(f"Frame {seq_num} exceeds mapped segment length")
        raw_frame = self._mv[offset : offset + FRAME_SIZE]
        unpacked = FRAME_STRUCT.unpack_from(raw_frame, 0)
        if verify_crc and unpacked[2] != crc32c_frame_bytes(raw_frame):
            raise ValueError(f"CRC32C mismatch at sequence {seq_num}")
        return LedgerFrame(
            seq_num=unpacked[0],
            ingest_ns=unpacked[1],
            crc32c=unpacked[2],
            frame_flags=unpacked[3],
            template_id=unpacked[6],
            price_mantissa=unpacked[9],
            qty=unpacked[10],
            side=unpacked[11],
            action_or_type=unpacked[12],
            venue_id=unpacked[13],
            ref_id=unpacked[14],
            aux_a=unpacked[15],
            aux_b=unpacked[16],
        )

    def iter_frames(
        self,
        start_seq: int = 1,
        end_seq: int | None = None,
        *,
        verify_crc: bool = False,
    ) -> Iterator[LedgerFrame]:
        if start_seq < 1:
            raise IndexError(f"start_seq must be >= 1, got {start_seq}")
        committed = self.committed_seq()
        limit = min(end_seq if end_seq is not None else committed, committed)
        for seq in range(start_seq, limit + 1):
            yield self.frame_at(seq, verify_crc=verify_crc)

    def close(self) -> None:
        if self._mv is not None:
            self._mv.release()
            self._mv = None
        if self._mm is not None:
            self._mm.close()
            self._mm = None
        if self._fd >= 0:
            os.close(self._fd)
            self._fd = -1

    def __enter__(self) -> MmapSegmentReader:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()
