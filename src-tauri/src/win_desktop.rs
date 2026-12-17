//! Native Windows desktop utilities (zero DLL injection, zero admin rights):
//! 1. Real system master volume get/set & mute via COM `IAudioEndpointVolume`.
//! 2. One-click Windows Light/Dark theme toggle via HKCU Personalize registry + `WM_SETTINGCHANGE`.
//! 3. Offline desktop wallpaper accent color extraction via `SPI_GETDESKWALLPAPER` + HSL scoring.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemActionResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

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
        extract_wallpaper_palette_from_rgb, AudioVolumeState, SystemActionResult,
        SystemThemeState, WallpaperAccentResult,
    };
    use std::os::windows::process::CommandExt;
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
    use windows::Win32::System::Shutdown::LockWorkStation;
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
        VIRTUAL_KEY, VK_LWIN, VK_SHIFT,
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

    fn send_key_chord(keys: &[VIRTUAL_KEY]) -> bool {
        let make = |vk: VIRTUAL_KEY, up: bool| INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        let mut inputs = Vec::with_capacity(keys.len() * 2);
        for &k in keys {
            inputs.push(make(k, false));
        }
        for &k in keys.iter().rev() {
            inputs.push(make(k, true));
        }
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    pub fn run_system_action(action_id: &str) -> SystemActionResult {
        match action_id {
            "lock" => {
                let ok = unsafe { LockWorkStation().is_ok() };
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("触发系统锁屏失败".into()) },
                }
            }
            "screenshot" => {
                let ok = send_key_chord(&[VK_LWIN, VK_SHIFT, VIRTUAL_KEY(0x53)]);
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法唤起系统截图工具".into()) },
                }
            }
            "show-desktop" => {
                let ok = send_key_chord(&[VK_LWIN, VIRTUAL_KEY(0x44)]);
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法切换显示桌面".into()) },
                }
            }
            "task-view" => {
                let ok = crate::win_windows::open_task_view();
                SystemActionResult {
                    ok,
                    message: if ok { None } else { Some("无法打开多桌面视图".into()) },
                }
            }
            "toggle-mute" => {
                let cur = get_system_volume();
                let next = set_system_volume(None, Some(!cur.muted));
                SystemActionResult {
                    ok: next.supported,
                    message: if next.supported {
                        Some(if next.muted { "系统已静音".into() } else { "已取消静音".into() })
                    } else {
                        Some("未检测到系统音频设备".into())
                    },
                }
            }
            "sleep" => {
                let res = std::process::Command::new("rundll32.exe")
                    .args(["powrprof.dll,SetSuspendState", "0,1,0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult { ok: true, message: None },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统睡眠失败".into()),
                    },
                }
            }
            _ => SystemActionResult {
                ok: false,
                message: Some("不支持的系统快捷指令".into()),
            },
        }
    }
}

#[cfg(windows)]
pub use platform::{
    extract_wallpaper_accent, get_system_theme, get_system_volume, run_system_action,
    set_system_theme, set_system_volume,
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

#[cfg(not(windows))]
pub fn run_system_action(action_id: &str) -> SystemActionResult {
    let valid = matches!(
        action_id,
        "lock" | "screenshot" | "show-desktop" | "task-view" | "toggle-mute" | "sleep"
    );
    SystemActionResult {
        ok: false,
        message: Some(if valid {
            "该系统快捷指令仅支持 Windows".into()
        } else {
            "不支持的系统快捷指令".into()
        }),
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
}
