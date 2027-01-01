(function initDesktopWidgets(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeDesktopWidgets = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const WIDGET_LAYOUT_KEY = 'lume-dock-widget-layout-v1';
  const POMO_SYNC_KEY = 'lume-dock-pomo-state-v1';
  const CARD_IDS = ['clock', 'notes', 'perf', 'weather', 'calendar', 'media', 'pomo'];
  const VALID_SKINS = new Set(['glass', 'minimal', 'neon']);
  const GRID_PX = 16;

  function snapToGrid(value, grid = GRID_PX) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    const g = Math.max(1, Number(grid) || GRID_PX);
    return Math.round(n / g) * g;
  }

  function normalizeWidgetLayout(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const id of CARD_IDS) {
      const entry = raw[id];
      if (!entry || typeof entry !== 'object') continue;
      const x = Number(entry.x);
      const y = Number(entry.y);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        out[id] = {
          x: Math.max(0, Math.min(8000, Math.round(x))),
          y: Math.max(0, Math.min(4500, Math.round(y))),
        };
      }
    }
    return out;
  }

  function buildMiniCalendarCells(year, month, todayDate = new Date()) {
    const first = new Date(year, month, 1);
    const startDow = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const isThisMonth = todayDate.getFullYear() === year && todayDate.getMonth() === month;
    const todayNum = todayDate.getDate();
    const cells = [];
    for (let i = 0; i < startDow; i++) cells.push({ day: 0, today: false });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, today: isThisMonth && d === todayNum });
    }
    return cells;
  }

  function createDesktopWidgetsController(opts) {
    const {
      layerEl,
      getSettings,
      getLocale,
      readNotes,
      saveNotes,
      getCachedWeather,
      formatTemp,
      getPerfSnap,
      getMediaState,
      getSyncedLyricLine,
      onMediaControl,
      getPomoState,
      onPomoToggle,
      onPomoReset,
      isDedicatedWindow = false,
      onOpenCalendar,
      onOpenNotes,
      onOpenPerf,
      onOpenWeather,
      onHitRectsChanged,
    } = opts || {};

    let layout = {};
    try {
      layout = normalizeWidgetLayout(JSON.parse(localStorage.getItem(WIDGET_LAYOUT_KEY) || '{}'));
    } catch {
      layout = {};
    }

    function persistLayout() {
      try { localStorage.setItem(WIDGET_LAYOUT_KEY, JSON.stringify(layout)); } catch {}
    }

    function reloadLayout() {
      try {
        layout = normalizeWidgetLayout(JSON.parse(localStorage.getItem(WIDGET_LAYOUT_KEY) || '{}'));
      } catch {
        layout = {};
      }
    }

    function applyCardPositions() {
      if (!layerEl) return;
      const hasAnyCustom = Object.keys(layout).length > 0;
      layerEl.classList.toggle('is-free-positioned', isDedicatedWindow || hasAnyCustom);
      const cards = layerEl.querySelectorAll('.dwidget-card[data-widget-id]');
      const vw = Math.max(320, window.innerWidth || 1280);
      const vh = Math.max(180, window.innerHeight || 720);
      const defaultSlots = {
        clock: { x: 24, y: 24 },
        notes: { x: 24, y: 144 },
        media: { x: 24, y: 368 },
        pomo: { x: 288, y: 24 },
        perf: { x: Math.max(24, vw - 260), y: 24 },
        weather: { x: Math.max(24, vw - 260), y: 176 },
        calendar: { x: Math.max(24, vw - 260), y: 304 },
      };
      cards.forEach((card) => {
        const id = card.dataset.widgetId;
        const saved = layout[id];
        if (saved) {
          const maxX = Math.max(8, vw - Math.max(140, card.offsetWidth || 200) - 8);
          const maxY = Math.max(8, vh - Math.max(72, card.offsetHeight || 96) - 8);
          card.style.left = `${Math.max(8, Math.min(maxX, saved.x))}px`;
          card.style.top = `${Math.max(8, Math.min(maxY, saved.y))}px`;
        } else if (isDedicatedWindow && defaultSlots[id]) {
          card.style.left = `${defaultSlots[id].x}px`;
          card.style.top = `${defaultSlots[id].y}px`;
        } else {
          card.style.removeProperty('left');
          card.style.removeProperty('top');
        }
      });
    }

    function renderNotes() {
      const listEl = layerEl?.querySelector('#dwidgetNotesList');
      const countEl = layerEl?.querySelector('#dwidgetNotesCount');
      const inputEl = layerEl?.querySelector('#dwidgetNoteInput');
      if (!listEl) return;
      const isEn = getLocale?.() === 'en-US';
      if (inputEl) inputEl.placeholder = isEn ? '+ Add quick todo…' : '+ 添加待办回车保存…';
      const allNotes = typeof readNotes === 'function' ? readNotes() : [];
      const active = allNotes.filter((n) => !n.done);
      if (countEl) countEl.textContent = String(active.length);
      listEl.replaceChildren();
      if (!allNotes.length) {
        const li = document.createElement('li');
        li.className = 'dwidget-note-empty';
        li.textContent = isEn ? 'All caught up' : '暂无未完成待办';
        listEl.appendChild(li);
        return;
      }
      const ordered = [...active, ...allNotes.filter((n) => n.done)].slice(0, 5);
      for (const note of ordered) {
        const li = document.createElement('li');
        li.className = `dwidget-note-row${note.done ? ' is-done' : ''}`;
        const label = document.createElement('label');
        label.className = 'dwidget-note-check';
        const chk = document.createElement('input');
        chk.type = 'checkbox';
        chk.checked = Boolean(note.done);
        chk.addEventListener('change', (ev) => {
          ev.stopPropagation();
          const next = (typeof readNotes === 'function' ? readNotes() : []).map((n) =>
            n.id === note.id ? { ...n, done: chk.checked } : n,
          );
          saveNotes?.(next);
          renderNotes();
        });
        const span = document.createElement('span');
        span.textContent = note.text;
        span.title = note.text;
        label.append(chk, span);
        li.appendChild(label);
        listEl.appendChild(li);
      }
    }

    function renderPerf(snap = null) {
      const s = snap || (typeof getPerfSnap === 'function' ? getPerfSnap() : null);
      const cpu = s && Number.isFinite(Number(s.cpuPercent)) ? Math.max(0, Math.min(100, Math.round(Number(s.cpuPercent)))) : null;
      const ram = s && Number.isFinite(Number(s.memPercent)) ? Math.max(0, Math.min(100, Math.round(Number(s.memPercent)))) : null;
      const gpu = s && Number.isFinite(Number(s.gpuPercent)) ? Math.max(0, Math.min(100, Math.round(Number(s.gpuPercent)))) : null;
      const setMetric = (valId, barId, pct) => {
        const ve = layerEl?.querySelector(valId);
        const be = layerEl?.querySelector(barId);
        if (ve) ve.textContent = pct === null ? '--%' : `${pct}%`;
        if (be) be.style.transform = `scaleX(${((pct ?? 0) / 100).toFixed(3)})`;
      };
      setMetric('#dwidgetCpuVal', '#dwidgetCpuBar', cpu);
      setMetric('#dwidgetRamVal', '#dwidgetRamBar', ram);
      setMetric('#dwidgetGpuVal', '#dwidgetGpuBar', gpu);
    }

    function renderWeather(snap = null) {
      const card = layerEl?.querySelector('#dwidgetWeatherCard');
      if (!card) return;
      const s = snap || (typeof getCachedWeather === 'function' ? getCachedWeather() : null);
      const isEn = getLocale?.() === 'en-US';
      const iconEl = card.querySelector('#dwidgetWeatherIcon');
      const tempEl = card.querySelector('#dwidgetWeatherTemp');
      const cityEl = card.querySelector('#dwidgetWeatherCity');
      const descEl = card.querySelector('#dwidgetWeatherDesc');
      if (s && s.ok) {
        if (iconEl) iconEl.textContent = s.icon || '⛅';
        if (tempEl) tempEl.textContent = formatTemp ? formatTemp(s.tempC) : `${Math.round(Number(s.tempC) || 0)}°C`;
        if (cityEl) cityEl.textContent = s.city || '';
        if (descEl) descEl.textContent = `${isEn ? (s.conditionEn || s.condition || '') : (s.condition || '')} · ${formatTemp ? `${formatTemp(s.tempMinC)}~${formatTemp(s.tempMaxC)}` : ''}`.trim();
      } else {
        const city = getSettings?.()?.weatherCity || '';
        if (iconEl) iconEl.textContent = '⛅';
        if (tempEl) tempEl.textContent = '--°';
        if (cityEl) cityEl.textContent = city || (isEn ? 'Weather' : '实时天气');
        if (descEl) descEl.textContent = isEn ? 'Set city in Settings' : '请在设置填写城市';
      }
    }

    function renderCalendar(now = new Date()) {
      const card = layerEl?.querySelector('#dwidgetCalendarCard');
      if (!card) return;
      const isEn = getLocale?.() === 'en-US';
      const titleEl = card.querySelector('#dwidgetCalTitle');
      const gridEl = card.querySelector('#dwidgetCalGrid');
      if (titleEl) {
        titleEl.textContent = isEn
          ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short' }).format(now)
          : `${now.getFullYear()}年${now.getMonth() + 1}月`;
      }
      if (!gridEl) return;
      const key = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${isEn ? 'en' : 'zh'}`;
      if (gridEl.dataset.calKey === key) return;
      gridEl.dataset.calKey = key;
      const heads = isEn ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['日', '一', '二', '三', '四', '五', '六'];
      const cells = buildMiniCalendarCells(now.getFullYear(), now.getMonth(), now);
      gridEl.replaceChildren();
      for (const h of heads) {
        const sp = document.createElement('span');
        sp.className = 'dwidget-cal-head';
        sp.textContent = h;
        gridEl.appendChild(sp);
      }
      for (const c of cells) {
        const sp = document.createElement('span');
        sp.className = `dwidget-cal-day${c.today ? ' is-today' : ''}${c.day === 0 ? ' is-blank' : ''}`;
        sp.textContent = c.day > 0 ? String(c.day) : '';
        gridEl.appendChild(sp);
      }
    }

    function renderMedia(mediaSnap = null, lyricLine = null) {
      const card = layerEl?.querySelector('#dwidgetMediaCard');
      if (!card) return;
      const m = mediaSnap || (typeof getMediaState === 'function' ? getMediaState() : null);
      const isEn = getLocale?.() === 'en-US';
      const titleEl = card.querySelector('#dwidgetMediaTitle');
      const artistEl = card.querySelector('#dwidgetMediaArtist');
      const lyricEl = card.querySelector('#dwidgetMediaLyric');
      const discEl = card.querySelector('#dwidgetMediaDisc');
      const artEl = card.querySelector('#dwidgetMediaArt');
      const barEl = card.querySelector('#dwidgetMediaProgressBar');
      const playBtn = card.querySelector('#dwidgetMediaPlay');
      const active = Boolean(m && m.active);
      const playing = active && m.status === 'Playing';
      card.classList.toggle('is-playing', playing);
      if (discEl) discEl.classList.toggle('is-spinning', playing);
      if (artEl) {
        if (active && m.thumbnail) {
          if (artEl.getAttribute('src') !== m.thumbnail) artEl.setAttribute('src', m.thumbnail);
          artEl.hidden = false;
        } else {
          artEl.hidden = true;
        }
      }
      if (titleEl) titleEl.textContent = active ? (m.title || (isEn ? 'Now Playing' : '正在播放')) : (isEn ? 'No Media Playing' : '暂无播放曲目');
      if (artistEl) artistEl.textContent = active ? (m.artist || (isEn ? 'System Audio' : '系统媒体')) : (isEn ? 'Play music to sync vinyl & lyrics' : '播放音乐自动同步封面与歌词');
      const synced = typeof lyricLine === 'string'
        ? lyricLine
        : (typeof getSyncedLyricLine === 'function' ? getSyncedLyricLine() : '');
      if (lyricEl) {
        lyricEl.textContent = synced || (active ? (isEn ? 'Listening…' : '正在聆听旋律…') : '');
        lyricEl.hidden = !lyricEl.textContent;
      }
      if (barEl) {
        const dur = Math.max(0, Number(m?.durationMs) || 0);
        const pos = Math.max(0, Number(m?.positionMs) || 0);
        const ratio = dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
        barEl.style.transform = `scaleX(${ratio.toFixed(3)})`;
      }
      if (playBtn) playBtn.textContent = playing ? '⏸' : '▶';
    }

    function renderPomo(pomoSnap = null) {
      const card = layerEl?.querySelector('#dwidgetPomoCard');
      if (!card) return;
      const p = pomoSnap || (typeof getPomoState === 'function' ? getPomoState() : null) || {
        remainingSec: 1500, durationSec: 1500, running: false,
      };
      const isEn = getLocale?.() === 'en-US';
      const rem = Math.max(0, Math.round(Number(p.remainingSec) || 0));
      const dur = Math.max(60, Math.round(Number(p.durationSec) || 1500));
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      const timeEl = card.querySelector('#dwidgetPomoTime');
      const barEl = card.querySelector('#dwidgetPomoBar');
      const stateEl = card.querySelector('#dwidgetPomoState');
      const toggleBtn = card.querySelector('#dwidgetPomoToggle');
      if (timeEl) timeEl.textContent = `${mm}:${ss}`;
      if (barEl) barEl.style.transform = `scaleX(${Math.max(0, Math.min(1, (dur - rem) / dur)).toFixed(3)})`;
      if (stateEl) stateEl.textContent = p.running ? (isEn ? 'Focusing' : '专注中') : (isEn ? 'Ready' : '就绪');
      if (toggleBtn) toggleBtn.textContent = p.running ? (isEn ? 'Pause' : '暂停') : (isEn ? 'Start' : '开始');
      card.classList.toggle('is-running', Boolean(p.running));
    }

    function render(settingsObj) {
      if (!layerEl) return;
      const s = settingsObj || getSettings?.() || {};
      const locked = s.desktopWidgetsLocked === true;
      const scale = Math.max(80, Math.min(135, Number(s.desktopWidgetScale) || 100));
      const opacity = Math.max(35, Math.min(100, Number(s.desktopWidgetOpacity) || 85));
      const skin = VALID_SKINS.has(s.desktopWidgetSkin) ? s.desktopWidgetSkin : 'glass';
      layerEl.style.setProperty('--dwidget-scale', (scale / 100).toFixed(2));
      layerEl.style.setProperty('--dwidget-opacity', (opacity / 100).toFixed(2));
      layerEl.dataset.widgetSkin = skin;
      layerEl.classList.toggle('is-widgets-locked', locked);
      const toggleCard = (sel, on) => {
        const el = layerEl.querySelector(sel);
        if (el) el.hidden = !on;
      };
      toggleCard('#dwidgetClockCard', s.desktopWidgetClock !== false);
      toggleCard('#dwidgetNotesCard', s.desktopWidgetNotes !== false);
      toggleCard('#dwidgetPerfCard', s.desktopWidgetPerf !== false);
      toggleCard('#dwidgetWeatherCard', s.desktopWidgetWeather === true);
      toggleCard('#dwidgetCalendarCard', s.desktopWidgetCalendar === true);
      toggleCard('#dwidgetMediaCard', s.desktopWidgetMedia === true);
      toggleCard('#dwidgetPomoCard', s.desktopWidgetPomo === true);
      applyCardPositions();
      renderNotes();
      renderPerf();
      renderWeather();
      renderCalendar();
      renderMedia();
      renderPomo();
      onHitRectsChanged?.();
    }

    function resetLayout() {
      layout = {};
      persistLayout();
      applyCardPositions();
      onHitRectsChanged?.();
    }

    function collectHitRects(scale = 1) {
      if (!layerEl || layerEl.hidden || layerEl.classList.contains('is-widgets-locked')) return [];
      const rects = [];
      for (const card of layerEl.querySelectorAll('.dwidget-card')) {
        if (card.hidden) continue;
        const r = card.getBoundingClientRect();
        if (r.width <= 4 || r.height <= 4) continue;
        const x = Math.max(0, Math.floor(r.left * scale));
        const y = Math.max(0, Math.floor(r.top * scale));
        const width = Math.max(0, Math.ceil(r.right * scale) - x);
        const height = Math.max(0, Math.ceil(r.bottom * scale) - y);
        if (width > 0 && height > 0) rects.push({ x, y, width, height });
      }
      return rects;
    }

    // Bind inline quick-note form + free pointer drag with 16px magnetic snap
    if (layerEl) {
      layerEl.querySelector('#dwidgetNoteForm')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const input = layerEl.querySelector('#dwidgetNoteInput');
        const txt = String(input?.value || '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 200);
        if (!txt) return;
        const prev = typeof readNotes === 'function' ? readNotes() : [];
        saveNotes?.([{ id: `note-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, text: txt, done: false }, ...prev]);
        if (input) input.value = '';
        renderNotes();
      });

      let dragState = null;
      layerEl.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || layerEl.classList.contains('is-widgets-locked')) return;
        if (ev.target.closest('input, button, label, form')) return;
        const card = ev.target.closest('.dwidget-card[data-widget-id]');
        if (!card) return;
        const rect = card.getBoundingClientRect();
        dragState = {
          card,
          id: card.dataset.widgetId,
          startX: ev.clientX,
          startY: ev.clientY,
          origX: rect.left,
          origY: rect.top,
          cardW: rect.width || card.offsetWidth || 200,
          cardH: rect.height || card.offsetHeight || 96,
          winW: window.innerWidth || 1280,
          winH: window.innerHeight || 720,
          tx: 0,
          ty: 0,
          moved: false,
        };
        card.setPointerCapture?.(ev.pointerId);
      });

      layerEl.addEventListener('pointermove', (ev) => {
        if (!dragState) return;
        const dx = ev.clientX - dragState.startX;
        const dy = ev.clientY - dragState.startY;
        if (!dragState.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
        if (!dragState.moved) {
          dragState.moved = true;
          layerEl.classList.add('is-free-positioned');
          // Snapshot sibling cards into current coordinates before moving so nothing jumps
          layerEl.querySelectorAll('.dwidget-card[data-widget-id]').forEach((c) => {
            const cid = c.dataset.widgetId;
            if (!c.hidden && !layout[cid]) {
              const r = c.getBoundingClientRect();
              layout[cid] = { x: snapToGrid(r.left), y: snapToGrid(r.top) };
              c.style.left = `${layout[cid].x}px`;
              c.style.top = `${layout[cid].y}px`;
            }
          });
          dragState.card.style.left = `${Math.round(dragState.origX)}px`;
          dragState.card.style.top = `${Math.round(dragState.origY)}px`;
          dragState.card.classList.add('is-dragging-widget');
        }
        const nx = Math.max(8, Math.min(dragState.winW - dragState.cardW - 8, dragState.origX + dx));
        const ny = Math.max(8, Math.min(dragState.winH - dragState.cardH - 8, dragState.origY + dy));
        dragState.tx = Math.round(nx - dragState.origX);
        dragState.ty = Math.round(ny - dragState.origY);
        // GPU-composited drag translation (zero per-frame left/top layout reflow)
        dragState.card.style.transform = `translate3d(${dragState.tx}px, ${dragState.ty}px, 0) scale(var(--dwidget-scale, 1))`;
      });

      const finishDrag = (ev) => {
        if (!dragState) return;
        const st = dragState;
        dragState = null;
        st.card.classList.remove('is-dragging-widget');
        if (st.moved) {
          st.card.style.transform = '';
          const snappedX = Math.max(8, snapToGrid(st.origX + st.tx));
          const snappedY = Math.max(8, snapToGrid(st.origY + st.ty));
          st.card.style.left = `${snappedX}px`;
          st.card.style.top = `${snappedY}px`;
          layout[st.id] = { x: snappedX, y: snappedY };
          persistLayout();
          onHitRectsChanged?.();
          return;
        }
        // Simple click (not drag) opens the corresponding interactive flyout on main Dock
        if (ev?.type === 'pointerup') {
          if (st.id === 'clock' || st.id === 'calendar') onOpenCalendar?.();
          else if (st.id === 'notes') onOpenNotes?.();
          else if (st.id === 'perf') onOpenPerf?.();
          else if (st.id === 'weather') onOpenWeather?.();
        }
      };
      layerEl.querySelector('#dwidgetMediaPrev')?.addEventListener('click', (ev) => { ev.stopPropagation(); onMediaControl?.('previous'); });
      layerEl.querySelector('#dwidgetMediaPlay')?.addEventListener('click', (ev) => { ev.stopPropagation(); onMediaControl?.('play-pause'); });
      layerEl.querySelector('#dwidgetMediaNext')?.addEventListener('click', (ev) => { ev.stopPropagation(); onMediaControl?.('next'); });
      layerEl.querySelector('#dwidgetPomoToggle')?.addEventListener('click', (ev) => { ev.stopPropagation(); onPomoToggle?.(); });
      layerEl.querySelector('#dwidgetPomoReset')?.addEventListener('click', (ev) => { ev.stopPropagation(); onPomoReset?.(); });
    }

    return {
      WIDGET_LAYOUT_KEY,
      POMO_SYNC_KEY,
      render,
      renderNotes,
      renderPerf,
      renderWeather,
      renderCalendar,
      renderMedia,
      renderPomo,
      reloadLayout,
      resetLayout,
      collectHitRects,
      getLayout: () => ({ ...layout }),
    };
  }

  return { WIDGET_LAYOUT_KEY, POMO_SYNC_KEY, CARD_IDS, snapToGrid, normalizeWidgetLayout, buildMiniCalendarCells, createDesktopWidgetsController };
});
