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
    #[serde(default)]
    pub running_hidden: bool,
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
    for sep in [" - ", " — ", " · ", " | ", "\n", " (", "（", ": ", "："] {
        if let Some((head, _)) = trimmed.split_once(sep) {
            if head.trim().chars().count() >= 2 {
                return head.trim();
            }
        }
    }
    trimmed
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

    // Well-known Chinese/English tray label aliases -> exe/app keywords.
    let aliases: &[&str] = if full_norm.contains("微信") || full_norm.contains("wechat") {
        &["wechat", "weixin", "微信"]
    } else if full_norm.contains("网易云") || full_norm.contains("cloudmusic") {
        &["cloudmusic", "网易云音乐", "网易云"]
    } else if full_norm.contains("qq音乐") || full_norm.contains("qqmusic") {
        &["qqmusic", "qq音乐"]
    } else if full_norm == "qq" || base_norm == "qq" || full_norm.contains("腾讯qq") {
        &["qq", "腾讯qq"]
    } else if full_norm.contains("钉钉") || full_norm.contains("dingtalk") {
        &["dingtalk", "钉钉"]
    } else if full_norm.contains("飞书") || full_norm.contains("feishu") || full_norm.contains("lark") {
        &["feishu", "lark", "飞书"]
    } else if full_norm.contains("clash") {
        &["clashverge", "clashnyanpasu", "clashforwindows", "clash"]
    } else if full_norm.contains("steam") {
        &["steam"]
    } else if full_norm.contains("discord") {
        &["discord"]
    } else if full_norm.contains("v2ray") {
        &["v2rayn", "v2ray"]
    } else if full_norm.contains("小黑盒") || full_norm.contains("heybox") {
        &["heybox", "小黑盒"]
    } else if full_norm.contains("snipaste") {
        &["snipaste"]
    } else if full_norm.contains("pixpin") {
        &["pixpin"]
    } else if full_norm.contains("potplayer") {
        &["potplayer"]
    } else if full_norm.contains("obs") {
        &["obs64", "obsstudio", "obs"]
    } else if full_norm.contains("nvidia") {
        &["nvidia", "nvcontainer"]
    } else if full_norm.contains("powertoys") {
        &["powertoys"]
    } else if full_norm.contains("oneDrive") || full_norm.contains("onedrive") {
        &["onedrive"]
    } else {
        &[]
    };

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

        let mut score = 0i32;
        if !cn.is_empty() && (cn == base_norm || cn == full_norm) {
            score = 100;
        } else if !stem.is_empty() && (stem == base_norm || stem == full_norm) {
            score = 95;
        } else if !aliases.is_empty()
            && aliases.iter().any(|a| cn == *a || stem == *a)
        {
            score = 92;
        } else if !aliases.is_empty()
            && aliases
                .iter()
                .any(|a| a.len() >= 3 && (cn.contains(a) || stem.contains(a)))
        {
            score = 80;
        } else if base_norm.chars().count() >= 3
            && !cn.is_empty()
            && (cn.starts_with(&base_norm) || base_norm.starts_with(&cn))
        {
            score = 72;
        } else if base_norm.chars().count() >= 3
            && !stem.is_empty()
            && (stem.starts_with(&base_norm) || base_norm.starts_with(&stem))
        {
            score = 68;
        } else if base_norm.chars().count() >= 4
            && !cn.is_empty()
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

/// Merges visible/overflow UIA tray items with zero-injection hidden tray-resident desktop apps
/// (e.g. Heybox / WeChat / QQ minimized to tray via X), deduplicating by normalized executable path
/// or display token while preserving native UIA coordinates whenever available.
pub fn merge_tray_proxy_items(
    mut uia_items: Vec<TrayProxyItem>,
    resident_apps: Vec<crate::win_windows::HiddenTrayApp>,
) -> Vec<TrayProxyItem> {
    let mut existing_targets: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut existing_names: std::collections::HashSet<String> = std::collections::HashSet::new();

    for item in &uia_items {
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
        let norm_name = normalize_match_token(&res.name);
        // If already captured via UIA, enrich that entry with target/hwnd/running_hidden.
        let mut merged_into_existing = false;
        for item in &mut uia_items {
            let same_target = item
                .target
                .as_deref()
                .map(|t| !ek.is_empty() && crate::win_windows::exe_matches_target(t, &ek))
                .unwrap_or(false);
            let item_norm = normalize_match_token(strip_tray_status_suffix(&item.name));
            let same_name = !norm_name.is_empty()
                && !item_norm.is_empty()
                && (item_norm == norm_name
                    || (norm_name.chars().count() >= 2 && item_norm.contains(&norm_name))
                    || (item_norm.chars().count() >= 2 && norm_name.contains(&item_norm)));
            if same_target || same_name {
                if item.target.is_none() && !res.exe.is_empty() {
                    item.target = Some(res.exe.clone());
                }
                if item.hwnd.is_none() {
                    item.hwnd = res.hwnd.clone();
                }
                item.running_hidden = true;
                merged_into_existing = true;
                break;
            }
        }
        if merged_into_existing {
            continue;
        }
        if (!ek.is_empty() && existing_targets.contains(&ek))
            || (!norm_name.is_empty() && existing_names.contains(&norm_name))
        {
            continue;
        }
        if !ek.is_empty() {
            existing_targets.insert(ek);
        }
        if !norm_name.is_empty() {
            existing_names.insert(norm_name);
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
            running_hidden: true,
        });
        if uia_items.len() >= 24 {
            break;
        }
    }

    uia_items
}

#[cfg(windows)]
mod platform {
    use super::{is_third_party_tray_button, TrayProxyItem, TrayProxyListResult};
    use std::collections::HashSet;
    use windows::core::{Interface, PCWSTR};
    use windows::Win32::Foundation::{HWND, POINT, RECT};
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
        MOUSEEVENTF_RIGHTUP, MOUSEINPUT, VIRTUAL_KEY, VK_B, VK_LWIN,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetCursorPos, GetWindowRect, IsWindowVisible, SetCursorPos, ShowWindow,
        SW_SHOWNA,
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
                    running_hidden: false,
                });
                if items.len() >= 24 {
                    break;
                }
            }
        }
    }

    pub fn list_system_tray_icons() -> TrayProxyListResult {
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

        // Discover hidden tray-resident desktop apps directly (works even when Shell_TrayWnd is
        // completely hidden or Windows 11 folded the icon into the "^" overflow flyout).
        let resident_apps = crate::win_windows::list_hidden_tray_resident_apps(own_pid, &own_exe);

        if !uia_items.is_empty() {
            let mut candidates: Vec<(String, String)> = Vec::new();
            for r in &resident_apps {
                if !r.exe.is_empty() {
                    candidates.push((r.name.clone(), r.exe.clone()));
                }
            }
            let win_res = crate::win_windows::list_windows(own_pid, &own_exe);
            for w in win_res.windows {
                if !w.exe.is_empty() {
                    candidates.push((w.app_name, w.exe));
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
        }

        TrayProxyListResult {
            supported: true,
            items,
            has_overflow,
        }
    }

    fn try_activate_uia_in_hwnd(
        automation: &IUIAutomation,
        hwnd: HWND,
        needle: &str,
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
            for i in 0..len {
                let Ok(el) = arr.GetElement(i) else { continue };
                if el.CurrentControlType().ok() != Some(UIA_ButtonControlTypeId) {
                    continue;
                }
                let name = el
                    .CurrentName()
                    .map(|b| b.to_string())
                    .unwrap_or_default();
                if name.trim().to_ascii_lowercase() != needle {
                    continue;
                }
                let Ok(rect) = el.CurrentBoundingRectangle() else { continue };
                let w = rect.right - rect.left;
                let h = rect.bottom - rect.top;
                if w < 8 || h < 8 {
                    continue;
                }
                let cx = rect.left + w / 2;
                let cy = rect.top + h / 2;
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
                click_point(cx, cy, true, false);
                return true;
            }
            false
        }
    }

    pub fn activate_system_tray_icon(
        target_name: &str,
        target_exe: Option<&str>,
        right_click: bool,
    ) -> bool {
        let needle = target_name.trim().to_ascii_lowercase();
        if needle.is_empty() && target_exe.map(|s| s.trim().is_empty()).unwrap_or(true) {
            return false;
        }

        // 1) Try native UIA activation on visible taskbar or open overflow flyout first.
        if !needle.is_empty() {
            unsafe {
                let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
                let uia_ok = (|| -> bool {
                    let Ok(automation): windows::core::Result<IUIAutomation> =
                        CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                    else {
                        return false;
                    };
                    if let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") {
                        if try_activate_uia_in_hwnd(&automation, tray_hwnd, &needle, right_click) {
                            return true;
                        }
                    }
                    if let Some(ov_hwnd) = find_window_by_class("TopLevelWindowForOverflowXamlIsland")
                        .or_else(|| find_window_by_class("NotifyIconOverflowWindow"))
                    {
                        if try_activate_uia_in_hwnd(&automation, ov_hwnd, &needle, right_click) {
                            return true;
                        }
                    }
                    false
                })();
                if com_ok {
                    CoUninitialize();
                }
                if uia_ok {
                    return true;
                }
            }
        }

        // 2) For right-click on hidden-taskbar/resident entries without a visible tray button,
        // return false so the renderer cleanly shows Lume's action menu (Reveal / Pin / Close).
        if right_click {
            return false;
        }

        // 3) Left-click multi-path zero-injection wake: resolves target executable and invokes
        // Lume's 5-stage hidden-window / single-instance restore pipeline (works even when
        // Shell_TrayWnd is completely hidden or the icon lives inside "^" overflow).
        let own_pid = std::process::id();
        let own_exe = std::env::current_exe()
            .ok()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        let mut resolved_target = target_exe
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        if resolved_target.is_none() && !needle.is_empty() {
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
            resolved_target = super::match_tray_name_to_target(target_name, &candidates);
        }

        if let Some(target) = resolved_target {
            let res = crate::win_windows::reveal_hidden_app_window(own_pid, &own_exe, &target);
            if res.ok {
                return true;
            }
        }
        false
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
) -> bool {
    false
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
            running_hidden: false,
        }];
        let residents = vec![
            crate::win_windows::HiddenTrayApp {
                name: "微信".into(),
                exe: "C:\\Program Files\\Tencent\\Weixin\\Weixin.exe".into(),
                exe_key: "c:\\program files\\tencent\\weixin\\weixin.exe".into(),
                hwnd: Some("1001".into()),
            },
            crate::win_windows::HiddenTrayApp {
                name: "小黑盒".into(),
                exe: "C:\\Program Files\\Heybox\\heybox.exe".into(),
                exe_key: "c:\\program files\\heybox\\heybox.exe".into(),
                hwnd: Some("2002".into()),
            },
        ];
        let merged = merge_tray_proxy_items(uia, residents);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].source, "taskbar");
        assert!(merged[0].running_hidden);
        assert_eq!(merged[0].hwnd.as_deref(), Some("1001"));
        assert_eq!(merged[1].name, "小黑盒");
        assert_eq!(merged[1].source, "resident");
        assert_eq!(
            merged[1].target.as_deref(),
            Some("C:\\Program Files\\Heybox\\heybox.exe")
        );
    }
}
