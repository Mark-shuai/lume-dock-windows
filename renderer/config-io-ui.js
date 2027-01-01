(function initLumeConfigIoUI(globalScope) {
  'use strict';

  function sanitizeLumePackIconRecords(rawRecords, flatApps, { keysFor, exeBasename, boundedString } = {}) {
    const out = [];
    const baseFn = typeof exeBasename === 'function'
      ? exeBasename
      : (raw) => (String(raw || '').trim().replace(/\//g, '\\').split('\\').pop() || '').toLowerCase();
    const boundFn = typeof boundedString === 'function'
      ? boundedString
      : (v, maxLen) => String(v || '').trim().slice(0, maxLen);
    for (const rec of (Array.isArray(rawRecords) ? rawRecords : [])) {
      if (!rec || typeof rec.icon !== 'string' || !Array.isArray(rec.keys)) continue;
      const safeKeys = new Set();
      for (const k of rec.keys) {
        if (typeof k !== 'string' || !k) continue;
        if (k.startsWith('item:')) { safeKeys.add(k); continue; }
        const base = baseFn(k);
        if (base && base.length <= 64) {
          safeKeys.add(base);
          const stem = base.replace(/\.(?:exe|lnk|appref-ms|url)$/i, '');
          if (stem) safeKeys.add(stem);
        }
      }
      for (const app of (Array.isArray(flatApps) ? flatApps : [])) {
        const appKeys = typeof keysFor === 'function' ? (keysFor(app) || []) : [];
        if (appKeys.some((ak) => rec.keys.includes(ak))) {
          const cleanName = boundFn(app.name, 48).toLowerCase();
          if (cleanName) safeKeys.add(cleanName);
        }
      }
      if (safeKeys.size > 0) out.push({ keys: [...safeKeys].slice(0, 12), icon: rec.icon });
    }
    return out.slice(0, 64);
  }

  function createConfigIoUI(deps) {
    const {
      getState,
      setState,
      getDockGeometryState,
      customIconStore,
      dockShell,
      lyricsConfig,
      themeSelect,
      getRecycleBinToggle,
      lyricsToggle,
      legacyMigrationBanner,
      legacyMigrationMeta,
      migrateLegacyButton,
      glassControls,
      MIGRATION_DISMISSED_KEY,
      ICON_PACK_BACKUP_KEY,
      syncActiveProfileItems,
      lyricsLines,
      showToast,
      normalizeItems,
      flattenPinnedApps,
      targetKey,
      safeTarget,
      normalizeSettings,
      normalizeRecent,
      normalizeProfiles,
      save,
      applyTheme,
      applyLanguage,
      applyGlassSettings,
      applyDockPreferences,
      syncPreferenceControls,
      renderProfileBar,
      renderQuickNotes,
      renderLyrics,
      parseDodgeExcludeList,
      needsMediaPolling,
      syncSystemInfoTimers,
      syncDynamicRunningSection,
      renderDock,
      isLauncherOpen,
      renderLauncher,
      syncRunningTimer,
      isSettingsPanelOpen,
      renderManageList,
      exeBasename,
      boundedString,
      recordTimeMachineAuto,
      persistPreferences,
    } = deps || {};

    function exportPayload() {
      customIconStore.sync();
      syncActiveProfileItems();
      const { items, settings, profileState, recentItems, libraryItems, dismissedTargets, hiddenTargets } = getState();
      let exportedNotes = [];
      try {
        const rawNotes = JSON.parse(localStorage.getItem('lume-dock-quick-notes-v1') || '[]');
        if (Array.isArray(rawNotes)) {
          exportedNotes = rawNotes
            .filter((n) => n && typeof n.text === 'string' && n.text.trim())
            .slice(0, 100)
            .map((n) => ({ id: String(n.id || ''), text: n.text.slice(0, 200), done: Boolean(n.done) }));
        }
      } catch {}
      return {
        format: 'lume-dock-config',
        version: 2,
        exportedAt: new Date().toISOString(),
        items,
        settings,
        profiles: profileState,
        recentItems,
        libraryItems,
        customIcons: customIconStore.export(),
        dismissedTargets: [...dismissedTargets],
        hiddenTargets: [...hiddenTargets],
        quickNotes: exportedNotes,
      };
    }

    function diagnosticSummary() {
      customIconStore.sync();
      const { items, settings, recentItems, libraryItems, dismissedTargets } = getState();
      const geo = getDockGeometryState();
      const customRecords = customIconStore.export?.();
      const {
        lyricsTitle, lyricsArtist, lyricsText, quickBookmarks, quickSnippets,
        customSearchEngines, weatherCity, dockBgImage, customClickSoundData,
        customHoverSoundData, ...safePreferences
      } = settings;
      const dockEl = document.querySelector('#dock');
      return {
        preferences: safePreferences,
        autostart: geo.privilegeStatus ? {
          supported: Boolean(geo.privilegeStatus.supported),
          isElevated: Boolean(geo.privilegeStatus.isElevated),
          autostartEnabled: Boolean(geo.privilegeStatus.autostartEnabled),
          autostartElevated: Boolean(geo.privilegeStatus.autostartElevated),
          autostartPathMatches: geo.privilegeStatus.autostartPathMatches !== false,
          hasLegacyRunEntry: Boolean(geo.privilegeStatus.hasLegacyRunEntry),
        } : undefined,
        dockGeometry: !geo.isSettingsWindow && !geo.isTopBarWindow && !geo.isWidgetsWindow && !geo.isSnapZonesWindow ? {
          innerWidth: globalScope.innerWidth,
          innerHeight: globalScope.innerHeight,
          devicePixelRatio: globalScope.devicePixelRatio,
          dockStyleWidth: dockEl?.style?.width || '',
          dockClientWidth: dockEl?.clientWidth || 0,
          rowScrollWidth: geo.dockRow?.scrollWidth || 0,
          rowClientWidth: geo.dockRow?.clientWidth || 0,
          isScrollable: Boolean(geo.dockRow?.classList?.contains('is-scrollable')),
          lastSentTightSpan: geo.lastSentTightSpan,
          lastSentModuleSpan: geo.lastSentModuleSpan,
          effectiveViewportScale: geo.effectiveViewportScale,
          dockSpanDeficitBoost: geo.dockSpanDeficitBoost,
          lastNativeLayoutReport: geo.lastNativeLayoutReport,
        } : undefined,
        counts: {
          pinnedItems: items.filter((item) => item.type !== 'separator').length,
          separators: items.filter((item) => item.type === 'separator').length,
          libraryItems: libraryItems.length,
          recentItems: recentItems.length,
          dismissedTargets: dismissedTargets.size,
          customIcons: Array.isArray(customRecords) ? customRecords.length : 0,
          lyricsLines: lyricsLines().length,
        },
      };
    }

    let diagnosticsExportPending = false;
    async function exportDiagnostics() {
      if (diagnosticsExportPending) return;
      if (!globalScope.dockAPI?.exportDiagnostics) { showToast('请在 Lume Dock 应用中导出诊断报告'); return; }
      const button = document.querySelector('#exportDiagnosticsButton');
      diagnosticsExportPending = true;
      if (button) button.disabled = true;
      try {
        const result = await globalScope.dockAPI.exportDiagnostics(diagnosticSummary());
        if (result.ok) showToast('诊断报告已导出（已脱敏，未上传）');
        else if (!result.canceled) showToast(result.message || '导出诊断报告失败');
      } catch { showToast('导出诊断报告失败，请重试'); }
      finally {
        diagnosticsExportPending = false;
        if (button) button.disabled = false;
      }
    }

    async function exportConfig() {
      try {
        if (!globalScope.dockAPI?.exportConfig) { showToast('请在 Lume Dock 应用中导出配置'); return; }
        const payload = exportPayload();
        const result = await globalScope.dockAPI.exportConfig(payload);
        if (result.ok) {
          const pinnedCount = payload.items.filter((i) => i.type !== 'separator').length;
          const profileCount = payload.profiles?.list?.length || 1;
          const iconCount = Array.isArray(payload.customIcons) ? payload.customIcons.length : 0;
          const noteCount = Array.isArray(payload.quickNotes) ? payload.quickNotes.length : 0;
          const extras = [
            `${pinnedCount} 项固定`,
            `${profileCount} 套场景`,
            iconCount ? `${iconCount} 个自定义图标` : '',
            noteCount ? `${noteCount} 条便签` : '',
          ].filter(Boolean).join(' · ');
          showToast(`完整备份已导出（${extras}）`);
        } else if (!result.canceled) showToast(result.message || '导出配置失败');
      } catch { showToast('导出配置失败，请重试'); }
    }

    function validImportedItems(value) {
      if (!Array.isArray(value)) return [];
      return normalizeItems(value, []).map((item, index) => ({ ...item, id: `imported-${Date.now()}-${index}` }));
    }

    function applyImportedConfigData(data, { toastPrefix = '已导入配置', copiedShortcuts = 0 } = {}) {
      const prev = getState();
      const importedItems = validImportedItems(data?.items);
      const existing = new Set(flattenPinnedApps(prev.items).map((item) => targetKey(item.target)).filter(Boolean));
      const fresh = [];
      for (const item of importedItems) {
        if (item.type === 'separator') {
          fresh.push(item);
        } else if (item.type === 'group') {
          const keptChildren = (item.children || []).filter((c) => !existing.has(targetKey(c.target)));
          for (const c of keptChildren) existing.add(targetKey(c.target));
          fresh.push({ ...item, children: keptChildren });
        } else if (!existing.has(targetKey(item.target))) {
          existing.add(targetKey(item.target));
          fresh.push(item);
        }
      }
      const previous = { ...prev };
      const previousIcons = localStorage.getItem(globalScope.customIcons.STORAGE_KEY);
      const previousNotes = localStorage.getItem('lume-dock-quick-notes-v1');
      const nextPatch = {
        items: [...prev.items, ...fresh].slice(0, 500),
      };
      if (data?.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
        nextPatch.settings = normalizeSettings({ ...prev.settings, ...data.settings });
      }
      if (Array.isArray(data?.dismissedTargets)) {
        nextPatch.dismissedTargets = new Set(data.dismissedTargets.map(safeTarget).filter(Boolean).slice(0, 500));
      }
      if (Array.isArray(data?.hiddenTargets)) {
        nextPatch.hiddenTargets = new Set(data.hiddenTargets.map(safeTarget).map(targetKey).filter(Boolean).slice(0, 500));
      }
      if (Array.isArray(data?.recentItems)) {
        nextPatch.recentItems = normalizeRecent(data.recentItems);
      }
      if (Array.isArray(data?.libraryItems)) {
        nextPatch.libraryItems = normalizeItems([...prev.libraryItems, ...data.libraryItems], [], false, 2000);
      }
      if (data?.profiles) {
        nextPatch.profileState = normalizeProfiles(data.profiles, nextPatch.items);
      }
      setState(nextPatch);
      if (!data?.profiles) syncActiveProfileItems();

      let customIconsWritten = false;
      let notesWritten = false;
      let importedNoteCount = 0;
      try {
        if (data?.customIcons !== undefined) { customIconStore.import(data.customIcons); customIconsWritten = true; }
        if (Array.isArray(data?.quickNotes)) {
          const cleanNotes = data.quickNotes
            .filter((n) => n && typeof n.text === 'string' && n.text.trim())
            .slice(0, 100)
            .map((n, idx) => ({ id: String(n.id || `imp-note-${Date.now()}-${idx}`), text: n.text.slice(0, 200), done: Boolean(n.done) }));
          importedNoteCount = cleanNotes.length;
          localStorage.setItem('lume-dock-quick-notes-v1', JSON.stringify(cleanNotes));
          notesWritten = true;
        }
        if (!save()) throw new Error('本地配置保存失败');
      } catch (failure) {
        setState(previous);
        if (customIconsWritten) {
          if (previousIcons === null) localStorage.removeItem(globalScope.customIcons.STORAGE_KEY);
          else localStorage.setItem(globalScope.customIcons.STORAGE_KEY, previousIcons);
          customIconStore.sync();
        }
        if (notesWritten) {
          if (previousNotes === null) localStorage.removeItem('lume-dock-quick-notes-v1');
          else localStorage.setItem('lume-dock-quick-notes-v1', previousNotes);
        }
        showToast(failure.message || '导入配置失败');
        return false;
      }

      const { settings } = getState();
      if (themeSelect) themeSelect.value = ['system', 'light', 'dark'].includes(settings.theme) ? settings.theme : 'dark';
      applyTheme();
      applyLanguage({ rerender: false });
      applyGlassSettings();
      applyDockPreferences();
      syncPreferenceControls();
      renderProfileBar();
      if (notesWritten && typeof renderQuickNotes === 'function') renderQuickNotes();
      void globalScope.dockAPI?.setFullscreenHide?.(settings.hideOnFullscreen);
      for (const [id, outputId, unit] of glassControls) {
        const inp = document.querySelector(`#${id}`);
        const out = document.querySelector(`#${outputId}`);
        if (inp) inp.value = settings[id];
        if (out) out.textContent = `${settings[id]}${unit}`;
      }
      for (const key of ['autoHide', 'launch', 'magnify', 'systemInfo']) {
        const toggle = document.querySelector(`#${key}Toggle`);
        if (toggle) toggle.checked = Boolean(settings[key]);
      }
      const rbToggle = typeof getRecycleBinToggle === 'function' ? getRecycleBinToggle() : null;
      if (rbToggle) rbToggle.checked = Boolean(settings.showRecycleBin);
      if (lyricsToggle) lyricsToggle.checked = Boolean(settings.lyricsBar);
      if (lyricsConfig) lyricsConfig.hidden = !settings.lyricsBar;
      renderLyrics({ reset: true });
      document.body.classList.toggle('no-magnify', !settings.magnify);
      dockShell?.classList?.toggle('system-info-disabled', !settings.systemInfo);
      void globalScope.dockAPI?.setAutoHide?.(Boolean(settings.autoHide));
      void globalScope.dockAPI?.setDodgeWindow?.(Boolean(settings.dodgeWindow));
      void globalScope.dockAPI?.setDodgeExcludeApps?.(parseDodgeExcludeList(settings.dodgeExcludeApps));
      if (globalScope.dockAPI?.setTaskbarMode) void globalScope.dockAPI.setTaskbarMode(settings.taskbarMode || 'off');
      else void globalScope.dockAPI?.setTaskbarAutoHide?.(Boolean(settings.hideTaskbar));
      void globalScope.dockAPI?.setTaskbarAppearance?.(settings.taskbarAppearance || 'default', document.documentElement.dataset.theme !== 'light');
      void globalScope.dockAPI?.setDisplayMode?.(settings.displayMode);
      void globalScope.dockAPI?.setMediaEnabled?.(needsMediaPolling());
      void globalScope.dockAPI?.setLauncherShortcut?.(settings.launcherShortcut);
      void globalScope.dockAPI?.setBossKey?.(settings.bossKey || '');
      void globalScope.dockAPI?.setTopBar?.(Boolean(settings.topBar));
      void globalScope.dockAPI?.setTopBarAllDisplays?.(Boolean(settings.topBarAllDisplays));
      void globalScope.dockAPI?.setDesktopWidgetsWindow?.(Boolean(settings.desktopWidgets));
      void globalScope.dockAPI?.setSnapZones?.(Boolean(settings.snapZonesEnabled), settings.snapZonesLayout || 'code-browse');
      void globalScope.dockAPI?.setClipboardHistory?.(Boolean(settings.clipboardHistory));
      void globalScope.dockAPI?.setScreenshotFlyin?.(Boolean(settings.dynamicIsland && settings.screenshotFlyin !== false))?.catch?.(() => null);
      void globalScope.dockAPI?.setDownloadFlyin?.(Boolean(settings.dynamicIsland && settings.downloadFlyin !== false))?.catch?.(() => null);
      void globalScope.dockAPI?.setOtpCapture?.(Boolean(settings.dynamicIsland && settings.otpCapture !== false))?.catch?.(() => null);
      void globalScope.dockAPI?.setGlassAltTab?.(settings.glassAltTab === true)?.catch?.(() => null);
      void globalScope.dockAPI?.setClipboardShortcut?.(settings.clipboardShortcut || '');
      void globalScope.dockAPI?.setWindowSnapHotkeys?.(Boolean(settings.winSnapHotkeys));
      void globalScope.dockAPI?.setSlotShortcutMode?.(settings.slotShortcutMode);
      if (!settings.launchElevated) void globalScope.dockAPI?.setLoginItem?.(Boolean(settings.launch));
      syncSystemInfoTimers();
      syncDynamicRunningSection();
      renderDock();
      if (isLauncherOpen?.()) renderLauncher?.({ preserveScroll: true });
      syncRunningTimer();
      if (isSettingsPanelOpen?.()) renderManageList();
      const shortcutNote = copiedShortcuts > 0 ? `，同步 ${copiedShortcuts} 个收纳快捷方式` : '';
      const noteText = importedNoteCount > 0 ? `、${importedNoteCount} 条便签` : '';
      showToast(`${toastPrefix}，新增 ${fresh.length} 个入口${noteText}${shortcutNote}`);
      return true;
    }

    async function importConfig() {
      try {
        if (!globalScope.dockAPI?.importConfig) { showToast('请在 Lume Dock 应用中导入配置'); return; }
        const result = await globalScope.dockAPI.importConfig();
        if (!result.ok) { if (!result.canceled) showToast(result.message || '导入配置失败'); return; }
        applyImportedConfigData(result.data, { toastPrefix: '已导入配置' });
      } catch { showToast('导入配置失败，请重试'); }
    }

    let legacyMigrationPending = false;
    async function checkLegacyMigration() {
      if (!globalScope.dockAPI?.detectLegacyConfig) return;
      if (migrateLegacyButton) migrateLegacyButton.hidden = false;
      if (!legacyMigrationBanner) return;
      try {
        if (localStorage.getItem(MIGRATION_DISMISSED_KEY) === '1') {
          legacyMigrationBanner.hidden = true;
          return;
        }
        const info = await globalScope.dockAPI.detectLegacyConfig();
        if (!info?.found) {
          legacyMigrationBanner.hidden = true;
          return;
        }
        const parts = [];
        if (info.itemCount) parts.push(`${info.itemCount} 个固定应用`);
        if (info.profileCount > 1) parts.push(`${info.profileCount} 个场景`);
        if (info.customIconCount) parts.push(`${info.customIconCount} 个自定义图标`);
        if (info.shortcutFiles) parts.push(`${info.shortcutFiles} 个收纳快捷方式`);
        if (legacyMigrationMeta) legacyMigrationMeta.textContent = parts.length ? `包含 ${parts.join(' · ')}，不会删除旧版数据` : '可一键无损同步旧版设置与快捷方式';
        legacyMigrationBanner.hidden = false;
      } catch {
        if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
      }
    }

    async function runLegacyMigration() {
      if (legacyMigrationPending) return;
      if (!globalScope.dockAPI?.migrateLegacyConfig) { showToast('当前环境不支持旧版迁移，可使用“导入配置”'); return; }
      legacyMigrationPending = true;
      const runBtn = document.querySelector('#runLegacyMigrationBtn');
      if (runBtn) runBtn.disabled = true;
      if (migrateLegacyButton) migrateLegacyButton.disabled = true;
      try {
        const res = await globalScope.dockAPI.migrateLegacyConfig();
        if (!res?.ok || !res.data) {
          showToast(res?.message || '未找到可迁移的旧版配置');
          return;
        }
        const ok = applyImportedConfigData(res.data, {
          toastPrefix: '已从旧版 Electron 迁移配置',
          copiedShortcuts: Number(res.copiedShortcuts) || 0,
        });
        if (ok) {
          try { localStorage.setItem(MIGRATION_DISMISSED_KEY, '1'); } catch {}
          if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
        }
      } catch {
        showToast('旧版配置迁移失败，可改用旧版导出 JSON 后导入');
      } finally {
        legacyMigrationPending = false;
        if (runBtn) runBtn.disabled = false;
        if (migrateLegacyButton) migrateLegacyButton.disabled = false;
      }
    }

    function sanitizeCustomIconsForLumePack() {
      return sanitizeLumePackIconRecords(customIconStore.export(), flattenPinnedApps(getState().items), {
        keysFor: (app) => globalScope.customIcons?.keysFor?.(app) || [],
        exeBasename,
        boundedString,
      });
    }

    function applyLumePackIcons(packIcons) {
      if (!Array.isArray(packIcons) || !packIcons.length) return 0;
      const prevSnapshot = customIconStore.export();
      const flat = flattenPinnedApps(getState().items);
      let applied = 0;
      const builtinOnly = [];
      for (const rec of packIcons) {
        if (!rec || typeof rec.icon !== 'string' || !Array.isArray(rec.keys) || !rec.keys.length) continue;
        const keySet = new Set(rec.keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean));
        let matchedAny = false;
        for (const app of flat) {
          const itemKey = `item:${String(app.id || '').toLowerCase()}`;
          const base = exeBasename(app.target || '');
          const stem = base.replace(/\.(?:exe|lnk|appref-ms|url)$/i, '');
          const nameKey = String(app.name || '').trim().toLowerCase();
          if (keySet.has(itemKey) || (base && keySet.has(base)) || (stem && keySet.has(stem)) || (nameKey && keySet.has(nameKey))) {
            try { customIconStore.set(app, rec.icon); applied++; matchedAny = true; } catch {}
          }
        }
        const itemKeys = [...keySet].filter((k) => k.startsWith('item:'));
        if (!matchedAny && itemKeys.length) {
          builtinOnly.push({ keys: itemKeys, icon: rec.icon });
        }
      }
      if (builtinOnly.length) {
        try { customIconStore.import(builtinOnly); applied += builtinOnly.length; } catch {}
      }
      if (applied > 0) {
        try { localStorage.setItem(ICON_PACK_BACKUP_KEY, JSON.stringify({ savedAt: Date.now(), records: prevSnapshot })); } catch {}
      }
      return applied;
    }

    document.querySelector('#runLegacyMigrationBtn')?.addEventListener('click', () => void runLegacyMigration());
    document.querySelector('#migrateLegacyButton')?.addEventListener('click', () => void runLegacyMigration());
    document.querySelector('#dismissLegacyBannerBtn')?.addEventListener('click', () => {
      try { localStorage.setItem(MIGRATION_DISMISSED_KEY, '1'); } catch {}
      if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
    });

    document.querySelector('#exportLumePackBtn')?.addEventListener('click', async () => {
      if (!globalScope.dockAPI?.exportLumePack) { showToast('.lumepack 导出仅在桌面客户端可用'); return; }
      const { settings, profileState } = getState();
      const code = globalScope.themeShare?.encodeThemeCode?.(settings);
      const decoded = code ? globalScope.themeShare?.decodeThemeCode?.(code) : null;
      const themeSettings = decoded?.ok ? decoded.patch : {};
      const activeProf = profileState.list.find((p) => p.id === profileState.activeId);
      const payload = {
        name: activeProf?.name ? `Lume-${activeProf.name}` : 'Lume-Desk-Setup',
        author: 'Lume Dock User',
        themeSettings,
        backdropDataUrl: settings.dockBgImage || '',
        clickSoundDataUrl: settings.customClickSoundData || '',
        hoverSoundDataUrl: settings.customHoverSoundData || '',
        customIcons: sanitizeCustomIconsForLumePack(),
      };
      try {
        const res = await globalScope.dockAPI.exportLumePack(payload);
        if (!res || res.canceled) return;
        if (!res.ok) { showToast(res.message || '导出 .lumepack 失败'); return; }
        const kb = Math.max(1, Math.round((Number(res.bytes) || 0) / 1024));
        showToast(`已导出 .lumepack 整套皮肤包（${kb} KB，零隐私路径）`);
        if (res.path) void globalScope.dockAPI?.revealTarget?.(res.path);
      } catch {
        showToast('导出 .lumepack 失败，请重试');
      }
    });

    document.querySelector('#importLumePackBtn')?.addEventListener('click', async () => {
      if (!globalScope.dockAPI?.importLumePack) { showToast('.lumepack 导入仅在桌面客户端可用'); return; }
      try {
        const res = await globalScope.dockAPI.importLumePack();
        if (!res || res.canceled) return;
        if (!res.ok) { showToast(res.message || '导入 .lumepack 失败'); return; }
        recordTimeMachineAuto('导入 .lumepack 前');
        const { settings } = getState();
        const patch = res.themeSettings && typeof res.themeSettings === 'object' ? res.themeSettings : {};
        Object.assign(settings, patch);
        if (typeof res.backdropDataUrl === 'string' && res.backdropDataUrl.startsWith('data:image/')) {
          settings.dockBgImage = res.backdropDataUrl;
        }
        if (typeof res.clickSoundDataUrl === 'string' && res.clickSoundDataUrl.startsWith('data:audio/')) {
          settings.customClickSoundData = res.clickSoundDataUrl;
          settings.clickSound = 'custom';
        }
        if (typeof res.hoverSoundDataUrl === 'string' && res.hoverSoundDataUrl.startsWith('data:audio/')) {
          settings.customHoverSoundData = res.hoverSoundDataUrl;
          settings.hoverSound = 'custom';
        }
        const normalized = normalizeSettings(settings);
        setState({ settings: normalized });
        const iconCount = applyLumePackIcons(res.customIcons);
        applyTheme();
        applyGlassSettings();
        applyDockPreferences({ forceLayout: true });
        syncPreferenceControls();
        document.body.classList.toggle('no-magnify', !normalized.magnify);
        const geo = getDockGeometryState();
        if (!geo.isTopBarWindow && !geo.isMirrorDock) void globalScope.dockAPI?.setTopBar?.(Boolean(normalized.topBar));
        renderDock();
        persistPreferences();
        void globalScope.dockAPI?.notifySharedState?.({ source: globalScope.dockAPI?.getWindowLabel?.() || 'settings' });
        showToast(`已应用 .lumepack 皮肤包「${res.name || '社区皮肤'}」${iconCount > 0 ? `（含 ${iconCount} 枚自定义图标，已自动备份原图标）` : ''}`);
      } catch {
        showToast('导入 .lumepack 失败，请确认文件完整');
      }
    });

    return {
      exportPayload,
      diagnosticSummary,
      exportDiagnostics,
      exportConfig,
      validImportedItems,
      applyImportedConfigData,
      importConfig,
      checkLegacyMigration,
      runLegacyMigration,
      sanitizeCustomIconsForLumePack,
      applyLumePackIcons,
    };
  }

  const api = Object.freeze({
    sanitizeLumePackIconRecords,
    createConfigIoUI,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeConfigIoUI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
