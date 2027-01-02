use base64::Engine;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, RgbaImage};
use std::collections::{HashMap, VecDeque};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const MAX_ICON_CACHE: usize = 480;
const NEGATIVE_CACHE_TTL: Duration = Duration::from_secs(15);
const DISK_CACHE_MAX_FILES: usize = 360;
const DISK_CACHE_MAX_BYTES: u64 = 12 * 1024 * 1024;
const DISK_CACHE_VIRTUAL_TTL_SECS: u64 = 7 * 24 * 3600;
const PNG_DATA_URL_PREFIX: &str = "data:image/png;base64,";
const PNG_MAGIC: &[u8; 8] = b"\x89PNG\r\n\x1a\n";

enum CacheEntry {
    Hit(String),
    Miss(Instant),
}

struct IconCache {
    map: HashMap<String, CacheEntry>,
    order: VecDeque<String>,
}

impl IconCache {
    fn new() -> Self {
        Self {
            map: HashMap::new(),
            order: VecDeque::new(),
        }
    }

    fn get(&self, key: &str) -> Option<Option<String>> {
        match self.map.get(key)? {
            CacheEntry::Hit(val) => Some(Some(val.clone())),
            CacheEntry::Miss(at) if at.elapsed() < NEGATIVE_CACHE_TTL => Some(None),
            CacheEntry::Miss(_) => None,
        }
    }

    fn insert(&mut self, key: String, val: Option<String>) {
        if !self.map.contains_key(&key) {
            self.order.push_back(key.clone());
        }
        let entry = match val {
            Some(s) => CacheEntry::Hit(s),
            None => CacheEntry::Miss(Instant::now()),
        };
        self.map.insert(key, entry);
        while self.order.len() > MAX_ICON_CACHE {
            if let Some(old) = self.order.pop_front() {
                self.map.remove(&old);
            }
        }
    }

    fn clear_misses(&mut self) {
        self.map.retain(|_, v| matches!(v, CacheEntry::Hit(_)));
        self.order.retain(|k| self.map.contains_key(k));
    }
}

type InFlightSlot = Arc<(Mutex<Option<Option<String>>>, Condvar)>;

static ICON_CACHE: OnceLock<Mutex<IconCache>> = OnceLock::new();
static IN_FLIGHT_ICONS: OnceLock<Mutex<HashMap<String, InFlightSlot>>> = OnceLock::new();
static DISK_CACHE_DIR: OnceLock<Mutex<Option<PathBuf>>> = OnceLock::new();
static DISK_CACHE_WRITES: AtomicU64 = AtomicU64::new(0);

pub fn init_disk_cache_dir(dir: PathBuf) {
    let _ = std::fs::create_dir_all(&dir);
    let slot = DISK_CACHE_DIR.get_or_init(|| Mutex::new(None));
    if let Ok(mut guard) = slot.lock() {
        *guard = Some(dir);
    }
}

fn current_disk_cache_dir() -> Option<PathBuf> {
    let slot = DISK_CACHE_DIR.get()?;
    slot.lock().ok().and_then(|g| g.clone())
}

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }
    hash
}

pub fn compute_disk_cache_filename(
    target: &str,
    file_mtime_secs: Option<u64>,
    file_size: Option<u64>,
) -> String {
    let norm = target.trim().to_ascii_lowercase();
    let mut key = String::with_capacity(norm.len() + 36);
    key.push_str("v1:");
    key.push_str(&norm);
    key.push('|');
    if let Some(m) = file_mtime_secs {
        key.push_str(&m.to_string());
    }
    key.push('|');
    if let Some(sz) = file_size {
        key.push_str(&sz.to_string());
    }
    format!("{:016x}.png", fnv1a_64(key.as_bytes()))
}

fn stat_target_fingerprint(target: &str) -> (Option<u64>, Option<u64>, bool) {
    let trimmed = target.trim().trim_matches('"');
    let looks_fs = trimmed.starts_with("\\\\")
        || trimmed.starts_with('/')
        || (trimmed.len() >= 3
            && trimmed.as_bytes()[0].is_ascii_alphabetic()
            && trimmed.as_bytes()[1] == b':');
    if !looks_fs {
        return (None, None, true);
    }
    if let Ok(meta) = std::fs::metadata(Path::new(trimmed)) {
        if meta.is_file() {
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs());
            return (mtime, Some(meta.len()), false);
        }
    }
    (None, None, true)
}

fn read_disk_cached_icon(dir: &Path, filename: &str, is_virtual: bool) -> Option<String> {
    let path = dir.join(filename);
    if is_virtual {
        let meta = std::fs::metadata(&path).ok()?;
        let age_secs = meta
            .modified()
            .ok()
            .and_then(|m| SystemTime::now().duration_since(m).ok())
            .map(|d| d.as_secs())
            .unwrap_or(u64::MAX);
        if age_secs > DISK_CACHE_VIRTUAL_TTL_SECS {
            let _ = std::fs::remove_file(&path);
            return None;
        }
    }
    let bytes = std::fs::read(&path).ok()?;
    if bytes.len() < 24 || bytes.len() > 131_072 || !bytes.starts_with(PNG_MAGIC) {
        let _ = std::fs::remove_file(&path);
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
    Some(format!("{PNG_DATA_URL_PREFIX}{b64}"))
}

fn prune_disk_cache_dir(dir: &Path, max_files: usize, max_bytes: u64) {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return;
    };
    let mut entries: Vec<(PathBuf, u64, u64)> = Vec::new();
    let mut total_bytes: u64 = 0;
    for entry in rd.flatten() {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) != Some("png") {
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            if !meta.is_file() {
                continue;
            }
            let len = meta.len();
            let mtime = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            total_bytes = total_bytes.saturating_add(len);
            entries.push((p, mtime, len));
        }
    }
    if entries.len() <= max_files && total_bytes <= max_bytes {
        return;
    }
    entries.sort_by_key(|e| e.1);
    let mut count = entries.len();
    for (p, _, len) in entries {
        if count <= max_files && total_bytes <= max_bytes {
            break;
        }
        if std::fs::remove_file(&p).is_ok() {
            count = count.saturating_sub(1);
            total_bytes = total_bytes.saturating_sub(len);
        }
    }
}

fn write_disk_cached_icon(dir: &Path, filename: &str, data_url: &str) {
    let Some(b64) = data_url.strip_prefix(PNG_DATA_URL_PREFIX) else {
        return;
    };
    let Ok(bytes) = base64::engine::general_purpose::STANDARD.decode(b64) else {
        return;
    };
    if bytes.len() < 24 || bytes.len() > 131_072 || !bytes.starts_with(PNG_MAGIC) {
        return;
    }
    let final_path = dir.join(filename);
    let tmp_path = dir.join(format!("{filename}.{}.tmp", std::process::id()));
    if std::fs::write(&tmp_path, &bytes).is_ok() {
        if std::fs::rename(&tmp_path, &final_path).is_err() {
            let _ = std::fs::remove_file(&tmp_path);
        } else {
            let n = DISK_CACHE_WRITES.fetch_add(1, Ordering::Relaxed);
            if n % 24 == 23 {
                prune_disk_cache_dir(dir, DISK_CACHE_MAX_FILES, DISK_CACHE_MAX_BYTES);
            }
        }
    }
}

fn run_singleflight<F>(key: &str, work: F) -> Option<String>
where
    F: FnOnce() -> Option<String>,
{
    let map = IN_FLIGHT_ICONS.get_or_init(|| Mutex::new(HashMap::new()));
    let (slot, is_leader) = {
        let Ok(mut guard) = map.lock() else {
            return work();
        };
        if let Some(existing) = guard.get(key) {
            (existing.clone(), false)
        } else {
            let created: InFlightSlot = Arc::new((Mutex::new(None), Condvar::new()));
            guard.insert(key.to_string(), created.clone());
            (created, true)
        }
    };

    if !is_leader {
        let (lock, cvar) = &*slot;
        if let Ok(mut guard) = lock.lock() {
            let deadline = Instant::now() + Duration::from_secs(6);
            while guard.is_none() {
                let rem = deadline.saturating_duration_since(Instant::now());
                if rem.is_zero() {
                    break;
                }
                match cvar.wait_timeout(guard, rem) {
                    Ok((g, _)) => guard = g,
                    Err(_) => return None,
                }
            }
            if let Some(res) = guard.as_ref() {
                return res.clone();
            }
        }
        return None;
    }

    struct LeaderGuard<'a> {
        map: &'a Mutex<HashMap<String, InFlightSlot>>,
        key: String,
        slot: InFlightSlot,
        published: bool,
    }
    impl<'a> LeaderGuard<'a> {
        fn publish(&mut self, val: Option<String>) {
            let (lock, cvar) = &*self.slot;
            if let Ok(mut g) = lock.lock() {
                *g = Some(val);
                cvar.notify_all();
            }
            self.published = true;
        }
    }
    impl Drop for LeaderGuard<'_> {
        fn drop(&mut self) {
            if let Ok(mut g) = self.map.lock() {
                g.remove(&self.key);
            }
            if !self.published {
                let (lock, cvar) = &*self.slot;
                if let Ok(mut g) = lock.lock() {
                    *g = Some(None);
                    cvar.notify_all();
                }
            }
        }
    }

    let mut guard = LeaderGuard {
        map,
        key: key.to_string(),
        slot,
        published: false,
    };
    let result = work();
    guard.publish(result.clone());
    result
}

pub fn clear_negative_cache() {
    if let Some(lock) = ICON_CACHE.get() {
        if let Ok(mut guard) = lock.lock() {
            guard.clear_misses();
        }
    }
}

const ICON_CANVAS_SIZE: u32 = 128;
/// Optical target area matching the built-in macOS Dock squircles (`apps.png` / `browser.png` /
/// `terminal.png` / `settings.png`: ~104×104 solid body on a 128×128 canvas, ~9,800 opaque px²).
/// Scaling by solid visual area (ignoring faint outer shadows) keeps full squares, rounded
/// squircles, circles, wide folders, and sparse glyphs optically equal in size on the Dock & tray.
const ICON_OPTICAL_TARGET_AREA: f64 = 9800.0;
const ICON_MIN_SOLID_SPAN: f64 = 98.0;
const ICON_MAX_SOLID_SPAN: f64 = 114.0;
const ICON_MAX_DENSE_SPAN: f64 = 108.0;
const ICON_MAX_FULL_SPAN: f64 = 126.0;

pub fn normalize_icon_canvas(img: RgbaImage) -> RgbaImage {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return img;
    }
    let mut full_min_x = w;
    let mut full_min_y = h;
    let mut full_max_x = 0u32;
    let mut full_max_y = 0u32;
    let mut found_full = false;

    let mut solid_min_x = w;
    let mut solid_min_y = h;
    let mut solid_max_x = 0u32;
    let mut solid_max_y = 0u32;
    let mut found_solid = false;
    let mut solid_area = 0.0f64;
    let mut full_area = 0.0f64;

    for (x, y, px) in img.enumerate_pixels() {
        let a = px[3];
        if a >= 16 {
            full_min_x = full_min_x.min(x);
            full_min_y = full_min_y.min(y);
            full_max_x = full_max_x.max(x);
            full_max_y = full_max_y.max(y);
            full_area += (a as f64) / 255.0;
            found_full = true;
        }
        if a >= 96 {
            solid_min_x = solid_min_x.min(x);
            solid_min_y = solid_min_y.min(y);
            solid_max_x = solid_max_x.max(x);
            solid_max_y = solid_max_y.max(y);
            solid_area += (a as f64) / 255.0;
            found_solid = true;
        }
    }
    if !found_full {
        return img;
    }
    let full_w = (full_max_x - full_min_x + 1) as f64;
    let full_h = (full_max_y - full_min_y + 1) as f64;
    let (s_min_x, s_min_y, s_max_x, s_max_y, eff_area) = if found_solid && solid_area >= 4.0 {
        (solid_min_x, solid_min_y, solid_max_x, solid_max_y, solid_area)
    } else {
        (full_min_x, full_min_y, full_max_x, full_max_y, full_area)
    };
    let solid_w = (s_max_x - s_min_x + 1) as f64;
    let solid_h = (s_max_y - s_min_y + 1) as f64;
    let solid_longest = solid_w.max(solid_h).max(1.0);
    let fill_ratio = (eff_area / (solid_w * solid_h).max(1.0)).clamp(0.15, 1.0);
    let aspect = solid_longest / solid_w.min(solid_h).max(1.0);

    // Equalize perceived visual weight across squares, squircles, circles, and irregular icons.
    let area_scale = (ICON_OPTICAL_TARGET_AREA / eff_area.max(1.0)).sqrt();
    let max_solid_span = if fill_ratio >= 0.80 && aspect >= 1.15 {
        ICON_MAX_DENSE_SPAN
    } else {
        ICON_MAX_SOLID_SPAN
    };
    let mut scale = area_scale.clamp(
        ICON_MIN_SOLID_SPAN / solid_longest,
        max_solid_span / solid_longest,
    );
    // Keep soft shadows / anti-aliased fringes safely inside the 128×128 canvas without clipping.
    let full_longest = full_w.max(full_h).max(1.0);
    scale = scale.min(ICON_MAX_FULL_SPAN / full_longest);

    let crop_w = full_max_x - full_min_x + 1;
    let crop_h = full_max_y - full_min_y + 1;
    let cropped = image::imageops::crop_imm(&img, full_min_x, full_min_y, crop_w, crop_h).to_image();
    let dst_w = ((full_w * scale).round() as u32).clamp(1, ICON_CANVAS_SIZE);
    let dst_h = ((full_h * scale).round() as u32).clamp(1, ICON_CANVAS_SIZE);
    let resized = image::imageops::resize(&cropped, dst_w, dst_h, FilterType::Lanczos3);

    // Center the icon on its solid visual body center (not skewed by an asymmetric drop shadow).
    let solid_cx_in_crop = ((s_min_x - full_min_x) as f64 + solid_w * 0.5) * scale;
    let solid_cy_in_crop = ((s_min_y - full_min_y) as f64 + solid_h * 0.5) * scale;
    let max_off_x = (ICON_CANVAS_SIZE.saturating_sub(dst_w)) as i64;
    let max_off_y = (ICON_CANVAS_SIZE.saturating_sub(dst_h)) as i64;
    let off_x = ((ICON_CANVAS_SIZE as f64 * 0.5 - solid_cx_in_crop).round() as i64).clamp(0, max_off_x);
    let off_y = ((ICON_CANVAS_SIZE as f64 * 0.5 - solid_cy_in_crop).round() as i64).clamp(0, max_off_y);

    let mut canvas = RgbaImage::new(ICON_CANVAS_SIZE, ICON_CANVAS_SIZE);
    image::imageops::overlay(&mut canvas, &resized, off_x, off_y);
    canvas
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn encode_rgba_png_data_url(width: u32, height: u32, rgba: Vec<u8>) -> Option<String> {
    let img = RgbaImage::from_raw(width, height, rgba)?;
    let mut out = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(img)
        .write_to(&mut out, ImageFormat::Png)
        .ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(out.into_inner());
    Some(format!("data:image/png;base64,{b64}"))
}

#[cfg_attr(not(windows), allow(dead_code))]
fn encode_normalized_rgba_png_data_url(width: u32, height: u32, rgba: Vec<u8>) -> Option<String> {
    let img = RgbaImage::from_raw(width, height, rgba)?;
    let normalized = normalize_icon_canvas(img);
    let mut out = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(normalized)
        .write_to(&mut out, ImageFormat::Png)
        .ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(out.into_inner());
    Some(format!("data:image/png;base64,{b64}"))
}

pub fn decode_custom_icon_bytes(bytes: &[u8]) -> Result<String, String> {
    if bytes.is_empty() || bytes.len() > 8 * 1024 * 1024 {
        return Err("图标文件大小超出限制（最大 8 MB）".to_string());
    }
    let decoded = image::load_from_memory(bytes).map_err(|_| "不支持的图片格式或文件已损坏".to_string())?;
    let (w, h) = (decoded.width(), decoded.height());
    if w == 0 || h == 0 || w > 4096 || h > 4096 {
        return Err("图片尺寸超出限制".to_string());
    }
    let normalized = normalize_icon_canvas(decoded.to_rgba8());
    let mut out = Cursor::new(Vec::new());
    DynamicImage::ImageRgba8(normalized)
        .write_to(&mut out, ImageFormat::Png)
        .map_err(|_| "图标编码失败".to_string())?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(out.into_inner());
    Ok(format!("data:image/png;base64,{b64}"))
}

pub fn decode_custom_icon_file(file_path: &str) -> Result<String, String> {
    let bytes = std::fs::read(file_path).map_err(|_| "无法读取图标文件".to_string())?;
    decode_custom_icon_bytes(&bytes)
}

pub fn detect_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 8 && &bytes[..8] == b"\x89PNG\r\n\x1a\n" {
        return Some("image/png");
    }
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        return Some("image/jpeg");
    }
    if bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes.len() >= 6 && (&bytes[..6] == b"GIF87a" || &bytes[..6] == b"GIF89a") {
        return Some("image/gif");
    }
    if bytes.len() >= 2 && &bytes[..2] == b"BM" {
        return Some("image/bmp");
    }
    None
}

pub fn encode_image_data_url_bytes(bytes: &[u8]) -> Result<String, String> {
    if bytes.is_empty() || bytes.len() > 12 * 1024 * 1024 {
        return Err("图片文件大小超出限制（最大 12 MB）".to_string());
    }
    let Some(mime) = detect_image_mime(bytes) else {
        return Err("仅支持拖入 PNG、JPG、WebP、GIF 或 BMP 图片".to_string());
    };
    let b64 = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{b64}"))
}

pub fn load_image_data_url_file(file_path: &str) -> Result<String, String> {
    let bytes = std::fs::read(file_path).map_err(|_| "无法读取图片文件".to_string())?;
    encode_image_data_url_bytes(&bytes)
}

/// Returns true when `path` points directly to a standalone raster/icon image file.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn is_direct_image_icon_path(path: &str) -> bool {
    let low = path.trim().to_ascii_lowercase();
    low.ends_with(".ico")
        || low.ends_with(".png")
        || low.ends_with(".bmp")
        || low.ends_with(".jpg")
        || low.ends_with(".jpeg")
        || low.ends_with(".webp")
}

/// Parses a Windows `.url` Internet Shortcut (Steam / Epic / Ubisoft / GOG / web shortcuts)
/// and extracts `(IconFile, IconIndex)` if present. Handles UTF-8, UTF-16 LE/BE BOM, and
/// ANSI/GBK-safe lossy decoding.
pub fn parse_url_shortcut_icon(raw_bytes: &[u8]) -> Option<(String, i32)> {
    if raw_bytes.is_empty() || raw_bytes.len() > 256 * 1024 {
        return None;
    }
    let text = if raw_bytes.len() >= 2 && raw_bytes[0] == 0xFF && raw_bytes[1] == 0xFE {
        let u16s: Vec<u16> = raw_bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else if raw_bytes.len() >= 2 && raw_bytes[0] == 0xFE && raw_bytes[1] == 0xFF {
        let u16s: Vec<u16> = raw_bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_be_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else {
        let slice = raw_bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]).unwrap_or(raw_bytes);
        String::from_utf8_lossy(slice).into_owned()
    };

    let mut icon_file: Option<String> = None;
    let mut icon_index: i32 = 0;
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with(';') || trimmed.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim();
            let val = v.trim().trim_matches('"').trim();
            if key.eq_ignore_ascii_case("IconFile") && !val.is_empty() {
                icon_file = Some(crate::win_shell::expand_windows_env_vars(val));
            } else if key.eq_ignore_ascii_case("IconIndex") {
                if let Ok(idx) = val.parse::<i32>() {
                    icon_index = idx;
                }
            }
        }
    }
    icon_file.map(|f| (f, icon_index))
}

/// Converts a 32-bit BGRA (premultiplied PARGB from `IShellItemImageFactory`) buffer into
/// straight RGBA, rejecting completely transparent/blank bitmaps so fallback extractors run.
pub fn unpremultiply_bgra_to_rgba(bgra: &[u8]) -> Option<Vec<u8>> {
    if bgra.is_empty() || bgra.len() % 4 != 0 {
        return None;
    }
    let any_alpha = bgra.chunks_exact(4).any(|px| px[3] != 0);
    let mut rgba = Vec::with_capacity(bgra.len());
    let mut any_visible = false;
    for px in bgra.chunks_exact(4) {
        let b = px[0];
        let g = px[1];
        let r = px[2];
        let a = if any_alpha { px[3] } else { 255 };
        let (sr, sg, sb) = if any_alpha && a > 0 && a < 255 {
            let af = a as u32;
            (
                (((r as u32) * 255 + af / 2) / af).min(255) as u8,
                (((g as u32) * 255 + af / 2) / af).min(255) as u8,
                (((b as u32) * 255 + af / 2) / af).min(255) as u8,
            )
        } else {
            (r, g, b)
        };
        if a >= 16 {
            any_visible = true;
        }
        rgba.extend_from_slice(&[sr, sg, sb, a]);
    }
    if !any_visible {
        return None;
    }
    Some(rgba)
}

/// Converts an `HICON`'s 32-bit `hbmColor` BGRA buffer (plus optional 32-bit `hbmMask` BGRA
/// buffer for legacy 24-bit/8-bit icons whose alpha channel is all zero) into straight RGBA.
pub fn combine_hicon_color_and_mask_to_rgba(
    color_bgra: &[u8],
    mask_bgra: Option<&[u8]>,
) -> Option<Vec<u8>> {
    if color_bgra.is_empty() || color_bgra.len() % 4 != 0 {
        return None;
    }
    let any_alpha = color_bgra.chunks_exact(4).any(|px| px[3] != 0);
    let mask = mask_bgra.filter(|m| m.len() == color_bgra.len());
    let mut rgba = Vec::with_capacity(color_bgra.len());
    let mut any_visible = false;
    for (idx, px) in color_bgra.chunks_exact(4).enumerate() {
        let b = px[0];
        let g = px[1];
        let r = px[2];
        let a = if any_alpha {
            px[3]
        } else if let Some(m) = mask {
            let m_px = &m[idx * 4..idx * 4 + 4];
            if m_px[2] > 127 || m_px[1] > 127 || m_px[0] > 127 {
                0
            } else {
                255
            }
        } else {
            255
        };
        if a >= 16 {
            any_visible = true;
        }
        rgba.extend_from_slice(&[r, g, b, a]);
    }
    if !any_visible {
        return None;
    }
    Some(rgba)
}

#[cfg_attr(not(windows), allow(dead_code))]
fn load_direct_image_icon_file(file_path: &str) -> Option<String> {
    decode_custom_icon_file(file_path).ok()
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use std::sync::{mpsc, Arc};
    use windows::core::{Interface, GUID, HSTRING, PCWSTR};
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP,
    };
    use windows::Win32::Storage::FileSystem::FILE_FLAGS_AND_ATTRIBUTES;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IPersistFile,
        CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, STGM_READ,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::UI::Shell::{
        ExtractIconExW, IShellItem2, IShellItemImageFactory, IShellLinkW,
        SHCreateItemFromParsingName, SHGetFileInfoW, ShellLink, SHFILEINFOW, SHGFI_ICON,
        SHGFI_LARGEICON, SIIGBF, SIIGBF_BIGGERSIZEOK, SIIGBF_ICONONLY, SIIGBF_RESIZETOFIT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        DestroyIcon, GetIconInfo, PrivateExtractIconsW, HICON, ICONINFO,
    };

    type StaJob = (String, mpsc::Sender<Option<String>>);

    struct StaIconPool {
        tx: Mutex<mpsc::Sender<StaJob>>,
    }

    static STA_ICON_POOL: OnceLock<StaIconPool> = OnceLock::new();

    fn sta_pool() -> &'static StaIconPool {
        STA_ICON_POOL.get_or_init(|| {
            let (tx, rx) = mpsc::channel::<StaJob>();
            let shared_rx = Arc::new(Mutex::new(rx));
            for idx in 0..2 {
                let rx_clone = Arc::clone(&shared_rx);
                let _ = std::thread::Builder::new()
                    .name(format!("lume-icon-sta-{idx}"))
                    .spawn(move || unsafe {
                        let com_ok = CoInitializeEx(
                            None,
                            COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE,
                        )
                        .is_ok();
                        loop {
                            let job = {
                                let Ok(guard) = rx_clone.lock() else {
                                    break;
                                };
                                guard.recv()
                            };
                            let Ok((target, reply)) = job else {
                                break;
                            };
                            let icon = extract_on_sta_thread(&target);
                            let _ = reply.send(icon);
                        }
                        if com_ok {
                            CoUninitialize();
                        }
                    });
            }
            StaIconPool { tx: Mutex::new(tx) }
        })
    }

    pub fn extract_windows_icon_uncached(target: &str) -> Option<String> {
        let trimmed = target.trim();
        if trimmed.is_empty() {
            return None;
        }
        let low = trimmed.to_ascii_lowercase();
        if low.starts_with("http://")
            || low.starts_with("https://")
            || low.starts_with("ms-")
            || low.starts_with("lume-action:")
            || low.starts_with("preview:")
        {
            return None;
        }
        let (reply_tx, reply_rx) = mpsc::channel();
        {
            let Ok(sender) = sta_pool().tx.lock() else {
                return None;
            };
            if sender.send((trimmed.to_string(), reply_tx)).is_err() {
                return None;
            }
        }
        reply_rx.recv_timeout(Duration::from_secs(4)).ok().flatten()
    }

    unsafe fn read_hbitmap_32bit_bgra(hbm: HBITMAP) -> Option<(u32, u32, Vec<u8>)> {
        if hbm.is_invalid() {
            return None;
        }
        let mut bm = BITMAP::default();
        let got_obj = GetObjectW(
            hbm,
            std::mem::size_of::<BITMAP>() as i32,
            Some(&mut bm as *mut BITMAP as *mut _),
        );
        if got_obj == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 || bm.bmWidth > 4096 || bm.bmHeight > 4096 {
            return None;
        }
        let width = bm.bmWidth as u32;
        let height = bm.bmHeight as u32;
        let mut bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: width as i32,
                biHeight: -(height as i32), // top-down DIB
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };
        let mut bgra = vec![0u8; (width * height * 4) as usize];
        let hdc = CreateCompatibleDC(None);
        let lines = GetDIBits(
            hdc,
            hbm,
            0,
            height,
            Some(bgra.as_mut_ptr() as *mut _),
            &mut bmi,
            DIB_RGB_COLORS,
        );
        let _ = DeleteDC(hdc);
        if lines == 0 {
            return None;
        }
        Some((width, height, bgra))
    }

    unsafe fn hicon_to_png_data_url(hicon: HICON) -> Option<String> {
        if hicon.is_invalid() {
            return None;
        }
        let mut ii = ICONINFO::default();
        if GetIconInfo(hicon, &mut ii).is_err() {
            return None;
        }
        let result = if !ii.hbmColor.is_invalid() {
            read_hbitmap_32bit_bgra(ii.hbmColor).and_then(|(w, h, color_bgra)| {
                let any_alpha = color_bgra.chunks_exact(4).any(|px| px[3] != 0);
                let mask_opt = if !any_alpha && !ii.hbmMask.is_invalid() {
                    read_hbitmap_32bit_bgra(ii.hbmMask)
                        .filter(|(mw, mh, _)| *mw == w && *mh == h)
                        .map(|(_, _, buf)| buf)
                } else {
                    None
                };
                let rgba = combine_hicon_color_and_mask_to_rgba(&color_bgra, mask_opt.as_deref())?;
                encode_normalized_rgba_png_data_url(w, h, rgba)
            })
        } else {
            None
        };
        if !ii.hbmColor.is_invalid() {
            let _ = DeleteObject(ii.hbmColor);
        }
        if !ii.hbmMask.is_invalid() {
            let _ = DeleteObject(ii.hbmMask);
        }
        result
    }

    fn extract_via_shell_item_image_factory(parsing_name: &str, size_px: i32, flags: SIIGBF) -> Option<String> {
        unsafe {
            let wide = HSTRING::from(parsing_name);
            let factory: IShellItemImageFactory =
                SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).ok()?;
            let hbm: HBITMAP = factory
                .GetImage(
                    SIZE {
                        cx: size_px,
                        cy: size_px,
                    },
                    flags,
                )
                .ok()?;
            let dib = read_hbitmap_32bit_bgra(hbm);
            let _ = DeleteObject(hbm);
            let (width, height, bgra) = dib?;
            let rgba = unpremultiply_bgra_to_rgba(&bgra)?;
            encode_normalized_rgba_png_data_url(width, height, rgba)
        }
    }

    fn extract_icon_from_pe_or_ico(path: &str, index: i32) -> Option<String> {
        if is_direct_image_icon_path(path) && index == 0 {
            if let Some(encoded) = load_direct_image_icon_file(path) {
                return Some(encoded);
            }
        }
        let wide_units: Vec<u16> = OsStr::new(path).encode_wide().collect();
        if wide_units.len() < 260 {
            let mut fixed = [0u16; 260];
            fixed[..wide_units.len()].copy_from_slice(&wide_units);
            for size in [128i32, 64i32, 48i32] {
                let mut icons = [HICON::default(); 1];
                let count = unsafe {
                    PrivateExtractIconsW(&fixed, index, size, size, Some(&mut icons), None, 0)
                };
                if count > 0 && count != u32::MAX && !icons[0].is_invalid() {
                    let out = unsafe { hicon_to_png_data_url(icons[0]) };
                    let _ = unsafe { DestroyIcon(icons[0]) };
                    if out.is_some() {
                        return out;
                    }
                }
            }
        }
        let wide = HSTRING::from(path);
        let mut large = HICON::default();
        let extracted = unsafe {
            ExtractIconExW(PCWSTR(wide.as_ptr()), index, Some(&mut large), None, 1)
        };
        if extracted > 0 && !large.is_invalid() {
            let out = unsafe { hicon_to_png_data_url(large) };
            let _ = unsafe { DestroyIcon(large) };
            if out.is_some() {
                return out;
            }
        }
        None
    }

    fn extract_via_shgetfileinfo(path: &str) -> Option<String> {
        unsafe {
            let wide = HSTRING::from(path);
            let mut sfi = SHFILEINFOW::default();
            let ok = SHGetFileInfoW(
                PCWSTR(wide.as_ptr()),
                FILE_FLAGS_AND_ATTRIBUTES(0),
                Some(&mut sfi),
                std::mem::size_of::<SHFILEINFOW>() as u32,
                SHGFI_ICON | SHGFI_LARGEICON,
            );
            if ok == 0 || sfi.hIcon.is_invalid() {
                return None;
            }
            let out = hicon_to_png_data_url(sfi.hIcon);
            let _ = DestroyIcon(sfi.hIcon);
            out
        }
    }

    fn resolve_relative_icon_path(raw: &str, base_file: &str, working_dir: Option<&str>) -> Option<String> {
        let expanded = crate::win_shell::expand_windows_env_vars(raw)
            .trim()
            .trim_matches('"')
            .to_string();
        if expanded.is_empty() {
            return None;
        }
        let p = Path::new(&expanded);
        if p.exists() {
            return Some(expanded);
        }
        if !p.is_absolute() {
            if let Some(wd) = working_dir.filter(|w| !w.trim().is_empty()) {
                let cand = Path::new(wd).join(&expanded);
                if cand.exists() {
                    return Some(cand.to_string_lossy().to_string());
                }
            }
            if let Some(parent) = Path::new(base_file).parent() {
                let cand = parent.join(&expanded);
                if cand.exists() {
                    return Some(cand.to_string_lossy().to_string());
                }
            }
        }
        None
    }

    fn extract_url_shortcut_icon(url_path: &str) -> Option<String> {
        if let Ok(bytes) = std::fs::read(url_path) {
            if let Some((icon_file_raw, icon_index)) = parse_url_shortcut_icon(&bytes) {
                if let Some(resolved_icon) = resolve_relative_icon_path(&icon_file_raw, url_path, None) {
                    if let Some(encoded) = extract_icon_from_pe_or_ico(&resolved_icon, icon_index) {
                        return Some(encoded);
                    }
                    if let Some(encoded) = extract_via_shell_item_image_factory(
                        &resolved_icon,
                        128,
                        SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK,
                    ) {
                        return Some(encoded);
                    }
                }
            }
        }
        extract_via_shell_item_image_factory(url_path, 128, SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK)
            .or_else(|| extract_via_shgetfileinfo(url_path))
    }

    struct LnkIconMetadata {
        icon_path: Option<String>,
        icon_index: i32,
        target_path: Option<String>,
        app_id: Option<String>,
    }

    fn inspect_lnk_for_icon(lnk_path: &str) -> Option<LnkIconMetadata> {
        const PKEY_LINK_TARGET_PARSING_PATH: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0xB9B4B3FC_2B51_4A42_B5D8_324146AFCF25),
            pid: 2,
        };
        const PKEY_APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3),
            pid: 5,
        };
        unsafe {
            let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).ok()?;
            let persist: IPersistFile = link.cast().ok()?;
            let wide = HSTRING::from(lnk_path);
            persist.Load(PCWSTR(wide.as_ptr()), STGM_READ).ok()?;

            let mut wd_buf = [0u16; 1024];
            let _ = link.GetWorkingDirectory(&mut wd_buf);
            let wd_len = wd_buf.iter().position(|&c| c == 0).unwrap_or(wd_buf.len());
            let wd = crate::win_shell::expand_windows_env_vars(
                &String::from_utf16_lossy(&wd_buf[..wd_len]),
            );

            let mut icon_buf = [0u16; 1024];
            let mut icon_index = 0i32;
            let raw_icon = if link.GetIconLocation(&mut icon_buf, &mut icon_index).is_ok() {
                let len = icon_buf.iter().position(|&c| c == 0).unwrap_or(icon_buf.len());
                String::from_utf16_lossy(&icon_buf[..len]).trim().to_string()
            } else {
                String::new()
            };
            let icon_path = resolve_relative_icon_path(&raw_icon, lnk_path, Some(&wd));

            let mut target_buf = [0u16; 1024];
            let mut fd = std::mem::zeroed();
            let mut raw_target = if link.GetPath(&mut target_buf, &mut fd, 0).is_ok() {
                let len = target_buf.iter().position(|&c| c == 0).unwrap_or(target_buf.len());
                String::from_utf16_lossy(&target_buf[..len]).trim().to_string()
            } else {
                String::new()
            };

            let mut app_id: Option<String> = None;
            let item_res: windows::core::Result<IShellItem2> =
                SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None);
            if let Ok(item) = item_res {
                if raw_target.is_empty() {
                    if let Ok(pw) = item.GetString(&PKEY_LINK_TARGET_PARSING_PATH) {
                        let s = pw.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(pw.0 as *const _));
                        raw_target = s.trim().to_string();
                    }
                }
                if let Ok(pw) = item.GetString(&PKEY_APP_USER_MODEL_ID) {
                    let s = pw.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pw.0 as *const _));
                    if !s.trim().is_empty() {
                        app_id = Some(s.trim().to_string());
                    }
                }
            }
            let target_path = if raw_target.is_empty() {
                None
            } else {
                let expanded = crate::win_apps::expand_known_folder_guid_path(&raw_target)
                    .unwrap_or_else(|| crate::win_shell::expand_windows_env_vars(&raw_target));
                if Path::new(&expanded).exists() {
                    Some(expanded)
                } else {
                    None
                }
            };

            Some(LnkIconMetadata {
                icon_path,
                icon_index,
                target_path,
                app_id,
            })
        }
    }

    fn extract_apps_folder_icon(app_id: &str) -> Option<String> {
        let parsing = format!("shell:AppsFolder\\{app_id}");
        // 1) Transparent-background UWP/Win32 icon when available (cleanest on glass Dock).
        if let Some(icon) = extract_via_shell_item_image_factory(
            &parsing,
            128,
            SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK,
        ) {
            return Some(icon);
        }
        // 2) Many Microsoft Store / MSIX packages only expose artwork without SIIGBF_ICONONLY.
        if let Some(icon) =
            extract_via_shell_item_image_factory(&parsing, 128, SIIGBF_BIGGERSIZEOK)
        {
            return Some(icon);
        }
        // 3) Legacy Store packages with only 44–64px assets.
        if let Some(icon) = extract_via_shell_item_image_factory(&parsing, 64, SIIGBF_RESIZETOFIT) {
            return Some(icon);
        }
        // 4) Packaged/KnownFolder Win32 executables (`{GUID}\...\app.exe`).
        let exe_candidate = crate::win_apps::expand_known_folder_guid_path(app_id).or_else(|| {
            if app_id.to_ascii_lowercase().ends_with(".exe") {
                Some(crate::win_shell::expand_windows_env_vars(app_id))
            } else {
                None
            }
        });
        if let Some(exe) = exe_candidate.filter(|p| Path::new(p).is_file()) {
            return extract_direct_file_icon(&exe);
        }
        None
    }

    fn extract_lnk_shortcut_icon(lnk_path: &str) -> Option<String> {
        let meta = inspect_lnk_for_icon(lnk_path);
        // 1) Explicit custom IconLocation (crucial for Chrome/Edge PWAs, game launchers, Squirrel).
        if let Some(ref m) = meta {
            if let Some(ref icon_file) = m.icon_path {
                let low = icon_file.to_ascii_lowercase();
                let is_generic_shell32_zero = low.ends_with("\\shell32.dll") && m.icon_index == 0;
                if !is_generic_shell32_zero {
                    if let Some(encoded) = extract_icon_from_pe_or_ico(icon_file, m.icon_index) {
                        return Some(encoded);
                    }
                }
            }
        }
        // 2) Windows Shell icon factory on the `.lnk` itself.
        if let Some(encoded) = extract_via_shell_item_image_factory(
            lnk_path,
            128,
            SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK,
        ) {
            return Some(encoded);
        }
        // 3) Target executable / file fallback (rescues broken/OneDrive/Squirrel shortcuts).
        if let Some(ref m) = meta {
            if let Some(ref target_file) = m.target_path {
                if let Some(encoded) = extract_direct_file_icon(target_file) {
                    return Some(encoded);
                }
            }
            if let Some(ref app_id) = m.app_id {
                if let Some(encoded) = extract_apps_folder_icon(app_id) {
                    return Some(encoded);
                }
            }
        }
        // 4) Classic SHGetFileInfoW fallback.
        extract_via_shgetfileinfo(lnk_path)
    }

    fn extract_direct_file_icon(path: &str) -> Option<String> {
        if is_direct_image_icon_path(path) && Path::new(path).is_file() {
            if let Some(encoded) = load_direct_image_icon_file(path) {
                return Some(encoded);
            }
        }
        if let Some(encoded) = extract_via_shell_item_image_factory(
            path,
            128,
            SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK,
        ) {
            return Some(encoded);
        }
        let low = path.to_ascii_lowercase();
        if (low.ends_with(".exe")
            || low.ends_with(".dll")
            || low.ends_with(".scr")
            || low.ends_with(".cpl")
            || low.ends_with(".ico"))
            && Path::new(path).is_file()
        {
            if let Some(encoded) = extract_icon_from_pe_or_ico(path, 0) {
                return Some(encoded);
            }
        }
        if let Some(encoded) = extract_via_shell_item_image_factory(path, 128, SIIGBF_RESIZETOFIT) {
            return Some(encoded);
        }
        extract_via_shgetfileinfo(path)
    }

    fn extract_on_sta_thread(target: &str) -> Option<String> {
        if let Some(app_id) = target.strip_prefix("apps-folder:") {
            return extract_apps_folder_icon(app_id.trim());
        }
        let expanded = crate::win_apps::expand_known_folder_guid_path(target)
            .unwrap_or_else(|| crate::win_shell::expand_windows_env_vars(target));
        let normalized = crate::win_shell::normalize_windows_reveal_path(&expanded);
        if normalized.is_empty() {
            return None;
        }
        let low = normalized.to_ascii_lowercase();
        if low.ends_with(".url") {
            return extract_url_shortcut_icon(&normalized);
        }
        if low.ends_with(".lnk") {
            return extract_lnk_shortcut_icon(&normalized);
        }
        extract_direct_file_icon(&normalized)
    }
}

#[cfg(windows)]
fn extract_windows_icon_uncached(target: &str) -> Option<String> {
    platform::extract_windows_icon_uncached(target)
}

#[cfg(not(windows))]
fn extract_windows_icon_uncached(_target: &str) -> Option<String> {
    None
}

pub fn get_icon_cached(target: &str) -> Option<String> {
    let key = target.trim().to_ascii_lowercase();
    if key.is_empty() {
        return None;
    }
    let cache = ICON_CACHE.get_or_init(|| Mutex::new(IconCache::new()));
    if let Ok(guard) = cache.lock() {
        if let Some(hit) = guard.get(&key) {
            return hit;
        }
    }
    run_singleflight(&key, || {
        if let Ok(guard) = cache.lock() {
            if let Some(hit) = guard.get(&key) {
                return hit;
            }
        }
        let disk_info = current_disk_cache_dir().map(|dir| {
            let (mtime, size, is_virtual) = stat_target_fingerprint(target);
            let filename = compute_disk_cache_filename(target, mtime, size);
            (dir, filename, is_virtual)
        });
        if let Some((ref dir, ref filename, is_virtual)) = disk_info {
            if let Some(hit) = read_disk_cached_icon(dir, filename, is_virtual) {
                if let Ok(mut guard) = cache.lock() {
                    guard.insert(key.clone(), Some(hit.clone()));
                }
                return Some(hit);
            }
        }
        let extracted = extract_windows_icon_uncached(target);
        if let Some(ref data_url) = extracted {
            if let Some((ref dir, ref filename, _)) = disk_info {
                write_disk_cached_icon(dir, filename, data_url);
            }
        }
        if let Ok(mut guard) = cache.lock() {
            guard.insert(key.clone(), extracted.clone());
        }
        extracted
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn encodes_rgba_png_preserving_alpha() {
        let data_url = encode_rgba_png_data_url(2, 2, vec![255, 0, 0, 128, 0, 255, 0, 255, 0, 0, 255, 0, 255, 255, 255, 255]).unwrap();
        assert!(data_url.starts_with("data:image/png;base64,"));
        let raw = base64::engine::general_purpose::STANDARD
            .decode(data_url.trim_start_matches("data:image/png;base64,"))
            .unwrap();
        let img = image::load_from_memory(&raw).unwrap().to_rgba8();
        assert_eq!(img.get_pixel(0, 0).0, [255, 0, 0, 128]);
        assert_eq!(img.get_pixel(0, 1).0, [0, 0, 255, 0]);
    }

    #[test]
    fn normalizes_oversized_and_undersized_icons_to_uniform_optical_fill() {
        let solid_bbox = |img: &RgbaImage| -> (u32, u32, u32, u32) {
            let (mut x0, mut y0, mut x1, mut y1) = (img.width(), img.height(), 0, 0);
            for (x, y, px) in img.enumerate_pixels() {
                if px[3] >= 96 {
                    x0 = x0.min(x);
                    y0 = y0.min(y);
                    x1 = x1.max(x);
                    y1 = y1.max(y);
                }
            }
            (x0, y0, x1, y1)
        };
        let span = |b: (u32, u32, u32, u32)| (b.2 - b.0 + 1, b.3 - b.1 + 1);

        // 1. Full-bleed 128x128 square shrinks to ~99x99 optical weight matching macOS squircles.
        let full_bleed = RgbaImage::from_pixel(128, 128, image::Rgba([20, 120, 240, 255]));
        let norm_full = normalize_icon_canvas(full_bleed);
        assert_eq!(norm_full.dimensions(), (128, 128));
        let full_span = span(solid_bbox(&norm_full));
        assert!((98..=102).contains(&full_span.0) && full_span.0 == full_span.1, "{full_span:?}");

        // 2. Tiny 32x32 legacy square scales up to the exact same optical size as full-bleed.
        let mut tiny = RgbaImage::new(128, 128);
        for y in 48..80 {
            for x in 48..80 {
                tiny.put_pixel(x, y, image::Rgba([240, 90, 40, 255]));
            }
        }
        let norm_tiny = normalize_icon_canvas(tiny);
        let tiny_span = span(solid_bbox(&norm_tiny));
        assert_eq!(tiny_span, full_span);

        // 3. Circular icons (Chrome/Edge/Steam) receive ~10% wider diameter so visual mass matches squares.
        let mut circle = RgbaImage::new(128, 128);
        for y in 0..128i32 {
            for x in 0..128i32 {
                let dx = x - 64;
                let dy = y - 64;
                if dx * dx + dy * dy <= 52 * 52 {
                    circle.put_pixel(x as u32, y as u32, image::Rgba([40, 190, 90, 255]));
                }
            }
        }
        let norm_circle = normalize_icon_canvas(circle);
        let circle_span = span(solid_bbox(&norm_circle));
        assert!(
            circle_span.0 >= full_span.0 + 8 && circle_span.0 <= 114,
            "circle {circle_span:?} should optically balance square {full_span:?}"
        );

        // 4. Faint outer drop shadow (alpha=36) must NOT shrink the solid icon body.
        let mut shadowed = RgbaImage::new(128, 128);
        for y in 16..118 {
            for x in 20..108 {
                shadowed.put_pixel(x, y, image::Rgba([0, 0, 0, 36]));
            }
        }
        for y in 24..104 {
            for x in 24..104 {
                shadowed.put_pixel(x, y, image::Rgba([255, 255, 255, 255]));
            }
        }
        let norm_shadowed = normalize_icon_canvas(shadowed);
        let shadowed_span = span(solid_bbox(&norm_shadowed));
        assert!(
            (96..=104).contains(&shadowed_span.0),
            "shadowed solid core should stay full optical size, got {shadowed_span:?}"
        );
    }

    #[test]
    fn url_shortcut_parser_handles_steam_utf8_and_utf16_shortcuts() {
        let steam_url = b"[InternetShortcut]\r\nURL=steam://rungameid/2358720\r\nIconIndex=0\r\nIconFile=C:\\Program Files (x86)\\Steam\\steam\\games\\b1.ico\r\n";
        assert_eq!(
            parse_url_shortcut_icon(steam_url),
            Some(("C:\\Program Files (x86)\\Steam\\steam\\games\\b1.ico".into(), 0))
        );

        let utf16_text = "[InternetShortcut]\r\nIconFile=\"D:\\Games\\Icon.dll\"\r\nIconIndex=3\r\n";
        let mut utf16_bytes = vec![0xFF, 0xFE];
        for unit in utf16_text.encode_utf16() {
            utf16_bytes.extend_from_slice(&unit.to_le_bytes());
        }
        assert_eq!(
            parse_url_shortcut_icon(&utf16_bytes),
            Some(("D:\\Games\\Icon.dll".into(), 3))
        );
        assert!(is_direct_image_icon_path("C:\\Steam\\games\\b1.ico"));
        assert!(!is_direct_image_icon_path("C:\\Windows\\notepad.exe"));
        assert_eq!(parse_url_shortcut_icon(b"[InternetShortcut]\nURL=https://example.com\n"), None);
    }

    #[test]
    fn bgra_unpremultiply_and_hicon_mask_preserve_transparency_and_reject_blank() {
        // Premultiplied semi-transparent red (r=128 at a=128 -> straight r=255)
        let pargb = vec![0, 0, 128, 128, 0, 0, 0, 0];
        let rgba = unpremultiply_bgra_to_rgba(&pargb).unwrap();
        assert_eq!(rgba, vec![255, 0, 0, 128, 0, 0, 0, 0]);

        // Completely transparent 1-pixel bitmap must return None so fallback runs
        assert!(unpremultiply_bgra_to_rgba(&[0, 0, 0, 0, 10, 20, 30, 0]).is_some()); // all-zero alpha = opaque legacy 24-bit
        assert!(unpremultiply_bgra_to_rgba(&[0, 0, 0, 5, 0, 0, 0, 0]).is_none()); // sub-threshold alpha = blank

        // Legacy 24-bit HICON color (alpha=0) + 1-bit mask (white=transparent, black=opaque)
        let color = vec![10, 20, 30, 0, 200, 100, 50, 0];
        let mask = vec![255, 255, 255, 0, 0, 0, 0, 0];
        let combined = combine_hicon_color_and_mask_to_rgba(&color, Some(&mask)).unwrap();
        assert_eq!(combined, vec![30, 20, 10, 0, 50, 100, 200, 255]);
    }

    #[test]
    fn detect_image_mime_and_encode_data_url_validate_magic_bytes() {
        assert_eq!(detect_image_mime(b"\x89PNG\r\n\x1a\n1234"), Some("image/png"));
        assert_eq!(detect_image_mime(b"\xFF\xD8\xFF\xE0"), Some("image/jpeg"));
        assert_eq!(detect_image_mime(b"RIFF\x00\x00\x00\x00WEBP"), Some("image/webp"));
        assert_eq!(detect_image_mime(b"not-an-image"), None);
        let url = encode_image_data_url_bytes(b"\x89PNG\r\n\x1a\n\x00").unwrap();
        assert!(url.starts_with("data:image/png;base64,"));
        assert!(encode_image_data_url_bytes(b"hello world").is_err());
    }

    #[test]
    fn disk_cache_roundtrip_invalidation_and_pruning() {
        let f1 = compute_disk_cache_filename("C:\\Apps\\Chrome.exe", Some(1000), Some(2048));
        let f2 = compute_disk_cache_filename("c:\\apps\\chrome.exe", Some(1000), Some(2048));
        let f3 = compute_disk_cache_filename("C:\\Apps\\Chrome.exe", Some(1001), Some(2048));
        assert_eq!(f1, f2, "cache key must be case-insensitive");
        assert_ne!(f1, f3, "mtime change must invalidate cached icon filename");

        let dir = std::env::temp_dir().join(format!(
            "lume-icon-cache-test-{}-{}",
            std::process::id(),
            fnv1a_64(f1.as_bytes())
        ));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let data_url =
            encode_rgba_png_data_url(2, 2, vec![10, 20, 30, 255, 40, 50, 60, 255, 70, 80, 90, 255, 100, 110, 120, 255])
                .unwrap();
        write_disk_cached_icon(&dir, &f1, &data_url);
        let read_back = read_disk_cached_icon(&dir, &f1, false).expect("cached icon should read back");
        assert_eq!(read_back, data_url);

        // Write 2 more distinct files and prune down to max 2 files
        let f4 = compute_disk_cache_filename("C:\\Apps\\Edge.exe", Some(1), Some(1));
        let f5 = compute_disk_cache_filename("C:\\Apps\\Code.exe", Some(2), Some(2));
        write_disk_cached_icon(&dir, &f4, &data_url);
        write_disk_cached_icon(&dir, &f5, &data_url);
        prune_disk_cache_dir(&dir, 2, DISK_CACHE_MAX_BYTES);
        let remaining = std::fs::read_dir(&dir)
            .unwrap()
            .flatten()
            .filter(|e| e.path().extension().and_then(|s| s.to_str()) == Some("png"))
            .count();
        assert!(remaining <= 2, "prune must enforce max_files bound, got {remaining}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn singleflight_deduplicates_concurrent_icon_work() {
        use std::sync::atomic::AtomicUsize;
        let runs = Arc::new(AtomicUsize::new(0));
        let key = format!("sf-test-{}", std::process::id());
        let mut handles = Vec::new();
        for _ in 0..4 {
            let r = runs.clone();
            let k = key.clone();
            handles.push(std::thread::spawn(move || {
                run_singleflight(&k, || {
                    r.fetch_add(1, Ordering::SeqCst);
                    std::thread::sleep(Duration::from_millis(30));
                    Some("data:image/png;base64,AAAA".to_string())
                })
            }));
        }
        for h in handles {
            assert_eq!(h.join().unwrap().as_deref(), Some("data:image/png;base64,AAAA"));
        }
        assert_eq!(runs.load(Ordering::SeqCst), 1, "concurrent callers must share exactly 1 extraction");
    }
}
