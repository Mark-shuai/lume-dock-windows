(function initLumeManageAppsUI(globalScope) {
  'use strict';

  function createManageAppsUI(deps) {
    const {
      manageList,
      settingsPanel,
      getItems,
      getDismissedTargets,
      getPowerPaused,
      getIconRequestGeneration,
      commitItems,
      renderDock,
      escapeHtml,
      stylesFor,
      iconContent,
      tr,
      activeLocale,
      openGroupDialog,
      ungroupItem,
      openEditAppDialog,
      iconEditor,
      targetKey,
      customIconStore,
      dockIconCache,
      rememberDockIcon,
      showToast,
    } = deps || {};

    let pointerManageDrag = null;

    function finishManageReorder({ commit = false } = {}) {
      document.body.classList.remove('is-reordering-manage');
      if (!pointerManageDrag) return;
      const { row, pointerId, active } = pointerManageDrag;
      pointerManageDrag = null;
      if (row && pointerId != null) {
        try { row.releasePointerCapture?.(pointerId); } catch {}
      }
      manageList?.querySelectorAll('.manage-item.dragging').forEach((node) => node.classList.remove('dragging'));
      if (!active || !manageList) return;
      const items = getItems();
      if (commit) {
        const byId = new Map(items.map((item) => [item.id, item]));
        const order = [...manageList.querySelectorAll('.manage-item')].map((node) => byId.get(node.dataset.id)).filter(Boolean);
        if (order.length === items.length && order.some((entry, idx) => entry.id !== items[idx]?.id)) {
          commitItems(order);
        }
      }
      renderDock();
      renderManageList();
    }

    manageList?.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('button')) return;
      const row = event.target.closest('.manage-item[data-id]');
      if (!row) return;
      pointerManageDrag = {
        pointerId: event.pointerId,
        row,
        startY: event.clientY,
        active: false,
      };
    });
    window.addEventListener('pointermove', (event) => {
      if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
      if (!pointerManageDrag.active) {
        if (Math.abs(event.clientY - pointerManageDrag.startY) < 5) return;
        pointerManageDrag.active = true;
        pointerManageDrag.row.classList.add('dragging');
        document.body.classList.add('is-reordering-manage');
        try { pointerManageDrag.row.setPointerCapture?.(event.pointerId); } catch {}
      }
      if (!pointerManageDrag.row.isConnected || !manageList) {
        finishManageReorder({ commit: false });
        return;
      }
      const siblings = [...manageList.querySelectorAll('.manage-item[data-id]')].filter((node) => node !== pointerManageDrag.row);
      let insertTarget = null;
      for (const node of siblings) {
        const rect = node.getBoundingClientRect();
        if (event.clientY < rect.top + rect.height / 2) {
          insertTarget = node;
          break;
        }
      }
      if (siblings.length) {
        const refNode = insertTarget || siblings[siblings.length - 1].nextSibling;
        if (refNode !== pointerManageDrag.row && pointerManageDrag.row.nextSibling !== refNode) {
          manageList.insertBefore(pointerManageDrag.row, refNode);
        }
      }
      const listRect = manageList.getBoundingClientRect();
      if (event.clientY < listRect.top + 28) manageList.scrollTop -= 12;
      else if (event.clientY > listRect.bottom - 28) manageList.scrollTop += 12;
    });
    window.addEventListener('pointerup', (event) => {
      if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
      finishManageReorder({ commit: true });
    });
    window.addEventListener('pointercancel', (event) => {
      if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
      finishManageReorder({ commit: false });
    });
    window.addEventListener('blur', () => finishManageReorder({ commit: false }));

    function hydrateManageIcons() {
      if (!manageList || getPowerPaused?.() || !globalScope.dockAPI?.getIcon || !settingsPanel?.classList?.contains('is-open')) return;
      const generation = getIconRequestGeneration?.();
      const items = getItems();
      const byId = new Map(items.map((item) => [item.id, item]));
      manageList.querySelectorAll('.manage-item').forEach((row) => {
        if (row.dataset.iconLoaded === 'true') return;
        const item = byId.get(row.dataset.id);
        if (!item) { row.dataset.iconLoaded = 'true'; return; }
        if (item.type === 'group') {
          row.dataset.iconLoaded = 'true';
          if (customIconStore?.get(item) || item.coverIcon) return;
          row.querySelectorAll('.dock-group-cell[data-child-target]').forEach((cell) => {
            const target = cell.dataset.childTarget;
            const child = (item.children || []).find((c) => c.target === target);
            if (!child || globalScope.dockIcons?.preferred(child) || dockIconCache?.has(targetKey(target))) return;
            globalScope.dockAPI.getIcon(target).then((icon) => {
              if (generation !== getIconRequestGeneration?.() || getPowerPaused?.() || !icon) return;
              rememberDockIcon?.(target, icon);
              if (!cell.isConnected) return;
              cell.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
            }).catch(() => {});
          });
          return;
        }
        if (!item.target || globalScope.dockIcons?.preferred(item) || dockIconCache?.has(targetKey(item.target))) {
          row.dataset.iconLoaded = 'true';
          return;
        }
        globalScope.dockAPI.getIcon(item.target).then((icon) => {
          if (generation !== getIconRequestGeneration?.() || getPowerPaused?.() || !icon) return;
          rememberDockIcon?.(item.target, icon);
          if (!row.isConnected || customIconStore?.get(item)) return;
          row.dataset.iconLoaded = 'true';
          const iconEl = row.querySelector('.manage-icon');
          if (iconEl) iconEl.innerHTML = `<img src="${icon}" alt="" />`;
        }).catch(() => {});
      });
    }

    function applyManageListFilter() {
      if (!manageList) return;
      const input = document.querySelector('#manageFilterInput');
      const countEl = document.querySelector('#manageFilterCount');
      const q = String(input?.value || '').trim().toLowerCase();
      const items = getItems();
      const byId = new Map(items.map((item) => [item.id, item]));
      const rows = [...manageList.querySelectorAll('.manage-item[data-id]')];
      const searchEngine = globalScope.launcherSearch;
      const preparedPinyin = q && /^[a-z]{2,32}$/.test(q) && searchEngine?.prepareQuery
        ? searchEngine.prepareQuery(q)
        : null;
      let visible = 0;
      for (const row of rows) {
        if (!q) {
          row.classList.remove('is-filter-hidden');
          visible++;
          continue;
        }
        const item = byId.get(row.dataset.id);
        const names = [
          item?.name || '',
          ...(Array.isArray(item?.children) ? item.children.map((c) => c.name || '') : []),
        ].filter(Boolean);
        const haystack = [
          ...names,
          item?.target || '',
          ...(Array.isArray(item?.children) ? item.children.map((c) => c.target || '') : []),
        ].join(' ').toLowerCase();
        let match = haystack.includes(q);
        if (!match && preparedPinyin && searchEngine?.indexNames && searchEngine?.score && names.length) {
          const indexed = searchEngine.indexNames(names);
          match = searchEngine.score(indexed, preparedPinyin) >= 330;
        }
        row.classList.toggle('is-filter-hidden', !match);
        if (match) visible++;
      }
      if (countEl) {
        const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
        countEl.textContent = q
          ? (isEn ? `${visible} / ${rows.length}` : `${visible} / ${rows.length} 项`)
          : (isEn ? `${rows.length} items` : `共 ${rows.length} 项`);
      }
    }

    function renderManageList() {
      if (!manageList) return;
      const items = getItems();
      const byId = new Map(items.map((item) => [item.id, item]));
      const manageDragAttr = globalScope.__TAURI__?.core?.invoke ? 'draggable="false"' : 'draggable="true"';
      manageList.innerHTML = items.map((item) => `<div class="manage-item${item.type === 'group' ? ' is-group' : ''}" ${manageDragAttr} data-id="${escapeHtml(item.id)}">
        <div class="manage-left"><span class="manage-icon" style="${stylesFor(item)}">${item.type === 'separator' ? '│' : iconContent(item)}</span><div class="manage-name"><strong>${escapeHtml(item.name)}${item.launchArgs ? `<span class="manage-args-pill" title="${escapeHtml(item.launchArgs)}">参数</span>` : ''}</strong><small>${escapeHtml(item.type === 'separator' ? tr('manage.separatorSub') : item.type === 'group' ? tr('group.manageSub', { count: (item.children || []).length }) : (item.launchArgs ? `${item.target || tr('manage.pendingTarget')}  ${item.launchArgs}` : (item.target || tr('manage.pendingTarget'))))}</small></div></div>
        <div class="manage-actions">${item.type === 'group' ? `<button class="text-button rename-group" type="button" aria-label="${escapeHtml(tr('manage.rename'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.rename'))}</button><button class="text-button ungroup-item" type="button" aria-label="${escapeHtml(tr('manage.ungroup'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.ungroup'))}</button>` : ''}${item.type !== 'separator' && item.type !== 'group' ? `<button class="text-button edit-item" type="button" aria-label="编辑 ${escapeHtml(item.name)}">编辑</button>` : ''}${item.type !== 'separator' ? `<button class="change-icon" type="button" aria-label="${escapeHtml(tr('manage.icon'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.icon'))}</button>` : ''}<button class="remove-item" type="button" aria-label="移除 ${escapeHtml(item.name)}">×</button></div>
      </div>`).join('');
      manageList.querySelectorAll('.rename-group').forEach((button) => button.addEventListener('click', () => {
        openGroupDialog({ mode: 'rename', groupId: button.closest('.manage-item').dataset.id });
      }));
      manageList.querySelectorAll('.ungroup-item').forEach((button) => button.addEventListener('click', () => {
        ungroupItem(button.closest('.manage-item').dataset.id);
      }));
      manageList.querySelectorAll('.edit-item').forEach((button) => button.addEventListener('click', () => {
        const found = getItems().find((item) => item.id === button.closest('.manage-item').dataset.id);
        if (found) openEditAppDialog(found);
      }));
      manageList.querySelectorAll('.change-icon').forEach((button) => button.addEventListener('click', () => {
        void iconEditor?.open(getItems().find((item) => item.id === button.closest('.manage-item').dataset.id));
      }));
      manageList.querySelectorAll('.remove-item').forEach((button) => button.addEventListener('click', () => {
        const curItems = getItems();
        const id = button.closest('.manage-item').dataset.id;
        const removed = curItems.find((item) => item.id === id);
        const nextDismissed = new Set(getDismissedTargets?.() || []);
        if (removed?.target) nextDismissed.add(targetKey(removed.target));
        if (removed?.type === 'group') {
          for (const child of removed.children || []) if (child.target) nextDismissed.add(targetKey(child.target));
        }
        if (!commitItems(curItems.filter((item) => item.id !== id), nextDismissed)) return;
        renderDock();
        renderManageList();
        showToast(`已移除 ${removed?.name || '快捷方式'}`);
      }));
      hydrateManageIcons();
      manageList.querySelectorAll('.manage-item').forEach((row) => {
        row.addEventListener('dragstart', () => { pointerManageDrag = null; row.classList.add('dragging'); });
        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          const order = [...manageList.querySelectorAll('.manage-item')].map((node) => node.dataset.id);
          commitItems(order.map((id) => byId.get(id)).filter(Boolean));
          renderDock();
          renderManageList();
        });
        row.addEventListener('dragover', (event) => {
          event.preventDefault();
          const dragging = manageList.querySelector('.dragging');
          if (!dragging || dragging === row) return;
          const rect = row.getBoundingClientRect();
          const after = event.clientY > rect.top + rect.height / 2;
          manageList.insertBefore(dragging, after ? row.nextSibling : row);
        });
      });
      applyManageListFilter();
    }

    document.querySelector('#manageFilterInput')?.addEventListener('input', () => {
      applyManageListFilter();
    });

    return {
      renderManageList,
      applyManageListFilter,
      hydrateManageIcons,
      finishManageReorder,
    };
  }

  const api = Object.freeze({ createManageAppsUI });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) {
    globalScope.lumeManageAppsUI = api;
    globalScope.createManageAppsUI = createManageAppsUI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
