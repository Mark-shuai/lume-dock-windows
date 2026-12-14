use serde::{Deserialize, Serialize};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, WebviewWindow};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextWindowEntry {
    pub hwnd: String,
    pub title: Option<String>,
    pub active: Option<bool>,
    pub minimized: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextProfileEntry {
    pub id: String,
    pub name: String,
    pub active: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextGroupEntry {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuDescriptor {
    pub kind: String,
    pub target: Option<String>,
    pub windows: Option<Vec<ContextWindowEntry>>,
    pub profiles: Option<Vec<ContextProfileEntry>>,
    pub groups: Option<Vec<ContextGroupEntry>>,
    pub x: Option<f64>,
    pub y: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuResult {
    pub action: Option<String>,
}

fn can_reveal(target: &str) -> bool {
    let t = target.trim();
    if t.is_empty()
        || t.starts_with("apps-folder:")
        || t.starts_with("http://")
        || t.starts_with("https://")
        || t.starts_with("ms-")
        || t.starts_with("mailto:")
    {
        return false;
    }
    let bytes = t.as_bytes();
    (bytes.len() >= 3 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' && (bytes[2] == b'\\' || bytes[2] == b'/'))
        || t.starts_with("\\\\")
        || t.starts_with('/')
}

fn clip_title(raw: &str) -> String {
    let clean = crate::win_windows::clean_title(raw, 42);
    if clean.is_empty() {
        "未命名窗口".into()
    } else if clean.chars().count() >= 42 {
        format!("{}…", clean.chars().take(41).collect::<String>())
    } else {
        clean
    }
}

pub fn build_context_menu(
    app: &AppHandle,
    descriptor: &ContextMenuDescriptor,
) -> tauri::Result<Option<Menu<tauri::Wry>>> {
    let menu = Menu::new(app)?;
    let add = |id: &str, label: &str| -> tauri::Result<()> {
        let item = MenuItem::with_id(app, id, label, true, None::<&str>)?;
        menu.append(&item)
    };
    let sep = || -> tauri::Result<()> {
        let s = PredefinedMenuItem::separator(app)?;
        menu.append(&s)
    };

    let target = descriptor.target.as_deref().unwrap_or("").trim();
    let windows: Vec<&ContextWindowEntry> = descriptor
        .windows
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .filter(|w| crate::win_windows::is_valid_hwnd(&w.hwnd))
        .take(6)
        .collect();

    match descriptor.kind.as_str() {
        "separator" => {
            add("ctx:remove-separator", "移除分隔线")?;
        }
        "group" => {
            add("ctx:open-group", "打开分组")?;
            add("ctx:rename-group", "重命名分组…")?;
            add("ctx:ungroup", "解散分组（移回程序坞）")?;
            sep()?;
            add("ctx:edit-icon", "更换图标…")?;
            add("ctx:unpin", "移除分组")?;
        }
        "recycle-bin" => {
            add("ctx:open-recycle-bin", "打开回收站")?;
            add("ctx:empty-recycle-bin", "清空回收站…")?;
            sep()?;
            add("ctx:edit-icon", "更换图标…")?;
        }
        "apps" => {
            add("ctx:open-apps", "打开全部应用")?;
            sep()?;
            add("ctx:edit-icon", "更换图标…")?;
        }
        "settings" => {
            add("ctx:open-settings", "打开程序坞设置")?;
            let profiles = descriptor.profiles.as_deref().unwrap_or(&[]);
            if profiles.len() > 1 {
                sep()?;
                for p in profiles.iter().take(6) {
                    let prefix = if p.active == Some(true) { "● " } else { "  " };
                    let label = format!("{prefix}场景：{}", clip_title(&p.name));
                    add(&format!("ctx:switch-profile:{}", p.id), &label)?;
                }
            }
            sep()?;
            add("ctx:edit-icon", "更换图标…")?;
        }
        "running-app" => {
            if !windows.is_empty() {
                for w in &windows {
                    let prefix = if w.active == Some(true) {
                        "● "
                    } else if w.minimized == Some(true) {
                        "○ "
                    } else {
                        "  "
                    };
                    let suffix = if w.minimized == Some(true) {
                        "（已最小化）"
                    } else {
                        ""
                    };
                    let title = clip_title(w.title.as_deref().unwrap_or(""));
                    add(
                        &format!("ctx:focus-window:{}", w.hwnd),
                        &format!("{prefix}{title}{suffix}"),
                    )?;
                }
                sep()?;
            }
            add("ctx:pin-running", "固定到程序坞")?;
            if !target.is_empty() {
                add("ctx:open-running", "新建窗口")?;
            }
            if can_reveal(target) {
                add("ctx:reveal-running", "在资源管理器中显示")?;
            }
            if !windows.is_empty() {
                sep()?;
                let label = if windows.len() > 1 {
                    format!("关闭全部窗口 ({})", windows.len())
                } else {
                    "关闭窗口".to_string()
                };
                add("ctx:close-all-windows", &label)?;
            }
        }
        "item" => {
            if !windows.is_empty() {
                for w in &windows {
                    let prefix = if w.active == Some(true) {
                        "● "
                    } else if w.minimized == Some(true) {
                        "○ "
                    } else {
                        "  "
                    };
                    let suffix = if w.minimized == Some(true) {
                        "（已最小化）"
                    } else {
                        ""
                    };
                    let title = clip_title(w.title.as_deref().unwrap_or(""));
                    add(
                        &format!("ctx:focus-window:{}", w.hwnd),
                        &format!("{prefix}{title}{suffix}"),
                    )?;
                }
                sep()?;
                add("ctx:open", "新建窗口")?;
            } else {
                add("ctx:open", "打开")?;
            }
            if can_reveal(target) {
                add("ctx:reveal", "在资源管理器中显示")?;
            }
            sep()?;
            if let Some(groups) = descriptor.groups.as_deref() {
                let group_submenu = Submenu::new(app, "移入分组", true)?;
                for g in groups.iter().take(12) {
                    let g_item = MenuItem::with_id(
                        app,
                        &format!("ctx:move-to-group:{}", g.id),
                        clip_title(&g.name),
                        true,
                        None::<&str>,
                    )?;
                    group_submenu.append(&g_item)?;
                }
                if !groups.is_empty() {
                    let g_sep = PredefinedMenuItem::separator(app)?;
                    group_submenu.append(&g_sep)?;
                }
                let new_group_item = MenuItem::with_id(
                    app,
                    "ctx:move-to-new-group",
                    "新建分组并移入…",
                    true,
                    None::<&str>,
                )?;
                group_submenu.append(&new_group_item)?;
                menu.append(&group_submenu)?;
            }
            add("ctx:edit-icon", "更换图标…")?;
            add("ctx:unpin", "取消固定")?;
            if !windows.is_empty() {
                sep()?;
                let label = if windows.len() > 1 {
                    format!("关闭全部窗口 ({})", windows.len())
                } else {
                    "关闭窗口".to_string()
                };
                add("ctx:close-all-windows", &label)?;
            }
        }
        _ => return Ok(None),
    }

    Ok(Some(menu))
}

pub fn popup_menu(
    win: &WebviewWindow,
    menu: &Menu<tauri::Wry>,
    x: Option<f64>,
    y: Option<f64>,
) -> tauri::Result<()> {
    if let (Some(px), Some(py)) = (x, y) {
        if px.is_finite() && py.is_finite() {
            return win.popup_menu_at(menu, tauri::LogicalPosition::new(px, py));
        }
    }
    win.popup_menu(menu)
}
