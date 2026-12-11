// SPDX-License-Identifier: Apache-2.0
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
/// `path_utf8` must be a valid NUL-terminated UTF-8 C string pointer.
#[unsafe(no_mangle)]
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
/// `handle` must be null or a valid pointer returned by `chronos_reader_open`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn chronos_reader_committed_seq(handle: *const ChronosReaderHandle) -> u64 {
    if handle.is_null() {
        return 0;
    }
    // SAFETY: Non-null handle is valid until chronos_reader_close.
    unsafe { (*handle).inner.committed_seq() }
}

/// # Safety
/// `handle` must be null or a valid pointer returned by `chronos_reader_open`.
#[unsafe(no_mangle)]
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
/// `handle` must only be passed once to `chronos_reader_close`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn chronos_reader_close(handle: *mut ChronosReaderHandle) {
    if !handle.is_null() {
        // SAFETY: Reclaims Box allocation created in chronos_reader_open.
        unsafe { drop(Box::from_raw(handle)) };
    }
}
