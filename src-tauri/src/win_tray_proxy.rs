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
        FindWindowW, GetCursorPos, GetWindowRect, SetCursorPos,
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

    pub fn list_system_tray_icons() -> TrayProxyListResult {
        let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") else {
            return TrayProxyListResult {
                supported: true,
                items: Vec::new(),
                has_overflow: false,
            };
        };
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let result = (|| -> TrayProxyListResult {
                let Ok(automation): windows::core::Result<IUIAutomation> =
                    CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
                else {
                    return TrayProxyListResult {
                        supported: true,
                        items: Vec::new(),
                        has_overflow: false,
                    };
                };
                let mut tray_rect = RECT::default();
                let has_tray_rect = GetWindowRect(tray_hwnd, &mut tray_rect).is_ok();
                let tray_w = tray_rect.right - tray_rect.left;
                let tray_h = tray_rect.bottom - tray_rect.top;
                let Ok(root) = automation.ElementFromHandle(tray_hwnd) else {
                    return TrayProxyListResult {
                        supported: true,
                        items: Vec::new(),
                        has_overflow: false,
                    };
                };
                let Ok(cond) = automation.CreateTrueCondition() else {
                    return TrayProxyListResult {
                        supported: true,
                        items: Vec::new(),
                        has_overflow: false,
                    };
                };
                let Ok(arr) = root.FindAll(TreeScope_Descendants, &cond) else {
                    return TrayProxyListResult {
                        supported: true,
                        items: Vec::new(),
                        has_overflow: false,
                    };
                };
                let len = arr.Length().unwrap_or(0).min(400);
                let mut items = Vec::new();
                let mut seen = HashSet::new();
                let mut has_overflow = false;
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
                        has_overflow = true;
                        continue;
                    }
                    if !is_third_party_tray_button(&auto_id, &name) {
                        continue;
                    }
                    let aid_low = auto_id.trim().to_ascii_lowercase();
                    let explicit_tray = aid_low == "notifyitemicon"
                        || aid_low.contains("notify")
                        || aid_low.contains("tray");
                    if !explicit_tray && has_tray_rect {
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
                        source: "taskbar".into(),
                        x: cx,
                        y: cy,
                    });
                    if items.len() >= 24 {
                        break;
                    }
                }
                TrayProxyListResult {
                    supported: true,
                    items,
                    has_overflow,
                }
            })();
            if com_ok {
                CoUninitialize();
            }
            result
        }
    }

    pub fn activate_system_tray_icon(target_name: &str, right_click: bool) -> bool {
        let needle = target_name.trim().to_ascii_lowercase();
        if needle.is_empty() {
            return false;
        }
        let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") else {
            return false;
        };
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let ok = (|| -> bool {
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
                    let name = el
                        .CurrentName()
                        .map(|b| b.to_string())
                        .unwrap_or_default();
                    if name.trim().to_ascii_lowercase() != needle {
                        continue;
                    }
                    let Ok(rect) = el.CurrentBoundingRectangle() else { continue };
                    let cx = rect.left + (rect.right - rect.left) / 2;
                    let cy = rect.top + (rect.bottom - rect.top) / 2;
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
                    // For right-click, keep cursor near the spawned context menu so user can pick an item.
                    click_point(cx, cy, true, false);
                    return true;
                }
                false
            })();
            if com_ok {
                CoUninitialize();
            }
            ok
        }
    }

    pub fn open_native_tray_overflow() -> bool {
        // First try clicking the visible overflow chevron button cleanly via UIA.
        if let Some(tray_hwnd) = find_window_by_class("Shell_TrayWnd") {
            unsafe {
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
pub fn activate_system_tray_icon(_target_name: &str, _right_click: bool) -> bool {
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
}
