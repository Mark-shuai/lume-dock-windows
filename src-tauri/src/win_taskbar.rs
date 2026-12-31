//! Native Windows taskbar auto-hide synchronization using Win32 `SHAppBarMessage`.
//!
//! Safety guarantees:
//! - Only modifies the taskbar auto-hide state when the user explicitly opts in.
//! - Records the user's original taskbar auto-hide setting both in memory and on disk
//!   (`taskbar-state.json` under app data) before taking over, so even an abnormal exit
//!   can be restored cleanly on next launch or on normal app exit.

use crate::state::MutexExt;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

static FULL_HIDE_SUSPEND_COUNT: AtomicUsize = AtomicUsize::new(0);

/// RAII guard that pauses `enforce_full_hide_if_needed()` while a native tray wake or
/// overflow interaction momentarily touches `Shell_TrayWnd`, preventing the 350ms
/// background monitor from hiding `Shell_TrayWnd` mid-animation and freezing Win11's
/// `TopLevelWindowForOverflowXamlIsland` into a stuck / semi-transparent ghost popup.
pub struct FullHideSuspendGuard;

impl Drop for FullHideSuspendGuard {
    fn drop(&mut self) {
        let mut cur = FULL_HIDE_SUSPEND_COUNT.load(Ordering::SeqCst);
        while cur > 0 {
            match FULL_HIDE_SUSPEND_COUNT.compare_exchange_weak(
                cur,
                cur - 1,
                Ordering::SeqCst,
                Ordering::SeqCst,
            ) {
                Ok(_) => break,
                Err(next) => cur = next,
            }
        }
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn suspend_full_hide_guard() -> FullHideSuspendGuard {
    FULL_HIDE_SUSPEND_COUNT.fetch_add(1, Ordering::SeqCst);
    FullHideSuspendGuard
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn is_full_hide_suspended() -> bool {
    FULL_HIDE_SUSPEND_COUNT.load(Ordering::SeqCst) > 0
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "camelCase")]
pub struct WorkAreaRect {
    pub left: i32,
    pub top: i32,
    pub right: i32,
    pub bottom: i32,
}

/// Identifies which monitor edge (`"top"`, `"bottom"`, `"left"`, or `"right"`) a taskbar
/// occupies, defaulting to `"bottom"` for collapsed/hidden (`0x0`) rectangles.
pub fn detect_taskbar_edge(monitor: WorkAreaRect, taskbar: WorkAreaRect) -> &'static str {
    let tb_w = taskbar.right - taskbar.left;
    let tb_h = taskbar.bottom - taskbar.top;
    let mon_w = (monitor.right - monitor.left).max(1);
    let mon_h = (monitor.bottom - monitor.top).max(1);
    if tb_w <= 0 || tb_h <= 0 || (tb_w < 64 && tb_h < 64) {
        return "bottom";
    }
    if tb_w >= tb_h {
        let top_dist = (taskbar.top - monitor.top).abs();
        let bottom_dist = (monitor.bottom - taskbar.bottom).abs();
        if top_dist <= bottom_dist && taskbar.bottom <= monitor.top + mon_h / 3 {
            "top"
        } else {
            "bottom"
        }
    } else {
        let left_dist = (taskbar.left - monitor.left).abs();
        let right_dist = (monitor.right - taskbar.right).abs();
        if left_dist <= right_dist && taskbar.right <= monitor.left + mon_w / 3 {
            "left"
        } else {
            "right"
        }
    }
}

/// Computes the expanded monitor work area when a taskbar sitting along one edge of `monitor`
/// is hidden, without disturbing any unrelated appbars docked on other edges.
/// Returns `None` if the taskbar's edge is already released.
pub fn compute_expanded_work_area(
    monitor: WorkAreaRect,
    work: WorkAreaRect,
    taskbar: WorkAreaRect,
) -> Option<WorkAreaRect> {
    compute_expanded_work_area_with_top_reserve(monitor, work, taskbar, None)
}

/// Computes the expanded monitor work area when a taskbar sitting along one edge of `monitor`
/// is hidden, strictly ignoring degenerate hidden taskbar rects (e.g. `0x0`) and never clearing
/// a top edge owned by Lume Dock's own standalone Top Status Bar reservation (`reserved_top_bar_top`).
pub fn compute_expanded_work_area_with_top_reserve(
    monitor: WorkAreaRect,
    work: WorkAreaRect,
    taskbar: WorkAreaRect,
    reserved_top_bar_top: Option<i32>,
) -> Option<WorkAreaRect> {
    let tb_w = taskbar.right - taskbar.left;
    let tb_h = taskbar.bottom - taskbar.top;
    // Reject collapsed/empty hidden taskbar rectangles (e.g. 0x0 on Win11) so they never falsely
    // match the monitor's top edge and fight our standalone Top Status Bar reservation.
    if tb_w < 64 && tb_h < 64 {
        return None;
    }
    if tb_w <= 0 || tb_h <= 0 {
        return None;
    }
    let mut next = work;
    let bottom_gap = monitor.bottom - work.bottom;
    let top_gap = work.top - monitor.top;
    let left_gap = work.left - monitor.left;
    let right_gap = monitor.right - work.right;
    let top_owned_by_topbar = reserved_top_bar_top
        .map(|rt| (work.top - rt).abs() <= 8)
        .unwrap_or(false);

    if (16..=180).contains(&bottom_gap)
        && taskbar.bottom >= monitor.bottom - 8
        && taskbar.top >= work.bottom - 16
    {
        next.bottom = monitor.bottom;
    } else if !top_owned_by_topbar
        && (16..=180).contains(&top_gap)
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

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TopBarReserveRecord {
    pub monitor: WorkAreaRect,
    pub base_top: i32,
    pub reserved_height: i32,
}

/// Computes the reserved monitor work area for the standalone Top Status Bar so maximized windows
/// (such as Chrome / Edge / VS Code) automatically sit right below the 32px top bar instead of
/// having their titlebar tabs and minimize/maximize/close buttons covered.
/// Uses `existing` to anchor `base_top` and prevent recursive downward drift on repeated syncs.
pub fn compute_top_bar_reserved_work_area(
    monitor: WorkAreaRect,
    current_work: WorkAreaRect,
    existing: Option<TopBarReserveRecord>,
    bar_height_phys: i32,
) -> Option<(TopBarReserveRecord, Option<WorkAreaRect>)> {
    if !(16..=120).contains(&bar_height_phys) {
        return None;
    }
    let same_monitor = existing.filter(|e| e.monitor == monitor);
    let base_top = if let Some(prev) = same_monitor {
        let expected_top = prev.base_top + prev.reserved_height;
        if current_work.top == expected_top
            || (current_work.top >= prev.base_top && current_work.top <= expected_top + 8)
        {
            prev.base_top
        } else if current_work.top >= monitor.top && current_work.top <= monitor.top + 180 {
            current_work.top
        } else {
            monitor.top
        }
    } else if current_work.top >= monitor.top && current_work.top <= monitor.top + 180 {
        current_work.top
    } else {
        monitor.top
    };

    let desired_top = base_top + bar_height_phys;
    if desired_top >= current_work.bottom - 200 {
        return None;
    }
    let rec = TopBarReserveRecord {
        monitor,
        base_top,
        reserved_height: bar_height_phys,
    };
    if current_work.top == desired_top {
        return Some((rec, None));
    }
    let mut next = current_work;
    next.top = desired_top;
    Some((rec, Some(next)))
}

/// Restores only the top edge reserved by the standalone Top Status Bar while preserving any
/// bottom/left/right work area state (such as a bottom taskbar or full-hide bottom expansion).
pub fn compute_top_bar_restored_work_area(
    current_work: WorkAreaRect,
    reserve: TopBarReserveRecord,
) -> Option<WorkAreaRect> {
    let expected_top = reserve.base_top + reserve.reserved_height;
    if current_work.top == expected_top
        || (current_work.top > reserve.base_top && current_work.top <= expected_top + 4)
    {
        let mut restored = current_work;
        restored.top = reserve.base_top;
        if restored != current_work {
            return Some(restored);
        }
    }
    None
}

/// Decides whether an already-maximized external window should be nudged after Lume Dock
/// adjusts `rcWork` for the standalone Top Bar.
/// Strictly skips Chromium / Microsoft Edge / Electron (`Chrome_WidgetWin_*`) windows because
/// calling raw `SetWindowPos` on `IsZoomed` Chromium frames corrupts `WM_NCCALCSIZE` vs
/// `WM_GETMINMAXINFO` and causes the maximized page to oscillate/jitter; Chromium already handles
/// `SPI_SETWORKAREA | SPIF_SENDCHANGE` natively.
pub fn should_nudge_maximized_window(
    class_name: &str,
    style: u32,
    rc: WorkAreaRect,
    mon: WorkAreaRect,
    old_top: i32,
    new_work_top: i32,
) -> bool {
    const WS_CAPTION_BITS: u32 = 0x00C0_0000;
    let cls_low = class_name.trim().to_ascii_lowercase();
    if cls_low.starts_with("chrome_widgetwin") {
        return false;
    }
    let no_caption = (style & WS_CAPTION_BITS) == 0;
    let flush_fullscreen = rc.left >= mon.left - 2
        && rc.top >= mon.top - 2
        && rc.left <= mon.left + 2
        && rc.top <= mon.top + 2
        && rc.right >= mon.right - 2
        && rc.bottom >= mon.bottom - 2;
    if no_caption || flush_fullscreen {
        return false;
    }
    let expanding_up = new_work_top < old_top;
    if expanding_up {
        (rc.top - old_top).abs() <= 14
    } else {
        rc.top < new_work_top - 12
    }
}

/// Anti-oscillation backoff guard for `enforce_full_hide`'s `SPI_SETWORKAREA` loop.
/// Prevents 350ms `SPI_SETWORKAREA | SPIF_SENDCHANGE` storms (which make maximized Edge/Chrome
/// windows bounce continuously) whenever Explorer rejects or immediately reverts `rcWork`.
#[derive(Debug, Default, Clone)]
pub struct WorkAreaExpandGuard {
    monitors: std::collections::HashMap<WorkAreaRect, (u64, u64, u32)>,
}

impl WorkAreaExpandGuard {
    pub fn reset(&mut self) {
        self.monitors.clear();
    }

    pub fn can_attempt(&self, mon: WorkAreaRect, now_ms: u64) -> bool {
        let Some(&(last_attempt_ms, _last_success_ms, failures)) = self.monitors.get(&mon) else {
            return true;
        };
        let cooldown = match failures {
            0 => 350,
            1 => 4_000,
            2 => 15_000,
            _ => return false,
        };
        now_ms.saturating_sub(last_attempt_ms) >= cooldown
    }

    pub fn record(&mut self, mon: WorkAreaRect, now_ms: u64, verified_changed: bool) {
        let entry = self.monitors.entry(mon).or_insert((0, 0, 0));
        let prev_success = entry.1;
        entry.0 = now_ms;
        if verified_changed {
            // If Explorer forced us to re-expand the exact same monitor within 5s, treat as
            // oscillation bounce and back off so maximized apps never jitter every 350ms.
            if prev_success > 0 && now_ms.saturating_sub(prev_success) < 5_000 {
                entry.2 = entry.2.saturating_add(1);
            } else {
                entry.2 = 0;
            }
            entry.1 = now_ms;
        } else {
            entry.2 = entry.2.saturating_add(1);
        }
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
    pub xaml_taskbar: bool,
    pub taskbar_edge: String,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskbarAppearanceResult {
    pub supported: bool,
    pub mode: String,
    pub xaml_taskbar: bool,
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

pub fn normalize_taskbar_appearance(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "acrylic" => "acrylic",
        "blur" => "blur",
        "clear" | "transparent" => "clear",
        _ => "default",
    }
}

/// Returns `(accent_state, accent_flags, gradient_color_abgr)` for Win32
/// `SetWindowCompositionAttribute(WCA_ACCENT_POLICY)` without DLL injection.
pub fn taskbar_accent_policy_params(mode: &str, dark: bool) -> (u32, u32, u32) {
    match normalize_taskbar_appearance(mode) {
        // ACCENT_ENABLE_ACRYLICBLURBEHIND (4), tint in 0xAABBGGRR
        "acrylic" => (4, 2, if dark { 0xB826201C } else { 0xCCF8F5F2 }),
        // ACCENT_ENABLE_BLURBEHIND (3)
        "blur" => (3, 2, if dark { 0x7A241E1A } else { 0x99F6F3F0 }),
        // ACCENT_ENABLE_TRANSPARENTGRADIENT (2), alpha=1 keeps hit-testing alive
        "clear" => (2, 2, 0x01000000),
        // ACCENT_DISABLED (0): restore native Windows taskbar surface
        _ => (0, 0, 0),
    }
}

/// Returns an honest compatibility notice when a non-default material is requested on a
/// Windows 11 22H2–26H2 XAML taskbar, where `Rectangle#BackgroundFill` paints over external
/// zero-injection `SetWindowCompositionAttribute` calls.
pub fn taskbar_appearance_compat_note(xaml_taskbar: bool, mode: &str) -> Option<String> {
    if xaml_taskbar && normalize_taskbar_appearance(mode) != "default" {
        Some(
            "检测到当前为 Win11 新版 XAML 任务栏，系统会覆盖外部零注入透明接口（并非 Bug）；建议搭配微软商店开源工具 TranslucentTB，或隐藏原生任务栏并启用 Lume 透明顶部状态栏"
                .into(),
        )
    } else {
        None
    }
}

static RESTORE_LOCK: Mutex<Option<TaskbarRestoreState>> = Mutex::new(None);
static TOPBAR_RESERVE_LOCK: Mutex<Option<TopBarReserveRecord>> = Mutex::new(None);
static TASKBAR_APPEARANCE_LOCK: Mutex<Option<(String, bool)>> = Mutex::new(None);
#[cfg_attr(not(windows), allow(dead_code))]
static WORK_AREA_GUARD: std::sync::OnceLock<Mutex<WorkAreaExpandGuard>> = std::sync::OnceLock::new();

#[cfg_attr(not(windows), allow(dead_code))]
fn reset_work_area_guard() {
    if let Some(lock) = WORK_AREA_GUARD.get() {
        if let Ok(mut g) = lock.lock() {
            g.reset();
        }
    }
}

fn state_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("taskbar-state.json")
}

fn topbar_reserve_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("topbar-workarea.json")
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn load_topbar_reserve_state(app_data_dir: &Path) -> Option<TopBarReserveRecord> {
    let raw = std::fs::read_to_string(topbar_reserve_file_path(app_data_dir)).ok()?;
    serde_json::from_str::<TopBarReserveRecord>(&raw).ok()
}

pub fn save_topbar_reserve_state(app_data_dir: &Path, st: Option<&TopBarReserveRecord>) {
    let path = topbar_reserve_file_path(app_data_dir);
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
    use super::{
        compute_expanded_work_area_with_top_reserve, compute_top_bar_reserved_work_area,
        compute_top_bar_restored_work_area, detect_taskbar_edge, normalize_taskbar_appearance,
        should_nudge_maximized_window, taskbar_accent_policy_params, TopBarReserveRecord,
        WorkAreaExpandGuard, WorkAreaRect, TOPBAR_RESERVE_LOCK, WORK_AREA_GUARD,
    };
    use std::ffi::c_void;
    use std::sync::{Mutex, OnceLock};
    use windows::core::{PCSTR, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromRect, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::HiDpi::{
        SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    };
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, GetClassNameW, GetForegroundWindow,
        GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsHungAppWindow, IsIconic,
        IsWindowVisible, IsZoomed, SendMessageTimeoutW, SetWindowPos, ShowWindow,
        SystemParametersInfoW, GWL_STYLE, SMTO_ABORTIFHUNG, SMTO_BLOCK, SPIF_SENDCHANGE,
        SPI_SETWORKAREA, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOZORDER, SW_HIDE,
        SW_SHOWNOACTIVATE, SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS, WM_SETTINGCHANGE,
    };

    fn with_per_monitor_dpi<T, F: FnOnce() -> T>(f: F) -> T {
        unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let out = f();
            if !prev.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev);
            }
            out
        }
    }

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
            let mut cls_buf = [0u16; 128];
            let cls_len = GetClassNameW(fg, &mut cls_buf);
            if cls_len > 0 {
                let cls = String::from_utf16_lossy(&cls_buf[..cls_len as usize]);
                if matches!(
                    cls.as_str(),
                    "TopLevelWindowForOverflowXamlIsland"
                        | "NotifyIconOverflowWindow"
                        | "#32768"
                ) {
                    return true;
                }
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

    /// Sweeps any orphaned / half-faded Windows 11 `TopLevelWindowForOverflowXamlIsland` or
    /// Windows 10 `NotifyIconOverflowWindow` left behind while the taskbar is full-hidden,
    /// without touching an actively focused overflow flyout or an open `#32768` tray context menu.
    fn sweep_orphaned_tray_overflow_if_hidden() -> bool {
        let Some(tray_hwnd) = shell_tray_hwnd() else {
            return false;
        };
        unsafe {
            if IsWindowVisible(tray_hwnd).as_bool() {
                return false;
            }
            let menu_wide: Vec<u16> = "#32768".encode_utf16().chain(Some(0)).collect();
            if let Ok(menu_hwnd) = FindWindowW(PCWSTR(menu_wide.as_ptr()), PCWSTR::null()) {
                if !menu_hwnd.0.is_null() && IsWindowVisible(menu_hwnd).as_bool() {
                    return false;
                }
            }
            let fg = GetForegroundWindow();
            let mut swept = false;
            for cls in ["TopLevelWindowForOverflowXamlIsland", "NotifyIconOverflowWindow"] {
                let wide: Vec<u16> = cls.encode_utf16().chain(Some(0)).collect();
                if let Ok(ov_hwnd) = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()) {
                    if !ov_hwnd.0.is_null()
                        && ov_hwnd != fg
                        && IsWindowVisible(ov_hwnd).as_bool()
                    {
                        let _ = ShowWindow(ov_hwnd, SW_HIDE);
                        swept = true;
                    }
                }
            }
            swept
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
                let mon = to_work_rect(mi.rcMonitor);
                let reserved_top = TOPBAR_RESERVE_LOCK
                    .lock()
                    .ok()
                    .and_then(|g| *g)
                    .filter(|rec| rec.monitor == mon)
                    .map(|rec| rec.base_top + rec.reserved_height);
                if compute_expanded_work_area_with_top_reserve(
                    mon,
                    to_work_rect(mi.rcWork),
                    to_work_rect(tb_rc),
                    reserved_top,
                )
                .is_some()
                {
                    return true;
                }
            }
        }
        false
    }

    /// Tells every non-Explorer top-level window that the work area changed, so already-maximized
    /// windows (including Chromium / Edge) refit themselves to the expanded work area.
    /// Explorer is deliberately skipped: on Windows 11 26H2+ with the taskbar docked at the top
    /// or side, Explorer receives WM_SETTINGCHANGE and immediately recalculates `rcWork` from the
    /// taskbar's AppBar, undoing the expansion (the taskbar auto-hide state is unsupported there).
    fn notify_work_area_changed_without_explorer() {
        struct Ctx {
            own_pid: u32,
        }
        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &*(lparam.0 as *const Ctx);
            if !IsWindowVisible(hwnd).as_bool()
                || IsIconic(hwnd).as_bool()
                || IsHungAppWindow(hwnd).as_bool()
            {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            let Ok(proc) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return BOOL(1);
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
                return BOOL(1);
            }
            let path = String::from_utf16_lossy(&buf[..len as usize]).to_ascii_lowercase();
            let base = path.rsplit(['\\', '/']).next().unwrap_or("");
            if base == "explorer.exe" {
                return BOOL(1);
            }
            let metrics: Vec<u16> = "WindowMetrics\0".encode_utf16().collect();
            let mut result = 0usize;
            let _ = SendMessageTimeoutW(
                hwnd,
                WM_SETTINGCHANGE,
                WPARAM(SPI_SETWORKAREA.0 as usize),
                LPARAM(metrics.as_ptr() as isize),
                SMTO_ABORTIFHUNG | SMTO_BLOCK,
                120,
                Some(&mut result),
            );
            BOOL(1)
        }
        let mut ctx = Ctx {
            own_pid: std::process::id(),
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }
    }

    /// Ensures monitors hosting hidden taskbars release the taskbar strip from `rcWork`
    /// via `SPI_SETWORKAREA` so maximized browsers/apps truly reach the physical screen edge.
    /// Records each monitor's original `rcWork` before mutating.
    ///
    /// Uses flags = 0 (no `SPIF_SENDCHANGE`) because on Windows 11 26H2+ with a top/side taskbar
    /// Explorer reacts to the broadcast by immediately restoring the reserved strip, leaving a
    /// gap and making maximized windows bounce between full screen and the reserved work area.
    /// Instead we set the work area silently and notify all non-Explorer windows ourselves.
    pub fn expand_work_areas_for_hidden_taskbars(saved_originals: &mut Vec<WorkAreaRect>) -> bool {
        with_per_monitor_dpi(|| {
            let now_ms = crate::win_monitor::now_ms();
            let guard_lock = WORK_AREA_GUARD.get_or_init(|| Mutex::new(WorkAreaExpandGuard::default()));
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
                    let reserved_top = TOPBAR_RESERVE_LOCK
                        .lock()
                        .ok()
                        .and_then(|g| *g)
                        .filter(|rec| rec.monitor == mon)
                        .map(|rec| rec.base_top + rec.reserved_height);
                    if let Some(expanded) =
                        compute_expanded_work_area_with_top_reserve(mon, work, tb, reserved_top)
                    {
                        let allowed = guard_lock
                            .lock()
                            .map(|g| g.can_attempt(mon, now_ms))
                            .unwrap_or(true);
                        if !allowed {
                            continue;
                        }
                        if !saved_originals.iter().any(|w| rect_center_inside(*w, mon)) {
                            saved_originals.push(work);
                        }
                        let mut rc = RECT {
                            left: expanded.left,
                            top: expanded.top,
                            right: expanded.right,
                            bottom: expanded.bottom,
                        };
                        let api_ok = SystemParametersInfoW(
                            SPI_SETWORKAREA,
                            0,
                            Some(&mut rc as *mut RECT as *mut std::ffi::c_void),
                            SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0),
                        )
                        .is_ok();
                        let mut after_mi = MONITORINFO {
                            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                            ..Default::default()
                        };
                        let verified = api_ok
                            && GetMonitorInfoW(hmon, &mut after_mi).as_bool()
                            && to_work_rect(after_mi.rcWork) != work;
                        if let Ok(mut g) = guard_lock.lock() {
                            g.record(mon, now_ms, verified);
                        }
                        if verified {
                            changed = true;
                        }
                    }
                }
            }
            if changed {
                notify_work_area_changed_without_explorer();
            }
            changed
        })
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
        if sweep_orphaned_tray_overflow_if_hidden() {
            changed = true;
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

    fn query_monitor_work_area(monitor: WorkAreaRect) -> Option<(WorkAreaRect, WorkAreaRect)> {
        with_per_monitor_dpi(|| unsafe {
            let mon_rc = RECT {
                left: monitor.left,
                top: monitor.top,
                right: monitor.right,
                bottom: monitor.bottom,
            };
            let hmon = MonitorFromRect(&mon_rc, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
                return None;
            }
            Some((to_work_rect(mi.rcMonitor), to_work_rect(mi.rcWork)))
        })
    }

    fn apply_work_area_rect(rect: WorkAreaRect, silent_without_explorer: bool) -> bool {
        with_per_monitor_dpi(|| {
            let mut rc = RECT {
                left: rect.left,
                top: rect.top,
                right: rect.right,
                bottom: rect.bottom,
            };
            let flags = if silent_without_explorer {
                SYSTEM_PARAMETERS_INFO_UPDATE_FLAGS(0)
            } else {
                SPIF_SENDCHANGE
            };
            let ok = unsafe {
                SystemParametersInfoW(
                    SPI_SETWORKAREA,
                    0,
                    Some(&mut rc as *mut RECT as *mut std::ffi::c_void),
                    flags,
                )
                .is_ok()
            };
            if ok && silent_without_explorer {
                notify_work_area_changed_without_explorer();
            }
            ok
        })
    }

    /// Gently re-anchors already-maximized non-Chromium windows on `monitor` when `rcWork.top`
    /// changes. Skips Chromium / Microsoft Edge (`Chrome_WidgetWin_*`) and avoids `SWP_FRAMECHANGED`
    /// so custom-frame browsers never enter maximized-frame oscillation.
    fn nudge_maximized_windows_for_work_area(
        monitor: WorkAreaRect,
        old_top: i32,
        new_work: WorkAreaRect,
    ) {
        struct NudgeCtx {
            own_pid: u32,
            mon: WorkAreaRect,
            old_top: i32,
            new_work: WorkAreaRect,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &*(lparam.0 as *const NudgeCtx);
            if !IsWindowVisible(hwnd).as_bool()
                || !IsZoomed(hwnd).as_bool()
                || IsHungAppWindow(hwnd).as_bool()
            {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            let mut rc = RECT::default();
            if GetWindowRect(hwnd, &mut rc).is_err() {
                return BOOL(1);
            }
            let w_rect = to_work_rect(rc);
            if !rect_center_inside(w_rect, ctx.mon) {
                return BOOL(1);
            }
            let mut cls_buf = [0u16; 128];
            let cls_len = GetClassNameW(hwnd, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len.max(0) as usize]);
            let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
            if !should_nudge_maximized_window(
                &cls,
                style,
                w_rect,
                ctx.mon,
                ctx.old_top,
                ctx.new_work.top,
            ) {
                return BOOL(1);
            }
            let pad_x = (ctx.new_work.left - rc.left).clamp(0, 14);
            let pad_top = (ctx.old_top - rc.top).clamp(0, 14);
            let target_x = ctx.new_work.left - pad_x;
            let target_y = ctx.new_work.top - pad_top;
            let target_w = (ctx.new_work.right - ctx.new_work.left) + pad_x * 2;
            let target_h = (ctx.new_work.bottom - ctx.new_work.top) + pad_top + pad_x;
            let _ = SetWindowPos(
                hwnd,
                None,
                target_x,
                target_y,
                target_w,
                target_h,
                SWP_NOZORDER | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
            );
            BOOL(1)
        }

        with_per_monitor_dpi(|| {
            let ctx = NudgeCtx {
                own_pid: std::process::id(),
                mon: monitor,
                old_top,
                new_work,
            };
            unsafe {
                let _ = EnumWindows(Some(cb), LPARAM(&ctx as *const NudgeCtx as isize));
            }
        });
    }

    pub fn apply_top_bar_reserve(
        monitor: WorkAreaRect,
        existing: Option<TopBarReserveRecord>,
        bar_height_phys: i32,
    ) -> Option<TopBarReserveRecord> {
        if let Some(prev) = existing {
            if prev.monitor != monitor {
                release_top_bar_reserve(prev);
            }
        }
        let (actual_mon, cur_work) = query_monitor_work_area(monitor)?;
        let (rec, maybe_next) =
            compute_top_bar_reserved_work_area(actual_mon, cur_work, existing, bar_height_phys)?;
        if let Some(next_work) = maybe_next {
            // Apply silently without broadcasting SPIF_SENDCHANGE to Explorer (which caused
            // maximized Chromium/Edge frames to bounce when Settings + TopBar were open together).
            if apply_work_area_rect(next_work, true) {
                nudge_maximized_windows_for_work_area(actual_mon, cur_work.top, next_work);
            }
        }
        Some(rec)
    }

    pub fn release_top_bar_reserve(reserve: TopBarReserveRecord) {
        let Some((actual_mon, cur_work)) = query_monitor_work_area(reserve.monitor) else {
            return;
        };
        if let Some(restored) = compute_top_bar_restored_work_area(cur_work, reserve) {
            if apply_work_area_rect(restored, false) {
                nudge_maximized_windows_for_work_area(actual_mon, cur_work.top, restored);
            }
        }
    }

    #[repr(C)]
    struct AccentPolicy {
        accent_state: u32,
        accent_flags: u32,
        gradient_color: u32,
        animation_id: u32,
    }

    #[repr(C)]
    struct WindowCompositionAttribData {
        attrib: u32,
        pv_data: *mut c_void,
        cb_data: usize,
    }

    const WCA_ACCENT_POLICY: u32 = 19;
    type SetWcaFn = unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> BOOL;

    fn resolve_set_window_composition_attribute() -> Option<SetWcaFn> {
        static CACHE: OnceLock<Option<SetWcaFn>> = OnceLock::new();
        *CACHE.get_or_init(|| unsafe {
            let user32: Vec<u16> = "user32.dll".encode_utf16().chain(Some(0)).collect();
            let hmod = GetModuleHandleW(PCWSTR(user32.as_ptr())).ok()?;
            let proc = GetProcAddress(hmod, PCSTR(b"SetWindowCompositionAttribute\0".as_ptr()))?;
            Some(std::mem::transmute::<unsafe extern "system" fn() -> isize, SetWcaFn>(proc))
        })
    }

    /// Detects whether the active Windows taskbar is a Win11 22H2–26H2 XAML Island taskbar
    /// (`Windows.UI.Composition.DesktopWindowContentBridge` inside `Shell_TrayWnd`), where the
    /// XAML `Rectangle#BackgroundFill` brush paints over external `SetWindowCompositionAttribute`.
    pub fn is_win11_xaml_taskbar() -> bool {
        let Some(tray) = shell_tray_hwnd() else {
            return false;
        };
        let bridge_cls: Vec<u16> = "Windows.UI.Composition.DesktopWindowContentBridge"
            .encode_utf16()
            .chain(Some(0))
            .collect();
        unsafe {
            match FindWindowExW(
                tray,
                HWND::default(),
                PCWSTR(bridge_cls.as_ptr()),
                PCWSTR::null(),
            ) {
                Ok(child) => !child.0.is_null(),
                Err(_) => false,
            }
        }
    }

    /// Detects which edge (`"top"`, `"bottom"`, `"left"`, `"right"`) the primary Windows taskbar
    /// (`Shell_TrayWnd`) is currently docked to (supports Win11 26H2 native top/side taskbars).
    pub fn primary_taskbar_edge() -> &'static str {
        with_per_monitor_dpi(|| unsafe {
            let Some(tray) = shell_tray_hwnd() else {
                return "bottom";
            };
            let mut tb_rc = RECT::default();
            if GetWindowRect(tray, &mut tb_rc).is_err() {
                return "bottom";
            }
            let hmon = MonitorFromWindow(tray, MONITOR_DEFAULTTONEAREST);
            if hmon.0.is_null() {
                return "bottom";
            }
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(hmon, &mut mi).as_bool() {
                return "bottom";
            }
            detect_taskbar_edge(
                WorkAreaRect {
                    left: mi.rcMonitor.left,
                    top: mi.rcMonitor.top,
                    right: mi.rcMonitor.right,
                    bottom: mi.rcMonitor.bottom,
                },
                WorkAreaRect {
                    left: tb_rc.left,
                    top: tb_rc.top,
                    right: tb_rc.right,
                    bottom: tb_rc.bottom,
                },
            )
        })
    }

    pub fn apply_taskbar_appearance(raw_mode: &str, dark: bool) -> bool {
        let Some(set_wca) = resolve_set_window_composition_attribute() else {
            return false;
        };
        let mode = normalize_taskbar_appearance(raw_mode);
        let hwnds = all_taskbar_hwnds();
        if hwnds.is_empty() {
            return false;
        }
        let (accent_state, accent_flags, gradient_color) =
            taskbar_accent_policy_params(mode, dark);
        let mut applied_any = false;
        unsafe {
            for hwnd in hwnds {
                // Skip non-default styling on fully hidden taskbars; always allow "default" restore.
                if mode != "default" && !IsWindowVisible(hwnd).as_bool() {
                    continue;
                }
                let mut policy = AccentPolicy {
                    accent_state,
                    accent_flags,
                    gradient_color,
                    animation_id: 0,
                };
                let mut data = WindowCompositionAttribData {
                    attrib: WCA_ACCENT_POLICY,
                    pv_data: (&mut policy as *mut AccentPolicy).cast::<c_void>(),
                    cb_data: std::mem::size_of::<AccentPolicy>(),
                };
                if set_wca(hwnd, &mut data).as_bool() {
                    applied_any = true;
                }
            }
        }
        applied_any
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
    pub fn is_win11_xaml_taskbar() -> bool {
        false
    }
    pub fn primary_taskbar_edge() -> &'static str {
        "bottom"
    }
    #[allow(dead_code)]
    pub fn apply_taskbar_appearance(_mode: &str, _dark: bool) -> bool {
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
            xaml_taskbar: false,
            taskbar_edge: "bottom".into(),
            ok: true,
            message: Some("仅在 Windows 环境下支持任务栏联动".into()),
        };
    }
    let xaml_taskbar = platform::is_win11_xaml_taskbar();
    let taskbar_edge = platform::primary_taskbar_edge().to_string();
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
            xaml_taskbar,
            taskbar_edge,
            ok: true,
            message: None,
        },
        Err(msg) => TaskbarStatus {
            supported: true,
            managed,
            system_auto_hide: false,
            mode,
            xaml_taskbar,
            taskbar_edge,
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
    reset_work_area_guard();
    if !cfg!(windows) {
        return get_status(app_data_dir);
    }
    let mode = normalize_taskbar_mode(raw_mode);
    let xaml_taskbar = platform::is_win11_xaml_taskbar();
    let taskbar_edge = platform::primary_taskbar_edge().to_string();
    let desired_hide = mode != "off";
    let system_now = match platform::query_auto_hide() {
        Ok(v) => v,
        Err(msg) => {
            return TaskbarStatus {
                supported: true,
                managed: false,
                system_auto_hide: false,
                mode: "off".into(),
                xaml_taskbar,
                taskbar_edge,
                ok: false,
                message: Some(msg),
            };
        }
    };

    let mut guard = RESTORE_LOCK.lock_ok();
    if guard.is_none() {
        *guard = load_persisted_state(app_data_dir);
    }
    let current = guard.clone();
    let prev_originals = current
        .as_ref()
        .map(|s| s.original_work_areas.clone())
        .unwrap_or_default();
    let prev_original_auto_hide = current.as_ref().map(|s| s.original_auto_hide).unwrap_or(false);
    let prev_full_hidden = current
        .as_ref()
        .map(|s| s.taken_over && s.full_hidden)
        .unwrap_or(false);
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
                xaml_taskbar,
                taskbar_edge,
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
            if prev_full_hidden {
                // Keep the previous full-hide takeover intact: the unsupported auto-hide mode
                // never took effect, so re-hide the taskbar and keep the expanded work area.
                let _ = platform::set_taskbars_visible(false);
                let mut orig = prev_originals.clone();
                let _ = platform::expand_work_areas_for_hidden_taskbars(&mut orig);
                return TaskbarStatus {
                    supported: true,
                    managed: true,
                    system_auto_hide: verified,
                    mode: "full-hide".into(),
                    xaml_taskbar,
                    taskbar_edge,
                    ok: false,
                    message: Some(
                        "当前系统不支持顶部/侧边任务栏自动隐藏，已保持彻底隐藏模式".into(),
                    ),
                };
            }
            if desired_hide {
                *guard = None;
                save_persisted_state(app_data_dir, None);
            }
            return TaskbarStatus {
                supported: true,
                managed: guard.as_ref().map(|s| s.taken_over).unwrap_or(false),
                system_auto_hide: verified,
                mode: "off".into(),
                xaml_taskbar,
                taskbar_edge,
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
        xaml_taskbar,
        taskbar_edge,
        ok: true,
        message: None,
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn enforce_full_hide_if_needed() -> bool {
    if is_full_hide_suspended() {
        return false;
    }
    #[cfg(windows)]
    {
        if let Ok(mut guard) = RESTORE_LOCK.lock() {
            if let Some(ref mut st) = *guard {
                return platform::enforce_full_hide(&mut st.original_work_areas);
            }
        }
        false
    }
    #[cfg(not(windows))]
    {
        false
    }
}

/// Reserves physical screen-top work area for the standalone Top Status Bar (`topbar`) and
/// returns the anchored `base_top` physical Y coordinate so `compute_top_bar_rects_with_base`
/// never drifts downward on subsequent syncs.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn reserve_top_bar_work_area(
    app_data_dir: &Path,
    monitor: WorkAreaRect,
    bar_height_phys: i32,
) -> Option<i32> {
    #[cfg(windows)]
    {
        let mut guard = TOPBAR_RESERVE_LOCK.lock().ok()?;
        let existing = (*guard).or_else(|| load_topbar_reserve_state(app_data_dir));
        let rec = platform::apply_top_bar_reserve(monitor, existing, bar_height_phys)?;
        if *guard != Some(rec) {
            *guard = Some(rec);
            save_topbar_reserve_state(app_data_dir, Some(&rec));
        }
        Some(rec.base_top)
    }
    #[cfg(not(windows))]
    {
        let _ = (app_data_dir, monitor, bar_height_phys);
        None
    }
}

/// Returns the recorded `base_top` physical Y coordinate if this monitor currently has an active
/// top-bar work-area reservation owned by Lume Dock.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn top_bar_reserved_base_top_phys(monitor: WorkAreaRect) -> Option<i32> {
    let guard = TOPBAR_RESERVE_LOCK.lock().ok()?;
    let rec = (*guard)?;
    if rec.monitor == monitor {
        Some(rec.base_top)
    } else {
        None
    }
}

/// Releases any active screen-top work-area reservation made for the standalone Top Status Bar.
pub fn release_top_bar_work_area(app_data_dir: &Path) {
    #[cfg(windows)]
    {
        let mut guard = match TOPBAR_RESERVE_LOCK.lock() {
            Ok(g) => g,
            Err(_) => return,
        };
        let rec = (*guard).or_else(|| load_topbar_reserve_state(app_data_dir));
        if let Some(r) = rec {
            platform::release_top_bar_reserve(r);
        }
        *guard = None;
        save_topbar_reserve_state(app_data_dir, None);
    }
    #[cfg(not(windows))]
    {
        if let Ok(mut guard) = TOPBAR_RESERVE_LOCK.lock() {
            *guard = None;
        }
        save_topbar_reserve_state(app_data_dir, None);
    }
}

/// Applies zero-injection Acrylic / Blur / Clear material to the native Windows taskbar via
/// Win32 `SetWindowCompositionAttribute`, and cleanly restores native appearance when `"default"`.
pub fn set_taskbar_appearance(raw_mode: &str, dark: bool) -> TaskbarAppearanceResult {
    let mode = normalize_taskbar_appearance(raw_mode);
    if !cfg!(windows) {
        return TaskbarAppearanceResult {
            supported: false,
            mode: mode.to_string(),
            xaml_taskbar: false,
            ok: true,
            message: Some("仅在 Windows 环境下支持原生任务栏材质调节".into()),
        };
    }
    let xaml_taskbar = platform::is_win11_xaml_taskbar();
    if xaml_taskbar {
        // On Win11 22H2–26H2 XAML taskbars, external `SetWindowCompositionAttribute` cannot
        // pierce `Rectangle#BackgroundFill` and would fight third-party TranslucentTB every
        // 600ms. Clear enforcement and avoid writing WCA entirely while keeping the UI notice.
        if let Ok(mut guard) = TASKBAR_APPEARANCE_LOCK.lock() {
            *guard = None;
        }
        return TaskbarAppearanceResult {
            supported: true,
            mode: mode.to_string(),
            xaml_taskbar: true,
            ok: true,
            message: taskbar_appearance_compat_note(true, mode),
        };
    }
    if let Ok(mut guard) = TASKBAR_APPEARANCE_LOCK.lock() {
        if mode == "default" {
            *guard = None;
        } else {
            *guard = Some((mode.to_string(), dark));
        }
    }
    let applied = platform::apply_taskbar_appearance(mode, dark);
    let ok = applied || mode == "default";
    let message = if !ok {
        Some("未能更新系统任务栏材质（可能任务栏当前处于彻底隐藏状态）".into())
    } else {
        taskbar_appearance_compat_note(xaml_taskbar, mode)
    };
    TaskbarAppearanceResult {
        supported: true,
        mode: mode.to_string(),
        xaml_taskbar,
        ok,
        message,
    }
}

/// Periodically re-applies the active taskbar material when Explorer resets it (e.g. after Start
/// menu close or window maximize). No-op when mode is `"default"` or on Win11 XAML taskbars
/// (so we never fight or flicker TranslucentTB every 600ms).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn enforce_taskbar_appearance_if_needed() {
    if !cfg!(windows) {
        return;
    }
    let active = TASKBAR_APPEARANCE_LOCK
        .lock()
        .ok()
        .and_then(|g| g.clone());
    if let Some((mode, dark)) = active {
        if mode != "default" && !platform::is_win11_xaml_taskbar() {
            let _ = platform::apply_taskbar_appearance(&mode, dark);
        }
    }
}

/// Restores the user's original Windows taskbar visibility, appearance, auto-hide setting & work area
/// if Lume Dock had taken them over. Called during clean app shutdown and when turning sync off.
pub fn restore_if_taken_over(app_data_dir: &Path) {
    release_top_bar_work_area(app_data_dir);
    if !cfg!(windows) {
        return;
    }
    if let Ok(mut appearance) = TASKBAR_APPEARANCE_LOCK.lock() {
        if appearance.take().is_some() && !platform::is_win11_xaml_taskbar() {
            let _ = platform::apply_taskbar_appearance("default", true);
        }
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
        // Degenerate 0x0 hidden taskbar rect MUST NOT clear a 40px standalone Top Bar reservation.
        let work_topbar = WorkAreaRect { left: 0, top: 40, right: 1920, bottom: 1080 };
        let tb_zero = WorkAreaRect { left: 0, top: 0, right: 0, bottom: 0 };
        assert_eq!(
            compute_expanded_work_area_with_top_reserve(mon, work_topbar, tb_zero, Some(40)),
            None
        );
        // Even a top-positioned taskbar rect MUST NOT clear an active Top Bar reservation.
        let tb_top = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 40 };
        assert_eq!(
            compute_expanded_work_area_with_top_reserve(mon, work_topbar, tb_top, Some(40)),
            None
        );
    }

    #[test]
    fn top_bar_work_area_reserve_avoids_drift_and_restores_cleanly() {
        let mon = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1080 };
        let initial_work = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1032 };
        let (rec, next) = compute_top_bar_reserved_work_area(mon, initial_work, None, 40).unwrap();
        assert_eq!(rec.base_top, 0);
        assert_eq!(rec.reserved_height, 40);
        let reserved_work = next.unwrap();
        assert_eq!(reserved_work, WorkAreaRect { left: 0, top: 40, right: 1920, bottom: 1032 });

        let (rec2, next2) =
            compute_top_bar_reserved_work_area(mon, reserved_work, Some(rec), 40).unwrap();
        assert_eq!(rec2, rec);
        assert_eq!(next2, None);

        let full_bottom_work = WorkAreaRect { left: 0, top: 40, right: 1920, bottom: 1080 };
        assert_eq!(
            compute_top_bar_restored_work_area(full_bottom_work, rec),
            Some(WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1080 })
        );

        let top_tb_work = WorkAreaRect { left: 0, top: 48, right: 1920, bottom: 1080 };
        let (rec_tb, next_tb) =
            compute_top_bar_reserved_work_area(mon, top_tb_work, None, 32).unwrap();
        assert_eq!(rec_tb.base_top, 48);
        assert_eq!(next_tb, Some(WorkAreaRect { left: 0, top: 80, right: 1920, bottom: 1080 }));
        assert_eq!(
            compute_top_bar_restored_work_area(next_tb.unwrap(), rec_tb),
            Some(top_tb_work)
        );
    }

    #[test]
    fn taskbar_appearance_normalizer_and_accent_params_stay_strict() {
        assert_eq!(normalize_taskbar_appearance("acrylic"), "acrylic");
        assert_eq!(normalize_taskbar_appearance("BLUR"), "blur");
        assert_eq!(normalize_taskbar_appearance("transparent"), "clear");
        assert_eq!(normalize_taskbar_appearance("clear"), "clear");
        assert_eq!(normalize_taskbar_appearance("bogus"), "default");

        let (st_def, fl_def, col_def) = taskbar_accent_policy_params("default", true);
        assert_eq!((st_def, fl_def, col_def), (0, 0, 0));

        let (st_acr_d, fl_acr_d, col_acr_d) = taskbar_accent_policy_params("acrylic", true);
        let (st_acr_l, fl_acr_l, col_acr_l) = taskbar_accent_policy_params("acrylic", false);
        assert_eq!(st_acr_d, 4);
        assert_eq!(st_acr_l, 4);
        assert_eq!(fl_acr_d, 2);
        assert_eq!(fl_acr_l, 2);
        assert_ne!(col_acr_d, col_acr_l);

        let (st_blur, _, _) = taskbar_accent_policy_params("blur", true);
        assert_eq!(st_blur, 3);
        let (st_clr, _, col_clr) = taskbar_accent_policy_params("clear", true);
        assert_eq!(st_clr, 2);
        assert_eq!(col_clr, 0x01000000);

        assert!(taskbar_appearance_compat_note(false, "clear").is_none());
        assert!(taskbar_appearance_compat_note(true, "default").is_none());
        let xaml_note = taskbar_appearance_compat_note(true, "clear").expect("xaml note");
        assert!(xaml_note.contains("XAML") && xaml_note.contains("TranslucentTB"));
    }

    #[test]
    fn nudge_filter_skips_chromium_edge_and_guard_stops_workarea_oscillation() {
        let mon = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1080 };
        let max_rc = WorkAreaRect { left: -8, top: -8, right: 1928, bottom: 1040 };
        let ws_caption = 0x00C0_0000u32;
        assert!(!should_nudge_maximized_window("Chrome_WidgetWin_1", ws_caption, max_rc, mon, 0, 40));
        assert!(!should_nudge_maximized_window("Chrome_WidgetWin_0", ws_caption, max_rc, mon, 0, 40));
        assert!(should_nudge_maximized_window("CabinetWClass", ws_caption, max_rc, mon, 0, 40));
        assert!(!should_nudge_maximized_window("CabinetWClass", 0, mon, mon, 0, 40));

        let mut g = WorkAreaExpandGuard::default();
        assert!(g.can_attempt(mon, 1000));
        g.record(mon, 1000, true);
        assert!(g.can_attempt(mon, 1500));
        // Explorer snaps rcWork back within 5s -> treated as bounce -> 4s backoff!
        g.record(mon, 1500, true);
        assert!(!g.can_attempt(mon, 2000));
        assert!(g.can_attempt(mon, 5600));
        // Repeated failures halt the loop until manual reset.
        g.record(mon, 5600, false);
        assert!(!g.can_attempt(mon, 10_000));
        g.record(mon, 21_000, false);
        assert!(!g.can_attempt(mon, 999_999));
        g.reset();
        assert!(g.can_attempt(mon, 1_000_000));
    }

    #[test]
    fn full_hide_suspend_guard_nests_and_restores_cleanly() {
        assert!(!is_full_hide_suspended());
        {
            let _outer = suspend_full_hide_guard();
            assert!(is_full_hide_suspended());
            {
                let _inner = suspend_full_hide_guard();
                assert!(is_full_hide_suspended());
            }
            assert!(is_full_hide_suspended());
        }
        assert!(!is_full_hide_suspended());
    }

    #[test]
    fn detect_taskbar_edge_identifies_all_four_edges_and_rejects_collapsed() {
        let mon = WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 1080 };
        assert_eq!(
            detect_taskbar_edge(mon, WorkAreaRect { left: 0, top: 1032, right: 1920, bottom: 1080 }),
            "bottom"
        );
        assert_eq!(
            detect_taskbar_edge(mon, WorkAreaRect { left: 0, top: 0, right: 1920, bottom: 48 }),
            "top"
        );
        assert_eq!(
            detect_taskbar_edge(mon, WorkAreaRect { left: 0, top: 0, right: 64, bottom: 1080 }),
            "left"
        );
        assert_eq!(
            detect_taskbar_edge(mon, WorkAreaRect { left: 1856, top: 0, right: 1920, bottom: 1080 }),
            "right"
        );
        // Collapsed 0x0 hidden taskbar falls back safely to "bottom".
        assert_eq!(
            detect_taskbar_edge(mon, WorkAreaRect { left: 0, top: 0, right: 0, bottom: 0 }),
            "bottom"
        );
    }
}
