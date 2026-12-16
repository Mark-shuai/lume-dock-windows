use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const CATALOG_CACHE_TTL: Duration = Duration::from_secs(180);

struct CachedCatalog {
    items: Vec<CatalogAppItem>,
    apps_folder_exes: HashMap<String, (String, String)>,
    created: Instant,
}

static CATALOG_CACHE: OnceLock<Mutex<Option<CachedCatalog>>> = OnceLock::new();

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DesktopItem {
    pub name: String,
    pub target: String,
    pub glyph: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanDesktopResult {
    pub items: Vec<DesktopItem>,
    pub warnings: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogAppItem {
    pub id: String,
    pub name: String,
    pub target: String,
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppIdentityRecord {
    pub source: String,
    pub target: String,
    pub args: String,
    pub working_dir: String,
    pub kind: String,
    pub identity: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ListAppsResult {
    pub items: Vec<CatalogAppItem>,
    pub warnings: Vec<String>,
    pub identities: Vec<AppIdentityRecord>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultTargets {
    pub files: String,
    pub downloads: String,
    pub music: String,
    pub calendar: String,
    pub notes: String,
}

fn strip_known_ext(name: &str) -> String {
    let lower = name.to_ascii_lowercase();
    for ext in [".lnk", ".url", ".exe", ".bat", ".cmd", ".ps1"] {
        if lower.ends_with(ext) && name.len() > ext.len() {
            return name[..name.len() - ext.len()].to_string();
        }
    }
    name.to_string()
}

fn is_desktop_shortcut(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.ends_with(".lnk")
        || lower.ends_with(".url")
        || lower.ends_with(".exe")
        || lower.ends_with(".bat")
        || lower.ends_with(".cmd")
        || lower.ends_with(".ps1")
}

#[cfg(windows)]
pub fn known_folder(id: &windows::core::GUID) -> Option<PathBuf> {
    use windows::Win32::System::Com::CoTaskMemFree;
    use windows::Win32::UI::Shell::{SHGetKnownFolderPath, KF_FLAG_DEFAULT};
    unsafe {
        let pwstr = SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, None).ok()?;
        let s = pwstr.to_string().ok();
        CoTaskMemFree(Some(pwstr.0 as *const _));
        s.filter(|v| !v.is_empty()).map(PathBuf::from)
    }
}

pub fn desktop_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::{FOLDERID_Desktop, FOLDERID_PublicDesktop};
        if let Some(p) = known_folder(&FOLDERID_Desktop) {
            roots.push(p);
        }
        if let Some(p) = known_folder(&FOLDERID_PublicDesktop) {
            roots.push(p);
        }
    }
    #[cfg(not(windows))]
    {
        if let Ok(home) = std::env::var("HOME") {
            roots.push(PathBuf::from(home).join("Desktop"));
        }
    }
    let mut seen = HashSet::new();
    roots.retain(|p| seen.insert(p.to_string_lossy().to_ascii_lowercase()));
    roots
}

pub fn scan_desktop() -> ScanDesktopResult {
    let mut items = Vec::new();
    let mut warnings = Vec::new();
    let mut readable = 0usize;
    for root in desktop_roots() {
        match fs::read_dir(&root) {
            Ok(rd) => {
                readable += 1;
                for entry in rd.flatten() {
                    let Ok(ft) = entry.file_type() else {
                        continue;
                    };
                    if !ft.is_file() && !ft.is_symlink() {
                        continue;
                    }
                    let fname = entry.file_name().to_string_lossy().to_string();
                    if !is_desktop_shortcut(&fname) {
                        continue;
                    }
                    let name = strip_known_ext(&fname);
                    let glyph = name
                        .chars()
                        .next()
                        .map(|c| c.to_uppercase().to_string())
                        .unwrap_or_else(|| "A".into());
                    items.push(DesktopItem {
                        name,
                        target: entry.path().to_string_lossy().to_string(),
                        glyph,
                        color: "blue".into(),
                    });
                }
            }
            Err(err) if err.kind() != std::io::ErrorKind::NotFound => {
                warnings.push(format!("无法读取 {}：{err}", root.display()));
            }
            Err(_) => {}
        }
    }
    ScanDesktopResult {
        items,
        warnings,
        error: if readable > 0 {
            None
        } else {
            Some("无法读取桌面，请使用手动添加或稍后重新扫描".into())
        },
    }
}

pub fn scan_taskbar_pinned_in_dir(dir: &Path) -> ScanDesktopResult {
    let mut entries: Vec<(String, PathBuf)> = Vec::new();
    let mut warnings = Vec::new();
    match fs::read_dir(dir) {
        Ok(rd) => {
            for entry in rd.flatten() {
                let Ok(ft) = entry.file_type() else {
                    continue;
                };
                if !ft.is_file() && !ft.is_symlink() {
                    continue;
                }
                let fname = entry.file_name().to_string_lossy().to_string();
                let lower = fname.to_ascii_lowercase();
                if !(lower.ends_with(".lnk") || lower.ends_with(".url")) {
                    continue;
                }
                if lower.contains("lume dock") || lower.contains("uninstall") || lower.contains("卸载") {
                    continue;
                }
                entries.push((strip_known_ext(&fname), entry.path()));
            }
        }
        Err(err) if err.kind() != std::io::ErrorKind::NotFound => {
            warnings.push(format!("无法读取任务栏固定目录：{err}"));
        }
        Err(_) => {}
    }
    entries.sort_by(|a, b| a.0.to_ascii_lowercase().cmp(&b.0.to_ascii_lowercase()));
    let mut seen = HashSet::new();
    let mut items = Vec::new();
    for (name, path) in entries.into_iter().take(24) {
        let key = path.to_string_lossy().to_ascii_lowercase();
        if !seen.insert(key) {
            continue;
        }
        let glyph = name
            .chars()
            .next()
            .map(|c| c.to_uppercase().to_string())
            .unwrap_or_else(|| "A".into());
        items.push(DesktopItem {
            name,
            target: path.to_string_lossy().to_string(),
            glyph,
            color: "blue".into(),
        });
    }
    ScanDesktopResult {
        items,
        warnings,
        error: None,
    }
}

/// Scans shortcuts pinned by the user to the native Windows Taskbar
/// (`%APPDATA%\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar`).
pub fn scan_taskbar_pinned() -> ScanDesktopResult {
    let appdata = {
        #[cfg(windows)]
        {
            use windows::Win32::UI::Shell::FOLDERID_RoamingAppData;
            known_folder(&FOLDERID_RoamingAppData)
                .or_else(|| std::env::var("APPDATA").ok().map(PathBuf::from))
        }
        #[cfg(not(windows))]
        {
            std::env::var("APPDATA").ok().map(PathBuf::from)
        }
    };
    let Some(base) = appdata else {
        return ScanDesktopResult {
            items: Vec::new(),
            warnings: Vec::new(),
            error: None,
        };
    };
    let dir = base
        .join("Microsoft")
        .join("Internet Explorer")
        .join("Quick Launch")
        .join("User Pinned")
        .join("TaskBar");
    scan_taskbar_pinned_in_dir(&dir)
}

#[cfg_attr(not(windows), allow(dead_code))]
fn collect_start_menu_dir(dir: &Path, depth: usize, out: &mut Vec<CatalogAppItem>) {
    if depth > 4 || out.len() >= 1600 {
        return;
    }
    let Ok(rd) = fs::read_dir(dir) else {
        return;
    };
    for entry in rd.flatten() {
        let p = entry.path();
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if ft.is_dir() {
            collect_start_menu_dir(&p, depth + 1, out);
            continue;
        }
        let fname = entry.file_name().to_string_lossy().to_string();
        let lower = fname.to_ascii_lowercase();
        if !lower.ends_with(".lnk") && !lower.ends_with(".appref-ms") {
            continue;
        }
        if lower.contains("uninstall") || lower.contains("卸载") || lower.contains("readme") {
            continue;
        }
        let name = strip_known_ext(&fname);
        let target = p.to_string_lossy().to_string();
        out.push(CatalogAppItem {
            id: format!("sm-{}", target.to_ascii_lowercase()),
            name,
            target,
            source: "开始菜单".into(),
        });
    }
}

/// Parses a Windows GUID string like `{6D809377-6AF0-444B-8957-A3773F02200E}` into the
/// big-endian `u128` representation accepted by `windows::core::GUID::from_u128`.
pub fn parse_guid_u128(raw: &str) -> Option<u128> {
    let inner = raw.trim().strip_prefix('{')?.strip_suffix('}')?;
    let hex: String = inner.chars().filter(|&c| c != '-').collect();
    if hex.len() != 32 || !hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        return None;
    }
    u128::from_str_radix(&hex, 16).ok()
}

/// Expands Windows `FOLDERID_AppsFolder` AppUserModelID paths prefixed with known folder GUIDs
/// (e.g. `{6D809377-6AF0-444B-8957-A3773F02200E}\Tencent\WeChat\WeChat.exe`) into real filesystem
/// executable paths so AppsFolder entries merge cleanly with Start Menu & desktop shortcuts.
pub fn expand_known_folder_guid_with<F>(raw: &str, lookup: F) -> Option<String>
where
    F: Fn(&str) -> Option<String>,
{
    let trimmed = raw.trim();
    if !trimmed.starts_with('{') {
        return None;
    }
    let close = trimmed.find('}')?;
    let guid = trimmed[..=close].to_ascii_lowercase();
    let rest = trimmed[close + 1..].trim_start_matches(['\\', '/']);
    if rest.is_empty() {
        return None;
    }
    let env_key = match guid.as_str() {
        "{6d809377-6af0-444b-8957-a3773f02200e}" | "{905e63b6-c1bf-494e-b29c-65b732d3d21a}" => "ProgramFiles",
        "{7c5a40ef-a0fb-4bfc-874a-c0f2e0b9fa8e}" => "ProgramFiles(x86)",
        "{f7f1ed05-9f6d-47a2-aaae-29d317c6f066}" | "{6365d5a7-0f0d-45e5-87f6-0da56b6a4f7d}" => "CommonProgramFiles",
        "{de974d24-d9c6-4d3e-bf91-f4455120b917}" => "CommonProgramFiles(x86)",
        "{f38bf404-1d43-42f2-9305-67de0b28fc23}" => "SystemRoot",
        "{1ac14e77-02e7-4e5d-b744-2eb1ae5198b7}" => "SYSTEM32_SPECIAL",
        "{d65231b0-b2f1-4857-a4ce-a8e7c6ea7d27}" => "SYSWOW64_SPECIAL",
        "{f1b32785-6fba-4fcf-9d55-7b8e7f157091}" => "LOCALAPPDATA",
        "{3eb685db-65f9-4cf6-a03a-e3ef65729f3d}" => "APPDATA",
        "{62ab5d82-fdc1-4dc3-a9dd-070d1d495d97}" => "ProgramData",
        "{5e6c858f-0e22-4760-9afe-ea3317b67173}" => "USERPROFILE",
        "{dfdf76a2-c82a-4d63-906a-5644ac457385}" => "PUBLIC",
        _ => return None,
    };
    let base = if env_key == "SYSTEM32_SPECIAL" {
        let root = lookup("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        format!("{}\\System32", root.trim_end_matches(['\\', '/']))
    } else if env_key == "SYSWOW64_SPECIAL" {
        let root = lookup("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        format!("{}\\SysWOW64", root.trim_end_matches(['\\', '/']))
    } else {
        lookup(env_key)?
    };
    let base_clean = base.trim().trim_end_matches(['\\', '/']);
    if base_clean.is_empty() {
        return None;
    }
    Some(format!("{base_clean}\\{}", rest.replace('/', "\\")))
}

pub fn expand_known_folder_guid_path(raw: &str) -> Option<String> {
    #[cfg(windows)]
    {
        let trimmed = raw.trim();
        if trimmed.starts_with('{') {
            if let Some(close) = trimmed.find('}') {
                let guid_str = &trimmed[..=close];
                let rest = trimmed[close + 1..].trim_start_matches(['\\', '/']);
                if !rest.is_empty() {
                    if let Some(val) = parse_guid_u128(guid_str) {
                        let guid = windows::core::GUID::from_u128(val);
                        if let Some(base) = known_folder(&guid) {
                            let base_s = base.to_string_lossy();
                            let base_clean = base_s.trim().trim_end_matches(['\\', '/']);
                            if !base_clean.is_empty() {
                                return Some(format!("{base_clean}\\{}", rest.replace('/', "\\")));
                            }
                        }
                    }
                }
            }
        }
    }
    expand_known_folder_guid_with(raw, |k| std::env::var(k).ok().filter(|v| !v.trim().is_empty()))
}

fn tokenize_launch_args(raw: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    for ch in raw.chars() {
        match ch {
            '"' => {
                in_quotes = !in_quotes;
                current.push(ch);
            }
            c if c.is_whitespace() && !in_quotes => {
                if !current.is_empty() {
                    tokens.push(std::mem::take(&mut current));
                }
            }
            _ => current.push(ch),
        }
    }
    if !current.is_empty() {
        tokens.push(current);
    }
    tokens
}

fn is_harmless_source_flag_token(tok_low: &str) -> bool {
    let unquoted = tok_low.trim_matches('"');
    if matches!(
        unquoted,
        "--shortcut"
            | "-shortcut"
            | "/shortcut"
            | "--desktop"
            | "-desktop"
            | "/desktop"
            | "--startmenu"
            | "-startmenu"
            | "/startmenu"
            | "--from-desktop"
            | "--from-startmenu"
            | "--from-shortcut"
            | "--from_desktop"
            | "--from_startmenu"
            | "--from_shortcut"
            | "-fromdesktop"
            | "/fromdesktop"
            | "-fromstartmenu"
            | "/fromstartmenu"
            | "--launch"
            | "/launch"
            | "--autorun"
            | "/autorun"
    ) {
        return true;
    }
    if let Some((key, _val)) = unquoted.split_once('=').or_else(|| unquoted.split_once(':')) {
        if matches!(
            key,
            "--from"
                | "-from"
                | "/from"
                | "--source"
                | "-source"
                | "/source"
                | "--launch-from"
                | "--launch_from"
                | "-launch-from"
                | "--start-from"
                | "--start_from"
                | "-start-from"
                | "--run-from"
                | "--run_from"
                | "--entry"
                | "/entry"
                | "--channel"
                | "--scene"
                | "--fromtype"
                | "-fromtype"
                | "/fromtype"
                | "--starttype"
                | "--start-type"
                | "--start_type"
        ) {
            return true;
        }
    }
    false
}

/// Strips harmless shortcut-origin telemetry flags (such as `--from=desktop`, `/from=startmenu`,
/// `--source=shortcut`) so desktop shortcuts, Start Menu shortcuts, and AppsFolder entries for
/// the exact same executable merge cleanly, while preserving meaningful arguments like
/// `--profile Work`, `--app=...`, or file paths.
pub fn normalize_launch_args(raw: &str) -> String {
    let tokens = tokenize_launch_args(raw.trim());
    if tokens.is_empty() {
        return String::new();
    }
    let mut kept = Vec::with_capacity(tokens.len());
    let mut i = 0;
    while i < tokens.len() {
        let low = tokens[i].to_ascii_lowercase();
        if is_harmless_source_flag_token(&low) {
            i += 1;
            continue;
        }
        if matches!(
            low.as_str(),
            "--from" | "-from" | "/from" | "--source" | "-source" | "/source" | "--launch-from" | "--start-from"
        ) {
            if let Some(next) = tokens.get(i + 1) {
                let nlow = next.trim_matches('"').to_ascii_lowercase();
                if matches!(
                    nlow.as_str(),
                    "desktop" | "startmenu" | "start_menu" | "shortcut" | "start" | "icon" | "launcher" | "taskbar" | "dock"
                ) {
                    i += 2;
                    continue;
                }
            }
        }
        kept.push(low);
        i += 1;
    }
    kept.join(" ")
}

fn canonical_exe_and_args(raw_target: &str, raw_args: &str) -> Option<(String, String)> {
    let trimmed_target = raw_target.trim().trim_matches('"');
    let canonical_target = fs::canonicalize(trimmed_target)
        .map(|p| {
            let s = p.to_string_lossy().to_string();
            s.strip_prefix("\\\\?\\").unwrap_or(&s).to_string()
        })
        .unwrap_or_else(|_| trimmed_target.to_string());
    let mut exe_key = crate::win_windows::executable_key(&canonical_target);
    let mut args = normalize_launch_args(raw_args);
    if exe_key.is_empty() {
        return None;
    }
    // Resolve Squirrel Update.exe --processStart RealApp.exe so desktop/Start Menu/AppsFolder match.
    if exe_key.ends_with("\\update.exe") {
        if let Some(sq_name) = crate::win_windows::extract_squirrel_process_start(raw_args) {
            if let Some((parent, _)) = exe_key.rsplit_once('\\') {
                let mut resolved = format!("{parent}\\{sq_name}");
                if let Ok(rd) = fs::read_dir(parent) {
                    for ent in rd.flatten() {
                        let cand = ent.path().join(&sq_name);
                        if cand.is_file() {
                            let ck = crate::win_windows::executable_key(&cand.to_string_lossy());
                            if !ck.is_empty() {
                                resolved = ck;
                                break;
                            }
                        }
                    }
                }
                exe_key = resolved;
                args.clear();
            }
        }
    }
    if exe_key.ends_with(".exe") || exe_key.ends_with(".com") {
        Some((exe_key, args))
    } else {
        None
    }
}

fn normalize_catalog_name(raw: &str) -> String {
    let mut s = raw.trim().to_ascii_lowercase();
    for suffix in [" - 快捷方式", " - shortcut", ".lnk", ".exe"] {
        if let Some(stripped) = s.strip_suffix(suffix) {
            s = stripped.trim().to_string();
        }
    }
    s
}

fn record_plain_exe_key(rec: &AppIdentityRecord) -> Option<String> {
    if !rec.args.trim().is_empty() {
        return None;
    }
    rec.identity.iter().find_map(|k| {
        k.strip_prefix("exe:")
            .and_then(|rest| rest.strip_suffix('|'))
            .filter(|p| !p.is_empty())
            .map(|s| s.to_string())
    })
}

/// Bridges opaque `apps-folder:<AppId>` entries (those without a resolvable `.exe` path)
/// to same-named Start Menu / user-collected shortcuts with no custom CLI args whenever all
/// same-named entries resolve to a single logical application (deduped across User + Common
/// Start Menus and desktop shortcuts).
pub fn bridge_opaque_apps_folder_identities(
    items: &[CatalogAppItem],
    identities: &mut [AppIdentityRecord],
) {
    let mut id_idx_by_source: HashMap<String, usize> = HashMap::new();
    for (idx, rec) in identities.iter().enumerate() {
        id_idx_by_source.insert(rec.source.to_ascii_lowercase(), idx);
    }

    // Collect candidate plain-exe entries by normalized display name from Start Menu items
    // and any user-collected `.lnk`/`.exe` records present in `identities`.
    let mut candidates_by_name: HashMap<String, Vec<usize>> = HashMap::new();
    let mut indexed_rec_sources: HashSet<usize> = HashSet::new();
    for it in items {
        if it.source != "开始菜单" {
            continue;
        }
        let norm = normalize_catalog_name(&it.name);
        if norm.is_empty() {
            continue;
        }
        let Some(&rec_idx) = id_idx_by_source.get(&it.target.to_ascii_lowercase()) else {
            continue;
        };
        if record_plain_exe_key(&identities[rec_idx]).is_some() {
            candidates_by_name.entry(norm).or_default().push(rec_idx);
            indexed_rec_sources.insert(rec_idx);
        }
    }
    for (rec_idx, rec) in identities.iter().enumerate() {
        if indexed_rec_sources.contains(&rec_idx) {
            continue;
        }
        if rec.source.to_ascii_lowercase().starts_with("apps-folder:") {
            continue;
        }
        if record_plain_exe_key(rec).is_none() {
            continue;
        }
        let file_name = rec
            .source
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or("");
        let norm = normalize_catalog_name(&strip_known_ext(file_name));
        if !norm.is_empty() {
            candidates_by_name.entry(norm).or_default().push(rec_idx);
        }
    }

    for it in items {
        if it.source != "已安装应用" {
            continue;
        }
        let Some(app_id) = it.target.strip_prefix("apps-folder:") else {
            continue;
        };
        let Some(&af_idx) = id_idx_by_source.get(&it.target.to_ascii_lowercase()) else {
            continue;
        };
        // Only bridge if AppsFolder didn't already resolve to a concrete exe: key
        if identities[af_idx].identity.iter().any(|k| k.starts_with("exe:")) {
            continue;
        }
        let norm = normalize_catalog_name(&it.name);
        if let Some(matches) = candidates_by_name.get(&norm) {
            let mut distinct_groups: HashSet<String> = HashSet::new();
            for &idx in matches {
                if let Some(exe) = record_plain_exe_key(&identities[idx]) {
                    let group = crate::win_windows::app_install_dir_prefix_pub(&exe)
                        .unwrap_or(exe);
                    distinct_groups.insert(group);
                }
            }
            if distinct_groups.len() == 1 {
                let app_key = format!("app:{}", app_id.to_ascii_lowercase());
                for &idx in matches {
                    if !identities[idx].identity.contains(&app_key) {
                        identities[idx].identity.push(app_key.clone());
                    }
                }
            }
        }
    }
}

#[cfg(windows)]
fn enumerate_apps_folder() -> (Vec<CatalogAppItem>, HashMap<String, (String, String)>) {
    use windows::core::{Interface, GUID};
    use windows::Win32::System::Com::{
        CoInitializeEx, CoTaskMemFree, CoUninitialize, COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;
    use windows::Win32::UI::Shell::{
        BHID_EnumItems, FOLDERID_AppsFolder, IEnumShellItems, IShellItem, IShellItem2,
        SHGetKnownFolderItem, KF_FLAG_DEFAULT, SIGDN_NORMALDISPLAY,
    };

    const PKEY_APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
        fmtid: GUID::from_u128(0x9F4C2855_9F79_4B39_A8D0_E1D42DE1D5F3),
        pid: 5,
    };
    const PKEY_LINK_TARGET_PARSING_PATH: PROPERTYKEY = PROPERTYKEY {
        fmtid: GUID::from_u128(0xB9B4B3FC_2B51_4A42_B5D8_324146AFCF25),
        pid: 2,
    };
    const PKEY_LINK_ARGUMENTS: PROPERTYKEY = PROPERTYKEY {
        fmtid: GUID::from_u128(0x436F2667_14E2_4FEB_B30A_146653B5B674),
        pid: 100,
    };

    let mut out = Vec::new();
    let mut resolved_exes: HashMap<String, (String, String)> = HashMap::new();
    unsafe {
        let com_ok = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let _ = (|| -> windows::core::Result<()> {
            let folder: IShellItem =
                SHGetKnownFolderItem(&FOLDERID_AppsFolder, KF_FLAG_DEFAULT, None)?;
            let enumerator: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems)?;
            loop {
                let mut item: [Option<IShellItem>; 1] = [None];
                let mut fetched = 0u32;
                if enumerator.Next(&mut item, Some(&mut fetched)).is_err() || fetched == 0 {
                    break;
                }
                let Some(shell_item) = item[0].take() else {
                    break;
                };
                let name = match shell_item.GetDisplayName(SIGDN_NORMALDISPLAY) {
                    Ok(pw) => {
                        let s = pw.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(pw.0 as *const _));
                        s
                    }
                    Err(_) => String::new(),
                };
                if name.trim().is_empty() {
                    continue;
                }
                let item2 = shell_item.cast::<IShellItem2>().ok();
                let read_prop = |pkey: &PROPERTYKEY| -> String {
                    item2
                        .as_ref()
                        .and_then(|s2| s2.GetString(pkey).ok())
                        .map(|pw| {
                            let s = pw.to_string().unwrap_or_default();
                            CoTaskMemFree(Some(pw.0 as *const _));
                            s
                        })
                        .unwrap_or_default()
                };
                let app_id = read_prop(&PKEY_APP_USER_MODEL_ID);
                if app_id.trim().is_empty() {
                    continue;
                }
                let target_parsing = read_prop(&PKEY_LINK_TARGET_PARSING_PATH);
                let link_args = read_prop(&PKEY_LINK_ARGUMENTS);
                let target = format!("apps-folder:{app_id}");

                // Resolve concrete executable path for Win32 apps inside FOLDERID_AppsFolder,
                // chaining TargetParsingPath -> KnownFolder GUID expansion -> raw .exe AppID.
                let exe_pair = {
                    let tp = target_parsing.trim();
                    let from_tp = if !tp.is_empty() {
                        let tp_expanded = expand_known_folder_guid_path(tp)
                            .unwrap_or_else(|| tp.to_string());
                        if tp_expanded.to_ascii_lowercase().ends_with(".lnk") {
                            crate::win_windows::resolve_lnk_details(&tp_expanded).and_then(
                                |(t, a, _)| {
                                    canonical_exe_and_args(
                                        &t,
                                        if link_args.trim().is_empty() { &a } else { &link_args },
                                    )
                                },
                            )
                        } else {
                            canonical_exe_and_args(&tp_expanded, &link_args)
                        }
                    } else {
                        None
                    };
                    from_tp
                        .or_else(|| {
                            expand_known_folder_guid_path(&app_id)
                                .and_then(|expanded| canonical_exe_and_args(&expanded, &link_args))
                        })
                        .or_else(|| {
                            if app_id.to_ascii_lowercase().ends_with(".exe") {
                                canonical_exe_and_args(&app_id, &link_args)
                            } else {
                                None
                            }
                        })
                };
                if let Some(pair) = exe_pair {
                    resolved_exes.insert(target.to_ascii_lowercase(), pair);
                }

                out.push(CatalogAppItem {
                    id: format!("af-{}", app_id.to_ascii_lowercase()),
                    name: name.trim().to_string(),
                    target,
                    source: "已安装应用".into(),
                });
                if out.len() >= 1500 {
                    break;
                }
            }
            Ok(())
        })();
        if com_ok {
            CoUninitialize();
        }
    }
    (out, resolved_exes)
}

#[cfg(not(windows))]
#[allow(dead_code)]
fn enumerate_apps_folder() -> (Vec<CatalogAppItem>, HashMap<String, (String, String)>) {
    (Vec::new(), HashMap::new())
}

pub fn list_apps(extra_targets: &[String], refresh: bool) -> ListAppsResult {
    let cache = CATALOG_CACHE.get_or_init(|| Mutex::new(None));
    #[cfg_attr(not(windows), allow(unused_mut))]
    let (mut items, mut apps_folder_exes): (Vec<CatalogAppItem>, HashMap<String, (String, String)>) =
        if !refresh {
            cache
                .lock()
                .ok()
                .and_then(|g| {
                    g.as_ref()
                        .filter(|c| c.created.elapsed() < CATALOG_CACHE_TTL)
                        .map(|c| (c.items.clone(), c.apps_folder_exes.clone()))
                })
                .unwrap_or_default()
        } else {
            (Vec::new(), HashMap::new())
        };

    if items.is_empty() {
        #[cfg(windows)]
        {
            use windows::Win32::UI::Shell::{FOLDERID_CommonPrograms, FOLDERID_Programs};
            if let Some(p) = known_folder(&FOLDERID_Programs) {
                collect_start_menu_dir(&p, 0, &mut items);
            }
            if let Some(p) = known_folder(&FOLDERID_CommonPrograms) {
                collect_start_menu_dir(&p, 0, &mut items);
            }
            let (af_items, af_exes) = enumerate_apps_folder();
            items.extend(af_items);
            apps_folder_exes = af_exes;
        }
        let mut seen_target = HashSet::new();
        items.retain(|it| seen_target.insert(it.target.to_ascii_lowercase()));
        if !items.is_empty() {
            if let Ok(mut g) = cache.lock() {
                *g = Some(CachedCatalog {
                    items: items.clone(),
                    apps_folder_exes: apps_folder_exes.clone(),
                    created: Instant::now(),
                });
            }
        }
    }

    let warnings = Vec::new();

    let mut all_targets = Vec::with_capacity(items.len() + extra_targets.len());
    for it in &items {
        all_targets.push(it.target.clone());
    }
    for t in extra_targets.iter().take(2000) {
        all_targets.push(t.clone());
    }

    let mut identities = Vec::new();
    let mut id_seen = HashSet::new();
    let mut resolved_cache: HashMap<String, Option<(String, String, String)>> = HashMap::new();
    for raw in all_targets {
        let trimmed = raw.trim();
        let lower = trimmed.to_ascii_lowercase();
        if trimmed.is_empty() || !id_seen.insert(lower.clone()) {
            continue;
        }
        if let Some(app_id) = trimmed.strip_prefix("apps-folder:") {
            let mut ids = vec![format!("app:{}", app_id.to_ascii_lowercase())];
            let mut resolved_target = trimmed.to_string();
            let mut resolved_args = String::new();
            let exe_pair = apps_folder_exes.get(&lower).cloned().or_else(|| {
                expand_known_folder_guid_path(app_id)
                    .and_then(|p| canonical_exe_and_args(&p, ""))
                    .or_else(|| {
                        if app_id.to_ascii_lowercase().ends_with(".exe") {
                            canonical_exe_and_args(app_id, "")
                        } else {
                            None
                        }
                    })
            });
            if let Some((exe_key, args)) = exe_pair {
                ids.push(format!("exe:{exe_key}|{args}"));
                resolved_target = exe_key;
                resolved_args = args;
            }
            identities.push(AppIdentityRecord {
                source: trimmed.to_string(),
                target: resolved_target,
                args: resolved_args,
                working_dir: String::new(),
                kind: "app".into(),
                identity: ids,
            });
            continue;
        }
        if lower.ends_with(".lnk") {
            let details = resolved_cache
                .entry(lower.clone())
                .or_insert_with(|| crate::win_windows::resolve_lnk_details(trimmed))
                .clone();
            let (target, raw_args, wd) = details.unwrap_or_default();
            let norm_args_check = normalize_launch_args(&raw_args);
            let mut ids = Vec::new();
            let mut is_app = false;
            let mut stored_args = norm_args_check.clone();
            if let Some((exe_key, norm_args)) = canonical_exe_and_args(&target, &raw_args) {
                is_app = true;
                stored_args = norm_args.clone();
                ids.push(format!("exe:{exe_key}|{norm_args}"));
            }
            // Always resolve PKEY_AppUserModel_ID for argument-free shortcuts, including MSI
            // advertised shortcuts and Store `.lnk` files whose GetPath() is empty.
            if stored_args.is_empty() {
                if let Some(app_id) = crate::win_windows::resolve_lnk_app_id(trimmed) {
                    is_app = true;
                    let app_key = format!("app:{}", app_id.to_ascii_lowercase());
                    if !ids.contains(&app_key) {
                        ids.push(app_key);
                    }
                }
            }
            if !target.is_empty() || !ids.is_empty() {
                identities.push(AppIdentityRecord {
                    source: trimmed.to_string(),
                    target,
                    args: stored_args,
                    working_dir: wd,
                    kind: if is_app { "app" } else { "shortcut" }.into(),
                    identity: ids,
                });
            }
        } else if lower.ends_with(".exe") || lower.ends_with(".com") {
            if let Some((exe_key, _)) = canonical_exe_and_args(trimmed, "") {
                identities.push(AppIdentityRecord {
                    source: trimmed.to_string(),
                    target: exe_key.clone(),
                    args: String::new(),
                    working_dir: String::new(),
                    kind: "app".into(),
                    identity: vec![format!("exe:{exe_key}|")],
                });
            }
        } else if lower.ends_with(".url") {
            if let Some(url) = extract_url_shortcut_target(trimmed) {
                let url_low = url.to_ascii_lowercase();
                let is_game_or_app = !url_low.starts_with("http://") && !url_low.starts_with("https://");
                identities.push(AppIdentityRecord {
                    source: trimmed.to_string(),
                    target: url,
                    args: String::new(),
                    working_dir: String::new(),
                    kind: if is_game_or_app { "app" } else { "shortcut" }.into(),
                    identity: vec![format!("url:{url_low}")],
                });
            }
        }
    }

    bridge_opaque_apps_folder_identities(&items, &mut identities);
    bridge_same_dir_wrapper_launchers(&mut identities);
    bridge_same_name_same_install_dir(&items, &mut identities);

    ListAppsResult {
        items,
        warnings,
        identities,
    }
}

fn is_wrapper_launcher_exe(base: &str) -> bool {
    base.contains("launcher")
        || base.contains("launch")
        || base.contains("start")
        || base.contains("bootstrap")
        || base.contains("loader")
        || base.contains("stub")
        || base.contains("updater")
        || base == "update.exe"
        || base.contains("wrapper")
}

/// Links argument-free launcher wrappers (e.g. `QQScLauncher.exe`, `WeChatStart.exe`, `ksolaunch.exe`)
/// to a sibling main executable inside the same non-system installation directory so
/// desktop shortcuts, Start Menu shortcuts, and AppsFolder entries merge into one card.
pub fn bridge_same_dir_wrapper_launchers(identities: &mut [AppIdentityRecord]) {
    let mut main_by_dir: HashMap<String, Vec<String>> = HashMap::new();
    for rec in identities.iter() {
        let Some(exe_key) = record_plain_exe_key(rec) else {
            continue;
        };
        let base = exe_key.rsplit('\\').next().unwrap_or("");
        if is_wrapper_launcher_exe(base) {
            continue;
        }
        if let Some(dir) = crate::win_windows::app_install_dir_prefix_pub(&exe_key) {
            let entry = main_by_dir.entry(dir).or_default();
            let full_key = format!("exe:{exe_key}|");
            if !entry.contains(&full_key) {
                entry.push(full_key);
            }
        }
    }
    for rec in identities.iter_mut() {
        let Some(exe_key) = record_plain_exe_key(rec) else {
            continue;
        };
        let base = exe_key.rsplit('\\').next().unwrap_or("");
        if !is_wrapper_launcher_exe(base) {
            continue;
        }
        if let Some(dir) = crate::win_windows::app_install_dir_prefix_pub(&exe_key) {
            if let Some(mains) = main_by_dir.get(&dir) {
                if mains.len() == 1 && !rec.identity.contains(&mains[0]) {
                    rec.identity.push(mains[0].clone());
                }
            }
        }
    }
}

/// Bridges versioned executables for the same app name within the same non-system installation root
/// (e.g. `Weixin\Weixin.exe` vs `Weixin\4.0.3.22\Weixin.exe`, `QQNT\QQ.exe` vs `QQNT\versions\9.9.18\QQ.exe`)
/// while strictly keeping distinct install directories separate.
pub fn bridge_same_name_same_install_dir(
    items: &[CatalogAppItem],
    identities: &mut [AppIdentityRecord],
) {
    let mut name_by_source: HashMap<String, String> = HashMap::new();
    for it in items {
        let norm = normalize_catalog_name(&it.name);
        if !norm.is_empty() {
            name_by_source.insert(it.target.to_ascii_lowercase(), norm);
        }
    }
    let mut groups: HashMap<(String, String), Vec<usize>> = HashMap::new();
    for (idx, rec) in identities.iter().enumerate() {
        let Some(exe_key) = record_plain_exe_key(rec) else {
            continue;
        };
        let Some(dir) = crate::win_windows::app_install_dir_prefix_pub(&exe_key) else {
            continue;
        };
        let norm_name = name_by_source
            .get(&rec.source.to_ascii_lowercase())
            .cloned()
            .unwrap_or_else(|| {
                let fname = rec.source.rsplit(['\\', '/']).next().unwrap_or("");
                normalize_catalog_name(&strip_known_ext(fname))
            });
        if norm_name.is_empty() {
            continue;
        }
        groups.entry((norm_name, dir)).or_default().push(idx);
    }
    for indices in groups.values() {
        if indices.len() < 2 {
            continue;
        }
        let Some(canonical_key) = indices
            .iter()
            .filter_map(|&idx| record_plain_exe_key(&identities[idx]))
            .min()
            .map(|exe| format!("exe:{exe}|"))
        else {
            continue;
        };
        for &idx in indices {
            if !identities[idx].identity.contains(&canonical_key) {
                identities[idx].identity.push(canonical_key.clone());
            }
        }
    }
}

fn parse_url_shortcut_content(text: &str) -> Option<String> {
    for line in text.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed
            .strip_prefix("URL=")
            .or_else(|| trimmed.strip_prefix("url="))
        {
            let value = rest.trim();
            if !value.is_empty() && value.len() <= 2048 {
                return Some(value.to_string());
            }
        }
    }
    None
}

fn extract_url_shortcut_target(path: &str) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    if bytes.len() > 64 * 1024 {
        return None;
    }
    let text = String::from_utf8_lossy(&bytes);
    parse_url_shortcut_content(&text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_folder_guid_expansion_resolves_apps_folder_paths() {
        assert_eq!(
            parse_guid_u128("{6D809377-6AF0-444B-8957-A3773F02200E}"),
            Some(0x6D809377_6AF0_444B_8957_A3773F02200E)
        );
        assert_eq!(parse_guid_u128("not-a-guid"), None);
        let lookup = |k: &str| match k {
            "ProgramFiles" => Some("C:\\Program Files".into()),
            "ProgramFiles(x86)" => Some("C:\\Program Files (x86)".into()),
            "CommonProgramFiles" => Some("C:\\Program Files\\Common Files".into()),
            "LOCALAPPDATA" => Some("C:\\Users\\Alice\\AppData\\Local".into()),
            "SystemRoot" => Some("C:\\Windows".into()),
            "PUBLIC" => Some("C:\\Users\\Public".into()),
            _ => None,
        };
        assert_eq!(
            expand_known_folder_guid_with(
                "{6D809377-6AF0-444B-8957-A3773F02200E}\\Tencent\\Weixin\\Weixin.exe",
                lookup
            )
            .as_deref(),
            Some("C:\\Program Files\\Tencent\\Weixin\\Weixin.exe")
        );
        assert_eq!(
            expand_known_folder_guid_with(
                "{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\notepad.exe",
                lookup
            )
            .as_deref(),
            Some("C:\\Windows\\System32\\notepad.exe")
        );
        assert_eq!(
            expand_known_folder_guid_with(
                "{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}\\cmd.exe",
                lookup
            )
            .as_deref(),
            Some("C:\\Windows\\SysWOW64\\cmd.exe")
        );
        assert_eq!(expand_known_folder_guid_with("Tencent.Weixin", lookup), None);
    }

    #[test]
    fn launch_args_strip_shortcut_telemetry_but_keep_profiles_and_files() {
        assert_eq!(normalize_launch_args("--from=desktop"), "");
        assert_eq!(normalize_launch_args("/from=startmenu --shortcut"), "");
        assert_eq!(normalize_launch_args("--source desktop /desktop"), "");
        assert_eq!(
            normalize_launch_args("--from=desktop --profile-directory=\"Profile 2\""),
            "--profile-directory=\"profile 2\""
        );
        assert_eq!(
            normalize_launch_args("--app=https://example.com"),
            "--app=https://example.com"
        );
        assert_eq!(
            parse_url_shortcut_content("[InternetShortcut]\r\nURL=steam://rungameid/730\r\n").as_deref(),
            Some("steam://rungameid/730")
        );
    }

    #[test]
    fn opaque_apps_folder_and_wrapper_launchers_bridge_into_single_identity() {
        let items = vec![
            CatalogAppItem {
                id: "sm-user-wechat".into(),
                name: "微信".into(),
                target: "C:\\Users\\Alice\\Start Menu\\微信.lnk".into(),
                source: "开始菜单".into(),
            },
            CatalogAppItem {
                id: "sm-common-wechat".into(),
                name: "微信".into(),
                target: "C:\\ProgramData\\Start Menu\\微信.lnk".into(),
                source: "开始菜单".into(),
            },
            CatalogAppItem {
                id: "af-wechat".into(),
                name: "微信".into(),
                target: "apps-folder:Tencent.Weixin".into(),
                source: "已安装应用".into(),
            },
        ];
        let mut identities = vec![
            AppIdentityRecord {
                source: "C:\\Users\\Alice\\Start Menu\\微信.lnk".into(),
                target: "D:\\Program Files\\Tencent\\Weixin\\4.0.3.22\\Weixin.exe".into(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec!["exe:d:\\program files\\tencent\\weixin\\4.0.3.22\\weixin.exe|".into()],
            },
            AppIdentityRecord {
                source: "C:\\ProgramData\\Start Menu\\微信.lnk".into(),
                target: "D:\\Program Files\\Tencent\\Weixin\\Weixin.exe".into(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec!["exe:d:\\program files\\tencent\\weixin\\weixin.exe|".into()],
            },
            AppIdentityRecord {
                source: "apps-folder:Tencent.Weixin".into(),
                target: "apps-folder:Tencent.Weixin".into(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec!["app:tencent.weixin".into()],
            },
            AppIdentityRecord {
                source: "C:\\Users\\Alice\\Desktop\\微信.lnk".into(),
                target: "D:\\Program Files\\Tencent\\Weixin\\WeixinLauncher.exe".into(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec!["exe:d:\\program files\\tencent\\weixin\\weixinlauncher.exe|".into()],
            },
        ];
        bridge_opaque_apps_folder_identities(&items, &mut identities);
        bridge_same_dir_wrapper_launchers(&mut identities);
        bridge_same_name_same_install_dir(&items, &mut identities);

        // Dual Start Menu + Desktop + AppsFolder all converge onto one logical identity
        assert!(identities[0].identity.contains(&"app:tencent.weixin".to_string()));
        assert!(identities[1].identity.contains(&"app:tencent.weixin".to_string()));
        assert!(identities[3].identity.contains(&"app:tencent.weixin".to_string()));
        assert!(identities[1]
            .identity
            .contains(&"exe:d:\\program files\\tencent\\weixin\\4.0.3.22\\weixin.exe|".to_string()));
    }

    #[test]
    fn taskbar_pinned_scanner_reads_shortcuts_and_skips_self_and_uninstallers() {
        let dir = std::env::temp_dir().join(format!(
            "lume-dock-taskbar-pin-test-{}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Google Chrome.lnk"), b"stub").unwrap();
        fs::write(dir.join("WeChat.lnk"), b"stub").unwrap();
        fs::write(dir.join("Lume Dock.lnk"), b"stub").unwrap();
        fs::write(dir.join("Uninstall App.lnk"), b"stub").unwrap();
        fs::write(dir.join("desktop.ini"), b"ignore").unwrap();

        let res = scan_taskbar_pinned_in_dir(&dir);
        let names: Vec<String> = res.items.iter().map(|i| i.name.clone()).collect();
        assert_eq!(names, vec!["Google Chrome", "WeChat"]);
        let _ = fs::remove_dir_all(&dir);
    }
}

pub fn default_targets() -> DefaultTargets {
    #[cfg(windows)]
    {
        use windows::Win32::UI::Shell::{FOLDERID_Downloads, FOLDERID_Music, FOLDERID_Profile};
        let home = known_folder(&FOLDERID_Profile)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let downloads = known_folder(&FOLDERID_Downloads)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        let music = known_folder(&FOLDERID_Music)
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default();
        return DefaultTargets {
            files: home,
            downloads,
            music,
            calendar: "ms-calendar:".into(),
            notes: "ms-stickynotes:".into(),
        };
    }
    #[cfg(not(windows))]
    {
        let home = std::env::var("HOME").unwrap_or_default();
        DefaultTargets {
            files: home.clone(),
            downloads: format!("{home}/Downloads"),
            music: format!("{home}/Music"),
            calendar: "ms-calendar:".into(),
            notes: "ms-stickynotes:".into(),
        }
    }
}
