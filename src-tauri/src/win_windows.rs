use serde::{Deserialize, Serialize};
use std::collections::HashMap;
#[cfg(windows)]
use std::collections::HashSet;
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
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowListResult {
    pub windows: Vec<WindowRecord>,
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningTargetsResult {
    pub targets: Vec<String>,
    pub resolved: HashMap<String, String>,
    pub supported: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

pub fn executable_key(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let norm = trimmed.replace('/', "\\");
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

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::Mutex;
    use windows::core::{Interface, HSTRING, PCWSTR};
    use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::Storage::FileSystem::{
        GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, IPersistFile, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED, STGM_READ,
    };
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::System::Threading::{
        AttachThreadInput, GetCurrentThreadId, OpenProcess, QueryFullProcessImageNameW,
        PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Shell::{IShellLinkW, ShellLink, SLGP_RAWPATH};
    use windows::Win32::UI::WindowsAndMessaging::{
        AllowSetForegroundWindow, BringWindowToTop, EnumChildWindows, EnumWindows, GetClassNameW,
        GetForegroundWindow, GetWindow, GetWindowLongW, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, IsIconic, IsWindow, IsWindowVisible, PostMessageW,
        SetForegroundWindow, ShowWindowAsync, ASFW_ANY, GWL_EXSTYLE, GW_OWNER, SW_MINIMIZE,
        SW_RESTORE, WM_CLOSE, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    static APP_NAME_CACHE: std::sync::OnceLock<Mutex<HashMap<String, String>>> =
        std::sync::OnceLock::new();
    static LNK_CACHE: std::sync::OnceLock<
        Mutex<HashMap<String, (std::time::Instant, Option<(String, String, String)>)>>,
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

    pub fn list_windows(own_pid: u32, own_exe: &str) -> WindowListResult {
        struct Ctx {
            own_pid: u32,
            own_exe: String,
            fg: HWND,
            assigned_frontmost: bool,
            seen: HashSet<isize>,
            results: Vec<WindowRecord>,
        }

        unsafe extern "system" fn cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut Ctx);
            if ctx.results.len() >= 120 {
                return BOOL(0);
            }
            if !IsWindowVisible(hwnd).as_bool() || !ctx.seen.insert(hwnd.0 as isize) {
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
            if !is_app && GetWindow(hwnd, GW_OWNER).map(|o| !o.0.is_null()).unwrap_or(false) {
                return BOOL(1);
            }
            let title_len = GetWindowTextLengthW(hwnd);
            if title_len <= 0 || is_cloaked(hwnd) {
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
            });
            BOOL(1)
        }

        let fg = unsafe { GetForegroundWindow() };
        let mut ctx = Ctx {
            own_pid,
            own_exe: own_exe.to_string(),
            fg,
            assigned_frontmost: false,
            seen: HashSet::new(),
            results: Vec::new(),
        };
        unsafe {
            let _ = EnumWindows(Some(cb), LPARAM(&mut ctx as *mut Ctx as isize));
        }
        WindowListResult {
            windows: ctx.results,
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
        unsafe {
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
        WindowActionResult {
            ok: true,
            action: Some("activated".into()),
            closed: None,
            total: None,
            message: None,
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
        unsafe {
            let _ = ShowWindowAsync(hwnd, SW_MINIMIZE);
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
        unsafe {
            let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
        }
        WindowActionResult {
            ok: true,
            action: Some("closed".into()),
            closed: None,
            total: None,
            message: None,
        }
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
                link.GetPath(&mut target_buf, &mut fd, SLGP_RAWPATH.0 as u32).ok()?;
                let t_len = target_buf.iter().position(|&c| c == 0).unwrap_or(target_buf.len());
                let target = String::from_utf16_lossy(&target_buf[..t_len]).trim().to_string();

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
            let exe = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
                resolve_lnk_details(trimmed)
                    .map(|(t, _, _)| executable_key(&t))
                    .unwrap_or_default()
            } else {
                executable_key(trimmed)
            };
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
}

#[cfg(windows)]
pub use platform::{
    activate_window, close_window, get_running_targets, list_windows, minimize_window,
    resolve_lnk_details,
};

#[cfg(not(windows))]
pub fn list_windows(_own_pid: u32, _own_exe: &str) -> WindowListResult {
    WindowListResult {
        windows: Vec::new(),
        supported: false,
        error: None,
    }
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
}
