use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderStackOptions {
    pub sort: Option<String>,
    pub limit: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderStackEntry {
    pub name: String,
    pub path: String,
    pub is_directory: bool,
    pub is_dir: bool,
    pub kind: String,
    pub ext: String,
    pub size: u64,
    pub mtime_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderStackResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub not_directory: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub folder: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub sort: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub total: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub truncated: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub items: Option<Vec<FolderStackEntry>>,
}

fn is_noise_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.starts_with('.')
        || lower == "desktop.ini"
        || lower == "thumbs.db"
        || lower.starts_with("~$")
}

fn classify_kind(ext: &str, is_dir: bool) -> &'static str {
    if is_dir {
        return "folder";
    }
    match ext {
        ".png" | ".jpg" | ".jpeg" | ".webp" | ".gif" | ".svg" | ".bmp" | ".heic" | ".ico" => {
            "image"
        }
        ".pdf" => "pdf",
        ".zip" | ".7z" | ".rar" | ".tar" | ".gz" | ".xz" => "archive",
        ".mp3" | ".wav" | ".flac" | ".m4a" | ".ogg" | ".aac" => "audio",
        ".mp4" | ".mkv" | ".mov" | ".avi" | ".webm" => "video",
        ".js" | ".ts" | ".jsx" | ".tsx" | ".json" | ".html" | ".css" | ".py" | ".ps1" | ".sh"
        | ".md" | ".yml" | ".yaml" | ".c" | ".cpp" | ".go" | ".rs" | ".java" => "code",
        ".doc" | ".docx" | ".xls" | ".xlsx" | ".ppt" | ".pptx" | ".txt" | ".rtf" | ".csv" => {
            "doc"
        }
        ".exe" | ".msi" | ".lnk" | ".appref-ms" => "app",
        _ => "file",
    }
}

pub fn list_folder_stack(target: &str, options: Option<FolderStackOptions>) -> FolderStackResult {
    let trimmed = target.trim();
    if trimmed.is_empty() {
        return FolderStackResult {
            ok: false,
            not_directory: Some(true),
            message: Some("未指定文件夹路径".to_string()),
            path: None,
            folder: None,
            name: None,
            sort: None,
            total: None,
            truncated: None,
            items: None,
        };
    }
    let path = Path::new(trimmed);
    let meta = match fs::metadata(path) {
        Ok(m) if m.is_dir() => m,
        _ => {
            return FolderStackResult {
                ok: false,
                not_directory: Some(true),
                message: Some("不是有效的本地文件夹".to_string()),
                path: None,
                folder: None,
                name: None,
                sort: None,
                total: None,
                truncated: None,
                items: None,
            };
        }
    };
    let _ = meta;

    let sort_mode = options
        .as_ref()
        .and_then(|o| o.sort.as_deref())
        .filter(|s| *s == "name" || *s == "recent")
        .unwrap_or("recent")
        .to_string();
    let limit = options
        .as_ref()
        .and_then(|o| o.limit)
        .unwrap_or(48)
        .clamp(1, 200);

    let read_dir = match fs::read_dir(path) {
        Ok(rd) => rd,
        Err(err) => {
            return FolderStackResult {
                ok: false,
                not_directory: Some(false),
                message: Some(format!("无法读取文件夹：{err}")),
                path: None,
                folder: None,
                name: None,
                sort: None,
                total: None,
                truncated: None,
                items: None,
            };
        }
    };

    let mut entries = Vec::new();
    for item in read_dir.flatten() {
        let name = item.file_name().to_string_lossy().to_string();
        if is_noise_name(&name) {
            continue;
        }
        let item_path = item.path();
        let meta = match fs::metadata(&item_path) {
            Ok(m) => m,
            Err(_) => continue,
        };
        let is_dir = meta.is_dir();
        let ext = if is_dir {
            String::new()
        } else {
            item_path
                .extension()
                .map(|e| format!(".{}", e.to_string_lossy().to_ascii_lowercase()))
                .unwrap_or_default()
        };
        let kind = classify_kind(&ext, is_dir).to_string();
        let mtime_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        entries.push(FolderStackEntry {
            name,
            path: item_path.to_string_lossy().to_string(),
            is_directory: is_dir,
            is_dir,
            kind,
            ext,
            size: if is_dir { 0 } else { meta.len() },
            mtime_ms,
        });
    }

    if sort_mode == "name" {
        entries.sort_by(|a, b| {
            b.is_dir
                .cmp(&a.is_dir)
                .then_with(|| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()))
        });
    } else {
        entries.sort_by(|a, b| {
            b.mtime_ms
                .cmp(&a.mtime_ms)
                .then_with(|| b.is_dir.cmp(&a.is_dir))
                .then_with(|| a.name.to_ascii_lowercase().cmp(&b.name.to_ascii_lowercase()))
        });
    }

    let total = entries.len();
    let truncated = total > limit;
    entries.truncate(limit);
    let folder_name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| trimmed.to_string());

    FolderStackResult {
        ok: true,
        not_directory: None,
        message: None,
        path: Some(trimmed.to_string()),
        folder: Some(trimmed.to_string()),
        name: Some(folder_name),
        sort: Some(sort_mode),
        total: Some(total),
        truncated: Some(truncated),
        items: Some(entries),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn list_folder_stack_filters_noise_and_sorts() {
        let dir = std::env::temp_dir().join(format!("lume-stack-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("SubFolder")).unwrap();
        fs::write(dir.join("desktop.ini"), "noise").unwrap();
        fs::write(dir.join(".hidden"), "noise").unwrap();
        fs::write(dir.join("notes.txt"), "hello").unwrap();
        fs::write(dir.join("readme.md"), "# hi").unwrap();

        let res = list_folder_stack(
            &dir.to_string_lossy(),
            Some(FolderStackOptions {
                sort: Some("name".into()),
                limit: Some(10),
            }),
        );
        assert!(res.ok);
        assert_eq!(res.path.as_deref(), Some(dir.to_string_lossy().as_ref()));
        let items = res.items.as_ref().unwrap();
        assert_eq!(items.len(), 3);
        assert_eq!(items[0].name, "SubFolder");
        assert!(items[0].is_directory && items[0].is_dir);
        assert_eq!(items[0].kind, "folder");
        assert_eq!(items[1].name, "notes.txt");
        assert!(!items[1].is_directory && !items[1].is_dir);
        assert_eq!(items[1].ext, ".txt");
        assert_eq!(items[1].kind, "doc");
        assert_eq!(items[2].name, "readme.md");
        assert_eq!(items[2].kind, "code");

        // Verify JSON contract matches frontend expectations (`isDirectory`, `kind`, `path`)
        let json = serde_json::to_value(&res).unwrap();
        assert_eq!(json["items"][0]["isDirectory"], true);
        assert_eq!(json["items"][0]["isDir"], true);
        assert_eq!(json["items"][0]["kind"], "folder");
        assert_eq!(json["items"][1]["isDirectory"], false);
        assert_eq!(json["items"][1]["kind"], "doc");

        let _ = fs::remove_dir_all(&dir);
        let missing = list_folder_stack(&dir.to_string_lossy(), None);
        assert!(!missing.ok);
        assert_eq!(missing.not_directory, Some(true));
    }
}
