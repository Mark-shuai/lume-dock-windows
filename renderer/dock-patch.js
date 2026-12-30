(function initDockPatch(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeDockPatch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  /**
   * Computes a stable DOM key for any Dock row child (pinned app, group, separator,
   * system widget, unpinned running app, tray button, or clock tile).
   */
  function computeDockNodeKey(el) {
    if (!el || !el.dataset) return '';
    if (el.dataset.dockKey) return el.dataset.dockKey;
    if (el.dataset.id) return `item:${el.dataset.id}`;
    if (el.dataset.systemId) return `sys:${el.dataset.systemId}`;
    if (el.dataset.runningExe) return `run:${el.dataset.runningExe}`;
    if (el.dataset.trayKey) return `tray:${el.dataset.trayKey}`;
    if (el.dataset.widgetKind) return `wid:${el.dataset.widgetKind}`;
    if (el.classList?.contains('dock-separator')) return `sep:${el.dataset.sepRole || 'generic'}`;
    return '';
  }

  const TRANSIENT_CLASSES = new Set([
    'is-running', 'is-active-app', 'has-multi-windows', 'is-attention',
    'is-media-spinning', 'is-hovered', 'is-pressed',
    'dock-bounce', 'dock-ripple', 'dock-jelly', 'dock-glow',
    'dock-spin', 'dock-burst', 'dock-double-bounce',
  ]);

  function stableClassSignature(className) {
    return String(className || '')
      .split(/\s+/)
      .filter((c) => c && !TRANSIENT_CLASSES.has(c))
      .sort()
      .join(' ');
  }

  /**
   * Computes a lightweight structural signature so unchanged Dock nodes (such as spinning vinyl
   * music discs or live-icon buttons) are retained in-place with zero flicker or animation reset
   * across 144Hz/240Hz displays.
   */
  function computeDockNodeSignature(el) {
    if (!el) return '';
    const btn = el.querySelector?.('button');
    const img = el.querySelector?.('img');
    const lbl = el.querySelector?.('.dock-label');
    const badge = el.querySelector?.('.dock-badge, .dock-multi-badge, .dock-tray-count, .dock-tray-count-badge, .dock-instance-pill');
    const parts = [
      stableClassSignature(el.className),
      el.getAttribute?.('title') || '',
      el.dataset?.id || '',
      el.dataset?.systemId || '',
      el.dataset?.runningExe || '',
      el.dataset?.trayId || '',
      el.dataset?.trayKey || '',
      el.dataset?.traySig || '',
      el.dataset?.driveRoot || '',
      el.dataset?.widgetKind || '',
      btn?.getAttribute?.('aria-label') || '',
      btn?.className || '',
      img?.getAttribute?.('src') || '',
      lbl?.textContent || '',
      badge ? `${badge.hidden ? 0 : 1}:${badge.textContent}` : '',
    ];
    return parts.join('\u001f');
  }

  /**
   * Keyed incremental reconciliation for `#dockRow`.
   * Reuses identical existing nodes in place (preserving CSS animations, hover transitions, and
   * decoded image bitmaps) and only inserts, moves, or replaces nodes that actually changed.
   */
  function patchDockChildren(container, nextNodes) {
    if (!container || !Array.isArray(nextNodes)) return { reused: 0, replaced: 0, inserted: 0, removed: 0 };
    const existingByKey = new Map();
    const anonCounts = new Map();
    const keyOf = (node, counts) => {
      const base = computeDockNodeKey(node);
      if (!base) return '';
      const n = (counts.get(base) || 0) + 1;
      counts.set(base, n);
      return n === 1 ? base : `${base}#${n}`;
    };

    const existingCounts = new Map();
    const existingList = [...container.children];
    for (const child of existingList) {
      const k = keyOf(child, existingCounts);
      if (k) existingByKey.set(k, child);
    }

    const nextCounts = new Map();
    const keepSet = new Set();
    const resolved = [];
    let reused = 0;
    let replaced = 0;
    let inserted = 0;

    for (const next of nextNodes) {
      const k = keyOf(next, nextCounts);
      const nextSig = computeDockNodeSignature(next);
      if (next.dataset) {
        if (k) next.dataset.dockKey = k;
        next.dataset.dockSig = nextSig;
      }
      const prev = k ? existingByKey.get(k) : null;
      if (prev && !keepSet.has(prev)) {
        const prevSig = prev.dataset?.dockSig || computeDockNodeSignature(prev);
        if (prevSig === nextSig) {
          keepSet.add(prev);
          resolved.push(prev);
          reused++;
          continue;
        }
        // Preserve already-hydrated icon or continuous vinyl rotation when only icon/meta changed
        const prevHydratedKeep = prev.dataset?.iconLoaded === 'true'
          && !next.querySelector?.('img')
          && prev.dataset?.id && prev.dataset.id === next.dataset?.id
          && (prev.querySelector?.('.dock-label')?.textContent || '') === (next.querySelector?.('.dock-label')?.textContent || '');
        if (prevHydratedKeep || (prev.classList?.contains('is-media-spinning') && stableClassSignature(prev.className) === stableClassSignature(next.className))) {
          const prevImg = prev.querySelector?.('.dock-icon img');
          const nextImg = next.querySelector?.('.dock-icon img');
          if (prevImg && nextImg && nextImg.getAttribute('src') && prevImg.getAttribute('src') !== nextImg.getAttribute('src')) {
            prevImg.setAttribute('src', nextImg.getAttribute('src') || '');
          }
          const prevLbl = prev.querySelector?.('.dock-label');
          const nextLbl = next.querySelector?.('.dock-label');
          if (prevLbl && nextLbl && prevLbl.textContent !== nextLbl.textContent) prevLbl.textContent = nextLbl.textContent;
          if (prev.dataset) prev.dataset.dockSig = nextSig;
          keepSet.add(prev);
          resolved.push(prev);
          reused++;
          continue;
        }
        replaced++;
      } else {
        inserted++;
      }
      resolved.push(next);
    }

    let removed = 0;
    for (const child of existingList) {
      if (!keepSet.has(child)) {
        child.remove();
        removed++;
      }
    }

    for (let i = 0; i < resolved.length; i++) {
      const desired = resolved[i];
      const current = container.children[i];
      if (current !== desired) {
        container.insertBefore(desired, current || null);
      }
    }
    return { reused, replaced, inserted, removed };
  }

  return { computeDockNodeKey, computeDockNodeSignature, patchDockChildren };
});
