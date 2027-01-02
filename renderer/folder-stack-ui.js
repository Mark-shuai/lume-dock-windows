(function initLumeFolderStackUI(globalScope) {
  'use strict';

  function isStackCandidate(target) {
    if (typeof target !== 'string') return false;
    const trimmed = target.trim();
    if (!/^(?:[a-z]:[\\/]|\/)/i.test(trimmed)) return false;
    return !/\.(?:exe|lnk|url|msi|bat|cmd|com|appref-ms)$/i.test(trimmed);
  }

  function formatStackSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function formatStackTime(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const diff = Math.max(0, Date.now() - ms);
    if (diff < 60_000) return '刚刚';
    if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}分钟前`;
    if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}小时前`;
    const d = new Date(ms);
    return `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function isStackDirectory(entry) {
    return Boolean(entry && (entry.isDirectory || entry.isDir || entry.kind === 'folder'));
  }

  function stackBadgeLabel(entry) {
    const map = { folder: '文件夹', image: 'IMG', pdf: 'PDF', archive: 'ZIP', audio: 'AUD', video: 'VID', code: '</>', doc: 'DOC', app: 'APP' };
    const kind = entry?.kind || (isStackDirectory(entry) ? 'folder' : 'file');
    if (map[kind]) return map[kind];
    const ext = String(entry?.ext || '').replace(/^\./, '').toUpperCase().slice(0, 4);
    return ext || 'FILE';
  }

  function createFolderStackUI(deps = {}) {
    const {
      folderStackPanel,
      getSettings,
      isPowerPaused,
      isSettingsWindow,
      dockIconCache,
      targetKey,
      targetName,
      rememberDockIcon,
      escapeHtml,
      persistPreferences,
      closeGroupPopover,
      launcher,
      settingsPanel,
      collapsedHeight,
      revealAfterDockResize,
      bumpFloatingRevealSeq,
      showToast,
      pulseDockItem,
    } = deps;

    const folderStackTitle = document.querySelector('#folderStackTitle');
    const folderStackMeta = document.querySelector('#folderStackMeta');
    const folderStackBack = document.querySelector('#folderStackBack');
    const folderStackGrid = document.querySelector('#folderStackGrid');
    const folderStackEmpty = document.querySelector('#folderStackEmpty');
    let folderStackState = null;
    let folderStackGeneration = 0;
    let folderStackCloseTimer = null;
    let folderStackCloseGen = 0;

    function isReducedMotion() {
      try {
        return Boolean(globalScope.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      } catch {
        return false;
      }
    }

    function syncFolderStackOrigin(itemId) {
      if (!folderStackPanel || !itemId) return;
      const article = document.querySelector(`.dock-item[data-id="${CSS.escape(itemId)}"]`);
      const pr = folderStackPanel.getBoundingClientRect();
      const ar = article?.getBoundingClientRect?.();
      const w = folderStackPanel.offsetWidth || pr.width;
      const h = folderStackPanel.offsetHeight || pr.height;
      if (ar && ar.width > 0 && w > 0 && h > 0) {
        const ox = Math.max(10, Math.min(90, (((ar.left + ar.width / 2) - pr.left) / w) * 100));
        const oy = Math.max(12, Math.min(88, (((ar.top + ar.height / 2) - pr.top) / h) * 100));
        folderStackPanel.style.setProperty('--popover-origin-x', `${ox.toFixed(1)}%`);
        folderStackPanel.style.setProperty('--popover-origin-y', `${oy.toFixed(1)}%`);
      } else {
        folderStackPanel.style.removeProperty('--popover-origin-x');
        folderStackPanel.style.removeProperty('--popover-origin-y');
      }
    }

    function applyFolderStackView() {
      if (!folderStackPanel || !folderStackGrid) return;
      const settings = getSettings();
      const view = ['grid', 'list', 'fan'].includes(settings.folderStackView) ? settings.folderStackView : 'grid';
      folderStackGrid.classList.toggle('view-list', view === 'list');
      folderStackGrid.classList.toggle('view-fan', view === 'fan');
      folderStackPanel.classList.toggle('is-fan-mode', view === 'fan');
      folderStackPanel.querySelectorAll('[data-stack-view]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.stackView === view));
      });
    }

    async function hydrateFolderStackIcons(generation) {
      if (isPowerPaused() || !globalScope.dockAPI?.getIcon || !folderStackGrid) return;
      const nodes = [...folderStackGrid.querySelectorAll('.stack-entry[data-dir="0"][data-path]')].slice(0, 60);
      let cursor = 0;
      const worker = async () => {
        while (cursor < nodes.length) {
          if (generation !== folderStackGeneration || !folderStackState || isPowerPaused()) return;
          const btn = nodes[cursor++];
          const filePath = btn.dataset.path;
          if (!filePath || !btn.isConnected) continue;
          const cached = dockIconCache.get(targetKey(filePath));
          if (cached) {
            const badge = btn.querySelector('.stack-badge');
            if (badge) {
              badge.classList.add('has-icon');
              badge.innerHTML = `<img src="${escapeHtml(cached)}" alt="" draggable="false" />`;
            }
            continue;
          }
          try {
            const icon = await globalScope.dockAPI.getIcon(filePath);
            if (generation !== folderStackGeneration || !folderStackState || isPowerPaused() || !icon) continue;
            rememberDockIcon(filePath, icon);
            if (!btn.isConnected) continue;
            const badge = btn.querySelector('.stack-badge');
            if (badge) {
              badge.classList.add('has-icon');
              badge.innerHTML = `<img src="${escapeHtml(icon)}" alt="" draggable="false" />`;
            }
          } catch {}
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, nodes.length) }, worker));
    }

    function renderFolderStack(result) {
      if (!folderStackPanel || !folderStackState) return;
      const settings = getSettings();
      const current = folderStackState;
      current.lastResult = result;
      if (folderStackTitle) folderStackTitle.textContent = current.trail.length ? targetName(current.currentPath) : current.rootName;
      if (folderStackBack) folderStackBack.hidden = current.trail.length === 0;
      if (folderStackMeta) {
        folderStackMeta.textContent = result.truncated
          ? `显示前 ${result.items.length} / ${result.total} 项`
          : `${result.total} 项`;
      }
      applyFolderStackView();
      folderStackPanel.querySelectorAll('[data-stack-sort]').forEach((btn) => {
        btn.setAttribute('aria-pressed', String(btn.dataset.stackSort === current.sort));
      });
      if (!folderStackGrid) return;
      folderStackGrid.replaceChildren();
      const entries = Array.isArray(result.items) ? result.items : [];
      if (folderStackEmpty) folderStackEmpty.hidden = entries.length > 0;
      if (!entries.length) {
        if (folderStackEmpty) folderStackEmpty.textContent = '这个文件夹目前是空的';
        return;
      }
      const isFan = settings.folderStackView === 'fan';
      const visibleEntries = isFan ? entries.slice(0, 5) : entries;
      const frag = document.createDocumentFragment();
      visibleEntries.forEach((entry, idx) => {
        const isDir = isStackDirectory(entry);
        const kind = entry.kind || (isDir ? 'folder' : 'file');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stack-entry';
        btn.setAttribute('role', 'listitem');
        btn.dataset.path = entry.path;
        btn.dataset.dir = isDir ? '1' : '0';
        btn.title = entry.name;
        if (isFan) {
          btn.style.setProperty('--fan-x', `${Math.round(Math.pow(idx, 1.32) * 4.5)}px`);
          btn.style.setProperty('--fan-rot', `${(idx * 1.45).toFixed(2)}deg`);
        }
        const badge = document.createElement('span');
        const cached = !isDir ? dockIconCache.get(targetKey(entry.path)) : null;
        badge.className = `stack-badge kind-${kind}${cached ? ' has-icon' : ''}`;
        if (cached) badge.innerHTML = `<img src="${escapeHtml(cached)}" alt="" draggable="false" />`;
        else badge.textContent = stackBadgeLabel(entry);
        const name = document.createElement('span');
        name.className = 'stack-name';
        name.textContent = entry.name;
        const sub = document.createElement('span');
        sub.className = 'stack-sub';
        sub.textContent = isDir ? '文件夹' : [formatStackSize(entry.size), formatStackTime(entry.mtimeMs)].filter(Boolean).join(' · ');
        btn.append(badge, name, sub);
        frag.appendChild(btn);
      });
      if (isFan && entries.length > visibleEntries.length) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'stack-fan-more';
        moreBtn.textContent = `还有 ${entries.length - visibleEntries.length} 项 · 切换网格查看全部`;
        moreBtn.addEventListener('click', () => {
          settings.folderStackView = 'grid';
          applyFolderStackView();
          if (folderStackState?.lastResult) renderFolderStack(folderStackState.lastResult);
          persistPreferences();
        });
        frag.appendChild(moreBtn);
      }
      folderStackGrid.appendChild(frag);
      void hydrateFolderStackIcons(folderStackGeneration);
    }

    function finalizeCloseFolderStack(restoreHeight) {
      if (!folderStackPanel) return;
      folderStackPanel.classList.remove('is-preparing', 'is-closing');
      folderStackPanel.hidden = true;
      folderStackGrid?.replaceChildren();
      if (restoreHeight && !isSettingsWindow && !launcher?.isOpen?.() && !settingsPanel?.classList?.contains('is-open')) {
        globalScope.dockAPI?.setHeight?.(collapsedHeight());
      }
    }

    function closeFolderStack({ restoreHeight = true, immediate = false } = {}) {
      if (!folderStackPanel || folderStackPanel.hidden) return;
      bumpFloatingRevealSeq?.();
      folderStackGeneration++;
      const wasClosing = folderStackPanel.classList.contains('is-closing');
      folderStackState = null;
      if (wasClosing && !immediate && restoreHeight) return;
      clearTimeout(folderStackCloseTimer);
      folderStackCloseTimer = null;
      const gen = ++folderStackCloseGen;
      if (Boolean(globalScope.__TAURI__) && restoreHeight && !immediate && !isReducedMotion()) {
        folderStackPanel.classList.remove('is-preparing');
        folderStackPanel.classList.add('is-closing');
        folderStackCloseTimer = setTimeout(() => {
          folderStackCloseTimer = null;
          if (gen !== folderStackCloseGen) return;
          finalizeCloseFolderStack(true);
        }, 185);
        return;
      }
      finalizeCloseFolderStack(restoreHeight);
    }

    async function reloadFolderStack(dirPath, { pushCurrent = false } = {}) {
      if (!folderStackState || !globalScope.dockAPI?.listFolder) return;
      const gen = ++folderStackGeneration;
      const prevPath = folderStackState.currentPath;
      const result = await globalScope.dockAPI.listFolder(dirPath, { sort: folderStackState.sort });
      if (gen !== folderStackGeneration || !folderStackState) return;
      if (!result?.ok) {
        showToast(result?.message || '无法读取文件夹内容');
        return;
      }
      if (pushCurrent && prevPath && prevPath !== dirPath) folderStackState.trail.push(prevPath);
      folderStackState.currentPath = result.path || dirPath;
      renderFolderStack(result);
    }

    function openFolderStack(item, initialResult) {
      if (!folderStackPanel) return;
      clearTimeout(folderStackCloseTimer);
      folderStackCloseTimer = null;
      folderStackCloseGen++;
      closeGroupPopover?.({ restoreHeight: false, immediate: true });
      launcher?.close?.(false);
      folderStackGeneration++;
      folderStackState = {
        itemId: item.id,
        rootPath: initialResult.path || item.target,
        rootName: item.name,
        currentPath: initialResult.path || item.target,
        trail: [],
        sort: initialResult.sort === 'name' ? 'name' : 'recent',
      };
      folderStackPanel.classList.remove('is-closing');
      folderStackPanel.classList.add('is-preparing');
      folderStackPanel.hidden = false;
      renderFolderStack(initialResult);
      syncFolderStackOrigin(item.id);
      revealAfterDockResize(folderStackPanel, () => Boolean(folderStackState) && !folderStackPanel.hidden);
      requestAnimationFrame(() => { if (folderStackState?.itemId === item.id) syncFolderStackOrigin(item.id); });
    }

    folderStackGrid?.addEventListener('click', async (event) => {
      const btn = event.target.closest('.stack-entry');
      if (!btn || !folderStackState) return;
      const entryPath = btn.dataset.path;
      if (!entryPath) return;
      if (btn.dataset.dir === '1') {
        await reloadFolderStack(entryPath, { pushCurrent: true });
        return;
      }
      const parentId = folderStackState.itemId;
      closeFolderStack();
      try {
        const result = await globalScope.dockAPI?.openTarget?.(entryPath);
        if (!result?.ok) showToast(result?.message || '暂时无法打开这个文件');
        else pulseDockItem(parentId);
      } catch { showToast('暂时无法打开这个文件，请重试'); }
    });

    folderStackBack?.addEventListener('click', () => {
      if (!folderStackState?.trail.length) return;
      const prev = folderStackState.trail.pop();
      void reloadFolderStack(prev);
    });

    folderStackPanel?.querySelectorAll('[data-stack-sort]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!folderStackState || folderStackState.sort === btn.dataset.stackSort) return;
        folderStackState.sort = btn.dataset.stackSort;
        void reloadFolderStack(folderStackState.currentPath);
      });
    });

    folderStackPanel?.querySelectorAll('[data-stack-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const settings = getSettings();
        const nextView = ['grid', 'list', 'fan'].includes(btn.dataset.stackView) ? btn.dataset.stackView : 'grid';
        if (settings.folderStackView === nextView) return;
        const prevWasFan = settings.folderStackView === 'fan';
        settings.folderStackView = nextView;
        applyFolderStackView();
        if ((prevWasFan || nextView === 'fan') && folderStackState?.lastResult) {
          renderFolderStack(folderStackState.lastResult);
        }
        persistPreferences();
      });
    });

    document.querySelector('#folderStackOpenExplorer')?.addEventListener('click', async () => {
      if (!folderStackState) return;
      const target = folderStackState.currentPath;
      const parentId = folderStackState.itemId;
      closeFolderStack();
      try {
        const result = await globalScope.dockAPI?.openTarget?.(target);
        if (!result?.ok) showToast(result?.message || '暂时无法打开这个文件夹');
        else pulseDockItem(parentId);
      } catch { showToast('暂时无法打开这个文件夹，请重试'); }
    });

    document.querySelector('#folderStackClose')?.addEventListener('click', () => closeFolderStack());

    document.addEventListener('pointerdown', (event) => {
      if (!folderStackPanel || folderStackPanel.hidden) return;
      if (event.target.closest('#folderStackPanel') || event.target.closest('.dock')) return;
      closeFolderStack();
    });

    return {
      applyFolderStackView,
      hydrateFolderStackIcons,
      renderFolderStack,
      closeFolderStack,
      reloadFolderStack,
      openFolderStack,
      getState: () => folderStackState,
    };
  }

  const api = {
    isStackCandidate,
    formatStackSize,
    formatStackTime,
    isStackDirectory,
    stackBadgeLabel,
    createFolderStackUI,
  };
  globalScope.lumeFolderStackUI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
