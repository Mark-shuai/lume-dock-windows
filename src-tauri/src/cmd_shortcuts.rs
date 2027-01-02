//! Global shortcut registration, conflict diagnostics, Boss Key, Clipboard hotkey,
//! Window Snap hotkeys, and 1..9 pinned slot shortcuts (extracted from `lib.rs`).

use crate::state::{normalize_accelerator, MutexExt};
use crate::win_desktop;
use crate::win_hotkeys;
use crate::win_monitor::set_boss_hidden;
use crate::win_windows;
use crate::{show_dock_window, SharedApp};
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutStatusItem {
    pub id: String,
    pub label: String,
    pub accelerator: String,
    pub status: String,
    pub detail: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShortcutResult {
    pub ok: bool,
    pub accelerator: String,
    pub registered: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub disabled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SlotShortcutResult {
    pub ok: bool,
    pub mode: String,
    pub registered_count: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub(crate) fn register_launcher_shortcut(
    app: &AppHandle,
    shared: &Arc<SharedApp>,
    raw: &str,
) -> ShortcutResult {
    let current = shared.state.lock_ok().launcher_shortcut.clone();
    let Some(norm) = normalize_accelerator(raw) else {
        return ShortcutResult {
            ok: false,
            accelerator: current,
            registered: false,
            disabled: None,
            message: Some("快捷键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
        };
    };
    let old_combo = shared
        .registered_launcher_shortcut
        .lock()
        .ok()
        .and_then(|mut g| g.take());
    if let Some(old_combo) = old_combo {
        let _ = app.global_shortcut().unregister(old_combo.as_str());
    }
    if norm.is_empty() {
        shared.state.lock_ok().launcher_shortcut = String::new();
        return ShortcutResult {
            ok: true,
            accelerator: String::new(),
            registered: false,
            disabled: Some(true),
            message: None,
        };
    }
    let tauri_combo = norm.replace("CommandOrControl", "CmdOrCtrl");
    let shared_clone = shared.clone();
    match app
        .global_shortcut()
        .on_shortcut(tauri_combo.as_str(), move |app_handle, _sc, event| {
            if event.state == ShortcutState::Pressed {
                show_dock_window(app_handle, &shared_clone, true);
                let _ = app_handle.emit("shortcut:open-launcher", ());
            }
        }) {
        Ok(_) => {
            if let Ok(mut prev) = shared.registered_launcher_shortcut.lock() {
                *prev = Some(tauri_combo);
            }
            shared.state.lock_ok().launcher_shortcut = norm.clone();
            ShortcutResult {
                ok: true,
                accelerator: norm,
                registered: true,
                disabled: None,
                message: None,
            }
        }
        Err(_) => ShortcutResult {
            ok: false,
            accelerator: norm.clone(),
            registered: false,
            disabled: None,
            message: Some(format!(
                "快捷键 {} 已被其他软件占用",
                norm.replace("CommandOrControl", "Ctrl")
            )),
        },
    }
}

pub(crate) fn clear_boss_shortcut(app: &AppHandle, shared: &SharedApp) {
    let old_combo = shared
        .registered_boss_shortcut
        .lock()
        .ok()
        .and_then(|mut g| g.take());
    if let Some(old_combo) = old_combo {
        let _ = app.global_shortcut().unregister(old_combo.as_str());
    }
}

pub(crate) fn register_boss_shortcut(
    app: &AppHandle,
    shared: &Arc<SharedApp>,
    raw: &str,
) -> ShortcutResult {
    let current = shared.state.lock_ok().boss_key.clone();
    let Some(norm) = normalize_accelerator(raw) else {
        return ShortcutResult {
            ok: false,
            accelerator: current,
            registered: false,
            disabled: None,
            message: Some("老板键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
        };
    };
    if !norm.is_empty() {
        let launcher = shared.state.lock_ok().launcher_shortcut.clone();
        if !launcher.is_empty() && launcher.eq_ignore_ascii_case(&norm) {
            return ShortcutResult {
                ok: false,
                accelerator: current,
                registered: false,
                disabled: None,
                message: Some("老板键不能与启动台快捷键相同".into()),
            };
        }
    }
    clear_boss_shortcut(app, shared);
    if norm.is_empty() {
        let was_hidden = {
            let mut g = shared.state.lock_ok();
            g.boss_key = String::new();
            g.boss_hidden
        };
        if was_hidden {
            set_boss_hidden(app, &shared.state, false);
        }
        return ShortcutResult {
            ok: true,
            accelerator: String::new(),
            registered: false,
            disabled: Some(true),
            message: None,
        };
    }
    let tauri_combo = norm.replace("CommandOrControl", "CmdOrCtrl");
    let shared_clone = shared.clone();
    match app
        .global_shortcut()
        .on_shortcut(tauri_combo.as_str(), move |app_handle, _sc, event| {
            if event.state == ShortcutState::Pressed {
                let next_hidden = {
                    let g = shared_clone.state.lock_ok();
                    !g.boss_hidden
                };
                set_boss_hidden(app_handle, &shared_clone.state, next_hidden);
            }
        }) {
        Ok(_) => {
            if let Ok(mut prev) = shared.registered_boss_shortcut.lock() {
                *prev = Some(tauri_combo);
            }
            shared.state.lock_ok().boss_key = norm.clone();
            ShortcutResult {
                ok: true,
                accelerator: norm,
                registered: true,
                disabled: None,
                message: None,
            }
        }
        Err(_) => ShortcutResult {
            ok: false,
            accelerator: norm.clone(),
            registered: false,
            disabled: None,
            message: Some(format!(
                "快捷键 {} 已被其他软件占用",
                norm.replace("CommandOrControl", "Ctrl")
            )),
        },
    }
}

pub(crate) fn clear_slot_shortcuts(app: &AppHandle, shared: &SharedApp) {
    let old_combos: Vec<String> = shared
        .registered_slot_shortcuts
        .lock()
        .map(|mut list| list.drain(..).collect())
        .unwrap_or_default();
    for combo in old_combos {
        let _ = app.global_shortcut().unregister(combo.as_str());
    }
    if let Ok(mut hook) = shared.win_slot_hook.lock() {
        hook.stop();
    }
}

pub(crate) fn apply_slot_shortcut_mode(
    app: &AppHandle,
    shared: &Arc<SharedApp>,
    raw: &str,
) -> SlotShortcutResult {
    let mode = win_hotkeys::normalize_slot_shortcut_mode(raw).to_string();
    clear_slot_shortcuts(app, shared);

    if mode == "off" {
        shared.state.lock_ok().slot_shortcut_mode = mode.clone();
        return SlotShortcutResult {
            ok: true,
            mode,
            registered_count: 0,
            message: None,
        };
    }

    if mode == "win" {
        let started = shared
            .win_slot_hook
            .lock()
            .map(|mut h| h.start(app.clone()))
            .unwrap_or(false);
        if started {
            shared.state.lock_ok().slot_shortcut_mode = mode.clone();
            return SlotShortcutResult {
                ok: true,
                mode,
                registered_count: 9,
                message: None,
            };
        }
        shared.state.lock_ok().slot_shortcut_mode = "off".to_string();
        return SlotShortcutResult {
            ok: false,
            mode: "off".to_string(),
            registered_count: 0,
            message: Some(if cfg!(windows) {
                "未能启用 Win + 1~9 接管钩子，建议改用 Alt + 1~9 或 Ctrl + Alt + 1~9".into()
            } else {
                "Win + 1~9 接管仅在 Windows 上可用".into()
            }),
        };
    }

    let mut registered = Vec::new();
    for digit in 1..=9u8 {
        if let Some(combo) = win_hotkeys::slot_accelerator(&mode, digit) {
            let slot_idx = (digit - 1) as usize;
            let res = app.global_shortcut().on_shortcut(
                combo.as_str(),
                move |app_handle, _sc, event| {
                    if event.state == ShortcutState::Pressed {
                        let _ = app_handle.emit("shortcut:activate-slot", slot_idx);
                    }
                },
            );
            if res.is_ok() {
                registered.push(combo);
            }
        }
    }
    let count = registered.len();
    if let Ok(mut list) = shared.registered_slot_shortcuts.lock() {
        *list = registered;
    }
    if count == 0 {
        shared.state.lock_ok().slot_shortcut_mode = "off".to_string();
        return SlotShortcutResult {
            ok: false,
            mode: "off".to_string(),
            registered_count: 0,
            message: Some("该数字快捷键组合已被其他软件占用，请换一组快捷键".into()),
        };
    }
    shared.state.lock_ok().slot_shortcut_mode = mode.clone();
    SlotShortcutResult {
        ok: true,
        mode,
        registered_count: count,
        message: if count < 9 {
            Some(format!("已注册 {count}/9 个数字快捷键（部分按键被其他软件占用）"))
        } else {
            None
        },
    }
}

#[tauri::command]
pub async fn cmd_set_clipboard_shortcut(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let prev_combo = shared_arc
            .registered_clipboard_shortcut
            .lock()
            .ok()
            .and_then(|mut g| g.take());
        if let Some(old) = prev_combo {
            let _ = app.global_shortcut().unregister(old.as_str());
        }
        let Some(norm) = normalize_accelerator(&accelerator) else {
            return ShortcutResult {
                ok: false,
                accelerator: String::new(),
                registered: false,
                disabled: None,
                message: Some("快捷键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）".into()),
            };
        };
        if norm.is_empty() {
            return ShortcutResult {
                ok: true,
                accelerator: String::new(),
                registered: false,
                disabled: Some(true),
                message: None,
            };
        }
        let combo = norm.replace("CommandOrControl", "CmdOrCtrl");
        let shared_clone = shared_arc.clone();
        match app.global_shortcut().on_shortcut(combo.as_str(), move |app_handle, _sc, ev| {
            if ev.state == ShortcutState::Pressed {
                show_dock_window(app_handle, &shared_clone, true);
                let _ = app_handle.emit("dock:open-clipboard", ());
            }
        }) {
            Ok(_) => {
                if let Ok(mut prev) = shared_arc.registered_clipboard_shortcut.lock() {
                    *prev = Some(combo);
                }
                ShortcutResult {
                    ok: true,
                    accelerator: norm,
                    registered: true,
                    disabled: None,
                    message: None,
                }
            }
            Err(_) => ShortcutResult {
                ok: false,
                accelerator: norm.clone(),
                registered: false,
                disabled: None,
                message: Some(format!(
                    "快捷键 {} 已被其他软件占用",
                    norm.replace("CommandOrControl", "Ctrl")
                )),
            },
        }
    })
    .await
    .unwrap_or_else(|_| ShortcutResult {
        ok: false,
        accelerator: String::new(),
        registered: false,
        disabled: None,
        message: Some("设置剪贴板快捷键失败".into()),
    }))
}

#[tauri::command]
pub async fn cmd_set_window_snap_hotkeys(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    enabled: bool,
) -> Result<win_desktop::SystemActionResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || {
        let old_combos: Vec<String> = shared_arc
            .registered_win_snap_shortcuts
            .lock()
            .map(|mut g| g.drain(..).collect())
            .unwrap_or_default();
        for combo in old_combos {
            let _ = app.global_shortcut().unregister(combo.as_str());
        }
        if !enabled {
            return win_desktop::SystemActionResult {
                ok: true,
                message: Some("已关闭全局窗口分屏快捷键".into()),
            };
        }
        let specs: [(&str, &'static str); 6] = [
            ("CmdOrCtrl+Alt+ArrowLeft", "snap-left"),
            ("CmdOrCtrl+Alt+ArrowRight", "snap-right"),
            ("CmdOrCtrl+Alt+ArrowUp", "snap-center"),
            ("CmdOrCtrl+Alt+ArrowDown", "minimize"),
            ("CmdOrCtrl+Alt+Shift+ArrowLeft", "monitor-prev"),
            ("CmdOrCtrl+Alt+Shift+ArrowRight", "monitor-next"),
        ];
        let own_pid = std::process::id();
        let mut added = Vec::new();
        for (combo, mode) in specs {
            let m = mode;
            if app
                .global_shortcut()
                .on_shortcut(combo, move |_app_handle, _sc, ev| {
                    if ev.state == ShortcutState::Pressed {
                        tauri::async_runtime::spawn_blocking(move || match m {
                            "monitor-prev" => {
                                let _ = win_windows::move_foreground_window_to_monitor(-1, own_pid);
                            }
                            "monitor-next" => {
                                let _ = win_windows::move_foreground_window_to_monitor(1, own_pid);
                            }
                            _ => {
                                let _ = win_windows::snap_foreground_window(m, own_pid);
                            }
                        });
                    }
                })
                .is_ok()
            {
                added.push(combo.to_string());
            }
        }
        let count = added.len();
        if let Ok(mut prev) = shared_arc.registered_win_snap_shortcuts.lock() {
            *prev = added;
        }
        win_desktop::SystemActionResult {
            ok: count > 0,
            message: Some(format!("已启用全局窗口分屏与跨屏热键（成功注册 {count}/6）")),
        }
    })
    .await
    .unwrap_or(win_desktop::SystemActionResult {
        ok: false,
        message: Some("设置全局窗口分屏快捷键失败".into()),
    }))
}

#[tauri::command]
pub async fn cmd_get_shortcut_status(
    shared: State<'_, Arc<SharedApp>>,
) -> Result<Vec<ShortcutStatusItem>, String> {
    let (launcher_cfg, boss_cfg, slot_mode) = shared
        .state
        .lock()
        .map(|g| (g.launcher_shortcut.clone(), g.boss_key.clone(), g.slot_shortcut_mode.clone()))
        .unwrap_or_default();
    let reg_launcher = shared.registered_launcher_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_boss = shared.registered_boss_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_clip = shared.registered_clipboard_shortcut.lock().ok().and_then(|g| g.clone());
    let reg_snap = shared.registered_win_snap_shortcuts.lock().map(|g| g.len()).unwrap_or(0);
    let reg_slots = shared.registered_slot_shortcuts.lock().map(|g| g.len()).unwrap_or(0);
    let fmt_acc = |raw: &str| raw.replace("CommandOrControl", "Ctrl").replace("CmdOrCtrl", "Ctrl");

    Ok(vec![
        ShortcutStatusItem {
            id: "launcher".into(),
            label: "全部应用启动台".into(),
            accelerator: if launcher_cfg.is_empty() { "—".into() } else { fmt_acc(&launcher_cfg) },
            status: if launcher_cfg.is_empty() {
                "disabled".into()
            } else if reg_launcher.is_some() {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if launcher_cfg.is_empty() {
                "已关闭全局启动台呼出".into()
            } else if reg_launcher.is_some() {
                "已正常注册生效".into()
            } else {
                "可能被其他软件占用，请换一个组合键".into()
            },
        },
        ShortcutStatusItem {
            id: "boss".into(),
            label: "老板键（瞬间隐藏/恢复）".into(),
            accelerator: if boss_cfg.is_empty() { "—".into() } else { fmt_acc(&boss_cfg) },
            status: if boss_cfg.is_empty() {
                "disabled".into()
            } else if reg_boss.is_some() {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if boss_cfg.is_empty() {
                "未配置".into()
            } else if reg_boss.is_some() {
                "已正常注册生效".into()
            } else {
                "注册冲突，请更换快捷键".into()
            },
        },
        ShortcutStatusItem {
            id: "clipboard".into(),
            label: "剪贴板 2.0 独立浮窗".into(),
            accelerator: reg_clip.as_deref().map(fmt_acc).unwrap_or_else(|| "—".into()),
            status: if reg_clip.is_some() { "registered".into() } else { "disabled".into() },
            detail: if reg_clip.is_some() { "已正常注册生效".into() } else { "未配置".into() },
        },
        ShortcutStatusItem {
            id: "winsnap".into(),
            label: "全局窗口分屏与跨屏扔窗".into(),
            accelerator: "Ctrl+Alt+←/→/↑/↓ (+Shift)".into(),
            status: if reg_snap == 0 {
                "disabled".into()
            } else if reg_snap >= 6 {
                "registered".into()
            } else {
                "conflict".into()
            },
            detail: if reg_snap == 0 {
                "未启用".into()
            } else if reg_snap >= 6 {
                "6/6 组方向与跨屏热键全部生效".into()
            } else {
                format!("部分热键冲突（仅成功注册 {reg_snap}/6）")
            },
        },
        ShortcutStatusItem {
            id: "slots".into(),
            label: "固定应用槽位 1–9 速启".into(),
            accelerator: match slot_mode.as_str() {
                "alt" => "Alt + 1..9".into(),
                "ctrl-alt" => "Ctrl+Alt + 1..9".into(),
                "win" => "Win + 1..9".into(),
                _ => "—".into(),
            },
            status: if slot_mode == "off" || slot_mode.is_empty() {
                "disabled".into()
            } else if slot_mode == "win" || reg_slots >= 9 {
                "registered".into()
            } else if reg_slots > 0 {
                "conflict".into()
            } else {
                "conflict".into()
            },
            detail: if slot_mode == "off" || slot_mode.is_empty() {
                "未启用".into()
            } else if slot_mode == "win" {
                "Win+1..9 钩子模式运行中".into()
            } else if reg_slots >= 9 {
                "9/9 槽位快捷键全部生效".into()
            } else {
                format!("部分槽位冲突（成功 {reg_slots}/9）")
            },
        },
    ])
}

#[tauri::command]
pub async fn cmd_set_boss_key(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || register_boss_shortcut(&app, &shared_arc, &accelerator))
        .await
        .unwrap_or(ShortcutResult {
            ok: false,
            accelerator: String::new(),
            registered: false,
            disabled: None,
            message: Some("设置老板键失败".into()),
        }))
}

#[tauri::command]
pub async fn cmd_set_slot_shortcut_mode(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    mode: String,
) -> Result<SlotShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || apply_slot_shortcut_mode(&app, &shared_arc, &mode))
        .await
        .unwrap_or(SlotShortcutResult {
            ok: false,
            mode: "off".into(),
            registered_count: 0,
            message: Some("设置槽位快捷键失败".into()),
        }))
}

#[tauri::command]
pub async fn cmd_set_launcher_shortcut(
    app: AppHandle,
    shared: State<'_, Arc<SharedApp>>,
    accelerator: String,
) -> Result<ShortcutResult, String> {
    let shared_arc = shared.inner().clone();
    Ok(tauri::async_runtime::spawn_blocking(move || register_launcher_shortcut(&app, &shared_arc, &accelerator))
        .await
        .unwrap_or(ShortcutResult {
            ok: false,
            accelerator: String::new(),
            registered: false,
            disabled: None,
            message: Some("设置启动台快捷键失败".into()),
        }))
}
