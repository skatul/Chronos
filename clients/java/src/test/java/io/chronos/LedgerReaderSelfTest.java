// SPDX-License-Identifier: Apache-2.0
package io.chronos;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.CRC32C;

public final class LedgerReaderSelfTest {
    public static void main(String[] args) throws Exception {
        Path tempDir = Files.createTempDirectory("chronos_java_test");
        Path seg = tempDir.resolve("java_self_test.seg");

        ByteBuffer buf = ByteBuffer.allocate(128).order(ByteOrder.LITTLE_ENDIAN);
        buf.put("CHRNSBE1".getBytes());
        buf.putLong(8, 1L);
        buf.putLong(16, 1L);
        buf.putLong(64, 1L);
        buf.putLong(72, 1765428600000000000L);
        buf.putShort(88, (short) 32);
        buf.putShort(90, (short) 46);
        buf.putShort(92, (short) 1);
        buf.putShort(94, (short) 3);
        buf.putLong(96, 1384800L);
        buf.putInt(104, 900);

        byte[] raw = buf.array();
        CRC32C crc = new CRC32C();
        crc.update(raw, 64, 16);
        crc.update(raw, 88, 40);
        buf.putInt(80, (int) crc.getValue());
        Files.write(seg, raw);

        try (LedgerReader reader = new LedgerReader(seg)) {
            if (reader.committedSeq() != 1L) throw new AssertionError("committedSeq != 1");
            if (reader.templateIdAt(1) != 46) throw new AssertionError("templateId != 46");
            if (reader.priceMantissaAt(1) != 1384800L) throw new AssertionError("price != 1384800");
            if (reader.qtyAt(1) != 900) throw new AssertionError("qty != 900");
            if (!reader.verifyFrameCrc(1)) throw new AssertionError("CRC verification failed");
        }
        Files.deleteIfExists(seg);
        Files.deleteIfExists(tempDir);
        System.out.println("JAVA21_OK");
    }
}
