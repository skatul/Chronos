/* SPDX-License-Identifier: Apache-2.0 */
#ifndef CHRONOS_LEDGER_H
#define CHRONOS_LEDGER_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
    uint16_t block_length;
    uint16_t template_id;
    uint16_t schema_id;
    uint16_t version;
} chronos_sbe_header_t;

typedef struct {
    int64_t  price_mantissa;
    int32_t  qty;
    uint8_t  side;
    uint8_t  action_or_type;
    uint16_t venue_id;
    uint64_t ref_id;
    int32_t  aux_a;
    int32_t  aux_b;
} chronos_sbe_payload_t;

typedef struct __attribute__((aligned(64))) {
    uint64_t              seq_num;
    uint64_t              ingest_ns;
    uint32_t              crc32c;
    uint16_t              frame_flags;
    uint16_t              reserved;
    chronos_sbe_header_t  sbe_header;
    chronos_sbe_payload_t payload;
} chronos_ledger_frame_t;

#if defined(__cplusplus)
static_assert(sizeof(chronos_sbe_header_t) == 8, "SBE header must be 8 bytes");
static_assert(sizeof(chronos_sbe_payload_t) == 32, "SBE payload must be 32 bytes");
static_assert(sizeof(chronos_ledger_frame_t) == 64, "Ledger frame must be 64 bytes");
#elif defined(__STDC_VERSION__) && __STDC_VERSION__ >= 201112L
_Static_assert(sizeof(chronos_sbe_header_t) == 8, "SBE header must be 8 bytes");
_Static_assert(sizeof(chronos_sbe_payload_t) == 32, "SBE payload must be 32 bytes");
_Static_assert(sizeof(chronos_ledger_frame_t) == 64, "Ledger frame must be 64 bytes");
#endif

typedef struct ChronosReaderHandle chronos_reader_t;

chronos_reader_t* chronos_reader_open(const char* path_utf8);
uint64_t chronos_reader_committed_seq(const chronos_reader_t* handle);
const chronos_ledger_frame_t* chronos_reader_frame_ptr(const chronos_reader_t* handle, uint64_t seq);
void chronos_reader_close(chronos_reader_t* handle);

#ifdef __cplusplus
}
#endif

#endif /* CHRONOS_LEDGER_H */
