const MAX_DIAGNOSTIC_BYTES = 256 * 1024;

const SAFE_PREF_BOOLS = [
  'autoHide', 'launch', 'magnify', 'systemInfo', 'lyricsBar', 'mediaBar',
  'lyricsAutoPlay', 'showRecycleBin', 'runningIndicators', 'hideOnFullscreen',
];
const SAFE_PREF_NUMS = [
  'lyricsInterval', 'iconSize', 'dockWidth', 'magnifyScale', 'dockBottomGap',
  'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow',
];
const ALLOWED_THEMES = new Set(['system', 'light', 'dark']);

function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function nonNegativeInt(value, max = 100000) {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.min(max, Math.floor(num)) : 0;
}

function boundedNumber(value, decimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

// Sanitize paths and usernames so exported diagnostics never leak personal account names or folders.
function redactText(input, { homeDir = '', userDataDir = '', appPath = '', username = '' } = {}) {
  let text = String(input ?? '')
    .replace(/(-EncodedCommand\s+)[A-Za-z0-9+/=]{24,}/gi, (_m, prefix) => `${prefix}<base64>`)
    .replace(/[\x00-\x1f\x7f]/g, ' ')
    .slice(0, 500);
  const replacements = [
    [userDataDir, '<USER_DATA>'],
    [homeDir, '<HOME>'],
    [appPath, '<APP_DIR>'],
  ].filter(([prefix]) => typeof prefix === 'string' && prefix.trim().length > 1)
    .sort((a, b) => b[0].length - a[0].length);

  for (const [prefix, token] of replacements) {
    const clean = prefix.trim().replace(/[\\/]+$/, '');
    if (!clean) continue;
    const pattern = escapeRegExp(clean).replace(/(?:\\\\|\/)/g, '[\\\\/]');
    text = text.replace(new RegExp(pattern, 'gi'), token);
  }

  // Generic OS home-directory patterns, preserving Windows Public/Default shared profiles.
  text = text.replace(/\b([a-z]:[\\/]users[\\/])(?!public(?:[\\/]|$)|default(?:[\\/]|$))[^\\/\s"'<>|]+/gi, '$1<USER>');
  text = text.replace(/(\/(?:Users|home)\/)(?!Shared(?:\/|$))[^/\s"'<>|]+/g, '$1<USER>');

  const cleanUser = typeof username === 'string' ? username.trim() : '';
  if (cleanUser.length >= 2 && !/^(?:root|user|admin|guest|public|default)$/i.test(cleanUser)) {
    text = text.replace(new RegExp(`([\\\\/])${escapeRegExp(cleanUser)}(?=[\\\\/]|$)`, 'gi'), '$1<USER>');
  }
  return text;
}

function sanitizePreferences(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const result = {};
  for (const key of SAFE_PREF_BOOLS) {
    if (typeof source[key] === 'boolean') result[key] = source[key];
  }
  if (ALLOWED_THEMES.has(source.theme)) result.theme = source.theme;
  if (source.displayMode === 'primary' || source.displayMode === 'cursor') result.displayMode = source.displayMode;
  else if (typeof source.displayMode === 'string' && /^id:-?\d{1,20}$/.test(source.displayMode)) result.displayMode = 'specific';
  if (['bottom', 'left', 'right'].includes(source.dockPosition)) result.dockPosition = source.dockPosition;
  for (const key of SAFE_PREF_NUMS) {
    const num = Number(source[key]);
    if (Number.isFinite(num)) result[key] = num;
  }
  if (typeof source.accentColor === 'string' && /^#[a-f\d]{6}$/i.test(source.accentColor)) {
    result.accentColor = source.accentColor.toUpperCase();
  }
  return result;
}

function sanitizeDisplays(displays, primaryId) {
  const list = Array.isArray(displays) ? displays.slice(0, 16) : [];
  return list.filter(Boolean).map((display, index) => ({
    primary: primaryId !== undefined ? display.id === primaryId : index === 0,
    scaleFactor: boundedNumber(display.scaleFactor ?? 1, 2) ?? 1,
    bounds: {
      width: nonNegativeInt(display.bounds?.width, 65536),
      height: nonNegativeInt(display.bounds?.height, 65536),
    },
    workArea: {
      width: nonNegativeInt(display.workArea?.width, 65536),
      height: nonNegativeInt(display.workArea?.height, 65536),
    },
  }));
}

function sanitizeAppMetrics(metrics) {
  const list = Array.isArray(metrics) ? metrics.slice(0, 64) : [];
  return list.filter(Boolean).map(entry => ({
    type: typeof entry.type === 'string' ? entry.type.slice(0, 40) : 'Unknown',
    cpu: {
      percentCPUUsage: boundedNumber(entry.cpu?.percentCPUUsage ?? 0, 2) ?? 0,
    },
    memory: {
      workingSetSize: nonNegativeInt(entry.memory?.workingSetSize, 1e12),
      ...(entry.memory?.privateBytes !== undefined ? { privateBytes: nonNegativeInt(entry.memory.privateBytes, 1e12) } : {}),
    },
  }));
}

function sanitizeLastShutdown(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const at = typeof raw.at === 'string' && raw.at.length <= 64 ? raw.at : null;
  const remainingHelpers = Array.isArray(raw.helperPids) ? raw.helperPids.filter(Number.isSafeInteger).length : 0;
  if (!at && !remainingHelpers) return null;
  return { at, remainingHelpers };
}

function sanitizeRecentErrors(raw, redaction) {
  const list = Array.isArray(raw) ? raw.slice(-20) : [];
  return list.filter(entry => entry && typeof entry === 'object').map(entry => ({
    at: typeof entry.at === 'string' ? entry.at.slice(0, 64) : '',
    source: typeof entry.source === 'string' ? entry.source.replace(/[\x00-\x1f\x7f]/g, '').slice(0, 64) : 'unknown',
    ...(entry.code !== undefined && entry.code !== null && entry.code !== '' ? { code: String(entry.code).slice(0, 40) } : {}),
    ...(entry.signal ? { signal: String(entry.signal).slice(0, 32) } : {}),
    ...(entry.killed === true ? { killed: true } : {}),
    message: redactText(entry.message || '', redaction).slice(0, 320),
    ...(entry.stderr ? { stderr: redactText(entry.stderr, redaction).slice(0, 400) } : {}),
  }));
}

function buildDiagnosticReport({
  version = '0.0.0',
  platform = process.platform,
  arch = process.arch,
  osRelease = '',
  electron = process.versions?.electron || '',
  node = process.versions?.node || '',
  isPackaged = false,
  uptimeSeconds = 0,
  generatedAt = new Date().toISOString(),
  displays = [],
  primaryDisplayId,
  appMetrics = [],
  runtime = {},
  rendererSummary = {},
  integrationStatus = null,
  pendingDesktopImports = 0,
  shortcutsArchiveFiles = 0,
  lastShutdown = null,
  recentErrors = [],
  redaction = {},
} = {}) {
  const summary = rendererSummary && typeof rendererSummary === 'object' && !Array.isArray(rendererSummary) ? rendererSummary : {};
  const rawCounts = summary.counts && typeof summary.counts === 'object' ? summary.counts : {};
  const integrationMessage = typeof integrationStatus?.message === 'string' && integrationStatus.message.trim()
    ? redactText(integrationStatus.message, redaction)
    : undefined;

  return {
    format: 'lume-dock-diagnostics',
    schemaVersion: 1,
    generatedAt,
    version: String(version || '0.0.0').slice(0, 32),
    platform: String(platform || '').slice(0, 32),
    arch: String(arch || '').slice(0, 32),
    osRelease: String(osRelease || '').slice(0, 64),
    electron: String(electron || '').slice(0, 32),
    node: String(node || '').slice(0, 32),
    isPackaged: Boolean(isPackaged),
    mode: 'user-exported-diagnostics',
    uptimeSeconds: nonNegativeInt(uptimeSeconds, 1e9),
    units: {
      electronWorkingSetSize: 'KiB',
      privateBytes: 'KiB',
      cpuPercent: 'percent',
    },
    displays: sanitizeDisplays(displays, primaryDisplayId),
    processes: sanitizeAppMetrics(appMetrics),
    runtime: {
      power: {
        paused: Boolean(runtime.power?.paused),
        locked: Boolean(runtime.power?.locked),
        suspended: Boolean(runtime.power?.suspended),
      },
      activeHelpers: nonNegativeInt(runtime.activeHelpers, 1000),
      dockVisible: Boolean(runtime.dockVisible),
      dockExpanded: Boolean(runtime.dockExpanded),
      settingsWindowOpen: Boolean(runtime.settingsWindowOpen),
      layout: {
        iconSize: nonNegativeInt(runtime.layout?.iconSize ?? 64, 256),
        dockWidth: nonNegativeInt(runtime.layout?.dockWidth ?? 56, 100),
        bottomGap: nonNegativeInt(runtime.layout?.bottomGap ?? 8, 64),
        position: ['bottom', 'left', 'right'].includes(runtime.layout?.position) ? runtime.layout.position : 'bottom',
      },
    },
    preferences: sanitizePreferences(summary.preferences),
    counts: {
      pinnedItems: nonNegativeInt(rawCounts.pinnedItems, 1000),
      separators: nonNegativeInt(rawCounts.separators, 1000),
      libraryItems: nonNegativeInt(rawCounts.libraryItems, 10000),
      recentItems: nonNegativeInt(rawCounts.recentItems, 100),
      dismissedTargets: nonNegativeInt(rawCounts.dismissedTargets, 10000),
      customIcons: nonNegativeInt(rawCounts.customIcons, 1000),
      lyricsLines: nonNegativeInt(rawCounts.lyricsLines, 10000),
      desktopIntegrationSupported: Boolean(integrationStatus?.supported),
      desktopIntegrationEnabled: Boolean(integrationStatus?.enabled),
      ...(integrationMessage ? { desktopIntegrationNote: integrationMessage } : {}),
      pendingDesktopImports: nonNegativeInt(pendingDesktopImports, 1000),
      shortcutsArchiveFiles: nonNegativeInt(shortcutsArchiveFiles, 10000),
    },
    lastShutdown: sanitizeLastShutdown(lastShutdown),
    recentErrors: sanitizeRecentErrors(recentErrors, redaction),
    limitations: 'Point-in-time sanitized snapshot exported locally by the user. Personal file paths, app names, lyrics content and custom icons are excluded, and nothing is uploaded automatically. Working sets include shared pages; do not sum them as exclusive RAM.',
  };
}

function serializeDiagnosticReport(report, { maxBytes = MAX_DIAGNOSTIC_BYTES } = {}) {
  const serialized = JSON.stringify(report, null, 2);
  const bytes = Buffer.byteLength(serialized, 'utf8');
  if (bytes > maxBytes) {
    return { ok: false, bytes, message: '诊断报告超出体积上限，无法导出' };
  }
  return { ok: true, serialized, bytes };
}

module.exports = {
  MAX_DIAGNOSTIC_BYTES,
  redactText,
  buildDiagnosticReport,
  serializeDiagnosticReport,
};
