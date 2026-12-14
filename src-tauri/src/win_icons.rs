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

pub fn decode_custom_icon_file(file_path: &str) -> Result<String, String> {
    let bytes = std::fs::read(file_path).map_err(|_| "无法读取图标文件".to_string())?;
    if bytes.len() > 8 * 1024 * 1024 {
        return Err("图标文件过大（最大 8 MB）".to_string());
    }
    let decoded = image::load_from_memory(&bytes).map_err(|_| "不支持的图片格式或文件已损坏".to_string())?;
    let (w, h) = (decoded.width(), decoded.height());
    if w == 0 || h == 0 || w > 4096 || h > 4096 {
        return Err("图片尺寸超出限制".to_string());
    }
    let resized = if w > 128 || h > 128 {
        decoded.resize(128, 128, FilterType::Lanczos3)
    } else {
        decoded
    };
    let mut out = Cursor::new(Vec::new());
    resized
        .write_to(&mut out, ImageFormat::Png)
        .map_err(|_| "图标编码失败".to_string())?;
    let b64 = base64::engine::general_purpose::STANDARD.encode(out.into_inner());
    Ok(format!("data:image/png;base64,{b64}"))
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
            encode_rgba_png_data_url(width, height, rgba)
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
}
