(function initGlassStartMenu(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeGlassStartMenu = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  /**
   * Self-contained Glass Start Menu controller inheriting active Dock theme,
   * zero DLL injection, opt-in (default OFF), with live search and 2-click power guard.
   */
  function createGlassStartMenuController(deps = {}) {
    const getPopover = deps.getPopover || (() => document.querySelector('#glassStartMenuPopover'));
    const getSettings = deps.getSettings || (() => ({}));
    const getItems = deps.getItems || (() => []);
    const getLibraryItems = deps.getLibraryItems || (() => []);
    const getRecentItems = deps.getRecentItems || (() => []);
    const getLauncher = deps.getLauncher || (() => null);
    const flattenPinnedApps = deps.flattenPinnedApps || ((list) => list);
    const targetKey = deps.targetKey || ((t) => String(t || '').toLowerCase());
    const targetName = deps.targetName || ((t) => String(t || ''));
    const escapeHtml = deps.escapeHtml || ((v) => String(v ?? ''));
    const activeLocale = deps.activeLocale || (() => 'zh-CN');
    const closeAllStatusFlyouts = deps.closeAllStatusFlyouts || (() => {});
    const closeWindowPopover = deps.closeWindowPopover || (() => {});
    const closeFolderStack = deps.closeFolderStack || (() => {});
    const closeGroupPopover = deps.closeGroupPopover || (() => {});
    const collapsedHeight = deps.collapsedHeight || (() => 104);
    const scheduleReportHitRects = deps.scheduleReportHitRects || (() => {});
    const recordRecent = deps.recordRecent || (() => {});
    const showToast = deps.showToast || (() => {});
    const markStatusFlyoutOpened = deps.markStatusFlyoutOpened || (() => {});
    const setStartMenuExpandedHeight = deps.setStartMenuExpandedHeight || (() => {});
    const isTopBarWindow = Boolean(deps.isTopBarWindow);
    const isSettingsWindow = Boolean(deps.isSettingsWindow);
    const isWidgetsWindow = Boolean(deps.isWidgetsWindow);
    const isSnapZonesWindow = Boolean(deps.isSnapZonesWindow);
    const isMirrorDock = Boolean(deps.isMirrorDock);

    let cachedStartUsername = '';
    let confirmAction = '';
    let confirmTimer = null;

    function resetPowerConfirm() {
      confirmAction = '';
      clearTimeout(confirmTimer);
      confirmTimer = null;
      document.querySelectorAll('#glassStartMenuPopover [data-gsm-power]').forEach(btn => {
        btn.classList.remove('is-confirming');
        const lbl = btn.querySelector('.gsm-confirm-txt');
        if (lbl) lbl.remove();
      });
    }

    function render() {
      const pinnedGrid = document.querySelector('#startMenuPinnedGrid');
      const recentSection = document.querySelector('#startMenuRecentSection');
      const recentList = document.querySelector('#startMenuRecentList');
      const emptyEl = document.querySelector('#startMenuEmpty');
      if (!pinnedGrid) return;
      const settings = getSettings();
      const en = activeLocale() === 'en-US';
      const searchInput = document.querySelector('#startMenuSearchInput');
      const q = String(searchInput?.value || '').trim().toLowerCase();
      const pinnedTitle = document.querySelector('#gsmPinnedTitle');
      if (pinnedTitle) pinnedTitle.textContent = q ? (en ? 'Search Results' : '搜索结果') : (en ? 'Pinned' : '已固定');
      const recentTitle = document.querySelector('#gsmRecentTitle');
      if (recentTitle) recentTitle.textContent = en ? 'Recent' : '最近使用';
      const allAppsBtn = document.querySelector('#startMenuAllAppsBtn');
      if (allAppsBtn) allAppsBtn.textContent = en ? 'All Apps ›' : '全部应用 ›';
      if (searchInput) searchInput.placeholder = en ? 'Search apps, settings, or tools…' : '搜索应用、设置或工具…';

      const launcher = getLauncher();
      const flatPinned = flattenPinnedApps(getItems()).filter(it => it && it.target && it.type !== 'separator');
      const launcherEntries = typeof launcher?.getEntries === 'function' ? (launcher.getEntries() || []) : [];
      const poolMap = new Map();
      for (const it of [...flatPinned, ...getLibraryItems(), ...launcherEntries]) {
        if (!it || !it.target) continue;
        const k = targetKey(it.target);
        if (!poolMap.has(k)) poolMap.set(k, it);
      }
      const sourceList = q
        ? [...poolMap.values()].filter(it => `${it.name || ''} ${it.target || ''}`.toLowerCase().includes(q)).slice(0, 18)
        : flatPinned.slice(0, 18);

      if (emptyEl) {
        emptyEl.hidden = sourceList.length > 0;
        emptyEl.textContent = en ? 'No matching apps — press Enter to open All Apps' : '没有匹配的应用，按 Enter 在全部应用中搜索';
      }
      pinnedGrid.innerHTML = sourceList.map((it, idx) => {
        const src = window.dockIcons?.preferred?.(it) || (it.icon && String(it.icon).startsWith('data:image/') ? it.icon : '') || window.dockIcons?.fallback?.(it) || '';
        return `<button class="gsm-app-tile" type="button" role="listitem" data-gsm-app-idx="${idx}" data-gsm-target="${escapeHtml(it.target)}" title="${escapeHtml(it.name || '')}">
          <img src="${escapeHtml(src)}" alt="" draggable="false" />
          <span>${escapeHtml(it.name || targetName(it.target))}</span>
        </button>`;
      }).join('');

      if (recentSection && recentList) {
        const recentItems = getRecentItems();
        const rec = !q ? (Array.isArray(recentItems) ? recentItems.slice(0, 4) : []) : [];
        recentSection.hidden = rec.length === 0;
        recentList.innerHTML = rec.map((it) => {
          const matched = poolMap.get(targetKey(it.target)) || it;
          const src = window.dockIcons?.preferred?.(matched) || (matched.icon && String(matched.icon).startsWith('data:image/') ? matched.icon : '') || window.dockIcons?.fallback?.(matched) || '';
          return `<button class="gsm-recent-row" type="button" role="listitem" data-gsm-target="${escapeHtml(it.target)}" title="${escapeHtml(it.name || '')}">
            <img src="${escapeHtml(src)}" alt="" draggable="false" />
            <span>${escapeHtml(it.name || targetName(it.target))}</span>
          </button>`;
        }).join('');
      }

      const userEl = document.querySelector('#startMenuUsername');
      const avatarEl = document.querySelector('#startMenuUserAvatar');
      const uname = cachedStartUsername || 'User';
      if (userEl) userEl.textContent = uname;
      if (avatarEl) avatarEl.textContent = uname.slice(0, 1).toUpperCase();
      const notifBtn = document.querySelector('#startMenuNotifBtn');
      if (notifBtn) notifBtn.hidden = settings.glassNotifications !== true;
    }

    async function toggle() {
      const popover = getPopover();
      if (!popover) return;
      if (!popover.hidden) {
        closeAllStatusFlyouts();
        return;
      }
      if (!cachedStartUsername && window.dockAPI?.getCurrentUsername) {
        try { cachedStartUsername = String(await window.dockAPI.getCurrentUsername() || 'User'); } catch {}
      }
      resetPowerConfirm();
      const searchInput = document.querySelector('#startMenuSearchInput');
      if (searchInput) searchInput.value = '';
      render();
      closeAllStatusFlyouts({ restoreWindow: false });
      markStatusFlyoutOpened();
      if (isTopBarWindow) {
        await window.dockAPI?.setTopBarHeight?.(490);
      } else {
        closeWindowPopover();
        closeFolderStack({ restoreHeight: false });
        closeGroupPopover({ restoreHeight: false });
        const settings = getSettings();
        const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
        if (vertical) {
          await window.dockAPI?.setPopoverOpen?.(true);
        } else {
          setStartMenuExpandedHeight(true);
          await window.dockAPI?.setHeight?.(Math.max(collapsedHeight() + 456, 580));
        }
      }
      popover.hidden = false;
      scheduleReportHitRects();
      requestAnimationFrame(() => searchInput?.focus());
    }

    // Bind events once
    const popoverEl = getPopover();
    document.querySelector('#startMenuSearchInput')?.addEventListener('input', () => {
      render();
      scheduleReportHitRects();
    });
    document.querySelector('#startMenuSearchInput')?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeAllStatusFlyouts();
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        const firstTile = popoverEl?.querySelector('.gsm-app-tile[data-gsm-target]');
        if (firstTile) {
          firstTile.click();
        } else {
          const q = document.querySelector('#startMenuSearchInput')?.value || '';
          closeAllStatusFlyouts({ restoreWindow: false });
          if (isTopBarWindow) {
            void window.dockAPI?.openLauncherFromBar?.();
          } else {
            const launcher = getLauncher();
            void launcher?.open?.().then(() => {
              const ls = document.querySelector('#appSearch');
              if (ls && q) { ls.value = q; ls.dispatchEvent(new Event('input', { bubbles: true })); }
            });
          }
        }
      }
    });
    document.querySelector('#startMenuAllAppsBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts({ restoreWindow: false });
      if (isTopBarWindow) void window.dockAPI?.openLauncherFromBar?.();
      else void getLauncher()?.open?.();
    });
    document.querySelector('#startMenuNotifBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts();
      void window.dockAPI?.toggleNotificationsDrawer?.();
    });
    popoverEl?.addEventListener('click', (event) => {
      const appBtn = event.target.closest('[data-gsm-target]');
      if (appBtn) {
        const target = appBtn.dataset.gsmTarget;
        if (!target) return;
        const title = appBtn.getAttribute('title') || appBtn.textContent.trim();
        closeAllStatusFlyouts();
        if (!target.startsWith('shell:') && !target.startsWith('ms-settings:') && !target.endsWith('.exe')) {
          recordRecent({ id: `start-${Date.now()}`, name: title, target });
        }
        void window.dockAPI?.openTarget?.(target);
        return;
      }
      const powerBtn = event.target.closest('[data-gsm-power]');
      if (!powerBtn) return;
      const act = powerBtn.dataset.gsmPower;
      if (!act) return;
      const needsConfirm = act === 'restart' || act === 'shutdown';
      if (needsConfirm && confirmAction !== act) {
        resetPowerConfirm();
        confirmAction = act;
        powerBtn.classList.add('is-confirming');
        const span = document.createElement('span');
        span.className = 'gsm-confirm-txt';
        span.textContent = act === 'restart'
          ? (activeLocale() === 'en-US' ? 'Confirm' : '确认重启')
          : (activeLocale() === 'en-US' ? 'Confirm' : '确认关机');
        powerBtn.appendChild(span);
        confirmTimer = setTimeout(resetPowerConfirm, 4000);
        return;
      }
      resetPowerConfirm();
      closeAllStatusFlyouts();
      if (window.dockAPI?.runSystemAction) {
        void window.dockAPI.runSystemAction(act).then(res => {
          if (res?.message) showToast(res.message);
        });
      } else {
        showToast('仅在 Windows 安装版中支持系统电源操作');
      }
    });
    document.addEventListener('keydown', (event) => {
      const pop = getPopover();
      if (event.key === 'Escape' && pop && !pop.hidden) {
        event.preventDefault();
        closeAllStatusFlyouts();
      }
    });
    if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !isMirrorDock) {
      window.dockAPI?.onToggleStartMenu?.(() => {
        if (getSettings().glassStartMenu) void toggle();
      });
    }

    return { render, toggle, resetPowerConfirm };
  }

  return { createGlassStartMenuController };
});
