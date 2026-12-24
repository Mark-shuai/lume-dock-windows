use serde::Serialize;
#[cfg(windows)]
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BasicResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrashResult {
    pub ok: bool,
    pub trashed: usize,
    pub skipped: usize,
    pub failed: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecycleBinInfo {
    pub items: u64,
    pub bytes: u64,
    pub supported: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BatteryState {
    pub level: u8,
    pub charging: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub available: bool,
    pub active: bool,
    pub title: String,
    pub artist: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub sampled_at_ms: u64,
}

impl Default for MediaState {
    fn default() -> Self {
        Self {
            available: false,
            active: false,
            title: String::new(),
            artist: String::new(),
            status: "Idle".into(),
            thumbnail: None,
            position_ms: 0,
            duration_ms: 0,
            sampled_at_ms: 0,
        }
    }
}

/// Converts a WinRT `Windows.Foundation.DateTime.UniversalTime` (100ns ticks since 1601-01-01)
/// into Unix epoch milliseconds when valid.
pub fn winrt_datetime_to_unix_ms(universal_time: i64) -> Option<u64> {
    const WINRT_TO_UNIX_100NS: i64 = 116_444_736_000_000_000;
    if universal_time <= WINRT_TO_UNIX_100NS {
        return None;
    }
    Some(((universal_time - WINRT_TO_UNIX_100NS) / 10_000) as u64)
}

/// Center-crops and scales raw album artwork bytes (PNG/JPEG/BMP) into a compact 96x96 PNG data URL
/// suitable for both the Dynamic Island HUD and the spinning vinyl Dock icon.
pub fn encode_media_thumbnail_png(bytes: &[u8]) -> Option<String> {
    use base64::Engine as _;
    use image::imageops::FilterType;
    use image::ImageFormat;
    use std::io::Cursor;

    if bytes.is_empty() || bytes.len() > 4 * 1024 * 1024 {
        return None;
    }
    let img = image::load_from_memory(bytes).ok()?;
    let (w, h) = (img.width(), img.height());
    if w == 0 || h == 0 || w > 4096 || h > 4096 {
        return None;
    }
    let side = w.min(h);
    let x = (w - side) / 2;
    let y = (h - side) / 2;
    let cropped = img.crop_imm(x, y, side, side);
    let resized = cropped.resize_exact(96, 96, FilterType::Triangle);
    let mut out = Cursor::new(Vec::new());
    resized.write_to(&mut out, ImageFormat::Png).ok()?;
    let raw = out.into_inner();
    if raw.len() > 64 * 1024 {
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(raw);
    Some(format!("data:image/png;base64,{b64}"))
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn is_protected_trash_path(raw: &str, protected_dirs: &[String]) -> bool {
    let norm = raw.trim().replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
    if norm.is_empty() || norm.len() <= 3 {
        return true;
    }
    if norm.ends_with(':') {
        return true;
    }
    for dir in protected_dirs {
        let p = dir.trim().replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
        if !p.is_empty() && norm == p {
            return true;
        }
    }
    norm == "c:\\windows" || norm.starts_with("c:\\windows\\")
}

/// Expands `%VAR%` environment placeholders commonly embedded in Windows shortcuts and system
/// tool paths (e.g. `%windir%\system32\taskmgr.exe`).
pub fn expand_windows_env_vars(raw: &str) -> String {
    let trimmed = raw.trim();
    if !trimmed.contains('%') {
        return trimmed.to_string();
    }
    let mut out = String::with_capacity(trimmed.len());
    let chars: Vec<char> = trimmed.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '%' {
            if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == '%') {
                let end = i + 1 + rel_end;
                let key: String = chars[i + 1..end].iter().collect();
                if !key.is_empty() && !key.contains(['\\', '/', ' ']) {
                    let val = std::env::var(&key)
                        .or_else(|_| {
                            let upper = key.to_ascii_uppercase();
                            std::env::var(&upper)
                        })
                        .ok();
                    if let Some(v) = val {
                        out.push_str(&v);
                        i = end + 1;
                        continue;
                    }
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

/// Returns true if a launch target may require a UAC `"runas"` elevation fallback when normal
/// `ShellExecuteW` returns an error (e.g. `taskmgr.exe`, `.msc` consoles, Process Explorer).
pub fn supports_uac_runas_fallback(target: &str) -> bool {
    let low = target.trim().to_ascii_lowercase();
    if low.starts_with("http://")
        || low.starts_with("https://")
        || low.starts_with("ms-")
        || low.starts_with("shell:")
        || low.starts_with("apps-folder:")
    {
        return false;
    }
    low.ends_with(".exe")
        || low.ends_with(".lnk")
        || low.ends_with(".msc")
        || low.ends_with(".bat")
        || low.ends_with(".cmd")
        || low.ends_with(".com")
}

/// Resolves bare built-in Windows system tool names (like `taskmgr.exe`) to `%SystemRoot%\System32`
/// when `system_root` is available, avoiding PATH lookup failures under unusual shells.
pub fn resolve_known_system_tool_path(target: &str, system_root: Option<&str>) -> String {
    let expanded = expand_windows_env_vars(target);
    let trimmed = expanded.trim();
    if trimmed.contains(['\\', '/', ':']) {
        return trimmed.to_string();
    }
    let low = trimmed.to_ascii_lowercase();
    let known = matches!(
        low.as_str(),
        "taskmgr.exe"
            | "taskmgr"
            | "regedit.exe"
            | "mmc.exe"
            | "resmon.exe"
            | "perfmon.exe"
            | "devmgmt.msc"
            | "services.msc"
            | "compmgmt.msc"
            | "eventvwr.msc"
            | "diskmgmt.msc"
            | "msconfig.exe"
    );
    if !known {
        return trimmed.to_string();
    }
    let file = if low == "taskmgr" {
        "taskmgr.exe"
    } else {
        trimmed
    };
    if let Some(root) = system_root.map(|s| s.trim().trim_end_matches(['\\', '/'])).filter(|s| !s.is_empty()) {
        return format!("{root}\\System32\\{file}");
    }
    file.to_string()
}

/// Normalizes a Windows file/folder path for Shell reveal APIs (trims quotes/whitespace,
/// converts forward slashes to backslashes, and strips trailing backslashes except for
/// drive roots like `C:\`).
pub fn normalize_windows_reveal_path(raw: &str) -> String {
    let trimmed = raw.trim().trim_matches('"').trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let normalized = trimmed.replace('/', "\\");
    // Keep drive root like `C:\` intact.
    let bytes = normalized.as_bytes();
    if bytes.len() == 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'\\' {
        return normalized;
    }
    if bytes.len() == 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        return format!("{normalized}\\");
    }
    let stripped = normalized.trim_end_matches('\\');
    if stripped.len() == 2 && stripped.as_bytes()[1] == b':' {
        format!("{stripped}\\")
    } else if stripped.is_empty() {
        normalized
    } else {
        stripped.to_string()
    }
}

/// Splits a normalized Windows path into `(parent_folder, Option<item_name>)` using
/// pure string logic so behavior is identical across Windows and cross-platform tests.
pub fn split_windows_parent_and_name(path: &str) -> (String, Option<String>) {
    let norm = normalize_windows_reveal_path(path);
    if norm.is_empty() {
        return (String::new(), None);
    }
    // Drive root like `C:\` has no parent.
    let bytes = norm.as_bytes();
    if bytes.len() == 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && bytes[2] == b'\\' {
        return (norm, None);
    }
    // UNC share root `\\server\share` has no parent.
    if let Some(rest) = norm.strip_prefix("\\\\") {
        let parts: Vec<&str> = rest.split('\\').filter(|s| !s.is_empty()).collect();
        if parts.len() <= 2 {
            return (norm, None);
        }
    }
    if let Some(idx) = norm.rfind('\\') {
        let name = norm[idx + 1..].trim();
        let parent_raw = &norm[..idx];
        let parent = if parent_raw.len() == 2 && parent_raw.as_bytes()[1] == b':' {
            format!("{parent_raw}\\")
        } else if parent_raw.is_empty() {
            norm.clone()
        } else {
            parent_raw.to_string()
        };
        if !name.is_empty() {
            return (parent, Some(name.to_string()));
        }
    }
    (norm, None)
}

/// Formats the raw command-line argument for `explorer.exe /select,"<path>"` so paths
/// containing spaces or commas are quoted AFTER `/select,` (avoiding Rust `Command::arg`'s
/// `"/select,C:\My Folder\a.txt"` quoting which `explorer.exe` rejects).
pub fn format_explorer_select_raw_arg(path: &str) -> String {
    let clean: String = normalize_windows_reveal_path(path)
        .chars()
        .filter(|c| !c.is_control() && *c != '"')
        .collect();
    format!("/select,\"{clean}\"")
}

/// Extracts the executable/library path from a Windows shell registry command string
/// such as `"C:\Program Files\Arke\arke.exe" "%1"` or `%LOCALAPPDATA%\Arke\arke.exe %1`.
pub fn extract_command_executable(raw_cmd: &str) -> Option<String> {
    let trimmed = raw_cmd.trim();
    if trimmed.is_empty() {
        return None;
    }
    let extracted = if let Some(rest) = trimmed.strip_prefix('"') {
        rest.split('"').next().unwrap_or("").trim().to_string()
    } else {
        // Handle unquoted paths that may contain spaces before `.exe`/`.dll`/`.com`/`.cmd`/`.bat`.
        let lower = trimmed.to_ascii_lowercase();
        let mut found = None;
        for ext in [".exe", ".dll", ".com", ".bat", ".cmd"] {
            if let Some(pos) = lower.find(ext) {
                let end = pos + ext.len();
                let next_ok = trimmed
                    .as_bytes()
                    .get(end)
                    .map(|b| b.is_ascii_whitespace())
                    .unwrap_or(true);
                if next_ok {
                    found = Some(trimmed[..end].trim().to_string());
                    break;
                }
            }
        }
        found.unwrap_or_else(|| {
            trimmed
                .split_whitespace()
                .next()
                .unwrap_or("")
                .trim()
                .to_string()
        })
    };
    let expanded = expand_windows_env_vars(&extracted).trim().to_string();
    if expanded.is_empty() {
        None
    } else {
        Some(expanded)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CustomFolderHandlerKind {
    Arke,
    DirectoryOpus,
    GenericThirdParty,
}

const EXPLORER_DELEGATE_EXECUTE_CLSID: &str = "{11dbb47c-a525-400b-9e80-a54615a090c0}";

fn classify_handler_exe(exe_path: &str) -> Option<CustomFolderHandlerKind> {
    let base = exe_path
        .trim()
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if base.is_empty() {
        return None;
    }
    if matches!(
        base.as_str(),
        "explorer.exe"
            | "explorer"
            | "rundll32.exe"
            | "rundll32"
            | "cmd.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "conhost.exe"
            | "shell32.dll"
            | "windows.storage.dll"
            | "explorerframe.dll"
    ) {
        return None;
    }
    if base == "arke.exe" || base == "arke" || base.starts_with("arke_") || base.starts_with("arke-") {
        return Some(CustomFolderHandlerKind::Arke);
    }
    if base == "dopus.exe" || base == "dopusrt.exe" || base.starts_with("dopus") {
        return Some(CustomFolderHandlerKind::DirectoryOpus);
    }
    Some(CustomFolderHandlerKind::GenericThirdParty)
}

/// Classifies a Windows folder verb registry entry (`(Default)` command, `DelegateExecute` CLSID,
/// and optional resolved CLSID server path) into a detected third-party file manager if present.
pub fn classify_folder_handler(
    command_raw: Option<&str>,
    delegate_clsid: Option<&str>,
    clsid_server: Option<&str>,
) -> Option<(CustomFolderHandlerKind, Option<String>)> {
    let delegate = delegate_clsid.map(str::trim).filter(|s| !s.is_empty());
    if let Some(clsid) = delegate {
        if clsid.eq_ignore_ascii_case(EXPLORER_DELEGATE_EXECUTE_CLSID) {
            // Built-in Windows Explorer DelegateExecute is still active on this verb.
            return None;
        }
        if let Some(server_exe) = clsid_server.and_then(extract_command_executable) {
            return classify_handler_exe(&server_exe).map(|kind| (kind, Some(server_exe)));
        }
        // Non-Microsoft DelegateExecute CLSID without a resolvable local exe still means
        // a third-party folder handler is registered for this verb.
        return Some((CustomFolderHandlerKind::GenericThirdParty, None));
    }
    let exe = command_raw.and_then(extract_command_executable)?;
    classify_handler_exe(&exe).map(|kind| (kind, Some(exe)))
}

/// Builds the JSON v1 payload for Arke's official `--api` `open` command, which focuses
/// Arke, opens `folder` in a tab, and selects `select_item` when provided.
pub fn build_arke_open_api_payload(folder: &str, select_item: Option<&str>) -> String {
    let mut obj = serde_json::json!({
        "v": 1,
        "cmd": "open",
        "path": folder,
        "new_tab": true,
    });
    if let Some(name) = select_item.map(str::trim).filter(|s| !s.is_empty()) {
        obj["select"] = serde_json::json!([name]);
    }
    obj.to_string()
}

/// Validates JSON output returned by `arke.exe --api`, requiring explicit `"ok": true` so
/// older versions or disabled/errored API invocations cleanly fall back to `ShellExecuteW`.
pub fn arke_api_response_succeeded(stdout: &str) -> bool {
    let trimmed = stdout.trim();
    if trimmed.is_empty() {
        return false;
    }
    serde_json::from_str::<serde_json::Value>(trimmed)
        .ok()
        .and_then(|v| v.get("ok").and_then(|b| b.as_bool()))
        .unwrap_or(false)
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ffi::OsStr;
    use std::io::Read as _;
    use std::os::windows::ffi::OsStrExt;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteTreeW, RegDeleteValueW, RegOpenKeyExW,
        RegQueryValueExW, RegSetValueExW, HKEY, HKEY_CLASSES_ROOT, HKEY_CURRENT_USER, KEY_READ,
        KEY_WRITE, REG_EXPAND_SZ, REG_OPTION_NON_VOLATILE, REG_SZ, REG_VALUE_TYPE,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK, VK_VOLUME_DOWN,
        VK_VOLUME_MUTE, VK_VOLUME_UP,
    };
    use windows::Win32::UI::Shell::{
        ILCreateFromPathW, ILFree, SHEmptyRecycleBinW, SHFileOperationW,
        SHOpenFolderAndSelectItems, SHQueryRecycleBinW, ShellExecuteW, FOF_ALLOWUNDO,
        FOF_NOCONFIRMATION, FOF_NOERRORUI, FOF_SILENT, FO_DELETE, SHERB_NOCONFIRMATION,
        SHERB_NOPROGRESSUI, SHERB_NOSOUND, SHFILEOPSTRUCTW, SHQUERYRBINFO,
    };
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    const DETACHED_PROCESS: u32 = 0x00000008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x00000200;

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    struct ComStaGuard(bool);
    impl ComStaGuard {
        fn enter() -> Self {
            let ok = unsafe {
                CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE).is_ok()
            };
            Self(ok)
        }
    }
    impl Drop for ComStaGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    fn shell_execute_path(file: &str, params: Option<&str>, dir_ptr: PCWSTR, verb: Option<&str>) -> isize {
        let wide_file = HSTRING::from(file);
        let wide_params = params.map(HSTRING::from);
        let wide_verb = verb.map(HSTRING::from);
        let verb_ptr = wide_verb
            .as_ref()
            .map(|v| PCWSTR(v.as_ptr()))
            .unwrap_or(PCWSTR::null());
        let params_ptr = wide_params
            .as_ref()
            .map(|p| PCWSTR(p.as_ptr()))
            .unwrap_or(PCWSTR::null());
        unsafe {
            ShellExecuteW(
                None,
                verb_ptr,
                PCWSTR(wide_file.as_ptr()),
                params_ptr,
                dir_ptr,
                SW_SHOWNORMAL,
            )
            .0 as isize
        }
    }

    pub fn open_target(target: &str) -> BasicResult {
        open_target_with_args(target, None)
    }

    pub fn open_target_with_args(target: &str, args: Option<&str>) -> BasicResult {
        let _com = ComStaGuard::enter();
        let trimmed = target.trim();
        let clean_args = args
            .map(|a| a.chars().filter(|c| !c.is_control()).collect::<String>())
            .map(|a| a.trim().chars().take(1024).collect::<String>())
            .filter(|a| !a.is_empty());
        if trimmed.is_empty() {
            return BasicResult {
                ok: false,
                message: Some("没有设置打开目标".into()),
                count: None,
                canceled: None,
            };
        }
        if let Some(app_id) = trimmed.strip_prefix("apps-folder:") {
            if app_id.is_empty() || app_id.len() > 2048 || app_id.chars().any(|c| c.is_control()) {
                return BasicResult {
                    ok: false,
                    message: Some("无法启动这个 Windows 应用，请刷新应用列表后重试".into()),
                    count: None,
                    canceled: None,
                };
            }
            if let Some(expanded_path) = crate::win_apps::expand_known_folder_guid_path(app_id) {
                if Path::new(&expanded_path).exists() {
                    return open_target(&expanded_path);
                }
            }
            let shell_uri = format!("shell:AppsFolder\\{app_id}");
            if shell_execute_path(&shell_uri, None, PCWSTR::null(), None) > 32
                || shell_execute_path(&shell_uri, None, PCWSTR::null(), Some("open")) > 32
            {
                return BasicResult { ok: true, message: None, count: None, canceled: None };
            }
            let status = Command::new("explorer.exe")
                .arg(&shell_uri)
                .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
                .spawn();
            return match status {
                Ok(_) => BasicResult { ok: true, message: None, count: None, canceled: None },
                Err(e) => BasicResult { ok: false, message: Some(e.to_string()), count: None, canceled: None },
            };
        }

        let sys_root = std::env::var("SystemRoot")
            .or_else(|_| std::env::var("WINDIR"))
            .ok();
        let candidate = resolve_known_system_tool_path(trimmed, sys_root.as_deref());
        let effective = if candidate != trimmed && Path::new(&candidate).exists() {
            candidate
        } else {
            expand_windows_env_vars(trimmed)
        };
        let lower = effective.to_ascii_lowercase();
        let wide_dir = if lower.ends_with(".exe") || lower.ends_with(".com") {
            Path::new(&effective)
                .parent()
                .filter(|p| p.is_dir())
                .map(|p| HSTRING::from(p.as_os_str()))
        } else {
            None
        };
        let dir_ptr = wide_dir
            .as_ref()
            .map(|d| PCWSTR(d.as_ptr()))
            .unwrap_or(PCWSTR::null());

        let arg_ref = clean_args.as_deref();
        if arg_ref.is_none() && Path::new(&effective).is_dir() {
            let norm_dir = normalize_windows_reveal_path(&effective);
            if let Some(handler) = detect_custom_folder_handler() {
                if open_folder_via_custom_handler(&norm_dir, &handler) {
                    return BasicResult { ok: true, message: None, count: None, canceled: None };
                }
            }
        }
        let mut code = shell_execute_path(&effective, arg_ref, dir_ptr, None);
        if code <= 32 {
            code = shell_execute_path(&effective, arg_ref, dir_ptr, Some("open"));
        }
        if code <= 32 && supports_uac_runas_fallback(&effective) {
            code = shell_execute_path(&effective, arg_ref, dir_ptr, Some("runas"));
        }
        if code > 32 {
            BasicResult { ok: true, message: None, count: None, canceled: None }
        } else if code == 5 {
            BasicResult {
                ok: false,
                message: Some("启动被取消或需要管理员权限".into()),
                count: None,
                canceled: Some(true),
            }
        } else {
            BasicResult {
                ok: false,
                message: Some("暂时无法打开这个位置".into()),
                count: None,
                canceled: None,
            }
        }
    }

    /// Launches a local executable / shortcut explicitly with the Win32 `"runas"` UAC elevation verb.
    pub fn open_target_elevated(target: &str, args: Option<&str>) -> BasicResult {
        let _com = ComStaGuard::enter();
        let trimmed = target.trim();
        let clean_args = args
            .map(|a| a.chars().filter(|c| !c.is_control()).collect::<String>())
            .map(|a| a.trim().chars().take(1024).collect::<String>())
            .filter(|a| !a.is_empty());
        if trimmed.is_empty() || trimmed.len() > 2048 || trimmed.chars().any(|c| c.is_control()) {
            return BasicResult {
                ok: false,
                message: Some("无效的启动目标".into()),
                count: None,
                canceled: None,
            };
        }
        let low_raw = trimmed.to_ascii_lowercase();
        if low_raw.starts_with("apps-folder:")
            || low_raw.starts_with("http://")
            || low_raw.starts_with("https://")
            || low_raw.starts_with("ms-settings:")
        {
            return BasicResult {
                ok: false,
                message: Some("网址、设置页或 UWP 商店应用不支持管理员提权启动".into()),
                count: None,
                canceled: None,
            };
        }
        let sys_root = std::env::var("SystemRoot")
            .or_else(|_| std::env::var("WINDIR"))
            .ok();
        let candidate = resolve_known_system_tool_path(trimmed, sys_root.as_deref());
        let effective = if candidate != trimmed && Path::new(&candidate).exists() {
            candidate
        } else {
            expand_windows_env_vars(trimmed)
        };
        let wide_dir = Path::new(&effective)
            .parent()
            .filter(|p| p.is_dir())
            .map(|p| HSTRING::from(p.as_os_str()));
        let dir_ptr = wide_dir
            .as_ref()
            .map(|d| PCWSTR(d.as_ptr()))
            .unwrap_or(PCWSTR::null());
        let code = shell_execute_path(&effective, clean_args.as_deref(), dir_ptr, Some("runas"));
        if code > 32 {
            BasicResult {
                ok: true,
                message: Some("已请求以管理员身份启动".into()),
                count: None,
                canceled: None,
            }
        } else if code == 5 || code == 1223 {
            BasicResult {
                ok: false,
                message: Some("已取消管理员提权授权".into()),
                count: None,
                canceled: Some(true),
            }
        } else {
            BasicResult {
                ok: false,
                message: Some("无法以管理员身份启动该目标".into()),
                count: None,
                canceled: None,
            }
        }
    }

    pub fn open_target_with(target: &str, files: &[String]) -> BasicResult {
        let _com = ComStaGuard::enter();
        let clean_files: Vec<String> = files
            .iter()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty() && !s.chars().any(|c| c.is_control()))
            .take(50)
            .collect();
        if clean_files.is_empty() {
            return BasicResult {
                ok: false,
                message: Some("没有可打开的本地文件".into()),
                count: None,
                canceled: None,
            };
        }
        let trimmed = target.trim();
        let (exe, cwd) = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
            match crate::win_windows::resolve_lnk_details(trimmed) {
                Some((t, _, wd)) if t.to_ascii_lowercase().ends_with(".exe") => (t, wd),
                _ => {
                    return BasicResult {
                        ok: false,
                        message: Some("仅支持拖放到可执行程序图标打开".into()),
                        count: None,
                        canceled: None,
                    };
                }
            }
        } else {
            (expand_windows_env_vars(trimmed), String::new())
        };
        let mut cmd = Command::new(&exe);
        cmd.args(&clean_files)
            .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
        if !cwd.is_empty() && Path::new(&cwd).is_dir() {
            cmd.current_dir(&cwd);
        }
        match cmd.spawn() {
            Ok(_) => BasicResult {
                ok: true,
                message: None,
                count: Some(clean_files.len()),
                canceled: None,
            },
            Err(e) if e.raw_os_error() == Some(740) => {
                let joined_args = clean_files
                    .iter()
                    .map(|p| format!("\"{}\"", p.replace('"', "")))
                    .collect::<Vec<_>>()
                    .join(" ");
                let wide_dir = if !cwd.is_empty() && Path::new(&cwd).is_dir() {
                    Some(HSTRING::from(cwd))
                } else {
                    None
                };
                let dir_ptr = wide_dir
                    .as_ref()
                    .map(|d| PCWSTR(d.as_ptr()))
                    .unwrap_or(PCWSTR::null());
                if shell_execute_path(&exe, Some(&joined_args), dir_ptr, Some("runas")) > 32 {
                    BasicResult {
                        ok: true,
                        message: None,
                        count: Some(clean_files.len()),
                        canceled: None,
                    }
                } else {
                    BasicResult {
                        ok: false,
                        message: Some("启动需要管理员权限或已取消".into()),
                        count: None,
                        canceled: Some(true),
                    }
                }
            }
            Err(e) => BasicResult {
                ok: false,
                message: Some(format!("无法使用该程序打开文件：{e}")),
                count: None,
                canceled: None,
            },
        }
    }

    struct CustomFolderHandler {
        kind: CustomFolderHandlerKind,
        exe_path: Option<String>,
        verb: Option<String>,
    }

    fn read_registry_string(root: HKEY, subkey: &str, value_name: Option<&str>) -> Option<String> {
        let subkey_w = to_wide(subkey);
        let name_w = value_name.map(to_wide);
        let name_ptr = name_w
            .as_ref()
            .map(|v| PCWSTR(v.as_ptr()))
            .unwrap_or(PCWSTR::null());
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(root, PCWSTR(subkey_w.as_ptr()), 0, KEY_READ, &mut hkey).is_err() {
                return None;
            }
            let mut val_type = REG_VALUE_TYPE(0);
            let mut cb_data = 0u32;
            let query_len = RegQueryValueExW(
                hkey,
                name_ptr,
                None,
                Some(&mut val_type),
                None,
                Some(&mut cb_data),
            );
            if query_len.is_err()
                || (val_type != REG_SZ && val_type != REG_EXPAND_SZ)
                || cb_data > 32_768
            {
                let _ = RegCloseKey(hkey);
                return None;
            }
            if cb_data == 0 {
                let _ = RegCloseKey(hkey);
                return Some(String::new());
            }
            let mut buf = vec![0u16; (cb_data as usize).div_ceil(2)];
            let mut actual_bytes = (buf.len() * 2) as u32;
            let ok = RegQueryValueExW(
                hkey,
                name_ptr,
                None,
                Some(&mut val_type),
                Some(buf.as_mut_ptr() as *mut u8),
                Some(&mut actual_bytes),
            )
            .is_ok();
            let _ = RegCloseKey(hkey);
            if !ok {
                return None;
            }
            let wchar_len = ((actual_bytes as usize) / 2).min(buf.len());
            let mut end = wchar_len;
            while end > 0 && buf[end - 1] == 0 {
                end -= 1;
            }
            let raw = String::from_utf16_lossy(&buf[..end]).trim().to_string();
            if val_type == REG_EXPAND_SZ {
                Some(expand_windows_env_vars(&raw))
            } else {
                Some(raw)
            }
        }
    }

    fn resolve_clsid_server_command(clsid: &str) -> Option<String> {
        let trimmed = clsid.trim();
        if trimmed.is_empty() {
            return None;
        }
        let candidates = [
            (HKEY_CURRENT_USER, format!("Software\\Classes\\CLSID\\{trimmed}\\LocalServer32")),
            (HKEY_CURRENT_USER, format!("Software\\Classes\\CLSID\\{trimmed}\\InprocServer32")),
            (HKEY_CLASSES_ROOT, format!("CLSID\\{trimmed}\\LocalServer32")),
            (HKEY_CLASSES_ROOT, format!("CLSID\\{trimmed}\\InprocServer32")),
        ];
        for (root, key) in candidates {
            if let Some(val) = read_registry_string(root, &key, None) {
                if !val.trim().is_empty() {
                    return Some(val);
                }
            }
        }
        None
    }

    fn probe_folder_verb_handler(
        root: HKEY,
        command_key: &str,
        verb: Option<String>,
    ) -> Option<CustomFolderHandler> {
        let command_raw = read_registry_string(root, command_key, None);
        let delegate_clsid = read_registry_string(root, command_key, Some("DelegateExecute"));
        if command_raw.is_none() && delegate_clsid.is_none() {
            return None;
        }
        let clsid_server = delegate_clsid
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty() && !s.eq_ignore_ascii_case(EXPLORER_DELEGATE_EXECUTE_CLSID))
            .and_then(resolve_clsid_server_command);
        let (kind, exe_path) = classify_folder_handler(
            command_raw.as_deref(),
            delegate_clsid.as_deref(),
            clsid_server.as_deref(),
        )?;
        Some(CustomFolderHandler {
            kind,
            exe_path,
            verb,
        })
    }

    /// Detects whether the user has configured a third-party default file manager
    /// (e.g. Arke, Files, OneCommander, Directory Opus, XYplorer, Total Commander)
    /// via Windows Registry folder/directory shell verbs.
    fn detect_custom_folder_handler() -> Option<CustomFolderHandler> {
        // 1) Check custom default verbs explicitly assigned on HKCU Directory\shell or Folder\shell.
        for (shell_key, base_prefix) in [
            ("Software\\Classes\\Directory\\shell", "Software\\Classes\\Directory\\shell"),
            ("Software\\Classes\\Folder\\shell", "Software\\Classes\\Folder\\shell"),
        ] {
            if let Some(default_verb) = read_registry_string(HKEY_CURRENT_USER, shell_key, None) {
                let v = default_verb.trim();
                if !v.is_empty()
                    && !v.eq_ignore_ascii_case("none")
                    && !v.eq_ignore_ascii_case("open")
                    && !v.eq_ignore_ascii_case("explore")
                    && !v.eq_ignore_ascii_case("opennewwindow")
                {
                    let cmd_key = format!("{base_prefix}\\{v}\\command");
                    if let Some(h) =
                        probe_folder_verb_handler(HKEY_CURRENT_USER, &cmd_key, Some(v.to_string()))
                    {
                        return Some(h);
                    }
                }
            }
        }

        // 2) Standard precedence order across HKCU and HKCR folder/directory open verbs.
        let probes: &[(HKEY, &str, Option<&str>)] = &[
            (HKEY_CURRENT_USER, "Software\\Classes\\Directory\\shell\\open\\command", None),
            (HKEY_CURRENT_USER, "Software\\Classes\\Folder\\shell\\open\\command", None),
            (
                HKEY_CURRENT_USER,
                "Software\\Classes\\Folder\\shell\\opennewwindow\\command",
                Some("opennewwindow"),
            ),
            (HKEY_CURRENT_USER, "Software\\Classes\\Folder\\shell\\explore\\command", Some("explore")),
            (HKEY_CLASSES_ROOT, "Directory\\shell\\open\\command", None),
            (HKEY_CLASSES_ROOT, "Folder\\shell\\open\\command", None),
        ];
        for (root, key, verb) in probes {
            if let Some(h) = probe_folder_verb_handler(*root, key, verb.map(str::to_string)) {
                return Some(h);
            }
        }
        None
    }

    fn is_process_running_by_name(exe_name: &str) -> bool {
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return false;
            };
            let mut pe = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut found = false;
            if Process32FirstW(snap, &mut pe).is_ok() {
                loop {
                    let len = pe
                        .szExeFile
                        .iter()
                        .position(|&c| c == 0)
                        .unwrap_or(pe.szExeFile.len());
                    let name = String::from_utf16_lossy(&pe.szExeFile[..len]);
                    if name.eq_ignore_ascii_case(exe_name) {
                        found = true;
                        break;
                    }
                    if Process32NextW(snap, &mut pe).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
            found
        }
    }

    fn try_reveal_via_arke_api(exe: &str, folder: &str, select_item: Option<&str>) -> bool {
        let payload = build_arke_open_api_payload(folder, select_item);
        let Ok(mut child) = Command::new(exe)
            .args(["--api", &payload])
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::piped())
            .stderr(std::process::Stdio::null())
            .spawn()
        else {
            return false;
        };
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(800);
        loop {
            match child.try_wait() {
                Ok(Some(status)) => {
                    if !status.success() {
                        return false;
                    }
                    let mut out = String::new();
                    if let Some(mut stdout) = child.stdout.take() {
                        let _ = stdout.read_to_string(&mut out);
                    }
                    return arke_api_response_succeeded(&out);
                }
                Ok(None) => {
                    if std::time::Instant::now() >= deadline {
                        let _ = child.kill();
                        let _ = child.wait();
                        return false;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(20));
                }
                Err(_) => {
                    let _ = child.kill();
                    let _ = child.wait();
                    return false;
                }
            }
        }
    }

    fn open_folder_via_custom_handler(folder: &str, handler: &CustomFolderHandler) -> bool {
        if let Some(ref verb) = handler.verb {
            if shell_execute_path(folder, None, PCWSTR::null(), Some(verb)) > 32 {
                return true;
            }
        }
        if shell_execute_path(folder, None, PCWSTR::null(), None) > 32 {
            return true;
        }
        if shell_execute_path(folder, None, PCWSTR::null(), Some("open")) > 32 {
            return true;
        }
        if let Some(ref exe) = handler.exe_path {
            if exe.to_ascii_lowercase().ends_with(".exe") && Path::new(exe).is_file() {
                if Command::new(exe)
                    .arg(folder)
                    .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
                    .spawn()
                    .is_ok()
                {
                    return true;
                }
            }
        }
        false
    }

    fn reveal_via_shell_api(resolved: &str) -> bool {
        let wide = HSTRING::from(resolved);
        let pidl = unsafe { ILCreateFromPathW(PCWSTR(wide.as_ptr())) };
        if pidl.is_null() {
            return false;
        }
        let res = unsafe { SHOpenFolderAndSelectItems(pidl, None, 0) };
        unsafe { ILFree(Some(pidl as *const _)) };
        res.is_ok()
    }

    fn resolve_arke_exe(handler_exe: Option<&str>) -> Option<String> {
        let p = handler_exe?.trim();
        if p.is_empty() {
            return None;
        }
        if p.to_ascii_lowercase().ends_with(".exe") && Path::new(p).is_file() {
            return Some(p.to_string());
        }
        let sibling = Path::new(p).parent()?.join("arke.exe");
        if sibling.is_file() {
            return Some(sibling.to_string_lossy().to_string());
        }
        None
    }

    pub fn reveal_target(target: &str) -> BasicResult {
        let _com = ComStaGuard::enter();
        let trimmed = target.trim();
        let expanded = expand_windows_env_vars(trimmed);
        let resolved_raw = if expanded.to_ascii_lowercase().ends_with(".lnk") {
            crate::win_windows::resolve_lnk_details(&expanded)
                .map(|(t, _, _)| t)
                .filter(|t| Path::new(t).exists())
                .unwrap_or(expanded)
        } else {
            expanded
        };
        let resolved = normalize_windows_reveal_path(&resolved_raw);
        if resolved.is_empty() || !Path::new(&resolved).exists() {
            return BasicResult {
                ok: false,
                message: Some("找不到该文件或文件夹，可能已被移动或删除".into()),
                count: None,
                canceled: None,
            };
        }

        let is_dir = Path::new(&resolved).is_dir();
        let (parent_dir, item_name) = split_windows_parent_and_name(&resolved);
        let folder_for_shell_open = if is_dir {
            resolved.clone()
        } else {
            parent_dir.clone()
        };

        if let Some(handler) = detect_custom_folder_handler() {
            match handler.kind {
                CustomFolderHandlerKind::Arke => {
                    // When Arke is already running, use its official JSON `--api` IPC to focus
                    // the window, navigate to the exact parent folder, AND highlight the target item.
                    if let Some(exe) = resolve_arke_exe(handler.exe_path.as_deref()) {
                        if is_process_running_by_name("arke.exe")
                            && try_reveal_via_arke_api(&exe, &parent_dir, item_name.as_deref())
                        {
                            return BasicResult { ok: true, message: None, count: None, canceled: None };
                        }
                    }
                    // Cold start or `--api` unavailable: open the exact target folder directly
                    // via the registered folder handler (never spawning native explorer.exe).
                    if open_folder_via_custom_handler(&folder_for_shell_open, &handler) {
                        return BasicResult { ok: true, message: None, count: None, canceled: None };
                    }
                }
                CustomFolderHandlerKind::GenericThirdParty => {
                    if open_folder_via_custom_handler(&folder_for_shell_open, &handler) {
                        return BasicResult { ok: true, message: None, count: None, canceled: None };
                    }
                }
                CustomFolderHandlerKind::DirectoryOpus => {
                    // Directory Opus hooks SHOpenFolderAndSelectItems cleanly with item selection.
                    if reveal_via_shell_api(&resolved) {
                        return BasicResult { ok: true, message: None, count: None, canceled: None };
                    }
                    if open_folder_via_custom_handler(&folder_for_shell_open, &handler) {
                        return BasicResult { ok: true, message: None, count: None, canceled: None };
                    }
                }
            }
        }

        // Default native Windows Explorer path:
        // 1) Official SHOpenFolderAndSelectItems (reuses existing Explorer window, handles spaces/Unicode, selects item).
        if reveal_via_shell_api(&resolved) {
            return BasicResult { ok: true, message: None, count: None, canceled: None };
        }

        // 2) Last-resort explorer.exe fallback using raw_arg so `/select,"<path>"` works with spaces/commas.
        match Command::new("explorer.exe")
            .raw_arg(format_explorer_select_raw_arg(&resolved))
            .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
            .spawn()
        {
            Ok(_) => BasicResult { ok: true, message: None, count: None, canceled: None },
            Err(e) => BasicResult { ok: false, message: Some(e.to_string()), count: None, canceled: None },
        }
    }

    pub fn open_recycle_bin() -> BasicResult {
        match Command::new("explorer.exe")
            .arg("shell:RecycleBinFolder")
            .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
            .spawn()
        {
            Ok(_) => BasicResult { ok: true, message: None, count: None, canceled: None },
            Err(e) => BasicResult { ok: false, message: Some(e.to_string()), count: None, canceled: None },
        }
    }

    pub fn trash_files(paths: &[String], user_data_dir: &str) -> TrashResult {
        let mut protected = vec![user_data_dir.to_string()];
        for env_key in ["ProgramFiles", "ProgramFiles(x86)", "USERPROFILE", "SystemRoot"] {
            if let Ok(v) = std::env::var(env_key) {
                protected.push(v);
            }
        }
        for d in crate::win_apps::desktop_roots() {
            protected.push(d.to_string_lossy().to_string());
        }
        let mut trashed = 0usize;
        let mut skipped = 0usize;
        let mut failed = 0usize;
        for raw in paths.iter().take(50) {
            let clean = raw.trim();
            if clean.is_empty() {
                continue;
            }
            if is_protected_trash_path(clean, &protected) {
                skipped += 1;
                continue;
            }
            let from: Vec<u16> = OsStr::new(clean)
                .encode_wide()
                .chain([0u16, 0u16])
                .collect();
            let mut op = SHFILEOPSTRUCTW {
                wFunc: FO_DELETE,
                pFrom: PCWSTR(from.as_ptr()),
                fFlags: (FOF_ALLOWUNDO.0 | FOF_NOCONFIRMATION.0 | FOF_SILENT.0 | FOF_NOERRORUI.0) as u16,
                ..Default::default()
            };
            let rc = unsafe { SHFileOperationW(&mut op) };
            if rc == 0 && !op.fAnyOperationsAborted.as_bool() {
                trashed += 1;
            } else {
                failed += 1;
            }
        }
        if trashed == 0 && skipped > 0 && failed == 0 {
            return TrashResult {
                ok: false,
                trashed,
                skipped,
                failed,
                message: Some("为避免误删，系统目录、桌面根目录或盘符根目录不能拖入回收站".into()),
            };
        }
        if trashed == 0 {
            return TrashResult {
                ok: false,
                trashed,
                skipped,
                failed,
                message: Some("无法移入回收站，请检查文件权限或是否被占用".into()),
            };
        }
        TrashResult { ok: true, trashed, skipped, failed, message: None }
    }

    pub fn empty_recycle_bin_confirmed() -> BasicResult {
        let hr = unsafe {
            SHEmptyRecycleBinW(
                None,
                None,
                SHERB_NOCONFIRMATION | SHERB_NOPROGRESSUI | SHERB_NOSOUND,
            )
        };
        if hr.is_ok() {
            BasicResult { ok: true, message: None, count: None, canceled: None }
        } else {
            BasicResult {
                ok: false,
                message: Some("清空回收站失败（回收站可能已为空）".into()),
                count: None,
                canceled: None,
            }
        }
    }

    pub fn query_recycle_bin() -> RecycleBinInfo {
        unsafe {
            let mut info = SHQUERYRBINFO {
                cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
                ..Default::default()
            };
            if SHQueryRecycleBinW(PCWSTR::null(), &mut info).is_ok() {
                RecycleBinInfo {
                    items: info.i64NumItems.max(0) as u64,
                    bytes: info.i64Size.max(0) as u64,
                    supported: true,
                }
            } else {
                RecycleBinInfo {
                    items: 0,
                    bytes: 0,
                    supported: true,
                }
            }
        }
    }

    pub fn get_battery() -> Option<BatteryState> {
        unsafe {
            let mut st = SYSTEM_POWER_STATUS::default();
            if GetSystemPowerStatus(&mut st).is_err() {
                return None;
            }
            if st.BatteryFlag == 128 || st.BatteryLifePercent == 255 {
                return None;
            }
            Some(BatteryState {
                level: st.BatteryLifePercent.min(100),
                charging: st.ACLineStatus == 1 || (st.BatteryFlag & 8) != 0,
            })
        }
    }

    const AUTOSTART_TASK_NAME: &str = "LumeDockAutoStart";

    fn run_schtasks(args: &[&str]) -> bool {
        Command::new("schtasks.exe")
            .args(args)
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }

    fn set_run_registry_entry(enabled: bool, exe_quoted: &str) -> bool {
        let subkey = to_wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let name = to_wide("Lume Dock");
        unsafe {
            let mut hkey = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                None,
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hkey,
                None,
            )
            .is_err()
            {
                return false;
            }
            let ok = if enabled {
                let val = to_wide(exe_quoted);
                let bytes = std::slice::from_raw_parts(val.as_ptr() as *const u8, val.len() * 2);
                RegSetValueExW(hkey, PCWSTR(name.as_ptr()), 0, REG_SZ, Some(bytes)).is_ok()
            } else {
                let _ = RegDeleteValueW(hkey, PCWSTR(name.as_ptr()));
                true
            };
            let _ = RegCloseKey(hkey);
            ok
        }
    }

    /// Configures instant login autostart via a zero-delay Windows Task Scheduler
    /// ONLOGON task (non-elevated `/RL LIMITED`, bypassing Windows' 5-10s `Run` startup
    /// delay throttle). Automatically falls back to `HKCU\...\Run` if Task Scheduler is
    /// restricted, and clears both entries when disabled.
    pub fn set_login_item(enabled: bool) -> bool {
        let exe_quoted = std::env::current_exe()
            .map(|p| format!("\"{}\"", p.to_string_lossy()))
            .unwrap_or_default();
        if enabled {
            if exe_quoted.is_empty() {
                return false;
            }
            let task_ok = run_schtasks(&[
                "/Create",
                "/TN",
                AUTOSTART_TASK_NAME,
                "/SC",
                "ONLOGON",
                "/RL",
                "LIMITED",
                "/F",
                "/TR",
                &exe_quoted,
            ]);
            if task_ok {
                // Remove legacy Run key so Windows does not launch twice.
                let _ = set_run_registry_entry(false, "");
                return true;
            }
            // Fallback to HKCU\Run if Task Scheduler is disabled by policy.
            set_run_registry_entry(true, &exe_quoted)
        } else {
            let _ = run_schtasks(&["/Delete", "/TN", AUTOSTART_TASK_NAME, "/F"]);
            let _ = set_run_registry_entry(false, "");
            false
        }
    }

    pub fn desktop_integration_enabled() -> bool {
        let subkey = to_wide("Software\\Classes\\lnkfile\\shell\\LumeDockAdd");
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_ok()
            {
                let mut size = 0u32;
                let has = RegQueryValueExW(hkey, None, None, None, None, Some(&mut size))
                    .is_ok();
                let _ = RegCloseKey(hkey);
                return has;
            }
        }
        false
    }

    pub fn set_desktop_integration(enabled: bool) -> BasicResult {
        let classes = ["lnkfile", "InternetShortcut"];
        let exe = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        for cls in classes {
            let base = format!("Software\\Classes\\{cls}\\shell\\LumeDockAdd");
            let base_w = to_wide(&base);
            unsafe {
                if !enabled {
                    let _ = RegDeleteTreeW(HKEY_CURRENT_USER, PCWSTR(base_w.as_ptr()));
                    continue;
                }
                let mut hkey = HKEY::default();
                if RegCreateKeyExW(
                    HKEY_CURRENT_USER,
                    PCWSTR(base_w.as_ptr()),
                    0,
                    None,
                    REG_OPTION_NON_VOLATILE,
                    KEY_WRITE,
                    None,
                    &mut hkey,
                    None,
                )
                .is_err()
                {
                    return BasicResult {
                        ok: false,
                        message: Some("无法写入桌面右键菜单注册表".into()),
                        count: None,
                        canceled: None,
                    };
                }
                let label = to_wide("加入 Lume Dock");
                let label_bytes =
                    std::slice::from_raw_parts(label.as_ptr() as *const u8, label.len() * 2);
                let _ = RegSetValueExW(hkey, None, 0, REG_SZ, Some(label_bytes));
                let icon_name = to_wide("Icon");
                let icon_val = to_wide(&format!("\"{exe}\",0"));
                let icon_bytes =
                    std::slice::from_raw_parts(icon_val.as_ptr() as *const u8, icon_val.len() * 2);
                let _ = RegSetValueExW(hkey, PCWSTR(icon_name.as_ptr()), 0, REG_SZ, Some(icon_bytes));
                let _ = RegCloseKey(hkey);

                let cmd_path = to_wide(&format!("{base}\\command"));
                let mut cmd_key = HKEY::default();
                if RegCreateKeyExW(
                    HKEY_CURRENT_USER,
                    PCWSTR(cmd_path.as_ptr()),
                    0,
                    None,
                    REG_OPTION_NON_VOLATILE,
                    KEY_WRITE,
                    None,
                    &mut cmd_key,
                    None,
                )
                .is_ok()
                {
                    let cmd = to_wide(&format!("\"{exe}\" --import \"%1\""));
                    let cmd_bytes =
                        std::slice::from_raw_parts(cmd.as_ptr() as *const u8, cmd.len() * 2);
                    let _ = RegSetValueExW(cmd_key, None, 0, REG_SZ, Some(cmd_bytes));
                    let _ = RegCloseKey(cmd_key);
                }
            }
        }
        BasicResult { ok: true, message: None, count: None, canceled: None }
    }

    fn read_smtc_session_state(
        session: &windows::Media::Control::GlobalSystemMediaTransportControlsSession,
    ) -> MediaState {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus;
        let status = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|i| i.PlaybackStatus().ok())
            .map(|s| match s {
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => "Playing",
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => "Paused",
                _ => "Idle",
            })
            .unwrap_or("Idle")
            .to_string();
        if status != "Playing" && status != "Paused" {
            return MediaState {
                available: true,
                active: false,
                title: String::new(),
                artist: String::new(),
                status,
                thumbnail: None,
                position_ms: 0,
                duration_ms: 0,
                sampled_at_ms: 0,
            };
        }
        let (title, artist, thumbnail) = session
            .TryGetMediaPropertiesAsync()
            .ok()
            .and_then(|p| p.get().ok())
            .map(|props| {
                let t = props.Title().map(|s| s.to_string()).unwrap_or_default();
                let a = props.Artist().map(|s| s.to_string()).unwrap_or_default();
                let clean_t = crate::win_windows::clean_title(&t, 96);
                let clean_a = crate::win_windows::clean_title(&a, 64);
                let thumb = if !clean_t.is_empty() {
                    read_cached_smtc_thumbnail(&clean_t, &clean_a, &props)
                } else {
                    None
                };
                (clean_t, clean_a, thumb)
            })
            .unwrap_or((String::new(), String::new(), None));
        let (position_ms, duration_ms, last_updated_ms) = session
            .GetTimelineProperties()
            .ok()
            .map(|tl| {
                let pos = tl
                    .Position()
                    .map(|ts| (ts.Duration.max(0) / 10_000) as u64)
                    .unwrap_or(0);
                let end = tl
                    .EndTime()
                    .map(|ts| (ts.Duration.max(0) / 10_000) as u64)
                    .unwrap_or(0);
                let updated = tl
                    .LastUpdatedTime()
                    .ok()
                    .and_then(|dt| super::winrt_datetime_to_unix_ms(dt.UniversalTime));
                (pos, end, updated)
            })
            .unwrap_or((0, 0, None));
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let sampled_at_ms = if status == "Playing" {
            // Prefer exact SMTC LastUpdatedTime (stable across polls -> zero IPC spam + accurate
            // continuous lyric sync even for players that only report Position on start/seek).
            if let Some(ts) = last_updated_ms.filter(|&t| {
                now_ms == 0 || t.abs_diff(now_ms) <= 6 * 3_600_000
            }) {
                ts
            } else {
                // Fallback for legacy players that omit LastUpdatedTime: anchor once per (track, position)
                // so steady polls keep the exact same timestamp and never spam MediaState broadcasts.
                use std::sync::{Mutex, OnceLock};
                static FALLBACK_ANCHOR: OnceLock<Mutex<(String, u64, u64)>> = OnceLock::new();
                let anchor_key = format!("{title}\u{1f}{artist}");
                let lock = FALLBACK_ANCHOR.get_or_init(|| Mutex::new((String::new(), 0, 0)));
                if let Ok(mut g) = lock.lock() {
                    if g.0 == anchor_key && g.1 == position_ms && g.2 > 0 {
                        g.2
                    } else {
                        *g = (anchor_key, position_ms, now_ms);
                        now_ms
                    }
                } else {
                    now_ms
                }
            }
        } else {
            0
        };
        let active = !title.is_empty();
        MediaState {
            available: true,
            active,
            title,
            artist,
            status,
            thumbnail,
            position_ms,
            duration_ms,
            sampled_at_ms,
        }
    }

    fn read_cached_smtc_thumbnail(
        title: &str,
        artist: &str,
        props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
    ) -> Option<String> {
        use std::sync::{Mutex, OnceLock};
        use windows::Storage::Streams::DataReader;

        static THUMB_CACHE: OnceLock<Mutex<(String, Option<String>)>> = OnceLock::new();
        let key = format!("{title}\u{1f}{artist}");
        let cache = THUMB_CACHE.get_or_init(|| Mutex::new((String::new(), None)));
        if let Ok(guard) = cache.lock() {
            if guard.0 == key {
                return guard.1.clone();
            }
        }
        let decoded = (|| -> Option<String> {
            let thumb_ref = props.Thumbnail().ok()?;
            let stream = thumb_ref.OpenReadAsync().ok()?.get().ok()?;
            let size = stream.Size().ok()?;
            if size == 0 || size > 4 * 1024 * 1024 {
                return None;
            }
            let input = stream.GetInputStreamAt(0).ok()?;
            let reader = DataReader::CreateDataReader(&input).ok()?;
            let loaded = reader.LoadAsync(size as u32).ok()?.get().ok()?;
            if loaded == 0 {
                return None;
            }
            let mut buf = vec![0u8; loaded as usize];
            reader.ReadBytes(&mut buf).ok()?;
            encode_media_thumbnail_png(&buf)
        })();
        if let Ok(mut guard) = cache.lock() {
            *guard = (key, decoded.clone());
        }
        decoded
    }

    fn pick_best_smtc_session(
        mgr: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<(
        windows::Media::Control::GlobalSystemMediaTransportControlsSession,
        MediaState,
    )> {
        let mut best_paused: Option<(
            windows::Media::Control::GlobalSystemMediaTransportControlsSession,
            MediaState,
        )> = None;
        if let Ok(sessions) = mgr.GetSessions() {
            let count = sessions.Size().unwrap_or(0).min(16);
            for i in 0..count {
                let Ok(session) = sessions.GetAt(i) else { continue };
                let st = read_smtc_session_state(&session);
                if st.active && st.status == "Playing" {
                    return Some((session, st));
                }
                if st.active && best_paused.is_none() {
                    best_paused = Some((session, st));
                }
            }
        }
        if let Ok(cur) = mgr.GetCurrentSession() {
            let st = read_smtc_session_state(&cur);
            if st.active {
                return Some((cur, st));
            }
        }
        best_paused
    }

    fn send_media_vk(vk: VIRTUAL_KEY) -> bool {
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    pub fn query_media_state() -> MediaState {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
        let smtc_available = if let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() {
            if let Ok(mgr) = op.get() {
                if let Some((_session, st)) = pick_best_smtc_session(&mgr) {
                    return st;
                }
                true
            } else {
                false
            }
        } else {
            false
        };

        // Zero-injection desktop music player fallback (NetEase Cloud Music, QQ Music, Kugou,
        // Soda Music, LX Music, Spotify, etc.) when SMTC is disabled or idle in the player.
        if let Some((exe_base, title, artist)) =
            crate::win_windows::find_music_player_window_track(std::process::id())
        {
            let audio = crate::win_desktop::list_audio_sessions();
            let is_playing = audio.sessions.iter().any(|s| {
                s.exe_name.eq_ignore_ascii_case(&exe_base)
                    && s.active
                    && !s.muted
                    && s.percent > 0
            });
            return MediaState {
                available: true,
                active: true,
                title,
                artist,
                status: if is_playing { "Playing" } else { "Paused" }.into(),
                thumbnail: None,
                position_ms: 0,
                duration_ms: 0,
                sampled_at_ms: 0,
            };
        }

        MediaState {
            available: smtc_available || true,
            ..Default::default()
        }
    }

    pub fn control_media(action: &str) -> BasicResult {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
        let fallback_vk = match action {
            "play-pause" => Some(VK_MEDIA_PLAY_PAUSE),
            "next" => Some(VK_MEDIA_NEXT_TRACK),
            "previous" => Some(VK_MEDIA_PREV_TRACK),
            _ => None,
        };
        let Some(vk) = fallback_vk else {
            return BasicResult {
                ok: false,
                message: Some("不支持的媒体操作".into()),
                count: None,
                canceled: None,
            };
        };

        if let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() {
            if let Ok(mgr) = op.get() {
                if let Some((session, _)) = pick_best_smtc_session(&mgr) {
                    let res = match action {
                        "play-pause" => session.TryTogglePlayPauseAsync().and_then(|o| o.get()),
                        "next" => session.TrySkipNextAsync().and_then(|o| o.get()),
                        "previous" => session.TrySkipPreviousAsync().and_then(|o| o.get()),
                        _ => Ok(false),
                    };
                    if res.unwrap_or(false) {
                        return BasicResult {
                            ok: true,
                            message: None,
                            count: None,
                            canceled: None,
                        };
                    }
                }
            }
        }

        // Seamless fallback to standard Windows hardware media keys so NetEase Cloud Music,
        // QQ Music, Kugou, etc. respond reliably even without SMTC enabled.
        if send_media_vk(vk) {
            BasicResult {
                ok: true,
                message: None,
                count: None,
                canceled: None,
            }
        } else {
            BasicResult {
                ok: false,
                message: Some("媒体播放器未响应控制命令".into()),
                count: None,
                canceled: None,
            }
        }
    }
    pub fn adjust_system_volume(delta: i32, mute: bool) -> BasicResult {
        let make_pair = |vk: VIRTUAL_KEY| -> [INPUT; 2] {
            [
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: vk,
                            wScan: 0,
                            dwFlags: Default::default(),
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
                INPUT {
                    r#type: INPUT_KEYBOARD,
                    Anonymous: INPUT_0 {
                        ki: KEYBDINPUT {
                            wVk: vk,
                            wScan: 0,
                            dwFlags: KEYEVENTF_KEYUP,
                            time: 0,
                            dwExtraInfo: 0,
                        },
                    },
                },
            ]
        };
        if mute {
            let inputs = make_pair(VK_VOLUME_MUTE);
            unsafe {
                let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
            }
            return BasicResult { ok: true, message: None, count: None, canceled: None };
        }
        let steps = delta.clamp(-5, 5);
        if steps == 0 {
            return BasicResult { ok: true, message: None, count: None, canceled: None };
        }
        let vk = if steps > 0 { VK_VOLUME_UP } else { VK_VOLUME_DOWN };
        let count = steps.unsigned_abs() as usize;
        for _ in 0..count {
            let inputs = make_pair(vk);
            unsafe {
                let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
            }
        }
        BasicResult { ok: true, message: None, count: Some(count), canceled: None }
    }
}

#[cfg(windows)]
pub use platform::{
    adjust_system_volume, control_media, desktop_integration_enabled, empty_recycle_bin_confirmed,
    get_battery, open_recycle_bin, open_target, open_target_elevated, open_target_with,
    open_target_with_args, query_media_state, query_recycle_bin, reveal_target,
    set_desktop_integration, set_login_item, trash_files,
};

#[cfg(not(windows))]
pub fn open_target(_target: &str) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn open_target_with_args(_target: &str, _args: Option<&str>) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn open_target_elevated(_target: &str, _args: Option<&str>) -> BasicResult {
    BasicResult { ok: false, message: Some("管理员提权启动仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn open_target_with(_target: &str, _files: &[String]) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn reveal_target(_target: &str) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn open_recycle_bin() -> BasicResult {
    BasicResult { ok: false, message: Some("回收站入口仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn trash_files(_paths: &[String], _user_data_dir: &str) -> TrashResult {
    TrashResult { ok: false, trashed: 0, skipped: 0, failed: 0, message: Some("仅支持 Windows".into()) }
}
#[cfg(not(windows))]
pub fn empty_recycle_bin_confirmed() -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn query_recycle_bin() -> RecycleBinInfo {
    RecycleBinInfo { items: 0, bytes: 0, supported: false }
}
#[cfg(not(windows))]
pub fn get_battery() -> Option<BatteryState> { None }
#[cfg(not(windows))]
pub fn set_login_item(_enabled: bool) -> bool { false }
#[cfg(not(windows))]
pub fn desktop_integration_enabled() -> bool { false }
#[cfg(not(windows))]
pub fn set_desktop_integration(_enabled: bool) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn query_media_state() -> MediaState { MediaState::default() }
#[cfg(not(windows))]
pub fn control_media(_action: &str) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}
#[cfg(not(windows))]
pub fn adjust_system_volume(_delta: i32, _mute: bool) -> BasicResult {
    BasicResult { ok: false, message: Some("仅支持 Windows".into()), count: None, canceled: None }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protected_trash_guard_blocks_roots_and_system_dirs() {
        let protected = vec![
            "C:\\Users\\Demo\\Desktop".into(),
            "C:\\Program Files".into(),
        ];
        assert!(is_protected_trash_path("C:\\", &protected));
        assert!(is_protected_trash_path("D:", &protected));
        assert!(is_protected_trash_path("C:\\Windows\\System32\\cmd.exe", &protected));
        assert!(is_protected_trash_path("C:\\Users\\Demo\\Desktop", &protected));
        assert!(!is_protected_trash_path("C:\\Users\\Demo\\Desktop\\temp.txt", &protected));
    }

    #[test]
    fn system_tool_and_uac_launch_helpers_resolve_taskmgr() {
        assert_eq!(
            resolve_known_system_tool_path("taskmgr.exe", Some("C:\\Windows")),
            "C:\\Windows\\System32\\taskmgr.exe"
        );
        assert_eq!(
            resolve_known_system_tool_path("taskmgr", Some("C:\\Windows\\")),
            "C:\\Windows\\System32\\taskmgr.exe"
        );
        assert_eq!(
            resolve_known_system_tool_path("C:\\Tools\\procexp64.exe", Some("C:\\Windows")),
            "C:\\Tools\\procexp64.exe"
        );
        assert!(supports_uac_runas_fallback("C:\\Windows\\System32\\taskmgr.exe"));
        assert!(supports_uac_runas_fallback("C:\\ProgramData\\Start Menu\\Task Manager.lnk"));
        assert!(supports_uac_runas_fallback("services.msc"));
        assert!(!supports_uac_runas_fallback("https://example.com"));
        assert!(!supports_uac_runas_fallback("ms-settings:display"));
    }

    #[test]
    fn media_thumbnail_encoder_crops_and_encodes_png_data_url() {
        let img = image::RgbaImage::from_pixel(160, 100, image::Rgba([56, 189, 248, 255]));
        let mut raw = Vec::new();
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::io::Cursor::new(&mut raw), image::ImageFormat::Png)
            .unwrap();
        let encoded = encode_media_thumbnail_png(&raw).unwrap();
        assert!(encoded.starts_with("data:image/png;base64,"));
        assert!(encode_media_thumbnail_png(&[]).is_none());
        assert!(encode_media_thumbnail_png(b"not-an-image").is_none());
    }

    #[test]
    fn winrt_datetime_converts_filetime_to_unix_ms() {
        // 2024-01-01T00:00:00Z = 1_704_067_200_000 ms
        let unix_ms: u64 = 1_704_067_200_000;
        let winrt_ticks: i64 = 116_444_736_000_000_000 + (unix_ms as i64) * 10_000;
        assert_eq!(winrt_datetime_to_unix_ms(winrt_ticks), Some(unix_ms));
        assert_eq!(winrt_datetime_to_unix_ms(0), None);
        assert_eq!(winrt_datetime_to_unix_ms(116_444_736_000_000_000), None);
    }

    #[test]
    fn reveal_path_and_explorer_select_quoting_handle_spaces_and_roots() {
        assert_eq!(
            normalize_windows_reveal_path("  \"C:/Users/Demo/My Docs/report.pdf\"  "),
            "C:\\Users\\Demo\\My Docs\\report.pdf"
        );
        assert_eq!(normalize_windows_reveal_path("C:\\"), "C:\\");
        assert_eq!(normalize_windows_reveal_path("D:"), "D:\\");
        assert_eq!(
            normalize_windows_reveal_path("D:\\Projects\\Lume\\"),
            "D:\\Projects\\Lume"
        );

        assert_eq!(
            split_windows_parent_and_name("C:\\Users\\Demo\\My Docs\\report.pdf"),
            ("C:\\Users\\Demo\\My Docs".into(), Some("report.pdf".into()))
        );
        assert_eq!(
            split_windows_parent_and_name("C:\\notes.txt"),
            ("C:\\".into(), Some("notes.txt".into()))
        );
        assert_eq!(split_windows_parent_and_name("C:\\"), ("C:\\".into(), None));
        assert_eq!(
            split_windows_parent_and_name("\\\\nas\\share\\work\\a.zip"),
            ("\\\\nas\\share\\work".into(), Some("a.zip".into()))
        );
        assert_eq!(
            split_windows_parent_and_name("\\\\nas\\share"),
            ("\\\\nas\\share".into(), None)
        );

        // Must quote AFTER `/select,` so `explorer.exe` parses paths with spaces/commas cleanly.
        assert_eq!(
            format_explorer_select_raw_arg("C:/Users/Demo/My Folder/a, b.pdf"),
            "/select,\"C:\\Users\\Demo\\My Folder\\a, b.pdf\""
        );
    }

    #[test]
    fn custom_folder_handler_classifier_detects_arke_files_dopus_and_ignores_explorer() {
        assert_eq!(
            extract_command_executable("\"C:\\Program Files\\Arke\\arke.exe\" \"%1\""),
            Some("C:\\Program Files\\Arke\\arke.exe".into())
        );
        assert_eq!(
            extract_command_executable("C:\\Program Files\\Files\\Files.exe %1"),
            Some("C:\\Program Files\\Files\\Files.exe".into())
        );

        // Arke registered via Folder\shell\open\command with DelegateExecute cleared to ""
        assert_eq!(
            classify_folder_handler(
                Some("\"C:\\Users\\msq\\AppData\\Local\\Arke\\arke.exe\" \"%1\""),
                Some(""),
                None,
            ),
            Some((
                CustomFolderHandlerKind::Arke,
                Some("C:\\Users\\msq\\AppData\\Local\\Arke\\arke.exe".into()),
            ))
        );

        // Third-party file manager registered via custom DelegateExecute COM server
        assert_eq!(
            classify_folder_handler(
                None,
                Some("{aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee}"),
                Some("\"C:\\Program Files\\Arke\\arke.exe\" -embedding"),
            ),
            Some((
                CustomFolderHandlerKind::Arke,
                Some("C:\\Program Files\\Arke\\arke.exe".into()),
            ))
        );

        // Generic third-party manager (e.g. Files, OneCommander)
        assert_eq!(
            classify_folder_handler(
                Some("\"C:\\Tools\\OneCommander\\OneCommander.exe\" \"%1\""),
                None,
                None,
            ),
            Some((
                CustomFolderHandlerKind::GenericThirdParty,
                Some("C:\\Tools\\OneCommander\\OneCommander.exe".into()),
            ))
        );

        // Directory Opus keeps native SHOpenFolderAndSelectItems preference
        assert_eq!(
            classify_folder_handler(
                Some("\"C:\\Program Files\\GPSoftware\\Directory Opus\\dopusrt.exe\" /open \"%1\""),
                None,
                None,
            ),
            Some((
                CustomFolderHandlerKind::DirectoryOpus,
                Some("C:\\Program Files\\GPSoftware\\Directory Opus\\dopusrt.exe".into()),
            ))
        );

        // Built-in Windows Explorer (both direct command and built-in DelegateExecute CLSID) must return None
        assert_eq!(
            classify_folder_handler(
                Some("C:\\Windows\\Explorer.exe"),
                Some("{11dbb47c-a525-400b-9e80-a54615a090c0}"),
                None,
            ),
            None
        );
        assert_eq!(
            classify_folder_handler(Some("C:\\Windows\\explorer.exe \"%1\""), None, None),
            None
        );
    }

    #[test]
    fn arke_api_payload_and_response_parser_validate_strictly() {
        let payload = build_arke_open_api_payload("C:\\Users\\Demo\\My Folder", Some("报销单.pdf"));
        let parsed: serde_json::Value = serde_json::from_str(&payload).unwrap();
        assert_eq!(parsed["v"], 1);
        assert_eq!(parsed["cmd"], "open");
        assert_eq!(parsed["path"], "C:\\Users\\Demo\\My Folder");
        assert_eq!(parsed["new_tab"], true);
        assert_eq!(parsed["select"], serde_json::json!(["报销单.pdf"]));

        assert!(arke_api_response_succeeded("{\"v\":1,\"ok\":true}"));
        assert!(!arke_api_response_succeeded("{\"v\":1,\"ok\":false,\"error\":\"nope\"}"));
        assert!(!arke_api_response_succeeded(""));
        assert!(!arke_api_response_succeeded("not json"));
    }
}
