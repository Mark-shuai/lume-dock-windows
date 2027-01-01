(function initLumeTopBarUI(globalScope) {
  'use strict';

  function createTopBarUI(deps = {}) {
    const {
      activeAppMenuPopover,
      getSettings,
      activeLocale,
      boundedString,
      toggleGlassStartMenu,
      toggleCalendarFlyout,
      togglePerfFlyout,
      toggleVolumeFlyout,
      handleVolumeWheel,
      refreshSystemVolumeUI,
      togglePresentationMode,
      toggleSystemAndDockTheme,
      openStatusFlyout,
      closeAllStatusFlyouts,
      showToast,
      lumeConfirm,
      updateSystemTime,
      getLyricsLines,
      getLyricsIndex,
      resolveLocalTrayIcon,
      recordPerfSample,
      formatCompactRate,
      isPowerPaused,
      isGameModeActive,
    } = deps;

    const tbWinX = document.querySelector('#tbWinXBtn');
    tbWinX?.addEventListener('click', () => {
      if (getSettings().glassStartMenu) void toggleGlassStartMenu();
      else void globalScope.dockAPI?.openWinXMenu?.();
    });
    tbWinX?.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      void globalScope.dockAPI?.openWinXMenu?.();
    });
    document.querySelector('#tbNotifBtn')?.addEventListener('click', () => void globalScope.dockAPI?.toggleNotificationsDrawer?.());
    document.querySelector('#tbLauncherBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openLauncherFromBar?.());
    document.querySelector('#tbPrevDesktopBtn')?.addEventListener('click', () => void globalScope.dockAPI?.switchVirtualDesktop?.(-1));
    document.querySelector('#tbTaskViewBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openTaskView?.());
    document.querySelector('#tbNextDesktopBtn')?.addEventListener('click', () => void globalScope.dockAPI?.switchVirtualDesktop?.(1));
    document.querySelector('#tbClockBtn')?.addEventListener('click', () => void toggleCalendarFlyout());
    document.querySelector('#tbLyricsBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openSettings?.());
    document.querySelector('#tbMediaPrev')?.addEventListener('click', () => void globalScope.dockAPI?.controlMedia?.('previous'));
    document.querySelector('#tbMediaPlay')?.addEventListener('click', () => void globalScope.dockAPI?.controlMedia?.('play-pause'));
    document.querySelector('#tbMediaNext')?.addEventListener('click', () => void globalScope.dockAPI?.controlMedia?.('next'));
    document.querySelector('#tbSysMonBtn')?.addEventListener('click', () => void togglePerfFlyout());
    document.querySelector('#tbWifiBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openTarget?.('ms-settings:network-wifi'));
    document.querySelector('#tbBluetoothBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openTarget?.('ms-settings:bluetooth'));
    const tbSound = document.querySelector('#tbSoundBtn');
    tbSound?.addEventListener('click', () => void toggleVolumeFlyout());
    tbSound?.addEventListener('wheel', handleVolumeWheel, { passive: false });
    tbSound?.addEventListener('auxclick', (e) => {
      if (e.button === 1 && globalScope.dockAPI?.adjustVolume) {
        e.preventDefault();
        void Promise.resolve(globalScope.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
      }
    });
    const tbPresentBtn = document.querySelector('#tbPresentBtn');
    if (tbPresentBtn) {
      tbPresentBtn.setAttribute('aria-pressed', String(getSettings().presentationMode === true));
      tbPresentBtn.addEventListener('click', () => togglePresentationMode());
    }
    const tbThemeBtn = document.querySelector('#tbThemeToggleBtn');
    if (tbThemeBtn) {
      tbThemeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
      tbThemeBtn.addEventListener('click', () => void toggleSystemAndDockTheme());
    }
    document.querySelector('#tbSettingsBtn')?.addEventListener('click', () => void globalScope.dockAPI?.openSettings?.());

    let lastTopBarActiveWin = null;
    let lastTopBarOpacityMuted = false;
    document.querySelector('#tbActiveAppBtn')?.addEventListener('click', async () => {
      if (!activeAppMenuPopover) return;
      const titleEl = document.querySelector('#activeAppMenuTitle');
      const metaEl = document.querySelector('#activeAppMenuMeta');
      const isEn = activeLocale() === 'en-US';
      if (titleEl) titleEl.textContent = lastTopBarActiveWin?.appName || (isEn ? 'Desktop' : '桌面');
      if (metaEl) {
        metaEl.textContent = lastTopBarActiveWin?.title
          ? boundedString(lastTopBarActiveWin.title, 36)
          : (lastTopBarActiveWin?.hwnd ? '快捷窗口控制' : '当前位于桌面，切换到应用后可使用分屏与置顶');
      }
      document.querySelectorAll('#activeAppMenuGrid [data-app-act], #activeAppMonitorBar [data-move-mon]').forEach((btn) => {
        btn.disabled = !lastTopBarActiveWin?.hwnd;
      });
      await openStatusFlyout(activeAppMenuPopover, 376);
    });
    document.querySelector('#activeAppMenuClose')?.addEventListener('click', () => closeAllStatusFlyouts());
    document.querySelector('#activeAppMonitorBar')?.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-move-mon]');
      if (!btn || btn.disabled || !lastTopBarActiveWin?.hwnd) return;
      const dir = btn.dataset.moveMon === 'prev' ? -1 : 1;
      const win = lastTopBarActiveWin;
      closeAllStatusFlyouts();
      const res = await globalScope.dockAPI?.moveWindowToMonitor?.(dir, String(win.hwnd)).catch(() => null);
      showToast(res?.message || (res?.ok ? `已将「${win.appName}」移至相邻显示器` : '当前只有单个显示器或跨屏移动失败'));
    });
    document.querySelector('#activeAppMenuGrid')?.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-app-act]');
      if (!btn || btn.disabled || !lastTopBarActiveWin?.hwnd) return;
      const act = btn.dataset.appAct;
      const win = lastTopBarActiveWin;
      closeAllStatusFlyouts();
      if (act === 'kill-process') {
        const pid = Number(win.pid) || 0;
        if (!pid || !globalScope.dockAPI?.killProcess) { showToast('当前应用无法获取进程 PID'); return; }
        const isEn = activeLocale() === 'en-US';
        const confirmed = await lumeConfirm({
          title: isEn ? 'Force Quit Process' : '强制结束进程',
          message: isEn
            ? `Force quit "${win.appName}" (PID ${pid})? Unsaved data may be lost.`
            : `确认强制结束「${win.appName}」(PID ${pid}) 吗？未保存的数据可能会丢失。`,
          confirmText: isEn ? 'Force Quit' : '强制结束',
          danger: true,
        });
        if (!confirmed) return;
        const res = await globalScope.dockAPI.killProcess(pid).catch(() => null);
        showToast(res?.ok ? `已结束进程 ${win.appName}` : (res?.message || '结束进程失败'));
        return;
      }
      if (act === 'set-opacity') {
        lastTopBarOpacityMuted = !lastTopBarOpacityMuted;
        const opacity = lastTopBarOpacityMuted ? 82 : 100;
        const res = await globalScope.dockAPI?.windowAction?.({ action: 'set-opacity', hwnd: String(win.hwnd), opacity }).catch(() => null);
        if (res?.ok) showToast(opacity < 100 ? `已将「${win.appName}」设为 82% 半透明` : `已恢复「${win.appName}」不透明`);
        return;
      }
      const res = await globalScope.dockAPI?.windowAction?.({ action: act, hwnd: String(win.hwnd) }).catch(() => null);
      if (!res?.ok && res?.message) showToast(res.message);
    });

    let topBarTelemetryPending = false;
    let lastTopBarBatteryAt = 0;
    let lastTopBarVolumeAt = 0;
    const refreshTopBarTelemetry = async () => {
      if (topBarTelemetryPending) return;
      topBarTelemetryPending = true;
      try {
        const settings = getSettings();
        updateSystemTime();
        if (tbThemeBtn) tbThemeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
        const tbLyrics = document.querySelector('#tbLyricsBtn');
        if (tbLyrics) {
          const lines = getLyricsLines();
          const showLyr = Boolean(settings.lyricsBar && lines.length);
          tbLyrics.hidden = !showLyr;
          if (showLyr) tbLyrics.textContent = `♪ ${lines[getLyricsIndex() % lines.length]}`;
        }
        try {
          const winRes = await globalScope.dockAPI?.listWindows?.();
          const activeWin = Array.isArray(winRes?.windows) ? winRes.windows.find((w) => w.active) : null;
          lastTopBarActiveWin = activeWin || null;
          const appEl = document.querySelector('#tbActiveApp');
          const iconEl = document.querySelector('#tbActiveAppIcon');
          if (appEl) {
            const isEn = activeLocale() === 'en-US';
            appEl.textContent = activeWin?.appName || (isEn ? 'Desktop' : '桌面');
          }
          if (iconEl) {
            const src = activeWin ? resolveLocalTrayIcon({ name: activeWin.appName }) : '';
            if (src) { iconEl.src = src; iconEl.hidden = false; }
            else { iconEl.hidden = true; }
          }
        } catch {}
        const nowMs = Date.now();
        if (nowMs - lastTopBarBatteryAt >= 60_000) {
          lastTopBarBatteryAt = nowMs;
          try {
            const bat = await globalScope.dockAPI?.getBattery?.();
            const batEl = document.querySelector('#tbBatteryChip');
            if (batEl) {
              const batPct = Number.isFinite(bat?.level) ? bat.level : (Number.isFinite(bat?.percent) ? bat.percent : NaN);
              if (bat && bat.hasBattery !== false && Number.isFinite(batPct)) {
                batEl.hidden = false;
                batEl.textContent = `${bat.charging ? '⚡' : ''}${Math.round(batPct)}%`;
                batEl.title = bat.energySaver
                  ? (activeLocale() === 'en-US' ? `Battery ${Math.round(batPct)}% · Energy Saver` : `电量 ${Math.round(batPct)}% · 节能模式`)
                  : '';
              } else {
                batEl.hidden = true;
              }
            }
          } catch {}
        }
        if (nowMs - lastTopBarVolumeAt >= 10_000) {
          lastTopBarVolumeAt = nowMs;
          void refreshSystemVolumeUI();
        }
        try {
          const tbMon = document.querySelector('#tbSysMonBtn');
          if (tbMon && globalScope.dockAPI?.getSystemMonitor) {
            if (settings.showSystemMonitor) {
              const snap = await globalScope.dockAPI.getSystemMonitor();
              if (snap?.supported) {
                recordPerfSample(snap);
                tbMon.hidden = false;
                const gpuPart = Number.isFinite(snap.gpuPercent) ? ` · GPU ${Math.round(snap.gpuPercent)}%` : '';
                tbMon.textContent = `↓${formatCompactRate(snap.netDownBps)} ↑${formatCompactRate(snap.netUpBps)} · CPU ${Math.round(snap.cpuPercent || 0)}%${gpuPart}`;
              } else tbMon.hidden = true;
            } else {
              tbMon.hidden = true;
            }
          }
        } catch {}
      } finally {
        topBarTelemetryPending = false;
      }
    };

    void refreshTopBarTelemetry();
    const topBarTelemetryTimer = setInterval(() => {
      if (!document.hidden && !isPowerPaused() && !isGameModeActive()) void refreshTopBarTelemetry();
    }, 2500);

    return {
      refreshTopBarTelemetry,
      dispose: () => clearInterval(topBarTelemetryTimer),
    };
  }

  const api = { createTopBarUI };
  globalScope.lumeTopBarUI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
