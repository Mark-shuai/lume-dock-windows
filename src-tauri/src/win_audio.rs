//! Native Windows WASAPI audio control (zero DLL injection, zero admin rights):
//! 1. Master system volume get/set & mute via COM `IAudioEndpointVolume`.
//! 2. Real-time stereo audio peak meter (`IAudioMeterInformation`) & 4-band equalizer derivation.
//! 3. Per-application audio session listing & mute/volume adjustment (`IAudioSessionManager2`).
//! 4. Active audio output device listing & default endpoint switching (`IPolicyConfig`).

#[cfg(not(windows))]
use crate::win_desktop::SystemActionResult;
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
pub struct AudioMeterSnapshot {
    pub supported: bool,
    pub peak: f32,
    pub bars: [u8; 4],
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
        let cname: String = name
            .chars()
            .filter(|c| !c.is_control())
            .collect::<String>()
            .trim()
            .chars()
            .take(96)
            .collect();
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
mod platform {
    use super::{
        derive_eq_bars, friendly_audio_app_name, merge_audio_sessions,
        normalize_audio_output_devices, AudioMeterSnapshot, AudioOutputDevicesResult,
        AudioSessionItem, AudioSessionsResult, AudioVolumeState,
    };
    use crate::win_common::{wide_nul, ComApartmentGuard};
    use crate::win_desktop::SystemActionResult;
    use std::sync::atomic::{AtomicU32, Ordering};
    use std::sync::{mpsc, Mutex, OnceLock};
    use std::time::Duration;
    use windows::core::{IUnknown, IUnknown_Vtbl, Interface, GUID, HRESULT, PCWSTR};
    use windows::Win32::Foundation::S_OK;
    use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
    use windows::Win32::Media::Audio::{
        eCommunications, eConsole, eMultimedia, eRender, AudioSessionStateActive,
        AudioSessionStateExpired, ERole, IAudioSessionControl2, IAudioSessionManager2,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_ALL, STGM_READ};
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;

    fn process_exe_name_by_pid(pid: u32) -> String {
        let full = crate::win_desktop::process_exe_path_by_pid(pid);
        full.rsplit(['\\', '/']).next().unwrap_or("").to_string()
    }

    fn with_endpoint<F, T>(f: F) -> Option<T>
    where
        F: FnOnce(&IAudioEndpointVolume) -> Option<T>,
    {
        let _com = ComApartmentGuard::enter_sta();
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .ok()?;
            let endpoint: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
            f(&endpoint)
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
    static PEAK_METER_WORKER: OnceLock<Mutex<Option<mpsc::Sender<mpsc::Sender<AudioMeterSnapshot>>>>> =
        OnceLock::new();

    fn meter_fallback() -> AudioMeterSnapshot {
        AudioMeterSnapshot {
            supported: false,
            peak: 0.0,
            bars: [20, 24, 22, 18],
        }
    }

    fn sample_cached_meter(meter: &IAudioMeterInformation, tick: u32) -> Option<AudioMeterSnapshot> {
        unsafe {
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
        }
    }

    fn spawn_peak_meter_worker() -> mpsc::Sender<mpsc::Sender<AudioMeterSnapshot>> {
        let (tx, rx) = mpsc::channel::<mpsc::Sender<AudioMeterSnapshot>>();
        std::thread::spawn(move || {
            let _com = ComApartmentGuard::enter_sta();
            let mut enumerator: Option<IMMDeviceEnumerator> = None;
            let mut cached_device_id = String::new();
            let mut cached_meter: Option<IAudioMeterInformation> = None;
            let mut ticks_since_recheck: u32 = 0;

            while let Ok(reply_tx) = rx.recv_timeout(Duration::from_secs(6)) {
                let tick = METER_TICK.fetch_add(1, Ordering::Relaxed);
                ticks_since_recheck = ticks_since_recheck.wrapping_add(1);

                // Every ~24 ticks (~3.1s at 130ms polling), check whether the Windows default
                // playback device changed (e.g. user plugged in headphones) so we rebind cleanly.
                if cached_meter.is_some() && ticks_since_recheck >= 24 {
                    ticks_since_recheck = 0;
                    if let Some(en) = enumerator.as_ref() {
                        let cur_id = unsafe {
                            en.GetDefaultAudioEndpoint(eRender, eConsole)
                                .ok()
                                .and_then(|d| {
                                    let pw = d.GetId().ok()?;
                                    let s = pw.to_string().ok();
                                    CoTaskMemFree(Some(pw.0 as *const core::ffi::c_void));
                                    s
                                })
                                .unwrap_or_default()
                        };
                        if !cur_id.is_empty() && !cur_id.eq_ignore_ascii_case(&cached_device_id) {
                            cached_meter = None;
                        }
                    }
                }

                // Fast path: sample already-activated COM meter with zero CoCreateInstance churn.
                let mut snap = cached_meter
                    .as_ref()
                    .and_then(|m| sample_cached_meter(m, tick));

                if snap.is_none() {
                    cached_meter = None;
                    if enumerator.is_none() {
                        enumerator = unsafe {
                            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()
                        };
                    }
                    if let Some(en) = enumerator.as_ref() {
                        let rebuilt = unsafe {
                            en.GetDefaultAudioEndpoint(eRender, eConsole)
                                .ok()
                                .and_then(|dev| {
                                    let id = dev
                                        .GetId()
                                        .ok()
                                        .and_then(|pw| {
                                            let s = pw.to_string().ok();
                                            CoTaskMemFree(Some(pw.0 as *const core::ffi::c_void));
                                            s
                                        })
                                        .unwrap_or_default();
                                    let m: IAudioMeterInformation =
                                        dev.Activate(CLSCTX_ALL, None).ok()?;
                                    Some((id, m))
                                })
                        };
                        if let Some((id, m)) = rebuilt {
                            cached_device_id = id;
                            ticks_since_recheck = 0;
                            snap = sample_cached_meter(&m, tick);
                            cached_meter = Some(m);
                        } else {
                            enumerator = None;
                        }
                    }
                }

                let _ = reply_tx.send(snap.unwrap_or_else(meter_fallback));
            }
            // Idle >6s: drop cached COM interfaces before RAII ComApartmentGuard uninitializes COM
            drop(cached_meter);
            drop(enumerator);
            if let Some(cell) = PEAK_METER_WORKER.get() {
                if let Ok(mut g) = cell.lock() {
                    *g = None;
                }
            }
        });
        tx
    }

    /// Reads real-time WASAPI stereo peak levels using an on-demand STA COM worker that reuses
    /// the activated `IAudioMeterInformation` endpoint across 130ms polls and exits after 6s idle.
    pub fn get_audio_peak_meter() -> AudioMeterSnapshot {
        let cell = PEAK_METER_WORKER.get_or_init(|| Mutex::new(None));
        let tx = {
            let Ok(mut guard) = cell.lock() else {
                return meter_fallback();
            };
            if let Some(existing) = guard.as_ref() {
                existing.clone()
            } else {
                let fresh = spawn_peak_meter_worker();
                *guard = Some(fresh.clone());
                fresh
            }
        };
        let (reply_tx, reply_rx) = mpsc::channel();
        if tx.send(reply_tx).is_err() {
            let fresh = spawn_peak_meter_worker();
            if let Ok(mut guard) = cell.lock() {
                *guard = Some(fresh.clone());
            }
            let (retry_tx, retry_rx) = mpsc::channel();
            if fresh.send(retry_tx).is_err() {
                return meter_fallback();
            }
            return retry_rx
                .recv_timeout(Duration::from_millis(220))
                .unwrap_or_else(|_| meter_fallback());
        }
        reply_rx
            .recv_timeout(Duration::from_millis(220))
            .unwrap_or_else(|_| meter_fallback())
    }

    pub fn list_audio_sessions() -> AudioSessionsResult {
        let _com = ComApartmentGuard::enter_sta();
        unsafe {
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
        {
            let _com = ComApartmentGuard::enter_sta();
            unsafe {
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
            }
        }
        list_audio_sessions()
    }

    pub fn list_audio_output_devices() -> AudioOutputDevicesResult {
        const PKEY_DEVICE_FRIENDLY_NAME: PROPERTYKEY = PROPERTYKEY {
            fmtid: GUID::from_u128(0xa45c254e_df1c_4efd_8020_67d146a850e0),
            pid: 14,
        };
        let _com = ComApartmentGuard::enter_sta();
        unsafe {
            let result = (|| -> Option<AudioOutputDevicesResult> {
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
                Some(AudioOutputDevicesResult {
                    supported: true,
                    devices: normalize_audio_output_devices(raw_list),
                })
            })();
            result.unwrap_or(AudioOutputDevicesResult {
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
        let _com = ComApartmentGuard::enter_sta();
        unsafe {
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

#[cfg(windows)]
pub use platform::{
    get_audio_peak_meter, get_system_volume, list_audio_output_devices, list_audio_sessions,
    set_app_audio_volume, set_default_audio_output_device, set_system_volume,
};

#[cfg(not(windows))]
pub fn get_audio_peak_meter() -> AudioMeterSnapshot {
    AudioMeterSnapshot {
        supported: false,
        peak: 0.0,
        bars: [18, 22, 20, 16],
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn audio_session_naming_and_merging_prioritizes_active_sessions() {
        assert_eq!(
            friendly_audio_app_name("@%SystemRoot%\\System32\\AudioSrv.Dll,-202", "cloudmusic.exe"),
            "网易云音乐"
        );
        assert_eq!(
            friendly_audio_app_name("Custom Player", "foo.exe"),
            "Custom Player"
        );
        assert_eq!(friendly_audio_app_name("", "myplayer.exe"), "Myplayer");

        let merged = merge_audio_sessions(vec![
            AudioSessionItem {
                pid: 101,
                name: "Edge".into(),
                exe_name: "msedge.exe".into(),
                percent: 40,
                muted: false,
                active: false,
            },
            AudioSessionItem {
                pid: 101,
                name: "Edge".into(),
                exe_name: "msedge.exe".into(),
                percent: 75,
                muted: false,
                active: true,
            },
            AudioSessionItem {
                pid: 202,
                name: "网易云音乐".into(),
                exe_name: "cloudmusic.exe".into(),
                percent: 55,
                muted: true,
                active: false,
            },
            AudioSessionItem {
                pid: 0,
                name: "Invalid".into(),
                exe_name: "".into(),
                percent: 100,
                muted: false,
                active: true,
            },
        ]);
        assert_eq!(merged.len(), 2);
        assert_eq!(merged[0].pid, 101);
        assert!(merged[0].active);
        assert_eq!(merged[0].percent, 75);
        assert_eq!(merged[1].pid, 202);
    }

    #[test]
    fn audio_meter_bars_scale_smoothly_from_silence_to_peak() {
        let quiet = derive_eq_bars(0.0, 0.0, 0.0, 0);
        assert!(quiet.iter().all(|&b| b <= 25));
        let loud = derive_eq_bars(0.92, 0.85, 0.95, 3);
        assert!(loud.iter().all(|&b| b >= 65 && b <= 100));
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
}
