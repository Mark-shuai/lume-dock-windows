(() => {
  const overlay = document.getElementById('snapZonesOverlay');

  function zoneLabelsFor(layout, ratio, count, isEn) {
    const r = Math.max(40, Math.min(80, Number(ratio) || 65));
    const rem = 100 - r;
    if (layout === 'thirds') {
      return isEn
        ? [['Left 1/3', '33%'], ['Center 1/3', '34%'], ['Right 1/3', '33%']]
        : [['左 1/3 栏', '33%'], ['中 1/3 栏', '34%'], ['右 1/3 栏', '33%']];
    }
    if (layout === 'ultrawide-3') {
      return isEn
        ? [['Left Wing', '25%'], ['Center Stage', '50%'], ['Right Wing', '25%']]
        : [['左副栏', '25%'], ['中央主屏', '50%'], ['右副栏', '25%']];
    }
    if (layout === 'quad') {
      return isEn
        ? [['Top Left', '2×2'], ['Top Right', '2×2'], ['Bottom Left', '2×2'], ['Bottom Right', '2×2']]
        : [['左上 1/4', '2×2'], ['右上 1/4', '2×2'], ['左下 1/4', '2×2'], ['右下 1/4', '2×2']];
    }
    if (layout === 'stack-2') {
      return isEn
        ? [['Upper Zone', `${r}%`], ['Lower Zone', `${rem}%`]]
        : [['上方主区', `${r}%`], ['下方副区', `${rem}%`]];
    }
    if (layout === 'stack-3') {
      return isEn
        ? [['Top 1/3', '33%'], ['Middle 1/3', '34%'], ['Bottom 1/3', '33%']]
        : [['上 1/3 行', '33%'], ['中 1/3 行', '34%'], ['下 1/3 行', '33%']];
    }
    return isEn
      ? [['Primary Zone', `${r}%`], ['Secondary Zone', `${rem}%`]]
      : [['主工作区', `${r}%`], ['副浏览区', `${rem}%`]];
  }

  function fallbackZones(layout, ratio) {
    const r = Math.max(40, Math.min(80, Number(ratio) || 65));
    if (layout === 'thirds') {
      return [
        { leftPct: 0, topPct: 0, widthPct: 33.33, heightPct: 100 },
        { leftPct: 33.33, topPct: 0, widthPct: 33.34, heightPct: 100 },
        { leftPct: 66.67, topPct: 0, widthPct: 33.33, heightPct: 100 },
      ];
    }
    if (layout === 'ultrawide-3') {
      return [
        { leftPct: 0, topPct: 0, widthPct: 25, heightPct: 100 },
        { leftPct: 25, topPct: 0, widthPct: 50, heightPct: 100 },
        { leftPct: 75, topPct: 0, widthPct: 25, heightPct: 100 },
      ];
    }
    if (layout === 'quad') {
      return [
        { leftPct: 0, topPct: 0, widthPct: 50, heightPct: 50 },
        { leftPct: 50, topPct: 0, widthPct: 50, heightPct: 50 },
        { leftPct: 0, topPct: 50, widthPct: 50, heightPct: 50 },
        { leftPct: 50, topPct: 50, widthPct: 50, heightPct: 50 },
      ];
    }
    if (layout === 'stack-2') {
      return [
        { leftPct: 0, topPct: 0, widthPct: 100, heightPct: r },
        { leftPct: 0, topPct: r, widthPct: 100, heightPct: 100 - r },
      ];
    }
    if (layout === 'stack-3') {
      return [
        { leftPct: 0, topPct: 0, widthPct: 100, heightPct: 33.33 },
        { leftPct: 0, topPct: 33.33, widthPct: 100, heightPct: 33.34 },
        { leftPct: 0, topPct: 66.67, widthPct: 100, heightPct: 33.33 },
      ];
    }
    return [
      { leftPct: 0, topPct: 0, widthPct: r, heightPct: 100 },
      { leftPct: r, topPct: 0, widthPct: 100 - r, heightPct: 100 },
    ];
  }

  function renderSnapZonesOverlay(state) {
    if (!overlay) return;
    const active = Boolean(state && (state.visible ?? state.active));
    overlay.hidden = !active;
    if (!active) {
      overlay.replaceChildren();
      return;
    }
    let isEn = false;
    try {
      const saved = JSON.parse(localStorage.getItem('lume-dock-settings-v1') || '{}');
      isEn = saved.language === 'en-US';
    } catch {}
    const layout = String(state.layout || 'code-browse');
    const ratio = Number(state.ratio) || 65;
    const activeIdx = state.activeIndex !== null && state.activeIndex !== undefined && Number.isFinite(Number(state.activeIndex))
      ? Number(state.activeIndex)
      : -1;
    const zones = Array.isArray(state.zones) && state.zones.length ? state.zones : fallbackZones(layout, ratio);
    const labels = zoneLabelsFor(layout, ratio, zones.length, isEn);
    const pad = 12;
    overlay.replaceChildren();
    zones.forEach((z, idx) => {
      const cell = document.createElement('div');
      cell.className = `snap-zone-cell${idx === activeIdx ? ' is-active' : ''}`;
      cell.style.left = `calc(${Number(z.leftPct) || 0}% + ${pad}px)`;
      cell.style.top = `calc(${Number(z.topPct) || 0}% + ${pad}px)`;
      cell.style.width = `calc(${Number(z.widthPct) || 50}% - ${pad * 2}px)`;
      cell.style.height = `calc(${Number(z.heightPct) || 50}% - ${pad * 2}px)`;
      const [titleText, subText] = labels[idx] || [`Zone ${idx + 1}`, ''];
      const strong = document.createElement('strong');
      strong.textContent = titleText;
      const span = document.createElement('span');
      span.textContent = `${subText}${idx === activeIdx ? (isEn ? ' · Release to Snap' : ' · 松手即吸附') : ''}`;
      cell.append(strong, span);
      overlay.appendChild(cell);
    });
  }

  window.renderSnapZonesOverlay = renderSnapZonesOverlay;
  if (window.__TAURI__?.event?.listen) {
    window.__TAURI__.event.listen('dock:snap-zones-state', (ev) => renderSnapZonesOverlay(ev?.payload));
  } else if (window.dockAPI?.onSnapZonesState) {
    window.dockAPI.onSnapZonesState((state) => renderSnapZonesOverlay(state));
  }
})();
