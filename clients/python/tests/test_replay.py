# SPDX-License-Identifier: Apache-2.0
import struct
from pathlib import Path
import pytest
from chronos_ledger import FRAME_STRUCT, MmapSegmentReader, SEGMENT_MAGIC


def test_python_zero_copy_mmap_replay(tmp_path: Path) -> None:
    seg = tmp_path / "test.seg"
    header = SEGMENT_MAGIC + struct.pack("<QQ40x", 4, 2)
    f1 = FRAME_STRUCT.pack(1, 1000, 0, 0, 32, 46, 1, 3, 1384800, 500, 0, 0, 1, 99, 1001, 0)
    f2 = FRAME_STRUCT.pack(2, 1250, 0, 0, 32, 100, 1, 3, 1384800, 300, 0, 2, 1, 99, 1001, 0)
    seg.write_bytes(header + f1 + f2)

    with MmapSegmentReader(seg) as reader:
        assert reader.committed_seq() == 2
        frames = list(reader.iter_frames())
        assert len(frames) == 2
        assert frames[0].price_mantissa == 1384800
        assert frames[1].template_id == 100

        with pytest.raises(IndexError):
            reader.frame_at(3)
