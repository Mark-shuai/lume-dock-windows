window.createDockMotion = function createDockMotion(row) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = null;
  let pointer = null;
  let cells = [];
  let scales = [];
  let velocities = [];
  let offsets = [];
  let lastTime = null;
  let overflowFrame = null;
  let metrics = [];
  let metricsDirty = true;
  let cachedRowRect = null;
  let cachedMaxScroll = 0;
  let radius = 95;
  let rowSpan = 1;
  let glassInsetTotal = 148;
  let wanted = [];
  let extra = [];
  let appliedStyles = [];
  let lastGlassExpansion = '';
  let nativeVisible = true;
  let visible = !document.hidden;
  let maxScale = 1.62;
  let rangePct = 100;
  let speedPct = 100;
  let liftPx = 0;
  let spring = false;
  let curve = 'gaussian';
  const dock = row.closest('.dock');
  function isVertical() {
    const pos = document.body?.dataset?.dockPosition;
    return pos === 'left' || pos === 'right';
  }
  let lastVertical = isVertical();
  function applyCellVars(cell, index, s, x, l, r) {
    let prev = appliedStyles[index];
    if (!prev) {
      prev = { s: '', x: '', l: '', r: '' };
      appliedStyles[index] = prev;
    }
    if (prev.s !== s) { prev.s = s; cell.style.setProperty('--dock-scale', s); }
    if (prev.x !== x) { prev.x = x; cell.style.setProperty('--dock-shift', x); }
    if (prev.l !== l) { prev.l = l; cell.style.setProperty('--dock-lift', l); }
    if (prev.r !== r) { prev.r = r; cell.style.setProperty('--icon-rise', r); }
  }
  let lastHovering = false;
  function setHovering(next) {
    const v = Boolean(next);
    if (v === lastHovering) return;
    lastHovering = v;
    dock?.classList?.toggle('is-hovering', v);
  }
  function applyGlassExpansion(val) {
    if (lastGlassExpansion === val) return;
    lastGlassExpansion = val;
    dock.style.setProperty('--glass-expansion', val);
  }
  function syncOverflow() {
    const vertical = isVertical();
    if (vertical !== lastVertical) {
      lastVertical = vertical;
      row.scrollLeft = 0;
      row.scrollTop = 0;
      dock.style.width = '';
      dock.style.height = '';
      applyGlassExpansion('0px');
      cells.forEach((cell, index) => {
        scales[index] = 1; velocities[index] = 0; offsets[index] = 0;
        applyCellVars(cell, index, '1', '0px', '0px', '0px');
      });
    }
    const rowStyle = getComputedStyle(row);
    const dockStyle = getComputedStyle(dock);
    const dockMaxRaw = String(vertical ? dockStyle.maxHeight : dockStyle.maxWidth || '').trim();
    const dockMaxPrimary = dockMaxRaw.endsWith('px') ? parseFloat(dockMaxRaw) : NaN;
    const gap = parseFloat(vertical ? rowStyle.rowGap : rowStyle.columnGap) || 0;
    const padStart = parseFloat(vertical ? rowStyle.paddingTop : rowStyle.paddingLeft);
    const padEnd = parseFloat(vertical ? rowStyle.paddingBottom : rowStyle.paddingRight);
    const sidePadTotal = (Number.isFinite(padStart) ? padStart : 96) + (Number.isFinite(padEnd) ? padEnd : 96);
    let visibleCount = 0;
    let contentSpan = 0;
    for (const cell of cells) {
      if (cell.hidden) continue;
      const boxPrimary = vertical ? cell.offsetHeight : cell.offsetWidth;
      if (boxPrimary === 0 && (vertical ? cell.offsetWidth : cell.offsetHeight) === 0) continue;
      visibleCount++;
      let primary = boxPrimary;
      let mStart = 0;
      let mEnd = 0;
      if (cell.classList.contains('dock-clock-item')) {
        const btn = cell.querySelector('.dock-clock-btn');
        if (btn) {
          const bBox = vertical ? btn.offsetHeight : btn.offsetWidth;
          if (bBox > primary) primary = bBox;
        }
      }
      if (cell.classList.contains('launcher-dock-item') || cell.classList.contains('dock-footer')) {
        const style = getComputedStyle(cell);
        mStart = parseFloat(vertical ? style.marginTop : style.marginLeft) || 0;
        mEnd = parseFloat(vertical ? style.marginBottom : style.marginRight) || 0;
      }
      contentSpan += primary + mStart + mEnd;
    }
    contentSpan += Math.max(0, visibleCount - 1) * gap;
    const shell = dock.parentElement;
    const shellW = (shell && shell.clientWidth) || window.innerWidth || 0;
    const shellH = (shell && shell.clientHeight) || window.innerHeight || 0;
    // Pure Read-Then-Write: decide scrollability against pre-read container bounds without forcing
    // a synchronous reflow after writing `dock.style.width` / `dock.style.height`.
    if (vertical) {
      dock.style.width = '';
      if (shellW > 0 && shellH > 0 && shellW > shellH + 20) {
        dock.style.height = '';
        row.classList.remove('is-scrollable');
        dock?.classList?.remove('is-scrollable');
        if (row.scrollTop !== 0) row.scrollTop = 0;
      } else {
        const rawAvailH = shellH || dock.clientHeight || 0;
        const availH = (Number.isFinite(dockMaxPrimary) && dockMaxPrimary > 0 && rawAvailH > 0)
          ? Math.min(rawAvailH, dockMaxPrimary)
          : (rawAvailH || (Number.isFinite(dockMaxPrimary) ? dockMaxPrimary : 0));
        const scrollable = availH > 0 && contentSpan + sidePadTotal > availH + 1;
        dock.style.height = scrollable ? '100%' : `${Math.ceil(contentSpan + sidePadTotal)}px`;
        row.classList.toggle('is-scrollable', scrollable);
        dock?.classList?.toggle('is-scrollable', scrollable);
        if (!scrollable && row.scrollTop !== 0) row.scrollTop = 0;
      }
    } else {
      dock.style.height = '';
      if (shellW > 0 && shellH > 0 && shellH > shellW + 20) {
        dock.style.width = `${Math.ceil(contentSpan + sidePadTotal)}px`;
        row.classList.remove('is-scrollable');
        dock?.classList?.remove('is-scrollable');
        if (row.scrollLeft !== 0) row.scrollLeft = 0;
      } else {
        const availW = (Number.isFinite(dockMaxPrimary) && dockMaxPrimary > 0 && shellW > 0)
          ? Math.min(shellW, dockMaxPrimary)
          : (shellW || (Number.isFinite(dockMaxPrimary) ? dockMaxPrimary : 0));
        const scrollable = availW > 0 && contentSpan + sidePadTotal > availW + 1;
        dock.style.width = `${Math.ceil(contentSpan + sidePadTotal)}px`;
        row.classList.toggle('is-scrollable', scrollable);
        dock?.classList?.toggle('is-scrollable', scrollable);
        if (!scrollable && row.scrollLeft !== 0) row.scrollLeft = 0;
      }
    }
    metricsDirty = true;
  }
  function measure() {
    const vertical = isVertical();
    const rs = getComputedStyle(row);
    const baseRadius = parseFloat(rs.getPropertyValue('--icon-size')) * 1.484375 || 95;
    radius = Math.max(40, baseRadius * (rangePct / 100));
    rowSpan = vertical ? row.clientHeight : row.clientWidth;
    cachedMaxScroll = vertical
      ? Math.max(0, row.scrollHeight - row.clientHeight)
      : Math.max(0, row.scrollWidth - row.clientWidth);
    const padStart = parseFloat(vertical ? rs.paddingTop : rs.paddingLeft);
    const padEnd = parseFloat(vertical ? rs.paddingBottom : rs.paddingRight);
    const padX = parseFloat(rs.getPropertyValue('--dock-pad-x'));
    const pS = Number.isFinite(padStart) ? padStart : 96;
    const pE = Number.isFinite(padEnd) ? padEnd : 96;
    const pX = Number.isFinite(padX) ? padX : 14;
    glassInsetTotal = Math.max(8, Math.max(4, pS - 8 - pX) + Math.max(4, pE - 8 - pX));
    metrics = cells.map(cell => ({
      center: vertical ? (cell.offsetTop + cell.offsetHeight / 2) : (cell.offsetLeft + cell.offsetWidth / 2),
      span: vertical ? cell.offsetHeight : cell.offsetWidth,
      cross: vertical ? cell.offsetWidth : cell.offsetHeight,
      separator: cell.classList.contains('dock-separator') || cell.classList.contains('dock-tray-stack'),
    }));
    cachedRowRect = row.getBoundingClientRect();
    metricsDirty = false;
  }
  const scheduleResizeSync = () => {
    metricsDirty = true;
    cachedRowRect = null;
    if (!visible || overflowFrame !== null) return;
    overflowFrame = requestAnimationFrame(() => { overflowFrame = null; syncOverflow(); schedule(); });
  };
  const resizeObserver = new ResizeObserver(scheduleResizeSync);
  resizeObserver.observe(row);
  if (dock?.parentElement) resizeObserver.observe(dock.parentElement);
  window.addEventListener?.('resize', scheduleResizeSync);
  function enabled() { return !reduced.matches && !document.body.classList.contains('no-magnify'); }
  function tick(time) {
    frame = null;
    if (metricsDirty) measure();
    const vertical = isVertical();
    const canMove = enabled();
    const elapsed = lastTime === null ? 1000 / 60 : Math.min(100, time - lastTime);
    lastTime = time;
    const speedFactor = speedPct / 100;
    const baseDecay = Math.pow(.78, speedFactor);
    const easing = canMove ? 1 - Math.pow(baseDecay, elapsed / (1000 / 60)) : 1;
    const dt = Math.min(0.032, elapsed / 1000);
    const stiffness = 240 * speedFactor * speedFactor;
    const damping = 2 * 0.64 * Math.sqrt(stiffness);
    const rect = (cachedRowRect && cachedRowRect.width > 0 && cachedRowRect.height > 0)
      ? cachedRowRect
      : (cachedRowRect = row.getBoundingClientRect());
    const center = pointer === null ? null : (vertical ? (pointer - rect.top + row.scrollTop) : (pointer - rect.left + row.scrollLeft));
    let total = 0;
    for (let index = 0; index < cells.length; index++) {
      const distance = center === null || !canMove || metrics[index].separator ? Infinity : Math.abs(center - metrics[index].center);
      const norm = distance / radius;
      const falloff = !Number.isFinite(norm)
        ? 0
        : (curve === 'wide'
          ? Math.exp(-Math.pow(norm * 0.85, 1.55))
          : (curve === 'sharp' ? Math.exp(-Math.pow(norm * 1.28, 2.8)) : Math.exp(-Math.pow(norm, 2))));
      wanted[index] = 1 + (maxScale - 1) * falloff;
      extra[index] = (wanted[index] - 1) * metrics[index].span;
      total += extra[index];
    }
    let prefix = 0;
    let settling = false;
    const liftDenom = Math.max(0.2, maxScale - 1);
    cells.forEach((cell, index) => {
      const targetOffset = prefix + extra[index] / 2 - total / 2;
      prefix += extra[index];
      if (canMove && spring) {
        const vel = (velocities[index] || 0) + ((wanted[index] - scales[index]) * stiffness - (velocities[index] || 0) * damping) * dt;
        velocities[index] = vel;
        scales[index] = Math.max(0.92, scales[index] + vel * dt);
        offsets[index] += (targetOffset - offsets[index]) * easing;
        if (Math.abs(wanted[index] - scales[index]) <= .001 && Math.abs(vel) <= .002 && Math.abs(targetOffset - offsets[index]) <= .05) {
          scales[index] = wanted[index];
          velocities[index] = 0;
          offsets[index] = targetOffset;
        } else {
          settling = true;
        }
      } else {
        velocities[index] = 0;
        scales[index] += (wanted[index] - scales[index]) * easing;
        offsets[index] += (targetOffset - offsets[index]) * easing;
        if (Math.abs(wanted[index] - scales[index]) <= .001 && Math.abs(targetOffset - offsets[index]) <= .05) {
          scales[index] = wanted[index];
          offsets[index] = targetOffset;
        } else {
          settling = true;
        }
      }
      const lift = liftPx > 0 ? Math.max(0, (scales[index] - 1) / liftDenom) * liftPx : 0;
      applyCellVars(
        cell,
        index,
        scales[index].toFixed(4),
        `${offsets[index].toFixed(2)}px`,
        `${lift.toFixed(2)}px`,
        `${(Math.max(0, scales[index] - 1) * metrics[index].cross + lift).toFixed(2)}px`,
      );
    });
    const expansion = scales.reduce((sum, scale, index) => sum + (scale - 1) * metrics[index].span, 0) * Math.max(0, rowSpan - glassInsetTotal) / Math.max(1, rowSpan) / 2;
    applyGlassExpansion(`${expansion.toFixed(2)}px`);
    // Smooth edge auto-pan while hovering near either end of a scrollable strip.
    if (pointer !== null && row.classList.contains('is-scrollable')) {
      const startEdge = vertical ? rect.top : rect.left;
      const endEdge = vertical ? rect.bottom : rect.right;
      const zone = 34;
      if (Number.isFinite(startEdge) && Number.isFinite(endEdge) && endEdge - startEdge > zone * 3) {
        const maxScroll = cachedMaxScroll;
        const curScroll = vertical ? row.scrollTop : row.scrollLeft;
        let pan = 0;
        if (pointer >= startEdge && pointer < startEdge + zone && curScroll > 0) {
          pan = -((startEdge + zone - pointer) / zone);
        } else if (pointer <= endEdge && pointer > endEdge - zone && curScroll < maxScroll - 1) {
          pan = (pointer - (endEdge - zone)) / zone;
        }
        if (pan !== 0) {
          const step = pan * 260 * (elapsed / 1000);
          autoScrolling = true;
          if (vertical) row.scrollTop = Math.max(0, Math.min(maxScroll, curScroll + step));
          else row.scrollLeft = Math.max(0, Math.min(maxScroll, curScroll + step));
          autoScrolling = false;
          settling = true;
        }
      }
    }
    if (settling) frame = requestAnimationFrame(tick);
    else lastTime = null;
  }
  function schedule() { if (visible && frame === null) frame = requestAnimationFrame(tick); }
  function setVisible(value) {
    nativeVisible = value;
    visible = nativeVisible && !document.hidden;
    if (visible) { syncOverflow(); schedule(); return; }
    if (frame !== null) cancelAnimationFrame(frame);
    if (overflowFrame !== null) cancelAnimationFrame(overflowFrame);
    frame = overflowFrame = lastTime = pointer = null;
    setHovering(false);
    cells.forEach((cell, index) => {
      scales[index] = 1; velocities[index] = 0; offsets[index] = 0;
      applyCellVars(cell, index, '1', '0px', '0px', '0px');
    });
    applyGlassExpansion('0px');
    if (document.activeElement && row.contains?.(document.activeElement)) {
      document.activeElement.blur?.();
    }
  }
  document.addEventListener('visibilitychange', () => setVisible(nativeVisible));
  row.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    setHovering(true);
    const coord = isVertical() ? event.clientY : event.clientX;
    if (pointer !== coord) { pointer = coord; schedule(); }
  });
  row.addEventListener('pointerleave', () => { pointer = null; setHovering(false); schedule(); });
  row.addEventListener('focusin', (event) => {
    if (event.target?.matches && !event.target.matches(':focus-visible')) return;
    const cell = event.target.closest('.dock-item');
    if (cell) {
      setHovering(true);
      const vertical = isVertical();
      if (row.classList.contains('is-scrollable')) {
        if (vertical) {
          const start = cell.offsetTop - 96;
          const end = cell.offsetTop + cell.offsetHeight + 96 - row.clientHeight;
          if (row.scrollTop > start) row.scrollTop = start;
          else if (row.scrollTop < end) row.scrollTop = end;
        } else {
          const start = cell.offsetLeft - 96;
          const end = cell.offsetLeft + cell.offsetWidth + 96 - row.clientWidth;
          if (row.scrollLeft > start) row.scrollLeft = start;
          else if (row.scrollLeft < end) row.scrollLeft = end;
        }
      }
      const rect = cell.getBoundingClientRect();
      pointer = vertical ? (rect.top + rect.height / 2) : (rect.left + rect.width / 2);
      schedule();
    }
  });
  row.addEventListener('focusout', () => { pointer = null; setHovering(false); schedule(); });
  let autoScrolling = false;
  row.addEventListener('scroll', () => { if (!autoScrolling) pointer = null; schedule(); }, { passive: true });
  const handleWheel = event => {
    if (event.defaultPrevented || !row.classList.contains('is-scrollable') || event.ctrlKey || event.metaKey) return;
    const vertical = isVertical();
    if (vertical) {
      const multiplier = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? row.clientHeight : 1;
      row.scrollTop += event.deltaY * multiplier;
      event.preventDefault();
      return;
    }
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const multiplier = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? row.clientWidth : 1;
    row.scrollLeft += event.deltaY * multiplier;
    event.preventDefault();
  };
  row.addEventListener('wheel', handleWheel, { passive: false });
  dock?.addEventListener?.('wheel', handleWheel, { passive: false });
  reduced.addEventListener('change', schedule);
  return {
    setVisible,
    setMaxScale(scale) {
      const num = Number(scale);
      if (!Number.isFinite(num)) return;
      maxScale = Math.max(1.1, Math.min(2.5, num));
      schedule();
    },
    setMotionOptions(opts = {}) {
      if (!opts || typeof opts !== 'object') return;
      if (Number.isFinite(Number(opts.maxScale))) {
        maxScale = Math.max(1.1, Math.min(2.5, Number(opts.maxScale)));
      }
      if (Number.isFinite(Number(opts.rangePct))) {
        const nextRange = Math.max(60, Math.min(160, Number(opts.rangePct)));
        if (nextRange !== rangePct) { rangePct = nextRange; metricsDirty = true; }
      }
      if (Number.isFinite(Number(opts.speedPct))) {
        speedPct = Math.max(50, Math.min(180, Number(opts.speedPct)));
      }
      if (Number.isFinite(Number(opts.liftPx))) {
        liftPx = Math.max(0, Math.min(22, Number(opts.liftPx)));
      }
      if (typeof opts.spring === 'boolean') {
        spring = opts.spring;
        if (!spring) velocities.fill(0);
      }
      if (['gaussian', 'wide', 'sharp'].includes(opts.curve)) {
        curve = opts.curve;
      }
      schedule();
    },
    refresh({ preservePointer = false } = {}) {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
      lastTime = null;
      const keepHover = preservePointer && pointer !== null && isVertical() === lastVertical;
      if (!keepHover) { pointer = null; setHovering(false); }
      const nextCells = [...row.querySelectorAll('.dock-item')];
      const sameLength = keepHover && nextCells.length === cells.length;
      const prevScales = scales;
      const prevVelocities = velocities;
      const prevOffsets = offsets;
      cells = nextCells;
      scales = sameLength ? prevScales.slice() : cells.map(() => 1);
      velocities = sameLength ? prevVelocities.slice() : cells.map(() => 0);
      offsets = sameLength ? prevOffsets.slice() : cells.map(() => 0);
      wanted = new Array(cells.length);
      extra = new Array(cells.length);
      appliedStyles = new Array(cells.length);
      lastGlassExpansion = '';
      syncOverflow();
      schedule();
    },
    syncOverflow,
    hasPointer() { return pointer !== null; },
    reset() { pointer = null; setHovering(false); schedule(); },
  };
};
