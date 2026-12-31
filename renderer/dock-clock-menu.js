(function initLumeDockClockMenu(globalScope) {
  'use strict';

  const CLOCK_STYLE_LABELS = Object.freeze({
    'time-date': '时间 + 日期星期',
    'time-seconds': '时间 + 实时秒数',
    'time-only': '大字纯时间',
  });

  const CLOCK_POS_LABELS = Object.freeze({
    right: '程序坞最右侧',
    'before-tray': '设置图标旁',
    left: '程序坞最左侧',
    'float-right': '程序坞外右侧（独立方块）',
    'float-left': '程序坞外左侧（独立方块）',
  });

  const CLOCK_FONT_LABELS = Object.freeze({
    system: '系统默认',
    mono: '极客等宽数字',
    condensed: '修长紧凑表盘',
    rounded: '圆润现代无衬线',
    serif: '优雅报刊衬线',
    'neon-led': '赛博霓虹数码',
    hand: '手写随笔体',
  });

  function createDockClockMenuController(deps) {
    const {
      getSettings,
      activeLocale,
      persistPreferences,
      syncPreferenceControls,
      applyDockPreferences,
      renderDock,
      syncSystemInfoTimers,
      toggleCalendarFlyout,
      openSettings,
      showToast,
      setContextMenuPending,
    } = deps || {};

    function applyDockClockAction(action) {
      if (!action) return false;
      const settings = getSettings();
      if (action === 'open-calendar') {
        void toggleCalendarFlyout?.();
        return true;
      }
      if (action.startsWith('clock-style:')) {
        const nextStyle = action.slice('clock-style:'.length);
        if (nextStyle in CLOCK_STYLE_LABELS) {
          settings.dockClockStyle = nextStyle;
          persistPreferences?.();
          syncPreferenceControls?.();
          renderDock?.();
          syncSystemInfoTimers?.();
          showToast?.(`时间方块已切换为：${CLOCK_STYLE_LABELS[nextStyle]}`);
        }
        return true;
      }
      if (action.startsWith('clock-pos:')) {
        const nextPos = action.slice('clock-pos:'.length);
        if (nextPos in CLOCK_POS_LABELS) {
          settings.dockClockPosition = nextPos;
          persistPreferences?.();
          syncPreferenceControls?.();
          applyDockPreferences?.();
          renderDock?.();
          showToast?.(`时间方块位置已切换为：${CLOCK_POS_LABELS[nextPos]}`);
        }
        return true;
      }
      if (action.startsWith('clock-font:')) {
        const nextFont = action.slice('clock-font:'.length);
        if (nextFont in CLOCK_FONT_LABELS) {
          settings.dockClockFont = nextFont;
          persistPreferences?.();
          syncPreferenceControls?.();
          applyDockPreferences?.();
          showToast?.(`时钟字体已切换为：${CLOCK_FONT_LABELS[nextFont]}`);
        }
        return true;
      }
      if (action === 'open-date-settings') {
        void globalScope.dockAPI?.openTarget?.('ms-settings:dateandtime');
        return true;
      }
      if (action === 'open-clock-settings') {
        openSettings?.();
        return true;
      }
      if (action === 'hide-dock-clock') {
        settings.showDockClock = false;
        persistPreferences?.();
        syncPreferenceControls?.();
        applyDockPreferences?.();
        renderDock?.();
        syncSystemInfoTimers?.();
        showToast?.('已隐藏时间方块，可在设置中随时重新开启');
        return true;
      }
      return false;
    }

    async function handleDockClockContextMenu(x, y) {
      if (!globalScope.dockAPI?.showDockContextMenu) return;
      const settings = getSettings();
      setContextMenuPending?.(true);
      let action = null;
      try {
        const isTauri = Boolean(globalScope.__TAURI__);
        const dpr = isTauri ? (globalScope.devicePixelRatio || 1) : 1;
        const descriptor = {
          kind: 'dock-clock',
          clockStyle: settings.dockClockStyle || 'time-date',
          clockPosition: settings.dockClockPosition || 'right',
          clockFont: settings.dockClockFont || 'system',
          x,
          y,
        };
        const payload = isTauri
          ? { ...descriptor, x: Math.round(x * dpr), y: Math.round(y * dpr), isPhysical: true, lang: activeLocale?.() }
          : { ...descriptor, lang: activeLocale?.() };
        const result = await globalScope.dockAPI.showDockContextMenu(payload);
        action = result?.action || null;
      } catch {
        action = null;
      } finally {
        setContextMenuPending?.(false);
      }
      applyDockClockAction(action);
    }

    return {
      applyDockClockAction,
      handleDockClockContextMenu,
    };
  }

  const api = Object.freeze({
    CLOCK_STYLE_LABELS,
    CLOCK_POS_LABELS,
    CLOCK_FONT_LABELS,
    createDockClockMenuController,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeDockClockMenu = api;
    globalScope.createDockClockMenuController = createDockClockMenuController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
