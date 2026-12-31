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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub surface_tint: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub signature: Option<String>,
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

pub fn desktop_icons_toggle_message(
    visible_before: Option<bool>,
    visible_after: Option<bool>,
) -> String {
    match visible_after {
        Some(false) => "已隐藏桌面图标，尽情欣赏壁纸".into(),
        Some(true) => "已恢复显示桌面图标".into(),
        None => match visible_before {
            Some(true) => "已隐藏桌面图标，尽情欣赏壁纸".into(),
            Some(false) => "已恢复显示桌面图标".into(),
            None => "已切换桌面图标显示状态".into(),
        },
    }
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeepAwakeState {
    pub supported: bool,
    pub active: bool,
    pub minutes: u32,
    pub remaining_sec: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CursorPixelSample {
    pub supported: bool,
    pub hex: String,
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub x: i32,
    pub y: i32,
    pub left_down: bool,
    pub right_down: bool,
    pub esc_down: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayBrightnessState {
    pub supported: bool,
    pub percent: u8,
    pub monitor_count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledShutdownResult {
    pub ok: bool,
    pub active: bool,
    pub minutes: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[cfg_attr(not(windows), allow(dead_code))]
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopIconsToggleEvent {
    pub ok: bool,
    pub visible: Option<bool>,
    pub message: String,
}

/// Pure state machine for zero-injection blank-desktop double-click detection.
/// Rejects drags (>8px between button down & up), contact bounce (<25ms),
/// distant taps (>max_dist_px), and rapid triple-clicks (<350ms cooldown).
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct DesktopBlankDoubleClickState {
    down_pos: Option<(i32, i32)>,
    last_up: Option<(i32, i32, u64)>,
    last_trigger_ms: u64,
}

impl DesktopBlankDoubleClickState {
    pub fn record_down(&mut self, x: i32, y: i32) {
        self.down_pos = Some((x, y));
    }

    pub fn record_up(
        &mut self,
        x: i32,
        y: i32,
        now_ms: u64,
        max_interval_ms: u64,
        max_dist_px: i32,
    ) -> Option<(i32, i32)> {
        if let Some((dx, dy)) = self.down_pos.take() {
            if (x - dx).abs() > 8 || (y - dy).abs() > 8 {
                self.last_up = None;
                return None;
            }
        }
        if self.last_trigger_ms > 0 && now_ms.saturating_sub(self.last_trigger_ms) < 350 {
            self.last_up = None;
            return None;
        }
        let max_d = max_dist_px.max(4);
        let max_dt = max_interval_ms.clamp(200, 900);
        if let Some((px, py, pt)) = self.last_up {
            let dt = now_ms.saturating_sub(pt);
            if (25..=max_dt).contains(&dt) && (x - px).abs() <= max_d && (y - py).abs() <= max_d {
                self.last_up = None;
                self.last_trigger_ms = now_ms;
                return Some((x, y));
            }
        }
        self.last_up = Some((x, y, now_ms));
        None
    }
}

static PRESENTATION_HID_DESKTOP_ICONS: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

pub fn restore_desktop_icons_on_exit() {
    if PRESENTATION_HID_DESKTOP_ICONS.swap(false, std::sync::atomic::Ordering::SeqCst) {
        let _ = set_desktop_icons_visible(true, false);
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSessionItem {
    pub pid: u32,
    pub name: String,
    pub exe_name: String,
    pub percent: u8,
    pub muted: bool,
    pub active: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioSessionsResult {
    pub supported: bool,
    pub sessions: Vec<AudioSessionItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovableDriveItem {
    pub letter: String,
    pub root_path: String,
    pub label: String,
    pub total_bytes: u64,
    pub free_bytes: u64,
    pub size_text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemovableDrivesResult {
    pub supported: bool,
    pub drives: Vec<RemovableDriveItem>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EjectDriveResult {
    pub ok: bool,
    pub letter: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FaviconFetchResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherSnapshot {
    pub ok: bool,
    pub city: String,
    pub temp_c: i32,
    pub feels_like_c: i32,
    pub temp_min_c: i32,
    pub temp_max_c: i32,
    pub humidity: u8,
    pub wind_kmh: u32,
    pub weather_code: u16,
    pub condition: String,
    pub condition_en: String,
    pub icon: String,
    pub updated_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn percent_encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for &b in input.trim().as_bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{:02X}", b));
        }
    }
    out
}

pub fn wmo_weather_info(code: u16) -> (&'static str, &'static str, &'static str) {
    match code {
        0 => ("晴", "Clear", "☀"),
        1 => ("大部晴朗", "Mainly Clear", "🌤"),
        2 => ("多云", "Partly Cloudy", "⛅"),
        3 => ("阴", "Overcast", "☁"),
        45 | 48 => ("雾", "Fog", "🌫"),
        51 | 53 | 55 | 56 | 57 => ("毛毛雨", "Drizzle", "🌦"),
        61 | 63 | 65 | 66 | 67 => ("雨", "Rain", "🌧"),
        71 | 73 | 75 | 77 => ("雪", "Snow", "❄"),
        80 | 81 | 82 => ("阵雨", "Showers", "🌦"),
        85 | 86 => ("阵雪", "Snow Showers", "❄"),
        95 | 96 | 99 => ("雷阵雨", "Thunderstorm", "⛈"),
        _ => ("多云", "Cloudy", "⛅"),
    }
}

pub fn parse_open_meteo_geocode(body: &str) -> Option<(String, f64, f64)> {
    let v: serde_json::Value = serde_json::from_str(body).ok()?;
    let first = v.get("results")?.as_array()?.first()?;
    let name = first.get("name")?.as_str()?.trim().to_string();
    let lat = first.get("latitude")?.as_f64()?;
    let lon = first.get("longitude")?.as_f64()?;
    if name.is_empty() || !lat.is_finite() || !lon.is_finite() {
        return None;
    }
    Some((name, lat, lon))
}

pub fn parse_open_meteo_forecast(
    city: &str,
    body: &str,
    updated_at: &str,
) -> Option<WeatherSnapshot> {
    let v: serde_json::Value = serde_json::from_str(body).ok()?;
    let cur = v.get("current")?;
    let temp = cur.get("temperature_2m")?.as_f64()?;
    if !temp.is_finite() {
        return None;
    }
    let feels = cur
        .get("apparent_temperature")
        .and_then(|x| x.as_f64())
        .filter(|x| x.is_finite())
        .unwrap_or(temp);
    let hum = cur
        .get("relative_humidity_2m")
        .and_then(|x| x.as_f64())
        .filter(|x| x.is_finite())
        .unwrap_or(50.0)
        .clamp(0.0, 100.0)
        .round() as u8;
    let wind = cur
        .get("wind_speed_10m")
        .and_then(|x| x.as_f64())
        .filter(|x| x.is_finite())
        .unwrap_or(0.0)
        .max(0.0)
        .round() as u32;
    let code = cur
        .get("weather_code")
        .and_then(|x| x.as_u64())
        .unwrap_or(0) as u16;
    let daily = v.get("daily");
    let tmax = daily
        .and_then(|d| d.get("temperature_2m_max"))
        .and_then(|a| a.as_array())
        .and_then(|a| a.first())
        .and_then(|x| x.as_f64())
        .filter(|x| x.is_finite())
        .unwrap_or(temp);
    let tmin = daily
        .and_then(|d| d.get("temperature_2m_min"))
        .and_then(|a| a.as_array())
        .and_then(|a| a.first())
        .and_then(|x| x.as_f64())
        .filter(|x| x.is_finite())
        .unwrap_or(temp);
    let (cond_zh, cond_en, icon) = wmo_weather_info(code);
    Some(WeatherSnapshot {
        ok: true,
        city: city.trim().to_string(),
        temp_c: temp.round() as i32,
        feels_like_c: feels.round() as i32,
        temp_min_c: tmin.round() as i32,
        temp_max_c: tmax.round() as i32,
        humidity: hum,
        wind_kmh: wind,
        weather_code: code,
        condition: cond_zh.into(),
        condition_en: cond_en.into(),
        icon: icon.into(),
        updated_at: updated_at.to_string(),
        message: None,
    })
}

pub fn friendly_audio_app_name(display_name: &str, exe_name: &str) -> String {
    let trimmed_disp = display_name.trim();
    if !trimmed_disp.is_empty()
        && !trimmed_disp.starts_with('@')
        && !trimmed_disp.contains("\\System32\\")
        && !trimmed_disp.contains("%SystemRoot%")
    {
        return trimmed_disp.chars().take(36).collect();
    }
    let stem = exe_name
        .trim()
        .rsplit(['\\', '/'])
        .next()
        .unwrap_or("")
        .strip_suffix(".exe")
        .or_else(|| {
            exe_name
                .trim()
                .rsplit(['\\', '/'])
                .next()
                .unwrap_or("")
                .strip_suffix(".EXE")
        })
        .unwrap_or(exe_name.trim());
    let lower = stem.to_ascii_lowercase();
    let known = match lower.as_str() {
        "chrome" => Some("Chrome"),
        "msedge" => Some("Edge"),
        "firefox" => Some("Firefox"),
        "brave" => Some("Brave"),
        "cloudmusic" => Some("网易云音乐"),
        "qqmusic" => Some("QQ 音乐"),
        "kugou" => Some("酷狗音乐"),
        "spotify" => Some("Spotify"),
        "wechat" | "weixin" => Some("微信"),
        "qq" => Some("QQ"),
        "discord" => Some("Discord"),
        "telegram" => Some("Telegram"),
        "vlc" => Some("VLC"),
        "potplayermini64" | "potplayermini" => Some("PotPlayer"),
        "obs64" | "obs32" => Some("OBS Studio"),
        "steamwebhelper" | "steam" => Some("Steam"),
        "bilibili" => Some("哔哩哔哩"),
        "code" => Some("VS Code"),
        _ => None,
    };
    if let Some(label) = known {
        return label.to_string();
    }
    if stem.is_empty() {
        return "未知应用".to_string();
    }
    let mut chars = stem.chars();
    match chars.next() {
        Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
        None => "未知应用".to_string(),
    }
}

pub fn merge_audio_sessions(raw: Vec<AudioSessionItem>) -> Vec<AudioSessionItem> {
    let mut by_pid: std::collections::HashMap<u32, AudioSessionItem> =
        std::collections::HashMap::new();
    for item in raw {
        if item.pid == 0 {
            continue;
        }
        match by_pid.get_mut(&item.pid) {
            Some(existing) => {
                if item.active && !existing.active {
                    existing.active = true;
                    existing.percent = item.percent;
                    existing.muted = item.muted;
                }
                if existing.name == "未知应用" && item.name != "未知应用" {
                    existing.name = item.name;
                }
            }
            None => {
                by_pid.insert(item.pid, item);
            }
        }
    }
    let mut out: Vec<AudioSessionItem> = by_pid.into_values().collect();
    out.sort_by(|a, b| {
        b.active
            .cmp(&a.active)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            .then_with(|| a.pid.cmp(&b.pid))
    });
    out.truncate(12);
    out
}

pub fn normalize_drive_letter(input: &str) -> Option<char> {
    let trimmed = input.trim();
    let ch = trimmed.chars().next()?.to_ascii_uppercase();
    if !('C'..='Z').contains(&ch) {
        return None;
    }
    let rest = &trimmed[1..];
    if rest.is_empty() || rest == ":" || rest == ":\\" || rest == ":/" {
        Some(ch)
    } else {
        None
    }
}

pub fn format_drive_usage(free_bytes: u64, total_bytes: u64) -> String {
    if total_bytes == 0 {
        return String::new();
    }
    const GB: f64 = 1024.0 * 1024.0 * 1024.0;
    const MB: f64 = 1024.0 * 1024.0;
    if total_bytes as f64 >= GB {
        let free_g = free_bytes as f64 / GB;
        let total_g = total_bytes as f64 / GB;
        format!("可用 {:.1} / {:.1} GB", free_g, total_g)
    } else {
        let free_m = free_bytes as f64 / MB;
        let total_m = total_bytes as f64 / MB;
        format!("可用 {:.0} / {:.0} MB", free_m, total_m)
    }
}

pub fn parse_public_favicon_origin(url: &str) -> Option<(String, u16, bool)> {
    let trimmed = url.trim();
    let (secure, rest) = if let Some(r) = trimmed.strip_prefix("https://") {
        (true, r)
    } else if let Some(r) = trimmed.strip_prefix("http://") {
        (false, r)
    } else {
        return None;
    };
    let authority = rest.split(['/', '?', '#']).next()?.trim();
    if authority.is_empty() || authority.contains('@') || authority.contains('[') {
        return None;
    }
    let (host_raw, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().ok()?),
        None => (authority, if secure { 443 } else { 80 }),
    };
    let host = host_raw.to_ascii_lowercase();
    if host.is_empty()
        || host.len() > 253
        || !host.contains('.')
        || host == "localhost"
        || host.ends_with(".local")
        || host.ends_with(".internal")
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return None;
    }
    if let Ok(ip) = host.parse::<std::net::Ipv4Addr>() {
        if ip.is_private()
            || ip.is_loopback()
            || ip.is_link_local()
            || ip.is_unspecified()
            || ip.is_broadcast()
        {
            return None;
        }
    }
    Some((host, port, secure))
}

pub fn encode_favicon_bytes_to_data_url(bytes: &[u8]) -> Option<String> {
    if bytes.is_empty() || bytes.len() > 512 * 1024 {
        return None;
    }
    let img = image::load_from_memory(bytes).ok()?;
    let resized = img.thumbnail(96, 96).to_rgba8();
    let mut canvas = image::RgbaImage::new(96, 96);
    let ox = (96u32.saturating_sub(resized.width())) / 2;
    let oy = (96u32.saturating_sub(resized.height())) / 2;
    image::imageops::overlay(&mut canvas, &resized, ox as i64, oy as i64);
    let mut png_bytes = Vec::new();
    let mut cursor = std::io::Cursor::new(&mut png_bytes);
    image::DynamicImage::ImageRgba8(canvas)
        .write_to(&mut cursor, image::ImageFormat::Png)
        .ok()?;
    use base64::Engine;
    Some(format!(
        "data:image/png;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(&png_bytes)
    ))
}

/// Maps hardware `[min, max]` brightness to `0..=100` percentage cleanly.
pub fn brightness_raw_to_percent(cur: u32, min: u32, max: u32) -> u8 {
    if max <= min {
        return cur.min(100) as u8;
    }
    let clamped = cur.clamp(min, max);
    let pct = ((clamped - min) as f64 * 100.0 / (max - min) as f64).round() as u32;
    pct.min(100) as u8
}

/// Maps `0..=100` percentage back into hardware `[min, max]` DDC/CI range.
pub fn brightness_percent_to_raw(percent: u8, min: u32, max: u32) -> u32 {
    if max <= min {
        return min;
    }
    let p = percent.min(100) as f64 / 100.0;
    min + ((max - min) as f64 * p).round() as u32
}

/// Extracts an active 0..=100 brightness value from Win32 `DISPLAY_BRIGHTNESS` fields.
pub fn extract_display_brightness_percent(policy: u8, ac: u8, dc: u8) -> u8 {
    match policy {
        1 => ac.min(100),
        2 => dc.min(100),
        _ => ac.max(dc).min(100),
    }
}

pub fn colorref_to_rgb_hex(colorref: u32) -> (u8, u8, u8, String) {
    let r = (colorref & 0xFF) as u8;
    let g = ((colorref >> 8) & 0xFF) as u8;
    let b = ((colorref >> 16) & 0xFF) as u8;
    (r, g, b, format!("#{:02X}{:02X}{:02X}", r, g, b))
}

#[derive(Debug, Default)]
struct KeepAwakeInternal {
    active: bool,
    minutes: u32,
    expires_at: Option<std::time::Instant>,
    applied_on_thread: bool,
}

static KEEP_AWAKE: std::sync::OnceLock<std::sync::Mutex<KeepAwakeInternal>> =
    std::sync::OnceLock::new();

fn keep_awake_slot() -> &'static std::sync::Mutex<KeepAwakeInternal> {
    KEEP_AWAKE.get_or_init(|| std::sync::Mutex::new(KeepAwakeInternal::default()))
}

fn snapshot_keep_awake_locked(inner: &mut KeepAwakeInternal) -> KeepAwakeState {
    if inner.active {
        if let Some(exp) = inner.expires_at {
            let now = std::time::Instant::now();
            if now >= exp {
                inner.active = false;
                inner.minutes = 0;
                inner.expires_at = None;
            }
        }
    }
    let remaining_sec = if inner.active {
        inner
            .expires_at
            .map(|exp| exp.saturating_duration_since(std::time::Instant::now()).as_secs())
            .unwrap_or(0)
    } else {
        0
    };
    KeepAwakeState {
        supported: cfg!(windows),
        active: inner.active,
        minutes: inner.minutes,
        remaining_sec,
    }
}

pub fn get_keep_awake() -> KeepAwakeState {
    if let Ok(mut g) = keep_awake_slot().lock() {
        snapshot_keep_awake_locked(&mut g)
    } else {
        KeepAwakeState {
            supported: cfg!(windows),
            active: false,
            minutes: 0,
            remaining_sec: 0,
        }
    }
}

pub fn set_keep_awake(enabled: bool, minutes: u32) -> KeepAwakeState {
    if let Ok(mut g) = keep_awake_slot().lock() {
        if enabled {
            let mins = if minutes == 0 { 0 } else { minutes.clamp(1, 720) };
            g.active = true;
            g.minutes = mins;
            g.expires_at = if mins > 0 {
                Some(std::time::Instant::now() + std::time::Duration::from_secs(mins as u64 * 60))
            } else {
                None
            };
        } else {
            g.active = false;
            g.minutes = 0;
            g.expires_at = None;
        }
        snapshot_keep_awake_locked(&mut g)
    } else {
        get_keep_awake()
    }
}

/// Must be called periodically from a single long-lived background thread (`win_monitor`)
/// because Win32 `SetThreadExecutionState` is scoped to the calling thread.
pub fn tick_keep_awake_on_monitor_thread() {
    let desired = if let Ok(mut g) = keep_awake_slot().lock() {
        let st = snapshot_keep_awake_locked(&mut g);
        let prev = g.applied_on_thread;
        g.applied_on_thread = st.active;
        Some((st.active, prev))
    } else {
        None
    };
    #[cfg(windows)]
    if let Some((active, prev)) = desired {
        if active {
            platform::apply_thread_execution_state(true);
        } else if prev {
            platform::apply_thread_execution_state(false);
        }
    }
    #[cfg(not(windows))]
    let _ = desired;
}

pub fn stop_keep_awake_on_exit() {
    if let Ok(mut g) = keep_awake_slot().lock() {
        g.active = false;
        g.minutes = 0;
        g.expires_at = None;
        g.applied_on_thread = false;
    }
    #[cfg(windows)]
    platform::apply_thread_execution_state(false);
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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PackZipResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub zip_path: Option<String>,
    pub count: usize,
    pub skipped: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn read_u16_le(buf: &[u8], off: usize) -> Option<u16> {
    let s = buf.get(off..off + 2)?;
    Some(u16::from_le_bytes([s[0], s[1]]))
}

fn read_u32_le(buf: &[u8], off: usize) -> Option<u32> {
    let s = buf.get(off..off + 4)?;
    Some(u32::from_le_bytes([s[0], s[1], s[2], s[3]]))
}

fn crc32_ieee(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    for &b in data {
        crc ^= b as u32;
        for _ in 0..8 {
            if (crc & 1) != 0 {
                crc = (crc >> 1) ^ 0xEDB8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

/// Scans a `.zip` icon pack in memory (Stored or Deflate entries), matches PNG/ICO/JPG/BMP icons
/// against pinned Dock targets using bilingual aliases, and normalizes matched icons to PNG data URLs.
pub fn scan_icon_pack_zip_bytes(
    zip_bytes: &[u8],
    targets: &[IconPackTarget],
) -> IconPackImportResult {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    if zip_bytes.len() < 22 || zip_bytes.len() > 40 * 1024 * 1024 {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("图标包 ZIP 文件无效或超过 40 MB 限制".into()),
        };
    }

    // Locate End of Central Directory (PK\x05\x06)
    let search_start = zip_bytes.len().saturating_sub(65_557);
    let mut eocd = None;
    let mut i = zip_bytes.len() - 22;
    loop {
        if zip_bytes.get(i..i + 4) == Some(b"PK\x05\x06") {
            eocd = Some(i);
            break;
        }
        if i == search_start {
            break;
        }
        i -= 1;
    }
    let Some(eocd_off) = eocd else {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("无法解析 ZIP 图标包目录结构".into()),
        };
    };

    let cd_size = read_u32_le(zip_bytes, eocd_off + 12).unwrap_or(0) as usize;
    let cd_off = read_u32_le(zip_bytes, eocd_off + 16).unwrap_or(0) as usize;
    if cd_off.saturating_add(cd_size) > zip_bytes.len() {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("ZIP 图标包索引损坏".into()),
        };
    }

    struct ZipEntry {
        stem: String,
        file_name: String,
        method: u16,
        comp_size: usize,
        uncomp_size: usize,
        local_off: usize,
    }

    let mut entries: Vec<ZipEntry> = Vec::new();
    let mut pos = cd_off;
    let cd_end = cd_off + cd_size;
    while pos + 46 <= cd_end && entries.len() < 240 {
        if zip_bytes.get(pos..pos + 4) != Some(b"PK\x01\x02") {
            break;
        }
        let method = read_u16_le(zip_bytes, pos + 10).unwrap_or(99);
        let comp_size = read_u32_le(zip_bytes, pos + 20).unwrap_or(0) as usize;
        let uncomp_size = read_u32_le(zip_bytes, pos + 24).unwrap_or(0) as usize;
        let name_len = read_u16_le(zip_bytes, pos + 28).unwrap_or(0) as usize;
        let extra_len = read_u16_le(zip_bytes, pos + 30).unwrap_or(0) as usize;
        let comment_len = read_u16_le(zip_bytes, pos + 32).unwrap_or(0) as usize;
        let local_off = read_u32_le(zip_bytes, pos + 42).unwrap_or(0) as usize;
        let next_pos = pos + 46 + name_len + extra_len + comment_len;
        if next_pos > cd_end {
            break;
        }
        let raw_name = String::from_utf8_lossy(&zip_bytes[pos + 46..pos + 46 + name_len]);
        pos = next_pos;

        if raw_name.ends_with('/') || raw_name.starts_with("__MACOSX/") || raw_name.contains("/__MACOSX/") {
            continue;
        }
        let file_name = raw_name
            .rsplit(|c| c == '/' || c == '\\')
            .next()
            .unwrap_or("")
            .to_string();
        if file_name.is_empty() || file_name.starts_with('.') {
            continue;
        }
        let ext = Path::new(&file_name)
            .extension()
            .and_then(|s| s.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !matches!(ext.as_str(), "png" | "ico" | "jpg" | "jpeg" | "bmp") {
            continue;
        }
        if (method != 0 && method != 8) || uncomp_size == 0 || uncomp_size > 8 * 1024 * 1024 {
            continue;
        }
        let stem = normalize_icon_token(&file_name);
        if stem.is_empty() {
            continue;
        }
        entries.push(ZipEntry {
            stem,
            file_name,
            method,
            comp_size,
            uncomp_size,
            local_off,
        });
    }

    let scanned = entries.len();
    if scanned == 0 {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("ZIP 图标包中未找到可用的 PNG/ICO/JPG 图标图片".into()),
        };
    }

    let extract_entry = |entry: &ZipEntry| -> Option<Vec<u8>> {
        if entry.local_off + 30 > zip_bytes.len() {
            return None;
        }
        if zip_bytes.get(entry.local_off..entry.local_off + 4) != Some(b"PK\x03\x04") {
            return None;
        }
        let l_name_len = read_u16_le(zip_bytes, entry.local_off + 26)? as usize;
        let l_extra_len = read_u16_le(zip_bytes, entry.local_off + 28)? as usize;
        let data_start = entry.local_off + 30 + l_name_len + l_extra_len;
        let data_end = data_start.checked_add(entry.comp_size)?;
        let slice = zip_bytes.get(data_start..data_end)?;
        if entry.method == 0 {
            Some(slice.to_vec())
        } else {
            let dec = DeflateDecoder::new(slice);
            let mut out = Vec::with_capacity(entry.uncomp_size.min(8 * 1024 * 1024));
            dec.take((8 * 1024 * 1024 + 1) as u64).read_to_end(&mut out).ok()?;
            if out.len() <= 8 * 1024 * 1024 { Some(out) } else { None }
        }
    };

    let mut matched = Vec::new();
    let mut decoded_cache: std::collections::HashMap<usize, String> = std::collections::HashMap::new();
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
        for (idx, entry) in entries.iter().enumerate() {
            let sc = score_icon_match(&entry.stem, &tokens);
            if sc > 0 && best.map(|(b, _)| sc > b).unwrap_or(true) {
                best = Some((sc, idx));
            }
        }
        if let Some((_, idx)) = best {
            let data_url = if let Some(cached) = decoded_cache.get(&idx) {
                Some(cached.clone())
            } else if let Some(raw_bytes) = extract_entry(&entries[idx]) {
                if let Ok(encoded) = crate::win_icons::decode_custom_icon_bytes(&raw_bytes) {
                    decoded_cache.insert(idx, encoded.clone());
                    Some(encoded)
                } else {
                    None
                }
            } else {
                None
            };
            if let Some(icon_data_url) = data_url {
                matched.push(IconPackMatch {
                    id: item.id.clone(),
                    icon_data_url,
                    file_name: entries[idx].file_name.clone(),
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

pub fn scan_icon_pack_zip(zip_path: &Path, targets: &[IconPackTarget]) -> IconPackImportResult {
    let Ok(bytes) = std::fs::read(zip_path) else {
        return IconPackImportResult {
            ok: false,
            matched: Vec::new(),
            scanned: 0,
            canceled: None,
            message: Some("无法读取所选 ZIP 图标包".into()),
        };
    };
    scan_icon_pack_zip_bytes(&bytes, targets)
}

/// Packs up to 32 existing local files from the Dock Drop Shelf into a standard Deflate `.zip`
/// archive inside `dest_dir` using zero external binaries or shell scripts.
pub fn pack_files_to_zip(paths: &[String], dest_dir: &Path) -> PackZipResult {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write;
    use std::time::{SystemTime, UNIX_EPOCH};

    let mut archive: Vec<u8> = Vec::new();
    let mut central: Vec<u8> = Vec::new();
    let mut used_names: HashSet<String> = HashSet::new();
    let mut count = 0usize;
    let mut skipped = 0usize;

    for raw in paths.iter().take(32) {
        let p = Path::new(raw.trim());
        let Ok(meta) = std::fs::metadata(p) else {
            skipped += 1;
            continue;
        };
        if !meta.is_file() || meta.len() > 50 * 1024 * 1024 {
            skipped += 1;
            continue;
        }
        let Ok(data) = std::fs::read(p) else {
            skipped += 1;
            continue;
        };
        let base = p
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("file")
            .replace(['/', '\\', '\0'], "_");
        let mut entry_name = base.clone();
        let mut suffix = 2u32;
        while !used_names.insert(entry_name.to_ascii_lowercase()) {
            entry_name = format!("{suffix}_{base}");
            suffix += 1;
        }
        let crc = crc32_ieee(&data);
        let mut enc = DeflateEncoder::new(Vec::new(), Compression::fast());
        let compressed = if enc.write_all(&data).is_ok() {
            enc.finish().ok()
        } else {
            None
        };
        let (method, payload): (u16, &[u8]) = match &compressed {
            Some(c) if c.len() < data.len() => (8, c.as_slice()),
            _ => (0, data.as_slice()),
        };
        let local_off = archive.len() as u32;
        let name_bytes = entry_name.as_bytes();
        // Local file header
        archive.extend_from_slice(b"PK\x03\x04");
        archive.extend_from_slice(&20u16.to_le_bytes()); // version needed
        archive.extend_from_slice(&0x0800u16.to_le_bytes()); // UTF-8 flag
        archive.extend_from_slice(&method.to_le_bytes());
        archive.extend_from_slice(&0u16.to_le_bytes()); // mod time
        archive.extend_from_slice(&0u16.to_le_bytes()); // mod date
        archive.extend_from_slice(&crc.to_le_bytes());
        archive.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        archive.extend_from_slice(&(data.len() as u32).to_le_bytes());
        archive.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        archive.extend_from_slice(&0u16.to_le_bytes());
        archive.extend_from_slice(name_bytes);
        archive.extend_from_slice(payload);

        // Central directory header
        central.extend_from_slice(b"PK\x01\x02");
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&20u16.to_le_bytes());
        central.extend_from_slice(&0x0800u16.to_le_bytes());
        central.extend_from_slice(&method.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&crc.to_le_bytes());
        central.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        central.extend_from_slice(&(data.len() as u32).to_le_bytes());
        central.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u16.to_le_bytes());
        central.extend_from_slice(&0u32.to_le_bytes());
        central.extend_from_slice(&local_off.to_le_bytes());
        central.extend_from_slice(name_bytes);
        count += 1;
    }

    if count == 0 {
        return PackZipResult {
            ok: false,
            zip_path: None,
            count: 0,
            skipped,
            message: Some("暂存架中没有可打包的本地文件（不支持文件夹或超过 50 MB 的单文件）".into()),
        };
    }

    let cd_off = archive.len() as u32;
    let cd_size = central.len() as u32;
    archive.extend_from_slice(&central);
    archive.extend_from_slice(b"PK\x05\x06");
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&(count as u16).to_le_bytes());
    archive.extend_from_slice(&(count as u16).to_le_bytes());
    archive.extend_from_slice(&cd_size.to_le_bytes());
    archive.extend_from_slice(&cd_off.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());

    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let out_path = dest_dir.join(format!("Lume-Shelf-{stamp}.zip"));
    match std::fs::write(&out_path, &archive) {
        Ok(_) => PackZipResult {
            ok: true,
            zip_path: Some(out_path.to_string_lossy().to_string()),
            count,
            skipped,
            message: None,
        },
        Err(e) => PackZipResult {
            ok: false,
            zip_path: None,
            count: 0,
            skipped,
            message: Some(format!("写出 ZIP 文件失败：{e}")),
        },
    }
}

// === v0.29.0: Real WASAPI Audio Peak Meter, Native Power Plan Switcher & .lumepack Full Theme Bundle ===

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioMeterSnapshot {
    pub supported: bool,
    pub peak: f32,
    pub bars: [u8; 4],
}

/// Converts a `[0.0..1.0]` WASAPI audio peak and stereo L/R balance into 4 lively equalizer bar
/// heights (`18..=100`) so the Dynamic Island and spinning vinyl Dock icon pulse to real audio beats.
pub fn derive_eq_bars(peak: f32, left: f32, right: f32, tick: u32) -> [u8; 4] {
    let p = peak.clamp(0.0, 1.0);
    if p < 0.004 {
        return [18, 22, 20, 16];
    }
    let l = left.clamp(0.0, 1.0).max(p * 0.72);
    let r = right.clamp(0.0, 1.0).max(p * 0.72);
    let phase = (tick % 8) as f32 * 0.785398;
    let w0 = (0.78 + 0.22 * phase.sin().abs()) * l;
    let w1 = (0.88 + 0.12 * (phase + 1.1).sin().abs()) * p;
    let w2 = (0.86 + 0.14 * (phase + 2.2).sin().abs()) * ((l + r) * 0.5).max(p * 0.85);
    let w3 = (0.76 + 0.24 * (phase + 3.1).sin().abs()) * r;
    let to_pct = |v: f32| -> u8 {
        let boosted = v.powf(0.62);
        (18.0 + boosted * 82.0).round().clamp(18.0, 100.0) as u8
    };
    [to_pct(w0), to_pct(w1), to_pct(w2), to_pct(w3)]
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PowerPlanState {
    pub supported: bool,
    pub active_id: String,
    pub active_name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

pub fn normalize_power_plan_id(raw: &str) -> Option<&'static str> {
    match raw.trim().to_ascii_lowercase().as_str() {
        "balanced" | "balance" | "平衡" => Some("balanced"),
        "high" | "high-performance" | "performance" | "高性能" => Some("high"),
        "saver" | "power-saver" | "eco" | "节能" => Some("saver"),
        _ => None,
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackIconRecord {
    pub keys: Vec<String>,
    pub icon: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackExportPayload {
    pub name: String,
    #[serde(default)]
    pub author: String,
    pub theme_settings: serde_json::Value,
    #[serde(default)]
    pub backdrop_data_url: String,
    #[serde(default)]
    pub click_sound_data_url: String,
    #[serde(default)]
    pub hover_sound_data_url: String,
    #[serde(default)]
    pub custom_icons: Vec<LumePackIconRecord>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackExportResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub bytes: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LumePackImportResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub author: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme_settings: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backdrop_data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub click_sound_data_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hover_sound_data_url: Option<String>,
    #[serde(default)]
    pub custom_icons: Vec<LumePackIconRecord>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn is_safe_pack_image_uri(s: &str) -> bool {
    let t = s.trim();
    t.len() <= 2_200_000
        && (t.starts_with("data:image/png;base64,")
            || t.starts_with("data:image/webp;base64,")
            || t.starts_with("data:image/jpeg;base64,"))
}

fn is_safe_pack_audio_uri(s: &str) -> bool {
    let t = s.trim();
    t.len() <= 380_000
        && (t.starts_with("data:audio/wav;base64,")
            || t.starts_with("data:audio/mpeg;base64,")
            || t.starts_with("data:audio/mp3;base64,")
            || t.starts_with("data:audio/ogg;base64,")
            || t.starts_with("data:audio/webm;base64,"))
}

fn append_zip_entry(archive: &mut Vec<u8>, central: &mut Vec<u8>, name: &str, data: &[u8]) {
    use flate2::write::DeflateEncoder;
    use flate2::Compression;
    use std::io::Write;

    let crc = crc32_ieee(data);
    let mut enc = DeflateEncoder::new(Vec::new(), Compression::default());
    let compressed = if enc.write_all(data).is_ok() {
        enc.finish().ok()
    } else {
        None
    };
    let (method, payload): (u16, &[u8]) = match &compressed {
        Some(c) if c.len() < data.len() => (8, c.as_slice()),
        _ => (0, data),
    };
    let local_off = archive.len() as u32;
    let name_bytes = name.as_bytes();
    archive.extend_from_slice(b"PK\x03\x04");
    archive.extend_from_slice(&20u16.to_le_bytes());
    archive.extend_from_slice(&0x0800u16.to_le_bytes());
    archive.extend_from_slice(&method.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&crc.to_le_bytes());
    archive.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    archive.extend_from_slice(&(data.len() as u32).to_le_bytes());
    archive.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(name_bytes);
    archive.extend_from_slice(payload);

    central.extend_from_slice(b"PK\x01\x02");
    central.extend_from_slice(&20u16.to_le_bytes());
    central.extend_from_slice(&20u16.to_le_bytes());
    central.extend_from_slice(&0x0800u16.to_le_bytes());
    central.extend_from_slice(&method.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&crc.to_le_bytes());
    central.extend_from_slice(&(payload.len() as u32).to_le_bytes());
    central.extend_from_slice(&(data.len() as u32).to_le_bytes());
    central.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u16.to_le_bytes());
    central.extend_from_slice(&0u32.to_le_bytes());
    central.extend_from_slice(&local_off.to_le_bytes());
    central.extend_from_slice(name_bytes);
}

fn read_zip_entries_map(zip_bytes: &[u8], max_bytes: usize) -> Result<std::collections::HashMap<String, Vec<u8>>, String> {
    use flate2::read::DeflateDecoder;
    use std::io::Read;

    if zip_bytes.len() < 22 || zip_bytes.len() > max_bytes {
        return Err("主题包文件无效或超出体积上限".into());
    }
    let search_start = zip_bytes.len().saturating_sub(65_557);
    let mut eocd = None;
    let mut i = zip_bytes.len() - 22;
    loop {
        if zip_bytes.get(i..i + 4) == Some(b"PK\x05\x06") {
            eocd = Some(i);
            break;
        }
        if i == search_start {
            break;
        }
        i -= 1;
    }
    let Some(eocd_off) = eocd else {
        return Err("不是有效的 .lumepack 压缩包".into());
    };
    let cd_size = read_u32_le(zip_bytes, eocd_off + 12).unwrap_or(0) as usize;
    let cd_off = read_u32_le(zip_bytes, eocd_off + 16).unwrap_or(0) as usize;
    if cd_off.saturating_add(cd_size) > zip_bytes.len() {
        return Err("主题包目录索引损坏".into());
    }
    let mut out = std::collections::HashMap::new();
    let mut pos = cd_off;
    let cd_end = cd_off + cd_size;
    while pos + 46 <= cd_end && out.len() < 128 {
        if zip_bytes.get(pos..pos + 4) != Some(b"PK\x01\x02") {
            break;
        }
        let method = read_u16_le(zip_bytes, pos + 10).unwrap_or(99);
        let comp_size = read_u32_le(zip_bytes, pos + 20).unwrap_or(0) as usize;
        let uncomp_size = read_u32_le(zip_bytes, pos + 24).unwrap_or(0) as usize;
        let name_len = read_u16_le(zip_bytes, pos + 28).unwrap_or(0) as usize;
        let extra_len = read_u16_le(zip_bytes, pos + 30).unwrap_or(0) as usize;
        let comment_len = read_u16_le(zip_bytes, pos + 32).unwrap_or(0) as usize;
        let local_off = read_u32_le(zip_bytes, pos + 42).unwrap_or(0) as usize;
        let next_pos = pos + 46 + name_len + extra_len + comment_len;
        if next_pos > cd_end {
            break;
        }
        let raw_name = String::from_utf8_lossy(&zip_bytes[pos + 46..pos + 46 + name_len]).to_string();
        pos = next_pos;
        if uncomp_size > 4 * 1024 * 1024 || comp_size > 4 * 1024 * 1024 {
            continue;
        }
        if zip_bytes.get(local_off..local_off + 4) != Some(b"PK\x03\x04") {
            continue;
        }
        let l_name_len = read_u16_le(zip_bytes, local_off + 26).unwrap_or(0) as usize;
        let l_extra_len = read_u16_le(zip_bytes, local_off + 28).unwrap_or(0) as usize;
        let data_start = local_off + 30 + l_name_len + l_extra_len;
        let Some(comp_slice) = zip_bytes.get(data_start..data_start.saturating_add(comp_size)) else {
            continue;
        };
        let bytes = match method {
            0 => comp_slice.to_vec(),
            8 => {
                let dec = DeflateDecoder::new(comp_slice);
                let mut buf = Vec::with_capacity(uncomp_size.min(2 * 1024 * 1024));
                if dec.take((4 * 1024 * 1024) as u64).read_to_end(&mut buf).is_ok() {
                    buf
                } else {
                    continue;
                }
            }
            _ => continue,
        };
        out.insert(raw_name, bytes);
    }
    Ok(out)
}

/// Builds a privacy-clean `.lumepack` ZIP bundle containing visual settings, optional backdrop,
/// custom sound effects, and custom icons.
pub fn build_lume_pack_bytes(payload: &LumePackExportPayload) -> Result<Vec<u8>, String> {
    let clean_name = payload.name.trim().chars().take(48).collect::<String>();
    let name = if clean_name.is_empty() { "Lume 精选桌搭".to_string() } else { clean_name };
    let author = payload.author.trim().chars().take(32).collect::<String>();

    let manifest = serde_json::json!({
        "format": "lumepack-v1",
        "name": name,
        "author": author,
        "themeSettings": payload.theme_settings,
    });
    let manifest_bytes = serde_json::to_vec_pretty(&manifest).map_err(|e| format!("序列化主题包失败：{e}"))?;

    let mut archive = Vec::new();
    let mut central = Vec::new();
    let mut count = 0u16;

    append_zip_entry(&mut archive, &mut central, "manifest.json", &manifest_bytes);
    count += 1;

    if is_safe_pack_image_uri(&payload.backdrop_data_url) {
        append_zip_entry(&mut archive, &mut central, "backdrop.uri", payload.backdrop_data_url.trim().as_bytes());
        count += 1;
    }
    if is_safe_pack_audio_uri(&payload.click_sound_data_url) {
        append_zip_entry(&mut archive, &mut central, "click.audio.uri", payload.click_sound_data_url.trim().as_bytes());
        count += 1;
    }
    if is_safe_pack_audio_uri(&payload.hover_sound_data_url) {
        append_zip_entry(&mut archive, &mut central, "hover.audio.uri", payload.hover_sound_data_url.trim().as_bytes());
        count += 1;
    }
    let clean_icons: Vec<&LumePackIconRecord> = payload
        .custom_icons
        .iter()
        .filter(|r| !r.keys.is_empty() && r.icon.starts_with("data:image/png;base64,") && r.icon.len() <= 64 * 1024)
        .take(64)
        .collect();
    if !clean_icons.is_empty() {
        if let Ok(icons_json) = serde_json::to_vec(&clean_icons) {
            append_zip_entry(&mut archive, &mut central, "icons.json", &icons_json);
            count += 1;
        }
    }

    let cd_off = archive.len() as u32;
    let cd_size = central.len() as u32;
    archive.extend_from_slice(&central);
    archive.extend_from_slice(b"PK\x05\x06");
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&count.to_le_bytes());
    archive.extend_from_slice(&cd_size.to_le_bytes());
    archive.extend_from_slice(&cd_off.to_le_bytes());
    archive.extend_from_slice(&0u16.to_le_bytes());
    Ok(archive)
}

/// Parses and validates a `.lumepack` ZIP archive into safe visual settings & media assets.
pub fn parse_lume_pack_bytes(zip_bytes: &[u8]) -> LumePackImportResult {
    let entries = match read_zip_entries_map(zip_bytes, 25 * 1024 * 1024) {
        Ok(m) => m,
        Err(msg) => {
            return LumePackImportResult {
                ok: false,
                name: None,
                author: None,
                theme_settings: None,
                backdrop_data_url: None,
                click_sound_data_url: None,
                hover_sound_data_url: None,
                custom_icons: Vec::new(),
                canceled: None,
                message: Some(msg),
            };
        }
    };
    let Some(manifest_raw) = entries.get("manifest.json") else {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("主题包缺少 manifest.json 描述文件".into()),
        };
    };
    let Ok(manifest) = serde_json::from_slice::<serde_json::Value>(manifest_raw) else {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("主题包 manifest.json 格式损坏".into()),
        };
    };
    if manifest.get("format").and_then(|v| v.as_str()) != Some("lumepack-v1") {
        return LumePackImportResult {
            ok: false,
            name: None,
            author: None,
            theme_settings: None,
            backdrop_data_url: None,
            click_sound_data_url: None,
            hover_sound_data_url: None,
            custom_icons: Vec::new(),
            canceled: None,
            message: Some("不支持的主题包格式版本".into()),
        };
    }
    let name = manifest.get("name").and_then(|v| v.as_str()).unwrap_or("导入的桌搭主题").chars().take(48).collect::<String>();
    let author = manifest.get("author").and_then(|v| v.as_str()).unwrap_or("").chars().take(32).collect::<String>();
    let theme_settings = manifest.get("themeSettings").cloned();

    let backdrop_data_url = entries
        .get("backdrop.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_image_uri(s))
        .map(|s| s.trim().to_string());
    let click_sound_data_url = entries
        .get("click.audio.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_audio_uri(s))
        .map(|s| s.trim().to_string());
    let hover_sound_data_url = entries
        .get("hover.audio.uri")
        .and_then(|b| std::str::from_utf8(b).ok())
        .filter(|s| is_safe_pack_audio_uri(s))
        .map(|s| s.trim().to_string());
    let custom_icons = entries
        .get("icons.json")
        .and_then(|b| serde_json::from_slice::<Vec<LumePackIconRecord>>(b).ok())
        .unwrap_or_default()
        .into_iter()
        .filter(|r| !r.keys.is_empty() && r.icon.starts_with("data:image/png;base64,") && r.icon.len() <= 64 * 1024)
        .take(64)
        .collect();

    LumePackImportResult {
        ok: true,
        name: Some(name),
        author: Some(author),
        theme_settings,
        backdrop_data_url,
        click_sound_data_url,
        hover_sound_data_url,
        custom_icons,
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
        brightness_percent_to_raw, brightness_raw_to_percent, colorref_to_rgb_hex,
        decode_image_file_rgb_48, derive_eq_bars, derive_wallpaper_surface_tint,
        encode_favicon_bytes_to_data_url, extract_display_brightness_percent,
        extract_wallpaper_palette_from_rgb, format_drive_usage, friendly_audio_app_name,
        has_meaningful_frame_pixels, is_ignored_desktop_child, is_known_live_wallpaper_exe,
        merge_audio_sessions, normalize_drive_letter, normalize_power_plan_id,
        parse_lively_wallpaper_info_path, parse_open_meteo_forecast, parse_open_meteo_geocode,
        parse_public_favicon_origin, parse_wallpaper_engine_selected_file, percent_encode_query,
        resolve_preview_image_near_file, AudioMeterSnapshot, AudioSessionItem, AudioSessionsResult,
        AudioVolumeState, CursorPixelSample, DisplayBrightnessState, EjectDriveResult,
        FaviconFetchResult, PowerPlanState, RemovableDriveItem, RemovableDrivesResult,
        ScheduledShutdownResult, SystemActionResult, SystemThemeState, WallpaperAccentResult,
        WeatherSnapshot,
    };
    use std::os::windows::process::CommandExt;
    use std::sync::atomic::{AtomicU32, Ordering};
    use windows::core::{IUnknown, IUnknown_Vtbl, Interface, BSTR, GUID, HRESULT, HSTRING, PCWSTR, PWSTR, VARIANT};
    use windows::Win32::Devices::DeviceAndDriverInstallation::{
        CM_Get_Parent, CM_Request_Device_EjectW, SetupDiDestroyDeviceInfoList,
        SetupDiEnumDeviceInterfaces, SetupDiGetClassDevsW, SetupDiGetDeviceInterfaceDetailW,
        CR_SUCCESS, DIGCF_DEVICEINTERFACE, DIGCF_PRESENT, PNP_VETO_TYPE,
        SP_DEVICE_INTERFACE_DATA, SP_DEVICE_INTERFACE_DETAIL_DATA_W, SP_DEVINFO_DATA,
    };
    use windows::Win32::Devices::Display::{
        DestroyPhysicalMonitors, GetMonitorBrightness, GetNumberOfPhysicalMonitorsFromHMONITOR,
        GetPhysicalMonitorsFromHMONITOR, SetMonitorBrightness, DISPLAY_BRIGHTNESS,
        IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS, IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS, PHYSICAL_MONITOR,
    };
    use windows::Win32::Foundation::{
        CloseHandle, LocalFree, BOOL, BOOLEAN, GENERIC_READ, GENERIC_WRITE, HANDLE, HLOCAL, HWND,
        LPARAM, POINT, RECT, S_OK, WPARAM,
    };
    use windows::Win32::Graphics::Gdi::{
        CreateCompatibleBitmap, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject,
        EnumDisplayMonitors, GetDC, GetPixel, ReleaseDC, SelectObject, SetStretchBltMode,
        StretchBlt, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HALFTONE, HDC, HGDIOBJ,
        HMONITOR, SRCCOPY,
    };
    use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
    use windows::Win32::Media::Audio::{
        eCommunications, eConsole, eMultimedia, eRender, AudioSessionStateActive,
        AudioSessionStateExpired, ERole, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_STATUS_CODE,
    };
    use windows::Win32::Storage::FileSystem::{
        CreateFileW, GetDiskFreeSpaceExW, GetDriveTypeW, GetLogicalDrives, GetVolumeInformationW,
        FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
    };
    use windows::Win32::Storage::Xps::{PrintWindow, PRINT_WINDOW_FLAGS};
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoSetProxyBlanket, CoTaskMemFree, CoUninitialize,
        CLSCTX_ALL, CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, EOAC_NONE,
        RPC_C_AUTHN_LEVEL_CALL, RPC_C_IMP_LEVEL_IMPERSONATE, STGM_READ,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::System::IO::DeviceIoControl;
    use windows::Win32::System::Ioctl::{
        FSCTL_DISMOUNT_VOLUME, FSCTL_LOCK_VOLUME, GUID_DEVINTERFACE_DISK,
        IOCTL_STORAGE_EJECT_MEDIA, IOCTL_STORAGE_GET_DEVICE_NUMBER, IOCTL_STORAGE_MEDIA_REMOVAL,
        PREVENT_MEDIA_REMOVAL, STORAGE_DEVICE_NUMBER,
    };
    use windows::Win32::System::Power::{
        PowerGetActiveScheme, PowerSetActiveScheme, SetThreadExecutionState, ES_CONTINUOUS,
        ES_DISPLAY_REQUIRED, ES_SYSTEM_REQUIRED,
    };
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegOpenKeyExW, RegQueryValueExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_READ, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE,
    };
    use windows::Win32::System::Shutdown::LockWorkStation;
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::System::Wmi::{
        IWbemClassObject, IWbemLocator, IWbemServices, WbemLocator, WBEM_FLAG_FORWARD_ONLY,
        WBEM_FLAG_RETURN_IMMEDIATELY, WBEM_GENERIC_FLAG_TYPE, WBEM_INFINITE,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
        KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_ESCAPE, VK_LBUTTON, VK_LWIN, VK_RBUTTON, VK_SHIFT,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumChildWindows, EnumWindows, FindWindowExW, FindWindowW, GetClassNameW, GetCursorPos,
        GetSystemMetrics, GetWindowLongW, GetWindowRect, GetWindowThreadProcessId, IsHungAppWindow,
        IsWindowVisible, SendMessageTimeoutW, SystemParametersInfoW, GWL_EXSTYLE, HWND_BROADCAST,
        PW_RENDERFULLCONTENT, SMTO_ABORTIFHUNG, SM_CXSCREEN, SM_CYSCREEN, SPI_GETDESKWALLPAPER,
        WM_NULL, WM_SETTINGCHANGE, WS_EX_LAYERED, WS_EX_TRANSPARENT,
    };

    const DRIVE_REMOVABLE_TYPE: u32 = 2;
    const RPC_C_AUTHN_WINNT_VAL: u32 = 10;
    const RPC_C_AUTHZ_NONE_VAL: u32 = 0;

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

    static METER_TICK: AtomicU32 = AtomicU32::new(0);

    pub fn get_audio_peak_meter() -> AudioMeterSnapshot {
        let tick = METER_TICK.fetch_add(1, Ordering::Relaxed);
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<AudioMeterSnapshot> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
                let meter: IAudioMeterInformation = device.Activate(CLSCTX_ALL, None).ok()?;
                let peak = meter.GetPeakValue().ok()?.clamp(0.0, 1.0);
                let mut left = peak;
                let mut right = peak;
                if let Ok(ch_count) = meter.GetMeteringChannelCount() {
                    if (2..=16).contains(&ch_count) {
                        let mut vals = vec![0.0f32; ch_count as usize];
                        if meter.GetChannelsPeakValues(&mut vals).is_ok() {
                            left = vals[0];
                            right = vals[1];
                        }
                    }
                }
                Some(AudioMeterSnapshot {
                    supported: true,
                    peak,
                    bars: derive_eq_bars(peak, left, right, tick),
                })
            })();
            if com_ok {
                CoUninitialize();
            }
            res.unwrap_or(AudioMeterSnapshot {
                supported: false,
                peak: 0.0,
                bars: [20, 24, 22, 18],
            })
        }
    }

    const GUID_BALANCED: GUID = GUID {
        data1: 0x381b4222,
        data2: 0xf694,
        data3: 0x41f0,
        data4: [0x96, 0x85, 0xff, 0x5b, 0xb2, 0x60, 0xdf, 0x2e],
    };
    const GUID_HIGH_PERF: GUID = GUID {
        data1: 0x8c5e7fda,
        data2: 0xe8bf,
        data3: 0x4a96,
        data4: [0x9a, 0x85, 0xa6, 0xe2, 0x3a, 0x8c, 0x63, 0x5c],
    };
    const GUID_POWER_SAVER: GUID = GUID {
        data1: 0xa1841308,
        data2: 0x3541,
        data3: 0x4fab,
        data4: [0xbc, 0x81, 0xf7, 0x15, 0x56, 0xf2, 0x0b, 0x4a],
    };

    fn power_plan_info(guid: &GUID) -> (&'static str, &'static str) {
        if *guid == GUID_HIGH_PERF {
            ("high", "高性能")
        } else if *guid == GUID_POWER_SAVER {
            ("saver", "节能模式")
        } else if *guid == GUID_BALANCED {
            ("balanced", "平衡模式")
        } else {
            ("custom", "自定义电源计划")
        }
    }

    pub fn get_power_plan() -> PowerPlanState {
        unsafe {
            let mut ptr: *mut GUID = std::ptr::null_mut();
            let err = PowerGetActiveScheme(HKEY::default(), &mut ptr);
            if err.0 == 0 && !ptr.is_null() {
                let g = *ptr;
                let _ = LocalFree(HLOCAL(ptr as *mut core::ffi::c_void));
                let (id, name) = power_plan_info(&g);
                PowerPlanState {
                    supported: true,
                    active_id: id.into(),
                    active_name: name.into(),
                    message: None,
                }
            } else {
                PowerPlanState {
                    supported: false,
                    active_id: "balanced".into(),
                    active_name: "平衡模式".into(),
                    message: None,
                }
            }
        }
    }

    pub fn set_power_plan(plan: &str) -> PowerPlanState {
        let Some(norm) = normalize_power_plan_id(plan) else {
            let cur = get_power_plan();
            return PowerPlanState {
                supported: true,
                active_id: cur.active_id,
                active_name: cur.active_name,
                message: Some("不支持的电源计划（支持 balanced / high / saver）".into()),
            };
        };
        let target = match norm {
            "high" => GUID_HIGH_PERF,
            "saver" => GUID_POWER_SAVER,
            _ => GUID_BALANCED,
        };
        let err = unsafe { PowerSetActiveScheme(HKEY::default(), Some(&target)) };
        let (_, label) = power_plan_info(&target);
        if err.0 == 0 {
            PowerPlanState {
                supported: true,
                active_id: norm.into(),
                active_name: label.into(),
                message: Some(format!("已切换 Windows 电源计划为「{label}」")),
            }
        } else {
            let cur = get_power_plan();
            PowerPlanState {
                supported: false,
                active_id: cur.active_id,
                active_name: cur.active_name,
                message: Some("当前设备开启了现代待机（S0）或未配置该电源方案，无法切换".into()),
            }
        }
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

    fn resolve_static_wallpaper_path() -> Option<String> {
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
        // Tier 3: Standard Windows static wallpaper (`SPI_GETDESKWALLPAPER` or `TranscodedWallpaper`).
        let Some(wp_path) = resolve_static_wallpaper_path() else {
            return WallpaperAccentResult {
                ok: false,
                accent: None,
                surface_tint: None,
                signature: None,
                palette: Vec::new(),
                message: Some("当前桌面未设置图片壁纸（可能是纯色背景）".into()),
            };
        };
        let sig = wallpaper_file_signature(&wp_path);
        let Some(pixels) = decode_image_file_rgb_48(std::path::Path::new(&wp_path)) else {
            return WallpaperAccentResult {
                ok: false,
                accent: None,
                surface_tint: None,
                signature: sig,
                palette: Vec::new(),
                message: Some("壁纸格式暂不支持取色（支持 JPG/PNG/BMP）".into()),
            };
        };
        build_wallpaper_accent_ok(&pixels, sig)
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

    /// Locates Windows Explorer's active desktop `SHELLDLL_DefView` (under `Progman`, nested
    /// child `WorkerW` on Win11 24H2+, or top-level `WorkerW` when live wallpapers split the
    /// desktop hierarchy) and its `SysListView32` desktop icon list child. Zero DLL injection.
    fn find_desktop_defview_and_listview() -> Option<(HWND, Option<HWND>)> {
        let defview_cls = wide_nul("SHELLDLL_DefView");
        let listview_cls = wide_nul("SysListView32");
        let progman_cls = wide_nul("Progman");
        let workerw_cls = wide_nul("WorkerW");

        let mut defview: Option<HWND> = None;
        if let Ok(progman) = unsafe { FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null()) } {
            if !progman.0.is_null() {
                if let Ok(h) = unsafe {
                    FindWindowExW(
                        progman,
                        HWND::default(),
                        PCWSTR(defview_cls.as_ptr()),
                        PCWSTR::null(),
                    )
                } {
                    if !h.0.is_null() {
                        defview = Some(h);
                    }
                }
                // Win11 24H2+ may nest a child WorkerW inside Progman.
                if defview.is_none() {
                    let mut after = HWND::default();
                    for _ in 0..16 {
                        let child_w = match unsafe {
                            FindWindowExW(
                                progman,
                                after,
                                PCWSTR(workerw_cls.as_ptr()),
                                PCWSTR::null(),
                            )
                        } {
                            Ok(h) if !h.0.is_null() => h,
                            _ => break,
                        };
                        if let Ok(h) = unsafe {
                            FindWindowExW(
                                child_w,
                                HWND::default(),
                                PCWSTR(defview_cls.as_ptr()),
                                PCWSTR::null(),
                            )
                        } {
                            if !h.0.is_null() {
                                defview = Some(h);
                                break;
                            }
                        }
                        after = child_w;
                    }
                }
            }
        }
        if defview.is_none() {
            struct DefViewCtx {
                defview_cls: Vec<u16>,
                found: Option<HWND>,
            }
            unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
                let ctx = &mut *(lparam.0 as *mut DefViewCtx);
                if let Ok(h) = FindWindowExW(
                    hwnd,
                    HWND::default(),
                    PCWSTR(ctx.defview_cls.as_ptr()),
                    PCWSTR::null(),
                ) {
                    if !h.0.is_null() {
                        ctx.found = Some(h);
                        return BOOL(0);
                    }
                }
                BOOL(1)
            }
            let mut ctx = DefViewCtx {
                defview_cls,
                found: None,
            };
            unsafe {
                let _ = EnumWindows(Some(enum_cb), LPARAM(&mut ctx as *mut DefViewCtx as isize));
            }
            defview = ctx.found;
        }
        let dv = defview?;
        let lv = unsafe {
            FindWindowExW(
                dv,
                HWND::default(),
                PCWSTR(listview_cls.as_ptr()),
                PCWSTR::null(),
            )
            .ok()
            .filter(|h| !h.0.is_null())
        };
        Some((dv, lv))
    }

    pub fn get_desktop_icons_visible() -> Option<bool> {
        let (_defview, listview) = find_desktop_defview_and_listview()?;
        listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() })
    }

    pub fn set_desktop_icons_visible(visible: bool, from_presentation: bool) -> SystemActionResult {
        if let Some(cur) = get_desktop_icons_visible() {
            if cur == visible {
                if !from_presentation || visible {
                    super::PRESENTATION_HID_DESKTOP_ICONS
                        .store(false, std::sync::atomic::Ordering::SeqCst);
                }
                return SystemActionResult {
                    ok: true,
                    message: Some(if visible {
                        "桌面图标当前已显示".into()
                    } else {
                        "桌面图标当前已隐藏".into()
                    }),
                };
            }
        }
        let res = toggle_desktop_icons();
        if res.ok && from_presentation {
            super::PRESENTATION_HID_DESKTOP_ICONS
                .store(!visible, std::sync::atomic::Ordering::SeqCst);
        } else if res.ok && visible {
            super::PRESENTATION_HID_DESKTOP_ICONS
                .store(false, std::sync::atomic::Ordering::SeqCst);
        }
        res
    }

    fn is_point_on_blank_desktop(x: i32, y: i32) -> bool {
        use windows::Win32::UI::WindowsAndMessaging::{GetParent, WindowFromPoint};
        const LVM_GETSELECTEDCOUNT: u32 = 0x1032;
        let Some((defview, listview)) = find_desktop_defview_and_listview() else {
            return false;
        };
        let hit = unsafe { WindowFromPoint(POINT { x, y }) };
        if hit.0.is_null() {
            return false;
        }
        let lv_visible = listview.map_or(false, |lv| unsafe { IsWindowVisible(lv).as_bool() });
        let on_desktop_surface = hit == defview
            || listview.map_or(false, |lv| hit == lv)
            || (!lv_visible && unsafe { GetParent(defview).ok() == Some(hit) });
        if !on_desktop_surface {
            return false;
        }
        if let Some(lv) = listview {
            if lv_visible {
                let mut selected_count: usize = 0;
                let ok = unsafe {
                    SendMessageTimeoutW(
                        lv,
                        LVM_GETSELECTEDCOUNT,
                        WPARAM(0),
                        LPARAM(0),
                        SMTO_ABORTIFHUNG,
                        80,
                        Some(&mut selected_count),
                    )
                    .0 != 0
                };
                if !ok || selected_count > 0 {
                    return false;
                }
            }
        }
        true
    }

    #[derive(Clone, Copy)]
    enum DesktopClickMsg {
        Down(i32, i32),
        Up(i32, i32, u64),
    }

    static DESKTOP_HOOK_TID: AtomicU32 = AtomicU32::new(0);
    static DESKTOP_CLICK_TX: std::sync::OnceLock<
        std::sync::Mutex<Option<std::sync::mpsc::Sender<DesktopClickMsg>>>,
    > = std::sync::OnceLock::new();
    static DESKTOP_HOOK_START: std::sync::OnceLock<std::time::Instant> =
        std::sync::OnceLock::new();

    pub fn stop_desktop_dblclick_hook() {
        use windows::Win32::UI::WindowsAndMessaging::{PostThreadMessageW, WM_QUIT};
        let tid = DESKTOP_HOOK_TID.swap(0, Ordering::SeqCst);
        if tid != 0 {
            unsafe {
                let _ = PostThreadMessageW(tid, WM_QUIT, WPARAM(0), LPARAM(0));
            }
        }
        if let Some(cell) = DESKTOP_CLICK_TX.get() {
            if let Ok(mut g) = cell.lock() {
                *g = None;
            }
        }
    }

    pub fn set_desktop_dblclick_toggle_enabled(app: &tauri::AppHandle, enabled: bool) -> bool {
        use std::sync::Mutex;
        use tauri::Emitter;
        use windows::Win32::Foundation::{HINSTANCE, LRESULT};
        use windows::Win32::System::Threading::GetCurrentThreadId;
        use windows::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime;
        use windows::Win32::UI::WindowsAndMessaging::{
            CallNextHookEx, DispatchMessageW, GetMessageW, SetWindowsHookExW, TranslateMessage,
            UnhookWindowsHookEx, HHOOK, MSG, MSLLHOOKSTRUCT, SM_CXDOUBLECLK, SM_CYDOUBLECLK,
            WH_MOUSE_LL, WM_LBUTTONDOWN, WM_LBUTTONUP,
        };

        unsafe extern "system" fn ll_desktop_mouse_proc(
            code: i32,
            wparam: WPARAM,
            lparam: LPARAM,
        ) -> LRESULT {
            if code >= 0 {
                let msg = wparam.0 as u32;
                if msg == WM_LBUTTONDOWN || msg == WM_LBUTTONUP {
                    let ms = &*(lparam.0 as *const MSLLHOOKSTRUCT);
                    // Ignore injected/synthetic clicks (LLMHF_INJECTED = 0x1)
                    if (ms.flags & 0x0000_0001) == 0 {
                        if let Some(cell) = DESKTOP_CLICK_TX.get() {
                            if let Ok(guard) = cell.try_lock() {
                                if let Some(tx) = guard.as_ref() {
                                    let ev = if msg == WM_LBUTTONDOWN {
                                        DesktopClickMsg::Down(ms.pt.x, ms.pt.y)
                                    } else {
                                        let t0 = DESKTOP_HOOK_START
                                            .get_or_init(std::time::Instant::now);
                                        DesktopClickMsg::Up(
                                            ms.pt.x,
                                            ms.pt.y,
                                            t0.elapsed().as_millis() as u64,
                                        )
                                    };
                                    let _ = tx.send(ev);
                                }
                            }
                        }
                    }
                }
            }
            CallNextHookEx(HHOOK::default(), code, wparam, lparam)
        }

        if !enabled {
            stop_desktop_dblclick_hook();
            return true;
        }

        if DESKTOP_HOOK_TID.load(Ordering::SeqCst) != 0 {
            return true;
        }
        let _ = DESKTOP_HOOK_START.get_or_init(std::time::Instant::now);
        let (tx, rx) = std::sync::mpsc::channel::<DesktopClickMsg>();
        let cell = DESKTOP_CLICK_TX.get_or_init(|| Mutex::new(None));
        if let Ok(mut g) = cell.lock() {
            *g = Some(tx);
        }
        let (ready_tx, ready_rx) = std::sync::mpsc::channel::<bool>();

        std::thread::spawn(move || unsafe {
            let tid = GetCurrentThreadId();
            DESKTOP_HOOK_TID.store(tid, Ordering::SeqCst);
            let hook = SetWindowsHookExW(
                WH_MOUSE_LL,
                Some(ll_desktop_mouse_proc),
                HINSTANCE::default(),
                0,
            );
            let Ok(hhk) = hook else {
                DESKTOP_HOOK_TID.store(0, Ordering::SeqCst);
                let _ = ready_tx.send(false);
                return;
            };
            let _ = ready_tx.send(true);
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let _ = UnhookWindowsHookEx(hhk);
            DESKTOP_HOOK_TID.store(0, Ordering::SeqCst);
        });

        let ok = ready_rx
            .recv_timeout(std::time::Duration::from_millis(800))
            .unwrap_or(false);
        if ok {
            let app_clone = app.clone();
            std::thread::spawn(move || {
                let mut detector = super::DesktopBlankDoubleClickState::default();
                while let Ok(ev) = rx.recv() {
                    match ev {
                        DesktopClickMsg::Down(x, y) => detector.record_down(x, y),
                        DesktopClickMsg::Up(x, y, now_ms) => {
                            let dbl_ms = unsafe { GetDoubleClickTime() } as u64;
                            let max_dist = unsafe {
                                GetSystemMetrics(SM_CXDOUBLECLK)
                                    .max(GetSystemMetrics(SM_CYDOUBLECLK))
                                    .max(8)
                            };
                            if let Some((tx_x, tx_y)) =
                                detector.record_up(x, y, now_ms, dbl_ms.clamp(250, 700), max_dist)
                            {
                                if is_point_on_blank_desktop(tx_x, tx_y) {
                                    let res = toggle_desktop_icons();
                                    let visible = get_desktop_icons_visible();
                                    let _ = app_clone.emit(
                                        "dock:desktop-icons-toggled",
                                        super::DesktopIconsToggleEvent {
                                            ok: res.ok,
                                            visible,
                                            message: res
                                                .message
                                                .unwrap_or_else(|| "已切换桌面图标显示状态".into()),
                                        },
                                    );
                                }
                            }
                        }
                    }
                }
            });
        } else if let Ok(mut g) = cell.lock() {
            *g = None;
        }
        ok
    }

    fn toggle_desktop_icons() -> SystemActionResult {
        const WM_COMMAND_MSG: u32 = 0x0111;
        const DESKTOP_TOGGLE_ICONS_CMD: usize = 0x7402;
        let Some((defview, listview)) = find_desktop_defview_and_listview() else {
            return SystemActionResult {
                ok: false,
                message: Some("未找到 Windows 桌面图标视图，请稍后重试".into()),
            };
        };
        let visible_before = listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() });
        let mut cmd_res: usize = 0;
        let sent = unsafe {
            SendMessageTimeoutW(
                defview,
                WM_COMMAND_MSG,
                WPARAM(DESKTOP_TOGGLE_ICONS_CMD),
                LPARAM(0),
                SMTO_ABORTIFHUNG,
                500,
                Some(&mut cmd_res),
            )
            .0 != 0
        };
        if !sent {
            return SystemActionResult {
                ok: false,
                message: Some("切换桌面图标显隐超时，请稍后重试".into()),
            };
        }
        let visible_after = listview.map(|lv| unsafe { IsWindowVisible(lv).as_bool() });
        SystemActionResult {
            ok: true,
            message: Some(super::desktop_icons_toggle_message(
                visible_before,
                visible_after,
            )),
        }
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
            "toggle-desktop-icons" => toggle_desktop_icons(),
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
            "shutdown" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", "0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在关闭电脑…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统关机失败".into()),
                    },
                }
            }
            "restart" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/r", "/t", "0"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在重启电脑…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统重启失败".into()),
                    },
                }
            }
            "sign-out" => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/l"])
                    .creation_flags(0x08000000)
                    .spawn();
                match res {
                    Ok(_) => SystemActionResult {
                        ok: true,
                        message: Some("正在注销当前账户…".into()),
                    },
                    Err(_) => SystemActionResult {
                        ok: false,
                        message: Some("触发系统注销失败".into()),
                    },
                }
            }
            _ => SystemActionResult {
                ok: false,
                message: Some("不支持的系统快捷指令".into()),
            },
        }
    }

    pub fn apply_thread_execution_state(active: bool) {
        unsafe {
            let flags = if active {
                ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED
            } else {
                ES_CONTINUOUS
            };
            let _ = SetThreadExecutionState(flags);
        }
    }

    pub fn sample_cursor_pixel() -> CursorPixelSample {
        let mut pt = POINT::default();
        let got_pt = unsafe { GetCursorPos(&mut pt).is_ok() };
        let (r, g, b, hex) = if got_pt {
            unsafe {
                let hdc = GetDC(HWND::default());
                let cref = GetPixel(hdc, pt.x, pt.y);
                let _ = ReleaseDC(HWND::default(), hdc);
                if cref.0 == 0xFFFF_FFFF {
                    (10, 132, 255, "#0A84FF".into())
                } else {
                    colorref_to_rgb_hex(cref.0)
                }
            }
        } else {
            (10, 132, 255, "#0A84FF".into())
        };
        let left_down = unsafe { (GetAsyncKeyState(VK_LBUTTON.0 as i32) as u16 & 0x8000) != 0 };
        let right_down = unsafe { (GetAsyncKeyState(VK_RBUTTON.0 as i32) as u16 & 0x8000) != 0 };
        let esc_down = unsafe { (GetAsyncKeyState(VK_ESCAPE.0 as i32) as u16 & 0x8000) != 0 };
        CursorPixelSample {
            supported: true,
            hex,
            r,
            g,
            b,
            x: pt.x,
            y: pt.y,
            left_down,
            right_down,
            esc_down,
        }
    }

    fn collect_hmonitors() -> Vec<HMONITOR> {
        unsafe extern "system" fn cb(
            hmon: HMONITOR,
            _hdc: HDC,
            _rc: *mut RECT,
            lparam: LPARAM,
        ) -> BOOL {
            let list = &mut *(lparam.0 as *mut Vec<HMONITOR>);
            list.push(hmon);
            BOOL(1)
        }
        let mut mons = Vec::new();
        unsafe {
            let _ = EnumDisplayMonitors(HDC::default(), None, Some(cb), LPARAM(&mut mons as *mut _ as isize));
        }
        mons
    }

    unsafe fn apply_wmi_proxy_blanket<T: Interface>(proxy: &T) {
        if let Ok(unk) = proxy.cast::<IUnknown>() {
            let _ = CoSetProxyBlanket(
                &unk,
                RPC_C_AUTHN_WINNT_VAL,
                RPC_C_AUTHZ_NONE_VAL,
                PCWSTR::null(),
                RPC_C_AUTHN_LEVEL_CALL,
                RPC_C_IMP_LEVEL_IMPERSONATE,
                None,
                EOAC_NONE,
            );
        }
    }

    fn variant_to_brightness_u32(val: &VARIANT) -> Option<u32> {
        if let Ok(v) = u32::try_from(val) {
            return Some(v.min(100));
        }
        if let Ok(v) = i32::try_from(val) {
            if v >= 0 {
                return Some((v as u32).min(100));
            }
        }
        None
    }

    fn with_wmi_services<F, T>(f: F) -> Option<T>
    where
        F: FnOnce(&IWbemServices) -> Option<T>,
    {
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<T> {
                let locator: IWbemLocator =
                    CoCreateInstance(&WbemLocator, None, CLSCTX_INPROC_SERVER).ok()?;
                let empty = BSTR::new();
                let services = locator
                    .ConnectServer(&BSTR::from("ROOT\\WMI"), &empty, &empty, &empty, 0, &empty, None)
                    .ok()?;
                apply_wmi_proxy_blanket(&services);
                f(&services)
            })();
            if com_ok {
                CoUninitialize();
            }
            res
        }
    }

    fn get_wmi_brightness() -> Option<(u32, usize)> {
        with_wmi_services(|services| unsafe {
            let enumerator = services
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT CurrentBrightness, Active FROM WmiMonitorBrightness"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            apply_wmi_proxy_blanket(&enumerator);
            let prop = wide_nul("CurrentBrightness");
            let active_prop = wide_nul("Active");
            let mut active_sum = 0u32;
            let mut active_cnt = 0usize;
            let mut any_sum = 0u32;
            let mut any_cnt = 0usize;
            for _ in 0..8 {
                let mut objs: [Option<IWbemClassObject>; 1] = [None];
                let mut ret = 0u32;
                let hr = enumerator.Next(WBEM_INFINITE, &mut objs, &mut ret);
                if hr.is_err() || ret == 0 {
                    break;
                }
                if let Some(obj) = objs[0].take() {
                    let mut val = VARIANT::default();
                    if obj
                        .Get(PCWSTR(prop.as_ptr()), 0, &mut val, None, None)
                        .is_ok()
                    {
                        if let Some(v) = variant_to_brightness_u32(&val) {
                            any_sum += v;
                            any_cnt += 1;
                            let mut act = VARIANT::default();
                            let is_active = obj
                                .Get(PCWSTR(active_prop.as_ptr()), 0, &mut act, None, None)
                                .ok()
                                .and_then(|_| bool::try_from(&act).ok())
                                .unwrap_or(true);
                            if is_active {
                                active_sum += v;
                                active_cnt += 1;
                            }
                        }
                    }
                }
            }
            if active_cnt > 0 {
                Some((active_sum, active_cnt))
            } else if any_cnt > 0 {
                Some((any_sum, any_cnt))
            } else {
                None
            }
        })
    }

    fn set_wmi_brightness(percent: u8) -> usize {
        with_wmi_services(|services| unsafe {
            let mut class_obj: Option<IWbemClassObject> = None;
            services
                .GetObject(
                    &BSTR::from("WmiMonitorBrightnessMethods"),
                    WBEM_GENERIC_FLAG_TYPE(0),
                    None,
                    Some(&mut class_obj),
                    None,
                )
                .ok()?;
            let class_obj = class_obj?;
            let method_w = wide_nul("WmiSetBrightness");
            let mut in_sig: Option<IWbemClassObject> = None;
            class_obj
                .GetMethod(PCWSTR(method_w.as_ptr()), 0, &mut in_sig, std::ptr::null_mut())
                .ok()?;
            let in_params = in_sig?.SpawnInstance(0).ok()?;
            let timeout_w = wide_nul("Timeout");
            let bright_w = wide_nul("Brightness");
            let v_timeout = VARIANT::from(0u32);
            let v_bright = VARIANT::from(percent.min(100));
            in_params
                .Put(PCWSTR(timeout_w.as_ptr()), 0, &v_timeout, 0)
                .ok()?;
            in_params
                .Put(PCWSTR(bright_w.as_ptr()), 0, &v_bright, 0)
                .ok()?;

            let enumerator = services
                .ExecQuery(
                    &BSTR::from("WQL"),
                    &BSTR::from("SELECT InstanceName FROM WmiMonitorBrightnessMethods"),
                    WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
                    None,
                )
                .ok()?;
            apply_wmi_proxy_blanket(&enumerator);
            let rel_prop = wide_nul("__RELPATH");
            let method_bstr = BSTR::from("WmiSetBrightness");
            let mut updated = 0usize;
            for _ in 0..8 {
                let mut objs: [Option<IWbemClassObject>; 1] = [None];
                let mut ret = 0u32;
                let hr = enumerator.Next(WBEM_INFINITE, &mut objs, &mut ret);
                if hr.is_err() || ret == 0 {
                    break;
                }
                if let Some(obj) = objs[0].take() {
                    let mut val = VARIANT::default();
                    if obj
                        .Get(PCWSTR(rel_prop.as_ptr()), 0, &mut val, None, None)
                        .is_ok()
                    {
                        if let Ok(rel_path) = BSTR::try_from(&val) {
                            if services
                                .ExecMethod(
                                    &rel_path,
                                    &method_bstr,
                                    WBEM_GENERIC_FLAG_TYPE(0),
                                    None,
                                    &in_params,
                                    None,
                                    None,
                                )
                                .is_ok()
                            {
                                updated += 1;
                            }
                        }
                    }
                }
            }
            Some(updated)
        })
        .unwrap_or(0)
    }

    fn get_lcd_ioctl_brightness() -> Option<u8> {
        let dev = wide_nul("\\\\.\\LCD");
        unsafe {
            let handle = CreateFileW(
                PCWSTR(dev.as_ptr()),
                GENERIC_READ.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            )
            .ok()?;
            let mut db = DISPLAY_BRIGHTNESS::default();
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_VIDEO_QUERY_DISPLAY_BRIGHTNESS,
                None,
                0,
                Some(&mut db as *mut DISPLAY_BRIGHTNESS as *mut std::ffi::c_void),
                std::mem::size_of::<DISPLAY_BRIGHTNESS>() as u32,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if ok {
                Some(extract_display_brightness_percent(
                    db.ucDisplayPolicy,
                    db.ucACBrightness,
                    db.ucDCBrightness,
                ))
            } else {
                None
            }
        }
    }

    fn set_lcd_ioctl_brightness(percent: u8) -> bool {
        let clamped = percent.min(100);
        let dev = wide_nul("\\\\.\\LCD");
        unsafe {
            let Ok(handle) = CreateFileW(
                PCWSTR(dev.as_ptr()),
                GENERIC_READ.0 | GENERIC_WRITE.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            ) else {
                return false;
            };
            let db = DISPLAY_BRIGHTNESS {
                ucDisplayPolicy: 3,
                ucACBrightness: clamped,
                ucDCBrightness: clamped,
            };
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_VIDEO_SET_DISPLAY_BRIGHTNESS,
                Some(&db as *const DISPLAY_BRIGHTNESS as *const std::ffi::c_void),
                std::mem::size_of::<DISPLAY_BRIGHTNESS>() as u32,
                None,
                0,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            ok
        }
    }

    pub fn get_display_brightness() -> DisplayBrightnessState {
        let mut sum_pct: u32 = 0;
        let mut ok_count: usize = 0;
        if let Some((wmi_sum, wmi_cnt)) = get_wmi_brightness() {
            sum_pct += wmi_sum;
            ok_count += wmi_cnt;
        } else if let Some(lcd_pct) = get_lcd_ioctl_brightness() {
            sum_pct += lcd_pct as u32;
            ok_count += 1;
        }
        let mons = collect_hmonitors();
        for hmon in mons {
            let mut count = 0u32;
            if unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count) }.is_err()
                || count == 0
            {
                continue;
            }
            let mut phys = vec![PHYSICAL_MONITOR::default(); count.min(8) as usize];
            if unsafe { GetPhysicalMonitorsFromHMONITOR(hmon, &mut phys) }.is_err() {
                continue;
            }
            for pm in &phys {
                let (mut min_v, mut cur_v, mut max_v) = (0u32, 0u32, 0u32);
                if unsafe { GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_v, &mut cur_v, &mut max_v) } != 0 {
                    sum_pct += brightness_raw_to_percent(cur_v, min_v, max_v) as u32;
                    ok_count += 1;
                }
            }
            let _ = unsafe { DestroyPhysicalMonitors(&phys) };
        }
        if ok_count == 0 {
            return DisplayBrightnessState {
                supported: false,
                percent: 70,
                monitor_count: 0,
            };
        }
        DisplayBrightnessState {
            supported: true,
            percent: (sum_pct / ok_count as u32).min(100) as u8,
            monitor_count: ok_count,
        }
    }

    pub fn set_display_brightness(percent: u8) -> DisplayBrightnessState {
        let clamped = percent.min(100);
        let mut ok_count: usize = set_wmi_brightness(clamped);
        if ok_count == 0 && set_lcd_ioctl_brightness(clamped) {
            ok_count += 1;
        }
        let mons = collect_hmonitors();
        for hmon in mons {
            let mut count = 0u32;
            if unsafe { GetNumberOfPhysicalMonitorsFromHMONITOR(hmon, &mut count) }.is_err()
                || count == 0
            {
                continue;
            }
            let mut phys = vec![PHYSICAL_MONITOR::default(); count.min(8) as usize];
            if unsafe { GetPhysicalMonitorsFromHMONITOR(hmon, &mut phys) }.is_err() {
                continue;
            }
            for pm in &phys {
                let (mut min_v, mut cur_v, mut max_v) = (0u32, 0u32, 100u32);
                if unsafe { GetMonitorBrightness(pm.hPhysicalMonitor, &mut min_v, &mut cur_v, &mut max_v) } != 0 {
                    let target = brightness_percent_to_raw(clamped, min_v, max_v);
                    if unsafe { SetMonitorBrightness(pm.hPhysicalMonitor, target) } != 0 {
                        ok_count += 1;
                    }
                }
            }
            let _ = unsafe { DestroyPhysicalMonitors(&phys) };
        }
        DisplayBrightnessState {
            supported: ok_count > 0,
            percent: clamped,
            monitor_count: ok_count,
        }
    }

    fn process_exe_path_by_pid(pid: u32) -> String {
        if pid == 0 {
            return String::new();
        }
        unsafe {
            let Ok(proc_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
                return String::new();
            };
            let mut buf = vec![0u16; 320];
            let mut len = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                proc_handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut len,
            )
            .is_ok();
            let _ = CloseHandle(proc_handle);
            if !ok || len == 0 {
                return String::new();
            }
            String::from_utf16_lossy(&buf[..len as usize])
        }
    }

    fn process_exe_name_by_pid(pid: u32) -> String {
        let full = process_exe_path_by_pid(pid);
        full.rsplit(['\\', '/']).next().unwrap_or("").to_string()
    }

    pub fn list_audio_sessions() -> AudioSessionsResult {
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let res = (|| -> Option<AudioSessionsResult> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .ok()?;
                let mgr: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
                let list = mgr.GetSessionEnumerator().ok()?;
                let count = list.GetCount().ok()?.clamp(0, 64);
                let own_pid = std::process::id();
                let mut raw = Vec::new();
                for i in 0..count {
                    let Ok(ctrl) = list.GetSession(i) else { continue };
                    let state = ctrl.GetState().ok();
                    if state == Some(AudioSessionStateExpired) {
                        continue;
                    }
                    let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else { continue };
                    if ctrl2.IsSystemSoundsSession() == S_OK {
                        continue;
                    }
                    let pid = ctrl2.GetProcessId().ok().unwrap_or(0);
                    if pid == 0 || pid == own_pid {
                        continue;
                    }
                    let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() else { continue };
                    let scalar = vol.GetMasterVolume().ok().unwrap_or(1.0);
                    let muted = vol.GetMute().ok().map(|b| b.as_bool()).unwrap_or(false);
                    let disp = match ctrl.GetDisplayName() {
                        Ok(pw) => {
                            let s = if pw.0.is_null() {
                                String::new()
                            } else {
                                pw.to_string().unwrap_or_default()
                            };
                            if !pw.0.is_null() {
                                CoTaskMemFree(Some(pw.0 as *const std::ffi::c_void));
                            }
                            s
                        }
                        Err(_) => String::new(),
                    };
                    let exe_name = process_exe_name_by_pid(pid);
                    let name = friendly_audio_app_name(&disp, &exe_name);
                    raw.push(AudioSessionItem {
                        pid,
                        name,
                        exe_name,
                        percent: (scalar.clamp(0.0, 1.0) * 100.0).round() as u8,
                        muted,
                        active: state == Some(AudioSessionStateActive),
                    });
                }
                Some(AudioSessionsResult {
                    supported: true,
                    sessions: merge_audio_sessions(raw),
                })
            })();
            if com_ok {
                CoUninitialize();
            }
            res.unwrap_or(AudioSessionsResult {
                supported: false,
                sessions: Vec::new(),
            })
        }
    }

    pub fn set_app_audio_volume(
        target_pid: u32,
        percent: Option<u8>,
        muted: Option<bool>,
    ) -> AudioSessionsResult {
        if target_pid == 0 {
            return list_audio_sessions();
        }
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let _ = (|| -> Option<()> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let device = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .ok()?;
                let mgr: IAudioSessionManager2 = device.Activate(CLSCTX_ALL, None).ok()?;
                let list = mgr.GetSessionEnumerator().ok()?;
                let count = list.GetCount().ok()?.clamp(0, 64);
                for i in 0..count {
                    let Ok(ctrl) = list.GetSession(i) else { continue };
                    let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else { continue };
                    if ctrl2.GetProcessId().ok().unwrap_or(0) != target_pid {
                        continue;
                    }
                    if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                        if let Some(p) = percent {
                            let scalar = (p.min(100) as f32) / 100.0;
                            let _ = vol.SetMasterVolume(scalar, std::ptr::null());
                            if p > 0 && muted.is_none() {
                                let _ = vol.SetMute(false, std::ptr::null());
                            }
                        }
                        if let Some(m) = muted {
                            let _ = vol.SetMute(m, std::ptr::null());
                        }
                    }
                }
                Some(())
            })();
            if com_ok {
                CoUninitialize();
            }
        }
        list_audio_sessions()
    }

    pub fn list_removable_drives() -> RemovableDrivesResult {
        let mask = unsafe { GetLogicalDrives() };
        let mut drives = Vec::new();
        for bit in 2u32..26u32 {
            if (mask & (1u32 << bit)) == 0 {
                continue;
            }
            let ch = (b'A' + bit as u8) as char;
            let root = format!("{ch}:\\");
            let root_w = wide_nul(&root);
            let dtype = unsafe { GetDriveTypeW(PCWSTR(root_w.as_ptr())) };
            if dtype != DRIVE_REMOVABLE_TYPE {
                continue;
            }
            let mut vol_buf = vec![0u16; 128];
            let has_vol = unsafe {
                GetVolumeInformationW(
                    PCWSTR(root_w.as_ptr()),
                    Some(&mut vol_buf),
                    None,
                    None,
                    None,
                    None,
                )
                .is_ok()
            };
            let vol_nul = vol_buf.iter().position(|&c| c == 0).unwrap_or(vol_buf.len());
            let raw_label = if has_vol {
                String::from_utf16_lossy(&vol_buf[..vol_nul]).trim().to_string()
            } else {
                String::new()
            };
            let (mut free_avail, mut total_bytes, mut _total_free) = (0u64, 0u64, 0u64);
            let has_space = unsafe {
                GetDiskFreeSpaceExW(
                    PCWSTR(root_w.as_ptr()),
                    Some(&mut free_avail),
                    Some(&mut total_bytes),
                    Some(&mut _total_free),
                )
                .is_ok()
            };
            // Skip empty card-reader slots with no inserted media
            if !has_space && raw_label.is_empty() {
                continue;
            }
            let label = if raw_label.is_empty() {
                format!("可移动磁盘 ({ch}:)")
            } else {
                format!("{raw_label} ({ch}:)")
            };
            let size_text = format_drive_usage(free_avail, total_bytes);
            drives.push(RemovableDriveItem {
                letter: format!("{ch}:"),
                root_path: root,
                label,
                total_bytes,
                free_bytes: free_avail,
                size_text,
            });
        }
        RemovableDrivesResult {
            supported: true,
            drives,
        }
    }

    fn query_storage_device_number(device_path: &str) -> Option<STORAGE_DEVICE_NUMBER> {
        let w = wide_nul(device_path);
        unsafe {
            let handle = CreateFileW(
                PCWSTR(w.as_ptr()),
                0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            )
            .ok()?;
            let mut sdn = STORAGE_DEVICE_NUMBER::default();
            let mut returned = 0u32;
            let ok = DeviceIoControl(
                handle,
                IOCTL_STORAGE_GET_DEVICE_NUMBER,
                None,
                0,
                Some(&mut sdn as *mut STORAGE_DEVICE_NUMBER as *mut std::ffi::c_void),
                std::mem::size_of::<STORAGE_DEVICE_NUMBER>() as u32,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            if ok { Some(sdn) } else { None }
        }
    }

    fn try_pnp_eject(ch: char) -> Option<Result<(), String>> {
        let vol_path = format!("\\\\.\\{ch}:");
        let target_sdn = query_storage_device_number(&vol_path)?;
        unsafe {
            let dev_info = SetupDiGetClassDevsW(
                Some(&GUID_DEVINTERFACE_DISK),
                PCWSTR::null(),
                HWND::default(),
                DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
            )
            .ok()?;
            let mut outcome: Option<Result<(), String>> = None;
            let mut index = 0u32;
            loop {
                let mut iface_data = SP_DEVICE_INTERFACE_DATA {
                    cbSize: std::mem::size_of::<SP_DEVICE_INTERFACE_DATA>() as u32,
                    ..Default::default()
                };
                if SetupDiEnumDeviceInterfaces(
                    dev_info,
                    None,
                    &GUID_DEVINTERFACE_DISK,
                    index,
                    &mut iface_data,
                )
                .is_err()
                {
                    break;
                }
                index += 1;

                let mut req_size = 0u32;
                let _ = SetupDiGetDeviceInterfaceDetailW(
                    dev_info,
                    &iface_data,
                    None,
                    0,
                    Some(&mut req_size),
                    None,
                );
                if req_size < 8 || req_size > 8192 {
                    continue;
                }
                let mut aligned_buf = vec![0u64; ((req_size as usize) + 7) / 8];
                let detail_ptr = aligned_buf.as_mut_ptr() as *mut SP_DEVICE_INTERFACE_DETAIL_DATA_W;
                (*detail_ptr).cbSize =
                    std::mem::size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() as u32;
                let mut dev_data = SP_DEVINFO_DATA {
                    cbSize: std::mem::size_of::<SP_DEVINFO_DATA>() as u32,
                    ..Default::default()
                };
                if SetupDiGetDeviceInterfaceDetailW(
                    dev_info,
                    &iface_data,
                    Some(detail_ptr),
                    req_size,
                    None,
                    Some(&mut dev_data),
                )
                .is_err()
                {
                    continue;
                }
                let path_ptr = std::ptr::addr_of!((*detail_ptr).DevicePath) as *const u16;
                let path_str = PCWSTR(path_ptr).to_string().unwrap_or_default();
                let Some(sdn) = query_storage_device_number(&path_str) else {
                    continue;
                };
                if sdn.DeviceType == target_sdn.DeviceType
                    && sdn.DeviceNumber == target_sdn.DeviceNumber
                {
                    let mut parent = 0u32;
                    let target_dev = if CM_Get_Parent(&mut parent, dev_data.DevInst, 0) == CR_SUCCESS
                    {
                        parent
                    } else {
                        dev_data.DevInst
                    };
                    let mut veto_type = PNP_VETO_TYPE::default();
                    let mut veto_buf = vec![0u16; 260];
                    let cr = CM_Request_Device_EjectW(
                        target_dev,
                        Some(&mut veto_type),
                        Some(&mut veto_buf),
                        0,
                    );
                    if cr == CR_SUCCESS {
                        outcome = Some(Ok(()));
                    } else {
                        let nul = veto_buf.iter().position(|&c| c == 0).unwrap_or(0);
                        let veto = String::from_utf16_lossy(&veto_buf[..nul]);
                        let msg = if veto.trim().is_empty() {
                            format!("无法弹出 {ch}:，设备可能正在读写或被程序占用")
                        } else {
                            format!("无法弹出 {ch}:，正被程序占用")
                        };
                        outcome = Some(Err(msg));
                    }
                    break;
                }
            }
            let _ = SetupDiDestroyDeviceInfoList(dev_info);
            outcome
        }
    }

    pub fn eject_removable_drive(letter: &str) -> EjectDriveResult {
        let Some(ch) = normalize_drive_letter(letter) else {
            return EjectDriveResult {
                ok: false,
                letter: letter.to_string(),
                message: Some("无效的盘符".into()),
            };
        };
        if ch == 'C' {
            return EjectDriveResult {
                ok: false,
                letter: "C:".into(),
                message: Some("系统盘不可弹出".into()),
            };
        }
        let root_w = wide_nul(&format!("{ch}:\\"));
        let dtype = unsafe { GetDriveTypeW(PCWSTR(root_w.as_ptr())) };
        if dtype != DRIVE_REMOVABLE_TYPE {
            return EjectDriveResult {
                ok: false,
                letter: format!("{ch}:"),
                message: Some(format!("{ch}: 不是可移动磁盘或已拔出")),
            };
        }
        if let Some(pnp_res) = try_pnp_eject(ch) {
            return match pnp_res {
                Ok(()) => EjectDriveResult {
                    ok: true,
                    letter: format!("{ch}:"),
                    message: Some(format!("已安全弹出 {ch}:，现在可以拔出设备")),
                },
                Err(msg) => EjectDriveResult {
                    ok: false,
                    letter: format!("{ch}:"),
                    message: Some(msg),
                },
            };
        }
        // Fallback: volume lock + dismount + storage media eject IOCTL
        let vol_w = wide_nul(&format!("\\\\.\\{ch}:"));
        unsafe {
            let Ok(handle) = CreateFileW(
                PCWSTR(vol_w.as_ptr()),
                GENERIC_READ.0 | GENERIC_WRITE.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_ATTRIBUTE_NORMAL,
                HANDLE::default(),
            ) else {
                return EjectDriveResult {
                    ok: false,
                    letter: format!("{ch}:"),
                    message: Some(format!("无法访问 {ch}:，请关闭正在使用该盘的窗口后重试")),
                };
            };
            let mut returned = 0u32;
            let _ = DeviceIoControl(handle, FSCTL_LOCK_VOLUME, None, 0, None, 0, Some(&mut returned), None);
            let _ = DeviceIoControl(handle, FSCTL_DISMOUNT_VOLUME, None, 0, None, 0, Some(&mut returned), None);
            let pmr = PREVENT_MEDIA_REMOVAL {
                PreventMediaRemoval: BOOLEAN(0),
            };
            let _ = DeviceIoControl(
                handle,
                IOCTL_STORAGE_MEDIA_REMOVAL,
                Some(&pmr as *const PREVENT_MEDIA_REMOVAL as *const std::ffi::c_void),
                std::mem::size_of::<PREVENT_MEDIA_REMOVAL>() as u32,
                None,
                0,
                Some(&mut returned),
                None,
            );
            let ejected = DeviceIoControl(
                handle,
                IOCTL_STORAGE_EJECT_MEDIA,
                None,
                0,
                None,
                0,
                Some(&mut returned),
                None,
            )
            .is_ok();
            let _ = CloseHandle(handle);
            EjectDriveResult {
                ok: ejected,
                letter: format!("{ch}:"),
                message: Some(if ejected {
                    format!("已安全弹出 {ch}:，现在可以拔出设备")
                } else {
                    format!("弹出 {ch}: 失败，请确认没有文件正在占用")
                }),
            }
        }
    }

    pub fn fetch_website_favicon(url: &str) -> FaviconFetchResult {
        let Some((host, port, secure)) = parse_public_favicon_origin(url) else {
            return FaviconFetchResult { ok: false, data_url: None };
        };
        unsafe {
            let ua = HSTRING::from("Lume-Dock-Favicon/1.0");
            let mut session = WinHttpOpen(
                PCWSTR(ua.as_ptr()),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                None,
                None,
                0,
            );
            if session.is_null() {
                session = WinHttpOpen(
                    PCWSTR(ua.as_ptr()),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    None,
                    None,
                    0,
                );
            }
            if session.is_null() {
                return FaviconFetchResult { ok: false, data_url: None };
            }
            let _ = WinHttpSetTimeouts(session, 2500, 2500, 3000, 3500);
            let host_w = HSTRING::from(host);
            let conn = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), port, 0);
            if conn.is_null() {
                let _ = WinHttpCloseHandle(session);
                return FaviconFetchResult { ok: false, data_url: None };
            }
            let verb = HSTRING::from("GET");
            let path_w = HSTRING::from("/favicon.ico");
            let flags = if secure { WINHTTP_FLAG_SECURE } else { Default::default() };
            let req = WinHttpOpenRequest(
                conn,
                PCWSTR(verb.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                None,
                None,
                std::ptr::null(),
                flags,
            );
            let mut bytes = Vec::new();
            if !req.is_null() {
                let sent = WinHttpSendRequest(req, None, None, 0, 0, 0);
                if sent.is_ok() && WinHttpReceiveResponse(req, std::ptr::null_mut()).is_ok() {
                    let mut status: u32 = 0;
                    let mut slen = std::mem::size_of::<u32>() as u32;
                    let _ = WinHttpQueryHeaders(
                        req,
                        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                        PCWSTR::null(),
                        Some(&mut status as *mut u32 as *mut std::ffi::c_void),
                        &mut slen,
                        std::ptr::null_mut(),
                    );
                    if status == 200 {
                        loop {
                            let mut avail = 0u32;
                            if WinHttpQueryDataAvailable(req, &mut avail).is_err() || avail == 0 {
                                break;
                            }
                            let to_read = (avail as usize).min(16_384);
                            let mut chunk = vec![0u8; to_read];
                            let mut read = 0u32;
                            if WinHttpReadData(
                                req,
                                chunk.as_mut_ptr() as *mut std::ffi::c_void,
                                to_read as u32,
                                &mut read,
                            )
                            .is_err()
                                || read == 0
                            {
                                break;
                            }
                            bytes.extend_from_slice(&chunk[..read as usize]);
                            if bytes.len() >= 256 * 1024 {
                                break;
                            }
                        }
                    }
                }
                let _ = WinHttpCloseHandle(req);
            }
            let _ = WinHttpCloseHandle(conn);
            let _ = WinHttpCloseHandle(session);
            match encode_favicon_bytes_to_data_url(&bytes) {
                Some(data_url) => FaviconFetchResult {
                    ok: true,
                    data_url: Some(data_url),
                },
                None => FaviconFetchResult { ok: false, data_url: None },
            }
        }
    }

    fn winhttp_https_get_json(host: &str, path: &str, max_bytes: usize) -> Option<String> {
        unsafe {
            let ua = HSTRING::from("Lume-Dock-Weather/1.0");
            let mut session = WinHttpOpen(
                PCWSTR(ua.as_ptr()),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                None,
                None,
                0,
            );
            if session.is_null() {
                session = WinHttpOpen(
                    PCWSTR(ua.as_ptr()),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    None,
                    None,
                    0,
                );
            }
            if session.is_null() {
                return None;
            }
            let _ = WinHttpSetTimeouts(session, 4500, 4500, 5000, 6000);
            let host_w = HSTRING::from(host);
            let conn = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), 443, 0);
            if conn.is_null() {
                let _ = WinHttpCloseHandle(session);
                return None;
            }
            let verb = HSTRING::from("GET");
            let path_w = HSTRING::from(path);
            let req = WinHttpOpenRequest(
                conn,
                PCWSTR(verb.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                None,
                None,
                std::ptr::null(),
                WINHTTP_FLAG_SECURE,
            );
            let mut bytes = Vec::new();
            let mut ok_200 = false;
            if !req.is_null() {
                let sent = WinHttpSendRequest(req, None, None, 0, 0, 0);
                if sent.is_ok() && WinHttpReceiveResponse(req, std::ptr::null_mut()).is_ok() {
                    let mut status: u32 = 0;
                    let mut slen = std::mem::size_of::<u32>() as u32;
                    let _ = WinHttpQueryHeaders(
                        req,
                        WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                        PCWSTR::null(),
                        Some(&mut status as *mut u32 as *mut std::ffi::c_void),
                        &mut slen,
                        std::ptr::null_mut(),
                    );
                    if status == 200 {
                        ok_200 = true;
                        loop {
                            let mut avail = 0u32;
                            if WinHttpQueryDataAvailable(req, &mut avail).is_err() || avail == 0 {
                                break;
                            }
                            let to_read = (avail as usize).min(16_384);
                            let mut chunk = vec![0u8; to_read];
                            let mut read = 0u32;
                            if WinHttpReadData(
                                req,
                                chunk.as_mut_ptr() as *mut std::ffi::c_void,
                                to_read as u32,
                                &mut read,
                            )
                            .is_err()
                                || read == 0
                            {
                                break;
                            }
                            bytes.extend_from_slice(&chunk[..read as usize]);
                            if bytes.len() >= max_bytes {
                                break;
                            }
                        }
                    }
                }
                let _ = WinHttpCloseHandle(req);
            }
            let _ = WinHttpCloseHandle(conn);
            let _ = WinHttpCloseHandle(session);
            if ok_200 && !bytes.is_empty() {
                String::from_utf8(bytes).ok()
            } else {
                None
            }
        }
    }

    fn geo_cache() -> &'static std::sync::Mutex<std::collections::HashMap<String, (String, f64, f64)>> {
        static CACHE: std::sync::OnceLock<
            std::sync::Mutex<std::collections::HashMap<String, (String, f64, f64)>>,
        > = std::sync::OnceLock::new();
        CACHE.get_or_init(|| std::sync::Mutex::new(std::collections::HashMap::new()))
    }

    fn weather_error(city: &str, msg: &str) -> WeatherSnapshot {
        WeatherSnapshot {
            ok: false,
            city: city.trim().to_string(),
            temp_c: 0,
            feels_like_c: 0,
            temp_min_c: 0,
            temp_max_c: 0,
            humidity: 0,
            wind_kmh: 0,
            weather_code: 0,
            condition: String::new(),
            condition_en: String::new(),
            icon: "⛅".into(),
            updated_at: String::new(),
            message: Some(msg.to_string()),
        }
    }

    pub fn fetch_weather(city: &str) -> WeatherSnapshot {
        let trimmed = city.trim();
        if trimmed.is_empty() || trimmed.chars().count() > 48 {
            return weather_error(trimmed, "请先填写有效的城市名称");
        }
        let cache_key = trimmed.to_lowercase();
        let cached = geo_cache()
            .lock()
            .ok()
            .and_then(|g| g.get(&cache_key).cloned());
        let (resolved_name, lat, lon) = match cached {
            Some(c) => c,
            None => {
                let encoded = percent_encode_query(trimmed);
                let geo_path = format!(
                    "/v1/search?name={encoded}&count=1&language=zh&format=json"
                );
                let Some(geo_body) =
                    winhttp_https_get_json("geocoding-api.open-meteo.com", &geo_path, 32 * 1024)
                else {
                    return weather_error(trimmed, "天气查询连接失败，请检查网络或代理");
                };
                let Some(parsed) = parse_open_meteo_geocode(&geo_body) else {
                    return weather_error(trimmed, "未找到该城市，请尝试更标准的城市名（如 上海 / Beijing）");
                };
                if let Ok(mut g) = geo_cache().lock() {
                    if g.len() >= 32 {
                        g.clear();
                    }
                    g.insert(cache_key, parsed.clone());
                }
                parsed
            }
        };
        let forecast_path = format!(
            "/v1/forecast?latitude={lat:.4}&longitude={lon:.4}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1"
        );
        let Some(body) = winhttp_https_get_json("api.open-meteo.com", &forecast_path, 32 * 1024)
        else {
            return weather_error(&resolved_name, "获取实时天气失败，请稍后重试");
        };
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs().to_string())
            .unwrap_or_default();
        parse_open_meteo_forecast(&resolved_name, &body, &ts)
            .unwrap_or_else(|| weather_error(&resolved_name, "天气数据解析异常"))
    }

    pub fn schedule_system_shutdown(minutes: Option<u32>) -> ScheduledShutdownResult {
        match minutes {
            Some(m) if m > 0 => {
                let mins = m.clamp(1, 1440);
                let secs = (mins as u64 * 60).to_string();
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/s", "/t", &secs])
                    .creation_flags(0x08000000)
                    .status();
                match res {
                    Ok(st) if st.success() => ScheduledShutdownResult {
                        ok: true,
                        active: true,
                        minutes: mins,
                        message: Some(format!("已预约 {mins} 分钟后自动关机（可随时取消）")),
                    },
                    _ => ScheduledShutdownResult {
                        ok: false,
                        active: false,
                        minutes: 0,
                        message: Some("预约定时关机失败（请先取消已有定时任务后重试）".into()),
                    },
                }
            }
            _ => {
                let res = std::process::Command::new("shutdown.exe")
                    .args(["/a"])
                    .creation_flags(0x08000000)
                    .status();
                match res {
                    Ok(st) if st.success() => ScheduledShutdownResult {
                        ok: true,
                        active: false,
                        minutes: 0,
                        message: Some("已取消定时关机计划".into()),
                    },
                    _ => ScheduledShutdownResult {
                        ok: true,
                        active: false,
                        minutes: 0,
                        message: Some("当前没有正在等待执行的定时关机".into()),
                    },
                }
            }
        }
    }

    pub fn fetch_community_themes() -> super::CommunityThemesResult {
        let Some(body) = winhttp_https_get_json(
            "api.github.com",
            "/repos/Mark-shuai/lume-dock-windows/issues/2/comments?per_page=30",
            256 * 1024,
        ) else {
            return super::CommunityThemesResult {
                ok: false,
                items: Vec::new(),
                message: Some("连接 GitHub 主题广场超时，已保留本地 12 套离线精选主题".into()),
            };
        };
        let items = super::parse_github_issue_community_themes(&body);
        super::CommunityThemesResult {
            ok: true,
            message: Some(format!("已从社区广场同步 {} 套玩家投稿主题", items.len())),
            items,
        }
    }

    pub fn fetch_online_lrclib(
        title: &str,
        artist: &str,
        duration_sec: Option<u64>,
    ) -> super::SyncedLyricsResult {
        let mut qs = format!("track_name={}", super::percent_encode_query(title));
        if !artist.trim().is_empty() {
            qs.push_str("&artist_name=");
            qs.push_str(&super::percent_encode_query(artist));
        }
        if let Some(dur) = duration_sec.filter(|&d| (10..=3600).contains(&d)) {
            qs.push_str(&format!("&duration={dur}"));
        }
        let path = format!("/api/get?{qs}");
        if let Some(body) = winhttp_https_get_json("lrclib.net", &path, 128 * 1024) {
            if let Some(res) = super::parse_lrclib_response(&body) {
                return res;
            }
        }
        let q_text = if artist.trim().is_empty() {
            title.to_string()
        } else {
            format!("{} {}", title, artist)
        };
        let spath = format!("/api/search?q={}", super::percent_encode_query(&q_text));
        if let Some(body) = winhttp_https_get_json("lrclib.net", &spath, 192 * 1024) {
            if let Some(res) = super::parse_lrclib_response(&body) {
                return res;
            }
        }
        super::SyncedLyricsResult {
            ok: false,
            synced_lyrics: None,
            plain_lyrics: None,
            source: "none".into(),
            message: Some("未在 LRCLIB 找到匹配的同步歌词".into()),
        }
    }

    pub fn list_audio_output_devices() -> super::AudioOutputDevicesResult {
        const PKEY_DEVICE_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0),
            pid: 14,
        };
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let result = (|| -> Option<super::AudioOutputDevicesResult> {
                let enumerator: IMMDeviceEnumerator =
                    CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
                let default_id = enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .ok()
                    .and_then(|d| {
                        let pw = d.GetId().ok()?;
                        let s = pw.to_string().ok();
                        CoTaskMemFree(Some(pw.0 as *const core::ffi::c_void));
                        s
                    })
                    .unwrap_or_default();
                let collection = enumerator
                    .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
                    .ok()?;
                let count = collection.GetCount().unwrap_or(0).min(24);
                let mut raw_list = Vec::with_capacity(count as usize);
                for i in 0..count {
                    let Ok(dev) = collection.Item(i) else { continue };
                    let Ok(pw) = dev.GetId() else { continue };
                    let id = pw.to_string().unwrap_or_default();
                    CoTaskMemFree(Some(pw.0 as *const core::ffi::c_void));
                    if id.trim().is_empty() {
                        continue;
                    }
                    let friendly = dev
                        .OpenPropertyStore(STGM_READ)
                        .ok()
                        .and_then(|store| store.GetValue(&PKEY_DEVICE_FRIENDLY_NAME).ok())
                        .map(|pv| pv.to_string())
                        .unwrap_or_default();
                    let name = if friendly.trim().is_empty() {
                        format!("音频输出设备 {}", i + 1)
                    } else {
                        friendly.trim().to_string()
                    };
                    let active = !default_id.is_empty() && id.eq_ignore_ascii_case(&default_id);
                    raw_list.push((id, name, active));
                }
                Some(super::AudioOutputDevicesResult {
                    supported: true,
                    devices: super::normalize_audio_output_devices(raw_list),
                })
            })();
            if com_ok {
                CoUninitialize();
            }
            result.unwrap_or(super::AudioOutputDevicesResult {
                supported: false,
                devices: Vec::new(),
            })
        }
    }

    pub fn set_default_audio_output_device(device_id: &str) -> SystemActionResult {
        const CLSID_POLICY_CONFIG: GUID =
            GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
        const IID_IPOLICY_CONFIG: GUID =
            GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

        #[repr(C)]
        struct PolicyConfigVtbl {
            base: IUnknown_Vtbl,
            _pad: [*const core::ffi::c_void; 10],
            set_default_endpoint: unsafe extern "system" fn(
                this: *mut core::ffi::c_void,
                wsz_device_id: PCWSTR,
                role: ERole,
            ) -> HRESULT,
        }

        let clean_id = device_id.trim();
        if clean_id.is_empty() || clean_id.len() > 260 || clean_id.chars().any(|c| c.is_control()) {
            return SystemActionResult {
                ok: false,
                message: Some("无效的音频设备 ID".into()),
            };
        }
        unsafe {
            let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
            let switched = (|| -> bool {
                let Ok(unk): windows::core::Result<IUnknown> =
                    CoCreateInstance(&CLSID_POLICY_CONFIG, None, CLSCTX_ALL)
                else {
                    return false;
                };
                let mut raw_pc: *mut core::ffi::c_void = core::ptr::null_mut();
                let qi = (unk.vtable().QueryInterface)(
                    unk.as_raw(),
                    &IID_IPOLICY_CONFIG,
                    &mut raw_pc,
                );
                if qi.is_err() || raw_pc.is_null() {
                    return false;
                }
                let vtbl = *(raw_pc as *const *const PolicyConfigVtbl);
                let wid = wide_nul(clean_id);
                let p = PCWSTR(wid.as_ptr());
                let hr1 = ((*vtbl).set_default_endpoint)(raw_pc, p, eConsole);
                let _ = ((*vtbl).set_default_endpoint)(raw_pc, p, eMultimedia);
                let _ = ((*vtbl).set_default_endpoint)(raw_pc, p, eCommunications);
                ((*vtbl).base.Release)(raw_pc);
                hr1.is_ok()
            })();
            if com_ok {
                CoUninitialize();
            }
            if switched {
                SystemActionResult {
                    ok: true,
                    message: Some("已切换默认音频输出设备".into()),
                }
            } else {
                SystemActionResult {
                    ok: false,
                    message: Some("切换音频输出设备失败，请确认设备已连接".into()),
                }
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommunityThemeEntry {
    pub id: String,
    pub name: String,
    pub author: String,
    pub code: String,
    pub tags: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommunityThemesResult {
    pub ok: bool,
    pub items: Vec<CommunityThemeEntry>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn extract_lume1_code(body: &str) -> Option<String> {
    let bytes = body.as_bytes();
    let needle = b"LUME1:";
    let mut i = 0usize;
    while i + needle.len() < bytes.len() {
        if &bytes[i..i + needle.len()] == needle {
            let start = i;
            let mut end = i + needle.len();
            while end < bytes.len() {
                let b = bytes[end];
                if b.is_ascii_alphanumeric() || b == b'-' || b == b'_' || b == b'+' || b == b'/' || b == b'=' {
                    end += 1;
                } else {
                    break;
                }
            }
            let token_len = end - (start + needle.len());
            if (16..=1600).contains(&token_len) {
                return Some(body[start..end].to_string());
            }
            i = end;
        } else {
            i += 1;
        }
    }
    None
}

pub fn parse_github_issue_community_themes(raw_json: &str) -> Vec<CommunityThemeEntry> {
    let Ok(serde_json::Value::Array(comments)) = serde_json::from_str::<serde_json::Value>(raw_json) else {
        return Vec::new();
    };
    let mut seen_codes = std::collections::HashSet::new();
    let mut out = Vec::new();
    for (idx, c) in comments.iter().enumerate() {
        let Some(body) = c.get("body").and_then(|v| v.as_str()) else { continue };
        let Some(code) = extract_lume1_code(body) else { continue };
        if !seen_codes.insert(code.clone()) {
            continue;
        }
        let author = c
            .get("user")
            .and_then(|u| u.get("login"))
            .and_then(|v| v.as_str())
            .map(|s| s.trim().chars().take(32).collect::<String>())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Community".into());
        let first_title = body
            .lines()
            .map(|l| l.trim().trim_start_matches('#').trim_start_matches(['*', '-', '>']).trim())
            .find(|l| !l.is_empty() && !l.starts_with("```") && !l.contains("LUME1:") && !l.starts_with("!["))
            .map(|s| s.chars().take(28).collect::<String>())
            .unwrap_or_else(|| format!("@{author} 的桌搭"));
        let url = c
            .get("html_url")
            .and_then(|v| v.as_str())
            .filter(|u| u.starts_with("https://github.com/"))
            .map(|s| s.to_string());
        out.push(CommunityThemeEntry {
            id: format!("community-{}", idx + 1),
            name: first_title,
            author: format!("@{author}"),
            code,
            tags: vec!["社区投稿".into(), "LUME1".into()],
            url,
        });
        if out.len() >= 24 {
            break;
        }
    }
    out
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncedLyricsResult {
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub synced_lyrics: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plain_lyrics: Option<String>,
    pub source: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

fn sanitize_lrc_match_key(raw: &str) -> String {
    raw.chars()
        .filter(|c| !c.is_whitespace() && !matches!(c, '-' | '_' | '·' | '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
        .flat_map(|c| c.to_lowercase())
        .collect()
}

pub fn read_local_lrc_file(dir_path: &str, title: &str, artist: &str) -> Option<String> {
    let dir = std::path::Path::new(dir_path.trim());
    if !dir.is_dir() {
        return None;
    }
    let title_key = sanitize_lrc_match_key(title);
    if title_key.is_empty() {
        return None;
    }
    let artist_key = sanitize_lrc_match_key(artist);
    let mut best_path: Option<(i32, std::path::PathBuf)> = None;
    let Ok(entries) = std::fs::read_dir(dir) else {
        return None;
    };
    for entry in entries.flatten().take(400) {
        let path = entry.path();
        let is_lrc = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("lrc"))
            .unwrap_or(false);
        if !is_lrc {
            continue;
        }
        let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
        let stem_key = sanitize_lrc_match_key(stem);
        if stem_key.is_empty() || !stem_key.contains(&title_key) {
            continue;
        }
        let mut score = if stem_key == title_key { 100 } else { 60 };
        if !artist_key.is_empty() && stem_key.contains(&artist_key) {
            score += 50;
        }
        if best_path.as_ref().map(|(s, _)| score > *s).unwrap_or(true) {
            best_path = Some((score, path));
        }
    }
    let (_, path) = best_path?;
    let meta = std::fs::metadata(&path).ok()?;
    if meta.len() == 0 || meta.len() > 196 * 1024 {
        return None;
    }
    let bytes = std::fs::read(&path).ok()?;
    let text = if bytes.starts_with(&[0xFF, 0xFE]) && bytes.len() >= 4 {
        let u16s: Vec<u16> = bytes[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .collect();
        String::from_utf16_lossy(&u16s)
    } else {
        String::from_utf8_lossy(&bytes)
            .trim_start_matches('\u{feff}')
            .to_string()
    };
    let trimmed = text.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.chars().take(24_000).collect())
    }
}

pub fn parse_lrclib_response(raw_json: &str) -> Option<SyncedLyricsResult> {
    let val: serde_json::Value = serde_json::from_str(raw_json).ok()?;
    let pick_item = |obj: &serde_json::Value| -> Option<SyncedLyricsResult> {
        let synced = obj
            .get("syncedLyrics")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| s.contains('[') && s.len() >= 12)
            .map(|s| s.chars().take(24_000).collect::<String>());
        let plain = obj
            .get("plainLyrics")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| s.len() >= 8)
            .map(|s| s.chars().take(16_000).collect::<String>());
        if synced.is_none() && plain.is_none() {
            return None;
        }
        Some(SyncedLyricsResult {
            ok: true,
            synced_lyrics: synced,
            plain_lyrics: plain,
            source: "lrclib".into(),
            message: None,
        })
    };
    if let Some(arr) = val.as_array() {
        for item in arr.iter().take(8) {
            if let Some(res) = pick_item(item) {
                if res.synced_lyrics.is_some() {
                    return Some(res);
                }
            }
        }
        for item in arr.iter().take(8) {
            if let Some(res) = pick_item(item) {
                return Some(res);
            }
        }
        None
    } else {
        pick_item(&val)
    }
}

pub fn fetch_synced_lyrics(
    title: &str,
    artist: &str,
    duration_sec: Option<u64>,
    local_dir: Option<&str>,
    allow_online: bool,
) -> SyncedLyricsResult {
    let clean_t = title.trim();
    if clean_t.is_empty() {
        return SyncedLyricsResult {
            ok: false,
            synced_lyrics: None,
            plain_lyrics: None,
            source: "none".into(),
            message: Some("缺少曲目标题".into()),
        };
    }
    if let Some(dir) = local_dir.filter(|d| !d.trim().is_empty()) {
        if let Some(lrc) = read_local_lrc_file(dir, clean_t, artist) {
            return SyncedLyricsResult {
                ok: true,
                synced_lyrics: Some(lrc),
                plain_lyrics: None,
                source: "local".into(),
                message: None,
            };
        }
    }
    if !allow_online {
        return SyncedLyricsResult {
            ok: false,
            synced_lyrics: None,
            plain_lyrics: None,
            source: "none".into(),
            message: Some("未命中本地 .lrc，且在线按需拉取歌词未开启".into()),
        };
    }
    #[cfg(windows)]
    {
        platform::fetch_online_lrclib(clean_t, artist, duration_sec)
    }
    #[cfg(not(windows))]
    {
        let _ = (artist, duration_sec);
        SyncedLyricsResult {
            ok: false,
            synced_lyrics: None,
            plain_lyrics: None,
            source: "none".into(),
            message: Some("在线歌词拉取仅在 Windows 客户端可用".into()),
        }
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub active: bool,
    pub kind: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevicesResult {
    pub supported: bool,
    pub devices: Vec<AudioOutputDevice>,
}

pub fn classify_audio_device_kind(name: &str) -> &'static str {
    let low = name.to_ascii_lowercase();
    if low.contains("headphone")
        || low.contains("headset")
        || low.contains("earphone")
        || low.contains("airpod")
        || low.contains("buds")
        || low.contains("蓝牙")
        || name.contains("耳机")
        || name.contains("耳麦")
    {
        "headphones"
    } else if low.contains("hdmi")
        || low.contains("displayport")
        || low.contains("monitor")
        || name.contains("显示器")
    {
        "monitor"
    } else {
        "speaker"
    }
}

pub fn normalize_audio_output_devices(
    raw: Vec<(String, String, bool)>,
) -> Vec<AudioOutputDevice> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::new();
    for (id, name, active) in raw {
        let cid = id.trim().to_string();
        let cname: String = name.chars().filter(|c| !c.is_control()).collect::<String>().trim().chars().take(96).collect();
        if cid.is_empty() || cname.is_empty() || !seen.insert(cid.to_ascii_lowercase()) {
            continue;
        }
        let kind = classify_audio_device_kind(&cname).to_string();
        out.push(AudioOutputDevice {
            id: cid,
            name: cname,
            active,
            kind,
        });
    }
    out.sort_by(|a, b| b.active.cmp(&a.active).then_with(|| a.name.cmp(&b.name)));
    out.truncate(16);
    out
}

#[cfg(windows)]
pub use platform::{
    current_wallpaper_signature, eject_removable_drive, extract_wallpaper_accent,
    fetch_community_themes, fetch_weather, fetch_website_favicon, get_audio_peak_meter,
    get_desktop_icons_visible, get_display_brightness, get_power_plan, get_system_theme,
    get_system_volume, list_audio_output_devices, list_audio_sessions, list_removable_drives,
    run_system_action, sample_cursor_pixel, schedule_system_shutdown, set_app_audio_volume,
    set_default_audio_output_device, set_desktop_dblclick_toggle_enabled,
    set_desktop_icons_visible, set_display_brightness, set_power_plan, set_system_theme,
    set_system_volume, stop_desktop_dblclick_hook,
};

#[cfg(not(windows))]
pub fn fetch_community_themes() -> CommunityThemesResult {
    CommunityThemesResult {
        ok: false,
        items: Vec::new(),
        message: Some("社区主题在线拉取仅在 Windows 客户端可用".into()),
    }
}

#[cfg(not(windows))]
pub fn get_audio_peak_meter() -> AudioMeterSnapshot {
    AudioMeterSnapshot {
        supported: false,
        peak: 0.0,
        bars: [18, 22, 20, 16],
    }
}

#[cfg(not(windows))]
pub fn get_power_plan() -> PowerPlanState {
    PowerPlanState {
        supported: false,
        active_id: "balanced".into(),
        active_name: "平衡模式".into(),
        message: None,
    }
}

#[cfg(not(windows))]
pub fn set_power_plan(plan: &str) -> PowerPlanState {
    let norm = normalize_power_plan_id(plan).unwrap_or("balanced");
    PowerPlanState {
        supported: false,
        active_id: norm.into(),
        active_name: match norm {
            "high" => "高性能",
            "saver" => "节能模式",
            _ => "平衡模式",
        }
        .into(),
        message: Some("电源计划切换仅支持 Windows".into()),
    }
}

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

#[cfg(not(windows))]
pub fn get_desktop_icons_visible() -> Option<bool> {
    None
}

#[cfg(not(windows))]
pub fn set_desktop_icons_visible(_visible: bool, _from_presentation: bool) -> SystemActionResult {
    SystemActionResult {
        ok: false,
        message: Some("桌面图标显隐仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn set_desktop_dblclick_toggle_enabled(_app: &tauri::AppHandle, _enabled: bool) -> bool {
    false
}

#[cfg(not(windows))]
pub fn stop_desktop_dblclick_hook() {}

#[cfg(not(windows))]
pub fn run_system_action(action_id: &str) -> SystemActionResult {
    let valid = matches!(
        action_id,
        "lock"
            | "screenshot"
            | "show-desktop"
            | "toggle-desktop-icons"
            | "task-view"
            | "toggle-mute"
            | "sleep"
            | "shutdown"
            | "restart"
            | "sign-out"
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

#[cfg(not(windows))]
pub fn sample_cursor_pixel() -> CursorPixelSample {
    CursorPixelSample {
        supported: false,
        hex: "#0A84FF".into(),
        r: 10,
        g: 132,
        b: 255,
        x: 0,
        y: 0,
        left_down: false,
        right_down: false,
        esc_down: false,
    }
}

#[cfg(not(windows))]
pub fn get_display_brightness() -> DisplayBrightnessState {
    DisplayBrightnessState {
        supported: false,
        percent: 70,
        monitor_count: 0,
    }
}

#[cfg(not(windows))]
pub fn set_display_brightness(percent: u8) -> DisplayBrightnessState {
    DisplayBrightnessState {
        supported: false,
        percent: percent.min(100),
        monitor_count: 0,
    }
}

#[cfg(not(windows))]
pub fn schedule_system_shutdown(minutes: Option<u32>) -> ScheduledShutdownResult {
    let mins = minutes.unwrap_or(0);
    ScheduledShutdownResult {
        ok: false,
        active: false,
        minutes: mins,
        message: Some("定时关机仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn list_audio_sessions() -> AudioSessionsResult {
    AudioSessionsResult {
        supported: false,
        sessions: Vec::new(),
    }
}

#[cfg(not(windows))]
pub fn set_app_audio_volume(
    _target_pid: u32,
    _percent: Option<u8>,
    _muted: Option<bool>,
) -> AudioSessionsResult {
    AudioSessionsResult {
        supported: false,
        sessions: Vec::new(),
    }
}

#[cfg(not(windows))]
pub fn list_audio_output_devices() -> AudioOutputDevicesResult {
    AudioOutputDevicesResult {
        supported: false,
        devices: Vec::new(),
    }
}

#[cfg(not(windows))]
pub fn set_default_audio_output_device(_device_id: &str) -> SystemActionResult {
    SystemActionResult {
        ok: false,
        message: Some("切换音频输出设备仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn list_removable_drives() -> RemovableDrivesResult {
    RemovableDrivesResult {
        supported: false,
        drives: Vec::new(),
    }
}

#[cfg(not(windows))]
pub fn eject_removable_drive(letter: &str) -> EjectDriveResult {
    EjectDriveResult {
        ok: false,
        letter: letter.to_string(),
        message: Some("安全弹出磁盘仅支持 Windows".into()),
    }
}

#[cfg(not(windows))]
pub fn fetch_website_favicon(_url: &str) -> FaviconFetchResult {
    FaviconFetchResult {
        ok: false,
        data_url: None,
    }
}

#[cfg(not(windows))]
pub fn fetch_weather(city: &str) -> WeatherSnapshot {
    WeatherSnapshot {
        ok: false,
        city: city.trim().to_string(),
        temp_c: 0,
        feels_like_c: 0,
        temp_min_c: 0,
        temp_max_c: 0,
        humidity: 0,
        wind_kmh: 0,
        weather_code: 0,
        condition: String::new(),
        condition_en: String::new(),
        icon: "⛅".into(),
        updated_at: String::new(),
        message: Some("实时天气仅支持 Windows 桌面端按需查询".into()),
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

    #[test]
    fn colorref_decodes_bgr_order_and_keep_awake_toggles_cleanly() {
        // Win32 COLORREF 0x00BBGGRR for R=0x30, G=0xB0, B=0xC7
        let (r, g, b, hex) = colorref_to_rgb_hex(0x00C7_B030);
        assert_eq!((r, g, b), (0x30, 0xB0, 0xC7));
        assert_eq!(hex, "#30B0C7");

        let on = set_keep_awake(true, 30);
        assert!(on.active);
        assert_eq!(on.minutes, 30);
        assert!(on.remaining_sec > 1700 && on.remaining_sec <= 1800);

        let off = set_keep_awake(false, 0);
        assert!(!off.active);
        assert_eq!(off.remaining_sec, 0);
    }

    #[test]
    fn display_brightness_percent_mapping_handles_custom_hardware_ranges() {
        assert_eq!(brightness_raw_to_percent(50, 0, 100), 50);
        assert_eq!(brightness_raw_to_percent(60, 20, 100), 50);
        assert_eq!(brightness_raw_to_percent(150, 0, 100), 100);
        assert_eq!(brightness_percent_to_raw(50, 20, 100), 60);
        assert_eq!(brightness_percent_to_raw(0, 10, 90), 10);
        assert_eq!(brightness_percent_to_raw(100, 10, 90), 90);
        assert_eq!(extract_display_brightness_percent(1, 80, 40), 80);
        assert_eq!(extract_display_brightness_percent(2, 80, 40), 40);
        assert_eq!(extract_display_brightness_percent(3, 65, 95), 95);
    }

    #[test]
    fn audio_session_naming_and_merging_prioritizes_active_sessions() {
        assert_eq!(friendly_audio_app_name("@%SystemRoot%\\System32\\AudioSrv.Dll,-202", "cloudmusic.exe"), "网易云音乐");
        assert_eq!(friendly_audio_app_name("Custom Player", "foo.exe"), "Custom Player");
        assert_eq!(friendly_audio_app_name("", "myplayer.exe"), "Myplayer");

        let merged = merge_audio_sessions(vec![
            AudioSessionItem { pid: 101, name: "Edge".into(), exe_name: "msedge.exe".into(), percent: 40, muted: false, active: false },
            AudioSessionItem { pid: 101, name: "Edge".into(), exe_name: "msedge.exe".into(), percent: 75, muted: false, active: true },
            AudioSessionItem { pid: 202, name: "网易云音乐".into(), exe_name: "cloudmusic.exe".into(), percent: 55, muted: true, active: false },
            AudioSessionItem { pid: 0, name: "Invalid".into(), exe_name: "".into(), percent: 100, muted: false, active: true },
        ]);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].pid, 101);
        assert!(merged[0].active);
        assert_eq!(merged[0].percent, 75);
        assert_eq!(merged[1].pid, 202);
    }

    #[test]
    fn removable_drive_normalization_and_usage_formatting_stay_safe() {
        assert_eq!(normalize_drive_letter("e"), Some('E'));
        assert_eq!(normalize_drive_letter("F:\\"), Some('F'));
        assert_eq!(normalize_drive_letter("A:"), None);
        assert_eq!(normalize_drive_letter("C:\\Windows"), None);
        assert_eq!(format_drive_usage(12 * 1024 * 1024 * 1024, 64 * 1024 * 1024 * 1024), "可用 12.0 / 64.0 GB");
        assert_eq!(format_drive_usage(256 * 1024 * 1024, 512 * 1024 * 1024), "可用 256 / 512 MB");
    }

    #[test]
    fn favicon_origin_validator_blocks_local_ssrf_and_encodes_png_bytes() {
        assert_eq!(parse_public_favicon_origin("https://github.com/Mark-shuai"), Some(("github.com".into(), 443, true)));
        assert_eq!(parse_public_favicon_origin("http://example.com:8080/a"), Some(("example.com".into(), 8080, false)));
        assert_eq!(parse_public_favicon_origin("http://localhost:3000"), None);
        assert_eq!(parse_public_favicon_origin("http://127.0.0.1/test"), None);
        assert_eq!(parse_public_favicon_origin("http://192.168.1.1/"), None);
        assert_eq!(parse_public_favicon_origin("javascript:alert(1)"), None);

        let img = image::RgbaImage::from_pixel(16, 16, image::Rgba([10, 132, 255, 255]));
        let mut raw = Vec::new();
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::io::Cursor::new(&mut raw), image::ImageFormat::Png)
            .unwrap();
        let data_url = encode_favicon_bytes_to_data_url(&raw).unwrap();
        assert!(data_url.starts_with("data:image/png;base64,"));
    }

    #[test]
    fn weather_query_encoder_wmo_map_and_open_meteo_parser_work_accurately() {
        assert_eq!(percent_encode_query("上海"), "%E4%B8%8A%E6%B5%B7");
        assert_eq!(percent_encode_query("New York"), "New%20York");
        assert_eq!(wmo_weather_info(0), ("晴", "Clear", "☀"));
        assert_eq!(wmo_weather_info(63), ("雨", "Rain", "🌧"));
        assert_eq!(wmo_weather_info(95), ("雷阵雨", "Thunderstorm", "⛈"));

        let geo_json = r#"{"results":[{"name":"上海市","latitude":31.2222,"longitude":121.4581}]}"#;
        let (city, lat, lon) = parse_open_meteo_geocode(geo_json).unwrap();
        assert_eq!(city, "上海市");
        assert!((lat - 31.2222).abs() < 1e-4 && (lon - 121.4581).abs() < 1e-4);

        let forecast_json = r#"{
            "current":{"temperature_2m":22.6,"apparent_temperature":23.4,"relative_humidity_2m":64,"weather_code":2,"wind_speed_10m":11.7},
            "daily":{"temperature_2m_max":[26.3],"temperature_2m_min":[17.8]}
        }"#;
        let snap = parse_open_meteo_forecast(&city, forecast_json, "1734420000").unwrap();
        assert!(snap.ok);
        assert_eq!(snap.city, "上海市");
        assert_eq!(snap.temp_c, 23);
        assert_eq!(snap.feels_like_c, 23);
        assert_eq!(snap.temp_max_c, 26);
        assert_eq!(snap.temp_min_c, 18);
        assert_eq!(snap.humidity, 64);
        assert_eq!(snap.wind_kmh, 12);
        assert_eq!(snap.condition, "多云");
        assert_eq!(snap.icon, "⛅");
    }

    #[test]
    fn pack_files_to_zip_and_scan_icon_pack_zip_roundtrip() {
        let dir = std::env::temp_dir().join(format!("lume_zip_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let png_path = dir.join("vscode.png");
        let img = image::RgbaImage::from_pixel(32, 32, image::Rgba([10, 132, 255, 255]));
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::fs::File::create(&png_path).unwrap(), image::ImageFormat::Png)
            .unwrap();
        let packed = pack_files_to_zip(&[png_path.to_string_lossy().to_string()], &dir);
        assert!(packed.ok);
        assert_eq!(packed.count, 1);
        let zip_path = std::path::PathBuf::from(packed.zip_path.unwrap());
        let res = scan_icon_pack_zip(
            &zip_path,
            &[IconPackTarget {
                id: "item-code".into(),
                name: "Visual Studio Code".into(),
                target: "C:\\Apps\\Code.exe".into(),
            }],
        );
        assert!(res.ok);
        assert_eq!(res.scanned, 1);
        assert_eq!(res.matched.len(), 1);
        assert_eq!(res.matched[0].id, "item-code");
        assert!(res.matched[0].icon_data_url.starts_with("data:image/png;base64,"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn audio_meter_bars_and_lume_pack_bundle_roundtrip_work() {
        let quiet = derive_eq_bars(0.0, 0.0, 0.0, 0);
        assert!(quiet.iter().all(|&b| b <= 25));
        let loud = derive_eq_bars(0.92, 0.85, 0.95, 3);
        assert!(loud.iter().all(|&b| b >= 65 && b <= 100));
        assert_eq!(normalize_power_plan_id("高性能"), Some("high"));
        assert_eq!(normalize_power_plan_id("saver"), Some("saver"));
        assert_eq!(normalize_power_plan_id("unknown"), None);

        let payload = LumePackExportPayload {
            name: "夜空玻璃桌搭".into(),
            author: "LumeQA".into(),
            theme_settings: serde_json::json!({ "theme": "dark", "glassStyle": "liquid", "topBarStyle": "floating" }),
            backdrop_data_url: "data:image/png;base64,iVBORw0KGgo=".into(),
            click_sound_data_url: "data:audio/wav;base64,UklGRg==".into(),
            hover_sound_data_url: "javascript:alert(1)".into(),
            custom_icons: vec![LumePackIconRecord {
                keys: vec!["item:browser".into()],
                icon: "data:image/png;base64,iVBORw0KGgo=".into(),
            }],
        };
        let bytes = build_lume_pack_bytes(&payload).unwrap();
        let parsed = parse_lume_pack_bytes(&bytes);
        assert!(parsed.ok);
        assert_eq!(parsed.name.as_deref(), Some("夜空玻璃桌搭"));
        assert_eq!(parsed.author.as_deref(), Some("LumeQA"));
        assert!(parsed.backdrop_data_url.as_deref().unwrap().starts_with("data:image/png;base64,"));
        assert!(parsed.click_sound_data_url.as_deref().unwrap().starts_with("data:audio/wav;base64,"));
        assert_eq!(parsed.hover_sound_data_url, None, "unsafe audio URI must be stripped");
        assert_eq!(parsed.custom_icons.len(), 1);
    }

    #[test]
    fn community_themes_parser_extracts_lume1_codes_and_skips_invalid_comments() {
        let json = serde_json::json!([
            {
                "user": { "login": "alice" },
                "body": "### 赛博冰蓝液态玻璃\n```\nLUME1:eyJ0aGVtZSI6ImRhcmsiLCJnbGFzc1N0eWxlIjoibGlxdWlkIn0\n```",
                "html_url": "https://github.com/Mark-shuai/lume-dock-windows/issues/2#issuecomment-1"
            },
            {
                "user": { "login": "bob" },
                "body": "这个软件真好用！没有贴主题码"
            },
            {
                "user": { "login": "dupe" },
                "body": "重复码 LUME1:eyJ0aGVtZSI6ImRhcmsiLCJnbGFzc1N0eWxlIjoibGlxdWlkIn0"
            }
        ])
        .to_string();
        let parsed = parse_github_issue_community_themes(&json);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].name, "赛博冰蓝液态玻璃");
        assert_eq!(parsed[0].author, "@alice");
        assert!(parsed[0].code.starts_with("LUME1:"));
    }

    #[test]
    fn synced_lyrics_reads_local_lrc_and_parses_lrclib_json() {
        let dir = std::env::temp_dir().join(format!("lume_lrc_test_{}", std::process::id()));
        let _ = std::fs::create_dir_all(&dir);
        let lrc_file = dir.join("周杰伦 - 夜曲.lrc");
        let _ = std::fs::write(&lrc_file, "[00:01.20]一群嗜血的蚂蚁\n[00:05.50]被腐肉所吸引\n");
        let local = fetch_synced_lyrics("夜曲", "周杰伦", Some(226), dir.to_str(), false);
        assert!(local.ok && local.source == "local");
        assert!(local.synced_lyrics.unwrap().contains("[00:01.20]"));
        let _ = std::fs::remove_dir_all(&dir);

        let arr_json = serde_json::json!([
            { "plainLyrics": "plain only" },
            { "syncedLyrics": "[00:10.00]Hello synced\n[00:15.25]Second line" }
        ])
        .to_string();
        let parsed = parse_lrclib_response(&arr_json).unwrap();
        assert!(parsed.ok && parsed.source == "lrclib");
        assert!(parsed.synced_lyrics.unwrap().contains("Hello synced"));
    }

    #[test]
    fn audio_output_devices_normalizer_deduplicates_classifies_and_prioritizes_active() {
        let list = normalize_audio_output_devices(vec![
            ("{id-2}".into(), "扬声器 (Realtek Audio)".into(), false),
            ("{id-1}".into(), "耳机 (Sony WH-1000XM5)".into(), true),
            ("{ID-1}".into(), "Duplicate".into(), false),
            ("{id-3}".into(), "LG UltraGear (NVIDIA HDMI)".into(), false),
        ]);
        assert_eq!(list.len(), 3);
        assert!(list[0].active && list[0].kind == "headphones");
        assert!(list.iter().any(|d| d.kind == "monitor"));
        assert!(list.iter().any(|d| d.kind == "speaker"));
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
    }

    #[test]
    fn desktop_icons_toggle_action_and_status_copy_stay_accurate() {
        assert_eq!(
            desktop_icons_toggle_message(Some(true), Some(false)),
            "已隐藏桌面图标，尽情欣赏壁纸"
        );
        assert_eq!(
            desktop_icons_toggle_message(Some(false), Some(true)),
            "已恢复显示桌面图标"
        );
        assert_eq!(
            desktop_icons_toggle_message(None, None),
            "已切换桌面图标显示状态"
        );
        #[cfg(not(windows))]
        {
            let res = run_system_action("toggle-desktop-icons");
            assert!(!res.ok);
            assert_eq!(
                res.message.as_deref(),
                Some("该系统快捷指令仅支持 Windows")
            );
        }
    }

    #[test]
    fn blank_desktop_double_click_state_rejects_drags_bounce_and_triple_clicks() {
        let mut st = DesktopBlankDoubleClickState::default();
        // Normal double-click within 450ms & 6px triggers once
        st.record_down(500, 400);
        assert_eq!(st.record_up(501, 401, 1000, 480, 8), None);
        st.record_down(502, 402);
        assert_eq!(st.record_up(503, 402, 1220, 480, 8), Some((503, 402)));
        // Immediate 3rd click within 350ms cooldown must NOT re-trigger
        st.record_down(503, 402);
        assert_eq!(st.record_up(503, 402, 1400, 480, 8), None);
        // Drag (>8px between down & up) must clear state and never trigger
        st.record_down(600, 600);
        assert_eq!(st.record_up(600, 600, 2000, 480, 8), None);
        st.record_down(600, 600);
        assert_eq!(st.record_up(640, 600, 2180, 480, 8), None);
        // Distant 2nd click (>max_dist_px) must NOT trigger
        st.record_down(100, 100);
        assert_eq!(st.record_up(100, 100, 3000, 480, 8), None);
        st.record_down(160, 100);
        assert_eq!(st.record_up(160, 100, 3180, 480, 8), None);
        // Too-slow 2nd click (>480ms) must NOT trigger
        st.record_down(200, 200);
        assert_eq!(st.record_up(200, 200, 4000, 480, 8), None);
        st.record_down(200, 200);
        assert_eq!(st.record_up(200, 200, 4600, 480, 8), None);
    }
}
