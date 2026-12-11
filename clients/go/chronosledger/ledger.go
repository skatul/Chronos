// SPDX-License-Identifier: Apache-2.0
package chronosledger

import (
	"encoding/binary"
	"errors"
	"os"
	"syscall"
)

const (
	FrameBytes      = 64
	SuperblockBytes = 64
	SegmentMagic    = "CHRNSBE1"
)

type LedgerFrame struct {
	SeqNum        uint64
	IngestNs      uint64
	CRC32C        uint32
	FrameFlags    uint16
	TemplateID    uint16
	PriceMantissa int64
	Qty           int32
	Side          uint8
	ActionOrType  uint8
	VenueID       uint16
	RefID         uint64
	AuxA          int32
	AuxB          int32
}

type SegmentReader struct {
	file *os.File
	data []byte
}

func OpenSegment(path string) (*SegmentReader, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	info, err := f.Stat()
	if err != nil {
		_ = f.Close()
		return nil, err
	}
	if info.Size() < SuperblockBytes {
		_ = f.Close()
		return nil, errors.New("segment file too small")
	}
	data, err := syscall.Mmap(int(f.Fd()), 0, int(info.Size()), syscall.PROT_READ, syscall.MAP_SHARED)
	if err != nil {
		_ = f.Close()
		return nil, err
	}
	if string(data[:8]) != SegmentMagic {
		_ = syscall.Munmap(data)
		_ = f.Close()
		return nil, errors.New("invalid segment magic")
	}
	return &SegmentReader{file: f, data: data}, nil
}

func (r *SegmentReader) CommittedSeq() uint64 {
	return binary.LittleEndian.Uint64(r.data[16:24])
}

func (r *SegmentReader) ReadFrame(seq uint64, dst *LedgerFrame) error {
	if seq == 0 || seq > r.CommittedSeq() {
		return errors.New("sequence out of bounds")
	}
	off := SuperblockBytes + int(seq-1)*FrameBytes
	b := r.data[off : off+FrameBytes]
	dst.SeqNum = binary.LittleEndian.Uint64(b[0:8])
	dst.IngestNs = binary.LittleEndian.Uint64(b[8:16])
	dst.CRC32C = binary.LittleEndian.Uint32(b[16:20])
	dst.FrameFlags = binary.LittleEndian.Uint16(b[20:22])
	dst.TemplateID = binary.LittleEndian.Uint16(b[26:28])
	dst.PriceMantissa = int64(binary.LittleEndian.Uint64(b[32:40]))
	dst.Qty = int32(binary.LittleEndian.Uint32(b[40:44]))
	dst.Side = b[44]
	dst.ActionOrType = b[45]
	dst.VenueID = binary.LittleEndian.Uint16(b[46:48])
	dst.RefID = binary.LittleEndian.Uint64(b[48:56])
	dst.AuxA = int32(binary.LittleEndian.Uint32(b[56:60]))
	dst.AuxB = int32(binary.LittleEndian.Uint32(b[60:64]))
	return nil
}

func (r *SegmentReader) Close() error {
	if r.data != nil {
		_ = syscall.Munmap(r.data)
		r.data = nil
	}
	if r.file != nil {
		return r.file.Close()
	}
	return nil
}
