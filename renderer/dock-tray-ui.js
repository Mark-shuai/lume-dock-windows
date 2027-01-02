(function initLumeDockTrayUI(globalScope) {
  'use strict';

  const DOCK_TRAY_INLINE_LIMIT = 8;
  const DOCK_TRAY_STACK_MAX_ICON_SIZE = 36;

  function isTrayTwoRowStackActive(cfg) {
    const layout = cfg?.dockTrayLayout || 'horizontal';
    const sz = Number(cfg?.dockTrayIconSize) || 36;
    return layout === 'vertical' && sz <= DOCK_TRAY_STACK_MAX_ICON_SIZE;
  }

  function getEffectiveTrayInlineLimit(cfg) {
    if (isTrayTwoRowStackActive(cfg)) return DOCK_TRAY_INLINE_LIMIT;
    const sz = Number(cfg?.dockTrayIconSize) || 36;
    if (sz >= 48) return 5;
    if (sz >= 40) return 6;
    return DOCK_TRAY_INLINE_LIMIT;
  }

  function trayEntryHideKey(entry) {
    const target = String(entry?.target || '').trim();
    if (target) {
      const base = target.replace(/\//g, '\\').split('\\').pop()?.trim().toLowerCase() || '';
      if (base) return base;
    }
    return String(entry?.name || '').trim().toLowerCase();
  }

  function trayNormalizeTitleToken(raw) {
    return String(raw || '')
      .trim()
      .split(/\r?\n/)[0]
      .split(/\s[-—·|]\s|\s*\(|\s*（|[:：]/)[0]
      .trim()
      .toLowerCase();
  }

  function createDockTrayUI(deps = {}) {
    const {
      isSettingsWindow,
      isTopBarWindow,
      getSettings,
      getItems,
      getLibraryItems,
      getDockTrayItems,
      setDockTrayItems,
      getDockTraySignature,
      setDockTraySignature,
      getDockTrayPending,
      setDockTrayPending,
      getTrayProxyPopover,
      getTrayProxyList,
      setTrayProxyShowHidden,
      getOpenWindows,
      getOpenWindowsByExe,
      getOpenWindowsByBase,
      getResolvedTargetExes,
      getPinnedIdentityKeys,
      getGenericSharedExes,
      getMultiAccountExes,
      flattenPinnedApps,
      hasPinnedTarget,
      targetKey,
      exeBasename,
      appInstallDirPrefix,
      resolveLocalTrayIcon,
      positionTrayProxyPopover,
      refreshTrayProxyList,
      persistPreferences,
      syncPreferenceControls,
      applyDockPreferences,
      renderDock,
      scheduleReportHitRects,
      isForegroundActive,
      activeLocale,
      showToast,
    } = deps;

    let settingsTrayCache = [];
    let settingsTrayRefreshPending = false;

    function trayEntryMatchInfo(entry) {
      return globalScope.lumeTrayStatusPopoversUI?.trayEntryMatchInfo?.(entry, {
        libraryItems: getLibraryItems(),
        pinnedApps: flattenPinnedApps(getItems()),
      }) || { tokens: new Set([trayEntryHideKey(entry)].filter(Boolean)), words: new Set(), compacts: new Set(), aliases: new Set() };
    }

    function trayStoredKeyMatchesEntry(storedKey, entry, info = null) {
      if (globalScope.lumeTrayStatusPopoversUI?.trayStoredKeyMatchesEntry) {
        return globalScope.lumeTrayStatusPopoversUI.trayStoredKeyMatchesEntry(storedKey, entry, {
          info,
          libraryItems: getLibraryItems(),
          pinnedApps: flattenPinnedApps(getItems()),
        });
      }
      const raw = String(storedKey || '').trim().toLowerCase();
      const key = trayEntryHideKey(entry);
      const nameKey = String(entry?.name || '').trim().toLowerCase();
      return Boolean(raw) && (raw === key || raw === nameKey);
    }

    function isTrayEntryHidden(entry) {
      const settings = getSettings();
      const hiddenList = Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps : [];
      if (!hiddenList.length) return false;
      const info = trayEntryMatchInfo(entry);
      return hiddenList.some(k => trayStoredKeyMatchesEntry(k, entry, info));
    }

    function isTrayEntryPinned(entry) {
      const settings = getSettings();
      const pinnedList = Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : [];
      if (!pinnedList.length) return false;
      const info = trayEntryMatchInfo(entry);
      return pinnedList.some(k => trayStoredKeyMatchesEntry(k, entry, info));
    }

    function isTrayEntryAlreadyOnDock(entry) {
      const openWindowsByExe = getOpenWindowsByExe();
      const openWindowsByBase = getOpenWindowsByBase();
      const resolvedTargetExes = getResolvedTargetExes();
      const pinnedIdentityKeys = getPinnedIdentityKeys();
      const GENERIC_SHARED_EXES = getGenericSharedExes();
      const items = getItems();
      const rawTarget = String(entry?.target || '').trim();
      const targetExe = rawTarget ? targetKey(rawTarget) : '';
      const targetBase = rawTarget ? exeBasename(rawTarget) : '';
      const targetDir = rawTarget ? appInstallDirPrefix(rawTarget) : '';
      if (targetExe) {
        if (hasPinnedTarget(rawTarget) || openWindowsByExe.has(targetExe)) return true;
        if (targetBase && targetBase.endsWith('.exe') && !GENERIC_SHARED_EXES.has(targetBase) && openWindowsByBase.has(targetBase)) {
          return true;
        }
        const pinnedList = flattenPinnedApps(items);
        for (const pinned of pinnedList) {
          if (!pinned?.target) continue;
          const pk = targetKey(pinned.target);
          const resolved = resolvedTargetExes.get(pk) || '';
          if (resolved && resolved === targetExe) return true;
          const idKeys = pinnedIdentityKeys.get(pk);
          if (idKeys && idKeys.has(`exe:${targetExe}`)) return true;
          const pinnedExe = resolved || (/\.exe$/i.test(pinned.target) ? pinned.target : '');
          const pinnedBase = exeBasename(pinnedExe || pinned.target);
          if (targetBase && targetBase.endsWith('.exe') && !GENERIC_SHARED_EXES.has(targetBase) && pinnedBase === targetBase) {
            return true;
          }
          if (targetDir && pinnedExe) {
            const pinnedDir = appInstallDirPrefix(pinnedExe);
            if (pinnedDir && pinnedDir === targetDir) return true;
          }
        }
      }
      const cleanName = trayNormalizeTitleToken(entry?.name);
      if (!targetExe && cleanName && cleanName.length >= 2) {
        for (const pinned of flattenPinnedApps(items)) {
          const pn = trayNormalizeTitleToken(pinned?.name);
          if (pn && pn === cleanName) return true;
        }
        for (const group of openWindowsByExe.values()) {
          const gn = trayNormalizeTitleToken(group?.appName);
          if (gn && gn === cleanName) return true;
        }
      }
      return false;
    }

    function computeVisibleDockTrayItems(sourceList = getDockTrayItems(), { respectMode = true } = {}) {
      const settings = getSettings();
      if (respectMode && (!settings.showDockTray || settings.dockTrayMode === 'off')) return [];
      const raw = Array.isArray(sourceList) ? sourceList : [];
      if (!raw.length) return [];

      const openWindows = getOpenWindows();
      const GENERIC_SHARED_EXES = getGenericSharedExes();
      const MULTI_ACCOUNT_EXES = getMultiAccountExes();
      const openPids = new Set(openWindows.map(w => Number(w?.pid) || 0).filter(p => p > 0));
      const multiInstanceCountByBase = new Map();
      const countBase = (base, token) => {
        if (!base || !MULTI_ACCOUNT_EXES.has(base)) return;
        if (!multiInstanceCountByBase.has(base)) multiInstanceCountByBase.set(base, new Set());
        multiInstanceCountByBase.get(base).add(token);
      };
      for (const w of openWindows) {
        const b = exeBasename(w?.exe || '');
        if (b && MULTI_ACCOUNT_EXES.has(b)) countBase(b, `pid:${Number(w.pid) || w.hwnd}`);
      }
      for (const entry of raw) {
        if (!entry?.name || isTrayEntryHidden(entry)) continue;
        const b = entry.target ? exeBasename(entry.target) : '';
        if (b && MULTI_ACCOUNT_EXES.has(b)) {
          const tok = Number(entry.pid) > 0
            ? `pid:${entry.pid}`
            : (entry.hwnd ? `hwnd:${entry.hwnd}` : `name:${entry.name.trim().toLowerCase()}`);
          countBase(b, tok);
        }
      }

      const visible = [];
      const seenKeys = new Set();
      for (const entry of raw) {
        if (!entry?.name) continue;
        if (isTrayEntryHidden(entry)) continue;
        const base = entry.target ? exeBasename(entry.target) : '';
        const isMultiNow = Boolean(base && (multiInstanceCountByBase.get(base)?.size || 0) > 1);
        if (isMultiNow) {
          if (Number(entry.pid) > 0 && openPids.has(Number(entry.pid))) continue;
        } else if (isTrayEntryAlreadyOnDock(entry)) {
          continue;
        }
        const dedup = isMultiNow
          ? (Number(entry.pid) > 0
            ? `pid:${entry.pid}`
            : (entry.hwnd ? `hwnd:${entry.hwnd}` : `multi:${base}:${entry.name.trim().toLowerCase()}`))
          : ((base && base.endsWith('.exe') && !GENERIC_SHARED_EXES.has(base))
            ? `exe:${base}`
            : `name:${trayNormalizeTitleToken(entry.name) || entry.name.trim().toLowerCase()}`);
        if (seenKeys.has(dedup)) continue;
        seenKeys.add(dedup);
        visible.push(entry);
      }
      const pinnedList = Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : [];
      if (pinnedList.length && visible.length > 1) {
        const pinRank = (entry) => {
          const info = trayEntryMatchInfo(entry);
          const idx = pinnedList.findIndex(k => trayStoredKeyMatchesEntry(k, entry, info));
          return idx >= 0 ? idx : 9999;
        };
        visible.sort((a, b) => pinRank(a) - pinRank(b));
      }
      return visible;
    }

    function isTrayEntryShownOnDock(entry, visibleList = null) {
      const settings = getSettings();
      const mode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
      if (mode === 'off' || isTrayEntryHidden(entry)) return false;
      if (mode === 'collapsed') return isTrayEntryPinned(entry);
      const list = Array.isArray(visibleList) ? visibleList : computeVisibleDockTrayItems(getDockTrayItems(), { respectMode: false });
      const key = trayEntryHideKey(entry);
      const pid = Number(entry?.pid) || 0;
      let idx = list.findIndex(e => trayEntryHideKey(e) === key && (Number(e?.pid) || 0) === pid);
      if (idx < 0) idx = list.findIndex(e => trayEntryHideKey(e) === key || trayStoredKeyMatchesEntry(key, e));
      return idx >= 0 ? idx < getEffectiveTrayInlineLimit(settings) : true;
    }

    function syncTrayProxyLayoutUi() {
      const trayProxyPopover = getTrayProxyPopover?.();
      const trayProxyList = getTrayProxyList?.();
      if (!trayProxyPopover) return;
      const settings = getSettings();
      const layout = ['horizontal', 'vertical', 'grid'].includes(settings.dockTrayLayout) ? settings.dockTrayLayout : 'horizontal';
      trayProxyPopover.dataset.trayLayout = layout;
      const isEn = activeLocale() === 'en-US';
      trayProxyPopover.querySelectorAll('[data-tray-layout-btn]').forEach(btn => {
        const active = btn.dataset.trayLayoutBtn === layout;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      const hintEl = document.querySelector('#trayProxyHint');
      if (hintEl) {
        hintEl.textContent = isEn
          ? 'Click to open app · Toggle switch to show on Dock'
          : '点击唤起应用 · 右侧开关控制是否显示在 Dock';
        const hasItems = Boolean(trayProxyList && trayProxyList.children.length > 0);
        hintEl.hidden = layout !== 'vertical' || !hasItems;
      }
    }

    function setDockTrayLayout(nextLayout, { silent = false } = {}) {
      const settings = getSettings();
      const trayProxyPopover = getTrayProxyPopover?.();
      const trayProxyList = getTrayProxyList?.();
      const layout = ['horizontal', 'vertical', 'grid'].includes(nextLayout) ? nextLayout : 'horizontal';
      if (settings.dockTrayLayout === layout) {
        syncTrayProxyLayoutUi();
        return layout;
      }
      settings.dockTrayLayout = layout;
      persistPreferences();
      syncPreferenceControls();
      applyDockPreferences();
      renderDock();
      syncTrayProxyLayoutUi();
      if (!trayProxyPopover?.hidden) {
        if (isTopBarWindow) {
          const topH = layout === 'vertical' ? 404 : (layout === 'horizontal' ? 160 : 340);
          void globalScope.dockAPI?.setTopBarHeight?.(topH);
        }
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
      }
      if (!silent) {
        const isEn = activeLocale() === 'en-US';
        const labels = isEn
          ? { horizontal: 'Horizontal glass bar', vertical: 'Vertical list & 2-row stack', grid: 'Compact 4-column grid' }
          : { horizontal: '横向排列（单行玻璃胶囊）', vertical: '竖向排列（双行竖叠 / 开关列表）', grid: '紧凑宫格（4 列图标）' };
        showToast(isEn ? `Tray layout: ${labels[layout]}` : `托盘按钮已切换为${labels[layout]}`);
      }
      return layout;
    }

    function setTrayEntryDockVisible(entry, show, { silent = false } = {}) {
      const key = trayEntryHideKey(entry);
      if (!key) return false;
      const settings = getSettings();
      const trayProxyPopover = getTrayProxyPopover?.();
      const info = trayEntryMatchInfo(entry);
      const mode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
      const curHidden = Array.isArray(settings.hiddenTrayApps) ? [...settings.hiddenTrayApps] : [];
      const curPinned = Array.isArray(settings.pinnedTrayApps) ? [...settings.pinnedTrayApps] : [];
      if (show) {
        settings.hiddenTrayApps = curHidden.filter(k => !trayStoredKeyMatchesEntry(k, entry, info));
        settings.pinnedTrayApps = [key, ...curPinned.filter(k => !trayStoredKeyMatchesEntry(k, entry, info))].slice(0, 64);
      } else {
        settings.pinnedTrayApps = curPinned.filter(k => !trayStoredKeyMatchesEntry(k, entry, info));
        if (mode === 'expanded') {
          settings.hiddenTrayApps = [...new Set([...curHidden.filter(k => !trayStoredKeyMatchesEntry(k, entry, info)), key])].slice(0, 64);
          if (!trayProxyPopover?.hidden) setTrayProxyShowHidden?.(true);
        }
      }
      persistPreferences();
      syncPreferenceControls();
      renderDock();
      if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
      if (!silent) {
        const isEn = activeLocale() === 'en-US';
        showToast(show
          ? (isEn ? `Showing "${entry.name}" on Dock` : `已将「${entry.name}」显示在程序坞上`)
          : (isEn ? `Moved "${entry.name}" to tray drawer` : `已将「${entry.name}」收起至托盘抽屉`));
      }
      return show;
    }

    function renderSettingsTrayAppsList(sourceList = null) {
      const container = document.querySelector('#settingsTrayAppsList');
      const countEl = document.querySelector('#settingsTrayAppsCount');
      const summaryTitle = document.querySelector('#settingsTrayAppsSummaryTitle');
      if (!container) return;
      const isEn = activeLocale() === 'en-US';
      if (summaryTitle) {
        summaryTitle.textContent = isEn ? 'Choose Tray Apps Shown on Dock' : '自选显示到 Dock 的后台托盘任务';
      }
      const raw = Array.isArray(sourceList)
        ? sourceList
        : (settingsTrayCache.length ? settingsTrayCache : getDockTrayItems());
      const activeTray = computeVisibleDockTrayItems(raw, { respectMode: false });
      const seenKeys = new Set(activeTray.map(e => `${trayEntryHideKey(e)}|${Number(e?.pid) || 0}`));
      const hiddenOnly = (Array.isArray(raw) ? raw : []).filter(e => {
        if (!e?.name || !isTrayEntryHidden(e)) return false;
        const k = `${trayEntryHideKey(e)}|${Number(e?.pid) || 0}`;
        if (seenKeys.has(k)) return false;
        seenKeys.add(k);
        return true;
      });
      const merged = [...activeTray, ...hiddenOnly];
      const shownCount = merged.filter(e => isTrayEntryShownOnDock(e, activeTray)).length;
      if (countEl) {
        countEl.textContent = merged.length > 0 ? `${shownCount}/${merged.length}` : '0';
      }
      container.replaceChildren();
      if (!merged.length) {
        const empty = document.createElement('p');
        empty.className = 'settings-tray-apps-empty';
        empty.textContent = isEn
          ? 'No background tray apps detected yet. You can also toggle each app directly inside the Dock tray popover (Vertical view).'
          : '当前未检测到额外后台托盘任务；也可直接在程序坞托盘浮窗切至「竖向排列」逐项开关。';
        container.appendChild(empty);
        return;
      }
      for (const entry of merged) {
        const row = document.createElement('label');
        row.className = 'settings-tray-app-row';
        const iconWrap = document.createElement('span');
        iconWrap.className = 'settings-tray-app-icon';
        const iconSrc = resolveLocalTrayIcon(entry);
        if (iconSrc) {
          const img = document.createElement('img');
          img.src = iconSrc;
          img.alt = '';
          iconWrap.appendChild(img);
        } else {
          const badge = document.createElement('span');
          badge.className = 'settings-tray-app-badge';
          badge.textContent = (entry.name || '?').slice(0, 1).toUpperCase();
          iconWrap.appendChild(badge);
        }
        const nameEl = document.createElement('span');
        nameEl.className = 'settings-tray-app-name';
        nameEl.textContent = entry.name;
        const sw = document.createElement('input');
        sw.type = 'checkbox';
        sw.className = 'switch';
        sw.checked = isTrayEntryShownOnDock(entry, activeTray);
        sw.setAttribute('aria-label', isEn ? `Show ${entry.name} on Dock` : `在程序坞显示 ${entry.name}`);
        sw.addEventListener('change', () => {
          setTrayEntryDockVisible(entry, sw.checked);
        });
        row.appendChild(iconWrap);
        row.appendChild(nameEl);
        row.appendChild(sw);
        container.appendChild(row);
      }
    }

    async function refreshSettingsTrayApps() {
      if (settingsTrayRefreshPending || !globalScope.dockAPI?.listSystemTrayIcons) {
        renderSettingsTrayAppsList();
        return;
      }
      settingsTrayRefreshPending = true;
      try {
        const res = await globalScope.dockAPI.listSystemTrayIcons();
        settingsTrayCache = Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
        renderSettingsTrayAppsList(settingsTrayCache);
      } catch {
        renderSettingsTrayAppsList();
      } finally {
        settingsTrayRefreshPending = false;
      }
    }

    function toggleHideTrayEntry(entry) {
      const key = trayEntryHideKey(entry);
      if (!key) return false;
      const settings = getSettings();
      const trayProxyPopover = getTrayProxyPopover?.();
      const info = trayEntryMatchInfo(entry);
      const cur = Array.isArray(settings.hiddenTrayApps) ? [...settings.hiddenTrayApps] : [];
      const already = cur.some(k => trayStoredKeyMatchesEntry(k, entry, info));
      if (already) {
        settings.hiddenTrayApps = cur.filter(k => !trayStoredKeyMatchesEntry(k, entry, info));
        persistPreferences();
        syncPreferenceControls();
        renderDock();
        if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
        showToast(`已取消隐藏「${entry.name}」`);
        return false;
      }
      settings.hiddenTrayApps = [...new Set([...cur.filter(k => !trayStoredKeyMatchesEntry(k, entry, info)), key])].slice(0, 64);
      settings.pinnedTrayApps = (Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : []).filter(k => !trayStoredKeyMatchesEntry(k, entry, info));
      persistPreferences();
      syncPreferenceControls();
      renderDock();
      if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
      showToast(`已从托盘区隐藏「${entry.name}」，可在设置中一键恢复`);
      return true;
    }

    async function refreshDockTray(force = false) {
      const settings = getSettings();
      if (isSettingsWindow || (!force && (!settings.showDockTray || !isForegroundActive())) || getDockTrayPending() || !globalScope.dockAPI?.listSystemTrayIcons) return;
      setDockTrayPending(true);
      try {
        const res = await globalScope.dockAPI.listSystemTrayIcons();
        const next = settings.showDockTray && Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
        const sig = next.map(t => `${t.name}|${t.source}|${t.target || ''}|${t.runningHidden ? 1 : 0}|${t.icon ? 1 : 0}|${resolveLocalTrayIcon(t) ? 1 : 0}|${isTrayEntryPinned(t) ? 1 : 0}|${isTrayEntryHidden(t) ? 1 : 0}`).join(';');
        if (sig !== getDockTraySignature()) {
          setDockTrayItems(next);
          setDockTraySignature(sig);
          renderDock();
        }
      } catch {}
      finally { setDockTrayPending(false); }
    }

    return {
      isTrayTwoRowStackActive: (cfg) => isTrayTwoRowStackActive(cfg || getSettings()),
      getEffectiveTrayInlineLimit: (cfg) => getEffectiveTrayInlineLimit(cfg || getSettings()),
      trayEntryHideKey,
      trayEntryMatchInfo,
      trayStoredKeyMatchesEntry,
      isTrayEntryHidden,
      isTrayEntryPinned,
      isTrayEntryShownOnDock,
      syncTrayProxyLayoutUi,
      setDockTrayLayout,
      setTrayEntryDockVisible,
      renderSettingsTrayAppsList,
      refreshSettingsTrayApps,
      toggleHideTrayEntry,
      trayNormalizeTitleToken,
      isTrayEntryAlreadyOnDock,
      computeVisibleDockTrayItems,
      refreshDockTray,
      getSettingsTrayCache: () => settingsTrayCache,
    };
  }

  const api = {
    DOCK_TRAY_INLINE_LIMIT,
    DOCK_TRAY_STACK_MAX_ICON_SIZE,
    isTrayTwoRowStackActive,
    getEffectiveTrayInlineLimit,
    trayEntryHideKey,
    trayNormalizeTitleToken,
    createDockTrayUI,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeDockTrayUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
