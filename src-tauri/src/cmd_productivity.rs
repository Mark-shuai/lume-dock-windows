use crate::state::MutexExt;
use crate::win_shell::BasicResult;
use crate::{win_clipboard, win_desktop, win_monitor, win_ocr, win_switcher, SharedApp};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub async fn cmd_pin_clipboard_entry(id: u64, pinned: bool) -> bool {
    tauri::async_runtime::spawn_blocking(move || win_clipboard::pin_entry(id, pinned))
        .await
        .unwrap_or(false)
}

#[tauri::command]
pub async fn cmd_copy_clipboard_image(id: u64) -> win_desktop::SystemActionResult {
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
pub async fn cmd_save_clipboard_image(id: u64) -> win_clipboard::ClipboardImageSaveResult {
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
pub async fn cmd_export_lume_pack(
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
pub async fn cmd_import_lume_pack(app: AppHandle) -> win_desktop::LumePackImportResult {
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
pub async fn cmd_fetch_synced_lyrics(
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
pub async fn cmd_save_share_card_png(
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
pub async fn cmd_fetch_community_themes() -> win_desktop::CommunityThemesResult {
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
pub struct HealthCheckItem {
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
pub struct HealthCheckReport {
    ok: bool,
    runtime: String,
    version: String,
    checks: Vec<HealthCheckItem>,
}

#[tauri::command]
pub async fn cmd_run_health_check(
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
            {
                let auto = crate::win_autostart::get_privilege_autostart_status();
                let need_fix = (auto.autostart_enabled && !auto.autostart_path_matches)
                    || auto.has_legacy_run_entry;
                HealthCheckItem {
                    id: "autostart".into(),
                    title: "开机自启计划任务与残留项校验".into(),
                    status: if need_fix {
                        "warn".into()
                    } else if auto.autostart_enabled {
                        "ok".into()
                    } else {
                        "info".into()
                    },
                    detail: if auto.has_legacy_run_entry && !auto.autostart_enabled {
                        "检测到旧版 HKCU\\Run 注册表自启残留项，可能开机拉起旧版程序".into()
                    } else if need_fix {
                        "检测到开机自启路径与当前版本不一致或存在旧版 Run 残留项，建议一键校准".into()
                    } else if auto.autostart_enabled {
                        if auto.autostart_elevated {
                            "管理员高权限开机自启计划任务已对齐当前路径，无旧版残留".into()
                        } else {
                            "开机自启计划任务已对齐当前程序路径，无旧版残留".into()
                        }
                    } else {
                        "开机自动运行当前未开启，无旧版注册表残留".into()
                    },
                    fix_action: if need_fix {
                        Some("autostart-clean-sync".into())
                    } else {
                        None
                    },
                    fix_label: if need_fix {
                        Some("校准自启项".into())
                    } else {
                        None
                    },
                }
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
pub async fn cmd_set_clipboard_history(shared: State<'_, Arc<SharedApp>>, enabled: bool) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.clipboard_history_enabled = enabled;
    }
    shared
        .providers
        .set_active(crate::providers::ProviderKind::Clipboard, enabled);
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
pub async fn cmd_list_clipboard_history(query: Option<String>) -> win_clipboard::ClipboardHistoryResult {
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
pub async fn cmd_copy_clipboard_text(text: String) -> BasicResult {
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
pub async fn cmd_clear_clipboard_history() -> BasicResult {
    let _ = tauri::async_runtime::spawn_blocking(win_clipboard::clear_history).await;
    BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    }
}

#[tauri::command]
pub async fn cmd_set_screenshot_flyin(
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
pub async fn cmd_set_download_flyin(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.download_flyin_enabled = enabled;
    }
    shared
        .providers
        .set_active(crate::providers::ProviderKind::Downloads, enabled);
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
pub async fn cmd_set_otp_capture(
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.otp_capture_enabled = enabled;
    }
    shared
        .providers
        .set_active(crate::providers::ProviderKind::Otp, enabled);
    Ok(BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    })
}

#[tauri::command]
pub async fn cmd_set_glass_alt_tab(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<BasicResult, String> {
    if let Ok(mut g) = shared.state.lock() {
        g.glass_alt_tab_enabled = enabled;
    }
    shared
        .providers
        .set_active(crate::providers::ProviderKind::AltTab, enabled);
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
pub async fn cmd_clear_alt_tab_session() -> BasicResult {
    let _ = tauri::async_runtime::spawn_blocking(win_switcher::clear_active_session).await;
    BasicResult {
        ok: true,
        message: None,
        count: None,
        canceled: None,
    }
}

#[tauri::command]
pub async fn cmd_ocr_clipboard_image(id: u64) -> win_ocr::OcrResult {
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
pub async fn cmd_ocr_image_file(path: String) -> win_ocr::OcrResult {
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
pub async fn cmd_get_runtime_flags(
    shared: State<'_, Arc<SharedApp>>,
) -> Result<crate::win_watchdog::RuntimeFlagsSnapshot, String> {
    let try_mode = shared.state.lock_ok().try_mode;
    Ok(crate::win_watchdog::RuntimeFlagsSnapshot {
        try_mode,
        watchdog_active: crate::win_watchdog::is_watchdog_active(),
        pid: std::process::id(),
    })
}

#[tauri::command]
pub async fn cmd_sync_provider_demand(
    shared: State<'_, Arc<SharedApp>>,
    demand: crate::providers::FrontendProviderDemand,
) -> Result<crate::providers::ProviderSnapshot, String> {
    {
        let mut g = shared.state.lock_ok();
        if let Some(v) = demand.wallpaper_accent {
            g.auto_wallpaper_accent = v;
        }
        if let Some(v) = demand.drop_notch {
            g.drop_notch_enabled = v;
        }
    }
    shared.providers.apply_frontend_demand(&demand);
    Ok(shared.providers.snapshot())
}

#[tauri::command]
pub async fn cmd_get_provider_status(
    shared: State<'_, Arc<SharedApp>>,
) -> Result<crate::providers::ProviderSnapshot, String> {
    Ok(shared.providers.snapshot())
}

#[tauri::command]
pub async fn cmd_capture_window_thumbnails_batch(
    hwnds: Vec<String>,
    max_w: Option<u32>,
    max_h: Option<u32>,
    live: Option<bool>,
) -> std::collections::HashMap<String, String> {
    let w = max_w.unwrap_or(320).clamp(120, 360);
    let h = max_h.unwrap_or(200).clamp(80, 240);
    let is_live = live.unwrap_or(true);
    tauri::async_runtime::spawn_blocking(move || {
        crate::win_windows::capture_window_thumbnails_batch(&hwnds, w, h, is_live)
    })
    .await
    .unwrap_or_default()
}
