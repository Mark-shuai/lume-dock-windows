//! Native Windows taskbar auto-hide synchronization using Win32 `SHAppBarMessage`.
//!
//! Safety guarantees:
//! - Only modifies the taskbar auto-hide state when the user explicitly opts in.
//! - Records the user's original taskbar auto-hide setting both in memory and on disk
//!   (`taskbar-state.json` under app data) before taking over, so even an abnormal exit
//!   can be restored cleanly on next launch or on normal app exit.

use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct TaskbarRestoreState {
    pub taken_over: bool,
    pub original_auto_hide: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskbarStatus {
    pub supported: bool,
    pub managed: bool,
    pub system_auto_hide: bool,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

static RESTORE_LOCK: Mutex<Option<TaskbarRestoreState>> = Mutex::new(None);

fn state_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("taskbar-state.json")
}

pub fn load_persisted_state(app_data_dir: &Path) -> Option<TaskbarRestoreState> {
    let raw = std::fs::read_to_string(state_file_path(app_data_dir)).ok()?;
    serde_json::from_str::<TaskbarRestoreState>(&raw).ok()
}

pub fn save_persisted_state(app_data_dir: &Path, st: Option<&TaskbarRestoreState>) {
    let path = state_file_path(app_data_dir);
    match st {
        Some(val) => {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            if let Ok(json) = serde_json::to_string_pretty(val) {
                let _ = std::fs::write(&path, json);
            }
        }
        None => {
            let _ = std::fs::remove_file(&path);
        }
    }
}

/// Pure decision helper so state transitions can be verified on every platform.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TaskbarAction {
    NoOp,
    SetSystemAutoHide(bool),
}

pub fn plan_transition(
    current_record: Option<TaskbarRestoreState>,
    desired_hide: bool,
    system_currently_auto_hide: bool,
) -> (Option<TaskbarRestoreState>, TaskbarAction) {
    if desired_hide {
        let record = current_record.unwrap_or(TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: system_currently_auto_hide,
        });
        let updated = TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: record.original_auto_hide,
        };
        let action = if system_currently_auto_hide {
            TaskbarAction::NoOp
        } else {
            TaskbarAction::SetSystemAutoHide(true)
        };
        (Some(updated), action)
    } else if let Some(rec) = current_record {
        if rec.taken_over {
            let action = if system_currently_auto_hide != rec.original_auto_hide {
                TaskbarAction::SetSystemAutoHide(rec.original_auto_hide)
            } else {
                TaskbarAction::NoOp
            };
            (None, action)
        } else {
            (None, TaskbarAction::NoOp)
        }
    } else {
        (None, TaskbarAction::NoOp)
    }
}

#[cfg(windows)]
mod platform {
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HWND, LPARAM};
    use windows::Win32::UI::Shell::{
        SHAppBarMessage, ABM_GETSTATE, ABM_SETSTATE, ABS_AUTOHIDE, APPBARDATA,
    };
    use windows::Win32::UI::WindowsAndMessaging::FindWindowW;

    fn shell_tray_hwnd() -> Option<HWND> {
        let wide: Vec<u16> = "Shell_TrayWnd".encode_utf16().chain(Some(0)).collect();
        unsafe {
            let hwnd = FindWindowW(PCWSTR(wide.as_ptr()), PCWSTR::null()).ok()?;
            if hwnd.0.is_null() {
                None
            } else {
                Some(hwnd)
            }
        }
    }

    pub fn query_auto_hide() -> Result<bool, String> {
        let Some(hwnd) = shell_tray_hwnd() else {
            return Err("未找到 Windows 任务栏窗口".into());
        };
        unsafe {
            let mut abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                ..Default::default()
            };
            let state = SHAppBarMessage(ABM_GETSTATE, &mut abd);
            Ok((state & (ABS_AUTOHIDE as usize)) != 0)
        }
    }

    pub fn apply_auto_hide(auto_hide: bool) -> Result<(), String> {
        let Some(hwnd) = shell_tray_hwnd() else {
            return Err("未找到 Windows 任务栏窗口".into());
        };
        unsafe {
            let mut get_abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                ..Default::default()
            };
            let current_bits = SHAppBarMessage(ABM_GETSTATE, &mut get_abd);
            let next_bits = if auto_hide {
                current_bits | (ABS_AUTOHIDE as usize)
            } else {
                current_bits & !(ABS_AUTOHIDE as usize)
            };
            let mut abd = APPBARDATA {
                cbSize: std::mem::size_of::<APPBARDATA>() as u32,
                hWnd: hwnd,
                lParam: LPARAM(next_bits as isize),
                ..Default::default()
            };
            let _ = SHAppBarMessage(ABM_SETSTATE, &mut abd);
            Ok(())
        }
    }
}

#[cfg(not(windows))]
mod platform {
    pub fn query_auto_hide() -> Result<bool, String> {
        Ok(false)
    }
    pub fn apply_auto_hide(_auto_hide: bool) -> Result<(), String> {
        Ok(())
    }
}

pub fn get_status(app_data_dir: &Path) -> TaskbarStatus {
    if !cfg!(windows) {
        return TaskbarStatus {
            supported: false,
            managed: false,
            system_auto_hide: false,
            ok: true,
            message: Some("仅在 Windows 环境下支持任务栏联动".into()),
        };
    }
    let managed = RESTORE_LOCK
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .or_else(|| load_persisted_state(app_data_dir))
        .map(|s| s.taken_over)
        .unwrap_or(false);
    match platform::query_auto_hide() {
        Ok(system_auto_hide) => TaskbarStatus {
            supported: true,
            managed,
            system_auto_hide,
            ok: true,
            message: None,
        },
        Err(msg) => TaskbarStatus {
            supported: true,
            managed,
            system_auto_hide: false,
            ok: false,
            message: Some(msg),
        },
    }
}

pub fn set_taskbar_auto_hide(app_data_dir: &Path, desired_hide: bool) -> TaskbarStatus {
    if !cfg!(windows) {
        return get_status(app_data_dir);
    }
    let system_now = match platform::query_auto_hide() {
        Ok(v) => v,
        Err(msg) => {
            return TaskbarStatus {
                supported: true,
                managed: false,
                system_auto_hide: false,
                ok: false,
                message: Some(msg),
            };
        }
    };

    let mut guard = RESTORE_LOCK.lock().unwrap();
    if guard.is_none() {
        *guard = load_persisted_state(app_data_dir);
    }
    let current = guard.clone();
    let (next_state, action) = plan_transition(current, desired_hide, system_now);

    if let TaskbarAction::SetSystemAutoHide(target_hide) = action {
        if let Err(msg) = platform::apply_auto_hide(target_hide) {
            return TaskbarStatus {
                supported: true,
                managed: guard.as_ref().map(|s| s.taken_over).unwrap_or(false),
                system_auto_hide: system_now,
                ok: false,
                message: Some(msg),
            };
        }
        // Give Explorer a brief moment to apply the state, then verify via ABM_GETSTATE.
        std::thread::sleep(std::time::Duration::from_millis(160));
        let verified = platform::query_auto_hide().unwrap_or(system_now);
        if verified != target_hide {
            // Shell refused ABM_SETSTATE (e.g. modded top taskbar or Windows 11 policy):
            // do NOT lie and report ok:true / managed:true.
            if desired_hide {
                *guard = None;
                save_persisted_state(app_data_dir, None);
            }
            return TaskbarStatus {
                supported: true,
                managed: guard.as_ref().map(|s| s.taken_over).unwrap_or(false),
                system_auto_hide: verified,
                ok: false,
                message: Some(
                    "Windows 任务栏未响应自动隐藏指令（可能受第三方任务栏工具或系统策略限制）"
                        .into(),
                ),
            };
        }
    }

    *guard = next_state.clone();
    save_persisted_state(app_data_dir, next_state.as_ref());

    let after = platform::query_auto_hide().unwrap_or(desired_hide);
    TaskbarStatus {
        supported: true,
        managed: next_state.as_ref().map(|s| s.taken_over).unwrap_or(false),
        system_auto_hide: after,
        ok: true,
        message: None,
    }
}

/// Restores the user's original Windows taskbar auto-hide setting if Lume Dock had taken it over.
/// Called during clean app shutdown and on startup crash-recovery when the setting is disabled.
pub fn restore_if_taken_over(app_data_dir: &Path) {
    if !cfg!(windows) {
        return;
    }
    let mut guard = match RESTORE_LOCK.lock() {
        Ok(g) => g,
        Err(_) => return,
    };
    let record = guard.clone().or_else(|| load_persisted_state(app_data_dir));
    let Some(rec) = record else {
        return;
    };
    if rec.taken_over {
        let current = platform::query_auto_hide().unwrap_or(!rec.original_auto_hide);
        if current != rec.original_auto_hide {
            let _ = platform::apply_auto_hide(rec.original_auto_hide);
        }
    }
    *guard = None;
    save_persisted_state(app_data_dir, None);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn taskbar_transition_preserves_original_state_and_restores() {
        // User originally had taskbar always visible (auto_hide = false).
        let (st1, act1) = plan_transition(None, true, false);
        assert_eq!(act1, TaskbarAction::SetSystemAutoHide(true));
        assert_eq!(
            st1,
            Some(TaskbarRestoreState {
                taken_over: true,
                original_auto_hide: false
            })
        );

        // Enabling again while already auto-hidden is a no-op and keeps original=false.
        let (st2, act2) = plan_transition(st1.clone(), true, true);
        assert_eq!(act2, TaskbarAction::NoOp);
        assert_eq!(st2, st1);

        // Disabling restores original=false.
        let (st3, act3) = plan_transition(st2, false, true);
        assert_eq!(act3, TaskbarAction::SetSystemAutoHide(false));
        assert_eq!(st3, None);
    }

    #[test]
    fn taskbar_transition_respects_user_already_autohidden() {
        // User already had Windows taskbar set to auto-hide before turning on sync.
        let (st1, act1) = plan_transition(None, true, true);
        assert_eq!(act1, TaskbarAction::NoOp);
        assert_eq!(
            st1,
            Some(TaskbarRestoreState {
                taken_over: true,
                original_auto_hide: true
            })
        );

        // Disabling sync must NOT force taskbar visible because user wanted it hidden.
        let (st2, act2) = plan_transition(st1, false, true);
        assert_eq!(act2, TaskbarAction::NoOp);
        assert_eq!(st2, None);
    }

    #[test]
    fn taskbar_persisted_state_roundtrip() {
        let dir = std::env::temp_dir().join(format!(
            "lume-dock-taskbar-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        let sample = TaskbarRestoreState {
            taken_over: true,
            original_auto_hide: false,
        };
        save_persisted_state(&dir, Some(&sample));
        assert_eq!(load_persisted_state(&dir), Some(sample));
        save_persisted_state(&dir, None);
        assert_eq!(load_persisted_state(&dir), None);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
