//! Win32 window manipulation actions (minimize, close, snap, topmost pin, opacity,
//! side-by-side tiling, and minimize-others) split from `win_windows.rs`.

#[cfg(windows)]
mod platform {
    use crate::win_snap::{compute_snap_rect, compute_tile_rects};
    use crate::win_taskbar_uia::try_taskbar_uia_toggle_window;
    use crate::win_thumbnail::capture_window_thumbnail;
    use crate::win_windows::platform::{
        focus_hwnd, is_current_process_elevated, is_process_elevated, list_windows, parse_hwnd,
        query_hwnd_title, query_process_path,
    };
    use crate::win_windows::{opacity_percent_to_alpha, WindowActionResult};
    use windows::Win32::Foundation::{COLORREF, E_ACCESSDENIED, HWND, LPARAM, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::IsWindowEnabled;
    use windows::Win32::UI::WindowsAndMessaging::{
        GetForegroundWindow, GetLastActivePopup, GetWindowLongW, GetWindowPlacement,
        GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, PostMessageW,
        SetLayeredWindowAttributes, SetWindowLongW, SetWindowPos, ShowWindowAsync, GWL_EXSTYLE,
        HWND_NOTOPMOST, HWND_TOPMOST, LWA_ALPHA, SC_CLOSE, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, SWP_SHOWWINDOW, SW_MINIMIZE,
        SW_RESTORE, WINDOWPLACEMENT, WM_CLOSE, WM_SYSCOMMAND, WS_EX_LAYERED, WS_EX_TOPMOST,
    };

    pub fn minimize_window(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let mut pid = 0u32;
        let (elevated, was_foreground) = unsafe {
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            let fg = GetForegroundWindow();
            let mut fg_pid = 0u32;
            if !fg.0.is_null() {
                GetWindowThreadProcessId(fg, Some(&mut fg_pid));
            }
            (is_process_elevated(pid), fg == hwnd || (pid != 0 && fg_pid == pid))
        };
        let _ = capture_window_thumbnail(raw, 240, 150);
        unsafe {
            let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
        }
        if elevated && !is_current_process_elevated() {
            std::thread::sleep(std::time::Duration::from_millis(45));
            if unsafe { IsWindow(hwnd).as_bool() && !IsIconic(hwnd).as_bool() } {
                if was_foreground {
                    let exe = query_process_path(pid);
                    let title = unsafe { query_hwnd_title(hwnd) };
                    if try_taskbar_uia_toggle_window(hwnd, pid, &exe, &title, true, false) {
                        return WindowActionResult {
                            ok: true,
                            action: Some("minimized".into()),
                            closed: None,
                            total: None,
                            message: None,
                        };
                    }
                }
                return WindowActionResult {
                    ok: false,
                    action: Some("uipi_blocked".into()),
                    closed: None,
                    total: None,
                    message: Some(
                        "该窗口以管理员权限运行，受 Windows UIPI 保护无法最小化；可在设置 → 位置与行为开启管理员权限模式"
                            .into(),
                    ),
                };
            }
        }
        WindowActionResult {
            ok: true,
            action: Some("minimized".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn close_window(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let sys_res = unsafe {
            PostMessageW(hwnd, WM_SYSCOMMAND, WPARAM(SC_CLOSE as usize), LPARAM(0))
        };
        if let Err(err) = sys_res {
            if err.code() == E_ACCESSDENIED {
                return WindowActionResult {
                    ok: false,
                    action: Some("access_denied".into()),
                    closed: None,
                    total: None,
                    message: Some(
                        "该程序以管理员权限运行，受 Windows 安全限制无法直接关闭；可在设置 → 位置与行为开启管理员权限模式，或在系统任务栏关闭"
                            .into(),
                    ),
                };
            }
            if let Err(close_err) = unsafe { PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0)) } {
                let msg = if close_err.code() == E_ACCESSDENIED {
                    "该程序以管理员权限运行，受 Windows 安全限制无法直接关闭；可在设置 → 位置与行为开启管理员权限模式，或在系统任务栏关闭"
                } else {
                    "发送关闭请求失败，请重试"
                };
                return WindowActionResult {
                    ok: false,
                    action: None,
                    closed: None,
                    total: None,
                    message: Some(msg.into()),
                };
            }
        }

        for _ in 0..4 {
            std::thread::sleep(std::time::Duration::from_millis(30));
            let alive = unsafe { IsWindow(hwnd).as_bool() };
            if !alive || !unsafe { IsWindowVisible(hwnd).as_bool() } {
                return WindowActionResult {
                    ok: true,
                    action: Some("closed".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
            let popup = unsafe { GetLastActivePopup(hwnd) };
            let enabled = unsafe { IsWindowEnabled(hwnd).as_bool() };
            if (!popup.0.is_null() && popup != hwnd) || !enabled {
                unsafe {
                    focus_hwnd(if !popup.0.is_null() && popup != hwnd {
                        popup
                    } else {
                        hwnd
                    });
                }
                return WindowActionResult {
                    ok: true,
                    action: Some("closed".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
        }

        let _ = unsafe { PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0)) };
        WindowActionResult {
            ok: true,
            action: Some("closed".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn snap_window(raw: &str, mode: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
        if !unsafe { GetMonitorInfoW(hmon, &mut mi).as_bool() } {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("无法读取当前屏幕工作区".into()),
            };
        }
        let rc = mi.rcWork;
        let Some((x, y, w, h)) = compute_snap_rect(rc.left, rc.top, rc.right, rc.bottom, mode) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("不支持的分屏模式".into()),
            };
        };
        let mut wp = WINDOWPLACEMENT {
            length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
            ..Default::default()
        };
        let is_max = unsafe { GetWindowPlacement(hwnd, &mut wp).is_ok() } && wp.showCmd == 3;
        if unsafe { IsIconic(hwnd).as_bool() } || is_max {
            unsafe {
                let _ = ShowWindowAsync(hwnd, SW_RESTORE);
            }
            std::thread::sleep(std::time::Duration::from_millis(28));
        }
        let res = unsafe {
            SetWindowPos(
                hwnd,
                HWND::default(),
                x,
                y,
                w,
                h,
                SWP_NOZORDER | SWP_SHOWWINDOW | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS,
            )
        };
        if res.is_err() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("该窗口以管理员权限运行或不支持调整位置".into()),
            };
        }
        unsafe {
            focus_hwnd(hwnd);
        }
        WindowActionResult {
            ok: true,
            action: Some(mode.to_string()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn toggle_window_topmost(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let ex = unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 };
        let currently_topmost = (ex & WS_EX_TOPMOST.0) != 0;
        let insert_after = if currently_topmost {
            HWND_NOTOPMOST
        } else {
            HWND_TOPMOST
        };
        let res = unsafe {
            SetWindowPos(
                hwnd,
                insert_after,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            )
        };
        if res.is_err() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("该窗口以管理员权限运行，无法切换置顶".into()),
            };
        }
        WindowActionResult {
            ok: true,
            action: Some(if currently_topmost { "unpinned" } else { "pinned" }.into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn set_window_opacity(raw: &str, raw_percent: u8) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let percent = raw_percent.clamp(30, 100);
        let alpha = opacity_percent_to_alpha(percent);
        unsafe {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if (ex & WS_EX_LAYERED.0) == 0 {
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, (ex | WS_EX_LAYERED.0) as i32);
            }
            if SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA).is_err() {
                return WindowActionResult {
                    ok: false,
                    action: None,
                    closed: None,
                    total: None,
                    message: Some("该窗口以管理员权限运行或不支持调节透明度".into()),
                };
            }
            if percent >= 100 {
                let latest_ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, (latest_ex & !WS_EX_LAYERED.0) as i32);
            }
        }
        WindowActionResult {
            ok: true,
            action: Some(format!("opacity:{percent}")),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn tile_windows(raw_hwnds: &[String]) -> WindowActionResult {
        let valid: Vec<HWND> = raw_hwnds
            .iter()
            .filter_map(|raw| parse_hwnd(raw))
            .take(4)
            .collect();
        if valid.len() < 2 {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: Some(valid.len()),
                message: Some("需要至少 2 个有效窗口才能并排平铺".into()),
            };
        }
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let hmon = unsafe { MonitorFromWindow(valid[0], MONITOR_DEFAULTTONEAREST) };
        if !unsafe { GetMonitorInfoW(hmon, &mut mi).as_bool() } {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("无法读取当前屏幕工作区".into()),
            };
        }
        let rc = mi.rcWork;
        let rects = compute_tile_rects(rc.left, rc.top, rc.right, rc.bottom, valid.len());
        let mut tiled = 0usize;
        for (hwnd, (x, y, w, h)) in valid.iter().copied().zip(rects.into_iter()) {
            let mut wp = WINDOWPLACEMENT {
                length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
                ..Default::default()
            };
            let is_max = unsafe { GetWindowPlacement(hwnd, &mut wp).is_ok() } && wp.showCmd == 3;
            if unsafe { IsIconic(hwnd).as_bool() } || is_max {
                unsafe {
                    let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            if unsafe {
                SetWindowPos(
                    hwnd,
                    HWND::default(),
                    x,
                    y,
                    w,
                    h,
                    SWP_NOZORDER | SWP_SHOWWINDOW | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS,
                )
            }
            .is_ok()
            {
                tiled += 1;
            }
        }
        if let Some(&first) = valid.first() {
            unsafe {
                focus_hwnd(first);
            }
        }
        WindowActionResult {
            ok: tiled > 0,
            action: Some("tiled".into()),
            closed: Some(tiled),
            total: Some(valid.len()),
            message: if tiled > 0 {
                None
            } else {
                Some("窗口受权限保护，无法调整平铺位置".into())
            },
        }
    }

    pub fn minimize_other_windows(
        own_pid: u32,
        own_exe: &str,
        keep_exe_key: &str,
        keep_hwnd: Option<&str>,
    ) -> WindowActionResult {
        let keep_key = keep_exe_key.trim().to_ascii_lowercase();
        let keep_hw = keep_hwnd.unwrap_or("").trim();
        let listed = list_windows(own_pid, own_exe);
        let mut count = 0usize;
        for w in listed.windows {
            if w.minimized {
                continue;
            }
            if !keep_hw.is_empty() && w.hwnd == keep_hw {
                continue;
            }
            if !keep_key.is_empty() && w.exe_key.eq_ignore_ascii_case(&keep_key) {
                continue;
            }
            if let Some(hwnd) = parse_hwnd(&w.hwnd) {
                let _ = capture_window_thumbnail(&w.hwnd, 240, 150);
                unsafe {
                    let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
                }
                count += 1;
            }
        }
        WindowActionResult {
            ok: true,
            action: Some("minimized-others".into()),
            closed: Some(count),
            total: None,
            message: None,
        }
    }
}

#[cfg(windows)]
pub use platform::{
    close_window, minimize_other_windows, minimize_window, set_window_opacity, snap_window,
    tile_windows, toggle_window_topmost,
};
