//! Windows Taskbar UI Automation (UIA) proxy activation, Shell keyboard shortcuts,
//! and `.lnk` / `AppUserModelID` shortcut metadata resolution.
//!
//! Extracted from `win_windows.rs` to keep window enumeration & action code lean while
//! preserving zero-UAC elevated-window switching via documented `IUIAutomationInvokePattern`.

#[cfg(windows)]
mod platform {
    use crate::win_tray_heuristics::{
        is_overflow_chevron_button, score_taskbar_app_button, tray_button_matches_candidates,
    };
    use crate::win_windows::expand_env_vars;
    use crate::win_windows::platform::{focus_hwnd, to_wide, wait_for_visible_app_window};
    use std::collections::HashMap;
    use std::sync::Mutex;
    use windows::core::{Interface, GUID, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READ,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationInvokePattern, TreeScope_Descendants,
        UIA_ButtonControlTypeId, UIA_InvokePatternId, UIA_ListItemControlTypeId,
        UIA_MenuItemControlTypeId,
    };
    use windows::Win32::UI::HiDpi::{
        SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT,
        KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT,
        VIRTUAL_KEY, VK_CONTROL, VK_LEFT, VK_LWIN, VK_MENU, VK_RIGHT, VK_RWIN, VK_SHIFT, VK_TAB,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::UI::Shell::{IShellItem2, IShellLinkW, SHCreateItemFromParsingName, ShellLink};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowW, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect,
        GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, PostMessageW, SetCursorPos,
        ShowWindow, SW_HIDE, SW_SHOWNA, WM_CANCELMODE,
    };

    static LNK_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, Option<(String, String, String)>)>>,
    > = std::sync::OnceLock::new();
    static LNK_APPID_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, Option<String>)>>,
    > = std::sync::OnceLock::new();

    fn find_window_by_class(class_name: &str) -> Option<HWND> {
        let wide = to_wide(class_name);
        unsafe {
            let hwnd = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()).ok()?;
            if hwnd.0.is_null() {
                None
            } else {
                Some(hwnd)
            }
        }
    }

    fn collect_taskbar_hwnds() -> Vec<HWND> {
        let mut out: Vec<HWND> = Vec::new();
        if let Some(primary) = find_window_by_class("Shell_TrayWnd") {
            out.push(primary);
        }
        struct SecCtx {
            list: Vec<HWND>,
        }
        unsafe extern "system" fn sec_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut SecCtx);
            let mut cls_buf = [0u16; 64];
            let len = GetClassNameW(hwnd, &mut cls_buf);
            if len > 0 {
                let cls = String::from_utf16_lossy(&cls_buf[..len as usize]);
                if cls == "Shell_SecondaryTrayWnd" {
                    ctx.list.push(hwnd);
                }
            }
            BOOL(1)
        }
        let mut ctx = SecCtx { list: Vec::new() };
        unsafe {
            let _ = EnumWindows(Some(sec_cb), LPARAM(&mut ctx as *mut SecCtx as isize));
        }
        for h in ctx.list {
            if !out.contains(&h) {
                out.push(h);
            }
        }
        out
    }

    pub(crate) unsafe fn is_hwnd_activated(hwnd: HWND, pid: u32, was_iconic: bool) -> bool {
        if !IsWindow(hwnd).as_bool() {
            return false;
        }
        if was_iconic && IsIconic(hwnd).as_bool() {
            return false;
        }
        let fg = GetForegroundWindow();
        if fg == hwnd {
            return true;
        }
        if !fg.0.is_null() {
            let mut fg_pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut fg_pid));
            if fg_pid == pid {
                return true;
            }
        }
        false
    }

    unsafe fn wait_for_hwnd_state(
        hwnd: HWND,
        pid: u32,
        want_minimize: bool,
        was_iconic: bool,
        timeout_ms: u64,
    ) -> bool {
        let start = std::time::Instant::now();
        while start.elapsed().as_millis() < timeout_ms as u128 {
            let done = if want_minimize {
                IsIconic(hwnd).as_bool()
            } else {
                is_hwnd_activated(hwnd, pid, was_iconic)
            };
            if done {
                return true;
            }
            std::thread::sleep(std::time::Duration::from_millis(25));
        }
        if want_minimize {
            IsIconic(hwnd).as_bool()
        } else {
            is_hwnd_activated(hwnd, pid, was_iconic)
        }
    }

    fn click_screen_point_and_restore_cursor(
        cx: i32,
        cy: i32,
        double_click: bool,
        restore: Option<POINT>,
    ) {
        let down = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: MOUSEEVENTF_LEFTDOWN,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let up = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: MOUSEEVENTF_LEFTUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe {
            let _ = SetCursorPos(cx, cy);
            std::thread::sleep(std::time::Duration::from_millis(12));
            let _ = SendInput(&[down], std::mem::size_of::<INPUT>() as i32);
            std::thread::sleep(std::time::Duration::from_millis(15));
            let _ = SendInput(&[up], std::mem::size_of::<INPUT>() as i32);
            if double_click {
                std::thread::sleep(std::time::Duration::from_millis(38));
                let _ = SendInput(&[down], std::mem::size_of::<INPUT>() as i32);
                std::thread::sleep(std::time::Duration::from_millis(15));
                let _ = SendInput(&[up], std::mem::size_of::<INPUT>() as i32);
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
            if let Some(pt) = restore {
                let _ = SetCursorPos(pt.x, pt.y);
            }
        }
    }

    fn is_taskbar_truly_visible(tray_hwnd: HWND) -> bool {
        unsafe {
            if !IsWindowVisible(tray_hwnd).as_bool() {
                return false;
            }
            let mut rc = RECT::default();
            if GetWindowRect(tray_hwnd, &mut rc).is_err() {
                return false;
            }
            let w = rc.right - rc.left;
            let h = rc.bottom - rc.top;
            if w < 24 || h < 24 {
                return false;
            }
            let mon = MonitorFromPoint(
                POINT {
                    x: rc.left + w / 2,
                    y: rc.top + h / 2,
                },
                MONITOR_DEFAULTTONEAREST,
            );
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(mon, &mut mi).as_bool() {
                return true;
            }
            let mr = mi.rcMonitor;
            let ix_l = rc.left.max(mr.left);
            let ix_t = rc.top.max(mr.top);
            let ix_r = rc.right.min(mr.right);
            let ix_b = rc.bottom.min(mr.bottom);
            let vis_w = (ix_r - ix_l).max(0);
            let vis_h = (ix_b - ix_t).max(0);
            // When Windows auto-hide collapses Shell_TrayWnd to a 2px edge sliver, reject it.
            vis_w >= 24 && vis_h >= 24
        }
    }

    unsafe fn find_best_taskbar_button_uia(
        automation: &IUIAutomation,
        tb_hwnd: HWND,
        exe: &str,
        title: &str,
    ) -> Option<(i32, Option<IUIAutomationInvokePattern>, Option<(i32, i32)>)> {
        let Ok(root) = automation.ElementFromHandle(tb_hwnd) else {
            return None;
        };
        let Ok(cond) = automation.CreateTrueCondition() else {
            return None;
        };
        let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
            return None;
        };
        let mut tb_rect = RECT::default();
        let has_tb_rect = GetWindowRect(tb_hwnd, &mut tb_rect).is_ok();
        let len = arr.Length().unwrap_or(0).min(420);
        let mut best: Option<(i32, Option<IUIAutomationInvokePattern>, Option<(i32, i32)>)> = None;
        for i in 0..len {
            let Ok(el) = arr.GetElement(i) else { continue };
            let Ok(ct) = el.CurrentControlType() else { continue };
            if ct != UIA_ButtonControlTypeId
                && ct != UIA_MenuItemControlTypeId
                && ct != UIA_ListItemControlTypeId
            {
                continue;
            }
            let auto_id = el
                .CurrentAutomationId()
                .map(|b| b.to_string())
                .unwrap_or_default();
            let name = el
                .CurrentName()
                .map(|b| b.to_string())
                .unwrap_or_default();
            let Some(score) = score_taskbar_app_button(&auto_id, &name, exe, title) else {
                continue;
            };
            let inv = el
                .GetCurrentPattern(UIA_InvokePatternId)
                .ok()
                .and_then(|u| u.cast::<IUIAutomationInvokePattern>().ok());
            let pt = el.CurrentBoundingRectangle().ok().and_then(|r| {
                let w = r.right - r.left;
                let h = r.bottom - r.top;
                if w >= 12 && h >= 12 && w <= 480 && h <= 160 {
                    let cx = r.left + w / 2;
                    let cy = r.top + h / 2;
                    if !has_tb_rect
                        || (cx >= tb_rect.left
                            && cx <= tb_rect.right
                            && cy >= tb_rect.top
                            && cy <= tb_rect.bottom)
                    {
                        return Some((cx, cy));
                    }
                }
                None
            });
            if inv.is_none() && pt.is_none() {
                continue;
            }
            if best.as_ref().map(|(bs, _, _)| score > *bs).unwrap_or(true) {
                best = Some((score, inv, pt));
            }
        }
        best
    }

    /// If invoking a combined multi-window Taskbar button opened Windows' thumbnail flyout
    /// (`TaskListThumbnailWnd`), finds and invokes the matching window entry inside it.
    unsafe fn try_invoke_taskbar_thumbnail_item(automation: &IUIAutomation, title: &str) -> bool {
        let title_low = title.trim().to_ascii_lowercase();
        if title_low.is_empty() {
            return false;
        }
        let Some(thumb_hwnd) = find_window_by_class("TaskListThumbnailWnd")
            .filter(|h| IsWindowVisible(*h).as_bool())
        else {
            return false;
        };
        let Ok(root) = automation.ElementFromHandle(thumb_hwnd) else {
            return false;
        };
        let Ok(cond) = automation.CreateTrueCondition() else {
            return false;
        };
        let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
            return false;
        };
        let len = arr.Length().unwrap_or(0).min(120);
        let mut best: Option<(i32, IUIAutomationInvokePattern)> = None;
        for i in 0..len {
            let Ok(el) = arr.GetElement(i) else { continue };
            let Ok(ct) = el.CurrentControlType() else { continue };
            if ct != UIA_ListItemControlTypeId && ct != UIA_ButtonControlTypeId {
                continue;
            }
            let name = el
                .CurrentName()
                .map(|b| b.to_string())
                .unwrap_or_default()
                .trim()
                .to_ascii_lowercase();
            if name.is_empty() || name.contains("关闭") || name == "close" {
                continue;
            }
            let score = if name == title_low {
                200
            } else if name.contains(&title_low) || title_low.contains(&name) {
                120
            } else {
                0
            };
            if score == 0 {
                continue;
            }
            if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                    if best.as_ref().map(|(bs, _)| score > *bs).unwrap_or(true) {
                        best = Some((score, inv));
                    }
                }
            }
        }
        if let Some((_, inv)) = best {
            return inv.Invoke().is_ok();
        }
        false
    }

    /// Proxies activation (or active-window toggle-minimize) of an elevated (High-IL) window
    /// through `explorer.exe`'s own Windows Taskbar app button via documented UI Automation
    /// (`IUIAutomationInvokePattern`), enabling zero-UAC switching without elevating Lume Dock.
    pub(crate) fn try_taskbar_uia_toggle_window(
        hwnd: HWND,
        pid: u32,
        exe: &str,
        title: &str,
        want_minimize: bool,
        was_iconic: bool,
    ) -> bool {
        if exe.is_empty() && title.is_empty() {
            return false;
        }
        let taskbars = collect_taskbar_hwnds();
        if taskbars.is_empty() {
            return false;
        }
        let _full_hide_guard = crate::win_taskbar::suspend_full_hide_guard();
        unsafe {
            let prev_dpi = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut orig = POINT::default();
            let saved = GetCursorPos(&mut orig).is_ok().then_some(orig);
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let mut done = false;

            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                // Stage 1: Zero-flicker UIA Invoke across primary & secondary taskbars without
                // exposing a full-hidden taskbar.
                let mut best_overall: Option<(
                    i32,
                    HWND,
                    Option<IUIAutomationInvokePattern>,
                    Option<(i32, i32)>,
                )> = None;
                for &tb in &taskbars {
                    if let Some((score, inv, pt)) =
                        find_best_taskbar_button_uia(&automation, tb, exe, title)
                    {
                        if best_overall
                            .as_ref()
                            .map(|(bs, _, _, _)| score > *bs)
                            .unwrap_or(true)
                        {
                            best_overall = Some((score, tb, inv, pt));
                        }
                    }
                }

                let mut matched_tb_visible_pt: Option<(HWND, (i32, i32))> = None;
                if let Some((_, tb, inv_opt, pt_opt)) = best_overall {
                    if let Some(pt) = pt_opt {
                        if is_taskbar_truly_visible(tb) {
                            matched_tb_visible_pt = Some((tb, pt));
                        }
                    }
                    if let Some(inv) = inv_opt {
                        if inv.Invoke().is_ok() {
                            done = wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 240);
                            if !done && !want_minimize {
                                // Combined 2+ window button may have opened thumbnail preview.
                                if try_invoke_taskbar_thumbnail_item(&automation, title) {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 200);
                                }
                            }
                        }
                    }
                }

                // Stage 2: If Stage 1 did not succeed and primary Shell_TrayWnd was hidden
                // (full-hide), briefly reveal without activating, invoke/click, then re-hide.
                let primary_tb = taskbars[0];
                let primary_was_hidden = !IsWindowVisible(primary_tb).as_bool();
                if !done && primary_was_hidden {
                    let _ = ShowWindow(primary_tb, SW_SHOWNA);
                    std::thread::sleep(std::time::Duration::from_millis(55));
                    if let Some((_, inv_opt, pt_opt)) =
                        find_best_taskbar_button_uia(&automation, primary_tb, exe, title)
                    {
                        if let Some(inv) = inv_opt {
                            if inv.Invoke().is_ok() {
                                done =
                                    wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 200);
                                if !done
                                    && !want_minimize
                                    && try_invoke_taskbar_thumbnail_item(&automation, title)
                                {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                                }
                            }
                        }
                        if !done {
                            if let Some((cx, cy)) = pt_opt {
                                click_screen_point_and_restore_cursor(cx, cy, false, saved);
                                done =
                                    wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 200);
                                if !done
                                    && !want_minimize
                                    && try_invoke_taskbar_thumbnail_item(&automation, title)
                                {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                                }
                            }
                        }
                    }
                    if !done {
                        let _ = PostMessageW(primary_tb, WM_CANCELMODE, WPARAM(0), LPARAM(0));
                    }
                    let _ = ShowWindow(primary_tb, SW_HIDE);
                }

                // Stage 3: If taskbar was already visible and Invoke alone didn't commit, try one
                // real click on the matched taskbar button center.
                if !done {
                    if let Some((tb, (cx, cy))) = matched_tb_visible_pt {
                        if is_taskbar_truly_visible(tb) {
                            click_screen_point_and_restore_cursor(cx, cy, false, saved);
                            done = wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 220);
                            if !done
                                && !want_minimize
                                && try_invoke_taskbar_thumbnail_item(&automation, title)
                            {
                                done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                            }
                        }
                    }
                }
            }

            if !done
                && !want_minimize
                && was_iconic
                && IsWindow(hwnd).as_bool()
                && !IsIconic(hwnd).as_bool()
                && IsWindowVisible(hwnd).as_bool()
            {
                focus_hwnd(hwnd);
                done = true;
            }

            if com_ok {
                CoUninitialize();
            }
            if let Some(pt) = saved {
                let _ = SetCursorPos(pt.x, pt.y);
            }
            if !prev_dpi.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev_dpi);
            }
            done
        }
    }

    /// Sends a standard `Ctrl + Alt + <key>` global reveal hotkey when the app is verified running
    /// in the background with no visible main window (WeChat: `W`, QQ / TIM: `Z`).
    fn try_wake_ctrl_alt_hotkey(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        vk_code: u16,
    ) -> Option<HWND> {
        unsafe {
            let shift_down = (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0;
            let win_down = ((GetAsyncKeyState(VK_LWIN.0 as i32) as u16 & 0x8000) != 0)
                || ((GetAsyncKeyState(VK_RWIN.0 as i32) as u16 & 0x8000) != 0);
            if shift_down || win_down {
                return None;
            }
            let key = VIRTUAL_KEY(vk_code);
            let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };
            let inputs = [
                make_key(VK_CONTROL, false),
                make_key(VK_MENU, false),
                make_key(key, false),
                make_key(key, true),
                make_key(VK_MENU, true),
                make_key(VK_CONTROL, true),
            ];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
        wait_for_visible_app_window(own_pid, own_exe, target_exe, 320)
    }

    pub(crate) fn try_wake_wechat_hotkey(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
    ) -> Option<HWND> {
        try_wake_ctrl_alt_hotkey(own_pid, own_exe, target_exe, 0x57) // 'W'
    }

    pub(crate) fn try_wake_qq_hotkey(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
    ) -> Option<HWND> {
        try_wake_ctrl_alt_hotkey(own_pid, own_exe, target_exe, 0x5A) // 'Z'
    }

    /// Attempts to invoke a matching tray icon directly via UI Automation `InvokePattern`
    /// even while `Shell_TrayWnd` or `TopLevelWindowForOverflowXamlIsland` is hidden, waking
    /// apps (including elevated tray apps) with zero cursor jump and zero visible native overflow popup.
    fn try_invoke_hidden_uia_tray_button(
        automation: &IUIAutomation,
        container_hwnd: HWND,
        candidates: &[String],
        inside_main_taskbar: bool,
    ) -> bool {
        unsafe {
            let Ok(root) = automation.ElementFromHandle(container_hwnd) else {
                return false;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return false;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return false;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            let mut best: Option<(i32, IUIAutomationInvokePattern)> = None;
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let auto_id = el
                    .CurrentAutomationId()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                if is_overflow_chevron_button(&auto_id, &name) {
                    continue;
                }
                let aid_low = auto_id.trim().to_ascii_lowercase();
                if inside_main_taskbar
                    && (aid_low.starts_with("appid:")
                        || matches!(
                            aid_low.as_str(),
                            "startbutton"
                                | "searchbutton"
                                | "taskviewbutton"
                                | "widgetsbutton"
                                | "showdesktop"
                                | "systemtrayicon"
                        ))
                {
                    continue;
                }
                let Some(mut score) = tray_button_matches_candidates(&name, candidates) else {
                    continue;
                };
                if aid_low == "notifyitemicon" {
                    score += 50;
                }
                if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                    if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                        if best.as_ref().map(|(bs, _)| score > *bs).unwrap_or(true) {
                            best = Some((score, inv));
                        }
                    }
                }
            }
            if let Some((_, inv)) = best {
                return inv.Invoke().is_ok();
            }
            false
        }
    }

    /// Strictly silent, zero-cursor-jump, zero-overflow-popup tray icon wake via UI Automation
    /// `InvokePattern` only. Never teleports the cursor to Windows' taskbar, never clicks the
    /// `v` chevron, and never opens Windows 11's native 5x3 overflow flyout.
    pub(crate) fn try_wake_tray_silent_uia_only(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        candidates: &[String],
    ) -> Option<HWND> {
        if candidates.is_empty() {
            return None;
        }
        let tray_hwnd = find_window_by_class("Shell_TrayWnd");
        unsafe {
            let prev_dpi = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let mut woke: Option<HWND> = None;

            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                for (hwnd_opt, in_main) in [
                    (tray_hwnd, true),
                    (find_window_by_class("TopLevelWindowForOverflowXamlIsland"), false),
                    (find_window_by_class("NotifyIconOverflowWindow"), false),
                ] {
                    if let Some(h) = hwnd_opt {
                        if try_invoke_hidden_uia_tray_button(&automation, h, candidates, in_main) {
                            if let Some(w) =
                                wait_for_visible_app_window(own_pid, own_exe, target_exe, 360)
                            {
                                focus_hwnd(w);
                                woke = Some(w);
                                break;
                            }
                        }
                    }
                }
            }

            if com_ok {
                CoUninitialize();
            }
            if !prev_dpi.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev_dpi);
            }
            woke
        }
    }

    /// Triggers the native Windows Start button right-click menu (`Win + X`) via standard `SendInput`.
    pub fn open_winx_menu() -> bool {
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_LWIN, false),
            make_key(VIRTUAL_KEY(0x58), false), // 'X'
            make_key(VIRTUAL_KEY(0x58), true),
            make_key(VK_LWIN, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    /// Triggers Windows Task View / Virtual Desktop overview (`Win + Tab`).
    pub fn open_task_view() -> bool {
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_LWIN, false),
            make_key(VK_TAB, false),
            make_key(VK_TAB, true),
            make_key(VK_LWIN, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    /// Switches to the previous (`direction < 0`) or next (`direction > 0`) Windows Virtual Desktop
    /// via standard `Ctrl + Win + Left/Right`.
    pub fn switch_virtual_desktop(direction: i32) -> bool {
        let arrow = if direction < 0 { VK_LEFT } else { VK_RIGHT };
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_CONTROL, false),
            make_key(VK_LWIN, false),
            make_key(arrow, false),
            make_key(arrow, true),
            make_key(VK_LWIN, true),
            make_key(VK_CONTROL, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    pub fn resolve_lnk_app_id(lnk_path: &str) -> Option<String> {
        const PKEY_APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3),
            pid: 5,
        };

        let cache = LNK_APPID_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = lnk_path.trim().to_ascii_lowercase();
        if let Ok(guard) = cache.lock() {
            if let Some((at, val)) = guard.get(&key) {
                if at.elapsed() < std::time::Duration::from_secs(300) {
                    return val.clone();
                }
            }
        }
        let resolved = unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<String> {
                let wide = HSTRING::from(lnk_path);
                let item: IShellItem2 =
                    SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).ok()?;
                let pw = item.GetString(&PKEY_APP_USER_MODEL_ID).ok()?;
                let s = pw.to_string().ok();
                CoTaskMemFree(Some(pw.0 as *const _));
                s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        };
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 512 {
                guard.clear();
            }
            guard.insert(key, (std::time::Instant::now(), resolved.clone()));
        }
        resolved
    }

    pub fn resolve_lnk_details(lnk_path: &str) -> Option<(String, String, String)> {
        let cache = LNK_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = lnk_path.trim().to_ascii_lowercase();
        if let Ok(guard) = cache.lock() {
            if let Some((at, val)) = guard.get(&key) {
                if at.elapsed() < std::time::Duration::from_secs(300) {
                    return val.clone();
                }
            }
        }
        let resolved = unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<(String, String, String)> {
                let link: IShellLinkW =
                    CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
                let persist: IPersistFile = link.cast().ok()?;
                let wide = HSTRING::from(lnk_path);
                persist.Load(PCWSTR(wide.as_ptr()), STGM_READ).ok()?;
                let mut target_buf = [0u16; 1024];
                let mut fd = std::mem::zeroed();
                // Flag 0 resolves full expanded long path (not raw short/unexpanded env paths).
                let mut raw_target = if link.GetPath(&mut target_buf, &mut fd, 0).is_ok() {
                    let t_len = target_buf
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(target_buf.len());
                    String::from_utf16_lossy(&target_buf[..t_len])
                        .trim()
                        .to_string()
                } else {
                    String::new()
                };
                // Fallback for MSI advertised shortcuts / modern shell links where GetPath returns empty.
                if raw_target.is_empty() {
                    const PKEY_LINK_TARGET_PARSING_PATH: PROPERTYKEY = PROPERTYKEY {
                        fmtid: GUID::from_u128(0xB9B4B3FC_2B51_4A42_B5D8_324146AFCF25),
                        pid: 2,
                    };
                    let item: windows::core::Result<IShellItem2> =
                        SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None);
                    if let Ok(item) = item {
                        if let Ok(pw) = item.GetString(&PKEY_LINK_TARGET_PARSING_PATH) {
                            let s = pw.to_string().unwrap_or_default();
                            CoTaskMemFree(Some(pw.0 as *const _));
                            raw_target = s.trim().to_string();
                        }
                    }
                }
                let expanded_target = expand_env_vars(&raw_target);
                let target = std::fs::canonicalize(&expanded_target)
                    .map(|p| {
                        let s = p.to_string_lossy().to_string();
                        s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string()
                    })
                    .unwrap_or(expanded_target);

                let mut args_buf = [0u16; 1024];
                let _ = link.GetArguments(&mut args_buf);
                let a_len = args_buf
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(args_buf.len());
                let args = String::from_utf16_lossy(&args_buf[..a_len])
                    .trim()
                    .to_string();

                let mut wd_buf = [0u16; 1024];
                let _ = link.GetWorkingDirectory(&mut wd_buf);
                let w_len = wd_buf
                    .iter()
                    .position(|&c| c == 0)
                    .unwrap_or(wd_buf.len());
                let wd = String::from_utf16_lossy(&wd_buf[..w_len])
                    .trim()
                    .to_string();
                Some((target, args, wd))
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        };
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 512 {
                guard.clear();
            }
            guard.insert(key, (std::time::Instant::now(), resolved.clone()));
        }
        resolved
    }
}

#[cfg(windows)]
pub use platform::{
    open_task_view, open_winx_menu, resolve_lnk_app_id, resolve_lnk_details,
    switch_virtual_desktop,
};

#[cfg(windows)]
pub(crate) use platform::{
    is_hwnd_activated, try_taskbar_uia_toggle_window, try_wake_qq_hotkey,
    try_wake_tray_silent_uia_only, try_wake_wechat_hotkey,
};
