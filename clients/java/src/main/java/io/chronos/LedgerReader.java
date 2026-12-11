// SPDX-License-Identifier: Apache-2.0
package io.chronos;

import java.io.IOException;
import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.zip.CRC32C;

public final class LedgerReader implements AutoCloseable {
    private static final int SUPERBLOCK_BYTES = 64;
    private static final int FRAME_BYTES = 64;
    private static final byte[] MAGIC = "CHRNSBE1".getBytes(StandardCharsets.US_ASCII);
    private static final ValueLayout.OfLong LE_LONG =
            ValueLayout.JAVA_LONG_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    private static final ValueLayout.OfInt LE_INT =
            ValueLayout.JAVA_INT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    private static final ValueLayout.OfShort LE_SHORT =
            ValueLayout.JAVA_SHORT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);

    private final Arena arena;
    private final FileChannel channel;
    private final MemorySegment segment;
    private final long capacityFrames;

    public LedgerReader(Path path) throws IOException {
        this.arena = Arena.ofShared();
        this.channel = FileChannel.open(path, StandardOpenOption.READ);
        long size = channel.size();
        if (size < SUPERBLOCK_BYTES) {
            arena.close();
            channel.close();
            throw new IOException("Segment smaller than 64-byte superblock");
        }
        this.segment = channel.map(FileChannel.MapMode.READ_ONLY, 0, size, arena);
        for (int i = 0; i < MAGIC.length; i++) {
            if (segment.get(ValueLayout.JAVA_BYTE, i) != MAGIC[i]) {
                close();
                throw new IOException("Invalid Chronos segment magic header");
            }
        }
        long cap = segment.get(LE_LONG, 8);
        if (cap < 0 || cap > (size - SUPERBLOCK_BYTES) / FRAME_BYTES) {
            close();
            throw new IOException("Truncated Chronos segment");
        }
        this.capacityFrames = cap;
    }

    public long capacityFrames() {
        return capacityFrames;
    }

    public long committedSeq() {
        return Math.min(segment.get(LE_LONG, 16), capacityFrames);
    }

    private long frameOffset(long seq) {
        if (seq < 1 || seq > committedSeq()) {
            throw new IndexOutOfBoundsException("Sequence out of bounds: " + seq);
        }
        return SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
    }

    public boolean verifyFrameCrc(long seq) {
        long base = frameOffset(seq);
        byte[] head = segment.asSlice(base, 16).toArray(ValueLayout.JAVA_BYTE);
        byte[] tail = segment.asSlice(base + 24, 40).toArray(ValueLayout.JAVA_BYTE);
        CRC32C crc = new CRC32C();
        crc.update(head, 0, head.length);
        crc.update(tail, 0, tail.length);
        int expected = segment.get(LE_INT, base + 16);
        return (int) crc.getValue() == expected;
    }

    public long seqNumAt(long seq) {
        return segment.get(LE_LONG, frameOffset(seq));
    }

    public long ingestNsAt(long seq) {
        return segment.get(LE_LONG, frameOffset(seq) + 8);
    }

    public int templateIdAt(long seq) {
        return Short.toUnsignedInt(segment.get(LE_SHORT, frameOffset(seq) + 26));
    }

    public long priceMantissaAt(long seq) {
        return segment.get(LE_LONG, frameOffset(seq) + 32);
    }

    public int qtyAt(long seq) {
        return segment.get(LE_INT, frameOffset(seq) + 40);
    }

    @Override
    public void close() throws IOException {
        arena.close();
        channel.close();
    }
}
