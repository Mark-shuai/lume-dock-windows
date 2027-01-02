(function initWindhawkUi(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeWindhawkUi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  /**
   * Self-contained UI controller for the built-in Windows 11 Windhawk Styler
   * glass config generator, local detection, safe backup-sync, and export flow.
   */
  function createWindhawkUiController(deps = {}) {
    const getSettings = deps.getSettings || (() => ({}));
    const getSystemTheme = deps.getSystemTheme || (() => null);
    const activeLocale = deps.activeLocale || (() => 'zh-CN');
    const persistPreferences = deps.persistPreferences || (() => {});
    const showToast = deps.showToast || (() => {});
    const isTopBarWindow = Boolean(deps.isTopBarWindow);
    const isMirrorDock = Boolean(deps.isMirrorDock);

    let windhawkTarget = 'start';
    let windhawkFormat = 'yaml';
    let windhawkStatusCache = {
      supported: false,
      installed: false,
      startMenuModInstalled: false,
      notifCenterModInstalled: false,
      startMenuHasBackup: false,
      notifCenterHasBackup: false,
      isElevated: false,
      canWriteDirectly: false,
    };
    let windhawkPreviewTimer = null;
    let windhawkAutoSyncTimer = null;
    let lastWindhawkSyncedSig = '';

    async function ensureWindhawkStyler() {
      if (window.windhawkStyler?.buildWindhawkBundle) return true;
      if (typeof window.lumeLoadScript === 'function') {
        try { await window.lumeLoadScript('./windhawk-styler.js'); } catch {}
      }
      return Boolean(window.windhawkStyler?.buildWindhawkBundle);
    }

    function getActiveWindhawkBundle() {
      if (!window.windhawkStyler?.buildWindhawkBundle) return null;
      const settings = getSettings();
      const systemTheme = getSystemTheme();
      const resolvedDark = (settings.theme === 'system'
        ? !(systemTheme?.matches)
        : settings.theme !== 'light');
      return window.windhawkStyler.buildWindhawkBundle(settings, {
        isDark: resolvedDark,
        preset: settings.windhawkGlassPreset || 'follow-dock',
      });
    }

    function getActiveWindhawkTargetConfig(bundle = getActiveWindhawkBundle()) {
      if (!bundle) return null;
      return (windhawkTarget || 'start') === 'notif' ? bundle.notificationCenter : bundle.startMenu;
    }

    function renderWindhawkStatusUi() {
      const badge = document.querySelector('#windhawkStatusBadge');
      const restoreBtn = document.querySelector('#windhawkRestoreBtn');
      const isEn = activeLocale() === 'en-US';
      const s = windhawkStatusCache || {};
      if (badge) {
        if (!s.supported) {
          badge.dataset.state = 'idle';
          badge.textContent = isEn
            ? 'Copy / Export ready (Windows 11 Windhawk Styler format)'
            : '配置已就绪（可一键复制 YAML / 导出文件导入 Windhawk）';
        } else if (!s.installed) {
          badge.dataset.state = 'idle';
          badge.textContent = isEn
            ? 'Windhawk not detected locally — install Windhawk or copy YAML below'
            : '未检测到本机 Windhawk（可先安装 Windhawk，或直接复制下方配置）';
        } else {
          const startOk = s.startMenuModInstalled ? '✓' : '×';
          const notifOk = s.notifCenterModInstalled ? '✓' : '×';
          badge.dataset.state = (s.startMenuModInstalled && s.notifCenterModInstalled) ? 'ready' : 'partial';
          badge.textContent = isEn
            ? `Windhawk detected · Start Menu Mod ${startOk} · Notification Center Mod ${notifOk}${s.canWriteDirectly ? ' · Direct Sync Ready' : ' · Copy/Admin Sync'}`
            : `已检测到 Windhawk · 开始菜单 Mod ${startOk} · 通知中心 Mod ${notifOk}${s.canWriteDirectly ? ' · 支持一键直写' : ' · 复制粘贴或管理员直写'}`;
        }
      }
      if (restoreBtn) {
        const hasBackup = (windhawkTarget || 'start') === 'notif'
          ? Boolean(s.notifCenterHasBackup)
          : Boolean(s.startMenuHasBackup);
        restoreBtn.hidden = !hasBackup;
      }
    }

    function refreshPreview() {
      const previewEl = document.querySelector('#windhawkConfigPreview');
      const metaEl = document.querySelector('#windhawkPaletteMeta');
      if (!previewEl && !metaEl) return;
      const fold = document.querySelector('#windhawkFold');
      if (fold && !fold.open && !window.windhawkStyler?.buildWindhawkBundle) return;
      if (!window.windhawkStyler?.buildWindhawkBundle) {
        void ensureWindhawkStyler().then((ok) => { if (ok) refreshPreview(); });
        return;
      }
      const bundle = getActiveWindhawkBundle();
      const targetCfg = getActiveWindhawkTargetConfig(bundle);
      if (!bundle || !targetCfg) return;
      const p = targetCfg.profile;
      const isEn = activeLocale() === 'en-US';
      if (metaEl) {
        const themeTag = p.isDark ? (isEn ? 'Dark' : '深色') : (isEn ? 'Light' : '浅色');
        const ruleCount = targetCfg.config.controlStyles.length;
        metaEl.textContent = isEn
          ? `${themeTag} · Blur ${p.blur}px · Tint ${p.opacityPercent}% · Radius ${p.radius}px · Border ${p.borderWidth}px · ${ruleCount} Win11 XAML rules`
          : `${themeTag}皮肤 · 模糊 ${p.blur}px · 浓度 ${p.opacityPercent}% · 圆角 ${p.radius}px · 边框 ${p.borderWidth}px · 已覆盖 ${ruleCount} 项 Win11 原生组件`;
      }
      if (previewEl) {
        previewEl.textContent = (windhawkFormat || 'yaml') === 'json' ? targetCfg.json : targetCfg.yaml;
      }
      document.querySelectorAll('#windhawkTargetTabs [data-wh-target]').forEach(btn => {
        const active = btn.dataset.whTarget === (windhawkTarget || 'start');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('#windhawkFormatTabs [data-wh-format]').forEach(btn => {
        const active = btn.dataset.whFormat === (windhawkFormat || 'yaml');
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      renderWindhawkStatusUi();
    }

    async function detectLocalStatus({ silent = true } = {}) {
      if (!window.dockAPI?.detectWindhawkStatus) {
        renderWindhawkStatusUi();
        return windhawkStatusCache;
      }
      try {
        const res = await window.dockAPI.detectWindhawkStatus();
        if (res && typeof res === 'object') {
          windhawkStatusCache = { ...(windhawkStatusCache || {}), ...res };
        }
      } catch {}
      renderWindhawkStatusUi();
      if (!silent) {
        showToast(activeLocale() === 'en-US' ? 'Windhawk detection refreshed' : '已刷新本机 Windhawk 检测状态');
      }
      return windhawkStatusCache;
    }

    async function copyTextSafe(text) {
      if (!text) return false;
      try {
        if (window.dockAPI?.copyClipboardText) {
          await window.dockAPI.copyClipboardText(text);
          return true;
        }
      } catch {}
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch {
        return false;
      }
    }

    async function applyForTarget(which, { silent = false } = {}) {
      await ensureWindhawkStyler();
      const bundle = getActiveWindhawkBundle();
      if (!bundle) return { ok: false };
      const targetCfg = which === 'notif' ? bundle.notificationCenter : bundle.startMenu;
      if (!window.dockAPI?.applyWindhawkModSettings) {
        if (!silent) {
          await copyTextSafe(targetCfg.yaml);
          showToast(activeLocale() === 'en-US'
            ? 'Direct write requires Windows desktop app — YAML copied to clipboard'
            : '一键写入需在 Windows 桌面端运行，已自动复制 YAML 配置到剪贴板');
        }
        return { ok: false };
      }
      const res = await window.dockAPI.applyWindhawkModSettings(targetCfg.modId, targetCfg.entries).catch(() => null);
      await detectLocalStatus({ silent: true });
      if (res?.ok) {
        if (!silent) showToast(res.message || '已写入 Windhawk 配置并触发热重载');
        return res;
      }
      if (res?.needsElevation && !silent) {
        await copyTextSafe(targetCfg.yaml);
        showToast(activeLocale() === 'en-US'
          ? 'Writing Windhawk registry needs Admin — YAML copied to clipboard! Paste into Windhawk Textual Mode.'
          : '直接写入 Windhawk 需要管理员权限：已自动复制 YAML 配置，打开 Windhawk 文本模式粘贴保存即可！');
        return res;
      }
      if (!silent && res?.message) {
        showToast(res.message);
      }
      return res || { ok: false };
    }

    function scheduleRefreshAndSync() {
      clearTimeout(windhawkPreviewTimer);
      windhawkPreviewTimer = setTimeout(() => {
        refreshPreview();
      }, 45);
      const settings = getSettings();
      if (!settings.windhawkStartMenuSync && !settings.windhawkNotifCenterSync) return;
      if (isTopBarWindow || isMirrorDock) return;
      if (!windhawkStatusCache?.canWriteDirectly) return;
      clearTimeout(windhawkAutoSyncTimer);
      windhawkAutoSyncTimer = setTimeout(async () => {
        await ensureWindhawkStyler();
        const s = getSettings();
        const bundle = getActiveWindhawkBundle();
        if (!bundle) return;
        const sig = `${s.windhawkStartMenuSync ? '1' : '0'}|${s.windhawkNotifCenterSync ? '1' : '0'}|${bundle.startMenu.json.length}|${bundle.profile.tintHex}|${bundle.profile.blur}|${bundle.profile.radius}|${bundle.profile.borderWidth}|${bundle.profile.preset}|${bundle.profile.isDark}`;
        if (sig === lastWindhawkSyncedSig) return;
        lastWindhawkSyncedSig = sig;
        if (s.windhawkStartMenuSync && windhawkStatusCache.startMenuModInstalled) {
          await applyForTarget('start', { silent: true });
        }
        if (s.windhawkNotifCenterSync && windhawkStatusCache.notifCenterModInstalled) {
          await applyForTarget('notif', { silent: true });
        }
      }, 550);
    }

    // Bind UI controls
    document.querySelector('#windhawkRefreshBtn')?.addEventListener('click', () => {
      void detectLocalStatus({ silent: false });
    });
    document.querySelector('#windhawkDownloadBtn')?.addEventListener('click', () => {
      void window.dockAPI?.openTarget?.(window.windhawkStyler?.WINDHAWK_HOME_URL || 'https://windhawk.net/');
    });
    document.querySelector('#windhawkStartModBtn')?.addEventListener('click', () => {
      const url = window.windhawkStyler?.MOD_URLS?.[window.windhawkStyler.START_MENU_MOD_ID] || 'https://windhawk.net/mods/windows-11-start-menu-styler';
      void window.dockAPI?.openTarget?.(url);
    });
    document.querySelector('#windhawkNotifModBtn')?.addEventListener('click', () => {
      const url = window.windhawkStyler?.MOD_URLS?.[window.windhawkStyler.NOTIF_CENTER_MOD_ID] || 'https://windhawk.net/mods/windows-11-notification-center-styler';
      void window.dockAPI?.openTarget?.(url);
    });
    document.querySelector('#windhawkTargetTabs')?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-wh-target]');
      if (!btn) return;
      windhawkTarget = btn.dataset.whTarget === 'notif' ? 'notif' : 'start';
      refreshPreview();
    });
    document.querySelector('#windhawkFormatTabs')?.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-wh-format]');
      if (!btn) return;
      windhawkFormat = btn.dataset.whFormat === 'json' ? 'json' : 'yaml';
      refreshPreview();
    });
    document.querySelector('#windhawkGlassPresetSelect')?.addEventListener('change', (event) => {
      const settings = getSettings();
      const val = event.currentTarget.value;
      settings.windhawkGlassPreset = ['follow-dock', 'liquid-glass', 'translucent', 'frosted-acrylic'].includes(val) ? val : 'follow-dock';
      persistPreferences();
      refreshPreview();
      scheduleRefreshAndSync();
    });
    document.querySelector('#windhawkStartMenuSyncToggle')?.addEventListener('change', async (event) => {
      const settings = getSettings();
      settings.windhawkStartMenuSync = event.currentTarget.checked;
      persistPreferences();
      if (settings.windhawkStartMenuSync) {
        windhawkTarget = 'start';
        refreshPreview();
        await applyForTarget('start', { silent: false });
      } else if (windhawkStatusCache.startMenuHasBackup && window.dockAPI?.restoreWindhawkModSettings) {
        const res = await window.dockAPI.restoreWindhawkModSettings(window.windhawkStyler.START_MENU_MOD_ID).catch(() => null);
        await detectLocalStatus({ silent: true });
        showToast(res?.message || '已关闭原生开始菜单同步');
      } else {
        showToast(activeLocale() === 'en-US' ? 'Start Menu Windhawk sync disabled' : '已关闭原生开始菜单 Windhawk 同步');
      }
    });
    document.querySelector('#windhawkNotifCenterSyncToggle')?.addEventListener('change', async (event) => {
      const settings = getSettings();
      settings.windhawkNotifCenterSync = event.currentTarget.checked;
      persistPreferences();
      if (settings.windhawkNotifCenterSync) {
        windhawkTarget = 'notif';
        refreshPreview();
        await applyForTarget('notif', { silent: false });
      } else if (windhawkStatusCache.notifCenterHasBackup && window.dockAPI?.restoreWindhawkModSettings) {
        const res = await window.dockAPI.restoreWindhawkModSettings(window.windhawkStyler.NOTIF_CENTER_MOD_ID).catch(() => null);
        await detectLocalStatus({ silent: true });
        showToast(res?.message || '已关闭原生通知中心同步');
      } else {
        showToast(activeLocale() === 'en-US' ? 'Notification Center Windhawk sync disabled' : '已关闭原生通知中心 Windhawk 同步');
      }
    });
    document.querySelector('#windhawkCopyBtn')?.addEventListener('click', async () => {
      await ensureWindhawkStyler();
      const targetCfg = getActiveWindhawkTargetConfig();
      if (!targetCfg) return;
      const text = windhawkFormat === 'json' ? targetCfg.json : targetCfg.yaml;
      const ok = await copyTextSafe(text);
      const modLabel = windhawkTarget === 'notif'
        ? (activeLocale() === 'en-US' ? 'Notification Center' : '通知与日历中心')
        : (activeLocale() === 'en-US' ? 'Start Menu' : '开始菜单');
      showToast(ok
        ? (activeLocale() === 'en-US'
            ? `Copied ${modLabel} ${windhawkFormat.toUpperCase()} config — paste into Windhawk Textual Mode`
            : `已复制「${modLabel}」${windhawkFormat.toUpperCase()} 配置，打开 Windhawk 文本模式粘贴保存即可`)
        : '复制失败，请手动选中预览框文本复制');
    });
    document.querySelector('#windhawkApplyBtn')?.addEventListener('click', async () => {
      await applyForTarget(windhawkTarget, { silent: false });
    });
    document.querySelector('#windhawkExportBtn')?.addEventListener('click', async () => {
      await ensureWindhawkStyler();
      const targetCfg = getActiveWindhawkTargetConfig();
      if (!targetCfg) return;
      const ext = windhawkFormat === 'json' ? 'json' : 'yaml';
      const base = windhawkTarget === 'notif' ? 'lume-win11-notification-center-styler' : 'lume-win11-start-menu-styler';
      const filename = `${base}.${ext}`;
      const content = windhawkFormat === 'json' ? targetCfg.json : targetCfg.yaml;
      if (window.dockAPI?.exportWindhawkConfig) {
        const res = await window.dockAPI.exportWindhawkConfig(filename, content).catch(() => null);
        if (res?.ok) {
          showToast(activeLocale() === 'en-US' ? `Exported ${filename}` : `已导出 Windhawk 配置文件：${filename}`);
          return;
        }
        if (res?.canceled) return;
        if (res?.message) { showToast(res.message); return; }
      }
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(activeLocale() === 'en-US' ? `Exported ${filename}` : `已导出 Windhawk 配置文件：${filename}`);
    });
    document.querySelector('#windhawkRestoreBtn')?.addEventListener('click', async () => {
      if (!window.dockAPI?.restoreWindhawkModSettings) return;
      await ensureWindhawkStyler();
      const modId = windhawkTarget === 'notif'
        ? (window.windhawkStyler?.NOTIF_CENTER_MOD_ID || 'windows-11-notification-center-styler')
        : (window.windhawkStyler?.START_MENU_MOD_ID || 'windows-11-start-menu-styler');
      const res = await window.dockAPI.restoreWindhawkModSettings(modId).catch(() => null);
      await detectLocalStatus({ silent: true });
      showToast(res?.message || '已恢复 Windhawk 原始配置');
    });

    const whFold = document.querySelector('#windhawkFold');
    whFold?.addEventListener('toggle', () => {
      if (whFold.open) {
        void ensureWindhawkStyler().then(() => {
          refreshPreview();
          void detectLocalStatus({ silent: true });
        });
      }
    });
    if (document.querySelector('#windhawkConfigPreview') && (!whFold || whFold.open)) {
      void ensureWindhawkStyler().then(() => {
        refreshPreview();
        setTimeout(() => void detectLocalStatus({ silent: true }), 180);
      });
    }

    return {
      refreshPreview,
      scheduleRefreshAndSync,
      detectLocalStatus,
      copyTextSafe,
    };
  }

  return { createWindhawkUiController };
});
