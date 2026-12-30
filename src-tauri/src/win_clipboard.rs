//! Privacy-first in-memory clipboard history (disabled by default, never written to disk).
//! Skips sensitive password-manager clipboard markers (`ExcludeClipboardContentFromMonitorProcessing`,
//! `CanIncludeInClipboardHistory = 0`, `Clipboard Viewer Ignore`, `org.nspasteboard.ConcealedType`).

use serde::Serialize;
use std::collections::{HashMap, VecDeque};
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;
#[cfg(windows)]
use tauri::Emitter;

const MAX_ITEMS: usize = 30;
const MAX_IMAGES: usize = 8;
const MAX_CHARS: usize = 2000;
const PREVIEW_CHARS: usize = 120;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntry {
    pub id: u64,
    pub kind: String,
    pub text: String,
    pub preview: String,
    pub timestamp_ms: u64,
    pub length: usize,
    pub pinned: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub width: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub height: Option<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardHistoryResult {
    pub enabled: bool,
    pub supported: bool,
    pub items: Vec<ClipboardEntry>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardImageSaveResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScreenshotFlyinPayload {
    pub id: u64,
    pub width: u32,
    pub height: u32,
    pub preview_data_url: String,
    pub timestamp_ms: u64,
}

#[derive(Debug, Default)]
pub struct ClipboardStore {
    next_id: u64,
    items: VecDeque<ClipboardEntry>,
    image_blobs: HashMap<u64, Vec<u8>>,
    image_hashes: HashMap<u64, u64>,
}

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut h = 0xcbf29ce484222325u64;
    for &b in bytes {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    h
}

/// Converts raw Win32 `CF_DIB` bytes (BITMAPINFOHEADER + pixels) into lossless PNG bytes +
/// a compact PNG thumbnail data URL (`<= 240px` max side) for pure in-memory clipboard history.
pub fn dib_bytes_to_png_and_thumb(dib: &[u8]) -> Option<(Vec<u8>, String, u32, u32)> {
    use base64::Engine as _;
    use image::imageops::FilterType;
    use image::ImageFormat;
    use std::io::Cursor;

    if dib.len() < 40 || dib.len() > 16 * 1024 * 1024 {
        return None;
    }
    let header_size = u32::from_le_bytes([dib[0], dib[1], dib[2], dib[3]]);
    if header_size < 40 || (header_size as usize) > dib.len() {
        return None;
    }
    let bit_count = u16::from_le_bytes([dib[14], dib[15]]);
    let compression = u32::from_le_bytes([dib[16], dib[17], dib[18], dib[19]]);
    let clr_used = u32::from_le_bytes([dib[32], dib[33], dib[34], dib[35]]);
    let palette_bytes = if bit_count <= 8 {
        let entries = if clr_used > 0 { clr_used } else { 1u32 << bit_count };
        entries.saturating_mul(4)
    } else if compression == 3 && header_size == 40 {
        12
    } else {
        clr_used.saturating_mul(4)
    };
    let pixel_offset = 14u32.saturating_add(header_size).saturating_add(palette_bytes);
    let total_size = 14u32.saturating_add(dib.len() as u32);
    let mut bmp = Vec::with_capacity(14 + dib.len());
    bmp.extend_from_slice(b"BM");
    bmp.extend_from_slice(&total_size.to_le_bytes());
    bmp.extend_from_slice(&0u32.to_le_bytes());
    bmp.extend_from_slice(&pixel_offset.to_le_bytes());
    bmp.extend_from_slice(dib);

    let img = image::load_from_memory_with_format(&bmp, ImageFormat::Bmp).ok()?;
    let (w, h) = (img.width(), img.height());
    if w == 0 || h == 0 || w > 8192 || h > 8192 {
        return None;
    }
    let mut full_png = Cursor::new(Vec::new());
    img.write_to(&mut full_png, ImageFormat::Png).ok()?;
    let full_bytes = full_png.into_inner();
    if full_bytes.len() > 4 * 1024 * 1024 {
        return None;
    }
    let thumb = if w > 240 || h > 160 {
        img.resize(240, 160, FilterType::Triangle)
    } else {
        img
    };
    let mut thumb_png = Cursor::new(Vec::new());
    thumb.write_to(&mut thumb_png, ImageFormat::Png).ok()?;
    let thumb_bytes = thumb_png.into_inner();
    if thumb_bytes.len() > 96 * 1024 {
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(&thumb_bytes);
    Some((full_bytes, format!("data:image/png;base64,{b64}"), w, h))
}

impl ClipboardStore {
    fn evict_if_needed(&mut self) {
        while self.items.len() > MAX_ITEMS {
            if let Some(pos) = self.items.iter().rposition(|it| !it.pinned) {
                if let Some(rem) = self.items.remove(pos) {
                    self.image_blobs.remove(&rem.id);
                    self.image_hashes.remove(&rem.id);
                }
            } else {
                break;
            }
        }
        let img_count = self.items.iter().filter(|it| it.kind == "image").count();
        if img_count > MAX_IMAGES {
            let mut drop_n = img_count - MAX_IMAGES;
            while drop_n > 0 {
                if let Some(pos) = self.items.iter().rposition(|it| it.kind == "image" && !it.pinned) {
                    if let Some(rem) = self.items.remove(pos) {
                        self.image_blobs.remove(&rem.id);
                        self.image_hashes.remove(&rem.id);
                    }
                    drop_n -= 1;
                } else {
                    break;
                }
            }
        }
    }

    pub fn record_text(&mut self, raw: &str, now_ms: u64) -> bool {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return false;
        }
        let text: String = raw.chars().take(MAX_CHARS).collect();
        let length = raw.chars().count();
        let preview = make_preview(&text);

        if let Some(pos) = self.items.iter().position(|it| it.kind == "text" && it.text == text) {
            if let Some(mut existing) = self.items.remove(pos) {
                existing.timestamp_ms = now_ms;
                self.items.push_front(existing);
            }
            return true;
        }

        self.next_id = self.next_id.wrapping_add(1).max(1);
        self.items.push_front(ClipboardEntry {
            id: self.next_id,
            kind: "text".into(),
            text,
            preview,
            timestamp_ms: now_ms,
            length,
            pinned: false,
            image_data_url: None,
            width: None,
            height: None,
        });
        self.evict_if_needed();
        true
    }

    pub fn record_image_with_id(
        &mut self,
        full_png: Vec<u8>,
        thumb_data_url: String,
        width: u32,
        height: u32,
        now_ms: u64,
    ) -> Option<u64> {
        if full_png.is_empty() || full_png.len() > 4 * 1024 * 1024 || width == 0 || height == 0 {
            return None;
        }
        let hash = fnv1a_64(&full_png);
        if let Some((&dup_id, _)) = self.image_hashes.iter().find(|(_, &h)| h == hash) {
            if let Some(pos) = self.items.iter().position(|it| it.id == dup_id) {
                if let Some(mut existing) = self.items.remove(pos) {
                    existing.timestamp_ms = now_ms;
                    self.items.push_front(existing);
                }
                return Some(dup_id);
            }
        }
        self.next_id = self.next_id.wrapping_add(1).max(1);
        let id = self.next_id;
        let preview = format!("图片 {width}×{height}");
        self.items.push_front(ClipboardEntry {
            id,
            kind: "image".into(),
            text: preview.clone(),
            preview,
            timestamp_ms: now_ms,
            length: full_png.len(),
            pinned: false,
            image_data_url: Some(thumb_data_url),
            width: Some(width),
            height: Some(height),
        });
        self.image_blobs.insert(id, full_png);
        self.image_hashes.insert(id, hash);
        self.evict_if_needed();
        Some(id)
    }

    #[cfg_attr(not(test), allow(dead_code))]
    pub fn record_image(
        &mut self,
        full_png: Vec<u8>,
        thumb_data_url: String,
        width: u32,
        height: u32,
        now_ms: u64,
    ) -> bool {
        self.record_image_with_id(full_png, thumb_data_url, width, height, now_ms)
            .is_some()
    }

    pub fn set_pinned(&mut self, id: u64, pinned: bool) -> bool {
        if let Some(it) = self.items.iter_mut().find(|it| it.id == id) {
            it.pinned = pinned;
            return true;
        }
        false
    }

    pub fn get_image_png(&self, id: u64) -> Option<Vec<u8>> {
        self.image_blobs.get(&id).cloned()
    }

    pub fn list(&self, query: &str) -> Vec<ClipboardEntry> {
        let q = query.trim().to_lowercase();
        let mut out: Vec<ClipboardEntry> = if q.is_empty() {
            self.items.iter().cloned().collect()
        } else {
            self.items
                .iter()
                .filter(|it| {
                    it.text.to_lowercase().contains(&q)
                        || it.preview.to_lowercase().contains(&q)
                        || (it.kind == "image" && (q == "img" || q == "image" || q == "图片"))
                })
                .cloned()
                .collect()
        };
        out.sort_by(|a, b| b.pinned.cmp(&a.pinned).then_with(|| b.timestamp_ms.cmp(&a.timestamp_ms)));
        out
    }

    pub fn clear(&mut self) {
        self.items.retain(|it| it.pinned);
        let keep: std::collections::HashSet<u64> = self.items.iter().map(|it| it.id).collect();
        self.image_blobs.retain(|id, _| keep.contains(id));
        self.image_hashes.retain(|id, _| keep.contains(id));
    }

    pub fn clear_all(&mut self) {
        self.items.clear();
        self.image_blobs.clear();
        self.image_hashes.clear();
    }
}

fn make_preview(text: &str) -> String {
    let mut out = String::new();
    let mut prev_ws = false;
    let mut count = 0usize;
    for ch in text.trim().chars() {
        if ch.is_whitespace() {
            if !prev_ws {
                out.push(' ');
                count += 1;
                prev_ws = true;
            }
        } else {
            out.push(ch);
            count += 1;
            prev_ws = false;
        }
        if count >= PREVIEW_CHARS {
            out.push('…');
            break;
        }
    }
    out
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

static ENABLED: AtomicBool = AtomicBool::new(false);
static SCREENSHOT_FLYIN_ENABLED: AtomicBool = AtomicBool::new(false);
static LAST_SEQ: AtomicU32 = AtomicU32::new(0);
static FLYIN_SHOT_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(9_000_000_000);
static STORE: OnceLock<Mutex<ClipboardStore>> = OnceLock::new();
static LATEST_FLYIN_SHOT: OnceLock<Mutex<Option<(u64, Vec<u8>)>>> = OnceLock::new();

fn store() -> &'static Mutex<ClipboardStore> {
    STORE.get_or_init(|| Mutex::new(ClipboardStore::default()))
}

fn latest_flyin_slot() -> &'static Mutex<Option<(u64, Vec<u8>)>> {
    LATEST_FLYIN_SHOT.get_or_init(|| Mutex::new(None))
}

#[cfg_attr(not(any(windows, test)), allow(dead_code))]
fn store_flyin_shot_only(png: Vec<u8>) -> u64 {
    let id = FLYIN_SHOT_SEQ.fetch_add(1, Ordering::Relaxed).wrapping_add(1);
    if let Ok(mut slot) = latest_flyin_slot().lock() {
        *slot = Some((id, png));
    }
    id
}

pub fn get_image_png_bytes(id: u64) -> Option<Vec<u8>> {
    if let Some(bytes) = store().lock().ok().and_then(|g| g.get_image_png(id)) {
        return Some(bytes);
    }
    latest_flyin_slot()
        .lock()
        .ok()
        .and_then(|slot| slot.as_ref().filter(|(sid, _)| *sid == id).map(|(_, b)| b.clone()))
}

#[cfg(windows)]
mod platform {
    use std::sync::OnceLock;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
        IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalSize, GlobalUnlock, GMEM_MOVEABLE};

    const CF_DIB: u32 = 8;
    const CF_UNICODETEXT: u32 = 13;
    const MAX_UTF16_SCAN: usize = 16384;

    struct SensitiveFormats {
        exclude_monitor: u32,
        can_history: u32,
        viewer_ignore: u32,
        concealed: u32,
    }

    fn reg_fmt(name: &str) -> u32 {
        let wide: Vec<u16> = name.encode_utf16().chain(Some(0)).collect();
        unsafe { RegisterClipboardFormatW(PCWSTR(wide.as_ptr())) }
    }

    fn sensitive_formats() -> &'static SensitiveFormats {
        static FMTS: OnceLock<SensitiveFormats> = OnceLock::new();
        FMTS.get_or_init(|| SensitiveFormats {
            exclude_monitor: reg_fmt("ExcludeClipboardContentFromMonitorProcessing"),
            can_history: reg_fmt("CanIncludeInClipboardHistory"),
            viewer_ignore: reg_fmt("Clipboard Viewer Ignore"),
            concealed: reg_fmt("org.nspasteboard.ConcealedType"),
        })
    }

    pub fn current_sequence() -> u32 {
        unsafe { GetClipboardSequenceNumber() }
    }

    fn is_excluded_before_open(fmts: &SensitiveFormats) -> bool {
        unsafe {
            (fmts.exclude_monitor != 0 && IsClipboardFormatAvailable(fmts.exclude_monitor).is_ok())
                || (fmts.viewer_ignore != 0 && IsClipboardFormatAvailable(fmts.viewer_ignore).is_ok())
                || (fmts.concealed != 0 && IsClipboardFormatAvailable(fmts.concealed).is_ok())
        }
    }

    pub enum ClipboardPayload {
        Text(String),
        Dib(Vec<u8>),
    }

    pub fn read_clipboard_if_safe() -> Option<ClipboardPayload> {
        let fmts = sensitive_formats();
        if is_excluded_before_open(fmts) {
            return None;
        }
        let has_text = unsafe { IsClipboardFormatAvailable(CF_UNICODETEXT).is_ok() };
        let has_dib = !has_text && unsafe { IsClipboardFormatAvailable(CF_DIB).is_ok() };
        if !has_text && !has_dib {
            return None;
        }
        if unsafe { OpenClipboard(HWND::default()).is_err() } {
            return None;
        }
        let result = (|| -> Option<ClipboardPayload> {
            // Respect Windows 10/11 standard `CanIncludeInClipboardHistory = 0` DWORD marker.
            if fmts.can_history != 0 && unsafe { IsClipboardFormatAvailable(fmts.can_history).is_ok() }
            {
                if let Ok(h) = unsafe { GetClipboardData(fmts.can_history) } {
                    let hglob = HGLOBAL(h.0);
                    let ptr = unsafe { GlobalLock(hglob) } as *const u32;
                    if !ptr.is_null() {
                        let flag = unsafe { *ptr };
                        let _ = unsafe { GlobalUnlock(hglob) };
                        if flag == 0 {
                            return None;
                        }
                    }
                }
            }
            if has_text {
                let h = unsafe { GetClipboardData(CF_UNICODETEXT).ok()? };
                let hglob = HGLOBAL(h.0);
                let ptr = unsafe { GlobalLock(hglob) } as *const u16;
                if ptr.is_null() {
                    return None;
                }
                let mut len = 0usize;
                while len < MAX_UTF16_SCAN {
                    let ch = unsafe { *ptr.add(len) };
                    if ch == 0 {
                        break;
                    }
                    len += 1;
                }
                let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
                let text = String::from_utf16_lossy(slice);
                let _ = unsafe { GlobalUnlock(hglob) };
                return Some(ClipboardPayload::Text(text));
            }
            if has_dib {
                let h = unsafe { GetClipboardData(CF_DIB).ok()? };
                let hglob = HGLOBAL(h.0);
                let sz = unsafe { GlobalSize(hglob) };
                if sz < 40 || sz > 16 * 1024 * 1024 {
                    return None;
                }
                let ptr = unsafe { GlobalLock(hglob) } as *const u8;
                if ptr.is_null() {
                    return None;
                }
                let bytes = unsafe { std::slice::from_raw_parts(ptr, sz) }.to_vec();
                let _ = unsafe { GlobalUnlock(hglob) };
                return Some(ClipboardPayload::Dib(bytes));
            }
            None
        })();
        let _ = unsafe { CloseClipboard() };
        result
    }

    pub fn write_clipboard_text(text: &str) -> Result<(), String> {
        let wide: Vec<u16> = text.encode_utf16().chain(Some(0)).collect();
        let byte_len = wide.len() * std::mem::size_of::<u16>();
        let hglob = unsafe { GlobalAlloc(GMEM_MOVEABLE, byte_len) }
            .map_err(|_| "分配剪贴板内存失败".to_string())?;
        let ptr = unsafe { GlobalLock(hglob) } as *mut u16;
        if ptr.is_null() {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("锁定剪贴板内存失败".to_string());
        }
        unsafe {
            std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
            let _ = GlobalUnlock(hglob);
        }
        if unsafe { OpenClipboard(HWND::default()).is_err() } {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("剪贴板正被其他应用占用，请重试".to_string());
        }
        let _ = unsafe { EmptyClipboard() };
        let set_res = unsafe { SetClipboardData(CF_UNICODETEXT, HANDLE(hglob.0)) };
        let _ = unsafe { CloseClipboard() };
        if set_res.is_err() {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("写入系统剪贴板失败".to_string());
        }
        Ok(())
    }

    pub fn write_clipboard_png_as_dib(png_bytes: &[u8]) -> Result<(), String> {
        use image::ImageFormat;
        use std::io::Cursor;

        let img = image::load_from_memory_with_format(png_bytes, ImageFormat::Png)
            .map_err(|_| "解码剪贴板图片失败".to_string())?;
        let mut bmp_cur = Cursor::new(Vec::new());
        img.write_to(&mut bmp_cur, ImageFormat::Bmp)
            .map_err(|_| "转换剪贴板位图失败".to_string())?;
        let bmp = bmp_cur.into_inner();
        if bmp.len() <= 14 {
            return Err("图片数据无效".into());
        }
        let dib = &bmp[14..];
        let hglob = unsafe { GlobalAlloc(GMEM_MOVEABLE, dib.len()) }
            .map_err(|_| "分配剪贴板图片内存失败".to_string())?;
        let ptr = unsafe { GlobalLock(hglob) } as *mut u8;
        if ptr.is_null() {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("锁定剪贴板图片内存失败".to_string());
        }
        unsafe {
            std::ptr::copy_nonoverlapping(dib.as_ptr(), ptr, dib.len());
            let _ = GlobalUnlock(hglob);
        }
        if unsafe { OpenClipboard(HWND::default()).is_err() } {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("剪贴板正被其他应用占用，请重试".to_string());
        }
        let _ = unsafe { EmptyClipboard() };
        let set_res = unsafe { SetClipboardData(CF_DIB, HANDLE(hglob.0)) };
        let _ = unsafe { CloseClipboard() };
        if set_res.is_err() {
            let _ = unsafe { GlobalFree(hglob) };
            return Err("写入图片到系统剪贴板失败".to_string());
        }
        Ok(())
    }
}

pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        if !SCREENSHOT_FLYIN_ENABLED.load(Ordering::Relaxed) {
            LAST_SEQ.store(0, Ordering::Relaxed);
        }
        if let Ok(mut g) = store().lock() {
            g.clear_all();
        }
    } else {
        #[cfg(windows)]
        {
            // Snapshot current sequence number so pre-existing clipboard secrets are not captured on toggle.
            LAST_SEQ.store(platform::current_sequence(), Ordering::Relaxed);
        }
    }
}

pub fn set_screenshot_flyin_enabled(enabled: bool) {
    let was_watching =
        ENABLED.load(Ordering::Relaxed) || SCREENSHOT_FLYIN_ENABLED.load(Ordering::Relaxed);
    SCREENSHOT_FLYIN_ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        if let Ok(mut slot) = latest_flyin_slot().lock() {
            *slot = None;
        }
        if !ENABLED.load(Ordering::Relaxed) {
            LAST_SEQ.store(0, Ordering::Relaxed);
        }
    } else if !was_watching {
        #[cfg(windows)]
        {
            LAST_SEQ.store(platform::current_sequence(), Ordering::Relaxed);
        }
    }
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn poll_if_enabled() -> Option<ScreenshotFlyinPayload> {
    let history_on = ENABLED.load(Ordering::Relaxed);
    let flyin_on = SCREENSHOT_FLYIN_ENABLED.load(Ordering::Relaxed);
    if !history_on && !flyin_on {
        return None;
    }
    #[cfg(windows)]
    {
        let seq = platform::current_sequence();
        if seq == 0 || seq == LAST_SEQ.load(Ordering::Relaxed) {
            return None;
        }
        LAST_SEQ.store(seq, Ordering::Relaxed);
        match platform::read_clipboard_if_safe() {
            Some(platform::ClipboardPayload::Text(text)) => {
                if history_on {
                    if let Ok(mut g) = store().lock() {
                        g.record_text(&text, now_ms());
                    }
                }
                None
            }
            Some(platform::ClipboardPayload::Dib(dib)) => {
                if let Some((png, thumb, w, h)) = dib_bytes_to_png_and_thumb(&dib) {
                    let ts = now_ms();
                    let id = if history_on {
                        store()
                            .lock()
                            .ok()
                            .and_then(|mut g| {
                                g.record_image_with_id(png.clone(), thumb.clone(), w, h, ts)
                            })
                            .unwrap_or_else(|| store_flyin_shot_only(png))
                    } else {
                        store_flyin_shot_only(png)
                    };
                    if flyin_on {
                        return Some(ScreenshotFlyinPayload {
                            id,
                            width: w,
                            height: h,
                            preview_data_url: thumb,
                            timestamp_ms: ts,
                        });
                    }
                }
                None
            }
            None => None,
        }
    }
    #[cfg(not(windows))]
    {
        None
    }
}

pub fn list_history(query: &str) -> ClipboardHistoryResult {
    let enabled = ENABLED.load(Ordering::Relaxed);
    let items = if enabled {
        store().lock().map(|g| g.list(query)).unwrap_or_default()
    } else {
        Vec::new()
    };
    ClipboardHistoryResult {
        enabled,
        supported: cfg!(windows),
        items,
    }
}

pub fn copy_text(text: &str) -> Result<(), String> {
    if text.is_empty() {
        return Err("内容为空".into());
    }
    #[cfg(windows)]
    {
        platform::write_clipboard_text(text)?;
        LAST_SEQ.store(platform::current_sequence(), Ordering::Relaxed);
    }
    if ENABLED.load(Ordering::Relaxed) {
        if let Ok(mut g) = store().lock() {
            g.record_text(text, now_ms());
        }
    }
    Ok(())
}

pub fn clear_history() {
    if let Ok(mut g) = store().lock() {
        g.clear();
    }
}

pub fn pin_entry(id: u64, pinned: bool) -> bool {
    store().lock().map(|mut g| g.set_pinned(id, pinned)).unwrap_or(false)
}

pub fn copy_image(id: u64) -> Result<(), String> {
    let png = get_image_png_bytes(id).ok_or_else(|| "找不到该剪贴板图片记录".to_string())?;
    #[cfg(windows)]
    {
        platform::write_clipboard_png_as_dib(&png)?;
        LAST_SEQ.store(platform::current_sequence(), Ordering::Relaxed);
    }
    #[cfg(not(windows))]
    {
        let _ = png;
    }
    Ok(())
}

pub fn save_image_to_dir(id: u64, dest_dir: &Path) -> ClipboardImageSaveResult {
    let png = get_image_png_bytes(id);
    let Some(bytes) = png else {
        return ClipboardImageSaveResult {
            ok: false,
            path: None,
            message: Some("剪贴板图片记录不存在或已被清理".into()),
        };
    };
    let out = dest_dir.join(format!("Lume-Clip-{}.png", now_ms()));
    match std::fs::write(&out, &bytes) {
        Ok(_) => ClipboardImageSaveResult {
            ok: true,
            path: Some(out.to_string_lossy().to_string()),
            message: None,
        },
        Err(e) => ClipboardImageSaveResult {
            ok: false,
            path: None,
            message: Some(format!("保存截图失败：{e}")),
        },
    }
}

#[cfg(windows)]
mod listener {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::System::DataExchange::{
        AddClipboardFormatListener, RemoveClipboardFormatListener,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::Threading::GetCurrentThreadId;
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW,
        PostThreadMessageW, RegisterClassW, TranslateMessage, HWND_MESSAGE, MSG, WINDOW_EX_STYLE,
        WINDOW_STYLE, WM_CLIPBOARDUPDATE, WM_QUIT, WNDCLASSW,
    };

    static LISTENER_APP: OnceLock<Mutex<Option<AppHandle>>> = OnceLock::new();
    static LISTENER_TID: AtomicU32 = AtomicU32::new(0);

    unsafe extern "system" fn clip_wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if msg == WM_CLIPBOARDUPDATE {
            if let Some(shot) = poll_if_enabled() {
                if let Some(slot) = LISTENER_APP.get() {
                    if let Ok(guard) = slot.lock() {
                        if let Some(app) = guard.as_ref() {
                            let _ = app.emit("dock:clipboard-screenshot", shot);
                        }
                    }
                }
            }
            return LRESULT(0);
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    pub fn spawn_clipboard_listener(app: AppHandle) {
        if LISTENER_TID.load(Ordering::SeqCst) != 0 {
            return;
        }
        let cell = LISTENER_APP.get_or_init(|| Mutex::new(None));
        if let Ok(mut g) = cell.lock() {
            *g = Some(app);
        }
        std::thread::spawn(move || unsafe {
            let tid = GetCurrentThreadId();
            LISTENER_TID.store(tid, Ordering::SeqCst);
            let hmod = GetModuleHandleW(None).unwrap_or_default();
            let hinst = HINSTANCE(hmod.0);
            let class_name: Vec<u16> = OsStr::new("LumeDockClipboardMsgWnd")
                .encode_wide()
                .chain(std::iter::once(0))
                .collect();
            let wc = WNDCLASSW {
                lpfnWndProc: Some(clip_wnd_proc),
                hInstance: hinst,
                lpszClassName: PCWSTR(class_name.as_ptr()),
                ..Default::default()
            };
            RegisterClassW(&wc);
            let Ok(hwnd) = CreateWindowExW(
                WINDOW_EX_STYLE(0),
                PCWSTR(class_name.as_ptr()),
                PCWSTR(class_name.as_ptr()),
                WINDOW_STYLE(0),
                0,
                0,
                0,
                0,
                HWND_MESSAGE,
                None,
                hinst,
                None,
            ) else {
                LISTENER_TID.store(0, Ordering::SeqCst);
                return;
            };
            let _ = AddClipboardFormatListener(hwnd);
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let _ = RemoveClipboardFormatListener(hwnd);
            let _ = DestroyWindow(hwnd);
            LISTENER_TID.store(0, Ordering::SeqCst);
        });
    }

    pub fn stop_clipboard_listener() {
        if let Some(cell) = LISTENER_APP.get() {
            if let Ok(mut g) = cell.lock() {
                *g = None;
            }
        }
        let tid = LISTENER_TID.load(Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
            }
        }
    }
}

#[cfg(not(windows))]
mod listener {
    use super::*;
    pub fn spawn_clipboard_listener(_app: AppHandle) {}
    pub fn stop_clipboard_listener() {}
}

pub use listener::{spawn_clipboard_listener, stop_clipboard_listener};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn store_deduplicates_caps_at_30_and_filters_case_insensitively() {
        let mut s = ClipboardStore::default();
        assert!(!s.record_text("   \n\t ", 1));
        for i in 0..35 {
            assert!(s.record_text(&format!("Entry Number {i}"), 100 + i as u64));
        }
        let all = s.list("");
        assert_eq!(all.len(), MAX_ITEMS);
        assert_eq!(all[0].text, "Entry Number 34");
        assert_eq!(all[MAX_ITEMS - 1].text, "Entry Number 5");

        // Re-recording an existing item moves it to front without creating duplicate
        assert!(s.record_text("Entry Number 10", 999));
        let after = s.list("");
        assert_eq!(after.len(), MAX_ITEMS);
        assert_eq!(after[0].text, "Entry Number 10");
        assert_eq!(after[0].timestamp_ms, 999);

        let filtered = s.list("number 2");
        assert!(filtered.iter().all(|it| it.text.to_lowercase().contains("number 2")));
        assert!(!filtered.is_empty());

        // Pinned entry stays at top and survives clear()
        let pin_id = after[2].id;
        assert!(s.set_pinned(pin_id, true));
        assert_eq!(s.list("")[0].id, pin_id);
        s.clear();
        assert_eq!(s.list("").len(), 1);
        s.clear_all();
        assert!(s.list("").is_empty());
    }

    #[test]
    fn dib_image_decoding_and_image_cap_work_in_memory() {
        let img = image::RgbaImage::from_pixel(32, 24, image::Rgba([255, 80, 120, 255]));
        let mut bmp = std::io::Cursor::new(Vec::new());
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut bmp, image::ImageFormat::Bmp)
            .unwrap();
        let raw_bmp = bmp.into_inner();
        let dib = &raw_bmp[14..];
        let (png, thumb, w, h) = dib_bytes_to_png_and_thumb(dib).expect("valid DIB decodes");
        assert_eq!((w, h), (32, 24));
        assert!(thumb.starts_with("data:image/png;base64,"));
        let mut s = ClipboardStore::default();
        assert!(s.record_image(png.clone(), thumb.clone(), w, h, 500));
        // Duplicate image deduplicates
        assert!(s.record_image(png, thumb, w, h, 600));
        let listed = s.list("图片");
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].kind, "image");
        assert_eq!(listed[0].timestamp_ms, 600);
    }

    #[test]
    fn preview_collapses_whitespace_and_truncates_long_text() {
        let long = "hello   \n\t  world ".repeat(20);
        let p = make_preview(&long);
        assert!(!p.contains('\n'));
        assert!(!p.contains("  "));
        assert!(p.ends_with('…'));
        assert!(p.chars().count() <= PREVIEW_CHARS + 1);
    }

    #[test]
    fn flyin_shot_slot_serves_ocr_and_save_even_without_history() {
        let fake_png = vec![137u8, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3];
        let id = store_flyin_shot_only(fake_png.clone());
        assert_eq!(get_image_png_bytes(id), Some(fake_png));
        set_screenshot_flyin_enabled(false);
        assert_eq!(get_image_png_bytes(id), None);
    }
}
