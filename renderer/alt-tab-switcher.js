(function initAltTabSwitcher(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeAltTabSwitcher = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  /**
   * Filters & ranks running windows for the Glass Alt+Tab Switcher.
   * Preserves MRU Z-order returned by Win32 `EnumWindows` when query is empty,
   * and scores title / appName / exe matches when typing to filter.
   */
  function filterSwitcherWindows(windows, query = '') {
    const list = Array.isArray(windows) ? windows.filter((w) => w && w.hwnd) : [];
    const q = String(query || '').trim().toLowerCase();
    if (!q) return list.slice(0, 24);
    const terms = q.split(/\s+/).filter(Boolean);
    const scored = [];
    for (let idx = 0; idx < list.length; idx++) {
      const w = list[idx];
      const title = String(w.title || '').toLowerCase();
      const app = String(w.appName || '').toLowerCase();
      const exe = String(w.exeKey || w.exe || '').toLowerCase();
      const hay = `${app} ${title} ${exe}`;
      if (!terms.every((t) => hay.includes(t))) continue;
      let score = 0;
      if (app.startsWith(q)) score += 100;
      else if (title.startsWith(q)) score += 80;
      else if (app.includes(q)) score += 60;
      else if (title.includes(q)) score += 40;
      else score += 20;
      scored.push({ w, score, idx });
    }
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.slice(0, 24).map((x) => x.w);
  }

  /**
   * Pure state controller for the Glass Alt+Tab Window Switcher.
   * Supports Alt+Tab cycle, Shift+Tab reverse, 1–9 instant jump,
   * arrow grid navigation, type-to-filter, Delete/Ctrl+W close, and Esc cancel.
   */
  function createSwitcherState() {
    let open = false;
    let windows = [];
    let query = '';
    let selectedIndex = 0;

    function filtered() {
      return filterSwitcherWindows(windows, query);
    }

    function clampIndex() {
      const list = filtered();
      if (!list.length) {
        selectedIndex = 0;
      } else if (selectedIndex < 0) {
        selectedIndex = list.length - 1;
      } else if (selectedIndex >= list.length) {
        selectedIndex = 0;
      }
      return list;
    }

    return {
      isOpen: () => open,
      openWith(list, { step = 1 } = {}) {
        windows = Array.isArray(list) ? list.filter((w) => w && w.hwnd) : [];
        query = '';
        open = true;
        // Start on the second window (MRU previous) when step > 0 and >=2 windows exist
        if (windows.length >= 2 && step > 0) {
          const activeIdx = windows.findIndex((w) => w.active);
          selectedIndex = activeIdx === 0 ? 1 : (activeIdx >= 0 ? (activeIdx + 1) % windows.length : 1);
        } else {
          selectedIndex = 0;
        }
        return this.snapshot();
      },
      step(delta = 1) {
        const list = filtered();
        if (!list.length) return this.snapshot();
        selectedIndex = (selectedIndex + delta + list.length) % list.length;
        return this.snapshot();
      },
      selectIndex(index) {
        const list = filtered();
        if (index >= 0 && index < list.length) {
          selectedIndex = index;
        }
        return this.snapshot();
      },
      setQuery(nextQuery) {
        query = String(nextQuery || '');
        selectedIndex = 0;
        return this.snapshot();
      },
      removeHwnd(hwnd) {
        const target = String(hwnd || '');
        windows = windows.filter((w) => String(w.hwnd) !== target);
        const list = filtered();
        if (selectedIndex >= list.length) selectedIndex = Math.max(0, list.length - 1);
        if (!windows.length) open = false;
        return this.snapshot();
      },
      selectedWindow() {
        const list = clampIndex();
        return list[selectedIndex] || null;
      },
      close() {
        open = false;
        query = '';
        selectedIndex = 0;
        return this.snapshot();
      },
      snapshot() {
        const items = clampIndex();
        return {
          open,
          query,
          selectedIndex,
          items,
          totalCount: windows.length,
        };
      },
    };
  }

  return {
    filterSwitcherWindows,
    createSwitcherState,
  };
});
