// SPDX-License-Identifier: Apache-2.0
package io.chronos;

import java.io.IOException;
import java.lang.foreign.Arena;
import java.lang.foreign.MemorySegment;
import java.lang.foreign.ValueLayout;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;

public final class LedgerReader implements AutoCloseable {
    private static final int SUPERBLOCK_BYTES = 64;
    private static final int FRAME_BYTES = 64;
    private static final ValueLayout.OfLong LE_LONG =
            ValueLayout.JAVA_LONG_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    private static final ValueLayout.OfInt LE_INT =
            ValueLayout.JAVA_INT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);
    private static final ValueLayout.OfShort LE_SHORT =
            ValueLayout.JAVA_SHORT_UNALIGNED.withOrder(ByteOrder.LITTLE_ENDIAN);

    private final Arena arena;
    private final FileChannel channel;
    private final MemorySegment segment;

    public LedgerReader(Path path) throws IOException {
        this.arena = Arena.ofShared();
        this.channel = FileChannel.open(path, StandardOpenOption.READ);
        this.segment = channel.map(FileChannel.MapMode.READ_ONLY, 0, channel.size(), arena);
    }

    public long committedSeq() {
        return segment.get(LE_LONG, 16);
    }

    public long seqNumAt(long seq) {
        long base = SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
        return segment.get(LE_LONG, base);
    }

    public long ingestNsAt(long seq) {
        long base = SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
        return segment.get(LE_LONG, base + 8);
    }

    public int templateIdAt(long seq) {
        long base = SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
        return Short.toUnsignedInt(segment.get(LE_SHORT, base + 26));
    }

    public long priceMantissaAt(long seq) {
        long base = SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
        return segment.get(LE_LONG, base + 32);
    }

    public int qtyAt(long seq) {
        long base = SUPERBLOCK_BYTES + (seq - 1) * FRAME_BYTES;
        return segment.get(LE_INT, base + 40);
    }

    @Override
    public void close() throws IOException {
        arena.close();
        channel.close();
    }
}
