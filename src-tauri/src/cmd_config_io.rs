//! Tauri commands for file/icon pickers, JSON backup import/export, and diagnostics reporting.

use crate::state::{redact_text, MutexExt};
use crate::win_apps::{default_targets, DefaultTargets};
use crate::win_icons::{decode_custom_icon_file, get_icon_cached, load_image_data_url_file};
use crate::win_monitor::get_displays_snapshot;
use crate::SharedApp;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PickTargetResult {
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
pub(crate) async fn cmd_pick_target(app: AppHandle, kind: String) -> PickTargetResult {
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
pub(crate) async fn cmd_get_icon(target: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || get_icon_cached(&target))
        .await
        .ok()
        .flatten()
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct PickCustomIconResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
pub(crate) async fn cmd_pick_custom_icon(app: AppHandle) -> PickCustomIconResult {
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
pub(crate) async fn cmd_load_custom_icon_from_path(path: String) -> PickCustomIconResult {
    let trimmed = path.trim().to_string();
    if trimmed.is_empty() {
        return PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some("未提供图片路径".into()),
        };
    }
    let res = tauri::async_runtime::spawn_blocking(move || decode_custom_icon_file(&trimmed)).await;
    match res {
        Ok(Ok(data_url)) => PickCustomIconResult {
            ok: true,
            icon: Some(data_url),
            canceled: None,
            message: None,
        },
        Ok(Err(msg)) => PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some(msg),
        },
        Err(_) => PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some("图标解码失败".into()),
        },
    }
}

#[tauri::command]
pub(crate) async fn cmd_load_image_data_url(path: String) -> PickCustomIconResult {
    let trimmed = path.trim().to_string();
    if trimmed.is_empty() {
        return PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some("未提供图片路径".into()),
        };
    }
    let res = tauri::async_runtime::spawn_blocking(move || load_image_data_url_file(&trimmed)).await;
    match res {
        Ok(Ok(data_url)) => PickCustomIconResult {
            ok: true,
            icon: Some(data_url),
            canceled: None,
            message: None,
        },
        Ok(Err(msg)) => PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some(msg),
        },
        Err(_) => PickCustomIconResult {
            ok: false,
            icon: None,
            canceled: None,
            message: Some("图片读取失败".into()),
        },
    }
}

#[tauri::command]
pub(crate) async fn cmd_get_default_targets() -> DefaultTargets {
    tauri::async_runtime::spawn_blocking(default_targets)
        .await
        .unwrap_or_else(|_| default_targets())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct ConfigExportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    file_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
pub(crate) async fn cmd_export_config(
    app: AppHandle,
    payload: serde_json::Value,
) -> ConfigExportResult {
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
pub(crate) struct ConfigImportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    data: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
pub(crate) async fn cmd_import_config(app: AppHandle) -> ConfigImportResult {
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
pub(crate) struct DiagnosticsExportResult {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    bytes: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

pub(crate) fn build_diagnostics_report(
    app: &AppHandle,
    shared: &SharedApp,
    summary: Option<serde_json::Value>,
) -> serde_json::Value {
    let displays = get_displays_snapshot(app, &shared.state);
    let dock_visible = app
        .get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false);
    let g = shared.state.lock_ok();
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
pub(crate) async fn cmd_get_diagnostics(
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
pub(crate) async fn cmd_export_diagnostics(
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
pub(crate) async fn cmd_report_runtime_error(
    shared: State<'_, Arc<SharedApp>>,
    source: String,
    message: String,
) -> Result<(), String> {
    if let Ok(mut g) = shared.state.lock() {
        g.record_error(&source, &redact_text(&message));
    }
    Ok(())
}
