use crate::state::{
    compute_dock_bounds, select_display, DisplayInfo, DisplaySnapshot, Rect, RuntimeState,
};
#[cfg(windows)]
use crate::state::{
    compute_dock_visual_rect, select_display_by_phys, should_ignore_cursor_events, Point,
};
use crate::win_events::WindowEventSignal;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, WebviewWindow};

#[cfg_attr(not(windows), allow(dead_code))]
pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(windows)]
mod platform {
    use super::*;
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT};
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
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowLongW,
        GetWindowRect, GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed,
        GWL_EXSTYLE, GWL_STYLE, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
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
            // Match physical cursor against the exact monitor's physical bounds
            // so mixed-DPI and negative-origin multi-monitor DIP mapping stays exact.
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
                return Some(Point {
                    x: disp.bounds.x + ((pt.x - bp.x) as f64 / sf).round() as i32,
                    y: disp.bounds.y + ((pt.y - bp.y) as f64 / sf).round() as i32,
                });
            }
            let sf = displays.first().map(|d| d.scale_factor).unwrap_or(1.0).max(0.5);
            Some(Point {
                x: (pt.x as f64 / sf).round() as i32,
                y: (pt.y as f64 / sf).round() as i32,
            })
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
    }

    pub fn probe_foreground_and_dodge(
        own_pid: u32,
        target_phys_pt: Point,
        dock_phys_rect: Option<RECT>,
    ) -> ProbeOutcome {
        unsafe {
            let prev = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut own = false;
            let mut fullscreen = false;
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
                            let no_caption = (style & WS_CAPTION.0) == 0;
                            let maximized = IsZoomed(fg).as_bool();
                            let mon = minfo.monitorInfo.rcMonitor;
                            let covers = rc.left <= mon.left + 2
                                && rc.top <= mon.top + 2
                                && rc.right >= mon.right - 2
                                && rc.bottom >= mon.bottom - 2;
                            fullscreen = fg_mon == target_mon && no_caption && !maximized && covers;
                        }
                    }
                }
            }

            let mut occluded = false;
            if let Some(dock_rc) = dock_phys_rect {
                struct Ctx {
                    own_pid: u32,
                    dock_rc: RECT,
                    occluded: bool,
                }
                unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
                    let ctx = &mut *(lparam.0 as *mut Ctx);
                    if !IsWindowVisible(hwnd).as_bool() || IsIconic(hwnd).as_bool() {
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
                    if (ex & WS_EX_NOACTIVATE.0) != 0 {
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
                            ctx.occluded = true;
                            return BOOL(0);
                        }
                    }
                    BOOL(1)
                }
                let mut ctx = Ctx {
                    own_pid,
                    dock_rc,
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

    /// Toggles only `WS_EX_TRANSPARENT | WS_EX_LAYERED` on `GWL_EXSTYLE` directly
    /// without invoking tao's `apply_diff()` (which rewrites `GWL_STYLE` and calls
    /// `ShowWindow(SW_SHOW)` / `SW_HIDE`, causing P0-1 disappearance or focus steal).
    pub fn set_click_through_exstyle(win: &WebviewWindow, ignore: bool) -> bool {
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowLongW, SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE,
            SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER, WS_EX_LAYERED, WS_EX_TRANSPARENT,
        };
        let Ok(raw_hwnd) = win.hwnd() else {
            return false;
        };
        let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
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
                        | SWP_NOACTIVATE
                        | SWP_FRAMECHANGED,
                );
            }
        }
        true
    }

    /// Moves and resizes the Dock atomically in physical screen pixels via `SetWindowPos`.
    /// When crossing monitors with different DPI scale factors, performs a second alignment
    /// pass so Windows' automatic `WM_DPICHANGED` scaling never distorts the Dock window.
    pub fn set_window_bounds_phys(win: &WebviewWindow, rect: Rect, dpi_changed: bool) {
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, SWP_NOACTIVATE, SWP_NOZORDER,
        };
        let Ok(raw_hwnd) = win.hwnd() else {
            return;
        };
        let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
        unsafe {
            let _ = SetWindowPos(
                hwnd,
                HWND::default(),
                rect.x,
                rect.y,
                rect.width,
                rect.height,
                SWP_NOZORDER | SWP_NOACTIVATE,
            );
            if dpi_changed {
                let _ = SetWindowPos(
                    hwnd,
                    HWND::default(),
                    rect.x,
                    rect.y,
                    rect.width,
                    rect.height,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
            }
        }
    }

    /// Reveals the Dock via `win.show()` on the main UI thread (so tao's internal
    /// `WindowFlags::VISIBLE` updates synchronously and stays `true`, preventing P0-1)
    /// while restoring the prior foreground window if Windows shifted activation.
    pub fn show_sync_no_activate(win: &WebviewWindow) {
        let win_clone = win.clone();
        let _ = win.run_on_main_thread(move || {
            use windows::Win32::UI::WindowsAndMessaging::SetForegroundWindow;
            let own_hwnd = win_clone
                .hwnd()
                .ok()
                .map(|h| HWND(h.0 as *mut std::ffi::c_void));
            let prev_fg = unsafe { GetForegroundWindow() };
            let _ = win_clone.show();
            if let Some(own) = own_hwnd {
                if !prev_fg.0.is_null() && prev_fg != own {
                    unsafe {
                        if GetForegroundWindow() == own {
                            let _ = SetForegroundWindow(prev_fg);
                        }
                    }
                }
            }
        });
    }
}

pub fn get_displays_snapshot(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) -> DisplaySnapshot {
    let displays = enumerate_all_displays(app);
    let guard = state.lock().unwrap();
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

pub fn apply_dock_bounds(win: &WebviewWindow, state: &Arc<Mutex<RuntimeState>>, app: &AppHandle) {
    let displays = enumerate_all_displays(app);
    let mut guard = state.lock().unwrap();
    #[cfg_attr(not(windows), allow(unused_variables))]
    let allow_cursor = !guard.expanded && !guard.context_menu_open && !guard.popover_open;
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
    guard.current_display_id = Some(display.id.clone());
    let bounds = compute_dock_bounds(
        display.work_area,
        &guard.layout,
        guard.expanded,
        guard.panel_height,
        guard.popover_open,
    );
    let sf = display.scale_factor.max(0.5);
    let dpi_changed = (prev_sf - sf).abs() > 0.01;
    guard.dock_scale_factor = sf;
    let phys_rect = if let Some(wp) = display.work_phys {
        let phys_x = wp.x + ((bounds.x - display.work_area.x) as f64 * sf).round() as i32;
        let phys_y = wp.y + ((bounds.y - display.work_area.y) as f64 * sf).round() as i32;
        let phys_w = ((bounds.width as f64 * sf).round() as i32).max(120);
        let phys_h = ((bounds.height as f64 * sf).round() as i32).max(120);
        Some(Rect {
            x: phys_x,
            y: phys_y,
            width: phys_w,
            height: phys_h,
        })
    } else {
        Some(Rect {
            x: (bounds.x as f64 * sf).round() as i32,
            y: (bounds.y as f64 * sf).round() as i32,
            width: ((bounds.width as f64 * sf).round() as i32).max(120),
            height: ((bounds.height as f64 * sf).round() as i32).max(120),
        })
    };
    guard.dock_bounds_phys = phys_rect;
    guard.hit_rects_version = guard.hit_rects_version.wrapping_add(1);
    let _display = display.clone();
    drop(guard);
    #[cfg(windows)]
    if let Some(pr) = phys_rect {
        platform::set_window_bounds_phys(win, pr, dpi_changed);
        return;
    }
    let _ = dpi_changed;
    let _ = win.set_size(LogicalSize::new(bounds.width as f64, bounds.height as f64));
    let _ = win.set_position(LogicalPosition::new(bounds.x as f64, bounds.y as f64));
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
    let currently = win.is_visible().unwrap_or(true);
    if visible != currently {
        if visible {
            #[cfg(windows)]
            {
                platform::show_sync_no_activate(win);
            }
            #[cfg(not(windows))]
            {
                let _ = win.show();
            }
        } else {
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

pub fn spawn_background_monitor(
    app: AppHandle,
    state: Arc<Mutex<RuntimeState>>,
    events: Arc<WindowEventSignal>,
) {
    std::thread::spawn(move || {
        let past = Instant::now()
            .checked_sub(Duration::from_secs(10))
            .unwrap_or_else(Instant::now);
        let mut last_probe = past;
        let mut last_media = past;
        let mut last_displays_at = past;
        let mut last_dirty_emit = past;
        #[cfg(windows)]
        let mut last_thumb_prewarm = past;
        #[cfg(windows)]
        let mut prev_fg_hwnd: usize = 0;
        let mut cached_displays: Vec<DisplayInfo> = Vec::new();
        let mut last_fg_seq: u64 = 0;
        let mut last_list_seq: u64 = 0;
        let mut last_cursor_phys: Option<(i32, i32)> = None;
        let mut last_lbutton: bool = false;
        let mut last_hit_version: u64 = u64::MAX;
        let mut last_modal_open: bool = false;
        let mut last_ignore_cursor: Option<bool> = None;
        let mut last_media_state = crate::win_shell::MediaState::default();
        loop {
            std::thread::sleep(Duration::from_millis(45));
            let Some(_win) = app.get_webview_window("main") else {
                break;
            };
            #[cfg(windows)]
            let win = _win;
            let (
                paused,
                expanded,
                ctx_open,
                pop_open,
                settings_open,
                _auto_hide,
                dodge,
                fs_hide,
                display_mode,
                media_enabled,
                hit_version,
            ) = {
                let g = state.lock().unwrap();
                (
                    g.power_paused,
                    g.expanded,
                    g.context_menu_open,
                    g.popover_open,
                    g.settings_open,
                    g.auto_hide,
                    g.dodge_window,
                    g.fullscreen_hide,
                    g.display_mode.clone(),
                    g.media_enabled,
                    g.hit_rects_version,
                )
            };
            if paused {
                continue;
            }

            #[cfg(windows)]
            {
                let fg_seq = events.fg_seq();
                let list_seq = events.list_seq();
                let fg_changed = fg_seq != last_fg_seq;
                let list_changed = list_seq != last_list_seq;

                // Push OS-driven window list invalidations to renderer (<80ms latency, replaces fast polling)
                if list_changed && last_dirty_emit.elapsed() >= Duration::from_millis(80) {
                    last_list_seq = list_seq;
                    last_dirty_emit = Instant::now();
                    let _ = win.emit("dock:windows-dirty", list_seq);
                }

                // Pre-capture crisp window snapshots on minimize start & foreground switch so
                // hovering minimized windows in the Dock still shows their last live preview frame.
                let min_hwnd = events.take_minimize_hwnd();
                if min_hwnd != 0 {
                    crate::win_windows::prewarm_window_thumbnail(min_hwnd);
                }
                if fg_changed && last_thumb_prewarm.elapsed() >= Duration::from_millis(700) {
                    let cur_fg = events.fg_hwnd();
                    if prev_fg_hwnd != 0 && prev_fg_hwnd != cur_fg {
                        crate::win_windows::prewarm_window_thumbnail(prev_fg_hwnd);
                    }
                    if cur_fg != 0 {
                        crate::win_windows::prewarm_window_thumbnail(cur_fg);
                        prev_fg_hwnd = cur_fg;
                    }
                    last_thumb_prewarm = Instant::now();
                }

                // Refresh display geometry only every 2s or when foreground changes (avoids 20Hz EnumDisplayMonitors)
                if cached_displays.is_empty()
                    || last_displays_at.elapsed() >= Duration::from_secs(2)
                    || fg_changed
                {
                    let fresh = platform::enumerate_displays();
                    if !fresh.is_empty() {
                        cached_displays = fresh;
                        last_displays_at = Instant::now();
                    }
                }
                if cached_displays.is_empty() {
                    continue;
                }
                let displays = &cached_displays;

                // Event-driven foreground & Smart Dodge probe (with slow safety heartbeat)
                let fallback_interval = if events.is_hook_active() {
                    Duration::from_millis(4000)
                } else if dodge {
                    Duration::from_millis(750)
                } else {
                    Duration::from_millis(2000)
                };
                let event_triggered = fg_changed && last_probe.elapsed() >= Duration::from_millis(45);
                if (fs_hide || dodge) && (event_triggered || last_probe.elapsed() >= fallback_interval) {
                    last_fg_seq = fg_seq;
                    last_probe = Instant::now();
                    let (layout, current_id) = {
                        let g = state.lock().unwrap();
                        (g.layout.clone(), g.current_display_id.clone())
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
                        let dodge_rect = if dodge {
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
                        );
                        let mut need_show = false;
                        let mut need_hide = false;
                        {
                            let mut g = state.lock().unwrap();
                            if fs_hide && !outcome.own {
                                let was_hidden = g.fullscreen_policy.should_hide();
                                g.fullscreen_policy.update(outcome.fullscreen);
                                if settings_open {
                                    need_show = true;
                                } else if g.fullscreen_policy.should_hide() {
                                    need_hide = true;
                                } else if was_hidden {
                                    g.auto_hide_policy.reset();
                                    need_show = true;
                                }
                            }
                            if dodge && outcome.occluded != g.dodge_occluded {
                                g.dodge_occluded = outcome.occluded;
                                if !g.dodge_occluded
                                    && !g.auto_hide
                                    && !g.fullscreen_policy.should_hide()
                                    && !expanded
                                    && !settings_open
                                {
                                    g.auto_hide_policy.reset();
                                    need_show = true;
                                }
                            }
                        }
                        if need_hide {
                            set_dock_visible(&win, false);
                            last_ignore_cursor = None;
                        } else if need_show {
                            set_dock_visible(&win, true);
                        }
                    }
                }

                // Cursor check: pixel-accurate transparent click-through + cursor display switch + auto-hide
                let modal_open = expanded || ctx_open || pop_open || settings_open;
                // Keep cursor-display switching active even while the floating Settings window is open
                // so users immediately see multi-monitor cursor following take effect.
                let cursor_switch_allowed = !expanded && !ctx_open && !pop_open && display_mode == "cursor";
                let cursor_phys = platform::cursor_phys_point();
                let lbutton = platform::is_left_mouse_down();
                let cursor_moved = cursor_phys != last_cursor_phys;
                let inputs_changed = cursor_moved
                    || lbutton != last_lbutton
                    || hit_version != last_hit_version
                    || modal_open != last_modal_open;
                last_cursor_phys = cursor_phys;
                last_lbutton = lbutton;
                last_hit_version = hit_version;
                last_modal_open = modal_open;

                let visible = win.is_visible().unwrap_or(true);
                let effective_auto = {
                    let g = state.lock().unwrap();
                    if !modal_open && g.fullscreen_policy.should_hide() {
                        if visible {
                            set_dock_visible(&win, false);
                            last_ignore_cursor = None;
                        }
                        continue;
                    }
                    g.is_effective_auto_hide()
                };

                // Multi-monitor cursor follow uses physical coordinates directly so mixed-DPI
                // displays whose DIP ranges overlap never misroute or bounce.
                if cursor_switch_allowed {
                    if let Some((px, py)) = cursor_phys {
                        let switched = {
                            let mut g = state.lock().unwrap();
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
                                let g = state.lock().unwrap();
                                (!g.is_effective_auto_hide() || g.settings_open)
                                    && !g.fullscreen_policy.should_hide()
                            };
                            if should_show_now && !win.is_visible().unwrap_or(true) {
                                set_dock_visible(&win, true);
                            }
                        }
                    }
                }

                if !modal_open && effective_auto {
                    if let Some(cursor) = platform::cursor_dip_point(displays) {
                        let cur_vis = win.is_visible().unwrap_or(true);
                        let desired = {
                            let mut g = state.lock().unwrap();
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
                if win.is_visible().unwrap_or(false) && (inputs_changed || last_ignore_cursor.is_none()) {
                    let desired_ignore = if modal_open {
                        false
                    } else if let Some((px, py)) = cursor_phys {
                        let currently_interactive = last_ignore_cursor == Some(false);
                        let g = state.lock().unwrap();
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

                // Live SMTC media bar polling (only when enabled, visible and collapsed)
                if media_enabled
                    && !expanded
                    && win.is_visible().unwrap_or(false)
                    && last_media.elapsed() >= Duration::from_secs(2)
                {
                    last_media = Instant::now();
                    let next = crate::win_shell::query_media_state();
                    if next != last_media_state {
                        last_media_state = next.clone();
                        let _ = win.emit("dock:media-state", next);
                    }
                }
            }
            #[cfg(not(windows))]
            {
                let _ = (
                    &events,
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
