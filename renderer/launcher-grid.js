(function initLauncherGrid(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.launcherGrid = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const KNOWN_ASPECTS = [
    { ratio: 32 / 9, label: '32:9' },
    { ratio: 21 / 9, label: '21:9' },
    { ratio: 16 / 9, label: '16:9' },
    { ratio: 16 / 10, label: '16:10' },
    { ratio: 3 / 2, label: '3:2' },
    { ratio: 4 / 3, label: '4:3' },
    { ratio: 1, label: '1:1' },
    { ratio: 3 / 4, label: '3:4' },
    { ratio: 2 / 3, label: '2:3' },
    { ratio: 10 / 16, label: '10:16' },
    { ratio: 9 / 16, label: '9:16' },
    { ratio: 9 / 21, label: '9:21' },
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function gcd(a, b) {
    let x = Math.abs(Math.round(a)) || 1;
    let y = Math.abs(Math.round(b)) || 1;
    while (y) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x || 1;
  }

  function describeAspectRatio(width, height) {
    const w = Number(width);
    const h = Number(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return '16:9';
    const ratio = w / h;
    let best = null;
    for (const candidate of KNOWN_ASPECTS) {
      const diff = Math.abs(ratio - candidate.ratio) / candidate.ratio;
      if (diff <= 0.055 && (!best || diff < best.diff)) {
        best = { label: candidate.label, diff };
      }
    }
    if (best) return best.label;
    const d = gcd(w, h);
    const sw = Math.round(w / d);
    const sh = Math.round(h / d);
    if (sw <= 32 && sh <= 32) return `${sw}:${sh}`;
    if (ratio >= 1) return `${Math.round(ratio * 10)}:${10}`;
    return `10:${Math.round((1 / ratio) * 10)}`;
  }

  /**
   * Computes a uniform full-screen Launchpad grid matched to the user's display aspect ratio,
   * filling the available grid area completely with cell-proportional icon scaling (20%–80%).
   */
  function computeAspectGrid({
    gridWidth = 1280,
    gridHeight = 720,
    screenWidth = 0,
    screenHeight = 0,
    gridMode = 'auto',
    cols: customCols = 8,
    rows: customRows = 5,
    iconScale = 48,
    density = 'standard',
  } = {}) {
    const safeGridW = Math.max(240, Number(gridWidth) || 1280);
    const safeGridH = Math.max(200, Number(gridHeight) || 720);
    const hasScreen = Number(screenWidth) > 0 && Number(screenHeight) > 0;
    const refW = hasScreen ? Number(screenWidth) : safeGridW;
    const refH = hasScreen ? Number(screenHeight) : safeGridH;
    const screenRatio = clamp(refW / refH, 0.4, 4.0);
    const aspectLabel = describeAspectRatio(refW, refH);
    const mode = gridMode === 'custom' ? 'custom' : 'auto';
    const normDensity = density === 'compact' || density === 'list' ? density : 'standard';
    const isCompact = normDensity === 'compact';
    const scalePct = Math.round(clamp(Number(iconScale) || 48, 20, 80));

    let cols;
    let rows;
    if (mode === 'custom') {
      cols = Math.round(clamp(Number(customCols) || 8, 4, 16));
      rows = Math.round(clamp(Number(customRows) || 5, 3, 9));
    } else if (screenRatio >= 1) {
      // Landscape / ultrawide: choose comfortable rows for viewport height, then derive
      // columns directly from the display's aspect ratio so cols:rows mirrors screen ratio
      // (e.g. 16:9 -> 9x5 or compact 12x7, 16:10 -> 8x5, 21:9 -> 12x5, 32:9 -> 16x5).
      const baseRows = safeGridH >= 1120 ? 6 : safeGridH >= 740 ? 5 : safeGridH >= 480 ? 4 : 3;
      rows = isCompact ? Math.min(9, baseRows + (safeGridH >= 480 ? 2 : 1)) : baseRows;
      cols = Math.round(clamp(Math.round(rows * screenRatio), isCompact ? 5 : 4, 16));
      // Guard against cramped columns on small or split windows while preserving aspect feel.
      const maxFitCols = Math.max(3, Math.floor(safeGridW / (isCompact ? 68 : 86)));
      if (cols > maxFitCols) {
        cols = maxFitCols;
        rows = Math.round(clamp(Math.round(cols / screenRatio), 3, 9));
      }
    } else {
      // Portrait monitor: derive columns from width and expand rows along portrait ratio.
      cols = Math.round(clamp(Math.round(safeGridW / (isCompact ? 128 : 165)), 3, isCompact ? 7 : 6));
      rows = Math.round(clamp(Math.round(cols / screenRatio), 4, isCompact ? 11 : 9));
      const maxFitRows = Math.max(3, Math.floor(safeGridH / (isCompact ? 72 : 92)));
      if (rows > maxFitRows) {
        rows = maxFitRows;
        cols = Math.round(clamp(Math.round(rows * screenRatio), 3, 8));
      }
    }

    const cellWidth = safeGridW / cols;
    const cellHeight = safeGridH / rows;
    const cellMin = Math.min(cellWidth, cellHeight);
    const labelLines = scalePct >= 72 || cellHeight < (isCompact ? 80 : 96) ? 1 : 2;
    const labelReserve = isCompact
      ? (labelLines === 1 ? 22 : 34)
      : (labelLines === 1 ? 26 : 42);
    const maxSafeIcon = Math.max(20, Math.floor(Math.min(cellWidth - (isCompact ? 8 : 12), cellHeight - labelReserve)));
    const effectiveScale = isCompact ? scalePct * 0.88 : scalePct;
    const iconPx = Math.round(clamp(cellMin * (effectiveScale / 100), 20, maxSafeIcon));
    const fontPx = isCompact
      ? Math.round(clamp(10.5 + (cellMin - 84) * 0.02, 11, 13))
      : Math.round(clamp(11 + (cellMin - 96) * 0.024, 11, 14));

    return {
      mode,
      density: normDensity,
      cols,
      rows,
      pageSize: cols * rows,
      cellWidth: Math.round(cellWidth * 10) / 10,
      cellHeight: Math.round(cellHeight * 10) / 10,
      iconPx,
      fontPx,
      labelLines,
      scalePct,
      aspectLabel,
    };
  }

  return { describeAspectRatio, computeAspectGrid };
});
