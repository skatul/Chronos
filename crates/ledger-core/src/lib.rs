// SPDX-License-Identifier: Apache-2.0
//! Chronos Ledger — Append-only, zero-copy memory-mapped SBE event store
//! for deterministic nanosecond-resolution replay.

#![deny(unsafe_op_in_unsafe_fn)]
#![warn(clippy::all, clippy::pedantic)]

pub mod ffi;
pub mod mmap_log;
pub mod replay;
pub mod sbe;
