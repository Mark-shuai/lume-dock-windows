(function initWorkspaceScenes(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeWorkspaceScenes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const SCENES_KEY = 'lume-dock-workspace-scenes-v1';
  const MAX_SCENES = 8;
  const VALID_LAYOUTS = new Set(['code-browse', 'thirds', 'ultrawide-3', 'quad', 'stack-2', 'focus-center']);

  function sanitizeTarget(raw) {
    const t = String(raw || '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 1024);
    if (!t || /^(?:javascript|vbscript|data):/i.test(t)) return '';
    return t;
  }

  function normalizeScene(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const name = String(raw.name || '').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 32);
    const targets = Array.isArray(raw.targets)
      ? [...new Set(raw.targets.map(sanitizeTarget).filter(Boolean))].slice(0, 4)
      : [];
    if (!name || !targets.length) return null;
    const layoutId = VALID_LAYOUTS.has(raw.layoutId) ? raw.layoutId : 'code-browse';
    const ratio = Math.max(40, Math.min(80, Math.round(Number(raw.ratio) || (layoutId === 'stack-2' ? 50 : 65))));
    const id = String(raw.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `scene-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
    return { id, name, layoutId, ratio, targets };
  }

  function listScenes(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return [];
    try {
      const raw = JSON.parse(storage.getItem(SCENES_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw.map(normalizeScene).filter(Boolean).slice(0, MAX_SCENES);
    } catch {
      return [];
    }
  }

  function saveScenes(list, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    const clean = (Array.isArray(list) ? list : []).map(normalizeScene).filter(Boolean).slice(0, MAX_SCENES);
    if (storage) {
      try { storage.setItem(SCENES_KEY, JSON.stringify(clean)); } catch {}
    }
    return clean;
  }

  function upsertScene(sceneInput, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    const norm = normalizeScene(sceneInput);
    if (!norm) return listScenes(storage);
    const prev = listScenes(storage).filter((s) => s.id !== norm.id);
    return saveScenes([norm, ...prev], storage);
  }

  function removeScene(id, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    const next = listScenes(storage).filter((s) => s.id !== id);
    return saveScenes(next, storage);
  }

  function layoutLabel(layoutId, locale = 'zh-CN') {
    const en = locale === true || locale === 'en-US';
    const map = {
      'code-browse': en ? 'Left + Right Split' : '左右分屏',
      'thirds': en ? 'Three Columns' : '三等分铺满',
      'ultrawide-3': en ? 'Ultrawide 25/50/25' : '带鱼屏 25/50/25',
      'quad': en ? '2×2 Quad Grid' : '2×2 四宫格',
      'stack-2': en ? 'Top / Bottom Stack' : '上下二分屏',
      'focus-center': en ? 'Center Focus' : '居中专注',
    };
    return map[layoutId] || map['code-browse'];
  }

  return {
    SCENES_KEY,
    MAX_SCENES,
    normalizeScene,
    listScenes,
    saveScenes,
    upsertScene,
    removeScene,
    layoutLabel,
  };
});
