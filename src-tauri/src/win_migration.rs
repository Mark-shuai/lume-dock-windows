//! Zero-dependency legacy Electron Lume Dock configuration detector & migrator.
//!
//! Reads the read-only Chromium LevelDB store (`Local Storage/leveldb/*.ldb` and `*.log`)
//! from the legacy Electron `userData` directory (e.g. `%APPDATA%\Lume Dock` or
//! `%APPDATA%\lume-dock`), decompressing Snappy SSTable blocks in pure Rust, decoding
//! Chromium UTF-8 (`0x01`) and UTF-16LE (`0x00`) LocalStorage value encodings, and copying
//! any collected desktop shortcuts (`Shortcuts\*`) into the Tauri app data directory with
//! path remapping — without deleting or mutating the legacy Electron files.

use serde::Serialize;
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const KNOWN_KEYS: &[&str] = &[
    "lume-dock-items-v1",
    "lume-dock-settings-v1",
    "lume-dock-profiles-v1",
    "lume-dock-recent-v1",
    "lume-dock-library-v1",
    "lume-dock-dismissed-v1",
    "lume-dock-custom-icons-v1",
];

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyDetectResult {
    pub found: bool,
    pub source_dir: Option<String>,
    pub item_count: usize,
    pub profile_count: usize,
    pub custom_icon_count: usize,
    pub shortcut_files: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LegacyMigrateResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_dir: Option<String>,
    pub copied_shortcuts: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data: Option<Value>,
}

/// Pure-Rust Snappy block decompressor (RFC / Google Snappy framing-less block format).
/// Used by LevelDB SSTable (`.ldb`) data blocks.
pub fn snappy_decompress(input: &[u8]) -> Option<Vec<u8>> {
    let mut pos = 0usize;
    let mut uncompressed_len: usize = 0;
    let mut shift = 0u32;
    loop {
        if pos >= input.len() || shift > 28 {
            return None;
        }
        let b = input[pos] as usize;
        pos += 1;
        uncompressed_len |= (b & 0x7f) << shift;
        if (b & 0x80) == 0 {
            break;
        }
        shift += 7;
    }
    // Sanity bound against corrupt or non-Snappy slices (LevelDB blocks are typically 4-64KB,
    // custom icon records can stretch up to a few MB).
    if uncompressed_len > 16 * 1024 * 1024 {
        return None;
    }

    let mut out = Vec::with_capacity(uncompressed_len.min(1024 * 1024));
    while pos < input.len() {
        let tag = input[pos];
        pos += 1;
        match tag & 0x03 {
            0 => {
                // Literal
                let len_minus_1 = (tag >> 2) as usize;
                let len = if len_minus_1 < 60 {
                    len_minus_1 + 1
                } else {
                    let extra = len_minus_1 - 59; // 1..=4
                    if pos + extra > input.len() {
                        return None;
                    }
                    let mut v = 0usize;
                    for i in 0..extra {
                        v |= (input[pos + i] as usize) << (8 * i);
                    }
                    pos += extra;
                    v + 1
                };
                if pos + len > input.len() || out.len() + len > uncompressed_len {
                    return None;
                }
                out.extend_from_slice(&input[pos..pos + len]);
                pos += len;
            }
            1 => {
                // Copy with 1-byte offset
                if pos >= input.len() {
                    return None;
                }
                let len = (((tag >> 2) & 0x07) as usize) + 4;
                let offset = (((tag as usize) & 0xe0) << 3) | (input[pos] as usize);
                pos += 1;
                copy_from_output(&mut out, offset, len, uncompressed_len)?;
            }
            2 => {
                // Copy with 2-byte offset
                if pos + 2 > input.len() {
                    return None;
                }
                let len = ((tag >> 2) as usize) + 1;
                let offset = (input[pos] as usize) | ((input[pos + 1] as usize) << 8);
                pos += 2;
                copy_from_output(&mut out, offset, len, uncompressed_len)?;
            }
            3 => {
                // Copy with 4-byte offset
                if pos + 4 > input.len() {
                    return None;
                }
                let len = ((tag >> 2) as usize) + 1;
                let offset = (input[pos] as usize)
                    | ((input[pos + 1] as usize) << 8)
                    | ((input[pos + 2] as usize) << 16)
                    | ((input[pos + 3] as usize) << 24);
                pos += 4;
                copy_from_output(&mut out, offset, len, uncompressed_len)?;
            }
            _ => unreachable!(),
        }
    }

    if out.len() == uncompressed_len {
        Some(out)
    } else {
        None
    }
}

fn copy_from_output(out: &mut Vec<u8>, offset: usize, len: usize, limit: usize) -> Option<()> {
    if offset == 0 || offset > out.len() || out.len() + len > limit {
        return None;
    }
    for _ in 0..len {
        let idx = out.len() - offset;
        let b = out[idx];
        out.push(b);
    }
    Some(())
}

fn read_varint(buf: &[u8], pos: &mut usize) -> Option<usize> {
    let mut result = 0usize;
    let mut shift = 0u32;
    loop {
        if *pos >= buf.len() || shift > 56 {
            return None;
        }
        let b = buf[*pos] as usize;
        *pos += 1;
        result |= (b & 0x7f) << shift;
        if (b & 0x80) == 0 {
            return Some(result);
        }
        shift += 7;
    }
}

/// Decodes a Chromium LocalStorage value payload into a parsed JSON `Value`.
/// Chromium prefixes values with `0x01` (Latin1 / UTF-8) or `0x00` (UTF-16LE).
fn decode_chromium_json(raw: &[u8]) -> Option<Value> {
    if raw.is_empty() {
        return None;
    }
    let text = match raw[0] {
        0x01 => std::str::from_utf8(&raw[1..]).ok()?.to_string(),
        0x00 => {
            let body = &raw[1..];
            if body.len() % 2 != 0 {
                return None;
            }
            let units: Vec<u16> = body
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .collect();
            String::from_utf16(&units).ok()?
        }
        b'[' | b'{' => std::str::from_utf8(raw).ok()?.to_string(),
        _ => return None,
    };
    let trimmed = text.trim();
    if !(trimmed.starts_with('{') || trimmed.starts_with('[')) {
        return None;
    }
    serde_json::from_str::<Value>(trimmed).ok()
}

/// Checks if a LevelDB internal/user key corresponds to one of Lume Dock's LocalStorage keys.
/// Chromium LocalStorage keys have the form `_<origin>\x00\x01<key>` (UTF-8) or
/// `_<origin>\x00\x00<utf16le-key>`.
fn match_known_key(key_bytes: &[u8]) -> Option<&'static str> {
    for &known in KNOWN_KEYS {
        let kb = known.as_bytes();
        if key_bytes.ends_with(kb) {
            let prefix_len = key_bytes.len() - kb.len();
            if prefix_len == 0
                || matches!(key_bytes[prefix_len - 1], 0x00 | 0x01)
            {
                return Some(known);
            }
        }
        // Check UTF-16LE encoded key suffix as well
        let utf16_len = kb.len() * 2;
        if key_bytes.len() >= utf16_len {
            let tail = &key_bytes[key_bytes.len() - utf16_len..];
            let matches_u16 = kb
                .iter()
                .enumerate()
                .all(|(i, &ch)| tail[i * 2] == ch && tail[i * 2 + 1] == 0);
            if matches_u16 {
                let prefix_len = key_bytes.len() - utf16_len;
                if prefix_len == 0 || key_bytes[prefix_len - 1] == 0x00 {
                    return Some(known);
                }
            }
        }
    }
    None
}

/// Parses an uncompressed LevelDB SSTable data block (prefix-compressed entries + restarts trailer).
fn parse_sstable_block(block: &[u8], out: &mut HashMap<&'static str, (u64, Option<Value>)>) {
    if block.len() < 4 {
        return;
    }
    let num_restarts = u32::from_le_bytes([
        block[block.len() - 4],
        block[block.len() - 3],
        block[block.len() - 2],
        block[block.len() - 1],
    ]) as usize;
    let trailer_bytes = num_restarts.saturating_mul(4).saturating_add(4);
    if trailer_bytes > block.len() {
        return;
    }
    let limit = block.len() - trailer_bytes;
    let mut pos = 0usize;
    let mut prev_key: Vec<u8> = Vec::new();

    while pos < limit {
        let Some(shared) = read_varint(block, &mut pos) else {
            break;
        };
        let Some(non_shared) = read_varint(block, &mut pos) else {
            break;
        };
        let Some(value_len) = read_varint(block, &mut pos) else {
            break;
        };
        if shared > prev_key.len() || pos + non_shared + value_len > limit {
            break;
        }
        let mut full_key = Vec::with_capacity(shared + non_shared);
        full_key.extend_from_slice(&prev_key[..shared]);
        full_key.extend_from_slice(&block[pos..pos + non_shared]);
        pos += non_shared;
        let value = &block[pos..pos + value_len];
        pos += value_len;

        // LevelDB internal key = user_key || 8-byte trailer (seq << 8 | value_type)
        if full_key.len() >= 8 {
            let user_key = &full_key[..full_key.len() - 8];
            let tag = u64::from_le_bytes(full_key[full_key.len() - 8..].try_into().unwrap());
            let vtype = (tag & 0xff) as u8;
            let seq = tag >> 8;
            if let Some(known) = match_known_key(user_key) {
                let should_update = out.get(known).map(|(s, _)| seq >= *s).unwrap_or(true);
                if should_update {
                    if vtype == 0 {
                        // Deletion tombstone
                        out.insert(known, (seq, None));
                    } else if vtype == 1 {
                        if let Some(json) = decode_chromium_json(value) {
                            out.insert(known, (seq, Some(json)));
                        }
                    }
                }
            }
        }
        prev_key = full_key;
    }
}

/// Reads an `.ldb` / `.sst` LevelDB SSTable file via its footer & index block.
fn parse_sstable_file(bytes: &[u8], out: &mut HashMap<&'static str, (u64, Option<Value>)>) {
    // LevelDB Table Footer is 48 bytes; last 8 bytes = magic 0xdb4775248b80fb57 (little-endian).
    const MAGIC: u64 = 0xdb47_7524_8b80_fb57;
    if bytes.len() < 48 {
        return;
    }
    let footer = &bytes[bytes.len() - 48..];
    let magic = u64::from_le_bytes(footer[40..48].try_into().unwrap());
    if magic != MAGIC {
        return;
    }
    let mut fpos = 0usize;
    let _meta_offset = read_varint(footer, &mut fpos);
    let _meta_size = read_varint(footer, &mut fpos);
    let Some(idx_offset) = read_varint(footer, &mut fpos) else {
        return;
    };
    let Some(idx_size) = read_varint(footer, &mut fpos) else {
        return;
    };
    let Some(index_block) = read_table_block(bytes, idx_offset, idx_size) else {
        return;
    };

    // Walk index block entries; each value is a BlockHandle (offset varint, size varint).
    if index_block.len() < 4 {
        return;
    }
    let num_restarts = u32::from_le_bytes(
        index_block[index_block.len() - 4..]
            .try_into()
            .unwrap(),
    ) as usize;
    let trailer = num_restarts.saturating_mul(4).saturating_add(4);
    if trailer > index_block.len() {
        return;
    }
    let limit = index_block.len() - trailer;
    let mut pos = 0usize;
    while pos < limit {
        let Some(_shared) = read_varint(&index_block, &mut pos) else {
            break;
        };
        let Some(non_shared) = read_varint(&index_block, &mut pos) else {
            break;
        };
        let Some(val_len) = read_varint(&index_block, &mut pos) else {
            break;
        };
        if pos + non_shared + val_len > limit {
            break;
        }
        pos += non_shared;
        let handle = &index_block[pos..pos + val_len];
        pos += val_len;
        let mut hpos = 0usize;
        if let (Some(blk_off), Some(blk_sz)) =
            (read_varint(handle, &mut hpos), read_varint(handle, &mut hpos))
        {
            if let Some(data_block) = read_table_block(bytes, blk_off, blk_sz) {
                parse_sstable_block(&data_block, out);
            }
        }
    }
}

fn read_table_block(file: &[u8], offset: usize, size: usize) -> Option<Vec<u8>> {
    // 5-byte trailer after block: 1 byte compression type (0=none, 1=snappy) + 4 byte masked crc
    let end = offset.checked_add(size)?;
    if end + 5 > file.len() {
        return None;
    }
    let raw = &file[offset..end];
    let compression = file[end];
    match compression {
        0 => Some(raw.to_vec()),
        1 => snappy_decompress(raw),
        _ => None,
    }
}

/// Parses a LevelDB write-ahead `.log` file (32 KiB block-framed WriteBatch records).
fn parse_wal_file(bytes: &[u8], out: &mut HashMap<&'static str, (u64, Option<Value>)>) {
    const BLOCK_SIZE: usize = 32768;
    const HEADER_SIZE: usize = 7;
    let mut block_start = 0usize;
    let mut assembled: Vec<u8> = Vec::new();
    let mut in_fragment = false;

    while block_start < bytes.len() {
        let block_end = (block_start + BLOCK_SIZE).min(bytes.len());
        let mut pos = block_start;
        while pos + HEADER_SIZE <= block_end {
            let length = u16::from_le_bytes([bytes[pos + 4], bytes[pos + 5]]) as usize;
            let rec_type = bytes[pos + 6];
            pos += HEADER_SIZE;
            if rec_type == 0 {
                // Zero-filled padding to end of 32KiB block
                break;
            }
            if pos + length > block_end {
                break;
            }
            let chunk = &bytes[pos..pos + length];
            pos += length;
            match rec_type {
                1 => {
                    // Full record
                    assembled.clear();
                    in_fragment = false;
                    parse_write_batch(chunk, out);
                }
                2 => {
                    // First fragment
                    assembled.clear();
                    assembled.extend_from_slice(chunk);
                    in_fragment = true;
                }
                3 => {
                    // Middle fragment
                    if in_fragment {
                        assembled.extend_from_slice(chunk);
                    }
                }
                4 => {
                    // Last fragment
                    if in_fragment {
                        assembled.extend_from_slice(chunk);
                        parse_write_batch(&assembled, out);
                        assembled.clear();
                        in_fragment = false;
                    }
                }
                _ => {
                    assembled.clear();
                    in_fragment = false;
                }
            }
        }
        block_start += BLOCK_SIZE;
    }
}

fn parse_write_batch(batch: &[u8], out: &mut HashMap<&'static str, (u64, Option<Value>)>) {
    // WriteBatch header: 8-byte sequence number + 4-byte count
    if batch.len() < 12 {
        return;
    }
    let mut seq = u64::from_le_bytes(batch[0..8].try_into().unwrap());
    let count = u32::from_le_bytes(batch[8..12].try_into().unwrap());
    let mut pos = 12usize;
    for _ in 0..count {
        if pos >= batch.len() {
            break;
        }
        let rec_type = batch[pos];
        pos += 1;
        let Some(key_len) = read_varint(batch, &mut pos) else {
            break;
        };
        if pos + key_len > batch.len() {
            break;
        }
        let key = &batch[pos..pos + key_len];
        pos += key_len;
        match rec_type {
            1 => {
                // kTypeValue
                let Some(val_len) = read_varint(batch, &mut pos) else {
                    break;
                };
                if pos + val_len > batch.len() {
                    break;
                }
                let val = &batch[pos..pos + val_len];
                pos += val_len;
                if let Some(known) = match_known_key(key) {
                    let should_update = out.get(known).map(|(s, _)| seq >= *s).unwrap_or(true);
                    if should_update {
                        if let Some(json) = decode_chromium_json(val) {
                            out.insert(known, (seq, Some(json)));
                        }
                    }
                }
            }
            0 => {
                // kTypeDeletion
                if let Some(known) = match_known_key(key) {
                    let should_update = out.get(known).map(|(s, _)| seq >= *s).unwrap_or(true);
                    if should_update {
                        out.insert(known, (seq, None));
                    }
                }
            }
            _ => break,
        }
        seq = seq.saturating_add(1);
    }
}

pub fn read_leveldb_store(leveldb_dir: &Path) -> HashMap<&'static str, Value> {
    let mut latest: HashMap<&'static str, (u64, Option<Value>)> = HashMap::new();
    let Ok(rd) = std::fs::read_dir(leveldb_dir) else {
        return HashMap::new();
    };
    let mut files: Vec<(u8, SystemTime, PathBuf)> = Vec::new();
    for entry in rd.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let kind = match ext.as_str() {
            "ldb" | "sst" => 0,
            "log" => 1,
            _ => continue,
        };
        let mtime = entry
            .metadata()
            .ok()
            .and_then(|m| m.modified().ok())
            .unwrap_or(SystemTime::UNIX_EPOCH);
        files.push((kind, mtime, p));
    }
    // Parse SSTables first, then WAL logs (and within each group oldest -> newest).
    files.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.cmp(&b.1)));

    for (kind, _, path) in files {
        let Ok(bytes) = std::fs::read(&path) else {
            continue;
        };
        if kind == 0 {
            parse_sstable_file(&bytes, &mut latest);
        } else {
            parse_wal_file(&bytes, &mut latest);
        }
    }

    latest
        .into_iter()
        .filter_map(|(k, (_, v))| v.map(|json| (k, json)))
        .collect()
}

fn candidate_electron_dirs(current_tauri_data_dir: &Path) -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(appdata) = std::env::var("APPDATA") {
        let base = PathBuf::from(appdata);
        for name in ["Lume Dock", "lume-dock"] {
            let p = base.join(name);
            if p != current_tauri_data_dir {
                candidates.push(p);
            }
        }
    }
    candidates
}

fn count_shortcut_files(dir: &Path) -> usize {
    let shortcuts = dir.join("Shortcuts");
    let Ok(rd) = std::fs::read_dir(&shortcuts) else {
        return 0;
    };
    rd.flatten()
        .filter(|e| e.path().is_file())
        .count()
}

pub fn detect_in_dir(dir: &Path) -> Option<(LegacyDetectResult, HashMap<&'static str, Value>)> {
    let ldb_dir = dir.join("Local Storage").join("leveldb");
    if !ldb_dir.is_dir() {
        return None;
    }
    let map = read_leveldb_store(&ldb_dir);
    if map.is_empty() {
        return None;
    }
    let item_count = map
        .get("lume-dock-items-v1")
        .and_then(|v| v.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|x| x.get("type").and_then(|t| t.as_str()) != Some("separator"))
                .count()
        })
        .unwrap_or(0);
    let profile_count = map
        .get("lume-dock-profiles-v1")
        .and_then(|v| v.get("list"))
        .and_then(|v| v.as_array())
        .map(|arr| arr.len())
        .unwrap_or(0);
    let custom_icon_count = map
        .get("lume-dock-custom-icons-v1")
        .and_then(|v| v.as_array())
        .map(|arr| arr.len())
        .unwrap_or(0);
    let shortcut_files = count_shortcut_files(dir);
    Some((
        LegacyDetectResult {
            found: true,
            source_dir: Some(dir.to_string_lossy().to_string()),
            item_count,
            profile_count,
            custom_icon_count,
            shortcut_files,
        },
        map,
    ))
}

pub fn detect_legacy(current_tauri_data_dir: &Path) -> LegacyDetectResult {
    for dir in candidate_electron_dirs(current_tauri_data_dir) {
        if let Some((info, _)) = detect_in_dir(&dir) {
            return info;
        }
    }
    LegacyDetectResult {
        found: false,
        source_dir: None,
        item_count: 0,
        profile_count: 0,
        custom_icon_count: 0,
        shortcut_files: 0,
    }
}

/// Copies archived `Shortcuts\*` files from the legacy Electron folder to the Tauri folder
/// without modifying or deleting originals, returning the copied file count.
fn copy_legacy_shortcuts(src_dir: &Path, dst_dir: &Path) -> usize {
    let src_shortcuts = src_dir.join("Shortcuts");
    if !src_shortcuts.is_dir() {
        return 0;
    }
    let dst_shortcuts = dst_dir.join("Shortcuts");
    if std::fs::create_dir_all(&dst_shortcuts).is_err() {
        return 0;
    }
    let Ok(rd) = std::fs::read_dir(&src_shortcuts) else {
        return 0;
    };
    let mut copied = 0usize;
    for entry in rd.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name() else {
            continue;
        };
        let target = dst_shortcuts.join(name);
        if !target.exists() {
            if std::fs::copy(&path, &target).is_ok() {
                copied += 1;
            }
        }
    }
    copied
}

/// Rewrites string values inside a JSON tree that point into `<old_shortcuts_dir>\...`
/// so they resolve to `<new_shortcuts_dir>\...` instead.
pub fn remap_shortcut_paths(val: &mut Value, old_prefix: &str, new_prefix: &str) {
    let old_norm = old_prefix.replace('/', "\\").trim_end_matches('\\').to_ascii_lowercase();
    if old_norm.is_empty() {
        return;
    }
    let new_clean = new_prefix.replace('/', "\\").trim_end_matches('\\').to_string();
    remap_inner(val, &old_norm, &new_clean);
}

fn remap_inner(val: &mut Value, old_norm: &str, new_clean: &str) {
    match val {
        Value::String(s) => {
            let norm = s.replace('/', "\\");
            let lower = norm.to_ascii_lowercase();
            if lower.starts_with(old_norm) {
                let rest = &norm[old_norm.len()..];
                if rest.is_empty() || rest.starts_with('\\') {
                    *s = format!("{new_clean}{rest}");
                }
            }
        }
        Value::Array(arr) => {
            for item in arr.iter_mut() {
                remap_inner(item, old_norm, new_clean);
            }
        }
        Value::Object(map) => {
            for (_, v) in map.iter_mut() {
                remap_inner(v, old_norm, new_clean);
            }
        }
        _ => {}
    }
}

pub fn migrate_from_dir(src_dir: &Path, dst_dir: &Path) -> LegacyMigrateResult {
    let Some((_, map)) = detect_in_dir(src_dir) else {
        return LegacyMigrateResult {
            ok: false,
            message: Some("未检测到可迁移的旧版 Lume Dock 配置".into()),
            source_dir: None,
            copied_shortcuts: 0,
            data: None,
        };
    };

    let copied_shortcuts = copy_legacy_shortcuts(src_dir, dst_dir);
    let mut payload = serde_json::Map::new();
    payload.insert("format".into(), Value::String("lume-dock-config".into()));
    payload.insert("version".into(), Value::Number(1.into()));
    payload.insert("migratedFrom".into(), Value::String("electron".into()));

    let key_mapping = [
        ("lume-dock-items-v1", "items"),
        ("lume-dock-settings-v1", "settings"),
        ("lume-dock-profiles-v1", "profiles"),
        ("lume-dock-recent-v1", "recentItems"),
        ("lume-dock-library-v1", "libraryItems"),
        ("lume-dock-dismissed-v1", "dismissedTargets"),
        ("lume-dock-custom-icons-v1", "customIcons"),
    ];
    for (storage_key, field) in key_mapping {
        if let Some(v) = map.get(storage_key) {
            payload.insert(field.into(), v.clone());
        }
    }

    let mut data = Value::Object(payload);
    let old_sc = src_dir.join("Shortcuts").to_string_lossy().to_string();
    let new_sc = dst_dir.join("Shortcuts").to_string_lossy().to_string();
    remap_shortcut_paths(&mut data, &old_sc, &new_sc);

    LegacyMigrateResult {
        ok: true,
        message: None,
        source_dir: Some(src_dir.to_string_lossy().to_string()),
        copied_shortcuts,
        data: Some(data),
    }
}

pub fn migrate_legacy(current_tauri_data_dir: &Path) -> LegacyMigrateResult {
    for dir in candidate_electron_dirs(current_tauri_data_dir) {
        if detect_in_dir(&dir).is_some() {
            return migrate_from_dir(&dir, current_tauri_data_dir);
        }
    }
    LegacyMigrateResult {
        ok: false,
        message: Some("未在本机找到旧版 Electron Lume Dock 数据目录".into()),
        source_dir: None,
        copied_shortcuts: 0,
        data: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn encode_varint(mut v: usize, out: &mut Vec<u8>) {
        loop {
            let mut b = (v & 0x7f) as u8;
            v >>= 7;
            if v != 0 {
                b |= 0x80;
            }
            out.push(b);
            if v == 0 {
                break;
            }
        }
    }

    /// Minimal Snappy compressor for tests (emits literals + copy-1 backreferences).
    fn snappy_compress_test(input: &[u8]) -> Vec<u8> {
        let mut out = Vec::new();
        encode_varint(input.len(), &mut out);
        // Emit first chunk as literal, then copy repeated patterns if present, else literal.
        let mut i = 0;
        while i < input.len() {
            let chunk_len = (input.len() - i).min(40);
            out.push(((chunk_len - 1) as u8) << 2);
            out.extend_from_slice(&input[i..i + chunk_len]);
            i += chunk_len;
        }
        out
    }

    fn build_sstable_block(entries: &[(&[u8], u64, &[u8])]) -> Vec<u8> {
        let mut block = Vec::new();
        for &(user_key, seq, value) in entries {
            let mut internal_key = user_key.to_vec();
            let tag = (seq << 8) | 1u64;
            internal_key.extend_from_slice(&tag.to_le_bytes());
            encode_varint(0, &mut block); // shared
            encode_varint(internal_key.len(), &mut block);
            encode_varint(value.len(), &mut block);
            block.extend_from_slice(&internal_key);
            block.extend_from_slice(value);
        }
        // 1 restart at offset 0
        block.extend_from_slice(&0u32.to_le_bytes());
        block.extend_from_slice(&1u32.to_le_bytes());
        block
    }

    fn build_test_sstable(entries: &[(&[u8], u64, &[u8])], compress: bool) -> Vec<u8> {
        let mut file = Vec::new();
        let data_plain = build_sstable_block(entries);
        let data_off = 0usize;
        let data_payload = if compress {
            snappy_compress_test(&data_plain)
        } else {
            data_plain
        };
        let data_sz = data_payload.len();
        file.extend_from_slice(&data_payload);
        file.push(if compress { 1 } else { 0 });
        file.extend_from_slice(&0u32.to_le_bytes()); // dummy crc

        // Build index block pointing to data block
        let mut handle = Vec::new();
        encode_varint(data_off, &mut handle);
        encode_varint(data_sz, &mut handle);
        let idx_plain = build_sstable_block(&[(b"z", 1, &handle)]);
        let idx_off = file.len();
        let idx_sz = idx_plain.len();
        file.extend_from_slice(&idx_plain);
        file.push(0); // uncompressed index
        file.extend_from_slice(&0u32.to_le_bytes());

        // 48-byte footer
        let mut footer = Vec::new();
        encode_varint(0, &mut footer); // meta off
        encode_varint(0, &mut footer); // meta sz
        encode_varint(idx_off, &mut footer);
        encode_varint(idx_sz, &mut footer);
        footer.resize(40, 0);
        footer.extend_from_slice(&0xdb47_7524_8b80_fb57u64.to_le_bytes());
        file.extend_from_slice(&footer);
        file
    }

    fn build_test_wal(seq: u64, entries: &[(&[u8], &[u8])]) -> Vec<u8> {
        let mut batch = Vec::new();
        batch.extend_from_slice(&seq.to_le_bytes());
        batch.extend_from_slice(&(entries.len() as u32).to_le_bytes());
        for &(k, v) in entries {
            batch.push(1); // kTypeValue
            encode_varint(k.len(), &mut batch);
            batch.extend_from_slice(k);
            encode_varint(v.len(), &mut batch);
            batch.extend_from_slice(v);
        }
        let mut wal = Vec::new();
        wal.extend_from_slice(&0u32.to_le_bytes()); // crc
        wal.extend_from_slice(&(batch.len() as u16).to_le_bytes());
        wal.push(1); // Full record
        wal.extend_from_slice(&batch);
        wal
    }

    #[test]
    fn snappy_decompress_handles_literals_and_copies() {
        // Compress "ABCDABCDABCD" manually: len=12, literal "ABCD" (tag=(3<<2)|0=12), copy-1 len=8 offset=4 (len-4=4 -> (4<<2)|1=17, off=4)
        let compressed = vec![12u8, 12, b'A', b'B', b'C', b'D', 17, 4];
        let plain = snappy_decompress(&compressed).expect("should decompress");
        assert_eq!(plain, b"ABCDABCDABCD");
    }

    #[test]
    fn migrates_snappy_ldb_and_wal_with_utf16_and_shortcut_remap() {
        let root = std::env::temp_dir().join(format!(
            "lume-dock-migrate-test-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&root);
        let src_dir = root.join("LegacyElectron");
        let dst_dir = root.join("NewTauri");
        let ldb_dir = src_dir.join("Local Storage").join("leveldb");
        let old_sc = src_dir.join("Shortcuts");
        std::fs::create_dir_all(&ldb_dir).unwrap();
        std::fs::create_dir_all(&old_sc).unwrap();
        std::fs::write(old_sc.join("Demo.lnk"), b"dummy-lnk").unwrap();

        let old_lnk_path = old_sc.join("Demo.lnk").to_string_lossy().to_string();
        let items_json = serde_json::json!([
            { "id": "1", "name": "Demo", "target": old_lnk_path, "pinned": true }
        ])
        .to_string();
        let mut items_val = vec![0x01];
        items_val.extend_from_slice(items_json.as_bytes());

        // UTF-16LE encoded settings JSON in WAL overriding older SSTable value
        let settings_old_val = {
            let mut v = vec![0x01];
            v.extend_from_slice(br#"{"theme":"light","iconSize":48}"#);
            v
        };
        let settings_new_str = r#"{"theme":"dark","iconSize":60}"#;
        let mut settings_new_val = vec![0x00];
        for u in settings_new_str.encode_utf16() {
            settings_new_val.extend_from_slice(&u.to_le_bytes());
        }

        let k_items = b"_file://\x00\x01lume-dock-items-v1";
        let k_settings = b"_file://\x00\x01lume-dock-settings-v1";

        let sstable = build_test_sstable(
            &[
                (k_items, 10, &items_val),
                (k_settings, 11, &settings_old_val),
            ],
            true,
        );
        std::fs::write(ldb_dir.join("000005.ldb"), sstable).unwrap();

        let wal = build_test_wal(25, &[(k_settings, &settings_new_val)]);
        std::fs::write(ldb_dir.join("000009.log"), wal).unwrap();

        let detected = detect_in_dir(&src_dir).expect("should detect");
        assert_eq!(detected.0.item_count, 1);
        assert_eq!(detected.0.shortcut_files, 1);

        let migrated = migrate_from_dir(&src_dir, &dst_dir);
        assert!(migrated.ok);
        assert_eq!(migrated.copied_shortcuts, 1);
        assert!(dst_dir.join("Shortcuts").join("Demo.lnk").is_file());

        let data = migrated.data.unwrap();
        assert_eq!(data["settings"]["theme"], "dark");
        assert_eq!(data["settings"]["iconSize"], 60);
        let new_target = data["items"][0]["target"].as_str().unwrap();
        assert!(
            new_target.contains("NewTauri") && new_target.ends_with("Demo.lnk"),
            "unexpected remapped target: {new_target}"
        );

        let _ = std::fs::remove_dir_all(&root);
    }
}
