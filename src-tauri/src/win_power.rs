use crate::state::RuntimeState;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tauri::AppHandle;

static WALLPAPER_CHANGE_EPOCH: AtomicU64 = AtomicU64::new(0);

/// Monotonic counter incremented whenever Windows broadcasts `WM_SETTINGCHANGE`
/// (`SPI_SETDESKWALLPAPER`) or unlocks a session so the reactive Wallpaper Accent
/// provider refreshes immediately without high-frequency polling.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn wallpaper_change_epoch() -> u64 {
    WALLPAPER_CHANGE_EPOCH.load(Ordering::Relaxed)
}

#[cfg(windows)]
fn bump_wallpaper_change_epoch() {
    WALLPAPER_CHANGE_EPOCH.fetch_add(1, Ordering::Relaxed);
}

#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct PowerStateTracker {
    pub locked: bool,
    pub suspended: bool,
}

impl PowerStateTracker {
    pub fn is_paused(&self) -> bool {
        self.locked || self.suspended
    }

    pub fn set_locked(&mut self, value: bool) -> Option<bool> {
        let prev = self.is_paused();
        self.locked = value;
        let next = self.is_paused();
        (next != prev).then_some(next)
    }

    pub fn set_suspended(&mut self, value: bool) -> Option<bool> {
        let prev = self.is_paused();
        self.suspended = value;
        let next = self.is_paused();
        (next != prev).then_some(next)
    }
}

#[cfg(windows)]
pub fn spawn_power_monitor(app: AppHandle, state: Arc<Mutex<RuntimeState>>) {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::OnceLock;
    use tauri::Emitter;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::RemoteDesktop::{
        WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW,
        TranslateMessage, MSG, PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMECRITICAL,
        PBT_APMRESUMESTANDBY, PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, SPI_SETDESKWALLPAPER,
        WM_POWERBROADCAST, WM_SETTINGCHANGE, WM_WTSSESSION_CHANGE, WNDCLASSW, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_POPUP, WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
    };

    struct PowerHook {
        app: AppHandle,
        state: Arc<Mutex<RuntimeState>>,
        tracker: Mutex<PowerStateTracker>,
    }

    static POWER_HOOK: OnceLock<PowerHook> = OnceLock::new();
    let _ = POWER_HOOK.set(PowerHook {
        app,
        state,
        tracker: Mutex::new(PowerStateTracker::default()),
    });

    fn apply_power_transition(hook: &PowerHook, paused: bool) {
        if let Ok(mut g) = hook.state.lock() {
            g.power_paused = paused;
            if !paused {
                g.auto_hide_policy.reset();
            }
        }
        if !paused {
            crate::win_icons::clear_negative_cache();
            let full_hide = hook
                .state
                .lock()
                .map(|g| g.taskbar_mode == "full-hide")
                .unwrap_or(false);
            if full_hide {
                let _ = crate::win_taskbar::enforce_full_hide_if_needed();
            }
            crate::win_monitor::apply_all_dock_bounds(&hook.app, &hook.state);
            crate::win_monitor::reassert_all_overlays_topmost(&hook.app, &hook.state);
        }
        let _ = hook.app.emit("dock:power-state", paused);
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if let Some(hook) = POWER_HOOK.get() {
            if msg == WM_SETTINGCHANGE && wparam.0 as u32 == SPI_SETDESKWALLPAPER.0 {
                bump_wallpaper_change_epoch();
            } else if msg == WM_WTSSESSION_CHANGE {
                let changed = if let Ok(mut t) = hook.tracker.lock() {
                    match wparam.0 as u32 {
                        WTS_SESSION_LOCK => t.set_locked(true),
                        WTS_SESSION_UNLOCK => {
                            bump_wallpaper_change_epoch();
                            t.set_locked(false)
                        }
                        _ => None,
                    }
                } else {
                    None
                };
                if let Some(paused) = changed {
                    apply_power_transition(hook, paused);
                }
            } else if msg == WM_POWERBROADCAST {
                let changed = if let Ok(mut t) = hook.tracker.lock() {
                    match wparam.0 as u32 {
                        PBT_APMSUSPEND => t.set_suspended(true),
                        PBT_APMRESUMEAUTOMATIC
                        | PBT_APMRESUMESUSPEND
                        | PBT_APMRESUMECRITICAL
                        | PBT_APMRESUMESTANDBY => t.set_suspended(false),
                        _ => None,
                    }
                } else {
                    None
                };
                if let Some(paused) = changed {
                    apply_power_transition(hook, paused);
                }
            }
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    std::thread::spawn(move || unsafe {
        let hmod = GetModuleHandleW(None).unwrap_or_default();
        let hinst = HINSTANCE(hmod.0);
        let class_name: Vec<u16> = OsStr::new("LumeDockPowerMsgWnd")
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let wc = WNDCLASSW {
            lpfnWndProc: Some(wnd_proc),
            hInstance: hinst,
            lpszClassName: PCWSTR(class_name.as_ptr()),
            ..Default::default()
        };
        RegisterClassW(&wc);
        // Invisible unshown top-level tool window (0x0) so Windows delivers both
        // WTS session notifications, power broadcasts, AND top-level WM_SETTINGCHANGE
        // (`SPI_SETDESKWALLPAPER`) broadcasts (which HWND_MESSAGE windows do not receive).
        let Ok(hwnd) = CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            PCWSTR(class_name.as_ptr()),
            PCWSTR(class_name.as_ptr()),
            WS_POPUP,
            0,
            0,
            0,
            0,
            None,
            None,
            hinst,
            None,
        ) else {
            return;
        };
        let _ = WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    });
}

#[cfg(not(windows))]
pub fn spawn_power_monitor(_app: AppHandle, _state: Arc<Mutex<RuntimeState>>) {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn power_tracker_merges_lock_and_suspend_without_premature_resume() {
        let mut t = PowerStateTracker::default();
        assert!(!t.is_paused());
        assert_eq!(t.set_locked(true), Some(true));
        assert_eq!(t.set_suspended(true), None);
        assert_eq!(t.set_suspended(false), None, "still locked on wake from suspend");
        assert!(t.is_paused());
        assert_eq!(t.set_locked(false), Some(false));
        assert!(!t.is_paused());
    }
}
