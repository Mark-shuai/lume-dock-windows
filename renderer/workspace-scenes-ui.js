(function initLumeWorkspaceScenesUI(globalScope) {
  'use strict';

  function createWorkspaceScenesUI(deps) {
    const {
      WINDOW_SNAPSHOTS_KEY,
      readJSON,
      getItems,
      flattenPinnedApps,
      activeLocale,
      showToast,
      closeAllStatusFlyouts,
    } = deps || {};

    function readWindowSnapshots() {
      const raw = readJSON(WINDOW_SNAPSHOTS_KEY, []);
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((s) => s && typeof s === 'object' && typeof s.id === 'string')
        .map((s) => {
          const entries = Array.isArray(s.entries) ? s.entries : (Array.isArray(s.windows) ? s.windows : []);
          return entries.length ? { id: s.id, name: String(s.name || '布局快照'), savedAt: Number(s.savedAt) || 0, entries } : null;
        })
        .filter(Boolean)
        .slice(0, 8);
    }

    function saveWindowSnapshots(list) {
      const clean = Array.isArray(list) ? list.slice(0, 8) : [];
      try { localStorage.setItem(WINDOW_SNAPSHOTS_KEY, JSON.stringify(clean)); } catch {}
      renderWindowSnapshots();
    }

    async function applyWorkspaceLayoutById(layoutId) {
      if (!layoutId || !globalScope.dockAPI?.applyWorkspaceLayout) {
        showToast('工作区自动排版仅在桌面客户端可用');
        return;
      }
      const res = await globalScope.dockAPI.applyWorkspaceLayout(layoutId).catch(() => null);
      if (res?.message) showToast(res.message);
      else showToast(res?.ok ? '已应用工作区窗口排版' : '当前没有可排布的桌面窗口');
    }

    async function captureAndSaveWindowSnapshot() {
      if (!globalScope.dockAPI?.captureWindowSnapshot) { showToast('窗口布局快照仅在桌面客户端可用'); return null; }
      const windows = await globalScope.dockAPI.captureWindowSnapshot().catch(() => []);
      if (!Array.isArray(windows) || !windows.length) {
        showToast('未检测到可保存的常规桌面窗口');
        return null;
      }
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const sampleApps = [...new Set(windows.map((w) => w.appName).filter(Boolean))].slice(0, 2).join(' + ');
      const snap = {
        id: `ws-${Date.now().toString(36)}`,
        name: sampleApps ? `${sampleApps} (${hhmm})` : `桌面布局 ${hhmm}`,
        savedAt: Date.now(),
        entries: windows.slice(0, 24),
      };
      const next = [snap, ...readWindowSnapshots()].slice(0, 8);
      saveWindowSnapshots(next);
      showToast(`已保存窗口布局快照「${snap.name}」（共 ${snap.entries.length} 个窗口）`);
      return snap;
    }

    async function restoreWindowSnapshotById(id) {
      const target = readWindowSnapshots().find((s) => s.id === id);
      if (!target || !globalScope.dockAPI?.restoreWindowSnapshot) { showToast('未找到该布局快照'); return; }
      const res = await globalScope.dockAPI.restoreWindowSnapshot(target.entries).catch(() => null);
      showToast(res?.message || `已尝试恢复「${target.name}」窗口位置`);
    }

    function renderWindowSnapshots() {
      const listEl = document.querySelector('#windowSnapshotsList');
      const emptyEl = document.querySelector('#windowSnapshotsEmpty');
      if (!listEl) return;
      const snaps = readWindowSnapshots();
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = snaps.length > 0;
      for (const snap of snaps) {
        const row = document.createElement('div');
        row.className = 'ws-snapshot-row';
        row.setAttribute('role', 'listitem');
        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = snap.name;
        const isEn = activeLocale() === 'en-US';
        const meta = document.createElement('small');
        meta.textContent = isEn
          ? `${snap.entries.length} window${snap.entries.length > 1 ? 's' : ''} · ${snap.entries.slice(0, 3).map((w) => w.appName).filter(Boolean).join(' / ')}`
          : `${snap.entries.length} 个窗口 · ${snap.entries.slice(0, 3).map((w) => w.appName).filter(Boolean).join(' / ')}`;
        info.append(title, meta);
        const acts = document.createElement('div');
        acts.className = 'ws-snapshot-acts';
        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.className = 'text-button primary-link';
        restoreBtn.textContent = isEn ? 'Restore' : '恢复';
        restoreBtn.addEventListener('click', () => void restoreWindowSnapshotById(snap.id));
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'text-button';
        delBtn.textContent = isEn ? 'Delete' : '删除';
        delBtn.addEventListener('click', () => {
          saveWindowSnapshots(readWindowSnapshots().filter((s) => s.id !== snap.id));
          showToast('已删除该窗口布局快照');
        });
        acts.append(restoreBtn, delBtn);
        row.append(info, acts);
        listEl.appendChild(row);
      }
    }

    document.querySelectorAll('[data-ws-layout]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const layoutId = btn.dataset.wsLayout;
        if (btn.closest('.status-flyout')) closeAllStatusFlyouts?.();
        void applyWorkspaceLayoutById(layoutId);
      });
    });
    document.querySelector('#captureSnapshotBtn')?.addEventListener('click', () => void captureAndSaveWindowSnapshot());
    document.querySelector('#tbSaveSnapBtn')?.addEventListener('click', () => {
      closeAllStatusFlyouts?.();
      void captureAndSaveWindowSnapshot();
    });
    renderWindowSnapshots();

    let scenePickedTargets = [];
    function renderWorkspaceScenePicker() {
      const picker = document.querySelector('#wsSceneTargetPicker');
      if (!picker) return;
      const pinned = flattenPinnedApps(getItems()).filter((app) => app && app.target);
      picker.replaceChildren();
      if (!pinned.length) {
        const empty = document.createElement('small');
        empty.className = 'ws-scene-pick-hint';
        empty.textContent = activeLocale() === 'en-US' ? 'Pin apps to Dock first to add them to a scene.' : '请先在程序坞固定常用应用后再创建场景。';
        picker.appendChild(empty);
        return;
      }
      for (const app of pinned) {
        const idx = scenePickedTargets.indexOf(app.target);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `ws-scene-chip${idx >= 0 ? ' is-selected' : ''}`;
        chip.dataset.sceneTarget = app.target;
        chip.setAttribute('aria-pressed', String(idx >= 0));
        if (idx >= 0) {
          const badge = document.createElement('span');
          badge.className = 'ws-scene-chip-idx';
          badge.textContent = String(idx + 1);
          chip.appendChild(badge);
        }
        const label = document.createElement('span');
        label.textContent = app.name || app.target;
        chip.appendChild(label);
        chip.addEventListener('click', () => {
          const cur = scenePickedTargets.indexOf(app.target);
          if (cur >= 0) {
            scenePickedTargets.splice(cur, 1);
          } else {
            if (scenePickedTargets.length >= 4) {
              showToast(activeLocale() === 'en-US' ? 'Select up to 4 apps per scene' : '每个场景最多绑定 4 个应用');
              return;
            }
            scenePickedTargets.push(app.target);
          }
          renderWorkspaceScenePicker();
        });
        picker.appendChild(chip);
      }
    }

    async function runWorkspaceSceneById(id) {
      if (!globalScope.lumeWorkspaceScenes) return;
      const scene = globalScope.lumeWorkspaceScenes.listScenes().find((s) => s.id === id);
      if (!scene) { showToast('未找到该工作区场景'); return; }
      if (!globalScope.dockAPI?.runWorkspaceScene) {
        showToast(`场景「${scene.name}」仅在桌面客户端可用`);
        return;
      }
      const res = await globalScope.dockAPI.runWorkspaceScene(scene.targets, scene.layoutId, scene.ratio).catch(() => null);
      showToast(res?.message || `已启动工作区场景「${scene.name}」`);
    }

    function renderWorkspaceScenes() {
      const listEl = document.querySelector('#workspaceScenesList');
      const emptyEl = document.querySelector('#workspaceScenesEmpty');
      if (!listEl || !globalScope.lumeWorkspaceScenes) return;
      const scenes = globalScope.lumeWorkspaceScenes.listScenes();
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = scenes.length > 0;
      const isEn = activeLocale() === 'en-US';
      const pinnedByTarget = new Map(flattenPinnedApps(getItems()).map((a) => [a.target, a.name]));
      for (const scene of scenes) {
        const row = document.createElement('div');
        row.className = 'ws-scene-row';
        row.setAttribute('role', 'listitem');
        const info = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = scene.name;
        const names = scene.targets.map((t) => pinnedByTarget.get(t) || t.split(/[\\/]/).pop() || t).slice(0, 4).join(' + ');
        const ratioNote = (scene.layoutId === 'code-browse' || scene.layoutId === 'stack-2') ? ` ${scene.ratio}%` : '';
        const meta = document.createElement('small');
        meta.textContent = `${globalScope.lumeWorkspaceScenes.layoutLabel(scene.layoutId, isEn)}${ratioNote} · ${names}`;
        info.append(title, meta);
        const acts = document.createElement('div');
        acts.className = 'ws-scene-acts';
        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'text-button primary-link';
        runBtn.textContent = isEn ? 'Launch' : '一键启动';
        runBtn.addEventListener('click', () => void runWorkspaceSceneById(scene.id));
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'text-button';
        delBtn.textContent = isEn ? 'Delete' : '删除';
        delBtn.addEventListener('click', () => {
          globalScope.lumeWorkspaceScenes.removeScene(scene.id);
          renderWorkspaceScenes();
          showToast(`已删除工作区场景「${scene.name}」`);
        });
        acts.append(runBtn, delBtn);
        row.append(info, acts);
        listEl.appendChild(row);
      }
    }

    (() => {
      const form = document.querySelector('#workspaceSceneForm');
      const toggleBtn = document.querySelector('#toggleSceneComposerBtn');
      const cancelBtn = document.querySelector('#wsSceneCancelBtn');
      const nameInput = document.querySelector('#wsSceneNameInput');
      const layoutSelect = document.querySelector('#wsSceneLayoutSelect');
      const ratioWrap = document.querySelector('#wsSceneRatioWrap');
      const ratioInput = document.querySelector('#wsSceneRatioInput');
      const ratioVal = document.querySelector('#wsSceneRatioVal');
      if (!form || !toggleBtn) return;
      const syncRatioVisibility = () => {
        const val = layoutSelect?.value || 'code-browse';
        if (ratioWrap) ratioWrap.hidden = val !== 'code-browse' && val !== 'stack-2';
        if (ratioVal && ratioInput) ratioVal.textContent = `${ratioInput.value}%`;
      };
      toggleBtn.addEventListener('click', () => {
        const opening = form.hidden;
        form.hidden = !opening;
        if (opening) {
          scenePickedTargets = flattenPinnedApps(getItems()).slice(0, 2).map((a) => a.target).filter(Boolean);
          if (nameInput) { nameInput.value = ''; nameInput.focus(); }
          syncRatioVisibility();
          renderWorkspaceScenePicker();
        }
      });
      cancelBtn?.addEventListener('click', () => { form.hidden = true; });
      layoutSelect?.addEventListener('change', syncRatioVisibility);
      ratioInput?.addEventListener('input', syncRatioVisibility);
      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        if (!globalScope.lumeWorkspaceScenes) return;
        const name = String(nameInput?.value || '').trim();
        if (!name) {
          showToast(activeLocale() === 'en-US' ? 'Please enter a scene name' : '请先输入场景名称');
          nameInput?.focus();
          return;
        }
        if (!scenePickedTargets.length) {
          showToast(activeLocale() === 'en-US' ? 'Select at least 1 app for this scene' : '请至少勾选 1 个应用');
          return;
        }
        globalScope.lumeWorkspaceScenes.upsertScene({
          name,
          layoutId: layoutSelect?.value || 'code-browse',
          ratio: Number(ratioInput?.value) || 65,
          targets: [...scenePickedTargets],
        });
        form.hidden = true;
        renderWorkspaceScenes();
        showToast(`已保存工作区场景「${name}」（可在启动台输入「场景」一键唤起）`);
      });
    })();
    renderWorkspaceScenes();

    return {
      readWindowSnapshots,
      saveWindowSnapshots,
      applyWorkspaceLayoutById,
      captureAndSaveWindowSnapshot,
      restoreWindowSnapshotById,
      renderWindowSnapshots,
      renderWorkspaceScenePicker,
      runWorkspaceSceneById,
      renderWorkspaceScenes,
    };
  }

  const api = Object.freeze({ createWorkspaceScenesUI });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) {
    globalScope.lumeWorkspaceScenesUI = api;
    globalScope.createWorkspaceScenesUI = createWorkspaceScenesUI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
