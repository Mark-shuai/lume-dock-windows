use base64::Engine;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, RgbaImage};
use std::collections::{HashMap, VecDeque};
use std::io::Cursor;
use std::sync::{Mutex, OnceLock};

const MAX_ICON_CACHE: usize = 320;

struct IconCache {
    map: HashMap<String, Option<String>>,
    order: VecDeque<String>,
}

impl IconCache {
    fn new() -> Self {
        Self {
            map: HashMap::new(),
            order: VecDeque::new(),
        }
    }

    fn get(&self, key: &str) -> Option<&Option<String>> {
        self.map.get(key)
    }

    fn insert(&mut self, key: String, val: Option<String>) {
        if !self.map.contains_key(&key) {
            self.order.push_back(key.clone());
        }
        self.map.insert(key, val);
        while self.order.len() > MAX_ICON_CACHE {
            if let Some(old) = self.order.pop_front() {
                self.map.remove(&old);
            }
        }
    }

    fn clear_misses(&mut self) {
        self.map.retain(|_, v| v.is_some());
        self.order.retain(|k| self.map.contains_key(k));
    }
}

static ICON_CACHE: OnceLock<Mutex<IconCache>> = OnceLock::new();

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

#[cfg(windows)]
fn extract_windows_icon_uncached(target: &str) -> Option<String> {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Foundation::SIZE;
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleDC, DeleteDC, DeleteObject, GetDIBits, GetObjectW, BITMAP, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP,
    };
    use windows::Win32::System::Com::{
        CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{
        IShellItemImageFactory, SHCreateItemFromParsingName, SIIGBF_BIGGERSIZEOK,
        SIIGBF_ICONONLY,
    };

    let trimmed = target.trim();
    if trimmed.is_empty() {
        return None;
    }
    let parsing_name = if let Some(app_id) = trimmed.strip_prefix("apps-folder:") {
        format!("shell:AppsFolder\\{app_id}")
    } else if trimmed.starts_with("http://")
        || trimmed.starts_with("https://")
        || trimmed.starts_with("ms-")
    {
        return None;
    } else {
        trimmed.to_string()
    };

    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let res = (|| -> Option<String> {
            let wide = HSTRING::from(parsing_name);
            let factory: IShellItemImageFactory =
                SHCreateItemFromParsingName(PCWSTR(wide.as_ptr()), None).ok()?;
            let hbm: HBITMAP = factory
                .GetImage(
                    SIZE { cx: 128, cy: 128 },
                    SIIGBF_ICONONLY | SIIGBF_BIGGERSIZEOK,
                )
                .ok()?;

            let mut bm = BITMAP::default();
            let got_obj = GetObjectW(
                hbm,
                std::mem::size_of::<BITMAP>() as i32,
                Some(&mut bm as *mut BITMAP as *mut _),
            );
            if got_obj == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0 {
                let _ = DeleteObject(hbm);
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
            let _ = DeleteObject(hbm);
            if lines == 0 {
                return None;
            }

            // Detect whether alpha channel is all zero (legacy 24-bit style mask icon).
            let any_alpha = bgra.chunks_exact(4).any(|px| px[3] != 0);
            let mut rgba = Vec::with_capacity(bgra.len());
            for px in bgra.chunks_exact(4) {
                let b = px[0];
                let g = px[1];
                let r = px[2];
                let a = if any_alpha { px[3] } else { 255 };
                rgba.extend_from_slice(&[r, g, b, a]);
            }
            encode_normalized_rgba_png_data_url(width, height, rgba)
        })();
        if com_ok {
            CoUninitialize();
        }
        res
    }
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
            return hit.clone();
        }
    }
    let extracted = extract_windows_icon_uncached(target);
    if let Ok(mut guard) = cache.lock() {
        guard.insert(key, extracted.clone());
    }
    extracted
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
}
