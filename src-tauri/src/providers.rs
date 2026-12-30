//! Zebar-inspired Lock-Free On-Demand Reactive Provider Registry.
//!
//! Ensures background data providers (SMTC media, CPU/RAM/GPU telemetry, battery,
//! WinRT notifications, OTP capture, clipboard events, Downloads watcher, real-time
//! wallpaper accent, top-edge drop notch, and Glass Alt+Tab) only execute when at
//! least one active UI surface subscribes to them — delivering near-0% idle overhead
//! when unused while exposing transparent live diagnostics.

use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u8)]
pub enum ProviderKind {
    Media = 0,
    SysMon = 1,
    Battery = 2,
    Notifications = 3,
    Otp = 4,
    Clipboard = 5,
    Downloads = 6,
    WallpaperAccent = 7,
    DropNotch = 8,
    AltTab = 9,
}

impl ProviderKind {
    pub const ALL: [ProviderKind; 10] = [
        Self::Media,
        Self::SysMon,
        Self::Battery,
        Self::Notifications,
        Self::Otp,
        Self::Clipboard,
        Self::Downloads,
        Self::WallpaperAccent,
        Self::DropNotch,
        Self::AltTab,
    ];

    #[inline]
    pub const fn bit(self) -> u32 {
        1u32 << (self as u8)
    }

    pub const fn id(self) -> &'static str {
        match self {
            Self::Media => "media",
            Self::SysMon => "sysmon",
            Self::Battery => "battery",
            Self::Notifications => "notifications",
            Self::Otp => "otp",
            Self::Clipboard => "clipboard",
            Self::Downloads => "downloads",
            Self::WallpaperAccent => "wallpaper-accent",
            Self::DropNotch => "drop-notch",
            Self::AltTab => "alt-tab",
        }
    }

    pub const fn mode(self) -> &'static str {
        match self {
            Self::Clipboard | Self::Downloads | Self::AltTab => "event",
            _ => "on-demand",
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FrontendProviderDemand {
    pub media: Option<bool>,
    pub sys_mon: Option<bool>,
    pub battery: Option<bool>,
    pub notifications: Option<bool>,
    pub otp: Option<bool>,
    pub clipboard: Option<bool>,
    pub downloads: Option<bool>,
    pub wallpaper_accent: Option<bool>,
    pub drop_notch: Option<bool>,
    pub alt_tab: Option<bool>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatusItem {
    pub id: &'static str,
    pub mode: &'static str,
    pub active: bool,
    pub samples: u64,
    pub last_emit_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSnapshot {
    pub active_count: usize,
    pub total_count: usize,
    pub providers: Vec<ProviderStatusItem>,
}

fn epoch_ms_now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Lock-free atomic provider demand & telemetry registry.
pub struct ProviderRegistry {
    active_mask: AtomicU32,
    samples: [AtomicU64; 10],
    last_emit_ms: [AtomicU64; 10],
}

impl Default for ProviderRegistry {
    fn default() -> Self {
        Self::new()
    }
}

impl ProviderRegistry {
    pub fn new() -> Self {
        Self {
            active_mask: AtomicU32::new(0),
            samples: std::array::from_fn(|_| AtomicU64::new(0)),
            last_emit_ms: std::array::from_fn(|_| AtomicU64::new(0)),
        }
    }

    #[inline]
    pub fn set_active(&self, kind: ProviderKind, active: bool) {
        let bit = kind.bit();
        if active {
            self.active_mask.fetch_or(bit, Ordering::Relaxed);
        } else {
            self.active_mask.fetch_and(!bit, Ordering::Relaxed);
        }
    }

    #[inline]
    pub fn is_active(&self, kind: ProviderKind) -> bool {
        (self.active_mask.load(Ordering::Relaxed) & kind.bit()) != 0
    }

    #[inline]
    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn record_sample(&self, kind: ProviderKind) {
        let idx = kind as usize;
        self.samples[idx].fetch_add(1, Ordering::Relaxed);
        self.last_emit_ms[idx].store(epoch_ms_now(), Ordering::Relaxed);
    }

    pub fn apply_frontend_demand(&self, demand: &FrontendProviderDemand) {
        if let Some(v) = demand.media {
            self.set_active(ProviderKind::Media, v);
        }
        if let Some(v) = demand.sys_mon {
            self.set_active(ProviderKind::SysMon, v);
        }
        if let Some(v) = demand.battery {
            self.set_active(ProviderKind::Battery, v);
        }
        if let Some(v) = demand.notifications {
            self.set_active(ProviderKind::Notifications, v);
        }
        if let Some(v) = demand.otp {
            self.set_active(ProviderKind::Otp, v);
        }
        if let Some(v) = demand.clipboard {
            self.set_active(ProviderKind::Clipboard, v);
        }
        if let Some(v) = demand.downloads {
            self.set_active(ProviderKind::Downloads, v);
        }
        if let Some(v) = demand.wallpaper_accent {
            self.set_active(ProviderKind::WallpaperAccent, v);
        }
        if let Some(v) = demand.drop_notch {
            self.set_active(ProviderKind::DropNotch, v);
        }
        if let Some(v) = demand.alt_tab {
            self.set_active(ProviderKind::AltTab, v);
        }
    }

    pub fn snapshot(&self) -> ProviderSnapshot {
        let mask = self.active_mask.load(Ordering::Relaxed);
        let mut active_count = 0usize;
        let providers = ProviderKind::ALL
            .iter()
            .map(|&kind| {
                let active = (mask & kind.bit()) != 0;
                if active {
                    active_count += 1;
                }
                let idx = kind as usize;
                ProviderStatusItem {
                    id: kind.id(),
                    mode: kind.mode(),
                    active,
                    samples: self.samples[idx].load(Ordering::Relaxed),
                    last_emit_ms: self.last_emit_ms[idx].load(Ordering::Relaxed),
                }
            })
            .collect();
        ProviderSnapshot {
            active_count,
            total_count: ProviderKind::ALL.len(),
            providers,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provider_registry_toggles_lock_free_demand_and_tracks_samples() {
        let reg = ProviderRegistry::new();
        assert_eq!(reg.snapshot().active_count, 0);
        assert!(!reg.is_active(ProviderKind::WallpaperAccent));

        reg.apply_frontend_demand(&FrontendProviderDemand {
            media: Some(true),
            wallpaper_accent: Some(true),
            drop_notch: Some(true),
            ..Default::default()
        });
        assert!(reg.is_active(ProviderKind::Media));
        assert!(reg.is_active(ProviderKind::WallpaperAccent));
        assert!(reg.is_active(ProviderKind::DropNotch));
        assert!(!reg.is_active(ProviderKind::AltTab));

        reg.record_sample(ProviderKind::WallpaperAccent);
        reg.record_sample(ProviderKind::WallpaperAccent);
        let snap = reg.snapshot();
        assert_eq!(snap.active_count, 3);
        let wp = snap
            .providers
            .iter()
            .find(|p| p.id == "wallpaper-accent")
            .expect("wallpaper-accent provider present");
        assert!(wp.active);
        assert_eq!(wp.samples, 2);
        assert!(wp.last_emit_ms > 0);

        reg.set_active(ProviderKind::Media, false);
        assert!(!reg.is_active(ProviderKind::Media));
        assert_eq!(reg.snapshot().active_count, 2);
    }
}
