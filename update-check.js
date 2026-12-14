const https = require('node:https');

const REPO_OWNER = 'Mark-shuai';
const REPO_NAME = 'lume-dock-windows';
const RELEASES_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const MAX_RESPONSE_BYTES = 256 * 1024;
const SAFE_ACCELERATOR_RE = /^(?:(?:CommandOrControl|Ctrl|Alt|Shift|Super)\+){1,3}(?:Space|Tab|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/;

function normalizeAccelerator(value, fallback = 'CommandOrControl+Alt+Space') {
  if (value === '') return '';
  if (typeof value !== 'string') return fallback;
  const parts = value.trim().split('+').map(part => part.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 4) return fallback;
  const modMap = new Map([
    ['ctrl', 'CommandOrControl'],
    ['control', 'CommandOrControl'],
    ['cmdorctrl', 'CommandOrControl'],
    ['commandorcontrol', 'CommandOrControl'],
    ['alt', 'Alt'],
    ['option', 'Alt'],
    ['shift', 'Shift'],
    ['super', 'Super'],
    ['meta', 'Super'],
  ]);
  const mods = [];
  for (let i = 0; i < parts.length - 1; i++) {
    const mapped = modMap.get(parts[i].toLowerCase());
    if (!mapped || mods.includes(mapped)) return fallback;
    mods.push(mapped);
  }
  const rawKey = parts.at(-1);
  let key = rawKey;
  if (/^space$/i.test(rawKey)) key = 'Space';
  else if (/^tab$/i.test(rawKey)) key = 'Tab';
  else if (/^[a-z0-9]$/i.test(rawKey)) key = rawKey.toUpperCase();
  else if (/^f(?:[1-9]|1[0-2])$/i.test(rawKey)) key = rawKey.toUpperCase();
  else return fallback;
  const canonical = [...mods, key].join('+');
  return SAFE_ACCELERATOR_RE.test(canonical) ? canonical : fallback;
}

function parseSemver(version) {
  if (typeof version !== 'string') return null;
  const match = version.trim().match(/^v?(\d{1,5})\.(\d{1,5})\.(\d{1,5})(?:-[a-z0-9.-]+)?$/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

function isSafeReleaseUrl(url) {
  if (typeof url !== 'string') return false;
  return new RegExp(`^https://github\\.com/${REPO_OWNER}/${REPO_NAME}/releases(?:/[^\\s]*)?$`, 'i').test(url.trim());
}

function defaultFetchJson(url, { currentVersion = '0.0.0', timeoutMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: {
        'User-Agent': `Lume-Dock/${currentVersion}`,
        Accept: 'application/vnd.github+json',
      },
    }, (res) => {
      if (res.statusCode === 404) { res.resume(); reject(new Error('仓库尚未发布公开 Release')); return; }
      if (res.statusCode === 403) { res.resume(); reject(new Error('GitHub 接口请求受限，请稍后重试')); return; }
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`更新检查失败（HTTP ${res.statusCode}）`)); return; }
      const chunks = [];
      let total = 0;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_RESPONSE_BYTES) {
          req.destroy(new Error('返回数据超出大小限制'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
        catch { reject(new Error('版本信息解析失败')); }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('连接 GitHub 超时，请检查网络')));
    req.on('error', (err) => reject(err));
  });
}

async function checkLatestRelease({ currentVersion = '0.0.0', fetchJson = defaultFetchJson, timeoutMs = 10000 } = {}) {
  try {
    const payload = await fetchJson(LATEST_RELEASE_API, { currentVersion, timeoutMs });
    const rawTag = typeof payload?.tag_name === 'string' ? payload.tag_name.trim() : '';
    const parsed = parseSemver(rawTag);
    if (!parsed) return { ok: false, message: '未检测到有效的发布版本号' };
    const latestVersion = parsed.join('.');
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;
    const releaseUrl = isSafeReleaseUrl(payload?.html_url) ? payload.html_url.trim() : RELEASES_PAGE;
    const publishedAt = typeof payload?.published_at === 'string' ? payload.published_at.slice(0, 32) : '';
    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseUrl,
      publishedAt,
    };
  } catch (error) {
    return { ok: false, message: error?.message || '检查更新失败，请稍后重试' };
  }
}

module.exports = {
  RELEASES_PAGE,
  LATEST_RELEASE_API,
  normalizeAccelerator,
  parseSemver,
  compareSemver,
  isSafeReleaseUrl,
  checkLatestRelease,
};
