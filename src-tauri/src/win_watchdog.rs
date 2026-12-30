//! Safe Trial Mode (`--try`) CLI parsing & Out-of-Process Crash Watchdog (`--watchdog-pid`).
//!
//! Inspired by Smooth (`--try`) and Muelle (crash watchdog):
//! - Launching with `--try` / `--safe-try` enables ephemeral safe trial mode:
//!   no login autostart or desktop integration registry changes are written, and all taskbar /
//!   work-area adjustments are guaranteed to roll back on exit.
//! - Whenever taskbar takeover, appearance styling, top-bar reservation, or `--try` mode is
//!   active, Lume Dock lazily spawns one tiny detached watchdog instance of itself
//!   (`--watchdog-pid <PID> --data-dir <DIR>`). The watchdog never initializes WebView2 or
//!   creates any window — it simply blocks on `OpenProcess(PROCESS_SYNCHRONIZE)` +
//!   `WaitForSingleObject(INFINITE)`. If the parent process crashes or is force-killed via
//!   Task Manager, the watchdog wakes within milliseconds and restores the native Windows
//!   taskbar and work area cleanly.

use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

static WATCHDOG_SPAWNED: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WatchdogArgs {
    pub parent_pid: u32,
    pub data_dir: PathBuf,
    pub reset_appearance: bool,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CliFlags {
    pub try_mode: bool,
    pub quit: bool,
    pub watchdog: Option<WatchdogArgs>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeFlagsSnapshot {
    pub try_mode: bool,
    pub watchdog_active: bool,
    pub pid: u32,
}

/// Parses command-line arguments cleanly into structured runtime flags.
pub fn parse_cli_flags(args: &[String]) -> CliFlags {
    let mut flags = CliFlags::default();
    let mut watchdog_pid: Option<u32> = None;
    let mut watchdog_dir: Option<PathBuf> = None;
    let mut reset_appearance = false;

    let mut idx = 0usize;
    while idx < args.len() {
        let arg = args[idx].trim();
        if arg.eq_ignore_ascii_case("--try") || arg.eq_ignore_ascii_case("--safe-try") {
            flags.try_mode = true;
        } else if arg.eq_ignore_ascii_case("--quit") {
            flags.quit = true;
        } else if arg.eq_ignore_ascii_case("--watchdog-reset-appearance") {
            reset_appearance = true;
        } else if arg.eq_ignore_ascii_case("--watchdog-pid") {
            if let Some(val) = args.get(idx + 1) {
                if let Ok(pid) = val.trim().parse::<u32>() {
                    if pid > 0 {
                        watchdog_pid = Some(pid);
                    }
                }
                idx += 1;
            }
        } else if let Some(rest) = arg.strip_prefix("--watchdog-pid=") {
            if let Ok(pid) = rest.trim().parse::<u32>() {
                if pid > 0 {
                    watchdog_pid = Some(pid);
                }
            }
        } else if arg.eq_ignore_ascii_case("--data-dir") {
            if let Some(val) = args.get(idx + 1) {
                let trimmed = val.trim();
                if !trimmed.is_empty() {
                    watchdog_dir = Some(PathBuf::from(trimmed));
                }
                idx += 1;
            }
        } else if let Some(rest) = arg.strip_prefix("--data-dir=") {
            let trimmed = rest.trim();
            if !trimmed.is_empty() {
                watchdog_dir = Some(PathBuf::from(trimmed));
            }
        }
        idx += 1;
    }

    if let (Some(pid), Some(dir)) = (watchdog_pid, watchdog_dir) {
        flags.watchdog = Some(WatchdogArgs {
            parent_pid: pid,
            data_dir: dir,
            reset_appearance,
        });
    }
    flags
}

/// Returns whether a detached crash watchdog has already been spawned for this process.
pub fn is_watchdog_active() -> bool {
    WATCHDOG_SPAWNED.load(Ordering::Relaxed)
}

/// Spawns at most one detached crash watchdog process that guards the native Windows taskbar
/// and work area if the main Lume Dock process crashes or is killed forcefully.
pub fn ensure_watchdog_spawned(data_dir: &Path, reset_appearance: bool) -> bool {
    if WATCHDOG_SPAWNED
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return true;
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let Ok(exe) = std::env::current_exe() else {
            WATCHDOG_SPAWNED.store(false, Ordering::SeqCst);
            return false;
        };
        let pid = std::process::id();
        let mut cmd = std::process::Command::new(exe);
        cmd.arg("--watchdog-pid")
            .arg(pid.to_string())
            .arg("--data-dir")
            .arg(data_dir)
            .creation_flags(CREATE_NO_WINDOW);
        if reset_appearance {
            cmd.arg("--watchdog-reset-appearance");
        }
        if cmd.spawn().is_ok() {
            return true;
        }
        WATCHDOG_SPAWNED.store(false, Ordering::SeqCst);
        false
    }
    #[cfg(not(windows))]
    {
        let _ = (data_dir, reset_appearance);
        true
    }
}

/// Blocks inside the headless watchdog child until `parent_pid` terminates, then restores
/// any persisted Windows taskbar takeover / appearance / top-bar work-area reservations if
/// the parent did not already perform a graceful exit cleanup.
pub fn run_watchdog_and_exit(args: &WatchdogArgs) -> ! {
    #[cfg(windows)]
    {
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{
            OpenProcess, WaitForSingleObject, INFINITE, PROCESS_SYNCHRONIZE,
        };
        unsafe {
            if let Ok(handle) = OpenProcess(PROCESS_SYNCHRONIZE, false, args.parent_pid) {
                let _ = WaitForSingleObject(handle, INFINITE);
                let _ = CloseHandle(handle);
            }
        }
        // Small grace period so a normal exit's own `restore_if_taken_over` finishes first.
        std::thread::sleep(std::time::Duration::from_millis(80));
        let taskbar_file = args.data_dir.join("taskbar-state.json");
        let topbar_file = args.data_dir.join("topbar-workarea-state.json");
        let needs_restore =
            taskbar_file.exists() || topbar_file.exists() || args.reset_appearance;
        if needs_restore {
            crate::win_taskbar::restore_if_taken_over(&args.data_dir);
            if args.reset_appearance {
                let _ = crate::win_taskbar::set_taskbar_appearance("default", true);
            }
        }
    }
    #[cfg(not(windows))]
    {
        let _ = args;
    }
    std::process::exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cli_parser_recognizes_try_mode_and_watchdog_arguments() {
        let normal = parse_cli_flags(&["lume-dock.exe".into()]);
        assert!(!normal.try_mode);
        assert!(!normal.quit);
        assert!(normal.watchdog.is_none());

        let trial = parse_cli_flags(&["lume-dock.exe".into(), "--try".into()]);
        assert!(trial.try_mode);
        assert!(trial.watchdog.is_none());

        let trial_alias = parse_cli_flags(&["lume-dock.exe".into(), "--safe-try".into()]);
        assert!(trial_alias.try_mode);

        let wd = parse_cli_flags(&[
            "lume-dock.exe".into(),
            "--watchdog-pid".into(),
            "4242".into(),
            "--data-dir".into(),
            "C:\\Users\\Demo\\AppData\\Roaming\\LumeDock".into(),
            "--watchdog-reset-appearance".into(),
        ]);
        let parsed = wd.watchdog.expect("watchdog args should parse");
        assert_eq!(parsed.parent_pid, 4242);
        assert_eq!(
            parsed.data_dir,
            PathBuf::from("C:\\Users\\Demo\\AppData\\Roaming\\LumeDock")
        );
        assert!(parsed.reset_appearance);

        let wd_eq = parse_cli_flags(&[
            "lume-dock.exe".into(),
            "--watchdog-pid=9001".into(),
            "--data-dir=/tmp/lume".into(),
        ]);
        assert_eq!(wd_eq.watchdog.as_ref().map(|w| w.parent_pid), Some(9001));

        // Zero or missing data-dir must be rejected cleanly.
        let invalid = parse_cli_flags(&["lume-dock.exe".into(), "--watchdog-pid".into(), "0".into()]);
        assert!(invalid.watchdog.is_none());
    }
}
