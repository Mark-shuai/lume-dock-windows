(function initLumeUpdaterUI(globalScope) {
  'use strict';

  function formatUpdateBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '';
    return `${(n / 1048576).toFixed(2)} MiB`;
  }

  function cleanNoteLineText(raw) {
    return String(raw || '')
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
      .replace(/\s+in\s+https?:\/\/github\.com\/[^\s]+/gi, '')
      .replace(/\s*https?:\/\/github\.com\/[^\s]+/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function parseReleaseNotes(raw, locale = 'zh-CN') {
    const text = String(raw || '').replace(/\r/g, '').trim();
    if (!text) return [];
    const rawSections = [];
    let current = { heading: '', blocks: [] };
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line || /^<!--[\s\S]*-->$/.test(line)) continue;
      if (/^\*\*Full Changelog\*\*/i.test(line)) continue;
      const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (headingMatch) {
        if (current.heading || current.blocks.length) rawSections.push(current);
        current = { heading: cleanNoteLineText(headingMatch[1]), blocks: [] };
        continue;
      }
      if (/^>\s*/.test(line)) {
        const cleaned = cleanNoteLineText(line.replace(/^>\s*/, ''));
        if (cleaned) current.blocks.push({ type: 'summary', text: cleaned });
        continue;
      }
      const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        const cleaned = cleanNoteLineText(bulletMatch[1]);
        if (cleaned) current.blocks.push({ type: 'bullet', text: cleaned });
        continue;
      }
      const cleaned = cleanNoteLineText(line);
      if (cleaned) current.blocks.push({ type: 'paragraph', text: cleaned });
    }
    if (current.heading || current.blocks.length) rawSections.push(current);

    const isZhHeading = (h) => /[\u4e00-\u9fff]/.test(h || '');
    const isEnHeading = (h) => Boolean(h) && !isZhHeading(h) && /highlights|what's new|changes|release/i.test(h);
    const hasZhSection = rawSections.some(s => isZhHeading(s.heading));
    const hasEnSection = rawSections.some(s => isEnHeading(s.heading));
    let selected = rawSections;
    if (hasZhSection && hasEnSection) {
      selected = locale === 'en-US'
        ? rawSections.filter(s => isEnHeading(s.heading))
        : rawSections.filter(s => isZhHeading(s.heading));
    }

    const out = [];
    for (const sec of selected) {
      if (sec.heading) out.push({ type: 'heading', text: sec.heading });
      for (const blk of sec.blocks) out.push(blk);
    }
    return out;
  }

  function appendFormattedInline(parent, text) {
    const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIdx = 0;
    let match;
    while ((match = tokenRe.exec(text)) !== null) {
      if (match.index > lastIdx) {
        parent.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }
      const tok = match[0];
      if (tok.startsWith('**') && tok.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = tok.slice(2, -2);
        parent.appendChild(strong);
      } else if (tok.startsWith('`') && tok.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = tok.slice(1, -1);
        parent.appendChild(code);
      }
      lastIdx = match.index + tok.length;
    }
    if (lastIdx < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
  }

  function renderReleaseNotes(container, raw, locale = 'zh-CN') {
    if (!container) return false;
    const blocks = parseReleaseNotes(raw, locale);
    container.replaceChildren();
    if (!blocks.length) {
      container.hidden = true;
      return false;
    }
    let activeList = null;
    for (const blk of blocks) {
      if (blk.type === 'bullet') {
        if (!activeList) {
          activeList = document.createElement('ul');
          activeList.className = 'update-notes-list';
          container.appendChild(activeList);
        }
        const li = document.createElement('li');
        appendFormattedInline(li, blk.text);
        activeList.appendChild(li);
        continue;
      }
      activeList = null;
      if (blk.type === 'heading') {
        const h = document.createElement('p');
        h.className = 'update-notes-title';
        h.textContent = blk.text;
        container.appendChild(h);
      } else if (blk.type === 'summary') {
        const s = document.createElement('p');
        s.className = 'update-notes-summary';
        appendFormattedInline(s, blk.text);
        container.appendChild(s);
      } else {
        const p = document.createElement('p');
        p.className = 'update-notes-para';
        appendFormattedInline(p, blk.text);
        container.appendChild(p);
      }
    }
    container.hidden = false;
    return true;
  }

  function createUpdaterUI(deps = {}) {
    const {
      getSettings,
      getUpdateCheckPending,
      setUpdateCheckPending,
      getUpdateInstalling,
      setUpdateInstalling,
      getPendingUpdateUrl,
      setPendingUpdateUrl,
      getPendingUpdateInfo,
      setPendingUpdateInfo,
      persistPreferences,
      tr,
      activeLocale,
      showToast,
    } = deps;

    const updateDialog = document.querySelector('#updateDialog');
    const updateVersionBadge = document.querySelector('#updateVersionBadge');
    const updateMetaInfo = document.querySelector('#updateMetaInfo');
    const updateNotes = document.querySelector('#updateNotes');
    const updateProgressWrap = document.querySelector('#updateProgressWrap');
    const updateProgressText = document.querySelector('#updateProgressText');
    const updateProgressPct = document.querySelector('#updateProgressPct');
    const updateProgressBar = document.querySelector('#updateProgressBar');
    const updateProgressFill = document.querySelector('#updateProgressFill');
    const updateError = document.querySelector('#updateError');
    const updateManualButton = document.querySelector('#updateManualButton');
    const updateCancelButton = document.querySelector('#updateCancelButton');
    const updateInstallButton = document.querySelector('#updateInstallButton');
    const closeUpdateDialogButton = document.querySelector('#closeUpdateDialog');

    let resetButtonTimer = null;

    function setUpdateProgressUI({ percent = 0, message = '' } = {}) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
      if (updateProgressWrap) updateProgressWrap.hidden = false;
      if (updateProgressFill) updateProgressFill.style.width = `${pct}%`;
      if (updateProgressPct) updateProgressPct.textContent = `${pct}%`;
      if (updateProgressBar) updateProgressBar.setAttribute('aria-valuenow', String(pct));
      if (updateProgressText && message) updateProgressText.textContent = message;
    }

    function syncUpdateMirrorControls() {
      const settings = getSettings();
      const mode = ['auto', 'mirror', 'direct', 'custom'].includes(settings.updateMirrorMode) ? settings.updateMirrorMode : 'auto';
      const custom = settings.updateCustomMirror || '';
      const sSel = document.querySelector('#settingsUpdateMirrorSelect');
      const sRow = document.querySelector('#settingsUpdateCustomMirrorRow');
      const sInp = document.querySelector('#settingsUpdateCustomMirrorInput');
      const dSel = document.querySelector('#updateMirrorSelect');
      const dInp = document.querySelector('#updateCustomMirrorInput');
      if (sSel) sSel.value = mode;
      if (sRow) sRow.hidden = mode !== 'custom';
      if (sInp && document.activeElement !== sInp) sInp.value = custom;
      if (dSel) dSel.value = mode;
      if (dInp) {
        dInp.hidden = mode !== 'custom';
        if (document.activeElement !== dInp) dInp.value = custom;
      }
    }

    function updateMirrorPreference(nextMode, nextCustom) {
      const settings = getSettings();
      if (typeof nextMode === 'string') {
        settings.updateMirrorMode = ['auto', 'mirror', 'direct', 'custom'].includes(nextMode) ? nextMode : 'auto';
      }
      if (typeof nextCustom === 'string') {
        const trimmed = nextCustom.trim();
        settings.updateCustomMirror = /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[^\s?#]*)?$/i.test(trimmed) ? trimmed : '';
      }
      syncUpdateMirrorControls();
      persistPreferences();
    }

    function openUpdateDialog(info) {
      if (!updateDialog || !info) return;
      if (updateVersionBadge) updateVersionBadge.textContent = `v${info.currentVersion} → v${info.latestVersion}`;
      const sourceBadge = document.querySelector('#updateSourceBadge');
      if (sourceBadge) {
        const srcText = typeof info.sourceLabel === 'string' ? info.sourceLabel.trim() : '';
        sourceBadge.textContent = srcText ? (activeLocale() === 'en-US' ? `Route: ${srcText}` : `通道：${srcText}`) : '';
        sourceBadge.hidden = !srcText;
      }
      syncUpdateMirrorControls();
      if (updateMetaInfo) {
        const sizeLabel = formatUpdateBytes(info.assetSize) || '—';
        updateMetaInfo.textContent = info.installKind === 'portable'
          ? tr('update.metaPortable', { size: sizeLabel })
          : tr('update.metaInstaller', { size: sizeLabel });
      }
      if (updateNotes) {
        const notesText = typeof info.releaseNotes === 'string' ? info.releaseNotes.trim() : '';
        renderReleaseNotes(updateNotes, notesText, activeLocale());
      }
      if (updateError) updateError.textContent = '';
      if (!getUpdateInstalling()) {
        if (updateProgressWrap) updateProgressWrap.hidden = true;
        if (updateProgressFill) updateProgressFill.style.width = '0%';
        if (updateProgressPct) updateProgressPct.textContent = '0%';
        if (updateInstallButton) {
          updateInstallButton.disabled = false;
          updateInstallButton.textContent = tr('update.installNow');
        }
        if (updateCancelButton) {
          updateCancelButton.disabled = false;
          updateCancelButton.textContent = tr('update.later');
        }
        if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = false;
      }
      if (updateManualButton) updateManualButton.hidden = !info.releaseUrl;
      if (!updateDialog.open) updateDialog.showModal();
    }

    async function startInAppUpdate() {
      const pendingUpdateInfo = getPendingUpdateInfo();
      if (getUpdateInstalling() || !pendingUpdateInfo || !globalScope.dockAPI?.installUpdate) return;
      const settings = getSettings();
      const dialogCustomInp = document.querySelector('#updateCustomMirrorInput');
      if (dialogCustomInp && settings.updateMirrorMode === 'custom') {
        updateMirrorPreference('custom', dialogCustomInp.value);
      }
      setUpdateInstalling(true);
      if (updateError) updateError.textContent = '';
      if (updateInstallButton) {
        updateInstallButton.disabled = true;
        updateInstallButton.textContent = tr('update.installing');
      }
      if (updateCancelButton) updateCancelButton.textContent = tr('update.cancelDownload');
      if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = true;
      setUpdateProgressUI({ percent: 0, message: '正在连接更新通道并获取 SHA-256 校验文件…' });
      try {
        const res = await globalScope.dockAPI.installUpdate({
          version: pendingUpdateInfo.latestVersion,
          installKind: pendingUpdateInfo.installKind,
          assetName: pendingUpdateInfo.assetName,
          assetUrl: pendingUpdateInfo.assetUrl,
          assetSize: pendingUpdateInfo.assetSize,
          checksumsUrl: pendingUpdateInfo.checksumsUrl,
          mirrorMode: settings.updateMirrorMode || 'auto',
          customMirror: settings.updateCustomMirror || null,
          preferMirror: Boolean(pendingUpdateInfo.usedMirror),
        });
        if (res?.ok && res?.restarting) {
          setUpdateProgressUI({ percent: 100, message: res.message || '校验通过，正在自动安装并重启…' });
          if (updateCancelButton) updateCancelButton.disabled = true;
          showToast(res.message || '正在更新并自动重启 Lume Dock…');
          return;
        }
        if (res?.canceled) {
          if (updateProgressWrap) updateProgressWrap.hidden = true;
          showToast('已取消更新');
        } else {
          if (updateError) updateError.textContent = res?.message || '自动更新失败，可切换更新通道重试或点击左下角浏览器手动下载';
        }
      } catch {
        if (updateError) updateError.textContent = '自动更新发生异常，可切换更新通道重试或点击左下角浏览器手动下载';
      } finally {
        if (!updateCancelButton?.disabled) {
          setUpdateInstalling(false);
          if (updateInstallButton) {
            updateInstallButton.disabled = false;
            updateInstallButton.textContent = tr('update.retry');
          }
          if (updateCancelButton) updateCancelButton.textContent = tr('update.later');
          if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = false;
        }
      }
    }

    function handleCancelOrCloseUpdate() {
      if (getUpdateInstalling()) {
        void globalScope.dockAPI?.cancelUpdate?.();
        return;
      }
      updateDialog?.close();
    }

    async function checkForUpdates() {
      const button = document.querySelector('#checkUpdateButton');
      const currentInfo = getPendingUpdateInfo();
      if (currentInfo?.canAutoUpdate && typeof globalScope.dockAPI?.installUpdate === 'function') {
        openUpdateDialog(currentInfo);
        return;
      }
      const currentUrl = getPendingUpdateUrl();
      if (currentUrl) {
        void globalScope.dockAPI?.openTarget?.(currentUrl);
        return;
      }
      if (getUpdateCheckPending()) return;
      if (!globalScope.dockAPI?.checkForUpdates) { showToast('请在 Lume Dock 应用中检查更新'); return; }
      setUpdateCheckPending(true);
      if (button) { button.disabled = true; button.textContent = '检查中…'; }
      try {
        const settings = getSettings();
        let timeoutId = null;
        const result = await Promise.race([
          globalScope.dockAPI.checkForUpdates({
            mirrorMode: settings.updateMirrorMode || 'auto',
            customMirror: settings.updateCustomMirror || '',
          }),
          new Promise(resolve => {
            timeoutId = setTimeout(() => resolve({ ok: false, message: '检查更新超时，建议在「设置 → 位置与行为」切为「国内镜像优先」后重试' }), 28000);
          }),
        ]).finally(() => { if (timeoutId !== null) clearTimeout(timeoutId); });
        const hasNew = Boolean(result?.hasUpdate || result?.updateAvailable);
        if (!result?.ok) {
          showToast(result?.message || '检查更新失败，请稍后重试');
          if (button) button.textContent = '检查更新';
        } else if (hasNew) {
          setPendingUpdateUrl(result.releaseUrl || '');
          if (result.canAutoUpdate && typeof globalScope.dockAPI?.installUpdate === 'function') {
            setPendingUpdateInfo(result);
            if (button) button.textContent = tr('update.buttonAvailable', { version: result.latestVersion });
            openUpdateDialog(result);
          } else {
            setPendingUpdateInfo(null);
            if (button) button.textContent = tr('update.buttonManual', { version: result.latestVersion });
            showToast(`发现新版本 v${result.latestVersion}（当前 v${result.currentVersion}），再点按钮打开下载页`);
          }
        } else {
          setPendingUpdateInfo(null);
          setPendingUpdateUrl('');
          if (button) {
            button.textContent = '已是最新';
            clearTimeout(resetButtonTimer);
            resetButtonTimer = setTimeout(() => {
              if (!getUpdateCheckPending() && !getPendingUpdateInfo() && !getPendingUpdateUrl() && button.textContent === '已是最新') {
                button.textContent = '检查更新';
              }
            }, 4000);
          }
          const via = result.sourceLabel ? ` · ${result.sourceLabel}` : '';
          showToast(`当前已是最新版本（v${result.currentVersion}${via}）`);
        }
      } catch {
        showToast('检查更新失败，请检查网络连接');
        if (button) button.textContent = '检查更新';
      } finally {
        setUpdateCheckPending(false);
        if (button) button.disabled = false;
      }
    }

    function bindEvents() {
      document.querySelector('#settingsUpdateMirrorSelect')?.addEventListener('change', (event) => {
        updateMirrorPreference(event.currentTarget.value);
      });
      document.querySelector('#settingsUpdateCustomMirrorInput')?.addEventListener('change', (event) => {
        const raw = event.currentTarget.value.trim();
        if (raw && !/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
          showToast('加速前缀需以 https:// 开头（例如 https://gh-proxy.com/）');
          return;
        }
        updateMirrorPreference(undefined, raw);
      });
      document.querySelector('#updateMirrorSelect')?.addEventListener('change', (event) => {
        updateMirrorPreference(event.currentTarget.value);
      });
      document.querySelector('#updateCustomMirrorInput')?.addEventListener('change', (event) => {
        const raw = event.currentTarget.value.trim();
        if (raw && !/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
          showToast('加速前缀需以 https:// 开头（例如 https://gh-proxy.com/）');
          return;
        }
        updateMirrorPreference(undefined, raw);
      });
      syncUpdateMirrorControls();
      globalScope.dockAPI?.onUpdateProgress?.((payload) => {
        if (!payload || typeof payload !== 'object') return;
        setUpdateProgressUI({ percent: payload.percent, message: payload.message });
      });
      updateInstallButton?.addEventListener('click', () => void startInAppUpdate());
      updateManualButton?.addEventListener('click', () => {
        const info = getPendingUpdateInfo();
        if (info?.releaseUrl) void globalScope.dockAPI?.openTarget?.(info.releaseUrl);
      });
      updateCancelButton?.addEventListener('click', handleCancelOrCloseUpdate);
      closeUpdateDialogButton?.addEventListener('click', handleCancelOrCloseUpdate);
      updateDialog?.addEventListener('cancel', (event) => {
        if (getUpdateInstalling()) {
          event.preventDefault();
          void globalScope.dockAPI?.cancelUpdate?.();
        }
      });
    }

    return {
      formatUpdateBytes,
      setUpdateProgressUI,
      syncUpdateMirrorControls,
      updateMirrorPreference,
      openUpdateDialog,
      startInAppUpdate,
      handleCancelOrCloseUpdate,
      checkForUpdates,
      bindEvents,
    };
  }

  const api = { formatUpdateBytes, parseReleaseNotes, renderReleaseNotes, createUpdaterUI };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeUpdaterUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
