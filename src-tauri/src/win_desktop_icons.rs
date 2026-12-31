//! Native Windows desktop-icon visibility control & blank-desktop double-click gesture.
//! Zero DLL injection, zero admin rights: locates Explorer's active `SHELLDLL_DefView` /
//! `SysListView32` and sends `WM_COMMAND` (`0x7402`), plus a lightweight `WH_MOUSE_LL`
//! gesture detector that filters out drags, bounce, triple-clicks, and icon hits.

use crate::win_desktop::SystemActionResult;
use serde::Serialize;

pub fn desktop_icons_toggle_message(
    visible_before: Option<bool>,
    visible_after: Option<bool>,
) -> String {
    match visible_after {
        Some(false) => "已隐藏桌面图标，尽情欣赏壁纸".into(),
        Some(true) => "已恢复显示桌面图标".into(),
        None => match visible_before {
            Some(true) => "已隐藏桌面图标，尽情欣赏壁纸".into(),
            Some(false) => "已恢复显示桌面图标".into(),
            None => "已切换桌面图标显示状态".into(),
        },
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopIconsToggleEvent {
    pub ok: bool,
    pub visible: Option<bool>,
    pub message: String,
}

/// Pure state machine for zero-injection blank-desktop double-click detection.
/// Rejects drags (>8px between button down & up), contact bounce (<25ms),
/// distant taps (>max_dist_px), and rapid triple-clicks (<350ms cooldown).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct DesktopBlankDoubleClickState {
    down_pos: Option<(i32, i32)>,
    last_up: Option<(i32, i32, u64)>,
    last_trigger_ms: u64,
}

impl DesktopBlankDoubleClickState {
    pub fn record_down(&mut self, x: i32, y: i32) {
        self.down_pos = Some((x, y));
    }

    pub fn record_up(
        &mut self,
        x: i32,
        y: i32,
        now_ms: u64,
        max_interval_ms: u64,
        max_dist_px: i32,
    ) -> Option<(i32, i32)> {
        if let Some((dx, dy)) = self.down_pos.take() {
            if (x - dx).abs() > 8 || (y - dy).abs() > 8 {
                self.last_up = None;
                return None;
            }
        }
        if self.last_trigger_ms > 0 && now_ms.saturating_sub(self.last_trigger_ms) < 350 {
            self.last_up = None;
            return None;
        }
        let max_d = max_dist_px.max(4);
        let max_dt = max_interval_ms.clamp(200, 900);
        if let Some((px, py, pt)) = self.last_up {
            let dt = now_ms.saturating_sub(pt);
            if (25..=max_dt).contains(&dt) && (x - px).abs() <= max_d && (y - py).abs() <= max_d {
                self.last_up = None;
                self.last_trigger_ms = now_ms;
                return Some((x, y));
            }
        }
        self.last_up = Some((x, y, now_ms));
        None
    }
}

static PRESENTATION_HID_DESKTOP_ICONS: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

pub fn restore_desktop_icons_on_exit() {
    if PRESENTATION_HID_DESKTOP_ICONS.swap(false, std::sync::atomic::Ordering::SeqCst) {
        let _ = set_desktop_icons_visible(true, false);
    }
}

#[cfg(windows)]
mod platform {
    use super::{
        desktop_icons_toggle_message, DesktopBlankDoubleClickState, DesktopIconsToggleEvent,
        PRESENTATION_HID_DESKTOP_ICONS,
    };
    use crate::win_desktop::SystemActionResult;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::{mpsc, Mutex, OnceLock};
    use tauri::Emitter;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{BOOL, HINSTANCE, HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, DispatchMessageW, EnumWindows, FindWindowExW, FindWindowW, GetMessageW,
        GetParent, GetSystemMetrics, IsWindowVisible, PostThreadMessageW, SendMessageTimeoutW,
        SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, WindowFromPoint, HHOOK, MSG,
        MSLLHOOKSTRUCT, SMTO_ABORTIFHUNG, SM_CXDOUBLECLK, SM_CYDOUBLECLK, WH_MOUSE_LL,
        WM_LBUTTONDOWN, WM_LBUTTONUP, WM_QUIT,
    };

    fn wide_nul(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    /// Locates Windows Explorer's active desktop `SHELLDLL_DefView` (under `Progman`, nested
    /// child `WorkerW` on Win11 24H2+, or top-level `WorkerW` when live wallpapers split the
    /// desktop hierarchy) and its `SysListView32` desktop icon list child. Zero DLL injection.
    fn find_desktop_defview_and_listview() -> Option<(HWND, Option<HWND>)> {
        let defview_cls = wide_nul("SHELLDLL_DefView");
        let listview_cls = wide_nul("SysListView32");
        let progman_cls = wide_nul("Progman");
        let workerw_cls = wide_nul("WorkerW");

        let mut defview: Option<HWND> = None;
        if let Ok(progman) = unsafe { FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null()) } {
            if !progman.0.is_null() {
                if let Ok(h) = unsafe {
                    FindWindowExW(
                        progman,
                        HWND::default(),
                        PCWSTR(defview_cls.as_ptr()),
                        PCWSTR::null(),
                    )
                } {
                    if !h.0.is_null() {
                        defview = Some(h);
                    }
                }
                // Win11 24H2+ may nest a child WorkerW inside Progman.
                if defview.is_none() {
                    let mut after = HWND::default();
                    for _ in 0..16 {
                        let child_w = match unsafe {
                            FindWindowExW(
                                progman,
                                after,
                                PCWSTR(workerw_cls.as_ptr()),
                                PCWSTR::null(),
                            )
                        } {
                            Ok(h) if !h.0.is_null() => h,
                            _ => break,
                        };
                        if let Ok(h) = unsafe {
                            FindWindowExW(
                                child_w,
                                HWND::default(),
                                PCWSTR(defview_cls.as_ptr()),
                                PCWSTR::null(),
                            )
                        } {
                            if !h.0.is_null() {
                                defview = Some(h);
                                break;
                            }
                        }
                        after = child_w;
                    }
                }
            }
        }
        if defview.is_none() {
            struct DefViewCtx {
                defview_cls: Vec<u16>,
                found: Option<HWND>,
            }
            unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
                let ctx = &mut *(lparam.0 as *mut DefViewCtx);
                if let Ok(h) = FindWindowExW(
                    hwnd,
                    HWND::default(),
                    PCWSTR(ctx.defview_cls.as_ptr()),
                    PCWSTR::null(),
                ) {
                    if !h.0.is_null() {
                        ctx.found = Some(h);
                        return BOOL(0);
                    }
                }
                BOOL(1)
            }
            let mut ctx = DefViewCtx {
                defview_cls,
                found: None,
            };
            unsafe {
                let _ = EnumWindows(Some(enum_cb), LPARAM(&mut ctx as *mut DefViewCtx as isize));
            }
            defview = ctx.found;
        }
        let dv = defview?;
        let lv = unsafe {
            FindWindowExW(
                dv,
                HWND::default(),
                PCWSTR(listview_cls.as_ptr()),
                PCWSTR::null(),
            )
            .ok()
            .filter(|h| !h.0.is_null())
        };
        Some((dv, lv))
    }

    pub fn get_desktop_icons_visible() -> Option<bool> {
        let (_defview, listview) = find_desktop_defview_and_listview()?;
        listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() })
    }

    pub fn set_desktop_icons_visible(visible: bool, from_presentation: bool) -> SystemActionResult {
        if let Some(cur) = get_desktop_icons_visible() {
            if cur == visible {
                if !from_presentation || visible {
                    PRESENTATION_HID_DESKTOP_ICONS.store(false, Ordering::SeqCst);
                }
                return SystemActionResult {
                    ok: true,
                    message: Some(if visible {
                        "桌面图标当前已显示".into()
                    } else {
                        "桌面图标当前已隐藏".into()
                    }),
                };
            }
        }
        let res = toggle_desktop_icons();
        if res.ok && from_presentation {
            PRESENTATION_HID_DESKTOP_ICONS.store(!visible, Ordering::SeqCst);
        } else if res.ok && visible {
            PRESENTATION_HID_DESKTOP_ICONS.store(false, Ordering::SeqCst);
        }
        res
    }

    fn is_point_on_blank_desktop(x: i32, y: i32) -> bool {
        const LVM_GETSELECTEDCOUNT: u32 = 0x1032;
        let Some((defview, listview)) = find_desktop_defview_and_listview() else {
            return false;
        };
        let hit = unsafe { WindowFromPoint(POINT { x, y }) };
        if hit.0.is_null() {
            return false;
        }
        let lv_visible = listview.map_or(false, |lv| unsafe { IsWindowVisible(lv).as_bool() });
        let on_desktop_surface = hit == defview
            || listview.map_or(false, |lv| hit == lv)
            || (!lv_visible && unsafe { GetParent(defview).ok() == Some(hit) });
        if !on_desktop_surface {
            return false;
        }
        if let Some(lv) = listview {
            if lv_visible {
                let mut selected_count: usize = 0;
                let ok = unsafe {
                    SendMessageTimeoutW(
                        lv,
                        LVM_GETSELECTEDCOUNT,
                        WPARAM(0),
                        LPARAM(0),
                        SMTO_ABORTIFHUNG,
                        80,
                        Some(&mut selected_count),
                    )
                    .0 != 0
                };
                if !ok || selected_count > 0 {
                    return false;
                }
            }
        }
        true
    }

    #[derive(Clone, Copy)]
    enum DesktopClickMsg {
        Down(i32, i32),
        Up(i32, i32, u64),
    }

    static DESKTOP_HOOK_TID: AtomicU32 = AtomicU32::new(0);
    static DESKTOP_CLICK_TX: OnceLock<Mutex<Option<mpsc::Sender<DesktopClickMsg>>>> =
        OnceLock::new();
    static DESKTOP_HOOK_START: OnceLock<std::time::Instant> = OnceLock::new();

    pub fn stop_desktop_dblclick_hook() {
        let tid = DESKTOP_HOOK_TID.swap(0, Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
            }
        }
        if let Some(cell) = DESKTOP_CLICK_TX.get() {
            if let Ok(mut g) = cell.lock() {
                *g = None;
            }
        }
    }

    pub fn set_desktop_dblclick_toggle_enabled(app: &tauri::AppHandle, enabled: bool) -> bool {
        unsafe extern "system" fn ll_desktop_mouse_proc(
            code: i32,
            wparam: WPARAM,
            lparam: LPARAM,
        ) -> LRESULT {
            if code >= 0 {
                let msg = wparam.0 as u32;
                if msg == WM_LBUTTONDOWN || msg == WM_LBUTTONUP {
                    let ms = &*(lparam.0 as *const MSLLHOOKSTRUCT);
                    // Ignore injected/synthetic clicks (LLMHF_INJECTED = 0x1)
                    if (ms.flags & 0x0000_0001) == 0 {
                        if let Some(cell) = DESKTOP_CLICK_TX.get() {
                            if let Ok(guard) = cell.try_lock() {
                                if let Some(tx) = guard.as_ref() {
                                    let ev = if msg == WM_LBUTTONDOWN {
                                        DesktopClickMsg::Down(ms.pt.x, ms.pt.y)
                                    } else {
                                        let t0 = DESKTOP_HOOK_START
                                            .get_or_init(std::time::Instant::now);
                                        DesktopClickMsg::Up(
                                            ms.pt.x,
                                            ms.pt.y,
                                            t0.elapsed().as_millis() as u64,
                                        )
                                    };
                                    let _ = tx.send(ev);
                                }
                            }
                        }
                    }
                }
            }
            CallNextHookEx(HHOOK::default(), code, wparam, lparam)
        }

        if !enabled {
            stop_desktop_dblclick_hook();
            return true;
        }

        if DESKTOP_HOOK_TID.load(Ordering::SeqCst) != 0 {
            return true;
        }
        let _ = DESKTOP_HOOK_START.get_or_init(std::time::Instant::now);
        let (tx, rx) = mpsc::channel::<DesktopClickMsg>();
        let cell = DESKTOP_CLICK_TX.get_or_init(|| Mutex::new(None));
        if let Ok(mut g) = cell.lock() {
            *g = Some(tx);
        }
        let (ready_tx, ready_rx) = mpsc::channel::<bool>();

        std::thread::spawn(move || unsafe {
            let tid = GetCurrentThreadId();
            DESKTOP_HOOK_TID.store(tid, Ordering::SeqCst);
            let hook = SetWindowsHookExW(
                WH_MOUSE_LL,
                Some(ll_desktop_mouse_proc),
                HINSTANCE::default(),
                0,
            );
            let Ok(hhk) = hook else {
                DESKTOP_HOOK_TID.store(0, Ordering::SeqCst);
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
            DESKTOP_HOOK_TID.store(0, Ordering::SeqCst);
        });

        let ok = ready_rx
            .recv_timeout(std::time::Duration::from_millis(800))
            .unwrap_or(false);
        if ok {
            let app_clone = app.clone();
            std::thread::spawn(move || {
                let mut detector = DesktopBlankDoubleClickState::default();
                while let Ok(ev) = rx.recv() {
                    match ev {
                        DesktopClickMsg::Down(x, y) => detector.record_down(x, y),
                        DesktopClickMsg::Up(x, y, now_ms) => {
                            let dbl_ms = unsafe { GetDoubleClickTime() } as u64;
                            let max_dist = unsafe {
                                GetSystemMetrics(SM_CXDOUBLECLK)
                                    .max(GetSystemMetrics(SM_CYDOUBLECLK))
                                    .max(8)
                            };
                            if let Some((tx_x, tx_y)) =
                                detector.record_up(x, y, now_ms, dbl_ms.clamp(250, 700), max_dist)
                            {
                                if is_point_on_blank_desktop(tx_x, tx_y) {
                                    let res = toggle_desktop_icons();
                                    let visible = get_desktop_icons_visible();
                                    let _ = app_clone.emit(
                                        "dock:desktop-icons-toggled",
                                        DesktopIconsToggleEvent {
                                            ok: res.ok,
                                            visible,
                                            message: res
                                                .message
                                                .unwrap_or_else(|| "已切换桌面图标显示状态".into()),
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
            });
        } else if let Ok(mut g) = cell.lock() {
            *g = None;
        }
        ok
    }

    pub fn toggle_desktop_icons() -> SystemActionResult {
        const WM_COMMAND_MSG: u32 = 0x0111;
        const DESKTOP_TOGGLE_ICONS_CMD: usize = 0x7402;
        let Some((defview, listview)) = find_desktop_defview_and_listview() else {
            return SystemActionResult {
                ok: false,
                message: Some("未找到 Windows 桌面图标视图，请稍后重试".into()),
            };
        };
        let visible_before = listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() });
        let mut cmd_res: usize = 0;
        let sent = unsafe {
            SendMessageTimeoutW(
                defview,
                WM_COMMAND_MSG,
                WPARAM(DESKTOP_TOGGLE_ICONS_CMD),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                500,
                Some(&mut cmd_res),
            )
            .0 != 0
        };
        if !sent {
            return SystemActionResult {
                ok: false,
                message: Some("切换桌面图标显隐超时，请稍后重试".into()),
            };
        }
        let visible_after = listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() });
        SystemActionResult {
            ok: true,
            message: Some(desktop_icons_toggle_message(visible_before, visible_after)),
        }
    }
}

#[cfg(windows)]
pub use platform::{
    get_desktop_icons_visible, set_desktop_dblclick_toggle_enabled, set_desktop_icons_visible,
    stop_desktop_dblclick_hook, toggle_desktop_icons,
};

#[cfg(not(windows))]
pub fn get_desktop_icons_visible() -> Option<bool> {
    None
}

#[cfg(not(windows))]
pub fn set_desktop_icons_visible(_visible: bool, _from_presentation: bool) -> SystemActionResult {
    SystemActionResult {
        ok: false,
        message: Some("桌面图标显隐仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn set_desktop_dblclick_toggle_enabled(_app: &tauri::AppHandle, _enabled: bool) -> bool {
    false
}

#[cfg(not(windows))]
pub fn stop_desktop_dblclick_hook() {}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn toggle_desktop_icons() -> SystemActionResult {
    SystemActionResult {
        ok: false,
        message: Some("该系统快捷指令仅支持 Windows".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_icons_toggle_action_and_status_copy_stay_accurate() {
        assert_eq!(
            desktop_icons_toggle_message(Some(true), Some(false)),
            "已隐藏桌面图标，尽情欣赏壁纸"
        );
        assert_eq!(
            desktop_icons_toggle_message(Some(false), Some(true)),
            "已恢复显示桌面图标"
        );
        assert_eq!(
            desktop_icons_toggle_message(None, None),
            "已切换桌面图标显示状态"
        );
        #[cfg(not(windows))]
        {
            let res = crate::win_desktop::run_system_action("toggle-desktop-icons");
            assert!(!res.ok);
            assert_eq!(res.message.as_deref(), Some("该系统快捷指令仅支持 Windows"));
        }
    }

    #[test]
    fn blank_desktop_double_click_state_rejects_drags_bounce_and_triple_clicks() {
        let mut st = DesktopBlankDoubleClickState::default();
        // Normal double-click within 450ms & 6px triggers once
        st.record_down(500, 400);
        assert_eq!(st.record_up(501, 401, 1000, 480, 8), None);
        st.record_down(502, 402);
        assert_eq!(st.record_up(503, 402, 1220, 480, 8), Some((503, 402)));
        // Immediate 3rd click within 350ms cooldown must NOT re-trigger
        st.record_down(503, 402);
        assert_eq!(st.record_up(503, 402, 1400, 480, 8), None);
        // Drag (>8px between down & up) must clear state and never trigger
        st.record_down(600, 600);
        assert_eq!(st.record_up(600, 600, 2000, 480, 8), None);
        st.record_down(600, 600);
        assert_eq!(st.record_up(640, 600, 2180, 480, 8), None);
        // Distant 2nd click (>max_dist_px) must NOT trigger
        st.record_down(100, 100);
        assert_eq!(st.record_up(100, 100, 3000, 480, 8), None);
        st.record_down(160, 100);
        assert_eq!(st.record_up(160, 100, 3180, 480, 8), None);
        // Too-slow 2nd click (>480ms) must NOT trigger
        st.record_down(200, 200);
        assert_eq!(st.record_up(200, 200, 4000, 480, 8), None);
        st.record_down(200, 200);
        assert_eq!(st.record_up(200, 200, 4600, 480, 8), None);
    }
}
