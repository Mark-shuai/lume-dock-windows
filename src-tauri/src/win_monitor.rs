use crate::state::{
    compute_dock_bounds, select_display, AutoHidePolicy, DisplayInfo, DisplaySnapshot, MutexExt,
    Point, Rect, RuntimeState,
};
#[cfg(windows)]
use crate::state::{
    compute_dock_visual_rect, select_display_by_phys, should_ignore_cursor_events,
};
use crate::win_events::WindowEventSignal;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
#[cfg(not(windows))]
use tauri::{LogicalPosition, LogicalSize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

/// Computes the adaptive sleep interval for the background monitor loop:
/// - `400ms` while power-paused (locked/suspended) or Boss-Key hidden;
/// - `45ms` (22Hz) during active interaction or within 2s of cursor/window activity;
/// - `140ms` (~7Hz) on a quiet, stationary desktop to cut laptop idle wakeups by ~68%.
pub fn compute_monitor_sleep_ms(
    paused: bool,
    boss_hidden: bool,
    active_interaction: bool,
    idle_ms: u64,
) -> u64 {
    if paused || boss_hidden {
        return 400;
    }
    if active_interaction || idle_ms < 2000 {
        return 45;
    }
    140
}

#[cfg_attr(not(windows), allow(dead_code))]
/// How long the pointer must rest on the hidden screen edge before the dock peeks out.
const IMMERSIVE_PEEK_DWELL_MS: u64 = 120;

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Determines whether a foreground window's geometry and Win32 styles represent a true fullscreen
/// application (including games, borderless media players, and Chromium / Microsoft Edge F11 or
/// HTML5 video fullscreen — even when Chromium retains `WS_CAPTION` or `WS_MAXIMIZE` bits) while
/// strictly rejecting normal maximized windows.
pub fn is_fullscreen_window_geometry(
    win_rc: Rect,
    vis_rc: Rect,
    mon_rc: Rect,
    work_rc: Rect,
    style: u32,
    is_zoomed: bool,
) -> bool {
    const WS_CAPTION_BITS: u32 = 0x00C0_0000;
    let vis_covers_mon = vis_rc.x <= mon_rc.x + 2
        && vis_rc.y <= mon_rc.y + 2
        && vis_rc.x + vis_rc.width >= mon_rc.x + mon_rc.width - 2
        && vis_rc.y + vis_rc.height >= mon_rc.y + mon_rc.height - 2;
    if !vis_covers_mon {
        return false;
    }
    let no_caption = (style & WS_CAPTION_BITS) == 0;
    let work_has_inset = (work_rc.y - mon_rc.y) >= 16
        || ((mon_rc.y + mon_rc.height) - (work_rc.y + work_rc.height)) >= 16
        || (work_rc.x - mon_rc.x) >= 16
        || ((mon_rc.x + mon_rc.width) - (work_rc.x + work_rc.width)) >= 16;
    if no_caption {
        // Borderless fullscreen games/video (`!is_zoomed`) or Chromium F11 breaking past a
        // reserved taskbar/top-bar (`work_has_inset`). Normal maximized custom-chrome desktop
        // apps (QQNT, WeChat, Steam, Discord, Spotify, Electron) when the taskbar is hidden
        // have `is_zoomed == true` and `!work_has_inset` — they are NOT fullscreen games and
        // must still allow macOS-style edge-peek!
        return !is_zoomed || work_has_inset;
    }
    // Normal Win10/11 maximized windows carry an invisible ~7-8px resize border overflowing outside
    // rcMonitor (`win_rc.x <= mon_rc.x - 4` and `win_rc.y <= mon_rc.y - 4`), whereas true F11 /
    // borderless-with-caption fullscreen windows snap flush to rcMonitor.
    let flush_to_monitor = win_rc.x >= mon_rc.x - 3
        && win_rc.y >= mon_rc.y - 3
        && win_rc.x <= mon_rc.x + 2
        && win_rc.y <= mon_rc.y + 2
        && win_rc.x + win_rc.width >= mon_rc.x + mon_rc.width - 2
        && win_rc.x + win_rc.width <= mon_rc.x + mon_rc.width + 3
        && win_rc.y + win_rc.height >= mon_rc.y + mon_rc.height - 2
        && win_rc.y + win_rc.height <= mon_rc.y + mon_rc.height + 3;
    if !is_zoomed {
        return flush_to_monitor;
    }
    // Chromium / Edge entering F11 from a maximized state can briefly or persistently report
    // IsZoomed == true while breaking past the reserved top bar / taskbar work area to cover the
    // full physical monitor flush with no invisible maximized border overflow.
    work_has_inset && flush_to_monitor
}

/// Detects a maximized foreground window that fills the display work area. On Windows this is
/// the everyday "fullscreen" look for browsers/apps (especially when the native taskbar sits on
/// top as a menu bar), so the Dock auto-hides to its docked screen edge like macOS fullscreen.
pub fn is_maximized_covering_work_area(
    _win_rc: Rect,
    vis_rc: Rect,
    mon_rc: Rect,
    work_rc: Rect,
    is_zoomed: bool,
) -> bool {
    if !is_zoomed {
        return false;
    }
    let covers_work = vis_rc.x <= work_rc.x + 2
        && vis_rc.y <= work_rc.y + 2
        && vis_rc.x + vis_rc.width >= work_rc.x + work_rc.width - 2
        && vis_rc.y + vis_rc.height >= work_rc.y + work_rc.height - 2;
    let covers_mon_x = vis_rc.x <= mon_rc.x + 2
        && vis_rc.x + vis_rc.width >= mon_rc.x + mon_rc.width - 2;
    covers_work && covers_mon_x
}

/// Identifies transparent desktop pets, screen overlays, click-through HUDs, or user-excluded
/// apps that must NEVER trigger Fullscreen Auto-Hide or Smart Window Dodge.
pub fn is_transparent_overlay_or_pet(
    ex_style: u32,
    layered_transparent: bool,
    class_name: &str,
    title: &str,
    exe_path: &str,
    user_excludes: &[String],
) -> bool {
    const EX_TRANSPARENT: u32 = 0x0000_0020;
    if (ex_style & EX_TRANSPARENT) != 0 || layered_transparent {
        return true;
    }
    let norm_exe = exe_path.replace('/', "\\").to_ascii_lowercase();
    let base = norm_exe.rsplit('\\').next().unwrap_or("").trim();
    let stem = base.strip_suffix(".exe").unwrap_or(base);
    let title_low = title.trim().to_ascii_lowercase();
    let cls_low = class_name.trim().to_ascii_lowercase();

    // Known desktop pet / companion / wallpaper overlay apps (including Unity transparent pets
    // such as CharaRoom / 角色屋 桌面伙伴 Demo, DesktopMate, VPet, Live2DViewerEX, Wallpaper Engine).
    const BUILTIN_OVERLAY_TOKENS: &[&str] = &[
        "desktopmate",
        "vpet",
        "chararoom",
        "角色屋",
        "桌面伙伴",
        "桌宠",
        "deskpet",
        "desktoppet",
        "mateengine",
        "screenmate",
        "live2dviewerex",
        "bongocat",
        "bongo cat",
        "wallpaper32",
        "wallpaper64",
        "lively",
        "translucenttb",
        "rainmeter",
        "petwidget",
        "shimeji",
    ];
    for token in BUILTIN_OVERLAY_TOKENS {
        if (!stem.is_empty() && stem.contains(token))
            || (!title_low.is_empty() && title_low.contains(token))
            || (!cls_low.is_empty() && cls_low.contains(token))
        {
            return true;
        }
    }

    for raw in user_excludes {
        let entry = raw.trim().to_ascii_lowercase();
        if entry.is_empty() {
            continue;
        }
        let entry_stem = entry.strip_suffix(".exe").unwrap_or(&entry);
        if (!base.is_empty() && (base == entry || stem == entry_stem))
            || (entry_stem.chars().count() >= 2
                && ((!stem.is_empty() && stem.contains(entry_stem))
                    || (!title_low.is_empty() && title_low.contains(entry_stem))))
        {
            return true;
        }
    }
    false
}

/// Foreground & pointer signals indicating a fullscreen game or active mouse drag
/// should prevent screen-edge hover from popping out the Dock.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct EdgePeekGuard {
    /// Foreground window strictly fills the monitor (exclusive/borderless fullscreen game or F11 video).
    pub strict_fullscreen: bool,
    /// Windows shell reports D3D fullscreen or busy presentation mode (`SHQueryUserNotificationState`).
    pub d3d_fullscreen: bool,
    /// OS cursor is currently hidden by a 3D/FPS/TPS game (`GetCursorInfo` lacks `CURSOR_SHOWING`).
    pub cursor_hidden: bool,
    /// Cursor is confined by a game via `ClipCursor` to a sub-region of the virtual screen.
    pub cursor_clipped: bool,
    /// User is actively holding a mouse button (camera pan/aim drag, scrollbar drag, selection).
    pub mouse_button_down: bool,
}

/// Maps a physical Win32 cursor point into the containing monitor's DIP coordinates using
/// `.floor()` + clamping into `[bounds.origin, bounds.origin + bounds.size - 1]`.
/// Prevents 200%/175%/250% DPI rounding (e.g. `2159 / 2.0 = 1079.5 -> 1080`) from pushing
/// bottom/right screen-edge hits outside `display.bounds` and breaking edge-reveal.
pub fn map_phys_cursor_to_dip(pt: crate::state::Point, displays: &[DisplayInfo]) -> crate::state::Point {
    if let Some(disp) = displays.iter().find(|d| {
        d.bounds_phys
            .map(|bp| {
                pt.x >= bp.x
                    && pt.x < bp.x + bp.width
                    && pt.y >= bp.y
                    && pt.y < bp.y + bp.height
            })
            .unwrap_or(false)
    }) {
        let bp = disp.bounds_phys.unwrap();
        let sf = disp.scale_factor.max(0.5);
        let rel_x = ((pt.x - bp.x) as f64 / sf).floor() as i32;
        let rel_y = ((pt.y - bp.y) as f64 / sf).floor() as i32;
        let max_x = disp.bounds.x + disp.bounds.width.saturating_sub(1);
        let max_y = disp.bounds.y + disp.bounds.height.saturating_sub(1);
        return crate::state::Point {
            x: (disp.bounds.x + rel_x).clamp(disp.bounds.x, max_x),
            y: (disp.bounds.y + rel_y).clamp(disp.bounds.y, max_y),
        };
    }
    let sf = displays.first().map(|d| d.scale_factor).unwrap_or(1.0).max(0.5);
    crate::state::Point {
        x: (pt.x as f64 / sf).floor() as i32,
        y: (pt.y as f64 / sf).floor() as i32,
    }
}

/// Evaluates whether a DPI-aware `GetClipCursor` rect represents active game cursor confinement
/// rather than normal desktop / multi-monitor behavior.
pub fn is_cursor_rect_actively_clipped(
    clip: Rect,
    active_mon: Option<Rect>,
    virtual_screen: Rect,
    strict_fullscreen: bool,
) -> bool {
    if virtual_screen.width <= 0
        || virtual_screen.height <= 0
        || clip.width <= 0
        || clip.height <= 0
    {
        return false;
    }
    if clip.width >= virtual_screen.width - 16 && clip.height >= virtual_screen.height - 16 {
        return false;
    }
    if let Some(mon) = active_mon {
        if clip.width < mon.width - 16 || clip.height < mon.height - 16 {
            return true;
        }
        return strict_fullscreen
            && clip.width <= mon.width + 8
            && clip.height <= mon.height + 8;
    }
    strict_fullscreen
}

/// Returns true when touching the screen edge must NOT pop out the Dock.
/// - Strict fullscreen games, D3D exclusive fullscreen, and hidden 3D game cursors suppress edge-peek.
/// - Active game cursor confinement and held mouse drags suppress revealing a hidden Dock
///   without yanking away a Dock the user is already interacting with.
pub fn should_suppress_edge_peek(guard: EdgePeekGuard, dock_currently_visible: bool) -> bool {
    if guard.strict_fullscreen || guard.d3d_fullscreen || guard.cursor_hidden {
        return true;
    }
    if !dock_currently_visible && (guard.cursor_clipped || guard.mouse_button_down) {
        return true;
    }
    false
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::collections::HashMap;
    use std::sync::{OnceLock, RwLock};
    use windows::Win32::Foundation::{BOOL, COLORREF, HWND, LPARAM, POINT, RECT};
    use std::sync::atomic::{AtomicU32, Ordering};
    static MAIN_THREAD_ID: AtomicU32 = AtomicU32::new(0);
    static HWND_CACHE: OnceLock<RwLock<HashMap<String, isize>>> = OnceLock::new();

    pub fn remember_main_thread() {
        MAIN_THREAD_ID.store(unsafe { windows::Win32::System::Threading::GetCurrentThreadId() }, Ordering::SeqCst);
    }

    pub fn register_window_hwnd(win: &WebviewWindow) {
        if let Ok(raw) = win.hwnd() {
            let map = HWND_CACHE.get_or_init(|| RwLock::new(HashMap::new()));
            if let Ok(mut g) = map.write() {
                g.insert(win.label().to_string(), raw.0 as isize);
            }
        }
    }

    pub fn unregister_window_hwnd(label: &str) {
        if let Some(map) = HWND_CACHE.get() {
            if let Ok(mut g) = map.write() {
                g.remove(label);
            }
        }
    }

    /// Returns the window's Win32 `HWND` from the lock-free-friendly cache without dispatching
    /// across threads into tao's main UI event loop. Falls back to `win.hwnd()` once if uncached.
    pub fn cached_hwnd(win: &WebviewWindow) -> Option<HWND> {
        let label = win.label();
        let map = HWND_CACHE.get_or_init(|| RwLock::new(HashMap::new()));
        if let Ok(g) = map.read() {
            if let Some(&raw) = g.get(label) {
                let h = HWND(raw as *mut std::ffi::c_void);
                if !h.0.is_null() && unsafe { IsWindow(h).as_bool() } {
                    return Some(h);
                }
            }
        }
        let raw = win.hwnd().ok()?;
        let h = HWND(raw.0 as *mut std::ffi::c_void);
        if !h.0.is_null() {
            if let Ok(mut g) = map.write() {
                g.insert(label.to_string(), raw.0 as isize);
            }
            Some(h)
        } else {
            None
        }
    }

    /// Direct Win32 kernel visibility check (`IsWindowVisible`) that NEVER sends a blocking
    /// synchronous request to the main UI thread (eliminates background-monitor UI stalls).
    pub fn is_window_visible_fast(win: &WebviewWindow) -> bool {
        if let Some(hwnd) = cached_hwnd(win) {
            return unsafe { IsWindowVisible(hwnd).as_bool() };
        }
        false
    }
    use windows::Win32::Graphics::Dwm::{
        DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
    };
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, MonitorFromPoint, MonitorFromWindow, HDC, HMONITOR,
        MONITORINFOEXW, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::UI::HiDpi::{
        GetDpiForMonitor, SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
        MDT_EFFECTIVE_DPI,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, VK_LBUTTON, VK_MBUTTON, VK_RBUTTON, VK_SHIFT,
    };
    use windows::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetClipCursor, GetCursorInfo, GetCursorPos,
        GetForegroundWindow, GetLayeredWindowAttributes, GetSystemMetrics, GetWindowLongW,
        GetWindowRect, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId,
        IsHungAppWindow, IsIconic, IsWindow, IsWindowVisible, IsZoomed, CURSORINFO,
        CURSOR_SHOWING, GWL_EXSTYLE, GWL_STYLE, LAYERED_WINDOW_ATTRIBUTES_FLAGS, LWA_ALPHA,
        LWA_COLORKEY, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, WS_EX_APPWINDOW, WS_EX_LAYERED,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
    };

    pub fn enumerate_displays() -> Vec<DisplayInfo> {
        struct Ctx {
            list: Vec<DisplayInfo>,
        }
        unsafe extern "system" fn cb(
            hmon: HMONITOR,
            _hdc: HDC,
            _rc: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            let mut info = MONITORINFOEXW::default();
            info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
            if GetMonitorInfoW(hmon, &mut info.monitorInfo as *mut _).as_bool() {
                let mut dpi_x = 96u32;
                let mut dpi_y = 96u32;
                let sf = if GetDpiForMonitor(hmon, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y).is_ok()
                    && dpi_x >= 48
                {
                    dpi_x as f64 / 96.0
                } else {
                    1.0
                };
                let to_dip = |v: i32| (v as f64 / sf).round() as i32;
                let mr = info.monitorInfo.rcMonitor;
                let wr = info.monitorInfo.rcWork;
                let primary = (info.monitorInfo.dwFlags & 1) != 0;
                let id = (hmon.0 as isize).to_string();
                let idx = ctx.list.len() + 1;
                let w_dip = to_dip(mr.right - mr.left);
                let h_dip = to_dip(mr.bottom - mr.top);
                let phys_w = (mr.right - mr.left).max(1);
                let phys_h = (mr.bottom - mr.top).max(1);
                let scale_pct = (sf * 100.0).round() as i32;
                let label = if primary {
                    format!("主显示器 ({phys_w}×{phys_h} · {scale_pct}%)")
                } else {
                    format!("显示器 {idx} ({phys_w}×{phys_h} · {scale_pct}%)")
                };
                ctx.list.push(DisplayInfo {
                    key: format!("id:{id}"),
                    id,
                    label,
                    primary,
                    scale_factor: sf,
                    bounds: Rect {
                        x: to_dip(mr.left),
                        y: to_dip(mr.top),
                        width: w_dip,
                        height: h_dip,
                    },
                    work_area: Rect {
                        x: to_dip(wr.left),
                        y: to_dip(wr.top),
                        width: to_dip(wr.right - wr.left),
                        height: to_dip(wr.bottom - wr.top),
                    },
                    bounds_phys: Some(Rect {
                        x: mr.left,
                        y: mr.top,
                        width: mr.right - mr.left,
                        height: mr.bottom - mr.top,
                    }),
                    work_phys: Some(Rect {
                        x: wr.left,
                        y: wr.top,
                        width: wr.right - wr.left,
                        height: wr.bottom - wr.top,
                    }),
                });
            }
            BOOL(1)
        }
        let mut ctx = Ctx { list: Vec::new() };
        unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let _ = EnumDisplayMonitors(
                HDC::default(),
                None,
                Some(cb),
                LPARAM(&mut ctx as *mut Ctx as isize),
            );
            if !prev.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev);
            }
        }
        ctx.list.sort_by(|a, b| b.primary.cmp(&a.primary).then_with(|| a.bounds.x.cmp(&b.bounds.x)));
        ctx.list
    }

    pub fn cursor_dip_point(displays: &[DisplayInfo]) -> Option<Point> {
        unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut pt = POINT::default();
            let ok = GetCursorPos(&mut pt).is_ok();
            if !prev.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev);
            }
            if !ok {
                return None;
            }
            Some(map_phys_cursor_to_dip(Point { x: pt.x, y: pt.y }, displays))
        }
    }

    fn is_shell_class(cls: &str) -> bool {
        matches!(
            cls,
            "Progman"
                | "WorkerW"
                | "Shell_TrayWnd"
                | "Shell_SecondaryTrayWnd"
                | "Shell_InputSwitchTopLevelWindow"
                | "NotifyIconOverflowWindow"
        )
    }

    fn is_cloaked(hwnd: HWND) -> bool {
        unsafe {
            let mut cloaked = 0u32;
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                &mut cloaked as *mut u32 as *mut _,
                std::mem::size_of::<u32>() as u32,
            )
            .is_ok()
                && cloaked != 0
        }
    }

    fn visual_rect(hwnd: HWND) -> Option<RECT> {
        unsafe {
            let mut rc = RECT::default();
            if DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS,
                &mut rc as *mut RECT as *mut _,
                std::mem::size_of::<RECT>() as u32,
            )
            .is_ok()
            {
                return Some(rc);
            }
            if GetWindowRect(hwnd, &mut rc).is_ok() {
                return Some(rc);
            }
            None
        }
    }

    pub struct ProbeOutcome {
        pub own: bool,
        pub fullscreen: bool,
        pub occluded: bool,
        /// Maximized (or fullscreen) foreground window covering the target display work area.
        pub covering: bool,
    }

    unsafe fn is_layered_transparent(hwnd: HWND, ex: u32) -> bool {
        if (ex & WS_EX_TRANSPARENT.0) != 0 {
            return true;
        }
        if (ex & WS_EX_LAYERED.0) == 0 {
            return false;
        }
        let mut cr_key = COLORREF(0);
        let mut alpha = 255u8;
        let mut flags = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0);
        if GetLayeredWindowAttributes(
            hwnd,
            Some(&mut cr_key),
            Some(&mut alpha),
            Some(&mut flags),
        )
        .is_err()
        {
            // Layered windows painted via UpdateLayeredWindow (per-pixel alpha desktop pets /
            // Live2D / WPF overlays) make GetLayeredWindowAttributes return FALSE.
            return true;
        }
        if (flags.0 & LWA_COLORKEY.0) != 0 {
            return true;
        }
        (flags.0 & LWA_ALPHA.0) != 0 && alpha < 250
    }

    unsafe fn read_short_window_title(hwnd: HWND) -> String {
        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len as usize).min(128) + 2];
        let got = GetWindowTextW(hwnd, &mut buf);
        String::from_utf16_lossy(&buf[..got.max(0) as usize])
    }

    unsafe fn is_window_overlay_or_pet(hwnd: HWND, cls: &str, user_excludes: &[String]) -> bool {
        if IsHungAppWindow(hwnd).as_bool() {
            return false;
        }
        let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
        let layered_tp = is_layered_transparent(hwnd, ex);
        if (ex & WS_EX_TRANSPARENT.0) != 0 || layered_tp {
            return true;
        }
        let title = read_short_window_title(hwnd);
        let exe = crate::win_windows::query_process_exe_key_for_hwnd(hwnd.0 as usize)
            .unwrap_or_default();
        is_transparent_overlay_or_pet(ex, layered_tp, cls, &title, &exe, user_excludes)
    }

    pub fn probe_foreground_and_dodge(
        own_pid: u32,
        target_phys_pt: Point,
        dock_phys_rect: Option<RECT>,
        user_excludes: &[String],
    ) -> ProbeOutcome {
        unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut own = false;
            let mut fullscreen = false;
            let mut covering = false;
            let fg = GetForegroundWindow();
            let target_mon = MonitorFromPoint(
                POINT {
                    x: target_phys_pt.x,
                    y: target_phys_pt.y,
                },
                MONITOR_DEFAULTTONEAREST,
            );
            if !fg.0.is_null() {
                let mut pid = 0u32;
                GetWindowThreadProcessId(fg, Some(&mut pid));
                if pid == own_pid {
                    own = true;
                } else {
                    let mut cls_buf = [0u16; 256];
                    let len = GetClassNameW(fg, &mut cls_buf);
                    let cls = String::from_utf16_lossy(&cls_buf[..len.max(0) as usize]);
                    if !is_shell_class(&cls) {
                        let mut rc = RECT::default();
                        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
                        let mut minfo = MONITORINFOEXW::default();
                        minfo.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
                        if GetWindowRect(fg, &mut rc).is_ok()
                            && GetMonitorInfoW(fg_mon, &mut minfo.monitorInfo as *mut _).as_bool()
                        {
                            let style = GetWindowLongW(fg, GWL_STYLE) as u32;
                            let maximized = IsZoomed(fg).as_bool();
                            let mon = minfo.monitorInfo.rcMonitor;
                            let work = minfo.monitorInfo.rcWork;
                            let vis = visual_rect(fg).unwrap_or(rc);
                            let to_rect = |r: RECT| Rect {
                                x: r.left,
                                y: r.top,
                                width: r.right - r.left,
                                height: r.bottom - r.top,
                            };
                            if fg_mon == target_mon {
                                let win_rect = to_rect(rc);
                                let vis_rect = to_rect(vis);
                                let mon_rect = to_rect(mon);
                                let work_rect = to_rect(work);
                                let fs_geom = is_fullscreen_window_geometry(
                                    win_rect,
                                    vis_rect,
                                    mon_rect,
                                    work_rect,
                                    style,
                                    maximized,
                                );
                                let cover_geom = is_maximized_covering_work_area(
                                    win_rect,
                                    vis_rect,
                                    mon_rect,
                                    work_rect,
                                    maximized,
                                );
                                if (fs_geom || cover_geom)
                                    && !is_window_overlay_or_pet(fg, &cls, user_excludes)
                                {
                                    fullscreen = fs_geom;
                                    covering = fs_geom || cover_geom;
                                }
                            }
                        }
                    }
                }
            }

            let mut occluded = false;
            if let Some(dock_rc) = dock_phys_rect {
                struct Ctx<'a> {
                    own_pid: u32,
                    dock_rc: RECT,
                    user_excludes: &'a [String],
                    occluded: bool,
                }
                unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
                    let ctx = &mut *(lparam.0 as *mut Ctx<'_>);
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
                    let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                    if (ex & WS_EX_TOOLWINDOW.0) != 0 && (ex & WS_EX_APPWINDOW.0) == 0 {
                        return BOOL(1);
                    }
                    if (ex & WS_EX_NOACTIVATE.0) != 0 || (ex & WS_EX_TRANSPARENT.0) != 0 {
                        return BOOL(1);
                    }
                    if is_layered_transparent(hwnd, ex) {
                        return BOOL(1);
                    }
                    let mut cls_buf = [0u16; 256];
                    let len = GetClassNameW(hwnd, &mut cls_buf);
                    let cls = String::from_utf16_lossy(&cls_buf[..len.max(0) as usize]);
                    if is_shell_class(&cls) || is_cloaked(hwnd) {
                        return BOOL(1);
                    }
                    if let Some(w) = visual_rect(hwnd) {
                        if (w.right - w.left) >= 40
                            && (w.bottom - w.top) >= 40
                            && w.left < ctx.dock_rc.right
                            && w.right > ctx.dock_rc.left
                            && w.top < ctx.dock_rc.bottom
                            && w.bottom > ctx.dock_rc.top
                        {
                            if is_window_overlay_or_pet(hwnd, &cls, ctx.user_excludes) {
                                return BOOL(1);
                            }
                            ctx.occluded = true;
                            return BOOL(0);
                        }
                    }
                    BOOL(1)
                }
                let mut ctx = Ctx {
                    own_pid,
                    dock_rc,
                    user_excludes,
                    occluded: false,
                };
                let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
                occluded = ctx.occluded;
            }

            if !prev.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev);
            }
            ProbeOutcome {
                own,
                fullscreen,
                occluded,
                covering,
            }
        }
    }

    pub fn cursor_phys_point() -> Option<(i32, i32)> {
        unsafe {
            let mut pt = POINT::default();
            if GetCursorPos(&mut pt).is_ok() {
                Some((pt.x, pt.y))
            } else {
                None
            }
        }
    }

    pub fn is_left_mouse_down() -> bool {
        unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 }
    }

    pub fn is_shift_down() -> bool {
        unsafe { (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0 }
    }

    pub fn foreground_drag_hwnd(own_pid: u32) -> Option<usize> {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() || !IsWindowVisible(fg).as_bool() || IsIconic(fg).as_bool() {
                return None;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut pid));
            if pid == 0 || pid == own_pid {
                return None;
            }
            let mut cls_buf = [0u16; 64];
            let clen = GetClassNameW(fg, &mut cls_buf) as usize;
            let cls = String::from_utf16_lossy(&cls_buf[..clen]);
            if matches!(cls.as_str(), "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd") {
                return None;
            }
            Some(fg.0 as usize)
        }
    }

    pub fn is_any_mouse_button_down() -> bool {
        unsafe {
            (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0
                || (GetAsyncKeyState(VK_RBUTTON.0 as i32) as u16 & 0x8000) != 0
                || (GetAsyncKeyState(VK_MBUTTON.0 as i32) as u16 & 0x8000) != 0
        }
    }

    /// Probes live Windows gaming/pointer state (true D3D exclusive fullscreen notification state,
    /// hidden 3D camera cursor, DPI-aware `ClipCursor` confinement, and held mouse buttons).
    /// Deliberately excludes `QUNS_BUSY` so Focus Assist / Presentation Mode / Wallpaper Engine /
    /// normal maximized windows never lock out screen-edge Dock reveal.
    pub fn query_game_pointer_guard(strict_fullscreen: bool) -> EdgePeekGuard {
        let d3d_fullscreen = unsafe {
            SHQueryUserNotificationState()
                .map(|st| st == QUNS_RUNNING_D3D_FULL_SCREEN)
                .unwrap_or(false)
        };
        let cursor_hidden = unsafe {
            let mut ci = CURSORINFO {
                cbSize: std::mem::size_of::<CURSORINFO>() as u32,
                ..Default::default()
            };
            GetCursorInfo(&mut ci).is_ok() && (ci.flags.0 & CURSOR_SHOWING.0) == 0
        };
        let cursor_clipped = unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut clip = RECT::default();
            let clipped = if GetClipCursor(&mut clip).is_ok() {
                let virt_w = GetSystemMetrics(SM_CXVIRTUALSCREEN);
                let virt_h = GetSystemMetrics(SM_CYVIRTUALSCREEN);
                let mut cur_pt = POINT::default();
                let active_mon = if GetCursorPos(&mut cur_pt).is_ok() {
                    let hmon = MonitorFromPoint(cur_pt, MONITOR_DEFAULTTONEAREST);
                    let mut minfo = MONITORINFOEXW::default();
                    minfo.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;
                    if GetMonitorInfoW(hmon, &mut minfo.monitorInfo as *mut _).as_bool() {
                        let m = minfo.monitorInfo.rcMonitor;
                        Some(Rect {
                            x: m.left,
                            y: m.top,
                            width: m.right - m.left,
                            height: m.bottom - m.top,
                        })
                    } else {
                        None
                    }
                } else {
                    None
                };
                is_cursor_rect_actively_clipped(
                    Rect {
                        x: clip.left,
                        y: clip.top,
                        width: clip.right - clip.left,
                        height: clip.bottom - clip.top,
                    },
                    active_mon,
                    Rect {
                        x: 0,
                        y: 0,
                        width: virt_w,
                        height: virt_h,
                    },
                    strict_fullscreen,
                )
            } else {
                false
            };
            if !prev.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev);
            }
            clipped
        };
        EdgePeekGuard {
            strict_fullscreen,
            d3d_fullscreen,
            cursor_hidden,
            cursor_clipped,
            mouse_button_down: is_any_mouse_button_down(),
        }
    }

    /// Toggles only `WS_EX_TRANSPARENT | WS_EX_LAYERED` on `GWL_EXSTYLE` directly
    /// without invoking tao's `apply_diff()` or `SWP_FRAMECHANGED` (avoiding DWM frame teardown
    /// over maximized Chromium/Edge windows while keeping click-through instantaneous).
    pub fn set_click_through_exstyle(win: &WebviewWindow, ignore: bool) -> bool {
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowLongW, SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE,
            SWP_NOSIZE, SWP_NOZORDER, WS_EX_LAYERED, WS_EX_TRANSPARENT,
        };
        let Some(hwnd) = cached_hwnd(win) else {
            return false;
        };
        let mask = (WS_EX_TRANSPARENT.0 | WS_EX_LAYERED.0) as i32;
        unsafe {
            let cur = GetWindowLongW(hwnd, GWL_EXSTYLE);
            let next = if ignore { cur | mask } else { cur & !mask };
            if next != cur {
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, next);
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    0,
                    0,
                    0,
                    0,
                    SWP_ASYNCWINDOWPOS
                        | SWP_NOZORDER
                        | SWP_NOMOVE
                        | SWP_NOSIZE
                        | SWP_NOACTIVATE,
                );
            }
        }
        true
    }

    static DOCK_Z_ORDER: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0);

    pub fn set_dock_z_order_mode(z: crate::state::DockZOrder) {
        let code = match z {
            crate::state::DockZOrder::Topmost => 0,
            crate::state::DockZOrder::Normal => 1,
            crate::state::DockZOrder::Desktop => 2,
        };
        DOCK_Z_ORDER.store(code, Ordering::SeqCst);
    }

    fn effective_z_order_for(win: &WebviewWindow) -> crate::state::DockZOrder {
        let lbl = win.label();
        if lbl == "topbar"
            || lbl.starts_with("topbar-")
            || lbl == "snapzones"
            || lbl == "preview"
            || lbl == "notifications"
        {
            return crate::state::DockZOrder::Topmost;
        }
        if lbl == "widgets" {
            return crate::state::DockZOrder::Desktop;
        }
        match DOCK_Z_ORDER.load(Ordering::SeqCst) {
            1 => crate::state::DockZOrder::Normal,
            2 => crate::state::DockZOrder::Desktop,
            _ => crate::state::DockZOrder::Topmost,
        }
    }

    /// Applies Dock Z-order safely on the main UI thread without blocking worker threads or
    /// sending cross-thread synchronous `SetWindowPos` messages.
    pub fn apply_window_z_order(win: &WebviewWindow) {
        fn apply(win_clone: WebviewWindow, mode: crate::state::DockZOrder) {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE,
                SWP_NOMOVE, SWP_NOSIZE,
            };
            let _ = win_clone.set_always_on_top(mode == crate::state::DockZOrder::Topmost);
            let Some(hwnd) = cached_hwnd(&win_clone) else {
                return;
            };
            let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE;
            unsafe {
                match mode {
                    crate::state::DockZOrder::Topmost => {
                        let _ = SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, flags);
                    }
                    crate::state::DockZOrder::Normal => {
                        let _ = SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
                    }
                    crate::state::DockZOrder::Desktop => {
                        let _ = SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
                        let _ = SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, flags);
                    }
                }
            }
        }
        let mode = effective_z_order_for(win);
        let current = unsafe { windows::Win32::System::Threading::GetCurrentThreadId() };
        if MAIN_THREAD_ID.load(Ordering::SeqCst) == current {
            apply(win.clone(), mode);
            return;
        }
        let win_clone = win.clone();
        let _ = win.run_on_main_thread(move || {
            apply(win_clone, mode);
        });
    }

    /// Moves and resizes the Dock atomically in physical screen pixels via `SetWindowPos`,
    /// preserving the active Z-order mode without stealing focus. Uses `SWP_NOCOPYBITS` only
    /// on major vertical/axis/DPI transitions (launcher/popover expand-collapse) so smooth
    /// incremental slider adjustments never blank or jitter the translucent Dock frame.
    pub fn set_window_bounds_phys(
        win: &WebviewWindow,
        rect: Rect,
        force_resync: bool,
        no_copy_bits: bool,
    ) {
        fn apply(win_clone: WebviewWindow, rect: Rect, force_resync: bool, no_copy_bits: bool) {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE,
                SWP_NOCOPYBITS,
            };
            let Ok(raw_hwnd) = win_clone.hwnd() else {
                return;
            };
            let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
            let mode = effective_z_order_for(&win_clone);
            let insert_after = match mode {
                crate::state::DockZOrder::Topmost => HWND_TOPMOST,
                crate::state::DockZOrder::Normal => HWND_NOTOPMOST,
                crate::state::DockZOrder::Desktop => HWND_BOTTOM,
            };
            let flags = if no_copy_bits {
                SWP_NOACTIVATE | SWP_NOCOPYBITS
            } else {
                SWP_NOACTIVATE
            };
            unsafe {
                if mode == crate::state::DockZOrder::Desktop {
                    let _ = SetWindowPos(
                        hwnd,
                        HWND_NOTOPMOST,
                        rect.x,
                        rect.y,
                        rect.width,
                        rect.height,
                        flags,
                    );
                }
                let _ = SetWindowPos(
                    hwnd,
                    insert_after,
                    rect.x,
                    rect.y,
                    rect.width,
                    rect.height,
                    flags,
                );
            }
            if force_resync {
                let need_size_sync = win_clone
                    .inner_size()
                    .map(|s| {
                        (s.width as i32 - rect.width).abs() > 1
                            || (s.height as i32 - rect.height).abs() > 1
                    })
                    .unwrap_or(true);
                if need_size_sync {
                    let _ = win_clone.set_size(tauri::PhysicalSize::new(
                        rect.width.max(1) as u32,
                        rect.height.max(1) as u32,
                    ));
                    unsafe {
                        let _ = SetWindowPos(
                            hwnd,
                            insert_after,
                            rect.x,
                            rect.y,
                            rect.width,
                            rect.height,
                            SWP_NOACTIVATE,
                        );
                    }
                }
                let _ = win_clone.emit("dock:resized", true);
            }
        }
        // Tauri sync commands run on the WebView UI thread; resize inline there so the
        // invoke only resolves after SetWindowPos has actually been applied (an async
        // run_on_main_thread hop let the renderer reveal panels before the window grew,
        // exposing a black WebView2 band for a frame).
        let current = unsafe { windows::Win32::System::Threading::GetCurrentThreadId() };
        if MAIN_THREAD_ID.load(Ordering::SeqCst) == current {
            apply(win.clone(), rect, force_resync, no_copy_bits);
            return;
        }
        let (tx, rx) = std::sync::mpsc::channel();
        let win_clone = win.clone();
        if win
            .run_on_main_thread(move || {
                apply(win_clone, rect, force_resync, no_copy_bits);
                let _ = tx.send(());
            })
            .is_ok()
        {
            let _ = rx.recv_timeout(Duration::from_millis(600));
        }
    }

    /// Returns true when the Windows desktop shell (`Progman` / `WorkerW` / `SHELLDLL_DefView`)
    /// is currently foreground (e.g. immediately after pressing `Win + D` Show Desktop).
    pub fn is_desktop_shell_foreground() -> bool {
        unsafe {
            let fg = GetForegroundWindow();
            if fg.0.is_null() {
                return false;
            }
            let mut buf = [0u16; 128];
            let len = GetClassNameW(fg, &mut buf);
            if len <= 0 {
                return false;
            }
            let cls = String::from_utf16_lossy(&buf[..len as usize]);
            matches!(cls.as_str(), "Progman" | "WorkerW" | "SHELLDLL_DefView")
        }
    }

    /// Quietly restores & reasserts `HWND_TOPMOST` without stealing focus when Windows `Win+D`
    /// minimizes or pushes overlay windows behind `WorkerW`. When `force` is false (periodic
    /// safety heartbeat), skips redundant `SetWindowPos` if the window is already visible,
    /// non-iconic, and `WS_EX_TOPMOST` to avoid triggering DWM/Chromium redraw jitter.
    pub fn reassert_topmost_no_activate(win: &WebviewWindow, force: bool) {
        if !is_window_visible_fast(win) {
            return;
        }
        let Some(hwnd) = cached_hwnd(win) else {
            return;
        };
        let mode = effective_z_order_for(win);
        unsafe {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetWindowPos, ShowWindowAsync, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST,
                SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
                SW_SHOWNOACTIVATE, WS_EX_TOPMOST,
            };
            let iconic = IsIconic(hwnd).as_bool();
            if mode != crate::state::DockZOrder::Topmost {
                if iconic {
                    let _ = ShowWindowAsync(hwnd, SW_SHOWNOACTIVATE);
                }
                if force || iconic {
                    let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS | SWP_SHOWWINDOW;
                    let _ = SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
                    if mode == crate::state::DockZOrder::Desktop {
                        let _ = SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, flags);
                    }
                }
                return;
            }
            let already_topmost = (GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 & WS_EX_TOPMOST.0) != 0;
            if !force && !iconic && already_topmost {
                return;
            }
            if iconic {
                let _ = ShowWindowAsync(hwnd, SW_SHOWNOACTIVATE);
            }
            let mut flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS;
            if force || iconic {
                flags |= SWP_SHOWWINDOW;
            }
            let _ = SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, flags);
        }
    }

    /// Reveals the Dock via `win.show()` on the main UI thread (so tao's internal
    /// `WindowFlags::VISIBLE` updates synchronously and stays `true`, preventing P0-1)
    /// while restoring the prior foreground window if Windows shifted activation.
    pub fn show_sync_no_activate(win: &WebviewWindow) {
        let win_clone = win.clone();
        let _ = win.run_on_main_thread(move || {
            use windows::Win32::UI::WindowsAndMessaging::{
                SetForegroundWindow, SetWindowPos, HWND_BOTTOM, HWND_NOTOPMOST, HWND_TOPMOST,
                SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
            };
            let own_hwnd = win_clone
                .hwnd()
                .ok()
                .map(|h| HWND(h.0 as *mut std::ffi::c_void));
            let mode = effective_z_order_for(&win_clone);
            let prev_fg = unsafe { GetForegroundWindow() };
            let _ = win_clone.show();
            if let Some(own) = own_hwnd {
                let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW;
                unsafe {
                    match mode {
                        crate::state::DockZOrder::Topmost => {
                            let _ = SetWindowPos(own, HWND_TOPMOST, 0, 0, 0, 0, flags);
                        }
                        crate::state::DockZOrder::Normal => {
                            let _ = SetWindowPos(own, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
                        }
                        crate::state::DockZOrder::Desktop => {
                            let _ = SetWindowPos(own, HWND_NOTOPMOST, 0, 0, 0, 0, flags);
                            let _ = SetWindowPos(own, HWND_BOTTOM, 0, 0, 0, 0, flags);
                        }
                    }
                }
                if !prev_fg.0.is_null() && prev_fg != own {
                    unsafe {
                        if GetForegroundWindow() == own {
                            let _ = SetForegroundWindow(prev_fg);
                        }
                    }
                }
            }
            let _ = win_clone.emit("dock:visibility", true);
        });
    }

    /// Hides the Dock asynchronously on the main UI thread so background monitors and worker
    /// threads never block waiting on tao's `WindowMessage::SetVisible(false)`.
    pub fn hide_sync_non_blocking(win: &WebviewWindow) {
        let win_clone = win.clone();
        let _ = win.run_on_main_thread(move || {
            let _ = win_clone.hide();
            let _ = win_clone.emit("dock:visibility", false);
        });
    }
}

pub fn get_displays_snapshot(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) -> DisplaySnapshot {
    let displays = enumerate_all_displays(app);
    let guard = state.lock_ok();
    let active = select_display(
        &guard.display_mode,
        &displays,
        None,
        guard.current_display_id.as_deref(),
    )
    .map(|d| d.id.clone());
    DisplaySnapshot {
        mode: guard.display_mode.clone(),
        active_id: active,
        displays,
    }
}

pub fn enumerate_all_displays(app: &AppHandle) -> Vec<DisplayInfo> {
    #[cfg(windows)]
    {
        let _ = app;
        let list = platform::enumerate_displays();
        if !list.is_empty() {
            return list;
        }
    }
    let mut out = Vec::new();
    if let Ok(monitors) = app.available_monitors() {
        let primary_name = app
            .primary_monitor()
            .ok()
            .flatten()
            .and_then(|m| m.name().cloned());
        for (idx, m) in monitors.into_iter().enumerate() {
            let sf = m.scale_factor();
            let pos = m.position();
            let size = m.size();
            let wa = m.work_area();
            let is_primary = primary_name
                .as_ref()
                .map(|pn| m.name() == Some(pn))
                .unwrap_or(idx == 0);
            let w_dip = (size.width as f64 / sf).round() as i32;
            let h_dip = (size.height as f64 / sf).round() as i32;
            let id = idx.to_string();
            out.push(DisplayInfo {
                key: format!("id:{id}"),
                id,
                label: if is_primary {
                    format!("主显示器 ({w_dip}×{h_dip})")
                } else {
                    format!("显示器 {} ({w_dip}×{h_dip})", idx + 1)
                },
                primary: is_primary,
                scale_factor: sf,
                bounds: Rect {
                    x: (pos.x as f64 / sf).round() as i32,
                    y: (pos.y as f64 / sf).round() as i32,
                    width: w_dip,
                    height: h_dip,
                },
                work_area: Rect {
                    x: (wa.position.x as f64 / sf).round() as i32,
                    y: (wa.position.y as f64 / sf).round() as i32,
                    width: (wa.size.width as f64 / sf).round() as i32,
                    height: (wa.size.height as f64 / sf).round() as i32,
                },
                bounds_phys: None,
                work_phys: None,
            });
        }
    }
    out
}

fn compute_phys_bounds_for_display(
    display: &DisplayInfo,
    layout: &crate::state::DockLayout,
    expanded: bool,
    panel_height: i32,
    popover_open: bool,
) -> (Rect, Rect, f64) {
    let bounds = compute_dock_bounds(display.work_area, layout, expanded, panel_height, popover_open);
    let sf = display.scale_factor.max(0.5);
    let phys_rect = if let Some(wp) = display.work_phys {
        let phys_x = wp.x + ((bounds.x - display.work_area.x) as f64 * sf).round() as i32;
        let phys_y = wp.y + ((bounds.y - display.work_area.y) as f64 * sf).round() as i32;
        let phys_w = ((bounds.width as f64 * sf).round() as i32).max(120);
        let phys_h = ((bounds.height as f64 * sf).round() as i32).max(120);
        Rect {
            x: phys_x,
            y: phys_y,
            width: phys_w,
            height: phys_h,
        }
    } else {
        Rect {
            x: (bounds.x as f64 * sf).round() as i32,
            y: (bounds.y as f64 * sf).round() as i32,
            width: ((bounds.width as f64 * sf).round() as i32).max(120),
            height: ((bounds.height as f64 * sf).round() as i32).max(120),
        }
    };
    (bounds, phys_rect, sf)
}

fn apply_rect_to_window_opts(
    win: &WebviewWindow,
    bounds: Rect,
    phys_rect: Rect,
    force_resync: bool,
    no_copy_bits: bool,
) {
    #[cfg(windows)]
    {
        platform::set_window_bounds_phys(win, phys_rect, force_resync, no_copy_bits);
        let _ = bounds;
        return;
    }
    #[cfg(not(windows))]
    {
        let _ = (phys_rect, force_resync, no_copy_bits);
        let _ = win.set_size(LogicalSize::new(bounds.width as f64, bounds.height as f64));
        let _ = win.set_position(LogicalPosition::new(bounds.x as f64, bounds.y as f64));
    }
}

fn apply_rect_to_window(win: &WebviewWindow, bounds: Rect, phys_rect: Rect, dpi_changed: bool) {
    apply_rect_to_window_opts(win, bounds, phys_rect, dpi_changed, dpi_changed);
}

pub fn apply_preview_window_rect(win: &WebviewWindow, bounds_dip: Rect, bounds_phys: Rect) {
    apply_rect_to_window(win, bounds_dip, bounds_phys, true);
}

pub fn hide_preview_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    let was_open = if let Ok(mut g) = state.lock() {
        let prev = g.preview_open;
        g.preview_open = false;
        g.last_preview_payload = None;
        prev
    } else {
        false
    };
    if let Some(pwin) = app.get_webview_window("preview") {
        set_dock_visible(&pwin, false);
    }
    if was_open {
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.emit("preview:hover-state", "closed");
        }
        for (lbl, win) in app.webview_windows() {
            if lbl.starts_with("dock-mirror-") {
                let _ = win.emit("preview:hover-state", "closed");
            }
        }
    }
}

pub fn apply_dock_bounds(win: &WebviewWindow, state: &Arc<Mutex<RuntimeState>>, app: &AppHandle) {
    let label = win.label().to_string();
    let displays = enumerate_all_displays(app);
    if label != "main" {
        let (target_display, layout, expanded, panel_height, popover_sized, prev_sf, prev_bounds) = {
            let guard = state.lock_ok();
            let Some(m) = guard.mirrors.get(&label) else {
                return;
            };
            let disp = displays.iter().find(|d| d.id == m.display_id).cloned();
            (
                disp,
                guard.layout.clone(),
                m.expanded,
                m.panel_height,
                m.popover_open || guard.popover_headroom,
                m.dock_scale_factor,
                m.dock_bounds_phys,
            )
        };
        let Some(display) = target_display else {
            return;
        };
        let (bounds, phys_rect, sf) =
            compute_phys_bounds_for_display(&display, &layout, expanded, panel_height, popover_sized);
        let dpi_changed = (prev_sf - sf).abs() > 0.01;
        if prev_bounds == Some(phys_rect) && !dpi_changed {
            return;
        }
        let size_or_axis_changed = prev_bounds
            .map(|pb| {
                (pb.width - phys_rect.width).abs() > 2
                    || (pb.height - phys_rect.height).abs() > 2
                    || (pb.width > pb.height) != (phys_rect.width > phys_rect.height)
            })
            .unwrap_or(true);
        let major_transition = dpi_changed
            || prev_bounds
                .map(|pb| {
                    (pb.height - phys_rect.height).abs() > 64
                        || (pb.width > pb.height) != (phys_rect.width > phys_rect.height)
                })
                .unwrap_or(true);
        {
            let mut guard = state.lock_ok();
            if let Some(m) = guard.mirrors.get_mut(&label) {
                m.dock_scale_factor = sf;
                m.dock_bounds_phys = Some(phys_rect);
                m.hit_rects_version = m.hit_rects_version.wrapping_add(1);
            }
        }
        if dpi_changed {
            schedule_zoom_reset(win);
        }
        apply_rect_to_window_opts(
            win,
            bounds,
            phys_rect,
            dpi_changed || size_or_axis_changed,
            major_transition,
        );
        return;
    }

    let mut guard = state.lock_ok();
    #[cfg_attr(not(windows), allow(unused_variables))]
    let allow_cursor =
        !guard.expanded && !guard.context_menu_open && !guard.popover_open && !guard.preview_open;
    let display = {
        #[cfg(windows)]
        {
            let cursor_phys = if guard.display_mode == "cursor" && allow_cursor {
                platform::cursor_phys_point().map(|(x, y)| Point { x, y })
            } else {
                None
            };
            select_display_by_phys(
                &guard.display_mode,
                &displays,
                cursor_phys,
                guard.current_display_id.as_deref(),
            )
        }
        #[cfg(not(windows))]
        {
            select_display(
                &guard.display_mode,
                &displays,
                None,
                guard.current_display_id.as_deref(),
            )
        }
    };
    let Some(display) = display else {
        return;
    };
    let prev_sf = guard.dock_scale_factor;
    let prev_bounds = guard.dock_bounds_phys;
    guard.current_display_id = Some(display.id.clone());
    let (bounds, phys_rect, sf) = compute_phys_bounds_for_display(
        display,
        &guard.layout,
        guard.expanded,
        guard.panel_height,
        guard.popover_open || guard.popover_headroom,
    );
    let dpi_changed = (prev_sf - sf).abs() > 0.01;
    if prev_bounds == Some(phys_rect) && !dpi_changed {
        return;
    }
    let size_or_axis_changed = prev_bounds
        .map(|pb| {
            (pb.width - phys_rect.width).abs() > 2
                || (pb.height - phys_rect.height).abs() > 2
                || (pb.width > pb.height) != (phys_rect.width > phys_rect.height)
        })
        .unwrap_or(true);
    let major_transition = dpi_changed
        || prev_bounds
            .map(|pb| {
                (pb.height - phys_rect.height).abs() > 64
                    || (pb.width > pb.height) != (phys_rect.width > phys_rect.height)
            })
            .unwrap_or(true);
    guard.dock_scale_factor = sf;
    guard.dock_bounds_phys = Some(phys_rect);
    guard.hit_rects_version = guard.hit_rects_version.wrapping_add(1);
    drop(guard);
    if dpi_changed {
        schedule_zoom_reset(win);
    }
    apply_rect_to_window_opts(
        win,
        bounds,
        phys_rect,
        dpi_changed || size_or_axis_changed,
        major_transition,
    );
}

/// Synchronizes secondary mirror Dock windows when `display_mode == "all"` (one independent
/// transparent Dock per connected non-primary monitor) and destroys them in single-monitor modes.
pub fn sync_mirror_dock_windows(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    use crate::state::MirrorDockRuntime;
    use std::sync::atomic::{AtomicBool, Ordering};
    use tauri::{WebviewUrl, WebviewWindowBuilder};

    static SYNCING: AtomicBool = AtomicBool::new(false);
    if SYNCING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            SYNCING.store(false, Ordering::SeqCst);
        }
    }
    let _guard = Guard;

    let displays = enumerate_all_displays(app);
    let (mode, layout, should_show, popover_headroom) = {
        let g = state.lock_ok();
        let show = !g.is_effective_auto_hide() && !g.dock_immersive.should_hide();
        (g.display_mode.clone(), g.layout.clone(), show, g.popover_headroom)
    };

    let desired_displays: Vec<DisplayInfo> = if mode == "all" && displays.len() > 1 {
        let primary_id = displays
            .iter()
            .find(|d| d.primary)
            .or_else(|| displays.first())
            .map(|d| d.id.clone())
            .unwrap_or_default();
        displays
            .into_iter()
            .filter(|d| d.id != primary_id)
            .take(5)
            .collect()
    } else {
        Vec::new()
    };

    let desired_labels: Vec<(String, DisplayInfo)> = desired_displays
        .into_iter()
        .map(|d| (format!("dock-mirror-{}", d.id.replace('-', "n")), d))
        .collect();
    let keep_set: std::collections::HashSet<String> =
        desired_labels.iter().map(|(l, _)| l.clone()).collect();

    // Destroy stale mirror windows first
    let stale_labels: Vec<String> = {
        let mut g = state.lock_ok();
        let stale: Vec<String> = g
            .mirrors
            .keys()
            .filter(|k| !keep_set.contains(*k))
            .cloned()
            .collect();
        for k in &stale {
            g.mirrors.remove(k);
        }
        stale
    };
    for label in stale_labels {
        unregister_window_hwnd(&label);
        if let Some(w) = app.get_webview_window(&label) {
            let _ = w.destroy();
        }
    }

    // Create or reposition desired mirror windows
    for (label, disp) in desired_labels {
        {
            let mut g = state.lock_ok();
            g.mirrors
                .entry(label.clone())
                .or_insert_with(|| MirrorDockRuntime {
                    display_id: disp.id.clone(),
                    panel_height: 600,
                    dock_scale_factor: disp.scale_factor.max(0.5),
                    peek_policy: AutoHidePolicy::screen_peek(),
                    ..Default::default()
                });
        }
        if let Some(existing) = app.get_webview_window(&label) {
            apply_dock_bounds(&existing, state, app);
            continue;
        }
        let (bounds, phys_rect, sf) =
            compute_phys_bounds_for_display(&disp, &layout, false, 600, popover_headroom);
        let url = format!("index.html?view=dock&mirror={}", disp.id);
        let builder = WebviewWindowBuilder::new(app, &label, WebviewUrl::App(url.into()))
            .title("Lume Dock")
            .inner_size(bounds.width as f64, bounds.height as f64)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .resizable(false)
            .zoom_hotkeys_enabled(false)
            .visible(false);
        if let Ok(win) = builder.build() {
            register_window_hwnd(&win);
            schedule_zoom_reset(&win);
            let win_for_dismiss = win.clone();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::Focused(false) = event {
                    let _ = win_for_dismiss.emit("dock:dismiss-floating", ());
                }
            });
            {
                let mut g = state.lock_ok();
                if let Some(m) = g.mirrors.get_mut(&label) {
                    m.dock_scale_factor = sf;
                    m.dock_bounds_phys = Some(phys_rect);
                    m.hit_rects_version = m.hit_rects_version.wrapping_add(1);
                }
            }
            apply_rect_to_window(&win, bounds, phys_rect, true);
            if should_show {
                set_dock_visible(&win, true);
            }
        }
    }
}

/// Synchronizes the standalone macOS-style Top Status Bar window (`topbar`).
/// MUST be invoked from a background/worker thread (never synchronously from the
/// Win32 main UI thread) so WebView2 COM initialization never deadlocks (P0-2).
pub fn sync_top_bar_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    use std::sync::atomic::{AtomicBool, Ordering};

    static TOPBAR_SYNCING: AtomicBool = AtomicBool::new(false);
    static TOPBAR_PENDING: AtomicBool = AtomicBool::new(false);

    TOPBAR_PENDING.store(true, Ordering::SeqCst);
    if TOPBAR_SYNCING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            TOPBAR_SYNCING.store(false, Ordering::SeqCst);
        }
    }
    let _guard = Guard;

    while TOPBAR_PENDING.swap(false, Ordering::SeqCst) {
        let (enabled, all_displays, display_mode, current_id, should_hide_fs, bar_h) = {
            let mut g = state.lock_ok();
            if !g.top_bar_enabled {
                g.top_bar_height = 32;
            }
            (
                g.top_bar_enabled,
                g.top_bar_all_displays,
                g.display_mode.clone(),
                g.current_display_id.clone(),
                g.top_bar_fullscreen_policy.should_hide()
                    || (g.fullscreen_policy.should_hide() && !g.is_settings_preview_active(now_ms())),
                g.top_bar_height.clamp(32, 520),
            )
        };
        let data_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| std::env::temp_dir().join("lume-dock"));
        if !enabled {
            unregister_window_hwnd("topbar");
            if let Some(tb) = app.get_webview_window("topbar") {
                let _ = tb.destroy();
            }
            for i in 1..=8 {
                let slbl = format!("topbar-{i}");
                unregister_window_hwnd(&slbl);
                if let Some(sec) = app.get_webview_window(&slbl) {
                    let _ = sec.destroy();
                }
            }
            if let Ok(mut g) = state.lock() {
                g.top_bar_bounds_phys = None;
            }
            crate::win_taskbar::release_top_bar_work_area(&data_dir);
            continue;
        }
        let displays = enumerate_all_displays(app);
        let Some(disp) = select_display(&display_mode, &displays, None, current_id.as_deref())
            .or_else(|| displays.first())
        else {
            continue;
        };
        let mon_rect = display_phys_work_rect(disp);
        let existing_base = crate::win_taskbar::top_bar_reserved_base_top_phys(mon_rect);
        let base_top_phys = if should_hide_fs {
            existing_base
        } else if let Some(base) = existing_base {
            // Already reserved for this monitor — avoid redundant SPI_SETWORKAREA calls while
            // dragging sliders in Settings so maximized Edge/Chromium never flickers.
            Some(base)
        } else {
            let bar_base_phys = (32.0 * disp.scale_factor.max(0.5)).round() as i32;
            crate::win_taskbar::reserve_top_bar_work_area(&data_dir, mon_rect, bar_base_phys)
        };
        let (dip_rect, phys_rect) =
            crate::state::compute_top_bar_rects_with_base(disp, bar_h, base_top_phys);
        if let Some(existing) = app.get_webview_window("topbar") {
            let bounds_changed = {
                let mut g = state.lock_ok();
                let changed = g.top_bar_bounds_phys != Some(phys_rect);
                g.top_bar_bounds_phys = Some(phys_rect);
                changed
            };
            if bounds_changed {
                apply_rect_to_window(&existing, dip_rect, phys_rect, true);
            }
            set_dock_visible(&existing, !should_hide_fs);
        } else {
            let builder = tauri::WebviewWindowBuilder::new(
                app,
                "topbar",
                tauri::WebviewUrl::App("index.html?view=topbar".into()),
            )
            .title("Lume Dock Status Bar")
            .inner_size(dip_rect.width as f64, dip_rect.height as f64)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .resizable(false)
            .visible(false);
            if let Ok(win) = builder.build() {
                register_window_hwnd(&win);
                let win_for_dismiss = win.clone();
                win.on_window_event(move |event| {
                    if let tauri::WindowEvent::Focused(false) = event {
                        let _ = win_for_dismiss.emit("dock:dismiss-floating", ());
                    }
                });
                let still_enabled = state.lock().map(|g| g.top_bar_enabled).unwrap_or(false);
                if !still_enabled {
                    unregister_window_hwnd("topbar");
                    let _ = win.destroy();
                    if let Ok(mut g) = state.lock() {
                        g.top_bar_bounds_phys = None;
                    }
                    crate::win_taskbar::release_top_bar_work_area(&data_dir);
                    continue;
                }
                if let Ok(mut g) = state.lock() {
                    g.top_bar_bounds_phys = Some(phys_rect);
                }
                apply_rect_to_window(&win, dip_rect, phys_rect, true);
                let hide_now = state
                    .lock()
                    .map(|g| {
                        g.top_bar_fullscreen_policy.should_hide()
                            || (g.fullscreen_policy.should_hide() && !g.is_settings_preview_active(now_ms()))
                    })
                    .unwrap_or(false);
                if !hide_now {
                    set_dock_visible(&win, true);
                }
                let app_media = app.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(650));
                    let cur = crate::win_shell::query_media_state();
                    if cur.active {
                        let _ = app_media.emit("dock:media-state", cur);
                    }
                });
            }
        }

        // v0.30.0: Multi-monitor independent secondary Top Bars (`topbar-1`, `topbar-2`, ...).
        let secondary_displays: Vec<&DisplayInfo> = if all_displays && displays.len() > 1 {
            displays.iter().filter(|d| d.id != disp.id).take(7).collect()
        } else {
            Vec::new()
        };
        for (idx, sdisp) in secondary_displays.iter().enumerate() {
            let lbl = format!("topbar-{}", idx + 1);
            let (s_dip, s_phys) = crate::state::compute_top_bar_rects_with_base(sdisp, 32, None);
            if let Some(existing) = app.get_webview_window(&lbl) {
                apply_rect_to_window(&existing, s_dip, s_phys, true);
                set_dock_visible(&existing, !should_hide_fs);
            } else {
                let b = tauri::WebviewWindowBuilder::new(
                    app,
                    &lbl,
                    tauri::WebviewUrl::App("topbar.html".into()),
                )
                .title("Lume Dock Status Bar")
                .inner_size(s_dip.width as f64, s_dip.height as f64)
                .decorations(false)
                .transparent(true)
                .always_on_top(true)
                .skip_taskbar(true)
                .shadow(false)
                .resizable(false)
                .visible(false);
                if let Ok(swin) = b.build() {
                    register_window_hwnd(&swin);
                    apply_rect_to_window(&swin, s_dip, s_phys, true);
                    if !should_hide_fs {
                        set_dock_visible(&swin, true);
                    }
                }
            }
        }
        for stale in (secondary_displays.len() + 1)..=8 {
            let slbl = format!("topbar-{stale}");
            unregister_window_hwnd(&slbl);
            if let Some(sec) = app.get_webview_window(&slbl) {
                let _ = sec.destroy();
            }
        }
    }
}

/// v0.30.0: Synchronizes the dedicated desktop-layer Widgets canvas window (`widgets`, `HWND_BOTTOM`).
pub fn sync_desktop_widgets_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    use std::sync::atomic::{AtomicBool, Ordering};

    static WIDGETS_SYNCING: AtomicBool = AtomicBool::new(false);
    static WIDGETS_PENDING: AtomicBool = AtomicBool::new(false);

    WIDGETS_PENDING.store(true, Ordering::SeqCst);
    if WIDGETS_SYNCING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            WIDGETS_SYNCING.store(false, Ordering::SeqCst);
        }
    }
    let _guard = Guard;

    while WIDGETS_PENDING.swap(false, Ordering::SeqCst) {
        let enabled = state.lock().map(|g| g.desktop_widgets_enabled).unwrap_or(false);
        if !enabled {
            unregister_window_hwnd("widgets");
            if let Some(ww) = app.get_webview_window("widgets") {
                let _ = ww.destroy();
            }
            if let Ok(mut g) = state.lock() {
                g.widgets_bounds_phys = None;
                g.widgets_hit_rects_phys.clear();
            }
            continue;
        }
        let displays = enumerate_all_displays(app);
        let Some(disp) = displays.iter().find(|d| d.primary).or_else(|| displays.first()) else {
            continue;
        };
        let sf = disp.scale_factor.max(0.5);
        let dip_rect = disp.work_area;
        let phys_rect = disp.work_phys.unwrap_or(Rect {
            x: (dip_rect.x as f64 * sf).round() as i32,
            y: (dip_rect.y as f64 * sf).round() as i32,
            width: (dip_rect.width as f64 * sf).round() as i32,
            height: (dip_rect.height as f64 * sf).round() as i32,
        });
        if let Some(existing) = app.get_webview_window("widgets") {
            let changed = {
                let mut g = state.lock_ok();
                let diff = g.widgets_bounds_phys != Some(phys_rect);
                g.widgets_bounds_phys = Some(phys_rect);
                diff
            };
            if changed {
                apply_rect_to_window(&existing, dip_rect, phys_rect, true);
            }
            set_dock_visible(&existing, true);
            continue;
        }
        let builder = tauri::WebviewWindowBuilder::new(
            app,
            "widgets",
            tauri::WebviewUrl::App("widgets.html".into()),
        )
        .title("Lume Desktop Widgets")
        .inner_size(dip_rect.width as f64, dip_rect.height as f64)
        .decorations(false)
        .transparent(true)
        .always_on_top(false)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .visible(false);
        if let Ok(wwin) = builder.build() {
            register_window_hwnd(&wwin);
            let still_on = state.lock().map(|g| g.desktop_widgets_enabled).unwrap_or(false);
            if !still_on {
                unregister_window_hwnd("widgets");
                let _ = wwin.destroy();
                continue;
            }
            if let Ok(mut g) = state.lock() {
                g.widgets_bounds_phys = Some(phys_rect);
            }
            let _ = set_click_through(&wwin, true);
            apply_rect_to_window(&wwin, dip_rect, phys_rect, true);
            set_dock_visible(&wwin, true);
        }
    }
}

/// Synchronizes the dedicated transparent topmost Glass Notifications overlay window (`notifications`).
/// Zero footprint when disabled; pixel-accurate per-card click-through when enabled.
pub fn sync_notifications_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    use std::sync::atomic::{AtomicBool, Ordering};

    static NOTIF_SYNCING: AtomicBool = AtomicBool::new(false);
    static NOTIF_PENDING: AtomicBool = AtomicBool::new(false);

    NOTIF_PENDING.store(true, Ordering::SeqCst);
    if NOTIF_SYNCING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }
    struct Guard;
    impl Drop for Guard {
        fn drop(&mut self) {
            NOTIF_SYNCING.store(false, Ordering::SeqCst);
        }
    }
    let _guard = Guard;

    while NOTIF_PENDING.swap(false, Ordering::SeqCst) {
        let (enabled, dock_pos, top_bar_enabled, should_hide_fs) = {
            let g = state.lock_ok();
            (
                g.glass_notifications_enabled,
                g.layout.position,
                g.top_bar_enabled,
                g.fullscreen_policy.should_hide() && !g.is_settings_preview_active(now_ms()),
            )
        };
        if !enabled {
            unregister_window_hwnd("notifications");
            if let Some(nwin) = app.get_webview_window("notifications") {
                let _ = nwin.destroy();
            }
            if let Ok(mut g) = state.lock() {
                g.notifications_bounds_phys = None;
                g.notifications_hit_rects_phys.clear();
            }
            continue;
        }
        let displays = enumerate_all_displays(app);
        let Some(disp) = displays.iter().find(|d| d.primary).or_else(|| displays.first()) else {
            continue;
        };
        let (dip_rect, phys_rect) =
            crate::state::compute_notifications_rects(disp, dock_pos, top_bar_enabled);
        if let Some(existing) = app.get_webview_window("notifications") {
            let changed = {
                let mut g = state.lock_ok();
                let diff = g.notifications_bounds_phys != Some(phys_rect);
                g.notifications_bounds_phys = Some(phys_rect);
                diff
            };
            if changed {
                apply_rect_to_window(&existing, dip_rect, phys_rect, false);
            }
            set_dock_visible(&existing, !should_hide_fs);
            continue;
        }
        let builder = tauri::WebviewWindowBuilder::new(
            app,
            "notifications",
            tauri::WebviewUrl::App("notifications.html".into()),
        )
        .title("Lume Glass Notifications")
        .inner_size(dip_rect.width as f64, dip_rect.height as f64)
        .decorations(false)
        .transparent(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .shadow(false)
        .resizable(false)
        .visible(false);
        if let Ok(nwin) = builder.build() {
            register_window_hwnd(&nwin);
            let still_on = state
                .lock()
                .map(|g| g.glass_notifications_enabled)
                .unwrap_or(false);
            if !still_on {
                unregister_window_hwnd("notifications");
                let _ = nwin.destroy();
                continue;
            }
            if let Ok(mut g) = state.lock() {
                g.notifications_bounds_phys = Some(phys_rect);
            }
            let _ = set_click_through(&nwin, true);
            apply_rect_to_window(&nwin, dip_rect, phys_rect, false);
            set_dock_visible(&nwin, !should_hide_fs);
        }
    }
}

fn display_phys_work_rect(disp: &DisplayInfo) -> crate::win_taskbar::WorkAreaRect {
    let sf = disp.scale_factor.max(0.5);
    let bp = disp.bounds_phys.unwrap_or(Rect {
        x: ((disp.bounds.x as f64) * sf).round() as i32,
        y: ((disp.bounds.y as f64) * sf).round() as i32,
        width: ((disp.bounds.width as f64) * sf).round() as i32,
        height: ((disp.bounds.height as f64) * sf).round() as i32,
    });
    crate::win_taskbar::WorkAreaRect {
        left: bp.x,
        top: bp.y,
        right: bp.x + bp.width,
        bottom: bp.y + bp.height,
    }
}

pub fn set_top_bar_height(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, raw_height: i32) {
    let bar_h = raw_height.clamp(32, 520);
    let (display_mode, current_id) = {
        let mut g = state.lock_ok();
        g.top_bar_height = bar_h;
        (g.display_mode.clone(), g.current_display_id.clone())
    };
    let Some(existing) = app.get_webview_window("topbar") else {
        return;
    };
    let displays = enumerate_all_displays(app);
    let Some(disp) = select_display(&display_mode, &displays, None, current_id.as_deref())
        .or_else(|| displays.first())
    else {
        return;
    };
    let base_top_phys = crate::win_taskbar::top_bar_reserved_base_top_phys(display_phys_work_rect(disp));
    let (dip_rect, phys_rect) =
        crate::state::compute_top_bar_rects_with_base(disp, bar_h, base_top_phys);
    apply_rect_to_window(&existing, dip_rect, phys_rect, true);
}

pub fn apply_all_dock_bounds(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    let z_order = state
        .lock()
        .map(|g| g.layout.z_order)
        .unwrap_or_default();
    #[cfg(windows)]
    platform::set_dock_z_order_mode(z_order);
    if let Some(main_win) = app.get_webview_window("main") {
        apply_dock_bounds(&main_win, state, app);
        #[cfg(windows)]
        platform::apply_window_z_order(&main_win);
        #[cfg(not(windows))]
        let _ = main_win.set_always_on_top(z_order == crate::state::DockZOrder::Topmost);
    }
    let mirror_labels: Vec<String> = state
        .lock()
        .map(|g| g.mirrors.keys().cloned().collect())
        .unwrap_or_default();
    for label in mirror_labels {
        if let Some(w) = app.get_webview_window(&label) {
            apply_dock_bounds(&w, state, app);
            #[cfg(windows)]
            platform::apply_window_z_order(&w);
            #[cfg(not(windows))]
            let _ = w.set_always_on_top(z_order == crate::state::DockZOrder::Topmost);
        }
    }
    let needs_top_bar_sync = state.lock().map(|g| g.top_bar_enabled).unwrap_or(false)
        || app.get_webview_window("topbar").is_some();
    if needs_top_bar_sync {
        let app_tb = app.clone();
        let state_tb = state.clone();
        tauri::async_runtime::spawn_blocking(move || {
            sync_top_bar_window(&app_tb, &state_tb);
        });
    }
    let needs_notif_sync = state
        .lock()
        .map(|g| g.glass_notifications_enabled)
        .unwrap_or(false)
        || app.get_webview_window("notifications").is_some();
    if needs_notif_sync {
        let app_nt = app.clone();
        let state_nt = state.clone();
        tauri::async_runtime::spawn_blocking(move || {
            sync_notifications_window(&app_nt, &state_nt);
        });
    }
}

pub fn set_all_docks_visible(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, visible: bool) {
    if let Some(main_win) = app.get_webview_window("main") {
        set_dock_visible(&main_win, visible);
    }
    let mirror_labels: Vec<String> = state
        .lock()
        .map(|g| g.mirrors.keys().cloned().collect())
        .unwrap_or_default();
    for label in mirror_labels {
        if let Some(w) = app.get_webview_window(&label) {
            set_dock_visible(&w, visible);
        }
    }
}

pub fn set_boss_hidden(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, hidden: bool) {
    let (should_show_topbar, should_show_main) = {
        let mut g = state.lock_ok();
        g.boss_hidden = hidden;
        if !hidden {
            g.auto_hide_policy.reset();
        }
        let show = !hidden && !g.dock_immersive.should_hide() && !g.is_effective_auto_hide();
        let show_tb = !hidden
            && g.top_bar_enabled
            && !g.top_bar_fullscreen_policy.should_hide()
            && !g.fullscreen_policy.should_hide();
        (show_tb, show)
    };
    if hidden {
        hide_preview_window(app, state);
        set_all_docks_visible(app, state, false);
        if let Some(tb) = app.get_webview_window("topbar") {
            set_dock_visible(&tb, false);
        }
    } else {
        set_all_docks_visible(app, state, should_show_main);
        if should_show_topbar {
            if let Some(tb) = app.get_webview_window("topbar") {
                set_dock_visible(&tb, true);
            }
        }
    }
    let _ = app.emit("dock:boss-hidden", hidden);
}

#[cfg_attr(not(windows), allow(dead_code, unused_variables))]
pub fn reassert_all_overlays_topmost(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    reassert_all_overlays_topmost_inner(app, state, true);
}

#[cfg_attr(not(windows), allow(dead_code, unused_variables))]
fn reassert_all_overlays_topmost_inner(
    app: &AppHandle,
    state: &Arc<Mutex<RuntimeState>>,
    force: bool,
) {
    #[cfg(windows)]
    {
        let (dock_skip, topbar_skip, mirror_labels, top_bar_enabled) = {
            let g = state.lock_ok();
            let dock_skip = g.boss_hidden || g.dock_immersive.should_hide();
            let topbar_skip = g.boss_hidden
                || g.top_bar_fullscreen_policy.should_hide()
                || g.fullscreen_policy.should_hide();
            (
                dock_skip,
                topbar_skip,
                g.mirrors.keys().cloned().collect::<Vec<_>>(),
                g.top_bar_enabled,
            )
        };
        if !dock_skip {
            if let Some(main_win) = app.get_webview_window("main") {
                platform::reassert_topmost_no_activate(&main_win, force);
            }
            for label in mirror_labels {
                if let Some(w) = app.get_webview_window(&label) {
                    platform::reassert_topmost_no_activate(&w, force);
                }
            }
        }
        if top_bar_enabled && !topbar_skip {
            if let Some(tb) = app.get_webview_window("topbar") {
                platform::reassert_topmost_no_activate(&tb, force);
            }
        }
    }
}

pub fn remember_main_thread() {
    #[cfg(windows)]
    platform::remember_main_thread();
}

pub fn register_window_hwnd(win: &WebviewWindow) {
    #[cfg(windows)]
    platform::register_window_hwnd(win);
    #[cfg(not(windows))]
    let _ = win;
}

pub fn unregister_window_hwnd(label: &str) {
    #[cfg(windows)]
    platform::unregister_window_hwnd(label);
    #[cfg(not(windows))]
    let _ = label;
}

pub fn is_window_visible_fast(win: &WebviewWindow) -> bool {
    #[cfg(windows)]
    {
        platform::is_window_visible_fast(win)
    }
    #[cfg(not(windows))]
    {
        win.is_visible().unwrap_or(true)
    }
}

/// Resets WebView2 zoom to 1.0 asynchronously on the main event loop so
/// `ICoreWebView2Controller::SetZoomFactor` is never invoked re-entrantly inside a
/// `WebMessageReceived` IPC handler or during `setup()`, preventing Windows COM deadlocks.
pub fn schedule_zoom_reset(win: &WebviewWindow) {
    let win_c = win.clone();
    let _ = win.run_on_main_thread(move || {
        let _ = win_c.set_zoom(1.0);
    });
}

pub fn set_click_through(win: &WebviewWindow, ignore: bool) -> bool {
    #[cfg(windows)]
    {
        platform::set_click_through_exstyle(win, ignore)
    }
    #[cfg(not(windows))]
    {
        win.set_ignore_cursor_events(ignore).is_ok()
    }
}

pub fn set_dock_visible(win: &WebviewWindow, visible: bool) {
    let currently = is_window_visible_fast(win);
    if visible == currently {
        return;
    }
    if visible {
        #[cfg(windows)]
        {
            // `show_sync_no_activate` emits `dock:visibility = true` on the main UI thread
            // right after `win.show()` finishes so the renderer never syncs while hidden.
            platform::show_sync_no_activate(win);
            return;
        }
        #[cfg(not(windows))]
        {
            let _ = win.show();
        }
    } else {
        #[cfg(windows)]
        {
            platform::hide_sync_non_blocking(win);
            return;
        }
        #[cfg(not(windows))]
        {
            let _ = win.hide();
        }
    }
    let _ = win.emit("dock:visibility", visible);
}

/// Reveals the Dock and focuses it atomically on the main UI thread so tao's
/// `WindowFlags::VISIBLE` is updated before `set_focus()` checks it.
pub fn show_dock_and_focus(win: &WebviewWindow) {
    let win_clone = win.clone();
    let _ = win.run_on_main_thread(move || {
        let _ = win_clone.show();
        let _ = win_clone.set_focus();
    });
    let _ = win.emit("dock:visibility", true);
}

/// Pure state machine for boring.notch-style drag-to-top-edge Drop Notch activation.
/// Arms only when a drag gesture starts below the top chrome (`y > top + 44`) and activates
/// once the held pointer enters the top-center notch band, preventing normal titlebar drags
/// or simple top-edge clicks from misfiring the file drop tray.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct TopNotchDragDetector {
    armed: bool,
    active: bool,
}

impl TopNotchDragDetector {
    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn reset(&mut self) -> bool {
        let was = self.active;
        self.armed = false;
        self.active = false;
        was
    }

    pub fn update(
        &mut self,
        cursor: Option<Point>,
        lbutton: bool,
        mon_bounds: Rect,
        sf: f64,
    ) -> Option<bool> {
        let prev = self.active;
        if !lbutton {
            self.armed = false;
            self.active = false;
            return (self.active != prev).then_some(false);
        }
        let Some(pt) = cursor else {
            return None;
        };
        let scale = sf.max(0.5);
        let arm_y = mon_bounds.y + (48.0 * scale).round() as i32;
        let trigger_y = mon_bounds.y + (16.0 * scale).round() as i32;
        let release_y = mon_bounds.y + (180.0 * scale).round() as i32;
        let center_x = mon_bounds.x + mon_bounds.width / 2;
        let half_band = ((220.0 * scale).round() as i32).min(mon_bounds.width / 3);
        let in_x_band = (pt.x - center_x).abs() <= half_band;

        if !self.armed && !self.active && pt.y >= arm_y {
            self.armed = true;
        }
        if self.armed && !self.active && pt.y <= trigger_y && in_x_band {
            self.active = true;
        } else if self.active && (pt.y > release_y || (pt.x - center_x).abs() > half_band + 80) {
            self.active = false;
            self.armed = false;
        }
        (self.active != prev).then_some(self.active)
    }
}

pub fn spawn_background_monitor(
    app: AppHandle,
    state: Arc<Mutex<RuntimeState>>,
    events: Arc<WindowEventSignal>,
    providers: Arc<crate::providers::ProviderRegistry>,
) {
    std::thread::spawn(move || {
        let past = Instant::now()
            .checked_sub(Duration::from_secs(10))
            .unwrap_or_else(Instant::now);
        let mut last_probe = past;
        #[cfg(windows)]
        let mut last_fs_probe = past;
        let mut last_media = past;
        #[cfg(windows)]
        let mut last_wallpaper_probe = past;
        #[cfg(windows)]
        let mut last_wallpaper_epoch: u64 = crate::win_power::wallpaper_change_epoch();
        #[cfg(windows)]
        let last_wallpaper_sig = Arc::new(Mutex::new(String::new()));
        #[cfg(windows)]
        let last_wallpaper_accent = Arc::new(Mutex::new(String::new()));
        #[cfg(windows)]
        let last_live_wp_refresh = Arc::new(Mutex::new(past));
        #[cfg(windows)]
        let wallpaper_in_flight = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        let mut drop_notch_detector = TopNotchDragDetector::default();
        #[cfg(windows)]
        let mut last_notif_probe = past;
        #[cfg(windows)]
        let notif_in_flight = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        let notif_backoff = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        let mut last_access_epoch: u64 = crate::win_notifications::access_epoch();
        #[cfg(windows)]
        let notif_seen = Arc::new(Mutex::new(crate::win_notifications::BoundedSeenIds::new(256)));
        let mut last_activity_at = Instant::now();
        let mut next_sleep_ms: u64 = 45;
        let mut last_keep_awake = past;
        let mut last_displays_at = past;
        let mut last_dirty_emit = past;
        #[cfg(windows)]
        let mut last_drives_emit = past;
        #[cfg(windows)]
        let mut last_taskbar_guard = past;
        #[cfg(windows)]
        let mut last_tb_appearance_guard = past;
        #[cfg(windows)]
        let mut last_topmost_guard = past;
        let mut cached_displays: Vec<DisplayInfo> = Vec::new();
        let mut last_fg_seq: u64 = 0;
        let mut last_list_seq: u64 = 0;
        #[cfg(windows)]
        let mut last_drives_seq: u64 = 0;
        let mut last_cursor_phys: Option<(i32, i32)> = None;
        let mut last_lbutton: bool = false;
        let mut last_hit_version: u64 = u64::MAX;
        let mut last_modal_open: bool = false;
        let mut last_ignore_cursor: Option<bool> = None;
        #[cfg(windows)]
        let last_media_state = Arc::new(Mutex::new(crate::win_shell::MediaState::default()));
        #[cfg(windows)]
        let media_in_flight = Arc::new(std::sync::atomic::AtomicBool::new(false));
        #[cfg(windows)]
        let mut last_widgets_ignore: Option<bool> = None;
        #[cfg(windows)]
        let mut last_notif_ignore: Option<bool> = None;
        #[cfg(windows)]
        let mut snap_drag_hwnd: Option<usize> = None;
        #[cfg(windows)]
        let mut snap_drag_start: Option<(i32, i32)> = None;
        #[cfg(windows)]
        let mut snap_overlay_active = false;
        #[cfg(windows)]
        let mut snap_active_zone: Option<usize> = None;
        #[cfg(windows)]
        let mut snap_last_zones: Vec<Rect> = Vec::new();
        #[cfg(not(windows))]
        let mut last_media_state = crate::win_shell::MediaState::default();
        loop {
            std::thread::sleep(Duration::from_millis(next_sleep_ms));
            let Some(_win) = app.get_webview_window("main") else {
                break;
            };
            #[cfg(windows)]
            let win = _win;
            let loop_now_ms = now_ms();
            let (
                paused,
                boss_hidden,
                glass_notifications_enabled,
                otp_capture_enabled,
                game_mode_active,
                expanded,
                ctx_open,
                pop_open,
                preview_open,
                settings_open,
                _auto_hide,
                dodge,
                fs_hide,
                display_mode,
                media_enabled,
                top_bar_enabled,
                hit_version,
                _taskbar_mode,
                _taskbar_appearance,
            ) = {
                let g = state.lock_ok();
                (
                    g.power_paused,
                    g.boss_hidden,
                    g.glass_notifications_enabled,
                    g.otp_capture_enabled,
                    g.game_mode_active,
                    g.expanded,
                    g.context_menu_open,
                    g.popover_open,
                    g.preview_open,
                    g.is_settings_preview_active(loop_now_ms),
                    g.auto_hide,
                    g.dodge_window,
                    g.fullscreen_hide,
                    g.display_mode.clone(),
                    g.media_enabled,
                    g.top_bar_enabled,
                    g.hit_rects_version,
                    g.taskbar_mode.clone(),
                    g.taskbar_appearance.clone(),
                )
            };
            if last_keep_awake.elapsed() >= Duration::from_millis(900) {
                last_keep_awake = Instant::now();
                crate::win_desktop::tick_keep_awake_on_monitor_thread();
            }
            if paused {
                next_sleep_ms = compute_monitor_sleep_ms(true, boss_hidden, false, 9999);
                continue;
            }
            #[cfg(not(windows))]
            let _ = (glass_notifications_enabled, otp_capture_enabled, game_mode_active);
            #[cfg(windows)]
            {
                let cur_epoch = crate::win_notifications::access_epoch();
                if cur_epoch != last_access_epoch {
                    last_access_epoch = cur_epoch;
                    notif_backoff.store(false, std::sync::atomic::Ordering::Relaxed);
                    last_notif_probe = past;
                }
                let want_notifs = (glass_notifications_enabled || otp_capture_enabled)
                    && !boss_hidden
                    && !game_mode_active;
                let probe_interval = if notif_backoff.load(std::sync::atomic::Ordering::Relaxed) {
                    Duration::from_secs(60)
                } else {
                    Duration::from_millis(1800)
                };
                if want_notifs
                    && last_notif_probe.elapsed() >= probe_interval
                    && !notif_in_flight.swap(true, std::sync::atomic::Ordering::AcqRel)
                {
                    last_notif_probe = Instant::now();
                    let app_notif = app.clone();
                    let in_flight = notif_in_flight.clone();
                    let backoff_flag = notif_backoff.clone();
                    let seen_state = notif_seen.clone();
                    let emit_glass = glass_notifications_enabled;
                    let emit_otp = otp_capture_enabled;
                    let providers_notif = providers.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        let res = crate::win_notifications::list_notifications();
                        if emit_glass {
                            providers_notif.record_sample(crate::providers::ProviderKind::Notifications);
                        }
                        if emit_otp {
                            providers_notif.record_sample(crate::providers::ProviderKind::Otp);
                        }
                        let allowed = res.access == "allowed";
                        backoff_flag.store(!allowed, std::sync::atomic::Ordering::Relaxed);
                        if emit_glass {
                            let _ = app_notif.emit("dock:notifications-sync", &res);
                        }
                        if allowed && emit_otp {
                            let mut guard = seen_state.lock_ok();
                            if !guard.is_seeded() {
                                guard.seed(res.items.iter().map(|it| it.id));
                            } else {
                                let mut fresh = Vec::new();
                                for it in res.items {
                                    if guard.insert(it.id) {
                                        let has_digits = it
                                            .title
                                            .chars()
                                            .filter(|c| c.is_ascii_digit())
                                            .count()
                                            + it.body
                                                .chars()
                                                .filter(|c| c.is_ascii_digit())
                                                .count()
                                            >= 4;
                                        if has_digits {
                                            fresh.push(it);
                                        }
                                    }
                                }
                                drop(guard);
                                for item in fresh {
                                    let _ = app_notif.emit("dock:notification-arrived", item);
                                }
                            }
                        }
                        in_flight.store(false, std::sync::atomic::Ordering::Release);
                    });
                }

                // On-Demand Reactive Wallpaper Accent Provider (Seelen UI + Zebar inspired):
                // Runs ONLY when subscribed; responds instantly to WM_SETTINGCHANGE
                // (`SPI_SETDESKWALLPAPER`) and skips decoding pixels when file signature is unchanged.
                let want_wp = providers.is_active(crate::providers::ProviderKind::WallpaperAccent)
                    && !boss_hidden
                    && !game_mode_active;
                if want_wp {
                    let cur_wp_epoch = crate::win_power::wallpaper_change_epoch();
                    let epoch_changed = cur_wp_epoch != last_wallpaper_epoch;
                    if epoch_changed || last_wallpaper_probe.elapsed() >= Duration::from_secs(4) {
                        last_wallpaper_epoch = cur_wp_epoch;
                        last_wallpaper_probe = Instant::now();
                        if !wallpaper_in_flight.swap(true, std::sync::atomic::Ordering::AcqRel) {
                            let app_wp = app.clone();
                            let flag_wp = wallpaper_in_flight.clone();
                            let sig_wp = last_wallpaper_sig.clone();
                            let accent_wp = last_wallpaper_accent.clone();
                            let live_ts_wp = last_live_wp_refresh.clone();
                            let prov_wp = providers.clone();
                            let force_decode = epoch_changed;
                            tauri::async_runtime::spawn_blocking(move || {
                                let cur_sig = crate::win_desktop::current_wallpaper_signature()
                                    .unwrap_or_default();
                                let sig_changed = {
                                    let g = sig_wp.lock_ok();
                                    !cur_sig.is_empty() && *g != cur_sig
                                };
                                // For live wallpapers (Wallpaper Engine / Lively / WorkerW), allow
                                // a gentle 24s periodic re-sample even if the HWND stays the same.
                                let live_due = cur_sig.starts_with("live:")
                                    && live_ts_wp.lock_ok().elapsed() >= Duration::from_secs(24);
                                if force_decode || sig_changed || live_due {
                                    let res = crate::win_desktop::extract_wallpaper_accent();
                                    if cur_sig.starts_with("live:") {
                                        *live_ts_wp.lock_ok() = Instant::now();
                                    }
                                    if res.ok {
                                        if let Some(ref s) = res.signature {
                                            *sig_wp.lock_ok() = s.clone();
                                        }
                                        let should_emit = if let Some(ref next_hex) = res.accent {
                                            let mut prev = accent_wp.lock_ok();
                                            let diff = prev.is_empty()
                                                || crate::win_desktop::accent_colors_significantly_different(
                                                    &prev, next_hex,
                                                );
                                            if force_decode || sig_changed || diff {
                                                *prev = next_hex.clone();
                                                true
                                            } else {
                                                false
                                            }
                                        } else {
                                            false
                                        };
                                        if should_emit {
                                            prov_wp.record_sample(
                                                crate::providers::ProviderKind::WallpaperAccent,
                                            );
                                            let _ =
                                                app_wp.emit("dock:wallpaper-accent-changed", &res);
                                        }
                                    }
                                }
                                flag_wp.store(false, std::sync::atomic::Ordering::Release);
                            });
                        }
                    }
                }
            }
            if boss_hidden {
                next_sleep_ms = compute_monitor_sleep_ms(false, true, false, 9999);
                continue;
            }
            let active_interaction = expanded
                || ctx_open
                || pop_open
                || preview_open
                || settings_open
                || _auto_hide
                || dodge;
            let cur_fg = events.fg_seq();
            let cur_list = events.list_seq();
            if cur_fg != last_fg_seq || cur_list != last_list_seq || hit_version != last_hit_version {
                last_activity_at = Instant::now();
            }
            next_sleep_ms = compute_monitor_sleep_ms(
                false,
                false,
                active_interaction,
                last_activity_at.elapsed().as_millis() as u64,
            );
            #[cfg(not(windows))]
            let _ = preview_open;

            #[cfg(windows)]
            {
                if _taskbar_mode == "full-hide"
                    && last_taskbar_guard.elapsed() >= Duration::from_millis(350)
                {
                    last_taskbar_guard = Instant::now();
                    if crate::win_taskbar::enforce_full_hide_if_needed() {
                        apply_all_dock_bounds(&app, &state);
                    }
                }
                if _taskbar_appearance != "default"
                    && _taskbar_mode != "full-hide"
                    && last_tb_appearance_guard.elapsed() >= Duration::from_millis(600)
                {
                    last_tb_appearance_guard = Instant::now();
                    crate::win_taskbar::enforce_taskbar_appearance_if_needed();
                }
                let fg_seq = events.fg_seq();
                let list_seq = events.list_seq();
                let drives_seq = events.drives_seq();
                let fg_changed = fg_seq != last_fg_seq;
                let list_changed = list_seq != last_list_seq;
                let drives_changed = drives_seq != last_drives_seq;

                // Push OS-driven window list invalidations to all Dock windows (throttled to 350ms
                // so noisy games/emulators like LOL + MuMu cannot flood the UI thread).
                if list_changed && last_dirty_emit.elapsed() >= Duration::from_millis(350) {
                    last_list_seq = list_seq;
                    last_dirty_emit = Instant::now();
                    let _ = app.emit("dock:windows-dirty", list_seq);
                }
                if drives_changed && last_drives_emit.elapsed() >= Duration::from_millis(250) {
                    last_drives_seq = drives_seq;
                    last_drives_emit = Instant::now();
                    let _ = app.emit("dock:drives-dirty", drives_seq);
                }
                // Drain minimize hint without running synchronous PrintWindow on the monitor thread
                // (calling PrintWindow on DirectX/Vulkan emulators like MuMu or anti-cheat clients
                // like LOL Vanguard can stall this thread and freeze click-through/auto-hide).
                let _ = events.take_minimize_hwnd();

                // Refresh display geometry only every 2s or when foreground changes (avoids 20Hz EnumDisplayMonitors)
                if cached_displays.is_empty()
                    || last_displays_at.elapsed() >= Duration::from_secs(2)
                    || fg_changed
                {
                    let fresh = platform::enumerate_displays();
                    if !fresh.is_empty() {
                        let topology_changed = !cached_displays.is_empty()
                            && (fresh.len() != cached_displays.len()
                                || fresh.iter().zip(cached_displays.iter()).any(|(a, b)| a.id != b.id || a.bounds != b.bounds));
                        let work_area_changed = !cached_displays.is_empty()
                            && (fresh.len() != cached_displays.len()
                                || fresh.iter().zip(cached_displays.iter()).any(|(a, b)| a.work_area != b.work_area));
                        cached_displays = fresh;
                        last_displays_at = Instant::now();
                        if topology_changed && display_mode == "all" {
                            let app_c = app.clone();
                            let state_c = state.clone();
                            tauri::async_runtime::spawn_blocking(move || {
                                sync_mirror_dock_windows(&app_c, &state_c);
                            });
                        }
                        // Re-anchor Dock cleanly whenever work area changes (e.g. after closing
                        // fullscreen games/emulators like LOL + MuMu) so the Dock never stays shifted.
                        if (topology_changed || work_area_changed) && !expanded {
                            apply_all_dock_bounds(&app, &state);
                        }
                    }
                }
                if cached_displays.is_empty() {
                    continue;
                }
                let displays = &cached_displays;

                // Event-driven foreground & Smart Dodge probe + fast 220ms fullscreen-only probe
                // (catches Edge F11 / HTML5 video fullscreen toggles immediately without EnumWindows)
                let fallback_interval = if events.is_hook_active() {
                    Duration::from_millis(4000)
                } else if dodge {
                    Duration::from_millis(750)
                } else {
                    Duration::from_millis(2000)
                };
                let event_triggered = fg_changed && last_probe.elapsed() >= Duration::from_millis(45);
                let full_probe_due = event_triggered || last_probe.elapsed() >= fallback_interval;
                let fast_fs_due =
                    (fs_hide || top_bar_enabled) && last_fs_probe.elapsed() >= Duration::from_millis(220);
                if (fs_hide || dodge || top_bar_enabled) && (full_probe_due || fast_fs_due) {
                    if full_probe_due {
                        last_fg_seq = fg_seq;
                        last_probe = Instant::now();
                    }
                    last_fs_probe = Instant::now();
                    let run_dodge = dodge && full_probe_due;
                    let (layout, current_id, exclude_apps) = {
                        let g = state.lock_ok();
                        (
                            g.layout.clone(),
                            g.current_display_id.clone(),
                            g.dodge_exclude_apps.clone(),
                        )
                    };
                    if let Some(disp) = select_display(&display_mode, displays, None, current_id.as_deref()) {
                        let sf = disp.scale_factor.max(0.5);
                        let target_pt = if let Some(bp) = disp.bounds_phys {
                            Point {
                                x: bp.x + bp.width / 2,
                                y: bp.y + bp.height / 2,
                            }
                        } else {
                            Point {
                                x: ((disp.bounds.x + disp.bounds.width / 2) as f64 * sf).round() as i32,
                                y: ((disp.bounds.y + disp.bounds.height / 2) as f64 * sf).round() as i32,
                            }
                        };
                        let dodge_rect = if run_dodge {
                            let collapsed = compute_dock_bounds(disp.work_area, &layout, false, 600, false);
                            let pill = compute_dock_visual_rect(collapsed, &layout);
                            let (left, top) = if let Some(wp) = disp.work_phys {
                                (
                                    wp.x + ((pill.x - disp.work_area.x) as f64 * sf).round() as i32,
                                    wp.y + ((pill.y - disp.work_area.y) as f64 * sf).round() as i32,
                                )
                            } else {
                                (
                                    (pill.x as f64 * sf).round() as i32,
                                    (pill.y as f64 * sf).round() as i32,
                                )
                            };
                            let right = left + (pill.width as f64 * sf).round() as i32;
                            let bottom = top + (pill.height as f64 * sf).round() as i32;
                            Some(windows::Win32::Foundation::RECT {
                                left,
                                top,
                                right,
                                bottom,
                            })
                        } else {
                            None
                        };
                        let outcome = platform::probe_foreground_and_dodge(
                            std::process::id(),
                            target_pt,
                            dodge_rect,
                            &exclude_apps,
                        );
                        let mut need_show = false;
                        let mut need_hide = false;
                        let mut tb_need_show = false;
                        let mut tb_need_hide = false;
                        let main_vis_now = is_window_visible_fast(&win);
                        let tb_vis_now = app
                            .get_webview_window("topbar")
                            .map(|tb| is_window_visible_fast(&tb))
                            .unwrap_or(false);
                        {
                            let mut g = state.lock_ok();
                            if !outcome.own {
                                if top_bar_enabled {
                                    let tb_was_hidden = g.top_bar_fullscreen_policy.should_hide();
                                    g.top_bar_fullscreen_policy.update(outcome.fullscreen);
                                    if g.top_bar_fullscreen_policy.should_hide() {
                                        tb_need_hide = true;
                                    } else if tb_was_hidden {
                                        tb_need_show = true;
                                    }
                                } else {
                                    g.top_bar_fullscreen_policy.update(false);
                                }
                                if fs_hide {
                                    let covers = outcome.fullscreen || outcome.covering;
                                    let was_active = g.dock_immersive.is_active();
                                    g.fullscreen_policy.update(outcome.fullscreen);
                                    g.dock_immersive.update(covers);
                                    if covers {
                                        let modal_busy = expanded || ctx_open || pop_open || g.settings_open;
                                        if modal_busy {
                                            // Never yank the Dock away while a launcher/stack/menu is open.
                                            g.dock_immersive.reveal();
                                        } else if !was_active {
                                            // Entering fullscreen/maximized: hide toward the docked edge
                                            // and wait for the pointer to rest on that edge to peek out.
                                            g.dock_peek_policy.reset();
                                            if !g.dock_immersive.is_revealed() {
                                                need_hide = true;
                                            }
                                        } else if !g.dock_immersive.is_revealed() && main_vis_now {
                                            need_hide = true;
                                        }
                                    } else if was_active {
                                        g.dock_peek_policy.reset();
                                        g.auto_hide_policy.reset();
                                        if !g.is_effective_auto_hide() {
                                            need_show = true;
                                        }
                                    }
                                } else {
                                    g.dock_immersive.update(false);
                                    g.dock_peek_policy.reset();
                                }
                            } else if settings_open {
                                // Only force-reveal for Settings preview while our own window is
                                // actually in the foreground (never cover an external fullscreen Edge/game),
                                // and only call set_dock_visible when actually hidden to avoid spamming events.
                                let was_hidden = g.dock_immersive.should_hide();
                                let tb_was_hidden = g.top_bar_fullscreen_policy.should_hide();
                                g.fullscreen_policy.update(false);
                                g.dock_immersive.update(false);
                                g.dock_peek_policy.reset();
                                g.top_bar_fullscreen_policy.update(false);
                                if was_hidden || !main_vis_now {
                                    need_show = true;
                                }
                                if top_bar_enabled && (tb_was_hidden || !tb_vis_now) {
                                    tb_need_show = true;
                                }
                            }
                            if run_dodge && outcome.occluded != g.dodge_occluded {
                                g.dodge_occluded = outcome.occluded;
                                if !g.dodge_occluded
                                    && !g.auto_hide
                                    && !g.dock_immersive.should_hide()
                                    && !expanded
                                    && !settings_open
                                {
                                    g.auto_hide_policy.reset();
                                    need_show = true;
                                }
                            }
                        }
                        let mut game_mode_emit: Option<bool> = None;
                        {
                            let mut g = state.lock_ok();
                            let next_gm = g.fullscreen_policy.is_active();
                            if next_gm != g.game_mode_active {
                                g.game_mode_active = next_gm;
                                game_mode_emit = Some(next_gm);
                            }
                        }
                        if let Some(gm) = game_mode_emit {
                            crate::win_switcher::set_suppressed(gm);
                            let _ = app.emit("dock:game-mode", gm);
                        }
                        if need_hide {
                            set_dock_visible(&win, false);
                            last_ignore_cursor = None;
                        } else if need_show {
                            set_dock_visible(&win, true);
                        }
                        if let Some(tb) = app.get_webview_window("topbar") {
                            if tb_need_hide {
                                set_dock_visible(&tb, false);
                            } else if tb_need_show {
                                set_dock_visible(&tb, true);
                            }
                        }
                        if tb_need_hide || tb_need_show {
                            for sec_i in 1..=7 {
                                if let Some(stb) = app.get_webview_window(&format!("topbar-{sec_i}")) {
                                    set_dock_visible(&stb, tb_need_show && !tb_need_hide);
                                }
                            }
                        }
                    }
                }

                // Anti-"desktop flash" Win+D guard: runs AFTER the fullscreen probe so we never
                // reassert HWND_TOPMOST on top of a newly fullscreen Edge/game window. Periodic
                // heartbeats pass `force = false` and skip windows already marked WS_EX_TOPMOST.
                let desktop_fg = fg_changed
                    && last_topmost_guard.elapsed() >= Duration::from_millis(120)
                    && platform::is_desktop_shell_foreground();
                if desktop_fg || last_topmost_guard.elapsed() >= Duration::from_millis(2500) {
                    last_topmost_guard = Instant::now();
                    reassert_all_overlays_topmost_inner(&app, &state, desktop_fg);
                }

                // Cursor check: pixel-accurate transparent click-through + cursor display switch + auto-hide.
                // Settings is an independent native window, so keep it from suppressing click-through
                // on the Dock's transparent headroom while still pausing auto-hide for live preview.
                let modal_open = expanded || ctx_open || pop_open || preview_open || settings_open;
                let click_modal_open = expanded || ctx_open || pop_open;
                // Keep cursor-display switching active even while the floating Settings window is open
                // so users immediately see multi-monitor cursor following take effect.
                let cursor_switch_allowed = !expanded && !ctx_open && !pop_open && !preview_open && display_mode == "cursor";
                let cursor_phys = platform::cursor_phys_point();
                let lbutton = platform::is_left_mouse_down();
                let cursor_moved = cursor_phys != last_cursor_phys;
                let inputs_changed = cursor_moved
                    || lbutton != last_lbutton
                    || hit_version != last_hit_version
                    || click_modal_open != last_modal_open;
                if inputs_changed {
                    last_activity_at = Instant::now();
                }
                last_cursor_phys = cursor_phys;
                last_lbutton = lbutton;
                last_hit_version = hit_version;
                last_modal_open = click_modal_open;

                let visible = is_window_visible_fast(&win);
                let (strict_fs_active, immersive_active, immersive_hidden, effective_auto) = {
                    let g = state.lock_ok();
                    (
                        g.fullscreen_policy.is_active(),
                        g.dock_immersive.is_active(),
                        g.dock_immersive.should_hide(),
                        g.is_effective_auto_hide(),
                    )
                };
                if immersive_hidden && preview_open {
                    hide_preview_window(&app, &state);
                }
                if !modal_open && immersive_hidden && visible {
                    set_dock_visible(&win, false);
                    last_ignore_cursor = None;
                }

                // Multi-monitor cursor follow uses physical coordinates directly so mixed-DPI
                // displays whose DIP ranges overlap never misroute or bounce.
                if cursor_switch_allowed {
                    if let Some((px, py)) = cursor_phys {
                        let switched = {
                            let mut g = state.lock_ok();
                            if let Some(chosen) = select_display_by_phys(
                                "cursor",
                                displays,
                                Some(Point { x: px, y: py }),
                                g.current_display_id.as_deref(),
                            ) {
                                if g.current_display_id.as_deref() != Some(chosen.id.as_str()) {
                                    g.current_display_id = Some(chosen.id.clone());
                                    g.auto_hide_policy.reset();
                                    g.dodge_occluded = false;
                                    true
                                } else {
                                    false
                                }
                            } else {
                                false
                            }
                        };
                        if switched {
                            last_probe = Instant::now() - Duration::from_secs(10);
                            last_ignore_cursor = None;
                            apply_dock_bounds(&win, &state, &app);
                            let should_show_now = {
                                let g = state.lock_ok();
                                (!g.is_effective_auto_hide()
                                    || g.is_settings_preview_active(now_ms()))
                                    && !g.dock_immersive.should_hide()
                            };
                            if should_show_now && !is_window_visible_fast(&win) {
                                set_dock_visible(&win, true);
                            }
                        }
                    }
                }

                let game_guard = if !modal_open && (immersive_active || effective_auto || display_mode == "all") {
                    platform::query_game_pointer_guard(strict_fs_active)
                } else {
                    EdgePeekGuard::default()
                };

                if !modal_open && immersive_active {
                    // macOS-style fullscreen Dock: stay tucked off the docked screen edge for
                    // normal maximized desktop apps, but suppress accidental edge-peeks during
                    // fullscreen/D3D games, hidden/clipped 3D game cursors, or held mouse drags.
                    let cur_vis = is_window_visible_fast(&win);
                    let peek_guard = EdgePeekGuard {
                        strict_fullscreen: strict_fs_active,
                        ..game_guard
                    };
                    if should_suppress_edge_peek(peek_guard, cur_vis) {
                        let hard_block = peek_guard.strict_fullscreen
                            || peek_guard.d3d_fullscreen
                            || peek_guard.cursor_hidden;
                        {
                            let mut g = state.lock_ok();
                            g.dock_peek_policy.reset();
                            if !cur_vis || hard_block {
                                g.dock_immersive.set_revealed(false);
                            }
                        }
                        if cur_vis && hard_block {
                            set_dock_visible(&win, false);
                            last_ignore_cursor = None;
                        }
                    } else if let Some(cursor) = platform::cursor_dip_point(displays) {
                        let desired = {
                            let mut g = state.lock_ok();
                            let disp = cursor_phys
                                .and_then(|(px, py)| {
                                    select_display_by_phys(
                                        &g.display_mode,
                                        displays,
                                        Some(Point { x: px, y: py }),
                                        g.current_display_id.as_deref(),
                                    )
                                })
                                .or_else(|| {
                                    select_display(
                                        &g.display_mode,
                                        displays,
                                        Some(cursor),
                                        g.current_display_id.as_deref(),
                                    )
                                })
                                .cloned();
                            if let Some(d) = disp {
                                let bounds = compute_dock_bounds(
                                    d.work_area,
                                    &g.layout,
                                    false,
                                    g.panel_height,
                                    false,
                                );
                                let pos = g.layout.position;
                                let want = g.dock_peek_policy.update_screen_edge(
                                    cursor,
                                    bounds,
                                    d.bounds,
                                    d.work_area,
                                    cur_vis,
                                    now_ms(),
                                    pos,
                                    IMMERSIVE_PEEK_DWELL_MS,
                                );
                                g.dock_immersive.set_revealed(want);
                                want
                            } else {
                                cur_vis
                            }
                        };
                        if desired != cur_vis {
                            set_dock_visible(&win, desired);
                            if !desired {
                                last_ignore_cursor = None;
                            }
                        }
                    }
                } else if !modal_open && effective_auto {
                    let cur_vis = is_window_visible_fast(&win);
                    let auto_guard = EdgePeekGuard {
                        strict_fullscreen: false,
                        ..game_guard
                    };
                    if !cur_vis && should_suppress_edge_peek(auto_guard, false) {
                        let mut g = state.lock_ok();
                        g.auto_hide_policy.reset();
                    } else if let Some(cursor) = platform::cursor_dip_point(displays) {
                        let desired = {
                            let mut g = state.lock_ok();
                            let disp = cursor_phys
                                .and_then(|(px, py)| {
                                    select_display_by_phys(
                                        &g.display_mode,
                                        displays,
                                        Some(Point { x: px, y: py }),
                                        g.current_display_id.as_deref(),
                                    )
                                })
                                .or_else(|| {
                                    select_display(
                                        &g.display_mode,
                                        displays,
                                        Some(cursor),
                                        g.current_display_id.as_deref(),
                                    )
                                })
                                .cloned();
                            if let Some(d) = disp {
                                let bounds = compute_dock_bounds(
                                    d.work_area,
                                    &g.layout,
                                    false,
                                    g.panel_height,
                                    false,
                                );
                                let pos = g.layout.position;
                                g.auto_hide_policy.update(
                                    cursor,
                                    bounds,
                                    d.bounds,
                                    d.work_area,
                                    cur_vis,
                                    now_ms(),
                                    pos,
                                )
                            } else {
                                cur_vis
                            }
                        };
                        if desired != cur_vis {
                            set_dock_visible(&win, desired);
                            if !desired {
                                last_ignore_cursor = None;
                            }
                        }
                    }
                }

                // Pixel-accurate click-through for transparent Dock magnification headroom & margins
                if is_window_visible_fast(&win) && (inputs_changed || last_ignore_cursor.is_none()) {
                    let desired_ignore = if click_modal_open {
                        false
                    } else if let Some((px, py)) = cursor_phys {
                        let currently_interactive = last_ignore_cursor == Some(false);
                        let g = state.lock_ok();
                        if let Some(dock_bounds) = g.dock_bounds_phys {
                            should_ignore_cursor_events(
                                Point { x: px, y: py },
                                dock_bounds,
                                &g.hit_rects_phys,
                                g.dock_scale_factor,
                                &g.layout,
                                currently_interactive,
                                lbutton,
                                false,
                            )
                        } else {
                            false
                        }
                    } else {
                        false
                    };
                    if last_ignore_cursor != Some(desired_ignore) {
                        if set_click_through(&win, desired_ignore) {
                            last_ignore_cursor = Some(desired_ignore);
                        }
                    }
                }

                // Independent click-through, auto-hide & fullscreen/dodge management for secondary mirror Docks
                if display_mode == "all" {
                    let mirror_labels: Vec<String> = state
                        .lock()
                        .map(|g| g.mirrors.keys().cloned().collect())
                        .unwrap_or_default();
                    let cursor_dip = platform::cursor_dip_point(displays);
                    for mlabel in mirror_labels {
                        let Some(mwin) = app.get_webview_window(&mlabel) else {
                            continue;
                        };
                        let (m_disp_id, m_expanded, m_popover, m_bounds_phys, m_hit_rects, m_sf, m_layout, m_last_ign, m_auto_hide_global) = {
                            let g = state.lock_ok();
                            let Some(m) = g.mirrors.get(&mlabel) else {
                                continue;
                            };
                            (
                                m.display_id.clone(),
                                m.expanded,
                                m.popover_open,
                                m.dock_bounds_phys,
                                m.hit_rects_phys.clone(),
                                m.dock_scale_factor,
                                g.layout.clone(),
                                m.last_ignore_cursor,
                                g.auto_hide,
                            )
                        };
                        let m_modal = m_expanded || ctx_open || m_popover || settings_open;
                        let Some(disp) = displays.iter().find(|d| d.id == m_disp_id) else {
                            continue;
                        };

                        if (fs_hide || dodge) && (full_probe_due || (fs_hide && fast_fs_due)) {
                            let m_run_dodge = dodge && full_probe_due;
                            let sf = disp.scale_factor.max(0.5);
                            let target_pt = if let Some(bp) = disp.bounds_phys {
                                Point { x: bp.x + bp.width / 2, y: bp.y + bp.height / 2 }
                            } else {
                                Point {
                                    x: ((disp.bounds.x + disp.bounds.width / 2) as f64 * sf).round() as i32,
                                    y: ((disp.bounds.y + disp.bounds.height / 2) as f64 * sf).round() as i32,
                                }
                            };
                            let dodge_rect = if m_run_dodge {
                                let collapsed = compute_dock_bounds(disp.work_area, &m_layout, false, 600, false);
                                let pill = compute_dock_visual_rect(collapsed, &m_layout);
                                let (left, top) = if let Some(wp) = disp.work_phys {
                                    (
                                        wp.x + ((pill.x - disp.work_area.x) as f64 * sf).round() as i32,
                                        wp.y + ((pill.y - disp.work_area.y) as f64 * sf).round() as i32,
                                    )
                                } else {
                                    ((pill.x as f64 * sf).round() as i32, (pill.y as f64 * sf).round() as i32)
                                };
                                Some(windows::Win32::Foundation::RECT {
                                    left,
                                    top,
                                    right: left + (pill.width as f64 * sf).round() as i32,
                                    bottom: top + (pill.height as f64 * sf).round() as i32,
                                })
                            } else {
                                None
                            };
                            let m_excludes = state
                                .lock()
                                .map(|g| g.dodge_exclude_apps.clone())
                                .unwrap_or_default();
                            let outcome = platform::probe_foreground_and_dodge(
                                std::process::id(),
                                target_pt,
                                dodge_rect,
                                &m_excludes,
                            );
                            let mut m_need_show = false;
                            let mut m_need_hide = false;
                            let m_vis_now = is_window_visible_fast(&mwin);
                            if let Ok(mut g) = state.lock() {
                                let app_settings_open = g.settings_open;
                                if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                    if fs_hide && !outcome.own {
                                        let covers = outcome.fullscreen || outcome.covering;
                                        let was_active = m.fullscreen_policy.is_active();
                                        m.strict_fullscreen = outcome.fullscreen;
                                        m.fullscreen_policy.update(covers);
                                        if covers {
                                            let modal_busy = m_expanded || m_popover || app_settings_open;
                                            if modal_busy {
                                                m.fullscreen_policy.reveal();
                                            } else if !was_active {
                                                m.peek_policy.reset();
                                                if !m.fullscreen_policy.is_revealed() {
                                                    m_need_hide = true;
                                                }
                                            } else if !m.fullscreen_policy.is_revealed() && m_vis_now {
                                                m_need_hide = true;
                                            }
                                        } else if was_active {
                                            m.peek_policy.reset();
                                            m.auto_hide_policy.reset();
                                            if !m_auto_hide_global {
                                                m_need_show = true;
                                            }
                                        }
                                    } else if outcome.own && settings_open {
                                        let was_h = m.fullscreen_policy.should_hide();
                                        m.strict_fullscreen = false;
                                        m.fullscreen_policy.update(false);
                                        m.peek_policy.reset();
                                        if was_h || !m_vis_now {
                                            m_need_show = true;
                                        }
                                    } else if !fs_hide {
                                        m.strict_fullscreen = false;
                                    }
                                    if m_run_dodge && outcome.occluded != m.dodge_occluded {
                                        m.dodge_occluded = outcome.occluded;
                                        if !m.dodge_occluded
                                            && !m_auto_hide_global
                                            && !m.fullscreen_policy.should_hide()
                                            && !m_expanded
                                            && !settings_open
                                        {
                                            m.auto_hide_policy.reset();
                                            m_need_show = true;
                                        }
                                    }
                                }
                            }
                            if m_need_hide {
                                set_dock_visible(&mwin, false);
                                if let Ok(mut g) = state.lock() {
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        m.last_ignore_cursor = None;
                                    }
                                }
                            } else if m_need_show {
                                set_dock_visible(&mwin, true);
                            }
                        }

                        let (m_strict_fs, m_fs_active, m_fs_hidden, m_eff_auto) = {
                            let g = state.lock_ok();
                            if let Some(m) = g.mirrors.get(&mlabel) {
                                (
                                    m.strict_fullscreen,
                                    m.fullscreen_policy.is_active(),
                                    m.fullscreen_policy.should_hide(),
                                    g.auto_hide || (g.dodge_window && m.dodge_occluded),
                                )
                            } else {
                                (false, false, false, false)
                            }
                        };
                        if !m_modal && m_fs_active {
                            let cur_vis = is_window_visible_fast(&mwin);
                            let m_peek_guard = EdgePeekGuard {
                                strict_fullscreen: m_strict_fs,
                                ..game_guard
                            };
                            if should_suppress_edge_peek(m_peek_guard, cur_vis) {
                                let hard_block = m_peek_guard.strict_fullscreen
                                    || m_peek_guard.d3d_fullscreen
                                    || m_peek_guard.cursor_hidden;
                                if let Ok(mut g) = state.lock() {
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        m.peek_policy.reset();
                                        if !cur_vis || hard_block {
                                            m.fullscreen_policy.set_revealed(false);
                                        }
                                        if cur_vis && hard_block {
                                            m.last_ignore_cursor = None;
                                        }
                                    }
                                }
                                if cur_vis && hard_block {
                                    set_dock_visible(&mwin, false);
                                }
                            } else if let Some(cur_dip) = cursor_dip {
                                let desired = {
                                    let mut g = state.lock_ok();
                                    let pos = g.layout.position;
                                    let bounds = compute_dock_bounds(disp.work_area, &g.layout, false, 600, false);
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        let want = m.peek_policy.update_screen_edge(
                                            cur_dip,
                                            bounds,
                                            disp.bounds,
                                            disp.work_area,
                                            cur_vis,
                                            now_ms(),
                                            pos,
                                            IMMERSIVE_PEEK_DWELL_MS,
                                        );
                                        m.fullscreen_policy.set_revealed(want);
                                        want
                                    } else {
                                        cur_vis
                                    }
                                };
                                if desired != cur_vis {
                                    set_dock_visible(&mwin, desired);
                                    if !desired {
                                        if let Ok(mut g) = state.lock() {
                                            if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                                m.last_ignore_cursor = None;
                                            }
                                        }
                                    }
                                }
                            } else if m_fs_hidden && is_window_visible_fast(&mwin) {
                                set_dock_visible(&mwin, false);
                            }
                        } else if !m_modal && m_eff_auto {
                            let cur_vis = is_window_visible_fast(&mwin);
                            let m_auto_guard = EdgePeekGuard {
                                strict_fullscreen: false,
                                ..game_guard
                            };
                            if !cur_vis && should_suppress_edge_peek(m_auto_guard, false) {
                                if let Ok(mut g) = state.lock() {
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        m.auto_hide_policy.reset();
                                    }
                                }
                            } else if let Some(cur_dip) = cursor_dip {
                                let desired = {
                                    let mut g = state.lock_ok();
                                    let pos = g.layout.position;
                                    let bounds = compute_dock_bounds(disp.work_area, &g.layout, false, 600, false);
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        m.auto_hide_policy.update(
                                            cur_dip,
                                            bounds,
                                            disp.bounds,
                                            disp.work_area,
                                            cur_vis,
                                            now_ms(),
                                            pos,
                                        )
                                    } else {
                                        cur_vis
                                    }
                                };
                                if desired != cur_vis {
                                    set_dock_visible(&mwin, desired);
                                    if !desired {
                                        if let Ok(mut g) = state.lock() {
                                            if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                                m.last_ignore_cursor = None;
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        if is_window_visible_fast(&mwin) {
                            let m_click_modal = m_expanded || ctx_open || m_popover;
                            let desired_ignore = if m_click_modal {
                                false
                            } else if let (Some((px, py)), Some(mb)) = (cursor_phys, m_bounds_phys) {
                                should_ignore_cursor_events(
                                    Point { x: px, y: py },
                                    mb,
                                    &m_hit_rects,
                                    m_sf,
                                    &m_layout,
                                    m_last_ign == Some(false),
                                    lbutton,
                                    false,
                                )
                            } else {
                                false
                            };
                            if m_last_ign != Some(desired_ignore) && set_click_through(&mwin, desired_ignore) {
                                if let Ok(mut g) = state.lock() {
                                    if let Some(m) = g.mirrors.get_mut(&mlabel) {
                                        m.last_ignore_cursor = Some(desired_ignore);
                                    }
                                }
                            }
                        }
                    }
                }

                // v0.30.0: Desktop Widgets dedicated window pixel-accurate click-through
                if let Some(wwin) = app.get_webview_window("widgets") {
                    if is_window_visible_fast(&wwin) {
                        let desired_w_ignore = if let Some((px, py)) = cursor_phys {
                            let g = state.lock_ok();
                            if let Some(wb) = g.widgets_bounds_phys {
                                let lx = px - wb.x;
                                let ly = py - wb.y;
                                !g.widgets_hit_rects_phys.iter().any(|r| {
                                    lx >= r.x && lx < r.x + r.width && ly >= r.y && ly < r.y + r.height
                                })
                            } else {
                                true
                            }
                        } else {
                            true
                        };
                        if last_widgets_ignore != Some(desired_w_ignore)
                            && set_click_through(&wwin, desired_w_ignore)
                        {
                            last_widgets_ignore = Some(desired_w_ignore);
                        }
                    }
                } else {
                    last_widgets_ignore = None;
                }

                // Glass Notifications dedicated window pixel-accurate click-through
                if let Some(nwin) = app.get_webview_window("notifications") {
                    if strict_fs_active {
                        if is_window_visible_fast(&nwin) {
                            set_dock_visible(&nwin, false);
                        }
                        last_notif_ignore = None;
                    } else {
                        if !is_window_visible_fast(&nwin) {
                            set_dock_visible(&nwin, true);
                        }
                        let desired_n_ignore = if let Some((px, py)) = cursor_phys {
                            let g = state.lock_ok();
                            if let Some(nb) = g.notifications_bounds_phys {
                                let lx = px - nb.x;
                                let ly = py - nb.y;
                                !g.notifications_hit_rects_phys.iter().any(|r| {
                                    lx >= r.x && lx < r.x + r.width && ly >= r.y && ly < r.y + r.height
                                })
                            } else {
                                true
                            }
                        } else {
                            true
                        };
                        if last_notif_ignore != Some(desired_n_ignore)
                            && set_click_through(&nwin, desired_n_ignore)
                        {
                            last_notif_ignore = Some(desired_n_ignore);
                        }
                    }
                } else {
                    last_notif_ignore = None;
                }

                // v0.30.0 / v0.31.0: Shift-Drag Glass Snap Zones (6 layouts + custom ratio + ultra-light snapzones.html)
                let (sz_enabled, sz_layout, sz_ratio) = state
                    .lock()
                    .map(|g| (g.snap_zones_enabled, g.snap_zones_layout.clone(), g.snap_zones_ratio))
                    .unwrap_or((false, "code-browse".into(), 65));
                if sz_enabled && !strict_fs_active && !modal_open {
                    let shift_drag = lbutton && platform::is_shift_down();
                    if shift_drag {
                        if snap_drag_hwnd.is_none() {
                            snap_drag_hwnd = platform::foreground_drag_hwnd(std::process::id());
                            snap_drag_start = cursor_phys;
                        }
                        if let (Some(_drag_h), Some((sx, sy)), Some((px, py))) =
                            (snap_drag_hwnd, snap_drag_start, cursor_phys)
                        {
                            let dist = (px - sx).abs() + (py - sy).abs();
                            if snap_overlay_active || dist > 12 {
                                if let Some(disp) = select_display_by_phys(
                                    "cursor",
                                    displays,
                                    Some(Point { x: px, y: py }),
                                    None,
                                )
                                .or_else(|| displays.first())
                                {
                                    let sf = disp.scale_factor.max(0.5);
                                    let work_dip = disp.work_area;
                                    let work_phys = disp.work_phys.unwrap_or(Rect {
                                        x: (work_dip.x as f64 * sf).round() as i32,
                                        y: (work_dip.y as f64 * sf).round() as i32,
                                        width: (work_dip.width as f64 * sf).round() as i32,
                                        height: (work_dip.height as f64 * sf).round() as i32,
                                    });
                                    let (hit_idx, zones) = crate::state::resolve_snap_zone_hit(
                                        &sz_layout, sz_ratio, work_phys, px, py,
                                    );
                                    let changed = !snap_overlay_active
                                        || hit_idx != snap_active_zone
                                        || zones != snap_last_zones;
                                    snap_overlay_active = true;
                                    snap_active_zone = hit_idx;
                                    snap_last_zones = zones.clone();
                                    if changed {
                                        let sz_win = if let Some(w) = app.get_webview_window("snapzones") {
                                            Some(w)
                                        } else {
                                            tauri::WebviewWindowBuilder::new(
                                                &app,
                                                "snapzones",
                                                tauri::WebviewUrl::App("snapzones.html".into()),
                                            )
                                            .title("Lume Snap Zones")
                                            .inner_size(work_dip.width as f64, work_dip.height as f64)
                                            .decorations(false)
                                            .transparent(true)
                                            .always_on_top(true)
                                            .skip_taskbar(true)
                                            .shadow(false)
                                            .resizable(false)
                                            .visible(false)
                                            .build()
                                            .ok()
                                        };
                                        if let Some(w) = sz_win {
                                            register_window_hwnd(&w);
                                            let _ = set_click_through(&w, true);
                                            apply_rect_to_window(&w, work_dip, work_phys, true);
                                            set_dock_visible(&w, true);
                                            let rel_zones: Vec<serde_json::Value> = zones
                                                .iter()
                                                .enumerate()
                                                .map(|(zi, z)| {
                                                    serde_json::json!({
                                                        "index": zi,
                                                        "leftPct": ((z.x - work_phys.x) as f64 / work_phys.width.max(1) as f64) * 100.0,
                                                        "topPct": ((z.y - work_phys.y) as f64 / work_phys.height.max(1) as f64) * 100.0,
                                                        "widthPct": (z.width as f64 / work_phys.width.max(1) as f64) * 100.0,
                                                        "heightPct": (z.height as f64 / work_phys.height.max(1) as f64) * 100.0,
                                                    })
                                                })
                                                .collect();
                                            let _ = w.emit(
                                                "dock:snap-zones-state",
                                                serde_json::json!({
                                                    "visible": true,
                                                    "layout": sz_layout,
                                                    "ratio": sz_ratio,
                                                    "activeIndex": hit_idx,
                                                    "zones": rel_zones,
                                                }),
                                            );
                                        }
                                    }
                                }
                            }
                        }
                    } else if snap_overlay_active || snap_drag_hwnd.is_some() {
                        if snap_overlay_active && !lbutton {
                            if let (Some(hwnd_val), Some(idx)) = (snap_drag_hwnd, snap_active_zone) {
                                if let Some(z) = snap_last_zones.get(idx).copied() {
                                    let _ = crate::win_windows::snap_window_to_rect(
                                        hwnd_val, z.x, z.y, z.width, z.height,
                                    );
                                }
                            }
                        }
                        if snap_overlay_active {
                            if let Some(w) = app.get_webview_window("snapzones") {
                                let _ = w.emit(
                                    "dock:snap-zones-state",
                                    serde_json::json!({ "visible": false }),
                                );
                                set_dock_visible(&w, false);
                            }
                        }
                        snap_overlay_active = false;
                        snap_drag_hwnd = None;
                        snap_drag_start = None;
                        snap_active_zone = None;
                        snap_last_zones.clear();
                    }
                } else if snap_overlay_active {
                    if let Some(w) = app.get_webview_window("snapzones") {
                        set_dock_visible(&w, false);
                    }
                    snap_overlay_active = false;
                    snap_drag_hwnd = None;
                    snap_drag_start = None;
                    snap_active_zone = None;
                    snap_last_zones.clear();
                }

                // boring.notch-style Drag-to-Top Drop Notch detector (Provider-gated):
                // Opens the Dynamic Island file tray automatically when dragging toward screen top-center.
                let want_drop_notch =
                    providers.is_active(crate::providers::ProviderKind::DropNotch)
                        && !boss_hidden
                        && !strict_fs_active
                        && !snap_overlay_active
                        && !expanded;
                if want_drop_notch {
                    if let Some(primary_disp) =
                        displays.iter().find(|d| d.primary).or_else(|| displays.first())
                    {
                        let mon_phys = primary_disp.bounds_phys.unwrap_or(primary_disp.bounds);
                        let pt = cursor_phys.map(|(x, y)| Point { x, y });
                        if let Some(active) = drop_notch_detector.update(
                            pt,
                            lbutton,
                            mon_phys,
                            primary_disp.scale_factor,
                        ) {
                            providers.record_sample(crate::providers::ProviderKind::DropNotch);
                            if active && !top_bar_enabled {
                                let _ = set_click_through(&win, false);
                                last_ignore_cursor = Some(false);
                            }
                            let _ = app.emit(
                                "dock:drop-notch-hover",
                                serde_json::json!({ "active": active }),
                            );
                        }
                    }
                } else if drop_notch_detector.reset() {
                    let _ = app.emit(
                        "dock:drop-notch-hover",
                        serde_json::json!({ "active": false }),
                    );
                }

                // Live SMTC + desktop player media bar polling: dispatched asynchronously via
                // single-flight `spawn_blocking` so stalled WinRT SMTC / audiosrv COM RPCs under
                // heavy games/emulators (e.g. LOL + MuMu) can NEVER freeze the monitor thread,
                // click-through, or auto-hide. Suspended during fullscreen Game Mode for 0% CPU.
                if (media_enabled || top_bar_enabled)
                    && !expanded
                    && !strict_fs_active
                    && (win.is_visible().unwrap_or(false) || top_bar_enabled)
                    && last_media.elapsed() >= Duration::from_secs(2)
                {
                    use std::sync::atomic::Ordering;
                    last_media = Instant::now();
                    if media_in_flight
                        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                        .is_ok()
                    {
                        let app_m = app.clone();
                        let last_m = last_media_state.clone();
                        let flag_m = media_in_flight.clone();
                        let prov_m = providers.clone();
                        tauri::async_runtime::spawn_blocking(move || {
                            struct MediaGuard(Arc<std::sync::atomic::AtomicBool>);
                            impl Drop for MediaGuard {
                                fn drop(&mut self) {
                                    self.0.store(false, Ordering::SeqCst);
                                }
                            }
                            let _guard = MediaGuard(flag_m);
                            let next = crate::win_shell::query_media_state();
                            prov_m.record_sample(crate::providers::ProviderKind::Media);
                            let changed = if let Ok(mut prev) = last_m.lock() {
                                if *prev != next {
                                    *prev = next.clone();
                                    true
                                } else {
                                    false
                                }
                            } else {
                                false
                            };
                            if changed {
                                let _ = app_m.emit("dock:media-state", next);
                            }
                        });
                    }
                }
            }
            #[cfg(not(windows))]
            {
                let _ = (
                    &events,
                    &providers,
                    &mut last_probe,
                    &mut last_media,
                    &mut last_displays_at,
                    &mut last_dirty_emit,
                    &mut cached_displays,
                    &mut last_fg_seq,
                    &mut last_list_seq,
                    &mut last_cursor_phys,
                    &mut last_lbutton,
                    &mut last_hit_version,
                    &mut last_modal_open,
                    &mut last_ignore_cursor,
                    &mut last_media_state,
                    _auto_hide,
                    dodge,
                    fs_hide,
                    display_mode,
                    media_enabled,
                    top_bar_enabled,
                    expanded,
                    ctx_open,
                    pop_open,
                    settings_open,
                    hit_version,
                );
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn overlay_and_desktop_pet_filter_ignores_unity_pets_and_preserves_normal_games() {
        // Click-through or layered transparent desktop overlays are always excluded.
        assert!(is_transparent_overlay_or_pet(0x20, false, "UnityWndClass", "Game", "C:\\x.exe", &[]));
        assert!(is_transparent_overlay_or_pet(0, true, "UnityWndClass", "角色屋 桌面伙伴 Demo", "C:\\CharaRoom\\CharaRoom.exe", &[]));
        // Built-in desktop pet name / title match even if transparency flags toggle on drag.
        assert!(is_transparent_overlay_or_pet(0, false, "UnityWndClass", "角色屋 桌面伙伴 Demo", "C:\\Steam\\App.exe", &[]));
        assert!(is_transparent_overlay_or_pet(0, false, "UnityWndClass", "DesktopMate", "C:\\Steam\\DesktopMate.exe", &[]));
        // User-supplied exclusion entry matches exe or title.
        assert!(is_transparent_overlay_or_pet(
            0,
            false,
            "UnityWndClass",
            "MyCustomPet",
            "C:\\Pets\\CustomPet.exe",
            &["custompet.exe".into()]
        ));
        // Standard opaque fullscreen Unity game MUST NOT be excluded.
        assert!(!is_transparent_overlay_or_pet(
            0,
            false,
            "UnityWndClass",
            "Hollow Knight",
            "C:\\Steam\\hollow_knight.exe",
            &[]
        ));
    }

    #[test]
    fn fullscreen_geometry_detects_edge_f11_and_rejects_normal_maximized_windows() {
        let mon = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let work_topbar = Rect { x: 0, y: 40, width: 1920, height: 1000 };
        let work_full = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let ws_caption = 0x00C0_0000u32;

        // 1. Classic borderless fullscreen game.
        assert!(is_fullscreen_window_geometry(mon, mon, mon, work_topbar, 0, false));
        // 2. Microsoft Edge F11 / HTML5 video fullscreen launched from a maximized window
        //    (may keep WS_MAXIMIZE or WS_CAPTION while snapping flush to rcMonitor past rcWork).
        assert!(is_fullscreen_window_geometry(mon, mon, mon, work_topbar, 0, true));
        assert!(is_fullscreen_window_geometry(mon, mon, mon, work_topbar, ws_caption, true));
        assert!(is_fullscreen_window_geometry(mon, mon, mon, work_topbar, ws_caption, false));
        // 3. Normal maximized Edge under the 32px Top Bar stays below rcWork.y -> NOT fullscreen.
        let edge_max_vis = Rect { x: 0, y: 40, width: 1920, height: 1000 };
        let edge_max_win = Rect { x: -8, y: 32, width: 1936, height: 1016 };
        assert!(!is_fullscreen_window_geometry(edge_max_win, edge_max_vis, mon, work_topbar, ws_caption, true));
        // 4. Normal maximized Edge when both taskbar & topbar are hidden (rcWork == rcMonitor)
        //    still carries the -8px DWM resize frame overflow -> NOT fullscreen.
        let edge_max_full_win = Rect { x: -8, y: -8, width: 1936, height: 1096 };
        assert!(!is_fullscreen_window_geometry(edge_max_full_win, mon, mon, work_full, ws_caption, true));
        // 5. Normal maximized custom-chrome/frameless desktop apps (QQNT, WeChat, Steam, Discord,
        //    Spotify, Electron) when native taskbar is hidden (`rcWork == rcMonitor`, `is_zoomed == true`,
        //    no `WS_CAPTION`) must NOT be misclassified as strict fullscreen games!
        assert!(!is_fullscreen_window_geometry(mon, mon, mon, work_full, 0, true));
    }

    #[test]
    fn high_dpi_edge_cursor_maps_inside_display_and_clip_guard_avoids_multimonitor_false_positives() {
        // 4K 3840x2160 @ 200% DPI: bottom physical pixel 2159 and right pixel 3839 used to round up
        // to 1080/1920 and fail strict `< display.bounds`, permanently breaking screen-edge reveal.
        let displays = vec![DisplayInfo {
            id: "4k".into(),
            key: "id:4k".into(),
            label: "4K".into(),
            primary: true,
            scale_factor: 2.0,
            bounds: Rect { x: 0, y: 0, width: 1920, height: 1080 },
            work_area: Rect { x: 0, y: 0, width: 1920, height: 1080 },
            bounds_phys: Some(Rect { x: 0, y: 0, width: 3840, height: 2160 }),
            work_phys: Some(Rect { x: 0, y: 0, width: 3840, height: 2160 }),
        }];
        let bottom_right = map_phys_cursor_to_dip(crate::state::Point { x: 3839, y: 2159 }, &displays);
        assert_eq!(bottom_right, crate::state::Point { x: 1919, y: 1079 });

        // Multi-monitor clip guard: normal desktop confining cursor to one display must NOT block edge-peek,
        // whereas strict fullscreen MOBA lock or sub-monitor 3D FPS lock DOES block it.
        let mon = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let virt = Rect { x: 0, y: 0, width: 3840, height: 1080 };
        assert!(!is_cursor_rect_actively_clipped(virt, Some(mon), virt, false));
        assert!(!is_cursor_rect_actively_clipped(mon, Some(mon), virt, false));
        assert!(is_cursor_rect_actively_clipped(mon, Some(mon), virt, true));
        assert!(is_cursor_rect_actively_clipped(Rect { x: 200, y: 200, width: 800, height: 600 }, Some(mon), virt, false));
    }

    #[test]
    fn maximized_work_area_cover_is_detected_for_dock_autohide() {
        let mon = Rect { x: 0, y: 0, width: 2048, height: 1152 };
        // Native Windows taskbar along the top: work area starts at y=48.
        let work = Rect { x: 0, y: 48, width: 2048, height: 1104 };
        let max_vis = work;
        // DWM visual rect is the work area while GetWindowRect keeps the off-screen resize frame.
        let max_win = Rect { x: -7, y: 41, width: 2062, height: 1118 };
        assert!(is_maximized_covering_work_area(max_win, max_vis, mon, work, true));
        // Restored or snapped windows never trigger the fullscreen behaviour.
        let small = Rect { x: 100, y: 100, width: 1200, height: 800 };
        assert!(!is_maximized_covering_work_area(small, small, mon, work, false));
        assert!(!is_maximized_covering_work_area(max_win, max_vis, mon, work, false));
        // Maximized window with a bottom taskbar.
        let work_bottom = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        assert!(is_maximized_covering_work_area(
            Rect { x: -8, y: -8, width: 1936, height: 1056 },
            work_bottom,
            Rect { x: 0, y: 0, width: 1920, height: 1080 },
            work_bottom,
            true
        ));
        // A non-maximized window that merely matches the monitor is not "maximized".
        assert!(!is_maximized_covering_work_area(mon, mon, mon, mon, false));
    }

    #[test]
    fn edge_peek_guard_blocks_games_and_drags_but_allows_normal_maximized_windows() {
        let normal = EdgePeekGuard::default();
        assert!(!should_suppress_edge_peek(normal, false));
        assert!(!should_suppress_edge_peek(normal, true));

        // Strict fullscreen games (exclusive or borderless) always suppress edge-peek.
        let strict_fs = EdgePeekGuard { strict_fullscreen: true, ..Default::default() };
        assert!(should_suppress_edge_peek(strict_fs, false));
        assert!(should_suppress_edge_peek(strict_fs, true));

        // D3D fullscreen / hidden 3D FPS cursor always suppress edge-peek.
        let d3d = EdgePeekGuard { d3d_fullscreen: true, ..Default::default() };
        assert!(should_suppress_edge_peek(d3d, false));
        assert!(should_suppress_edge_peek(d3d, true));
        let hidden_cursor = EdgePeekGuard { cursor_hidden: true, ..Default::default() };
        assert!(should_suppress_edge_peek(hidden_cursor, false));
        assert!(should_suppress_edge_peek(hidden_cursor, true));

        // Clipped game cursor or held mouse drag suppresses revealing a hidden Dock,
        // while never yanking away a visible Dock the user is dragging/clicking on.
        let clipped = EdgePeekGuard { cursor_clipped: true, ..Default::default() };
        assert!(should_suppress_edge_peek(clipped, false));
        assert!(!should_suppress_edge_peek(clipped, true));
        let dragging = EdgePeekGuard { mouse_button_down: true, ..Default::default() };
        assert!(should_suppress_edge_peek(dragging, false));
        assert!(!should_suppress_edge_peek(dragging, true));
    }

    #[test]
    fn adaptive_monitor_sleep_slows_when_paused_or_idle_and_wakes_immediately() {
        assert_eq!(compute_monitor_sleep_ms(true, false, true, 0), 400);
        assert_eq!(compute_monitor_sleep_ms(false, true, true, 0), 400);
        assert_eq!(compute_monitor_sleep_ms(false, false, true, 10_000), 45);
        assert_eq!(compute_monitor_sleep_ms(false, false, false, 500), 45);
        assert_eq!(compute_monitor_sleep_ms(false, false, false, 3_500), 140);
    }

    #[test]
    fn top_notch_drag_detector_requires_armed_drag_from_below_top_edge() {
        let mon = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let mut det = TopNotchDragDetector::default();
        // Clicking directly at top edge without dragging from below must NOT trigger.
        assert_eq!(det.update(Some(Point { x: 960, y: 4 }), true, mon, 1.0), None);
        // Releasing resets cleanly.
        assert_eq!(det.update(Some(Point { x: 960, y: 4 }), false, mon, 1.0), None);
        // Starting drag in desktop area (y=300) arms detector; moving to top-center activates!
        assert_eq!(det.update(Some(Point { x: 900, y: 300 }), true, mon, 1.0), None);
        assert_eq!(det.update(Some(Point { x: 960, y: 8 }), true, mon, 1.0), Some(true));
        // Staying near top-center keeps it active (no duplicate event).
        assert_eq!(det.update(Some(Point { x: 980, y: 60 }), true, mon, 1.0), None);
        // Dropping (lbutton up) releases cleanly.
        assert_eq!(det.update(Some(Point { x: 980, y: 60 }), false, mon, 1.0), Some(false));
    }
}
