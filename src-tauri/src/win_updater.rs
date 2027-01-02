use serde::{Deserialize, Serialize};
use std::io::Read;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Emitter};

const REPO_OWNER_AND_NAME: &str = "Mark-shuai/lume-dock-windows";
const RELEASE_DOWNLOAD_PREFIX: &str =
    "https://github.com/Mark-shuai/lume-dock-windows/releases/download/";
const RELEASE_TAG_PREFIX: &str =
    "https://github.com/Mark-shuai/lume-dock-windows/releases/tag/";
const RAW_PACKAGE_JSON_URL: &str =
    "https://raw.githubusercontent.com/Mark-shuai/lume-dock-windows/main/package.json";
const JSDELIVR_PACKAGE_URLS: &[(&str, &str)] = &[
    (
        "jsDelivr CDN",
        "https://cdn.jsdelivr.net/gh/Mark-shuai/lume-dock-windows@main/package.json",
    ),
    (
        "Fastly jsDelivr CDN",
        "https://fastly.jsdelivr.net/gh/Mark-shuai/lume-dock-windows@main/package.json",
    ),
];
/// Verified public GitHub acceleration proxies: (display_label, https_prefix, supports_api).
/// Every downloaded binary is still strictly verified against SHA256SUMS.txt + PE header.
const BUILTIN_MIRRORS: &[(&str, &str, bool)] = &[
    ("国内加速 (gh-proxy.com)", "https://gh-proxy.com/", true),
    ("国内加速 (gh-proxy.org)", "https://gh-proxy.org/", true),
    ("国内加速 (hk.gh-proxy.com)", "https://hk.gh-proxy.com/", false),
    ("国内加速 (ghproxy.net)", "https://ghproxy.net/", false),
];
const MAX_DOWNLOAD_BYTES: u64 = 64 * 1024 * 1024;
const MAX_EXTRACTED_EXE_BYTES: usize = 64 * 1024 * 1024;

static UPDATE_IN_PROGRESS: AtomicBool = AtomicBool::new(false);
static UPDATE_CANCELLED: AtomicBool = AtomicBool::new(false);

struct UpdateGuard;
impl Drop for UpdateGuard {
    fn drop(&mut self) {
        UPDATE_IN_PROGRESS.store(false, Ordering::SeqCst);
        UPDATE_CANCELLED.store(false, Ordering::SeqCst);
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub ok: bool,
    pub up_to_date: bool,
    pub has_update: bool,
    pub update_available: bool,
    pub current_version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub latest_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub release_notes: Option<String>,
    pub install_kind: String,
    pub can_auto_update: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_size: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub checksums_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source_label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub used_mirror: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallUpdateRequest {
    pub version: String,
    pub install_kind: String,
    pub asset_name: String,
    pub asset_url: String,
    pub asset_size: Option<u64>,
    pub checksums_url: String,
    #[serde(default)]
    pub mirror_mode: Option<String>,
    #[serde(default)]
    pub custom_mirror: Option<String>,
    #[serde(default)]
    pub prefer_mirror: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FetchRoute {
    pub label: String,
    pub url: String,
    pub is_mirror: bool,
    pub connect_timeout_ms: i32,
    pub recv_timeout_ms: i32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallUpdateResult {
    pub ok: bool,
    pub restarting: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub canceled: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub stage: String,
    pub downloaded: u64,
    pub total: u64,
    pub percent: u8,
    pub message: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SelectedAsset {
    pub name: String,
    pub url: String,
    pub size: u64,
    pub checksums_url: String,
}

// ---------------------------------------------------------------------------
// Minimal pure-Rust FIPS 180-4 SHA-256 (zero external crate bloat)
// ---------------------------------------------------------------------------

pub struct Sha256 {
    state: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_len: u64,
}

impl Sha256 {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];

    pub fn new() -> Self {
        Self {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_len: 0,
        }
    }

    fn compress(&mut self, block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = self.state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(Self::K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }
        let add = [a, b, c, d, e, f, g, h];
        for i in 0..8 {
            self.state[i] = self.state[i].wrapping_add(add[i]);
        }
    }

    pub fn update(&mut self, mut input: &[u8]) {
        self.total_len = self.total_len.wrapping_add(input.len() as u64);
        if self.buf_len > 0 {
            let take = (64 - self.buf_len).min(input.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&input[..take]);
            self.buf_len += take;
            input = &input[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                self.compress(&block);
                self.buf_len = 0;
            }
        }
        while input.len() >= 64 {
            let block: [u8; 64] = input[..64].try_into().unwrap();
            self.compress(&block);
            input = &input[64..];
        }
        if !input.is_empty() {
            self.buf[..input.len()].copy_from_slice(input);
            self.buf_len = input.len();
        }
    }

    pub fn finalize_hex(mut self) -> String {
        let bit_len = self.total_len.wrapping_mul(8);
        self.buf[self.buf_len] = 0x80;
        self.buf_len += 1;
        if self.buf_len > 56 {
            for b in &mut self.buf[self.buf_len..64] {
                *b = 0;
            }
            let block = self.buf;
            self.compress(&block);
            self.buf_len = 0;
        }
        for b in &mut self.buf[self.buf_len..56] {
            *b = 0;
        }
        self.buf[56..64].copy_from_slice(&bit_len.to_be_bytes());
        let block = self.buf;
        self.compress(&block);

        let mut out = String::with_capacity(64);
        for word in self.state {
            use std::fmt::Write;
            let _ = write!(&mut out, "{word:08x}");
        }
        out
    }
}

pub fn sha256_hex(data: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(data);
    h.finalize_hex()
}

// ---------------------------------------------------------------------------
// Minimal safe ZIP single-file extractor (reuses already-linked `flate2`)
// ---------------------------------------------------------------------------

pub fn extract_zip_exe(zip_bytes: &[u8], expected_name: &str) -> Result<Vec<u8>, String> {
    if zip_bytes.len() < 22 {
        return Err("压缩包数据不完整".into());
    }
    // Locate End of Central Directory record (PK\x05\x06) near the tail
    let search_start = zip_bytes.len().saturating_sub(65_557);
    let mut eocd_pos = None;
    let mut pos = zip_bytes.len() - 22;
    loop {
        if &zip_bytes[pos..pos + 4] == b"PK\x05\x06" {
            eocd_pos = Some(pos);
            break;
        }
        if pos == search_start {
            break;
        }
        pos -= 1;
    }
    let eocd = eocd_pos.ok_or_else(|| "便携更新包格式无效（未找到目录尾）".to_string())?;
    let entries_count = u16::from_le_bytes([zip_bytes[eocd + 10], zip_bytes[eocd + 11]]) as usize;
    let cd_size = u32::from_le_bytes([
        zip_bytes[eocd + 12],
        zip_bytes[eocd + 13],
        zip_bytes[eocd + 14],
        zip_bytes[eocd + 15],
    ]) as usize;
    let cd_offset = u32::from_le_bytes([
        zip_bytes[eocd + 16],
        zip_bytes[eocd + 17],
        zip_bytes[eocd + 18],
        zip_bytes[eocd + 19],
    ]) as usize;
    if cd_offset.saturating_add(cd_size) > eocd {
        return Err("便携更新包目录越界".into());
    }

    let mut cur = cd_offset;
    let cd_end = cd_offset + cd_size;
    let mut chosen: Option<(u16, usize, usize, usize)> = None;

    for _ in 0..entries_count.min(64) {
        if cur + 46 > cd_end || &zip_bytes[cur..cur + 4] != b"PK\x01\x02" {
            break;
        }
        let method = u16::from_le_bytes([zip_bytes[cur + 10], zip_bytes[cur + 11]]);
        let comp_size = u32::from_le_bytes([
            zip_bytes[cur + 20],
            zip_bytes[cur + 21],
            zip_bytes[cur + 22],
            zip_bytes[cur + 23],
        ]) as usize;
        let uncomp_size = u32::from_le_bytes([
            zip_bytes[cur + 24],
            zip_bytes[cur + 25],
            zip_bytes[cur + 26],
            zip_bytes[cur + 27],
        ]) as usize;
        let name_len = u16::from_le_bytes([zip_bytes[cur + 28], zip_bytes[cur + 29]]) as usize;
        let extra_len = u16::from_le_bytes([zip_bytes[cur + 30], zip_bytes[cur + 31]]) as usize;
        let comment_len = u16::from_le_bytes([zip_bytes[cur + 32], zip_bytes[cur + 33]]) as usize;
        let local_offset = u32::from_le_bytes([
            zip_bytes[cur + 42],
            zip_bytes[cur + 43],
            zip_bytes[cur + 44],
            zip_bytes[cur + 45],
        ]) as usize;
        if cur + 46 + name_len > cd_end {
            break;
        }
        let name = String::from_utf8_lossy(&zip_bytes[cur + 46..cur + 46 + name_len]).to_string();
        cur = cur
            .saturating_add(46)
            .saturating_add(name_len)
            .saturating_add(extra_len)
            .saturating_add(comment_len);

        if name.contains("..") || name.contains('/') || name.contains('\\') {
            continue;
        }
        if name.eq_ignore_ascii_case(expected_name) {
            chosen = Some((method, comp_size, uncomp_size, local_offset));
            break;
        }
        if chosen.is_none() && name.to_ascii_lowercase().ends_with(".exe") {
            chosen = Some((method, comp_size, uncomp_size, local_offset));
        }
    }

    let (method, comp_size, uncomp_size, local_offset) =
        chosen.ok_or_else(|| "便携更新包内未找到主程序文件".to_string())?;
    if uncomp_size == 0 || uncomp_size > MAX_EXTRACTED_EXE_BYTES {
        return Err("便携更新包内主程序大小异常".into());
    }
    if local_offset + 30 > zip_bytes.len() || &zip_bytes[local_offset..local_offset + 4] != b"PK\x03\x04" {
        return Err("便携更新包本地文件头损坏".into());
    }
    let l_name_len = u16::from_le_bytes([zip_bytes[local_offset + 26], zip_bytes[local_offset + 27]]) as usize;
    let l_extra_len = u16::from_le_bytes([zip_bytes[local_offset + 28], zip_bytes[local_offset + 29]]) as usize;
    let data_start = local_offset + 30 + l_name_len + l_extra_len;
    let data_end = data_start.saturating_add(comp_size);
    if data_end > zip_bytes.len() {
        return Err("便携更新包压缩数据截断".into());
    }
    let compressed = &zip_bytes[data_start..data_end];

    let extracted = match method {
        0 => compressed.to_vec(),
        8 => {
            let mut decoder = flate2::read::DeflateDecoder::new(compressed);
            let mut out = Vec::with_capacity(uncomp_size.min(16 * 1024 * 1024));
            let mut limited = decoder.by_ref().take((MAX_EXTRACTED_EXE_BYTES + 1) as u64);
            limited
                .read_to_end(&mut out)
                .map_err(|_| "便携更新包解压失败".to_string())?;
            if out.len() > MAX_EXTRACTED_EXE_BYTES {
                return Err("便携更新包解压超出安全上限".into());
            }
            out
        }
        _ => return Err(format!("便携更新包使用了不支持的压缩算法（{method}）")),
    };

    if extracted.len() != uncomp_size {
        return Err("便携更新包解压大小校验不匹配".into());
    }
    if extracted.len() < 2 || &extracted[..2] != b"MZ" {
        return Err("便携更新包内的程序文件无效（缺少 PE 文件头）".into());
    }
    Ok(extracted)
}

// ---------------------------------------------------------------------------
// Release metadata, URL & SHA256SUMS.txt validators (cross-platform)
// ---------------------------------------------------------------------------

pub fn is_trusted_release_asset_url(raw: &str) -> bool {
    let trimmed = raw.trim();
    trimmed.starts_with(RELEASE_DOWNLOAD_PREFIX)
        && trimmed.len() <= 1024
        && !trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
}

pub fn parse_https_url(raw: &str) -> Option<(String, u16, String)> {
    let rest = raw.trim().strip_prefix("https://")?;
    if rest.is_empty() || rest.chars().any(|c| c.is_control() || c.is_whitespace()) {
        return None;
    }
    let (authority, path) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    if authority.is_empty() || authority.contains('@') {
        return None;
    }
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().ok()?),
        None => (authority, 443u16),
    };
    if host.is_empty() {
        return None;
    }
    Some((host.to_string(), port, path.to_string()))
}

pub fn normalize_mirror_mode(mode: Option<&str>) -> &'static str {
    match mode.unwrap_or("auto").trim().to_ascii_lowercase().as_str() {
        "mirror" => "mirror",
        "direct" => "direct",
        "custom" => "custom",
        _ => "auto",
    }
}

fn is_disallowed_mirror_host(host: &str) -> bool {
    let lower = host.trim().to_ascii_lowercase();
    if lower.is_empty()
        || !lower.contains('.')
        || lower == "localhost"
        || lower.ends_with(".localhost")
        || lower.ends_with(".local")
        || lower.ends_with(".internal")
        || lower.contains('[')
        || lower.contains(']')
        || !lower
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return true;
    }
    if let Ok(ip) = lower.parse::<std::net::Ipv4Addr>() {
        let [a, b, _, _] = ip.octets();
        let private = a == 0
            || a == 10
            || a == 127
            || (a == 169 && b == 254)
            || (a == 172 && (16..=31).contains(&b))
            || (a == 192 && b == 168)
            || (a == 100 && (64..=127).contains(&b));
        if private {
            return true;
        }
    }
    false
}

/// Validates and normalizes a user-provided HTTPS GitHub mirror prefix (e.g. `https://gh-proxy.com/`).
/// Blocks non-HTTPS, credentials, query/fragment injection, and loopback/private LAN hosts.
pub fn normalize_custom_mirror_prefix(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty()
        || trimmed.len() > 256
        || !trimmed.starts_with("https://")
        || trimmed
            .chars()
            .any(|c| c.is_control() || c.is_whitespace() || matches!(c, '?' | '#' | '@'))
    {
        return None;
    }
    let (host, _port, _path) = parse_https_url(trimmed)?;
    if is_disallowed_mirror_host(&host) {
        return None;
    }
    let mut normalized = trimmed.trim_end_matches('/').to_string();
    normalized.push('/');
    Some(normalized)
}

pub fn apply_mirror_prefix(prefix: &str, canonical_url: &str) -> String {
    format!("{}{}", prefix, canonical_url)
}

pub fn build_api_routes(mirror_mode: Option<&str>, custom_mirror: Option<&str>) -> Vec<FetchRoute> {
    let api_url = format!("https://api.github.com/repos/{REPO_OWNER_AND_NAME}/releases/latest");
    let mode = normalize_mirror_mode(mirror_mode);
    let custom = normalize_custom_mirror_prefix(custom_mirror);
    let direct = FetchRoute {
        label: "GitHub 直连".into(),
        url: api_url.clone(),
        is_mirror: false,
        connect_timeout_ms: if mode == "direct" { 7_000 } else { 3_500 },
        recv_timeout_ms: if mode == "direct" { 10_000 } else { 5_500 },
    };
    if mode == "direct" {
        return vec![direct];
    }

    let mut mirror_routes = Vec::new();
    if mode == "custom" {
        if let Some(prefix) = custom {
            let host = parse_https_url(&prefix)
                .map(|(h, _, _)| h)
                .unwrap_or_else(|| "自定义镜像".into());
            mirror_routes.push(FetchRoute {
                label: format!("自定义加速 ({host})"),
                url: apply_mirror_prefix(&prefix, &api_url),
                is_mirror: true,
                connect_timeout_ms: 4_500,
                recv_timeout_ms: 7_000,
            });
        }
    }
    for (label, prefix, supports_api) in BUILTIN_MIRRORS {
        if *supports_api {
            mirror_routes.push(FetchRoute {
                label: (*label).into(),
                url: apply_mirror_prefix(prefix, &api_url),
                is_mirror: true,
                connect_timeout_ms: 4_500,
                recv_timeout_ms: 7_000,
            });
        }
    }

    if mode == "mirror" || mode == "custom" {
        mirror_routes.push(direct);
        mirror_routes
    } else {
        let mut routes = Vec::with_capacity(1 + mirror_routes.len());
        routes.push(direct);
        routes.extend(mirror_routes);
        routes
    }
}

pub fn build_asset_routes(
    canonical_url: &str,
    mirror_mode: Option<&str>,
    custom_mirror: Option<&str>,
    prefer_mirror: bool,
) -> Vec<FetchRoute> {
    if !is_trusted_release_asset_url(canonical_url) {
        return Vec::new();
    }
    let mode = normalize_mirror_mode(mirror_mode);
    let custom = normalize_custom_mirror_prefix(custom_mirror);
    let direct = FetchRoute {
        label: "GitHub 直连".into(),
        url: canonical_url.to_string(),
        is_mirror: false,
        connect_timeout_ms: if mode == "direct" { 10_000 } else { 4_500 },
        recv_timeout_ms: if mode == "direct" { 25_000 } else { 14_000 },
    };
    if mode == "direct" {
        return vec![direct];
    }

    let mut mirror_routes = Vec::new();
    if mode == "custom" {
        if let Some(prefix) = custom {
            let host = parse_https_url(&prefix)
                .map(|(h, _, _)| h)
                .unwrap_or_else(|| "自定义镜像".into());
            mirror_routes.push(FetchRoute {
                label: format!("自定义加速 ({host})"),
                url: apply_mirror_prefix(&prefix, canonical_url),
                is_mirror: true,
                connect_timeout_ms: 6_000,
                recv_timeout_ms: 18_000,
            });
        }
    }
    for (label, prefix, _) in BUILTIN_MIRRORS {
        mirror_routes.push(FetchRoute {
            label: (*label).into(),
            url: apply_mirror_prefix(prefix, canonical_url),
            is_mirror: true,
            connect_timeout_ms: 6_000,
            recv_timeout_ms: 18_000,
        });
    }

    if mode == "mirror" || mode == "custom" || prefer_mirror {
        mirror_routes.push(direct);
        mirror_routes
    } else {
        let mut routes = Vec::with_capacity(1 + mirror_routes.len());
        routes.push(direct);
        routes.extend(mirror_routes);
        routes
    }
}

pub fn build_deterministic_asset_info(version: &str, install_kind: &str) -> SelectedAsset {
    let ver = version.trim().trim_start_matches('v');
    let name = if install_kind == "portable" {
        format!("Lume-Dock-Tauri-Portable-{ver}-x64.zip")
    } else {
        format!("Lume-Dock-Tauri-Setup-{ver}-x64.exe")
    };
    SelectedAsset {
        url: format!("{RELEASE_DOWNLOAD_PREFIX}v{ver}/{name}"),
        checksums_url: format!("{RELEASE_DOWNLOAD_PREFIX}v{ver}/SHA256SUMS.txt"),
        name,
        size: 0,
    }
}

pub fn parse_sha256_sums(contents: &str, filename: &str) -> Option<String> {
    let wanted = filename.trim();
    if wanted.is_empty() {
        return None;
    }
    for line in contents.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let mut parts = trimmed.splitn(2, char::is_whitespace);
        let hash = parts.next()?.trim().to_ascii_lowercase();
        let file = parts.next()?.trim().trim_start_matches('*');
        if hash.len() == 64
            && hash.bytes().all(|b| b.is_ascii_hexdigit())
            && file.eq_ignore_ascii_case(wanted)
        {
            return Some(hash);
        }
    }
    None
}

pub fn sanitize_release_notes(raw: &str) -> Option<String> {
    let cleaned = raw
        .replace('\r', "")
        .lines()
        .map(|l| l.trim_end())
        .collect::<Vec<_>>()
        .join("\n")
        .trim()
        .to_string();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned.chars().take(4800).collect())
    }
}

pub fn select_update_asset(body: &serde_json::Value, install_kind: &str) -> Option<SelectedAsset> {
    let assets = body.get("assets")?.as_array()?;
    let mut checksums_url: Option<String> = None;
    let mut setup_asset: Option<(String, String, u64)> = None;
    let mut portable_asset: Option<(String, String, u64)> = None;

    for a in assets {
        let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
        let url = a
            .get("browser_download_url")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim();
        let size = a.get("size").and_then(|v| v.as_u64()).unwrap_or(0);
        if name.is_empty() || !is_trusted_release_asset_url(url) {
            continue;
        }
        if name.eq_ignore_ascii_case("SHA256SUMS.txt") {
            checksums_url = Some(url.to_string());
        } else if name.starts_with("Lume-Dock-Tauri-Setup-") && name.ends_with(".exe") {
            setup_asset = Some((name.to_string(), url.to_string(), size));
        } else if name.starts_with("Lume-Dock-Tauri-Portable-") && name.ends_with(".zip") {
            portable_asset = Some((name.to_string(), url.to_string(), size));
        }
    }

    let csum = checksums_url?;
    let chosen = if install_kind == "portable" {
        portable_asset
    } else {
        setup_asset
    }?;
    if chosen.2 == 0 || chosen.2 > MAX_DOWNLOAD_BYTES {
        return None;
    }
    Some(SelectedAsset {
        name: chosen.0,
        url: chosen.1,
        size: chosen.2,
        checksums_url: csum,
    })
}

pub fn detect_install_kind() -> &'static str {
    #[cfg(windows)]
    {
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir.join("uninstall.exe").is_file() {
                    return "installer";
                }
                if let Ok(local) = std::env::var("LOCALAPPDATA") {
                    let expected = Path::new(&local).join("Lume Dock");
                    if dir
                        .to_string_lossy()
                        .eq_ignore_ascii_case(&expected.to_string_lossy())
                    {
                        return "installer";
                    }
                }
            }
        }
        "portable"
    }
    #[cfg(not(windows))]
    {
        let _ = Path::new("");
        "portable"
    }
}

pub fn cleanup_old_portable_backup() {
    #[cfg(windows)]
    {
        if let Ok(exe) = std::env::current_exe() {
            let old = Path::new(&format!("{}.old", exe.to_string_lossy())).to_path_buf();
            if old.is_file() {
                let _ = std::fs::remove_file(old);
            }
        }
    }
}

pub fn cancel_update() {
    UPDATE_CANCELLED.store(true, Ordering::SeqCst);
}

fn make_failed_check(current_version: &str, install_kind: String, message: String) -> UpdateCheckResult {
    UpdateCheckResult {
        ok: false,
        up_to_date: false,
        has_update: false,
        update_available: false,
        current_version: current_version.into(),
        latest_version: None,
        release_url: None,
        release_notes: None,
        install_kind,
        can_auto_update: false,
        asset_name: None,
        asset_url: None,
        asset_size: None,
        checksums_url: None,
        source_label: None,
        used_mirror: None,
        message: Some(message),
    }
}

fn check_via_jsdelivr_fallback(
    current_version: &str,
    install_kind: &str,
    mirror_mode: Option<&str>,
    custom_mirror: Option<&str>,
) -> Option<UpdateCheckResult> {
    let mut pkg_candidates: Vec<(String, String)> = JSDELIVR_PACKAGE_URLS
        .iter()
        .map(|(label, url)| ((*label).to_string(), (*url).to_string()))
        .collect();
    if let Some(prefix) = normalize_custom_mirror_prefix(custom_mirror) {
        pkg_candidates.insert(
            0,
            ("自定义加速".into(), apply_mirror_prefix(&prefix, RAW_PACKAGE_JSON_URL)),
        );
    }
    for (label, prefix, _) in BUILTIN_MIRRORS.iter().take(2) {
        pkg_candidates.push((
            (*label).to_string(),
            apply_mirror_prefix(prefix, RAW_PACKAGE_JSON_URL),
        ));
    }

    let mut discovered: Option<(String, String)> = None;
    for (label, url) in pkg_candidates {
        if let Ok(raw) = platform::http_get_text_with_timeout(
            &url,
            current_version,
            None,
            64 * 1024,
            4_500,
            6_500,
        ) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(ver) = val.get("version").and_then(|v| v.as_str()) {
                    if crate::state::parse_semver(ver).is_some() {
                        discovered = Some((label, ver.trim().trim_start_matches('v').to_string()));
                        break;
                    }
                }
            }
        }
    }

    let (source_label, latest_ver) = discovered?;
    let cur = crate::state::parse_semver(current_version).unwrap_or((0, 0, 0));
    let latest = crate::state::parse_semver(&latest_ver)?;
    let has_update = latest > cur;
    let release_url = format!("{RELEASE_TAG_PREFIX}v{latest_ver}");

    if !has_update {
        return Some(UpdateCheckResult {
            ok: true,
            up_to_date: true,
            has_update: false,
            update_available: false,
            current_version: current_version.into(),
            latest_version: Some(latest_ver),
            release_url: Some(release_url),
            release_notes: None,
            install_kind: install_kind.to_string(),
            can_auto_update: false,
            asset_name: None,
            asset_url: None,
            asset_size: None,
            checksums_url: None,
            source_label: Some(source_label),
            used_mirror: Some(true),
            message: None,
        });
    }

    // Confirm the release assets & SHA256SUMS.txt are already live before prompting update.
    let asset = build_deterministic_asset_info(&latest_ver, install_kind);
    let csum_routes = build_asset_routes(&asset.checksums_url, mirror_mode, custom_mirror, true);
    let mut verified_live = false;
    let mut verified_source = source_label;
    for route in csum_routes {
        if let Ok(csum_text) = platform::http_get_text_with_timeout(
            &route.url,
            current_version,
            None,
            64 * 1024,
            route.connect_timeout_ms,
            route.recv_timeout_ms,
        ) {
            if parse_sha256_sums(&csum_text, &asset.name).is_some() {
                verified_live = true;
                verified_source = format!("jsDelivr CDN + {}", route.label);
                break;
            }
        }
    }
    if !verified_live {
        return None;
    }

    let can_auto = cfg!(windows);
    Some(UpdateCheckResult {
        ok: true,
        up_to_date: false,
        has_update: true,
        update_available: true,
        current_version: current_version.into(),
        latest_version: Some(latest_ver),
        release_url: Some(release_url),
        release_notes: Some("已通过国内加速通道发现正式版并校验 SHA256SUMS.txt 就绪。".into()),
        install_kind: install_kind.to_string(),
        can_auto_update: can_auto,
        asset_name: if can_auto { Some(asset.name) } else { None },
        asset_url: if can_auto { Some(asset.url) } else { None },
        asset_size: None,
        checksums_url: if can_auto { Some(asset.checksums_url) } else { None },
        source_label: Some(verified_source),
        used_mirror: Some(true),
        message: None,
    })
}

pub fn check_latest_release(
    current_version: &str,
    mirror_mode: Option<&str>,
    custom_mirror: Option<&str>,
) -> UpdateCheckResult {
    let install_kind = detect_install_kind().to_string();
    let mode = normalize_mirror_mode(mirror_mode);
    let routes = build_api_routes(Some(mode), custom_mirror);

    let mut api_hit: Option<(FetchRoute, serde_json::Value)> = None;
    let mut last_err = String::from("无法连接 GitHub，请切换国内镜像加速后重试");

    for route in routes {
        match platform::http_get_text_with_timeout(
            &route.url,
            current_version,
            Some("Accept: application/vnd.github+json\r\n"),
            512 * 1024,
            route.connect_timeout_ms,
            route.recv_timeout_ms,
        ) {
            Ok(raw) => match serde_json::from_str::<serde_json::Value>(&raw) {
                Ok(v) if v.get("tag_name").and_then(|t| t.as_str()).is_some() => {
                    api_hit = Some((route, v));
                    break;
                }
                _ => {
                    last_err = format!("{} 返回的更新信息格式无效", route.label);
                }
            },
            Err(err) => {
                last_err = format!("{}：{}", route.label, err);
            }
        }
    }

    let Some((hit_route, body)) = api_hit else {
        if mode != "direct" {
            if let Some(res) =
                check_via_jsdelivr_fallback(current_version, &install_kind, Some(mode), custom_mirror)
            {
                return res;
            }
        }
        return make_failed_check(current_version, install_kind, last_err);
    };

    let tag = body
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let html_url = body
        .get("html_url")
        .and_then(|v| v.as_str())
        .filter(|u| u.starts_with(RELEASE_TAG_PREFIX))
        .map(|s| s.to_string());
    let notes = body
        .get("body")
        .and_then(|v| v.as_str())
        .and_then(sanitize_release_notes);
    let cur = crate::state::parse_semver(current_version).unwrap_or((0, 0, 0));
    let latest = crate::state::parse_semver(&tag);
    let has_update = latest.map(|l| l > cur).unwrap_or(false);
    let selected = if has_update && cfg!(windows) {
        select_update_asset(&body, &install_kind)
    } else {
        None
    };
    let can_auto_update = has_update && selected.is_some();

    UpdateCheckResult {
        ok: true,
        up_to_date: !has_update,
        has_update,
        update_available: has_update,
        current_version: current_version.into(),
        latest_version: Some(tag.trim_start_matches('v').to_string()),
        release_url: html_url,
        release_notes: notes,
        install_kind,
        can_auto_update,
        asset_name: selected.as_ref().map(|s| s.name.clone()),
        asset_url: selected.as_ref().map(|s| s.url.clone()),
        asset_size: selected.as_ref().map(|s| s.size),
        checksums_url: selected.as_ref().map(|s| s.checksums_url.clone()),
        source_label: Some(hit_route.label),
        used_mirror: Some(hit_route.is_mirror),
        message: None,
    }
}

fn emit_progress(app: &AppHandle, stage: &str, downloaded: u64, total: u64, message: impl Into<String>) {
    let percent = if total > 0 {
        ((downloaded.saturating_mul(100)) / total).min(100) as u8
    } else if stage == "verifying" || stage == "installing" {
        100
    } else {
        0
    };
    let _ = app.emit(
        "update:progress",
        UpdateProgressEvent {
            stage: stage.to_string(),
            downloaded,
            total,
            percent,
            message: message.into(),
        },
    );
}

pub fn download_and_install_update<F>(
    app: &AppHandle,
    current_version: &str,
    req: &InstallUpdateRequest,
    on_before_exit: F,
) -> InstallUpdateResult
where
    F: FnOnce(),
{
    if !cfg!(windows) {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some("应用内一键更新仅在 Windows 版本中可用".into()),
        };
    }
    if UPDATE_IN_PROGRESS
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some("已有更新任务正在进行中".into()),
        };
    }
    UPDATE_CANCELLED.store(false, Ordering::SeqCst);
    let _guard = UpdateGuard;

    let asset_name = req.asset_name.trim();
    if asset_name.is_empty()
        || asset_name.contains(['/', '\\'])
        || asset_name.contains("..")
        || !is_trusted_release_asset_url(&req.asset_url)
        || !is_trusted_release_asset_url(&req.checksums_url)
    {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some("更新下载地址未通过安全校验".into()),
        };
    }

    let is_portable = req.install_kind == "portable" && asset_name.ends_with(".zip");
    let is_installer = req.install_kind == "installer" && asset_name.ends_with(".exe");
    if !is_portable && !is_installer {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some("更新包类型与当前安装方式不匹配".into()),
        };
    }

    let mirror_mode = req.mirror_mode.as_deref();
    let custom_mirror = req.custom_mirror.as_deref();
    let prefer_mirror = req.prefer_mirror.unwrap_or(false);
    let expected_total = req.asset_size.unwrap_or(0).min(MAX_DOWNLOAD_BYTES);

    let csum_routes = build_asset_routes(&req.checksums_url, mirror_mode, custom_mirror, prefer_mirror);
    let mut expected_sha: Option<String> = None;
    let mut last_csum_err = String::from("所有更新通道均无法获取校验文件");
    let mut checksum_used_mirror = prefer_mirror;

    for route in &csum_routes {
        if UPDATE_CANCELLED.load(Ordering::SeqCst) {
            return InstallUpdateResult {
                ok: false,
                restarting: false,
                canceled: Some(true),
                message: Some("已取消更新".into()),
            };
        }
        emit_progress(
            app,
            "checksums",
            0,
            expected_total,
            format!("正在通过 {} 获取 SHA-256 校验文件…", route.label),
        );
        match platform::http_get_text_with_timeout(
            &route.url,
            current_version,
            None,
            64 * 1024,
            route.connect_timeout_ms,
            route.recv_timeout_ms,
        ) {
            Ok(csum_text) => {
                if let Some(hash) = parse_sha256_sums(&csum_text, asset_name) {
                    expected_sha = Some(hash);
                    checksum_used_mirror = route.is_mirror;
                    break;
                } else {
                    last_csum_err = format!("{} 返回的校验文件缺少对应安装包哈希", route.label);
                }
            }
            Err(e) => {
                last_csum_err = format!("{}：{}", route.label, e);
            }
        }
    }

    let Some(expected_sha) = expected_sha else {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some(format!("校验文件下载失败：{last_csum_err}")),
        };
    };

    if UPDATE_CANCELLED.load(Ordering::SeqCst) {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: Some(true),
            message: Some("已取消更新".into()),
        };
    }

    let stage_dir = std::env::temp_dir().join("LumeDockUpdate");
    if std::fs::create_dir_all(&stage_dir).is_err() {
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some("无法创建临时更新目录".into()),
        };
    }
    let part_path = stage_dir.join(format!("{asset_name}.part"));
    let final_path = stage_dir.join(asset_name);
    let _ = std::fs::remove_file(&part_path);
    let _ = std::fs::remove_file(&final_path);

    let asset_routes = build_asset_routes(
        &req.asset_url,
        mirror_mode,
        custom_mirror,
        prefer_mirror || checksum_used_mirror,
    );
    let ver_clean = req.version.trim_start_matches('v');
    let mut verified_download = false;
    let mut last_dl_err = String::from("所有更新通道下载均失败");

    for (idx, route) in asset_routes.iter().enumerate() {
        if UPDATE_CANCELLED.load(Ordering::SeqCst) {
            let _ = std::fs::remove_file(&part_path);
            return InstallUpdateResult {
                ok: false,
                restarting: false,
                canceled: Some(true),
                message: Some("已取消更新".into()),
            };
        }
        let _ = std::fs::remove_file(&part_path);
        emit_progress(
            app,
            "downloading",
            0,
            expected_total,
            format!("正在通过 {} 下载 v{} 更新包…", route.label, ver_clean),
        );
        let route_label = route.label.clone();
        match platform::http_download_file_with_timeout(
            &route.url,
            current_version,
            &part_path,
            expected_total,
            MAX_DOWNLOAD_BYTES,
            route.connect_timeout_ms,
            route.recv_timeout_ms,
            |dl, total| {
                let dl_mb = dl as f64 / 1_048_576.0;
                let tot_mb = total as f64 / 1_048_576.0;
                let msg = if total > 0 {
                    format!("通过 {route_label} 下载中（{dl_mb:.2} / {tot_mb:.2} MiB）…")
                } else {
                    format!("通过 {route_label} 下载中（{dl_mb:.2} MiB）…")
                };
                emit_progress(app, "downloading", dl, total, msg);
            },
        ) {
            Ok(actual_sha) => {
                emit_progress(
                    app,
                    "verifying",
                    expected_total,
                    expected_total,
                    "正在校验 SHA-256 完整性…",
                );
                if actual_sha.eq_ignore_ascii_case(&expected_sha) {
                    verified_download = true;
                    break;
                }
                let _ = std::fs::remove_file(&part_path);
                last_dl_err = format!("{} 下载的更新包 SHA-256 校验未通过", route.label);
                if idx + 1 < asset_routes.len() {
                    emit_progress(
                        app,
                        "downloading",
                        0,
                        expected_total,
                        format!("{} 校验未通过，正在切换下一个加速节点…", route.label),
                    );
                }
            }
            Err(err) => {
                let _ = std::fs::remove_file(&part_path);
                if err == "CANCELED" {
                    return InstallUpdateResult {
                        ok: false,
                        restarting: false,
                        canceled: Some(true),
                        message: Some("已取消更新".into()),
                    };
                }
                last_dl_err = format!("{}：{}", route.label, err);
                if idx + 1 < asset_routes.len() {
                    emit_progress(
                        app,
                        "downloading",
                        0,
                        expected_total,
                        format!("{} 连接异常，正在自动切换下一个加速节点…", route.label),
                    );
                }
            }
        }
    }

    if !verified_download {
        let _ = std::fs::remove_file(&part_path);
        return InstallUpdateResult {
            ok: false,
            restarting: false,
            canceled: None,
            message: Some(format!("下载或校验更新包失败：{last_dl_err}")),
        };
    }

    if is_portable {
        emit_progress(app, "installing", expected_total, expected_total, "校验通过，正在原地更新并重启…");
        let zip_bytes = match std::fs::read(&part_path) {
            Ok(b) => b,
            Err(_) => {
                let _ = std::fs::remove_file(&part_path);
                return InstallUpdateResult {
                    ok: false,
                    restarting: false,
                    canceled: None,
                    message: Some("读取已下载的便携更新包失败".into()),
                };
            }
        };
        let _ = std::fs::remove_file(&part_path);
        let exe_bytes = match extract_zip_exe(&zip_bytes, "Lume Dock.exe") {
            Ok(b) => b,
            Err(e) => {
                return InstallUpdateResult {
                    ok: false,
                    restarting: false,
                    canceled: None,
                    message: Some(e),
                };
            }
        };
        if let Err(e) = platform::apply_portable_update(&exe_bytes, on_before_exit) {
            return InstallUpdateResult {
                ok: false,
                restarting: false,
                canceled: None,
                message: Some(e),
            };
        }
    } else {
        if std::fs::rename(&part_path, &final_path).is_err() {
            let _ = std::fs::remove_file(&part_path);
            return InstallUpdateResult {
                ok: false,
                restarting: false,
                canceled: None,
                message: Some("准备安装包文件失败".into()),
            };
        }
        emit_progress(app, "installing", expected_total, expected_total, "校验通过，正在静默覆盖更新并重启…");
        if let Err(e) = platform::launch_silent_installer(&final_path, on_before_exit) {
            return InstallUpdateResult {
                ok: false,
                restarting: false,
                canceled: None,
                message: Some(e),
            };
        }
    }

    let app_for_exit = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(160));
        app_for_exit.exit(0);
    });

    InstallUpdateResult {
        ok: true,
        restarting: true,
        canceled: None,
        message: Some("正在更新并自动重启 Lume Dock…".into()),
    }
}

#[cfg(windows)]
mod platform {
    use super::*;
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use std::time::{Duration, Instant};
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts, WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_STATUS_CODE,
    };

    const DETACHED_PROCESS: u32 = 0x0000_0008;
    const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;

    unsafe fn open_winhttp_session(current_version: &str) -> Result<*mut std::ffi::c_void, String> {
        let ua = HSTRING::from(format!("Lume-Dock/{current_version}"));
        let mut session = WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            None,
            None,
            0,
        );
        if session.is_null() {
            session = WinHttpOpen(
                PCWSTR(ua.as_ptr()),
                WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                None,
                None,
                0,
            );
        }
        if session.is_null() {
            return Err("无法初始化 Windows 网络组件".into());
        }
        let _ = WinHttpSetTimeouts(session, 15_000, 15_000, 30_000, 60_000);
        Ok(session)
    }

    unsafe fn query_status_code(req: *mut std::ffi::c_void) -> u32 {
        let mut status: u32 = 0;
        let mut len = std::mem::size_of::<u32>() as u32;
        if WinHttpQueryHeaders(
            req,
            WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
            PCWSTR::null(),
            Some(&mut status as *mut u32 as *mut std::ffi::c_void),
            &mut len,
            std::ptr::null_mut(),
        )
        .is_ok()
        {
            status
        } else {
            0
        }
    }

    pub fn http_get_text_with_timeout(
        url: &str,
        current_version: &str,
        extra_headers: Option<&str>,
        max_bytes: usize,
        connect_timeout_ms: i32,
        recv_timeout_ms: i32,
    ) -> Result<String, String> {
        let (host, port, path) = parse_https_url(url).ok_or_else(|| "下载地址格式无效".to_string())?;
        unsafe {
            let session = open_winhttp_session(current_version)?;
            // Metadata / checksum GET requests should fail fast on unreachable networks.
            let _ = WinHttpSetTimeouts(
                session,
                connect_timeout_ms,
                connect_timeout_ms,
                recv_timeout_ms,
                recv_timeout_ms,
            );
            let host_w = HSTRING::from(host);
            let conn = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), port, 0);
            if conn.is_null() {
                let _ = WinHttpCloseHandle(session);
                return Err("无法连接服务器，请检查网络或切换加速通道".into());
            }
            let verb = HSTRING::from("GET");
            let path_w = HSTRING::from(path);
            let req = WinHttpOpenRequest(
                conn,
                PCWSTR(verb.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                None,
                None,
                std::ptr::null(),
                WINHTTP_FLAG_SECURE,
            );
            if req.is_null() {
                let _ = WinHttpCloseHandle(conn);
                let _ = WinHttpCloseHandle(session);
                return Err("无法建立 HTTPS 请求".into());
            }
            let hdr_h = extra_headers.map(HSTRING::from);
            let sent = WinHttpSendRequest(
                req,
                hdr_h.as_ref().map(|h| h.as_wide()),
                None,
                0,
                0,
                0,
            );
            let ok = sent.is_ok() && WinHttpReceiveResponse(req, std::ptr::null_mut()).is_ok();
            let status = if ok { query_status_code(req) } else { 0 };
            let mut bytes = Vec::new();
            if ok && status == 200 {
                loop {
                    let mut avail = 0u32;
                    if WinHttpQueryDataAvailable(req, &mut avail).is_err() || avail == 0 {
                        break;
                    }
                    let to_read = (avail as usize).min(16_384);
                    let mut chunk = vec![0u8; to_read];
                    let mut read = 0u32;
                    if WinHttpReadData(req, chunk.as_mut_ptr() as *mut _, to_read as u32, &mut read)
                        .is_err()
                        || read == 0
                    {
                        break;
                    }
                    bytes.extend_from_slice(&chunk[..read as usize]);
                    if bytes.len() > max_bytes {
                        break;
                    }
                }
            }
            let _ = WinHttpCloseHandle(req);
            let _ = WinHttpCloseHandle(conn);
            let _ = WinHttpCloseHandle(session);

            if !ok {
                return Err("连接超时或被中断".into());
            }
            if status != 200 {
                return Err(format!("服务器返回 HTTP {status}"));
            }
            if bytes.is_empty() {
                return Err("服务器返回空内容".into());
            }
            String::from_utf8(bytes).map_err(|_| "响应文本编码无效".into())
        }
    }

    pub fn http_download_file_with_timeout<F>(
        url: &str,
        current_version: &str,
        dest: &Path,
        expected_total: u64,
        max_bytes: u64,
        connect_timeout_ms: i32,
        recv_timeout_ms: i32,
        mut on_progress: F,
    ) -> Result<String, String>
    where
        F: FnMut(u64, u64),
    {
        let (host, port, path) = parse_https_url(url).ok_or_else(|| "下载地址格式无效".to_string())?;
        let mut file = std::fs::File::create(dest).map_err(|_| "无法创建本地临时文件".to_string())?;
        unsafe {
            let session = open_winhttp_session(current_version)?;
            let _ = WinHttpSetTimeouts(
                session,
                connect_timeout_ms,
                connect_timeout_ms,
                recv_timeout_ms,
                recv_timeout_ms,
            );
            let host_w = HSTRING::from(host);
            let conn = WinHttpConnect(session, PCWSTR(host_w.as_ptr()), port, 0);
            if conn.is_null() {
                let _ = WinHttpCloseHandle(session);
                return Err("无法连接下载服务器".into());
            }
            let verb = HSTRING::from("GET");
            let path_w = HSTRING::from(path);
            let req = WinHttpOpenRequest(
                conn,
                PCWSTR(verb.as_ptr()),
                PCWSTR(path_w.as_ptr()),
                None,
                None,
                std::ptr::null(),
                WINHTTP_FLAG_SECURE,
            );
            if req.is_null() {
                let _ = WinHttpCloseHandle(conn);
                let _ = WinHttpCloseHandle(session);
                return Err("无法创建下载请求".into());
            }
            let sent = WinHttpSendRequest(req, None, None, 0, 0, 0);
            let ok = sent.is_ok() && WinHttpReceiveResponse(req, std::ptr::null_mut()).is_ok();
            let status = if ok { query_status_code(req) } else { 0 };
            if !ok || status != 200 {
                let _ = WinHttpCloseHandle(req);
                let _ = WinHttpCloseHandle(conn);
                let _ = WinHttpCloseHandle(session);
                return Err(if ok {
                    format!("下载服务器返回 HTTP {status}")
                } else {
                    "连接下载服务器超时或被中断".into()
                });
            }

            let mut hasher = Sha256::new();
            let mut downloaded: u64 = 0;
            let mut last_emit = Instant::now()
                .checked_sub(Duration::from_secs(1))
                .unwrap_or_else(Instant::now);
            let mut buf = vec![0u8; 64 * 1024];
            let mut download_err: Option<String> = None;

            loop {
                if UPDATE_CANCELLED.load(Ordering::SeqCst) {
                    download_err = Some("CANCELED".into());
                    break;
                }
                let mut avail = 0u32;
                if WinHttpQueryDataAvailable(req, &mut avail).is_err() {
                    download_err = Some("网络读取中断".into());
                    break;
                }
                if avail == 0 {
                    break;
                }
                let to_read = (avail as usize).min(buf.len());
                let mut read = 0u32;
                if WinHttpReadData(req, buf.as_mut_ptr() as *mut _, to_read as u32, &mut read).is_err() {
                    download_err = Some("下载数据流中断".into());
                    break;
                }
                if read == 0 {
                    break;
                }
                let slice = &buf[..read as usize];
                downloaded = downloaded.saturating_add(slice.len() as u64);
                if downloaded > max_bytes {
                    download_err = Some("更新包大小超出安全限制".into());
                    break;
                }
                if file.write_all(slice).is_err() {
                    download_err = Some("写入临时更新文件失败（请检查磁盘空间）".into());
                    break;
                }
                hasher.update(slice);
                if last_emit.elapsed() >= Duration::from_millis(120) {
                    on_progress(downloaded, expected_total.max(downloaded));
                    last_emit = Instant::now();
                }
            }

            let _ = WinHttpCloseHandle(req);
            let _ = WinHttpCloseHandle(conn);
            let _ = WinHttpCloseHandle(session);

            if let Some(err) = download_err {
                return Err(err);
            }
            if downloaded == 0 {
                return Err("未接收到更新包数据".into());
            }
            let _ = file.flush();
            on_progress(downloaded, expected_total.max(downloaded));
            Ok(hasher.finalize_hex())
        }
    }

    pub fn launch_silent_installer<F>(installer_path: &Path, on_before_exit: F) -> Result<(), String>
    where
        F: FnOnce(),
    {
        on_before_exit();
        Command::new(installer_path)
            .arg("/S")
            .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("启动更新安装程序失败：{e}"))
    }

    pub fn apply_portable_update<F>(new_exe_bytes: &[u8], on_before_exit: F) -> Result<(), String>
    where
        F: FnOnce(),
    {
        let cur_exe = std::env::current_exe().map_err(|_| "无法定位当前程序路径".to_string())?;
        let new_path = Path::new(&format!("{}.new", cur_exe.to_string_lossy())).to_path_buf();
        let old_path = Path::new(&format!("{}.old", cur_exe.to_string_lossy())).to_path_buf();

        let _ = std::fs::remove_file(&new_path);
        let _ = std::fs::remove_file(&old_path);
        std::fs::write(&new_path, new_exe_bytes)
            .map_err(|_| "当前目录不可写，无法原地更新便携版（可改用浏览器手动下载）".to_string())?;

        if let Err(e) = std::fs::rename(&cur_exe, &old_path) {
            let _ = std::fs::remove_file(&new_path);
            return Err(format!("替换当前程序失败：{e}"));
        }
        if let Err(e) = std::fs::rename(&new_path, &cur_exe) {
            // Roll back immediately so the app is never left missing
            let _ = std::fs::rename(&old_path, &cur_exe);
            let _ = std::fs::remove_file(&new_path);
            return Err(format!("写入新版程序失败，已自动回滚：{e}"));
        }

        on_before_exit();
        Command::new(&cur_exe)
            .creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("新版已替换完成，但自动重启失败（请手动重新打开）：{e}"))
    }
}

#[cfg(not(windows))]
mod platform {
    use super::*;

    pub fn http_get_text_with_timeout(
        _url: &str,
        _current_version: &str,
        _extra_headers: Option<&str>,
        _max_bytes: usize,
        _connect_timeout_ms: i32,
        _recv_timeout_ms: i32,
    ) -> Result<String, String> {
        Err("更新检查仅在 Windows 上启用".into())
    }

    pub fn http_download_file_with_timeout<F>(
        _url: &str,
        _current_version: &str,
        _dest: &Path,
        _expected_total: u64,
        _max_bytes: u64,
        _connect_timeout_ms: i32,
        _recv_timeout_ms: i32,
        _on_progress: F,
    ) -> Result<String, String>
    where
        F: FnMut(u64, u64),
    {
        Err("仅支持 Windows 平台下载更新".into())
    }

    pub fn launch_silent_installer<F>(_installer_path: &Path, _on_before_exit: F) -> Result<(), String>
    where
        F: FnOnce(),
    {
        Err("仅支持 Windows 平台安装更新".into())
    }

    pub fn apply_portable_update<F>(_new_exe_bytes: &[u8], _on_before_exit: F) -> Result<(), String>
    where
        F: FnOnce(),
    {
        Err("仅支持 Windows 平台更新便携版".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn build_single_entry_zip(name: &str, payload: &[u8], deflate: bool) -> Vec<u8> {
        let (method, data): (u16, Vec<u8>) = if deflate {
            let mut enc = flate2::write::DeflateEncoder::new(Vec::new(), flate2::Compression::default());
            enc.write_all(payload).unwrap();
            (8, enc.finish().unwrap())
        } else {
            (0, payload.to_vec())
        };
        let mut out = Vec::new();
        let name_b = name.as_bytes();
        // Local file header
        out.extend_from_slice(b"PK\x03\x04");
        out.extend_from_slice(&20u16.to_le_bytes()); // version
        out.extend_from_slice(&0u16.to_le_bytes()); // flags
        out.extend_from_slice(&method.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes()); // time
        out.extend_from_slice(&0u16.to_le_bytes()); // date
        out.extend_from_slice(&0u32.to_le_bytes()); // crc
        out.extend_from_slice(&(data.len() as u32).to_le_bytes());
        out.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        out.extend_from_slice(&(name_b.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes()); // extra len
        out.extend_from_slice(name_b);
        out.extend_from_slice(&data);

        let cd_offset = out.len() as u32;
        // Central directory header
        out.extend_from_slice(b"PK\x01\x02");
        out.extend_from_slice(&20u16.to_le_bytes());
        out.extend_from_slice(&20u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&method.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u32.to_le_bytes());
        out.extend_from_slice(&(data.len() as u32).to_le_bytes());
        out.extend_from_slice(&(payload.len() as u32).to_le_bytes());
        out.extend_from_slice(&(name_b.len() as u16).to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u32.to_le_bytes());
        out.extend_from_slice(&0u32.to_le_bytes()); // local offset 0
        out.extend_from_slice(name_b);
        let cd_size = (out.len() as u32) - cd_offset;

        // End of Central Directory
        out.extend_from_slice(b"PK\x05\x06");
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out.extend_from_slice(&1u16.to_le_bytes());
        out.extend_from_slice(&1u16.to_le_bytes());
        out.extend_from_slice(&cd_size.to_le_bytes());
        out.extend_from_slice(&cd_offset.to_le_bytes());
        out.extend_from_slice(&0u16.to_le_bytes());
        out
    }

    #[test]
    fn sha256_matches_nist_vectors_single_and_streaming() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        let mut h = Sha256::new();
        h.update(b"abcdbcdecdefdefgefghfghighij");
        h.update(b"hijkijkljklmklmnlmnomnopnopq");
        assert_eq!(
            h.finalize_hex(),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn checksum_url_and_asset_selection_enforce_trust_boundaries() {
        let valid_setup = "https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/Lume-Dock-Tauri-Setup-0.14.3-x64.exe";
        let valid_zip = "https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/Lume-Dock-Tauri-Portable-0.14.3-x64.zip";
        let valid_sum = "https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/SHA256SUMS.txt";
        assert!(is_trusted_release_asset_url(valid_setup));
        assert!(!is_trusted_release_asset_url("https://evil.example.com/setup.exe"));
        assert!(!is_trusted_release_asset_url("http://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/a.exe"));

        assert_eq!(
            parse_https_url(valid_setup),
            Some((
                "github.com".to_string(),
                443,
                "/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/Lume-Dock-Tauri-Setup-0.14.3-x64.exe".to_string()
            ))
        );

        let sums = "0334c089e457f7709735f85d44c7cea67ececd6adfa3710ceb64639cf4f4f211  Lume-Dock-Tauri-Setup-0.14.3-x64.exe\r\naeb3446c26b586539f0a4c5eb09d3c35d1f2711a17dbb931037290abeab89b4d *Lume-Dock-Tauri-Portable-0.14.3-x64.zip\n";
        assert_eq!(
            parse_sha256_sums(sums, "Lume-Dock-Tauri-Setup-0.14.3-x64.exe").as_deref(),
            Some("0334c089e457f7709735f85d44c7cea67ececd6adfa3710ceb64639cf4f4f211")
        );
        assert_eq!(
            parse_sha256_sums(sums, "Lume-Dock-Tauri-Portable-0.14.3-x64.zip").as_deref(),
            Some("aeb3446c26b586539f0a4c5eb09d3c35d1f2711a17dbb931037290abeab89b4d")
        );
        assert_eq!(parse_sha256_sums(sums, "missing.exe"), None);

        let release = serde_json::json!({
            "assets": [
                { "name": "Lume-Dock-Tauri-Setup-0.14.3-x64.exe", "size": 4437945, "browser_download_url": valid_setup },
                { "name": "Lume-Dock-Tauri-Portable-0.14.3-x64.zip", "size": 2830969, "browser_download_url": valid_zip },
                { "name": "SHA256SUMS.txt", "size": 210, "browser_download_url": valid_sum }
            ]
        });
        let inst = select_update_asset(&release, "installer").expect("installer asset");
        assert_eq!(inst.name, "Lume-Dock-Tauri-Setup-0.14.3-x64.exe");
        let port = select_update_asset(&release, "portable").expect("portable asset");
        assert_eq!(port.name, "Lume-Dock-Tauri-Portable-0.14.3-x64.zip");
    }

    #[test]
    fn zip_extractor_handles_stored_and_deflated_pe_and_rejects_non_pe() {
        let mut fake_pe = b"MZ\x90\x00".to_vec();
        fake_pe.extend(std::iter::repeat_n(0x41u8, 4096));

        let stored = build_single_entry_zip("Lume Dock.exe", &fake_pe, false);
        assert_eq!(extract_zip_exe(&stored, "Lume Dock.exe").unwrap(), fake_pe);

        let deflated = build_single_entry_zip("Lume Dock.exe", &fake_pe, true);
        assert_eq!(extract_zip_exe(&deflated, "Lume Dock.exe").unwrap(), fake_pe);

        let bad_pe = build_single_entry_zip("Lume Dock.exe", b"NOT_A_PE_HEADER", true);
        assert!(extract_zip_exe(&bad_pe, "Lume Dock.exe").is_err());

        let traversal = build_single_entry_zip("../Lume Dock.exe", &fake_pe, true);
        assert!(extract_zip_exe(&traversal, "Lume Dock.exe").is_err());
    }

    #[test]
    fn mirror_routing_and_custom_prefix_validation_enforce_security_and_failover() {
        // Custom mirror validation rejects HTTP, loopback/private SSRF, query/auth injection
        assert_eq!(
            normalize_custom_mirror_prefix(Some("https://gh-proxy.com")),
            Some("https://gh-proxy.com/".to_string())
        );
        assert_eq!(
            normalize_custom_mirror_prefix(Some("https://my-worker.example.com/gh/")),
            Some("https://my-worker.example.com/gh/".to_string())
        );
        assert_eq!(normalize_custom_mirror_prefix(Some("http://gh-proxy.com/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://localhost/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://127.0.0.1/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://192.168.1.1/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://10.0.0.5/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://user@evil.com/")), None);
        assert_eq!(normalize_custom_mirror_prefix(Some("https://evil.com/?x=1")), None);

        // API routes respect direct / auto / mirror / custom ordering
        let direct_api = build_api_routes(Some("direct"), None);
        assert_eq!(direct_api.len(), 1);
        assert!(!direct_api[0].is_mirror);

        let auto_api = build_api_routes(Some("auto"), None);
        assert!(!auto_api[0].is_mirror);
        assert!(auto_api.len() >= 3 && auto_api[1].is_mirror);

        let mirror_api = build_api_routes(Some("mirror"), None);
        assert!(mirror_api[0].is_mirror);
        assert!(!mirror_api.last().unwrap().is_mirror);

        let custom_api = build_api_routes(Some("custom"), Some("https://my-gh.example.com"));
        assert!(custom_api[0].url.starts_with("https://my-gh.example.com/https://api.github.com/"));

        // Asset routes strictly reject untrusted URLs and honor prefer_mirror failover
        assert!(build_asset_routes("https://evil.example.com/a.exe", Some("mirror"), None, true).is_empty());
        let canonical = "https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.33.2/Lume-Dock-Tauri-Setup-0.33.2-x64.exe";
        let mirror_assets = build_asset_routes(canonical, Some("auto"), None, true);
        assert!(mirror_assets[0].is_mirror);
        assert!(mirror_assets[0].url.starts_with("https://gh-proxy.com/https://github.com/"));
        assert_eq!(mirror_assets.last().unwrap().url, canonical);

        let det_setup = build_deterministic_asset_info("v0.33.2", "installer");
        assert_eq!(det_setup.name, "Lume-Dock-Tauri-Setup-0.33.2-x64.exe");
        assert!(is_trusted_release_asset_url(&det_setup.url));
        assert!(is_trusted_release_asset_url(&det_setup.checksums_url));
    }
}
