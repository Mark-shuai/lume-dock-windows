//! Safe, zero-injection integration with Windhawk Styler mods:
//! - Detects local Windhawk installation and `windows-11-start-menu-styler` /
//!   `windows-11-notification-center-styler` mods.
//! - Backs up existing mod settings before writing Dock-matched `Settings` values
//!   and bumping `SettingsChangeTime` so Windhawk hot-reloads automatically.
//! - Restores the backed-up original settings cleanly on demand.
//! - Never injects DLLs or hooks any Windows system process.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

pub const START_MENU_MOD_ID: &str = "windows-11-start-menu-styler";
pub const NOTIF_CENTER_MOD_ID: &str = "windows-11-notification-center-styler";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkStatus {
    pub supported: bool,
    pub installed: bool,
    pub install_kind: String,
    pub windhawk_path: Option<String>,
    pub start_menu_mod_installed: bool,
    pub notif_center_mod_installed: bool,
    pub start_menu_has_backup: bool,
    pub notif_center_has_backup: bool,
    pub is_elevated: bool,
    pub can_write_directly: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkSettingEntry {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkBackupValue {
    pub key: String,
    pub kind: String,
    pub value: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkBackupFile {
    pub mod_id: String,
    pub saved_at_unix: u64,
    pub values: Vec<WindhawkBackupValue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkActionResult {
    pub ok: bool,
    pub mod_id: String,
    pub needs_elevation: bool,
    pub has_backup: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindhawkExportResult {
    pub ok: bool,
    pub path: Option<String>,
    pub canceled: bool,
    pub message: Option<String>,
}

pub fn is_allowed_mod_id(mod_id: &str) -> bool {
    matches!(mod_id, START_MENU_MOD_ID | NOTIF_CENTER_MOD_ID)
}

pub fn is_allowed_setting_key(key: &str) -> bool {
    if key.is_empty() || key.len() > 160 {
        return false;
    }
    if key.chars().any(|c| c.is_control() || c == '\\' || c == '/') {
        return false;
    }
    if matches!(key, "theme" | "disableNewStartMenuLayout") {
        return true;
    }
    if let Some(rest) = key.strip_prefix("styleConstants[") {
        if let Some(idx) = rest.strip_suffix(']') {
            return !idx.is_empty() && idx.chars().all(|c| c.is_ascii_digit());
        }
    }
    if let Some(rest) = key.strip_prefix("themeResourceVariables[") {
        if let Some(idx) = rest.strip_suffix(']') {
            return !idx.is_empty() && idx.chars().all(|c| c.is_ascii_digit());
        }
    }
    if let Some(rest) = key.strip_prefix("controlStyles[") {
        if let Some((idx, tail)) = rest.split_once("].") {
            if idx.is_empty() || !idx.chars().all(|c| c.is_ascii_digit()) {
                return false;
            }
            if tail == "target" {
                return true;
            }
            if let Some(srest) = tail.strip_prefix("styles[") {
                if let Some(sidx) = srest.strip_suffix(']') {
                    return !sidx.is_empty() && sidx.chars().all(|c| c.is_ascii_digit());
                }
            }
        }
    }
    false
}

pub fn validate_entries(entries: &[WindhawkSettingEntry]) -> Result<(), String> {
    if entries.is_empty() {
        return Err("配置条目为空，已跳过写入".into());
    }
    if entries.len() > 256 {
        return Err("配置条目数量超出安全上限 (256)".into());
    }
    for entry in entries {
        if !is_allowed_setting_key(&entry.key) {
            return Err(format!("不支持的 Windhawk 配置键：{}", entry.key));
        }
        if entry.value.len() > 4096 || entry.value.contains('\0') {
            return Err(format!("配置值超出安全长度或包含非法字符：{}", entry.key));
        }
    }
    Ok(())
}

pub fn backup_file_path(data_dir: &Path, mod_id: &str) -> Option<PathBuf> {
    if !is_allowed_mod_id(mod_id) {
        return None;
    }
    Some(
        data_dir
            .join("windhawk-backups")
            .join(format!("{mod_id}.json")),
    )
}

pub fn has_backup_file(data_dir: &Path, mod_id: &str) -> bool {
    backup_file_path(data_dir, mod_id)
        .map(|p| p.is_file())
        .unwrap_or(false)
}

fn unix_now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

pub fn save_backup_if_absent(
    data_dir: &Path,
    mod_id: &str,
    values: Vec<WindhawkBackupValue>,
) -> Result<bool, String> {
    let Some(path) = backup_file_path(data_dir, mod_id) else {
        return Err("不支持的 Windhawk Mod ID".into());
    };
    if path.is_file() {
        return Ok(false);
    }
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("创建 Windhawk 备份目录失败：{e}"))?;
    }
    let payload = WindhawkBackupFile {
        mod_id: mod_id.to_string(),
        saved_at_unix: unix_now_secs(),
        values,
    };
    let json = serde_json::to_string_pretty(&payload)
        .map_err(|e| format!("序列化 Windhawk 备份失败：{e}"))?;
    std::fs::write(&path, json).map_err(|e| format!("保存 Windhawk 备份失败：{e}"))?;
    Ok(true)
}

pub fn load_backup_file(data_dir: &Path, mod_id: &str) -> Result<WindhawkBackupFile, String> {
    let Some(path) = backup_file_path(data_dir, mod_id) else {
        return Err("不支持的 Windhawk Mod ID".into());
    };
    let raw = std::fs::read_to_string(&path)
        .map_err(|_| "未找到该 Mod 的原始备份配置".to_string())?;
    serde_json::from_str(&raw).map_err(|e| format!("读取 Windhawk 备份配置失败：{e}"))
}

pub fn remove_backup_file(data_dir: &Path, mod_id: &str) {
    if let Some(path) = backup_file_path(data_dir, mod_id) {
        let _ = std::fs::remove_file(path);
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::*;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{
        ERROR_ACCESS_DENIED, ERROR_MORE_DATA, ERROR_NO_MORE_ITEMS, ERROR_SUCCESS,
    };
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegEnumValueW, RegFlushKey, RegOpenKeyExW,
        RegSetValueExW, HKEY, HKEY_LOCAL_MACHINE, KEY_READ, KEY_SET_VALUE, KEY_WOW64_64KEY,
        KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE, REG_SZ,
    };

    const ENGINE_SUBKEY: &str = "SOFTWARE\\Windhawk\\Engine";
    const MODS_SUBKEY: &str = "SOFTWARE\\Windhawk\\Engine\\Mods";

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn key_exists_hklm(subkey: &str) -> bool {
        let w = to_wide(subkey);
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(w.as_ptr()),
                0,
                KEY_READ | KEY_WOW64_64KEY,
                &mut hkey,
            )
            .is_ok()
            {
                let _ = RegCloseKey(hkey);
                true
            } else {
                false
            }
        }
    }

    fn can_open_hklm_write(subkey: &str) -> bool {
        let w = to_wide(subkey);
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(w.as_ptr()),
                0,
                KEY_SET_VALUE | KEY_WOW64_64KEY,
                &mut hkey,
            )
            .is_ok()
            {
                let _ = RegCloseKey(hkey);
                true
            } else {
                false
            }
        }
    }

    fn detect_windhawk_path() -> Option<String> {
        for candidate in [
            "C:\\Program Files\\Windhawk\\windhawk.exe",
            "C:\\ProgramData\\Windhawk",
        ] {
            if Path::new(candidate).exists() {
                return Some(candidate.to_string());
            }
        }
        None
    }

    fn enumerate_settings_values(hkey: HKEY) -> Vec<WindhawkBackupValue> {
        let mut out = Vec::new();
        let mut idx = 0u32;
        loop {
            let mut name_buf = vec![0u16; 512];
            let mut name_len = name_buf.len() as u32;
            let mut val_type = 0u32;
            let mut data_buf = vec![0u8; 8192];
            let mut data_len = data_buf.len() as u32;

            let err = unsafe {
                RegEnumValueW(
                    hkey,
                    idx,
                    PWSTR(name_buf.as_mut_ptr()),
                    &mut name_len,
                    None,
                    Some(&mut val_type),
                    Some(data_buf.as_mut_ptr()),
                    Some(&mut data_len),
                )
            };

            if err == ERROR_NO_MORE_ITEMS {
                break;
            }
            if err == ERROR_MORE_DATA {
                // Retry with larger buffer for oversized values
                let mut big_name = vec![0u16; (name_len as usize).max(512) + 2];
                let mut big_name_len = big_name.len() as u32;
                let mut big_data = vec![0u8; (data_len as usize).max(8192) + 4];
                let mut big_data_len = big_data.len() as u32;
                let err2 = unsafe {
                    RegEnumValueW(
                        hkey,
                        idx,
                        PWSTR(big_name.as_mut_ptr()),
                        &mut big_name_len,
                        None,
                        Some(&mut val_type),
                        Some(big_data.as_mut_ptr()),
                        Some(&mut big_data_len),
                    )
                };
                if err2 == ERROR_SUCCESS {
                    name_buf = big_name;
                    name_len = big_name_len;
                    data_buf = big_data;
                    data_len = big_data_len;
                } else {
                    idx += 1;
                    continue;
                }
            } else if err != ERROR_SUCCESS {
                break;
            }

            let key = String::from_utf16_lossy(&name_buf[..name_len as usize]);
            if val_type == REG_SZ.0 {
                let u16_count = (data_len as usize) / 2;
                let mut words = Vec::with_capacity(u16_count);
                for chunk in data_buf[..u16_count * 2].chunks_exact(2) {
                    words.push(u16::from_le_bytes([chunk[0], chunk[1]]));
                }
                while words.last() == Some(&0) {
                    words.pop();
                }
                let val = String::from_utf16_lossy(&words);
                out.push(WindhawkBackupValue {
                    key,
                    kind: "sz".into(),
                    value: val,
                });
            } else if val_type == REG_DWORD.0 && data_len >= 4 {
                let num = u32::from_le_bytes([data_buf[0], data_buf[1], data_buf[2], data_buf[3]]);
                out.push(WindhawkBackupValue {
                    key,
                    kind: "dword".into(),
                    value: num.to_string(),
                });
            }
            idx += 1;
        }
        out
    }

    fn clear_all_values(hkey: HKEY) {
        let existing = enumerate_settings_values(hkey);
        for item in existing {
            let wname = to_wide(&item.key);
            unsafe {
                let _ = RegDeleteValueW(hkey, PCWSTR(wname.as_ptr()));
            }
        }
    }

    fn write_sz_value(hkey: HKEY, name: &str, value: &str) -> bool {
        let wname = to_wide(name);
        let wval = to_wide(value);
        unsafe {
            let bytes = std::slice::from_raw_parts(wval.as_ptr() as *const u8, wval.len() * 2);
            RegSetValueExW(hkey, PCWSTR(wname.as_ptr()), 0, REG_SZ, Some(bytes)).is_ok()
        }
    }

    fn write_dword_value(hkey: HKEY, name: &str, value: u32) -> bool {
        let wname = to_wide(name);
        let bytes = value.to_le_bytes();
        unsafe { RegSetValueExW(hkey, PCWSTR(wname.as_ptr()), 0, REG_DWORD, Some(&bytes)).is_ok() }
    }

    pub fn detect_status(data_dir: &Path) -> WindhawkStatus {
        let engine_exists = key_exists_hklm(ENGINE_SUBKEY);
        let mods_exists = key_exists_hklm(MODS_SUBKEY);
        let windhawk_path = detect_windhawk_path();
        let installed = engine_exists || mods_exists || windhawk_path.is_some();
        let start_sub = format!("{MODS_SUBKEY}\\{START_MENU_MOD_ID}");
        let notif_sub = format!("{MODS_SUBKEY}\\{NOTIF_CENTER_MOD_ID}");
        let start_menu_mod_installed = key_exists_hklm(&start_sub);
        let notif_center_mod_installed = key_exists_hklm(&notif_sub);
        let is_elevated = crate::win_windows::is_current_process_elevated();
        let can_write_directly = is_elevated
            || (start_menu_mod_installed && can_open_hklm_write(&start_sub))
            || (notif_center_mod_installed && can_open_hklm_write(&notif_sub))
            || (mods_exists && can_open_hklm_write(MODS_SUBKEY));

        WindhawkStatus {
            supported: true,
            installed,
            install_kind: if engine_exists || mods_exists {
                "standard".into()
            } else if windhawk_path.is_some() {
                "detected".into()
            } else {
                "none".into()
            },
            windhawk_path,
            start_menu_mod_installed,
            notif_center_mod_installed,
            start_menu_has_backup: has_backup_file(data_dir, START_MENU_MOD_ID),
            notif_center_has_backup: has_backup_file(data_dir, NOTIF_CENTER_MOD_ID),
            is_elevated,
            can_write_directly,
        }
    }

    pub fn apply_mod_settings(
        data_dir: &Path,
        mod_id: &str,
        entries: Vec<WindhawkSettingEntry>,
    ) -> WindhawkActionResult {
        if !is_allowed_mod_id(mod_id) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: false,
                message: "仅允许同步开始菜单与通知中心两个官方 Windhawk Styler Mod".into(),
            };
        }
        if let Err(msg) = validate_entries(&entries) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: has_backup_file(data_dir, mod_id),
                message: msg,
            };
        }

        let mod_subkey = format!("{MODS_SUBKEY}\\{mod_id}");
        if !key_exists_hklm(&mod_subkey) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: has_backup_file(data_dir, mod_id),
                message: format!(
                    "未检测到已安装的 Windhawk Mod（{mod_id}），请先在 Windhawk 中安装该 Mod，或直接复制下方 YAML 配置。"
                ),
            };
        }

        let mod_w = to_wide(&mod_subkey);
        let settings_subkey = format!("{mod_subkey}\\Settings");
        let settings_w = to_wide(&settings_subkey);

        unsafe {
            let mut hmod = HKEY::default();
            let open_mod = RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(mod_w.as_ptr()),
                0,
                KEY_READ | KEY_SET_VALUE | KEY_WOW64_64KEY,
                &mut hmod,
            );
            if open_mod != ERROR_SUCCESS {
                let denied = open_mod == ERROR_ACCESS_DENIED;
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: denied,
                    has_backup: has_backup_file(data_dir, mod_id),
                    message: if denied {
                        "直接写入 Windhawk 注册表需要管理员权限：可点击「复制 YAML 配置」粘贴到 Windhawk 文本模式，或以管理员身份运行 Lume Dock 后一键同步。".into()
                    } else {
                        format!("打开 Windhawk Mod 注册表项失败（错误码 {}）", open_mod.0)
                    },
                };
            }

            let mut hsettings = HKEY::default();
            let create_settings = RegCreateKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(settings_w.as_ptr()),
                0,
                None,
                REG_OPTION_NON_VOLATILE,
                KEY_READ | KEY_WRITE | KEY_WOW64_64KEY,
                None,
                &mut hsettings,
                None,
            );
            if create_settings != ERROR_SUCCESS {
                let _ = RegCloseKey(hmod);
                let denied = create_settings == ERROR_ACCESS_DENIED;
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: denied,
                    has_backup: has_backup_file(data_dir, mod_id),
                    message: if denied {
                        "写入 Windhawk Mod 设置需要管理员权限：可点击「复制 YAML 配置」粘贴到 Windhawk 文本模式。".into()
                    } else {
                        format!("打开 Windhawk Settings 注册表项失败（错误码 {}）", create_settings.0)
                    },
                };
            }

            // Preserve original user settings before first overwrite.
            let existing = enumerate_settings_values(hsettings);
            if let Err(msg) = save_backup_if_absent(data_dir, mod_id, existing) {
                let _ = RegCloseKey(hsettings);
                let _ = RegCloseKey(hmod);
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: false,
                    has_backup: has_backup_file(data_dir, mod_id),
                    message: msg,
                };
            }

            clear_all_values(hsettings);
            let mut all_ok = true;
            for entry in &entries {
                if !write_sz_value(hsettings, &entry.key, &entry.value) {
                    all_ok = false;
                }
            }
            let _ = RegFlushKey(hsettings);
            let _ = RegCloseKey(hsettings);

            // Bump SettingsChangeTime so Windhawk hot-reloads Start Menu / Notification Center immediately.
            let now_u32 = unix_now_secs().min(u32::MAX as u64) as u32;
            let _ = write_dword_value(hmod, "SettingsChangeTime", now_u32);
            let _ = RegFlushKey(hmod);
            let _ = RegCloseKey(hmod);

            WindhawkActionResult {
                ok: all_ok,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: has_backup_file(data_dir, mod_id),
                message: if all_ok {
                    "已写入 Windhawk 配置并触发热重载（已自动备份你的原配置，可随时恢复）".into()
                } else {
                    "部分 Windhawk 配置项写入未完成，建议复制 YAML 核对".into()
                },
            }
        }
    }

    pub fn restore_mod_settings(data_dir: &Path, mod_id: &str) -> WindhawkActionResult {
        if !is_allowed_mod_id(mod_id) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: false,
                message: "不支持的 Windhawk Mod ID".into(),
            };
        }
        let backup = match load_backup_file(data_dir, mod_id) {
            Ok(b) => b,
            Err(msg) => {
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: false,
                    has_backup: false,
                    message: msg,
                };
            }
        };

        let mod_subkey = format!("{MODS_SUBKEY}\\{mod_id}");
        let mod_w = to_wide(&mod_subkey);
        let settings_subkey = format!("{mod_subkey}\\Settings");
        let settings_w = to_wide(&settings_subkey);

        unsafe {
            let mut hmod = HKEY::default();
            let open_mod = RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(mod_w.as_ptr()),
                0,
                KEY_READ | KEY_SET_VALUE | KEY_WOW64_64KEY,
                &mut hmod,
            );
            if open_mod != ERROR_SUCCESS {
                let denied = open_mod == ERROR_ACCESS_DENIED;
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: denied,
                    has_backup: true,
                    message: if denied {
                        "恢复 Windhawk 注册表备份需要管理员权限，请以管理员身份运行后重试。".into()
                    } else {
                        format!("打开 Windhawk Mod 注册表项失败（错误码 {}）", open_mod.0)
                    },
                };
            }

            let mut hsettings = HKEY::default();
            let create_settings = RegCreateKeyExW(
                HKEY_LOCAL_MACHINE,
                PCWSTR(settings_w.as_ptr()),
                0,
                None,
                REG_OPTION_NON_VOLATILE,
                KEY_READ | KEY_WRITE | KEY_WOW64_64KEY,
                None,
                &mut hsettings,
                None,
            );
            if create_settings != ERROR_SUCCESS {
                let _ = RegCloseKey(hmod);
                let denied = create_settings == ERROR_ACCESS_DENIED;
                return WindhawkActionResult {
                    ok: false,
                    mod_id: mod_id.to_string(),
                    needs_elevation: denied,
                    has_backup: true,
                    message: if denied {
                        "恢复 Windhawk 注册表备份需要管理员权限。".into()
                    } else {
                        format!("打开 Windhawk Settings 失败（错误码 {}）", create_settings.0)
                    },
                };
            }

            clear_all_values(hsettings);
            for item in &backup.values {
                if item.kind == "dword" {
                    if let Ok(num) = item.value.parse::<u32>() {
                        let _ = write_dword_value(hsettings, &item.key, num);
                    }
                } else {
                    let _ = write_sz_value(hsettings, &item.key, &item.value);
                }
            }
            let _ = RegFlushKey(hsettings);
            let _ = RegCloseKey(hsettings);

            let now_u32 = unix_now_secs().min(u32::MAX as u64) as u32;
            let _ = write_dword_value(hmod, "SettingsChangeTime", now_u32);
            let _ = RegFlushKey(hmod);
            let _ = RegCloseKey(hmod);
        }

        remove_backup_file(data_dir, mod_id);
        WindhawkActionResult {
            ok: true,
            mod_id: mod_id.to_string(),
            needs_elevation: false,
            has_backup: false,
            message: "已恢复 Windhawk 原始配置并触发热重载".into(),
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::*;

    pub fn detect_status(data_dir: &Path) -> WindhawkStatus {
        WindhawkStatus {
            supported: false,
            installed: false,
            install_kind: "unsupported".into(),
            windhawk_path: None,
            start_menu_mod_installed: false,
            notif_center_mod_installed: false,
            start_menu_has_backup: has_backup_file(data_dir, START_MENU_MOD_ID),
            notif_center_has_backup: has_backup_file(data_dir, NOTIF_CENTER_MOD_ID),
            is_elevated: false,
            can_write_directly: false,
        }
    }

    pub fn apply_mod_settings(
        data_dir: &Path,
        mod_id: &str,
        entries: Vec<WindhawkSettingEntry>,
    ) -> WindhawkActionResult {
        if !is_allowed_mod_id(mod_id) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: false,
                message: "仅允许同步开始菜单与通知中心两个官方 Windhawk Styler Mod".into(),
            };
        }
        if let Err(msg) = validate_entries(&entries) {
            return WindhawkActionResult {
                ok: false,
                mod_id: mod_id.to_string(),
                needs_elevation: false,
                has_backup: has_backup_file(data_dir, mod_id),
                message: msg,
            };
        }
        WindhawkActionResult {
            ok: false,
            mod_id: mod_id.to_string(),
            needs_elevation: false,
            has_backup: has_backup_file(data_dir, mod_id),
            message: "一键写入 Windhawk 仅在 Windows 11 桌面端可用，当前可直接复制 YAML/JSON 配置。".into(),
        }
    }

    pub fn restore_mod_settings(data_dir: &Path, mod_id: &str) -> WindhawkActionResult {
        WindhawkActionResult {
            ok: false,
            mod_id: mod_id.to_string(),
            needs_elevation: false,
            has_backup: has_backup_file(data_dir, mod_id),
            message: "恢复 Windhawk 备份仅在 Windows 11 桌面端可用。".into(),
        }
    }
}

pub use imp::{apply_mod_settings, detect_status, restore_mod_settings};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allowlist_blocks_unknown_mods() {
        assert!(is_allowed_mod_id(START_MENU_MOD_ID));
        assert!(is_allowed_mod_id(NOTIF_CENTER_MOD_ID));
        assert!(!is_allowed_mod_id("windows-11-taskbar-styler"));
        assert!(!is_allowed_mod_id("..\\..\\evil"));
        assert!(!is_allowed_mod_id(""));
    }

    #[test]
    fn validate_entries_accepts_valid_styler_payload_and_rejects_bad_keys() {
        let valid = vec![
            WindhawkSettingEntry {
                key: "theme".into(),
                value: "".into(),
            },
            WindhawkSettingEntry {
                key: "disableNewStartMenuLayout".into(),
                value: "".into(),
            },
            WindhawkSettingEntry {
                key: "styleConstants[0]".into(),
                value: "LumeBgBrush=<WindhawkBlur BlurAmount=\"22\" TintColor=\"#5C181D27\"/>".into(),
            },
            WindhawkSettingEntry {
                key: "controlStyles[0].target".into(),
                value: "Border#AcrylicBorder".into(),
            },
            WindhawkSettingEntry {
                key: "controlStyles[0].styles[0]".into(),
                value: "Background:=$LumeBgBrush".into(),
            },
        ];
        assert!(validate_entries(&valid).is_ok());

        let bad_key = vec![WindhawkSettingEntry {
            key: "LibraryFileName".into(),
            value: "evil.dll".into(),
        }];
        assert!(validate_entries(&bad_key).is_err());

        let bad_path = vec![WindhawkSettingEntry {
            key: "controlStyles[0]\\target".into(),
            value: "Border#AcrylicBorder".into(),
        }];
        assert!(validate_entries(&bad_path).is_err());

        assert!(validate_entries(&[]).is_err());
    }

    #[test]
    fn backup_file_roundtrip_preserves_original_until_restored() {
        let dir = std::env::temp_dir().join(format!("lume_wh_test_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        assert!(!has_backup_file(&dir, START_MENU_MOD_ID));

        let orig = vec![WindhawkBackupValue {
            key: "theme".into(),
            kind: "sz".into(),
            value: "TranslucentStartMenu".into(),
        }];
        assert_eq!(save_backup_if_absent(&dir, START_MENU_MOD_ID, orig.clone()).unwrap(), true);
        assert!(has_backup_file(&dir, START_MENU_MOD_ID));

        // Second save must NOT clobber the user's original backup!
        let second = vec![WindhawkBackupValue {
            key: "theme".into(),
            kind: "sz".into(),
            value: "ShouldNotOverwrite".into(),
        }];
        assert_eq!(save_backup_if_absent(&dir, START_MENU_MOD_ID, second).unwrap(), false);

        let loaded = load_backup_file(&dir, START_MENU_MOD_ID).unwrap();
        assert_eq!(loaded.mod_id, START_MENU_MOD_ID);
        assert_eq!(loaded.values, orig);

        remove_backup_file(&dir, START_MENU_MOD_ID);
        assert!(!has_backup_file(&dir, START_MENU_MOD_ID));
        let _ = std::fs::remove_dir_all(&dir);
    }
}
