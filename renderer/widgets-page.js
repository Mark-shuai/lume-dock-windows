(() => {
  const SETTINGS_KEY = 'lume-dock-settings-v1';
  const NOTES_KEY = 'lume-dock-quick-notes-v1';
  const WEATHER_KEY = 'lume-dock-weather-cache-v1';
  const POMO_KEY = window.lumeDesktopWidgets?.POMO_SYNC_KEY || 'lume-dock-pomo-state-v1';
  const layerEl = document.getElementById('desktopWidgetsLayer');
  if (!layerEl || !window.lumeDesktopWidgets?.createDesktopWidgetsController) return;

  let settings = {};
  let mediaState = { available: false, active: false, title: '', artist: '', status: 'Idle', positionMs: 0, durationMs: 0, sampledAtMs: 0 };
  let activeLrcEntries = [];
  let lastLrcTrackKey = '';
  let lastPerfSnap = null;
  let gameMode = false;

  function readSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch { return {}; }
  }
  function readNotes() {
    try {
      const raw = JSON.parse(localStorage.getItem(NOTES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(n => n && typeof n.text === 'string' && n.text.trim()) : [];
    } catch { return []; }
  }
  function saveNotes(list) {
    try { localStorage.setItem(NOTES_KEY, JSON.stringify((list || []).slice(0, 50))); } catch {}
  }
  function readWeather() {
    try {
      const raw = JSON.parse(localStorage.getItem(WEATHER_KEY) || 'null');
      return raw && raw.ok ? raw : null;
    } catch { return null; }
  }
  function readPomo() {
    try {
      const raw = JSON.parse(localStorage.getItem(POMO_KEY) || 'null');
      if (raw && typeof raw === 'object') {
        const dur = Math.max(60, Number(raw.durationSec) || 1500);
        let rem = Math.max(0, Number(raw.remainingSec) || dur);
        if (raw.running && Number(raw.updatedAt) > 0) {
          rem = Math.max(0, rem - Math.floor((Date.now() - Number(raw.updatedAt)) / 1000));
        }
        return { durationSec: dur, remainingSec: rem, running: Boolean(raw.running && rem > 0) };
      }
    } catch {}
    return { durationSec: 1500, remainingSec: 1500, running: false };
  }
  function writePomo(next) {
    try { localStorage.setItem(POMO_KEY, JSON.stringify({ ...next, updatedAt: Date.now() })); } catch {}
  }
  function getLocale() {
    if (settings.language === 'en-US') return 'en-US';
    if (settings.language === 'system') return /^en/i.test(navigator.language || '') ? 'en-US' : 'zh-CN';
    return 'zh-CN';
  }
  function formatTemp(c) {
    const num = Number(c);
    if (!Number.isFinite(num)) return '--°';
    return settings.weatherUnit === 'f' ? `${Math.round(num * 9 / 5 + 32)}°F` : `${Math.round(num)}°C`;
  }
  function applyTheme() {
    const pref = settings.theme || 'dark';
    const isLight = pref === 'light' || (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    if (settings.accentColor) document.documentElement.style.setProperty('--accent', settings.accentColor);
  }
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const isEn = getLocale() === 'en-US';
    const wd = isEn
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][now.getDay()]
      : `周${'日一二三四五六'[now.getDay()]}`;
    const tEl = document.getElementById('dwidgetClockTime');
    const dEl = document.getElementById('dwidgetClockDate');
    if (tEl) tEl.textContent = `${hh}:${mm}`;
    if (dEl) dEl.textContent = `${now.getMonth() + 1}/${now.getDate()} ${wd}`;
  }
  function currentLyricLine() {
    if (!mediaState?.active || !activeLrcEntries.length || !window.lumeLrcSync) return '';
    const pos = window.lumeLrcSync.estimatePositionMs(mediaState);
    return window.lumeLrcSync.findActiveLine(activeLrcEntries, pos).current || '';
  }
  async function syncLyricsForMedia() {
    if (!mediaState?.active || !window.lumeLrcSync) { activeLrcEntries = []; lastLrcTrackKey = ''; return; }
    const key = window.lumeLrcSync.trackCacheKey(mediaState.title, mediaState.artist);
    if (key === lastLrcTrackKey) return;
    lastLrcTrackKey = key;
    const cached = window.lumeLrcSync.readCachedLyrics(mediaState.title, mediaState.artist);
    if (cached) {
      activeLrcEntries = window.lumeLrcSync.parseLrc(cached.syncedLyrics || '');
      return;
    }
    if (!window.dockAPI?.fetchSyncedLyrics || (!settings.localLyricsDir && !settings.onlineLyricsEnabled)) {
      activeLrcEntries = [];
      return;
    }
    const durSec = mediaState.durationMs > 0 ? Math.round(mediaState.durationMs / 1000) : null;
    const res = await window.dockAPI.fetchSyncedLyrics(mediaState.title, mediaState.artist, durSec, settings.localLyricsDir || '', Boolean(settings.onlineLyricsEnabled)).catch(() => null);
    if (res?.ok) {
      window.lumeLrcSync.writeCachedLyrics(mediaState.title, mediaState.artist, res);
      if (lastLrcTrackKey === key) activeLrcEntries = window.lumeLrcSync.parseLrc(res.syncedLyrics || '');
    } else {
      activeLrcEntries = [];
    }
  }

  const ctrl = window.lumeDesktopWidgets.createDesktopWidgetsController({
    layerEl,
    getSettings: () => settings,
    getLocale,
    readNotes,
    saveNotes,
    getCachedWeather: readWeather,
    formatTemp,
    getPerfSnap: () => lastPerfSnap,
    getMediaState: () => ({
      ...mediaState,
      positionMs: window.lumeLrcSync ? window.lumeLrcSync.estimatePositionMs(mediaState) : (mediaState.positionMs || 0),
    }),
    getSyncedLyricLine: currentLyricLine,
    onMediaControl: (action) => void window.dockAPI?.controlMedia?.(action),
    getPomoState: readPomo,
    onPomoToggle: () => {
      const p = readPomo();
      const rem = p.remainingSec <= 0 ? p.durationSec : p.remainingSec;
      writePomo({ durationSec: p.durationSec, remainingSec: rem, running: !p.running });
      ctrl.renderPomo();
    },
    onPomoReset: () => {
      const p = readPomo();
      writePomo({ durationSec: p.durationSec, remainingSec: p.durationSec, running: false });
      ctrl.renderPomo();
    },
    isDedicatedWindow: true,
    onHitRectsChanged: () => {
      const dpr = window.__TAURI__ ? (window.devicePixelRatio || 1) : 1;
      void window.dockAPI?.setWidgetsHitRects?.(ctrl.collectHitRects(dpr));
    },
  });
  window.desktopWidgetsCtrl = ctrl;

  function refreshAll() {
    const prevOnline = Boolean(settings.onlineLyricsEnabled);
    const prevDir = settings.localLyricsDir || '';
    settings = readSettings();
    applyTheme();
    document.documentElement.dataset.presentationMode = settings.presentationMode === true ? 'on' : 'off';
    layerEl.hidden = !settings.desktopWidgets;
    updateClock();
    ctrl.reloadLayout();
    ctrl.render(settings);
    const notesCard = document.getElementById('dwidgetNotesCard');
    if (notesCard && settings.presentationMode === true) notesCard.hidden = true;
    if ((prevOnline !== Boolean(settings.onlineLyricsEnabled) || prevDir !== (settings.localLyricsDir || '')) && mediaState?.active) {
      lastLrcTrackKey = '';
      void syncLyricsForMedia().then(() => ctrl.renderMedia());
    }
  }

  async function pollPerf() {
    if (gameMode || document.hidden || !settings.desktopWidgets || settings.desktopWidgetPerf === false || !window.dockAPI?.getSystemMonitor) return;
    const snap = await window.dockAPI.getSystemMonitor().catch(() => null);
    if (snap?.supported) {
      lastPerfSnap = snap;
      ctrl.renderPerf(snap);
    }
  }

  refreshAll();
  void pollPerf();
  setInterval(() => { if (!gameMode && !document.hidden) updateClock(); }, 10_000);
  setInterval(() => void pollPerf(), 2200);
  setInterval(() => {
    if (gameMode || document.hidden || !settings.desktopWidgets) return;
    if (settings.desktopWidgetPomo) ctrl.renderPomo();
    if (settings.desktopWidgetMedia && mediaState?.active) ctrl.renderMedia();
  }, 500);

  window.addEventListener('storage', (ev) => {
    if (ev.key === SETTINGS_KEY) refreshAll();
    else if (ev.key === NOTES_KEY) ctrl.renderNotes();
    else if (ev.key === WEATHER_KEY) ctrl.renderWeather();
    else if (ev.key === POMO_KEY) ctrl.renderPomo();
    else if (ev.key === ctrl.WIDGET_LAYOUT_KEY) { ctrl.reloadLayout(); ctrl.render(settings); }
  });
  window.addEventListener('resize', () => ctrl.render(settings));
  window.dockAPI?.onSharedStateSync?.(() => refreshAll());
  window.dockAPI?.onGameModeChanged?.((active) => { gameMode = Boolean(active); });
  window.dockAPI?.onMediaStateChanged?.((st) => {
    if (st && typeof st === 'object') {
      mediaState = st;
      void syncLyricsForMedia().then(() => ctrl.renderMedia());
      ctrl.renderMedia();
    }
  });
  window.widgetsReady = Promise.resolve();
})();
