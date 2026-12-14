// Shared by Dock, settings and launcher: bounded native work and cache storage.
function createIconService({ load, concurrency = 4, maxEntries = 256, maxBytes = 4 * 1024 * 1024, ttl = 60_000, now = Date.now }) {
  const cache = new Map();
  const pending = new Map();
  const queue = [];
  let bytes = 0;
  let active = 0;
  let paused = false;
  let epoch = 0;
  function validIcon(value) {
    return typeof value === 'string' && value.length <= 128 * 1024 && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(value) ? value : null;
  }
  function remove(key) {
    const entry = cache.get(key);
    if (!entry) return;
    bytes -= (entry.value?.length || 0) * 2;
    cache.delete(key);
  }
  function store(key, value) {
    const icon = validIcon(value);
    remove(key);
    cache.set(key, { value: icon, time: now() });
    bytes += (icon?.length || 0) * 2;
    while (cache.size > maxEntries || bytes > maxBytes) remove(cache.keys().next().value);
    return icon;
  }
  function pump() {
    while (!paused && active < concurrency && queue.length) {
      const entry = queue.shift();
      active++;
      Promise.resolve().then(() => load(entry.target)).catch(() => null).then(value => {
        // Never persist negative cache entries from requests interrupted by power pause/resume.
        const icon = !paused && entry.epoch === epoch ? store(entry.key, value) : validIcon(value);
        if (pending.get(entry.key) === entry.request) pending.delete(entry.key);
        active--;
        entry.resolve(icon);
        pump();
      });
    }
  }
  return {
    get(target) {
      if (typeof target !== 'string' || !target.trim() || target.length > 4096 || /[\x00-\x1f]/.test(target)) return Promise.resolve(null);
      const key = /^(?:[a-z]:[\\/]|\\\\)/i.test(target) ? target.replaceAll('/', '\\').toLowerCase() : target;
      const cached = cache.get(key);
      if (cached && now() - cached.time < ttl) {
        cache.delete(key);
        cache.set(key, cached);
        return Promise.resolve(cached.value);
      }
      remove(key);
      if (paused) return Promise.resolve(null);
      if (pending.has(key)) return pending.get(key);
      if (queue.length >= 1024) return Promise.resolve(null);
      const entry = { key, target, epoch, resolve: null, request: null };
      entry.request = new Promise(resolve => { entry.resolve = resolve; });
      queue.push(entry);
      pending.set(key, entry.request);
      pump();
      return entry.request;
    },
    setPaused(value) {
      const desired = value === true;
      if (paused === desired) return;
      paused = desired;
      epoch++;
      if (paused) {
        pending.clear();
        for (const entry of queue.splice(0)) entry.resolve(null);
      } else {
        for (const [key, entry] of [...cache]) if (entry.value === null) remove(key);
      }
    },
  };
}

module.exports = { createIconService };
