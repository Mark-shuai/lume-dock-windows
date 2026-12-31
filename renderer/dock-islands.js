(function initDockIslands(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeDockIslands = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  /**
   * Partitions flat `#dockRow` item descriptors into visual floating glass islands
   * without altering the DOM hierarchy (preserving dockMotion magnification, drag-and-drop,
   * and keyed dock-patch reconciliation).
   *
   * Grouping rules:
   * - Explicit `.dock-separator` items split islands (and become transparent breathing gaps).
   * - `.dock-footer` (Settings) begins the system/utilities island (Settings + Tray + Drop Shelf + Recycle Bin),
   *   unless it is already preceded by a separator.
   * - `.dock-clock-item` forms its own dedicated floating clock island.
   * - Empty groups are discarded.
   */
  function partitionDockItems(descriptors) {
    if (!Array.isArray(descriptors) || !descriptors.length) return [];
    const groups = [];
    let current = [];
    let currentKind = 'apps';

    const flush = () => {
      if (current.length > 0) {
        groups.push({ kind: currentKind, indices: current });
        current = [];
      }
    };

    for (let i = 0; i < descriptors.length; i++) {
      const item = descriptors[i];
      if (!item) continue;
      if (item.isSeparator) {
        flush();
        currentKind = item.sepRole === 'running'
          ? 'running'
          : (item.sepRole === 'tray' ? 'tray' : (item.sepRole === 'clock' ? 'clock' : (item.sepRole === 'drive' ? 'modules' : 'group')));
        continue;
      }
      if (item.isClock) {
        flush();
        groups.push({ kind: 'clock', indices: [i] });
        currentKind = 'apps';
        continue;
      }
      if (item.isFooter) {
        // Start a clean system island at the Settings icon (Settings + Tray / Shelf / Recycle Bin)
        if (current.length > 0) {
          flush();
        }
        currentKind = 'system';
        current.push(i);
        continue;
      }
      if (item.isUtility && currentKind !== 'system' && currentKind !== 'tray' && current.length > 0) {
        // When Settings icon is hidden, Drop Shelf / Recycle Bin still begin a clean system island
        flush();
        currentKind = 'system';
        current.push(i);
        continue;
      }
      if (item.isWidget && currentKind === 'apps' && current.length > 0) {
        // Separate built-in live widgets from pinned apps into their own module island
        flush();
        currentKind = 'modules';
        current.push(i);
        continue;
      }
      current.push(i);
    }
    flush();
    return groups;
  }

  function describeDomChildren(children) {
    return children.map((el) => {
      const cls = el.classList;
      return {
        isSeparator: Boolean(cls?.contains('dock-separator')),
        sepRole: el.dataset?.sepRole || '',
        isFooter: Boolean(cls?.contains('dock-footer')),
        isUtility: Boolean(cls?.contains('drop-shelf-item') || cls?.contains('recycle-bin-item')),
        isClock: Boolean(cls?.contains('dock-clock-item')),
        isWidget: Boolean(cls?.contains('dock-widget-item')),
      };
    });
  }

  /**
   * Measures each island's bounding box relative to `.dock` and renders reusable
   * `.dock-island-pill` backdrops inside `#dockIslandsBackdrop`.
   * Returns viewport rectangles `{ left, top, right, bottom }` for hit-testing.
   */
  function syncDockIslandsBackdrop(dockEl, rowEl, {
    enabled = false,
    vertical = false,
    padX = 12,
    padY = 10,
  } = {}) {
    if (!dockEl || !rowEl) return [];
    let layer = dockEl.querySelector('#dockIslandsBackdrop');
    if (!enabled) {
      if (layer) {
        layer.hidden = true;
        layer.replaceChildren();
      }
      return [];
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'dockIslandsBackdrop';
      layer.className = 'dock-islands-backdrop';
      layer.setAttribute('aria-hidden', 'true');
      dockEl.insertBefore(layer, dockEl.firstChild);
    }
    layer.hidden = false;

    const children = [...rowEl.children].filter((el) => el.classList?.contains('dock-item'));
    const groups = partitionDockItems(describeDomChildren(children));
    // Route L2: Strict Read-Then-Write batch — read every bounding rect ONCE upfront before mutating any pill styles (zero layout thrashing)
    const dockRect = dockEl.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    if (dockRect.width < 10 || dockRect.height < 10) return [];
    const isScrollable = rowEl.classList.contains('is-scrollable');
    const childRects = new Array(children.length);
    const childHovered = new Array(children.length);

    let bandMinCross = Infinity;
    let bandMaxCross = -Infinity;
    for (let i = 0; i < children.length; i++) {
      const el = children[i];
      const r = el.getBoundingClientRect();
      childRects[i] = r;
      childHovered[i] = Boolean(el.matches?.(':hover') || el.querySelector?.(':focus-visible'));
      if (el.classList.contains('dock-separator')) continue;
      if (r.width <= 0 || r.height <= 0) continue;
      if (vertical) {
        if (r.left < bandMinCross) bandMinCross = r.left;
        if (r.right > bandMaxCross) bandMaxCross = r.right;
      } else {
        if (r.top < bandMinCross) bandMinCross = r.top;
        if (r.bottom > bandMaxCross) bandMaxCross = r.bottom;
      }
    }
    if (!Number.isFinite(bandMinCross)) return [];

    const xPad = vertical ? Math.max(8, padY) : Math.max(10, padX);
    const yPad = vertical ? Math.max(10, padX) : Math.max(8, padY);
    const plans = [];
    const hitRects = [];

    for (const group of groups) {
      let minL = Infinity;
      let minT = Infinity;
      let maxR = -Infinity;
      let maxB = -Infinity;
      let hovered = false;

      for (const idx of group.indices) {
        const r = childRects[idx];
        if (!r || r.width <= 0 || r.height <= 0) continue;
        if (childHovered[idx]) hovered = true;
        if (r.left < minL) minL = r.left;
        if (r.top < minT) minT = r.top;
        if (r.right > maxR) maxR = r.right;
        if (r.bottom > maxB) maxB = r.bottom;
      }
      if (!Number.isFinite(minL) || maxR <= minL || maxB <= minT) continue;

      const left = vertical ? (bandMinCross - xPad) : (minL - xPad);
      const right = vertical ? (bandMaxCross + xPad) : (maxR + xPad);
      const top = vertical ? (minT - yPad) : (bandMinCross - yPad);
      const bottom = vertical ? (maxB + yPad) : (bandMaxCross + yPad);

      const clampedL = isScrollable && !vertical ? Math.max(rowRect.left, left) : left;
      const clampedR = isScrollable && !vertical ? Math.min(rowRect.right, right) : right;
      const clampedT = isScrollable && vertical ? Math.max(rowRect.top, top) : top;
      const clampedB = isScrollable && vertical ? Math.min(rowRect.bottom, bottom) : bottom;
      if (clampedR - clampedL < 8 || clampedB - clampedT < 8) continue;

      plans.push({
        kind: group.kind,
        hovered,
        nextL: clampedL - dockRect.left,
        nextT: clampedT - dockRect.top,
        nextW: clampedR - clampedL,
        nextH: clampedB - clampedT,
      });
      hitRects.push({ left: clampedL, top: clampedT, right: clampedR, bottom: clampedB });
    }

    const existingPills = [...layer.children];
    for (let pillIdx = 0; pillIdx < plans.length; pillIdx++) {
      const plan = plans[pillIdx];
      let pill = existingPills[pillIdx];
      if (!pill) {
        pill = document.createElement('div');
        pill.className = 'dock-island-pill';
        layer.appendChild(pill);
      }
      if (pill.dataset.islandKind !== plan.kind) pill.dataset.islandKind = plan.kind;
      if (pill.classList.contains('is-hovered') !== plan.hovered) pill.classList.toggle('is-hovered', plan.hovered);
      const prev = pill._lumeGeom;
      if (!prev
        || Math.abs(prev.l - plan.nextL) >= 0.5
        || Math.abs(prev.t - plan.nextT) >= 0.5
        || Math.abs(prev.w - plan.nextW) >= 0.5
        || Math.abs(prev.h - plan.nextH) >= 0.5) {
        pill.style.left = `${plan.nextL.toFixed(1)}px`;
        pill.style.top = `${plan.nextT.toFixed(1)}px`;
        pill.style.width = `${plan.nextW.toFixed(1)}px`;
        pill.style.height = `${plan.nextH.toFixed(1)}px`;
        pill._lumeGeom = { l: plan.nextL, t: plan.nextT, w: plan.nextW, h: plan.nextH };
      }
    }

    while (layer.children.length > plans.length) {
      layer.lastElementChild.remove();
    }

    return hitRects;
  }

  /**
   * Coalesces high-frequency pointermove / resize calls to at most one rAF measurement
   * per display frame, eliminating layout thrashing on 500Hz–1000Hz gaming mice.
   */
  let scheduledRaf = null;
  let scheduledArgs = null;
  function scheduleSyncDockIslandsBackdrop(dockEl, rowEl, opts = {}) {
    scheduledArgs = [dockEl, rowEl, opts];
    if (scheduledRaf !== null) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    scheduledRaf = raf(() => {
      scheduledRaf = null;
      const args = scheduledArgs;
      scheduledArgs = null;
      if (args) syncDockIslandsBackdrop(args[0], args[1], args[2]);
    });
  }

  return {
    partitionDockItems,
    syncDockIslandsBackdrop,
    scheduleSyncDockIslandsBackdrop,
  };
});
