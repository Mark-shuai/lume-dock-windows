(function initLumeAppearancePresetsUI(globalScope) {
  'use strict';

  const APPEARANCE_PRESETS = {
    'macos-dark': { label: '默认深灰', theme: 'dark', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF', glassRadius: 22, glassOpacity: 35, glassBlur: 28, glassHighlight: 65, glassShadow: 24 },
    'macos-light': { label: '银灰浅色', theme: 'light', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF', glassRadius: 22, glassOpacity: 46, glassBlur: 32, glassHighlight: 82, glassShadow: 18 },
    'liquid-glass': { label: '液态玻璃', theme: 'system', glassStyle: 'liquid', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#64D2FF', glassRadius: 28, glassOpacity: 20, glassBlur: 38, glassHighlight: 90, glassShadow: 16 },
    'win11-acrylic': { label: 'Win11 亚克力', theme: 'light', glassStyle: 'acrylic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF', glassRadius: 20, glassOpacity: 44, glassBlur: 32, glassHighlight: 72, glassShadow: 18 },
    'acrylic-dark': { label: '深邃亚克力', theme: 'dark', glassStyle: 'acrylic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#64D2FF', glassRadius: 20, glassOpacity: 44, glassBlur: 32, glassHighlight: 58, glassShadow: 28 },
    'aurora-glass': { label: '极光液态', theme: 'dark', glassStyle: 'liquid', glassTexture: 'aurora', hideDockBackground: false, iconReflection: false, accentColor: '#BF5AF2', glassRadius: 28, glassOpacity: 24, glassBlur: 40, glassHighlight: 88, glassShadow: 22 },
    'crisp-contrast': { label: '沉稳高对比', theme: 'dark', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF', glassRadius: 16, glassOpacity: 62, glassBlur: 14, glassHighlight: 42, glassShadow: 36 },
    'floating-reflection': { label: '浮空倒影', theme: 'dark', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: true, iconReflection: true, accentColor: '#64D2FF', glassRadius: 22, glassOpacity: 0, glassBlur: 0, glassHighlight: 0, glassShadow: 0 },
    'minimal-clear': { label: '透明极简', theme: 'dark', glassStyle: 'liquid', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#E2E8F0', glassRadius: 26, glassOpacity: 10, glassBlur: 18, glassHighlight: 52, glassShadow: 10 },
    'cyber-neon': { label: '赛博霓虹', theme: 'dark', glassStyle: 'liquid', glassTexture: 'cyber', hideDockBackground: false, iconReflection: false, accentColor: '#FF375F', glassRadius: 18, glassOpacity: 36, glassBlur: 24, glassHighlight: 86, glassShadow: 32 },
    'warm-paper': { label: '暖白纸感', theme: 'light', glassStyle: 'classic', glassTexture: 'paper', hideDockBackground: false, iconReflection: false, accentColor: '#D97706', glassRadius: 20, glassOpacity: 62, glassBlur: 18, glassHighlight: 72, glassShadow: 16 },
    'deep-ocean': { label: '深海磨砂', theme: 'dark', glassStyle: 'liquid', glassTexture: 'ocean', hideDockBackground: false, iconReflection: false, accentColor: '#38BDF8', glassRadius: 24, glassOpacity: 40, glassBlur: 34, glassHighlight: 78, glassShadow: 26 },
    'shelf-3d-glass': { label: '3D 立体台面', theme: 'dark', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: false, iconReflection: true, accentColor: '#64D2FF', glassRadius: 14, glassOpacity: 34, glassBlur: 22, glassHighlight: 80, glassShadow: 36, dockShape: 'shelf-3d', separatorStyle: 'glow', indicatorStyle: 'glow-bar' },
    'mono-minimal': { label: '极简单色', theme: 'dark', glassStyle: 'classic', glassTexture: 'none', hideDockBackground: false, iconReflection: false, accentColor: '#E2E8F0', glassRadius: 20, glassOpacity: 42, glassBlur: 26, glassHighlight: 48, glassShadow: 18, dockShape: 'pill', iconColorize: 'mono', separatorStyle: 'dot', indicatorStyle: 'bar' },
    'neon-full-bar': { label: '流光贴边条', theme: 'dark', glassStyle: 'liquid', glassTexture: 'cyber', hideDockBackground: false, iconReflection: false, accentColor: '#38BDF8', glassRadius: 18, glassOpacity: 46, glassBlur: 30, glassHighlight: 88, glassShadow: 28, dockShape: 'bar', dockBorderWidth: 2, dockBorderColor: 'accent', separatorStyle: 'glow', indicatorStyle: 'glow-bar' },
  };

  const PRESET_KEYS = [
    'theme', 'glassStyle', 'glassTexture', 'hideDockBackground', 'iconReflection',
    'accentColor', 'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow',
  ];

  const PRESET_EXTRAS = {
    dockShape: 'pill',
    dockBorderWidth: 1,
    dockBorderColor: 'auto',
    iconColorize: 'none',
    separatorStyle: 'line',
    indicatorStyle: 'dot',
  };

  const SAVED_THEME_VISUAL_KEYS = [
    'theme', 'glassStyle', 'glassTexture', 'dockGradStart', 'dockGradEnd', 'dockGradAngle',
    'dockShape', 'dockBorderWidth', 'dockBorderColor', 'dockPaddingX', 'dockPaddingY', 'separatorStyle',
    'hideDockBackground', 'iconReflection', 'reflectionOpacity', 'reflectionHeight', 'reflectionGap',
    'accentColor', 'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow',
    'iconSize', 'iconGap', 'iconShape', 'iconCornerRadius', 'iconShadow', 'iconColorize', 'iconSaturation', 'iconBrightness',
    'labelMode', 'labelFontSize', 'labelColor', 'labelBgOpacity', 'indicatorStyle', 'indicatorColor', 'indicatorSize',
    'hoverEffect', 'clickEffect',
  ];

  function extractVisualSnapshot(source = {}) {
    const out = {};
    for (const key of SAVED_THEME_VISUAL_KEYS) {
      if (source && source[key] !== undefined) out[key] = source[key];
    }
    return out;
  }

  function createAppearancePresetsUI(deps = {}) {
    const {
      getSettings,
      getSavedThemes,
      setSavedThemes,
      getSavedThemesKey,
      getContinuousTrustedInputDepth,
      scheduleDeferredDragUiSync,
      getThemeSelect,
      getGlassControls,
      getSystemTheme,
      isSettingsWindow,
      isTopBarWindow,
      isMirrorDock,
      $pref,
      setCssVar,
      setDataset,
      normalizeSettings,
      applyTheme,
      applyGlassSettings,
      applyDockPreferences,
      syncPreferenceControls,
      persistPreferences,
      writeSharedState,
      boundedString,
      activeLocale,
      showToast,
      recordTimeMachineAuto,
    } = deps;

    let cachedPresetButtons = null;
    let dayNightTimer = null;
    let lastAppliedDayNightKey = '';

    function syncPresetButtons({ force = false } = {}) {
      if (!force && (getContinuousTrustedInputDepth?.() || 0) > 0) {
        scheduleDeferredDragUiSync?.();
        return;
      }
      const settings = getSettings();
      if (!cachedPresetButtons || (cachedPresetButtons.length && !cachedPresetButtons[0]?.isConnected)) {
        cachedPresetButtons = [...document.querySelectorAll('[data-preset]')];
      }
      for (let i = 0; i < cachedPresetButtons.length; i++) {
        const button = cachedPresetButtons[i];
        const preset = APPEARANCE_PRESETS[button.dataset.preset];
        const active = Boolean(preset)
          && PRESET_KEYS.every(key => settings[key] === preset[key])
          && Object.entries(PRESET_EXTRAS).every(([k, defVal]) => (settings[k] ?? defVal) === (preset[k] ?? defVal));
        const nextPressed = String(active);
        if (button.getAttribute('aria-pressed') !== nextPressed) button.setAttribute('aria-pressed', nextPressed);
      }
    }

    function syncGlassInputsFromSettings() {
      const settings = getSettings();
      const themeSelect = getThemeSelect?.();
      if (themeSelect) themeSelect.value = settings.theme;
      const glassControls = getGlassControls?.() || [];
      for (const [controlId, outputId, unit] of glassControls) {
        const ctrl = $pref(`#${controlId}`);
        const out = $pref(`#${outputId}`);
        if (ctrl) ctrl.value = settings[controlId];
        if (out) out.textContent = `${settings[controlId]}${unit}`;
      }
    }

    function restoreVisualSnapshot(snapshot, { skipPersist = false } = {}) {
      if (!snapshot) return false;
      const settings = getSettings();
      const clean = normalizeSettings({ ...settings, ...snapshot });
      for (const key of SAVED_THEME_VISUAL_KEYS) {
        if (snapshot[key] !== undefined) settings[key] = clean[key];
      }
      syncGlassInputsFromSettings();
      applyTheme();
      applyGlassSettings();
      applyDockPreferences({ forceLayout: true });
      syncPreferenceControls({ forceHeavy: true });
      if (!skipPersist) persistPreferences({ immediate: true });
      return true;
    }

    function applyAppearancePreset(id, { silent = false, skipPersist = false } = {}) {
      const preset = APPEARANCE_PRESETS[id];
      if (!preset) return false;
      const settings = getSettings();
      const prevVisual = !silent ? extractVisualSnapshot(settings) : null;
      if (!silent && !skipPersist && typeof recordTimeMachineAuto === 'function') {
        recordTimeMachineAuto(`切换「${preset.label}」前`);
      }
      for (const key of PRESET_KEYS) settings[key] = preset[key];
      for (const [key, defVal] of Object.entries(PRESET_EXTRAS)) {
        settings[key] = preset[key] !== undefined ? preset[key] : defVal;
      }
      if (id === 'floating-reflection' && settings.clickEffect === 'off') settings.clickEffect = 'ripple';
      syncGlassInputsFromSettings();
      applyTheme();
      applyGlassSettings();
      applyDockPreferences();
      syncPreferenceControls();
      if (!skipPersist) persistPreferences();
      if (!silent) {
        const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
        showToast(
          isEn ? `Applied preset: ${preset.label}` : `已应用外观预设：${preset.label}`,
          prevVisual ? {
            actionLabel: isEn ? 'Undo' : '撤销',
            durationMs: 5200,
            onAction: () => {
              restoreVisualSnapshot(prevVisual, { skipPersist });
              showToast(isEn ? 'Restored previous appearance' : '已撤销外观预设切换');
            },
          } : null,
        );
      }
      return true;
    }

    function updateMiniDockPreview(overridePatch = null, overrideLabel = '') {
      const miniDock = $pref('#settingsMiniDock');
      const summaryEl = $pref('#miniPreviewSummary');
      const hintEl = $pref('#miniPreviewCompareHint');
      if (!miniDock) return;
      const settings = getSettings();
      const systemTheme = getSystemTheme?.();
      const s = overridePatch ? { ...settings, ...overridePatch } : settings;
      const isLight = s.theme === 'light' || (s.theme === 'system' && Boolean(systemTheme?.matches));
      const floating = Boolean(s.hideDockBackground);
      const shape = s.dockShape || 'pill';
      const setCls = (cls, on) => { if (miniDock.classList.contains(cls) !== on) miniDock.classList.toggle(cls, on); };
      setCls('is-floating', floating);
      setCls('is-islands', !floating && shape === 'islands');
      setCls('is-bar', !floating && shape === 'bar');
      setCls('is-shelf3d', !floating && shape === 'shelf-3d');
      setCls('has-reflection', Boolean(s.iconReflection));
      setDataset(miniDock, 'sep', s.separatorStyle || 'line');
      setDataset(miniDock, 'ind', s.indicatorStyle || 'dot');
      const radius = Math.max(0, Math.min(28, Math.round((Number(s.glassRadius) || 22) * 0.72)));
      const op = Math.max(0, Math.min(85, Number(s.glassOpacity) || 35)) / 100;
      const bw = Math.max(0, Math.min(4, Math.round(Number(s.dockBorderWidth ?? 1))));
      const bc = s.dockBorderColor === 'accent'
        ? (s.accentColor || '#0A84FF')
        : (s.dockBorderColor && s.dockBorderColor !== 'auto' ? s.dockBorderColor : (isLight ? 'rgb(255 255 255 / .72)' : 'rgb(255 255 255 / .28)'));
      const texBgMap = {
        aurora: 'linear-gradient(125deg, rgb(56 189 248 / .48), rgb(168 85 247 / .44), rgb(244 114 182 / .38))',
        sunset: 'linear-gradient(125deg, rgb(251 146 60 / .52), rgb(244 63 94 / .48), rgb(168 85 247 / .42))',
        ocean: 'linear-gradient(130deg, rgb(14 116 144 / .58), rgb(30 58 138 / .58))',
        cyber: 'linear-gradient(125deg, rgb(236 72 153 / .45), rgb(15 23 42 / .78), rgb(6 182 212 / .48))',
        paper: 'linear-gradient(180deg, rgb(250 245 235 / .86), rgb(241 232 216 / .84))',
        custom: `linear-gradient(${Number(s.dockGradAngle ?? 135)}deg, ${s.dockGradStart || '#38BDF8'}, ${s.dockGradEnd || '#A855F7'})`,
      };
      const baseGlass = isLight
        ? `rgb(248 250 255 / ${Math.max(0.18, Math.min(0.88, op + 0.24)).toFixed(2)})`
        : `rgb(28 32 42 / ${Math.max(0.14, Math.min(0.86, op + 0.16)).toFixed(2)})`;
      const miniBg = texBgMap[s.glassTexture] || baseGlass;
      const iconR = s.iconShape === 'circle' ? '50%' : s.iconShape === 'squircle' ? '26%' : s.iconShape === 'custom' ? `${Number(s.iconCornerRadius ?? 22)}%` : '7px';
      const filterParts = [];
      if (s.iconColorize === 'mono') filterParts.push('grayscale(1) contrast(1.06)');
      else if (s.iconColorize === 'warm') filterParts.push('sepia(.55) saturate(1.25)');
      else if (s.iconColorize === 'cyber') filterParts.push('sepia(.45) saturate(2) hue-rotate(155deg)');
      else if (s.iconColorize === 'accent') filterParts.push('sepia(.8) saturate(2)');
      if (Number(s.iconSaturation ?? 100) !== 100) filterParts.push(`saturate(${(Number(s.iconSaturation) / 100).toFixed(2)})`);
      if (Number(s.iconBrightness ?? 100) !== 100) filterParts.push(`brightness(${(Number(s.iconBrightness) / 100).toFixed(2)})`);
      setCssVar(miniDock, '--mini-radius', `${radius}px`);
      setCssVar(miniDock, '--mini-border-w', `${bw}px`);
      setCssVar(miniDock, '--mini-border-c', bc);
      setCssVar(miniDock, '--mini-bg', miniBg);
      setCssVar(miniDock, '--mini-icon-r', iconR);
      setCssVar(miniDock, '--mini-icon-filter', filterParts.length ? filterParts.join(' ') : 'none');
      setCssVar(miniDock, '--mini-ind-color', s.indicatorColor && s.indicatorColor !== 'accent' ? s.indicatorColor : (s.accentColor || '#0A84FF'));
      const isEn = activeLocale() === 'en-US';
      if (summaryEl) {
        let nextSummary;
        if (overrideLabel) {
          nextSummary = isEn ? `Preview: ${overrideLabel}` : `对比预览：${overrideLabel}`;
        } else {
          const shapeLabels = isEn
            ? { pill: 'Floating Pill', islands: 'Glass Islands', bar: 'Edge Bar', 'shelf-3d': '3D Shelf' }
            : { pill: '悬浮胶囊', islands: '分段浮岛', bar: '贴边通栏', 'shelf-3d': '3D 台面' };
          const glassLabels = isEn
            ? { classic: 'Classic Glass', acrylic: 'Win11 Acrylic', liquid: 'Liquid Glass' }
            : { classic: '经典磨砂', acrylic: 'Win11 亚克力', liquid: '液态玻璃' };
          const parts = [floating ? (isEn ? 'Frameless Floating' : '纯图标浮空') : (shapeLabels[shape] || (isEn ? 'Floating Pill' : '悬浮胶囊'))];
          if (!floating) parts.push(glassLabels[s.glassStyle] || (isEn ? 'Classic Glass' : '经典磨砂'));
          if (s.iconReflection) parts.push(isEn ? 'Reflection' : '倒影');
          nextSummary = parts.join(' · ');
        }
        if (summaryEl.textContent !== nextSummary) summaryEl.textContent = nextSummary;
      }
      if (hintEl) {
        const nextHint = overrideLabel
          ? (isEn ? 'Move pointer away to restore' : '移开鼠标恢复当前方案')
          : (isEn ? 'Hover any preset below to compare live' : '悬停下方预设即可瞬时对比');
        if (hintEl.textContent !== nextHint) hintEl.textContent = nextHint;
      }
    }

    function persistSavedThemes() {
      writeSharedState([[getSavedThemesKey(), JSON.stringify(getSavedThemes())]]);
    }

    function applySavedThemeEntry(entry, { silent = false, skipPersist = false } = {}) {
      if (!entry?.settings) return false;
      const settings = getSettings();
      const prevVisual = !silent ? extractVisualSnapshot(settings) : null;
      const clean = normalizeSettings({ ...settings, ...entry.settings });
      for (const key of SAVED_THEME_VISUAL_KEYS) {
        if (entry.settings[key] !== undefined) settings[key] = clean[key];
      }
      syncGlassInputsFromSettings();
      applyTheme();
      applyGlassSettings();
      applyDockPreferences();
      syncPreferenceControls();
      if (!skipPersist) persistPreferences();
      if (!silent) {
        const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
        showToast(
          isEn ? `Applied saved theme: ${entry.name}` : `已应用收藏主题：${entry.name}`,
          prevVisual ? {
            actionLabel: isEn ? 'Undo' : '撤销',
            durationMs: 5200,
            onAction: () => {
              restoreVisualSnapshot(prevVisual, { skipPersist });
              showToast(isEn ? 'Restored previous appearance' : '已撤销收藏主题切换');
            },
          } : null,
        );
      }
      return true;
    }

    function populateDayNightThemeSelects() {
      const selects = [document.querySelector('#dayThemeIdSelect'), document.querySelector('#nightThemeIdSelect')].filter(Boolean);
      if (!selects.length) return;
      const settings = getSettings();
      const savedThemes = getSavedThemes();
      for (const sel of selects) {
        const targetVal = sel.id === 'dayThemeIdSelect' ? (settings.dayThemeId || 'macos-light') : (settings.nightThemeId || 'macos-dark');
        sel.replaceChildren();
        const builtInGroup = document.createElement('optgroup');
        builtInGroup.label = '内置外观预设';
        for (const [id, preset] of Object.entries(APPEARANCE_PRESETS)) {
          const opt = document.createElement('option');
          opt.value = id;
          opt.textContent = preset.label;
          builtInGroup.appendChild(opt);
        }
        sel.appendChild(builtInGroup);
        if (savedThemes.length) {
          const customGroup = document.createElement('optgroup');
          customGroup.label = '我的收藏主题';
          for (const entry of savedThemes) {
            const opt = document.createElement('option');
            opt.value = `saved:${entry.id}`;
            opt.textContent = `★ ${entry.name}`;
            customGroup.appendChild(opt);
          }
          sel.appendChild(customGroup);
        }
        const valid = [...sel.options].some(o => o.value === targetVal);
        sel.value = valid ? targetVal : (sel.id === 'dayThemeIdSelect' ? 'macos-light' : 'macos-dark');
      }
    }

    function renderSavedThemes() {
      const listEl = document.querySelector('#savedThemesList');
      const emptyEl = document.querySelector('#savedThemesEmpty');
      if (!listEl) return;
      if (listEl.querySelector('.saved-theme-rename-input') && document.activeElement?.classList?.contains('saved-theme-rename-input')) return;
      const savedThemes = getSavedThemes();
      listEl.replaceChildren();
      if (emptyEl) emptyEl.hidden = savedThemes.length > 0;
      for (const entry of savedThemes) {
        const card = document.createElement('div');
        card.className = 'saved-theme-card';
        card.setAttribute('role', 'listitem');
        card.dataset.savedThemeId = entry.id;
        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'saved-theme-apply';
        applyBtn.title = `应用收藏主题“${entry.name}”`;
        const swatch = document.createElement('span');
        swatch.className = 'saved-theme-swatch';
        const baseBg = entry.settings.theme === 'light' ? '#eef2ff' : '#1e2433';
        swatch.style.background = `linear-gradient(135deg, ${entry.settings.accentColor || '#0A84FF'}, ${baseBg})`;
        const nameSpan = document.createElement('span');
        nameSpan.className = 'saved-theme-name';
        nameSpan.textContent = entry.name;
        applyBtn.append(swatch, nameSpan);
        applyBtn.addEventListener('click', () => applySavedThemeEntry(entry));
        applyBtn.addEventListener('mouseenter', () => updateMiniDockPreview(entry.settings, entry.name));
        applyBtn.addEventListener('mouseleave', () => updateMiniDockPreview());
        const actions = document.createElement('div');
        actions.className = 'saved-theme-actions';
        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'saved-theme-act';
        renameBtn.dataset.themeAct = 'rename';
        renameBtn.textContent = '✎';
        renameBtn.title = '重命名收藏主题';
        renameBtn.setAttribute('aria-label', `重命名 ${entry.name}`);
        renameBtn.addEventListener('click', () => {
          if (card.querySelector('.saved-theme-rename-input')) return;
          const input = document.createElement('input');
          input.type = 'text';
          input.className = 'saved-theme-rename-input';
          input.value = entry.name;
          input.maxLength = 28;
          nameSpan.replaceWith(input);
          input.focus();
          input.select();
          let done = false;
          const commit = (save) => {
            if (done) return;
            done = true;
            const nextName = boundedString(input.value, 28);
            if (save && nextName && nextName !== entry.name) {
              setSavedThemes(getSavedThemes().map(t => t.id === entry.id ? { ...t, name: nextName, updatedAt: Date.now() } : t));
              persistSavedThemes();
              showToast(`已重命名为「${nextName}」`);
            }
            renderSavedThemes();
            populateDayNightThemeSelects();
          };
          input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit(true); }
            else if (e.key === 'Escape') { e.preventDefault(); commit(false); }
          });
          input.addEventListener('blur', () => commit(true));
        });
        const shareBtn = document.createElement('button');
        shareBtn.type = 'button';
        shareBtn.className = 'saved-theme-act';
        shareBtn.dataset.themeAct = 'share';
        shareBtn.textContent = '⧉';
        shareBtn.title = '复制该方案的主题分享码';
        shareBtn.setAttribute('aria-label', `复制 ${entry.name} 主题分享码`);
        shareBtn.addEventListener('click', async () => {
          const code = globalScope.lumeThemeShare?.encodeThemeCode?.(entry.settings);
          if (!code) { showToast('主题码生成失败'); return; }
          try {
            if (globalScope.dockAPI?.writeClipboard) await globalScope.dockAPI.writeClipboard(code);
            else await navigator.clipboard.writeText(code);
            showToast(`已复制「${entry.name}」主题分享码`);
          } catch { showToast('复制失败，请重试'); }
        });
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'saved-theme-act is-danger';
        delBtn.dataset.themeAct = 'delete';
        delBtn.textContent = '×';
        delBtn.title = '删除收藏主题';
        delBtn.setAttribute('aria-label', `删除 ${entry.name}`);
        delBtn.addEventListener('click', () => {
          setSavedThemes(getSavedThemes().filter(t => t.id !== entry.id));
          persistSavedThemes();
          renderSavedThemes();
          populateDayNightThemeSelects();
          showToast(`已删除收藏主题「${entry.name}」`);
        });
        actions.append(renameBtn, shareBtn, delBtn);
        card.append(applyBtn, actions);
        listEl.appendChild(card);
      }
    }

    function saveCurrentCustomTheme() {
      const savedThemes = getSavedThemes();
      const settings = getSettings();
      if (savedThemes.length >= 16) {
        showToast('最多可收藏 16 套自定义主题，请先删除旧方案');
        return null;
      }
      const matchedPreset = Object.values(APPEARANCE_PRESETS).find(p => PRESET_KEYS.every(k => settings[k] === p[k]));
      const baseLabel = matchedPreset ? `${matchedPreset.label} 收藏` : '我的桌搭';
      let idx = savedThemes.length + 1;
      let name = `${baseLabel} #${idx}`;
      while (savedThemes.some(t => t.name === name)) { idx++; name = `${baseLabel} #${idx}`; }
      const entry = {
        id: `theme-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        name: boundedString(name, 28),
        updatedAt: Date.now(),
        settings: extractVisualSnapshot(settings),
      };
      setSavedThemes([entry, ...savedThemes].slice(0, 16));
      persistSavedThemes();
      renderSavedThemes();
      populateDayNightThemeSelects();
      showToast(`已收藏为「${entry.name}」，点击 ✎ 可自定义名称`);
      return entry;
    }

    function isDaytimeNow() {
      const settings = getSettings();
      if (settings.dayNightMode === 'schedule') {
        const h = new Date().getHours();
        const ds = Number.isFinite(Number(settings.dayStartHour)) ? Number(settings.dayStartHour) : 7;
        const ns = Number.isFinite(Number(settings.nightStartHour)) ? Number(settings.nightStartHour) : 19;
        return ds < ns ? (h >= ds && h < ns) : (h >= ds || h < ns);
      }
      return Boolean(getSystemTheme?.()?.matches);
    }

    function applyThemeById(themeId, { silent = true, skipPersist = false } = {}) {
      if (!themeId) return false;
      if (themeId.startsWith('saved:')) {
        const target = getSavedThemes().find(t => t.id === themeId.slice(6));
        return target ? applySavedThemeEntry(target, { silent, skipPersist }) : false;
      }
      return applyAppearancePreset(themeId, { silent, skipPersist });
    }

    function evaluateDayNightTheme({ force = false, persist = true } = {}) {
      const settings = getSettings();
      if (!settings.autoDayNightTheme) {
        lastAppliedDayNightKey = '';
        return false;
      }
      const day = isDaytimeNow();
      const targetId = day ? (settings.dayThemeId || 'macos-light') : (settings.nightThemeId || 'macos-dark');
      const key = `${day ? 'day' : 'night'}:${targetId}`;
      if (!force && lastAppliedDayNightKey === key) return false;
      lastAppliedDayNightKey = key;
      return applyThemeById(targetId, { silent: true, skipPersist: !persist });
    }

    function clearDayNightTimer() {
      clearInterval(dayNightTimer);
      dayNightTimer = null;
    }

    function syncDayNightTimer() {
      clearDayNightTimer();
      const settings = getSettings();
      if (!settings.autoDayNightTheme || isTopBarWindow || isMirrorDock) return;
      if (settings.dayNightMode === 'schedule') {
        dayNightTimer = setInterval(() => {
          const s = getSettings();
          if (s.autoDayNightTheme && s.dayNightMode === 'schedule') {
            evaluateDayNightTheme({ force: false, persist: !isSettingsWindow });
          }
        }, 60_000);
      }
    }

    return {
      syncPresetButtons,
      applyAppearancePreset,
      extractVisualSnapshot: (source) => extractVisualSnapshot(source || getSettings()),
      restoreVisualSnapshot,
      updateMiniDockPreview,
      persistSavedThemes,
      applySavedThemeEntry,
      populateDayNightThemeSelects,
      renderSavedThemes,
      saveCurrentCustomTheme,
      isDaytimeNow,
      applyThemeById,
      evaluateDayNightTheme,
      syncDayNightTimer,
      clearDayNightTimer,
    };
  }

  const api = {
    APPEARANCE_PRESETS,
    PRESET_KEYS,
    PRESET_EXTRAS,
    SAVED_THEME_VISUAL_KEYS,
    extractVisualSnapshot,
    createAppearancePresetsUI,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  globalScope.lumeAppearancePresetsUI = api;
})(typeof window !== 'undefined' ? window : globalThis);
