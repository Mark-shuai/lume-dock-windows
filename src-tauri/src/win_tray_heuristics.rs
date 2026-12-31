//! Pure-Rust window, taskbar button, hidden tray app, and desktop music player matching heuristics.

use std::path::Path;

use crate::win_windows::{clean_title, exe_basename, executable_key, is_noise_executable};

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
    let title_trimmed = title.trim();
    if title_trimmed.is_empty() || width < 240 || height < 160 {
        return None;
    }
    let title_low = title_trimmed.to_ascii_lowercase();
    if title_low == "fullscreen window"
        || title_low.contains("evr fullscreen")
        || title_low.contains("videorenderer")
        || title_low.contains("default ime")
        || title_low.contains("msctfime")
    {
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
    // Never force-show hidden auxiliary/login/splash/toast/shadow/overlay/renderer windows
    // (e.g. WeChatLoginWndForPC, EVR Fullscreen Window, transparent border/halo frames).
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
        "evr",
        "videorenderer",
        "d3dwindow",
        "dxgi",
        "borderwnd",
        "halownd",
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

/// Splits CamelCase / PascalCase executable stems (e.g. `"ArgusMonitor"` -> `"argus monitor"`,
/// `"CrossDesk"` -> `"cross desk"`) so tray tooltips with spaces still match cleanly.
pub fn split_camel_case_words(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.len() < 4 || trimmed.contains(' ') {
        return None;
    }
    let chars: Vec<char> = trimmed.chars().collect();
    let mut out = String::with_capacity(trimmed.len() + 4);
    let mut splits = 0usize;
    for (i, &c) in chars.iter().enumerate() {
        if i > 0 {
            let prev = chars[i - 1];
            let next_lower = chars.get(i + 1).is_some_and(|n| n.is_ascii_lowercase());
            let boundary = (prev.is_ascii_lowercase() && c.is_ascii_uppercase())
                || (prev.is_ascii_uppercase() && c.is_ascii_uppercase() && next_lower)
                || (prev.is_ascii_alphabetic() && c.is_ascii_digit());
            if boundary {
                out.push(' ');
                splits += 1;
            }
        }
        out.push(c.to_ascii_lowercase());
    }
    (splits > 0).then_some(out)
}

/// Decides whether a tray wake request targets one specific account among multiple concurrent
/// chat logins (e.g. two logged-in QQ accounts). Single-instance apps and single-account chat
/// sessions MUST return `false` so zero-jump direct wake paths are never bypassed just because
/// a tray list item includes its `pid`.
pub fn is_specific_multi_account_request(
    is_multi_account_chat: bool,
    running_pid_count: usize,
    has_target_pid: bool,
    has_label_hint: bool,
) -> bool {
    is_multi_account_chat && running_pid_count > 1 && (has_target_pid || has_label_hint)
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
        "crossdesk.exe" => &["crossdesk", "cross desk"],
        "argusmonitor.exe" | "argus.exe" => &["argus monitor", "argus"],
        "losslessscaling.exe" => &["lossless scaling", "losslessscaling"],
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
    let raw_exe_clean = exe_key.trim().replace('/', "\\");
    let raw_base = raw_exe_clean.rsplit('\\').next().unwrap_or(base);
    if let Some(stem) = Path::new(raw_base).file_stem().and_then(|s| s.to_str()) {
        let low = stem.to_ascii_lowercase();
        if low.len() >= 2
            && !matches!(
                low.as_str(),
                "launcher" | "start" | "update" | "updater" | "app" | "main" | "client" | "bin"
            )
        {
            push_unique(&low);
            if let Some(spaced) = split_camel_case_words(stem) {
                push_unique(&spaced);
                if let Some(first) = spaced.split_whitespace().next() {
                    if first.len() >= 4 {
                        push_unique(first);
                    }
                }
            }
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
    let compact_raw: String = raw
        .chars()
        .filter(|c| !c.is_whitespace() && *c != '-' && *c != '_')
        .collect();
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
                Some(' ' | '(' | '（' | '-' | ':' | '：' | '[' | '【' | '\n' | '\r' | '.')
            ) {
                Some(85)
            } else {
                None
            }
        } else {
            let compact_cand: String = cand
                .chars()
                .filter(|c| !c.is_whitespace() && *c != '-' && *c != '_')
                .collect();
            if compact_cand.chars().count() >= 4 && compact_raw.starts_with(&compact_cand) {
                Some(78)
            } else {
                None
            }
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
        "leigod.exe" | "leishen.exe" | "leigod_launcher.exe" | "leigodlauncher.exe" | "leigod_tray.exe" => Some("雷神加速器"),
        "kook.exe" => Some("KOOK"),
        "yy.exe" => Some("YY语音"),
        "obs64.exe" => Some("OBS Studio"),
        "potplayermini64.exe" | "potplayermini.exe" => Some("PotPlayer"),
        "obsidian.exe" => Some("Obsidian"),
        "everything.exe" | "everything64.exe" => Some("Everything"),
        "todesk.exe" => Some("ToDesk"),
        "anydesk.exe" => Some("AnyDesk"),
        "rustdesk.exe" => Some("RustDesk"),
        "crossdesk.exe" => Some("CrossDesk"),
        "argusmonitor.exe" | "argus.exe" => Some("Argus Monitor"),
        "losslessscaling.exe" => Some("Lossless Scaling"),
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
            } else if norm.contains("leigod") || norm.contains("leishen") {
                Some("雷神加速器")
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
        "chrome.exe",
        "msedge.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "vivaldi.exe",
        "arc.exe",
        "360chrome.exe",
        "360se.exe",
        "explorer.exe",
        "arke.exe",
        "files.exe",
        "totalcmd.exe",
        "totalcmd64.exe",
        "cmd.exe",
        "powershell.exe",
        "pwsh.exe",
        "wt.exe",
        "notepad.exe",
        "notepad++.exe",
        "code.exe",
        "cursor.exe",
        "windsurf.exe",
        "winword.exe",
        "excel.exe",
        "powerpnt.exe",
        "onenote.exe",
        "wps.exe",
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
        "vlc.exe",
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
