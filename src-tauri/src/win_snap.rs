//! Pure window-snapping, multi-window tiling, workspace layout solving, and cross-monitor
//! proportional coordinate mapping (plus zero-injection Win32 `SetWindowPos` snap helper).

/// Computes target `(x, y, width, height)` inside a monitor work area for quick snap modes.
pub fn compute_snap_rect(
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    mode: &str,
) -> Option<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if w < 120 || h < 120 {
        return None;
    }
    match mode {
        "snap-left" => Some((left, top, w / 2, h)),
        "snap-right" => {
            let half = w / 2;
            Some((left + half, top, w - half, h))
        }
        "snap-top" => Some((left, top, w, h / 2)),
        "snap-bottom" => {
            let half = h / 2;
            Some((left, top + half, w, h - half))
        }
        "snap-tl" => Some((left, top, w / 2, h / 2)),
        "snap-tr" => {
            let hw = w / 2;
            Some((left + hw, top, w - hw, h / 2))
        }
        "snap-bl" => {
            let hh = h / 2;
            Some((left, top + hh, w / 2, h - hh))
        }
        "snap-br" => {
            let hw = w / 2;
            let hh = h / 2;
            Some((left + hw, top + hh, w - hw, h - hh))
        }
        "snap-center" => {
            let cw = ((w as f64) * 0.72).round() as i32;
            let ch = ((h as f64) * 0.82).round() as i32;
            let cw = cw.clamp(720.min(w), w);
            let ch = ch.clamp(500.min(h), h);
            Some((left + (w - cw) / 2, top + (h - ch) / 2, cw, ch))
        }
        _ => None,
    }
}

/// Computes non-overlapping tile rectangles `(x, y, width, height)` for 1–4 windows in a work area.
pub fn compute_tile_rects(
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if count == 0 || w < 200 || h < 160 {
        return Vec::new();
    }
    let hw = w / 2;
    let hh = h / 2;
    match count {
        1 => compute_snap_rect(left, top, right, bottom, "snap-center")
            .into_iter()
            .collect(),
        2 => vec![(left, top, hw, h), (left + hw, top, w - hw, h)],
        3 => vec![
            (left, top, hw, h),
            (left + hw, top, w - hw, hh),
            (left + hw, top + hh, w - hw, h - hh),
        ],
        _ => vec![
            (left, top, hw, hh),
            (left + hw, top, w - hw, hh),
            (left, top + hh, hw, h - hh),
            (left + hw, top + hh, w - hw, h - hh),
        ],
    }
}

/// Computes target `(x, y, width, height)` rectangles for multi-window workspace layouts,
/// respecting an optional primary split ratio (40–80%) for `code-browse` and `stack-2`.
pub fn compute_workspace_layout_rects_with_ratio(
    layout_id: &str,
    primary_ratio_pct: u8,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let w = right - left;
    let h = bottom - top;
    if count == 0 || w < 240 || h < 180 {
        return Vec::new();
    }
    let ratio = (primary_ratio_pct.clamp(40, 80) as f64) / 100.0;
    match layout_id.trim() {
        "code-browse" => {
            let main_w = ((w as f64) * ratio).round() as i32;
            if count == 1 {
                vec![(left, top, w, h)]
            } else {
                vec![(left, top, main_w, h), (left + main_w, top, w - main_w, h)]
            }
        }
        "thirds" => {
            let n = count.min(3);
            let mut out = Vec::with_capacity(n);
            let col_w = w / (n as i32);
            for i in 0..n {
                let x = left + col_w * (i as i32);
                let cw = if i + 1 == n { right - x } else { col_w };
                out.push((x, top, cw, h));
            }
            out
        }
        "ultrawide-3" => {
            let side = ((w as f64) * 0.25).round() as i32;
            let mid = (w - side * 2).max(240);
            let slots = [
                (left + side, top, mid, h),
                (left, top, side, h),
                (left + side + mid, top, (w - side - mid).max(160), h),
            ];
            slots.into_iter().take(count.min(3)).collect()
        }
        "stack-2" => {
            let top_h = ((h as f64) * ratio).round() as i32;
            if count == 1 {
                vec![(left, top, w, h)]
            } else {
                vec![(left, top, w, top_h), (left, top + top_h, w, h - top_h)]
            }
        }
        "quad" => compute_tile_rects(left, top, right, bottom, count.min(4)),
        "focus-center" => {
            let cw = ((w as f64) * 0.74).round() as i32;
            let ch = ((h as f64) * 0.86).round() as i32;
            vec![(
                left + (w - cw) / 2,
                top + (h - ch) / 2,
                cw.max(480.min(w)),
                ch.max(360.min(h)),
            )]
        }
        _ => Vec::new(),
    }
}

#[cfg_attr(not(test), allow(dead_code))]
pub fn compute_workspace_layout_rects(
    layout_id: &str,
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
    count: usize,
) -> Vec<(i32, i32, i32, i32)> {
    let default_ratio = if layout_id.trim() == "stack-2" { 50 } else { 65 };
    compute_workspace_layout_rects_with_ratio(
        layout_id,
        default_ratio,
        left,
        top,
        right,
        bottom,
        count,
    )
}

/// Proportionally maps a window `(x, y, w, h)` from `src_work` into `dst_work` while keeping it
/// fully visible and usable across mixed-DPI / different-aspect-ratio monitors.
pub fn compute_cross_monitor_rect(
    win: (i32, i32, i32, i32),
    src_work: (i32, i32, i32, i32),
    dst_work: (i32, i32, i32, i32),
) -> (i32, i32, i32, i32) {
    let (wx, wy, ww, wh) = win;
    let (sx, sy, sw, sh) = (src_work.0, src_work.1, src_work.2.max(320), src_work.3.max(240));
    let (dx, dy, dw, dh) = (dst_work.0, dst_work.1, dst_work.2.max(320), dst_work.3.max(240));
    let rx = ((wx - sx) as f64 / sw as f64).clamp(0.0, 0.92);
    let ry = ((wy - sy) as f64 / sh as f64).clamp(0.0, 0.92);
    let rw = ((ww as f64) / sw as f64).clamp(0.18, 1.0);
    let rh = ((wh as f64) / sh as f64).clamp(0.18, 1.0);
    let nw = ((rw * dw as f64).round() as i32).clamp(240.min(dw), dw);
    let nh = ((rh * dh as f64).round() as i32).clamp(180.min(dh), dh);
    let nx = (dx + (rx * dw as f64).round() as i32).clamp(dx, dx + (dw - nw).max(0));
    let ny = (dy + (ry * dh as f64).round() as i32).clamp(dy, dy + (dh - nh).max(0));
    (nx, ny, nw, nh)
}

/// Expands a desired visible window rect `(x, y, w, h)` by the window's invisible DWM resize
/// frame margins (`GetWindowRect` vs `DWMWA_EXTENDED_FRAME_BOUNDS`), clamped to `0..=24` px per
/// side so snapped and tiled windows sit pixel-flush on Win10/Win11 without 14px hollow gaps.
pub fn compensate_dwm_frame_margins(
    target: (i32, i32, i32, i32),
    win_rect: (i32, i32, i32, i32),
    ext_rect: (i32, i32, i32, i32),
) -> (i32, i32, i32, i32) {
    let (tx, ty, tw, th) = target;
    let (wl, wt, wr, wb) = win_rect;
    let (el, et, er, eb) = ext_rect;
    if wr <= wl || wb <= wt || er <= el || eb <= et {
        return target;
    }
    let left = (el - wl).clamp(0, 24);
    let top = (et - wt).clamp(0, 24);
    let right = (wr - er).clamp(0, 24);
    let bottom = (wb - eb).clamp(0, 24);
    (tx - left, ty - top, tw + left + right, th + top + bottom)
}

#[cfg(windows)]
pub fn adjust_rect_for_dwm_frame(hwnd_val: usize, x: i32, y: i32, w: i32, h: i32) -> (i32, i32, i32, i32) {
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows::Win32::UI::WindowsAndMessaging::GetWindowRect;

    if hwnd_val == 0 {
        return (x, y, w, h);
    }
    let hwnd = HWND(hwnd_val as *mut core::ffi::c_void);
    let mut wrc = RECT::default();
    let mut erc = RECT::default();
    let ok = unsafe {
        GetWindowRect(hwnd, &mut wrc).is_ok()
            && DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS,
                &mut erc as *mut RECT as *mut core::ffi::c_void,
                std::mem::size_of::<RECT>() as u32,
            )
            .is_ok()
    };
    if !ok {
        return (x, y, w, h);
    }
    compensate_dwm_frame_margins(
        (x, y, w, h),
        (wrc.left, wrc.top, wrc.right, wrc.bottom),
        (erc.left, erc.top, erc.right, erc.bottom),
    )
}

#[cfg(windows)]
pub fn snap_window_to_rect(hwnd_val: usize, x: i32, y: i32, w: i32, h: i32) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, ShowWindow, SWP_NOACTIVATE, SWP_NOZORDER, SW_RESTORE,
    };
    if hwnd_val == 0 || w < 120 || h < 120 {
        return false;
    }
    let hwnd = HWND(hwnd_val as *mut core::ffi::c_void);
    unsafe {
        let _ = ShowWindow(hwnd, SW_RESTORE);
        let (ax, ay, aw, ah) = adjust_rect_for_dwm_frame(hwnd_val, x, y, w, h);
        SetWindowPos(hwnd, HWND::default(), ax, ay, aw, ah, SWP_NOZORDER | SWP_NOACTIVATE).is_ok()
    }
}

#[cfg(not(windows))]
#[allow(dead_code)]
pub fn snap_window_to_rect(_hwnd_val: usize, _x: i32, _y: i32, _w: i32, _h: i32) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compute_snap_rect_splits_and_centers_work_area() {
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-left"), Some((0, 0, 960, 1040)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-right"), Some((960, 0, 960, 1040)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-top"), Some((0, 0, 1920, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-bottom"), Some((0, 520, 1920, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-tl"), Some((0, 0, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-tr"), Some((960, 0, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-bl"), Some((0, 520, 960, 520)));
        assert_eq!(compute_snap_rect(0, 0, 1920, 1040, "snap-br"), Some((960, 520, 960, 520)));
        let center = compute_snap_rect(100, 40, 2020, 1080, "snap-center").unwrap();
        assert_eq!(center.2, 1382);
        assert_eq!(center.3, 853);
        assert_eq!(center.0, 100 + (1920 - 1382) / 2);
        assert_eq!(center.1, 40 + (1040 - 853) / 2);
        assert_eq!(compute_snap_rect(0, 0, 100, 100, "snap-left"), None);
        assert_eq!(compute_snap_rect(0, 0, 1920, 1080, "unknown"), None);
    }

    #[test]
    fn compute_tile_rects_handles_two_three_and_four_windows() {
        let two = compute_tile_rects(0, 0, 1920, 1040, 2);
        assert_eq!(two, vec![(0, 0, 960, 1040), (960, 0, 960, 1040)]);
        let three = compute_tile_rects(0, 0, 1920, 1040, 3);
        assert_eq!(three, vec![(0, 0, 960, 1040), (960, 0, 960, 520), (960, 520, 960, 520)]);
        let four = compute_tile_rects(0, 0, 1920, 1040, 4);
        assert_eq!(four.len(), 4);
        assert_eq!(four[3], (960, 520, 960, 520));
        assert!(compute_tile_rects(0, 0, 100, 100, 2).is_empty());
    }

    #[test]
    fn workspace_layout_solver_computes_65_35_thirds_quad_and_focus_rects() {
        let cb = compute_workspace_layout_rects("code-browse", 0, 0, 2000, 1000, 3);
        assert_eq!(cb, vec![(0, 0, 1300, 1000), (1300, 0, 700, 1000)]);
        let thirds = compute_workspace_layout_rects("thirds", 0, 0, 3000, 1200, 4);
        assert_eq!(thirds.len(), 3);
        assert_eq!(thirds[0].0, 0);
        assert_eq!(thirds[2].0 + thirds[2].2, 3000);
        let quad = compute_workspace_layout_rects("quad", 0, 0, 1920, 1080, 4);
        assert_eq!(quad.len(), 4);
        let focus = compute_workspace_layout_rects("focus-center", 0, 0, 1920, 1080, 2);
        assert_eq!(focus.len(), 1);
        assert!(focus[0].0 > 0 && focus[0].1 > 0);
        let uw = compute_workspace_layout_rects("ultrawide-3", 0, 0, 3440, 1440, 3);
        assert_eq!(uw, vec![(860, 0, 1720, 1440), (0, 0, 860, 1440), (2580, 0, 860, 1440)]);
        let st2 = compute_workspace_layout_rects("stack-2", 0, 0, 1440, 2560, 2);
        assert_eq!(st2, vec![(0, 0, 1440, 1280), (0, 1280, 1440, 1280)]);
        assert!(compute_workspace_layout_rects("unknown", 0, 0, 1920, 1080, 2).is_empty());
    }

    #[test]
    fn cross_monitor_rect_maps_proportionally_and_clamps_to_target_work_area() {
        let mapped = compute_cross_monitor_rect(
            (192, 100, 960, 500),
            (0, 0, 1920, 1000),
            (1920, 0, 2560, 1400),
        );
        assert_eq!(mapped, (1920 + 256, 140, 1280, 700));
        let clamped = compute_cross_monitor_rect(
            (1800, 950, 1920, 1000),
            (0, 0, 1920, 1000),
            (-1280, 0, 1280, 720),
        );
        assert!(clamped.0 >= -1280 && clamped.0 + clamped.2 <= 0);
        assert!(clamped.1 >= 0 && clamped.1 + clamped.3 <= 720);
    }

    #[test]
    fn dwm_frame_compensation_expands_invisible_win11_borders_and_clamps_outliers() {
        // Typical Win11 window: 7px invisible left/right/bottom resize border, 0px top border
        let adj = compensate_dwm_frame_margins(
            (0, 0, 960, 1040),
            (100, 50, 914, 657),
            (107, 50, 907, 650),
        );
        assert_eq!(adj, (-7, 0, 974, 1047));
        // Borderless window: 0 margins -> unchanged
        let borderless = compensate_dwm_frame_margins(
            (960, 0, 960, 1040),
            (0, 0, 800, 600),
            (0, 0, 800, 600),
        );
        assert_eq!(borderless, (960, 0, 960, 1040));
        // Extreme outlier margins clamp safely at 24px per side
        let clamped = compensate_dwm_frame_margins(
            (100, 100, 800, 600),
            (0, 0, 1000, 800),
            (80, 50, 920, 740),
        );
        assert_eq!(clamped, (76, 76, 848, 648));
    }
}
