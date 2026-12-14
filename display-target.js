const DISPLAY_ID_PATTERN = /^id:-?\d{1,20}$/;

function normalizeDisplayMode(value) {
  if (value === 'primary' || value === 'cursor') return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (DISPLAY_ID_PATTERN.test(trimmed)) return trimmed;
  }
  return 'primary';
}

function isValidRect(rect) {
  return Boolean(
    rect
    && Number.isFinite(rect.x)
    && Number.isFinite(rect.y)
    && Number.isFinite(rect.width)
    && Number.isFinite(rect.height)
    && rect.width > 0
    && rect.height > 0,
  );
}

function pointInRect(point, rect) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !isValidRect(rect)) return false;
  return point.x >= rect.x
    && point.x < rect.x + rect.width
    && point.y >= rect.y
    && point.y < rect.y + rect.height;
}

function validDisplays(displays) {
  return Array.isArray(displays)
    ? displays.filter(display => display && isValidRect(display.workArea) && isValidRect(display.bounds))
    : [];
}

function sortDisplays(displays, primaryId) {
  const hasPrimary = primaryId !== undefined && primaryId !== null;
  const primaryKey = hasPrimary ? String(primaryId) : null;
  return validDisplays(displays).slice().sort((a, b) => {
    if (primaryKey !== null) {
      const aPrimary = String(a.id) === primaryKey;
      const bPrimary = String(b.id) === primaryKey;
      if (aPrimary !== bPrimary) return aPrimary ? -1 : 1;
    }
    if (a.bounds.x !== b.bounds.x) return a.bounds.x - b.bounds.x;
    if (a.bounds.y !== b.bounds.y) return a.bounds.y - b.bounds.y;
    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
}

function cleanDisplayLabel(label) {
  if (typeof label !== 'string') return '';
  return label.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 48);
}

function describeDisplays(displays, primaryId) {
  const ordered = sortDisplays(displays, primaryId);
  const hasPrimary = primaryId !== undefined && primaryId !== null;
  const primaryKey = hasPrimary ? String(primaryId) : null;
  return ordered.map((display, index) => {
    const id = display.id !== undefined && display.id !== null ? String(display.id) : String(index + 1);
    const primary = primaryKey !== null ? id === primaryKey : index === 0;
    const width = Math.round(display.bounds.width);
    const height = Math.round(display.bounds.height);
    const scaleRaw = Number(display.scaleFactor);
    const scaleFactor = Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1;
    const model = cleanDisplayLabel(display.label);
    const details = [primary ? '主屏幕' : null, model || null, `${width}×${height}`].filter(Boolean).join(' · ');
    return {
      id,
      key: `id:${id}`,
      primary,
      label: `显示器 ${index + 1}（${details}）`,
      width,
      height,
      scaleFactor,
    };
  });
}

function selectTargetDisplay({ mode = 'primary', displays = [], primaryDisplay = null, cursorPoint = null, currentDisplayId = null } = {}) {
  const normalized = normalizeDisplayMode(mode);
  const list = validDisplays(displays);
  const fallback = (primaryDisplay && isValidRect(primaryDisplay.workArea) && isValidRect(primaryDisplay.bounds))
    ? primaryDisplay
    : (list[0] || primaryDisplay || null);
  if (!fallback) return null;
  if (normalized === 'primary') return fallback;
  if (normalized.startsWith('id:')) {
    const targetId = normalized.slice(3);
    const matched = list.find(display => String(display.id) === targetId);
    if (matched) return matched;
    if (String(fallback.id) === targetId) return fallback;
    return fallback;
  }
  // cursor mode: follow the display containing the pointer; keep current display if pointer falls outside bounds.
  const underCursor = list.find(display => pointInRect(cursorPoint, display.bounds));
  if (underCursor) return underCursor;
  if (pointInRect(cursorPoint, fallback.bounds)) return fallback;
  if (currentDisplayId !== null && currentDisplayId !== undefined) {
    const kept = list.find(display => String(display.id) === String(currentDisplayId));
    if (kept) return kept;
  }
  return fallback;
}

module.exports = {
  normalizeDisplayMode,
  pointInRect,
  sortDisplays,
  describeDisplays,
  selectTargetDisplay,
};
