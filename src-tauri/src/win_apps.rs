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
        "{f38bf404-1d43-42f2-9305-67de0b28fc23}" => "SystemRoot",
        "{1ac14e77-02e7-4e5d-b744-2eb1ae5198b7}" => "SYSTEM32_SPECIAL",
        "{f1b32785-6fba-4fcf-9d55-7b8e7f157091}" => "LOCALAPPDATA",
        "{3eb685db-65f9-4cf6-a03a-e3ef65729f3d}" => "APPDATA",
        "{62ab5d82-fdc1-4dc3-a9dd-070d1d495d97}" => "ProgramData",
        "{5e6c858f-0e22-4760-9afe-ea3317b67173}" => "USERPROFILE",
        _ => return None,
    };
    let base = if env_key == "SYSTEM32_SPECIAL" {
        let root = lookup("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        format!("{}\\System32", root.trim_end_matches(['\\', '/']))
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
    expand_known_folder_guid_with(raw, |k| std::env::var(k).ok().filter(|v| !v.trim().is_empty()))
}

fn canonical_exe_and_args(raw_target: &str, raw_args: &str) -> Option<(String, String)> {
    let mut exe_key = crate::win_windows::executable_key(raw_target);
    let mut args = raw_args.trim().to_ascii_lowercase();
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

/// Bridges opaque `apps-folder:<AppId>` entries (those without a resolvable `.exe` path)
/// to a unique same-named Start Menu shortcut with no custom CLI args so the All Apps launcher
/// does not show duplicate cards for Start Menu + Installed Apps.
pub fn bridge_opaque_apps_folder_identities(
    items: &[CatalogAppItem],
    identities: &mut [AppIdentityRecord],
) {
    let mut id_idx_by_source: HashMap<String, usize> = HashMap::new();
    for (idx, rec) in identities.iter().enumerate() {
        id_idx_by_source.insert(rec.source.to_ascii_lowercase(), idx);
    }

    // Collect Start Menu entries by normalized display name (only those with an argument-free exe key)
    let mut start_by_name: HashMap<String, Vec<usize>> = HashMap::new();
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
        let rec = &identities[rec_idx];
        let has_plain_exe = rec.args.trim().is_empty()
            && rec.identity.iter().any(|k| k.starts_with("exe:"));
        if has_plain_exe {
            start_by_name.entry(norm).or_default().push(rec_idx);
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
        if let Some(matches) = start_by_name.get(&norm) {
            if matches.len() == 1 {
                let sm_idx = matches[0];
                let app_key = format!("app:{}", app_id.to_ascii_lowercase());
                if !identities[sm_idx].identity.contains(&app_key) {
                    identities[sm_idx].identity.push(app_key);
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

                // Resolve concrete executable path for Win32 apps inside FOLDERID_AppsFolder
                let exe_pair = if !target_parsing.trim().is_empty() {
                    if target_parsing.to_ascii_lowercase().ends_with(".lnk") {
                        crate::win_windows::resolve_lnk_details(&target_parsing)
                            .and_then(|(t, a, _)| canonical_exe_and_args(&t, if link_args.trim().is_empty() { &a } else { &link_args }))
                    } else {
                        canonical_exe_and_args(&target_parsing, &link_args)
                    }
                } else if let Some(expanded) = expand_known_folder_guid_path(&app_id) {
                    canonical_exe_and_args(&expanded, &link_args)
                } else if app_id.to_ascii_lowercase().ends_with(".exe") {
                    canonical_exe_and_args(&app_id, &link_args)
                } else {
                    None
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
            if let Some((target, args, wd)) = details {
                let mut ids = Vec::new();
                let mut is_exe = false;
                if let Some((exe_key, norm_args)) = canonical_exe_and_args(&target, &args) {
                    is_exe = true;
                    ids.push(format!("exe:{exe_key}|{norm_args}"));
                    if norm_args.is_empty() {
                        if let Some(app_id) = crate::win_windows::resolve_lnk_app_id(trimmed) {
                            let app_key = format!("app:{}", app_id.to_ascii_lowercase());
                            if !ids.contains(&app_key) {
                                ids.push(app_key);
                            }
                        }
                    }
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
        }
    }

    bridge_opaque_apps_folder_identities(&items, &mut identities);
    bridge_same_dir_wrapper_launchers(&mut identities);

    ListAppsResult {
        items,
        warnings,
        identities,
    }
}

/// Links argument-free launcher wrappers (e.g. `QQScLauncher.exe`, `WeChatStart.exe`)
/// to a sibling main executable inside the same non-system installation directory so
/// desktop shortcuts and Start Menu shortcuts for the same app merge into one entry.
pub fn bridge_same_dir_wrapper_launchers(identities: &mut [AppIdentityRecord]) {
    let mut main_by_dir: HashMap<String, Vec<String>> = HashMap::new();
    for rec in identities.iter() {
        if !rec.args.trim().is_empty() {
            continue;
        }
        let Some(exe_key) = rec.identity.iter().find_map(|k| {
            k.strip_prefix("exe:")
                .and_then(|rest| rest.strip_suffix('|'))
                .filter(|p| !p.is_empty())
        }) else {
            continue;
        };
        let base = exe_key.rsplit('\\').next().unwrap_or("");
        if base.contains("launcher") || base.contains("start") || base.contains("bootstrap") {
            continue;
        }
        if let Some(dir) = crate::win_windows::app_install_dir_prefix_pub(exe_key) {
            let entry = main_by_dir.entry(dir).or_default();
            let full_key = format!("exe:{exe_key}|");
            if !entry.contains(&full_key) {
                entry.push(full_key);
            }
        }
    }
    for rec in identities.iter_mut() {
        if !rec.args.trim().is_empty() {
            continue;
        }
        let Some(exe_key) = rec.identity.iter().find_map(|k| {
            k.strip_prefix("exe:")
                .and_then(|rest| rest.strip_suffix('|'))
                .map(|s| s.to_string())
        }) else {
            continue;
        };
        let base = exe_key.rsplit('\\').next().unwrap_or("");
        if !(base.contains("launcher") || base.contains("start") || base.contains("bootstrap")) {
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_folder_guid_expansion_resolves_apps_folder_paths() {
        let lookup = |k: &str| match k {
            "ProgramFiles" => Some("C:\\Program Files".into()),
            "ProgramFiles(x86)" => Some("C:\\Program Files (x86)".into()),
            "LOCALAPPDATA" => Some("C:\\Users\\Alice\\AppData\\Local".into()),
            "SystemRoot" => Some("C:\\Windows".into()),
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
        assert_eq!(expand_known_folder_guid_with("Tencent.Weixin", lookup), None);
    }

    #[test]
    fn opaque_apps_folder_and_wrapper_launchers_bridge_into_single_identity() {
        let items = vec![
            CatalogAppItem {
                id: "sm-wechat".into(),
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
        assert!(identities[0].identity.contains(&"app:tencent.weixin".to_string()));
        assert!(identities[2]
            .identity
            .contains(&"exe:d:\\program files\\tencent\\weixin\\weixin.exe|".to_string()));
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
