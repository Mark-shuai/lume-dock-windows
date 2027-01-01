use crate::{
    app_data_dir, stop_taskbar_enforcement, win_desktop, win_files, win_shell, win_taskbar,
    win_windows, SharedApp,
};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
pub async fn cmd_get_system_volume() -> win_desktop::AudioVolumeState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_system_volume)
        .await
        .unwrap_or(win_desktop::AudioVolumeState {
            supported: false,
            percent: 50,
            muted: false,
        })
}

#[tauri::command]
pub async fn cmd_set_system_volume(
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
pub async fn cmd_get_system_theme() -> win_desktop::SystemThemeState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_system_theme)
        .await
        .unwrap_or(win_desktop::SystemThemeState {
            supported: false,
            dark: true,
            accent_color: None,
            transparency_enabled: true,
        })
}

#[tauri::command]
pub async fn cmd_set_system_theme(dark: bool) -> win_desktop::SystemThemeState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_system_theme(dark))
        .await
        .unwrap_or(win_desktop::SystemThemeState {
            supported: false,
            dark,
            accent_color: None,
            transparency_enabled: true,
        })
}

#[tauri::command]
pub async fn cmd_extract_wallpaper_accent() -> win_desktop::WallpaperAccentResult {
    tauri::async_runtime::spawn_blocking(win_desktop::extract_wallpaper_accent)
        .await
        .unwrap_or(win_desktop::WallpaperAccentResult {
            ok: false,
            accent: None,
            surface_tint: None,
            signature: None,
            palette: Vec::new(),
            message: Some("壁纸取色任务失败".into()),
        })
}

#[tauri::command]
pub async fn cmd_run_system_action(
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
pub async fn cmd_get_desktop_icons_visible() -> Option<bool> {
    tauri::async_runtime::spawn_blocking(win_desktop::get_desktop_icons_visible)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub async fn cmd_set_desktop_icons_visible(
    visible: bool,
    from_presentation: Option<bool>,
) -> win_desktop::SystemActionResult {
    let from_pres = from_presentation.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        win_desktop::set_desktop_icons_visible(visible, from_pres)
    })
    .await
    .unwrap_or(win_desktop::SystemActionResult {
        ok: false,
        message: Some("切换桌面图标显隐失败".into()),
    })
}

#[tauri::command]
pub async fn cmd_set_desktop_dblclick_toggle(app: AppHandle, enabled: bool) -> bool {
    tauri::async_runtime::spawn_blocking(move || {
        win_desktop::set_desktop_dblclick_toggle_enabled(&app, enabled)
    })
    .await
    .unwrap_or(false)
}

#[tauri::command]
pub async fn cmd_import_icon_pack(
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
pub async fn cmd_import_icon_pack_zip(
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
pub async fn cmd_pack_shelf_zip(paths: Vec<String>) -> win_desktop::PackZipResult {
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
pub async fn cmd_list_processes() -> Vec<win_windows::ProcessItem> {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || win_windows::list_killable_processes(own_pid, &own_exe))
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn cmd_kill_process(pid: u32) -> win_windows::WindowActionResult {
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
pub async fn cmd_get_audio_meter() -> win_desktop::AudioMeterSnapshot {
    tauri::async_runtime::spawn_blocking(win_desktop::get_audio_peak_meter)
        .await
        .unwrap_or(win_desktop::AudioMeterSnapshot {
            supported: false,
            peak: 0.0,
            bars: [18, 22, 20, 16],
        })
}

#[tauri::command]
pub async fn cmd_get_power_plan() -> win_desktop::PowerPlanState {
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
pub async fn cmd_set_power_plan(plan: String) -> win_desktop::PowerPlanState {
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
pub async fn cmd_apply_workspace_layout(layout_id: String) -> win_windows::WindowActionResult {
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
pub async fn cmd_capture_window_snapshot() -> Vec<win_windows::WindowSnapshotItem> {
    let own_pid = std::process::id();
    let own_exe = std::env::current_exe()
        .map(|p| p.to_string_lossy().to_string())
        .unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || win_windows::capture_window_snapshot(own_pid, &own_exe))
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn cmd_restore_window_snapshot(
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
pub async fn cmd_move_window_to_monitor(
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
pub async fn cmd_list_audio_devices() -> win_desktop::AudioOutputDevicesResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_audio_output_devices)
        .await
        .unwrap_or(win_desktop::AudioOutputDevicesResult {
            supported: false,
            devices: Vec::new(),
        })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDeviceSwitchResponse {
    ok: bool,
    supported: bool,
    devices: Vec<win_desktop::AudioOutputDevice>,
    #[serde(skip_serializing_if = "Option::is_none")]
    message: Option<String>,
}

#[tauri::command]
pub async fn cmd_set_audio_device(device_id: String) -> AudioDeviceSwitchResponse {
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
pub async fn cmd_open_target_elevated(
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
pub async fn cmd_run_workspace_scene(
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
pub async fn cmd_get_keep_awake() -> win_desktop::KeepAwakeState {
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
pub async fn cmd_set_keep_awake(enabled: bool, minutes: Option<u32>) -> win_desktop::KeepAwakeState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_keep_awake(enabled, minutes.unwrap_or(0)))
        .await
        .unwrap_or_else(|_| win_desktop::get_keep_awake())
}

#[tauri::command]
pub async fn cmd_sample_cursor_pixel() -> win_desktop::CursorPixelSample {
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
pub async fn cmd_get_display_brightness() -> win_desktop::DisplayBrightnessState {
    tauri::async_runtime::spawn_blocking(win_desktop::get_display_brightness)
        .await
        .unwrap_or(win_desktop::DisplayBrightnessState {
            supported: false,
            percent: 70,
            monitor_count: 0,
        })
}

#[tauri::command]
pub async fn cmd_set_display_brightness(percent: u8) -> win_desktop::DisplayBrightnessState {
    tauri::async_runtime::spawn_blocking(move || win_desktop::set_display_brightness(percent))
        .await
        .unwrap_or(win_desktop::DisplayBrightnessState {
            supported: false,
            percent: percent.min(100),
            monitor_count: 0,
        })
}

#[tauri::command]
pub async fn cmd_schedule_shutdown(minutes: Option<u32>) -> win_desktop::ScheduledShutdownResult {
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
pub async fn cmd_list_audio_sessions() -> win_desktop::AudioSessionsResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_audio_sessions)
        .await
        .unwrap_or(win_desktop::AudioSessionsResult {
            supported: false,
            sessions: Vec::new(),
        })
}

#[tauri::command]
pub async fn cmd_set_app_audio_volume(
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
pub async fn cmd_list_removable_drives() -> win_desktop::RemovableDrivesResult {
    tauri::async_runtime::spawn_blocking(win_desktop::list_removable_drives)
        .await
        .unwrap_or(win_desktop::RemovableDrivesResult {
            supported: false,
            drives: Vec::new(),
        })
}

#[tauri::command]
pub async fn cmd_eject_removable_drive(letter: String) -> win_desktop::EjectDriveResult {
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
pub async fn cmd_fetch_website_favicon(url: String) -> win_desktop::FaviconFetchResult {
    tauri::async_runtime::spawn_blocking(move || win_desktop::fetch_website_favicon(&url))
        .await
        .unwrap_or(win_desktop::FaviconFetchResult {
            ok: false,
            data_url: None,
        })
}

#[tauri::command]
pub async fn cmd_fetch_weather(city: String) -> win_desktop::WeatherSnapshot {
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
pub async fn cmd_search_local_files(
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
