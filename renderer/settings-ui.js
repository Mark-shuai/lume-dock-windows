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
    const rangeWraps = root.querySelectorAll('span.range-label-text');
    for (const wrap of rangeWraps) {
      const parent = wrap.parentNode;
      if (!parent) continue;
      while (wrap.firstChild) parent.insertBefore(wrap.firstChild, wrap);
      parent.removeChild(wrap);
      parent.normalize();
    }
  }

  // Bilingual search aliases so users in Chinese UI can type common English terms (e.g. "blur", "tray", "mica") and vice versa
  const BILINGUAL_SEARCH_ALIASES = Object.freeze({
    blur: ['模糊'],
    mica: ['云母'],
    acrylic: ['亚克力'],
    liquid: ['液态'],
    glass: ['玻璃'],
    opacity: ['透明', '不透明'],
    transparent: ['透明'],
    radius: ['圆角'],
    shadow: ['阴影'],
    tray: ['托盘'],
    clock: ['时钟', '时间'],
    weather: ['天气'],
    recycle: ['回收站'],
    trash: ['回收站'],
    sound: ['音效', '声音'],
    audio: ['音频', '音量', '音效'],
    lyrics: ['歌词'],
    island: ['灵动岛'],
    wallpaper: ['壁纸'],
    launcher: ['启动台', '全部应用'],
    hotkey: ['快捷键', '热键'],
    shortcut: ['快捷键'],
    startup: ['开机', '自启'],
    autostart: ['开机', '自启'],
    autohide: ['自动隐藏'],
    dodge: ['避让'],
    magnify: ['放大', '波浪'],
    reflection: ['倒影'],
    theme: ['主题', '皮肤'],
    language: ['语言'],
    backup: ['备份', '导入', '导出'],
    topbar: ['状态栏', '顶栏'],
    widget: ['小组件', '仪表盘'],
    clipboard: ['剪贴板'],
    snap: ['分屏', '吸附'],
    notification: ['通知'],
    alttab: ['切窗', 'alt+tab'],
    icon: ['图标'],
    size: ['大小', '尺寸'],
    border: ['边框'],
    color: ['颜色', '取色', '强调色'],
    frameless: ['隐藏底座背景', '无背景'],
    admin: ['管理员', '提权'],
    update: ['更新', '加速'],
  });

  const SEARCH_QUICK_CHIPS = Object.freeze([
    { zh: '透明', en: 'Glass' },
    { zh: '任务栏', en: 'Taskbar' },
    { zh: '快捷键', en: 'Hotkeys' },
    { zh: '托盘', en: 'Tray' },
    { zh: '启动台', en: 'Launcher' },
  ]);

  function expandQueryTerms(rawLower) {
    const terms = [rawLower];
    const clean = rawLower.replace(/[\s_-]+/g, '');
    for (const [alias, zhList] of Object.entries(BILINGUAL_SEARCH_ALIASES)) {
      if (clean === alias || (clean.length >= 3 && alias.startsWith(clean))) {
        for (const z of zhList) if (!terms.includes(z)) terms.push(z);
      }
    }
    return terms;
  }

  function highlightSettingsSearchMatches(block, queryTerms, pinyinQuery = '') {
    const terms = Array.isArray(queryTerms) ? queryTerms.filter(Boolean) : (queryTerms ? [queryTerms] : []);
    if (!block || (!terms.length && !pinyinQuery)) return 0;
    let matchCount = 0;
    const findPinyinSpan = pinyinQuery && globalScope.launcherSearch?.findPinyinSpan
      ? globalScope.launcherSearch.findPinyinSpan
      : null;
    const targets = block.querySelectorAll('strong, small, .section-title, .section-description, .range-row > span, summary > span, .preset-card > span:not(.preset-swatch)');
    for (const el of targets) {
      if (el.closest('select, option, input, textarea, pre, code, .range-row-actions, .is-search-hidden, .search-tab-jump-pill')) continue;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textNodes = [];
      let node;
      while ((node = walker.nextNode())) {
        if (node.parentElement?.closest('output, select, code, pre, mark')) continue;
        const rawText = node.nodeValue || '';
        const low = rawText.toLowerCase();
        if (terms.some((t) => low.includes(t)) || (findPinyinSpan && findPinyinSpan(rawText, pinyinQuery))) {
          textNodes.push(node);
        }
      }
      if (textNodes.length && el.matches('.range-row > span') && !el.querySelector(':scope > .range-label-text')) {
        const wrap = document.createElement('span');
        wrap.className = 'range-label-text';
        const stopBefore = el.querySelector(':scope > output, :scope > .range-row-actions, :scope > button');
        const toMove = [];
        for (const child of [...el.childNodes]) {
          if (child === stopBefore) break;
          if (child.nodeType === 1 && child.matches('output, .range-row-actions, button')) break;
          toMove.push(child);
        }
        if (toMove.length) {
          for (const nodeToMove of toMove) wrap.appendChild(nodeToMove);
          el.insertBefore(wrap, stopBefore || el.firstChild);
        }
      }
      for (const tn of textNodes) {
        const text = tn.nodeValue || '';
        const lower = text.toLowerCase();
        const hitTerm = terms.find((t) => lower.includes(t));
        if (hitTerm) {
          let cursor = 0;
          let idx = lower.indexOf(hitTerm, cursor);
          if (idx < 0) continue;
          const frag = document.createDocumentFragment();
          while (idx >= 0) {
            if (idx > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, idx)));
            const mark = document.createElement('mark');
            mark.className = 'settings-search-mark';
            mark.textContent = text.slice(idx, idx + hitTerm.length);
            frag.appendChild(mark);
            matchCount++;
            cursor = idx + hitTerm.length;
            idx = lower.indexOf(hitTerm, cursor);
          }
          if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
          tn.parentNode?.replaceChild(frag, tn);
        } else if (findPinyinSpan) {
          const span = findPinyinSpan(text, pinyinQuery);
          if (!span) continue;
          const [s, e] = span;
          const frag = document.createDocumentFragment();
          if (s > 0) frag.appendChild(document.createTextNode(text.slice(0, s)));
          const mark = document.createElement('mark');
          mark.className = 'settings-search-mark';
          mark.textContent = text.slice(s, e);
          frag.appendChild(mark);
          if (e < text.length) frag.appendChild(document.createTextNode(text.slice(e)));
          matchCount++;
          tn.parentNode?.replaceChild(frag, tn);
        }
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

    const SETTINGS_TAB_KEY = 'lume-settings-tab-v1';
    let activeSettingsTab = 'appearance';
    let modifiedFilterActive = false;
    let savedTabScrollState = null;
    try {
      const savedTab = localStorage.getItem(SETTINGS_TAB_KEY) || sessionStorage.getItem('lume-settings-tab');
      if (VALID_TABS.includes(savedTab)) activeSettingsTab = savedTab;
    } catch {}

    function isEn() {
      return typeof activeLocale === 'function' && activeLocale() === 'en-US';
    }

    function captureNormalScrollState(body) {
      if (!body || body.classList.contains('is-searching') || savedTabScrollState) return;
      const pane = body.querySelector(`.settings-tab-pane[data-tab-pane="${activeSettingsTab}"]`);
      const colScrollTops = pane
        ? [...pane.querySelectorAll(':scope > .panel-column')].map((col) => col.scrollTop || 0)
        : [];
      savedTabScrollState = {
        tabId: activeSettingsTab,
        bodyScrollTop: body.scrollTop || 0,
        colScrollTops,
      };
    }

    function restoreNormalScrollState(body, { skipRestore = false } = {}) {
      const saved = savedTabScrollState;
      savedTabScrollState = null;
      if (skipRestore || !saved || !body || saved.tabId !== activeSettingsTab) return;
      const apply = () => {
        if (!body || body.classList.contains('is-searching')) return;
        const pane = body.querySelector(`.settings-tab-pane[data-tab-pane="${saved.tabId}"]`);
        if (!pane || pane.hidden) return;
        if (saved.bodyScrollTop > 0) body.scrollTop = saved.bodyScrollTop;
        const cols = pane.querySelectorAll(':scope > .panel-column');
        saved.colScrollTops.forEach((top, idx) => {
          if (cols[idx] && top > 0) cols[idx].scrollTop = top;
        });
      };
      apply();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(apply);
    }

    function clearSearchTabJumpPills(root) {
      if (!root) return;
      root.querySelectorAll('.search-tab-jump-pill').forEach((el) => el.remove());
    }

    function getTabDisplayLabel(tabId) {
      const span = document.querySelector(`#settingsTabBar .settings-tab[data-tab="${tabId}"] > span`);
      const text = span?.textContent?.trim();
      if (text) return text;
      const en = isEn();
      const fallback = {
        appearance: en ? 'Appearance' : '外观与皮肤',
        icons: en ? 'Icons & Labels' : '图标与标签',
        motion: en ? 'Motion & Sound' : '动效与音效',
        position: en ? 'Position & Behavior' : '位置与行为',
        modules: en ? 'Modules & Launcher' : '模块与启动台',
        apps: en ? 'Apps & Scenes' : '应用与场景',
      };
      return fallback[tabId] || tabId;
    }

    function attachSearchTabJumpPill(block, tabId) {
      if (!block || !tabId) return;
      const heading = block.querySelector(':scope > .section-heading, :scope > summary');
      if (!heading || heading.querySelector(':scope > .search-tab-jump-pill')) return;
      const label = getTabDisplayLabel(tabId);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'search-tab-jump-pill';
      pill.dataset.jumpTab = tabId;
      pill.textContent = label;
      const tip = isEn() ? `Jump to “${label}” tab` : `跳转到「${label}」页签查看上下文`;
      pill.title = tip;
      pill.setAttribute('aria-label', tip);
      const anchorBefore = heading.querySelector(':scope > .heading-actions, :scope > .adv-badge');
      if (anchorBefore) heading.insertBefore(pill, anchorBefore);
      else heading.appendChild(pill);
    }

    let lastNavLayoutSig = '';
    function applySettingsNavLayout() {
      const s = getSettings();
      const layout = s.settingsNavLayout === 'horizontal' ? 'horizontal' : 'vertical';
      const en = isEn();
      const sig = `${layout}|${en ? 1 : 0}`;
      if (settingsPanel && settingsPanel.dataset.navLayout !== layout) {
        settingsPanel.dataset.navLayout = layout;
      }
      if (skipBind || sig === lastNavLayoutSig) return;
      lastNavLayoutSig = sig;
      const tabBar = document.querySelector('#settingsTabBar');
      if (tabBar) tabBar.setAttribute('aria-orientation', layout);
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

    function clearModifiedFilterDom(body) {
      if (!body) return;
      body.classList.remove('is-modified-filter');
      body.querySelectorAll('.is-mod-hidden').forEach((n) => n.classList.remove('is-mod-hidden'));
      body.querySelectorAll('details[data-mod-opened="1"]').forEach((d) => {
        d.open = false;
        delete d.dataset.modOpened;
      });
    }

    let modFilterRefs = null;
    function getModFilterRefs() {
      if (modFilterRefs && modFilterRefs.btn?.isConnected) return modFilterRefs;
      const btn = document.querySelector('#settingsModifiedFilterBtn');
      const countEl = document.querySelector('#settingsModifiedFilterCount');
      const labelEl = document.querySelector('#settingsModifiedFilterLabel');
      modFilterRefs = btn ? { btn, countEl, labelEl } : null;
      return modFilterRefs;
    }

    let cachedTabButtons = null;
    function syncTabModifiedBadges(s, schema) {
      if (skipBind || !schema) return;
      if (!cachedTabButtons || !cachedTabButtons.length || !cachedTabButtons[0]?.isConnected) {
        cachedTabButtons = [...document.querySelectorAll('#settingsTabBar .settings-tab[data-tab]')];
      }
      for (const tabBtn of cachedTabButtons) {
        const tabId = tabBtn.dataset.tab;
        if (!tabId || !schema.TAB_RESET_GROUPS[tabId]) continue;
        const cnt = schema.countTabModified(s, defaultSettings, tabId);
        let badge = tabBtn.querySelector(':scope > .settings-tab-mod-badge');
        if (cnt > 0) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'settings-tab-mod-badge';
            badge.setAttribute('aria-hidden', 'true');
            tabBtn.appendChild(badge);
          }
          const nextTxt = String(cnt);
          if (badge.textContent !== nextTxt) badge.textContent = nextTxt;
          if (badge.hidden) badge.hidden = false;
        } else if (badge && !badge.hidden) {
          badge.hidden = true;
        }
      }
    }

    function updateModifiedFilterBadge() {
      if (skipBind) return;
      const refs = getModFilterRefs();
      const schema = globalScope.lumeSettingsSchema;
      if (!schema) return;
      const s = getSettings();
      syncTabModifiedBadges(s, schema);
      if (!refs) return;
      const { btn, countEl, labelEl } = refs;
      const total = schema.countAllModified(s, defaultSettings);
      const en = isEn();
      const nextLabel = en ? 'Modified' : '已修改';
      const nextCount = String(total);
      if (labelEl && labelEl.textContent !== nextLabel) labelEl.textContent = nextLabel;
      if (countEl && countEl.textContent !== nextCount) countEl.textContent = nextCount;
      const nextHidden = total === 0 && !modifiedFilterActive;
      if (btn.hidden !== nextHidden) btn.hidden = nextHidden;
      if (btn.classList.contains('is-active') !== modifiedFilterActive) btn.classList.toggle('is-active', modifiedFilterActive);
      const nextPressed = String(modifiedFilterActive);
      if (btn.getAttribute('aria-pressed') !== nextPressed) btn.setAttribute('aria-pressed', nextPressed);
      const nextTitle = en
        ? `Show only settings changed from factory defaults (${total})`
        : `仅查看与出厂默认值不同的设置项（共 ${total} 项）`;
      if (btn.title !== nextTitle) btn.title = nextTitle;
    }

    function applyModifiedFilterDom() {
      if (skipBind) return;
      const body = document.querySelector('#settingsTabBody');
      const emptyEl = document.querySelector('#settingsSearchEmpty');
      const schema = globalScope.lumeSettingsSchema;
      if (!body || !schema) return;
      clearSearchTabJumpPills(body);
      clearSettingsSearchMarks(body);
      clearModifiedFilterDom(body);
      const panes = [...body.querySelectorAll('.settings-tab-pane')];
      if (!modifiedFilterActive) {
        body.classList.remove('is-searching');
        if (emptyEl) {
          emptyEl.hidden = true;
          if (emptyEl.dataset.defaultCopy) emptyEl.textContent = emptyEl.dataset.defaultCopy;
        }
        panes.forEach((p) => {
          p.classList.remove('is-search-empty-pane');
          p.hidden = p.dataset.tabPane !== activeSettingsTab;
          p.querySelectorAll('.is-search-hidden').forEach((n) => n.classList.remove('is-search-hidden'));
        });
        restoreNormalScrollState(body);
        return;
      }
      captureNormalScrollState(body);
      const s = getSettings();
      body.classList.add('is-searching', 'is-modified-filter');
      let totalHits = 0;
      panes.forEach((pane) => {
        const tabId = pane.dataset.tabPane;
        if (!schema.TAB_RESET_GROUPS[tabId]) {
          pane.hidden = true;
          pane.classList.add('is-search-empty-pane');
          return;
        }
        pane.hidden = false;
        let paneHits = 0;
        const blocks = [...pane.querySelectorAll(':scope > .panel-column > .material-section, :scope > .panel-column > .adv-fold, :scope > .panel-column > .profile-section')];
        blocks.forEach((block) => {
          const rows = [...block.querySelectorAll('.setting-row, .range-row, .compact-switch-tile')];
          let blockHits = 0;
          rows.forEach((row) => {
            const controls = [...row.querySelectorAll('input[id], select[id], textarea[id]')];
            const hit = controls.some((ctrl) => schema.isControlModified(ctrl, s, defaultSettings));
            row.classList.toggle('is-mod-hidden', !hit);
            if (hit) {
              blockHits++;
              let parentFold = row.closest('details.adv-fold');
              while (parentFold) {
                if (!parentFold.open) {
                  parentFold.open = true;
                  parentFold.dataset.modOpened = '1';
                }
                parentFold = parentFold.parentElement?.closest('details.adv-fold');
              }
            }
          });
          block.classList.toggle('is-mod-hidden', blockHits === 0);
          if (blockHits > 0) {
            paneHits += blockHits;
            if (block.tagName === 'DETAILS' && !block.open) {
              block.open = true;
              block.dataset.modOpened = '1';
            }
            attachSearchTabJumpPill(block, tabId);
          }
        });
        pane.classList.toggle('is-search-empty-pane', paneHits === 0);
        pane.hidden = paneHits === 0;
        totalHits += paneHits;
      });
      if (emptyEl) {
        if (!emptyEl.dataset.defaultCopy) emptyEl.dataset.defaultCopy = emptyEl.textContent;
        emptyEl.hidden = totalHits > 0;
        if (totalHits === 0) {
          emptyEl.textContent = isEn()
            ? 'All settings are currently at their factory defaults.'
            : '当前所有设置项均为出厂默认值。';
        }
      }
    }

    function setModifiedFilter(enabled) {
      const next = Boolean(enabled);
      if (next) {
        const searchEl = document.querySelector('#settingsSearchInput');
        if (searchEl && searchEl.value) {
          searchEl.value = '';
          filterSettingsByQuery('', { preserveScrollState: true });
        }
      }
      modifiedFilterActive = next;
      updateModifiedFilterBadge();
      applyModifiedFilterDom();
    }

    function refreshModifiedFilter() {
      // Keep rows visible in-place while the user drags/resets controls inside Modified view;
      // only update the badge count so items never vanish out from under the cursor mid-edit.
      updateModifiedFilterBadge();
    }

    function selectSettingsTab(tabId) {
      const valid = VALID_TABS.includes(tabId) ? tabId : 'appearance';
      if (savedTabScrollState && savedTabScrollState.tabId !== valid) {
        savedTabScrollState = null;
      }
      activeSettingsTab = valid;
      try { localStorage.setItem(SETTINGS_TAB_KEY, valid); } catch {}
      if (modifiedFilterActive) {
        modifiedFilterActive = false;
        updateModifiedFilterBadge();
        const body = document.querySelector('#settingsTabBody');
        clearSearchTabJumpPills(body);
        clearModifiedFilterDom(body);
        body?.classList.remove('is-searching');
      }
      if (skipBind) return;
      document.querySelectorAll('#settingsTabBar .settings-tab').forEach((btn) => {
        btn.setAttribute('aria-selected', String(btn.dataset.tab === valid));
      });
      document.querySelectorAll('#settingsTabBody .settings-tab-pane').forEach((pane) => {
        pane.classList.remove('is-search-empty-pane');
        pane.hidden = pane.dataset.tabPane !== valid;
      });
      onTabChanged?.(valid);
    }

    const rowPinyinCache = new WeakMap();
    function getRowPinyinIndex(el) {
      const searchEngine = globalScope.launcherSearch;
      if (!searchEngine?.indexNames) return null;
      const titleText = (el.querySelector('strong, .section-title')?.textContent || el.firstElementChild?.textContent || el.textContent || '').trim().slice(0, 48);
      const descText = (el.querySelector('small, .section-description')?.textContent || '').trim().slice(0, 64);
      const sig = `${titleText}|${descText}`;
      const cached = rowPinyinCache.get(el);
      if (cached && cached.sig === sig) return cached.indexed;
      const parts = [titleText, descText].filter(Boolean);
      const indexed = parts.length ? searchEngine.indexNames(parts) : null;
      rowPinyinCache.set(el, { sig, indexed });
      return indexed;
    }

    function matchesSearchTerms(el, rawLower, terms, preparedPinyin) {
      const text = (el.textContent || '').toLowerCase();
      if (terms.some((t) => text.includes(t))) return true;
      if (preparedPinyin && globalScope.launcherSearch?.score) {
        const indexed = getRowPinyinIndex(el);
        if (indexed && globalScope.launcherSearch.score(indexed, preparedPinyin) >= 330) return true;
      }
      return false;
    }

    function getVisibleBlockCopy(block) {
      const chunks = [];
      for (const el of block.querySelectorAll('.section-title, .section-description, summary > span, .preset-card > span:not(.preset-swatch)')) {
        if (el.closest('pre, code, script, style')) continue;
        chunks.push(el.textContent || '');
      }
      return chunks.join(' ').toLowerCase();
    }

    function filterSettingsByQuery(raw, { preserveScrollState = false, skipScrollRestore = false } = {}) {
      if (skipBind) return;
      const q = String(raw || '').trim().toLowerCase();
      const body = document.querySelector('#settingsTabBody');
      const emptyEl = document.querySelector('#settingsSearchEmpty');
      const clearBtn = document.querySelector('#settingsSearchClear');
      const countEl = document.querySelector('#settingsSearchCount');
      if (q && modifiedFilterActive) {
        modifiedFilterActive = false;
        updateModifiedFilterBadge();
        clearModifiedFilterDom(body);
      }
      if (emptyEl && emptyEl.dataset.defaultCopy) emptyEl.textContent = emptyEl.dataset.defaultCopy;
      if (clearBtn) clearBtn.hidden = !q;
      if (!body) return;
      clearSearchTabJumpPills(body);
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
        if (!preserveScrollState) restoreNormalScrollState(body, { skipRestore: skipScrollRestore });
        return;
      }
      captureNormalScrollState(body);
      const terms = expandQueryTerms(q);
      const isAsciiPinyin = /^[a-z]{2,32}$/.test(q) && Boolean(globalScope.launcherSearch?.prepareQuery);
      const preparedPinyin = isAsciiPinyin ? globalScope.launcherSearch.prepareQuery(q) : null;
      body.classList.add('is-searching');
      let totalHits = 0;
      panes.forEach((pane) => {
        pane.hidden = false;
        pane.querySelectorAll('.is-search-hidden').forEach((n) => n.classList.remove('is-search-hidden'));
        let paneHits = 0;
        const blocks = [...pane.querySelectorAll(':scope > .panel-column > .material-section, :scope > .panel-column > .adv-fold, :scope > .panel-column > .profile-section')];
        blocks.forEach((block) => {
          const rows = [...block.querySelectorAll('.setting-row, .range-row, .compact-switch-tile')];
          let rowHits = 0;
          const rowMatchFlags = rows.map((row) => {
            const hit = matchesSearchTerms(row, q, terms, preparedPinyin);
            if (hit) rowHits++;
            return hit;
          });
          const headingEl = block.querySelector(':scope > .section-heading, :scope > summary');
          const headingMatched = headingEl ? matchesSearchTerms(headingEl, q, terms, preparedPinyin) : false;
          // Exclude <pre>/<code> generated config snippets from matching as prose
          const visibleCopyMatched = !rowHits && !headingMatched && terms.some((t) => getVisibleBlockCopy(block).includes(t));
          const matched = rowHits > 0 || headingMatched || visibleCopyMatched;
          block.classList.toggle('is-search-hidden', !matched);
          if (matched) {
            paneHits++;
            // Row-level precision filtering: whenever >=1 row inside a card matches, hide unrelated sibling rows (even if card title also matched)
            if (rowHits > 0) {
              rows.forEach((row, idx) => {
                row.classList.toggle('is-search-hidden', !rowMatchFlags[idx]);
                if (rowMatchFlags[idx]) {
                  let parentFold = row.closest('details.adv-fold');
                  while (parentFold) {
                    if (!parentFold.open) {
                      parentFold.open = true;
                      parentFold.dataset.searchOpened = '1';
                    }
                    parentFold = parentFold.parentElement?.closest('details.adv-fold');
                  }
                }
              });
              // Hide unrelated auxiliary boxes (e.g. Windhawk status bar / code preview) when row-level filter is active
              block.querySelectorAll('.wh-status-box, .wh-code-wrap, .wh-actions-row, .setting-mutual-notice, .preset-grid').forEach((aux) => {
                const auxText = (aux.textContent || '').toLowerCase();
                if (!terms.some((t) => auxText.includes(t)) && !aux.querySelector('.setting-row:not(.is-search-hidden), .range-row:not(.is-search-hidden)')) {
                  aux.classList.add('is-search-hidden');
                }
              });
            }
            if (block.tagName === 'DETAILS' && !block.open) {
              block.open = true;
              block.dataset.searchOpened = '1';
            }
            block.querySelectorAll('details.adv-fold').forEach((sub) => {
              const subVisibleRows = [...sub.querySelectorAll('.setting-row, .range-row, .compact-switch-tile')].some((r) => !r.classList.contains('is-search-hidden'));
              const subSummary = sub.querySelector(':scope > summary');
              const subSummaryHit = subSummary ? matchesSearchTerms(subSummary, q, terms, preparedPinyin) : false;
              if ((subVisibleRows || subSummaryHit) && !sub.open) {
                sub.open = true;
                sub.dataset.searchOpened = '1';
              } else if (!subVisibleRows && !subSummaryHit && rowHits > 0) {
                sub.classList.add('is-search-hidden');
              }
            });
            highlightSettingsSearchMatches(block, terms, isAsciiPinyin ? q : '');
            attachSearchTabJumpPill(block, pane.dataset.tabPane);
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

      // Modules sticky quick-jump anchor bar + scroll-spy highlight sync
      let anchorScrollLockUntil = 0;
      function setActiveModulesAnchor(targetId) {
        if (!targetId) return;
        document.querySelectorAll('#modulesAnchorBar .modules-anchor-btn').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.jumpTarget === targetId);
        });
      }
      document.querySelector('#modulesAnchorBar')?.addEventListener('click', (event) => {
        const btn = event.target.closest('.modules-anchor-btn[data-jump-target]');
        if (!btn) return;
        const targetId = btn.dataset.jumpTarget;
        const heading = document.getElementById(targetId);
        const section = heading?.closest('.material-section') || heading;
        if (!section) return;
        anchorScrollLockUntil = Date.now() + 500;
        setActiveModulesAnchor(targetId);
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        section.classList.remove('section-jump-flash');
        void section.offsetWidth;
        section.classList.add('section-jump-flash');
        setTimeout(() => section.classList.remove('section-jump-flash'), 950);
      });
      const modulesPane = document.querySelector('.settings-tab-pane[data-tab-pane="modules"]');
      if (modulesPane) {
        let spyFrame = 0;
        const syncModulesScrollSpy = () => {
          spyFrame = 0;
          if (activeSettingsTab !== 'modules' || Date.now() < anchorScrollLockUntil) return;
          const bodyEl = document.querySelector('#settingsTabBody');
          if (!bodyEl || bodyEl.classList.contains('is-searching')) return;
          const anchorBar = document.querySelector('#modulesAnchorBar');
          const refTop = (anchorBar?.getBoundingClientRect().bottom || bodyEl.getBoundingClientRect().top) + 28;
          const anchorBtns = [...document.querySelectorAll('#modulesAnchorBar .modules-anchor-btn[data-jump-target]')];
          let bestId = anchorBtns[0]?.dataset.jumpTarget || '';
          let bestScore = Infinity;
          for (const b of anchorBtns) {
            const tid = b.dataset.jumpTarget;
            const sec = document.getElementById(tid)?.closest('.material-section') || document.getElementById(tid);
            if (!sec) continue;
            const r = sec.getBoundingClientRect();
            if (r.bottom < refTop - 20) continue;
            const dist = Math.abs(r.top - refTop);
            if (dist < bestScore) {
              bestScore = dist;
              bestId = tid;
            }
          }
          if (bestId) setActiveModulesAnchor(bestId);
        };
        const scheduleSpy = () => {
          if (!spyFrame) spyFrame = requestAnimationFrame(syncModulesScrollSpy);
        };
        document.querySelector('#settingsTabBody')?.addEventListener('scroll', scheduleSpy, { passive: true });
        modulesPane.querySelectorAll(':scope > .panel-column').forEach((col) => {
          col.addEventListener('scroll', scheduleSpy, { passive: true });
        });
      }

      function resetSettingsRowToDefault(row) {
        const schema = globalScope.lumeSettingsSchema;
        if (!schema || !row) return false;
        if (row.classList.contains('range-row')) {
          const input = row.querySelector('input[type="range"][id]');
          if (!input) return false;
          const spec = schema.SLIDER_BY_ID.get(input.id);
          if (!spec || !(spec.key in defaultSettings)) return false;
          const s = getSettings();
          const defVal = defaultSettings[spec.key];
          if (schema.valuesEqual(Number(s[spec.key]), Number(defVal))) return false;
          input.value = String(defVal);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          const defLabel = schema.formatSliderValue(spec, defVal);
          showToast(isEn() ? `Reset slider to default (${defLabel})` : `已恢复默认值（${defLabel}）`);
          return true;
        }
        const controls = [...row.querySelectorAll('input[id]:not([type="range"]), select[id]')];
        const s = getSettings();
        let resetAny = false;
        for (const ctrl of controls) {
          const key = schema.resolveControlSettingKey(ctrl, defaultSettings);
          if (!key || !(key in defaultSettings)) continue;
          const defVal = defaultSettings[key];
          if (schema.valuesEqual(s[key], defVal)) continue;
          if (ctrl.type === 'checkbox') {
            ctrl.checked = Boolean(defVal);
            ctrl.dispatchEvent(new Event('change', { bubbles: true }));
            resetAny = true;
          } else {
            ctrl.value = String(defVal);
            if (ctrl.type === 'color') {
              ctrl.dispatchEvent(new Event('input', { bubbles: true }));
            }
            ctrl.dispatchEvent(new Event('change', { bubbles: true }));
            resetAny = true;
          }
        }
        if (resetAny) {
          showToast(isEn() ? 'Reset setting to factory default' : '已恢复该项出厂默认');
        }
        return resetAny;
      }

      // Click inline ↺ reset button on any modified slider / switch / select row
      settingsPanel?.addEventListener('click', (event) => {
        const resetBtn = event.target.closest('.row-reset-btn');
        if (!resetBtn) return;
        event.preventDefault();
        event.stopPropagation();
        const row = resetBtn.closest('.range-row, .setting-row, .compact-switch-tile');
        if (row) resetSettingsRowToDefault(row);
      });

      // Double-click any Settings range slider OR modified switch/select title to reset to factory default
      settingsPanel?.addEventListener('dblclick', (event) => {
        const rangeRow = event.target.closest('.range-row');
        if (rangeRow) {
          resetSettingsRowToDefault(rangeRow);
          return;
        }
        const modRow = event.target.closest('.setting-row.is-modified, .compact-switch-tile.is-modified');
        if (!modRow || event.target.closest('input, select, textarea, button, a')) return;
        resetSettingsRowToDefault(modRow);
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

      document.querySelector('#settingsModifiedFilterBtn')?.addEventListener('click', () => {
        setModifiedFilter(!modifiedFilterActive);
      });

      // Cross-tab search / modified-filter category jump badge -> clear filter, switch tab & scroll to card
      document.querySelector('#settingsTabBody')?.addEventListener('click', (event) => {
        const pill = event.target.closest('.search-tab-jump-pill[data-jump-tab]');
        if (!pill) return;
        event.preventDefault();
        event.stopPropagation();
        const targetTab = pill.dataset.jumpTab;
        const targetBlock = pill.closest('.material-section, .adv-fold, .profile-section');
        savedTabScrollState = null;
        const searchEl = document.querySelector('#settingsSearchInput');
        if (searchEl && searchEl.value) searchEl.value = '';
        cancelPendingSearchFilter();
        if (modifiedFilterActive) {
          modifiedFilterActive = false;
          updateModifiedFilterBadge();
          clearModifiedFilterDom(document.querySelector('#settingsTabBody'));
        }
        filterSettingsByQuery('', { skipScrollRestore: true });
        selectSettingsTab(targetTab);
        if (targetBlock) {
          if (targetBlock.tagName === 'DETAILS') targetBlock.open = true;
          const jumpFocus = () => {
            targetBlock.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
            targetBlock.classList.remove('section-jump-flash');
            void targetBlock.offsetWidth;
            targetBlock.classList.add('section-jump-flash');
            setTimeout(() => targetBlock.classList.remove('section-jump-flash'), 950);
          };
          if (typeof requestAnimationFrame === 'function') requestAnimationFrame(jumpFocus);
          else jumpFocus();
        }
      });

      // Auto-close Settings toolbar dropdowns when picking an action or clicking outside
      document.addEventListener('click', (event) => {
        const openMenus = document.querySelectorAll('#manageToolbar details.toolbar-dropdown[open]');
        if (!openMenus.length) return;
        for (const menu of openMenus) {
          if (!menu.contains(event.target) || event.target.closest('.toolbar-dropdown-menu button')) {
            menu.open = false;
          }
        }
      });

      const SEARCH_COALESCE_MS = 45;
      let searchCoalesceTimer = 0;
      let searchPendingQuery = '';
      function cancelPendingSearchFilter() {
        if (searchCoalesceTimer) {
          clearTimeout(searchCoalesceTimer);
          searchCoalesceTimer = 0;
        }
      }
      function scheduleSettingsSearchFilter(rawQuery, { immediate = false } = {}) {
        const value = String(rawQuery ?? '');
        if (immediate || !value.trim()) {
          cancelPendingSearchFilter();
          filterSettingsByQuery(value);
          return;
        }
        searchPendingQuery = value;
        cancelPendingSearchFilter();
        searchCoalesceTimer = setTimeout(() => {
          searchCoalesceTimer = 0;
          filterSettingsByQuery(searchPendingQuery);
        }, SEARCH_COALESCE_MS);
      }

      const searchInputEl = document.querySelector('#settingsSearchInput');
      const searchChipsEl = document.querySelector('#settingsSearchChips');
      function renderSearchQuickChips() {
        if (!searchChipsEl) return;
        const en = isEn();
        searchChipsEl.setAttribute('aria-label', en ? 'Quick search terms' : '快捷搜索词');
        searchChipsEl.replaceChildren();
        for (const item of SEARCH_QUICK_CHIPS) {
          const term = en ? item.en : item.zh;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'settings-search-chip';
          btn.dataset.searchChip = term;
          btn.textContent = term;
          btn.addEventListener('mousedown', (ev) => ev.preventDefault());
          btn.addEventListener('click', () => {
            if (!searchInputEl) return;
            searchInputEl.value = term;
            searchChipsEl.hidden = true;
            cancelPendingSearchFilter();
            filterSettingsByQuery(term);
          });
          searchChipsEl.appendChild(btn);
        }
      }
      function syncSearchQuickChipsVisibility() {
        if (!searchChipsEl || !searchInputEl) return;
        const shouldShow = document.activeElement === searchInputEl && !searchInputEl.value.trim();
        if (shouldShow) renderSearchQuickChips();
        searchChipsEl.hidden = !shouldShow;
      }
      searchInputEl?.addEventListener('focus', syncSearchQuickChipsVisibility);
      searchInputEl?.addEventListener('blur', () => {
        if (searchChipsEl) searchChipsEl.hidden = true;
      });
      searchInputEl?.addEventListener('input', (event) => {
        syncSearchQuickChipsVisibility();
        // Real user keystrokes coalesce across 45ms bursts; programmatic/test events & empty clears run synchronously
        scheduleSettingsSearchFilter(event.currentTarget.value, { immediate: !event.isTrusted });
      });
      searchInputEl?.addEventListener('compositionend', (event) => {
        syncSearchQuickChipsVisibility();
        scheduleSettingsSearchFilter(event.currentTarget.value, { immediate: true });
      });

      document.querySelector('#settingsSearchClear')?.addEventListener('click', () => {
        const input = document.querySelector('#settingsSearchInput');
        if (input) {
          input.value = '';
          cancelPendingSearchFilter();
          filterSettingsByQuery('');
          input.focus();
          syncSearchQuickChipsVisibility();
        }
      });

      document.addEventListener('keydown', (event) => {
        const inSettings = isSettingsWindow || settingsPanel?.classList?.contains('is-open');
        if (!inSettings) return;
        const searchEl = document.querySelector('#settingsSearchInput');
        if (!searchEl) return;
        if ((event.ctrlKey || event.metaKey || event.altKey) && !event.shiftKey && /^[1-6]$/.test(event.key)) {
          const activeTag = document.activeElement?.tagName;
          if (!event.ctrlKey && !event.metaKey && (activeTag === 'INPUT' || activeTag === 'TEXTAREA')) return;
          event.preventDefault();
          const tabId = VALID_TABS[Number(event.key) - 1];
          if (tabId) {
            if (searchEl.value) {
              searchEl.value = '';
              cancelPendingSearchFilter();
              filterSettingsByQuery('');
            }
            selectSettingsTab(tabId);
          }
          return;
        }
        if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'f') {
          event.preventDefault();
          searchEl.focus();
          searchEl.select();
          return;
        }
        if (event.key === 'Escape' && document.activeElement === searchEl && searchEl.value) {
          event.preventDefault();
          event.stopImmediatePropagation();
          searchEl.value = '';
          cancelPendingSearchFilter();
          filterSettingsByQuery('');
          return;
        }
        if (event.key === 'Escape' && modifiedFilterActive) {
          event.preventDefault();
          event.stopImmediatePropagation();
          setModifiedFilter(false);
          return;
        }
        const openDropdown = event.key === 'Escape' ? document.querySelector('#manageToolbar .toolbar-dropdown[open]') : null;
        if (openDropdown) {
          event.preventDefault();
          event.stopImmediatePropagation();
          openDropdown.open = false;
        }
      });

      updateModifiedFilterBadge();
    }

    return {
      getActiveTab: () => activeSettingsTab,
      selectSettingsTab,
      applySettingsNavLayout,
      filterSettingsByQuery,
      setModifiedFilter,
      isModifiedFilterActive: () => modifiedFilterActive,
      refreshModifiedFilter,
    };
  }

  const api = Object.freeze({
    VALID_TABS,
    BILINGUAL_SEARCH_ALIASES,
    SEARCH_QUICK_CHIPS,
    expandQueryTerms,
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
