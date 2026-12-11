// SPDX-License-Identifier: Apache-2.0
#pragma once

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <fcntl.h>
#include <memory>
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

class MmapReplayView {
public:
    explicit MmapReplayView(const std::string& segment_path) {
        fd_ = ::open(segment_path.c_str(), O_RDONLY);
        if (fd_ < 0) throw std::runtime_error("Failed to open segment file");

        struct stat st {};
        if (::fstat(fd_, &st) != 0) {
            ::close(fd_);
            throw std::runtime_error("Failed to stat segment file");
        }
        size_ = static_cast<size_t>(st.st_size);
        void* ptr = ::mmap(nullptr, size_, PROT_READ, MAP_PRIVATE | MAP_POPULATE, fd_, 0);
        if (ptr == MAP_FAILED) {
            ::close(fd_);
            throw std::runtime_error("mmap failed");
        }
        ::madvise(ptr, size_, MADV_SEQUENTIAL);
        base_ = static_cast<const std::byte*>(ptr);
    }

    ~MmapReplayView() {
        if (base_ != nullptr) ::munmap(const_cast<std::byte*>(base_), size_);
        if (fd_ >= 0) ::close(fd_);
    }

    MmapReplayView(const MmapReplayView&) = delete;
    MmapReplayView& operator=(const MmapReplayView&) = delete;

    [[nodiscard]] uint64_t committed_seq() const noexcept {
        uint64_t seq = 0;
        std::memcpy(&seq, base_ + 16, sizeof(seq));
        return seq;
    }

    template <typename Fn>
    void replay_range(uint64_t start_seq, uint64_t end_seq, Fn&& fn) const {
        const uint64_t limit = std::min(end_seq, committed_seq());
        for (uint64_t seq = start_seq; seq <= limit; ++seq) {
            const size_t offset = 64 + (seq - 1) * 64;
            const auto* frame = std::launder(
                reinterpret_cast<const LedgerFrame*>(base_ + offset));
            fn(*frame);
        }
    }

private:
    int fd_ = -1;
    size_t size_ = 0;
    const std::byte* base_ = nullptr;
};

} // namespace chronos
