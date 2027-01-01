//! Windows logon autostart (Task Scheduler 1.2 XML / HKCU Run fallback) and elevated relaunch lock handoff.

use serde::Serialize;

use crate::win_shell::BasicResult;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PrivilegeAutostartStatus {
    pub supported: bool,
    pub is_elevated: bool,
    pub autostart_enabled: bool,
    pub autostart_elevated: bool,
    #[serde(default)]
    pub autostart_path_matches: bool,
    #[serde(default)]
    pub has_legacy_run_entry: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AutostartUpdateResult {
    pub ok: bool,
    pub enabled: bool,
    pub elevated: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}


/// Escapes XML text/attribute characters for Windows Task Scheduler XML definitions.
pub fn xml_escape(input: &str) -> String {
    let mut out = String::with_capacity(input.len() + 8);
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            c if c.is_control() && c != '\n' && c != '\r' && c != '\t' => {}
            c => out.push(c),
        }
    }
    out
}

fn exe_parent_dir(exe_path: &str) -> Option<&str> {
    let clean = exe_path.trim().trim_matches('"');
    let idx = clean.rfind(['\\', '/'])?;
    let dir = &clean[..idx];
    if dir.is_empty() {
        return None;
    }
    if dir.len() == 2 && dir.as_bytes()[1] == b':' {
        return Some(&clean[..=idx]);
    }
    Some(dir)
}

/// Builds a Windows Task Scheduler 1.2 XML definition for logon autostart with a 3s settle delay
/// and an explicit `<WorkingDirectory>` pointing to the executable's directory.
/// Disables battery blocks and the default 72-hour execution timeout (`PT0S`) so laptops
/// and long-running desktops never fail to start or get killed mid-session.
pub fn build_autostart_task_xml(
    exe_path: &str,
    run_elevated: bool,
    user_id: Option<&str>,
) -> String {
    let run_level = if run_elevated {
        "HighestAvailable"
    } else {
        "LeastPrivilege"
    };
    let clean_exe = xml_escape(exe_path.trim().trim_matches('"'));
    let clean_dir = exe_parent_dir(exe_path)
        .map(xml_escape)
        .map(|d| format!("\n      <WorkingDirectory>{d}</WorkingDirectory>"))
        .unwrap_or_default();
    let clean_user = user_id
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(xml_escape);
    let trigger_user = clean_user
        .as_deref()
        .map(|u| format!("\n      <UserId>{u}</UserId>"))
        .unwrap_or_default();
    let principal_user = clean_user
        .as_deref()
        .map(|u| format!("\n      <UserId>{u}</UserId>"))
        .unwrap_or_default();
    format!(
        r#"<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>Lume Dock login autostart</Description>
  </RegistrationInfo>
  <Triggers>
    <LogonTrigger>
      <Enabled>true</Enabled>{trigger_user}
      <Delay>PT3S</Delay>
    </LogonTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">{principal_user}
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>{run_level}</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <AllowHardTerminate>false</AllowHardTerminate>
    <StartWhenAvailable>false</StartWhenAvailable>
    <RunOnlyIfNetworkAvailable>false</RunOnlyIfNetworkAvailable>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
    <Hidden>false</Hidden>
    <RunOnlyIfIdle>false</RunOnlyIfIdle>
    <WakeToRun>false</WakeToRun>
    <ExecutionTimeLimit>PT0S</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>{clean_exe}</Command>{clean_dir}
    </Exec>
  </Actions>
</Task>
"#
    )
}

/// Parses `schtasks /Query /TN LumeDockAutoStart /XML` text into `(task_exists, is_highest_available)`.
pub fn parse_autostart_task_xml(xml: &str) -> (bool, bool) {
    let low = xml.to_ascii_lowercase();
    if !low.contains("<task") || !low.contains("<actions") {
        return (false, false);
    }
    let highest = low.contains("<runlevel>highestavailable</runlevel>");
    (true, highest)
}

/// Returns true when the Task Scheduler XML `<Command>` already points to `exe_path`.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn autostart_task_points_to_exe(xml: &str, exe_path: &str) -> bool {
    let low = xml.to_ascii_lowercase();
    let expected_cmd = format!(
        "<command>{}</command>",
        xml_escape(exe_path.trim().trim_matches('"')).to_ascii_lowercase()
    );
    low.contains(&expected_cmd)
}

/// Returns true when an existing Task Scheduler XML already points to `exe_path` with matching
/// working directory, run level, and logon settle delay, avoiding redundant `schtasks /Create /F` calls on every boot.
pub fn autostart_task_matches(xml: &str, exe_path: &str, run_elevated: bool) -> bool {
    let (exists, is_highest) = parse_autostart_task_xml(xml);
    if !exists || is_highest != run_elevated {
        return false;
    }
    let low = xml.to_ascii_lowercase();
    if !autostart_task_points_to_exe(xml, exe_path) || !low.contains("<delay>pt3s</delay>") {
        return false;
    }
    if let Some(dir) = exe_parent_dir(exe_path) {
        let expected_dir = format!(
            "<workingdirectory>{}</workingdirectory>",
            xml_escape(dir).to_ascii_lowercase()
        );
        if !low.contains(&expected_dir) {
            return false;
        }
    }
    true
}

/// Parses `--relaunch-wait-pid <PID>` from CLI arguments so a freshly elevated instance
/// waits for the previous instance to release its single-instance lock cleanly.
pub fn parse_relaunch_wait_pid(args: &[String]) -> Option<u32> {
    let pos = args.iter().position(|a| a == "--relaunch-wait-pid")?;
    let raw = args.get(pos + 1)?;
    let pid = raw.trim().parse::<u32>().ok()?;
    (pid > 4).then_some(pid)
}

/// Returns true if CLI arguments request reopening Settings right after an elevated relaunch.
pub fn should_open_settings_on_relaunch(args: &[String]) -> bool {
    args.iter().any(|a| a == "--open-settings")
}

#[cfg(windows)]
fn encode_utf16_le_with_bom(s: &str) -> Vec<u8> {
    let mut out = Vec::with_capacity(2 + s.len() * 2);
    out.push(0xFF);
    out.push(0xFE);
    for unit in s.encode_utf16() {
        out.extend_from_slice(&unit.to_le_bytes());
    }
    out
}

#[cfg(windows)]
fn decode_windows_cli_bytes(bytes: &[u8]) -> String {
    if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xFE {
        let units: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        return String::from_utf16_lossy(&units);
    }
    String::from_utf8_lossy(bytes).to_string()
}

#[cfg(windows)]
fn is_access_denied_cli_bytes(bytes: &[u8]) -> bool {
    let text = decode_windows_cli_bytes(bytes).to_ascii_lowercase();
    if text.contains("access is denied") || text.contains("拒绝访问") {
        return true;
    }
    // GBK bytes for "拒绝访问" emitted by Chinese Windows `schtasks.exe` stderr.
    const GBK_DENIED: &[u8] = &[0xBE, 0xDC, 0xBE, 0xF8, 0xB7, 0xC3, 0xCE, 0xCA];
    bytes.windows(GBK_DENIED.len()).any(|w| w == GBK_DENIED)
}


#[cfg(windows)]
mod platform {
    use super::*;
    use crate::win_common::{wide_nul, ComApartmentGuard};
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::{CloseHandle, GetLastError, ERROR_CANCELLED, WAIT_OBJECT_0};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegOpenKeyExW, RegQueryValueExW,
        RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_OPTION_NON_VOLATILE,
        REG_SZ,
    };
    use windows::Win32::System::Threading::{
        GetExitCodeProcess, OpenProcess, WaitForSingleObject, PROCESS_SYNCHRONIZE,
    };
    use windows::Win32::UI::Shell::{
        ShellExecuteExW, SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW,
    };
    use windows::Win32::UI::WindowsAndMessaging::{SW_HIDE, SW_SHOWNORMAL};

    const AUTOSTART_TASK_NAME: &str = "LumeDockAutoStart";

    fn run_schtasks(args: &[&str]) -> bool {
        Command::new("schtasks.exe")
            .args(args)
            .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
    }

    fn run_schtasks_elevated(params: &str) -> (bool, bool) {
        let _com = ComApartmentGuard::enter_sta();
        let wide_verb = HSTRING::from("runas");
        let wide_file = HSTRING::from("schtasks.exe");
        let wide_params = HSTRING::from(params);
        let mut sei = SHELLEXECUTEINFOW {
            cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
            lpVerb: PCWSTR(wide_verb.as_ptr()),
            lpFile: PCWSTR(wide_file.as_ptr()),
            lpParameters: PCWSTR(wide_params.as_ptr()),
            nShow: SW_HIDE.0,
            ..Default::default()
        };
        unsafe {
            if let Err(err) = ShellExecuteExW(&mut sei) {
                let canceled = GetLastError() == ERROR_CANCELLED
                    || err.code() == windows::core::HRESULT::from_win32(ERROR_CANCELLED.0);
                return (false, canceled);
            }
            if sei.hProcess.is_invalid() {
                return (false, false);
            }
            let waited = WaitForSingleObject(sei.hProcess, 15_000);
            let mut exit_code = 1u32;
            let ok = waited == WAIT_OBJECT_0
                && GetExitCodeProcess(sei.hProcess, &mut exit_code).is_ok()
                && exit_code == 0;
            let _ = CloseHandle(sei.hProcess);
            (ok, false)
        }
    }

    const PRIMARY_RUN_VALUE_NAME: &str = "Lume Dock";
    const LEGACY_RUN_VALUE_NAMES: &[&str] = &[
        "Lume Dock",
        "LumeDock",
        "com.lumedock.app",
        "electron.app.Lume Dock",
    ];

    fn cleanup_legacy_run_entries(keep_primary: bool) {
        let subkey = wide_nul("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                KEY_WRITE,
                &mut hkey,
            )
            .is_err()
            {
                return;
            }
            for &value_name in LEGACY_RUN_VALUE_NAMES {
                if keep_primary && value_name == PRIMARY_RUN_VALUE_NAME {
                    continue;
                }
                let wide_name = wide_nul(value_name);
                let _ = RegDeleteValueW(hkey, PCWSTR(wide_name.as_ptr()));
            }
            let _ = RegCloseKey(hkey);
        }
    }

    fn has_run_registry_entry() -> bool {
        let subkey = wide_nul("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let name = wide_nul(PRIMARY_RUN_VALUE_NAME);
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_err()
            {
                return false;
            }
            let mut size = 0u32;
            let has = RegQueryValueExW(
                hkey,
                PCWSTR(name.as_ptr()),
                None,
                None,
                None,
                Some(&mut size),
            )
            .is_ok();
            let _ = RegCloseKey(hkey);
            has
        }
    }

    fn has_any_legacy_run_entry(include_primary: bool) -> bool {
        let subkey = wide_nul("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_err()
            {
                return false;
            }
            let mut found = false;
            for &value_name in LEGACY_RUN_VALUE_NAMES {
                if !include_primary && value_name == PRIMARY_RUN_VALUE_NAME {
                    continue;
                }
                let wide_name = wide_nul(value_name);
                let mut size = 0u32;
                if RegQueryValueExW(
                    hkey,
                    PCWSTR(wide_name.as_ptr()),
                    None,
                    None,
                    None,
                    Some(&mut size),
                )
                .is_ok()
                {
                    found = true;
                    break;
                }
            }
            let _ = RegCloseKey(hkey);
            found
        }
    }

    fn set_run_registry_entry(enabled: bool, exe_quoted: &str) -> bool {
        if !enabled {
            cleanup_legacy_run_entries(false);
            return true;
        }
        let subkey = wide_nul("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
        let name = wide_nul(PRIMARY_RUN_VALUE_NAME);
        unsafe {
            let mut hkey = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                None,
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hkey,
                None,
            )
            .is_err()
            {
                return false;
            }
            let val = wide_nul(exe_quoted);
            let bytes = std::slice::from_raw_parts(val.as_ptr() as *const u8, val.len() * 2);
            let ok = RegSetValueExW(hkey, PCWSTR(name.as_ptr()), 0, REG_SZ, Some(bytes)).is_ok();
            let _ = RegCloseKey(hkey);
            if ok {
                cleanup_legacy_run_entries(true);
            }
            ok
        }
    }

    fn current_windows_user_id() -> Option<String> {
        let user = std::env::var("USERNAME").ok()?;
        let user = user.trim();
        if user.is_empty() {
            return None;
        }
        if let Ok(dom) = std::env::var("USERDOMAIN") {
            let dom = dom.trim();
            if !dom.is_empty() {
                return Some(format!("{dom}\\{user}"));
            }
        }
        Some(user.to_string())
    }

    fn query_autostart_task_xml() -> (bool, bool, Option<String>) {
        if let Ok(out) = Command::new("schtasks.exe")
            .args(["/Query", "/TN", AUTOSTART_TASK_NAME, "/XML"])
            .creation_flags(0x0800_0000)
            .output()
        {
            if out.status.success() {
                let text = decode_windows_cli_bytes(&out.stdout);
                let (exists, elevated) = parse_autostart_task_xml(&text);
                if exists {
                    return (true, elevated, Some(text));
                }
            } else if is_access_denied_cli_bytes(&out.stderr)
                || is_access_denied_cli_bytes(&out.stdout)
            {
                // Medium-IL query hitting Access Denied on an existing task means it is
                // owned by an elevated High-IL principal.
                return (true, true, None);
            }
        }
        (has_run_registry_entry(), false, None)
    }

    fn query_autostart_task_state() -> (bool, bool) {
        let (exists, elevated, _) = query_autostart_task_xml();
        (exists, elevated)
    }

    pub fn get_privilege_autostart_status() -> PrivilegeAutostartStatus {
        let is_elevated = crate::win_windows::is_current_process_elevated();
        let (autostart_enabled, autostart_elevated, xml) = query_autostart_task_xml();
        let exe_path = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let has_task = xml.is_some() || autostart_elevated;
        let autostart_path_matches = if !autostart_enabled {
            true
        } else if let Some(ref x) = xml {
            exe_path.is_empty() || autostart_task_points_to_exe(x, &exe_path)
        } else {
            true
        };
        let has_legacy_run_entry = has_any_legacy_run_entry(has_task || !autostart_enabled);
        PrivilegeAutostartStatus {
            supported: true,
            is_elevated,
            autostart_enabled,
            autostart_elevated,
            autostart_path_matches,
            has_legacy_run_entry,
        }
    }

    fn create_autostart_task_from_xml(
        exe_path: &str,
        run_elevated: bool,
        allow_uac_prompt: bool,
    ) -> (bool, bool) {
        let user_id = current_windows_user_id();
        let xml = build_autostart_task_xml(exe_path, run_elevated, user_id.as_deref());
        let xml_path = std::env::temp_dir().join(format!(
            "lume-dock-autostart-{}.xml",
            std::process::id()
        ));
        let xml_written = std::fs::write(&xml_path, encode_utf16_le_with_bom(&xml)).is_ok();
        let xml_str = xml_path.to_string_lossy().to_string();
        let exe_quoted = format!("\"{exe_path}\"");
        let rl = if run_elevated { "HIGHEST" } else { "LIMITED" };
        let self_elevated = crate::win_windows::is_current_process_elevated();

        let (mut ok, mut canceled) = (false, false);

        if !run_elevated || self_elevated {
            if xml_written {
                ok = run_schtasks(&["/Create", "/TN", AUTOSTART_TASK_NAME, "/XML", &xml_str, "/F"]);
            }
            if !ok {
                ok = run_schtasks(&[
                    "/Create",
                    "/TN",
                    AUTOSTART_TASK_NAME,
                    "/SC",
                    "ONLOGON",
                    "/RL",
                    rl,
                    "/F",
                    "/TR",
                    &exe_quoted,
                ]);
            }
        }

        if !ok && allow_uac_prompt && !self_elevated {
            let exe_tr_escaped = format!("\\\"{exe_path}\\\"");
            let params = if xml_written {
                format!("/Create /TN \"{AUTOSTART_TASK_NAME}\" /XML \"{xml_str}\" /F")
            } else {
                format!(
                    "/Create /TN \"{AUTOSTART_TASK_NAME}\" /SC ONLOGON /RL {rl} /F /TR \"{exe_tr_escaped}\""
                )
            };
            let (elev_ok, elev_canceled) = run_schtasks_elevated(&params);
            ok = elev_ok;
            canceled = elev_canceled;
            if !ok && !canceled && xml_written {
                // Retry simple CLI form once if XML validation differed on custom Windows SKUs.
                let fallback_params = format!(
                    "/Create /TN \"{AUTOSTART_TASK_NAME}\" /SC ONLOGON /RL {rl} /F /TR \"{exe_tr_escaped}\""
                );
                let (fb_ok, fb_canceled) = run_schtasks_elevated(&fallback_params);
                ok = fb_ok;
                canceled = fb_canceled;
            }
        }

        if xml_written {
            let _ = std::fs::remove_file(&xml_path);
        }
        (ok, canceled)
    }

    /// Configures instant login autostart (either standard `/RL LIMITED` or silent-admin
    /// `/RL HIGHEST` via Windows Task Scheduler). When `interactive == false` (background
    /// startup sync), never prompts UAC, never clobbers an existing elevated task, and skips
    /// redundant `schtasks /Create` writes when the existing task already matches.
    pub fn configure_login_item(
        enabled: bool,
        elevated: bool,
        interactive: bool,
    ) -> AutostartUpdateResult {
        let (prev_enabled, prev_elevated, prev_xml) = query_autostart_task_xml();
        let self_elevated = crate::win_windows::is_current_process_elevated();
        let exe_path = std::env::current_exe()
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();

        if !interactive && prev_elevated && !self_elevated {
            // Preserve user's existing elevated ONLOGON task without popping UAC during startup,
            // while still pruning any stale HKCU\Run entries that could race PT3S at t=0s.
            cleanup_legacy_run_entries(false);
            let stale_path = prev_xml
                .as_deref()
                .map(|x| !exe_path.is_empty() && !autostart_task_points_to_exe(x, &exe_path))
                .unwrap_or(false);
            return AutostartUpdateResult {
                ok: true,
                enabled: prev_enabled,
                elevated: true,
                canceled: None,
                message: stale_path.then(|| {
                    "检测到管理员开机自启任务指向旧版路径，请在设置中重新关闭再开启一次「管理员权限静默开机自启」".into()
                }),
            };
        }

        if enabled {
            if exe_path.is_empty() {
                return AutostartUpdateResult {
                    ok: false,
                    enabled: prev_enabled,
                    elevated: prev_elevated,
                    canceled: None,
                    message: Some("无法获取当前程序路径".into()),
                };
            }
            if !interactive {
                if let Some(ref existing_xml) = prev_xml {
                    if autostart_task_matches(existing_xml, &exe_path, elevated) {
                        cleanup_legacy_run_entries(false);
                        return AutostartUpdateResult {
                            ok: true,
                            enabled: true,
                            elevated,
                            canceled: None,
                            message: None,
                        };
                    }
                }
            }
            let exe_quoted = format!("\"{exe_path}\"");
            let allow_uac = interactive && (elevated || prev_elevated);
            let (task_ok, canceled) =
                create_autostart_task_from_xml(&exe_path, elevated, allow_uac);
            if task_ok {
                let _ = set_run_registry_entry(false, "");
                return AutostartUpdateResult {
                    ok: true,
                    enabled: true,
                    elevated,
                    canceled: None,
                    message: Some(if elevated {
                        "已开启管理员权限静默开机自启（开机不弹 UAC）".into()
                    } else {
                        "已开启开机自动运行".into()
                    }),
                };
            }
            if canceled {
                return AutostartUpdateResult {
                    ok: false,
                    enabled: prev_enabled,
                    elevated: prev_elevated,
                    canceled: Some(true),
                    message: Some("已取消 UAC 授权，未更改开机自启设置".into()),
                };
            }
            if !elevated {
                let reg_ok = set_run_registry_entry(true, &exe_quoted);
                return AutostartUpdateResult {
                    ok: reg_ok,
                    enabled: reg_ok,
                    elevated: false,
                    canceled: None,
                    message: if reg_ok {
                        Some("已开启开机自动运行".into())
                    } else {
                        Some("写入开机自启失败，请重试".into())
                    },
                };
            }
            AutostartUpdateResult {
                ok: false,
                enabled: prev_enabled,
                elevated: prev_elevated,
                canceled: None,
                message: Some("写入高权限计划任务失败，请确认已允许管理员授权".into()),
            }
        } else {
            let _ = set_run_registry_entry(false, "");
            let deleted = run_schtasks(&["/Delete", "/TN", AUTOSTART_TASK_NAME, "/F"]);
            let (still_exists, still_elev) = if deleted {
                (false, false)
            } else {
                query_autostart_task_state()
            };
            if still_exists && interactive && !self_elevated {
                let params = format!("/Delete /TN \"{AUTOSTART_TASK_NAME}\" /F");
                let (elev_del, canceled) = run_schtasks_elevated(&params);
                if canceled {
                    return AutostartUpdateResult {
                        ok: false,
                        enabled: true,
                        elevated: still_elev,
                        canceled: Some(true),
                        message: Some("已取消 UAC 授权，原高权限开机自启保持开启".into()),
                    };
                }
                if elev_del {
                    return AutostartUpdateResult {
                        ok: true,
                        enabled: false,
                        elevated: false,
                        canceled: None,
                        message: Some("已关闭开机自动运行".into()),
                    };
                }
            }
            let (now_enabled, now_elevated) = query_autostart_task_state();
            AutostartUpdateResult {
                ok: !now_enabled,
                enabled: now_enabled,
                elevated: now_elevated,
                canceled: None,
                message: if now_enabled {
                    Some("关闭高权限开机自启需要管理员授权".into())
                } else {
                    Some("已关闭开机自动运行".into())
                },
            }
        }
    }

    pub fn set_login_item(enabled: bool) -> bool {
        configure_login_item(enabled, false, false).enabled
    }

    /// Spawns a fresh elevated instance of Lume Dock passing `--relaunch-wait-pid <current_pid>`
    /// so it waits cleanly for the current non-elevated instance to release its single-instance
    /// lock before initializing.
    pub fn spawn_elevated_relaunch(open_settings: bool) -> BasicResult {
        if crate::win_windows::is_current_process_elevated() {
            return BasicResult {
                ok: true,
                message: Some("当前已以管理员权限运行".into()),
                count: None,
                canceled: None,
            };
        }
        let Ok(exe) = std::env::current_exe() else {
            return BasicResult {
                ok: false,
                message: Some("无法获取当前程序路径".into()),
                count: None,
                canceled: None,
            };
        };
        let exe_str = exe.to_string_lossy().to_string();
        let pid = std::process::id();
        let params = if open_settings {
            format!("--relaunch-wait-pid {pid} --open-settings")
        } else {
            format!("--relaunch-wait-pid {pid}")
        };
        let _com = ComApartmentGuard::enter_sta();
        let wide_verb = HSTRING::from("runas");
        let wide_file = HSTRING::from(&exe_str);
        let wide_params = HSTRING::from(&params);
        let wide_dir = exe.parent().filter(|p| p.is_dir()).map(|p| HSTRING::from(p.as_os_str()));
        let dir_ptr = wide_dir
            .as_ref()
            .map(|d| PCWSTR(d.as_ptr()))
            .unwrap_or(PCWSTR::null());
        let mut sei = SHELLEXECUTEINFOW {
            cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
            fMask: SEE_MASK_NOASYNC,
            lpVerb: PCWSTR(wide_verb.as_ptr()),
            lpFile: PCWSTR(wide_file.as_ptr()),
            lpParameters: PCWSTR(wide_params.as_ptr()),
            lpDirectory: dir_ptr,
            nShow: SW_SHOWNORMAL.0,
            ..Default::default()
        };
        unsafe {
            match ShellExecuteExW(&mut sei) {
                Ok(()) => BasicResult {
                    ok: true,
                    message: Some("正在以管理员权限重启 Lume Dock…".into()),
                    count: None,
                    canceled: None,
                },
                Err(err) => {
                    let canceled = GetLastError() == ERROR_CANCELLED
                        || err.code() == windows::core::HRESULT::from_win32(ERROR_CANCELLED.0);
                    BasicResult {
                        ok: false,
                        message: Some(if canceled {
                            "已取消管理员权限重启".into()
                        } else {
                            "请求管理员权限重启失败，请尝试右键程序图标以管理员身份运行".into()
                        }),
                        count: None,
                        canceled: Some(canceled),
                    }
                }
            }
        }
    }

    /// Blocks briefly at process startup when launched with `--relaunch-wait-pid <PID>` until
    /// the previous Lume Dock instance exits and releases its single-instance lock.
    pub fn wait_for_relaunch_parent_exit(args: &[String]) {
        let Some(old_pid) = parse_relaunch_wait_pid(args) else {
            return;
        };
        if old_pid == std::process::id() {
            return;
        }
        unsafe {
            if let Ok(proc_h) = OpenProcess(PROCESS_SYNCHRONIZE, false, old_pid) {
                let _ = WaitForSingleObject(proc_h, 8_000);
                let _ = CloseHandle(proc_h);
            }
        }
        std::thread::sleep(std::time::Duration::from_millis(160));
    }

}

#[cfg(windows)]
pub use platform::{
    configure_login_item, get_privilege_autostart_status, set_login_item, spawn_elevated_relaunch,
    wait_for_relaunch_parent_exit,
};

#[cfg(not(windows))]
pub fn get_privilege_autostart_status() -> PrivilegeAutostartStatus {
    PrivilegeAutostartStatus {
        supported: false,
        is_elevated: false,
        autostart_enabled: false,
        autostart_elevated: false,
        autostart_path_matches: true,
        has_legacy_run_entry: false,
    }
}

#[cfg(not(windows))]
pub fn configure_login_item(
    _enabled: bool,
    _elevated: bool,
    _interactive: bool,
) -> AutostartUpdateResult {
    AutostartUpdateResult {
        ok: false,
        enabled: false,
        elevated: false,
        canceled: None,
        message: Some("高权限开机自启仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn spawn_elevated_relaunch(_open_settings: bool) -> BasicResult {
    BasicResult {
        ok: false,
        message: Some("管理员权限重启仅支持 Windows".into()),
        count: None,
        canceled: None,
    }
}

#[cfg(not(windows))]
pub fn wait_for_relaunch_parent_exit(_args: &[String]) {}

#[cfg(not(windows))]
pub fn set_login_item(_enabled: bool) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn autostart_task_xml_builder_and_parser_handle_elevated_limited_and_escaping() {
        let elev_xml = build_autostart_task_xml(
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe",
            true,
            Some("MYPC\\张三"),
        );
        assert!(elev_xml.contains("<RunLevel>HighestAvailable</RunLevel>"));
        assert!(elev_xml.contains("<Delay>PT3S</Delay>"));
        assert!(elev_xml.contains("<DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>"));
        assert!(elev_xml.contains("<StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>"));
        assert!(elev_xml.contains("<ExecutionTimeLimit>PT0S</ExecutionTimeLimit>"));
        assert!(elev_xml.contains("Lume &amp; Dock\\Lume Dock.exe"));
        assert!(elev_xml.contains("<WorkingDirectory>C:\\Program Files\\Lume &amp; Dock</WorkingDirectory>"));
        assert!(elev_xml.contains("<UserId>MYPC\\张三</UserId>"));
        assert_eq!(parse_autostart_task_xml(&elev_xml), (true, true));
        assert!(autostart_task_points_to_exe(
            &elev_xml,
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe"
        ));
        assert!(!autostart_task_points_to_exe(
            &elev_xml,
            "D:\\OldPortable\\Lume Dock.exe"
        ));
        assert!(autostart_task_matches(
            &elev_xml,
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe",
            true
        ));
        assert!(!autostart_task_matches(
            &elev_xml,
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe",
            false
        ));
        assert!(!autostart_task_matches(
            &elev_xml.replace("<Delay>PT3S</Delay>", ""),
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe",
            true
        ));
        assert!(!autostart_task_matches(
            &elev_xml.replace(
                "<WorkingDirectory>C:\\Program Files\\Lume &amp; Dock</WorkingDirectory>",
                ""
            ),
            "C:\\Program Files\\Lume & Dock\\Lume Dock.exe",
            true
        ));

        let lim_xml = build_autostart_task_xml("D:\\LumeDock\\Lume Dock.exe", false, None);
        assert!(lim_xml.contains("<RunLevel>LeastPrivilege</RunLevel>"));
        assert!(lim_xml.contains("<Delay>PT3S</Delay>"));
        assert!(lim_xml.contains("<WorkingDirectory>D:\\LumeDock</WorkingDirectory>"));
        assert!(!lim_xml.contains("<UserId>"));
        assert_eq!(parse_autostart_task_xml(&lim_xml), (true, false));
        assert!(autostart_task_matches(&lim_xml, "D:\\LumeDock\\Lume Dock.exe", false));
        assert_eq!(parse_autostart_task_xml(""), (false, false));
    }

    #[test]
    fn relaunch_wait_pid_and_settings_flag_parsers_validate_args() {
        let args = vec![
            "Lume Dock.exe".into(),
            "--relaunch-wait-pid".into(),
            "24680".into(),
            "--open-settings".into(),
        ];
        assert_eq!(parse_relaunch_wait_pid(&args), Some(24680));
        assert!(should_open_settings_on_relaunch(&args));

        let bad = vec!["Lume Dock.exe".into(), "--relaunch-wait-pid".into(), "4".into()];
        assert_eq!(parse_relaunch_wait_pid(&bad), None);
        assert!(!should_open_settings_on_relaunch(&bad));

        let empty: Vec<String> = vec!["Lume Dock.exe".into()];
        assert_eq!(parse_relaunch_wait_pid(&empty), None);
        assert!(!should_open_settings_on_relaunch(&empty));
    }
}
