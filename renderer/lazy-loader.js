(function initLumeLazyLoader(globalScope) {
  'use strict';

  const pendingScripts = new Map();

  function lumeLoadScript(src) {
    if (!src || typeof document === 'undefined') return Promise.resolve(false);
    if (pendingScripts.has(src)) return pendingScripts.get(src);
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.dataset.loaded === '1') {
      const done = Promise.resolve(true);
      pendingScripts.set(src, done);
      return done;
    }
    const promise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = false;
      el.addEventListener('load', () => {
        el.dataset.loaded = '1';
        resolve(true);
      }, { once: true });
      el.addEventListener('error', (err) => {
        pendingScripts.delete(src);
        reject(err || new Error(`Failed to load script: ${src}`));
      }, { once: true });
      (document.body || document.head || document.documentElement).appendChild(el);
    });
    pendingScripts.set(src, promise);
    return promise;
  }

  const api = Object.freeze({
    lumeLoadScript,
    isScriptQueued: (src) => pendingScripts.has(src),
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeLazyLoader = api;
    globalScope.lumeLoadScript = lumeLoadScript;
  }
})(typeof window !== 'undefined' ? window : globalThis);
