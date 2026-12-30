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
    pub taskbar_hidden: Option<bool>,
    pub settings_in_dock: Option<bool>,
    pub tray_enabled: Option<bool>,
    pub tray_hidden_count: Option<u32>,
    pub tray_layout: Option<String>,
    pub tray_shown_on_dock: Option<bool>,
    pub clock_style: Option<String>,
    pub clock_position: Option<String>,
    pub clock_font: Option<String>,
    pub group_expand_mode: Option<String>,
    pub widget_kind: Option<String>,
    pub lang: Option<String>,
    pub x: Option<f64>,
    pub y: Option<f64>,
    pub is_physical: Option<bool>,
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

fn clip_title(raw: &str, is_en: bool) -> String {
    let clean = crate::win_windows::clean_title(raw, 42);
    if clean.is_empty() {
        if is_en { "Untitled Window" } else { "未命名窗口" }.into()
    } else if clean.chars().count() >= 42 {
        format!("{}…", clean.chars().take(41).collect::<String>())
    } else {
        clean
    }
}

pub fn build_context_menu(
    app: &AppHandle,
    descriptor: &ContextMenuDescriptor,
    recent_docs: &[crate::win_recent::RecentDocEntry],
) -> tauri::Result<Option<Menu<tauri::Wry>>> {
    let is_en = descriptor.lang.as_deref() == Some("en-US");
    let tr = |zh: &'static str, en: &'static str| -> &'static str {
        if is_en { en } else { zh }
    };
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
            add("ctx:remove-separator", tr("移除分隔线", "Remove Divider"))?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "group" => {
            add("ctx:open-group", tr("打开分组", "Open Group"))?;
            add("ctx:rename-group", tr("重命名分组…", "Rename Group…"))?;
            if let Some(mode) = descriptor.group_expand_mode.as_deref() {
                if mode == "subdock" {
                    add(
                        "ctx:toggle-group-expand-mode",
                        tr("切换为网格弹窗展开", "Switch to Grid Popover"),
                    )?;
                } else if mode == "grid" {
                    add(
                        "ctx:toggle-group-expand-mode",
                        tr("切换为子坞条展开 (Sub-Dock)", "Switch to Sub-Dock Strip"),
                    )?;
                }
            }
            add("ctx:ungroup", tr("解散分组（移回程序坞）", "Ungroup (Return to Dock)"))?;
            sep()?;
            add("ctx:edit-icon", tr("更换图标…", "Change Icon…"))?;
            add("ctx:unpin", tr("移除分组", "Remove Group"))?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "dock-widget" => {
            let wk = descriptor.widget_kind.as_deref().unwrap_or("cpu");
            match wk {
                "weather" => {
                    add(
                        "ctx:open-widget-detail",
                        tr("查看实时天气详情", "Open Weather Details"),
                    )?;
                    add(
                        "ctx:refresh-weather",
                        tr("立即刷新天气", "Refresh Weather Now"),
                    )?;
                }
                "volume" => {
                    add(
                        "ctx:open-widget-detail",
                        tr("展开音量与混音器", "Open Volume & App Mixer"),
                    )?;
                    add("ctx:toggle-mute", tr("静音 / 取消静音", "Toggle Mute"))?;
                }
                "battery" => {
                    add(
                        "ctx:open-power-settings",
                        tr("电源与电池设置", "Power & Battery Settings"),
                    )?;
                }
                "disk" => {
                    add("ctx:open-this-pc", tr("打开系统盘", "Open System Drive"))?;
                    add(
                        "ctx:open-widget-detail",
                        tr("查看实时性能曲线", "Open Live Performance Card"),
                    )?;
                }
                "clock" => {
                    add(
                        "ctx:open-widget-detail",
                        tr("打开农历迷你月历", "Open Mini Lunar Calendar"),
                    )?;
                    add(
                        "ctx:open-date-settings",
                        tr("系统日期与时间设置", "Windows Date & Time Settings"),
                    )?;
                }
                _ => {
                    add(
                        "ctx:open-widget-detail",
                        tr("查看实时性能曲线", "Open Live Performance Card"),
                    )?;
                    add("ctx:open-taskmgr", tr("打开任务管理器", "Open Task Manager"))?;
                }
            }
            sep()?;
            add(
                "ctx:open-widget-settings",
                tr("仪表盘样式与模块设置…", "Widget Style & Settings…"),
            )?;
            add(
                "ctx:hide-widget",
                tr("隐藏此仪表盘图标", "Hide This Widget"),
            )?;
        }
        "recycle-bin" => {
            add("ctx:open-recycle-bin", tr("打开回收站", "Open Recycle Bin"))?;
            add("ctx:empty-recycle-bin", tr("清空回收站…", "Empty Recycle Bin…"))?;
            sep()?;
            add("ctx:edit-icon", tr("更换图标…", "Change Icon…"))?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "removable-drive" => {
            add("ctx:open-drive", tr("打开可移动磁盘", "Open Removable Drive"))?;
            sep()?;
            add("ctx:eject-drive", tr("⏏ 安全弹出磁盘", "Eject Drive Safely"))?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "tray-app" => {
            add("ctx:wake-tray-app", tr("打开 / 唤起窗口", "Show Window"))?;
            add(
                "ctx:native-tray-menu",
                tr("呼出原软件托盘菜单", "Open App Native Tray Menu"),
            )?;
            let shown_on_dock = descriptor.tray_shown_on_dock == Some(true);
            add(
                "ctx:toggle-tray-dock-pin",
                if shown_on_dock {
                    tr("从 Dock 栏收起（仅留托盘抽屉）", "Remove from Dock Bar (Keep in Tray)")
                } else {
                    tr("在 Dock 栏上显示", "Show on Dock Bar")
                },
            )?;
            if !target.is_empty() {
                add("ctx:pin-tray-app", tr("固定为常用应用图标", "Pin as Dock App"))?;
            }
            if can_reveal(target) {
                add("ctx:reveal-tray-app", tr("在资源管理器中显示", "Show in Explorer"))?;
            }
            sep()?;
            let cur_layout = descriptor.tray_layout.as_deref().unwrap_or("horizontal");
            let layout_sub = Submenu::new(app, tr("托盘按钮排列方式", "Tray Layout"), true)?;
            let lmark = |k: &str| if cur_layout == k { "● " } else { "  " };
            for (lk, lzh, len) in [
                ("horizontal", "横向排列（单行胶囊）", "Horizontal Strip"),
                ("vertical", "竖向排列（双行竖叠 / 列表）", "Vertical Stack / List"),
                ("grid", "紧凑宫格（4 列网格）", "Compact Grid"),
            ] {
                let item = MenuItem::with_id(
                    app,
                    &format!("ctx:tray-layout:{lk}"),
                    format!("{}{}", lmark(lk), tr(lzh, len)),
                    true,
                    None::<&str>,
                )?;
                layout_sub.append(&item)?;
            }
            menu.append(&layout_sub)?;
            add(
                "ctx:hide-tray-app",
                tr("从托盘区隐藏此应用", "Hide From Dock Tray"),
            )?;
            if !target.is_empty() && !crate::win_windows::is_protected_quit_target(target) {
                add("ctx:quit-tray-app", tr("退出此后台程序", "Quit Background App"))?;
            }
            sep()?;
            add(
                "ctx:open-tray-drawer",
                tr("管理全部后台托盘…", "Manage All Background Tray Apps…"),
            )?;
            add(
                "ctx:open-tray-overflow",
                tr("展开系统隐藏托盘 (Win+B)", "Open System Hidden Tray (Win+B)"),
            )?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "dock-clock" => {
            let cur = descriptor.clock_style.as_deref().unwrap_or("time-date");
            let cur_pos = descriptor.clock_position.as_deref().unwrap_or("right");
            let cur_font = descriptor.clock_font.as_deref().unwrap_or("system");
            add("ctx:open-calendar", tr("打开农历迷你月历", "Open Mini Lunar Calendar"))?;
            sep()?;
            let mark = |key: &str| if cur == key { "● " } else { "  " };
            add(
                "ctx:clock-style:time-date",
                &format!("{}{}", mark("time-date"), tr("时间 + 日期星期", "Time & Date")),
            )?;
            add(
                "ctx:clock-style:time-seconds",
                &format!("{}{}", mark("time-seconds"), tr("时间 + 实时秒数", "Time & Live Seconds")),
            )?;
            add(
                "ctx:clock-style:time-only",
                &format!("{}{}", mark("time-only"), tr("大字纯时间", "Large Time Only")),
            )?;
            let pos_sub = Submenu::new(app, tr("切换显示位置", "Clock Position"), true)?;
            let pmark = |key: &str| if cur_pos == key { "● " } else { "  " };
            for (key, zh, en) in [
                ("right", "程序坞最右侧", "Far Right of Dock"),
                ("before-tray", "应用与托盘之间（托盘前）", "Before Tray Area"),
                ("left", "程序坞最左侧", "Far Left of Dock"),
                ("float-right", "程序坞外右侧（独立悬浮方块）", "Floating Right Outside Dock"),
                ("float-left", "程序坞外左侧（独立悬浮方块）", "Floating Left Outside Dock"),
            ] {
                let p_item = MenuItem::with_id(
                    app,
                    &format!("ctx:clock-pos:{key}"),
                    format!("{}{}", pmark(key), tr(zh, en)),
                    true,
                    None::<&str>,
                )?;
                pos_sub.append(&p_item)?;
            }
            menu.append(&pos_sub)?;
            let font_sub = Submenu::new(app, tr("切换时钟字体", "Clock Font"), true)?;
            let fmark = |key: &str| if cur_font == key { "● " } else { "  " };
            for (key, zh, en) in [
                ("system", "系统默认（Segoe UI）", "System Default (Segoe UI)"),
                ("mono", "极客等宽数字（Mono）", "Monospace (Cascadia / Consolas)"),
                ("condensed", "修长紧凑表盘（Condensed）", "Condensed Display (Bahnschrift)"),
                ("rounded", "圆润现代无衬线（Rounded）", "Rounded Modern (Trebuchet)"),
                ("serif", "优雅报刊衬线（Serif）", "Editorial Serif (Georgia)"),
                ("neon-led", "赛博霓虹数码（Neon LED）", "Cyber Neon LED"),
                ("hand", "手写随笔体（Handwritten）", "Handwritten Script"),
            ] {
                let f_item = MenuItem::with_id(
                    app,
                    &format!("ctx:clock-font:{key}"),
                    format!("{}{}", fmark(key), tr(zh, en)),
                    true,
                    None::<&str>,
                )?;
                font_sub.append(&f_item)?;
            }
            menu.append(&font_sub)?;
            sep()?;
            add("ctx:open-clock-settings", tr("调节圆角、大小、字体与位置…", "Customize Size, Font & Position…"))?;
            add(
                "ctx:open-date-settings",
                tr("系统日期与时间设置", "Windows Date & Time Settings"),
            )?;
            add("ctx:hide-dock-clock", tr("隐藏时间方块", "Hide Dock Clock Tile"))?;
        }
        "tray-folder" => {
            add("ctx:open-tray-drawer", tr("打开后台托盘面板", "Open Background Tray Drawer"))?;
            let cur_layout = descriptor.tray_layout.as_deref().unwrap_or("horizontal");
            let layout_sub = Submenu::new(app, tr("托盘按钮排列方式", "Tray Layout"), true)?;
            let lmark = |k: &str| if cur_layout == k { "● " } else { "  " };
            for (lk, lzh, len) in [
                ("horizontal", "横向排列（单行胶囊）", "Horizontal Strip"),
                ("vertical", "竖向排列（双行竖叠 / 列表）", "Vertical Stack / List"),
                ("grid", "紧凑宫格（4 列网格）", "Compact Grid"),
            ] {
                let item = MenuItem::with_id(
                    app,
                    &format!("ctx:tray-layout:{lk}"),
                    format!("{}{}", lmark(lk), tr(lzh, len)),
                    true,
                    None::<&str>,
                )?;
                layout_sub.append(&item)?;
            }
            menu.append(&layout_sub)?;
            add(
                "ctx:toggle-tray-badge",
                tr("显示 / 隐藏数量角标", "Show / Hide Count Badge"),
            )?;
            add(
                "ctx:toggle-tray-mode",
                tr("切换平铺展开 / 折叠收纳", "Toggle Expanded / Collapsed Tray"),
            )?;
            sep()?;
            add(
                "ctx:open-tray-overflow",
                tr("展开系统隐藏托盘 (Win+B)", "Open System Hidden Tray (Win+B)"),
            )?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "apps" => {
            add("ctx:open-apps", tr("打开全部应用", "Open All Apps"))?;
            add("ctx:open-winx-menu", tr("Windows 系统快捷菜单 (Win+X)", "Windows Power Menu (Win+X)"))?;
            sep()?;
            add("ctx:edit-icon", tr("更换图标…", "Change Icon…"))?;
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
        }
        "settings" | "dock-bg" => {
            add("ctx:open-settings", tr("打开程序坞设置", "Open Dock Settings"))?;
            if descriptor.tray_enabled != Some(false) {
                let hidden_n = descriptor.tray_hidden_count.unwrap_or(0);
                let tray_label = if hidden_n > 0 {
                    if is_en {
                        format!("Manage Background Tray ({hidden_n} hidden)…")
                    } else {
                        format!("后台托盘管理（已收起 {hidden_n} 个）…")
                    }
                } else {
                    tr("后台托盘管理…", "Manage Background Tray…").to_string()
                };
                add("ctx:open-tray-drawer", &tray_label)?;
            }
            add("ctx:open-winx-menu", tr("Windows 系统快捷菜单 (Win+X)", "Windows Power Menu (Win+X)"))?;
            add("ctx:open-task-view", tr("任务视图 / 虚拟桌面 (Win+Tab)", "Task View / Virtual Desktops (Win+Tab)"))?;
            if descriptor.taskbar_hidden == Some(true) {
                add("ctx:restore-taskbar", tr("恢复显示 Windows 任务栏", "Restore Windows Taskbar"))?;
            }
            let power_sub = Submenu::new(app, tr("电源操作", "Power"), true)?;
            for (pid, pzh, pen) in [
                ("ctx:power:shutdown", "关机…", "Shut Down…"),
                ("ctx:power:restart", "重启…", "Restart…"),
                ("ctx:power:sleep", "睡眠", "Sleep"),
                ("ctx:power:lock", "锁屏", "Lock Screen"),
                ("ctx:power:sign-out", "注销…", "Sign Out…"),
            ] {
                let p_item = MenuItem::with_id(app, pid, tr(pzh, pen), true, None::<&str>)?;
                power_sub.append(&p_item)?;
            }
            menu.append(&power_sub)?;
            let profiles = descriptor.profiles.as_deref().unwrap_or(&[]);
            if profiles.len() > 1 {
                sep()?;
                for p in profiles.iter().take(6) {
                    let prefix = if p.active == Some(true) { "● " } else { "  " };
                    let label = format!("{prefix}{}{}", tr("场景：", "Profile: "), clip_title(&p.name, is_en));
                    add(&format!("ctx:switch-profile:{}", p.id), &label)?;
                }
            }
            sep()?;
            if descriptor.kind == "settings" {
                add(
                    "ctx:toggle-settings-in-dock",
                    tr("从程序坞隐藏设置图标", "Hide Settings Icon from Dock"),
                )?;
                add("ctx:edit-icon", tr("更换图标…", "Change Icon…"))?;
            } else if descriptor.settings_in_dock == Some(true) {
                add(
                    "ctx:toggle-settings-in-dock",
                    tr("从程序坞隐藏设置图标", "Hide Settings Icon from Dock"),
                )?;
            } else {
                add(
                    "ctx:toggle-settings-in-dock",
                    tr("在程序坞显示设置图标", "Show Settings Icon on Dock"),
                )?;
            }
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
                        tr("（已最小化）", " (Minimized)")
                    } else {
                        ""
                    };
                    let title = clip_title(w.title.as_deref().unwrap_or(""), is_en);
                    add(
                        &format!("ctx:focus-window:{}", w.hwnd),
                        &format!("{prefix}{title}{suffix}"),
                    )?;
                }
                sep()?;
            }
            add("ctx:pin-running", tr("固定到程序坞", "Pin to Dock"))?;
            if !target.is_empty() {
                add("ctx:open-running", tr("新建窗口", "New Window"))?;
            }
            if can_reveal(target) {
                add("ctx:reveal-running", tr("在资源管理器中显示", "Show in Explorer"))?;
            }
            if !recent_docs.is_empty() {
                let recent_sub = Submenu::new(app, tr("最近打开", "Recent"), true)?;
                for (idx, doc) in recent_docs.iter().take(5).enumerate() {
                    let prefix = if doc.is_dir { "📁 " } else { "" };
                    let r_item = MenuItem::with_id(
                        app,
                        &format!("ctx:open-recent:{idx}"),
                        format!("{prefix}{}", clip_title(&doc.name, is_en)),
                        true,
                        None::<&str>,
                    )?;
                    recent_sub.append(&r_item)?;
                }
                menu.append(&recent_sub)?;
            }
            if !windows.is_empty() {
                sep()?;
                let label = if windows.len() > 1 {
                    if is_en {
                        format!("Close All Windows ({})", windows.len())
                    } else {
                        format!("关闭全部窗口 ({})", windows.len())
                    }
                } else {
                    tr("关闭窗口", "Close Window").to_string()
                };
                add("ctx:close-all-windows", &label)?;
            }
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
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
                        tr("（已最小化）", " (Minimized)")
                    } else {
                        ""
                    };
                    let title = clip_title(w.title.as_deref().unwrap_or(""), is_en);
                    add(
                        &format!("ctx:focus-window:{}", w.hwnd),
                        &format!("{prefix}{title}{suffix}"),
                    )?;
                }
                sep()?;
                add("ctx:open", tr("新建窗口", "New Window"))?;
            } else {
                add("ctx:open", tr("打开", "Open"))?;
            }
            if can_reveal(target) {
                add("ctx:reveal", tr("在资源管理器中显示", "Show in Explorer"))?;
            }
            if !recent_docs.is_empty() {
                let recent_sub = Submenu::new(app, tr("最近打开", "Recent"), true)?;
                for (idx, doc) in recent_docs.iter().take(5).enumerate() {
                    let prefix = if doc.is_dir { "📁 " } else { "" };
                    let r_item = MenuItem::with_id(
                        app,
                        &format!("ctx:open-recent:{idx}"),
                        format!("{prefix}{}", clip_title(&doc.name, is_en)),
                        true,
                        None::<&str>,
                    )?;
                    recent_sub.append(&r_item)?;
                }
                menu.append(&recent_sub)?;
            }
            sep()?;
            if let Some(groups) = descriptor.groups.as_deref() {
                let group_submenu = Submenu::new(app, tr("移入分组", "Move to Group"), true)?;
                for g in groups.iter().take(12) {
                    let g_item = MenuItem::with_id(
                        app,
                        &format!("ctx:move-to-group:{}", g.id),
                        clip_title(&g.name, is_en),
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
                    tr("新建分组并移入…", "New Group & Move…"),
                    true,
                    None::<&str>,
                )?;
                group_submenu.append(&new_group_item)?;
                menu.append(&group_submenu)?;
            }
            add("ctx:edit-icon", tr("更换图标…", "Change Icon…"))?;
            add("ctx:unpin", tr("取消固定", "Unpin"))?;
            if !windows.is_empty() {
                sep()?;
                let label = if windows.len() > 1 {
                    if is_en {
                        format!("Close All Windows ({})", windows.len())
                    } else {
                        format!("关闭全部窗口 ({})", windows.len())
                    }
                } else {
                    tr("关闭窗口", "Close Window").to_string()
                };
                add("ctx:close-all-windows", &label)?;
            }
            sep()?;
            add("ctx:open-settings", tr("打开程序坞设置…", "Dock Settings…"))?;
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
    is_physical: bool,
) -> tauri::Result<()> {
    if let (Some(px), Some(py)) = (x, y) {
        if px.is_finite() && py.is_finite() {
            if is_physical {
                return win.popup_menu_at(
                    menu,
                    tauri::PhysicalPosition::new(px.round() as i32, py.round() as i32),
                );
            }
            return win.popup_menu_at(menu, tauri::LogicalPosition::new(px, py));
        }
    }
    win.popup_menu(menu)
}
