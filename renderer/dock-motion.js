window.createDockMotion = function createDockMotion(row) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let frame = null;
  let pointer = null;
  let cells = [];
  let scales = [];
  let offsets = [];
  let lastTime = null;
  let overflowFrame = null;
  let metrics = [];
  let metricsDirty = true;
  let radius = 95;
  let rowSpan = 1;
  let wanted = [];
  let extra = [];
  let nativeVisible = true;
  let visible = !document.hidden;
  let maxScale = 1.62;
  const dock = row.closest('.dock');
  const previous = document.getElementById('dockScrollPrev');
  const next = document.getElementById('dockScrollNext');
  function isVertical() {
    const pos = document.body?.dataset?.dockPosition;
    return pos === 'left' || pos === 'right';
  }
  function syncNavigation() {
    const scrollable = row.classList.contains('is-scrollable');
    const vertical = isVertical();
    const pos = vertical ? row.scrollTop : row.scrollLeft;
    const maxPos = vertical ? (row.scrollHeight - row.clientHeight) : (row.scrollWidth - row.clientWidth);
    if (previous) { previous.hidden = !scrollable; previous.disabled = pos <= 1; }
    if (next) { next.hidden = !scrollable; next.disabled = pos >= maxPos - 1; }
  }
  function syncOverflow() {
    const vertical = isVertical();
    const rowStyle = getComputedStyle(row);
    const gap = parseFloat(vertical ? rowStyle.rowGap : rowStyle.columnGap) || 0;
    const contentSpan = cells.reduce((sum, cell) => {
      const style = getComputedStyle(cell);
      const primary = vertical ? cell.offsetHeight : cell.offsetWidth;
      const mStart = parseFloat(vertical ? style.marginTop : style.marginLeft) || 0;
      const mEnd = parseFloat(vertical ? style.marginBottom : style.marginRight) || 0;
      return sum + primary + mStart + mEnd;
    }, 0) + Math.max(0, cells.length - 1) * gap;
    // Measure untransformed content against the original shelf span.
    if (vertical) {
      dock.style.width = '';
      dock.style.height = `${Math.ceil(contentSpan + 192)}px`;
      row.classList.toggle('is-scrollable', contentSpan + 192 > dock.clientHeight + 1);
    } else {
      dock.style.height = '';
      dock.style.width = `${Math.ceil(contentSpan + 192)}px`;
      row.classList.toggle('is-scrollable', contentSpan + 192 > dock.clientWidth + 1);
    }
    metricsDirty = true;
    syncNavigation();
  }
  function measure() {
    const vertical = isVertical();
    radius = parseFloat(getComputedStyle(row).getPropertyValue('--icon-size')) * 1.484375 || 95;
    rowSpan = vertical ? row.clientHeight : row.clientWidth;
    metrics = cells.map(cell => ({
      center: vertical ? (cell.offsetTop + cell.offsetHeight / 2) : (cell.offsetLeft + cell.offsetWidth / 2),
      span: vertical ? cell.offsetHeight : cell.offsetWidth,
      cross: vertical ? cell.offsetWidth : cell.offsetHeight,
      separator: cell.classList.contains('dock-separator'),
    }));
    metricsDirty = false;
  }
  new ResizeObserver(() => {
    metricsDirty = true;
    if (!visible || overflowFrame !== null) return;
    overflowFrame = requestAnimationFrame(() => { overflowFrame = null; syncOverflow(); schedule(); });
  }).observe(row);
  function enabled() { return !reduced.matches && !document.body.classList.contains('no-magnify'); }
  function tick(time) {
    frame = null;
    if (metricsDirty) measure();
    const vertical = isVertical();
    const canMove = enabled();
    const elapsed = lastTime === null ? 1000 / 60 : Math.min(100, time - lastTime);
    lastTime = time;
    const easing = canMove ? 1 - Math.pow(.78, elapsed / (1000 / 60)) : 1;
    const rect = row.getBoundingClientRect();
    const center = pointer === null ? null : (vertical ? (pointer - rect.top + row.scrollTop) : (pointer - rect.left + row.scrollLeft));
    let total = 0;
    for (let index = 0; index < cells.length; index++) {
      const distance = center === null || !canMove || metrics[index].separator ? Infinity : Math.abs(center - metrics[index].center);
      wanted[index] = 1 + (maxScale - 1) * Math.exp(-Math.pow(distance / radius, 2));
      extra[index] = (wanted[index] - 1) * metrics[index].span;
      total += extra[index];
    }
    let prefix = 0;
    let settling = false;
    cells.forEach((cell, index) => {
      const targetOffset = prefix + extra[index] / 2 - total / 2;
      prefix += extra[index];
      scales[index] += (wanted[index] - scales[index]) * easing;
      offsets[index] += (targetOffset - offsets[index]) * easing;
      if (Math.abs(wanted[index] - scales[index]) <= .001 && Math.abs(targetOffset - offsets[index]) <= .05) {
        scales[index] = wanted[index];
        offsets[index] = targetOffset;
      } else {
        settling = true;
      }
      cell.style.setProperty('--dock-scale', scales[index].toFixed(4));
      cell.style.setProperty('--dock-shift', `${offsets[index].toFixed(2)}px`);
      cell.style.setProperty('--icon-rise', `${((scales[index] - 1) * metrics[index].cross).toFixed(2)}px`);
    });
    const expansion = scales.reduce((sum, scale, index) => sum + (scale - 1) * metrics[index].span, 0) * Math.max(0, rowSpan - 148) / Math.max(1, rowSpan) / 2;
    dock.style.setProperty('--glass-expansion', `${expansion.toFixed(2)}px`);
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
    cells.forEach((cell, index) => {
      scales[index] = 1; offsets[index] = 0;
      cell.style.setProperty('--dock-scale', '1');
      cell.style.setProperty('--dock-shift', '0px');
      cell.style.setProperty('--icon-rise', '0px');
    });
    dock.style.setProperty('--glass-expansion', '0px');
  }
  document.addEventListener('visibilitychange', () => setVisible(nativeVisible));
  row.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const coord = isVertical() ? event.clientY : event.clientX;
    if (pointer !== coord) { pointer = coord; schedule(); }
  });
  row.addEventListener('pointerleave', () => { pointer = null; schedule(); });
  row.addEventListener('focusin', (event) => {
    const cell = event.target.closest('.dock-item');
    if (cell) {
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
        syncNavigation();
      }
      const rect = cell.getBoundingClientRect();
      pointer = vertical ? (rect.top + rect.height / 2) : (rect.left + rect.width / 2);
      schedule();
    }
  });
  row.addEventListener('focusout', () => { pointer = null; schedule(); });
  row.addEventListener('scroll', () => { pointer = null; schedule(); syncNavigation(); }, { passive: true });
  const scrollPage = direction => {
    const vertical = isVertical();
    const delta = direction * Math.max(120, (vertical ? row.clientHeight : row.clientWidth) - 192);
    row.scrollBy({ ...(vertical ? { top: delta } : { left: delta }), behavior: reduced.matches ? 'instant' : 'smooth' });
  };
  previous?.addEventListener('click', () => scrollPage(-1));
  next?.addEventListener('click', () => scrollPage(1));
  row.addEventListener('wheel', event => {
    if (!row.classList.contains('is-scrollable') || event.ctrlKey || event.metaKey) return;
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
  }, { passive: false });
  reduced.addEventListener('change', schedule);
  return {
    setVisible,
    setMaxScale(scale) {
      const num = Number(scale);
      if (!Number.isFinite(num)) return;
      maxScale = Math.max(1.2, Math.min(2.0, num));
      schedule();
    },
    refresh() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
      lastTime = null;
      pointer = null;
      cells = [...row.querySelectorAll('.dock-item')];
      scales = cells.map(() => 1);
      offsets = cells.map(() => 0);
      wanted = new Array(cells.length);
      extra = new Array(cells.length);
      syncOverflow();
      schedule();
    },
    reset() { pointer = null; schedule(); },
  };
};
