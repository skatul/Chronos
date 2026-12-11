// SPDX-License-Identifier: Apache-2.0
#pragma once

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <fcntl.h>
#include <memory>
#include <new>
#include <span>
#include <stdexcept>
#include <string>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

namespace chronos {

struct SbeMessageHeader {
    uint16_t block_length;
    uint16_t template_id;
    uint16_t schema_id;
    uint16_t version;
};

struct SbeFixedPayload {
    int64_t  price_mantissa;
    int32_t  qty;
    uint8_t  side;
    uint8_t  action_or_type;
    uint16_t venue_id;
    uint64_t ref_id;
    int32_t  aux_a;
    int32_t  aux_b;
};

static_assert(sizeof(SbeMessageHeader) == 8);
static_assert(sizeof(SbeFixedPayload) == 32);

struct alignas(64) LedgerFrame {
    uint64_t         seq_num;
    uint64_t         ingest_ns;
    uint32_t         crc32c;
    uint16_t         frame_flags;
    uint16_t         reserved;
    SbeMessageHeader sbe_header;
    SbeFixedPayload  payload;
};

static_assert(sizeof(LedgerFrame) == 64, "LedgerFrame must fit 1x L1 cache line");
static_assert(alignof(LedgerFrame) == 64, "LedgerFrame must be 64-byte aligned");

namespace detail {

consteval std::array<uint32_t, 256> make_crc32c_table() noexcept {
    constexpr uint32_t poly = 0x82F63B78u; // Reflected Castagnoli polynomial
    std::array<uint32_t, 256> table{};
    for (uint32_t i = 0; i < 256; ++i) {
        uint32_t c = i;
        for (int b = 0; b < 8; ++b) {
            c = (c & 1u) ? ((c >> 1) ^ poly) : (c >> 1);
        }
        table[i] = c;
    }
    return table;
}

inline constexpr auto kCrc32cTable = make_crc32c_table();

[[nodiscard]] inline uint32_t crc32c_update(uint32_t crc, const std::byte* data, size_t len) noexcept {
    uint32_t c = ~crc;
    for (size_t i = 0; i < len; ++i) {
        const auto byte = static_cast<uint8_t>(data[i]);
        c = kCrc32cTable[(c ^ byte) & 0xFFu] ^ (c >> 8);
    }
    return ~c;
}

} // namespace detail

[[nodiscard]] inline uint32_t compute_frame_crc32c(const LedgerFrame& frame) noexcept {
    const auto* bytes = reinterpret_cast<const std::byte*>(&frame);
    const uint32_t head = detail::crc32c_update(0u, bytes, 16);
    return detail::crc32c_update(head, bytes + 24, 40);
}

[[nodiscard]] inline bool verify_frame_crc32c(const LedgerFrame& frame) noexcept {
    return frame.crc32c == compute_frame_crc32c(frame);
}

class MmapReplayView {
public:
    static constexpr size_t kSuperblockBytes = 64;
    static constexpr size_t kFrameBytes = 64;

    explicit MmapReplayView(const std::string& segment_path) {
        fd_ = ::open(segment_path.c_str(), O_RDONLY);
        if (fd_ < 0) throw std::runtime_error("Failed to open segment file");

        struct stat st {};
        if (::fstat(fd_, &st) != 0 || st.st_size < static_cast<off_t>(kSuperblockBytes)) {
            ::close(fd_);
            fd_ = -1;
            throw std::runtime_error("Segment file missing or smaller than 64-byte superblock");
        }
        size_ = static_cast<size_t>(st.st_size);
        void* ptr = ::mmap(nullptr, size_, PROT_READ, MAP_PRIVATE | MAP_POPULATE, fd_, 0);
        if (ptr == MAP_FAILED) {
            ::close(fd_);
            fd_ = -1;
            throw std::runtime_error("mmap failed");
        }
        ::madvise(ptr, size_, MADV_SEQUENTIAL);
        base_ = static_cast<const std::byte*>(ptr);

        if (std::memcmp(base_, "CHRNSBE1", 8) != 0) {
            cleanup();
            throw std::runtime_error("Invalid Chronos segment magic header");
        }

        uint64_t cap = 0;
        std::memcpy(&cap, base_ + 8, sizeof(cap));
        if (cap > (size_ - kSuperblockBytes) / kFrameBytes) {
            cleanup();
            throw std::runtime_error("Truncated Chronos segment");
        }
        capacity_frames_ = cap;
    }

    ~MmapReplayView() {
        cleanup();
    }

    MmapReplayView(const MmapReplayView&) = delete;
    MmapReplayView& operator=(const MmapReplayView&) = delete;

    [[nodiscard]] uint64_t capacity_frames() const noexcept {
        return capacity_frames_;
    }

    [[nodiscard]] uint64_t committed_seq() const noexcept {
        uint64_t seq = 0;
        std::memcpy(&seq, base_ + 16, sizeof(seq));
        return std::min(seq, capacity_frames_);
    }

    [[nodiscard]] const LedgerFrame& frame_at(uint64_t seq) const {
        if (seq == 0 || seq > committed_seq()) {
            throw std::out_of_range("Sequence out of bounds");
        }
        const size_t offset = kSuperblockBytes + static_cast<size_t>(seq - 1) * kFrameBytes;
        return *std::launder(reinterpret_cast<const LedgerFrame*>(base_ + offset));
    }

    template <typename Fn>
    void replay_range(uint64_t start_seq, uint64_t end_seq, Fn&& fn) const {
        if (start_seq == 0) {
            throw std::out_of_range("start_seq must be >= 1");
        }
        if (end_seq < start_seq) {
            return;
        }
        const uint64_t limit = std::min(end_seq, committed_seq());
        for (uint64_t seq = start_seq; seq <= limit; ++seq) {
            const size_t offset = kSuperblockBytes + static_cast<size_t>(seq - 1) * kFrameBytes;
            const auto* frame = std::launder(
                reinterpret_cast<const LedgerFrame*>(base_ + offset));
            fn(*frame);
        }
    }

    template <typename Fn>
    void replay_range_verified(uint64_t start_seq, uint64_t end_seq, Fn&& fn) const {
        replay_range(start_seq, end_seq, [&](const LedgerFrame& frame) {
            if (!verify_frame_crc32c(frame)) {
                throw std::runtime_error("CRC32C checksum mismatch during replay");
            }
            fn(frame);
        });
    }

private:
    void cleanup() noexcept {
        if (base_ != nullptr) {
            ::munmap(const_cast<std::byte*>(base_), size_);
            base_ = nullptr;
        }
        if (fd_ >= 0) {
            ::close(fd_);
            fd_ = -1;
        }
    }

    int fd_ = -1;
    size_t size_ = 0;
    uint64_t capacity_frames_ = 0;
    const std::byte* base_ = nullptr;
};

} // namespace chronos
