(function initLumeGroupUI(globalScope) {
  'use strict';

  function createGroupUI(deps = {}) {
    const {
      groupPopover,
      groupPopoverTitle,
      groupPopoverCount,
      groupPopoverGrid,
      groupPopoverEmpty,
      groupDialog,
      groupForm,
      groupDialogTitle,
      groupNameInput,
      groupError,
      groupSelectedCount,
      groupMemberSearch,
      groupMemberList,
      groupMemberEmpty,
      groupDialogCoverGrid,
      dockRow,
      dockShell,
      settingsPanel,
      folderStackPanel,
      addDialog,
      GROUP_MEMBER_LIMIT = 32,
      allowedColors,
      isSettingsWindow = false,
      isTopBarWindow = false,
      getSettings,
      getItems,
      getLibraryItems,
      getHiddenTargets,
      getRunningTargets,
      getDockIconCache,
      getCustomIconStore,
      getIconRequestGeneration,
      isPowerPaused,
      isContextMenuPending,
      getDraggingDockId,
      getLauncher,
      getIconEditor,
      onPopoverStateChange,
      bumpFloatingRevealSeq,
      safeTarget,
      boundedString,
      targetName,
      targetKey,
      sanitizeLaunchArgs,
      hasPinnedTarget,
      flattenPinnedApps,
      rememberDockIcon,
      escapeHtml,
      commitItems,
      renderDock,
      renderManageList,
      showToast,
      pulseDockItem,
      matchItemWindows,
      stylesFor,
      iconContent,
      closeWindowPopover,
      closeFolderStack,
      revealAfterDockResize,
      collapsedHeight,
      resolveLiveItemWindows,
      focusOrToggleWindows,
      tryRevealHiddenApp,
      recordRecent,
      refreshOpenWindows,
      applyDropVisual,
      resolveDropIntent,
      resetDropHint,
      handleExternalFileDrop,
      persistPreferences,
      syncPreferenceControls,
      applyDockPreferences,
      openAddDialog,
      onDialogStateChange,
    } = deps;

    let groupPopoverState = null;
    let groupDialogState = { mode: 'create', groupId: null, initialItemId: null, selected: new Map(), members: [], coverIcon: '' };
    let draggingGroupChildId = null;
    let groupHoverOpenTimer = null;
    let groupHoverCloseTimer = null;
    let groupCloseTimer = null;
    let groupCloseGen = 0;

    function isReducedMotion() {
      try {
        return Boolean(globalScope.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      } catch {
        return false;
      }
    }

    function setPopoverState(next) {
      groupPopoverState = next;
      onPopoverStateChange?.(next);
    }
    function setDialogState(next) {
      groupDialogState = next;
      onDialogStateChange?.(next);
    }
    onDialogStateChange?.(groupDialogState);

    function makeGroupMember(entry) {
      if (!entry) return null;
      const target = safeTarget(entry.target);
      const name = boundedString(entry.name || targetName(target), 40);
      if (!target || !name) return null;
      const draft = {
        id: boundedString(entry.id, 120) || `group-child-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name,
        target,
        glyph: boundedString(entry.glyph || name, 4),
        color: allowedColors?.has(entry.color) ? entry.color : 'blue',
        pinned: true,
      };
      if (entry.iconVersion === 2 && typeof entry.icon === 'string' && entry.icon.length <= 128 * 1024 && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(entry.icon)) {
        draft.icon = entry.icon;
        draft.iconVersion = 2;
      }
      if (typeof entry.collectedFrom === 'string' && safeTarget(entry.collectedFrom)) draft.collectedFrom = safeTarget(entry.collectedFrom);
      const cleanArgs = sanitizeLaunchArgs(entry.launchArgs);
      if (cleanArgs) draft.launchArgs = cleanArgs;
      return draft;
    }

    function groupMemberCandidates() {
      const hiddenTargets = getHiddenTargets();
      const items = getItems();
      const libraryItems = getLibraryItems();
      const launcher = getLauncher();
      const byKey = new Map();
      const add = (entry, meta = {}) => {
        const draft = makeGroupMember(entry);
        if (!draft) return;
        const key = targetKey(draft.target);
        if (hiddenTargets.has(key)) return;
        if (byKey.has(key)) {
          if (meta.pinned) byKey.get(key).pinned = true;
          return;
        }
        byKey.set(key, { ...draft, key, pinned: meta.pinned ?? hasPinnedTarget(draft.target), kind: meta.kind === 'apps' || entry.kind === 'apps' ? 'apps' : 'shortcuts' });
      };
      let entries = [];
      try { entries = launcher?.getEntries?.() || []; } catch {}
      for (const entry of entries) if (!entry.hidden) add(entry, { kind: entry.kind });
      for (const entry of flattenPinnedApps(items)) add(entry, { pinned: true });
      for (const entry of libraryItems) add(entry);
      return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    }

    function hydrateGroupMemberIcons() {
      if (!groupMemberList || isPowerPaused() || !globalScope.dockAPI?.getIcon) return;
      const listRect = groupMemberList.getBoundingClientRect();
      if (!listRect.height) return;
      const dockIconCache = getDockIconCache();
      const byKey = new Map((groupDialogState.members || []).map(member => [member.key, member]));
      for (const row of groupMemberList.querySelectorAll('.group-member:not([data-icon-requested])')) {
        const rect = row.getBoundingClientRect();
        if (rect.bottom < listRect.top - 48 || rect.top > listRect.bottom + 48) continue;
        row.dataset.iconRequested = '1';
        const member = byKey.get(row.dataset.key);
        if (!member || globalScope.dockIcons.preferred(member) || dockIconCache.has(member.key)) continue;
        void globalScope.dockAPI.getIcon(member.target).then((icon) => {
          if (!icon) return;
          rememberDockIcon(member.target, icon);
          const img = groupMemberList.querySelector(`.group-member[data-key="${CSS.escape(member.key)}"] .group-member-art img`);
          if (img) img.src = icon;
        }).catch(() => {});
      }
    }

    function renderGroupMemberList() {
      if (!groupMemberList) return;
      const dockIconCache = getDockIconCache();
      const state = groupDialogState;
      const query = (groupMemberSearch?.value || '').trim().toLowerCase();
      const list = (state.members || []).filter((member) => !query || member.name.toLowerCase().includes(query) || member.target.toLowerCase().includes(query));
      if (groupSelectedCount) groupSelectedCount.textContent = `已选 ${state.selected.size} 个`;
      if (groupMemberEmpty) {
        groupMemberEmpty.hidden = list.length > 0;
        groupMemberEmpty.textContent = state.members.length ? '没有匹配的应用或快捷方式' : '暂无可加入分组的应用或快捷方式，可先到启动台刷新列表';
      }
      groupMemberList.innerHTML = list.map((member) => {
        const selected = state.selected.has(member.key);
        const icon = globalScope.dockIcons.preferred(member) || dockIconCache.get(member.key) || globalScope.dockIcons.fallback(member);
        const tag = member.pinned ? '已固定' : member.kind === 'apps' ? '应用' : '快捷方式';
        return `<label class="group-member${selected ? ' is-selected' : ''}" data-key="${escapeHtml(member.key)}"><input type="checkbox" ${selected ? 'checked' : ''} /><span class="group-member-art"><img src="${escapeHtml(icon)}" alt="" draggable="false" /></span><span class="group-member-name" title="${escapeHtml(member.name)}">${escapeHtml(member.name)}</span><span class="group-member-tag">${tag}</span></label>`;
      }).join('');
      hydrateGroupMemberIcons();
    }

    function renderGroupDialogCoverPicker() {
      if (!groupDialogCoverGrid) return;
      const catalog = globalScope.dockIcons?.GROUP_COVER_CATALOG || [];
      const active = groupDialogState.coverIcon || '';
      const collageBtn = `<button class="cover-preset-btn${active === '' ? ' is-active' : ''}" type="button" data-cover-id="" role="radio" aria-checked="${active === ''}" title="2×2 应用拼贴"><span class="cover-preset-collage" aria-hidden="true"><span></span><span></span><span></span><span></span></span><small>拼贴</small></button>`;
      const presetBtns = catalog.map((entry) => {
        const url = globalScope.dockIcons.groupCoverDataUrl(entry.id);
        return `<button class="cover-preset-btn${active === entry.id ? ' is-active' : ''}" type="button" data-cover-id="${entry.id}" role="radio" aria-checked="${active === entry.id}" title="${entry.name}"><img src="${url}" alt="" draggable="false" /><small>${entry.name}</small></button>`;
      }).join('');
      groupDialogCoverGrid.innerHTML = collageBtn + presetBtns;
    }

    function openGroupDialog({ mode = 'create', groupId = null, initialItemId = null } = {}) {
      if (!groupDialog) return;
      const items = getItems();
      const launcher = getLauncher();
      const existing = groupId ? items.find(entry => entry.id === groupId && entry.type === 'group') : null;
      if (mode === 'rename' && !existing) return;
      const selected = new Map();
      if (existing) {
        for (const child of existing.children || []) {
          const draft = makeGroupMember(child);
          if (draft) selected.set(targetKey(draft.target), draft);
        }
      }
      const sourceItem = !existing && initialItemId ? flattenPinnedApps(items).find(entry => entry.id === initialItemId) || null : null;
      if (sourceItem) {
        const draft = makeGroupMember(sourceItem);
        if (draft) selected.set(targetKey(draft.target), draft);
      }
      const members = groupMemberCandidates();
      const known = new Set(members.map(member => member.key));
      for (const [key, draft] of selected) {
        if (known.has(key)) continue;
        members.push({ ...draft, key, pinned: false, kind: 'apps' });
        known.add(key);
      }
      members.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      setDialogState({ mode, groupId, initialItemId, selected, members, coverIcon: existing?.coverIcon || '' });
      groupDialogTitle.textContent = mode === 'rename' ? '编辑应用分组' : initialItemId ? '新建分组并移入' : '新建应用分组';
      groupNameInput.value = mode === 'rename' && existing ? existing.name : '';
      groupError.textContent = '';
      if (groupMemberSearch) groupMemberSearch.value = '';
      if (!isSettingsWindow && !launcher?.isOpen?.() && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden)) {
        globalScope.dockAPI?.setHeight?.(560);
      }
      groupDialog.showModal();
      renderGroupDialogCoverPicker();
      renderGroupMemberList();
      groupNameInput.focus();
      if (mode === 'rename') groupNameInput.select();
    }

    function finalizeGroupMembers(drafts, excludeGroupId = null) {
      const items = getItems();
      const keys = new Set(drafts.map(draft => targetKey(draft.target)).filter(Boolean));
      const usedIds = new Set();
      for (const entry of items) {
        if (entry.id === excludeGroupId) continue;
        if (entry.type === 'group') {
          for (const child of entry.children || []) if (!keys.has(targetKey(child.target))) usedIds.add(child.id);
        } else if (entry.type !== 'separator' && !keys.has(targetKey(entry.target))) {
          usedIds.add(entry.id);
        }
      }
      const children = [];
      const seenTargets = new Set();
      for (const draft of drafts) {
        const member = makeGroupMember(draft);
        if (!member) continue;
        const key = targetKey(member.target);
        if (seenTargets.has(key)) continue;
        seenTargets.add(key);
        let id = boundedString(member.id, 120);
        if (!id || usedIds.has(id)) id = `group-child-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
        usedIds.add(id);
        children.push({ ...member, id });
        if (children.length >= GROUP_MEMBER_LIMIT) break;
      }
      return { keys: seenTargets, children };
    }

    function detachGroupMemberTargets(nextItems, keys, exceptGroupId = null) {
      return nextItems
        .filter(entry => entry.type === 'separator' || entry.type === 'group' || !keys.has(targetKey(entry.target)))
        .map(entry => {
          if (entry.type !== 'group') return entry;
          if (exceptGroupId && entry.id === exceptGroupId) return entry;
          const children = (entry.children || []).filter(child => !keys.has(targetKey(child.target)));
          return children.length === (entry.children || []).length ? entry : { ...entry, children };
        });
    }

    function setGroupCoverIcon(groupId, coverIcon = '') {
      const items = getItems();
      const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
      const target = items.find(entry => entry.id === groupId && entry.type === 'group');
      if (!target) return false;
      const updated = { ...target };
      if (cleanCover) updated.coverIcon = cleanCover;
      else delete updated.coverIcon;
      const nextItems = items.map(entry => entry.id === groupId ? updated : entry);
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      if (groupPopoverState?.groupId === groupId) renderGroupPopover();
      return true;
    }

    function createGroup(name, initialItemId = null, members = null, coverIcon = '') {
      const items = getItems();
      const launcher = getLauncher();
      const cleanName = boundedString(name, 24);
      if (!cleanName) return null;
      const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
      const sourceItem = initialItemId ? flattenPinnedApps(items).find(entry => entry.id === initialItemId) || null : null;
      const groupId = `group-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const draftMap = new Map();
      const pushDraft = (entry) => {
        const draft = makeGroupMember(entry);
        if (!draft) return;
        const key = targetKey(draft.target);
        if (!draftMap.has(key)) draftMap.set(key, draft);
      };
      if (sourceItem) pushDraft(sourceItem);
      if (members !== null) for (const member of members) pushDraft(member);
      const { keys, children } = finalizeGroupMembers([...draftMap.values()], groupId);
      const newGroup = { id: groupId, type: 'group', name: cleanName, children, ...(cleanCover ? { coverIcon: cleanCover } : {}) };
      const sourceTopLevel = Boolean(sourceItem) && items.some(entry => entry.id === sourceItem.id && entry.type !== 'group' && entry.type !== 'separator');
      if (!sourceTopLevel && items.length >= 500) { showToast('最多可保存 500 个入口'); return null; }
      let nextItems = sourceTopLevel ? items.map(entry => entry.id === sourceItem.id ? newGroup : entry) : [...items, newGroup];
      nextItems = detachGroupMemberTargets(nextItems, keys, groupId);
      if (!commitItems(nextItems)) return null;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      if (launcher?.isOpen?.()) launcher.render({ preserveScroll: true });
      showToast(sourceItem && children.length <= 1 ? `已创建分组“${cleanName}”并移入 ${sourceItem.name}` : children.length ? `已创建分组“${cleanName}”，包含 ${children.length} 个成员` : `已创建分组“${cleanName}”`);
      return newGroup;
    }

    function renameGroup(groupId, nextName, members = null, coverIcon = undefined) {
      const items = getItems();
      const customIconStore = getCustomIconStore();
      const cleanName = boundedString(nextName, 24);
      if (!cleanName) return false;
      const target = items.find(entry => entry.id === groupId && entry.type === 'group');
      if (!target) return false;
      let updated = { ...target, name: cleanName };
      if (coverIcon !== undefined) {
        const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
        if (cleanCover) {
          updated.coverIcon = cleanCover;
          if (customIconStore.get(target)) { try { customIconStore.set(target, null); } catch {} }
        } else {
          delete updated.coverIcon;
        }
      }
      let keys = null;
      if (members !== null) {
        const drafts = [];
        const seen = new Set();
        for (const member of members) {
          const draft = makeGroupMember(member);
          if (!draft) continue;
          const key = targetKey(draft.target);
          if (seen.has(key)) continue;
          seen.add(key);
          drafts.push(draft);
        }
        const finalized = finalizeGroupMembers(drafts, groupId);
        keys = finalized.keys;
        updated = { ...updated, children: finalized.children };
      }
      let nextItems = items.map(entry => entry.id === groupId ? updated : entry);
      if (keys) nextItems = detachGroupMemberTargets(nextItems, keys, groupId);
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      if (groupPopoverState?.groupId === groupId) renderGroupPopover();
      showToast(members !== null ? `分组“${cleanName}”已更新，共 ${(updated.children || []).length} 个成员` : `分组已重命名为“${cleanName}”`);
      return true;
    }

    function moveItemToGroup(itemId, groupId) {
      const items = getItems();
      const source = items.find(entry => entry.id === itemId && entry.type !== 'separator' && entry.type !== 'group');
      const group = items.find(entry => entry.id === groupId && entry.type === 'group');
      if (!source || !group) return false;
      if ((group.children || []).length >= GROUP_MEMBER_LIMIT) { showToast(`每个分组最多容纳 ${GROUP_MEMBER_LIMIT} 个应用`); return false; }
      const nextItems = items
        .filter(entry => entry.id !== source.id)
        .map(entry => entry.id === groupId ? { ...entry, children: [...(entry.children || []), { ...source }] } : entry);
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      if (groupPopoverState?.groupId === groupId) renderGroupPopover();
      pulseDockItem(groupId);
      showToast(`已将 ${source.name} 移入分组“${group.name}”`);
      return true;
    }

    function ejectFromGroup(groupId, childId) {
      const items = getItems();
      const idx = items.findIndex(entry => entry.id === groupId && entry.type === 'group');
      if (idx < 0) return false;
      const group = items[idx];
      const child = (group.children || []).find(entry => entry.id === childId);
      if (!child) return false;
      const updatedGroup = { ...group, children: group.children.filter(entry => entry.id !== childId) };
      const nextItems = [...items.slice(0, idx), updatedGroup, { ...child }, ...items.slice(idx + 1)];
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      if (groupPopoverState?.groupId === groupId) renderGroupPopover();
      showToast(`已将 ${child.name} 移出到程序坞`);
      return true;
    }

    function ungroupItem(groupId) {
      const items = getItems();
      const idx = items.findIndex(entry => entry.id === groupId && entry.type === 'group');
      if (idx < 0) return false;
      const group = items[idx];
      const restored = Array.isArray(group.children) ? group.children.map(c => ({ ...c })) : [];
      const nextItems = [...items.slice(0, idx), ...restored, ...items.slice(idx + 1)];
      if (groupPopoverState?.groupId === groupId) closeGroupPopover();
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      showToast(restored.length ? `已解散分组“${group.name}”，${restored.length} 个应用已放回程序坞` : `已解散空分组“${group.name}”`);
      return true;
    }

    function refreshGroupPopoverRunning() {
      if (!groupPopover || groupPopover.hidden || !groupPopoverState) return;
      const items = getItems();
      const settings = getSettings();
      const runningTargets = getRunningTargets();
      const group = items.find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
      if (!group) return;
      const byId = new Map((group.children || []).map(c => [c.id, c]));
      groupPopoverGrid?.querySelectorAll('.group-app-card[data-child-id]').forEach(card => {
        const child = byId.get(card.dataset.childId);
        if (!child) return;
        const wg = matchItemWindows(child);
        const running = settings.runningIndicators && ((child.target && runningTargets.has(targetKey(child.target))) || Boolean(wg?.windows?.length));
        card.classList.toggle('is-running', Boolean(running));
      });
    }

    function reorderGroupChild(groupId, fromChildId, toChildId) {
      if (!groupId || !fromChildId || !toChildId || fromChildId === toChildId) return false;
      const items = getItems();
      const group = items.find(entry => entry.id === groupId && entry.type === 'group');
      if (!group || !Array.isArray(group.children)) return false;
      const fromIdx = group.children.findIndex(c => c.id === fromChildId);
      const toIdx = group.children.findIndex(c => c.id === toChildId);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return false;
      const nextChildren = [...group.children];
      const [moved] = nextChildren.splice(fromIdx, 1);
      nextChildren.splice(toIdx, 0, moved);
      const nextItems = items.map(entry => entry.id === groupId ? { ...entry, children: nextChildren } : entry);
      if (!commitItems(nextItems)) return false;
      renderDock();
      if (groupPopoverState?.groupId === groupId) renderGroupPopover();
      if (settingsPanel?.classList.contains('is-open')) renderManageList();
      return true;
    }

    function renderGroupPopover() {
      if (!groupPopover || !groupPopoverState) return;
      const items = getItems();
      const settings = getSettings();
      const runningTargets = getRunningTargets();
      const dockIconCache = getDockIconCache();
      const customIconStore = getCustomIconStore();
      const group = items.find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
      if (!group) { closeGroupPopover(); return; }
      const children = Array.isArray(group.children) ? group.children : [];
      groupPopoverTitle.textContent = group.name;
      groupPopoverCount.textContent = `${children.length} 个应用`;
      groupPopoverGrid.replaceChildren();
      groupPopoverEmpty.hidden = children.length > 0;
      const generation = getIconRequestGeneration();
      const frag = document.createDocumentFragment();
      for (const child of children) {
        const card = document.createElement('div');
        const wg = matchItemWindows(child);
        const running = settings.runningIndicators && ((child.target && runningTargets.has(targetKey(child.target))) || Boolean(wg?.windows?.length));
        card.className = `group-app-card${running ? ' is-running' : ''}`;
        card.setAttribute('role', 'listitem');
        card.dataset.childId = child.id;
        card.draggable = true;
        card.addEventListener('dragstart', (event) => {
          draggingGroupChildId = child.id;
          card.classList.add('is-dragging');
          if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = 'move';
            try { event.dataTransfer.setData('text/lume-group-child', child.id); } catch {}
          }
        });
        card.addEventListener('dragend', () => {
          draggingGroupChildId = null;
          card.classList.remove('is-dragging');
          groupPopoverGrid?.querySelectorAll('.group-app-card.is-drop-target').forEach(el => el.classList.remove('is-drop-target'));
        });
        card.addEventListener('dragover', (event) => {
          if (!draggingGroupChildId || draggingGroupChildId === child.id) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
          card.classList.add('is-drop-target');
        });
        card.addEventListener('dragleave', () => {
          if (draggingGroupChildId) card.classList.remove('is-drop-target');
        });
        card.addEventListener('drop', (event) => {
          if (!draggingGroupChildId || draggingGroupChildId === child.id) return;
          event.preventDefault();
          event.stopPropagation();
          const fromId = draggingGroupChildId;
          draggingGroupChildId = null;
          card.classList.remove('is-drop-target');
          reorderGroupChild(group.id, fromId, child.id);
        });
        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'group-app-main';
        mainBtn.title = child.name;
        const iconBox = document.createElement('span');
        iconBox.className = 'group-app-icon';
        iconBox.style.cssText = stylesFor(child);
        iconBox.innerHTML = iconContent(child);
        const nameSpan = document.createElement('span');
        nameSpan.className = 'group-app-name';
        nameSpan.textContent = child.name;
        mainBtn.append(iconBox, nameSpan);
        const ejectBtn = document.createElement('button');
        ejectBtn.type = 'button';
        ejectBtn.className = 'group-app-eject';
        ejectBtn.textContent = '↗';
        ejectBtn.title = '移出到主程序坞';
        ejectBtn.setAttribute('aria-label', `将 ${child.name} 移出到程序坞`);
        card.append(mainBtn, ejectBtn);
        frag.appendChild(card);

        if (child.target && !globalScope.dockIcons.preferred(child) && !dockIconCache.has(targetKey(child.target)) && globalScope.dockAPI?.getIcon && !isPowerPaused()) {
          globalScope.dockAPI.getIcon(child.target).then(icon => {
            if (generation !== getIconRequestGeneration() || isPowerPaused() || !icon) return;
            rememberDockIcon(child.target, icon);
            if (!iconBox.isConnected || customIconStore.get(child)) return;
            iconBox.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
          }).catch(() => {});
        }
      }
      groupPopoverGrid.appendChild(frag);
    }

    function clearGroupHoverTimers() {
      clearTimeout(groupHoverOpenTimer);
      clearTimeout(groupHoverCloseTimer);
      groupHoverOpenTimer = null;
      groupHoverCloseTimer = null;
    }

    function applyGroupPopoverMode(groupId) {
      if (!groupPopover) return;
      const settings = getSettings();
      const isSubdock = settings.groupExpandMode === 'subdock';
      groupPopover.classList.toggle('is-subdock', isSubdock);
      const modeBtn = document.querySelector('#groupPopoverModeToggle');
      if (modeBtn) {
        modeBtn.textContent = isSubdock ? '网格' : '子坞条';
        modeBtn.title = isSubdock ? '切换回经典网格卡片视图' : '切换为悬浮迷你子坞条 (Sub-Dock)';
      }
      const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
      const article = groupId && dockRow ? dockRow.querySelector(`.dock-item[data-id="${CSS.escape(groupId)}"]`) : null;
      const artRect = article?.getBoundingClientRect?.();
      if (isSubdock && !vertical && groupId && dockRow && dockShell) {
        const shellRect = dockShell.getBoundingClientRect();
        if (shellRect.width > 0 && artRect && artRect.width > 0) {
          const centerX = artRect.left - shellRect.left + artRect.width / 2;
          const halfPad = Math.min(200, Math.max(132, shellRect.width * 0.22));
          const clampedX = Math.max(halfPad, Math.min(Math.max(halfPad, shellRect.width - halfPad), Math.round(centerX)));
          groupPopover.style.setProperty('--subdock-x', `${clampedX}px`);
        } else {
          groupPopover.style.removeProperty('--subdock-x');
        }
      } else {
        groupPopover.style.removeProperty('--subdock-x');
      }
      const pr = groupPopover.getBoundingClientRect();
      const pw = groupPopover.offsetWidth || pr.width;
      const ph = groupPopover.offsetHeight || pr.height;
      if (artRect && artRect.width > 0 && pw > 0 && ph > 0) {
        const ox = Math.max(10, Math.min(90, (((artRect.left + artRect.width / 2) - pr.left) / pw) * 100));
        const oy = Math.max(12, Math.min(88, (((artRect.top + artRect.height / 2) - pr.top) / ph) * 100));
        groupPopover.style.setProperty('--popover-origin-x', `${ox.toFixed(1)}%`);
        groupPopover.style.setProperty('--popover-origin-y', `${oy.toFixed(1)}%`);
      } else {
        groupPopover.style.removeProperty('--popover-origin-x');
        groupPopover.style.removeProperty('--popover-origin-y');
      }
    }

    function openGroupPopover(groupId, { fromHover = false } = {}) {
      if (!groupPopover) return;
      const items = getItems();
      const launcher = getLauncher();
      const group = items.find(entry => entry.id === groupId && entry.type === 'group');
      if (!group) return;
      clearGroupHoverTimers();
      clearTimeout(groupCloseTimer);
      groupCloseTimer = null;
      groupCloseGen++;
      closeWindowPopover();
      closeFolderStack({ restoreHeight: false, immediate: true });
      launcher?.close?.(false);
      setPopoverState({ groupId, fromHover: Boolean(fromHover) });
      groupPopover.classList.remove('is-closing');
      applyGroupPopoverMode(groupId);
      groupPopover.classList.add('is-preparing');
      groupPopover.hidden = false;
      renderGroupPopover();
      revealAfterDockResize(groupPopover, () => Boolean(groupPopoverState) && !groupPopover.hidden);
      requestAnimationFrame(() => { if (groupPopoverState?.groupId === groupId) applyGroupPopoverMode(groupId); });
    }

    function finalizeCloseGroupPopover(restoreHeight) {
      if (!groupPopover) return;
      const launcher = getLauncher();
      groupPopover.classList.remove('is-preparing', 'is-subdock', 'is-closing');
      groupPopover.style.removeProperty('--subdock-x');
      groupPopover.hidden = true;
      groupPopoverGrid?.replaceChildren();
      if (restoreHeight && !isSettingsWindow && !launcher?.isOpen?.() && !settingsPanel?.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden)) {
        globalScope.dockAPI?.setHeight?.(collapsedHeight());
      }
    }

    function closeGroupPopover({ restoreHeight = true, immediate = false } = {}) {
      clearGroupHoverTimers();
      if (!groupPopover || groupPopover.hidden) return;
      bumpFloatingRevealSeq?.();
      const wasClosing = groupPopover.classList.contains('is-closing');
      setPopoverState(null);
      if (wasClosing && !immediate && restoreHeight) return;
      clearTimeout(groupCloseTimer);
      groupCloseTimer = null;
      const gen = ++groupCloseGen;
      if (Boolean(globalScope.__TAURI__) && restoreHeight && !immediate && !isReducedMotion()) {
        groupPopover.classList.remove('is-preparing');
        groupPopover.classList.add('is-closing');
        groupCloseTimer = setTimeout(() => {
          groupCloseTimer = null;
          if (gen !== groupCloseGen) return;
          finalizeCloseGroupPopover(true);
        }, 185);
        return;
      }
      finalizeCloseGroupPopover(restoreHeight);
    }

    async function launchGroupChild(groupId, childId, { forceNew = false } = {}) {
      const items = getItems();
      const settings = getSettings();
      const group = items.find(entry => entry.id === groupId && entry.type === 'group');
      const child = group?.children?.find(entry => entry.id === childId);
      if (!child?.target) return;
      if (!globalScope.dockAPI?.openTarget) { showToast('请在桌面应用中打开快捷方式'); return; }
      if (!forceNew && settings.windowFocusOnClick && globalScope.dockAPI?.windowAction) {
        const article = dockRow?.querySelector(`.dock-item[data-id="${CSS.escape(groupId)}"]`);
        const winGroup = await resolveLiveItemWindows(child);
        if (winGroup?.windows?.length) {
          closeGroupPopover();
          await focusOrToggleWindows(winGroup.windows, { article, targetForFallback: child.target, launchArgs: child.launchArgs || '' });
          return;
        }
        if (await tryRevealHiddenApp(child, { article })) {
          closeGroupPopover();
          return;
        }
      }
      closeGroupPopover();
      try {
        const result = child.launchArgs
          ? await globalScope.dockAPI.openTarget(child.target, child.launchArgs)
          : await globalScope.dockAPI.openTarget(child.target);
        if (!result?.ok) showToast(result?.message || '暂时无法打开这个位置');
        else { pulseDockItem(groupId); recordRecent(child); setTimeout(() => void refreshOpenWindows(), 450); }
      } catch { showToast('暂时无法打开这个位置，请重试'); }
    }

    groupDialogCoverGrid?.addEventListener('click', (event) => {
      const btn = event.target.closest('.cover-preset-btn[data-cover-id]');
      if (!btn) return;
      groupDialogState.coverIcon = btn.dataset.coverId || '';
      renderGroupDialogCoverPicker();
    });
    groupDialog?.addEventListener('close', () => {
      const launcher = getLauncher();
      setDialogState({ mode: 'create', groupId: null, initialItemId: null, selected: new Map(), members: [], coverIcon: '' });
      if (!isSettingsWindow && !launcher?.isOpen?.() && !settingsPanel?.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden)) {
        globalScope.dockAPI?.setHeight?.(collapsedHeight());
      }
    });
    groupMemberSearch?.addEventListener('input', () => renderGroupMemberList());
    groupMemberList?.addEventListener('scroll', () => hydrateGroupMemberIcons(), { passive: true });
    groupMemberList?.addEventListener('change', (event) => {
      const input = event.target.closest('input[type="checkbox"]');
      const row = input?.closest('.group-member');
      if (!row) return;
      const key = row.dataset.key;
      const member = (groupDialogState.members || []).find(entry => entry.key === key);
      if (!member) return;
      if (input.checked) {
        if (!groupDialogState.selected.has(key) && groupDialogState.selected.size >= GROUP_MEMBER_LIMIT) {
          input.checked = false;
          groupError.textContent = `每个分组最多容纳 ${GROUP_MEMBER_LIMIT} 个应用`;
          showToast(`每个分组最多容纳 ${GROUP_MEMBER_LIMIT} 个应用`);
          return;
        }
        groupDialogState.selected.set(key, makeGroupMember(member));
      } else {
        groupDialogState.selected.delete(key);
      }
      groupError.textContent = '';
      row.classList.toggle('is-selected', input.checked);
      if (groupSelectedCount) groupSelectedCount.textContent = `已选 ${groupDialogState.selected.size} 个`;
    });

    dockRow?.addEventListener('pointerover', (event) => {
      const settings = getSettings();
      const launcher = getLauncher();
      if (!settings.groupHoverOpen || isSettingsWindow || isTopBarWindow || isContextMenuPending() || getDraggingDockId()) return;
      if (launcher?.isOpen?.() || settingsPanel?.classList.contains('is-open') || groupDialog?.open || addDialog?.open) return;
      const groupArt = event.target.closest?.('.dock-group-item[data-id]');
      if (!groupArt) return;
      clearTimeout(groupHoverCloseTimer);
      const gid = groupArt.dataset.id;
      if (groupPopoverState?.groupId === gid && !groupPopover?.hidden) return;
      clearTimeout(groupHoverOpenTimer);
      groupHoverOpenTimer = setTimeout(() => {
        if (!getSettings().groupHoverOpen || isContextMenuPending() || getDraggingDockId()) return;
        if (groupArt.isConnected && groupArt.matches(':hover')) openGroupPopover(gid, { fromHover: true });
      }, 240);
    });
    dockRow?.addEventListener('pointerout', (event) => {
      const fromGroup = event.target.closest?.('.dock-group-item[data-id]');
      if (!fromGroup) return;
      const related = event.relatedTarget;
      if (related && (fromGroup.contains(related) || groupPopover?.contains(related))) return;
      clearTimeout(groupHoverOpenTimer);
      if (groupPopoverState?.fromHover && !groupPopover?.hidden) {
        clearTimeout(groupHoverCloseTimer);
        groupHoverCloseTimer = setTimeout(() => {
          if (groupPopoverState?.fromHover && !groupPopover?.matches(':hover') && !dockRow?.querySelector(`.dock-group-item[data-id="${CSS.escape(groupPopoverState.groupId)}"]:hover`)) {
            closeGroupPopover();
          }
        }, 300);
      }
    });
    groupPopover?.addEventListener('pointerenter', () => { clearTimeout(groupHoverCloseTimer); });
    groupPopover?.addEventListener('pointerleave', (event) => {
      if (!groupPopoverState?.fromHover || groupPopover.hidden) return;
      const related = event.relatedTarget;
      const gid = groupPopoverState.groupId;
      const anchor = gid ? dockRow?.querySelector(`.dock-group-item[data-id="${CSS.escape(gid)}"]`) : null;
      if (related && anchor?.contains(related)) return;
      clearTimeout(groupHoverCloseTimer);
      groupHoverCloseTimer = setTimeout(() => {
        if (groupPopoverState?.fromHover && !groupPopover?.matches(':hover')) closeGroupPopover();
      }, 300);
    });
    groupPopoverGrid?.addEventListener('click', (event) => {
      if (!groupPopoverState) return;
      const card = event.target.closest('.group-app-card[data-child-id]');
      if (!card) return;
      if (event.target.closest('.group-app-eject')) {
        ejectFromGroup(groupPopoverState.groupId, card.dataset.childId);
        return;
      }
      void launchGroupChild(groupPopoverState.groupId, card.dataset.childId, { forceNew: event.shiftKey });
    });
    groupPopoverGrid?.addEventListener('auxclick', (event) => {
      if (event.button !== 1 || !groupPopoverState) return;
      const card = event.target.closest('.group-app-card[data-child-id]');
      if (!card) return;
      event.preventDefault();
      void launchGroupChild(groupPopoverState.groupId, card.dataset.childId, { forceNew: true });
    });
    groupPopover?.addEventListener('dragenter', (event) => {
      if (draggingGroupChildId || ![...event.dataTransfer?.types || []].includes('Files')) return;
      event.preventDefault();
      applyDropVisual(resolveDropIntent(event.target));
    });
    groupPopover?.addEventListener('dragover', (event) => {
      if (draggingGroupChildId || ![...event.dataTransfer?.types || []].includes('Files')) return;
      event.preventDefault();
      const intent = resolveDropIntent(event.target);
      if (event.dataTransfer) event.dataTransfer.dropEffect = intent.dropEffect;
      applyDropVisual(intent);
    });
    groupPopover?.addEventListener('dragleave', (event) => {
      if (draggingGroupChildId) return;
      if (event.relatedTarget && groupPopover.contains(event.relatedTarget)) return;
      resetDropHint();
    });
    groupPopover?.addEventListener('drop', async (event) => {
      if (draggingGroupChildId) return;
      const hasFiles = [...event.dataTransfer?.types || []].includes('Files');
      const paths = hasFiles ? [...(event.dataTransfer?.files || [])].map((file) => globalScope.dockAPI?.getPathForFile?.(file) || file.path || '').filter(Boolean) : [];
      if (!hasFiles) { resetDropHint(); return; }
      event.preventDefault();
      event.stopPropagation();
      await handleExternalFileDrop(event.target, paths);
    });
    document.querySelector('#groupPopoverModeToggle')?.addEventListener('click', () => {
      if (!groupPopoverState) return;
      const settings = getSettings();
      settings.groupExpandMode = settings.groupExpandMode === 'subdock' ? 'grid' : 'subdock';
      persistPreferences();
      syncPreferenceControls();
      applyDockPreferences();
      applyGroupPopoverMode(groupPopoverState.groupId);
      showToast(settings.groupExpandMode === 'subdock' ? '已切换为子坞条 (Sub-Dock) 模式' : '已切换为网格弹窗模式');
    });
    document.querySelector('#groupPopoverCover')?.addEventListener('click', () => {
      if (!groupPopoverState) return;
      const group = getItems().find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
      if (!group) return;
      closeGroupPopover({ restoreHeight: false });
      void getIconEditor()?.open?.(group);
    });
    document.querySelector('#groupPopoverAdd')?.addEventListener('click', () => {
      if (!groupPopoverState) return;
      openAddDialog(groupPopoverState.groupId);
    });
    document.querySelector('#groupPopoverRename')?.addEventListener('click', () => {
      if (!groupPopoverState) return;
      openGroupDialog({ mode: 'rename', groupId: groupPopoverState.groupId });
    });
    document.querySelector('#groupPopoverUngroup')?.addEventListener('click', () => {
      if (!groupPopoverState) return;
      ungroupItem(groupPopoverState.groupId);
    });
    document.querySelector('#groupPopoverClose')?.addEventListener('click', () => closeGroupPopover());
    document.addEventListener('pointerdown', (event) => {
      if (!groupPopover || groupPopover.hidden) return;
      if (event.target.closest('#groupPopover') || event.target.closest('.dock') || groupDialog?.open || addDialog?.open) return;
      closeGroupPopover();
    });
    document.querySelector('#addGroupButton')?.addEventListener('click', () => openGroupDialog({ mode: 'create' }));
    groupForm?.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = boundedString(groupNameInput.value, 24);
      if (!name) { groupError.textContent = '请输入分组名称'; return; }
      const members = [...groupDialogState.selected.values()];
      const coverIcon = groupDialogState.coverIcon || '';
      if (groupDialogState.mode === 'rename' && groupDialogState.groupId) {
        if (renameGroup(groupDialogState.groupId, name, members, coverIcon)) groupDialog.close();
        return;
      }
      if (createGroup(name, groupDialogState.initialItemId, members, coverIcon)) groupDialog.close();
    });

    return {
      openGroupDialog,
      openGroupPopover,
      closeGroupPopover,
      renderGroupPopover,
      applyGroupPopoverMode,
      refreshGroupPopoverRunning,
      setGroupCoverIcon,
      createGroup,
      renameGroup,
      moveItemToGroup,
      ejectFromGroup,
      ungroupItem,
      reorderGroupChild,
      makeGroupMember,
      getPopoverState: () => groupPopoverState,
      getDialogState: () => groupDialogState,
      isDraggingGroupChild: () => Boolean(draggingGroupChildId),
      dispose: () => clearGroupHoverTimers(),
    };
  }

  const api = Object.freeze({ createGroupUI });
  globalScope.lumeGroupUI = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
