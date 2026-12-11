# SPDX-License-Identifier: Apache-2.0
import struct
from pathlib import Path
import pytest
from chronos_ledger import (
    FRAME_STRUCT,
    MmapSegmentReader,
    SEGMENT_MAGIC,
    crc32c_frame_bytes,
)


def _pack_frame(seq: int, ingest_ns: int, template_id: int, price: int, qty: int) -> bytes:
    raw = bytearray(
        FRAME_STRUCT.pack(
            seq, ingest_ns, 0, 0, 0, 32, template_id, 1, 3, price, qty, 0, 0, 1, 99, 1001, 0
        )
    )
    crc = crc32c_frame_bytes(raw)
    struct.pack_into("<I", raw, 16, crc)
    return bytes(raw)


def test_python_zero_copy_mmap_replay(tmp_path: Path) -> None:
    seg = tmp_path / "test.seg"
    header = SEGMENT_MAGIC + struct.pack("<QQ40x", 2, 2)
    f1 = _pack_frame(1, 1000, 46, 1384800, 500)
    f2 = _pack_frame(2, 1250, 100, 1384800, 300)
    seg.write_bytes(header + f1 + f2)

    with MmapSegmentReader(seg) as reader:
        assert reader.capacity_frames() == 2
        assert reader.committed_seq() == 2
        assert list(reader.iter_frames(start_seq=1, end_seq=0)) == []

        frames = list(reader.iter_frames(verify_crc=True))
        assert len(frames) == 2
        assert frames[0].price_mantissa == 1384800
        assert frames[1].template_id == 100

        with pytest.raises(IndexError):
            reader.frame_at(3)


def test_python_rejects_empty_or_corrupted_segment(tmp_path: Path) -> None:
    empty = tmp_path / "empty.seg"
    empty.write_bytes(b"")
    with pytest.raises(ValueError):
        MmapSegmentReader(empty)

    bad_crc = tmp_path / "corrupt.seg"
    header = SEGMENT_MAGIC + struct.pack("<QQ40x", 1, 1)
    frame = bytearray(_pack_frame(1, 1000, 46, 1384800, 500))
    frame[40] ^= 0x01
    bad_crc.write_bytes(header + bytes(frame))

    with MmapSegmentReader(bad_crc) as reader:
        with pytest.raises(ValueError, match="CRC32C mismatch"):
            reader.frame_at(1, verify_crc=True)
