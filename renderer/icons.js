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

  function dynamicKindFor(item) {
    if (!item || typeof item !== 'object') return null;
    if (item.dynamicKind === 'clock' || item.dynamicKind === 'calendar' || item.dynamicKind === 'media-disc') return item.dynamicKind;
    if (item.id === 'calendar' || item.target === 'ms-calendar:') return 'calendar';
    if (item.id === 'dynamic-clock' || item.target === 'ms-clock:') return 'clock';
    if (item.id === 'dynamic-media-disc' || item.target === 'lume:media-disc') return 'media-disc';
    return null;
  }

  function preferred(item) {
    const custom = window.customIconStore?.get(item);
    if (custom) return custom;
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
    return null;
  }
  function fallback(item) {
    const match = functionalIcons.get(String(item.name || '').toLocaleLowerCase());
    return `${base}${match || 'generic'}.png`;
  }
  window.dockIcons = {
    preferred, fallback, dynamicKindFor, dynamicCalendarDataUrl, dynamicClockDataUrl, dynamicMediaDiscDataUrl,
    asset: (name) => `${base}${name}.png`,
    previewApps: ['apps', 'browser', 'files', 'terminal', 'music', 'notes', 'calendar', 'downloads', 'calculator', 'photos', 'mail', 'maps', 'clock', 'reminders', 'settings']
      .map((id, index) => ({ id, name: ['全部应用', '浏览器', '文件', '终端', '音乐', '便签', '日历', '下载', '计算器', '照片', '邮件', '地图', '时钟', '提醒事项', '设置'][index], target: `preview:${id}`, icon: null, source: '外观预览' })),
  };
})();
