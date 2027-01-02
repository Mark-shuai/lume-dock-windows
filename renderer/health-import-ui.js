(function initLumeHealthImportUI(globalScope) {
  'use strict';

  function createHealthImportUI(deps = {}) {
    const {
      getSettings,
      getItems,
      getDismissedTargets,
      getHiddenTargets,
      getAllowedColors,
      getDockIconCache,
      getPowerPaused,
      getSettingsPanel,
      getLauncher,
      getTaskbarModeSelect,
      getHideTaskbarHint,
      getTaskbarAppearanceSelect,
      getTaskbarAppearanceHint,
      flattenPinnedApps,
      targetKey,
      targetName,
      safeTarget,
      boundedString,
      escapeHtml,
      rememberDockIcon,
      programIdentityIndex,
      commitItems,
      refreshPinnedIdentityKeys,
      renderDock,
      renderManageList,
      syncPreferenceControls,
      persistPreferences,
      setPrefHidden,
      dismissWelcomeTaskbarTip,
      exportDiagnostics,
      activeLocale,
      showToast,
      onDesktopImportStateChange,
    } = deps;

    // --- Desktop Shortcut Import Dialog ---
    const desktopImportDialog = document.querySelector('#desktopImportDialog');
    const desktopImportForm = document.querySelector('#desktopImportForm');
    const desktopImportHint = document.querySelector('#desktopImportHint');
    const desktopImportSearch = document.querySelector('#desktopImportSearch');
    const desktopImportSelectAll = document.querySelector('#desktopImportSelectAll');
    const desktopImportSelectNone = document.querySelector('#desktopImportSelectNone');
    const desktopImportList = document.querySelector('#desktopImportList');
    const desktopImportEmpty = document.querySelector('#desktopImportEmpty');
    const desktopImportError = document.querySelector('#desktopImportError');
    const desktopImportCount = document.querySelector('#desktopImportCount');
    const desktopImportSubmit = document.querySelector('#desktopImportSubmit');

    let desktopImportState = { items: [], selected: new Set(), loading: false, failed: false };
    let desktopImportIconGen = 0;
    function setDesktopImportState(next) {
      desktopImportState = next;
      onDesktopImportStateChange?.(next);
    }
    onDesktopImportStateChange?.(desktopImportState);

    function desktopImportPinnedKeys() {
      return new Set(flattenPinnedApps(getItems()).map(entry => entry.target ? targetKey(entry.target) : '').filter(Boolean));
    }

    function syncDesktopImportControls() {
      const state = desktopImportState;
      if (desktopImportCount) desktopImportCount.textContent = `已选 ${state.selected.size} 个`;
      if (desktopImportSubmit) desktopImportSubmit.disabled = state.loading || state.selected.size === 0;
      if (desktopImportSelectNone) desktopImportSelectNone.disabled = state.loading || state.selected.size === 0;
      if (desktopImportSelectAll) {
        const pinnedKeys = desktopImportPinnedKeys();
        const selectable = state.items.some(entry => !pinnedKeys.has(entry.key));
        desktopImportSelectAll.disabled = state.loading || !selectable;
      }
    }

    async function hydrateDesktopImportIcons(gen, entries) {
      const dockIconCache = getDockIconCache();
      if (getPowerPaused() || !globalScope.dockAPI?.getIcon || !desktopImportList || !desktopImportDialog?.open) return;
      const pending = entries.filter(entry => entry.target && !globalScope.dockIcons.preferred(entry) && !dockIconCache.has(entry.key));
      if (!pending.length) return;
      let cursor = 0;
      const worker = async () => {
        while (cursor < pending.length) {
          if (gen !== desktopImportIconGen || getPowerPaused() || !desktopImportDialog?.open) return;
          const entry = pending[cursor++];
          try {
            const icon = await globalScope.dockAPI.getIcon(entry.target);
            if (gen !== desktopImportIconGen || getPowerPaused() || !icon) continue;
            rememberDockIcon(entry.target, icon);
            const row = [...desktopImportList.querySelectorAll('.import-item')].find(el => el.dataset.key === entry.key);
            const img = row?.querySelector('.import-item-art img');
            if (img && img.isConnected) img.src = icon;
          } catch {}
        }
      };
      await Promise.all(Array.from({ length: Math.min(6, pending.length) }, worker));
    }

    function renderDesktopImportList() {
      if (!desktopImportList) return;
      const state = desktopImportState;
      const dockIconCache = getDockIconCache();
      const hiddenTargets = getHiddenTargets();
      const query = (desktopImportSearch?.value || '').trim().toLowerCase();
      const list = state.items.filter(entry => !query || entry.name.toLowerCase().includes(query) || entry.target.toLowerCase().includes(query));
      const pinnedKeys = desktopImportPinnedKeys();
      if (desktopImportEmpty) {
        desktopImportEmpty.hidden = state.loading || list.length > 0;
        desktopImportEmpty.textContent = state.failed ? '读取桌面快捷方式失败，请稍后重试' : state.items.length ? '没有匹配的快捷方式' : '桌面上没有可导入的快捷方式';
      }
      desktopImportList.innerHTML = state.loading ? '' : list.map((entry) => {
        const isPinned = pinnedKeys.has(entry.key);
        const checked = !isPinned && state.selected.has(entry.key);
        const icon = globalScope.dockIcons.preferred(entry) || dockIconCache.get(entry.key) || globalScope.dockIcons.fallback(entry);
        const tag = isPinned ? '已固定' : hiddenTargets.has(entry.key) ? '已隐藏' : '桌面快捷方式';
        return `<label class="import-item${isPinned ? ' is-disabled' : ''}${checked ? ' is-selected' : ''}" data-key="${escapeHtml(entry.key)}"><input type="checkbox" ${checked ? 'checked' : ''} ${isPinned ? 'disabled' : ''} /><span class="import-item-art"><img src="${escapeHtml(icon)}" alt="" draggable="false" /></span><span class="import-item-name" title="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</span><span class="import-item-tag${isPinned ? ' is-pinned' : ''}">${tag}</span></label>`;
      }).join('');
      syncDesktopImportControls();
      const gen = ++desktopImportIconGen;
      if (!state.loading && list.length) void hydrateDesktopImportIcons(gen, list);
    }

    async function openDesktopImportDialog() {
      if (!desktopImportDialog) return;
      if (!globalScope.dockAPI?.scanDesktop) { showToast('请在程序坞应用中读取桌面快捷方式'); return; }
      const allowedColors = getAllowedColors();
      setDesktopImportState({ items: [], selected: new Set(), loading: true, failed: false });
      if (desktopImportSearch) desktopImportSearch.value = '';
      if (desktopImportError) desktopImportError.textContent = '';
      if (desktopImportHint) desktopImportHint.textContent = '正在读取桌面上的快捷方式…';
      if (!desktopImportDialog.open) desktopImportDialog.showModal();
      renderDesktopImportList();
      try {
        const result = await globalScope.dockAPI.scanDesktop();
        const seen = new Set();
        const entries = [];
        for (const raw of result?.items || []) {
          const target = safeTarget(raw?.target);
          if (!target) continue;
          const key = targetKey(target);
          if (seen.has(key)) continue;
          seen.add(key);
          const name = boundedString(raw?.name || targetName(target), 40) || targetName(target);
          entries.push({ key, name, target, glyph: boundedString(raw?.glyph || name, 4), color: allowedColors.has(raw?.color) ? raw.color : 'blue' });
        }
        entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
        setDesktopImportState({ items: entries, selected: new Set(), loading: false, failed: false });
        if (desktopImportHint) desktopImportHint.textContent = entries.length
          ? `桌面共 ${entries.length} 个快捷方式，勾选后一键固定到程序坞${result?.warnings?.length ? '（部分桌面未能读取）' : ''}。`
          : '没有在桌面上找到快捷方式。';
      } catch (error) {
        try { globalScope.dockAPI?.reportRuntimeError?.('import-desktop-dialog', error?.message || String(error)); } catch {}
        setDesktopImportState({ items: [], selected: new Set(), loading: false, failed: true });
        if (desktopImportHint) desktopImportHint.textContent = '读取桌面快捷方式失败，可关闭后重试。';
      }
      if (!desktopImportDialog.open) return;
      renderDesktopImportList();
    }

    // --- Environment Health Check Wizard & Native Windows Taskbar Controls ---
    const healthCheckDialog = document.querySelector('#healthCheckDialog');
    const healthCheckSummary = document.querySelector('#healthCheckSummary');
    const healthCheckList = document.querySelector('#healthCheckList');
    let nativeTaskbarEdge = 'bottom';

    function syncTopBarDualNotice() {
      const settings = getSettings();
      const showDual = nativeTaskbarEdge === 'top' && settings.topBar === true && (settings.taskbarMode || 'off') === 'off';
      setPrefHidden('#topBarDualNotice', !showDual);
    }

    async function loadTaskbarStatus(api = globalScope.dockAPI) {
      const taskbarModeSelect = getTaskbarModeSelect?.();
      const hideTaskbarHint = getHideTaskbarHint?.();
      const taskbarAppearanceSelect = getTaskbarAppearanceSelect?.();
      const taskbarAppearanceHint = getTaskbarAppearanceHint?.();
      if (!taskbarModeSelect && !taskbarAppearanceSelect) return;
      if (!api?.taskbarStatus) {
        if (taskbarModeSelect) taskbarModeSelect.disabled = true;
        if (hideTaskbarHint) hideTaskbarHint.textContent = '仅在 Windows Tauri 精简版中支持系统任务栏联动';
        if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = true;
        if (taskbarAppearanceHint) taskbarAppearanceHint.textContent = '仅在 Windows Tauri 精简版中支持原生任务栏亚克力材质';
        return;
      }
      try {
        const settings = getSettings();
        const st = await api.taskbarStatus();
        if (typeof st?.taskbarEdge === 'string' && ['top', 'bottom', 'left', 'right'].includes(st.taskbarEdge)) {
          nativeTaskbarEdge = st.taskbarEdge;
        }
        if (taskbarModeSelect) {
          taskbarModeSelect.disabled = !st?.supported;
          taskbarModeSelect.value = settings.taskbarMode || 'off';
        }
        if (hideTaskbarHint && !st?.supported) {
          hideTaskbarHint.textContent = st?.message || '仅在 Windows 环境下支持系统任务栏联动';
        }
        if (taskbarAppearanceSelect) {
          taskbarAppearanceSelect.disabled = !st?.supported || typeof api?.setTaskbarAppearance !== 'function';
          taskbarAppearanceSelect.value = settings.taskbarAppearance || 'default';
        }
        if (taskbarAppearanceHint && !st?.supported) {
          taskbarAppearanceHint.textContent = '仅在 Windows 环境下支持原生任务栏亚克力材质';
        }
        setPrefHidden('#taskbarXamlNotice', !st?.xamlTaskbar);
        syncTopBarDualNotice();
      } catch {
        if (taskbarModeSelect) taskbarModeSelect.disabled = false;
        if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = false;
      }
    }

    async function applyTaskbarAppearancePreference(desiredMode, api = globalScope.dockAPI) {
      const settings = getSettings();
      const taskbarAppearanceSelect = getTaskbarAppearanceSelect?.();
      const prevMode = settings.taskbarAppearance || 'default';
      const nextMode = ['default', 'acrylic', 'blur', 'clear'].includes(desiredMode) ? desiredMode : 'default';
      settings.taskbarAppearance = nextMode;
      if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = nextMode;
      persistPreferences();
      if (typeof api?.setTaskbarAppearance !== 'function') return;
      if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = true;
      try {
        const dark = document.documentElement.dataset.theme !== 'light';
        const res = await api.setTaskbarAppearance(nextMode, dark);
        if (typeof res?.xamlTaskbar === 'boolean') {
          setPrefHidden('#taskbarXamlNotice', !res.xamlTaskbar);
        }
        if (!res?.ok) {
          settings.taskbarAppearance = prevMode;
          if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = prevMode;
          persistPreferences();
          showToast(res?.message || '设置原生任务栏材质失败');
        } else if (res.supported) {
          const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
          if (res.xamlTaskbar && nextMode !== 'default') {
            showToast(
              isEn
                ? 'Win11 XAML taskbar overrides zero-injection transparency (not a bug) — pair with TranslucentTB or Lume Transparent Top Bar'
                : (res.message || '当前 Win11 XAML 任务栏会覆盖零注入透明接口（并非 Bug），建议搭配 TranslucentTB 或 Lume 透明顶栏'),
              { durationMs: 5000 },
            );
          } else {
            const labels = isEn
              ? {
                default: 'Restored default Windows native taskbar material',
                acrylic: 'Applied Acrylic frost to Windows native taskbar (auto-restores on exit)',
                blur: 'Applied Soft Blur to Windows native taskbar (auto-restores on exit)',
                clear: 'Applied Minimal Clear to Windows native taskbar (auto-restores on exit)',
              }
              : {
                default: '已恢复 Windows 原生任务栏默认材质',
                acrylic: '已为 Windows 任务栏开启亚克力磨砂（退出软件自动恢复）',
                blur: '已为 Windows 任务栏开启柔和高斯模糊（退出软件自动恢复）',
                clear: '已为 Windows 任务栏开启极简全透明（退出软件自动恢复）',
              };
            showToast(labels[nextMode] || labels.default);
          }
        }
      } catch {
        settings.taskbarAppearance = prevMode;
        if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = prevMode;
        persistPreferences();
        showToast('设置原生任务栏材质失败');
      } finally {
        if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = false;
        const tbToggle = document.querySelector('#transparentTaskbarToggle');
        if (tbToggle) tbToggle.checked = settings.taskbarAppearance === 'clear';
      }
    }

    async function applyTaskbarModePreference(desiredMode) {
      const settings = getSettings();
      const taskbarModeSelect = getTaskbarModeSelect?.();
      const prevMode = settings.taskbarMode || 'off';
      const nextMode = ['off', 'auto-hide', 'full-hide'].includes(desiredMode) ? desiredMode : 'off';
      settings.taskbarMode = nextMode;
      settings.hideTaskbar = nextMode !== 'off';
      if (taskbarModeSelect) taskbarModeSelect.value = nextMode;
      syncTopBarDualNotice();
      persistPreferences();
      if (nextMode !== 'off') dismissWelcomeTaskbarTip();
      const applyFn = globalScope.dockAPI?.setTaskbarMode
        ? () => globalScope.dockAPI.setTaskbarMode(nextMode)
        : (globalScope.dockAPI?.setTaskbarAutoHide ? () => globalScope.dockAPI.setTaskbarAutoHide(nextMode !== 'off') : null);
      if (!applyFn) return;
      if (taskbarModeSelect) taskbarModeSelect.disabled = true;
      try {
        const res = await applyFn();
        if (!res?.ok) {
          settings.taskbarMode = prevMode;
          settings.hideTaskbar = prevMode !== 'off';
          if (taskbarModeSelect) taskbarModeSelect.value = prevMode;
          persistPreferences();
          showToast(res?.message || '切换系统任务栏模式失败');
        } else if (res.supported) {
          const msg = nextMode === 'full-hide'
            ? '已彻底隐藏 Windows 任务栏（贴边不冲突，右键设置图标或退出软件可随时恢复）'
            : (nextMode === 'auto-hide' ? '已自动隐藏 Windows 任务栏（退出后将自动恢复）' : '已恢复显示 Windows 原生任务栏');
          showToast(msg);
        }
      } catch {
        settings.taskbarMode = prevMode;
        settings.hideTaskbar = prevMode !== 'off';
        if (taskbarModeSelect) taskbarModeSelect.value = prevMode;
        persistPreferences();
        showToast('切换系统任务栏模式失败');
      } finally {
        if (taskbarModeSelect) taskbarModeSelect.disabled = false;
        syncTopBarDualNotice();
      }
    }

    async function runHealthCheckWizard() {
      if (!healthCheckDialog || !healthCheckList) return;
      const settings = getSettings();
      if (healthCheckSummary) healthCheckSummary.textContent = '正在检测本机运行环境、多屏 DPI 与任务栏状态…';
      healthCheckList.replaceChildren();
      if (!healthCheckDialog.open) healthCheckDialog.showModal();
      const res = await globalScope.dockAPI?.runHealthCheck?.().catch(() => null);
      const checks = Array.isArray(res?.checks) ? [...res.checks] : [
        { id: 'engine', status: 'info', title: '浏览器预览模式', detail: '当前未连接到桌面宿主管线，仅执行本地配置检测。' },
      ];
      const pinnedCount = flattenPinnedApps(getItems()).length;
      checks.push({
        id: 'fullscreen-guard',
        status: settings.hideOnFullscreen ? 'ok' : 'warn',
        title: settings.hideOnFullscreen ? '全屏防误弹护盾已开启' : '未开启全屏游戏/视频防误弹',
        detail: settings.hideOnFullscreen
          ? '打游戏或全屏看视频时，光标贴边不会误弹出程序坞。'
          : '建议开启全屏防误弹，防止全屏游戏往下拉视角时误触弹出程序坞。',
        fixAction: settings.hideOnFullscreen ? null : 'enable-fullscreen-hide',
        fixLabel: settings.hideOnFullscreen ? null : '立即开启护盾',
      });
      checks.push({
        id: 'storage-health',
        status: pinnedCount > 0 ? 'ok' : 'warn',
        title: `本机配置与图标库正常（已固定 ${pinnedCount} 个入口）`,
        detail: `主题：${settings.theme} · 材质：${settings.glassStyle} · 顶栏：${settings.topBar ? (settings.topBarStyle === 'floating' ? '悬浮分段' : '经典通栏') : '关闭'}`,
        fixAction: 'export-diagnostics',
        fixLabel: '导出诊断报告',
      });
      const warnCount = checks.filter(c => c.status === 'warn').length;
      if (healthCheckSummary) {
        healthCheckSummary.textContent = warnCount === 0
          ? `✅ 全部 ${checks.length} 项环境检查健康通过，运行状态极佳！`
          : `⚠ 共检测 ${checks.length} 项，发现 ${warnCount} 项可一键优化项：`;
      }
      healthCheckList.replaceChildren();
      for (const c of checks) {
        const row = document.createElement('div');
        row.className = 'health-row';
        row.setAttribute('role', 'listitem');
        const dot = document.createElement('span');
        dot.className = `health-dot is-${c.status === 'warn' ? 'warn' : (c.status === 'info' ? 'info' : 'ok')}`;
        const copy = document.createElement('div');
        copy.className = 'health-copy';
        const title = document.createElement('strong');
        title.textContent = c.title || '';
        const detail = document.createElement('small');
        detail.textContent = c.detail || '';
        copy.append(title, detail);
        row.append(dot, copy);
        if (c.fixAction && c.fixLabel) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'health-fix-btn';
          btn.textContent = c.fixLabel;
          btn.addEventListener('click', async () => {
            if (c.fixAction === 'taskbar-full-hide') {
              await applyTaskbarModePreference('full-hide');
              void runHealthCheckWizard();
            } else if (c.fixAction === 'taskbar-restore') {
              await applyTaskbarModePreference('off');
              void runHealthCheckWizard();
            } else if (c.fixAction === 'enable-fullscreen-hide') {
              settings.hideOnFullscreen = true;
              syncPreferenceControls();
              persistPreferences();
              void globalScope.dockAPI?.setFullscreenHide?.(true);
              showToast('已开启全屏游戏/视频防误弹护盾');
              void runHealthCheckWizard();
            } else if (c.fixAction === 'autostart-clean-sync') {
              if (globalScope.dockAPI?.configureLoginItem) {
                const up = await globalScope.dockAPI.configureLoginItem(Boolean(settings.launch), Boolean(settings.launchElevated), true).catch(() => null);
                showToast(up?.message || '已完成开机自启校准与旧项清理');
              }
              void runHealthCheckWizard();
            } else if (c.fixAction === 'export-diagnostics') {
              await exportDiagnostics();
            }
          });
          row.appendChild(btn);
        }
        healthCheckList.appendChild(row);
      }
    }

    function bindEvents() {
      desktopImportDialog?.addEventListener('close', () => {
        setDesktopImportState({ items: [], selected: new Set(), loading: false, failed: false });
        if (desktopImportError) desktopImportError.textContent = '';
      });
      desktopImportSearch?.addEventListener('input', () => renderDesktopImportList());
      desktopImportList?.addEventListener('change', (event) => {
        const input = event.target.closest('input[type="checkbox"]');
        const row = input?.closest('.import-item');
        if (!row || input.disabled) return;
        if (input.checked) desktopImportState.selected.add(row.dataset.key);
        else desktopImportState.selected.delete(row.dataset.key);
        if (desktopImportError) desktopImportError.textContent = '';
        row.classList.toggle('is-selected', input.checked);
        syncDesktopImportControls();
      });
      desktopImportSelectAll?.addEventListener('click', () => {
        const query = (desktopImportSearch?.value || '').trim().toLowerCase();
        const pinnedKeys = desktopImportPinnedKeys();
        for (const entry of desktopImportState.items) {
          if (pinnedKeys.has(entry.key)) continue;
          if (query && !entry.name.toLowerCase().includes(query) && !entry.target.toLowerCase().includes(query)) continue;
          desktopImportState.selected.add(entry.key);
        }
        renderDesktopImportList();
      });
      desktopImportSelectNone?.addEventListener('click', () => {
        desktopImportState.selected.clear();
        renderDesktopImportList();
      });
      desktopImportForm?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const state = desktopImportState;
        if (state.loading) return;
        if (!state.selected.size) {
          if (desktopImportError) desktopImportError.textContent = '请先勾选要导入的快捷方式';
          return;
        }
        const items = getItems();
        const allowedColors = getAllowedColors();
        const pinnedKeys = desktopImportPinnedKeys();
        const remaining = Math.max(0, 500 - items.length);
        if (remaining === 0) {
          if (desktopImportError) desktopImportError.textContent = '程序坞已满（最多 500 个入口），请先移除一些入口';
          return;
        }
        const nextDismissed = new Set(getDismissedTargets());
        const nextHidden = new Set(getHiddenTargets());
        const added = [];
        let skippedPinned = 0;
        let skippedLimit = 0;
        const queue = state.items.filter(entry => state.selected.has(entry.key) && !pinnedKeys.has(entry.key));
        const identityTargets = [...new Set([...flattenPinnedApps(items).map(entry => entry.target), ...queue.map(entry => entry.target)].filter(Boolean))];
        const identities = await programIdentityIndex(identityTargets);
        if (desktopImportState !== state || !desktopImportDialog?.open) return;
        const takenKeys = new Set();
        for (const existing of flattenPinnedApps(items)) {
          for (const k of identities.get(targetKey(existing.target)) || []) takenKeys.add(k);
        }
        for (const entry of state.items) {
          if (!state.selected.has(entry.key)) continue;
          if (pinnedKeys.has(entry.key)) { skippedPinned++; continue; }
          const keys = identities.get(targetKey(entry.target)) || [];
          if (keys.some(k => takenKeys.has(k))) { skippedPinned++; continue; }
          if (added.length >= remaining) { skippedLimit++; continue; }
          for (const k of keys) takenKeys.add(k);
          pinnedKeys.add(entry.key);
          nextDismissed.delete(entry.key);
          nextHidden.delete(entry.key);
          const name = boundedString(entry.name, 40) || targetName(entry.target);
          added.push({
            id: `imported-desktop-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
            name, target: entry.target, glyph: boundedString(entry.glyph || name, 4),
            color: allowedColors.has(entry.color) ? entry.color : 'blue', pinned: true, collectedFrom: entry.target,
          });
        }
        if (!added.length) {
          if (desktopImportError) desktopImportError.textContent = skippedLimit ? '程序坞已满（最多 500 个入口），请先移除一些入口' : '所选快捷方式已在程序坞中';
          return;
        }
        if (!commitItems([...items, ...added], nextDismissed, nextHidden)) {
          if (desktopImportError) desktopImportError.textContent = '保存失败，请检查存储空间后重试';
          return;
        }
        void refreshPinnedIdentityKeys();
        renderDock();
        const settingsPanel = getSettingsPanel?.();
        const launcher = getLauncher?.();
        if (settingsPanel?.classList.contains('is-open')) renderManageList();
        if (launcher?.isOpen?.()) launcher.render({ preserveScroll: true });
        desktopImportDialog.close();
        showToast(`已导入 ${added.length} 个桌面快捷方式到程序坞${skippedLimit ? `，${skippedLimit} 个因程序坞已满未导入` : ''}${skippedPinned ? `，${skippedPinned} 个已固定` : ''}`);
      });

      document.querySelector('#runHealthCheckBtn')?.addEventListener('click', () => void runHealthCheckWizard());
      document.querySelector('#healthRecheckBtn')?.addEventListener('click', () => void runHealthCheckWizard());
      document.querySelector('#topBarHideNativeTaskbarBtn')?.addEventListener('click', () => {
        void applyTaskbarModePreference('full-hide');
      });
      getTaskbarAppearanceSelect?.()?.addEventListener('change', (event) => void applyTaskbarAppearancePreference(event.currentTarget.value));
      getTaskbarModeSelect?.()?.addEventListener('change', (event) => void applyTaskbarModePreference(event.currentTarget.value));
    }

    return {
      desktopImportPinnedKeys,
      syncDesktopImportControls,
      renderDesktopImportList,
      openDesktopImportDialog,
      runHealthCheckWizard,
      syncTopBarDualNotice,
      loadTaskbarStatus,
      applyTaskbarAppearancePreference,
      applyTaskbarModePreference,
      bindEvents,
    };
  }

  const api = { createHealthImportUI };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeHealthImportUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
