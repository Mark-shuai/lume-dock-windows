(function initLumeDockWidgetsUI(globalScope) {
  'use strict';

  function formatCompactRate(bps) {
    const n = Math.max(0, Number(bps) || 0);
    if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(1)}G`;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}M`;
    if (n >= 1024) return `${Math.round(n / 1024)}K`;
    return `${Math.round(n)}B`;
  }

  function createDockWidgetsUI(deps = {}) {
    const {
      isSettingsWindow,
      isTopBarWindow,
      isWidgetsWindow,
      isSnapZonesWindow,
      getSettings,
      getDockRow,
      getDockShell,
      getSysMonitorStatus,
      getLastBatterySnap,
      getCurrentVolumeState,
      getEnergySaverActive,
      getWeatherCtrl,
      readCachedWeather,
      formatWeatherTemp,
      recordPerfSample,
      getPerfHistory,
      getPerfLastSnap,
      escapeHtml,
      isForegroundActive,
      scheduleSyncDockTightSpan,
      scheduleReportHitRects,
      refreshSystemVolumeUI,
    } = deps;

    let sysMonitorTimer = null;
    let sysMonitorPending = false;
    var dockWidgetNodeCache = null;
    var widgetClockTimer = null;
    let lastVolumeWheelAt = 0;

    function hasAnySystemWidget() {
      const settings = getSettings();
      return Boolean(
        settings.dockWidgetCpu
        || settings.dockWidgetRam
        || settings.dockWidgetNet
        || settings.dockWidgetDisk
        || (settings.desktopWidgets && settings.desktopWidgetPerf),
      );
    }

    function dockWidgetVisualPayload(kind) {
      const settings = getSettings();
      const style = settings.dockWidgetStyle || 'ring';
      const dark = document.documentElement.dataset.theme !== 'light';
      const snap = getPerfLastSnap ? getPerfLastSnap() : recordPerfSample?._lastSnap;
      const hist = getPerfHistory ? getPerfHistory() : (recordPerfSample?._history || []);
      if (kind === 'cpu') {
        const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.cpuPercent) || 0)));
        return {
          src: globalScope.dockIcons?.widgetCpuDataUrl?.({ percent: pct, style, dark }) || '',
          label: `CPU ${pct}%`,
          title: `CPU 占用 ${pct}%（左键查看性能曲线 / 右键更多操作）`,
        };
      }
      if (kind === 'ram') {
        const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.memPercent) || 0)));
        const detail = snap?.memTotalGb ? `${snap.memUsedGb}/${snap.memTotalGb} GB` : `${pct}%`;
        return {
          src: globalScope.dockIcons?.widgetRamDataUrl?.({ percent: pct, style, dark }) || '',
          label: `内存 ${pct}%`,
          title: `物理内存 ${detail} (${pct}%)（左键查看性能曲线 / 右键更多操作）`,
        };
      }
      if (kind === 'net') {
        const down = formatCompactRate(snap?.netDownBps || 0);
        const up = formatCompactRate(snap?.netUpBps || 0);
        return {
          src: globalScope.dockIcons?.widgetNetDataUrl?.({ downText: down, upText: up, history: hist, style, dark }) || '',
          label: `↓${down} ↑${up}`,
          title: `实时网速：下载 ${down}/s · 上传 ${up}/s（左键查看实时曲线 / 右键更多操作）`,
        };
      }
      if (kind === 'disk') {
        const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.diskPercent) || 0)));
        const drive = snap?.diskDrive || 'C:';
        const freeGb = Number(snap?.diskFreeGb) || 0;
        const totalGb = Number(snap?.diskTotalGb) || 0;
        return {
          src: globalScope.dockIcons?.widgetDiskDataUrl?.({ percent: pct, freeGb, totalGb, drive, style, dark }) || '',
          label: `${drive} ${pct}%`,
          title: totalGb > 0
            ? `${drive} 磁盘已用 ${pct}% · 剩余 ${freeGb}/${totalGb} GB（左键打开磁盘 / 右键更多）`
            : `${drive} 磁盘空间（左键打开磁盘 / 右键更多）`,
        };
      }
      if (kind === 'battery') {
        const lastBatterySnap = getLastBatterySnap?.();
        const supported = Boolean(lastBatterySnap);
        const level = lastBatterySnap?.level ?? 100;
        const charging = Boolean(lastBatterySnap?.charging);
        return {
          src: globalScope.dockIcons?.widgetBatteryDataUrl?.({ level, charging, supported, style, dark }) || '',
          label: supported ? (charging ? `⚡${level}%` : `电量 ${level}%`) : '电源',
          title: supported
            ? `电池电量 ${level}%${charging ? '（正在充电）' : ''}（左键电源设置 / 右键更多）`
            : '交流电源 / 电池状态（左键电源设置 / 右键更多）',
        };
      }
      if (kind === 'volume') {
        const curVol = getCurrentVolumeState?.();
        const vol = curVol || { percent: 50, muted: false };
        const pct = Math.max(0, Math.min(100, Math.round(Number(vol.percent) || 0)));
        const muted = Boolean(vol.muted);
        return {
          src: globalScope.dockIcons?.widgetVolumeDataUrl?.({ percent: pct, muted, style, dark }) || '',
          label: muted ? '静音' : `音量 ${pct}%`,
          title: muted
            ? '系统已静音（滚轮调音量 / 中键取消静音 / 左键音量面板）'
            : `系统音量 ${pct}%（滚轮调音量 / 中键静音 / 左键音量面板）`,
        };
      }
      if (kind === 'clock') {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        return {
          src: globalScope.dockIcons?.widgetClockDataUrl?.({ now, style, dark }) || '',
          label: `${hh}:${mm}`,
          title: `实时时钟 ${hh}:${mm}:${ss}（左键展开月历 / 右键更多）`,
        };
      }
      const city = String(settings.weatherCity || '').trim();
      const weatherCtrl = getWeatherCtrl?.();
      const cached = weatherCtrl?.getLastSnap?.() || (typeof readCachedWeather === 'function' ? readCachedWeather() : null);
      const matched = city && cached && cached.queryCity && cached.queryCity.toLowerCase() === city.toLowerCase() ? cached : null;
      const tempText = matched ? formatWeatherTemp(matched.tempC) : '--°';
      const wIcon = matched?.icon || '⛅';
      const cityShort = matched?.city || city;
      return {
        src: globalScope.dockIcons?.widgetWeatherDataUrl?.({ tempText, icon: wIcon, city: cityShort, style, dark }) || '',
        label: matched ? `${cityShort} ${tempText}` : (city ? `${city} 天气` : '天气（点此配置）'),
        title: matched
          ? `${matched.city} · ${matched.condition} · ${tempText}（左键看详情 / 右键刷新）`
          : (city ? `${city} · 左键查看或刷新实时天气` : '未配置城市 · 点击填写城市开启实时天气'),
      };
    }

    function buildDockWidgetsMarkup() {
      const settings = getSettings();
      const active = [];
      if (settings.dockWidgetCpu) active.push('cpu');
      if (settings.dockWidgetRam) active.push('ram');
      if (settings.dockWidgetNet) active.push('net');
      if (settings.dockWidgetDisk) active.push('disk');
      if (settings.dockWidgetBattery) active.push('battery');
      if (settings.dockWidgetVolume) active.push('volume');
      if (settings.dockWidgetClock) active.push('clock');
      if (settings.dockWidgetWeather) active.push('weather');
      if (!active.length) return '';
      const itemsMarkup = active.map((kind) => {
        const info = dockWidgetVisualPayload(kind);
        return `<article class="dock-item dock-widget-item" data-widget-kind="${kind}" title="${escapeHtml(info.title)}">
    <button class="dock-icon" type="button" aria-label="${escapeHtml(info.title)}"><img src="${escapeHtml(info.src)}" alt="" draggable="false" /></button>
    <span class="dock-label">${escapeHtml(info.label)}</span>
  </article>`;
      }).join('');
      return `<article class="dock-item dock-separator dock-widget-divider" data-sep-role="widget" role="separator" aria-label="实时仪表盘分隔线"><span></span></article>` + itemsMarkup;
    }

    function getDockWidgetNodeMap() {
      const dockRow = getDockRow?.();
      if (!dockRow) return null;
      if (dockWidgetNodeCache && dockWidgetNodeCache.size > 0) {
        const first = dockWidgetNodeCache.values().next().value;
        if (first?.node?.isConnected) return dockWidgetNodeCache;
      }
      const nodes = dockRow.querySelectorAll('.dock-widget-item[data-widget-kind]');
      if (!nodes.length) {
        dockWidgetNodeCache = null;
        return null;
      }
      const map = new Map();
      for (const node of nodes) {
        const kind = node.dataset.widgetKind;
        if (!kind) continue;
        const btn = node.querySelector('.dock-icon');
        map.set(kind, {
          node,
          btn,
          img: btn?.querySelector('img') || null,
          lbl: node.querySelector('.dock-label'),
        });
      }
      dockWidgetNodeCache = map;
      return map;
    }

    function updateDockWidgetVisuals(onlyKinds = null) {
      const dockRow = getDockRow?.();
      if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow || !dockRow) return;
      const map = getDockWidgetNodeMap();
      if (!map || map.size === 0) return;
      const targetKinds = Array.isArray(onlyKinds)
        ? onlyKinds
        : (typeof onlyKinds === 'string' ? [onlyKinds] : null);
      const iter = targetKinds ? targetKinds : map.keys();
      for (const kind of iter) {
        const entry = map.get(kind);
        if (!entry) continue;
        const info = dockWidgetVisualPayload(kind);
        if (entry.node.title !== info.title) entry.node.title = info.title;
        if (entry.btn && entry.btn.getAttribute('aria-label') !== info.title) {
          entry.btn.setAttribute('aria-label', info.title);
        }
        if (entry.img && info.src && entry.img.src !== info.src) entry.img.src = info.src;
        if (entry.lbl && entry.lbl.textContent !== info.label) entry.lbl.textContent = info.label;
      }
    }

    function renderSystemMonitor(snap) {
      const settings = getSettings();
      const sysMonitorStatus = getSysMonitorStatus?.();
      const dockShell = getDockShell?.();
      if (snap?.supported) recordPerfSample(snap);
      updateDockWidgetVisuals(['cpu', 'ram', 'net', 'disk']);
      if (!sysMonitorStatus) return;
      const visible = Boolean(!isSettingsWindow && settings.showSystemMonitor && snap?.supported);
      sysMonitorStatus.hidden = !visible;
      const hadSysmon = dockShell.classList.contains('has-sysmon');
      dockShell.classList.toggle('has-sysmon', visible);
      if (hadSysmon !== visible && !settings.topBar) scheduleSyncDockTightSpan();
      if (!visible) return;
      const down = formatCompactRate(snap.netDownBps);
      const up = formatCompactRate(snap.netUpBps);
      sysMonitorStatus.textContent = `CPU ${snap.cpuPercent}% · MEM ${snap.memPercent}% · ↓${down} ↑${up}`;
      sysMonitorStatus.title = `CPU ${snap.cpuPercent}% | 内存 ${snap.memUsedGb}/${snap.memTotalGb} GB (${snap.memPercent}%) | 下载 ${down}/s · 上传 ${up}/s（点击展开实时性能小卡）`;
      scheduleReportHitRects();
    }

    async function refreshSystemMonitor() {
      const settings = getSettings();
      const needsMonitor = settings.showSystemMonitor || hasAnySystemWidget();
      if (isSettingsWindow || isTopBarWindow || isSnapZonesWindow || !needsMonitor || !isForegroundActive() || sysMonitorPending || !globalScope.dockAPI?.getSystemMonitor) return;
      sysMonitorPending = true;
      try {
        const snap = await globalScope.dockAPI.getSystemMonitor();
        if ((getSettings().showSystemMonitor || hasAnySystemWidget()) && isForegroundActive()) renderSystemMonitor(snap);
      } catch {}
      finally { sysMonitorPending = false; }
    }

    function syncSystemMonitorTimer() {
      clearInterval(sysMonitorTimer);
      sysMonitorTimer = null;
      const settings = getSettings();
      const sysMonitorStatus = getSysMonitorStatus?.();
      const dockShell = getDockShell?.();
      const needsMonitor = settings.showSystemMonitor || hasAnySystemWidget();
      if (isSettingsWindow || isTopBarWindow || isSnapZonesWindow || !needsMonitor || !isForegroundActive() || !globalScope.dockAPI?.getSystemMonitor) {
        if (sysMonitorStatus) sysMonitorStatus.hidden = true;
        const hadSysmon = dockShell?.classList?.contains('has-sysmon');
        dockShell?.classList?.remove('has-sysmon');
        if (hadSysmon && !settings.topBar) scheduleSyncDockTightSpan();
        return;
      }
      void refreshSystemMonitor();
      sysMonitorTimer = setInterval(() => void refreshSystemMonitor(), getEnergySaverActive?.() ? 5_000 : 2_000);
    }

    function syncWidgetClockTimer() {
      clearInterval(widgetClockTimer);
      widgetClockTimer = null;
      const settings = getSettings();
      if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && isForegroundActive() && settings.dockWidgetClock) {
        updateDockWidgetVisuals(['clock']);
        widgetClockTimer = setInterval(() => updateDockWidgetVisuals(['clock']), getEnergySaverActive?.() ? 5_000 : 1_000);
      }
    }

    function handleVolumeWheel(event) {
      if (!globalScope.dockAPI?.adjustVolume && !globalScope.dockAPI?.setSystemVolume) return;
      const now = Date.now();
      if (now - lastVolumeWheelAt < 70) return;
      lastVolumeWheelAt = now;
      event.preventDefault();
      event.stopPropagation();
      const delta = event.deltaY < 0 ? 1 : -1;
      if (globalScope.dockAPI?.adjustVolume) {
        void Promise.resolve(globalScope.dockAPI.adjustVolume(delta, false)).then(() => void refreshSystemVolumeUI?.());
      }
    }

    function dispose() {
      clearInterval(sysMonitorTimer);
      clearInterval(widgetClockTimer);
      sysMonitorTimer = null;
      widgetClockTimer = null;
    }

    return {
      formatCompactRate,
      hasAnySystemWidget,
      dockWidgetVisualPayload,
      buildDockWidgetsMarkup,
      getDockWidgetNodeMap,
      updateDockWidgetVisuals,
      renderSystemMonitor,
      refreshSystemMonitor,
      syncSystemMonitorTimer,
      syncWidgetClockTimer,
      handleVolumeWheel,
      invalidateNodeCache: () => { dockWidgetNodeCache = null; },
      dispose,
    };
  }

  const api = { formatCompactRate, createDockWidgetsUI };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeDockWidgetsUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
