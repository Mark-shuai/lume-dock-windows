(function (global) {
  'use strict';

  const WIN_SPEAKER_ON_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.9a5.8 5.8 0 0 1 0 8.2" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/></svg>';
  const WIN_SPEAKER_MUTE_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M10.8 6l3.4 4m0-4-3.4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function matchWindowAudioSession(sessions, pid, exeKey, appName) {
    if (!Array.isArray(sessions) || !sessions.length) return null;
    const targetPid = Number(pid) || 0;
    if (targetPid > 0) {
      const exact = sessions.find(s => Number(s?.pid) === targetPid);
      if (exact) return exact;
    }
    const stem = String(exeKey || '').trim().toLowerCase().replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
    const lowName = String(appName || '').trim().toLowerCase();
    const candidates = sessions.filter(s => {
      const sStem = String(s?.exeName || '').trim().toLowerCase().replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
      const sName = String(s?.name || '').trim().toLowerCase();
      return (stem && sStem && sStem === stem) || (lowName && sName && sName === lowName);
    });
    return candidates.find(s => s.active) || candidates[0] || null;
  }

  function createWindowPopoverUI(deps) {
    const doc = deps.doc || document;
    const win = deps.win || window;
    const dockRow = deps.dockRow;
    const windowPopover = deps.windowPopover || doc.querySelector('#windowPopover');
    const windowPopoverTitle = doc.querySelector('#windowPopoverTitle');
    const windowPopoverCount = doc.querySelector('#windowPopoverCount');
    const windowPopoverList = doc.querySelector('#windowPopoverList');
    const windowPopoverNew = doc.querySelector('#windowPopoverNew');
    const windowPopoverTile = doc.querySelector('#windowPopoverTile');
    const windowPopoverFocus = doc.querySelector('#windowPopoverFocus');

    const getSettings = deps.getSettings;
    const getItems = deps.getItems;
    const getOpenWindowsByExe = deps.getOpenWindowsByExe;
    const matchItemWindows = deps.matchItemWindows;
    const openItem = deps.openItem;
    const refreshOpenWindows = deps.refreshOpenWindows;
    const scheduleReportHitRects = deps.scheduleReportHitRects;
    const showToast = deps.showToast;
    const tr = deps.tr;
    const activeLocale = deps.activeLocale;
    const isBlockedForOpen = deps.isBlockedForOpen;
    const isPointerBlocked = deps.isPointerBlocked;
    const isSettingsWindow = Boolean(deps.isSettingsWindow);
    const getExternalState = typeof deps.getState === 'function' ? deps.getState : null;
    const setExternalState = typeof deps.setState === 'function' ? deps.setState : null;
    const onStateChange = deps.onStateChange;

    let localState = null;
    let openTimer = null;
    let closeTimer = null;
    let hoverArticle = null;
    let hoverPoint = null;
    let popoverAnchor = null;
    let popoverOpenedByHover = false;
    let thumbGeneration = 0;
    const thumbCache = new Map();
    let popoverOpenSeq = 0;
    let popoverShrinkTimer = null;
    let nativePopoverExpanded = false;

    const cleanups = [];
    const on = (el, type, fn, opts) => {
      if (!el?.addEventListener) return;
      el.addEventListener(type, fn, opts);
      cleanups.push(() => el.removeEventListener(type, fn, opts));
    };

    function getState() {
      return getExternalState ? getExternalState() : localState;
    }

    function setState(next) {
      localState = next;
      if (setExternalState) setExternalState(next);
      onStateChange?.(next);
    }

    function windowPreviewMode() {
      const s = getSettings();
      return ['off', 'dwell', 'fast'].includes(s?.windowPreview) ? s.windowPreview : 'off';
    }

    function useStandaloneWindowPreview() {
      return Boolean(win.__TAURI__ && typeof win.dockAPI?.showWindowPreview === 'function');
    }

    function getArticleWindowContext(article) {
      if (!article) return null;
      const openWindowsByExe = getOpenWindowsByExe();
      if (article.dataset.runningExe) {
        const group = openWindowsByExe.get(article.dataset.runningExe);
        if (!group?.windows?.length) return null;
        return { exeKey: group.exeKey, name: group.appName, target: group.exe, group, item: null, article };
      }
      if (article.dataset.id) {
        const items = getItems();
        const item = items.find(entry => entry.id === article.dataset.id);
        if (!item || item.type === 'separator' || item.type === 'group') return null;
        const group = matchItemWindows(item);
        if (!group?.windows?.length) return null;
        return { exeKey: group.exeKey, name: item.name || group.appName, target: item.target || group.exe, group, item, article };
      }
      return null;
    }

    function positionWindowPopover(article) {
      if (!windowPopover || !article) return;
      const s = getSettings();
      const rect = article.getBoundingClientRect();
      const vertical = s.dockPosition === 'left' || s.dockPosition === 'right';
      if (vertical) {
        const halfH = Math.max(120, Math.round((windowPopover.offsetHeight || 220) / 2) + 12);
        const centerY = Math.max(halfH, Math.min(win.innerHeight - halfH, rect.top + rect.height / 2));
        windowPopover.style.setProperty('--popover-y', `${Math.round(centerY)}px`);
      } else {
        const halfW = Math.max(162, Math.round((windowPopover.offsetWidth || 300) / 2) + 12);
        const centerX = Math.max(halfW, Math.min(win.innerWidth - halfW, rect.left + rect.width / 2));
        windowPopover.style.setProperty('--popover-x', `${Math.round(centerX)}px`);
      }
    }

    function renderThumbIntoFrame(frame, src, isMinimized, immediate = false) {
      const existingImg = frame.querySelector('img');
      if (existingImg) {
        if (existingImg.src !== src) existingImg.src = src;
        existingImg.classList.add('is-loaded');
        let badge = frame.querySelector('.window-thumb-badge');
        if (isMinimized) {
          if (!badge) {
            badge = doc.createElement('span');
            badge.className = 'window-thumb-badge';
            frame.appendChild(badge);
          }
          badge.textContent = tr('window.minimized');
        } else if (badge) {
          badge.remove();
        }
        return;
      }
      const img = doc.createElement('img');
      img.alt = '';
      img.draggable = false;
      if (immediate) img.classList.add('is-loaded');
      else img.onload = () => img.classList.add('is-loaded');
      img.src = src;
      if (isMinimized) {
        const badge = doc.createElement('span');
        badge.className = 'window-thumb-badge';
        badge.textContent = tr('window.minimized');
        frame.replaceChildren(img, badge);
      } else {
        frame.replaceChildren(img);
      }
    }

    function hydrateWindowThumbnails(generation) {
      if (typeof win.dockAPI?.captureWindowThumbnail !== 'function' || !windowPopoverList) return;
      const frames = [...windowPopoverList.querySelectorAll('.window-thumb-frame[data-thumb-hwnd]')];
      for (const frame of frames) {
        const hwnd = frame.dataset.thumbHwnd;
        if (!hwnd) continue;
        const isMinimized = frame.dataset.minimized === '1';
        const cached = thumbCache.get(hwnd);
        if (cached) {
          renderThumbIntoFrame(frame, cached.src, isMinimized, true);
          if (isMinimized || Date.now() - cached.at < 1500) continue;
        }
        win.dockAPI.captureWindowThumbnail(hwnd).then((src) => {
          if (generation !== thumbGeneration || !frame.isConnected) return;
          if (!src) {
            if (!frame.querySelector('img')) {
              const ph = frame.querySelector('.window-thumb-placeholder');
              if (ph) ph.textContent = isMinimized ? `${tr('window.minimized')} · ${tr('window.clickToFocus')}` : tr('window.clickToFocus');
            }
            return;
          }
          thumbCache.set(hwnd, { at: Date.now(), src });
          while (thumbCache.size > 48) thumbCache.delete(thumbCache.keys().next().value);
          renderThumbIntoFrame(frame, src, isMinimized, Boolean(cached));
        }).catch(() => {
          if (generation !== thumbGeneration || !frame.isConnected) return;
          if (!frame.querySelector('img')) {
            const ph = frame.querySelector('.window-thumb-placeholder');
            if (ph) ph.textContent = isMinimized ? tr('window.minimized') : tr('window.clickToFocus');
          }
        });
      }
    }

    function buildStandalonePreviewRequest(group, article) {
      const s = getSettings();
      const wins = Array.isArray(group?.windows) ? group.windows : [];
      const vertical = s.dockPosition === 'left' || s.dockPosition === 'right';
      const count = Math.max(1, wins.length);
      const shown = Math.min(count, vertical ? 3 : 4);
      const previewWidth = vertical
        ? 280
        : Math.min(928, Math.max(272, shown * 226 + Math.max(0, shown - 1) * 8 + 52));
      const previewHeight = vertical
        ? Math.min(548, Math.max(248, shown * 176 + Math.max(0, shown - 1) * 8 + 84))
        : (count > 4 ? 274 : 262);
      const iconEl = article?.querySelector?.('.dock-icon') || article;
      const r = iconEl?.getBoundingClientRect?.() || { left: win.innerWidth / 2 - 32, top: 8, width: 64, height: 64 };
      const resolvedTheme = doc.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      return {
        anchorLeft: Math.round(r.left),
        anchorTop: Math.round(r.top),
        anchorWidth: Math.max(24, Math.round(r.width)),
        anchorHeight: Math.max(24, Math.round(r.height)),
        previewWidth,
        previewHeight,
        payload: {
          exeKey: getState()?.exeKey || group?.exeKey || '',
          name: getState()?.name || group?.appName || '窗口',
          target: getState()?.target || null,
          launchArgs: getState()?.launchArgs || '',
          theme: resolvedTheme,
          glassStyle: s.glassStyle || 'classic',
          glassTexture: s.glassTexture || 'none',
          accentColor: s.accentColor || '#0A84FF',
          dockGradientStart: s.dockGradientStart || '#38BDF8',
          dockGradientEnd: s.dockGradientEnd || '#A855F7',
          dockGradientAngle: Number.isFinite(Number(s.dockGradientAngle)) ? Number(s.dockGradientAngle) : 135,
          dockPosition: s.dockPosition || 'bottom',
          liveWindowPreview: s.liveWindowPreview !== false,
          lang: typeof activeLocale === 'function' ? activeLocale() : 'zh-CN',
          windows: wins.map(w => ({
            hwnd: String(w.hwnd),
            pid: Number(w.pid) || 0,
            title: w.title || '',
            active: Boolean(w.active),
            minimized: Boolean(w.minimized),
            topmost: Boolean(w.topmost),
            opacity: Number.isFinite(Number(w.opacity)) ? Math.round(Number(w.opacity)) : 100,
          })),
        },
      };
    }

    function paintInlineWindowMuteBtn(btn, muted) {
      const isMuted = Boolean(muted);
      const en = typeof activeLocale === 'function' && activeLocale() === 'en-US';
      btn.classList.toggle('is-muted', isMuted);
      btn.setAttribute('aria-pressed', String(isMuted));
      btn.innerHTML = isMuted ? WIN_SPEAKER_MUTE_SVG : WIN_SPEAKER_ON_SVG;
      const tip = isMuted ? (en ? 'Unmute app audio' : '取消应用静音') : (en ? 'Mute app audio' : '一键静音此应用');
      btn.title = tip;
      btn.setAttribute('aria-label', tip);
    }

    async function hydrateInlineWindowAudioMute(gen, group) {
      if (!windowPopoverList || typeof win.dockAPI?.listAudioSessions !== 'function') return;
      const res = await win.dockAPI.listAudioSessions().catch(() => null);
      if (gen !== thumbGeneration || !res?.supported || !Array.isArray(res.sessions)) return;
      const curState = getState();
      for (const row of windowPopoverList.querySelectorAll('.window-row[data-hwnd]')) {
        const btn = row.querySelector('.window-row-mute');
        if (!btn) continue;
        const session = matchWindowAudioSession(res.sessions, row.dataset.pid, curState?.exeKey || group?.exeKey, curState?.name || group?.appName);
        if (session && Number(session.pid) > 0) {
          btn.dataset.audioPid = String(session.pid);
          btn.hidden = false;
          row.classList.add('has-audio');
          paintInlineWindowMuteBtn(btn, session.muted);
        } else {
          btn.hidden = true;
          row.classList.remove('has-audio');
        }
      }
    }

    function renderWindowPopover(group) {
      const curState = getState();
      if (!curState || !group) return;
      if (useStandaloneWindowPreview()) {
        const anchorEl = curState.article?.isConnected
          ? curState.article
          : (curState.itemId
            ? dockRow?.querySelector(`.dock-item[data-id="${CSS.escape(curState.itemId)}"]`)
            : dockRow?.querySelector(`.dock-running-item[data-running-exe="${CSS.escape(curState.exeKey || '')}"]`));
        if (anchorEl) curState.article = anchorEl;
        void win.dockAPI.showWindowPreview(buildStandalonePreviewRequest(group, anchorEl));
        return;
      }
      if (!windowPopover) return;
      const supportsThumbs = typeof win.dockAPI?.captureWindowThumbnail === 'function';
      windowPopover.classList.toggle('has-thumbs', supportsThumbs);
      windowPopoverTitle.textContent = curState.name || group.appName || '窗口';
      windowPopoverCount.textContent = String(group.windows.length);
      windowPopoverNew.hidden = !curState.target;
      if (windowPopoverTile) windowPopoverTile.hidden = group.windows.length < 2;

      const existingRows = [...windowPopoverList.querySelectorAll(':scope > .window-row[data-hwnd]')];
      const sameWindows = existingRows.length === group.windows.length
        && existingRows.every((row, idx) => row.dataset.hwnd === String(group.windows[idx].hwnd));
      if (sameWindows) {
        for (let i = 0; i < group.windows.length; i++) {
          const w = group.windows[i];
          const row = existingRows[i];
          row.classList.toggle('is-active', Boolean(w.active));
          row.classList.toggle('is-minimized', Boolean(w.minimized));
          const mainBtn = row.querySelector('.window-row-main');
          if (mainBtn) mainBtn.title = w.title;
          const titleSpan = row.querySelector('.window-row-title');
          if (titleSpan && titleSpan.textContent !== w.title) titleSpan.textContent = w.title;
          const closeBtn = row.querySelector('.window-row-close');
          if (closeBtn) closeBtn.setAttribute('aria-label', `关闭 ${w.title}`);
          const pinBtn = row.querySelector('.window-tool-btn[data-win-act="toggle-topmost"]');
          if (pinBtn) {
            pinBtn.classList.toggle('is-pinned', Boolean(w.topmost));
            pinBtn.setAttribute('aria-pressed', String(Boolean(w.topmost)));
          }
          const opBtn = row.querySelector('.window-tool-btn[data-win-act="set-opacity"]');
          if (opBtn && Number.isFinite(Number(w.opacity))) {
            const opVal = Math.max(30, Math.min(100, Math.round(Number(w.opacity))));
            opBtn.dataset.opacity = String(opVal);
            opBtn.classList.toggle('is-opacity-dim', opVal < 100);
            opBtn.textContent = opVal < 100 ? `${opVal}%` : '◐';
            opBtn.title = `窗口透明度 ${opVal}%（点击循环切换 100/85/70/55%）`;
          }
          const frame = row.querySelector('.window-thumb-frame[data-thumb-hwnd]');
          if (frame) {
            frame.dataset.minimized = w.minimized ? '1' : '0';
            const existingBadge = frame.querySelector('.window-thumb-badge');
            if (w.minimized && frame.querySelector('img')) {
              if (!existingBadge) {
                const badge = doc.createElement('span');
                badge.className = 'window-thumb-badge';
                badge.textContent = tr('window.minimized');
                frame.appendChild(badge);
              }
            } else if (!w.minimized && existingBadge) {
              existingBadge.remove();
            }
          }
        }
        return;
      }

      windowPopoverList.replaceChildren();
      const thumbGen = ++thumbGeneration;
      for (const w of group.windows) {
        const row = doc.createElement('div');
        row.className = `window-row${w.active ? ' is-active' : ''}${w.minimized ? ' is-minimized' : ''}`;
        row.setAttribute('role', 'listitem');
        row.dataset.hwnd = w.hwnd;
        row.dataset.pid = String(Number(w.pid) || 0);
        const mainBtn = doc.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'window-row-main';
        mainBtn.title = w.title;
        const dot = doc.createElement('span');
        dot.className = 'window-row-dot';
        dot.setAttribute('aria-hidden', 'true');
        const titleSpan = doc.createElement('span');
        titleSpan.className = 'window-row-title';
        titleSpan.textContent = w.title;
        if (supportsThumbs) {
          const head = doc.createElement('div');
          head.className = 'window-row-head';
          head.append(dot, titleSpan);
          const frame = doc.createElement('div');
          frame.className = 'window-thumb-frame';
          frame.dataset.thumbHwnd = w.hwnd;
          frame.dataset.minimized = w.minimized ? '1' : '0';
          const cached = thumbCache.get(w.hwnd);
          if (cached) {
            renderThumbIntoFrame(frame, cached.src, w.minimized, true);
          } else {
            const placeholder = doc.createElement('span');
            placeholder.className = 'window-thumb-placeholder';
            placeholder.textContent = w.minimized ? tr('window.minimized') : tr('window.loadingPreview');
            frame.appendChild(placeholder);
          }
          mainBtn.append(head, frame);
        } else {
          mainBtn.append(dot, titleSpan);
          if (w.active || w.minimized) {
            const tag = doc.createElement('span');
            tag.className = 'window-row-tag';
            tag.textContent = w.active ? '当前' : '最小化';
            mainBtn.appendChild(tag);
          }
        }
        const tools = doc.createElement('div');
        tools.className = 'window-row-tools';
        const curOpacity = Number.isFinite(Number(w.opacity)) ? Math.max(30, Math.min(100, Math.round(Number(w.opacity)))) : 100;
        for (const [act, glyph, label, extraClass] of [
          ['snap-left', '◧', '左半屏', ''],
          ['snap-right', '◨', '右半屏', ''],
          ['snap-center', '▣', '居中', ''],
          ['snap-tl', '◰', '左上四分屏', 'is-quad'],
          ['snap-tr', '◳', '右上四分屏', 'is-quad'],
          ['snap-bl', '◱', '左下四分屏', 'is-quad'],
          ['snap-br', '◲', '右下四分屏', 'is-quad'],
          ['toggle-topmost', '📌', w.topmost ? '取消窗口置顶' : '窗口置顶 (Pin on Top)', w.topmost ? 'is-pinned' : ''],
          ['set-opacity', curOpacity < 100 ? `${curOpacity}%` : '◐', `窗口透明度 ${curOpacity}%（点击循环切换 100/85/70/55%）`, curOpacity < 100 ? 'is-opacity-dim' : ''],
        ]) {
          const tb = doc.createElement('button');
          tb.type = 'button';
          tb.className = `window-tool-btn${extraClass ? ` ${extraClass}` : ''}`;
          tb.dataset.winAct = act;
          if (act === 'set-opacity') tb.dataset.opacity = String(curOpacity);
          tb.textContent = glyph;
          tb.title = label;
          tb.setAttribute('aria-label', `${label} ${w.title}`);
          if (act === 'toggle-topmost') tb.setAttribute('aria-pressed', String(Boolean(w.topmost)));
          tools.appendChild(tb);
        }
        const muteBtn = doc.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'window-row-mute';
        muteBtn.hidden = true;
        paintInlineWindowMuteBtn(muteBtn, false);
        const closeBtn = doc.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'window-row-close';
        closeBtn.textContent = '×';
        closeBtn.title = '关闭窗口';
        closeBtn.setAttribute('aria-label', `关闭 ${w.title}`);
        row.append(mainBtn, tools, muteBtn, closeBtn);
        windowPopoverList.appendChild(row);
      }
      if (supportsThumbs) hydrateWindowThumbnails(thumbGen);
      void hydrateInlineWindowAudioMute(thumbGen, group);
    }

    function openWindowPopover(ctx) {
      if (!ctx?.group?.windows?.length) return;
      if (!useStandaloneWindowPreview() && !windowPopover) return;
      if (isBlockedForOpen?.()) return;
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(popoverShrinkTimer);
      popoverShrinkTimer = null;
      const seq = ++popoverOpenSeq;
      const wasOpen = Boolean(getState());
      setState({
        exeKey: ctx.exeKey,
        name: ctx.name,
        target: ctx.target,
        launchArgs: ctx.item?.launchArgs || '',
        itemId: ctx.item?.id || null,
        article: ctx.article || null,
      });
      doc.body.classList.add('has-window-popover');
      if (useStandaloneWindowPreview()) {
        if (windowPopover) {
          windowPopover.classList.remove('is-preparing');
          windowPopover.hidden = true;
        }
        void win.dockAPI.showWindowPreview(buildStandalonePreviewRequest(ctx.group, ctx.article));
        return;
      }
      if (!wasOpen && !nativePopoverExpanded) {
        nativePopoverExpanded = true;
        windowPopover.classList.add('is-preparing');
        windowPopover.hidden = false;
        renderWindowPopover(ctx.group);
        const finishReveal = () => {
          if (seq !== popoverOpenSeq || !getState() || windowPopover.hidden) return;
          positionWindowPopover(ctx.article);
          windowPopover.classList.remove('is-preparing');
          scheduleReportHitRects();
        };
        const expandResult = win.dockAPI?.setPopoverOpen?.(true);
        Promise.resolve(expandResult).then(() => {
          if (seq !== popoverOpenSeq || !getState() || windowPopover.hidden) return;
          requestAnimationFrame(() => requestAnimationFrame(finishReveal));
        }).catch(() => finishReveal());
        return;
      }
      windowPopover.classList.remove('is-preparing');
      windowPopover.hidden = false;
      renderWindowPopover(ctx.group);
      positionWindowPopover(ctx.article);
      scheduleReportHitRects();
    }

    function closeWindowPopover({ notify = true, immediate = false } = {}) {
      popoverOpenedByHover = false;
      popoverAnchor = null;
      popoverOpenSeq++;
      thumbGeneration++;
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      openTimer = null;
      closeTimer = null;
      const standalone = useStandaloneWindowPreview();
      if (!getState() && (!windowPopover || windowPopover.hidden)) {
        if (standalone) void win.dockAPI?.hideWindowPreview?.();
        if (immediate && notify && nativePopoverExpanded) {
          clearTimeout(popoverShrinkTimer);
          popoverShrinkTimer = null;
          nativePopoverExpanded = false;
          void win.dockAPI?.setPopoverOpen?.(false);
        }
        return;
      }
      setState(null);
      doc.body.classList.remove('has-window-popover');
      if (windowPopover) {
        windowPopover.classList.remove('is-preparing');
        windowPopover.hidden = true;
      }
      if (standalone) {
        void win.dockAPI?.hideWindowPreview?.();
        return;
      }
      scheduleReportHitRects();
      if (!notify) {
        clearTimeout(popoverShrinkTimer);
        popoverShrinkTimer = null;
        nativePopoverExpanded = false;
        return;
      }
      if (immediate || win.__TAURI__) {
        clearTimeout(popoverShrinkTimer);
        popoverShrinkTimer = null;
        nativePopoverExpanded = false;
        void win.dockAPI?.setPopoverOpen?.(false);
        return;
      }
      clearTimeout(popoverShrinkTimer);
      popoverShrinkTimer = setTimeout(() => {
        popoverShrinkTimer = null;
        if (getState() || !nativePopoverExpanded) return;
        nativePopoverExpanded = false;
        void win.dockAPI?.setPopoverOpen?.(false);
      }, 260);
    }

    function scheduleCloseWindowPopover(delay = 180) {
      clearTimeout(openTimer);
      openTimer = null;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => closeWindowPopover(), delay);
    }

    function cancelPendingWindowPopover() {
      clearTimeout(openTimer);
      openTimer = null;
    }

    function armWindowPopover(article) {
      cancelPendingWindowPopover();
      const mode = windowPreviewMode();
      if (mode === 'off' || !article) return;
      openTimer = setTimeout(() => {
        openTimer = null;
        if (!article.isConnected) return;
        const fresh = getArticleWindowContext(article);
        if (!fresh) return;
        popoverOpenedByHover = mode === 'dwell';
        popoverAnchor = hoverPoint ? { ...hoverPoint } : null;
        openWindowPopover(fresh);
        if (!getState()) {
          popoverOpenedByHover = false;
          popoverAnchor = null;
        }
      }, mode === 'dwell' ? 3000 : 260);
    }

    // Event wiring
    on(dockRow, 'pointerover', (event) => {
      if (event.pointerType === 'touch' || isPointerBlocked?.()) return;
      const article = event.target.closest('.dock-item[data-id], .dock-running-item[data-running-exe]');
      if (!article) return;
      hoverArticle = article;
      hoverPoint = { x: event.clientX, y: event.clientY };
      const mode = windowPreviewMode();
      if (mode === 'off') {
        cancelPendingWindowPopover();
        if (getState()) closeWindowPopover();
        return;
      }
      const ctx = getArticleWindowContext(article);
      if (!ctx) {
        if (getState()) scheduleCloseWindowPopover(180);
        else cancelPendingWindowPopover();
        return;
      }
      clearTimeout(closeTimer);
      closeTimer = null;
      const curState = getState();
      if (curState) {
        if (curState.exeKey === ctx.exeKey) {
          curState.article = article;
          if (mode !== 'dwell') {
            if (useStandaloneWindowPreview()) renderWindowPopover(ctx.group);
            else positionWindowPopover(article);
          }
          return;
        }
        if (mode === 'dwell') {
          closeWindowPopover();
          armWindowPopover(article);
        } else {
          openWindowPopover(ctx);
        }
        return;
      }
      armWindowPopover(article);
    });

    on(dockRow, 'pointerleave', () => {
      hoverArticle = null;
      cancelPendingWindowPopover();
      if (getState()) scheduleCloseWindowPopover(useStandaloneWindowPreview() ? 260 : 200);
    });

    const unsubPreviewHover = win.dockAPI?.onPreviewHoverState?.((hovered) => {
      if (!getState()) return;
      if (hovered === 'closed') {
        closeWindowPopover({ notify: false });
        return;
      }
      if (hovered) {
        clearTimeout(closeTimer);
        closeTimer = null;
      } else {
        scheduleCloseWindowPopover(180);
      }
    });
    if (typeof unsubPreviewHover === 'function') cleanups.push(unsubPreviewHover);

    on(win, 'pointermove', (event) => {
      if (event.pointerType === 'touch' || isSettingsWindow) return;
      if (windowPreviewMode() !== 'dwell') return;
      if (windowPopover && !windowPopover.hidden && windowPopover.contains(event.target)) {
        hoverPoint = { x: event.clientX, y: event.clientY };
        return;
      }
      const article = event.target.closest?.('.dock-item[data-id], .dock-running-item[data-running-exe]') || null;
      if (getState()) {
        if (!popoverOpenedByHover || !dockRow?.contains(event.target)) return;
        const anchor = popoverAnchor || hoverPoint;
        if (anchor && Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) <= 8) return;
        closeWindowPopover();
        hoverPoint = { x: event.clientX, y: event.clientY };
        if (article) {
          hoverArticle = article;
          armWindowPopover(article);
        }
        return;
      }
      if (!openTimer) return;
      if (!article || article !== hoverArticle) {
        if (!article) cancelPendingWindowPopover();
        return;
      }
      hoverPoint = { x: event.clientX, y: event.clientY };
      armWindowPopover(article);
    });

    on(windowPopover, 'pointerenter', () => {
      clearTimeout(closeTimer);
      closeTimer = null;
    });

    on(windowPopover, 'pointerleave', () => {
      if (getState()) scheduleCloseWindowPopover(180);
    });

    on(windowPopoverList, 'click', async (event) => {
      const row = event.target.closest('.window-row');
      const hwnd = row?.dataset?.hwnd;
      if (!hwnd || !win.dockAPI?.windowAction) return;
      const toolBtn = event.target.closest('.window-tool-btn[data-win-act]');
      if (toolBtn) {
        event.stopPropagation();
        const act = toolBtn.dataset.winAct;
        if (act === 'toggle-topmost') {
          const res = await win.dockAPI.windowAction({
            action: 'toggle-topmost',
            hwnd,
            pinned: toolBtn.classList.contains('is-pinned'),
          }).catch(() => null);
          if (res?.ok) {
            const pinned = res.action === 'pinned';
            toolBtn.classList.toggle('is-pinned', pinned);
            toolBtn.setAttribute('aria-pressed', String(pinned));
            toolBtn.title = pinned ? '取消窗口置顶' : '窗口置顶 (Pin on Top)';
            showToast(pinned ? '已将该窗口置顶' : '已取消窗口置顶');
            setTimeout(() => void refreshOpenWindows(), 180);
          } else if (res?.message) {
            showToast(res.message);
          }
          return;
        }
        if (act === 'set-opacity') {
          const steps = [100, 85, 70, 55];
          const cur = Number(toolBtn.dataset.opacity) || 100;
          const idx = steps.indexOf(cur);
          const nextOp = steps[(idx >= 0 ? idx + 1 : 1) % steps.length];
          const res = await win.dockAPI.windowAction({ action: 'set-opacity', hwnd, opacity: nextOp }).catch(() => null);
          if (res?.ok) {
            toolBtn.dataset.opacity = String(nextOp);
            toolBtn.classList.toggle('is-opacity-dim', nextOp < 100);
            toolBtn.textContent = nextOp < 100 ? `${nextOp}%` : '◐';
            toolBtn.title = `窗口透明度 ${nextOp}%（点击循环切换 100/85/70/55%）`;
            showToast(nextOp < 100 ? `窗口透明度已设为 ${nextOp}%` : '窗口已恢复不透明');
            setTimeout(() => void refreshOpenWindows(), 180);
          } else if (res?.message) {
            showToast(res.message);
          }
          return;
        }
        closeWindowPopover();
        const res = await win.dockAPI.windowAction({ action: act, hwnd }).catch(() => null);
        if (res?.ok) {
          const labelMap = {
            'snap-left': '已贴靠左半屏', 'snap-right': '已贴靠右半屏', 'snap-center': '已居中排列',
            'snap-top': '已贴靠上半屏', 'snap-bottom': '已贴靠下半屏',
            'snap-tl': '已贴靠左上四分屏', 'snap-tr': '已贴靠右上四分屏',
            'snap-bl': '已贴靠左下四分屏', 'snap-br': '已贴靠右下四分屏',
          };
          showToast(labelMap[act] || '已调整窗口布局');
          setTimeout(() => void refreshOpenWindows(), 180);
        } else if (res?.message) {
          showToast(res.message);
        }
        return;
      }
      const muteBtn = event.target.closest('.window-row-mute');
      if (muteBtn) {
        event.stopPropagation();
        const audioPid = Number(muteBtn.dataset.audioPid) || 0;
        if (audioPid <= 0 || !win.dockAPI?.setAppAudioVolume) return;
        const nextMuted = !muteBtn.classList.contains('is-muted');
        for (const b of windowPopoverList.querySelectorAll(`.window-row-mute[data-audio-pid="${audioPid}"]`)) {
          paintInlineWindowMuteBtn(b, nextMuted);
        }
        const res = await win.dockAPI.setAppAudioVolume(audioPid, null, nextMuted).catch(() => null);
        if (res?.sessions) {
          const updated = res.sessions.find(s => Number(s?.pid) === audioPid);
          if (updated) {
            for (const b of windowPopoverList.querySelectorAll(`.window-row-mute[data-audio-pid="${audioPid}"]`)) {
              paintInlineWindowMuteBtn(b, updated.muted);
            }
          }
        }
        return;
      }
      if (event.target.closest('.window-row-close')) {
        const res = await win.dockAPI.windowAction({ action: 'close', hwnd }).catch(() => null);
        if (res?.ok) {
          row.remove();
          if (!windowPopoverList.children.length) closeWindowPopover();
          else windowPopoverCount.textContent = String(windowPopoverList.children.length);
          setTimeout(() => void refreshOpenWindows(), 240);
        } else if (res?.message) {
          showToast(res.message);
        }
        return;
      }
      closeWindowPopover();
      const res = await win.dockAPI.windowAction({ action: 'activate', hwnd }).catch(() => null);
      if (!res?.ok && res?.message) showToast(res.message);
      else setTimeout(() => void refreshOpenWindows(), 180);
    });

    on(windowPopoverTile, 'click', async () => {
      const openWindowsByExe = getOpenWindowsByExe();
      const curState = getState();
      const liveGroup = curState?.exeKey ? openWindowsByExe.get(curState.exeKey) : null;
      const hwnds = (liveGroup?.windows?.length
        ? liveGroup.windows.map(w => w.hwnd)
        : [...windowPopoverList.querySelectorAll('.window-row[data-hwnd]')].map(r => r.dataset.hwnd)
      ).filter(Boolean).slice(0, 4);
      if (hwnds.length < 2 || !win.dockAPI?.windowAction) return;
      closeWindowPopover();
      const res = await win.dockAPI.windowAction({ action: 'tile', hwnds }).catch(() => null);
      if (res?.ok) {
        showToast(`已并排平铺 ${res.closed || hwnds.length} 个窗口`);
        setTimeout(() => void refreshOpenWindows(), 220);
      } else {
        showToast(res?.message || '无法并排平铺这些窗口');
      }
    });

    on(windowPopoverFocus, 'click', async () => {
      const openWindowsByExe = getOpenWindowsByExe();
      const exeKey = getState()?.exeKey || '';
      const liveGroup = exeKey ? openWindowsByExe.get(exeKey) : null;
      const hwnd = liveGroup?.windows?.[0]?.hwnd
        || windowPopoverList.querySelector('.window-row[data-hwnd]')?.dataset?.hwnd
        || '';
      if (!win.dockAPI?.windowAction) return;
      closeWindowPopover();
      const res = await win.dockAPI.windowAction({ action: 'minimize-others', target: exeKey, hwnd }).catch(() => null);
      if (res?.ok) {
        const n = Number(res.closed) || 0;
        showToast(n > 0 ? `专注模式：已最小化其余 ${n} 个窗口` : '当前已是唯一可见应用窗口');
        setTimeout(() => void refreshOpenWindows(), 220);
      } else {
        showToast(res?.message || '无法切换到专注模式');
      }
    });

    on(windowPopoverNew, 'click', async () => {
      const curState = getState();
      const target = curState?.target;
      const itemId = curState?.itemId;
      closeWindowPopover();
      if (itemId) { void openItem(itemId, { direct: true, forceNew: true }); return; }
      if (!target || !win.dockAPI?.openTarget) return;
      try {
        const res = await win.dockAPI.openTarget(target);
        if (!res?.ok) showToast(res?.message || '暂时无法打开新窗口');
        else setTimeout(() => void refreshOpenWindows(), 450);
      } catch { showToast('暂时无法打开新窗口'); }
    });

    on(doc, 'pointerdown', (event) => {
      if (!windowPopover || windowPopover.hidden) return;
      if (event.target.closest('#windowPopover') || event.target.closest('.dock')) return;
      closeWindowPopover();
    });

    function dispose() {
      clearTimeout(openTimer);
      clearTimeout(closeTimer);
      clearTimeout(popoverShrinkTimer);
      openTimer = null;
      closeTimer = null;
      popoverShrinkTimer = null;
      for (const fn of cleanups.splice(0)) {
        try { fn(); } catch {}
      }
    }

    return {
      windowPreviewMode,
      useStandaloneWindowPreview,
      getArticleWindowContext,
      positionWindowPopover,
      buildStandalonePreviewRequest,
      renderWindowPopover,
      openWindowPopover,
      closeWindowPopover,
      scheduleCloseWindowPopover,
      cancelPendingWindowPopover,
      armWindowPopover,
      getState,
      dispose,
    };
  }

  const api = {
    createWindowPopoverUI,
    matchWindowAudioSession,
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  global.lumeWindowPopoverUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
