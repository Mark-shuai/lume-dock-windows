//! Privacy-first in-memory clipboard history (disabled by default, never written to disk).
//! Skips sensitive password-manager clipboard markers (`ExcludeClipboardContentFromMonitorProcessing`,
//! `CanIncludeInClipboardHistory = 0`, `Clipboard Viewer Ignore`, `org.nspasteboard.ConcealedType`).

use serde::Serialize;
use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_ITEMS: usize = 30;
const MAX_CHARS: usize = 2000;
const PREVIEW_CHARS: usize = 120;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardEntry {
    pub id: u64,
    pub text: String,
    pub preview: String,
    pub timestamp_ms: u64,
    pub length: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClipboardHistoryResult {
    pub enabled: bool,
    pub supported: bool,
    pub items: Vec<ClipboardEntry>,
}

#[derive(Debug, Default)]
pub struct ClipboardStore {
    next_id: u64,
    items: VecDeque<ClipboardEntry>,
}

impl ClipboardStore {
    pub fn record_text(&mut self, raw: &str, now_ms: u64) -> bool {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return false;
        }
        let text: String = raw.chars().take(MAX_CHARS).collect();
        let length = raw.chars().count();
        let preview = make_preview(&text);

        if let Some(pos) = self.items.iter().position(|it| it.text == text) {
            if let Some(mut existing) = self.items.remove(pos) {
                existing.timestamp_ms = now_ms;
                self.items.push_front(existing);
            }
            return true;
        }

        self.next_id = self.next_id.wrapping_add(1).max(1);
        self.items.push_front(ClipboardEntry {
            id: self.next_id,
            text,
            preview,
            timestamp_ms: now_ms,
            length,
        });
        while self.items.len() > MAX_ITEMS {
            self.items.pop_back();
        }
        true
    }

    pub fn list(&self, query: &str) -> Vec<ClipboardEntry> {
        let q = query.trim().to_lowercase();
        if q.is_empty() {
            return self.items.iter().cloned().collect();
        }
        self.items
            .iter()
            .filter(|it| it.text.to_lowercase().contains(&q) || it.preview.to_lowercase().contains(&q))
            .cloned()
            .collect()
    }

    pub fn clear(&mut self) {
        self.items.clear();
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
static LAST_SEQ: AtomicU32 = AtomicU32::new(0);
static STORE: OnceLock<Mutex<ClipboardStore>> = OnceLock::new();

fn store() -> &'static Mutex<ClipboardStore> {
    STORE.get_or_init(|| Mutex::new(ClipboardStore::default()))
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::sync::OnceLock;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{GlobalFree, HANDLE, HGLOBAL, HWND};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, GetClipboardData, GetClipboardSequenceNumber,
        IsClipboardFormatAvailable, OpenClipboard, RegisterClipboardFormatW, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};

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

    pub fn read_clipboard_text_if_safe() -> Option<String> {
        let fmts = sensitive_formats();
        if is_excluded_before_open(fmts) {
            return None;
        }
        if unsafe { IsClipboardFormatAvailable(CF_UNICODETEXT).is_err() } {
            return None;
        }
        if unsafe { OpenClipboard(HWND::default()).is_err() } {
            return None;
        }
        let result = (|| -> Option<String> {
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
            Some(text)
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
}

pub fn set_enabled(enabled: bool) {
    ENABLED.store(enabled, Ordering::Relaxed);
    if !enabled {
        LAST_SEQ.store(0, Ordering::Relaxed);
        if let Ok(mut g) = store().lock() {
            g.clear();
        }
    } else {
        #[cfg(windows)]
        {
            // Snapshot current sequence number so pre-existing clipboard secrets are not captured on toggle.
            LAST_SEQ.store(platform::current_sequence(), Ordering::Relaxed);
        }
    }
}

pub fn poll_if_enabled() {
    if !ENABLED.load(Ordering::Relaxed) {
        return;
    }
    #[cfg(windows)]
    {
        let seq = platform::current_sequence();
        if seq == 0 || seq == LAST_SEQ.load(Ordering::Relaxed) {
            return;
        }
        LAST_SEQ.store(seq, Ordering::Relaxed);
        if let Some(text) = platform::read_clipboard_text_if_safe() {
            if let Ok(mut g) = store().lock() {
                g.record_text(&text, now_ms());
            }
        }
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

        s.clear();
        assert!(s.list("").is_empty());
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
}
