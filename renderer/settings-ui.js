(function initLumeSettingsUI(globalScope) {
  'use strict';

  const VALID_TABS = ['appearance', 'icons', 'motion', 'position', 'modules', 'apps'];

  function clearSettingsSearchMarks(root) {
    if (!root) return;
    const marks = root.querySelectorAll('mark.settings-search-mark');
    for (const mark of marks) {
      const parent = mark.parentNode;
      if (!parent) continue;
      parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
      parent.normalize();
    }
  }

  function highlightSettingsSearchMatches(block, queryLower) {
    if (!block || !queryLower) return 0;
    let matchCount = 0;
    const targets = block.querySelectorAll('strong, small, .section-title, .section-description, .range-row > span, summary > span, .preset-card > span:not(.preset-swatch)');
    for (const el of targets) {
      if (el.closest('select, option, input, textarea, pre, code, .range-row-actions')) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (node.parentElement?.closest('output, select, code, pre, mark')) continue;
        if ((node.nodeValue || '').toLowerCase().includes(queryLower)) textNodes.push(node);
      }
      for (const tn of textNodes) {
        const text = tn.nodeValue || '';
        const lower = text.toLowerCase();
        let cursor = 0;
        let idx = lower.indexOf(queryLower, cursor);
        if (idx < 0) continue;
        const frag = document.createDocumentFragment();
        while (idx >= 0) {
          if (idx > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
          const mark = document.createElement('mark');
          mark.className = 'settings-search-mark';
          mark.textContent = text.slice(idx, idx + queryLower.length);
          frag.appendChild(mark);
          matchCount++;
          cursor = idx + queryLower.length;
          idx = lower.indexOf(queryLower, cursor);
        }
        if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
        tn.parentNode?.replaceChild(frag, tn);
      }
    }
    return matchCount;
  }

  function createSettingsUIController(deps) {
    const {
      settingsPanel,
      isSettingsWindow,
      skipBind = false,
      getSettings,
      defaultSettings,
      activeLocale,
      showToast,
      persistPreferences,
      onTabChanged,
      onResetTabApplied,
      onToggleShowInDock,
    } = deps || {};

    let activeSettingsTab = 'appearance';
    try {
      const savedTab = sessionStorage.getItem('lume-settings-tab');
      if (VALID_TABS.includes(savedTab)) activeSettingsTab = savedTab;
    } catch {}

    function isEn() {
      return typeof activeLocale === 'function' && activeLocale() === 'en-US';
    }

    function applySettingsNavLayout() {
      const s = getSettings();
      const layout = s.settingsNavLayout === 'horizontal' ? 'horizontal' : 'vertical';
      if (settingsPanel) settingsPanel.dataset.navLayout = layout;
      if (skipBind) return;
      const tabBar = document.querySelector('#settingsTabBar');
      if (tabBar) tabBar.setAttribute('aria-orientation', layout);
      const en = isEn();
      document.querySelectorAll('#settingsNavLayoutSwitch [data-nav-layout-btn]').forEach((btn) => {
        const mode = btn.dataset.navLayoutBtn;
        const active = mode === layout;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        const tip = mode === 'horizontal'
          ? (en ? 'Top Horizontal Tabs' : '顶部横排导航')
          : (en ? 'Left Vertical Sidebar' : '左侧竖排侧边栏');
        btn.title = tip;
        btn.setAttribute('aria-label', tip);
      });
    }

    function selectSettingsTab(tabId) {
      const valid = VALID_TABS.includes(tabId) ? tabId : 'appearance';
      activeSettingsTab = valid;
      try { sessionStorage.setItem('lume-settings-tab', valid); } catch {}
      if (skipBind) return;
      document.querySelectorAll('#settingsTabBar .settings-tab').forEach((btn) => {
        btn.setAttribute('aria-selected', String(btn.dataset.tab === valid));
      });
      document.querySelectorAll('#settingsTabBody .settings-tab-pane').forEach((pane) => {
        pane.hidden = pane.dataset.tabPane !== valid;
      });
      onTabChanged?.(valid);
    }

    function filterSettingsByQuery(raw) {
      if (skipBind) return;
      const q = String(raw || '').trim().toLowerCase();
      const body = document.querySelector('#settingsTabBody');
      const emptyEl = document.querySelector('#settingsSearchEmpty');
      const clearBtn = document.querySelector('#settingsSearchClear');
      const countEl = document.querySelector('#settingsSearchCount');
      if (clearBtn) clearBtn.hidden = !q;
      if (!body) return;
      clearSettingsSearchMarks(body);
      const panes = [...body.querySelectorAll('.settings-tab-pane')];
      if (!q) {
        body.classList.remove('is-searching');
        if (emptyEl) emptyEl.hidden = true;
        if (countEl) countEl.hidden = true;
        panes.forEach((p) => {
          p.classList.remove('is-search-empty-pane');
          p.hidden = p.dataset.tabPane !== activeSettingsTab;
          p.querySelectorAll('.is-search-hidden').forEach((n) => n.classList.remove('is-search-hidden'));
          p.querySelectorAll('details[data-search-opened="1"]').forEach((d) => {
            d.open = false;
            delete d.dataset.searchOpened;
          });
        });
        return;
      }
      body.classList.add('is-searching');
      let totalHits = 0;
      panes.forEach((pane) => {
        pane.hidden = false;
        let paneHits = 0;
        const blocks = [...pane.querySelectorAll(':scope > .panel-column > .material-section, :scope > .panel-column > .adv-fold, :scope > .panel-column > .profile-section')];
        blocks.forEach((block) => {
          const text = (block.textContent || '').toLowerCase();
          const matched = text.includes(q);
          block.classList.toggle('is-search-hidden', !matched);
          if (matched) {
            paneHits++;
            if (block.tagName === 'DETAILS' && !block.open) {
              block.open = true;
              block.dataset.searchOpened = '1';
            }
            block.querySelectorAll('details.adv-fold').forEach((sub) => {
              if ((sub.textContent || '').toLowerCase().includes(q) && !sub.open) {
                sub.open = true;
                sub.dataset.searchOpened = '1';
              }
            });
            highlightSettingsSearchMatches(block, q);
          }
        });
        pane.classList.toggle('is-search-empty-pane', paneHits === 0);
        totalHits += paneHits;
      });
      if (emptyEl) emptyEl.hidden = totalHits > 0;
      if (countEl) {
        countEl.hidden = false;
        countEl.textContent = isEn() ? `${totalHits}` : `${totalHits} 组`;
      }
    }

    if (!skipBind) {
      selectSettingsTab(activeSettingsTab);
      applySettingsNavLayout();

      // Modules sticky quick-jump anchor bar
      document.querySelector('#modulesAnchorBar')?.addEventListener('click', (event) => {
        const btn = event.target.closest('.modules-anchor-btn[data-jump-target]');
        if (!btn) return;
        const targetId = btn.dataset.jumpTarget;
        const heading = document.getElementById(targetId);
        const section = heading?.closest('.material-section') || heading;
        if (!section) return;
        document.querySelectorAll('#modulesAnchorBar .modules-anchor-btn').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        section.classList.remove('section-jump-flash');
        void section.offsetWidth;
        section.classList.add('section-jump-flash');
        setTimeout(() => section.classList.remove('section-jump-flash'), 950);
      });

      // Double-click any Settings range slider (or its label/value pill) to reset to factory default
      settingsPanel?.addEventListener('dblclick', (event) => {
        const schema = globalScope.lumeSettingsSchema;
        if (!schema) return;
        const row = event.target.closest('.range-row');
        if (!row) return;
        const input = row.querySelector('input[type="range"][id]');
        if (!input) return;
        const spec = schema.SLIDER_BY_ID.get(input.id);
        if (!spec || !(spec.key in defaultSettings)) return;
        const s = getSettings();
        const defVal = defaultSettings[spec.key];
        if (schema.valuesEqual(Number(s[spec.key]), Number(defVal))) return;
        input.value = String(defVal);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
        const defLabel = schema.formatSliderValue(spec, defVal);
        showToast(isEn() ? `Reset slider to default (${defLabel})` : `已恢复默认值（${defLabel}）`);
      });

      // Per-tab "Reset Tab Defaults" button with Glass Confirm + 5.2s Undo Toast
      document.querySelector('#resetActiveTabBtn')?.addEventListener('click', async () => {
        const schema = globalScope.lumeSettingsSchema;
        const group = schema?.TAB_RESET_GROUPS?.[activeSettingsTab];
        if (!group) return;
        const en = isEn();
        const groupName = en ? group.en : group.zh;
        const ok = await globalScope.lumeConfirm({
          title: en ? `Reset “${groupName}” Defaults` : `恢复「${groupName}」默认设置`,
          message: en
            ? `Restore all sliders and switches under “${groupName}” to factory defaults? Your pinned apps and custom icons will not be affected.`
            : `确认将「${groupName}」分页下的全部开关与滑块恢复为出厂默认值吗？已固定的应用和自定义图标不受影响。`,
          confirmText: en ? 'Reset' : '恢复默认',
          danger: true,
        });
        if (!ok) return;
        const s = getSettings();
        const snapshot = {};
        for (const key of group.keys) {
          if (key in defaultSettings) {
            snapshot[key] = Array.isArray(s[key]) ? [...s[key]] : s[key];
            s[key] = Array.isArray(defaultSettings[key]) ? [...defaultSettings[key]] : defaultSettings[key];
          }
        }
        onResetTabApplied?.();
        showToast(en ? `Reset “${groupName}” to defaults` : `已恢复「${groupName}」出厂默认`, {
          actionLabel: en ? 'Undo' : '撤销',
          durationMs: 5200,
          onAction: () => {
            const cur = getSettings();
            for (const [k, v] of Object.entries(snapshot)) cur[k] = v;
            onResetTabApplied?.();
            showToast(en ? `Restored previous “${groupName}” settings` : `已撤销并还原「${groupName}」设置`);
          },
        });
      });

      document.querySelector('#settingsNavLayoutSwitch')?.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-nav-layout-btn]');
        if (!btn) return;
        const next = btn.dataset.navLayoutBtn === 'horizontal' ? 'horizontal' : 'vertical';
        const s = getSettings();
        if (s.settingsNavLayout === next) return;
        s.settingsNavLayout = next;
        applySettingsNavLayout();
        persistPreferences();
      });

      document.querySelector('#settingsTabBar')?.addEventListener('click', (event) => {
        const btn = event.target.closest('.settings-tab[data-tab]');
        if (!btn) return;
        const searchEl = document.querySelector('#settingsSearchInput');
        if (searchEl && searchEl.value) {
          searchEl.value = '';
          filterSettingsByQuery('');
        }
        selectSettingsTab(btn.dataset.tab);
      });

      document.querySelector('#settingsTabBar')?.addEventListener('keydown', (event) => {
        const vertical = getSettings().settingsNavLayout !== 'horizontal';
        const nextKey = vertical ? 'ArrowDown' : 'ArrowRight';
        const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft';
        const isNext = event.key === nextKey || event.key === 'ArrowRight' || event.key === 'ArrowDown';
        const isPrev = event.key === prevKey || event.key === 'ArrowLeft' || event.key === 'ArrowUp';
        if (!isNext && !isPrev && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const tabs = [...document.querySelectorAll('#settingsTabBar .settings-tab')];
        const idx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
        if (idx < 0 || !tabs.length) return;
        const targetIdx = event.key === 'Home'
          ? 0
          : (event.key === 'End' ? tabs.length - 1 : (idx + (isNext ? 1 : -1) + tabs.length) % tabs.length);
        const next = tabs[targetIdx];
        if (next) {
          next.focus();
          selectSettingsTab(next.dataset.tab);
        }
      });

      document.querySelector('#showSettingsInDockToggle')?.addEventListener('change', (event) => {
        onToggleShowInDock?.(event.currentTarget.checked);
      });

      document.querySelector('#settingsSearchInput')?.addEventListener('input', (event) => {
        filterSettingsByQuery(event.currentTarget.value);
      });

      document.querySelector('#settingsSearchClear')?.addEventListener('click', () => {
        const input = document.querySelector('#settingsSearchInput');
        if (input) {
          input.value = '';
          filterSettingsByQuery('');
          input.focus();
        }
      });

      document.addEventListener('keydown', (event) => {
        const inSettings = isSettingsWindow || settingsPanel?.classList?.contains('is-open');
        if (!inSettings) return;
        const searchEl = document.querySelector('#settingsSearchInput');
        if (!searchEl) return;
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
          event.preventDefault();
          searchEl.focus();
          searchEl.select();
          return;
        }
        if (event.key === 'Escape' && document.activeElement === searchEl && searchEl.value) {
          event.preventDefault();
          event.stopPropagation();
          searchEl.value = '';
          filterSettingsByQuery('');
        }
      });
    }

    return {
      getActiveTab: () => activeSettingsTab,
      selectSettingsTab,
      applySettingsNavLayout,
      filterSettingsByQuery,
    };
  }

  const api = Object.freeze({
    VALID_TABS,
    clearSettingsSearchMarks,
    highlightSettingsSearchMatches,
    createSettingsUIController,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeSettingsUI = api;
    globalScope.createSettingsUIController = createSettingsUIController;
  }
})(typeof window !== 'undefined' ? window : globalThis);
