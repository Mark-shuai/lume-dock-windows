//! Workspace window layout orchestration, process kill guard, window snapshot capture/restore,
//! foreground snap hotkey forwarding, and cross-monitor window movement.

use crate::win_windows::WindowActionResult;
#[cfg(windows)]
use crate::win_snap::{
    adjust_rect_for_dwm_frame, compute_cross_monitor_rect,
    compute_workspace_layout_rects_with_ratio,
};
#[cfg(windows)]
use crate::win_windows::{list_windows, minimize_window, snap_window, WindowRecord};
use serde::{Deserialize, Serialize};
#[cfg(windows)]
use std::collections::{HashMap, HashSet};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessItem {
    pub pid: u32,
    pub name: String,
    pub title: String,
    pub exe: String,
}

/// Strictly blocks terminating critical Windows kernel/session/shell processes or Lume Dock itself.
pub fn is_protected_system_process(exe_or_name: &str) -> bool {
    let base = exe_or_name
        .trim()
        .rsplit(|c| c == '\\' || c == '/')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        base.as_str(),
        "" | "system"
            | "registry"
            | "idle"
            | "smss.exe"
            | "csrss.exe"
            | "wininit.exe"
            | "services.exe"
            | "lsass.exe"
            | "lsaiso.exe"
            | "winlogon.exe"
            | "dwm.exe"
            | "svchost.exe"
            | "fontdrvhost.exe"
            | "explorer.exe"
            | "sihost.exe"
            | "taskhostw.exe"
            | "ctfmon.exe"
            | "runtimebroker.exe"
            | "audiodg.exe"
            | "conhost.exe"
            | "lume-dock.exe"
            | "lume dock.exe"
            | "electron.exe"
    )
}

#[cfg(windows)]
pub fn list_killable_processes(own_pid: u32, own_exe: &str) -> Vec<ProcessItem> {
    let snap = list_windows(own_pid, own_exe);
    let mut by_pid: HashMap<u32, ProcessItem> = HashMap::new();
    for w in snap.windows {
        if w.pid <= 4 || w.pid == own_pid || is_protected_system_process(&w.exe) {
            continue;
        }
        by_pid.entry(w.pid).or_insert(ProcessItem {
            pid: w.pid,
            name: w.app_name,
            title: w.title,
            exe: w.exe,
        });
    }
    let mut list: Vec<ProcessItem> = by_pid.into_values().collect();
    list.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    list.truncate(40);
    list
}

#[cfg(not(windows))]
pub fn list_killable_processes(_own_pid: u32, _own_exe: &str) -> Vec<ProcessItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn kill_process_by_pid(pid: u32, own_pid: u32) -> WindowActionResult {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
    };

    if pid <= 4 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("blocked".into()),
            closed: None,
            total: None,
            message: Some("受保护的系统或本程序进程不可强制结束".into()),
        };
    }
    unsafe {
        if let Ok(qh) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 1024];
            let mut len = buf.len() as u32;
            let exe = if QueryFullProcessImageNameW(
                qh,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok()
            {
                String::from_utf16_lossy(&buf[..len as usize])
            } else {
                String::new()
            };
            let _ = CloseHandle(qh);
            if is_protected_system_process(&exe) {
                return WindowActionResult {
                    ok: false,
                    action: Some("blocked".into()),
                    closed: None,
                    total: None,
                    message: Some("为防止系统异常，已阻止结束核心系统进程".into()),
                };
            }
        }
        match OpenProcess(PROCESS_TERMINATE, false, pid) {
            Ok(h) => {
                let ok = TerminateProcess(h, 1).is_ok();
                let _ = CloseHandle(h);
                if ok {
                    WindowActionResult {
                        ok: true,
                        action: Some("killed".into()),
                        closed: Some(1),
                        total: Some(1),
                        message: Some(format!("已结束进程 PID {pid}")),
                    }
                } else {
                    WindowActionResult {
                        ok: false,
                        action: Some("uipi_blocked".into()),
                        closed: None,
                        total: None,
                        message: Some("无法结束该进程（可能为管理员提权进程）".into()),
                    }
                }
            }
            Err(_) => WindowActionResult {
                ok: false,
                action: Some("uipi_blocked".into()),
                closed: None,
                total: None,
                message: Some("权限不足或进程已退出，无法结束".into()),
            },
        }
    }
}

#[cfg(not(windows))]
pub fn kill_process_by_pid(pid: u32, own_pid: u32) -> WindowActionResult {
    if pid <= 4 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("blocked".into()),
            closed: None,
            total: None,
            message: Some("受保护进程不可强制结束".into()),
        };
    }
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("进程管理仅支持 Windows".into()),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowSnapshotItem {
    pub exe_key: String,
    pub app_name: String,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub maximized: bool,
}

#[cfg(windows)]
fn parse_hwnd_str(raw: &str) -> Option<usize> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 24 || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    trimmed.parse::<usize>().ok().filter(|&v| v != 0)
}

#[cfg(windows)]
pub fn apply_workspace_layout(layout_id: &str, own_pid: u32, own_exe: &str) -> WindowActionResult {
    let default_ratio = if layout_id.trim() == "stack-2" { 50 } else { 65 };
    apply_workspace_layout_with_ratio(layout_id, default_ratio, own_pid, own_exe)
}

#[cfg(windows)]
pub fn apply_workspace_layout_with_ratio(
    layout_id: &str,
    primary_ratio_pct: u8,
    own_pid: u32,
    own_exe: &str,
) -> WindowActionResult {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTOPRIMARY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_MINIMIZE, SW_RESTORE,
    };

    let snap = list_windows(own_pid, own_exe);
    let visible: Vec<WindowRecord> = snap
        .windows
        .into_iter()
        .filter(|w| !w.minimized)
        .collect();
    if visible.is_empty() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("当前桌面没有可排版的可见窗口".into()),
        };
    }
    let Some(first_hwnd_val) = parse_hwnd_str(&visible[0].hwnd) else {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("无法读取前台窗口句柄".into()),
        };
    };
    let work: RECT = unsafe {
        let hmon = MonitorFromWindow(
            HWND(first_hwnd_val as *mut core::ffi::c_void),
            MONITOR_DEFAULTTOPRIMARY,
        );
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut mi).as_bool() {
            mi.rcWork
        } else {
            RECT {
                left: 0,
                top: 0,
                right: 1920,
                bottom: 1040,
            }
        }
    };
    let rects = compute_workspace_layout_rects_with_ratio(
        layout_id,
        primary_ratio_pct,
        work.left,
        work.top,
        work.right,
        work.bottom,
        visible.len(),
    );
    if rects.is_empty() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("不支持的布局模板".into()),
        };
    }
    let mut moved = 0usize;
    unsafe {
        for (idx, win) in visible.iter().enumerate() {
            let Some(hv) = parse_hwnd_str(&win.hwnd) else {
                continue;
            };
            let hwnd = HWND(hv as *mut core::ffi::c_void);
            if idx < rects.len() {
                let (x, y, rw, rh) = rects[idx];
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let (ax, ay, aw, ah) = adjust_rect_for_dwm_frame(hv, x, y, rw, rh);
                if SetWindowPos(
                    hwnd,
                    HWND::default(),
                    ax,
                    ay,
                    aw,
                    ah,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                )
                .is_ok()
                {
                    moved += 1;
                }
            } else if layout_id == "focus-center" {
                let _ = ShowWindow(hwnd, SW_MINIMIZE);
            }
        }
    }
    WindowActionResult {
        ok: moved > 0,
        action: Some(layout_id.to_string()),
        closed: Some(moved),
        total: Some(rects.len()),
        message: Some(format!("已按「{layout_id}」自动排布 {moved} 个窗口")),
    }
}

#[cfg(not(windows))]
pub fn apply_workspace_layout(layout_id: &str, _own_pid: u32, _own_exe: &str) -> WindowActionResult {
    apply_workspace_layout_with_ratio(layout_id, 65, _own_pid, _own_exe)
}

#[cfg(not(windows))]
pub fn apply_workspace_layout_with_ratio(
    layout_id: &str,
    _primary_ratio_pct: u8,
    _own_pid: u32,
    _own_exe: &str,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some(layout_id.to_string()),
        closed: None,
        total: None,
        message: Some("桌面窗口一键排版仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn capture_window_snapshot(own_pid: u32, own_exe: &str) -> Vec<WindowSnapshotItem> {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, IsZoomed};

    let snap = list_windows(own_pid, own_exe);
    let mut out = Vec::new();
    for w in snap.windows.into_iter().filter(|w| !w.minimized).take(24) {
        let Some(hv) = parse_hwnd_str(&w.hwnd) else {
            continue;
        };
        let hwnd = HWND(hv as *mut core::ffi::c_void);
        let mut rc = RECT::default();
        if unsafe { GetWindowRect(hwnd, &mut rc).is_ok() } {
            let width = (rc.right - rc.left).max(160);
            let height = (rc.bottom - rc.top).max(120);
            let maximized = unsafe { IsZoomed(hwnd).as_bool() };
            out.push(WindowSnapshotItem {
                exe_key: w.exe_key,
                app_name: w.app_name,
                title: w.title,
                x: rc.left,
                y: rc.top,
                width,
                height,
                maximized,
            });
        }
    }
    out
}

#[cfg(not(windows))]
pub fn capture_window_snapshot(_own_pid: u32, _own_exe: &str) -> Vec<WindowSnapshotItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn restore_window_snapshot(
    entries: &[WindowSnapshotItem],
    own_pid: u32,
    own_exe: &str,
) -> WindowActionResult {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_MAXIMIZE, SW_RESTORE,
    };

    let snap = list_windows(own_pid, own_exe);
    let mut used_hwnds: HashSet<String> = HashSet::new();
    let mut restored = 0usize;
    for saved in entries.iter().take(24) {
        let candidate = snap
            .windows
            .iter()
            .find(|w| !used_hwnds.contains(&w.hwnd) && w.exe_key == saved.exe_key && w.title == saved.title)
            .or_else(|| {
                snap.windows
                    .iter()
                    .find(|w| !used_hwnds.contains(&w.hwnd) && w.exe_key == saved.exe_key)
            });
        let Some(win) = candidate else {
            continue;
        };
        used_hwnds.insert(win.hwnd.clone());
        let Some(hv) = parse_hwnd_str(&win.hwnd) else {
            continue;
        };
        let hwnd = HWND(hv as *mut core::ffi::c_void);
        unsafe {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            if SetWindowPos(
                hwnd,
                HWND::default(),
                saved.x,
                saved.y,
                saved.width.max(160),
                saved.height.max(120),
                SWP_NOZORDER | SWP_NOACTIVATE,
            )
            .is_ok()
            {
                if saved.maximized {
                    let _ = ShowWindow(hwnd, SW_MAXIMIZE);
                }
                restored += 1;
            }
        }
    }
    WindowActionResult {
        ok: restored > 0,
        action: Some("restore-snapshot".into()),
        closed: Some(restored),
        total: Some(entries.len()),
        message: Some(if restored > 0 {
            format!("已恢复 {restored} 个窗口到快照位置")
        } else {
            "当前运行中的窗口与该快照无匹配项".into()
        }),
    }
}

#[cfg(not(windows))]
pub fn restore_window_snapshot(
    entries: &[WindowSnapshotItem],
    _own_pid: u32,
    _own_exe: &str,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("restore-snapshot".into()),
        closed: Some(0),
        total: Some(entries.len()),
        message: Some("窗口快照恢复仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn snap_foreground_window(mode: &str, own_pid: u32) -> WindowActionResult {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: None,
        };
    }
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(fg, Some(&mut pid));
    }
    if pid == 0 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: None,
        };
    }
    let hwnd_str = (fg.0 as usize).to_string();
    match mode {
        "minimize" => minimize_window(&hwnd_str),
        _ => snap_window(&hwnd_str, mode),
    }
}

#[cfg(not(windows))]
pub fn snap_foreground_window(_mode: &str, _own_pid: u32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: None,
    }
}

#[cfg(windows)]
pub fn move_window_to_adjacent_monitor(hwnd_str: &str, direction: i32) -> WindowActionResult {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO,
        MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowRect, IsZoomed, SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER,
        SW_MAXIMIZE, SW_RESTORE,
    };

    let Some(hv) = parse_hwnd_str(hwnd_str) else {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("无效的窗口句柄".into()),
        };
    };
    let hwnd = HWND(hv as *mut core::ffi::c_void);
    unsafe extern "system" fn mon_cb(
        hmon: HMONITOR,
        _: HDC,
        _: *mut RECT,
        lparam: LPARAM,
    ) -> BOOL {
        let list = &mut *(lparam.0 as *mut Vec<RECT>);
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut mi).as_bool() {
            list.push(mi.rcWork);
        }
        BOOL(1)
    }
    let mut works: Vec<RECT> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(
            HDC::default(),
            None,
            Some(mon_cb),
            LPARAM(&mut works as *mut Vec<RECT> as isize),
        );
    }
    if works.len() < 2 {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: Some(works.len()),
            message: Some("当前仅检测到 1 台显示器，无需跨屏移动".into()),
        };
    }
    works.sort_by_key(|r| (r.left, r.top));
    let cur_hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    let mut cur_mi = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let cur_work = if unsafe { GetMonitorInfoW(cur_hmon, &mut cur_mi).as_bool() } {
        cur_mi.rcWork
    } else {
        works[0]
    };
    let cur_idx = works
        .iter()
        .position(|r| r.left == cur_work.left && r.top == cur_work.top)
        .unwrap_or(0);
    let step: isize = if direction < 0 { -1 } else { 1 };
    let dst_idx = ((cur_idx as isize + step).rem_euclid(works.len() as isize)) as usize;
    let dst_work = works[dst_idx];
    let mut wrc = RECT::default();
    let was_max = unsafe { IsZoomed(hwnd).as_bool() };
    if unsafe { GetWindowRect(hwnd, &mut wrc).is_err() } {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: Some(works.len()),
            message: Some("无法读取目标窗口位置".into()),
        };
    }
    let (nx, ny, nw, nh) = compute_cross_monitor_rect(
        (wrc.left, wrc.top, wrc.right - wrc.left, wrc.bottom - wrc.top),
        (
            cur_work.left,
            cur_work.top,
            cur_work.right - cur_work.left,
            cur_work.bottom - cur_work.top,
        ),
        (
            dst_work.left,
            dst_work.top,
            dst_work.right - dst_work.left,
            dst_work.bottom - dst_work.top,
        ),
    );
    let ok = unsafe {
        if was_max {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let moved = SetWindowPos(
            hwnd,
            HWND::default(),
            nx,
            ny,
            nw,
            nh,
            SWP_NOZORDER | SWP_NOACTIVATE,
        )
        .is_ok();
        if moved && was_max {
            let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        }
        moved
    };
    WindowActionResult {
        ok,
        action: Some("move-monitor".into()),
        closed: Some(if ok { 1 } else { 0 }),
        total: Some(works.len()),
        message: Some(if ok {
            format!("已将窗口跨屏移动至显示器 {}", dst_idx + 1)
        } else {
            "跨屏移动失败（该窗口可能以管理员权限运行）".into()
        }),
    }
}

#[cfg(not(windows))]
pub fn move_window_to_adjacent_monitor(_hwnd_str: &str, _direction: i32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("move-monitor".into()),
        closed: None,
        total: None,
        message: Some("跨屏扔窗仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn move_foreground_window_to_monitor(direction: i32, own_pid: u32) -> WindowActionResult {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("未检测到前台应用窗口".into()),
        };
    }
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(fg, Some(&mut pid));
    }
    if pid == 0 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("请先切换到目标应用窗口".into()),
        };
    }
    move_window_to_adjacent_monitor(&(fg.0 as usize).to_string(), direction)
}

#[cfg(not(windows))]
pub fn move_foreground_window_to_monitor(_direction: i32, _own_pid: u32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("move-monitor".into()),
        closed: None,
        total: None,
        message: Some("跨屏扔窗仅支持 Windows".into()),
    }
}
