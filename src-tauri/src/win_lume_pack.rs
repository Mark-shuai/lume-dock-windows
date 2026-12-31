//! Pure-Rust icon-pack scanner (folder + ZIP), file ZIP packer, and `.lumepack` full theme
//! bundle serializer/deserializer (cross-platform, zero Win32 FFI, strict URI sanitization).

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IconPackTarget {
    pub id: String,
    pub name: String,
    pub target: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IconPackMatch {
    pub id: String,
    pub icon_data_url: String,
    pub file_name: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IconPackImportResult {
    pub ok: bool,
    pub matched: Vec<IconPackMatch>,
    pub scanned: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn normalize_icon_token(raw: &str) -> String {
    let trimmed = raw.trim();
    let base = trimmed
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or(trimmed);
    let stem = base
        .strip_suffix(".exe")
        .or_else(|| base.strip_suffix(".EXE"))
        .or_else(|| base.strip_suffix(".lnk"))
        .or_else(|| base.strip_suffix(".LNK"))
        .or_else(|| base.strip_suffix(".png"))
        .or_else(|| base.strip_suffix(".PNG"))
        .or_else(|| base.strip_suffix(".ico"))
        .or_else(|| base.strip_suffix(".ICO"))
        .or_else(|| base.strip_suffix(".jpg"))
        .or_else(|| base.strip_suffix(".JPG"))
        .or_else(|| base.strip_suffix(".jpeg"))
        .or_else(|| base.strip_suffix(".JPEG"))
        .or_else(|| base.strip_suffix(".bmp"))
        .or_else(|| base.strip_suffix(".BMP"))
        .unwrap_or(base);
    stem.chars()
        .filter(|c| c.is_alphanumeric() || !c.is_ascii())
        .flat_map(|c| c.to_lowercase())
        .collect()
}

fn app_icon_aliases(token: &str) -> &'static [&'static str] {
    match token {
        "wechat" | "weixin" | "微信" => &["wechat", "weixin", "微信"],
        "qq" | "tim" => &["qq", "tim"],
        "chrome" | "googlechrome" | "谷歌浏览器" | "谷歌" => &["chrome", "googlechrome", "谷歌浏览器"],
        "msedge" | "edge" | "microsoftedge" => &["msedge", "edge", "microsoftedge"],
        "code" | "vscode" | "visualstudiocode" => &["code", "vscode", "visualstudiocode"],
        "explorer" | "文件资源管理器" | "资源管理器" | "finder" => &["explorer", "finder", "文件资源管理器", "files"],
        "steam" => &["steam"],
        "cloudmusic" | "netease" | "网易云音乐" | "网易云" => &["cloudmusic", "netease", "网易云音乐", "music"],
        "qqmusic" | "qq音乐" => &["qqmusic", "qq音乐"],
        "feishu" | "lark" | "飞书" => &["feishu", "lark", "飞书"],
        "dingtalk" | "钉钉" => &["dingtalk", "钉钉"],
        "bilibili" | "b站" | "哔哩哔哩" => &["bilibili", "b站", "哔哩哔哩"],
        "firefox" | "火狐" | "火狐浏览器" => &["firefox", "火狐"],
        "spotify" => &["spotify"],
        "discord" => &["discord"],
        "telegram" => &["telegram"],
        "notion" => &["notion"],
        "obsidian" => &["obsidian"],
        "wt" | "windowsterminal" | "terminal" | "终端" => &["wt", "windowsterminal", "terminal", "终端"],
        "notepad" | "记事本" => &["notepad", "记事本"],
        "calc" | "calculator" | "计算器" => &["calc", "calculator", "计算器"],
        "photoshop" | "ps" => &["photoshop", "ps"],
        "premiere" | "pr" => &["premiere", "pr"],
        "blender" => &["blender"],
        _ => &[],
    }
}

fn build_target_tokens(name: &str, target: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut push = |tok: String| {
        if !tok.is_empty() && !out.contains(&tok) {
            out.push(tok);
        }
    };
    let n = normalize_icon_token(name);
    let t = normalize_icon_token(target);
    push(n.clone());
    push(t.clone());
    for seed in [n, t] {
        for &alias in app_icon_aliases(&seed) {
            push(alias.to_string());
        }
    }
    out
}

fn score_icon_match(file_stem: &str, target_tokens: &[String]) -> u32 {
    if file_stem.is_empty() {
        return 0;
    }
    let mut stem_variants = vec![file_stem.to_string()];
    for &alias in app_icon_aliases(file_stem) {
        if !stem_variants.iter().any(|v| v == alias) {
            stem_variants.push(alias.to_string());
        }
    }
    let mut best = 0u32;
    for sv in &stem_variants {
        for tk in target_tokens {
            if sv == tk {
                return 100;
            }
            let min_len = sv.chars().count().min(tk.chars().count());
            let has_non_ascii = sv.chars().any(|c| !c.is_ascii()) || tk.chars().any(|c| !c.is_ascii());
            if (min_len >= 3 || (has_non_ascii && min_len >= 2)) && (sv.contains(tk) || tk.contains(sv)) {
                best = best.max(70 + (min_len.min(20) as u32));
            }
        }
    }
    best
}

pub fn scan_icon_pack_folder(dir: &Path, targets: &[IconPackTarget]) -> IconPackImportResult {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("无法读取所选图标包文件夹".into()),
        };
    };
    let mut files: Vec<(String, String, String)> = Vec::new();
    for entry in entries.flatten() {
        if files.len() >= 200 {
            break;
        }
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !matches!(ext.as_str(), "png" | "ico" | "jpg" | "jpeg" | "bmp") {
            continue;
        }
        let file_name = path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        let stem = normalize_icon_token(&file_name);
        if stem.is_empty() {
            continue;
        }
        files.push((stem, file_name, path.to_string_lossy().to_string()));
    }

    let scanned = files.len();
    if scanned == 0 {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("文件夹中未找到 PNG/ICO/JPG 图标图片".into()),
        };
    }

    let mut matched = Vec::new();
    let mut decoded_cache: std::collections::HashMap<String, String> = std::collections::HashMap::new();
    let mut used_ids: HashSet<String> = HashSet::new();

    for item in targets {
        if item.id.trim().is_empty() || !used_ids.insert(item.id.clone()) {
            continue;
        }
        let tokens = build_target_tokens(&item.name, &item.target);
        if tokens.is_empty() {
            continue;
        }
        let mut best: Option<(u32, usize)> = None;
        for (idx, (stem, _, _)) in files.iter().enumerate() {
            let sc = score_icon_match(stem, &tokens);
            if sc > 0 && best.map(|(b, _)| sc > b).unwrap_or(true) {
                best = Some((sc, idx));
            }
        }
        if let Some((_, idx)) = best {
            let (_, ref fname, ref fpath) = files[idx];
            let data_url = if let Some(cached) = decoded_cache.get(fpath) {
                Some(cached.clone())
            } else if let Ok(encoded) = crate::win_icons::decode_custom_icon_file(fpath) {
                decoded_cache.insert(fpath.clone(), encoded.clone());
                Some(encoded)
            } else {
                None
            };
            if let Some(icon_data_url) = data_url {
                matched.push(IconPackMatch {
                    id: item.id.clone(),
                    icon_data_url,
                    file_name: fname.clone(),
                });
            }
        }
    }

    IconPackImportResult {
        ok: true,
        matched,
        scanned,
        canceled: None,
        message: None,
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackZipResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zip_path: Option<String>,
    pub count: usize,
    pub skipped: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn read_u16_le(buf: &[u8], off: usize) -> Option<u16> {
    let s = buf.get(off..off + 2)?;
    Some(u16::from_le_bytes([s[0], s[1]]))
}

fn read_u32_le(buf: &[u8], off: usize) -> Option<u32> {
    let s = buf.get(off..off + 4)?;
    Some(u32::from_le_bytes([s[0], s[1], s[2], s[3]]))
}

fn crc32_ieee(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &b in data {
        crc ^= b as u32;
        for _ in 0..8 {
            if (crc & 1) != 0 {
                crc = (crc >> 1) ^ 0xEDB8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

/// Scans a `.zip` icon pack in memory (Stored or Deflate entries), matches PNG/ICO/JPG/BMP icons
/// against pinned Dock targets using bilingual aliases, and normalizes matched icons to PNG data URLs.
pub fn scan_icon_pack_zip_bytes(
    zip_bytes: &[u8],
    targets: &[IconPackTarget],
) -> IconPackImportResult {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    if zip_bytes.len() < 22 || zip_bytes.len() > 40 * 1024 * 1024 {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("图标包 ZIP 文件无效或超过 40 MB 限制".into()),
        };
    }

    // Locate End of Central Directory (PK\x05\x06)
    let search_start = zip_bytes.len().saturating_sub(65_557);
    let mut eocd = None;
    let mut i = zip_bytes.len() - 22;
    loop {
        if zip_bytes.get(i..i + 4) == Some(b"PK\x05\x06") {
            eocd = Some(i);
            break;
        }
        if i == search_start {
            break;
        }
        i -= 1;
    }
    let Some(eocd_off) = eocd else {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("无法解析 ZIP 图标包目录结构".into()),
        };
    };

    let cd_size = read_u32_le(zip_bytes, eocd_off + 12).unwrap_or(0) as usize;
    let cd_off = read_u32_le(zip_bytes, eocd_off + 16).unwrap_or(0) as usize;
    if cd_off.saturating_add(cd_size) > zip_bytes.len() {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("ZIP 图标包索引损坏".into()),
        };
    }

    struct ZipEntry {
        stem: String,
        file_name: String,
        method: u16,
        comp_size: usize,
        uncomp_size: usize,
        local_off: usize,
    }

    let mut entries: Vec<ZipEntry> = Vec::new();
    let mut pos = cd_off;
    let cd_end = cd_off + cd_size;
    while pos + 46 <= cd_end && entries.len() < 240 {
        if zip_bytes.get(pos..pos + 4) != Some(b"PK\x01\x02") {
            break;
        }
        let method = read_u16_le(zip_bytes, pos + 10).unwrap_or(99);
        let comp_size = read_u32_le(zip_bytes, pos + 20).unwrap_or(0) as usize;
        let uncomp_size = read_u32_le(zip_bytes, pos + 24).unwrap_or(0) as usize;
        let name_len = read_u16_le(zip_bytes, pos + 28).unwrap_or(0) as usize;
        let extra_len = read_u16_le(zip_bytes, pos + 30).unwrap_or(0) as usize;
        let comment_len = read_u16_le(zip_bytes, pos + 32).unwrap_or(0) as usize;
        let local_off = read_u32_le(zip_bytes, pos + 42).unwrap_or(0) as usize;
        let next_pos = pos + 46 + name_len + extra_len + comment_len;
        if next_pos > cd_end {
            break;
        }
        let raw_name = String::from_utf8_lossy(&zip_bytes[pos + 46..pos + 46 + name_len]);
        pos = next_pos;

        if raw_name.ends_with('/') || raw_name.starts_with("__MACOSX/") || raw_name.contains("/__MACOSX/") {
            continue;
        }
        let file_name = raw_name
            .rsplit(|c| c == '/' || c == '\\')
            .next()
            .unwrap_or("")
            .to_string();
        if file_name.is_empty() || file_name.starts_with('.') {
            continue;
        }
        let ext = Path::new(&file_name)
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !matches!(ext.as_str(), "png" | "ico" | "jpg" | "jpeg" | "bmp") {
            continue;
        }
        if (method != 0 && method != 8) || uncomp_size == 0 || uncomp_size > 8 * 1024 * 1024 {
            continue;
        }
        let stem = normalize_icon_token(&file_name);
        if stem.is_empty() {
            continue;
        }
        entries.push(ZipEntry {
            stem,
            file_name,
            method,
            comp_size,
            uncomp_size,
            local_off,
        });
    }

    let scanned = entries.len();
    if scanned == 0 {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("ZIP 图标包中未找到可用的 PNG/ICO/JPG 图标图片".into()),
        };
    }

    let extract_entry = |entry: &ZipEntry| -> Option<Vec<u8>> {
        if entry.local_off + 30 > zip_bytes.len() {
            return None;
        }
        if zip_bytes.get(entry.local_off..entry.local_off + 4) != Some(b"PK\x03\x04") {
            return None;
        }
        let l_name_len = read_u16_le(zip_bytes, entry.local_off + 26)? as usize;
        let l_extra_len = read_u16_le(zip_bytes, entry.local_off + 28)? as usize;
        let data_start = entry.local_off + 30 + l_name_len + l_extra_len;
        let data_end = data_start.checked_add(entry.comp_size)?;
        let slice = zip_bytes.get(data_start..data_end)?;
        if entry.method == 0 {
            Some(slice.to_vec())
        } else {
            let dec = DeflateDecoder::new(slice);
            let mut out = Vec::with_capacity(entry.uncomp_size.min(8 * 1024 * 1024));
            dec.take((8 * 1024 * 1024 + 1) as u64).read_to_end(&mut out).ok()?;
            if out.len() <= 8 * 1024 * 1024 { Some(out) } else { None }
        }
    };

    let mut matched = Vec::new();
    let mut decoded_cache: std::collections::HashMap<usize, String> = std::collections::HashMap::new();
    let mut used_ids: HashSet<String> = HashSet::new();

    for item in targets {
        if item.id.trim().is_empty() || !used_ids.insert(item.id.clone()) {
            continue;
        }
        let tokens = build_target_tokens(&item.name, &item.target);
        if tokens.is_empty() {
            continue;
        }
        let mut best: Option<(u32, usize)> = None;
        for (idx, entry) in entries.iter().enumerate() {
            let sc = score_icon_match(&entry.stem, &tokens);
            if sc > 0 && best.map(|(b, _)| sc > b).unwrap_or(true) {
                best = Some((sc, idx));
            }
        }
        if let Some((_, idx)) = best {
            let data_url = if let Some(cached) = decoded_cache.get(&idx) {
                Some(cached.clone())
            } else if let Some(raw_bytes) = extract_entry(&entries[idx]) {
                if let Ok(encoded) = crate::win_icons::decode_custom_icon_bytes(&raw_bytes) {
                    decoded_cache.insert(idx, encoded.clone());
                    Some(encoded)
                } else {
                    None
                }
            } else {
                None
            };
            if let Some(icon_data_url) = data_url {
                matched.push(IconPackMatch {
                    id: item.id.clone(),
                    icon_data_url,
                    file_name: entries[idx].file_name.clone(),
                });
            }
        }
    }

    IconPackImportResult {
        ok: true,
        matched,
        scanned,
        canceled: None,
        message: None,
    }
}

pub fn scan_icon_pack_zip(zip_path: &Path, targets: &[IconPackTarget]) -> IconPackImportResult {
    let Ok(bytes) = std::fs::read(zip_path) else {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("无法读取所选 ZIP 图标包".into()),
        };
    };
    scan_icon_pack_zip_bytes(&bytes, targets)
}

/// Packs up to 32 existing local files from the Dock Drop Shelf into a standard Deflate `.zip`
/// archive inside `dest_dir` using zero external binaries or shell scripts.
pub fn pack_files_to_zip(paths: &[String], dest_dir: &Path) -> PackZipResult {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write;
    use std::time::{SystemTime, UNIX_EPOCH};

    let mut archive: Vec<u8> = Vec::new();
    let mut central: Vec<u8> = Vec::new();
    let mut used_names: HashSet<String> = HashSet::new();
    let mut count = 0usize;
    let mut skipped = 0usize;

    for raw in paths.iter().take(32) {
        let p = Path::new(raw.trim());
        let Ok(meta) = std::fs::metadata(p) else {
            skipped += 1;
            continue;
        };
        if !meta.is_file() || meta.len() > 50 * 1024 * 1024 {
            skipped += 1;
            continue;
        }
        let Ok(data) = std::fs::read(p) else {
            skipped += 1;
            continue;
        };
        let base = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("file")
            .replace(['/', '\\', '\0'], "_");
        let mut entry_name = base.clone();
        let mut suffix = 2u32;
        while !used_names.insert(entry_name.to_ascii_lowercase()) {
            entry_name = format!("{suffix}_{base}");
            suffix += 1;
        }
        let crc = crc32_ieee(&data);
        let mut enc = DeflateEncoder::new(Vec::new(), Compression::fast());
        let compressed = if enc.write_all(&data).is_ok() {
            enc.finish().ok()
        } else {
            None
        };
        let (method, payload): (u16, &[u8]) = match &compressed {
            Some(c) if c.len() < data.len() => (8, c.as_slice()),
            _ => (0, data.as_slice()),
        };
        let local_off = archive.len() as u32;
        let name_bytes = entry_name.as_bytes();
        // Local file header
        archive.extend_from_slice(b"PK\x03\x04");
        archive.extend_from_slice(&20u16.to_le_bytes()); // version needed
        archive.extend_from_slice(&0x0800u16.to_le_bytes()); // UTF-8 flag
        archive.extend_from_slice(&method.to_le_bytes());
        archive.extend_from_slice(&0u16.to_le_bytes()); // mod time
        archive.extend_from_slice(&0u16.to_le_bytes()); // mod date
        archive.extend_from_slice(&crc.to_le_bytes());
        archive.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        archive.extend_from_slice(&(data.len() as u32).to_le_bytes());
        archive.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        archive.extend_from_slice(&0u16.to_le_bytes());
        archive.extend_from_slice(name_bytes);
        archive.extend_from_slice(payload);

        // Central directory header
        central.extend_from_slice(b"PK\x01\x02");
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&0x0800u16.to_le_bytes());
        central.extend_from_slice(&method.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&crc.to_le_bytes());
        central.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        central.extend_from_slice(&(data.len() as u32).to_le_bytes());
        central.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u32.to_le_bytes());
        central.extend_from_slice(&local_off.to_le_bytes());
        central.extend_from_slice(name_bytes);
        count += 1;
    }

    if count == 0 {
        return PackZipResult {
            ok: false,
            zip_path: None,
            count: 0,
            skipped,
            message: Some("暂存架中没有可打包的本地文件（不支持文件夹或超过 50 MB 的单文件）".into()),
        };
    }

    let cd_off = archive.len() as u32;
    let cd_size = central.len() as u32;
    archive.extend_from_slice(&central);
    archive.extend_from_slice(b"PK\x05\x06");
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&(count as u16).to_le_bytes());
    archive.extend_from_slice(&(count as u16).to_le_bytes());
    archive.extend_from_slice(&cd_size.to_le_bytes());
    archive.extend_from_slice(&cd_off.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let out_path = dest_dir.join(format!("Lume-Shelf-{stamp}.zip"));
    match std::fs::write(&out_path, &archive) {
        Ok(_) => PackZipResult {
            ok: true,
            zip_path: Some(out_path.to_string_lossy().to_string()),
            count,
            skipped,
            message: None,
        },
        Err(e) => PackZipResult {
            ok: false,
            zip_path: None,
            count: 0,
            skipped,
            message: Some(format!("写出 ZIP 文件失败：{e}")),
        },
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackIconRecord {
    pub keys: Vec<String>,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackExportPayload {
    pub name: String,
    #[serde(default)]
    pub author: String,
    pub theme_settings: serde_json::Value,
    #[serde(default)]
    pub backdrop_data_url: String,
    #[serde(default)]
    pub click_sound_data_url: String,
    #[serde(default)]
    pub hover_sound_data_url: String,
    #[serde(default)]
    pub custom_icons: Vec<LumePackIconRecord>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackExportResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub bytes: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackImportResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme_settings: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backdrop_data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub click_sound_data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hover_sound_data_url: Option<String>,
    #[serde(default)]
    pub custom_icons: Vec<LumePackIconRecord>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn is_safe_pack_image_uri(s: &str) -> bool {
    let t = s.trim();
    t.len() <= 2_200_000
        && (t.starts_with("data:image/png;base64,")
            || t.starts_with("data:image/webp;base64,")
            || t.starts_with("data:image/jpeg;base64,"))
}

fn is_safe_pack_audio_uri(s: &str) -> bool {
    let t = s.trim();
    t.len() <= 380_000
        && (t.starts_with("data:audio/wav;base64,")
            || t.starts_with("data:audio/mpeg;base64,")
            || t.starts_with("data:audio/mp3;base64,")
            || t.starts_with("data:audio/ogg;base64,")
            || t.starts_with("data:audio/webm;base64,"))
}

fn append_zip_entry(archive: &mut Vec<u8>, central: &mut Vec<u8>, name: &str, data: &[u8]) {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write;

    let crc = crc32_ieee(data);
    let mut enc = DeflateEncoder::new(Vec::new(), Compression::default());
    let compressed = if enc.write_all(data).is_ok() {
        enc.finish().ok()
    } else {
        None
    };
    let (method, payload): (u16, &[u8]) = match &compressed {
        Some(c) if c.len() < data.len() => (8, c.as_slice()),
        _ => (0, data),
    };
    let local_off = archive.len() as u32;
    let name_bytes = name.as_bytes();
    archive.extend_from_slice(b"PK\x03\x04");
    archive.extend_from_slice(&20u16.to_le_bytes());
    archive.extend_from_slice(&0x0800u16.to_le_bytes());
    archive.extend_from_slice(&method.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&crc.to_le_bytes());
    archive.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    archive.extend_from_slice(&(data.len() as u32).to_le_bytes());
    archive.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(name_bytes);
    archive.extend_from_slice(payload);

    central.extend_from_slice(b"PK\x01\x02");
    central.extend_from_slice(&20u16.to_le_bytes());
    central.extend_from_slice(&20u16.to_le_bytes());
    central.extend_from_slice(&0x0800u16.to_le_bytes());
    central.extend_from_slice(&method.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&crc.to_le_bytes());
    central.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    central.extend_from_slice(&(data.len() as u32).to_le_bytes());
    central.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u32.to_le_bytes());
    central.extend_from_slice(&local_off.to_le_bytes());
    central.extend_from_slice(name_bytes);
}

fn read_zip_entries_map(zip_bytes: &[u8], max_bytes: usize) -> Result<std::collections::HashMap<String, Vec<u8>>, String> {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    if zip_bytes.len() < 22 || zip_bytes.len() > max_bytes {
        return Err("主题包文件无效或超出体积上限".into());
    }
    let search_start = zip_bytes.len().saturating_sub(65_557);
    let mut eocd = None;
    let mut i = zip_bytes.len() - 22;
    loop {
        if zip_bytes.get(i..i + 4) == Some(b"PK\x05\x06") {
            eocd = Some(i);
            break;
        }
        if i == search_start {
            break;
        }
        i -= 1;
    }
    let Some(eocd_off) = eocd else {
        return Err("不是有效的 .lumepack 压缩包".into());
    };
    let cd_size = read_u32_le(zip_bytes, eocd_off + 12).unwrap_or(0) as usize;
    let cd_off = read_u32_le(zip_bytes, eocd_off + 16).unwrap_or(0) as usize;
    if cd_off.saturating_add(cd_size) > zip_bytes.len() {
        return Err("主题包目录索引损坏".into());
    }
    let mut out = std::collections::HashMap::new();
    let mut pos = cd_off;
    let cd_end = cd_off + cd_size;
    while pos + 46 <= cd_end && out.len() < 128 {
        if zip_bytes.get(pos..pos + 4) != Some(b"PK\x01\x02") {
            break;
        }
        let method = read_u16_le(zip_bytes, pos + 10).unwrap_or(99);
        let comp_size = read_u32_le(zip_bytes, pos + 20).unwrap_or(0) as usize;
        let uncomp_size = read_u32_le(zip_bytes, pos + 24).unwrap_or(0) as usize;
        let name_len = read_u16_le(zip_bytes, pos + 28).unwrap_or(0) as usize;
        let extra_len = read_u16_le(zip_bytes, pos + 30).unwrap_or(0) as usize;
        let comment_len = read_u16_le(zip_bytes, pos + 32).unwrap_or(0) as usize;
        let local_off = read_u32_le(zip_bytes, pos + 42).unwrap_or(0) as usize;
        let next_pos = pos + 46 + name_len + extra_len + comment_len;
        if next_pos > cd_end {
            break;
        }
        let raw_name = String::from_utf8_lossy(&zip_bytes[pos + 46..pos + 46 + name_len]).to_string();
        pos = next_pos;
        if uncomp_size > 4 * 1024 * 1024 || comp_size > 4 * 1024 * 1024 {
            continue;
        }
        if zip_bytes.get(local_off..local_off + 4) != Some(b"PK\x03\x04") {
            continue;
        }
        let l_name_len = read_u16_le(zip_bytes, local_off + 26).unwrap_or(0) as usize;
        let l_extra_len = read_u16_le(zip_bytes, local_off + 28).unwrap_or(0) as usize;
        let data_start = local_off + 30 + l_name_len + l_extra_len;
        let Some(comp_slice) = zip_bytes.get(data_start..data_start.saturating_add(comp_size)) else {
            continue;
        };
        let bytes = match method {
            0 => comp_slice.to_vec(),
            8 => {
                let dec = DeflateDecoder::new(comp_slice);
                let mut buf = Vec::with_capacity(uncomp_size.min(2 * 1024 * 1024));
                if dec.take((4 * 1024 * 1024) as u64).read_to_end(&mut buf).is_ok() {
                    buf
                } else {
                    continue;
                }
            }
            _ => continue,
        };
        out.insert(raw_name, bytes);
    }
    Ok(out)
}

/// Builds a privacy-clean `.lumepack` ZIP bundle containing visual settings, optional backdrop,
/// custom sound effects, and custom icons.
pub fn build_lume_pack_bytes(payload: &LumePackExportPayload) -> Result<Vec<u8>, String> {
    let clean_name = payload.name.trim().chars().take(48).collect::<String>();
    let name = if clean_name.is_empty() { "Lume 精选桌搭".to_string() } else { clean_name };
    let author = payload.author.trim().chars().take(32).collect::<String>();

    let manifest = serde_json::json!({
        "format": "lumepack-v1",
        "name": name,
        "author": author,
        "themeSettings": payload.theme_settings,
    });
    let manifest_bytes = serde_json::to_vec_pretty(&manifest).map_err(|e| format!("序列化主题包失败：{e}"))?;

    let mut archive = Vec::new();
    let mut central = Vec::new();
    let mut count = 0u16;

    append_zip_entry(&mut archive, &mut central, "manifest.json", &manifest_bytes);
    count += 1;

    if is_safe_pack_image_uri(&payload.backdrop_data_url) {
        append_zip_entry(&mut archive, &mut central, "backdrop.uri", payload.backdrop_data_url.trim().as_bytes());
        count += 1;
    }
    if is_safe_pack_audio_uri(&payload.click_sound_data_url) {
        append_zip_entry(&mut archive, &mut central, "click.audio.uri", payload.click_sound_data_url.trim().as_bytes());
        count += 1;
    }
    if is_safe_pack_audio_uri(&payload.hover_sound_data_url) {
        append_zip_entry(&mut archive, &mut central, "hover.audio.uri", payload.hover_sound_data_url.trim().as_bytes());
        count += 1;
    }
    let clean_icons: Vec<&LumePackIconRecord> = payload
        .custom_icons
        .iter()
        .filter(|r| !r.keys.is_empty() && r.icon.starts_with("data:image/png;base64,") && r.icon.len() <= 64 * 1024)
        .take(64)
        .collect();
    if !clean_icons.is_empty() {
        if let Ok(icons_json) = serde_json::to_vec(&clean_icons) {
            append_zip_entry(&mut archive, &mut central, "icons.json", &icons_json);
            count += 1;
        }
    }

    let cd_off = archive.len() as u32;
    let cd_size = central.len() as u32;
    archive.extend_from_slice(&central);
    archive.extend_from_slice(b"PK\x05\x06");
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&cd_size.to_le_bytes());
    archive.extend_from_slice(&cd_off.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    Ok(archive)
}

/// Parses and validates a `.lumepack` ZIP archive into safe visual settings & media assets.
pub fn parse_lume_pack_bytes(zip_bytes: &[u8]) -> LumePackImportResult {
    let entries = match read_zip_entries_map(zip_bytes, 25 * 1024 * 1024) {
        Ok(m) => m,
        Err(msg) => {
            return LumePackImportResult {
                ok: false,
                name: None,
                author: None,
                theme_settings: None,
                backdrop_data_url: None,
                click_sound_data_url: None,
                hover_sound_data_url: None,
                custom_icons: Vec::new(),
                canceled: None,
                message: Some(msg),
            };
        }
    };
    let Some(manifest_raw) = entries.get("manifest.json") else {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("主题包缺少 manifest.json 描述文件".into()),
        };
    };
    let Ok(manifest) = serde_json::from_slice::<serde_json::Value>(manifest_raw) else {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("主题包 manifest.json 格式损坏".into()),
        };
    };
    if manifest.get("format").and_then(|v| v.as_str()) != Some("lumepack-v1") {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("不支持的主题包格式版本".into()),
        };
    }
    let name = manifest.get("name").and_then(|v| v.as_str()).unwrap_or("导入的桌搭主题").chars().take(48).collect::<String>();
    let author = manifest.get("author").and_then(|v| v.as_str()).unwrap_or("").chars().take(32).collect::<String>();
    let theme_settings = manifest.get("themeSettings").cloned();

    let backdrop_data_url = entries
        .get("backdrop.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_image_uri(s))
        .map(|s| s.trim().to_string());
    let click_sound_data_url = entries
        .get("click.audio.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_audio_uri(s))
        .map(|s| s.trim().to_string());
    let hover_sound_data_url = entries
        .get("hover.audio.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_audio_uri(s))
        .map(|s| s.trim().to_string());
    let custom_icons = entries
        .get("icons.json")
        .and_then(|b| serde_json::from_slice::<Vec<LumePackIconRecord>>(b).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|r| !r.keys.is_empty() && r.icon.starts_with("data:image/png;base64,") && r.icon.len() <= 64 * 1024)
        .take(64)
        .collect();

    LumePackImportResult {
        ok: true,
        name: Some(name),
        author: Some(author),
        theme_settings,
        backdrop_data_url,
        click_sound_data_url,
        hover_sound_data_url,
        custom_icons,
        canceled: None,
        message: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icon_pack_scanner_matches_exact_and_bilingual_aliases_and_normalizes_png() {
        let dir = std::env::temp_dir().join(format!("lume-icon-pack-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let img = image::RgbaImage::from_pixel(32, 32, image::Rgba([45, 160, 255, 255]));
        img.save(dir.join("wechat.png")).unwrap();
        img.save(dir.join("vscode.png")).unwrap();
        std::fs::write(dir.join("readme.txt"), b"ignore me").unwrap();

        let targets = vec![
            IconPackTarget {
                id: "item-wechat".into(),
                name: "微信".into(),
                target: "C:\\Program Files\\Tencent\\WeChat\\WeChat.exe".into(),
            },
            IconPackTarget {
                id: "item-code".into(),
                name: "Visual Studio Code".into(),
                target: "C:\\Apps\\Code.exe".into(),
            },
            IconPackTarget {
                id: "item-unknown".into(),
                name: "MyUnmatchedApp".into(),
                target: "C:\\Apps\\Unmatched.exe".into(),
            },
        ];

        let res = scan_icon_pack_folder(&dir, &targets);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(res.ok);
        assert_eq!(res.scanned, 2);
        assert_eq!(res.matched.len(), 2);
        assert!(res.matched.iter().any(|m| m.id == "item-wechat" && m.icon_data_url.starts_with("data:image/png;base64,")));
        assert!(res.matched.iter().any(|m| m.id == "item-code" && m.file_name == "vscode.png"));
    }

    #[test]
    fn pack_files_to_zip_and_scan_icon_pack_zip_roundtrip() {
        let dir = std::env::temp_dir().join(format!("lume_zip_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let png_path = dir.join("vscode.png");
        let img = image::RgbaImage::from_pixel(32, 32, image::Rgba([10, 132, 255, 255]));
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::fs::File::create(&png_path).unwrap(), image::ImageFormat::Png)
            .unwrap();
        let packed = pack_files_to_zip(&[png_path.to_string_lossy().to_string()], &dir);
        assert!(packed.ok);
        assert_eq!(packed.count, 1);
        let zip_path = std::path::PathBuf::from(packed.zip_path.unwrap());
        let res = scan_icon_pack_zip(
            &zip_path,
            &[IconPackTarget {
                id: "item-code".into(),
                name: "Visual Studio Code".into(),
                target: "C:\\Apps\\Code.exe".into(),
            }],
        );
        assert!(res.ok);
        assert_eq!(res.scanned, 1);
        assert_eq!(res.matched.len(), 1);
        assert_eq!(res.matched[0].id, "item-code");
        assert!(res.matched[0].icon_data_url.starts_with("data:image/png;base64,"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn lume_pack_bundle_roundtrip_sanitizes_uris_and_preserves_assets() {
        let payload = LumePackExportPayload {
            name: "夜空玻璃桌搭".into(),
            author: "LumeQA".into(),
            theme_settings: serde_json::json!({ "theme": "dark", "glassStyle": "liquid", "topBarStyle": "floating" }),
            backdrop_data_url: "data:image/png;base64,iVBORw0KGgo=".into(),
            click_sound_data_url: "data:audio/wav;base64,UklGRg==".into(),
            hover_sound_data_url: "javascript:alert(1)".into(),
            custom_icons: vec![LumePackIconRecord {
                keys: vec!["item:browser".into()],
                icon: "data:image/png;base64,iVBORw0KGgo=".into(),
            }],
        };
        let bytes = build_lume_pack_bytes(&payload).unwrap();
        let parsed = parse_lume_pack_bytes(&bytes);
        assert!(parsed.ok);
        assert_eq!(parsed.name.as_deref(), Some("夜空玻璃桌搭"));
        assert_eq!(parsed.author.as_deref(), Some("LumeQA"));
        assert!(parsed.backdrop_data_url.as_deref().unwrap().starts_with("data:image/png;base64,"));
        assert!(parsed.click_sound_data_url.as_deref().unwrap().starts_with("data:audio/wav;base64,"));
        assert_eq!(parsed.hover_sound_data_url, None, "unsafe audio URI must be stripped");
        assert_eq!(parsed.custom_icons.len(), 1);
    }
}
