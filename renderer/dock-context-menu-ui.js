(function initLumeDockContextMenuUI(globalScope) {
  'use strict';

  function buildDockBgDescriptor(profileState, settings, x, y, extra = {}) {
    return {
      kind: 'dock-bg',
      profiles: (profileState?.list || []).map((p) => ({
        id: p.id,
        name: p.name,
        active: p.id === profileState?.activeId,
      })),
      taskbarHidden: settings?.taskbarMode !== 'off',
      settingsInDock: settings?.showSettingsInDock === true,
      trayEnabled: settings?.showDockTray !== false,
      trayHiddenCount: Array.isArray(settings?.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0,
      x,
      y,
      ...extra,
    };
  }

  function buildDockContextDescriptor(ctx) {
    const {
      article,
      isSeparator,
      isRecycleBin,
      isDockClock,
      widgetKind,
      driveLetter,
      driveRoot,
      isTrayFolder,
      isApps,
      isSettings,
      runningGroup,
      item,
      itemWinGroup,
      items,
      profileState,
      settings,
      x,
      y,
    } = ctx || {};

    let descriptor;
    let iconTarget = item || null;
    if (!article) {
      descriptor = buildDockBgDescriptor(profileState, settings, x, y);
      iconTarget = null;
    } else if (isSeparator) {
      if (!item) {
        descriptor = buildDockBgDescriptor(profileState, settings, x, y);
        iconTarget = null;
      } else {
        descriptor = { kind: 'separator', x, y };
      }
    } else if (isDockClock) {
      descriptor = {
        kind: 'dock-clock',
        clockStyle: settings?.dockClockStyle || 'time-date',
        clockPosition: settings?.dockClockPosition || 'right',
        clockFont: settings?.dockClockFont || 'system',
        x,
        y,
      };
      iconTarget = null;
    } else if (widgetKind) {
      descriptor = { kind: 'dock-widget', widgetKind, x, y };
      iconTarget = null;
    } else if (isTrayFolder) {
      descriptor = { kind: 'tray-folder', trayLayout: settings?.dockTrayLayout || 'horizontal', x, y };
      iconTarget = null;
    } else if (driveLetter) {
      descriptor = { kind: 'removable-drive', target: driveRoot || `${driveLetter}\\`, x, y };
      iconTarget = null;
    } else if (isRecycleBin) {
      descriptor = { kind: 'recycle-bin', x, y };
      iconTarget = { id: 'recycle-bin', name: '回收站' };
    } else if (isApps) {
      descriptor = { kind: 'apps', x, y };
      iconTarget = { id: 'apps', name: '全部应用' };
    } else if (isSettings) {
      descriptor = buildDockBgDescriptor(profileState, settings, x, y, { kind: 'settings', settingsInDock: true });
      iconTarget = { id: 'settings', name: '设置' };
    } else if (runningGroup) {
      descriptor = {
        kind: 'running-app',
        name: runningGroup.appName,
        target: runningGroup.exe,
        windows: runningGroup.windows,
        x,
        y,
      };
      iconTarget = null;
    } else if (item && item.type === 'group') {
      descriptor = { kind: 'group', name: item.name, groupExpandMode: settings?.groupExpandMode || 'grid', x, y };
    } else if (item) {
      const groups = (items || []).filter((entry) => entry.type === 'group').map((g) => ({ id: g.id, name: g.name }));
      descriptor = { kind: 'item', name: item.name, target: item.target || '', windows: itemWinGroup?.windows || [], groups, x, y };
    } else {
      descriptor = buildDockBgDescriptor(profileState, settings, x, y);
      iconTarget = null;
    }
    return { descriptor, iconTarget };
  }

  function createDockContextMenuUI(deps) {
    const {
      dockContextHost,
      settingsPanel,
      dockTrayById,
      getOpenWindowsByExe,
      getSettings,
      getItems,
      getDismissedTargets,
      getProfileState,
      getGroupPopoverState,
      getContextMenuPending,
      setContextMenuPending,
      getLastPerfSnap,
      targetKey,
      commitItems,
      renderDock,
      renderManageList,
      isLauncherOpen,
      renderLauncher,
      openLauncher,
      openIconEditor,
      showToast,
      activeLocale,
      closeWindowPopover,
      closeFolderStack,
      closeGroupPopover,
      matchItemWindows,
      openTrayEntryContextMenu,
      openSettings,
      refreshOpenWindows,
      pinRunningApp,
      openItem,
      openGroupPopover,
      openGroupDialog,
      persistPreferences,
      syncPreferenceControls,
      applyDockPreferences,
      ungroupItem,
      toggleWeatherFlyout,
      toggleVolumeFlyout,
      toggleCalendarFlyout,
      togglePerfFlyout,
      refreshSystemVolumeUI,
      refreshWeather,
      syncSystemInfoTimers,
      moveItemToGroup,
      emptyRecycleBin,
      refreshRemovableDrives,
      openTrayProxyPopover,
      setDockTrayLayout,
      applyDockClockAction,
      applyTaskbarModePreference,
      executePowerAction,
      switchProfile,
    } = deps || {};

    function unpinDockItem(item) {
      if (!item) return false;
      const nextDismissed = new Set(getDismissedTargets());
      if (item.target) nextDismissed.add(targetKey(item.target));
      if (item.type === 'group') {
        for (const child of item.children || []) if (child.target) nextDismissed.add(targetKey(child.target));
        if (getGroupPopoverState()?.groupId === item.id) closeGroupPopover();
      }
      if (!commitItems(getItems().filter((entry) => entry.id !== item.id), nextDismissed)) return false;
      renderDock();
      if (settingsPanel?.classList?.contains('is-open')) renderManageList();
      if (isLauncherOpen?.()) renderLauncher?.({ preserveScroll: true });
      showToast(
        item.type === 'separator'
          ? '已移除分隔线'
          : item.type === 'group'
            ? `已移除分组 ${item.name}`
            : `已取消固定 ${item.name}，仍可在全部应用中找到`,
      );
      return true;
    }

    async function revealDockItem(item) {
      if (!item?.target) return;
      if (!globalScope.dockAPI?.revealTarget) {
        showToast('请在 Electron 应用中打开文件位置');
        return;
      }
      try {
        const result = await globalScope.dockAPI.revealTarget(item.target);
        if (!result.ok) showToast(result.message || '无法打开文件所在位置');
      } catch {
        showToast('无法打开文件所在位置');
      }
    }

    dockContextHost?.addEventListener('contextmenu', async (event) => {
      event.preventDefault();
      if (getContextMenuPending?.()) return;
      closeWindowPopover();
      closeFolderStack();
      closeGroupPopover();

      const settings = getSettings();
      const items = getItems();
      const profileState = getProfileState();
      const article = event.target.closest('.dock-item');
      const isSeparator = Boolean(article?.classList.contains('dock-separator'));
      const isRecycleBin = article?.dataset.systemId === 'recycle-bin';
      const isDockClock = Boolean(article?.dataset.dockClock);
      const widgetKind = article?.dataset.widgetKind || '';
      const driveLetter = article?.dataset.driveLetter || '';
      const driveRoot = article?.dataset.driveRoot || '';
      const isTrayFolder = Boolean(article?.dataset.trayFolder || article?.dataset.trayMore);
      const trayHolder = event.target.closest('[data-tray-id]');
      const trayEntry = trayHolder?.dataset.trayId ? dockTrayById.get(trayHolder.dataset.trayId) : null;
      const isApps = Boolean(article?.querySelector('#appsButton'));
      const isSettings = Boolean(article?.querySelector('#settingsButton'));
      const liveWindowsByExe = getOpenWindowsByExe?.();
      const runningGroup = article?.dataset.runningExe ? liveWindowsByExe?.get?.(article.dataset.runningExe) : null;
      const item = article?.dataset.id ? items.find((entry) => entry.id === article.dataset.id) : null;
      const itemWinGroup = item ? matchItemWindows(item) : null;

      if (trayEntry) {
        await openTrayEntryContextMenu(trayEntry, event, { anchorEl: trayHolder || article, fromFlyout: false });
        return;
      }

      const rect = (article || dockContextHost).getBoundingClientRect();
      const x = event.clientX || Math.round(rect.left + rect.width / 2);
      const y = event.clientY || Math.round(rect.top + rect.height / 2);
      const { descriptor, iconTarget } = buildDockContextDescriptor({
        article,
        isSeparator,
        isRecycleBin,
        isDockClock,
        widgetKind,
        driveLetter,
        driveRoot,
        isTrayFolder,
        isApps,
        isSettings,
        runningGroup,
        item,
        itemWinGroup,
        items,
        profileState,
        settings,
        x,
        y,
      });

      if (!globalScope.dockAPI?.showDockContextMenu) {
        if (!article) {
          openSettings();
          return;
        }
        if (!isSeparator && !isRecycleBin && iconTarget) void openIconEditor(iconTarget);
        return;
      }

      setContextMenuPending(true);
      let action = null;
      try {
        const isTauri = Boolean(globalScope.__TAURI__);
        const dpr = isTauri ? (globalScope.devicePixelRatio || 1) : 1;
        const payload = isTauri
          ? { ...descriptor, x: Math.round(descriptor.x * dpr), y: Math.round(descriptor.y * dpr), isPhysical: true, lang: activeLocale() }
          : { ...descriptor, lang: activeLocale() };
        const result = await globalScope.dockAPI.showDockContextMenu(payload);
        action = result?.action || null;
      } catch {
        action = null;
      } finally {
        setContextMenuPending(false);
      }

      if (!action) return;
      if (action.startsWith('focus-window:')) {
        const hwnd = action.slice('focus-window:'.length);
        const res = await globalScope.dockAPI?.windowAction?.({ action: 'activate', hwnd }).catch(() => null);
        if (!res?.ok && res?.message) showToast(res.message);
        else setTimeout(() => void refreshOpenWindows(), 180);
      } else if (action === 'close-all-windows') {
        const liveGroup = runningGroup
          ? (getOpenWindowsByExe?.()?.get?.(runningGroup.exe) || runningGroup)
          : (item ? (matchItemWindows(item) || itemWinGroup) : itemWinGroup);
        const hwnds = [...new Set([
          ...(liveGroup?.windows || []).map((w) => w.hwnd),
          ...((runningGroup || itemWinGroup)?.windows || []).map((w) => w.hwnd),
        ].filter(Boolean))];
        if (hwnds.length) {
          const res = await globalScope.dockAPI?.windowAction?.({ action: 'close-all', hwnds }).catch(() => null);
          if (res?.message) showToast(res.message);
          if (res?.ok) setTimeout(() => void refreshOpenWindows(), 260);
        } else {
          showToast('未找到可关闭的窗口');
        }
      } else if (action === 'pin-running' && runningGroup) {
        pinRunningApp(runningGroup);
      } else if (action === 'open-running' && runningGroup) {
        const res = await globalScope.dockAPI?.openTarget?.(runningGroup.exe).catch(() => null);
        if (!res?.ok && res?.message) showToast(res.message);
        else setTimeout(() => void refreshOpenWindows(), 450);
      } else if (action === 'reveal-running' && runningGroup) {
        void revealDockItem({ target: runningGroup.exe });
      } else if (action === 'open' && item) void openItem(item.id, { direct: true, forceNew: true });
      else if (action === 'open-group' && item?.type === 'group') openGroupPopover(item.id);
      else if (action === 'rename-group' && item?.type === 'group') openGroupDialog({ mode: 'rename', groupId: item.id });
      else if (action === 'toggle-group-expand-mode' && item?.type === 'group') {
        const s = getSettings();
        s.groupExpandMode = s.groupExpandMode === 'subdock' ? 'grid' : 'subdock';
        persistPreferences();
        syncPreferenceControls();
        applyDockPreferences();
        openGroupPopover(item.id);
        showToast(s.groupExpandMode === 'subdock' ? '已切换为子坞条 (Sub-Dock) 展开模式' : '已切换为网格弹窗展开模式');
      } else if (action === 'ungroup' && item?.type === 'group') ungroupItem(item.id);
      else if (action === 'open-widget-detail' && widgetKind) {
        if (widgetKind === 'weather') void toggleWeatherFlyout();
        else if (widgetKind === 'volume') void toggleVolumeFlyout();
        else if (widgetKind === 'clock') void toggleCalendarFlyout();
        else if (widgetKind === 'battery') void globalScope.dockAPI?.openTarget?.('ms-settings:powersleep');
        else void togglePerfFlyout();
      } else if (action === 'toggle-mute') {
        if (globalScope.dockAPI?.adjustVolume) {
          void Promise.resolve(globalScope.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
        }
      } else if (action === 'open-sound-settings') void globalScope.dockAPI?.openTarget?.('ms-settings:sound');
      else if (action === 'open-power-settings') void globalScope.dockAPI?.openTarget?.('ms-settings:powersleep');
      else if (action === 'open-disk-root' || action === 'open-this-pc') {
        const driveRootPath = `${String(getLastPerfSnap?.()?.diskDrive || 'C:').replace(/\\+$/, '')}\\`;
        void globalScope.dockAPI?.openTarget?.(driveRootPath);
      } else if (action === 'open-storage-settings') void globalScope.dockAPI?.openTarget?.('ms-settings:storagesense');
      else if (action === 'open-datetime-settings' || action === 'open-date-settings') void globalScope.dockAPI?.openTarget?.('ms-settings:dateandtime');
      else if (action === 'open-taskmgr') void globalScope.dockAPI?.openTarget?.('taskmgr.exe');
      else if (action === 'refresh-weather') void refreshWeather({ force: true, silent: false });
      else if (action === 'open-widget-settings') {
        openSettings();
        globalScope.selectSettingsTab?.('modules');
      } else if (action === 'hide-widget' && widgetKind) {
        const keyMap = {
          cpu: 'dockWidgetCpu',
          ram: 'dockWidgetRam',
          net: 'dockWidgetNet',
          weather: 'dockWidgetWeather',
          battery: 'dockWidgetBattery',
          volume: 'dockWidgetVolume',
          disk: 'dockWidgetDisk',
          clock: 'dockWidgetClock',
        };
        const settingKey = keyMap[widgetKind];
        if (settingKey) {
          getSettings()[settingKey] = false;
          persistPreferences();
          syncPreferenceControls();
          renderDock();
          syncSystemInfoTimers();
          showToast('已隐藏该仪表盘图标，可随时在“模块与启动台”重新开启');
        }
      } else if (action.startsWith('move-to-group:') && item && item.type !== 'group') moveItemToGroup(item.id, action.slice('move-to-group:'.length));
      else if (action === 'move-to-new-group' && item && item.type !== 'group') openGroupDialog({ mode: 'create', initialItemId: item.id });
      else if (action === 'reveal' && item) void revealDockItem(item);
      else if (action === 'edit-icon' && iconTarget) void openIconEditor(iconTarget);
      else if ((action === 'unpin' || action === 'remove-separator') && item) unpinDockItem(item);
      else if (action === 'open-recycle-bin') void globalScope.dockAPI?.openRecycleBin?.();
      else if (action === 'empty-recycle-bin') void emptyRecycleBin();
      else if (action === 'open-drive' && driveRoot) void globalScope.dockAPI?.openTarget?.(driveRoot);
      else if (action === 'eject-drive' && driveLetter) {
        const res = await globalScope.dockAPI?.ejectRemovableDrive?.(driveLetter).catch(() => null);
        if (res?.message) showToast(res.message);
        else showToast(res?.ok ? `已安全弹出 ${driveLetter}` : `弹出 ${driveLetter} 失败`);
        if (res?.ok) setTimeout(() => void refreshRemovableDrives(true), 250);
      } else if (action === 'open-tray-drawer') {
        const anchorEl = document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id]');
        void openTrayProxyPopover({ anchorEl, mode: 'all' });
      } else if (action === 'toggle-tray-badge') {
        const s = getSettings();
        s.showTrayCountBadge = !s.showTrayCountBadge;
        persistPreferences();
        syncPreferenceControls();
        renderDock();
        showToast(s.showTrayCountBadge ? '已开启托盘数量角标' : '已隐藏托盘数量角标');
      } else if (action === 'toggle-tray-mode') {
        const s = getSettings();
        s.dockTrayMode = s.dockTrayMode === 'collapsed' ? 'expanded' : 'collapsed';
        s.showDockTray = s.dockTrayMode !== 'off';
        persistPreferences();
        syncPreferenceControls();
        renderDock();
        showToast(s.dockTrayMode === 'collapsed' ? '托盘区已切换为折叠收纳模式' : '托盘区已切换为平铺展开模式');
      } else if (action.startsWith('tray-layout:')) {
        setDockTrayLayout(action.slice('tray-layout:'.length));
      } else if (action === 'open-tray-overflow') {
        void globalScope.dockAPI?.openNativeTrayOverflow?.();
      } else if (applyDockClockAction(action)) {
        return;
      } else if (action === 'open-apps') void openLauncher();
      else if (action === 'open-winx-menu') void globalScope.dockAPI?.openWinXMenu?.();
      else if (action === 'open-task-view') void globalScope.dockAPI?.openTaskView?.();
      else if (action === 'restore-taskbar') void applyTaskbarModePreference('off');
      else if (action.startsWith('power:')) {
        void executePowerAction(action.slice('power:'.length));
      } else if (action.startsWith('switch-profile:')) {
        switchProfile(action.slice('switch-profile:'.length));
      } else if (action === 'opened-recent') {
        setTimeout(() => void refreshOpenWindows(), 420);
      } else if (action === 'toggle-settings-in-dock') {
        const s = getSettings();
        s.showSettingsInDock = !s.showSettingsInDock;
        syncPreferenceControls();
        persistPreferences();
        renderDock();
        showToast(
          s.showSettingsInDock
            ? '已在程序坞显示设置图标'
            : '已隐藏程序坞设置图标（右键程序坞随时可打开设置）',
        );
      } else if (action === 'open-settings') openSettings();
    });

    return {
      unpinDockItem,
      revealDockItem,
    };
  }

  const api = Object.freeze({
    buildDockContextDescriptor,
    createDockContextMenuUI,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeDockContextMenuUI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
