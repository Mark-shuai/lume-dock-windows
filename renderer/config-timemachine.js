(function initConfigTimeMachine(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeTimeMachine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const TIMEMACHINE_KEY = 'lume-dock-timemachine-v1';
  const MAX_SLOTS = 5;

  function stripLargeFields(settingsObj) {
    if (!settingsObj || typeof settingsObj !== 'object') return {};
    const out = { ...settingsObj };
    // Avoid blowing up localStorage quota with repeated huge binary audio/bg copies across 5 snapshots
    if (typeof out.dockBgImage === 'string' && out.dockBgImage.length > 160_000) out.dockBgImage = '';
    if (typeof out.customClickSoundData === 'string' && out.customClickSoundData.length > 64_000) out.customClickSoundData = '';
    if (typeof out.customHoverSoundData === 'string' && out.customHoverSoundData.length > 64_000) out.customHoverSoundData = '';
    return out;
  }

  function fingerprintSettings(settingsObj) {
    try {
      const keys = Object.keys(settingsObj || {}).sort();
      const sorted = {};
      for (const k of keys) sorted[k] = settingsObj[k];
      return JSON.stringify(sorted);
    } catch {
      return '';
    }
  }

  function listSnapshots(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return [];
    try {
      const raw = JSON.parse(storage.getItem(TIMEMACHINE_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((s) => s && typeof s === 'object' && s.id && s.settings && typeof s.settings === 'object')
        .slice(0, MAX_SLOTS);
    } catch {
      return [];
    }
  }

  function recordSnapshot(settingsObj, label = '自动备份', storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage || !settingsObj || typeof settingsObj !== 'object') return listSnapshots(storage);
    const clean = stripLargeFields(settingsObj);
    const fp = fingerprintSettings(clean);
    const existing = listSnapshots(storage);
    if (existing[0] && existing[0].fp === fp) {
      return existing;
    }
    const entry = {
      id: `tm-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      label: String(label || '自动备份').replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 36) || '自动备份',
      createdAt: Date.now(),
      theme: String(clean.theme || 'dark'),
      glassStyle: String(clean.glassStyle || 'classic'),
      accentColor: String(clean.accentColor || '#0A84FF'),
      dockShape: String(clean.dockShape || 'pill'),
      fp,
      settings: clean,
    };
    const next = [entry, ...existing.filter((e) => e.fp !== fp)].slice(0, MAX_SLOTS);
    try {
      storage.setItem(TIMEMACHINE_KEY, JSON.stringify(next));
    } catch {}
    return next;
  }

  function removeSnapshot(id, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return [];
    const next = listSnapshots(storage).filter((s) => s.id !== id);
    try {
      storage.setItem(TIMEMACHINE_KEY, JSON.stringify(next));
    } catch {}
    return next;
  }

  function formatSnapshotTime(ts, locale = 'zh-CN') {
    const d = new Date(Number(ts) || Date.now());
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const mo = d.getMonth() + 1;
    const da = d.getDate();
    return locale === 'en-US' ? `${mo}/${da} ${hh}:${mm}` : `${mo}月${da}日 ${hh}:${mm}`;
  }

  return {
    TIMEMACHINE_KEY,
    MAX_SLOTS,
    listSnapshots,
    recordSnapshot,
    removeSnapshot,
    formatSnapshotTime,
  };
});
