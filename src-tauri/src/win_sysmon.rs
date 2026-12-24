//! Lightweight, zero-injection Windows system resource & network throughput monitor.
//!
//! Uses only native Win32 APIs (`GetSystemTimes`, `GlobalMemoryStatusEx`, `GetIfTable`)
//! on demand when enabled and visible — zero background threads, zero PowerShell.

use serde::Serialize;

#[derive(Debug, Clone, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SystemMonitorSnapshot {
    pub supported: bool,
    pub cpu_percent: u8,
    pub mem_percent: u8,
    pub mem_used_gb: f32,
    pub mem_total_gb: f32,
    pub net_down_bps: u64,
    pub net_up_bps: u64,
    pub disk_percent: u8,
    pub disk_free_gb: f32,
    pub disk_total_gb: f32,
    pub disk_drive: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gpu_percent: Option<u8>,
}

/// Aggregates per-engine GPU utilization percentages (e.g. from PDH `\GPU Engine(*engtype_3D)`),
/// clamping finite positive samples to `0..=100` and returning `None` if no valid samples exist.
pub fn aggregate_gpu_utilization(samples: &[f64]) -> Option<u8> {
    let mut sum = 0.0f64;
    let mut valid = 0usize;
    for &v in samples {
        if v.is_finite() && v >= 0.0 {
            sum += v;
            valid += 1;
        }
    }
    if valid == 0 {
        return None;
    }
    Some(sum.round().clamp(0.0, 100.0) as u8)
}

/// Computes `(used_percent, free_gb, total_gb)` from raw disk byte counts.
pub fn compute_disk_usage(free_bytes: u64, total_bytes: u64) -> (u8, f32, f32) {
    if total_bytes == 0 {
        return (0, 0.0, 0.0);
    }
    let gb = 1024.0 * 1024.0 * 1024.0;
    let total_gb = (((total_bytes as f64 / gb) * 10.0).round() / 10.0) as f32;
    let free_gb = (((free_bytes.min(total_bytes) as f64 / gb) * 10.0).round() / 10.0) as f32;
    let used = total_bytes.saturating_sub(free_bytes.min(total_bytes));
    let pct = ((used as f64 / total_bytes as f64) * 100.0).round().clamp(0.0, 100.0) as u8;
    (pct, free_gb, total_gb)
}

/// Computes CPU utilization percentage (0..=100) between two `GetSystemTimes` snapshots.
/// Note: Win32 `kernel` time includes `idle` time.
pub fn compute_cpu_percent(
    prev_idle: u64,
    prev_kernel: u64,
    prev_user: u64,
    curr_idle: u64,
    curr_kernel: u64,
    curr_user: u64,
) -> u8 {
    let d_idle = curr_idle.saturating_sub(prev_idle);
    let d_kernel = curr_kernel.saturating_sub(prev_kernel);
    let d_user = curr_user.saturating_sub(prev_user);
    let total = d_kernel.saturating_add(d_user);
    if total == 0 {
        return 0;
    }
    let busy = total.saturating_sub(d_idle);
    let pct = ((busy as f64 / total as f64) * 100.0).round();
    pct.clamp(0.0, 100.0) as u8
}

/// Computes bytes/sec throughput from two 32-bit `MIB_IFROW` counters (handles wrap-around).
pub fn compute_net_bps_u32(prev_octets: u32, curr_octets: u32, elapsed_ms: u64) -> u64 {
    if elapsed_ms < 200 {
        return 0;
    }
    let delta = curr_octets.wrapping_sub(prev_octets) as u64;
    // Ignore implausible wrap/reset spikes (> 10 GB/s on desktop NICs)
    let bps = delta.saturating_mul(1000) / elapsed_ms;
    if bps > 10_000_000_000 {
        0
    } else {
        bps
    }
}

/// Filters out loopback, tunnel, and NDIS filter pseudo-interfaces to prevent double-counting.
pub fn is_countable_nic(if_type: u32, desc: &str) -> bool {
    // 24 = MIB_IF_TYPE_LOOPBACK, 131 = IF_TYPE_TUNNEL
    if if_type == 24 || if_type == 131 {
        return false;
    }
    let low = desc.trim().to_ascii_lowercase();
    for skip in [
        "loopback",
        "qos packet scheduler",
        "wfp ",
        "lightweight filter",
        "filter-",
        "npcap",
        "wan miniport",
        "isatap",
        "teredo",
        "6to4",
        "kernel debug",
    ] {
        if low.contains(skip) {
            return false;
        }
    }
    true
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    use std::time::Instant;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{FILETIME, NO_ERROR};
    use windows::Win32::NetworkManagement::IpHelper::{GetIfTable, MIB_IFTABLE};
    use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCollectQueryData, PdhGetFormattedCounterArrayW, PdhOpenQueryW,
        PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
    };
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows::Win32::System::Threading::GetSystemTimes;

    struct GpuPdhSampler {
        query: isize,
        counter: isize,
        primed: bool,
    }

    static GPU_SAMPLER: OnceLock<Mutex<Option<GpuPdhSampler>>> = OnceLock::new();

    fn init_gpu_pdh() -> Option<GpuPdhSampler> {
        unsafe {
            let mut query = PDH_HQUERY::default();
            if PdhOpenQueryW(PCWSTR::null(), 0, &mut query) != 0 {
                return None;
            }
            let path: Vec<u16> = "\\GPU Engine(*engtype_3D)\\Utilization Percentage\0"
                .encode_utf16()
                .collect();
            let mut counter = PDH_HCOUNTER::default();
            if PdhAddEnglishCounterW(query, PCWSTR(path.as_ptr()), 0, &mut counter) != 0 {
                return None;
            }
            let _ = PdhCollectQueryData(query);
            Some(GpuPdhSampler {
                query: query.0 as isize,
                counter: counter.0 as isize,
                primed: true,
            })
        }
    }

    fn query_gpu_percent() -> Option<u8> {
        let cell = GPU_SAMPLER.get_or_init(|| Mutex::new(init_gpu_pdh()));
        let mut guard = cell.lock().ok()?;
        let sampler = guard.as_mut()?;
        unsafe {
            let q = PDH_HQUERY(sampler.query as *mut core::ffi::c_void);
            let c = PDH_HCOUNTER(sampler.counter as *mut core::ffi::c_void);
            if PdhCollectQueryData(q) != 0 {
                return None;
            }
            if !sampler.primed {
                sampler.primed = true;
                return Some(0);
            }
            let mut buf_size = 0u32;
            let mut item_count = 0u32;
            let st = PdhGetFormattedCounterArrayW(
                c,
                PDH_FMT_DOUBLE,
                &mut buf_size,
                &mut item_count,
                None,
            );
            if st != PDH_MORE_DATA as u32 || buf_size == 0 || item_count == 0 || buf_size > 2 * 1024 * 1024 {
                return Some(0);
            }
            let mut raw = vec![0u8; buf_size as usize];
            let ptr = raw.as_mut_ptr() as *mut PDH_FMT_COUNTERVALUE_ITEM_W;
            if PdhGetFormattedCounterArrayW(
                c,
                PDH_FMT_DOUBLE,
                &mut buf_size,
                &mut item_count,
                Some(ptr),
            ) != 0
            {
                return None;
            }
            let slice = std::slice::from_raw_parts(ptr, item_count as usize);
            let mut vals = Vec::with_capacity(slice.len());
            for item in slice {
                if item.FmtValue.CStatus == 0 {
                    vals.push(item.FmtValue.Anonymous.doubleValue);
                }
            }
            aggregate_gpu_utilization(&vals).or(Some(0))
        }
    }

    struct PrevSample {
        at: Instant,
        idle: u64,
        kernel: u64,
        user: u64,
        nic_octets: HashMap<u32, (u32, u32)>,
        last_cpu: u8,
    }

    struct DiskCache {
        at: Instant,
        drive: String,
        percent: u8,
        free_gb: f32,
        total_gb: f32,
    }

    static PREV_SAMPLE: OnceLock<Mutex<Option<PrevSample>>> = OnceLock::new();
    static DISK_CACHE: OnceLock<Mutex<Option<DiskCache>>> = OnceLock::new();

    fn query_system_disk_cached(now: Instant) -> (String, u8, f32, f32) {
        let slot = DISK_CACHE.get_or_init(|| Mutex::new(None));
        if let Ok(guard) = slot.lock() {
            if let Some(c) = guard.as_ref() {
                if now.duration_since(c.at).as_secs() < 15 {
                    return (c.drive.clone(), c.percent, c.free_gb, c.total_gb);
                }
            }
        }
        let drive = std::env::var("SystemDrive")
            .ok()
            .map(|s| s.trim().to_ascii_uppercase())
            .filter(|s| s.len() == 2 && s.ends_with(':'))
            .unwrap_or_else(|| "C:".to_string());
        let root = format!("{drive}\\");
        let wide: Vec<u16> = root.encode_utf16().chain(std::iter::once(0)).collect();
        let (mut free_avail, mut total_bytes, mut _total_free) = (0u64, 0u64, 0u64);
        let ok = unsafe {
            GetDiskFreeSpaceExW(
                PCWSTR(wide.as_ptr()),
                Some(&mut free_avail),
                Some(&mut total_bytes),
                Some(&mut _total_free),
            )
            .is_ok()
        };
        let (percent, free_gb, total_gb) = if ok {
            compute_disk_usage(free_avail, total_bytes)
        } else {
            (0, 0.0, 0.0)
        };
        if let Ok(mut guard) = slot.lock() {
            *guard = Some(DiskCache {
                at: now,
                drive: drive.clone(),
                percent,
                free_gb,
                total_gb,
            });
        }
        (drive, percent, free_gb, total_gb)
    }

    fn ft_to_u64(ft: FILETIME) -> u64 {
        ((ft.dwHighDateTime as u64) << 32) | (ft.dwLowDateTime as u64)
    }

    fn read_nic_octets() -> HashMap<u32, (u32, u32)> {
        let mut all_valid: HashMap<u32, (u32, u32)> = HashMap::new();
        let mut primary_phys: HashMap<u32, (u32, u32)> = HashMap::new();
        unsafe {
            let mut size = 0u32;
            let _ = GetIfTable(None, &mut size, false);
            if size == 0 || size > 4 * 1024 * 1024 {
                return all_valid;
            }
            let mut buf = vec![0u8; size as usize];
            let ptr = buf.as_mut_ptr() as *mut MIB_IFTABLE;
            if GetIfTable(Some(ptr), &mut size, false) != NO_ERROR.0 {
                return all_valid;
            }
            let table = &*ptr;
            let count = (table.dwNumEntries as usize).min(256);
            let rows = std::slice::from_raw_parts(table.table.as_ptr(), count);
            for row in rows {
                let dlen = (row.dwDescrLen as usize).min(row.bDescr.len());
                let desc = String::from_utf8_lossy(&row.bDescr[..dlen]);
                if !is_countable_nic(row.dwType, &desc) {
                    continue;
                }
                if row.dwInOctets == 0 && row.dwOutOctets == 0 {
                    continue;
                }
                let pair = (row.dwInOctets, row.dwOutOctets);
                // Prefer Ethernet (6) and Wi-Fi (71) physical adapters when present.
                if row.dwType == 6 || row.dwType == 71 {
                    primary_phys.insert(row.dwIndex, pair);
                }
                all_valid.insert(row.dwIndex, pair);
            }
        }
        if !primary_phys.is_empty() {
            primary_phys
        } else {
            all_valid
        }
    }

    pub fn query_system_monitor() -> SystemMonitorSnapshot {
        let now = Instant::now();
        let mut idle_ft = FILETIME::default();
        let mut kernel_ft = FILETIME::default();
        let mut user_ft = FILETIME::default();
        let cpu_ok = unsafe {
            GetSystemTimes(Some(&mut idle_ft), Some(&mut kernel_ft), Some(&mut user_ft)).is_ok()
        };
        let (idle, kernel, user) = if cpu_ok {
            (ft_to_u64(idle_ft), ft_to_u64(kernel_ft), ft_to_u64(user_ft))
        } else {
            (0, 0, 0)
        };

        let mut mem = MEMORYSTATUSEX {
            dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
            ..Default::default()
        };
        let (mem_percent, mem_used_gb, mem_total_gb) = unsafe {
            if GlobalMemoryStatusEx(&mut mem).is_ok() && mem.ullTotalPhys > 0 {
                let total = mem.ullTotalPhys as f64 / (1024.0 * 1024.0 * 1024.0);
                let used = mem.ullTotalPhys.saturating_sub(mem.ullAvailPhys) as f64
                    / (1024.0 * 1024.0 * 1024.0);
                (
                    mem.dwMemoryLoad.min(100) as u8,
                    ((used * 10.0).round() / 10.0) as f32,
                    ((total * 10.0).round() / 10.0) as f32,
                )
            } else {
                (0, 0.0, 0.0)
            }
        };

        let nic_now = read_nic_octets();
        let slot = PREV_SAMPLE.get_or_init(|| Mutex::new(None));
        let mut cpu_percent = 0u8;
        let mut net_down_bps = 0u64;
        let mut net_up_bps = 0u64;

        if let Ok(mut guard) = slot.lock() {
            if let Some(prev) = guard.as_ref() {
                let elapsed_ms = now.duration_since(prev.at).as_millis() as u64;
                if elapsed_ms >= 250 {
                    cpu_percent = if cpu_ok {
                        compute_cpu_percent(prev.idle, prev.kernel, prev.user, idle, kernel, user)
                    } else {
                        prev.last_cpu
                    };
                    if elapsed_ms <= 15_000 {
                        for (&idx, &(curr_in, curr_out)) in &nic_now {
                            if let Some(&(prev_in, prev_out)) = prev.nic_octets.get(&idx) {
                                net_down_bps = net_down_bps
                                    .saturating_add(compute_net_bps_u32(prev_in, curr_in, elapsed_ms));
                                net_up_bps = net_up_bps
                                    .saturating_add(compute_net_bps_u32(prev_out, curr_out, elapsed_ms));
                            }
                        }
                    }
                    *guard = Some(PrevSample {
                        at: now,
                        idle,
                        kernel,
                        user,
                        nic_octets: nic_now,
                        last_cpu: cpu_percent,
                    });
                } else {
                    cpu_percent = prev.last_cpu;
                }
            } else {
                *guard = Some(PrevSample {
                    at: now,
                    idle,
                    kernel,
                    user,
                    nic_octets: nic_now,
                    last_cpu: 0,
                });
            }
        }

        let (disk_drive, disk_percent, disk_free_gb, disk_total_gb) = query_system_disk_cached(now);
        let gpu_percent = query_gpu_percent();

        SystemMonitorSnapshot {
            supported: true,
            cpu_percent,
            mem_percent,
            mem_used_gb,
            mem_total_gb,
            net_down_bps,
            net_up_bps,
            disk_percent,
            disk_free_gb,
            disk_total_gb,
            disk_drive,
            gpu_percent,
        }
    }
}

#[cfg(windows)]
pub use platform::query_system_monitor;

#[cfg(not(windows))]
pub fn query_system_monitor() -> SystemMonitorSnapshot {
    SystemMonitorSnapshot::default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cpu_net_and_nic_filters_work_accurately() {
        // Total delta = (200 - 100) + (50 - 20) = 130; idle delta = 165 - 100 = 65 -> busy = 65 -> 50%
        assert_eq!(compute_cpu_percent(100, 100, 20, 165, 200, 50), 50);
        assert_eq!(compute_cpu_percent(100, 100, 20, 100, 100, 20), 0);

        // 2 MB in 2000ms -> 1 MB/s
        assert_eq!(compute_net_bps_u32(1_000, 2_001_000, 2000), 1_000_000);
        // 32-bit counter wraparound
        assert_eq!(compute_net_bps_u32(u32::MAX - 999, 1000, 1000), 2000);
        // Too-short sampling window yields 0
        assert_eq!(compute_net_bps_u32(0, 500_000, 50), 0);

        assert!(is_countable_nic(6, "Intel(R) Ethernet Controller I225-V"));
        assert!(is_countable_nic(71, "Intel(R) Wi-Fi 6E AX211 160MHz"));
        assert!(!is_countable_nic(24, "Software Loopback Interface 1"));
        assert!(!is_countable_nic(6, "Intel Ethernet-WFP Native MAC Layer LightWeight Filter-0000"));
        assert!(!is_countable_nic(131, "Microsoft Teredo Tunneling Adapter"));

        let (dp, free_gb, total_gb) =
            compute_disk_usage(128 * 1024 * 1024 * 1024, 512 * 1024 * 1024 * 1024);
        assert_eq!(dp, 75);
        assert_eq!(free_gb, 128.0);
        assert_eq!(total_gb, 512.0);
        assert_eq!(compute_disk_usage(0, 0), (0, 0.0, 0.0));
        assert_eq!(aggregate_gpu_utilization(&[]), None);
        assert_eq!(aggregate_gpu_utilization(&[12.4, 30.2, -1.0, f64::NAN]), Some(43));
        assert_eq!(aggregate_gpu_utilization(&[80.0, 45.0]), Some(100));
    }
}
