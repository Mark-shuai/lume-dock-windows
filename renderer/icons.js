(() => {
  const base = './assets/macos/';
  const defaults = new Set(['apps', 'browser', 'files', 'terminal', 'music', 'notes', 'calendar', 'downloads']);
  const functionalIcons = new Map([
    ['计算器', 'calculator'], ['calculator', 'calculator'], ['照片', 'photos'], ['photos', 'photos'],
    ['邮件', 'mail'], ['mail', 'mail'], ['地图', 'maps'], ['maps', 'maps'], ['时钟', 'clock'],
    ['clock', 'clock'], ['设置', 'settings'], ['settings', 'settings'], ['提醒事项', 'reminders'],
  ]);
  const ZH_DAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const EN_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  function svgDataUrl(svg) {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function dynamicCalendarDataUrl(now = new Date(), lang = 'zh-CN') {
    const dayNum = now.getDate();
    const weekday = lang === 'en-US' ? EN_DAYS[now.getDay()] : ZH_DAYS[now.getDay()];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#edf1f7"/></linearGradient>
        <linearGradient id="hdr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff5b57"/><stop offset="100%" stop-color="#e5322e"/></linearGradient>
      </defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#bg)" stroke="#00000018" stroke-width="2"/>
      <path d="M8 34 A26 26 0 0 1 34 8 H94 A26 26 0 0 1 120 34 V44 H8 Z" fill="url(#hdr)"/>
      <text x="64" y="33" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="18" font-weight="700" fill="#ffffff" letter-spacing="1">${weekday}</text>
      <text x="64" y="99" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="56" font-weight="700" fill="#1d222b">${dayNum}</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function dynamicClockDataUrl(now = new Date(), dark = true) {
    const sec = now.getSeconds();
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;
    const hrDeg = (hr * 30).toFixed(1);
    const minDeg = (min * 6).toFixed(1);
    const secDeg = (sec * 6).toFixed(1);
    const bgTop = dark ? '#272b35' : '#ffffff';
    const bgBot = dark ? '#161920' : '#e9edf5';
    const face = dark ? '#1b1f27' : '#f9fbff';
    const ink = dark ? '#f5f7fb' : '#1b2029';
    const tick = dark ? '#7e889b' : '#8b95a6';
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const a = i * 30;
      const major = i % 3 === 0;
      return `<line x1="64" y1="${major ? 19 : 21}" x2="64" y2="${major ? 27 : 26}" stroke="${major ? ink : tick}" stroke-width="${major ? 3.2 : 2}" stroke-linecap="round" transform="rotate(${a} 64 64)"/>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs><linearGradient id="cbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBot}"/></linearGradient></defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#cbg)" stroke="#ffffff26" stroke-width="2"/>
      <circle cx="64" cy="64" r="46" fill="${face}" stroke="#ffffff1c" stroke-width="1.5"/>
      ${ticks}
      <line x1="64" y1="64" x2="64" y2="39" stroke="${ink}" stroke-width="4.8" stroke-linecap="round" transform="rotate(${hrDeg} 64 64)"/>
      <line x1="64" y1="64" x2="64" y2="27" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" transform="rotate(${minDeg} 64 64)"/>
      <line x1="64" y1="74" x2="64" y2="24" stroke="#ff5e3a" stroke-width="2" stroke-linecap="round" transform="rotate(${secDeg} 64 64)"/>
      <circle cx="64" cy="64" r="4" fill="#ff5e3a"/>
    </svg>`;
    return svgDataUrl(svg);
  }

  function dynamicMediaDiscDataUrl(playing = false, accent = '#0A84FF') {
    const safeAccent = /^#[a-f\d]{6}$/i.test(String(accent || '')) ? accent : '#0A84FF';
    const badge = playing
      ? `<rect x="57" y="55" width="4.5" height="18" rx="2" fill="#fff"/><rect x="66.5" y="55" width="4.5" height="18" rx="2" fill="#fff"/>`
      : `<polygon points="59,54 75,64 59,74" fill="#fff"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs>
        <radialGradient id="vinyl" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#3c4252"/><stop offset="45%" stop-color="#191c24"/><stop offset="100%" stop-color="#0d0f14"/></radialGradient>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${safeAccent}"/><stop offset="100%" stop-color="#64d2ff"/></linearGradient>
      </defs>
      <circle cx="64" cy="64" r="56" fill="url(#vinyl)" stroke="url(#ring)" stroke-width="3"/>
      <circle cx="64" cy="64" r="44" fill="none" stroke="#ffffff18" stroke-width="1.5"/>
      <circle cx="64" cy="64" r="34" fill="none" stroke="#ffffff14" stroke-width="1.5"/>
      <circle cx="64" cy="64" r="22" fill="url(#ring)"/>
      ${badge}
    </svg>`;
    return svgDataUrl(svg);
  }

  const SYSTEM_ACTION_CATALOG = [
    { id: 'lock', name: '一键锁屏', nameEn: 'Lock Screen', target: 'lume-action:lock' },
    { id: 'screenshot', name: '屏幕截图', nameEn: 'Screenshot', target: 'lume-action:screenshot' },
    { id: 'show-desktop', name: '显示桌面', nameEn: 'Show Desktop', target: 'lume-action:show-desktop' },
    { id: 'task-view', name: '多桌面视图', nameEn: 'Task View', target: 'lume-action:task-view' },
    { id: 'toggle-mute', name: '静音切换', nameEn: 'Toggle Mute', target: 'lume-action:toggle-mute' },
    { id: 'toggle-theme', name: '切换深浅色', nameEn: 'Light / Dark', target: 'lume-action:toggle-theme' },
    { id: 'keep-awake', name: '防息屏咖啡因', nameEn: 'Keep Awake', target: 'lume-action:keep-awake' },
    { id: 'color-picker', name: '屏幕取色器', nameEn: 'Color Picker', target: 'lume-action:color-picker' },
    { id: 'pomodoro', name: '番茄专注钟', nameEn: 'Focus Timer', target: 'lume-action:pomodoro' },
    { id: 'notes', name: '随手便签', nameEn: 'Quick Notes', target: 'lume-action:notes' },
    { id: 'sleep', name: '快速睡眠', nameEn: 'Sleep PC', target: 'lume-action:sleep' },
    { id: 'restart', name: '重启电脑', nameEn: 'Restart PC', target: 'lume-action:restart' },
    { id: 'shutdown', name: '一键关机', nameEn: 'Shut Down', target: 'lume-action:shutdown' },
  ];

  function actionIconDataUrl(actionId) {
    const specs = {
      lock: {
        c1: '#4d5b74', c2: '#232a38',
        glyph: '<rect x="38" y="56" width="52" height="40" rx="11" fill="#ffffff"/><path d="M48 56 V44 A16 16 0 0 1 80 44 V56" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/><circle cx="64" cy="74" r="5" fill="#2b3344"/><rect x="61.5" y="75" width="5" height="10" rx="2.5" fill="#2b3344"/>',
      },
      screenshot: {
        c1: '#38bdf8', c2: '#0284c7',
        glyph: '<rect x="30" y="38" width="68" height="52" rx="12" fill="none" stroke="#ffffff" stroke-width="7" stroke-dasharray="14 8"/><circle cx="64" cy="64" r="13" fill="#ffffff"/><circle cx="64" cy="64" r="6" fill="#0284c7"/>',
      },
      'show-desktop': {
        c1: '#34d399', c2: '#059669',
        glyph: '<rect x="28" y="32" width="72" height="50" rx="10" fill="none" stroke="#ffffff" stroke-width="6.5"/><rect x="40" y="92" width="48" height="8" rx="4" fill="#ffffff"/><path d="M44 64 L57 51 L68 62 L76 54 L86 66 H44 Z" fill="#ffffff" opacity="0.9"/>',
      },
      'task-view': {
        c1: '#818cf8', c2: '#4f46e5',
        glyph: '<rect x="28" y="34" width="32" height="26" rx="7" fill="#ffffff"/><rect x="68" y="34" width="32" height="26" rx="7" fill="#ffffff" opacity="0.82"/><rect x="28" y="68" width="44" height="26" rx="7" fill="#ffffff" opacity="0.88"/><rect x="80" y="68" width="20" height="26" rx="7" fill="#ffffff" opacity="0.65"/>',
      },
      'toggle-mute': {
        c1: '#fb7185', c2: '#e11d48',
        glyph: '<path d="M32 54 H48 L68 38 V90 L48 74 H32 Z" fill="#ffffff"/><line x1="78" y1="52" x2="98" y2="72" stroke="#ffffff" stroke-width="7.5" stroke-linecap="round"/><line x1="98" y1="52" x2="78" y2="72" stroke="#ffffff" stroke-width="7.5" stroke-linecap="round"/>',
      },
      'toggle-theme': {
        c1: '#fbbf24', c2: '#ea580c',
        glyph: '<circle cx="64" cy="64" r="30" fill="none" stroke="#ffffff" stroke-width="7"/><path d="M64 34 A30 30 0 0 1 64 94 Z" fill="#ffffff"/>',
      },
      'keep-awake': {
        c1: '#f59e0b', c2: '#b45309',
        glyph: '<path d="M32 50 H80 V74 A20 20 0 0 1 60 94 H52 A20 20 0 0 1 32 74 Z" fill="#ffffff"/><path d="M80 56 H90 A10 10 0 0 1 90 76 H80" fill="none" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/><path d="M46 38 Q50 30 46 24 M62 38 Q66 30 62 24" fill="none" stroke="#ffffff" stroke-width="5.5" stroke-linecap="round"/>',
      },
      'color-picker': {
        c1: '#ec4899', c2: '#7c3aed',
        glyph: '<path d="M78 32 L96 50 L54 92 L34 94 L36 74 Z" fill="#ffffff"/><line x1="68" y1="42" x2="86" y2="60" stroke="#7c3aed" stroke-width="6" stroke-linecap="round"/><circle cx="38" cy="90" r="6" fill="#38bdf8"/>',
      },
      pomodoro: {
        c1: '#ef4444', c2: '#be123c',
        glyph: '<circle cx="64" cy="70" r="30" fill="none" stroke="#ffffff" stroke-width="7.5"/><line x1="64" y1="70" x2="64" y2="52" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round"/><line x1="64" y1="70" x2="78" y2="76" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round"/><line x1="52" y1="30" x2="76" y2="30" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>',
      },
      notes: {
        c1: '#facc15', c2: '#ca8a04',
        glyph: '<rect x="30" y="28" width="68" height="72" rx="12" fill="#ffffff"/><line x1="44" y1="50" x2="84" y2="50" stroke="#ca8a04" stroke-width="6" stroke-linecap="round"/><line x1="44" y1="67" x2="84" y2="67" stroke="#ca8a04" stroke-width="6" stroke-linecap="round"/><line x1="44" y1="84" x2="68" y2="84" stroke="#ca8a04" stroke-width="6" stroke-linecap="round"/>',
      },
      sleep: {
        c1: '#a78bfa', c2: '#5b21b6',
        glyph: '<path d="M78 36 A30 30 0 1 0 92 80 A23 23 0 1 1 78 36 Z" fill="#ffffff"/><text x="77" y="47" font-family="Segoe UI,system-ui,sans-serif" font-size="18" font-weight="800" fill="#ffffff">Z</text>',
      },
      restart: {
        c1: '#fb923c', c2: '#c2410c',
        glyph: '<path d="M88 52 A28 28 0 1 0 90 74" fill="none" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round"/><polyline points="78,34 91,53 71,57" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      shutdown: {
        c1: '#f87171', c2: '#b91c1c',
        glyph: '<path d="M44 45 A28 28 0 1 0 84 45" fill="none" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round"/><line x1="64" y1="30" x2="64" y2="62" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round"/>',
      },
      'sign-out': {
        c1: '#64748b', c2: '#334155',
        glyph: '<path d="M56 34 H40 A8 8 0 0 0 32 42 V86 A8 8 0 0 0 40 94 H56" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/><line x1="56" y1="64" x2="94" y2="64" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/><polyline points="80,48 96,64 80,80" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
      },
    };
    const spec = specs[actionId] || specs.lock;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs><linearGradient id="abg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${spec.c1}"/><stop offset="100%" stop-color="${spec.c2}"/></linearGradient></defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#abg)" stroke="#ffffff2e" stroke-width="2"/>
      ${spec.glyph}
    </svg>`;
    return svgDataUrl(svg);
  }

  function dynamicKindFor(item) {
    if (!item || typeof item !== 'object') return null;
    if (item.dynamicKind === 'clock' || item.dynamicKind === 'calendar' || item.dynamicKind === 'media-disc') return item.dynamicKind;
    if (item.id === 'calendar' || item.target === 'ms-calendar:') return 'calendar';
    if (item.id === 'dynamic-clock' || item.target === 'ms-clock:') return 'clock';
    if (item.id === 'dynamic-media-disc' || item.target === 'lume:media-disc') return 'media-disc';
    return null;
  }

  function webBadgeDataUrl(url, name = '') {
    const raw = String(url || '').trim();
    let host = '';
    try { host = new URL(raw).hostname.replace(/^www\./i, ''); } catch { host = raw.replace(/^https?:\/\//i, '').split('/')[0]; }
    const palettes = [
      ['#38bdf8', '#2563eb'],
      ['#f472b6', '#db2777'],
      ['#34d399', '#059669'],
      ['#fbbf24', '#ea580c'],
      ['#a78bfa', '#6d28d9'],
      ['#22d3ee', '#0284c7'],
      ['#fb7185', '#e11d48'],
    ];
    let hash = 0;
    const seed = host || name || 'web';
    for (let i = 0; i < seed.length; i++) hash = ((hash * 31) + seed.charCodeAt(i)) >>> 0;
    const [c1, c2] = palettes[hash % palettes.length];
    const cleanName = String(name || host || 'W').trim();
    const badge = (cleanName.slice(0, 1) || 'W').toUpperCase().replace(/[<>&"']/g, '');
    const shortHost = (host.split('.')[0] || 'WEB').slice(0, 8).toUpperCase().replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs><linearGradient id="wbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient></defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#wbg)" stroke="#ffffff33" stroke-width="2"/>
      <circle cx="64" cy="54" r="30" fill="#ffffff1f"/>
      <text x="64" y="68" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="44" font-weight="800" fill="#ffffff">${badge}</text>
      <rect x="24" y="89" width="80" height="19" rx="9.5" fill="#00000038"/>
      <text x="64" y="102.5" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="11.5" font-weight="700" fill="#ffffff" letter-spacing="0.6">${shortHost}</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function removableDriveIconDataUrl(letter = 'U:') {
    const clean = String(letter || 'U:').toUpperCase().replace(/[^A-Z0-9:]/g, '').slice(0, 2) || 'U:';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="dbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient>
        <linearGradient id="dbody" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
      </defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#dbg)" stroke="#0f172a22" stroke-width="2"/>
      <rect x="34" y="20" width="60" height="22" rx="6" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <rect x="46" y="27" width="10" height="8" rx="2" fill="#334155"/>
      <rect x="72" y="27" width="10" height="8" rx="2" fill="#334155"/>
      <rect x="24" y="38" width="80" height="68" rx="14" fill="url(#dbody)" stroke="#ffffff26" stroke-width="2"/>
      <circle cx="88" cy="54" r="4.5" fill="#38bdf8"/>
      <text x="64" y="84" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="28" font-weight="800" fill="#f8fafc" letter-spacing="0.5">${clean}</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function preferred(item) {
    const custom = window.customIconStore?.get(item);
    if (custom) return custom;
    if (item.target?.startsWith('lume-action:')) {
      return actionIconDataUrl(item.target.slice('lume-action:'.length));
    }
    if (item.target?.startsWith('preview:')) return `${base}${item.id}.png`;
    if (item.id === 'recycle-bin') return `${base}${item.full ? 'recycle-bin-full.svg' : 'recycle-bin.svg'}`;
    if (window.lumeDynamicIconsEnabled !== false) {
      const dk = dynamicKindFor(item);
      if (dk === 'calendar') return dynamicCalendarDataUrl(new Date(), window.lumeI18n?.getCurrentLang?.() || 'zh-CN');
      if (dk === 'clock') return dynamicClockDataUrl(new Date(), document.documentElement.dataset.theme !== 'light');
      if (dk === 'media-disc') return dynamicMediaDiscDataUrl(Boolean(window.lumeMediaPlaying), getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
    }
    if (defaults.has(item.id)) return `${base}${item.id}.png`;
    if (item.icon?.startsWith('data:image/png;base64,')) return item.icon;
    if (/^https?:\/\//i.test(String(item.target || '').trim())) {
      return webBadgeDataUrl(item.target, item.name);
    }
    return null;
  }
  function fallback(item) {
    if (/^https?:\/\//i.test(String(item?.target || '').trim())) {
      return webBadgeDataUrl(item.target, item.name);
    }
    const match = functionalIcons.get(String(item.name || '').toLocaleLowerCase());
    return `${base}${match || 'generic'}.png`;
  }
  window.dockIcons = {
    preferred, fallback, dynamicKindFor, dynamicCalendarDataUrl, dynamicClockDataUrl, dynamicMediaDiscDataUrl,
    actionIconDataUrl, webBadgeDataUrl, removableDriveIconDataUrl, SYSTEM_ACTION_CATALOG,
    asset: (name) => `${base}${name}.png`,
    previewApps: ['apps', 'browser', 'files', 'terminal', 'music', 'notes', 'calendar', 'downloads', 'calculator', 'photos', 'mail', 'maps', 'clock', 'reminders', 'settings']
      .map((id, index) => ({ id, name: ['全部应用', '浏览器', '文件', '终端', '音乐', '便签', '日历', '下载', '计算器', '照片', '邮件', '地图', '时钟', '提醒事项', '设置'][index], target: `preview:${id}`, icon: null, source: '外观预览' })),
  };
})();
