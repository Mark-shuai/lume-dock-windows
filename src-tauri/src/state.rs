use serde::{Deserialize, Serialize};
use std::collections::{HashMap, VecDeque};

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

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DockLayout {
    pub icon_size: i32,
    pub dock_width: i32,
    pub bottom_gap: i32,
    pub position: DockPosition,
    #[serde(default)]
    pub launcher_width: Option<i32>,
    #[serde(default)]
    pub launcher_fullscreen: Option<bool>,
}

impl Default for DockLayout {
    fn default() -> Self {
        Self {
            icon_size: 64,
            dock_width: 56,
            bottom_gap: 8,
            position: DockPosition::Bottom,
            launcher_width: None,
            launcher_fullscreen: None,
        }
    }
}

impl DockLayout {
    pub fn sanitize(self) -> Self {
        Self {
            icon_size: self.icon_size.clamp(40, 72),
            dock_width: self.dock_width.clamp(40, 100),
            bottom_gap: self.bottom_gap.clamp(0, 32),
            position: self.position,
            launcher_width: self.launcher_width.map(|w| w.clamp(45, 96)),
            launcher_fullscreen: self.launcher_fullscreen,
        }
    }

    pub fn collapsed_height(&self) -> i32 {
        (DOCK_HEIGHT as f64 + (self.icon_size - 64) as f64 * 1.7).round() as i32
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
        let base_thickness = layout.collapsed_height();
        let dock_thickness = (if is_popover {
            base_thickness + 286
        } else {
            base_thickness
        })
        .min((width - 16).max(120));
        let max_shelf = (height - DOCK_SIDE_GUTTER * 2 - 16).max(460);
        let min_shelf = 420.min(max_shelf);
        let shelf_len = ((height as f64 * layout.dock_width as f64 / 100.0).round() as i32)
            .clamp(min_shelf, max_shelf);
        let dock_len = (shelf_len + DOCK_SIDE_GUTTER * 2).min((height - 16).max(120));
        let pos_x = match layout.position {
            DockPosition::Left => (x + layout.bottom_gap).min(x + width - dock_thickness - 8),
            DockPosition::Right => (x + width - dock_thickness - layout.bottom_gap).max(x + 8),
            DockPosition::Bottom | DockPosition::Top => x,
        };
        return Rect {
            x: pos_x,
            y: y + ((height - dock_len) / 2),
            width: dock_thickness,
            height: dock_len,
        };
    }

    let max_shelf = (width - DOCK_SIDE_GUTTER * 2 - 16).max(600);
    let min_shelf = 480.min(max_shelf);
    let shelf_width = ((width as f64 * layout.dock_width as f64 / 100.0).round() as i32)
        .clamp(min_shelf, max_shelf);
    let max_win_width = (width - 16).max(120);
    let dock_width = if expanded {
        if let Some(lw) = layout.launcher_width {
            let min_launcher = 560.min(max_win_width);
            ((width as f64 * lw.clamp(45, 96) as f64 / 100.0).round() as i32)
                .clamp(min_launcher, max_win_width)
        } else {
            let inner_width = shelf_width.max(720.min(max_shelf));
            (inner_width + DOCK_SIDE_GUTTER * 2).min(max_win_width)
        }
    } else {
        (shelf_width + DOCK_SIDE_GUTTER * 2).min(max_win_width)
    };
    let base_height = if expanded {
        panel_height.clamp(300, 920)
    } else if is_popover {
        (layout.collapsed_height() + 210).max(380)
    } else {
        layout.collapsed_height()
    };
    let dock_height = base_height.min((height - 16).max(120));
    let pos_y = if !expanded && layout.position == DockPosition::Top {
        (y + layout.bottom_gap).min(y + height - dock_height - 8)
    } else {
        (y + height - dock_height - layout.bottom_gap).max(y + 8)
    };
    Rect {
        x: x + ((width - dock_width) / 2),
        y: pos_y,
        width: dock_width,
        height: dock_height,
    }
}

/// Computes the visible glass pill rect (excluding transparent magnification
/// headroom and 96px side gutters) in DIP coordinates for Smart Dodge overlap.
pub fn compute_dock_visual_rect(bounds: Rect, layout: &DockLayout) -> Rect {
    let icon_size = layout.icon_size.clamp(40, 72);
    let pill_thickness = (icon_size + 36).min(
        match layout.position {
            DockPosition::Bottom | DockPosition::Top => bounds.height,
            DockPosition::Left | DockPosition::Right => bounds.width,
        }
        .max(48),
    );
    match layout.position {
        DockPosition::Left => {
            let trim_y = if bounds.height > DOCK_SIDE_GUTTER * 2 + 64 {
                DOCK_SIDE_GUTTER
            } else {
                0
            };
            Rect {
                x: bounds.x + 4,
                y: bounds.y + trim_y,
                width: pill_thickness,
                height: (bounds.height - trim_y * 2).max(48),
            }
        }
        DockPosition::Right => {
            let trim_y = if bounds.height > DOCK_SIDE_GUTTER * 2 + 64 {
                DOCK_SIDE_GUTTER
            } else {
                0
            };
            Rect {
                x: bounds.x + bounds.width - pill_thickness - 4,
                y: bounds.y + trim_y,
                width: pill_thickness,
                height: (bounds.height - trim_y * 2).max(48),
            }
        }
        DockPosition::Top => {
            let trim_x = if bounds.width > DOCK_SIDE_GUTTER * 2 + 64 {
                DOCK_SIDE_GUTTER
            } else {
                0
            };
            Rect {
                x: bounds.x + trim_x,
                y: bounds.y + 4,
                width: (bounds.width - trim_x * 2).max(64),
                height: pill_thickness,
            }
        }
        DockPosition::Bottom => {
            let trim_x = if bounds.width > DOCK_SIDE_GUTTER * 2 + 64 {
                DOCK_SIDE_GUTTER
            } else {
                0
            };
            Rect {
                x: bounds.x + trim_x,
                y: bounds.y + bounds.height - pill_thickness - 4,
                width: (bounds.width - trim_x * 2).max(64),
                height: pill_thickness,
            }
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
}

impl Default for AutoHidePolicy {
    fn default() -> Self {
        Self {
            hide_delay_ms: 700,
            reveal_hold_ms: 1000,
            edge_size: 4,
            side_slop: 12,
            away_since: None,
            hold_until: 0,
        }
    }
}

impl AutoHidePolicy {
    pub fn reset(&mut self) {
        self.away_since = None;
        self.hold_until = 0;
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
            && cursor.x < display.x + display.width
            && cursor.y >= display.y
            && cursor.y < display.y + display.height;

        let (at_edge, retained) = match position {
            DockPosition::Left => {
                let within_y = cursor.y >= bounds.y && cursor.y < bounds.y + bounds.height;
                let edge = on_display
                    && within_y
                    && ((cursor.x - work_area.x).abs() <= self.edge_size
                        || cursor.x <= display.x + self.edge_size);
                let ret = visible
                    && on_display
                    && cursor.y >= bounds.y - self.side_slop
                    && cursor.y < bounds.y + bounds.height + self.side_slop
                    && cursor.x <= bounds.x + bounds.width + self.side_slop;
                (edge, ret)
            }
            DockPosition::Right => {
                let within_y = cursor.y >= bounds.y && cursor.y < bounds.y + bounds.height;
                let edge = on_display
                    && within_y
                    && ((cursor.x - (work_area.x + work_area.width)).abs() <= self.edge_size
                        || cursor.x >= display.x + display.width - self.edge_size);
                let ret = visible
                    && on_display
                    && cursor.y >= bounds.y - self.side_slop
                    && cursor.y < bounds.y + bounds.height + self.side_slop
                    && cursor.x >= bounds.x - self.side_slop;
                (edge, ret)
            }
            DockPosition::Top => {
                let within_x = cursor.x >= bounds.x && cursor.x < bounds.x + bounds.width;
                let edge = on_display
                    && within_x
                    && ((cursor.y - work_area.y).abs() <= self.edge_size
                        || cursor.y <= display.y + self.edge_size);
                let ret = visible
                    && on_display
                    && cursor.x >= bounds.x - self.side_slop
                    && cursor.x < bounds.x + bounds.width + self.side_slop
                    && cursor.y <= bounds.y + bounds.height + self.side_slop;
                (edge, ret)
            }
            DockPosition::Bottom => {
                let within_x = cursor.x >= bounds.x && cursor.x < bounds.x + bounds.width;
                let edge = on_display
                    && within_x
                    && ((cursor.y - (work_area.y + work_area.height)).abs() <= self.edge_size
                        || cursor.y >= display.y + display.height - self.edge_size);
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
    exempt: bool,
}

impl FullscreenPolicy {
    pub fn update(&mut self, active: bool) {
        self.active = active;
        if !active {
            self.exempt = false;
        }
    }

    pub fn reveal(&mut self) {
        if self.active {
            self.exempt = true;
        }
    }

    pub fn should_hide(&self) -> bool {
        self.active && !self.exempt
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
    pub fullscreen_policy: FullscreenPolicy,
    #[cfg_attr(not(windows), allow(dead_code))]
    pub last_ignore_cursor: Option<bool>,
}

#[derive(Debug, Default)]
pub struct RuntimeState {
    pub layout: DockLayout,
    pub expanded: bool,
    pub popover_open: bool,
    pub panel_height: i32,
    pub auto_hide: bool,
    pub dodge_window: bool,
    pub hide_taskbar: bool,
    pub taskbar_mode: String,
    pub taskbar_appearance: String,
    pub taskbar_appearance_dark: bool,
    pub top_bar_enabled: bool,
    pub top_bar_height: i32,
    pub boss_hidden: bool,
    pub boss_key: String,
    pub clipboard_history_enabled: bool,
    pub dodge_occluded: bool,
    pub fullscreen_hide: bool,
    pub dodge_exclude_apps: Vec<String>,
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
            panel_height: 600,
            top_bar_height: 32,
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
        let compact_launcher = DockLayout { launcher_width: Some(50), ..Default::default() };
        let cl = compute_dock_bounds(wa, &compact_launcher, true, 520, false);
        assert_eq!(cl.width, 960);
        assert_eq!(cl.height, 520);
        let tall_launcher = DockLayout { launcher_width: Some(90), ..Default::default() };
        let tl = compute_dock_bounds(wa, &tall_launcher, true, 900, false);
        assert_eq!(tl.width, 1728);
        assert_eq!(tl.height, 900);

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
}
