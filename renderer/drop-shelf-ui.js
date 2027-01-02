(function initLumeDropShelfUI(globalScope) {
  'use strict';

  const DEFAULT_DROP_HINT = '释放以添加到程序坞';

  function canAcceptDroppedFiles(item) {
    if (!item || item.type === 'separator' || typeof item.target !== 'string') return false;
    const target = item.target.trim();
    return /^(?:[a-z]:[\\/]|\\\\|\/).+\.(?:exe|lnk)$/i.test(target) || /^(?:notepad|notepad\.exe|wt|wt\.exe|code|code\.exe)$/i.test(target);
  }

  function usageTodayKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function createDropShelfUI(deps = {}) {
    const {
      isSettingsWindow,
      isTopBarWindow,
      isMirrorDock,
      USAGE_STATS_KEY,
      DROP_SHELF_KEY,
      getDockShell,
      getDockRow,
      getDropHint,
      getItems,
      getOpenWindowsByExe,
      getGroupPopoverState,
      getV034Ctrl,
      getIconEditor,
      readJSON,
      safeTarget,
      targetKey,
      targetName,
      boundedString,
      openStatusFlyout,
      closeAllStatusFlyouts,
      pulseDockArticle,
      pulseDockItem,
      recordRecent,
      refreshRecycleBinState,
      addDroppedTargets,
      addDroppedTargetsToGroup,
      handleDockBgImagePathDrop,
      showToast,
      onItemsChange,
    } = deps;

    let lastUsageSampleAt = 0;

    function recordActiveAppUsage(activeWin) {
      if (isSettingsWindow || isTopBarWindow || isMirrorDock || !activeWin?.appName) return;
      const now = Date.now();
      const elapsedSec = lastUsageSampleAt ? Math.round((now - lastUsageSampleAt) / 1000) : 0;
      lastUsageSampleAt = now;
      if (elapsedSec < 1 || elapsedSec > 20) return;
      try {
        const store = readJSON(USAGE_STATS_KEY, {});
        const today = usageTodayKey();
        const bucket = (store && typeof store[today] === 'object' && store[today]) ? store[today] : {};
        const key = String(activeWin.exeKey || activeWin.appName).toLowerCase().slice(0, 160);
        const cur = bucket[key] || { name: boundedString(activeWin.appName, 40) || '应用', seconds: 0 };
        cur.seconds = (Number(cur.seconds) || 0) + elapsedSec;
        cur.name = boundedString(activeWin.appName, 40) || cur.name;
        bucket[key] = cur;
        const pruned = {};
        const keys = Object.keys(store || {}).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-6);
        for (const k of keys) pruned[k] = store[k];
        pruned[today] = bucket;
        localStorage.setItem(USAGE_STATS_KEY, JSON.stringify(pruned));
      } catch {}
    }

    function readTodayUsageStats() {
      try {
        const store = readJSON(USAGE_STATS_KEY, {});
        const bucket = store?.[usageTodayKey()];
        if (!bucket || typeof bucket !== 'object') return [];
        return Object.values(bucket).filter(v => v && v.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 12);
      } catch { return []; }
    }

    function readDropShelfItems() {
      const raw = readJSON(DROP_SHELF_KEY, []);
      if (!Array.isArray(raw)) return [];
      const seen = new Set();
      return raw.map(entry => {
        if (!entry || typeof entry !== 'object') return null;
        const target = safeTarget(entry.path || entry.target);
        if (!target) return null;
        const k = targetKey(target);
        if (seen.has(k)) return null;
        seen.add(k);
        return { path: target, name: boundedString(entry.name || targetName(target), 64) || '文件' };
      }).filter(Boolean).slice(0, 32);
    }

    let dropShelfItems = readDropShelfItems();
    onItemsChange?.(dropShelfItems);

    function getItemsList() {
      return dropShelfItems;
    }

    function updateDropShelfIcon() {
      const dockRow = getDockRow?.();
      const art = dockRow?.querySelector('[data-system-id="drop-shelf"]');
      if (!art) return;
      const dark = document.documentElement.dataset.theme !== 'light';
      const img = art.querySelector('.dock-icon img');
      const lbl = art.querySelector('.dock-label');
      const src = globalScope.dockIcons?.dropShelfDataUrl?.(dropShelfItems.length, dark) || '';
      if (img && src) img.src = src;
      if (lbl) lbl.textContent = dropShelfItems.length ? `暂存架 (${dropShelfItems.length})` : '文件暂存架';
    }

    function renderDropShelfPopover() {
      const listEl = document.querySelector('#dropShelfList');
      const emptyEl = document.querySelector('#dropShelfEmpty');
      if (!listEl) return;
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = dropShelfItems.length > 0;
      for (const entry of dropShelfItems) {
        const row = document.createElement('div');
        row.className = 'shelf-row';
        row.setAttribute('role', 'listitem');
        const main = document.createElement('button');
        main.type = 'button';
        main.className = 'shelf-row-main';
        main.title = entry.path;
        const nSpan = document.createElement('span');
        nSpan.className = 'shelf-row-name';
        nSpan.textContent = entry.name;
        const pSpan = document.createElement('span');
        pSpan.className = 'shelf-row-path';
        pSpan.textContent = entry.path;
        main.append(nSpan, pSpan);
        main.addEventListener('click', () => void globalScope.dockAPI?.openTarget?.(entry.path));
        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = 'shelf-row-btn';
        revBtn.textContent = '📂';
        revBtn.title = '在文件夹中定位';
        revBtn.addEventListener('click', () => void globalScope.dockAPI?.revealTarget?.(entry.path));
        const cpBtn = document.createElement('button');
        cpBtn.type = 'button';
        cpBtn.className = 'shelf-row-btn';
        cpBtn.textContent = '⧉';
        cpBtn.title = '复制文件路径';
        cpBtn.addEventListener('click', async () => {
          try {
            if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(entry.path);
            else await navigator.clipboard.writeText(entry.path);
            showToast('已复制文件路径');
          } catch {}
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'shelf-row-btn';
        delBtn.textContent = '×';
        delBtn.title = '从暂存架移除';
        delBtn.addEventListener('click', () => saveDropShelfItems(dropShelfItems.filter(it => it.path !== entry.path)));
        row.append(main, revBtn, cpBtn, delBtn);
        listEl.appendChild(row);
      }
    }

    function saveDropShelfItems(next) {
      dropShelfItems = Array.isArray(next) ? next.slice(0, 32) : [];
      onItemsChange?.(dropShelfItems);
      try { localStorage.setItem(DROP_SHELF_KEY, JSON.stringify(dropShelfItems)); } catch {}
      updateDropShelfIcon();
      renderDropShelfPopover();
    }

    function addPathsToDropShelf(paths) {
      if (!Array.isArray(paths) || !paths.length) return 0;
      const seen = new Set(dropShelfItems.map(i => targetKey(i.path)));
      const added = [];
      for (const raw of paths) {
        const clean = safeTarget(raw);
        if (!clean) continue;
        const k = targetKey(clean);
        if (seen.has(k)) continue;
        seen.add(k);
        added.push({ path: clean, name: boundedString(targetName(clean), 64) || clean });
      }
      if (!added.length) { showToast('这些文件已在暂存架中'); return 0; }
      saveDropShelfItems([...added, ...dropShelfItems].slice(0, 32));
      showToast(`已暂存 ${added.length} 个文件到中转架`);
      return added.length;
    }

    async function toggleDropShelfPopover() {
      const pop = document.querySelector('#dropShelfPopover');
      if (!pop) return;
      if (!pop.hidden) { closeAllStatusFlyouts(); return; }
      renderDropShelfPopover();
      await openStatusFlyout(pop, 320);
    }

    function resolveDropIntent(eventTarget) {
      const items = getItems();
      const openWindowsByExe = getOpenWindowsByExe();
      const groupPopoverState = getGroupPopoverState?.();
      const islandHud = document.querySelector('#dynamicIslandHud');
      if (islandHud && !islandHud.hidden && eventTarget?.closest?.('#dynamicIslandHud')) {
        return { mode: 'drop-notch', article: null, dropPopover: islandHud, hint: '释放以存入灵动岛文件托盘', dropEffect: 'copy' };
      }
      const shelfPop = document.querySelector('#dropShelfPopover');
      if (shelfPop && !shelfPop.hidden && eventTarget?.closest?.('#dropShelfPopover')) {
        return { mode: 'drop-shelf', article: null, dropPopover: shelfPop, hint: '释放以暂存到文件中转架', dropEffect: 'copy' };
      }
      const gp = document.querySelector('#groupPopover');
      if (gp && !gp.hidden && groupPopoverState && eventTarget?.closest?.('#groupPopover')) {
        const group = items.find((entry) => entry.id === groupPopoverState.groupId && entry.type === 'group');
        if (group) {
          const card = eventTarget.closest('.group-app-card[data-child-id]');
          if (card) {
            const child = (group.children || []).find((c) => c.id === card.dataset.childId);
            if (child && canAcceptDroppedFiles(child)) {
              return { mode: 'open-with', article: null, dropCard: card, item: child, hint: `用 ${child.name} 打开`, dropEffect: 'link' };
            }
          }
          return { mode: 'add-to-group', article: null, dropPopover: gp, item: group, hint: `释放以添加到分组“${group.name}”`, dropEffect: 'copy' };
        }
      }
      const article = eventTarget?.closest?.('.dock-item');
      if (article?.dataset.systemId === 'drop-shelf') {
        return { mode: 'drop-shelf', article, hint: '释放以暂存到文件中转架', dropEffect: 'copy' };
      }
      if (article?.dataset.systemId === 'recycle-bin') {
        return { mode: 'trash', article, hint: '释放以移入回收站', dropEffect: 'move' };
      }
      if (article?.dataset.runningExe) {
        const group = openWindowsByExe.get(article.dataset.runningExe);
        if (group?.exe) {
          const virtualItem = { id: `running:${group.exeKey}`, name: group.appName, target: group.exe };
          if (canAcceptDroppedFiles(virtualItem)) {
            return { mode: 'open-with', article, item: virtualItem, hint: `用 ${group.appName} 打开`, dropEffect: 'link' };
          }
        }
      }
      if (article?.dataset.id) {
        const item = items.find((entry) => entry.id === article.dataset.id);
        if (item?.type === 'group') {
          return { mode: 'add-to-group', article, item, hint: `释放以添加到分组“${item.name}”`, dropEffect: 'copy' };
        }
        if (canAcceptDroppedFiles(item)) {
          return { mode: 'open-with', article, item, hint: `用 ${item.name} 打开`, dropEffect: 'link' };
        }
      }
      return { mode: 'pin', article: null, hint: DEFAULT_DROP_HINT, dropEffect: 'copy' };
    }

    function clearDropHover() {
      const dockRow = getDockRow?.();
      dockRow?.querySelectorAll('.dock-item.is-drop-hover, .dock-item.is-drop-danger').forEach((node) => {
        node.classList.remove('is-drop-hover', 'is-drop-danger');
      });
      const gp = document.querySelector('#groupPopover');
      if (gp) {
        gp.classList.remove('is-external-drop');
        gp.querySelectorAll('.group-app-card.is-drop-target').forEach((node) => node.classList.remove('is-drop-target'));
      }
    }

    function applyDropVisual(intent) {
      const dockShell = getDockShell?.();
      const dropHint = getDropHint?.();
      clearDropHover();
      if (intent.article) {
        intent.article.classList.add('is-drop-hover');
        if (intent.mode === 'trash') intent.article.classList.add('is-drop-danger');
      }
      if (intent.dropPopover) intent.dropPopover.classList.add('is-external-drop');
      if (intent.dropCard) intent.dropCard.classList.add('is-drop-target');
      dockShell?.classList.toggle('is-drop-target', intent.mode === 'pin');
      if (dropHint) {
        dropHint.classList.toggle('is-danger', intent.mode === 'trash');
        dropHint.textContent = intent.hint;
        dropHint.hidden = false;
      }
    }

    function resetDropHint() {
      const dockShell = getDockShell?.();
      const dropHint = getDropHint?.();
      clearDropHover();
      dockShell?.classList.remove('is-drop-target');
      if (dropHint) {
        dropHint.classList.remove('is-danger');
        dropHint.textContent = DEFAULT_DROP_HINT;
        dropHint.hidden = true;
      }
    }

    async function handleExternalFileDrop(eventTarget, paths) {
      const dockRow = getDockRow?.();
      const intent = resolveDropIntent(eventTarget);
      resetDropHint();
      if (!Array.isArray(paths) || !paths.length) return;
      if (intent.mode === 'drop-notch') {
        const v034Ctrl = getV034Ctrl?.();
        if (v034Ctrl?.openDropNotch) {
          v034Ctrl.openDropNotch({ droppedPaths: paths, force: true });
        } else {
          addPathsToDropShelf(paths);
        }
        return;
      }
      if (intent.mode === 'drop-shelf') {
        if (addPathsToDropShelf(paths) > 0) {
          pulseDockArticle(dockRow?.querySelector('[data-system-id="drop-shelf"]'));
        }
        return;
      }
      if (intent.mode === 'trash') {
        if (!globalScope.dockAPI?.trashFiles) { showToast('请在 Windows 应用中使用回收站'); return; }
        try {
          const result = await globalScope.dockAPI.trashFiles(paths);
          if (result.ok) {
            pulseDockArticle(dockRow?.querySelector('[data-system-id="recycle-bin"]'));
            setTimeout(() => void refreshRecycleBinState(true), 250);
            const extra = [];
            if (result.skipped) extra.push(`${result.skipped} 个受保护路径已跳过`);
            if (result.failed) extra.push(`${result.failed} 个未能移入`);
            showToast(`已将 ${result.trashed} 个项目移入回收站${extra.length ? `（${extra.join('，')}）` : ''}`);
          } else {
            showToast(result.message || '移入回收站失败');
          }
        } catch { showToast('移入回收站失败，请重试'); }
        return;
      }
      if (intent.mode === 'open-with' && intent.item) {
        if (!globalScope.dockAPI?.openTargetWith) { showToast('请在桌面应用中使用拖入打开文件'); return; }
        try {
          const result = await globalScope.dockAPI.openTargetWith(intent.item.target, paths);
          if (result.ok) {
            pulseDockItem(intent.item.id);
            recordRecent(intent.item);
            showToast(`已用 ${intent.item.name} 打开 ${result.count || paths.length} 个项目`);
          } else {
            showToast(result.message || `无法用 ${intent.item.name} 打开文件`);
          }
        } catch { showToast(`无法用 ${intent.item.name} 打开文件，请重试`); }
        return;
      }
      if (intent.mode === 'add-to-group' && intent.item) {
        addDroppedTargetsToGroup(intent.item.id, paths);
        return;
      }
      addDroppedTargets(paths);
    }

    function bindEvents() {
      const dockShell = getDockShell?.();
      resetDropHint();
      globalScope.addEventListener('dragend', resetDropHint);
      globalScope.addEventListener('blur', resetDropHint);
      dockShell?.addEventListener('dragenter', (event) => {
        if (![...event.dataTransfer?.types || []].includes('Files')) return;
        event.preventDefault();
        applyDropVisual(resolveDropIntent(event.target));
      });
      dockShell?.addEventListener('dragover', (event) => {
        if (![...event.dataTransfer?.types || []].includes('Files')) return;
        event.preventDefault();
        const intent = resolveDropIntent(event.target);
        event.dataTransfer.dropEffect = intent.dropEffect;
        applyDropVisual(intent);
      });
      dockShell?.addEventListener('dragleave', (event) => {
        if (event.relatedTarget && dockShell.contains(event.relatedTarget)) return;
        resetDropHint();
      });
      dockShell?.addEventListener('drop', async (event) => {
        const hasFiles = [...event.dataTransfer?.types || []].includes('Files');
        const paths = hasFiles ? [...(event.dataTransfer?.files || [])].map((file) => globalScope.dockAPI?.getPathForFile?.(file) || file.path || '').filter(Boolean) : [];
        if (!hasFiles) { resetDropHint(); return; }
        event.preventDefault();
        await handleExternalFileDrop(event.target, paths);
      });
      globalScope.__lumeExternalDrag = {
        over: (target) => {
          const iconEditor = getIconEditor?.();
          if (iconEditor?.isOpen?.()) {
            iconEditor.setDropActive?.(true);
            return;
          }
          const bgDrop = target?.closest?.('#dockBgImageDropZone');
          document.querySelector('#dockBgImageDropZone')?.classList.toggle('is-drop-ready', Boolean(bgDrop));
          if (bgDrop || isSettingsWindow) return;
          applyDropVisual(resolveDropIntent(target));
        },
        leave: () => {
          const iconEditor = getIconEditor?.();
          iconEditor?.setDropActive?.(false);
          document.querySelector('#dockBgImageDropZone')?.classList.remove('is-drop-ready');
          resetDropHint();
        },
        drop: async (target, paths) => {
          document.querySelector('#dockBgImageDropZone')?.classList.remove('is-drop-ready');
          const iconEditor = getIconEditor?.();
          if (iconEditor?.isOpen?.()) {
            await iconEditor.handleExternalDrop?.(paths);
            return;
          }
          if (target?.closest?.('#dockBgImageDropZone')) {
            await handleDockBgImagePathDrop(paths);
            return;
          }
          if (isSettingsWindow) return;
          await handleExternalFileDrop(target, paths);
        },
      };
    }

    return {
      canAcceptDroppedFiles,
      usageTodayKey,
      recordActiveAppUsage,
      readTodayUsageStats,
      getItems: getItemsList,
      readDropShelfItems,
      saveDropShelfItems,
      updateDropShelfIcon,
      addPathsToDropShelf,
      renderDropShelfPopover,
      toggleDropShelfPopover,
      resolveDropIntent,
      clearDropHover,
      applyDropVisual,
      resetDropHint,
      handleExternalFileDrop,
      reloadFromStorage: () => {
        dropShelfItems = readDropShelfItems();
        onItemsChange?.(dropShelfItems);
        updateDropShelfIcon();
        renderDropShelfPopover();
      },
      bindEvents,
    };
  }

  const api = { DEFAULT_DROP_HINT, canAcceptDroppedFiles, usageTodayKey, createDropShelfUI };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeDropShelfUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
