use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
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
    #[serde(default)]
    pub topmost: bool,
    #[serde(default = "default_opacity")]
    pub opacity: u8,
    #[serde(default)]
    pub attention: bool,
    #[serde(default)]
    pub unread_count: u32,
}

fn default_opacity() -> u8 {
    100
}

/// Converts a user-facing window opacity percentage (`30..=100`) to a Win32 byte alpha (`77..=255`).
pub fn opacity_percent_to_alpha(percent: u8) -> u8 {
    let clamped = percent.clamp(30, 100);
    if clamped >= 100 {
        255
    } else {
        ((clamped as f64 / 100.0) * 255.0).round().clamp(76.0, 255.0) as u8
    }
}

/// Returns true only for modern Chromium/Electron QQNT windows where async `reveal_hwnd_async`
/// is safe as a last-resort fallback (never raw-showing legacy Qt/TXGuiFoundation windows).
pub fn is_qqnt_chromium_class(class_name: &str) -> bool {
    class_name.trim().starts_with("Chrome_WidgetWin_")
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HiddenTrayApp {
    pub name: String,
    pub exe: String,
    pub exe_key: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hwnd: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
}

/// Computes target `(x, y, width, height)` inside a monitor work area for quick snap modes.
pub fn compute_snap_rect(
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    mode: &str,
) -> Option<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if w < 120 || h < 120 {
        return None;
    }
    match mode {
        "snap-left" => Some((left, top, w / 2, h)),
        "snap-right" => {
            let half = w / 2;
            Some((left + half, top, w - half, h))
        }
        "snap-top" => Some((left, top, w, h / 2)),
        "snap-bottom" => {
            let half = h / 2;
            Some((left, top + half, w, h - half))
        }
        "snap-tl" => Some((left, top, w / 2, h / 2)),
        "snap-tr" => {
            let hw = w / 2;
            Some((left + hw, top, w - hw, h / 2))
        }
        "snap-bl" => {
            let hh = h / 2;
            Some((left, top + hh, w / 2, h - hh))
        }
        "snap-br" => {
            let hw = w / 2;
            let hh = h / 2;
            Some((left + hw, top + hh, w - hw, h - hh))
        }
        "snap-center" => {
            let cw = ((w as f64) * 0.72).round() as i32;
            let ch = ((h as f64) * 0.82).round() as i32;
            let cw = cw.clamp(720.min(w), w);
            let ch = ch.clamp(500.min(h), h);
            Some((left + (w - cw) / 2, top + (h - ch) / 2, cw, ch))
        }
        _ => None,
    }
}

/// Computes non-overlapping tile rectangles `(x, y, width, height)` for 1–4 windows in a work area.
pub fn compute_tile_rects(
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if count == 0 || w < 200 || h < 160 {
        return Vec::new();
    }
    let hw = w / 2;
    let hh = h / 2;
    match count {
        1 => compute_snap_rect(left, top, right, bottom, "snap-center")
            .into_iter()
            .collect(),
        2 => vec![(left, top, hw, h), (left + hw, top, w - hw, h)],
        3 => vec![
            (left, top, hw, h),
            (left + hw, top, w - hw, hh),
            (left + hw, top + hh, w - hw, h - hh),
        ],
        _ => vec![
            (left, top, hw, hh),
            (left + hw, top, w - hw, hh),
            (left, top + hh, hw, h - hh),
            (left + hw, top + hh, w - hw, h - hh),
        ],
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowListResult {
    pub windows: Vec<WindowRecord>,
    #[serde(default)]
    pub attention_exes: Vec<String>,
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
    pub opacity: Option<u8>,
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

pub fn summarize_close_all_results(
    total: usize,
    results: &[WindowActionResult],
) -> WindowActionResult {
    let closed = results.iter().filter(|r| r.ok).count();
    let first_error = results
        .iter()
        .filter(|r| !r.ok)
        .find_map(|r| r.message.as_ref().filter(|m| !m.trim().is_empty()).cloned());
    let message = if closed == 0 {
        first_error.or_else(|| Some("没有可关闭的窗口".into()))
    } else if closed < total {
        first_error
    } else {
        None
    };
    WindowActionResult {
        ok: closed > 0,
        action: Some("close-all".into()),
        closed: Some(closed),
        total: Some(total),
        message,
    }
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

/// Extracts a safe unread message count (1..=999) from common chat/mail window titles such as
/// `(3) Discord`, `[12] 飞书`, `微信 (2)`, or `QQ（5）`, while ignoring years, versions & `(x64)`.
pub fn extract_unread_count_from_title(title: &str) -> u32 {
    let trimmed = title.trim();
    if trimmed.is_empty() {
        return 0;
    }
    let parse_bounded = |s: &str| -> u32 {
        let t = s.trim();
        if t.is_empty() || t.len() > 4 || !t.bytes().all(|b| b.is_ascii_digit()) {
            return 0;
        }
        let n = t.parse::<u32>().unwrap_or(0);
        if (1..=999).contains(&n) { n } else { 0 }
    };
    let strip_prefix_bullet = trimmed
        .trim_start_matches(['•', '·', '*', '●', ' ']);
    for (open, close) in [('(', ')'), ('[', ']'), ('（', '）'), ('【', '】')] {
        if let Some(rest) = strip_prefix_bullet.strip_prefix(open) {
            if let Some((num_part, after)) = rest.split_once(close) {
                if !after.trim().is_empty() {
                    let n = parse_bounded(num_part);
                    if n > 0 {
                        return n;
                    }
                }
            }
        }
        if let Some(before) = trimmed.strip_suffix(close) {
            if let Some((lead, num_part)) = before.rsplit_once(open) {
                if !lead.trim().is_empty() {
                    let n = parse_bounded(num_part);
                    if n > 0 {
                        return n;
                    }
                }
            }
        }
    }
    0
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

fn is_version_or_runtime_subdir(seg: &str) -> bool {
    let s = seg.trim().to_ascii_lowercase();
    if s.is_empty() {
        return false;
    }
    if matches!(
        s.as_str(),
        "versions"
            | "version"
            | "office6"
            | "bin"
            | "bin64"
            | "bin32"
            | "x64"
            | "x86"
            | "win64"
            | "win32"
            | "current"
            | "current_new"
            | "apps"
            | "application"
            | "main"
            | "program"
            | "release"
    ) {
        return true;
    }
    if let Some(rest) = s.strip_prefix("app-").or_else(|| s.strip_prefix('v')) {
        if rest.chars().next().is_some_and(|c| c.is_ascii_digit())
            && rest.contains('.')
            && rest
                .chars()
                .all(|c| c.is_ascii_digit() || c == '.' || c == '-' || c == '_')
        {
            return true;
        }
    }
    // Pure numeric version directory like `4.0.3.22`, `12.1.0.17827`, `9.9.18-32920`.
    s.chars().next().is_some_and(|c| c.is_ascii_digit())
        && s.contains('.')
        && s.chars()
            .all(|c| c.is_ascii_digit() || c == '.' || c == '-' || c == '_')
}

fn app_install_dir_prefix(exe_key: &str) -> Option<String> {
    let parts: Vec<&str> = exe_key.split('\\').filter(|s| !s.is_empty()).collect();
    if parts.len() < 4 || parts[0].len() != 2 || !parts[0].ends_with(':') {
        return None;
    }
    let mut dirs = parts[..parts.len() - 1].to_vec();
    // Strip up to 3 trailing version/runtime subdirectories (e.g. `Weixin\4.0.3.22`,
    // `WPS Office\12.1.0.17827\office6`, `QQNT\versions\9.9.18-32920`, `Discord\app-1.0.9167`)
    // while keeping at least the concrete `<Vendor>\<App>` or `Program Files\<App>` folder.
    for _ in 0..3 {
        if dirs.len() < 4 {
            break;
        }
        let Some(&last) = dirs.last() else {
            break;
        };
        if !is_version_or_runtime_subdir(last) {
            break;
        }
        let next_len = dirs.len() - 1;
        let second = dirs[1];
        if next_len == 2 {
            break;
        }
        if next_len == 3
            && (second == "windows" || second == "users" || second == "programdata")
        {
            break;
        }
        if second == "users" && next_len <= 5 && dirs.get(3).copied() == Some("appdata") {
            break;
        }
        dirs.pop();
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
            | "applicationframewindow"
            | "windows.ui.core.corewindow"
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

/// Identifies WeChat desktop executables (`Weixin.exe` 4.x / `WeChat.exe` 3.x).
pub fn is_wechat_executable(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    let base = exe_basename(&norm);
    matches!(base, "weixin.exe" | "wechat.exe" | "wechatapp.exe")
}

/// Identifies Tencent QQ / QQNT / TIM executables whose binary supports multi-login instances.
/// Re-launching `QQ.exe` via `ShellExecuteW` spawns a brand-new login window instead of restoring
/// an already-logged-in tray window, so QQ must be woken via native tray UIA or `Ctrl+Alt+Z`.
pub fn is_qq_executable(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    let base = exe_basename(&norm);
    matches!(base, "qq.exe" | "qqsclauncher.exe" | "qqsc.exe" | "tim.exe")
}

/// Identifies desktop chat clients that users commonly sign into with multiple simultaneous
/// accounts (separate OS PIDs & tray icons sharing the same executable path).
pub fn is_multi_account_chat_exe(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    let base = exe_basename(&norm);
    matches!(
        base,
        "qq.exe"
            | "qqsclauncher.exe"
            | "qqsc.exe"
            | "tim.exe"
            | "weixin.exe"
            | "wechat.exe"
            | "wechatapp.exe"
            | "wxwork.exe"
            | "dingtalk.exe"
            | "feishu.exe"
            | "lark.exe"
            | "telegram.exe"
    )
}

/// Identifies heavy GPU / Android emulator / kernel anti-cheat executables where cross-process
/// `PrintWindow` can stall or deadlock the calling thread for seconds.
pub fn is_unsafe_thumbnail_target(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() {
        return false;
    }
    let base = exe_basename(&norm);
    const UNSAFE_TOKENS: &[&str] = &[
        "mumu",
        "nemudisplay",
        "nemuheadless",
        "nemuplayer",
        "leagueclient",
        "league of legends",
        "riotclient",
        "vanguard",
        "vgtray",
        "valorant",
        "bluestacks",
        "hd-player",
        "ldplayer",
        "dnplayer",
        "nox.exe",
        "noxvmhandle",
        "memu",
        "wegame",
        "tgp_daemon",
        "anticheat",
    ];
    UNSAFE_TOKENS.iter().any(|t| base.contains(t) || norm.contains(t))
}

/// Returns true for Windows built-in or third-party single-instance diagnostic/admin tools that
/// run elevated (High IL) and cleanly bring their existing window to the foreground when invoked
/// again through `ShellExecuteW` if UIPI blocks medium-IL `SetForegroundWindow`.
pub fn is_single_instance_elevated_tool(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    let base = exe_basename(&norm);
    matches!(
        base,
        "taskmgr.exe"
            | "procexp.exe"
            | "procexp64.exe"
            | "procexp64a.exe"
            | "systeminformer.exe"
            | "processhacker.exe"
            | "resmon.exe"
            | "perfmon.exe"
    )
}

/// Guards `quit_tray_app` so core Windows shell/system processes can never be terminated from the
/// Dock tray context menu.
pub fn is_protected_quit_target(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() || !norm.ends_with(".exe") {
        return true;
    }
    if norm.starts_with("c:\\windows\\system32\\")
        || norm.starts_with("c:\\windows\\syswow64\\")
        || norm == "c:\\windows\\explorer.exe"
    {
        return true;
    }
    let base = exe_basename(&norm);
    matches!(
        base,
        "explorer.exe"
            | "svchost.exe"
            | "csrss.exe"
            | "lsass.exe"
            | "winlogon.exe"
            | "wininit.exe"
            | "services.exe"
            | "dwm.exe"
            | "sihost.exe"
            | "smss.exe"
            | "system"
            | "ctfmon.exe"
            | "taskhostw.exe"
            | "shellexperiencehost.exe"
            | "startmenuexperiencehost.exe"
            | "securityhealthsystray.exe"
            | "securityhealthservice.exe"
    )
}

/// Returns true for Qt/WeChat tray-hosted windows where forcing Win32 `ShowWindow` from outside
/// leaves Qt's internal `QWidget::isVisible()` state false and freezes the repainted frame.
pub fn is_qt_or_wechat_tray_app(exe_key: &str, class_name: &str) -> bool {
    if is_wechat_executable(exe_key) {
        return true;
    }
    let cls = class_name.to_ascii_lowercase();
    cls.contains("qwindowicon")
        || cls.contains("mmui::")
        || cls.contains("wechatmainwnd")
        || cls.starts_with("qt5")
        || cls.starts_with("qt6")
}

/// Builds normalized candidate tooltip names used to locate an application's own system tray icon.
pub fn build_tray_match_candidates(exe_key: &str, hidden_title: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let mut push_unique = |raw: &str| {
        let norm = raw.trim().to_ascii_lowercase();
        if !norm.is_empty() && !out.contains(&norm) {
            out.push(norm);
        }
    };
    let clean_hidden = hidden_title.trim();
    if !clean_hidden.is_empty() && clean_hidden.chars().count() <= 40 {
        push_unique(clean_hidden);
    }
    let norm_exe = executable_key(exe_key);
    let base = exe_basename(&norm_exe);
    let aliases: &[&str] = match base {
        "weixin.exe" | "wechat.exe" | "wechatapp.exe" => &["微信", "wechat", "weixin"],
        "qq.exe" | "qqsclauncher.exe" => &["qq"],
        "wxwork.exe" => &["企业微信", "wecom", "wxwork"],
        "dingtalk.exe" | "dingtalklauncher.exe" => &["钉钉", "dingtalk"],
        "feishu.exe" | "lark.exe" => &["飞书", "feishu", "lark"],
        "cloudmusic.exe" => &["网易云音乐", "cloudmusic"],
        "qqmusic.exe" => &["qq音乐", "qqmusic"],
        "kugou.exe" => &["酷狗音乐", "kugou"],
        "steam.exe" => &["steam"],
        "discord.exe" => &["discord"],
        "telegram.exe" => &["telegram"],
        "baidunetdisk.exe" => &["百度网盘"],
        "thunder.exe" | "thunderstart.exe" => &["迅雷", "thunder"],
        "heybox.exe" | "heyboxacc.exe" | "xiaoheihe.exe" => &["小黑盒", "heybox"],
        "clash-verge.exe" | "clash for windows.exe" | "clash-nyanpasu.exe" | "mihomo-party.exe" => {
            &["clash", "clash verge", "mihomo"]
        }
        "v2rayn.exe" => &["v2rayn", "v2ray"],
        "snipaste.exe" => &["snipaste"],
        "pixpin.exe" => &["pixpin"],
        "epicgameslauncher.exe" => &["epic games", "epic"],
        "battle.net.exe" => &["战网", "battle.net"],
        "kook.exe" => &["kook", "开黑啦"],
        "hyp.exe" | "hoyoplay.exe" => &["米哈游启动器", "hoyoplay", "米哈游", "hyp"],
        "wegame.exe" => &["wegame"],
        _ => {
            if norm_exe.contains("hoyoplay") || norm_exe.contains("mihoyo") {
                &["米哈游启动器", "hoyoplay", "米哈游"]
            } else {
                &[]
            }
        }
    };
    for &alias in aliases {
        push_unique(alias);
    }
    if let Some(stem) = Path::new(base).file_stem().and_then(|s| s.to_str()) {
        let low = stem.to_ascii_lowercase();
        if low.len() >= 2
            && !matches!(
                low.as_str(),
                "launcher" | "start" | "update" | "updater" | "app" | "main" | "client" | "bin"
            )
        {
            push_unique(&low);
        }
    }
    out
}

/// Scores whether a system tray icon's accessible tooltip name belongs to one of `candidates`.
pub fn tray_button_matches_candidates(button_name: &str, candidates: &[String]) -> Option<i32> {
    let raw = button_name.trim().to_ascii_lowercase();
    if raw.is_empty() {
        return None;
    }
    let mut best: Option<i32> = None;
    for cand in candidates {
        if cand.is_empty() {
            continue;
        }
        let score = if raw == *cand {
            Some(100)
        } else if let Some(rest) = raw.strip_prefix(cand.as_str()) {
            let next = rest.chars().next();
            if matches!(
                next,
                Some(' ' | '(' | '（' | '-' | ':' | '：' | '[' | '【' | '\n' | '\r')
            ) {
                Some(85)
            } else {
                None
            }
        } else {
            None
        };
        if let Some(s) = score {
            if best.map(|b| s > b).unwrap_or(true) {
                best = Some(s);
            }
        }
    }
    best
}

/// Matches the Windows 11 / Windows 10 "Show hidden icons" chevron button in `Shell_TrayWnd`.
pub fn is_overflow_chevron_button(automation_id: &str, name: &str) -> bool {
    let aid = automation_id.trim().to_ascii_lowercase();
    if aid == "systemtrayicon" || aid == "chevron" || aid == "notificationchevron" {
        return true;
    }
    let low = name.trim().to_ascii_lowercase();
    low.contains("显示隐藏的图标")
        || low.contains("show hidden icons")
        || low.contains("notification chevron")
        || low.contains("隐藏图标")
}

/// Strips Windows 10 / Windows 11 localized running-window suffixes from a Taskbar button
/// accessible name (e.g. `"燕云十六声 - 1 个运行窗口"` or `"Task Manager - 1 running window"`),
/// returning `(clean_base_name, parsed_running_window_count)`.
pub fn strip_taskbar_button_suffix(name: &str) -> (String, Option<u32>) {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return (String::new(), None);
    }
    let parse_count_phrase = |raw_suffix: &str| -> Option<u32> {
        let s = raw_suffix.trim().to_ascii_lowercase();
        if s == "正在运行" || s == "running" {
            return Some(1);
        }
        for marker in ["个运行窗口", "running windows", "running window"] {
            if let Some(num_part) = s.strip_suffix(marker) {
                let digits = num_part.trim();
                if let Ok(n) = digits.parse::<u32>() {
                    return Some(n);
                }
            }
        }
        None
    };
    if let Some((head, tail)) = trimmed.rsplit_once(" - ") {
        if let Some(count) = parse_count_phrase(tail) {
            return (head.trim().to_string(), Some(count));
        }
    }
    for (open, close) in [('(', ')'), ('（', '）')] {
        if let Some(inner_tail) = trimmed.strip_suffix(close) {
            if let Some((head, tail)) = inner_tail.rsplit_once(open) {
                if let Some(count) = parse_count_phrase(tail) {
                    return (head.trim().to_string(), Some(count));
                }
            }
        }
    }
    (trimmed.to_string(), None)
}

fn is_generic_launcher_exe_name(base_low: &str) -> bool {
    matches!(
        base_low,
        "launcher.exe"
            | "client.exe"
            | "game.exe"
            | "start.exe"
            | "app.exe"
            | "main.exe"
            | "bootstrap.exe"
            | "updater.exe"
            | "loader.exe"
            | "shell.exe"
            | "bin.exe"
    )
}

fn is_generic_parent_folder(folder_low: &str) -> bool {
    matches!(
        folder_low,
        "" | "bin"
            | "bin64"
            | "win32"
            | "win64"
            | "win64r"
            | "x64"
            | "x86"
            | "binaries"
            | "release"
            | "client"
            | "app"
            | "program files"
            | "program files (x86)"
            | "windows"
            | "system32"
            | "syswow64"
            | "games"
    )
}

/// Scores whether a Windows Taskbar (`Shell_TrayWnd` / `Shell_SecondaryTrayWnd`) UIA element
/// represents the running app button for `(exe_path, window_title)`. Returns `Some(score)`
/// (`score >= 100`) for confident app-button matches and `None` for system chrome or tray icons.
pub fn score_taskbar_app_button(
    automation_id: &str,
    name: &str,
    exe_path: &str,
    window_title: &str,
) -> Option<i32> {
    if is_overflow_chevron_button(automation_id, name) {
        return None;
    }
    let aid_low = automation_id.trim().to_ascii_lowercase();
    if matches!(
        aid_low.as_str(),
        "startbutton"
            | "searchbutton"
            | "taskviewbutton"
            | "widgetsbutton"
            | "showdesktop"
            | "systemtrayicon"
            | "notifyitemicon"
            | "chevron"
            | "notificationchevron"
            | "clockbutton"
            | "volume"
            | "network"
            | "battery"
            | "taskbarframerepeater"
    ) || aid_low.contains("notify")
        || aid_low.contains("tray")
        || aid_low.contains("chevron")
        || aid_low.contains("clock")
    {
        return None;
    }

    let is_appid = aid_low.starts_with("appid:");
    let exe_norm = exe_path.trim().replace('/', "\\").to_ascii_lowercase();
    let exe_base = exe_basename(&exe_norm);
    let exe_stem = exe_base.strip_suffix(".exe").unwrap_or(exe_base);
    let exe_parent = exe_norm
        .rsplit_once('\\')
        .and_then(|(dir, _)| dir.rsplit('\\').next())
        .unwrap_or("");
    let generic_exe = is_generic_launcher_exe_name(exe_base);

    let mut score: i32 = 0;

    if is_appid && !exe_norm.is_empty() {
        let appid_val = aid_low
            .strip_prefix("appid:")
            .unwrap_or("")
            .trim()
            .replace('/', "\\");
        if !appid_val.is_empty() {
            let parent_suffix = if !exe_parent.is_empty() && !is_generic_parent_folder(exe_parent) {
                Some(format!("\\{exe_parent}\\{exe_base}"))
            } else {
                None
            };
            if appid_val == exe_norm {
                score += 300;
            } else if parent_suffix
                .as_deref()
                .is_some_and(|suf| appid_val.ends_with(suf))
            {
                score += 260;
            } else if !exe_base.is_empty()
                && (appid_val == exe_base || appid_val.ends_with(&format!("\\{exe_base}")))
            {
                let appid_parent = appid_val
                    .rsplit_once('\\')
                    .and_then(|(dir, _)| dir.rsplit('\\').next())
                    .unwrap_or("");
                let conflicting_parent = !exe_parent.is_empty()
                    && !appid_parent.is_empty()
                    && !is_generic_parent_folder(exe_parent)
                    && !is_generic_parent_folder(appid_parent)
                    && appid_parent != exe_parent;
                if !conflicting_parent {
                    score += if generic_exe { 40 } else { 190 };
                }
            } else if !generic_exe
                && exe_stem.len() >= 3
                && appid_val
                    .split(['\\', '/', '.', '!', '_', '-', ' '])
                    .any(|tok| tok == exe_stem)
            {
                score += 90;
            }
        }
    }

    let (clean_name, running_count) = strip_taskbar_button_suffix(name);
    let btn_low = clean_name.trim().to_ascii_lowercase();
    let title_low = window_title.trim().to_ascii_lowercase();

    let min_meaningful_len = |s: &str| -> bool {
        let count = s.chars().count();
        if s.is_ascii() {
            count >= 3
        } else {
            count >= 2
        }
    };
    let min_contains_len = |s: &str| -> bool {
        let count = s.chars().count();
        if s.is_ascii() {
            count >= 4
        } else {
            count >= 2
        }
    };

    let mut title_score: i32 = 0;
    if !btn_low.is_empty() && !title_low.is_empty() {
        if btn_low == title_low {
            title_score = 220;
        } else {
            let shorter = if btn_low.len() <= title_low.len() {
                btn_low.as_str()
            } else {
                title_low.as_str()
            };
            if min_meaningful_len(shorter)
                && (title_low.starts_with(&btn_low) || btn_low.starts_with(&title_low))
            {
                title_score = 150;
            } else if min_contains_len(shorter)
                && (title_low.contains(&btn_low) || btn_low.contains(&title_low))
            {
                title_score = 110;
            }
        }
    }
    if title_score == 0 && !btn_low.is_empty() {
        let fallback_key = if !generic_exe && min_meaningful_len(exe_stem) {
            exe_stem
        } else if !is_generic_parent_folder(exe_parent) && min_meaningful_len(exe_parent) {
            exe_parent
        } else {
            ""
        };
        if !fallback_key.is_empty() {
            if btn_low == fallback_key {
                title_score = 105;
            } else if btn_low.starts_with(fallback_key) {
                title_score = 75;
            }
        }
    }
    score += title_score;

    if score == 0 {
        return None;
    }
    if is_appid {
        score += 30;
    }
    if let Some(c) = running_count {
        if c == 1 {
            score += 20;
        } else if c >= 2 {
            score -= 25;
        }
    }
    (score >= 100).then_some(score)
}

/// Canonical display name for popular Windows apps that commonly minimize to the system tray
/// when closed with X (even if they hide or destroy their main top-level window).
pub fn known_tray_resident_app_name(exe_key: &str) -> Option<&'static str> {
    let norm = executable_key(exe_key);
    match exe_basename(&norm) {
        "heybox.exe" | "heyboxacc.exe" | "xiaoheihe.exe" => Some("小黑盒"),
        "weixin.exe" | "wechat.exe" | "wechatapp.exe" => Some("微信"),
        "qq.exe" | "qqsclauncher.exe" => Some("QQ"),
        "tim.exe" => Some("TIM"),
        "wxwork.exe" => Some("企业微信"),
        "dingtalk.exe" | "dingtalklauncher.exe" => Some("钉钉"),
        "feishu.exe" | "lark.exe" => Some("飞书"),
        "steam.exe" => Some("Steam"),
        "cloudmusic.exe" => Some("网易云音乐"),
        "qqmusic.exe" => Some("QQ音乐"),
        "kugou.exe" => Some("酷狗音乐"),
        "kuwo.exe" => Some("酷我音乐"),
        "discord.exe" => Some("Discord"),
        "telegram.exe" => Some("Telegram"),
        "spotify.exe" => Some("Spotify"),
        "clash-verge.exe" | "clash for windows.exe" | "clash-nyanpasu.exe" | "mihomo-party.exe" => {
            Some("Clash")
        }
        "v2rayn.exe" => Some("v2rayN"),
        "baidunetdisk.exe" => Some("百度网盘"),
        "aliyunpan.exe" | "adrive.exe" => Some("阿里云盘"),
        "thunder.exe" | "thunderstart.exe" => Some("迅雷"),
        "snipaste.exe" => Some("Snipaste"),
        "pixpin.exe" => Some("PixPin"),
        "epicgameslauncher.exe" => Some("Epic Games"),
        "battle.net.exe" => Some("暴雪战网"),
        "uu.exe" | "uubooster.exe" => Some("UU加速器"),
        "leigod.exe" | "leishen.exe" => Some("雷神加速器"),
        "kook.exe" => Some("KOOK"),
        "yy.exe" => Some("YY语音"),
        "obs64.exe" => Some("OBS Studio"),
        "potplayermini64.exe" | "potplayermini.exe" => Some("PotPlayer"),
        "obsidian.exe" => Some("Obsidian"),
        "everything.exe" | "everything64.exe" => Some("Everything"),
        "todesk.exe" => Some("ToDesk"),
        "anydesk.exe" => Some("AnyDesk"),
        "rustdesk.exe" => Some("RustDesk"),
        "sunloginclient.exe" | "orayremote.exe" => Some("向日葵远程控制"),
        "parsec.exe" => Some("Parsec"),
        "utools.exe" => Some("uTools"),
        "listary.exe" => Some("Listary"),
        "sharex.exe" => Some("ShareX"),
        "flameshot.exe" => Some("Flameshot"),
        "ditto.exe" => Some("Ditto"),
        "nekoray.exe" | "nekobox.exe" => Some("NekoRay"),
        "motrix.exe" => Some("Motrix"),
        "qbittorrent.exe" => Some("qBittorrent"),
        "hyp.exe" | "hoyoplay.exe" => Some("米哈游启动器"),
        "wegame.exe" => Some("WeGame"),
        _ => {
            if norm.contains("hoyoplay") || (norm.contains("mihoyo") && exe_basename(&norm) == "launcher.exe") {
                Some("米哈游启动器")
            } else {
                None
            }
        }
    }
}

/// Strictly filters system services, shell chrome, helper/updater subprocesses, and multi-window
/// browsers/editors/terminals so the Dock background tray strip never shows noisy invisible helpers.
pub fn is_hidden_tray_resident_noise(exe_key: &str, title: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() {
        return true;
    }
    let base = exe_basename(&norm);
    const RESIDENT_NOISE: &[&str] = &[
        "explorer.exe",
        "msedgewebview2.exe",
        "webviewhost.exe",
        "svchost.exe",
        "conhost.exe",
        "dllhost.exe",
        "sihost.exe",
        "ctfmon.exe",
        "smartscreen.exe",
        "taskhostw.exe",
        "dwm.exe",
        "fontdrvhost.exe",
        "spoolsv.exe",
        "lsass.exe",
        "csrss.exe",
        "services.exe",
        "winlogon.exe",
        "consent.exe",
        "msiexec.exe",
        "wuauclt.exe",
        "tiworker.exe",
        "trustedinstaller.exe",
        "backgroundtaskhost.exe",
        "compattelrunner.exe",
        "gamebar.exe",
        "gamebarftserver.exe",
        "securityhealthsystray.exe",
        "securityhealthservice.exe",
        "phoneexperiencehost.exe",
        "msedge.exe",
        "chrome.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
        "arc.exe",
        "code.exe",
        "cursor.exe",
        "windowsterminal.exe",
        "powershell.exe",
        "pwsh.exe",
        "cmd.exe",
        "notepad.exe",
        "calc.exe",
        "calculatorapp.exe",
        "mspaint.exe",
        "snippingtool.exe",
        "taskmgr.exe",
        "regedit.exe",
        "mmc.exe",
        "crashpad_handler.exe",
        "update.exe",
        "updater.exe",
        "steamwebhelper.exe",
        "cefprocess.exe",
        "qcef.exe",
        "qqprotect.exe",
        "txplatform.exe",
        "qqguild.exe",
        "wechatappex.exe",
        "wechatplayer.exe",
        "wechatbrowser.exe",
        "wechatocr.exe",
        "wechatutility.exe",
        "heyboxhelper.exe",
        "nvdisplay.container.exe",
        "nvcontainer.exe",
        "nvidia overlay.exe",
        "nvidia share.exe",
        "nvidia web helper.exe",
        "nvsphelper64.exe",
        "radeonsoftware.exe",
        "amdrsserv.exe",
        "rtkauduservice64.exe",
        "ravbg64.exe",
        "igfxem.exe",
        "igfxtray.exe",
        "igfxpers.exe",
        "igfxhk.exe",
        "nahimicservice.exe",
        "nahimicsvc64.exe",
        "applicationframehost.exe",
        "systemsettings.exe",
        "winstore.app.exe",
        "microsoft.photos.exe",
        "photos.exe",
        "photosapp.exe",
        "widgets.exe",
        "widgetboard.exe",
        "widgetservice.exe",
        "searchhost.exe",
        "searchapp.exe",
        "startmenuexperiencehost.exe",
        "shellexperiencehost.exe",
        "textinputhost.exe",
        "lockapp.exe",
        "runtimebroker.exe",
        "useroobebroker.exe",
        "crossdevice.exe",
        "crossdeviceresume.exe",
        "screenclippinghost.exe",
        "xboxapp.exe",
        "gamebarpresencewriter.exe",
        "officeclicktorun.exe",
        "sdxhelper.exe",
        "msedge_proxy.exe",
        "microsoftedgeupdate.exe",
        "googleupdate.exe",
        "lghub_agent.exe",
        "lghub_updater.exe",
        "armourycrate.service.exe",
        "armourycratesessionhelper.exe",
        "rzsdkservice.exe",
        "vgc.exe",
        "vgtray.exe",
        "riotclientservices.exe",
        "riotclientux.exe",
        "riotclientuxrender.exe",
        "tgp_daemon.exe",
        "tenio.exe",
        "tphelper.exe",
        "ace-tray.exe",
        "mumuheadless.exe",
        "nemuhd.exe",
        "sogoucloud.exe",
    ];
    if RESIDENT_NOISE.contains(&base) {
        return true;
    }
    // Suspended Windows Store / UWP sandbox apps live under WindowsApps or SystemApps and
    // never belong in the Win32 system tray unless explicitly matched as a known tray app.
    let is_known = known_tray_resident_app_name(&norm).is_some();
    if !is_known
        && (norm.contains("\\windowsapps\\")
            || norm.contains("\\windows\\systemapps\\")
            || norm.starts_with("c:\\windows\\"))
    {
        return true;
    }
    if !is_known
        && (base.contains("crashpad")
            || base.contains("crashreporter")
            || base.contains("helper")
            || base.contains("service")
            || base.contains("daemon")
            || base.contains("updater")
            || base.contains("broker")
            || base.contains("webview")
            || base.contains("overlay")
            || base.contains("telemetry")
            || base.contains("watchdog")
            || base.contains("subprocess"))
    {
        return true;
    }
    let low_title = title.trim().to_ascii_lowercase();
    if low_title == "default ime" || low_title == "msctfime ui" || low_title.contains("gdi+ window") {
        return true;
    }
    false
}

/// Returns true when re-launching an already-running executable via `ShellExecuteW("open")`
/// safely invokes the app's own single-instance window-restore handler instead of spawning a
/// duplicate window (works even when `Shell_TrayWnd` is fully hidden or the icon is in overflow).
pub fn supports_single_instance_tray_reopen(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() || !norm.ends_with(".exe") {
        return false;
    }
    // QQ / QQNT / TIM allow multiple concurrent login instances; running the executable again
    // launches a second login window instead of waking the tray-minimized session.
    if is_qq_executable(&norm) {
        return false;
    }
    let base = exe_basename(&norm);
    const MULTI_INSTANCE_DENY: &[&str] = &[
        "qq.exe",
        "qqsclauncher.exe",
        "qqsc.exe",
        "tim.exe",
        "winword.exe",
        "excel.exe",
        "powerpnt.exe",
        "onenote.exe",
        "photoshop.exe",
        "devenv.exe",
        "idea64.exe",
        "pycharm64.exe",
        "webstorm64.exe",
        "rider64.exe",
        "goland64.exe",
        "clion64.exe",
        "zed.exe",
        "sublime_text.exe",
        "notepad++.exe",
        "vlc.exe",
        "wt.exe",
        // HoYoPlay / miHoYo launcher runs UAC-elevated; re-executing spawns a fresh UAC prompt every time.
        "hyp.exe",
        "hoyoplay.exe",
    ];
    if MULTI_INSTANCE_DENY.contains(&base) {
        return false;
    }
    if norm.contains("hoyoplay") || norm.contains("mihoyo") {
        return false;
    }
    if known_tray_resident_app_name(&norm).is_some() {
        return true;
    }
    if is_hidden_tray_resident_noise(&norm, "") {
        return false;
    }
    true
}

/// Returns true for known single-instance tray-resident applications (e.g. Everything, ToDesk,
/// AnyDesk, RustDesk, Clash, Snipaste, Discord, Spotify, etc.) that safely wake their own
/// main window via single-instance IPC (`ShellExecuteW`) without opening Windows' native
/// overflow tray popup (avoiding Win11 `TopLevelWindowForOverflowXamlIsland` flash/stuck bugs).
pub fn prefers_silent_single_instance_before_overflow(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() || !supports_single_instance_tray_reopen(&norm) {
        return false;
    }
    if is_qq_executable(&norm)
        || is_wechat_executable(&norm)
        || exe_basename(&norm) == "steam.exe"
    {
        return false;
    }
    known_tray_resident_app_name(&norm).is_some()
}

/// Combined validator used when discovering hidden tray-resident desktop applications.
#[allow(clippy::too_many_arguments)]
pub fn is_valid_hidden_tray_candidate(
    exe_path: &str,
    class_name: &str,
    title: &str,
    width: i32,
    height: i32,
    has_frame_style: bool,
    is_app_window: bool,
    own_exe: &str,
) -> bool {
    if is_noise_executable(exe_path, class_name, own_exe)
        || is_hidden_tray_resident_noise(exe_path, title)
    {
        return false;
    }
    score_hidden_tray_window(class_name, title, width, height, has_frame_style, is_app_window)
        .is_some()
}

/// Identifies popular desktop music player executables (including Chinese players whose desktop
/// builds often disable Windows SMTC by default, such as NetEase Cloud Music, QQ Music, Kugou).
pub fn is_known_music_player_exe(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    matches!(
        exe_basename(&norm),
        "cloudmusic.exe"
            | "qqmusic.exe"
            | "kugou.exe"
            | "kuwo.exe"
            | "qishui.exe"
            | "sodamusic.exe"
            | "lx-music-desktop.exe"
            | "yesplaymusic.exe"
            | "spotify.exe"
            | "musicbee.exe"
            | "foobar2000.exe"
            | "applemusic.exe"
            | "aimp.exe"
    )
}

/// Parses a desktop music player's main window title (e.g. NetEase Cloud Music `"夜曲 - 周杰伦"`,
/// QQ Music `"晴天 - 周杰伦 - QQ音乐"`) into `(title, artist)`, rejecting idle/shell/lyrics titles.
pub fn parse_music_window_title(exe_key: &str, raw_title: &str) -> Option<(String, String)> {
    if !is_known_music_player_exe(exe_key) {
        return None;
    }
    let mut t = clean_title(raw_title, 128);
    if t.is_empty() {
        return None;
    }
    for suffix in [
        " - 网易云音乐",
        " — 网易云音乐",
        " - NetEase Cloud Music",
        " - QQ音乐",
        " - 酷狗音乐",
        " - 酷我音乐",
        " - 汽水音乐",
        " - LX Music",
        " - YesPlayMusic",
        " - MusicBee",
        " - foobar2000",
        " - Spotify",
    ] {
        if let Some(head) = t.strip_suffix(suffix) {
            t = head.trim().to_string();
        }
    }
    let low = t.to_ascii_lowercase();
    if t.is_empty()
        || matches!(
            low.as_str(),
            "网易云音乐"
                | "netease cloud music"
                | "cloudmusic"
                | "qq音乐"
                | "qqmusic"
                | "酷狗音乐"
                | "酷我音乐"
                | "汽水音乐"
                | "桌面歌词"
                | "歌词"
                | "迷你模式"
                | "mini"
                | "spotify"
                | "spotify free"
                | "spotify premium"
                | "lx music"
                | "落雪音乐"
                | "yesplaymusic"
                | "musicbee"
                | "foobar2000"
                | "apple music"
                | "aimp"
        )
        || low.contains("桌面歌词")
        || low.contains("登录")
        || low.contains("login")
    {
        return None;
    }
    for sep in [" - ", " — ", " – "] {
        if let Some((left, right)) = t.split_once(sep) {
            let title = clean_title(left, 96);
            let artist = clean_title(right, 64);
            if !title.is_empty() {
                return Some((title, artist));
            }
        }
    }
    Some((clean_title(&t, 96), String::new()))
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
    use windows::core::{Interface, GUID, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{
        BOOL, CloseHandle, COLORREF, E_ACCESSDENIED, HANDLE, HWND, LPARAM, POINT, RECT, WPARAM,
    };
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, InvalidateRect, MonitorFromPoint, MonitorFromWindow, MONITORINFO,
        MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::Security::{
        GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
    };
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, STGM_READ,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        AttachThreadInput, GetCurrentProcess, GetCurrentThreadId, OpenProcess, OpenProcessToken,
        QueryFullProcessImageNameW, TerminateProcess, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationInvokePattern, TreeScope_Descendants,
        UIA_ButtonControlTypeId, UIA_InvokePatternId, UIA_ListItemControlTypeId,
        UIA_MenuItemControlTypeId,
    };
    use windows::Win32::UI::HiDpi::{
        SetThreadDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, IsWindowEnabled, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE,
        KEYBDINPUT, KEYEVENTF_KEYUP, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEINPUT,
        VIRTUAL_KEY, VK_B, VK_CONTROL, VK_ESCAPE, VK_LEFT, VK_LWIN, VK_MENU, VK_RIGHT, VK_RWIN,
        VK_SHIFT, VK_TAB,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::UI::Shell::{IShellItem2, IShellLinkW, SHCreateItemFromParsingName, ShellLink};
    use windows::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, BringWindowToTop, EnumChildWindows, EnumWindows, FindWindowW,
        GetClassNameW, GetCursorPos, GetForegroundWindow, GetLastActivePopup,
        GetLayeredWindowAttributes, GetWindow, GetWindowLongW, GetWindowPlacement, GetWindowRect,
        GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsHungAppWindow, IsIconic,
        IsWindow, IsWindowVisible, PostMessageW, SendMessageTimeoutW, SetCursorPos,
        SetForegroundWindow, SetLayeredWindowAttributes, SetWindowLongW, SetWindowPos, ShowWindow,
        ShowWindowAsync, ASFW_ANY, GWL_EXSTYLE, GWL_STYLE, GW_OWNER, HWND_NOTOPMOST, HWND_TOPMOST,
        LAYERED_WINDOW_ATTRIBUTES_FLAGS, LWA_ALPHA, SC_CLOSE, SC_RESTORE, SMTO_ABORTIFHUNG,
        SWP_ASYNCWINDOWPOS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
        SWP_NOZORDER, SWP_SHOWWINDOW, SW_HIDE, SW_MINIMIZE, SW_RESTORE, SW_SHOWNA, SW_SHOWNORMAL,
        WINDOWPLACEMENT, WM_ACTIVATE, WM_ACTIVATEAPP, WM_CANCELMODE, WM_CLOSE, WM_NULL,
        WM_SYSCOMMAND, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_MINIMIZEBOX, WS_SYSMENU, WS_THICKFRAME,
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

    pub fn query_process_exe_key_for_hwnd(hwnd_raw: usize) -> Option<String> {
        if hwnd_raw == 0 {
            return None;
        }
        let hwnd = HWND(hwnd_raw as *mut std::ffi::c_void);
        unsafe {
            if !IsWindow(hwnd).as_bool() {
                return None;
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 {
                return None;
            }
            let raw_exe = query_process_path(pid);
            let k = executable_key(&raw_exe);
            if k.is_empty() { None } else { Some(k) }
        }
    }

    pub fn list_windows(own_pid: u32, own_exe: &str) -> WindowListResult {
        list_windows_with_attention(own_pid, own_exe, &HashSet::new(), &HashSet::new())
    }

    pub fn list_windows_with_attention(
        own_pid: u32,
        own_exe: &str,
        flashing_hwnds: &HashSet<usize>,
        flashing_exes: &HashSet<String>,
    ) -> WindowListResult {
        struct Ctx<'a> {
            own_pid: u32,
            own_exe: String,
            fg: HWND,
            assigned_frontmost: bool,
            seen: HashSet<isize>,
            flashing_hwnds: &'a HashSet<usize>,
            results: Vec<WindowRecord>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx<'_>);
            if ctx.results.len() >= 120 {
                return BOOL(0);
            }
            if !IsWindowVisible(hwnd).as_bool()
                || IsHungAppWindow(hwnd).as_bool()
                || !ctx.seen.insert(hwnd.0 as isize)
            {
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
            if IsHungAppWindow(hwnd).as_bool() || is_cloaked(hwnd) {
                return BOOL(1);
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 {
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
            let unread_count = extract_unread_count_from_title(&title);
            let is_flashing = !active && ctx.flashing_hwnds.contains(&(hwnd.0 as usize));
            let attention = is_flashing || unread_count > 0;
            let mut opacity = 100u8;
            if (ex & WS_EX_LAYERED.0) != 0 {
                let mut cr = COLORREF(0);
                let mut alpha = 255u8;
                let mut flags = LAYERED_WINDOW_ATTRIBUTES_FLAGS(0);
                if GetLayeredWindowAttributes(
                    hwnd,
                    Some(&mut cr),
                    Some(&mut alpha),
                    Some(&mut flags),
                )
                .is_ok()
                    && (flags.0 & LWA_ALPHA.0) != 0
                {
                    opacity = ((alpha as f64 / 255.0) * 100.0).round().clamp(30.0, 100.0) as u8;
                }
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
                topmost: (ex & WS_EX_TOPMOST.0) != 0,
                opacity,
                attention,
                unread_count,
            });
            BOOL(1)
        }

        let fg = unsafe { GetForegroundWindow() };
        let fg_exe = query_process_exe_key_for_hwnd(fg.0 as usize).unwrap_or_default();
        let mut ctx = Ctx {
            own_pid,
            own_exe: own_exe.to_string(),
            fg,
            assigned_frontmost: false,
            seen: HashSet::new(),
            flashing_hwnds,
            results: Vec::new(),
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx<'_> as isize));
        }
        let attention_exes: Vec<String> = flashing_exes
            .iter()
            .filter(|k| *k != &fg_exe)
            .cloned()
            .collect();
        WindowListResult {
            windows: ctx.results,
            attention_exes,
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

    /// Returns true if `pid` runs with an elevated (administrator) token. When a medium-IL Dock
    /// tries to inspect a High-IL process token, `OpenProcessToken` may also return access denied,
    /// which likewise indicates UIPI elevation isolation.
    fn is_process_elevated(pid: u32) -> bool {
        if pid == 0 {
            return false;
        }
        unsafe {
            let Ok(proc_h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return false;
            };
            let mut token = HANDLE::default();
            let opened = OpenProcessToken(proc_h, TOKEN_QUERY, &mut token).is_ok();
            let _ = CloseHandle(proc_h);
            if !opened {
                // On Windows, a non-elevated process calling OpenProcessToken on an elevated
                // process fails with ERROR_ACCESS_DENIED.
                return true;
            }
            let mut elev = TOKEN_ELEVATION::default();
            let mut ret_len = 0u32;
            let ok = GetTokenInformation(
                token,
                TokenElevation,
                Some(&mut elev as *mut TOKEN_ELEVATION as *mut std::ffi::c_void),
                std::mem::size_of::<TOKEN_ELEVATION>() as u32,
                &mut ret_len,
            )
            .is_ok();
            let _ = CloseHandle(token);
            ok && elev.TokenIsElevated != 0
        }
    }

    /// Returns true if the current Lume Dock process itself is running with an elevated
    /// (Administrator) token.
    pub fn is_current_process_elevated() -> bool {
        unsafe {
            let mut token = HANDLE::default();
            if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
                return false;
            }
            let mut elev = TOKEN_ELEVATION::default();
            let mut ret_len = 0u32;
            let ok = GetTokenInformation(
                token,
                TokenElevation,
                Some(&mut elev as *mut TOKEN_ELEVATION as *mut std::ffi::c_void),
                std::mem::size_of::<TOKEN_ELEVATION>() as u32,
                &mut ret_len,
            )
            .is_ok();
            let _ = CloseHandle(token);
            ok && elev.TokenIsElevated != 0
        }
    }

    unsafe fn query_hwnd_title(hwnd: HWND) -> String {
        let mut buf = [0u16; 256];
        let len = GetWindowTextW(hwnd, &mut buf);
        if len > 0 {
            String::from_utf16_lossy(&buf[..len as usize])
                .trim()
                .to_string()
        } else {
            String::new()
        }
    }

    fn collect_taskbar_hwnds() -> Vec<HWND> {
        let mut out: Vec<HWND> = Vec::new();
        if let Some(primary) = find_window_by_class("Shell_TrayWnd") {
            out.push(primary);
        }
        struct SecCtx {
            list: Vec<HWND>,
        }
        unsafe extern "system" fn sec_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut SecCtx);
            let mut cls_buf = [0u16; 64];
            let len = GetClassNameW(hwnd, &mut cls_buf);
            if len > 0 {
                let cls = String::from_utf16_lossy(&cls_buf[..len as usize]);
                if cls == "Shell_SecondaryTrayWnd" {
                    ctx.list.push(hwnd);
                }
            }
            BOOL(1)
        }
        let mut ctx = SecCtx { list: Vec::new() };
        unsafe {
            let _ = EnumWindows(Some(sec_cb), LPARAM(&mut ctx as *mut SecCtx as isize));
        }
        for h in ctx.list {
            if !out.contains(&h) {
                out.push(h);
            }
        }
        out
    }

    unsafe fn is_hwnd_activated(hwnd: HWND, pid: u32, was_iconic: bool) -> bool {
        if !IsWindow(hwnd).as_bool() {
            return false;
        }
        if was_iconic && IsIconic(hwnd).as_bool() {
            return false;
        }
        let fg = GetForegroundWindow();
        if fg == hwnd {
            return true;
        }
        if !fg.0.is_null() {
            let mut fg_pid = 0u32;
            GetWindowThreadProcessId(fg, Some(&mut fg_pid));
            if fg_pid == pid {
                return true;
            }
        }
        false
    }

    unsafe fn wait_for_hwnd_state(
        hwnd: HWND,
        pid: u32,
        want_minimize: bool,
        was_iconic: bool,
        timeout_ms: u64,
    ) -> bool {
        let start = std::time::Instant::now();
        while start.elapsed().as_millis() < timeout_ms as u128 {
            let done = if want_minimize {
                IsIconic(hwnd).as_bool()
            } else {
                is_hwnd_activated(hwnd, pid, was_iconic)
            };
            if done {
                return true;
            }
            std::thread::sleep(std::time::Duration::from_millis(25));
        }
        if want_minimize {
            IsIconic(hwnd).as_bool()
        } else {
            is_hwnd_activated(hwnd, pid, was_iconic)
        }
    }

    unsafe fn find_best_taskbar_button_uia(
        automation: &IUIAutomation,
        tb_hwnd: HWND,
        exe: &str,
        title: &str,
    ) -> Option<(i32, Option<IUIAutomationInvokePattern>, Option<(i32, i32)>)> {
        let Ok(root) = automation.ElementFromHandle(tb_hwnd) else {
            return None;
        };
        let Ok(cond) = automation.CreateTrueCondition() else {
            return None;
        };
        let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
            return None;
        };
        let mut tb_rect = RECT::default();
        let has_tb_rect = GetWindowRect(tb_hwnd, &mut tb_rect).is_ok();
        let len = arr.Length().unwrap_or(0).min(420);
        let mut best: Option<(i32, Option<IUIAutomationInvokePattern>, Option<(i32, i32)>)> = None;
        for i in 0..len {
            let Ok(el) = arr.GetElement(i) else { continue };
            let Ok(ct) = el.CurrentControlType() else { continue };
            if ct != UIA_ButtonControlTypeId
                && ct != UIA_MenuItemControlTypeId
                && ct != UIA_ListItemControlTypeId
            {
                continue;
            }
            let auto_id = el
                .CurrentAutomationId()
                .map(|b| b.to_string())
                .unwrap_or_default();
            let name = el
                .CurrentName()
                .map(|b| b.to_string())
                .unwrap_or_default();
            let Some(score) = score_taskbar_app_button(&auto_id, &name, exe, title) else {
                continue;
            };
            let inv = el
                .GetCurrentPattern(UIA_InvokePatternId)
                .ok()
                .and_then(|u| u.cast::<IUIAutomationInvokePattern>().ok());
            let pt = el.CurrentBoundingRectangle().ok().and_then(|r| {
                let w = r.right - r.left;
                let h = r.bottom - r.top;
                if w >= 12 && h >= 12 && w <= 480 && h <= 160 {
                    let cx = r.left + w / 2;
                    let cy = r.top + h / 2;
                    if !has_tb_rect
                        || (cx >= tb_rect.left
                            && cx <= tb_rect.right
                            && cy >= tb_rect.top
                            && cy <= tb_rect.bottom)
                    {
                        return Some((cx, cy));
                    }
                }
                None
            });
            if inv.is_none() && pt.is_none() {
                continue;
            }
            if best.as_ref().map(|(bs, _, _)| score > *bs).unwrap_or(true) {
                best = Some((score, inv, pt));
            }
        }
        best
    }

    /// If invoking a combined multi-window Taskbar button opened Windows' thumbnail flyout
    /// (`TaskListThumbnailWnd`), finds and invokes the matching window entry inside it.
    unsafe fn try_invoke_taskbar_thumbnail_item(automation: &IUIAutomation, title: &str) -> bool {
        let title_low = title.trim().to_ascii_lowercase();
        if title_low.is_empty() {
            return false;
        }
        let Some(thumb_hwnd) = find_window_by_class("TaskListThumbnailWnd")
            .filter(|h| IsWindowVisible(*h).as_bool())
        else {
            return false;
        };
        let Ok(root) = automation.ElementFromHandle(thumb_hwnd) else {
            return false;
        };
        let Ok(cond) = automation.CreateTrueCondition() else {
            return false;
        };
        let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
            return false;
        };
        let len = arr.Length().unwrap_or(0).min(120);
        let mut best: Option<(i32, IUIAutomationInvokePattern)> = None;
        for i in 0..len {
            let Ok(el) = arr.GetElement(i) else { continue };
            let Ok(ct) = el.CurrentControlType() else { continue };
            if ct != UIA_ListItemControlTypeId && ct != UIA_ButtonControlTypeId {
                continue;
            }
            let name = el
                .CurrentName()
                .map(|b| b.to_string())
                .unwrap_or_default()
                .trim()
                .to_ascii_lowercase();
            if name.is_empty() || name.contains("关闭") || name == "close" {
                continue;
            }
            let score = if name == title_low {
                200
            } else if name.contains(&title_low) || title_low.contains(&name) {
                120
            } else {
                0
            };
            if score == 0 {
                continue;
            }
            if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                    if best.as_ref().map(|(bs, _)| score > *bs).unwrap_or(true) {
                        best = Some((score, inv));
                    }
                }
            }
        }
        if let Some((_, inv)) = best {
            return inv.Invoke().is_ok();
        }
        false
    }

    /// Proxies activation (or active-window toggle-minimize) of an elevated (High-IL) window
    /// through `explorer.exe`'s own Windows Taskbar app button via documented UI Automation
    /// (`IUIAutomationInvokePattern`), enabling zero-UAC switching without elevating Lume Dock.
    fn try_taskbar_uia_toggle_window(
        hwnd: HWND,
        pid: u32,
        exe: &str,
        title: &str,
        want_minimize: bool,
        was_iconic: bool,
    ) -> bool {
        if exe.is_empty() && title.is_empty() {
            return false;
        }
        let taskbars = collect_taskbar_hwnds();
        if taskbars.is_empty() {
            return false;
        }
        let _full_hide_guard = crate::win_taskbar::suspend_full_hide_guard();
        unsafe {
            let prev_dpi = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut orig = POINT::default();
            let saved = GetCursorPos(&mut orig).is_ok().then_some(orig);
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let mut done = false;

            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                // Stage 1: Zero-flicker UIA Invoke across primary & secondary taskbars without
                // exposing a full-hidden taskbar.
                let mut best_overall: Option<(
                    i32,
                    HWND,
                    Option<IUIAutomationInvokePattern>,
                    Option<(i32, i32)>,
                )> = None;
                for &tb in &taskbars {
                    if let Some((score, inv, pt)) =
                        find_best_taskbar_button_uia(&automation, tb, exe, title)
                    {
                        if best_overall
                            .as_ref()
                            .map(|(bs, _, _, _)| score > *bs)
                            .unwrap_or(true)
                        {
                            best_overall = Some((score, tb, inv, pt));
                        }
                    }
                }

                let mut matched_tb_visible_pt: Option<(HWND, (i32, i32))> = None;
                if let Some((_, tb, inv_opt, pt_opt)) = best_overall {
                    if let Some(pt) = pt_opt {
                        if is_taskbar_truly_visible(tb) {
                            matched_tb_visible_pt = Some((tb, pt));
                        }
                    }
                    if let Some(inv) = inv_opt {
                        if inv.Invoke().is_ok() {
                            done = wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 240);
                            if !done && !want_minimize {
                                // Combined 2+ window button may have opened thumbnail preview.
                                if try_invoke_taskbar_thumbnail_item(&automation, title) {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 200);
                                }
                            }
                        }
                    }
                }

                // Stage 2: If Stage 1 did not succeed and primary Shell_TrayWnd was hidden
                // (full-hide), briefly reveal without activating, invoke/click, then re-hide.
                let primary_tb = taskbars[0];
                let primary_was_hidden = !IsWindowVisible(primary_tb).as_bool();
                if !done && primary_was_hidden {
                    let _ = ShowWindow(primary_tb, SW_SHOWNA);
                    std::thread::sleep(std::time::Duration::from_millis(55));
                    if let Some((_, inv_opt, pt_opt)) =
                        find_best_taskbar_button_uia(&automation, primary_tb, exe, title)
                    {
                        if let Some(inv) = inv_opt {
                            if inv.Invoke().is_ok() {
                                done =
                                    wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 200);
                                if !done
                                    && !want_minimize
                                    && try_invoke_taskbar_thumbnail_item(&automation, title)
                                {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                                }
                            }
                        }
                        if !done {
                            if let Some((cx, cy)) = pt_opt {
                                click_screen_point_and_restore_cursor(cx, cy, false, saved);
                                done =
                                    wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 200);
                                if !done
                                    && !want_minimize
                                    && try_invoke_taskbar_thumbnail_item(&automation, title)
                                {
                                    done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                                }
                            }
                        }
                    }
                    if !done {
                        let _ = PostMessageW(primary_tb, WM_CANCELMODE, WPARAM(0), LPARAM(0));
                    }
                    let _ = ShowWindow(primary_tb, SW_HIDE);
                }

                // Stage 3: If taskbar was already visible and Invoke alone didn't commit, try one
                // real click on the matched taskbar button center.
                if !done {
                    if let Some((tb, (cx, cy))) = matched_tb_visible_pt {
                        if is_taskbar_truly_visible(tb) {
                            click_screen_point_and_restore_cursor(cx, cy, false, saved);
                            done = wait_for_hwnd_state(hwnd, pid, want_minimize, was_iconic, 220);
                            if !done
                                && !want_minimize
                                && try_invoke_taskbar_thumbnail_item(&automation, title)
                            {
                                done = wait_for_hwnd_state(hwnd, pid, false, was_iconic, 180);
                            }
                        }
                    }
                }
            }

            if !done
                && !want_minimize
                && was_iconic
                && IsWindow(hwnd).as_bool()
                && !IsIconic(hwnd).as_bool()
                && IsWindowVisible(hwnd).as_bool()
            {
                focus_hwnd(hwnd);
                done = true;
            }

            if com_ok {
                CoUninitialize();
            }
            if let Some(pt) = saved {
                let _ = SetCursorPos(pt.x, pt.y);
            }
            if !prev_dpi.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev_dpi);
            }
            done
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
        let mut pid = 0u32;
        let (was_iconic, elevated) = unsafe {
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            (IsIconic(hwnd).as_bool(), is_process_elevated(pid))
        };
        unsafe {
            focus_hwnd(hwnd);
        }
        if elevated && !is_current_process_elevated() {
            std::thread::sleep(std::time::Duration::from_millis(45));
            let still_blocked = unsafe { !is_hwnd_activated(hwnd, pid, was_iconic) };
            if still_blocked {
                let exe = query_process_path(pid);
                let title = unsafe { query_hwnd_title(hwnd) };
                // 1) First try proxying through explorer.exe's native Taskbar app button via UIA
                //    (zero UAC, works for elevated games/tools like 燕云十六声 without tray icons!).
                if try_taskbar_uia_toggle_window(hwnd, pid, &exe, &title, false, was_iconic) {
                    return WindowActionResult {
                        ok: true,
                        action: Some("activated".into()),
                        closed: None,
                        total: None,
                        message: None,
                    };
                }
                if !exe.is_empty() {
                    // 2) Next try waking via explorer.exe's real tray icon (zero UAC for tray apps like HoYoPlay).
                    let own_exe = std::env::current_exe()
                        .ok()
                        .map(|p| p.to_string_lossy().to_string())
                        .unwrap_or_default();
                    let target_key = executable_key(&exe);
                    let candidates = build_tray_match_candidates(&target_key, &title);
                    let (woke_vis, chev) = try_wake_visible_tray_uia(
                        std::process::id(),
                        &own_exe,
                        &target_key,
                        &candidates,
                    );
                    if woke_vis.is_some()
                        || try_wake_overflow_via_shell(
                            std::process::id(),
                            &own_exe,
                            &target_key,
                            &candidates,
                            chev,
                        )
                        .is_some()
                    {
                        return WindowActionResult {
                            ok: true,
                            action: Some("activated".into()),
                            closed: None,
                            total: None,
                            message: None,
                        };
                    }
                    // 3) Single-instance system tools (Taskmgr / Regedit) cleanly focus on re-exec.
                    if is_single_instance_elevated_tool(&exe)
                        && crate::win_shell::open_target(&exe).ok
                    {
                        return WindowActionResult {
                            ok: true,
                            action: Some("activated".into()),
                            closed: None,
                            total: None,
                            message: None,
                        };
                    }
                }
                return WindowActionResult {
                    ok: false,
                    action: Some("uipi_blocked".into()),
                    closed: None,
                    total: None,
                    message: Some(
                        "该窗口以管理员权限运行，受 Windows UIPI 保护未能直接切出；可在设置 → 位置与行为开启管理员权限模式，或按 Alt+Tab 切换"
                            .into(),
                    ),
                };
            }
        }
        WindowActionResult {
            ok: true,
            action: Some("activated".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    /// Checks whether the target application already has a real, visible top-level window.
    fn find_visible_app_window(own_pid: u32, own_exe: &str, target_exe: &str) -> Option<HWND> {
        struct VisCtx {
            own_pid: u32,
            own_exe: String,
            target_exe: String,
            found: Option<(i64, HWND)>,
        }
        unsafe extern "system" fn vis_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut VisCtx);
            if !IsWindowVisible(hwnd).as_bool() || is_cloaked(hwnd) {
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
            let cls_low = cls.to_ascii_lowercase();
            if cls_low.contains("trayicon")
                || cls_low.contains("shadow")
                || cls_low.contains("tooltip")
                || cls_low.contains("toast")
                || cls_low.contains("popup")
            {
                return BOOL(1);
            }
            let mut rect = RECT::default();
            let (w, h) = if GetWindowRect(hwnd, &mut rect).is_ok() {
                (rect.right - rect.left, rect.bottom - rect.top)
            } else {
                (0, 0)
            };
            let is_iconic = IsIconic(hwnd).as_bool();
            if !is_iconic && (w < 180 || h < 120) {
                return BOOL(1);
            }
            let area = (w.max(1) as i64).saturating_mul(h.max(1) as i64);
            if ctx.found.map(|(best, _)| area > best).unwrap_or(true) {
                ctx.found = Some((area, hwnd));
            }
            BOOL(1)
        }
        let mut ctx = VisCtx {
            own_pid,
            own_exe: own_exe.to_string(),
            target_exe: target_exe.to_string(),
            found: None,
        };
        unsafe {
            let _ = EnumWindows(Some(vis_cb), LPARAM(&mut ctx as *mut VisCtx as isize));
        }
        ctx.found.map(|(_, h)| h)
    }

    fn wait_for_visible_app_window(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        timeout_ms: u64,
    ) -> Option<HWND> {
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms);
        loop {
            if let Some(hwnd) = find_visible_app_window(own_pid, own_exe, target_exe) {
                unsafe {
                    if IsIconic(hwnd).as_bool() {
                        let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                    }
                    let _ = AllowSetForegroundWindow(ASFW_ANY);
                    let _ = BringWindowToTop(hwnd);
                    let _ = SetForegroundWindow(hwnd);
                }
                return Some(hwnd);
            }
            if std::time::Instant::now() >= deadline {
                return None;
            }
            std::thread::sleep(std::time::Duration::from_millis(25));
        }
    }

    fn click_screen_point_and_restore_cursor(
        cx: i32,
        cy: i32,
        double_click: bool,
        restore: Option<POINT>,
    ) {
        let down = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: MOUSEEVENTF_LEFTDOWN,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let up = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: MOUSEEVENTF_LEFTUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe {
            let _ = SetCursorPos(cx, cy);
            std::thread::sleep(std::time::Duration::from_millis(12));
            let _ = SendInput(&[down], std::mem::size_of::<INPUT>() as i32);
            std::thread::sleep(std::time::Duration::from_millis(15));
            let _ = SendInput(&[up], std::mem::size_of::<INPUT>() as i32);
            if double_click {
                std::thread::sleep(std::time::Duration::from_millis(38));
                let _ = SendInput(&[down], std::mem::size_of::<INPUT>() as i32);
                std::thread::sleep(std::time::Duration::from_millis(15));
                let _ = SendInput(&[up], std::mem::size_of::<INPUT>() as i32);
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
            if let Some(pt) = restore {
                let _ = SetCursorPos(pt.x, pt.y);
            }
        }
    }

    fn is_taskbar_truly_visible(tray_hwnd: HWND) -> bool {
        unsafe {
            if !IsWindowVisible(tray_hwnd).as_bool() {
                return false;
            }
            let mut rc = RECT::default();
            if GetWindowRect(tray_hwnd, &mut rc).is_err() {
                return false;
            }
            let w = rc.right - rc.left;
            let h = rc.bottom - rc.top;
            if w < 24 || h < 24 {
                return false;
            }
            let mon = MonitorFromPoint(
                POINT {
                    x: rc.left + w / 2,
                    y: rc.top + h / 2,
                },
                MONITOR_DEFAULTTONEAREST,
            );
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(mon, &mut mi).as_bool() {
                return true;
            }
            let mr = mi.rcMonitor;
            let ix_l = rc.left.max(mr.left);
            let ix_t = rc.top.max(mr.top);
            let ix_r = rc.right.min(mr.right);
            let ix_b = rc.bottom.min(mr.bottom);
            let vis_w = (ix_r - ix_l).max(0);
            let vis_h = (ix_b - ix_t).max(0);
            // When Windows auto-hide collapses Shell_TrayWnd to a 2px edge sliver, reject it.
            vis_w >= 24 && vis_h >= 24
        }
    }

    fn send_escape_key() {
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: VK_ESCAPE,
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
                        wVk: VK_ESCAPE,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        unsafe {
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    /// Sends a standard `Ctrl + Alt + <key>` global reveal hotkey when the app is verified running
    /// in the background with no visible main window (WeChat: `W`, QQ / TIM: `Z`).
    fn try_wake_ctrl_alt_hotkey(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        vk_code: u16,
    ) -> Option<HWND> {
        unsafe {
            let shift_down = (GetAsyncKeyState(VK_SHIFT.0 as i32) as u16 & 0x8000) != 0;
            let win_down = ((GetAsyncKeyState(VK_LWIN.0 as i32) as u16 & 0x8000) != 0)
                || ((GetAsyncKeyState(VK_RWIN.0 as i32) as u16 & 0x8000) != 0);
            if shift_down || win_down {
                return None;
            }
            let key = VIRTUAL_KEY(vk_code);
            let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            };
            let inputs = [
                make_key(VK_CONTROL, false),
                make_key(VK_MENU, false),
                make_key(key, false),
                make_key(key, true),
                make_key(VK_MENU, true),
                make_key(VK_CONTROL, true),
            ];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
        wait_for_visible_app_window(own_pid, own_exe, target_exe, 320)
    }

    fn try_wake_wechat_hotkey(own_pid: u32, own_exe: &str, target_exe: &str) -> Option<HWND> {
        try_wake_ctrl_alt_hotkey(own_pid, own_exe, target_exe, 0x57) // 'W'
    }

    fn try_wake_qq_hotkey(own_pid: u32, own_exe: &str, target_exe: &str) -> Option<HWND> {
        try_wake_ctrl_alt_hotkey(own_pid, own_exe, target_exe, 0x5A) // 'Z'
    }

    fn find_window_by_class(class_name: &str) -> Option<HWND> {
        let wide = to_wide(class_name);
        unsafe {
            let hwnd = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()).ok()?;
            if hwnd.0.is_null() {
                None
            } else {
                Some(hwnd)
            }
        }
    }

    /// Scans a taskbar or overflow container via UI Automation for a matching tray icon button
    /// (never pinned taskbar app buttons) and optionally returns the overflow chevron position.
    fn scan_tray_container_uia(
        automation: &IUIAutomation,
        container_hwnd: HWND,
        candidates: &[String],
        inside_main_taskbar: bool,
    ) -> (Option<(i32, i32, bool)>, Option<(i32, i32)>) {
        let mut best_match: Option<(i32, i32, i32, bool)> = None;
        let mut chevron: Option<(i32, i32)> = None;
        unsafe {
            let mut tray_rect = RECT::default();
            let has_tray_rect = GetWindowRect(container_hwnd, &mut tray_rect).is_ok();
            let tray_w = tray_rect.right - tray_rect.left;
            let tray_h = tray_rect.bottom - tray_rect.top;
            let Ok(root) = automation.ElementFromHandle(container_hwnd) else {
                return (None, None);
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return (None, None);
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return (None, None);
            };
            let len = arr.Length().unwrap_or(0).min(400);
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else {
                    continue;
                };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let Ok(rect) = el.CurrentBoundingRectangle() else {
                    continue;
                };
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                if w < 12 || h < 12 || w > 96 || h > 96 {
                    continue;
                }
                let cx = rect.left + w / 2;
                let cy = rect.top + h / 2;
                let auto_id = el
                    .CurrentAutomationId()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();

                if inside_main_taskbar && chevron.is_none() && is_overflow_chevron_button(&auto_id, &name) {
                    chevron = Some((cx, cy));
                    continue;
                }

                let aid_low = auto_id.trim().to_ascii_lowercase();
                if inside_main_taskbar {
                    if aid_low.starts_with("appid:")
                        || matches!(
                            aid_low.as_str(),
                            "startbutton"
                                | "searchbutton"
                                | "taskviewbutton"
                                | "widgetsbutton"
                                | "showdesktop"
                                | "systemtrayicon"
                        )
                    {
                        continue;
                    }
                    let explicit_tray_id = aid_low == "notifyitemicon"
                        || aid_low.contains("notify")
                        || aid_low.contains("tray");
                    if !explicit_tray_id && has_tray_rect {
                        let horizontal = tray_w >= tray_h;
                        if horizontal && cx < tray_rect.left + tray_w / 2 {
                            continue;
                        }
                        if !horizontal && cy < tray_rect.top + tray_h / 2 {
                            continue;
                        }
                    }
                }

                if let Some(mut score) = tray_button_matches_candidates(&name, candidates) {
                    if aid_low == "notifyitemicon" {
                        score += 50;
                    }
                    let can_invoke = el
                        .GetCurrentPattern(UIA_InvokePatternId)
                        .ok()
                        .and_then(|u| u.cast::<IUIAutomationInvokePattern>().ok())
                        .is_some();
                    if best_match.map(|(bs, _, _, _)| score > bs).unwrap_or(true) {
                        best_match = Some((score, cx, cy, can_invoke));
                    }
                }
            }
            if let Some((_, cx, cy, can_invoke)) = best_match {
                let mut did_invoke = false;
                if can_invoke {
                    for i in 0..len {
                        let Ok(el) = arr.GetElement(i) else { continue };
                        let Ok(rect) = el.CurrentBoundingRectangle() else { continue };
                        let rcx = rect.left + (rect.right - rect.left) / 2;
                        let rcy = rect.top + (rect.bottom - rect.top) / 2;
                        if rcx == cx && rcy == cy {
                            if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                                if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                                    did_invoke = inv.Invoke().is_ok();
                                }
                            }
                            break;
                        }
                    }
                }
                return (Some((cx, cy, did_invoke)), chevron);
            }
        }
        (None, chevron)
    }

    /// Tries waking a tray-hidden app via its real visible tray icon in `Shell_TrayWnd` (zero flicker),
    /// returning `(woke_hwnd, chevron_pos_for_overflow_fallback)`.
    fn try_wake_visible_tray_uia(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        candidates: &[String],
    ) -> (Option<HWND>, Option<(i32, i32)>) {
        if candidates.is_empty() {
            return (None, None);
        }
        let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") else {
            return (None, None);
        };
        unsafe {
            let prev_dpi = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            if !is_taskbar_truly_visible(tray_hwnd) {
                if !prev_dpi.0.is_null() {
                    let _ = SetThreadDpiAwarenessContext(prev_dpi);
                }
                return (None, None);
            }
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> (Option<HWND>, Option<(i32, i32)>) {
                let automation: windows::core::Result<IUIAutomation> =
                    CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER);
                let Ok(automation) = automation else {
                    return (None, None);
                };
                let (matched, chevron) =
                    scan_tray_container_uia(&automation, tray_hwnd, candidates, true);
                if let Some((cx, cy, invoked)) = matched {
                    if invoked {
                        // Give Electron/CEF apps (QQNT, Steam, HoYoPlay) enough time to paint
                        // so we never prematurely fire a second click that toggles them hidden again.
                        if let Some(woke) =
                            wait_for_visible_app_window(own_pid, own_exe, target_exe, 380)
                        {
                            return (Some(woke), chevron);
                        }
                    }
                    let mut orig = POINT::default();
                    let saved = GetCursorPos(&mut orig).is_ok().then_some(orig);
                    click_screen_point_and_restore_cursor(cx, cy, false, saved);
                    if let Some(woke) =
                        wait_for_visible_app_window(own_pid, own_exe, target_exe, 360)
                    {
                        return (Some(woke), chevron);
                    }
                    // Classic tray apps (e.g. classic QQ / NetEase Music) require a left double-click.
                    click_screen_point_and_restore_cursor(cx, cy, true, saved);
                    if let Some(woke) =
                        wait_for_visible_app_window(own_pid, own_exe, target_exe, 360)
                    {
                        return (Some(woke), chevron);
                    }
                }
                (None, chevron)
            })();
            if com_ok {
                CoUninitialize();
            }
            if !prev_dpi.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev_dpi);
            }
            res
        }
    }

    /// Checks whether any running process matching `target_exe` is running elevated (High IL / Admin).
    fn is_any_matching_process_elevated(own_pid: u32, target_exe: &str) -> bool {
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return false;
            };
            let mut pe = PROCESSENTRY32W {
                dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                ..Default::default()
            };
            let mut elevated = false;
            if Process32FirstW(snap, &mut pe).is_ok() {
                loop {
                    let pid = pe.th32ProcessID;
                    if pid > 4 && pid != own_pid {
                        let p = query_process_path(pid);
                        if !p.is_empty() && exe_matches_target(&p, target_exe) && is_process_elevated(pid) {
                            elevated = true;
                            break;
                        }
                    }
                    if Process32NextW(snap, &mut pe).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
            elevated
        }
    }

    fn send_win_b_key() {
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { Default::default() },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_LWIN, false),
            make_key(VK_B, false),
            make_key(VK_B, true),
            make_key(VK_LWIN, true),
        ];
        unsafe {
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    fn invoke_overflow_chevron_uia(automation: &IUIAutomation, tray_hwnd: HWND) -> bool {
        unsafe {
            let Ok(root) = automation.ElementFromHandle(tray_hwnd) else {
                return false;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return false;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return false;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let auto_id = el.CurrentAutomationId().map(|b| b.to_string()).unwrap_or_default();
                let name = el.CurrentName().map(|b| b.to_string()).unwrap_or_default();
                if !is_overflow_chevron_button(&auto_id, &name) {
                    continue;
                }
                if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                    if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                        if inv.Invoke().is_ok() {
                            return true;
                        }
                    }
                }
                if let Ok(rect) = el.CurrentBoundingRectangle() {
                    let w = rect.right - rect.left;
                    let h = rect.bottom - rect.top;
                    if w >= 12 && h >= 12 {
                        click_screen_point_and_restore_cursor(
                            rect.left + w / 2,
                            rect.top + h / 2,
                            false,
                            None,
                        );
                        return true;
                    }
                }
            }
            false
        }
    }

    /// Attempts to invoke a matching tray icon directly via UI Automation `InvokePattern`
    /// even while `Shell_TrayWnd` or `TopLevelWindowForOverflowXamlIsland` is hidden, waking
    /// apps (including elevated tray apps) with zero visible native overflow popup.
    fn try_invoke_hidden_uia_tray_button(
        automation: &IUIAutomation,
        container_hwnd: HWND,
        candidates: &[String],
        inside_main_taskbar: bool,
    ) -> bool {
        unsafe {
            let Ok(root) = automation.ElementFromHandle(container_hwnd) else {
                return false;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return false;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return false;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            let mut best: Option<(i32, IUIAutomationInvokePattern)> = None;
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let auto_id = el
                    .CurrentAutomationId()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                if is_overflow_chevron_button(&auto_id, &name) {
                    continue;
                }
                let aid_low = auto_id.trim().to_ascii_lowercase();
                if inside_main_taskbar
                    && (aid_low.starts_with("appid:")
                        || matches!(
                            aid_low.as_str(),
                            "startbutton"
                                | "searchbutton"
                                | "taskviewbutton"
                                | "widgetsbutton"
                                | "showdesktop"
                                | "systemtrayicon"
                        ))
                {
                    continue;
                }
                let Some(mut score) = tray_button_matches_candidates(&name, candidates) else {
                    continue;
                };
                if aid_low == "notifyitemicon" {
                    score += 50;
                }
                if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                    if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                        if best.as_ref().map(|(bs, _)| score > *bs).unwrap_or(true) {
                            best = Some((score, inv));
                        }
                    }
                }
            }
            if let Some((_, inv)) = best {
                return inv.Invoke().is_ok();
            }
            false
        }
    }

    /// Deterministically dismisses Windows 11 `TopLevelWindowForOverflowXamlIsland` and
    /// Windows 10 `NotifyIconOverflowWindow` BEFORE `Shell_TrayWnd` is re-hidden, without
    /// ever sending `VK_ESCAPE` into a newly woken foreground app window.
    fn dismiss_native_tray_overflow(automation: &IUIAutomation, tray_hwnd: Option<HWND>) {
        let find_vis = || -> Option<HWND> {
            find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                .filter(|h| unsafe { IsWindowVisible(*h).as_bool() })
                .or_else(|| {
                    find_window_by_class("NotifyIconOverflowWindow")
                        .filter(|h| unsafe { IsWindowVisible(*h).as_bool() })
                })
        };
        let Some(ov_hwnd) = find_vis() else {
            return;
        };
        unsafe {
            let fg = GetForegroundWindow();
            if fg == ov_hwnd || tray_hwnd.map(|th| fg == th).unwrap_or(false) {
                send_escape_key();
                std::thread::sleep(std::time::Duration::from_millis(45));
                if !IsWindowVisible(ov_hwnd).as_bool() {
                    return;
                }
            }
            let _ = PostMessageW(ov_hwnd, WM_CANCELMODE, WPARAM(0), LPARAM(0));
            let _ = PostMessageW(ov_hwnd, WM_ACTIVATE, WPARAM(0), LPARAM(0));
            for _ in 0..5 {
                std::thread::sleep(std::time::Duration::from_millis(15));
                if !IsWindowVisible(ov_hwnd).as_bool() {
                    return;
                }
            }
            if let Some(th) = tray_hwnd {
                if invoke_overflow_chevron_uia(automation, th) {
                    for _ in 0..6 {
                        std::thread::sleep(std::time::Duration::from_millis(18));
                        if !IsWindowVisible(ov_hwnd).as_bool() {
                            return;
                        }
                    }
                }
            }
            if IsWindowVisible(ov_hwnd).as_bool() {
                let _ = ShowWindow(ov_hwnd, SW_HIDE);
            }
        }
    }

    /// Universal native tray / overflow wake that works across ALL 3 Windows taskbar modes
    /// (normal visible, Windows auto-hide collapsed to 2px, AND Lume full-hide):
    /// 0) First attempts zero-popup UIA `InvokePattern` on hidden `Shell_TrayWnd` / overflow;
    /// 1) Suspends the 350ms `enforce_full_hide` guard so `Shell_TrayWnd` is never hidden mid-wake;
    /// 2) Opens the Win11/Win10 overflow flyout via UIA chevron Invoke or `Win+B` fallback;
    /// 3) Scans overflow (and `Shell_TrayWnd` if it was hidden) for the matching icon, then verifies
    ///    visibility after UIA Invoke -> real left click -> real left double-click (QQ / Steam / HYP);
    /// 4) Unconditionally dismisses overflow BEFORE re-hiding `Shell_TrayWnd`, restores focus & cursor.
    fn try_wake_overflow_via_shell(
        own_pid: u32,
        own_exe: &str,
        target_exe: &str,
        candidates: &[String],
        chevron_pos: Option<(i32, i32)>,
    ) -> Option<HWND> {
        if candidates.is_empty() {
            return None;
        }
        let _full_hide_guard = crate::win_taskbar::suspend_full_hide_guard();
        let tray_hwnd = find_window_by_class("Shell_TrayWnd");
        unsafe {
            let prev_dpi = SetThreadDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
            let mut orig = POINT::default();
            let saved = GetCursorPos(&mut orig).is_ok().then_some(orig);
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();

            let mut woke: Option<HWND> = None;
            let mut was_hidden = false;
            let mut touched_visible_overflow = false;

            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                // Stage 0: Zero-popup silent UIA Invoke on hidden containers first (avoids ever
                // exposing Win11's TopLevelWindowForOverflowXamlIsland when Invoke alone wakes it).
                for (hwnd_opt, in_main) in [
                    (find_window_by_class("TopLevelWindowForOverflowXamlIsland"), false),
                    (find_window_by_class("NotifyIconOverflowWindow"), false),
                    (tray_hwnd, true),
                ] {
                    if let Some(h) = hwnd_opt {
                        if try_invoke_hidden_uia_tray_button(&automation, h, candidates, in_main) {
                            if let Some(w) =
                                wait_for_visible_app_window(own_pid, own_exe, target_exe, 320)
                            {
                                woke = Some(w);
                                break;
                            }
                        }
                    }
                }

                if woke.is_none() {
                    was_hidden = tray_hwnd
                        .map(|h| !IsWindowVisible(h).as_bool())
                        .unwrap_or(false);
                    if was_hidden {
                        if let Some(th) = tray_hwnd {
                            let _ = ShowWindow(th, SW_SHOWNA);
                            std::thread::sleep(std::time::Duration::from_millis(75));
                        }
                    }

                    let try_click_match = |matched: (i32, i32, bool)| -> Option<HWND> {
                        let (cx, cy, invoked) = matched;
                        if invoked {
                            if let Some(w) =
                                wait_for_visible_app_window(own_pid, own_exe, target_exe, 380)
                            {
                                return Some(w);
                            }
                        }
                        click_screen_point_and_restore_cursor(cx, cy, false, None);
                        if let Some(w) =
                            wait_for_visible_app_window(own_pid, own_exe, target_exe, 360)
                        {
                            return Some(w);
                        }
                        // Classic QQ / QQNT / Steam / elevated launchers often require a real double-click.
                        click_screen_point_and_restore_cursor(cx, cy, true, None);
                        wait_for_visible_app_window(own_pid, own_exe, target_exe, 360)
                    };

                    // If taskbar was hidden (full-hide), first check if the icon sits directly on Shell_TrayWnd.
                    if was_hidden {
                        if let Some(th) = tray_hwnd {
                            let (matched_vis, _) =
                                scan_tray_container_uia(&automation, th, candidates, true);
                            if let Some(m) = matched_vis {
                                woke = try_click_match(m);
                            }
                        }
                    }

                    if woke.is_none() {
                        let find_visible_overflow = || -> Option<HWND> {
                            find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                                .filter(|h| IsWindowVisible(*h).as_bool())
                                .or_else(|| {
                                    find_window_by_class("NotifyIconOverflowWindow")
                                        .filter(|h| IsWindowVisible(*h).as_bool())
                                })
                        };

                        let mut overflow_hwnd = find_visible_overflow();
                        if overflow_hwnd.is_none() {
                            let triggered = if let Some((chev_x, chev_y)) = chevron_pos {
                                click_screen_point_and_restore_cursor(chev_x, chev_y, false, None);
                                true
                            } else if let Some(th) = tray_hwnd {
                                invoke_overflow_chevron_uia(&automation, th)
                            } else {
                                false
                            };
                            if !triggered {
                                send_win_b_key();
                                std::thread::sleep(std::time::Duration::from_millis(120));
                                if let Some(th) = tray_hwnd {
                                    let _ = invoke_overflow_chevron_uia(&automation, th);
                                }
                            }
                            std::thread::sleep(std::time::Duration::from_millis(145));
                            overflow_hwnd = find_visible_overflow();
                        }

                        if let Some(ov_hwnd) = overflow_hwnd {
                            touched_visible_overflow = true;
                            let (matched_ov, _) =
                                scan_tray_container_uia(&automation, ov_hwnd, candidates, false);
                            if let Some(m) = matched_ov {
                                woke = try_click_match(m);
                            }
                        } else if !was_hidden {
                            // Auto-hidden taskbar may have popped up after Win+B; scan Shell_TrayWnd directly.
                            if let Some(th) = tray_hwnd {
                                if is_taskbar_truly_visible(th) {
                                    let (matched_vis, _) =
                                        scan_tray_container_uia(&automation, th, candidates, true);
                                    if let Some(m) = matched_vis {
                                        woke = try_click_match(m);
                                    }
                                }
                            }
                        }
                    }
                }

                // Always dismiss the native overflow popup (on BOTH success AND failure!) BEFORE
                // re-hiding Shell_TrayWnd so Win11's XAML Island never freezes stuck or semi-transparent.
                if touched_visible_overflow || was_hidden {
                    dismiss_native_tray_overflow(&automation, tray_hwnd);
                }
            }

            if com_ok {
                CoUninitialize();
            }
            if was_hidden {
                if let Some(th) = tray_hwnd {
                    let _ = ShowWindow(th, SW_HIDE);
                }
            }
            if let Some(w) = woke {
                focus_hwnd(w);
            }
            if let Some(pt) = saved {
                let _ = SetCursorPos(pt.x, pt.y);
            }
            if !prev_dpi.0.is_null() {
                let _ = SetThreadDpiAwarenessContext(prev_dpi);
            }
            woke
        }
    }

    pub fn reveal_hidden_app_window(own_pid: u32, own_exe: &str, raw_target: &str) -> WindowActionResult {
        reveal_hidden_app_window_with_hint(own_pid, own_exe, raw_target, None)
    }

    /// Finds and restores a tray-hidden main window for an already-running desktop application
    /// (e.g. WeChat 4.x Qt / QQ / HoYoPlay / Steam / Clash minimized to system tray via X).
    /// Prefers the application's own native wake paths (visible/overflow UIA tray click, WeChat
    /// Ctrl+Alt+W, QQ Ctrl+Alt+Z), NEVER force-shows Qt/WeChat HWNDs with raw `ShowWindow`, and
    /// NEVER re-executes elevated (High IL) launchers via `ShellExecuteW` (preventing repeated UAC prompts).
    pub fn reveal_hidden_app_window_with_hint(
        own_pid: u32,
        own_exe: &str,
        raw_target: &str,
        tray_label_hint: Option<&str>,
    ) -> WindowActionResult {
        reveal_hidden_app_window_with_hint_and_pid(own_pid, own_exe, raw_target, tray_label_hint, None)
    }

    pub fn reveal_hidden_app_window_with_hint_and_pid(
        own_pid: u32,
        own_exe: &str,
        raw_target: &str,
        tray_label_hint: Option<&str>,
        target_pid: Option<u32>,
    ) -> WindowActionResult {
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

        let is_multi_account = is_multi_account_chat_exe(&target_exe);
        let specific_account_req = target_pid.is_some()
            || (is_multi_account
                && tray_label_hint
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .is_some());

        // If the app already has a real visible window, focus it — EXCEPT when waking a specific
        // multi-account tray instance (e.g. QQ Account #2 while Account #1 is already open).
        if let Some(want_pid) = target_pid {
            let live = list_windows(own_pid, own_exe);
            if let Some(rec) = live.windows.into_iter().find(|w| w.pid == want_pid) {
                if let Some(vis_hwnd) = parse_hwnd(&rec.hwnd) {
                    unsafe {
                        focus_hwnd(vis_hwnd);
                    }
                    return WindowActionResult {
                        ok: true,
                        action: Some("activated".into()),
                        closed: None,
                        total: None,
                        message: None,
                    };
                }
            }
        } else if !specific_account_req {
            if let Some(vis_hwnd) = find_visible_app_window(own_pid, own_exe, &target_exe) {
                unsafe {
                    focus_hwnd(vis_hwnd);
                }
                return WindowActionResult {
                    ok: true,
                    action: Some("activated".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
        }

        struct Ctx {
            own_pid: u32,
            own_exe: String,
            target_exe: String,
            target_pid: Option<u32>,
            best: Option<(i64, HWND, String, String)>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            if IsWindowVisible(hwnd).as_bool()
                || !IsWindowEnabled(hwnd).as_bool()
                || IsHungAppWindow(hwnd).as_bool()
            {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            if let Some(want_pid) = ctx.target_pid {
                if pid != want_pid {
                    return BOOL(1);
                }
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
                if ctx.best.as_ref().map(|(best_score, _, _, _)| score > *best_score).unwrap_or(true) {
                    ctx.best = Some((score, hwnd, cls, title));
                }
            }
            BOOL(1)
        }

        let mut ctx = Ctx {
            own_pid,
            own_exe: own_exe.to_string(),
            target_exe: target_exe.clone(),
            target_pid,
            best: None,
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }

        let running_paths = running_process_paths();
        let running_exe_path = running_paths
            .iter()
            .find(|p| exe_matches_target(p, &target_exe))
            .cloned();
        let running_match = ctx.best.is_some() || running_exe_path.is_some();
        if !running_match {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: None,
            };
        }

        let hidden_title = ctx.best.as_ref().map(|(_, _, _, t)| t.as_str()).unwrap_or("");
        let hidden_cls = ctx.best.as_ref().map(|(_, _, c, _)| c.as_str()).unwrap_or("");
        let mut candidates = build_tray_match_candidates(&target_exe, hidden_title);
        if let Some(hint) = tray_label_hint.map(str::trim).filter(|s| !s.is_empty()) {
            let hint_low = hint.to_ascii_lowercase();
            if !candidates.contains(&hint_low) {
                candidates.insert(0, hint_low);
            }
        }
        let target_is_elevated = is_any_matching_process_elevated(own_pid, &target_exe);
        let target_base = exe_basename(&target_exe);

        // Path 0 (Steam fast protocol wake): wakes Steam from tray in ~50ms with zero tray flicker.
        if target_base == "steam.exe" && crate::win_shell::open_target("steam://open/main").ok {
            if let Some(woke) = wait_for_visible_app_window(own_pid, own_exe, &target_exe, 460) {
                unsafe {
                    focus_hwnd(woke);
                }
                return WindowActionResult {
                    ok: true,
                    action: Some("revealed".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
        }

        // Path 1: Click the app's own visible notification area icon via UIA (zero flicker;
        // skipped automatically when native taskbar is auto-hidden or fully hidden).
        let (woke_visible, chevron_pos) =
            try_wake_visible_tray_uia(own_pid, own_exe, &target_exe, &candidates);
        if woke_visible.is_some() {
            return WindowActionResult {
                ok: true,
                action: Some("revealed".into()),
                closed: None,
                total: None,
                message: None,
            };
        }

        // Path 2: Official zero-flicker global reveal hotkeys (WeChat Ctrl+Alt+W, QQ/TIM Ctrl+Alt+Z).
        // Skip global hotkeys when targeting a specific multi-account instance (where a global hotkey
        // only wakes whichever account grabbed the hotkey first instead of the requested account).
        if !specific_account_req
            && is_wechat_executable(&target_exe)
            && try_wake_wechat_hotkey(own_pid, own_exe, &target_exe).is_some()
        {
            return WindowActionResult {
                ok: true,
                action: Some("revealed".into()),
                closed: None,
                total: None,
                message: None,
            };
        }
        if !specific_account_req
            && is_qq_executable(&target_exe)
            && try_wake_qq_hotkey(own_pid, own_exe, &target_exe).is_some()
        {
            return WindowActionResult {
                ok: true,
                action: Some("revealed".into()),
                closed: None,
                total: None,
                message: None,
            };
        }

        // Path 3: Fast non-blocking Win32 reveal for standard non-Qt / non-elevated apps
        // (keeps Clash, PotPlayer, etc. instant at <50ms without touching the overflow popup).
        if !target_is_elevated
            && !is_qq_executable(&target_exe)
            && target_base != "steam.exe"
        {
            if let Some((_, best_hwnd, _, _)) = ctx.best {
                if !is_qt_or_wechat_tray_app(&target_exe, hidden_cls) {
                    unsafe {
                        reveal_hwnd_async(best_hwnd);
                    }
                    if let Some(woke) =
                        wait_for_visible_app_window(own_pid, own_exe, &target_exe, 160)
                    {
                        unsafe {
                            focus_hwnd(woke);
                        }
                        return WindowActionResult {
                            ok: true,
                            action: Some("revealed".into()),
                            closed: None,
                            total: None,
                            message: None,
                        };
                    }
                }
            }
        }

        // Path 3b: Silent single-instance reopen BEFORE touching the native Windows overflow popup.
        // Wakes known non-elevated single-instance tray apps (Everything, ToDesk, AnyDesk, RustDesk,
        // Snipaste, Clash, Discord, Spotify, etc.) directly via their own single-instance IPC in
        // ~60ms with ZERO native Windows overflow flyout ever appearing (never runs for elevated
        // processes, QQ/TIM, WeChat, Steam, or HoYoPlay).
        if !target_is_elevated
            && !specific_account_req
            && prefers_silent_single_instance_before_overflow(&target_exe)
        {
            let reopen_target = if trimmed.to_ascii_lowercase().ends_with(".lnk")
                && Path::new(trimmed).exists()
            {
                trimmed.to_string()
            } else if let Some(ref running) = running_exe_path {
                if Path::new(running).exists() {
                    running.clone()
                } else {
                    target_exe.clone()
                }
            } else {
                target_exe.clone()
            };
            if !reopen_target.is_empty() && crate::win_shell::open_target(&reopen_target).ok {
                if let Some(woke) =
                    wait_for_visible_app_window(own_pid, own_exe, &target_exe, 420)
                {
                    unsafe {
                        focus_hwnd(woke);
                    }
                    return WindowActionResult {
                        ok: true,
                        action: Some("revealed".into()),
                        closed: None,
                        total: None,
                        message: None,
                    };
                }
            }
        }

        // Path 4: Universal native tray / overflow UIA click (works across normal, auto-hide, AND
        // full-hide taskbar modes!). Wakes QQ / TIM / elevated HoYoPlay (zero UAC!) / Steam / WeChat
        // through explorer.exe's real tray icon via hidden UIA Invoke -> visible overflow click,
        // and unconditionally dismisses the native overflow popup before re-hiding Shell_TrayWnd.
        if try_wake_overflow_via_shell(own_pid, own_exe, &target_exe, &candidates, chevron_pos)
            .is_some()
        {
            return WindowActionResult {
                ok: true,
                action: Some("revealed".into()),
                closed: None,
                total: None,
                message: None,
            };
        }

        // Path 4b: Safe last-resort Win32 reveal for modern Chromium/Electron QQNT (`Chrome_WidgetWin_*`)
        // when the user customized QQ's hotkey and Explorer tray UIA could not locate the icon.
        if !target_is_elevated
            && is_qq_executable(&target_exe)
            && is_qqnt_chromium_class(hidden_cls)
        {
            if let Some((_, best_hwnd, _, _)) = ctx.best {
                unsafe {
                    reveal_hwnd_async(best_hwnd);
                }
                if let Some(woke) = wait_for_visible_app_window(own_pid, own_exe, &target_exe, 240)
                {
                    unsafe {
                        focus_hwnd(woke);
                    }
                    return WindowActionResult {
                        ok: true,
                        action: Some("revealed".into()),
                        closed: None,
                        total: None,
                        message: None,
                    };
                }
            }
        }

        // Path 5: Zero-injection single-instance re-activation via ShellExecuteW("open").
        // Strictly skipped for multi-instance apps (QQ / TIM) and elevated/admin launchers
        // (e.g. HoYoPlay HYP.exe) so waking an already-running admin launcher NEVER pops UAC.
        if !target_is_elevated && supports_single_instance_tray_reopen(&target_exe) {
            let reopen_target = if trimmed.to_ascii_lowercase().ends_with(".lnk")
                && Path::new(trimmed).exists()
            {
                trimmed.to_string()
            } else if let Some(ref running) = running_exe_path {
                if Path::new(running).exists() {
                    running.clone()
                } else {
                    target_exe.clone()
                }
            } else {
                target_exe.clone()
            };
            if !reopen_target.is_empty() && crate::win_shell::open_target(&reopen_target).ok {
                if let Some(woke) =
                    wait_for_visible_app_window(own_pid, own_exe, &target_exe, 520)
                {
                    unsafe {
                        focus_hwnd(woke);
                    }
                    return WindowActionResult {
                        ok: true,
                        action: Some("revealed".into()),
                        closed: None,
                        total: None,
                        message: None,
                    };
                }
                return WindowActionResult {
                    ok: true,
                    action: Some("reopened".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
        }

        if is_wechat_executable(&target_exe) {
            return WindowActionResult {
                ok: false,
                action: Some("tray_hint".into()),
                closed: None,
                total: None,
                message: Some("微信已在后台托盘运行，可右键点「呼出原软件托盘菜单」或按 Ctrl+Alt+W 打开".into()),
            };
        }
        if is_qq_executable(&target_exe) {
            return WindowActionResult {
                ok: false,
                action: Some("tray_hint".into()),
                closed: None,
                total: None,
                message: Some("QQ 已在后台托盘运行，可右键点「呼出原软件托盘菜单」或按 Ctrl+Alt+Z 唤起".into()),
            };
        }
        if target_is_elevated {
            return WindowActionResult {
                ok: false,
                action: Some("tray_hint".into()),
                closed: None,
                total: None,
                message: Some("该程序以管理员权限常驻托盘，已跳过重开以防弹 UAC，可右键呼出原软件托盘菜单".into()),
            };
        }

        WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: None,
        }
    }

    /// Exits a background/tray-resident third-party desktop app cleanly: first posts `WM_CLOSE`
    /// to its top-level windows, then terminates remaining matching user processes after a brief
    /// grace period (because tray apps typically ignore `WM_CLOSE` by hiding back to tray).
    #[allow(dead_code)]
    pub fn quit_tray_app(own_pid: u32, own_exe: &str, raw_target: &str) -> WindowActionResult {
        quit_tray_app_with_pid(own_pid, own_exe, raw_target, None)
    }

    pub fn quit_tray_app_with_pid(
        own_pid: u32,
        own_exe: &str,
        raw_target: &str,
        target_pid: Option<u32>,
    ) -> WindowActionResult {
        let trimmed = raw_target.trim();
        let target_exe = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
            resolve_lnk_details(trimmed)
                .map(|(t, _, _)| executable_key(&t))
                .unwrap_or_default()
        } else {
            executable_key(trimmed)
        };
        if target_exe.is_empty()
            || target_exe == executable_key(own_exe)
            || is_protected_quit_target(&target_exe)
        {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("为保护系统稳定性，不支持直接退出该系统进程".into()),
            };
        }

        let collect_matching_pids = || -> Vec<u32> {
            let mut pids = Vec::new();
            unsafe {
                let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                    return pids;
                };
                let mut pe = PROCESSENTRY32W {
                    dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
                    ..Default::default()
                };
                if Process32FirstW(snap, &mut pe).is_ok() {
                    loop {
                        let pid = pe.th32ProcessID;
                        if pid > 4 && pid != own_pid {
                            if let Some(only_pid) = target_pid {
                                if pid != only_pid {
                                    if Process32NextW(snap, &mut pe).is_err() {
                                        break;
                                    }
                                    continue;
                                }
                            }
                            let path = query_process_path(pid);
                            if !path.is_empty() && exe_matches_target(&path, &target_exe) {
                                pids.push(pid);
                            }
                        }
                        if Process32NextW(snap, &mut pe).is_err() {
                            break;
                        }
                    }
                }
                let _ = CloseHandle(snap);
            }
            pids
        };

        let initial_pids = collect_matching_pids();
        if initial_pids.is_empty() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: Some(0),
                total: Some(0),
                message: Some("未找到正在运行的该后台程序".into()),
            };
        }

        // Step 1: Post WM_CLOSE to any top-level windows owned by matching PIDs.
        struct CloseCtx {
            pids: HashSet<u32>,
        }
        unsafe extern "system" fn close_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &*(lparam.0 as *const CloseCtx);
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if ctx.pids.contains(&pid) {
                let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
            }
            BOOL(1)
        }
        let close_ctx = CloseCtx {
            pids: initial_pids.iter().copied().collect(),
        };
        unsafe {
            let _ = EnumWindows(Some(close_cb), LPARAM(&close_ctx as *const CloseCtx as isize));
        }

        std::thread::sleep(std::time::Duration::from_millis(260));
        let remaining = collect_matching_pids();
        let mut terminated = 0usize;
        for pid in &remaining {
            unsafe {
                if let Ok(h) = OpenProcess(PROCESS_TERMINATE, false, *pid) {
                    if TerminateProcess(h, 0).is_ok() {
                        terminated += 1;
                    }
                    let _ = CloseHandle(h);
                }
            }
        }
        let exited = initial_pids.len().saturating_sub(remaining.len()) + terminated;
        WindowActionResult {
            ok: exited > 0,
            action: Some("quit".into()),
            closed: Some(exited),
            total: Some(initial_pids.len()),
            message: if exited > 0 {
                None
            } else {
                Some("该后台程序权限较高，无法直接退出，请右键展开系统托盘手动退出".into())
            },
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
        let mut pid = 0u32;
        let (elevated, was_foreground) = unsafe {
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            let fg = GetForegroundWindow();
            let mut fg_pid = 0u32;
            if !fg.0.is_null() {
                GetWindowThreadProcessId(fg, Some(&mut fg_pid));
            }
            (is_process_elevated(pid), fg == hwnd || (pid != 0 && fg_pid == pid))
        };
        // Snapshot the live frame before minimizing so hover preview keeps showing its content.
        let _ = capture_window_thumbnail(raw, 240, 150);
        unsafe {
            let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
        }
        if elevated && !is_current_process_elevated() {
            std::thread::sleep(std::time::Duration::from_millis(45));
            if unsafe { IsWindow(hwnd).as_bool() && !IsIconic(hwnd).as_bool() } {
                if was_foreground {
                    let exe = query_process_path(pid);
                    let title = unsafe { query_hwnd_title(hwnd) };
                    if try_taskbar_uia_toggle_window(hwnd, pid, &exe, &title, true, false) {
                        return WindowActionResult {
                            ok: true,
                            action: Some("minimized".into()),
                            closed: None,
                            total: None,
                            message: None,
                        };
                    }
                }
                return WindowActionResult {
                    ok: false,
                    action: Some("uipi_blocked".into()),
                    closed: None,
                    total: None,
                    message: Some(
                        "该窗口以管理员权限运行，受 Windows UIPI 保护无法最小化；可在设置 → 位置与行为开启管理员权限模式"
                            .into(),
                    ),
                };
            }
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
        // Match Windows Taskbar's native Close behavior first (`WM_SYSCOMMAND` + `SC_CLOSE`),
        // which UWP (`ApplicationFrameHost`), WinUI 3, Qt, and Electron windows handle reliably.
        let sys_res = unsafe {
            PostMessageW(hwnd, WM_SYSCOMMAND, WPARAM(SC_CLOSE as usize), LPARAM(0))
        };
        if let Err(err) = sys_res {
            if err.code() == E_ACCESSDENIED {
                return WindowActionResult {
                    ok: false,
                    action: Some("access_denied".into()),
                    closed: None,
                    total: None,
                    message: Some(
                        "该程序以管理员权限运行，受 Windows 安全限制无法直接关闭；可在设置 → 位置与行为开启管理员权限模式，或在系统任务栏关闭"
                            .into(),
                    ),
                };
            }
            if let Err(close_err) = unsafe { PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0)) } {
                let msg = if close_err.code() == E_ACCESSDENIED {
                    "该程序以管理员权限运行，受 Windows 安全限制无法直接关闭；可在设置 → 位置与行为开启管理员权限模式，或在系统任务栏关闭"
                } else {
                    "发送关闭请求失败，请重试"
                };
                return WindowActionResult {
                    ok: false,
                    action: None,
                    closed: None,
                    total: None,
                    message: Some(msg.into()),
                };
            }
        }

        // Poll briefly (up to 120ms in 30ms steps) to see whether the window closed, hid to tray,
        // popped up a modal "Save changes?" dialog, or ignored SC_CLOSE (needs WM_CLOSE fallback).
        for _ in 0..4 {
            std::thread::sleep(std::time::Duration::from_millis(30));
            let alive = unsafe { IsWindow(hwnd).as_bool() };
            if !alive || !unsafe { IsWindowVisible(hwnd).as_bool() } {
                return WindowActionResult {
                    ok: true,
                    action: Some("closed".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
            let popup = unsafe { GetLastActivePopup(hwnd) };
            let enabled = unsafe { IsWindowEnabled(hwnd).as_bool() };
            if (!popup.0.is_null() && popup != hwnd) || !enabled {
                unsafe {
                    focus_hwnd(if !popup.0.is_null() && popup != hwnd {
                        popup
                    } else {
                        hwnd
                    });
                }
                return WindowActionResult {
                    ok: true,
                    action: Some("closed".into()),
                    closed: None,
                    total: None,
                    message: None,
                };
            }
        }

        // Window is still alive, visible, and enabled without a modal popup — send WM_CLOSE fallback
        // for borderless/custom-chrome apps that do not handle WM_SYSCOMMAND(SC_CLOSE).
        let _ = unsafe { PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0)) };
        WindowActionResult {
            ok: true,
            action: Some("closed".into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn snap_window(raw: &str, mode: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
        if !unsafe { GetMonitorInfoW(hmon, &mut mi).as_bool() } {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("无法读取当前屏幕工作区".into()),
            };
        }
        let rc = mi.rcWork;
        let Some((x, y, w, h)) = compute_snap_rect(rc.left, rc.top, rc.right, rc.bottom, mode) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("不支持的分屏模式".into()),
            };
        };
        let mut wp = WINDOWPLACEMENT {
            length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
            ..Default::default()
        };
        let is_max = unsafe { GetWindowPlacement(hwnd, &mut wp).is_ok() } && wp.showCmd == 3;
        if unsafe { IsIconic(hwnd).as_bool() } || is_max {
            unsafe {
                let _ = ShowWindowAsync(hwnd, SW_RESTORE);
            }
            std::thread::sleep(std::time::Duration::from_millis(28));
        }
        let res = unsafe {
            SetWindowPos(
                hwnd,
                HWND::default(),
                x,
                y,
                w,
                h,
                SWP_NOZORDER | SWP_SHOWWINDOW | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS,
            )
        };
        if res.is_err() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("该窗口以管理员权限运行或不支持调整位置".into()),
            };
        }
        unsafe {
            focus_hwnd(hwnd);
        }
        WindowActionResult {
            ok: true,
            action: Some(mode.to_string()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn toggle_window_topmost(raw: &str) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let ex = unsafe { GetWindowLongW(hwnd, GWL_EXSTYLE) as u32 };
        let currently_topmost = (ex & WS_EX_TOPMOST.0) != 0;
        let insert_after = if currently_topmost {
            HWND_NOTOPMOST
        } else {
            HWND_TOPMOST
        };
        let res = unsafe {
            SetWindowPos(
                hwnd,
                insert_after,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            )
        };
        if res.is_err() {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("该窗口以管理员权限运行，无法切换置顶".into()),
            };
        }
        WindowActionResult {
            ok: true,
            action: Some(if currently_topmost { "unpinned" } else { "pinned" }.into()),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn set_window_opacity(raw: &str, raw_percent: u8) -> WindowActionResult {
        let Some(hwnd) = parse_hwnd(raw) else {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("窗口已关闭".into()),
            };
        };
        let percent = raw_percent.clamp(30, 100);
        let alpha = opacity_percent_to_alpha(percent);
        unsafe {
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if (ex & WS_EX_LAYERED.0) == 0 {
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, (ex | WS_EX_LAYERED.0) as i32);
            }
            if SetLayeredWindowAttributes(hwnd, COLORREF(0), alpha, LWA_ALPHA).is_err() {
                return WindowActionResult {
                    ok: false,
                    action: None,
                    closed: None,
                    total: None,
                    message: Some("该窗口以管理员权限运行或不支持调节透明度".into()),
                };
            }
            if percent >= 100 {
                let latest_ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
                let _ = SetWindowLongW(hwnd, GWL_EXSTYLE, (latest_ex & !WS_EX_LAYERED.0) as i32);
            }
        }
        WindowActionResult {
            ok: true,
            action: Some(format!("opacity:{percent}")),
            closed: None,
            total: None,
            message: None,
        }
    }

    pub fn tile_windows(raw_hwnds: &[String]) -> WindowActionResult {
        let valid: Vec<HWND> = raw_hwnds
            .iter()
            .filter_map(|raw| parse_hwnd(raw))
            .take(4)
            .collect();
        if valid.len() < 2 {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: Some(valid.len()),
                message: Some("需要至少 2 个有效窗口才能并排平铺".into()),
            };
        }
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        let hmon = unsafe { MonitorFromWindow(valid[0], MONITOR_DEFAULTTONEAREST) };
        if !unsafe { GetMonitorInfoW(hmon, &mut mi).as_bool() } {
            return WindowActionResult {
                ok: false,
                action: None,
                closed: None,
                total: None,
                message: Some("无法读取当前屏幕工作区".into()),
            };
        }
        let rc = mi.rcWork;
        let rects = compute_tile_rects(rc.left, rc.top, rc.right, rc.bottom, valid.len());
        let mut tiled = 0usize;
        for (hwnd, (x, y, w, h)) in valid.iter().copied().zip(rects.into_iter()) {
            let mut wp = WINDOWPLACEMENT {
                length: std::mem::size_of::<WINDOWPLACEMENT>() as u32,
                ..Default::default()
            };
            let is_max = unsafe { GetWindowPlacement(hwnd, &mut wp).is_ok() } && wp.showCmd == 3;
            if unsafe { IsIconic(hwnd).as_bool() } || is_max {
                unsafe {
                    let _ = ShowWindowAsync(hwnd, SW_RESTORE);
                }
                std::thread::sleep(std::time::Duration::from_millis(20));
            }
            if unsafe {
                SetWindowPos(
                    hwnd,
                    HWND::default(),
                    x,
                    y,
                    w,
                    h,
                    SWP_NOZORDER | SWP_SHOWWINDOW | SWP_FRAMECHANGED | SWP_ASYNCWINDOWPOS,
                )
            }
            .is_ok()
            {
                tiled += 1;
            }
        }
        if let Some(&first) = valid.first() {
            unsafe {
                focus_hwnd(first);
            }
        }
        WindowActionResult {
            ok: tiled > 0,
            action: Some("tiled".into()),
            closed: Some(tiled),
            total: Some(valid.len()),
            message: if tiled > 0 {
                None
            } else {
                Some("窗口受权限保护，无法调整平铺位置".into())
            },
        }
    }

    pub fn minimize_other_windows(
        own_pid: u32,
        own_exe: &str,
        keep_exe_key: &str,
        keep_hwnd: Option<&str>,
    ) -> WindowActionResult {
        let keep_key = keep_exe_key.trim().to_ascii_lowercase();
        let keep_hw = keep_hwnd.unwrap_or("").trim();
        let listed = list_windows(own_pid, own_exe);
        let mut count = 0usize;
        for w in listed.windows {
            if w.minimized {
                continue;
            }
            if !keep_hw.is_empty() && w.hwnd == keep_hw {
                continue;
            }
            if !keep_key.is_empty() && w.exe_key.eq_ignore_ascii_case(&keep_key) {
                continue;
            }
            if let Some(hwnd) = parse_hwnd(&w.hwnd) {
                let _ = capture_window_thumbnail(&w.hwnd, 240, 150);
                unsafe {
                    let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
                }
                count += 1;
            }
        }
        WindowActionResult {
            ok: true,
            action: Some("minimized-others".into()),
            closed: Some(count),
            total: None,
            message: None,
        }
    }

    /// Triggers the native Windows Start button right-click menu (`Win + X`) via standard `SendInput`.
    pub fn open_winx_menu() -> bool {
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        windows::Win32::UI::Input::KeyboardAndMouse::KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_LWIN, false),
            make_key(VIRTUAL_KEY(0x58), false), // 'X'
            make_key(VIRTUAL_KEY(0x58), true),
            make_key(VK_LWIN, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    /// Triggers Windows Task View / Virtual Desktop overview (`Win + Tab`).
    pub fn open_task_view() -> bool {
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        windows::Win32::UI::Input::KeyboardAndMouse::KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_LWIN, false),
            make_key(VK_TAB, false),
            make_key(VK_TAB, true),
            make_key(VK_LWIN, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    /// Switches to the previous (`direction < 0`) or next (`direction > 0`) Windows Virtual Desktop
    /// via standard `Ctrl + Win + Left/Right`.
    pub fn switch_virtual_desktop(direction: i32) -> bool {
        let arrow = if direction < 0 { VK_LEFT } else { VK_RIGHT };
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        windows::Win32::UI::Input::KeyboardAndMouse::KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let inputs = [
            make_key(VK_CONTROL, false),
            make_key(VK_LWIN, false),
            make_key(arrow, false),
            make_key(arrow, true),
            make_key(VK_LWIN, true),
            make_key(VK_CONTROL, true),
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    #[allow(dead_code)]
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
        // Guard against hung windows, Android emulators (MuMu/LDPlayer), and anti-cheat game
        // clients (LOL/Vanguard) where cross-process PrintWindow stalls the calling thread.
        let safe_to_print = unsafe {
            if IsHungAppWindow(hwnd).as_bool() {
                false
            } else {
                let mut pid = 0u32;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                let exe = query_process_path(pid);
                if is_unsafe_thumbnail_target(&exe) {
                    false
                } else {
                    SendMessageTimeoutW(
                        hwnd,
                        WM_NULL,
                        WPARAM(0),
                        LPARAM(0),
                        SMTO_ABORTIFHUNG,
                        90,
                        None,
                    )
                    .0 != 0
                }
            }
        };
        if !safe_to_print {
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
            // Only use PW_RENDERFULLCONTENT (DWM composition capture); NEVER fall back to
            // PrintWindow(..., 0) which sends blocking cross-process WM_PRINT to foreign UI threads.
            let printed = PrintWindow(hwnd, src_dc, PRINT_WINDOW_FLAGS(PW_RENDERFULLCONTENT)).as_bool();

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
                let mut raw_target = if link.GetPath(&mut target_buf, &mut fd, 0).is_ok() {
                    let t_len = target_buf.iter().position(|&c| c == 0).unwrap_or(target_buf.len());
                    String::from_utf16_lossy(&target_buf[..t_len]).trim().to_string()
                } else {
                    String::new()
                };
                // Fallback for MSI advertised shortcuts / modern shell links where GetPath returns empty.
                if raw_target.is_empty() {
                    const PKEY_LINK_TARGET_PARSING_PATH: PROPERTYKEY = PROPERTYKEY {
                        fmtid: GUID::from_u128(0xB9B4B3FC_2B51_4A42_B5D8_324146AFCF25),
                        pid: 2,
                    };
                    let item: windows::core::Result<IShellItem2> =
                        SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None);
                    if let Ok(item) = item {
                        if let Ok(pw) = item.GetString(&PKEY_LINK_TARGET_PARSING_PATH) {
                            let s = pw.to_string().unwrap_or_default();
                            CoTaskMemFree(Some(pw.0 as *const _));
                            raw_target = s.trim().to_string();
                        }
                    }
                }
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

    /// Returns currently running process full executable paths (normalized lowercase keys).
    pub fn list_running_process_paths() -> Vec<String> {
        running_process_paths().into_iter().collect()
    }

    /// Discovers third-party desktop applications that are currently minimized/hidden to the
    /// system tray (no visible top-level window, e.g. Heybox, WeChat, QQ, Steam, NetEase Music).
    /// Completely independent of `Shell_TrayWnd` visibility and Windows 11 `"^"` overflow folding.
    pub fn list_hidden_tray_resident_apps(own_pid: u32, own_exe: &str) -> Vec<HiddenTrayApp> {
        let visible = list_windows(own_pid, own_exe);
        let running_procs: Vec<String> = running_process_paths().into_iter().collect();
        list_hidden_tray_resident_apps_with_snapshot(own_pid, own_exe, &visible, &running_procs)
    }

    pub fn list_hidden_tray_resident_apps_with_snapshot(
        own_pid: u32,
        own_exe: &str,
        visible: &WindowListResult,
        running_procs: &[String],
    ) -> Vec<HiddenTrayApp> {
        let mut visible_exes: HashSet<String> = HashSet::new();
        let mut visible_roots: HashSet<String> = HashSet::new();
        let mut visible_pids: HashSet<u32> = HashSet::new();
        for w in &visible.windows {
            if w.pid != 0 {
                visible_pids.insert(w.pid);
            }
            let ek = executable_key(&w.exe);
            if !ek.is_empty() {
                if let Some(root) = app_install_dir_prefix(&ek) {
                    visible_roots.insert(root);
                }
                visible_exes.insert(ek);
            }
        }

        struct HiddenCtx {
            own_pid: u32,
            own_exe: String,
            visible_exes: HashSet<String>,
            visible_roots: HashSet<String>,
            visible_pids: HashSet<u32>,
            best_by_key: HashMap<String, (i64, HiddenTrayApp)>,
        }

        unsafe extern "system" fn enum_hidden_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut HiddenCtx);
            if IsWindowVisible(hwnd).as_bool()
                || !IsWindowEnabled(hwnd).as_bool()
                || IsHungAppWindow(hwnd).as_bool()
                || is_cloaked(hwnd)
            {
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
            let ek = executable_key(&raw_exe);
            if ek.is_empty() {
                return BOOL(1);
            }
            let multi_account = is_multi_account_chat_exe(&ek);
            if multi_account {
                // Multi-account apps (QQ / TIM / WeChat): only skip the specific PID that already
                // owns a visible window so other accounts minimized to tray remain discoverable.
                if ctx.visible_pids.contains(&pid) {
                    return BOOL(1);
                }
            } else {
                if ctx.visible_exes.contains(&ek) {
                    return BOOL(1);
                }
                if let Some(root) = app_install_dir_prefix(&ek) {
                    if ctx.visible_roots.contains(&root) {
                        return BOOL(1);
                    }
                }
            }
            let mut cls_buf = [0u16; 256];
            let cls_len = GetClassNameW(hwnd, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len.max(0) as usize]);

            if IsHungAppWindow(hwnd).as_bool() {
                return BOOL(1);
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 {
                return BOOL(1);
            }
            let mut title_buf = vec![0u16; (title_len as usize).min(256) + 2];
            let got = GetWindowTextW(hwnd, &mut title_buf);
            let title = clean_title(&String::from_utf16_lossy(&title_buf[..got.max(0) as usize]), 96);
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

            if !is_valid_hidden_tray_candidate(
                &raw_exe,
                &cls,
                &title,
                eff_w,
                eff_h,
                has_frame_style,
                is_app,
                &ctx.own_exe,
            ) {
                return BOOL(1);
            }
            let Some(score) =
                score_hidden_tray_window(&cls, &title, eff_w, eff_h, has_frame_style, is_app)
            else {
                return BOOL(1);
            };
            let dedup_key = if multi_account {
                format!("pid:{pid}")
            } else {
                app_install_dir_prefix(&ek).unwrap_or_else(|| ek.clone())
            };
            let base_name = known_tray_resident_app_name(&ek)
                .map(|s| s.to_string())
                .unwrap_or_else(|| resolve_app_name(&raw_exe, &title));
            let display_name = if multi_account
                && !title.eq_ignore_ascii_case(&base_name)
                && !title.to_ascii_lowercase().contains("login")
                && !title.contains("登录")
            {
                format!("{base_name} · {title}")
            } else {
                base_name
            };
            let entry = HiddenTrayApp {
                name: display_name,
                exe: raw_exe,
                exe_key: ek,
                hwnd: Some((hwnd.0 as usize).to_string()),
                pid: Some(pid),
            };
            if ctx
                .best_by_key
                .get(&dedup_key)
                .map(|(old_score, _)| score > *old_score)
                .unwrap_or(true)
            {
                ctx.best_by_key.insert(dedup_key, (score, entry));
            }
            BOOL(1)
        }

        let mut ctx = HiddenCtx {
            own_pid,
            own_exe: own_exe.to_string(),
            visible_exes,
            visible_roots,
            visible_pids,
            best_by_key: HashMap::new(),
        };
        unsafe {
            let _ = EnumWindows(Some(enum_hidden_cb), LPARAM(&mut ctx as *mut HiddenCtx as isize));
        }

        // Also capture well-known tray-resident apps that destroy their main HWND completely
        // while keeping their tray process alive (e.g. WeChat 4.x Qt / Heybox / Clash / Steam).
        for proc_path in running_procs {
            if ctx.visible_exes.contains(proc_path) {
                continue;
            }
            if let Some(root) = app_install_dir_prefix(proc_path) {
                if ctx.visible_roots.contains(&root) {
                    continue;
                }
            }
            let Some(known_name) = known_tray_resident_app_name(proc_path) else {
                continue;
            };
            if is_noise_executable(proc_path, "", own_exe) {
                continue;
            }
            let already_captured = ctx
                .best_by_key
                .values()
                .any(|(_, app)| exe_matches_target(&app.exe, proc_path));
            if already_captured {
                continue;
            }
            let dedup_key = app_install_dir_prefix(proc_path).unwrap_or_else(|| proc_path.clone());
            ctx.best_by_key.entry(dedup_key).or_insert_with(|| {
                (
                    1,
                    HiddenTrayApp {
                        name: known_name.to_string(),
                        exe: proc_path.clone(),
                        exe_key: proc_path.clone(),
                        hwnd: None,
                        pid: None,
                    },
                )
            });
        }

        let mut items: Vec<HiddenTrayApp> = ctx
            .best_by_key
            .into_values()
            .map(|(_, app)| app)
            .collect();
        items.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
        items.truncate(20);
        items
    }

    /// Scans desktop music players (both visible and minimized-to-tray main windows such as
    /// NetEase Cloud Music `OrpheusBrowserHost`) for a live `"Track - Artist"` window title
    /// fallback when Windows SMTC has no active session.
    pub fn find_music_player_window_track(own_pid: u32) -> Option<(String, String, String)> {
        struct MusicCtx {
            own_pid: u32,
            best: Option<(i32, String, String, String)>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut MusicCtx);
            if IsHungAppWindow(hwnd).as_bool() {
                return BOOL(1);
            }
            let mut pid = 0u32;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == 0 || pid == ctx.own_pid {
                return BOOL(1);
            }
            let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
            if (ex & WS_EX_TOOLWINDOW.0) != 0 && (ex & WS_EX_APPWINDOW.0) == 0 {
                return BOOL(1);
            }
            let raw_exe = query_process_path(pid);
            if raw_exe.is_empty() || !is_known_music_player_exe(&raw_exe) {
                return BOOL(1);
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 {
                return BOOL(1);
            }
            let mut title_buf = vec![0u16; (title_len as usize).min(256) + 2];
            let got = GetWindowTextW(hwnd, &mut title_buf);
            let raw_title = String::from_utf16_lossy(&title_buf[..got.max(0) as usize]);
            let Some((title, artist)) = parse_music_window_title(&raw_exe, &raw_title) else {
                return BOOL(1);
            };
            let mut cls_buf = [0u16; 128];
            let cls_len = GetClassNameW(hwnd, &mut cls_buf);
            let cls = String::from_utf16_lossy(&cls_buf[..cls_len.max(0) as usize])
                .to_ascii_lowercase();
            let mut score = 10;
            if !artist.is_empty() {
                score += 40;
            }
            if IsWindowVisible(hwnd).as_bool() {
                score += 20;
            }
            if cls.contains("orpheusbrowserhost") || cls.contains("chrome_widgetwin") || cls.contains("main") {
                score += 30;
            }
            let base = exe_basename(&executable_key(&raw_exe)).to_string();
            if ctx.best.as_ref().map(|(s, _, _, _)| score > *s).unwrap_or(true) {
                ctx.best = Some((score, base, title, artist));
            }
            BOOL(1)
        }

        let mut ctx = MusicCtx { own_pid, best: None };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut MusicCtx as isize));
        }
        ctx.best.map(|(_, exe_base, title, artist)| (exe_base, title, artist))
    }
}

#[cfg(windows)]
pub use platform::{
    activate_window, capture_window_thumbnail, close_window, find_music_player_window_track,
    get_running_targets, is_current_process_elevated, list_hidden_tray_resident_apps,
    list_hidden_tray_resident_apps_with_snapshot, list_running_process_paths, list_windows,
    list_windows_with_attention, minimize_other_windows, minimize_window,
    prewarm_window_thumbnail, query_process_exe_key_for_hwnd, quit_tray_app,
    quit_tray_app_with_pid, resolve_lnk_app_id, resolve_lnk_details, reveal_hidden_app_window,
    reveal_hidden_app_window_with_hint, reveal_hidden_app_window_with_hint_and_pid,
    set_window_opacity, snap_window, tile_windows, toggle_window_topmost,
};

#[cfg(not(windows))]
pub fn is_current_process_elevated() -> bool {
    false
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn list_windows(_own_pid: u32, _own_exe: &str) -> WindowListResult {
    WindowListResult {
        windows: Vec::new(),
        attention_exes: Vec::new(),
        supported: false,
        error: None,
    }
}

#[cfg(not(windows))]
pub fn list_windows_with_attention(
    _own_pid: u32,
    _own_exe: &str,
    _flashing_hwnds: &HashSet<usize>,
    _flashing_exes: &HashSet<String>,
) -> WindowListResult {
    WindowListResult {
        windows: Vec::new(),
        attention_exes: Vec::new(),
        supported: false,
        error: None,
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn query_process_exe_key_for_hwnd(_hwnd_raw: usize) -> Option<String> {
    None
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
pub fn snap_window(_raw: &str, _mode: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口分屏仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn toggle_window_topmost(_raw: &str) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口置顶仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn set_window_opacity(_raw: &str, _percent: u8) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口透明度调节仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn tile_windows(_raw_hwnds: &[String]) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("窗口并排平铺仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn minimize_other_windows(
    _own_pid: u32,
    _own_exe: &str,
    _keep_exe_key: &str,
    _keep_hwnd: Option<&str>,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("专注隐藏其他窗口仅支持 Windows".into()),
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessItem {
    pub pid: u32,
    pub name: String,
    pub title: String,
    pub exe: String,
}

/// Strictly blocks terminating critical Windows kernel/session/shell processes or Lume Dock itself.
pub fn is_protected_system_process(exe_or_name: &str) -> bool {
    let base = exe_or_name
        .trim()
        .rsplit(|c| c == '\\' || c == '/')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        base.as_str(),
        "" | "system"
            | "registry"
            | "idle"
            | "smss.exe"
            | "csrss.exe"
            | "wininit.exe"
            | "services.exe"
            | "lsass.exe"
            | "lsaiso.exe"
            | "winlogon.exe"
            | "dwm.exe"
            | "svchost.exe"
            | "fontdrvhost.exe"
            | "explorer.exe"
            | "sihost.exe"
            | "taskhostw.exe"
            | "ctfmon.exe"
            | "runtimebroker.exe"
            | "audiodg.exe"
            | "conhost.exe"
            | "lume-dock.exe"
            | "lume dock.exe"
            | "electron.exe"
    )
}

#[cfg(windows)]
pub fn list_killable_processes(own_pid: u32, own_exe: &str) -> Vec<ProcessItem> {
    let snap = list_windows(own_pid, own_exe);
    let mut by_pid: std::collections::HashMap<u32, ProcessItem> = std::collections::HashMap::new();
    for w in snap.windows {
        if w.pid <= 4 || w.pid == own_pid || is_protected_system_process(&w.exe) {
            continue;
        }
        by_pid.entry(w.pid).or_insert(ProcessItem {
            pid: w.pid,
            name: w.app_name,
            title: w.title,
            exe: w.exe,
        });
    }
    let mut list: Vec<ProcessItem> = by_pid.into_values().collect();
    list.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    list.truncate(40);
    list
}

#[cfg(not(windows))]
pub fn list_killable_processes(_own_pid: u32, _own_exe: &str) -> Vec<ProcessItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn kill_process_by_pid(pid: u32, own_pid: u32) -> WindowActionResult {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
    };

    if pid <= 4 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("blocked".into()),
            closed: None,
            total: None,
            message: Some("受保护的系统或本程序进程不可强制结束".into()),
        };
    }
    unsafe {
        if let Ok(qh) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
            let mut buf = vec![0u16; 1024];
            let mut len = buf.len() as u32;
            let exe = if QueryFullProcessImageNameW(
                qh,
                PROCESS_NAME_WIN32,
                windows::core::PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok()
            {
                String::from_utf16_lossy(&buf[..len as usize])
            } else {
                String::new()
            };
            let _ = CloseHandle(qh);
            if is_protected_system_process(&exe) {
                return WindowActionResult {
                    ok: false,
                    action: Some("blocked".into()),
                    closed: None,
                    total: None,
                    message: Some("为防止系统异常，已阻止结束核心系统进程".into()),
                };
            }
        }
        match OpenProcess(PROCESS_TERMINATE, false, pid) {
            Ok(h) => {
                let ok = TerminateProcess(h, 1).is_ok();
                let _ = CloseHandle(h);
                if ok {
                    WindowActionResult {
                        ok: true,
                        action: Some("killed".into()),
                        closed: Some(1),
                        total: Some(1),
                        message: Some(format!("已结束进程 PID {pid}")),
                    }
                } else {
                    WindowActionResult {
                        ok: false,
                        action: Some("uipi_blocked".into()),
                        closed: None,
                        total: None,
                        message: Some("无法结束该进程（可能为管理员提权进程）".into()),
                    }
                }
            }
            Err(_) => WindowActionResult {
                ok: false,
                action: Some("uipi_blocked".into()),
                closed: None,
                total: None,
                message: Some("权限不足或进程已退出，无法结束".into()),
            },
        }
    }
}

#[cfg(not(windows))]
pub fn kill_process_by_pid(pid: u32, own_pid: u32) -> WindowActionResult {
    if pid <= 4 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("blocked".into()),
            closed: None,
            total: None,
            message: Some("受保护进程不可强制结束".into()),
        };
    }
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("进程管理仅支持 Windows".into()),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowSnapshotItem {
    pub exe_key: String,
    pub app_name: String,
    pub title: String,
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
    pub maximized: bool,
}

/// Computes target `(x, y, width, height)` rectangles for multi-window workspace layouts,
/// respecting an optional primary split ratio (40–80%) for `code-browse` and `stack-2`.
pub fn compute_workspace_layout_rects_with_ratio(
    layout_id: &str,
    primary_ratio_pct: u8,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if count == 0 || w < 240 || h < 180 {
        return Vec::new();
    }
    let ratio = (primary_ratio_pct.clamp(40, 80) as f64) / 100.0;
    match layout_id.trim() {
        "code-browse" => {
            let main_w = ((w as f64) * ratio).round() as i32;
            if count == 1 {
                vec![(left, top, w, h)]
            } else {
                vec![(left, top, main_w, h), (left + main_w, top, w - main_w, h)]
            }
        }
        "thirds" => {
            let n = count.min(3);
            let mut out = Vec::with_capacity(n);
            let col_w = w / (n as i32);
            for i in 0..n {
                let x = left + col_w * (i as i32);
                let cw = if i + 1 == n { right - x } else { col_w };
                out.push((x, top, cw, h));
            }
            out
        }
        "ultrawide-3" => {
            let side = ((w as f64) * 0.25).round() as i32;
            let mid = (w - side * 2).max(240);
            let slots = [
                (left + side, top, mid, h),
                (left, top, side, h),
                (left + side + mid, top, (w - side - mid).max(160), h),
            ];
            slots.into_iter().take(count.min(3)).collect()
        }
        "stack-2" => {
            let top_h = ((h as f64) * ratio).round() as i32;
            if count == 1 {
                vec![(left, top, w, h)]
            } else {
                vec![(left, top, w, top_h), (left, top + top_h, w, h - top_h)]
            }
        }
        "quad" => compute_tile_rects(left, top, right, bottom, count.min(4)),
        "focus-center" => {
            let cw = ((w as f64) * 0.74).round() as i32;
            let ch = ((h as f64) * 0.86).round() as i32;
            vec![(left + (w - cw) / 2, top + (h - ch) / 2, cw.max(480.min(w)), ch.max(360.min(h)))]
        }
        _ => Vec::new(),
    }
}

pub fn compute_workspace_layout_rects(
    layout_id: &str,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let default_ratio = if layout_id.trim() == "stack-2" { 50 } else { 65 };
    compute_workspace_layout_rects_with_ratio(layout_id, default_ratio, left, top, right, bottom, count)
}

#[cfg(windows)]
fn parse_hwnd_str(raw: &str) -> Option<usize> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 24 || !trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    trimmed.parse::<usize>().ok().filter(|&v| v != 0)
}

#[cfg(windows)]
pub fn apply_workspace_layout(layout_id: &str, own_pid: u32, own_exe: &str) -> WindowActionResult {
    let default_ratio = if layout_id.trim() == "stack-2" { 50 } else { 65 };
    apply_workspace_layout_with_ratio(layout_id, default_ratio, own_pid, own_exe)
}

#[cfg(windows)]
pub fn apply_workspace_layout_with_ratio(
    layout_id: &str,
    primary_ratio_pct: u8,
    own_pid: u32,
    own_exe: &str,
) -> WindowActionResult {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTOPRIMARY,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_MINIMIZE, SW_RESTORE,
    };

    let snap = list_windows(own_pid, own_exe);
    let visible: Vec<WindowRecord> = snap
        .windows
        .into_iter()
        .filter(|w| !w.minimized)
        .collect();
    if visible.is_empty() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("当前桌面没有可排版的可见窗口".into()),
        };
    }
    let Some(first_hwnd_val) = parse_hwnd_str(&visible[0].hwnd) else {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("无法读取前台窗口句柄".into()),
        };
    };
    let work: RECT = unsafe {
        let hmon = MonitorFromWindow(HWND(first_hwnd_val as *mut core::ffi::c_void), MONITOR_DEFAULTTOPRIMARY);
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut mi).as_bool() {
            mi.rcWork
        } else {
            RECT { left: 0, top: 0, right: 1920, bottom: 1040 }
        }
    };
    let rects = compute_workspace_layout_rects_with_ratio(
        layout_id,
        primary_ratio_pct,
        work.left,
        work.top,
        work.right,
        work.bottom,
        visible.len(),
    );
    if rects.is_empty() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: Some(0),
            message: Some("不支持的布局模板".into()),
        };
    }
    let mut moved = 0usize;
    unsafe {
        for (idx, win) in visible.iter().enumerate() {
            let Some(hv) = parse_hwnd_str(&win.hwnd) else { continue };
            let hwnd = HWND(hv as *mut core::ffi::c_void);
            if idx < rects.len() {
                let (x, y, rw, rh) = rects[idx];
                let _ = ShowWindow(hwnd, SW_RESTORE);
                if SetWindowPos(hwnd, HWND::default(), x, y, rw, rh, SWP_NOZORDER | SWP_NOACTIVATE).is_ok() {
                    moved += 1;
                }
            } else if layout_id == "focus-center" {
                let _ = ShowWindow(hwnd, SW_MINIMIZE);
            }
        }
    }
    WindowActionResult {
        ok: moved > 0,
        action: Some(layout_id.to_string()),
        closed: Some(moved),
        total: Some(rects.len()),
        message: Some(format!("已按「{layout_id}」自动排布 {moved} 个窗口")),
    }
}

#[cfg(not(windows))]
pub fn apply_workspace_layout(layout_id: &str, _own_pid: u32, _own_exe: &str) -> WindowActionResult {
    apply_workspace_layout_with_ratio(layout_id, 65, _own_pid, _own_exe)
}

#[cfg(not(windows))]
pub fn apply_workspace_layout_with_ratio(
    layout_id: &str,
    _primary_ratio_pct: u8,
    _own_pid: u32,
    _own_exe: &str,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some(layout_id.to_string()),
        closed: None,
        total: None,
        message: Some("桌面窗口一键排版仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn capture_window_snapshot(own_pid: u32, own_exe: &str) -> Vec<WindowSnapshotItem> {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowRect, IsZoomed};

    let snap = list_windows(own_pid, own_exe);
    let mut out = Vec::new();
    for w in snap.windows.into_iter().filter(|w| !w.minimized).take(24) {
        let Some(hv) = parse_hwnd_str(&w.hwnd) else { continue };
        let hwnd = HWND(hv as *mut core::ffi::c_void);
        let mut rc = RECT::default();
        if unsafe { GetWindowRect(hwnd, &mut rc).is_ok() } {
            let width = (rc.right - rc.left).max(160);
            let height = (rc.bottom - rc.top).max(120);
            let maximized = unsafe { IsZoomed(hwnd).as_bool() };
            out.push(WindowSnapshotItem {
                exe_key: w.exe_key,
                app_name: w.app_name,
                title: w.title,
                x: rc.left,
                y: rc.top,
                width,
                height,
                maximized,
            });
        }
    }
    out
}

#[cfg(not(windows))]
pub fn capture_window_snapshot(_own_pid: u32, _own_exe: &str) -> Vec<WindowSnapshotItem> {
    Vec::new()
}

#[cfg(windows)]
pub fn restore_window_snapshot(
    entries: &[WindowSnapshotItem],
    own_pid: u32,
    own_exe: &str,
) -> WindowActionResult {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_MAXIMIZE, SW_RESTORE,
    };

    let snap = list_windows(own_pid, own_exe);
    let mut used_hwnds: HashSet<String> = HashSet::new();
    let mut restored = 0usize;
    for saved in entries.iter().take(24) {
        let candidate = snap
            .windows
            .iter()
            .find(|w| !used_hwnds.contains(&w.hwnd) && w.exe_key == saved.exe_key && w.title == saved.title)
            .or_else(|| {
                snap.windows
                    .iter()
                    .find(|w| !used_hwnds.contains(&w.hwnd) && w.exe_key == saved.exe_key)
            });
        let Some(win) = candidate else { continue };
        used_hwnds.insert(win.hwnd.clone());
        let Some(hv) = parse_hwnd_str(&win.hwnd) else { continue };
        let hwnd = HWND(hv as *mut core::ffi::c_void);
        unsafe {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            if SetWindowPos(
                hwnd,
                HWND::default(),
                saved.x,
                saved.y,
                saved.width.max(160),
                saved.height.max(120),
                SWP_NOZORDER | SWP_NOACTIVATE,
            )
            .is_ok()
            {
                if saved.maximized {
                    let _ = ShowWindow(hwnd, SW_MAXIMIZE);
                }
                restored += 1;
            }
        }
    }
    WindowActionResult {
        ok: restored > 0,
        action: Some("restore-snapshot".into()),
        closed: Some(restored),
        total: Some(entries.len()),
        message: Some(if restored > 0 {
            format!("已恢复 {restored} 个窗口到快照位置")
        } else {
            "当前运行中的窗口与该快照无匹配项".into()
        }),
    }
}

#[cfg(not(windows))]
pub fn restore_window_snapshot(
    entries: &[WindowSnapshotItem],
    _own_pid: u32,
    _own_exe: &str,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("restore-snapshot".into()),
        closed: Some(0),
        total: Some(entries.len()),
        message: Some("窗口快照恢复仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn snap_foreground_window(mode: &str, own_pid: u32) -> WindowActionResult {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: None,
        };
    }
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(fg, Some(&mut pid));
    }
    if pid == 0 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: None,
            closed: None,
            total: None,
            message: None,
        };
    }
    let hwnd_str = (fg.0 as usize).to_string();
    match mode {
        "minimize" => minimize_window(&hwnd_str),
        _ => snap_window(&hwnd_str, mode),
    }
}

#[cfg(not(windows))]
pub fn snap_foreground_window(_mode: &str, _own_pid: u32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: None,
    }
}

/// Proportionally maps a window `(x, y, w, h)` from `src_work` into `dst_work` while keeping it
/// fully visible and usable across mixed-DPI / different-aspect-ratio monitors.
pub fn compute_cross_monitor_rect(
    win: (i32, i32, i32, i32),
    src_work: (i32, i32, i32, i32),
    dst_work: (i32, i32, i32, i32),
) -> (i32, i32, i32, i32) {
    let (wx, wy, ww, wh) = win;
    let (sx, sy, sw, sh) = (src_work.0, src_work.1, src_work.2.max(320), src_work.3.max(240));
    let (dx, dy, dw, dh) = (dst_work.0, dst_work.1, dst_work.2.max(320), dst_work.3.max(240));
    let rx = ((wx - sx) as f64 / sw as f64).clamp(0.0, 0.92);
    let ry = ((wy - sy) as f64 / sh as f64).clamp(0.0, 0.92);
    let rw = ((ww as f64) / sw as f64).clamp(0.18, 1.0);
    let rh = ((wh as f64) / sh as f64).clamp(0.18, 1.0);
    let nw = ((rw * dw as f64).round() as i32).clamp(240.min(dw), dw);
    let nh = ((rh * dh as f64).round() as i32).clamp(180.min(dh), dh);
    let nx = (dx + (rx * dw as f64).round() as i32).clamp(dx, dx + (dw - nw).max(0));
    let ny = (dy + (ry * dh as f64).round() as i32).clamp(dy, dy + (dh - nh).max(0));
    (nx, ny, nw, nh)
}

#[cfg(windows)]
pub fn snap_window_to_rect(hwnd_val: usize, x: i32, y: i32, w: i32, h: i32) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_RESTORE,
    };
    if hwnd_val == 0 || w < 120 || h < 120 {
        return false;
    }
    let hwnd = HWND(hwnd_val as *mut core::ffi::c_void);
    unsafe {
        let _ = ShowWindow(hwnd, SW_RESTORE);
        SetWindowPos(hwnd, HWND::default(), x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE).is_ok()
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn snap_window_to_rect(_hwnd_val: usize, _x: i32, _y: i32, _w: i32, _h: i32) -> bool {
    false
}

#[cfg(windows)]
pub fn move_window_to_adjacent_monitor(hwnd_str: &str, direction: i32) -> WindowActionResult {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, RECT};
    use windows::Win32::Graphics::Gdi::{
        EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC, HMONITOR, MONITORINFO,
        MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowRect, IsZoomed, SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER,
        SW_MAXIMIZE, SW_RESTORE,
    };

    let Some(hv) = parse_hwnd_str(hwnd_str) else {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("无效的窗口句柄".into()),
        };
    };
    let hwnd = HWND(hv as *mut core::ffi::c_void);
    unsafe extern "system" fn mon_cb(
        hmon: HMONITOR,
        _: HDC,
        _: *mut RECT,
        lparam: LPARAM,
    ) -> BOOL {
        let list = &mut *(lparam.0 as *mut Vec<RECT>);
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(hmon, &mut mi).as_bool() {
            list.push(mi.rcWork);
        }
        BOOL(1)
    }
    let mut works: Vec<RECT> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(
            HDC::default(),
            None,
            Some(mon_cb),
            LPARAM(&mut works as *mut Vec<RECT> as isize),
        );
    }
    if works.len() < 2 {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: Some(works.len()),
            message: Some("当前仅检测到 1 台显示器，无需跨屏移动".into()),
        };
    }
    works.sort_by_key(|r| (r.left, r.top));
    let cur_hmon = unsafe { MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST) };
    let mut cur_mi = MONITORINFO {
        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
        ..Default::default()
    };
    let cur_work = if unsafe { GetMonitorInfoW(cur_hmon, &mut cur_mi).as_bool() } {
        cur_mi.rcWork
    } else {
        works[0]
    };
    let cur_idx = works
        .iter()
        .position(|r| r.left == cur_work.left && r.top == cur_work.top)
        .unwrap_or(0);
    let step: isize = if direction < 0 { -1 } else { 1 };
    let dst_idx = ((cur_idx as isize + step).rem_euclid(works.len() as isize)) as usize;
    let dst_work = works[dst_idx];
    let mut wrc = RECT::default();
    let was_max = unsafe { IsZoomed(hwnd).as_bool() };
    if unsafe { GetWindowRect(hwnd, &mut wrc).is_err() } {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: Some(works.len()),
            message: Some("无法读取目标窗口位置".into()),
        };
    }
    let (nx, ny, nw, nh) = compute_cross_monitor_rect(
        (wrc.left, wrc.top, wrc.right - wrc.left, wrc.bottom - wrc.top),
        (cur_work.left, cur_work.top, cur_work.right - cur_work.left, cur_work.bottom - cur_work.top),
        (dst_work.left, dst_work.top, dst_work.right - dst_work.left, dst_work.bottom - dst_work.top),
    );
    let ok = unsafe {
        if was_max {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let moved = SetWindowPos(hwnd, HWND::default(), nx, ny, nw, nh, SWP_NOZORDER | SWP_NOACTIVATE).is_ok();
        if moved && was_max {
            let _ = ShowWindow(hwnd, SW_MAXIMIZE);
        }
        moved
    };
    WindowActionResult {
        ok,
        action: Some("move-monitor".into()),
        closed: Some(if ok { 1 } else { 0 }),
        total: Some(works.len()),
        message: Some(if ok {
            format!("已将窗口跨屏移动至显示器 {}", dst_idx + 1)
        } else {
            "跨屏移动失败（该窗口可能以管理员权限运行）".into()
        }),
    }
}

#[cfg(not(windows))]
pub fn move_window_to_adjacent_monitor(_hwnd_str: &str, _direction: i32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("move-monitor".into()),
        closed: None,
        total: None,
        message: Some("跨屏扔窗仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub fn move_foreground_window_to_monitor(direction: i32, own_pid: u32) -> WindowActionResult {
    use windows::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowThreadProcessId};
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("未检测到前台应用窗口".into()),
        };
    }
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(fg, Some(&mut pid));
    }
    if pid == 0 || pid == own_pid {
        return WindowActionResult {
            ok: false,
            action: Some("move-monitor".into()),
            closed: None,
            total: None,
            message: Some("请先切换到目标应用窗口".into()),
        };
    }
    move_window_to_adjacent_monitor(&(fg.0 as usize).to_string(), direction)
}

#[cfg(not(windows))]
pub fn move_foreground_window_to_monitor(_direction: i32, _own_pid: u32) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: Some("move-monitor".into()),
        closed: None,
        total: None,
        message: Some("跨屏扔窗仅支持 Windows".into()),
    }
}

#[cfg(windows)]
pub use platform::{open_task_view, open_winx_menu, switch_virtual_desktop};

#[cfg(not(windows))]
pub fn open_winx_menu() -> bool {
    false
}

#[cfg(not(windows))]
pub fn open_task_view() -> bool {
    false
}

#[cfg(not(windows))]
pub fn switch_virtual_desktop(_direction: i32) -> bool {
    false
}

#[cfg(not(windows))]
pub fn reveal_hidden_app_window(_own_pid: u32, _own_exe: &str, _raw_target: &str) -> WindowActionResult {
    reveal_hidden_app_window_with_hint(_own_pid, _own_exe, _raw_target, None)
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn reveal_hidden_app_window_with_hint(
    _own_pid: u32,
    _own_exe: &str,
    _raw_target: &str,
    _tray_label_hint: Option<&str>,
) -> WindowActionResult {
    reveal_hidden_app_window_with_hint_and_pid(_own_pid, _own_exe, _raw_target, _tray_label_hint, None)
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn reveal_hidden_app_window_with_hint_and_pid(
    _own_pid: u32,
    _own_exe: &str,
    _raw_target: &str,
    _tray_label_hint: Option<&str>,
    _target_pid: Option<u32>,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: None,
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn quit_tray_app(_own_pid: u32, _own_exe: &str, _raw_target: &str) -> WindowActionResult {
    quit_tray_app_with_pid(_own_pid, _own_exe, _raw_target, None)
}

#[cfg(not(windows))]
pub fn quit_tray_app_with_pid(
    _own_pid: u32,
    _own_exe: &str,
    _raw_target: &str,
    _target_pid: Option<u32>,
) -> WindowActionResult {
    WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("退出后台程序仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn list_hidden_tray_resident_apps(_own_pid: u32, _own_exe: &str) -> Vec<HiddenTrayApp> {
    Vec::new()
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn list_running_process_paths() -> Vec<String> {
    Vec::new()
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn find_music_player_window_track(_own_pid: u32) -> Option<(String, String, String)> {
    None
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

    #[test]
    fn tray_wake_classifiers_and_versioned_install_roots_stay_precise() {
        // Versioned & runtime subdirectories collapse to the single app root
        assert_eq!(
            app_install_dir_prefix_pub("c:\\program files\\tencent\\weixin\\4.0.3.22\\weixin.exe").as_deref(),
            Some("c:\\program files\\tencent\\weixin\\")
        );
        assert_eq!(
            app_install_dir_prefix_pub("c:\\users\\alice\\appdata\\local\\kingsoft\\wps office\\12.1.0.17827\\office6\\wps.exe").as_deref(),
            Some("c:\\users\\alice\\appdata\\local\\kingsoft\\wps office\\")
        );
        assert_eq!(
            app_install_dir_prefix_pub("c:\\program files\\tencent\\qqnt\\versions\\9.9.18-32920\\qq.exe").as_deref(),
            Some("c:\\program files\\tencent\\qqnt\\")
        );

        // Qt / WeChat detection prevents raw ShowWindow freeze
        assert!(is_wechat_executable("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe"));
        assert!(is_qt_or_wechat_tray_app("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe", "Qt51514QWindowIcon"));
        assert!(is_qt_or_wechat_tray_app("C:\\Apps\\Tool\\Tool.exe", "mmui::MainWindow"));
        assert!(!is_qt_or_wechat_tray_app("C:\\Apps\\Music\\Orpheus.exe", "OrpheusBrowserHost"));

        // Tray tooltip candidate generation and strict boundary matching
        let wechat_cands = build_tray_match_candidates("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe", "微信");
        assert!(wechat_cands.contains(&"微信".to_string()));
        assert!(wechat_cands.contains(&"wechat".to_string()));
        assert_eq!(tray_button_matches_candidates("微信", &wechat_cands), Some(100));
        assert_eq!(tray_button_matches_candidates("微信 (2条新消息)", &wechat_cands), Some(85));
        let qq_cands = build_tray_match_candidates("C:\\Program Files\\Tencent\\QQNT\\QQ.exe", "QQ");
        assert_eq!(tray_button_matches_candidates("QQ", &qq_cands), Some(100));
        assert_eq!(tray_button_matches_candidates("QQ音乐", &qq_cands), None);
        assert_eq!(tray_button_matches_candidates("QQBrowser", &qq_cands), None);

        assert!(is_overflow_chevron_button("SystemTrayIcon", ""));
        assert!(is_overflow_chevron_button("", "显示隐藏的图标"));
        assert!(!is_overflow_chevron_button("NotifyItemIcon", "微信"));

        assert_eq!(extract_unread_count_from_title("(3) Discord"), 3);
        assert_eq!(extract_unread_count_from_title("[12] 飞书"), 12);
        assert_eq!(extract_unread_count_from_title("微信 (5)"), 5);
        assert_eq!(extract_unread_count_from_title("QQ（18）"), 18);
        assert_eq!(extract_unread_count_from_title("• (2) Slack"), 2);
        assert_eq!(extract_unread_count_from_title("Report (2026)"), 0);
        assert_eq!(extract_unread_count_from_title("App (x64)"), 0);
        assert_eq!(extract_unread_count_from_title("WeChat (0)"), 0);
    }

    #[test]
    fn close_all_summary_propagates_uipi_denial_and_partial_failures() {
        let denied = WindowActionResult {
            ok: false,
            action: Some("access_denied".into()),
            closed: None,
            total: None,
            message: Some("该程序以管理员权限运行，受 Windows 安全限制无法直接关闭，请在系统任务栏关闭".into()),
        };
        let ok_res = WindowActionResult {
            ok: true,
            action: Some("closed".into()),
            closed: None,
            total: None,
            message: None,
        };

        let all_denied = summarize_close_all_results(1, &[denied.clone()]);
        assert!(!all_denied.ok);
        assert_eq!(all_denied.closed, Some(0));
        assert!(all_denied.message.as_deref().unwrap_or("").contains("管理员权限"));

        let partial = summarize_close_all_results(2, &[ok_res.clone(), denied]);
        assert!(partial.ok);
        assert_eq!(partial.closed, Some(1));
        assert_eq!(partial.total, Some(2));
        assert!(partial.message.as_deref().unwrap_or("").contains("管理员权限"));

        let all_ok = summarize_close_all_results(2, &[ok_res.clone(), ok_res]);
        assert!(all_ok.ok);
        assert_eq!(all_ok.closed, Some(2));
        assert!(all_ok.message.is_none());

        let empty = summarize_close_all_results(0, &[]);
        assert!(!empty.ok);
        assert_eq!(empty.message.as_deref(), Some("没有可关闭的窗口"));
    }

    #[test]
    fn compute_snap_rect_splits_and_centers_work_area() {
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-left"), Some((0, 0, 960, 1040)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-right"), Some((960, 0, 960, 1040)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-top"), Some((0, 0, 1920, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-bottom"), Some((0, 520, 1920, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-tl"), Some((0, 0, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-tr"), Some((960, 0, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-bl"), Some((0, 520, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-br"), Some((960, 520, 960, 520)));
        assert_eq!(opacity_percent_to_alpha(100), 255);
        assert_eq!(opacity_percent_to_alpha(50), 128);
        assert_eq!(opacity_percent_to_alpha(10), 77);
        assert!(is_qqnt_chromium_class("Chrome_WidgetWin_1"));
        assert!(!is_qqnt_chromium_class("TXGuiFoundation"));
        let center = compute_snap_rect(100, 40, 2020, 1080, "snap-center").unwrap();
        assert_eq!(center.2, 1382);
        assert_eq!(center.3, 853);
        assert_eq!(center.0, 100 + (1920 - 1382) / 2);
        assert_eq!(center.1, 40 + (1040 - 853) / 2);
        assert_eq!(compute_snap_rect(0, 0, 100, 100, "snap-left"), None);
        assert_eq!(compute_snap_rect(0, 0, 1920, 1080, "unknown"), None);
    }

    #[test]
    fn compute_tile_rects_handles_two_three_and_four_windows() {
        let two = compute_tile_rects(0, 0, 1920, 1040, 2);
        assert_eq!(two, vec![(0, 0, 960, 1040), (960, 0, 960, 1040)]);
        let three = compute_tile_rects(0, 0, 1920, 1040, 3);
        assert_eq!(three, vec![(0, 0, 960, 1040), (960, 0, 960, 520), (960, 520, 960, 520)]);
        let four = compute_tile_rects(0, 0, 1920, 1040, 4);
        assert_eq!(four.len(), 4);
        assert_eq!(four[3], (960, 520, 960, 520));
        assert!(compute_tile_rects(0, 0, 100, 100, 2).is_empty());
    }

    #[test]
    fn hidden_tray_resident_filters_and_single_instance_reopen_stay_safe() {
        assert_eq!(
            known_tray_resident_app_name("C:\\Program Files\\Heybox\\heybox.exe"),
            Some("小黑盒")
        );
        assert_eq!(
            known_tray_resident_app_name("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe"),
            Some("微信")
        );
        assert_eq!(
            known_tray_resident_app_name("C:\\Program Files (x86)\\Steam\\steam.exe"),
            Some("Steam")
        );
        assert!(is_valid_hidden_tray_candidate(
            "C:\\Program Files\\Heybox\\heybox.exe",
            "Chrome_WidgetWin_1",
            "小黑盒",
            1280,
            800,
            true,
            true,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "Chrome_WidgetWin_1",
            "Google Chrome",
            1280,
            800,
            true,
            true,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\Application\\msedgewebview2.exe",
            "Chrome_WidgetWin_1",
            "WebView",
            800,
            600,
            true,
            false,
            "C:\\Apps\\Lume Dock.exe"
        ));
        // Suspended UWP Store apps, ApplicationFrameWindow hosts, GPU overlays, and helper binaries
        // must never inflate the Dock system tray count.
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files\\WindowsApps\\Microsoft.WindowsStore_22401\\WinStore.App.exe",
            "ApplicationFrameWindow",
            "Microsoft Store",
            1200,
            800,
            true,
            true,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files\\NVIDIA Corporation\\NVIDIA GeForce Experience\\NVIDIA Share.exe",
            "Chrome_WidgetWin_1",
            "NVIDIA GeForce Overlay",
            1920,
            1080,
            true,
            false,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files\\LGHUB\\lghub_agent.exe",
            "Qt5QWindowIcon",
            "LGHUB Agent",
            800,
            600,
            true,
            false,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(!is_valid_hidden_tray_candidate(
            "C:\\Program Files\\Tencent\\Weixin\\4.0\\WeChatOCR.exe",
            "Qt5QWindowIcon",
            "WeChatOCR",
            600,
            400,
            true,
            false,
            "C:\\Apps\\Lume Dock.exe"
        ));
        assert!(supports_single_instance_tray_reopen(
            "C:\\Program Files\\Heybox\\heybox.exe"
        ));
        // QQ / QQNT / TIM support multi-login instances and must NEVER be re-launched via exe reopen.
        assert!(!supports_single_instance_tray_reopen(
            "C:\\Program Files\\Tencent\\QQNT\\QQ.exe"
        ));
        assert!(!supports_single_instance_tray_reopen(
            "C:\\Program Files (x86)\\Tencent\\QQ\\Bin\\QQScLauncher.exe"
        ));
        assert!(!supports_single_instance_tray_reopen(
            "C:\\Program Files (x86)\\Tencent\\TIM\\Bin\\TIM.exe"
        ));
        assert!(is_qq_executable("C:\\Program Files\\Tencent\\QQNT\\QQ.exe"));
        assert!(is_single_instance_elevated_tool(
            "C:\\Windows\\System32\\Taskmgr.exe"
        ));
        assert!(is_single_instance_elevated_tool(
            "C:\\Tools\\Sysinternals\\procexp64.exe"
        ));
        assert!(is_protected_quit_target("C:\\Windows\\explorer.exe"));
        assert!(is_protected_quit_target("C:\\Windows\\System32\\svchost.exe"));
        assert!(!is_protected_quit_target("C:\\Program Files\\Tencent\\QQNT\\QQ.exe"));
        assert!(!supports_single_instance_tray_reopen(
            "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
        ));
        assert!(!supports_single_instance_tray_reopen(
            "C:\\Users\\demo\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe"
        ));
        // HoYoPlay / miHoYo launcher runs UAC-elevated -> must never fall back to ShellExecuteW reopen.
        assert!(!supports_single_instance_tray_reopen("D:\\HoYoPlay\\HYP.exe"));
        assert_eq!(
            known_tray_resident_app_name("D:\\HoYoPlay\\HYP.exe"),
            Some("米哈游启动器")
        );
        let hyp_cands = build_tray_match_candidates("D:\\HoYoPlay\\HYP.exe", "");
        assert!(tray_button_matches_candidates("米哈游启动器", &hyp_cands).is_some());
        // Heavy GPU / Android emulator / anti-cheat clients must be excluded from PrintWindow.
        assert!(is_unsafe_thumbnail_target("C:\\Program Files\\Netease\\MuMuPlayer-12.0\\shell\\MuMuPlayer.exe"));
        assert!(is_unsafe_thumbnail_target("D:\\WeGameApps\\英雄联盟\\LeagueClient\\LeagueClientUx.exe"));
        assert!(!is_unsafe_thumbnail_target("C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"));
    }

    #[test]
    fn music_window_title_parser_extracts_netease_qq_and_ignores_idle_shells() {
        assert_eq!(
            parse_music_window_title(
                "C:\\Program Files (x86)\\Netease\\CloudMusic\\cloudmusic.exe",
                "夜曲 - 周杰伦"
            ),
            Some(("夜曲".into(), "周杰伦".into()))
        );
        assert_eq!(
            parse_music_window_title(
                "C:\\Program Files\\Tencent\\QQMusic\\QQMusic.exe",
                "晴天 - 周杰伦 - QQ音乐"
            ),
            Some(("晴天".into(), "周杰伦".into()))
        );
        assert_eq!(
            parse_music_window_title(
                "C:\\Program Files (x86)\\Netease\\CloudMusic\\cloudmusic.exe",
                "网易云音乐"
            ),
            None
        );
        assert_eq!(
            parse_music_window_title(
                "C:\\Program Files (x86)\\Netease\\CloudMusic\\cloudmusic.exe",
                "桌面歌词"
            ),
            None
        );
        assert_eq!(
            parse_music_window_title(
                "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                "夜曲 - 周杰伦"
            ),
            None
        );
    }

    #[test]
    fn protected_system_process_guard_blocks_critical_and_self_processes() {
        assert!(is_protected_system_process("C:\\Windows\\System32\\csrss.exe"));
        assert!(is_protected_system_process("lsass.exe"));
        assert!(is_protected_system_process("explorer.exe"));
        assert!(is_protected_system_process("Lume Dock.exe"));
        assert!(!is_protected_system_process("C:\\Apps\\VSCode\\Code.exe"));
        assert!(!is_protected_system_process("notepad.exe"));
        let blocked = kill_process_by_pid(4, 1234);
        assert!(!blocked.ok);
        assert_eq!(blocked.action.as_deref(), Some("blocked"));
        let self_blocked = kill_process_by_pid(1234, 1234);
        assert!(!self_blocked.ok);
        assert_eq!(self_blocked.action.as_deref(), Some("blocked"));
    }

    #[test]
    fn workspace_layout_solver_computes_65_35_thirds_quad_and_focus_rects() {
        let cb = compute_workspace_layout_rects("code-browse", 0, 0, 2000, 1000, 3);
        assert_eq!(cb, vec![(0, 0, 1300, 1000), (1300, 0, 700, 1000)]);
        let thirds = compute_workspace_layout_rects("thirds", 0, 0, 3000, 1200, 4);
        assert_eq!(thirds.len(), 3);
        assert_eq!(thirds[0].0, 0);
        assert_eq!(thirds[2].0 + thirds[2].2, 3000);
        let quad = compute_workspace_layout_rects("quad", 0, 0, 1920, 1080, 4);
        assert_eq!(quad.len(), 4);
        let focus = compute_workspace_layout_rects("focus-center", 0, 0, 1920, 1080, 2);
        assert_eq!(focus.len(), 1);
        assert!(focus[0].0 > 0 && focus[0].1 > 0);
        let uw = compute_workspace_layout_rects("ultrawide-3", 0, 0, 3440, 1440, 3);
        // Active foreground window takes center 50% stage; wings flank left & right 25%
        assert_eq!(uw, vec![(860, 0, 1720, 1440), (0, 0, 860, 1440), (2580, 0, 860, 1440)]);
        let st2 = compute_workspace_layout_rects("stack-2", 0, 0, 1440, 2560, 2);
        assert_eq!(st2, vec![(0, 0, 1440, 1280), (0, 1280, 1440, 1280)]);
        assert!(compute_workspace_layout_rects("unknown", 0, 0, 1920, 1080, 2).is_empty());
    }

    #[test]
    fn cross_monitor_rect_maps_proportionally_and_clamps_to_target_work_area() {
        let mapped = compute_cross_monitor_rect(
            (192, 100, 960, 500),
            (0, 0, 1920, 1000),
            (1920, 0, 2560, 1400),
        );
        assert_eq!(mapped, (1920 + 256, 140, 1280, 700));
        let clamped = compute_cross_monitor_rect(
            (1800, 950, 1920, 1000),
            (0, 0, 1920, 1000),
            (-1280, 0, 1280, 720),
        );
        assert!(clamped.0 >= -1280 && clamped.0 + clamped.2 <= 0);
        assert!(clamped.1 >= 0 && clamped.1 + clamped.3 <= 720);
    }

    #[test]
    fn silent_single_instance_wake_filter_covers_tray_tools_and_blocks_uac_or_multi_instance() {
        assert!(prefers_silent_single_instance_before_overflow("C:\\Program Files\\Everything\\Everything.exe"));
        assert!(prefers_silent_single_instance_before_overflow("C:\\Program Files\\ToDesk\\ToDesk.exe"));
        assert!(prefers_silent_single_instance_before_overflow("C:\\Program Files\\RustDesk\\RustDesk.exe"));
        assert!(prefers_silent_single_instance_before_overflow("C:\\Apps\\AnyDesk\\AnyDesk.exe"));
        assert!(prefers_silent_single_instance_before_overflow("C:\\Apps\\Clash Verge\\clash-verge.exe"));
        assert!(!prefers_silent_single_instance_before_overflow("C:\\Program Files\\Tencent\\QQNT\\QQ.exe"));
        assert!(!prefers_silent_single_instance_before_overflow("C:\\Program Files\\Tencent\\WeChat\\WeChat.exe"));
        assert!(!prefers_silent_single_instance_before_overflow("C:\\Program Files\\HoYoPlay\\HYP.exe"));
        assert!(!prefers_silent_single_instance_before_overflow("C:\\Program Files (x86)\\Steam\\steam.exe"));
        assert!(!prefers_silent_single_instance_before_overflow("C:\\Apps\\RandomTool\\custom_unknown.exe"));
    }

    #[test]
    fn taskbar_button_suffix_parser_strips_zh_and_en_running_counts() {
        assert_eq!(
            strip_taskbar_button_suffix("燕云十六声 - 1 个运行窗口"),
            ("燕云十六声".into(), Some(1))
        );
        assert_eq!(
            strip_taskbar_button_suffix("Microsoft Edge - 3 个运行窗口"),
            ("Microsoft Edge".into(), Some(3))
        );
        assert_eq!(
            strip_taskbar_button_suffix("Task Manager - 1 running window"),
            ("Task Manager".into(), Some(1))
        );
        assert_eq!(
            strip_taskbar_button_suffix("Visual Studio Code - 2 running windows"),
            ("Visual Studio Code".into(), Some(2))
        );
        assert_eq!(
            strip_taskbar_button_suffix("燕云十六声（1 个运行窗口）"),
            ("燕云十六声".into(), Some(1))
        );
        assert_eq!(
            strip_taskbar_button_suffix("燕云十六声"),
            ("燕云十六声".into(), None)
        );
    }

    #[test]
    fn taskbar_app_button_scorer_matches_elevated_games_and_rejects_chrome_or_wrong_launcher() {
        // Exact Win11 Appid + Chinese running suffix (e.g. 燕云十六声)
        let exact = score_taskbar_app_button(
            "Appid: D:\\Games\\yysls\\launcher.exe",
            "燕云十六声 - 1 个运行窗口",
            "D:\\Games\\yysls\\launcher.exe",
            "燕云十六声",
        );
        assert!(exact.is_some_and(|s| s >= 500), "exact score: {exact:?}");

        // Win11 KnownFolder GUID / AutoGenerated Appid where title matches
        let title_only = score_taskbar_app_button(
            "Appid: Microsoft.AutoGenerated.{AAAA-BBBB}",
            "燕云十六声 - 1 个运行窗口",
            "D:\\Games\\yysls\\Engine\\Binaries\\Win64r\\wwm.exe",
            "燕云十六声",
        );
        assert!(title_only.is_some_and(|s| s >= 250), "title_only score: {title_only:?}");

        // Win10 MSTaskListWClass button (empty AutomationId)
        let win10 = score_taskbar_app_button(
            "",
            "燕云十六声 - 1 个运行窗口",
            "D:\\Games\\yysls\\launcher.exe",
            "燕云十六声",
        );
        assert!(win10.is_some_and(|s| s >= 220), "win10 score: {win10:?}");

        // Generic `launcher.exe` belonging to a DIFFERENT game must NOT cross threshold
        let wrong_launcher = score_taskbar_app_button(
            "Appid: D:\\Games\\HoYoPlay\\launcher.exe",
            "米哈游启动器 - 1 个运行窗口",
            "D:\\Games\\yysls\\launcher.exe",
            "燕云十六声",
        );
        assert_eq!(wrong_launcher, None);

        // System chrome & tray icons must ALWAYS be rejected
        assert_eq!(
            score_taskbar_app_button("StartButton", "开始", "D:\\Games\\yysls\\launcher.exe", "燕云十六声"),
            None
        );
        assert_eq!(
            score_taskbar_app_button("NotifyItemIcon", "燕云十六声", "D:\\Games\\yysls\\launcher.exe", "燕云十六声"),
            None
        );
        assert_eq!(
            score_taskbar_app_button("SystemTrayIcon", "显示隐藏的图标", "D:\\Games\\yysls\\launcher.exe", "燕云十六声"),
            None
        );
    }
}
