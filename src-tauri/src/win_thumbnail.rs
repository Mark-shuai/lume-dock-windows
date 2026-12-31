//! Window live thumbnail capture, anti-cheat/emulator stall guard, TTL snapshot cache,
//! and BGRA-to-JPEG data-URL encoding (zero DLL injection; strict `PW_RENDERFULLCONTENT` only).

use crate::win_windows::executable_key;
#[cfg(not(windows))]
use std::collections::HashMap;

fn thumb_exe_basename(norm: &str) -> &str {
    norm.rsplit('\\').next().unwrap_or(norm)
}

/// Identifies heavy GPU / Android emulator / kernel anti-cheat executables where cross-process
/// `PrintWindow` can stall or deadlock the calling thread for seconds.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn is_unsafe_thumbnail_target(exe_key: &str) -> bool {
    let norm = executable_key(exe_key);
    if norm.is_empty() {
        return false;
    }
    let base = thumb_exe_basename(&norm);
    const UNSAFE_TOKENS: &[&str] = &[
        "mumu",
        "nemudisplay",
        "nemuheadless",
        "nemuplayer",
        "leagueclient",
        "league of legends",
        "riotclient",
        "vanguard",
        "vgtray",
        "valorant",
        "bluestacks",
        "hd-player",
        "ldplayer",
        "dnplayer",
        "nox.exe",
        "noxvmhandle",
        "memu",
        "wegame",
        "tgp_daemon",
        "anticheat",
    ];
    UNSAFE_TOKENS.iter().any(|t| base.contains(t) || norm.contains(t))
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn compute_thumbnail_size(src_w: u32, src_h: u32, max_w: u32, max_h: u32) -> Option<(u32, u32)> {
    if src_w < 16 || src_h < 16 || max_w < 16 || max_h < 16 {
        return None;
    }
    let sx = max_w as f64 / src_w as f64;
    let sy = max_h as f64 / src_h as f64;
    let scale = sx.min(sy).min(1.0);
    let w = ((src_w as f64 * scale).round() as u32).clamp(16, max_w);
    let h = ((src_h as f64 * scale).round() as u32).clamp(16, max_h);
    Some((w, h))
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn encode_bgra_thumbnail_jpeg(width: u32, height: u32, bgra: &[u8]) -> Option<String> {
    use base64::Engine;
    use image::codecs::jpeg::JpegEncoder;
    use image::RgbImage;

    let expected = (width as usize).checked_mul(height as usize)?.checked_mul(4)?;
    if bgra.len() < expected || width == 0 || height == 0 {
        return None;
    }

    // Reject completely blank/black captures (e.g. DRM or suspended surfaces)
    let mut non_zero_samples = 0usize;
    let mut rgb = Vec::with_capacity((width as usize) * (height as usize) * 3);
    for (idx, px) in bgra[..expected].chunks_exact(4).enumerate() {
        let (b, g, r) = (px[0], px[1], px[2]);
        if (idx & 15) == 0 && (r > 6 || g > 6 || b > 6) {
            non_zero_samples += 1;
        }
        rgb.push(r);
        rgb.push(g);
        rgb.push(b);
    }
    if non_zero_samples < 4 {
        return None;
    }

    let img = RgbImage::from_raw(width, height, rgb)?;
    let mut encoded = Vec::with_capacity(8192);
    let mut encoder = JpegEncoder::new_with_quality(&mut encoded, 78);
    encoder.encode_image(&img).ok()?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(&encoded);
    Some(format!("data:image/jpeg;base64,{b64}"))
}

#[cfg(windows)]
mod platform {
    use super::{compute_thumbnail_size, encode_bgra_thumbnail_jpeg, is_unsafe_thumbnail_target};
    use crate::win_windows::{is_valid_hwnd, parse_hwnd_win, query_process_path};
    use std::collections::HashMap;
    use std::ffi::c_void;
    use std::sync::{Mutex, OnceLock};
    use windows::Win32::Foundation::{HWND, LPARAM, RECT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject,
        GetDC, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HALFTONE, HGDIOBJ, SRCCOPY,
    };
    use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetWindowRect, GetWindowThreadProcessId, IsHungAppWindow, IsIconic, IsWindowVisible,
        SendMessageTimeoutW, PW_RENDERFULLCONTENT, SMTO_ABORTIFHUNG, WM_NULL,
    };

    static THUMB_CACHE: OnceLock<Mutex<HashMap<String, (std::time::Instant, String)>>> =
        OnceLock::new();

    #[allow(dead_code)]
    pub fn prewarm_window_thumbnail(hwnd_raw: usize) {
        if hwnd_raw == 0 {
            return;
        }
        let key = hwnd_raw.to_string();
        let _ = capture_window_thumbnail(&key, 240, 150);
    }

    pub fn capture_window_thumbnail(raw_hwnd: &str, max_w: u32, max_h: u32) -> Option<String> {
        capture_window_thumbnail_with_ttl(raw_hwnd, max_w, max_h, 1500)
    }

    /// Captures up to 8 window thumbnails in one IPC round-trip for smooth multi-window live
    /// hover previews (`live = true` uses a 550ms fresh cache TTL while preserving minimized
    /// cached snapshots and anti-cheat/emulator stall guards).
    pub fn capture_window_thumbnails_batch(
        hwnds: &[String],
        max_w: u32,
        max_h: u32,
        live: bool,
    ) -> HashMap<String, String> {
        let ttl_ms = if live { 550 } else { 1500 };
        let mut out = HashMap::new();
        for raw in hwnds.iter().take(8) {
            let key = raw.trim();
            if key.is_empty() || out.contains_key(key) {
                continue;
            }
            if let Some(src) = capture_window_thumbnail_with_ttl(key, max_w, max_h, ttl_ms) {
                out.insert(key.to_string(), src);
            }
        }
        out
    }

    pub fn capture_window_thumbnail_with_ttl(
        raw_hwnd: &str,
        max_w: u32,
        max_h: u32,
        ttl_ms: u64,
    ) -> Option<String> {
        let key = raw_hwnd.trim().to_string();
        if !is_valid_hwnd(&key) {
            return None;
        }
        let cache = THUMB_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
        let Some(hwnd) = parse_hwnd_win(&key) else {
            if let Ok(mut guard) = cache.lock() {
                guard.remove(&key);
            }
            return None;
        };

        let is_iconic = unsafe { IsIconic(hwnd).as_bool() };
        let is_visible = unsafe { IsWindowVisible(hwnd).as_bool() };
        let ttl = std::time::Duration::from_millis(ttl_ms.clamp(250, 5000));
        if let Ok(guard) = cache.lock() {
            if let Some((at, data)) = guard.get(&key) {
                if is_iconic || at.elapsed() < ttl {
                    return Some(data.clone());
                }
            }
        }
        if !is_visible || is_iconic {
            return None;
        }
        let safe_to_print = unsafe {
            if IsHungAppWindow(hwnd).as_bool() {
                false
            } else {
                let mut pid = 0u32;
                GetWindowThreadProcessId(hwnd, Some(&mut pid));
                let exe = query_process_path(pid);
                if is_unsafe_thumbnail_target(&exe) {
                    false
                } else {
                    SendMessageTimeoutW(
                        hwnd,
                        WM_NULL,
                        WPARAM(0),
                        LPARAM(0),
                        SMTO_ABORTIFHUNG,
                        90,
                        None,
                    )
                    .0 != 0
                }
            }
        };
        if !safe_to_print {
            return None;
        }

        let pixels_and_dims: Option<(u32, u32, Vec<u8>)> = unsafe {
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_err() {
                return None;
            }
            let src_w = rect.right - rect.left;
            let src_h = rect.bottom - rect.top;
            if src_w < 16 || src_h < 16 || src_w > 16384 || src_h > 16384 {
                return None;
            }
            let (dst_w, dst_h) = compute_thumbnail_size(
                src_w as u32,
                src_h as u32,
                max_w.clamp(64, 360),
                max_h.clamp(48, 240),
            )?;

            let screen_dc = GetDC(HWND::default());
            if screen_dc.is_invalid() {
                return None;
            }
            let src_dc = CreateCompatibleDC(screen_dc);
            if src_dc.is_invalid() {
                ReleaseDC(HWND::default(), screen_dc);
                return None;
            }
            let src_bmp = CreateCompatibleBitmap(screen_dc, src_w, src_h);
            if src_bmp.is_invalid() {
                let _ = DeleteDC(src_dc);
                ReleaseDC(HWND::default(), screen_dc);
                return None;
            }
            let old_src = SelectObject(src_dc, HGDIOBJ(src_bmp.0));
            let printed =
                PrintWindow(hwnd, src_dc, PRINT_WINDOW_FLAGS(PW_RENDERFULLCONTENT)).as_bool();

            let mut captured = None;
            if printed {
                let dst_dc = CreateCompatibleDC(screen_dc);
                if !dst_dc.is_invalid() {
                    let bmi = BITMAPINFO {
                        bmiHeader: BITMAPINFOHEADER {
                            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                            biWidth: dst_w as i32,
                            biHeight: -(dst_h as i32),
                            biPlanes: 1,
                            biBitCount: 32,
                            biCompression: BI_RGB.0,
                            ..Default::default()
                        },
                        ..Default::default()
                    };
                    let mut bits: *mut c_void = std::ptr::null_mut();
                    if let Ok(dst_bmp) =
                        CreateDIBSection(dst_dc, &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
                    {
                        if !bits.is_null() {
                            let old_dst = SelectObject(dst_dc, HGDIOBJ(dst_bmp.0));
                            let _ = SetStretchBltMode(dst_dc, HALFTONE);
                            let blt_ok = StretchBlt(
                                dst_dc,
                                0,
                                0,
                                dst_w as i32,
                                dst_h as i32,
                                src_dc,
                                0,
                                0,
                                src_w,
                                src_h,
                                SRCCOPY,
                            )
                            .as_bool();
                            if blt_ok {
                                let len = (dst_w as usize) * (dst_h as usize) * 4;
                                let slice = std::slice::from_raw_parts(bits as *const u8, len);
                                captured = Some((dst_w, dst_h, slice.to_vec()));
                            }
                            SelectObject(dst_dc, old_dst);
                        }
                        let _ = DeleteObject(HGDIOBJ(dst_bmp.0));
                    }
                    let _ = DeleteDC(dst_dc);
                }
            }

            SelectObject(src_dc, old_src);
            let _ = DeleteObject(HGDIOBJ(src_bmp.0));
            let _ = DeleteDC(src_dc);
            ReleaseDC(HWND::default(), screen_dc);
            captured
        };

        let (w, h, bgra) = pixels_and_dims?;
        let data_url = encode_bgra_thumbnail_jpeg(w, h, &bgra)?;
        if let Ok(mut guard) = cache.lock() {
            if guard.len() >= 64 {
                guard.retain(|k, _| parse_hwnd_win(k).is_some());
                if guard.len() >= 64 {
                    if let Some(oldest_key) = guard
                        .iter()
                        .min_by_key(|(_, (at, _))| *at)
                        .map(|(k, _)| k.clone())
                    {
                        guard.remove(&oldest_key);
                    }
                }
            }
            guard.insert(key, (std::time::Instant::now(), data_url.clone()));
        }
        Some(data_url)
    }
}

#[cfg(windows)]
#[allow(unused_imports)]
pub use platform::{
    capture_window_thumbnail, capture_window_thumbnails_batch, prewarm_window_thumbnail,
};

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn prewarm_window_thumbnail(_hwnd_raw: usize) {}

#[cfg(not(windows))]
pub fn capture_window_thumbnail(_raw_hwnd: &str, _max_w: u32, _max_h: u32) -> Option<String> {
    None
}

#[cfg(not(windows))]
pub fn capture_window_thumbnails_batch(
    _hwnds: &[String],
    _max_w: u32,
    _max_h: u32,
    _live: bool,
) -> HashMap<String, String> {
    HashMap::new()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn thumbnail_scaling_and_jpeg_encoding_reject_blank_frames() {
        assert_eq!(compute_thumbnail_size(1920, 1080, 240, 150), Some((240, 135)));
        assert_eq!(compute_thumbnail_size(800, 1200, 240, 150), Some((100, 150)));
        assert_eq!(compute_thumbnail_size(10, 10, 240, 150), None);

        let blank = vec![0u8; 32 * 24 * 4];
        assert!(encode_bgra_thumbnail_jpeg(32, 24, &blank).is_none());

        let mut colorful = vec![0u8; 32 * 24 * 4];
        for px in colorful.chunks_exact_mut(4) {
            px[0] = 220; // B
            px[1] = 140; // G
            px[2] = 48;  // R
            px[3] = 255; // A
        }
        let encoded = encode_bgra_thumbnail_jpeg(32, 24, &colorful).expect("valid jpeg");
        assert!(encoded.starts_with("data:image/jpeg;base64,"));
        assert!(encoded.len() > 100);
        assert!(is_unsafe_thumbnail_target(r"C:\Riot Games\Riot Vanguard\vgtray.exe"));
        assert!(!is_unsafe_thumbnail_target(r"C:\Windows\notepad.exe"));
    }
}
