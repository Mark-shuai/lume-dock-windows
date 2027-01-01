//! Zero-injection Windows System Tray icon proxy via UI Automation (UIA).
//!
//! Enumerates third-party tray icons in `Shell_TrayWnd` without injecting DLLs or hooking
//! `explorer.exe`, and activates them with left-click (`Invoke` / cursor click) or
//! right-click (native app context menu), plus an instant fallback to the native overflow flyout.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayProxyItem {
    pub id: String,
    pub name: String,
    pub source: String,
    pub x: i32,
    pub y: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hwnd: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub pid: Option<u32>,
    #[serde(default)]
    pub running_hidden: bool,
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn app_candidates_cache_ttl_secs(cached_count: usize) -> u64 {
    if cached_count < 8 { 5 } else { 45 }
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn tray_list_cache_ttl_ms(items: &[TrayProxyItem]) -> u64 {
    let incomplete = items.is_empty()
        || items
            .iter()
            .any(|it| it.target.is_none() || it.icon.is_none());
    if incomplete { 700 } else { 2200 }
}

fn normalize_match_token(raw: &str) -> String {
    raw.trim()
        .to_ascii_lowercase()
        .chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '-' | '_' | '.' | ':' | '—' | '·' | '|' | '(' | ')' | '[' | ']'))
        .collect()
}

fn strip_tray_status_suffix(raw: &str) -> &str {
    let trimmed = raw.trim();
    for sep in [" - ", " — ", " · ", " | ", "\n", " (", "（", "(", ": ", "：", "·", "—"] {
        if let Some((head, _)) = trimmed.split_once(sep) {
            if head.trim().chars().count() >= 2 {
                return head.trim();
            }
        }
    }
    trimmed
}

/// Canonical brand alias group shared by icon matching and UIA/resident deduplication.
/// Ensures labels like "雷神网游加速器", "雷神", and "Leigod" map to the exact same group
/// while strictly separating distinct products sharing a substring (e.g. "微信" vs "微信输入法").
fn tray_alias_group(raw: &str) -> Option<(&'static str, &'static [&'static str])> {
    let base_norm = normalize_match_token(strip_tray_status_suffix(raw));
    let full_norm = normalize_match_token(raw);
    if full_norm.is_empty() {
        return None;
    }

    if full_norm.contains("微信输入法") || full_norm.contains("wetype") {
        Some(("wetype", &["wetype", "微信输入法"]))
    } else if full_norm.contains("微信") || full_norm.contains("wechat") || full_norm.contains("weixin") {
        Some(("wechat", &["wechat", "weixin", "微信"]))
    } else if full_norm.contains("雷神") || full_norm.contains("leigod") || full_norm.contains("leishen") {
        Some(("leigod", &["leigod", "leishen", "leigodlauncher", "leigodacc", "雷神加速器", "雷神网游加速器", "雷神"]))
    } else if full_norm.contains("火绒") || full_norm.contains("huorong") || full_norm.contains("usysdiag") {
        Some(("huorong", &["huorong", "usysdiag", "sysdiag", "火绒安全软件", "火绒安全", "火绒"]))
    } else if full_norm.contains("uu远程") || full_norm.contains("uuremote") {
        Some(("uuremote", &["uuremote", "uu远程"]))
    } else if full_norm.contains("uu加速器") || full_norm.contains("uubooster") || full_norm.contains("neteaseuu") {
        Some(("uubooster", &["uubooster", "neteaseuu", "uu加速器"]))
    } else if full_norm.contains("网易云") || full_norm.contains("cloudmusic") {
        Some(("cloudmusic", &["cloudmusic", "网易云音乐", "网易云"]))
    } else if full_norm.contains("qq音乐") || full_norm.contains("qqmusic") {
        Some(("qqmusic", &["qqmusic", "qq音乐"]))
    } else if full_norm == "qq" || base_norm == "qq" || full_norm.contains("腾讯qq") || full_norm.contains("qqnt") {
        Some(("qq", &["qq", "qqnt", "腾讯qq"]))
    } else if full_norm.contains("钉钉") || full_norm.contains("dingtalk") {
        Some(("dingtalk", &["dingtalk", "钉钉"]))
    } else if full_norm.contains("飞书") || full_norm.contains("feishu") || full_norm.contains("lark") {
        Some(("feishu", &["feishu", "lark", "飞书"]))
    } else if full_norm.contains("clash") {
        Some(("clash", &["clashverge", "clashnyanpasu", "clashforwindows", "clash"]))
    } else if full_norm.contains("steam") {
        Some(("steam", &["steam"]))
    } else if full_norm.contains("discord") {
        Some(("discord", &["discord"]))
    } else if full_norm.contains("v2ray") {
        Some(("v2ray", &["v2rayn", "v2ray"]))
    } else if full_norm.contains("小黑盒") || full_norm.contains("heybox") {
        Some(("heybox", &["heybox", "小黑盒"]))
    } else if full_norm.contains("snipaste") {
        Some(("snipaste", &["snipaste"]))
    } else if full_norm.contains("pixpin") {
        Some(("pixpin", &["pixpin"]))
    } else if full_norm.contains("potplayer") {
        Some(("potplayer", &["potplayer"]))
    } else if full_norm.contains("obs") {
        Some(("obs", &["obs64", "obsstudio", "obs"]))
    } else if full_norm.contains("nvidia") {
        Some(("nvidia", &["nvidia", "nvcontainer"]))
    } else if full_norm.contains("powertoys") {
        Some(("powertoys", &["powertoys"]))
    } else if full_norm.contains("onedrive") {
        Some(("onedrive", &["onedrive"]))
    } else if full_norm.contains("米哈游") || full_norm.contains("hoyoplay") || base_norm == "hyp" {
        Some(("hoyoplay", &["hyp", "hoyoplay", "米哈游启动器", "mihoyo"]))
    } else if full_norm.contains("wegame") {
        Some(("wegame", &["wegame"]))
    } else if full_norm.contains("迅雷") || full_norm.contains("xunlei") {
        Some(("thunder", &["thunder", "xunlei", "迅雷"]))
    } else if full_norm.contains("向日葵") || full_norm.contains("sunlogin") {
        Some(("sunlogin", &["sunlogin", "sunloginclient", "向日葵"]))
    } else if full_norm.contains("todesk") {
        Some(("todesk", &["todesk"]))
    } else if full_norm.contains("crossdesk") {
        Some(("crossdesk", &["crossdesk"]))
    } else if full_norm.contains("百度网盘") || full_norm.contains("baidunetdisk") {
        Some(("baidunetdisk", &["baidunetdisk", "百度网盘"]))
    } else if full_norm.contains("阿里云盘") || full_norm.contains("aliyundrive") || full_norm.contains("alidrive") {
        Some(("aliyundrive", &["aliyundrive", "alidrive", "阿里云盘"]))
    } else if full_norm.contains("夸克网盘") || full_norm.contains("quarkclouddrive") {
        Some(("quark", &["quarkclouddrive", "quark", "夸克网盘"]))
    } else if full_norm.contains("sunshine") {
        Some(("sunshine", &["sunshine"]))
    } else if full_norm.contains("lossless") {
        Some(("lossless", &["losslessscaling", "lossless"]))
    } else if full_norm.contains("everything") {
        Some(("everything", &["everything"]))
    } else {
        None
    }
}

/// Zero-injection matcher connecting a tray button's UIA label (e.g. `"微信"`, `"Clash Verge v2.0"`,
/// `"Steam - 已登录"`) to a known local executable/shortcut target so we can display its real HD icon.
pub fn match_tray_name_to_target(
    tray_name: &str,
    candidates: &[(String, String)],
) -> Option<String> {
    let base = strip_tray_status_suffix(tray_name);
    let base_norm = normalize_match_token(base);
    let full_norm = normalize_match_token(tray_name);
    if base_norm.is_empty() {
        return None;
    }

    let query_group = tray_alias_group(tray_name);
    let aliases: &[&str] = query_group.map(|(_, list)| list).unwrap_or(&[]);

    let mut best: Option<(i32, &str)> = None;
    for (cand_name, cand_target) in candidates {
        if cand_target.trim().is_empty() {
            continue;
        }
        let cn = normalize_match_token(cand_name);
        let stem = std::path::Path::new(cand_target)
            .file_stem()
            .and_then(|s| s.to_str())
            .map(normalize_match_token)
            .unwrap_or_default();
        let path_norm = normalize_match_token(cand_target);
        let cand_group = tray_alias_group(cand_name)
            .or_else(|| tray_alias_group(&stem))
            .or_else(|| tray_alias_group(cand_target));

        // Never cross-match two distinct known brands (e.g. "微信" must never hijack "微信输入法").
        if let (Some((qg, _)), Some((cg, _))) = (query_group, cand_group) {
            if qg != cg {
                continue;
            }
        }

        let mut score = 0i32;
        let has_word_boundary_prefix = |haystack: &str, needle: &str| -> bool {
            let h = haystack.trim().to_ascii_lowercase();
            let n = needle.trim().to_ascii_lowercase();
            if n.chars().count() < 2 || h.len() <= n.len() {
                return false;
            }
            if let Some(rest) = h.strip_prefix(&n) {
                matches!(
                    rest.chars().next(),
                    Some(' ' | '-' | '_' | '.' | ':' | '：' | '(' | '（' | '[' | '【' | '/')
                )
            } else {
                false
            }
        };
        let safe_norm_prefix = |longer: &str, shorter: &str| -> bool {
            if !longer.starts_with(shorter) {
                return false;
            }
            let short_len = shorter.chars().count();
            let long_len = longer.chars().count();
            let min_ok = if shorter.is_ascii() { short_len >= 4 } else { short_len >= 3 };
            if !min_ok {
                return false;
            }
            let rest = &longer[shorter.len()..];
            let rest_is_version = rest.chars().next().is_some_and(|c| c.is_ascii_digit())
                || (rest.starts_with('v') && rest[1..].chars().next().is_some_and(|c| c.is_ascii_digit()));
            rest_is_version || short_len * 10 >= long_len * 6
        };
        let min_contains = |s: &str| {
            let n = s.chars().count();
            if s.is_ascii() { n >= 5 } else { n >= 4 }
        };
        let alias_contains_ok = |a: &str| {
            let len = a.chars().count();
            if a.is_ascii() { len >= 3 } else { len >= 2 }
        };
        let path_alias_ok = |a: &str| {
            let len = a.chars().count();
            if a.is_ascii() { len >= 5 } else { len >= 2 }
        };
        if !cn.is_empty() && (cn == base_norm || cn == full_norm) {
            score = 100;
        } else if !stem.is_empty() && (stem == base_norm || stem == full_norm) {
            score = 95;
        } else if !aliases.is_empty()
            && aliases.iter().any(|a| cn == *a || stem == *a)
        {
            score = 92;
        } else if query_group.is_some()
            && cand_group.is_some()
            && query_group.map(|g| g.0) == cand_group.map(|g| g.0)
        {
            score = 88;
        } else if !aliases.is_empty()
            && aliases
                .iter()
                .any(|a| alias_contains_ok(a) && (cn.contains(a) || stem.contains(a)))
        {
            score = 80;
        } else if !aliases.is_empty()
            && aliases
                .iter()
                .any(|a| path_alias_ok(a) && path_norm.contains(a))
        {
            score = 76;
        } else if !cn.is_empty()
            && (has_word_boundary_prefix(base, cand_name)
                || has_word_boundary_prefix(cand_name, base)
                || safe_norm_prefix(&base_norm, &cn)
                || safe_norm_prefix(&cn, &base_norm))
        {
            score = 72;
        } else if !stem.is_empty()
            && (safe_norm_prefix(&base_norm, &stem) || safe_norm_prefix(&stem, &base_norm))
        {
            score = 68;
        } else if min_contains(&base_norm)
            && min_contains(&cn)
            && (cn.contains(&base_norm) || full_norm.contains(&cn))
        {
            score = 55;
        }

        if score > best.map(|b| b.0).unwrap_or(0) {
            best = Some((score, cand_target.as_str()));
        }
    }

    best.map(|(_, t)| t.to_string())
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TrayProxyListResult {
    pub supported: bool,
    pub items: Vec<TrayProxyItem>,
    pub has_overflow: bool,
}

/// Filters out Windows system chrome buttons (Start, Search, Task View, Widgets, Clock,
/// Quick Settings, Overflow Chevron, and Lume Dock itself) so the tray proxy focuses cleanly
/// on third-party background app icons.
pub fn is_third_party_tray_button(auto_id: &str, name: &str) -> bool {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return false;
    }
    let aid = auto_id.trim().to_ascii_lowercase();
    let low = trimmed.to_ascii_lowercase();

    if low.contains("lume dock") {
        return false;
    }
    if aid.starts_with("appid:")
        || matches!(
            aid.as_str(),
            "startbutton"
                | "searchbutton"
                | "taskviewbutton"
                | "widgetsbutton"
                | "showdesktop"
                | "systemtrayicon"
                | "clockbutton"
                | "notificationcenterbutton"
                | "controlcenterbutton"
                | "inputindicator"
        )
    {
        return false;
    }
    if aid.contains("chevron")
        || aid.contains("overflow")
        || low.contains("show hidden icons")
        || low.contains("显示隐藏的图标")
        || low.contains("通知区域")
        || low.contains("system clock")
        || low.contains("系统时钟")
        || low.contains("notification center")
        || low.contains("快速设置")
        || low.contains("quick settings")
        || low.contains("显示桌面")
        || low.contains("show desktop")
        || low.contains("任务视图")
        || low.contains("task view")
        || low == "开始"
        || low == "start"
        || low == "搜索"
        || low == "search"
    {
        return false;
    }
    true
}

/// Scores how closely an accessible Windows tray icon button tooltip matches a requested
/// account/app query so multi-account tray icons (e.g. 3 logged-in QQ accounts) always click
/// the exact requested account instead of the first generic "QQ" button.
pub fn tray_button_match_score(
    button_name: &str,
    query_name: &str,
    target_exe: Option<&str>,
) -> u8 {
    let raw = button_name.trim().to_ascii_lowercase();
    if raw.is_empty() {
        return 0;
    }
    let q = query_name.trim().to_ascii_lowercase();
    if !q.is_empty() {
        if raw == q {
            return 100;
        }
        let raw_line = raw.lines().next().unwrap_or(&raw).trim();
        let q_line = q.lines().next().unwrap_or(&q).trim();
        if !raw_line.is_empty() && raw_line == q_line {
            return 92;
        }
        // Check if query carries an account-specific suffix (e.g. "QQ: 账号B(222)" or "QQ · 小号B")
        // that distinguishes one account from another; if so, require that discriminator to match
        // before falling back to a generic "QQ" base match.
        let q_base = strip_tray_status_suffix(&q);
        let b_base = strip_tray_status_suffix(&raw);
        let q_suffix = q_line
            .strip_prefix(q_base)
            .unwrap_or("")
            .trim_start_matches([':', '：', '-', '—', '·', '|', ' '])
            .trim();
        let is_multi_exe = target_exe
            .map(crate::win_windows::is_multi_account_chat_exe)
            .unwrap_or(false);
        if !q_suffix.is_empty() && q_suffix.chars().count() >= 2 && !q_suffix.starts_with('#') {
            if raw.contains(q_suffix) {
                return 85;
            }
            // When targeting a specific multi-account tooltip like "QQ: 账号B(222)", never
            // falsely match a different account's button ("QQ: 账号A(111)") on generic "QQ".
            if is_multi_exe {
                return 0;
            }
        }
        if !q_base.is_empty() && (raw == q_base || b_base == q || b_base == q_base) {
            return 55;
        }
        if crate::win_windows::tray_button_matches_candidates(&raw, &[q.clone(), q_base.to_string()]).is_some()
        {
            return 45;
        }
    }
    if let Some(exe) = target_exe {
        let cands = crate::win_windows::build_tray_match_candidates(exe, query_name);
        if crate::win_windows::tray_button_matches_candidates(&raw, &cands).is_some() {
            return 40;
        }
    }
    0
}

pub fn tray_button_matches_query(
    button_name: &str,
    query_name: &str,
    target_exe: Option<&str>,
) -> bool {
    tray_button_match_score(button_name, query_name, target_exe) > 0
}

/// Merges visible/overflow UIA tray items with zero-injection hidden tray-resident desktop apps
/// (e.g. Heybox / WeChat / QQ minimized to tray via X), deduplicating by normalized executable path
/// or display token while preserving multiple simultaneous accounts (distinct PIDs / tooltips)
/// for multi-account chat apps like QQ / TIM / WeChat.
pub fn merge_tray_proxy_items(
    mut uia_items: Vec<TrayProxyItem>,
    resident_apps: Vec<crate::win_windows::HiddenTrayApp>,
) -> Vec<TrayProxyItem> {
    let mut existing_targets: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut existing_names: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut existing_pids: std::collections::HashSet<u32> = std::collections::HashSet::new();

    for item in &uia_items {
        if let Some(pid) = item.pid {
            existing_pids.insert(pid);
        }
        if let Some(ref t) = item.target {
            let ek = crate::win_windows::executable_key(t);
            if !ek.is_empty() {
                existing_targets.insert(ek);
            }
        }
        let n = normalize_match_token(strip_tray_status_suffix(&item.name));
        if !n.is_empty() {
            existing_names.insert(n);
        }
    }

    for res in resident_apps {
        let ek = if res.exe_key.is_empty() {
            crate::win_windows::executable_key(&res.exe)
        } else {
            res.exe_key.clone()
        };
        let multi_account = crate::win_windows::is_multi_account_chat_exe(&ek);
        if let Some(pid) = res.pid {
            if existing_pids.contains(&pid) {
                continue;
            }
        }
        let norm_name = normalize_match_token(&res.name);
        let norm_base_name = normalize_match_token(strip_tray_status_suffix(&res.name));
        let res_group = tray_alias_group(&res.name).or_else(|| tray_alias_group(&res.exe));
        // If already captured via UIA, enrich an unclaimed UIA entry with target/hwnd/pid/running_hidden.
        let mut merged_into_existing = false;
        for item in &mut uia_items {
            if multi_account && item.pid.is_some() && item.pid != res.pid {
                continue;
            }
            let same_target = item
                .target
                .as_deref()
                .map(|t| !ek.is_empty() && crate::win_windows::exe_matches_target(t, &ek))
                .unwrap_or(false);
            let item_norm = normalize_match_token(strip_tray_status_suffix(&item.name));
            let item_group = tray_alias_group(&item.name)
                .or_else(|| item.target.as_deref().and_then(tray_alias_group));
            let alias_conflict = res_group.is_some()
                && item_group.is_some()
                && res_group.map(|g| g.0) != item_group.map(|g| g.0);
            let same_alias = res_group.is_some()
                && res_group.map(|g| g.0) == item_group.map(|g| g.0);
            let same_name = !norm_base_name.is_empty()
                && !item_norm.is_empty()
                && (item_norm == norm_base_name
                    || (norm_base_name.chars().count() >= 2 && item_norm.contains(&norm_base_name))
                    || (item_norm.chars().count() >= 2 && norm_base_name.contains(&item_norm)));
            if !alias_conflict && (same_target || same_alias || same_name) {
                if item.target.is_none() && !res.exe.is_empty() {
                    item.target = Some(res.exe.clone());
                }
                if item.name.trim().chars().count() <= 2
                    && res.name.trim().chars().count() > item.name.trim().chars().count()
                {
                    item.name = res.name.clone();
                }
                if item.hwnd.is_none() {
                    item.hwnd = res.hwnd.clone();
                }
                if item.pid.is_none() {
                    item.pid = res.pid;
                }
                if let Some(pid) = res.pid {
                    existing_pids.insert(pid);
                }
                item.running_hidden = true;
                merged_into_existing = true;
                break;
            }
        }
        if merged_into_existing {
            continue;
        }
        if !multi_account {
            if (!ek.is_empty() && existing_targets.contains(&ek))
                || (!norm_name.is_empty() && existing_names.contains(&norm_name))
            {
                continue;
            }
        } else if res.pid.is_none() && !ek.is_empty() && existing_targets.contains(&ek) {
            continue;
        }
        if !ek.is_empty() {
            existing_targets.insert(ek);
        }
        if !norm_name.is_empty() {
            existing_names.insert(norm_name);
        }
        if let Some(pid) = res.pid {
            existing_pids.insert(pid);
        }
        uia_items.push(TrayProxyItem {
            id: format!("resident-{}", uia_items.len()),
            name: res.name,
            source: "resident".into(),
            x: 0,
            y: 0,
            icon: None,
            target: if res.exe.is_empty() { None } else { Some(res.exe) },
            hwnd: res.hwnd,
            pid: res.pid,
            running_hidden: true,
        });
        if uia_items.len() >= 24 {
            break;
        }
    }

    // Disambiguate identical generic names when multiple accounts of the same app sit in the tray
    // (e.g. 3 hidden "QQ" resident processes become "QQ #1", "QQ #2", "QQ #3").
    let mut name_counts: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for item in &uia_items {
        *name_counts.entry(item.name.trim().to_ascii_lowercase()).or_insert(0) += 1;
    }
    let mut seen_seq: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    for item in &mut uia_items {
        let key = item.name.trim().to_ascii_lowercase();
        if name_counts.get(&key).copied().unwrap_or(0) > 1 {
            let idx = seen_seq.entry(key).or_insert(0);
            *idx += 1;
            item.name = format!("{} #{}", item.name.trim(), *idx);
        }
    }

    uia_items
}

#[cfg(windows)]
mod platform {
    use super::{
        is_third_party_tray_button, tray_button_match_score, TrayProxyItem, TrayProxyListResult,
    };
    use std::collections::HashSet;
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::Foundation::{HWND, LPARAM, POINT, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromPoint, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationInvokePattern, TreeScope_Descendants,
        UIA_ButtonControlTypeId, UIA_InvokePatternId,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_KEYUP, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTDOWN,
        MOUSEEVENTF_RIGHTUP, MOUSEINPUT, VIRTUAL_KEY, VK_B, VK_ESCAPE, VK_LWIN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowRect,
        IsWindowVisible, PostMessageW, SetCursorPos, SetForegroundWindow, ShowWindow, SW_HIDE,
        SW_SHOWNA, WM_ACTIVATE, WM_CANCELMODE,
    };

    fn find_window_by_class(class_name: &str) -> Option<HWND> {
        let wide: Vec<u16> = class_name.encode_utf16().chain(Some(0)).collect();
        unsafe {
            let hwnd = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()).ok()?;
            if hwnd.0.is_null() {
                None
            } else {
                Some(hwnd)
            }
        }
    }

    fn is_chevron_button(auto_id: &str, name: &str) -> bool {
        let aid = auto_id.trim().to_ascii_lowercase();
        let low = name.trim().to_ascii_lowercase();
        aid.contains("chevron")
            || aid.contains("overflow")
            || aid == "systemtrayicon"
            || low.contains("show hidden icons")
            || low.contains("显示隐藏的图标")
    }

    fn click_point(x: i32, y: i32, right_click: bool, restore_cursor: bool) {
        unsafe {
            let mut orig = POINT::default();
            let saved = GetCursorPos(&mut orig).is_ok().then_some(orig);
            let _ = SetCursorPos(x, y);
            std::thread::sleep(std::time::Duration::from_millis(18));
            let (down_flag, up_flag) = if right_click {
                (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP)
            } else {
                (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP)
            };
            let inputs = [
                INPUT {
                    r#type: INPUT_MOUSE,
                    Anonymous: INPUT_0 {
                        mi: MOUSEINPUT {
                            dwFlags: down_flag,
                            ..Default::default()
                        },
                    },
                },
                INPUT {
                    r#type: INPUT_MOUSE,
                    Anonymous: INPUT_0 {
                        mi: MOUSEINPUT {
                            dwFlags: up_flag,
                            ..Default::default()
                        },
                    },
                },
            ];
            let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
            if restore_cursor {
                std::thread::sleep(std::time::Duration::from_millis(24));
                if let Some(pt) = saved {
                    let _ = SetCursorPos(pt.x, pt.y);
                }
            }
        }
    }

    fn scan_uia_container(
        automation: &IUIAutomation,
        hwnd: HWND,
        source_label: &str,
        filter_half: bool,
        seen: &mut HashSet<String>,
        items: &mut Vec<TrayProxyItem>,
        has_overflow: &mut bool,
    ) {
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return;
            }
            let mut tray_rect = RECT::default();
            let has_tray_rect = GetWindowRect(hwnd, &mut tray_rect).is_ok();
            let tray_w = tray_rect.right - tray_rect.left;
            let tray_h = tray_rect.bottom - tray_rect.top;
            let Ok(root) = automation.ElementFromHandle(hwnd) else {
                return;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let Ok(rect) = el.CurrentBoundingRectangle() else { continue };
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
                if is_chevron_button(&auto_id, &name) {
                    *has_overflow = true;
                    continue;
                }
                if !is_third_party_tray_button(&auto_id, &name) {
                    continue;
                }
                let aid_low = auto_id.trim().to_ascii_lowercase();
                let explicit_tray = aid_low == "notifyitemicon"
                    || aid_low.contains("notify")
                    || aid_low.contains("tray");
                if filter_half && !explicit_tray && has_tray_rect {
                    let horizontal = tray_w >= tray_h;
                    if horizontal && cx < tray_rect.left + tray_w / 2 {
                        continue;
                    }
                    if !horizontal && cy < tray_rect.top + tray_h / 2 {
                        continue;
                    }
                }
                let clean_name = name.trim().to_string();
                let dedup = clean_name.to_ascii_lowercase();
                if !seen.insert(dedup) {
                    continue;
                }
                items.push(TrayProxyItem {
                    id: format!("tray-{}", items.len()),
                    name: clean_name,
                    source: source_label.into(),
                    x: cx,
                    y: cy,
                    icon: None,
                    target: None,
                    hwnd: None,
                    pid: None,
                    running_hidden: false,
                });
                if items.len() >= 24 {
                    break;
                }
            }
        }
    }

    static TRAY_LIST_CACHE: std::sync::OnceLock<
        std::sync::Mutex<Option<(std::time::Instant, TrayProxyListResult)>>,
    > = std::sync::OnceLock::new();
    static TRAY_SCAN_IN_FLIGHT: std::sync::atomic::AtomicBool =
        std::sync::atomic::AtomicBool::new(false);
    static APP_CANDIDATES_CACHE: std::sync::OnceLock<
        std::sync::Mutex<Option<(std::time::Instant, Vec<(String, String)>)>>,
    > = std::sync::OnceLock::new();

    fn cached_installed_app_candidates() -> Vec<(String, String)> {
        let cache = APP_CANDIDATES_CACHE.get_or_init(|| std::sync::Mutex::new(None));
        if let Ok(g) = cache.lock() {
            if let Some((at, ref list)) = *g {
                // On cold Windows boot, Start Menu / registry I/O may briefly yield sparse
                // results; keep a short 5s TTL until a healthy app catalog is populated.
                let ttl = std::time::Duration::from_secs(super::app_candidates_cache_ttl_secs(
                    list.len(),
                ));
                if at.elapsed() < ttl {
                    return list.clone();
                }
            }
        }
        let app_res = crate::win_apps::list_apps(&[], false);
        let list: Vec<(String, String)> = app_res
            .items
            .into_iter()
            .filter(|a| !a.target.is_empty())
            .map(|a| (a.name, a.target))
            .collect();
        if let Ok(mut g) = cache.lock() {
            *g = Some((std::time::Instant::now(), list.clone()));
        }
        list
    }

    pub fn list_system_tray_icons() -> TrayProxyListResult {
        use std::sync::atomic::Ordering;
        let cache = TRAY_LIST_CACHE.get_or_init(|| std::sync::Mutex::new(None));
        let cached_now = cache.lock().ok().and_then(|g| g.clone());
        if let Some((at, ref res)) = cached_now {
            // Keep cache short (700ms) while cold-boot tray entries are still missing
            // resolved targets or icons so boot-settling refreshes converge quickly.
            let ttl = std::time::Duration::from_millis(super::tray_list_cache_ttl_ms(&res.items));
            if at.elapsed() < ttl {
                return res.clone();
            }
        }
        // Strict single-flight guard: if a UIA / EnumWindows tray scan is already running under
        // heavy game/emulator load (e.g. LOL + MuMu), return the cached snapshot immediately
        // instead of piling up concurrent COM threads on Tokio's blocking pool.
        if TRAY_SCAN_IN_FLIGHT
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return cached_now.map(|(_, r)| r).unwrap_or(TrayProxyListResult {
                supported: true,
                items: Vec::new(),
                has_overflow: false,
            });
        }
        struct InFlightGuard;
        impl Drop for InFlightGuard {
            fn drop(&mut self) {
                TRAY_SCAN_IN_FLIGHT.store(false, Ordering::SeqCst);
            }
        }
        let _in_flight = InFlightGuard;

        let own_pid = std::process::id();
        let own_exe = std::env::current_exe()
            .ok()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        let mut uia_items: Vec<TrayProxyItem> = Vec::new();
        let mut has_overflow = false;

        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            if let Ok(automation) =
                CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
            {
                let mut seen = HashSet::new();
                if let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") {
                    if IsWindowVisible(tray_hwnd).as_bool() {
                        scan_uia_container(
                            &automation,
                            tray_hwnd,
                            "taskbar",
                            true,
                            &mut seen,
                            &mut uia_items,
                            &mut has_overflow,
                        );
                    } else {
                        has_overflow = true;
                    }
                }
                if let Some(ov_hwnd) = find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                    .or_else(|| find_window_by_class("NotifyIconOverflowWindow"))
                {
                    scan_uia_container(
                        &automation,
                        ov_hwnd,
                        "overflow",
                        false,
                        &mut seen,
                        &mut uia_items,
                        &mut has_overflow,
                    );
                }
            }
            if com_ok {
                CoUninitialize();
            }
        }

        // Compute visible windows and running process paths ONCE and share across resident scan +
        // UIA matching (previously invoked EnumWindows and Toolhelp32 redundantly multiple times).
        let win_res = crate::win_windows::list_windows(own_pid, &own_exe);
        let running_procs = crate::win_windows::list_running_process_paths();
        let resident_apps = crate::win_windows::list_hidden_tray_resident_apps_with_snapshot(
            own_pid,
            &own_exe,
            &win_res,
            &running_procs,
        );

        let installed_cands = cached_installed_app_candidates();
        if !uia_items.is_empty() {
            let mut candidates: Vec<(String, String)> = Vec::new();
            for r in &resident_apps {
                if !r.exe.is_empty() {
                    candidates.push((r.name.clone(), r.exe.clone()));
                }
            }
            for w in &win_res.windows {
                if !w.exe.is_empty() {
                    candidates.push((w.app_name.clone(), w.exe.clone()));
                }
            }
            for proc_path in &running_procs {
                if let Some(known) = crate::win_windows::known_tray_resident_app_name(proc_path) {
                    candidates.push((known.to_string(), proc_path.clone()));
                } else if let Some(stem) = std::path::Path::new(proc_path)
                    .file_stem()
                    .and_then(|s| s.to_str())
                {
                    let sl = stem.to_ascii_lowercase();
                    if sl.len() >= 3
                        && !matches!(
                            sl.as_str(),
                            "svchost"
                                | "conhost"
                                | "explorer"
                                | "runtimebroker"
                                | "dllhost"
                                | "dwm"
                                | "csrss"
                                | "winlogon"
                                | "services"
                                | "lsass"
                                | "searchhost"
                                | "sihost"
                                | "ctfmon"
                                | "taskhostw"
                                | "shellexperiencehost"
                                | "startmenuexperiencehost"
                                | "applicationframehost"
                                | "textinputhost"
                                | "widgetservice"
                                | "msedgewebview2"
                        )
                    {
                        candidates.push((stem.to_string(), proc_path.clone()));
                    }
                }
            }
            candidates.extend(installed_cands.iter().cloned());
            for item in &mut uia_items {
                if let Some(target) = super::match_tray_name_to_target(&item.name, &candidates) {
                    item.target = Some(target);
                }
            }
        }

        let mut items = super::merge_tray_proxy_items(uia_items, resident_apps);
        for item in &mut items {
            if item.icon.is_none() {
                if let Some(ref target) = item.target {
                    item.icon = crate::win_icons::get_icon_cached(target);
                }
            }
            // Fallback to Start Menu / Desktop installed shortcut icon when the matched wrapper
            // executable lacks an embedded icon resource or target wasn't found yet.
            if item.icon.is_none() && !installed_cands.is_empty() {
                if let Some(shortcut_target) =
                    super::match_tray_name_to_target(&item.name, &installed_cands)
                {
                    if let Some(icon) = crate::win_icons::get_icon_cached(&shortcut_target) {
                        item.icon = Some(icon);
                        if item.target.is_none() {
                            item.target = Some(shortcut_target);
                        }
                    }
                }
            }
        }

        let res = TrayProxyListResult {
            supported: true,
            items,
            has_overflow,
        };
        if let Ok(mut guard) = cache.lock() {
            *guard = Some((std::time::Instant::now(), res.clone()));
        }
        res
    }

    fn is_rect_truly_on_screen(rc: &RECT) -> bool {
        let w = rc.right - rc.left;
        let h = rc.bottom - rc.top;
        if w < 10 || h < 10 {
            return false;
        }
        unsafe {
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
            let vis_w = (rc.right.min(mr.right) - rc.left.max(mr.left)).max(0);
            let vis_h = (rc.bottom.min(mr.bottom) - rc.top.max(mr.top)).max(0);
            vis_w * 2 >= w && vis_h * 2 >= h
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
            is_rect_truly_on_screen(&rc)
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
                        dwFlags: KEYBD_EVENT_FLAGS(0),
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

    fn detect_popup_menu_appeared(prev_fg: HWND, container_hwnd: HWND) -> bool {
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(220);
        unsafe {
            loop {
                if let Some(menu_hwnd) = find_window_by_class("#32768") {
                    if IsWindowVisible(menu_hwnd).as_bool() {
                        return true;
                    }
                }
                let fg = GetForegroundWindow();
                if !fg.0.is_null() && fg != prev_fg && fg != container_hwnd {
                    let mut cls_buf = [0u16; 128];
                    let len = GetClassNameW(fg, &mut cls_buf);
                    let cls = String::from_utf16_lossy(&cls_buf[..len.max(0) as usize]);
                    if cls != "Shell_TrayWnd" && cls != "TopLevelWindowForOverflowXamlIsland" {
                        return true;
                    }
                }
                if std::time::Instant::now() >= deadline {
                    return false;
                }
                std::thread::sleep(std::time::Duration::from_millis(25));
            }
        }
    }

    fn try_activate_uia_in_hwnd(
        automation: &IUIAutomation,
        hwnd: HWND,
        query_name: &str,
        target_exe: Option<&str>,
        right_click: bool,
    ) -> bool {
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() {
                return false;
            }
            let Ok(root) = automation.ElementFromHandle(hwnd) else {
                return false;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return false;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return false;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            let mut best: Option<(u8, windows::Win32::UI::Accessibility::IUIAutomationElement, i32, i32)> = None;
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                let score = tray_button_match_score(&name, query_name, target_exe);
                if score == 0 {
                    continue;
                }
                let Ok(rect) = el.CurrentBoundingRectangle() else { continue };
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                if w < 10 || h < 10 || !is_rect_truly_on_screen(&rect) {
                    continue;
                }
                let cx = rect.left + w / 2;
                let cy = rect.top + h / 2;
                if best.as_ref().map(|(bs, _, _, _)| score > *bs).unwrap_or(true) {
                    best = Some((score, el, cx, cy));
                    if score == 100 {
                        break;
                    }
                }
            }
            if let Some((_, el, cx, cy)) = best {
                if !right_click {
                    if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                        if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                            if inv.Invoke().is_ok() {
                                return true;
                            }
                        }
                    }
                    click_point(cx, cy, false, true);
                    return true;
                }
                let prev_fg = GetForegroundWindow();
                let _ = SetForegroundWindow(hwnd);
                std::thread::sleep(std::time::Duration::from_millis(25));
                click_point(cx, cy, true, false);
                return detect_popup_menu_appeared(prev_fg, hwnd);
            }
            false
        }
    }

    /// Invokes a matching tray button directly via UIA `InvokePattern` even when the overflow
    /// container is hidden, avoiding exposing Windows 11's native overflow popup at all.
    fn try_invoke_hidden_uia_in_hwnd(
        automation: &IUIAutomation,
        hwnd: HWND,
        query_name: &str,
        target_exe: Option<&str>,
    ) -> bool {
        unsafe {
            let Ok(root) = automation.ElementFromHandle(hwnd) else {
                return false;
            };
            let Ok(cond) = automation.CreateTrueCondition() else {
                return false;
            };
            let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                return false;
            };
            let len = arr.Length().unwrap_or(0).min(400);
            let mut best: Option<(u8, IUIAutomationInvokePattern)> = None;
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                let score = tray_button_match_score(&name, query_name, target_exe);
                if score == 0 {
                    continue;
                }
                if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                    if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                        if best.as_ref().map(|(bs, _)| score > *bs).unwrap_or(true) {
                            best = Some((score, inv));
                            if score == 100 {
                                break;
                            }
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

    fn toggle_overflow_chevron_uia(automation: &IUIAutomation, tray_hwnd: HWND) -> bool {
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
                if !is_chevron_button(&auto_id, &name) {
                    continue;
                }
                if let Ok(unk) = el.GetCurrentPattern(UIA_InvokePatternId) {
                    if let Ok(inv) = unk.cast::<IUIAutomationInvokePattern>() {
                        if inv.Invoke().is_ok() {
                            return true;
                        }
                    }
                }
            }
            false
        }
    }

    /// Cleanly dismisses Win11 `TopLevelWindowForOverflowXamlIsland` / Win10 `NotifyIconOverflowWindow`
    /// without ever sending `VK_ESCAPE` to a newly activated user app window.
    fn dismiss_overflow_popup(automation: &IUIAutomation, tray_hwnd: Option<HWND>) {
        let Some(ov_hwnd) = find_window_by_class("TopLevelWindowForOverflowXamlIsland")
            .filter(|h| unsafe { IsWindowVisible(*h).as_bool() })
            .or_else(|| {
                find_window_by_class("NotifyIconOverflowWindow")
                    .filter(|h| unsafe { IsWindowVisible(*h).as_bool() })
            })
        else {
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
                if toggle_overflow_chevron_uia(automation, th) {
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

    pub fn activate_system_tray_icon(
        target_name: &str,
        target_exe: Option<&str>,
        right_click: bool,
        force_native_menu: bool,
        target_pid: Option<u32>,
    ) -> crate::win_windows::WindowActionResult {
        let make_res = |ok: bool, action: Option<&str>, message: Option<&str>| {
            crate::win_windows::WindowActionResult {
                ok,
                action: action.map(str::to_string),
                closed: None,
                total: None,
                message: message.map(str::to_string),
            }
        };
        let trimmed_name = target_name.trim();
        let clean_exe = target_exe
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        if trimmed_name.is_empty() && clean_exe.is_none() {
            return make_res(false, None, None);
        }

        if right_click {
            // Never jump the cursor to Windows' native taskbar on an ordinary right-click;
            // only open/click the native tray icon when the user explicitly chooses
            // "呼出原软件托盘菜单" (`force_native_menu == true`).
            if !force_native_menu {
                return make_res(false, None, None);
            }
            unsafe {
                let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
                let uia_ok = (|| -> bool {
                    let Ok(automation): windows::core::Result<IUIAutomation> =
                        CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                    else {
                        return false;
                    };
                    if let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") {
                        if is_taskbar_truly_visible(tray_hwnd)
                            && try_activate_uia_in_hwnd(
                                &automation,
                                tray_hwnd,
                                trimmed_name,
                                clean_exe.as_deref(),
                                true,
                            )
                        {
                            return true;
                        }
                    }
                    if let Some(ov_hwnd) =
                        find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                            .or_else(|| find_window_by_class("NotifyIconOverflowWindow"))
                    {
                        if try_activate_uia_in_hwnd(
                            &automation,
                            ov_hwnd,
                            trimmed_name,
                            clean_exe.as_deref(),
                            true,
                        ) {
                            return true;
                        }
                    }
                    let _full_hide_guard = crate::win_taskbar::suspend_full_hide_guard();
                    let tray_hwnd = find_window_by_class("Shell_TrayWnd");
                    let was_hidden = tray_hwnd
                        .map(|h| !IsWindowVisible(h).as_bool())
                        .unwrap_or(false);
                    if open_native_tray_overflow() {
                        std::thread::sleep(std::time::Duration::from_millis(160));
                        if let Some(ov_hwnd) =
                            find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                                .or_else(|| find_window_by_class("NotifyIconOverflowWindow"))
                        {
                            if try_activate_uia_in_hwnd(
                                &automation,
                                ov_hwnd,
                                trimmed_name,
                                clean_exe.as_deref(),
                                true,
                            ) {
                                return true;
                            }
                        }
                        if let Some(th) = tray_hwnd {
                            if is_taskbar_truly_visible(th)
                                && try_activate_uia_in_hwnd(
                                    &automation,
                                    th,
                                    trimmed_name,
                                    clean_exe.as_deref(),
                                    true,
                                )
                            {
                                return true;
                            }
                        }
                        dismiss_overflow_popup(&automation, tray_hwnd);
                        if was_hidden {
                            if let Some(th) = tray_hwnd {
                                let _ = ShowWindow(th, SW_HIDE);
                            }
                        }
                    }
                    false
                })();
                if com_ok {
                    CoUninitialize();
                }
                return make_res(uia_ok, uia_ok.then_some("native_menu"), None);
            }
        }

        let own_pid = std::process::id();
        let own_exe = std::env::current_exe()
            .ok()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        let mut resolved_target = clean_exe.clone();
        if resolved_target.is_none() && !trimmed_name.is_empty() {
            let mut candidates: Vec<(String, String)> = Vec::new();
            for r in crate::win_windows::list_hidden_tray_resident_apps(own_pid, &own_exe) {
                if !r.exe.is_empty() {
                    candidates.push((r.name, r.exe));
                }
            }
            for proc_path in crate::win_windows::list_running_process_paths() {
                if let Some(known) = crate::win_windows::known_tray_resident_app_name(&proc_path) {
                    candidates.push((known.to_string(), proc_path));
                }
            }
            let app_res = crate::win_apps::list_apps(&[], false);
            for a in app_res.items {
                if !a.target.is_empty() {
                    candidates.push((a.name, a.target));
                }
            }
            resolved_target = super::match_tray_name_to_target(trimmed_name, &candidates);
        }

        if let Some(ref target) = resolved_target {
            let hint = if trimmed_name.is_empty() {
                None
            } else {
                Some(trimmed_name)
            };
            let res = crate::win_windows::reveal_hidden_app_window_with_hint_and_pid(
                own_pid,
                &own_exe,
                target,
                hint,
                target_pid,
            );
            return res;
        }

        // Pure UIA-only tray entry (no mapped executable): ONLY attempt silent zero-cursor-jump
        // UIA `InvokePattern` without ever moving the cursor or opening Windows' native overflow.
        if !trimmed_name.is_empty() {
            unsafe {
                let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
                let uia_ok = (|| -> bool {
                    let Ok(automation): windows::core::Result<IUIAutomation> =
                        CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                    else {
                        return false;
                    };
                    for hwnd_opt in [
                        find_window_by_class("Shell_TrayWnd"),
                        find_window_by_class("TopLevelWindowForOverflowXamlIsland"),
                        find_window_by_class("NotifyIconOverflowWindow"),
                    ] {
                        if let Some(h) = hwnd_opt {
                            if try_invoke_hidden_uia_in_hwnd(
                                &automation,
                                h,
                                trimmed_name,
                                resolved_target.as_deref(),
                            ) {
                                return true;
                            }
                        }
                    }
                    false
                })();
                if com_ok {
                    CoUninitialize();
                }
                if uia_ok {
                    return make_res(true, Some("revealed"), None);
                }
            }
        }
        make_res(
            false,
            Some("tray_hint"),
            Some("该软件未开放直接唤起接口，可右键点击图标选「呼出原软件托盘菜单」"),
        )
    }

    pub fn open_native_tray_overflow() -> bool {
        // If Shell_TrayWnd was hidden by full-hide mode, momentarily show it without activating
        // so clicking the overflow chevron or sending Win+B can actually open the native flyout.
        if let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") {
            unsafe {
                if !IsWindowVisible(tray_hwnd).as_bool() {
                    let _ = ShowWindow(tray_hwnd, SW_SHOWNA);
                    std::thread::sleep(std::time::Duration::from_millis(60));
                }
                let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
                let clicked = (|| -> bool {
                    let Ok(automation): windows::core::Result<IUIAutomation> =
                        CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                    else {
                        return false;
                    };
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
                        if !is_chevron_button(&auto_id, &name) {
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
                                click_point(rect.left + w / 2, rect.top + h / 2, false, false);
                                return true;
                            }
                        }
                    }
                    false
                })();
                if com_ok {
                    CoUninitialize();
                }
                if clicked {
                    return true;
                }
            }
        }
        // Fallback: send standard Win+B to reveal/focus Windows notification area.
        let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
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
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }
}

#[cfg(windows)]
pub use platform::{activate_system_tray_icon, list_system_tray_icons, open_native_tray_overflow};

#[cfg(not(windows))]
pub fn list_system_tray_icons() -> TrayProxyListResult {
    TrayProxyListResult {
        supported: false,
        items: Vec::new(),
        has_overflow: false,
    }
}

#[cfg(not(windows))]
pub fn activate_system_tray_icon(
    _target_name: &str,
    _target_exe: Option<&str>,
    _right_click: bool,
    _force_native_menu: bool,
    _target_pid: Option<u32>,
) -> crate::win_windows::WindowActionResult {
    crate::win_windows::WindowActionResult {
        ok: false,
        action: None,
        closed: None,
        total: None,
        message: Some("托盘控制仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn open_native_tray_overflow() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tray_proxy_filter_excludes_shell_chrome_and_keeps_third_party_apps() {
        assert!(!is_third_party_tray_button("StartButton", "开始"));
        assert!(!is_third_party_tray_button("SystemTrayIcon", "显示隐藏的图标"));
        assert!(!is_third_party_tray_button("NotifyItemIcon", "Lume Dock"));
        assert!(!is_third_party_tray_button("ClockButton", "系统时钟"));
        assert!(!is_third_party_tray_button("Appid:Chrome", "Google Chrome"));
        assert!(is_third_party_tray_button("NotifyItemIcon", "微信"));
        assert!(is_third_party_tray_button("NotifyItemIcon", "Clash Verge"));
        assert!(is_third_party_tray_button("", "v2rayN"));
    }

    #[test]
    fn tray_icon_matcher_resolves_chinese_english_and_suffixed_tray_labels() {
        let cands = vec![
            ("微信".into(), "C:\\Program Files\\Tencent\\Weixin\\Weixin.exe".into()),
            ("Clash Verge".into(), "C:\\Tools\\Clash Verge\\clash-verge.exe".into()),
            ("Steam".into(), "C:\\Program Files (x86)\\Steam\\steam.exe".into()),
            ("网易云音乐".into(), "C:\\Program Files\\Netease\\CloudMusic\\cloudmusic.exe".into()),
        ];
        assert_eq!(
            match_tray_name_to_target("微信 - 3条未读消息", &cands).as_deref(),
            Some("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe")
        );
        assert_eq!(
            match_tray_name_to_target("Clash Verge v2.0.3", &cands).as_deref(),
            Some("C:\\Tools\\Clash Verge\\clash-verge.exe")
        );
        assert_eq!(
            match_tray_name_to_target("Steam (已登录)", &cands).as_deref(),
            Some("C:\\Program Files (x86)\\Steam\\steam.exe")
        );
        assert_eq!(
            match_tray_name_to_target("网易云音乐 - 正在播放", &cands).as_deref(),
            Some("C:\\Program Files\\Netease\\CloudMusic\\cloudmusic.exe")
        );
        // Short 1–2 char app names must NEVER hijack unrelated tray labels like Filee or Lossless Scaling
        let short_cands = vec![
            ("A".to_string(), "C:\\Apps\\A\\a.exe".to_string()),
            ("Fi".to_string(), "C:\\Apps\\Fi\\fi.exe".to_string()),
            ("ee".to_string(), "C:\\Apps\\EE\\ee.exe".to_string()),
        ];
        assert_eq!(match_tray_name_to_target("Filee", &short_cands), None);
        assert_eq!(match_tray_name_to_target("Lossless Scaling", &short_cands), None);
        // Input method labels containing "微信" must NOT hijack WeChat desktop executable or vice versa.
        assert_eq!(match_tray_name_to_target("微信输入法", &cands), None);
        let ime_only = vec![("微信输入法".to_string(), "C:\\Program Files\\WeType\\WeType.exe".to_string())];
        assert_eq!(match_tray_name_to_target("微信", &ime_only), None);
        // Leigod Accelerator ("雷神网游加速器" / "雷神" / "Leigod") must resolve and deduplicate cleanly.
        let leigod_cands = vec![
            ("雷神加速器".to_string(), "C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe".to_string()),
            ("火绒安全软件弹窗拦截程序".to_string(), "C:\\Program Files\\Huorong\\Sysdiag\\bin\\HipsTray.exe".to_string()),
        ];
        assert_eq!(
            match_tray_name_to_target("雷神网游加速器", &leigod_cands).as_deref(),
            Some("C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe")
        );
        assert_eq!(
            match_tray_name_to_target("雷神加速器(未加速)", &leigod_cands).as_deref(),
            Some("C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe")
        );
        assert_eq!(
            match_tray_name_to_target("Leigod", &leigod_cands).as_deref(),
            Some("C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe")
        );
        assert_eq!(
            match_tray_name_to_target("火绒安全", &leigod_cands).as_deref(),
            Some("C:\\Program Files\\Huorong\\Sysdiag\\bin\\HipsTray.exe")
        );
    }

    #[test]
    fn tray_proxy_merges_leigod_uia_and_resident_without_duplicate_text_badge() {
        let uia = vec![TrayProxyItem {
            id: "tray-leigod".into(),
            name: "雷神网游加速器".into(),
            source: "taskbar".into(),
            x: 1750,
            y: 1060,
            icon: None,
            target: None,
            hwnd: None,
            pid: None,
            running_hidden: false,
        }];
        let residents = vec![crate::win_windows::HiddenTrayApp {
            name: "雷神加速器".into(),
            exe: "C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe".into(),
            exe_key: "c:\\program files (x86)\\leigod_acc\\leigod.exe".into(),
            hwnd: Some("9001".into()),
            pid: Some(9010),
        }];
        let merged = merge_tray_proxy_items(uia, residents);
        assert_eq!(merged.len(), 1);
        assert_eq!(
            merged[0].target.as_deref(),
            Some("C:\\Program Files (x86)\\LeiGod_Acc\\leigod.exe")
        );
        assert!(merged[0].running_hidden);
        assert_eq!(merged[0].pid, Some(9010));
    }

    #[test]
    fn tray_proxy_merges_uia_and_hidden_resident_apps_without_duplicates() {
        let uia = vec![TrayProxyItem {
            id: "tray-0".into(),
            name: "微信 - 在线".into(),
            source: "taskbar".into(),
            x: 1800,
            y: 1060,
            icon: None,
            target: Some("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe".into()),
            hwnd: None,
            pid: None,
            running_hidden: false,
        }];
        let residents = vec![
            crate::win_windows::HiddenTrayApp {
                name: "微信".into(),
                exe: "C:\\Program Files\\Tencent\\Weixin\\Weixin.exe".into(),
                exe_key: "c:\\program files\\tencent\\weixin\\weixin.exe".into(),
                hwnd: Some("1001".into()),
                pid: Some(4001),
            },
            crate::win_windows::HiddenTrayApp {
                name: "小黑盒".into(),
                exe: "C:\\Program Files\\Heybox\\heybox.exe".into(),
                exe_key: "c:\\program files\\heybox\\heybox.exe".into(),
                hwnd: Some("2002".into()),
                pid: Some(4002),
            },
        ];
        let merged = merge_tray_proxy_items(uia, residents);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].source, "taskbar");
        assert!(merged[0].running_hidden);
        assert_eq!(merged[0].hwnd.as_deref(), Some("1001"));
        assert_eq!(merged[0].pid, Some(4001));
        assert_eq!(merged[1].name, "小黑盒");
        assert_eq!(merged[1].source, "resident");
        assert_eq!(
            merged[1].target.as_deref(),
            Some("C:\\Program Files\\Heybox\\heybox.exe")
        );
    }

    #[test]
    fn tray_proxy_preserves_multiple_logged_in_qq_accounts_and_scores_exact_button() {
        let residents = vec![
            crate::win_windows::HiddenTrayApp {
                name: "QQ".into(),
                exe: "C:\\Program Files\\Tencent\\QQNT\\QQ.exe".into(),
                exe_key: "c:\\program files\\tencent\\qqnt\\qq.exe".into(),
                hwnd: Some("3001".into()),
                pid: Some(8001),
            },
            crate::win_windows::HiddenTrayApp {
                name: "QQ".into(),
                exe: "C:\\Program Files\\Tencent\\QQNT\\QQ.exe".into(),
                exe_key: "c:\\program files\\tencent\\qqnt\\qq.exe".into(),
                hwnd: Some("3002".into()),
                pid: Some(8002),
            },
            crate::win_windows::HiddenTrayApp {
                name: "QQ".into(),
                exe: "C:\\Program Files\\Tencent\\QQNT\\QQ.exe".into(),
                exe_key: "c:\\program files\\tencent\\qqnt\\qq.exe".into(),
                hwnd: Some("3003".into()),
                pid: Some(8003),
            },
        ];
        let merged = merge_tray_proxy_items(Vec::new(), residents);
        assert_eq!(merged.len(), 3);
        assert_eq!(merged[0].name, "QQ #1");
        assert_eq!(merged[1].name, "QQ #2");
        assert_eq!(merged[2].name, "QQ #3");
        assert_eq!(merged[1].pid, Some(8002));

        // Account-specific query must match Account B with a higher score and reject Account A.
        let qq_exe = Some("C:\\Program Files\\Tencent\\QQNT\\QQ.exe");
        let s_a = tray_button_match_score("QQ: 账号A(111111)\r\n状态: 在线", "QQ: 账号B(222222)", qq_exe);
        let s_b = tray_button_match_score("QQ: 账号B(222222)\r\n状态: 忙碌", "QQ: 账号B(222222)", qq_exe);
        assert_eq!(s_a, 0);
        assert!(s_b >= 85, "expected high exact-account score, got {s_b}");
    }

    #[test]
    fn tray_button_query_matcher_handles_multiline_qq_and_status_tooltips() {
        assert!(tray_button_matches_query(
            "QQ: 小明(123456)\r\n状态: 在线",
            "QQ",
            Some("C:\\Program Files\\Tencent\\QQNT\\QQ.exe")
        ));
        assert!(tray_button_matches_query(
            "微信 - 2条未读",
            "微信",
            Some("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe")
        ));
        assert!(!tray_button_matches_query(
            "Steam (在线)",
            "QQ",
            Some("C:\\Program Files\\Tencent\\QQNT\\QQ.exe")
        ));
    }

    #[test]
    fn cold_boot_tray_and_app_cache_ttls_stay_short_until_populated() {
        assert_eq!(app_candidates_cache_ttl_secs(0), 5);
        assert_eq!(app_candidates_cache_ttl_secs(7), 5);
        assert_eq!(app_candidates_cache_ttl_secs(8), 45);

        assert_eq!(tray_list_cache_ttl_ms(&[]), 700);
        let unresolved = vec![TrayProxyItem {
            id: "uia:1".into(),
            name: "雷神网游加速器".into(),
            source: "overflow".into(),
            x: 0,
            y: 0,
            icon: None,
            target: None,
            hwnd: None,
            pid: None,
            running_hidden: false,
        }];
        assert_eq!(tray_list_cache_ttl_ms(&unresolved), 700);

        let resolved = vec![TrayProxyItem {
            id: "uia:2".into(),
            name: "Steam".into(),
            source: "overflow".into(),
            x: 0,
            y: 0,
            icon: Some("data:image/png;base64,AA==".into()),
            target: Some("C:\\Program Files (x86)\\Steam\\steam.exe".into()),
            hwnd: None,
            pid: Some(4242),
            running_hidden: false,
        }];
        assert_eq!(tray_list_cache_ttl_ms(&resolved), 2200);
    }
}
