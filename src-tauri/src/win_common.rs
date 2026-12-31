//! Shared lightweight Windows FFI helpers (UTF-16 NUL strings & leak-proof RAII COM STA guard).

#[cfg(windows)]
pub(crate) fn wide_nul(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}

/// Leak-proof RAII guard for apartment-threaded COM (`COINIT_APARTMENTTHREADED`).
/// Calls `CoUninitialize` automatically on drop if and only if `CoInitializeEx` succeeded.
#[cfg(windows)]
pub(crate) struct ComApartmentGuard {
    initialized: bool,
}

#[cfg(windows)]
impl ComApartmentGuard {
    pub(crate) fn enter_sta() -> Self {
        use windows::Win32::System::Com::{CoInitializeEx, COINIT_APARTMENTTHREADED};
        let initialized = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok() };
        Self { initialized }
    }
}

#[cfg(windows)]
impl Drop for ComApartmentGuard {
    fn drop(&mut self) {
        if self.initialized {
            unsafe {
                windows::Win32::System::Com::CoUninitialize();
            }
        }
    }
}
