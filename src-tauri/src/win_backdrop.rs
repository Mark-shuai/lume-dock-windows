use tauri::WebviewWindow;

pub fn normalize_backdrop(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "none" => "none",
        "acrylic" => "acrylic",
        "mica-alt" | "tabbed" => "mica-alt",
        _ => "mica",
    }
}

#[cfg(windows)]
pub fn apply_settings_backdrop(win: &WebviewWindow, backdrop: &str, dark: bool) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMSBT_MAINWINDOW, DWMSBT_NONE, DWMSBT_TABBEDWINDOW,
        DWMSBT_TRANSIENTWINDOW, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };

    let Ok(raw_hwnd) = win.hwnd() else {
        return false;
    };
    let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
    let kind = normalize_backdrop(backdrop);
    let dark_val: i32 = if dark { 1 } else { 0 };
    let corner: i32 = DWMWCP_ROUND.0;
    let sbt: i32 = match kind {
        "none" => DWMSBT_NONE.0,
        "acrylic" => DWMSBT_TRANSIENTWINDOW.0,
        "mica-alt" => DWMSBT_TABBEDWINDOW.0,
        _ => DWMSBT_MAINWINDOW.0,
    };

    unsafe {
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark_val as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        );
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        );
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &sbt as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        )
        .is_ok()
    }
}

#[cfg(windows)]
pub fn apply_rounded_corners(win: &WebviewWindow) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };

    let Ok(raw_hwnd) = win.hwnd() else {
        return false;
    };
    let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
    let corner: i32 = DWMWCP_ROUND.0;
    unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        )
        .is_ok()
    }
}

#[cfg(windows)]
pub fn apply_excluded_from_peek(win: &WebviewWindow) -> bool {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_EXCLUDED_FROM_PEEK};

    let Ok(raw_hwnd) = win.hwnd() else {
        return false;
    };
    let hwnd = HWND(raw_hwnd.0 as *mut std::ffi::c_void);
    let excluded: i32 = 1;
    unsafe {
        DwmSetWindowAttribute(
            hwnd,
            DWMWA_EXCLUDED_FROM_PEEK,
            &excluded as *const i32 as *const _,
            std::mem::size_of::<i32>() as u32,
        )
        .is_ok()
    }
}

#[cfg(not(windows))]
pub fn apply_settings_backdrop(_win: &WebviewWindow, backdrop: &str, _dark: bool) -> bool {
    let _ = normalize_backdrop(backdrop);
    false
}

#[cfg(not(windows))]
pub fn apply_rounded_corners(_win: &WebviewWindow) -> bool {
    false
}

#[cfg(not(windows))]
pub fn apply_excluded_from_peek(_win: &WebviewWindow) -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_backdrop_accepts_known_modes_only() {
        assert_eq!(normalize_backdrop("mica"), "mica");
        assert_eq!(normalize_backdrop("mica-alt"), "mica-alt");
        assert_eq!(normalize_backdrop("TABBED"), "mica-alt");
        assert_eq!(normalize_backdrop("ACRYLIC"), "acrylic");
        assert_eq!(normalize_backdrop("none"), "none");
        assert_eq!(normalize_backdrop("invalid"), "mica");
    }
}
