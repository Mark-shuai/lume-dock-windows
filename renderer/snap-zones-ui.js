(function initLumeSnapZonesUI(globalScope) {
  'use strict';

  function computeSnapZoneDefs(layout, ratio, isEn) {
    const rem = 100 - ratio;
    if (layout === 'thirds') {
      return [
        { x: 0, y: 0, w: 33.33, h: 100, label: isEn ? 'Left 1/3' : '左 1/3 栏', sub: '33%' },
        { x: 33.33, y: 0, w: 33.34, h: 100, label: isEn ? 'Center 1/3' : '中 1/3 栏', sub: '34%' },
        { x: 66.67, y: 0, w: 33.33, h: 100, label: isEn ? 'Right 1/3' : '右 1/3 栏', sub: '33%' },
      ];
    }
    if (layout === 'ultrawide-3') {
      return [
        { x: 0, y: 0, w: 25, h: 100, label: isEn ? 'Left Wing' : '左副栏', sub: '25%' },
        { x: 25, y: 0, w: 50, h: 100, label: isEn ? 'Center Stage' : '中央主屏', sub: '50%' },
        { x: 75, y: 0, w: 25, h: 100, label: isEn ? 'Right Wing' : '右副栏', sub: '25%' },
      ];
    }
    if (layout === 'quad') {
      return [
        { x: 0, y: 0, w: 50, h: 50, label: isEn ? 'Top Left' : '左上 1/4', sub: '2×2' },
        { x: 50, y: 0, w: 50, h: 50, label: isEn ? 'Top Right' : '右上 1/4', sub: '2×2' },
        { x: 0, y: 50, w: 50, h: 50, label: isEn ? 'Bottom Left' : '左下 1/4', sub: '2×2' },
        { x: 50, y: 50, w: 50, h: 50, label: isEn ? 'Bottom Right' : '右下 1/4', sub: '2×2' },
      ];
    }
    if (layout === 'stack-2') {
      return [
        { x: 0, y: 0, w: 100, h: ratio, label: isEn ? 'Upper Zone' : '上方主区', sub: `${ratio}%` },
        { x: 0, y: ratio, w: 100, h: rem, label: isEn ? 'Lower Zone' : '下方副区', sub: `${rem}%` },
      ];
    }
    if (layout === 'stack-3') {
      return [
        { x: 0, y: 0, w: 100, h: 33.33, label: isEn ? 'Top 1/3' : '上 1/3 行', sub: '33%' },
        { x: 0, y: 33.33, w: 100, h: 33.34, label: isEn ? 'Middle 1/3' : '中 1/3 行', sub: '34%' },
        { x: 0, y: 66.67, w: 100, h: 33.33, label: isEn ? 'Bottom 1/3' : '下 1/3 行', sub: '33%' },
      ];
    }
    return [
      { x: 0, y: 0, w: ratio, h: 100, label: isEn ? 'Primary Zone' : '主开发工作区', sub: `${ratio}%` },
      { x: ratio, y: 0, w: rem, h: 100, label: isEn ? 'Secondary Zone' : '副浏览 / 文档', sub: `${rem}%` },
    ];
  }

  function renderSnapZonesOverlay(state, opts = {}) {
    const overlay = document.querySelector('#snapZonesOverlay');
    if (!overlay) return;
    const active = Boolean(state && (state.visible ?? state.active));
    overlay.hidden = !active;
    if (!active) {
      overlay.replaceChildren();
      return;
    }
    const layout = String(state.layout || 'code-browse');
    const ratio = Math.max(40, Math.min(80, Number(state.ratio) || Number(opts.defaultRatio) || 65));
    const activeIdx = state.activeIndex !== null && state.activeIndex !== undefined && Number.isFinite(Number(state.activeIndex))
      ? Number(state.activeIndex)
      : -1;
    const isEn = opts.isEn === true;
    const defs = computeSnapZoneDefs(layout, ratio, isEn);
    overlay.replaceChildren();
    const pad = 12;
    defs.forEach((z, idx) => {
      const cell = document.createElement('div');
      cell.className = `snap-zone-cell${idx === activeIdx ? ' is-active' : ''}`;
      cell.style.left = `calc(${z.x}% + ${pad}px)`;
      cell.style.top = `calc(${z.y}% + ${pad}px)`;
      cell.style.width = `calc(${z.w}% - ${pad * 2}px)`;
      cell.style.height = `calc(${z.h}% - ${pad * 2}px)`;
      const title = document.createElement('strong');
      title.textContent = z.label;
      const sub = document.createElement('span');
      sub.textContent = `${z.sub}${idx === activeIdx ? (isEn ? ' · Release to Snap' : ' · 松手即吸附') : ''}`;
      cell.append(title, sub);
      overlay.appendChild(cell);
    });
  }

  const api = Object.freeze({ computeSnapZoneDefs, renderSnapZonesOverlay });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (globalScope) {
    globalScope.lumeSnapZonesUI = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
