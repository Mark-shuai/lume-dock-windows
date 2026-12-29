(() => {
  const SETTINGS_KEY = 'lume-dock-settings-v1';
  let settings = {};
  let gameMode = false;
  let mediaState = { available: false, active: false, title: '', artist: '', status: 'Idle' };

  function readSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch { return {}; }
  }

  function getLocale() {
    if (settings.language === 'en-US') return 'en-US';
    if (settings.language === 'system') return /^en/i.test(navigator.language || '') ? 'en-US' : 'zh-CN';
    return 'zh-CN';
  }

  function applyAppearance() {
    const pref = settings.theme || 'dark';
    const isLight = pref === 'light' || (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
    document.documentElement.dataset.glassStyle = ['classic', 'acrylic', 'liquid'].includes(settings.glassStyle) ? settings.glassStyle : 'classic';
    document.documentElement.dataset.topbarStyle = settings.topBarStyle === 'floating' ? 'floating' : 'classic';
    document.documentElement.dataset.topbarTransparent = settings.topBarTransparent === true ? 'on' : 'off';
    document.documentElement.dataset.presentationMode = settings.presentationMode === true ? 'on' : 'off';
    if (settings.accentColor) document.documentElement.style.setProperty('--accent', settings.accentColor);
    const notifBtn = document.getElementById('tbNotifBtn');
    if (notifBtn) {
      notifBtn.hidden = settings.glassNotifications !== true;
      notifBtn.title = getLocale() === 'en-US' ? 'Glass Notifications' : '打开玻璃通知中心';
    }
    const presentBtn = document.getElementById('tbPresentBtn');
    if (presentBtn) {
      presentBtn.setAttribute('aria-pressed', String(settings.presentationMode === true));
      presentBtn.title = getLocale() === 'en-US'
        ? (settings.presentationMode ? 'Presentation Shield ON (click to disable)' : 'Presentation / Recording Shield')
        : (settings.presentationMode ? '演示护盾已开启（点击恢复）' : '纯净录屏 / 演示护盾模式');
    }
    const taskBtn = document.getElementById('tbTaskViewBtn');
    if (taskBtn) taskBtn.textContent = getLocale() === 'en-US' ? 'Desktops' : '多桌面';
  }

  function updateClock() {
    const el = document.getElementById('tbClockBtn');
    if (!el) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const isEn = getLocale() === 'en-US';
    const datePart = isEn
      ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', weekday: 'short' }).format(now)
      : `${now.getMonth() + 1}/${now.getDate()} 周${'日一二三四五六'[now.getDay()]}`;
    el.textContent = `${datePart} ${hh}:${mm}`;
  }

  function renderMedia() {
    const chip = document.getElementById('tbMediaChip');
    const playBtn = document.getElementById('tbMediaPlay');
    const titleEl = document.getElementById('tbMediaTitle');
    if (!chip) return;
    const active = Boolean(mediaState?.active && !settings.presentationMode);
    chip.hidden = !active;
    if (!active) return;
    if (playBtn) playBtn.textContent = mediaState.status === 'Playing' ? '❚❚' : '▶';
    if (titleEl) titleEl.textContent = [mediaState.title, mediaState.artist].filter(Boolean).join(' · ') || 'Now Playing';
  }

  async function pollActiveApp() {
    if (gameMode || document.hidden || !window.dockAPI?.listWindows) return;
    const label = document.getElementById('tbActiveApp');
    if (!label) return;
    try {
      const res = await window.dockAPI.listWindows();
      const wins = Array.isArray(res?.windows) ? res.windows : [];
      const active = wins.find(w => w && w.active) || null;
      label.textContent = active?.appName || active?.exeName || (getLocale() === 'en-US' ? 'Desktop' : '桌面');
    } catch {}
  }

  async function pollPerf() {
    const btn = document.getElementById('tbSysMonBtn');
    if (!btn) return;
    if (!settings.showSystemMonitor) { btn.hidden = true; return; }
    if (gameMode || document.hidden || !window.dockAPI?.getSystemMonitor) return;
    try {
      const snap = await window.dockAPI.getSystemMonitor();
      if (snap?.supported) {
        btn.hidden = false;
        btn.textContent = `CPU ${Math.round(Number(snap.cpuPercent) || 0)}% · MEM ${Math.round(Number(snap.memPercent) || 0)}%`;
      }
    } catch {}
  }

  function refreshAll() {
    settings = readSettings();
    applyAppearance();
    updateClock();
    renderMedia();
    void pollPerf();
  }

  document.getElementById('tbWinXBtn')?.addEventListener('click', () => void window.dockAPI?.openWinXMenu?.());
  document.getElementById('tbTaskViewBtn')?.addEventListener('click', () => void window.dockAPI?.openTaskView?.());
  document.getElementById('tbPrevDesktopBtn')?.addEventListener('click', () => void window.dockAPI?.switchVirtualDesktop?.(-1));
  document.getElementById('tbNextDesktopBtn')?.addEventListener('click', () => void window.dockAPI?.switchVirtualDesktop?.(1));
  document.getElementById('tbClockBtn')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:dateandtime'));
  document.getElementById('tbSysMonBtn')?.addEventListener('click', () => void window.dockAPI?.openTaskManager?.());
  document.getElementById('tbNotifBtn')?.addEventListener('click', () => void window.dockAPI?.toggleNotificationsDrawer?.());
  document.getElementById('tbSettingsBtn')?.addEventListener('click', () => void window.dockAPI?.openSettings?.());
  document.getElementById('tbMediaPrev')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('previous'));
  document.getElementById('tbMediaPlay')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('play-pause'));
  document.getElementById('tbMediaNext')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('next'));
  document.getElementById('tbPresentBtn')?.addEventListener('click', () => {
    const next = !settings.presentationMode;
    settings = { ...readSettings(), presentationMode: next };
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
    applyAppearance();
    renderMedia();
    void window.dockAPI?.notifySharedStateSync?.({ settingsJson: JSON.stringify(settings) });
  });

  refreshAll();
  void pollActiveApp();
  setInterval(() => { if (!gameMode && !document.hidden) updateClock(); }, 10_000);
  setInterval(() => void pollActiveApp(), 2500);
  setInterval(() => void pollPerf(), 2800);

  window.addEventListener('storage', (ev) => {
    if (ev.key === SETTINGS_KEY) refreshAll();
  });
  window.dockAPI?.onSharedStateSync?.(() => refreshAll());
  window.dockAPI?.onGameModeChanged?.((active) => { gameMode = Boolean(active); });
  window.dockAPI?.onMediaStateChanged?.((st) => {
    if (st && typeof st === 'object') {
      mediaState = st;
      renderMedia();
    }
  });
  window.topbarReady = Promise.resolve();
})();
