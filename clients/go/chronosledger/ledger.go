// SPDX-License-Identifier: Apache-2.0
package chronosledger

import (
	"encoding/binary"
	"errors"
	"hash/crc32"
	"os"
	"syscall"
)

const (
	FrameBytes      = 64
	SuperblockBytes = 64
	SegmentMagic    = "CHRNSBE1"
)

var castagnoliTable = crc32.MakeTable(crc32.Castagnoli)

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
	file           *os.File
	data           []byte
	capacityFrames uint64
}

func ComputeFrameCRC32C(frame []byte) uint32 {
	c := crc32.Update(0, castagnoliTable, frame[0:16])
	return crc32.Update(c, castagnoliTable, frame[24:64])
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
	capFrames := binary.LittleEndian.Uint64(data[8:16])
	maxPossible := uint64((len(data) - SuperblockBytes) / FrameBytes)
	if capFrames > maxPossible {
		_ = syscall.Munmap(data)
		_ = f.Close()
		return nil, errors.New("truncated segment capacity exceeds mapped length")
	}
	return &SegmentReader{file: f, data: data, capacityFrames: capFrames}, nil
}

func (r *SegmentReader) CapacityFrames() uint64 {
	return r.capacityFrames
}

func (r *SegmentReader) CommittedSeq() uint64 {
	seq := binary.LittleEndian.Uint64(r.data[16:24])
	if seq > r.capacityFrames {
		return r.capacityFrames
	}
	return seq
}

func (r *SegmentReader) frameSlice(seq uint64) ([]byte, error) {
	committed := r.CommittedSeq()
	if seq == 0 || seq > committed {
		return nil, errors.New("sequence out of bounds")
	}
	idx := seq - 1
	if idx > uint64((len(r.data)-SuperblockBytes)/FrameBytes)-1 {
		return nil, errors.New("frame offset out of mapped bounds")
	}
	off := SuperblockBytes + int(idx)*FrameBytes
	return r.data[off : off+FrameBytes], nil
}

func (r *SegmentReader) ReadFrame(seq uint64, dst *LedgerFrame) error {
	b, err := r.frameSlice(seq)
	if err != nil {
		return err
	}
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

func (r *SegmentReader) ReadFrameVerified(seq uint64, dst *LedgerFrame) error {
	b, err := r.frameSlice(seq)
	if err != nil {
		return err
	}
	if binary.LittleEndian.Uint32(b[16:20]) != ComputeFrameCRC32C(b) {
		return errors.New("CRC32C checksum mismatch")
	}
	return r.ReadFrame(seq, dst)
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
