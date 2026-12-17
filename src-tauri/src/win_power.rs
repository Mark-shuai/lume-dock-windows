use crate::state::RuntimeState;
use std::sync::{Arc, Mutex};
use tauri::AppHandle;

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
    use tauri::{Emitter, Manager};
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::RemoteDesktop::{
        WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, RegisterClassW,
        TranslateMessage, HWND_MESSAGE, MSG, PBT_APMRESUMEAUTOMATIC, PBT_APMRESUMECRITICAL,
        PBT_APMRESUMESTANDBY, PBT_APMRESUMESUSPEND, PBT_APMSUSPEND, WINDOW_EX_STYLE, WINDOW_STYLE,
        WM_POWERBROADCAST, WM_WTSSESSION_CHANGE, WNDCLASSW, WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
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
            if msg == WM_WTSSESSION_CHANGE {
                let changed = if let Ok(mut t) = hook.tracker.lock() {
                    match wparam.0 as u32 {
                        WTS_SESSION_LOCK => t.set_locked(true),
                        WTS_SESSION_UNLOCK => t.set_locked(false),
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
        let Ok(hwnd) = CreateWindowExW(
            WINDOW_EX_STYLE(0),
            PCWSTR(class_name.as_ptr()),
            PCWSTR(class_name.as_ptr()),
            WINDOW_STYLE(0),
            0,
            0,
            0,
            0,
            HWND_MESSAGE,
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
