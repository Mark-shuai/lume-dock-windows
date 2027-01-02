mod cmd_config_io;
mod cmd_dock;
mod cmd_glass_ui;
mod cmd_productivity;
mod cmd_shortcuts;
mod cmd_system_tools;
mod context_menu;
mod folder_stack;
mod providers;
mod state;
mod win_apps;
mod win_audio;
mod win_autostart;
mod win_backdrop;
mod win_clipboard;
mod win_common;
mod win_desktop;
mod win_desktop_icons;
mod win_downloads;
mod win_events;
mod win_files;
mod win_hotkeys;
mod win_icons;
mod win_media;
mod win_lume_pack;
mod win_migration;
mod win_monitor;
mod win_monitor_probe;
mod win_net_tools;
mod win_notifications;
mod win_ocr;
mod win_power;
mod win_recent;
mod win_shell;
mod win_snap;
mod win_switcher;
mod win_sysmon;
mod win_taskbar;
mod win_taskbar_uia;
mod win_thumbnail;
mod win_tray_heuristics;
mod win_tray_proxy;
mod win_updater;
mod win_wallpaper;
mod win_watchdog;
mod win_window_layout;
mod win_window_ops;
mod win_windhawk;
mod win_windows;
mod win_workspace_ops;

use cmd_shortcuts::{clear_boss_shortcut, clear_slot_shortcuts, register_launcher_shortcut};
use context_menu::{build_context_menu, popup_menu, ContextMenuDescriptor, ContextMenuResult};
use folder_stack::{list_folder_stack, FolderStackOptions, FolderStackResult};
use serde::{Deserialize, Serialize};
use state::{redact_text, DockPosition, MutexExt, RuntimeState};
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
use win_apps::{list_apps, scan_desktop, ListAppsResult, ScanDesktopResult};
use win_monitor::{
    apply_all_dock_bounds, apply_dock_bounds, schedule_zoom_reset, set_all_docks_visible,
    set_boss_hidden, set_click_through, set_dock_visible, set_top_bar_height, show_dock_and_focus,
    spawn_background_monitor, sync_mirror_dock_windows, sync_top_bar_window,
};
use win_windows::WindowActionResult;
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

pub(crate) struct SharedApp {
    pub(crate) state: Arc<Mutex<RuntimeState>>,
    pub(crate) providers: Arc<providers::ProviderRegistry>,
    pub(crate) events: Arc<win_events::WindowEventSignal>,
    pending_ctx_tx: Mutex<Option<std::sync::mpsc::Sender<String>>>,
    pending_imports: Mutex<VecDeque<PendingDesktopImport>>,
    import_error: Mutex<String>,
    tray_controls: Mutex<Option<TrayControls>>,
    settings_creating: AtomicBool,
    pub(crate) registered_launcher_shortcut: Mutex<Option<String>>,
    pub(crate) registered_boss_shortcut: Mutex<Option<String>>,
    pub(crate) registered_slot_shortcuts: Mutex<Vec<String>>,
    pub(crate) registered_clipboard_shortcut: Mutex<Option<String>>,
    pub(crate) registered_win_snap_shortcuts: Mutex<Vec<String>>,
    pub(crate) win_slot_hook: Mutex<win_hotkeys::WinSlotHookManager>,
    pub(crate) download_watcher: Mutex<win_downloads::DownloadWatcherManager>,
    pub(crate) glass_alt_tab_hook: Mutex<win_switcher::GlassAltTabHookManager>,
}

/// Syncs tray menu checkmarks asynchronously on the main UI thread with zero locks held so
/// worker-thread `set_checked()` can never ABBA-deadlock against main-thread IPC.
pub(crate) fn sync_tray_checks(app: &AppHandle, shared: &SharedApp) {
    let (auto_hide, dodge_window, hide_taskbar, position, display_mode) = {
        let g = shared.state.lock_ok();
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

pub(crate) fn app_data_dir(app: &AppHandle) -> PathBuf {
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

pub(crate) fn show_dock_window(app: &AppHandle, shared: &SharedApp, focus: bool) {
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
            let mut g = shared.state.lock_ok();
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
            let mut g = shared.state.lock_ok();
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
        let mut g = shared.state.lock_ok();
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
        let mut g = shared.state.lock_ok();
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
        let mut g = shared_arc.state.lock_ok();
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

// Global shortcut commands (`cmd_set_clipboard_shortcut`, `cmd_set_window_snap_hotkeys`,
// `cmd_get_shortcut_status`, `cmd_set_boss_key`, `cmd_set_slot_shortcut_mode`,
// `cmd_set_launcher_shortcut`) live in `cmd_shortcuts.rs`.

#[tauri::command]
async fn cmd_set_top_bar(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if enabled {
        let wd_dir = app_data_dir(&app);
        win_watchdog::ensure_watchdog_spawned(&wd_dir, false);
    }
    {
        let mut g = shared.state.lock_ok();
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

#[tauri::command]
async fn cmd_get_battery(shared: State<'_, Arc<SharedApp>>) -> Result<Option<BatteryState>, String> {
    shared.providers.record_sample(providers::ProviderKind::Battery);
    Ok(tauri::async_runtime::spawn_blocking(get_battery)
        .await
        .ok()
        .flatten())
}

#[tauri::command]
async fn cmd_get_system_monitor(shared: State<'_, Arc<SharedApp>>) -> Result<SystemMonitorSnapshot, String> {
    shared.providers.record_sample(providers::ProviderKind::SysMon);
    Ok(tauri::async_runtime::spawn_blocking(query_system_monitor)
        .await
        .unwrap_or_default())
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

// Core Dock layout, bounds, hit-rect, window preview, display mode, and window action commands
// live in `cmd_dock.rs`.

#[tauri::command]
async fn cmd_set_login_item(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if shared.state.lock_ok().try_mode {
        return Ok(false);
    }
    Ok(tauri::async_runtime::spawn_blocking(move || set_login_item(enabled))
        .await
        .unwrap_or(false))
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
            autostart_path_matches: true,
            has_legacy_run_entry: false,
        })
}

#[tauri::command]
async fn cmd_configure_login_item(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
    elevated: bool,
    interactive: Option<bool>,
) -> Result<AutostartUpdateResult, String> {
    if shared.state.lock_ok().try_mode {
        return Ok(AutostartUpdateResult {
            ok: false,
            enabled: false,
            elevated: false,
            canceled: None,
            message: Some("当前处于安全试玩模式（--try），已禁止写入开机自启项".into()),
        });
    }
    let allow_prompt = interactive.unwrap_or(true);
    Ok(tauri::async_runtime::spawn_blocking(move || {
        configure_login_item(enabled, elevated, allow_prompt)
    })
    .await
    .unwrap_or(AutostartUpdateResult {
        ok: false,
        enabled: false,
        elevated: false,
        canceled: None,
        message: Some("更新开机自启任务异常".into()),
    }))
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

// Launcher / Boss Key / Slot 1..9 shortcut commands live in `cmd_shortcuts.rs`.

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
    shared.state.lock_ok().media_enabled = enabled;
    shared
        .providers
        .set_active(providers::ProviderKind::Media, enabled);
    let state = if enabled {
        shared.providers.record_sample(providers::ProviderKind::Media);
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
async fn cmd_set_desktop_integration(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if shared.state.lock_ok().try_mode {
        return Ok(BasicResult {
            ok: false,
            message: Some("当前处于安全试玩模式（--try），已禁止写入系统右键菜单".into()),
            count: None,
            canceled: None,
        });
    }
    Ok(tauri::async_runtime::spawn_blocking(move || set_desktop_integration(enabled))
        .await
        .unwrap_or(BasicResult {
            ok: false,
            message: Some("更新桌面右键集成失败".into()),
            count: None,
            canceled: None,
        }))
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
            xaml_taskbar: false,
            taskbar_edge: "bottom".into(),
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
        if norm != "off" {
            let wd_dir = app_data_dir(&app);
            win_watchdog::ensure_watchdog_spawned(&wd_dir, false);
        }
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
    if norm != "default" {
        let wd_dir = app_data_dir(&app);
        win_watchdog::ensure_watchdog_spawned(&wd_dir, true);
    }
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

pub(crate) fn stop_taskbar_enforcement(shared: &SharedApp) {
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
    win_clipboard::stop_clipboard_listener();
    win_clipboard::clear_history();
    win_desktop::stop_keep_awake_on_exit();
    win_desktop::stop_desktop_dblclick_hook();
    win_desktop::restore_desktop_icons_on_exit();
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
    let cli_flags = win_watchdog::parse_cli_flags(&startup_args);
    if let Some(wd) = cli_flags.watchdog {
        win_watchdog::run_watchdog_and_exit(&wd);
    }
    win_shell::wait_for_relaunch_parent_exit(&startup_args);
    win_shell::wait_for_explorer_shell_ready();
    let win_events_signal = Arc::new(win_events::WindowEventSignal::new());
    let mut initial_state = RuntimeState::new();
    initial_state.try_mode = cli_flags.try_mode;
    let shared = Arc::new(SharedApp {
        state: Arc::new(Mutex::new(initial_state)),
        providers: Arc::new(providers::ProviderRegistry::new()),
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
                        let mut g = shared_menu.state.lock_ok();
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
                        let mut g = shared_menu.state.lock_ok();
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
                        let g = shared_menu.state.lock_ok();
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
                        let mut g = shared_menu.state.lock_ok();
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
                        let mut g = shared_menu.state.lock_ok();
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
                let _ = win_backdrop::apply_excluded_from_peek(&win);
                schedule_zoom_reset(&win);
                apply_dock_bounds(&win, &shared_setup.state, &handle);
                set_dock_visible(&win, true);
            }

            let initial_sc = shared_setup.state.lock_ok().launcher_shortcut.clone();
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

            win_icons::init_disk_cache_dir(app_data_dir(&handle).join("icon-cache-v1"));
            if shared_setup.state.lock_ok().try_mode {
                let wd_dir = app_data_dir(&handle);
                win_watchdog::ensure_watchdog_spawned(&wd_dir, true);
            }
            let win_events_signal = shared_setup.events.clone();
            let providers_reg = shared_setup.providers.clone();
            win_events::spawn_win_event_hook(win_events_signal.clone());
            win_power::spawn_power_monitor(handle.clone(), shared_setup.state.clone());
            win_clipboard::spawn_clipboard_listener(handle.clone());
            spawn_background_monitor(
                handle,
                shared_setup.state.clone(),
                win_events_signal,
                providers_reg,
            );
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
            cmd_system_tools::cmd_get_system_volume,
            cmd_system_tools::cmd_set_system_volume,
            cmd_system_tools::cmd_get_system_theme,
            cmd_system_tools::cmd_set_system_theme,
            cmd_system_tools::cmd_extract_wallpaper_accent,
            cmd_system_tools::cmd_run_system_action,
            cmd_system_tools::cmd_get_desktop_icons_visible,
            cmd_system_tools::cmd_set_desktop_icons_visible,
            cmd_system_tools::cmd_set_desktop_dblclick_toggle,
            cmd_system_tools::cmd_import_icon_pack,
            cmd_system_tools::cmd_import_icon_pack_zip,
            cmd_system_tools::cmd_pack_shelf_zip,
            cmd_system_tools::cmd_list_processes,
            cmd_system_tools::cmd_kill_process,
            cmd_system_tools::cmd_get_audio_meter,
            cmd_system_tools::cmd_get_power_plan,
            cmd_system_tools::cmd_set_power_plan,
            cmd_system_tools::cmd_apply_workspace_layout,
            cmd_system_tools::cmd_capture_window_snapshot,
            cmd_system_tools::cmd_restore_window_snapshot,
            cmd_shortcuts::cmd_set_window_snap_hotkeys,
            cmd_glass_ui::cmd_set_desktop_widgets_window,
            cmd_glass_ui::cmd_set_widgets_hit_rects,
            cmd_glass_ui::cmd_set_glass_notifications_window,
            cmd_glass_ui::cmd_set_notifications_hit_rects,
            cmd_glass_ui::cmd_request_notification_access,
            cmd_glass_ui::cmd_list_system_notifications,
            cmd_glass_ui::cmd_dismiss_system_notification,
            cmd_glass_ui::cmd_clear_system_notifications,
            cmd_glass_ui::cmd_detect_windhawk_status,
            cmd_glass_ui::cmd_apply_windhawk_mod_settings,
            cmd_glass_ui::cmd_restore_windhawk_mod_settings,
            cmd_glass_ui::cmd_export_windhawk_config,
            cmd_glass_ui::cmd_emit_test_glass_notification,
            cmd_glass_ui::cmd_toggle_notifications_drawer,
            cmd_glass_ui::cmd_toggle_start_menu,
            cmd_glass_ui::cmd_get_current_username,
            cmd_glass_ui::cmd_set_top_bar_all_displays,
            cmd_glass_ui::cmd_set_snap_zones,
            cmd_shortcuts::cmd_get_shortcut_status,
            cmd_productivity::cmd_fetch_synced_lyrics,
            cmd_productivity::cmd_save_share_card_png,
            cmd_system_tools::cmd_list_audio_devices,
            cmd_system_tools::cmd_set_audio_device,
            cmd_system_tools::cmd_open_target_elevated,
            cmd_system_tools::cmd_run_workspace_scene,
            cmd_system_tools::cmd_move_window_to_monitor,
            cmd_productivity::cmd_fetch_community_themes,
            cmd_productivity::cmd_run_health_check,
            cmd_productivity::cmd_set_clipboard_history,
            cmd_productivity::cmd_list_clipboard_history,
            cmd_productivity::cmd_copy_clipboard_text,
            cmd_productivity::cmd_clear_clipboard_history,
            cmd_productivity::cmd_pin_clipboard_entry,
            cmd_productivity::cmd_copy_clipboard_image,
            cmd_productivity::cmd_save_clipboard_image,
            cmd_shortcuts::cmd_set_clipboard_shortcut,
            cmd_productivity::cmd_set_screenshot_flyin,
            cmd_productivity::cmd_set_download_flyin,
            cmd_productivity::cmd_set_otp_capture,
            cmd_productivity::cmd_set_glass_alt_tab,
            cmd_productivity::cmd_clear_alt_tab_session,
            cmd_productivity::cmd_ocr_clipboard_image,
            cmd_productivity::cmd_ocr_image_file,
            cmd_productivity::cmd_get_runtime_flags,
            cmd_productivity::cmd_sync_provider_demand,
            cmd_productivity::cmd_get_provider_status,
            cmd_productivity::cmd_capture_window_thumbnails_batch,
            cmd_productivity::cmd_export_lume_pack,
            cmd_productivity::cmd_import_lume_pack,
            cmd_system_tools::cmd_get_keep_awake,
            cmd_system_tools::cmd_set_keep_awake,
            cmd_system_tools::cmd_sample_cursor_pixel,
            cmd_system_tools::cmd_get_display_brightness,
            cmd_system_tools::cmd_set_display_brightness,
            cmd_system_tools::cmd_schedule_shutdown,
            cmd_system_tools::cmd_list_audio_sessions,
            cmd_system_tools::cmd_set_app_audio_volume,
            cmd_system_tools::cmd_list_removable_drives,
            cmd_system_tools::cmd_eject_removable_drive,
            cmd_system_tools::cmd_fetch_website_favicon,
            cmd_system_tools::cmd_fetch_weather,
            cmd_system_tools::cmd_search_local_files,
            cmd_set_top_bar,
            cmd_set_top_bar_height,
            cmd_open_launcher,
            cmd_list_apps,
            cmd_config_io::cmd_pick_target,
            cmd_config_io::cmd_get_icon,
            cmd_config_io::cmd_pick_custom_icon,
            cmd_config_io::cmd_load_custom_icon_from_path,
            cmd_config_io::cmd_load_image_data_url,
            cmd_config_io::cmd_get_default_targets,
            cmd_config_io::cmd_export_config,
            cmd_config_io::cmd_import_config,
            cmd_config_io::cmd_get_diagnostics,
            cmd_config_io::cmd_export_diagnostics,
            cmd_config_io::cmd_report_runtime_error,
            cmd_get_battery,
            cmd_get_system_monitor,
            cmd_adjust_volume,
            cmd_dock::cmd_set_height,
            cmd_dock::cmd_set_popover_open,
            cmd_dock::cmd_show_window_preview,
            cmd_dock::cmd_hide_window_preview,
            cmd_dock::cmd_preview_hover,
            cmd_dock::cmd_get_window_preview_state,
            cmd_dock::cmd_preview_ready,
            cmd_dock::cmd_preview_close_done,
            cmd_dock::cmd_show_calendar_popover,
            cmd_dock::cmd_hide_calendar_popover,
            cmd_dock::cmd_get_calendar_state,
            cmd_dock::cmd_calendar_ready,
            cmd_dock::cmd_calendar_close_done,
            cmd_dock::cmd_set_hit_rects,
            cmd_dock::cmd_set_layout,
            cmd_dock::cmd_set_fullscreen_hide,
            cmd_dock::cmd_set_dodge_window,
            cmd_dock::cmd_set_dodge_exclude_apps,
            cmd_dock::cmd_set_auto_hide,
            cmd_dock::cmd_get_displays,
            cmd_dock::cmd_set_display_mode,
            cmd_dock::cmd_get_running_targets,
            cmd_dock::cmd_list_windows,
            cmd_dock::cmd_capture_window_thumbnail,
            cmd_dock::cmd_window_action,
            cmd_set_login_item,
            cmd_get_privilege_status,
            cmd_configure_login_item,
            cmd_relaunch_elevated,
            cmd_shortcuts::cmd_set_launcher_shortcut,
            cmd_shortcuts::cmd_set_boss_key,
            cmd_shortcuts::cmd_set_slot_shortcut_mode,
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
            win_clipboard::stop_clipboard_listener();
            win_clipboard::clear_history();
            win_desktop::stop_keep_awake_on_exit();
            win_taskbar::restore_if_taken_over(&app_data_dir(app_handle));
        }
    });
}
