//! Lightweight on-demand local file search for Launcher (Desktop / Documents / Downloads).
//! Zero background indexing daemon, zero database on disk, bounded depth & count, short RAM TTL.

use serde::Serialize;
use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, UNIX_EPOCH};

const CACHE_TTL: Duration = Duration::from_secs(45);
const MAX_DEPTH: usize = 2;
const MAX_PER_ROOT: usize = 400;
const MAX_TOTAL: usize = 1500;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchEntry {
    pub name: String,
    pub path: String,
    pub folder_label: String,
    pub ext: String,
    pub is_dir: bool,
    pub modified_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchResult {
    pub items: Vec<FileSearchEntry>,
    pub indexed: usize,
}

fn is_noise_name(name: &str, is_dir: bool) -> bool {
    let lower = name.trim().to_ascii_lowercase();
    if lower.is_empty() || lower.starts_with('.') || lower.starts_with("~$") {
        return true;
    }
    if is_dir {
        return matches!(
            lower.as_str(),
            "node_modules"
                | "target"
                | "__pycache__"
                | ".git"
                | "dist"
                | "build"
                | "venv"
                | ".venv"
                | "$recycle.bin"
        );
    }
    matches!(lower.as_str(), "desktop.ini" | "thumbs.db" | "icon\r")
        || lower.ends_with(".tmp")
        || lower.ends_with(".crdownload")
        || lower.ends_with(".part")
        || lower.ends_with(".lnk")
}

pub fn scan_roots_limited(
    roots: &[(String, PathBuf)],
    max_depth: usize,
    max_per_root: usize,
    max_total: usize,
) -> Vec<FileSearchEntry> {
    let mut out = Vec::new();
    for (label, root) in roots {
        if out.len() >= max_total || !root.is_dir() {
            continue;
        }
        let mut count_for_root = 0usize;
        let mut queue: VecDeque<(PathBuf, usize)> = VecDeque::new();
        queue.push_back((root.clone(), 0));

        while let Some((dir, depth)) = queue.pop_front() {
            if out.len() >= max_total || count_for_root >= max_per_root {
                break;
            }
            let Ok(read_dir) = std::fs::read_dir(&dir) else {
                continue;
            };
            for entry in read_dir.flatten() {
                if out.len() >= max_total || count_for_root >= max_per_root {
                    break;
                }
                let path = entry.path();
                let Ok(meta) = entry.metadata() else {
                    continue;
                };
                let is_dir = meta.is_dir();
                let name = entry.file_name().to_string_lossy().to_string();
                if is_noise_name(&name, is_dir) {
                    continue;
                }
                let modified_ms = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as u64)
                    .unwrap_or(0);
                let ext = if is_dir {
                    String::new()
                } else {
                    path.extension()
                        .and_then(|s| s.to_str())
                        .map(|s| s.to_ascii_lowercase())
                        .unwrap_or_default()
                };
                out.push(FileSearchEntry {
                    name,
                    path: path.to_string_lossy().to_string(),
                    folder_label: label.clone(),
                    ext,
                    is_dir,
                    modified_ms,
                });
                count_for_root += 1;
                if is_dir && depth < max_depth {
                    queue.push_back((path, depth + 1));
                }
            }
        }
    }
    out
}

pub fn rank_entries(entries: &[FileSearchEntry], query: &str, limit: usize) -> Vec<FileSearchEntry> {
    let cap = limit.clamp(1, 20);
    let tokens: Vec<String> = query
        .trim()
        .to_lowercase()
        .split_whitespace()
        .filter(|t| !t.is_empty())
        .map(|s| s.to_string())
        .collect();

    if tokens.is_empty() {
        let mut recent: Vec<&FileSearchEntry> = entries.iter().filter(|e| !e.is_dir).collect();
        recent.sort_by(|a, b| b.modified_ms.cmp(&a.modified_ms));
        return recent.into_iter().take(cap).cloned().collect();
    }

    let mut scored: Vec<(u64, &FileSearchEntry)> = Vec::new();
    for entry in entries {
        let name_lower = entry.name.to_lowercase();
        let stem_lower = Path::new(&entry.name)
            .file_stem()
            .and_then(|s| s.to_str())
            .map(|s| s.to_lowercase())
            .unwrap_or_else(|| name_lower.clone());
        let folder_lower = entry.folder_label.to_lowercase();

        let mut total_score = 0u64;
        let mut matched_all = true;
        for tok in &tokens {
            if stem_lower == *tok || name_lower == *tok {
                total_score += 1200;
            } else if name_lower.starts_with(tok) {
                total_score += 900;
            } else if name_lower.contains(tok) {
                total_score += 500;
            } else if !entry.ext.is_empty() && entry.ext == *tok {
                total_score += 360;
            } else if folder_lower.contains(tok) {
                total_score += 200;
            } else {
                matched_all = false;
                break;
            }
        }
        if !matched_all {
            continue;
        }
        // Files slightly outrank folders on equal match; newer mtime breaks ties gently.
        let file_bonus = if entry.is_dir { 0 } else { 40 };
        let recency = (entry.modified_ms / 86_400_000).min(30_000);
        scored.push(((total_score + file_bonus) * 100_000 + recency, entry));
    }

    scored.sort_by(|a, b| b.0.cmp(&a.0));
    scored.into_iter().take(cap).map(|(_, e)| e.clone()).collect()
}

fn default_user_roots() -> Vec<(String, PathBuf)> {
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from);
    let Some(base) = home else {
        return Vec::new();
    };
    [
        ("桌面", base.join("Desktop")),
        ("文档", base.join("Documents")),
        ("下载", base.join("Downloads")),
    ]
    .into_iter()
    .filter(|(_, p)| p.is_dir())
    .map(|(lbl, p)| (lbl.to_string(), p))
    .collect()
}

struct FileCache {
    updated_at: Option<Instant>,
    entries: Vec<FileSearchEntry>,
}

static FILE_CACHE: OnceLock<Mutex<FileCache>> = OnceLock::new();

fn cache_slot() -> &'static Mutex<FileCache> {
    FILE_CACHE.get_or_init(|| {
        Mutex::new(FileCache {
            updated_at: None,
            entries: Vec::new(),
        })
    })
}

pub fn search_local_files(query: &str, limit: usize, force_refresh: bool) -> FileSearchResult {
    let need_scan = if force_refresh {
        true
    } else if let Ok(g) = cache_slot().lock() {
        g.updated_at.map(|t| t.elapsed() >= CACHE_TTL).unwrap_or(true)
    } else {
        true
    };

    if need_scan {
        let roots = default_user_roots();
        let fresh = scan_roots_limited(&roots, MAX_DEPTH, MAX_PER_ROOT, MAX_TOTAL);
        if let Ok(mut g) = cache_slot().lock() {
            g.entries = fresh;
            g.updated_at = Some(Instant::now());
        }
    }

    if let Ok(g) = cache_slot().lock() {
        let items = rank_entries(&g.entries, query, limit);
        FileSearchResult {
            items,
            indexed: g.entries.len(),
        }
    } else {
        FileSearchResult {
            items: Vec::new(),
            indexed: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scans_bounded_depth_filters_noise_and_ranks_matches() {
        let root = std::env::temp_dir().join(format!("lume-file-search-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("Projects/Deep/TooDeep")).unwrap();
        std::fs::create_dir_all(root.join("node_modules/pkg")).unwrap();

        std::fs::write(root.join("报销单-2026.xlsx"), b"ok").unwrap();
        std::fs::write(root.join("~$报销单-2026.xlsx"), b"lock").unwrap();
        std::fs::write(root.join("desktop.ini"), b"ini").unwrap();
        std::fs::write(root.join("App.lnk"), b"lnk").unwrap();
        std::fs::write(root.join("Projects/lume-roadmap.md"), b"doc").unwrap();
        std::fs::write(root.join("Projects/Deep/TooDeep/hidden-deep.txt"), b"skip").unwrap();
        std::fs::write(root.join("node_modules/pkg/index.js"), b"skip").unwrap();

        let scanned = scan_roots_limited(&[("文档".into(), root.clone())], 1, 100, 200);
        let _ = std::fs::remove_dir_all(&root);

        assert!(scanned.iter().any(|e| e.name == "报销单-2026.xlsx"));
        assert!(scanned.iter().any(|e| e.name == "lume-roadmap.md"));
        assert!(!scanned.iter().any(|e| e.name.starts_with("~$")));
        assert!(!scanned.iter().any(|e| e.name == "desktop.ini"));
        assert!(!scanned.iter().any(|e| e.name == "App.lnk"));
        assert!(!scanned.iter().any(|e| e.name == "hidden-deep.txt"));
        assert!(!scanned.iter().any(|e| e.name == "index.js"));

        let hits = rank_entries(&scanned, "报销单", 5);
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].ext, "xlsx");

        let by_ext = rank_entries(&scanned, "roadmap md", 5);
        assert_eq!(by_ext.len(), 1);
        assert_eq!(by_ext[0].name, "lume-roadmap.md");
    }
}
