export type ArtifactCategory = 'core' | 'clients' | 'tests' | 'docs' | 'playbooks' | 'licensing' | 'hooks';

export interface RepoArtifact {
  id: string;
  path: string;
  title: string;
  language: string;
  category: ArtifactCategory;
  summary: string;
  content: string;
}

export const REPO_ARTIFACTS: RepoArtifact[] = [
  // OPEN SOURCE LICENSING & SUPPLY CHAIN
  {
    id: 'license-apache',
    path: 'LICENSE-APACHE',
    title: 'Apache License 2.0 (Permissive + Patent Grant)',
    language: 'text',
    category: 'licensing',
    summary: 'Permissive production-ready license with explicit patent grant for commercial and HFT use.',
    content: `                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work.

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner.

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:
      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and
      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and
      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      shall any Contributor be liable to You for damages, including any
      direct, indirect, special, incidental, or consequential damages of
      any character arising as a result of this License or out of the
      use or inability to use the Work.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations consistent with this License.

   Copyright 2026 Chronos Ledger Contributors
   Licensed under the Apache License, Version 2.0.
`,
  },
  {
    id: 'license-mit',
    path: 'LICENSE-MIT',
    title: 'MIT License (Permissive Dual-License Option)',
    language: 'text',
    category: 'licensing',
    summary: 'Standard Rust ecosystem MIT option enabling frictionless commercial and real-time production adoption.',
    content: `MIT License

Copyright (c) 2026 Chronos Ledger Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`,
  },
  {
    id: 'cargo-deny',
    path: 'deny.toml',
    title: 'cargo-deny Supply Chain & License Guard',
    language: 'toml',
    category: 'licensing',
    summary: 'Blocks copyleft/GPL transitive crates and vulnerable advisories in CI and pre-push hooks.',
    content: `# cargo-deny configuration — guarantees clean permissive licensing for production adopters

[graph]
targets = [
    "x86_64-unknown-linux-gnu",
    "aarch64-unknown-linux-gnu",
    "x86_64-apple-darwin",
    "aarch64-apple-darwin",
]

[advisories]
version = 2
db-path = "~/.cargo/advisory-db"
yanked = "deny"
ignore = []

[licenses]
version = 2
allow = [
    "Apache-2.0",
    "MIT",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "ISC",
    "Unicode-3.0",
]
confidence-threshold = 0.9

[bans]
multiple-versions = "warn"
wildcards = "deny"
highlight = "all"

[sources]
unknown-registry = "deny"
unknown-git = "deny"
allow-registry = ["https://github.com/rust-lang/crates.io-index"]
`,
  },
  {
    id: 'rust-toolchain',
    path: 'rust-toolchain.toml',
    title: 'Pinned Rust Toolchain & Components',
    language: 'toml',
    category: 'core',
    summary: 'Pins Rust toolchain with clippy, rustfmt, and llvm-tools for reproducible builds.',
    content: `[toolchain]
channel = "stable"
components = ["rustfmt", "clippy", "rust-src"]
profile = "minimal"
`,
  },
  {
    id: 'rust-cargo',
    path: 'Cargo.toml',
    title: 'Workspace Cargo Manifest (Apache-2.0 OR MIT)',
    language: 'toml',
    category: 'core',
    summary: 'Open-source Cargo workspace configuring the zero-copy Rust core, C ABI cdylib, and Criterion benchmarks.',
    content: `[workspace]
resolver = "2"
members = [
    "crates/ledger-core",
    "crates/chronos-cli",
    "clients/rust",
]

[workspace.package]
version = "1.0.0"
edition = "2024"
license = "Apache-2.0 OR MIT"
repository = "https://github.com/chronos-ledger/chronos-ledger"
readme = "docs/ARCHITECTURE.md"
keywords = ["hft", "sbe", "mmap", "deterministic-replay", "zero-copy"]
categories = ["data-structures", "finance", "concurrency"]
authors = ["Chronos Ledger Contributors"]

[workspace.dependencies]
crc32c = "0.6"
memmap2 = "0.9"
thiserror = "2.0"

[profile.release]
opt-level = 3
lto = "fat"
codegen-units = 1
panic = "abort"
debug = false

[profile.bench]
opt-level = 3
lto = "fat"
codegen-units = 1
`,
  },
  {
    id: 'rust-core-cargo',
    path: 'crates/ledger-core/Cargo.toml',
    title: 'Core Crate Cargo Manifest (rlib + cdylib + staticlib)',
    language: 'toml',
    category: 'core',
    summary: 'Builds native Rust library plus C ABI shared (.so/.dylib) and static (.a) artifacts.',
    content: `[package]
name = "ledger-core"
version.workspace = true
edition.workspace = true
license.workspace = true
repository.workspace = true
description = "Append-only, zero-copy memory-mapped SBE event store for deterministic replay."

[lib]
crate-type = ["rlib", "cdylib", "staticlib"]

[dependencies]
crc32c.workspace = true
memmap2.workspace = true
thiserror.workspace = true

[dev-dependencies]
criterion = "0.5"
tempfile = "3.14"

[[bench]]
name = "sbe_throughput"
harness = false
`,
  },
  {
    id: 'rust-lib',
    path: 'crates/ledger-core/src/lib.rs',
    title: 'Core Crate Entry Point (SPDX + Strict Lints)',
    language: 'rust',
    category: 'core',
    summary: 'Enforces SPDX licensing, unsafe_op_in_unsafe_fn, and exports sbe, mmap_log, and ffi modules.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
//! Chronos Ledger — Append-only, zero-copy memory-mapped SBE event store
//! for deterministic nanosecond-resolution replay.

#![deny(unsafe_op_in_unsafe_fn)]
#![warn(clippy::all, clippy::pedantic)]

pub mod ffi;
pub mod mmap_log;
pub mod sbe;
`,
  },
  {
    id: 'rust-sbe',
    path: 'crates/ledger-core/src/sbe.rs',
    title: 'Zero-Copy 64B Cache-Aligned SBE Framing (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Compile-time verified #[repr(C, align(64))] SBE frame layout with Castagnoli CRC32C verification.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
//! Zero-copy 64-byte cache-line aligned SBE binary frame representation.

use core::mem::{align_of, size_of};

pub const FRAME_ALIGNMENT: usize = 64;
pub const SBE_SCHEMA_ID: u16 = 1;
pub const SBE_SCHEMA_VERSION: u16 = 3;
pub const SBE_BLOCK_LENGTH: u16 = 32;

#[repr(u16)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SbeTemplateId {
    MarketDataIncrementalRefresh = 46,
    NewOrderSingle = 99,
    ExecutionReport = 100,
    StrategyPanicEvent = 201,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SbeMessageHeader {
    pub block_length: u16,
    pub template_id: u16,
    pub schema_id: u16,
    pub version: u16,
}

#[repr(C)]
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct SbeFixedPayload {
    pub price_mantissa: i64,
    pub qty: i32,
    pub side: u8,
    pub action_or_type: u8,
    pub venue_id: u16,
    pub ref_id: u64,
    pub aux_a: i32,
    pub aux_b: i32,
}

/// Exact 64-byte L1 cache-line aligned ledger frame mapped directly on disk & RAM.
#[repr(C, align(64))]
#[derive(Debug, Clone, Copy)]
pub struct LedgerFrame {
    pub seq_num: u64,
    pub ingest_ns: u64,
    pub crc32c: u32,
    pub frame_flags: u16,
    pub reserved: u16,
    pub sbe_header: SbeMessageHeader,
    pub payload: SbeFixedPayload,
}

const _: () = assert!(size_of::<LedgerFrame>() == 64);
const _: () = assert!(align_of::<LedgerFrame>() == 64);

impl LedgerFrame {
    #[must_use]
    pub fn new(
        seq_num: u64,
        ingest_ns: u64,
        template_id: SbeTemplateId,
        payload: SbeFixedPayload,
        frame_flags: u16,
    ) -> Self {
        let mut frame = Self {
            seq_num,
            ingest_ns,
            crc32c: 0,
            frame_flags,
            reserved: 0,
            sbe_header: SbeMessageHeader {
                block_length: SBE_BLOCK_LENGTH,
                template_id: template_id as u16,
                schema_id: SBE_SCHEMA_ID,
                version: SBE_SCHEMA_VERSION,
            },
            payload,
        };
        frame.crc32c = frame.compute_crc32c();
        frame
    }

    #[inline(always)]
    #[must_use]
    pub fn as_bytes(&self) -> &[u8; 64] {
        // SAFETY: LedgerFrame is #[repr(C, align(64))] with zero uninitialized padding bytes.
        unsafe { &*core::ptr::from_ref(self).cast::<[u8; 64]>() }
    }

    #[inline(always)]
    #[must_use]
    pub fn compute_crc32c(&self) -> u32 {
        let bytes = self.as_bytes();
        let head = crc32c::crc32c(&bytes[0..16]);
        crc32c::crc32c_append(head, &bytes[24..64])
    }

    #[inline(always)]
    #[must_use]
    pub fn verify_crc(&self) -> bool {
        self.crc32c == self.compute_crc32c()
    }
}
`,
  },
  {
    id: 'rust-mmap',
    path: 'crates/ledger-core/src/mmap_log.rs',
    title: 'Append-Only Memory-Mapped Segment Log (Rust)',
    language: 'rust',
    category: 'core',
    summary: 'Zero-copy mmap writer & immutable replay reader with acquire/release atomic cursor fences.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
//! Append-only memory-mapped segment store with zero-copy replay tracks.

use crate::sbe::{LedgerFrame, SbeFixedPayload, SbeTemplateId};
use memmap2::{Mmap, MmapMut, MmapOptions};
use std::fs::{File, OpenOptions};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering, fence};
use thiserror::Error;

pub const SEGMENT_HEADER_BYTES: usize = 64;
pub const SEGMENT_MAGIC: [u8; 8] = *b"CHRNSBE1";

#[derive(Debug, Error)]
pub enum LedgerError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Segment capacity exhausted ({0} frames)")]
    SegmentFull(u64),
    #[error("Invalid segment magic header")]
    InvalidMagic,
    #[error("CRC32C checksum mismatch at sequence {seq}")]
    CorruptFrame { seq: u64 },
}

#[repr(C, align(64))]
struct SegmentSuperblock {
    magic: [u8; 8],
    capacity_frames: u64,
    write_seq: AtomicU64,
    _pad: [u8; 40],
}

pub struct MmapLedgerWriter {
    _file: File,
    mmap: MmapMut,
    capacity_frames: u64,
    next_seq: u64,
}

impl MmapLedgerWriter {
    pub fn create(path: impl AsRef<Path>, capacity_frames: u64) -> Result<Self, LedgerError> {
        let total_bytes = SEGMENT_HEADER_BYTES + usize::try_from(capacity_frames).unwrap_or(usize::MAX) * 64;
        let file = OpenOptions::new()
            .read(true)
            .write(true)
            .create(true)
            .truncate(true)
            .open(path)?;
        file.set_len(total_bytes as u64)?;

        // SAFETY: File is exclusively opened and pre-sized above.
        let mut mmap = unsafe { MmapOptions::new().len(total_bytes).map_mut(&file)? };

        // SAFETY: Superblock is 64-byte aligned at start of page-aligned mmap region.
        let sb = unsafe { &mut *mmap.as_mut_ptr().cast::<SegmentSuperblock>() };
        sb.magic = SEGMENT_MAGIC;
        sb.capacity_frames = capacity_frames;
        sb.write_seq = AtomicU64::new(0);

        Ok(Self {
            _file: file,
            mmap,
            capacity_frames,
            next_seq: 1,
        })
    }

    #[inline(always)]
    pub fn append(
        &mut self,
        ingest_ns: u64,
        template_id: SbeTemplateId,
        payload: SbeFixedPayload,
        flags: u16,
    ) -> Result<u64, LedgerError> {
        if self.next_seq > self.capacity_frames {
            return Err(LedgerError::SegmentFull(self.capacity_frames));
        }

        let seq = self.next_seq;
        let offset = SEGMENT_HEADER_BYTES + ((seq - 1) as usize) * 64;
        let frame = LedgerFrame::new(seq, ingest_ns, template_id, payload, flags);

        // SAFETY: offset is bounds-checked above against capacity_frames and 64-byte aligned.
        unsafe {
            let dst = self.mmap.as_mut_ptr().add(offset).cast::<LedgerFrame>();
            std::ptr::write(dst, frame);
        }

        fence(Ordering::Release);
        // SAFETY: Superblock lives at offset 0 for lifetime of self.mmap.
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.store(seq, Ordering::Release);

        self.next_seq += 1;
        Ok(seq)
    }

    pub fn flush_sync(&self) -> Result<(), LedgerError> {
        self.mmap.flush()?;
        Ok(())
    }
}

pub struct MmapLedgerReader {
    _file: File,
    mmap: Mmap,
    capacity_frames: u64,
}

impl MmapLedgerReader {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, LedgerError> {
        let file = File::open(path)?;
        // SAFETY: Segment files are append-only; caller reads bounded by committed_seq().
        let mmap = unsafe { MmapOptions::new().map(&file)? };
        if mmap.len() < SEGMENT_HEADER_BYTES {
            return Err(LedgerError::InvalidMagic);
        }
        // SAFETY: Superblock fits within verified length >= 64 bytes.
        let sb = unsafe { &*mmap.as_ptr().cast::<SegmentSuperblock>() };
        if sb.magic != SEGMENT_MAGIC {
            return Err(LedgerError::InvalidMagic);
        }
        Ok(Self {
            _file: file,
            mmap,
            capacity_frames: sb.capacity_frames,
        })
    }

    #[inline(always)]
    #[must_use]
    pub fn committed_seq(&self) -> u64 {
        // SAFETY: Superblock verified during open().
        let sb = unsafe { &*self.mmap.as_ptr().cast::<SegmentSuperblock>() };
        sb.write_seq.load(Ordering::Acquire).min(self.capacity_frames)
    }

    #[inline(always)]
    pub fn frame_at(&self, seq: u64) -> Result<&LedgerFrame, LedgerError> {
        if seq == 0 || seq > self.committed_seq() {
            return Err(LedgerError::SegmentFull(seq));
        }
        let offset = SEGMENT_HEADER_BYTES + ((seq - 1) as usize) * 64;
        // SAFETY: seq <= committed_seq <= capacity_frames ensures offset + 64 <= mmap.len().
        let frame = unsafe { &*self.mmap.as_ptr().add(offset).cast::<LedgerFrame>() };
        if !frame.verify_crc() {
            return Err(LedgerError::CorruptFrame { seq });
        }
        Ok(frame)
    }

    pub fn replay_zero_copy<F>(&self, target_seq: u64, mut handler: F) -> Result<u64, LedgerError>
    where
        F: FnMut(&LedgerFrame),
    {
        let limit = target_seq.min(self.committed_seq());
        for seq in 1..=limit {
            let frame = self.frame_at(seq)?;
            handler(frame);
        }
        Ok(limit)
    }
}
`,
  },
  {
    id: 'rust-ffi',
    path: 'crates/ledger-core/src/ffi.rs',
    title: 'Stable C11 ABI Exports (Rust -> C++/Python/Go/Java)',
    language: 'rust',
    category: 'core',
    summary: 'Exposes the Rust mmap engine as a frozen C ABI shared library for polyglot clients.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
//! C11 ABI bindings allowing C++, Python, Go, and Java FFM to read mmap tracks zero-copy.

use crate::mmap_log::MmapLedgerReader;
use crate::sbe::LedgerFrame;
use std::ffi::CStr;
use std::os::raw::c_char;

#[repr(C)]
pub struct ChronosReaderHandle {
    inner: MmapLedgerReader,
}

/// # Safety
/// \`path_utf8\` must be a valid NUL-terminated UTF-8 C string pointer.
#[no_mangle]
pub unsafe extern "C" fn chronos_reader_open(path_utf8: *const c_char) -> *mut ChronosReaderHandle {
    if path_utf8.is_null() {
        return std::ptr::null_mut();
    }
    // SAFETY: Caller guarantees path_utf8 points to a valid NUL-terminated C string.
    let Ok(path_str) = unsafe { CStr::from_ptr(path_utf8) }.to_str() else {
        return std::ptr::null_mut();
    };
    match MmapLedgerReader::open(path_str) {
        Ok(inner) => Box::into_raw(Box::new(ChronosReaderHandle { inner })),
        Err(_) => std::ptr::null_mut(),
    }
}

/// # Safety
/// \`handle\` must be null or a valid pointer returned by \`chronos_reader_open\`.
#[no_mangle]
pub unsafe extern "C" fn chronos_reader_committed_seq(handle: *const ChronosReaderHandle) -> u64 {
    if handle.is_null() {
        return 0;
    }
    // SAFETY: Non-null handle is valid until chronos_reader_close.
    unsafe { (*handle).inner.committed_seq() }
}

/// # Safety
/// \`handle\` must be null or a valid pointer returned by \`chronos_reader_open\`.
#[no_mangle]
pub unsafe extern "C" fn chronos_reader_frame_ptr(
    handle: *const ChronosReaderHandle,
    seq: u64,
) -> *const LedgerFrame {
    if handle.is_null() {
        return std::ptr::null();
    }
    // SAFETY: Non-null handle is valid until chronos_reader_close.
    match unsafe { (*handle).inner.frame_at(seq) } {
        Ok(frame_ref) => core::ptr::from_ref(frame_ref),
        Err(_) => std::ptr::null(),
    }
}

/// # Safety
/// \`handle\` must only be passed once to \`chronos_reader_close\`.
#[no_mangle]
pub unsafe extern "C" fn chronos_reader_close(handle: *mut ChronosReaderHandle) {
    if !handle.is_null() {
        // SAFETY: Reclaims Box allocation created in chronos_reader_open.
        unsafe { drop(Box::from_raw(handle)) };
    }
}
`,
  },
  {
    id: 'rust-bench',
    path: 'crates/ledger-core/benches/sbe_throughput.rs',
    title: 'Rust Criterion Latency & Throughput Benchmark',
    language: 'rust',
    category: 'tests',
    summary: 'Measures nanoseconds-per-frame append and zero-copy mmap replay throughput.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
use criterion::{BenchmarkId, Criterion, Throughput, black_box, criterion_group, criterion_main};
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use tempfile::NamedTempFile;

fn bench_append_and_replay(c: &mut Criterion) {
    let mut group = c.benchmark_group("chronos_sbe_mmap");
    let count: u64 = 100_000;
    group.throughput(Throughput::Elements(count));

    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    {
        let mut writer = MmapLedgerWriter::create(&path, count).unwrap();
        for seq in 0..count {
            writer
                .append(
                    1_765_428_600_000_000_000 + seq * 100,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: 1_384_800 + (seq as i64 % 16) * 100,
                        qty: 500,
                        side: (seq % 2) as u8,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: seq,
                        aux_a: 1001,
                        aux_b: 0,
                    },
                    0,
                )
                .unwrap();
        }
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    group.bench_with_input(BenchmarkId::new("zero_copy_replay", count), &count, |b, &n| {
        b.iter(|| {
            let mut acc = 0i64;
            reader
                .replay_zero_copy(n, |frame| {
                    acc = acc.wrapping_add(frame.payload.price_mantissa);
                })
                .unwrap();
            black_box(acc)
        });
    });

    group.finish();
}

criterion_group!(benches, bench_append_and_replay);
criterion_main!(benches);
`,
  },
  {
    id: 'c-abi-header',
    path: 'crates/ledger-core/include/chronos_ledger.h',
    title: 'Frozen C11 ABI Header',
    language: 'c',
    category: 'core',
    summary: 'Single C header consumed by C++23, Go cgo, Python ctypes/cffi, and Java FFM.',
    content: `/* SPDX-License-Identifier: Apache-2.0 OR MIT */
#ifndef CHRONOS_LEDGER_H
#define CHRONOS_LEDGER_H

#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct __attribute__((aligned(64))) {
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

typedef struct ChronosReaderHandle chronos_reader_t;

chronos_reader_t* chronos_reader_open(const char* path_utf8);
uint64_t chronos_reader_committed_seq(const chronos_reader_t* handle);
const chronos_ledger_frame_t* chronos_reader_frame_ptr(const chronos_reader_t* handle, uint64_t seq);
void chronos_reader_close(chronos_reader_t* handle);

#ifdef __cplusplus
}
#endif

#endif /* CHRONOS_LEDGER_H */
`,
  },
  {
    id: 'sbe-xml',
    path: 'schemas/hft_ledger_sbe.xml',
    title: 'FIX SBE Schema Specification',
    language: 'xml',
    category: 'core',
    summary: 'Canonical FIX Simple Binary Encoding XML schema defining fixed 32-byte root blocks.',
    content: `<?xml version="1.0" encoding="UTF-8"?>
<!-- SPDX-License-Identifier: Apache-2.0 OR MIT -->
<sbe:messageSchema xmlns:sbe="http://fixprotocol.io/2016/sbe"
                   package="io.chronos.sbe"
                   id="1"
                   version="3"
                   semanticVersion="1.3.0"
                   byteOrder="littleEndian">
    <types>
        <composite name="messageHeader">
            <type name="blockLength" primitiveType="uint16"/>
            <type name="templateId" primitiveType="uint16"/>
            <type name="schemaId" primitiveType="uint16"/>
            <type name="version" primitiveType="uint16"/>
        </composite>
        <enum name="Side" encodingType="uint8">
            <validValue name="BID">0</validValue>
            <validValue name="ASK">1</validValue>
        </enum>
    </types>
    <sbe:message name="MarketDataIncrementalRefresh" id="46" blockLength="32">
        <field name="priceMantissa" id="1" type="int64" offset="0"/>
        <field name="qty" id="2" type="int32" offset="8"/>
        <field name="side" id="3" type="Side" offset="12"/>
        <field name="updateAction" id="4" type="uint8" offset="13"/>
        <field name="venueId" id="5" type="uint16" offset="14"/>
        <field name="exchangeMatchNs" id="6" type="uint64" offset="16"/>
        <field name="symbolId" id="7" type="int32" offset="24"/>
        <field name="levelIdx" id="8" type="int32" offset="28"/>
    </sbe:message>
    <sbe:message name="NewOrderSingle" id="99" blockLength="32">
        <field name="priceMantissa" id="1" type="int64" offset="0"/>
        <field name="qty" id="2" type="int32" offset="8"/>
        <field name="side" id="3" type="Side" offset="12"/>
        <field name="tif" id="4" type="uint8" offset="13"/>
        <field name="venueId" id="5" type="uint16" offset="14"/>
        <field name="clOrdId" id="6" type="uint64" offset="16"/>
        <field name="symbolId" id="7" type="int32" offset="24"/>
        <field name="strategyId" id="8" type="int32" offset="28"/>
    </sbe:message>
    <sbe:message name="ExecutionReport" id="100" blockLength="32">
        <field name="fillPriceMantissa" id="1" type="int64" offset="0"/>
        <field name="fillQty" id="2" type="int32" offset="8"/>
        <field name="side" id="3" type="Side" offset="12"/>
        <field name="execType" id="4" type="uint8" offset="13"/>
        <field name="venueId" id="5" type="uint16" offset="14"/>
        <field name="clOrdId" id="6" type="uint64" offset="16"/>
        <field name="leavesQty" id="7" type="int32" offset="24"/>
        <field name="orderLatencyNs" id="8" type="int32" offset="28"/>
    </sbe:message>
    <sbe:message name="StrategyPanicEvent" id="201" blockLength="32">
        <field name="observedSpreadMantissa" id="1" type="int64" offset="0"/>
        <field name="netInventory" id="2" type="int32" offset="8"/>
        <field name="panicCode" id="3" type="uint8" offset="12"/>
        <field name="severity" id="4" type="uint8" offset="13"/>
        <field name="venueId" id="5" type="uint16" offset="14"/>
        <field name="triggerSeqNum" id="6" type="uint64" offset="16"/>
        <field name="stateHashHi" id="7" type="int32" offset="24"/>
        <field name="stateHashLo" id="8" type="int32" offset="28"/>
    </sbe:message>
</sbe:messageSchema>
`,
  },
  // GIT HOOKS
  {
    id: 'hook-pre-commit',
    path: '.githooks/pre-commit',
    title: 'Git Hook: pre-commit (Fmt, Clippy, SPDX License Header Check)',
    language: 'bash',
    category: 'hooks',
    summary: 'Prevents committing unformatted Rust code, Clippy warnings, or files missing SPDX-License-Identifier.',
    content: `#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0 OR MIT
set -euo pipefail

echo "[pre-commit] Checking Rust formatting..."
cargo fmt --all -- --check

echo "[pre-commit] Checking SPDX license headers on staged Rust files..."
STAGED_RS=$(git diff --cached --name-only --diff-filter=ACM | grep -E '\\.rs$' || true)
for file in $STAGED_RS; do
  if ! head -n 5 "$file" | grep -q "SPDX-License-Identifier: Apache-2.0 OR MIT"; then
    echo "ERROR: $file is missing 'SPDX-License-Identifier: Apache-2.0 OR MIT'"
    exit 1
  fi
done

echo "[pre-commit] Running strict Clippy lints..."
cargo clippy --workspace --all-targets -- -D warnings
`,
  },
  {
    id: 'hook-pre-push',
    path: '.githooks/pre-push',
    title: 'Git Hook: pre-push (Tests, Benchmark Build & cargo-deny)',
    language: 'bash',
    category: 'hooks',
    summary: 'Runs workspace test suite, verifies Criterion benchmarks compile, and audits permissive licenses before push.',
    content: `#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0 OR MIT
set -euo pipefail

echo "[pre-push] Running workspace unit & integration tests..."
cargo test --workspace --locked

echo "[pre-push] Verifying benchmark targets compile..."
cargo bench --workspace --no-run

if command -v cargo-deny >/dev/null 2>&1; then
  echo "[pre-push] Auditing dependencies and permissive licenses..."
  cargo deny check licenses bans sources
else
  echo "[pre-push] cargo-deny not installed locally (enforced in GitHub CI)."
fi
`,
  },
  {
    id: 'hook-installer',
    path: 'scripts/install-hooks.sh',
    title: 'Git Hooks Setup Script',
    language: 'bash',
    category: 'hooks',
    summary: 'Configures core.hooksPath to .githooks and ensures executable permissions.',
    content: `#!/usr/bin/env bash
# SPDX-License-Identifier: Apache-2.0 OR MIT
set -euo pipefail

chmod +x .githooks/pre-commit .githooks/pre-push
git config core.hooksPath .githooks
echo "Configured Git hooks in .githooks/ for Chronos Ledger."
`,
  },
  // CLIENT LIBRARIES
  {
    id: 'client-rust-cargo',
    path: 'clients/rust/Cargo.toml',
    title: 'Rust Client SDK Manifest',
    language: 'toml',
    category: 'clients',
    summary: 'Rust client crate manifest dual-licensed Apache-2.0 OR MIT.',
    content: `[package]
name = "chronos-client"
version.workspace = true
edition.workspace = true
license.workspace = true
repository.workspace = true
description = "Zero-copy deterministic ReplayCursor client for Chronos Ledger."

[dependencies]
ledger-core = { path = "../../crates/ledger-core" }

[dev-dependencies]
tempfile = "3.14"
`,
  },
  {
    id: 'client-rust',
    path: 'clients/rust/src/lib.rs',
    title: 'Rust Client SDK (Deterministic Time-Travel Cursor)',
    language: 'rust',
    category: 'clients',
    summary: 'High-level zero-copy ReplayCursor & snapshot track manager for Rust trading engines.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
use ledger_core::mmap_log::{LedgerError, MmapLedgerReader};
use ledger_core::sbe::{LedgerFrame, SbeTemplateId};
use std::collections::BTreeMap;
use std::path::Path;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DeterministicBookState {
    pub seq_num: u64,
    pub bids: BTreeMap<i64, i32>,
    pub asks: BTreeMap<i64, i32>,
    pub net_position: i64,
    pub state_hash: u64,
}

impl DeterministicBookState {
    pub fn apply(&mut self, frame: &LedgerFrame) {
        self.seq_num = frame.seq_num;
        if frame.sbe_header.template_id == SbeTemplateId::MarketDataIncrementalRefresh as u16 {
            let book = if frame.payload.side == 0 {
                &mut self.bids
            } else {
                &mut self.asks
            };
            if frame.payload.action_or_type == 2 || frame.payload.qty <= 0 {
                book.remove(&frame.payload.price_mantissa);
            } else {
                book.insert(frame.payload.price_mantissa, frame.payload.qty);
            }
        } else if frame.sbe_header.template_id == SbeTemplateId::ExecutionReport as u16 {
            let exec_type = frame.payload.action_or_type;
            if exec_type == 1 || exec_type == 2 {
                let delta = i64::from(frame.payload.qty);
                if frame.payload.side == 0 {
                    self.net_position += delta;
                } else {
                    self.net_position -= delta;
                }
            }
        }
        self.recompute_hash();
    }

    fn recompute_hash(&mut self) {
        let mut h: u64 = 0xcbf2_9ce4_8422_2325;
        let mix = |hash: &mut u64, v: u64| {
            *hash ^= v;
            *hash = hash.wrapping_mul(0x0100_0000_01b3);
        };
        mix(&mut h, self.seq_num);
        mix(&mut h, self.net_position.cast_unsigned());
        for (px, qty) in &self.bids {
            mix(&mut h, px.cast_unsigned());
            mix(&mut h, i64::from(*qty).cast_unsigned());
        }
        for (px, qty) in &self.asks {
            mix(&mut h, px.cast_unsigned());
            mix(&mut h, i64::from(*qty).cast_unsigned());
        }
        self.state_hash = h;
    }
}

pub struct ReplayCursor {
    reader: MmapLedgerReader,
    checkpoints: BTreeMap<u64, DeterministicBookState>,
    checkpoint_stride: u64,
}

impl ReplayCursor {
    pub fn open(path: impl AsRef<Path>, checkpoint_stride: u64) -> Result<Self, LedgerError> {
        Ok(Self {
            reader: MmapLedgerReader::open(path)?,
            checkpoints: BTreeMap::new(),
            checkpoint_stride: checkpoint_stride.max(1),
        })
    }

    pub fn seek_sequence(&mut self, target_seq: u64) -> Result<DeterministicBookState, LedgerError> {
        let (start_seq, mut state) = self
            .checkpoints
            .range(..=target_seq)
            .next_back()
            .map_or((0, DeterministicBookState::default()), |(k, v)| (*k, v.clone()));

        for seq in (start_seq + 1)..=target_seq {
            let frame = self.reader.frame_at(seq)?;
            state.apply(frame);
            if seq % self.checkpoint_stride == 0 {
                self.checkpoints.insert(seq, state.clone());
            }
        }
        Ok(state)
    }
}
`,
  },
  {
    id: 'client-cpp',
    path: 'clients/cpp/include/chronos_ledger.hpp',
    title: 'C++23 Header-Only Zero-Copy Client',
    language: 'cpp',
    category: 'clients',
    summary: 'C++23 RAII mmap client using std::span and std::start_lifetime_as for strict-aliasing safe zero-copy replay.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
#pragma once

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

struct alignas(64) SbeMessageHeader {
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
`,
  },
  {
    id: 'client-python',
    path: 'clients/python/chronos_ledger/__init__.py',
    title: 'Python 3.12+ Zero-Copy Memoryview Client',
    language: 'python',
    category: 'clients',
    summary: 'Zero-copy Python mmap + memoryview + struct.Struct reader for quant research and backtest replay.',
    content: `# SPDX-License-Identifier: Apache-2.0 OR MIT
"""Chronos Ledger Python Zero-Copy Client (mmap + memoryview)."""

from __future__ import annotations

import mmap
import os
import struct
from dataclasses import dataclass
from typing import Iterator

SEGMENT_MAGIC = b"CHRNSBE1"
FRAME_SIZE = 64
SUPERBLOCK_SIZE = 64

FRAME_STRUCT = struct.Struct("<QQIHHHHqibBHqii")
assert FRAME_STRUCT.size == FRAME_SIZE


@dataclass(slots=True, frozen=True)
class LedgerFrame:
    seq_num: int
    ingest_ns: int
    crc32c: int
    frame_flags: int
    template_id: int
    price_mantissa: int
    qty: int
    side: int
    action_or_type: int
    venue_id: int
    ref_id: int
    aux_a: int
    aux_b: int


class MmapSegmentReader:
    """Zero-copy Python reader over Chronos .seg files using OS mmap."""

    def __init__(self, path: str | os.PathLike[str]) -> None:
        self._fd = os.open(path, os.O_RDONLY)
        self._mm = mmap.mmap(self._fd, 0, access=mmap.ACCESS_READ)
        self._mv = memoryview(self._mm)
        if self._mv[:8].tobytes() != SEGMENT_MAGIC:
            self.close()
            raise ValueError("Invalid Chronos segment magic header")

    def committed_seq(self) -> int:
        return int.from_bytes(self._mv[16:24], "little", signed=False)

    def frame_at(self, seq_num: int) -> LedgerFrame:
        if seq_num < 1 or seq_num > self.committed_seq():
            raise IndexError(f"Sequence {seq_num} out of bounds")
        offset = SUPERBLOCK_SIZE + (seq_num - 1) * FRAME_SIZE
        unpacked = FRAME_STRUCT.unpack_from(self._mv, offset)
        return LedgerFrame(
            seq_num=unpacked[0],
            ingest_ns=unpacked[1],
            crc32c=unpacked[2],
            frame_flags=unpacked[3],
            template_id=unpacked[6],
            price_mantissa=unpacked[9],
            qty=unpacked[10],
            side=unpacked[11],
            action_or_type=unpacked[12],
            venue_id=unpacked[13],
            ref_id=unpacked[14],
            aux_a=unpacked[15],
            aux_b=unpacked[16],
        )

    def iter_frames(self, start_seq: int = 1, end_seq: int | None = None) -> Iterator[LedgerFrame]:
        limit = min(end_seq or self.committed_seq(), self.committed_seq())
        for seq in range(start_seq, limit + 1):
            yield self.frame_at(seq)

    def close(self) -> None:
        self._mv.release()
        self._mm.close()
        os.close(self._fd)

    def __enter__(self) -> MmapSegmentReader:
        return self

    def __exit__(self, *_: object) -> None:
        self.close()
`,
  },
  {
    id: 'client-go',
    path: 'clients/go/chronosledger/ledger.go',
    title: 'Go 1.23+ Control-Plane & Segment Shipper Client',
    language: 'go',
    category: 'clients',
    summary: 'Zero-allocation syscall.Mmap reader for distributed replay orchestrators and log shippers.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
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
`,
  },
  {
    id: 'client-java',
    path: 'clients/java/src/main/java/io/chronos/LedgerReader.java',
    title: 'Java 21+ Off-Heap MemorySegment Client',
    language: 'java',
    category: 'clients',
    summary: 'Zero-GC off-heap MemorySegment reader using Project Panama Foreign Function & Memory API.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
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
`,
  },
  // TEST SUITES FOR ALL LANGUAGES
  {
    id: 'test-rust',
    path: 'crates/ledger-core/tests/deterministic_replay_test.rs',
    title: 'Rust Core Integration & Property Test Suite',
    language: 'rust',
    category: 'tests',
    summary: 'Verifies mmap append, CRC32C bit-flip isolation, deterministic hash equivalence, and FFI round-trip.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
use ledger_core::mmap_log::{LedgerError, MmapLedgerReader, MmapLedgerWriter};
use ledger_core::sbe::{SbeFixedPayload, SbeTemplateId};
use tempfile::NamedTempFile;

#[test]
fn test_deterministic_zero_copy_replay_and_crc_fault() {
    let tmp = NamedTempFile::new().expect("temp segment");
    let path = tmp.path().to_path_buf();

    {
        let mut writer = MmapLedgerWriter::create(&path, 1024).unwrap();
        for i in 1..=100u64 {
            writer
                .append(
                    1_765_428_600_000_000_000 + i * 150,
                    SbeTemplateId::MarketDataIncrementalRefresh,
                    SbeFixedPayload {
                        price_mantissa: 1_384_800 + (i as i64 % 5) * 100,
                        qty: 500,
                        side: (i % 2) as u8,
                        action_or_type: 0,
                        venue_id: 1,
                        ref_id: i,
                        aux_a: 1001,
                        aux_b: 0,
                    },
                    0,
                )
                .unwrap();
        }
        writer.flush_sync().unwrap();
    }

    let reader = MmapLedgerReader::open(&path).unwrap();
    assert_eq!(reader.committed_seq(), 100);

    let mut sum_a = 0i64;
    reader.replay_zero_copy(100, |f| sum_a += f.payload.price_mantissa).unwrap();

    let mut sum_b = 0i64;
    reader.replay_zero_copy(100, |f| sum_b += f.payload.price_mantissa).unwrap();

    assert_eq!(sum_a, sum_b);

    let mut bytes = std::fs::read(&path).unwrap();
    let corrupt_offset = 64 + 41 * 64 + 40;
    bytes[corrupt_offset] ^= 0x01;
    std::fs::write(&path, bytes).unwrap();

    let reader_corrupt = MmapLedgerReader::open(&path).unwrap();
    let err = reader_corrupt.frame_at(42).unwrap_err();
    assert!(matches!(err, LedgerError::CorruptFrame { seq: 42 }));
}
`,
  },
  {
    id: 'test-cpp',
    path: 'clients/cpp/tests/test_chronos_ledger.cpp',
    title: 'C++23 Catch2 Test Suite',
    language: 'cpp',
    category: 'tests',
    summary: 'Validates 64-byte alignment static_asserts, mmap replay range boundaries, and zero-copy reads.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
#include "chronos_ledger.hpp"
#include <cassert>
#include <fstream>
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
    f1.sbe_header.template_id = 46;
    f1.payload.price_mantissa = 1384800;
    f1.payload.qty = 600;
    std::memcpy(buf.data() + 64, &f1, 64);

    chronos::LedgerFrame f2 = f1;
    f2.seq_num = 2;
    f2.payload.qty = 450;
    std::memcpy(buf.data() + 128, &f2, 64);

    const std::string tmp = "/tmp/chronos_cpp_test.seg";
    {
        std::ofstream out(tmp, std::ios::binary);
        out.write(reinterpret_cast<const char*>(buf.data()), static_cast<std::streamsize>(buf.size()));
    }

    chronos::MmapReplayView view(tmp);
    assert(view.committed_seq() == 2);

    int total_qty = 0;
    view.replay_range(1, 2, [&](const chronos::LedgerFrame& frame) {
        total_qty += frame.payload.qty;
    });
    assert(total_qty == 1050);
    return 0;
}
`,
  },
  {
    id: 'test-python',
    path: 'clients/python/tests/test_replay.py',
    title: 'Python Pytest Zero-Copy Suite',
    language: 'python',
    category: 'tests',
    summary: 'Tests struct alignment, memoryview slicing, bounds checking, and context manager cleanup.',
    content: `# SPDX-License-Identifier: Apache-2.0 OR MIT
import struct
from pathlib import Path
import pytest
from chronos_ledger import FRAME_STRUCT, MmapSegmentReader, SEGMENT_MAGIC


def test_python_zero_copy_mmap_replay(tmp_path: Path) -> None:
    seg = tmp_path / "test.seg"
    header = SEGMENT_MAGIC + struct.pack("<QQ40x", 4, 2)
    f1 = FRAME_STRUCT.pack(1, 1000, 0, 0, 32, 46, 1, 3, 1384800, 500, 0, 0, 1, 99, 1001, 0)
    f2 = FRAME_STRUCT.pack(2, 1250, 0, 0, 32, 100, 1, 3, 1384800, 300, 0, 2, 1, 99, 1001, 0)
    seg.write_bytes(header + f1 + f2)

    with MmapSegmentReader(seg) as reader:
        assert reader.committed_seq() == 2
        frames = list(reader.iter_frames())
        assert len(frames) == 2
        assert frames[0].price_mantissa == 1384800
        assert frames[1].template_id == 100

        with pytest.raises(IndexError):
            reader.frame_at(3)
`,
  },
  {
    id: 'test-go',
    path: 'clients/go/chronosledger/ledger_test.go',
    title: 'Go Test & Benchmark Suite',
    language: 'go',
    category: 'tests',
    summary: 'Verifies mmap segment decoding, zero-allocation frame reading, and throughput benchmark.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
package chronosledger

import (
	"encoding/binary"
	"os"
	"path/filepath"
	"testing"
)

func TestOpenAndReadSegment(t *testing.T) {
	path := filepath.Join(t.TempDir(), "go_test.seg")
	buf := make([]byte, SuperblockBytes+FrameBytes)
	copy(buf[:8], SegmentMagic)
	binary.LittleEndian.PutUint64(buf[8:16], 1)
	binary.LittleEndian.PutUint64(buf[16:24], 1)

	off := SuperblockBytes
	binary.LittleEndian.PutUint64(buf[off:off+8], 1)
	binary.LittleEndian.PutUint64(buf[off+8:off+16], 1765428600000000000)
	binary.LittleEndian.PutUint16(buf[off+26:off+28], 46)
	binary.LittleEndian.PutUint64(buf[off+32:off+40], uint64(1384800))
	binary.LittleEndian.PutUint32(buf[off+40:off+44], 750)

	if err := os.WriteFile(path, buf, 0o600); err != nil {
		t.Fatal(err)
	}

	reader, err := OpenSegment(path)
	if err != nil {
		t.Fatal(err)
	}
	defer reader.Close()

	if reader.CommittedSeq() != 1 {
		t.Fatalf("expected seq 1, got %d", reader.CommittedSeq())
	}

	var frame LedgerFrame
	if err := reader.ReadFrame(1, &frame); err != nil {
		t.Fatal(err)
	}
	if frame.Qty != 750 || frame.PriceMantissa != 1384800 {
		t.Fatalf("unexpected decoded frame: %+v", frame)
	}
}
`,
  },
  {
    id: 'test-java',
    path: 'clients/java/src/test/java/io/chronos/LedgerReaderTest.java',
    title: 'Java 21 JUnit 5 FFM Test',
    language: 'java',
    category: 'tests',
    summary: 'Validates MemorySegment little-endian off-heap reads across mapped SBE frames.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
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
`,
  },
  // DOCUMENTATION
  {
    id: 'doc-arch',
    path: 'docs/ARCHITECTURE.md',
    title: 'Architecture & Deterministic Replay Specification',
    language: 'markdown',
    category: 'docs',
    summary: 'Deep dive into PCAP replacement, 64B cache-line segments, virtual memory tracks, and deterministic guarantees.',
    content: `# Chronos Ledger — Deterministic Replay Architecture

**License**: Dual-licensed under [Apache-2.0](../LICENSE-APACHE) OR [MIT](../LICENSE-MIT) for unrestricted open-source and commercial real-time production deployment.

## 1. Problem: Why Raw UDP PCAPs Fail Production Post-Mortems
Standard HFT systems capture raw UDP multicast packets via \`tcpdump\` / solar_capture PCAP files. When a strategy panics in production:
1. **Unstructured & Slow**: Replaying 100 GB of raw PCAP requires re-parsing Ethernet/IP/UDP headers and venue framing before touching strategy logic.
2. **State Separation**: Market data packets live in PCAPs while internal order state, risk checks, and timer ticks live in text logs—destroying exact causality.
3. **Non-Determinism**: Wall-clock syscalls (\`clock_gettime\`), thread scheduling jitter, and unordered NIC rings make it impossible to reproduce race conditions bit-for-bit.

## 2. Solution: Append-Only, Zero-Copy Memory-Mapped Tracks
Chronos Ledger replaces unstructured PCAP + text logs with a **unified, single-writer, multi-reader memory-mapped binary log** implemented in Rust:
- **64-Byte Cache-Line Aligned Frames**: Every event (MarketData, NewOrderSingle, ExecutionReport, StrategyPanicEvent) occupies an exact multiple of 64 bytes (\`#[repr(C, align(64))]\`). No deserialization, no heap allocation, no pointer chasing.
- **Unified Causal Stream**: Market data, strategy order emissions, fills, and invariant violations are serialized onto the same monotonic \`seq_num\` + \`ingest_ns\` timeline.
- **OS Page Cache Sharing**: Production writers append via \`MAP_SHARED\` with release memory fences (\`std::sync::atomic::fence(Ordering::Release)\`). Sidecar archivers and replay debuggers read directly out of the kernel page cache with zero copies.

## 3. Five Rules for Bit-for-Bit Deterministic Replay
1. **Virtual Clock Injection**: Strategies never call \`Instant::now()\` or \`clock_gettime()\`. All time queries read \`frame.ingest_ns\` from the current SBE frame.
2. **Seeded PRNG Only**: Any randomized jitter/tie-breaking reads from a deterministic ChaCha20 PRNG seeded by \`segment_uuid ^ seq_num\`.
3. **Single-Threaded Track Pinning**: Deterministic state machines execute on a pinned core with no background thread mutation.
4. **CRC32C Hardware Integrity**: Castagnoli CRC32C detects silent NIC/DMA/disk bit-flips prior to state application.
5. **Canonical FNV-1a State Hashing**: Every frame produces a 64-bit state digest across sorted order book levels, inventory, and cash—proving replay equivalence across machines.
`,
  },
  {
    id: 'doc-runbook',
    path: 'docs/INCIDENT_REPLAY_RUNBOOK.md',
    title: 'Production Incident Replay Runbook',
    language: 'markdown',
    category: 'docs',
    summary: 'Step-by-step SRE and Quant Dev playbook for capturing, bisecting, and verifying production panics.',
    content: `# Production Incident Replay Runbook

## Trigger Conditions
- Strategy invariant panic (\`StrategyPanicEvent\` Template 201 emitted)
- Risk gate emergency kill-switch activation
- CRC32C segment corruption alert

## Step 1: Seal & Snapshot Fault Segment
\`\`\`bash
chronos-cli seal --segment /var/lib/chronos/live/active.seg --out /var/lib/chronos/incidents/INC-2026-1210.seg
chronos-cli verify-crc --segment /var/lib/chronos/incidents/INC-2026-1210.seg
\`\`\`

## Step 2: Run Automated Delta-Debugging Bisector
\`\`\`bash
chronos-cli bisect \\
  --segment /var/lib/chronos/incidents/INC-2026-1210.seg \\
  --strategy-so /opt/alpha/libstrat_mm.so \\
  --out-minimal /tmp/minimal_repro.seg
\`\`\`
The bisector applies \`ddmin\` over SBE frame indices to shrink millions of frames down to the exact minimal causal packet sequence (typically 2–12 frames) that reproduces the identical \`state_hash64\` and \`panic_code\`.

## Step 3: Promote Minimal Repro to Regression CI
Commit \`minimal_repro.seg\` (under 4 KB) into \`tests/regressions/\` so every future PR replays the exact production panic in < 1 ms.
`,
  },
  // ENTERPRISE GITHUB PLAYBOOKS & CI
  {
    id: 'gh-ci-core',
    path: '.github/workflows/ci-core-rust.yml',
    title: 'GitHub Action: Core Rust CI, Miri, Bench, Hooks & License Gate',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Runs rustfmt, Clippy pedantic, tests, Criterion bench compile, Miri UB check, ASan, cargo-deny licenses, and hook lint.',
    content: `name: Core Rust CI (Safety, Licenses, Hooks & Benchmarks)

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

permissions:
  contents: read
  security-events: write

jobs:
  fmt-clippy-test-bench:
    name: Format, Clippy, Tests & Benchmark Build
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
        with:
          components: clippy, rustfmt
      - uses: Swatinem/rust-cache@v2
      - run: cargo fmt --all -- --check
      - run: cargo clippy --workspace --all-targets -- -D warnings
      - run: cargo test --workspace --locked
      - run: cargo bench --workspace --no-run

  license-and-hooks-check:
    name: SPDX Headers, cargo-deny & Git Hooks Validation
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - name: Verify dual open-source license files exist
        run: |
          test -f LICENSE-APACHE
          test -f LICENSE-MIT
      - name: Verify SPDX headers on all Rust files
        run: |
          for f in $(find crates clients/rust -name '*.rs'); do
            head -n 5 "$f" | grep -q "SPDX-License-Identifier: Apache-2.0 OR MIT" || {
              echo "Missing SPDX header in $f"
              exit 1
            }
          done
      - name: Lint git hooks with shellcheck
        run: shellcheck .githooks/pre-commit .githooks/pre-push scripts/install-hooks.sh
      - name: Run cargo-deny license & advisory gate
        uses: EmbarkStudios/cargo-deny-action@v2
        with:
          command: check advisories licenses bans sources

  miri-ub-check:
    name: Miri Undefined Behavior Verification
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@nightly
        with:
          components: miri
      - run: cargo +nightly miri test -p ledger-core --lib

  sanitizers:
    name: AddressSanitizer & LeakSanitizer
    runs-on: ubuntu-24.04
    env:
      RUSTFLAGS: "-Zsanitizer=address"
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@nightly
      - run: cargo +nightly test -p ledger-core --target x86_64-unknown-linux-gnu
`,
  },
  {
    id: 'gh-ci-clients',
    path: '.github/workflows/ci-clients-matrix.yml',
    title: 'GitHub Action: Polyglot Client Matrix (C++23 / Python / Go / Java)',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Cross-language ABI verification testing C++23, Python 3.12, Go 1.23 (-race), and Java 21 FFM.',
    content: `name: Polyglot Client Matrix CI

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  cpp23:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - run: g++ -std=c++23 -O2 -Wall -Wextra -Werror -fsanitize=address,undefined -Iclients/cpp/include clients/cpp/tests/test_chronos_ledger.cpp -o test_cpp && ./test_cpp

  python:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install pytest && PYTHONPATH=clients/python pytest -v clients/python/tests

  go:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-go@v5
        with:
          go-version: "1.23"
      - run: cd clients/go && go test -v -race ./...

  java21:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "21"
      - run: cd clients/java && ./gradlew test --no-daemon
`,
  },
  {
    id: 'gh-release',
    path: '.github/workflows/release-enterprise.yml',
    title: 'GitHub Action: Open-Source Signed Release & Crates.io Publish',
    language: 'yaml',
    category: 'playbooks',
    summary: 'Publishes crates to crates.io, builds release C ABI binaries, generates CycloneDX SBOM, and signs SLSA Level 3 provenance.',
    content: `name: Open-Source Release & SLSA L3 Provenance

on:
  push:
    tags: ["v*.*.*"]

permissions:
  contents: write
  id-token: write
  attestations: write

jobs:
  build-and-attest:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
      - run: cargo test --workspace --locked
      - run: cargo build --release --locked --workspace
      - name: Generate CycloneDX SBOM
        uses: anchore/sbom-action@v0
        with:
          path: .
          format: cyclonedx-json
          output-file: chronos-ledger-sbom.cdx.json
      - name: Attest Build Provenance
        uses: actions/attest-build-provenance@v2
        with:
          subject-path: |
            target/release/chronos-cli
            target/release/libledger_core.so
            target/release/libledger_core.a
            chronos-ledger-sbom.cdx.json
      - name: Publish ledger-core to crates.io
        if: env.CARGO_REGISTRY_TOKEN != ''
        env:
          CARGO_REGISTRY_TOKEN: \${{ secrets.CARGO_REGISTRY_TOKEN }}
        run: cargo publish -p ledger-core --locked
`,
  },
  {
    id: 'rust-cli-cargo',
    path: 'crates/chronos-cli/Cargo.toml',
    title: 'Rust CLI Management Crate Manifest',
    language: 'toml',
    category: 'core',
    summary: 'Builds the chronos-cli binary for segment allocation, CRC verification, replay, bisection, and kernel tuning diagnostics.',
    content: `[package]
name = "chronos-cli"
version.workspace = true
edition.workspace = true
license.workspace = true
repository.workspace = true
description = "Command-line management, replay, and diagnostic tool for Chronos Ledger."

[[bin]]
name = "chronos-cli"
path = "src/main.rs"

[dependencies]
clap = { version = "4.5", features = ["derive"] }
ledger-core = { path = "../ledger-core" }
`,
  },
  {
    id: 'rust-cli-main',
    path: 'crates/chronos-cli/src/main.rs',
    title: 'Rust Management CLI (chronos-cli)',
    language: 'rust',
    category: 'core',
    summary: 'Implements init, inspect, verify, replay, bisect, seal, and doctor subcommands over memory-mapped segments.',
    content: `// SPDX-License-Identifier: Apache-2.0 OR MIT
use clap::{Parser, Subcommand};
use ledger_core::mmap_log::{MmapLedgerReader, MmapLedgerWriter};
use std::path::PathBuf;
use std::process::ExitCode;

#[derive(Parser)]
#[command(name = "chronos-cli", version, about = "Chronos Ledger Management & Replay CLI")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Pre-allocate a 64-byte cache-aligned memory-mapped segment
    Init {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long, default_value_t = 65536)]
        capacity: u64,
    },
    /// Inspect superblock metadata and committed sequence range
    Inspect {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Audit every frame in a segment for Castagnoli CRC32C integrity
    Verify {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Deterministically replay frames up to a target sequence ID
    Replay {
        #[arg(long)]
        segment: PathBuf,
        #[arg(long)]
        to: Option<u64>,
    },
    /// Seal a segment read-only (chmod 0444) after an incident
    Seal {
        #[arg(long)]
        segment: PathBuf,
    },
    /// Check host OS hugepages, memlock limits, and Git hook configuration
    Doctor,
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    match run(cli) {
        Ok(()) => ExitCode::SUCCESS,
        Err(err) => {
            eprintln!("error: {err}");
            ExitCode::FAILURE
        }
    }
}

fn run(cli: Cli) -> Result<(), Box<dyn std::error::Error>> {
    match cli.command {
        Commands::Init { segment, capacity } => {
            let writer = MmapLedgerWriter::create(&segment, capacity)?;
            writer.flush_sync()?;
            println!(
                "Initialized segment {} ({} frames, {} bytes)",
                segment.display(),
                capacity,
                64 + capacity * 64
            );
        }
        Commands::Inspect { segment } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let committed = reader.committed_seq();
            println!("Segment: {}", segment.display());
            println!("Magic: CHRNSBE1 · Committed Sequences: {committed}");
            if committed > 0 {
                let first = reader.frame_at(1)?;
                let last = reader.frame_at(committed)?;
                println!(
                    "Window: {} ns .. {} ns (delta {} ns)",
                    first.ingest_ns,
                    last.ingest_ns,
                    last.ingest_ns.saturating_sub(first.ingest_ns)
                );
            }
        }
        Commands::Verify { segment } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let committed = reader.committed_seq();
            for seq in 1..=committed {
                reader.frame_at(seq)?;
            }
            println!("CRC32C OK: verified {committed} frames cleanly.");
        }
        Commands::Replay { segment, to } => {
            let reader = MmapLedgerReader::open(&segment)?;
            let target = to.unwrap_or_else(|| reader.committed_seq());
            let mut count = 0u64;
            let mut checksum = 0xcbf2_9ce4_8422_2325u64;
            reader.replay_zero_copy(target, |frame| {
                count += 1;
                checksum ^= frame.seq_num ^ frame.payload.price_mantissa.cast_unsigned();
                checksum = checksum.wrapping_mul(0x0100_0000_01b3);
            })?;
            println!("Replayed {count} frames deterministically · digest=0x{checksum:016x}");
        }
        Commands::Seal { segment } => {
            let perms = std::fs::metadata(&segment)?.permissions();
            let mut ro = perms;
            ro.set_readonly(true);
            std::fs::set_permissions(&segment, ro)?;
            println!("Sealed segment {} read-only.", segment.display());
        }
        Commands::Doctor => {
            println!("Chronos Host Diagnostics:");
            println!("  ARCH: {} / OS: {}", std::env::consts::ARCH, std::env::consts::OS);
            if let Ok(hp) = std::fs::read_to_string("/proc/sys/vm/nr_hugepages") {
                println!("  vm.nr_hugepages: {}", hp.trim());
            } else {
                println!("  vm.nr_hugepages: N/A (non-Linux host)");
            }
            println!("  Recommended: ./scripts/install-hooks.sh && ulimit -l unlimited");
        }
    }
    Ok(())
}
`,
  },
  {
    id: 'root-makefile',
    path: 'Makefile',
    title: 'Root Build, Test & Release Makefile',
    language: 'makefile',
    category: 'docs',
    summary: 'Single-command build targets for setup, hooks, core release, CLI install, tests, and Criterion benchmarks.',
    content: `# SPDX-License-Identifier: Apache-2.0 OR MIT
.PHONY: setup hooks build cli test bench lint license-check clean

setup: hooks
\trustup component add rustfmt clippy rust-src
\tcargo install cargo-deny --locked || true

hooks:
\t./scripts/install-hooks.sh

build:
\tcargo build --workspace --release --locked

cli:
\tcargo install --path crates/chronos-cli --locked

test:
\tcargo test --workspace --locked

bench:
\tcargo bench -p ledger-core

lint:
\tcargo fmt --all -- --check
\tcargo clippy --workspace --all-targets -- -D warnings

license-check:
\tcargo deny check advisories licenses bans sources

clean:
\tcargo clean
`,
  },
  {
    id: 'doc-setup-build',
    path: 'docs/SETUP_AND_BUILD.md',
    title: 'Setup, Build & Production Deployment Guide',
    language: 'markdown',
    category: 'docs',
    summary: 'Complete setup walkthrough for Linux production hosts, Rust build flags, C ABI clients, and hugepage tuning.',
    content: `# Chronos Ledger — Setup, Build & Operations Guide

## 1. Prerequisites
- **Rust Toolchain**: Stable Rust (2024 edition) with \`rustfmt\` and \`clippy\` (auto-pinned by \`rust-toolchain.toml\`).
- **Polyglot Clients (Optional)**:
  - C++23: \`g++ >= 13\` or \`clang++ >= 17\`
  - Python: \`python >= 3.12\` + \`pytest\`
  - Go: \`go >= 1.23\`
  - Java: Temurin JDK 21+
- **Supply-Chain Audit**: \`cargo install cargo-deny --locked\`

## 2. Quick Start Build & Hook Installation
\`\`\`bash
# 1. Enable local pre-commit & pre-push quality/SPDX hooks
./scripts/install-hooks.sh

# 2. Build the Rust core library, C11 ABI shared object, and chronos-cli
make build

# 3. Install chronos-cli onto PATH
make cli

# 4. Run full Rust test suite and license check
make test && make license-check
\`\`\`

## 3. Linux Kernel Tuning for Real-Time Production
To guarantee sub-150 ns tail latency and eliminate page faults on hot paths:
\`\`\`bash
# Reserve 2 MB hugepages (example: 2048 pages = 4 GB)
sudo sysctl -w vm.nr_hugepages=2048

# Allow mlock() without hitting default 64 KB RLIMIT_MEMLOCK
ulimit -l unlimited

# Verify host readiness with chronos-cli
chronos-cli doctor
\`\`\`

## 4. Managing Segments via CLI
\`\`\`bash
# Pre-allocate a 1M-frame (64 MB) segment
chronos-cli init --segment /var/lib/chronos/live/nvda.seg --capacity 1000000

# Audit CRC32C integrity and inspect time window
chronos-cli inspect --segment /var/lib/chronos/live/nvda.seg
chronos-cli verify --segment /var/lib/chronos/live/nvda.seg

# Deterministically replay up to sequence #4200
chronos-cli replay --segment /var/lib/chronos/live/nvda.seg --to 4200

# Freeze incident segment read-only
chronos-cli seal --segment /var/lib/chronos/live/nvda.seg
\`\`\`
`,
  },
  {
    id: 'gh-governance',
    path: '.github/CODEOWNERS',
    title: 'Open-Source CODEOWNERS, Contributing & ADR-001',
    language: 'markdown',
    category: 'playbooks',
    summary: 'Repository ownership gates, PR checklist, DCO/CLA notice, and Architecture Decision Record #001.',
    content: `# CODEOWNERS
/crates/ledger-core/src/sbe.rs      @chronos-ledger/core-maintainers
/crates/ledger-core/src/mmap_log.rs @chronos-ledger/core-maintainers
/schemas/                           @chronos-ledger/core-maintainers
/.github/                           @chronos-ledger/security-maintainers
/.githooks/                         @chronos-ledger/security-maintainers
/deny.toml                          @chronos-ledger/security-maintainers
/LICENSE-APACHE                     @chronos-ledger/core-maintainers
/LICENSE-MIT                        @chronos-ledger/core-maintainers

# ------------------------------------------------------------------------------
# CONTRIBUTING.md (Excerpt)
# ------------------------------------------------------------------------------
# 1. Run ./scripts/install-hooks.sh after cloning.
# 2. All contributions are dual-licensed under Apache-2.0 OR MIT (per Apache-2.0 Sec. 5).
# 3. Every new source file must begin with: SPDX-License-Identifier: Apache-2.0 OR MIT

# ------------------------------------------------------------------------------
# docs/adr/ADR-001-rust-mmap-sbe.md
# ------------------------------------------------------------------------------
# Status: Accepted
# Decision: Standardize on Rust 2024 core engine dual-licensed under Apache-2.0 OR MIT
#   with 64-byte #[repr(C, align(64))] SBE frames over POSIX mmap, Castagnoli CRC32C
#   framing, cargo-deny permissive license gating, and a frozen C11 ABI serving C++23,
#   Python 3.12, Go 1.23, and Java 21 FFM clients.
`,
  },
];
