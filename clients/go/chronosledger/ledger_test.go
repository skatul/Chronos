// SPDX-License-Identifier: Apache-2.0
package chronosledger

import (
	"encoding/binary"
	"os"
	"path/filepath"
	"testing"
)

func TestOpenAndReadSegment(t *testing.T) {
	path := filepath.Join(t.TempDir(), "go_test.seg")
	buf := make([]byte, SuperblockBytes+FrameBytes)
	copy(buf[:8], SegmentMagic)
	binary.LittleEndian.PutUint64(buf[8:16], 1)
	binary.LittleEndian.PutUint64(buf[16:24], 1)

	off := SuperblockBytes
	binary.LittleEndian.PutUint64(buf[off:off+8], 1)
	binary.LittleEndian.PutUint64(buf[off+8:off+16], 1765428600000000000)
	binary.LittleEndian.PutUint16(buf[off+26:off+28], 46)
	binary.LittleEndian.PutUint64(buf[off+32:off+40], uint64(1384800))
	binary.LittleEndian.PutUint32(buf[off+40:off+44], 750)

	if err := os.WriteFile(path, buf, 0o600); err != nil {
		t.Fatal(err)
	}

	reader, err := OpenSegment(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()

	if reader.CommittedSeq() != 1 {
		t.Fatalf("expected seq 1, got %d", reader.CommittedSeq())
	}

	var frame LedgerFrame
	if err := reader.ReadFrame(1, &frame); err != nil {
		t.Fatal(err)
	}
	if frame.Qty != 750 || frame.PriceMantissa != 1384800 {
		t.Fatalf("unexpected decoded frame: %+v", frame)
	}
}
