(() => {
  const invoke = (cmd, args) => window.__TAURI__?.core?.invoke?.(cmd, args);
  const eventApi = window.__TAURI__?.event;

  const shellEl = document.querySelector('#previewShell');
  const titleEl = document.querySelector('#previewTitle');
  const countEl = document.querySelector('#previewCount');
  const tileBtn = document.querySelector('#previewTileBtn');
  const newBtn = document.querySelector('#previewNewBtn');
  const listEl = document.querySelector('#previewList');

  let state = null;
  let thumbGen = 0;
  const thumbCache = new Map();

  function applyTheme(payload) {
    const theme = payload?.theme === 'light' ? 'light' : 'dark';
    const glass = payload?.glassStyle || 'classic';
    const accent = /^#[a-f\d]{6}$/i.test(String(payload?.accentColor || '')) ? payload.accentColor : '#0A84FF';
    const pos = payload?.dockPosition || 'bottom';
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.glassStyle = glass;
    document.documentElement.style.setProperty('--primary', accent);
    document.body.dataset.dockPosition = pos;
  }

  function renderThumb(frame, src, isMinimized, immediate = false) {
    const existing = frame.querySelector('img');
    if (existing) {
      if (existing.src !== src) existing.src = src;
      existing.classList.add('is-loaded');
    } else {
      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      if (immediate) img.classList.add('is-loaded');
      else img.onload = () => img.classList.add('is-loaded');
      img.src = src;
      frame.replaceChildren(img);
    }
    let badge = frame.querySelector('.win-min-badge');
    if (isMinimized) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'win-min-badge';
        badge.textContent = state?.lang === 'en-US' ? 'Minimized' : '已最小化';
        frame.appendChild(badge);
      }
    } else if (badge) {
      badge.remove();
    }
  }

  function hydrateThumbs(gen) {
    if (!listEl) return;
    const frames = [...listEl.querySelectorAll('.win-thumb[data-hwnd]')];
    for (const frame of frames) {
      const hwnd = frame.dataset.hwnd;
      if (!hwnd) continue;
      const isMin = frame.dataset.minimized === '1';
      const cached = thumbCache.get(hwnd);
      if (cached) {
        renderThumb(frame, cached.src, isMin, true);
        if (isMin || Date.now() - cached.at < 1500) continue;
      }
      invoke('cmd_capture_window_thumbnail', { hwnd })
        .then((src) => {
          if (gen !== thumbGen || !frame.isConnected) return;
          if (!src) {
            const ph = frame.querySelector('.win-thumb-ph');
            if (ph) {
              const en = state?.lang === 'en-US';
              ph.textContent = isMin
                ? (en ? 'Minimized · Click to restore' : '已最小化 · 点击还原')
                : (en ? 'Click to focus' : '点击切换窗口');
            }
            return;
          }
          thumbCache.set(hwnd, { at: Date.now(), src });
          while (thumbCache.size > 48) thumbCache.delete(thumbCache.keys().next().value);
          renderThumb(frame, src, isMin, Boolean(cached));
        })
        .catch(() => {});
    }
  }

  function render(payload) {
    if (!payload || !Array.isArray(payload.windows) || !payload.windows.length) {
      void invoke('cmd_hide_window_preview');
      return;
    }
    state = payload;
    applyTheme(payload);
    const en = payload.lang === 'en-US';
    if (titleEl) titleEl.textContent = payload.name || (en ? 'Windows' : '窗口');
    if (countEl) countEl.textContent = String(payload.windows.length);
    if (tileBtn) {
      tileBtn.hidden = payload.windows.length < 2;
      tileBtn.textContent = en ? '⊞ Tile' : '⊞ 平铺';
    }
    if (newBtn) {
      newBtn.hidden = !payload.target;
      newBtn.textContent = en ? '+ New' : '+ 新建';
    }

    const existing = [...listEl.querySelectorAll(':scope > .win-card[data-hwnd]')];
    const same = existing.length === payload.windows.length
      && existing.every((el, idx) => el.dataset.hwnd === String(payload.windows[idx].hwnd));
    if (same) {
      for (let i = 0; i < payload.windows.length; i++) {
        const w = payload.windows[i];
        const card = existing[i];
        card.classList.toggle('is-active', Boolean(w.active));
        const t = card.querySelector('.win-title');
        if (t && t.textContent !== w.title) t.textContent = w.title;
        const pin = card.querySelector('.tool-btn[data-act="toggle-topmost"]');
        if (pin) pin.classList.toggle('is-pinned', Boolean(w.topmost));
        const op = card.querySelector('.tool-btn[data-act="set-opacity"]');
        if (op && Number.isFinite(Number(w.opacity))) {
          const val = Math.max(30, Math.min(100, Math.round(Number(w.opacity))));
          op.dataset.opacity = String(val);
          op.classList.toggle('is-opacity-dim', val < 100);
          op.textContent = val < 100 ? `${val}%` : '◐';
        }
      }
      return;
    }

    listEl.replaceChildren();
    const gen = ++thumbGen;
    for (const w of payload.windows) {
      const card = document.createElement('div');
      card.className = `win-card${w.active ? ' is-active' : ''}`;
      card.setAttribute('role', 'listitem');
      card.dataset.hwnd = String(w.hwnd);

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'win-card-main';
      mainBtn.title = w.title || '';

      const head = document.createElement('div');
      head.className = 'win-card-head';
      const dot = document.createElement('span');
      dot.className = 'win-dot';
      const title = document.createElement('span');
      title.className = 'win-title';
      title.textContent = w.title || payload.name || '';
      head.append(dot, title);

      const frame = document.createElement('div');
      frame.className = 'win-thumb';
      frame.dataset.hwnd = String(w.hwnd);
      frame.dataset.minimized = w.minimized ? '1' : '0';
      const cached = thumbCache.get(String(w.hwnd));
      if (cached) {
        renderThumb(frame, cached.src, Boolean(w.minimized), true);
      } else {
        const ph = document.createElement('span');
        ph.className = 'win-thumb-ph';
        ph.textContent = en ? 'Loading preview…' : '正在加载预览…';
        frame.appendChild(ph);
      }
      mainBtn.append(head, frame);

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'win-close';
      closeBtn.textContent = '×';
      closeBtn.title = en ? 'Close window' : '关闭窗口';

      const tools = document.createElement('div');
      tools.className = 'win-tools';
      const opVal = Number.isFinite(Number(w.opacity)) ? Math.max(30, Math.min(100, Math.round(Number(w.opacity)))) : 100;
      const toolDefs = [
        { act: 'snap-left', label: '◧', tip: en ? 'Snap Left' : '贴靠左半屏' },
        { act: 'snap-right', label: '◨', tip: en ? 'Snap Right' : '贴靠右半屏' },
        { act: 'snap-tl', label: '◰', tip: en ? 'Top-Left Quarter' : '左上四分屏' },
        { act: 'snap-tr', label: '◳', tip: en ? 'Top-Right Quarter' : '右上四分屏' },
        { act: 'snap-bl', label: '◱', tip: en ? 'Bottom-Left Quarter' : '左下四分屏' },
        { act: 'snap-br', label: '◲', tip: en ? 'Bottom-Right Quarter' : '右下四分屏' },
        { act: 'toggle-topmost', label: '📌', tip: w.topmost ? (en ? 'Unpin' : '取消置顶') : (en ? 'Pin on Top' : '窗口置顶'), pinned: Boolean(w.topmost) },
        { act: 'set-opacity', label: opVal < 100 ? `${opVal}%` : '◐', tip: en ? `Opacity ${opVal}%` : `透明度 ${opVal}%`, opacity: opVal },
      ];
      for (const td of toolDefs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tool-btn';
        b.dataset.act = td.act;
        b.textContent = td.label;
        b.title = td.tip;
        if (td.pinned) b.classList.add('is-pinned');
        if (td.opacity !== undefined) {
          b.dataset.opacity = String(td.opacity);
          if (td.opacity < 100) b.classList.add('is-opacity-dim');
        }
        tools.appendChild(b);
      }

      card.append(mainBtn, closeBtn, tools);
      listEl.appendChild(card);
    }
    hydrateThumbs(gen);
  }

  shellEl?.addEventListener('pointerenter', () => {
    void invoke('cmd_preview_hover', { hovered: true });
  });
  shellEl?.addEventListener('pointerleave', () => {
    void invoke('cmd_preview_hover', { hovered: false });
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') void invoke('cmd_hide_window_preview');
  });

  listEl?.addEventListener('click', async (event) => {
    const card = event.target.closest('.win-card');
    const hwnd = card?.dataset?.hwnd;
    if (!hwnd) return;
    const toolBtn = event.target.closest('.tool-btn[data-act]');
    if (toolBtn) {
      event.stopPropagation();
      const act = toolBtn.dataset.act;
      if (act === 'toggle-topmost') {
        const res = await invoke('cmd_window_action', {
          payload: { action: 'toggle-topmost', hwnd, pinned: toolBtn.classList.contains('is-pinned') },
        }).catch(() => null);
        if (res?.ok) toolBtn.classList.toggle('is-pinned', res.action === 'pinned');
        return;
      }
      if (act === 'set-opacity') {
        const steps = [100, 85, 70, 55];
        const cur = Number(toolBtn.dataset.opacity) || 100;
        const nextOp = steps[(steps.indexOf(cur) >= 0 ? steps.indexOf(cur) + 1 : 1) % steps.length];
        const res = await invoke('cmd_window_action', {
          payload: { action: 'set-opacity', hwnd, opacity: nextOp },
        }).catch(() => null);
        if (res?.ok) {
          toolBtn.dataset.opacity = String(nextOp);
          toolBtn.classList.toggle('is-opacity-dim', nextOp < 100);
          toolBtn.textContent = nextOp < 100 ? `${nextOp}%` : '◐';
        }
        return;
      }
      void invoke('cmd_hide_window_preview');
      await invoke('cmd_window_action', { payload: { action: act, hwnd } }).catch(() => null);
      return;
    }
    if (event.target.closest('.win-close')) {
      event.stopPropagation();
      const res = await invoke('cmd_window_action', { payload: { action: 'close', hwnd } }).catch(() => null);
      if (res?.ok) {
        card.remove();
        if (!listEl.children.length) void invoke('cmd_hide_window_preview');
        else if (countEl) countEl.textContent = String(listEl.children.length);
      }
      return;
    }
    void invoke('cmd_hide_window_preview');
    await invoke('cmd_window_action', { payload: { action: 'activate', hwnd } }).catch(() => null);
  });

  tileBtn?.addEventListener('click', async () => {
    const hwnds = (state?.windows || []).map(w => String(w.hwnd)).filter(Boolean);
    void invoke('cmd_hide_window_preview');
    if (hwnds.length >= 2) {
      await invoke('cmd_window_action', { payload: { action: 'tile', hwnds } }).catch(() => null);
    }
  });

  newBtn?.addEventListener('click', async () => {
    const target = state?.target;
    const args = state?.launchArgs || '';
    void invoke('cmd_hide_window_preview');
    if (target) {
      await invoke('cmd_open_target', args ? { target, args } : { target }).catch(() => null);
    }
  });

  eventApi?.listen?.('preview:update', (ev) => {
    render(ev?.payload);
  });

  invoke('cmd_get_window_preview_state')
    .then((initial) => { if (initial) render(initial); })
    .catch(() => {});
})();
