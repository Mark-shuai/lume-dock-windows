(function initLumeThemeStudioUI(globalScope) {
  'use strict';

  const COMMUNITY_THEMES_CACHE_KEY = 'lume-dock-community-themes-v1';

  function createThemeStudioUI(deps) {
    const {
      getSettings,
      setSettings,
      normalizeSettings,
      getActiveProfile,
      isTopBarWindow,
      isMirrorDock,
      activeLocale,
      boundedString,
      applyTheme,
      applyGlassSettings,
      applyDockPreferences,
      syncPreferenceControls,
      updateMiniDockPreview,
      renderDock,
      persistPreferences,
      applyAppearancePreset,
      importTaskbarPinned,
      needsMediaPolling,
      expandMainWindowForDialog,
      scheduleMainWindowModalCollapse,
      scheduleReportHitRects,
      openThemeShowcase,
      showToast,
    } = deps || {};

    function recordTimeMachineAuto(label = '自动备份') {
      if (!globalScope.lumeTimeMachine?.recordSnapshot) return;
      globalScope.lumeTimeMachine.recordSnapshot(getSettings(), label);
      renderTimeMachineList();
    }

    function restoreTimeMachineSnapshot(entry) {
      if (!entry || !entry.settings) return;
      const next = normalizeSettings({ ...getSettings(), ...entry.settings });
      setSettings(next);
      applyTheme();
      applyGlassSettings();
      applyDockPreferences({ forceLayout: true });
      syncPreferenceControls();
      document.body.classList.toggle('no-magnify', !next.magnify);
      if (!isTopBarWindow && !isMirrorDock) {
        void globalScope.dockAPI?.setTopBar?.(Boolean(next.topBar));
        void globalScope.dockAPI?.setDesktopWidgetsWindow?.(Boolean(next.desktopWidgets));
      }
      renderDock();
      persistPreferences();
      showToast(`已从时光机还原「${entry.label}」时的配置`);
    }

    function renderTimeMachineList() {
      const listEl = document.querySelector('#timeMachineList');
      const emptyEl = document.querySelector('#timeMachineEmpty');
      if (!listEl || !globalScope.lumeTimeMachine) return;
      const snaps = globalScope.lumeTimeMachine.listSnapshots();
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = snaps.length > 0;
      const isEn = activeLocale() === 'en-US';
      for (const snap of snaps) {
        const row = document.createElement('div');
        row.className = 'tm-row';
        row.setAttribute('role', 'listitem');
        const meta = document.createElement('div');
        meta.className = 'tm-meta';
        const dot = document.createElement('span');
        dot.className = 'tm-dot';
        dot.style.background = snap.accentColor || '#0A84FF';
        const copy = document.createElement('div');
        copy.className = 'tm-copy';
        const strong = document.createElement('strong');
        strong.textContent = snap.label;
        const small = document.createElement('small');
        small.textContent = `${globalScope.lumeTimeMachine.formatSnapshotTime(snap.createdAt, activeLocale())} · ${snap.theme} / ${snap.glassStyle}`;
        copy.append(strong, small);
        meta.append(dot, copy);
        const acts = document.createElement('div');
        acts.className = 'tm-actions';
        const restBtn = document.createElement('button');
        restBtn.type = 'button';
        restBtn.className = 'text-button primary-link';
        restBtn.textContent = isEn ? 'Restore' : '还原';
        restBtn.addEventListener('click', () => restoreTimeMachineSnapshot(snap));
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'text-button';
        delBtn.textContent = '×';
        delBtn.title = isEn ? 'Remove' : '移除';
        delBtn.addEventListener('click', () => {
          globalScope.lumeTimeMachine.removeSnapshot(snap.id);
          renderTimeMachineList();
        });
        acts.append(restBtn, delBtn);
        row.append(meta, acts);
        listEl.appendChild(row);
      }
    }

    document.querySelector('#saveTimeMachineBtn')?.addEventListener('click', () => {
      const activeProf = getActiveProfile?.();
      recordTimeMachineAuto(`手动备份 · ${activeProf?.name || '当前桌搭'}`);
      showToast('已存入配置时光机（最多保留最近 5 份回滚点）');
    });
    renderTimeMachineList();

    // Desk Setup Share Poster (lazy-loaded on demand)
    let lastRenderedShareCardPng = '';
    async function ensureShareCardLoaded() {
      if (globalScope.lumeShareCard) return true;
      try { await globalScope.lumeLoadScript?.('./share-card.js'); } catch {}
      return Boolean(globalScope.lumeShareCard);
    }

    function refreshShareCardPreview() {
      const canvas = document.querySelector('#shareCardCanvas');
      const titleInput = document.querySelector('#shareCardTitleInput');
      if (!canvas || !globalScope.lumeShareCard) return '';
      const s = getSettings();
      const code = globalScope.themeShare?.encodeThemeCode?.(s) || '';
      const title = boundedString(titleInput?.value || '', 32) || 'My Lume Dock Setup';
      lastRenderedShareCardPng = globalScope.lumeShareCard.renderShareCardCanvas(canvas, s, code, title) || '';
      return lastRenderedShareCardPng;
    }

    document.querySelector('#generateShareCardBtn')?.addEventListener('click', async () => {
      const dlg = document.querySelector('#shareCardDialog');
      if (!dlg) return;
      await ensureShareCardLoaded();
      const titleInput = document.querySelector('#shareCardTitleInput');
      if (titleInput && !titleInput.value) {
        const activeProf = getActiveProfile?.();
        titleInput.value = activeProf?.name ? `Lume Dock · ${activeProf.name}` : '我的 Lume Dock 桌搭';
      }
      refreshShareCardPreview();
      if (!dlg.open) dlg.showModal();
    });
    document.querySelector('#shareCardTitleInput')?.addEventListener('input', () => refreshShareCardPreview());
    document.querySelector('#copyShareCardCodeBtn')?.addEventListener('click', async () => {
      const code = globalScope.themeShare?.encodeThemeCode?.(getSettings()) || '';
      if (!code) return;
      try {
        if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(code);
        else await navigator.clipboard.writeText(code);
        showToast('已复制 LUME1 主题分享码');
      } catch {}
    });
    document.querySelector('#saveShareCardPngBtn')?.addEventListener('click', async () => {
      await ensureShareCardLoaded();
      const png = refreshShareCardPreview();
      if (!png) return;
      const titleInput = document.querySelector('#shareCardTitleInput');
      const name = boundedString(titleInput?.value || 'lume-dock-setup', 32) || 'lume-dock-setup';
      if (globalScope.dockAPI?.saveShareCardPng) {
        const res = await globalScope.dockAPI.saveShareCardPng(png, name).catch(() => null);
        if (res?.canceled) return;
        if (res?.ok) {
          showToast(res.message || '已保存高清桌搭分享海报卡片');
          if (res.path) void globalScope.dockAPI?.revealTarget?.(res.path);
          return;
        }
        showToast(res?.message || '保存分享海报失败');
        return;
      }
      const a = document.createElement('a');
      a.href = png;
      a.download = `${name}.png`;
      a.click();
      showToast('已导出高清桌搭分享海报 PNG');
    });

    // Curated & Community Theme Gallery Modal (lazy-loaded on demand)
    const themeGalleryDialog = document.querySelector('#themeGalleryDialog');
    const themeGalleryCats = document.querySelector('#themeGalleryCats');
    const themeGalleryGrid = document.querySelector('#themeGalleryGrid');
    const themeGallerySearch = document.querySelector('#themeGallerySearch');
    let activeGalleryCat = 'all';

    function applyGalleryThemeEntry(entry) {
      if (!entry) return;
      recordTimeMachineAuto(`套用「${entry.name || '精选主题'}」前`);
      const decoded = entry.code ? globalScope.themeShare?.decodeThemeCode?.(entry.code) : null;
      const patch = decoded?.ok ? decoded.patch : (entry.settings || {});
      const s = getSettings();
      Object.assign(s, patch);
      const next = normalizeSettings(s);
      setSettings(next);
      applyTheme();
      applyGlassSettings();
      applyDockPreferences({ forceLayout: true });
      syncPreferenceControls();
      document.body.classList.toggle('no-magnify', !next.magnify);
      if (!isTopBarWindow && !isMirrorDock) void globalScope.dockAPI?.setTopBar?.(Boolean(next.topBar));
      renderDock();
      persistPreferences();
      themeGalleryDialog?.close();
      showToast(`已一键套用「${entry.name}」精选桌搭方案`);
    }

    function readCachedCommunityThemes() {
      try {
        const raw = JSON.parse(localStorage.getItem(COMMUNITY_THEMES_CACHE_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    }

    function renderThemeGallery() {
      const api = globalScope.lumeThemeGallery;
      if (!api || !themeGalleryCats || !themeGalleryGrid) return;
      if (!themeGalleryCats.childElementCount) {
        for (const cat of api.CATEGORIES) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'gallery-cat-btn';
          btn.dataset.cat = cat.id;
          btn.setAttribute('role', 'tab');
          btn.setAttribute('aria-selected', String(cat.id === activeGalleryCat));
          btn.textContent = cat.label;
          btn.addEventListener('click', () => {
            activeGalleryCat = cat.id;
            themeGalleryCats.querySelectorAll('.gallery-cat-btn').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.cat === activeGalleryCat)));
            renderThemeGallery();
          });
          themeGalleryCats.appendChild(btn);
        }
      }
      const communityList = readCachedCommunityThemes();
      const list = api.filterGalleryThemes(activeGalleryCat, themeGallerySearch?.value || '', communityList);
      themeGalleryGrid.replaceChildren();
      if (!list.length) {
        const empty = document.createElement('p');
        empty.className = 'section-description';
        empty.textContent = activeGalleryCat === 'community'
          ? '尚未同步社区投稿主题，点击右上角「同步社区 ↻」按需拉取 GitHub 玩家分享码。'
          : '未找到匹配的精选主题，试试切换分类或清空搜索词。';
        themeGalleryGrid.appendChild(empty);
        return;
      }
      for (const item of list) {
        const card = document.createElement('article');
        card.className = 'gallery-card';
        card.setAttribute('role', 'listitem');
        card.dataset.themeId = item.id;
        const sw = Array.isArray(item.swatches) && item.swatches.length >= 2 ? item.swatches : ['#0A84FF', '#1E293B', '#64D2FF'];
        const banner = document.createElement('div');
        banner.className = 'gallery-banner';
        banner.style.background = `linear-gradient(135deg, ${sw[0]}, ${sw[1]})`;
        const pill = document.createElement('div');
        pill.className = 'gallery-banner-pill';
        if (item.settings?.hideDockBackground) {
          pill.style.background = 'transparent';
          pill.style.borderColor = 'transparent';
        }
        for (let i = 0; i < 5; i++) {
          const dot = document.createElement('span');
          dot.className = 'gallery-banner-dot';
          dot.style.background = sw[i % sw.length];
          pill.appendChild(dot);
        }
        banner.appendChild(pill);
        const head = document.createElement('div');
        head.className = 'gallery-card-head';
        const strong = document.createElement('strong');
        strong.textContent = item.name;
        const author = document.createElement('small');
        author.textContent = item.author || 'Lume 社区';
        head.append(strong, author);
        const tags = document.createElement('div');
        tags.className = 'gallery-tags';
        for (const t of (item.tags || []).slice(0, 4)) {
          const span = document.createElement('span');
          span.className = 'gallery-tag';
          span.textContent = t;
          tags.appendChild(span);
        }
        const acts = document.createElement('div');
        acts.className = 'gallery-card-actions';
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'primary-button';
        applyBtn.textContent = '一键套用';
        applyBtn.addEventListener('click', () => applyGalleryThemeEntry(item));
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'text-button';
        copyBtn.textContent = '复制分享码';
        copyBtn.addEventListener('click', async () => {
          if (!item.code) return;
          try {
            if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(item.code);
            else await navigator.clipboard.writeText(item.code);
            showToast(`已复制「${item.name}」的 LUME1 分享码`);
          } catch {}
        });
        acts.append(applyBtn, copyBtn);
        card.addEventListener('mouseenter', () => updateMiniDockPreview(item.settings, item.name));
        card.addEventListener('mouseleave', () => updateMiniDockPreview());
        card.append(banner, head, tags, acts);
        themeGalleryGrid.appendChild(card);
      }
    }

    async function ensureThemeGalleryLoaded() {
      if (globalScope.lumeThemeGallery) return true;
      try { await globalScope.lumeLoadScript?.('./theme-gallery.js'); } catch {}
      return Boolean(globalScope.lumeThemeGallery);
    }

    document.querySelector('#syncCommunityThemesBtn')?.addEventListener('click', async () => {
      const btn = document.querySelector('#syncCommunityThemesBtn');
      if (!globalScope.dockAPI?.fetchCommunityThemes) {
        showToast('当前环境不支持在线同步社区主题');
        return;
      }
      if (btn) btn.disabled = true;
      try {
        await ensureThemeGalleryLoaded();
        const res = await globalScope.dockAPI.fetchCommunityThemes();
        if (!res?.ok) {
          showToast(res?.message || '同步社区主题失败，请检查网络后重试');
          return;
        }
        const rawItems = Array.isArray(res.items) ? res.items : (Array.isArray(res.themes) ? res.themes : []);
        const normalized = globalScope.lumeThemeGallery?.normalizeCommunityThemes?.(rawItems, globalScope.themeShare) || [];
        try { localStorage.setItem(COMMUNITY_THEMES_CACHE_KEY, JSON.stringify(normalized)); } catch {}
        if (normalized.length > 0) {
          activeGalleryCat = 'community';
          themeGalleryCats?.querySelectorAll('.gallery-cat-btn').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.cat === 'community')));
        }
        renderThemeGallery();
        showToast(normalized.length > 0 ? `已同步 ${normalized.length} 套最新社区玩家主题` : '社区暂未发现新的有效 LUME1 分享码');
      } catch {
        showToast('同步社区主题失败');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    document.querySelector('#openThemeGalleryBtn')?.addEventListener('click', async () => {
      if (!themeGalleryDialog) return;
      await ensureThemeGalleryLoaded();
      if (themeGallerySearch) themeGallerySearch.value = '';
      activeGalleryCat = 'all';
      themeGalleryCats?.querySelectorAll('.gallery-cat-btn').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.cat === 'all')));
      renderThemeGallery();
      await expandMainWindowForDialog(themeGalleryDialog, 680);
      if (!themeGalleryDialog.open) themeGalleryDialog.showModal();
      scheduleReportHitRects();
    });
    themeGallerySearch?.addEventListener('input', () => renderThemeGallery());
    document.querySelector('#themeGallerySubmitLink')?.addEventListener('click', openThemeShowcase);

    // 30s Welcome Studio lazy host
    const welcomeStudioDialogEl = document.querySelector('#welcomeStudioDialog');
    let welcomeStudioInstance = null;
    const welcomeStudio = {
      async open() {
        if (!welcomeStudioInstance) {
          if (!globalScope.lumeWelcomeStudio) {
            try { await globalScope.lumeLoadScript?.('./welcome-studio.js'); } catch {}
          }
          welcomeStudioInstance = globalScope.lumeWelcomeStudio?.createWelcomeStudio({
            dialogEl: welcomeStudioDialogEl,
            getLocale: activeLocale,
            beforeOpen: (dlg) => expandMainWindowForDialog(dlg, 680),
            onClose: () => scheduleMainWindowModalCollapse(),
            applyPreset: (presetId) => applyAppearancePreset(presetId, { silent: true }),
            applyModules: ({ topBar, island, clock, hideTaskbar }) => {
              const s = getSettings();
              s.topBar = Boolean(topBar);
              if (topBar) s.topBarStyle = 'floating';
              s.dynamicIsland = Boolean(island);
              s.audioReactiveIsland = Boolean(island);
              s.showDockClock = Boolean(clock);
              if (hideTaskbar) {
                s.taskbarMode = 'full-hide';
                s.hideTaskbar = true;
              }
              applyTheme();
              applyGlassSettings();
              applyDockPreferences({ forceLayout: true });
              syncPreferenceControls();
              persistPreferences();
              if (!isTopBarWindow && !isMirrorDock) {
                void globalScope.dockAPI?.setTopBar?.(s.topBar);
                if (hideTaskbar) void globalScope.dockAPI?.setTaskbarMode?.('full-hide');
                void globalScope.dockAPI?.setMediaEnabled?.(needsMediaPolling());
              }
              renderDock();
            },
            importTaskbar: () => importTaskbarPinned({ automatic: true }),
            openGallery: () => document.querySelector('#openThemeGalleryBtn')?.click(),
            onComplete: () => showToast('30 秒桌搭向导已完成，随时可在设置重新打开'),
          }) || null;
        }
        return welcomeStudioInstance?.open?.();
      },
    };
    document.querySelector('#openWelcomeStudioBtn')?.addEventListener('click', () => void welcomeStudio.open());

    return {
      recordTimeMachineAuto,
      restoreTimeMachineSnapshot,
      renderTimeMachineList,
      renderThemeGallery,
      refreshShareCardPreview,
      welcomeStudio,
    };
  }

  const api = Object.freeze({
    COMMUNITY_THEMES_CACHE_KEY,
    createThemeStudioUI,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeThemeStudioUI = api;
    globalScope.createThemeStudioUI = createThemeStudioUI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
