//! Core Dock geometry, hit-rect, standalone window preview, display mode, and window action
//! Tauri commands (extracted from `lib.rs`).

use crate::state::{
    compute_dock_max_resting_span, normalize_display_mode, DisplaySnapshot, DockLayout,
    DockPosition, MutexExt, Rect,
};
use crate::win_backdrop;
use crate::win_monitor::{
    self, apply_all_dock_bounds, apply_dock_bounds, apply_preview_window_rect,
    finish_calendar_close, finish_preview_close, get_displays_snapshot, hide_calendar_window,
    hide_calendar_window_animated, hide_preview_window, hide_preview_window_animated, now_ms,
    schedule_zoom_reset, set_all_docks_visible, set_click_through, set_dock_visible,
    show_dock_and_focus, sync_mirror_dock_windows,
};
use crate::win_windows::{
    self, activate_window, capture_window_thumbnail, close_window, get_running_targets,
    list_windows_with_attention, minimize_other_windows, minimize_window, reveal_hidden_app_window,
    set_window_opacity, snap_window, tile_windows, toggle_window_topmost, RunningTargetsResult,
    WindowActionPayload, WindowActionResult, WindowListResult,
};
use crate::{sync_tray_checks, SharedApp};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

#[tauri::command]
pub async fn cmd_set_height(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    height: f64,
    launcher_open: Option<bool>,
    launcher_fullscreen: Option<bool>,
) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let h = height.round() as i32;
        let label = window.label().to_string();
        if label != "main" {
            let win_vis_before = win_monitor::is_window_visible_fast(&window);
            let (should_reveal, should_focus) = {
                let mut g = shared_arc.state.lock_ok();
                let expanded_now = h >= 300;
                let (rev, should_focus) = {
                    let Some(m) = g.mirrors.get_mut(&label) else {
                        return;
                    };
                    m.expanded = expanded_now;
                    m.popover_open = false;
                    if m.expanded {
                        m.panel_height = h.clamp(300, 920);
                    }
                    m.auto_hide_policy.reset();
                    let rev = !m.fullscreen_policy.should_hide() && !win_vis_before;
                    (rev, m.expanded)
                };
                if !expanded_now {
                    g.layout.launcher_open = Some(false);
                    g.layout.launcher_fullscreen = Some(false);
                } else {
                    if let Some(lo) = launcher_open {
                        g.layout.launcher_open = Some(lo);
                    }
                    if let Some(lf) = launcher_fullscreen {
                        g.layout.launcher_fullscreen = Some(lf);
                    }
                }
                (rev, should_focus)
            };
            let _ = set_click_through(&window, false);
            if h >= 300 {
                hide_preview_window(&app, &shared_arc.state);
                hide_calendar_window(&app, &shared_arc.state, false);
            }
            apply_dock_bounds(&window, &shared_arc.state, &app);
            if should_focus {
                show_dock_and_focus(&window);
            } else if should_reveal {
                set_dock_visible(&window, true);
            }
            return;
        }
        {
            let mut g = shared_arc.state.lock_ok();
            g.expanded = h >= 300;
            g.popover_open = false;
            if g.expanded {
                g.panel_height = h.clamp(300, 920);
                if let Some(lo) = launcher_open {
                    g.layout.launcher_open = Some(lo);
                }
                if let Some(lf) = launcher_fullscreen {
                    g.layout.launcher_fullscreen = Some(lf);
                }
            } else {
                g.layout.launcher_open = Some(false);
                g.layout.launcher_fullscreen = Some(false);
            }
            g.auto_hide_policy.reset();
        }
        if h >= 300 {
            hide_preview_window(&app, &shared_arc.state);
            hide_calendar_window(&app, &shared_arc.state, false);
        }
        if let Some(win) = app.get_webview_window("main") {
            let _ = set_click_through(&win, false);
            apply_dock_bounds(&win, &shared_arc.state, &app);
            let win_vis_now = win_monitor::is_window_visible_fast(&win);
            let (should_reveal, should_focus) = {
                let g = shared_arc.state.lock_ok();
                let reveal = !g.dock_immersive.should_hide() && !win_vis_now;
                (reveal, g.expanded)
            };
            if should_focus {
                show_dock_and_focus(&win);
            } else if should_reveal {
                set_dock_visible(&win, true);
            }
        }
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_set_popover_open(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    open: bool,
) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let label = window.label().to_string();
        if label != "main" {
            let changed = {
                let mut g = shared_arc.state.lock_ok();
                let Some(m) = g.mirrors.get_mut(&label) else {
                    return;
                };
                if m.expanded {
                    m.popover_open = false;
                    return;
                }
                if m.popover_open == open {
                    false
                } else {
                    m.popover_open = open;
                    m.auto_hide_policy.reset();
                    true
                }
            };
            if changed {
                if open {
                    hide_preview_window(&app, &shared_arc.state);
                    hide_calendar_window(&app, &shared_arc.state, false);
                    let _ = set_click_through(&window, false);
                }
                apply_dock_bounds(&window, &shared_arc.state, &app);
            }
            return;
        }
        let changed = {
            let mut g = shared_arc.state.lock_ok();
            if g.expanded {
                g.popover_open = false;
                return;
            }
            if g.popover_open == open {
                false
            } else {
                g.popover_open = open;
                g.auto_hide_policy.reset();
                true
            }
        };
        if changed {
            if open {
                hide_preview_window(&app, &shared_arc.state);
                hide_calendar_window(&app, &shared_arc.state, false);
            }
            if let Some(win) = app.get_webview_window("main") {
                if open {
                    let _ = set_click_through(&win, false);
                }
                apply_dock_bounds(&win, &shared_arc.state, &app);
            }
        }
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_set_hit_rects(
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    rects: Vec<Rect>,
) -> Result<(), String> {
    let clean: Vec<Rect> = rects
        .into_iter()
        .filter(|r| r.width > 0 && r.height > 0 && r.width <= 16384 && r.height <= 16384)
        .take(8)
        .collect();
    let label = window.label();
    if let Ok(mut g) = shared.state.lock() {
        if label != "main" {
            if let Some(m) = g.mirrors.get_mut(label) {
                if m.hit_rects_phys != clean {
                    m.hit_rects_phys = clean;
                    m.hit_rects_version = m.hit_rects_version.wrapping_add(1);
                }
            }
        } else if g.hit_rects_phys != clean {
            g.hit_rects_phys = clean;
            g.hit_rects_version = g.hit_rects_version.wrapping_add(1);
        }
    }
    Ok(())
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowPreviewRequest {
    payload: serde_json::Value,
    anchor_left: f64,
    anchor_top: f64,
    anchor_width: f64,
    anchor_height: f64,
    preview_width: i32,
    preview_height: i32,
}

#[tauri::command]
pub async fn cmd_show_window_preview(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    request: WindowPreviewRequest,
) -> Result<(), String> {
    use std::sync::atomic::{AtomicBool, Ordering};
    static PREVIEW_CREATING: AtomicBool = AtomicBool::new(false);

    let caller_label = window.label().to_string();
    let shared_arc = shared.inner().clone();
    let (dock_bounds_phys, sf, dock_pos, target_disp_id) = {
        let g = shared_arc.state.lock_ok();
        if caller_label != "main" {
            if let Some(m) = g.mirrors.get(&caller_label) {
                (
                    m.dock_bounds_phys,
                    m.dock_scale_factor.max(0.5),
                    g.layout.position,
                    Some(m.display_id.clone()),
                )
            } else {
                (
                    g.dock_bounds_phys,
                    g.dock_scale_factor.max(0.5),
                    g.layout.position,
                    g.current_display_id.clone(),
                )
            }
        } else {
            (
                g.dock_bounds_phys,
                g.dock_scale_factor.max(0.5),
                g.layout.position,
                g.current_display_id.clone(),
            )
        }
    };
    let Some(db) = dock_bounds_phys else {
        return Ok(());
    };
    let displays = get_displays_snapshot(&app, &shared_arc.state).displays;
    let display = target_disp_id
        .as_deref()
        .and_then(|id| displays.iter().find(|d| d.id == id))
        .or_else(|| displays.iter().find(|d| d.primary))
        .or_else(|| displays.first());
    let work_phys = display
        .and_then(|d| d.work_phys)
        .or_else(|| {
            display.map(|d| Rect {
                x: (d.work_area.x as f64 * sf).round() as i32,
                y: (d.work_area.y as f64 * sf).round() as i32,
                width: (d.work_area.width as f64 * sf).round() as i32,
                height: (d.work_area.height as f64 * sf).round() as i32,
            })
        })
        .unwrap_or(Rect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1040,
        });
    let anchor_phys = Rect {
        x: db.x + (request.anchor_left * sf).round() as i32,
        y: db.y + (request.anchor_top * sf).round() as i32,
        width: (request.anchor_width * sf).round().max(24.0) as i32,
        height: (request.anchor_height * sf).round().max(24.0) as i32,
    };
    let pw_dip = request.preview_width.clamp(180, 960);
    let ph_dip = request.preview_height.clamp(120, 580);
    let pw_phys = ((pw_dip as f64) * sf).round() as i32;
    let ph_phys = ((ph_dip as f64) * sf).round() as i32;
    // Overlap the 22px dock-facing animation runway 12px onto the hovered icon rim so the card
    // rests cleanly 10px away while springing straight out of the icon with zero clipping.
    let gap_phys = -(12.0 * sf).round() as i32;
    let phys_rect = crate::state::compute_preview_window_rect(
        work_phys,
        anchor_phys,
        pw_phys,
        ph_phys,
        dock_pos,
        gap_phys,
    );
    let dip_rect = Rect {
        x: (phys_rect.x as f64 / sf).round() as i32,
        y: (phys_rect.y as f64 / sf).round() as i32,
        width: pw_dip,
        height: ph_dip,
    };
    let (origin_x_pct, origin_y_pct) =
        crate::state::compute_calendar_origin_pct(anchor_phys, phys_rect, dock_pos, sf);

    hide_calendar_window(&app, &shared_arc.state, false);
    let mut enriched_payload = request.payload;
    let is_ready = if let Ok(mut g) = shared_arc.state.lock() {
        let was_open = g.preview_open;
        g.preview_open = true;
        g.preview_anim_gen = g.preview_anim_gen.wrapping_add(1);
        let gen = g.preview_anim_gen;
        if let Some(obj) = enriched_payload.as_object_mut() {
            obj.insert("originX".into(), serde_json::json!(origin_x_pct));
            obj.insert("originY".into(), serde_json::json!(origin_y_pct));
            obj.insert("anchorWidth".into(), serde_json::json!(request.anchor_width.max(24.0)));
            obj.insert("anchorHeight".into(), serde_json::json!(request.anchor_height.max(24.0)));
            obj.insert("wasOpen".into(), serde_json::json!(was_open));
            obj.insert("animGen".into(), serde_json::json!(gen));
        }
        g.preview_rect = Some((dip_rect, phys_rect));
        g.last_preview_payload = Some(enriched_payload.clone());
        g.preview_ready
    } else {
        false
    };

    if let Some(w) = app.get_webview_window("preview") {
        let payload_c = enriched_payload;
        let _ = tauri::async_runtime::spawn_blocking(move || {
            let _ = set_click_through(&w, false);
            apply_preview_window_rect(&w, dip_rect, phys_rect);
            let _ = w.emit("preview:update", payload_c);
            if is_ready {
                set_dock_visible(&w, true);
            }
        })
        .await;
        return Ok(());
    }

    if PREVIEW_CREATING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }
    let app_build = app.clone();
    let shared_build = shared_arc.clone();
    let payload_build = enriched_payload;
    let _ = tauri::async_runtime::spawn_blocking(move || {
        struct ResetGuard<'a>(&'a AtomicBool);
        impl Drop for ResetGuard<'_> {
            fn drop(&mut self) {
                self.0.store(false, Ordering::SeqCst);
            }
        }
        let _guard = ResetGuard(&PREVIEW_CREATING);
        let built = app_build.get_webview_window("preview").or_else(|| {
            tauri::WebviewWindowBuilder::new(
                &app_build,
                "preview",
                tauri::WebviewUrl::App("preview.html".into()),
            )
            .title("Lume Dock Preview")
            .position(dip_rect.x as f64, dip_rect.y as f64)
            .inner_size(dip_rect.width as f64, dip_rect.height as f64)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .resizable(false)
            .visible(false)
            .build()
            .ok()
        });
        if let Some(w) = built {
            win_monitor::register_window_hwnd(&w);
            let _ = win_backdrop::apply_rounded_corners(&w);
            let _ = win_backdrop::apply_excluded_from_peek(&w);
            let (still_open, already_ready) = shared_build
                .state
                .lock()
                .map(|g| (g.preview_open, g.preview_ready))
                .unwrap_or((false, false));
            if !still_open {
                set_dock_visible(&w, false);
                return;
            }
            let _ = set_click_through(&w, false);
            apply_preview_window_rect(&w, dip_rect, phys_rect);
            let latest_payload = shared_build
                .state
                .lock()
                .ok()
                .and_then(|g| g.last_preview_payload.clone())
                .unwrap_or(payload_build);
            let _ = w.emit("preview:update", latest_payload);
            if already_ready {
                set_dock_visible(&w, true);
            }
        }
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_preview_ready(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<bool, String> {
    let (should_show, rect_pair) = if let Ok(mut g) = shared.state.lock() {
        g.preview_ready = true;
        if g.preview_open {
            (true, g.preview_rect)
        } else {
            (false, None)
        }
    } else {
        (false, None)
    };
    if should_show {
        let _ = tauri::async_runtime::spawn_blocking(move || {
            if let Some(w) = app.get_webview_window("preview") {
                let _ = set_click_through(&w, false);
                if let Some((dip_r, phys_r)) = rect_pair {
                    apply_preview_window_rect(&w, dip_r, phys_r);
                }
                set_dock_visible(&w, true);
            }
        })
        .await;
    }
    Ok(should_show)
}

#[tauri::command]
pub async fn cmd_hide_window_preview(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        hide_preview_window_animated(&app, &state_c);
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_preview_close_done(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    anim_gen: u64,
) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        finish_preview_close(&app, &state_c, anim_gen);
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_preview_hover(app: AppHandle, hovered: bool) {
    if let Some(main_win) = app.get_webview_window("main") {
        let _ = main_win.emit("preview:hover-state", hovered);
    }
    for (lbl, win) in app.webview_windows() {
        if lbl.starts_with("dock-mirror-") {
            let _ = win.emit("preview:hover-state", hovered);
        }
    }
}

#[tauri::command]
pub async fn cmd_get_window_preview_state(
    shared: State<'_, Arc<SharedApp>>,
) -> Result<Option<serde_json::Value>, String> {
    Ok(shared
        .state
        .lock()
        .ok()
        .and_then(|g| g.last_preview_payload.clone()))
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CalendarPopoverRequest {
    payload: serde_json::Value,
    anchor_left: f64,
    anchor_top: f64,
    anchor_width: f64,
    anchor_height: f64,
    width: i32,
    height: i32,
}

#[tauri::command]
pub async fn cmd_show_calendar_popover(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    request: CalendarPopoverRequest,
) -> Result<bool, String> {
    use std::sync::atomic::{AtomicBool, Ordering};
    static CALENDAR_CREATING: AtomicBool = AtomicBool::new(false);

    let caller_label = window.label().to_string();
    let shared_arc = shared.inner().clone();
    let now = now_ms();
    let (should_toggle_close, dock_bounds_phys, sf, dock_pos, target_disp_id) = {
        let g = shared_arc.state.lock_ok();
        let recently_blurred = now.saturating_sub(g.calendar_last_blur_ms) <= 260;
        let toggle_close = g.calendar_open || recently_blurred;
        let (db, s, dp, did) = if caller_label != "main" {
            if let Some(m) = g.mirrors.get(&caller_label) {
                (
                    m.dock_bounds_phys,
                    m.dock_scale_factor.max(0.5),
                    g.layout.position,
                    Some(m.display_id.clone()),
                )
            } else {
                (
                    g.dock_bounds_phys,
                    g.dock_scale_factor.max(0.5),
                    g.layout.position,
                    g.current_display_id.clone(),
                )
            }
        } else {
            (
                g.dock_bounds_phys,
                g.dock_scale_factor.max(0.5),
                g.layout.position,
                g.current_display_id.clone(),
            )
        };
        (toggle_close, db, s, dp, did)
    };
    if should_toggle_close {
        let state_c = shared_arc.state.clone();
        let app_c = app.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || {
            hide_calendar_window_animated(&app_c, &state_c, false);
        })
        .await;
        return Ok(false);
    }
    let Some(db) = dock_bounds_phys else {
        return Ok(false);
    };
    let displays = get_displays_snapshot(&app, &shared_arc.state).displays;
    let display = target_disp_id
        .as_deref()
        .and_then(|id| displays.iter().find(|d| d.id == id))
        .or_else(|| displays.iter().find(|d| d.primary))
        .or_else(|| displays.first());
    let work_phys = display
        .and_then(|d| d.work_phys)
        .or_else(|| {
            display.map(|d| Rect {
                x: (d.work_area.x as f64 * sf).round() as i32,
                y: (d.work_area.y as f64 * sf).round() as i32,
                width: (d.work_area.width as f64 * sf).round() as i32,
                height: (d.work_area.height as f64 * sf).round() as i32,
            })
        })
        .unwrap_or(Rect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1040,
        });
    let anchor_phys = Rect {
        x: db.x + (request.anchor_left * sf).round() as i32,
        y: db.y + (request.anchor_top * sf).round() as i32,
        width: (request.anchor_width * sf).round().max(24.0) as i32,
        height: (request.anchor_height * sf).round().max(24.0) as i32,
    };
    let cw_dip = request.width.clamp(280, 440);
    let ch_dip = request.height.clamp(300, 480);
    let cw_phys = ((cw_dip as f64) * sf).round() as i32;
    let ch_phys = ((ch_dip as f64) * sf).round() as i32;
    // Overlap the transparent 28px dock-facing animation runway 16px onto the clock pill rim so
    // the card rests 12px away from the Dock while emerging straight out of the oval clock pill
    // without clipping during the spring slide-and-scale morph.
    let gap_phys = -(16.0 * sf).round() as i32;
    let phys_rect = crate::state::compute_preview_window_rect(
        work_phys,
        anchor_phys,
        cw_phys,
        ch_phys,
        dock_pos,
        gap_phys,
    );
    let dip_rect = Rect {
        x: (phys_rect.x as f64 / sf).round() as i32,
        y: (phys_rect.y as f64 / sf).round() as i32,
        width: cw_dip,
        height: ch_dip,
    };
    let (origin_x_pct, origin_y_pct) =
        crate::state::compute_calendar_origin_pct(anchor_phys, phys_rect, dock_pos, sf);

    hide_preview_window(&app, &shared_arc.state);
    let shown_now = now_ms();
    let mut enriched_payload = request.payload;
    let (is_ready, anim_gen) = if let Ok(mut g) = shared_arc.state.lock() {
        g.calendar_open = true;
        g.calendar_anim_gen = g.calendar_anim_gen.wrapping_add(1);
        let gen = g.calendar_anim_gen;
        if let Some(obj) = enriched_payload.as_object_mut() {
            obj.insert("originX".into(), serde_json::json!(origin_x_pct));
            obj.insert("originY".into(), serde_json::json!(origin_y_pct));
            obj.insert("anchorWidth".into(), serde_json::json!(request.anchor_width.max(24.0)));
            obj.insert("anchorHeight".into(), serde_json::json!(request.anchor_height.max(24.0)));
            obj.insert("animGen".into(), serde_json::json!(gen));
        }
        g.calendar_shown_ms = shown_now;
        g.calendar_last_blur_ms = 0;
        g.calendar_rect = Some((dip_rect, phys_rect));
        g.last_calendar_payload = Some(enriched_payload.clone());
        (g.calendar_ready, gen)
    } else {
        (false, 0)
    };
    let _ = anim_gen;

    if let Some(w) = app.get_webview_window("calendar") {
        let app_c = app.clone();
        let payload_c = enriched_payload;
        let _ = tauri::async_runtime::spawn_blocking(move || {
            let _ = set_click_through(&w, false);
            apply_preview_window_rect(&w, dip_rect, phys_rect);
            let _ = w.emit("calendar:update", payload_c);
            if is_ready {
                show_dock_and_focus(&w);
            }
            if let Some(main_win) = app_c.get_webview_window("main") {
                let _ = main_win.emit("calendar:state", true);
            }
            for (lbl, win) in app_c.webview_windows() {
                if lbl.starts_with("dock-mirror-") {
                    let _ = win.emit("calendar:state", true);
                }
            }
        })
        .await;
        return Ok(true);
    }

    if CALENDAR_CREATING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(true);
    }
    let app_build = app.clone();
    let shared_build = shared_arc.clone();
    let payload_build = enriched_payload;
    let _ = tauri::async_runtime::spawn_blocking(move || {
        struct ResetGuard<'a>(&'a AtomicBool);
        impl Drop for ResetGuard<'_> {
            fn drop(&mut self) {
                self.0.store(false, Ordering::SeqCst);
            }
        }
        let _guard = ResetGuard(&CALENDAR_CREATING);
        let built = app_build.get_webview_window("calendar").or_else(|| {
            tauri::WebviewWindowBuilder::new(
                &app_build,
                "calendar",
                tauri::WebviewUrl::App("calendar.html".into()),
            )
            .title("Lume Dock Calendar")
            .position(dip_rect.x as f64, dip_rect.y as f64)
            .inner_size(dip_rect.width as f64, dip_rect.height as f64)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .shadow(false)
            .resizable(false)
            .visible(false)
            .build()
            .ok()
        });
        if let Some(w) = built {
            win_monitor::register_window_hwnd(&w);
            let _ = win_backdrop::apply_rounded_corners(&w);
            let _ = win_backdrop::apply_excluded_from_peek(&w);
            let app_blur = app_build.clone();
            let state_blur = shared_build.state.clone();
            w.on_window_event(move |event| {
                if let tauri::WindowEvent::Focused(false) = event {
                    let app_h = app_blur.clone();
                    let state_h = state_blur.clone();
                    std::thread::spawn(move || {
                        hide_calendar_window_animated(&app_h, &state_h, true);
                    });
                }
            });
            let (still_open, already_ready) = shared_build
                .state
                .lock()
                .map(|g| (g.calendar_open, g.calendar_ready))
                .unwrap_or((false, false));
            if !still_open {
                set_dock_visible(&w, false);
                return;
            }
            let _ = set_click_through(&w, false);
            apply_preview_window_rect(&w, dip_rect, phys_rect);
            let latest_payload = shared_build
                .state
                .lock()
                .ok()
                .and_then(|g| g.last_calendar_payload.clone())
                .unwrap_or(payload_build);
            let _ = w.emit("calendar:update", latest_payload);
            if already_ready {
                if let Ok(mut g) = shared_build.state.lock() {
                    g.calendar_shown_ms = now_ms();
                }
                show_dock_and_focus(&w);
                if let Some(main_win) = app_build.get_webview_window("main") {
                    let _ = main_win.emit("calendar:state", true);
                }
                for (lbl, win) in app_build.webview_windows() {
                    if lbl.starts_with("dock-mirror-") {
                        let _ = win.emit("calendar:state", true);
                    }
                }
            }
        }
    })
    .await;
    Ok(true)
}

#[tauri::command]
pub async fn cmd_calendar_ready(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<bool, String> {
    let (should_show, rect_pair) = if let Ok(mut g) = shared.state.lock() {
        g.calendar_ready = true;
        if g.calendar_open {
            g.calendar_shown_ms = now_ms();
            (true, g.calendar_rect)
        } else {
            (false, None)
        }
    } else {
        (false, None)
    };
    if should_show {
        let _ = tauri::async_runtime::spawn_blocking(move || {
            if let Some(w) = app.get_webview_window("calendar") {
                let _ = set_click_through(&w, false);
                if let Some((dip_r, phys_r)) = rect_pair {
                    apply_preview_window_rect(&w, dip_r, phys_r);
                }
                show_dock_and_focus(&w);
            }
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.emit("calendar:state", true);
            }
            for (lbl, win) in app.webview_windows() {
                if lbl.starts_with("dock-mirror-") {
                    let _ = win.emit("calendar:state", true);
                }
            }
        })
        .await;
    }
    Ok(should_show)
}

#[tauri::command]
pub async fn cmd_hide_calendar_popover(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        hide_calendar_window_animated(&app, &state_c, false);
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_calendar_close_done(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    anim_gen: u64,
) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        finish_calendar_close(&app, &state_c, anim_gen);
    })
    .await;
    Ok(())
}

#[tauri::command]
pub async fn cmd_get_calendar_state(
    shared: State<'_, Arc<SharedApp>>,
) -> Result<Option<serde_json::Value>, String> {
    Ok(shared
        .state
        .lock()
        .ok()
        .and_then(|g| g.last_calendar_payload.clone()))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DockLayoutResponse {
    #[serde(flatten)]
    layout: DockLayout,
    #[serde(skip_serializing_if = "Option::is_none")]
    applied_span: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    applied_thickness: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    max_allowed_span: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    scale_factor: Option<f64>,
}

#[tauri::command]
pub async fn cmd_set_layout(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    layout: DockLayout,
) -> Result<DockLayoutResponse, String> {
    let shared_arc = shared.inner().clone();
    let fallback_clean = layout.clone().sanitize();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let label = window.label().to_string();
        let is_dock_surface = label == "main" || label.starts_with("dock-mirror-");
        if is_dock_surface {
            static ZOOM_RESET_LABELS: std::sync::OnceLock<Mutex<std::collections::HashSet<String>>> =
                std::sync::OnceLock::new();
            let need_zoom_reset = ZOOM_RESET_LABELS
                .get_or_init(|| Mutex::new(std::collections::HashSet::new()))
                .lock()
                .map(|mut set| set.insert(label.clone()))
                .unwrap_or(false);
            if need_zoom_reset {
                schedule_zoom_reset(&window);
            }
        }
        let mut clean = layout.sanitize();
        let changed = {
            let mut g = shared_arc.state.lock_ok();
            if clean.launcher_fullscreen.is_none() {
                clean.launcher_fullscreen = g.layout.launcher_fullscreen;
            }
            if clean.launcher_open.is_none() {
                clean.launcher_open = g.layout.launcher_open;
            }
            let axis_changed = matches!(clean.position, DockPosition::Left | DockPosition::Right)
                != matches!(g.layout.position, DockPosition::Left | DockPosition::Right);
            if clean.dock_content_span.is_none() && !axis_changed {
                clean.dock_content_span = g.layout.dock_content_span;
            }
            if clean.dock_content_thickness.is_none() && !axis_changed {
                clean.dock_content_thickness = g.layout.dock_content_thickness;
            }
            if clean.dock_module_span.is_none() && !axis_changed {
                clean.dock_module_span = g.layout.dock_module_span;
            }
            if clean.dock_side_pad.is_none() {
                clean.dock_side_pad = g.layout.dock_side_pad;
            }
            if clean.auto_expand_dock.is_none() {
                clean.auto_expand_dock = g.layout.auto_expand_dock;
            }
            let diff = g.layout != clean;
            g.layout = clean.clone();
            diff
        };
        if changed {
            sync_tray_checks(&app, &shared_arc);
            apply_all_dock_bounds(&app, &shared_arc.state);
        }
        let (applied_span, applied_thickness, max_allowed_span, scale_factor) = if is_dock_surface {
            let displays = win_monitor::enumerate_all_displays(&app);
            let vertical = matches!(clean.position, DockPosition::Left | DockPosition::Right);
            let g = shared_arc.state.lock_ok();
            let (bounds_phys, sf, disp_id) = if label != "main" {
                g.mirrors
                    .get(&label)
                    .map(|m| (m.dock_bounds_phys, m.dock_scale_factor.max(0.5), Some(m.display_id.clone())))
                    .unwrap_or((None, 1.0, None))
            } else {
                (g.dock_bounds_phys, g.dock_scale_factor.max(0.5), g.current_display_id.clone())
            };
            let target_disp = disp_id
                .as_deref()
                .and_then(|id| displays.iter().find(|d| d.id == id))
                .or_else(|| displays.iter().find(|d| d.primary))
                .or_else(|| displays.first());
            let max_span = target_disp.map(|d| compute_dock_max_resting_span(d.work_area, &clean));
            let (a_span, a_thick) = if let Some(b) = bounds_phys {
                let dip_w = (b.width as f64 / sf).round() as i32;
                let dip_h = (b.height as f64 / sf).round() as i32;
                if vertical {
                    (Some(dip_h), Some(dip_w))
                } else {
                    (Some(dip_w), Some(dip_h))
                }
            } else {
                (None, None)
            };
            (a_span, a_thick, max_span, Some(sf))
        } else {
            (None, None, None, None)
        };
        DockLayoutResponse {
            layout: clean,
            applied_span,
            applied_thickness,
            max_allowed_span,
            scale_factor,
        }
    })
    .await
    .unwrap_or(DockLayoutResponse {
        layout: fallback_clean,
        applied_span: None,
        applied_thickness: None,
        max_allowed_span: None,
        scale_factor: None,
    }))
}

#[tauri::command]
pub async fn cmd_set_fullscreen_hide(
    shared: State<'_, Arc<SharedApp>>,
    app: AppHandle,
    enabled: bool,
) -> Result<(), String> {
    let mut reveal = false;
    {
        let mut g = shared.state.lock_ok();
        g.fullscreen_hide = enabled;
        if !enabled {
            g.fullscreen_policy.update(false);
            g.dock_immersive.update(false);
            g.dock_peek_policy.reset();
            for m in g.mirrors.values_mut() {
                m.fullscreen_policy.update(false);
                m.peek_policy.reset();
            }
            reveal = !g.is_effective_auto_hide();
        }
    }
    if reveal {
        set_all_docks_visible(&app, &shared.state, true);
    }
    Ok(())
}

#[tauri::command]
pub async fn cmd_set_dodge_window(
    shared: State<'_, Arc<SharedApp>>,
    app: AppHandle,
    enabled: bool,
) -> Result<(), String> {
    let mut reveal = false;
    {
        let mut g = shared.state.lock_ok();
        g.dodge_window = enabled;
        if !enabled {
            g.dodge_occluded = false;
            g.auto_hide_policy.reset();
            for m in g.mirrors.values_mut() {
                m.dodge_occluded = false;
                m.auto_hide_policy.reset();
            }
            reveal = !g.auto_hide && !g.dock_immersive.should_hide();
        }
    }
    sync_tray_checks(&app, &shared);
    if reveal {
        set_all_docks_visible(&app, &shared.state, true);
    }
    Ok(())
}

#[tauri::command]
pub async fn cmd_set_dodge_exclude_apps(
    shared: State<'_, Arc<SharedApp>>,
    app: AppHandle,
    apps: Vec<String>,
) -> Result<(), String> {
    let clean: Vec<String> = apps
        .into_iter()
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty() && s.len() <= 120)
        .take(64)
        .collect();
    let reveal = {
        let mut g = shared.state.lock_ok();
        g.dodge_exclude_apps = Arc::new(clean);
        g.dodge_occluded = false;
        g.fullscreen_policy.update(false);
        g.dock_immersive.update(false);
        g.dock_peek_policy.reset();
        g.auto_hide_policy.reset();
        for m in g.mirrors.values_mut() {
            m.dodge_occluded = false;
            m.fullscreen_policy.update(false);
            m.peek_policy.reset();
            m.auto_hide_policy.reset();
        }
        !g.auto_hide && !g.boss_hidden
    };
    if reveal {
        set_all_docks_visible(&app, &shared.state, true);
    }
    Ok(())
}

#[tauri::command]
pub async fn cmd_set_auto_hide(
    shared: State<'_, Arc<SharedApp>>,
    app: AppHandle,
    enabled: bool,
) -> Result<(), String> {
    let reveal = {
        let mut g = shared.state.lock_ok();
        g.auto_hide = enabled;
        g.auto_hide_policy.reset();
        for m in g.mirrors.values_mut() {
            m.auto_hide_policy.reset();
        }
        (g.settings_open || !g.is_effective_auto_hide()) && !g.dock_immersive.should_hide()
    };
    sync_tray_checks(&app, &shared);
    if reveal {
        set_all_docks_visible(&app, &shared.state, true);
    }
    Ok(())
}

#[tauri::command]
pub async fn cmd_get_displays(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<DisplaySnapshot, String> {
    let state_c = shared.state.clone();
    Ok(tauri::async_runtime::spawn_blocking(move || get_displays_snapshot(&app, &state_c))
        .await
        .unwrap_or(DisplaySnapshot {
            mode: "primary".into(),
            active_id: None,
            displays: Vec::new(),
        }))
}

#[tauri::command]
pub async fn cmd_set_display_mode(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    mode: String,
) -> Result<DisplaySnapshot, String> {
    {
        let mut g = shared.state.lock_ok();
        g.display_mode = normalize_display_mode(&mode);
        g.auto_hide_policy.reset();
    }
    sync_tray_checks(&app, &shared);
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let snap = tauri::async_runtime::spawn_blocking(move || {
        if let Some(win) = app_c.get_webview_window("main") {
            apply_dock_bounds(&win, &state_c, &app_c);
        }
        sync_mirror_dock_windows(&app_c, &state_c);
        get_displays_snapshot(&app_c, &state_c)
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(snap)
}

#[tauri::command]
pub async fn cmd_get_running_targets(targets: Vec<String>) -> RunningTargetsResult {
    tauri::async_runtime::spawn_blocking(move || get_running_targets(&targets))
        .await
        .unwrap_or(RunningTargetsResult {
            targets: Vec::new(),
            resolved: std::collections::HashMap::new(),
            supported: false,
            error: Some("检测运行状态异常".into()),
        })
}

#[tauri::command]
pub async fn cmd_list_windows(app: AppHandle) -> WindowListResult {
    let events = app.state::<Arc<SharedApp>>().events.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let own_exe = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let (flashing_hwnds, flashing_exes) = events.snapshot_flashing();
        list_windows_with_attention(std::process::id(), &own_exe, &flashing_hwnds, &flashing_exes)
    })
    .await
    .unwrap_or(WindowListResult {
        windows: Vec::new(),
        attention_exes: Vec::new(),
        supported: false,
        error: Some("枚举窗口列表异常".into()),
    })
}

#[tauri::command]
pub async fn cmd_capture_window_thumbnail(hwnd: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || capture_window_thumbnail(&hwnd, 240, 150))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub async fn cmd_window_action(
    app: AppHandle,
    payload: WindowActionPayload,
) -> WindowActionResult {
    let events = app.state::<Arc<SharedApp>>().events.clone();
    tauri::async_runtime::spawn_blocking(move || match payload.action.as_str() {
        "activate" => {
            let raw = payload.hwnd.as_deref().unwrap_or("");
            if let Ok(hw) = raw.trim().parse::<usize>() {
                let exe = win_windows::query_process_exe_key_for_hwnd(hw);
                events.clear_flash(hw, exe.as_deref());
            }
            activate_window(raw)
        }
        "minimize" => minimize_window(payload.hwnd.as_deref().unwrap_or("")),
        "close" => close_window(payload.hwnd.as_deref().unwrap_or("")),
        "snap-left"
        | "snap-right"
        | "snap-center"
        | "snap-top"
        | "snap-bottom"
        | "snap-tl"
        | "snap-tr"
        | "snap-bl"
        | "snap-br" => {
            snap_window(payload.hwnd.as_deref().unwrap_or(""), payload.action.as_str())
        }
        "toggle-topmost" => toggle_window_topmost(payload.hwnd.as_deref().unwrap_or("")),
        "set-opacity" => set_window_opacity(
            payload.hwnd.as_deref().unwrap_or(""),
            payload.opacity.unwrap_or(100),
        ),
        "tile" => {
            let hwnds = payload.hwnds.unwrap_or_default();
            tile_windows(&hwnds)
        }
        "minimize-others" => {
            let own_exe = std::env::current_exe()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default();
            minimize_other_windows(
                std::process::id(),
                &own_exe,
                payload.target.as_deref().unwrap_or(""),
                payload.hwnd.as_deref(),
            )
        }
        "reveal-app" => {
            let own_exe = std::env::current_exe()
                .map(|p| p.to_string_lossy().to_string())
                .unwrap_or_default();
            let raw_t = payload.target.as_deref().unwrap_or("");
            let ek = win_windows::executable_key(raw_t);
            if !ek.is_empty() {
                events.clear_flash(0, Some(&ek));
            }
            reveal_hidden_app_window(std::process::id(), &own_exe, raw_t)
        }
        "close-all" => {
            let hwnds = payload.hwnds.unwrap_or_default();
            let capped: Vec<&String> = hwnds.iter().take(32).collect();
            let results: Vec<WindowActionResult> =
                capped.iter().map(|h| close_window(h)).collect();
            win_windows::summarize_close_all_results(capped.len(), &results)
        }
        _ => WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: Some("不支持的窗口操作".into()),
        },
    })
    .await
    .unwrap_or_else(|_| WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口操作任务异常".into()),
    })
}
