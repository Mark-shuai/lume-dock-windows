(() => {
  'use strict';

  const invoke = (cmd, args) => window.__TAURI__?.core?.invoke?.(cmd, args);
  const eventApi = window.__TAURI__?.event;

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

  function pickContrastInk(hex) {
    const m = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
    if (!m) return '#ffffff';
    const r = parseInt(m[1], 16) / 255;
    const g = parseInt(m[2], 16) / 255;
    const b = parseInt(m[3], 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.62 ? '#111827' : '#ffffff';
  }

  function applyTheme(payload) {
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
    document.body.dataset.dockPosition = pos;
    root.lang = p.lang === 'en-US' ? 'en-US' : 'zh-CN';
  }

  function replayEnterAnimation() {
    if (!cardEl) return;
    cardEl.classList.remove('is-entering');
    requestAnimationFrame(() => {
      cardEl.classList.add('is-entering');
    });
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
    applyTheme(state);
    resetToToday();
    if (animate) replayEnterAnimation();
  }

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
      applyPayload(initial, true);
    } catch {
      applyPayload(null, true);
    }
    try {
      await eventApi?.listen?.('calendar:update', (ev) => {
        applyPayload(ev?.payload, true);
      });
    } catch {}
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        void invoke('cmd_calendar_ready')?.catch?.(() => {});
      });
    });
  }

  void init();
})();
