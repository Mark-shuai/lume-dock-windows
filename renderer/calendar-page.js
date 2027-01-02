(() => {
  'use strict';

  const invoke = (cmd, args) => window.__TAURI__?.core?.invoke?.(cmd, args);
  const eventApi = window.__TAURI__?.event;

  const shellEl = document.querySelector('#calShell');
  const cardEl = document.querySelector('#calCard');
  const monthLabelEl = document.querySelector('#calMonthLabel');
  const lunarSummaryEl = document.querySelector('#calLunarSummary');
  const weekdaysEl = document.querySelector('#calWeekdays');
  const gridEl = document.querySelector('#calGrid');
  const footerHintEl = document.querySelector('#calFooterHint');
  const prevBtn = document.querySelector('#calPrevMonthBtn');
  const todayBtn = document.querySelector('#calTodayBtn');
  const nextBtn = document.querySelector('#calNextMonthBtn');
  const openSettingsBtn = document.querySelector('#calOpenSettingsBtn');

  let state = { lang: 'zh-CN' };
  let viewYear = new Date().getFullYear();
  let viewMonth = new Date().getMonth();
  let lastWheelAt = 0;
  let enterRafId = 0;
  let activeCloseGen = 0;
  let closeTimerId = 0;

  function prefersReducedMotion() {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch {
      return false;
    }
  }

  function pickContrastInk(hex) {
    const m = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
    if (!m) return '#ffffff';
    const r = parseInt(m[1], 16) / 255;
    const g = parseInt(m[2], 16) / 255;
    const b = parseInt(m[3], 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.62 ? '#111827' : '#ffffff';
  }

  function clampNum(val, min, max, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  }

  function applyThemeAndOrigin(payload) {
    const p = payload && typeof payload === 'object' ? payload : {};
    const theme = p.theme === 'light' ? 'light' : 'dark';
    const glass = ['classic', 'liquid', 'acrylic'].includes(p.glassStyle) ? p.glassStyle : 'classic';
    const texture = ['none', 'aurora', 'sunset', 'ocean', 'cyber', 'paper', 'custom'].includes(p.glassTexture)
      ? p.glassTexture
      : 'none';
    const accent = /^#[a-f\d]{6}$/i.test(String(p.accentColor || '')) ? p.accentColor : '#0A84FF';
    const pos = ['bottom', 'top', 'left', 'right'].includes(p.dockPosition) ? p.dockPosition : 'bottom';
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.glassStyle = glass;
    root.dataset.glassTexture = texture;
    root.style.setProperty('--primary', accent);
    root.style.setProperty('--on-primary', pickContrastInk(accent));
    if (texture === 'custom') {
      if (/^#[a-f\d]{6}$/i.test(String(p.dockGradientStart || ''))) {
        root.style.setProperty('--dock-grad-start', p.dockGradientStart);
      }
      if (/^#[a-f\d]{6}$/i.test(String(p.dockGradientEnd || ''))) {
        root.style.setProperty('--dock-grad-end', p.dockGradientEnd);
      }
      const angle = Number(p.dockGradientAngle);
      if (Number.isFinite(angle)) {
        root.style.setProperty('--dock-grad-angle', `${Math.max(0, Math.min(360, Math.round(angle)))}deg`);
      }
    }

    // Bind exact transform-origin & elliptical pill launch proportions to the Dock clock anchor
    const defaultOx = pos === 'left' ? 0 : pos === 'right' ? 100 : 50;
    const defaultOy = pos === 'bottom' ? 100 : pos === 'top' ? 0 : 50;
    const ox = clampNum(p.originX, 0, 100, defaultOx);
    const oy = clampNum(p.originY, 0, 100, defaultOy);
    const anchorW = clampNum(p.anchorWidth, 24, 320, 110);
    const anchorH = clampNum(p.anchorHeight, 24, 220, 52);
    const isSide = pos === 'left' || pos === 'right';
    const fromSx = isSide
      ? clampNum(anchorW / 308, 0.16, 0.34, 0.22)
      : clampNum(anchorW / 308, 0.26, 0.52, 0.36);
    const fromSy = isSide
      ? clampNum(anchorH / 356, 0.18, 0.42, 0.26)
      : clampNum(anchorH / 358, 0.13, 0.28, 0.18);
    const slideX = pos === 'left' ? '-26px' : pos === 'right' ? '26px' : '0px';
    const slideY = pos === 'bottom' ? '26px' : pos === 'top' ? '-26px' : '0px';

    root.style.setProperty('--origin-x', `${ox.toFixed(1)}%`);
    root.style.setProperty('--origin-y', `${oy.toFixed(1)}%`);
    root.style.setProperty('--cal-from-x', slideX);
    root.style.setProperty('--cal-from-y', slideY);
    root.style.setProperty('--cal-from-sx', fromSx.toFixed(3));
    root.style.setProperty('--cal-from-sy', fromSy.toFixed(3));

    document.body.dataset.dockPosition = pos;
    root.lang = p.lang === 'en-US' ? 'en-US' : 'zh-CN';
  }

  function cancelPendingMotion() {
    if (enterRafId) {
      cancelAnimationFrame(enterRafId);
      enterRafId = 0;
    }
    if (closeTimerId) {
      clearTimeout(closeTimerId);
      closeTimerId = 0;
    }
    activeCloseGen = 0;
  }

  function primeClosedPose() {
    if (!cardEl) return;
    cardEl.classList.remove('is-entering', 'is-closing');
    cardEl.classList.add('is-primed');
  }

  function playEnterAnimation() {
    if (!cardEl) return;
    cancelPendingMotion();
    primeClosedPose();
    // Flush primed compressed oval pose so the spring bloom always starts cleanly at 0%
    void cardEl.offsetWidth;
    enterRafId = requestAnimationFrame(() => {
      enterRafId = 0;
      cardEl.classList.remove('is-primed', 'is-closing');
      cardEl.classList.add('is-entering');
    });
  }

  function completeClose(gen) {
    if (!gen || gen !== activeCloseGen) return;
    cancelPendingMotion();
    primeClosedPose();
    void invoke('cmd_calendar_close_done', { animGen: gen })?.catch?.(() => {});
  }

  function playCloseAnimation(gen) {
    const targetGen = Number(gen) || 0;
    if (!cardEl) {
      void invoke('cmd_calendar_close_done', { animGen: targetGen })?.catch?.(() => {});
      return;
    }
    cancelPendingMotion();
    activeCloseGen = targetGen;
    cardEl.classList.remove('is-primed', 'is-entering');
    void cardEl.offsetWidth;
    cardEl.classList.add('is-closing');
    const fallbackMs = prefersReducedMotion() ? 110 : 235;
    closeTimerId = window.setTimeout(() => completeClose(targetGen), fallbackMs);
  }

  function renderCalendar() {
    const cal = window.lumeCalendar;
    if (!cal || !gridEl) return;
    const today = new Date();
    const isEn = state?.lang === 'en-US';

    if (monthLabelEl) {
      monthLabelEl.textContent = isEn
        ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(new Date(viewYear, viewMonth, 1))
        : `${viewYear}年${viewMonth + 1}月`;
    }
    const todayLunar = cal.getLunarInfo(today);
    if (lunarSummaryEl) {
      lunarSummaryEl.textContent = todayLunar.month
        ? `${todayLunar.yearName ? `${todayLunar.yearName}年 ` : ''}${todayLunar.month}${todayLunar.dayText}${todayLunar.festival ? ` · ${todayLunar.festival}` : ''}`
        : '';
    }
    if (weekdaysEl) {
      const names = isEn ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['一', '二', '三', '四', '五', '六', '日'];
      [...weekdaysEl.children].forEach((span, idx) => {
        span.textContent = names[idx] || '';
      });
    }
    if (prevBtn) {
      prevBtn.title = isEn ? 'Previous month' : '上个月';
      prevBtn.setAttribute('aria-label', prevBtn.title);
    }
    if (todayBtn) {
      todayBtn.textContent = isEn ? 'Now' : '今';
      todayBtn.title = isEn ? 'Back to today' : '回到今天';
    }
    if (nextBtn) {
      nextBtn.title = isEn ? 'Next month' : '下个月';
      nextBtn.setAttribute('aria-label', nextBtn.title);
    }
    if (footerHintEl) {
      footerHintEl.textContent = isEn ? 'Lunar & Holidays' : '农历 & 传统节日';
    }
    if (openSettingsBtn) {
      openSettingsBtn.textContent = isEn ? 'Date & Time' : '系统日期设置';
    }

    const { cells } = cal.buildMonthGrid(viewYear, viewMonth, today);
    const frag = document.createDocumentFragment();
    for (const c of cells) {
      const el = document.createElement('div');
      el.className = `cal-cell${c.inMonth ? '' : ' is-outside'}${c.isToday ? ' is-today' : ''}${c.isWeekend ? ' is-weekend' : ''}${c.lunar.isFestival ? ' is-festival' : ''}`;
      el.setAttribute('role', 'gridcell');
      const daySpan = document.createElement('span');
      daySpan.className = 'cal-day';
      daySpan.textContent = String(c.day);
      const subSpan = document.createElement('span');
      subSpan.className = 'cal-sub';
      subSpan.textContent = c.lunar.subLabel || '';
      el.append(daySpan, subSpan);
      frag.appendChild(el);
    }
    gridEl.replaceChildren(frag);
  }

  function shiftMonth(delta) {
    viewMonth += delta;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    } else if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
  }

  function resetToToday() {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    renderCalendar();
  }

  function applyPayload(payload, animate = true) {
    if (payload && typeof payload === 'object') {
      state = { ...state, ...payload };
    }
    applyThemeAndOrigin(state);
    resetToToday();
    if (animate) {
      playEnterAnimation();
    } else {
      cancelPendingMotion();
      primeClosedPose();
    }
  }

  cardEl?.addEventListener('animationend', (event) => {
    if (event.target !== cardEl) return;
    if (activeCloseGen && (event.animationName === 'cal-genie-out' || event.animationName === 'cal-fade-out')) {
      completeClose(activeCloseGen);
    }
  });

  // Clicking the transparent launch runway outside the card dismisses symmetrically back into the clock pill
  shellEl?.addEventListener('pointerdown', (event) => {
    if (event.target === shellEl) {
      void invoke('cmd_hide_calendar_popover')?.catch?.(() => {});
    }
  });

  prevBtn?.addEventListener('click', () => shiftMonth(-1));
  nextBtn?.addEventListener('click', () => shiftMonth(1));
  todayBtn?.addEventListener('click', () => resetToToday());
  openSettingsBtn?.addEventListener('click', () => {
    void invoke('cmd_open_target', { target: 'ms-settings:dateandtime' })?.catch?.(() => {});
    void invoke('cmd_hide_calendar_popover')?.catch?.(() => {});
  });

  gridEl?.addEventListener('wheel', (event) => {
    const now = performance.now();
    if (now - lastWheelAt < 180) return;
    if (Math.abs(event.deltaY) < 8) return;
    lastWheelAt = now;
    event.preventDefault();
    shiftMonth(event.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      void invoke('cmd_hide_calendar_popover')?.catch?.(() => {});
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      shiftMonth(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      shiftMonth(1);
    } else if (event.key === 'Home' || event.key === 't' || event.key === 'T') {
      event.preventDefault();
      resetToToday();
    }
  });

  async function init() {
    try {
      const initial = await invoke('cmd_get_calendar_state');
      applyPayload(initial, false);
    } catch {
      applyPayload(null, false);
    }
    try {
      await eventApi?.listen?.('calendar:update', (ev) => {
        applyPayload(ev?.payload, true);
      });
    } catch {}
    try {
      await eventApi?.listen?.('calendar:closing', (ev) => {
        playCloseAnimation(ev?.payload);
      });
    } catch {}
    requestAnimationFrame(async () => {
      try {
        const shouldPlay = await invoke('cmd_calendar_ready');
        if (shouldPlay) playEnterAnimation();
      } catch {
        playEnterAnimation();
      }
    });
  }

  void init();
})();
