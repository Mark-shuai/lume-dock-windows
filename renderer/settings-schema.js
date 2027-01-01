(function initLumeSettingsSchema(globalScope) {
  'use strict';

  // Single declarative registry for all 51 persisted Settings sliders, per-tab reset groups,
  // and Modules-tab quick-jump anchors. Keeps defaults, units, tooltips, modified detection,
  // and double-click reset 100% consistent across Settings UI and tests.
  const SLIDER_SPECS = Object.freeze([
    // Appearance & Skin
    { id: 'dockGradAngle', key: 'dockGradAngle', unit: '°', tab: 'appearance' },
    { id: 'glassRadius', key: 'glassRadius', unit: 'px', tab: 'appearance' },
    { id: 'glassOpacity', key: 'glassOpacity', unit: '%', tab: 'appearance' },
    { id: 'glassBlur', key: 'glassBlur', unit: 'px', tab: 'appearance' },
    { id: 'glassHighlight', key: 'glassHighlight', unit: '%', tab: 'appearance' },
    { id: 'glassShadow', key: 'glassShadow', unit: '%', tab: 'appearance' },
    { id: 'dockBgImageOpacity', key: 'dockBgImageOpacity', unit: '%', tab: 'appearance' },
    { id: 'dockBorderWidth', key: 'dockBorderWidth', unit: 'px', tab: 'appearance' },
    { id: 'dockPaddingX', key: 'dockPaddingX', unit: 'px', tab: 'appearance' },
    { id: 'dockPaddingY', key: 'dockPaddingY', unit: 'px', tab: 'appearance' },
    // Icons & Labels
    { id: 'iconSize', key: 'iconSize', unit: 'px', tab: 'icons' },
    { id: 'iconGap', key: 'iconGap', unit: 'px', tab: 'icons' },
    { id: 'dockWidth', key: 'dockWidth', unit: '%', tab: 'icons' },
    { id: 'dockBottomGap', key: 'dockBottomGap', unit: 'px', tab: 'icons' },
    { id: 'iconCornerRadius', key: 'iconCornerRadius', unit: '%', tab: 'icons' },
    { id: 'iconShadow', key: 'iconShadow', unit: '%', tab: 'icons' },
    { id: 'reflectionOpacity', key: 'reflectionOpacity', unit: '%', tab: 'icons' },
    { id: 'reflectionHeight', key: 'reflectionHeight', unit: '%', tab: 'icons' },
    { id: 'reflectionGap', key: 'reflectionGap', unit: 'px', tab: 'icons' },
    { id: 'labelFontSize', key: 'labelFontSize', unit: 'px', tab: 'icons' },
    { id: 'labelBgOpacity', key: 'labelBgOpacity', unit: '%', tab: 'icons' },
    { id: 'indicatorSize', key: 'indicatorSize', unit: 'px', tab: 'icons' },
    { id: 'iconSaturation', key: 'iconSaturation', unit: '%', tab: 'icons' },
    { id: 'iconBrightness', key: 'iconBrightness', unit: '%', tab: 'icons' },
    // Motion & Audio
    { id: 'magnifyScale', key: 'magnifyScale', unit: '×', tab: 'motion', format: (v) => `${(Number(v) / 100).toFixed(2)}×` },
    { id: 'magnifyRange', key: 'magnifyRange', unit: '%', tab: 'motion' },
    { id: 'hoverSpeed', key: 'hoverSpeed', unit: '%', tab: 'motion' },
    { id: 'hoverLift', key: 'hoverLift', unit: 'px', tab: 'motion' },
    // Position & Behavior
    { id: 'dockOffsetX', key: 'dockOffsetX', unit: 'px', tab: 'position' },
    { id: 'dockOffsetY', key: 'dockOffsetY', unit: 'px', tab: 'position' },
    { id: 'snapZonesRatio', key: 'snapZonesRatio', unit: '%', tab: 'position' },
    // Modules & Launcher
    { id: 'dockClockRadius', key: 'dockClockRadius', unit: 'px', tab: 'modules' },
    { id: 'dockClockWidth', key: 'dockClockWidth', unit: 'px', tab: 'modules' },
    { id: 'dockClockHeight', key: 'dockClockHeight', unit: 'px', tab: 'modules' },
    { id: 'dockClockFontSize', key: 'dockClockFontSize', unit: 'px', tab: 'modules' },
    { id: 'dockClockOpacity', key: 'dockClockOpacity', unit: '%', tab: 'modules' },
    { id: 'dockClockGap', key: 'dockClockGap', unit: 'px', tab: 'modules' },
    { id: 'dockClockOffsetY', key: 'dockClockOffsetY', unit: 'px', tab: 'modules' },
    { id: 'dockTrayIconSize', key: 'dockTrayIconSize', unit: 'px', tab: 'modules' },
    { id: 'floatingLyricsSize', key: 'floatingLyricsSize', unit: 'px', tab: 'modules' },
    { id: 'floatingLyricsOpacity', key: 'floatingLyricsOpacity', unit: '%', tab: 'modules' },
    { id: 'desktopWidgetScale', key: 'desktopWidgetScale', unit: '%', tab: 'modules' },
    { id: 'desktopWidgetOpacity', key: 'desktopWidgetOpacity', unit: '%', tab: 'modules' },
    { id: 'subDockIconSize', key: 'subDockIconSize', unit: 'px', tab: 'modules' },
    { id: 'launcherIconScale', key: 'launcherIconScale', unit: '%', tab: 'modules' },
    { id: 'launcherGridCols', key: 'launcherGridCols', unit: '列', tab: 'modules' },
    { id: 'launcherGridRows', key: 'launcherGridRows', unit: '行', tab: 'modules' },
    { id: 'launcherWidth', key: 'launcherWidth', unit: '%', tab: 'modules' },
    { id: 'launcherHeight', key: 'launcherHeight', unit: 'px', tab: 'modules' },
    { id: 'launcherOpacity', key: 'launcherOpacity', unit: '%', tab: 'modules' },
    { id: 'launcherBlur', key: 'launcherBlur', unit: 'px', tab: 'modules' },
  ]);

  const SLIDER_BY_ID = new Map(SLIDER_SPECS.map((spec) => [spec.id, spec]));

  const TAB_RESET_GROUPS = Object.freeze({
    appearance: {
      zh: '外观与皮肤',
      en: 'Appearance & Skin',
      keys: [
        'theme', 'nativeBackdrop', 'accentColor', 'autoWallpaperAccent', 'hideDockBackground', 'dockShape',
        'glassStyle', 'glassTexture', 'dockGradStart', 'dockGradEnd', 'dockGradAngle',
        'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow',
        'dockBgImage', 'dockBgImageFit', 'dockBgImageOpacity', 'dockBorderWidth',
        'dockBorderColor', 'dockPaddingX', 'dockPaddingY', 'separatorStyle',
        'autoDayNightTheme', 'dayNightMode', 'dayThemeId', 'nightThemeId', 'dayStartHour', 'nightStartHour',
        'glassNotifications', 'glassStartMenu', 'glassAltTab',
        'windhawkStartMenuSync', 'windhawkNotifCenterSync', 'windhawkGlassPreset',
      ],
    },
    icons: {
      zh: '图标与标签',
      en: 'Icons & Labels',
      keys: [
        'iconSize', 'iconGap', 'autoExpandDock', 'dockWidth', 'dockBottomGap',
        'iconShape', 'iconCornerRadius', 'iconShadow', 'iconHoverBg',
        'iconReflection', 'reflectionOpacity', 'reflectionHeight', 'reflectionGap',
        'iconColorize', 'iconSaturation', 'iconBrightness',
        'labelMode', 'labelFontSize', 'labelColor', 'labelBgOpacity',
        'runningIndicators', 'indicatorStyle', 'indicatorColor', 'indicatorSize',
      ],
    },
    motion: {
      zh: '动效与音效',
      en: 'Motion & Audio',
      keys: [
        'hoverEffect', 'magnify', 'magnifyScale', 'magnifyRange', 'magnifyCurve',
        'hoverSpeed', 'hoverLift', 'hoverSpring', 'clickEffect', 'attentionEffect',
        'notificationBadges',
        'clickSound', 'hoverSound', 'customClickSoundData', 'customHoverSoundData',
      ],
    },
    position: {
      zh: '位置与行为',
      en: 'Position & Behavior',
      keys: [
        'dockPosition', 'dockAlign', 'displayMode', 'dockOffsetX', 'dockOffsetY', 'dockZOrder',
        'showSettingsInDock',
        'autoHide', 'dodgeWindow', 'hideOnFullscreen', 'taskbarMode', 'taskbarAppearance',
        'showRunningApps', 'windowPreview', 'liveWindowPreview',
        'windowFocusOnClick', 'wheelSwitchDesktop', 'trashCollectedShortcuts',
        'launcherShortcut', 'slotShortcutMode', 'bossKey', 'clipboardShortcut', 'winSnapHotkeys',
        'snapZonesEnabled', 'snapZonesLayout', 'snapZonesRatio',
      ],
    },
    modules: {
      zh: '模块与启动台',
      en: 'Modules & Launcher',
      keys: [
        'showDockClock', 'dockClockStyle', 'dockClockPosition', 'dockClockFont', 'dockClockCustomFont',
        'dockClockRadius', 'dockClockWidth', 'dockClockHeight', 'dockClockFontSize',
        'dockClockOpacity', 'dockClockGap', 'dockClockOffsetY',
        'dockTrayMode', 'showDockTray', 'dockTrayLayout', 'dockTrayIconSize', 'showTrayCountBadge',
        'showRecycleBin', 'showRemovableDrives', 'showDropShelf', 'dynamicIcons',
        'presentationMode', 'presentationHideDesktopIcons', 'desktopDblClickToggleIcons',
        'dockWidgetCpu', 'dockWidgetRam', 'dockWidgetNet', 'dockWidgetWeather',
        'dockWidgetBattery', 'dockWidgetVolume', 'dockWidgetDisk', 'dockWidgetClock', 'dockWidgetStyle',
        'dynamicIsland', 'dynamicIslandAlign', 'dynamicIslandOffsetX', 'dynamicIslandOffsetY',
        'screenshotFlyin', 'downloadFlyin', 'otpCapture', 'dropNotch',
        'clipboardHistory', 'mediaBar', 'lyricsBar', 'lyricsInterval',
        'audioReactiveIsland', 'audioReactiveDock', 'floatingLyrics', 'floatingLyricsSize', 'floatingLyricsOpacity',
        'onlineLyricsEnabled',
        'desktopWidgets', 'desktopWidgetClock', 'desktopWidgetNotes', 'desktopWidgetPerf',
        'desktopWidgetWeather', 'desktopWidgetCalendar', 'desktopWidgetMedia', 'desktopWidgetPomo',
        'desktopWidgetsLocked', 'desktopWidgetSkin', 'desktopWidgetScale', 'desktopWidgetOpacity',
        'topBar', 'topBarStyle', 'topBarTransparent', 'topBarAllDisplays',
        'systemInfo', 'showSystemMonitor', 'showWeather', 'weatherUnit',
        'groupExpandMode', 'groupHoverOpen', 'subDockIconSize',
        'launcherMode', 'launcherDensity', 'launcherGridMode', 'launcherGridCols', 'launcherGridRows',
        'launcherIconScale', 'launcherWidth', 'launcherHeight', 'launcherOpacity', 'launcherBlur',
        'autoProfileSwitch',
      ],
    },
  });

  const MODULES_ANCHORS = Object.freeze([
    { targetId: 'dockModulesTitle', zh: '托盘与模块', en: 'Tray & Modules' },
    { targetId: 'dockLiveWidgetsTitle', zh: '实时仪表盘', en: 'Live Gauges' },
    { targetId: 'islandDesktopTitle', zh: '灵动岛与小组件', en: 'Island & Widgets' },
    { targetId: 'statusWidgetsTitle', zh: '顶部状态栏', en: 'Top Bar' },
    { targetId: 'launcherStyleTitle', zh: '全部应用启动台', en: 'Launcher' },
  ]);

  const MEDIA_ASSET_KEYS = Object.freeze(['dockBgImage', 'customClickSoundData', 'customHoverSoundData']);

  function formatSliderValue(spec, value) {
    if (!spec) return String(value ?? '');
    if (typeof spec.format === 'function') return spec.format(value);
    return `${value}${spec.unit || ''}`;
  }

  function valuesEqual(a, b) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number' && Number.isNaN(a) && Number.isNaN(b)) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((v, idx) => v === b[idx]);
    }
    return false;
  }

  const CONTROL_ID_KEY_OVERRIDES = Object.freeze({
    recycleBinToggle: 'showRecycleBin',
    lyricsToggle: 'lyricsBar',
    taskbarModeSelect: 'taskbarMode',
    snapZonesToggle: 'snapZonesEnabled',
    settingsUpdateMirrorSelect: 'updateMirrorMode',
    settingsUpdateCustomMirrorInput: 'updateCustomMirror',
    accentColor: 'accentColor',
    dockGradStart: 'dockGradStart',
    dockGradEnd: 'dockGradEnd',
    dockBorderColorMode: 'dockBorderColor',
    dockBorderColorPicker: 'dockBorderColor',
    labelColorMode: 'labelColor',
    labelColorPicker: 'labelColor',
    indicatorColorMode: 'indicatorColor',
    indicatorColorPicker: 'indicatorColor',
    dayStartHourInput: 'dayStartHour',
    nightStartHourInput: 'nightStartHour',
  });

  function resolveControlSettingKey(controlEl, defaultSettings) {
    if (!controlEl || !defaultSettings) return null;
    const id = controlEl.id;
    if (!id) return null;
    const slider = SLIDER_BY_ID.get(id);
    if (slider && slider.key in defaultSettings) return slider.key;
    if (id in CONTROL_ID_KEY_OVERRIDES) {
      const mapped = CONTROL_ID_KEY_OVERRIDES[id];
      if (mapped in defaultSettings) return mapped;
    }
    if (id in defaultSettings) return id;
    const stripped = id.replace(/(?:Toggle|Select|Input)$/, '');
    if (stripped && stripped !== id && stripped in defaultSettings) return stripped;
    return null;
  }

  function isControlModified(controlEl, currentSettings, defaultSettings) {
    const key = resolveControlSettingKey(controlEl, defaultSettings);
    if (!key || !currentSettings || !defaultSettings) return false;
    return !valuesEqual(currentSettings[key], defaultSettings[key]);
  }

  function countTabModified(currentSettings, defaultSettings, tabId) {
    const group = TAB_RESET_GROUPS[tabId];
    if (!group || !currentSettings || !defaultSettings) return 0;
    let count = 0;
    for (const key of group.keys) {
      if (!(key in defaultSettings)) continue;
      if (!valuesEqual(currentSettings[key], defaultSettings[key])) count++;
    }
    return count;
  }

  function countAllModified(currentSettings, defaultSettings) {
    if (!currentSettings || !defaultSettings) return 0;
    const seen = new Set();
    let count = 0;
    for (const group of Object.values(TAB_RESET_GROUPS)) {
      for (const key of group.keys) {
        if (seen.has(key) || !(key in defaultSettings)) continue;
        seen.add(key);
        if (!valuesEqual(currentSettings[key], defaultSettings[key])) count++;
      }
    }
    return count;
  }

  const api = Object.freeze({
    SLIDER_SPECS,
    SLIDER_BY_ID,
    TAB_RESET_GROUPS,
    MODULES_ANCHORS,
    MEDIA_ASSET_KEYS,
    CONTROL_ID_KEY_OVERRIDES,
    formatSliderValue,
    valuesEqual,
    resolveControlSettingKey,
    isControlModified,
    countTabModified,
    countAllModified,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (globalScope) {
    globalScope.lumeSettingsSchema = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
