// SPDX-License-Identifier: Apache-2.0
#include "chronos_ledger.hpp"
#include <cassert>
#include <fstream>
#include <stdexcept>
#include <vector>

int main() {
    static_assert(sizeof(chronos::LedgerFrame) == 64);
    static_assert(alignof(chronos::LedgerFrame) == 64);

    std::vector<uint8_t> buf(64 * 3, 0);
    const char magic[] = "CHRNSBE1";
    std::memcpy(buf.data(), magic, 8);
    uint64_t cap = 2, committed = 2;
    std::memcpy(buf.data() + 8, &cap, 8);
    std::memcpy(buf.data() + 16, &committed, 8);

    chronos::LedgerFrame f1{};
    f1.seq_num = 1;
    f1.ingest_ns = 1765428600000000000ULL;
    f1.sbe_header.block_length = 32;
    f1.sbe_header.template_id = 46;
    f1.sbe_header.schema_id = 1;
    f1.sbe_header.version = 3;
    f1.payload.price_mantissa = 1384800;
    f1.payload.qty = 600;
    f1.crc32c = chronos::compute_frame_crc32c(f1);
    std::memcpy(buf.data() + 64, &f1, 64);

    chronos::LedgerFrame f2 = f1;
    f2.seq_num = 2;
    f2.payload.qty = 450;
    f2.crc32c = chronos::compute_frame_crc32c(f2);
    std::memcpy(buf.data() + 128, &f2, 64);

    const std::string tmp = "/tmp/chronos_cpp_test.seg";
    {
        std::ofstream out(tmp, std::ios::binary);
        out.write(reinterpret_cast<const char*>(buf.data()), static_cast<std::streamsize>(buf.size()));
    }

    chronos::MmapReplayView view(tmp);
    assert(view.capacity_frames() == 2);
    assert(view.committed_seq() == 2);

    int total_qty = 0;
    view.replay_range_verified(1, 2, [&](const chronos::LedgerFrame& frame) {
        total_qty += frame.payload.qty;
    });
    assert(total_qty == 1050);

    bool caught_seq_zero = false;
    try {
        view.replay_range(0, 2, [](const chronos::LedgerFrame&) {});
    } catch (const std::out_of_range&) {
        caught_seq_zero = true;
    }
    assert(caught_seq_zero);

    // Corrupt frame 2 and confirm CRC verification detects it
    buf[128 + 40] ^= 0x01;
    {
        std::ofstream out(tmp, std::ios::binary);
        out.write(reinterpret_cast<const char*>(buf.data()), static_cast<std::streamsize>(buf.size()));
    }
    chronos::MmapReplayView corrupt_view(tmp);
    bool caught_crc = false;
    try {
        corrupt_view.replay_range_verified(1, 2, [](const chronos::LedgerFrame&) {});
    } catch (const std::runtime_error&) {
        caught_crc = true;
    }
    assert(caught_crc);

    return 0;
}
