(function initLumeFocusHubUI(globalScope) {
  'use strict';

  function formatPomo(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function createFocusHubUI(deps = {}) {
    const {
      eyedropperPopover,
      focusHubPopover,
      isSettingsWindow,
      QUICK_NOTES_KEY,
      getSettings,
      applyDockPreferences,
      syncPreferenceControls,
      persistPreferences,
      openStatusFlyout,
      closeAllStatusFlyouts,
      showToast,
      showDynamicIsland,
      readJSON,
      boundedString,
      getDesktopWidgetsCtrl,
      renderDesktopWidgetsNotes,
    } = deps;

    // --- Screen Pixel Eyedropper ---
    let eyedropperTimer = null;
    let eyedropperOpenedAt = 0;
    let eyedropperLocked = false;
    let eyedropperCurrent = { hex: '#0A84FF', r: 10, g: 132, b: 255 };

    function stopEyedropperPolling() {
      clearInterval(eyedropperTimer);
      eyedropperTimer = null;
    }

    function paintEyedropperSample(sample, locked = false) {
      const hex = typeof sample?.hex === 'string' && /^#[a-f\d]{6}$/i.test(sample.hex) ? sample.hex.toUpperCase() : '#0A84FF';
      const r = Math.max(0, Math.min(255, Number(sample?.r) || 0));
      const g = Math.max(0, Math.min(255, Number(sample?.g) || 0));
      const b = Math.max(0, Math.min(255, Number(sample?.b) || 0));
      eyedropperCurrent = { hex, r, g, b };
      const swatch = document.querySelector('#eyedropperSwatch');
      const hexEl = document.querySelector('#eyedropperHex');
      const rgbEl = document.querySelector('#eyedropperRgb');
      const hintEl = document.querySelector('#eyedropperHint');
      if (swatch) swatch.style.setProperty('--picked', hex);
      if (hexEl) hexEl.textContent = hex;
      if (rgbEl) rgbEl.textContent = `RGB(${r}, ${g}, ${b})`;
      if (hintEl) hintEl.textContent = locked ? `已锁定 ${hex}（已复制到剪贴板）` : '移动指针实时取色 · 左键锁定 · Esc 退出';
    }

    async function lockCurrentEyedropperColor() {
      eyedropperLocked = true;
      stopEyedropperPolling();
      paintEyedropperSample(eyedropperCurrent, true);
      try {
        if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(eyedropperCurrent.hex);
        else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(eyedropperCurrent.hex);
      } catch {}
      showToast(`已取色并复制：${eyedropperCurrent.hex}`);
    }

    async function openScreenColorPicker() {
      if (!eyedropperPopover) return;
      if (!globalScope.dockAPI?.sampleCursorPixel) {
        showToast('屏幕像素取色仅在 Windows 桌面客户端可用');
        return;
      }
      eyedropperLocked = false;
      eyedropperOpenedAt = performance.now();
      if (isSettingsWindow) {
        eyedropperPopover.hidden = false;
      } else {
        if (!(await openStatusFlyout(eyedropperPopover, 196))) return;
      }
      const poll = async () => {
        if (eyedropperLocked || eyedropperPopover.hidden) return;
        try {
          const sample = await globalScope.dockAPI.sampleCursorPixel();
          if (!sample || eyedropperLocked || eyedropperPopover.hidden) return;
          paintEyedropperSample(sample, false);
          const elapsed = performance.now() - eyedropperOpenedAt;
          if (elapsed > 260 && (sample.escDown || sample.rightDown)) {
            closeAllStatusFlyouts();
            return;
          }
          if (elapsed > 260 && sample.leftDown) {
            await lockCurrentEyedropperColor();
          }
        } catch {}
      };
      await poll();
      stopEyedropperPolling();
      eyedropperTimer = setInterval(() => void poll(), 65);
    }

    document.querySelector('#tbColorPickerBtn')?.addEventListener('click', () => void openScreenColorPicker());
    document.querySelector('#screenColorPickerBtn')?.addEventListener('click', () => void openScreenColorPicker());
    document.querySelector('#eyedropperCloseBtn')?.addEventListener('click', () => closeAllStatusFlyouts());
    document.querySelector('#eyedropperLockBtn')?.addEventListener('click', () => void lockCurrentEyedropperColor());
    document.querySelector('#eyedropperApplyAccentBtn')?.addEventListener('click', () => {
      const hex = eyedropperCurrent.hex;
      stopEyedropperPolling();
      if (hex && /^#[A-F\d]{6}$/i.test(hex)) {
        const settings = getSettings();
        settings.accentColor = hex.toUpperCase();
        applyDockPreferences();
        syncPreferenceControls();
        persistPreferences();
        showToast(`已将 ${hex} 设为程序坞强调色`);
      }
      closeAllStatusFlyouts();
    });

    // --- Focus Hub: Pomodoro Timer + Offline Quick Notes ---
    let focusActiveTab = 'pomo';
    let pomoDurationSec = 25 * 60;
    let pomoRemainingSec = 25 * 60;
    let pomoRunning = false;
    let pomoTimer = null;

    function paintPomoUI() {
      const disp = document.querySelector('#pomoDisplay');
      const toggleBtn = document.querySelector('#pomoToggleBtn');
      if (disp) disp.textContent = formatPomo(pomoRemainingSec);
      if (toggleBtn) toggleBtn.textContent = pomoRunning ? '暂停专注' : (pomoRemainingSec < pomoDurationSec ? '继续专注' : '开始专注');
      for (const id of ['#tbFocusBtn', '#focusStatusBtn']) {
        const el = document.querySelector(id);
        if (!el) continue;
        el.classList.toggle('is-lit', pomoRunning);
        el.textContent = pomoRunning ? `🍅 ${formatPomo(pomoRemainingSec)}` : '🍅';
      }
      try {
        localStorage.setItem(globalScope.lumeDesktopWidgets?.POMO_SYNC_KEY || 'lume-dock-pomo-state-v1', JSON.stringify({
          durationSec: pomoDurationSec,
          remainingSec: pomoRemainingSec,
          running: pomoRunning,
          updatedAt: Date.now(),
        }));
      } catch {}
      getDesktopWidgetsCtrl?.()?.renderPomo?.({ durationSec: pomoDurationSec, remainingSec: pomoRemainingSec, running: pomoRunning });
    }

    function setPomoMinutes(mins) {
      clearInterval(pomoTimer);
      pomoTimer = null;
      pomoRunning = false;
      pomoDurationSec = Math.max(1, Math.min(180, Number(mins) || 25)) * 60;
      pomoRemainingSec = pomoDurationSec;
      paintPomoUI();
    }

    function togglePomoRunning() {
      if (pomoRunning) {
        clearInterval(pomoTimer);
        pomoTimer = null;
        pomoRunning = false;
        paintPomoUI();
        return;
      }
      if (pomoRemainingSec <= 0) pomoRemainingSec = pomoDurationSec;
      pomoRunning = true;
      paintPomoUI();
      showDynamicIsland({
        mode: 'focus',
        title: `🍅 专注开始 · ${Math.max(1, Math.round(pomoDurationSec / 60))} 分钟`,
        sub: 'Lume 番茄钟已启动，安心投入当下',
        glyph: '🍅',
        durationMs: 3200,
      });
      clearInterval(pomoTimer);
      pomoTimer = setInterval(() => {
        pomoRemainingSec -= 1;
        if (pomoRemainingSec <= 0) {
          pomoRemainingSec = 0;
          pomoRunning = false;
          clearInterval(pomoTimer);
          pomoTimer = null;
          paintPomoUI();
          if (globalScope.lumeSoundFx?.playChime) globalScope.lumeSoundFx.playChime();
          else if (typeof globalScope.lumeLoadScript === 'function') {
            void globalScope.lumeLoadScript('./sound-fx.js').then(() => globalScope.lumeSoundFx?.playChime?.()).catch(() => {});
          }
          showToast('🍅 专注倒计时完成！起来活动放松一下吧');
          showDynamicIsland({
            mode: 'focus',
            title: '🍅 专注倒计时完成！',
            sub: '起来活动放松一下吧',
            glyph: '🎉',
            durationMs: 5200,
          });
          return;
        }
        paintPomoUI();
      }, 1000);
    }

    function readQuickNotes() {
      const raw = readJSON(QUICK_NOTES_KEY, []);
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((n) => n && typeof n === 'object' && typeof n.text === 'string' && n.text.trim())
        .map((n) => ({ id: String(n.id || Date.now()), text: boundedString(n.text, 200), done: Boolean(n.done) }))
        .slice(0, 50);
    }

    function saveQuickNotes(list) {
      try { localStorage.setItem(QUICK_NOTES_KEY, JSON.stringify(list.slice(0, 50))); } catch {}
      renderDesktopWidgetsNotes?.();
    }

    function renderQuickNotes() {
      const listEl = document.querySelector('#quickNoteList');
      const emptyEl = document.querySelector('#quickNotesEmpty');
      const clearDoneBtn = document.querySelector('#clearDoneNotesBtn');
      if (!listEl) return;
      const notes = readQuickNotes();
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = notes.length > 0;
      if (clearDoneBtn) clearDoneBtn.hidden = focusActiveTab !== 'notes' || !notes.some((n) => n.done);
      for (const note of notes) {
        const li = document.createElement('li');
        li.className = `notes-item${note.done ? ' is-done' : ''}`;
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = note.done;
        chk.setAttribute('aria-label', `标记完成 ${note.text}`);
        chk.addEventListener('change', () => {
          const next = readQuickNotes().map((n) => (n.id === note.id ? { ...n, done: chk.checked } : n));
          saveQuickNotes(next);
          renderQuickNotes();
        });
        const txt = document.createElement('span');
        txt.className = 'notes-text';
        txt.textContent = note.text;
        txt.title = note.text;
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'notes-act-btn';
        copyBtn.textContent = '⧉';
        copyBtn.title = '复制内容';
        copyBtn.addEventListener('click', async () => {
          try {
            if (globalScope.dockAPI?.copyClipboardText) await globalScope.dockAPI.copyClipboardText(note.text);
            else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(note.text);
            showToast('已复制便签内容');
          } catch {}
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'notes-act-btn';
        delBtn.textContent = '×';
        delBtn.title = '删除便签';
        delBtn.addEventListener('click', () => {
          saveQuickNotes(readQuickNotes().filter((n) => n.id !== note.id));
          renderQuickNotes();
        });
        li.append(chk, txt, copyBtn, delBtn);
        listEl.appendChild(li);
      }
    }

    function selectFocusTab(tab) {
      focusActiveTab = tab === 'notes' ? 'notes' : 'pomo';
      const pomoPane = document.querySelector('#focusPanePomo');
      const notesPane = document.querySelector('#focusPaneNotes');
      const pomoTab = document.querySelector('#focusTabPomo');
      const notesTab = document.querySelector('#focusTabNotes');
      const metaEl = document.querySelector('#focusHubMeta');
      if (pomoPane) pomoPane.hidden = focusActiveTab !== 'pomo';
      if (notesPane) notesPane.hidden = focusActiveTab !== 'notes';
      if (pomoTab) pomoTab.setAttribute('aria-selected', String(focusActiveTab === 'pomo'));
      if (notesTab) notesTab.setAttribute('aria-selected', String(focusActiveTab === 'notes'));
      if (metaEl) metaEl.textContent = focusActiveTab === 'notes' ? '离线保存在本机，永不上传' : '离线本地运行 · 到点和弦提醒';
      renderQuickNotes();
      paintPomoUI();
    }

    async function openFocusHubFlyout(tab = null) {
      if (!focusHubPopover) return;
      if (tab) selectFocusTab(tab);
      else selectFocusTab(focusActiveTab);
      await openStatusFlyout(focusHubPopover, 326);
      if (focusActiveTab === 'notes') document.querySelector('#quickNoteInput')?.focus();
    }

    document.querySelector('#tbFocusBtn')?.addEventListener('click', () => void openFocusHubFlyout());
    document.querySelector('#focusStatusBtn')?.addEventListener('click', () => void openFocusHubFlyout());
    document.querySelector('#focusTabPomo')?.addEventListener('click', () => selectFocusTab('pomo'));
    document.querySelector('#focusTabNotes')?.addEventListener('click', () => selectFocusTab('notes'));
    document.querySelectorAll('[data-pomo-min]').forEach((btn) => {
      btn.addEventListener('click', () => setPomoMinutes(Number(btn.dataset.pomoMin)));
    });
    document.querySelector('#pomoToggleBtn')?.addEventListener('click', togglePomoRunning);
    document.querySelector('#pomoResetBtn')?.addEventListener('click', () => setPomoMinutes(Math.round(pomoDurationSec / 60)));
    document.querySelector('#quickNoteForm')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const input = document.querySelector('#quickNoteInput');
      const text = boundedString(input?.value || '', 200);
      if (!text) return;
      const next = [{ id: `note-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, text, done: false }, ...readQuickNotes()];
      saveQuickNotes(next);
      if (input) input.value = '';
      renderQuickNotes();
    });
    document.querySelector('#clearDoneNotesBtn')?.addEventListener('click', () => {
      saveQuickNotes(readQuickNotes().filter((n) => !n.done));
      renderQuickNotes();
    });
    paintPomoUI();

    return {
      stopEyedropperPolling,
      paintEyedropperSample,
      lockCurrentEyedropperColor,
      openScreenColorPicker,
      paintPomoUI,
      setPomoMinutes,
      resetPomo: () => setPomoMinutes(Math.round(pomoDurationSec / 60)),
      togglePomoRunning,
      getPomoState: () => ({ durationSec: pomoDurationSec, remainingSec: pomoRemainingSec, running: pomoRunning }),
      readQuickNotes,
      saveQuickNotes,
      renderQuickNotes,
      selectFocusTab,
      openFocusHubFlyout,
      dispose: () => {
        clearInterval(pomoTimer);
        pomoTimer = null;
        stopEyedropperPolling();
      },
    };
  }

  const api = { formatPomo, createFocusHubUI };
  globalScope.lumeFocusHubUI = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
