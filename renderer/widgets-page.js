(() => {
  const SETTINGS_KEY = 'lume-dock-settings-v1';
  const NOTES_KEY = 'lume-dock-quick-notes-v1';
  const WEATHER_KEY = 'lume-dock-weather-cache-v1';
  const POMO_KEY = window.lumeDesktopWidgets?.POMO_SYNC_KEY || 'lume-dock-pomo-state-v1';
  const layerEl = document.getElementById('desktopWidgetsLayer');
  if (!layerEl || !window.lumeDesktopWidgets?.createDesktopWidgetsController) return;

  let settings = {};
  let lastRawSettings = '';
  let lastRelevantSig = '';
  let mediaState = { available: false, active: false, title: '', artist: '', status: 'Idle', positionMs: 0, durationMs: 0, sampledAtMs: 0 };
  let activeLrcEntries = [];
  let lastLrcTrackKey = '';
  let lastPerfSnap = null;
  let gameMode = false;
  let energySaver = false;
  let pomoRunning = false;
  let clockTimer = null;
  let perfTimer = null;
  let fastTimer = null;
  let batteryTimer = null;
  let perfPending = false;

  function readSettings() {
    try {
      const rawStr = localStorage.getItem(SETTINGS_KEY) || '';
      if (rawStr === lastRawSettings && Object.keys(settings).length) return settings;
      lastRawSettings = rawStr;
      const raw = JSON.parse(rawStr || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch { return {}; }
  }

  function widgetsRelevantSig(s) {
    return [
      s.theme || 'dark',
      s.accentColor || '',
      s.language || '',
      s.weatherUnit || 'c',
      s.weatherCity || '',
      s.presentationMode === true ? 1 : 0,
      s.desktopWidgets === true ? 1 : 0,
      s.desktopWidgetsLocked === true ? 1 : 0,
      s.desktopWidgetSkin || 'glass',
      s.desktopWidgetScale ?? 100,
      s.desktopWidgetOpacity ?? 85,
      s.desktopWidgetClock !== false ? 1 : 0,
      s.desktopWidgetNotes !== false ? 1 : 0,
      s.desktopWidgetPerf !== false ? 1 : 0,
      s.desktopWidgetWeather === true ? 1 : 0,
      s.desktopWidgetCalendar === true ? 1 : 0,
      s.desktopWidgetMedia === true ? 1 : 0,
      s.desktopWidgetPomo === true ? 1 : 0,
      s.onlineLyricsEnabled === true ? 1 : 0,
      s.localLyricsDir || '',
    ].join('|');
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
      const nextRun = !p.running;
      pomoRunning = nextRun;
      writePomo({ durationSec: p.durationSec, remainingSec: rem, running: nextRun });
      ctrl.renderPomo();
      syncFastWidgetTimer();
    },
    onPomoReset: () => {
      const p = readPomo();
      pomoRunning = false;
      writePomo({ durationSec: p.durationSec, remainingSec: p.durationSec, running: false });
      ctrl.renderPomo();
      syncFastWidgetTimer();
    },
    isDedicatedWindow: true,
    onHitRectsChanged: () => {
      const dpr = window.__TAURI__ ? (window.devicePixelRatio || 1) : 1;
      void window.dockAPI?.setWidgetsHitRects?.(ctrl.collectHitRects(dpr));
    },
  });
  window.desktopWidgetsCtrl = ctrl;

  function syncPerfTimer() {
    clearInterval(perfTimer);
    perfTimer = null;
    if (!settings.desktopWidgets || settings.desktopWidgetPerf === false) return;
    perfTimer = setInterval(() => void pollPerf(), energySaver ? 5000 : 2200);
  }

  function syncFastWidgetTimer() {
    const needPomo = Boolean(settings.desktopWidgets && settings.desktopWidgetPomo && pomoRunning);
    const needMedia = Boolean(settings.desktopWidgets && settings.desktopWidgetMedia && mediaState?.active && mediaState.status === 'Playing');
    const need = !gameMode && !document.hidden && (needPomo || needMedia);
    if (!need) {
      if (fastTimer) { clearInterval(fastTimer); fastTimer = null; }
      return;
    }
    if (fastTimer) return;
    fastTimer = setInterval(() => {
      if (gameMode || document.hidden || !settings.desktopWidgets) { syncFastWidgetTimer(); return; }
      if (settings.desktopWidgetPomo && pomoRunning) {
        const snap = readPomo();
        pomoRunning = Boolean(snap.running);
        ctrl.renderPomo(snap);
      }
      if (settings.desktopWidgetMedia && mediaState?.active && mediaState.status === 'Playing') {
        ctrl.renderMedia();
      }
      if (!pomoRunning && !(settings.desktopWidgetMedia && mediaState?.active && mediaState.status === 'Playing')) {
        syncFastWidgetTimer();
      }
    }, 500);
  }

  async function checkEnergySaver() {
    if (!window.dockAPI?.getBattery) return;
    try {
      const bat = await window.dockAPI.getBattery();
      const nextSaver = Boolean(bat?.energySaver);
      if (nextSaver !== energySaver) {
        energySaver = nextSaver;
        syncPerfTimer();
      }
    } catch {}
  }

  function refreshAll({ force = false } = {}) {
    const prevOnline = Boolean(settings.onlineLyricsEnabled);
    const prevDir = settings.localLyricsDir || '';
    const next = readSettings();
    const sig = widgetsRelevantSig(next);
    if (!force && sig === lastRelevantSig) return;
    settings = next;
    lastRelevantSig = sig;
    pomoRunning = Boolean(readPomo().running);
    applyTheme();
    document.documentElement.dataset.presentationMode = settings.presentationMode === true ? 'on' : 'off';
    layerEl.hidden = !settings.desktopWidgets;
    updateClock();
    ctrl.reloadLayout();
    ctrl.render(settings);
    const notesCard = document.getElementById('dwidgetNotesCard');
    if (notesCard && settings.presentationMode === true) notesCard.hidden = true;
    syncPerfTimer();
    syncFastWidgetTimer();
    if ((prevOnline !== Boolean(settings.onlineLyricsEnabled) || prevDir !== (settings.localLyricsDir || '')) && mediaState?.active) {
      lastLrcTrackKey = '';
      void syncLyricsForMedia().then(() => ctrl.renderMedia());
    }
  }

  async function pollPerf() {
    if (gameMode || document.hidden || perfPending || !settings.desktopWidgets || settings.desktopWidgetPerf === false || !window.dockAPI?.getSystemMonitor) return;
    perfPending = true;
    try {
      const snap = await window.dockAPI.getSystemMonitor().catch(() => null);
      if (snap?.supported) {
        lastPerfSnap = snap;
        ctrl.renderPerf(snap);
      }
    } finally {
      perfPending = false;
    }
  }

  refreshAll({ force: true });
  void pollPerf();
  void checkEnergySaver();
  clockTimer = setInterval(() => { if (!gameMode && !document.hidden) updateClock(); }, 10_000);
  batteryTimer = setInterval(() => void checkEnergySaver(), 60_000);

  window.addEventListener('storage', (ev) => {
    if (ev.key === SETTINGS_KEY) refreshAll();
    else if (ev.key === NOTES_KEY) ctrl.renderNotes();
    else if (ev.key === WEATHER_KEY) ctrl.renderWeather();
    else if (ev.key === POMO_KEY) {
      const snap = readPomo();
      pomoRunning = Boolean(snap.running);
      ctrl.renderPomo(snap);
      syncFastWidgetTimer();
    }
    else if (ev.key === ctrl.WIDGET_LAYOUT_KEY) { ctrl.reloadLayout(); ctrl.render(settings); }
  });
  document.addEventListener('visibilitychange', () => syncFastWidgetTimer());
  window.addEventListener('resize', () => ctrl.render(settings));
  window.dockAPI?.onSharedStateSync?.(() => refreshAll());
  window.dockAPI?.onGameModeChanged?.((active) => { gameMode = Boolean(active); syncFastWidgetTimer(); });
  window.dockAPI?.onMediaStateChanged?.((st) => {
    if (st && typeof st === 'object') {
      mediaState = st;
      void syncLyricsForMedia().then(() => ctrl.renderMedia());
      ctrl.renderMedia();
      syncFastWidgetTimer();
    }
  });
  window.addEventListener('beforeunload', () => {
    clearInterval(clockTimer);
    clearInterval(perfTimer);
    clearInterval(fastTimer);
    clearInterval(batteryTimer);
  });
  window.widgetsReady = Promise.resolve();
})();
