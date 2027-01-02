//! Pure fullscreen/dodge geometry heuristics and Win32 window probing, display enumeration,
//! HWND caching, Z-order management, and non-blocking bounds helpers split from `win_monitor.rs`.

use crate::state::{DisplayInfo, Rect};
#[cfg(windows)]
use crate::state::Point;
use std::time::{SystemTime, UNIX_EPOCH};
#[cfg(windows)]
use tauri::{Emitter, WebviewWindow};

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

/// Zero-allocation coarse bounding-box pre-filter for `EnumWindows` dock-dodge checks.
/// Rejects tiny windows (`<40px`) and windows outside `dock_rc` expanded by `margin`
/// before incurring `GetClassNameW` UTF-8 allocations or DWM IPC calls.
pub fn coarse_rect_might_intersect(
    win_left: i32,
    win_top: i32,
    win_right: i32,
    win_bottom: i32,
    dock_left: i32,
    dock_top: i32,
    dock_right: i32,
    dock_bottom: i32,
    margin: i32,
) -> bool {
    if (win_right - win_left) < 40 || (win_bottom - win_top) < 40 {
        return false;
    }
    win_left - margin < dock_right
        && win_right + margin > dock_left
        && win_top - margin < dock_bottom
        && win_bottom + margin > dock_top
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
pub(crate) mod platform {
    use super::*;
    use std::collections::HashMap;
    use std::sync::{OnceLock, RwLock};
    use std::time::Duration;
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
                    let mut raw_rc = RECT::default();
                    if GetWindowRect(hwnd, &mut raw_rc).is_ok()
                        && !coarse_rect_might_intersect(
                            raw_rc.left,
                            raw_rc.top,
                            raw_rc.right,
                            raw_rc.bottom,
                            ctx.dock_rc.left,
                            ctx.dock_rc.top,
                            ctx.dock_rc.right,
                            ctx.dock_rc.bottom,
                            24,
                        )
                    {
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
            || lbl == "calendar"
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn coarse_dodge_prefilter_rejects_distant_and_tiny_windows_and_keeps_near_matches() {
        // Bottom dock at y=1010..1080, x=400..1520
        assert!(!coarse_rect_might_intersect(0, 0, 800, 600, 400, 1010, 1520, 1080, 24));
        assert!(!coarse_rect_might_intersect(500, 1020, 530, 1050, 400, 1010, 1520, 1080, 24));
        // Window within 24px DWM frame margin above dock must pass to exact visual_rect check
        assert!(coarse_rect_might_intersect(450, 200, 1200, 995, 400, 1010, 1520, 1080, 24));
        // Direct overlap passes
        assert!(coarse_rect_might_intersect(0, 0, 1920, 1040, 400, 1010, 1520, 1080, 24));
    }
}
