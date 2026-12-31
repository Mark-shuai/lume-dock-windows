//! Windows SMTC (System Media Transport Controls) session reader, artwork encoder, and media key controller.

use serde::Serialize;

use crate::win_shell::BasicResult;

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MediaState {
    pub available: bool,
    pub active: bool,
    pub title: String,
    pub artist: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
    pub position_ms: u64,
    pub duration_ms: u64,
    pub sampled_at_ms: u64,
}

impl Default for MediaState {
    fn default() -> Self {
        Self {
            available: false,
            active: false,
            title: String::new(),
            artist: String::new(),
            status: "Idle".into(),
            thumbnail: None,
            position_ms: 0,
            duration_ms: 0,
            sampled_at_ms: 0,
        }
    }
}

/// Converts a WinRT `Windows.Foundation.DateTime.UniversalTime` (100ns ticks since 1601-01-01)
/// into Unix epoch milliseconds when valid.
pub fn winrt_datetime_to_unix_ms(universal_time: i64) -> Option<u64> {
    const WINRT_TO_UNIX_100NS: i64 = 116_444_736_000_000_000;
    if universal_time <= WINRT_TO_UNIX_100NS {
        return None;
    }
    Some(((universal_time - WINRT_TO_UNIX_100NS) / 10_000) as u64)
}

/// Center-crops and scales raw album artwork bytes (PNG/JPEG/BMP) into a compact 96x96 PNG data URL
/// suitable for both the Dynamic Island HUD and the spinning vinyl Dock icon.
pub fn encode_media_thumbnail_png(bytes: &[u8]) -> Option<String> {
    use base64::Engine as _;
    use image::imageops::FilterType;
    use image::ImageFormat;
    use std::io::Cursor;

    if bytes.is_empty() || bytes.len() > 4 * 1024 * 1024 {
        return None;
    }
    let img = image::load_from_memory(bytes).ok()?;
    let (w, h) = (img.width(), img.height());
    if w == 0 || h == 0 || w > 4096 || h > 4096 {
        return None;
    }
    let side = w.min(h);
    let x = (w - side) / 2;
    let y = (h - side) / 2;
    let cropped = img.crop_imm(x, y, side, side);
    let resized = cropped.resize_exact(96, 96, FilterType::Triangle);
    let mut out = Cursor::new(Vec::new());
    resized.write_to(&mut out, ImageFormat::Png).ok()?;
    let raw = out.into_inner();
    if raw.len() > 64 * 1024 {
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(raw);
    Some(format!("data:image/png;base64,{b64}"))
}


#[cfg(windows)]
mod platform {
    use super::*;
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE, VK_MEDIA_PREV_TRACK,
    };

    fn read_smtc_session_state(
        session: &windows::Media::Control::GlobalSystemMediaTransportControlsSession,
    ) -> MediaState {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionPlaybackStatus;
        let status = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|i| i.PlaybackStatus().ok())
            .map(|s| match s {
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing => "Playing",
                GlobalSystemMediaTransportControlsSessionPlaybackStatus::Paused => "Paused",
                _ => "Idle",
            })
            .unwrap_or("Idle")
            .to_string();
        if status != "Playing" && status != "Paused" {
            return MediaState {
                available: true,
                active: false,
                title: String::new(),
                artist: String::new(),
                status,
                thumbnail: None,
                position_ms: 0,
                duration_ms: 0,
                sampled_at_ms: 0,
            };
        }
        let (title, artist, thumbnail) = session
            .TryGetMediaPropertiesAsync()
            .ok()
            .and_then(|op| if wait_winrt_info(&op, 1000) { op.GetResults().ok() } else { None })
            .map(|props| {
                let t = props.Title().map(|s| s.to_string()).unwrap_or_default();
                let a = props.Artist().map(|s| s.to_string()).unwrap_or_default();
                let clean_t = crate::win_windows::clean_title(&t, 96);
                let clean_a = crate::win_windows::clean_title(&a, 64);
                let thumb = if !clean_t.is_empty() {
                    read_cached_smtc_thumbnail(&clean_t, &clean_a, &props)
                } else {
                    None
                };
                (clean_t, clean_a, thumb)
            })
            .unwrap_or((String::new(), String::new(), None));
        let (position_ms, duration_ms, last_updated_ms) = session
            .GetTimelineProperties()
            .ok()
            .map(|tl| {
                let pos = tl
                    .Position()
                    .map(|ts| (ts.Duration.max(0) / 10_000) as u64)
                    .unwrap_or(0);
                let end = tl
                    .EndTime()
                    .map(|ts| (ts.Duration.max(0) / 10_000) as u64)
                    .unwrap_or(0);
                let updated = tl
                    .LastUpdatedTime()
                    .ok()
                    .and_then(|dt| super::winrt_datetime_to_unix_ms(dt.UniversalTime));
                (pos, end, updated)
            })
            .unwrap_or((0, 0, None));
        let now_ms = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);
        let sampled_at_ms = if status == "Playing" {
            // Prefer exact SMTC LastUpdatedTime (stable across polls -> zero IPC spam + accurate
            // continuous lyric sync even for players that only report Position on start/seek).
            if let Some(ts) = last_updated_ms.filter(|&t| {
                now_ms == 0 || t.abs_diff(now_ms) <= 6 * 3_600_000
            }) {
                ts
            } else {
                // Fallback for legacy players that omit LastUpdatedTime: anchor once per (track, position)
                // so steady polls keep the exact same timestamp and never spam MediaState broadcasts.
                use std::sync::{Mutex, OnceLock};
                static FALLBACK_ANCHOR: OnceLock<Mutex<(String, u64, u64)>> = OnceLock::new();
                let anchor_key = format!("{title}\u{1f}{artist}");
                let lock = FALLBACK_ANCHOR.get_or_init(|| Mutex::new((String::new(), 0, 0)));
                if let Ok(mut g) = lock.lock() {
                    if g.0 == anchor_key && g.1 == position_ms && g.2 > 0 {
                        g.2
                    } else {
                        *g = (anchor_key, position_ms, now_ms);
                        now_ms
                    }
                } else {
                    now_ms
                }
            }
        } else {
            0
        };
        let active = !title.is_empty();
        MediaState {
            available: true,
            active,
            title,
            artist,
            status,
            thumbnail,
            position_ms,
            duration_ms,
            sampled_at_ms,
        }
    }

    fn read_cached_smtc_thumbnail(
        title: &str,
        artist: &str,
        props: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionMediaProperties,
    ) -> Option<String> {
        use std::sync::{Mutex, OnceLock};
        use windows::Storage::Streams::DataReader;

        static THUMB_CACHE: OnceLock<Mutex<(String, Option<String>)>> = OnceLock::new();
        let key = format!("{title}\u{1f}{artist}");
        let cache = THUMB_CACHE.get_or_init(|| Mutex::new((String::new(), None)));
        if let Ok(guard) = cache.lock() {
            if guard.0 == key {
                return guard.1.clone();
            }
        }
        let decoded = (|| -> Option<String> {
            let thumb_ref = props.Thumbnail().ok()?;
            let open_op = thumb_ref.OpenReadAsync().ok()?;
            if !wait_winrt_info(&open_op, 1000) {
                return None;
            }
            let stream = open_op.GetResults().ok()?;
            let size = stream.Size().ok()?;
            if size == 0 || size > 4 * 1024 * 1024 {
                return None;
            }
            let input = stream.GetInputStreamAt(0).ok()?;
            let reader = DataReader::CreateDataReader(&input).ok()?;
            let load_op = reader.LoadAsync(size as u32).ok()?;
            if !wait_winrt_info(&load_op, 1000) {
                return None;
            }
            let loaded = load_op.GetResults().ok()?;
            if loaded == 0 {
                return None;
            }
            let mut buf = vec![0u8; loaded as usize];
            reader.ReadBytes(&mut buf).ok()?;
            encode_media_thumbnail_png(&buf)
        })();
        if let Ok(mut guard) = cache.lock() {
            *guard = (key, decoded.clone());
        }
        decoded
    }

    fn pick_best_smtc_session(
        mgr: &windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<(
        windows::Media::Control::GlobalSystemMediaTransportControlsSession,
        MediaState,
    )> {
        let mut best_paused: Option<(
            windows::Media::Control::GlobalSystemMediaTransportControlsSession,
            MediaState,
        )> = None;
        if let Ok(sessions) = mgr.GetSessions() {
            let count = sessions.Size().unwrap_or(0).min(16);
            for i in 0..count {
                let Ok(session) = sessions.GetAt(i) else { continue };
                let st = read_smtc_session_state(&session);
                if st.active && st.status == "Playing" {
                    return Some((session, st));
                }
                if st.active && best_paused.is_none() {
                    best_paused = Some((session, st));
                }
            }
        }
        if let Ok(cur) = mgr.GetCurrentSession() {
            let st = read_smtc_session_state(&cur);
            if st.active {
                return Some((cur, st));
            }
        }
        best_paused
    }

    fn send_media_vk(vk: VIRTUAL_KEY) -> bool {
        let inputs = [
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: Default::default(),
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
            INPUT {
                r#type: INPUT_KEYBOARD,
                Anonymous: INPUT_0 {
                    ki: KEYBDINPUT {
                        wVk: vk,
                        wScan: 0,
                        dwFlags: KEYEVENTF_KEYUP,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            },
        ];
        unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) > 0 }
    }

    /// Waits on any WinRT async operation (`IAsyncOperation<T>`, `DataReaderLoadOperation`, etc.)
    /// with a hard deadline and cooperative `Cancel()`, NEVER using unbounded `op.get()`
    /// (`WaitForSingleObject(INFINITE)`) which can hang indefinitely during Windows cold boot.
    fn wait_winrt_info<I: windows::core::Interface>(op: &I, timeout_ms: u64) -> bool {
        use windows::core::Interface;
        use windows::Foundation::{AsyncStatus, IAsyncInfo};
        let Ok(info) = op.cast::<IAsyncInfo>() else {
            return false;
        };
        let deadline = std::time::Instant::now() + std::time::Duration::from_millis(timeout_ms);
        loop {
            match info.Status() {
                Ok(AsyncStatus::Completed) => return true,
                Ok(AsyncStatus::Started) => {
                    if std::time::Instant::now() >= deadline {
                        let _ = info.Cancel();
                        return false;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(12));
                }
                _ => return false,
            }
        }
    }

    struct MtaComGuard(bool);
    impl MtaComGuard {
        fn enter() -> Self {
            let ok = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
            Self(ok)
        }
    }
    impl Drop for MtaComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    pub fn query_media_state() -> MediaState {
        use std::sync::atomic::{AtomicBool, Ordering};
        use std::sync::{Mutex, OnceLock};
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;

        static MEDIA_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
        static LAST_MEDIA_CACHE: OnceLock<Mutex<MediaState>> = OnceLock::new();
        let cache = LAST_MEDIA_CACHE.get_or_init(|| Mutex::new(MediaState::default()));

        if MEDIA_IN_FLIGHT
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return cache.lock().map(|g| g.clone()).unwrap_or_default();
        }
        struct InFlightGuard;
        impl Drop for InFlightGuard {
            fn drop(&mut self) {
                MEDIA_IN_FLIGHT.store(false, Ordering::SeqCst);
            }
        }
        let _in_flight = InFlightGuard;
        let _com = MtaComGuard::enter();

        let result = (|| -> MediaState {
            let smtc_available = if let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() {
                if wait_winrt_info(&op, 1200) {
                    if let Ok(mgr) = op.GetResults() {
                        if let Some((_session, st)) = pick_best_smtc_session(&mgr) {
                            return st;
                        }
                        true
                    } else {
                        false
                    }
                } else {
                    false
                }
            } else {
                false
            };

            // Zero-injection desktop music player fallback (NetEase Cloud Music, QQ Music, Kugou,
            // Soda Music, LX Music, Spotify, etc.) when SMTC is disabled or idle in the player.
            if let Some((exe_base, title, artist)) =
                crate::win_windows::find_music_player_window_track(std::process::id())
            {
                let audio = crate::win_desktop::list_audio_sessions();
                let is_playing = audio.sessions.iter().any(|s| {
                    s.exe_name.eq_ignore_ascii_case(&exe_base)
                        && s.active
                        && !s.muted
                        && s.percent > 0
                });
                return MediaState {
                    available: true,
                    active: true,
                    title,
                    artist,
                    status: if is_playing { "Playing" } else { "Paused" }.into(),
                    thumbnail: None,
                    position_ms: 0,
                    duration_ms: 0,
                    sampled_at_ms: 0,
                };
            }

            MediaState {
                available: smtc_available || true,
                ..Default::default()
            }
        })();

        if let Ok(mut g) = cache.lock() {
            *g = result.clone();
        }
        result
    }

    pub fn control_media(action: &str) -> BasicResult {
        use windows::Media::Control::GlobalSystemMediaTransportControlsSessionManager;
        let fallback_vk = match action {
            "play-pause" => Some(VK_MEDIA_PLAY_PAUSE),
            "next" => Some(VK_MEDIA_NEXT_TRACK),
            "previous" => Some(VK_MEDIA_PREV_TRACK),
            _ => None,
        };
        let Some(vk) = fallback_vk else {
            return BasicResult {
                ok: false,
                message: Some("不支持的媒体操作".into()),
                count: None,
                canceled: None,
            };
        };

        let _com = MtaComGuard::enter();
        if let Ok(op) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync() {
            if wait_winrt_info(&op, 1200) {
                if let Ok(mgr) = op.GetResults() {
                    if let Some((session, _)) = pick_best_smtc_session(&mgr) {
                        let res = match action {
                            "play-pause" => session
                                .TryTogglePlayPauseAsync()
                                .ok()
                                .and_then(|o| if wait_winrt_info(&o, 1000) { o.GetResults().ok() } else { None }),
                            "next" => session
                                .TrySkipNextAsync()
                                .ok()
                                .and_then(|o| if wait_winrt_info(&o, 1000) { o.GetResults().ok() } else { None }),
                            "previous" => session
                                .TrySkipPreviousAsync()
                                .ok()
                                .and_then(|o| if wait_winrt_info(&o, 1000) { o.GetResults().ok() } else { None }),
                            _ => Some(false),
                        };
                        if res.unwrap_or(false) {
                            return BasicResult {
                                ok: true,
                                message: None,
                                count: None,
                                canceled: None,
                            };
                        }
                    }
                }
            }
        }

        // Seamless fallback to standard Windows hardware media keys so NetEase Cloud Music,
        // QQ Music, Kugou, etc. respond reliably even without SMTC enabled.
        if send_media_vk(vk) {
            BasicResult {
                ok: true,
                message: None,
                count: None,
                canceled: None,
            }
        } else {
            BasicResult {
                ok: false,
                message: Some("媒体播放器未响应控制命令".into()),
                count: None,
                canceled: None,
            }
        }
    }
}

#[cfg(windows)]
pub use platform::{control_media, query_media_state};

#[cfg(not(windows))]
pub fn query_media_state() -> MediaState {
    MediaState::default()
}

#[cfg(not(windows))]
pub fn control_media(_action: &str) -> BasicResult {
    BasicResult {
        ok: false,
        message: Some("仅支持 Windows".into()),
        count: None,
        canceled: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn media_thumbnail_encoder_crops_and_encodes_png_data_url() {
        let img = image::RgbaImage::from_pixel(160, 100, image::Rgba([56, 189, 248, 255]));
        let mut raw = Vec::new();
        image::DynamicImage::ImageRgba8(img)
            .write_to(&mut std::io::Cursor::new(&mut raw), image::ImageFormat::Png)
            .unwrap();
        let encoded = encode_media_thumbnail_png(&raw).unwrap();
        assert!(encoded.starts_with("data:image/png;base64,"));
        assert!(encode_media_thumbnail_png(&[]).is_none());
        assert!(encode_media_thumbnail_png(b"not-an-image").is_none());
    }

    #[test]
    fn winrt_datetime_converts_filetime_to_unix_ms() {
        // 2024-01-01T00:00:00Z = 1_704_067_200_000 ms
        let unix_ms: u64 = 1_704_067_200_000;
        let winrt_ticks: i64 = 116_444_736_000_000_000 + (unix_ms as i64) * 10_000;
        assert_eq!(winrt_datetime_to_unix_ms(winrt_ticks), Some(unix_ms));
        assert_eq!(winrt_datetime_to_unix_ms(0), None);
        assert_eq!(winrt_datetime_to_unix_ms(116_444_736_000_000_000), None);
    }

}
