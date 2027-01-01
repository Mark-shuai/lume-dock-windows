//! Native Windows WinHTTP network helpers and cross-platform parsers (zero external HTTP crate):
//! - Website favicon fetcher with SSRF / private-IP guard and 96x96 PNG normalization.
//! - On-demand Open-Meteo geocoding & weather snapshot parser (with in-memory geocode cache).
//! - GitHub Issue #2 community LUME1 theme gallery fetcher & parser.
//! - Local `.lrc` scanner & on-demand LRCLIB synced-lyrics fetcher.

use serde::{Deserialize, Serialize};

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
                if b.is_ascii_alphanumeric()
                    || b == b'-'
                    || b == b'_'
                    || b == b'+'
                    || b == b'/'
                    || b == b'='
                {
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
    let Ok(serde_json::Value::Array(comments)) =
        serde_json::from_str::<serde_json::Value>(raw_json)
    else {
        return Vec::new();
    };
    let mut seen_codes = std::collections::HashSet::new();
    let mut out = Vec::new();
    for (idx, c) in comments.iter().enumerate() {
        let Some(body) = c.get("body").and_then(|v| v.as_str()) else {
            continue;
        };
        let Some(code) = extract_lume1_code(body) else {
            continue;
        };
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
            .map(|l| {
                l.trim()
                    .trim_start_matches('#')
                    .trim_start_matches(['*', '-', '>'])
                    .trim()
            })
            .find(|l| {
                !l.is_empty()
                    && !l.starts_with("```")
                    && !l.contains("LUME1:")
                    && !l.starts_with("![")
            })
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
        .filter(|c| {
            !c.is_whitespace()
                && !matches!(
                    c,
                    '-' | '_' | '·' | '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'
                )
        })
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

#[cfg(windows)]
mod platform {
    use super::{
        encode_favicon_bytes_to_data_url, parse_github_issue_community_themes,
        parse_lrclib_response, parse_open_meteo_forecast, parse_open_meteo_geocode,
        parse_public_favicon_origin, percent_encode_query, CommunityThemesResult,
        FaviconFetchResult, SyncedLyricsResult, WeatherSnapshot,
    };
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_STATUS_CODE,
    };

    pub fn fetch_website_favicon(url: &str) -> FaviconFetchResult {
        let Some((host, port, secure)) = parse_public_favicon_origin(url) else {
            return FaviconFetchResult {
                ok: false,
                data_url: None,
            };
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
                return FaviconFetchResult {
                    ok: false,
                    data_url: None,
                };
            }
            let _ = WinHttpSetTimeouts(session, 2500, 2500, 3000, 3500);
            let host_w = HSTRING::from(host);
            let conn = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), port, 0);
            if conn.is_null() {
                let _ = WinHttpCloseHandle(session);
                return FaviconFetchResult {
                    ok: false,
                    data_url: None,
                };
            }
            let verb = HSTRING::from("GET");
            let path_w = HSTRING::from("/favicon.ico");
            let flags = if secure {
                WINHTTP_FLAG_SECURE
            } else {
                Default::default()
            };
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
                None => FaviconFetchResult {
                    ok: false,
                    data_url: None,
                },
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

    fn geo_cache() -> &'static std::sync::Mutex<std::collections::HashMap<String, (String, f64, f64)>>
    {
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
                let geo_path =
                    format!("/v1/search?name={encoded}&count=1&language=zh&format=json");
                let Some(geo_body) =
                    winhttp_https_get_json("geocoding-api.open-meteo.com", &geo_path, 32 * 1024)
                else {
                    return weather_error(trimmed, "天气查询连接失败，请检查网络或代理");
                };
                let Some(parsed) = parse_open_meteo_geocode(&geo_body) else {
                    return weather_error(
                        trimmed,
                        "未找到该城市，请尝试更标准的城市名（如 上海 / Beijing）",
                    );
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

    pub fn fetch_community_themes() -> CommunityThemesResult {
        let Some(body) = winhttp_https_get_json(
            "api.github.com",
            "/repos/Mark-shuai/lume-dock-windows/issues/2/comments?per_page=30",
            256 * 1024,
        ) else {
            return CommunityThemesResult {
                ok: false,
                items: Vec::new(),
                message: Some("连接 GitHub 主题广场超时，已保留本地 12 套离线精选主题".into()),
            };
        };
        let items = parse_github_issue_community_themes(&body);
        CommunityThemesResult {
            ok: true,
            message: Some(format!("已从社区广场同步 {} 套玩家投稿主题", items.len())),
            items,
        }
    }

    pub fn fetch_online_lrclib(
        title: &str,
        artist: &str,
        duration_sec: Option<u64>,
    ) -> SyncedLyricsResult {
        let mut qs = format!("track_name={}", percent_encode_query(title));
        if !artist.trim().is_empty() {
            qs.push_str("&artist_name=");
            qs.push_str(&percent_encode_query(artist));
        }
        if let Some(dur) = duration_sec.filter(|&d| (10..=3600).contains(&d)) {
            qs.push_str(&format!("&duration={dur}"));
        }
        let path = format!("/api/get?{qs}");
        if let Some(body) = winhttp_https_get_json("lrclib.net", &path, 128 * 1024) {
            if let Some(res) = parse_lrclib_response(&body) {
                return res;
            }
        }
        let q_text = if artist.trim().is_empty() {
            title.to_string()
        } else {
            format!("{} {}", title, artist)
        };
        let spath = format!("/api/search?q={}", percent_encode_query(&q_text));
        if let Some(body) = winhttp_https_get_json("lrclib.net", &spath, 192 * 1024) {
            if let Some(res) = parse_lrclib_response(&body) {
                return res;
            }
        }
        SyncedLyricsResult {
            ok: false,
            synced_lyrics: None,
            plain_lyrics: None,
            source: "none".into(),
            message: Some("未在 LRCLIB 找到匹配的同步歌词".into()),
        }
    }
}

#[cfg(windows)]
pub use platform::{fetch_community_themes, fetch_weather, fetch_website_favicon};

#[cfg(not(windows))]
pub fn fetch_community_themes() -> CommunityThemesResult {
    CommunityThemesResult {
        ok: false,
        items: Vec::new(),
        message: Some("社区主题在线拉取仅在 Windows 客户端可用".into()),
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
    fn favicon_origin_validator_blocks_local_ssrf_and_encodes_png_bytes() {
        assert_eq!(
            parse_public_favicon_origin("https://github.com/Mark-shuai"),
            Some(("github.com".into(), 443, true))
        );
        assert_eq!(
            parse_public_favicon_origin("http://example.com:8080/a"),
            Some(("example.com".into(), 8080, false))
        );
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

        let geo_json =
            r#"{"results":[{"name":"上海市","latitude":31.2222,"longitude":121.4581}]}"#;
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
        let _ = std::fs::write(
            &lrc_file,
            "[00:01.20]一群嗜血的蚂蚁\n[00:05.50]被腐肉所吸引\n",
        );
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
}
