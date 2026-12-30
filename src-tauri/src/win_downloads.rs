use serde::Serialize;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
#[cfg(windows)]
use tauri::Emitter;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DownloadFlyinPayload {
    pub path: String,
    pub name: String,
    pub ext: String,
    pub size_bytes: u64,
    pub is_image: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub preview_data_url: Option<String>,
    pub timestamp_ms: u64,
}

/// Returns `true` if a file name represents an in-progress browser download, temp artifact,
/// or OS metadata file that should never be surfaced as a completed download.
pub fn is_ignored_download_name(name: &str) -> bool {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.starts_with('.') || trimmed.starts_with("~$") {
        return true;
    }
    let lower = trimmed.to_ascii_lowercase();
    if matches!(lower.as_str(), "desktop.ini" | "thumbs.db" | ".ds_store") {
        return true;
    }
    const TEMP_EXTS: &[&str] = &[
        ".crdownload",
        ".part",
        ".partial",
        ".tmp",
        ".temp",
        ".download",
        ".opdownload",
        ".!ut",
        ".!qb",
        ".aria2",
        ".fdmdownload",
        ".idm",
        ".bc!",
        ".xltd",
        ".cfg",
    ];
    TEMP_EXTS.iter().any(|suffix| lower.ends_with(suffix))
}

pub fn is_previewable_image_ext(ext: &str) -> bool {
    matches!(
        ext.trim().trim_start_matches('.').to_ascii_lowercase().as_str(),
        "png" | "jpg" | "jpeg" | "webp" | "bmp" | "gif"
    )
}

pub fn extract_clean_ext(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|s| s.trim().to_ascii_lowercase())
        .unwrap_or_default()
}

/// Builds a lightweight thumbnail data URL for newly downloaded images (<= 12 MB).
pub fn build_image_thumb_data_url(path: &Path, size_bytes: u64) -> Option<String> {
    if size_bytes == 0 || size_bytes > 12 * 1024 * 1024 {
        return None;
    }
    let ext = extract_clean_ext(path);
    if !is_previewable_image_ext(&ext) {
        return None;
    }
    let bytes = std::fs::read(path).ok()?;
    let img = image::load_from_memory(&bytes).ok()?;
    let thumb = img.thumbnail(112, 112);
    let mut cur = std::io::Cursor::new(Vec::new());
    thumb.write_to(&mut cur, image::ImageFormat::Png).ok()?;
    use base64::Engine as _;
    let b64 = base64::engine::general_purpose::STANDARD.encode(cur.into_inner());
    Some(format!("data:image/png;base64,{b64}"))
}

pub fn build_download_payload(path: &Path) -> Option<DownloadFlyinPayload> {
    let name = path.file_name()?.to_string_lossy().trim().to_string();
    if is_ignored_download_name(&name) {
        return None;
    }
    let meta = std::fs::metadata(path).ok()?;
    if !meta.is_file() || meta.len() == 0 {
        return None;
    }
    let ext = extract_clean_ext(path);
    let is_image = is_previewable_image_ext(&ext);
    let preview_data_url = if is_image {
        build_image_thumb_data_url(path, meta.len())
    } else {
        None
    };
    let timestamp_ms = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    Some(DownloadFlyinPayload {
        path: path.to_string_lossy().to_string(),
        name,
        ext,
        size_bytes: meta.len(),
        is_image,
        preview_data_url,
        timestamp_ms,
    })
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn resolve_downloads_dir() -> Option<PathBuf> {
    if let Some(profile) = std::env::var_os("USERPROFILE") {
        let p = PathBuf::from(profile).join("Downloads");
        if p.is_dir() {
            return Some(p);
        }
    }
    if let Some(home) = std::env::var_os("HOME") {
        let p = PathBuf::from(home).join("Downloads");
        if p.is_dir() {
            return Some(p);
        }
    }
    None
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::collections::HashMap;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{
        CloseHandle, HANDLE, INVALID_HANDLE_VALUE, WAIT_EVENT, WAIT_OBJECT_0,
    };
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, ReadDirectoryChangesW, FILE_ACTION_ADDED, FILE_ACTION_MODIFIED,
        FILE_ACTION_RENAMED_NEW_NAME, FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OVERLAPPED,
        FILE_LIST_DIRECTORY, FILE_NOTIFY_CHANGE_FILE_NAME, FILE_NOTIFY_CHANGE_LAST_WRITE,
        FILE_NOTIFY_CHANGE_SIZE, FILE_NOTIFY_INFORMATION, FILE_SHARE_DELETE, FILE_SHARE_READ,
        FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows::Win32::System::Threading::{
        CreateEventW, ResetEvent, SetEvent, WaitForMultipleObjects, INFINITE,
    };
    use windows::Win32::System::IO::{CancelIoEx, GetOverlappedResult, OVERLAPPED};

    pub struct DownloadWatcherManager {
        running: bool,
        stop_flag: Arc<AtomicBool>,
        stop_event_raw: Arc<Mutex<Option<isize>>>,
    }

    impl DownloadWatcherManager {
        pub fn new() -> Self {
            Self {
                running: false,
                stop_flag: Arc::new(AtomicBool::new(false)),
                stop_event_raw: Arc::new(Mutex::new(None)),
            }
        }

        pub fn start(&mut self, app: AppHandle) -> bool {
            if self.running {
                return true;
            }
            let Some(dir) = resolve_downloads_dir() else {
                return false;
            };
            self.stop_flag.store(false, Ordering::SeqCst);
            let stop_flag = self.stop_flag.clone();
            let stop_slot = self.stop_event_raw.clone();

            let (ready_tx, ready_rx) = std::sync::mpsc::channel::<bool>();

            std::thread::spawn(move || {
                let wide_dir: Vec<u16> = dir
                    .to_string_lossy()
                    .encode_utf16()
                    .chain(Some(0))
                    .collect();

                let dir_handle = unsafe {
                    CreateFileW(
                        PCWSTR(wide_dir.as_ptr()),
                        FILE_LIST_DIRECTORY.0,
                        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                        None,
                        OPEN_EXISTING,
                        FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OVERLAPPED,
                        HANDLE::default(),
                    )
                };
                let Ok(dir_handle) = dir_handle else {
                    let _ = ready_tx.send(false);
                    return;
                };
                if dir_handle == INVALID_HANDLE_VALUE {
                    let _ = ready_tx.send(false);
                    return;
                }

                let Ok(io_event) = (unsafe { CreateEventW(None, true, false, PCWSTR::null()) }) else {
                    unsafe {
                        let _ = CloseHandle(dir_handle);
                    }
                    let _ = ready_tx.send(false);
                    return;
                };
                let Ok(stop_event) = (unsafe { CreateEventW(None, true, false, PCWSTR::null()) }) else {
                    unsafe {
                        let _ = CloseHandle(io_event);
                        let _ = CloseHandle(dir_handle);
                    }
                    let _ = ready_tx.send(false);
                    return;
                };

                if let Ok(mut g) = stop_slot.lock() {
                    *g = Some(stop_event.0 as isize);
                }
                let _ = ready_tx.send(true);

                // Strictly DWORD-aligned 16 KB notification buffer
                let mut buf = vec![0u32; 4096];
                let mut recent_emits: HashMap<String, Instant> = HashMap::new();

                while !stop_flag.load(Ordering::SeqCst) {
                    unsafe {
                        let _ = ResetEvent(io_event);
                    }
                    let mut overlapped = OVERLAPPED {
                        hEvent: io_event,
                        ..Default::default()
                    };
                    let filter = FILE_NOTIFY_CHANGE_FILE_NAME
                        | FILE_NOTIFY_CHANGE_LAST_WRITE
                        | FILE_NOTIFY_CHANGE_SIZE;

                    let read_res = unsafe {
                        ReadDirectoryChangesW(
                            dir_handle,
                            buf.as_mut_ptr() as *mut std::ffi::c_void,
                            (buf.len() * std::mem::size_of::<u32>()) as u32,
                            false,
                            filter,
                            None,
                            Some(&mut overlapped),
                            None,
                        )
                    };
                    if read_res.is_err() {
                        break;
                    }

                    let wait_handles = [io_event, stop_event];
                    let wait = unsafe { WaitForMultipleObjects(&wait_handles, false, INFINITE) };
                    if wait == WAIT_EVENT(WAIT_OBJECT_0.0 + 1) || stop_flag.load(Ordering::SeqCst) {
                        unsafe {
                            let _ = CancelIoEx(dir_handle, Some(&overlapped));
                        }
                        break;
                    }
                    if wait != WAIT_OBJECT_0 {
                        break;
                    }

                    let mut bytes_transferred = 0u32;
                    if unsafe {
                        GetOverlappedResult(dir_handle, &overlapped, &mut bytes_transferred, false)
                    }
                    .is_err()
                        || bytes_transferred == 0
                    {
                        continue;
                    }

                    let byte_slice = unsafe {
                        std::slice::from_raw_parts(
                            buf.as_ptr() as *const u8,
                            (bytes_transferred as usize).min(buf.len() * 4),
                        )
                    };

                    let mut candidates: Vec<PathBuf> = Vec::new();
                    let mut offset = 0usize;
                    while offset + std::mem::size_of::<FILE_NOTIFY_INFORMATION>() <= byte_slice.len()
                    {
                        let info = unsafe {
                            &*(byte_slice[offset..].as_ptr() as *const FILE_NOTIFY_INFORMATION)
                        };
                        let action = info.Action;
                        let name_bytes = info.FileNameLength as usize;
                        let name_u16_len = name_bytes / 2;
                        let name_ptr = info.FileName.as_ptr();
                        let header_to_name =
                            (name_ptr as usize).saturating_sub(byte_slice.as_ptr() as usize);
                        if header_to_name + name_bytes <= byte_slice.len()
                            && matches!(
                                action,
                                FILE_ACTION_ADDED
                                    | FILE_ACTION_RENAMED_NEW_NAME
                                    | FILE_ACTION_MODIFIED
                            )
                        {
                            let wide = unsafe { std::slice::from_raw_parts(name_ptr, name_u16_len) };
                            let rel = String::from_utf16_lossy(wide);
                            if !is_ignored_download_name(&rel) {
                                candidates.push(dir.join(&rel));
                            }
                        }
                        if info.NextEntryOffset == 0 {
                            break;
                        }
                        offset = offset.saturating_add(info.NextEntryOffset as usize);
                    }

                    if candidates.is_empty() {
                        continue;
                    }

                    // Brief settle delay so browser flush/rename completes cleanly
                    std::thread::sleep(Duration::from_millis(320));
                    if stop_flag.load(Ordering::SeqCst) {
                        break;
                    }

                    let now = Instant::now();
                    recent_emits.retain(|_, ts| now.duration_since(*ts) < Duration::from_secs(12));

                    for path in candidates {
                        let key = path.to_string_lossy().to_ascii_lowercase();
                        if recent_emits.contains_key(&key) {
                            continue;
                        }
                        if let Some(payload) = build_download_payload(&path) {
                            recent_emits.insert(key, now);
                            let _ = app.emit("dock:download-completed", payload);
                        }
                    }
                }

                if let Ok(mut g) = stop_slot.lock() {
                    *g = None;
                }
                unsafe {
                    let _ = CloseHandle(stop_event);
                    let _ = CloseHandle(io_event);
                    let _ = CloseHandle(dir_handle);
                }
            });

            let ok = ready_rx
                .recv_timeout(Duration::from_millis(800))
                .unwrap_or(false);
            self.running = ok;
            ok
        }

        pub fn stop(&mut self) {
            self.stop_flag.store(true, Ordering::SeqCst);
            if let Ok(g) = self.stop_event_raw.lock() {
                if let Some(raw) = *g {
                    unsafe {
                        let _ = SetEvent(HANDLE(raw as *mut std::ffi::c_void));
                    }
                }
            }
            self.running = false;
        }
    }

    impl Drop for DownloadWatcherManager {
        fn drop(&mut self) {
            self.stop();
        }
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub struct DownloadWatcherManager;
    impl DownloadWatcherManager {
        pub fn new() -> Self {
            Self
        }
        pub fn start(&mut self, _app: AppHandle) -> bool {
            false
        }
        pub fn stop(&mut self) {}
    }
}

pub use platform::DownloadWatcherManager;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn temp_browser_artifacts_are_ignored_and_final_files_pass() {
        assert!(is_ignored_download_name("video.mp4.crdownload"));
        assert!(is_ignored_download_name("archive.zip.part"));
        assert!(is_ignored_download_name("Unconfirmed 12345.crdownload"));
        assert!(is_ignored_download_name("~$report.docx"));
        assert!(is_ignored_download_name("desktop.ini"));
        assert!(is_ignored_download_name("Thumbs.db"));
        assert!(is_ignored_download_name("file.tmp"));
        assert!(!is_ignored_download_name("Lume-Dock-Setup.exe"));
        assert!(!is_ignored_download_name("screenshot-2026.png"));
        assert!(!is_ignored_download_name("季度汇报.pdf"));
    }

    #[test]
    fn image_extension_detection_and_payload_builder_work() {
        assert!(is_previewable_image_ext("png"));
        assert!(is_previewable_image_ext(".JPG"));
        assert!(is_previewable_image_ext("webp"));
        assert!(!is_previewable_image_ext("pdf"));
        assert!(!is_previewable_image_ext("exe"));

        let tmp = std::env::temp_dir().join(format!(
            "lume-dl-test-{}.txt",
            std::process::id()
        ));
        std::fs::write(&tmp, b"hello lume downloads").unwrap();
        let payload = build_download_payload(&tmp).expect("should build payload for real file");
        assert_eq!(payload.ext, "txt");
        assert_eq!(payload.size_bytes, 20);
        assert!(!payload.is_image);
        assert!(payload.preview_data_url.is_none());
        let _ = std::fs::remove_file(&tmp);
    }
}
