//! Native Windows desktop utilities (zero DLL injection, zero admin rights):
//! 1. Real system master volume get/set & mute via COM `IAudioEndpointVolume`.
//! 2. One-click Windows Light/Dark theme toggle via HKCU Personalize registry + `WM_SETTINGCHANGE`.
//! 3. Offline desktop wallpaper accent color extraction via `SPI_GETDESKWALLPAPER` + HSL scoring.

use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioVolumeState {
    pub supported: bool,
    pub percent: u8,
    pub muted: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemThemeState {
    pub supported: bool,
    pub dark: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WallpaperAccentResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accent: Option<String>,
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

/// Extracts up to 4 harmonious, legible accent colors from sampled RGB wallpaper pixels.
/// Avoids near-black, near-white, and muddy gray buckets, normalizing saturation/lightness
/// so the returned accent pops cleanly on both dark and light translucent glass.
pub fn extract_wallpaper_palette_from_rgb(pixels: &[[u8; 3]]) -> Vec<String> {
    const BUCKETS: usize = 24;
    let mut scores = [0.0f32; BUCKETS];
    let mut hue_sin = [0.0f32; BUCKETS];
    let mut hue_cos = [0.0f32; BUCKETS];
    let mut sat_sum = [0.0f32; BUCKETS];
    let mut lig_sum = [0.0f32; BUCKETS];
    let mut wt_sum = [0.0f32; BUCKETS];

    for &[r, g, b] in pixels {
        let (h, s, l) = rgb_to_hsl(r, g, b);
        if s < 0.16 || l < 0.12 || l > 0.90 {
            continue;
        }
        let idx = ((h / 15.0).floor() as usize).min(BUCKETS - 1);
        let mid_bonus = (1.0 - (l - 0.52).abs() * 1.35).max(0.2);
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
        let avg_s = (sat_sum[idx] / w).clamp(0.56, 0.88);
        let avg_l = (lig_sum[idx] / w).clamp(0.46, 0.62);
        chosen_hues.push(avg_h);
        palette.push(hsl_to_hex(avg_h, avg_s, avg_l));
        if palette.len() >= 4 {
            break;
        }
    }

    if palette.is_empty() {
        palette.push("#0A84FF".into());
    }
    palette
}

#[cfg(windows)]
mod platform {
    use super::{
        extract_wallpaper_palette_from_rgb, AudioVolumeState, SystemThemeState,
        WallpaperAccentResult,
    };
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IMMDeviceEnumerator, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        SendMessageTimeoutW, SystemParametersInfoW, HWND_BROADCAST, SMTO_ABORTIFHUNG,
        SPI_GETDESKWALLPAPER, WM_SETTINGCHANGE,
    };

    const PERSONALIZE_KEY: &str =
        "Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize";

    fn wide_nul(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(Some(0)).collect()
    }

    fn with_endpoint<F, T>(f: F) -> Option<T>
    where
        F: FnOnce(&IAudioEndpointVolume) -> Option<T>,
    {
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<T> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .ok()?;
                let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
                f(&endpoint)
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        }
    }

    pub fn get_system_volume() -> AudioVolumeState {
        with_endpoint(|ep| unsafe {
            let scalar = ep.GetMasterVolumeLevelScalar().ok()?;
            let muted = ep.GetMute().ok().map(|b| b.as_bool()).unwrap_or(false);
            Some(AudioVolumeState {
                supported: true,
                percent: (scalar.clamp(0.0, 1.0) * 100.0).round() as u8,
                muted,
            })
        })
        .unwrap_or(AudioVolumeState {
            supported: false,
            percent: 50,
            muted: false,
        })
    }

    pub fn set_system_volume(percent: Option<u8>, muted: Option<bool>) -> AudioVolumeState {
        with_endpoint(|ep| unsafe {
            if let Some(p) = percent {
                let scalar = (p.min(100) as f32) / 100.0;
                let _ = ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null());
                if p > 0 && muted.is_none() {
                    let _ = ep.SetMute(false, std::ptr::null());
                }
            }
            if let Some(m) = muted {
                let _ = ep.SetMute(m, std::ptr::null());
            }
            let scalar = ep.GetMasterVolumeLevelScalar().ok().unwrap_or(0.5);
            let now_muted = ep.GetMute().ok().map(|b| b.as_bool()).unwrap_or(false);
            Some(AudioVolumeState {
                supported: true,
                percent: (scalar.clamp(0.0, 1.0) * 100.0).round() as u8,
                muted: now_muted,
            })
        })
        .unwrap_or(AudioVolumeState {
            supported: false,
            percent: percent.unwrap_or(50).min(100),
            muted: muted.unwrap_or(false),
        })
    }

    pub fn get_system_theme() -> SystemThemeState {
        let sub = wide_nul(PERSONALIZE_KEY);
        let val_name = wide_nul("AppsUseLightTheme");
        unsafe {
            let mut hkey = HKEY::default();
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(sub.as_ptr()),
                0,
                KEY_READ,
                &mut hkey,
            )
            .is_err()
            {
                return SystemThemeState {
                    supported: true,
                    dark: true,
                };
            }
            let mut data = 1u32;
            let mut size = std::mem::size_of::<u32>() as u32;
            let ok = RegQueryValueExW(
                hkey,
                PCWSTR(val_name.as_ptr()),
                None,
                None,
                Some(&mut data as *mut u32 as *mut u8),
                Some(&mut size),
            )
            .is_ok();
            let _ = RegCloseKey(hkey);
            SystemThemeState {
                supported: true,
                dark: if ok { data == 0 } else { true },
            }
        }
    }

    pub fn set_system_theme(dark: bool) -> SystemThemeState {
        let sub = wide_nul(PERSONALIZE_KEY);
        let dword: u32 = if dark { 0 } else { 1 };
        let bytes = dword.to_le_bytes();
        unsafe {
            let mut hkey = HKEY::default();
            if RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(sub.as_ptr()),
                0,
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hkey,
                None,
            )
            .is_ok()
            {
                let apps_name = wide_nul("AppsUseLightTheme");
                let sys_name = wide_nul("SystemUsesLightTheme");
                let _ = RegSetValueExW(
                    hkey,
                    PCWSTR(apps_name.as_ptr()),
                    0,
                    REG_DWORD,
                    Some(&bytes),
                );
                let _ = RegSetValueExW(
                    hkey,
                    PCWSTR(sys_name.as_ptr()),
                    0,
                    REG_DWORD,
                    Some(&bytes),
                );
                let _ = RegCloseKey(hkey);

                let param = wide_nul("ImmersiveColorSet");
                let _ = SendMessageTimeoutW(
                    HWND_BROADCAST,
                    WM_SETTINGCHANGE,
                    WPARAM(0),
                    LPARAM(param.as_ptr() as isize),
                    SMTO_ABORTIFHUNG,
                    1000,
                    None,
                );
            }
        }
        get_system_theme()
    }

    pub fn extract_wallpaper_accent() -> WallpaperAccentResult {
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
        if !ok {
            return WallpaperAccentResult {
                ok: false,
                accent: None,
                palette: Vec::new(),
                message: Some("无法读取当前 Windows 壁纸路径".into()),
            };
        }
        let nul = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
        let wp_path = String::from_utf16_lossy(&buf[..nul]).trim().to_string();
        if wp_path.is_empty() || !std::path::Path::new(&wp_path).exists() {
            return WallpaperAccentResult {
                ok: false,
                accent: None,
                palette: Vec::new(),
                message: Some("当前桌面未设置图片壁纸（可能是纯色背景）".into()),
            };
        }
        let img = match image::open(&wp_path) {
            Ok(i) => i,
            Err(_) => {
                return WallpaperAccentResult {
                    ok: false,
                    accent: None,
                    palette: Vec::new(),
                    message: Some("壁纸格式暂不支持取色（支持 JPG/PNG/BMP）".into()),
                };
            }
        };
        let thumb = img.thumbnail(48, 48).to_rgb8();
        let pixels: Vec<[u8; 3]> = thumb.pixels().map(|p| p.0).collect();
        let palette = extract_wallpaper_palette_from_rgb(&pixels);
        let accent = palette.first().cloned();
        WallpaperAccentResult {
            ok: true,
            accent,
            palette,
            message: None,
        }
    }
}

#[cfg(windows)]
pub use platform::{
    extract_wallpaper_accent, get_system_theme, get_system_volume, set_system_theme,
    set_system_volume,
};

#[cfg(not(windows))]
pub fn get_system_volume() -> AudioVolumeState {
    AudioVolumeState {
        supported: false,
        percent: 50,
        muted: false,
    }
}

#[cfg(not(windows))]
pub fn set_system_volume(percent: Option<u8>, muted: Option<bool>) -> AudioVolumeState {
    AudioVolumeState {
        supported: false,
        percent: percent.unwrap_or(50).min(100),
        muted: muted.unwrap_or(false),
    }
}

#[cfg(not(windows))]
pub fn get_system_theme() -> SystemThemeState {
    SystemThemeState {
        supported: false,
        dark: true,
    }
}

#[cfg(not(windows))]
pub fn set_system_theme(dark: bool) -> SystemThemeState {
    SystemThemeState {
        supported: false,
        dark,
    }
}

#[cfg(not(windows))]
pub fn extract_wallpaper_accent() -> WallpaperAccentResult {
    WallpaperAccentResult {
        ok: false,
        accent: None,
        palette: Vec::new(),
        message: Some("壁纸自动取色仅支持 Windows 桌面".into()),
    }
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
}
