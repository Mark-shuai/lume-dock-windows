//! Zero-injection Jump List / Recent Documents resolver for Dock right-click menus.
//!
//! Scans `%APPDATA%\Microsoft\Windows\Recent\*.lnk` with short-lived caching and matches
//! recent files/folders to the clicked application via known suite rules and Win32
//! `AssocQueryStringW(ASSOCSTR_EXECUTABLE)`.

use serde::Serialize;
use std::path::Path;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RecentDocEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

/// Pure matcher deciding whether a recent file/folder belongs to `app_exe_basename`.
pub fn match_recent_doc_for_app(
    app_exe_basename: &str,
    doc_path: &str,
    is_dir: bool,
    assoc_exe_basename: Option<&str>,
) -> bool {
    let app = app_exe_basename.trim().to_ascii_lowercase();
    if app.is_empty() {
        return false;
    }
    if app == "explorer.exe" {
        return is_dir;
    }
    let ext = Path::new(doc_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    // Code editors & IDEs accept recent folders as well as source/text/config files.
    if matches!(
        app.as_str(),
        "code.exe"
            | "code - insiders.exe"
            | "cursor.exe"
            | "windsurf.exe"
            | "zed.exe"
            | "trae.exe"
            | "sublime_text.exe"
            | "devenv.exe"
            | "idea64.exe"
            | "pycharm64.exe"
            | "webstorm64.exe"
            | "goland64.exe"
            | "rustrover64.exe"
            | "clion64.exe"
            | "fleet.exe"
    ) {
        if is_dir {
            return true;
        }
        if matches!(
            ext.as_str(),
            "rs" | "ts"
                | "tsx"
                | "js"
                | "jsx"
                | "mjs"
                | "cjs"
                | "py"
                | "go"
                | "java"
                | "kt"
                | "c"
                | "h"
                | "cpp"
                | "hpp"
                | "cs"
                | "vue"
                | "svelte"
                | "html"
                | "css"
                | "scss"
                | "json"
                | "toml"
                | "yaml"
                | "yml"
                | "md"
                | "txt"
                | "sql"
                | "sh"
                | "ps1"
                | "xml"
                | "ini"
                | "sln"
                | "csproj"
                | "code-workspace"
        ) {
            return true;
        }
    }

    if is_dir {
        return false;
    }

    // Match Windows file association directly when available.
    if let Some(assoc) = assoc_exe_basename {
        let assoc_low = assoc.trim().to_ascii_lowercase();
        if !assoc_low.is_empty() && assoc_low == app {
            return true;
        }
    }

    // Office, creative, media & reader suite fallbacks (covers wrappers like ksolaunch.exe).
    match app.as_str() {
        "winword.exe" => matches!(ext.as_str(), "doc" | "docx" | "rtf" | "odt" | "wps"),
        "excel.exe" | "et.exe" => matches!(ext.as_str(), "xls" | "xlsx" | "xlsm" | "csv" | "et"),
        "powerpnt.exe" | "wpp.exe" => matches!(ext.as_str(), "ppt" | "pptx" | "ppsx" | "dps"),
        "wps.exe" | "ksolaunch.exe" => matches!(
            ext.as_str(),
            "doc" | "docx" | "wps" | "xls" | "xlsx" | "csv" | "et" | "ppt" | "pptx" | "dps" | "pdf"
        ),
        "notepad.exe" | "notepad++.exe" => {
            matches!(ext.as_str(), "txt" | "md" | "log" | "json" | "ini" | "cfg" | "xml" | "csv" | "yaml" | "yml")
        }
        "photoshop.exe" => matches!(ext.as_str(), "psd" | "psb" | "png" | "jpg" | "jpeg" | "webp" | "tif" | "tiff"),
        "illustrator.exe" => matches!(ext.as_str(), "ai" | "svg" | "eps" | "pdf"),
        "acrobat.exe" | "acrord32.exe" | "foxitpdfreader.exe" | "sumatrapdf.exe" => {
            matches!(ext.as_str(), "pdf" | "epub" | "xps")
        }
        "potplayermini64.exe" | "potplayermini.exe" | "vlc.exe" | "mpv.exe" => {
            matches!(ext.as_str(), "mp4" | "mkv" | "avi" | "mov" | "webm" | "flv" | "mp3" | "flac" | "wav")
        }
        _ => false,
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::collections::{HashMap, HashSet};
    use std::fs;
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant, SystemTime};
    use windows::core::{HSTRING, PCWSTR, PWSTR};
    use windows::Win32::UI::Shell::{AssocQueryStringW, ASSOCF_NONE, ASSOCSTR_EXECUTABLE};

    struct RecentCache {
        created: Instant,
        entries: Vec<(String, String, bool)>, // (name, target_path, is_dir)
    }

    static RECENT_CACHE: OnceLock<Mutex<Option<RecentCache>>> = OnceLock::new();
    static ASSOC_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

    fn query_assoc_exe_basename(ext_with_dot: &str) -> Option<String> {
        let key = ext_with_dot.to_ascii_lowercase();
        let cache = ASSOC_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(g) = cache.lock() {
            if let Some(cached) = g.get(&key) {
                return cached.clone();
            }
        }
        let resolved = unsafe {
            let ext_h = HSTRING::from(&key);
            let mut pcch = 0u32;
            let _ = AssocQueryStringW(
                ASSOCF_NONE,
                ASSOCSTR_EXECUTABLE,
                PCWSTR(ext_h.as_ptr()),
                PCWSTR::null(),
                PWSTR::null(),
                &mut pcch,
            );
            if pcch == 0 || pcch > 2048 {
                None
            } else {
                let mut buf = vec![0u16; pcch as usize];
                if AssocQueryStringW(
                    ASSOCF_NONE,
                    ASSOCSTR_EXECUTABLE,
                    PCWSTR(ext_h.as_ptr()),
                    PCWSTR::null(),
                    PWSTR(buf.as_mut_ptr()),
                    &mut pcch,
                )
                .is_ok()
                {
                    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
                    let path = String::from_utf16_lossy(&buf[..len]);
                    let exe_key = crate::win_windows::executable_key(&path);
                    exe_key
                        .rsplit('\\')
                        .next()
                        .filter(|s| s.ends_with(".exe"))
                        .map(|s| s.to_string())
                } else {
                    None
                }
            }
        };
        if let Ok(mut g) = cache.lock() {
            if g.len() >= 128 {
                g.clear();
            }
            g.insert(key, resolved.clone());
        }
        resolved
    }

    fn scan_recent_shortcuts() -> Vec<(String, String, bool)> {
        let cache = RECENT_CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(g) = cache.lock() {
            if let Some(c) = g.as_ref() {
                if c.created.elapsed() < Duration::from_secs(8) {
                    return c.entries.clone();
                }
            }
        }
        let Ok(appdata) = std::env::var("APPDATA") else {
            return Vec::new();
        };
        let recent_dir = Path::new(&appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Recent");
        let Ok(rd) = fs::read_dir(&recent_dir) else {
            return Vec::new();
        };
        let mut lnks: Vec<(SystemTime, std::path::PathBuf)> = Vec::new();
        for entry in rd.flatten() {
            let path = entry.path();
            let is_lnk = path
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("lnk"))
                .unwrap_or(false);
            if !is_lnk {
                continue;
            }
            let mtime = entry
                .metadata()
                .and_then(|m| m.modified())
                .unwrap_or(SystemTime::UNIX_EPOCH);
            lnks.push((mtime, path));
        }
        lnks.sort_by(|a, b| b.0.cmp(&a.0));

        let mut out = Vec::new();
        let mut seen = HashSet::new();
        for (_, lnk_path) in lnks.into_iter().take(80) {
            let Some((target, _, _)) =
                crate::win_windows::resolve_lnk_details(&lnk_path.to_string_lossy())
            else {
                continue;
            };
            let trimmed = target.trim();
            if trimmed.is_empty() {
                continue;
            }
            let lower = trimmed.to_ascii_lowercase();
            if lower.ends_with(".exe")
                || lower.ends_with(".lnk")
                || !seen.insert(lower)
            {
                continue;
            }
            let p = Path::new(trimmed);
            let Ok(meta) = fs::metadata(p) else {
                continue;
            };
            let is_dir = meta.is_dir();
            let name = p
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| trimmed.to_string());
            if !name.trim().is_empty() {
                out.push((name, trimmed.to_string(), is_dir));
            }
            if out.len() >= 48 {
                break;
            }
        }
        if let Ok(mut g) = cache.lock() {
            *g = Some(RecentCache {
                created: Instant::now(),
                entries: out.clone(),
            });
        }
        out
    }

    pub fn query_recent_docs_for_target(app_target: &str, max_items: usize) -> Vec<RecentDocEntry> {
        let trimmed = app_target.trim();
        if trimmed.is_empty() || max_items == 0 {
            return Vec::new();
        }
        let exe_key = if trimmed.to_ascii_lowercase().ends_with(".lnk") {
            crate::win_windows::resolve_lnk_details(trimmed)
                .map(|(t, _, _)| crate::win_windows::executable_key(&t))
                .unwrap_or_default()
        } else {
            crate::win_windows::executable_key(trimmed)
        };
        let app_base = exe_key.rsplit('\\').next().unwrap_or("");
        if app_base.is_empty() || !app_base.ends_with(".exe") {
            return Vec::new();
        }
        let recent = scan_recent_shortcuts();
        let mut matched = Vec::new();
        for (name, path, is_dir) in recent {
            let assoc = if !is_dir {
                Path::new(&path)
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| format!(".{e}"))
                    .and_then(|ext| query_assoc_exe_basename(&ext))
            } else {
                None
            };
            if match_recent_doc_for_app(app_base, &path, is_dir, assoc.as_deref()) {
                matched.push(RecentDocEntry { name, path, is_dir });
                if matched.len() >= max_items {
                    break;
                }
            }
        }
        matched
    }
}

#[cfg(windows)]
pub use platform::query_recent_docs_for_target;

#[cfg(not(windows))]
pub fn query_recent_docs_for_target(_app_target: &str, _max_items: usize) -> Vec<RecentDocEntry> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recent_doc_matcher_routes_explorer_ides_office_and_custom_assocs() {
        assert!(match_recent_doc_for_app("explorer.exe", "D:\\Projects\\Lume", true, None));
        assert!(!match_recent_doc_for_app("explorer.exe", "D:\\Notes\\a.txt", false, None));

        assert!(match_recent_doc_for_app("Code.exe", "D:\\Projects\\Lume", true, None));
        assert!(match_recent_doc_for_app("Cursor.exe", "D:\\Projects\\main.rs", false, None));
        assert!(!match_recent_doc_for_app("Code.exe", "D:\\Movies\\demo.mp4", false, None));

        assert!(match_recent_doc_for_app("ksolaunch.exe", "C:\\Docs\\report.docx", false, None));
        assert!(match_recent_doc_for_app("WINWORD.EXE", "C:\\Docs\\report.docx", false, None));
        assert!(!match_recent_doc_for_app("WINWORD.EXE", "C:\\Docs\\sheet.xlsx", false, None));

        // Arbitrary user association via AssocQueryStringW
        assert!(match_recent_doc_for_app("Typora.exe", "C:\\Notes\\todo.md", false, Some("typora.exe")));
        assert!(!match_recent_doc_for_app("Typora.exe", "C:\\Notes\\todo.md", false, Some("notepad.exe")));
    }
}
