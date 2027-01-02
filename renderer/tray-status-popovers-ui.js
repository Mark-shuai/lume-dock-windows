(function initLumeTrayStatusPopoversUI(globalScope) {
  'use strict';

  const TRAY_ICON_ALIAS_GROUPS = Object.freeze([
    ['wetype', ['微信输入法', 'wetype']],
    ['wechat', ['微信', 'wechat', 'weixin']],
    ['leigod', ['雷神', 'leigod', 'leishen']],
    ['huorong', ['火绒', 'huorong', 'usysdiag', 'hipstray']],
    ['uuremote', ['uu远程', 'uuremote']],
    ['uubooster', ['uu加速器', 'uubooster', 'neteaseuu']],
    ['cloudmusic', ['网易云', 'cloudmusic']],
    ['qqmusic', ['qq音乐', 'qqmusic']],
    ['heybox', ['小黑盒', 'heybox']],
    ['thunder', ['迅雷', 'xunlei', 'thunder']],
    ['sunlogin', ['向日葵', 'sunlogin']],
    ['baidunetdisk', ['百度网盘', 'baidunetdisk']],
    ['aliyundrive', ['阿里云盘', 'aliyundrive', 'alidrive']],
    ['quark', ['夸克网盘', 'quarkclouddrive']],
    ['deskgo', ['腾讯桌面整理', 'deskgo']],
    ['lossless', ['小黄鸭', 'losslessscaling']],
  ]);

  function trayIconAliasGroupOf(raw) {
    const s = String(raw || '').trim().toLowerCase().replace(/[\s\-_.:：()（）[\]·—|]+/g, '');
    if (!s) return '';
    for (const [id, keywords] of TRAY_ICON_ALIAS_GROUPS) {
      if (keywords.some(k => s.includes(k))) return id;
    }
    return '';
  }

  function exeStemOf(targetPath) {
    const raw = String(targetPath || '').trim().replace(/^"+|"+$/g, '');
    if (!raw) return '';
    const tail = raw.split(/[\\/]/).pop() || '';
    return tail.replace(/\.(exe|lnk|appref-ms)$/i, '').toLowerCase();
  }

  function trayKeyBasename(targetPath) {
    const raw = String(targetPath || '').trim().replace(/^"+|"+$/g, '');
    if (!raw) return '';
    return (raw.replace(/\//g, '\\').split('\\').pop() || '').trim().toLowerCase();
  }

  function trayNormalizeTitleToken(raw) {
    return String(raw || '')
      .trim()
      .split(/\r?\n/)[0]
      .split(/\s[-—·|]\s|\s*\(|\s*（|[:：]/)[0]
      .trim()
      .toLowerCase();
  }

  function trayCompactAlphaNum(raw) {
    return String(raw || '').toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
  }

  function trayEntryMatchInfo(entry, { libraryItems = [], pinnedApps = [] } = {}) {
    const tokens = new Set();
    const words = new Set();
    const compacts = new Set();
    const aliases = new Set();
    const addToken = (raw) => {
      const low = String(raw || '').trim().toLowerCase();
      if (!low) return;
      tokens.add(low);
      const base = trayKeyBasename(low);
      if (base) tokens.add(base);
      const stem = exeStemOf(low);
      if (stem) tokens.add(stem);
      const al = trayIconAliasGroupOf(low);
      if (al) aliases.add(al);
      const compact = trayCompactAlphaNum(stem || low);
      if (compact.length >= 3) compacts.add(compact);
      for (const part of low.split(/[\s\-_.:：()（）[\]·—|/\\]+/)) {
        if (part.length >= 3) words.add(part);
      }
    };

    const rawTarget = String(entry?.target || '').trim();
    const rawName = String(entry?.name || '').trim();
    if (rawTarget) addToken(rawTarget);
    if (rawName) {
      addToken(rawName);
      const normTitle = trayNormalizeTitleToken(rawName);
      if (normTitle) addToken(normTitle);
    }
    if (!rawTarget && rawName) {
      // Cold-boot resilience: when UIA tray buttons arrive before entry.target resolves,
      // cross-match against local library / pinned apps so stored `.exe` keys still match.
      const titleNorm = trayNormalizeTitleToken(rawName);
      const titleAlias = trayIconAliasGroupOf(rawName);
      const titleCompact = trayCompactAlphaNum(titleNorm || rawName);
      const matchLocalCandidate = (cand) => {
        if (!cand?.target) return;
        const cName = trayNormalizeTitleToken(cand.name);
        const cAlias = trayIconAliasGroupOf(cand.name) || trayIconAliasGroupOf(cand.target);
        const cCompact = trayCompactAlphaNum(cName || cand.name);
        if (
          (titleAlias && cAlias && titleAlias === cAlias)
          || (titleNorm && cName && titleNorm === cName)
          || (titleCompact.length >= 4 && cCompact && titleCompact === cCompact)
        ) {
          const base = trayKeyBasename(cand.target);
          if (base) addToken(base);
        }
      };
      if (Array.isArray(libraryItems) && libraryItems.length) {
        for (const cand of libraryItems) matchLocalCandidate(cand);
      }
      if (Array.isArray(pinnedApps) && pinnedApps.length) {
        for (const cand of pinnedApps) matchLocalCandidate(cand);
      }
    }
    return { tokens, words, compacts, aliases };
  }

  function trayStoredKeyMatchesEntry(storedKey, entry, opts = {}) {
    const raw = String(storedKey || '').trim().toLowerCase();
    if (!raw || !entry) return false;
    const m = opts.info || trayEntryMatchInfo(entry, opts);
    if (m.tokens.has(raw)) return true;
    const stem = exeStemOf(raw);
    if (stem && m.tokens.has(stem)) return true;
    const alias = trayIconAliasGroupOf(raw);
    if (alias && m.aliases.has(alias)) return true;
    if (stem && stem.length >= 3 && m.words.has(stem)) return true;
    const compact = trayCompactAlphaNum(stem || raw);
    if (compact.length >= 4 && m.compacts.has(compact)) return true;
    return false;
  }

  function buildSparkPoints(samples, maxVal, width = 240, height = 50) {
    if (!samples.length) return '';
    const peak = Math.max(maxVal, 1024);
    const step = samples.length > 1 ? width / (samples.length - 1) : width;
    return samples.map((val, idx) => {
      const x = (idx * step).toFixed(1);
      const ratio = Math.max(0, Math.min(1, val / peak));
      const y = (height - 3 - ratio * (height - 7)).toFixed(1);
      return `${x},${y}`;
    }).join(' ');
  }

  const audioDeviceKindIcon = (kind) => ({ headphones: '🎧', bluetooth: 'ᛒ', monitor: '🖥', usb: '🔌' }[kind] || '🔊');

  function hasExternalFiles(dt) {
    return [...(dt?.types || [])].includes('Files');
  }

  function extractDroppedPaths(dt) {
    return [...(dt?.files || [])]
      .map((file) => globalScope.dockAPI?.getPathForFile?.(file) || file.path || '')
      .filter(Boolean);
  }

  function createTrayStatusPopoversUI(deps = {}) {
    const {
      trayProxyPopover,
      trayProxyList,
      trayProxyEmpty,
      calendarPopover,
      volumePopover,
      perfPopover,
      focusHubPopover,
      eyedropperPopover,
      weatherPopover,
      dropShelfPopover,
      activeAppMenuPopover,
      clipboardPopover,
      glassStartMenuPopover,
      settingsPanel,
      soundStatusEl,
      isTopBarWindow = false,
      isSettingsWindow = false,
      getSettings,
      getItems,
      getLibraryItems,
      getDockTrayItems,
      setDockTrayItems,
      getDockTraySignature,
      setDockTraySignature,
      getSettingsTrayCache,
      getTrayProxyShowHidden,
      setTrayProxyShowHidden,
      getCurrentVolumeState,
      setCurrentVolumeState,
      getDropShelfItems,
      isContextMenuPending,
      getLauncher,
      getDockMotion,
      getGlassStartMenuCtrl,
      getV034Ctrl,
      getDynamicIslandCtrl,
      activeLocale,
      escapeHtml,
      flattenPinnedApps,
      formatCompactRate,
      collapsedHeight,
      scheduleReportHitRects,
      showToast,
      renderDock,
      stopEyedropperPolling,
      closeWindowPopover,
      closeFolderStack,
      closeGroupPopover,
      computeVisibleDockTrayItems,
      isTrayEntryHidden,
      isTrayEntryShownOnDock,
      trayEntryHideKey,
      getEffectiveTrayInlineLimit,
      syncTrayProxyLayoutUi,
      setDockTrayLayout,
      setTrayEntryDockVisible,
      activateTrayEntry,
      openTrayEntryContextMenu,
      updateDockWidgetVisuals,
      paintIslandVolumeControls,
      showDynamicIsland,
      refreshKeepAwakeUI,
      toggleKeepAwakeMode,
      toggleSystemAndDockTheme,
      renderDesktopWidgetsPerf,
      saveDropShelfItems,
      addPathsToDropShelf,
      onPerfRecorded,
    } = deps;

    const allFlyouts = [
      trayProxyPopover,
      calendarPopover,
      volumePopover,
      perfPopover,
      focusHubPopover,
      eyedropperPopover,
      weatherPopover,
      dropShelfPopover,
      activeAppMenuPopover,
      clipboardPopover,
      glassStartMenuPopover,
    ];

    let startMenuExpandedHeight = false;
    let trayProxyLoading = false;
    let calViewYear = new Date().getFullYear();
    let calViewMonth = new Date().getMonth();
    let perfFlyoutTimer = null;
    let statusFlyoutOpenedAt = 0;
    let lastIslandVolumeKey = null;
    let lastPerfSnap = null;
    const perfHistory = [];
    const appMixerTimers = new Map();
    let volSendTimer = null;
    let brightnessSendTimer = null;

    let flyoutCloseTimer = null;
    let flyoutCloseGen = 0;

    function isReducedMotion() {
      try {
        return Boolean(globalScope.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      } catch {
        return false;
      }
    }

    function resolveFlyoutAnchor(targetEl) {
      if (!targetEl?.id) return null;
      const selectorMap = {
        volumePopover: '.dock-item[data-widget-kind="volume"], #soundStatus, #tbSoundBtn',
        perfPopover: '.dock-item[data-widget-kind="cpu"], .dock-item[data-widget-kind="mem"], .dock-item[data-widget-kind="net"], #sysMonitorStatus, #tbSysMonBtn',
        weatherPopover: '.dock-item[data-widget-kind="weather"], #weatherStatus, #tbWeatherBtn',
        dropShelfPopover: '#dropShelfButton, .drop-shelf-item',
        focusHubPopover: '#focusStatusBtn, #tbFocusBtn',
        eyedropperPopover: '#screenColorPickerBtn, #tbColorPickerBtn',
        clipboardPopover: '#tbClipboardBtn',
        glassStartMenuPopover: '#startMenuButton, .start-menu-dock-item, #tbWinXBtn',
        calendarPopover: '#dockClockBtn, .dock-item[data-widget-kind="clock"], #systemTime, #tbClockBtn',
      };
      const sel = selectorMap[targetEl.id];
      if (!sel) return null;
      for (const node of document.querySelectorAll(sel)) {
        if (!node.isConnected) continue;
        const r = node.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return node;
      }
      return null;
    }

    function syncFlyoutAnchorOrigin(targetEl, anchorEl) {
      if (!targetEl || targetEl === trayProxyPopover) return;
      const anchor = (anchorEl && anchorEl.isConnected) ? anchorEl : resolveFlyoutAnchor(targetEl);
      if (!anchor) {
        targetEl.style.removeProperty('--flyout-origin-x');
        targetEl.style.removeProperty('--flyout-origin-y');
        return;
      }
      const tr = targetEl.getBoundingClientRect();
      const ar = anchor.getBoundingClientRect();
      const w = targetEl.offsetWidth || tr.width || 280;
      const h = targetEl.offsetHeight || tr.height || 220;
      if (tr.width > 0 && ar.width > 0) {
        const ox = Math.max(12, Math.min(88, (((ar.left + ar.width / 2) - tr.left) / Math.max(1, w)) * 100));
        const oy = Math.max(12, Math.min(88, (((ar.top + ar.height / 2) - tr.top) / Math.max(1, h)) * 100));
        targetEl.style.setProperty('--flyout-origin-x', `${ox.toFixed(1)}%`);
        targetEl.style.setProperty('--flyout-origin-y', `${oy.toFixed(1)}%`);
      }
    }

    function hasOpenStatusFlyout() {
      return allFlyouts.some(el => el && !el.hidden && !el.classList.contains('is-closing'));
    }

    function finalizeCloseStatusFlyouts(wasStartExpanded, restoreWindow) {
      for (const el of allFlyouts) {
        if (!el) continue;
        el.classList.remove('is-closing');
        el.hidden = true;
      }
      if (!restoreWindow) return;
      if (isTopBarWindow) {
        void globalScope.dockAPI?.setTopBarHeight?.(32);
      } else if (!getLauncher?.()?.isOpen?.() && !settingsPanel?.classList?.contains('is-open')) {
        if (wasStartExpanded) void globalScope.dockAPI?.setHeight?.(collapsedHeight());
        void globalScope.dockAPI?.setPopoverOpen?.(false);
        scheduleReportHitRects();
      }
    }

    function closeAllStatusFlyouts({ restoreWindow = true, keepCalendar = false, immediate = false } = {}) {
      const openEls = allFlyouts.filter(el => el && !el.hidden && !el.classList.contains('is-closing'));
      const closingEls = allFlyouts.filter(el => el && !el.hidden && el.classList.contains('is-closing'));
      const wasOpen = openEls.length > 0;
      const wasStartExpanded = startMenuExpandedHeight;
      startMenuExpandedHeight = false;
      setTrayProxyShowHidden?.(false);
      getGlassStartMenuCtrl?.()?.resetPowerConfirm?.();
      stopEyedropperPolling?.();
      if (!keepCalendar) {
        void globalScope.dockAPI?.hideCalendarPopover?.();
      }
      getV034Ctrl?.()?.hideClipboardPreviewBox?.();
      clearInterval(perfFlyoutTimer);
      perfFlyoutTimer = null;

      if (!wasOpen && closingEls.length > 0) {
        if (immediate || !restoreWindow) {
          clearTimeout(flyoutCloseTimer);
          flyoutCloseTimer = null;
          flyoutCloseGen++;
          finalizeCloseStatusFlyouts(wasStartExpanded, restoreWindow);
        }
        return;
      }

      clearTimeout(flyoutCloseTimer);
      flyoutCloseTimer = null;
      const gen = ++flyoutCloseGen;

      if (wasOpen && restoreWindow && !immediate && !isReducedMotion()) {
        for (const el of openEls) {
          el.classList.add('is-closing');
        }
        flyoutCloseTimer = setTimeout(() => {
          flyoutCloseTimer = null;
          if (gen !== flyoutCloseGen) return;
          finalizeCloseStatusFlyouts(wasStartExpanded, true);
        }, 185);
        return;
      }

      finalizeCloseStatusFlyouts(wasStartExpanded, wasOpen && restoreWindow);
    }

    async function openStatusFlyout(targetEl, topBarHeightPx, anchorEl = null) {
      if (!targetEl) return false;
      if (!targetEl.hidden && !targetEl.classList.contains('is-closing')) {
        closeAllStatusFlyouts();
        return false;
      }
      clearTimeout(flyoutCloseTimer);
      flyoutCloseTimer = null;
      flyoutCloseGen++;
      closeAllStatusFlyouts({ restoreWindow: false, immediate: true });
      statusFlyoutOpenedAt = performance.now();
      if (isTopBarWindow) {
        await globalScope.dockAPI?.setTopBarHeight?.(topBarHeightPx);
      } else {
        closeWindowPopover();
        closeFolderStack({ restoreHeight: false });
        closeGroupPopover({ restoreHeight: false });
        await globalScope.dockAPI?.setPopoverOpen?.(true);
        await new Promise((resolve) => requestAnimationFrame(() => resolve()));
      }
      targetEl.classList.remove('is-closing');
      targetEl.hidden = false;
      syncFlyoutAnchorOrigin(targetEl, anchorEl);
      scheduleReportHitRects();
      return true;
    }

    function resolveLocalTrayIcon(entry) {
      if (entry?.icon && typeof entry.icon === 'string' && entry.icon.startsWith('data:image/')) {
        return entry.icon;
      }
      const clean = String(entry?.name || '').trim().toLowerCase();
      const entryTargetStem = exeStemOf(entry?.target);
      const entryGroup = trayIconAliasGroupOf(clean) || trayIconAliasGroupOf(entry?.target);
      if (!clean && !entryTargetStem) return '';
      const base = clean.split(/\s[-—·|]\s|\s*\(|\s*（|\(|[:：·—]/)[0].trim();

      const matchesCandidate = (candName, candTarget) => {
        const an = String(candName || '').trim().toLowerCase();
        const candStem = exeStemOf(candTarget);
        const candGroup = trayIconAliasGroupOf(an) || trayIconAliasGroupOf(candTarget);
        if (entryGroup && candGroup && entryGroup !== candGroup) return false;
        if (entryTargetStem && candStem && entryTargetStem.length >= 3 && entryTargetStem === candStem) return true;
        if (entryGroup && candGroup && entryGroup === candGroup) return true;
        if (!an) return false;
        return an === clean || an === base || (base.length >= 2 && (an.includes(base) || base.includes(an)));
      };

      const dockTrayItems = getDockTrayItems?.();
      const settingsTrayCache = getSettingsTrayCache?.();
      const siblingPool = [...(Array.isArray(dockTrayItems) ? dockTrayItems : []), ...(Array.isArray(settingsTrayCache) ? settingsTrayCache : [])];
      for (const sib of siblingPool) {
        if (!sib || sib === entry || typeof sib.icon !== 'string' || !sib.icon.startsWith('data:image/')) continue;
        if (matchesCandidate(sib.name, sib.target)) return sib.icon;
      }

      const items = getItems?.() || [];
      const libraryItems = getLibraryItems?.();
      const pool = [...flattenPinnedApps(items), ...(Array.isArray(libraryItems) ? libraryItems : [])];
      for (const app of pool) {
        if (!matchesCandidate(app?.name, app?.target)) continue;
        const custom = globalScope.customIconStore?.get?.(app);
        if (custom) return custom;
        if (app.icon && typeof app.icon === 'string' && app.icon.startsWith('data:image/')) return app.icon;
      }
      return '';
    }

    const TRAY_POPOVER_OFFSET_KEY = 'lume-dock-tray-popover-offset-v1';
    let trayProxyAnchorEl = null;
    let trayProxyMode = 'all';
    let trayProxyCustomOffset = (() => {
      try {
        const raw = JSON.parse(localStorage.getItem(TRAY_POPOVER_OFFSET_KEY) || 'null');
        if (raw && Number.isFinite(raw.dx) && Number.isFinite(raw.dy)) {
          return { dx: Math.round(raw.dx), dy: Math.round(raw.dy) };
        }
      } catch {}
      return { dx: 0, dy: 0 };
    })();

    function saveTrayProxyCustomOffset(dx, dy) {
      trayProxyCustomOffset = { dx: Math.round(dx), dy: Math.round(dy) };
      try {
        if (trayProxyCustomOffset.dx === 0 && trayProxyCustomOffset.dy === 0) {
          localStorage.removeItem(TRAY_POPOVER_OFFSET_KEY);
        } else {
          localStorage.setItem(TRAY_POPOVER_OFFSET_KEY, JSON.stringify(trayProxyCustomOffset));
        }
      } catch {}
      const resetBtn = document.querySelector('#trayProxyResetPos');
      if (resetBtn) resetBtn.hidden = Math.abs(trayProxyCustomOffset.dx) <= 4 && Math.abs(trayProxyCustomOffset.dy) <= 4;
    }

    function computeTrayProxyBasePosition() {
      if (!trayProxyPopover || trayProxyPopover.hidden || isTopBarWindow) return null;
      const settings = getSettings();
      const popRect = trayProxyPopover.getBoundingClientRect();
      const popW = Math.max(196, Math.ceil(trayProxyPopover.offsetWidth || popRect.width || 244));
      const popH = Math.max(88, Math.ceil(trayProxyPopover.offsetHeight || popRect.height || 168));
      const vw = Math.max(240, globalScope.innerWidth || 0);
      const vh = Math.max(160, globalScope.innerHeight || 0);
      const dockEl = document.querySelector('#dock');
      const dockRect = dockEl?.getBoundingClientRect?.() || { left: 0, top: vh - 76, right: vw, bottom: vh, width: vw, height: 76 };
      const liveAnchor = (trayProxyAnchorEl && document.contains(trayProxyAnchorEl))
        ? trayProxyAnchorEl
        : (document.querySelector('.dock-tray-more') || document.querySelector('.dock-tray-folder') || document.querySelector('.dock-tray-stack') || document.querySelector('.dock-tray-item[data-tray-id]') || document.querySelector('#trayProxyBtn') || dockEl);
      const anchorRect = liveAnchor?.getBoundingClientRect?.() || dockRect;
      const pos = settings.dockPosition || 'bottom';
      let baseLeft = anchorRect.left + anchorRect.width / 2 - popW / 2;
      const visibleDockTop = Math.max(dockRect.top, anchorRect.top - 14);
      const visibleDockBottom = Math.min(dockRect.bottom, anchorRect.bottom + 14);
      let baseTop = visibleDockTop - popH - 12;
      if (pos === 'top') {
        baseTop = visibleDockBottom + 12;
      } else if (pos === 'left') {
        baseLeft = Math.min(dockRect.right, anchorRect.right + 14) + 12;
        baseTop = anchorRect.top + anchorRect.height / 2 - popH / 2;
      } else if (pos === 'right') {
        baseLeft = Math.max(dockRect.left, anchorRect.left - 14) - popW - 12;
        baseTop = anchorRect.top + anchorRect.height / 2 - popH / 2;
      }
      const margin = 10;
      baseLeft = Math.max(margin, Math.min(vw - popW - margin, Math.round(baseLeft)));
      baseTop = Math.max(margin, Math.min(vh - popH - margin, Math.round(baseTop)));
      return { baseLeft, baseTop, popW, popH, vw, vh, margin, pos, anchorRect };
    }

    function positionTrayProxyPopover() {
      if (!trayProxyPopover || trayProxyPopover.hidden) return;
      if (isTopBarWindow) {
        trayProxyPopover.style.left = '';
        trayProxyPopover.style.top = '';
        trayProxyPopover.style.right = '';
        return;
      }
      const geom = computeTrayProxyBasePosition();
      if (!geom) return;
      const { baseLeft, baseTop, popW, popH, vw, vh, margin, pos, anchorRect } = geom;
      const left = Math.max(margin, Math.min(vw - popW - margin, baseLeft + trayProxyCustomOffset.dx));
      const top = Math.max(margin, Math.min(vh - popH - margin, baseTop + trayProxyCustomOffset.dy));
      trayProxyPopover.style.left = `${Math.round(left)}px`;
      trayProxyPopover.style.top = `${Math.round(top)}px`;
      trayProxyPopover.style.right = 'auto';
      trayProxyPopover.style.bottom = 'auto';
      const anchorCx = anchorRect.left + anchorRect.width / 2;
      const anchorCy = anchorRect.top + anchorRect.height / 2;
      const ox = Math.max(10, Math.min(90, ((anchorCx - left) / Math.max(1, popW)) * 100));
      const oy = Math.max(12, Math.min(88, ((anchorCy - top) / Math.max(1, popH)) * 100));
      if (pos === 'top') {
        trayProxyPopover.style.transformOrigin = `${ox.toFixed(1)}% 0%`;
        trayProxyPopover.style.setProperty('--tray-from-x', '0px');
        trayProxyPopover.style.setProperty('--tray-from-y', '-12px');
      } else if (pos === 'left') {
        trayProxyPopover.style.transformOrigin = `0% ${oy.toFixed(1)}%`;
        trayProxyPopover.style.setProperty('--tray-from-x', '-12px');
        trayProxyPopover.style.setProperty('--tray-from-y', '0px');
      } else if (pos === 'right') {
        trayProxyPopover.style.transformOrigin = `100% ${oy.toFixed(1)}%`;
        trayProxyPopover.style.setProperty('--tray-from-x', '12px');
        trayProxyPopover.style.setProperty('--tray-from-y', '0px');
      } else {
        trayProxyPopover.style.transformOrigin = `${ox.toFixed(1)}% 100%`;
        trayProxyPopover.style.setProperty('--tray-from-x', '0px');
        trayProxyPopover.style.setProperty('--tray-from-y', '12px');
      }
      const resetBtn = document.querySelector('#trayProxyResetPos');
      if (resetBtn) resetBtn.hidden = Math.abs(trayProxyCustomOffset.dx) <= 4 && Math.abs(trayProxyCustomOffset.dy) <= 4;
    }

    async function refreshTrayProxyList() {
      if (!trayProxyList || trayProxyLoading) return;
      trayProxyLoading = true;
      try {
        const settings = getSettings();
        const res = await globalScope.dockAPI?.listSystemTrayIcons?.();
        const rawList = Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
        if (!isSettingsWindow && !isTopBarWindow && settings.showDockTray) {
          const nextSig = rawList.map(t => `${t.name}|${t.source}|${t.target || ''}|${t.runningHidden ? 1 : 0}|${t.icon ? 1 : 0}`).join(';');
          if (nextSig !== getDockTraySignature?.()) {
            setDockTrayItems?.(rawList);
            setDockTraySignature?.(nextSig);
            renderDock();
          }
        }
        const activeTray = computeVisibleDockTrayItems(rawList, { respectMode: false });
        const hiddenEntries = rawList.filter(entry => isTrayEntryHidden(entry));
        const currentMode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
        const inlineLimit = getEffectiveTrayInlineLimit();
        const isOverflowOnly = trayProxyMode === 'overflow'
          && !isTopBarWindow
          && currentMode === 'expanded'
          && activeTray.length > inlineLimit;
        const baseVisible = isOverflowOnly ? activeTray.slice(inlineLimit) : activeTray;
        const showHiddenNow = Boolean(getTrayProxyShowHidden?.()) || (currentMode === 'expanded' && !isOverflowOnly && hiddenEntries.length > 0);
        const list = showHiddenNow ? [...baseVisible, ...hiddenEntries] : baseVisible;
        const isEn = activeLocale() === 'en-US';
        syncTrayProxyLayoutUi();
        const titleEl = document.querySelector('#trayProxyTitle');
        if (titleEl) {
          titleEl.textContent = isOverflowOnly
            ? (isEn ? 'More Tray' : '更多托盘')
            : (isEn ? 'System Tray' : '系统托盘');
        }
        const countEl = document.querySelector('#trayProxyCount');
        if (countEl) {
          countEl.textContent = String(list.length);
          countEl.hidden = list.length === 0;
        }
        const showHiddenBtn = document.querySelector('#trayProxyShowHidden');
        if (showHiddenBtn) {
          showHiddenBtn.hidden = hiddenEntries.length === 0;
          showHiddenBtn.classList.toggle('is-active', showHiddenNow);
          const hiddenTip = showHiddenNow
            ? (isEn ? 'Hide muted tray items' : '收起已隐藏托盘')
            : (isEn ? `Show hidden (${hiddenEntries.length})` : `显示已隐藏 (${hiddenEntries.length})`);
          showHiddenBtn.title = hiddenTip;
          showHiddenBtn.setAttribute('aria-label', hiddenTip);
        }
        const cols = Math.max(2, Math.min(4, list.length || 3));
        trayProxyList.style.setProperty('--tray-cols', String(cols));
        const hadItems = trayProxyList.children.length > 0;
        trayProxyList.replaceChildren();
        if (!hadItems) {
          trayProxyList.scrollTop = 0;
          trayProxyList.scrollLeft = 0;
        }
        if (!list.length) {
          if (trayProxyEmpty) {
            trayProxyEmpty.textContent = isEn ? 'No hidden tray apps right now' : '暂无更多后台托盘应用';
            trayProxyEmpty.hidden = false;
          }
          syncTrayProxyLayoutUi();
          positionTrayProxyPopover();
          scheduleReportHitRects();
          return;
        }
        if (trayProxyEmpty) trayProxyEmpty.hidden = true;
        for (const entry of list) {
          const hiddenEntry = isTrayEntryHidden(entry);
          const shownOnDock = isTrayEntryShownOnDock(entry, activeTray);
          const itemEl = document.createElement('div');
          itemEl.setAttribute('role', 'listitem');
          itemEl.tabIndex = 0;
          itemEl.className = `tray-proxy-item${hiddenEntry ? ' is-hidden-tray' : ''}${shownOnDock ? ' is-pinned-tray' : ''}`;
          itemEl.dataset.trayEntryKey = trayEntryHideKey(entry);
          itemEl.title = isEn
            ? `${entry.name}${shownOnDock ? ' (On Dock)' : ''} · Click to open · Right-click for menu`
            : `${entry.name}${hiddenEntry ? '（已收起）' : (shownOnDock ? '（已在 Dock 显示）' : '')} · 左键直唤 · 右键菜单`;
          itemEl.setAttribute('aria-label', itemEl.title);
          const iconWrap = document.createElement('span');
          iconWrap.className = 'tray-proxy-icon-wrap';
          const iconSrc = resolveLocalTrayIcon(entry);
          if (iconSrc) {
            const img = document.createElement('img');
            img.className = 'tray-proxy-img';
            img.src = iconSrc;
            img.alt = '';
            iconWrap.appendChild(img);
          } else {
            const badge = document.createElement('span');
            badge.className = 'tray-proxy-badge';
            badge.textContent = (entry.name || '?').slice(0, 1).toUpperCase();
            iconWrap.appendChild(badge);
          }
          if (entry.runningHidden && !hiddenEntry) {
            const dot = document.createElement('span');
            dot.className = 'tray-proxy-dot';
            iconWrap.appendChild(dot);
          }
          itemEl.appendChild(iconWrap);
          const label = document.createElement('span');
          label.className = 'tray-proxy-name';
          label.textContent = entry.name;
          itemEl.appendChild(label);
          const switchWrap = document.createElement('label');
          switchWrap.className = 'tray-proxy-dock-switch';
          switchWrap.title = isEn
            ? (shownOnDock ? 'Shown on Dock bar (toggle off to tuck)' : 'Show this app on the Dock bar')
            : (shownOnDock ? '已显示在程序坞（关闭可收起至托盘抽屉）' : '开启后直接显示在程序坞上');
          const toggle = document.createElement('input');
          toggle.type = 'checkbox';
          toggle.className = 'tray-dock-toggle';
          toggle.checked = shownOnDock;
          toggle.setAttribute('aria-label', isEn ? `Show ${entry.name} on Dock` : `在程序坞上显示 ${entry.name}`);
          switchWrap.addEventListener('click', (ev) => ev.stopPropagation());
          switchWrap.addEventListener('mousedown', (ev) => ev.stopPropagation());
          toggle.addEventListener('change', (ev) => {
            ev.stopPropagation();
            setTrayEntryDockVisible(entry, toggle.checked);
          });
          switchWrap.appendChild(toggle);
          itemEl.appendChild(switchWrap);
          itemEl.addEventListener('click', (ev) => {
            if (ev.target.closest?.('.tray-proxy-dock-switch')) return;
            void activateTrayEntry(entry, { closeFlyout: true });
          });
          itemEl.addEventListener('keydown', (ev) => {
            if (ev.target !== itemEl) return;
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              void activateTrayEntry(entry, { closeFlyout: true });
            }
          });
          itemEl.addEventListener('contextmenu', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            void openTrayEntryContextMenu(entry, ev, { anchorEl: itemEl, fromFlyout: true });
          });
          trayProxyList.appendChild(itemEl);
        }
        syncTrayProxyLayoutUi();
        if (trayProxyList) {
          trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
        }
        positionTrayProxyPopover();
        requestAnimationFrame(() => {
          if (trayProxyList) {
            trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
          }
          positionTrayProxyPopover();
          scheduleReportHitRects();
        });
      } catch {
        if (trayProxyEmpty) trayProxyEmpty.hidden = false;
      } finally {
        trayProxyLoading = false;
      }
    }

    async function openTrayProxyPopover({ anchorEl = null, mode = 'all' } = {}) {
      trayProxyAnchorEl = anchorEl || document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id], #trayProxyBtn, #tbTrayProxyBtn');
      trayProxyMode = mode === 'overflow' ? 'overflow' : 'all';
      syncTrayProxyLayoutUi();
      if (!isTopBarWindow) {
        getDockMotion?.()?.reset?.();
        if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
          document.activeElement.blur();
        }
      }
      const settings = getSettings();
      const layout = settings.dockTrayLayout || 'horizontal';
      const topH = layout === 'vertical' ? 404 : (layout === 'horizontal' ? 160 : 340);
      if (!(await openStatusFlyout(trayProxyPopover, topH))) return;
      if (trayProxyList) {
        trayProxyList.scrollTop = 0;
        trayProxyList.scrollLeft = 0;
      }
      positionTrayProxyPopover();
      await refreshTrayProxyList();
      requestAnimationFrame(() => {
        positionTrayProxyPopover();
        scheduleReportHitRects();
      });
    }

    function renderCalendarFlyout() {
      const grid = document.querySelector('#calGrid');
      const monthLabel = document.querySelector('#calMonthLabel');
      const lunarSummary = document.querySelector('#calLunarSummary');
      if (!grid || !globalScope.lumeCalendar) return;
      const today = new Date();
      const isEn = activeLocale() === 'en-US';
      if (monthLabel) {
        monthLabel.textContent = isEn
          ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(new Date(calViewYear, calViewMonth, 1))
          : `${calViewYear}年${calViewMonth + 1}月`;
      }
      const todayLunar = globalScope.lumeCalendar.getLunarInfo(today);
      if (lunarSummary) {
        lunarSummary.textContent = todayLunar.month
          ? `${todayLunar.yearName ? `${todayLunar.yearName}年 ` : ''}${todayLunar.month}${todayLunar.dayText}${todayLunar.festival ? ` · ${todayLunar.festival}` : ''}`
          : '';
      }
      const weekdaysEl = document.querySelector('#calWeekdays');
      if (weekdaysEl) {
        const names = isEn ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['一', '二', '三', '四', '五', '六', '日'];
        [...weekdaysEl.children].forEach((span, idx) => { span.textContent = names[idx] || ''; });
      }
      const { cells } = globalScope.lumeCalendar.buildMonthGrid(calViewYear, calViewMonth, today);
      grid.replaceChildren();
      for (const c of cells) {
        const el = document.createElement('div');
        el.className = `cal-cell${c.inMonth ? '' : ' is-outside'}${c.isToday ? ' is-today' : ''}${c.isWeekend ? ' is-weekend' : ''}${c.lunar.isFestival ? ' is-festival' : ''}`;
        el.setAttribute('role', 'gridcell');
        const daySpan = document.createElement('span');
        daySpan.className = 'cal-day';
        daySpan.textContent = String(c.day);
        const subSpan = document.createElement('span');
        subSpan.className = 'cal-sub';
        subSpan.textContent = c.lunar.subLabel || '';
        el.append(daySpan, subSpan);
        grid.appendChild(el);
      }
    }

    function useStandaloneCalendarWindow() {
      return Boolean(!isTopBarWindow && globalScope.__TAURI__ && typeof globalScope.dockAPI?.showCalendarPopover === 'function');
    }

    function findCalendarAnchor(anchorEl) {
      const isVisibleRect = (el) => {
        if (!el || !el.isConnected) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      if (isVisibleRect(anchorEl)) return anchorEl;
      const candidates = document.querySelectorAll('#dockClockBtn, .dock-item[data-widget-kind="clock"], #systemTime, .dock');
      for (const el of candidates) {
        if (isVisibleRect(el)) return el;
      }
      return document.body;
    }

    function buildStandaloneCalendarRequest(anchorEl) {
      const s = getSettings?.() || {};
      const anchor = findCalendarAnchor(anchorEl);
      const rect = anchor.getBoundingClientRect();
      const resolvedTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      const dockPosition = s.dockPosition || 'bottom';
      const isSide = dockPosition === 'left' || dockPosition === 'right';
      return {
        anchorLeft: Number(rect.left) || 0,
        anchorTop: Number(rect.top) || 0,
        anchorWidth: Math.max(24, Number(rect.width) || 64),
        anchorHeight: Math.max(24, Number(rect.height) || 48),
        width: isSide ? 350 : 336,
        height: isSide ? 384 : 398,
        payload: {
          theme: resolvedTheme,
          glassStyle: s.glassStyle || 'classic',
          glassTexture: s.glassTexture || 'none',
          accentColor: s.accentColor || '#0A84FF',
          dockGradientStart: s.dockGradientStart || '#38BDF8',
          dockGradientEnd: s.dockGradientEnd || '#A855F7',
          dockGradientAngle: Number.isFinite(Number(s.dockGradientAngle)) ? Number(s.dockGradientAngle) : 135,
          dockPosition,
          lang: typeof activeLocale === 'function' ? activeLocale() : 'zh-CN',
        },
      };
    }

    async function toggleCalendarFlyout(anchorEl = null) {
      if (useStandaloneCalendarWindow()) {
        const hadInDomFlyout = hasOpenStatusFlyout();
        closeAllStatusFlyouts({ restoreWindow: true, keepCalendar: true });
        closeWindowPopover();
        closeFolderStack({ restoreHeight: false });
        closeGroupPopover({ restoreHeight: false });
        await globalScope.dockAPI?.setPopoverOpen?.(false);
        if (hadInDomFlyout) {
          await new Promise((resolve) => requestAnimationFrame(() => resolve()));
        }
        await globalScope.dockAPI.showCalendarPopover(buildStandaloneCalendarRequest(anchorEl));
        return;
      }
      if (!globalScope.lumeCalendar && typeof globalScope.lumeLoadScript === 'function') {
        try { await globalScope.lumeLoadScript('./lunar-calendar.js'); } catch {}
      }
      const now = new Date();
      calViewYear = now.getFullYear();
      calViewMonth = now.getMonth();
      renderCalendarFlyout();
      await openStatusFlyout(calendarPopover, 356);
    }

    function paintVolumeUI(vol) {
      if (!vol) return;
      const nextState = {
        supported: Boolean(vol.supported),
        percent: Math.max(0, Math.min(100, Math.round(Number(vol.percent) || 0))),
        muted: Boolean(vol.muted),
      };
      setCurrentVolumeState?.(nextState);
      const icon = nextState.muted || nextState.percent === 0 ? '🔇' : nextState.percent < 45 ? '🔉' : '🔊';
      const pctLabel = document.querySelector('#volPercentLabel');
      const slider = document.querySelector('#volSliderInput');
      const muteBtn = document.querySelector('#volMuteBtn');
      if (pctLabel) pctLabel.textContent = nextState.muted ? '静音' : `${nextState.percent}%`;
      if (slider && document.activeElement !== slider) slider.value = String(nextState.percent);
      if (muteBtn) {
        muteBtn.textContent = icon;
        muteBtn.classList.toggle('is-muted', nextState.muted);
      }
      const tbSound = document.querySelector('#tbSoundBtn');
      if (tbSound && nextState.supported) {
        tbSound.textContent = nextState.muted ? '🔇 静音' : `${icon} ${nextState.percent}%`;
      }
      if (soundStatusEl && nextState.supported) {
        soundStatusEl.textContent = nextState.muted ? '🔇 静音' : `${icon} ${nextState.percent}%`;
      }
      if (typeof updateDockWidgetVisuals === 'function') updateDockWidgetVisuals(['volume']);
      if (getDynamicIslandCtrl?.()?.isExpanded?.()) paintIslandVolumeControls();
      if (nextState.supported) {
        const nextVolKey = `${nextState.muted ? 1 : 0}:${nextState.percent}`;
        if (lastIslandVolumeKey !== null && nextVolKey !== lastIslandVolumeKey) {
          showDynamicIsland({
            mode: 'volume',
            title: nextState.muted ? '系统已静音' : `系统音量 ${nextState.percent}%`,
            sub: '滚轮微调 · 中键静音',
            glyph: icon,
            percent: nextState.muted ? 0 : nextState.percent,
            durationMs: 2200,
          });
        }
        lastIslandVolumeKey = nextVolKey;
      }
    }

    async function refreshSystemVolumeUI() {
      if (!globalScope.dockAPI?.getSystemVolume) return;
      try {
        const vol = await globalScope.dockAPI.getSystemVolume();
        if (vol?.supported) paintVolumeUI(vol);
      } catch {}
    }

    async function refreshControlCenterBrightness() {
      const wrap = document.querySelector('#ccBrightnessWrap');
      const valEl = document.querySelector('#ccBrightnessVal');
      const slider = document.querySelector('#ccBrightnessSlider');
      if (!wrap || !globalScope.dockAPI?.getDisplayBrightness) return;
      try {
        const st = await globalScope.dockAPI.getDisplayBrightness();
        if (st?.supported) {
          const pct = Math.max(0, Math.min(100, Math.round(Number(st.percent) || 0)));
          wrap.hidden = false;
          if (valEl) valEl.textContent = `${pct}%`;
          if (slider && document.activeElement !== slider) slider.value = String(pct);
        } else {
          wrap.hidden = true;
        }
      } catch {
        wrap.hidden = true;
      }
    }

    function renderControlCenterMixer(sessions) {
      const wrap = document.querySelector('#ccMixerWrap');
      const listEl = document.querySelector('#ccMixerList');
      const countEl = document.querySelector('#ccMixerCount');
      if (!wrap || !listEl) return;
      const rows = Array.isArray(sessions) ? sessions.slice(0, 8) : [];
      if (!rows.length) {
        wrap.hidden = true;
        listEl.innerHTML = '';
        if (countEl) countEl.textContent = '0';
        return;
      }
      wrap.hidden = false;
      if (countEl) countEl.textContent = String(rows.length);
      listEl.innerHTML = rows.map(s => {
        const pct = Math.max(0, Math.min(100, Math.round(Number(s.percent) || 0)));
        const muted = Boolean(s.muted) || pct === 0;
        return `<div class="cc-mixer-row${s.active ? ' is-active' : ''}" data-mixer-pid="${s.pid}" role="listitem">
          <button class="cc-mixer-mute${muted ? ' is-muted' : ''}" type="button" data-mixer-mute="${s.pid}" aria-pressed="${muted}" title="切换静音">${muted ? '🔇' : '🔊'}</button>
          <span class="cc-mixer-name" title="${escapeHtml(s.name)}"><i class="cc-mixer-dot" aria-hidden="true"></i>${escapeHtml(s.name)}</span>
          <input class="vol-range cc-mixer-slider" type="range" min="0" max="100" step="1" value="${pct}" data-mixer-slider="${s.pid}" aria-label="${escapeHtml(s.name)} 音量" />
          <span class="cc-mixer-pct">${muted ? '静音' : `${pct}%`}</span>
        </div>`;
      }).join('');
    }

    async function refreshControlCenterMixer() {
      const wrap = document.querySelector('#ccMixerWrap');
      if (!wrap || !globalScope.dockAPI?.listAudioSessions) { if (wrap) wrap.hidden = true; return; }
      try {
        const res = await globalScope.dockAPI.listAudioSessions();
        if (res?.supported && Array.isArray(res.sessions) && res.sessions.length) {
          renderControlCenterMixer(res.sessions);
        } else {
          renderControlCenterMixer([]);
        }
      } catch {
        renderControlCenterMixer([]);
      }
    }

    function renderControlCenterAudioDevices(devices) {
      const wrap = document.querySelector('#ccAudioDevicesWrap');
      const listEl = document.querySelector('#ccAudioDeviceList');
      const countEl = document.querySelector('#ccAudioDevicesCount');
      if (!wrap || !listEl) return;
      const rows = Array.isArray(devices) ? devices.slice(0, 8) : [];
      if (!rows.length) {
        wrap.hidden = true;
        listEl.innerHTML = '';
        if (countEl) countEl.textContent = '0';
        return;
      }
      wrap.hidden = false;
      if (countEl) countEl.textContent = String(rows.length);
      listEl.innerHTML = rows.map(d => `<button class="cc-audio-dev-btn${d.isDefault ? ' is-active' : ''}" type="button" role="listitem" data-audio-dev-id="${escapeHtml(d.id)}" aria-pressed="${Boolean(d.isDefault)}" title="${escapeHtml(d.name)}">
        <span class="cc-audio-dev-ico" aria-hidden="true">${audioDeviceKindIcon(d.kind)}</span>
        <span class="cc-audio-dev-name">${escapeHtml(d.name)}</span>
        ${d.isDefault ? '<span class="cc-audio-dev-check" aria-hidden="true">✓</span>' : ''}
      </button>`).join('');
    }

    async function refreshControlCenterAudioDevices() {
      const wrap = document.querySelector('#ccAudioDevicesWrap');
      if (!wrap || !globalScope.dockAPI?.listAudioDevices) { if (wrap) wrap.hidden = true; return; }
      try {
        const res = await globalScope.dockAPI.listAudioDevices();
        if (res?.supported && Array.isArray(res.devices) && res.devices.length) {
          renderControlCenterAudioDevices(res.devices);
        } else {
          renderControlCenterAudioDevices([]);
        }
      } catch {
        renderControlCenterAudioDevices([]);
      }
    }

    async function toggleVolumeFlyout() {
      if (!(await openStatusFlyout(volumePopover, 580))) return;
      void refreshSystemVolumeUI();
      void refreshControlCenterBrightness();
      void refreshControlCenterAudioDevices();
      void refreshControlCenterMixer();
      void refreshKeepAwakeUI?.();
      const themeTile = document.querySelector('#ccTileTheme span');
      if (themeTile) themeTile.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
    }

    function renderPerfFlyout(snap) {
      const s = snap || lastPerfSnap;
      const cpu = Math.max(0, Math.min(100, Math.round(Number(s?.cpuPercent) || 0)));
      const mem = Math.max(0, Math.min(100, Math.round(Number(s?.memPercent) || 0)));
      const down = formatCompactRate(s?.netDownBps || 0);
      const up = formatCompactRate(s?.netUpBps || 0);
      const cpuVal = document.querySelector('#perfCpuVal');
      const memVal = document.querySelector('#perfMemVal');
      const cpuBar = document.querySelector('#perfCpuBar');
      const memBar = document.querySelector('#perfMemBar');
      const netLbl = document.querySelector('#perfNetLiveLabel');
      const memDet = document.querySelector('#perfMemDetail');
      const peakLbl = document.querySelector('#perfPeakLabel');
      const rxLine = document.querySelector('#perfSparkRx');
      const txLine = document.querySelector('#perfSparkTx');
      if (cpuVal) cpuVal.textContent = `${cpu}%`;
      if (memVal) memVal.textContent = `${mem}%`;
      if (cpuBar) cpuBar.style.width = `${cpu}%`;
      if (memBar) memBar.style.width = `${mem}%`;
      if (netLbl) netLbl.textContent = `↓${down}/s ↑${up}/s`;
      const gpuSuffix = Number.isFinite(s?.gpuPercent) ? ` · GPU ${Math.round(s.gpuPercent)}%` : '';
      if (memDet) memDet.textContent = (s?.memTotalGb ? `${s.memUsedGb} / ${s.memTotalGb} GB` : `MEM ${mem}%`) + gpuSuffix;
      const downs = perfHistory.map(p => p.down);
      const ups = perfHistory.map(p => p.up);
      const peak = Math.max(1024, ...downs, ...ups);
      if (peakLbl) peakLbl.textContent = `峰值 ${formatCompactRate(peak)}/s`;
      if (rxLine) rxLine.setAttribute('points', buildSparkPoints(downs, peak));
      if (txLine) txLine.setAttribute('points', buildSparkPoints(ups, peak));
    }

    function recordPerfSample(snap) {
      if (!snap?.supported) return;
      lastPerfSnap = snap;
      perfHistory.push({ down: Math.max(0, Number(snap.netDownBps) || 0), up: Math.max(0, Number(snap.netUpBps) || 0) });
      if (perfHistory.length > 30) perfHistory.shift();
      onPerfRecorded?.(lastPerfSnap, perfHistory);
      const pop = document.querySelector('#perfPopover');
      if (pop && !pop.hidden) renderPerfFlyout(snap);
      renderDesktopWidgetsPerf?.(snap);
    }

    async function togglePerfFlyout() {
      if (!(await openStatusFlyout(perfPopover, 266))) return;
      const pull = async () => {
        try {
          const snap = await globalScope.dockAPI?.getSystemMonitor?.();
          if (snap?.supported) recordPerfSample(snap);
          else renderPerfFlyout(lastPerfSnap);
        } catch {
          renderPerfFlyout(lastPerfSnap);
        }
      };
      await pull();
      clearInterval(perfFlyoutTimer);
      perfFlyoutTimer = setInterval(() => { if (perfPopover && !perfPopover.hidden) void pull(); }, 1500);
    }

    async function executePowerAction(act, label = '') {
      const isEn = activeLocale() === 'en-US';
      const prompts = {
        shutdown: isEn ? 'Shut down your PC now? Unsaved work may be lost.' : '确认立即关闭电脑吗？未保存的工作可能会丢失。',
        restart: isEn ? 'Restart your PC now? Unsaved work may be lost.' : '确认立即重启电脑吗？未保存的工作可能会丢失。',
        'sign-out': isEn ? 'Sign out of your current Windows session now?' : '确认注销当前 Windows 账户吗？',
        sleep: isEn ? 'Put your PC to sleep now?' : '确认让电脑立即进入睡眠状态吗？',
      };
      const fallbackLabels = {
        shutdown: isEn ? 'Shut Down' : '关机',
        restart: isEn ? 'Restart' : '重启',
        'sign-out': isEn ? 'Sign Out' : '注销',
        sleep: isEn ? 'Sleep' : '睡眠',
        lock: isEn ? 'Lock Screen' : '锁屏',
      };
      if (prompts[act]) {
        const confirmed = await globalScope.lumeConfirm({
          title: label || fallbackLabels[act] || (isEn ? 'Power Action' : '电源操作'),
          message: prompts[act],
          confirmText: fallbackLabels[act] || (isEn ? 'Confirm' : '确认'),
          danger: act !== 'sleep',
        });
        if (!confirmed) return false;
      }
      if (!globalScope.dockAPI?.runSystemAction) {
        showToast(isEn ? 'Power actions are available in the Windows app' : '电源操作仅在 Windows 客户端可用');
        return false;
      }
      try {
        const res = await globalScope.dockAPI.runSystemAction(act);
        if (res?.message) showToast(res.message);
        else if (!res?.ok) showToast(isEn ? `Unable to run ${label || fallbackLabels[act] || act}` : `无法执行「${label || fallbackLabels[act] || act}」`);
        return Boolean(res?.ok);
      } catch {
        showToast(isEn ? `Unable to run ${label || fallbackLabels[act] || act}` : `无法执行「${label || fallbackLabels[act] || act}」`);
        return false;
      }
    }

    // --- Event bindings ---
    document.querySelector('#ccMixerList')?.addEventListener('input', (event) => {
      const slider = event.target.closest('[data-mixer-slider]');
      if (!slider) return;
      const pid = Number(slider.dataset.mixerSlider) || 0;
      const pct = Math.max(0, Math.min(100, Math.round(Number(slider.value) || 0)));
      const row = slider.closest('.cc-mixer-row');
      const pctEl = row?.querySelector('.cc-mixer-pct');
      const muteBtn = row?.querySelector('.cc-mixer-mute');
      if (pctEl) pctEl.textContent = pct === 0 ? '静音' : `${pct}%`;
      if (muteBtn) {
        muteBtn.textContent = pct === 0 ? '🔇' : '🔊';
        muteBtn.classList.toggle('is-muted', pct === 0);
        muteBtn.setAttribute('aria-pressed', String(pct === 0));
      }
      clearTimeout(appMixerTimers.get(pid));
      appMixerTimers.set(pid, setTimeout(() => {
        void globalScope.dockAPI?.setAppAudioVolume?.(pid, pct, pct === 0 ? true : false).catch(() => null);
      }, 45));
    });

    document.querySelector('#ccMixerList')?.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-mixer-mute]');
      if (!btn) return;
      const pid = Number(btn.dataset.mixerMute) || 0;
      const nextMuted = btn.getAttribute('aria-pressed') !== 'true';
      const res = await globalScope.dockAPI?.setAppAudioVolume?.(pid, null, nextMuted).catch(() => null);
      if (res?.supported && Array.isArray(res.sessions)) renderControlCenterMixer(res.sessions);
    });

    document.querySelector('#ccAudioDeviceList')?.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-audio-dev-id]');
      if (!btn || !globalScope.dockAPI?.setAudioDevice) return;
      const id = btn.dataset.audioDevId;
      if (!id) return;
      const res = await globalScope.dockAPI.setAudioDevice(id).catch(() => null);
      if (res?.supported && Array.isArray(res.devices)) {
        renderControlCenterAudioDevices(res.devices);
        void refreshSystemVolumeUI();
        const active = res.devices.find(d => d.isDefault);
        showToast(active ? `已切换音频输出：${active.name}` : '已切换默认音频输出设备');
      } else {
        showToast(res?.message || '切换音频输出设备失败');
      }
    });

    document.querySelector('#calPrevMonthBtn')?.addEventListener('click', () => {
      calViewMonth -= 1;
      if (calViewMonth < 0) { calViewMonth = 11; calViewYear -= 1; }
      renderCalendarFlyout();
    });
    document.querySelector('#calNextMonthBtn')?.addEventListener('click', () => {
      calViewMonth += 1;
      if (calViewMonth > 11) { calViewMonth = 0; calViewYear += 1; }
      renderCalendarFlyout();
    });
    document.querySelector('#calTodayBtn')?.addEventListener('click', () => {
      const now = new Date();
      calViewYear = now.getFullYear();
      calViewMonth = now.getMonth();
      renderCalendarFlyout();
    });
    document.querySelector('#calOpenSettingsBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openTarget?.('ms-settings:dateandtime');
    });

    document.querySelector('#volSliderInput')?.addEventListener('input', (event) => {
      const val = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
      paintVolumeUI({ supported: true, percent: val, muted: val === 0 });
      clearTimeout(volSendTimer);
      volSendTimer = setTimeout(() => {
        void globalScope.dockAPI?.setSystemVolume?.(val, val === 0 ? true : false).then(v => { if (v?.supported) paintVolumeUI(v); });
      }, 35);
    });
    document.querySelector('#volMuteBtn')?.addEventListener('click', async () => {
      const cur = getCurrentVolumeState?.() || { muted: false };
      const nextMuted = !cur.muted;
      if (globalScope.dockAPI?.setSystemVolume) {
        const v = await globalScope.dockAPI.setSystemVolume(null, nextMuted);
        if (v?.supported) paintVolumeUI(v);
      } else if (globalScope.dockAPI?.adjustVolume) {
        await globalScope.dockAPI.adjustVolume(0, true);
      }
    });
    document.querySelector('#volOpenSettingsBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openTarget?.('ms-settings:sound');
    });

    document.querySelector('#ccBrightnessSlider')?.addEventListener('input', (event) => {
      const pct = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
      const valEl = document.querySelector('#ccBrightnessVal');
      if (valEl) valEl.textContent = `${pct}%`;
      clearTimeout(brightnessSendTimer);
      brightnessSendTimer = setTimeout(() => {
        void globalScope.dockAPI?.setDisplayBrightness?.(pct).catch(() => null);
      }, 80);
    });
    document.querySelector('#ccTileAwake')?.addEventListener('click', () => void toggleKeepAwakeMode?.());
    document.querySelector('#ccTileTheme')?.addEventListener('click', async () => {
      await toggleSystemAndDockTheme?.();
      const sp = document.querySelector('#ccTileTheme span');
      if (sp) sp.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
    });
    document.querySelector('#ccTileWifi')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openTarget?.('ms-settings:network-wifi');
    });
    document.querySelector('#ccTileBluetooth')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openTarget?.('ms-settings:bluetooth');
    });

    document.querySelectorAll('[data-power-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.dataset.powerAct;
        if (!act) return;
        closeAllStatusFlyouts();
        await executePowerAction(act);
      });
    });
    document.querySelectorAll('[data-shutdown-min]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const mins = Number(btn.dataset.shutdownMin) || 30;
        const res = await globalScope.dockAPI?.scheduleShutdown?.(mins).catch(() => null);
        if (res?.message) showToast(res.message);
        else showToast(`已预约 ${mins} 分钟后关机`);
      });
    });
    document.querySelector('#ccShutdownCancelBtn')?.addEventListener('click', async () => {
      const res = await globalScope.dockAPI?.scheduleShutdown?.(0).catch(() => null);
      if (res?.message) showToast(res.message);
    });
    document.querySelector('#perfOpenTaskMgrBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openTarget?.('taskmgr.exe');
    });

    document.querySelector('#trayProxyBtn')?.addEventListener('click', ev => void openTrayProxyPopover({ anchorEl: ev.currentTarget, mode: 'all' }));
    document.querySelector('#tbTrayProxyBtn')?.addEventListener('click', ev => void openTrayProxyPopover({ anchorEl: ev.currentTarget, mode: 'all' }));
    document.querySelector('#trayProxyClose')?.addEventListener('click', () => closeAllStatusFlyouts());
    document.querySelector('#trayProxyResetPos')?.addEventListener('click', () => {
      saveTrayProxyCustomOffset(0, 0);
      positionTrayProxyPopover();
      scheduleReportHitRects();
    });
    document.querySelector('#trayProxyRefresh')?.addEventListener('click', () => void refreshTrayProxyList());
    document.querySelector('#trayProxyShowHidden')?.addEventListener('click', () => {
      setTrayProxyShowHidden?.(!getTrayProxyShowHidden?.());
      void refreshTrayProxyList();
    });
    document.querySelector('#trayLayoutSwitch')?.addEventListener('click', (ev) => {
      const btn = ev.target.closest?.('[data-tray-layout-btn]');
      if (!btn) return;
      ev.stopPropagation();
      setDockTrayLayout(btn.dataset.trayLayoutBtn, { silent: true });
    });
    trayProxyList?.addEventListener('wheel', (ev) => {
      if (trayProxyPopover?.dataset?.trayLayout !== 'horizontal') return;
      if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && trayProxyList.scrollWidth > trayProxyList.clientWidth + 1) {
        trayProxyList.scrollLeft += ev.deltaY;
        ev.preventDefault();
      }
    }, { passive: false });
    document.querySelector('#trayProxyOverflow')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void globalScope.dockAPI?.openNativeTrayOverflow?.();
    });

    (() => {
      const header = document.querySelector('#trayProxyHeader');
      if (!header || !trayProxyPopover || isTopBarWindow) return;
      let dragState = null;
      header.addEventListener('dblclick', (ev) => {
        if (ev.target.closest('button')) return;
        saveTrayProxyCustomOffset(0, 0);
        positionTrayProxyPopover();
        scheduleReportHitRects();
      });
      header.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.target.closest('button')) return;
        const geom = computeTrayProxyBasePosition();
        if (!geom) return;
        const rect = trayProxyPopover.getBoundingClientRect();
        dragState = {
          pointerId: ev.pointerId,
          startX: ev.clientX,
          startY: ev.clientY,
          startLeft: rect.left,
          startTop: rect.top,
          geom,
          moved: false,
        };
        trayProxyPopover.classList.add('is-dragging');
        try { header.setPointerCapture(ev.pointerId); } catch {}
        ev.preventDefault();
      });
      header.addEventListener('pointermove', (ev) => {
        if (!dragState || ev.pointerId !== dragState.pointerId) return;
        const dxMove = ev.clientX - dragState.startX;
        const dyMove = ev.clientY - dragState.startY;
        if (!dragState.moved && Math.hypot(dxMove, dyMove) < 3) return;
        dragState.moved = true;
        const { popW, popH, vw, vh, margin } = dragState.geom;
        const nextLeft = Math.max(margin, Math.min(vw - popW - margin, Math.round(dragState.startLeft + dxMove)));
        const nextTop = Math.max(margin, Math.min(vh - popH - margin, Math.round(dragState.startTop + dyMove)));
        trayProxyPopover.style.left = `${nextLeft}px`;
        trayProxyPopover.style.top = `${nextTop}px`;
        trayProxyPopover.style.right = 'auto';
        trayProxyPopover.style.bottom = 'auto';
      });
      const finishDrag = (ev) => {
        if (!dragState || ev.pointerId !== dragState.pointerId) return;
        const state = dragState;
        dragState = null;
        trayProxyPopover.classList.remove('is-dragging');
        try { header.releasePointerCapture(ev.pointerId); } catch {}
        if (state.moved) {
          const rect = trayProxyPopover.getBoundingClientRect();
          saveTrayProxyCustomOffset(rect.left - state.geom.baseLeft, rect.top - state.geom.baseTop);
          scheduleReportHitRects();
        }
      };
      header.addEventListener('pointerup', finishDrag);
      header.addEventListener('pointercancel', finishDrag);
    })();

    globalScope.addEventListener('resize', () => {
      if (trayProxyPopover && !trayProxyPopover.hidden) {
        positionTrayProxyPopover();
        scheduleReportHitRects();
      }
    });

    document.querySelector('#dropShelfClose')?.addEventListener('click', () => closeAllStatusFlyouts());
    document.querySelector('#dropShelfCopyAllBtn')?.addEventListener('click', async () => {
      const items = getDropShelfItems?.() || [];
      if (!items.length) { showToast('暂存架当前为空'); return; }
      const text = items.map(i => i.path).join('\n');
      try {
        if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(text);
        else await navigator.clipboard.writeText(text);
        showToast(`已复制全部 ${items.length} 条文件路径`);
      } catch { showToast('复制路径失败'); }
    });
    document.querySelector('#dropShelfPackZipBtn')?.addEventListener('click', async () => {
      const items = getDropShelfItems?.() || [];
      if (!items.length) { showToast('请先拖入文件到暂存架'); return; }
      if (!globalScope.dockAPI?.packShelfZip) { showToast('原生 ZIP 打包仅在桌面客户端可用'); return; }
      const btn = document.querySelector('#dropShelfPackZipBtn');
      if (btn) btn.disabled = true;
      try {
        const res = await globalScope.dockAPI.packShelfZip(items.map(i => i.path));
        if (res?.ok) {
          showToast(`已打包 ${res.fileCount || items.length} 个文件为 ZIP 并定位`);
          if (res.zipPath) void globalScope.dockAPI?.revealTarget?.(res.zipPath);
        } else {
          showToast(res?.message || '打包 ZIP 失败');
        }
      } catch {
        showToast('打包 ZIP 失败，请重试');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    document.querySelector('#dropShelfClearBtn')?.addEventListener('click', () => {
      const items = getDropShelfItems?.() || [];
      if (!items.length) return;
      saveDropShelfItems([]);
      showToast('已清空文件暂存中转架');
    });
    dropShelfPopover?.addEventListener('dragover', event => {
      if (!hasExternalFiles(event.dataTransfer)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      dropShelfPopover.classList.add('is-external-drop');
    });
    dropShelfPopover?.addEventListener('dragleave', event => {
      if (!dropShelfPopover.contains(event.relatedTarget)) dropShelfPopover.classList.remove('is-external-drop');
    });
    dropShelfPopover?.addEventListener('drop', async event => {
      event.preventDefault();
      dropShelfPopover.classList.remove('is-external-drop');
      const paths = extractDroppedPaths(event.dataTransfer);
      if (paths.length) addPathsToDropShelf(paths);
    });

    document.addEventListener('pointerdown', (event) => {
      if (!hasOpenStatusFlyout() || isContextMenuPending?.()) return;
      if (performance.now() - statusFlyoutOpenedAt < 140) return;
      if (event.target.closest('#trayProxyPopover, #calendarPopover, #volumePopover, #perfPopover, #focusHubPopover, #eyedropperPopover, #weatherPopover, #dropShelfPopover, #activeAppMenuPopover, #clipboardPopover, #glassStartMenuPopover, #startMenuButton, .start-menu-dock-item, #tbWinXBtn, #trayProxyBtn, #tbTrayProxyBtn, #tbActiveAppBtn, #tbClipboardBtn, #dropShelfButton, .drop-shelf-item, .dock-tray-folder, .dock-tray-more, .dock-clock-item, #dockFloatClock, #dockClockBtn, #systemTime, #tbClockBtn, #soundStatus, #tbSoundBtn, #sysMonitorStatus, #tbSysMonBtn, #focusStatusBtn, #tbFocusBtn, #tbColorPickerBtn, #screenColorPickerBtn, #weatherStatus, #tbWeatherBtn')) return;
      closeAllStatusFlyouts();
    });

    const syncClockOpenHighlight = (open) => {
      const active = Boolean(open);
      for (const el of document.querySelectorAll('#dockClockBtn, .dock-item[data-widget-kind="clock"] .dock-icon')) {
        el.classList.toggle('is-calendar-open', active);
      }
    };
    const unsubCalendarState = !isTopBarWindow && typeof globalScope.dockAPI?.onCalendarState === 'function'
      ? globalScope.dockAPI.onCalendarState(syncClockOpenHighlight)
      : null;

    return {
      hasOpenStatusFlyout,
      closeAllStatusFlyouts,
      openStatusFlyout,
      markStatusFlyoutOpened: () => { statusFlyoutOpenedAt = performance.now(); },
      setStartMenuExpandedHeight: (v) => { startMenuExpandedHeight = Boolean(v); },
      resolveLocalTrayIcon,
      positionTrayProxyPopover,
      refreshTrayProxyList,
      openTrayProxyPopover,
      toggleCalendarFlyout,
      paintVolumeUI,
      refreshSystemVolumeUI,
      toggleVolumeFlyout,
      recordPerfSample,
      renderPerfFlyout,
      togglePerfFlyout,
      getLastPerfSnap: () => lastPerfSnap,
      getPerfHistory: () => perfHistory,
      executePowerAction,
      dispose: () => {
        if (typeof unsubCalendarState === 'function') unsubCalendarState();
        clearTimeout(flyoutCloseTimer);
        flyoutCloseTimer = null;
        clearInterval(perfFlyoutTimer);
        perfFlyoutTimer = null;
        clearTimeout(volSendTimer);
        clearTimeout(brightnessSendTimer);
        for (const t of appMixerTimers.values()) clearTimeout(t);
        appMixerTimers.clear();
      },
    };
  }

  const api = Object.freeze({
    TRAY_ICON_ALIAS_GROUPS,
    trayIconAliasGroupOf,
    exeStemOf,
    trayKeyBasename,
    trayNormalizeTitleToken,
    trayEntryMatchInfo,
    trayStoredKeyMatchesEntry,
    buildSparkPoints,
    createTrayStatusPopoversUI,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeTrayStatusPopoversUI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
