//! Win32 `SetWinEventHook` event-driven window monitor.
//!
//! Replaces high-frequency polling of foreground windows and open window lists
//! with OS-pushed `WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS` notifications
//! (zero DLL injection). Callbacks perform only O(1) atomic increments so the
//! Win32 message loop never stalls.

use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::sync::Arc;

#[derive(Debug, Default)]
pub struct WindowEventSignal {
    fg_seq: AtomicU64,
    list_seq: AtomicU64,
    #[cfg_attr(not(windows), allow(dead_code))]
    fg_hwnd: AtomicUsize,
    #[cfg_attr(not(windows), allow(dead_code))]
    minimize_hwnd: AtomicUsize,
    #[cfg_attr(not(windows), allow(dead_code))]
    hook_active: AtomicBool,
}

impl WindowEventSignal {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn fg_seq(&self) -> u64 {
        self.fg_seq.load(Ordering::Acquire)
    }

    pub fn list_seq(&self) -> u64 {
        self.list_seq.load(Ordering::Acquire)
    }

    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn fg_hwnd(&self) -> usize {
        self.fg_hwnd.load(Ordering::Acquire)
    }

    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn set_fg_hwnd(&self, hwnd: usize) {
        self.fg_hwnd.store(hwnd, Ordering::Release);
    }

    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn set_minimize_hwnd(&self, hwnd: usize) {
        if hwnd != 0 {
            self.minimize_hwnd.store(hwnd, Ordering::Release);
        }
    }

    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn take_minimize_hwnd(&self) -> usize {
        self.minimize_hwnd.swap(0, Ordering::AcqRel)
    }

    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn is_hook_active(&self) -> bool {
        self.hook_active.load(Ordering::Acquire)
    }

    pub fn mark_foreground_and_list(&self) {
        self.fg_seq.fetch_add(1, Ordering::Release);
        self.list_seq.fetch_add(1, Ordering::Release);
    }

    pub fn mark_list_only(&self) {
        self.list_seq.fetch_add(1, Ordering::Release);
    }

    #[cfg(windows)]
    fn set_hook_active(&self, active: bool) {
        self.hook_active.store(active, Ordering::Release);
    }
}

/// Pure classification helper so event filtering rules are testable cross-platform.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WindowEventKind {
    Ignore,
    ForegroundAndList,
    ListOnly,
}

pub const EV_SYSTEM_FOREGROUND: u32 = 0x0003;
pub const EV_SYSTEM_MOVESIZEEND: u32 = 0x000B;
pub const EV_SYSTEM_MINIMIZESTART: u32 = 0x0016;
pub const EV_SYSTEM_MINIMIZEEND: u32 = 0x0017;
pub const EV_OBJECT_CREATE: u32 = 0x8000;
pub const EV_OBJECT_DESTROY: u32 = 0x8001;
pub const EV_OBJECT_SHOW: u32 = 0x8002;
pub const EV_OBJECT_HIDE: u32 = 0x8003;
pub const EV_OBJECT_NAMECHANGE: u32 = 0x800C;

pub fn classify_win_event(
    event: u32,
    id_object: i32,
    id_child: i32,
    hwnd_non_null: bool,
) -> WindowEventKind {
    if !hwnd_non_null || id_child != 0 {
        return WindowEventKind::Ignore;
    }
    match event {
        EV_SYSTEM_FOREGROUND
        | EV_SYSTEM_MOVESIZEEND
        | EV_SYSTEM_MINIMIZESTART
        | EV_SYSTEM_MINIMIZEEND => WindowEventKind::ForegroundAndList,
        EV_OBJECT_CREATE | EV_OBJECT_DESTROY | EV_OBJECT_SHOW | EV_OBJECT_HIDE => {
            if id_object == 0 {
                // OBJID_WINDOW == 0: top-level window lifecycle can also affect Smart Dodge occlusion
                WindowEventKind::ForegroundAndList
            } else {
                WindowEventKind::Ignore
            }
        }
        EV_OBJECT_NAMECHANGE => {
            if id_object == 0 {
                WindowEventKind::ListOnly
            } else {
                WindowEventKind::Ignore
            }
        }
        _ => WindowEventKind::Ignore,
    }
}

#[cfg(windows)]
pub fn spawn_win_event_hook(signal: Arc<WindowEventSignal>) {
    use std::sync::OnceLock;
    use windows::Win32::Foundation::{HMODULE, HWND};
    use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, GetMessageW, TranslateMessage, EVENT_OBJECT_CREATE, EVENT_OBJECT_HIDE,
        EVENT_OBJECT_NAMECHANGE, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND,
        EVENT_SYSTEM_MOVESIZEEND, MSG, WINEVENT_OUTOFCONTEXT, WINEVENT_SKIPOWNPROCESS,
    };

    static SIGNAL_SLOT: OnceLock<Arc<WindowEventSignal>> = OnceLock::new();
    let _ = SIGNAL_SLOT.set(signal.clone());

    unsafe extern "system" fn proc_cb(
        _hook: HWINEVENTHOOK,
        event: u32,
        hwnd: HWND,
        id_object: i32,
        id_child: i32,
        _thread: u32,
        _time: u32,
    ) {
        let Some(sig) = SIGNAL_SLOT.get() else {
            return;
        };
        match classify_win_event(event, id_object, id_child, !hwnd.0.is_null()) {
            WindowEventKind::Ignore => {}
            WindowEventKind::ForegroundAndList => {
                if event == EV_SYSTEM_FOREGROUND {
                    sig.set_fg_hwnd(hwnd.0 as usize);
                } else if event == EV_SYSTEM_MINIMIZESTART {
                    sig.set_minimize_hwnd(hwnd.0 as usize);
                }
                sig.mark_foreground_and_list();
            }
            WindowEventKind::ListOnly => sig.mark_list_only(),
        }
    }

    std::thread::spawn(move || unsafe {
        let flags = WINEVENT_OUTOFCONTEXT | WINEVENT_SKIPOWNPROCESS;
        let h1 = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            HMODULE::default(),
            Some(proc_cb),
            0,
            0,
            flags,
        );
        let h2 = SetWinEventHook(
            EVENT_SYSTEM_MOVESIZEEND,
            EVENT_SYSTEM_MINIMIZEEND,
            HMODULE::default(),
            Some(proc_cb),
            0,
            0,
            flags,
        );
        let h3 = SetWinEventHook(
            EVENT_OBJECT_CREATE,
            EVENT_OBJECT_HIDE,
            HMODULE::default(),
            Some(proc_cb),
            0,
            0,
            flags,
        );
        let h4 = SetWinEventHook(
            EVENT_OBJECT_NAMECHANGE,
            EVENT_OBJECT_NAMECHANGE,
            HMODULE::default(),
            Some(proc_cb),
            0,
            0,
            flags,
        );

        let any_ok = !h1.is_invalid() || !h2.is_invalid() || !h3.is_invalid() || !h4.is_invalid();
        signal.set_hook_active(any_ok);
        if !any_ok {
            return;
        }

        let mut msg = MSG::default();
        while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        for h in [h1, h2, h3, h4] {
            if !h.is_invalid() {
                let _ = UnhookWinEvent(h);
            }
        }
        signal.set_hook_active(false);
    });
}

#[cfg(not(windows))]
pub fn spawn_win_event_hook(_signal: Arc<WindowEventSignal>) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn event_classification_filters_noise_and_routes_flags() {
        assert_eq!(
            classify_win_event(EV_SYSTEM_FOREGROUND, 0, 0, true),
            WindowEventKind::ForegroundAndList
        );
        assert_eq!(
            classify_win_event(EV_SYSTEM_MOVESIZEEND, 0, 0, true),
            WindowEventKind::ForegroundAndList
        );
        assert_eq!(
            classify_win_event(EV_OBJECT_SHOW, 0, 0, true),
            WindowEventKind::ForegroundAndList
        );
        assert_eq!(
            classify_win_event(EV_OBJECT_NAMECHANGE, 0, 0, true),
            WindowEventKind::ListOnly
        );
        // Non-window child/control events must be filtered to prevent event storms
        assert_eq!(
            classify_win_event(EV_OBJECT_NAMECHANGE, -4, 0, true),
            WindowEventKind::Ignore
        );
        assert_eq!(
            classify_win_event(EV_OBJECT_CREATE, 0, 2, true),
            WindowEventKind::Ignore
        );
        assert_eq!(
            classify_win_event(EV_SYSTEM_FOREGROUND, 0, 0, false),
            WindowEventKind::Ignore
        );
    }

    #[test]
    fn signal_counters_increment_atomically() {
        let sig = WindowEventSignal::new();
        assert_eq!(sig.fg_seq(), 0);
        assert_eq!(sig.list_seq(), 0);
        sig.mark_list_only();
        assert_eq!(sig.fg_seq(), 0);
        assert_eq!(sig.list_seq(), 1);
        sig.mark_foreground_and_list();
        assert_eq!(sig.fg_seq(), 1);
        assert_eq!(sig.list_seq(), 2);
    }
}
