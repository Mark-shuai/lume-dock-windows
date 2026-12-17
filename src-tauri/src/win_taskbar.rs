//! Native Windows taskbar auto-hide synchronization using Win32 `SHAppBarMessage`.
//!
//! Safety guarantees:
//! - Only modifies the taskbar auto-hide state when the user explicitly opts in.
//! - Records the user's original taskbar auto-hide setting both in memory and on disk
//!   (`taskbar-state.json` under app data) before taking over, so even an abnormal exit
//!   can be restored cleanly on next launch or on normal app exit.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkAreaRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// Computes the expanded monitor work area when a taskbar sitting along one edge of `monitor`
/// is hidden, without disturbing any unrelated appbars docked on other edges.
/// Returns `None` if the taskbar's edge is already released.
pub fn compute_expanded_work_area(
    monitor: WorkAreaRect,
    work: WorkAreaRect,
    taskbar: WorkAreaRect,
) -> Option<WorkAreaRect> {
    let mut next = work;
    let bottom_gap = monitor.bottom - work.bottom;
    let top_gap = work.top - monitor.top;
    let left_gap = work.left - monitor.left;
    let right_gap = monitor.right - work.right;

    if (16..=180).contains(&bottom_gap)
        && taskbar.bottom >= monitor.bottom - 8
        && taskbar.top >= work.bottom - 16
    {
        next.bottom = monitor.bottom;
    } else if (16..=180).contains(&top_gap)
        && taskbar.top <= monitor.top + 8
        && taskbar.bottom <= work.top + 16
    {
        next.top = monitor.top;
    } else if (16..=220).contains(&left_gap)
        && taskbar.left <= monitor.left + 8
        && taskbar.right <= work.left + 16
    {
        next.left = monitor.left;
    } else if (16..=220).contains(&right_gap)
        && taskbar.right >= monitor.right - 8
        && taskbar.left >= work.right - 16
    {
        next.right = monitor.right;
    }

    if next != work {
        Some(next)
    } else {
        None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskbarRestoreState {
    pub taken_over: bool,
    pub original_auto_hide: bool,
    #[serde(default)]
    pub full_hidden: bool,
    #[serde(default)]
    pub original_work_areas: Vec<WorkAreaRect>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskbarStatus {
    pub supported: bool,
    pub managed: bool,
    pub system_auto_hide: bool,
    pub mode: String,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn normalize_taskbar_mode(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "auto-hide" | "autohide" | "auto" => "auto-hide",
        "full-hide" | "fullhide" | "full" | "hide" => "full-hide",
        _ => "off",
    }
}

static RESTORE_LOCK: Mutex<Option<TaskbarRestoreState>> = Mutex::new(None);

fn state_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("taskbar-state.json")
}

pub fn load_persisted_state(app_data_dir: &Path) -> Option<TaskbarRestoreState> {
    let raw = std::fs::read_to_string(state_file_path(app_data_dir)).ok()?;
    serde_json::from_str::<TaskbarRestoreState>(&raw).ok()
}

pub fn save_persisted_state(app_data_dir: &Path, st: Option<&TaskbarRestoreState>) {
    let path = state_file_path(app_data_dir);
    match st {
        Some(val) => {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            if let Ok(json) = serde_json::to_string_pretty(val) {
                let _ = std::fs::write(&path, json);
            }
        }
        None => {
            let _ = std::fs::remove_file(&path);
        }
    }
}

/// Pure decision helper so state transitions can be verified on every platform.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskbarAction {
    NoOp,
    SetSystemAutoHide(bool),
}

pub fn plan_transition(
    current_record: Option<TaskbarRestoreState>,
    desired_hide: bool,
    system_currently_auto_hide: bool,
) -> (Option<TaskbarRestoreState>, TaskbarAction) {
    plan_mode_transition(
        current_record,
        if desired_hide { "auto-hide" } else { "off" },
        system_currently_auto_hide,
    )
}

pub fn plan_mode_transition(
    current_record: Option<TaskbarRestoreState>,
    raw_mode: &str,
    system_currently_auto_hide: bool,
) -> (Option<TaskbarRestoreState>, TaskbarAction) {
    let mode = normalize_taskbar_mode(raw_mode);
    let desired_hide = mode != "off";
    let full_hidden = mode == "full-hide";
    if desired_hide {
        let record = current_record.unwrap_or(TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: system_currently_auto_hide,
            full_hidden,
            original_work_areas: Vec::new(),
        });
        let updated = TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: record.original_auto_hide,
            full_hidden,
            original_work_areas: record.original_work_areas,
        };
        let action = if system_currently_auto_hide {
            TaskbarAction::NoOp
        } else {
            TaskbarAction::SetSystemAutoHide(true)
        };
        (Some(updated), action)
    } else if let Some(rec) = current_record {
        if rec.taken_over {
            let action = if system_currently_auto_hide != rec.original_auto_hide {
                TaskbarAction::SetSystemAutoHide(rec.original_auto_hide)
            } else {
                TaskbarAction::NoOp
            };
            (None, action)
        } else {
            (None, TaskbarAction::NoOp)
        }
    } else {
        (None, TaskbarAction::NoOp)
    }
}

#[cfg(windows)]
mod platform {
    use super::{compute_expanded_work_area, WorkAreaRect};
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowExW, FindWindowW, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId,
        IsWindowVisible, ShowWindow, SystemParametersInfoW, SPIF_SENDCHANGE, SPI_SETWORKAREA,
        SW_HIDE, SW_SHOWNOACTIVATE,
    };

    fn shell_tray_hwnd() -> Option<HWND> {
        let wide: Vec<u16> = "Shell_TrayWnd".encode_utf16().chain(Some(0)).collect();
        unsafe {
            let hwnd = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()).ok()?;
            if hwnd.0.is_null() {
                None
            } else {
                Some(hwnd)
            }
        }
    }

    fn all_taskbar_hwnds() -> Vec<HWND> {
        let mut out = Vec::new();
        if let Some(primary) = shell_tray_hwnd() {
            out.push(primary);
        }
        let sec_wide: Vec<u16> = "Shell_SecondaryTrayWnd"
            .encode_utf16()
            .chain(Some(0))
            .collect();
        unsafe {
            let mut prev = HWND::default();
            for _ in 0..16 {
                let Ok(next) = FindWindowExW(
                    HWND::default(),
                    prev,
                    PCWSTR(sec_wide.as_ptr()),
                    PCWSTR::null(),
                ) else {
                    break;
                };
                if next.0.is_null() || next == prev {
                    break;
                }
                out.push(next);
                prev = next;
            }
        }
        out
    }

    pub fn set_taskbars_visible(visible: bool) -> bool {
        let hwnds = all_taskbar_hwnds();
        if hwnds.is_empty() {
            return false;
        }
        let cmd = if visible { SW_SHOWNOACTIVATE } else { SW_HIDE };
        unsafe {
            for hwnd in hwnds {
                let _ = ShowWindow(hwnd, cmd);
            }
        }
        true
    }

    fn is_windows_shell_flyout_foreground() -> bool {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() {
                return false;
            }
            let mut pid = 0u32;
            let _ = GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid == 0 {
                return false;
            }
            let Ok(proc) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return false;
            };
            let mut buf = [0u16; 512];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                proc,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(proc);
            if !ok || len == 0 {
                return false;
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase();
            let base = path.rsplit(['\\', '/']).next().unwrap_or("");
            matches!(
                base,
                "startmenuexperiencehost.exe"
                    | "searchhost.exe"
                    | "searchapp.exe"
                    | "shellexperiencehost.exe"
                    | "shellhost.exe"
            )
        }
    }

    fn to_work_rect(r: RECT) -> WorkAreaRect {
        WorkAreaRect {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
        }
    }

    fn rect_center_inside(inner: WorkAreaRect, outer: WorkAreaRect) -> bool {
        let cx = inner.left + (inner.right - inner.left) / 2;
        let cy = inner.top + (inner.bottom - inner.top) / 2;
        cx >= outer.left && cx < outer.right && cy >= outer.top && cy < outer.bottom
    }

    pub fn any_taskbar_work_area_reserved() -> bool {
        unsafe {
            for hwnd in all_taskbar_hwnds() {
                let mut tb_rc = RECT::default();
                if GetWindowRect(hwnd, &mut tb_rc).is_err() {
                    continue;
                }
                let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                let mut mi = MONITORINFO {
                    cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
                    continue;
                }
                if compute_expanded_work_area(
                    to_work_rect(mi.rcMonitor),
                    to_work_rect(mi.rcWork),
                    to_work_rect(tb_rc),
                )
                .is_some()
                {
                    return true;
                }
            }
        }
        false
    }

    /// Ensures monitors hosting hidden taskbars release the taskbar strip from `rcWork`
    /// via `SPI_SETWORKAREA | SPIF_SENDCHANGE`, so maximized browsers/apps truly reach the
    /// physical screen bottom. Records each monitor's original `rcWork` before mutating.
    pub fn expand_work_areas_for_hidden_taskbars(saved_originals: &mut Vec<WorkAreaRect>) -> bool {
        let mut changed = false;
        unsafe {
            for hwnd in all_taskbar_hwnds() {
                let mut tb_rc = RECT::default();
                if GetWindowRect(hwnd, &mut tb_rc).is_err() {
                    continue;
                }
                let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                let mut mi = MONITORINFO {
                    cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                    ..Default::default()
                };
                if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
                    continue;
                }
                let mon = to_work_rect(mi.rcMonitor);
                let work = to_work_rect(mi.rcWork);
                let tb = to_work_rect(tb_rc);
                if let Some(expanded) = compute_expanded_work_area(mon, work, tb) {
                    if !saved_originals.iter().any(|w| rect_center_inside(*w, mon)) {
                        saved_originals.push(work);
                    }
                    let mut rc = RECT {
                        left: expanded.left,
                        top: expanded.top,
                        right: expanded.right,
                        bottom: expanded.bottom,
                    };
                    if SystemParametersInfoW(
                        SPI_SETWORKAREA,
                        0,
                        Some(&mut rc as *mut RECT as *mut std::ffi::c_void),
                        SPIF_SENDCHANGE,
                    )
                    .is_ok()
                    {
                        changed = true;
                    }
                }
            }
        }
        changed
    }

    pub fn restore_saved_work_areas(saved_originals: &[WorkAreaRect]) {
        unsafe {
            for orig in saved_originals {
                let mut rc = RECT {
                    left: orig.left,
                    top: orig.top,
                    right: orig.right,
                    bottom: orig.bottom,
                };
                let _ = SystemParametersInfoW(
                    SPI_SETWORKAREA,
                    0,
                    Some(&mut rc as *mut RECT as *mut std::ffi::c_void),
                    SPIF_SENDCHANGE,
                );
            }
        }
    }

    /// Gently re-hides `Shell_TrayWnd` / `Shell_SecondaryTrayWnd` if Explorer revealed them
    /// (for example after pressing the Win key or hot-plugging a monitor), while yielding
    /// whenever the user currently has Start Menu / Search / Quick Settings open.
    /// Also re-expands `rcWork` if Explorer quietly reclaimed the hidden taskbar band.
    pub fn enforce_full_hide(saved_originals: &mut Vec<WorkAreaRect>) -> bool {
        if is_windows_shell_flyout_foreground() {
            return false;
        }
        let mut changed = false;
        unsafe {
            for hwnd in all_taskbar_hwnds() {
                if IsWindowVisible(hwnd).as_bool() {
                    let _ = ShowWindow(hwnd, SW_HIDE);
                    changed = true;
                }
            }
        }
        if expand_work_areas_for_hidden_taskbars(saved_originals) {
            changed = true;
        }
        changed
    }

    pub fn query_auto_hide() -> Result<bool, String> {
        let Some(hwnd) = shell_tray_hwnd() else {
            return Err("未找到 Windows 任务栏窗口".into());
        };
        unsafe {
            let mut abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                ..Default::default()
            };
            let state = SHAppBarMessage(ABM_GETSTATE, &mut abd);
            Ok((state & (ABS_AUTOHIDE as usize)) != 0)
        }
    }

    pub fn apply_auto_hide(auto_hide: bool) -> Result<(), String> {
        let Some(hwnd) = shell_tray_hwnd() else {
            return Err("未找到 Windows 任务栏窗口".into());
        };
        unsafe {
            let mut get_abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                ..Default::default()
            };
            let current_bits = SHAppBarMessage(ABM_GETSTATE, &mut get_abd);
            let next_bits = if auto_hide {
                current_bits | (ABS_AUTOHIDE as usize)
            } else {
                current_bits & !(ABS_AUTOHIDE as usize)
            };
            let mut abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                lParam: LPARAM(next_bits as isize),
                ..Default::default()
            };
            let _ = SHAppBarMessage(ABM_SETSTATE, &mut abd);
            Ok(())
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::WorkAreaRect;
    pub fn query_auto_hide() -> Result<bool, String> {
        Ok(false)
    }
    pub fn apply_auto_hide(_auto_hide: bool) -> Result<(), String> {
        Ok(())
    }
    pub fn set_taskbars_visible(_visible: bool) -> bool {
        false
    }
    pub fn any_taskbar_work_area_reserved() -> bool {
        false
    }
    pub fn expand_work_areas_for_hidden_taskbars(_saved_originals: &mut Vec<WorkAreaRect>) -> bool {
        false
    }
    pub fn restore_saved_work_areas(_saved_originals: &[WorkAreaRect]) {}
    #[allow(dead_code)]
    pub fn enforce_full_hide(_saved_originals: &mut Vec<WorkAreaRect>) -> bool {
        false
    }
}

pub fn get_status(app_data_dir: &Path) -> TaskbarStatus {
    if !cfg!(windows) {
        return TaskbarStatus {
            supported: false,
            managed: false,
            system_auto_hide: false,
            mode: "off".into(),
            ok: true,
            message: Some("仅在 Windows 环境下支持任务栏联动".into()),
        };
    }
    let rec = RESTORE_LOCK
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .or_else(|| load_persisted_state(app_data_dir));
    let managed = rec.as_ref().map(|s| s.taken_over).unwrap_or(false);
    let mode = match rec {
        Some(ref s) if s.taken_over && s.full_hidden => "full-hide",
        Some(ref s) if s.taken_over => "auto-hide",
        _ => "off",
    }
    .to_string();
    match platform::query_auto_hide() {
        Ok(system_auto_hide) => TaskbarStatus {
            supported: true,
            managed,
            system_auto_hide,
            mode,
            ok: true,
            message: None,
        },
        Err(msg) => TaskbarStatus {
            supported: true,
            managed,
            system_auto_hide: false,
            mode,
            ok: false,
            message: Some(msg),
        },
    }
}

#[allow(dead_code)]
pub fn set_taskbar_auto_hide(app_data_dir: &Path, desired_hide: bool) -> TaskbarStatus {
    set_taskbar_mode(app_data_dir, if desired_hide { "auto-hide" } else { "off" })
}

pub fn set_taskbar_mode(app_data_dir: &Path, raw_mode: &str) -> TaskbarStatus {
    if !cfg!(windows) {
        return get_status(app_data_dir);
    }
    let mode = normalize_taskbar_mode(raw_mode);
    let desired_hide = mode != "off";
    let system_now = match platform::query_auto_hide() {
        Ok(v) => v,
        Err(msg) => {
            return TaskbarStatus {
                supported: true,
                managed: false,
                system_auto_hide: false,
                mode: "off".into(),
                ok: false,
                message: Some(msg),
            };
        }
    };

    let mut guard = RESTORE_LOCK.lock().unwrap();
    if guard.is_none() {
        *guard = load_persisted_state(app_data_dir);
    }
    let current = guard.clone();
    let prev_originals = current
        .as_ref()
        .map(|s| s.original_work_areas.clone())
        .unwrap_or_default();
    let prev_original_auto_hide = current.as_ref().map(|s| s.original_auto_hide).unwrap_or(false);
    let (mut next_state, action) = plan_mode_transition(current, mode, system_now);

    // Always make the native taskbar visible first when leaving full-hide mode.
    if mode != "full-hide" {
        let _ = platform::set_taskbars_visible(true);
    }

    if let TaskbarAction::SetSystemAutoHide(target_hide) = action {
        if let Err(msg) = platform::apply_auto_hide(target_hide) {
            return TaskbarStatus {
                supported: true,
                managed: guard.as_ref().map(|s| s.taken_over).unwrap_or(false),
                system_auto_hide: system_now,
                mode: if guard.as_ref().map(|s| s.full_hidden).unwrap_or(false) {
                    "full-hide".into()
                } else if guard.as_ref().map(|s| s.taken_over).unwrap_or(false) {
                    "auto-hide".into()
                } else {
                    "off".into()
                },
                ok: false,
                message: Some(msg),
            };
        }
        // Give Explorer up to ~320ms to finish updating rcWork before hiding/checking.
        for _ in 0..4 {
            std::thread::sleep(std::time::Duration::from_millis(80));
            if target_hide && !platform::any_taskbar_work_area_reserved() {
                break;
            }
            if !target_hide && platform::any_taskbar_work_area_reserved() {
                break;
            }
        }
        let verified = platform::query_auto_hide().unwrap_or(system_now);
        if verified != target_hide && mode == "auto-hide" {
            if desired_hide {
                *guard = None;
                save_persisted_state(app_data_dir, None);
            }
            return TaskbarStatus {
                supported: true,
                managed: guard.as_ref().map(|s| s.taken_over).unwrap_or(false),
                system_auto_hide: verified,
                mode: "off".into(),
                ok: false,
                message: Some(
                    "Windows 任务栏未响应自动隐藏指令（可能受第三方任务栏工具或系统策略限制）"
                        .into(),
                ),
            };
        }
    }

    if mode == "full-hide" {
        let _ = platform::set_taskbars_visible(false);
        if let Some(ref mut st) = next_state {
            let _ = platform::expand_work_areas_for_hidden_taskbars(&mut st.original_work_areas);
        }
    } else if mode == "off" && !prev_original_auto_hide && !prev_originals.is_empty() {
        if !platform::any_taskbar_work_area_reserved() {
            platform::restore_saved_work_areas(&prev_originals);
        }
    }

    *guard = next_state.clone();
    save_persisted_state(app_data_dir, next_state.as_ref());

    let after = platform::query_auto_hide().unwrap_or(desired_hide);
    TaskbarStatus {
        supported: true,
        managed: next_state.as_ref().map(|s| s.taken_over).unwrap_or(false),
        system_auto_hide: after,
        mode: mode.to_string(),
        ok: true,
        message: None,
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn enforce_full_hide_if_needed() -> bool {
    #[cfg(windows)]
    {
        if let Ok(mut guard) = RESTORE_LOCK.lock() {
            if let Some(ref mut st) = *guard {
                return platform::enforce_full_hide(&mut st.original_work_areas);
            }
        }
        let mut scratch = Vec::new();
        platform::enforce_full_hide(&mut scratch)
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// Restores the user's original Windows taskbar visibility, auto-hide setting & work area
/// if Lume Dock had taken them over. Called during clean app shutdown and when turning sync off.
pub fn restore_if_taken_over(app_data_dir: &Path) {
    if !cfg!(windows) {
        return;
    }
    let mut guard = match RESTORE_LOCK.lock() {
        Ok(g) => g,
        Err(_) => return,
    };
    let record = guard.clone().or_else(|| load_persisted_state(app_data_dir));
    let Some(rec) = record else {
        return;
    };
    if rec.taken_over {
        if rec.full_hidden {
            let _ = platform::set_taskbars_visible(true);
        }
        let current = platform::query_auto_hide().unwrap_or(!rec.original_auto_hide);
        if current != rec.original_auto_hide {
            let _ = platform::apply_auto_hide(rec.original_auto_hide);
            std::thread::sleep(std::time::Duration::from_millis(120));
        }
        if !rec.original_auto_hide
            && !rec.original_work_areas.is_empty()
            && !platform::any_taskbar_work_area_reserved()
        {
            platform::restore_saved_work_areas(&rec.original_work_areas);
        }
    }
    *guard = None;
    save_persisted_state(app_data_dir, None);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn taskbar_transition_preserves_original_state_and_restores() {
        // User originally had taskbar always visible (auto_hide = false).
        let (st1, act1) = plan_transition(None, true, false);
        assert_eq!(act1, TaskbarAction::SetSystemAutoHide(true));
        assert_eq!(
            st1,
            Some(TaskbarRestoreState {
                taken_over: true,
                original_auto_hide: false,
                full_hidden: false,
                original_work_areas: Vec::new(),
            })
        );

        // Upgrading from auto-hide to full-hide keeps original_auto_hide=false and sets full_hidden=true.
        let (st_full, act_full) = plan_mode_transition(st1.clone(), "full-hide", true);
        assert_eq!(act_full, TaskbarAction::NoOp);
        assert_eq!(
            st_full,
            Some(TaskbarRestoreState {
                taken_over: true,
                original_auto_hide: false,
                full_hidden: true,
                original_work_areas: Vec::new(),
            })
        );

        // Enabling again while already auto-hidden is a no-op and keeps original=false.
        let (st2, act2) = plan_transition(st1.clone(), true, true);
        assert_eq!(act2, TaskbarAction::NoOp);
        assert_eq!(st2, st1);

        // Disabling restores original=false.
        let (st3, act3) = plan_transition(st_full, false, true);
        assert_eq!(act3, TaskbarAction::SetSystemAutoHide(false));
        assert_eq!(st3, None);
    }

    #[test]
    fn taskbar_transition_respects_user_already_autohidden() {
        // User already had Windows taskbar set to auto-hide before turning on sync.
        let (st1, act1) = plan_transition(None, true, true);
        assert_eq!(act1, TaskbarAction::NoOp);
        assert_eq!(
            st1,
            Some(TaskbarRestoreState {
                taken_over: true,
                original_auto_hide: true,
                full_hidden: false,
                original_work_areas: Vec::new(),
            })
        );

        // Disabling sync must NOT force taskbar visible because user wanted it hidden.
        let (st2, act2) = plan_transition(st1, false, true);
        assert_eq!(act2, TaskbarAction::NoOp);
        assert_eq!(st2, None);
    }

    #[test]
    fn taskbar_persisted_state_roundtrip() {
        let dir = std::env::temp_dir().join(format!(
            "lume-dock-taskbar-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let sample = TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: false,
            full_hidden: true,
            original_work_areas: vec![WorkAreaRect {
                left: 0,
                top: 0,
                right: 1920,
                bottom: 1032,
            }],
        };
        save_persisted_state(&dir, Some(&sample));
        assert_eq!(load_persisted_state(&dir), Some(sample));
        assert_eq!(normalize_taskbar_mode("full-hide"), "full-hide");
        assert_eq!(normalize_taskbar_mode("auto-hide"), "auto-hide");
        assert_eq!(normalize_taskbar_mode("weird"), "off");
        save_persisted_state(&dir, None);
        assert_eq!(load_persisted_state(&dir), None);
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn compute_expanded_work_area_releases_only_hidden_taskbar_edge() {
        let mon = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1080 };
        // Standard bottom taskbar reserves 48px; also preserve an unrelated 32px top appbar.
        let work = WorkAreaRect { left: 0, top: 32, right: 1920, bottom: 1032 };
        let tb = WorkAreaRect { left: 0, top: 1032, right: 1920, bottom: 1080 };
        assert_eq!(
            compute_expanded_work_area(mon, work, tb),
            Some(WorkAreaRect { left: 0, top: 32, right: 1920, bottom: 1080 })
        );
        // Already expanded -> None (no redundant SPI_SETWORKAREA).
        let full = WorkAreaRect { left: 0, top: 32, right: 1920, bottom: 1080 };
        assert_eq!(compute_expanded_work_area(mon, full, tb), None);
        // Auto-hidden taskbar shifted to bottom 2px while rcWork still stuck at 1032 -> still expands.
        let tb_shifted = WorkAreaRect { left: 0, top: 1078, right: 1920, bottom: 1080 };
        assert_eq!(
            compute_expanded_work_area(mon, work, tb_shifted),
            Some(WorkAreaRect { left: 0, top: 32, right: 1920, bottom: 1080 })
        );
    }
}
