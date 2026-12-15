use tauri::AppHandle;
#[cfg(windows)]
use tauri::Emitter;

pub fn normalize_slot_shortcut_mode(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "alt" => "alt",
        "ctrl-alt" | "ctrl+alt" => "ctrl-alt",
        "win" => "win",
        _ => "off",
    }
}

pub fn slot_accelerator(mode: &str, digit: u8) -> Option<String> {
    if !(1..=9).contains(&digit) {
        return None;
    }
    match normalize_slot_shortcut_mode(mode) {
        "alt" => Some(format!("Alt+Digit{digit}")),
        "ctrl-alt" => Some(format!("CmdOrCtrl+Alt+Digit{digit}")),
        _ => None,
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::Mutex;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP,
        VIRTUAL_KEY, VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, GetMessageW, PostThreadMessageW, SetWindowsHookExW,
        TranslateMessage, UnhookWindowsHookEx, HHOOK, KBDLLHOOKSTRUCT, MSG, WH_KEYBOARD_LL,
        WM_KEYDOWN, WM_QUIT, WM_SYSKEYDOWN,
    };

    static SLOT_TX: std::sync::OnceLock<Mutex<Option<std::sync::mpsc::Sender<usize>>>> =
        std::sync::OnceLock::new();
    static HOOK_TID: AtomicU32 = AtomicU32::new(0);

    unsafe extern "system" fn ll_kbd_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
        if code >= 0 && (wparam.0 as u32 == WM_KEYDOWN || wparam.0 as u32 == WM_SYSKEYDOWN) {
            let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            let vk = kb.vkCode;
            // Only inspect top-row '1'..'9' (0x31..=0x39) while Win is held and Ctrl/Alt/Shift are not.
            if (0x31..=0x39).contains(&vk) {
                let win_down = ((GetAsyncKeyState(VK_LWIN.0 as i32) as u16 & 0x8000) != 0)
                    || ((GetAsyncKeyState(VK_RWIN.0 as i32) as u16 & 0x8000) != 0);
                if win_down {
                    let ctrl_down = (GetAsyncKeyState(VK_CONTROL.0 as i32) as u16 & 0x8000) != 0;
                    let alt_down = (GetAsyncKeyState(VK_MENU.0 as i32) as u16 & 0x8000) != 0;
                    let shift_down = (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0;
                    if !ctrl_down && !alt_down && !shift_down {
                        let slot_idx = (vk - 0x31) as usize;
                        if let Some(cell) = SLOT_TX.get() {
                            if let Ok(guard) = cell.try_lock() {
                                if let Some(tx) = guard.as_ref() {
                                    let _ = tx.send(slot_idx);
                                }
                            }
                        }
                        return LRESULT(1);
                    }
                }
            }
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    /// Injects an unassigned mask key (`0xE8`, same technique as PowerToys / AHK)
    /// while Win is still held so releasing Win after an intercepted `Win+1..9`
    /// never pops open the Windows Start Menu.
    fn suppress_start_menu() {
        let mask_vk = VIRTUAL_KEY(0xE8);
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: mask_vk,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: mask_vk,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        unsafe {
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    pub struct WinSlotHookManager {
        running: bool,
    }

    impl WinSlotHookManager {
        pub fn new() -> Self {
            Self { running: false }
        }

        pub fn start(&mut self, app: AppHandle) -> bool {
            if self.running {
                return true;
            }
            let (tx, rx) = std::sync::mpsc::channel::<usize>();
            let cell = SLOT_TX.get_or_init(|| Mutex::new(None));
            if let Ok(mut g) = cell.lock() {
                *g = Some(tx);
            }
            let (ready_tx, ready_rx) = std::sync::mpsc::channel::<bool>();

            // Dedicated lightweight hook thread (only intercepts Win+1..9)
            std::thread::spawn(move || unsafe {
                let tid = GetCurrentThreadId();
                HOOK_TID.store(tid, Ordering::SeqCst);
                let hook = SetWindowsHookExW(WH_KEYBOARD_LL, Some(ll_kbd_proc), HINSTANCE::default(), 0);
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
            });

            let ok = ready_rx
                .recv_timeout(std::time::Duration::from_millis(800))
                .unwrap_or(false);
            if ok {
                self.running = true;
                std::thread::spawn(move || {
                    let mut last_slot: Option<usize> = None;
                    let mut last_at = std::time::Instant::now()
                        .checked_sub(std::time::Duration::from_secs(1))
                        .unwrap_or_else(std::time::Instant::now);
                    while let Ok(slot_idx) = rx.recv() {
                        suppress_start_menu();
                        let now = std::time::Instant::now();
                        if last_slot == Some(slot_idx)
                            && now.duration_since(last_at) < std::time::Duration::from_millis(180)
                        {
                            continue;
                        }
                        last_slot = Some(slot_idx);
                        last_at = now;
                        let _ = app.emit("shortcut:activate-slot", slot_idx);
                    }
                });
            } else if let Ok(mut g) = cell.lock() {
                *g = None;
            }
            ok
        }

        pub fn stop(&mut self) {
            if !self.running {
                return;
            }
            self.running = false;
            if let Some(cell) = SLOT_TX.get() {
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
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;
    pub struct WinSlotHookManager;
    impl WinSlotHookManager {
        pub fn new() -> Self {
            Self
        }
        pub fn start(&mut self, _app: AppHandle) -> bool {
            false
        }
        pub fn stop(&mut self) {}
    }
}

pub use platform::WinSlotHookManager;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slot_shortcut_mode_and_accelerators_stay_strict() {
        assert_eq!(normalize_slot_shortcut_mode("alt"), "alt");
        assert_eq!(normalize_slot_shortcut_mode("CTRL-ALT"), "ctrl-alt");
        assert_eq!(normalize_slot_shortcut_mode("win"), "win");
        assert_eq!(normalize_slot_shortcut_mode("weird"), "off");
        assert_eq!(slot_accelerator("alt", 1).as_deref(), Some("Alt+Digit1"));
        assert_eq!(
            slot_accelerator("ctrl-alt", 9).as_deref(),
            Some("CmdOrCtrl+Alt+Digit9")
        );
        assert_eq!(slot_accelerator("win", 1), None);
        assert_eq!(slot_accelerator("off", 1), None);
        assert_eq!(slot_accelerator("alt", 0), None);
        assert_eq!(slot_accelerator("alt", 10), None);
    }
}
