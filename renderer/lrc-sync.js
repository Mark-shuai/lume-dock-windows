(function initLrcSync(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeLrcSync = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const LRC_CACHE_KEY = 'lume-dock-lrc-cache-v1';
  const MAX_CACHE_TRACKS = 24;

  /**
   * Parses standard `[mm:ss.xx]` / `[mm:ss.xxx]` / multi-timestamp LRC text into sorted
   * `{ timeMs, text }` entries. Strips metadata tags like `[ar:...]` / `[ti:...]`.
   */
  function parseLrc(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const lines = raw.split(/\r?\n/);
    const entries = [];
    const tsRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    for (const line of lines) {
      tsRe.lastIndex = 0;
      const times = [];
      let m;
      while ((m = tsRe.exec(line)) !== null) {
        const min = Number(m[1]) || 0;
        const sec = Number(m[2]) || 0;
        const fracRaw = m[3] || '0';
        const ms = fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
        times.push(min * 60_000 + sec * 1000 + ms);
      }
      if (!times.length) continue;
      const text = line.replace(tsRe, '').replace(/[\x00-\x1f\x7f]/g, '').trim();
      if (!text) continue;
      for (const t of times) entries.push({ timeMs: t, text });
    }
    entries.sort((a, b) => a.timeMs - b.timeMs);
    return entries;
  }

  /**
   * Computes smoothly interpolated playback position in ms from SMTC snapshot.
   */
  function estimatePositionMs(mediaState, nowMs = Date.now()) {
    if (!mediaState || !mediaState.active) return 0;
    const base = Math.max(0, Number(mediaState.positionMs) || 0);
    const dur = Math.max(0, Number(mediaState.durationMs) || 0);
    const sampled = Number(mediaState.sampledAtMs) || 0;
    if (mediaState.status === 'Playing' && sampled > 0) {
      const elapsed = Math.max(0, Math.min(3_600_000, nowMs - sampled));
      const est = base + elapsed;
      return dur > 0 ? Math.min(dur, est) : est;
    }
    return dur > 0 ? Math.min(dur, base) : base;
  }

  /**
   * Finds the currently active LRC line and the upcoming line for a given timestamp.
   */
  function findActiveLine(entries, positionMs) {
    if (!Array.isArray(entries) || !entries.length) return { index: -1, current: '', next: '' };
    const pos = Math.max(0, Number(positionMs) || 0);
    let lo = 0;
    let hi = entries.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (entries[mid].timeMs <= pos + 120) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (ans < 0) {
      return { index: -1, current: entries[0].text, next: entries[1]?.text || '' };
    }
    return {
      index: ans,
      current: entries[ans].text,
      next: entries[ans + 1]?.text || '',
    };
  }

  function trackCacheKey(title, artist) {
    return `${String(title || '').trim().toLowerCase()}||${String(artist || '').trim().toLowerCase()}`;
  }

  function readCachedLyrics(title, artist, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return null;
    const key = trackCacheKey(title, artist);
    if (key === '||') return null;
    try {
      const map = JSON.parse(storage.getItem(LRC_CACHE_KEY) || '{}');
      const hit = map && typeof map === 'object' ? map[key] : null;
      if (!hit || typeof hit !== 'object') return null;
      return hit;
    } catch {
      return null;
    }
  }

  function writeCachedLyrics(title, artist, payload, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return;
    const key = trackCacheKey(title, artist);
    if (key === '||') return;
    try {
      const raw = JSON.parse(storage.getItem(LRC_CACHE_KEY) || '{}');
      const map = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
      map[key] = {
        syncedLyrics: typeof payload?.syncedLyrics === 'string' ? payload.syncedLyrics.slice(0, 20000) : '',
        plainLyrics: typeof payload?.plainLyrics === 'string' ? payload.plainLyrics.slice(0, 8000) : '',
        source: String(payload?.source || 'none'),
        savedAt: Date.now(),
      };
      const keys = Object.keys(map);
      if (keys.length > MAX_CACHE_TRACKS) {
        keys
          .sort((a, b) => (Number(map[a]?.savedAt) || 0) - (Number(map[b]?.savedAt) || 0))
          .slice(0, keys.length - MAX_CACHE_TRACKS)
          .forEach((k) => { delete map[k]; });
      }
      storage.setItem(LRC_CACHE_KEY, JSON.stringify(map));
    } catch {}
  }

  function formatTrackClock(ms) {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  return {
    LRC_CACHE_KEY,
    parseLrc,
    estimatePositionMs,
    findActiveLine,
    trackCacheKey,
    readCachedLyrics,
    writeCachedLyrics,
    formatTrackClock,
  };
});
