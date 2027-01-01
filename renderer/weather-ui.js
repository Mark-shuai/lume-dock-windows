(function initLumeWeatherUI(globalScope) {
  'use strict';

  function formatWeatherTemp(tempC, unit = 'c') {
    const c = Math.round(Number(tempC) || 0);
    if (unit === 'f') return `${Math.round((c * 9) / 5 + 32)}°F`;
    return `${c}°C`;
  }

  function createWeatherUI(deps = {}) {
    const {
      weatherPopover,
      WEATHER_CACHE_KEY,
      getSettings,
      activeLocale,
      boundedString,
      isSettingsWindow,
      isSnapZonesWindow,
      isTopBarWindow,
      isForegroundActive,
      isPowerPaused,
      isGameModeActive,
      openStatusFlyout,
      closeAllStatusFlyouts,
      openSettings,
      persistPreferences,
      showToast,
      updateDockWidgetVisuals,
      getDesktopWidgetsCtrl,
    } = deps;

    let weatherTimer = null;
    let weatherPending = false;
    let lastWeatherSnap = null;

    function fmtTemp(tempC) {
      return formatWeatherTemp(tempC, getSettings().weatherUnit);
    }

    function readCachedWeather() {
      try {
        const raw = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
        if (!raw || typeof raw !== 'object' || !raw.ok) return null;
        return raw;
      } catch { return null; }
    }

    function paintWeatherUI(snap = null) {
      const settings = getSettings();
      if (snap && snap.ok) lastWeatherSnap = snap;
      const activeSnap = (snap && snap.ok) ? snap : (lastWeatherSnap || readCachedWeather());
      const city = String(settings.weatherCity || '').trim();
      const visible = Boolean(settings.showWeather && city);
      const matched = activeSnap && activeSnap.queryCity && activeSnap.queryCity.toLowerCase() === city.toLowerCase() ? activeSnap : null;
      const chipText = matched ? `${matched.icon || '⛅'} ${fmtTemp(matched.tempC)}` : `⛅ ${city.slice(0, 8)}`;
      const isEn = activeLocale() === 'en-US';
      for (const id of ['#weatherStatus', '#tbWeatherBtn']) {
        const el = document.querySelector(id);
        if (!el) continue;
        el.hidden = !visible;
        if (visible) {
          el.textContent = chipText;
          el.title = matched
            ? `${matched.city} · ${isEn ? (matched.conditionEn || matched.condition) : matched.condition} · ${fmtTemp(matched.tempC)}`
            : `${city} · 点击获取实时天气`;
        }
      }
      const pop = document.querySelector('#weatherPopover');
      if (!pop) return;
      const titleEl = document.querySelector('#weatherCityTitle');
      const rangeEl = document.querySelector('#weatherRangeLabel');
      const iconEl = document.querySelector('#weatherBigIcon');
      const tempEl = document.querySelector('#weatherBigTemp');
      const condEl = document.querySelector('#weatherCondLabel');
      const feelsEl = document.querySelector('#weatherFeelsVal');
      const humEl = document.querySelector('#weatherHumVal');
      const windEl = document.querySelector('#weatherWindVal');
      const updEl = document.querySelector('#weatherUpdatedLabel');
      if (matched) {
        if (titleEl) titleEl.textContent = matched.city || city;
        if (rangeEl) rangeEl.textContent = `${fmtTemp(matched.tempMinC)} ~ ${fmtTemp(matched.tempMaxC)}`;
        if (iconEl) iconEl.textContent = matched.icon || '⛅';
        if (tempEl) tempEl.textContent = fmtTemp(matched.tempC);
        if (condEl) condEl.textContent = isEn ? (matched.conditionEn || matched.condition) : matched.condition;
        if (feelsEl) feelsEl.textContent = fmtTemp(matched.feelsLikeC);
        if (humEl) humEl.textContent = `${matched.humidity}%`;
        if (windEl) windEl.textContent = `${matched.windKmh} km/h`;
        if (updEl) {
          const ts = Number(matched.fetchedAtMs) || Date.now();
          const d = new Date(ts);
          const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
          updEl.textContent = isEn ? `Updated ${hhmm}` : `更新于 ${hhmm}`;
        }
      } else {
        if (titleEl) titleEl.textContent = city || '实时天气';
        if (rangeEl) rangeEl.textContent = '-- ~ --';
        if (iconEl) iconEl.textContent = '⛅';
        if (tempEl) tempEl.textContent = '--°';
        if (condEl) condEl.textContent = city ? '点击下方“刷新”获取实况' : '请在设置填写城市名';
        if (feelsEl) feelsEl.textContent = '--';
        if (humEl) humEl.textContent = '--%';
        if (windEl) windEl.textContent = '-- km/h';
        if (updEl) updEl.textContent = '按需低频刷新';
      }
      updateDockWidgetVisuals?.(['weather']);
      getDesktopWidgetsCtrl?.()?.renderWeather?.(matched);
    }

    async function refreshWeather({ force = false, silent = true } = {}) {
      const settings = getSettings();
      const city = String(settings.weatherCity || '').trim();
      const needsWeather = settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather);
      if (!needsWeather || !city) {
        paintWeatherUI(null);
        return null;
      }
      const cached = readCachedWeather();
      if (!force && cached && cached.queryCity?.toLowerCase() === city.toLowerCase() && (Date.now() - (Number(cached.fetchedAtMs) || 0)) < 25 * 60 * 1000) {
        paintWeatherUI(cached);
        return cached;
      }
      if (weatherPending || !globalScope.dockAPI?.fetchWeather) {
        paintWeatherUI(cached);
        return cached;
      }
      weatherPending = true;
      try {
        const res = await globalScope.dockAPI.fetchWeather(city);
        if (res?.ok) {
          const enriched = { ...res, queryCity: city, fetchedAtMs: Date.now() };
          try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(enriched)); } catch {}
          paintWeatherUI(enriched);
          if (!silent) showToast(`已更新 ${enriched.city} 天气：${enriched.icon} ${fmtTemp(enriched.tempC)}`);
          return enriched;
        }
        if (!silent) showToast(res?.message || '获取天气失败，请检查城市名或网络');
        paintWeatherUI(cached);
        return null;
      } catch {
        if (!silent) showToast('获取天气失败，请稍后重试');
        return null;
      } finally {
        weatherPending = false;
      }
    }

    function syncWeatherTimer() {
      clearInterval(weatherTimer);
      weatherTimer = null;
      paintWeatherUI(readCachedWeather());
      const settings = getSettings();
      const needsWeather = settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather);
      if (isSettingsWindow || isSnapZonesWindow || !needsWeather || !String(settings.weatherCity || '').trim() || !isForegroundActive() || !globalScope.dockAPI?.fetchWeather) {
        return;
      }
      void refreshWeather({ force: false, silent: true });
      weatherTimer = setInterval(() => {
        const cur = getSettings();
        if (!document.hidden && !isPowerPaused() && !isGameModeActive() && (cur.showWeather || cur.dockWidgetWeather || (cur.desktopWidgets && cur.desktopWidgetWeather))) {
          void refreshWeather({ force: true, silent: true });
        }
      }, 30 * 60 * 1000);
    }

    async function toggleWeatherFlyout() {
      if (!(await openStatusFlyout(weatherPopover, 232))) return;
      paintWeatherUI(readCachedWeather());
      void refreshWeather({ force: false, silent: true });
    }

    document.querySelector('#weatherStatus')?.addEventListener('click', () => void toggleWeatherFlyout());
    document.querySelector('#tbWeatherBtn')?.addEventListener('click', () => void toggleWeatherFlyout());
    document.querySelector('#weatherRefreshBtn')?.addEventListener('click', () => void refreshWeather({ force: true, silent: false }));
    document.querySelector('#weatherConfigBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      if (isTopBarWindow) void globalScope.dockAPI?.openSettings?.();
      else {
        openSettings();
        globalScope.selectSettingsTab?.('modules');
        setTimeout(() => document.querySelector('#weatherCityInput')?.focus(), 120);
      }
    });
    document.querySelector('#showWeatherToggle')?.addEventListener('change', (event) => {
      const settings = getSettings();
      settings.showWeather = event.currentTarget.checked;
      const cfg = document.querySelector('#weatherConfig');
      if (cfg) cfg.hidden = !(settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather));
      persistPreferences();
      syncWeatherTimer();
      if (settings.showWeather && settings.weatherCity) void refreshWeather({ force: false, silent: true });
    });
    document.querySelector('#weatherCityInput')?.addEventListener('input', (event) => {
      getSettings().weatherCity = boundedString(event.currentTarget.value || '', 48);
      persistPreferences();
    });
    document.querySelector('#weatherCityInput')?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void refreshWeather({ force: true, silent: false });
      }
    });
    document.querySelector('#weatherUnitSelect')?.addEventListener('change', (event) => {
      getSettings().weatherUnit = event.currentTarget.value === 'f' ? 'f' : 'c';
      persistPreferences();
      paintWeatherUI(readCachedWeather());
    });
    document.querySelector('#weatherFetchNowBtn')?.addEventListener('click', () => {
      const settings = getSettings();
      const input = document.querySelector('#weatherCityInput');
      if (input) settings.weatherCity = boundedString(input.value || '', 48);
      if (!settings.weatherCity) { showToast('请先输入城市名称（如 上海 / Beijing）'); input?.focus(); return; }
      if (!settings.dockWidgetWeather && !(settings.desktopWidgets && settings.desktopWidgetWeather)) {
        settings.showWeather = true;
        const tg = document.querySelector('#showWeatherToggle');
        if (tg) tg.checked = true;
      }
      persistPreferences();
      void refreshWeather({ force: true, silent: false });
    });

    return {
      formatWeatherTemp: fmtTemp,
      readCachedWeather,
      paintWeatherUI,
      refreshWeather,
      syncWeatherTimer,
      toggleWeatherFlyout,
      getLastSnap: () => lastWeatherSnap,
      hasTimer: () => weatherTimer !== null,
      dispose: () => {
        clearInterval(weatherTimer);
        weatherTimer = null;
      },
    };
  }

  const api = { formatWeatherTemp, createWeatherUI };
  globalScope.lumeWeatherUI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
