(function initThemeShare(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.themeShare = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PREFIX = 'LUME1:';
  const MAX_CODE_LEN = 4096;

  // Strict privacy-safe whitelist: ONLY visual/layout/motion keys are ever serialized.
  // Never includes pinned app paths, usernames, recent files, profiles, custom images/audio, or lyrics.
  const KEY_MAP = [
    ['theme', 't'],
    ['glassStyle', 'gs'],
    ['hideDockBackground', 'hb'],
    ['dockShape', 'ds'],
    ['dockBorderWidth', 'dbw'],
    ['dockBorderColor', 'dbc'],
    ['dockPaddingX', 'dpx'],
    ['dockPaddingY', 'dpy'],
    ['separatorStyle', 'sps'],
    ['dockBgImageFit', 'dbf'],
    ['dockBgImageOpacity', 'dbo'],
    ['iconReflection', 'ir'],
    ['reflectionOpacity', 'ro'],
    ['reflectionHeight', 'rh'],
    ['reflectionGap', 'rg'],
    ['clickEffect', 'ce'],
    ['clickSound', 'cs'],
    ['hoverSound', 'hvs'],
    ['attentionEffect', 'ae'],
    ['iconShape', 'ish'],
    ['iconCornerRadius', 'icr'],
    ['iconShadow', 'ics'],
    ['iconColorize', 'icc'],
    ['iconSaturation', 'icsa'],
    ['iconBrightness', 'icb'],
    ['labelMode', 'lbm'],
    ['labelFontSize', 'lbf'],
    ['labelColor', 'lbc'],
    ['labelBgOpacity', 'lbo'],
    ['indicatorStyle', 'ins'],
    ['indicatorColor', 'inc'],
    ['indicatorSize', 'inz'],
    ['hoverEffect', 'he'],
    ['magnifyCurve', 'mc'],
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
    ['dockAlign', 'da'],
    ['dockOffsetX', 'dox'],
    ['dockOffsetY', 'doy'],
    ['dockZOrder', 'dzo'],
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
    ['topBarStyle', 'tbs'],
    ['dynamicIsland', 'dis'],
    ['audioReactiveIsland', 'ari'],
    ['audioReactiveDock', 'ard'],
    ['floatingLyrics', 'fly'],
    ['floatingLyricsSize', 'fls'],
    ['floatingLyricsOpacity', 'flo'],
    ['showDropShelf', 'shf'],
    ['desktopWidgets', 'dwd'],
    ['desktopWidgetClock', 'dwc'],
    ['desktopWidgetNotes', 'dwn'],
    ['desktopWidgetPerf', 'dwp'],
    ['desktopWidgetWeather', 'dww'],
    ['desktopWidgetCalendar', 'dwl'],
    ['desktopWidgetMedia', 'dwm'],
    ['desktopWidgetPomo', 'dwt'],
    ['desktopWidgetSkin', 'dwk'],
    ['desktopWidgetScale', 'dws'],
    ['desktopWidgetOpacity', 'dwo'],
    ['showDockClock', 'dc'],
    ['dockClockStyle', 'dcs'],
    ['dockClockPosition', 'dcp'],
    ['dockClockFont', 'dcn'],
    ['dockClockRadius', 'dcr'],
    ['dockClockWidth', 'dcw'],
    ['dockClockHeight', 'dch'],
    ['dockClockFontSize', 'dcf'],
    ['dockClockOpacity', 'dco'],
    ['dockClockGap', 'dcg'],
    ['dockClockOffsetY', 'dcy'],
    ['dockWidgetCpu', 'wc'],
    ['dockWidgetRam', 'wr'],
    ['dockWidgetNet', 'wn'],
    ['dockWidgetWeather', 'ww'],
    ['dockWidgetBattery', 'wb'],
    ['dockWidgetVolume', 'wv'],
    ['dockWidgetDisk', 'wd'],
    ['dockWidgetClock', 'wck'],
    ['dockWidgetStyle', 'ws'],
    ['groupExpandMode', 'gm'],
    ['groupHoverOpen', 'gho'],
    ['subDockIconSize', 'sds'],
    ['folderStackView', 'fsv'],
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
    dockBorderWidth: [0, 4],
    dockPaddingX: [6, 40],
    dockPaddingY: [4, 24],
    dockBgImageOpacity: [10, 100],
    reflectionOpacity: [10, 80],
    reflectionHeight: [20, 85],
    reflectionGap: [0, 14],
    iconCornerRadius: [0, 50],
    iconShadow: [0, 100],
    iconSaturation: [0, 200],
    iconBrightness: [60, 150],
    labelFontSize: [10, 18],
    labelBgOpacity: [0, 100],
    indicatorSize: [3, 8],
    iconSize: [24, 128],
    iconGap: [0, 28],
    dockWidth: [30, 100],
    magnifyScale: [110, 250],
    magnifyRange: [60, 160],
    hoverSpeed: [50, 180],
    hoverLift: [0, 22],
    dockBottomGap: [0, 80],
    dockOffsetX: [-400, 400],
    dockOffsetY: [-400, 400],
    glassRadius: [0, 44],
    glassOpacity: [0, 85],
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
    subDockIconSize: [36, 72],
    floatingLyricsSize: [13, 28],
    floatingLyricsOpacity: [35, 100],
    desktopWidgetScale: [80, 135],
    desktopWidgetOpacity: [35, 100],
  };

  const ENUMS = {
    theme: new Set(['system', 'light', 'dark']),
    glassStyle: new Set(['classic', 'acrylic', 'liquid']),
    glassTexture: new Set(['none', 'aurora', 'sunset', 'ocean', 'cyber', 'paper', 'custom']),
    dockShape: new Set(['pill', 'islands', 'bar', 'shelf-3d']),
    separatorStyle: new Set(['line', 'dot', 'glow', 'space', 'hidden']),
    dockBgImageFit: new Set(['cover', 'tile', 'stretch']),
    clickEffect: new Set(['bounce', 'ripple', 'jelly', 'glow', 'spin', 'burst', 'double-bounce', 'off']),
    clickSound: new Set(['off', 'bubble', 'wood', 'click', 'pop', 'chime']),
    hoverSound: new Set(['off', 'tick', 'bubble', 'wood', 'click']),
    attentionEffect: new Set(['badge', 'bounce', 'pulse-glow', 'shake', 'ring']),
    iconShape: new Set(['original', 'squircle', 'circle', 'custom']),
    iconColorize: new Set(['none', 'mono', 'accent', 'warm', 'cyber']),
    labelMode: new Set(['hover', 'always', 'off']),
    indicatorStyle: new Set(['dot', 'bar', 'glow-bar', 'ring', 'off']),
    hoverEffect: new Set(['magnify', 'magnify-bounce', 'lift', 'swing', 'pulse', 'glow', 'flip', 'spin', 'wave', 'ripple-hover', 'squish', 'wobble', 'none']),
    magnifyCurve: new Set(['gaussian', 'wide', 'sharp']),
    dockPosition: new Set(['bottom', 'top', 'left', 'right']),
    dockAlign: new Set(['start', 'center', 'end']),
    dockZOrder: new Set(['topmost', 'normal', 'desktop']),
    launcherMode: new Set(['panel', 'fullscreen']),
    launcherGridMode: new Set(['auto', 'custom']),
    dockClockStyle: new Set(['time-date', 'time-seconds', 'time-only']),
    dockClockPosition: new Set(['right', 'before-tray', 'left', 'float-right', 'float-left']),
    dockClockFont: new Set(['system', 'mono', 'condensed', 'rounded', 'serif', 'neon-led', 'hand']),
    dockWidgetStyle: new Set(['ring', 'card', 'minimal']),
    groupExpandMode: new Set(['grid', 'subdock']),
    folderStackView: new Set(['grid', 'list', 'fan']),
    topBarStyle: new Set(['classic', 'floating']),
    desktopWidgetSkin: new Set(['glass', 'minimal', 'neon']),
  };

  const BOOLS = new Set(['hideDockBackground', 'iconReflection', 'magnify', 'hoverSpring', 'topBar', 'dynamicIsland', 'audioReactiveIsland', 'audioReactiveDock', 'floatingLyrics', 'showDropShelf', 'desktopWidgets', 'desktopWidgetClock', 'desktopWidgetNotes', 'desktopWidgetPerf', 'desktopWidgetWeather', 'desktopWidgetCalendar', 'desktopWidgetMedia', 'desktopWidgetPomo', 'showDockClock', 'dockWidgetCpu', 'dockWidgetRam', 'dockWidgetNet', 'dockWidgetWeather', 'dockWidgetBattery', 'dockWidgetVolume', 'dockWidgetDisk', 'dockWidgetClock', 'groupHoverOpen', 'dynamicIcons']);
  const COLOR_KEYWORDS = {
    dockBorderColor: new Set(['auto', 'accent']),
    labelColor: new Set(['auto']),
    indicatorColor: new Set(['accent']),
  };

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
    if (COLOR_KEYWORDS[key]) {
      if (typeof raw !== 'string') return undefined;
      const t = raw.trim();
      if (COLOR_KEYWORDS[key].has(t.toLowerCase())) return t.toLowerCase();
      return /^#[a-f\d]{6}$/i.test(t) ? t.toUpperCase() : undefined;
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
