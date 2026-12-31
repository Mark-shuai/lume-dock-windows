use serde::Serialize;
use std::collections::{HashSet, VecDeque};
use std::sync::atomic::{AtomicU64, Ordering};

static ACCESS_EPOCH: AtomicU64 = AtomicU64::new(0);

/// Bumped whenever notification access is requested or changed so the background
/// broadcaster immediately exits any backoff period.
pub fn notify_access_changed() {
    ACCESS_EPOCH.fetch_add(1, Ordering::SeqCst);
}

#[cfg_attr(not(windows), allow(dead_code))]
pub fn access_epoch() -> u64 {
    ACCESS_EPOCH.load(Ordering::SeqCst)
}

/// Bounded FIFO deduplication set that evicts only the oldest ID when full,
/// preventing bulk `.clear()` resets from re-surfacing historical OTP notifications.
#[cfg_attr(not(any(windows, test)), allow(dead_code))]
#[derive(Debug)]
pub struct BoundedSeenIds {
    cap: usize,
    set: HashSet<u32>,
    order: VecDeque<u32>,
    seeded: bool,
}

#[cfg_attr(not(any(windows, test)), allow(dead_code))]
impl BoundedSeenIds {
    pub fn new(cap: usize) -> Self {
        let safe_cap = cap.max(16);
        Self {
            cap: safe_cap,
            set: HashSet::with_capacity(safe_cap),
            order: VecDeque::with_capacity(safe_cap),
            seeded: false,
        }
    }

    pub fn is_seeded(&self) -> bool {
        self.seeded
    }

    pub fn seed(&mut self, ids: impl IntoIterator<Item = u32>) {
        for id in ids {
            self.insert(id);
        }
        self.seeded = true;
    }

    pub fn insert(&mut self, id: u32) -> bool {
        if !self.set.insert(id) {
            return false;
        }
        if self.order.len() >= self.cap {
            if let Some(oldest) = self.order.pop_front() {
                self.set.remove(&oldest);
            }
        }
        self.order.push_back(id);
        true
    }
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GlassNotificationItem {
    pub id: u32,
    pub app_name: String,
    pub title: String,
    pub body: String,
    pub created_ms: u64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NotificationAccessResult {
    pub supported: bool,
    pub status: String,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NotificationListResult {
    pub supported: bool,
    pub access: String,
    pub items: Vec<GlassNotificationItem>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

/// Strips control characters and collapses whitespace while safely bounding character length.
pub fn sanitize_notification_text(raw: &str, max_chars: usize) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| if c.is_control() { ' ' } else { c })
        .collect();
    let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.chars().count() <= max_chars {
        return collapsed;
    }
    let mut out: String = collapsed.chars().take(max_chars.saturating_sub(1)).collect();
    out.push('…');
    out
}

/// Deduplicates by notification ID, sorts newest first, and caps the returned list size.
pub fn dedup_and_sort_notifications(
    items: Vec<GlassNotificationItem>,
    limit: usize,
) -> Vec<GlassNotificationItem> {
    let mut seen = std::collections::HashSet::new();
    let mut out = Vec::with_capacity(items.len().min(limit));
    for item in items {
        if item.title.is_empty() && item.body.is_empty() {
            continue;
        }
        if seen.insert(item.id) {
            out.push(item);
        }
    }
    out.sort_by(|a, b| b.created_ms.cmp(&a.created_ms).then_with(|| b.id.cmp(&a.id)));
    out.truncate(limit);
    out
}

#[cfg(windows)]
mod platform {
    use super::{
        dedup_and_sort_notifications, sanitize_notification_text, GlassNotificationItem,
        NotificationAccessResult, NotificationListResult,
    };
    use crate::win_media::winrt_datetime_to_unix_ms;
    use std::sync::atomic::{AtomicBool, Ordering};
    use std::sync::{Mutex, OnceLock};
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_MULTITHREADED};

    struct MtaGuard(bool);
    impl MtaGuard {
        fn enter() -> Self {
            let ok = unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).is_ok() };
            Self(ok)
        }
    }
    impl Drop for MtaGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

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

    fn access_status_label(
        status: windows::UI::Notifications::Management::UserNotificationListenerAccessStatus,
    ) -> &'static str {
        use windows::UI::Notifications::Management::UserNotificationListenerAccessStatus;
        match status {
            UserNotificationListenerAccessStatus::Allowed => "allowed",
            UserNotificationListenerAccessStatus::Denied => "denied",
            _ => "unspecified",
        }
    }

    pub fn request_access() -> NotificationAccessResult {
        use windows::UI::Notifications::Management::UserNotificationListener;
        let _mta = MtaGuard::enter();
        let Ok(listener) = UserNotificationListener::Current() else {
            return NotificationAccessResult {
                supported: false,
                status: "unsupported".into(),
                ok: false,
                message: Some("当前系统不支持 Windows 通知监听接口".into()),
            };
        };
        let status = listener
            .RequestAccessAsync()
            .ok()
            .and_then(|op| {
                if wait_winrt_info(&op, 4500) {
                    op.GetResults().ok()
                } else {
                    None
                }
            })
            .or_else(|| listener.GetAccessStatus().ok());
        match status {
            Some(st) => {
                let label = access_status_label(st);
                let ok = label == "allowed";
                NotificationAccessResult {
                    supported: true,
                    status: label.into(),
                    ok,
                    message: if ok {
                        None
                    } else {
                        Some("请在「Windows 设置 → 隐私和安全性 → 通知」中开启通知访问权限".into())
                    },
                }
            }
            None => NotificationAccessResult {
                supported: true,
                status: "unspecified".into(),
                ok: false,
                message: Some("未能获取通知权限，请检查系统通知隐私设置".into()),
            },
        }
    }

    pub fn list_notifications() -> NotificationListResult {
        use windows::UI::Notifications::Management::{
            UserNotificationListener, UserNotificationListenerAccessStatus,
        };
        use windows::UI::Notifications::{KnownNotificationBindings, NotificationKinds};

        static NOTIF_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
        static LAST_CACHE: OnceLock<Mutex<NotificationListResult>> = OnceLock::new();
        let cache = LAST_CACHE.get_or_init(|| {
            Mutex::new(NotificationListResult {
                supported: true,
                access: "unspecified".into(),
                items: Vec::new(),
                message: None,
            })
        });

        if NOTIF_IN_FLIGHT
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return cache.lock().map(|g| g.clone()).unwrap_or(NotificationListResult {
                supported: true,
                access: "unspecified".into(),
                items: Vec::new(),
                message: None,
            });
        }
        struct InFlightGuard;
        impl Drop for InFlightGuard {
            fn drop(&mut self) {
                NOTIF_IN_FLIGHT.store(false, Ordering::SeqCst);
            }
        }
        let _guard = InFlightGuard;
        let _mta = MtaGuard::enter();

        let Ok(listener) = UserNotificationListener::Current() else {
            return NotificationListResult {
                supported: false,
                access: "unsupported".into(),
                items: Vec::new(),
                message: Some("当前系统不支持通知监听接口".into()),
            };
        };

        let status = match listener.GetAccessStatus() {
            Ok(s) => s,
            Err(_) => {
                return NotificationListResult {
                    supported: true,
                    access: "unspecified".into(),
                    items: Vec::new(),
                    message: Some("无法读取系统通知访问状态".into()),
                };
            }
        };
        let access = access_status_label(status).to_string();
        if status != UserNotificationListenerAccessStatus::Allowed {
            let res = NotificationListResult {
                supported: true,
                access,
                items: Vec::new(),
                message: Some("未获得系统通知访问权限".into()),
            };
            if let Ok(mut g) = cache.lock() {
                *g = res.clone();
            }
            return res;
        }

        let toast_generic = match KnownNotificationBindings::ToastGeneric() {
            Ok(v) => v,
            Err(_) => {
                return NotificationListResult {
                    supported: true,
                    access,
                    items: Vec::new(),
                    message: None,
                };
            }
        };

        let list = listener
            .GetNotificationsAsync(NotificationKinds::Toast)
            .ok()
            .and_then(|op| {
                if wait_winrt_info(&op, 1200) {
                    op.GetResults().ok()
                } else {
                    None
                }
            });

        let mut collected = Vec::new();
        if let Some(vec_view) = list {
            let count = vec_view.Size().unwrap_or(0).min(48);
            for i in 0..count {
                let Ok(notif) = vec_view.GetAt(i) else {
                    continue;
                };
                let id = notif.Id().unwrap_or(0);
                if id == 0 {
                    continue;
                }
                let created_ms = notif
                    .CreationTime()
                    .ok()
                    .and_then(|dt| winrt_datetime_to_unix_ms(dt.UniversalTime))
                    .unwrap_or(0);
                let app_name = notif
                    .AppInfo()
                    .ok()
                    .and_then(|a| a.DisplayInfo().ok())
                    .and_then(|d| d.DisplayName().ok())
                    .map(|s| sanitize_notification_text(&s.to_string(), 48))
                    .filter(|s| !s.is_empty())
                    .unwrap_or_else(|| "Windows".to_string());

                let mut lines: Vec<String> = Vec::new();
                if let Some(binding) = notif
                    .Notification()
                    .ok()
                    .and_then(|n| n.Visual().ok())
                    .and_then(|v| v.GetBinding(&toast_generic).ok())
                {
                    if let Ok(texts) = binding.GetTextElements() {
                        let tcount = texts.Size().unwrap_or(0).min(8);
                        for j in 0..tcount {
                            if let Ok(el) = texts.GetAt(j) {
                                if let Ok(raw) = el.Text() {
                                    let clean = sanitize_notification_text(&raw.to_string(), 160);
                                    if !clean.is_empty() {
                                        lines.push(clean);
                                    }
                                }
                            }
                        }
                    }
                }
                if lines.is_empty() {
                    continue;
                }
                let title = sanitize_notification_text(&lines[0], 72);
                let body = if lines.len() > 1 {
                    sanitize_notification_text(&lines[1..].join(" · "), 180)
                } else {
                    String::new()
                };
                collected.push(GlassNotificationItem {
                    id,
                    app_name,
                    title,
                    body,
                    created_ms,
                });
            }
        }

        let res = NotificationListResult {
            supported: true,
            access,
            items: dedup_and_sort_notifications(collected, 24),
            message: None,
        };
        if let Ok(mut g) = cache.lock() {
            *g = res.clone();
        }
        res
    }

    pub fn dismiss_notification(id: u32) -> bool {
        use windows::UI::Notifications::Management::UserNotificationListener;
        if id == 0 {
            return false;
        }
        let _mta = MtaGuard::enter();
        UserNotificationListener::Current()
            .ok()
            .map(|l| l.RemoveNotification(id).is_ok())
            .unwrap_or(false)
    }

    pub fn clear_notifications() -> bool {
        use windows::UI::Notifications::Management::UserNotificationListener;
        let _mta = MtaGuard::enter();
        UserNotificationListener::Current()
            .ok()
            .map(|l| l.ClearNotifications().is_ok())
            .unwrap_or(false)
    }
}

#[cfg(not(windows))]
mod platform {
    use super::{NotificationAccessResult, NotificationListResult};

    pub fn request_access() -> NotificationAccessResult {
        NotificationAccessResult {
            supported: false,
            status: "unsupported".into(),
            ok: false,
            message: Some("仅在 Windows 环境下支持读取系统通知".into()),
        }
    }

    pub fn list_notifications() -> NotificationListResult {
        NotificationListResult {
            supported: false,
            access: "unsupported".into(),
            items: Vec::new(),
            message: None,
        }
    }

    pub fn dismiss_notification(_id: u32) -> bool {
        false
    }

    pub fn clear_notifications() -> bool {
        false
    }
}

pub fn request_access() -> NotificationAccessResult {
    let res = platform::request_access();
    notify_access_changed();
    res
}

pub fn list_notifications() -> NotificationListResult {
    platform::list_notifications()
}

pub fn dismiss_notification(id: u32) -> bool {
    platform::dismiss_notification(id)
}

pub fn clear_notifications() -> bool {
    platform::clear_notifications()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_notification_text_strips_controls_and_truncates_utf8() {
        assert_eq!(sanitize_notification_text("Hello\r\n\t  World", 32), "Hello World");
        let long_zh = "这是一条非常长的中文系统通知消息测试文本内容";
        let truncated = sanitize_notification_text(long_zh, 10);
        assert_eq!(truncated.chars().count(), 10);
        assert!(truncated.ends_with('…'));
    }

    #[test]
    fn dedup_and_sort_notifications_orders_newest_first_and_filters_empty() {
        let items = vec![
            GlassNotificationItem {
                id: 1,
                app_name: "WeChat".into(),
                title: "Old".into(),
                body: "msg".into(),
                created_ms: 1000,
            },
            GlassNotificationItem {
                id: 2,
                app_name: "System".into(),
                title: "".into(),
                body: "".into(),
                created_ms: 5000,
            },
            GlassNotificationItem {
                id: 3,
                app_name: "Discord".into(),
                title: "Newest".into(),
                body: "hello".into(),
                created_ms: 3000,
            },
            GlassNotificationItem {
                id: 3,
                app_name: "Discord".into(),
                title: "Duplicate".into(),
                body: "dup".into(),
                created_ms: 3000,
            },
        ];
        let out = dedup_and_sort_notifications(items, 10);
        assert_eq!(out.len(), 2);
        assert_eq!(out[0].id, 3);
        assert_eq!(out[1].id, 1);
    }

    #[test]
    fn bounded_seen_ids_evicts_oldest_only_and_never_reemits_recent_otps() {
        let mut seen = BoundedSeenIds::new(16);
        assert!(!seen.is_seeded());
        seen.seed(1..=16);
        assert!(seen.is_seeded());
        assert!(!seen.insert(16));
        // Inserting 17 evicts oldest (1) while keeping 2..=16 intact
        assert!(seen.insert(17));
        assert!(!seen.insert(2));
        assert!(!seen.insert(16));
        assert!(seen.insert(1));
    }
}
