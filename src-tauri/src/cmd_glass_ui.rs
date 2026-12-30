use crate::state::Rect;
use crate::win_monitor::{
    self, sync_desktop_widgets_window, sync_notifications_window, sync_top_bar_window,
};
use crate::{app_data_dir, win_desktop, win_notifications, win_windhawk, SharedApp};
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub async fn cmd_set_desktop_widgets_window(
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
pub async fn cmd_set_widgets_hit_rects(shared: State<'_, Arc<SharedApp>>, rects: Vec<Rect>) -> Result<(), String> {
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
pub async fn cmd_set_glass_notifications_window(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<bool, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.glass_notifications_enabled = enabled;
    }
    shared
        .providers
        .set_active(crate::providers::ProviderKind::Notifications, enabled);
    let app_c = app.clone();
    let state_c = shared.state.clone();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        sync_notifications_window(&app_c, &state_c);
    })
    .await;
    Ok(enabled)
}

#[tauri::command]
pub async fn cmd_set_notifications_hit_rects(shared: State<'_, Arc<SharedApp>>, rects: Vec<Rect>) -> Result<(), String> {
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
pub async fn cmd_request_notification_access() -> win_notifications::NotificationAccessResult {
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
pub async fn cmd_list_system_notifications() -> win_notifications::NotificationListResult {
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
pub async fn cmd_dismiss_system_notification(id: u32) -> bool {
    tauri::async_runtime::spawn_blocking(move || win_notifications::dismiss_notification(id))
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn cmd_clear_system_notifications() -> bool {
    tauri::async_runtime::spawn_blocking(win_notifications::clear_notifications)
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn cmd_detect_windhawk_status(app: AppHandle) -> win_windhawk::WindhawkStatus {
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
pub async fn cmd_apply_windhawk_mod_settings(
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
pub async fn cmd_restore_windhawk_mod_settings(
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
pub async fn cmd_export_windhawk_config(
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
pub async fn cmd_emit_test_glass_notification(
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
pub async fn cmd_toggle_notifications_drawer(app: AppHandle) -> bool {
    app.emit("dock:toggle-notifications-drawer", true).is_ok()
}

#[tauri::command]
pub async fn cmd_toggle_start_menu(app: AppHandle) -> bool {
    app.emit("dock:toggle-start-menu", true).is_ok()
}

#[tauri::command]
pub async fn cmd_get_current_username() -> String {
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
pub async fn cmd_set_top_bar_all_displays(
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
pub async fn cmd_set_snap_zones(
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
