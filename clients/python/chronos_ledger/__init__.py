# SPDX-License-Identifier: Apache-2.0
"""Chronos Ledger Python Zero-Copy Client (mmap + memoryview)."""

from __future__ import annotations

import mmap
import os
import struct
from dataclasses import dataclass
from typing import Iterator

SEGMENT_MAGIC = b"CHRNSBE1"
FRAME_SIZE = 64
SUPERBLOCK_SIZE = 64

FRAME_STRUCT = struct.Struct("<QQIHHHHqibBHqii")
assert FRAME_STRUCT.size == FRAME_SIZE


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
        self._mm = mmap.mmap(self._fd, 0, access=mmap.ACCESS_READ)
        self._mv = memoryview(self._mm)
        if self._mv[:8].tobytes() != SEGMENT_MAGIC:
            self.close()
            raise ValueError("Invalid Chronos segment magic header")

    def committed_seq(self) -> int:
        return int.from_bytes(self._mv[16:24], "little", signed=False)

    def frame_at(self, seq_num: int) -> LedgerFrame:
        if seq_num < 1 or seq_num > self.committed_seq():
            raise IndexError(f"Sequence {seq_num} out of bounds")
        offset = SUPERBLOCK_SIZE + (seq_num - 1) * FRAME_SIZE
        unpacked = FRAME_STRUCT.unpack_from(self._mv, offset)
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

    def iter_frames(self, start_seq: int = 1, end_seq: int | None = None) -> Iterator[LedgerFrame]:
        limit = min(end_seq or self.committed_seq(), self.committed_seq())
        for seq in range(start_seq, limit + 1):
            yield self.frame_at(seq)

    def close(self) -> None:
        self._mv.release()
        self._mm.close()
        os.close(self._fd)

    def __enter__(self) -> MmapSegmentReader:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()
