(function initLumeDynamicIslandUI(globalScope) {
  'use strict';

  function createDynamicIslandUI(deps = {}) {
    const {
      dock,
      settingsPanel,
      folderStackPanel,
      groupPopover,
      isSettingsWindow = false,
      isTopBarWindow = false,
      isWidgetsWindow = false,
      isSnapZonesWindow = false,
      isMirrorDock = false,
      getSettings,
      getMediaState,
      getCurrentVolumeState,
      getLyricsIndex,
      getV034Ctrl,
      getDesktopWidgetsCtrl,
      getLauncher,
      isForegroundActive,
      isEnergySaverActive = () => false,
      activeLocale,
      lyricsLines,
      hasOpenStatusFlyout,
      refreshSystemVolumeUI,
      paintVolumeUI,
      scheduleReportHitRects,
      persistPreferences,
      syncPreferenceControls,
      showToast,
      needsMediaPolling,
    } = deps;

    let dynamicIslandTimer = null;
    let dynamicIslandHover = false;
    let islandExpanded = false;
    let islandDragging = false;
    let suppressIslandClickUntil = 0;
    let audioMeterTimer = null;
    let audioMeterPending = false;
    let activeSyncedLrcEntries = [];
    let lastSyncedLrcTrackKey = '';
    let syncedLrcTicker = null;

    function isIslandTopAnchored() {
      const settings = getSettings();
      return Boolean(isTopBarWindow || settings?.dockPosition === 'top');
    }

    function hasCustomIslandOffset(settings = getSettings()) {
      return Number.isFinite(settings?.dynamicIslandOffsetX) && Number.isFinite(settings?.dynamicIslandOffsetY);
    }

    function applyIslandPosition() {
      const hud = document.querySelector('#dynamicIslandHud');
      if (!hud) return;
      const settings = getSettings();
      const align = ['left', 'center', 'right'].includes(settings?.dynamicIslandAlign) ? settings.dynamicIslandAlign : 'center';
      hud.dataset.islandAlign = align;
      const hasCustom = hasCustomIslandOffset(settings);
      const resetBtn = document.querySelector('#islandResetPosBtn');
      if (resetBtn) resetBtn.hidden = !hasCustom;
      if (hasCustom) {
        const winW = Math.max(320, globalScope.innerWidth || 1280);
        const winH = Math.max(120, globalScope.innerHeight || 540);
        const w = Math.max(220, hud.offsetWidth || (islandExpanded ? 382 : 264));
        const h = Math.max(44, hud.offsetHeight || (islandExpanded ? 112 : 54));
        const rawLeft = Math.round((winW / 2) + settings.dynamicIslandOffsetX - (w / 2));
        const rawTop = isIslandTopAnchored()
          ? Math.round(settings.dynamicIslandOffsetY)
          : Math.round(winH - h - settings.dynamicIslandOffsetY);
        const clampedLeft = Math.max(8, Math.min(Math.max(8, winW - w - 8), rawLeft));
        const clampedTop = Math.max(8, Math.min(Math.max(8, winH - h - 8), rawTop));
        hud.classList.add('is-custom-pos');
        hud.style.left = `${clampedLeft}px`;
        hud.style.top = `${clampedTop}px`;
      } else {
        hud.classList.remove('is-custom-pos');
        hud.style.removeProperty('left');
        hud.style.removeProperty('top');
      }
    }

    function resetIslandPosition({ silent = false } = {}) {
      const settings = getSettings();
      const changed = settings.dynamicIslandOffsetX !== null || settings.dynamicIslandOffsetY !== null;
      settings.dynamicIslandOffsetX = null;
      settings.dynamicIslandOffsetY = null;
      applyIslandPosition();
      if (changed) {
        syncPreferenceControls?.();
        persistPreferences?.();
        scheduleReportHitRects?.();
      }
      if (!silent) {
        const en = activeLocale?.() === 'en-US';
        showToast?.(en ? 'Dynamic Island restored to default position' : '灵动岛已恢复默认位置');
      }
    }

    function paintIslandVolumeControls() {
      const slider = document.querySelector('#islandVolSlider');
      const valEl = document.querySelector('#islandVolVal');
      const muteBtn = document.querySelector('#islandMuteBtn');
      const vol = getCurrentVolumeState();
      const pct = Math.max(0, Math.min(100, Math.round(Number(vol?.percent) || 50)));
      const muted = Boolean(vol?.muted) || pct === 0;
      if (slider && document.activeElement !== slider) slider.value = String(pct);
      if (valEl) valEl.textContent = muted ? '静音' : `${pct}%`;
      if (muteBtn) muteBtn.textContent = muted ? '🔇' : (pct < 45 ? '🔉' : '🔊');
    }

    function setIslandExpanded(expanded) {
      const hud = document.querySelector('#dynamicIslandHud');
      const drawer = document.querySelector('#islandExpandedDrawer');
      islandExpanded = Boolean(expanded) && Boolean(hud && !hud.hidden);
      if (hud) hud.classList.toggle('is-expanded', islandExpanded);
      if (drawer) drawer.hidden = !islandExpanded;
      if (islandExpanded) {
        clearTimeout(dynamicIslandTimer);
        dynamicIslandTimer = null;
        paintIslandVolumeControls();
        if (typeof refreshSystemVolumeUI === 'function') void refreshSystemVolumeUI();
        if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
          void globalScope.dockAPI?.setTopBarHeight?.(184);
        }
      } else if (hud && !hud.hidden) {
        if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
          void globalScope.dockAPI?.setTopBarHeight?.(110);
        }
        clearTimeout(dynamicIslandTimer);
        dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 2200);
      }
      applyIslandPosition();
      scheduleReportHitRects();
    }

    function clearAudioReactiveVars() {
      const hud = document.querySelector('#dynamicIslandHud');
      if (hud) {
        hud.classList.remove('is-audio-reactive');
        for (let i = 1; i <= 4; i++) {
          hud.style.removeProperty(`--eq${i}`);
          hud.style.removeProperty(`--eq-s${i}`);
        }
      }
      document.querySelectorAll('.dock-item.is-media-spinning').forEach(el => {
        el.style.setProperty('--media-beat', '0');
      });
      if (dock) {
        dock.classList.remove('is-aurora-playing');
        dock.style.removeProperty('--dock-aurora-level');
        dock.style.removeProperty('--dock-aurora-bass');
        dock.style.removeProperty('--dock-aurora-mid');
        dock.style.removeProperty('--dock-aurora-high');
      }
    }

    async function pollAudioMeterTick() {
      if (audioMeterPending || !globalScope.dockAPI?.getAudioMeter) return;
      audioMeterPending = true;
      try {
        const settings = getSettings();
        const snap = await globalScope.dockAPI.getAudioMeter();
        if (!snap?.supported || !Array.isArray(snap.bars) || snap.bars.length < 4) return;
        const hud = document.querySelector('#dynamicIslandHud');
        if (hud && !hud.hidden && hud.classList.contains('is-media-playing') && settings.audioReactiveIsland !== false) {
          hud.classList.add('is-audio-reactive');
          for (let i = 0; i < 4; i++) {
            const pct = Math.max(16, Math.min(100, Math.round(Number(snap.bars[i]) || 20)));
            hud.style.setProperty(`--eq${i + 1}`, `${pct}%`);
            hud.style.setProperty(`--eq-s${i + 1}`, (pct / 100).toFixed(2));
          }
        }
        const beat = Math.max(0, Math.min(1, Number(snap.peak) || 0));
        if (settings.audioReactiveIsland !== false) {
          document.querySelectorAll('.dock-item.is-media-spinning').forEach(el => {
            el.style.setProperty('--media-beat', beat.toFixed(3));
          });
        }
        if (dock && !isSettingsWindow && !isTopBarWindow && settings.audioReactiveDock === true) {
          const playing = Boolean(globalScope.lumeMediaPlaying) || beat > 0.02;
          dock.classList.toggle('is-aurora-playing', playing);
          if (playing) {
            dock.style.setProperty('--dock-aurora-level', beat.toFixed(3));
            dock.style.setProperty('--dock-aurora-bass', (Math.max(0, Math.min(100, Number(snap.bars[0]) || 0)) / 100).toFixed(3));
            dock.style.setProperty('--dock-aurora-mid', (Math.max(0, Math.min(100, Number(snap.bars[1]) || 0)) / 100).toFixed(3));
            dock.style.setProperty('--dock-aurora-high', (Math.max(0, Math.min(100, Number(snap.bars[3]) || 0)) / 100).toFixed(3));
          }
        }
      } catch {}
      finally { audioMeterPending = false; }
    }

    function syncAudioMeterTimer() {
      clearInterval(audioMeterTimer);
      audioMeterTimer = null;
      const settings = getSettings();
      const hud = document.querySelector('#dynamicIslandHud');
      const hudPlaying = Boolean(hud && !hud.hidden && hud.classList.contains('is-media-playing'));
      const dockVinylSpinning = Boolean(!isSettingsWindow && !isTopBarWindow && document.querySelector('.dock-item.is-media-spinning'));
      const dockAuroraActive = Boolean(!isSettingsWindow && !isTopBarWindow && settings.audioReactiveDock === true && Boolean(globalScope.lumeMediaPlaying));
      const islandActive = settings.audioReactiveIsland !== false && (hudPlaying || (Boolean(globalScope.lumeMediaPlaying) && dockVinylSpinning));
      const shouldPoll = !isSettingsWindow
        && isForegroundActive()
        && typeof globalScope.dockAPI?.getAudioMeter === 'function'
        && (islandActive || dockAuroraActive);
      if (!shouldPoll) {
        clearAudioReactiveVars();
        return;
      }
      void pollAudioMeterTick();
      const pollMs = isEnergySaverActive() ? 360 : 130;
      audioMeterTimer = setInterval(() => void pollAudioMeterTick(), pollMs);
    }

    function getCurrentSyncedLyricPair() {
      const mediaState = getMediaState();
      if (!mediaState?.active || !activeSyncedLrcEntries.length || !globalScope.lumeLrcSync) {
        return { current: '', next: '' };
      }
      const posMs = globalScope.lumeLrcSync.estimatePositionMs(mediaState);
      return globalScope.lumeLrcSync.findActiveLine(activeSyncedLrcEntries, posMs);
    }

    async function syncLyricsForCurrentTrack({ force = false } = {}) {
      const mediaState = getMediaState();
      const settings = getSettings();
      if (!mediaState?.active || !globalScope.lumeLrcSync) {
        activeSyncedLrcEntries = [];
        lastSyncedLrcTrackKey = '';
        syncSyncedLrcTicker();
        return;
      }
      const key = globalScope.lumeLrcSync.trackCacheKey(mediaState.title, mediaState.artist);
      if (!force && key === lastSyncedLrcTrackKey) return;
      lastSyncedLrcTrackKey = key;
      const cached = !force ? globalScope.lumeLrcSync.readCachedLyrics(mediaState.title, mediaState.artist) : null;
      if (cached) {
        activeSyncedLrcEntries = globalScope.lumeLrcSync.parseLrc(cached.syncedLyrics || '');
        renderFloatingLyrics();
        syncSyncedLrcTicker();
        return;
      }
      if (!globalScope.dockAPI?.fetchSyncedLyrics || (!settings.localLyricsDir && !settings.onlineLyricsEnabled)) {
        activeSyncedLrcEntries = [];
        syncSyncedLrcTicker();
        return;
      }
      const durSec = Number(mediaState.durationMs) > 0 ? Math.round(Number(mediaState.durationMs) / 1000) : null;
      const res = await globalScope.dockAPI.fetchSyncedLyrics(
        mediaState.title || '',
        mediaState.artist || '',
        durSec,
        settings.localLyricsDir || '',
        Boolean(settings.onlineLyricsEnabled),
      ).catch(() => null);
      if (lastSyncedLrcTrackKey !== key) return;
      if (res?.ok && res.syncedLyrics) {
        globalScope.lumeLrcSync.writeCachedLyrics(mediaState.title, mediaState.artist, res);
        activeSyncedLrcEntries = globalScope.lumeLrcSync.parseLrc(res.syncedLyrics);
      } else {
        activeSyncedLrcEntries = [];
      }
      renderFloatingLyrics();
      getDesktopWidgetsCtrl?.()?.renderMedia?.();
      syncSyncedLrcTicker();
    }

    function syncSyncedLrcTicker() {
      clearInterval(syncedLrcTicker);
      syncedLrcTicker = null;
      const mediaState = getMediaState();
      const settings = getSettings();
      const needsTick = !isSettingsWindow && !isSnapZonesWindow
        && isForegroundActive()
        && Boolean(mediaState?.active && mediaState.status === 'Playing')
        && (activeSyncedLrcEntries.length > 0 || (settings.desktopWidgets && settings.desktopWidgetMedia));
      if (!needsTick) return;
      syncedLrcTicker = setInterval(() => {
        const curMedia = getMediaState();
        const curSettings = getSettings();
        if (!isForegroundActive() || !curMedia?.active || curMedia.status !== 'Playing') {
          clearInterval(syncedLrcTicker);
          syncedLrcTicker = null;
          return;
        }
        if (curSettings.floatingLyrics) renderFloatingLyrics();
        if (curSettings.desktopWidgets && curSettings.desktopWidgetMedia) getDesktopWidgetsCtrl?.()?.renderMedia?.();
        const hud = document.querySelector('#dynamicIslandHud');
        const subEl = document.querySelector('#islandSub');
        if (hud && !hud.hidden && hud.classList.contains('is-media-playing') && subEl && activeSyncedLrcEntries.length) {
          const pair = getCurrentSyncedLyricPair();
          if (pair.current && subEl.textContent !== pair.current) subEl.textContent = pair.current;
        }
      }, 250);
    }

    function renderFloatingLyrics() {
      const bar = document.querySelector('#floatingLyricsBar');
      if (!bar) return;
      const settings = getSettings();
      const mediaState = getMediaState();
      const visible = Boolean(!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && settings.floatingLyrics && !settings.presentationMode);
      bar.hidden = !visible;
      if (!visible) {
        scheduleReportHitRects();
        return;
      }
      const textEl = document.querySelector('#floatingLyricsText');
      const nextEl = document.querySelector('#floatingLyricsNext');
      const lockBtn = document.querySelector('#floatingLyricsLockBtn');
      const lines = lyricsLines();
      const isEn = activeLocale() === 'en-US';
      const synced = getCurrentSyncedLyricPair();
      const lyricsIdx = getLyricsIndex();
      let display = '';
      let nextDisplay = '';
      if (synced.current) {
        display = synced.current;
        nextDisplay = synced.next || '';
      } else if (settings.lyricsBar && lines.length) {
        display = lines[lyricsIdx % lines.length];
      } else if (mediaState?.active && (mediaState.title || mediaState.artist)) {
        display = [mediaState.title, mediaState.artist].filter(Boolean).join(' · ');
      } else if (lines.length) {
        display = lines[lyricsIdx % lines.length];
      } else {
        display = isEn ? 'Waiting for playback or custom lyrics…' : '等待播放或自定义歌词…';
      }
      if (textEl) textEl.textContent = display;
      if (nextEl) {
        nextEl.textContent = nextDisplay;
        nextEl.hidden = !nextDisplay;
      }
      const locked = settings.floatingLyricsLocked === true;
      bar.classList.toggle('is-locked', locked);
      if (Number.isFinite(settings.floatingLyricsX) && Number.isFinite(settings.floatingLyricsY)) {
        const maxX = Math.max(8, (globalScope.innerWidth || 1280) - Math.max(120, bar.offsetWidth || 220) - 8);
        const maxY = Math.max(8, (globalScope.innerHeight || 720) - Math.max(36, bar.offsetHeight || 44) - 8);
        bar.classList.add('is-custom-pos');
        bar.style.left = `${Math.max(8, Math.min(maxX, settings.floatingLyricsX))}px`;
        bar.style.top = `${Math.max(8, Math.min(maxY, settings.floatingLyricsY))}px`;
      } else {
        bar.classList.remove('is-custom-pos');
        bar.style.removeProperty('left');
        bar.style.removeProperty('top');
      }
      if (lockBtn) {
        lockBtn.textContent = locked ? '🔒' : '🔓';
        lockBtn.title = locked ? '已锁定鼠标穿透（可在设置取消锁定）' : '锁定/解锁鼠标穿透';
      }
      scheduleReportHitRects();
    }

    let islandCloseTimer = null;
    let islandCloseGen = 0;

    function isReducedMotion() {
      try {
        return Boolean(globalScope.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      } catch {
        return false;
      }
    }

    function finalizeHideDynamicIsland(hud) {
      if (!hud) return;
      islandExpanded = false;
      const drawer = document.querySelector('#islandExpandedDrawer');
      if (drawer) drawer.hidden = true;
      hud.classList.remove('is-closing', 'is-media-playing', 'is-expanded', 'is-audio-reactive', 'is-rich-card', 'is-otp-card');
      hud.hidden = true;
      hud.dataset.hubManaged = '0';
      const actionsRow = document.querySelector('#islandQuickActions');
      if (actionsRow) { actionsRow.hidden = true; actionsRow.replaceChildren(); }
      const otpPill = document.querySelector('#islandOtpBadge');
      if (otpPill) { otpPill.hidden = true; otpPill.textContent = ''; }
      const launcher = getLauncher?.();
      if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
        void globalScope.dockAPI?.setTopBarHeight?.(32);
      } else if (!isTopBarWindow && globalScope.__TAURI__ && !launcher?.isOpen?.() && !settingsPanel?.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden) && !hasOpenStatusFlyout()) {
        void globalScope.dockAPI?.setPopoverOpen?.(false);
      }
      syncAudioMeterTimer();
      scheduleReportHitRects();
    }

    function hideDynamicIsland({ immediate = false } = {}) {
      clearTimeout(dynamicIslandTimer);
      dynamicIslandTimer = null;
      const v034 = getV034Ctrl?.();
      if (immediate && v034?.dismissHub) {
        v034.dismissHub();
      }
      const hud = document.querySelector('#dynamicIslandHud');
      if (!hud || hud.hidden) return;
      if (!immediate && hud.dataset.hubManaged === '1') return;
      if (!immediate && (dynamicIslandHover || islandExpanded)) {
        if (!islandExpanded) dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 1500);
        return;
      }
      if (!immediate && hud.classList.contains('is-closing')) return;
      clearTimeout(islandCloseTimer);
      islandCloseTimer = null;
      const gen = ++islandCloseGen;
      if (!immediate && !isReducedMotion()) {
        hud.classList.add('is-closing');
        islandCloseTimer = setTimeout(() => {
          islandCloseTimer = null;
          if (gen !== islandCloseGen) return;
          finalizeHideDynamicIsland(hud);
        }, 185);
        return;
      }
      finalizeHideDynamicIsland(hud);
    }

    function showDynamicIsland({ mode = 'info', title = '', sub = '', cover = '', glyph = '✦', playing = false, percent = null, durationMs = 3200 } = {}) {
      const settings = getSettings();
      if (isSettingsWindow || !settings.dynamicIsland || settings.presentationMode === true) return;
      if (!isTopBarWindow && settings.topBar) return;
      if (getV034Ctrl?.()?.isHubHoldingIsland?.()) return;
      const hud = document.querySelector('#dynamicIslandHud');
      if (!hud) return;
      clearTimeout(islandCloseTimer);
      islandCloseTimer = null;
      islandCloseGen++;
      hud.dataset.hubManaged = '0';
      hud.classList.remove('is-closing', 'is-rich-card', 'is-otp-card');
      const actionsRow = document.querySelector('#islandQuickActions');
      if (actionsRow) { actionsRow.hidden = true; actionsRow.replaceChildren(); }
      const otpPill = document.querySelector('#islandOtpBadge');
      if (otpPill) { otpPill.hidden = true; otpPill.textContent = ''; }
      const img = document.querySelector('#islandArtImg');
      const gl = document.querySelector('#islandGlyph');
      const titleEl = document.querySelector('#islandTitle');
      const subEl = document.querySelector('#islandSub');
      const meter = document.querySelector('#islandMeter');
      const fill = document.querySelector('#islandMeterFill');
      const eq = document.querySelector('#islandEq');
      const ctrls = document.querySelector('#islandMediaControls');
      const playBtn = document.querySelector('#islandPlayBtn');
      if (titleEl) titleEl.textContent = title || '';
      if (subEl) { subEl.textContent = sub || ''; subEl.hidden = !sub; }
      if (img && gl) {
        if (cover && /^data:image\//i.test(cover)) {
          img.src = cover;
          img.hidden = false;
          gl.hidden = true;
        } else {
          img.hidden = true;
          gl.hidden = false;
          gl.textContent = glyph || '✦';
        }
      }
      if (meter && fill) {
        const hasPct = Number.isFinite(percent);
        meter.hidden = !hasPct;
        if (hasPct) fill.style.transform = `scaleX(${(Math.max(0, Math.min(100, percent)) / 100).toFixed(3)})`;
      }
      if (eq) eq.hidden = mode !== 'media';
      if (ctrls) ctrls.hidden = mode !== 'media';
      if (playBtn) playBtn.textContent = playing ? '❚❚' : '▶';
      hud.classList.toggle('is-media-playing', mode === 'media' && Boolean(playing));
      hud.hidden = false;
      applyIslandPosition();
      if (islandExpanded) paintIslandVolumeControls();
      const launcher = getLauncher?.();
      if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
        void globalScope.dockAPI?.setTopBarHeight?.(islandExpanded ? 184 : 110);
      } else if (!isTopBarWindow && globalScope.__TAURI__ && !launcher?.isOpen?.() && !settingsPanel?.classList.contains('is-open')) {
        void globalScope.dockAPI?.setPopoverOpen?.(true);
      }
      syncAudioMeterTimer();
      scheduleReportHitRects();
      clearTimeout(dynamicIslandTimer);
      if (!islandExpanded) {
        dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), Math.max(1200, durationMs));
      }
    }

    document.querySelector('#floatingLyricsLockBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      const settings = getSettings();
      settings.floatingLyricsLocked = !settings.floatingLyricsLocked;
      persistPreferences();
      renderFloatingLyrics();
      showToast(settings.floatingLyricsLocked ? '悬浮歌词已锁定并启用鼠标穿透（可在设置关闭再开启解锁）' : '已解锁悬浮歌词');
    });
    document.querySelector('#floatingLyricsCloseBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      const settings = getSettings();
      settings.floatingLyrics = false;
      settings.floatingLyricsLocked = false;
      syncPreferenceControls();
      persistPreferences();
      renderFloatingLyrics();
      if (!isSettingsWindow && !isMirrorDock) void globalScope.dockAPI?.setMediaEnabled?.(needsMediaPolling());
    });
    (() => {
      const bar = document.querySelector('#floatingLyricsBar');
      if (!bar) return;
      let drag = null;
      bar.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || getSettings().floatingLyricsLocked || ev.target.closest('button')) return;
        const rect = bar.getBoundingClientRect();
        drag = { sx: ev.clientX, sy: ev.clientY, ox: rect.left, oy: rect.top, moved: false };
        bar.setPointerCapture?.(ev.pointerId);
      });
      bar.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        const dx = ev.clientX - drag.sx;
        const dy = ev.clientY - drag.sy;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
        if (!drag.moved) {
          drag.moved = true;
          bar.classList.add('is-custom-pos', 'is-dragging');
        }
        const maxX = Math.max(8, (globalScope.innerWidth || 1280) - bar.offsetWidth - 8);
        const maxY = Math.max(8, (globalScope.innerHeight || 720) - bar.offsetHeight - 8);
        bar.style.left = `${Math.max(8, Math.min(maxX, Math.round(drag.ox + dx)))}px`;
        bar.style.top = `${Math.max(8, Math.min(maxY, Math.round(drag.oy + dy)))}px`;
      });
      const endDrag = () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        bar.classList.remove('is-dragging');
        if (!moved) return;
        const r = bar.getBoundingClientRect();
        const settings = getSettings();
        settings.floatingLyricsX = Math.max(8, Math.round(r.left));
        settings.floatingLyricsY = Math.max(8, Math.round(r.top));
        persistPreferences();
        scheduleReportHitRects();
      };
      bar.addEventListener('pointerup', endDrag);
      bar.addEventListener('pointercancel', endDrag);
      bar.addEventListener('dblclick', (ev) => {
        if (ev.target.closest('button') || getSettings().floatingLyricsLocked) return;
        const settings = getSettings();
        settings.floatingLyricsX = null;
        settings.floatingLyricsY = null;
        persistPreferences();
        renderFloatingLyrics();
        showToast('悬浮歌词已恢复居中默认位置');
      });
    })();

    (() => {
      const hud = document.querySelector('#dynamicIslandHud');
      if (!hud) return;
      let drag = null;
      hud.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.target.closest('button, input, a')) return;
        const rect = hud.getBoundingClientRect();
        drag = { sx: ev.clientX, sy: ev.clientY, ox: rect.left, oy: rect.top, moved: false };
        clearTimeout(dynamicIslandTimer);
        hud.setPointerCapture?.(ev.pointerId);
      });
      hud.addEventListener('pointermove', (ev) => {
        if (!drag) return;
        const dx = ev.clientX - drag.sx;
        const dy = ev.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < 5) return;
        if (!drag.moved) {
          drag.moved = true;
          islandDragging = true;
          hud.classList.add('is-custom-pos', 'is-dragging');
        }
        const winW = Math.max(320, globalScope.innerWidth || 1280);
        const winH = Math.max(120, globalScope.innerHeight || 540);
        const w = Math.max(220, hud.offsetWidth || 264);
        const h = Math.max(44, hud.offsetHeight || 54);
        const nextLeft = Math.max(8, Math.min(Math.max(8, winW - w - 8), Math.round(drag.ox + dx)));
        const nextTop = Math.max(8, Math.min(Math.max(8, winH - h - 8), Math.round(drag.oy + dy)));
        hud.style.left = `${nextLeft}px`;
        hud.style.top = `${nextTop}px`;
      });
      const finishIslandDrag = () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        islandDragging = false;
        hud.classList.remove('is-dragging');
        if (!moved) return;
        suppressIslandClickUntil = Date.now() + 260;
        const r = hud.getBoundingClientRect();
        const winW = Math.max(320, globalScope.innerWidth || 1280);
        const winH = Math.max(120, globalScope.innerHeight || 540);
        const settings = getSettings();
        settings.dynamicIslandOffsetX = Math.round((r.left + r.width / 2) - (winW / 2));
        settings.dynamicIslandOffsetY = isIslandTopAnchored()
          ? Math.max(8, Math.round(r.top))
          : Math.max(8, Math.round(winH - r.bottom));
        const resetBtn = document.querySelector('#islandResetPosBtn');
        if (resetBtn) resetBtn.hidden = false;
        syncPreferenceControls?.();
        persistPreferences?.();
        scheduleReportHitRects?.();
      };
      hud.addEventListener('pointerup', finishIslandDrag);
      hud.addEventListener('pointercancel', finishIslandDrag);
      hud.addEventListener('dblclick', (ev) => {
        if (ev.target.closest('button, input, a')) return;
        ev.preventDefault();
        suppressIslandClickUntil = Date.now() + 260;
        resetIslandPosition();
      });
      hud.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        hideDynamicIsland({ immediate: true });
      });
      hud.addEventListener('auxclick', async (ev) => {
        if (ev.button !== 1) return;
        ev.preventDefault();
        const nextMuted = !getCurrentVolumeState()?.muted;
        if (globalScope.dockAPI?.setSystemVolume) {
          const v = await globalScope.dockAPI.setSystemVolume(null, nextMuted).catch(() => null);
          if (v?.supported) paintVolumeUI?.(v);
        } else if (globalScope.dockAPI?.adjustVolume) {
          await Promise.resolve(globalScope.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI?.());
        }
      });
      let islandWheelAt = 0;
      hud.addEventListener('wheel', (ev) => {
        if (Math.abs(ev.deltaY) < 1) return;
        ev.preventDefault();
        const now = Date.now();
        if (now - islandWheelAt < 55) return;
        islandWheelAt = now;
        const step = ev.deltaY < 0 ? 4 : -4;
        const curPct = Math.max(0, Math.min(100, Math.round(Number(getCurrentVolumeState()?.percent) || 50)));
        const nextPct = Math.max(0, Math.min(100, curPct + step));
        if (globalScope.dockAPI?.setSystemVolume) {
          void globalScope.dockAPI.setSystemVolume(nextPct, nextPct === 0).then(v => { if (v?.supported) paintVolumeUI?.(v); }).catch(() => null);
        } else if (globalScope.dockAPI?.adjustVolume) {
          void Promise.resolve(globalScope.dockAPI.adjustVolume(step, false)).then(() => void refreshSystemVolumeUI?.());
        }
      }, { passive: false });
    })();

    const onWindowResize = () => {
      const hud = document.querySelector('#dynamicIslandHud');
      if (hud && !hud.hidden) applyIslandPosition();
    };
    globalScope.addEventListener?.('resize', onWindowResize);

    document.querySelector('#dynamicIslandHud')?.addEventListener('pointerenter', () => { dynamicIslandHover = true; clearTimeout(dynamicIslandTimer); });
    document.querySelector('#dynamicIslandHud')?.addEventListener('pointerleave', () => {
      dynamicIslandHover = false;
      if (islandExpanded || islandDragging) return;
      clearTimeout(dynamicIslandTimer);
      dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 1800);
    });
    document.querySelector('#dynamicIslandHud')?.addEventListener('click', (event) => {
      if (Date.now() < suppressIslandClickUntil) return;
      if (event.target.closest('button, input, a')) return;
      setIslandExpanded(!islandExpanded);
    });
    document.querySelector('#islandDismissBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      hideDynamicIsland({ immediate: true });
    });
    document.querySelector('#islandResetPosBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      resetIslandPosition();
    });
    document.querySelector('#islandCollapseBtn')?.addEventListener('click', (event) => {
      event.stopPropagation();
      setIslandExpanded(false);
    });
    document.querySelector('#islandVolSlider')?.addEventListener('input', (event) => {
      const val = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
      const out = document.querySelector('#islandVolVal');
      if (out) out.textContent = val === 0 ? '静音' : `${val}%`;
      void globalScope.dockAPI?.setSystemVolume?.(val, val === 0).then(v => { if (v?.supported) paintVolumeUI(v); }).catch(() => null);
    });
    document.querySelector('#islandMuteBtn')?.addEventListener('click', async (event) => {
      event.stopPropagation();
      const nextMuted = !getCurrentVolumeState().muted;
      if (globalScope.dockAPI?.setSystemVolume) {
        const v = await globalScope.dockAPI.setSystemVolume(null, nextMuted).catch(() => null);
        if (v?.supported) paintVolumeUI(v);
      } else if (globalScope.dockAPI?.adjustVolume) {
        await Promise.resolve(globalScope.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
      }
    });
    document.querySelector('#islandPrevBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void globalScope.dockAPI?.controlMedia?.('previous'); });
    document.querySelector('#islandPlayBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void globalScope.dockAPI?.controlMedia?.('play-pause'); });
    document.querySelector('#islandNextBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void globalScope.dockAPI?.controlMedia?.('next'); });

    function dispose() {
      clearTimeout(dynamicIslandTimer);
      clearTimeout(islandCloseTimer);
      clearInterval(audioMeterTimer);
      clearInterval(syncedLrcTicker);
      dynamicIslandTimer = null;
      islandCloseTimer = null;
      audioMeterTimer = null;
      syncedLrcTicker = null;
      globalScope.removeEventListener?.('resize', onWindowResize);
    }

    return {
      paintIslandVolumeControls,
      setIslandExpanded,
      clearAudioReactiveVars,
      syncAudioMeterTimer,
      getCurrentSyncedLyricPair,
      syncLyricsForCurrentTrack,
      syncSyncedLrcTicker,
      renderFloatingLyrics,
      hideDynamicIsland,
      showDynamicIsland,
      applyIslandPosition,
      resetIslandPosition,
      isExpanded: () => islandExpanded,
      dispose,
    };
  }

  const api = Object.freeze({ createDynamicIslandUI });
  globalScope.lumeDynamicIslandUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
