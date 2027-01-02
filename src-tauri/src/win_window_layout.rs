//! Multi-window Dock, Mirror Dock, Top Status Bar, Desktop Widgets, Glass Notifications,
//! and Live Preview window creation, physical-pixel bounds computation, and Z-order
//! synchronization (extracted from `win_monitor.rs` in v0.35.10).

use crate::state::{
    compute_dock_bounds, select_display, AutoHidePolicy, DisplayInfo, MutexExt, Rect, RuntimeState,
};
#[cfg(windows)]
use crate::state::{select_display_by_phys, Point};
#[cfg(windows)]
use crate::win_monitor::platform;
use crate::win_monitor::{
    enumerate_all_displays, now_ms, register_window_hwnd, schedule_zoom_reset, set_click_through,
    set_dock_visible, unregister_window_hwnd,
};
use std::sync::{Arc, Mutex};
use std::time::Duration;
#[cfg(not(windows))]
use tauri::{LogicalPosition, LogicalSize};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};

pub(crate) fn compute_phys_bounds_for_display(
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
    }
    #[cfg(not(windows))]
    {
        let _ = (phys_rect, force_resync, no_copy_bits);
        let _ = win.set_size(LogicalSize::new(bounds.width as f64, bounds.height as f64));
        let _ = win.set_position(LogicalPosition::new(bounds.x as f64, bounds.y as f64));
    }
}

pub(crate) fn apply_rect_to_window(
    win: &WebviewWindow,
    bounds: Rect,
    phys_rect: Rect,
    dpi_changed: bool,
) {
    apply_rect_to_window_opts(win, bounds, phys_rect, dpi_changed, dpi_changed);
}

pub fn apply_preview_window_rect(win: &WebviewWindow, bounds_dip: Rect, bounds_phys: Rect) {
    apply_rect_to_window(win, bounds_dip, bounds_phys, true);
}

pub fn hide_preview_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    let was_open = if let Ok(mut g) = state.lock() {
        let prev = g.preview_open;
        g.preview_open = false;
        g.preview_anim_gen = g.preview_anim_gen.wrapping_add(1);
        g.last_preview_payload = None;
        prev
    } else {
        false
    };
    if let Some(pwin) = app.get_webview_window("preview") {
        let _ = set_click_through(&pwin, false);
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

pub fn finish_preview_close(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, anim_gen: u64) {
    let should_hide = state
        .lock()
        .map(|g| !g.preview_open && g.preview_anim_gen == anim_gen)
        .unwrap_or(false);
    if !should_hide {
        return;
    }
    if let Some(pwin) = app.get_webview_window("preview") {
        set_dock_visible(&pwin, false);
        let _ = set_click_through(&pwin, false);
    }
}

/// Dismisses the standalone window preview with a symmetric shrink-back into the hovered Dock icon.
/// Sets click-through immediately so pointer interaction underneath is never blocked during exit.
pub fn hide_preview_window_animated(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>) {
    let (was_open, anim_gen, is_ready) = if let Ok(mut g) = state.lock() {
        if !g.preview_open {
            return;
        }
        g.preview_open = false;
        g.preview_anim_gen = g.preview_anim_gen.wrapping_add(1);
        g.last_preview_payload = None;
        (true, g.preview_anim_gen, g.preview_ready)
    } else {
        (false, 0, false)
    };
    if !was_open {
        return;
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit("preview:hover-state", "closed");
    }
    for (lbl, win) in app.webview_windows() {
        if lbl.starts_with("dock-mirror-") {
            let _ = win.emit("preview:hover-state", "closed");
        }
    }
    if let Some(pwin) = app.get_webview_window("preview") {
        if is_ready {
            let _ = set_click_through(&pwin, true);
            let _ = pwin.emit("preview:closing", anim_gen);
            let app_fb = app.clone();
            let state_fb = state.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(260));
                finish_preview_close(&app_fb, &state_fb, anim_gen);
            });
        } else {
            let _ = set_click_through(&pwin, false);
            set_dock_visible(&pwin, false);
        }
    }
}

pub fn hide_calendar_window(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, from_blur: bool) {
    let now = crate::win_monitor_probe::now_ms();
    let was_open = if let Ok(mut g) = state.lock() {
        if from_blur && g.calendar_open && now.saturating_sub(g.calendar_shown_ms) < 160 {
            return;
        }
        let prev = g.calendar_open;
        g.calendar_open = false;
        g.calendar_anim_gen = g.calendar_anim_gen.wrapping_add(1);
        if from_blur && prev {
            g.calendar_last_blur_ms = now;
        }
        prev
    } else {
        false
    };
    if let Some(cwin) = app.get_webview_window("calendar") {
        let _ = set_click_through(&cwin, false);
        set_dock_visible(&cwin, false);
    }
    if was_open {
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.emit("calendar:state", false);
        }
        for (lbl, win) in app.webview_windows() {
            if lbl.starts_with("dock-mirror-") {
                let _ = win.emit("calendar:state", false);
            }
        }
    }
}

pub fn finish_calendar_close(app: &AppHandle, state: &Arc<Mutex<RuntimeState>>, anim_gen: u64) {
    let should_hide = state
        .lock()
        .map(|g| !g.calendar_open && g.calendar_anim_gen == anim_gen)
        .unwrap_or(false);
    if !should_hide {
        return;
    }
    if let Some(cwin) = app.get_webview_window("calendar") {
        set_dock_visible(&cwin, false);
        let _ = set_click_through(&cwin, false);
    }
}

/// Dismisses the standalone calendar window with a symmetric reverse morph back into the Dock
/// clock pill. Makes the window click-through immediately so pointer interaction underneath is
/// never blocked, and schedules a 290ms fallback timer so it can never remain stuck visible.
pub fn hide_calendar_window_animated(
    app: &AppHandle,
    state: &Arc<Mutex<RuntimeState>>,
    from_blur: bool,
) {
    let now = crate::win_monitor_probe::now_ms();
    let (was_open, anim_gen, is_ready) = if let Ok(mut g) = state.lock() {
        if from_blur && g.calendar_open && now.saturating_sub(g.calendar_shown_ms) < 160 {
            return;
        }
        if !g.calendar_open {
            return;
        }
        g.calendar_open = false;
        g.calendar_anim_gen = g.calendar_anim_gen.wrapping_add(1);
        if from_blur {
            g.calendar_last_blur_ms = now;
        }
        (true, g.calendar_anim_gen, g.calendar_ready)
    } else {
        (false, 0, false)
    };
    if !was_open {
        return;
    }
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit("calendar:state", false);
    }
    for (lbl, win) in app.webview_windows() {
        if lbl.starts_with("dock-mirror-") {
            let _ = win.emit("calendar:state", false);
        }
    }
    if let Some(cwin) = app.get_webview_window("calendar") {
        if is_ready {
            let _ = set_click_through(&cwin, true);
            let _ = cwin.emit("calendar:closing", anim_gen);
            let app_fb = app.clone();
            let state_fb = state.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(290));
                finish_calendar_close(&app_fb, &state_fb, anim_gen);
            });
        } else {
            let _ = set_click_through(&cwin, false);
            set_dock_visible(&cwin, false);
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
    let allow_cursor = !guard.expanded
        && !guard.context_menu_open
        && !guard.popover_open
        && !guard.preview_open
        && !guard.calendar_open;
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
                let _ = crate::win_backdrop::apply_excluded_from_peek(&win);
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
                    let _ = crate::win_backdrop::apply_excluded_from_peek(&swin);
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
            let _ = crate::win_backdrop::apply_excluded_from_peek(&wwin);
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

pub(crate) fn display_phys_work_rect(disp: &DisplayInfo) -> crate::win_taskbar::WorkAreaRect {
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
        hide_calendar_window(app, state, false);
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
pub(crate) fn reassert_all_overlays_topmost_inner(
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::DockLayout;

    #[test]
    fn phys_bounds_maps_hidpi_secondary_monitor_work_area() {
        let disp = DisplayInfo {
            id: "mon-2".into(),
            key: "id:mon-2".into(),
            label: "Secondary".into(),
            primary: false,
            scale_factor: 1.5,
            bounds: Rect { x: 1920, y: 0, width: 1280, height: 720 },
            work_area: Rect { x: 1920, y: 0, width: 1280, height: 680 },
            bounds_phys: Some(Rect { x: 2880, y: 0, width: 1920, height: 1080 }),
            work_phys: Some(Rect { x: 2880, y: 0, width: 1920, height: 1020 }),
        };
        let layout = DockLayout::default();
        let (dip, phys, sf) = compute_phys_bounds_for_display(&disp, &layout, false, 600, false);
        assert!((sf - 1.5).abs() < 1e-6);
        assert!(phys.width >= 120 && phys.height >= 120);
        assert_eq!(phys.x, 2880 + ((dip.x - 1920) as f64 * 1.5).round() as i32);

        let wa = display_phys_work_rect(&disp);
        assert_eq!((wa.left, wa.top, wa.right, wa.bottom), (2880, 0, 4800, 1080));
    }
}
