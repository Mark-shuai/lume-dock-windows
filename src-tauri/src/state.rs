use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, Mutex, MutexGuard};

/// Poison-safe mutex helper so a panic on any background worker can never
/// trigger cascading `panic = "abort"` crashes on unrelated lock acquisitions.
pub trait MutexExt<T> {
    fn lock_ok(&self) -> MutexGuard<'_, T>;
}

impl<T> MutexExt<T> for Mutex<T> {
    #[inline]
    fn lock_ok(&self) -> MutexGuard<'_, T> {
        self.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

pub const DOCK_HEIGHT: i32 = 188;
pub const DOCK_SIDE_GUTTER: i32 = 96;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DockPosition {
    Bottom,
    Top,
    Left,
    Right,
}

impl Default for DockPosition {
    fn default() -> Self {
        Self::Bottom
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DockAlign {
    Start,
    Center,
    End,
}

impl Default for DockAlign {
    fn default() -> Self {
        Self::Center
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DockZOrder {
    Topmost,
    Normal,
    Desktop,
}

impl Default for DockZOrder {
    fn default() -> Self {
        Self::Topmost
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockLayout {
    pub icon_size: i32,
    pub dock_width: i32,
    pub bottom_gap: i32,
    pub position: DockPosition,
    #[serde(default)]
    pub align: DockAlign,
    #[serde(default)]
    pub offset_x: i32,
    #[serde(default)]
    pub offset_y: i32,
    #[serde(default)]
    pub z_order: DockZOrder,
    #[serde(default)]
    pub launcher_width: Option<i32>,
    #[serde(default)]
    pub launcher_fullscreen: Option<bool>,
    /// True only while the in-Dock launcher panel is open; folder/group/editor panels
    /// expand at the regular Dock width so opening them never reflows the Dock strip.
    #[serde(default)]
    pub launcher_open: Option<bool>,
    /// Measured resting visible span of the Dock in DIP (width for horizontal, height for
    /// vertical) so the idle native HWND tightly hugs the visible Dock pill rather than
    /// spanning an oversized transparent rectangle across the screen during screenshots.
    #[serde(default)]
    pub dock_content_span: Option<i32>,
    /// Measured tight resting thickness of the Dock in DIP (height for horizontal, width for
    /// vertical) computed from active icon size, hover effect, labels, and status visibility.
    #[serde(default)]
    pub dock_content_thickness: Option<i32>,
    /// Measured resting span occupied by enabled built-in Dock modules (inline system tray,
    /// inline/floating clock, Dock dashboard widgets, drop shelf, recycle bin, removable drives)
    /// so toggling them on automatically expands the Dock ceiling without clipping modules under
    /// the user's `dock_width` app-strip budget.
    #[serde(default)]
    pub dock_module_span: Option<i32>,
    /// Active CSS side padding around the Dock glass pill in DIP so Smart Dodge trims the
    /// exact visual rim instead of hardcoding 56px gutters.
    #[serde(default)]
    pub dock_side_pad: Option<i32>,
    /// When `Some(true)`, the resting Dock automatically expands up to the display work area
    /// length (`work_area - 16`) so all icons and built-in modules render without wheel scrolling
    /// while still tightly hugging `dock_content_span`. When `Some(false)`, the Dock strictly
    /// respects `dock_width` (%) and enables wheel scrolling when content exceeds it.
    #[serde(default)]
    pub auto_expand_dock: Option<bool>,
}

impl Default for DockLayout {
    fn default() -> Self {
        Self {
            icon_size: 64,
            dock_width: 56,
            bottom_gap: 8,
            position: DockPosition::Bottom,
            align: DockAlign::Center,
            offset_x: 0,
            offset_y: 0,
            z_order: DockZOrder::Topmost,
            launcher_width: None,
            launcher_fullscreen: None,
            launcher_open: None,
            dock_content_span: None,
            dock_content_thickness: None,
            dock_module_span: None,
            dock_side_pad: None,
            auto_expand_dock: None,
        }
    }
}

impl DockLayout {
    pub fn sanitize(self) -> Self {
        Self {
            icon_size: self.icon_size.clamp(24, 128),
            dock_width: self.dock_width.clamp(30, 100),
            bottom_gap: self.bottom_gap.clamp(0, 80),
            position: self.position,
            align: self.align,
            offset_x: self.offset_x.clamp(-400, 400),
            offset_y: self.offset_y.clamp(-400, 400),
            z_order: self.z_order,
            launcher_width: self.launcher_width.map(|w| w.clamp(45, 96)),
            launcher_fullscreen: self.launcher_fullscreen,
            launcher_open: self.launcher_open,
            dock_content_span: self
                .dock_content_span
                .filter(|&v| v >= 120)
                .map(|v| v.clamp(120, 7680)),
            dock_content_thickness: self
                .dock_content_thickness
                .filter(|&v| v >= 64)
                .map(|v| v.clamp(64, 280)),
            dock_module_span: self.dock_module_span.map(|v| v.clamp(0, 4096)),
            dock_side_pad: self
                .dock_side_pad
                .filter(|&v| v >= 8)
                .map(|v| v.clamp(8, 120)),
            auto_expand_dock: self.auto_expand_dock,
        }
    }

    pub fn collapsed_height(&self) -> i32 {
        (DOCK_HEIGHT as f64 + (self.icon_size - 64) as f64 * 1.7).round().max(118.0) as i32
    }

    /// Tight resting thickness used for the idle native Dock HWND when the renderer has
    /// measured exact pill + active hover/label requirements; falls back to `collapsed_height()`.
    pub fn effective_collapsed_thickness(&self) -> i32 {
        self.dock_content_thickness
            .filter(|&h| h >= 64)
            .map(|h| h.clamp(64, 280))
            .unwrap_or_else(|| self.collapsed_height())
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub id: String,
    pub key: String,
    pub label: String,
    pub primary: bool,
    pub scale_factor: f64,
    pub bounds: Rect,
    pub work_area: Rect,
    #[serde(skip)]
    #[cfg_attr(not(windows), allow(dead_code))]
    pub bounds_phys: Option<Rect>,
    #[serde(skip)]
    #[cfg_attr(not(windows), allow(dead_code))]
    pub work_phys: Option<Rect>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplaySnapshot {
    pub mode: String,
    pub active_id: Option<String>,
    pub displays: Vec<DisplayInfo>,
}

pub fn normalize_display_mode(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed == "primary" || trimmed == "cursor" || trimmed == "all" {
        return trimmed.to_string();
    }
    if let Some(rest) = trimmed.strip_prefix("id:") {
        if !rest.is_empty()
            && rest.len() <= 20
            && rest
                .chars()
                .enumerate()
                .all(|(i, c)| c.is_ascii_digit() || (i == 0 && c == '-'))
        {
            return trimmed.to_string();
        }
    }
    "primary".to_string()
}

/// Selects target display using physical cursor coordinates (`bounds_phys`) when
/// available so mixed-DPI multi-monitor layouts (whose scaled DIP bounds can overlap)
/// never flicker or misroute the Dock back to the primary monitor.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn select_display_by_phys<'a>(
    mode: &str,
    displays: &'a [DisplayInfo],
    cursor_phys: Option<Point>,
    current_id: Option<&str>,
) -> Option<&'a DisplayInfo> {
    if displays.is_empty() {
        return None;
    }
    let primary = displays.iter().find(|d| d.primary).unwrap_or(&displays[0]);
    if mode == "primary" || mode == "all" {
        return Some(primary);
    }
    if mode == "cursor" {
        if let Some(pt) = cursor_phys {
            if let Some(found) = displays.iter().find(|d| {
                d.bounds_phys
                    .map(|bp| {
                        pt.x >= bp.x
                            && pt.x < bp.x + bp.width
                            && pt.y >= bp.y
                            && pt.y < bp.y + bp.height
                    })
                    .unwrap_or(false)
            }) {
                return Some(found);
            }
        }
        if let Some(cid) = current_id {
            if let Some(found) = displays.iter().find(|d| d.id == cid) {
                return Some(found);
            }
        }
        return Some(primary);
    }
    if let Some(wanted) = mode.strip_prefix("id:") {
        if let Some(found) = displays.iter().find(|d| d.id == wanted) {
            return Some(found);
        }
    }
    Some(primary)
}

pub fn select_display<'a>(
    mode: &str,
    displays: &'a [DisplayInfo],
    cursor: Option<Point>,
    current_id: Option<&str>,
) -> Option<&'a DisplayInfo> {
    if displays.is_empty() {
        return None;
    }
    let primary = displays.iter().find(|d| d.primary).unwrap_or(&displays[0]);
    if mode == "primary" || mode == "all" {
        return Some(primary);
    }
    if mode == "cursor" {
        if let Some(pt) = cursor {
            if let Some(found) = displays.iter().find(|d| {
                pt.x >= d.bounds.x
                    && pt.x < d.bounds.x + d.bounds.width
                    && pt.y >= d.bounds.y
                    && pt.y < d.bounds.y + d.bounds.height
            }) {
                return Some(found);
            }
        }
        if let Some(cid) = current_id {
            if let Some(found) = displays.iter().find(|d| d.id == cid) {
                return Some(found);
            }
        }
        return Some(primary);
    }
    if let Some(wanted) = mode.strip_prefix("id:") {
        if let Some(found) = displays.iter().find(|d| d.id == wanted) {
            return Some(found);
        }
    }
    Some(primary)
}

pub fn compute_dock_bounds(
    work_area: Rect,
    layout: &DockLayout,
    expanded: bool,
    panel_height: i32,
    popover_open: bool,
) -> Rect {
    let Rect {
        x,
        y,
        width,
        height,
    } = work_area;
    if expanded && layout.launcher_fullscreen.unwrap_or(false) {
        return work_area;
    }
    let is_popover = !expanded && popover_open;
    if !expanded && matches!(layout.position, DockPosition::Left | DockPosition::Right) {
        let base_thickness = layout.effective_collapsed_thickness();
        let dock_thickness = (if is_popover {
            layout.collapsed_height() + 336
        } else {
            base_thickness
        })
        .min((width - 16).max(120));
        let max_win_len = (height - 16).max(120);
        let max_shelf = (height - DOCK_SIDE_GUTTER * 2 - 16).max(460);
        let min_shelf = 420.min(max_shelf);
        let shelf_len = ((height as f64 * layout.dock_width as f64 / 100.0).round() as i32)
            .clamp(min_shelf, max_shelf);
        let module_reserve = if layout.auto_expand_dock == Some(false) {
            0
        } else {
            layout.dock_module_span.unwrap_or(0).clamp(0, max_shelf)
        };
        let base_dock_len = (shelf_len + module_reserve + DOCK_SIDE_GUTTER * 2).min(max_win_len);
        let resting_cap = if layout.auto_expand_dock == Some(true) {
            max_win_len
        } else {
            base_dock_len
        };
        let resting_len = layout
            .dock_content_span
            .filter(|&s| s >= 120)
            .map(|s| s.clamp(120, resting_cap))
            .unwrap_or(base_dock_len);
        let dock_len = if !is_popover {
            resting_len
        } else {
            let min_popover_len = 420.min(resting_cap);
            resting_len.max(min_popover_len)
        };
        let pos_x = match layout.position {
            DockPosition::Left => (x + layout.bottom_gap).min(x + width - dock_thickness - 8),
            DockPosition::Right => (x + width - dock_thickness - layout.bottom_gap).max(x + 8),
            DockPosition::Bottom | DockPosition::Top => x,
        };
        let base_y = match layout.align {
            DockAlign::Start => y + 8,
            DockAlign::Center => y + ((height - dock_len) / 2),
            DockAlign::End => (y + height - dock_len - 8).max(y + 8),
        };
        let max_x = (x + width - dock_thickness).max(x);
        let max_y = (y + height - dock_len).max(y);
        return Rect {
            x: (pos_x + layout.offset_x).clamp(x, max_x),
            y: (base_y + layout.offset_y).clamp(y, max_y),
            width: dock_thickness,
            height: dock_len,
        };
    }

    let max_shelf = (width - DOCK_SIDE_GUTTER * 2 - 16).max(600);
    let min_shelf = 480.min(max_shelf);
    let shelf_width = ((width as f64 * layout.dock_width as f64 / 100.0).round() as i32)
        .clamp(min_shelf, max_shelf);
    let module_reserve = if layout.auto_expand_dock == Some(false) {
        0
    } else {
        layout.dock_module_span.unwrap_or(0).clamp(0, max_shelf)
    };
    let max_win_width = (width - 16).max(120);
    // Only the launcher panel borrows the configured launcher width. Folder stacks, app groups
    // and in-dock dialogs expand vertically at the collapsed Dock width: changing width on open
    // reflowed (and visibly flickered) the Dock strip while the native window grew.
    // When `auto_expand_dock == Some(true)`, the resting Dock can grow freely up to `max_win_width`
    // (full screen work area) so all icons render without wheel scrolling while still hugging
    // `dock_content_span`. When `Some(false)`, `dock_width` (%) strictly caps the Dock span.
    let collapsed_width = (shelf_width + module_reserve + DOCK_SIDE_GUTTER * 2).min(max_win_width);
    let resting_cap = if layout.auto_expand_dock == Some(true) {
        max_win_width
    } else {
        collapsed_width
    };
    let dock_width = if expanded && layout.launcher_open == Some(true) {
        if let Some(lw) = layout.launcher_width {
            let min_launcher = 560.min(max_win_width);
            ((width as f64 * lw.clamp(45, 96) as f64 / 100.0).round() as i32)
                .clamp(min_launcher, max_win_width)
        } else {
            let inner_width = shelf_width.max(720.min(max_shelf));
            (inner_width + DOCK_SIDE_GUTTER * 2).min(max_win_width)
        }
    } else if !expanded {
        let resting_span = layout
            .dock_content_span
            .filter(|&s| s >= 120)
            .map(|s| s.clamp(120, resting_cap))
            .unwrap_or(collapsed_width);
        if is_popover {
            // Keep the Dock's horizontal width & X anchor unchanged when opening a popover
            // (only expanding if an ultra-narrow Dock is narrower than a 420px flyout card),
            // preventing sideways Dock drift and unnecessary wide WebView2 swapchain reallocations.
            let min_popover_w = 420.min(resting_cap);
            resting_span.max(min_popover_w)
        } else {
            resting_span
        }
    } else {
        let content_need = layout.dock_content_span.unwrap_or(0).clamp(0, resting_cap);
        collapsed_width.max(content_need)
    };
    let base_height = if expanded {
        panel_height.clamp(300, 920)
    } else if is_popover {
        (layout.collapsed_height() + 360).max(540)
    } else {
        layout.effective_collapsed_thickness()
    };
    let dock_height = base_height.min((height - 16).max(120));
    let pos_y = if !expanded && layout.position == DockPosition::Top {
        (y + layout.bottom_gap).min(y + height - dock_height - 8)
    } else {
        (y + height - dock_height - layout.bottom_gap).max(y + 8)
    };
    let base_x = if expanded {
        x + ((width - dock_width) / 2)
    } else {
        match layout.align {
            DockAlign::Start => x + 8,
            DockAlign::Center => x + ((width - dock_width) / 2),
            DockAlign::End => (x + width - dock_width - 8).max(x + 8),
        }
    };
    let (final_x, final_y) = if expanded {
        (base_x, pos_y)
    } else {
        let max_x = (x + width - dock_width).max(x);
        let max_y = (y + height - dock_height).max(y);
        (
            (base_x + layout.offset_x).clamp(x, max_x),
            (pos_y + layout.offset_y).clamp(y, max_y),
        )
    };
    Rect {
        x: final_x,
        y: final_y,
        width: dock_width,
        height: dock_height,
    }
}

/// Returns the maximum resting span (in DIP) permitted for the Dock on `work_area` under `layout`.
/// Used by the renderer's viewport-scale self-healing check to distinguish an intentional width/screen
/// cap from a WebView2 zoom or DPI mismatch.
pub fn compute_dock_max_resting_span(work_area: Rect, layout: &DockLayout) -> i32 {
    if matches!(layout.position, DockPosition::Left | DockPosition::Right) {
        let max_win_len = (work_area.height - 16).max(120);
        if layout.auto_expand_dock == Some(true) {
            return max_win_len;
        }
        let max_shelf = (work_area.height - DOCK_SIDE_GUTTER * 2 - 16).max(460);
        let min_shelf = 420.min(max_shelf);
        let shelf_len = ((work_area.height as f64 * layout.dock_width as f64 / 100.0).round() as i32)
            .clamp(min_shelf, max_shelf);
        let module_reserve = if layout.auto_expand_dock == Some(false) {
            0
        } else {
            layout.dock_module_span.unwrap_or(0).clamp(0, max_shelf)
        };
        return (shelf_len + module_reserve + DOCK_SIDE_GUTTER * 2).min(max_win_len);
    }
    let max_win_width = (work_area.width - 16).max(120);
    if layout.auto_expand_dock == Some(true) {
        return max_win_width;
    }
    let max_shelf = (work_area.width - DOCK_SIDE_GUTTER * 2 - 16).max(600);
    let min_shelf = 480.min(max_shelf);
    let shelf_width = ((work_area.width as f64 * layout.dock_width as f64 / 100.0).round() as i32)
        .clamp(min_shelf, max_shelf);
    let module_reserve = if layout.auto_expand_dock == Some(false) {
        0
    } else {
        layout.dock_module_span.unwrap_or(0).clamp(0, max_shelf)
    };
    (shelf_width + module_reserve + DOCK_SIDE_GUTTER * 2).min(max_win_width)
}

/// Computes the visible glass pill rect (excluding transparent magnification
/// headroom and 96px side gutters) in DIP coordinates for Smart Dodge overlap.
pub fn compute_dock_visual_rect(bounds: Rect, layout: &DockLayout) -> Rect {
    let icon_size = layout.icon_size.clamp(24, 128);
    let pill_thickness = (icon_size + 36).min(
        match layout.position {
            DockPosition::Bottom | DockPosition::Top => bounds.height,
            DockPosition::Left | DockPosition::Right => bounds.width,
        }
        .max(48),
    );
    let gutter = layout
        .dock_side_pad
        .map(|p| (p - 12).clamp(4, DOCK_SIDE_GUTTER))
        .unwrap_or(DOCK_SIDE_GUTTER);
    match layout.position {
        DockPosition::Left => {
            let trim_y = if bounds.height > gutter * 2 + 64 { gutter } else { 0 };
            Rect {
                x: bounds.x + 4,
                y: bounds.y + trim_y,
                width: pill_thickness,
                height: (bounds.height - trim_y * 2).max(48),
            }
        }
        DockPosition::Right => {
            let trim_y = if bounds.height > gutter * 2 + 64 { gutter } else { 0 };
            Rect {
                x: bounds.x + bounds.width - pill_thickness - 4,
                y: bounds.y + trim_y,
                width: pill_thickness,
                height: (bounds.height - trim_y * 2).max(48),
            }
        }
        DockPosition::Top => {
            let trim_x = if bounds.width > gutter * 2 + 64 { gutter } else { 0 };
            Rect {
                x: bounds.x + trim_x,
                y: bounds.y + 4,
                width: (bounds.width - trim_x * 2).max(64),
                height: pill_thickness,
            }
        }
        DockPosition::Bottom => {
            let trim_x = if bounds.width > gutter * 2 + 64 { gutter } else { 0 };
            Rect {
                x: bounds.x + trim_x,
                y: bounds.y + bounds.height - pill_thickness - 4,
                width: (bounds.width - trim_x * 2).max(64),
                height: pill_thickness,
            }
        }
    }
}

/// Computes the physical screen rectangle for the standalone hover window preview overlay
/// anchored directly adjacent to the hovered Dock icon and clamped inside the monitor work area.
/// Computes the top-right Glass Notifications overlay bounds (DIP & physical pixels),
/// automatically clearing any active Top Status Bar or Top/Right-docked Dock.
pub fn compute_notifications_rects(
    disp: &DisplayInfo,
    dock_pos: DockPosition,
    top_bar_enabled: bool,
) -> (Rect, Rect) {
    let sf = disp.scale_factor.max(0.5);
    let wa = disp.work_area;
    let w = 384.min((wa.width - 16).max(240));
    let right_margin = if dock_pos == DockPosition::Right { 96 } else { 6 };
    let top_margin = if dock_pos == DockPosition::Top {
        98
    } else if top_bar_enabled {
        40
    } else {
        12
    };
    let max_h = (wa.height - top_margin - 16).max(220);
    let h = 560.min(max_h);
    let dip_rect = Rect {
        x: (wa.x + wa.width - w - right_margin).max(wa.x + 8),
        y: wa.y + top_margin,
        width: w,
        height: h,
    };
    let phys_rect = if let Some(wp) = disp.work_phys {
        let rel_x = ((dip_rect.x - wa.x) as f64 * sf).round() as i32;
        let rel_y = ((dip_rect.y - wa.y) as f64 * sf).round() as i32;
        Rect {
            x: wp.x + rel_x,
            y: wp.y + rel_y,
            width: (dip_rect.width as f64 * sf).round() as i32,
            height: (dip_rect.height as f64 * sf).round() as i32,
        }
    } else {
        Rect {
            x: (dip_rect.x as f64 * sf).round() as i32,
            y: (dip_rect.y as f64 * sf).round() as i32,
            width: (dip_rect.width as f64 * sf).round() as i32,
            height: (dip_rect.height as f64 * sf).round() as i32,
        }
    };
    (dip_rect, phys_rect)
}

pub fn compute_preview_window_rect(
    work_area: Rect,
    anchor: Rect,
    preview_w: i32,
    preview_h: i32,
    position: DockPosition,
    gap: i32,
) -> Rect {
    let margin = (gap / 2).max(6);
    let w = preview_w.max(120).min((work_area.width - margin * 2).max(120));
    let h = preview_h.max(100).min((work_area.height - margin * 2).max(100));
    let min_x = work_area.x + margin;
    let max_x = (work_area.x + work_area.width - w - margin).max(min_x);
    let min_y = work_area.y + margin;
    let max_y = (work_area.y + work_area.height - h - margin).max(min_y);
    let (raw_x, raw_y) = match position {
        DockPosition::Bottom => (anchor.x + (anchor.width - w) / 2, anchor.y - h - gap),
        DockPosition::Top => (anchor.x + (anchor.width - w) / 2, anchor.y + anchor.height + gap),
        DockPosition::Left => (anchor.x + anchor.width + gap, anchor.y + (anchor.height - h) / 2),
        DockPosition::Right => (anchor.x - w - gap, anchor.y + (anchor.height - h) / 2),
    };
    Rect {
        x: raw_x.clamp(min_x, max_x),
        y: raw_y.clamp(min_y, max_y),
        width: w,
        height: h,
    }
}

/// Computes the CSS `transform-origin` percentage (`originX%`, `originY%`) inside the visible
/// calendar glass card pointing directly at the center of the elliptical Dock clock anchor, so the
/// calendar emerges out of and collapses symmetrically back into the exact clock pill even when
/// clamped near screen edges.
pub fn compute_calendar_origin_pct(
    anchor: Rect,
    popup: Rect,
    position: DockPosition,
    scale_factor: f64,
) -> (f64, f64) {
    let sf = scale_factor.max(0.5);
    let side_pad = 14.0 * sf;
    match position {
        DockPosition::Bottom | DockPosition::Top => {
            let card_w = (popup.width as f64 - side_pad * 2.0).max(1.0);
            let anchor_cx = anchor.x as f64 + anchor.width as f64 * 0.5;
            let rel_x = anchor_cx - (popup.x as f64 + side_pad);
            let ox = (rel_x / card_w * 100.0).clamp(10.0, 90.0);
            let oy = if position == DockPosition::Bottom { 100.0 } else { 0.0 };
            (ox, oy)
        }
        DockPosition::Left | DockPosition::Right => {
            let card_h = (popup.height as f64 - side_pad * 2.0).max(1.0);
            let anchor_cy = anchor.y as f64 + anchor.height as f64 * 0.5;
            let rel_y = anchor_cy - (popup.y as f64 + side_pad);
            let ox = if position == DockPosition::Left { 0.0 } else { 100.0 };
            let oy = (rel_y / card_h * 100.0).clamp(12.0, 88.0);
            (ox, oy)
        }
    }
}

/// Determines whether the transparent Dock window should pass mouse events
/// through (`true`) to underlying Windows apps or capture them (`false`).
///
/// Operates entirely in **physical pixels** so Windows OS DPI (e.g. 125%) and
/// Chromium/WebView2 text scaling (e.g. 142.5% DPR) never drift out of sync.
/// Uses live window-relative physical hit rects reported by the renderer
/// (`rect * devicePixelRatio`), falling back to the scaled geometric pill rect
/// before first paint. Once the user hovers into the interactive zone, an
/// asymmetric hover cushion expands in the magnification direction so rising
/// magnified icons and tooltips never flicker or drop hover.
#[cfg_attr(not(windows), allow(dead_code))]
pub fn should_ignore_cursor_events(
    cursor_phys: Point,
    dock_bounds_phys: Rect,
    hit_rects_phys: &[Rect],
    scale_factor: f64,
    layout: &DockLayout,
    currently_interactive: bool,
    dragging_lbutton: bool,
    modal_open: bool,
) -> bool {
    if modal_open {
        return false;
    }
    let sf = scale_factor.clamp(0.5, 4.0);
    let sp = |dip: i32| ((dip as f64) * sf).round() as i32;
    let outer = sp(8);
    let lx = cursor_phys.x - dock_bounds_phys.x;
    let ly = cursor_phys.y - dock_bounds_phys.y;
    if lx < -outer
        || ly < -outer
        || lx > dock_bounds_phys.width + outer
        || ly > dock_bounds_phys.height + outer
    {
        return true;
    }

    let (pad_left, pad_top, pad_right, pad_bottom) = if currently_interactive {
        match layout.position {
            DockPosition::Bottom => (sp(44), sp(56), sp(44), sp(24)),
            DockPosition::Top => (sp(44), sp(16), sp(44), sp(56)),
            DockPosition::Left => (sp(16), sp(44), sp(56), sp(44)),
            DockPosition::Right => (sp(56), sp(44), sp(16), sp(44)),
        }
    } else if dragging_lbutton {
        (sp(16), sp(20), sp(16), sp(16))
    } else {
        (sp(4), sp(4), sp(4), sp(4))
    };

    let hit_contains = |r: Rect| -> bool {
        if r.width <= 0 || r.height <= 0 {
            return false;
        }
        lx >= r.x - pad_left
            && lx <= r.x + r.width + pad_right
            && ly >= r.y - pad_top
            && ly <= r.y + r.height + pad_bottom
    };

    if !hit_rects_phys.is_empty() {
        return !hit_rects_phys.iter().copied().any(hit_contains);
    }

    // Fallback: scale the geometric visual pill into window-local physical pixels
    let bounds_dip = Rect {
        x: 0,
        y: 0,
        width: ((dock_bounds_phys.width as f64) / sf).round() as i32,
        height: ((dock_bounds_phys.height as f64) / sf).round() as i32,
    };
    let pill_dip = compute_dock_visual_rect(bounds_dip, layout);
    let local_pill_phys = Rect {
        x: sp(pill_dip.x),
        y: sp(pill_dip.y),
        width: sp(pill_dip.width),
        height: sp(pill_dip.height),
    };
    !hit_contains(local_pill_phys)
}

#[derive(Debug, Clone)]
pub struct AutoHidePolicy {
    pub hide_delay_ms: u64,
    pub reveal_hold_ms: u64,
    pub edge_size: i32,
    pub side_slop: i32,
    away_since: Option<u64>,
    hold_until: u64,
    edge_since: Option<u64>,
}

impl Default for AutoHidePolicy {
    fn default() -> Self {
        Self {
            hide_delay_ms: 700,
            reveal_hold_ms: 1000,
            edge_size: 6,
            side_slop: 12,
            away_since: None,
            hold_until: 0,
            edge_since: None,
        }
    }
}

impl AutoHidePolicy {
    /// macOS-style fullscreen peek timing: short dwell at the hidden screen edge before
    /// revealing, and a quick hide once the pointer leaves the dock or its edge band.
    pub fn screen_peek() -> Self {
        Self {
            hide_delay_ms: 420,
            reveal_hold_ms: 420,
            edge_size: 6,
            side_slop: 14,
            away_since: None,
            hold_until: 0,
            edge_since: None,
        }
    }

    pub fn reset(&mut self) {
        self.away_since = None;
        self.hold_until = 0;
        self.edge_since = None;
    }

    /// Fullscreen / maximized-window variant of `update`: the reveal strip spans the entire
    /// docked screen edge (bottom/left/right/top) instead of only the dock's own span, and the
    /// pointer must rest on that edge briefly before the dock peeks back out.
    pub fn update_screen_edge(
        &mut self,
        cursor: Point,
        bounds: Rect,
        display: Rect,
        work_area: Rect,
        visible: bool,
        now_ms: u64,
        position: DockPosition,
        dwell_ms: u64,
    ) -> bool {
        let on_display = cursor.x >= display.x
            && cursor.x <= display.x + display.width
            && cursor.y >= display.y
            && cursor.y <= display.y + display.height;
        let edge = self.edge_size;
        let at_edge = on_display
            && match position {
                DockPosition::Left => cursor.x <= work_area.x + edge,
                DockPosition::Right => cursor.x >= work_area.x + work_area.width - edge,
                DockPosition::Top => cursor.y <= work_area.y + edge,
                DockPosition::Bottom => cursor.y >= work_area.y + work_area.height - edge,
            };
        let retained = visible
            && on_display
            && cursor.x >= bounds.x - self.side_slop
            && cursor.x < bounds.x + bounds.width + self.side_slop
            && cursor.y >= bounds.y - self.side_slop
            && cursor.y < bounds.y + bounds.height + self.side_slop;

        if !visible {
            // If we just triggered a reveal and the async main-thread `win.show()` is still
            // in flight, keep the reveal alive during the short hold window so a quick upward
            // flick toward a Dock icon cannot cancel the reveal before the window paints.
            if now_ms < self.hold_until {
                return true;
            }
            if !at_edge {
                self.edge_since = None;
                self.away_since = None;
                return false;
            }
            let since = *self.edge_since.get_or_insert(now_ms);
            if now_ms.saturating_sub(since) < dwell_ms {
                return false;
            }
            self.hold_until = now_ms.saturating_add(self.reveal_hold_ms);
            self.away_since = None;
            return true;
        }
        self.edge_since = None;
        if at_edge || retained {
            self.away_since = None;
            return true;
        }
        let away = *self.away_since.get_or_insert(now_ms);
        now_ms < self.hold_until || now_ms.saturating_sub(away) < self.hide_delay_ms
    }

    pub fn update(
        &mut self,
        cursor: Point,
        bounds: Rect,
        display: Rect,
        work_area: Rect,
        visible: bool,
        now_ms: u64,
        position: DockPosition,
    ) -> bool {
        let on_display = cursor.x >= display.x
            && cursor.x <= display.x + display.width
            && cursor.y >= display.y
            && cursor.y <= display.y + display.height;
        // Slamming the pointer straight onto the physical screen edge (<= 2 DIP) reveals the
        // hidden Dock anywhere along that docked edge (matching macOS Dock & Windows taskbar),
        // while work-area boundary triggers stay generously centered around the Dock span.
        let span_pad = 64;
        let (at_edge, retained) = match position {
            DockPosition::Left => {
                let within_y = cursor.y >= bounds.y - span_pad && cursor.y < bounds.y + bounds.height + span_pad;
                let hard_screen_edge = on_display && cursor.x <= display.x + 2;
                let edge = hard_screen_edge
                    || (on_display
                        && within_y
                        && ((cursor.x - work_area.x).abs() <= self.edge_size
                            || cursor.x <= display.x + self.edge_size));
                let ret = visible
                    && on_display
                    && cursor.y >= bounds.y - self.side_slop
                    && cursor.y < bounds.y + bounds.height + self.side_slop
                    && cursor.x <= bounds.x + bounds.width + self.side_slop;
                (edge, ret)
            }
            DockPosition::Right => {
                let within_y = cursor.y >= bounds.y - span_pad && cursor.y < bounds.y + bounds.height + span_pad;
                let hard_screen_edge = on_display && cursor.x >= display.x + display.width - 2;
                let edge = hard_screen_edge
                    || (on_display
                        && within_y
                        && ((cursor.x - (work_area.x + work_area.width)).abs() <= self.edge_size
                            || cursor.x >= display.x + display.width - self.edge_size));
                let ret = visible
                    && on_display
                    && cursor.y >= bounds.y - self.side_slop
                    && cursor.y < bounds.y + bounds.height + self.side_slop
                    && cursor.x >= bounds.x - self.side_slop;
                (edge, ret)
            }
            DockPosition::Top => {
                let within_x = cursor.x >= bounds.x - span_pad && cursor.x < bounds.x + bounds.width + span_pad;
                // On Windows 11 26H2 with Microsoft's native Top Taskbar (`work_area.y > display.y + 4`),
                // the physical top edge `display.y..work_area.y` belongs to `Shell_TrayWnd`. Trigger reveal
                // cleanly along the work-area top edge within the dock span instead of fighting the Top Taskbar.
                let has_top_inset = work_area.y > display.y + 4;
                let hard_screen_edge = !has_top_inset && on_display && cursor.y <= display.y + 2;
                let edge = hard_screen_edge
                    || (on_display
                        && within_x
                        && ((cursor.y - work_area.y).abs() <= self.edge_size
                            || (!has_top_inset && cursor.y <= display.y + self.edge_size)));
                let ret = visible
                    && on_display
                    && cursor.x >= bounds.x - self.side_slop
                    && cursor.x < bounds.x + bounds.width + self.side_slop
                    && cursor.y <= bounds.y + bounds.height + self.side_slop;
                (edge, ret)
            }
            DockPosition::Bottom => {
                let within_x = cursor.x >= bounds.x - span_pad && cursor.x < bounds.x + bounds.width + span_pad;
                let hard_screen_edge = on_display && cursor.y >= display.y + display.height - 2;
                let edge = hard_screen_edge
                    || (on_display
                        && within_x
                        && ((cursor.y - (work_area.y + work_area.height)).abs() <= self.edge_size
                            || cursor.y >= display.y + display.height - self.edge_size));
                let ret = visible
                    && on_display
                    && cursor.x >= bounds.x - self.side_slop
                    && cursor.x < bounds.x + bounds.width + self.side_slop
                    && cursor.y >= bounds.y - self.side_slop;
                (edge, ret)
            }
        };

        if at_edge || retained {
            self.away_since = None;
            if !visible {
                self.hold_until = now_ms.saturating_add(self.reveal_hold_ms);
            }
            return true;
        }
        if !visible {
            if now_ms < self.hold_until {
                return true;
            }
            self.away_since = None;
            return false;
        }
        let away = *self.away_since.get_or_insert(now_ms);
        now_ms < self.hold_until || now_ms.saturating_sub(away) < self.hide_delay_ms
    }
}

#[derive(Debug, Default, Clone)]
pub struct FullscreenPolicy {
    active: bool,
    revealed: bool,
}

impl FullscreenPolicy {
    pub fn update(&mut self, active: bool) {
        self.active = active;
        if !active {
            self.revealed = false;
        }
    }

    pub fn reveal(&mut self) {
        if self.active {
            self.revealed = true;
        }
    }

    pub fn set_revealed(&mut self, revealed: bool) {
        self.revealed = self.active && revealed;
    }

    pub fn is_active(&self) -> bool {
        self.active
    }

    pub fn is_revealed(&self) -> bool {
        self.active && self.revealed
    }

    pub fn should_hide(&self) -> bool {
        self.active && !self.revealed
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeErrorEntry {
    pub at: String,
    pub source: String,
    pub message: String,
}

#[derive(Debug, Default, Clone)]
pub struct MirrorDockRuntime {
    pub display_id: String,
    pub expanded: bool,
    pub popover_open: bool,
    pub panel_height: i32,
    pub dock_bounds_phys: Option<Rect>,
    pub dock_scale_factor: f64,
    pub hit_rects_phys: Vec<Rect>,
    pub hit_rects_version: u64,
    pub auto_hide_policy: AutoHidePolicy,
    pub dodge_occluded: bool,
    /// Fullscreen / maximized-window dock hiding (macOS-style edge peek).
    pub fullscreen_policy: FullscreenPolicy,
    /// True when the foreground window strictly fills the monitor (exclusive/borderless fullscreen
    /// game or F11 video), suppressing accidental bottom-edge peeks while gaming.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub strict_fullscreen: bool,
    pub peek_policy: AutoHidePolicy,
    #[cfg_attr(not(windows), allow(dead_code))]
    pub last_ignore_cursor: Option<bool>,
}

#[derive(Debug, Default)]
pub struct RuntimeState {
    pub layout: DockLayout,
    pub expanded: bool,
    pub popover_open: bool,
    /// Disabled by default so the idle Dock HWND tightly hugs the visible Dock pill (never
    /// leaving a giant 540 DIP invisible rectangle for screenshot tools); hover window previews
    /// live in an independent `preview` overlay window that stays `SW_HIDE` when unused.
    pub popover_headroom: bool,
    /// True while the standalone `preview` window is visible so auto-hide & smart-dodge pause.
    pub preview_open: bool,
    pub preview_ready: bool,
    pub preview_anim_gen: u64,
    pub preview_rect: Option<(Rect, Rect)>,
    pub last_preview_payload: Option<serde_json::Value>,
    /// True while the standalone zero-drift `calendar` popover window is visible.
    pub calendar_open: bool,
    pub calendar_ready: bool,
    pub calendar_anim_gen: u64,
    pub calendar_shown_ms: u64,
    pub calendar_last_blur_ms: u64,
    pub calendar_rect: Option<(Rect, Rect)>,
    pub last_calendar_payload: Option<serde_json::Value>,
    pub panel_height: i32,
    pub auto_hide: bool,
    pub dodge_window: bool,
    pub hide_taskbar: bool,
    pub taskbar_mode: String,
    pub taskbar_appearance: String,
    pub taskbar_appearance_dark: bool,
    pub top_bar_enabled: bool,
    pub top_bar_all_displays: bool,
    pub top_bar_height: i32,
    pub desktop_widgets_enabled: bool,
    pub widgets_bounds_phys: Option<Rect>,
    pub widgets_hit_rects_phys: Vec<Rect>,
    pub glass_notifications_enabled: bool,
    pub notifications_bounds_phys: Option<Rect>,
    pub notifications_hit_rects_phys: Vec<Rect>,
    pub snap_zones_enabled: bool,
    pub snap_zones_layout: String,
    pub snap_zones_ratio: u8,
    #[cfg_attr(not(windows), allow(dead_code))]
    pub game_mode_active: bool,
    pub boss_hidden: bool,
    pub boss_key: String,
    pub clipboard_history_enabled: bool,
    pub screenshot_flyin_enabled: bool,
    pub download_flyin_enabled: bool,
    pub otp_capture_enabled: bool,
    pub glass_alt_tab_enabled: bool,
    pub try_mode: bool,
    pub auto_wallpaper_accent: bool,
    pub drop_notch_enabled: bool,
    pub dodge_occluded: bool,
    pub fullscreen_hide: bool,
    pub dodge_exclude_apps: Arc<Vec<String>>,
    pub context_menu_open: bool,
    pub settings_open: bool,
    pub settings_focused: bool,
    pub settings_preview_until_ms: u64,
    pub power_paused: bool,
    pub media_enabled: bool,
    pub display_mode: String,
    pub current_display_id: Option<String>,
    pub launcher_shortcut: String,
    pub slot_shortcut_mode: String,
    pub auto_hide_policy: AutoHidePolicy,
    pub fullscreen_policy: FullscreenPolicy,
    /// Dock-only immersive hiding for maximized windows (does not hide the top bar).
    pub dock_immersive: FullscreenPolicy,
    pub dock_peek_policy: AutoHidePolicy,
    pub top_bar_fullscreen_policy: FullscreenPolicy,
    pub recent_errors: VecDeque<RuntimeErrorEntry>,
    pub settings_backdrop: String,
    pub settings_dark: bool,
    pub settings_phys_bounds: Option<(i32, i32, u32, u32)>,
    pub dock_bounds_phys: Option<Rect>,
    pub top_bar_bounds_phys: Option<Rect>,
    pub dock_scale_factor: f64,
    pub hit_rects_phys: Vec<Rect>,
    pub hit_rects_version: u64,
    pub mirrors: HashMap<String, MirrorDockRuntime>,
}

impl RuntimeState {
    pub fn new() -> Self {
        Self {
            popover_headroom: false,
            panel_height: 600,
            top_bar_height: 32,
            snap_zones_layout: "code-browse".to_string(),
            snap_zones_ratio: 65,
            fullscreen_hide: true,
            display_mode: "primary".to_string(),
            taskbar_mode: "off".to_string(),
            taskbar_appearance: "default".to_string(),
            taskbar_appearance_dark: true,
            launcher_shortcut: "CommandOrControl+Alt+Space".to_string(),
            slot_shortcut_mode: "off".to_string(),
            settings_backdrop: "mica".to_string(),
            settings_dark: true,
            dock_scale_factor: 1.0,
            drop_notch_enabled: true,
            dock_peek_policy: AutoHidePolicy::screen_peek(),
            ..Default::default()
        }
    }

    pub fn is_effective_auto_hide(&self) -> bool {
        self.auto_hide || (self.dodge_window && self.dodge_occluded)
    }

    /// True only while the Settings window is actively focused or the user just modified a
    /// setting (live preview grace). Once the user switches to a maximized browser/game,
    /// Settings in the background must NOT hold Dock/Top Bar forced open over that window.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub fn is_settings_preview_active(&self, now_ms: u64) -> bool {
        self.settings_open && (self.settings_focused || now_ms < self.settings_preview_until_ms)
    }

    pub fn record_error(&mut self, source: &str, message: &str) {
        let entry = RuntimeErrorEntry {
            at: iso_timestamp_now(),
            source: source.chars().take(64).collect(),
            message: redact_text(message).chars().take(320).collect(),
        };
        self.recent_errors.push_back(entry);
        while self.recent_errors.len() > 20 {
            self.recent_errors.pop_front();
        }
    }
}

/// Computes logical DIP & physical pixel rects for the standalone Top Status Bar (`topbar`).
/// Preserves expanded flyout height (`32..=520`) and automatically sits right below a top-docked
/// native Windows taskbar when `work_area.y > bounds.y` (avoiding overlap on non-default setups).
#[cfg_attr(not(windows), allow(dead_code))]
pub fn compute_top_bar_rects(disp: &DisplayInfo, raw_height: i32) -> (Rect, Rect) {
    compute_top_bar_rects_with_base(disp, raw_height, None)
}

/// Variant of `compute_top_bar_rects` that anchors the top bar at `base_top_phys` whenever Lume Dock
/// itself has reserved the monitor's top work area, preventing downward drift on repeated syncs.
pub fn compute_top_bar_rects_with_base(
    disp: &DisplayInfo,
    raw_height: i32,
    base_top_phys: Option<i32>,
) -> (Rect, Rect) {
    let sf = disp.scale_factor.max(0.5);
    let bar_h = raw_height.clamp(32, 520);
    let (top_y_dip, top_y_phys_override) = if let Some(base_y_phys) = base_top_phys {
        let bp_y = disp
            .bounds_phys
            .map(|bp| bp.y)
            .unwrap_or_else(|| ((disp.bounds.y as f64) * sf).round() as i32);
        let offset_dip = (((base_y_phys - bp_y) as f64) / sf).round() as i32;
        (disp.bounds.y + offset_dip.max(0), Some(base_y_phys))
    } else if disp.work_area.y > disp.bounds.y && disp.work_area.y - disp.bounds.y <= 140 {
        (disp.work_area.y, None)
    } else {
        (disp.bounds.y, None)
    };
    let max_h_dip = (disp.bounds.y + disp.bounds.height - top_y_dip).max(32);
    let clamped_h = bar_h.min(max_h_dip);
    let dip_rect = Rect {
        x: disp.bounds.x,
        y: top_y_dip,
        width: disp.bounds.width.max(320),
        height: clamped_h,
    };
    let phys_rect = if let Some(bp) = disp.bounds_phys {
        let top_y_phys = if let Some(ov) = top_y_phys_override {
            ov
        } else if let Some(wp) = disp.work_phys {
            if wp.y > bp.y && wp.y - bp.y <= (140.0 * sf).round() as i32 {
                wp.y
            } else {
                bp.y
            }
        } else {
            bp.y + (((top_y_dip - disp.bounds.y) as f64) * sf).round() as i32
        };
        Rect {
            x: bp.x,
            y: top_y_phys,
            width: bp.width.max(320),
            height: ((clamped_h as f64) * sf).round() as i32,
        }
    } else {
        Rect {
            x: ((dip_rect.x as f64) * sf).round() as i32,
            y: top_y_phys_override.unwrap_or_else(|| ((dip_rect.y as f64) * sf).round() as i32),
            width: ((dip_rect.width as f64) * sf).round() as i32,
            height: ((dip_rect.height as f64) * sf).round() as i32,
        }
    };
    (dip_rect, phys_rect)
}

pub fn iso_timestamp_now() -> String {
    use std::time::{SystemTime, UNIX_EPOCH};
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("unix:{secs}")
}

pub fn redact_text(raw: &str) -> String {
    let mut out = raw.replace(['\r', '\n', '\t'], " ");
    if let Ok(profile) = std::env::var("USERPROFILE").or_else(|_| std::env::var("HOME")) {
        if !profile.is_empty() {
            out = out.replace(&profile, "<USER_HOME>");
        }
    }
    if let Ok(user) = std::env::var("USERNAME").or_else(|_| std::env::var("USER")) {
        if user.len() >= 2 && !user.eq_ignore_ascii_case("public") {
            out = out.replace(&format!("\\{user}\\"), "\\<USER>\\");
        }
    }
    out
}

pub fn normalize_accelerator(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Some(String::new());
    }
    let parts: Vec<&str> = trimmed.split('+').map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
    if parts.len() < 2 || parts.len() > 4 {
        return None;
    }
    let mut mods = Vec::new();
    for m in &parts[..parts.len() - 1] {
        let canonical = match m.to_ascii_lowercase().as_str() {
            "ctrl" | "control" | "commandorcontrol" | "cmdorctrl" => "CommandOrControl",
            "alt" | "option" => "Alt",
            "shift" => "Shift",
            "super" | "meta" | "win" => "Super",
            _ => return None,
        };
        if !mods.contains(&canonical) {
            mods.push(canonical);
        }
    }
    if mods.is_empty() {
        return None;
    }
    let key_raw = parts.last()?.trim();
    let key = if key_raw.eq_ignore_ascii_case("space") {
        "Space".to_string()
    } else if key_raw.eq_ignore_ascii_case("tab") {
        "Tab".to_string()
    } else if key_raw.len() == 1 && key_raw.chars().all(|c| c.is_ascii_alphanumeric()) {
        key_raw.to_ascii_uppercase()
    } else if let Some(rest) = key_raw.strip_prefix('F').or_else(|| key_raw.strip_prefix('f')) {
        let n: u8 = rest.parse().ok()?;
        if (1..=12).contains(&n) {
            format!("F{n}")
        } else {
            return None;
        }
    } else {
        return None;
    };
    mods.push(&key);
    Some(mods.join("+"))
}

pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let clean = raw.trim().strip_prefix('v').unwrap_or(raw.trim());
    let mut parts = clean.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next()?.parse().ok()?;
    let patch_str = parts.next()?.split('-').next()?;
    let patch = patch_str.parse().ok()?;
    if parts.next().is_some() {
        return None;
    }
    Some((major, minor, patch))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dock_bounds_and_visual_rect_handle_all_positions() {
        let wa = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        let bottom_layout = DockLayout::default();
        let b = compute_dock_bounds(wa, &bottom_layout, false, 600, false);
        assert_eq!(b.height, 188);
        assert_eq!(b.y + b.height, 1040 - 8);
        let pill = compute_dock_visual_rect(b, &bottom_layout);
        assert_eq!(pill.height, 100);
        assert_eq!(pill.x, b.x + DOCK_SIDE_GUTTER);

        let pop = compute_dock_bounds(wa, &bottom_layout, false, 600, true);
        assert!(pop.height > b.height);
        assert_eq!(pop.y + pop.height, b.y + b.height);

        let left_layout = DockLayout { position: DockPosition::Left, ..Default::default() };
        let lb = compute_dock_bounds(wa, &left_layout, false, 600, false);
        assert_eq!(lb.x, 8);
        assert_eq!(lb.width, 188);
        let lpop = compute_dock_bounds(wa, &left_layout, false, 600, true);
        assert_eq!(lpop.x, lb.x);
        assert!(lpop.width > lb.width);

        let right_layout = DockLayout { position: DockPosition::Right, ..Default::default() };
        let rb = compute_dock_bounds(wa, &right_layout, false, 600, false);
        let rpop = compute_dock_bounds(wa, &right_layout, false, 600, true);
        assert_eq!(rpop.x + rpop.width, rb.x + rb.width);
        assert!(rpop.width > rb.width);

        // Ultrawide displays can stretch well beyond the legacy 1080px cap.
        let ultrawide = Rect { x: 0, y: 0, width: 3440, height: 1400 };
        let wide_layout = DockLayout { dock_width: 96, ..Default::default() };
        let wb = compute_dock_bounds(ultrawide, &wide_layout, false, 600, false);
        assert!(wb.width > 3000 && wb.width <= ultrawide.width - 16);

        // Custom launcher width & height scale cleanly and clamp to display work area.
        let compact_launcher = DockLayout { launcher_width: Some(50), launcher_open: Some(true), ..Default::default() };
        let cl = compute_dock_bounds(wa, &compact_launcher, true, 520, false);
        assert_eq!(cl.width, 960);
        assert_eq!(cl.height, 520);
        let tall_launcher = DockLayout { launcher_width: Some(90), launcher_open: Some(true), ..Default::default() };
        let tl = compute_dock_bounds(wa, &tall_launcher, true, 900, false);
        assert_eq!(tl.width, 1728);
        assert_eq!(tl.height, 900);

        // Folder/group popovers keep the collapsed Dock width even though the launcher width is configured.
        let popover_layout = DockLayout { dock_width: 56, launcher_width: Some(68), ..Default::default() };
        let base_bounds = compute_dock_bounds(wa, &popover_layout, false, 480, false);
        let stack_bounds = compute_dock_bounds(wa, &popover_layout, true, 480, false);
        assert_eq!(stack_bounds.width, base_bounds.width);
        assert_eq!(stack_bounds.x, base_bounds.x);
        assert!(stack_bounds.height > base_bounds.height);
        assert_eq!(stack_bounds.y + stack_bounds.height, base_bounds.y + base_bounds.height);

        // Fullscreen Launchpad fills the entire display work area when expanded,
        // while leaving the collapsed Dock untouched.
        let fs_launcher = DockLayout { launcher_fullscreen: Some(true), ..Default::default() };
        assert_eq!(compute_dock_bounds(wa, &fs_launcher, true, 900, false), wa);
        assert_eq!(compute_dock_bounds(ultrawide, &fs_launcher, true, 900, false), ultrawide);
        assert_eq!(compute_dock_bounds(wa, &fs_launcher, false, 900, false).height, 188);

        // Top docking anchors at top work area edge and places visual pill at the top.
        let top_layout = DockLayout { position: DockPosition::Top, bottom_gap: 8, ..Default::default() };
        let tb = compute_dock_bounds(wa, &top_layout, false, 600, false);
        assert_eq!(tb.y, 8);
        assert_eq!(tb.height, 188);
        let top_pill = compute_dock_visual_rect(tb, &top_layout);
        assert_eq!(top_pill.y, tb.y + 4);
    }

    #[test]
    fn select_display_by_phys_handles_mixed_dpi_without_dip_overlap() {
        // Primary 1920x1080 @ 100% (DIP [0, 1920)) + Secondary 2560x1440 @ 150% on right
        // (phys [1920, 4480), naive DIP x=1920/1.5=1280 overlaps primary!)
        let displays = vec![
            DisplayInfo {
                id: "1".into(),
                key: "id:1".into(),
                label: "Primary".into(),
                primary: true,
                scale_factor: 1.0,
                bounds: Rect { x: 0, y: 0, width: 1920, height: 1080 },
                work_area: Rect { x: 0, y: 0, width: 1920, height: 1040 },
                bounds_phys: Some(Rect { x: 0, y: 0, width: 1920, height: 1080 }),
                work_phys: Some(Rect { x: 0, y: 0, width: 1920, height: 1040 }),
            },
            DisplayInfo {
                id: "2".into(),
                key: "id:2".into(),
                label: "Secondary".into(),
                primary: false,
                scale_factor: 1.5,
                bounds: Rect { x: 1280, y: 0, width: 1707, height: 960 },
                work_area: Rect { x: 1280, y: 0, width: 1707, height: 920 },
                bounds_phys: Some(Rect { x: 1920, y: 0, width: 2560, height: 1440 }),
                work_phys: Some(Rect { x: 1920, y: 0, width: 2560, height: 1380 }),
            },
        ];
        let on_sec = select_display_by_phys("cursor", &displays, Some(Point { x: 2100, y: 500 }), Some("1"));
        assert_eq!(on_sec.map(|d| d.id.as_str()), Some("2"));
        let on_pri = select_display_by_phys("cursor", &displays, Some(Point { x: 1500, y: 500 }), Some("2"));
        assert_eq!(on_pri.map(|d| d.id.as_str()), Some("1"));
    }

    #[test]
    fn fullscreen_screen_edge_peek_dwells_and_hides_after_leaving() {
        let mut p = AutoHidePolicy::screen_peek();
        let display = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        // Native taskbar on top: work area sits below it; the hidden edge is the work-area bottom.
        let wa = Rect { x: 0, y: 40, width: 1920, height: 1040 };
        let bounds = Rect { x: 400, y: 884, width: 1120, height: 188 };

        // Anywhere on the display away from the edge keeps the dock hidden.
        assert!(!p.update_screen_edge(Point { x: 700, y: 600 }, bounds, display, wa, false, 1000, DockPosition::Bottom, 120));
        // Touching the bottom edge must rest there briefly before peeking.
        assert!(!p.update_screen_edge(Point { x: 100, y: 1079 }, bounds, display, wa, false, 1100, DockPosition::Bottom, 120));
        assert!(!p.update_screen_edge(Point { x: 100, y: 1079 }, bounds, display, wa, false, 1200, DockPosition::Bottom, 120));
        assert!(p.update_screen_edge(Point { x: 100, y: 1079 }, bounds, display, wa, false, 1220, DockPosition::Bottom, 120));
        // Moving away from the edge briefly is forgiven, then it tucks away again.
        assert!(p.update_screen_edge(Point { x: 700, y: 600 }, bounds, display, wa, true, 1300, DockPosition::Bottom, 120));
        assert!(p.update_screen_edge(Point { x: 700, y: 600 }, bounds, display, wa, true, 1650, DockPosition::Bottom, 120));
        assert!(!p.update_screen_edge(Point { x: 700, y: 600 }, bounds, display, wa, true, 1750, DockPosition::Bottom, 120));
        // Moving the pointer onto the revealed Dock keeps it out.
        assert!(p.update_screen_edge(Point { x: 800, y: 950 }, bounds, display, wa, true, 2000, DockPosition::Bottom, 120));
        // Leaving the Dock hides it after the delay.
        assert!(p.update_screen_edge(Point { x: 800, y: 500 }, bounds, display, wa, true, 2100, DockPosition::Bottom, 120));
        assert!(!p.update_screen_edge(Point { x: 800, y: 500 }, bounds, display, wa, true, 2600, DockPosition::Bottom, 120));

        // Left-docked layout reveals from the left screen edge anywhere along its height.
        let mut left = AutoHidePolicy::screen_peek();
        let left_bounds = Rect { x: 8, y: 300, width: 188, height: 640 };
        assert!(!left.update_screen_edge(Point { x: 0, y: 120 }, left_bounds, display, display, false, 0, DockPosition::Left, 120));
        assert!(left.update_screen_edge(Point { x: 1, y: 120 }, left_bounds, display, display, false, 150, DockPosition::Left, 120));
        assert!(left.update_screen_edge(Point { x: 80, y: 500 }, left_bounds, display, display, true, 400, DockPosition::Left, 120));
        assert!(left.update_screen_edge(Point { x: 900, y: 500 }, left_bounds, display, display, true, 1000, DockPosition::Left, 120));
        assert!(!left.update_screen_edge(Point { x: 900, y: 500 }, left_bounds, display, display, true, 1500, DockPosition::Left, 120));
    }

    #[test]
    fn fullscreen_policy_tracks_active_and_revealed_states() {
        let mut p = FullscreenPolicy::default();
        assert!(!p.is_active());
        assert!(!p.should_hide());
        p.update(true);
        assert!(p.is_active());
        assert!(p.should_hide());
        p.set_revealed(true);
        assert!(!p.should_hide());
        // Re-entering active state keeps the peek, leaving clears it.
        p.update(true);
        assert!(p.is_revealed());
        p.update(false);
        assert!(!p.is_active());
        assert!(!p.is_revealed());
        p.update(true);
        assert!(p.should_hide(), "a fresh fullscreen entry starts tucked away");
    }

    #[test]
    fn auto_hide_policy_reveals_on_edge_and_holds_brief_overshoot() {
        let mut p = AutoHidePolicy::default();
        let display = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let wa = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        let bounds = Rect { x: 400, y: 844, width: 1120, height: 188 };
        assert!(!p.update(Point { x: 500, y: 500 }, bounds, display, wa, false, 0, DockPosition::Bottom));
        assert!(p.update(Point { x: 500, y: 1039 }, bounds, display, wa, false, 100, DockPosition::Bottom));
        assert!(p.update(Point { x: 0, y: 0 }, bounds, display, wa, true, 120, DockPosition::Bottom));
        assert!(p.update(Point { x: 0, y: 0 }, bounds, display, wa, true, 900, DockPosition::Bottom));
        assert!(!p.update(Point { x: 0, y: 0 }, bounds, display, wa, true, 1200, DockPosition::Bottom));
        // Slamming to the physical bottom edge anywhere along the screen (even outside narrow dock span,
        // or exact display.height from DPI rounding) wakes the hidden Dock reliably.
        assert!(p.update(Point { x: 80, y: 1080 }, bounds, display, wa, false, 1500, DockPosition::Bottom));
    }

    #[test]
    fn accelerator_and_semver_parsers_stay_strict() {
        assert_eq!(normalize_accelerator("Ctrl+Alt+Space").as_deref(), Some("CommandOrControl+Alt+Space"));
        assert_eq!(normalize_accelerator("").as_deref(), Some(""));
        assert_eq!(normalize_accelerator("Space"), None);
        assert_eq!(parse_semver("v0.14.0"), Some((0, 14, 0)));
        assert_eq!(parse_semver("bad"), None);
    }

    #[test]
    fn click_through_passes_transparent_headroom_and_captures_pill_and_magnification() {
        let layout = DockLayout::default();
        let bounds = Rect { x: 485, y: 1195, width: 1590, height: 235 };
        // Live physical pill occupies the centered 720x110 bottom strip inside the 1590x235 window at 1.425x DPR.
        let hits = vec![Rect { x: 435, y: 118, width: 720, height: 110 }];

        // Transparent headroom directly above the pill -> clicks pass through when not hovering
        assert!(should_ignore_cursor_events(
            Point { x: 485 + 750, y: 1195 + 36 },
            bounds,
            &hits,
            1.425,
            &layout,
            false,
            false,
            false
        ));
        // Transparent side margin to the left of the narrow pill -> passes through
        assert!(should_ignore_cursor_events(
            Point { x: 485 + 100, y: 1195 + 160 },
            bounds,
            &hits,
            1.425,
            &layout,
            false,
            false,
            false
        ));
        // Inside the visible glass pill -> captures mouse events
        assert!(!should_ignore_cursor_events(
            Point { x: 485 + 750, y: 1195 + 165 },
            bounds,
            &hits,
            1.425,
            &layout,
            false,
            false,
            false
        ));
        // Once hovering (currently_interactive = true), rising magnified icons 60px above pill stay interactive
        assert!(!should_ignore_cursor_events(
            Point { x: 485 + 750, y: 1195 + 62 },
            bounds,
            &hits,
            1.425,
            &layout,
            true,
            false,
            false
        ));
        // Modal/popover open -> never ignore cursor events
        assert!(!should_ignore_cursor_events(
            Point { x: 485 + 10, y: 1195 + 10 },
            bounds,
            &hits,
            1.425,
            &layout,
            false,
            false,
            true
        ));
    }

    #[test]
    fn top_bar_rects_preserve_flyout_height_and_avoid_top_taskbar_overlap() {
        let top_tb_disp = DisplayInfo {
            id: "1".into(),
            key: "id:1".into(),
            label: "Primary".into(),
            primary: true,
            scale_factor: 1.25,
            bounds: Rect { x: 0, y: 0, width: 1282, height: 720 },
            work_area: Rect { x: 0, y: 48, width: 1282, height: 672 },
            bounds_phys: Some(Rect { x: 0, y: 0, width: 1602, height: 900 }),
            work_phys: Some(Rect { x: 0, y: 60, width: 1602, height: 840 }),
        };
        let (dip, phys) = compute_top_bar_rects(&top_tb_disp, 460);
        assert_eq!(dip.y, 48);
        assert_eq!(dip.height, 460);
        assert_eq!(phys.y, 60);
        assert_eq!(phys.height, 575);

        let bottom_tb_disp = DisplayInfo {
            id: "2".into(),
            key: "id:2".into(),
            label: "Bottom".into(),
            primary: true,
            scale_factor: 1.0,
            bounds: Rect { x: 0, y: 0, width: 1920, height: 1080 },
            work_area: Rect { x: 0, y: 0, width: 1920, height: 1032 },
            bounds_phys: Some(Rect { x: 0, y: 0, width: 1920, height: 1080 }),
            work_phys: Some(Rect { x: 0, y: 0, width: 1920, height: 1032 }),
        };
        let (dip2, phys2) = compute_top_bar_rects(&bottom_tb_disp, 32);
        assert_eq!(dip2.y, 0);
        assert_eq!(dip2.height, 32);
        assert_eq!(phys2.y, 0);

        // When Lume Dock itself has reserved the top 40px (32px @ 125% DPI), anchoring with base_top_phys=Some(0)
        // keeps the top bar pinned at y=0 instead of sliding down to y=32.
        let self_reserved_disp = DisplayInfo {
            id: "3".into(),
            key: "id:3".into(),
            label: "Reserved".into(),
            primary: true,
            scale_factor: 1.25,
            bounds: Rect { x: 0, y: 0, width: 1920, height: 1080 },
            work_area: Rect { x: 0, y: 32, width: 1920, height: 1000 },
            bounds_phys: Some(Rect { x: 0, y: 0, width: 2400, height: 1350 }),
            work_phys: Some(Rect { x: 0, y: 40, width: 2400, height: 1250 }),
        };
        let (dip3, phys3) = compute_top_bar_rects_with_base(&self_reserved_disp, 460, Some(0));
        assert_eq!(dip3.y, 0);
        assert_eq!(dip3.height, 460);
        assert_eq!(phys3.y, 0);
        assert_eq!(phys3.height, 575);
    }

    #[test]
    fn notifications_rects_avoid_topbar_and_top_or_right_dock() {
        let disp = DisplayInfo {
            id: "1".into(),
            key: "id:1".into(),
            label: "Primary".into(),
            primary: true,
            scale_factor: 1.5,
            bounds: Rect { x: 0, y: 0, width: 1920, height: 1080 },
            work_area: Rect { x: 0, y: 0, width: 1920, height: 1032 },
            bounds_phys: Some(Rect { x: 0, y: 0, width: 2880, height: 1620 }),
            work_phys: Some(Rect { x: 0, y: 0, width: 2880, height: 1548 }),
        };
        let (bottom_dip, bottom_phys) = compute_notifications_rects(&disp, DockPosition::Bottom, false);
        assert_eq!(bottom_dip.y, 12);
        assert_eq!(bottom_dip.width, 384);
        assert_eq!(bottom_dip.x, 1920 - 384 - 6);
        assert_eq!(bottom_phys.width, 576);

        let (tb_dip, _) = compute_notifications_rects(&disp, DockPosition::Bottom, true);
        assert_eq!(tb_dip.y, 40, "clears 32px top status bar cleanly");

        let (top_dip, _) = compute_notifications_rects(&disp, DockPosition::Top, false);
        assert_eq!(top_dip.y, 98, "clears top-docked Dock");

        let (right_dip, _) = compute_notifications_rects(&disp, DockPosition::Right, false);
        assert!(right_dip.x < bottom_dip.x - 70, "clears right-docked Dock");
    }

    #[test]
    fn settings_preview_yields_when_unfocused_and_idle() {
        let mut st = RuntimeState::new();
        assert!(!st.is_settings_preview_active(1000));
        st.settings_open = true;
        st.settings_focused = true;
        assert!(st.is_settings_preview_active(1000));
        // User switches to maximized Edge while Settings stays open in background.
        st.settings_focused = false;
        st.settings_preview_until_ms = 3500;
        assert!(st.is_settings_preview_active(2000), "brief live preview grace");
        assert!(!st.is_settings_preview_active(3500), "yields once grace expires");
        st.settings_open = false;
        st.settings_focused = true;
        assert!(!st.is_settings_preview_active(1000));
    }

    #[test]
    fn tight_resting_dock_bounds_hug_pill_and_expand_only_on_popover_or_launcher() {
        let wa = Rect { x: 0, y: 0, width: 2048, height: 1152 };
        let st = RuntimeState::new();
        assert!(!st.popover_headroom, "idle Dock must not keep 540 DIP invisible headroom");

        let tight_layout = DockLayout {
            icon_size: 56,
            dock_width: 78,
            dock_content_span: Some(1120),
            dock_content_thickness: Some(124),
            dock_side_pad: Some(44),
            ..DockLayout::default()
        };
        let idle = compute_dock_bounds(wa, &tight_layout, false, st.panel_height, false);
        assert_eq!(idle.width, 1120);
        assert_eq!(idle.height, 124);
        assert_eq!(idle.x, (2048 - 1120) / 2);
        assert_eq!(idle.y, 1152 - 124 - 8);

        // When a click popover opens on a normal-width Dock (>=420px), width & X stay locked
        // to the resting span (zero horizontal drift) while height expands to 540+.
        let pop = compute_dock_bounds(wa, &tight_layout, false, st.panel_height, true);
        assert_eq!(pop.width, idle.width);
        assert_eq!(pop.x, idle.x);
        assert!(pop.height >= 540);

        // An ultra-narrow Dock (<420px) still widens minimally to 420px so popover cards fit cleanly.
        let narrow_layout = DockLayout {
            dock_content_span: Some(260),
            ..tight_layout.clone()
        };
        let narrow_pop = compute_dock_bounds(wa, &narrow_layout, false, st.panel_height, true);
        assert_eq!(narrow_pop.width, 420);

        // Standalone hover preview overlay positions cleanly above/below/beside hovered icon and clamps inside work area.
        let p_bot = compute_preview_window_rect(
            Rect { x: 0, y: 0, width: 2560, height: 1440 },
            Rect { x: 1200, y: 1340, width: 70, height: 70 },
            500,
            260,
            DockPosition::Bottom,
            14,
        );
        assert_eq!(p_bot.y, 1340 - 260 - 14);
        assert_eq!(p_bot.x, 1200 + (70 - 500) / 2);

        let p_edge = compute_preview_window_rect(
            Rect { x: -1920, y: 0, width: 1920, height: 1080 },
            Rect { x: -1910, y: 980, width: 64, height: 64 },
            500,
            260,
            DockPosition::Bottom,
            14,
        );
        assert_eq!(p_edge.x, -1920 + 7);
        assert!(p_edge.y >= 7);

        // Multiples-of-8 tight resting span stays exact physical integer across 100/125/150/175/200% DPI
        // and never clips trailing inline clock tiles inside collapsed_width.
        let tray_clock_layout = DockLayout {
            icon_size: 64,
            dock_width: 56,
            dock_content_span: Some(1488),
            dock_content_thickness: Some(168),
            dock_module_span: Some(624),
            dock_side_pad: Some(83),
            ..DockLayout::default()
        };
        // Even under default 56% dock_width (base collapsed_width = 1339 DIP on 2048 work_area),
        // built-in module reservation expands the ceiling so the full 1488 DIP Dock fits unclipped
        // while still hugging the visible pill instead of expanding to the full screen width.
        let idle_tc = compute_dock_bounds(wa, &tray_clock_layout, false, st.panel_height, false);
        assert_eq!(idle_tc.width, 1488);
        for sf in [1.0_f64, 1.25, 1.5, 1.75, 2.0] {
            let phys = (idle_tc.width as f64 * sf).round();
            assert!((phys / sf - idle_tc.width as f64).abs() < 1e-6);
        }
        // And on a narrower 1920 DIP display (base collapsed_width = 1267 DIP), enabled modules
        // still fit unclipped while remaining strictly inside work_area - 16.
        let idle_1080 = compute_dock_bounds(
            Rect { x: 0, y: 0, width: 1920, height: 1040 },
            &tray_clock_layout,
            false,
            st.panel_height,
            false,
        );
        assert_eq!(idle_1080.width, 1488);
        // Oversized content + modules always clamps cleanly inside work_area - 16.
        let huge_layout = DockLayout {
            dock_width: 56,
            dock_content_span: Some(2600),
            dock_module_span: Some(800),
            ..DockLayout::default()
        };
        let clamped = compute_dock_bounds(
            Rect { x: 0, y: 0, width: 1920, height: 1040 },
            &huge_layout,
            false,
            st.panel_height,
            false,
        );
        assert_eq!(clamped.width, 1920 - 16);

        // auto_expand_dock = Some(true) lets the Dock grow freely up to work_area - 16 to show all
        // icons without wheel scrolling while still tightly hugging dock_content_span.
        let wa1080 = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        let auto_all = DockLayout {
            icon_size: 56,
            dock_width: 40,
            dock_content_span: Some(1680),
            dock_content_thickness: Some(152),
            dock_module_span: Some(320),
            auto_expand_dock: Some(true),
            ..DockLayout::default()
        };
        let b_auto = compute_dock_bounds(wa1080, &auto_all, false, st.panel_height, false);
        assert_eq!(b_auto.width, 1680);
        assert_eq!(compute_dock_max_resting_span(wa1080, &auto_all), 1920 - 16);
        let auto_over = DockLayout {
            dock_content_span: Some(2400),
            ..auto_all.clone()
        };
        assert_eq!(
            compute_dock_bounds(wa1080, &auto_over, false, st.panel_height, false).width,
            1920 - 16
        );
        // auto_expand_dock = Some(false) strictly enforces dock_width (%) so dragging the width
        // slider visibly controls the cap and enables wheel scrolling when overflowing.
        let manual_cap = DockLayout {
            auto_expand_dock: Some(false),
            ..auto_all
        };
        let b_manual = compute_dock_bounds(wa1080, &manual_cap, false, st.panel_height, false);
        let expected_40 = (1920.0_f64 * 0.40).round() as i32 + DOCK_SIDE_GUTTER * 2;
        assert_eq!(b_manual.width, expected_40);
        assert_eq!(compute_dock_max_resting_span(wa1080, &manual_cap), expected_40);
    }

    #[test]
    fn dock_layout_supports_nexus_range_alignment_offset_and_z_order() {
        let wa = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        let clean = DockLayout {
            icon_size: 160,
            dock_width: 20,
            bottom_gap: 120,
            position: DockPosition::Bottom,
            align: DockAlign::Start,
            offset_x: -999,
            offset_y: 999,
            z_order: DockZOrder::Desktop,
            ..Default::default()
        }
        .sanitize();
        assert_eq!(clean.icon_size, 128);
        assert_eq!(clean.dock_width, 30);
        assert_eq!(clean.bottom_gap, 80);
        assert_eq!(clean.offset_x, -400);
        assert_eq!(clean.offset_y, 400);
        assert_eq!(clean.z_order, DockZOrder::Desktop);

        let left_aligned = compute_dock_bounds(
            wa,
            &DockLayout {
                align: DockAlign::Start,
                offset_x: 40,
                offset_y: -30,
                ..Default::default()
            },
            false,
            600,
            false,
        );
        assert_eq!(left_aligned.x, 48);
        let centered = compute_dock_bounds(wa, &DockLayout::default(), false, 600, false);
        assert_eq!(left_aligned.y, centered.y - 30);

        let right_aligned = compute_dock_bounds(
            wa,
            &DockLayout {
                align: DockAlign::End,
                ..Default::default()
            },
            false,
            600,
            false,
        );
        assert_eq!(right_aligned.x + right_aligned.width, 1920 - 8);
    }

    #[test]
    fn snap_zone_hit_test_matches_all_six_layouts_and_custom_ratio() {
        let work = Rect { x: 0, y: 32, width: 2000, height: 1000 };
        let (idx_l, zones_cb) = resolve_snap_zone_hit("code-browse", 65, work, 400, 300);
        assert_eq!(zones_cb.len(), 2);
        assert_eq!(zones_cb[0].width, 1300);
        assert_eq!(idx_l, Some(0));
        let (idx_r, zones_custom) = resolve_snap_zone_hit("code-browse", 55, work, 1600, 300);
        assert_eq!(zones_custom[0].width, 1100);
        assert_eq!(idx_r, Some(1));

        let (idx_mid, zones_3) = resolve_snap_zone_hit("thirds", 65, work, 1000, 400);
        assert_eq!(zones_3.len(), 3);
        assert_eq!(idx_mid, Some(1));

        let (idx_uw, zones_uw) = resolve_snap_zone_hit("ultrawide-3", 65, work, 1000, 400);
        assert_eq!(zones_uw.len(), 3);
        assert_eq!(zones_uw[0].width, 500);
        assert_eq!(zones_uw[1].width, 1000);
        assert_eq!(zones_uw[2].width, 500);
        assert_eq!(idx_uw, Some(1));

        let (idx_br, zones_4) = resolve_snap_zone_hit("quad", 65, work, 1500, 800);
        assert_eq!(zones_4.len(), 4);
        assert_eq!(idx_br, Some(3));

        let (idx_s2, zones_s2) = resolve_snap_zone_hit("stack-2", 60, work, 500, 750);
        assert_eq!(zones_s2.len(), 2);
        assert_eq!(zones_s2[0].height, 600);
        assert_eq!(idx_s2, Some(1));

        let (idx_s3, zones_s3) = resolve_snap_zone_hit("stack-3", 65, work, 500, 800);
        assert_eq!(zones_s3.len(), 3);
        assert_eq!(idx_s3, Some(2));
    }
}

/// Computes FancyZones-style Shift-drag Snap Zone rectangles for a display work area and returns
/// the hovered zone index (if the cursor lies inside a zone).
pub fn resolve_snap_zone_hit(
    layout_id: &str,
    primary_ratio_pct: u8,
    work: Rect,
    cursor_x: i32,
    cursor_y: i32,
) -> (Option<usize>, Vec<Rect>) {
    let w = work.width.max(320);
    let h = work.height.max(240);
    let ratio = (primary_ratio_pct.clamp(40, 80) as f64) / 100.0;
    let zones = match layout_id {
        "thirds" => {
            let col = w / 3;
            vec![
                Rect { x: work.x, y: work.y, width: col, height: h },
                Rect { x: work.x + col, y: work.y, width: col, height: h },
                Rect { x: work.x + col * 2, y: work.y, width: w - col * 2, height: h },
            ]
        }
        "ultrawide-3" => {
            let side = ((w as f64) * 0.25).round() as i32;
            let mid = (w - side * 2).max(240);
            vec![
                Rect { x: work.x, y: work.y, width: side, height: h },
                Rect { x: work.x + side, y: work.y, width: mid, height: h },
                Rect { x: work.x + side + mid, y: work.y, width: (w - side - mid).max(160), height: h },
            ]
        }
        "quad" => {
            let hw = w / 2;
            let hh = h / 2;
            vec![
                Rect { x: work.x, y: work.y, width: hw, height: hh },
                Rect { x: work.x + hw, y: work.y, width: w - hw, height: hh },
                Rect { x: work.x, y: work.y + hh, width: hw, height: h - hh },
                Rect { x: work.x + hw, y: work.y + hh, width: w - hw, height: h - hh },
            ]
        }
        "stack-2" => {
            let top_h = ((h as f64) * ratio).round() as i32;
            vec![
                Rect { x: work.x, y: work.y, width: w, height: top_h },
                Rect { x: work.x, y: work.y + top_h, width: w, height: (h - top_h).max(140) },
            ]
        }
        "stack-3" => {
            let row = h / 3;
            vec![
                Rect { x: work.x, y: work.y, width: w, height: row },
                Rect { x: work.x, y: work.y + row, width: w, height: row },
                Rect { x: work.x, y: work.y + row * 2, width: w, height: h - row * 2 },
            ]
        }
        _ => {
            let left_w = ((w as f64) * ratio).round() as i32;
            vec![
                Rect { x: work.x, y: work.y, width: left_w, height: h },
                Rect { x: work.x + left_w, y: work.y, width: (w - left_w).max(160), height: h },
            ]
        }
    };
    let hit = zones.iter().position(|z| {
        cursor_x >= z.x
            && cursor_x < z.x + z.width
            && cursor_y >= z.y
            && cursor_y < z.y + z.height
    });
    (hit, zones)
}

#[cfg(test)]
mod lock_tests {
    use super::*;

    #[test]
    fn mutex_ext_lock_ok_recovers_from_poisoned_mutex_without_panicking() {
        let m = Arc::new(Mutex::new(41u32));
        let m2 = m.clone();
        let _ = std::thread::spawn(move || {
            let mut g = m2.lock_ok();
            *g = 42;
            panic!("simulated worker panic");
        })
        .join();
        assert!(m.is_poisoned());
        assert_eq!(*m.lock_ok(), 42);
    }

    #[test]
    fn top_autohide_yields_screen_edge_to_win11_26h2_native_top_taskbar() {
        let display = Rect { x: 0, y: 0, width: 1920, height: 1080 };
        let work_top_tb = Rect { x: 0, y: 48, width: 1920, height: 1032 };
        let bounds = Rect { x: 660, y: 56, width: 600, height: 96 };
        let mut policy = AutoHidePolicy::default();

        // Cursor hovering native Win11 Top Taskbar at top-left (Start button) must NOT pop top Dock open
        assert!(!policy.update(
            Point { x: 40, y: 1 },
            bounds,
            display,
            work_top_tb,
            false,
            1000,
            DockPosition::Top,
        ));
        // Cursor hovering native Top Taskbar directly above center must also NOT fire hard_screen_edge
        assert!(!policy.update(
            Point { x: 960, y: 2 },
            bounds,
            display,
            work_top_tb,
            false,
            1100,
            DockPosition::Top,
        ));
        // Crossing work_area.y (y = 48) within dock horizontal span reveals top Dock cleanly
        assert!(policy.update(
            Point { x: 960, y: 48 },
            bounds,
            display,
            work_top_tb,
            false,
            1200,
            DockPosition::Top,
        ));

        // Without native Top Taskbar (work_area.y == display.y), hard screen top edge still reveals
        let mut normal_policy = AutoHidePolicy::default();
        let work_normal = Rect { x: 0, y: 0, width: 1920, height: 1032 };
        let bounds_normal = Rect { x: 660, y: 8, width: 600, height: 96 };
        assert!(normal_policy.update(
            Point { x: 40, y: 1 },
            bounds_normal,
            display,
            work_normal,
            false,
            1000,
            DockPosition::Top,
        ));
    }

    #[test]
    fn calendar_origin_pct_tracks_centered_and_edge_clamped_clock_anchors() {
        let work = Rect { x: 0, y: 0, width: 1920, height: 1040 };
        // Centered bottom clock pill -> origin at exact 50% 100%
        let center_anchor = Rect { x: 900, y: 970, width: 120, height: 54 };
        let center_popup = compute_preview_window_rect(work, center_anchor, 336, 398, DockPosition::Bottom, -16);
        let (ox, oy) = compute_calendar_origin_pct(center_anchor, center_popup, DockPosition::Bottom, 1.0);
        assert!((ox - 50.0).abs() < 0.5, "expected ~50%, got {ox}");
        assert!((oy - 100.0).abs() < 0.01);

        // Right-edge bottom clock pill -> popup clamps left, origin shifts right toward the pill
        let right_anchor = Rect { x: 1790, y: 970, width: 120, height: 54 };
        let right_popup = compute_preview_window_rect(work, right_anchor, 336, 398, DockPosition::Bottom, -16);
        let (rox, roy) = compute_calendar_origin_pct(right_anchor, right_popup, DockPosition::Bottom, 1.0);
        assert!(rox > 75.0 && rox <= 90.0, "expected right-shifted origin, got {rox}");
        assert!((roy - 100.0).abs() < 0.01);

        // Top Dock -> origin sits at top edge (0%)
        let top_anchor = Rect { x: 900, y: 12, width: 120, height: 54 };
        let top_popup = compute_preview_window_rect(work, top_anchor, 336, 398, DockPosition::Top, -16);
        let (tox, toy) = compute_calendar_origin_pct(top_anchor, top_popup, DockPosition::Top, 1.0);
        assert!((tox - 50.0).abs() < 0.5);
        assert!(toy.abs() < 0.01);
    }
}
