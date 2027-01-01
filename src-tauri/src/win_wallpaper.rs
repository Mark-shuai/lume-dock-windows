//! Offline Windows desktop wallpaper accent extraction (zero DLL injection, zero admin rights):
//! 3-tier pipeline covering live wallpapers (Wallpaper Engine / Lively / WorkerW DWM capture),
//! scene preview image resolution, and standard Windows static/TranscodedWallpaper decoding.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperAccentResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accent: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub surface_tint: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
    pub palette: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn rgb_to_hsl(r: u8, g: u8, b: u8) -> (f32, f32, f32) {
    let rf = r as f32 / 255.0;
    let gf = g as f32 / 255.0;
    let bf = b as f32 / 255.0;
    let max = rf.max(gf).max(bf);
    let min = rf.min(gf).min(bf);
    let l = (max + min) * 0.5;
    let d = max - min;
    if d < 1e-5 {
        return (0.0, 0.0, l);
    }
    let s = if l > 0.5 {
        d / (2.0 - max - min)
    } else {
        d / (max + min)
    };
    let mut h = if (max - rf).abs() < 1e-5 {
        (gf - bf) / d + if gf < bf { 6.0 } else { 0.0 }
    } else if (max - gf).abs() < 1e-5 {
        (bf - rf) / d + 2.0
    } else {
        (rf - gf) / d + 4.0
    };
    h *= 60.0;
    (h.rem_euclid(360.0), s.clamp(0.0, 1.0), l.clamp(0.0, 1.0))
}

fn hsl_to_hex(h: f32, s: f32, l: f32) -> String {
    let hue = h.rem_euclid(360.0) / 360.0;
    let sat = s.clamp(0.0, 1.0);
    let lig = l.clamp(0.0, 1.0);
    let (r, g, b) = if sat < 1e-5 {
        (lig, lig, lig)
    } else {
        let q = if lig < 0.5 {
            lig * (1.0 + sat)
        } else {
            lig + sat - lig * sat
        };
        let p = 2.0 * lig - q;
        let hue2rgb = |mut t: f32| {
            if t < 0.0 {
                t += 1.0;
            }
            if t > 1.0 {
                t -= 1.0;
            }
            if t < 1.0 / 6.0 {
                p + (q - p) * 6.0 * t
            } else if t < 0.5 {
                q
            } else if t < 2.0 / 3.0 {
                p + (q - p) * (2.0 / 3.0 - t) * 6.0
            } else {
                p
            }
        };
        (
            hue2rgb(hue + 1.0 / 3.0),
            hue2rgb(hue),
            hue2rgb(hue - 1.0 / 3.0),
        )
    };
    format!(
        "#{:02X}{:02X}{:02X}",
        (r * 255.0).round().clamp(0.0, 255.0) as u8,
        (g * 255.0).round().clamp(0.0, 255.0) as u8,
        (b * 255.0).round().clamp(0.0, 255.0) as u8
    )
}

fn extract_palette_with_thresholds(
    pixels: &[[u8; 3]],
    min_sat: f32,
    min_lum: f32,
    max_lum: f32,
) -> (Vec<String>, usize) {
    const BUCKETS: usize = 24;
    let mut scores = [0.0f32; BUCKETS];
    let mut hue_sin = [0.0f32; BUCKETS];
    let mut hue_cos = [0.0f32; BUCKETS];
    let mut sat_sum = [0.0f32; BUCKETS];
    let mut lig_sum = [0.0f32; BUCKETS];
    let mut wt_sum = [0.0f32; BUCKETS];
    let mut matched = 0usize;

    for &[r, g, b] in pixels {
        let (h, s, l) = rgb_to_hsl(r, g, b);
        if s < min_sat || l < min_lum || l > max_lum {
            continue;
        }
        matched += 1;
        let idx = ((h / 15.0).floor() as usize).min(BUCKETS - 1);
        let mid_bonus = (1.0 - (l - 0.50).abs() * 1.25).max(0.22);
        let weight = (0.35 + s * 1.65) * mid_bonus;
        scores[idx] += weight;
        let rad = h.to_radians();
        hue_sin[idx] += rad.sin() * weight;
        hue_cos[idx] += rad.cos() * weight;
        sat_sum[idx] += s * weight;
        lig_sum[idx] += l * weight;
        wt_sum[idx] += weight;
    }

    let mut ranked: Vec<(usize, f32)> = scores
        .iter()
        .enumerate()
        .filter(|(_, sc)| **sc > 0.0)
        .map(|(i, sc)| (i, *sc))
        .collect();
    ranked.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let mut chosen_hues: Vec<f32> = Vec::new();
    let mut palette: Vec<String> = Vec::new();
    for (idx, _) in ranked {
        let w = wt_sum[idx];
        if w <= 0.0 {
            continue;
        }
        let avg_h = hue_sin[idx].atan2(hue_cos[idx]).to_degrees().rem_euclid(360.0);
        let too_close = chosen_hues.iter().any(|prev| {
            let diff = (avg_h - prev).abs();
            diff.min(360.0 - diff) < 28.0
        });
        if too_close {
            continue;
        }
        let avg_s = (sat_sum[idx] / w).clamp(0.48, 0.86);
        let avg_l = (lig_sum[idx] / w).clamp(0.44, 0.60);
        chosen_hues.push(avg_h);
        palette.push(hsl_to_hex(avg_h, avg_s, avg_l));
        if palette.len() >= 4 {
            break;
        }
    }
    (palette, matched)
}

/// Extracts up to 4 harmonious, legible accent colors from sampled RGB wallpaper pixels.
/// Uses a primary balanced pass and falls back to a moody/dark-nature pass (for dark forest,
/// meadow grass, and night-sky wallpapers) before ever resorting to default blue.
pub fn extract_wallpaper_palette_from_rgb(pixels: &[[u8; 3]]) -> Vec<String> {
    let (mut palette, matched) = extract_palette_with_thresholds(pixels, 0.14, 0.08, 0.90);
    // If primary pass matched nothing or fewer than 4% of pixels (e.g. a very dark green grass
    // wallpaper with only a tiny bright speck), retry with relaxed low-lightness thresholds.
    if palette.is_empty() || (!pixels.is_empty() && matched * 25 < pixels.len()) {
        let (relaxed, relaxed_matched) = extract_palette_with_thresholds(pixels, 0.07, 0.03, 0.94);
        if !relaxed.is_empty() && (palette.is_empty() || relaxed_matched > matched.saturating_mul(3)) {
            palette = relaxed;
        }
    }
    if palette.is_empty() {
        palette.push("#0A84FF".into());
    }
    palette
}

/// Validates that a captured desktop/live-wallpaper frame actually contains visible image pixels
/// rather than an all-black or blank unredirected hardware surface.
pub fn has_meaningful_frame_pixels(pixels: &[[u8; 3]]) -> bool {
    if pixels.len() < 16 {
        return false;
    }
    let mut non_black = 0usize;
    let mut colorful = 0usize;
    let mut min_lum = 255u8;
    let mut max_lum = 0u8;
    for &[r, g, b] in pixels {
        let hi = r.max(g).max(b);
        let lo = r.min(g).min(b);
        if hi >= 14 {
            non_black += 1;
        }
        if hi >= 18 && hi.saturating_sub(lo) >= 6 {
            colorful += 1;
        }
        let lum = ((r as u16 * 77 + g as u16 * 150 + b as u16 * 29) >> 8) as u8;
        if lum < min_lum {
            min_lum = lum;
        }
        if lum > max_lum {
            max_lum = lum;
        }
    }
    let min_required = (pixels.len() / 20).max(1);
    non_black >= min_required
        && (max_lum.saturating_sub(min_lum) >= 6 || colorful >= min_required)
}

/// Returns true when two `#RRGGBB` accent colors differ noticeably enough to warrant updating
/// the Dock tint & showing a live wallpaper transition without flickering on minor frame noise.
pub fn accent_colors_significantly_different(prev_hex: &str, next_hex: &str) -> bool {
    let parse = |hex: &str| -> Option<(u8, u8, u8)> {
        let raw = hex.trim().strip_prefix('#')?;
        if raw.len() != 6 {
            return None;
        }
        Some((
            u8::from_str_radix(&raw[0..2], 16).ok()?,
            u8::from_str_radix(&raw[2..4], 16).ok()?,
            u8::from_str_radix(&raw[4..6], 16).ok()?,
        ))
    };
    let (Some((r1, g1, b1)), Some((r2, g2, b2))) = (parse(prev_hex), parse(next_hex)) else {
        return prev_hex.trim() != next_hex.trim();
    };
    let dr = (r1 as i16 - r2 as i16).abs();
    let dg = (g1 as i16 - g2 as i16).abs();
    let db = (b1 as i16 - b2 as i16).abs();
    if dr.max(dg).max(db) >= 24 {
        return true;
    }
    let (h1, _, _) = rgb_to_hsl(r1, g1, b1);
    let (h2, _, _) = rgb_to_hsl(r2, g2, b2);
    let dh = (h1 - h2).abs();
    dh.min(360.0 - dh) >= 14.0
}

pub fn is_known_live_wallpaper_exe(exe_path: &str) -> bool {
    let lower = exe_path
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    if lower.is_empty() {
        return false;
    }
    const KNOWN: &[&str] = &[
        "wallpaper32.exe",
        "wallpaper64.exe",
        "webwallpaper32.exe",
        "lively.exe",
        "livelywpf.exe",
        "sucrose",
        "upupoo",
        "bilibilidesktop",
        "desktopvideo",
        "rainwallpaper",
        "yuanqi",
        "birdwallpaper",
        "livewallpaper",
        "weebp",
        "desktophut",
        "plastuer",
        "pushvideo",
        "mpv.exe",
    ];
    KNOWN.iter().any(|k| lower == *k || lower.contains(k))
}

pub fn is_ignored_desktop_child(class_name: &str, exe_path: &str) -> bool {
    let cls = class_name.trim().to_ascii_lowercase();
    if matches!(
        cls.as_str(),
        "shelldll_defview"
            | "syslistview32"
            | "folderview"
            | "workerw"
            | "progman"
            | "button"
            | "static"
            | "tooltips_class32"
            | "sysheader32"
    ) {
        return true;
    }
    let exe = exe_path
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    matches!(
        exe.as_str(),
        "explorer.exe"
            | "lume-dock.exe"
            | "shellexperiencehost.exe"
            | "searchhost.exe"
            | "startmenuexperiencehost.exe"
    )
}

fn is_supported_static_image_ext(path: &str) -> bool {
    let lower = path.trim().to_ascii_lowercase();
    lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".png")
        || lower.ends_with(".bmp")
}

/// Parses Wallpaper Engine's `config.json` and returns the active Monitor0 (or first monitor)
/// wallpaper file path (typically `.../project.json` or an image/video file).
pub fn parse_wallpaper_engine_selected_file(config_json: &str) -> Option<String> {
    let root: serde_json::Value = serde_json::from_str(config_json).ok()?;
    let obj = root.as_object()?;
    for (_user_key, section) in obj {
        let Some(selected) = section
            .get("general")
            .and_then(|g| g.get("wallpaperconfig"))
            .and_then(|w| w.get("selectedwallpapers"))
            .and_then(|s| s.as_object())
        else {
            continue;
        };
        if let Some(f) = selected
            .get("Monitor0")
            .and_then(|m| m.get("file"))
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return Some(f.to_string());
        }
        for (_mon, entry) in selected {
            if let Some(f) = entry
                .get("file")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                return Some(f.to_string());
            }
        }
    }
    None
}

/// Parses Lively Wallpaper's `WallpaperLayout.json` and returns the active `LivelyInfoPath`.
pub fn parse_lively_wallpaper_info_path(layout_json: &str) -> Option<String> {
    let root: serde_json::Value = serde_json::from_str(layout_json).ok()?;
    let arr = root.as_array()?;
    for item in arr {
        if let Some(p) = item
            .get("LivelyInfoPath")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            return Some(p.to_string());
        }
    }
    None
}

/// Resolves a decodable preview image path from a Wallpaper Engine / Lively project file or folder.
pub fn resolve_preview_image_near_file(file_path: &str) -> Option<std::path::PathBuf> {
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return None;
    }
    let path = std::path::PathBuf::from(trimmed);
    if is_supported_static_image_ext(trimmed) && path.is_file() {
        return Some(path);
    }
    let dir = if path.is_dir() {
        path.clone()
    } else {
        path.parent()?.to_path_buf()
    };
    // Check JSON descriptor (`project.json` or `LivelyInfo.json`) for explicit preview filename.
    for meta_name in ["project.json", "LivelyInfo.json"] {
        let meta_path = dir.join(meta_name);
        if let Ok(raw) = std::fs::read_to_string(&meta_path) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                for key in ["preview", "Thumbnail", "Preview", "thumbnail"] {
                    if let Some(rel) = val.get(key).and_then(|v| v.as_str()).map(str::trim) {
                        if is_supported_static_image_ext(rel) {
                            let cand = dir.join(rel);
                            if cand.is_file() {
                                return Some(cand);
                            }
                        }
                    }
                }
            }
        }
    }
    for name in [
        "preview.jpg",
        "preview.jpeg",
        "preview.png",
        "preview.bmp",
        "thumbnail.jpg",
        "thumbnail.png",
    ] {
        let cand = dir.join(name);
        if cand.is_file() {
            return Some(cand);
        }
    }
    None
}

/// Returns true for Windows 11 24H2–26H2 HDR desktop wallpaper formats (JPEG XR `.jxr`/`.wdp`/`.hdp`)
/// that are not decoded by standard SDR image decoders and should fall back to DWM desktop capture.
pub fn is_hdr_jxr_wallpaper(path: &str) -> bool {
    let lower = path.trim().to_ascii_lowercase();
    lower.ends_with(".jxr") || lower.ends_with(".wdp") || lower.ends_with(".hdp")
}

/// Decodes any JPG/PNG/BMP image (including extensionless Windows `TranscodedWallpaper`) into a
/// compact 48×48 RGB pixel buffer using magic-byte format detection.
pub fn decode_image_file_rgb_48(path: &std::path::Path) -> Option<Vec<[u8; 3]>> {
    let reader = image::ImageReader::open(path).ok()?.with_guessed_format().ok()?;
    let img = reader.decode().ok()?;
    let thumb = img.thumbnail(48, 48).to_rgb8();
    Some(thumb.pixels().map(|p| p.0).collect())
}

/// Derives a calm, low-saturation glass surface tint RGB triplet (`"r, g, b"`) from a `#RRGGBB`
/// wallpaper accent color so translucent glass panels gently harmonize with the active desktop
/// wallpaper without hurting dark/light text contrast.
pub fn derive_wallpaper_surface_tint(accent_hex: &str) -> Option<String> {
    let raw = accent_hex.trim().strip_prefix('#')?;
    if raw.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&raw[0..2], 16).ok()?;
    let g = u8::from_str_radix(&raw[2..4], 16).ok()?;
    let b = u8::from_str_radix(&raw[4..6], 16).ok()?;
    let (h, s, _l) = rgb_to_hsl(r, g, b);
    let calm_hex = hsl_to_hex(h, (s * 0.58).clamp(0.24, 0.52), 0.50);
    let cr = u8::from_str_radix(&calm_hex[1..3], 16).ok()?;
    let cg = u8::from_str_radix(&calm_hex[3..5], 16).ok()?;
    let cb = u8::from_str_radix(&calm_hex[5..7], 16).ok()?;
    Some(format!("{cr}, {cg}, {cb}"))
}

#[cfg(windows)]
mod platform {
    use super::{
        decode_image_file_rgb_48, derive_wallpaper_surface_tint, extract_wallpaper_palette_from_rgb,
        has_meaningful_frame_pixels, is_hdr_jxr_wallpaper, is_ignored_desktop_child,
        is_known_live_wallpaper_exe, parse_lively_wallpaper_info_path,
        parse_wallpaper_engine_selected_file, resolve_preview_image_near_file,
        WallpaperAccentResult,
    };
    use crate::win_common::wide_nul;
    use crate::win_desktop::process_exe_path_by_pid;
    use windows::core::{PCWSTR, PWSTR};
    use windows::Win32::Foundation::{
        BOOL, HWND, LPARAM, RECT, RPC_E_CHANGED_MODE, S_FALSE, S_OK, WPARAM,
    };
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject,
        GetDC, ReleaseDC, SelectObject, SetStretchBltMode, StretchBlt, BITMAPINFO,
        BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HALFTONE, HGDIOBJ, SRCCOPY,
    };
    use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_LOCAL_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::{DesktopWallpaper, IDesktopWallpaper};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, EnumWindows, FindWindowExW, FindWindowW, GetClassNameW,
        GetSystemMetrics, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId,
        IsHungAppWindow, IsWindowVisible, SendMessageTimeoutW, SystemParametersInfoW, GWL_EXSTYLE,
        PW_RENDERFULLCONTENT, SMTO_ABORTIFHUNG, SM_CXSCREEN, SM_CYSCREEN, SPI_GETDESKWALLPAPER,
        WM_NULL, WS_EX_LAYERED, WS_EX_TRANSPARENT,
    };

    fn wallpaper_file_signature(path: &str) -> Option<String> {
        let meta = std::fs::metadata(path).ok()?;
        let len = meta.len();
        let mtime = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
            .map(|d| d.as_secs())
            .unwrap_or(0);
        Some(format!("{}|{}|{}", path.to_ascii_lowercase(), len, mtime))
    }

    fn window_class_name(hwnd: HWND) -> String {
        let mut buf = [0u16; 128];
        let len = unsafe { GetClassNameW(hwnd, &mut buf) };
        if len <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..len as usize])
    }

    #[derive(Clone)]
    struct LiveWallpaperCandidate {
        hwnd: HWND,
        host_workerw: Option<HWND>,
        exe_path: String,
        score: i32,
    }

    fn workerw_has_shell_defview(host: HWND) -> bool {
        let cls = wide_nul("SHELLDLL_DefView");
        unsafe {
            FindWindowExW(host, HWND::default(), PCWSTR(cls.as_ptr()), PCWSTR::null())
                .map(|h| !h.0.is_null())
                .unwrap_or(false)
        }
    }

    /// Discovers active live wallpaper windows attached under `Progman` (Win11 24H2+) or top-level
    /// `WorkerW` hosts (Win10 / Win11 22H2–23H2), returning candidates sorted by confidence.
    /// Zero DLL injection; strictly read-only Win32 window inspection.
    fn find_live_wallpaper_candidates() -> Vec<LiveWallpaperCandidate> {
        let screen_w = unsafe { GetSystemMetrics(SM_CXSCREEN) }.max(1024);
        let screen_h = unsafe { GetSystemMetrics(SM_CYSCREEN) }.max(600);
        let min_w = (screen_w * 3 / 4).max(640);
        let min_h = (screen_h * 3 / 4).max(360);

        let mut hosts: Vec<(HWND, bool)> = Vec::new();
        let progman_cls = wide_nul("Progman");
        if let Ok(progman) = unsafe { FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null()) } {
            if !progman.0.is_null() {
                hosts.push((progman, false));
            }
        }

        struct WorkerCtx {
            list: Vec<HWND>,
        }
        unsafe extern "system" fn enum_workerw_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut WorkerCtx);
            let cls = window_class_name(hwnd);
            if cls.eq_ignore_ascii_case("WorkerW") {
                ctx.list.push(hwnd);
            }
            BOOL(1)
        }
        let mut wctx = WorkerCtx { list: Vec::new() };
        unsafe {
            let _ = EnumWindows(
                Some(enum_workerw_cb),
                LPARAM(&mut wctx as *mut WorkerCtx as isize),
            );
        }
        for w in wctx.list {
            let clean_workerw = !workerw_has_shell_defview(w);
            hosts.push((w, clean_workerw));
        }

        struct ChildCtx {
            min_w: i32,
            min_h: i32,
            host_workerw: Option<HWND>,
            seen: Vec<usize>,
            out: Vec<LiveWallpaperCandidate>,
        }
        unsafe extern "system" fn enum_child_cb(child: HWND, lparam: LPARAM) -> BOOL {
            let ctx = &mut *(lparam.0 as *mut ChildCtx);
            let raw = child.0 as usize;
            if raw == 0 || ctx.seen.contains(&raw) {
                return BOOL(1);
            }
            if !IsWindowVisible(child).as_bool() {
                return BOOL(1);
            }
            let mut rc = RECT::default();
            if GetWindowRect(child, &mut rc).is_err() {
                return BOOL(1);
            }
            let w = rc.right - rc.left;
            let h = rc.bottom - rc.top;
            if w < ctx.min_w || h < ctx.min_h {
                return BOOL(1);
            }
            let cls = window_class_name(child);
            let mut pid = 0u32;
            GetWindowThreadProcessId(child, Some(&mut pid));
            let exe_path = process_exe_path_by_pid(pid);
            if is_ignored_desktop_child(&cls, &exe_path) {
                return BOOL(1);
            }
            let ex_style = GetWindowLongW(child, GWL_EXSTYLE) as u32;
            let is_layered_overlay =
                (ex_style & WS_EX_LAYERED.0) != 0 && (ex_style & WS_EX_TRANSPARENT.0) != 0;
            let mut score = if is_known_live_wallpaper_exe(&exe_path) {
                120
            } else if is_layered_overlay {
                10
            } else {
                55
            };
            if ctx.host_workerw.is_some() {
                score += 15;
            }
            ctx.seen.push(raw);
            ctx.out.push(LiveWallpaperCandidate {
                hwnd: child,
                host_workerw: ctx.host_workerw,
                exe_path,
                score,
            });
            BOOL(1)
        }

        let mut cctx = ChildCtx {
            min_w,
            min_h,
            host_workerw: None,
            seen: Vec::new(),
            out: Vec::new(),
        };
        for (host, clean_workerw) in hosts {
            cctx.host_workerw = if clean_workerw { Some(host) } else { None };
            unsafe {
                let _ = EnumChildWindows(
                    host,
                    Some(enum_child_cb),
                    LPARAM(&mut cctx as *mut ChildCtx as isize),
                );
            }
        }
        cctx.out.sort_by(|a, b| b.score.cmp(&a.score));
        cctx.out.truncate(4);
        cctx.out
    }

    /// Captures a live wallpaper HWND into a tiny 48×48 RGB buffer using DWM `PW_RENDERFULLCONTENT`
    /// with a strict 90ms hung-window guard. Returns `None` if hung or if the surface is blank.
    fn capture_hwnd_rgb_48(hwnd: HWND) -> Option<Vec<[u8; 3]>> {
        if hwnd.0.is_null() {
            return None;
        }
        unsafe {
            if !IsWindowVisible(hwnd).as_bool() || IsHungAppWindow(hwnd).as_bool() {
                return None;
            }
            if SendMessageTimeoutW(
                hwnd,
                WM_NULL,
                WPARAM(0),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                90,
                None,
            )
            .0 == 0
            {
                return None;
            }
            let mut rect = RECT::default();
            if GetWindowRect(hwnd, &mut rect).is_err() {
                return None;
            }
            let src_w = rect.right - rect.left;
            let src_h = rect.bottom - rect.top;
            if src_w < 64 || src_h < 64 || src_w > 16384 || src_h > 16384 {
                return None;
            }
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

            let mut pixels: Option<Vec<[u8; 3]>> = None;
            if printed {
                const DST_W: i32 = 48;
                const DST_H: i32 = 48;
                let dst_dc = CreateCompatibleDC(screen_dc);
                if !dst_dc.is_invalid() {
                    let bmi = BITMAPINFO {
                        bmiHeader: BITMAPINFOHEADER {
                            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                            biWidth: DST_W,
                            biHeight: -DST_H,
                            biPlanes: 1,
                            biBitCount: 32,
                            biCompression: BI_RGB.0,
                            ..Default::default()
                        },
                        ..Default::default()
                    };
                    let mut bits: *mut std::ffi::c_void = std::ptr::null_mut();
                    if let Ok(dst_bmp) =
                        CreateDIBSection(dst_dc, &bmi, DIB_RGB_COLORS, &mut bits, None, 0)
                    {
                        if !bits.is_null() {
                            let old_dst = SelectObject(dst_dc, HGDIOBJ(dst_bmp.0));
                            let _ = SetStretchBltMode(dst_dc, HALFTONE);
                            let blt_ok = StretchBlt(
                                dst_dc, 0, 0, DST_W, DST_H, src_dc, 0, 0, src_w, src_h, SRCCOPY,
                            )
                            .as_bool();
                            if blt_ok {
                                let len = (DST_W as usize) * (DST_H as usize) * 4;
                                let bgra = std::slice::from_raw_parts(bits as *const u8, len);
                                let mut rgb = Vec::with_capacity((DST_W * DST_H) as usize);
                                for px in bgra.chunks_exact(4) {
                                    // 32-bit BI_RGB DIB stores channels as [B, G, R, A]
                                    rgb.push([px[2], px[1], px[0]]);
                                }
                                if has_meaningful_frame_pixels(&rgb) {
                                    pixels = Some(rgb);
                                }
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
            pixels
        }
    }

    fn find_wallpaper_engine_config_path(exe_path: &str) -> Option<std::path::PathBuf> {
        let p = std::path::Path::new(exe_path);
        let dir = p.parent()?;
        let direct = dir.join("config.json");
        if direct.is_file() {
            return Some(direct);
        }
        let parent_cfg = dir.parent()?.join("config.json");
        if parent_cfg.is_file() {
            return Some(parent_cfg);
        }
        None
    }

    fn live_wallpaper_config_signature(cand: &LiveWallpaperCandidate) -> String {
        let hwnd_hex = cand.hwnd.0 as usize;
        if let Some(cfg) = find_wallpaper_engine_config_path(&cand.exe_path) {
            if let Some(sig) = wallpaper_file_signature(&cfg.to_string_lossy()) {
                return format!("live:{hwnd_hex:x}|we:{sig}");
            }
        }
        if cand.exe_path.to_ascii_lowercase().contains("lively") {
            if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
                let lively = std::path::PathBuf::from(local_app)
                    .join("Lively Wallpaper")
                    .join("WallpaperLayout.json");
                if lively.is_file() {
                    if let Some(sig) = wallpaper_file_signature(&lively.to_string_lossy()) {
                        return format!("live:{hwnd_hex:x}|lively:{sig}");
                    }
                }
            }
        }
        format!("live:{hwnd_hex:x}|{}", cand.exe_path.to_ascii_lowercase())
    }

    fn resolve_live_wallpaper_preview_image(cand: &LiveWallpaperCandidate) -> Option<std::path::PathBuf> {
        if let Some(cfg) = find_wallpaper_engine_config_path(&cand.exe_path) {
            if let Ok(raw) = std::fs::read_to_string(&cfg) {
                if let Some(file) = parse_wallpaper_engine_selected_file(&raw) {
                    if let Some(img) = resolve_preview_image_near_file(&file) {
                        return Some(img);
                    }
                }
            }
        }
        if cand.exe_path.to_ascii_lowercase().contains("lively") {
            if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
                let lively = std::path::PathBuf::from(local_app)
                    .join("Lively Wallpaper")
                    .join("WallpaperLayout.json");
                if let Ok(raw) = std::fs::read_to_string(&lively) {
                    if let Some(info_path) = parse_lively_wallpaper_info_path(&raw) {
                        if let Some(img) = resolve_preview_image_near_file(&info_path) {
                            return Some(img);
                        }
                    }
                }
            }
        }
        None
    }

    struct ComInitGuard(bool);
    impl Drop for ComInitGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    struct CoTaskPwstr(PWSTR);
    impl CoTaskPwstr {
        fn as_pcwstr(&self) -> PCWSTR {
            PCWSTR(self.0 .0 as *const u16)
        }
        fn to_string_lossy(&self) -> String {
            if self.0.is_null() {
                String::new()
            } else {
                unsafe { String::from_utf16_lossy(self.0.as_wide()) }
            }
        }
    }
    impl Drop for CoTaskPwstr {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe { CoTaskMemFree(Some(self.0 .0 as *const std::ffi::c_void)) };
            }
        }
    }

    /// Queries the official Windows 10/11 COM `IDesktopWallpaper` interface for the primary
    /// monitor's active wallpaper path. Unlike legacy `SPI_GETDESKWALLPAPER`, this works accurately
    /// with Win11 24H2–26H2 Windows Spotlight, per-monitor wallpapers, and HDR `.jxr` wallpapers.
    fn resolve_com_desktop_wallpaper_path() -> Option<String> {
        unsafe {
            let hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let should_uninit = hr == S_OK || hr == S_FALSE;
            if !should_uninit && hr != RPC_E_CHANGED_MODE {
                return None;
            }
            let _com_guard = ComInitGuard(should_uninit);
            let wp: IDesktopWallpaper =
                CoCreateInstance(&DesktopWallpaper, None, CLSCTX_LOCAL_SERVER).ok()?;
            let count = wp.GetMonitorDevicePathCount().unwrap_or(0).min(16);
            let mut fallback_path: Option<String> = None;
            for idx in 0..count {
                let Ok(raw_id) = wp.GetMonitorDevicePathAt(idx) else {
                    continue;
                };
                let mon_id = CoTaskPwstr(raw_id);
                if mon_id.0.is_null() {
                    continue;
                }
                let is_primary = wp
                    .GetMonitorRECT(mon_id.as_pcwstr())
                    .map(|rc| rc.left == 0 && rc.top == 0)
                    .unwrap_or(idx == 0);
                if let Ok(raw_wp) = wp.GetWallpaper(mon_id.as_pcwstr()) {
                    let wp_str = CoTaskPwstr(raw_wp).to_string_lossy().trim().to_string();
                    if !wp_str.is_empty() && std::path::Path::new(&wp_str).is_file() {
                        if is_primary {
                            return Some(wp_str);
                        }
                        if fallback_path.is_none() {
                            fallback_path = Some(wp_str);
                        }
                    }
                }
            }
            if fallback_path.is_some() {
                return fallback_path;
            }
            if let Ok(raw_wp) = wp.GetWallpaper(PCWSTR::null()) {
                let wp_str = CoTaskPwstr(raw_wp).to_string_lossy().trim().to_string();
                if !wp_str.is_empty() && std::path::Path::new(&wp_str).is_file() {
                    return Some(wp_str);
                }
            }
            None
        }
    }

    /// Tier-4 fallback for Win11 24H2–26H2 HDR `.jxr` wallpapers, Spotlight, or formats
    /// unsupported by `image`: captures the DWM desktop wallpaper host (`Progman` / clean `WorkerW`).
    fn capture_desktop_wallpaper_host_rgb_48() -> Option<Vec<[u8; 3]>> {
        let mut hosts: Vec<HWND> = Vec::new();
        let progman_cls = wide_nul("Progman");
        let worker_cls = wide_nul("WorkerW");
        if let Ok(progman) = unsafe { FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null()) } {
            if !progman.0.is_null() {
                let mut child = HWND::default();
                for _ in 0..8 {
                    let Ok(next) = (unsafe {
                        FindWindowExW(progman, child, PCWSTR(worker_cls.as_ptr()), PCWSTR::null())
                    }) else {
                        break;
                    };
                    if next.0.is_null() {
                        break;
                    }
                    if !workerw_has_shell_defview(next) {
                        hosts.push(next);
                    }
                    child = next;
                }
                hosts.push(progman);
            }
        }
        let mut top_w = HWND::default();
        for _ in 0..16 {
            let Ok(next) = (unsafe {
                FindWindowExW(
                    HWND::default(),
                    top_w,
                    PCWSTR(worker_cls.as_ptr()),
                    PCWSTR::null(),
                )
            }) else {
                break;
            };
            if next.0.is_null() {
                break;
            }
            if !workerw_has_shell_defview(next) && !hosts.contains(&next) {
                hosts.push(next);
            }
            top_w = next;
        }
        for host in hosts {
            if let Some(pixels) = capture_hwnd_rgb_48(host) {
                return Some(pixels);
            }
        }
        None
    }

    fn resolve_static_wallpaper_path() -> Option<String> {
        if let Some(com_path) = resolve_com_desktop_wallpaper_path() {
            return Some(com_path);
        }
        let mut buf = vec![0u16; 520];
        let ok = unsafe {
            SystemParametersInfoW(
                SPI_GETDESKWALLPAPER,
                buf.len() as u32,
                Some(buf.as_mut_ptr() as *mut std::ffi::c_void),
                Default::default(),
            )
            .is_ok()
        };
        if ok {
            let nul = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
            let wp_path = String::from_utf16_lossy(&buf[..nul]).trim().to_string();
            if !wp_path.is_empty() && std::path::Path::new(&wp_path).is_file() {
                return Some(wp_path);
            }
        }
        if let Ok(appdata) = std::env::var("APPDATA") {
            let transcoded = std::path::PathBuf::from(appdata)
                .join("Microsoft")
                .join("Windows")
                .join("Themes")
                .join("TranscodedWallpaper");
            if transcoded.is_file() {
                return Some(transcoded.to_string_lossy().to_string());
            }
        }
        None
    }

    pub fn current_wallpaper_signature() -> Option<String> {
        let live_cands = find_live_wallpaper_candidates();
        if let Some(primary) = live_cands.first() {
            return Some(live_wallpaper_config_signature(primary));
        }
        let wp_path = resolve_static_wallpaper_path()?;
        wallpaper_file_signature(&wp_path)
    }

    fn build_wallpaper_accent_ok(pixels: &[[u8; 3]], sig: Option<String>) -> WallpaperAccentResult {
        let palette = extract_wallpaper_palette_from_rgb(pixels);
        let accent = palette.first().cloned();
        let surface_tint = accent.as_deref().and_then(derive_wallpaper_surface_tint);
        WallpaperAccentResult {
            ok: true,
            accent,
            surface_tint,
            signature: sig,
            palette,
            message: None,
        }
    }

    pub fn extract_wallpaper_accent() -> WallpaperAccentResult {
        // Tier 1: Capture active live wallpaper layer (Wallpaper Engine / Lively / WorkerW) via
        // DWM PW_RENDERFULLCONTENT so live desktops never read the hidden static Windows wallpaper.
        let live_cands = find_live_wallpaper_candidates();
        for cand in &live_cands {
            let sig = Some(live_wallpaper_config_signature(cand));
            if let Some(pixels) = capture_hwnd_rgb_48(cand.hwnd) {
                return build_wallpaper_accent_ok(&pixels, sig);
            }
            if let Some(host_w) = cand.host_workerw {
                if let Some(pixels) = capture_hwnd_rgb_48(host_w) {
                    return build_wallpaper_accent_ok(&pixels, sig);
                }
            }
        }
        // Tier 2: If a hardware video overlay caused PrintWindow to return blank, read the active
        // Wallpaper Engine / Lively scene preview image directly from its local config.
        for cand in &live_cands {
            if let Some(preview_img) = resolve_live_wallpaper_preview_image(cand) {
                if let Some(pixels) = decode_image_file_rgb_48(&preview_img) {
                    if has_meaningful_frame_pixels(&pixels) {
                        return build_wallpaper_accent_ok(
                            &pixels,
                            Some(live_wallpaper_config_signature(cand)),
                        );
                    }
                }
            }
        }
        // Tier 3: Standard Windows static / Spotlight / per-monitor wallpaper via COM IDesktopWallpaper,
        // SPI_GETDESKWALLPAPER, or TranscodedWallpaper.
        let wp_path = resolve_static_wallpaper_path();
        let sig = wp_path.as_deref().and_then(wallpaper_file_signature);
        if let Some(ref path_str) = wp_path {
            if !is_hdr_jxr_wallpaper(path_str) {
                if let Some(pixels) = decode_image_file_rgb_48(std::path::Path::new(path_str)) {
                    return build_wallpaper_accent_ok(&pixels, sig);
                }
            }
        }
        // Tier 4: Win11 24H2–26H2 HDR `.jxr` / Windows Spotlight / undecodable static wallpaper ->
        // capture the DWM desktop wallpaper host directly (zero injection).
        if let Some(pixels) = capture_desktop_wallpaper_host_rgb_48() {
            return build_wallpaper_accent_ok(&pixels, sig);
        }
        if wp_path.is_none() {
            return WallpaperAccentResult {
                ok: false,
                accent: None,
                surface_tint: None,
                signature: None,
                palette: Vec::new(),
                message: Some("当前桌面未设置图片壁纸（可能是纯色背景）".into()),
            };
        }
        WallpaperAccentResult {
            ok: false,
            accent: None,
            surface_tint: None,
            signature: sig,
            palette: Vec::new(),
            message: Some("壁纸格式暂不支持取色（支持 JPG/PNG/BMP 与 Win11 HDR/聚焦桌面抓取）".into()),
        }
    }
}

#[cfg(windows)]
pub use platform::{current_wallpaper_signature, extract_wallpaper_accent};

#[cfg(not(windows))]
pub fn extract_wallpaper_accent() -> WallpaperAccentResult {
    WallpaperAccentResult {
        ok: false,
        accent: None,
        surface_tint: None,
        signature: None,
        palette: Vec::new(),
        message: Some("壁纸自动取色仅支持 Windows 桌面".into()),
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn current_wallpaper_signature() -> Option<String> {
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wallpaper_palette_extracts_vibrant_distinct_accents_and_ignores_gray() {
        let mut pixels = Vec::new();
        // Gray/black/white background noise should be ignored
        for _ in 0..80 {
            pixels.push([24, 24, 26]);
            pixels.push([245, 245, 247]);
            pixels.push([128, 128, 128]);
        }
        // Dominant warm sunset amber + secondary teal ocean
        for _ in 0..60 {
            pixels.push([235, 130, 35]);
        }
        for _ in 0..35 {
            pixels.push([30, 185, 175]);
        }
        let palette = extract_wallpaper_palette_from_rgb(&pixels);
        assert!(palette.len() >= 2, "expected at least 2 distinct colors, got {:?}", palette);
        assert!(palette.iter().all(|hex| hex.len() == 7 && hex.starts_with('#')));
        // Pure monochrome fallback must still return a valid default accent.
        let mono = extract_wallpaper_palette_from_rgb(&[[12, 12, 12], [200, 200, 200]]);
        assert_eq!(mono, vec!["#0A84FF".to_string()]);
    }

    #[test]
    fn wallpaper_surface_tint_derives_calm_rgb_triplet_and_rejects_bad_hex() {
        let tint = derive_wallpaper_surface_tint("#0A84FF").expect("valid hex tint");
        let parts: Vec<u8> = tint.split(',').map(|p| p.trim().parse::<u8>().unwrap()).collect();
        assert_eq!(parts.len(), 3);
        assert!(parts[2] > parts[0], "blue accent should keep blue channel dominant");
        assert!(derive_wallpaper_surface_tint("not-a-color").is_none());
    }

    #[test]
    fn dark_grass_wallpaper_extracts_green_accent_instead_of_default_blue() {
        // Simulates a dark olive/forest meadow grass wallpaper (low lightness l~0.06..0.14)
        let mut pixels = Vec::new();
        for _ in 0..160 {
            pixels.push([22, 32, 14]);
            pixels.push([30, 44, 18]);
            pixels.push([38, 52, 22]);
        }
        let palette = extract_wallpaper_palette_from_rgb(&pixels);
        assert!(!palette.is_empty());
        let first = &palette[0];
        assert_ne!(first, "#0A84FF", "dark green wallpaper must never fall back to blue");
        let r = u8::from_str_radix(&first[1..3], 16).unwrap();
        let g = u8::from_str_radix(&first[3..5], 16).unwrap();
        let b = u8::from_str_radix(&first[5..7], 16).unwrap();
        assert!(g > b && g >= r, "extracted accent {first} must be green-dominant");
    }

    #[test]
    fn live_wallpaper_helpers_detect_engines_validate_frames_and_parse_configs() {
        assert!(is_known_live_wallpaper_exe(r"D:\Steam\wallpaper_engine\wallpaper64.exe"));
        assert!(is_known_live_wallpaper_exe(r"C:\Apps\Lively Wallpaper\Lively.exe"));
        assert!(!is_known_live_wallpaper_exe(r"C:\Windows\explorer.exe"));
        assert!(is_ignored_desktop_child("SHELLDLL_DefView", r"C:\Windows\explorer.exe"));
        assert!(is_ignored_desktop_child("SysListView32", ""));
        assert!(!is_ignored_desktop_child("WPELiveWallpaper", r"D:\Steam\wallpaper64.exe"));

        // Blank all-black buffer must be rejected; moody dark-green meadow frame must pass
        let blank = vec![[0u8, 0, 0]; 64];
        assert!(!has_meaningful_frame_pixels(&blank));
        let mut grass = vec![[22u8, 34, 15]; 32];
        grass.extend(vec![[42u8, 58, 26]; 32]);
        assert!(has_meaningful_frame_pixels(&grass));

        // Accent delta filter avoids flicker on tiny jitter while passing real transitions
        assert!(!accent_colors_significantly_different("#4E9F3D", "#52A240"));
        assert!(accent_colors_significantly_different("#0E52DD", "#4E9F3D"));

        // Wallpaper Engine config.json & Lively WallpaperLayout.json parsing
        let we_cfg = r#"{
            "?installdirectory": "D:/Steam/wallpaper_engine",
            "Mark": {
                "general": {
                    "wallpaperconfig": {
                        "selectedwallpapers": {
                            "Monitor0": { "file": "D:/Workshop/431960/12345/project.json" }
                        }
                    }
                }
            }
        }"#;
        assert_eq!(
            parse_wallpaper_engine_selected_file(we_cfg).as_deref(),
            Some("D:/Workshop/431960/12345/project.json")
        );
        let lively_cfg = r#"[{"LivelyInfoPath":"C:\\Lively\\wp1\\LivelyInfo.json"}]"#;
        assert_eq!(
            parse_lively_wallpaper_info_path(lively_cfg).as_deref(),
            Some(r"C:\Lively\wp1\LivelyInfo.json")
        );

        // Extensionless TranscodedWallpaper magic-byte decoding
        let dir = std::env::temp_dir().join(format!("lume_wp_decode_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let no_ext = dir.join("TranscodedWallpaper");
        let img = image::RgbImage::from_pixel(16, 16, image::Rgb([44, 86, 36]));
        image::DynamicImage::ImageRgb8(img)
            .write_to(&mut std::fs::File::create(&no_ext).unwrap(), image::ImageFormat::Png)
            .unwrap();
        let decoded = decode_image_file_rgb_48(&no_ext).expect("extensionless image must decode");
        assert!(has_meaningful_frame_pixels(&decoded));
        let pal = extract_wallpaper_palette_from_rgb(&decoded);
        let r = u8::from_str_radix(&pal[0][1..3], 16).unwrap();
        let g = u8::from_str_radix(&pal[0][3..5], 16).unwrap();
        let b = u8::from_str_radix(&pal[0][5..7], 16).unwrap();
        assert!(g > r && g > b, "extensionless green wallpaper must yield green accent {}", pal[0]);

        // Verify Wallpaper Engine project.json -> preview.jpg resolution
        let proj = dir.join("project.json");
        let prev = dir.join("preview.jpg");
        std::fs::write(&proj, r#"{"title":"Meadow Grass","preview":"preview.jpg"}"#).unwrap();
        std::fs::copy(&no_ext, &prev).unwrap();
        let resolved = resolve_preview_image_near_file(&proj.to_string_lossy())
            .expect("must resolve preview.jpg from project.json");
        assert_eq!(resolved, prev);
        let _ = std::fs::remove_dir_all(&dir);

        // Win11 24H2–26H2 HDR JPEG XR wallpaper detection
        assert!(is_hdr_jxr_wallpaper(r"C:\Users\Demo\Pictures\hdr_bg.JXR"));
        assert!(is_hdr_jxr_wallpaper(r"C:\Windows\Web\Wallpaper\hdr.wdp"));
        assert!(!is_hdr_jxr_wallpaper(r"C:\Windows\Web\Wallpaper\img0.jpg"));
    }
}
