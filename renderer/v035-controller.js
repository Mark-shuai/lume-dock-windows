(function initV035Controller(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeV035Controller = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PROVIDER_LABELS = Object.freeze({
    media: { zh: '媒体 SMTC', en: 'Media SMTC' },
    sysmon: { zh: '性能监控', en: 'SysMon' },
    battery: { zh: '电池电量', en: 'Battery' },
    notifications: { zh: '玻璃通知', en: 'Notifications' },
    otp: { zh: '验证码识别', en: 'OTP Capture' },
    clipboard: { zh: '剪贴板事件', en: 'Clipboard' },
    downloads: { zh: '下载监听', en: 'Downloads' },
    'wallpaper-accent': { zh: '壁纸取色', en: 'Wallpaper' },
    'drop-notch': { zh: '顶部拖放岛', en: 'Drop Notch' },
    'alt-tab': { zh: '玻璃 Alt+Tab', en: 'Alt+Tab' },
  });

  /**
   * Computes exact Zebar-style On-Demand Provider subscription demand from current user settings.
   * Any disabled feature reports `false` so Rust skips sampling with zero idle CPU wakeups.
   */
  function computeProviderDemand(settings = {}) {
    const s = settings && typeof settings === 'object' ? settings : {};
    const island = s.dynamicIsland !== false && s.presentationMode !== true;
    const needMedia = Boolean(
      s.mediaBar
      || s.topBar
      || island
      || s.floatingLyrics
      || (s.desktopWidgets && s.desktopWidgetMedia),
    );
    const needSysMon = Boolean(
      s.topBar
      || s.dockWidgetCpu
      || s.dockWidgetRam
      || s.dockWidgetNet
      || s.dockWidgetDisk
      || (s.desktopWidgets && s.desktopWidgetPerf),
    );
    const needBattery = Boolean(s.topBar || s.dockWidgetBattery);
    return {
      media: needMedia,
      sysMon: needSysMon,
      battery: needBattery,
      notifications: s.glassNotifications === true,
      otp: Boolean(island && s.otpCapture !== false),
      clipboard: Boolean(s.clipboardHistory === true || (island && s.screenshotFlyin !== false)),
      downloads: Boolean(island && s.downloadFlyin !== false),
      wallpaperAccent: s.autoWallpaperAccent === true,
      dropNotch: Boolean(island && s.dropNotch !== false),
      altTab: s.glassAltTab === true,
    };
  }

  /**
   * Derives a calm, low-saturation RGB triplet string (`"r, g, b"`) from `#RRGGBB`
   * matching Rust `derive_wallpaper_surface_tint`, so cross-window preference sync
   * tints glass surfaces gently without neon oversaturation.
   */
  function deriveGlassTintRgb(hex) {
    const m = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || '').trim());
    if (!m) return '';
    const r = parseInt(m[1], 16) / 255;
    const g = parseInt(m[2], 16) / 255;
    const b = parseInt(m[3], 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (d > 1e-6) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    const calmS = Math.min(0.52, Math.max(0.24, s * 0.58));
    const calmL = 0.50;
    const c = (1 - Math.abs(2 * calmL - 1)) * calmS;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const mv = calmL - c / 2;
    let rr = 0; let gg = 0; let bb = 0;
    if (h < 60) { rr = c; gg = x; }
    else if (h < 120) { rr = x; gg = c; }
    else if (h < 180) { gg = c; bb = x; }
    else if (h < 240) { gg = x; bb = c; }
    else if (h < 300) { rr = x; bb = c; }
    else { rr = c; bb = x; }
    return `${Math.round((rr + mv) * 255)}, ${Math.round((gg + mv) * 255)}, ${Math.round((bb + mv) * 255)}`;
  }

  /**
   * Self-contained UI controller for v0.35.0 features:
   *  1. Safe Trial Mode (`--try`) banner + Crash Watchdog taskbar restore indicator
   *  2. Real-time Dynamic Wallpaper Accent & adaptive glass surface tint
   *  3. Zebar-style On-Demand Reactive Provider demand sync & live status strip
   */
  function createV035Controller(deps = {}) {
    const getSettings = deps.getSettings || (() => ({}));
    const applyWallpaperAccent = deps.applyWallpaperAccent || (() => {});
    const isEn = deps.isEn || (() => false);
    const showToast = deps.showToast || (() => {});
    const isSettingsWindow = Boolean(deps.isSettingsWindow);
    const isTopBarWindow = Boolean(deps.isTopBarWindow);
    const isMirrorDock = Boolean(deps.isMirrorDock);

    let lastDemandSig = '';
    let runtimeFlags = { tryMode: false, watchdogActive: false, pid: 0 };
    let lastProviderSnap = null;

    function applyAdaptiveWallpaperTint({ enabled, accent, surfaceTint } = {}) {
      const rootEl = document.documentElement;
      if (!rootEl) return;
      if (!enabled) {
        delete rootEl.dataset.wallpaperTint;
        rootEl.style.removeProperty('--wallpaper-tint-rgb');
        return;
      }
      const rgb = (typeof surfaceTint === 'string' && /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/.test(surfaceTint.trim()))
        ? surfaceTint.trim()
        : deriveGlassTintRgb(accent || getSettings().accentColor || '#0A84FF');
      if (rgb) {
        rootEl.dataset.wallpaperTint = '1';
        rootEl.style.setProperty('--wallpaper-tint-rgb', rgb);
      }
    }

    function renderRuntimeFlags() {
      const en = isEn();
      const banner = document.querySelector('#tryModeBanner');
      if (banner) {
        banner.hidden = !runtimeFlags.tryMode;
        const txt = banner.querySelector('#tryModeBannerText');
        const btn = banner.querySelector('#tryModeQuitBtn');
        if (txt) {
          txt.textContent = en
            ? 'Safe Trial Mode (--try) · Exits cleanly and restores all Windows settings'
            : '安全试玩模式（--try）· 不写入系统自启，退出自动还原全部任务栏设置';
        }
        if (btn) {
          btn.textContent = en ? 'Exit & Restore' : '退出并还原';
        }
      }
      const wdBadge = document.querySelector('#watchdogStatusBadge');
      const wdHint = document.querySelector('#watchdogStatusHint');
      if (wdBadge) {
        wdBadge.dataset.state = runtimeFlags.watchdogActive ? 'active' : 'standby';
        wdBadge.textContent = runtimeFlags.watchdogActive
          ? (en ? 'Watchdog Armed' : '看门狗守护中')
          : (en ? 'Auto-Arm Ready' : '按需自动守护');
      }
      if (wdHint) {
        wdHint.textContent = runtimeFlags.tryMode
          ? (en
              ? 'Safe Trial Mode active: taskbar and work area are protected by an out-of-process crash watchdog; startup/registry writes are blocked.'
              : '当前为安全试玩模式（--try）：已启动独立看门狗守护任务栏，且不会写入开机自启或右键菜单。')
          : (en
              ? 'Out-of-process crash watchdog automatically arms whenever taskbar hide/styling or top bar is active — even Task Manager force-kills restore the native taskbar.'
              : '开启任务栏联动隐藏/透明或顶部状态栏时自动启动独立守护进程，即使异常崩溃或被任务管理器强杀，也能毫秒级自动还原 Windows 原生任务栏。');
      }
    }

    function renderProviderStrip(snap) {
      if (snap) lastProviderSnap = snap;
      const s = lastProviderSnap;
      const summary = document.querySelector('#providerStatusSummary');
      const strip = document.querySelector('#providerStatusStrip');
      const en = isEn();
      if (!s || !Array.isArray(s.providers)) {
        if (summary) {
          const demand = computeProviderDemand(getSettings());
          const activeCount = Object.values(demand).filter(Boolean).length;
          summary.textContent = en
            ? `${activeCount} / ${Object.keys(demand).length} on-demand providers active (idle modules consume 0% CPU)`
            : `${activeCount} / ${Object.keys(demand).length} 个按需数据引擎运行中（未开启模块零轮询、0% 待机开销）`;
        }
        return;
      }
      if (summary) {
        summary.textContent = en
          ? `${s.activeCount} / ${s.totalCount} on-demand providers active · idle modules run zero timers`
          : `${s.activeCount} / ${s.totalCount} 个按需数据引擎运行中 · 未订阅模块零采样零唤醒`;
      }
      if (!strip) return;
      strip.replaceChildren();
      for (const p of s.providers) {
        const chip = document.createElement('span');
        chip.className = `provider-chip${p.active ? ' is-active' : ''}`;
        const label = PROVIDER_LABELS[p.id]?.[en ? 'en' : 'zh'] || p.id;
        const modeTag = p.mode === 'event' ? (en ? 'Event' : '事件') : (en ? 'On-Demand' : '按需');
        chip.textContent = p.active
          ? `${label} · ${modeTag}${p.samples > 0 ? ` (${p.samples})` : ''}`
          : `${label} · ${en ? 'Off' : '休眠'}`;
        strip.appendChild(chip);
      }
    }

    async function syncProviderDemand({ force = false } = {}) {
      const demand = computeProviderDemand(getSettings());
      const sig = JSON.stringify(demand);
      if (!force && sig === lastDemandSig) return lastProviderSnap;
      lastDemandSig = sig;
      if (typeof window.dockAPI?.syncProviderDemand === 'function') {
        const snap = await window.dockAPI.syncProviderDemand(demand).catch(() => null);
        if (snap) renderProviderStrip(snap);
        return snap;
      }
      renderProviderStrip(null);
      return null;
    }

    async function refreshRuntimeFlags() {
      let urlTry = false;
      try {
        urlTry = new URLSearchParams(window.location.search).get('try') === '1';
      } catch {}
      if (typeof window.dockAPI?.getRuntimeFlags === 'function') {
        const res = await window.dockAPI.getRuntimeFlags().catch(() => null);
        if (res && typeof res === 'object') {
          runtimeFlags = {
            tryMode: Boolean(res.tryMode || urlTry),
            watchdogActive: Boolean(res.watchdogActive),
            pid: Number(res.pid) || 0,
          };
        }
      } else if (urlTry) {
        runtimeFlags = { tryMode: true, watchdogActive: true, pid: 0 };
      }
      if (runtimeFlags.tryMode) {
        window.__lumeTryMode = true;
      }
      renderRuntimeFlags();
      return runtimeFlags;
    }

    async function refreshProviderStatus() {
      if (typeof window.dockAPI?.getProviderStatus === 'function') {
        const snap = await window.dockAPI.getProviderStatus().catch(() => null);
        if (snap) renderProviderStrip(snap);
        return snap;
      }
      renderProviderStrip(null);
      return null;
    }

    // Bind static controls
    document.querySelector('#tryModeQuitBtn')?.addEventListener('click', () => {
      if (window.dockAPI?.quit) {
        void window.dockAPI.quit();
      } else {
        showToast(isEn() ? 'Safe Trial exited & restored' : '已退出安全试玩并还原全部设置');
      }
    });
    document.querySelector('#refreshProvidersBtn')?.addEventListener('click', async () => {
      await syncProviderDemand({ force: true });
      await refreshRuntimeFlags();
      showToast(isEn() ? 'Provider telemetry refreshed' : '已刷新按需引擎与看门狗状态');
    });

    // Subscribe to real-time wallpaper accent pushes from Rust WM_SETTINGCHANGE watcher
    if (!isMirrorDock) {
      window.dockAPI?.onWallpaperAccentChanged?.((res) => {
        if (!res?.ok || !res.accent) return;
        const s = getSettings();
        if (s.autoWallpaperAccent !== true) return;
        applyWallpaperAccent(res, { silent: isSettingsWindow || isTopBarWindow });
      });
    }

    // Initial boot sync
    void refreshRuntimeFlags();
    void syncProviderDemand({ force: true });

    return {
      computeProviderDemand,
      applyAdaptiveWallpaperTint,
      syncProviderDemand,
      refreshRuntimeFlags,
      refreshProviderStatus,
      renderRuntimeFlags,
      renderProviderStrip,
      isTryMode: () => Boolean(runtimeFlags.tryMode),
    };
  }

  return {
    createV035Controller,
    computeProviderDemand,
    deriveGlassTintRgb,
    PROVIDER_LABELS,
  };
});
