//! Native Windows desktop utilities (zero DLL injection, zero admin rights):
//! 1. Real system master volume get/set & mute via COM `IAudioEndpointVolume`.
//! 2. One-click Windows Light/Dark theme toggle via HKCU Personalize registry + `WM_SETTINGCHANGE`.
//! 3. Offline desktop wallpaper accent color extraction via `SPI_GETDESKWALLPAPER` + HSL scoring.

use serde::Serialize;

pub use crate::win_audio::{
    get_audio_peak_meter, get_system_volume, list_audio_output_devices, list_audio_sessions,
    set_app_audio_volume, set_default_audio_output_device, set_system_volume, AudioMeterSnapshot,
    AudioOutputDevice, AudioOutputDevicesResult, AudioSessionsResult, AudioVolumeState,
};
pub use crate::win_lume_pack::{
    build_lume_pack_bytes, pack_files_to_zip, parse_lume_pack_bytes, scan_icon_pack_folder,
    scan_icon_pack_zip, IconPackImportResult, IconPackTarget, LumePackExportPayload,
    LumePackExportResult, LumePackImportResult, PackZipResult,
};
pub use crate::win_net_tools::{
    fetch_community_themes, fetch_synced_lyrics, fetch_weather, fetch_website_favicon,
    CommunityThemesResult, FaviconFetchResult, SyncedLyricsResult, WeatherSnapshot,
};
pub use crate::win_wallpaper::{extract_wallpaper_accent, WallpaperAccentResult};
#[cfg(windows)]
pub use crate::win_wallpaper::{accent_colors_significantly_different, current_wallpaper_signature};
pub use crate::win_desktop_icons::{
    get_desktop_icons_visible, restore_desktop_icons_on_exit, set_desktop_dblclick_toggle_enabled,
    set_desktop_icons_visible, stop_desktop_dblclick_hook,
};

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemThemeState {
    pub supported: bool,
    pub dark: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accent_color: Option<String>,
    pub transparency_enabled: bool,
}

/// Converts a Windows `HKCU\Software\Microsoft\Windows\DWM\AccentColor` DWORD (`0xAABBGGRR`)
/// into a `#RRGGBB` hex string, returning `None` when unset (`0`).
pub fn abgr_dword_to_hex(abgr: u32) -> Option<String> {
    if abgr == 0 {
        return None;
    }
    Some(colorref_to_rgb_hex(abgr & 0x00FF_FFFF).3)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemActionResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeepAwakeState {
    pub supported: bool,
    pub active: bool,
    pub minutes: u32,
    pub remaining_sec: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CursorPixelSample {
    pub supported: bool,
    pub hex: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub x: i32,
    pub y: i32,
    pub left_down: bool,
    pub right_down: bool,
    pub esc_down: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayBrightnessState {
    pub supported: bool,
    pub percent: u8,
    pub monitor_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledShutdownResult {
    pub ok: bool,
    pub active: bool,
    pub minutes: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovableDriveItem {
    pub letter: String,
    pub root_path: String,
    pub label: String,
    pub total_bytes: u64,
    pub free_bytes: u64,
    pub size_text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovableDrivesResult {
    pub supported: bool,
    pub drives: Vec<RemovableDriveItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EjectDriveResult {
    pub ok: bool,
    pub letter: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn normalize_drive_letter(input: &str) -> Option<char> {
    let trimmed = input.trim();
    let ch = trimmed.chars().next()?.to_ascii_uppercase();
    if !('C'..='Z').contains(&ch) {
        return None;
    }
    let rest = &trimmed[1..];
    if rest.is_empty() || rest == ":" || rest == ":\\" || rest == ":/" {
        Some(ch)
    } else {
        None
    }
}

pub fn format_drive_usage(free_bytes: u64, total_bytes: u64) -> String {
    if total_bytes == 0 {
        return String::new();
    }
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    const MB: f64 = 1024.0 * 1024.0;
    if total_bytes as f64 >= GB {
        let free_g = free_bytes as f64 / GB;
        let total_g = total_bytes as f64 / GB;
        format!("可用 {:.1} / {:.1} GB", free_g, total_g)
    } else {
        let free_m = free_bytes as f64 / MB;
        let total_m = total_bytes as f64 / MB;
        format!("可用 {:.0} / {:.0} MB", free_m, total_m)
    }
}

/// Maps hardware `[min, max]` brightness to `0..=100` percentage cleanly.
pub fn brightness_raw_to_percent(cur: u32, min: u32, max: u32) -> u8 {
    if max <= min {
        return cur.min(100) as u8;
    }
    let clamped = cur.clamp(min, max);
    let pct = ((clamped - min) as f64 * 100.0 / (max - min) as f64).round() as u32;
    pct.min(100) as u8
}

/// Maps `0..=100` percentage back into hardware `[min, max]` DDC/CI range.
pub fn brightness_percent_to_raw(percent: u8, min: u32, max: u32) -> u32 {
    if max <= min {
        return min;
    }
    let p = percent.min(100) as f64 / 100.0;
    min + ((max - min) as f64 * p).round() as u32
}

/// Extracts an active 0..=100 brightness value from Win32 `DISPLAY_BRIGHTNESS` fields.
pub fn extract_display_brightness_percent(policy: u8, ac: u8, dc: u8) -> u8 {
    match policy {
        1 => ac.min(100),
        2 => dc.min(100),
        _ => ac.max(dc).min(100),
    }
}

pub fn colorref_to_rgb_hex(colorref: u32) -> (u8, u8, u8, String) {
    let r = (colorref & 0xFF) as u8;
    let g = ((colorref >> 8) & 0xFF) as u8;
    let b = ((colorref >> 16) & 0xFF) as u8;
    (r, g, b, format!("#{:02X}{:02X}{:02X}", r, g, b))
}

#[derive(Debug, Default)]
struct KeepAwakeInternal {
    active: bool,
    minutes: u32,
    expires_at: Option<std::time::Instant>,
    applied_on_thread: bool,
}

static KEEP_AWAKE: std::sync::OnceLock<std::sync::Mutex<KeepAwakeInternal>> =
    std::sync::OnceLock::new();

fn keep_awake_slot() -> &'static std::sync::Mutex<KeepAwakeInternal> {
    KEEP_AWAKE.get_or_init(|| std::sync::Mutex::new(KeepAwakeInternal::default()))
}

fn snapshot_keep_awake_locked(inner: &mut KeepAwakeInternal) -> KeepAwakeState {
    if inner.active {
        if let Some(exp) = inner.expires_at {
            let now = std::time::Instant::now();
            if now >= exp {
                inner.active = false;
                inner.minutes = 0;
                inner.expires_at = None;
            }
        }
    }
    let remaining_sec = if inner.active {
        inner
            .expires_at
            .map(|exp| exp.saturating_duration_since(std::time::Instant::now()).as_secs())
            .unwrap_or(0)
    } else {
        0
    };
    KeepAwakeState {
        supported: cfg!(windows),
        active: inner.active,
        minutes: inner.minutes,
        remaining_sec,
    }
}

pub fn get_keep_awake() -> KeepAwakeState {
    if let Ok(mut g) = keep_awake_slot().lock() {
        snapshot_keep_awake_locked(&mut g)
    } else {
        KeepAwakeState {
            supported: cfg!(windows),
            active: false,
            minutes: 0,
            remaining_sec: 0,
        }
    }
}

pub fn set_keep_awake(enabled: bool, minutes: u32) -> KeepAwakeState {
    if let Ok(mut g) = keep_awake_slot().lock() {
        if enabled {
            let mins = if minutes == 0 { 0 } else { minutes.clamp(1, 720) };
            g.active = true;
            g.minutes = mins;
            g.expires_at = if mins > 0 {
                Some(std::time::Instant::now() + std::time::Duration::from_secs(mins as u64 * 60))
            } else {
                None
            };
        } else {
            g.active = false;
            g.minutes = 0;
            g.expires_at = None;
        }
        snapshot_keep_awake_locked(&mut g)
    } else {
        get_keep_awake()
    }
}

/// Must be called periodically from a single long-lived background thread (`win_monitor`)
/// because Win32 `SetThreadExecutionState` is scoped to the calling thread.
pub fn tick_keep_awake_on_monitor_thread() {
    let desired = if let Ok(mut g) = keep_awake_slot().lock() {
        let st = snapshot_keep_awake_locked(&mut g);
        let prev = g.applied_on_thread;
        g.applied_on_thread = st.active;
        Some((st.active, prev))
    } else {
        None
    };
    #[cfg(windows)]
    if let Some((active, prev)) = desired {
        if active {
            platform::apply_thread_execution_state(true);
        } else if prev {
            platform::apply_thread_execution_state(false);
        }
    }
    #[cfg(not(windows))]
    let _ = desired;
}

pub fn stop_keep_awake_on_exit() {
    if let Ok(mut g) = keep_awake_slot().lock() {
        g.active = false;
        g.minutes = 0;
        g.expires_at = None;
        g.applied_on_thread = false;
    }
    #[cfg(windows)]
    platform::apply_thread_execution_state(false);
}

// === v0.29.0: Native Power Plan Switcher & .lumepack Full Theme Bundle ===

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerPlanState {
    pub supported: bool,
    pub active_id: String,
    pub active_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn normalize_power_plan_id(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "balanced" | "balance" | "平衡" => Some("balanced"),
        "high" | "high-performance" | "performance" | "高性能" => Some("high"),
        "saver" | "power-saver" | "eco" | "节能" => Some("saver"),
        _ => None,
    }
}

#[cfg(windows)]
mod platform {
    use super::{
        abgr_dword_to_hex, brightness_percent_to_raw, brightness_raw_to_percent,
        colorref_to_rgb_hex, extract_display_brightness_percent, format_drive_usage,
        normalize_drive_letter, normalize_power_plan_id, CursorPixelSample, DisplayBrightnessState,
        EjectDriveResult, PowerPlanState, RemovableDriveItem, RemovableDrivesResult,
        ScheduledShutdownResult, SystemActionResult, SystemThemeState,
    };
    use crate::win_common::wide_nul;
    use std::os::windows::process::CommandExt;
    use windows::core::{IUnknown, Interface, BSTR, GUID, PCWSTR, PWSTR, VARIANT};
    use windows::Win32::Devices::DeviceAndDriverInstallation::{
        CM_Get_Parent, CM_Request_Device_EjectW, SetupDiDestroyDeviceInfoList,
        SetupDiEnumDeviceInterfaces, SetupDiGetClassDevsW, SetupDiGetDeviceInterfaceDetailW,
        CR_SUCCESS, DIGCF_DEVICEINTERFACE, DIGCF_PRESENT, PNP_VETO_TYPE,
        SP_DEVICE_INTERFACE_DATA, SP_DEVICE_INTERFACE_DETAIL_DATA_W, SP_DEVINFO_DATA,
    };
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, DISPLAY_BRIGHTNESS,
        IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS, IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::{
        CloseHandle, LocalFree, BOOL, BOOLEAN, GENERIC_READ, GENERIC_WRITE, HANDLE, HLOCAL, HWND,
        LPARAM, POINT, RECT, WPARAM,
    };
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetDC, GetPixel, ReleaseDC, HDC, HMONITOR,
    };
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW,
        FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, EOAC_NONE, RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE,
    };
    use windows::Win32::System::IO::DeviceIoControl;
    use windows::Win32::System::Ioctl::{
        FSCTL_DISMOUNT_VOLUME, FSCTL_LOCK_VOLUME, GUID_DEVINTERFACE_DISK,
        IOCTL_STORAGE_EJECT_MEDIA, IOCTL_STORAGE_GET_DEVICE_NUMBER, IOCTL_STORAGE_MEDIA_REMOVAL,
        PREVENT_MEDIA_REMOVAL, STORAGE_DEVICE_NUMBER,
    };
    use windows::Win32::System::Power::{
        PowerGetActiveScheme, PowerSetActiveScheme, SetThreadExecutionState, ES_CONTINUOUS,
        ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    };
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE,
    };
    use windows::Win32::System::Shutdown::LockWorkStation;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::System::Wmi::{
        IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
        WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_GENERIC_FLAG_TYPE, WBEM_INFINITE,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_ESCAPE, VK_LBUTTON, VK_LWIN, VK_RBUTTON, VK_SHIFT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, SendMessageTimeoutW, HWND_BROADCAST, SMTO_ABORTIFHUNG, WM_SETTINGCHANGE,
    };

    const DRIVE_REMOVABLE_TYPE: u32 = 2;
    const RPC_C_AUTHN_WINNT_VAL: u32 = 10;
    const RPC_C_AUTHZ_NONE_VAL: u32 = 0;

    const PERSONALIZE_KEY: &str =
        "Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize";

    const GUID_BALANCED: GUID = GUID {
        data1: 0x381b4222,
        data2: 0xf694,
        data3: 0x41f0,
        data4: [0x96, 0x85, 0xff, 0x5b, 0xb2, 0x60, 0xdf, 0x2e],
    };
    const GUID_HIGH_PERF: GUID = GUID {
        data1: 0x8c5e7fda,
        data2: 0xe8bf,
        data3: 0x4a96,
        data4: [0x9a, 0x85, 0xa6, 0xe2, 0x3a, 0x8c, 0x63, 0x5c],
    };
    const GUID_POWER_SAVER: GUID = GUID {
        data1: 0xa1841308,
        data2: 0x3541,
        data3: 0x4fab,
        data4: [0xbc, 0x81, 0xf7, 0x15, 0x56, 0xf2, 0x0b, 0x4a],
    };

    fn power_plan_info(guid: &GUID) -> (&'static str, &'static str) {
        if *guid == GUID_HIGH_PERF {
            ("high", "高性能")
        } else if *guid == GUID_POWER_SAVER {
            ("saver", "节能模式")
        } else if *guid == GUID_BALANCED {
            ("balanced", "平衡模式")
        } else {
            ("custom", "自定义电源计划")
        }
    }

    pub fn get_power_plan() -> PowerPlanState {
        unsafe {
            let mut ptr: *mut GUID = std::ptr::null_mut();
            let err = PowerGetActiveScheme(HKEY::default(), &mut ptr);
            if err.0 == 0 && !ptr.is_null() {
                let g = *ptr;
                let _ = LocalFree(HLOCAL(ptr as *mut core::ffi::c_void));
                let (id, name) = power_plan_info(&g);
                PowerPlanState {
                    supported: true,
                    active_id: id.into(),
                    active_name: name.into(),
                    message: None,
                }
            } else {
                PowerPlanState {
                    supported: false,
                    active_id: "balanced".into(),
                    active_name: "平衡模式".into(),
                    message: None,
                }
            }
        }
    }

    pub fn set_power_plan(plan: &str) -> PowerPlanState {
        let Some(norm) = normalize_power_plan_id(plan) else {
            let cur = get_power_plan();
            return PowerPlanState {
                supported: true,
                active_id: cur.active_id,
                active_name: cur.active_name,
                message: Some("不支持的电源计划（支持 balanced / high / saver）".into()),
            };
        };
        let target = match norm {
            "high" => GUID_HIGH_PERF,
            "saver" => GUID_POWER_SAVER,
            _ => GUID_BALANCED,
        };
        let err = unsafe { PowerSetActiveScheme(HKEY::default(), Some(&target)) };
        let (_, label) = power_plan_info(&target);
        if err.0 == 0 {
            PowerPlanState {
                supported: true,
                active_id: norm.into(),
                active_name: label.into(),
                message: Some(format!("已切换 Windows 电源计划为「{label}」")),
            }
        } else {
            let cur = get_power_plan();
            PowerPlanState {
                supported: false,
                active_id: cur.active_id,
                active_name: cur.active_name,
                message: Some("当前设备开启了现代待机（S0）或未配置该电源方案，无法切换".into()),
            }
        }
    }

    fn read_hkcu_dword(subkey: &str, value_name: &str) -> Option<u32> {
        let sub = wide_nul(subkey);
        let val = wide_nul(value_name);
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(sub.as_ptr()),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_err()
            {
                return None;
            }
            let mut data = 0u32;
            let mut size = std::mem::size_of::<u32>() as u32;
            let ok = RegQueryValueExW(
                hkey,
                PCWSTR(val.as_ptr()),
                None,
                None,
                Some(&mut data as *mut u32 as *mut u8),
                Some(&mut size),
            )
            .is_ok();
            let _ = RegCloseKey(hkey);
            if ok { Some(data) } else { None }
        }
    }

    pub fn get_system_theme() -> SystemThemeState {
        let dark = read_hkcu_dword(PERSONALIZE_KEY, "AppsUseLightTheme")
            .map(|v| v == 0)
            .unwrap_or(true);
        let transparency_enabled = read_hkcu_dword(PERSONALIZE_KEY, "EnableTransparency")
            .map(|v| v != 0)
            .unwrap_or(true);
        let accent_color =
            read_hkcu_dword(r"Software\Microsoft\Windows\DWM", "AccentColor")
                .and_then(abgr_dword_to_hex);
        SystemThemeState {
            supported: true,
            dark,
            accent_color,
            transparency_enabled,
        }
    }

    pub fn set_system_theme(dark: bool) -> SystemThemeState {
        let sub = wide_nul(PERSONALIZE_KEY);
        let dword: u32 = if dark { 0 } else { 1 };
        let bytes = dword.to_le_bytes();
        unsafe {
            let mut hkey = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(sub.as_ptr()),
                0,
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hkey,
                None,
            )
            .is_ok()
            {
                let apps_name = wide_nul("AppsUseLightTheme");
                let sys_name = wide_nul("SystemUsesLightTheme");
                let _ = RegSetValueExW(
                    hkey,
                    PCWSTR(apps_name.as_ptr()),
                    0,
                    REG_DWORD,
                    Some(&bytes),
                );
                let _ = RegSetValueExW(
                    hkey,
                    PCWSTR(sys_name.as_ptr()),
                    0,
                    REG_DWORD,
                    Some(&bytes),
                );
                let _ = RegCloseKey(hkey);

                let param = wide_nul("ImmersiveColorSet");
                let _ = SendMessageTimeoutW(
                    HWND_BROADCAST,
                    WM_SETTINGCHANGE,
                    WPARAM(0),
                    LPARAM(param.as_ptr() as isize),
                    SMTO_ABORTIFHUNG,
                    1000,
                    None,
                );
            }
        }
        get_system_theme()
    }

    fn send_key_chord(keys: &[VIRTUAL_KEY]) -> bool {
        let make = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let mut inputs = Vec::with_capacity(keys.len() * 2);
        for &k in keys {
            inputs.push(make(k, false));
        }
        for &k in keys.iter().rev() {
            inputs.push(make(k, true));
        }
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    pub fn run_system_action(action_id: &str) -> SystemActionResult {
        match action_id {
            "lock" => {
                let ok = unsafe { LockWorkStation().is_ok() };
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("触发系统锁屏失败".into()) },
                }
            }
            "screenshot" => {
                let ok = send_key_chord(&[VK_LWIN, VK_SHIFT, VIRTUAL_KEY(0x53)]);
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法唤起系统截图工具".into()) },
                }
            }
            "show-desktop" => {
                let ok = send_key_chord(&[VK_LWIN, VIRTUAL_KEY(0x44)]);
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法切换显示桌面".into()) },
                }
            }
            "toggle-desktop-icons" => crate::win_desktop_icons::toggle_desktop_icons(),
            "task-view" => {
                let ok = crate::win_windows::open_task_view();
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法打开多桌面视图".into()) },
                }
            }
            "toggle-mute" => {
                let cur = crate::win_audio::get_system_volume();
                let next = crate::win_audio::set_system_volume(None, Some(!cur.muted));
                SystemActionResult {
                    ok: next.supported,
                    message: if next.supported {
                        Some(if next.muted { "系统已静音".into() } else { "已取消静音".into() })
                    } else {
                        Some("未检测到系统音频设备".into())
                    },
                }
            }
            "sleep" => {
                let res = std::process::Command::new("rundll32.exe")
                    .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult { ok: true, message: None },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统睡眠失败".into()),
                    },
                }
            }
            "shutdown" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", "0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在关闭电脑…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统关机失败".into()),
                    },
                }
            }
            "restart" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/r", "/t", "0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在重启电脑…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统重启失败".into()),
                    },
                }
            }
            "sign-out" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/l"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在注销当前账户…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统注销失败".into()),
                    },
                }
            }
            _ => SystemActionResult {
                ok: false,
                message: Some("不支持的系统快捷指令".into()),
            },
        }
    }

    pub fn apply_thread_execution_state(active: bool) {
        unsafe {
            let flags = if active {
                ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
            } else {
                ES_CONTINUOUS
            };
            let _ = SetThreadExecutionState(flags);
        }
    }

    pub fn sample_cursor_pixel() -> CursorPixelSample {
        let mut pt = POINT::default();
        let got_pt = unsafe { GetCursorPos(&mut pt).is_ok() };
        let (r, g, b, hex) = if got_pt {
            unsafe {
                let hdc = GetDC(HWND::default());
                let cref = GetPixel(hdc, pt.x, pt.y);
                let _ = ReleaseDC(HWND::default(), hdc);
                if cref.0 == 0xFFFF_FFFF {
                    (10, 132, 255, "#0A84FF".into())
                } else {
                    colorref_to_rgb_hex(cref.0)
                }
            }
        } else {
            (10, 132, 255, "#0A84FF".into())
        };
        let left_down = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
        let right_down = unsafe { (GetAsyncKeyState(VK_RBUTTON.0 as i32) as u16 & 0x8000) != 0 };
        let esc_down = unsafe { (GetAsyncKeyState(VK_ESCAPE.0 as i32) as u16 & 0x8000) != 0 };
        CursorPixelSample {
            supported: true,
            hex,
            r,
            g,
            b,
            x: pt.x,
            y: pt.y,
            left_down,
            right_down,
            esc_down,
        }
    }

    fn collect_hmonitors() -> Vec<HMONITOR> {
        unsafe extern "system" fn cb(
            hmon: HMONITOR,
            _hdc: HDC,
            _rc: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let list = &mut *(lparam.0 as *mut Vec<HMONITOR>);
            list.push(hmon);
            BOOL(1)
        }
        let mut mons = Vec::new();
        unsafe {
            let _ = EnumDisplayMonitors(HDC::default(), None, Some(cb), LPARAM(&mut mons as *mut _ as isize));
        }
        mons
    }

    unsafe fn apply_wmi_proxy_blanket<T: Interface>(proxy: &T) {
        if let Ok(unk) = proxy.cast::<IUnknown>() {
            let _ = CoSetProxyBlanket(
                &unk,
                RPC_C_AUTHN_WINNT_VAL,
                RPC_C_AUTHZ_NONE_VAL,
                PCWSTR::null(),
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            );
        }
    }

    fn variant_to_brightness_u32(val: &VARIANT) -> Option<u32> {
        if let Ok(v) = u32::try_from(val) {
            return Some(v.min(100));
        }
        if let Ok(v) = i32::try_from(val) {
            if v >= 0 {
                return Some((v as u32).min(100));
            }
        }
        None
    }

    fn with_wmi_services<F, T>(f: F) -> Option<T>
    where
        F: FnOnce(&IWbemServices) -> Option<T>,
    {
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<T> {
                let locator: IWbemLocator =
                    CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER).ok()?;
                let empty = BSTR::new();
                let services = locator
                    .ConnectServer(&BSTR::from("ROOT\\WMI"), &empty, &empty, &empty, 0, &empty, None)
                    .ok()?;
                apply_wmi_proxy_blanket(&services);
                f(&services)
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        }
    }

    fn get_wmi_brightness() -> Option<(u32, usize)> {
        with_wmi_services(|services| unsafe {
            let enumerator = services
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT CurrentBrightness, Active FROM WmiMonitorBrightness"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            apply_wmi_proxy_blanket(&enumerator);
            let prop = wide_nul("CurrentBrightness");
            let active_prop = wide_nul("Active");
            let mut active_sum = 0u32;
            let mut active_cnt = 0usize;
            let mut any_sum = 0u32;
            let mut any_cnt = 0usize;
            for _ in 0..8 {
                let mut objs: [Option<IWbemClassObject>; 1] = [None];
                let mut ret = 0u32;
                let hr = enumerator.Next(WBEM_INFINITE, &mut objs, &mut ret);
                if hr.is_err() || ret == 0 {
                    break;
                }
                if let Some(obj) = objs[0].take() {
                    let mut val = VARIANT::default();
                    if obj
                        .Get(PCWSTR(prop.as_ptr()), 0, &mut val, None, None)
                        .is_ok()
                    {
                        if let Some(v) = variant_to_brightness_u32(&val) {
                            any_sum += v;
                            any_cnt += 1;
                            let mut act = VARIANT::default();
                            let is_active = obj
                                .Get(PCWSTR(active_prop.as_ptr()), 0, &mut act, None, None)
                                .ok()
                                .and_then(|_| bool::try_from(&act).ok())
                                .unwrap_or(true);
                            if is_active {
                                active_sum += v;
                                active_cnt += 1;
                            }
                        }
                    }
                }
            }
            if active_cnt > 0 {
                Some((active_sum, active_cnt))
            } else if any_cnt > 0 {
                Some((any_sum, any_cnt))
            } else {
                None
            }
        })
    }

    fn set_wmi_brightness(percent: u8) -> usize {
        with_wmi_services(|services| unsafe {
            let mut class_obj: Option<IWbemClassObject> = None;
            services
                .GetObject(
                    &BSTR::from("WmiMonitorBrightnessMethods"),
                    WBEM_GENERIC_FLAG_TYPE(0),
                    None,
                    Some(&mut class_obj),
                    None,
                )
                .ok()?;
            let class_obj = class_obj?;
            let method_w = wide_nul("WmiSetBrightness");
            let mut in_sig: Option<IWbemClassObject> = None;
            class_obj
                .GetMethod(PCWSTR(method_w.as_ptr()), 0, &mut in_sig, std::ptr::null_mut())
                .ok()?;
            let in_params = in_sig?.SpawnInstance(0).ok()?;
            let timeout_w = wide_nul("Timeout");
            let bright_w = wide_nul("Brightness");
            let v_timeout = VARIANT::from(0u32);
            let v_bright = VARIANT::from(percent.min(100));
            in_params
                .Put(PCWSTR(timeout_w.as_ptr()), 0, &v_timeout, 0)
                .ok()?;
            in_params
                .Put(PCWSTR(bright_w.as_ptr()), 0, &v_bright, 0)
                .ok()?;

            let enumerator = services
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT InstanceName FROM WmiMonitorBrightnessMethods"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            apply_wmi_proxy_blanket(&enumerator);
            let rel_prop = wide_nul("__RELPATH");
            let method_bstr = BSTR::from("WmiSetBrightness");
            let mut updated = 0usize;
            for _ in 0..8 {
                let mut objs: [Option<IWbemClassObject>; 1] = [None];
                let mut ret = 0u32;
                let hr = enumerator.Next(WBEM_INFINITE, &mut objs, &mut ret);
                if hr.is_err() || ret == 0 {
                    break;
                }
                if let Some(obj) = objs[0].take() {
                    let mut val = VARIANT::default();
                    if obj
                        .Get(PCWSTR(rel_prop.as_ptr()), 0, &mut val, None, None)
                        .is_ok()
                    {
                        if let Ok(rel_path) = BSTR::try_from(&val) {
                            if services
                                .ExecMethod(
                                    &rel_path,
                                    &method_bstr,
                                    WBEM_GENERIC_FLAG_TYPE(0),
                                    None,
                                    &in_params,
                                    None,
                                    None,
                                )
                                .is_ok()
                            {
                                updated += 1;
                            }
                        }
                    }
                }
            }
            Some(updated)
        })
        .unwrap_or(0)
    }

    fn get_lcd_ioctl_brightness() -> Option<u8> {
        let dev = wide_nul("\\\\.\\LCD");
        unsafe {
            let handle = CreateFileW(
                PCWSTR(dev.as_ptr()),
                GENERIC_READ.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            )
            .ok()?;
            let mut db = DISPLAY_BRIGHTNESS::default();
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS,
                None,
                0,
                Some(&mut db as *mut DISPLAY_BRIGHTNESS as *mut std::ffi::c_void),
                std::mem::size_of::<DISPLAY_BRIGHTNESS>() as u32,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if ok {
                Some(extract_display_brightness_percent(
                    db.ucDisplayPolicy,
                    db.ucACBrightness,
                    db.ucDCBrightness,
                ))
            } else {
                None
            }
        }
    }

    fn set_lcd_ioctl_brightness(percent: u8) -> bool {
        let clamped = percent.min(100);
        let dev = wide_nul("\\\\.\\LCD");
        unsafe {
            let Ok(handle) = CreateFileW(
                PCWSTR(dev.as_ptr()),
                GENERIC_READ.0 | GENERIC_WRITE.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            ) else {
                return false;
            };
            let db = DISPLAY_BRIGHTNESS {
                ucDisplayPolicy: 3,
                ucACBrightness: clamped,
                ucDCBrightness: clamped,
            };
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS,
                Some(&db as *const DISPLAY_BRIGHTNESS as *const std::ffi::c_void),
                std::mem::size_of::<DISPLAY_BRIGHTNESS>() as u32,
                None,
                0,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            ok
        }
    }

    pub fn get_display_brightness() -> DisplayBrightnessState {
        let mut sum_pct: u32 = 0;
        let mut ok_count: usize = 0;
        if let Some((wmi_sum, wmi_cnt)) = get_wmi_brightness() {
            sum_pct += wmi_sum;
            ok_count += wmi_cnt;
        } else if let Some(lcd_pct) = get_lcd_ioctl_brightness() {
            sum_pct += lcd_pct as u32;
            ok_count += 1;
        }
        let mons = collect_hmonitors();
        for hmon in mons {
            let mut count = 0u32;
            if unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count) }.is_err()
                || count == 0
            {
                continue;
            }
            let mut phys = vec![PHYSICAL_MONITOR::default(); count.min(8) as usize];
            if unsafe { GetPhysicalMonitorsFromHMONITOR(hmon, &mut phys) }.is_err() {
                continue;
            }
            for pm in &phys {
                let (mut min_v, mut cur_v, mut max_v) = (0u32, 0u32, 0u32);
                if unsafe { GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_v, &mut cur_v, &mut max_v) } != 0 {
                    sum_pct += brightness_raw_to_percent(cur_v, min_v, max_v) as u32;
                    ok_count += 1;
                }
            }
            let _ = unsafe { DestroyPhysicalMonitors(&phys) };
        }
        if ok_count == 0 {
            return DisplayBrightnessState {
                supported: false,
                percent: 70,
                monitor_count: 0,
            };
        }
        DisplayBrightnessState {
            supported: true,
            percent: (sum_pct / ok_count as u32).min(100) as u8,
            monitor_count: ok_count,
        }
    }

    pub fn set_display_brightness(percent: u8) -> DisplayBrightnessState {
        let clamped = percent.min(100);
        let mut ok_count: usize = set_wmi_brightness(clamped);
        if ok_count == 0 && set_lcd_ioctl_brightness(clamped) {
            ok_count += 1;
        }
        let mons = collect_hmonitors();
        for hmon in mons {
            let mut count = 0u32;
            if unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count) }.is_err()
                || count == 0
            {
                continue;
            }
            let mut phys = vec![PHYSICAL_MONITOR::default(); count.min(8) as usize];
            if unsafe { GetPhysicalMonitorsFromHMONITOR(hmon, &mut phys) }.is_err() {
                continue;
            }
            for pm in &phys {
                let (mut min_v, mut cur_v, mut max_v) = (0u32, 0u32, 100u32);
                if unsafe { GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_v, &mut cur_v, &mut max_v) } != 0 {
                    let target = brightness_percent_to_raw(clamped, min_v, max_v);
                    if unsafe { SetMonitorBrightness(pm.hPhysicalMonitor, target) } != 0 {
                        ok_count += 1;
                    }
                }
            }
            let _ = unsafe { DestroyPhysicalMonitors(&phys) };
        }
        DisplayBrightnessState {
            supported: ok_count > 0,
            percent: clamped,
            monitor_count: ok_count,
        }
    }

    pub(crate) fn process_exe_path_by_pid(pid: u32) -> String {
        if pid == 0 {
            return String::new();
        }
        unsafe {
            let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = vec![0u16; 320];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                proc_handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(proc_handle);
            if !ok || len == 0 {
                return String::new();
            }
            String::from_utf16_lossy(&buf[..len as usize])
        }
    }

    pub fn list_removable_drives() -> RemovableDrivesResult {
        let mask = unsafe { GetLogicalDrives() };
        let mut drives = Vec::new();
        for bit in 2u32..26u32 {
            if (mask & (1u32 << bit)) == 0 {
                continue;
            }
            let ch = (b'A' + bit as u8) as char;
            let root = format!("{ch}:\\");
            let root_w = wide_nul(&root);
            let dtype = unsafe { GetDriveTypeW(PCWSTR(root_w.as_ptr())) };
            if dtype != DRIVE_REMOVABLE_TYPE {
                continue;
            }
            let mut vol_buf = vec![0u16; 128];
            let has_vol = unsafe {
                GetVolumeInformationW(
                    PCWSTR(root_w.as_ptr()),
                    Some(&mut vol_buf),
                    None,
                    None,
                    None,
                    None,
                )
                .is_ok()
            };
            let vol_nul = vol_buf.iter().position(|&c| c == 0).unwrap_or(vol_buf.len());
            let raw_label = if has_vol {
                String::from_utf16_lossy(&vol_buf[..vol_nul]).trim().to_string()
            } else {
                String::new()
            };
            let (mut free_avail, mut total_bytes, mut _total_free) = (0u64, 0u64, 0u64);
            let has_space = unsafe {
                GetDiskFreeSpaceExW(
                    PCWSTR(root_w.as_ptr()),
                    Some(&mut free_avail),
                    Some(&mut total_bytes),
                    Some(&mut _total_free),
                )
                .is_ok()
            };
            // Skip empty card-reader slots with no inserted media
            if !has_space && raw_label.is_empty() {
                continue;
            }
            let label = if raw_label.is_empty() {
                format!("可移动磁盘 ({ch}:)")
            } else {
                format!("{raw_label} ({ch}:)")
            };
            let size_text = format_drive_usage(free_avail, total_bytes);
            drives.push(RemovableDriveItem {
                letter: format!("{ch}:"),
                root_path: root,
                label,
                total_bytes,
                free_bytes: free_avail,
                size_text,
            });
        }
        RemovableDrivesResult {
            supported: true,
            drives,
        }
    }

    fn query_storage_device_number(device_path: &str) -> Option<STORAGE_DEVICE_NUMBER> {
        let w = wide_nul(device_path);
        unsafe {
            let handle = CreateFileW(
                PCWSTR(w.as_ptr()),
                0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            )
            .ok()?;
            let mut sdn = STORAGE_DEVICE_NUMBER::default();
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_STORAGE_GET_DEVICE_NUMBER,
                None,
                0,
                Some(&mut sdn as *mut STORAGE_DEVICE_NUMBER as *mut std::ffi::c_void),
                std::mem::size_of::<STORAGE_DEVICE_NUMBER>() as u32,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if ok { Some(sdn) } else { None }
        }
    }

    fn try_pnp_eject(ch: char) -> Option<Result<(), String>> {
        let vol_path = format!("\\\\.\\{ch}:");
        let target_sdn = query_storage_device_number(&vol_path)?;
        unsafe {
            let dev_info = SetupDiGetClassDevsW(
                Some(&GUID_DEVINTERFACE_DISK),
                PCWSTR::null(),
                HWND::default(),
                DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
            )
            .ok()?;
            let mut outcome: Option<Result<(), String>> = None;
            let mut index = 0u32;
            loop {
                let mut iface_data = SP_DEVICE_INTERFACE_DATA {
                    cbSize: std::mem::size_of::<SP_DEVICE_INTERFACE_DATA>() as u32,
                    ..Default::default()
                };
                if SetupDiEnumDeviceInterfaces(
                    dev_info,
                    None,
                    &GUID_DEVINTERFACE_DISK,
                    index,
                    &mut iface_data,
                )
                .is_err()
                {
                    break;
                }
                index += 1;

                let mut req_size = 0u32;
                let _ = SetupDiGetDeviceInterfaceDetailW(
                    dev_info,
                    &iface_data,
                    None,
                    0,
                    Some(&mut req_size),
                    None,
                );
                if req_size < 8 || req_size > 8192 {
                    continue;
                }
                let mut aligned_buf = vec![0u64; ((req_size as usize) + 7) / 8];
                let detail_ptr = aligned_buf.as_mut_ptr() as *mut SP_DEVICE_INTERFACE_DETAIL_DATA_W;
                (*detail_ptr).cbSize =
                    std::mem::size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() as u32;
                let mut dev_data = SP_DEVINFO_DATA {
                    cbSize: std::mem::size_of::<SP_DEVINFO_DATA>() as u32,
                    ..Default::default()
                };
                if SetupDiGetDeviceInterfaceDetailW(
                    dev_info,
                    &iface_data,
                    Some(detail_ptr),
                    req_size,
                    None,
                    Some(&mut dev_data),
                )
                .is_err()
                {
                    continue;
                }
                let path_ptr = std::ptr::addr_of!((*detail_ptr).DevicePath) as *const u16;
                let path_str = PCWSTR(path_ptr).to_string().unwrap_or_default();
                let Some(sdn) = query_storage_device_number(&path_str) else {
                    continue;
                };
                if sdn.DeviceType == target_sdn.DeviceType
                    && sdn.DeviceNumber == target_sdn.DeviceNumber
                {
                    let mut parent = 0u32;
                    let target_dev = if CM_Get_Parent(&mut parent, dev_data.DevInst, 0) == CR_SUCCESS
                    {
                        parent
                    } else {
                        dev_data.DevInst
                    };
                    let mut veto_type = PNP_VETO_TYPE::default();
                    let mut veto_buf = vec![0u16; 260];
                    let cr = CM_Request_Device_EjectW(
                        target_dev,
                        Some(&mut veto_type),
                        Some(&mut veto_buf),
                        0,
                    );
                    if cr == CR_SUCCESS {
                        outcome = Some(Ok(()));
                    } else {
                        let nul = veto_buf.iter().position(|&c| c == 0).unwrap_or(0);
                        let veto = String::from_utf16_lossy(&veto_buf[..nul]);
                        let msg = if veto.trim().is_empty() {
                            format!("无法弹出 {ch}:，设备可能正在读写或被程序占用")
                        } else {
                            format!("无法弹出 {ch}:，正被程序占用")
                        };
                        outcome = Some(Err(msg));
                    }
                    break;
                }
            }
            let _ = SetupDiDestroyDeviceInfoList(dev_info);
            outcome
        }
    }

    pub fn eject_removable_drive(letter: &str) -> EjectDriveResult {
        let Some(ch) = normalize_drive_letter(letter) else {
            return EjectDriveResult {
                ok: false,
                letter: letter.to_string(),
                message: Some("无效的盘符".into()),
            };
        };
        if ch == 'C' {
            return EjectDriveResult {
                ok: false,
                letter: "C:".into(),
                message: Some("系统盘不可弹出".into()),
            };
        }
        let root_w = wide_nul(&format!("{ch}:\\"));
        let dtype = unsafe { GetDriveTypeW(PCWSTR(root_w.as_ptr())) };
        if dtype != DRIVE_REMOVABLE_TYPE {
            return EjectDriveResult {
                ok: false,
                letter: format!("{ch}:"),
                message: Some(format!("{ch}: 不是可移动磁盘或已拔出")),
            };
        }
        if let Some(pnp_res) = try_pnp_eject(ch) {
            return match pnp_res {
                Ok(()) => EjectDriveResult {
                    ok: true,
                    letter: format!("{ch}:"),
                    message: Some(format!("已安全弹出 {ch}:，现在可以拔出设备")),
                },
                Err(msg) => EjectDriveResult {
                    ok: false,
                    letter: format!("{ch}:"),
                    message: Some(msg),
                },
            };
        }
        // Fallback: volume lock + dismount + storage media eject IOCTL
        let vol_w = wide_nul(&format!("\\\\.\\{ch}:"));
        unsafe {
            let Ok(handle) = CreateFileW(
                PCWSTR(vol_w.as_ptr()),
                GENERIC_READ.0 | GENERIC_WRITE.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            ) else {
                return EjectDriveResult {
                    ok: false,
                    letter: format!("{ch}:"),
                    message: Some(format!("无法访问 {ch}:，请关闭正在使用该盘的窗口后重试")),
                };
            };
            let mut returned = 0u32;
            let _ = DeviceIoControl(handle, FSCTL_LOCK_VOLUME, None, 0, None, 0, Some(&mut returned), None);
            let _ = DeviceIoControl(handle, FSCTL_DISMOUNT_VOLUME, None, 0, None, 0, Some(&mut returned), None);
            let pmr = PREVENT_MEDIA_REMOVAL {
                PreventMediaRemoval: BOOLEAN(0),
            };
            let _ = DeviceIoControl(
                handle,
                IOCTL_STORAGE_MEDIA_REMOVAL,
                Some(&pmr as *const PREVENT_MEDIA_REMOVAL as *const std::ffi::c_void),
                std::mem::size_of::<PREVENT_MEDIA_REMOVAL>() as u32,
                None,
                0,
                Some(&mut returned),
                None,
            );
            let ejected = DeviceIoControl(
                handle,
                IOCTL_STORAGE_EJECT_MEDIA,
                None,
                0,
                None,
                0,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            EjectDriveResult {
                ok: ejected,
                letter: format!("{ch}:"),
                message: Some(if ejected {
                    format!("已安全弹出 {ch}:，现在可以拔出设备")
                } else {
                    format!("弹出 {ch}: 失败，请确认没有文件正在占用")
                }),
            }
        }
    }

    pub fn schedule_system_shutdown(minutes: Option<u32>) -> ScheduledShutdownResult {
        match minutes {
            Some(m) if m > 0 => {
                let mins = m.clamp(1, 1440);
                let secs = (mins as u64 * 60).to_string();
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", &secs])
                    .creation_flags(0x08000000)
                    .status();
                match res {
                    Ok(st) if st.success() => ScheduledShutdownResult {
                        ok: true,
                        active: true,
                        minutes: mins,
                        message: Some(format!("已预约 {mins} 分钟后自动关机（可随时取消）")),
                    },
                    _ => ScheduledShutdownResult {
                        ok: false,
                        active: false,
                        minutes: 0,
                        message: Some("预约定时关机失败（请先取消已有定时任务后重试）".into()),
                    },
                }
            }
            _ => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/a"])
                    .creation_flags(0x08000000)
                    .status();
                match res {
                    Ok(st) if st.success() => ScheduledShutdownResult {
                        ok: true,
                        active: false,
                        minutes: 0,
                        message: Some("已取消定时关机计划".into()),
                    },
                    _ => ScheduledShutdownResult {
                        ok: true,
                        active: false,
                        minutes: 0,
                        message: Some("当前没有正在等待执行的定时关机".into()),
                    },
                }
            }
        }
    }

}

#[cfg(windows)]
pub(crate) use platform::process_exe_path_by_pid;

#[cfg(windows)]
pub use platform::{
    eject_removable_drive, get_display_brightness, get_power_plan, get_system_theme,
    list_removable_drives, run_system_action, sample_cursor_pixel, schedule_system_shutdown,
    set_display_brightness, set_power_plan, set_system_theme,
};

#[cfg(not(windows))]
pub fn get_power_plan() -> PowerPlanState {
    PowerPlanState {
        supported: false,
        active_id: "balanced".into(),
        active_name: "平衡模式".into(),
        message: None,
    }
}

#[cfg(not(windows))]
pub fn set_power_plan(plan: &str) -> PowerPlanState {
    let norm = normalize_power_plan_id(plan).unwrap_or("balanced");
    PowerPlanState {
        supported: false,
        active_id: norm.into(),
        active_name: match norm {
            "high" => "高性能",
            "saver" => "节能模式",
            _ => "平衡模式",
        }
        .into(),
        message: Some("电源计划切换仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn get_system_theme() -> SystemThemeState {
    SystemThemeState {
        supported: false,
        dark: true,
        accent_color: None,
        transparency_enabled: true,
    }
}

#[cfg(not(windows))]
pub fn set_system_theme(dark: bool) -> SystemThemeState {
    SystemThemeState {
        supported: false,
        dark,
        accent_color: None,
        transparency_enabled: true,
    }
}

#[cfg(not(windows))]
pub fn run_system_action(action_id: &str) -> SystemActionResult {
    let valid = matches!(
        action_id,
        "lock"
            | "screenshot"
            | "show-desktop"
            | "toggle-desktop-icons"
            | "task-view"
            | "toggle-mute"
            | "sleep"
            | "shutdown"
            | "restart"
            | "sign-out"
    );
    SystemActionResult {
        ok: false,
        message: Some(if valid {
            "该系统快捷指令仅支持 Windows".into()
        } else {
            "不支持的系统快捷指令".into()
        }),
    }
}

#[cfg(not(windows))]
pub fn sample_cursor_pixel() -> CursorPixelSample {
    CursorPixelSample {
        supported: false,
        hex: "#0A84FF".into(),
        r: 10,
        g: 132,
        b: 255,
        x: 0,
        y: 0,
        left_down: false,
        right_down: false,
        esc_down: false,
    }
}

#[cfg(not(windows))]
pub fn get_display_brightness() -> DisplayBrightnessState {
    DisplayBrightnessState {
        supported: false,
        percent: 70,
        monitor_count: 0,
    }
}

#[cfg(not(windows))]
pub fn set_display_brightness(percent: u8) -> DisplayBrightnessState {
    DisplayBrightnessState {
        supported: false,
        percent: percent.min(100),
        monitor_count: 0,
    }
}

#[cfg(not(windows))]
pub fn schedule_system_shutdown(minutes: Option<u32>) -> ScheduledShutdownResult {
    let mins = minutes.unwrap_or(0);
    ScheduledShutdownResult {
        ok: false,
        active: false,
        minutes: mins,
        message: Some("定时关机仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn list_removable_drives() -> RemovableDrivesResult {
    RemovableDrivesResult {
        supported: false,
        drives: Vec::new(),
    }
}

#[cfg(not(windows))]
pub fn eject_removable_drive(letter: &str) -> EjectDriveResult {
    EjectDriveResult {
        ok: false,
        letter: letter.to_string(),
        message: Some("安全弹出磁盘仅支持 Windows".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn colorref_decodes_bgr_order_and_keep_awake_toggles_cleanly() {
        // Win32 COLORREF 0x00BBGGRR for R=0x30, G=0xB0, B=0xC7
        let (r, g, b, hex) = colorref_to_rgb_hex(0x00C7_B030);
        assert_eq!((r, g, b), (0x30, 0xB0, 0xC7));
        assert_eq!(hex, "#30B0C7");

        let on = set_keep_awake(true, 30);
        assert!(on.active);
        assert_eq!(on.minutes, 30);
        assert!(on.remaining_sec > 1700 && on.remaining_sec <= 1800);

        let off = set_keep_awake(false, 0);
        assert!(!off.active);
        assert_eq!(off.remaining_sec, 0);
    }

    #[test]
    fn display_brightness_percent_mapping_handles_custom_hardware_ranges() {
        assert_eq!(brightness_raw_to_percent(50, 0, 100), 50);
        assert_eq!(brightness_raw_to_percent(60, 20, 100), 50);
        assert_eq!(brightness_raw_to_percent(150, 0, 100), 100);
        assert_eq!(brightness_percent_to_raw(50, 20, 100), 60);
        assert_eq!(brightness_percent_to_raw(0, 10, 90), 10);
        assert_eq!(brightness_percent_to_raw(100, 10, 90), 90);
        assert_eq!(extract_display_brightness_percent(1, 80, 40), 80);
        assert_eq!(extract_display_brightness_percent(2, 80, 40), 40);
        assert_eq!(extract_display_brightness_percent(3, 65, 95), 95);
    }

    #[test]
    fn removable_drive_normalization_and_usage_formatting_stay_safe() {
        assert_eq!(normalize_drive_letter("e"), Some('E'));
        assert_eq!(normalize_drive_letter("F:\\"), Some('F'));
        assert_eq!(normalize_drive_letter("A:"), None);
        assert_eq!(normalize_drive_letter("C:\\Windows"), None);
        assert_eq!(format_drive_usage(12 * 1024 * 1024 * 1024, 64 * 1024 * 1024 * 1024), "可用 12.0 / 64.0 GB");
        assert_eq!(format_drive_usage(256 * 1024 * 1024, 512 * 1024 * 1024), "可用 256 / 512 MB");
    }

    #[test]
    fn power_plan_id_normalizer_handles_zh_and_en() {
        assert_eq!(normalize_power_plan_id("高性能"), Some("high"));
        assert_eq!(normalize_power_plan_id("saver"), Some("saver"));
        assert_eq!(normalize_power_plan_id("unknown"), None);
    }

    #[test]
    fn dwm_abgr_accent_dword_converts_to_rgb_hex_accurately() {
        // Windows 11 default blue #0078D4 stored in DWM\AccentColor as 0xFFD47800 (AABBGGRR)
        assert_eq!(abgr_dword_to_hex(0xFFD47800).as_deref(), Some("#0078D4"));
        assert_eq!(abgr_dword_to_hex(0xFF5F37FF).as_deref(), Some("#FF375F"));
        assert_eq!(abgr_dword_to_hex(0), None);
    }
}
