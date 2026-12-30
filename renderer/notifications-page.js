(() => {
  const SETTINGS_KEY = 'lume-dock-settings-v1';
  const drawerEl = document.getElementById('notifDrawer');
  const toastStackEl = document.getElementById('notifToastStack');
  const historyListEl = document.getElementById('notifHistoryList');
  const countBadgeEl = document.getElementById('notifCountBadge');
  const clearAllBtn = document.getElementById('notifClearAllBtn');
  const permCardEl = document.getElementById('notifPermCard');
  const permTextEl = document.getElementById('notifPermText');
  const emptyEl = document.getElementById('notifEmpty');

  let settings = {};
  let drawerOpen = false;
  let accessStatus = 'unspecified';
  let historyItems = [];
  let activeToasts = [];
  const seenIds = new Set();
  let initializedSeed = false;
  let pollTimer = null;
  let hitRectRaf = null;

  function readSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch { return {}; }
  }

  function isEnglish() {
    if (settings.language === 'en-US') return true;
    if (settings.language === 'system') return /^en/i.test(navigator.language || '');
    return false;
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRelativeTime(tsMs) {
    if (!tsMs) return isEnglish() ? 'Now' : '刚刚';
    const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
    if (diffSec < 45) return isEnglish() ? 'Now' : '刚刚';
    if (diffSec < 3600) {
      const m = Math.floor(diffSec / 60);
      return isEnglish() ? `${m}m ago` : `${m} 分钟前`;
    }
    const h = Math.floor(diffSec / 3600);
    return isEnglish() ? `${h}h ago` : `${h} 小时前`;
  }

  function applyThemeFromDock() {
    const pref = settings.theme || 'dark';
    const isLight = pref === 'light' || (pref === 'system' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
    const root = document.documentElement;
    root.dataset.theme = isLight ? 'light' : 'dark';
    root.dataset.glassStyle = ['classic', 'acrylic', 'liquid'].includes(settings.glassStyle) ? settings.glassStyle : 'classic';
    root.dataset.glassTexture = settings.glassTexture || 'none';
    const r = root.style;
    if (settings.accentColor) r.setProperty('--accent', settings.accentColor);
    if (Number.isFinite(Number(settings.glassRadius))) r.setProperty('--glass-radius', `${Number(settings.glassRadius)}px`);
    if (Number.isFinite(Number(settings.glassOpacity))) r.setProperty('--glass-opacity', (Number(settings.glassOpacity) / 100).toFixed(2));
    if (Number.isFinite(Number(settings.glassBlur))) r.setProperty('--glass-blur', `${Number(settings.glassBlur)}px`);
    if (Number.isFinite(Number(settings.glassHighlight))) r.setProperty('--glass-highlight', (Number(settings.glassHighlight) / 100).toFixed(2));
    if (Number.isFinite(Number(settings.glassShadow))) r.setProperty('--glass-shadow', (Number(settings.glassShadow) / 100).toFixed(2));
    if (Number.isFinite(Number(settings.dockBorderWidth))) r.setProperty('--dock-border-width', `${Number(settings.dockBorderWidth)}px`);
    if (settings.dockBorderColor && settings.dockBorderColor !== 'auto') {
      r.setProperty('--dock-border-color', settings.dockBorderColor === 'accent' ? (settings.accentColor || '#0A84FF') : settings.dockBorderColor);
    } else {
      r.removeProperty('--dock-border-color');
    }
    if (settings.dockGradStart) r.setProperty('--dock-grad-start', settings.dockGradStart);
    if (settings.dockGradEnd) r.setProperty('--dock-grad-end', settings.dockGradEnd);
    if (Number.isFinite(Number(settings.dockGradAngle))) r.setProperty('--dock-grad-angle', `${Number(settings.dockGradAngle)}deg`);
    syncCopy();
  }

  function syncCopy() {
    const en = isEnglish();
    const h = document.getElementById('notifDrawerHeading');
    if (h) h.textContent = en ? 'Notifications' : '通知中心';
    const testBtn = document.getElementById('notifTestBtn');
    if (testBtn) testBtn.textContent = en ? 'Test' : '测试';
    if (clearAllBtn) clearAllBtn.textContent = en ? 'Clear' : '清空';
    const grantBtn = document.getElementById('notifGrantBtn');
    if (grantBtn) grantBtn.textContent = en ? 'Allow Access' : '请求授权';
    const privBtn = document.getElementById('notifPrivacyBtn');
    if (privBtn) privBtn.textContent = en ? 'Privacy Settings' : '系统隐私设置';
    const emptyTitle = document.getElementById('notifEmptyTitle');
    if (emptyTitle) emptyTitle.textContent = en ? 'No notifications' : '暂无系统通知';
    const emptyCopy = document.getElementById('notifEmptyCopy');
    if (emptyCopy) emptyCopy.textContent = en ? 'New alerts appear here matching your active Dock glass theme.' : '新消息到达时会以当前 Dock 玻璃皮肤轻柔弹出';
    if (permTextEl) {
      permTextEl.textContent = en
        ? 'Grant Windows notification access to mirror live alerts in your Dock glass theme.'
        : '需要授权读取 Windows 系统通知后才能以当前 Dock 玻璃皮肤弹出实时通知。';
    }
  }

  function scheduleHitRects() {
    if (hitRectRaf !== null) return;
    hitRectRaf = requestAnimationFrame(() => {
      hitRectRaf = null;
      if (!window.dockAPI?.setNotificationsHitRects) return;
      const scale = window.devicePixelRatio || 1;
      const rects = [];
      const addEl = (el) => {
        if (!el || el.hidden) return;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        const x = Math.max(0, Math.floor(r.left * scale));
        const y = Math.max(0, Math.floor(r.top * scale));
        const width = Math.max(0, Math.ceil(r.right * scale) - x);
        const height = Math.max(0, Math.ceil(r.bottom * scale) - y);
        if (width > 0 && height > 0) rects.push({ x, y, width, height });
      };
      if (drawerOpen) addEl(drawerEl);
      for (const card of toastStackEl.querySelectorAll('.notif-toast-card')) addEl(card);
      void window.dockAPI.setNotificationsHitRects(rects);
    });
  }

  function dismissToast(id, alsoSystem = false) {
    const idx = activeToasts.findIndex(t => t.item.id === id);
    if (idx !== -1) {
      const entry = activeToasts[idx];
      clearTimeout(entry.timer);
      activeToasts.splice(idx, 1);
      renderToasts();
    }
    if (alsoSystem) {
      historyItems = historyItems.filter(it => it.id !== id);
      renderDrawer();
      if (!Number.isNaN(Number(id)) && id > 0) {
        void window.dockAPI?.dismissSystemNotification?.(id);
      }
    }
  }

  function pushToast(item) {
    if (settings.presentationMode) return;
    if (activeToasts.some(t => t.item.id === item.id)) return;
    const entry = {
      item,
      paused: false,
      timer: setTimeout(() => {
        if (!entry.paused) dismissToast(item.id, false);
      }, 5500),
    };
    activeToasts.unshift(entry);
    while (activeToasts.length > 4) {
      const dropped = activeToasts.pop();
      clearTimeout(dropped.timer);
    }
    renderToasts();
  }

  function renderToasts() {
    if (settings.presentationMode || drawerOpen) {
      toastStackEl.innerHTML = '';
      scheduleHitRects();
      return;
    }
    toastStackEl.innerHTML = activeToasts.map(({ item }) => {
      const avatar = (item.appName || 'L').slice(0, 1).toUpperCase();
      return `<article class="notif-toast-card" data-toast-id="${item.id}" role="status">
        <div class="notif-card-top">
          <div class="notif-app-meta">
            <span class="notif-app-avatar">${escapeHtml(avatar)}</span>
            <span class="notif-app-name">${escapeHtml(item.appName || 'Windows')}</span>
          </div>
          <div class="notif-meta-right">
            <span class="notif-time">${escapeHtml(formatRelativeTime(item.createdMs))}</span>
            <button class="notif-close-btn" type="button" data-dismiss-toast="${item.id}" aria-label="关闭通知">×</button>
          </div>
        </div>
        <div class="notif-title">${escapeHtml(item.title || item.appName || 'Notification')}</div>
        ${item.body ? `<div class="notif-body">${escapeHtml(item.body)}</div>` : ''}
      </article>`;
    }).join('');
    toastStackEl.querySelectorAll('.notif-toast-card').forEach((card) => {
      const id = Number(card.dataset.toastId);
      const entry = activeToasts.find(t => t.item.id === id);
      if (!entry) return;
      card.addEventListener('mouseenter', () => {
        entry.paused = true;
        clearTimeout(entry.timer);
      });
      card.addEventListener('mouseleave', () => {
        entry.paused = false;
        clearTimeout(entry.timer);
        entry.timer = setTimeout(() => dismissToast(id, false), 2200);
      });
    });
    scheduleHitRects();
  }

  function renderDrawer() {
    if (drawerEl) drawerEl.hidden = !drawerOpen;
    if (!drawerOpen) {
      renderToasts();
      scheduleHitRects();
      return;
    }
    toastStackEl.innerHTML = '';
    const needPerm = accessStatus !== 'allowed' && accessStatus !== 'unsupported';
    if (permCardEl) permCardEl.hidden = !needPerm;
    if (countBadgeEl) {
      countBadgeEl.textContent = String(historyItems.length);
      countBadgeEl.hidden = historyItems.length === 0;
    }
    if (clearAllBtn) clearAllBtn.hidden = historyItems.length === 0;
    if (emptyEl) emptyEl.hidden = historyItems.length > 0;
    historyListEl.innerHTML = historyItems.map((item) => {
      const avatar = (item.appName || 'W').slice(0, 1).toUpperCase();
      return `<div class="notif-list-item" role="listitem" data-notif-id="${item.id}">
        <div class="notif-card-top">
          <div class="notif-app-meta">
            <span class="notif-app-avatar">${escapeHtml(avatar)}</span>
            <span class="notif-app-name">${escapeHtml(item.appName || 'Windows')}</span>
          </div>
          <div class="notif-meta-right">
            <span class="notif-time">${escapeHtml(formatRelativeTime(item.createdMs))}</span>
            <button class="notif-close-btn" type="button" data-dismiss-history="${item.id}" aria-label="清除通知">×</button>
          </div>
        </div>
        <div class="notif-title">${escapeHtml(item.title || '')}</div>
        ${item.body ? `<div class="notif-body">${escapeHtml(item.body)}</div>` : ''}
      </div>`;
    }).join('');
    scheduleHitRects();
  }

  let lastPushSyncAt = 0;

  function applyNotificationPayload(res) {
    if (!res) return;
    accessStatus = String(res.access || 'unspecified');
    const incoming = Array.isArray(res.items) ? res.items : [];
    if (!initializedSeed) {
      initializedSeed = true;
      for (const it of incoming) seenIds.add(it.id);
    } else {
      for (const it of incoming) {
        if (!seenIds.has(it.id)) {
          seenIds.add(it.id);
          pushToast(it);
        }
      }
    }
    // Keep local test notifications merged until cleared
    const localTests = historyItems.filter(it => it.isTest);
    historyItems = [...localTests, ...incoming].slice(0, 24);
    if (drawerOpen) renderDrawer();
  }

  async function pollSystemNotifications({ force = false } = {}) {
    if (document.hidden || !window.dockAPI?.listSystemNotifications) return;
    if (!force && lastPushSyncAt > 0 && (Date.now() - lastPushSyncAt) < 10000) return;
    try {
      const res = await window.dockAPI.listSystemNotifications();
      applyNotificationPayload(res);
    } catch {}
  }

  toastStackEl.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-dismiss-toast]');
    if (!btn) return;
    dismissToast(Number(btn.dataset.dismissToast), true);
  });

  historyListEl.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-dismiss-history]');
    if (!btn) return;
    dismissToast(Number(btn.dataset.dismissHistory), true);
  });

  document.getElementById('notifDrawerCloseBtn')?.addEventListener('click', () => {
    drawerOpen = false;
    renderDrawer();
  });

  clearAllBtn?.addEventListener('click', () => {
    historyItems = [];
    for (const t of activeToasts) clearTimeout(t.timer);
    activeToasts = [];
    renderDrawer();
    void window.dockAPI?.clearSystemNotifications?.();
  });

  document.getElementById('notifTestBtn')?.addEventListener('click', () => {
    const en = isEnglish();
    const item = {
      id: Date.now() % 2000000000,
      appName: 'Lume Dock',
      title: en ? 'Glass Notification Preview' : '玻璃质感通知预览',
      body: en ? 'Inherits your active Dock theme, blur, opacity, and accent.' : '已实时沿用当前程序坞的深浅色、毛玻璃与液态光影皮肤。',
      createdMs: Date.now(),
      isTest: true,
    };
    historyItems.unshift(item);
    if (drawerOpen) {
      drawerOpen = false;
      renderDrawer();
    }
    pushToast(item);
  });

  document.getElementById('notifGrantBtn')?.addEventListener('click', async () => {
    const res = await window.dockAPI?.requestNotificationAccess?.();
    if (res?.status) accessStatus = res.status;
    await pollSystemNotifications();
    renderDrawer();
  });

  document.getElementById('notifPrivacyBtn')?.addEventListener('click', () => {
    void window.dockAPI?.openTarget?.('ms-settings:privacy-notifications');
  });

  window.dockAPI?.onTestGlassNotification?.((payload) => {
    const item = {
      id: Number(payload?.id) || (Date.now() % 2000000000),
      appName: String(payload?.appName || 'Lume Dock'),
      title: String(payload?.title || (isEnglish() ? 'Glass Notification Preview' : '玻璃质感通知预览')),
      body: String(payload?.body || ''),
      createdMs: Number(payload?.createdMs) || Date.now(),
      isTest: true,
    };
    historyItems = [item, ...historyItems.filter(it => it.id !== item.id)].slice(0, 24);
    if (drawerOpen) renderDrawer();
    else pushToast(item);
  });

  window.dockAPI?.onToggleNotificationsDrawer?.(() => {
    drawerOpen = !drawerOpen;
    if (drawerOpen) void pollSystemNotifications();
    renderDrawer();
  });

  window.dockAPI?.onSharedStateSync?.((payload) => {
    if (payload?.settingsJson) {
      try {
        settings = JSON.parse(payload.settingsJson);
      } catch {
        settings = readSettings();
      }
    } else {
      settings = readSettings();
    }
    applyThemeFromDock();
    if (settings.presentationMode) {
      drawerOpen = false;
      renderDrawer();
    }
  });

  window.addEventListener('storage', (event) => {
    if (event.key === SETTINGS_KEY) {
      settings = readSettings();
      applyThemeFromDock();
    }
  });

  window.addEventListener('resize', scheduleHitRects);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawerOpen) {
      drawerOpen = false;
      renderDrawer();
    }
  });

  window.dockAPI?.onNotificationsSync?.((res) => {
    lastPushSyncAt = Date.now();
    applyNotificationPayload(res);
  });

  settings = readSettings();
  applyThemeFromDock();
  scheduleHitRects();
  void pollSystemNotifications({ force: true });
  // Fallback poll only fires if backend single-producer push is inactive (e.g. non-Tauri preview)
  pollTimer = setInterval(() => void pollSystemNotifications({ force: false }), 15000);
})();
