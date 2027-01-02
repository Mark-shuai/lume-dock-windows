window.createLauncher = function createLauncher({ getPinned, getLibrary = () => [], getRecent = () => [], recordRecent = () => {}, keyForTarget, addPinned, removePinned, escape,
  notify, beforeOpen, openAdd, openSettings, restoreDock, editIcon, refreshLibrary = () => {}, getLauncherHeight = () => 740,
  getLauncherConfig = () => ({ mode: 'panel', density: 'standard', gridMode: 'auto', gridCols: 8, gridRows: 5, iconScale: 48 }),
  getCustomSearchEngines = () => '', getQuickBookmarks = () => '', getQuickSnippets = () => '',
  getOpenWindows = () => [], refreshOpenWindowsForLauncher = null, focusWindowHwnd = null,
  getUsageStats = () => [], getWindowSnapshots = () => [], getWorkspaceScenes = () => [], getCustomActions = () => '',
  isClipboardHistoryEnabled = () => false,
  onQuickAction = null,
  onToggleMode = null, onSetDensity = null, onFullscreenChange = null, onLauncherVisibility = null, onCloseComplete = null,
  openDesktopImport = null, getHiddenKeys = null, hideEntry = null, restoreEntry = null }) {
  const panel = document.querySelector('#launcherPanel');
  const search = document.querySelector('#appSearch');
  const grid = document.querySelector('#appGrid');
  const empty = document.querySelector('#launcherEmpty');
  const status = document.querySelector('#launcherStatus');
  const quickBar = document.querySelector('#launcherQuick');
  const refresh = document.querySelector('#refreshApps');
  const modeToggleBtn = document.querySelector('#toggleLauncherMode');
  const pager = document.querySelector('#launcherPager');
  const pagerDots = document.querySelector('#launcherPagerDots');
  const prevPageBtn = document.querySelector('#launcherPrevPage');
  const nextPageBtn = document.querySelector('#launcherNextPage');
  const pageLabel = document.querySelector('#launcherPageLabel');
  const bottomMeta = document.querySelector('#launcherBottomMeta');
  let catalog = [];
  let identities = new Map();
  let filter = 'all';
  let kind = 'apps';
  let loading = null;
  let loaded = false;
  let issue = '';
  let filtered = [];
  let activeQuick = { calc: null, actions: [], hasResults: false };
  let launcherWindowsCache = [];
  let launchPending = false;
  let composing = false;
  let scrollFrame = null;
  let visibleRange = '';
  let entryIndex = null;
  let iconGeneration = 0;
  let powerPaused = false;
  let currentPage = 0;
  let totalPages = 1;
  let activeAspectGrid = null;
  let lastWheelTurnAt = 0;
  let opening = false;
  let openSeq = 0;
  let closing = false;
  let closeTimer = null;
  let closeRaf = null;
  let closeAnimHandler = null;
  let deferredCleanupTimer = null;
  const CLOSE_ANIM_MS = 165;
  const nameOrder = new Intl.Collator('zh-CN', { numeric: true });
  const iconCache = new Map();
  const iconMissUntil = new Map();
  const iconPending = new Map();
  const iconQueue = [];
  const queuedIconKeys = new Set();
  const ICON_CACHE_LIMIT = 256;
  const ICON_MAX_DATA_URL_LENGTH = 128 * 1024;
  const ICON_CACHE_BYTES = 4 * 1024 * 1024;
  const WARM_CLOSE_ICON_LIMIT = 72;
  const WARM_CLOSE_ICON_BYTES = 1800 * 1024;
  const ICON_MISS_COOLDOWN_MS = 10_000;
  let iconCacheBytes = 0;
  let activeIcons = 0;
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting || panel.hidden || powerPaused || !entry.target.isConnected) continue;
      observer.unobserve(entry.target);
      const index = Number(entry.target.dataset.index);
      const item = filtered[index];
      const fileTarget = item && (item.target.startsWith('apps-folder:') || /^(?:[a-z]:[\\/]|\\\\|\/)/i.test(item.target) || !/^[a-z][a-z\d+.-]*:/i.test(item.target));
      const key = item && keyForTarget(item.target);
      // An in-flight read may finish between repaint and this notification.
      // Hydrate the replacement node from cache instead of leaving its fallback.
      if (key && iconCache.has(key)) {
        const icon = iconCache.get(key);
        if (icon && !window.dockIcons.preferred(item)) setIcon(entry.target, icon);
        continue;
      }
      if (key && iconPending.has(key)) {
        iconPending.get(key).then(icon => {
          if (icon && entry.target.isConnected && !window.customIconStore?.get(item)) setIcon(entry.target, icon);
        });
        continue;
      }
      const missUntil = key ? (iconMissUntil.get(key) || 0) : 0;
      if (missUntil > Date.now()) continue;
      if (fileTarget && key && !window.dockIcons.preferred(item) && !iconCache.has(key) && !iconPending.has(key) && !queuedIconKeys.has(key)) {
        queuedIconKeys.add(key);
        iconQueue.push({ item, node: entry.target });
      }
    }
    pumpIcons();
  }, { root: grid, rootMargin: '80px' });

  function pumpIcons() {
    while (!powerPaused && activeIcons < 8 && iconQueue.length) {
      const { item, node } = iconQueue.shift();
      const key = keyForTarget(item.target);
      queuedIconKeys.delete(key);
      if (panel.hidden || powerPaused || !node.isConnected || !window.dockAPI?.getIcon) continue;
      activeIcons++;
      getIcon(key, item.target)
        .then((icon) => {
          if (icon && !powerPaused && node.isConnected && !window.customIconStore?.get(item)) setIcon(node, icon);
        }).catch(() => {}).finally(() => { activeIcons--; pumpIcons(); });
    }
  }

  function cacheIcon(key, icon) {
    const value = typeof icon === 'string' && icon.length <= ICON_MAX_DATA_URL_LENGTH && icon.startsWith('data:image/png;base64,') ? icon : null;
    if (!value) {
      iconMissUntil.set(key, Date.now() + ICON_MISS_COOLDOWN_MS);
      return null;
    }
    iconMissUntil.delete(key);
    iconCacheBytes -= (iconCache.get(key)?.length || 0) * 2;
    iconCache.delete(key);
    iconCache.set(key, value);
    iconCacheBytes += value.length * 2;
    while (iconCache.size > ICON_CACHE_LIMIT || iconCacheBytes > ICON_CACHE_BYTES) {
      const oldest = iconCache.keys().next().value;
      iconCacheBytes -= (iconCache.get(oldest)?.length || 0) * 2;
      iconCache.delete(oldest);
    }
    return value;
  }

  function getIcon(key, target) {
    if (iconCache.has(key)) {
      const icon = iconCache.get(key);
      // Refresh recency so frequently used icons stay in the bounded cache.
      iconCache.delete(key);
      iconCache.set(key, icon);
      return Promise.resolve(icon);
    }
    if (iconPending.has(key)) return iconPending.get(key);
    const generation = iconGeneration;
    const request = Promise.resolve().then(() => window.dockAPI.getIcon(target))
      .then((icon) => generation === iconGeneration ? cacheIcon(key, icon) : null)
      .catch(() => generation === iconGeneration ? cacheIcon(key, null) : null)
      .finally(() => { if (iconPending.get(key) === request) iconPending.delete(key); });
    iconPending.set(key, request);
    return request;
  }

  function setIcon(node, icon) {
    const art = node.querySelector('.app-art');
    if (!art) return;
    const image = document.createElement('img');
    image.src = icon;
    image.alt = '';
    art.replaceChildren(image);
    art.classList.add('has-icon');
  }

  function getEntryIndex() {
    const pinned = getPinned().filter(item => item.type !== 'separator');
    const library = getLibrary(), recent = getRecent();
    const hiddenKeys = getHiddenKeys?.() || null;
    const hiddenSignature = hiddenKeys ? [...hiddenKeys].sort().join('\n') : '';
    const unchanged = (before, current) => before.length === current.length && before.every((item, index) => item === current[index]);
    // Entry records are replaced on edits. Compare membership as well, so an
    // in-place append/reorder cannot leave stale pins or search results.
    if (entryIndex && entryIndex.catalog === catalog && entryIndex.identities === identities &&
      entryIndex.hiddenSignature === hiddenSignature &&
      unchanged(entryIndex.pinned, pinned) && unchanged(entryIndex.library, library) && unchanged(entryIndex.recent, recent)) return entryIndex;
    const entries = [...catalog];
    for (const list of [library, recent]) for (const item of list) {
      if (item.target) entries.push({ ...item, source: '已收录入口' });
    }
    const catalogIds = window.dockAPI?.listApps ? null : new Set(catalog.map(item => item.id));
    for (const item of pinned) {
      if (item.target && !catalogIds?.has(item.id)) entries.push({ ...item, source: '固定入口' });
    }
    const collectedSources = new Set();
    for (const list of [pinned, library]) for (const item of list) {
      if (item.collectedFrom) collectedSources.add(keyForTarget(item.collectedFrom));
    }
    const merged = window.appIdentity.mergeEntries(entries.filter(item => item.collectedFrom || !collectedSources.has(keyForTarget(item.target))), identities);
    merged.sort((a, b) => nameOrder.compare(a.name, b.name));
    const counts = { apps: 0, shortcuts: 0 };
    let hiddenCount = 0;
    for (const item of merged) {
      item.hidden = Boolean(hiddenKeys && item.target && [item.target, ...(item.aliases || [])].every(target => hiddenKeys.has(keyForTarget(target))));
      if (item.hidden) hiddenCount++;
      else counts[item.kind]++;
      item.searchIndex = window.launcherSearch.indexNames(item.searchNames);
    }
    const recentKeys = recent.map(item => keyForTarget(item.target));
    const recentBoost = new Map();
    recent.forEach((item, index) => {
      const key = keyForTarget(item.target);
      const boost = window.launcherSearch.usageBoost ? window.launcherSearch.usageBoost(item.count || 1, index) : 0;
      recentBoost.set(key, Math.max(recentBoost.get(key) || 0, boost));
    });
    return entryIndex = { catalog, identities, hiddenSignature, pinned, library: [...library], recent: [...recent], entries: merged, counts, hiddenCount,
      pinnedTargets: new Set(pinned.map(item => keyForTarget(item.target))),
      recentTargets: new Set(recentKeys), recentOrder: new Map(recentKeys.map((target, index) => [target, index])), recentBoost };
  }

  const matches = (item, targets) => item.aliases.some(target => targets.has(target));

  function readConfig() {
    const raw = getLauncherConfig?.() || {};
    return {
      mode: raw.mode === 'fullscreen' ? 'fullscreen' : 'panel',
      density: raw.density === 'compact' || raw.density === 'list' ? raw.density : 'standard',
      gridMode: raw.gridMode === 'custom' ? 'custom' : 'auto',
      gridCols: Number(raw.gridCols) || 8,
      gridRows: Number(raw.gridRows) || 5,
      iconScale: Number(raw.iconScale) || 48,
    };
  }

  function isFullscreenMode() {
    return readConfig().mode === 'fullscreen';
  }

  function isEnglishLocale() {
    return (window.lumeI18n?.getLocale?.() || window.lumeI18n?.getCurrentLang?.()) === 'en-US';
  }

  function syncModeHeaderButton() {
    if (!modeToggleBtn) return;
    const fs = isFullscreenMode();
    const isEn = isEnglishLocale();
    modeToggleBtn.textContent = fs
      ? (isEn ? '⤡ Panel Mode' : '⤡ 悬浮面板')
      : (isEn ? '⤢ Launchpad' : '⤢ 全屏启动台');
    modeToggleBtn.setAttribute('aria-pressed', String(fs));
  }

  function syncDensityControls(density = readConfig().density) {
    panel.dataset.density = density;
    panel.querySelectorAll('[data-density]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.density === density));
    });
  }

  function applyAspectGridMetrics() {
    const cfg = readConfig();
    const fs = cfg.mode === 'fullscreen';
    panel.classList.toggle('is-fullscreen', fs);
    syncDensityControls(cfg.density);
    syncModeHeaderButton();
    if (!fs || cfg.density === 'list' || !window.launcherGrid?.computeAspectGrid) {
      activeAspectGrid = null;
      grid.style.removeProperty('--lg-cols');
      grid.style.removeProperty('--lg-rows');
      grid.style.removeProperty('--lg-icon-size');
      grid.style.removeProperty('--lg-font-size');
      grid.style.removeProperty('--lg-label-lines');
      if (pager) pager.hidden = true;
      if (bottomMeta) bottomMeta.textContent = isEnglishLocale() ? 'Esc to close' : 'Esc 返回';
      return null;
    }
    const rect = grid.getBoundingClientRect();
    const gridW = rect.width > 120 ? rect.width : Math.max(320, window.innerWidth - 96);
    const gridH = rect.height > 120 ? rect.height : Math.max(260, window.innerHeight - 230);
    const screenW = window.screen?.width || window.innerWidth;
    const screenH = window.screen?.height || window.innerHeight;
    const metrics = window.launcherGrid.computeAspectGrid({
      gridWidth: gridW,
      gridHeight: gridH,
      screenWidth: screenW,
      screenHeight: screenH,
      gridMode: cfg.gridMode,
      cols: cfg.gridCols,
      rows: cfg.gridRows,
      iconScale: cfg.iconScale,
      density: cfg.density,
    });
    activeAspectGrid = metrics;
    grid.style.setProperty('--lg-cols', String(metrics.cols));
    grid.style.setProperty('--lg-rows', String(metrics.rows));
    grid.style.setProperty('--lg-icon-size', `${metrics.iconPx}px`);
    grid.style.setProperty('--lg-font-size', `${metrics.fontPx}px`);
    grid.style.setProperty('--lg-label-lines', String(metrics.labelLines));
    return metrics;
  }

  function renderPager() {
    if (!pager) return;
    if (!activeAspectGrid || filtered.length === 0) {
      pager.hidden = true;
      if (bottomMeta && activeAspectGrid) {
        bottomMeta.textContent = `${activeAspectGrid.aspectLabel} · ${activeAspectGrid.cols}×${activeAspectGrid.rows} · ${activeAspectGrid.scalePct}% · Esc`;
      }
      return;
    }
    const isEn = isEnglishLocale();
    if (bottomMeta) {
      bottomMeta.textContent = isEn
        ? `${activeAspectGrid.aspectLabel} · ${activeAspectGrid.cols}×${activeAspectGrid.rows} · ${activeAspectGrid.scalePct}% · Esc`
        : `${activeAspectGrid.aspectLabel} · ${activeAspectGrid.cols}×${activeAspectGrid.rows} 网格 · 缩放 ${activeAspectGrid.scalePct}% · Esc 返回`;
    }
    pager.hidden = totalPages <= 1;
    if (pager.hidden) return;
    if (prevPageBtn) prevPageBtn.disabled = currentPage <= 0;
    if (nextPageBtn) nextPageBtn.disabled = currentPage >= totalPages - 1;
    if (pageLabel) pageLabel.textContent = `${currentPage + 1} / ${totalPages}`;
    if (pagerDots) {
      const maxDots = 12;
      const dotCount = Math.min(totalPages, maxDots);
      const startPage = totalPages <= maxDots ? 0 : Math.max(0, Math.min(totalPages - maxDots, currentPage - Math.floor(maxDots / 2)));
      pagerDots.innerHTML = Array.from({ length: dotCount }, (_, i) => {
        const pageIdx = startPage + i;
        const active = pageIdx === currentPage;
        return `<button class="launcher-dot" type="button" data-page="${pageIdx}" aria-label="第 ${pageIdx + 1} 页" ${active ? 'aria-current="page"' : ''}></button>`;
      }).join('');
    }
  }

  function goToPage(nextPage, { focusEdge = null } = {}) {
    if (!activeAspectGrid) return;
    const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
    if (clamped === currentPage && !focusEdge) return;
    currentPage = clamped;
    renderGrid(true);
    if (focusEdge === 'first') {
      grid.querySelector('.app-cell .app-open')?.focus();
    } else if (focusEdge === 'last') {
      const cells = grid.querySelectorAll('.app-cell .app-open');
      cells[cells.length - 1]?.focus();
    }
  }

  function gridLayout() {
    if (activeAspectGrid) {
      return { columns: activeAspectGrid.cols, rows: activeAspectGrid.rows, pitch: activeAspectGrid.cellHeight };
    }
    const style = getComputedStyle(grid);
    const columns = Math.max(1, style.gridTemplateColumns.split(' ').length);
    const pitch = (parseFloat(style.gridAutoRows) || 126) + (parseFloat(style.rowGap) || 0);
    return { columns, pitch };
  }

  function renderGrid(force = false) {
    const metrics = applyAspectGridMetrics();
    let columns;
    let rows;
    let firstRow = 0;
    let lastRow = 0;
    let start = 0;
    let end = filtered.length;
    let range = '';
    const density = readConfig().density;
    if (metrics) {
      columns = metrics.cols;
      rows = metrics.rows;
      totalPages = Math.max(1, Math.ceil(filtered.length / metrics.pageSize));
      currentPage = Math.max(0, Math.min(currentPage, totalPages - 1));
      start = currentPage * metrics.pageSize;
      end = Math.min(filtered.length, start + metrics.pageSize);
      range = `fs:${density}:${currentPage}:${start}:${end}:${metrics.cols}x${metrics.rows}:${metrics.iconPx}`;
    } else {
      const layout = gridLayout();
      columns = layout.columns;
      const pitch = layout.pitch;
      rows = Math.ceil(filtered.length / columns);
      const virtual = filtered.length > 120;
      firstRow = virtual ? Math.min(Math.max(0, rows - 1), Math.max(0, Math.floor(grid.scrollTop / pitch) - 2)) : 0;
      lastRow = virtual ? Math.min(rows, firstRow + Math.ceil(grid.clientHeight / pitch) + 5) : rows;
      start = firstRow * columns;
      end = Math.min(filtered.length, lastRow * columns);
      range = `${density}:${start}:${end}:${columns}`;
    }
    if (!force && visibleRange === range) return;
    visibleRange = range;
    const focused = document.activeElement?.closest('.app-cell')?.dataset.index;
    const focusedAction = document.activeElement?.classList.contains('app-pin') ? 'app-pin' : document.activeElement?.classList.contains('app-remove') ? 'app-remove' : document.activeElement?.classList.contains('app-restore') ? 'app-restore' : document.activeElement?.classList.contains('app-edit-icon') ? 'app-edit-icon' : 'app-open';
    observer.disconnect();
    iconQueue.length = 0;
    queuedIconKeys.clear();
    const pinned = getEntryIndex().pinnedTargets;
    const spacer = count => (!metrics && count > 0) ? `<div aria-hidden="true" style="grid-column:1/-1;grid-row:span ${count};pointer-events:none"></div>` : '';
    grid.innerHTML = spacer(firstRow) + filtered.slice(start, end).map((item, offset) => {
      const index = start + offset;
      const isPinned = matches(item, pinned);
      const actions = filter === 'hidden'
        ? `<button class="app-restore" type="button" title="恢复到列表" aria-label="把 ${escape(item.name)} 恢复到列表">↩</button>`
        : `<button class="app-pin" type="button" title="${isPinned ? '取消固定' : '固定到程序坞'}" aria-label="${isPinned ? '取消固定' : '固定'} ${escape(item.name)}${isPinned ? '' : ' 到程序坞'}" aria-pressed="${isPinned}">${isPinned ? '★' : '☆'}</button>
        <button class="app-remove" type="button" title="从列表中移除（可在“已隐藏”中恢复）" aria-label="从列表中移除 ${escape(item.name)}">✕</button>`;
      return `<div class="app-cell" role="listitem" data-index="${index}" aria-setsize="${filtered.length}" aria-posinset="${index + 1}">
        <button class="app-open" type="button" title="${escape(item.name)} · ${escape(item.source || '应用')}" aria-label="打开 ${escape(item.name)}">
          <span class="app-art"><img src="${escape(window.dockIcons.preferred(item) || iconCache.get(keyForTarget(item.target)) || window.dockIcons.fallback(item))}" alt="" draggable="false" /></span>
          <span class="app-name">${escape(item.name)}</span>
        </button>
        ${actions}
        <button class="app-edit-icon" type="button" title="更换图标" aria-label="更换 ${escape(item.name)} 的图标">⋯</button>
      </div>`;
    }).join('') + spacer(rows - lastRow);
    renderPager();
    if (!powerPaused) {
      grid.querySelectorAll('.app-cell').forEach(node => {
        const item = filtered[Number(node.dataset.index)];
        if (!window.dockIcons.preferred(item) && !iconCache.has(keyForTarget(item.target))) observer.observe(node);
      });
    }
    if (focused !== undefined) grid.querySelector(`[data-index="${focused}"] .${focusedAction}`)?.focus({ preventScroll: true });
  }

  function render({ preserveScroll = false } = {}) {
    observer.disconnect();
    iconQueue.length = 0;
    queuedIconKeys.clear();
    if (panel.hidden) return;
    if (!preserveScroll) {
      grid.scrollTop = 0;
      currentPage = 0;
    }
    const query = window.launcherSearch.prepareQuery(search.value);
    const { entries, counts, pinnedTargets: pinned, recentTargets, recentOrder, recentBoost, hiddenCount } = getEntryIndex();
    const label = kind === 'apps' ? '应用' : '快捷方式';
    if (filter === 'hidden' && hiddenCount === 0) { filter = 'all'; syncFilters(); }
    const hiddenChip = panel.querySelector('[data-filter="hidden"]');
    if (hiddenChip) {
      hiddenChip.hidden = hiddenCount === 0 && filter !== 'hidden';
      const hiddenCountEl = hiddenChip.querySelector('[data-hidden-count]');
      if (hiddenCountEl) hiddenCountEl.textContent = String(hiddenCount);
      hiddenChip.title = hiddenCount ? `查看已隐藏的${label}（${hiddenCount} 个），可随时恢复` : '没有隐藏的入口';
    }
    panel.querySelectorAll('[data-kind]').forEach(button => {
      const count = counts[button.dataset.kind] || 0;
      button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
      button.querySelector('[data-kind-count]').textContent = count;
      button.title = `${button.dataset.kind === 'apps' ? '应用' : '快捷方式'}，共 ${count} 个`;
    });
    search.placeholder = `搜索${label}名称…`;
    search.setAttribute('aria-label', `搜索${label}名称`);
    grid.setAttribute('aria-label', `${label}列表`);
    panel.querySelector('.launcher-filters').setAttribute('aria-label', `筛选${label}`);
    const inFilter = item => filter === 'hidden'
      ? item.hidden
      : !item.hidden && (filter !== 'pinned' || matches(item, pinned)) && (filter !== 'recent' || matches(item, recentTargets));
    const scores = new Map();
    const boostFor = item => Math.max(0, ...item.aliases.map(target => recentBoost.get(target) || 0));
    const inSearch = item => {
      const score = window.launcherSearch.score(item.searchIndex, query);
      scores.set(item, score);
      return score >= 0;
    };
    filtered = entries.filter((item) => {
      return item.kind === kind && inFilter(item) && inSearch(item);
    });
    if (query.text) filtered.sort((a, b) => (scores.get(b) + boostFor(b)) - (scores.get(a) + boostFor(a)));
    else if (filter === 'recent') {
      const order = item => Math.min(...item.aliases.map(target => recentOrder.get(target) ?? Infinity));
      filtered.sort((a, b) => order(a) - order(b));
    }
    grid.setAttribute('aria-busy', String(Boolean(loading)));
    empty.hidden = true;
    grid.hidden = false;
    const cbMatch = window.launcherQuickTools?.matchClipboardQuery?.(search.value) || null;
    const fileMatch = cbMatch ? null : (window.launcherQuickTools?.matchFileQuery?.(search.value) || null);
    const killMatch = cbMatch || fileMatch ? null : (window.launcherQuickTools?.matchKillQuery?.(search.value) || null);
    const audioMatch = cbMatch || fileMatch || killMatch ? null : (window.launcherQuickTools?.matchAudioDeviceQuery?.(search.value) || null);
    if (cbMatch) {
      fileQuerySeq++;
      audioQuerySeq++;
      activeQuick = { calc: null, actions: [], clipboardMode: true, clipboardQuery: cbMatch.query, clipboardItems: [], hasResults: true };
      renderQuickTools();
      void loadClipboardQuickItems(cbMatch.query);
    } else if (fileMatch) {
      clipboardQuerySeq++;
      audioQuerySeq++;
      activeQuick = { calc: null, actions: [], fileMode: true, fileQuery: fileMatch.query, hasResults: true };
      renderQuickTools();
      void loadLocalFileQuickItems(fileMatch.query, 8, false);
    } else if (killMatch) {
      clipboardQuerySeq++;
      fileQuerySeq++;
      audioQuerySeq++;
      activeQuick = { calc: null, actions: [], killMode: true, killQuery: killMatch.query, hasResults: true };
      renderQuickTools();
      void loadKillProcessQuickItems(killMatch.query);
    } else if (audioMatch) {
      clipboardQuerySeq++;
      fileQuerySeq++;
      activeQuick = { calc: null, actions: [], audioMode: true, audioQuery: audioMatch.query, hasResults: true };
      renderQuickTools();
      void loadAudioDeviceQuickItems(audioMatch.query);
    } else {
      clipboardQuerySeq++;
      fileQuerySeq++;
      audioQuerySeq++;
      const currentWins = launcherWindowsCache.length ? launcherWindowsCache : (getOpenWindows?.() || []);
      activeQuick = window.launcherQuickTools?.resolveQuickTools?.(search.value, {
        customSearchEngines: getCustomSearchEngines?.() || '',
        quickBookmarks: getQuickBookmarks?.() || '',
        quickSnippets: getQuickSnippets?.() || '',
        openWindows: currentWins,
        usageStats: getUsageStats?.() || [],
        windowSnapshots: getWindowSnapshots?.() || [],
        workspaceScenes: getWorkspaceScenes?.() || [],
        customActions: getCustomActions?.() || '',
      }) || { calc: null, actions: [], hasResults: false };
      renderQuickTools();
      const rawTrim = search.value.trim();
      const isDirectWeb = activeQuick.actions.some(a => a.id?.startsWith('quick-url') || a.id?.startsWith('quick-search-'));
      if (rawTrim.length >= 2 && !activeQuick.calc && !activeQuick.bookmarkMode && !activeQuick.windowMode && !activeQuick.snippetMode && !activeQuick.usageMode && !activeQuick.sceneMode && !activeQuick.isConverted && !isDirectWeb && window.dockAPI?.searchLocalFiles) {
        scheduleLocalFileQuickItems(rawTrim, 4, true, 140);
      } else {
        clearTimeout(fileSearchDebounceTimer);
        fileSearchDebounceTimer = null;
      }
    }
    if (loading && !loaded && !filtered.length) {
      grid.innerHTML = Array.from({ length: 18 }, () => '<div class="app-skeleton" aria-hidden="true"></div>').join('');
    } else {
      renderGrid(true);
      if (!filtered.length && !loading) {
        grid.hidden = true;
        if (!activeQuick.hasResults) {
          empty.hidden = false;
          document.querySelector('#launcherEmptyTitle').textContent = query.text ? `没有找到匹配的${label}` : filter === 'pinned' ? `还没有固定的${label}` : filter === 'recent' ? `还没有最近使用的${label}` : filter === 'hidden' ? `没有隐藏的${label}` : `暂时没有可显示的${label}`;
          const otherCount = entries.filter(item => item.kind !== kind && inFilter(item) && inSearch(item)).length;
          const otherLabel = kind === 'apps' ? '快捷方式' : '应用';
          document.querySelector('#launcherEmptyCopy').textContent = query.text && otherCount ? `“${otherLabel}”中有 ${otherCount} 个匹配结果，点击上方分类查看。` : query.text ? '换一个名称试试，或点击“手动添加”选择入口。' : filter === 'hidden' ? '在“全部”里点击条目右上角的 ✕ 可从列表中移除，隐藏后会出现在这里，随时可以恢复。' : filter !== 'all' ? `切换“全部”查看此分类，点击 ☆ 可固定到程序坞。` : kind === 'apps' ? '刷新列表重新识别程序，或手动添加 EXE。' : '网址、文件、文件夹和未识别的快捷方式收纳在这里。';
        }
      }
    }
    status.textContent = loading
      ? '正在读取应用与快捷方式…'
      : issue || (activeQuick.clipboardMode
        ? '纯内存剪贴板历史（按 Enter 或点击复制）'
        : activeQuick.audioMode
          ? '音频输出设备秒切（按 Enter 或点击一键切换耳机 / 音箱）'
          : activeQuick.sceneMode
            ? '工作区一键场景（按 Enter 拉起应用并自动排布窗口）'
        : activeQuick.killMode
          ? '安全进程终结（已屏蔽核心系统进程 · 按 Enter 结束选中进程）'
          : activeQuick.usageMode
            ? '今日桌面应用使用时长统计（离线本地记录 · 点击可复制）'
            : activeQuick.fileMode
          ? '本机文件直搜（桌面 / 文档 / 下载 · 回车打开，点右侧定位目录）'
          : activeQuick.windowMode
            ? '运行中窗口瞬切（按 Enter 或点击立即切换到前台）'
            : activeQuick.snippetMode
              ? '常用文本片段 Snippets（按 Enter 或点击复制到剪贴板）'
              : activeQuick.bookmarkMode
                ? '常用网址与命令收藏夹（按 Enter 或点击直达）'
                : activeQuick.calc
                  ? `快捷计算：${activeQuick.calc.expression} = ${activeQuick.calc.formatted}`
                  : filter === 'hidden' && !query.text ? `已隐藏 ${filtered.length} 个${label}（点击 ↩ 可恢复到列表）`
                  : query.text ? `${label}中找到 ${filtered.length} 个结果 · Ctrl+Enter 定位目录 · Ctrl+Shift+Enter 管理员启动` : `${filtered.length} 个${label} · Ctrl+Enter 定位目录 · Ctrl+Shift+Enter 管理员启动`);
    refresh.disabled = Boolean(loading);
    refresh.textContent = loading ? '正在读取…' : '刷新列表';
  }

  let killQuerySeq = 0;
  async function loadKillProcessQuickItems(q) {
    const seq = ++killQuerySeq;
    let procs = [];
    try {
      if (window.dockAPI?.listProcesses) {
        const res = await window.dockAPI.listProcesses();
        const arr = Array.isArray(res) ? res : (Array.isArray(res?.items) ? res.items : []);
        if (arr.length) procs = arr;
      }
    } catch {}
    if (!procs.length) {
      const wins = launcherWindowsCache.length ? launcherWindowsCache : (getOpenWindows?.() || []);
      const seen = new Set();
      for (const w of wins) {
        const pid = Number(w?.pid);
        if (!pid || pid <= 4 || seen.has(pid)) continue;
        seen.add(pid);
        procs.push({ pid, name: w.appName || '进程', title: w.title || '', exe: w.exe || '' });
      }
    }
    if (seq !== killQuerySeq || !activeQuick.killMode) return;
    const low = String(q || '').trim().toLowerCase();
    const matched = procs.filter(p => !low || `${p.name} ${p.title} ${p.exe} ${p.pid}`.toLowerCase().includes(low)).slice(0, 8);
    activeQuick.actions = matched.length
      ? matched.map(p => ({
          id: `kill-pid-${p.pid}`,
          title: `结束 ${p.name} (PID ${p.pid})`,
          subtitle: p.title || p.exe || '点击立即结束该进程',
          action: 'kill-process',
          pid: p.pid,
          procName: p.name,
          badge: 'KILL',
        }))
      : [{
          id: 'kill-empty',
          title: q ? `未找到匹配“${q}”的可结束进程` : '当前暂无可结束的用户进程',
          subtitle: '输入 kill <应用名> 筛选，系统核心进程已自动受保护屏蔽',
          action: 'noop',
          badge: 'KILL',
        }];
    renderQuickTools();
  }

  let audioQuerySeq = 0;
  async function loadAudioDeviceQuickItems(q) {
    const seq = ++audioQuerySeq;
    let devices = [];
    try {
      const res = await window.dockAPI?.listAudioDevices?.();
      if (Array.isArray(res?.devices)) devices = res.devices;
    } catch {}
    if (seq !== audioQuerySeq || !activeQuick.audioMode) return;
    const low = String(q || '').trim().toLowerCase();
    const matched = devices.filter(d => !low || String(d.name || '').toLowerCase().includes(low) || (low === '耳机' && d.kind === 'headphones') || (low === '音箱' && d.kind === 'speaker'));
    const kindGlyph = (k) => (k === 'headphones' ? '🎧' : (k === 'monitor' ? '🖥' : '🔊'));
    activeQuick.actions = matched.length
      ? matched.map(d => ({
          id: `audio-dev-${d.id}`,
          title: `${d.active ? '✓ ' : ''}${kindGlyph(d.kind)} ${d.name}`,
          subtitle: d.active ? '当前默认音频输出设备' : '按 Enter 或点击切换为此输出设备',
          action: 'set-audio-device',
          deviceId: d.id,
          deviceName: d.name,
          badge: d.active ? 'ON' : 'OUT',
        }))
      : [{
          id: 'audio-empty',
          title: q ? `未找到匹配“${q}”的音频输出设备` : '未检测到可用音频输出设备',
          subtitle: '插入耳机、蓝牙音频或音箱后输入 audio 即可秒切',
          action: 'noop',
          badge: 'OUT',
        }];
    activeQuick.hasResults = true;
    empty.hidden = true;
    renderQuickTools();
  }

  let fileQuerySeq = 0;
  let fileSearchDebounceTimer = null;
  function scheduleLocalFileQuickItems(q, limit = 8, appendMode = false, delayMs = 140) {
    clearTimeout(fileSearchDebounceTimer);
    fileSearchDebounceTimer = setTimeout(() => {
      fileSearchDebounceTimer = null;
      void loadLocalFileQuickItems(q, limit, appendMode);
    }, delayMs);
  }
  async function loadLocalFileQuickItems(q, limit = 8, appendMode = false) {
    clearTimeout(fileSearchDebounceTimer);
    fileSearchDebounceTimer = null;
    const seq = ++fileQuerySeq;
    if (!window.dockAPI?.searchLocalFiles) return;
    try {
      const res = await window.dockAPI.searchLocalFiles(q || '', limit, false);
      if (seq !== fileQuerySeq) return;
      const list = Array.isArray(res?.items) ? res.items.slice(0, limit) : [];
      const mapped = list.map((f, i) => ({
        id: `quick-file-${i}-${f.name}`,
        title: f.name,
        subtitle: `${f.folderLabel || '文件'} · ${f.path}`,
        target: f.path,
        badge: f.isDir ? 'DIR' : (f.ext ? f.ext.slice(0, 4).toUpperCase() : 'FILE'),
        isFile: true,
      }));
      if (appendMode) {
        if (!mapped.length) return;
        const base = (activeQuick.actions || []).filter(a => !a.isFile);
        activeQuick.actions = [...base, ...mapped];
        activeQuick.hasResults = true;
        empty.hidden = true;
        renderQuickTools();
        return;
      }
      if (!activeQuick.fileMode) return;
      activeQuick.actions = mapped.length
        ? mapped
        : [{
            id: 'file-empty',
            title: q ? `桌面/文档/下载中未找到“${q}”` : '暂未扫描到近期文件',
            subtitle: '支持按文件名或扩展名搜索（如 f 报销 / f pdf）',
            action: 'noop',
            badge: 'FILE',
          }];
      activeQuick.hasResults = true;
      empty.hidden = true;
      renderQuickTools();
    } catch {}
  }

  let clipboardQuerySeq = 0;
  async function loadClipboardQuickItems(q) {
    const seq = ++clipboardQuerySeq;
    const enabled = isClipboardHistoryEnabled ? Boolean(isClipboardHistoryEnabled()) : false;
    if (!enabled) {
      if (seq !== clipboardQuerySeq || !activeQuick.clipboardMode) return;
      activeQuick.actions = [{
        id: 'clip-enable-hint',
        title: '剪贴板历史默认关闭（隐私优先）',
        subtitle: '点击前往设置开启纯内存记录（不落盘、自动跳过密码管理器）',
        action: 'open-settings',
        badge: 'CLIP',
      }];
      renderQuickTools();
      return;
    }
    try {
      const res = await window.dockAPI?.listClipboardHistory?.(q || '');
      if (seq !== clipboardQuerySeq || !activeQuick.clipboardMode) return;
      const list = Array.isArray(res?.items) ? res.items.slice(0, 8) : [];
      activeQuick.clipboardItems = list;
      activeQuick.actions = list.length
        ? list.map((entry, i) => entry.kind === 'image' ? ({
            id: `clip-${entry.id || i}`,
            title: `${entry.pinned ? '📌 ' : ''}${entry.preview || `图片 ${entry.width || ''}×${entry.height || ''}`}`,
            subtitle: '纯内存图片历史 · 点击复制回系统剪贴板（Alt+V 可看缩略图与保存）',
            action: 'copy-clipboard-image',
            clipId: entry.id,
            badge: 'IMG',
            isClip: true,
          }) : ({
            id: `clip-${entry.id || i}`,
            title: `${entry.pinned ? '📌 ' : ''}${entry.preview || entry.text.slice(0, 80)}`,
            subtitle: `${entry.length || entry.text.length} 字符 · 点击复制回系统剪贴板`,
            action: 'copy-clipboard',
            clipText: entry.text,
            badge: entry.pinned ? 'PIN' : 'CLIP',
            isClip: true,
          }))
        : [{
            id: 'clip-empty',
            title: q ? `未找到包含“${q}”的剪贴板记录` : '内存剪贴板历史暂无记录',
            subtitle: '开启后新复制的纯文本会自动出现在这里（退出自动清空）',
            action: 'noop',
            badge: 'CLIP',
          }];
      renderQuickTools();
    } catch {}
  }

  function renderQuickTools() {
    if (!quickBar) return;
    quickBar.replaceChildren();
    if (!activeQuick.hasResults) { quickBar.hidden = true; return; }
    quickBar.hidden = false;
    if (activeQuick.calc) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-card quick-card-calc';
      btn.dataset.quickKind = 'calc';
      const left = document.createElement('span');
      left.style.display = 'inline-flex';
      left.style.alignItems = 'center';
      left.style.gap = '10px';
      const badge = document.createElement('span');
      badge.className = 'quick-badge';
      badge.textContent = '=';
      const copy = document.createElement('span');
      copy.className = 'quick-copy';
      const title = document.createElement('strong');
      title.textContent = activeQuick.calc.expression;
      const hint = document.createElement('small');
      hint.textContent = filtered.length ? '点击复制计算结果' : '按 Enter 或点击复制结果';
      copy.append(title, hint);
      left.append(badge, copy);
      const res = document.createElement('span');
      res.className = 'quick-result';
      res.textContent = activeQuick.calc.formatted;
      btn.append(left, res);
      quickBar.appendChild(btn);
    }
    activeQuick.actions.forEach((action, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `quick-card${action.isClip ? ' quick-card-clip' : ''}${action.isFile ? ' quick-card-file' : ''}${action.isBookmark ? ' quick-card-bookmark' : ''}${action.isWindow ? ' quick-card-window' : ''}${action.isSnippet ? ' quick-card-snippet' : ''}${action.action === 'kill-process' ? ' quick-card-kill' : ''}`;
      btn.dataset.quickKind = 'action';
      btn.dataset.quickIndex = String(index);
      const badge = document.createElement('span');
      if (action.colorSwatch) {
        badge.className = 'quick-color-swatch';
        badge.style.background = action.colorSwatch;
      } else {
        badge.className = 'quick-badge';
        badge.textContent = action.badge || 'SYS';
      }
      const copy = document.createElement('span');
      copy.className = 'quick-copy';
      const title = document.createElement('strong');
      title.textContent = action.title;
      const sub = document.createElement('small');
      sub.textContent = action.subtitle || '';
      copy.append(title, sub);
      btn.append(badge, copy);
      if (action.isFile && action.target) {
        const rev = document.createElement('span');
        rev.className = 'quick-card-reveal';
        rev.setAttribute('role', 'button');
        rev.title = '在文件管理器中打开所在位置';
        rev.textContent = '📂';
        btn.appendChild(rev);
      }
      quickBar.appendChild(btn);
    });
  }

  async function copyQuickCalc(calc) {
    if (!calc) return;
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(calc.formatted);
    } catch {}
    notify(`已复制结果：${calc.formatted}`);
  }

  async function runQuickAction(action) {
    if (!action || action.action === 'noop') return;
    if (action.action === 'focus-window' && action.hwnd) {
      const ok = focusWindowHwnd ? await focusWindowHwnd(action.hwnd) : false;
      if (ok) close();
      else notify('暂时无法切换到该窗口');
      return;
    }
    if (action.action === 'kill-process' && action.pid) {
      if (!window.dockAPI?.killProcess) { notify('结束进程仅在桌面端可用'); return; }
      const res = await window.dockAPI.killProcess(action.pid).catch(() => null);
      if (res?.ok) {
        notify(res.message || `已结束 ${action.procName || '进程'} (PID ${action.pid})`);
        void loadKillProcessQuickItems(activeQuick.killQuery || '');
      } else {
        notify(res?.message || `无法结束 ${action.procName || '进程'}`);
      }
      return;
    }
    if (action.action === 'copy-text' && typeof action.copyText === 'string') {
      try {
        if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(action.copyText);
        else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(action.copyText);
        notify(`已复制：${action.copyText}`);
        close();
      } catch { notify('复制失败，请重试'); }
      return;
    }
    if (action.action === 'schedule-shutdown') {
      if (!window.dockAPI?.scheduleShutdown) { notify('定时关机仅在 Windows 桌面客户端可用'); return; }
      const res = await window.dockAPI.scheduleShutdown(Number(action.minutes) || 0).catch(() => null);
      if (res?.message) notify(res.message);
      if (res?.ok) close();
      return;
    }
    if (action.action === 'apply-layout' && action.layoutId) {
      const res = await window.dockAPI?.applyWorkspaceLayout?.(action.layoutId).catch(() => null);
      notify(res?.message || '已应用窗口排版布局');
      if (res?.ok) close();
      return;
    }
    if (action.action === 'move-monitor') {
      const res = await window.dockAPI?.moveWindowToMonitor?.(action.direction || 1, '').catch(() => null);
      notify(res?.message || '已跨屏移动当前窗口');
      if (res?.ok) close();
      return;
    }
    if (action.action === 'capture-snapshot') {
      onQuickAction?.('capture-snapshot');
      close();
      return;
    }
    if (action.action === 'restore-snapshot' && Array.isArray(action.snapshotEntries)) {
      const res = await window.dockAPI?.restoreWindowSnapshot?.(action.snapshotEntries).catch(() => null);
      notify(res?.message || `已恢复布局快照「${action.snapshotName || ''}」`);
      if (res?.ok) close();
      return;
    }
    if (action.action === 'set-audio-device' && action.deviceId) {
      const res = await window.dockAPI?.setAudioDevice?.(action.deviceId).catch(() => null);
      notify(res?.message || `已切换输出：${action.deviceName || ''}`);
      if (res?.ok) close();
      return;
    }
    if (action.action === 'run-workspace-scene' && Array.isArray(action.sceneTargets)) {
      const res = await window.dockAPI?.runWorkspaceScene?.(action.sceneTargets, action.sceneLayout || 'code-browse', action.sceneRatio || 65).catch(() => null);
      notify(res?.message || `已启动工作区场景「${action.sceneName || ''}」`);
      if (res?.ok) close();
      return;
    }
    if (action.action === 'toggle-presentation-mode') {
      close();
      onQuickAction?.('toggle-presentation-mode');
      return;
    }
    if (action.action === 'set-power-plan' && action.powerPlan) {
      const res = await window.dockAPI?.setPowerPlan?.(action.powerPlan).catch(() => null);
      notify(res?.message || '已切换电源计划');
      if (res?.supported) close();
      return;
    }
    if (action.action === 'copy-clipboard-image' && action.clipId) {
      const res = await window.dockAPI?.copyClipboardImage?.(action.clipId).catch(() => null);
      notify(res?.message || '已复制图片到剪贴板');
      if (res?.ok) close();
      return;
    }
    if (action.action === 'copy-clipboard' && typeof action.clipText === 'string') {
      try {
        if (window.dockAPI?.copyClipboardText) {
          const res = await window.dockAPI.copyClipboardText(action.clipText);
          if (res?.ok === false) { notify(res.message || '复制失败'); return; }
        } else if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(action.clipText);
        }
        notify('已复制回系统剪贴板');
        close();
      } catch { notify('复制失败，请重试'); }
      return;
    }
    if (action.action === 'open-settings') {
      close(false);
      openSettings?.();
      return;
    }
    if (action.action === 'open-task-view') {
      close();
      void window.dockAPI?.openTaskView?.();
      return;
    }
    if (action.action === 'toggle-keep-awake' || action.action === 'open-color-picker' || action.action === 'open-focus-hub') {
      close(false);
      onQuickAction?.(action.action);
      return;
    }
    if (!action.target) return;
    if (action.target.startsWith('lume-action:')) {
      const act = action.target.slice('lume-action:'.length);
      const confirmCopy = {
        shutdown: '确认立即关闭电脑吗？未保存的工作可能会丢失。',
        restart: '确认立即重启电脑吗？未保存的工作可能会丢失。',
        'sign-out': '确认注销当前 Windows 账户吗？',
        sleep: '确认让电脑立即进入睡眠状态吗？',
      };
      if (confirmCopy[act]) {
        const confirmed = typeof window.lumeConfirm === 'function'
          ? await window.lumeConfirm({
              title: action.title || '确认系统操作',
              message: confirmCopy[act],
              confirmText: action.title || '确认',
              danger: act !== 'sleep',
            })
          : false;
        if (!confirmed) return;
      }
      if (window.dockAPI?.runSystemAction) {
        const res = await window.dockAPI.runSystemAction(act).catch(() => null);
        if (res?.ok) {
          if (res.message) notify(res.message);
          close();
        } else notify(res?.message || `无法执行 ${action.title}`);
      } else {
        notify('请在 Windows 客户端中运行系统快捷指令');
      }
      return;
    }
    if (!window.dockAPI?.openTarget) { notify('请在程序坞中运行快捷指令'); return; }
    try {
      const result = action.launchArgs
        ? await window.dockAPI.openTarget(action.target, action.launchArgs)
        : await window.dockAPI.openTarget(action.target);
      if (result?.ok) close();
      else notify(result?.message || `无法打开 ${action.title}`);
    } catch { notify(`无法打开 ${action.title}`); }
  }

  async function load(force = false) {
    if (loading) return loading;
    if (!window.dockAPI?.listApps) {
      catalog = window.dockIcons.previewApps;
      loaded = true;
      issue = '外观预览 · Windows 安装版会显示本机应用';
      render(); return;
    }
    loading = (async () => {
      try {
        if (force) await refreshLibrary();
        const pinnedTargets = getPinned().flatMap(item =>
          item.type === 'group' && Array.isArray(item.children)
            ? item.children.map(child => child.target)
            : [item.target]
        );
        const result = await window.dockAPI.listApps({
          refresh: force,
          targets: [...getLibrary().map(item => item.target), ...pinnedTargets, ...getRecent().map(item => item.target)].filter(Boolean),
        });
        if (panel.hidden) return;
        if (result.error) issue = result.error;
        else {
          catalog = Array.isArray(result.items) ? result.items : [];
          identities = new Map((result.identities || []).map(record => [keyForTarget(record.source), record.identity]));
          loaded = true;
          issue = result.warnings?.length ? `${result.warnings.join('；')}，可刷新重试` : '';
        }
      } catch (error) {
        try { window.dockAPI?.reportRuntimeError?.('launcher:load', error?.message || String(error)); } catch {}
        issue = '应用列表读取失败，请刷新重试；也可使用手动添加';
      } finally {
        loading = null;
        render();
      }
    })();
    render();
    return loading;
  }

  function computeLauncherOrigin() {
    const pos = document.body.dataset.dockPosition || 'bottom';
    const btn = document.querySelector('#appsButton');
    const pr = panel.getBoundingClientRect();
    let dx = 0;
    let dy = pos === 'top' ? -110 : (pos === 'left' || pos === 'right' ? 0 : 110);
    if (pos === 'left') dx = -140;
    else if (pos === 'right') dx = 140;
    if (btn && pr.width > 40 && pr.height > 40) {
      const br = btn.getBoundingClientRect();
      if (br.width > 4 && br.height > 4) {
        dx = Math.round((br.left + br.width / 2) - (pr.left + pr.width / 2));
        dy = Math.round((br.top + br.height / 2) - (pr.top + pr.height / 2));
      }
    }
    panel.style.setProperty('--launcher-dx', `${dx}px`);
    panel.style.setProperty('--launcher-dy', `${dy}px`);
  }

  function cancelDeferredCleanup() {
    if (deferredCleanupTimer !== null) {
      clearTimeout(deferredCleanupTimer);
      deferredCleanupTimer = null;
    }
  }

  function pauseBackgroundIconWork() {
    if (scrollFrame !== null) { cancelAnimationFrame(scrollFrame); scrollFrame = null; }
    observer.disconnect();
    iconQueue.length = 0;
    queuedIconKeys.clear();
    iconGeneration++;
  }

  function trimWarmIconCache(maxEntries, maxBytes) {
    if (maxEntries <= 0 || maxBytes <= 0) {
      iconCache.clear();
      iconMissUntil.clear();
      iconCacheBytes = 0;
      return;
    }
    while (iconCache.size > maxEntries || iconCacheBytes > maxBytes) {
      const oldest = iconCache.keys().next().value;
      if (oldest === undefined) break;
      iconCacheBytes -= (iconCache.get(oldest)?.length || 0) * 2;
      iconCache.delete(oldest);
    }
    if (iconCacheBytes < 0) iconCacheBytes = 0;
  }

  function flushDeferredCloseCleanup() {
    deferredCleanupTimer = null;
    if (!panel.hidden || opening || closing) return;
    grid.replaceChildren();
    if (quickBar) { quickBar.replaceChildren(); quickBar.hidden = true; }
    iconPending.clear();
    iconMissUntil.clear();
    // Keep a bounded warm LRU slice of recently viewed HD icons so reopening
    // All Apps renders crisp icons on frame 0 without re-fetching over IPC.
    trimWarmIconCache(WARM_CLOSE_ICON_LIMIT, WARM_CLOSE_ICON_BYTES);
  }

  function cancelPendingClose() {
    cancelDeferredCleanup();
    if (closeTimer !== null) { clearTimeout(closeTimer); closeTimer = null; }
    if (closeRaf !== null) { cancelAnimationFrame(closeRaf); closeRaf = null; }
    if (closeAnimHandler) {
      panel.removeEventListener('animationend', closeAnimHandler);
      closeAnimHandler = null;
    }
    closing = false;
    panel.classList.remove('is-closing');
  }

  async function open() {
    const seq = ++openSeq;
    cancelPendingClose();
    opening = true;
    beforeOpen();
    const shell = document.querySelector('.dock-shell');
    shell?.classList.remove('is-dock-revealing', 'is-dock-fade-in');
    shell?.classList.add('is-launcher-opening');
    currentPage = 0;
    const fs = isFullscreenMode();
    panel.classList.toggle('is-fullscreen', fs);
    syncModeHeaderButton();
    document.querySelector('#dock').inert = true;
    document.querySelector('#settingsPanel').inert = true;
    // Update JS state synchronously and commit ONE atomic native expand IPC
    // (replaces 3 sequential setLayout + setLayout + setHeight round-trips).
    try { onLauncherVisibility?.(true, { deferLayout: true }); } catch {}
    try { onFullscreenChange?.(fs, { deferLayout: true }); } catch {}
    const targetHeight = fs ? 900 : Math.max(440, Math.min(900, Number(getLauncherHeight?.()) || 740));
    try { await window.dockAPI?.setHeight?.(targetHeight, { launcherOpen: true, launcherFullscreen: fs }); }
    catch { notify('启动台窗口调整失败，请重试'); }
    if (seq !== openSeq || closing) {
      opening = false;
      shell?.classList.remove('is-launcher-opening');
      return;
    }
    // Wait one compositor frame after the single native expand so the WebView2 swapchain
    // is ready at full size before painting the symmetric glide-out-of-Dock animation.
    await new Promise(resolve => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(resolve) : resolve()));
    if (seq !== openSeq || closing) {
      opening = false;
      shell?.classList.remove('is-launcher-opening');
      return;
    }
    opening = false;
    panel.hidden = false;
    computeLauncherOrigin();
    shell?.classList.remove('is-launcher-opening');
    search.value = '';
    filter = 'all';
    kind = 'apps';
    syncFilters();
    render();
    requestAnimationFrame(() => { if (!panel.hidden && !closing) renderGrid(true); });
    search.focus();
    launcherWindowsCache = getOpenWindows?.() || [];
    if (typeof refreshOpenWindowsForLauncher === 'function') {
      void refreshOpenWindowsForLauncher().then(list => {
        if (panel.hidden || closing || !Array.isArray(list)) return;
        launcherWindowsCache = list;
        if (search.value.trim()) render();
      }).catch(() => {});
    }
    // Read through the main-process cache on every open; refresh bypasses it.
    await load();
  }

  function finalizeClose(restore) {
    if (closeTimer !== null) { clearTimeout(closeTimer); closeTimer = null; }
    if (closeAnimHandler) {
      panel.removeEventListener('animationend', closeAnimHandler);
      closeAnimHandler = null;
    }
    opening = false;
    openSeq++;
    closing = false;
    const shell = document.querySelector('.dock-shell');
    shell?.classList.remove('is-launcher-opening');
    if (restore) shell?.classList.add('is-dock-revealing');
    panel.hidden = true;
    panel.classList.remove('is-closing', 'is-fullscreen');
    currentPage = 0;
    totalPages = 1;
    activeAspectGrid = null;
    if (pager) pager.hidden = true;
    if (quickBar) quickBar.hidden = true;
    pauseBackgroundIconWork();
    visibleRange = '';
    activeQuick = { calc: null, actions: [], hasResults: false };
    filtered = [];
    entryIndex = null;
    loaded = false;
    document.querySelector('#dock').inert = false;
    // Defer heavy DOM subtree destruction & 4MB iconCache GC until after the Dock has
    // collapsed and faded back in so WebView2 never stalls right on the transition frame.
    cancelDeferredCleanup();
    deferredCleanupTimer = setTimeout(flushDeferredCloseCleanup, 220);
    // Wait one compositor frame after hiding panel (with Dock still hidden via is-dock-revealing)
    // so WebView2 commits a 100% transparent frame BEFORE the single atomic native resize runs —
    // completely eliminating the 1-frame SWP_NOCOPYBITS Dock flash and 1px shift.
    const commitCollapse = () => {
      closeRaf = null;
      if (!panel.hidden) return;
      if (typeof onCloseComplete === 'function') {
        try { void onCloseComplete({ restore }); } catch {}
      } else {
        try { onLauncherVisibility?.(false); } catch {}
        try { void onFullscreenChange?.(false); } catch {}
        if (restore) restoreDock();
        shell?.classList.remove('is-dock-revealing');
      }
      if (restore && document.hasFocus()) document.querySelector('#appsButton')?.focus();
    };
    if (typeof requestAnimationFrame === 'function') {
      closeRaf = requestAnimationFrame(commitCollapse);
    } else {
      commitCollapse();
    }
  }

  function close(restore = true, options = {}) {
    if (opening) {
      opening = false;
      openSeq++;
      finalizeClose(restore);
      return;
    }
    if (panel.hidden && !closing) return;
    if (closing && !options?.immediate) return;
    const reducedMotion = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    const immediate = Boolean(options?.immediate || reducedMotion);
    cancelPendingClose();
    // Halt in-flight icon decoding & IntersectionObserver before starting exit frames
    // so zero main-thread image/DOM churn competes with the GPU close animation.
    pauseBackgroundIconWork();
    if (immediate || panel.hidden) {
      finalizeClose(restore);
      return;
    }
    // Single-segment GPU glide back toward the Dock Launcher icon with blur/shadow
    // paused during exit, synced to exact animationend (with safety fallback timer).
    computeLauncherOrigin();
    closing = true;
    panel.classList.add('is-closing');
    document.querySelector('#dock').inert = false;
    closeAnimHandler = (event) => {
      if (event.target !== panel || !closing) return;
      if (event.animationName && event.animationName !== 'launcher-out' && event.animationName !== 'launcher-out-fs') return;
      finalizeClose(restore);
    };
    panel.addEventListener('animationend', closeAnimHandler);
    closeTimer = setTimeout(() => {
      if (closing) finalizeClose(restore);
    }, CLOSE_ANIM_MS + 45);
  }

  function setPaused(paused) {
    const desired = paused === true;
    if (powerPaused === desired) return;
    powerPaused = desired;
    if (powerPaused) {
      if (scrollFrame !== null) { cancelAnimationFrame(scrollFrame); scrollFrame = null; }
      observer.disconnect();
      iconQueue.length = 0;
      queuedIconKeys.clear();
      iconGeneration++;
      iconPending.clear();
      if (panel.hidden) {
        catalog = [];
        identities.clear();
        entryIndex = null;
        trimWarmIconCache(0, 0);
      }
      return;
    }
    // Drop cached misses before re-observing visible cells so interrupted loads recover cleanly.
    for (const [key, value] of [...iconCache]) {
      if (value === null) iconCache.delete(key);
    }
    if (!panel.hidden) {
      grid.querySelectorAll('.app-cell').forEach(node => {
        const item = filtered[Number(node.dataset.index)];
        if (!item) return;
        const key = keyForTarget(item.target);
        if (window.dockIcons.preferred(item)) return;
        if (iconCache.has(key)) {
          const cached = iconCache.get(key);
          if (cached && node.querySelector('.app-art img')?.getAttribute('src') !== cached) setIcon(node, cached);
          return;
        }
        observer.observe(node);
      });
    }
  }

  function syncFilters() {
    panel.querySelectorAll('[data-filter]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.filter === filter)));
  }

  async function launch(item, button, { elevated = false } = {}) {
    if (launchPending || !item) return;
    if (elevated) {
      if (!window.dockAPI?.openTargetElevated) { notify('管理员提权启动仅在桌面端可用'); return; }
      launchPending = true;
      if (button) button.disabled = true;
      try {
        const result = await window.dockAPI.openTargetElevated(item.target, item.launchArgs || '');
        if (result?.ok) {
          recordRecent(item);
          notify(result.message || `已以管理员身份启动 ${item.name}`);
          close();
        } else if (!result?.canceled) {
          notify(result?.message || '管理员提权启动失败');
        }
      } catch { notify('管理员提权启动失败'); }
      finally { launchPending = false; if (button) button.disabled = false; }
      return;
    }
    if (!window.dockAPI?.openTarget) { notify('请在程序坞中打开应用'); return; }
    launchPending = true;
    if (button) button.disabled = true;
    try {
      const result = await window.dockAPI.openTarget(item.target, item.launchArgs || '');
      if (result.ok) { recordRecent(item); close(); }
      else notify(result.message || '应用无法启动，请刷新列表后重试');
    } catch { notify('应用无法启动，请重试'); }
    finally { launchPending = false; if (button) button.disabled = false; }
  }

  function revealItemFolder(item) {
    if (!item?.target || !window.dockAPI?.revealTarget) return;
    close();
    Promise.resolve(window.dockAPI.revealTarget(item.target))
      .then((res) => {
        if (res && res.ok === false) notify(res.message || `无法定位：${item.name}`);
        else notify(`已在文件管理器中定位：${item.name}`);
      })
      .catch(() => notify(`无法定位：${item.name}`));
  }

  search.addEventListener('compositionstart', () => { composing = true; });
  search.addEventListener('compositionend', () => { composing = false; render(); });
  search.addEventListener('input', () => { if (!composing) render(); });
  quickBar?.addEventListener('click', (event) => {
    const card = event.target.closest('.quick-card');
    if (!card) return;
    if (card.dataset.quickKind === 'calc') { void copyQuickCalc(activeQuick.calc); return; }
    if (card.dataset.quickKind === 'action') {
      const action = activeQuick.actions[Number(card.dataset.quickIndex)];
      if (event.target.closest('.quick-card-reveal') && action?.target) {
        event.stopPropagation();
        close();
        Promise.resolve(window.dockAPI?.revealTarget?.(action.target))
          .then((res) => {
            if (res && res.ok === false && res.message) notify(res.message);
          })
          .catch(() => {});
        return;
      }
      void runQuickAction(action);
    }
  });
  search.addEventListener('keydown', (event) => {
    if (event.isComposing || composing || event.keyCode === 229) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if ((event.ctrlKey || event.metaKey) && filtered.length) {
        if (event.shiftKey) void launch(filtered[0], null, { elevated: true });
        else revealItemFolder(filtered[0]);
        return;
      }
      const quickFirst = Boolean(activeQuick.audioMode || activeQuick.sceneMode || activeQuick.windowMode || activeQuick.snippetMode || activeQuick.bookmarkMode || activeQuick.clipboardMode || activeQuick.fileMode || activeQuick.isConverted);
      if (quickFirst && activeQuick.actions.length) void runQuickAction(activeQuick.actions[0]);
      else if (filtered.length) void launch(filtered[0]);
      else if (activeQuick.calc) void copyQuickCalc(activeQuick.calc);
      else if (activeQuick.actions.length) void runQuickAction(activeQuick.actions[0]);
    }
    if (event.key === 'ArrowDown') { event.preventDefault(); grid.querySelector('.app-open')?.focus(); }
  });
  grid.addEventListener('click', (event) => {
    const cell = event.target.closest('.app-cell');
    if (!cell) return;
    const item = filtered[Number(cell.dataset.index)];
    if (!item) return;
    if (item.target.startsWith('preview:')) { notify('这是外观预览，请在 Windows 安装版中操作本机应用'); return; }
    if (event.target.closest('.app-edit-icon')) { editIcon?.(item); return; }
    if (event.target.closest('.app-remove')) {
      if (hideEntry?.(item)) render({ preserveScroll: true });
      return;
    }
    if (event.target.closest('.app-restore')) {
      if (restoreEntry?.(item)) render({ preserveScroll: true });
      return;
    }
    if (event.target.closest('.app-pin')) {
      const isPinned = matches(item, getEntryIndex().pinnedTargets);
      if (isPinned ? removePinned?.(item) : addPinned({ ...item, icon: item.icon || iconCache.get(keyForTarget(item.target)), iconVersion: 2 })) render({ preserveScroll: true });
    } else if (event.target.closest('.app-open')) {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey) void launch(item, cell.querySelector('.app-open'), { elevated: true });
      else if (event.ctrlKey || event.metaKey) revealItemFolder(item);
      else void launch(item, cell.querySelector('.app-open'));
    }
  });
  grid.addEventListener('contextmenu', event => {
    const cell = event.target.closest('.app-cell');
    if (!cell) return;
    event.preventDefault(); editIcon?.(filtered[Number(cell.dataset.index)]);
  });
  grid.addEventListener('keydown', (event) => {
    if (event.target.matches('.app-open') && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      const cell = event.target.closest('.app-cell');
      const item = cell ? filtered[Number(cell.dataset.index)] : null;
      if (item) {
        event.preventDefault();
        if (event.shiftKey) void launch(item, event.target, { elevated: true });
        else revealItemFolder(item);
      }
      return;
    }
    if (!event.target.matches('.app-open') || !['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp'].includes(event.key)) return;
    event.preventDefault();
    if (activeAspectGrid && (event.key === 'PageDown' || event.key === 'PageUp')) {
      goToPage(currentPage + (event.key === 'PageDown' ? 1 : -1), { focusEdge: 'first' });
      return;
    }
    const index = Number(event.target.closest('.app-cell').dataset.index);
    const { columns, pitch } = gridLayout();
    const offset = { ArrowDown: columns, ArrowUp: -columns, ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (activeAspectGrid) {
      const pageStart = currentPage * activeAspectGrid.pageSize;
      const rel = index - pageStart;
      if (event.key === 'ArrowUp' && rel < columns) { search.focus(); return; }
      const next = Math.min(Math.max(0, index + offset), filtered.length - 1);
      const nextPage = Math.floor(next / activeAspectGrid.pageSize);
      if (nextPage !== currentPage) {
        currentPage = nextPage;
        renderGrid(true);
      }
      grid.querySelector(`[data-index="${next}"] .app-open`)?.focus();
      return;
    }
    if (event.key === 'ArrowUp' && index < columns) search.focus();
    else {
      const next = Math.min(Math.max(0, index + offset), filtered.length - 1);
      if (!grid.querySelector(`[data-index="${next}"]`)) {
        grid.scrollTop = Math.floor(next / columns) * pitch;
        renderGrid();
      }
      grid.querySelector(`[data-index="${next}"] .app-open`)?.focus();
    }
  });
  grid.addEventListener('scroll', () => {
    if (panel.hidden || powerPaused || activeAspectGrid || filtered.length <= 120 || scrollFrame !== null) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = null;
      if (!panel.hidden && !powerPaused) renderGrid();
    });
  }, { passive: true });
  panel.addEventListener('wheel', (event) => {
    if (panel.hidden || !activeAspectGrid || totalPages <= 1) return;
    const dominant = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(dominant) < 12) return;
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheelTurnAt < 240) return;
    lastWheelTurnAt = now;
    goToPage(currentPage + (dominant > 0 ? 1 : -1));
  }, { passive: false });
  panel.addEventListener('click', (event) => {
    if (panel.hidden) return;
    if (event.target.closest('.app-cell, .app-grid, .launcher-search, .launcher-header, .launcher-toolbar, .launcher-quick, .launcher-pager, .launcher-bottom, .launcher-empty, .launcher-status, button, input, select, label')) return;
    close();
  });
  // Clicking the transparent window margin around the floating panel counts as blank space.
  document.addEventListener('pointerdown', (event) => {
    if (panel.hidden) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('.launcher-panel') || target.closest('dialog[open]')) return;
    close();
  }, true);
  prevPageBtn?.addEventListener('click', () => goToPage(currentPage - 1));
  nextPageBtn?.addEventListener('click', () => goToPage(currentPage + 1));
  pagerDots?.addEventListener('click', (event) => {
    const dot = event.target.closest('[data-page]');
    if (!dot) return;
    goToPage(Number(dot.dataset.page));
  });
  modeToggleBtn?.addEventListener('click', () => {
    onToggleMode?.();
  });
  panel.querySelectorAll('[data-density]').forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.density;
      if (!['standard', 'compact', 'list'].includes(next)) return;
      if (onSetDensity) {
        onSetDensity(next);
      } else {
        syncDensityControls(next);
        render();
      }
    });
  });
  window.addEventListener('resize', () => { if (!panel.hidden && !closing) renderGrid(true); });
  document.addEventListener('keydown', (event) => {
    if (panel.hidden || document.querySelector('#addDialog').open || document.querySelector('#iconDialog').open || event.isComposing || composing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (search.value) { search.value = ''; render(); search.focus(); }
      else close();
    } else if (activeAspectGrid && totalPages > 1 && (event.key === 'PageDown' || event.key === 'PageUp') && document.activeElement !== search) {
      event.preventDefault();
      goToPage(currentPage + (event.key === 'PageDown' ? 1 : -1));
    }
  });
  panel.querySelectorAll('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    filter = button.dataset.filter; syncFilters(); render();
  }));
  panel.querySelectorAll('[data-kind]').forEach(button => button.addEventListener('click', () => {
    kind = button.dataset.kind; render();
  }));
  refresh.addEventListener('click', () => void load(true));
  document.querySelector('#closeLauncher').addEventListener('click', () => close());
  document.querySelector('#launcherAdd').addEventListener('click', openAdd);
  document.querySelector('#launcherImportDesktop')?.addEventListener('click', () => openDesktopImport?.());
  async function syncSize() {
    if (panel.hidden) return;
    const fs = isFullscreenMode();
    panel.classList.toggle('is-fullscreen', fs);
    syncModeHeaderButton();
    try { onFullscreenChange?.(fs, { deferLayout: true }); } catch {}
    const targetHeight = fs ? 900 : Math.max(440, Math.min(900, Number(getLauncherHeight?.()) || 740));
    try { await window.dockAPI?.setHeight?.(targetHeight, { launcherOpen: true, launcherFullscreen: fs }); } catch {}
    if (!panel.hidden) {
      renderGrid(true);
      requestAnimationFrame(() => { if (!panel.hidden) renderGrid(true); });
    }
  }
  return {
    open,
    close,
    render,
    syncSize,
    goToPage,
    getGridMetrics: () => activeAspectGrid,
    getPageState: () => ({ currentPage, totalPages }),
    refresh: () => load(true),
    isOpen: () => (!panel.hidden || opening) && !closing,
    isClosing: () => closing,
    getEntries: () => getEntryIndex().entries,
    getHiddenCount: () => getEntryIndex().hiddenCount,
    setPaused,
  };
};
