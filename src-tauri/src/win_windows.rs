use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[cfg(windows)]
use std::collections::HashSet;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowRecord {
    pub hwnd: String,
    pub pid: u32,
    pub title: String,
    pub exe: String,
    pub exe_key: String,
    pub app_name: String,
    pub minimized: bool,
    pub active: bool,
    pub topmost_external: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowListResult {
    pub windows: Vec<WindowRecord>,
    pub supported: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowActionPayload {
    pub action: String,
    pub hwnd: Option<String>,
    pub hwnds: Option<Vec<String>>,
    pub target: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowActionResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub action: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub closed: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningTargetsResult {
    pub targets: Vec<String>,
    pub resolved: HashMap<String, String>,
    pub supported: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn expand_env_vars(value: &str) -> String {
    if !value.contains('%') {
        return value.to_string();
    }
    let mut out = String::with_capacity(value.len());
    let bytes = value.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if let Some(rel_end) = value[i + 1..].find('%') {
                let var_name = &value[i + 1..i + 1 + rel_end];
                if !var_name.is_empty()
                    && var_name
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'(' || b == b')' || b == b' ')
                {
                    if let Ok(val) = std::env::var(var_name) {
                        out.push_str(&val);
                        i += rel_end + 2;
                        continue;
                    }
                }
            }
        }
        let ch = value[i..].chars().next().unwrap();
        out.push(ch);
        i += ch.len_utf8();
    }
    out
}

pub fn extract_squirrel_process_start(args: &str) -> Option<String> {
    let lower = args.to_ascii_lowercase();
    let idx = lower.find("--processstart")?;
    let rest = args[idx + "--processstart".len()..].trim_start();
    let rest = rest.strip_prefix('=').unwrap_or(rest).trim_start();
    if rest.is_empty() {
        return None;
    }
    let token = if let Some(after) = rest.strip_prefix('"') {
        after.split('"').next().unwrap_or("")
    } else {
        rest.split_whitespace().next().unwrap_or("")
    }
    .trim();
    if token.is_empty() {
        return None;
    }
    let base = token.replace('/', "\\");
    let fname = base.rsplit('\\').next().unwrap_or(&base).trim();
    if fname.to_ascii_lowercase().ends_with(".exe") {
        Some(fname.to_ascii_lowercase())
    } else if !fname.contains('.') {
        Some(format!("{}.exe", fname.to_ascii_lowercase()))
    } else {
        None
    }
}

pub fn executable_key(value: &str) -> String {
    let expanded = expand_env_vars(value.trim());
    let trimmed = expanded.trim().trim_matches('"');
    let stripped = trimmed
        .strip_prefix("\\\\?\\")
        .unwrap_or(trimmed);
    if stripped.is_empty() {
        return String::new();
    }
    let norm = stripped.replace('/', "\\");
    let lower = norm.to_ascii_lowercase();
    if (lower.len() >= 3 && lower.as_bytes()[1] == b':' && lower.as_bytes()[2] == b'\\'
        || lower.starts_with("\\\\"))
        && lower.ends_with(".exe")
    {
        lower
    } else {
        String::new()
    }
}

pub fn is_valid_hwnd(value: &str) -> bool {
    let t = value.trim();
    !t.is_empty() && t.len() <= 20 && t != "0" && t.bytes().all(|b| b.is_ascii_digit())
}

pub fn is_noise_executable(exe_path: &str, class_name: &str, own_exe: &str) -> bool {
    let key = executable_key(exe_path);
    if key.is_empty() {
        return true;
    }
    if !own_exe.is_empty() && key == executable_key(own_exe) {
        return true;
    }
    let base = key.rsplit('\\').next().unwrap_or("");
    const NOISE: &[&str] = &[
        "searchhost.exe",
        "searchapp.exe",
        "shellexperiencehost.exe",
        "startmenuexperiencehost.exe",
        "textinputhost.exe",
        "lockapp.exe",
        "runtimebroker.exe",
        "systemsettingsbroker.exe",
        "widgets.exe",
        "widgetservice.exe",
        "applicationframehost.exe",
        "nvidia overlay.exe",
        "nvcontainer.exe",
    ];
    if NOISE.contains(&base) {
        return true;
    }
    if base == "explorer.exe" {
        return class_name != "CabinetWClass" && class_name != "ExploreWClass";
    }
    false
}

pub fn clean_title(raw: &str, max: usize) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    cleaned
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(max)
        .collect()
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn fallback_app_name(exe: &str, class_name: &str) -> String {
    let base = exe.replace('/', "\\");
    let file = base.rsplit('\\').next().unwrap_or(&base);
    if file.eq_ignore_ascii_case("explorer.exe")
        && (class_name == "CabinetWClass" || class_name == "ExploreWClass")
    {
        return "文件资源管理器".to_string();
    }
    Path::new(file)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| file.to_string())
}

fn exe_basename(key: &str) -> &str {
    key.rsplit('\\').next().unwrap_or(key)
}

fn is_generic_shared_exe(base: &str) -> bool {
    matches!(
        base,
        "explorer.exe"
            | "cmd.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "rundll32.exe"
            | "msiexec.exe"
            | "update.exe"
            | "javaw.exe"
            | "java.exe"
            | "python.exe"
            | "pythonw.exe"
            | "node.exe"
            | "conhost.exe"
            | "wscript.exe"
            | "cscript.exe"
            | "mshta.exe"
            | "applicationframehost.exe"
    )
}

pub fn app_install_dir_prefix_pub(exe_key: &str) -> Option<String> {
    app_install_dir_prefix(exe_key)
}

fn app_install_dir_prefix(exe_key: &str) -> Option<String> {
    let parts: Vec<&str> = exe_key.split('\\').filter(|s| !s.is_empty()).collect();
    if parts.len() < 4 || parts[0].len() != 2 || !parts[0].ends_with(':') {
        return None;
    }
    let mut dirs = parts[..parts.len() - 1].to_vec();
    if dirs.len() >= 4 {
        if let Some(last) = dirs.last() {
            if let Some(rest) = last.strip_prefix("app-") {
                if rest.chars().next().is_some_and(|c| c.is_ascii_digit()) {
                    dirs.pop();
                }
            }
        }
    }
    if dirs.len() < 3 {
        return None;
    }
    let joined = format!("{}\\", dirs.join("\\"));
    let second = dirs[1];
    if dirs.len() == 2
        || (dirs.len() == 3
            && (second == "windows"
                || second == "program files"
                || second == "program files (x86)"
                || second == "programdata"))
    {
        // Only reject shallow system roots like C:\Windows\System32\, keep real C:\Program Files\<App>\
        if second == "windows" {
            return None;
        }
    }
    if dirs[1] == "users" && dirs.len() <= 4 {
        if let Some(sub) = dirs.get(3).copied() {
            if matches!(sub, "desktop" | "downloads" | "documents" | "appdata") {
                return None;
            }
        }
    }
    if dirs[1] == "users" && dirs.len() == 5 && dirs[3] == "appdata" {
        if matches!(dirs[4], "local" | "roaming" | "locallow") {
            return None;
        }
    }
    Some(joined)
}

/// Matches a running process executable against a pinned Dock target executable using:
/// 1) exact normalized path, 2) safe non-generic basename, or 3) same non-system app install directory.
pub fn exe_matches_target(candidate_exe: &str, target_exe: &str) -> bool {
    let cand = executable_key(candidate_exe);
    let targ = executable_key(target_exe);
    if cand.is_empty() || targ.is_empty() {
        return false;
    }
    if cand == targ {
        return true;
    }
    let cb = exe_basename(&cand);
    let tb = exe_basename(&targ);
    if !cb.is_empty() && cb == tb && cb.ends_with(".exe") && !is_generic_shared_exe(cb) {
        return true;
    }
    if let Some(prefix) = app_install_dir_prefix(&targ) {
        if cand.starts_with(&prefix) {
            return true;
        }
    }
    false
}

/// Scores a hidden (`!IsWindowVisible`) top-level window belonging to a running app to decide
/// whether it is the real tray-minimized main window (e.g. WeChat/QQ/NetEase Music after closing
/// with X) while strictly rejecting invisible helper/message/splash/login windows.
pub fn score_hidden_tray_window(
    class_name: &str,
    title: &str,
    width: i32,
    height: i32,
    has_frame_style: bool,
    is_app_window: bool,
) -> Option<i64> {
    if title.trim().is_empty() || width < 240 || height < 160 {
        return None;
    }
    let cls_low = class_name.to_ascii_lowercase();
    if matches!(
        cls_low.as_str(),
        "ime"
            | "msctfime ui"
            | "gdi+ hook window class"
            | "cicmarshalwndclass"
            | "olechannelwnd"
            | "progman"
            | "workerw"
            | "shell_traywnd"
            | "shell_secondarytraywnd"
            | "notifyiconoverflowwindow"
            | "tooltips_class32"
            | "combolbox"
    ) {
        return None;
    }
    // Never force-show hidden auxiliary/login/splash/toast/shadow/overlay windows (e.g. WeChatLoginWndForPC).
    for reject in [
        "loginwnd",
        "splash",
        "toast",
        "trayicon",
        "messageonly",
        "tooltip",
        "shadow",
        "ghost",
        "snapshot",
        "overlay",
        "popup",
    ] {
        if cls_low.contains(reject) {
            return None;
        }
    }
    let known_main_class = cls_low.contains("mainwnd")
        || cls_low.contains("txguifoundation")
        || cls_low.contains("orpheusbrowserhost")
        || cls_low.contains("qwindowicon")
        || cls_low.contains("chrome_widgetwin")
        || cls_low.contains("wechat")
        || cls_low.contains("weixin");
    if !has_frame_style && !is_app_window && !known_main_class {
        return None;
    }
    let mut score = (width as i64).saturating_mul(height as i64);
    if cls_low.contains("mainwnd") || cls_low.contains("txguifoundation") || cls_low.contains("orpheusbrowserhost") {
        score += 5_000_000;
    } else if known_main_class {
        score += 1_000_000;
    }
    if is_app_window {
        score += 500_000;
    }
    if has_frame_style {
        score += 200_000;
    }
    if cls_low.contains("login") || cls_low.contains("updater") || cls_low.contains("notify") {
        score -= 2_000_000;
    }
    Some(score)
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn compute_thumbnail_size(src_w: u32, src_h: u32, max_w: u32, max_h: u32) -> Option<(u32, u32)> {
    if src_w < 16 || src_h < 16 || max_w < 16 || max_h < 16 {
        return None;
    }
    let sx = max_w as f64 / src_w as f64;
    let sy = max_h as f64 / src_h as f64;
    let scale = sx.min(sy).min(1.0);
    let w = ((src_w as f64 * scale).round() as u32).clamp(16, max_w);
    let h = ((src_h as f64 * scale).round() as u32).clamp(16, max_h);
    Some((w, h))
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn encode_bgra_thumbnail_jpeg(width: u32, height: u32, bgra: &[u8]) -> Option<String> {
    use base64::Engine;
    use image::codecs::jpeg::JpegEncoder;
    use image::RgbImage;

    let expected = (width as usize).checked_mul(height as usize)?.checked_mul(4)?;
    if bgra.len() < expected || width == 0 || height == 0 {
        return None;
    }

    // Reject completely blank/black captures (e.g. DRM or suspended surfaces)
    let mut non_zero_samples = 0usize;
    let mut rgb = Vec::with_capacity((width as usize) * (height as usize) * 3);
    for (idx, px) in bgra[..expected].chunks_exact(4).enumerate() {
        let (b, g, r) = (px[0], px[1], px[2]);
        if (idx & 15) == 0 && (r > 6 || g > 6 || b > 6) {
            non_zero_samples += 1;
        }
        rgb.push(r);
        rgb.push(g);
        rgb.push(b);
    }
    if non_zero_samples < 4 {
        return None;
    }

    let img = RgbImage::from_raw(width, height, rgb)?;
    let mut encoded = Vec::with_capacity(8192);
    let mut encoder = JpegEncoder::new_with_quality(&mut encoded, 78);
    encoder.encode_image(&img).ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&encoded);
    Some(format!("data:image/jpeg;base64,{b64}"))
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::Mutex;
    use windows::core::{Interface, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, STGM_READ,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        AttachThreadInput, GetCurrentThreadId, OpenProcess, QueryFullProcessImageNameW,
        PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::Graphics::Gdi::InvalidateRect;
    use windows::Win32::UI::Input::KeyboardAndMouse::IsWindowEnabled;
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::UI::Shell::{IShellItem2, IShellLinkW, SHCreateItemFromParsingName, ShellLink};
    use windows::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, BringWindowToTop, EnumChildWindows, EnumWindows, GetClassNameW,
        GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowPlacement, GetWindowRect,
        GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow,
        IsWindowVisible, PostMessageW, SetForegroundWindow, SetWindowPos,
        ShowWindowAsync, ASFW_ANY, GWL_EXSTYLE, GWL_STYLE, GW_OWNER, SC_RESTORE, SWP_ASYNCWINDOWPOS,
        SWP_FRAMECHANGED, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW, SW_MINIMIZE, SW_RESTORE,
        SW_SHOWNORMAL, WINDOWPLACEMENT, WM_ACTIVATEAPP, WM_CLOSE, WM_SYSCOMMAND, WS_CAPTION,
        WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_MINIMIZEBOX, WS_SYSMENU,
        WS_THICKFRAME,
    };

    static APP_NAME_CACHE: std::sync::OnceLock<Mutex<HashMap<String, String>>> =
        std::sync::OnceLock::new();
    static LNK_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, Option<(String, String, String)>)>>,
    > = std::sync::OnceLock::new();
    static LNK_APPID_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, Option<String>)>>,
    > = std::sync::OnceLock::new();
    static THUMB_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, String)>>,
    > = std::sync::OnceLock::new();

    fn to_wide(s: &str) -> Vec<u16> {
        OsStr::new(s).encode_wide().chain(std::iter::once(0)).collect()
    }

    pub fn query_process_path(pid: u32) -> String {
        if pid == 0 {
            return String::new();
        }
        unsafe {
            let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = vec![0u16; 1024];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if ok && len > 0 {
                String::from_utf16_lossy(&buf[..len as usize])
            } else {
                String::new()
            }
        }
    }

    fn is_cloaked(hwnd: HWND) -> bool {
        unsafe {
            let mut cloaked: u32 = 0;
            DwmGetWindowAttribute(
                hwnd,
                DWMWA_CLOAKED,
                &mut cloaked as *mut u32 as *mut _,
                std::mem::size_of::<u32>() as u32,
            )
            .is_ok()
                && cloaked != 0
        }
    }

    fn resolve_uwp_child_pid(hwnd: HWND, frame_pid: u32) -> u32 {
        struct Ctx {
            frame_pid: u32,
            child_pid: u32,
        }
        unsafe extern "system" fn cb(child: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            let mut pid = 0u32;
            GetWindowThreadProcessId(child, Some(&mut pid));
            if pid != 0 && pid != ctx.frame_pid {
                ctx.child_pid = pid;
                return BOOL(0);
            }
            BOOL(1)
        }
        let mut ctx = Ctx {
            frame_pid,
            child_pid: 0,
        };
        unsafe {
            let _ = EnumChildWindows(hwnd, Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }
        if ctx.child_pid != 0 {
            ctx.child_pid
        } else {
            frame_pid
        }
    }

    fn read_file_description(exe: &str) -> Option<String> {
        let wide = to_wide(exe);
        unsafe {
            let size = GetFileVersionInfoSizeW(PCWSTR(wide.as_ptr()), None);
            if size == 0 {
                return None;
            }
            let mut data = vec![0u8; size as usize];
            if GetFileVersionInfoW(PCWSTR(wide.as_ptr()), 0, size, data.as_mut_ptr() as *mut _)
                .is_err()
            {
                return None;
            }
            let mut trans_ptr: *mut std::ffi::c_void = std::ptr::null_mut();
            let mut trans_len = 0u32;
            let trans_query = to_wide("\\VarFileInfo\\Translation");
            let (lang, cp) = if VerQueryValueW(
                data.as_ptr() as *const _,
                PCWSTR(trans_query.as_ptr()),
                &mut trans_ptr,
                &mut trans_len,
            )
            .as_bool()
                && !trans_ptr.is_null()
                && trans_len >= 4
            {
                let pair = std::slice::from_raw_parts(trans_ptr as *const u16, 2);
                (pair[0], pair[1])
            } else {
                (0x0409u16, 0x04b0u16)
            };

            for field in ["FileDescription", "ProductName"] {
                let sub = to_wide(&format!("\\StringFileInfo\\{lang:04x}{cp:04x}\\{field}"));
                let mut val_ptr: *mut std::ffi::c_void = std::ptr::null_mut();
                let mut val_len = 0u32;
                if VerQueryValueW(
                    data.as_ptr() as *const _,
                    PCWSTR(sub.as_ptr()),
                    &mut val_ptr,
                    &mut val_len,
                )
                .as_bool()
                    && !val_ptr.is_null()
                    && val_len > 1
                {
                    let slice = std::slice::from_raw_parts(
                        val_ptr as *const u16,
                        (val_len as usize).saturating_sub(1),
                    );
                    let text = clean_title(&String::from_utf16_lossy(slice), 60);
                    if !text.is_empty() {
                        return Some(text);
                    }
                }
            }
        }
        None
    }

    fn resolve_app_name(exe: &str, class_name: &str) -> String {
        let fallback = fallback_app_name(exe, class_name);
        if fallback == "文件资源管理器" {
            return fallback;
        }
        let cache = APP_NAME_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = exe.to_ascii_lowercase();
        if let Ok(guard) = cache.lock() {
            if let Some(name) = guard.get(&key) {
                return name.clone();
            }
        }
        let name = read_file_description(exe).unwrap_or(fallback);
        if let Ok(mut guard) = cache.lock() {
            if guard.len() > 512 {
                guard.clear();
            }
            guard.insert(key, name.clone());
        }
        name
    }

    pub fn list_windows(own_pid: u32, own_exe: &str) -> WindowListResult {
        struct Ctx {
            own_pid: u32,
            own_exe: String,
            fg: HWND,
            assigned_frontmost: bool,
            seen: HashSet<isize>,
            results: Vec<WindowRecord>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            if ctx.results.len() >= 120 {
                return BOOL(0);
            }
            if !IsWindowVisible(hwnd).as_bool() || !ctx.seen.insert(hwnd.0 as isize) {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            let is_app = (ex & WS_EX_APPWINDOW.0) != 0;
            if (ex & WS_EX_TOOLWINDOW.0) != 0 && !is_app {
                return BOOL(1);
            }
            if (ex & WS_EX_NOACTIVATE.0) != 0 && !is_app {
                return BOOL(1);
            }
            if !is_app {
                if let Ok(owner) = GetWindow(hwnd, GW_OWNER) {
                    // Per Windows taskbar rules, only skip owned windows whose owner is
                    // itself visible (e.g. modal dialogs); apps like Qt/Electron/WeChat often
                    // own their main window via a hidden helper owner window.
                    if !owner.0.is_null() && IsWindowVisible(owner).as_bool() {
                        return BOOL(1);
                    }
                }
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 || is_cloaked(hwnd) {
                return BOOL(1);
            }
            let mut cls_buf = [0u16; 256];
            let cls_len = GetClassNameW(hwnd, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len.max(0) as usize]);
            if matches!(
                cls.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
            ) {
                return BOOL(1);
            }
            let mut title_buf = vec![0u16; (title_len as usize).min(512) + 2];
            let got = GetWindowTextW(hwnd, &mut title_buf);
            let title = clean_title(&String::from_utf16_lossy(&title_buf[..got.max(0) as usize]), 160);
            if title.is_empty() {
                return BOOL(1);
            }

            let raw_exe = query_process_path(pid);
            let base_raw = raw_exe.replace('/', "\\");
            let eff_pid = if base_raw
                .rsplit('\\')
                .next()
                .unwrap_or("")
                .eq_ignore_ascii_case("ApplicationFrameHost.exe")
            {
                resolve_uwp_child_pid(hwnd, pid)
            } else {
                pid
            };
            let exe = if eff_pid != pid {
                let child_exe = query_process_path(eff_pid);
                if child_exe.is_empty() { raw_exe } else { child_exe }
            } else {
                raw_exe
            };
            if is_noise_executable(&exe, &cls, &ctx.own_exe) {
                return BOOL(1);
            }
            let exe_key = executable_key(&exe);
            let app_name = resolve_app_name(&exe, &cls);
            let minimized = IsIconic(hwnd).as_bool();
            let active = hwnd == ctx.fg;
            let topmost_external = !minimized && !ctx.assigned_frontmost;
            if topmost_external {
                ctx.assigned_frontmost = true;
            }
            ctx.results.push(WindowRecord {
                hwnd: (hwnd.0 as usize).to_string(),
                pid: eff_pid,
                title,
                exe,
                exe_key,
                app_name,
                minimized,
                active,
                topmost_external,
            });
            BOOL(1)
        }

        let fg = unsafe { GetForegroundWindow() };
        let mut ctx = Ctx {
            own_pid,
            own_exe: own_exe.to_string(),
            fg,
            assigned_frontmost: false,
            seen: HashSet::new(),
            results: Vec::new(),
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }
        WindowListResult {
            windows: ctx.results,
            supported: true,
            error: None,
        }
    }

    fn parse_hwnd(raw: &str) -> Option<HWND> {
        if !is_valid_hwnd(raw) {
            return None;
        }
        let val = raw.trim().parse::<usize>().ok()?;
        let hwnd = HWND(val as *mut std::ffi::c_void);
        if unsafe { IsWindow(hwnd).as_bool() } {
            Some(hwnd)
        } else {
            None
        }
    }

    /// Non-blocking restoration sequence for tray-hidden main windows (e.g. WeChat / QQ / Qt).
    /// Avoids synchronous cross-process `ShowWindow` and `AttachThreadInput` deadlocks while
    /// sending `SW_RESTORE`, `WM_SYSCOMMAND(SC_RESTORE)`, `WM_ACTIVATEAPP`, `SWP_FRAMECHANGED`,
    /// and `InvalidateRect` so the target app's own UI loop wakes up and repaints cleanly.
    unsafe fn reveal_hwnd_async(hwnd: HWND) {
        let _ = AllowSetForegroundWindow(ASFW_ANY);
        let _ = ShowWindowAsync(hwnd, SW_SHOWNORMAL);
        let _ = ShowWindowAsync(hwnd, SW_RESTORE);
        let _ = PostMessageW(hwnd, WM_SYSCOMMAND, WPARAM(SC_RESTORE as usize), LPARAM(0));
        let _ = PostMessageW(hwnd, WM_ACTIVATEAPP, WPARAM(1), LPARAM(0));
        let _ = SetWindowPos(
            hwnd,
            HWND::default(),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS,
        );
        let _ = InvalidateRect(hwnd, None, true);
        std::thread::sleep(std::time::Duration::from_millis(35));
        let _ = AllowSetForegroundWindow(ASFW_ANY);
        let _ = BringWindowToTop(hwnd);
        let _ = SetForegroundWindow(hwnd);
    }

    unsafe fn focus_hwnd(hwnd: HWND) {
        let _ = AllowSetForegroundWindow(ASFW_ANY);
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindowAsync(hwnd, SW_RESTORE);
        }
        let fg = GetForegroundWindow();
        let cur_thread = GetCurrentThreadId();
        let fg_thread = if !fg.0.is_null() {
            GetWindowThreadProcessId(fg, None)
        } else {
            0
        };
        let target_thread = GetWindowThreadProcessId(hwnd, None);
        let attach_fg = fg_thread != 0
            && fg_thread != cur_thread
            && AttachThreadInput(cur_thread, fg_thread, true).as_bool();
        let attach_target = target_thread != 0
            && target_thread != cur_thread
            && AttachThreadInput(cur_thread, target_thread, true).as_bool();
        let _ = BringWindowToTop(hwnd);
        let _ = SetForegroundWindow(hwnd);
        if attach_target {
            let _ = AttachThreadInput(cur_thread, target_thread, false);
        }
        if attach_fg {
            let _ = AttachThreadInput(cur_thread, fg_thread, false);
        }
    }

    pub fn activate_window(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        unsafe {
            focus_hwnd(hwnd);
        }
        WindowActionResult {
            ok: true,
            action: Some("activated".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    /// Finds and restores a tray-hidden main window (`!IsWindowVisible`) for an already-running
    /// desktop application (e.g. WeChat / QQ / NetEase Music minimized to system tray via X) so
    /// clicking its Dock icon resumes the existing session instead of spawning a duplicate login window.
    pub fn reveal_hidden_app_window(own_pid: u32, own_exe: &str, raw_target: &str) -> WindowActionResult {
        let trimmed = raw_target.trim();
        if trimmed.is_empty() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: None,
            };
        }
        let target_exe = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
            resolve_lnk_details(trimmed)
                .map(|(t, args, _)| {
                    let k = executable_key(&t);
                    if k.ends_with("\\update.exe") {
                        if let Some(sq) = extract_squirrel_process_start(&args) {
                            let parent = k.rsplit_once('\\').map(|(d, _)| d).unwrap_or("");
                            if !parent.is_empty() {
                                return format!("{parent}\\{sq}");
                            }
                        }
                    }
                    k
                })
                .unwrap_or_default()
        } else {
            executable_key(trimmed)
        };
        if target_exe.is_empty() || !target_exe.ends_with(".exe") {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: None,
            };
        }

        struct Ctx {
            own_pid: u32,
            own_exe: String,
            target_exe: String,
            best: Option<(i64, HWND)>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            if IsWindowVisible(hwnd).as_bool() || !IsWindowEnabled(hwnd).as_bool() {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            let is_app = (ex & WS_EX_APPWINDOW.0) != 0;
            if (ex & WS_EX_TOOLWINDOW.0) != 0 && !is_app {
                return BOOL(1);
            }
            if (ex & WS_EX_NOACTIVATE.0) != 0 && !is_app {
                return BOOL(1);
            }
            if !is_app {
                if let Ok(owner) = GetWindow(hwnd, GW_OWNER) {
                    if !owner.0.is_null() && IsWindowVisible(owner).as_bool() {
                        return BOOL(1);
                    }
                }
            }
            let raw_exe = query_process_path(pid);
            if raw_exe.is_empty() || !exe_matches_target(&raw_exe, &ctx.target_exe) {
                return BOOL(1);
            }
            let mut cls_buf = [0u16; 256];
            let cls_len = GetClassNameW(hwnd, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len.max(0) as usize]);
            if is_noise_executable(&raw_exe, &cls, &ctx.own_exe) {
                return BOOL(1);
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 {
                return BOOL(1);
            }
            let mut title_buf = vec![0u16; (title_len as usize).min(256) + 2];
            let got = GetWindowTextW(hwnd, &mut title_buf);
            let title = clean_title(&String::from_utf16_lossy(&title_buf[..got.max(0) as usize]), 120);
            if title.is_empty() {
                return BOOL(1);
            }

            let mut cur_rect = RECT::default();
            let (cw, ch) = if GetWindowRect(hwnd, &mut cur_rect).is_ok() {
                (cur_rect.right - cur_rect.left, cur_rect.bottom - cur_rect.top)
            } else {
                (0, 0)
            };
            let mut wp = WINDOWPLACEMENT {
                length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
                ..Default::default()
            };
            let (nw, nh) = if GetWindowPlacement(hwnd, &mut wp).is_ok() {
                let nr = wp.rcNormalPosition;
                (nr.right - nr.left, nr.bottom - nr.top)
            } else {
                (0, 0)
            };
            let eff_w = cw.max(nw);
            let eff_h = ch.max(nh);
            let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
            let has_frame_style =
                (style & (WS_CAPTION.0 | WS_THICKFRAME.0 | WS_MINIMIZEBOX.0 | WS_SYSMENU.0)) != 0;

            if let Some(score) = score_hidden_tray_window(&cls, &title, eff_w, eff_h, has_frame_style, is_app) {
                if ctx.best.map(|(best_score, _)| score > best_score).unwrap_or(true) {
                    ctx.best = Some((score, hwnd));
                }
            }
            BOOL(1)
        }

        let mut ctx = Ctx {
            own_pid,
            own_exe: own_exe.to_string(),
            target_exe,
            best: None,
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }
        if let Some((_, best_hwnd)) = ctx.best {
            unsafe {
                reveal_hwnd_async(best_hwnd);
            }
            WindowActionResult {
                ok: true,
                action: Some("revealed".into()),
                closed: None,
                total: None,
                message: None,
            }
        } else {
            WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: None,
            }
        }
    }

    pub fn minimize_window(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        // Snapshot the live frame before minimizing so hover preview keeps showing its content.
        let _ = capture_window_thumbnail(raw, 240, 150);
        unsafe {
            let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
        }
        WindowActionResult {
            ok: true,
            action: Some("minimized".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn close_window(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        unsafe {
            let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
        }
        WindowActionResult {
            ok: true,
            action: Some("closed".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn prewarm_window_thumbnail(hwnd_raw: usize) {
        if hwnd_raw == 0 {
            return;
        }
        let key = hwnd_raw.to_string();
        let _ = capture_window_thumbnail(&key, 240, 150);
    }

    pub fn capture_window_thumbnail(raw_hwnd: &str, max_w: u32, max_h: u32) -> Option<String> {
        use std::ffi::c_void;
        use windows::Win32::Graphics::Gdi::{
            CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject,
            GetDC, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO,
            BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HALFTONE, HGDIOBJ, SRCCOPY,
        };
        use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
        use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, PW_RENDERFULLCONTENT};

        let key = raw_hwnd.trim().to_string();
        if !is_valid_hwnd(&key) {
            return None;
        }
        let cache = THUMB_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let Some(hwnd) = parse_hwnd(&key) else {
            if let Ok(mut guard) = cache.lock() {
                guard.remove(&key);
            }
            return None;
        };

        let is_iconic = unsafe { IsIconic(hwnd).as_bool() };
        let is_visible = unsafe { IsWindowVisible(hwnd).as_bool() };
        if let Ok(guard) = cache.lock() {
            if let Some((at, data)) = guard.get(&key) {
                // For minimized windows, always serve the last captured live snapshot so
                // hovering a minimized Dock item still shows a crisp window preview.
                if is_iconic || at.elapsed() < std::time::Duration::from_millis(1500) {
                    return Some(data.clone());
                }
            }
        }
        if !is_visible || is_iconic {
            return None;
        }

        let pixels_and_dims: Option<(u32, u32, Vec<u8>)> = unsafe {
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_err() {
                return None;
            }
            let src_w = rect.right - rect.left;
            let src_h = rect.bottom - rect.top;
            if src_w < 16 || src_h < 16 || src_w > 16384 || src_h > 16384 {
                return None;
            }
            let (dst_w, dst_h) = compute_thumbnail_size(
                src_w as u32,
                src_h as u32,
                max_w.clamp(64, 360),
                max_h.clamp(48, 240),
            )?;

            let screen_dc = GetDC(HWND::default());
            if screen_dc.is_invalid() {
                return None;
            }
            let src_dc = CreateCompatibleDC(screen_dc);
            if src_dc.is_invalid() {
                ReleaseDC(HWND::default(), screen_dc);
                return None;
            }
            let src_bmp = CreateCompatibleBitmap(screen_dc, src_w, src_h);
            if src_bmp.is_invalid() {
                let _ = DeleteDC(src_dc);
                ReleaseDC(HWND::default(), screen_dc);
                return None;
            }
            let old_src = SelectObject(src_dc, HGDIOBJ(src_bmp.0));
            let mut printed = PrintWindow(hwnd, src_dc, PRINT_WINDOW_FLAGS(PW_RENDERFULLCONTENT)).as_bool();
            if !printed {
                printed = PrintWindow(hwnd, src_dc, PRINT_WINDOW_FLAGS(0)).as_bool();
            }

            let mut captured = None;
            if printed {
                let dst_dc = CreateCompatibleDC(screen_dc);
                if !dst_dc.is_invalid() {
                    let bmi = BITMAPINFO {
                        bmiHeader: BITMAPINFOHEADER {
                            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                            biWidth: dst_w as i32,
                            biHeight: -(dst_h as i32), // top-down DIB
                            biPlanes: 1,
                            biBitCount: 32,
                            biCompression: BI_RGB.0,
                            ..Default::default()
                        },
                        ..Default::default()
                    };
                    let mut bits: *mut c_void = std::ptr::null_mut();
                    if let Ok(dst_bmp) =
                        CreateDIBSection(dst_dc, &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
                    {
                        if !bits.is_null() {
                            let old_dst = SelectObject(dst_dc, HGDIOBJ(dst_bmp.0));
                            let _ = SetStretchBltMode(dst_dc, HALFTONE);
                            let blt_ok = StretchBlt(
                                dst_dc,
                                0,
                                0,
                                dst_w as i32,
                                dst_h as i32,
                                src_dc,
                                0,
                                0,
                                src_w,
                                src_h,
                                SRCCOPY,
                            )
                            .as_bool();
                            if blt_ok {
                                let len = (dst_w as usize) * (dst_h as usize) * 4;
                                let slice = std::slice::from_raw_parts(bits as *const u8, len);
                                captured = Some((dst_w, dst_h, slice.to_vec()));
                            }
                            SelectObject(dst_dc, old_dst);
                        }
                        let _ = DeleteObject(HGDIOBJ(dst_bmp.0));
                    }
                    let _ = DeleteDC(dst_dc);
                }
            }

            SelectObject(src_dc, old_src);
            let _ = DeleteObject(HGDIOBJ(src_bmp.0));
            let _ = DeleteDC(src_dc);
            ReleaseDC(HWND::default(), screen_dc);
            captured
        };

        let (w, h, bgra) = pixels_and_dims?;
        let data_url = encode_bgra_thumbnail_jpeg(w, h, &bgra)?;
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 64 {
                guard.retain(|k, _| parse_hwnd(k).is_some());
                if guard.len() >= 64 {
                    if let Some(oldest_key) = guard
                        .iter()
                        .min_by_key(|(_, (at, _))| *at)
                        .map(|(k, _)| k.clone())
                    {
                        guard.remove(&oldest_key);
                    }
                }
            }
            guard.insert(key, (std::time::Instant::now(), data_url.clone()));
        }
        Some(data_url)
    }

    pub fn resolve_lnk_app_id(lnk_path: &str) -> Option<String> {
        use windows::core::GUID;
        use windows::Win32::System::Com::CoTaskMemFree;

        const PKEY_APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3),
            pid: 5,
        };

        let cache = LNK_APPID_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = lnk_path.trim().to_ascii_lowercase();
        if let Ok(guard) = cache.lock() {
            if let Some((at, val)) = guard.get(&key) {
                if at.elapsed() < std::time::Duration::from_secs(300) {
                    return val.clone();
                }
            }
        }
        let resolved = unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<String> {
                let wide = HSTRING::from(lnk_path);
                let item: IShellItem2 = SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).ok()?;
                let pw = item.GetString(&PKEY_APP_USER_MODEL_ID).ok()?;
                let s = pw.to_string().ok();
                CoTaskMemFree(Some(pw.0 as *const _));
                s.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        };
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 512 {
                guard.clear();
            }
            guard.insert(key, (std::time::Instant::now(), resolved.clone()));
        }
        resolved
    }

    pub fn resolve_lnk_details(lnk_path: &str) -> Option<(String, String, String)> {
        let cache = LNK_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let key = lnk_path.trim().to_ascii_lowercase();
        if let Ok(guard) = cache.lock() {
            if let Some((at, val)) = guard.get(&key) {
                if at.elapsed() < std::time::Duration::from_secs(300) {
                    return val.clone();
                }
            }
        }
        let resolved = unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<(String, String, String)> {
                let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
                let persist: IPersistFile = link.cast().ok()?;
                let wide = HSTRING::from(lnk_path);
                persist.Load(PCWSTR(wide.as_ptr()), STGM_READ).ok()?;
                let mut target_buf = [0u16; 1024];
                let mut fd = std::mem::zeroed();
                // Flag 0 resolves full expanded long path (not raw short/unexpanded env paths).
                link.GetPath(&mut target_buf, &mut fd, 0).ok()?;
                let t_len = target_buf.iter().position(|&c| c == 0).unwrap_or(target_buf.len());
                let raw_target = String::from_utf16_lossy(&target_buf[..t_len]).trim().to_string();
                let expanded_target = expand_env_vars(&raw_target);
                let target = std::fs::canonicalize(&expanded_target)
                    .map(|p| {
                        let s = p.to_string_lossy().to_string();
                        s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string()
                    })
                    .unwrap_or(expanded_target);

                let mut args_buf = [0u16; 1024];
                let _ = link.GetArguments(&mut args_buf);
                let a_len = args_buf.iter().position(|&c| c == 0).unwrap_or(args_buf.len());
                let args = String::from_utf16_lossy(&args_buf[..a_len]).trim().to_string();

                let mut wd_buf = [0u16; 1024];
                let _ = link.GetWorkingDirectory(&mut wd_buf);
                let w_len = wd_buf.iter().position(|&c| c == 0).unwrap_or(wd_buf.len());
                let wd = String::from_utf16_lossy(&wd_buf[..w_len]).trim().to_string();
                Some((target, args, wd))
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        };
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 512 {
                guard.clear();
            }
            guard.insert(key, (std::time::Instant::now(), resolved.clone()));
        }
        resolved
    }

    pub fn running_process_paths() -> HashSet<String> {
        let mut set = HashSet::new();
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return set;
            };
            let mut entry = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            if Process32FirstW(snap, &mut entry).is_ok() {
                loop {
                    let p = query_process_path(entry.th32ProcessID);
                    let key = executable_key(&p);
                    if !key.is_empty() {
                        set.insert(key);
                    }
                    if Process32NextW(snap, &mut entry).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
        }
        set
    }

    pub fn get_running_targets(targets: &[String]) -> RunningTargetsResult {
        let running = running_process_paths();
        let mut resolved = HashMap::new();
        let mut matched = Vec::new();
        let mut seen = HashSet::new();
        for raw in targets.iter().take(500) {
            let trimmed = raw.trim();
            if trimmed.is_empty() || !seen.insert(trimmed.to_string()) {
                continue;
            }
            let (mut exe, squirrel_name) = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
                resolve_lnk_details(trimmed)
                    .map(|(t, args, _)| {
                        let k = executable_key(&t);
                        let sq = if k.ends_with("\\update.exe") {
                            extract_squirrel_process_start(&args)
                        } else {
                            None
                        };
                        (k, sq)
                    })
                    .unwrap_or_default()
            } else {
                (executable_key(trimmed), None)
            };
            // Resolve Squirrel Update.exe --processStart <RealApp.exe> to the actual running child exe
            if let Some(sq_name) = squirrel_name {
                let parent_dir = exe
                    .rsplit_once('\\')
                    .map(|(d, _)| format!("{d}\\"))
                    .unwrap_or_default();
                let needle = format!("\\{sq_name}");
                if let Some(actual) = running
                    .iter()
                    .find(|p| p.ends_with(&needle) && (parent_dir.is_empty() || p.starts_with(&parent_dir)))
                {
                    exe = actual.clone();
                } else if !parent_dir.is_empty() {
                    // Best-effort locate latest app-*\<sq_name> on disk even before launch
                    if let Ok(rd) = std::fs::read_dir(parent_dir.trim_end_matches('\\')) {
                        for ent in rd.flatten() {
                            let cand = ent.path().join(&sq_name);
                            if cand.is_file() {
                                let ck = executable_key(&cand.to_string_lossy());
                                if !ck.is_empty() {
                                    exe = ck;
                                    break;
                                }
                            }
                        }
                    }
                }
            }
            if !exe.is_empty() {
                if running.contains(&exe) {
                    matched.push(trimmed.to_string());
                }
                resolved.insert(trimmed.to_string(), exe);
            }
        }
        RunningTargetsResult {
            targets: matched,
            resolved,
            supported: true,
            error: None,
        }
    }
}

#[cfg(windows)]
pub use platform::{
    activate_window, capture_window_thumbnail, close_window, get_running_targets, list_windows,
    minimize_window, prewarm_window_thumbnail, resolve_lnk_app_id, resolve_lnk_details,
    reveal_hidden_app_window,
};

#[cfg(not(windows))]
pub fn list_windows(_own_pid: u32, _own_exe: &str) -> WindowListResult {
    WindowListResult {
        windows: Vec::new(),
        supported: false,
        error: None,
    }
}

#[cfg(not(windows))]
pub fn activate_window(_raw: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口切换仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn minimize_window(_raw: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口控制仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn close_window(_raw: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口控制仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn get_running_targets(_targets: &[String]) -> RunningTargetsResult {
    RunningTargetsResult {
        targets: Vec::new(),
        resolved: HashMap::new(),
        supported: false,
        error: None,
    }
}

#[cfg(not(windows))]
pub fn resolve_lnk_details(_lnk_path: &str) -> Option<(String, String, String)> {
    None
}

#[cfg(not(windows))]
pub fn resolve_lnk_app_id(_lnk_path: &str) -> Option<String> {
    None
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn prewarm_window_thumbnail(_hwnd_raw: usize) {}

#[cfg(not(windows))]
pub fn capture_window_thumbnail(_raw_hwnd: &str, _max_w: u32, _max_h: u32) -> Option<String> {
    None
}

#[cfg(not(windows))]
pub fn reveal_hidden_app_window(_own_pid: u32, _own_exe: &str, _raw_target: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn noise_and_hwnd_validators_work_cross_platform() {
        assert!(is_valid_hwnd("123456"));
        assert!(!is_valid_hwnd("0"));
        assert!(!is_valid_hwnd("12a"));
        assert!(is_noise_executable("C:\\Windows\\explorer.exe", "Progman", ""));
        assert!(!is_noise_executable("C:\\Windows\\explorer.exe", "CabinetWClass", ""));
        assert!(is_noise_executable("C:\\Apps\\Lume Dock.exe", "W", "C:\\Apps\\Lume Dock.exe"));
        assert!(!is_noise_executable("C:\\Apps\\Code.exe", "Chrome_WidgetWin_1", "C:\\Apps\\Lume Dock.exe"));
        assert_eq!(fallback_app_name("C:\\Windows\\explorer.exe", "CabinetWClass"), "文件资源管理器");
        assert_eq!(fallback_app_name("C:\\Apps\\Code.exe", "Chrome_WidgetWin_1"), "Code");
    }

    #[test]
    fn thumbnail_scaling_and_jpeg_encoding_reject_blank_frames() {
        assert_eq!(compute_thumbnail_size(1920, 1080, 240, 150), Some((240, 135)));
        assert_eq!(compute_thumbnail_size(800, 1200, 240, 150), Some((100, 150)));
        assert_eq!(compute_thumbnail_size(10, 10, 240, 150), None);

        let blank = vec![0u8; 32 * 24 * 4];
        assert!(encode_bgra_thumbnail_jpeg(32, 24, &blank).is_none());

        let mut colorful = vec![0u8; 32 * 24 * 4];
        for px in colorful.chunks_exact_mut(4) {
            px[0] = 220; // B
            px[1] = 140; // G
            px[2] = 48;  // R
            px[3] = 255; // A
        }
        let encoded = encode_bgra_thumbnail_jpeg(32, 24, &colorful).expect("valid jpeg");
        assert!(encoded.starts_with("data:image/jpeg;base64,"));
        assert!(encoded.len() > 100);
        assert_eq!(
            executable_key("\\\\?\\C:/Program Files/App/App.exe"),
            "c:\\program files\\app\\app.exe"
        );
        assert_eq!(
            extract_squirrel_process_start("--processStart Discord.exe").as_deref(),
            Some("discord.exe")
        );
        assert_eq!(
            extract_squirrel_process_start("--processStart=\"Postman.exe\" --foo").as_deref(),
            Some("postman.exe")
        );
        assert_eq!(extract_squirrel_process_start("--foo bar"), None);
    }

    #[test]
    fn hidden_tray_window_matcher_prefers_main_chat_window_and_rejects_login_or_blank() {
        assert!(exe_matches_target(
            "D:\\Program Files\\Tencent\\WeChat\\WeChat.exe",
            "D:\\Program Files\\Tencent\\WeChat\\WeChat.exe"
        ));
        assert!(exe_matches_target(
            "D:\\Program Files\\Tencent\\WeChat\\WeChat.exe",
            "D:\\Program Files\\Tencent\\WeChat\\WeChatStart.exe"
        ));
        assert!(!exe_matches_target(
            "C:\\Windows\\System32\\notepad.exe",
            "C:\\Windows\\System32\\calc.exe"
        ));

        let main_score = score_hidden_tray_window("WeChatMainWndForPC", "微信", 900, 680, true, false)
            .expect("WeChat main window must score high");
        let qt_score = score_hidden_tray_window("Qt51514QWindowIcon", "微信", 960, 700, true, false)
            .expect("WeChat 4.0 Qt main window must match");
        assert!(main_score > qt_score);
        assert!(score_hidden_tray_window("WeChatLoginWndForPC", "微信", 280, 400, true, false).is_none());
        assert!(score_hidden_tray_window("Chrome_WidgetWin_0", "", 800, 600, true, false).is_none());
        assert!(score_hidden_tray_window("Chrome_WidgetWin_1", "Hidden Helper", 0, 0, true, false).is_none());
        assert!(score_hidden_tray_window("IME", "Default IME", 400, 300, false, false).is_none());
    }
}
