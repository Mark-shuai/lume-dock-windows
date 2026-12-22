(function initThemeShare(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.themeShare = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PREFIX = 'LUME1:';
  const MAX_CODE_LEN = 4096;

  // Strict privacy-safe whitelist: ONLY visual/layout/motion keys are ever serialized.
  // Never includes pinned app paths, usernames, recent files, profiles, or custom lyrics.
  const KEY_MAP = [
    ['theme', 't'],
    ['glassStyle', 'gs'],
    ['hideDockBackground', 'hb'],
    ['iconReflection', 'ir'],
    ['reflectionOpacity', 'ro'],
    ['clickEffect', 'ce'],
    ['clickSound', 'cs'],
    ['iconShape', 'ish'],
    ['hoverEffect', 'he'],
    ['magnifyRange', 'mr'],
    ['hoverSpeed', 'hs'],
    ['hoverLift', 'hl'],
    ['hoverSpring', 'hsp'],
    ['accentColor', 'ac'],
    ['iconSize', 'is'],
    ['iconGap', 'ig'],
    ['dockWidth', 'dw'],
    ['magnify', 'mg'],
    ['magnifyScale', 'ms'],
    ['dockBottomGap', 'bg'],
    ['dockPosition', 'dp'],
    ['glassRadius', 'gr'],
    ['glassOpacity', 'go'],
    ['glassBlur', 'gb'],
    ['glassHighlight', 'gh'],
    ['glassShadow', 'gsh'],
    ['glassTexture', 'gt'],
    ['dockGradStart', 'dgs'],
    ['dockGradEnd', 'dge'],
    ['dockGradAngle', 'dga'],
    ['topBar', 'tb'],
    ['showDockClock', 'dc'],
    ['dockClockStyle', 'dcs'],
    ['dockClockPosition', 'dcp'],
    ['dockClockRadius', 'dcr'],
    ['dockClockWidth', 'dcw'],
    ['dockClockHeight', 'dch'],
    ['dockClockFontSize', 'dcf'],
    ['dockClockOpacity', 'dco'],
    ['dockClockGap', 'dcg'],
    ['dockClockOffsetY', 'dcy'],
    ['dynamicIcons', 'di'],
    ['launcherMode', 'lm'],
    ['launcherGridMode', 'lgm'],
    ['launcherGridCols', 'lgc'],
    ['launcherGridRows', 'lgr'],
    ['launcherIconScale', 'lis'],
    ['launcherWidth', 'lw'],
    ['launcherHeight', 'lh'],
    ['launcherOpacity', 'lo'],
    ['launcherBlur', 'lb'],
  ];

  const NUM_BOUNDS = {
    reflectionOpacity: [10, 80],
    iconSize: [40, 72],
    iconGap: [0, 20],
    dockWidth: [40, 100],
    magnifyScale: [120, 200],
    magnifyRange: [60, 160],
    hoverSpeed: [50, 180],
    hoverLift: [0, 22],
    dockBottomGap: [0, 32],
    glassRadius: [8, 40],
    glassOpacity: [0, 75],
    glassBlur: [0, 48],
    glassHighlight: [0, 100],
    glassShadow: [0, 60],
    dockGradAngle: [0, 360],
    launcherGridCols: [4, 16],
    launcherGridRows: [3, 9],
    launcherIconScale: [20, 80],
    launcherWidth: [45, 96],
    launcherHeight: [440, 900],
    launcherOpacity: [25, 98],
    launcherBlur: [0, 48],
    dockClockRadius: [0, 36],
    dockClockWidth: [56, 180],
    dockClockHeight: [36, 84],
    dockClockFontSize: [12, 34],
    dockClockOpacity: [0, 95],
    dockClockGap: [4, 64],
    dockClockOffsetY: [-20, 20],
  };

  const ENUMS = {
    theme: new Set(['system', 'light', 'dark']),
    glassStyle: new Set(['classic', 'acrylic', 'liquid']),
    glassTexture: new Set(['none', 'aurora', 'sunset', 'ocean', 'cyber', 'paper', 'custom']),
    clickEffect: new Set(['bounce', 'ripple', 'jelly', 'glow', 'off']),
    clickSound: new Set(['off', 'bubble', 'wood', 'click']),
    iconShape: new Set(['original', 'squircle', 'circle']),
    hoverEffect: new Set(['magnify', 'magnify-bounce', 'lift', 'swing', 'pulse', 'glow', 'none']),
    dockPosition: new Set(['bottom', 'top', 'left', 'right']),
    launcherMode: new Set(['panel', 'fullscreen']),
    launcherGridMode: new Set(['auto', 'custom']),
    dockClockStyle: new Set(['time-date', 'time-seconds', 'time-only']),
    dockClockPosition: new Set(['right', 'before-tray', 'left', 'float-right', 'float-left']),
  };

  const BOOLS = new Set(['hideDockBackground', 'iconReflection', 'magnify', 'hoverSpring', 'topBar', 'showDockClock', 'dynamicIcons']);

  function toBase64Url(text) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(text, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromBase64Url(code) {
    const padded = code.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((code.length + 3) % 4);
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8');
    }
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function sanitizeField(key, raw) {
    if (raw === undefined || raw === null) return undefined;
    if (key === 'accentColor' || key === 'dockGradStart' || key === 'dockGradEnd') {
      return typeof raw === 'string' && /^#[a-f\d]{6}$/i.test(raw.trim()) ? raw.trim().toUpperCase() : undefined;
    }
    if (BOOLS.has(key)) {
      if (typeof raw === 'boolean') return raw;
      if (raw === 1 || raw === 0) return Boolean(raw);
      return undefined;
    }
    if (ENUMS[key]) {
      return typeof raw === 'string' && ENUMS[key].has(raw) ? raw : undefined;
    }
    if (NUM_BOUNDS[key]) {
      const [min, max] = NUM_BOUNDS[key];
      const n = Number(raw);
      if (!Number.isFinite(n)) return undefined;
      return Math.round(Math.max(min, Math.min(max, n)));
    }
    return undefined;
  }

  function encodeThemeCode(settings) {
    if (!settings || typeof settings !== 'object') return '';
    const compact = {};
    for (const [fullKey, shortKey] of KEY_MAP) {
      const clean = sanitizeField(fullKey, settings[fullKey]);
      if (clean !== undefined) compact[shortKey] = BOOLS.has(fullKey) ? (clean ? 1 : 0) : clean;
    }
    return `${PREFIX}${toBase64Url(JSON.stringify(compact))}`;
  }

  function decodeThemeCode(rawInput) {
    if (typeof rawInput !== 'string') return { ok: false, message: '请输入有效的主题分享码' };
    const cleaned = rawInput.trim().replace(/\s+/g, '');
    if (!cleaned || cleaned.length > MAX_CODE_LEN || !cleaned.startsWith(PREFIX)) {
      return { ok: false, message: '主题分享码格式不正确（应以 LUME1: 开头）' };
    }
    const payload = cleaned.slice(PREFIX.length);
    if (!/^[A-Za-z0-9_-]{8,}$/.test(payload)) {
      return { ok: false, message: '主题分享码包含无效字符，请检查是否复制完整' };
    }
    let parsed;
    try {
      parsed = JSON.parse(fromBase64Url(payload));
    } catch {
      return { ok: false, message: '无法解析该主题分享码，请确认未截断' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, message: '主题分享码内容无效' };
    }
    const patch = {};
    for (const [fullKey, shortKey] of KEY_MAP) {
      const rawVal = parsed[shortKey] !== undefined ? parsed[shortKey] : parsed[fullKey];
      const clean = sanitizeField(fullKey, rawVal);
      if (clean !== undefined) patch[fullKey] = clean;
    }
    const count = Object.keys(patch).length;
    if (count < 2) {
      return { ok: false, message: '主题分享码中未包含有效的外观配置' };
    }
    return { ok: true, patch, count };
  }

  return { PREFIX, encodeThemeCode, decodeThemeCode };
});
