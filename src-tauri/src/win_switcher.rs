use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::AppHandle;
#[cfg(windows)]
use tauri::Emitter;

static SUPPRESSED: AtomicBool = AtomicBool::new(false);
static ALT_TAB_ACTIVE: AtomicBool = AtomicBool::new(false);

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitcherStepPayload {
    pub step: i8,
}

/// Suppresses the Glass Alt+Tab hook (e.g. while a fullscreen game or exclusive 3D app is active).
pub fn set_suppressed(suppressed: bool) {
    SUPPRESSED.store(suppressed, Ordering::Relaxed);
    if suppressed {
        ALT_TAB_ACTIVE.store(false, Ordering::Relaxed);
    }
}

pub fn is_suppressed() -> bool {
    SUPPRESSED.load(Ordering::Relaxed)
}

/// Clears the hook's active Alt+Tab session flag when the UI switches to pinned search mode
/// or dismisses via click/Enter/Esc.
pub fn clear_active_session() {
    ALT_TAB_ACTIVE.store(false, Ordering::SeqCst);
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::sync::atomic::AtomicU32;
    use std::sync::Mutex;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_CONTROL, VK_ESCAPE, VK_LMENU, VK_LWIN, VK_MENU, VK_RMENU, VK_RWIN,
        VK_SHIFT, VK_TAB,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, PostThreadMessageW, SetWindowsHookExW,
        TranslateMessage, UnhookWindowsHookEx, HHOOK, KBDLLHOOKSTRUCT, LLKHF_ALTDOWN,
        LLKHF_INJECTED, MSG, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_QUIT, WM_SYSKEYDOWN,
        WM_SYSKEYUP,
    };

    enum SwitcherEvent {
        Step(i8),
        Commit,
        Cancel,
    }

    static SWITCHER_TX: std::sync::OnceLock<Mutex<Option<std::sync::mpsc::Sender<SwitcherEvent>>>> =
        std::sync::OnceLock::new();
    static HOOK_TID: AtomicU32 = AtomicU32::new(0);

    fn send_evt(ev: SwitcherEvent) {
        if let Some(cell) = SWITCHER_TX.get() {
            if let Ok(guard) = cell.try_lock() {
                if let Some(tx) = guard.as_ref() {
                    let _ = tx.send(ev);
                }
            }
        }
    }

    unsafe extern "system" fn ll_switcher_proc(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code >= 0 {
            let msg = wparam.0 as u32;
            let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            // Ignore synthetic/injected keys
            if (kb.flags.0 & LLKHF_INJECTED.0) == 0 {
                let vk = kb.vkCode;
                if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                    if vk == VK_TAB.0 as u32 {
                        let alt_down = (kb.flags.0 & LLKHF_ALTDOWN.0) != 0
                            || ((GetAsyncKeyState(VK_MENU.0 as i32) as u16 & 0x8000) != 0);
                        let ctrl_down =
                            (GetAsyncKeyState(VK_CONTROL.0 as i32) as u16 & 0x8000) != 0;
                        let win_down = ((GetAsyncKeyState(VK_LWIN.0 as i32) as u16 & 0x8000) != 0)
                            || ((GetAsyncKeyState(VK_RWIN.0 as i32) as u16 & 0x8000) != 0);
                        if alt_down && !ctrl_down && !win_down && !SUPPRESSED.load(Ordering::Relaxed)
                        {
                            let shift_down =
                                (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0;
                            ALT_TAB_ACTIVE.store(true, Ordering::SeqCst);
                            send_evt(SwitcherEvent::Step(if shift_down { -1 } else { 1 }));
                            return LRESULT(1);
                        }
                    } else if vk == VK_ESCAPE.0 as u32 && ALT_TAB_ACTIVE.swap(false, Ordering::SeqCst)
                    {
                        send_evt(SwitcherEvent::Cancel);
                        return LRESULT(1);
                    }
                } else if (msg == WM_KEYUP || msg == WM_SYSKEYUP)
                    && (vk == VK_LMENU.0 as u32 || vk == VK_RMENU.0 as u32)
                {
                    if ALT_TAB_ACTIVE.swap(false, Ordering::SeqCst) {
                        send_evt(SwitcherEvent::Commit);
                    }
                    // Never swallow Alt key-up so Windows modifier state stays strictly consistent
                }
            }
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    pub struct GlassAltTabHookManager {
        running: bool,
    }

    impl GlassAltTabHookManager {
        pub fn new() -> Self {
            Self { running: false }
        }

        pub fn start(&mut self, app: AppHandle) -> bool {
            if self.running {
                return true;
            }
            let (tx, rx) = std::sync::mpsc::channel::<SwitcherEvent>();
            let cell = SWITCHER_TX.get_or_init(|| Mutex::new(None));
            if let Ok(mut g) = cell.lock() {
                *g = Some(tx);
            }
            let (ready_tx, ready_rx) = std::sync::mpsc::channel::<bool>();

            std::thread::spawn(move || unsafe {
                let tid = GetCurrentThreadId();
                HOOK_TID.store(tid, Ordering::SeqCst);
                let hook = SetWindowsHookExW(
                    WH_KEYBOARD_LL,
                    Some(ll_switcher_proc),
                    HINSTANCE::default(),
                    0,
                );
                let Ok(hhk) = hook else {
                    HOOK_TID.store(0, Ordering::SeqCst);
                    let _ = ready_tx.send(false);
                    return;
                };
                let _ = ready_tx.send(true);
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
                    let _ = TranslateMessage(&msg);
                    DispatchMessageW(&msg);
                }
                let _ = UnhookWindowsHookEx(hhk);
                HOOK_TID.store(0, Ordering::SeqCst);
                ALT_TAB_ACTIVE.store(false, Ordering::SeqCst);
            });

            let ok = ready_rx
                .recv_timeout(std::time::Duration::from_millis(800))
                .unwrap_or(false);
            if ok {
                self.running = true;
                std::thread::spawn(move || {
                    while let Ok(ev) = rx.recv() {
                        match ev {
                            SwitcherEvent::Step(step) => {
                                let _ = app.emit("dock:alt-tab-step", SwitcherStepPayload { step });
                            }
                            SwitcherEvent::Commit => {
                                let _ = app.emit("dock:alt-tab-commit", ());
                            }
                            SwitcherEvent::Cancel => {
                                let _ = app.emit("dock:alt-tab-cancel", ());
                            }
                        }
                    }
                });
            }
            ok
        }

        pub fn stop(&mut self) {
            ALT_TAB_ACTIVE.store(false, Ordering::SeqCst);
            if let Some(cell) = SWITCHER_TX.get() {
                if let Ok(mut g) = cell.lock() {
                    *g = None;
                }
            }
            let tid = HOOK_TID.load(Ordering::SeqCst);
            if tid != 0 {
                unsafe {
                    let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
                }
            }
            self.running = false;
        }
    }

    impl Drop for GlassAltTabHookManager {
        fn drop(&mut self) {
            self.stop();
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub struct GlassAltTabHookManager;
    impl GlassAltTabHookManager {
        pub fn new() -> Self {
            Self
        }
        pub fn start(&mut self, _app: AppHandle) -> bool {
            false
        }
        pub fn stop(&mut self) {}
    }
}

pub use platform::GlassAltTabHookManager;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn suppression_and_active_session_flags_toggle_cleanly() {
        set_suppressed(false);
        assert!(!is_suppressed());
        set_suppressed(true);
        assert!(is_suppressed());
        clear_active_session();
        set_suppressed(false);
        assert!(!is_suppressed());
    }
}
