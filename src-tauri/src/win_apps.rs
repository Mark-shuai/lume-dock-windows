use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const CATALOG_CACHE_TTL: Duration = Duration::from_secs(180);

struct CachedCatalog {
    items: Vec<CatalogAppItem>,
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

#[cfg(windows)]
fn enumerate_apps_folder() -> Vec<CatalogAppItem> {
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

    let mut out = Vec::new();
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
                let app_id = shell_item
                    .cast::<IShellItem2>()
                    .ok()
                    .and_then(|s2| s2.GetString(&PKEY_APP_USER_MODEL_ID).ok())
                    .map(|pw| {
                        let s = pw.to_string().unwrap_or_default();
                        CoTaskMemFree(Some(pw.0 as *const _));
                        s
                    })
                    .unwrap_or_default();
                if app_id.trim().is_empty() {
                    continue;
                }
                let target = format!("apps-folder:{app_id}");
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
    out
}

#[cfg(not(windows))]
#[allow(dead_code)]
fn enumerate_apps_folder() -> Vec<CatalogAppItem> {
    Vec::new()
}

pub fn list_apps(extra_targets: &[String], refresh: bool) -> ListAppsResult {
    let cache = CATALOG_CACHE.get_or_init(|| Mutex::new(None));
    let mut items: Vec<CatalogAppItem> = if !refresh {
        cache
            .lock()
            .ok()
            .and_then(|g| {
                g.as_ref()
                    .filter(|c| c.created.elapsed() < CATALOG_CACHE_TTL)
                    .map(|c| c.items.clone())
            })
            .unwrap_or_default()
    } else {
        Vec::new()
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
            items.extend(enumerate_apps_folder());
        }
        let mut seen_target = HashSet::new();
        items.retain(|it| seen_target.insert(it.target.to_ascii_lowercase()));
        if !items.is_empty() {
            if let Ok(mut g) = cache.lock() {
                *g = Some(CachedCatalog {
                    items: items.clone(),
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
        if trimmed.is_empty() || !id_seen.insert(trimmed.to_ascii_lowercase()) {
            continue;
        }
        if let Some(app_id) = trimmed.strip_prefix("apps-folder:") {
            identities.push(AppIdentityRecord {
                source: trimmed.to_string(),
                target: trimmed.to_string(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec![format!("app:{}", app_id.to_ascii_lowercase())],
            });
            continue;
        }
        let lower = trimmed.to_ascii_lowercase();
        if lower.ends_with(".lnk") {
            let details = resolved_cache
                .entry(lower.clone())
                .or_insert_with(|| crate::win_windows::resolve_lnk_details(trimmed))
                .clone();
            if let Some((target, args, wd)) = details {
                let t_low = target.to_ascii_lowercase();
                let is_exe = t_low.ends_with(".exe") || t_low.ends_with(".com");
                let mut ids = Vec::new();
                if is_exe {
                    ids.push(format!("exe:{t_low}|{}", args.to_ascii_lowercase()));
                }
                identities.push(AppIdentityRecord {
                    source: trimmed.to_string(),
                    target,
                    args,
                    working_dir: wd,
                    kind: if is_exe { "app" } else { "shortcut" }.into(),
                    identity: ids,
                });
            }
        } else if lower.ends_with(".exe") || lower.ends_with(".com") {
            identities.push(AppIdentityRecord {
                source: trimmed.to_string(),
                target: trimmed.to_string(),
                args: String::new(),
                working_dir: String::new(),
                kind: "app".into(),
                identity: vec![format!("exe:{lower}|")],
            });
        }
    }

    ListAppsResult {
        items,
        warnings,
        identities,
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
