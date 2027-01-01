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
  let liveTimer = null;
  let liveInFlight = false;
  let kbIndex = -1;
  const thumbCache = new Map();
  const SVG_SPEAKER_ON = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.9a5.8 5.8 0 0 1 0 8.2" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/></svg>';
  const SVG_SPEAKER_MUTE = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M10.8 6l3.4 4m0-4-3.4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function exeStem(raw) {
    return String(raw || '').trim().toLowerCase().replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
  }

  function matchAudioSession(sessions, pid, exeKey, appName) {
    if (!Array.isArray(sessions) || !sessions.length) return null;
    const targetPid = Number(pid) || 0;
    if (targetPid > 0) {
      const exact = sessions.find((s) => Number(s?.pid) === targetPid);
      if (exact) return exact;
    }
    const stem = exeStem(exeKey);
    const lowName = String(appName || '').trim().toLowerCase();
    const candidates = sessions.filter((s) => {
      const sStem = exeStem(s?.exeName);
      const sName = String(s?.name || '').trim().toLowerCase();
      return (stem && sStem && sStem === stem) || (lowName && sName && sName === lowName);
    });
    if (!candidates.length) return null;
    return candidates.find((s) => s.active) || candidates[0];
  }

  function paintMuteBtn(btn, muted, en) {
    const isMuted = Boolean(muted);
    btn.classList.toggle('is-muted', isMuted);
    btn.setAttribute('aria-pressed', String(isMuted));
    btn.innerHTML = isMuted ? SVG_SPEAKER_MUTE : SVG_SPEAKER_ON;
    const tip = isMuted
      ? (en ? 'Unmute app audio' : '取消应用静音')
      : (en ? 'Mute app audio' : '一键静音此应用');
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
  }

  async function hydrateAudioMute(gen) {
    if (!listEl || !state) return;
    const res = await invoke('cmd_list_audio_sessions').catch(() => null);
    if (gen !== thumbGen || !res?.supported || !Array.isArray(res.sessions)) return;
    const en = state?.lang === 'en-US';
    for (const card of listEl.querySelectorAll('.win-card[data-hwnd]')) {
      const btn = card.querySelector('.win-mute');
      if (!btn) continue;
      const session = matchAudioSession(res.sessions, card.dataset.pid, state.exeKey, state.name);
      if (session && Number(session.pid) > 0) {
        btn.dataset.audioPid = String(session.pid);
        btn.hidden = false;
        card.classList.add('has-audio');
        paintMuteBtn(btn, session.muted, en);
      } else {
        btn.hidden = true;
        card.classList.remove('has-audio');
      }
    }
  }

  function stopLiveRefresh() {
    clearInterval(liveTimer);
    liveTimer = null;
  }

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

  function renderThumb(frame, src, isMinimized, immediate = false, isLive = false) {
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
    let liveBadge = frame.querySelector('.win-live-badge');
    if (isLive && !isMinimized) {
      if (!liveBadge) {
        liveBadge = document.createElement('span');
        liveBadge.className = 'win-live-badge';
        liveBadge.textContent = 'LIVE';
        frame.appendChild(liveBadge);
      }
    } else if (liveBadge) {
      liveBadge.remove();
    }
  }

  async function hydrateThumbs(gen, { livePass = false } = {}) {
    if (!listEl || (livePass && liveInFlight)) return;
    const frames = [...listEl.querySelectorAll('.win-thumb[data-hwnd]')];
    if (!frames.length) return;
    const liveEnabled = state?.liveWindowPreview !== false;
    const staleMs = liveEnabled ? 600 : 1500;
    const needHwnds = [];
    const frameByHwnd = new Map();

    for (const frame of frames) {
      const hwnd = frame.dataset.hwnd;
      if (!hwnd) continue;
      frameByHwnd.set(hwnd, frame);
      const isMin = frame.dataset.minimized === '1';
      const cached = thumbCache.get(hwnd);
      if (cached && !livePass) {
        renderThumb(frame, cached.src, isMin, true, liveEnabled);
        if (isMin || Date.now() - cached.at < staleMs) continue;
      } else if (livePass && isMin) {
        continue;
      }
      needHwnds.push(hwnd);
    }
    if (!needHwnds.length) return;

    liveInFlight = true;
    try {
      const batch = await invoke('cmd_capture_window_thumbnails_batch', {
        hwnds: needHwnds.slice(0, 8),
        maxW: 320,
        maxH: 200,
        live: liveEnabled,
      }).catch(() => null);
      if (gen !== thumbGen) return;
      if (batch && typeof batch === 'object') {
        for (const hwnd of needHwnds) {
          const frame = frameByHwnd.get(hwnd);
          if (!frame || !frame.isConnected) continue;
          const isMin = frame.dataset.minimized === '1';
          const src = batch[hwnd];
          if (src) {
            const hadCache = thumbCache.has(hwnd);
            thumbCache.set(hwnd, { at: Date.now(), src });
            while (thumbCache.size > 48) thumbCache.delete(thumbCache.keys().next().value);
            renderThumb(frame, src, isMin, hadCache || livePass, liveEnabled);
          } else if (!livePass && !frame.querySelector('img')) {
            const ph = frame.querySelector('.win-thumb-ph');
            if (ph) {
              const en = state?.lang === 'en-US';
              ph.textContent = isMin
                ? (en ? 'Minimized · Click to restore' : '已最小化 · 点击还原')
                : (en ? 'Click to focus' : '点击切换窗口');
            }
          }
        }
        return;
      }
      for (const hwnd of needHwnds) {
        const frame = frameByHwnd.get(hwnd);
        if (!frame || !frame.isConnected) continue;
        const isMin = frame.dataset.minimized === '1';
        invoke('cmd_capture_window_thumbnail', { hwnd })
          .then((src) => {
            if (gen !== thumbGen || !frame.isConnected || !src) return;
            thumbCache.set(hwnd, { at: Date.now(), src });
            renderThumb(frame, src, isMin, livePass, liveEnabled);
          })
          .catch(() => {});
      }
    } finally {
      liveInFlight = false;
    }
  }

  function startLiveRefresh(gen) {
    stopLiveRefresh();
    if (document.hidden || state?.liveWindowPreview === false) return;
    const periodMs = state?.energySaver ? 2200 : 900;
    liveTimer = setInterval(() => {
      if (document.hidden || gen !== thumbGen || !state?.windows?.length) {
        stopLiveRefresh();
        return;
      }
      void hydrateThumbs(gen, { livePass: true });
    }, periodMs);
  }

  function render(payload) {
    if (!payload || !Array.isArray(payload.windows) || !payload.windows.length) {
      stopLiveRefresh();
      void invoke('cmd_hide_window_preview');
      return;
    }
    state = payload;
    kbIndex = -1;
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
      if (!liveTimer && !document.hidden) startLiveRefresh(thumbGen);
      return;
    }

    listEl.replaceChildren();
    const gen = ++thumbGen;
    for (const w of payload.windows) {
      const card = document.createElement('div');
      card.className = `win-card${w.active ? ' is-active' : ''}`;
      card.setAttribute('role', 'listitem');
      card.dataset.hwnd = String(w.hwnd);
      card.dataset.pid = String(Number(w.pid) || 0);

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

      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.className = 'win-mute';
      muteBtn.hidden = true;
      paintMuteBtn(muteBtn, false, en);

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

      card.append(mainBtn, muteBtn, closeBtn, tools);
      listEl.appendChild(card);
    }
    void hydrateThumbs(gen);
    void hydrateAudioMute(gen);
    startLiveRefresh(gen);
  }

  shellEl?.addEventListener('pointerenter', () => {
    void invoke('cmd_preview_hover', { hovered: true });
  });
  shellEl?.addEventListener('pointerleave', () => {
    void invoke('cmd_preview_hover', { hovered: false });
  });

  listEl?.addEventListener('wheel', (e) => {
    if (document.body.dataset.dockPosition === 'left' || document.body.dataset.dockPosition === 'right') return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      listEl.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  listEl?.addEventListener('auxclick', async (event) => {
    if (event.button !== 1) return;
    const card = event.target.closest('.win-card');
    const hwnd = card?.dataset?.hwnd;
    if (!hwnd) return;
    event.preventDefault();
    const res = await invoke('cmd_window_action', { payload: { action: 'close', hwnd } }).catch(() => null);
    if (res?.ok) {
      card.remove();
      if (!listEl.children.length) {
        stopLiveRefresh();
        void invoke('cmd_hide_window_preview');
      } else if (countEl) {
        countEl.textContent = String(listEl.children.length);
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLiveRefresh();
    else if (state?.windows?.length) startLiveRefresh(thumbGen);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stopLiveRefresh();
      void invoke('cmd_hide_window_preview');
      return;
    }
    const cards = [...(listEl?.querySelectorAll('.win-card[data-hwnd]') || [])];
    if (!cards.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      kbIndex = (kbIndex + 1) % cards.length;
      cards.forEach((c, i) => c.classList.toggle('is-kb-focus', i === kbIndex));
      cards[kbIndex]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      kbIndex = (kbIndex - 1 + cards.length) % cards.length;
      cards.forEach((c, i) => c.classList.toggle('is-kb-focus', i === kbIndex));
      cards[kbIndex]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else if (e.key === 'Enter' && kbIndex >= 0 && cards[kbIndex]) {
      e.preventDefault();
      const hwnd = cards[kbIndex].dataset.hwnd;
      stopLiveRefresh();
      void invoke('cmd_hide_window_preview');
      void invoke('cmd_window_action', { payload: { action: 'activate', hwnd } });
    }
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
    const muteBtn = event.target.closest('.win-mute');
    if (muteBtn) {
      event.stopPropagation();
      const audioPid = Number(muteBtn.dataset.audioPid) || 0;
      if (audioPid <= 0) return;
      const nextMuted = !muteBtn.classList.contains('is-muted');
      const en = state?.lang === 'en-US';
      for (const b of listEl.querySelectorAll(`.win-mute[data-audio-pid="${audioPid}"]`)) {
        paintMuteBtn(b, nextMuted, en);
      }
      const res = await invoke('cmd_set_app_audio_volume', { pid: audioPid, percent: null, muted: nextMuted }).catch(() => null);
      if (res?.sessions) {
        const updated = res.sessions.find((s) => Number(s?.pid) === audioPid);
        if (updated) {
          for (const b of listEl.querySelectorAll(`.win-mute[data-audio-pid="${audioPid}"]`)) {
            paintMuteBtn(b, updated.muted, en);
          }
        }
      }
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLiveRefresh();
    else if (state?.windows?.length) startLiveRefresh(thumbGen);
  });
  window.addEventListener('blur', stopLiveRefresh);
  window.addEventListener('beforeunload', stopLiveRefresh);

  eventApi?.listen?.('preview:update', (ev) => {
    render(ev?.payload);
  });

  invoke('cmd_get_window_preview_state')
    .then((initial) => { if (initial) render(initial); })
    .catch(() => {});
})();
