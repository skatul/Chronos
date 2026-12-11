// SPDX-License-Identifier: Apache-2.0
package io.chronos;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import static org.junit.jupiter.api.Assertions.assertEquals;

class LedgerReaderTest {
    @Test
    void readsMappedSbeFrameZeroCopy(@TempDir Path tempDir) throws Exception {
        Path seg = tempDir.resolve("java_test.seg");
        ByteBuffer buf = ByteBuffer.allocate(128).order(ByteOrder.LITTLE_ENDIAN);
        buf.put("CHRNSBE1".getBytes());
        buf.putLong(8, 1L);
        buf.putLong(16, 1L);
        buf.putLong(64, 1L);
        buf.putLong(72, 1765428600000000000L);
        buf.putShort(90, (short) 46);
        buf.putLong(96, 1384800L);
        buf.putInt(104, 900);
        Files.write(seg, buf.array());

        try (LedgerReader reader = new LedgerReader(seg)) {
            assertEquals(1L, reader.committedSeq());
            assertEquals(46, reader.templateIdAt(1));
            assertEquals(1384800L, reader.priceMantissaAt(1));
            assertEquals(900, reader.qtyAt(1));
        }
    }
}
