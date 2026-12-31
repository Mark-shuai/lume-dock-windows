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

  function dynamicMediaDiscDataUrl(playing = false, accent = '#0A84FF', coverDataUrl = '') {
    const safeAccent = /^#[a-f\d]{6}$/i.test(String(accent || '')) ? accent : '#0A84FF';
    const hasCover = typeof coverDataUrl === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{16,120000}$/i.test(coverDataUrl);
    if (hasCover) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
        <defs>
          <clipPath id="coverClip"><circle cx="64" cy="64" r="46"/></clipPath>
          <radialGradient id="vinylRim" cx="35%" cy="30%" r="72%"><stop offset="0%" stop-color="#3c4252"/><stop offset="55%" stop-color="#171a22"/><stop offset="100%" stop-color="#0a0c10"/></radialGradient>
          <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${safeAccent}"/><stop offset="100%" stop-color="#64d2ff"/></linearGradient>
        </defs>
        <circle cx="64" cy="64" r="56" fill="url(#vinylRim)" stroke="url(#ring)" stroke-width="3.2"/>
        <circle cx="64" cy="64" r="50" fill="none" stroke="#ffffff20" stroke-width="1.2"/>
        <image href="${coverDataUrl}" x="18" y="18" width="92" height="92" preserveAspectRatio="xMidYMid slice" clip-path="url(#coverClip)"/>
        <circle cx="64" cy="64" r="46" fill="none" stroke="#ffffff33" stroke-width="1.5"/>
        <circle cx="64" cy="64" r="11" fill="#0f172ae6" stroke="#ffffff55" stroke-width="2"/>
        <circle cx="64" cy="64" r="3.6" fill="${playing ? safeAccent : '#cbd5e1'}"/>
      </svg>`;
      return svgDataUrl(svg);
    }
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

  const SVG_DATA_URL_CACHE_LIMIT = 32;
  const dropShelfUrlCache = new Map();
  const startMenuUrlCache = new Map();
  const removableDriveUrlCache = new Map();
  function memoizeSvgUrl(cache, key, builder) {
    const hit = cache.get(key);
    if (hit) return hit;
    const val = builder();
    if (cache.size >= SVG_DATA_URL_CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(key, val);
    return val;
  }

  function dropShelfDataUrl(count = 0, dark = true) {
    const n = Math.max(0, Math.min(99, Math.floor(Number(count) || 0)));
    return memoizeSvgUrl(dropShelfUrlCache, `${n}|${dark ? 1 : 0}`, () => {
      const bg1 = n > 0 ? '#38bdf8' : (dark ? '#334155' : '#e2e8f0');
      const bg2 = n > 0 ? '#6366f1' : (dark ? '#1e293b' : '#cbd5e1');
      const trayFill = n > 0 ? '#ffffff' : (dark ? '#e2e8f0' : '#334155');
      const badge = n > 0
        ? `<circle cx="96" cy="32" r="18" fill="#f43f5e" stroke="#ffffff" stroke-width="3"/><text x="96" y="38" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="18" font-weight="800" fill="#fff">${n}</text>`
        : '';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
        <defs><linearGradient id="sg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>
        <rect x="8" y="8" width="112" height="112" rx="28" fill="url(#sg)"/>
        <rect x="8.8" y="8.8" width="110.4" height="110.4" rx="27.2" fill="none" stroke="#ffffff38" stroke-width="1.6"/>
        <path d="M32 66 H46 L52 78 H76 L82 66 H96 V88 C96 93.5 91.5 98 86 98 H42 C36.5 98 32 93.5 32 88 Z" fill="${trayFill}" opacity="0.95"/>
        <path d="M64 30 V62 M50 49 L64 63 L78 49" fill="none" stroke="${trayFill}" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round"/>
        ${badge}
      </svg>`;
      return svgDataUrl(svg);
    });
  }

  function startMenuDataUrl(dark = true, accent = '#0A84FF') {
    const c1 = accent && /^#[a-f\d]{6}$/i.test(accent) ? accent : '#0A84FF';
    return memoizeSvgUrl(startMenuUrlCache, `${dark ? 1 : 0}|${c1.toLowerCase()}`, () => {
      const c2 = dark ? '#1d4ed8' : '#38bdf8';
      const tile = '#ffffff';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
        <defs>
          <linearGradient id="smg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
        </defs>
        <rect x="8" y="8" width="112" height="112" rx="28" fill="url(#smg)"/>
        <rect x="9" y="9" width="110" height="110" rx="27" fill="none" stroke="#ffffff55" stroke-width="2"/>
        <rect x="33" y="33" width="27" height="27" rx="6" fill="${tile}" opacity="0.96"/>
        <rect x="68" y="33" width="27" height="27" rx="6" fill="${tile}" opacity="0.86"/>
        <rect x="33" y="68" width="27" height="27" rx="6" fill="${tile}" opacity="0.86"/>
        <rect x="68" y="68" width="27" height="27" rx="6" fill="${tile}" opacity="0.74"/>
      </svg>`;
      return svgDataUrl(svg);
    });
  }

  const SYSTEM_ACTION_CATALOG = [
    { id: 'lock', name: '一键锁屏', nameEn: 'Lock Screen', target: 'lume-action:lock' },
    { id: 'screenshot', name: '屏幕截图', nameEn: 'Screenshot', target: 'lume-action:screenshot' },
    { id: 'show-desktop', name: '显示桌面', nameEn: 'Show Desktop', target: 'lume-action:show-desktop' },
    { id: 'toggle-desktop-icons', name: '显隐桌面图标', nameEn: 'Toggle Desktop Icons', target: 'lume-action:toggle-desktop-icons' },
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
      'toggle-desktop-icons': {
        c1: '#2dd4bf', c2: '#0284c7',
        glyph: '<path d="M22 64 C33 44 48 36 64 36 C80 36 95 44 106 64 C95 84 80 92 64 92 C48 92 33 84 22 64 Z" fill="none" stroke="#ffffff" stroke-width="7" stroke-linejoin="round"/><circle cx="64" cy="64" r="13" fill="#ffffff"/><line x1="30" y1="98" x2="98" y2="30" stroke="#ffffff" stroke-width="7" stroke-linecap="round"/>',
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

  const MUSIC_APP_RE = /(?:cloudmusic|qqmusic|kugou|kwmusic|spotify|applemusic|sodamusic|lx-music|musicbee|foobar2000|aimp|网易云音乐|qq音乐|酷狗|酷我|汽水音乐)/i;
  function dynamicKindFor(item) {
    if (!item || typeof item !== 'object') return null;
    if (item.dynamicKind === 'clock' || item.dynamicKind === 'calendar' || item.dynamicKind === 'media-disc') return item.dynamicKind;
    if (item.id === 'calendar' || item.target === 'ms-calendar:') return 'calendar';
    if (item.id === 'dynamic-clock' || item.target === 'ms-clock:') return 'clock';
    if (item.id === 'dynamic-media-disc' || item.target === 'lume:media-disc') return 'media-disc';
    if ((window.lumeMediaPlaying || window.lumeMediaCover) && (item.id === 'music' || MUSIC_APP_RE.test(`${item.target || ''} ${item.name || ''}`))) {
      return 'media-disc';
    }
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
    return memoizeSvgUrl(removableDriveUrlCache, clean, () => {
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
    });
  }

  const GROUP_COVER_CATALOG = [
    { id: 'preset:folder', name: '文件夹', nameEn: 'Folder', c1: '#60a5fa', c2: '#2563eb', glyph: '<path d="M26 42 A10 10 0 0 1 36 32 H54 L63 42 H92 A10 10 0 0 1 102 52 V86 A10 10 0 0 1 92 96 H36 A10 10 0 0 1 26 86 Z" fill="#ffffff" opacity="0.94"/><rect x="26" y="48" width="76" height="48" rx="10" fill="#ffffff"/>' },
    { id: 'preset:gaming', name: '游戏', nameEn: 'Gaming', c1: '#8b5cf6', c2: '#4338ca', glyph: '<path d="M32 52 C32 42 41 38 50 42 H78 C87 38 96 42 96 52 L100 76 C101 85 93 92 85 88 L75 80 H53 L43 88 C35 92 27 85 28 76 Z" fill="#ffffff"/><path d="M46 54 V70 M38 62 H54" stroke="#4338ca" stroke-width="6" stroke-linecap="round"/><circle cx="79" cy="57" r="4.2" fill="#4338ca"/><circle cx="87" cy="65" r="4.2" fill="#ec4899"/>' },
    { id: 'preset:code', name: '开发', nameEn: 'Dev', c1: '#10b981', c2: '#0f766e', glyph: '<polyline points="48,44 28,64 48,84" fill="none" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="80,44 100,64 80,84" fill="none" stroke="#ffffff" stroke-width="8.5" stroke-linecap="round" stroke-linejoin="round"/><line x1="70" y1="38" x2="58" y2="90" stroke="#a7f3d0" stroke-width="7.5" stroke-linecap="round"/>' },
    { id: 'preset:office', name: '办公', nameEn: 'Office', c1: '#38bdf8', c2: '#0369a1', glyph: '<path d="M36 28 H72 L92 48 V96 A8 8 0 0 1 84 104 H36 A8 8 0 0 1 28 96 V36 A8 8 0 0 1 36 28 Z" fill="#ffffff"/><path d="M72 28 V48 H92" fill="#bae6fd"/><line x1="42" y1="62" x2="78" y2="62" stroke="#0369a1" stroke-width="6.5" stroke-linecap="round"/><line x1="42" y1="77" x2="78" y2="77" stroke="#0369a1" stroke-width="6.5" stroke-linecap="round"/><line x1="42" y1="91" x2="62" y2="91" stroke="#38bdf8" stroke-width="6.5" stroke-linecap="round"/>' },
    { id: 'preset:social', name: '社交', nameEn: 'Social', c1: '#34d399', c2: '#059669', glyph: '<path d="M30 44 C30 34 40 28 54 28 H74 C88 28 98 34 98 44 V66 C98 76 88 82 74 82 H54 L36 96 V81 C32 78 30 73 30 66 Z" fill="#ffffff"/><circle cx="50" cy="55" r="4.8" fill="#059669"/><circle cx="64" cy="55" r="4.8" fill="#059669"/><circle cx="78" cy="55" r="4.8" fill="#059669"/>' },
    { id: 'preset:media', name: '影音', nameEn: 'Media', c1: '#fb7185', c2: '#e11d48', glyph: '<rect x="26" y="34" width="76" height="60" rx="14" fill="#ffffff" opacity="0.24" stroke="#ffffff" stroke-width="6"/><polygon points="54,48 84,64 54,80" fill="#ffffff"/>' },
    { id: 'preset:design', name: '设计', nameEn: 'Design', c1: '#f472b6', c2: '#9333ea', glyph: '<path d="M64 28 C42 28 26 44 26 64 C26 84 42 98 60 98 C67 98 71 93 70 88 C69 83 73 79 78 79 H85 C95 79 102 72 102 62 C102 42 86 28 64 28 Z" fill="#ffffff"/><circle cx="47" cy="55" r="5.5" fill="#f43f5e"/><circle cx="62" cy="44" r="5.5" fill="#f59e0b"/><circle cx="79" cy="50" r="5.5" fill="#10b981"/><circle cx="46" cy="73" r="5.5" fill="#3b82f6"/>' },
    { id: 'preset:ai', name: 'AI', nameEn: 'AI', c1: '#6366f1', c2: '#06b6d4', glyph: '<path d="M64 24 C66 46 74 54 96 56 C74 58 66 66 64 88 C62 66 54 58 32 56 C54 54 62 46 64 24 Z" fill="#ffffff"/><path d="M90 76 C91 84 94 87 102 88 C94 89 91 92 90 100 C89 92 86 89 78 88 C86 87 89 84 90 76 Z" fill="#e0f2fe"/><circle cx="38" cy="84" r="4.5" fill="#bae6fd"/>' },
    { id: 'preset:browser', name: '网页', nameEn: 'Web', c1: '#38bdf8', c2: '#2563eb', glyph: '<circle cx="64" cy="64" r="34" fill="none" stroke="#ffffff" stroke-width="6.5"/><ellipse cx="64" cy="64" rx="16" ry="34" fill="none" stroke="#ffffff" stroke-width="5.5"/><line x1="31" y1="53" x2="97" y2="53" stroke="#ffffff" stroke-width="5"/><line x1="31" y1="75" x2="97" y2="75" stroke="#ffffff" stroke-width="5"/>' },
    { id: 'preset:tools', name: '工具', nameEn: 'Tools', c1: '#64748b', c2: '#1e293b', glyph: '<path d="M84 32 A18 18 0 0 0 60 54 L34 80 A8 8 0 0 0 45 91 L71 65 A18 18 0 0 0 93 41 L82 52 L73 43 Z" fill="#ffffff"/><circle cx="42" cy="83" r="3.5" fill="#334155"/>' },
    { id: 'preset:music', name: '音乐', nameEn: 'Music', c1: '#ec4899', c2: '#be185d', glyph: '<path d="M32 68 V60 A32 32 0 0 1 96 60 V68" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round"/><rect x="26" y="64" width="16" height="28" rx="8" fill="#ffffff"/><rect x="86" y="64" width="16" height="28" rx="8" fill="#ffffff"/>' },
    { id: 'preset:star', name: '精选', nameEn: 'Star', c1: '#fbbf24', c2: '#ea580c', glyph: '<polygon points="64,26 75,50 101,53 82,71 87,97 64,84 41,97 46,71 27,53 53,50" fill="#ffffff"/>' },
  ];
  const GROUP_COVER_MAP = new Map(GROUP_COVER_CATALOG.map(entry => [entry.id, entry]));

  function escapeSvgText(text) {
    return String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function groupCoverDataUrl(coverId) {
    const spec = GROUP_COVER_MAP.get(coverId);
    if (!spec) return null;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="gcbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${spec.c1}"/><stop offset="100%" stop-color="${spec.c2}"/></linearGradient>
        <linearGradient id="gcgloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.32"/><stop offset="52%" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
      </defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#gcbg)" stroke="#ffffff36" stroke-width="2"/>
      <rect x="10" y="10" width="108" height="56" rx="24" fill="url(#gcgloss)"/>
      ${spec.glyph}
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetSurfaceBg(style, dark, cardC1, cardC2) {
    if (style === 'minimal') {
      const bg = dark ? '#0f172a99' : '#ffffffb8';
      const stroke = dark ? '#ffffff30' : '#0f172a1c';
      return `<rect x="8" y="8" width="112" height="112" rx="26" fill="${bg}" stroke="${stroke}" stroke-width="2"/>`;
    }
    if (style === 'card') {
      return `<defs><linearGradient id="wcard" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${cardC1}"/><stop offset="100%" stop-color="${cardC2}"/></linearGradient></defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#wcard)" stroke="#ffffff36" stroke-width="2"/>`;
    }
    const g1 = dark ? '#242b3a' : '#ffffff';
    const g2 = dark ? '#131722' : '#e6ecf5';
    const stroke = dark ? '#ffffff2a' : '#0f172a18';
    return `<defs><linearGradient id="wring" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${g1}"/><stop offset="100%" stop-color="${g2}"/></linearGradient></defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#wring)" stroke="${stroke}" stroke-width="2"/>`;
  }

  function widgetCpuDataUrl({ percent = 0, style = 'ring', dark = true } = {}) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    const r = 39;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const dash = +((circ * pct) / 100).toFixed(1);
    const tone = pct >= 85 ? '#fb7185' : pct >= 60 ? '#fbbf24' : '#34d399';
    const cardC1 = pct >= 85 ? '#f43f5e' : pct >= 60 ? '#f59e0b' : '#10b981';
    const cardC2 = pct >= 85 ? '#9f1239' : pct >= 60 ? '#b45309' : '#047857';
    const isCard = style === 'card';
    const ringColor = isCard ? '#ffffff' : tone;
    const trackColor = isCard ? '#ffffff33' : (dark ? '#ffffff1a' : '#0f172a14');
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const sub = isCard ? '#ffffffcc' : (dark ? '#94a3b8' : '#475569');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, cardC1, cardC2)}
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${trackColor}" stroke-width="10"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 64 64)"/>
      <text x="64" y="69" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="29" font-weight="800" fill="${ink}">${pct}%</text>
      <text x="64" y="88" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="13" font-weight="700" letter-spacing="1.2" fill="${sub}">CPU</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetRamDataUrl({ percent = 0, style = 'ring', dark = true } = {}) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    const r = 39;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const dash = +((circ * pct) / 100).toFixed(1);
    const tone = pct >= 85 ? '#fb7185' : pct >= 68 ? '#a78bfa' : '#38bdf8';
    const cardC1 = pct >= 85 ? '#ec4899' : pct >= 68 ? '#8b5cf6' : '#0ea5e9';
    const cardC2 = pct >= 85 ? '#9d174d' : pct >= 68 ? '#5b21b6' : '#0369a1';
    const isCard = style === 'card';
    const ringColor = isCard ? '#ffffff' : tone;
    const trackColor = isCard ? '#ffffff33' : (dark ? '#ffffff1a' : '#0f172a14');
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const sub = isCard ? '#ffffffcc' : (dark ? '#94a3b8' : '#475569');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, cardC1, cardC2)}
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${trackColor}" stroke-width="10"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 64 64)"/>
      <text x="64" y="69" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="29" font-weight="800" fill="${ink}">${pct}%</text>
      <text x="64" y="88" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="13" font-weight="700" letter-spacing="1.2" fill="${sub}">RAM</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetNetDataUrl({ downText = '0B', upText = '0B', history = [], style = 'ring', dark = true } = {}) {
    const isCard = style === 'card';
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const downColor = isCard ? '#bae6fd' : '#38bdf8';
    const upColor = isCard ? '#bbf7d0' : '#34d399';
    const samples = Array.isArray(history) ? history.slice(-6) : [];
    const peak = Math.max(1024, ...samples.map(s => (Number(s?.down) || 0) + (Number(s?.up) || 0)));
    const bars = Array.from({ length: 6 }, (_, i) => {
      const sample = samples[samples.length - 6 + i];
      const val = sample ? (Number(sample.down) || 0) + (Number(sample.up) || 0) : 0;
      const h = Math.max(4, Math.round((Math.min(1, val / peak)) * 22));
      const x = 25 + i * 14;
      const y = 104 - h;
      const fill = isCard ? '#ffffffaa' : (i >= 4 ? '#38bdf8' : (dark ? '#38bdf866' : '#0284c755'));
      return `<rect x="${x}" y="${y}" width="8" height="${h}" rx="4" fill="${fill}"/>`;
    }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, '#0284c7', '#1d4ed8')}
      <text x="22" y="45" font-family="Segoe UI,system-ui,sans-serif" font-size="18" font-weight="800" fill="${downColor}">↓</text>
      <text x="106" y="45" text-anchor="end" font-family="Segoe UI,system-ui,sans-serif" font-size="21" font-weight="800" fill="${ink}">${escapeSvgText(downText)}</text>
      <text x="22" y="72" font-family="Segoe UI,system-ui,sans-serif" font-size="18" font-weight="800" fill="${upColor}">↑</text>
      <text x="106" y="72" text-anchor="end" font-family="Segoe UI,system-ui,sans-serif" font-size="21" font-weight="800" fill="${ink}">${escapeSvgText(upText)}</text>
      ${bars}
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetWeatherDataUrl({ tempText = '--°', icon = '⛅', city = '', style = 'ring', dark = true } = {}) {
    const ic = String(icon || '⛅');
    let c1 = '#38bdf8'; let c2 = '#2563eb';
    if (/[☀🌞]/.test(ic)) { c1 = '#f59e0b'; c2 = '#ea580c'; }
    else if (/[🌧⛈🌩💧]/.test(ic)) { c1 = '#4f46e5'; c2 = '#1e1b4b'; }
    else if (/[❄🌨]/.test(ic)) { c1 = '#67e8f9'; c2 = '#0284c7'; }
    else if (/[🌙]/.test(ic)) { c1 = '#6366f1'; c2 = '#1e293b'; }
    const isMinimal = style === 'minimal';
    const isCard = style === 'card' || style === 'ring';
    const bg = isMinimal
      ? widgetSurfaceBg('minimal', dark, c1, c2)
      : widgetSurfaceBg('card', dark, c1, c2);
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const cityTag = city ? `<rect x="24" y="92" width="80" height="18" rx="9" fill="${isCard ? '#00000033' : (dark ? '#ffffff18' : '#0f172a12')}"/><text x="64" y="104.5" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="11" font-weight="700" fill="${ink}">${escapeSvgText(String(city).slice(0, 6))}</text>` : '';
    const tempY = city ? 84 : 94;
    const iconY = city ? 52 : 58;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${bg}
      <text x="64" y="${iconY}" text-anchor="middle" font-family="Segoe UI Emoji,Apple Color Emoji,sans-serif" font-size="38">${escapeSvgText(ic)}</text>
      <text x="64" y="${tempY}" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="28" font-weight="800" fill="${ink}">${escapeSvgText(tempText)}</text>
      ${cityTag}
    </svg>`;
    return svgDataUrl(svg);
  }

  function preferred(item) {
    const custom = window.customIconStore?.get(item);
    if (custom) return custom;
    if (item?.type === 'group' && item.coverIcon) {
      const cover = groupCoverDataUrl(item.coverIcon);
      if (cover) return cover;
    }
    if (item.target?.startsWith('lume-action:')) {
      return actionIconDataUrl(item.target.slice('lume-action:'.length));
    }
    if (item.id === 'recycle-bin') return `${base}${item.full ? 'recycle-bin-full.svg' : 'recycle-bin.svg'}`;
    if (window.lumeDynamicIconsEnabled !== false) {
      const dk = dynamicKindFor(item);
      if (dk === 'media-disc') return dynamicMediaDiscDataUrl(Boolean(window.lumeMediaPlaying), getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(), window.lumeMediaCover || '');
      if (!item.target?.startsWith('preview:')) {
        if (dk === 'calendar') return dynamicCalendarDataUrl(new Date(), window.lumeI18n?.getCurrentLang?.() || 'zh-CN');
        if (dk === 'clock') return dynamicClockDataUrl(new Date(), document.documentElement.dataset.theme !== 'light');
      }
    }
    if (item.target?.startsWith('preview:')) return `${base}${item.id}.png`;
    if (defaults.has(item.id)) return `${base}${item.id}.png`;
    if (item.icon?.startsWith('data:image/png;base64,')) return item.icon;
    if (/^https?:\/\//i.test(String(item.target || '').trim())) {
      return webBadgeDataUrl(item.target, item.name);
    }
    return null;
  }
  const monogramCache = new Map();
  function appMonogramDataUrl(name = '', target = '') {
    const cleanName = String(name || '').trim();
    const cleanTarget = String(target || '').trim();
    const seed = `${cleanName}|${cleanTarget.toLowerCase()}`;
    if (!cleanName && !cleanTarget) return `${base}generic.png`;
    if (monogramCache.has(seed)) return monogramCache.get(seed);
    const palettes = [
      ['#38bdf8', '#2563eb'],
      ['#60a5fa', '#4f46e5'],
      ['#34d399', '#059669'],
      ['#fbbf24', '#ea580c'],
      ['#fb7185', '#e11d48'],
      ['#a78bfa', '#7c3aed'],
      ['#22d3ee', '#0284c7'],
      ['#f472b6', '#db2777'],
      ['#4ade80', '#15803d'],
      ['#f97316', '#c2410c'],
      ['#2dd4bf', '#0f766e'],
      ['#818cf8', '#3730a3'],
    ];
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    const [c1, c2] = palettes[hash % palettes.length];
    const baseLabel = cleanName
      || cleanTarget.split(/[\\/]/).pop()?.replace(/\.(?:exe|lnk|url|bat|cmd|ps1|com)$/i, '')
      || 'A';
    let glyph = 'A';
    if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(baseLabel[0] || '')) {
      glyph = baseLabel[0];
    } else {
      const words = baseLabel.replace(/[^A-Za-z0-9\s]+/g, ' ').trim().split(/\s+/).filter(Boolean);
      if (words.length >= 2) glyph = `${words[0][0]}${words[1][0]}`.toUpperCase();
      else glyph = (words[0] || baseLabel).slice(0, 2).toUpperCase();
    }
    const safeGlyph = escapeSvgText(glyph.slice(0, 2) || 'A');
    const fontSize = safeGlyph.length > 1 ? 44 : 52;
    const textY = safeGlyph.length > 1 ? 79 : 82;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      <defs>
        <linearGradient id="mbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="100%" stop-color="${c2}"/></linearGradient>
        <linearGradient id="mgloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff" stop-opacity="0.34"/><stop offset="52%" stop-color="#ffffff" stop-opacity="0"/></linearGradient>
      </defs>
      <rect x="8" y="8" width="112" height="112" rx="26" fill="url(#mbg)" stroke="#ffffff33" stroke-width="2"/>
      <rect x="10" y="10" width="108" height="54" rx="24" fill="url(#mgloss)"/>
      <text x="64" y="${textY}" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="${fontSize}" font-weight="800" fill="#ffffff" letter-spacing="0.5">${safeGlyph}</text>
    </svg>`;
    const url = svgDataUrl(svg);
    monogramCache.set(seed, url);
    while (monogramCache.size > 400) monogramCache.delete(monogramCache.keys().next().value);
    return url;
  }

  function fallback(item) {
    const target = String(item?.target || '').trim();
    if (/^https?:\/\//i.test(target)) {
      return webBadgeDataUrl(target, item?.name);
    }
    const match = functionalIcons.get(String(item?.name || '').toLocaleLowerCase());
    if (match) return `${base}${match}.png`;
    if (/^(?:[a-z]:[\\/]|\\\\)/i.test(target) && !/\.(?:exe|lnk|url|msi|bat|cmd|ps1|com|scr|cpl|appref-ms)$/i.test(target)) {
      return `${base}folder.png`;
    }
    if (/\.(?:bat|cmd|ps1)$/i.test(target)) {
      return `${base}terminal.png`;
    }
    return appMonogramDataUrl(item?.name, target);
  }
  function widgetBatteryDataUrl({ level = 100, charging = false, supported = true, style = 'ring', dark = true } = {}) {
    const pct = supported ? Math.max(0, Math.min(100, Math.round(Number(level) || 0))) : 100;
    const r = 39;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const dash = +((circ * pct) / 100).toFixed(1);
    const tone = charging ? '#34d399' : pct <= 20 ? '#fb7185' : pct <= 45 ? '#fbbf24' : '#22c55e';
    const cardC1 = charging ? '#10b981' : pct <= 20 ? '#f43f5e' : '#16a34a';
    const cardC2 = charging ? '#047857' : pct <= 20 ? '#9f1239' : '#15803d';
    const isCard = style === 'card';
    const ringColor = isCard ? '#ffffff' : tone;
    const trackColor = isCard ? '#ffffff33' : (dark ? '#ffffff1a' : '#0f172a14');
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const sub = isCard ? '#ffffffcc' : (dark ? '#94a3b8' : '#475569');
    const bolt = charging ? `<path d="M66 34 L56 50 H64 L61 62 L73 46 H65 Z" fill="${isCard ? '#fef08a' : '#fbbf24'}"/>` : '';
    const textY = charging ? 79 : 69;
    const labelY = charging ? 94 : 88;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, cardC1, cardC2)}
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${trackColor}" stroke-width="10"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 64 64)"/>
      ${bolt}
      <text x="64" y="${textY}" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="${charging ? 24 : 28}" font-weight="800" fill="${ink}">${supported ? `${pct}%` : 'AC'}</text>
      <text x="64" y="${labelY}" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="12" font-weight="700" letter-spacing="1" fill="${sub}">${charging ? 'CHG' : 'BAT'}</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetVolumeDataUrl({ percent = 50, muted = false, style = 'ring', dark = true } = {}) {
    const pct = muted ? 0 : Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    const r = 39;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const dash = +((circ * pct) / 100).toFixed(1);
    const tone = muted ? '#94a3b8' : pct >= 85 ? '#f59e0b' : '#38bdf8';
    const cardC1 = muted ? '#64748b' : '#0ea5e9';
    const cardC2 = muted ? '#334155' : '#2563eb';
    const isCard = style === 'card';
    const ringColor = isCard ? '#ffffff' : tone;
    const trackColor = isCard ? '#ffffff33' : (dark ? '#ffffff1a' : '#0f172a14');
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const sub = isCard ? '#ffffffcc' : (dark ? '#94a3b8' : '#475569');
    const spk = muted
      ? `<path d="M49 48 H56 L66 40 V57 L56 49 H49 Z" fill="${ink}" opacity="0.65"/><line x1="71" y1="43" x2="80" y2="52" stroke="#fb7185" stroke-width="3.6" stroke-linecap="round"/><line x1="80" y1="43" x2="71" y2="52" stroke="#fb7185" stroke-width="3.6" stroke-linecap="round"/>`
      : `<path d="M49 47 H56 L65 40 V57 L56 50 H49 Z" fill="${ink}"/><path d="M70 43.5 A8.5 8.5 0 0 1 70 53.5" fill="none" stroke="${ringColor}" stroke-width="3.4" stroke-linecap="round"/><path d="M75.5 39.5 A14.5 14.5 0 0 1 75.5 57.5" fill="none" stroke="${ringColor}" stroke-width="3" stroke-linecap="round" opacity="${pct >= 45 ? 0.9 : 0.28}"/>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, cardC1, cardC2)}
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${trackColor}" stroke-width="10"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 64 64)"/>
      ${spk}
      <text x="64" y="80" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="21" font-weight="800" fill="${ink}">${muted ? '静音' : `${pct}%`}</text>
      <text x="64" y="94" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="11.5" font-weight="700" letter-spacing="0.8" fill="${sub}">VOL</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetDiskDataUrl({ percent = 0, freeGb = 0, drive = 'C:', style = 'ring', dark = true } = {}) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    const r = 39;
    const circ = +(2 * Math.PI * r).toFixed(1);
    const dash = +((circ * pct) / 100).toFixed(1);
    const tone = pct >= 90 ? '#fb7185' : pct >= 75 ? '#fbbf24' : '#818cf8';
    const cardC1 = pct >= 90 ? '#e11d48' : pct >= 75 ? '#d97706' : '#6366f1';
    const cardC2 = pct >= 90 ? '#881337' : pct >= 75 ? '#92400e' : '#4338ca';
    const isCard = style === 'card';
    const ringColor = isCard ? '#ffffff' : tone;
    const trackColor = isCard ? '#ffffff33' : (dark ? '#ffffff1a' : '#0f172a14');
    const ink = isCard ? '#ffffff' : (dark ? '#f8fafc' : '#0f172a');
    const sub = isCard ? '#ffffffcc' : (dark ? '#94a3b8' : '#475569');
    const cleanDrive = escapeSvgText(String(drive || 'C:').slice(0, 3));
    const freeLabel = freeGb >= 1000 ? `${(freeGb / 1024).toFixed(1)}T` : freeGb > 0 ? `${Math.round(freeGb)}G` : `${pct}%`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
      ${widgetSurfaceBg(style, dark, cardC1, cardC2)}
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${trackColor}" stroke-width="10"/>
      <circle cx="64" cy="64" r="${r}" fill="none" stroke="${ringColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${dash} ${circ}" transform="rotate(-90 64 64)"/>
      <text x="64" y="67" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="24" font-weight="800" fill="${ink}">${escapeSvgText(freeLabel)}</text>
      <text x="64" y="89" text-anchor="middle" font-family="Segoe UI,system-ui,sans-serif" font-size="15" font-weight="700" letter-spacing="0.5" fill="${sub}">${cleanDrive} 剩</text>
    </svg>`;
    return svgDataUrl(svg);
  }

  function widgetClockDataUrl({ now = new Date(), style = 'ring', dark = true } = {}) {
    if (style === 'card') {
      return dynamicClockDataUrl(now, false);
    }
    if (style === 'minimal') {
      const sec = now.getSeconds();
      const min = now.getMinutes() + sec / 60;
      const hr = (now.getHours() % 12) + min / 60;
      const hrDeg = (hr * 30).toFixed(1);
      const minDeg = (min * 6).toFixed(1);
      const secDeg = (sec * 6).toFixed(1);
      const ink = dark ? '#f8fafc' : '#0f172a';
      const ring = dark ? '#ffffff44' : '#0f172a33';
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
        ${widgetSurfaceBg('minimal', dark, '#1e293b', '#0f172a')}
        <circle cx="64" cy="64" r="44" fill="none" stroke="${ring}" stroke-width="3"/>
        <line x1="64" y1="64" x2="64" y2="39" stroke="${ink}" stroke-width="5.2" stroke-linecap="round" transform="rotate(${hrDeg} 64 64)"/>
        <line x1="64" y1="64" x2="64" y2="27" stroke="${ink}" stroke-width="3.6" stroke-linecap="round" transform="rotate(${minDeg} 64 64)"/>
        <line x1="64" y1="74" x2="64" y2="24" stroke="#f97316" stroke-width="2.2" stroke-linecap="round" transform="rotate(${secDeg} 64 64)"/>
        <circle cx="64" cy="64" r="4.2" fill="#f97316"/>
      </svg>`;
      return svgDataUrl(svg);
    }
    return dynamicClockDataUrl(now, dark);
  }

  window.dockIcons = {
    preferred, fallback, dynamicKindFor, dynamicCalendarDataUrl, dynamicClockDataUrl, dynamicMediaDiscDataUrl, dropShelfDataUrl, startMenuDataUrl,
    actionIconDataUrl, webBadgeDataUrl, removableDriveIconDataUrl, SYSTEM_ACTION_CATALOG,
    GROUP_COVER_CATALOG, groupCoverDataUrl,
    widgetCpuDataUrl, widgetRamDataUrl, widgetNetDataUrl, widgetWeatherDataUrl,
    widgetBatteryDataUrl, widgetVolumeDataUrl, widgetDiskDataUrl, widgetClockDataUrl,
    asset: (name) => `${base}${name}.png`,
    previewApps: ['apps', 'browser', 'files', 'terminal', 'music', 'notes', 'calendar', 'downloads', 'calculator', 'photos', 'mail', 'maps', 'clock', 'reminders', 'settings']
      .map((id, index) => ({ id, name: ['全部应用', '浏览器', '文件', '终端', '音乐', '便签', '日历', '下载', '计算器', '照片', '邮件', '地图', '时钟', '提醒事项', '设置'][index], target: `preview:${id}`, icon: null, source: '外观预览' })),
  };
})();
