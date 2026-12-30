mod context_menu;
mod folder_stack;
mod state;
mod win_apps;
mod win_backdrop;
mod win_clipboard;
mod win_desktop;
mod win_downloads;
mod win_events;
mod win_files;
mod win_hotkeys;
mod win_icons;
mod win_migration;
mod win_monitor;
mod win_notifications;
mod win_ocr;
mod win_power;
mod win_recent;
mod win_shell;
mod win_switcher;
mod win_sysmon;
mod win_taskbar;
mod win_tray_proxy;
mod win_updater;
mod win_windhawk;
mod win_windows;

use context_menu::{build_context_menu, popup_menu, ContextMenuDescriptor, ContextMenuResult};
use folder_stack::{list_folder_stack, FolderStackOptions, FolderStackResult};
use serde::{Deserialize, Serialize};
use state::{
    compute_dock_max_resting_span, normalize_accelerator, normalize_display_mode, redact_text,
    DisplaySnapshot, DockLayout, DockPosition, Rect, RuntimeState,
};
use std::collections::VecDeque;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use win_apps::{default_targets, list_apps, scan_desktop, DefaultTargets, ListAppsResult, ScanDesktopResult};
use win_icons::{decode_custom_icon_file, get_icon_cached};
use win_monitor::{
    apply_all_dock_bounds, apply_dock_bounds, apply_preview_window_rect, get_displays_snapshot,
    hide_preview_window, schedule_zoom_reset, set_all_docks_visible, set_boss_hidden,
    set_click_through, set_dock_visible, set_top_bar_height, show_dock_and_focus,
    spawn_background_monitor, sync_desktop_widgets_window, sync_mirror_dock_windows,
    sync_notifications_window, sync_top_bar_window,
};
use win_shell::{
    adjust_system_volume, configure_login_item, control_media, desktop_integration_enabled,
    empty_recycle_bin_confirmed, get_battery, get_privilege_autostart_status, open_recycle_bin,
    open_target, open_target_with, open_target_with_args, query_media_state, query_recycle_bin,
    reveal_target, set_desktop_integration, set_login_item, spawn_elevated_relaunch, trash_files,
    AutostartUpdateResult, BasicResult, BatteryState, MediaState, PrivilegeAutostartStatus,
    RecycleBinInfo, TrashResult,
};
use win_sysmon::{query_system_monitor, SystemMonitorSnapshot};
use win_updater::{
    cancel_update, check_latest_release, download_and_install_update, InstallUpdateRequest,
    InstallUpdateResult, UpdateCheckResult,
};
use win_windows::{
    activate_window, capture_window_thumbnail, close_window, get_running_targets,
    list_windows_with_attention, minimize_other_windows, minimize_window, reveal_hidden_app_window,
    set_window_opacity, snap_window, tile_windows, toggle_window_topmost, RunningTargetsResult,
    WindowActionPayload, WindowActionResult, WindowListResult,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingDesktopImport {
    id: String,
    name: String,
    source: String,
    target: String,
}

#[derive(Clone)]
struct TrayControls {
    show: MenuItem<tauri::Wry>,
    auto_hide: CheckMenuItem<tauri::Wry>,
    dodge_window: CheckMenuItem<tauri::Wry>,
    hide_taskbar: CheckMenuItem<tauri::Wry>,
    pos_submenu: Submenu<tauri::Wry>,
    pos_bottom: CheckMenuItem<tauri::Wry>,
    pos_top: CheckMenuItem<tauri::Wry>,
    pos_left: CheckMenuItem<tauri::Wry>,
    pos_right: CheckMenuItem<tauri::Wry>,
    disp_submenu: Submenu<tauri::Wry>,
    disp_primary: CheckMenuItem<tauri::Wry>,
    disp_cursor: CheckMenuItem<tauri::Wry>,
    disp_all: CheckMenuItem<tauri::Wry>,
    power_submenu: Submenu<tauri::Wry>,
    power_lock: MenuItem<tauri::Wry>,
    power_sleep: MenuItem<tauri::Wry>,
    power_restart: MenuItem<tauri::Wry>,
    power_shutdown: MenuItem<tauri::Wry>,
    power_sign_out: MenuItem<tauri::Wry>,
    settings: MenuItem<tauri::Wry>,
    quit: MenuItem<tauri::Wry>,
}

/// Applies tray menu labels asynchronously on the main UI thread after dropping `tray_controls`
/// lock, eliminating cross-thread ABBA deadlocks against `sync_tray_checks` during startup.
fn apply_tray_language(app: &AppHandle, shared: &SharedApp, lang: &str) {
    let is_en = lang == "en-US";
    let Some(ctrl) = shared.tray_controls.lock().ok().and_then(|g| g.clone()) else {
        return;
    };
    let _ = app.run_on_main_thread(move || {
        let tr = |zh: &'static str, en: &'static str| if is_en { en } else { zh };
        let _ = ctrl.show.set_text(tr("打开 Lume Dock", "Show Lume Dock"));
        let _ = ctrl.auto_hide.set_text(tr("自动隐藏", "Auto-Hide Dock"));
        let _ = ctrl.dodge_window.set_text(tr("智能避让窗口", "Smart Window Dodge"));
        let _ = ctrl
            .hide_taskbar
            .set_text(tr("联动隐藏系统任务栏", "Auto-Hide Windows Taskbar"));
        let _ = ctrl.pos_submenu.set_text(tr("停靠位置", "Dock Position"));
        let _ = ctrl.pos_bottom.set_text(tr("屏幕底部（横排）", "Bottom (Horizontal)"));
        let _ = ctrl.pos_top.set_text(tr("屏幕顶部（横排）", "Top (Horizontal)"));
        let _ = ctrl.pos_left.set_text(tr("屏幕左侧（竖排）", "Left (Vertical)"));
        let _ = ctrl.pos_right.set_text(tr("屏幕右侧（竖排）", "Right (Vertical)"));
        let _ = ctrl.disp_submenu.set_text(tr("停靠显示器", "Dock Monitor"));
        let _ = ctrl.disp_primary.set_text(tr("主显示器", "Primary Display"));
        let _ = ctrl.disp_cursor.set_text(tr("跟随鼠标所在屏幕", "Follow Cursor Display"));
        let _ = ctrl.disp_all.set_text(tr("全部显示器（每屏独立）", "All Displays"));
        let _ = ctrl.power_submenu.set_text(tr("电源操作", "Power"));
        let _ = ctrl.power_lock.set_text(tr("锁屏", "Lock Screen"));
        let _ = ctrl.power_sleep.set_text(tr("睡眠", "Sleep"));
        let _ = ctrl.power_restart.set_text(tr("重启…", "Restart…"));
        let _ = ctrl.power_shutdown.set_text(tr("关机…", "Shut Down…"));
        let _ = ctrl.power_sign_out.set_text(tr("注销…", "Sign Out…"));
        let _ = ctrl.settings.set_text(tr("打开设置", "Dock Settings"));
        let _ = ctrl.quit.set_text(tr("退出 Lume Dock", "Quit Lume Dock"));
    });
}

struct SharedApp {
    state: Arc<Mutex<RuntimeState>>,
    events: Arc<win_events::WindowEventSignal>,
    pending_ctx_tx: Mutex<Option<std::sync::mpsc::Sender<String>>>,
    pending_imports: Mutex<VecDeque<PendingDesktopImport>>,
    import_error: Mutex<String>,
    tray_controls: Mutex<Option<TrayControls>>,
    settings_creating: AtomicBool,
    registered_launcher_shortcut: Mutex<Option<String>>,
    registered_boss_shortcut: Mutex<Option<String>>,
    registered_slot_shortcuts: Mutex<Vec<String>>,
    registered_clipboard_shortcut: Mutex<Option<String>>,
    registered_win_snap_shortcuts: Mutex<Vec<String>>,
    win_slot_hook: Mutex<win_hotkeys::WinSlotHookManager>,
    download_watcher: Mutex<win_downloads::DownloadWatcherManager>,
    glass_alt_tab_hook: Mutex<win_switcher::GlassAltTabHookManager>,
}

/// Syncs tray menu checkmarks asynchronously on the main UI thread with zero locks held so
/// worker-thread `set_checked()` can never ABBA-deadlock against main-thread IPC.
fn sync_tray_checks(app: &AppHandle, shared: &SharedApp) {
    let (auto_hide, dodge_window, hide_taskbar, position, display_mode) = {
        let g = shared.state.lock().unwrap();
        (
            g.auto_hide,
            g.dodge_window,
            g.hide_taskbar,
            g.layout.position,
            g.display_mode.clone(),
        )
    };
    let Some(ctrl) = shared.tray_controls.lock().ok().and_then(|g| g.clone()) else {
        return;
    };
    let _ = app.run_on_main_thread(move || {
        let _ = ctrl.auto_hide.set_checked(auto_hide);
        let _ = ctrl.dodge_window.set_checked(dodge_window);
        let _ = ctrl.hide_taskbar.set_checked(hide_taskbar);
        let _ = ctrl.pos_bottom.set_checked(position == DockPosition::Bottom);
        let _ = ctrl.pos_top.set_checked(position == DockPosition::Top);
        let _ = ctrl.pos_left.set_checked(position == DockPosition::Left);
        let _ = ctrl.pos_right.set_checked(position == DockPosition::Right);
        let _ = ctrl.disp_primary.set_checked(display_mode == "primary");
        let _ = ctrl.disp_cursor.set_checked(display_mode == "cursor");
        let _ = ctrl.disp_all.set_checked(display_mode == "all");
    });
}

fn app_data_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("lume-dock"))
}

fn queue_desktop_import(app: &AppHandle, shared: &SharedApp, raw_source: &str) {
    let source = raw_source.trim();
    if source.is_empty() {
        return;
    }
    let path = PathBuf::from(source);
    let ext_ok = path
        .extension()
        .map(|e| {
            let s = e.to_string_lossy().to_ascii_lowercase();
            s == "lnk" || s == "url"
        })
        .unwrap_or(false);
    if !ext_ok || !path.is_file() {
        if let Ok(mut err) = shared.import_error.lock() {
            *err = "仅支持通过桌面右键收纳 .lnk 或 .url 快捷方式".into();
        }
        let _ = app.emit("desktop-imports-changed", ());
        return;
    }
    let archive_dir = app_data_dir(app).join("Shortcuts");
    let _ = fs::create_dir_all(&archive_dir);
    let fname = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "shortcut.lnk".into());
    let id = format!(
        "imp-{}",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    );
    let dest = archive_dir.join(format!("{id}-{fname}"));
    if fs::copy(&path, &dest).is_err() {
        if let Ok(mut err) = shared.import_error.lock() {
            *err = "复制桌面快捷方式失败，原文件已保留".into();
        }
        let _ = app.emit("desktop-imports-changed", ());
        return;
    }
    let name = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| fname.clone());
    if let Ok(mut q) = shared.pending_imports.lock() {
        q.push_back(PendingDesktopImport {
            id,
            name,
            source: source.to_string(),
            target: dest.to_string_lossy().to_string(),
        });
    }
    let _ = app.emit("desktop-imports-changed", ());
}

fn show_dock_window(app: &AppHandle, shared: &SharedApp, focus: bool) {
    let was_boss_hidden = shared.state.lock().map(|g| g.boss_hidden).unwrap_or(false);
    if was_boss_hidden {
        set_boss_hidden(app, &shared.state, false);
    }
    if let Ok(mut g) = shared.state.lock() {
        g.fullscreen_policy.reveal();
        g.dock_immersive.reveal();
        g.dock_peek_policy.reset();
        g.auto_hide_policy.reset();
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = set_click_through(&win, false);
        if focus {
            show_dock_and_focus(&win);
        } else {
            set_dock_visible(&win, true);
        }
    }
}

struct AtomicResetGuard<'a>(&'a AtomicBool);
impl Drop for AtomicResetGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

/// Builds or focuses the Settings WebviewWindow.
/// MUST be invoked from a background/worker thread (never synchronously from the
/// Win32 main UI thread) so WebView2 COM initialization never deadlocks (P0-2).
fn open_settings_window_inner(app: &AppHandle, shared: &SharedApp) -> Result<(), String> {
    if let Some(existing) = app.get_webview_window("settings") {
        {
            let mut g = shared.state.lock().unwrap();
            g.settings_open = true;
            g.settings_focused = true;
            g.settings_preview_until_ms = win_monitor::now_ms().saturating_add(3000);
            g.auto_hide_policy.reset();
            for m in g.mirrors.values_mut() {
                m.auto_hide_policy.reset();
            }
        }
        set_all_docks_visible(app, &shared.state, true);
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }
    if shared
        .settings_creating
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }
    let _creating_guard = AtomicResetGuard(&shared.settings_creating);

    // Re-check after acquiring the creation guard in case another thread finished first
    if let Some(existing) = app.get_webview_window("settings") {
        {
            let mut g = shared.state.lock().unwrap();
            g.settings_open = true;
            g.settings_focused = true;
            g.settings_preview_until_ms = win_monitor::now_ms().saturating_add(3000);
            g.auto_hide_policy.reset();
            for m in g.mirrors.values_mut() {
                m.auto_hide_policy.reset();
            }
        }
        set_all_docks_visible(app, &shared.state, true);
        let _ = existing.show();
        let _ = existing.unminimize();
        let _ = existing.set_focus();
        return Ok(());
    }

    let (saved_bounds, backdrop, dark) = {
        let mut g = shared.state.lock().unwrap();
        g.settings_open = true;
        g.settings_focused = true;
        g.settings_preview_until_ms = win_monitor::now_ms().saturating_add(3000);
        g.auto_hide_policy.reset();
        for m in g.mirrors.values_mut() {
            m.auto_hide_policy.reset();
        }
        (g.settings_phys_bounds, g.settings_backdrop.clone(), g.settings_dark)
    };
    set_all_docks_visible(app, &shared.state, true);
    let mut builder = WebviewWindowBuilder::new(
        app,
        "settings",
        WebviewUrl::App("index.html?view=settings".into()),
    )
    .title("Lume Dock 设置")
    .inner_size(1020.0, 660.0)
    .min_inner_size(760.0, 520.0)
    .decorations(false)
    .transparent(backdrop != "none")
    .visible(false)
    .resizable(true)
    .always_on_top(false)
    .disable_drag_drop_handler();
    if saved_bounds.is_none() {
        builder = builder.center();
    }

    let win = match builder.build() {
        Ok(w) => w,
        Err(e) => {
            let msg = e.to_string();
            if let Ok(mut g) = shared.state.lock() {
                g.settings_open = false;
                g.settings_focused = false;
                g.settings_preview_until_ms = 0;
                g.record_error("settings:build", &redact_text(&msg));
            }
            return Err(msg);
        }
    };
    if let Some((bx, by, bw, bh)) = saved_bounds {
        let _ = win.set_size(PhysicalSize::new(bw, bh));
        let _ = win.set_position(PhysicalPosition::new(bx, by));
    }
    let _ = win_backdrop::apply_settings_backdrop(&win, &backdrop, dark);
    let state_arc = shared.state.clone();
    let win_for_ev = win.clone();
    win.on_window_event(move |event| match event {
        tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_) => {
            if let (Ok(pos), Ok(size)) = (win_for_ev.outer_position(), win_for_ev.inner_size()) {
                if size.width >= 600 && size.height >= 400 {
                    if let Ok(mut g) = state_arc.lock() {
                        g.settings_phys_bounds = Some((pos.x, pos.y, size.width, size.height));
                    }
                }
            }
        }
        tauri::WindowEvent::Focused(focused) => {
            if let Ok(mut g) = state_arc.lock() {
                g.settings_focused = *focused;
                if *focused {
                    g.settings_preview_until_ms = win_monitor::now_ms().saturating_add(1500);
                }
            }
        }
        tauri::WindowEvent::CloseRequested { .. } | tauri::WindowEvent::Destroyed => {
            if let Ok(mut g) = state_arc.lock() {
                g.settings_open = false;
                g.settings_focused = false;
                g.settings_preview_until_ms = 0;
                g.auto_hide_policy.reset();
                for m in g.mirrors.values_mut() {
                    m.auto_hide_policy.reset();
                }
            }
        }
        _ => {}
    });
    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
async fn cmd_set_language(app: AppHandle, shared: State<'_, Arc<SharedApp>>, lang: String) -> Result<(), String> {
    apply_tray_language(&app, &shared, lang.trim());
    Ok(())
}

#[tauri::command]
async fn cmd_open_settings(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    tauri::async_runtime::spawn_blocking(move || open_settings_window_inner(&app, &shared_arc))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn cmd_close_settings(app: AppHandle) {
    if let Some(w) = app.get_webview_window("settings") {
        let _ = w.close();
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SharedStateSyncPayload {
    source: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    settings_json: Option<String>,
}

/// Explicitly broadcasts preference/item changes across all WebView2 windows via Tauri IPC
/// so hidden/auto-hidden Dock windows never miss updates even when WebView2 suspends DOM
/// `storage` events on hidden controllers.
#[tauri::command]
async fn cmd_notify_shared_state(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    settings_json: Option<String>,
) -> Result<(), String> {
    let label = window.label().to_string();
    if label == "settings" {
        if let Ok(mut g) = shared.state.lock() {
            if g.settings_open {
                g.settings_preview_until_ms = win_monitor::now_ms().saturating_add(2500);
            }
        }
    }
    let safe_json = settings_json.filter(|s| !s.is_empty() && s.len() <= 64 * 1024);
    let _ = app.emit(
        "dock:state-sync",
        SharedStateSyncPayload {
            source: label,
            settings_json: safe_json,
        },
    );
    Ok(())
}

#[tauri::command]
async fn cmd_open_target(target: String, args: Option<String>) -> BasicResult {
    tauri::async_runtime::spawn_blocking(move || open_target_with_args(&target, args.as_deref()))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("打开目标失败".into()),
            count: None,
            canceled: None,
        })
}

#[tauri::command]
async fn cmd_open_target_with(target: String, paths: Vec<String>) -> BasicResult {
    tauri::async_runtime::spawn_blocking(move || open_target_with(&target, &paths))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("使用目标程序打开文件失败".into()),
            count: None,
            canceled: None,
        })
}

#[tauri::command]
async fn cmd_reveal_target(target: String) -> BasicResult {
    tauri::async_runtime::spawn_blocking(move || reveal_target(&target))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("定位文件位置失败".into()),
            count: None,
            canceled: None,
        })
}

#[tauri::command]
async fn cmd_list_folder(
    target: String,
    options: Option<FolderStackOptions>,
) -> FolderStackResult {
    tauri::async_runtime::spawn_blocking(move || list_folder_stack(&target, options))
        .await
        .unwrap_or(FolderStackResult {
            ok: false,
            not_directory: None,
            message: Some("读取文件夹失败".into()),
            path: None,
            folder: None,
            name: None,
            sort: None,
            total: None,
            truncated: None,
            items: None,
        })
}

#[tauri::command]
async fn cmd_set_window_backdrop(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    backdrop: String,
    dark: bool,
) -> Result<bool, String> {
    let norm = win_backdrop::normalize_backdrop(&backdrop).to_string();
    {
        let mut g = shared.state.lock().unwrap();
        g.settings_backdrop = norm.clone();
        g.settings_dark = dark;
    }
    if let Some(settings_win) = app.get_webview_window("settings") {
        return Ok(win_backdrop::apply_settings_backdrop(&settings_win, &norm, dark));
    }
    Ok(cfg!(windows))
}

#[tauri::command]
async fn cmd_show_dock_context_menu(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    descriptor: ContextMenuDescriptor,
) -> Result<ContextMenuResult, String> {
    let win = if window.label() == "main"
        || window.label() == "topbar"
        || window.label().starts_with("dock-mirror-")
    {
        window
    } else if let Some(main_win) = app.get_webview_window("main") {
        main_win
    } else {
        return Ok(ContextMenuResult { action: None });
    };
    let app_target = descriptor.target.as_deref().unwrap_or("").trim().to_string();
    let recent_docs = if (descriptor.kind == "item" || descriptor.kind == "running-app")
        && !app_target.is_empty()
    {
        let t_clone = app_target.clone();
        tauri::async_runtime::spawn_blocking(move || {
            win_recent::query_recent_docs_for_target(&t_clone, 5)
        })
        .await
        .unwrap_or_default()
    } else {
        Vec::new()
    };
    let menu = match build_context_menu(&app, &descriptor, &recent_docs) {
        Ok(Some(m)) => m,
        _ => return Ok(ContextMenuResult { action: None }),
    };
    let shared_arc = shared.inner().clone();
    {
        let mut g = shared_arc.state.lock().unwrap();
        if g.context_menu_open {
            return Ok(ContextMenuResult { action: None });
        }
        g.context_menu_open = true;
    }
    let _ = set_click_through(&win, false);
    let (action_tx, action_rx) = std::sync::mpsc::channel::<String>();
    if let Ok(mut slot) = shared_arc.pending_ctx_tx.lock() {
        *slot = Some(action_tx);
    }
    let (done_tx, done_rx) = std::sync::mpsc::channel::<()>();
    let x = descriptor.x;
    let y = descriptor.y;
    let is_physical = descriptor.is_physical.unwrap_or(false);
    let app_for_ui = app.clone();
    let action = tauri::async_runtime::spawn_blocking(move || {
        let _ = app_for_ui.run_on_main_thread(move || {
            let _ = popup_menu(&win, &menu, x, y, is_physical);
            let _ = done_tx.send(());
        });
        let _ = done_rx.recv_timeout(std::time::Duration::from_secs(120));
        action_rx
            .recv_timeout(std::time::Duration::from_millis(600))
            .ok()
    })
    .await
    .ok()
    .flatten();

    if let Ok(mut slot) = shared_arc.pending_ctx_tx.lock() {
        *slot = None;
    }
    if let Ok(mut g) = shared_arc.state.lock() {
        g.context_menu_open = false;
        g.auto_hide_policy.reset();
    }
    if let Some(ref act) = action {
        if let Some(idx_str) = act.strip_prefix("open-recent:") {
            if let Ok(idx) = idx_str.parse::<usize>() {
                if let Some(doc) = recent_docs.get(idx).cloned() {
                    let t_open = app_target.clone();
                    let _ = tauri::async_runtime::spawn_blocking(move || {
                        if doc.is_dir {
                            let _ = open_target(&doc.path);
                        } else if !t_open.is_empty() {
                            let res = open_target_with(&t_open, &[doc.path.clone()]);
                            if !res.ok {
                                let _ = open_target(&doc.path);
                            }
                        } else {
                            let _ = open_target(&doc.path);
                        }
                    })
                    .await;
                    return Ok(ContextMenuResult {
                        action: Some("opened-recent".into()),
                    });
                }
            }
        }
    }
    Ok(ContextMenuResult { action })
}

#[tauri::command]
async fn cmd_open_recycle_bin() -> BasicResult {
    tauri::async_runtime::spawn_blocking(open_recycle_bin)
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("打开回收站失败".into()),
            count: None,
            canceled: None,
        })
}

#[tauri::command]
async fn cmd_query_recycle_bin() -> RecycleBinInfo {
    tauri::async_runtime::spawn_blocking(query_recycle_bin)
        .await
        .unwrap_or(RecycleBinInfo {
            items: 0,
            bytes: 0,
            supported: false,
        })
}

#[tauri::command]
async fn cmd_trash_files(app: AppHandle, paths: Vec<String>) -> TrashResult {
    let dir = app_data_dir(&app).to_string_lossy().to_string();
    tauri::async_runtime::spawn_blocking(move || trash_files(&paths, &dir))
        .await
        .unwrap_or(TrashResult {
            ok: false,
            trashed: 0,
            skipped: 0,
            failed: 0,
            message: Some("移入回收站失败".into()),
        })
}

#[tauri::command]
async fn cmd_empty_recycle_bin(app: AppHandle) -> BasicResult {
    let confirmed = app
        .dialog()
        .message("确定永久删除回收站中的所有项目吗？此操作无法撤销。")
        .title("清空回收站")
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "清空回收站".into(),
            "取消".into(),
        ))
        .blocking_show();
    if !confirmed {
        return BasicResult {
            ok: false,
            message: None,
            count: None,
            canceled: Some(true),
        };
    }
    empty_recycle_bin_confirmed()
}

#[tauri::command]
async fn cmd_scan_desktop() -> ScanDesktopResult {
    tauri::async_runtime::spawn_blocking(scan_desktop)
        .await
        .unwrap_or(ScanDesktopResult {
            items: Vec::new(),
            warnings: Vec::new(),
            error: Some("扫描桌面失败".into()),
        })
}

#[tauri::command]
async fn cmd_scan_taskbar_pinned() -> ScanDesktopResult {
    tauri::async_runtime::spawn_blocking(win_apps::scan_taskbar_pinned)
        .await
        .unwrap_or(ScanDesktopResult {
            items: Vec::new(),
            warnings: Vec::new(),
            error: Some("扫描任务栏失败".into()),
        })
}

#[tauri::command]
async fn cmd_open_winx_menu() -> bool {
    tauri::async_runtime::spawn_blocking(win_windows::open_winx_menu)
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_open_task_view() -> bool {
    tauri::async_runtime::spawn_blocking(win_windows::open_task_view)
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_switch_virtual_desktop(direction: i32) -> bool {
    tauri::async_runtime::spawn_blocking(move || win_windows::switch_virtual_desktop(direction))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_list_system_tray_icons() -> win_tray_proxy::TrayProxyListResult {
    tauri::async_runtime::spawn_blocking(win_tray_proxy::list_system_tray_icons)
        .await
        .unwrap_or(win_tray_proxy::TrayProxyListResult {
            supported: false,
            items: Vec::new(),
            has_overflow: false,
        })
}

#[tauri::command]
async fn cmd_activate_system_tray_icon(
    name: String,
    right_click: Option<bool>,
    target: Option<String>,
    force_native_menu: Option<bool>,
    pid: Option<u32>,
) -> WindowActionResult {
    let rc = right_click.unwrap_or(false);
    let force_native = force_native_menu.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        win_tray_proxy::activate_system_tray_icon(&name, target.as_deref(), rc, force_native, pid)
    })
    .await
    .unwrap_or(WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("托盘唤醒任务异常".into()),
    })
}

#[tauri::command]
async fn cmd_quit_tray_app(target: String, pid: Option<u32>) -> WindowActionResult {
    tauri::async_runtime::spawn_blocking(move || {
        let own_exe = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        win_windows::quit_tray_app_with_pid(std::process::id(), &own_exe, &target, pid)
    })
    .await
    .unwrap_or(WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("退出后台程序任务异常".into()),
    })
}

#[tauri::command]
async fn cmd_open_native_tray_overflow() -> bool {
    tauri::async_runtime::spawn_blocking(win_tray_proxy::open_native_tray_overflow)
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_get_system_volume() -> win_desktop::AudioVolumeState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_system_volume)
        .await
        .unwrap_or(win_desktop::AudioVolumeState {
            supported: false,
            percent: 50,
            muted: false,
        })
}

#[tauri::command]
async fn cmd_set_system_volume(
    percent: Option<u8>,
    muted: Option<bool>,
) -> win_desktop::AudioVolumeState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_system_volume(percent, muted))
        .await
        .unwrap_or(win_desktop::AudioVolumeState {
            supported: false,
            percent: percent.unwrap_or(50).min(100),
            muted: muted.unwrap_or(false),
        })
}

#[tauri::command]
async fn cmd_get_system_theme() -> win_desktop::SystemThemeState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_system_theme)
        .await
        .unwrap_or(win_desktop::SystemThemeState {
            supported: false,
            dark: true,
        })
}

#[tauri::command]
async fn cmd_set_system_theme(dark: bool) -> win_desktop::SystemThemeState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_system_theme(dark))
        .await
        .unwrap_or(win_desktop::SystemThemeState {
            supported: false,
            dark,
        })
}

#[tauri::command]
async fn cmd_extract_wallpaper_accent() -> win_desktop::WallpaperAccentResult {
    tauri::async_runtime::spawn_blocking(win_desktop::extract_wallpaper_accent)
        .await
        .unwrap_or(win_desktop::WallpaperAccentResult {
            ok: false,
            accent: None,
            palette: Vec::new(),
            message: Some("壁纸取色任务失败".into()),
        })
}

#[tauri::command]
async fn cmd_run_system_action(
    app: AppHandle,
    action: String,
) -> win_desktop::SystemActionResult {
    let restoring_session = matches!(action.as_str(), "shutdown" | "restart" | "sign-out");
    if restoring_session {
        if let Some(shared) = app.try_state::<Arc<SharedApp>>() {
            stop_taskbar_enforcement(&shared);
        }
    }
    let data_dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || {
        if restoring_session {
            win_taskbar::restore_if_taken_over(&data_dir);
        }
        win_desktop::run_system_action(&action)
    })
    .await
    .unwrap_or(win_desktop::SystemActionResult {
        ok: false,
        message: Some("系统快捷指令执行异常".into()),
    })
}

#[tauri::command]
async fn cmd_import_icon_pack(
    app: AppHandle,
    targets: Vec<win_desktop::IconPackTarget>,
) -> win_desktop::IconPackImportResult {
    let picked = app
        .dialog()
        .file()
        .set_title("选择图标包文件夹（支持 PNG/ICO/JPG）")
        .blocking_pick_folder();
    let Some(folder) = picked else {
        return win_desktop::IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: Some(true),
            message: None,
        };
    };
    let dir = PathBuf::from(folder.to_string());
    tauri::async_runtime::spawn_blocking(move || win_desktop::scan_icon_pack_folder(&dir, &targets))
        .await
        .unwrap_or(win_desktop::IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("扫描图标包文件夹失败".into()),
        })
}

#[tauri::command]
async fn cmd_import_icon_pack_zip(
    app: AppHandle,
    targets: Vec<win_desktop::IconPackTarget>,
) -> win_desktop::IconPackImportResult {
    let picked = app
        .dialog()
        .file()
        .set_title("选择 ZIP 图标包文件")
        .add_filter("ZIP 图标包", &["zip"])
        .blocking_pick_file();
    let Some(file) = picked else {
        return win_desktop::IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: Some(true),
            message: None,
        };
    };
    let zip_path = PathBuf::from(file.to_string());
    tauri::async_runtime::spawn_blocking(move || win_desktop::scan_icon_pack_zip(&zip_path, &targets))
        .await
        .unwrap_or(win_desktop::IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("解析 ZIP 图标包失败".into()),
        })
}

#[tauri::command]
async fn cmd_pack_shelf_zip(paths: Vec<String>) -> win_desktop::PackZipResult {
    let dest = std::env::var_os("USERPROFILE")
        .map(|u| PathBuf::from(u).join("Desktop"))
        .filter(|p| p.is_dir())
        .unwrap_or_else(std::env::temp_dir);
    tauri::async_runtime::spawn_blocking(move || win_desktop::pack_files_to_zip(&paths, &dest))
        .await
        .unwrap_or(win_desktop::PackZipResult {
            ok: false,
            zip_path: None,
            count: 0,
            skipped: 0,
            message: Some("打包 ZIP 失败".into()),
        })
}

#[tauri::command]
async fn cmd_list_processes() -> Vec<win_windows::ProcessItem> {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || win_windows::list_killable_processes(own_pid, &own_exe))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn cmd_kill_process(pid: u32) -> win_windows::WindowActionResult {
    let own_pid = std::process::id();
    tauri::async_runtime::spawn_blocking(move || win_windows::kill_process_by_pid(pid, own_pid))
        .await
        .unwrap_or(win_windows::WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: Some("结束进程失败".into()),
        })
}

// === v0.29.0 Commands: WASAPI Audio Meter, Power Plan, Workspace Layouts/Snapshots, Clipboard 2.0, .lumepack ===

#[tauri::command]
async fn cmd_get_audio_meter() -> win_desktop::AudioMeterSnapshot {
    tauri::async_runtime::spawn_blocking(win_desktop::get_audio_peak_meter)
        .await
        .unwrap_or(win_desktop::AudioMeterSnapshot {
            supported: false,
            peak: 0.0,
            bars: [18, 22, 20, 16],
        })
}

#[tauri::command]
async fn cmd_get_power_plan() -> win_desktop::PowerPlanState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_power_plan)
        .await
        .unwrap_or(win_desktop::PowerPlanState {
            supported: false,
            active_id: "balanced".into(),
            active_name: "平衡模式".into(),
            message: None,
        })
}

#[tauri::command]
async fn cmd_set_power_plan(plan: String) -> win_desktop::PowerPlanState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_power_plan(&plan))
        .await
        .unwrap_or(win_desktop::PowerPlanState {
            supported: false,
            active_id: "balanced".into(),
            active_name: "平衡模式".into(),
            message: Some("切换电源计划失败".into()),
        })
}

#[tauri::command]
async fn cmd_apply_workspace_layout(layout_id: String) -> win_windows::WindowActionResult {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        win_windows::apply_workspace_layout(&layout_id, own_pid, &own_exe)
    })
    .await
    .unwrap_or(win_windows::WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("桌面布局排版失败".into()),
    })
}

#[tauri::command]
async fn cmd_capture_window_snapshot() -> Vec<win_windows::WindowSnapshotItem> {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || win_windows::capture_window_snapshot(own_pid, &own_exe))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn cmd_restore_window_snapshot(
    entries: Vec<win_windows::WindowSnapshotItem>,
) -> win_windows::WindowActionResult {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || {
        win_windows::restore_window_snapshot(&entries, own_pid, &own_exe)
    })
    .await
    .unwrap_or(win_windows::WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("恢复窗口快照失败".into()),
    })
}

#[tauri::command]
async fn cmd_pin_clipboard_entry(id: u64, pinned: bool) -> bool {
    tauri::async_runtime::spawn_blocking(move || win_clipboard::pin_entry(id, pinned))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_copy_clipboard_image(id: u64) -> win_desktop::SystemActionResult {
    tauri::async_runtime::spawn_blocking(move || match win_clipboard::copy_image(id) {
        Ok(()) => win_desktop::SystemActionResult {
            ok: true,
            message: Some("已复制图片到剪贴板".into()),
        },
        Err(msg) => win_desktop::SystemActionResult {
            ok: false,
            message: Some(msg),
        },
    })
    .await
    .unwrap_or(win_desktop::SystemActionResult {
        ok: false,
        message: Some("复制图片到剪贴板失败".into()),
    })
}

#[tauri::command]
async fn cmd_save_clipboard_image(id: u64) -> win_clipboard::ClipboardImageSaveResult {
    let dest = std::env::var_os("USERPROFILE")
        .map(|u| PathBuf::from(u).join("Desktop"))
        .filter(|p| p.is_dir())
        .unwrap_or_else(std::env::temp_dir);
    tauri::async_runtime::spawn_blocking(move || win_clipboard::save_image_to_dir(id, &dest))
        .await
        .unwrap_or(win_clipboard::ClipboardImageSaveResult {
            ok: false,
            path: None,
            message: Some("保存截图失败".into()),
        })
}

#[tauri::command]
async fn cmd_export_lume_pack(
    app: AppHandle,
    payload: win_desktop::LumePackExportPayload,
) -> win_desktop::LumePackExportResult {
    let safe_file = payload
        .name
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c > '\u{7f}' { c } else { '-' })
        .take(36)
        .collect::<String>();
    let default_name = format!("{}.lumepack", if safe_file.trim().is_empty() { "lume-theme" } else { safe_file.trim() });
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("导出整套 Lume Dock 桌搭皮肤包 (.lumepack)")
            .set_file_name(&default_name)
            .add_filter("Lume Theme Pack", &["lumepack", "zip"])
            .blocking_save_file()
    })
    .await
    .ok()
    .flatten();
    let Some(file) = picked else {
        return win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: Some(true),
            message: None,
        };
    };
    let out_path = PathBuf::from(file.to_string());
    tauri::async_runtime::spawn_blocking(move || match win_desktop::build_lume_pack_bytes(&payload) {
        Ok(bytes) => match std::fs::write(&out_path, &bytes) {
            Ok(_) => win_desktop::LumePackExportResult {
                ok: true,
                path: Some(out_path.to_string_lossy().to_string()),
                bytes: bytes.len(),
                canceled: None,
                message: None,
            },
            Err(e) => win_desktop::LumePackExportResult {
                ok: false,
                path: None,
                bytes: 0,
                canceled: None,
                message: Some(format!("写入 .lumepack 失败：{e}")),
            },
        },
        Err(msg) => win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: None,
            message: Some(msg),
        },
    })
    .await
    .unwrap_or(win_desktop::LumePackExportResult {
        ok: false,
        path: None,
        bytes: 0,
        canceled: None,
        message: Some("导出主题包失败".into()),
    })
}

#[tauri::command]
async fn cmd_import_lume_pack(app: AppHandle) -> win_desktop::LumePackImportResult {
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("导入整套 Lume Dock 桌搭皮肤包 (.lumepack)")
            .add_filter("Lume Theme Pack", &["lumepack", "zip"])
            .blocking_pick_file()
    })
    .await
    .ok()
    .flatten();
    let Some(file) = picked else {
        return win_desktop::LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: Some(true),
            message: None,
        };
    };
    let in_path = PathBuf::from(file.to_string());
    tauri::async_runtime::spawn_blocking(move || match std::fs::read(&in_path) {
        Ok(bytes) => win_desktop::parse_lume_pack_bytes(&bytes),
        Err(_) => win_desktop::LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("无法读取所选 .lumepack 文件".into()),
        },
    })
    .await
    .unwrap_or(win_desktop::LumePackImportResult {
        ok: false,
        name: None,
        author: None,
        theme_settings: None,
        backdrop_data_url: None,
        click_sound_data_url: None,
        hover_sound_data_url: None,
        custom_icons: Vec::new(),
        canceled: None,
        message: Some("解析 .lumepack 失败".into()),
    })
}

#[tauri::command]
async fn cmd_set_clipboard_shortcut(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let prev_combo = shared_arc
            .registered_clipboard_shortcut
            .lock()
            .ok()
            .and_then(|mut g| g.take());
        if let Some(old) = prev_combo {
            let _ = app.global_shortcut().unregister(old.as_str());
        }
        let Some(norm) = normalize_accelerator(&accelerator) else {
            return ShortcutResult {
                ok: false,
                accelerator: String::new(),
                registered: false,
                disabled: None,
                message: Some("快捷键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
            };
        };
        if norm.is_empty() {
            return ShortcutResult {
                ok: true,
                accelerator: String::new(),
                registered: false,
                disabled: Some(true),
                message: None,
            };
        }
        let combo = norm.replace("CommandOrControl", "CmdOrCtrl");
        let shared_clone = shared_arc.clone();
        match app.global_shortcut().on_shortcut(combo.as_str(), move |app_handle, _sc, ev| {
            if ev.state == ShortcutState::Pressed {
                show_dock_window(app_handle, &shared_clone, true);
                let _ = app_handle.emit("dock:open-clipboard", ());
            }
        }) {
            Ok(_) => {
                if let Ok(mut prev) = shared_arc.registered_clipboard_shortcut.lock() {
                    *prev = Some(combo);
                }
                ShortcutResult {
                    ok: true,
                    accelerator: norm,
                    registered: true,
                    disabled: None,
                    message: None,
                }
            }
            Err(_) => ShortcutResult {
                ok: false,
                accelerator: norm.clone(),
                registered: false,
                disabled: None,
                message: Some(format!("快捷键 {} 已被其他软件占用", norm.replace("CommandOrControl", "Ctrl"))),
            },
        }
    })
    .await
    .unwrap_or_else(|_| ShortcutResult {
        ok: false,
        accelerator: String::new(),
        registered: false,
        disabled: None,
        message: Some("设置剪贴板快捷键失败".into()),
    }))
}

#[tauri::command]
async fn cmd_set_window_snap_hotkeys(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<win_desktop::SystemActionResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let old_combos: Vec<String> = shared_arc
            .registered_win_snap_shortcuts
            .lock()
            .map(|mut g| g.drain(..).collect())
            .unwrap_or_default();
        for combo in old_combos {
            let _ = app.global_shortcut().unregister(combo.as_str());
        }
        if !enabled {
            return win_desktop::SystemActionResult {
                ok: true,
                message: Some("已关闭全局窗口分屏快捷键".into()),
            };
        }
        let specs: [(&str, &'static str); 6] = [
            ("CmdOrCtrl+Alt+ArrowLeft", "snap-left"),
            ("CmdOrCtrl+Alt+ArrowRight", "snap-right"),
            ("CmdOrCtrl+Alt+ArrowUp", "snap-center"),
            ("CmdOrCtrl+Alt+ArrowDown", "minimize"),
            ("CmdOrCtrl+Alt+Shift+ArrowLeft", "monitor-prev"),
            ("CmdOrCtrl+Alt+Shift+ArrowRight", "monitor-next"),
        ];
        let own_pid = std::process::id();
        let mut added = Vec::new();
        for (combo, mode) in specs {
            let m = mode;
            if app
                .global_shortcut()
                .on_shortcut(combo, move |_app_handle, _sc, ev| {
                    if ev.state == ShortcutState::Pressed {
                        tauri::async_runtime::spawn_blocking(move || match m {
                            "monitor-prev" => {
                                let _ = win_windows::move_foreground_window_to_monitor(-1, own_pid);
                            }
                            "monitor-next" => {
                                let _ = win_windows::move_foreground_window_to_monitor(1, own_pid);
                            }
                            _ => {
                                let _ = win_windows::snap_foreground_window(m, own_pid);
                            }
                        });
                    }
                })
                .is_ok()
            {
                added.push(combo.to_string());
            }
        }
        let count = added.len();
        if let Ok(mut prev) = shared_arc.registered_win_snap_shortcuts.lock() {
            *prev = added;
        }
        win_desktop::SystemActionResult {
            ok: count > 0,
            message: Some(format!("已启用全局窗口分屏与跨屏热键（成功注册 {count}/6）")),
        }
    })
    .await
    .unwrap_or(win_desktop::SystemActionResult {
        ok: false,
        message: Some("设置全局窗口分屏快捷键失败".into()),
    }))
}

#[tauri::command]
async fn cmd_set_desktop_widgets_window(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.desktop_widgets_enabled = enabled;
    }
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_desktop_widgets_window(&app_c, &state_c);
    })
    .await;
    Ok(enabled)
}

#[tauri::command]
async fn cmd_set_widgets_hit_rects(shared: State<'_, Arc<SharedApp>>, rects: Vec<Rect>) -> Result<(), String> {
    let clean: Vec<Rect> = rects
        .into_iter()
        .filter(|r| r.width > 0 && r.height > 0 && r.width <= 16384 && r.height <= 16384)
        .take(16)
        .collect();
    if let Ok(mut g) = shared.state.lock() {
        g.widgets_hit_rects_phys = clean;
    }
    Ok(())
}

#[tauri::command]
async fn cmd_set_glass_notifications_window(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.glass_notifications_enabled = enabled;
    }
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_notifications_window(&app_c, &state_c);
    })
    .await;
    Ok(enabled)
}

#[tauri::command]
async fn cmd_set_notifications_hit_rects(shared: State<'_, Arc<SharedApp>>, rects: Vec<Rect>) -> Result<(), String> {
    let clean: Vec<Rect> = rects
        .into_iter()
        .filter(|r| r.width > 0 && r.height > 0 && r.width <= 16384 && r.height <= 16384)
        .take(24)
        .collect();
    if let Ok(mut g) = shared.state.lock() {
        g.notifications_hit_rects_phys = clean;
    }
    Ok(())
}

#[tauri::command]
async fn cmd_request_notification_access() -> win_notifications::NotificationAccessResult {
    tauri::async_runtime::spawn_blocking(win_notifications::request_access)
        .await
        .unwrap_or(win_notifications::NotificationAccessResult {
            supported: false,
            status: "unsupported".into(),
            ok: false,
            message: Some("读取通知权限失败".into()),
        })
}

#[tauri::command]
async fn cmd_list_system_notifications() -> win_notifications::NotificationListResult {
    tauri::async_runtime::spawn_blocking(win_notifications::list_notifications)
        .await
        .unwrap_or(win_notifications::NotificationListResult {
            supported: false,
            access: "unsupported".into(),
            items: Vec::new(),
            message: None,
        })
}

#[tauri::command]
async fn cmd_dismiss_system_notification(id: u32) -> bool {
    tauri::async_runtime::spawn_blocking(move || win_notifications::dismiss_notification(id))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_clear_system_notifications() -> bool {
    tauri::async_runtime::spawn_blocking(win_notifications::clear_notifications)
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_detect_windhawk_status(app: AppHandle) -> win_windhawk::WindhawkStatus {
    let dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || win_windhawk::detect_status(&dir))
        .await
        .unwrap_or(win_windhawk::WindhawkStatus {
            supported: false,
            installed: false,
            install_kind: "unsupported".into(),
            windhawk_path: None,
            start_menu_mod_installed: false,
            notif_center_mod_installed: false,
            start_menu_has_backup: false,
            notif_center_has_backup: false,
            is_elevated: false,
            can_write_directly: false,
        })
}

#[tauri::command]
async fn cmd_apply_windhawk_mod_settings(
    app: AppHandle,
    mod_id: String,
    entries: Vec<win_windhawk::WindhawkSettingEntry>,
) -> win_windhawk::WindhawkActionResult {
    let dir = app_data_dir(&app);
    let mod_id_fallback = mod_id.clone();
    tauri::async_runtime::spawn_blocking(move || {
        win_windhawk::apply_mod_settings(&dir, &mod_id, entries)
    })
    .await
    .unwrap_or(win_windhawk::WindhawkActionResult {
        ok: false,
        mod_id: mod_id_fallback,
        needs_elevation: false,
        has_backup: false,
        message: "写入 Windhawk 配置失败".into(),
    })
}

#[tauri::command]
async fn cmd_restore_windhawk_mod_settings(
    app: AppHandle,
    mod_id: String,
) -> win_windhawk::WindhawkActionResult {
    let dir = app_data_dir(&app);
    let mod_id_fallback = mod_id.clone();
    tauri::async_runtime::spawn_blocking(move || win_windhawk::restore_mod_settings(&dir, &mod_id))
        .await
        .unwrap_or(win_windhawk::WindhawkActionResult {
            ok: false,
            mod_id: mod_id_fallback,
            needs_elevation: false,
            has_backup: false,
            message: "恢复 Windhawk 备份失败".into(),
        })
}

#[tauri::command]
async fn cmd_export_windhawk_config(
    app: AppHandle,
    filename: String,
    content: String,
) -> win_windhawk::WindhawkExportResult {
    let clean_name: String = filename
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.') {
                c
            } else {
                '-'
            }
        })
        .take(64)
        .collect();
    let default_name = if clean_name.trim_matches('.').is_empty() {
        "lume-windhawk-styler.yaml".to_string()
    } else {
        clean_name
    };
    let is_json = default_name.to_ascii_lowercase().ends_with(".json");
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let dialog = app
            .dialog()
            .file()
            .set_title("导出 Windhawk Styler 玻璃配置文件")
            .set_file_name(&default_name);
        let dialog = if is_json {
            dialog.add_filter("Windhawk JSON Config", &["json", "txt"])
        } else {
            dialog.add_filter("Windhawk YAML Config", &["yaml", "yml", "txt"])
        };
        dialog.blocking_save_file()
    })
    .await
    .ok()
    .flatten();
    let Some(file) = picked else {
        return win_windhawk::WindhawkExportResult {
            ok: false,
            path: None,
            canceled: true,
            message: None,
        };
    };
    let out_path = PathBuf::from(file.to_string());
    tauri::async_runtime::spawn_blocking(move || match std::fs::write(&out_path, content.as_bytes())
    {
        Ok(_) => win_windhawk::WindhawkExportResult {
            ok: true,
            path: Some(out_path.to_string_lossy().to_string()),
            canceled: false,
            message: None,
        },
        Err(e) => win_windhawk::WindhawkExportResult {
            ok: false,
            path: None,
            canceled: false,
            message: Some(format!("写入配置文件失败：{e}")),
        },
    })
    .await
    .unwrap_or(win_windhawk::WindhawkExportResult {
        ok: false,
        path: None,
        canceled: false,
        message: Some("导出配置文件失败".into()),
    })
}

#[tauri::command]
async fn cmd_emit_test_glass_notification(
    app: AppHandle,
    app_name: Option<String>,
    title: Option<String>,
    body: Option<String>,
) -> bool {
    let payload = serde_json::json!({
        "id": win_monitor::now_ms() as u32,
        "appName": win_notifications::sanitize_notification_text(app_name.as_deref().unwrap_or("Lume Dock"), 40),
        "title": win_notifications::sanitize_notification_text(title.as_deref().unwrap_or("玻璃质感通知预览"), 72),
        "body": win_notifications::sanitize_notification_text(body.as_deref().unwrap_or("已沿用当前程序坞的深浅色、毛玻璃与液态光影皮肤。"), 180),
        "createdMs": win_monitor::now_ms(),
        "isTest": true,
    });
    app.emit("dock:test-notification", payload).is_ok()
}

#[tauri::command]
async fn cmd_toggle_notifications_drawer(app: AppHandle) -> bool {
    app.emit("dock:toggle-notifications-drawer", true).is_ok()
}

#[tauri::command]
async fn cmd_toggle_start_menu(app: AppHandle) -> bool {
    app.emit("dock:toggle-start-menu", true).is_ok()
}

#[tauri::command]
async fn cmd_get_current_username() -> String {
    let raw = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "User".to_string());
    let clean = win_notifications::sanitize_notification_text(&raw, 40);
    if clean.is_empty() {
        "User".to_string()
    } else {
        clean
    }
}

#[tauri::command]
async fn cmd_set_top_bar_all_displays(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.top_bar_all_displays = enabled;
    }
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_top_bar_window(&app_c, &state_c);
    })
    .await;
    Ok(enabled)
}

#[tauri::command]
async fn cmd_set_snap_zones(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
    layout: Option<String>,
    ratio: Option<u8>,
) -> Result<win_desktop::SystemActionResult, String> {
    let norm = match layout.as_deref().unwrap_or("code-browse") {
        "thirds" => "thirds",
        "ultrawide-3" => "ultrawide-3",
        "quad" => "quad",
        "stack-2" => "stack-2",
        "stack-3" => "stack-3",
        _ => "code-browse",
    };
    let clamped_ratio = ratio.unwrap_or(65).clamp(40, 80);
    if let Ok(mut g) = shared.state.lock() {
        g.snap_zones_enabled = enabled;
        g.snap_zones_layout = norm.to_string();
        g.snap_zones_ratio = clamped_ratio;
    }
    Ok(win_desktop::SystemActionResult {
        ok: true,
        message: Some(if enabled {
            "已开启 Shift 拖拽玻璃分屏热区（按住 Shift 拖动任意窗口即可吸附）".into()
        } else {
            "已关闭 Shift 拖拽分屏热区".into()
        }),
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutStatusItem {
    id: String,
    label: String,
    accelerator: String,
    status: String,
    detail: String,
}

#[tauri::command]
async fn cmd_get_shortcut_status(shared: State<'_, Arc<SharedApp>>) -> Result<Vec<ShortcutStatusItem>, String> {
    let (launcher_cfg, boss_cfg, slot_mode) = shared
        .state
        .lock()
        .map(|g| (g.launcher_shortcut.clone(), g.boss_key.clone(), g.slot_shortcut_mode.clone()))
        .unwrap_or_default();
    let reg_launcher = shared.registered_launcher_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_boss = shared.registered_boss_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_clip = shared.registered_clipboard_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_snap = shared.registered_win_snap_shortcuts.lock().map(|g| g.len()).unwrap_or(0);
    let reg_slots = shared.registered_slot_shortcuts.lock().map(|g| g.len()).unwrap_or(0);
    let fmt_acc = |raw: &str| raw.replace("CommandOrControl", "Ctrl").replace("CmdOrCtrl", "Ctrl");

    Ok(vec![
        ShortcutStatusItem {
            id: "launcher".into(),
            label: "全部应用启动台".into(),
            accelerator: if launcher_cfg.is_empty() { "—".into() } else { fmt_acc(&launcher_cfg) },
            status: if launcher_cfg.is_empty() {
                "disabled".into()
            } else if reg_launcher.is_some() {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if launcher_cfg.is_empty() {
                "已关闭全局启动台呼出".into()
            } else if reg_launcher.is_some() {
                "已正常注册生效".into()
            } else {
                "可能被其他软件占用，请换一个组合键".into()
            },
        },
        ShortcutStatusItem {
            id: "boss".into(),
            label: "老板键（瞬间隐藏/恢复）".into(),
            accelerator: if boss_cfg.is_empty() { "—".into() } else { fmt_acc(&boss_cfg) },
            status: if boss_cfg.is_empty() {
                "disabled".into()
            } else if reg_boss.is_some() {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if boss_cfg.is_empty() {
                "未配置".into()
            } else if reg_boss.is_some() {
                "已正常注册生效".into()
            } else {
                "注册冲突，请更换快捷键".into()
            },
        },
        ShortcutStatusItem {
            id: "clipboard".into(),
            label: "剪贴板 2.0 独立浮窗".into(),
            accelerator: reg_clip.as_deref().map(fmt_acc).unwrap_or_else(|| "—".into()),
            status: if reg_clip.is_some() { "registered".into() } else { "disabled".into() },
            detail: if reg_clip.is_some() { "已正常注册生效".into() } else { "未配置".into() },
        },
        ShortcutStatusItem {
            id: "winsnap".into(),
            label: "全局窗口分屏与跨屏扔窗".into(),
            accelerator: "Ctrl+Alt+←/→/↑/↓ (+Shift)".into(),
            status: if reg_snap == 0 {
                "disabled".into()
            } else if reg_snap >= 6 {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if reg_snap == 0 {
                "未启用".into()
            } else if reg_snap >= 6 {
                "6/6 组方向与跨屏热键全部生效".into()
            } else {
                format!("部分热键冲突（仅成功注册 {reg_snap}/6）")
            },
        },
        ShortcutStatusItem {
            id: "slots".into(),
            label: "固定应用槽位 1–9 速启".into(),
            accelerator: match slot_mode.as_str() {
                "alt" => "Alt + 1..9".into(),
                "ctrl-alt" => "Ctrl+Alt + 1..9".into(),
                "win" => "Win + 1..9".into(),
                _ => "—".into(),
            },
            status: if slot_mode == "off" || slot_mode.is_empty() {
                "disabled".into()
            } else if slot_mode == "win" || reg_slots >= 9 {
                "registered".into()
            } else if reg_slots > 0 {
                "conflict".into()
            } else {
                "conflict".into()
            },
            detail: if slot_mode == "off" || slot_mode.is_empty() {
                "未启用".into()
            } else if slot_mode == "win" {
                "Win+1..9 钩子模式运行中".into()
            } else if reg_slots >= 9 {
                "9/9 槽位快捷键全部生效".into()
            } else {
                format!("部分槽位冲突（成功 {reg_slots}/9）")
            },
        },
    ])
}

#[tauri::command]
async fn cmd_fetch_synced_lyrics(
    title: String,
    artist: Option<String>,
    duration_sec: Option<u64>,
    local_dir: Option<String>,
    allow_online: Option<bool>,
) -> win_desktop::SyncedLyricsResult {
    let a = artist.unwrap_or_default();
    let online = allow_online.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        win_desktop::fetch_synced_lyrics(&title, &a, duration_sec, local_dir.as_deref(), online)
    })
    .await
    .unwrap_or(win_desktop::SyncedLyricsResult {
        ok: false,
        synced_lyrics: None,
        plain_lyrics: None,
        source: "none".into(),
        message: Some("歌词查询中断".into()),
    })
}

#[tauri::command]
async fn cmd_save_share_card_png(
    app: AppHandle,
    data_url: String,
    suggested_name: Option<String>,
) -> win_desktop::LumePackExportResult {
    use base64::Engine;
    let Some(b64) = data_url.strip_prefix("data:image/png;base64,") else {
        return win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: None,
            message: Some("无效的 PNG 海报数据".into()),
        };
    };
    if b64.len() > 8 * 1024 * 1024 {
        return win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: None,
            message: Some("海报图片体积超限".into()),
        };
    }
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64.trim()) else {
        return win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: None,
            message: Some("PNG 数据解码失败".into()),
        };
    };
    let clean_name = suggested_name
        .unwrap_or_else(|| "lume-dock-setup".into())
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '-' || c == '_' || c > '\u{7f}' { c } else { '-' })
        .take(40)
        .collect::<String>();
    let default_name = format!(
        "{}.png",
        if clean_name.trim().is_empty() { "lume-dock-setup" } else { clean_name.trim() }
    );
    let picked = tauri::async_runtime::spawn_blocking(move || {
        app.dialog()
            .file()
            .set_title("保存 Lume Dock 桌搭分享海报卡片")
            .set_file_name(&default_name)
            .add_filter("PNG Image", &["png"])
            .blocking_save_file()
    })
    .await
    .ok()
    .flatten();
    let Some(file) = picked else {
        return win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: Some(true),
            message: None,
        };
    };
    let out_path = PathBuf::from(file.to_string());
    let len = bytes.len();
    match tauri::async_runtime::spawn_blocking(move || std::fs::write(&out_path, &bytes).map(|_| out_path))
        .await
        .ok()
        .and_then(|r| r.ok())
    {
        Some(p) => win_desktop::LumePackExportResult {
            ok: true,
            path: Some(p.to_string_lossy().to_string()),
            bytes: len,
            canceled: None,
            message: Some("已保存高清桌搭分享海报卡片".into()),
        },
        None => win_desktop::LumePackExportResult {
            ok: false,
            path: None,
            bytes: 0,
            canceled: None,
            message: Some("保存海报文件失败".into()),
        },
    }
}

#[tauri::command]
async fn cmd_move_window_to_monitor(
    hwnd: Option<String>,
    direction: i32,
) -> win_windows::WindowActionResult {
    let dir = if direction < 0 { -1 } else { 1 };
    let own_pid = std::process::id();
    tauri::async_runtime::spawn_blocking(move || {
        if let Some(h) = hwnd.filter(|s| !s.trim().is_empty()) {
            win_windows::move_window_to_adjacent_monitor(&h, dir)
        } else {
            win_windows::move_foreground_window_to_monitor(dir, own_pid)
        }
    })
    .await
    .unwrap_or(win_windows::WindowActionResult {
        ok: false,
        action: Some("move-monitor".into()),
        closed: None,
        total: None,
        message: Some("跨屏移动窗口失败".into()),
    })
}

#[tauri::command]
async fn cmd_list_audio_devices() -> win_desktop::AudioOutputDevicesResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_audio_output_devices)
        .await
        .unwrap_or(win_desktop::AudioOutputDevicesResult {
            supported: false,
            devices: Vec::new(),
        })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct AudioDeviceSwitchResponse {
    ok: bool,
    supported: bool,
    devices: Vec<win_desktop::AudioOutputDevice>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
async fn cmd_set_audio_device(device_id: String) -> AudioDeviceSwitchResponse {
    tauri::async_runtime::spawn_blocking(move || {
        let act = win_desktop::set_default_audio_output_device(&device_id);
        let list = win_desktop::list_audio_output_devices();
        AudioDeviceSwitchResponse {
            ok: act.ok,
            supported: list.supported,
            devices: list.devices,
            message: act.message,
        }
    })
    .await
    .unwrap_or(AudioDeviceSwitchResponse {
        ok: false,
        supported: false,
        devices: Vec::new(),
        message: Some("切换音频输出设备失败".into()),
    })
}

#[tauri::command]
async fn cmd_open_target_elevated(
    target: String,
    launch_args: Option<String>,
) -> win_shell::BasicResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_shell::open_target_elevated(&target, launch_args.as_deref())
    })
    .await
    .unwrap_or(win_shell::BasicResult {
        ok: false,
        message: Some("管理员提权启动失败".into()),
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_run_workspace_scene(
    targets: Vec<String>,
    layout_id: String,
    ratio: Option<u8>,
) -> win_windows::WindowActionResult {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    let clean_targets: Vec<String> = targets
        .into_iter()
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty() && t.len() <= 2048 && !t.chars().any(|c| c.is_control()))
        .take(4)
        .collect();
    let clamped_ratio = ratio.unwrap_or(65).clamp(40, 80);
    tauri::async_runtime::spawn_blocking(move || {
        let mut launched = 0usize;
        for t in &clean_targets {
            let res = win_shell::open_target(t);
            if res.ok {
                launched += 1;
            }
        }
        if launched > 0 {
            std::thread::sleep(std::time::Duration::from_millis(750));
        }
        let mut layout_res =
            win_windows::apply_workspace_layout_with_ratio(&layout_id, clamped_ratio, own_pid, &own_exe);
        if launched > 0 && layout_res.ok {
            layout_res.message = Some(format!(
                "已拉起 {} 个应用并按「{}」排布窗口",
                launched, layout_id
            ));
        } else if launched > 0 && !layout_res.ok {
            layout_res.ok = true;
            layout_res.message = Some(format!("已启动 {} 个场景应用", launched));
        }
        layout_res
    })
    .await
    .unwrap_or(win_windows::WindowActionResult {
        ok: false,
        action: Some("workspace-scene".into()),
        closed: None,
        total: None,
        message: Some("工作区场景启动失败".into()),
    })
}

#[tauri::command]
async fn cmd_fetch_community_themes() -> win_desktop::CommunityThemesResult {
    tauri::async_runtime::spawn_blocking(win_desktop::fetch_community_themes)
        .await
        .unwrap_or(win_desktop::CommunityThemesResult {
            ok: false,
            items: Vec::new(),
            message: Some("社区主题拉取中断".into()),
        })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthCheckItem {
    id: String,
    title: String,
    status: String,
    detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    fix_action: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    fix_label: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HealthCheckReport {
    ok: bool,
    runtime: String,
    version: String,
    checks: Vec<HealthCheckItem>,
}

#[tauri::command]
async fn cmd_run_health_check(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
) -> Result<HealthCheckReport, String> {
    let shared_arc = shared.inner().clone();
    let app_clone = app.clone();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let ver = app_clone.package_info().version.to_string();
        let displays = win_monitor::enumerate_all_displays(&app_clone);
        let scales: std::collections::HashSet<u32> = displays
            .iter()
            .map(|d| (d.scale_factor * 100.0).round() as u32)
            .collect();
        let displays_count = displays.len().max(1);
        let mixed_dpi = scales.len() > 1;
        let (taskbar_mode, fullscreen_hide, top_bar_on, err_count) =
            if let Ok(g) = shared_arc.state.lock() {
                (
                    g.taskbar_mode.clone(),
                    g.fullscreen_hide,
                    g.top_bar_enabled,
                    g.recent_errors.len(),
                )
            } else {
                ("off".into(), true, false, 0)
            };
        let checks = vec![
            HealthCheckItem {
                id: "runtime".into(),
                title: "Rust + Tauri v2 原生引擎".into(),
                status: "ok".into(),
                detail: format!("运行正常（v{ver}，WebView2 轻量化架构，零后台残留）"),
                fix_action: None,
                fix_label: None,
            },
            HealthCheckItem {
                id: "displays".into(),
                title: "显示器与高分屏 DPI 缩放".into(),
                status: if mixed_dpi { "info".into() } else { "ok".into() },
                detail: if mixed_dpi {
                    format!("检测到 {displays_count} 台混合 DPI 显示器，已自动启用 PerMonitorV2 物理像素校准")
                } else {
                    format!("检测到 {displays_count} 台显示器，DPI 比例一致")
                },
                fix_action: None,
                fix_label: None,
            },
            HealthCheckItem {
                id: "taskbar".into(),
                title: "Windows 原生任务栏联动".into(),
                status: if taskbar_mode == "off" { "info".into() } else { "ok".into() },
                detail: match taskbar_mode.as_str() {
                    "full-hide" => "已开启「彻底隐藏任务栏」，退出程序时自动还原".into(),
                    "auto-hide" => "已开启「系统任务栏自动隐藏」".into(),
                    _ => "系统任务栏保持默认可见；若感觉底部重叠可一键隐藏".into(),
                },
                fix_action: if taskbar_mode == "off" {
                    Some("taskbar-full-hide".into())
                } else {
                    Some("taskbar-restore".into())
                },
                fix_label: if taskbar_mode == "off" {
                    Some("开启彻底隐藏".into())
                } else {
                    Some("恢复原生任务栏".into())
                },
            },
            HealthCheckItem {
                id: "fullscreen".into(),
                title: "全屏游戏与反作弊防误弹".into(),
                status: if fullscreen_hide { "ok".into() } else { "warn".into() },
                detail: if fullscreen_hide {
                    "全屏自动隐藏与 3D 视角锁防误弹已开启（适配 LOL / FPS / 模拟器）".into()
                } else {
                    "当前关闭了全屏自动隐藏，玩全屏游戏时可能被 Dock 遮挡".into()
                },
                fix_action: if fullscreen_hide { None } else { Some("enable-fullscreen-hide".into()) },
                fix_label: if fullscreen_hide { None } else { Some("立即开启".into()) },
            },
            HealthCheckItem {
                id: "topbar".into(),
                title: "独立顶部状态栏与工作区".into(),
                status: "ok".into(),
                detail: if top_bar_on {
                    "独立顶栏已开启，已启用静默工作区隔离（防 Edge 最大化跳动）".into()
                } else {
                    "独立顶栏当前未开启，可随时在「位置与行为」中开启（含悬浮分段风格）".into()
                },
                fix_action: None,
                fix_label: None,
            },
            HealthCheckItem {
                id: "errors".into(),
                title: "运行期异常监控".into(),
                status: if err_count == 0 { "ok".into() } else { "warn".into() },
                detail: if err_count == 0 {
                    "本次会话零运行时异常，各模块健康".into()
                } else {
                    format!("捕获到 {err_count} 条可恢复异常，建议导出脱敏诊断报告排查")
                },
                fix_action: if err_count > 0 { Some("export-diagnostics".into()) } else { None },
                fix_label: if err_count > 0 { Some("导出诊断".into()) } else { None },
            },
        ];
        HealthCheckReport {
            ok: true,
            runtime: "tauri-v2".into(),
            version: ver,
            checks,
        }
    })
    .await
    .unwrap_or_else(|_| HealthCheckReport {
        ok: false,
        runtime: "tauri-v2".into(),
        version: env!("CARGO_PKG_VERSION").into(),
        checks: Vec::new(),
    }))
}

#[tauri::command]
async fn cmd_set_clipboard_history(shared: State<'_, Arc<SharedApp>>, enabled: bool) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.clipboard_history_enabled = enabled;
    }
    let _ = tauri::async_runtime::spawn_blocking(move || {
        win_clipboard::set_enabled(enabled);
    })
    .await;
    Ok(BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_list_clipboard_history(query: Option<String>) -> win_clipboard::ClipboardHistoryResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_clipboard::list_history(query.as_deref().unwrap_or(""))
    })
    .await
    .unwrap_or(win_clipboard::ClipboardHistoryResult {
        enabled: false,
        supported: cfg!(windows),
        items: Vec::new(),
    })
}

#[tauri::command]
async fn cmd_copy_clipboard_text(text: String) -> BasicResult {
    match tauri::async_runtime::spawn_blocking(move || win_clipboard::copy_text(&text)).await {
        Ok(Ok(())) => BasicResult {
            ok: true,
            message: None,
            count: None,
            canceled: None,
        },
        Ok(Err(msg)) => BasicResult {
            ok: false,
            message: Some(msg),
            count: None,
            canceled: None,
        },
        Err(_) => BasicResult {
            ok: false,
            message: Some("复制剪贴板内容失败".into()),
            count: None,
            canceled: None,
        },
    }
}

#[tauri::command]
async fn cmd_clear_clipboard_history() -> BasicResult {
    let _ = tauri::async_runtime::spawn_blocking(win_clipboard::clear_history).await;
    BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    }
}

#[tauri::command]
async fn cmd_set_screenshot_flyin(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.screenshot_flyin_enabled = enabled;
    }
    let _ = tauri::async_runtime::spawn_blocking(move || {
        win_clipboard::set_screenshot_flyin_enabled(enabled);
    })
    .await;
    Ok(BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_set_download_flyin(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.download_flyin_enabled = enabled;
    }
    let shared_arc = shared.inner().clone();
    let ok = tauri::async_runtime::spawn_blocking(move || {
        if let Ok(mut mgr) = shared_arc.download_watcher.lock() {
            if enabled {
                mgr.start(app)
            } else {
                mgr.stop();
                true
            }
        } else {
            false
        }
    })
    .await
    .unwrap_or(false);
    Ok(BasicResult {
        ok: !enabled || ok || !cfg!(windows),
        message: if enabled && !ok && cfg!(windows) {
            Some("未能打开系统下载文件夹监控".into())
        } else {
            None
        },
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_set_otp_capture(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.otp_capture_enabled = enabled;
    }
    Ok(BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_set_glass_alt_tab(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.glass_alt_tab_enabled = enabled;
    }
    let shared_arc = shared.inner().clone();
    let ok = tauri::async_runtime::spawn_blocking(move || {
        if let Ok(mut hook) = shared_arc.glass_alt_tab_hook.lock() {
            if enabled {
                hook.start(app)
            } else {
                hook.stop();
                true
            }
        } else {
            false
        }
    })
    .await
    .unwrap_or(false);
    Ok(BasicResult {
        ok: !enabled || ok || !cfg!(windows),
        message: if enabled && !ok && cfg!(windows) {
            Some("注册玻璃 Alt+Tab 快捷键监听失败".into())
        } else {
            None
        },
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_clear_alt_tab_session() -> BasicResult {
    let _ = tauri::async_runtime::spawn_blocking(win_switcher::clear_active_session).await;
    BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    }
}

#[tauri::command]
async fn cmd_ocr_clipboard_image(id: u64) -> win_ocr::OcrResult {
    tauri::async_runtime::spawn_blocking(move || match win_clipboard::get_image_png_bytes(id) {
        Some(bytes) => win_ocr::ocr_image_bytes(&bytes),
        None => win_ocr::OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some("找不到该剪贴板图片或已被清理".into()),
        },
    })
    .await
    .unwrap_or(win_ocr::OcrResult {
        ok: false,
        supported: cfg!(windows),
        text: String::new(),
        lines: Vec::new(),
        message: Some("离线文字识别执行失败".into()),
    })
}

#[tauri::command]
async fn cmd_ocr_image_file(path: String) -> win_ocr::OcrResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_ocr::ocr_image_file(std::path::Path::new(&path))
    })
        .await
        .unwrap_or(win_ocr::OcrResult {
            ok: false,
            supported: cfg!(windows),
            text: String::new(),
            lines: Vec::new(),
            message: Some("离线文字识别执行失败".into()),
        })
}

#[tauri::command]
async fn cmd_get_keep_awake() -> win_desktop::KeepAwakeState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_keep_awake)
        .await
        .unwrap_or(win_desktop::KeepAwakeState {
            supported: false,
            active: false,
            minutes: 0,
            remaining_sec: 0,
        })
}

#[tauri::command]
async fn cmd_set_keep_awake(enabled: bool, minutes: Option<u32>) -> win_desktop::KeepAwakeState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_keep_awake(enabled, minutes.unwrap_or(0)))
        .await
        .unwrap_or_else(|_| win_desktop::get_keep_awake())
}

#[tauri::command]
async fn cmd_sample_cursor_pixel() -> win_desktop::CursorPixelSample {
    tauri::async_runtime::spawn_blocking(win_desktop::sample_cursor_pixel)
        .await
        .unwrap_or(win_desktop::CursorPixelSample {
            supported: false,
            hex: String::new(),
            r: 0,
            g: 0,
            b: 0,
            x: 0,
            y: 0,
            left_down: false,
            right_down: false,
            esc_down: false,
        })
}

#[tauri::command]
async fn cmd_get_display_brightness() -> win_desktop::DisplayBrightnessState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_display_brightness)
        .await
        .unwrap_or(win_desktop::DisplayBrightnessState {
            supported: false,
            percent: 70,
            monitor_count: 0,
        })
}

#[tauri::command]
async fn cmd_set_display_brightness(percent: u8) -> win_desktop::DisplayBrightnessState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_display_brightness(percent))
        .await
        .unwrap_or(win_desktop::DisplayBrightnessState {
            supported: false,
            percent: percent.min(100),
            monitor_count: 0,
        })
}

#[tauri::command]
async fn cmd_schedule_shutdown(minutes: Option<u32>) -> win_desktop::ScheduledShutdownResult {
    tauri::async_runtime::spawn_blocking(move || win_desktop::schedule_system_shutdown(minutes))
        .await
        .unwrap_or(win_desktop::ScheduledShutdownResult {
            ok: false,
            active: false,
            minutes: 0,
            message: Some("定时关机执行异常".into()),
        })
}

#[tauri::command]
async fn cmd_list_audio_sessions() -> win_desktop::AudioSessionsResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_audio_sessions)
        .await
        .unwrap_or(win_desktop::AudioSessionsResult {
            supported: false,
            sessions: Vec::new(),
        })
}

#[tauri::command]
async fn cmd_set_app_audio_volume(
    pid: u32,
    percent: Option<u8>,
    muted: Option<bool>,
) -> win_desktop::AudioSessionsResult {
    tauri::async_runtime::spawn_blocking(move || {
        win_desktop::set_app_audio_volume(pid, percent, muted)
    })
    .await
    .unwrap_or(win_desktop::AudioSessionsResult {
        supported: false,
        sessions: Vec::new(),
    })
}

#[tauri::command]
async fn cmd_list_removable_drives() -> win_desktop::RemovableDrivesResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_removable_drives)
        .await
        .unwrap_or(win_desktop::RemovableDrivesResult {
            supported: false,
            drives: Vec::new(),
        })
}

#[tauri::command]
async fn cmd_eject_removable_drive(letter: String) -> win_desktop::EjectDriveResult {
    let letter_c = letter.clone();
    tauri::async_runtime::spawn_blocking(move || win_desktop::eject_removable_drive(&letter_c))
        .await
        .unwrap_or(win_desktop::EjectDriveResult {
            ok: false,
            letter,
            message: Some("安全弹出磁盘执行异常".into()),
        })
}

#[tauri::command]
async fn cmd_fetch_website_favicon(url: String) -> win_desktop::FaviconFetchResult {
    tauri::async_runtime::spawn_blocking(move || win_desktop::fetch_website_favicon(&url))
        .await
        .unwrap_or(win_desktop::FaviconFetchResult {
            ok: false,
            data_url: None,
        })
}

#[tauri::command]
async fn cmd_fetch_weather(city: String) -> win_desktop::WeatherSnapshot {
    let city_c = city.clone();
    tauri::async_runtime::spawn_blocking(move || win_desktop::fetch_weather(&city_c))
        .await
        .unwrap_or(win_desktop::WeatherSnapshot {
            ok: false,
            city,
            temp_c: 0,
            feels_like_c: 0,
            temp_min_c: 0,
            temp_max_c: 0,
            humidity: 0,
            wind_kmh: 0,
            weather_code: 0,
            condition: String::new(),
            condition_en: String::new(),
            icon: "⛅".into(),
            updated_at: String::new(),
            message: Some("实时天气查询异常".into()),
        })
}

#[tauri::command]
async fn cmd_search_local_files(
    query: String,
    limit: Option<usize>,
    refresh: Option<bool>,
) -> win_files::FileSearchResult {
    let lim = limit.unwrap_or(8).clamp(1, 20);
    let force = refresh.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || win_files::search_local_files(&query, lim, force))
        .await
        .unwrap_or(win_files::FileSearchResult {
            items: Vec::new(),
            indexed: 0,
        })
}

#[tauri::command]
async fn cmd_set_top_bar(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    {
        let mut g = shared.state.lock().unwrap();
        g.top_bar_enabled = enabled;
        if !enabled {
            g.top_bar_fullscreen_policy.update(false);
        }
    }
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_top_bar_window(&app_c, &state_c);
    })
    .await;
    Ok(enabled)
}

#[tauri::command]
async fn cmd_set_top_bar_height(app: AppHandle, shared: State<'_, Arc<SharedApp>>, height: i32) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        set_top_bar_height(&app, &state_c, height);
    })
    .await;
    Ok(())
}

#[tauri::command]
async fn cmd_open_launcher(app: AppHandle, shared: State<'_, Arc<SharedApp>>) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        show_dock_window(&app, &shared_arc, false);
        let _ = app.emit("shortcut:open-launcher", ());
    })
    .await;
    Ok(())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ListAppsOptions {
    refresh: Option<bool>,
    targets: Option<Vec<String>>,
}

#[tauri::command]
async fn cmd_list_apps(options: Option<ListAppsOptions>) -> ListAppsResult {
    let refresh = options.as_ref().and_then(|o| o.refresh).unwrap_or(false);
    let extra = options.and_then(|o| o.targets).unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || list_apps(&extra, refresh))
        .await
        .unwrap_or(ListAppsResult {
            items: Vec::new(),
            warnings: Vec::new(),
            identities: Vec::new(),
        })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PickTargetResult {
    #[serde(skip_serializing_if = "Option::is_none")]
    target: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<String>,
}

#[tauri::command]
async fn cmd_pick_target(app: AppHandle, kind: String) -> PickTargetResult {
    let picked = if kind == "folder" {
        app.dialog().file().set_title("选择文件夹").blocking_pick_folder()
    } else if kind == "file" {
        app.dialog()
            .file()
            .set_title("选择程序或快捷方式")
            .add_filter("程序与快捷方式", &["lnk", "url", "exe", "bat", "cmd", "ps1"])
            .blocking_pick_file()
    } else {
        return PickTargetResult {
            target: None,
            name: None,
            canceled: None,
            error: Some("请选择文件或文件夹".into()),
        };
    };
    let Some(fp) = picked else {
        return PickTargetResult {
            target: None,
            name: None,
            canceled: Some(true),
            error: None,
        };
    };
    let target = fp.to_string();
    let p = PathBuf::from(&target);
    let name = if kind == "folder" {
        p.file_name().map(|n| n.to_string_lossy().to_string())
    } else {
        p.file_stem().map(|n| n.to_string_lossy().to_string())
    }
    .unwrap_or_else(|| target.clone());
    PickTargetResult {
        target: Some(target),
        name: Some(name),
        canceled: None,
        error: None,
    }
}

#[tauri::command]
async fn cmd_get_icon(target: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || get_icon_cached(&target))
        .await
        .ok()
        .flatten()
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PickCustomIconResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
async fn cmd_pick_custom_icon(app: AppHandle) -> PickCustomIconResult {
    let picked = app
        .dialog()
        .file()
        .set_title("选择自定义图标")
        .add_filter("图标图片", &["png", "jpg", "jpeg", "ico"])
        .blocking_pick_file();
    let Some(fp) = picked else {
        return PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: Some(true),
            message: None,
        };
    };
    match decode_custom_icon_file(&fp.to_string()) {
        Ok(data_url) => PickCustomIconResult {
            ok: true,
            icon: Some(data_url),
            canceled: None,
            message: None,
        },
        Err(msg) => PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some(msg),
        },
    }
}

#[tauri::command]
async fn cmd_get_default_targets() -> DefaultTargets {
    tauri::async_runtime::spawn_blocking(default_targets)
        .await
        .unwrap_or_else(|_| default_targets())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigExportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
async fn cmd_export_config(app: AppHandle, payload: serde_json::Value) -> ConfigExportResult {
    let Ok(serialized) = serde_json::to_string_pretty(&payload) else {
        return ConfigExportResult {
            ok: false,
            file_path: None,
            canceled: None,
            message: Some("配置序列化失败".into()),
        };
    };
    if serialized.len() > 16_000_000 {
        return ConfigExportResult {
            ok: false,
            file_path: None,
            canceled: None,
            message: Some("配置文件过大（超过 16 MiB），无法导出".into()),
        };
    }
    let dest = app
        .dialog()
        .file()
        .set_title("导出 Lume Dock 完整配置备份")
        .set_file_name("lume-dock-backup.json")
        .add_filter("Lume Dock 配置备份", &["json"])
        .blocking_save_file();
    let Some(fp) = dest else {
        return ConfigExportResult {
            ok: false,
            file_path: None,
            canceled: Some(true),
            message: None,
        };
    };
    let path_str = fp.to_string();
    match fs::write(&path_str, serialized) {
        Ok(_) => ConfigExportResult {
            ok: true,
            file_path: Some(path_str),
            canceled: None,
            message: None,
        },
        Err(e) => ConfigExportResult {
            ok: false,
            file_path: None,
            canceled: None,
            message: Some(e.to_string()),
        },
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ConfigImportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
async fn cmd_import_config(app: AppHandle) -> ConfigImportResult {
    let picked = app
        .dialog()
        .file()
        .set_title("导入 Lume Dock 配置")
        .add_filter("Lume Dock 配置", &["json"])
        .blocking_pick_file();
    let Some(fp) = picked else {
        return ConfigImportResult {
            ok: false,
            data: None,
            canceled: Some(true),
            message: None,
        };
    };
    let path_str = fp.to_string();
    let Ok(meta) = fs::metadata(&path_str) else {
        return ConfigImportResult {
            ok: false,
            data: None,
            canceled: None,
            message: Some("无法读取配置文件".into()),
        };
    };
    if meta.len() > 16_000_000 {
        return ConfigImportResult {
            ok: false,
            data: None,
            canceled: None,
            message: Some("配置文件过大（超过 16 MiB），无法导入".into()),
        };
    }
    match fs::read_to_string(&path_str)
        .ok()
        .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
    {
        Some(v) if v.is_object() => ConfigImportResult {
            ok: true,
            data: Some(v),
            canceled: None,
            message: None,
        },
        _ => ConfigImportResult {
            ok: false,
            data: None,
            canceled: None,
            message: Some("无法读取配置文件，请选择有效的 JSON 配置".into()),
        },
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DiagnosticsExportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    bytes: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

fn build_diagnostics_report(
    app: &AppHandle,
    shared: &SharedApp,
    summary: Option<serde_json::Value>,
) -> serde_json::Value {
    let displays = get_displays_snapshot(app, &shared.state);
    let dock_visible = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let g = shared.state.lock().unwrap();
    serde_json::json!({
        "format": "lume-dock-diagnostics",
        "runtimeEngine": "tauri-v2-rust",
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "displays": displays,
        "layout": g.layout,
        "runtime": {
            "dockVisible": dock_visible,
            "dockScaleFactor": g.dock_scale_factor,
            "dockBoundsPhys": g.dock_bounds_phys,
            "hitRectsCount": g.hit_rects_phys.len(),
            "autoHide": g.auto_hide,
            "dodgeWindow": g.dodge_window,
            "dodgeOccluded": g.dodge_occluded,
            "fullscreenHide": g.fullscreen_hide,
            "expanded": g.expanded,
            "settingsOpen": g.settings_open,
            "powerPaused": g.power_paused,
            "slotShortcutMode": g.slot_shortcut_mode,
            "activeHelpers": 0
        },
        "rendererSummary": summary,
        "recentErrors": g.recent_errors
    })
}

#[tauri::command]
async fn cmd_get_diagnostics(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    summary: Option<serde_json::Value>,
) -> Result<serde_json::Value, String> {
    let shared_arc = shared.inner().clone();
    let app_clone = app.clone();
    Ok(
        tauri::async_runtime::spawn_blocking(move || {
            build_diagnostics_report(&app_clone, &shared_arc, summary)
        })
        .await
        .unwrap_or_else(|_| serde_json::json!({})),
    )
}

#[tauri::command]
async fn cmd_export_diagnostics(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    summary: Option<serde_json::Value>,
) -> Result<DiagnosticsExportResult, String> {
    let report = build_diagnostics_report(&app, &shared, summary);
    let serialized = serde_json::to_string_pretty(&report).unwrap_or_else(|_| "{}".into());
    let dest = app
        .dialog()
        .file()
        .set_title("导出 Lume Dock 诊断报告")
        .set_file_name("lume-dock-diagnostics.json")
        .add_filter("Lume Dock 诊断报告", &["json"])
        .blocking_save_file();
    let Some(fp) = dest else {
        return Ok(DiagnosticsExportResult {
            ok: false,
            bytes: None,
            canceled: Some(true),
            message: None,
        });
    };
    let bytes = serialized.len();
    match fs::write(fp.to_string(), serialized) {
        Ok(_) => Ok(DiagnosticsExportResult {
            ok: true,
            bytes: Some(bytes),
            canceled: None,
            message: None,
        }),
        Err(e) => Ok(DiagnosticsExportResult {
            ok: false,
            bytes: None,
            canceled: None,
            message: Some(e.to_string()),
        }),
    }
}

#[tauri::command]
async fn cmd_report_runtime_error(shared: State<'_, Arc<SharedApp>>, source: String, message: String) -> Result<(), String> {
    if let Ok(mut g) = shared.state.lock() {
        g.record_error(&source, &redact_text(&message));
    }
    Ok(())
}

#[tauri::command]
async fn cmd_get_battery() -> Option<BatteryState> {
    tauri::async_runtime::spawn_blocking(get_battery)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn cmd_get_system_monitor() -> SystemMonitorSnapshot {
    tauri::async_runtime::spawn_blocking(query_system_monitor)
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn cmd_adjust_volume(delta: i32, mute: Option<bool>) -> BasicResult {
    let m = mute.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || adjust_system_volume(delta, m))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("音量控制异常".into()),
            count: None,
            canceled: None,
        })
}

#[tauri::command]
async fn cmd_set_height(
    app: AppHandle,
    window: WebviewWindow,
    shared: State<'_, Arc<SharedApp>>,
    height: f64,
) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        let h = height.round() as i32;
        let label = window.label().to_string();
        if label != "main" {
            let win_vis_before = win_monitor::is_window_visible_fast(&window);
            let (should_reveal, should_focus) = {
                let mut g = shared_arc.state.lock().unwrap();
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
                }
                (rev, should_focus)
            };
            let _ = set_click_through(&window, false);
            if h >= 300 {
                hide_preview_window(&app, &shared_arc.state);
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
            let mut g = shared_arc.state.lock().unwrap();
            g.expanded = h >= 300;
            g.popover_open = false;
            if g.expanded {
                g.panel_height = h.clamp(300, 920);
            } else {
                g.layout.launcher_open = Some(false);
                g.layout.launcher_fullscreen = Some(false);
            }
            g.auto_hide_policy.reset();
        }
        if h >= 300 {
            hide_preview_window(&app, &shared_arc.state);
        }
        if let Some(win) = app.get_webview_window("main") {
            let _ = set_click_through(&win, false);
            apply_dock_bounds(&win, &shared_arc.state, &app);
            let win_vis_now = win_monitor::is_window_visible_fast(&win);
            let (should_reveal, should_focus) = {
                let g = shared_arc.state.lock().unwrap();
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
async fn cmd_set_popover_open(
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
                let mut g = shared_arc.state.lock().unwrap();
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
                    let _ = set_click_through(&window, false);
                }
                apply_dock_bounds(&window, &shared_arc.state, &app);
            }
            return;
        }
        let changed = {
            let mut g = shared_arc.state.lock().unwrap();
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
async fn cmd_set_hit_rects(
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
struct WindowPreviewRequest {
    payload: serde_json::Value,
    anchor_left: f64,
    anchor_top: f64,
    anchor_width: f64,
    anchor_height: f64,
    preview_width: i32,
    preview_height: i32,
}

#[tauri::command]
async fn cmd_show_window_preview(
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
        let g = shared_arc.state.lock().unwrap();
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
    let ph_dip = request.preview_height.clamp(120, 560);
    let pw_phys = ((pw_dip as f64) * sf).round() as i32;
    let ph_phys = ((ph_dip as f64) * sf).round() as i32;
    let gap_phys = (8.0 * sf).round() as i32;
    let phys_rect = state::compute_preview_window_rect(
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

    if let Ok(mut g) = shared_arc.state.lock() {
        g.preview_open = true;
        g.last_preview_payload = Some(request.payload.clone());
    }

    if let Some(w) = app.get_webview_window("preview") {
        apply_preview_window_rect(&w, dip_rect, phys_rect);
        let _ = w.emit("preview:update", request.payload);
        set_dock_visible(&w, true);
        return Ok(());
    }

    // Build WebView2 off the Win32 main UI thread so COM initialization never deadlocks.
    if PREVIEW_CREATING
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Ok(());
    }
    let app_build = app.clone();
    let shared_build = shared_arc.clone();
    let payload_build = request.payload;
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
            let still_open = shared_build
                .state
                .lock()
                .map(|g| g.preview_open)
                .unwrap_or(false);
            if !still_open {
                set_dock_visible(&w, false);
                return;
            }
            apply_preview_window_rect(&w, dip_rect, phys_rect);
            let latest_payload = shared_build
                .state
                .lock()
                .ok()
                .and_then(|g| g.last_preview_payload.clone())
                .unwrap_or(payload_build);
            let _ = w.emit("preview:update", latest_payload);
            set_dock_visible(&w, true);
        }
    })
    .await;
    Ok(())
}

#[tauri::command]
async fn cmd_hide_window_preview(app: AppHandle, shared: State<'_, Arc<SharedApp>>) -> Result<(), String> {
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        hide_preview_window(&app, &state_c);
    })
    .await;
    Ok(())
}

#[tauri::command]
async fn cmd_preview_hover(app: AppHandle, hovered: bool) {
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
async fn cmd_get_window_preview_state(shared: State<'_, Arc<SharedApp>>) -> Result<Option<serde_json::Value>, String> {
    Ok(shared
        .state
        .lock()
        .ok()
        .and_then(|g| g.last_preview_payload.clone()))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DockLayoutResponse {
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
async fn cmd_set_layout(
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
            let mut g = shared_arc.state.lock().unwrap();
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
            let g = shared_arc.state.lock().unwrap();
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
async fn cmd_set_fullscreen_hide(shared: State<'_, Arc<SharedApp>>, app: AppHandle, enabled: bool) -> Result<(), String> {
    let mut reveal = false;
    {
        let mut g = shared.state.lock().unwrap();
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
async fn cmd_set_dodge_window(shared: State<'_, Arc<SharedApp>>, app: AppHandle, enabled: bool) -> Result<(), String> {
    let mut reveal = false;
    {
        let mut g = shared.state.lock().unwrap();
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
async fn cmd_set_dodge_exclude_apps(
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
        let mut g = shared.state.lock().unwrap();
        g.dodge_exclude_apps = clean;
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
async fn cmd_set_auto_hide(shared: State<'_, Arc<SharedApp>>, app: AppHandle, enabled: bool) -> Result<(), String> {
    let reveal = {
        let mut g = shared.state.lock().unwrap();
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
async fn cmd_get_displays(app: AppHandle, shared: State<'_, Arc<SharedApp>>) -> Result<DisplaySnapshot, String> {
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
async fn cmd_set_display_mode(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    mode: String,
) -> Result<DisplaySnapshot, String> {
    {
        let mut g = shared.state.lock().unwrap();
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
async fn cmd_get_running_targets(targets: Vec<String>) -> RunningTargetsResult {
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
async fn cmd_list_windows(app: AppHandle) -> WindowListResult {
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
async fn cmd_capture_window_thumbnail(hwnd: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || capture_window_thumbnail(&hwnd, 240, 150))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn cmd_window_action(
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

#[tauri::command]
async fn cmd_set_login_item(enabled: bool) -> bool {
    tauri::async_runtime::spawn_blocking(move || set_login_item(enabled))
        .await
        .unwrap_or(false)
}

#[tauri::command]
async fn cmd_get_privilege_status() -> PrivilegeAutostartStatus {
    tauri::async_runtime::spawn_blocking(get_privilege_autostart_status)
        .await
        .unwrap_or(PrivilegeAutostartStatus {
            supported: false,
            is_elevated: false,
            autostart_enabled: false,
            autostart_elevated: false,
        })
}

#[tauri::command]
async fn cmd_configure_login_item(
    enabled: bool,
    elevated: bool,
    interactive: Option<bool>,
) -> AutostartUpdateResult {
    let allow_prompt = interactive.unwrap_or(true);
    tauri::async_runtime::spawn_blocking(move || {
        configure_login_item(enabled, elevated, allow_prompt)
    })
    .await
    .unwrap_or(AutostartUpdateResult {
        ok: false,
        enabled: false,
        elevated: false,
        canceled: None,
        message: Some("更新开机自启任务异常".into()),
    })
}

#[tauri::command]
async fn cmd_relaunch_elevated(
    app: AppHandle,
    open_settings: Option<bool>,
) -> BasicResult {
    let already_elevated = win_windows::is_current_process_elevated();
    let reopen = open_settings.unwrap_or(true);
    let res = tauri::async_runtime::spawn_blocking(move || spawn_elevated_relaunch(reopen))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("请求管理员权限重启失败".into()),
            count: None,
            canceled: None,
        });
    if res.ok && !already_elevated {
        let app_clone = app.clone();
        let shared_clone = app.state::<Arc<SharedApp>>().inner().clone();
        std::thread::spawn(move || {
            // Brief grace delay so the invoke response reaches the renderer cleanly before exit.
            std::thread::sleep(std::time::Duration::from_millis(160));
            graceful_quit_app(&app_clone, &shared_clone);
        });
    }
    res
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct ShortcutResult {
    ok: bool,
    accelerator: String,
    registered: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    disabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

fn register_launcher_shortcut(app: &AppHandle, shared: &Arc<SharedApp>, raw: &str) -> ShortcutResult {
    let current = shared.state.lock().unwrap().launcher_shortcut.clone();
    let Some(norm) = normalize_accelerator(raw) else {
        return ShortcutResult {
            ok: false,
            accelerator: current,
            registered: false,
            disabled: None,
            message: Some("快捷键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
        };
    };
    let old_combo = shared
        .registered_launcher_shortcut
        .lock()
        .ok()
        .and_then(|mut g| g.take());
    if let Some(old_combo) = old_combo {
        let _ = app.global_shortcut().unregister(old_combo.as_str());
    }
    if norm.is_empty() {
        shared.state.lock().unwrap().launcher_shortcut = String::new();
        return ShortcutResult {
            ok: true,
            accelerator: String::new(),
            registered: false,
            disabled: Some(true),
            message: None,
        };
    }
    let tauri_combo = norm.replace("CommandOrControl", "CmdOrCtrl");
    let shared_clone = shared.clone();
    match app
        .global_shortcut()
        .on_shortcut(tauri_combo.as_str(), move |app_handle, _sc, event| {
            if event.state == ShortcutState::Pressed {
                show_dock_window(app_handle, &shared_clone, true);
                let _ = app_handle.emit("shortcut:open-launcher", ());
            }
        }) {
        Ok(_) => {
            if let Ok(mut prev) = shared.registered_launcher_shortcut.lock() {
                *prev = Some(tauri_combo);
            }
            shared.state.lock().unwrap().launcher_shortcut = norm.clone();
            ShortcutResult {
                ok: true,
                accelerator: norm,
                registered: true,
                disabled: None,
                message: None,
            }
        }
        Err(_) => ShortcutResult {
            ok: false,
            accelerator: norm.clone(),
            registered: false,
            disabled: None,
            message: Some(format!(
                "快捷键 {} 已被其他软件占用",
                norm.replace("CommandOrControl", "Ctrl")
            )),
        },
    }
}

fn clear_boss_shortcut(app: &AppHandle, shared: &SharedApp) {
    let old_combo = shared
        .registered_boss_shortcut
        .lock()
        .ok()
        .and_then(|mut g| g.take());
    if let Some(old_combo) = old_combo {
        let _ = app.global_shortcut().unregister(old_combo.as_str());
    }
}

fn register_boss_shortcut(app: &AppHandle, shared: &Arc<SharedApp>, raw: &str) -> ShortcutResult {
    let current = shared.state.lock().unwrap().boss_key.clone();
    let Some(norm) = normalize_accelerator(raw) else {
        return ShortcutResult {
            ok: false,
            accelerator: current,
            registered: false,
            disabled: None,
            message: Some("老板键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
        };
    };
    if !norm.is_empty() {
        let launcher = shared.state.lock().unwrap().launcher_shortcut.clone();
        if !launcher.is_empty() && launcher.eq_ignore_ascii_case(&norm) {
            return ShortcutResult {
                ok: false,
                accelerator: current,
                registered: false,
                disabled: None,
                message: Some("老板键不能与启动台快捷键相同".into()),
            };
        }
    }
    clear_boss_shortcut(app, shared);
    if norm.is_empty() {
        let was_hidden = {
            let mut g = shared.state.lock().unwrap();
            g.boss_key = String::new();
            g.boss_hidden
        };
        if was_hidden {
            set_boss_hidden(app, &shared.state, false);
        }
        return ShortcutResult {
            ok: true,
            accelerator: String::new(),
            registered: false,
            disabled: Some(true),
            message: None,
        };
    }
    let tauri_combo = norm.replace("CommandOrControl", "CmdOrCtrl");
    let shared_clone = shared.clone();
    match app
        .global_shortcut()
        .on_shortcut(tauri_combo.as_str(), move |app_handle, _sc, event| {
            if event.state == ShortcutState::Pressed {
                let next_hidden = {
                    let g = shared_clone.state.lock().unwrap();
                    !g.boss_hidden
                };
                set_boss_hidden(app_handle, &shared_clone.state, next_hidden);
            }
        }) {
        Ok(_) => {
            if let Ok(mut prev) = shared.registered_boss_shortcut.lock() {
                *prev = Some(tauri_combo);
            }
            shared.state.lock().unwrap().boss_key = norm.clone();
            ShortcutResult {
                ok: true,
                accelerator: norm,
                registered: true,
                disabled: None,
                message: None,
            }
        }
        Err(_) => ShortcutResult {
            ok: false,
            accelerator: norm.clone(),
            registered: false,
            disabled: None,
            message: Some(format!(
                "快捷键 {} 已被其他软件占用",
                norm.replace("CommandOrControl", "Ctrl")
            )),
        },
    }
}

#[tauri::command]
async fn cmd_set_boss_key(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || register_boss_shortcut(&app, &shared_arc, &accelerator))
        .await
        .unwrap_or(ShortcutResult {
            ok: false,
            accelerator: String::new(),
            registered: false,
            disabled: None,
            message: Some("设置老板键失败".into()),
        }))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SlotShortcutResult {
    ok: bool,
    mode: String,
    registered_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

fn clear_slot_shortcuts(app: &AppHandle, shared: &SharedApp) {
    let old_combos: Vec<String> = shared
        .registered_slot_shortcuts
        .lock()
        .map(|mut list| list.drain(..).collect())
        .unwrap_or_default();
    for combo in old_combos {
        let _ = app.global_shortcut().unregister(combo.as_str());
    }
    if let Ok(mut hook) = shared.win_slot_hook.lock() {
        hook.stop();
    }
}

fn apply_slot_shortcut_mode(app: &AppHandle, shared: &Arc<SharedApp>, raw: &str) -> SlotShortcutResult {
    let mode = win_hotkeys::normalize_slot_shortcut_mode(raw).to_string();
    clear_slot_shortcuts(app, shared);

    if mode == "off" {
        shared.state.lock().unwrap().slot_shortcut_mode = mode.clone();
        return SlotShortcutResult {
            ok: true,
            mode,
            registered_count: 0,
            message: None,
        };
    }

    if mode == "win" {
        let started = shared
            .win_slot_hook
            .lock()
            .map(|mut h| h.start(app.clone()))
            .unwrap_or(false);
        if started {
            shared.state.lock().unwrap().slot_shortcut_mode = mode.clone();
            return SlotShortcutResult {
                ok: true,
                mode,
                registered_count: 9,
                message: None,
            };
        }
        shared.state.lock().unwrap().slot_shortcut_mode = "off".to_string();
        return SlotShortcutResult {
            ok: false,
            mode: "off".to_string(),
            registered_count: 0,
            message: Some(if cfg!(windows) {
                "未能启用 Win + 1~9 接管钩子，建议改用 Alt + 1~9 或 Ctrl + Alt + 1~9".into()
            } else {
                "Win + 1~9 接管仅在 Windows 上可用".into()
            }),
        };
    }

    let mut registered = Vec::new();
    for digit in 1..=9u8 {
        if let Some(combo) = win_hotkeys::slot_accelerator(&mode, digit) {
            let slot_idx = (digit - 1) as usize;
            let res = app.global_shortcut().on_shortcut(
                combo.as_str(),
                move |app_handle, _sc, event| {
                    if event.state == ShortcutState::Pressed {
                        let _ = app_handle.emit("shortcut:activate-slot", slot_idx);
                    }
                },
            );
            if res.is_ok() {
                registered.push(combo);
            }
        }
    }
    let count = registered.len();
    if let Ok(mut list) = shared.registered_slot_shortcuts.lock() {
        *list = registered;
    }
    if count == 0 {
        shared.state.lock().unwrap().slot_shortcut_mode = "off".to_string();
        return SlotShortcutResult {
            ok: false,
            mode: "off".to_string(),
            registered_count: 0,
            message: Some("该数字快捷键组合已被其他软件占用，请换一组快捷键".into()),
        };
    }
    shared.state.lock().unwrap().slot_shortcut_mode = mode.clone();
    SlotShortcutResult {
        ok: true,
        mode,
        registered_count: count,
        message: if count < 9 {
            Some(format!("已注册 {count}/9 个数字快捷键（部分按键被其他软件占用）"))
        } else {
            None
        },
    }
}

#[tauri::command]
async fn cmd_set_slot_shortcut_mode(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    mode: String,
) -> Result<SlotShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || apply_slot_shortcut_mode(&app, &shared_arc, &mode))
        .await
        .unwrap_or(SlotShortcutResult {
            ok: false,
            mode: "off".into(),
            registered_count: 0,
            message: Some("设置槽位快捷键失败".into()),
        }))
}

#[tauri::command]
async fn cmd_set_launcher_shortcut(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || register_launcher_shortcut(&app, &shared_arc, &accelerator))
        .await
        .unwrap_or(ShortcutResult {
            ok: false,
            accelerator: String::new(),
            registered: false,
            disabled: None,
            message: Some("设置启动台快捷键失败".into()),
        }))
}

#[tauri::command]
async fn cmd_check_for_updates(
    mirror_mode: Option<String>,
    custom_mirror: Option<String>,
) -> UpdateCheckResult {
    tauri::async_runtime::spawn_blocking(move || {
        check_latest_release(
            env!("CARGO_PKG_VERSION"),
            mirror_mode.as_deref(),
            custom_mirror.as_deref(),
        )
    })
    .await
    .unwrap_or_else(|_| UpdateCheckResult {
        ok: false,
        up_to_date: false,
        has_update: false,
        update_available: false,
        current_version: env!("CARGO_PKG_VERSION").into(),
        latest_version: None,
        release_url: None,
        release_notes: None,
        install_kind: win_updater::detect_install_kind().into(),
        can_auto_update: false,
        asset_name: None,
        asset_url: None,
        asset_size: None,
        checksums_url: None,
        source_label: None,
        used_mirror: None,
        message: Some("更新检查任务异常中断".into()),
    })
}

#[tauri::command]
async fn cmd_install_update(
    app: AppHandle,
    info: InstallUpdateRequest,
) -> InstallUpdateResult {
    let app_clone = app.clone();
    let shared_clone = app.state::<Arc<SharedApp>>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        let app_for_cleanup = app_clone.clone();
        download_and_install_update(&app_clone, env!("CARGO_PKG_VERSION"), &info, move || {
            clear_slot_shortcuts(&app_for_cleanup, &shared_clone);
            stop_taskbar_enforcement(&shared_clone);
            win_taskbar::restore_if_taken_over(&app_data_dir(&app_for_cleanup));
            win_icons::clear_negative_cache();
        })
    })
    .await
    .unwrap_or_else(|_| InstallUpdateResult {
        ok: false,
        restarting: false,
        canceled: None,
        message: Some("更新任务执行异常".into()),
    })
}

#[tauri::command]
async fn cmd_cancel_update() {
    cancel_update();
}

#[tauri::command]
async fn cmd_set_media_enabled(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<MediaState, String> {
    shared.state.lock().unwrap().media_enabled = enabled;
    let state = if enabled {
        tauri::async_runtime::spawn_blocking(query_media_state)
            .await
            .unwrap_or_default()
    } else {
        MediaState::default()
    };
    let _ = app.emit("dock:media-state", state.clone());
    Ok(state)
}

#[tauri::command]
async fn cmd_control_media(app: AppHandle, action: String) -> BasicResult {
    let act = action.clone();
    let res = tauri::async_runtime::spawn_blocking(move || control_media(&act))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("媒体控制异常".into()),
            count: None,
            canceled: None,
        });
    if res.ok {
        let app_clone = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            std::thread::sleep(std::time::Duration::from_millis(280));
            let next = query_media_state();
            let _ = app_clone.emit("dock:media-state", next);
        });
    }
    res
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct IntegrationStatus {
    supported: bool,
    enabled: bool,
}

#[tauri::command]
async fn cmd_integration_status() -> IntegrationStatus {
    let enabled = tauri::async_runtime::spawn_blocking(desktop_integration_enabled)
        .await
        .unwrap_or(false);
    IntegrationStatus {
        supported: cfg!(windows),
        enabled,
    }
}

#[tauri::command]
async fn cmd_set_desktop_integration(enabled: bool) -> BasicResult {
    tauri::async_runtime::spawn_blocking(move || set_desktop_integration(enabled))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("更新桌面右键集成失败".into()),
            count: None,
            canceled: None,
        })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct PendingImportsResult {
    items: Vec<PendingDesktopImport>,
    error: String,
}

#[tauri::command]
async fn cmd_pending_desktop_imports(shared: State<'_, Arc<SharedApp>>) -> Result<PendingImportsResult, String> {
    let items = shared
        .pending_imports
        .lock()
        .map(|q| q.iter().cloned().collect())
        .unwrap_or_default();
    let error = shared
        .import_error
        .lock()
        .map(|mut e| std::mem::take(&mut *e))
        .unwrap_or_default();
    Ok(PendingImportsResult { items, error })
}

#[tauri::command]
async fn cmd_acknowledge_desktop_import(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    id: String,
    trash_source: Option<bool>,
) -> Result<BasicResult, String> {
    let removed = shared.pending_imports.lock().ok().and_then(|mut q| {
        let idx = q.iter().position(|it| it.id == id)?;
        q.remove(idx)
    });
    let Some(entry) = removed else {
        return Ok(BasicResult { ok: true, message: None, count: None, canceled: None });
    };
    if trash_source != Some(true) {
        return Ok(BasicResult { ok: true, message: None, count: None, canceled: None });
    }
    let dir = app_data_dir(&app).to_string_lossy().to_string();
    let src = entry.source;
    let trash = tauri::async_runtime::spawn_blocking(move || trash_files(&[src], &dir))
        .await
        .ok();
    Ok(BasicResult {
        ok: true,
        message: if trash.as_ref().map(|t| t.ok).unwrap_or(false) {
            None
        } else {
            Some("已加入程序坞，但原桌面快捷方式未能移入回收站".into())
        },
        count: None,
        canceled: None,
    })
}

#[tauri::command]
async fn cmd_taskbar_status(app: AppHandle) -> win_taskbar::TaskbarStatus {
    let dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || win_taskbar::get_status(&dir))
        .await
        .unwrap_or(win_taskbar::TaskbarStatus {
            supported: cfg!(windows),
            managed: false,
            system_auto_hide: false,
            mode: "off".into(),
            ok: false,
            message: Some("读取任务栏状态超时".into()),
        })
}

#[tauri::command]
async fn cmd_set_taskbar_auto_hide(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<win_taskbar::TaskbarStatus, String> {
    cmd_set_taskbar_mode(
        app,
        shared,
        if enabled { "auto-hide".into() } else { "off".into() },
    )
    .await
}

#[tauri::command]
async fn cmd_set_taskbar_mode(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    mode: String,
) -> Result<win_taskbar::TaskbarStatus, String> {
    let norm = win_taskbar::normalize_taskbar_mode(&mode);
    let data_dir = app_data_dir(&app);
    let res = tauri::async_runtime::spawn_blocking(move || {
        win_taskbar::set_taskbar_mode(&data_dir, norm)
    })
    .await
    .map_err(|e| e.to_string())?;
    if res.ok && res.supported {
        if let Ok(mut g) = shared.state.lock() {
            g.taskbar_mode = norm.to_string();
            g.hide_taskbar = norm != "off";
        }
        sync_tray_checks(&app, &shared);
        let app_clone = app.clone();
        let state_clone = shared.state.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || {
            apply_all_dock_bounds(&app_clone, &state_clone);
        })
        .await;
        let app_clone2 = app.clone();
        let state_clone2 = shared.state.clone();
        std::thread::spawn(move || {
            // Secondary alignment pass in case Explorer finishes animating rcWork slightly later.
            std::thread::sleep(std::time::Duration::from_millis(240));
            apply_all_dock_bounds(&app_clone2, &state_clone2);
        });
    }
    Ok(res)
}

#[tauri::command]
async fn cmd_set_taskbar_appearance(
    app: AppHandle,
    mode: String,
    dark: bool,
) -> Result<win_taskbar::TaskbarAppearanceResult, String> {
    let norm = win_taskbar::normalize_taskbar_appearance(&mode);
    let state = app.state::<Arc<SharedApp>>().state.clone();
    if let Ok(mut g) = state.lock() {
        g.taskbar_appearance = norm.to_string();
        g.taskbar_appearance_dark = dark;
    }
    let res = tauri::async_runtime::spawn_blocking(move || {
        win_taskbar::set_taskbar_appearance(norm, dark)
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(res)
}

#[tauri::command]
async fn cmd_detect_legacy_config(app: AppHandle) -> win_migration::LegacyDetectResult {
    let dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || win_migration::detect_legacy(&dir))
        .await
        .unwrap_or(win_migration::LegacyDetectResult {
            found: false,
            source_dir: None,
            item_count: 0,
            profile_count: 0,
            custom_icon_count: 0,
            shortcut_files: 0,
        })
}

#[tauri::command]
async fn cmd_migrate_legacy_config(app: AppHandle) -> win_migration::LegacyMigrateResult {
    let dir = app_data_dir(&app);
    tauri::async_runtime::spawn_blocking(move || win_migration::migrate_legacy(&dir))
        .await
        .unwrap_or(win_migration::LegacyMigrateResult {
            ok: false,
            message: Some("迁移旧版配置异常".into()),
            source_dir: None,
            copied_shortcuts: 0,
            data: None,
        })
}

fn stop_taskbar_enforcement(shared: &SharedApp) {
    // The background monitor enforces full-hide every 350ms; stop it before restoring the
    // taskbar/work area or it may race the restore and leave the taskbar hidden on exit.
    if let Ok(mut g) = shared.state.lock() {
        g.taskbar_mode = "off".into();
        g.hide_taskbar = false;
    }
}

fn graceful_quit_app(app: &AppHandle, shared: &Arc<SharedApp>) {
    clear_boss_shortcut(app, shared);
    clear_slot_shortcuts(app, shared);
    if let Ok(mut dw) = shared.download_watcher.lock() {
        dw.stop();
    }
    if let Ok(mut alt_tab) = shared.glass_alt_tab_hook.lock() {
        alt_tab.stop();
    }
    win_clipboard::set_screenshot_flyin_enabled(false);
    win_clipboard::clear_history();
    win_desktop::stop_keep_awake_on_exit();
    stop_taskbar_enforcement(shared);
    win_taskbar::restore_if_taken_over(&app_data_dir(app));
    win_icons::clear_negative_cache();
    for (_label, win) in app.webview_windows() {
        let _ = win.destroy();
    }
    app.exit(0);
    // Safety watchdog: after system state is 100% restored above, guarantee process exit
    // even if a hidden WebView2 instance stalls the Tauri event loop on Windows.
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_millis(1200));
        std::process::exit(0);
    });
}

#[tauri::command]
async fn cmd_quit(app: AppHandle, shared: State<'_, Arc<SharedApp>>) -> Result<(), String> {
    let shared_arc = shared.inner().clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        graceful_quit_app(&app, &shared_arc);
    })
    .await;
    Ok(())
}

pub fn run() {
    let startup_args: Vec<String> = std::env::args().collect();
    win_shell::wait_for_relaunch_parent_exit(&startup_args);
    win_shell::wait_for_explorer_shell_ready();
    let win_events_signal = Arc::new(win_events::WindowEventSignal::new());
    let shared = Arc::new(SharedApp {
        state: Arc::new(Mutex::new(RuntimeState::new())),
        events: win_events_signal.clone(),
        pending_ctx_tx: Mutex::new(None),
        pending_imports: Mutex::new(VecDeque::new()),
        import_error: Mutex::new(String::new()),
        tray_controls: Mutex::new(None),
        settings_creating: AtomicBool::new(false),
        registered_launcher_shortcut: Mutex::new(None),
        registered_boss_shortcut: Mutex::new(None),
        registered_slot_shortcuts: Mutex::new(Vec::new()),
        registered_clipboard_shortcut: Mutex::new(None),
        registered_win_snap_shortcuts: Mutex::new(Vec::new()),
        win_slot_hook: Mutex::new(win_hotkeys::WinSlotHookManager::new()),
        download_watcher: Mutex::new(win_downloads::DownloadWatcherManager::new()),
        glass_alt_tab_hook: Mutex::new(win_switcher::GlassAltTabHookManager::new()),
    });

    let shared_single = shared.clone();
    let shared_setup = shared.clone();
    let shared_menu = shared.clone();

    let app = tauri::Builder::default()
        .manage(shared)
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(move |app, argv, _cwd| {
            if argv.iter().any(|a| a == "--quit") {
                let app_q = app.clone();
                let shared_q = shared_single.clone();
                tauri::async_runtime::spawn_blocking(move || {
                    graceful_quit_app(&app_q, &shared_q);
                });
                return;
            }
            if let Some(pos) = argv.iter().position(|a| a == "--import") {
                if let Some(src) = argv.get(pos + 1) {
                    queue_desktop_import(app, &shared_single, src);
                }
            }
            show_dock_window(app, &shared_single, false);
        }))
        .on_menu_event(move |app, event| {
            let id = event.id().as_ref();
            if let Some(action) = id.strip_prefix("ctx:") {
                if let Ok(mut slot) = shared_menu.pending_ctx_tx.lock() {
                    if let Some(tx) = slot.take() {
                        let _ = tx.send(action.to_string());
                    }
                }
                return;
            }
            match id {
                "tray:show" => show_dock_window(app, &shared_menu, false),
                "tray:settings" => {
                    let app_clone = app.clone();
                    let shared_clone = shared_menu.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        let _ = open_settings_window_inner(&app_clone, &shared_clone);
                    });
                }
                "tray:auto-hide" => {
                    let next = {
                        let mut g = shared_menu.state.lock().unwrap();
                        g.auto_hide = !g.auto_hide;
                        g.auto_hide_policy.reset();
                        g.auto_hide
                    };
                    sync_tray_checks(app, &shared_menu);
                    if !next {
                        if let Some(w) = app.get_webview_window("main") {
                            set_dock_visible(&w, true);
                        }
                    }
                    let _ = app.emit("tray:auto-hide", next);
                }
                "tray:dodge-window" => {
                    let (next, reveal) = {
                        let mut g = shared_menu.state.lock().unwrap();
                        g.dodge_window = !g.dodge_window;
                        if !g.dodge_window {
                            g.dodge_occluded = false;
                            g.auto_hide_policy.reset();
                        }
                        let rev = !g.dodge_window && !g.auto_hide && !g.dock_immersive.should_hide();
                        (g.dodge_window, rev)
                    };
                    sync_tray_checks(app, &shared_menu);
                    if reveal {
                        if let Some(w) = app.get_webview_window("main") {
                            set_dock_visible(&w, true);
                        }
                    }
                    let _ = app.emit("tray:dodge-window", next);
                }
                "tray:hide-taskbar" => {
                    let next_mode = {
                        let g = shared_menu.state.lock().unwrap();
                        if g.taskbar_mode == "off" {
                            "full-hide"
                        } else {
                            "off"
                        }
                    };
                    let app_clone = app.clone();
                    let shared_clone = shared_menu.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        let res = win_taskbar::set_taskbar_mode(&app_data_dir(&app_clone), next_mode);
                        let applied_mode = if res.ok && res.supported {
                            if let Ok(mut g) = shared_clone.state.lock() {
                                g.taskbar_mode = next_mode.to_string();
                                g.hide_taskbar = next_mode != "off";
                            }
                            apply_all_dock_bounds(&app_clone, &shared_clone.state);
                            std::thread::sleep(std::time::Duration::from_millis(240));
                            apply_all_dock_bounds(&app_clone, &shared_clone.state);
                            next_mode.to_string()
                        } else {
                            shared_clone
                                .state
                                .lock()
                                .map(|g| g.taskbar_mode.clone())
                                .unwrap_or_else(|_| "off".into())
                        };
                        sync_tray_checks(&app_clone, &shared_clone);
                        let _ = app_clone.emit("tray:hide-taskbar", applied_mode != "off");
                        let _ = app_clone.emit("tray:taskbar-mode", applied_mode);
                    });
                }
                "tray:pos-bottom" | "tray:pos-top" | "tray:pos-left" | "tray:pos-right" => {
                    let (pos, label) = match id {
                        "tray:pos-top" => (DockPosition::Top, "top"),
                        "tray:pos-left" => (DockPosition::Left, "left"),
                        "tray:pos-right" => (DockPosition::Right, "right"),
                        _ => (DockPosition::Bottom, "bottom"),
                    };
                    {
                        let mut g = shared_menu.state.lock().unwrap();
                        let axis_changed = matches!(pos, DockPosition::Left | DockPosition::Right)
                            != matches!(g.layout.position, DockPosition::Left | DockPosition::Right);
                        g.layout.position = pos;
                        if axis_changed {
                            g.layout.dock_content_span = None;
                            g.layout.dock_content_thickness = None;
                            g.layout.dock_module_span = None;
                        }
                        g.auto_hide_policy.reset();
                    }
                    sync_tray_checks(app, &shared_menu);
                    let app_c = app.clone();
                    let state_c = shared_menu.state.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        apply_all_dock_bounds(&app_c, &state_c);
                    });
                    let _ = app.emit("tray:dock-position", label);
                }
                "tray:display-primary" | "tray:display-cursor" | "tray:display-all" => {
                    let mode = match id {
                        "tray:display-cursor" => "cursor",
                        "tray:display-all" => "all",
                        _ => "primary",
                    };
                    {
                        let mut g = shared_menu.state.lock().unwrap();
                        g.display_mode = mode.to_string();
                        g.auto_hide_policy.reset();
                    }
                    sync_tray_checks(app, &shared_menu);
                    let app_c = app.clone();
                    let state_c = shared_menu.state.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        if let Some(w) = app_c.get_webview_window("main") {
                            apply_dock_bounds(&w, &state_c, &app_c);
                        }
                        sync_mirror_dock_windows(&app_c, &state_c);
                    });
                    let _ = app.emit("tray:display-mode", mode);
                }
                "tray:power-lock"
                | "tray:power-sleep"
                | "tray:power-restart"
                | "tray:power-shutdown"
                | "tray:power-sign-out" => {
                    let act = id.trim_start_matches("tray:power-").to_string();
                    let app_clone = app.clone();
                    let shared_clone = shared_menu.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        let prompt: Option<(&str, &str, &str)> = match act.as_str() {
                            "shutdown" => Some((
                                "确认关机",
                                "确认立即关闭电脑吗？未保存的工作可能会丢失。",
                                "立即关机",
                            )),
                            "restart" => Some((
                                "确认重启",
                                "确认立即重启电脑吗？未保存的工作可能会丢失。",
                                "立即重启",
                            )),
                            "sign-out" => Some((
                                "确认注销",
                                "确认注销当前 Windows 账户吗？",
                                "立即注销",
                            )),
                            "sleep" => Some((
                                "确认睡眠",
                                "确认让电脑立即进入睡眠状态吗？",
                                "进入睡眠",
                            )),
                            _ => None,
                        };
                        if let Some((title, body, ok_label)) = prompt {
                            let confirmed = app_clone
                                .dialog()
                                .message(body)
                                .title(title)
                                .kind(MessageDialogKind::Warning)
                                .buttons(MessageDialogButtons::OkCancelCustom(
                                    ok_label.into(),
                                    "取消".into(),
                                ))
                                .blocking_show();
                            if !confirmed {
                                return;
                            }
                        }
                        if matches!(act.as_str(), "shutdown" | "restart" | "sign-out") {
                            stop_taskbar_enforcement(&shared_clone);
                            win_taskbar::restore_if_taken_over(&app_data_dir(&app_clone));
                        }
                        let _ = win_desktop::run_system_action(&act);
                    });
                }
                "tray:quit" => {
                    let app_q = app.clone();
                    let shared_q = shared_menu.clone();
                    tauri::async_runtime::spawn_blocking(move || {
                        graceful_quit_app(&app_q, &shared_q);
                    });
                }
                _ => {}
            }
        })
        .setup(move |app| {
            win_monitor::remember_main_thread();
            win_updater::cleanup_old_portable_backup();
            let handle = app.handle().clone();
            if std::env::args().any(|a| a == "--quit") {
                win_taskbar::restore_if_taken_over(&app_data_dir(&handle));
                handle.exit(0);
                return Ok(());
            }

            // Build native Windows system tray menu with quick dock & display controls
            let show_item = MenuItem::with_id(&handle, "tray:show", "打开 Lume Dock", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(&handle)?;
            let auto_item = CheckMenuItem::with_id(&handle, "tray:auto-hide", "自动隐藏", true, false, None::<&str>)?;
            let dodge_item = CheckMenuItem::with_id(&handle, "tray:dodge-window", "智能避让窗口", true, false, None::<&str>)?;
            let hide_tb_item = CheckMenuItem::with_id(&handle, "tray:hide-taskbar", "联动隐藏系统任务栏", true, false, None::<&str>)?;

            let pos_bottom = CheckMenuItem::with_id(&handle, "tray:pos-bottom", "屏幕底部（横排）", true, true, None::<&str>)?;
            let pos_top = CheckMenuItem::with_id(&handle, "tray:pos-top", "屏幕顶部（横排）", true, false, None::<&str>)?;
            let pos_left = CheckMenuItem::with_id(&handle, "tray:pos-left", "屏幕左侧（竖排）", true, false, None::<&str>)?;
            let pos_right = CheckMenuItem::with_id(&handle, "tray:pos-right", "屏幕右侧（竖排）", true, false, None::<&str>)?;
            let pos_submenu = Submenu::with_items(
                &handle,
                "停靠位置",
                true,
                &[&pos_bottom, &pos_top, &pos_left, &pos_right],
            )?;

            let disp_primary = CheckMenuItem::with_id(&handle, "tray:display-primary", "主显示器", true, true, None::<&str>)?;
            let disp_cursor = CheckMenuItem::with_id(&handle, "tray:display-cursor", "跟随鼠标所在屏幕", true, false, None::<&str>)?;
            let disp_all = CheckMenuItem::with_id(&handle, "tray:display-all", "全部显示器（每屏独立）", true, false, None::<&str>)?;
            let disp_submenu = Submenu::with_items(
                &handle,
                "停靠显示器",
                true,
                &[&disp_primary, &disp_cursor, &disp_all],
            )?;

            let power_lock = MenuItem::with_id(&handle, "tray:power-lock", "锁屏", true, None::<&str>)?;
            let power_sleep = MenuItem::with_id(&handle, "tray:power-sleep", "睡眠", true, None::<&str>)?;
            let power_restart = MenuItem::with_id(&handle, "tray:power-restart", "重启…", true, None::<&str>)?;
            let power_shutdown = MenuItem::with_id(&handle, "tray:power-shutdown", "关机…", true, None::<&str>)?;
            let power_sign_out = MenuItem::with_id(&handle, "tray:power-sign-out", "注销…", true, None::<&str>)?;
            let power_submenu = Submenu::with_items(
                &handle,
                "电源操作",
                true,
                &[&power_shutdown, &power_restart, &power_sleep, &power_lock, &power_sign_out],
            )?;

            let settings_item = MenuItem::with_id(&handle, "tray:settings", "打开设置", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(&handle)?;
            let quit_item = MenuItem::with_id(&handle, "tray:quit", "退出 Lume Dock", true, None::<&str>)?;
            if let Ok(mut slot) = shared_setup.tray_controls.lock() {
                *slot = Some(TrayControls {
                    show: show_item.clone(),
                    auto_hide: auto_item.clone(),
                    dodge_window: dodge_item.clone(),
                    hide_taskbar: hide_tb_item.clone(),
                    pos_submenu: pos_submenu.clone(),
                    pos_bottom: pos_bottom.clone(),
                    pos_top: pos_top.clone(),
                    pos_left: pos_left.clone(),
                    pos_right: pos_right.clone(),
                    disp_submenu: disp_submenu.clone(),
                    disp_primary: disp_primary.clone(),
                    disp_cursor: disp_cursor.clone(),
                    disp_all: disp_all.clone(),
                    power_submenu: power_submenu.clone(),
                    power_lock: power_lock.clone(),
                    power_sleep: power_sleep.clone(),
                    power_restart: power_restart.clone(),
                    power_shutdown: power_shutdown.clone(),
                    power_sign_out: power_sign_out.clone(),
                    settings: settings_item.clone(),
                    quit: quit_item.clone(),
                });
            }
            let tray_menu = Menu::with_items(
                &handle,
                &[
                    &show_item,
                    &sep1,
                    &auto_item,
                    &dodge_item,
                    &hide_tb_item,
                    &pos_submenu,
                    &disp_submenu,
                    &power_submenu,
                    &settings_item,
                    &sep2,
                    &quit_item,
                ],
            )?;
            let shared_tray = shared_setup.clone();
            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("Lume Dock")
                .on_tray_icon_event(move |tray, ev| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = ev
                    {
                        show_dock_window(tray.app_handle(), &shared_tray, false);
                    }
                });
            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            if let Some(win) = app.get_webview_window("main") {
                // v0.25.2: losing focus (clicking blank desktop space or another app)
                // dismisses floating launcher/folder-stack/group/preview overlays.
                let win_for_dismiss = win.clone();
                win.on_window_event(move |event| {
                    if let tauri::WindowEvent::Focused(false) = event {
                        let _ = win_for_dismiss.emit("dock:dismiss-floating", ());
                    }
                });
                win_monitor::register_window_hwnd(&win);
                schedule_zoom_reset(&win);
                apply_dock_bounds(&win, &shared_setup.state, &handle);
                set_dock_visible(&win, true);
            }

            let initial_sc = shared_setup.state.lock().unwrap().launcher_shortcut.clone();
            let _ = register_launcher_shortcut(&handle, &shared_setup, &initial_sc);

            let args: Vec<String> = std::env::args().collect();
            if let Some(pos) = args.iter().position(|a| a == "--import") {
                if let Some(src) = args.get(pos + 1) {
                    queue_desktop_import(&handle, &shared_setup, src);
                }
            }
            if win_shell::should_open_settings_on_relaunch(&args) {
                let handle_for_settings = handle.clone();
                let shared_for_settings = shared_setup.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_millis(450));
                    let _ = open_settings_window_inner(&handle_for_settings, &shared_for_settings);
                });
            }

            let win_events_signal = shared_setup.events.clone();
            win_events::spawn_win_event_hook(win_events_signal.clone());
            win_power::spawn_power_monitor(handle.clone(), shared_setup.state.clone());
            spawn_background_monitor(handle, shared_setup.state.clone(), win_events_signal);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            cmd_open_settings,
            cmd_close_settings,
            cmd_notify_shared_state,
            cmd_set_window_backdrop,
            cmd_set_language,
            cmd_open_target,
            cmd_open_target_with,
            cmd_reveal_target,
            cmd_list_folder,
            cmd_show_dock_context_menu,
            cmd_open_recycle_bin,
            cmd_query_recycle_bin,
            cmd_trash_files,
            cmd_empty_recycle_bin,
            cmd_scan_desktop,
            cmd_scan_taskbar_pinned,
            cmd_open_winx_menu,
            cmd_open_task_view,
            cmd_switch_virtual_desktop,
            cmd_list_system_tray_icons,
            cmd_activate_system_tray_icon,
            cmd_quit_tray_app,
            cmd_open_native_tray_overflow,
            cmd_get_system_volume,
            cmd_set_system_volume,
            cmd_get_system_theme,
            cmd_set_system_theme,
            cmd_extract_wallpaper_accent,
            cmd_run_system_action,
            cmd_import_icon_pack,
            cmd_import_icon_pack_zip,
            cmd_pack_shelf_zip,
            cmd_list_processes,
            cmd_kill_process,
            cmd_get_audio_meter,
            cmd_get_power_plan,
            cmd_set_power_plan,
            cmd_apply_workspace_layout,
            cmd_capture_window_snapshot,
            cmd_restore_window_snapshot,
            cmd_set_window_snap_hotkeys,
            cmd_set_desktop_widgets_window,
            cmd_set_widgets_hit_rects,
            cmd_set_glass_notifications_window,
            cmd_set_notifications_hit_rects,
            cmd_request_notification_access,
            cmd_list_system_notifications,
            cmd_dismiss_system_notification,
            cmd_clear_system_notifications,
            cmd_detect_windhawk_status,
            cmd_apply_windhawk_mod_settings,
            cmd_restore_windhawk_mod_settings,
            cmd_export_windhawk_config,
            cmd_emit_test_glass_notification,
            cmd_toggle_notifications_drawer,
            cmd_toggle_start_menu,
            cmd_get_current_username,
            cmd_set_top_bar_all_displays,
            cmd_set_snap_zones,
            cmd_get_shortcut_status,
            cmd_fetch_synced_lyrics,
            cmd_save_share_card_png,
            cmd_list_audio_devices,
            cmd_set_audio_device,
            cmd_open_target_elevated,
            cmd_run_workspace_scene,
            cmd_move_window_to_monitor,
            cmd_fetch_community_themes,
            cmd_run_health_check,
            cmd_set_clipboard_history,
            cmd_list_clipboard_history,
            cmd_copy_clipboard_text,
            cmd_clear_clipboard_history,
            cmd_pin_clipboard_entry,
            cmd_copy_clipboard_image,
            cmd_save_clipboard_image,
            cmd_set_clipboard_shortcut,
            cmd_set_screenshot_flyin,
            cmd_set_download_flyin,
            cmd_set_otp_capture,
            cmd_set_glass_alt_tab,
            cmd_clear_alt_tab_session,
            cmd_ocr_clipboard_image,
            cmd_ocr_image_file,
            cmd_export_lume_pack,
            cmd_import_lume_pack,
            cmd_get_keep_awake,
            cmd_set_keep_awake,
            cmd_sample_cursor_pixel,
            cmd_get_display_brightness,
            cmd_set_display_brightness,
            cmd_schedule_shutdown,
            cmd_list_audio_sessions,
            cmd_set_app_audio_volume,
            cmd_list_removable_drives,
            cmd_eject_removable_drive,
            cmd_fetch_website_favicon,
            cmd_fetch_weather,
            cmd_search_local_files,
            cmd_set_top_bar,
            cmd_set_top_bar_height,
            cmd_open_launcher,
            cmd_list_apps,
            cmd_pick_target,
            cmd_get_icon,
            cmd_pick_custom_icon,
            cmd_get_default_targets,
            cmd_export_config,
            cmd_import_config,
            cmd_get_diagnostics,
            cmd_export_diagnostics,
            cmd_report_runtime_error,
            cmd_get_battery,
            cmd_get_system_monitor,
            cmd_adjust_volume,
            cmd_set_height,
            cmd_set_popover_open,
            cmd_show_window_preview,
            cmd_hide_window_preview,
            cmd_preview_hover,
            cmd_get_window_preview_state,
            cmd_set_hit_rects,
            cmd_set_layout,
            cmd_set_fullscreen_hide,
            cmd_set_dodge_window,
            cmd_set_dodge_exclude_apps,
            cmd_set_auto_hide,
            cmd_get_displays,
            cmd_set_display_mode,
            cmd_get_running_targets,
            cmd_list_windows,
            cmd_capture_window_thumbnail,
            cmd_window_action,
            cmd_set_login_item,
            cmd_get_privilege_status,
            cmd_configure_login_item,
            cmd_relaunch_elevated,
            cmd_set_launcher_shortcut,
            cmd_set_boss_key,
            cmd_set_slot_shortcut_mode,
            cmd_check_for_updates,
            cmd_install_update,
            cmd_cancel_update,
            cmd_set_media_enabled,
            cmd_control_media,
            cmd_integration_status,
            cmd_set_desktop_integration,
            cmd_pending_desktop_imports,
            cmd_acknowledge_desktop_import,
            cmd_taskbar_status,
            cmd_set_taskbar_auto_hide,
            cmd_set_taskbar_mode,
            cmd_set_taskbar_appearance,
            cmd_detect_legacy_config,
            cmd_migrate_legacy_config,
            cmd_quit,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Lume Dock Tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(shared) = app_handle.try_state::<Arc<SharedApp>>() {
                clear_boss_shortcut(app_handle, &shared);
                clear_slot_shortcuts(app_handle, &shared);
                if let Ok(mut dw) = shared.download_watcher.lock() {
                    dw.stop();
                }
                if let Ok(mut alt_tab) = shared.glass_alt_tab_hook.lock() {
                    alt_tab.stop();
                }
                stop_taskbar_enforcement(&shared);
            }
            win_clipboard::set_screenshot_flyin_enabled(false);
            win_clipboard::clear_history();
            win_desktop::stop_keep_awake_on_exit();
            win_taskbar::restore_if_taken_over(&app_data_dir(app_handle));
        }
    });
}
