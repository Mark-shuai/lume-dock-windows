const STORAGE_KEY = 'lume-dock-items-v1';
const SETTINGS_KEY = 'lume-dock-settings-v1';
const DISMISSED_KEY = 'lume-dock-dismissed-v1';
const HIDDEN_KEY = 'lume-dock-hidden-v1';
const RECENT_KEY = 'lume-dock-recent-v1';
const LIBRARY_KEY = 'lume-dock-library-v1';
const PROFILES_KEY = 'lume-dock-profiles-v1';
const SAVED_THEMES_KEY = 'lume-dock-saved-themes-v1';
const DROP_SHELF_KEY = 'lume-dock-drop-shelf-v1';
const USAGE_STATS_KEY = 'lume-dock-usage-v1';
const ICON_PACK_BACKUP_KEY = 'lume-dock-icon-pack-backup-v1';
const MIGRATION_DISMISSED_KEY = 'lume-dock-migration-dismissed-v1';
const TASKBAR_IMPORTED_KEY = 'lume-dock-taskbar-imported-v1';
const WELCOME_TASKBAR_DISMISSED_KEY = 'lume-dock-welcome-taskbar-v1';
const WINDOW_SNAPSHOTS_KEY = 'lume-dock-window-snapshots-v1';
const QUICK_NOTES_KEY = 'lume-dock-quick-notes-v1';

const defaults = [
  { id: 'browser', name: '浏览器', target: 'https://www.bing.com', glyph: '⌁', color: 'blue', pinned: true },
  { id: 'files', name: '文件', target: '', glyph: '▰', color: 'amber', pinned: true },
  { id: 'terminal', name: '终端', target: 'wt.exe', glyph: '>_', color: 'mint', pinned: true },
  { id: 'music', name: '音乐', target: '', glyph: '♪', color: 'rose', pinned: true },
  { id: 'notes', name: '便签', target: '', glyph: 'N', color: 'amber', pinned: true },
  { id: 'calendar', name: '日历', target: '', glyph: '31', color: 'blue', pinned: true },
  { id: 'downloads', name: '下载', target: '', glyph: '↓', color: 'mint', pinned: true },
];

const colorMap = {
  amber: ['oklch(0.27 0.055 77)', 'oklch(0.83 0.14 77)'],
  blue: ['oklch(0.23 0.055 237)', 'oklch(0.8 0.13 220)'],
  mint: ['oklch(0.24 0.06 160)', 'oklch(0.82 0.13 160)'],
  rose: ['oklch(0.27 0.065 15)', 'oklch(0.82 0.14 18)'],
};

const allowedColors = new Set(Object.keys(colorMap));
const allowedThemes = new Set(['system', 'light', 'dark']);
const defaultSettings = {
  autoHide: false, dodgeWindow: false, hideTaskbar: false, taskbarMode: 'off', taskbarAppearance: 'default', launch: false, launchElevated: false, magnify: true, systemInfo: false, showSystemMonitor: false, theme: 'dark',
  language: 'zh-CN',
  nativeBackdrop: 'mica', folderStackView: 'grid', settingsNavLayout: 'vertical',
  displayMode: 'primary', dockPosition: 'bottom', launcherShortcut: 'CommandOrControl+Alt+Space', bossKey: '', slotShortcutMode: 'off',
  trashCollectedShortcuts: false,
  lyricsBar: false, lyricsTitle: '', lyricsArtist: '', lyricsText: '', lyricsAutoPlay: true, lyricsInterval: 4,
  mediaBar: false,
  showRecycleBin: true, showSettingsInDock: false, runningIndicators: true, notificationBadges: true, showRunningApps: true, showRemovableDrives: true, showDockTray: true, dockTrayMode: 'expanded', dockTrayLayout: 'horizontal', dockTrayIconSize: 36, showTrayCountBadge: false, hiddenTrayApps: [], pinnedTrayApps: [], windowFocusOnClick: true, hideOnFullscreen: true, dodgeExcludeApps: '',
  accentColor: '#0A84FF', iconSize: 64, iconGap: 4, dockWidth: 56, autoExpandDock: true, magnifyScale: 162, dockBottomGap: 8,
  glassStyle: 'classic', glassRadius: 22, glassOpacity: 35, glassBlur: 28, glassHighlight: 65, glassShadow: 24,
  glassTexture: 'none', dockGradStart: '#38BDF8', dockGradEnd: '#A855F7', dockGradAngle: 135,
  dockShape: 'pill', dockBorderWidth: 1, dockBorderColor: 'auto', dockPaddingX: 14, dockPaddingY: 12, separatorStyle: 'line',
  dockBgImage: '', dockBgImageFit: 'cover', dockBgImageOpacity: 85,
  hideDockBackground: false, iconHoverBg: false, iconReflection: false, reflectionOpacity: 38, reflectionHeight: 56, reflectionGap: 1,
  clickEffect: 'bounce', clickSound: 'off', hoverSound: 'off', customClickSoundData: '', customHoverSoundData: '',
  attentionEffect: 'badge',
  iconShape: 'original', iconCornerRadius: 22, iconShadow: 24, iconColorize: 'none', iconSaturation: 100, iconBrightness: 100,
  labelMode: 'hover', labelFontSize: 12, labelColor: 'auto', labelBgOpacity: 92,
  indicatorStyle: 'dot', indicatorColor: 'accent', indicatorSize: 4,
  hoverEffect: 'magnify', magnifyCurve: 'gaussian', magnifyRange: 100, hoverSpeed: 100, hoverLift: 0, hoverSpring: false,
  dockAlign: 'center', dockOffsetX: 0, dockOffsetY: 0, dockZOrder: 'topmost',
  windowPreview: 'off', liveWindowPreview: true, autoWallpaperAccent: false,
  topBar: false, topBarStyle: 'classic', topBarTransparent: false, topBarAllDisplays: false, glassNotifications: false, glassStartMenu: false, glassAltTab: false, windhawkStartMenuSync: false, windhawkNotifCenterSync: false, windhawkGlassPreset: 'follow-dock', dynamicIsland: true, screenshotFlyin: true, downloadFlyin: true, otpCapture: true, dropNotch: true, audioReactiveIsland: true, audioReactiveDock: false, presentationMode: false, presentationHideDesktopIcons: false, desktopDblClickToggleIcons: false, floatingLyrics: false, floatingLyricsLocked: false, floatingLyricsSize: 18, floatingLyricsOpacity: 88, floatingLyricsX: null, floatingLyricsY: null, onlineLyricsEnabled: false, localLyricsDir: '', showDropShelf: false, showDockClock: false, dockClockStyle: 'time-date', dockClockPosition: 'right', dockClockFont: 'system', dockClockCustomFont: '', dockClockRadius: 15, dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockOpacity: 42, dockClockGap: 12, dockClockOffsetY: 0, dynamicIcons: true, wheelSwitchDesktop: false,
  dockWidgetCpu: false, dockWidgetRam: false, dockWidgetNet: false, dockWidgetWeather: false, dockWidgetBattery: false, dockWidgetVolume: false, dockWidgetDisk: false, dockWidgetClock: false, dockWidgetStyle: 'ring',
  desktopWidgets: false, desktopWidgetClock: true, desktopWidgetNotes: true, desktopWidgetPerf: true, desktopWidgetWeather: false, desktopWidgetCalendar: false, desktopWidgetMedia: false, desktopWidgetPomo: false, desktopWidgetSkin: 'glass', desktopWidgetsLocked: false, desktopWidgetScale: 100, desktopWidgetOpacity: 85,
  autoDayNightTheme: false, dayNightMode: 'system', dayThemeId: 'macos-light', nightThemeId: 'macos-dark', dayStartHour: 7, nightStartHour: 19,
  groupExpandMode: 'grid', groupHoverOpen: false, subDockIconSize: 48,
  showWeather: false, weatherCity: '', weatherUnit: 'c',
  clipboardHistory: false, clipboardShortcut: '', winSnapHotkeys: false, snapZonesEnabled: false, snapZonesLayout: 'code-browse', snapZonesRatio: 65, customSearchEngines: '', quickBookmarks: '', quickSnippets: '', customActions: '', autoProfileSwitch: false,
  launcherWidth: 68, launcherHeight: 740, launcherOpacity: 94, launcherBlur: 36,
  launcherMode: 'panel', launcherDensity: 'standard', launcherGridMode: 'auto', launcherGridCols: 8, launcherGridRows: 5, launcherIconScale: 48,
  updateMirrorMode: 'auto', updateCustomMirror: '',
};

function boundedString(value, max = 4096) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, max) : '';
}

function safeTarget(value) {
  const target = boundedString(value, 4096);
  return target && !/^(?:javascript|data|vbscript):/i.test(target) ? target : '';
}

function sanitizeLaunchArgs(value) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 1024) : '';
}

function normalizeItems(value, fallback = [], allowPlaceholders = false, limit = 500) {
  if (!Array.isArray(value)) return fallback;
  const seen = new Set();
  const ids = new Set();
  const normalized = value.filter((item) => item && typeof item === 'object').map((item, index) => {
    if (item.type === 'separator') {
      let id = boundedString(item.id, 120) || `separator-${Date.now()}-${index}`;
      if (ids.has(id)) id = `separator-${Date.now()}-${index}`;
      ids.add(id);
      return { id, type: 'separator', name: '分隔线' };
    }
    if (item.type === 'group') {
      const name = boundedString(item.name, 24) || '应用分组';
      let id = boundedString(item.id, 120) || `group-${Date.now()}-${index}`;
      if (ids.has(id)) id = `group-${Date.now()}-${index}`;
      ids.add(id);
      const childIds = new Set();
      const children = (Array.isArray(item.children) ? item.children : [])
        .filter((child) => child && typeof child === 'object' && child.type !== 'separator' && child.type !== 'group')
        .map((child, childIdx) => {
          const target = safeTarget(child.target);
          const cname = boundedString(child.name, 40);
          if (!target || !cname) return null;
          const key = targetKey(target);
          if (seen.has(key)) return null;
          seen.add(key);
          let cid = boundedString(child.id, 120) || `${id}-child-${childIdx}`;
          if (childIds.has(cid)) cid = `${id}-child-${childIdx}`;
          childIds.add(cid);
          return {
            id: cid,
            name: cname,
            target,
            glyph: boundedString(child.glyph || cname, 4),
            color: allowedColors.has(child.color) ? child.color : 'blue',
            pinned: true,
            ...(child.iconVersion === 2 && typeof child.icon === 'string' && child.icon.length <= 128 * 1024 && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(child.icon) ? { icon: child.icon, iconVersion: 2 } : {}),
            ...(typeof child.collectedFrom === 'string' && safeTarget(child.collectedFrom) ? { collectedFrom: safeTarget(child.collectedFrom) } : {}),
            ...(sanitizeLaunchArgs(child.launchArgs) ? { launchArgs: sanitizeLaunchArgs(child.launchArgs) } : {}),
          };
        })
        .filter(Boolean)
        .slice(0, 32);
      const coverIcon = typeof item.coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(item.coverIcon) ? item.coverIcon : '';
      return { id, type: 'group', name, children, ...(coverIcon ? { coverIcon } : {}) };
    }
    const target = safeTarget(item.target);
    const name = boundedString(item.name, 40);
    const placeholder = allowPlaceholders && item.target === '' && defaults.some(entry => entry.id === item.id);
    if ((!target && !placeholder) || !name) return null;
    const key = target ? targetKey(target) : `placeholder:${item.id}`;
    if (seen.has(key)) return null;
    seen.add(key);
    let id = boundedString(item.id, 120) || `restored-${Date.now()}-${index}`;
    if (ids.has(id)) id = `restored-${Date.now()}-${index}`;
    ids.add(id);
    return {
      id,
      name, target, glyph: boundedString(item.glyph || name, 4),
      color: allowedColors.has(item.color) ? item.color : 'blue', pinned: true,
      // Pre-v2 native PNG caches lost alpha. Re-read them without removing pins.
      ...(item.iconVersion === 2 && typeof item.icon === 'string' && item.icon.length <= 128 * 1024 && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(item.icon) ? { icon: item.icon, iconVersion: 2 } : {}),
      ...(typeof item.collectedFrom === 'string' && safeTarget(item.collectedFrom) ? { collectedFrom: safeTarget(item.collectedFrom) } : {}),
      ...(sanitizeLaunchArgs(item.launchArgs) ? { launchArgs: sanitizeLaunchArgs(item.launchArgs) } : {}),
    };
  }).filter(Boolean);
  return normalized.slice(0, limit);
}

function flattenPinnedApps(list = items) {
  const flat = [];
  for (const item of list) {
    if (!item || item.type === 'separator') continue;
    if (item.type === 'group') {
      for (const child of item.children || []) flat.push(child);
    } else {
      flat.push(item);
    }
  }
  return flat;
}

function hasPinnedTarget(target, list = items) {
  const key = targetKey(target);
  return Boolean(key) && flattenPinnedApps(list).some(entry => entry.target && targetKey(entry.target) === key);
}

// --- Duplicate program guard -------------------------------------------------
// A desktop shortcut and the matching runnable .exe resolve to the same program;
// pinned entries like that must show up once on the Dock (e.g. two Edge icons).
let pinnedIdentityKeys = new Map();

async function programIdentityIndex(targets) {
  const unique = [...new Set((targets || []).map(t => String(t || '').trim()).filter(Boolean))];
  const map = new Map();
  if (!unique.length || !window.dockAPI?.listApps) return map;
  try {
    const res = await window.dockAPI.listApps({ targets: unique });
    for (const rec of res?.identities || []) {
      const keys = (Array.isArray(rec.identity) ? rec.identity : [rec.identity])
        .filter(k => typeof k === 'string' && /^(?:exe|app):/.test(k));
      if (keys.length) map.set(targetKey(rec.source), keys);
    }
  } catch {}
  return map;
}

function identityKeysForPinned(target) {
  const keys = pinnedIdentityKeys.get(targetKey(target));
  return keys && keys.size ? keys : null;
}

function findEquivalentPinnedItem(target, list = flattenPinnedApps(items)) {
  const ownKey = targetKey(target);
  const keys = identityKeysForPinned(target);
  if (!keys) return null;
  return list.find(entry => {
    if (!entry?.target || targetKey(entry.target) === ownKey) return false;
    const other = identityKeysForPinned(entry.target);
    if (!other) return false;
    for (const k of keys) if (other.has(k)) return true;
    return false;
  }) || null;
}

async function refreshPinnedIdentityKeys(onlyTargets = null) {
  const isResolvable = t => typeof t === 'string' && t && !/^(?:https?:|preview:|lume-action:|ms-settings:)/i.test(t);
  const pinned = flattenPinnedApps(items).filter(entry => isResolvable(entry?.target));
  const activeKeys = new Set(pinned.map(entry => targetKey(entry.target)));
  for (const k of [...pinnedIdentityKeys.keys()]) {
    if (!activeKeys.has(k)) pinnedIdentityKeys.delete(k);
  }
  const candidates = Array.isArray(onlyTargets)
    ? onlyTargets.filter(isResolvable)
    : pinned.map(entry => entry.target);
  const missing = candidates.filter(t => !pinnedIdentityKeys.has(targetKey(t)));
  if (!missing.length) return pinnedIdentityKeys;
  const index = await programIdentityIndex(missing);
  for (const t of missing) {
    const tk = targetKey(t);
    pinnedIdentityKeys.set(tk, new Set(index.get(tk) || []));
  }
  return pinnedIdentityKeys;
}

async function dedupePinnedPrograms() {
  const pinned = flattenPinnedApps(items).filter(entry => entry?.target);
  const index = await programIdentityIndex(pinned.map(entry => entry.target));
  const toKeySets = () => new Map([...index].map(([k, keys]) => [k, new Set(keys)]));
  pinnedIdentityKeys = toKeySets();
  if (pinned.length < 2) return 0;
  const seen = new Map();
  const dropIds = new Set();
  for (const entry of pinned) {
    const keys = index.get(targetKey(entry.target)) || [];
    const conflict = keys.find(k => seen.has(k));
    if (conflict) { dropIds.add(entry.id); continue; }
    for (const k of keys) seen.set(k, entry.id);
  }
  if (!dropIds.size) return 0;
  const nextItems = items
    .filter(entry => !dropIds.has(entry.id))
    .map(entry => entry.type === 'group' ? { ...entry, children: (entry.children || []).filter(child => !dropIds.has(child.id)) } : entry);
  if (!commitItems(nextItems)) return 0;
  pinnedIdentityKeys = toKeySets();
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  return dropIds.size;
}

function normalizeSettings(value) {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const result = { ...defaultSettings };
  for (const key of ['autoHide', 'dodgeWindow', 'hideTaskbar', 'launch', 'launchElevated', 'magnify', 'systemInfo', 'showSystemMonitor', 'lyricsBar', 'lyricsAutoPlay', 'mediaBar', 'showRecycleBin', 'showSettingsInDock', 'runningIndicators', 'notificationBadges', 'showRunningApps', 'showRemovableDrives', 'showDockTray', 'windowFocusOnClick', 'hideOnFullscreen', 'trashCollectedShortcuts']) result[key] = source[key] === undefined ? defaultSettings[key] : source[key] === true;
  result.dockTrayMode = ['expanded', 'collapsed', 'off'].includes(source.dockTrayMode)
    ? source.dockTrayMode
    : (result.showDockTray === false ? 'off' : 'expanded');
  result.dockTrayLayout = ['horizontal', 'vertical', 'grid'].includes(source.dockTrayLayout)
    ? source.dockTrayLayout
    : 'horizontal';
  result.showDockTray = result.dockTrayMode !== 'off';
  result.showTrayCountBadge = source.showTrayCountBadge === true;
  result.hiddenTrayApps = Array.isArray(source.hiddenTrayApps)
    ? [...new Set(source.hiddenTrayApps.map(v => boundedString(v, 120).toLowerCase()).filter(Boolean))].slice(0, 64)
    : [];
  result.pinnedTrayApps = Array.isArray(source.pinnedTrayApps)
    ? [...new Set(source.pinnedTrayApps.map(v => boundedString(v, 120).toLowerCase()).filter(Boolean))].slice(0, 64)
    : [];
  result.dodgeExcludeApps = typeof source.dodgeExcludeApps === 'string'
    ? source.dodgeExcludeApps.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 1000)
    : '';
  result.theme = allowedThemes.has(source.theme) ? source.theme : defaultSettings.theme;
  result.glassStyle = ['classic', 'acrylic', 'liquid'].includes(source.glassStyle) ? source.glassStyle : 'classic';
  result.language = ['zh-CN', 'en-US', 'system'].includes(source.language) ? source.language : defaultSettings.language;
  result.taskbarMode = ['off', 'auto-hide', 'full-hide'].includes(source.taskbarMode)
    ? source.taskbarMode
    : (result.hideTaskbar ? 'auto-hide' : 'off');
  result.hideTaskbar = result.taskbarMode !== 'off';
  result.taskbarAppearance = ['default', 'acrylic', 'blur', 'clear'].includes(source.taskbarAppearance)
    ? source.taskbarAppearance
    : 'default';
  result.nativeBackdrop = ['mica', 'acrylic', 'none'].includes(source.nativeBackdrop) ? source.nativeBackdrop : defaultSettings.nativeBackdrop;
  result.folderStackView = ['grid', 'list', 'fan'].includes(source.folderStackView) ? source.folderStackView : 'grid';
  result.settingsNavLayout = ['vertical', 'horizontal'].includes(source.settingsNavLayout) ? source.settingsNavLayout : 'vertical';
  const rawDisplayMode = typeof source.displayMode === 'string' ? source.displayMode.trim() : '';
  result.displayMode = rawDisplayMode === 'primary' || rawDisplayMode === 'cursor' || rawDisplayMode === 'all' || /^id:-?\d{1,20}$/.test(rawDisplayMode)
    ? rawDisplayMode : defaultSettings.displayMode;
  result.dockPosition = ['bottom', 'top', 'left', 'right'].includes(source.dockPosition) ? source.dockPosition : defaultSettings.dockPosition;
  const rawShortcut = typeof source.launcherShortcut === 'string' ? source.launcherShortcut.trim() : undefined;
  result.launcherShortcut = rawShortcut === ''
    ? ''
    : (typeof rawShortcut === 'string' && /^(?:(?:CommandOrControl|Ctrl|Alt|Shift|Super)\+){1,3}(?:Space|Tab|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(rawShortcut)
      ? rawShortcut : defaultSettings.launcherShortcut);
  const rawBossKey = typeof source.bossKey === 'string' ? source.bossKey.trim() : '';
  result.bossKey = /^(?:(?:CommandOrControl|Ctrl|Alt|Shift|Super)\+){1,3}(?:Space|Tab|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(rawBossKey)
    ? rawBossKey : '';
  result.slotShortcutMode = ['off', 'alt', 'ctrl-alt', 'win'].includes(source.slotShortcutMode) ? source.slotShortcutMode : defaultSettings.slotShortcutMode;
  for (const key of ['lyricsTitle', 'lyricsArtist']) result[key] = boundedString(source[key], 80);
  result.lyricsText = typeof source.lyricsText === 'string' ? source.lyricsText.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 4000) : '';
  result.lyricsInterval = Math.max(1, Math.min(12, Number(source.lyricsInterval) || defaultSettings.lyricsInterval));
  result.hideDockBackground = source.hideDockBackground === true;
  result.iconHoverBg = source.iconHoverBg === true;
  result.iconReflection = source.iconReflection === true;
  result.topBar = source.topBar === true;
  result.topBarStyle = source.topBarStyle === 'floating' ? 'floating' : 'classic';
  result.topBarTransparent = source.topBarTransparent === true;
  result.topBarAllDisplays = source.topBarAllDisplays === true;
  result.glassNotifications = source.glassNotifications === true;
  result.glassStartMenu = source.glassStartMenu === true;
  result.glassAltTab = source.glassAltTab === true;
  result.windhawkStartMenuSync = source.windhawkStartMenuSync === true;
  result.windhawkNotifCenterSync = source.windhawkNotifCenterSync === true;
  result.windhawkGlassPreset = ['follow-dock', 'liquid-glass', 'translucent', 'frosted-acrylic'].includes(source.windhawkGlassPreset)
    ? source.windhawkGlassPreset
    : 'follow-dock';
  result.updateMirrorMode = ['auto', 'mirror', 'direct', 'custom'].includes(source.updateMirrorMode)
    ? source.updateMirrorMode
    : 'auto';
  const rawMirror = boundedString(source.updateCustomMirror || '', 240);
  result.updateCustomMirror = /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[^\s?#]*)?$/i.test(rawMirror) ? rawMirror : '';
  result.dynamicIsland = source.dynamicIsland !== false;
  result.screenshotFlyin = source.screenshotFlyin !== false;
  result.downloadFlyin = source.downloadFlyin !== false;
  result.otpCapture = source.otpCapture !== false;
  result.dropNotch = source.dropNotch !== false;
  result.liveWindowPreview = source.liveWindowPreview !== false;
  result.autoWallpaperAccent = source.autoWallpaperAccent === true;
  result.audioReactiveIsland = source.audioReactiveIsland !== false;
  result.audioReactiveDock = source.audioReactiveDock === true;
  result.presentationMode = source.presentationMode === true;
  result.presentationHideDesktopIcons = source.presentationHideDesktopIcons === true;
  result.desktopDblClickToggleIcons = source.desktopDblClickToggleIcons === true;
  result.floatingLyrics = source.floatingLyrics === true;
  result.floatingLyricsLocked = source.floatingLyricsLocked === true;
  result.floatingLyricsX = source.floatingLyricsX !== null && source.floatingLyricsX !== undefined && source.floatingLyricsX !== '' && Number.isFinite(Number(source.floatingLyricsX))
    ? Math.max(0, Math.min(8000, Math.round(Number(source.floatingLyricsX))))
    : null;
  result.floatingLyricsY = source.floatingLyricsY !== null && source.floatingLyricsY !== undefined && source.floatingLyricsY !== '' && Number.isFinite(Number(source.floatingLyricsY))
    ? Math.max(0, Math.min(4500, Math.round(Number(source.floatingLyricsY))))
    : null;
  result.onlineLyricsEnabled = source.onlineLyricsEnabled === true;
  result.localLyricsDir = safeTarget(source.localLyricsDir || '');
  result.showDropShelf = source.showDropShelf === true;
  result.showDockClock = source.showDockClock === true;
  result.dockClockStyle = ['time-date', 'time-seconds', 'time-only'].includes(source.dockClockStyle) ? source.dockClockStyle : 'time-date';
  result.dockClockPosition = ['right', 'before-tray', 'left', 'float-right', 'float-left'].includes(source.dockClockPosition) ? source.dockClockPosition : 'right';
  result.dockClockFont = ['system', 'mono', 'condensed', 'rounded', 'serif', 'neon-led', 'hand', 'custom'].includes(source.dockClockFont) ? source.dockClockFont : 'system';
  result.dockClockCustomFont = typeof source.dockClockCustomFont === 'string'
    ? source.dockClockCustomFont.replace(/[\x00-\x1f\x7f"'\\;{}<>]/g, '').trim().slice(0, 64)
    : '';
  result.dynamicIcons = source.dynamicIcons !== false;
  result.autoExpandDock = source.autoExpandDock !== false;
  result.wheelSwitchDesktop = source.wheelSwitchDesktop === true;
  result.clipboardHistory = source.clipboardHistory === true;
  const rawClipSc = typeof source.clipboardShortcut === 'string' ? source.clipboardShortcut.trim() : '';
  result.clipboardShortcut = /^(?:(?:CommandOrControl|Ctrl|Alt|Shift|Super)\+){1,3}(?:Space|Tab|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(rawClipSc)
    ? rawClipSc : '';
  result.winSnapHotkeys = source.winSnapHotkeys === true;
  result.snapZonesEnabled = source.snapZonesEnabled === true;
  result.snapZonesLayout = ['code-browse', 'thirds', 'ultrawide-3', 'quad', 'stack-2', 'stack-3'].includes(source.snapZonesLayout) ? source.snapZonesLayout : 'code-browse';
  result.autoProfileSwitch = source.autoProfileSwitch === true;
  result.customSearchEngines = typeof source.customSearchEngines === 'string'
    ? source.customSearchEngines.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 4000)
    : '';
  result.quickBookmarks = typeof source.quickBookmarks === 'string'
    ? source.quickBookmarks.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 4000)
    : '';
  result.quickSnippets = typeof source.quickSnippets === 'string'
    ? source.quickSnippets.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 6000)
    : '';
  result.customActions = typeof source.customActions === 'string'
    ? source.customActions.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, 4000)
    : '';
  result.desktopWidgets = source.desktopWidgets === true;
  result.desktopWidgetClock = source.desktopWidgetClock !== false;
  result.desktopWidgetNotes = source.desktopWidgetNotes !== false;
  result.desktopWidgetPerf = source.desktopWidgetPerf !== false;
  result.desktopWidgetWeather = source.desktopWidgetWeather === true;
  result.desktopWidgetCalendar = source.desktopWidgetCalendar === true;
  result.desktopWidgetMedia = source.desktopWidgetMedia === true;
  result.desktopWidgetPomo = source.desktopWidgetPomo === true;
  result.desktopWidgetSkin = ['glass', 'minimal', 'neon'].includes(source.desktopWidgetSkin) ? source.desktopWidgetSkin : 'glass';
  result.desktopWidgetsLocked = source.desktopWidgetsLocked === true;
  result.showWeather = source.showWeather === true;
  result.weatherCity = boundedString(source.weatherCity, 48);
  result.weatherUnit = source.weatherUnit === 'f' ? 'f' : 'c';
  result.dockWidgetCpu = source.dockWidgetCpu === true;
  result.dockWidgetRam = source.dockWidgetRam === true;
  result.dockWidgetNet = source.dockWidgetNet === true;
  result.dockWidgetWeather = source.dockWidgetWeather === true;
  result.dockWidgetBattery = source.dockWidgetBattery === true;
  result.dockWidgetVolume = source.dockWidgetVolume === true;
  result.dockWidgetDisk = source.dockWidgetDisk === true;
  result.dockWidgetClock = source.dockWidgetClock === true;
  result.dockWidgetStyle = ['ring', 'card', 'minimal'].includes(source.dockWidgetStyle) ? source.dockWidgetStyle : 'ring';
  result.autoDayNightTheme = source.autoDayNightTheme === true;
  result.dayNightMode = source.dayNightMode === 'schedule' ? 'schedule' : 'system';
  result.dayThemeId = boundedString(source.dayThemeId, 80) || 'macos-light';
  result.nightThemeId = boundedString(source.nightThemeId, 80) || 'macos-dark';
  const dayH = Number(source.dayStartHour);
  result.dayStartHour = Number.isFinite(dayH) ? Math.max(0, Math.min(23, Math.round(dayH))) : 7;
  const nightH = Number(source.nightStartHour);
  result.nightStartHour = Number.isFinite(nightH) ? Math.max(0, Math.min(23, Math.round(nightH))) : 19;
  result.groupExpandMode = source.groupExpandMode === 'subdock' ? 'subdock' : 'grid';
  result.groupHoverOpen = source.groupHoverOpen === true;
  result.glassTexture = ['none', 'aurora', 'sunset', 'ocean', 'cyber', 'paper', 'custom'].includes(source.glassTexture) ? source.glassTexture : 'none';
  result.dockGradStart = typeof source.dockGradStart === 'string' && /^#[a-f\d]{6}$/i.test(source.dockGradStart) ? source.dockGradStart.toUpperCase() : defaultSettings.dockGradStart;
  result.dockGradEnd = typeof source.dockGradEnd === 'string' && /^#[a-f\d]{6}$/i.test(source.dockGradEnd) ? source.dockGradEnd.toUpperCase() : defaultSettings.dockGradEnd;
  const gradAng = Number(source.dockGradAngle);
  result.dockGradAngle = Number.isFinite(gradAng) ? Math.max(0, Math.min(360, Math.round(gradAng))) : defaultSettings.dockGradAngle;
  result.dockShape = ['pill', 'islands', 'bar', 'shelf-3d'].includes(source.dockShape) ? source.dockShape : 'pill';
  result.separatorStyle = ['line', 'dot', 'glow', 'space', 'hidden'].includes(source.separatorStyle) ? source.separatorStyle : 'line';
  result.dockBgImageFit = ['cover', 'tile', 'stretch'].includes(source.dockBgImageFit) ? source.dockBgImageFit : 'cover';
  result.dockBgImage = typeof source.dockBgImage === 'string' && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]{16,700000}$/i.test(source.dockBgImage.trim())
    ? source.dockBgImage.trim()
    : '';
  const sanitizeColorOrKw = (raw, keywords, fallback) => {
    if (typeof raw !== 'string') return fallback;
    const t = raw.trim();
    if (keywords.includes(t.toLowerCase())) return t.toLowerCase();
    return /^#[a-f\d]{6}$/i.test(t) ? t.toUpperCase() : fallback;
  };
  result.dockBorderColor = sanitizeColorOrKw(source.dockBorderColor, ['auto', 'accent'], 'auto');
  result.labelColor = sanitizeColorOrKw(source.labelColor, ['auto'], 'auto');
  result.indicatorColor = sanitizeColorOrKw(source.indicatorColor, ['accent'], 'accent');
  result.clickEffect = ['bounce', 'ripple', 'jelly', 'glow', 'spin', 'burst', 'double-bounce', 'off'].includes(source.clickEffect) ? source.clickEffect : defaultSettings.clickEffect;
  result.clickSound = ['off', 'bubble', 'wood', 'click', 'pop', 'chime', 'custom'].includes(source.clickSound) ? source.clickSound : defaultSettings.clickSound;
  result.hoverSound = ['off', 'tick', 'bubble', 'wood', 'click', 'custom'].includes(source.hoverSound) ? source.hoverSound : defaultSettings.hoverSound;
  const audioDataRe = /^data:audio\/(?:wav|x-wav|mpeg|mp3|ogg|webm|mp4);base64,[A-Za-z0-9+/=]{16,380000}$/i;
  result.customClickSoundData = typeof source.customClickSoundData === 'string' && audioDataRe.test(source.customClickSoundData.trim()) ? source.customClickSoundData.trim() : '';
  result.customHoverSoundData = typeof source.customHoverSoundData === 'string' && audioDataRe.test(source.customHoverSoundData.trim()) ? source.customHoverSoundData.trim() : '';
  result.attentionEffect = ['badge', 'bounce', 'pulse-glow', 'shake', 'ring'].includes(source.attentionEffect) ? source.attentionEffect : 'badge';
  result.iconShape = ['original', 'squircle', 'circle', 'custom'].includes(source.iconShape) ? source.iconShape : defaultSettings.iconShape;
  result.iconColorize = ['none', 'mono', 'accent', 'warm', 'cyber'].includes(source.iconColorize) ? source.iconColorize : 'none';
  result.labelMode = ['hover', 'always', 'off'].includes(source.labelMode) ? source.labelMode : 'hover';
  result.indicatorStyle = ['dot', 'bar', 'glow-bar', 'ring', 'off'].includes(source.indicatorStyle) ? source.indicatorStyle : 'dot';
  result.hoverEffect = ['magnify', 'magnify-bounce', 'lift', 'swing', 'pulse', 'glow', 'flip', 'spin', 'wave', 'ripple-hover', 'squish', 'wobble', 'none'].includes(source.hoverEffect)
    ? source.hoverEffect
    : (result.magnify ? 'magnify' : 'none');
  result.magnify = result.hoverEffect === 'magnify' || result.hoverEffect === 'magnify-bounce';
  result.magnifyCurve = ['gaussian', 'wide', 'sharp'].includes(source.magnifyCurve) ? source.magnifyCurve : 'gaussian';
  result.hoverSpring = source.hoverSpring === true;
  result.dockAlign = ['start', 'center', 'end'].includes(source.dockAlign) ? source.dockAlign : 'center';
  result.dockZOrder = ['topmost', 'normal', 'desktop'].includes(source.dockZOrder) ? source.dockZOrder : 'topmost';
  result.windowPreview = ['off', 'dwell', 'fast'].includes(source.windowPreview) ? source.windowPreview : 'off';
  result.launcherMode = source.launcherMode === 'fullscreen' ? 'fullscreen' : 'panel';
  result.launcherDensity = ['standard', 'compact', 'list'].includes(source.launcherDensity) ? source.launcherDensity : 'standard';
  result.launcherGridMode = source.launcherGridMode === 'custom' ? 'custom' : 'auto';
  for (const [key, min, max] of [['glassRadius', 0, 44], ['glassOpacity', 0, 85], ['glassBlur', 0, 48], ['glassHighlight', 0, 100], ['glassShadow', 0, 60], ['dockBorderWidth', 0, 4], ['dockPaddingX', 6, 40], ['dockPaddingY', 4, 24], ['dockBgImageOpacity', 10, 100], ['iconSize', 24, 128], ['dockTrayIconSize', 24, 128], ['iconGap', 0, 28], ['iconCornerRadius', 0, 50], ['iconShadow', 0, 100], ['iconSaturation', 0, 200], ['iconBrightness', 60, 150], ['reflectionOpacity', 10, 80], ['reflectionHeight', 20, 85], ['reflectionGap', 0, 14], ['labelFontSize', 10, 18], ['labelBgOpacity', 0, 100], ['indicatorSize', 3, 8], ['dockWidth', 30, 100], ['magnifyScale', 110, 250], ['magnifyRange', 60, 160], ['hoverSpeed', 50, 180], ['hoverLift', 0, 22], ['dockBottomGap', 0, 80], ['dockOffsetX', -400, 400], ['dockOffsetY', -400, 400], ['dockClockRadius', 0, 36], ['dockClockWidth', 56, 180], ['dockClockHeight', 36, 84], ['dockClockFontSize', 12, 34], ['dockClockOpacity', 0, 95], ['dockClockGap', 4, 64], ['dockClockOffsetY', -20, 20], ['floatingLyricsSize', 13, 28], ['floatingLyricsOpacity', 35, 100], ['desktopWidgetScale', 80, 135], ['desktopWidgetOpacity', 35, 100], ['snapZonesRatio', 40, 80], ['subDockIconSize', 36, 72], ['launcherWidth', 45, 96], ['launcherHeight', 440, 900], ['launcherOpacity', 25, 98], ['launcherBlur', 0, 48], ['launcherGridCols', 4, 16], ['launcherGridRows', 3, 9], ['launcherIconScale', 20, 80]]) {
    const number = Number(source[key]);
    result[key] = Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : defaultSettings[key];
  }
  result.accentColor = typeof source.accentColor === 'string' && /^#[a-f\d]{6}$/i.test(source.accentColor) ? source.accentColor.toUpperCase() : defaultSettings.accentColor;
  return result;
}

function normalizeRecent(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.map((item, index) => {
    if (!item || typeof item !== 'object') return null;
    const target = safeTarget(item.target);
    const name = boundedString(item.name, 40) || targetName(target);
    if (!target) return null;
    const key = targetKey(target);
    if (seen.has(key)) return null;
    seen.add(key);
    const rawCount = Number(item.count);
    const count = Number.isFinite(rawCount) && rawCount >= 1 ? Math.min(9999, Math.floor(rawCount)) : 1;
    return { id: boundedString(item.id, 120) || `recent-${index}`, name, target, count };
  }).filter(Boolean).slice(0, 20);
}

function mergeItemChanges(base, current, desired) {
  const original = new Map(base.map(item => [item.id, item]));
  const next = new Map(desired.map(item => [item.id, item]));
  const merged = new Map(current.map(item => [item.id, item]));
  for (const id of original.keys()) if (!next.has(id)) merged.delete(id);
  for (const item of desired) {
    if (!original.has(item.id) || JSON.stringify(original.get(item.id)) !== JSON.stringify(item)) merged.set(item.id, item);
  }
  const originalOrder = base.filter(item => next.has(item.id)).map(item => item.id);
  const desiredOrder = desired.filter(item => original.has(item.id)).map(item => item.id);
  const reordered = JSON.stringify(originalOrder) !== JSON.stringify(desiredOrder);
  const order = [...new Set([...(reordered ? desired : current).map(item => item.id), ...desired.map(item => item.id), ...current.map(item => item.id)])];
  const ordered = order.filter(id => merged.has(id)).map(id => merged.get(id));
  const collectedSources = new Set(ordered.filter(item => item.collectedFrom).map(item => targetKey(item.collectedFrom)));
  const seen = new Set();
  return ordered.filter(item => {
    if (!item.target || item.type === 'separator' || item.type === 'group') return true;
    const key = targetKey(item.target);
    if (seen.has(key) || (collectedSources.has(key) && !item.collectedFrom)) return false;
    seen.add(key); return true;
  });
}

let items = normalizeItems(readJSON(STORAGE_KEY, defaults), defaults, true);
let settings = normalizeSettings(readJSON(SETTINGS_KEY, defaultSettings));
const storedDismissedTargets = readJSON(DISMISSED_KEY, []);
let dismissedTargets = new Set(Array.isArray(storedDismissedTargets) ? storedDismissedTargets.map(safeTarget).filter(Boolean).slice(0, 500) : []);
const storedHiddenTargets = readJSON(HIDDEN_KEY, []);
let hiddenTargets = new Set(Array.isArray(storedHiddenTargets) ? storedHiddenTargets.map(safeTarget).map(targetKey).filter(Boolean).slice(0, 500) : []);
let recentItems = normalizeRecent(readJSON(RECENT_KEY, []));
let libraryItems = normalizeItems(readJSON(LIBRARY_KEY, []), [], false, 2000);
function normalizeProfiles(raw, activeFallbackItems) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  const rawList = Array.isArray(source?.list) ? source.list : [];
  const seen = new Set();
  const list = rawList.map((entry, idx) => {
    if (!entry || typeof entry !== 'object') return null;
    const id = boundedString(entry.id, 60) || `profile-${idx}`;
    const name = boundedString(entry.name, 16) || (id === 'default' ? '默认' : `场景 ${idx + 1}`);
    if (seen.has(id)) return null;
    seen.add(id);
    const listItems = normalizeItems(entry.items, [], true);
    const matchApps = boundedString(entry.matchApps, 200);
    return { id, name, items: listItems, ...(matchApps ? { matchApps } : {}) };
  }).filter(Boolean).slice(0, 6);
  if (!list.length) {
    return { activeId: 'default', list: [{ id: 'default', name: '默认', items: activeFallbackItems }] };
  }
  const activeId = list.some(p => p.id === source?.activeId) ? source.activeId : list[0].id;
  return {
    activeId,
    list: list.map(p => p.id === activeId ? { ...p, items: activeFallbackItems } : p),
  };
}
function normalizeSavedThemes(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || !entry.settings || typeof entry.settings !== 'object') return null;
    const id = boundedString(entry.id, 64) || `custom-theme-${idx + 1}`;
    if (seen.has(id)) return null;
    seen.add(id);
    const name = boundedString(entry.name, 28) || `我的桌搭 #${idx + 1}`;
    return { id, name, updatedAt: Number(entry.updatedAt) || Date.now(), settings: { ...entry.settings } };
  }).filter(Boolean).slice(0, 16);
}
let profileState = normalizeProfiles(readJSON(PROFILES_KEY, null), items);
let savedThemes = normalizeSavedThemes(readJSON(SAVED_THEMES_KEY, []));
let savedSettings = { ...settings };
const savedState = new Map([
  [STORAGE_KEY, JSON.stringify(items)], [SETTINGS_KEY, JSON.stringify(settings)],
  [DISMISSED_KEY, JSON.stringify([...dismissedTargets].slice(0, 500))], [HIDDEN_KEY, JSON.stringify([...hiddenTargets].slice(0, 500))], [RECENT_KEY, JSON.stringify(recentItems)],
  [LIBRARY_KEY, JSON.stringify(libraryItems)],
  [PROFILES_KEY, JSON.stringify(profileState)],
  [SAVED_THEMES_KEY, JSON.stringify(savedThemes)],
]);
let desktopScanPending = null;

const dockRow = document.querySelector('#dockRow');
const customIconStore = window.customIconStore = window.customIcons.createStore(localStorage);
const viewParam = new URLSearchParams(location.search).get('view');
const isSettingsWindow = viewParam === 'settings';
const isTopBarWindow = viewParam === 'topbar';
const isWidgetsWindow = viewParam === 'widgets';
const isSnapZonesWindow = viewParam === 'snapzones';
const isMirrorDock = !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && new URLSearchParams(location.search).has('mirror');
document.body.classList.toggle('settings-window', isSettingsWindow);
document.body.classList.toggle('topbar-window', isTopBarWindow);
document.body.classList.toggle('widgets-window', isWidgetsWindow);
document.body.classList.toggle('snapzones-window', isSnapZonesWindow);
document.body.classList.toggle('mirror-dock', isMirrorDock);
window.addEventListener('error', (event) => {
  const detail = event?.error?.message || event?.message || 'renderer error';
  try { window.dockAPI?.reportRuntimeError?.(isSettingsWindow ? 'settings:error' : 'dock:error', detail); } catch {}
});
window.addEventListener('unhandledrejection', (event) => {
  const reason = event?.reason;
  const detail = reason?.message || String(reason || 'unhandled rejection');
  try { window.dockAPI?.reportRuntimeError?.(isSettingsWindow ? 'settings:rejection' : 'dock:rejection', detail); } catch {}
});
const dockShell = document.querySelector('.dock-shell');
const dockFloatClock = document.querySelector('#dockFloatClock');
let desktopWidgetsCtrl = null;
const dropHint = document.querySelector('#dropHint');
const manageList = document.querySelector('#manageList');
const statusCopy = document.querySelector('#statusCopy');
const settingsPanel = document.querySelector('#settingsPanel');
const addDialog = document.querySelector('#addDialog');
const toast = document.querySelector('#toast');
const systemTime = document.querySelector('#systemTime');
const batteryStatus = document.querySelector('#batteryStatus');
const lyricsStatus = document.querySelector('#lyricsStatus');
const lyricsMeta = document.querySelector('#lyricsMeta');
const lyricsLine = document.querySelector('#lyricsLine');
const lyricsToggle = document.querySelector('#lyricsToggle');
const lyricsConfig = document.querySelector('#lyricsConfig');
const mediaBarToggle = document.querySelector('#mediaBarToggle');
const mediaStatus = document.querySelector('#mediaStatus');
const mediaTrack = document.querySelector('#mediaTrack');
const mediaPlayBtn = document.querySelector('#mediaPlayBtn');
let mediaState = { available: false, active: false, title: '', artist: '', status: 'Idle' };
const lyricsDialog = document.querySelector('#lyricsDialog');
const lyricsForm = document.querySelector('#lyricsForm');
let lyricsTimer;
let lyricsIndex = 0;
let timeTimer;
let batteryTimer;
let batteryPending = false;
const themeSelect = document.querySelector('#themeSelect');
const nativeBackdropSelect = document.querySelector('#nativeBackdropSelect');
const profileBar = document.querySelector('#profileBar');
const profileDialog = document.querySelector('#profileDialog');
const profileForm = document.querySelector('#profileForm');
const profileDialogTitle = document.querySelector('#profileDialogTitle');
const profileNameInput = document.querySelector('#profileNameInput');
const profileCloneRow = document.querySelector('#profileCloneRow');
const profileCloneToggle = document.querySelector('#profileCloneToggle');
const profileError = document.querySelector('#profileError');
let profileDialogMode = 'create';
const groupDialog = document.querySelector('#groupDialog');
const groupForm = document.querySelector('#groupForm');
const groupDialogTitle = document.querySelector('#groupDialogTitle');
const groupNameInput = document.querySelector('#groupNameInput');
const groupError = document.querySelector('#groupError');
const groupSelectedCount = document.querySelector('#groupSelectedCount');
const groupMemberSearch = document.querySelector('#groupMemberSearch');
const groupMemberList = document.querySelector('#groupMemberList');
const groupMemberEmpty = document.querySelector('#groupMemberEmpty');
const desktopImportDialog = document.querySelector('#desktopImportDialog');
const desktopImportForm = document.querySelector('#desktopImportForm');
const desktopImportHint = document.querySelector('#desktopImportHint');
const desktopImportSearch = document.querySelector('#desktopImportSearch');
const desktopImportSelectAll = document.querySelector('#desktopImportSelectAll');
const desktopImportSelectNone = document.querySelector('#desktopImportSelectNone');
const desktopImportList = document.querySelector('#desktopImportList');
const desktopImportEmpty = document.querySelector('#desktopImportEmpty');
const desktopImportError = document.querySelector('#desktopImportError');
const desktopImportCount = document.querySelector('#desktopImportCount');
const desktopImportSubmit = document.querySelector('#desktopImportSubmit');
const GROUP_MEMBER_LIMIT = 32;
let groupDialogState = { mode: 'create', groupId: null, initialItemId: null, selected: new Map(), members: [] };
let desktopImportState = { items: [], selected: new Set(), loading: false, failed: false };
let addDialogGroupId = null;
const legacyMigrationBanner = document.querySelector('#legacyMigrationBanner');
const legacyMigrationMeta = document.querySelector('#legacyMigrationMeta');
const migrateLegacyButton = document.querySelector('#migrateLegacyButton');
const taskbarModeSelect = document.querySelector('#taskbarModeSelect');
const hideTaskbarHint = document.querySelector('#hideTaskbarHint');
const taskbarAppearanceSelect = document.querySelector('#taskbarAppearanceSelect');
const taskbarAppearanceHint = document.querySelector('#taskbarAppearanceHint');
const welcomeTaskbarTip = document.querySelector('#welcomeTaskbarTip');
const welcomeTaskbarText = document.querySelector('#welcomeTaskbarText');
const dockIconCache = new Map();
function rememberDockIcon(target, icon) {
  if (!target || !icon) return;
  const key = targetKey(target);
  if (!key) return;
  dockIconCache.set(key, icon);
  while (dockIconCache.size > 200) dockIconCache.delete(dockIconCache.keys().next().value);
}
const i18n = window.lumeI18n;
function tr(key, vars) {
  return i18n ? i18n.t(key, vars) : key;
}
function activeLocale() {
  return i18n ? i18n.resolveLocale(settings.language) : 'zh-CN';
}
const languageSelect = document.querySelector('#languageSelect');
const displayModeSelect = document.querySelector('#displayModeSelect');
const dockPositionSelect = document.querySelector('#dockPositionSelect');
const launcherShortcutSelect = document.querySelector('#launcherShortcutSelect');
const slotShortcutModeSelect = document.querySelector('#slotShortcutModeSelect');
const recordShortcutButton = document.querySelector('#recordShortcutButton');
let recordingShortcut = false;
let knownDisplays = [];
const systemTheme = window.matchMedia?.('(prefers-color-scheme: light)');
let runningTargets = new Set();
let resolvedTargetExes = new Map();
let openWindows = [];
let openWindowsByExe = new Map();
let openWindowsByRawExe = new Map();
let openWindowsByBase = new Map();
const MULTI_ACCOUNT_EXES = new Set([
  'qq.exe', 'qqsclauncher.exe', 'qqsc.exe', 'tim.exe',
  'weixin.exe', 'wechat.exe', 'wechatapp.exe', 'wxwork.exe',
  'dingtalk.exe', 'feishu.exe', 'lark.exe', 'telegram.exe',
]);
function isMultiAccountExe(exePath) {
  const base = exeBasename(exePath || '');
  return Boolean(base && MULTI_ACCOUNT_EXES.has(base));
}
let attentionExes = new Set();
let alertedBadgeKeys = new Set();
let dynamicRunningOrder = [];
let dynamicRunningApps = [];
let dynamicRunningSignature = '';
const runningIconCache = new Map();
let runningTimer;
let windowsTimer;
let runningLaunchTimer;
let runningPending = false;
let windowsPending = false;
let runningGeneration = 0;
let windowsGeneration = 0;
const windowPopover = document.querySelector('#windowPopover');
const windowPopoverTitle = document.querySelector('#windowPopoverTitle');
const windowPopoverCount = document.querySelector('#windowPopoverCount');
const windowPopoverList = document.querySelector('#windowPopoverList');
let recycleBinCount = 0;
let recycleBinTimer = null;
let recycleBinLastAt = 0;
function updateRecycleBinNode() {
  const article = dockRow?.querySelector('[data-system-id="recycle-bin"]');
  if (!article) return;
  const full = recycleBinCount > 0;
  const label = full ? tr('dock.recycleBinCount', { count: recycleBinCount }) : tr('dock.recycleBin');
  const btn = article.querySelector('#recycleBinButton');
  if (btn) {
    btn.setAttribute('aria-label', full ? tr('dock.openRecycleCountAria', { count: recycleBinCount }) : tr('dock.openRecycleAria'));
    btn.innerHTML = iconContent({ id: 'recycle-bin', name: tr('dock.recycleBin'), full });
  }
  const labelEl = article.querySelector('.dock-label');
  if (labelEl) labelEl.textContent = label;
}
async function refreshRecycleBinState(force = false) {
  if (isSettingsWindow || isTopBarWindow || powerPaused || !settings.showRecycleBin || typeof window.dockAPI?.queryRecycleBin !== 'function') return;
  if (!force && Date.now() - recycleBinLastAt < 8000) return;
  recycleBinLastAt = Date.now();
  try {
    const info = await window.dockAPI.queryRecycleBin();
    if (!info?.supported) return;
    const next = Math.max(0, Number(info.items) || 0);
    if (next !== recycleBinCount) {
      recycleBinCount = next;
      updateRecycleBinNode();
    }
  } catch {}
}
document.addEventListener('click', (event) => {
  const closeBtn = event.target.closest?.('[data-close-dialog]');
  if (closeBtn) closeBtn.closest('dialog')?.close();
});

const windowPopoverNew = document.querySelector('#windowPopoverNew');
const windowPopoverTile = document.querySelector('#windowPopoverTile');
const windowPopoverFocus = document.querySelector('#windowPopoverFocus');
let windowPopoverState = null;
let groupPopoverState = null;
let currentVolumeState = { supported: false, percent: 50, muted: false };
let windowPopoverOpenTimer = null;
let windowPopoverCloseTimer = null;
let hoverPopoverArticle = null;
let hoverPopoverPoint = null;
let popoverAnchor = null;
let popoverOpenedByHover = false;
let windowThumbGeneration = 0;
const windowThumbCache = new Map();
let hitRectsFrame = null;
let lastHitRectsKey = '';
function reportHitRectsNow() {
  hitRectsFrame = null;
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow || !window.dockAPI?.setHitRects) return;
  const scale = window.__TAURI__ ? (window.devicePixelRatio || 1) : 1;
  const rects = [];
  const pushRect = (left, top, right, bottom) => {
    const x = Math.max(0, Math.floor(left * scale));
    const y = Math.max(0, Math.floor(top * scale));
    const width = Math.max(0, Math.ceil(right * scale) - x);
    const height = Math.max(0, Math.ceil(bottom * scale) - y);
    if (width > 0 && height > 0) rects.push({ x, y, width, height });
  };
  const rowEl = document.querySelector('#dockRow');
  if (rowEl) {
    const rowBox = rowEl.getBoundingClientRect();
    let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
    for (const child of rowEl.querySelectorAll('.dock-item')) {
      const r = child.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.left < minL) minL = r.left;
      if (r.top < minT) minT = r.top;
      if (r.right > maxR) maxR = r.right;
      if (r.bottom > maxB) maxB = r.bottom;
    }
    if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
      const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
      const padX = vertical ? 14 : 20;
      const padY = vertical ? 20 : 14;
      const reflectPadBottom = (!vertical && settings.dockPosition !== 'top' && settings.iconReflection) ? 14 : 0;
      const clipL = Math.max(rowBox.left - 12, minL - padX);
      const clipT = Math.max(rowBox.top - 12, minT - padY);
      const clipR = Math.min(rowBox.right + 12, maxR + padX);
      const clipB = Math.min(rowBox.bottom + 12 + reflectPadBottom, maxB + padY + reflectPadBottom);
      pushRect(clipL, clipT, clipR, clipB);
    }
  }
  const statusEl = document.querySelector('#dockStatus');
  if (statusEl && !statusEl.hidden) {
    const sr = statusEl.getBoundingClientRect();
    if (sr.width > 4 && sr.height > 4) {
      pushRect(sr.left - 4, sr.top - 4, sr.right + 4, sr.bottom + 4);
    }
  }
  if (welcomeTaskbarTip && !welcomeTaskbarTip.hidden) {
    const wr = welcomeTaskbarTip.getBoundingClientRect();
    if (wr.width > 4 && wr.height > 4) {
      pushRect(wr.left - 4, wr.top - 4, wr.right + 4, wr.bottom + 4);
    }
  }
  const dispBanner = document.querySelector('#displaySnapshotBanner');
  if (dispBanner && !dispBanner.hidden) {
    const dr = dispBanner.getBoundingClientRect();
    if (dr.width > 4 && dr.height > 4) pushRect(dr.left - 4, dr.top - 4, dr.right + 4, dr.bottom + 4);
  }
  const floatClockEl = document.querySelector('#dockFloatClock');
  if (floatClockEl && !floatClockEl.hidden) {
    const fr = floatClockEl.getBoundingClientRect();
    if (fr.width > 4 && fr.height > 4) {
      pushRect(fr.left - 4, fr.top - 4, fr.right + 4, fr.bottom + 4);
    }
  }
  for (const scrollId of ['#dockScrollPrev', '#dockScrollNext', '#windowPopover', '#groupPopover', '#trayProxyPopover', '#calendarPopover', '#volumePopover', '#perfPopover', '#focusHubPopover', '#eyedropperPopover', '#weatherPopover', '#dropShelfPopover', '#activeAppMenuPopover', '#clipboardPopover', '#glassStartMenuPopover', '#dynamicIslandHud']) {
    const btn = document.querySelector(scrollId);
    if (btn && !btn.hidden) {
      const br = btn.getBoundingClientRect();
      if (br.width > 0 && br.height > 0) {
        pushRect(br.left, br.top, br.right, br.bottom);
      }
    }
  }
  const altTabEl = document.querySelector('#altTabOverlay');
  if (altTabEl && !altTabEl.hidden) {
    pushRect(0, 0, window.innerWidth || 1280, window.innerHeight || 720);
  }
  const flyricsEl = document.querySelector('#floatingLyricsBar');
  if (flyricsEl && !flyricsEl.hidden && !flyricsEl.classList.contains('is-locked')) {
    const lr = flyricsEl.getBoundingClientRect();
    if (lr.width > 4 && lr.height > 4) pushRect(lr.left, lr.top, lr.right, lr.bottom);
  }
  const dwLayer = document.querySelector('#desktopWidgetsLayer');
  if (dwLayer && !dwLayer.hidden && !dwLayer.classList.contains('is-widgets-locked')) {
    for (const card of dwLayer.querySelectorAll('.dwidget-card')) {
      if (card.hidden) continue;
      const cr = card.getBoundingClientRect();
      if (cr.width > 4 && cr.height > 4) pushRect(cr.left, cr.top, cr.right, cr.bottom);
    }
  }
  for (const dlg of document.querySelectorAll('dialog[open]')) {
    const dr = dlg.getBoundingClientRect();
    if (dr.width > 4 && dr.height > 4) pushRect(dr.left - 6, dr.top - 6, dr.right + 6, dr.bottom + 6);
  }
  if (toast && toast.classList.contains('show') && toast.classList.contains('has-action')) {
    const trRect = toast.getBoundingClientRect();
    if (trRect.width > 4 && trRect.height > 4) pushRect(trRect.left - 4, trRect.top - 4, trRect.right + 4, trRect.bottom + 4);
  }
  const key = rects.map(r => `${r.x},${r.y},${r.width},${r.height}`).join('|');
  if (key === lastHitRectsKey) return;
  lastHitRectsKey = key;
  window.dockAPI.setHitRects(rects);
}
function scheduleReportHitRects() {
  if (isSettingsWindow || isWidgetsWindow || isSnapZonesWindow || !window.dockAPI?.setHitRects || hitRectsFrame !== null) return;
  hitRectsFrame = requestAnimationFrame(reportHitRectsNow);
}
let mainModalExpandedHost = false;
let mainModalCollapseTimer = null;
function modalPreferredHeightForDialog(dialogEl) {
  const id = dialogEl?.id || '';
  const tall = id === 'welcomeStudioDialog' || id === 'themeGalleryDialog' || id === 'healthCheckDialog' || id === 'shareCardDialog';
  const availH = Number(window.screen?.availHeight) || 820;
  const maxSafe = Math.max(520, Math.min(720, availH - 36));
  return Math.min(maxSafe, tall ? 680 : 580);
}
function isMainDockDialogHost() {
  return !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow;
}
function hasOtherExpandedDockSurface() {
  const launcherOpen = typeof launcher !== 'undefined' && Boolean(launcher?.isOpen?.());
  const settingsOpen = typeof settingsPanel !== 'undefined' && Boolean(settingsPanel?.classList?.contains?.('is-open'));
  const folderOpen = typeof folderStackPanel !== 'undefined' && Boolean(folderStackPanel && !folderStackPanel.hidden);
  const groupOpen = typeof groupPopover !== 'undefined' && Boolean(groupPopover && !groupPopover.hidden);
  const flyoutOpen = typeof hasOpenStatusFlyout === 'function' && Boolean(hasOpenStatusFlyout());
  return launcherOpen || settingsOpen || folderOpen || groupOpen || flyoutOpen;
}
async function expandMainWindowForDialog(dialogEl, preferredHeight = null) {
  if (!isMainDockDialogHost()) return;
  clearTimeout(mainModalCollapseTimer);
  mainModalCollapseTimer = null;
  if (typeof closeWindowPopover === 'function') closeWindowPopover({ notify: false });
  if (!hasOtherExpandedDockSurface()) {
    mainModalExpandedHost = true;
    const targetH = Number.isFinite(Number(preferredHeight)) ? Number(preferredHeight) : modalPreferredHeightForDialog(dialogEl);
    try { await window.dockAPI?.setHeight?.(targetH); } catch {}
    await new Promise(resolve => requestAnimationFrame(() => resolve()));
  }
  scheduleReportHitRects();
}
function scheduleMainWindowModalCollapse() {
  if (!isMainDockDialogHost()) return;
  clearTimeout(mainModalCollapseTimer);
  mainModalCollapseTimer = setTimeout(() => {
    mainModalCollapseTimer = null;
    if (document.querySelector('dialog[open]')) {
      scheduleReportHitRects();
      return;
    }
    if (!mainModalExpandedHost) return;
    mainModalExpandedHost = false;
    if (!hasOtherExpandedDockSurface()) {
      void window.dockAPI?.setHeight?.(collapsedHeight());
      scheduleSyncDockTightSpan();
    }
    scheduleReportHitRects();
  }, 40);
}
let nativeVisible = true;
let powerPaused = false;
let gameModeActive = false;
let iconRequestGeneration = 0;
function isForegroundActive() { return nativeVisible && !document.hidden && !powerPaused && !gameModeActive; }
function computeDockSidePad() {
  if (!window.__TAURI__ || isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return 96;
  const padX = Number.isFinite(Number(settings.dockPaddingX)) ? Number(settings.dockPaddingX) : 14;
  const effHover = settings.hoverEffect || (settings.magnify ? 'magnify' : 'none');
  const useWave = effHover === 'magnify' || effHover === 'magnify-bounce';
  if (!useWave) return Math.max(24, Math.min(48, Math.round(padX + 22)));
  const maxScale = Math.max(1, (Number(settings.magnifyScale) || 135) / 100);
  const rangeFactor = Math.max(0.5, Math.min(1.6, (Number(settings.magnifyRange) || 100) / 100));
  const curveFactor = settings.magnifyCurve === 'wide' ? 1.18 : (settings.magnifyCurve === 'sharp' ? 0.82 : 1.0);
  const halfExpand = 0.5 * (maxScale - 1) * settings.iconSize * (1 + 1.45 * rangeFactor * curveFactor);
  return Math.max(36, Math.min(96, Math.ceil(padX + 20 + halfExpand)));
}
function currentGlassInset() {
  const padX = Number.isFinite(Number(settings.dockPaddingX)) ? Number(settings.dockPaddingX) : 14;
  return Math.max(4, computeDockSidePad() - 8 - padX);
}
function hasDockBannerVisible() {
  if (welcomeTaskbarTip && !welcomeTaskbarTip.hidden) return true;
  const dispBanner = document.querySelector('#displaySnapshotBanner');
  if (dispBanner && !dispBanner.hidden) return true;
  return false;
}
function isDockStatusCapsuleVisible() {
  if (settings.topBar) return false;
  if (settings.dockPosition === 'left' || settings.dockPosition === 'right') return false;
  if (settings.systemInfo) return true;
  return Boolean(dockShell && (dockShell.classList.contains('has-lyrics') || dockShell.classList.contains('has-media') || dockShell.classList.contains('has-sysmon')));
}
function legacyCollapsedHeight() { return Math.max(118, Math.round(188 + (settings.iconSize - 64) * 1.7)); }
function tightCollapsedHeight() {
  const iconSize = settings.iconSize;
  const padY = Number.isFinite(Number(settings.dockPaddingY)) ? Number(settings.dockPaddingY) : 12;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const effHover = settings.hoverEffect || (settings.magnify ? 'magnify' : 'none');
  const useWave = effHover === 'magnify' || effHover === 'magnify-bounce';
  const maxScale = useWave ? Math.max(1, (Number(settings.magnifyScale) || 135) / 100) : 1;
  const liftPx = Math.max(0, Math.min(22, Number(settings.hoverLift) || 0));
  const bounceExtra = (effHover === 'bounce' || effHover === 'magnify-bounce' || settings.hoverSpring) ? 10 : (effHover === 'lift' ? 8 : 0);
  const iconRise = Math.max(0, (maxScale - 1) * iconSize + liftPx + bounceExtra);
  if (vertical) {
    const labelExtra = settings.labelMode === 'never' ? 12 : 108;
    const baseThick = iconSize + 36;
    const tightV = Math.ceil(baseThick + Math.max(12, iconRise + labelExtra - 16));
    return Math.max(92, Math.min(legacyCollapsedHeight(), tightV));
  }
  const clockH = settings.showDockClock ? (Number(settings.dockClockHeight) || 60) : 0;
  const reflectExtra = (settings.hideDockBackground && settings.iconReflection && settings.dockPosition !== 'top') ? 6 : 0;
  const pillBody = Math.max(iconSize + padY * 2, clockH + 8) + 12 + reflectExtra;
  const labelNeed = settings.labelMode === 'never' ? 8 : 38;
  let headroom = Math.max(8, Math.ceil(iconRise + labelNeed - padY));
  if (isDockStatusCapsuleVisible()) headroom = Math.max(headroom, 48);
  const bannerExtra = hasDockBannerVisible() ? 40 : 0;
  return Math.max(84, Math.min(280, pillBody + headroom + bannerExtra));
}
function collapsedHeight() {
  if (window.__TAURI__ && !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow) {
    return tightCollapsedHeight();
  }
  return legacyCollapsedHeight();
}
let lastSentTightSpan = 0;
let lastSentModuleSpan = -1;
let effectiveViewportScale = 1;
let dockSpanDeficitBoost = 0;
let dockSpanDeficitRetries = 0;
let lastNativeLayoutReport = null;
let layoutRequestSeq = 0;
let lastLayoutDispatchedAt = 0;
let settleVerifyTimer = null;
let floatClockFrame = null;
function isBuiltInDockModuleCell(cell) {
  if (!cell?.classList) return false;
  return cell.classList.contains('dock-tray-item')
    || cell.classList.contains('dock-tray-stack')
    || cell.classList.contains('dock-tray-divider')
    || cell.classList.contains('dock-clock-item')
    || cell.classList.contains('dock-clock-divider')
    || cell.classList.contains('dock-widget-item')
    || cell.classList.contains('dock-widget-divider')
    || cell.classList.contains('drop-shelf-item')
    || cell.classList.contains('dock-drive-item')
    || cell.classList.contains('dock-drive-divider');
}
function isDockRowFullyResting(visibleCells) {
  if (typeof dockMotion !== 'undefined' && dockMotion?.hasPointer?.()) return false;
  for (const cell of visibleCells) {
    const shift = Math.abs(parseFloat(cell.style.getPropertyValue('--dock-shift')) || 0);
    const scale = parseFloat(cell.style.getPropertyValue('--dock-scale'));
    if (shift >= 0.5 || (Number.isFinite(scale) && Math.abs(scale - 1) >= 0.01)) return false;
  }
  return true;
}
function measureRestingDockMetrics() {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow || !dockRow) return null;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const cells = [...dockRow.querySelectorAll(':scope > .dock-item')];
  if (!cells.length) return null;
  const rowStyle = getComputedStyle(dockRow);
  const cssGap = parseFloat(vertical ? rowStyle.rowGap : rowStyle.columnGap);
  const cfgGap = Number.isFinite(Number(settings.iconGap)) ? Number(settings.iconGap) : 4;
  const gap = Math.max(Number.isFinite(cssGap) ? cssGap : 0, cfgGap);
  const visibleCells = [];
  let contentSpan = 0;
  let rawModuleSpan = 0;
  for (const cell of cells) {
    const st = getComputedStyle(cell);
    if (st.display === 'none') continue;
    visibleCells.push(cell);
    const cssPrimary = parseFloat(vertical ? st.height : st.width);
    const boxPrimary = vertical ? cell.offsetHeight : cell.offsetWidth;
    let primary = (Number.isFinite(cssPrimary) && cssPrimary > 0) ? cssPrimary : (boxPrimary || 0);
    if (cell.classList.contains('dock-clock-item')) {
      const btn = cell.querySelector('.dock-clock-btn');
      if (btn) {
        const bst = getComputedStyle(btn);
        const bCss = parseFloat(vertical ? bst.height : bst.width);
        const bBox = vertical ? btn.offsetHeight : btn.offsetWidth;
        const bPrimary = (Number.isFinite(bCss) && bCss > 0) ? bCss : (bBox || 0);
        primary = Math.max(primary, bPrimary);
      }
    }
    const mStart = parseFloat(vertical ? st.marginTop : st.marginLeft) || 0;
    const mEnd = parseFloat(vertical ? st.marginBottom : st.marginRight) || 0;
    const cellSpan = primary + mStart + mEnd;
    contentSpan += cellSpan;
    if (isBuiltInDockModuleCell(cell)) {
      rawModuleSpan += cellSpan + gap;
    }
  }
  if (!visibleCells.length) return null;
  contentSpan += Math.max(0, visibleCells.length - 1) * gap;
  const sidePad = computeDockSidePad();
  // Cross-check against actual resting flex layout geometry & scrollWidth so subpixel
  // accumulation or wide inner tiles never under-measure relative to what Chromium renders.
  const resting = isDockRowFullyResting(visibleCells);
  if (resting && visibleCells.length) {
    const firstCell = visibleCells[0];
    const lastCell = visibleCells[visibleCells.length - 1];
    const firstRect = firstCell.getBoundingClientRect();
    const lastRect = lastCell.getBoundingClientRect();
    const firstSt = getComputedStyle(firstCell);
    const lastSt = getComputedStyle(lastCell);
    const rectSpan = vertical
      ? (lastRect.bottom - firstRect.top) + (parseFloat(firstSt.marginTop) || 0) + (parseFloat(lastSt.marginBottom) || 0)
      : (lastRect.right - firstRect.left) + (parseFloat(firstSt.marginLeft) || 0) + (parseFloat(lastSt.marginRight) || 0);
    if (Number.isFinite(rectSpan) && rectSpan > contentSpan) contentSpan = rectSpan;
    const scrollPrimary = vertical ? dockRow.scrollHeight : dockRow.scrollWidth;
    if (Number.isFinite(scrollPrimary) && scrollPrimary > contentSpan + sidePad * 2) {
      contentSpan = scrollPrimary - sidePad * 2;
    }
  }
  if (contentSpan <= 0) return null;
  let totalSpan = contentSpan + sidePad * 2;
  if (settings.showDockClock && (settings.dockClockPosition === 'float-right' || settings.dockClockPosition === 'float-left')) {
    const floatGap = Number.isFinite(Number(settings.dockClockGap)) ? Number(settings.dockClockGap) : 12;
    const cw = (dockFloatClock && !dockFloatClock.hidden && dockFloatClock.offsetWidth > 16)
      ? dockFloatClock.offsetWidth
      : (Number(settings.dockClockWidth) || 84);
    const ch = (dockFloatClock && !dockFloatClock.hidden && dockFloatClock.offsetHeight > 16)
      ? dockFloatClock.offsetHeight
      : (Number(settings.dockClockHeight) || 60);
    const floatExtra = Math.ceil((vertical ? ch : cw) + floatGap + 20);
    totalSpan += floatExtra;
    rawModuleSpan += floatExtra;
  }
  const vpScale = window.__TAURI__ ? effectiveViewportScale : 1;
  const boost = window.__TAURI__ ? dockSpanDeficitBoost : 0;
  const scaledTotal = (totalSpan + boost) * vpScale;
  const scaledModule = rawModuleSpan > 0 ? rawModuleSpan * vpScale : 0;
  // +12 DIP buffer snapped up to multiples of 8 (exact physical integers at 100/125/150/175/200% DPI)
  // prevents subpixel/DPI rounding from ever tripping .is-scrollable and clipping the trailing tile.
  return {
    rawCssSpan: totalSpan,
    totalSpan: Math.max(160, Math.ceil((scaledTotal + 12) / 8) * 8),
    moduleSpan: scaledModule > 0 ? Math.ceil((scaledModule + 8) / 8) * 8 : 0,
  };
}
function measureRestingDockSpan() {
  if (!window.__TAURI__) return null;
  return measureRestingDockMetrics()?.totalSpan ?? null;
}
function computeStatelessViewportScale(nativeScaleFactor) {
  if (!window.__TAURI__) return 1;
  const dpr = Number(window.devicePixelRatio);
  const sf = Number(nativeScaleFactor);
  if (!Number.isFinite(dpr) || dpr < 0.5 || !Number.isFinite(sf) || sf < 0.5) return 1;
  // Exact stateless identity: window.innerWidth = (boundsDip * sf) / dpr => boundsDip / innerWidth = dpr / sf.
  // Never derived from (appliedSpan / window.innerWidth), which lags behind async WebView2 WM_SIZE
  // and can otherwise create a positive-feedback resize runaway loop.
  const ratio = Math.max(1, Math.min(1.75, dpr / sf));
  return Math.abs(ratio - 1) <= 0.015 ? 1 : Number(ratio.toFixed(4));
}
function reconcileViewportScaleAndOverflow() {
  if (!window.__TAURI__ || isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return false;
  if (launcherOpenState || windowPopoverState || settingsPanel?.classList?.contains('is-open') || document.querySelector('dialog[open]')) return false;
  if (document.hidden || !nativeVisible || !dockRow) return false;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const actualViewport = vertical ? window.innerHeight : window.innerWidth;
  let changed = false;
  if (lastNativeLayoutReport && Number.isFinite(lastNativeLayoutReport.scaleFactor)) {
    const nextScale = computeStatelessViewportScale(lastNativeLayoutReport.scaleFactor);
    if (Math.abs(nextScale - effectiveViewportScale) > 0.015) {
      effectiveViewportScale = nextScale;
      dockSpanDeficitBoost = 0;
      dockSpanDeficitRetries = 0;
      changed = true;
    }
  }
  // Only check for residual CSS overflow after the native HWND + WebView2 child surface have
  // completely settled (window.innerWidth matches appliedSpan / effectiveViewportScale within ±6px
  // and at least 260ms have passed since the last setLayout dispatch).
  const settled = performance.now() - lastLayoutDispatchedAt >= 260;
  if (!changed && settled && dockRow.classList.contains('is-scrollable') && dockSpanDeficitRetries < 3) {
    const expectedViewport = lastNativeLayoutReport && Number.isFinite(lastNativeLayoutReport.appliedSpan)
      ? Math.round(lastNativeLayoutReport.appliedSpan / Math.max(1, effectiveViewportScale))
      : 0;
    const viewportCaughtUp = expectedViewport <= 0 || Math.abs(actualViewport - expectedViewport) <= 6;
    const canGrowMore = !lastNativeLayoutReport
      || !Number.isFinite(lastNativeLayoutReport.appliedSpan)
      || !Number.isFinite(lastNativeLayoutReport.maxAllowedSpan)
      || lastNativeLayoutReport.appliedSpan < lastNativeLayoutReport.maxAllowedSpan - 8;
    if (viewportCaughtUp && canGrowMore) {
      const scrollNeed = vertical ? dockRow.scrollHeight : dockRow.scrollWidth;
      const deficit = Math.ceil(scrollNeed - actualViewport);
      if (deficit > 2) {
        dockSpanDeficitBoost = Math.min(160, dockSpanDeficitBoost + deficit + 8);
        dockSpanDeficitRetries++;
        changed = true;
      }
    }
  }
  return changed;
}
function scheduleSettledTightSpanVerify(delayMs = 280) {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  clearTimeout(settleVerifyTimer);
  settleVerifyTimer = setTimeout(() => {
    settleVerifyTimer = null;
    verifyDockTightSpan();
  }, delayMs);
}
let tightSpanSyncFrame = null;
function scheduleSyncDockTightSpan() {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  if (tightSpanSyncFrame !== null) return;
  tightSpanSyncFrame = requestAnimationFrame(() => {
    tightSpanSyncFrame = null;
    applyDockPreferences();
  });
}
function verifyDockTightSpan() {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  if (launcherOpenState || windowPopoverState || settingsPanel?.classList?.contains('is-open') || document.querySelector('dialog[open]')) return;
  if (reconcileViewportScaleAndOverflow()) {
    scheduleSyncDockTightSpan();
    return;
  }
  const metrics = measureRestingDockMetrics();
  if (!metrics) return;
  if ((window.__TAURI__ && metrics.totalSpan !== lastSentTightSpan) || metrics.moduleSpan !== lastSentModuleSpan) {
    scheduleSyncDockTightSpan();
  }
}
const PERSIST_COALESCE_MS = 32;
let persistCoalesceTimer = null;
let lastPersistCommitAt = 0;
let lastPersistCommitWallMs = 0;
let persistPending = false;
let continuousInputDepth = 0;
function commitPreferencesNow() {
  persistPending = false;
  if (persistCoalesceTimer) {
    clearTimeout(persistCoalesceTimer);
    persistCoalesceTimer = null;
  }
  lastPersistCommitAt = performance.now();
  lastPersistCommitWallMs = Date.now();
  if (typeof v035Ctrl !== 'undefined') void v035Ctrl?.syncProviderDemand?.();
  const nextJson = JSON.stringify(settings);
  if (savedState.get(SETTINGS_KEY) === nextJson) return true;
  return writeSharedState([[SETTINGS_KEY, nextJson]]);
}
function flushPendingPreferences() {
  if (!persistPending && !persistCoalesceTimer) return;
  commitPreferencesNow();
}
function persistPreferences({ immediate = false, coalesce = false } = {}) {
  const now = performance.now();
  const shouldCoalesce = !immediate && (coalesce || continuousInputDepth > 0);
  if (!shouldCoalesce || (!persistCoalesceTimer && (now - lastPersistCommitAt) >= PERSIST_COALESCE_MS)) {
    return commitPreferencesNow();
  }
  persistPending = true;
  if (!persistCoalesceTimer) {
    const wait = Math.max(12, Math.ceil(PERSIST_COALESCE_MS - (now - lastPersistCommitAt)));
    persistCoalesceTimer = setTimeout(() => {
      persistCoalesceTimer = null;
      if (persistPending) commitPreferencesNow();
    }, wait);
  }
  return true;
}
window.addEventListener('input', (event) => {
  const target = event?.target;
  if (target && target.tagName === 'INPUT' && (target.type === 'range' || target.type === 'color')) {
    continuousInputDepth++;
    queueMicrotask(() => { continuousInputDepth = Math.max(0, continuousInputDepth - 1); });
  }
}, true);
window.addEventListener('click', () => { continuousInputDepth = 0; }, true);
window.addEventListener('change', () => { continuousInputDepth = 0; }, true);
window.addEventListener('pointerup', flushPendingPreferences, { passive: true });
window.addEventListener('change', flushPendingPreferences);
window.addEventListener('beforeunload', flushPendingPreferences);
window.addEventListener('pagehide', flushPendingPreferences);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushPendingPreferences(); });
function hexHueDegrees(hex) {
  const m = String(hex || '#0A84FF').slice(1).match(/../g);
  if (!m) return 210;
  const [r, g, b] = m.map(v => parseInt(v, 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return 0;
  let h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : (max === g ? ((b - r) / d + 2) : ((r - g) / d + 4));
  return Math.round(h * 60);
}
let lastAppliedLayoutKey = '';
let launcherFullscreenActive = false;
let launcherOpenState = false;
function applyDockPreferences({ forceLayout = false, deferLayout = false } = {}) {
  const root = document.documentElement.style;
  const padX = Number.isFinite(Number(settings.dockPaddingX)) ? Number(settings.dockPaddingX) : 14;
  const padY = Number.isFinite(Number(settings.dockPaddingY)) ? Number(settings.dockPaddingY) : 12;
  const sidePad = computeDockSidePad();
  const isTauriDock = Boolean(window.__TAURI__ && !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow);
  const activeCollapsedH = collapsedHeight();
  const rowHeight = isTauriDock
    ? Math.max(settings.iconSize + padY * 2 + 8, activeCollapsedH - (hasDockBannerVisible() ? 44 : 6))
    : (activeCollapsedH - 24);
  const shelfTop = isTauriDock
    ? Math.max(4, rowHeight - settings.iconSize - padY * 2 - 4)
    : (activeCollapsedH - 116 - (settings.iconSize - 64) - (padY - 12) * 2);
  root.setProperty('--icon-size', `${settings.iconSize}px`);
  const trayIconSize = Math.max(24, Math.min(128, Number(settings.dockTrayIconSize) || 36));
  const effTrayIconSize = Math.min(trayIconSize, Number(settings.iconSize) || 64);
  root.setProperty('--tray-icon-size', `${trayIconSize}px`);
  root.setProperty('--tray-tile-size', `${effTrayIconSize}px`);
  document.documentElement.dataset.trayFullSize = (!isTrayTwoRowStackActive() && effTrayIconSize >= (Number(settings.iconSize) || 64) - 2) ? 'on' : 'off';
  root.setProperty('--icon-gap', `${settings.iconGap}px`);
  root.setProperty('--dock-pad-x', `${padX}px`);
  root.setProperty('--dock-pad-y', `${padY}px`);
  root.setProperty('--dock-side-pad', `${sidePad}px`);
  root.setProperty('--row-height', `${rowHeight}px`);
  root.setProperty('--shelf-top', `${shelfTop}px`);
  root.setProperty('--primary', settings.accentColor);
  root.setProperty('--accent', settings.accentColor);
  const rgb = settings.accentColor.slice(1).match(/../g).map(n => parseInt(n, 16) / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
  root.setProperty('--on-primary', rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722 > .179 ? '#111111' : '#ffffff');
  root.setProperty('--accent-hue-rot', `${(hexHueDegrees(settings.accentColor) - 38 + 360) % 360}deg`);
  if (typeof v035Ctrl !== 'undefined') {
    v035Ctrl?.applyAdaptiveWallpaperTint?.({
      enabled: settings.autoWallpaperAccent === true,
      accent: settings.accentColor,
    });
  }
  window.lumeDynamicIconsEnabled = settings.dynamicIcons !== false;
  const effHover = settings.hoverEffect || (settings.magnify ? 'magnify' : 'none');
  const useWave = effHover === 'magnify' || effHover === 'magnify-bounce';
  const useSpring = settings.hoverSpring === true || effHover === 'magnify-bounce';
  const hoverSpeedPct = Math.max(50, Math.min(180, Number(settings.hoverSpeed) || 100));
  const hoverLiftPx = Math.max(0, Math.min(22, Number(settings.hoverLift) || 0));
  document.documentElement.dataset.hoverEffect = effHover;
  document.documentElement.dataset.hoverSpring = useSpring ? 'on' : 'off';
  document.documentElement.dataset.attentionEffect = settings.attentionEffect || 'badge';
  root.setProperty('--hover-lift', `${hoverLiftPx}px`);
  root.setProperty('--hover-duration', `${Math.round((180 * 100) / hoverSpeedPct)}ms`);
  root.setProperty('--hover-ease', useSpring ? 'cubic-bezier(.34, 1.56, .64, 1)' : 'cubic-bezier(.16, 1, .3, 1)');
  document.body.classList.toggle('no-magnify', !useWave);
  document.documentElement.dataset.dockShape = settings.dockShape || 'pill';
  document.documentElement.dataset.separatorStyle = settings.separatorStyle || 'line';
  document.documentElement.dataset.iconShape = settings.iconShape || 'original';
  root.setProperty('--icon-corner-radius', `${Number.isFinite(Number(settings.iconCornerRadius)) ? settings.iconCornerRadius : 22}%`);
  const shadowPct = Number.isFinite(Number(settings.iconShadow)) ? Number(settings.iconShadow) : 24;
  root.setProperty('--icon-shadow-opacity', (shadowPct / 100).toFixed(2));
  root.setProperty('--icon-shadow-hover-opacity', (Math.min(100, shadowPct + 4) / 100).toFixed(2));
  const colorize = settings.iconColorize || 'none';
  document.documentElement.dataset.iconColorize = colorize;
  const sat = Number.isFinite(Number(settings.iconSaturation)) ? Number(settings.iconSaturation) : 100;
  const bri = Number.isFinite(Number(settings.iconBrightness)) ? Number(settings.iconBrightness) : 100;
  const filterParts = [];
  if (colorize === 'mono') filterParts.push('grayscale(1) contrast(1.06)');
  else if (colorize === 'accent') filterParts.push(`sepia(1) saturate(2.4) hue-rotate(${(hexHueDegrees(settings.accentColor) - 38 + 360) % 360}deg)`);
  else if (colorize === 'warm') filterParts.push('sepia(.55) saturate(1.25) hue-rotate(-10deg)');
  else if (colorize === 'cyber') filterParts.push('sepia(.45) saturate(2.1) hue-rotate(155deg) contrast(1.06)');
  if (sat !== 100) filterParts.push(`saturate(${(sat / 100).toFixed(2)})`);
  if (bri !== 100) filterParts.push(`brightness(${(bri / 100).toFixed(2)})`);
  root.setProperty('--icon-filter-extra', filterParts.length ? filterParts.join(' ') : 'none');
  document.documentElement.dataset.labelMode = settings.labelMode || 'hover';
  const lblBg = Number.isFinite(Number(settings.labelBgOpacity)) ? Number(settings.labelBgOpacity) : 92;
  document.documentElement.dataset.labelTransparent = lblBg === 0 ? 'on' : 'off';
  root.setProperty('--label-font-size', `${Number.isFinite(Number(settings.labelFontSize)) ? settings.labelFontSize : 12}px`);
  root.setProperty('--label-bg-opacity', (lblBg / 100).toFixed(2));
  if (settings.labelColor && settings.labelColor !== 'auto') root.setProperty('--label-color', settings.labelColor);
  else root.removeProperty('--label-color');
  document.documentElement.dataset.indicatorStyle = settings.indicatorStyle || 'dot';
  root.setProperty('--indicator-size', `${Number.isFinite(Number(settings.indicatorSize)) ? settings.indicatorSize : 4}px`);
  if (settings.indicatorColor && settings.indicatorColor !== 'accent') root.setProperty('--indicator-color', settings.indicatorColor);
  else root.removeProperty('--indicator-color');
  document.documentElement.dataset.glassTexture = settings.glassTexture || 'none';
  root.setProperty('--dock-grad-start', settings.dockGradStart || '#38BDF8');
  root.setProperty('--dock-grad-end', settings.dockGradEnd || '#A855F7');
  root.setProperty('--dock-grad-angle', `${Number.isFinite(settings.dockGradAngle) ? settings.dockGradAngle : 135}deg`);
  document.documentElement.dataset.topBar = settings.topBar ? 'on' : 'off';
  document.documentElement.dataset.topbarStyle = settings.topBarStyle === 'floating' ? 'floating' : 'classic';
  document.documentElement.dataset.topbarTransparent = settings.topBarTransparent === true ? 'on' : 'off';
  const tbNotifBtn = document.querySelector('#tbNotifBtn');
  if (tbNotifBtn) tbNotifBtn.hidden = settings.glassNotifications !== true;
  const startMenuNotifBtn = document.querySelector('#startMenuNotifBtn');
  if (startMenuNotifBtn) startMenuNotifBtn.hidden = settings.glassNotifications !== true;
  const clockRadius = Number.isFinite(Number(settings.dockClockRadius)) ? settings.dockClockRadius : 15;
  const clockWidth = Number.isFinite(Number(settings.dockClockWidth)) ? settings.dockClockWidth : 84;
  const clockHeight = Number.isFinite(Number(settings.dockClockHeight)) ? settings.dockClockHeight : 60;
  const clockFont = Number.isFinite(Number(settings.dockClockFontSize)) ? settings.dockClockFontSize : 20;
  const clockOpacity = Number.isFinite(Number(settings.dockClockOpacity)) ? settings.dockClockOpacity : 42;
  const clockGap = Number.isFinite(Number(settings.dockClockGap)) ? settings.dockClockGap : 12;
  const clockOffsetY = Number.isFinite(Number(settings.dockClockOffsetY)) ? settings.dockClockOffsetY : 0;
  root.setProperty('--clock-radius', `${clockRadius}px`);
  root.setProperty('--clock-width', `${clockWidth}px`);
  root.setProperty('--clock-height', `${clockHeight}px`);
  root.setProperty('--clock-font-size', `${clockFont}px`);
  root.setProperty('--clock-opacity', (clockOpacity / 100).toFixed(2));
  root.setProperty('--clock-gap', `${clockGap}px`);
  root.setProperty('--clock-offset-y', `${clockOffsetY}px`);
  const clockFontPreset = settings.dockClockFont || 'system';
  document.documentElement.dataset.clockFont = clockFontPreset;
  if (clockFontPreset === 'custom' && settings.dockClockCustomFont) {
    root.setProperty('--clock-custom-font', `"${settings.dockClockCustomFont}"`);
  } else {
    root.removeProperty('--clock-custom-font');
  }
  document.documentElement.dataset.audioReactiveDock = settings.audioReactiveDock === true ? 'on' : 'off';
  document.documentElement.dataset.presentationMode = settings.presentationMode === true ? 'on' : 'off';
  const tbPresentBtn = document.querySelector('#tbPresentBtn');
  if (tbPresentBtn) {
    tbPresentBtn.setAttribute('aria-pressed', String(settings.presentationMode === true));
    tbPresentBtn.title = settings.presentationMode === true
      ? '演示护盾已开启（点击恢复未读角标、便签与歌词）'
      : '纯净录屏 / 演示护盾模式（一键隐藏未读角标、私密待办、桌面歌词与剪贴板）';
  }
  root.setProperty('--flyrics-size', `${Number.isFinite(Number(settings.floatingLyricsSize)) ? settings.floatingLyricsSize : 18}px`);
  root.setProperty('--flyrics-opacity', ((Number.isFinite(Number(settings.floatingLyricsOpacity)) ? settings.floatingLyricsOpacity : 88) / 100).toFixed(2));
  root.setProperty('--subdock-icon-size', `${Number.isFinite(Number(settings.subDockIconSize)) ? settings.subDockIconSize : 48}px`);
  document.documentElement.dataset.clockTransparent = clockOpacity === 0 ? 'on' : 'off';
  if (typeof syncAudioMeterTimer === 'function') syncAudioMeterTimer();
  if (typeof renderFloatingLyrics === 'function') renderFloatingLyrics();
  if (typeof renderDesktopWidgets === 'function') renderDesktopWidgets();
  if (typeof groupPopoverState !== 'undefined' && groupPopoverState && typeof applyGroupPopoverMode === 'function') {
    applyGroupPopoverMode(groupPopoverState.groupId);
  }
  const isFloatRight = Boolean(settings.showDockClock && settings.dockClockPosition === 'float-right');
  const isFloatLeft = Boolean(settings.showDockClock && settings.dockClockPosition === 'float-left');
  if (dockShell) {
    dockShell.classList.toggle('has-float-clock-right', isFloatRight);
    dockShell.classList.toggle('has-float-clock-left', isFloatLeft);
    if (!isFloatRight && !isFloatLeft) dockShell.classList.remove('is-crowded-float');
  }
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow) document.body.dataset.dockPosition = settings.dockPosition;
  if (typeof dockMotion !== 'undefined') {
    if (typeof dockMotion.setMotionOptions === 'function') {
      dockMotion.setMotionOptions({
        maxScale: settings.magnifyScale / 100,
        rangePct: settings.magnifyRange,
        speedPct: hoverSpeedPct,
        liftPx: hoverLiftPx,
        spring: useSpring,
        curve: settings.magnifyCurve || 'gaussian',
      });
    } else {
      dockMotion.setMaxScale?.(settings.magnifyScale / 100);
    }
  }
  const fsPart = isSettingsWindow ? 'keep' : (launcherFullscreenActive ? '1' : '0');
  const alignVal = settings.dockAlign || 'center';
  const oxVal = Number(settings.dockOffsetX) || 0;
  const oyVal = Number(settings.dockOffsetY) || 0;
  const zOrderVal = settings.dockZOrder || 'topmost';
  const isDockSurface = !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow;
  const autoExpandVal = settings.autoExpandDock !== false;
  const restingMetrics = (isDockSurface && !deferLayout) ? measureRestingDockMetrics() : null;
  const measuredSpan = isDockSurface ? (restingMetrics?.totalSpan ?? null) : null;
  const measuredModuleSpan = isDockSurface ? (restingMetrics?.moduleSpan ?? null) : null;
  const tightThick = isTauriDock ? Math.max(84, Math.min(280, Math.ceil(activeCollapsedH * effectiveViewportScale))) : null;
  const scaledSidePad = isTauriDock ? Math.max(8, Math.min(120, Math.ceil(sidePad * effectiveViewportScale))) : null;
  const layoutKey = `${settings.iconSize}|${settings.dockWidth}|${autoExpandVal ? '1' : '0'}|${settings.dockBottomGap}|${settings.dockPosition}|${alignVal}|${oxVal}|${oyVal}|${zOrderVal}|${settings.launcherWidth}|${fsPart}|${launcherOpenState ? '1' : '0'}|${measuredSpan ?? ''}|${measuredModuleSpan ?? ''}|${tightThick ?? ''}|${scaledSidePad ?? ''}`;
  if (isSettingsWindow && lastAppliedLayoutKey === '' && forceLayout) {
    lastAppliedLayoutKey = layoutKey;
  } else if (!deferLayout && !isSettingsWindow && !isMirrorDock && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && (forceLayout || layoutKey !== lastAppliedLayoutKey)) {
    lastAppliedLayoutKey = layoutKey;
    const payload = {
      iconSize: settings.iconSize,
      dockWidth: settings.dockWidth,
      autoExpandDock: autoExpandVal,
      bottomGap: settings.dockBottomGap,
      position: settings.dockPosition,
      align: alignVal,
      offsetX: oxVal,
      offsetY: oyVal,
      zOrder: zOrderVal,
      launcherWidth: settings.launcherWidth,
      launcherOpen: launcherOpenState,
    };
    payload.launcherFullscreen = launcherFullscreenActive;
    if (measuredModuleSpan !== null) {
      payload.dockModuleSpan = measuredModuleSpan;
      lastSentModuleSpan = measuredModuleSpan;
    }
    if (measuredSpan) {
      payload.dockContentSpan = measuredSpan;
      if (isTauriDock) lastSentTightSpan = measuredSpan;
    }
    if (isTauriDock) {
      if (tightThick) payload.dockContentThickness = tightThick;
      if (scaledSidePad) payload.dockSidePad = scaledSidePad;
    }
    const reqVertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
    const reqSeq = ++layoutRequestSeq;
    lastLayoutDispatchedAt = performance.now();
    Promise.resolve(window.dockAPI?.setLayout?.(payload)).then((res) => {
      if (!isTauriDock || reqSeq !== layoutRequestSeq || !res || typeof res !== 'object') return;
      if (Number.isFinite(res.appliedSpan)) {
        lastNativeLayoutReport = {
          seq: reqSeq,
          vertical: reqVertical,
          appliedSpan: Number(res.appliedSpan),
          appliedThickness: Number.isFinite(res.appliedThickness) ? Number(res.appliedThickness) : null,
          maxAllowedSpan: Number.isFinite(res.maxAllowedSpan) ? Number(res.maxAllowedSpan) : null,
          scaleFactor: Number.isFinite(res.scaleFactor) ? Number(res.scaleFactor) : null,
        };
        scheduleSettledTightSpanVerify(280);
      }
    }).catch(() => {});
  }
  if (typeof dockMotion !== 'undefined' && typeof dockMotion.syncOverflow === 'function') {
    dockMotion.syncOverflow();
  }
  if (typeof positionFloatClock === 'function' && !isSettingsWindow) {
    positionFloatClock();
    if (floatClockFrame === null) {
      floatClockFrame = requestAnimationFrame(() => {
        floatClockFrame = null;
        positionFloatClock();
      });
    }
  }
  if (typeof updateMiniDockPreview === 'function') updateMiniDockPreview();
  scheduleReportHitRects();
}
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
const PRESET_KEYS = ['theme', 'glassStyle', 'glassTexture', 'hideDockBackground', 'iconReflection', 'accentColor', 'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow'];
const PRESET_EXTRAS = { dockShape: 'pill', dockBorderWidth: 1, dockBorderColor: 'auto', iconColorize: 'none', separatorStyle: 'line', indicatorStyle: 'dot' };
function syncPresetButtons() {
  document.querySelectorAll('[data-preset]').forEach(button => {
    const preset = APPEARANCE_PRESETS[button.dataset.preset];
    const active = Boolean(preset)
      && PRESET_KEYS.every(key => settings[key] === preset[key])
      && Object.entries(PRESET_EXTRAS).every(([k, defVal]) => (settings[k] ?? defVal) === (preset[k] ?? defVal));
    button.setAttribute('aria-pressed', String(active));
  });
}
function applyAppearancePreset(id, { silent = false, skipPersist = false } = {}) {
  const preset = APPEARANCE_PRESETS[id];
  if (!preset) return false;
  if (!silent && !skipPersist && typeof recordTimeMachineAuto === 'function') recordTimeMachineAuto(`切换「${preset.label}」前`);
  for (const key of PRESET_KEYS) settings[key] = preset[key];
  for (const [key, defVal] of Object.entries(PRESET_EXTRAS)) settings[key] = preset[key] !== undefined ? preset[key] : defVal;
  if (id === 'floating-reflection' && settings.clickEffect === 'off') settings.clickEffect = 'ripple';
  if (themeSelect) themeSelect.value = settings.theme;
  for (const [controlId, outputId, unit] of glassControls) {
    const ctrl = document.querySelector(`#${controlId}`);
    const out = document.querySelector(`#${outputId}`);
    if (ctrl) ctrl.value = settings[controlId];
    if (out) out.textContent = `${settings[controlId]}${unit}`;
  }
  applyTheme();
  applyGlassSettings();
  applyDockPreferences();
  syncPreferenceControls();
  if (!skipPersist) persistPreferences();
  if (!silent) showToast(`已应用外观预设：${preset.label}`);
  return true;
}

const SAVED_THEME_VISUAL_KEYS = [
  'theme', 'glassStyle', 'glassTexture', 'dockGradStart', 'dockGradEnd', 'dockGradAngle',
  'dockShape', 'dockBorderWidth', 'dockBorderColor', 'dockPaddingX', 'dockPaddingY', 'separatorStyle',
  'hideDockBackground', 'iconReflection', 'reflectionOpacity', 'reflectionHeight', 'reflectionGap',
  'accentColor', 'glassRadius', 'glassOpacity', 'glassBlur', 'glassHighlight', 'glassShadow',
  'iconSize', 'iconGap', 'iconShape', 'iconCornerRadius', 'iconShadow', 'iconColorize', 'iconSaturation', 'iconBrightness',
  'labelMode', 'labelFontSize', 'labelColor', 'labelBgOpacity', 'indicatorStyle', 'indicatorColor', 'indicatorSize',
  'hoverEffect', 'clickEffect',
];

function extractVisualSnapshot(source = settings) {
  const out = {};
  for (const key of SAVED_THEME_VISUAL_KEYS) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
}

function updateMiniDockPreview(overridePatch = null, overrideLabel = '') {
  const miniDock = document.querySelector('#settingsMiniDock');
  const summaryEl = document.querySelector('#miniPreviewSummary');
  const hintEl = document.querySelector('#miniPreviewCompareHint');
  if (!miniDock) return;
  const s = overridePatch ? { ...settings, ...overridePatch } : settings;
  const isLight = s.theme === 'light' || (s.theme === 'system' && Boolean(systemTheme?.matches));
  const floating = Boolean(s.hideDockBackground);
  const shape = s.dockShape || 'pill';
  miniDock.classList.toggle('is-floating', floating);
  miniDock.classList.toggle('is-islands', !floating && shape === 'islands');
  miniDock.classList.toggle('is-bar', !floating && shape === 'bar');
  miniDock.classList.toggle('is-shelf3d', !floating && shape === 'shelf-3d');
  miniDock.classList.toggle('has-reflection', Boolean(s.iconReflection));
  miniDock.dataset.sep = s.separatorStyle || 'line';
  miniDock.dataset.ind = s.indicatorStyle || 'dot';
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
  miniDock.style.setProperty('--mini-radius', `${radius}px`);
  miniDock.style.setProperty('--mini-border-w', `${bw}px`);
  miniDock.style.setProperty('--mini-border-c', bc);
  miniDock.style.setProperty('--mini-bg', miniBg);
  miniDock.style.setProperty('--mini-icon-r', iconR);
  miniDock.style.setProperty('--mini-icon-filter', filterParts.length ? filterParts.join(' ') : 'none');
  miniDock.style.setProperty('--mini-ind-color', s.indicatorColor && s.indicatorColor !== 'accent' ? s.indicatorColor : (s.accentColor || '#0A84FF'));
  const isEn = activeLocale() === 'en-US';
  if (summaryEl) {
    if (overrideLabel) {
      summaryEl.textContent = isEn ? `Preview: ${overrideLabel}` : `对比预览：${overrideLabel}`;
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
      summaryEl.textContent = parts.join(' · ');
    }
  }
  if (hintEl) {
    hintEl.textContent = overrideLabel
      ? (isEn ? 'Move pointer away to restore' : '移开鼠标恢复当前方案')
      : (isEn ? 'Hover any preset below to compare live' : '悬停下方预设即可瞬时对比');
  }
}

function persistSavedThemes() {
  writeSharedState([[SAVED_THEMES_KEY, JSON.stringify(savedThemes)]]);
}

function applySavedThemeEntry(entry, { silent = false, skipPersist = false } = {}) {
  if (!entry?.settings) return false;
  const clean = normalizeSettings({ ...settings, ...entry.settings });
  for (const key of SAVED_THEME_VISUAL_KEYS) {
    if (entry.settings[key] !== undefined) settings[key] = clean[key];
  }
  if (themeSelect) themeSelect.value = settings.theme;
  for (const [controlId, outputId, unit] of glassControls) {
    const inp = document.querySelector(`#${controlId}`);
    const out = document.querySelector(`#${outputId}`);
    if (inp) inp.value = settings[controlId];
    if (out) out.textContent = `${settings[controlId]}${unit}`;
  }
  applyTheme();
  applyGlassSettings();
  applyDockPreferences();
  syncPreferenceControls();
  if (!skipPersist) persistPreferences();
  if (!silent) showToast(`已应用收藏主题：${entry.name}`);
  return true;
}

function populateDayNightThemeSelects() {
  const selects = [document.querySelector('#dayThemeIdSelect'), document.querySelector('#nightThemeIdSelect')].filter(Boolean);
  if (!selects.length) return;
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
          savedThemes = savedThemes.map(t => t.id === entry.id ? { ...t, name: nextName, updatedAt: Date.now() } : t);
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
      const code = window.lumeThemeShare?.encodeThemeCode?.(entry.settings);
      if (!code) { showToast('主题码生成失败'); return; }
      try {
        if (window.dockAPI?.writeClipboard) await window.dockAPI.writeClipboard(code);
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
      savedThemes = savedThemes.filter(t => t.id !== entry.id);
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
  savedThemes = [entry, ...savedThemes].slice(0, 16);
  persistSavedThemes();
  renderSavedThemes();
  populateDayNightThemeSelects();
  showToast(`已收藏为「${entry.name}」，点击 ✎ 可自定义名称`);
  return entry;
}

let dayNightTimer = null;
let lastAppliedDayNightKey = '';

function isDaytimeNow() {
  if (settings.dayNightMode === 'schedule') {
    const h = new Date().getHours();
    const ds = Number.isFinite(Number(settings.dayStartHour)) ? Number(settings.dayStartHour) : 7;
    const ns = Number.isFinite(Number(settings.nightStartHour)) ? Number(settings.nightStartHour) : 19;
    return ds < ns ? (h >= ds && h < ns) : (h >= ds || h < ns);
  }
  return Boolean(systemTheme?.matches);
}

function applyThemeById(themeId, { silent = true, skipPersist = false } = {}) {
  if (!themeId) return false;
  if (themeId.startsWith('saved:')) {
    const target = savedThemes.find(t => t.id === themeId.slice(6));
    return target ? applySavedThemeEntry(target, { silent, skipPersist }) : false;
  }
  return applyAppearancePreset(themeId, { silent, skipPersist });
}

function evaluateDayNightTheme({ force = false, persist = true } = {}) {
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

function syncDayNightTimer() {
  clearInterval(dayNightTimer);
  dayNightTimer = null;
  if (!settings.autoDayNightTheme || isTopBarWindow || isMirrorDock) return;
  if (settings.dayNightMode === 'schedule') {
    dayNightTimer = setInterval(() => {
      if (settings.autoDayNightTheme && settings.dayNightMode === 'schedule') {
        evaluateDayNightTheme({ force: false, persist: !isSettingsWindow });
      }
    }, 60_000);
  }
}
function renderDisplayOptions(displays = knownDisplays) {
  if (!displayModeSelect) return;
  const list = Array.isArray(displays) ? displays : [];
  displayModeSelect.replaceChildren();
  const baseOptions = [
    { value: 'primary', label: tr('display.primary') },
    { value: 'cursor', label: tr('display.cursor') },
    { value: 'all', label: tr('display.all') },
    ...list.map(display => ({ value: display.key, label: display.label })),
  ];
  if (settings.displayMode.startsWith('id:') && !baseOptions.some(opt => opt.value === settings.displayMode)) {
    baseOptions.push({ value: settings.displayMode, label: '已断开的显示器（当前回退主屏）' });
  }
  for (const opt of baseOptions) {
    const node = document.createElement('option');
    node.value = opt.value;
    node.textContent = opt.label;
    displayModeSelect.appendChild(node);
  }
  displayModeSelect.value = settings.displayMode;
}
function syncDisplaySelect() {
  if (!displayModeSelect) return;
  const hasOption = [...displayModeSelect.options].some(opt => opt.value === settings.displayMode);
  if (!hasOption) renderDisplayOptions();
  else displayModeSelect.value = settings.displayMode;
}
async function loadDisplays() {
  if (!displayModeSelect) return;
  if (!window.dockAPI?.getDisplays) { renderDisplayOptions([]); return; }
  try {
    const snapshot = await window.dockAPI.getDisplays();
    knownDisplays = Array.isArray(snapshot?.displays) ? snapshot.displays : [];
    renderDisplayOptions();
  } catch { renderDisplayOptions(); }
}
function updateLauncherGridSummary() {
  const summaryEl = document.querySelector('#launcherGridSummary');
  if (!summaryEl || !window.launcherGrid?.computeAspectGrid) return;
  const isEn = (window.lumeI18n?.getLocale?.() || window.lumeI18n?.getCurrentLang?.()) === 'en-US';
  if (settings.launcherDensity === 'list') {
    summaryEl.textContent = isEn
      ? 'Multi-column scrollable list (auto-fills display width)'
      : '多列列表视图（自适应满屏滚动，无需翻页）';
    return;
  }
  const sw = window.screen?.width || 1920;
  const sh = window.screen?.height || 1080;
  const preview = window.launcherGrid.computeAspectGrid({
    gridWidth: Math.max(480, sw - 96),
    gridHeight: Math.max(360, sh - 220),
    screenWidth: sw,
    screenHeight: sh,
    gridMode: settings.launcherGridMode,
    cols: settings.launcherGridCols,
    rows: settings.launcherGridRows,
    iconScale: settings.launcherIconScale,
    density: settings.launcherDensity,
  });
  summaryEl.textContent = isEn
    ? `Screen ${preview.aspectLabel} · ${preview.cols}×${preview.rows} grid (${preview.pageSize}/page) · Icon ${preview.scalePct}%`
    : `当前屏幕 ${preview.aspectLabel} · ${settings.launcherGridMode === 'auto' ? '自动' : '自定义'} ${preview.cols}×${preview.rows} 网格（每页 ${preview.pageSize} 个）`;
}
function syncPreferenceControls() {
  if (settingsPanel?.dataset?.pruned === '1') return;
  for (const [id, unit] of [['iconSize', 'px'], ['dockTrayIconSize', 'px'], ['iconGap', 'px'], ['iconCornerRadius', '%'], ['iconShadow', '%'], ['iconSaturation', '%'], ['iconBrightness', '%'], ['reflectionOpacity', '%'], ['reflectionHeight', '%'], ['reflectionGap', 'px'], ['labelFontSize', 'px'], ['labelBgOpacity', '%'], ['indicatorSize', 'px'], ['dockBorderWidth', 'px'], ['dockPaddingX', 'px'], ['dockPaddingY', 'px'], ['dockBgImageOpacity', '%'], ['dockWidth', '%'], ['dockBottomGap', 'px'], ['dockOffsetX', 'px'], ['dockOffsetY', 'px'], ['magnifyRange', '%'], ['hoverSpeed', '%'], ['hoverLift', 'px'], ['dockClockRadius', 'px'], ['dockClockWidth', 'px'], ['dockClockHeight', 'px'], ['dockClockFontSize', 'px'], ['dockClockOpacity', '%'], ['dockClockGap', 'px'], ['dockClockOffsetY', 'px'], ['floatingLyricsSize', 'px'], ['floatingLyricsOpacity', '%'], ['desktopWidgetScale', '%'], ['desktopWidgetOpacity', '%'], ['snapZonesRatio', '%'], ['launcherWidth', '%'], ['launcherHeight', 'px'], ['launcherOpacity', '%'], ['launcherBlur', 'px'], ['launcherIconScale', '%'], ['launcherGridCols', '列'], ['launcherGridRows', '行']]) {
    const input = document.querySelector(`#${id}`);
    const out = document.querySelector(`#${id}Value`);
    if (input) input.value = settings[id];
    if (out) out.textContent = `${settings[id]}${unit}`;
  }
  const setVal = (sel, val) => { const el = document.querySelector(sel); if (el) el.value = val; };
  setVal('#dockShapeSelect', settings.dockShape || 'pill');
  setVal('#separatorStyleSelect', settings.separatorStyle || 'line');
  setVal('#dockBgImageFitSelect', settings.dockBgImageFit || 'cover');
  const hasBgImg = Boolean(settings.dockBgImage);
  const bgImgOpts = document.querySelector('#dockBgImageOptions');
  const bgImgClr = document.querySelector('#dockBgImageClearBtn');
  const bgImgHint = document.querySelector('#dockBgImageHint');
  if (bgImgOpts) bgImgOpts.hidden = !hasBgImg;
  if (bgImgClr) bgImgClr.hidden = !hasBgImg;
  if (bgImgHint) bgImgHint.textContent = hasBgImg ? '已加载自定义底座背景图（实时生效，点击清除可恢复玻璃底）' : '上传本地 PNG / JPG / WebP 皮肤贴图（自动压缩本地保存）';
  const syncColorMode = (val, modeSel, pickerSel, kws, fallbackHex) => {
    const modeEl = document.querySelector(modeSel);
    const pickerEl = document.querySelector(pickerSel);
    const isKw = kws.includes(String(val || '').toLowerCase());
    if (modeEl) modeEl.value = isKw ? String(val).toLowerCase() : 'custom';
    if (pickerEl) {
      pickerEl.hidden = isKw;
      if (!isKw && /^#[a-f\d]{6}$/i.test(String(val))) pickerEl.value = String(val);
      else if (isKw && !pickerEl.value) pickerEl.value = fallbackHex;
    }
  };
  syncColorMode(settings.dockBorderColor || 'auto', '#dockBorderColorMode', '#dockBorderColorPicker', ['auto', 'accent'], '#38bdf8');
  syncColorMode(settings.labelColor || 'auto', '#labelColorMode', '#labelColorPicker', ['auto'], '#ffffff');
  syncColorMode(settings.indicatorColor || 'accent', '#indicatorColorMode', '#indicatorColorPicker', ['accent'], '#38bdf8');
  const iconCornerRow = document.querySelector('#iconCornerRadiusRow');
  if (iconCornerRow) iconCornerRow.hidden = settings.iconShape !== 'custom';
  setVal('#iconColorizeSelect', settings.iconColorize || 'none');
  setVal('#labelModeSelect', settings.labelMode || 'hover');
  setVal('#indicatorStyleSelect', settings.indicatorStyle || 'dot');
  setVal('#magnifyCurveSelect', settings.magnifyCurve || 'gaussian');
  setVal('#attentionEffectSelect', settings.attentionEffect || 'badge');
  setVal('#hoverSoundSelect', settings.hoverSound || 'off');
  setVal('#dockAlignSelect', settings.dockAlign || 'center');
  setVal('#dockZOrderSelect', settings.dockZOrder || 'topmost');
  const syncCustomAudioUi = (kind, soundVal, dataVal) => {
    const row = document.querySelector(`#custom${kind}SoundRow`);
    const hint = document.querySelector(`#custom${kind}SoundHint`);
    const testBtn = document.querySelector(`#custom${kind}SoundTestBtn`);
    const clrBtn = document.querySelector(`#custom${kind}SoundClearBtn`);
    const hasData = Boolean(dataVal);
    if (row) row.hidden = soundVal !== 'custom';
    if (testBtn) testBtn.hidden = !hasData;
    if (clrBtn) clrBtn.hidden = !hasData;
    if (hint) hint.textContent = hasData ? `已导入自定义音频（约 ${Math.max(1, Math.round(dataVal.length * 0.75 / 1024))} KB）` : '未导入音频（支持 .wav / .mp3 / .ogg，≤256KB）';
  };
  syncCustomAudioUi('Click', settings.clickSound, settings.customClickSoundData);
  syncCustomAudioUi('Hover', settings.hoverSound, settings.customHoverSoundData);
  const launcherModeSelect = document.querySelector('#launcherModeSelect');
  const launcherDensitySelect = document.querySelector('#launcherDensitySelect');
  const launcherGridModeSelect = document.querySelector('#launcherGridModeSelect');
  const customGridRows = document.querySelector('#launcherCustomGridRows');
  const panelSizeRows = document.querySelector('#launcherPanelSizeRows');
  if (launcherModeSelect) launcherModeSelect.value = settings.launcherMode || 'panel';
  if (launcherDensitySelect) launcherDensitySelect.value = settings.launcherDensity || 'standard';
  if (launcherGridModeSelect) launcherGridModeSelect.value = settings.launcherGridMode || 'auto';
  if (customGridRows) customGridRows.hidden = settings.launcherGridMode !== 'custom' || settings.launcherDensity === 'list';
  if (panelSizeRows) panelSizeRows.classList.toggle('is-dimmed', settings.launcherMode === 'fullscreen');
  updateLauncherGridSummary();
  const magInput = document.querySelector('#magnifyScale');
  const magOut = document.querySelector('#magnifyScaleValue');
  if (magInput) magInput.value = settings.magnifyScale;
  if (magOut) magOut.textContent = `${(settings.magnifyScale / 100).toFixed(2)}×`;
  document.querySelector('#accentColor').value = settings.accentColor;
  document.querySelectorAll('[data-accent]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.accent === settings.accentColor)));
  for (const key of ['autoExpandDock', 'dodgeWindow', 'showSettingsInDock', 'runningIndicators', 'notificationBadges', 'showRunningApps', 'showRemovableDrives', 'windowFocusOnClick', 'hideOnFullscreen', 'mediaBar', 'showSystemMonitor', 'showWeather', 'dockWidgetCpu', 'dockWidgetRam', 'dockWidgetNet', 'dockWidgetWeather', 'dockWidgetBattery', 'dockWidgetVolume', 'dockWidgetDisk', 'dockWidgetClock', 'autoDayNightTheme', 'autoWallpaperAccent', 'liveWindowPreview', 'groupHoverOpen', 'trashCollectedShortcuts', 'hideDockBackground', 'iconHoverBg', 'iconReflection', 'hoverSpring', 'topBar', 'topBarTransparent', 'topBarAllDisplays', 'glassNotifications', 'glassStartMenu', 'glassAltTab', 'windhawkStartMenuSync', 'windhawkNotifCenterSync', 'dynamicIsland', 'screenshotFlyin', 'downloadFlyin', 'otpCapture', 'dropNotch', 'audioReactiveIsland', 'audioReactiveDock', 'presentationMode', 'presentationHideDesktopIcons', 'desktopDblClickToggleIcons', 'floatingLyrics', 'onlineLyricsEnabled', 'showDropShelf', 'desktopWidgets', 'desktopWidgetClock', 'desktopWidgetNotes', 'desktopWidgetPerf', 'desktopWidgetWeather', 'desktopWidgetCalendar', 'desktopWidgetMedia', 'desktopWidgetPomo', 'desktopWidgetsLocked', 'dynamicIcons', 'wheelSwitchDesktop', 'clipboardHistory', 'winSnapHotkeys', 'snapZonesEnabled', 'autoProfileSwitch']) {
    const el = document.querySelector(`#${key}Toggle`);
    if (el) el.checked = settings[key];
  }
  setVal('#windhawkGlassPresetSelect', settings.windhawkGlassPreset || 'follow-dock');
  if (typeof syncUpdateMirrorControls === 'function') syncUpdateMirrorControls();
  if (typeof refreshWindhawkPreview === 'function') refreshWindhawkPreview();
  const glassNotifActionsRow = document.querySelector('#glassNotifActionsRow');
  if (glassNotifActionsRow) glassNotifActionsRow.hidden = settings.glassNotifications !== true;
  const glassStartActionsRow = document.querySelector('#glassStartActionsRow');
  if (glassStartActionsRow) glassStartActionsRow.hidden = settings.glassStartMenu !== true;
  const glassAltTabActionsRow = document.querySelector('#glassAltTabActionsRow');
  if (glassAltTabActionsRow) glassAltTabActionsRow.hidden = settings.glassAltTab !== true;
  const transparentTaskbarToggle = document.querySelector('#transparentTaskbarToggle');
  if (transparentTaskbarToggle) transparentTaskbarToggle.checked = settings.taskbarAppearance === 'clear';
  const dockWidthRow = document.querySelector('#dockWidthRow');
  if (dockWidthRow) dockWidthRow.classList.toggle('is-dimmed', settings.autoExpandDock !== false);
  setVal('#desktopWidgetSkinSelect', settings.desktopWidgetSkin || 'glass');
  const lrcDirHint = document.querySelector('#localLyricsDirHint');
  const lrcDirClr = document.querySelector('#clearLyricsDirBtn');
  if (lrcDirHint) lrcDirHint.textContent = settings.localLyricsDir ? settings.localLyricsDir : (activeLocale() === 'en-US' ? 'Not set (checks local .lrc files offline first)' : '未选择（优先离线匹配同名 .lrc 歌词文件）');
  if (lrcDirClr) lrcDirClr.hidden = !settings.localLyricsDir;
  const snapZonesToggle = document.querySelector('#snapZonesToggle');
  if (snapZonesToggle) snapZonesToggle.checked = settings.snapZonesEnabled === true;
  const snapZonesLayoutRow = document.querySelector('#snapZonesLayoutRow');
  if (snapZonesLayoutRow) snapZonesLayoutRow.hidden = !settings.snapZonesEnabled;
  const snapZonesRatioRow = document.querySelector('#snapZonesRatioRow');
  const ratioLayout = settings.snapZonesLayout === 'code-browse' || settings.snapZonesLayout === 'stack-2';
  if (snapZonesRatioRow) snapZonesRatioRow.hidden = !settings.snapZonesEnabled || !ratioLayout;
  setVal('#snapZonesLayoutSelect', settings.snapZonesLayout || 'code-browse');
  const flyricsCfg = document.querySelector('#floatingLyricsConfig');
  if (flyricsCfg) flyricsCfg.hidden = !settings.floatingLyrics;
  const dwCfg = document.querySelector('#desktopWidgetsConfig');
  if (dwCfg) dwCfg.hidden = !settings.desktopWidgets;
  const islandSubCfg = document.querySelector('#dynamicIslandSubConfig');
  if (islandSubCfg) islandSubCfg.hidden = settings.dynamicIsland === false;
  const topBarStyleRow = document.querySelector('#topBarStyleRow');
  if (topBarStyleRow) topBarStyleRow.hidden = !settings.topBar;
  const topBarTransparentRow = document.querySelector('#topBarTransparentRow');
  if (topBarTransparentRow) topBarTransparentRow.hidden = !settings.topBar;
  const topBarAllRow = document.querySelector('#topBarAllDisplaysRow');
  if (topBarAllRow) topBarAllRow.hidden = !settings.topBar;
  const livePreviewRow = document.querySelector('#liveWindowPreviewRow');
  if (livePreviewRow) livePreviewRow.hidden = windowPreviewMode() === 'off';
  const waveControls = document.querySelector('#waveMotionControls');
  const effHoverNow = settings.hoverEffect || (settings.magnify ? 'magnify' : 'none');
  if (waveControls) waveControls.hidden = effHoverNow !== 'magnify' && effHoverNow !== 'magnify-bounce';
  const hoverFineControls = document.querySelector('#hoverFineControls');
  if (hoverFineControls) hoverFineControls.hidden = effHoverNow === 'none';
  const labelSubControls = document.querySelector('#labelSubControls');
  if (labelSubControls) labelSubControls.hidden = settings.labelMode === 'off';
  const indicatorSubControls = document.querySelector('#indicatorSubControls');
  if (indicatorSubControls) indicatorSubControls.hidden = !settings.runningIndicators;
  const attentionSubRow = document.querySelector('#attentionEffectRow');
  if (attentionSubRow) attentionSubRow.hidden = !settings.notificationBadges;
  setVal('#topBarStyleSelect', settings.topBarStyle === 'floating' ? 'floating' : 'classic');
  if (typeof renderTimeMachineList === 'function') renderTimeMachineList();
  const restorePackBtn = document.querySelector('#restoreIconPackBtn');
  if (restorePackBtn) {
    let hasBackup = false;
    try { hasBackup = Boolean(localStorage.getItem(ICON_PACK_BACKUP_KEY)); } catch {}
    restorePackBtn.hidden = !hasBackup;
  }
  const dayNightConfig = document.querySelector('#dayNightThemeConfig');
  const dayNightHours = document.querySelector('#dayNightHoursRow');
  if (dayNightConfig) dayNightConfig.hidden = !settings.autoDayNightTheme;
  if (dayNightHours) dayNightHours.hidden = settings.dayNightMode !== 'schedule';
  setVal('#dayNightModeSelect', settings.dayNightMode || 'system');
  setVal('#dayStartHourSelect', String(settings.dayStartHour ?? 7));
  setVal('#nightStartHourSelect', String(settings.nightStartHour ?? 19));
  populateDayNightThemeSelects();
  renderSavedThemes();
  updateMiniDockPreview();
  const dockWidgetStyleSelect = document.querySelector('#dockWidgetStyleSelect');
  if (dockWidgetStyleSelect) dockWidgetStyleSelect.value = settings.dockWidgetStyle || 'ring';
  const groupExpandModeSelect = document.querySelector('#groupExpandModeSelect');
  if (groupExpandModeSelect) groupExpandModeSelect.value = settings.groupExpandMode || 'grid';
  const subDockSizeInput = document.querySelector('#subDockIconSize');
  const subDockSizeOut = document.querySelector('#subDockIconSizeValue');
  const subDockSizeRow = document.querySelector('#subDockIconSizeRow');
  if (subDockSizeInput) subDockSizeInput.value = settings.subDockIconSize || 48;
  if (subDockSizeOut) subDockSizeOut.textContent = `${settings.subDockIconSize || 48}px`;
  if (subDockSizeRow) subDockSizeRow.hidden = settings.groupExpandMode !== 'subdock';
  const dockTrayModeSelect = document.querySelector('#dockTrayModeSelect');
  const currentTrayMode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
  if (dockTrayModeSelect) dockTrayModeSelect.value = currentTrayMode;
  const dockTrayLayoutRow = document.querySelector('#dockTrayLayoutRow');
  const dockTrayLayoutSelect = document.querySelector('#dockTrayLayoutSelect');
  if (dockTrayLayoutSelect) dockTrayLayoutSelect.value = settings.dockTrayLayout || 'horizontal';
  if (dockTrayLayoutRow) dockTrayLayoutRow.hidden = currentTrayMode === 'off';
  const dockTrayIconSizeRow = document.querySelector('#dockTrayIconSizeRow');
  const dockTrayIconSizeInput = document.querySelector('#dockTrayIconSize');
  const dockTrayIconSizeOut = document.querySelector('#dockTrayIconSizeValue');
  const trayMaxPx = Math.max(56, Math.min(128, Number(settings.iconSize) || 64));
  if (dockTrayIconSizeInput) {
    dockTrayIconSizeInput.max = String(trayMaxPx);
    dockTrayIconSizeInput.value = String(Math.min(trayMaxPx, Math.max(24, Number(settings.dockTrayIconSize) || 36)));
  }
  if (dockTrayIconSizeOut) {
    const shownSz = Math.min(trayMaxPx, Math.max(24, Number(settings.dockTrayIconSize) || 36));
    dockTrayIconSizeOut.textContent = shownSz >= (Number(settings.iconSize) || 64) ? `${shownSz}px（同主图标）` : `${shownSz}px`;
  }
  if (dockTrayIconSizeRow) dockTrayIconSizeRow.hidden = currentTrayMode === 'off';
  const settingsTrayFold = document.querySelector('#settingsTrayAppsFold');
  if (settingsTrayFold) settingsTrayFold.hidden = currentTrayMode === 'off';
  applySettingsNavLayout();
  renderSettingsTrayAppsList();
  const trayBadgeRow = document.querySelector('#trayCountBadgeRow');
  const trayBadgeToggle = document.querySelector('#showTrayCountBadgeToggle');
  if (trayBadgeRow) trayBadgeRow.hidden = currentTrayMode !== 'collapsed';
  if (trayBadgeToggle) trayBadgeToggle.checked = settings.showTrayCountBadge === true;
  const dockClockToggle = document.querySelector('#showDockClockToggle');
  const dockClockConfig = document.querySelector('#dockClockConfig');
  const dockClockPositionSelect = document.querySelector('#dockClockPositionSelect');
  const dockClockStyleSelect = document.querySelector('#dockClockStyleSelect');
  const dockClockFontSelect = document.querySelector('#dockClockFontSelect');
  const dockClockCustomFontRow = document.querySelector('#dockClockCustomFontRow');
  const dockClockCustomFontInput = document.querySelector('#dockClockCustomFontInput');
  const dockClockGapRow = document.querySelector('#dockClockGapRow');
  const clockPos = settings.dockClockPosition || 'right';
  const clockFontVal = settings.dockClockFont || 'system';
  if (dockClockToggle) dockClockToggle.checked = settings.showDockClock === true;
  if (dockClockConfig) dockClockConfig.hidden = !settings.showDockClock;
  if (dockClockPositionSelect) dockClockPositionSelect.value = clockPos;
  if (dockClockStyleSelect) dockClockStyleSelect.value = settings.dockClockStyle || 'time-date';
  if (dockClockFontSelect) dockClockFontSelect.value = clockFontVal;
  if (dockClockCustomFontRow) dockClockCustomFontRow.hidden = clockFontVal !== 'custom';
  if (dockClockCustomFontInput && document.activeElement !== dockClockCustomFontInput) {
    dockClockCustomFontInput.value = settings.dockClockCustomFont || '';
  }
  if (dockClockGapRow) dockClockGapRow.hidden = clockPos !== 'float-right' && clockPos !== 'float-left';
  const hiddenTrayCount = Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0;
  const hiddenTrayRow = document.querySelector('#hiddenTraySummaryRow');
  const hiddenTrayText = document.querySelector('#hiddenTraySummaryText');
  if (hiddenTrayRow) hiddenTrayRow.hidden = hiddenTrayCount === 0;
  if (hiddenTrayText) {
    hiddenTrayText.textContent = activeLocale() === 'en-US'
      ? `${hiddenTrayCount} tray app(s) hidden`
      : `已隐藏 ${hiddenTrayCount} 个托盘应用（${settings.hiddenTrayApps.slice(0, 3).join('、')}${hiddenTrayCount > 3 ? '…' : ''}）`;
  }
  const dodgeExcludeInput = document.querySelector('#dodgeExcludeAppsInput');
  if (dodgeExcludeInput && document.activeElement !== dodgeExcludeInput) {
    dodgeExcludeInput.value = settings.dodgeExcludeApps || '';
  }
  const weatherConfigEl = document.querySelector('#weatherConfig');
  if (weatherConfigEl) weatherConfigEl.hidden = !(settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather));
  const weatherCityEl = document.querySelector('#weatherCityInput');
  if (weatherCityEl && document.activeElement !== weatherCityEl) weatherCityEl.value = settings.weatherCity || '';
  const weatherUnitEl = document.querySelector('#weatherUnitSelect');
  if (weatherUnitEl) weatherUnitEl.value = settings.weatherUnit === 'f' ? 'f' : 'c';
  const clearClipBtn = document.querySelector('#clearClipboardBtn');
  if (clearClipBtn) clearClipBtn.hidden = !settings.clipboardHistory;
  const customSearchInput = document.querySelector('#customSearchEnginesInput');
  if (customSearchInput && document.activeElement !== customSearchInput) {
    customSearchInput.value = settings.customSearchEngines || '';
  }
  const quickBookmarksInput = document.querySelector('#quickBookmarksInput');
  if (quickBookmarksInput && document.activeElement !== quickBookmarksInput) {
    quickBookmarksInput.value = settings.quickBookmarks || '';
  }
  const quickSnippetsInput = document.querySelector('#quickSnippetsInput');
  if (quickSnippetsInput && document.activeElement !== quickSnippetsInput) {
    quickSnippetsInput.value = settings.quickSnippets || '';
  }
  const customActionsInput = document.querySelector('#customActionsInput');
  if (customActionsInput && document.activeElement !== customActionsInput) {
    customActionsInput.value = settings.customActions || '';
  }
  const clipShortcutSelect = document.querySelector('#clipboardShortcutSelect');
  if (clipShortcutSelect) clipShortcutSelect.value = settings.clipboardShortcut || '';
  if (typeof renderWindowSnapshots === 'function') renderWindowSnapshots();
  if (typeof renderWorkspaceScenes === 'function') renderWorkspaceScenes();
  const glassTextureSelect = document.querySelector('#glassTextureSelect');
  if (glassTextureSelect) glassTextureSelect.value = settings.glassTexture || 'none';
  const customGradRow = document.querySelector('#customGradRow');
  if (customGradRow) customGradRow.hidden = settings.glassTexture !== 'custom';
  const gradStartInput = document.querySelector('#dockGradStart');
  const gradEndInput = document.querySelector('#dockGradEnd');
  const gradAngleInput = document.querySelector('#dockGradAngle');
  const gradAngleOut = document.querySelector('#dockGradAngleValue');
  if (gradStartInput) gradStartInput.value = settings.dockGradStart || '#38BDF8';
  if (gradEndInput) gradEndInput.value = settings.dockGradEnd || '#A855F7';
  if (gradAngleInput) gradAngleInput.value = String(settings.dockGradAngle ?? 135);
  if (gradAngleOut) gradAngleOut.textContent = `${settings.dockGradAngle ?? 135}°`;
  const clickEffectSelect = document.querySelector('#clickEffectSelect');
  if (clickEffectSelect) clickEffectSelect.value = settings.clickEffect || 'bounce';
  const clickSoundSelect = document.querySelector('#clickSoundSelect');
  if (clickSoundSelect) clickSoundSelect.value = settings.clickSound || 'off';
  const iconShapeSelect = document.querySelector('#iconShapeSelect');
  if (iconShapeSelect) iconShapeSelect.value = settings.iconShape || 'original';
  const bossKeySelect = document.querySelector('#bossKeySelect');
  if (bossKeySelect) bossKeySelect.value = settings.bossKey || '';
  const hoverEffectSelect = document.querySelector('#hoverEffectSelect');
  if (hoverEffectSelect) hoverEffectSelect.value = settings.hoverEffect || (settings.magnify ? 'magnify' : 'none');
  const windowPreviewSelect = document.querySelector('#windowPreviewSelect');
  if (windowPreviewSelect) windowPreviewSelect.value = windowPreviewMode();
  const hoverMotionSection = document.querySelector('#hoverMotionSection');
  if (hoverMotionSection) hoverMotionSection.classList.toggle('is-dimmed', settings.hoverEffect === 'none');
  const reflectionOpacityRow = document.querySelector('#reflectionOpacityRow');
  if (reflectionOpacityRow) reflectionOpacityRow.hidden = settings.iconReflection !== true;
  const glassSliderGroup = document.querySelector('#glassSliderGroup');
  if (glassSliderGroup) glassSliderGroup.classList.toggle('is-dimmed', settings.hideDockBackground === true);
  if (taskbarModeSelect) taskbarModeSelect.value = settings.taskbarMode || 'off';
  if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = settings.taskbarAppearance || 'default';
  const glassStyleSelect = document.querySelector('#glassStyleSelect');
  if (glassStyleSelect) glassStyleSelect.value = ['classic', 'acrylic', 'liquid'].includes(settings.glassStyle) ? settings.glassStyle : 'classic';
  if (dockPositionSelect) dockPositionSelect.value = settings.dockPosition;
  if (languageSelect) languageSelect.value = settings.language;
  if (nativeBackdropSelect) nativeBackdropSelect.value = settings.nativeBackdrop;
  if (slotShortcutModeSelect) slotShortcutModeSelect.value = settings.slotShortcutMode;
  syncShortcutSelect();
  syncDisplaySelect();
  syncPresetButtons();
}
function exeBasename(value) {
  if (typeof value !== 'string' || !value) return '';
  const cleaned = value.trim().replaceAll('/', '\\');
  const slash = cleaned.lastIndexOf('\\');
  return (slash >= 0 ? cleaned.slice(slash + 1) : cleaned).toLowerCase();
}

const GENERIC_SHARED_EXES = new Set([
  'explorer.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'rundll32.exe', 'msiexec.exe',
  'update.exe', 'javaw.exe', 'java.exe', 'python.exe', 'pythonw.exe', 'node.exe', 'conhost.exe',
  'wscript.exe', 'cscript.exe', 'mshta.exe', 'applicationframehost.exe',
]);

function appInstallDirPrefix(exePath) {
  if (typeof exePath !== 'string' || !exePath) return '';
  const norm = exePath.trim().replaceAll('/', '\\').toLowerCase().replace(/^\\\\\?\\/, '');
  const parts = norm.split('\\').filter(Boolean);
  if (parts.length < 4 || !/^[a-z]:$/.test(parts[0])) return '';
  const dirs = parts.slice(0, -1);
  // Strip Squirrel/Electron versioned subdir (e.g. app-1.0.9012) to match app root folder.
  if (dirs.length >= 4 && /^app-\d+\.\d+/.test(dirs[dirs.length - 1])) dirs.pop();
  if (dirs.length < 3) return '';
  const joined = `${dirs.join('\\')}\\`;
  if (/^[a-z]:\\(?:windows|program files|program files \(x86\)|programdata)\\$/i.test(joined)) return '';
  if (/^[a-z]:\\windows\\(?:system32|syswow64)\\$/i.test(joined)) return '';
  if (/^[a-z]:\\users\\[^\\]+\\(?:desktop|downloads|documents|appdata\\(?:local|roaming))\\$/i.test(joined)) return '';
  return joined;
}

function pickPinnedWindowGroup(groups) {
  if (!Array.isArray(groups) || !groups.length) return null;
  if (groups.length === 1 || settings.showRunningApps) return groups[0];
  // When the running-apps strip is turned off, merge all accounts' windows onto the pinned icon
  // so every logged-in account remains reachable via click / hover / right-click.
  const first = groups[0];
  const merged = {
    exe: first.exe,
    exeKey: first.rawExeKey || first.exeKey,
    rawExeKey: first.rawExeKey || first.exeKey,
    appName: first.baseAppName || first.appName,
    windows: [],
    active: false,
    hasFrontmost: false,
    allMinimized: true,
    attention: false,
    unreadCount: 0,
  };
  for (const g of groups) {
    merged.windows.push(...g.windows);
    if (g.active) merged.active = true;
    if (g.hasFrontmost) merged.hasFrontmost = true;
    if (!g.allMinimized) merged.allMinimized = false;
    if (g.attention) merged.attention = true;
    if (Number(g.unreadCount) > 0) merged.unreadCount += Number(g.unreadCount);
  }
  return merged;
}

function matchItemWindows(item) {
  if (!item || item.type === 'separator' || !item.target || !openWindowsByExe.size) return null;
  const key = targetKey(item.target);
  const resolved = resolvedTargetExes.get(key);
  // Layer 1: exact resolved or direct executable path match
  if (resolved && openWindowsByRawExe.has(resolved)) return pickPinnedWindowGroup(openWindowsByRawExe.get(resolved));
  if (/\.exe$/i.test(key) && openWindowsByRawExe.has(key)) return pickPinnedWindowGroup(openWindowsByRawExe.get(key));

  // Layer 2: safe unique basename fallback (covers 8.3 short paths, versioned subdirs, symlinks)
  const candidateExe = resolved || (/\.exe$/i.test(item.target) ? item.target : '');
  const base = exeBasename(candidateExe || item.target);
  if (base === 'wt.exe' || base === 'wt') {
    const wt = openWindowsByBase.get('windowsterminal.exe') || openWindowsByBase.get('wt.exe');
    if (wt?.length) return pickPinnedWindowGroup(wt);
  }
  if (base && base.endsWith('.exe') && !GENERIC_SHARED_EXES.has(base)) {
    const byBase = openWindowsByBase.get(base);
    if (byBase?.length) {
      const distinctRaw = new Set(byBase.map(g => g.rawExeKey || g.exeKey));
      if (distinctRaw.size === 1) return pickPinnedWindowGroup(byBase);
    }
  }

  // Layer 3: unique running app inside the same non-system installation directory
  // (handles launchers/wrappers like Update.exe or WeChatStart.exe spawning a sibling main exe)
  const installDir = appInstallDirPrefix(candidateExe);
  if (installDir) {
    let matchedRaw = '';
    for (const rawKey of openWindowsByRawExe.keys()) {
      if (rawKey.startsWith(installDir)) {
        if (matchedRaw) { matchedRaw = ''; break; }
        matchedRaw = rawKey;
      }
    }
    if (matchedRaw) return pickPinnedWindowGroup(openWindowsByRawExe.get(matchedRaw));
  }
  return null;
}

function isRevealableAppTarget(target) {
  if (typeof target !== 'string' || !target) return false;
  const trimmed = target.trim();
  if (!trimmed || /^(?:https?:|apps-folder:|ms-settings:)/i.test(trimmed)) return false;
  return /\.(?:exe|lnk)$/i.test(trimmed);
}

async function tryRevealHiddenApp(item, { article = null } = {}) {
  if (!item?.target || !window.dockAPI?.windowAction || !isRevealableAppTarget(item.target)) return false;
  const key = targetKey(item.target);
  const candidate = resolvedTargetExes.get(key) || item.target;
  try {
    const res = await window.dockAPI.windowAction({ action: 'reveal-app', target: candidate });
    if (res?.action === 'tray_hint') {
      if (res.message) showToast(res.message);
      return true;
    }
    if (res?.ok) {
      if (article) pulseDockArticle(article);
      setTimeout(() => void refreshOpenWindows(true), 180);
      return true;
    }
  } catch {}
  return false;
}

async function resolveLiveItemWindows(item) {
  let winGroup = matchItemWindows(item);
  if (winGroup?.windows?.length) return winGroup;
  if (!item?.target) return null;
  const key = targetKey(item.target);
  const isLnk = /\.lnk$/i.test(item.target);
  const looksRunning = runningTargets.has(key);
  const missingResolved = isLnk && !resolvedTargetExes.has(key);
  if (!looksRunning && !missingResolved && openWindowsByExe.size > 0) return null;
  try {
    const jobs = [];
    if (missingResolved && window.dockAPI?.getRunningTargets) {
      jobs.push(
        window.dockAPI.getRunningTargets([item.target], true).then((res) => {
          if (res?.resolved && typeof res.resolved === 'object') {
            for (const [t, exe] of Object.entries(res.resolved)) {
              if (typeof t === 'string' && typeof exe === 'string' && exe) {
                resolvedTargetExes.set(targetKey(t), exe.toLowerCase());
              }
            }
          }
        }).catch(() => {})
      );
    }
    if (window.dockAPI?.listWindows && !windowsPending) {
      jobs.push(refreshOpenWindows(true));
    }
    if (jobs.length) await Promise.all(jobs);
  } catch {}
  winGroup = matchItemWindows(item);
  return winGroup?.windows?.length ? winGroup : null;
}

function computeDynamicRunningApps() {
  if (!settings.showRunningApps || !openWindowsByExe.size) {
    dynamicRunningOrder = [];
    dynamicRunningApps = [];
    return dynamicRunningApps;
  }
  const claimedGroupKeys = new Set();
  const pinnedRawExes = new Set();
  for (const item of flattenPinnedApps(items)) {
    if (!item.target) continue;
    const key = targetKey(item.target);
    const resolved = resolvedTargetExes.get(key);
    if (resolved) pinnedRawExes.add(resolved);
    if (/\.exe$/i.test(key)) pinnedRawExes.add(key);
    const matched = matchItemWindows(item);
    if (matched?.exeKey) claimedGroupKeys.add(matched.exeKey);
  }
  const unpinned = new Map();
  for (const [groupKey, group] of openWindowsByExe.entries()) {
    if (claimedGroupKeys.has(groupKey)) continue;
    // Multi-account chat apps (e.g. 2nd & 3rd logged-in QQ accounts) surface as independent
    // running icons even when the primary QQ icon is pinned on the Dock.
    if (!group.multiAccount && pinnedRawExes.has(group.rawExeKey || groupKey)) continue;
    unpinned.set(groupKey, group);
  }
  dynamicRunningOrder = dynamicRunningOrder.filter(k => unpinned.has(k));
  for (const k of unpinned.keys()) {
    if (!dynamicRunningOrder.includes(k)) dynamicRunningOrder.push(k);
  }
  dynamicRunningOrder = dynamicRunningOrder.slice(0, 16);
  dynamicRunningApps = dynamicRunningOrder.map(k => unpinned.get(k)).filter(Boolean);
  return dynamicRunningApps;
}

function syncDynamicRunningSection() {
  const next = computeDynamicRunningApps();
  const nextSig = next.map(g => g.exeKey).join('|');
  if (nextSig !== dynamicRunningSignature) {
    dynamicRunningSignature = nextSig;
    renderDock();
  } else {
    paintRunningIndicators();
  }
  if (windowPopoverState) {
    const liveGroup = openWindowsByExe.get(windowPopoverState.exeKey);
    if (!liveGroup || !liveGroup.windows.length) closeWindowPopover();
    else renderWindowPopover(liveGroup);
  }
}

function applyBadgeToNode(node, badgeKey, attention, unreadCount) {
  const button = node.querySelector('.dock-icon');
  if (!button) return;
  const enabled = Boolean(settings.notificationBadges);
  const show = enabled && (Boolean(attention) || (Number(unreadCount) || 0) > 0);
  let badge = button.querySelector('.dock-badge');
  if (!show) {
    if (badge) badge.remove();
    if (badgeKey) alertedBadgeKeys.delete(badgeKey);
    node.classList.remove('has-attention');
    return;
  }
  const count = Math.max(0, Math.floor(Number(unreadCount) || 0));
  if (!badge) {
    badge = document.createElement('span');
    badge.className = 'dock-badge';
    badge.setAttribute('aria-hidden', 'true');
    button.appendChild(badge);
  }
  if (count > 0) {
    badge.classList.remove('is-dot');
    badge.textContent = count > 99 ? '99+' : String(count);
  } else {
    badge.classList.add('is-dot');
    badge.textContent = '';
  }
  node.classList.add('has-attention');
  if (badgeKey && !alertedBadgeKeys.has(badgeKey)) {
    alertedBadgeKeys.add(badgeKey);
    node.classList.remove('is-attention-bounce');
    void node.offsetWidth;
    node.classList.add('is-attention-bounce');
    setTimeout(() => node.classList.remove('is-attention-bounce'), 560);
  }
}

function itemHasBackgroundAttention(item) {
  if (!item?.target || !attentionExes.size) return false;
  const key = targetKey(item.target);
  const resolved = resolvedTargetExes.get(key) || (/\.exe$/i.test(key) ? key : '');
  if (!resolved) return false;
  if (attentionExes.has(resolved)) return true;
  const base = exeBasename(resolved);
  if (base && !GENERIC_SHARED_EXES.has(base)) {
    for (const att of attentionExes) {
      if (exeBasename(att) === base) return true;
    }
  }
  return false;
}

function paintRunningIndicators() {
  const byId = new Map(items.map(item => [item.id, item]));
  dockRow.querySelectorAll('.dock-item[data-id]').forEach(node => {
    const item = byId.get(node.dataset.id);
    if (!item || item.type === 'separator') return;
    if (item.type === 'group') {
      const children = Array.isArray(item.children) ? item.children : [];
      let runningChildren = 0;
      let totalWindows = 0;
      let anyActive = false;
      let groupAttention = false;
      let groupUnread = 0;
      for (const child of children) {
        const wg = matchItemWindows(child);
        const wCount = wg?.windows?.length || 0;
        totalWindows += wCount;
        if (wg?.active) anyActive = true;
        if (wg?.attention || itemHasBackgroundAttention(child)) groupAttention = true;
        groupUnread += wg?.unreadCount || 0;
        if ((child.target && runningTargets.has(targetKey(child.target))) || wCount > 0) runningChildren++;
      }
      const running = settings.runningIndicators && runningChildren > 0;
      node.classList.toggle('is-running', Boolean(running));
      node.classList.toggle('has-multi-windows', Boolean(running && (runningChildren > 1 || totalWindows > 1)));
      node.classList.toggle('is-active-app', Boolean(running && anyActive));
      applyBadgeToNode(node, `group:${item.id}`, groupAttention, groupUnread);
      const button = node.querySelector('.dock-icon');
      if (button) {
        const suffix = runningChildren ? `，${runningChildren} 个应用运行中` : '';
        button.setAttribute('aria-label', `打开分组 ${item.name}（${children.length} 个应用${suffix}）`);
      }
      return;
    }
    const winGroup = matchItemWindows(item);
    const hasWindows = Boolean(winGroup?.windows?.length);
    const running = settings.runningIndicators && ((item.target && runningTargets.has(targetKey(item.target))) || hasWindows);
    const attention = Boolean(winGroup?.attention) || itemHasBackgroundAttention(item);
    const unread = winGroup?.unreadCount || 0;
    node.classList.toggle('is-running', Boolean(running));
    node.classList.toggle('has-multi-windows', Boolean(running && (winGroup?.windows?.length || 0) > 1));
    node.classList.toggle('is-active-app', Boolean(running && winGroup?.active));
    applyBadgeToNode(node, `item:${item.id}`, attention, unread);
    const button = node.querySelector('.dock-icon');
    if (button) {
      const winSuffix = hasWindows ? `，${winGroup.windows.length} 个窗口` : (running ? '，正在运行' : '');
      button.setAttribute('aria-label', `打开 ${item.name}${winSuffix}`);
    }
  });
  dockRow.querySelectorAll('.dock-running-item[data-running-exe]').forEach(node => {
    const group = openWindowsByExe.get(node.dataset.runningExe);
    if (!group) return;
    node.classList.toggle('is-running', true);
    node.classList.toggle('has-multi-windows', group.windows.length > 1);
    node.classList.toggle('is-active-app', Boolean(group.active));
    applyBadgeToNode(node, `run:${group.exeKey}`, Boolean(group.attention), group.unreadCount || 0);
    const button = node.querySelector('.dock-icon');
    if (button) button.setAttribute('aria-label', `切换到 ${group.appName}（${group.windows.length} 个窗口）`);
  });
  if (typeof refreshGroupPopoverRunning === 'function') refreshGroupPopoverRunning();
}
function canRefreshRunning() {
  return !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && (settings.runningIndicators || settings.notificationBadges || settings.windowFocusOnClick) && isForegroundActive() && !settingsPanel.classList.contains('is-open') && document.querySelector('#launcherPanel').hidden;
}
function canRefreshWindows() {
  return !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && (settings.runningIndicators || settings.notificationBadges || settings.showRunningApps || settings.windowFocusOnClick) && isForegroundActive() && !settingsPanel.classList.contains('is-open') && document.querySelector('#launcherPanel').hidden;
}
async function refreshRunningIndicators(refresh = false) {
  if (!canRefreshRunning() || runningPending || !window.dockAPI?.getRunningTargets) return;
  runningPending = true;
  const generation = runningGeneration;
  const targets = flattenPinnedApps(items).filter(item => item.target).map(item => item.target);
  try {
    const result = await window.dockAPI.getRunningTargets(targets, refresh === true);
    if (generation === runningGeneration && canRefreshRunning()) {
      runningTargets = new Set((result?.targets || []).filter(target => typeof target === 'string').map(targetKey));
      if (result?.resolved && typeof result.resolved === 'object') {
        const nextMap = new Map();
        for (const [t, exe] of Object.entries(result.resolved)) {
          if (typeof t === 'string' && typeof exe === 'string' && exe) nextMap.set(targetKey(t), exe.toLowerCase());
        }
        resolvedTargetExes = nextMap;
      }
    }
  } catch { if (generation === runningGeneration) runningTargets.clear(); }
  finally { runningPending = false; syncDynamicRunningSection(); }
}
async function refreshOpenWindows(force = false) {
  if ((!force && !canRefreshWindows()) || windowsPending || !window.dockAPI?.listWindows) return;
  windowsPending = true;
  const generation = windowsGeneration;
  try {
    const result = await window.dockAPI.listWindows();
    if (generation === windowsGeneration && (force || canRefreshWindows())) {
      const list = Array.isArray(result?.windows) ? result.windows : [];
      openWindows = list;
      attentionExes = new Set(
        (Array.isArray(result?.attentionExes) ? result.attentionExes : [])
          .filter(v => typeof v === 'string' && v)
          .map(v => v.toLowerCase())
      );
      const pidsByRawExe = new Map();
      for (const w of list) {
        if (!w?.exeKey || !w?.hwnd) continue;
        const pid = Number(w.pid) || 0;
        if (pid > 0 && isMultiAccountExe(w.exe)) {
          if (!pidsByRawExe.has(w.exeKey)) pidsByRawExe.set(w.exeKey, new Set());
          pidsByRawExe.get(w.exeKey).add(pid);
        }
      }
      const byExe = new Map();
      const byRawExe = new Map();
      const byBase = new Map();
      for (const w of list) {
        if (!w?.exeKey || !w?.hwnd) continue;
        const pid = Number(w.pid) || 0;
        const multiAccount = pid > 0 && (pidsByRawExe.get(w.exeKey)?.size || 0) > 1;
        const groupKey = multiAccount ? `${w.exeKey}#pid:${pid}` : w.exeKey;
        let group = byExe.get(groupKey);
        if (!group) {
          const baseName = w.appName || targetName(w.exe);
          group = {
            exe: w.exe,
            exeKey: groupKey,
            rawExeKey: w.exeKey,
            pid: multiAccount ? pid : 0,
            multiAccount,
            instanceIndex: 1,
            baseAppName: baseName,
            appName: baseName,
            windows: [],
            active: false,
            hasFrontmost: false,
            allMinimized: true,
            attention: false,
            unreadCount: 0,
          };
          byExe.set(groupKey, group);
          if (!byRawExe.has(w.exeKey)) byRawExe.set(w.exeKey, []);
          byRawExe.get(w.exeKey).push(group);
          const base = exeBasename(w.exe);
          if (base) {
            if (!byBase.has(base)) byBase.set(base, []);
            byBase.get(base).push(group);
          }
        }
        group.windows.push(w);
        if (w.active) group.active = true;
        if (w.topmostExternal) group.hasFrontmost = true;
        if (!w.minimized) group.allMinimized = false;
        if (w.attention) group.attention = true;
        if (Number(w.unreadCount) > 0) group.unreadCount = Math.max(group.unreadCount, Number(w.unreadCount));
      }
      // Keep multi-account processes (e.g. 2–3 logged-in QQ accounts) in stable ascending PID order
      // with readable account labels so Account #1 stays anchored and #2/#3 are distinguishable.
      for (const groups of byRawExe.values()) {
        if (groups.length <= 1) continue;
        groups.sort((a, b) => (a.pid || 0) - (b.pid || 0));
        groups.forEach((g, idx) => {
          g.instanceIndex = idx + 1;
          const primaryTitle = String(g.windows[0]?.title || '').trim();
          const cleanTitle = primaryTitle.replace(/^\s*(?:\(\d+\)|\[\d+\]|（\d+）|【\d+】)\s*/, '').trim();
          const baseLow = g.baseAppName.trim().toLowerCase();
          if (cleanTitle && cleanTitle.toLowerCase() !== baseLow && !/^(?:登录|login)$/i.test(cleanTitle)) {
            const stripped = cleanTitle.toLowerCase().startsWith(baseLow)
              ? cleanTitle.slice(g.baseAppName.trim().length).replace(/^[\s\-—·|:：]+/, '').trim()
              : cleanTitle;
            g.appName = stripped ? `${g.baseAppName} · ${stripped.slice(0, 22)}` : `${g.baseAppName} #${idx + 1}`;
          } else {
            g.appName = idx === 0 ? g.baseAppName : `${g.baseAppName} #${idx + 1}`;
          }
        });
      }
      openWindowsByExe = byExe;
      openWindowsByRawExe = byRawExe;
      openWindowsByBase = byBase;
      maybeAutoSwitchProfile(list);
      const activeWin = list.find(w => w.active);
      if (activeWin) recordActiveAppUsage(activeWin);
    }
  } catch {
    if (generation === windowsGeneration) {
      openWindows = [];
      openWindowsByExe = new Map();
      openWindowsByRawExe = new Map();
      openWindowsByBase = new Map();
      attentionExes = new Set();
    }
  } finally {
    windowsPending = false;
    syncDynamicRunningSection();
  }
}
function syncRunningTimer() {
  clearInterval(runningTimer);
  runningTimer = null;
  clearInterval(windowsTimer);
  windowsTimer = null;
  clearInterval(drivesTimer);
  drivesTimer = null;
  clearInterval(dockTrayTimer);
  dockTrayTimer = null;
  runningGeneration++;
  windowsGeneration++;
  if (!canRefreshRunning()) {
    clearTimeout(runningLaunchTimer);
    runningLaunchTimer = null;
    if (!settings.runningIndicators) { runningTargets.clear(); paintRunningIndicators(); }
  } else {
    void refreshRunningIndicators();
    if (window.dockAPI?.getRunningTargets) runningTimer = setInterval(() => void refreshRunningIndicators(), 12000);
  }
  if (!canRefreshWindows()) {
    if (!settings.showRunningApps && dynamicRunningApps.length) {
      dynamicRunningOrder = [];
      dynamicRunningApps = [];
      dynamicRunningSignature = '';
      renderDock();
    }
  } else {
    void refreshOpenWindows();
    const pollMs = typeof window.dockAPI?.onWindowsDirty === 'function' ? 12000 : 3000;
    if (window.dockAPI?.listWindows) windowsTimer = setInterval(() => void refreshOpenWindows(), pollMs);
  }
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && settings.showRemovableDrives && window.dockAPI?.listRemovableDrives && isForegroundActive()) {
    void refreshRemovableDrives();
    const drivesPollMs = typeof window.dockAPI?.onDrivesDirty === 'function' ? 45_000 : 4500;
    drivesTimer = setInterval(() => void refreshRemovableDrives(), drivesPollMs);
  } else if (!settings.showRemovableDrives && removableDrives.length) {
    removableDrives = [];
    removableDrivesSignature = '';
    renderDock();
  }
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && settings.showDockTray && window.dockAPI?.listSystemTrayIcons && isForegroundActive()) {
    void refreshDockTray();
    const trayPollMs = typeof window.dockAPI?.onWindowsDirty === 'function' ? 15_000 : 6000;
    dockTrayTimer = setInterval(() => void refreshDockTray(), trayPollMs);
  } else if (!settings.showDockTray && dockTrayItems.length) {
    dockTrayItems = [];
    dockTraySignature = '';
    renderDock();
  }
}
let removableDrives = [];
let removableDrivesSignature = '';
let drivesTimer = null;
let drivesPending = false;
async function refreshRemovableDrives(force = false) {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow || (!force && (!settings.showRemovableDrives || !isForegroundActive())) || drivesPending || !window.dockAPI?.listRemovableDrives) return;
  drivesPending = true;
  try {
    const res = await window.dockAPI.listRemovableDrives();
    const next = settings.showRemovableDrives && Array.isArray(res?.drives) ? res.drives.slice(0, 6) : [];
    const sig = next.map(d => `${d.letter}|${d.label}|${d.sizeText}`).join(';');
    if (sig !== removableDrivesSignature) {
      removableDrives = next;
      removableDrivesSignature = sig;
      renderDock();
    }
  } catch {}
  finally { drivesPending = false; }
}
let dockTrayItems = [];
let dockTraySignature = '';
let dockTrayTimer = null;
let dockTrayPending = false;
let dockTrayDirtyTimer = null;
const dockTrayById = new Map();
let trayProxyShowHidden = false;

function parseDodgeExcludeList(raw) {
  return String(raw || '')
    .split(/[\n,，;；]+/)
    .map(s => s.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 64);
}

const DOCK_TRAY_INLINE_LIMIT = 8;
const DOCK_TRAY_STACK_MAX_ICON_SIZE = 36;
function isTrayTwoRowStackActive(cfg = settings) {
  const layout = cfg?.dockTrayLayout || 'horizontal';
  const sz = Number(cfg?.dockTrayIconSize) || 36;
  return layout === 'vertical' && sz <= DOCK_TRAY_STACK_MAX_ICON_SIZE;
}
function getEffectiveTrayInlineLimit(cfg = settings) {
  if (isTrayTwoRowStackActive(cfg)) return DOCK_TRAY_INLINE_LIMIT;
  const sz = Number(cfg?.dockTrayIconSize) || 36;
  if (sz >= 48) return 5;
  if (sz >= 40) return 6;
  return DOCK_TRAY_INLINE_LIMIT;
}
let settingsTrayCache = [];
let settingsTrayRefreshPending = false;

function trayEntryHideKey(entry) {
  const target = String(entry?.target || '').trim();
  if (target) {
    const base = target.replace(/\//g, '\\').split('\\').pop()?.trim().toLowerCase() || '';
    if (base) return base;
  }
  return String(entry?.name || '').trim().toLowerCase();
}

function isTrayEntryHidden(entry) {
  const hiddenList = Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps : [];
  if (!hiddenList.length) return false;
  const key = trayEntryHideKey(entry);
  const nameKey = String(entry?.name || '').trim().toLowerCase();
  return hiddenList.includes(key) || (nameKey && hiddenList.includes(nameKey));
}

function isTrayEntryPinned(entry) {
  const pinnedList = Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : [];
  if (!pinnedList.length) return false;
  const key = trayEntryHideKey(entry);
  const nameKey = String(entry?.name || '').trim().toLowerCase();
  return pinnedList.includes(key) || (nameKey && pinnedList.includes(nameKey));
}

function isTrayEntryShownOnDock(entry, visibleList = null) {
  const mode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
  if (mode === 'off' || isTrayEntryHidden(entry)) return false;
  if (mode === 'collapsed') return isTrayEntryPinned(entry);
  const list = Array.isArray(visibleList) ? visibleList : computeVisibleDockTrayItems(dockTrayItems, { respectMode: false });
  const key = trayEntryHideKey(entry);
  const pid = Number(entry?.pid) || 0;
  let idx = list.findIndex(e => trayEntryHideKey(e) === key && (Number(e?.pid) || 0) === pid);
  if (idx < 0) idx = list.findIndex(e => trayEntryHideKey(e) === key);
  return idx >= 0 ? idx < getEffectiveTrayInlineLimit() : true;
}

function syncTrayProxyLayoutUi() {
  if (!trayProxyPopover) return;
  const layout = ['horizontal', 'vertical', 'grid'].includes(settings.dockTrayLayout) ? settings.dockTrayLayout : 'horizontal';
  trayProxyPopover.dataset.trayLayout = layout;
  const isEn = activeLocale() === 'en-US';
  trayProxyPopover.querySelectorAll('[data-tray-layout-btn]').forEach(btn => {
    const active = btn.dataset.trayLayoutBtn === layout;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const hintEl = document.querySelector('#trayProxyHint');
  if (hintEl) {
    hintEl.textContent = isEn
      ? 'Click to open app · Toggle switch to show on Dock'
      : '点击唤起应用 · 右侧开关控制是否显示在 Dock';
    const hasItems = Boolean(trayProxyList && trayProxyList.children.length > 0);
    hintEl.hidden = layout !== 'vertical' || !hasItems;
  }
}

function setDockTrayLayout(nextLayout, { silent = false } = {}) {
  const layout = ['horizontal', 'vertical', 'grid'].includes(nextLayout) ? nextLayout : 'horizontal';
  if (settings.dockTrayLayout === layout) {
    syncTrayProxyLayoutUi();
    return layout;
  }
  settings.dockTrayLayout = layout;
  persistPreferences();
  syncPreferenceControls();
  renderDock();
  syncTrayProxyLayoutUi();
  if (!trayProxyPopover?.hidden) {
    if (isTopBarWindow) {
      const topH = layout === 'vertical' ? 404 : (layout === 'horizontal' ? 160 : 340);
      void window.dockAPI?.setTopBarHeight?.(topH);
    }
    if (trayProxyList) {
      trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
    }
    positionTrayProxyPopover();
    requestAnimationFrame(() => {
      if (trayProxyList) {
        trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
      }
      positionTrayProxyPopover();
      scheduleReportHitRects();
    });
  }
  if (!silent) {
    const isEn = activeLocale() === 'en-US';
    const labels = isEn
      ? { horizontal: 'Horizontal glass bar', vertical: 'Vertical list & 2-row stack', grid: 'Compact 4-column grid' }
      : { horizontal: '横向排列（单行玻璃胶囊）', vertical: '竖向排列（双行竖叠 / 开关列表）', grid: '紧凑宫格（4 列图标）' };
    showToast(isEn ? `Tray layout: ${labels[layout]}` : `托盘按钮已切换为${labels[layout]}`);
  }
  return layout;
}

function setTrayEntryDockVisible(entry, show, { silent = false } = {}) {
  const key = trayEntryHideKey(entry);
  if (!key) return false;
  const nameKey = String(entry?.name || '').trim().toLowerCase();
  const mode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
  const curHidden = Array.isArray(settings.hiddenTrayApps) ? [...settings.hiddenTrayApps] : [];
  const curPinned = Array.isArray(settings.pinnedTrayApps) ? [...settings.pinnedTrayApps] : [];
  if (show) {
    settings.hiddenTrayApps = curHidden.filter(k => k !== key && k !== nameKey);
    settings.pinnedTrayApps = [key, ...curPinned.filter(k => k !== key && k !== nameKey)].slice(0, 64);
  } else {
    settings.pinnedTrayApps = curPinned.filter(k => k !== key && k !== nameKey);
    if (mode === 'expanded') {
      settings.hiddenTrayApps = [...new Set([...curHidden, key])].slice(0, 64);
      if (!trayProxyPopover?.hidden) trayProxyShowHidden = true;
    }
  }
  persistPreferences();
  syncPreferenceControls();
  renderDock();
  if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
  if (!silent) {
    const isEn = activeLocale() === 'en-US';
    showToast(show
      ? (isEn ? `Showing "${entry.name}" on Dock` : `已将「${entry.name}」显示在程序坞上`)
      : (isEn ? `Moved "${entry.name}" to tray drawer` : `已将「${entry.name}」收起至托盘抽屉`));
  }
  return show;
}

function renderSettingsTrayAppsList(sourceList = null) {
  const container = document.querySelector('#settingsTrayAppsList');
  const countEl = document.querySelector('#settingsTrayAppsCount');
  const summaryTitle = document.querySelector('#settingsTrayAppsSummaryTitle');
  if (!container) return;
  const isEn = activeLocale() === 'en-US';
  if (summaryTitle) {
    summaryTitle.textContent = isEn ? 'Choose Tray Apps Shown on Dock' : '自选显示到 Dock 的后台托盘任务';
  }
  const raw = Array.isArray(sourceList)
    ? sourceList
    : (settingsTrayCache.length ? settingsTrayCache : dockTrayItems);
  const activeTray = computeVisibleDockTrayItems(raw, { respectMode: false });
  const seenKeys = new Set(activeTray.map(e => `${trayEntryHideKey(e)}|${Number(e?.pid) || 0}`));
  const hiddenOnly = (Array.isArray(raw) ? raw : []).filter(e => {
    if (!e?.name || !isTrayEntryHidden(e)) return false;
    const k = `${trayEntryHideKey(e)}|${Number(e?.pid) || 0}`;
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });
  const merged = [...activeTray, ...hiddenOnly];
  const shownCount = merged.filter(e => isTrayEntryShownOnDock(e, activeTray)).length;
  if (countEl) {
    countEl.textContent = merged.length > 0 ? `${shownCount}/${merged.length}` : '0';
  }
  container.replaceChildren();
  if (!merged.length) {
    const empty = document.createElement('p');
    empty.className = 'settings-tray-apps-empty';
    empty.textContent = isEn
      ? 'No background tray apps detected yet. You can also toggle each app directly inside the Dock tray popover (Vertical view).'
      : '当前未检测到额外后台托盘任务；也可直接在程序坞托盘浮窗切至「竖向排列」逐项开关。';
    container.appendChild(empty);
    return;
  }
  for (const entry of merged) {
    const row = document.createElement('label');
    row.className = 'settings-tray-app-row';
    const iconWrap = document.createElement('span');
    iconWrap.className = 'settings-tray-app-icon';
    const iconSrc = resolveLocalTrayIcon(entry);
    if (iconSrc) {
      const img = document.createElement('img');
      img.src = iconSrc;
      img.alt = '';
      iconWrap.appendChild(img);
    } else {
      const badge = document.createElement('span');
      badge.className = 'settings-tray-app-badge';
      badge.textContent = (entry.name || '?').slice(0, 1).toUpperCase();
      iconWrap.appendChild(badge);
    }
    const nameEl = document.createElement('span');
    nameEl.className = 'settings-tray-app-name';
    nameEl.textContent = entry.name;
    const sw = document.createElement('input');
    sw.type = 'checkbox';
    sw.className = 'switch';
    sw.checked = isTrayEntryShownOnDock(entry, activeTray);
    sw.setAttribute('aria-label', isEn ? `Show ${entry.name} on Dock` : `在程序坞显示 ${entry.name}`);
    sw.addEventListener('change', () => {
      setTrayEntryDockVisible(entry, sw.checked);
    });
    row.appendChild(iconWrap);
    row.appendChild(nameEl);
    row.appendChild(sw);
    container.appendChild(row);
  }
}

async function refreshSettingsTrayApps() {
  if (settingsTrayRefreshPending || !window.dockAPI?.listSystemTrayIcons) {
    renderSettingsTrayAppsList();
    return;
  }
  settingsTrayRefreshPending = true;
  try {
    const res = await window.dockAPI.listSystemTrayIcons();
    settingsTrayCache = Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
    renderSettingsTrayAppsList(settingsTrayCache);
  } catch {
    renderSettingsTrayAppsList();
  } finally {
    settingsTrayRefreshPending = false;
  }
}

function toggleHideTrayEntry(entry) {
  const key = trayEntryHideKey(entry);
  if (!key) return false;
  const cur = Array.isArray(settings.hiddenTrayApps) ? [...settings.hiddenTrayApps] : [];
  const nameKey = String(entry?.name || '').trim().toLowerCase();
  const already = cur.includes(key) || (nameKey && cur.includes(nameKey));
  if (already) {
    settings.hiddenTrayApps = cur.filter(k => k !== key && k !== nameKey);
    persistPreferences();
    syncPreferenceControls();
    renderDock();
    if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
    showToast(`已取消隐藏「${entry.name}」`);
    return false;
  }
  settings.hiddenTrayApps = [...new Set([...cur, key])].slice(0, 64);
  settings.pinnedTrayApps = (Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : []).filter(k => k !== key && k !== nameKey);
  persistPreferences();
  syncPreferenceControls();
  renderDock();
  if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
  showToast(`已从托盘区隐藏「${entry.name}」，可在设置中一键恢复`);
  return true;
}

function trayNormalizeTitleToken(raw) {
  return String(raw || '')
    .trim()
    .split(/\r?\n/)[0]
    .split(/\s[-—·|]\s|\s*\(|\s*（|[:：]/)[0]
    .trim()
    .toLowerCase();
}

function isTrayEntryAlreadyOnDock(entry) {
  const rawTarget = String(entry?.target || '').trim();
  const targetExe = rawTarget ? targetKey(rawTarget) : '';
  const targetBase = rawTarget ? exeBasename(rawTarget) : '';
  const targetDir = rawTarget ? appInstallDirPrefix(rawTarget) : '';
  if (targetExe) {
    if (hasPinnedTarget(rawTarget) || openWindowsByExe.has(targetExe)) return true;
    if (targetBase && targetBase.endsWith('.exe') && !GENERIC_SHARED_EXES.has(targetBase) && openWindowsByBase.has(targetBase)) {
      return true;
    }
    const pinnedList = flattenPinnedApps(items);
    for (const pinned of pinnedList) {
      if (!pinned?.target) continue;
      const pk = targetKey(pinned.target);
      const resolved = resolvedTargetExes.get(pk) || '';
      if (resolved && resolved === targetExe) return true;
      const idKeys = pinnedIdentityKeys.get(pk);
      if (idKeys && idKeys.has(`exe:${targetExe}`)) return true;
      const pinnedExe = resolved || (/\.exe$/i.test(pinned.target) ? pinned.target : '');
      const pinnedBase = exeBasename(pinnedExe || pinned.target);
      if (targetBase && targetBase.endsWith('.exe') && !GENERIC_SHARED_EXES.has(targetBase) && pinnedBase === targetBase) {
        return true;
      }
      if (targetDir && pinnedExe) {
        const pinnedDir = appInstallDirPrefix(pinnedExe);
        if (pinnedDir && pinnedDir === targetDir) return true;
      }
    }
  }
  const cleanName = trayNormalizeTitleToken(entry?.name);
  if (!targetExe && cleanName && cleanName.length >= 2) {
    for (const pinned of flattenPinnedApps(items)) {
      const pn = trayNormalizeTitleToken(pinned?.name);
      if (pn && pn === cleanName) return true;
    }
    for (const group of openWindowsByExe.values()) {
      const gn = trayNormalizeTitleToken(group?.appName);
      if (gn && gn === cleanName) return true;
    }
  }
  return false;
}

function computeVisibleDockTrayItems(sourceList = dockTrayItems, { respectMode = true } = {}) {
  if (respectMode && (!settings.showDockTray || settings.dockTrayMode === 'off')) return [];
  const raw = Array.isArray(sourceList) ? sourceList : [];
  if (!raw.length) return [];

  // Count total live instances (open desktop PIDs + tray entries) per multi-account chat exe
  // so 2–3 simultaneously logged-in QQ / WeChat accounts stay individually visible in the tray,
  // while single-account users still enjoy duplicate-free deduplication against pinned Dock icons.
  const openPids = new Set(openWindows.map(w => Number(w?.pid) || 0).filter(p => p > 0));
  const multiInstanceCountByBase = new Map();
  const countBase = (base, token) => {
    if (!base || !MULTI_ACCOUNT_EXES.has(base)) return;
    if (!multiInstanceCountByBase.has(base)) multiInstanceCountByBase.set(base, new Set());
    multiInstanceCountByBase.get(base).add(token);
  };
  for (const w of openWindows) {
    const b = exeBasename(w?.exe || '');
    if (b && MULTI_ACCOUNT_EXES.has(b)) countBase(b, `pid:${Number(w.pid) || w.hwnd}`);
  }
  for (const entry of raw) {
    if (!entry?.name || isTrayEntryHidden(entry)) continue;
    const b = entry.target ? exeBasename(entry.target) : '';
    if (b && MULTI_ACCOUNT_EXES.has(b)) {
      const tok = Number(entry.pid) > 0
        ? `pid:${entry.pid}`
        : (entry.hwnd ? `hwnd:${entry.hwnd}` : `name:${entry.name.trim().toLowerCase()}`);
      countBase(b, tok);
    }
  }

  const visible = [];
  const seenKeys = new Set();
  for (const entry of raw) {
    if (!entry?.name) continue;
    if (isTrayEntryHidden(entry)) continue;
    const base = entry.target ? exeBasename(entry.target) : '';
    const isMultiNow = Boolean(base && (multiInstanceCountByBase.get(base)?.size || 0) > 1);
    if (isMultiNow) {
      // Only skip if THIS specific account PID already owns a visible desktop window.
      if (Number(entry.pid) > 0 && openPids.has(Number(entry.pid))) continue;
    } else if (isTrayEntryAlreadyOnDock(entry)) {
      continue;
    }
    const dedup = isMultiNow
      ? (Number(entry.pid) > 0
        ? `pid:${entry.pid}`
        : (entry.hwnd ? `hwnd:${entry.hwnd}` : `multi:${base}:${entry.name.trim().toLowerCase()}`))
      : ((base && base.endsWith('.exe') && !GENERIC_SHARED_EXES.has(base))
        ? `exe:${base}`
        : `name:${trayNormalizeTitleToken(entry.name) || entry.name.trim().toLowerCase()}`);
    if (seenKeys.has(dedup)) continue;
    seenKeys.add(dedup);
    visible.push(entry);
  }
  const pinnedList = Array.isArray(settings.pinnedTrayApps) ? settings.pinnedTrayApps : [];
  if (pinnedList.length && visible.length > 1) {
    const pinRank = (entry) => {
      const k = trayEntryHideKey(entry);
      const nk = String(entry?.name || '').trim().toLowerCase();
      const i1 = k ? pinnedList.indexOf(k) : -1;
      if (i1 >= 0) return i1;
      const i2 = nk ? pinnedList.indexOf(nk) : -1;
      return i2 >= 0 ? i2 : 9999;
    };
    visible.sort((a, b) => pinRank(a) - pinRank(b));
  }
  return visible;
}
async function refreshDockTray(force = false) {
  if (isSettingsWindow || (!force && (!settings.showDockTray || !isForegroundActive())) || dockTrayPending || !window.dockAPI?.listSystemTrayIcons) return;
  dockTrayPending = true;
  try {
    const res = await window.dockAPI.listSystemTrayIcons();
    const next = settings.showDockTray && Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
    const sig = next.map(t => `${t.name}|${t.source}|${t.target || ''}|${t.runningHidden ? 1 : 0}|${t.icon ? 1 : 0}`).join(';');
    if (sig !== dockTraySignature) {
      dockTrayItems = next;
      dockTraySignature = sig;
      renderDock();
    }
  } catch {}
  finally { dockTrayPending = false; }
}
let windowsDirtyTimer = null;
let lastDirtyWindowsAt = 0;
let lastDirtyRunningAt = 0;
let lastDirtyTrayAt = 0;
if (!isSettingsWindow && typeof window.dockAPI?.onWindowsDirty === 'function') {
  window.dockAPI.onWindowsDirty(() => {
    clearTimeout(windowsDirtyTimer);
    windowsDirtyTimer = setTimeout(() => {
      windowsDirtyTimer = null;
      const now = Date.now();
      if (canRefreshWindows() && now - lastDirtyWindowsAt >= 420) {
        lastDirtyWindowsAt = now;
        void refreshOpenWindows();
      }
      if (canRefreshRunning() && now - lastDirtyRunningAt >= 2400) {
        lastDirtyRunningAt = now;
        void refreshRunningIndicators();
      }
      if (settings.showDockTray && window.dockAPI?.listSystemTrayIcons && isForegroundActive()) {
        clearTimeout(dockTrayDirtyTimer);
        const waitMs = Math.max(700, 2800 - (now - lastDirtyTrayAt));
        dockTrayDirtyTimer = setTimeout(() => {
          dockTrayDirtyTimer = null;
          lastDirtyTrayAt = Date.now();
          void refreshDockTray();
        }, waitMs);
      }
    }, 240);
  });
}
let drivesDirtyTimer = null;
if (!isSettingsWindow && typeof window.dockAPI?.onDrivesDirty === 'function') {
  window.dockAPI.onDrivesDirty(() => {
    if (!settings.showRemovableDrives || !isForegroundActive()) return;
    clearTimeout(drivesDirtyTimer);
    drivesDirtyTimer = setTimeout(() => {
      drivesDirtyTimer = null;
      void refreshRemovableDrives(true);
    }, 120);
  });
}
if (!isSettingsWindow && !isMirrorDock && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && typeof window.dockAPI?.onDesktopIconsToggled === 'function') {
  window.dockAPI.onDesktopIconsToggled((ev) => {
    if (ev?.ok && ev?.message && !settings.presentationMode) showToast(ev.message);
  });
}
const glassControls = [
  ['glassRadius', 'glassRadiusValue', 'px'],
  ['glassOpacity', 'glassOpacityValue', '%'],
  ['glassBlur', 'glassBlurValue', 'px'],
  ['glassHighlight', 'glassHighlightValue', '%'],
  ['glassShadow', 'glassShadowValue', '%'],
];

function applyGlassSettings() {
  const shell = document.querySelector('.dock-shell');
  document.documentElement.dataset.glassStyle = ['classic', 'acrylic', 'liquid'].includes(settings.glassStyle) ? settings.glassStyle : 'classic';
  document.documentElement.dataset.dockBg = settings.hideDockBackground ? 'none' : 'glass';
  document.documentElement.dataset.iconHoverBg = settings.iconHoverBg === true ? 'on' : 'off';
  document.documentElement.dataset.iconReflection = settings.iconReflection ? 'on' : 'off';
  document.documentElement.dataset.clickEffect = settings.clickEffect || 'bounce';
  const highlight = settings.glassHighlight / 100;
  const rawOpacity = Number(settings.glassOpacity);
  const safeOpacity = Number.isFinite(rawOpacity) ? Math.max(0, Math.min(85, rawOpacity)) : 35;
  const rawReflect = Number(settings.reflectionOpacity);
  const safeReflect = Number.isFinite(rawReflect) ? Math.max(10, Math.min(80, rawReflect)) : 38;
  const safeReflectH = Number.isFinite(Number(settings.reflectionHeight)) ? Math.max(20, Math.min(85, Number(settings.reflectionHeight))) : 56;
  const safeReflectGap = Number.isFinite(Number(settings.reflectionGap)) ? Math.max(0, Math.min(14, Number(settings.reflectionGap))) : 1;
  const safeRadius = Number.isFinite(Number(settings.glassRadius)) ? Math.max(0, Math.min(44, Number(settings.glassRadius))) : 22;
  const borderW = Number.isFinite(Number(settings.dockBorderWidth)) ? Math.max(0, Math.min(4, Math.round(Number(settings.dockBorderWidth)))) : 1;
  const borderCol = settings.dockBorderColor || 'auto';
  document.documentElement.dataset.dockBorderWidth = String(borderW);
  document.documentElement.dataset.dockBorder = borderCol === 'auto' ? 'auto' : (borderCol === 'accent' ? 'accent' : 'custom');
  const hasBgImage = Boolean(settings.dockBgImage && !settings.hideDockBackground);
  document.documentElement.dataset.dockBgImage = hasBgImage ? 'on' : 'off';
  const fit = settings.dockBgImageFit || 'cover';
  const bgImgOpacity = Number.isFinite(Number(settings.dockBgImageOpacity)) ? Math.max(10, Math.min(100, Number(settings.dockBgImageOpacity))) : 85;
  const values = {
    '--dock-radius': `${safeRadius}px`,
    '--dock-opacity': `${safeOpacity / 100}`,
    '--dock-blur': `${settings.glassBlur}px`,
    '--dock-highlight': `${highlight}`,
    '--dock-highlight-low': `${highlight * 0.3}`,
    '--dock-highlight-edge': `${highlight * 0.4}`,
    '--dock-shadow-opacity': `${settings.glassShadow / 100}`,
    '--dock-border-width': `${borderW}px`,
    '--dock-border-color': borderCol === 'auto' || borderCol === 'accent' ? 'rgb(255 255 255 / .36)' : borderCol,
    '--dock-bg-image': hasBgImage ? `url("${settings.dockBgImage}")` : 'none',
    '--dock-bg-img-size': fit === 'tile' ? 'auto' : (fit === 'stretch' ? '100% 100%' : 'cover'),
    '--dock-bg-img-repeat': fit === 'tile' ? 'repeat' : 'no-repeat',
    '--dock-bg-img-opacity': `${(bgImgOpacity / 100).toFixed(2)}`,
    '--reflection-opacity': `${safeReflect / 100}`,
    '--reflection-height': `${safeReflectH}%`,
    '--reflection-gap': `${safeReflectGap}px`,
    '--launcher-opacity': `${Math.max(25, Math.min(98, Number(settings.launcherOpacity) || 94)) / 100}`,
    '--launcher-blur': `${Math.max(0, Math.min(48, Number.isFinite(Number(settings.launcherBlur)) ? Number(settings.launcherBlur) : 36))}px`,
    '--lume-panel-radius': `${Math.max(12, Math.min(20, Math.round(safeRadius * 0.72)))}px`,
    '--lume-card-radius': `${Math.max(10, Math.min(16, Math.round(safeRadius * 0.56)))}px`,
  };
  Object.entries(values).forEach(([name, value]) => shell.style.setProperty(name, value));
  const rootStyle = document.documentElement.style;
  for (const key of ['--dock-radius', '--dock-opacity', '--dock-blur', '--dock-highlight', '--dock-shadow-opacity', '--lume-panel-radius', '--lume-card-radius']) {
    rootStyle.setProperty(key, values[key]);
  }
  if (typeof updateMiniDockPreview === 'function') updateMiniDockPreview();
  if (typeof scheduleWindhawkRefreshAndSync === 'function') scheduleWindhawkRefreshAndSync();
  if (!isSettingsWindow && !isTopBarWindow) {
    if (typeof syncDockIslandsLayout === 'function') syncDockIslandsLayout();
    scheduleReportHitRects();
    requestAnimationFrame(() => {
      if (typeof syncDockIslandsLayout === 'function') syncDockIslandsLayout();
      scheduleReportHitRects();
    });
  }
}

glassControls.forEach(([id, outputId, unit]) => {
  const input = document.querySelector(`#${id}`);
  const output = document.querySelector(`#${outputId}`);
  input.value = Number(settings[id]);
  output.textContent = `${input.value}${unit}`;
  input.addEventListener('input', () => {
    settings[id] = Number(input.value);
    output.textContent = `${input.value}${unit}`;
    applyGlassSettings();
    syncPresetButtons();
    persistPreferences();
  });
});
document.querySelector('#glassStyleSelect')?.addEventListener('change', (event) => {
  const next = ['classic', 'acrylic', 'liquid'].includes(event.currentTarget.value) ? event.currentTarget.value : 'classic';
  settings.glassStyle = next;
  applyGlassSettings();
  syncPresetButtons();
  persistPreferences();
});
document.querySelector('#hideDockBackgroundToggle')?.addEventListener('change', (event) => {
  settings.hideDockBackground = event.currentTarget.checked;
  applyGlassSettings();
  syncPreferenceControls();
  persistPreferences();
});
document.querySelector('#iconHoverBgToggle')?.addEventListener('change', (event) => {
  settings.iconHoverBg = event.currentTarget.checked;
  applyGlassSettings();
  syncPreferenceControls();
  persistPreferences();
});
document.querySelector('#iconReflectionToggle')?.addEventListener('change', (event) => {
  settings.iconReflection = event.currentTarget.checked;
  applyGlassSettings();
  syncPreferenceControls();
  persistPreferences();
});
document.querySelector('#clickEffectSelect')?.addEventListener('change', (event) => {
  const next = ['bounce', 'ripple', 'jelly', 'glow', 'spin', 'burst', 'double-bounce', 'off'].includes(event.currentTarget.value) ? event.currentTarget.value : 'bounce';
  settings.clickEffect = next;
  applyGlassSettings();
  persistPreferences();
  if (!isSettingsWindow && next !== 'off') {
    const sample = dockRow?.querySelector('.dock-item');
    if (sample) pulseDockArticle(sample);
  }
});
applyGlassSettings();

function applyTheme() {
  const theme = settings.theme === 'system' ? (systemTheme?.matches ? 'light' : 'dark') : settings.theme;
  document.documentElement.dataset.theme = theme;
  applyNativeBackdrop(theme === 'dark');
  const startBtnImg = document.querySelector('#startMenuButton img');
  if (startBtnImg && window.dockIcons?.startMenuDataUrl) {
    startBtnImg.src = window.dockIcons.startMenuDataUrl(theme !== 'light', settings.accentColor);
  }
  if (typeof updateDockWidgetVisuals === 'function') updateDockWidgetVisuals();
  if (typeof updateMiniDockPreview === 'function') updateMiniDockPreview();
  if (typeof scheduleWindhawkRefreshAndSync === 'function') scheduleWindhawkRefreshAndSync();
  if (!isSettingsWindow && !isTopBarWindow && !isMirrorDock && settings.taskbarAppearance && settings.taskbarAppearance !== 'default') {
    void window.dockAPI?.setTaskbarAppearance?.(settings.taskbarAppearance, theme === 'dark');
  }
}

let lastAppliedBackdropKey = '';
function applyNativeBackdrop(dark = document.documentElement.dataset.theme !== 'light') {
  if (!window.dockAPI?.setWindowBackdrop) {
    document.body.classList.remove('has-native-backdrop');
    return;
  }
  const mode = settings.nativeBackdrop || 'mica';
  const key = `${mode}|${dark ? '1' : '0'}`;
  if (!isSettingsWindow && lastAppliedBackdropKey === key) return;
  lastAppliedBackdropKey = key;
  void window.dockAPI.setWindowBackdrop(mode, dark).then((applied) => {
    document.body.classList.toggle('has-native-backdrop', Boolean(applied) && isSettingsWindow && mode !== 'none');
  }).catch(() => {
    document.body.classList.remove('has-native-backdrop');
  });
}

function applyLanguage({ rerender = true } = {}) {
  const resolved = i18n ? i18n.applyDOM(settings.language) : 'zh-CN';
  if (languageSelect) languageSelect.value = settings.language;
  if (displayModeSelect) {
    const primOpt = displayModeSelect.querySelector('option[value="primary"]');
    const curOpt = displayModeSelect.querySelector('option[value="cursor"]');
    const allOpt = displayModeSelect.querySelector('option[value="all"]');
    if (primOpt) primOpt.textContent = tr('display.primary');
    if (curOpt) curOpt.textContent = tr('display.cursor');
    if (allOpt) allOpt.textContent = tr('display.all');
  }
  if (!isSettingsWindow && !isMirrorDock) window.dockAPI?.setLanguage?.(resolved);
  statusCopy.textContent = tr('dock.statusPinned', { count: items.filter(item => item.type !== 'separator').length });
  if (rerender) {
    if (settings.systemInfo) updateSystemTime();
    updateMiniDockPreview();
    if (typeof refreshWindhawkPreview === 'function') refreshWindhawkPreview();
    if (typeof renderWindowSnapshots === 'function') renderWindowSnapshots();
    renderDock();
    if (settingsPanel.classList.contains('is-open')) renderManageList();
    if (groupPopoverState) renderGroupPopover();
    if (windowPopoverState) {
      const liveGroup = openWindowsByExe.get(windowPopoverState.exeKey);
      if (liveGroup) renderWindowPopover(liveGroup);
    }
  }
}

themeSelect.value = ['system', 'light', 'dark'].includes(settings.theme) ? settings.theme : 'dark';
if (languageSelect) languageSelect.value = settings.language;
if (nativeBackdropSelect) nativeBackdropSelect.value = settings.nativeBackdrop;
applyTheme();
applyLanguage({ rerender: false });
themeSelect.addEventListener('change', () => {
  settings.theme = themeSelect.value;
  applyTheme();
  syncPresetButtons();
  persistPreferences();
});
languageSelect?.addEventListener('change', () => {
  settings.language = normalizeSettings({ ...settings, language: languageSelect.value }).language;
  applyLanguage();
  persistPreferences();
  showToast(tr('toast.languageChanged'));
});
nativeBackdropSelect?.addEventListener('change', () => {
  settings.nativeBackdrop = normalizeSettings({ ...settings, nativeBackdrop: nativeBackdropSelect.value }).nativeBackdrop;
  applyNativeBackdrop();
  persistPreferences();
});
displayModeSelect?.addEventListener('change', () => {
  settings.displayMode = normalizeSettings({ ...settings, displayMode: displayModeSelect.value }).displayMode;
  persistPreferences();
  void window.dockAPI?.setDisplayMode?.(settings.displayMode);
});
function formatShortcutLabel(accelerator) {
  if (!accelerator) return '禁用快捷键';
  return accelerator.replaceAll('CommandOrControl', 'Ctrl').split('+').join(' + ');
}
function syncShortcutSelect() {
  if (!launcherShortcutSelect) return;
  const value = settings.launcherShortcut;
  const exists = [...launcherShortcutSelect.options].some(opt => opt.value === value);
  if (!exists) {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = formatShortcutLabel(value);
    launcherShortcutSelect.insertBefore(opt, launcherShortcutSelect.lastElementChild);
  }
  launcherShortcutSelect.value = value;
}
async function applyShortcutPreference(nextShortcut) {
  const clean = normalizeSettings({ ...settings, launcherShortcut: nextShortcut }).launcherShortcut;
  settings.launcherShortcut = clean;
  syncShortcutSelect();
  persistPreferences();
  if (!window.dockAPI?.setLauncherShortcut) return;
  try {
    const res = await window.dockAPI.setLauncherShortcut(clean);
    if (!res?.ok) showToast(res?.message || '快捷键注册失败，请更换组合键');
    else showToast(clean ? `启动台快捷键已设为 ${formatShortcutLabel(clean)}` : '已禁用启动台全局快捷键');
  } catch { showToast('快捷键设置失败'); }
}
launcherShortcutSelect?.addEventListener('change', () => void applyShortcutPreference(launcherShortcutSelect.value));
async function applySlotShortcutPreference(nextMode) {
  const clean = normalizeSettings({ ...settings, slotShortcutMode: nextMode }).slotShortcutMode;
  settings.slotShortcutMode = clean;
  if (slotShortcutModeSelect) slotShortcutModeSelect.value = clean;
  persistPreferences();
  if (!window.dockAPI?.setSlotShortcutMode) return;
  try {
    const res = await window.dockAPI.setSlotShortcutMode(clean);
    if (!res?.ok) {
      settings.slotShortcutMode = res?.mode || 'off';
      if (slotShortcutModeSelect) slotShortcutModeSelect.value = settings.slotShortcutMode;
      persistPreferences();
      showToast(res?.message || '数字快捷键设置失败');
    } else if (res?.message) {
      showToast(res.message);
    } else if (clean === 'off') {
      showToast(tr('toast.slotShortcutOff'));
    } else {
      const label = clean === 'win' ? 'Win + 1~9' : (clean === 'ctrl-alt' ? 'Ctrl + Alt + 1~9' : 'Alt + 1~9');
      showToast(tr('toast.slotShortcutSet', { label }));
    }
  } catch { showToast('数字快捷键设置失败'); }
}
slotShortcutModeSelect?.addEventListener('change', () => void applySlotShortcutPreference(slotShortcutModeSelect.value));
recordShortcutButton?.addEventListener('click', () => {
  recordingShortcut = !recordingShortcut;
  recordShortcutButton.textContent = recordingShortcut ? '请按键…' : '录制';
  if (recordingShortcut) showToast('请按下修饰键（Ctrl/Alt/Shift）+ 字母/数字/功能键/空格，Esc 取消');
});
document.addEventListener('keydown', (event) => {
  if (!recordingShortcut) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape') {
    recordingShortcut = false;
    if (recordShortcutButton) recordShortcutButton.textContent = '录制';
    return;
  }
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
  const mods = [];
  if (event.ctrlKey || event.metaKey) mods.push('CommandOrControl');
  if (event.altKey) mods.push('Alt');
  if (event.shiftKey) mods.push('Shift');
  if (!mods.length) { showToast('请至少配合 Ctrl、Alt 或 Shift 键'); return; }
  let key = '';
  if (event.code === 'Space') key = 'Space';
  else if (event.code === 'Tab') key = 'Tab';
  else if (/^Key([A-Z])$/.test(event.code)) key = event.code.slice(3);
  else if (/^Digit([0-9])$/.test(event.code)) key = event.code.slice(5);
  else if (/^F([1-9]|1[0-2])$/.test(event.code)) key = event.code;
  else { showToast('不支持该按键，请使用字母、数字、F1–F12 或空格'); return; }
  recordingShortcut = false;
  if (recordShortcutButton) recordShortcutButton.textContent = '录制';
  void applyShortcutPreference([...mods, key].join('+'));
}, true);
dockPositionSelect?.addEventListener('change', () => {
  settings.dockPosition = normalizeSettings({ ...settings, dockPosition: dockPositionSelect.value }).dockPosition;
  persistPreferences();
  applyDockPreferences();
  dockMotion.refresh();
});
let lastDisplayTopologySig = '';
let pendingHotplugSnapshot = null;
window.dockAPI?.onDisplaysChanged?.((snapshot) => {
  knownDisplays = Array.isArray(snapshot?.displays) ? snapshot.displays : [];
  renderDisplayOptions();
  const sig = knownDisplays
    .map(d => `${d.id}:${d.bounds?.width || 0}x${d.bounds?.height || 0}`)
    .sort()
    .join('|');
  if (lastDisplayTopologySig && sig && sig !== lastDisplayTopologySig && !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !isMirrorDock) {
    const snaps = typeof readWindowSnapshots === 'function' ? readWindowSnapshots() : [];
    const banner = document.querySelector('#displaySnapshotBanner');
    const txt = document.querySelector('#displaySnapshotBannerText');
    if (snaps.length && banner) {
      pendingHotplugSnapshot = snaps[0];
      if (txt) {
        txt.textContent = activeLocale() === 'en-US'
          ? `Display layout changed (${knownDisplays.length} monitor(s)) · Restore "${snaps[0].name}"?`
          : `检测到显示器变化（当前 ${knownDisplays.length} 屏）· 是否一键恢复窗口快照「${snaps[0].name}」？`;
      }
      banner.hidden = false;
      scheduleSyncDockTightSpan();
      scheduleReportHitRects();
    }
  }
  if (sig) lastDisplayTopologySig = sig;
});
document.querySelector('#displaySnapshotRestoreBtn')?.addEventListener('click', async () => {
  const banner = document.querySelector('#displaySnapshotBanner');
  if (banner) banner.hidden = true;
  scheduleSyncDockTightSpan();
  scheduleReportHitRects();
  const snap = pendingHotplugSnapshot || (typeof readWindowSnapshots === 'function' ? readWindowSnapshots()[0] : null);
  if (!snap || !Array.isArray(snap.entries)) return;
  const res = await window.dockAPI?.restoreWindowSnapshot?.(snap.entries).catch(() => null);
  showToast(res?.message || `已恢复布局快照「${snap.name}」`);
});
document.querySelector('#displaySnapshotDismissBtn')?.addEventListener('click', () => {
  const banner = document.querySelector('#displaySnapshotBanner');
  if (banner) banner.hidden = true;
  scheduleSyncDockTightSpan();
  scheduleReportHitRects();
});
document.querySelectorAll('[data-preset]').forEach(button => {
  button.addEventListener('click', () => applyAppearancePreset(button.dataset.preset));
  button.addEventListener('mouseenter', () => {
    const preset = APPEARANCE_PRESETS[button.dataset.preset];
    if (preset) updateMiniDockPreview({ ...PRESET_EXTRAS, ...preset }, preset.label);
  });
  button.addEventListener('mouseleave', () => updateMiniDockPreview());
  button.addEventListener('focus', () => {
    const preset = APPEARANCE_PRESETS[button.dataset.preset];
    if (preset) updateMiniDockPreview({ ...PRESET_EXTRAS, ...preset }, preset.label);
  });
  button.addEventListener('blur', () => updateMiniDockPreview());
});
document.querySelector('#saveCustomThemeBtn')?.addEventListener('click', () => saveCurrentCustomTheme());
document.querySelector('#autoDayNightThemeToggle')?.addEventListener('change', (event) => {
  settings.autoDayNightTheme = event.currentTarget.checked;
  persistPreferences();
  syncPreferenceControls();
  syncDayNightTimer();
  if (settings.autoDayNightTheme) {
    evaluateDayNightTheme({ force: true, persist: true });
    showToast('已开启昼夜智能外观切换');
  }
});
document.querySelector('#dayNightModeSelect')?.addEventListener('change', (event) => {
  settings.dayNightMode = event.currentTarget.value === 'schedule' ? 'schedule' : 'system';
  persistPreferences();
  syncPreferenceControls();
  syncDayNightTimer();
  if (settings.autoDayNightTheme) evaluateDayNightTheme({ force: true, persist: true });
});
document.querySelector('#dayThemeIdSelect')?.addEventListener('change', (event) => {
  settings.dayThemeId = boundedString(event.currentTarget.value, 80) || 'macos-light';
  persistPreferences();
  if (settings.autoDayNightTheme) evaluateDayNightTheme({ force: true, persist: true });
});
document.querySelector('#nightThemeIdSelect')?.addEventListener('change', (event) => {
  settings.nightThemeId = boundedString(event.currentTarget.value, 80) || 'macos-dark';
  persistPreferences();
  if (settings.autoDayNightTheme) evaluateDayNightTheme({ force: true, persist: true });
});
document.querySelector('#dayStartHourSelect')?.addEventListener('change', (event) => {
  settings.dayStartHour = Math.max(0, Math.min(23, Number(event.currentTarget.value) || 7));
  persistPreferences();
  if (settings.autoDayNightTheme) evaluateDayNightTheme({ force: true, persist: true });
});
document.querySelector('#nightStartHourSelect')?.addEventListener('change', (event) => {
  settings.nightStartHour = Math.max(0, Math.min(23, Number(event.currentTarget.value) || 19));
  persistPreferences();
  if (settings.autoDayNightTheme) evaluateDayNightTheme({ force: true, persist: true });
});
systemTheme?.addEventListener?.('change', () => {
  if (settings.autoDayNightTheme && settings.dayNightMode === 'system') {
    evaluateDayNightTheme({ force: true, persist: !isSettingsWindow });
    return;
  }
  if (settings.theme === 'system') applyTheme();
});
if (settings.autoDayNightTheme) {
  evaluateDayNightTheme({ force: true, persist: !isSettingsWindow && !isTopBarWindow && !isMirrorDock });
  syncDayNightTimer();
}

function formatDockClockParts(now = new Date()) {
  const locale = activeLocale();
  const isEn = locale === 'en-US';
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const hmText = `${hh}:${mm}`;
  const weekdayZh = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()];
  const shortDate = isEn
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(now)
    : `${now.getMonth() + 1}/${now.getDate()}`;
  const dateWeekday = isEn
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', weekday: 'short' }).format(now)
    : `${now.getMonth() + 1}/${now.getDate()} ${weekdayZh}`;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const clockWidth = Number.isFinite(Number(settings.dockClockWidth)) ? settings.dockClockWidth : 84;
  const clockHeight = Number.isFinite(Number(settings.dockClockHeight)) ? settings.dockClockHeight : 60;
  const compact = vertical || clockWidth < 74;
  const style = settings.dockClockStyle || 'time-date';
  let timeText = hmText;
  let subText = '';
  let subIsSeconds = false;
  if (style === 'time-seconds') {
    if (vertical) {
      timeText = hmText;
      subText = `:${ss}`;
      subIsSeconds = true;
    } else {
      timeText = `${hh}:${mm}:${ss}`;
      subText = clockHeight < 46 ? '' : (compact ? shortDate : dateWeekday);
    }
  } else if (style === 'time-date') {
    subText = compact ? shortDate : dateWeekday;
  }
  const fullDate = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  const labelText = isEn ? shortDate : `${now.getMonth() + 1}月${now.getDate()}日 ${weekdayZh}`;
  const titleText = isEn
    ? `${fullDate} ${hmText}:${ss} · Click for mini calendar · Right-click for styles & fonts`
    : `${fullDate} ${hmText}:${ss} · 左键弹出农历迷你月历 / 右键切换样式与字体`;
  return { style, hmText, timeText, subText, subIsSeconds, labelText, titleText, dateWeekday, fullDate };
}

function updateSystemTime() {
  const now = new Date();
  const locale = activeLocale();
  const isEn = locale === 'en-US';
  const clock = formatDockClockParts(now);
  const formatted = `${clock.dateWeekday} ${clock.hmText}`;
  if (systemTime) systemTime.textContent = formatted;
  const tbClockBtn = document.querySelector('#tbClockBtn');
  if (tbClockBtn) tbClockBtn.textContent = formatted;
  const titleText = isEn ? `${clock.fullDate} (Click for mini calendar)` : `${clock.fullDate}（点击弹出农历迷你月历）`;
  if (systemTime) systemTime.title = titleText;
  if (tbClockBtn) tbClockBtn.title = titleText;
  const dockClockBtn = document.querySelector('#dockClockBtn');
  if (dockClockBtn) {
    const timeEl = document.querySelector('#dockClockTime');
    const subEl = document.querySelector('#dockClockSub');
    const labelEl = document.querySelector('#dockClockLabel');
    if (timeEl && timeEl.textContent !== clock.timeText) timeEl.textContent = clock.timeText;
    if (subEl) {
      if (subEl.textContent !== clock.subText) subEl.textContent = clock.subText;
      subEl.hidden = !clock.subText;
      subEl.classList.toggle('is-seconds', Boolean(clock.subIsSeconds));
    }
    if (labelEl && labelEl.textContent !== clock.labelText) labelEl.textContent = clock.labelText;
    dockClockBtn.setAttribute('aria-label', clock.titleText);
    const tileEl = dockClockBtn.closest('.dock-clock-item');
    if (tileEl) tileEl.title = clock.titleText;
  }
  const dwTime = document.querySelector('#dwidgetClockTime');
  const dwDate = document.querySelector('#dwidgetClockDate');
  if (dwTime && dwTime.textContent !== clock.timeText) dwTime.textContent = clock.timeText;
  if (dwDate && dwDate.textContent !== clock.dateWeekday) dwDate.textContent = clock.dateWeekday;
}
systemTime?.addEventListener('click', () => void toggleCalendarFlyout());
document.querySelector('#winxStatus')?.addEventListener('click', () => void window.dockAPI?.openWinXMenu?.());
document.querySelector('#taskViewStatus')?.addEventListener('click', () => void window.dockAPI?.openTaskView?.());

function lyricsLines() {
  return String(settings.lyricsText || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function renderLyrics({ reset = false } = {}) {
  const lines = lyricsLines();
  if (reset || lyricsIndex >= lines.length) lyricsIndex = 0;
  const hasLyrics = Boolean(settings.lyricsBar && lines.length);
  lyricsStatus.hidden = !hasLyrics;
  lyricsMeta.textContent = [settings.lyricsTitle, settings.lyricsArtist].filter(Boolean).join(' · ');
  lyricsMeta.hidden = !lyricsMeta.textContent;
  lyricsLine.textContent = lines[lyricsIndex] || '在设置中添加歌词';
  lyricsStatus.title = settings.lyricsTitle ? `${settings.lyricsTitle}${settings.lyricsArtist ? ` · ${settings.lyricsArtist}` : ''}` : '状态栏歌词';
  document.querySelector('.dock-shell').classList.toggle('has-lyrics', hasLyrics);
  if (!settings.topBar) scheduleSyncDockTightSpan();
  if (typeof renderFloatingLyrics === 'function') renderFloatingLyrics();
  clearInterval(lyricsTimer);
  lyricsTimer = null;
  if (!isSettingsWindow && (hasLyrics || (settings.floatingLyrics && lines.length > 0)) && isForegroundActive() && settings.lyricsAutoPlay && lines.length > 1) {
    lyricsTimer = setInterval(() => {
      lyricsIndex = (lyricsIndex + 1) % lines.length;
      lyricsLine.classList.remove('is-changing');
      requestAnimationFrame(() => {
        lyricsLine.classList.add('is-changing');
        lyricsLine.textContent = lines[lyricsIndex];
        if (typeof renderFloatingLyrics === 'function') renderFloatingLyrics();
      });
    }, Math.max(1, Number(settings.lyricsInterval) || 4) * 1000);
  }
}

lyricsStatus.addEventListener('click', () => {
  openLyricsDialog();
});

function openLyricsDialog() {
  const form = lyricsForm;
  form.elements.title.value = settings.lyricsTitle || '';
  form.elements.artist.value = settings.lyricsArtist || '';
  form.elements.lyrics.value = settings.lyricsText || '';
  form.elements.autoPlay.checked = settings.lyricsAutoPlay !== false;
  form.elements.interval.value = Math.max(1, Math.min(12, Number(settings.lyricsInterval) || 4));
  document.querySelector('#lyricsIntervalValue').textContent = `${form.elements.interval.value} 秒`;
  document.querySelector('#lyricsError').textContent = '';
  lyricsDialog.showModal();
}

document.querySelector('#editLyricsButton').addEventListener('click', openLyricsDialog);
document.querySelector('#closeLyricsButton').addEventListener('click', () => lyricsDialog.close());
document.querySelector('#cancelLyricsButton').addEventListener('click', () => lyricsDialog.close());
document.querySelector('#lyricsInterval').addEventListener('input', (event) => {
  document.querySelector('#lyricsIntervalValue').textContent = `${event.currentTarget.value} 秒`;
});
lyricsForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(lyricsForm);
  const text = String(data.get('lyrics') || '').trim();
  if (!text) {
    document.querySelector('#lyricsError').textContent = '请先输入至少一行歌词';
    return;
  }
  settings.lyricsTitle = String(data.get('title') || '').trim();
  settings.lyricsArtist = String(data.get('artist') || '').trim();
  settings.lyricsText = text;
  settings.lyricsAutoPlay = data.get('autoPlay') === 'on';
  settings.lyricsInterval = Number(data.get('interval')) || 4;
  lyricsIndex = 0;
  persistPreferences();
  renderLyrics({ reset: true });
  lyricsDialog.close();
  showToast('状态栏歌词已保存');
});

let lastBatterySnap = null;
function renderBattery(battery) {
  lastBatterySnap = battery && Number.isFinite(battery.level)
    ? { level: Math.max(0, Math.min(100, Math.round(battery.level))), charging: Boolean(battery.charging) }
    : null;
  if (typeof updateDockWidgetVisuals === 'function') updateDockWidgetVisuals();
  if (!settings.systemInfo || !lastBatterySnap) {
    batteryStatus.hidden = true;
    return;
  }
  batteryStatus.hidden = false;
  batteryStatus.style.setProperty('--battery-level', `${lastBatterySnap.level}%`);
  batteryStatus.classList.toggle('charging', lastBatterySnap.charging);
  batteryStatus.title = lastBatterySnap.charging ? `电量 ${lastBatterySnap.level}% · 正在充电` : `电量 ${lastBatterySnap.level}%`;
  batteryStatus.setAttribute('aria-label', batteryStatus.title);
  batteryStatus.textContent = `${lastBatterySnap.level}%`;
  scheduleReportHitRects();
}

async function refreshBattery() {
  const needsBattery = settings.systemInfo || settings.dockWidgetBattery;
  if (isSettingsWindow || !needsBattery || !isForegroundActive() || batteryPending || !window.dockAPI?.getBattery) return;
  batteryPending = true;
  try {
    const battery = await window.dockAPI.getBattery();
    if ((settings.systemInfo || settings.dockWidgetBattery) && isForegroundActive()) renderBattery(battery);
  } catch { renderBattery(null); }
  finally { batteryPending = false; }
}

const sysMonitorStatus = document.querySelector('#sysMonitorStatus');
let sysMonitorTimer = null;
let sysMonitorPending = false;

function formatCompactRate(bps) {
  const n = Math.max(0, Number(bps) || 0);
  if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(1)}G`;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)}M`;
  if (n >= 1024) return `${Math.round(n / 1024)}K`;
  return `${Math.round(n)}B`;
}

function hasAnySystemWidget() {
  return Boolean(settings.dockWidgetCpu || settings.dockWidgetRam || settings.dockWidgetNet || settings.dockWidgetDisk || (settings.desktopWidgets && settings.desktopWidgetPerf));
}

function dockWidgetVisualPayload(kind) {
  const style = settings.dockWidgetStyle || 'ring';
  const dark = document.documentElement.dataset.theme !== 'light';
  const snap = recordPerfSample._lastSnap;
  const hist = recordPerfSample._history || [];
  if (kind === 'cpu') {
    const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.cpuPercent) || 0)));
    return {
      src: window.dockIcons?.widgetCpuDataUrl?.({ percent: pct, style, dark }) || '',
      label: `CPU ${pct}%`,
      title: `CPU 占用 ${pct}%（左键查看性能曲线 / 右键更多操作）`,
    };
  }
  if (kind === 'ram') {
    const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.memPercent) || 0)));
    const detail = snap?.memTotalGb ? `${snap.memUsedGb}/${snap.memTotalGb} GB` : `${pct}%`;
    return {
      src: window.dockIcons?.widgetRamDataUrl?.({ percent: pct, style, dark }) || '',
      label: `内存 ${pct}%`,
      title: `物理内存 ${detail} (${pct}%)（左键查看性能曲线 / 右键更多操作）`,
    };
  }
  if (kind === 'net') {
    const down = formatCompactRate(snap?.netDownBps || 0);
    const up = formatCompactRate(snap?.netUpBps || 0);
    return {
      src: window.dockIcons?.widgetNetDataUrl?.({ downText: down, upText: up, history: hist, style, dark }) || '',
      label: `↓${down} ↑${up}`,
      title: `实时网速：下载 ${down}/s · 上传 ${up}/s（左键查看实时曲线 / 右键更多操作）`,
    };
  }
  if (kind === 'disk') {
    const pct = Math.max(0, Math.min(100, Math.round(Number(snap?.diskPercent) || 0)));
    const drive = snap?.diskDrive || 'C:';
    const freeGb = Number(snap?.diskFreeGb) || 0;
    const totalGb = Number(snap?.diskTotalGb) || 0;
    return {
      src: window.dockIcons?.widgetDiskDataUrl?.({ percent: pct, freeGb, totalGb, drive, style, dark }) || '',
      label: `${drive} ${pct}%`,
      title: totalGb > 0
        ? `${drive} 磁盘已用 ${pct}% · 剩余 ${freeGb}/${totalGb} GB（左键打开磁盘 / 右键更多）`
        : `${drive} 磁盘空间（左键打开磁盘 / 右键更多）`,
    };
  }
  if (kind === 'battery') {
    const supported = Boolean(lastBatterySnap);
    const level = lastBatterySnap?.level ?? 100;
    const charging = Boolean(lastBatterySnap?.charging);
    return {
      src: window.dockIcons?.widgetBatteryDataUrl?.({ level, charging, supported, style, dark }) || '',
      label: supported ? (charging ? `⚡${level}%` : `电量 ${level}%`) : '电源',
      title: supported
        ? `电池电量 ${level}%${charging ? '（正在充电）' : ''}（左键电源设置 / 右键更多）`
        : '交流电源 / 电池状态（左键电源设置 / 右键更多）',
    };
  }
  if (kind === 'volume') {
    const vol = typeof currentVolumeState !== 'undefined' && currentVolumeState ? currentVolumeState : { percent: 50, muted: false };
    const pct = Math.max(0, Math.min(100, Math.round(Number(vol.percent) || 0)));
    const muted = Boolean(vol.muted);
    return {
      src: window.dockIcons?.widgetVolumeDataUrl?.({ percent: pct, muted, style, dark }) || '',
      label: muted ? '静音' : `音量 ${pct}%`,
      title: muted
        ? '系统已静音（滚轮调音量 / 中键取消静音 / 左键音量面板）'
        : `系统音量 ${pct}%（滚轮调音量 / 中键静音 / 左键音量面板）`,
    };
  }
  if (kind === 'clock') {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return {
      src: window.dockIcons?.widgetClockDataUrl?.({ now, style, dark }) || '',
      label: `${hh}:${mm}`,
      title: `实时时钟 ${hh}:${mm}:${ss}（左键展开月历 / 右键更多）`,
    };
  }
  const city = String(settings.weatherCity || '').trim();
  const cached = lastWeatherSnap || (typeof readCachedWeather === 'function' ? readCachedWeather() : null);
  const matched = city && cached && cached.queryCity && cached.queryCity.toLowerCase() === city.toLowerCase() ? cached : null;
  const tempText = matched ? formatWeatherTemp(matched.tempC) : '--°';
  const wIcon = matched?.icon || '⛅';
  const cityShort = matched?.city || city;
  return {
    src: window.dockIcons?.widgetWeatherDataUrl?.({ tempText, icon: wIcon, city: cityShort, style, dark }) || '',
    label: matched ? `${cityShort} ${tempText}` : (city ? `${city} 天气` : '天气（点此配置）'),
    title: matched
      ? `${matched.city} · ${matched.condition} · ${tempText}（左键看详情 / 右键刷新）`
      : (city ? `${city} · 左键查看或刷新实时天气` : '未配置城市 · 点击填写城市开启实时天气'),
  };
}

function buildDockWidgetsMarkup() {
  const active = [];
  if (settings.dockWidgetCpu) active.push('cpu');
  if (settings.dockWidgetRam) active.push('ram');
  if (settings.dockWidgetNet) active.push('net');
  if (settings.dockWidgetDisk) active.push('disk');
  if (settings.dockWidgetBattery) active.push('battery');
  if (settings.dockWidgetVolume) active.push('volume');
  if (settings.dockWidgetClock) active.push('clock');
  if (settings.dockWidgetWeather) active.push('weather');
  if (!active.length) return '';
  const itemsMarkup = active.map((kind) => {
    const info = dockWidgetVisualPayload(kind);
    return `<article class="dock-item dock-widget-item" data-widget-kind="${kind}" title="${escapeHtml(info.title)}">
    <button class="dock-icon" type="button" aria-label="${escapeHtml(info.title)}"><img src="${escapeHtml(info.src)}" alt="" draggable="false" /></button>
    <span class="dock-label">${escapeHtml(info.label)}</span>
  </article>`;
  }).join('');
  return `<article class="dock-item dock-separator dock-widget-divider" data-sep-role="widget" role="separator" aria-label="实时仪表盘分隔线"><span></span></article>` + itemsMarkup;
}

function updateDockWidgetVisuals() {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow || !dockRow) return;
  const nodes = dockRow.querySelectorAll('.dock-widget-item[data-widget-kind]');
  if (!nodes.length) return;
  for (const node of nodes) {
    const kind = node.dataset.widgetKind;
    if (!kind) continue;
    const info = dockWidgetVisualPayload(kind);
    node.title = info.title;
    const btn = node.querySelector('.dock-icon');
    const img = btn?.querySelector('img');
    const lbl = node.querySelector('.dock-label');
    if (btn) btn.setAttribute('aria-label', info.title);
    if (img && info.src && img.src !== info.src) img.src = info.src;
    if (lbl && lbl.textContent !== info.label) lbl.textContent = info.label;
  }
}

function renderSystemMonitor(snap) {
  if (snap?.supported) recordPerfSample(snap);
  updateDockWidgetVisuals();
  if (!sysMonitorStatus) return;
  const visible = Boolean(!isSettingsWindow && settings.showSystemMonitor && snap?.supported);
  sysMonitorStatus.hidden = !visible;
  const hadSysmon = dockShell.classList.contains('has-sysmon');
  dockShell.classList.toggle('has-sysmon', visible);
  if (hadSysmon !== visible && !settings.topBar) scheduleSyncDockTightSpan();
  if (!visible) return;
  const down = formatCompactRate(snap.netDownBps);
  const up = formatCompactRate(snap.netUpBps);
  sysMonitorStatus.textContent = `CPU ${snap.cpuPercent}% · MEM ${snap.memPercent}% · ↓${down} ↑${up}`;
  sysMonitorStatus.title = `CPU ${snap.cpuPercent}% | 内存 ${snap.memUsedGb}/${snap.memTotalGb} GB (${snap.memPercent}%) | 下载 ${down}/s · 上传 ${up}/s（点击展开实时性能小卡）`;
  scheduleReportHitRects();
}

async function refreshSystemMonitor() {
  const needsMonitor = settings.showSystemMonitor || hasAnySystemWidget();
  if (isSettingsWindow || isTopBarWindow || isSnapZonesWindow || !needsMonitor || !isForegroundActive() || sysMonitorPending || !window.dockAPI?.getSystemMonitor) return;
  sysMonitorPending = true;
  try {
    const snap = await window.dockAPI.getSystemMonitor();
    if ((settings.showSystemMonitor || hasAnySystemWidget()) && isForegroundActive()) renderSystemMonitor(snap);
  } catch {}
  finally { sysMonitorPending = false; }
}

function syncSystemMonitorTimer() {
  clearInterval(sysMonitorTimer);
  sysMonitorTimer = null;
  const needsMonitor = settings.showSystemMonitor || hasAnySystemWidget();
  if (isSettingsWindow || isTopBarWindow || isSnapZonesWindow || !needsMonitor || !isForegroundActive() || !window.dockAPI?.getSystemMonitor) {
    if (sysMonitorStatus) sysMonitorStatus.hidden = true;
    const hadSysmon = dockShell.classList.contains('has-sysmon');
    dockShell.classList.remove('has-sysmon');
    if (hadSysmon && !settings.topBar) scheduleSyncDockTightSpan();
    return;
  }
  void refreshSystemMonitor();
  sysMonitorTimer = setInterval(() => void refreshSystemMonitor(), 2000);
}

sysMonitorStatus?.addEventListener('click', () => void togglePerfFlyout());

const WEATHER_CACHE_KEY = 'lume-dock-weather-cache-v1';
let weatherTimer = null;
let weatherPending = false;
let lastWeatherSnap = null;

var widgetClockTimer = null;
var audioMeterTimer = null;
var audioMeterPending = false;
function syncSystemInfoTimers() {
  clearInterval(timeTimer);
  clearInterval(batteryTimer);
  clearInterval(widgetClockTimer);
  timeTimer = null;
  batteryTimer = null;
  widgetClockTimer = null;
  syncSystemMonitorTimer();
  syncWeatherTimer();
  if (typeof syncAudioMeterTimer === 'function') syncAudioMeterTimer();
  const needsClock = !isSettingsWindow && !isTopBarWindow && !isSnapZonesWindow && isForegroundActive() && (settings.systemInfo || settings.showDockClock || (settings.desktopWidgets && settings.desktopWidgetClock));
  if (needsClock) {
    updateSystemTime();
    const intervalMs = settings.showDockClock && settings.dockClockStyle === 'time-seconds' ? 1_000 : 15_000;
    timeTimer = setInterval(updateSystemTime, intervalMs);
  }
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && isForegroundActive() && settings.dockWidgetClock) {
    updateDockWidgetVisuals();
    widgetClockTimer = setInterval(() => updateDockWidgetVisuals(), 1_000);
  }
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && isForegroundActive() && settings.dockWidgetVolume && typeof refreshSystemVolumeUI === 'function') {
    void refreshSystemVolumeUI();
  }
  const needsBattery = !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && isForegroundActive() && (settings.systemInfo || settings.dockWidgetBattery);
  if (!needsBattery) {
    batteryStatus.hidden = true;
    return;
  }
  if (!settings.systemInfo) batteryStatus.hidden = true;
  void refreshBattery();
  batteryTimer = setInterval(() => void refreshBattery(), 60_000);
  scheduleReportHitRects();
}

syncSystemInfoTimers();
document.addEventListener('visibilitychange', () => {
  syncSystemInfoTimers();
  renderLyrics();
});
window.addEventListener('beforeunload', () => {
  clearInterval(timeTimer);
  clearInterval(batteryTimer);
  clearInterval(widgetClockTimer);
  clearInterval(dayNightTimer);
  clearInterval(sysMonitorTimer);
  clearInterval(lyricsTimer);
  clearInterval(audioMeterTimer);
});
let lastVolumeWheelAt = 0;
function handleVolumeWheel(event) {
  if (!window.dockAPI?.adjustVolume && !window.dockAPI?.setSystemVolume) return;
  const now = Date.now();
  if (now - lastVolumeWheelAt < 70) return;
  lastVolumeWheelAt = now;
  event.preventDefault();
  event.stopPropagation();
  const delta = event.deltaY < 0 ? 1 : -1;
  if (window.dockAPI?.adjustVolume) {
    void Promise.resolve(window.dockAPI.adjustVolume(delta, false)).then(() => void refreshSystemVolumeUI());
  }
}
const soundStatusEl = document.querySelector('#soundStatus');
soundStatusEl.addEventListener('click', () => void toggleVolumeFlyout());
soundStatusEl.addEventListener('wheel', handleVolumeWheel, { passive: false });
soundStatusEl.addEventListener('auxclick', (event) => {
  if (event.button === 1 && window.dockAPI?.adjustVolume) {
    event.preventDefault();
    void Promise.resolve(window.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
  }
});
mediaStatus?.addEventListener('wheel', handleVolumeWheel, { passive: false });
document.querySelector('#wifiStatus')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:network-wifi'));
document.querySelector('#bluetoothStatus')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:bluetooth'));
document.querySelector('#displayStatus')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:display'));

// === v0.28.0 / v0.29.0: Dynamic Island HUD 2.0 (Expandable Card, WASAPI Audio Beat EQ, Floating Lyrics) ===
let dynamicIslandTimer = null;
let dynamicIslandHover = false;
let islandExpanded = false;
let lastIslandMediaKey = '';
let lastIslandVolKey = '';

function paintIslandVolumeControls() {
  const slider = document.querySelector('#islandVolSlider');
  const valEl = document.querySelector('#islandVolVal');
  const muteBtn = document.querySelector('#islandMuteBtn');
  const pct = Math.max(0, Math.min(100, Math.round(Number(currentVolumeState?.percent) || 50)));
  const muted = Boolean(currentVolumeState?.muted) || pct === 0;
  if (slider && document.activeElement !== slider) slider.value = String(pct);
  if (valEl) valEl.textContent = muted ? '静音' : `${pct}%`;
  if (muteBtn) muteBtn.textContent = muted ? '🔇' : (pct < 45 ? '🔉' : '🔊');
}

function setIslandExpanded(expanded) {
  const hud = document.querySelector('#dynamicIslandHud');
  const drawer = document.querySelector('#islandExpandedDrawer');
  islandExpanded = Boolean(expanded) && Boolean(hud && !hud.hidden);
  if (hud) hud.classList.toggle('is-expanded', islandExpanded);
  if (drawer) drawer.hidden = !islandExpanded;
  if (islandExpanded) {
    clearTimeout(dynamicIslandTimer);
    dynamicIslandTimer = null;
    paintIslandVolumeControls();
    if (typeof refreshSystemVolumeUI === 'function') void refreshSystemVolumeUI();
    if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
      void window.dockAPI?.setTopBarHeight?.(184);
    }
  } else if (hud && !hud.hidden) {
    if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
      void window.dockAPI?.setTopBarHeight?.(110);
    }
    clearTimeout(dynamicIslandTimer);
    dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 2200);
  }
  scheduleReportHitRects();
}

function clearAudioReactiveVars() {
  const hud = document.querySelector('#dynamicIslandHud');
  if (hud) {
    hud.classList.remove('is-audio-reactive');
    for (let i = 1; i <= 4; i++) hud.style.removeProperty(`--eq${i}`);
  }
  document.querySelectorAll('.dock-item.is-media-spinning').forEach(el => {
    el.style.setProperty('--media-beat', '0');
  });
  if (dock) {
    dock.classList.remove('is-aurora-playing');
    dock.style.removeProperty('--dock-aurora-level');
    dock.style.removeProperty('--dock-aurora-bass');
    dock.style.removeProperty('--dock-aurora-mid');
    dock.style.removeProperty('--dock-aurora-high');
  }
}

async function pollAudioMeterTick() {
  if (audioMeterPending || !window.dockAPI?.getAudioMeter) return;
  audioMeterPending = true;
  try {
    const snap = await window.dockAPI.getAudioMeter();
    if (!snap?.supported || !Array.isArray(snap.bars) || snap.bars.length < 4) return;
    const hud = document.querySelector('#dynamicIslandHud');
    if (hud && !hud.hidden && hud.classList.contains('is-media-playing') && settings.audioReactiveIsland !== false) {
      hud.classList.add('is-audio-reactive');
      for (let i = 0; i < 4; i++) {
        const pct = Math.max(16, Math.min(100, Math.round(Number(snap.bars[i]) || 20)));
        hud.style.setProperty(`--eq${i + 1}`, `${pct}%`);
      }
    }
    const beat = Math.max(0, Math.min(1, Number(snap.peak) || 0));
    if (settings.audioReactiveIsland !== false) {
      document.querySelectorAll('.dock-item.is-media-spinning').forEach(el => {
        el.style.setProperty('--media-beat', beat.toFixed(3));
      });
    }
    if (dock && !isSettingsWindow && !isTopBarWindow && settings.audioReactiveDock === true) {
      const playing = Boolean(window.lumeMediaPlaying) || beat > 0.02;
      dock.classList.toggle('is-aurora-playing', playing);
      if (playing) {
        dock.style.setProperty('--dock-aurora-level', beat.toFixed(3));
        dock.style.setProperty('--dock-aurora-bass', (Math.max(0, Math.min(100, Number(snap.bars[0]) || 0)) / 100).toFixed(3));
        dock.style.setProperty('--dock-aurora-mid', (Math.max(0, Math.min(100, Number(snap.bars[1]) || 0)) / 100).toFixed(3));
        dock.style.setProperty('--dock-aurora-high', (Math.max(0, Math.min(100, Number(snap.bars[3]) || 0)) / 100).toFixed(3));
      }
    }
  } catch {}
  finally { audioMeterPending = false; }
}

function syncAudioMeterTimer() {
  clearInterval(audioMeterTimer);
  audioMeterTimer = null;
  const hud = document.querySelector('#dynamicIslandHud');
  const hudPlaying = Boolean(hud && !hud.hidden && hud.classList.contains('is-media-playing'));
  const dockVinylSpinning = Boolean(!isSettingsWindow && !isTopBarWindow && document.querySelector('.dock-item.is-media-spinning'));
  const dockAuroraActive = Boolean(!isSettingsWindow && !isTopBarWindow && settings.audioReactiveDock === true && Boolean(window.lumeMediaPlaying));
  const islandActive = settings.audioReactiveIsland !== false && (hudPlaying || (Boolean(window.lumeMediaPlaying) && dockVinylSpinning));
  const shouldPoll = !isSettingsWindow
    && isForegroundActive()
    && typeof window.dockAPI?.getAudioMeter === 'function'
    && (islandActive || dockAuroraActive);
  if (!shouldPoll) {
    clearAudioReactiveVars();
    return;
  }
  void pollAudioMeterTick();
  audioMeterTimer = setInterval(() => void pollAudioMeterTick(), 130);
}

let activeSyncedLrcEntries = [];
let lastSyncedLrcTrackKey = '';
let syncedLrcTicker = null;

function getCurrentSyncedLyricPair() {
  if (!mediaState?.active || !activeSyncedLrcEntries.length || !window.lumeLrcSync) {
    return { current: '', next: '' };
  }
  const posMs = window.lumeLrcSync.estimatePositionMs(mediaState);
  return window.lumeLrcSync.findActiveLine(activeSyncedLrcEntries, posMs);
}

async function syncLyricsForCurrentTrack({ force = false } = {}) {
  if (!mediaState?.active || !window.lumeLrcSync) {
    activeSyncedLrcEntries = [];
    lastSyncedLrcTrackKey = '';
    syncSyncedLrcTicker();
    return;
  }
  const key = window.lumeLrcSync.trackCacheKey(mediaState.title, mediaState.artist);
  if (!force && key === lastSyncedLrcTrackKey) return;
  lastSyncedLrcTrackKey = key;
  const cached = !force ? window.lumeLrcSync.readCachedLyrics(mediaState.title, mediaState.artist) : null;
  if (cached) {
    activeSyncedLrcEntries = window.lumeLrcSync.parseLrc(cached.syncedLyrics || '');
    renderFloatingLyrics();
    syncSyncedLrcTicker();
    return;
  }
  if (!window.dockAPI?.fetchSyncedLyrics || (!settings.localLyricsDir && !settings.onlineLyricsEnabled)) {
    activeSyncedLrcEntries = [];
    syncSyncedLrcTicker();
    return;
  }
  const durSec = Number(mediaState.durationMs) > 0 ? Math.round(Number(mediaState.durationMs) / 1000) : null;
  const res = await window.dockAPI.fetchSyncedLyrics(
    mediaState.title || '',
    mediaState.artist || '',
    durSec,
    settings.localLyricsDir || '',
    Boolean(settings.onlineLyricsEnabled),
  ).catch(() => null);
  if (lastSyncedLrcTrackKey !== key) return;
  if (res?.ok && res.syncedLyrics) {
    window.lumeLrcSync.writeCachedLyrics(mediaState.title, mediaState.artist, res);
    activeSyncedLrcEntries = window.lumeLrcSync.parseLrc(res.syncedLyrics);
  } else {
    activeSyncedLrcEntries = [];
  }
  renderFloatingLyrics();
  desktopWidgetsCtrl?.renderMedia?.();
  syncSyncedLrcTicker();
}

function syncSyncedLrcTicker() {
  clearInterval(syncedLrcTicker);
  syncedLrcTicker = null;
  const needsTick = !isSettingsWindow && !isSnapZonesWindow
    && isForegroundActive()
    && Boolean(mediaState?.active && mediaState.status === 'Playing')
    && (activeSyncedLrcEntries.length > 0 || (settings.desktopWidgets && settings.desktopWidgetMedia));
  if (!needsTick) return;
  syncedLrcTicker = setInterval(() => {
    if (!isForegroundActive() || !mediaState?.active || mediaState.status !== 'Playing') {
      clearInterval(syncedLrcTicker);
      syncedLrcTicker = null;
      return;
    }
    if (settings.floatingLyrics) renderFloatingLyrics();
    if (settings.desktopWidgets && settings.desktopWidgetMedia) desktopWidgetsCtrl?.renderMedia?.();
    const hud = document.querySelector('#dynamicIslandHud');
    const subEl = document.querySelector('#islandSub');
    if (hud && !hud.hidden && hud.classList.contains('is-media-playing') && subEl && activeSyncedLrcEntries.length) {
      const pair = getCurrentSyncedLyricPair();
      if (pair.current && subEl.textContent !== pair.current) subEl.textContent = pair.current;
    }
  }, 250);
}

function renderFloatingLyrics() {
  const bar = document.querySelector('#floatingLyricsBar');
  if (!bar) return;
  const visible = Boolean(!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && settings.floatingLyrics && !settings.presentationMode);
  bar.hidden = !visible;
  if (!visible) {
    scheduleReportHitRects();
    return;
  }
  const textEl = document.querySelector('#floatingLyricsText');
  const nextEl = document.querySelector('#floatingLyricsNext');
  const lockBtn = document.querySelector('#floatingLyricsLockBtn');
  const lines = lyricsLines();
  const isEn = activeLocale() === 'en-US';
  const synced = getCurrentSyncedLyricPair();
  let display = '';
  let nextDisplay = '';
  if (synced.current) {
    display = synced.current;
    nextDisplay = synced.next || '';
  } else if (settings.lyricsBar && lines.length) {
    display = lines[lyricsIndex % lines.length];
  } else if (mediaState?.active && (mediaState.title || mediaState.artist)) {
    display = [mediaState.title, mediaState.artist].filter(Boolean).join(' · ');
  } else if (lines.length) {
    display = lines[lyricsIndex % lines.length];
  } else {
    display = isEn ? 'Waiting for playback or custom lyrics…' : '等待播放或自定义歌词…';
  }
  if (textEl) textEl.textContent = display;
  if (nextEl) {
    nextEl.textContent = nextDisplay;
    nextEl.hidden = !nextDisplay;
  }
  const locked = settings.floatingLyricsLocked === true;
  bar.classList.toggle('is-locked', locked);
  if (Number.isFinite(settings.floatingLyricsX) && Number.isFinite(settings.floatingLyricsY)) {
    const maxX = Math.max(8, (window.innerWidth || 1280) - Math.max(120, bar.offsetWidth || 220) - 8);
    const maxY = Math.max(8, (window.innerHeight || 720) - Math.max(36, bar.offsetHeight || 44) - 8);
    bar.classList.add('is-custom-pos');
    bar.style.left = `${Math.max(8, Math.min(maxX, settings.floatingLyricsX))}px`;
    bar.style.top = `${Math.max(8, Math.min(maxY, settings.floatingLyricsY))}px`;
  } else {
    bar.classList.remove('is-custom-pos');
    bar.style.removeProperty('left');
    bar.style.removeProperty('top');
  }
  if (lockBtn) {
    lockBtn.textContent = locked ? '🔒' : '🔓';
    lockBtn.title = locked ? '已锁定鼠标穿透（可在设置取消锁定）' : '锁定/解锁鼠标穿透';
  }
  scheduleReportHitRects();
}

document.querySelector('#floatingLyricsLockBtn')?.addEventListener('click', (event) => {
  event.stopPropagation();
  settings.floatingLyricsLocked = !settings.floatingLyricsLocked;
  persistPreferences();
  renderFloatingLyrics();
  showToast(settings.floatingLyricsLocked ? '悬浮歌词已锁定并启用鼠标穿透（可在设置关闭再开启解锁）' : '已解锁悬浮歌词');
});
document.querySelector('#floatingLyricsCloseBtn')?.addEventListener('click', (event) => {
  event.stopPropagation();
  settings.floatingLyrics = false;
  settings.floatingLyricsLocked = false;
  syncPreferenceControls();
  persistPreferences();
  renderFloatingLyrics();
  if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
});
(() => {
  const bar = document.querySelector('#floatingLyricsBar');
  if (!bar) return;
  let drag = null;
  bar.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || settings.floatingLyricsLocked || ev.target.closest('button')) return;
    const rect = bar.getBoundingClientRect();
    drag = { sx: ev.clientX, sy: ev.clientY, ox: rect.left, oy: rect.top, moved: false };
    bar.setPointerCapture?.(ev.pointerId);
  });
  bar.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    const dx = ev.clientX - drag.sx;
    const dy = ev.clientY - drag.sy;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      bar.classList.add('is-custom-pos', 'is-dragging');
    }
    const maxX = Math.max(8, (window.innerWidth || 1280) - bar.offsetWidth - 8);
    const maxY = Math.max(8, (window.innerHeight || 720) - bar.offsetHeight - 8);
    bar.style.left = `${Math.max(8, Math.min(maxX, Math.round(drag.ox + dx)))}px`;
    bar.style.top = `${Math.max(8, Math.min(maxY, Math.round(drag.oy + dy)))}px`;
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    bar.classList.remove('is-dragging');
    if (!moved) return;
    const r = bar.getBoundingClientRect();
    settings.floatingLyricsX = Math.max(8, Math.round(r.left));
    settings.floatingLyricsY = Math.max(8, Math.round(r.top));
    persistPreferences();
    scheduleReportHitRects();
  };
  bar.addEventListener('pointerup', endDrag);
  bar.addEventListener('pointercancel', endDrag);
  bar.addEventListener('dblclick', (ev) => {
    if (ev.target.closest('button') || settings.floatingLyricsLocked) return;
    settings.floatingLyricsX = null;
    settings.floatingLyricsY = null;
    persistPreferences();
    renderFloatingLyrics();
    showToast('悬浮歌词已恢复居中默认位置');
  });
})();

function hideDynamicIsland({ immediate = false } = {}) {
  clearTimeout(dynamicIslandTimer);
  dynamicIslandTimer = null;
  if (immediate && typeof v034Ctrl !== 'undefined' && v034Ctrl?.dismissHub) {
    v034Ctrl.dismissHub();
  }
  const hud = document.querySelector('#dynamicIslandHud');
  if (!hud || hud.hidden) return;
  if (!immediate && hud.dataset.hubManaged === '1') return;
  if (!immediate && (dynamicIslandHover || islandExpanded)) {
    if (!islandExpanded) dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 1500);
    return;
  }
  islandExpanded = false;
  const drawer = document.querySelector('#islandExpandedDrawer');
  if (drawer) drawer.hidden = true;
  hud.hidden = true;
  hud.dataset.hubManaged = '0';
  hud.classList.remove('is-media-playing', 'is-expanded', 'is-audio-reactive', 'is-rich-card', 'is-otp-card');
  const actionsRow = document.querySelector('#islandQuickActions');
  if (actionsRow) { actionsRow.hidden = true; actionsRow.replaceChildren(); }
  const otpPill = document.querySelector('#islandOtpBadge');
  if (otpPill) { otpPill.hidden = true; otpPill.textContent = ''; }
  if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
    void window.dockAPI?.setTopBarHeight?.(32);
  } else if (!isTopBarWindow && window.__TAURI__ && !launcher.isOpen() && !settingsPanel.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden) && !hasOpenStatusFlyout()) {
    void window.dockAPI?.setPopoverOpen?.(false);
  }
  syncAudioMeterTimer();
  scheduleReportHitRects();
}

function showDynamicIsland({ mode = 'info', title = '', sub = '', cover = '', glyph = '✦', playing = false, percent = null, durationMs = 3200 } = {}) {
  if (isSettingsWindow || !settings.dynamicIsland || settings.presentationMode === true) return;
  if (!isTopBarWindow && settings.topBar) return; // When standalone Top Bar is active, Top Bar owns the Dynamic Island
  if (typeof v034Ctrl !== 'undefined' && v034Ctrl?.isHubHoldingIsland?.()) return; // Higher-priority OTP / Fly-in card holds the Island
  const hud = document.querySelector('#dynamicIslandHud');
  if (!hud) return;
  hud.dataset.hubManaged = '0';
  hud.classList.remove('is-rich-card', 'is-otp-card');
  const actionsRow = document.querySelector('#islandQuickActions');
  if (actionsRow) { actionsRow.hidden = true; actionsRow.replaceChildren(); }
  const otpPill = document.querySelector('#islandOtpBadge');
  if (otpPill) { otpPill.hidden = true; otpPill.textContent = ''; }
  const img = document.querySelector('#islandArtImg');
  const gl = document.querySelector('#islandGlyph');
  const titleEl = document.querySelector('#islandTitle');
  const subEl = document.querySelector('#islandSub');
  const meter = document.querySelector('#islandMeter');
  const fill = document.querySelector('#islandMeterFill');
  const eq = document.querySelector('#islandEq');
  const ctrls = document.querySelector('#islandMediaControls');
  const playBtn = document.querySelector('#islandPlayBtn');
  if (titleEl) titleEl.textContent = title || '';
  if (subEl) { subEl.textContent = sub || ''; subEl.hidden = !sub; }
  if (img && gl) {
    if (cover && /^data:image\//i.test(cover)) {
      img.src = cover;
      img.hidden = false;
      gl.hidden = true;
    } else {
      img.hidden = true;
      gl.hidden = false;
      gl.textContent = glyph || '✦';
    }
  }
  if (meter && fill) {
    const hasPct = Number.isFinite(percent);
    meter.hidden = !hasPct;
    if (hasPct) fill.style.width = `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
  }
  if (eq) eq.hidden = mode !== 'media';
  if (ctrls) ctrls.hidden = mode !== 'media';
  if (playBtn) playBtn.textContent = playing ? '❚❚' : '▶';
  hud.classList.toggle('is-media-playing', mode === 'media' && Boolean(playing));
  hud.hidden = false;
  if (islandExpanded) paintIslandVolumeControls();
  if (isTopBarWindow && typeof hasOpenStatusFlyout === 'function' && !hasOpenStatusFlyout()) {
    void window.dockAPI?.setTopBarHeight?.(islandExpanded ? 184 : 110);
  } else if (!isTopBarWindow && window.__TAURI__ && !launcher.isOpen() && !settingsPanel.classList.contains('is-open')) {
    void window.dockAPI?.setPopoverOpen?.(true);
  }
  syncAudioMeterTimer();
  scheduleReportHitRects();
  clearTimeout(dynamicIslandTimer);
  if (!islandExpanded) {
    dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), Math.max(1200, durationMs));
  }
}

document.querySelector('#dynamicIslandHud')?.addEventListener('pointerenter', () => { dynamicIslandHover = true; clearTimeout(dynamicIslandTimer); });
document.querySelector('#dynamicIslandHud')?.addEventListener('pointerleave', () => {
  dynamicIslandHover = false;
  if (islandExpanded) return;
  clearTimeout(dynamicIslandTimer);
  dynamicIslandTimer = setTimeout(() => hideDynamicIsland(), 1800);
});
document.querySelector('#dynamicIslandHud')?.addEventListener('click', (event) => {
  if (event.target.closest('button, input')) return;
  setIslandExpanded(!islandExpanded);
});
document.querySelector('#islandCollapseBtn')?.addEventListener('click', (event) => {
  event.stopPropagation();
  setIslandExpanded(false);
});
document.querySelector('#islandVolSlider')?.addEventListener('input', (event) => {
  const val = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
  const out = document.querySelector('#islandVolVal');
  if (out) out.textContent = val === 0 ? '静音' : `${val}%`;
  void window.dockAPI?.setSystemVolume?.(val, val === 0).then(v => { if (v?.supported) paintVolumeUI(v); }).catch(() => null);
});
document.querySelector('#islandMuteBtn')?.addEventListener('click', async (event) => {
  event.stopPropagation();
  const nextMuted = !currentVolumeState.muted;
  if (window.dockAPI?.setSystemVolume) {
    const v = await window.dockAPI.setSystemVolume(null, nextMuted).catch(() => null);
    if (v?.supported) paintVolumeUI(v);
  } else if (window.dockAPI?.adjustVolume) {
    await Promise.resolve(window.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
  }
});
document.querySelector('#islandPrevBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void window.dockAPI?.controlMedia?.('previous'); });
document.querySelector('#islandPlayBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void window.dockAPI?.controlMedia?.('play-pause'); });
document.querySelector('#islandNextBtn')?.addEventListener('click', (e) => { e.stopPropagation(); void window.dockAPI?.controlMedia?.('next'); });

function renderMediaBar() {
  const playing = Boolean(mediaState?.active && mediaState.status === 'Playing');
  const cover = mediaState?.active && typeof mediaState.thumbnail === 'string' && mediaState.thumbnail.startsWith('data:image/') ? mediaState.thumbnail : '';
  window.lumeMediaPlaying = playing;
  window.lumeMediaCover = cover;
  refreshDynamicIconsInDock();
  void syncLyricsForCurrentTrack();
  renderFloatingLyrics();
  desktopWidgetsCtrl?.renderMedia?.();
  syncSyncedLrcTicker();
  const label = [mediaState?.title, mediaState?.artist].filter(Boolean).join(' · ') || '正在播放';
  const syncedPair = getCurrentSyncedLyricPair();
  if (mediaState?.active) {
    const mKey = `${mediaState.title}|${mediaState.artist}|${mediaState.status}|${cover ? 1 : 0}`;
    if (mKey !== lastIslandMediaKey) {
      lastIslandMediaKey = mKey;
      showDynamicIsland({
        mode: 'media',
        title: mediaState.title || '正在播放',
        sub: syncedPair.current || mediaState.artist || (playing ? '正在播放' : '已暂停'),
        cover,
        glyph: '♪',
        playing,
        durationMs: 3600,
      });
    }
  } else {
    lastIslandMediaKey = '';
  }
  syncAudioMeterTimer();
  const tbMediaChip = document.querySelector('#tbMediaChip');
  if (tbMediaChip) {
    tbMediaChip.hidden = !Boolean(mediaState?.active);
    const tbTitle = document.querySelector('#tbMediaTitle');
    const tbPlay = document.querySelector('#tbMediaPlay');
    if (tbTitle) tbTitle.textContent = label;
    if (tbPlay) tbPlay.textContent = playing ? '❚❚' : '▶';
  }
  if (!mediaStatus) return;
  const visible = Boolean(!isSettingsWindow && !isTopBarWindow && settings.mediaBar && mediaState?.active);
  mediaStatus.hidden = !visible;
  const hadMedia = dockShell.classList.contains('has-media');
  dockShell.classList.toggle('has-media', visible);
  if (hadMedia !== visible && !settings.topBar) scheduleSyncDockTightSpan();
  if (!visible) return;
  if (mediaTrack) mediaTrack.textContent = label;
  mediaStatus.title = `${label}（滚轮调音量）`;
  if (mediaPlayBtn) {
    mediaPlayBtn.textContent = playing ? '❚❚' : '▶';
    mediaPlayBtn.setAttribute('aria-label', playing ? '暂停播放' : '继续播放');
  }
  scheduleReportHitRects();
}
document.querySelector('#mediaPrevBtn')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('previous'));
document.querySelector('#mediaPlayBtn')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('play-pause'));
document.querySelector('#mediaNextBtn')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('next'));
function needsMediaPolling() {
  return Boolean(settings.mediaBar || settings.dynamicIsland || settings.audioReactiveDock || settings.topBar || settings.floatingLyrics || (settings.desktopWidgets && settings.desktopWidgetMedia));
}
mediaBarToggle?.addEventListener('change', () => {
  settings.mediaBar = mediaBarToggle.checked;
  persistPreferences();
  renderMediaBar();
  if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
});
window.dockAPI?.onMediaStateChanged?.((next) => {
  mediaState = next || { available: false, active: false, title: '', artist: '', status: 'Idle' };
  renderMediaBar();
});

function readJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; }
}

function writeSharedState(updates, { replaceItems = false } = {}) {
  const written = [];
  try {
    for (let [key, value] of updates) {
      // A launch in the Dock must not overwrite a slider in the settings window.
      // Only persist fields this renderer actually edited since its last sync.
      if (!replaceItems && savedState.get(key) === value) continue;
      if (key === SETTINGS_KEY) {
        const merged = normalizeSettings(readJSON(SETTINGS_KEY, defaultSettings));
        for (const name of Object.keys(settings)) if (settings[name] !== savedSettings[name]) merged[name] = settings[name];
        settings = merged;
        value = JSON.stringify(settings);
      }
      if (key === STORAGE_KEY) {
        if (replaceItems) {
          const parsed = JSON.parse(value);
          const replaced = normalizeItems(parsed, [], true);
          if (replaced.length > 500) throw new Error('Dock capacity exceeded');
          items = replaced;
          value = JSON.stringify(items);
        } else {
          const base = JSON.parse(savedState.get(key));
          const current = normalizeItems(readJSON(key, base), base, true);
          const merged = mergeItemChanges(base, current, items);
          if (merged.length > 500) throw new Error('Dock capacity exceeded');
          items = merged;
          value = JSON.stringify(items);
        }
      }
      if (key === LIBRARY_KEY) {
        const base = JSON.parse(savedState.get(key));
        const current = normalizeItems(readJSON(key, base), base, false, 2000);
        const existingIds = new Set(base.map(item => item.id));
        const incomingIds = new Set(libraryItems.filter(item => !existingIds.has(item.id)).map(item => item.id));
        const merged = mergeItemChanges(base, current, libraryItems);
        libraryItems = normalizeItems([...merged.filter(item => incomingIds.has(item.id)), ...merged], [], false, 2000);
        value = JSON.stringify(libraryItems);
      }
      if (key === DISMISSED_KEY) {
        const base = new Set(JSON.parse(savedState.get(key)));
        const current = readJSON(key, []);
        const merged = new Set(Array.isArray(current) ? current : []);
        for (const target of base) if (!dismissedTargets.has(target)) merged.delete(target);
        for (const target of dismissedTargets) if (!base.has(target)) merged.add(target);
        dismissedTargets = new Set([...merged].slice(0, 500));
        value = JSON.stringify([...dismissedTargets]);
      }
      if (key === HIDDEN_KEY) {
        const base = new Set(JSON.parse(savedState.get(key) || '[]'));
        const current = readJSON(key, []);
        const merged = new Set(Array.isArray(current) ? current.map(targetKey).filter(Boolean) : []);
        for (const target of base) if (!hiddenTargets.has(target)) merged.delete(target);
        for (const target of hiddenTargets) if (!base.has(target)) merged.add(target);
        hiddenTargets = new Set([...merged].slice(0, 500));
        value = JSON.stringify([...hiddenTargets]);
      }
      const previous = localStorage.getItem(key);
      localStorage.setItem(key, value);
      written.push([key, previous, value]);
    }
    for (const [key, , value] of written) savedState.set(key, value);
    savedSettings = { ...settings };
    if (written.length && window.dockAPI?.notifySharedState) {
      const settingsEntry = written.find(([key]) => key === SETTINGS_KEY);
      window.dockAPI.notifySharedState(settingsEntry ? settingsEntry[2] : null);
    }
    return true;
  } catch {
    for (const [key, previous] of written.reverse()) {
      try {
        if (previous === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previous);
      } catch { /* Storage may remain unavailable; never acknowledge an import. */ }
    }
    statusCopy.textContent = '本地配置保存失败';
    showToast('本地配置保存失败，空间不足或数据无效');
    return false;
  }
}

function syncActiveProfileItems() {
  profileState = {
    activeId: profileState.activeId,
    list: profileState.list.map(p => p.id === profileState.activeId ? { ...p, items } : p),
  };
}

function save({ replaceItems = false } = {}) {
  if (items.length > 500) { showToast('程序坞最多容纳 500 个入口，请先移除一些入口'); return false; }
  syncActiveProfileItems();
  const result = writeSharedState([
    [STORAGE_KEY, JSON.stringify(items)], [SETTINGS_KEY, JSON.stringify(settings)],
    [DISMISSED_KEY, JSON.stringify([...dismissedTargets].slice(0, 500))],
    [HIDDEN_KEY, JSON.stringify([...hiddenTargets].slice(0, 500))],
    [RECENT_KEY, JSON.stringify(recentItems.slice(0, 20))],
    [LIBRARY_KEY, JSON.stringify(libraryItems)],
    [PROFILES_KEY, JSON.stringify(profileState)],
  ], { replaceItems });
  if (result) {
    statusCopy.textContent = `已固定 ${items.filter(item => item.type !== 'separator').length} 个应用`;
    renderProfileBar();
  }
  return result;
}

function recordRecent(item) {
  if (!item?.target) return;
  const key = targetKey(item.target);
  const aliases = new Set([key, ...(Array.isArray(item.aliases) ? item.aliases.map(targetKey) : [])]);
  const existingCount = recentItems.reduce((sum, entry) => aliases.has(targetKey(entry.target)) ? sum + (Number(entry.count) || 1) : sum, 0);
  const nextCount = Math.min(9999, existingCount + 1);
  recentItems = normalizeRecent([
    { ...item, target: item.target, count: nextCount },
    ...recentItems.filter((entry) => !aliases.has(targetKey(entry.target))),
  ]);
  writeSharedState([[RECENT_KEY, JSON.stringify(recentItems)]]);
  clearTimeout(runningLaunchTimer);
  runningLaunchTimer = null;
  if (!powerPaused) runningLaunchTimer = setTimeout(() => void refreshRunningIndicators(true), 1500);
}

function commitItems(nextItems, nextDismissed = dismissedTargets, nextHidden = hiddenTargets, { replaceItems = false } = {}) {
  const previous = { items, dismissedTargets, hiddenTargets, libraryItems, profileState };
  const keptIds = new Set(flattenPinnedApps(nextItems).map(item => item.id));
  // Removing a fixed entry must retain a searchable entry in All Apps.
  libraryItems = normalizeItems([...flattenPinnedApps(items).filter(item => item.target && !keptIds.has(item.id)), ...libraryItems], [], false, 2000);
  items = nextItems;
  dismissedTargets = nextDismissed;
  hiddenTargets = nextHidden;
  if (save({ replaceItems })) return true;
  ({ items, dismissedTargets, hiddenTargets, libraryItems, profileState } = previous);
  return false;
}

let lastManualProfileSwitchAt = 0;

function parseProfileMatchTokens(raw) {
  return String(raw || '')
    .split(/[,，;\n]+/)
    .map(s => s.trim().toLowerCase().replace(/\.exe$/i, ''))
    .filter(s => s.length >= 2);
}

function maybeAutoSwitchProfile(windowList) {
  if (isSettingsWindow || isMirrorDock || isTopBarWindow) return;
  if (!settings.autoProfileSwitch || profileState.list.length <= 1) return;
  if (Date.now() - lastManualProfileSwitchAt < 30000) return;
  const activeWin = Array.isArray(windowList) ? windowList.find(w => w?.active && !w.minimized) : null;
  if (!activeWin) return;
  const base = exeBasename(activeWin.exe || '').replace(/\.exe$/i, '');
  const hay = `${base} ${String(activeWin.appName || '').toLowerCase()} ${String(activeWin.title || '').toLowerCase()}`;
  const matched = profileState.list.find(p => {
    const tokens = parseProfileMatchTokens(p.matchApps);
    return tokens.some(tok => base === tok || hay.includes(tok));
  });
  if (matched && matched.id !== profileState.activeId) {
    switchProfile(matched.id, { auto: true });
  }
}

function renderProfileBar() {
  if (!profileBar) return;
  profileBar.replaceChildren();
  for (const profile of profileState.list) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'profile-pill';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(profile.id === profileState.activeId));
    btn.dataset.profileId = profile.id;
    btn.textContent = `${profile.name} (${profile.items.filter(i => i.type !== 'separator').length})`;
    profileBar.appendChild(btn);
  }
  const addBtn = document.querySelector('#addProfileButton');
  const delBtn = document.querySelector('#deleteProfileButton');
  if (addBtn) addBtn.disabled = profileState.list.length >= 6;
  if (delBtn) delBtn.disabled = profileState.list.length <= 1;
  const ruleInput = document.querySelector('#profileMatchAppsInput');
  const currentProfile = profileState.list.find(p => p.id === profileState.activeId);
  if (ruleInput && document.activeElement !== ruleInput) {
    ruleInput.value = currentProfile?.matchApps || '';
  }
}

function switchProfile(profileId, { auto = false } = {}) {
  const target = profileState.list.find(p => p.id === profileId);
  if (!target || target.id === profileState.activeId) return false;
  syncActiveProfileItems();
  const prevItems = items;
  const nextItems = normalizeItems(target.items, [], true);
  const nextProfiles = {
    activeId: target.id,
    list: profileState.list.map(p => p.id === target.id ? { ...p, items: nextItems } : p),
  };
  if (!writeSharedState([
    [STORAGE_KEY, JSON.stringify(nextItems)],
    [PROFILES_KEY, JSON.stringify(nextProfiles)],
  ], { replaceItems: true })) {
    items = prevItems;
    return false;
  }
  profileState = nextProfiles;
  items = nextItems;
  if (!auto) lastManualProfileSwitchAt = Date.now();
  closeGroupPopover({ restoreHeight: false });
  closeFolderStack({ restoreHeight: false });
  statusCopy.textContent = `已固定 ${items.filter(item => item.type !== 'separator').length} 个应用`;
  renderProfileBar();
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  syncRunningTimer();
  showToast(auto ? `已随前景软件切换场景：${target.name}` : `已切换场景：${target.name}`);
  return true;
}

profileBar?.addEventListener('click', (event) => {
  const pill = event.target.closest('.profile-pill[data-profile-id]');
  if (pill) switchProfile(pill.dataset.profileId);
});

document.querySelector('#addProfileButton')?.addEventListener('click', () => {
  if (profileState.list.length >= 6) { showToast('最多可创建 6 个场景模式'); return; }
  profileDialogMode = 'create';
  profileDialogTitle.textContent = '新建场景';
  profileNameInput.value = '';
  profileCloneRow.hidden = false;
  profileCloneToggle.checked = true;
  profileError.textContent = '';
  profileDialog.showModal();
  profileNameInput.focus();
});

document.querySelector('#renameProfileButton')?.addEventListener('click', () => {
  const current = profileState.list.find(p => p.id === profileState.activeId);
  if (!current) return;
  profileDialogMode = 'rename';
  profileDialogTitle.textContent = '重命名场景';
  profileNameInput.value = current.name;
  profileCloneRow.hidden = true;
  profileError.textContent = '';
  profileDialog.showModal();
  profileNameInput.focus();
  profileNameInput.select();
});

document.querySelector('#deleteProfileButton')?.addEventListener('click', () => {
  if (profileState.list.length <= 1) { showToast('至少保留一个场景'); return; }
  const current = profileState.list.find(p => p.id === profileState.activeId);
  const remaining = profileState.list.filter(p => p.id !== profileState.activeId);
  const fallback = remaining[0];
  const prevItems = items;
  const nextItems = normalizeItems(fallback.items, [], true);
  const nextProfiles = {
    activeId: fallback.id,
    list: remaining.map(p => p.id === fallback.id ? { ...p, items: nextItems } : p),
  };
  if (!writeSharedState([
    [STORAGE_KEY, JSON.stringify(nextItems)],
    [PROFILES_KEY, JSON.stringify(nextProfiles)],
  ], { replaceItems: true })) {
    items = prevItems;
    return;
  }
  profileState = nextProfiles;
  items = nextItems;
  closeGroupPopover({ restoreHeight: false });
  closeFolderStack({ restoreHeight: false });
  statusCopy.textContent = `已固定 ${items.filter(item => item.type !== 'separator').length} 个应用`;
  renderProfileBar();
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  syncRunningTimer();
  showToast(`已删除场景“${current?.name || ''}”，已切回“${fallback.name}”`);
});

profileForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = boundedString(profileNameInput.value, 16);
  if (!name) { profileError.textContent = '请输入场景名称'; return; }
  if (profileDialogMode === 'rename') {
    const nextProfiles = {
      activeId: profileState.activeId,
      list: profileState.list.map(p => p.id === profileState.activeId ? { ...p, name } : p),
    };
    if (!writeSharedState([[PROFILES_KEY, JSON.stringify(nextProfiles)]])) return;
    profileState = nextProfiles;
    renderProfileBar();
    profileDialog.close();
    showToast(`场景已重命名为“${name}”`);
    return;
  }
  if (profileState.list.length >= 6) { profileError.textContent = '最多可创建 6 个场景模式'; return; }
  syncActiveProfileItems();
  const prevItems = items;
  const id = `profile-${Date.now()}`;
  const seeded = profileCloneToggle.checked ? normalizeItems(JSON.parse(JSON.stringify(items)), [], true) : [];
  const nextProfiles = {
    activeId: id,
    list: [...profileState.list, { id, name, items: seeded }],
  };
  if (!writeSharedState([
    [STORAGE_KEY, JSON.stringify(seeded)],
    [PROFILES_KEY, JSON.stringify(nextProfiles)],
  ], { replaceItems: true })) {
    items = prevItems;
    return;
  }
  profileState = nextProfiles;
  items = seeded;
  closeGroupPopover({ restoreHeight: false });
  closeFolderStack({ restoreHeight: false });
  statusCopy.textContent = `已固定 ${items.filter(item => item.type !== 'separator').length} 个应用`;
  renderProfileBar();
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  syncRunningTimer();
  profileDialog.close();
  showToast(`已创建并切换到场景“${name}”`);
});

function targetName(target) {
  const normalized = String(target).replaceAll('\\', '/');
  const basename = normalized.split('/').filter(Boolean).at(-1) || target;
  return basename.replace(/\.(lnk|url|exe|bat|cmd|ps1)$/i, '').slice(0, 40) || '新入口';
}

function addDroppedTargets(paths) {
  const candidates = [...new Set(paths.map(safeTarget).filter(Boolean))];
  const nextDismissed = new Set(dismissedTargets);
  const existing = new Set(flattenPinnedApps(items).map((item) => targetKey(item.target)).filter(Boolean));
  const added = [];
  for (const target of candidates) {
    const key = targetKey(target);
    if (existing.has(key)) continue;
    existing.add(key);
    nextDismissed.delete(key);
    added.push({ id: `dropped-${Date.now()}-${Math.random().toString(16).slice(2)}`, name: targetName(target), target, glyph: targetName(target).slice(0, 1).toUpperCase(), color: 'blue', pinned: true });
  }
  if (!added.length) {
    showToast('这些入口已经在程序坞中');
    return 0;
  }
  if (!commitItems([...items, ...added], nextDismissed)) return 0;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  showToast(`已添加 ${added.length} 个入口`);
  return added.length;
}

function addDroppedTargetsToGroup(groupId, paths) {
  const group = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!group) return 0;
  const candidates = [...new Set(paths.map(safeTarget).filter(Boolean))];
  const existing = new Set(flattenPinnedApps(items).map(entry => targetKey(entry.target)).filter(Boolean));
  const nextDismissed = new Set(dismissedTargets);
  const fresh = [];
  const remainingSlots = Math.max(0, 32 - (group.children?.length || 0));
  for (const target of candidates) {
    if (fresh.length >= remainingSlots) break;
    const key = targetKey(target);
    if (existing.has(key)) continue;
    existing.add(key);
    nextDismissed.delete(key);
    fresh.push({ id: `group-drop-${Date.now()}-${Math.random().toString(16).slice(2)}`, name: targetName(target), target, glyph: targetName(target).slice(0, 1).toUpperCase(), color: 'blue', pinned: true });
  }
  if (!fresh.length) {
    showToast(remainingSlots === 0 ? '该分组最多容纳 32 个应用' : '这些入口已经在程序坞中');
    return 0;
  }
  const nextItems = items.map(entry => entry.id === groupId ? { ...entry, children: [...(entry.children || []), ...fresh] } : entry);
  if (!commitItems(nextItems, nextDismissed)) return 0;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  pulseDockItem(groupId);
  showToast(`已将 ${fresh.length} 个入口加入分组“${group.name}”`);
  return fresh.length;
}

function exportPayload() {
  customIconStore.sync();
  syncActiveProfileItems();
  syncActiveProfileItems();
  let exportedNotes = [];
  try {
    const rawNotes = JSON.parse(localStorage.getItem('lume-dock-quick-notes-v1') || '[]');
    if (Array.isArray(rawNotes)) {
      exportedNotes = rawNotes
        .filter(n => n && typeof n.text === 'string' && n.text.trim())
        .slice(0, 100)
        .map(n => ({ id: String(n.id || ''), text: n.text.slice(0, 200), done: Boolean(n.done) }));
    }
  } catch {}
  return {
    format: 'lume-dock-config',
    version: 2,
    exportedAt: new Date().toISOString(),
    items,
    settings,
    profiles: profileState,
    recentItems,
    libraryItems,
    customIcons: customIconStore.export(),
    dismissedTargets: [...dismissedTargets],
    hiddenTargets: [...hiddenTargets],
    quickNotes: exportedNotes,
  };
}

function diagnosticSummary() {
  customIconStore.sync();
  const customRecords = customIconStore.export?.();
  const { lyricsTitle, lyricsArtist, lyricsText, quickBookmarks, quickSnippets, customSearchEngines, weatherCity, dockBgImage, customClickSoundData, customHoverSoundData, ...safePreferences } = settings;
  const dockEl = document.querySelector('#dock');
  return {
    preferences: safePreferences,
    dockGeometry: !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow ? {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
      dockStyleWidth: dockEl?.style?.width || '',
      dockClientWidth: dockEl?.clientWidth || 0,
      rowScrollWidth: dockRow?.scrollWidth || 0,
      rowClientWidth: dockRow?.clientWidth || 0,
      isScrollable: Boolean(dockRow?.classList?.contains('is-scrollable')),
      lastSentTightSpan,
      lastSentModuleSpan,
      effectiveViewportScale,
      dockSpanDeficitBoost,
      lastNativeLayoutReport,
    } : undefined,
    counts: {
      pinnedItems: items.filter(item => item.type !== 'separator').length,
      separators: items.filter(item => item.type === 'separator').length,
      libraryItems: libraryItems.length,
      recentItems: recentItems.length,
      dismissedTargets: dismissedTargets.size,
      customIcons: Array.isArray(customRecords) ? customRecords.length : 0,
      lyricsLines: lyricsLines().length,
    },
  };
}

let diagnosticsExportPending = false;
async function exportDiagnostics() {
  if (diagnosticsExportPending) return;
  if (!window.dockAPI?.exportDiagnostics) { showToast('请在 Lume Dock 应用中导出诊断报告'); return; }
  const button = document.querySelector('#exportDiagnosticsButton');
  diagnosticsExportPending = true;
  if (button) button.disabled = true;
  try {
    const result = await window.dockAPI.exportDiagnostics(diagnosticSummary());
    if (result.ok) showToast('诊断报告已导出（已脱敏，未上传）');
    else if (!result.canceled) showToast(result.message || '导出诊断报告失败');
  } catch { showToast('导出诊断报告失败，请重试'); }
  finally {
    diagnosticsExportPending = false;
    if (button) button.disabled = false;
  }
}

async function exportConfig() {
  try {
    if (!window.dockAPI?.exportConfig) { showToast('请在 Lume Dock 应用中导出配置'); return; }
    const payload = exportPayload();
    const result = await window.dockAPI.exportConfig(payload);
    if (result.ok) {
      const pinnedCount = payload.items.filter(i => i.type !== 'separator').length;
      const profileCount = payload.profiles?.list?.length || 1;
      const iconCount = Array.isArray(payload.customIcons) ? payload.customIcons.length : 0;
      const noteCount = Array.isArray(payload.quickNotes) ? payload.quickNotes.length : 0;
      const extras = [
        `${pinnedCount} 项固定`,
        `${profileCount} 套场景`,
        iconCount ? `${iconCount} 个自定义图标` : '',
        noteCount ? `${noteCount} 条便签` : '',
      ].filter(Boolean).join(' · ');
      showToast(`完整备份已导出（${extras}）`);
    } else if (!result.canceled) showToast(result.message || '导出配置失败');
  } catch { showToast('导出配置失败，请重试'); }
}

function validImportedItems(value) {
  if (!Array.isArray(value)) return [];
  return normalizeItems(value, []).map((item, index) => ({ ...item, id: `imported-${Date.now()}-${index}` }));
}

function applyImportedConfigData(data, { toastPrefix = '已导入配置', copiedShortcuts = 0 } = {}) {
  const importedItems = validImportedItems(data?.items);
  const existing = new Set(flattenPinnedApps(items).map((item) => targetKey(item.target)).filter(Boolean));
  const fresh = [];
  for (const item of importedItems) {
    if (item.type === 'separator') {
      fresh.push(item);
    } else if (item.type === 'group') {
      const keptChildren = (item.children || []).filter(c => !existing.has(targetKey(c.target)));
      for (const c of keptChildren) existing.add(targetKey(c.target));
      fresh.push({ ...item, children: keptChildren });
    } else if (!existing.has(targetKey(item.target))) {
      existing.add(targetKey(item.target));
      fresh.push(item);
    }
  }
  const previous = { items, settings, recentItems, dismissedTargets, hiddenTargets, libraryItems, profileState };
  const previousIcons = localStorage.getItem(window.customIcons.STORAGE_KEY);
  const previousNotes = localStorage.getItem('lume-dock-quick-notes-v1');
  items = [...items, ...fresh].slice(0, 500);
  if (data?.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) settings = normalizeSettings({ ...settings, ...data.settings });
  if (Array.isArray(data?.dismissedTargets)) dismissedTargets = new Set(data.dismissedTargets.map(safeTarget).filter(Boolean).slice(0, 500));
  if (Array.isArray(data?.hiddenTargets)) hiddenTargets = new Set(data.hiddenTargets.map(safeTarget).map(targetKey).filter(Boolean).slice(0, 500));
  if (Array.isArray(data?.recentItems)) recentItems = normalizeRecent(data.recentItems);
  if (Array.isArray(data?.libraryItems)) libraryItems = normalizeItems([...libraryItems, ...data.libraryItems], [], false, 2000);
  if (data?.profiles) profileState = normalizeProfiles(data.profiles, items);
  else syncActiveProfileItems();
  let customIconsWritten = false;
  let notesWritten = false;
  let importedNoteCount = 0;
  try {
    if (data?.customIcons !== undefined) { customIconStore.import(data.customIcons); customIconsWritten = true; }
    if (Array.isArray(data?.quickNotes)) {
      const cleanNotes = data.quickNotes
        .filter(n => n && typeof n.text === 'string' && n.text.trim())
        .slice(0, 100)
        .map((n, idx) => ({ id: String(n.id || `imp-note-${Date.now()}-${idx}`), text: n.text.slice(0, 200), done: Boolean(n.done) }));
      importedNoteCount = cleanNotes.length;
      localStorage.setItem('lume-dock-quick-notes-v1', JSON.stringify(cleanNotes));
      notesWritten = true;
    }
    if (!save()) throw new Error('本地配置保存失败');
  } catch (failure) {
    ({ items, settings, recentItems, dismissedTargets, hiddenTargets, libraryItems, profileState } = previous);
    if (customIconsWritten) {
      if (previousIcons === null) localStorage.removeItem(window.customIcons.STORAGE_KEY);
      else localStorage.setItem(window.customIcons.STORAGE_KEY, previousIcons);
      customIconStore.sync();
    }
    if (notesWritten) {
      if (previousNotes === null) localStorage.removeItem('lume-dock-quick-notes-v1');
      else localStorage.setItem('lume-dock-quick-notes-v1', previousNotes);
    }
    showToast(failure.message || '导入配置失败');
    return false;
  }
  if (themeSelect) themeSelect.value = ['system', 'light', 'dark'].includes(settings.theme) ? settings.theme : 'dark';
  applyTheme();
  applyLanguage({ rerender: false });
  applyGlassSettings();
  applyDockPreferences();
  syncPreferenceControls();
  renderProfileBar();
  if (notesWritten && typeof renderQuickNotes === 'function') renderQuickNotes();
  void window.dockAPI?.setFullscreenHide?.(settings.hideOnFullscreen);
  for (const [id, outputId, unit] of glassControls) {
    document.querySelector(`#${id}`).value = settings[id];
    document.querySelector(`#${outputId}`).textContent = `${settings[id]}${unit}`;
  }
  for (const key of ['autoHide', 'launch', 'magnify', 'systemInfo']) {
    const toggle = document.querySelector(`#${key}Toggle`);
    if (toggle) toggle.checked = Boolean(settings[key]);
  }
  if (recycleBinToggle) recycleBinToggle.checked = Boolean(settings.showRecycleBin);
  if (lyricsToggle) lyricsToggle.checked = Boolean(settings.lyricsBar);
  lyricsConfig.hidden = !settings.lyricsBar;
  renderLyrics({ reset: true });
  document.body.classList.toggle('no-magnify', !settings.magnify);
  dockShell.classList.toggle('system-info-disabled', !settings.systemInfo);
  void window.dockAPI?.setAutoHide?.(Boolean(settings.autoHide));
  void window.dockAPI?.setDodgeWindow?.(Boolean(settings.dodgeWindow));
  void window.dockAPI?.setDodgeExcludeApps?.(parseDodgeExcludeList(settings.dodgeExcludeApps));
  if (window.dockAPI?.setTaskbarMode) void window.dockAPI.setTaskbarMode(settings.taskbarMode || 'off');
  else void window.dockAPI?.setTaskbarAutoHide?.(Boolean(settings.hideTaskbar));
  void window.dockAPI?.setTaskbarAppearance?.(settings.taskbarAppearance || 'default', document.documentElement.dataset.theme !== 'light');
  void window.dockAPI?.setDisplayMode?.(settings.displayMode);
  void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
  void window.dockAPI?.setLauncherShortcut?.(settings.launcherShortcut);
  void window.dockAPI?.setBossKey?.(settings.bossKey || '');
  void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
  void window.dockAPI?.setTopBarAllDisplays?.(Boolean(settings.topBarAllDisplays));
  void window.dockAPI?.setDesktopWidgetsWindow?.(Boolean(settings.desktopWidgets));
  void window.dockAPI?.setSnapZones?.(Boolean(settings.snapZonesEnabled), settings.snapZonesLayout || 'code-browse');
  void window.dockAPI?.setClipboardHistory?.(Boolean(settings.clipboardHistory));
  void window.dockAPI?.setScreenshotFlyin?.(Boolean(settings.dynamicIsland && settings.screenshotFlyin !== false))?.catch?.(() => null);
  void window.dockAPI?.setDownloadFlyin?.(Boolean(settings.dynamicIsland && settings.downloadFlyin !== false))?.catch?.(() => null);
  void window.dockAPI?.setOtpCapture?.(Boolean(settings.dynamicIsland && settings.otpCapture !== false))?.catch?.(() => null);
  void window.dockAPI?.setGlassAltTab?.(settings.glassAltTab === true)?.catch?.(() => null);
  void window.dockAPI?.setClipboardShortcut?.(settings.clipboardShortcut || '');
  void window.dockAPI?.setWindowSnapHotkeys?.(Boolean(settings.winSnapHotkeys));
  void window.dockAPI?.setSlotShortcutMode?.(settings.slotShortcutMode);
  if (!settings.launchElevated) void window.dockAPI?.setLoginItem?.(Boolean(settings.launch));
  syncSystemInfoTimers();
  syncDynamicRunningSection();
  renderDock();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  syncRunningTimer();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  const shortcutNote = copiedShortcuts > 0 ? `，同步 ${copiedShortcuts} 个收纳快捷方式` : '';
  const noteText = importedNoteCount > 0 ? `、${importedNoteCount} 条便签` : '';
  showToast(`${toastPrefix}，新增 ${fresh.length} 个入口${noteText}${shortcutNote}`);
  return true;
}

async function importConfig() {
  try {
    if (!window.dockAPI?.importConfig) { showToast('请在 Lume Dock 应用中导入配置'); return; }
    const result = await window.dockAPI.importConfig();
    if (!result.ok) { if (!result.canceled) showToast(result.message || '导入配置失败'); return; }
    applyImportedConfigData(result.data, { toastPrefix: '已导入配置' });
  } catch { showToast('导入配置失败，请重试'); }
}

let legacyMigrationPending = false;
async function checkLegacyMigration() {
  if (!window.dockAPI?.detectLegacyConfig) return;
  if (migrateLegacyButton) migrateLegacyButton.hidden = false;
  if (!legacyMigrationBanner) return;
  try {
    if (localStorage.getItem(MIGRATION_DISMISSED_KEY) === '1') {
      legacyMigrationBanner.hidden = true;
      return;
    }
    const info = await window.dockAPI.detectLegacyConfig();
    if (!info?.found) {
      legacyMigrationBanner.hidden = true;
      return;
    }
    const parts = [];
    if (info.itemCount) parts.push(`${info.itemCount} 个固定应用`);
    if (info.profileCount > 1) parts.push(`${info.profileCount} 个场景`);
    if (info.customIconCount) parts.push(`${info.customIconCount} 个自定义图标`);
    if (info.shortcutFiles) parts.push(`${info.shortcutFiles} 个收纳快捷方式`);
    if (legacyMigrationMeta) legacyMigrationMeta.textContent = parts.length ? `包含 ${parts.join(' · ')}，不会删除旧版数据` : '可一键无损同步旧版设置与快捷方式';
    legacyMigrationBanner.hidden = false;
  } catch {
    if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
  }
}

async function runLegacyMigration() {
  if (legacyMigrationPending) return;
  if (!window.dockAPI?.migrateLegacyConfig) { showToast('当前环境不支持旧版迁移，可使用“导入配置”'); return; }
  legacyMigrationPending = true;
  const runBtn = document.querySelector('#runLegacyMigrationBtn');
  if (runBtn) runBtn.disabled = true;
  if (migrateLegacyButton) migrateLegacyButton.disabled = true;
  try {
    const res = await window.dockAPI.migrateLegacyConfig();
    if (!res?.ok || !res.data) {
      showToast(res?.message || '未找到可迁移的旧版配置');
      return;
    }
    const ok = applyImportedConfigData(res.data, {
      toastPrefix: '已从旧版 Electron 迁移配置',
      copiedShortcuts: Number(res.copiedShortcuts) || 0,
    });
    if (ok) {
      try { localStorage.setItem(MIGRATION_DISMISSED_KEY, '1'); } catch {}
      if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
    }
  } catch {
    showToast('旧版配置迁移失败，可改用旧版导出 JSON 后导入');
  } finally {
    legacyMigrationPending = false;
    if (runBtn) runBtn.disabled = false;
    if (migrateLegacyButton) migrateLegacyButton.disabled = false;
  }
}
document.querySelector('#runLegacyMigrationBtn')?.addEventListener('click', () => void runLegacyMigration());
document.querySelector('#migrateLegacyButton')?.addEventListener('click', () => void runLegacyMigration());
document.querySelector('#dismissLegacyBannerBtn')?.addEventListener('click', () => {
  try { localStorage.setItem(MIGRATION_DISMISSED_KEY, '1'); } catch {}
  if (legacyMigrationBanner) legacyMigrationBanner.hidden = true;
});

let updateCheckPending = false;
let updateInstalling = false;
let pendingUpdateUrl = '';
let pendingUpdateInfo = null;

const updateDialog = document.querySelector('#updateDialog');
const updateVersionBadge = document.querySelector('#updateVersionBadge');
const updateMetaInfo = document.querySelector('#updateMetaInfo');
const updateNotes = document.querySelector('#updateNotes');
const updateProgressWrap = document.querySelector('#updateProgressWrap');
const updateProgressText = document.querySelector('#updateProgressText');
const updateProgressPct = document.querySelector('#updateProgressPct');
const updateProgressBar = document.querySelector('#updateProgressBar');
const updateProgressFill = document.querySelector('#updateProgressFill');
const updateError = document.querySelector('#updateError');
const updateManualButton = document.querySelector('#updateManualButton');
const updateCancelButton = document.querySelector('#updateCancelButton');
const updateInstallButton = document.querySelector('#updateInstallButton');
const closeUpdateDialogButton = document.querySelector('#closeUpdateDialog');

function formatUpdateBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  return `${(n / 1048576).toFixed(2)} MiB`;
}

function setUpdateProgressUI({ percent = 0, message = '' } = {}) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  if (updateProgressWrap) updateProgressWrap.hidden = false;
  if (updateProgressFill) updateProgressFill.style.width = `${pct}%`;
  if (updateProgressPct) updateProgressPct.textContent = `${pct}%`;
  if (updateProgressBar) updateProgressBar.setAttribute('aria-valuenow', String(pct));
  if (updateProgressText && message) updateProgressText.textContent = message;
}

function syncUpdateMirrorControls() {
  const mode = ['auto', 'mirror', 'direct', 'custom'].includes(settings.updateMirrorMode) ? settings.updateMirrorMode : 'auto';
  const custom = settings.updateCustomMirror || '';
  const sSel = document.querySelector('#settingsUpdateMirrorSelect');
  const sRow = document.querySelector('#settingsUpdateCustomMirrorRow');
  const sInp = document.querySelector('#settingsUpdateCustomMirrorInput');
  const dSel = document.querySelector('#updateMirrorSelect');
  const dInp = document.querySelector('#updateCustomMirrorInput');
  if (sSel) sSel.value = mode;
  if (sRow) sRow.hidden = mode !== 'custom';
  if (sInp && document.activeElement !== sInp) sInp.value = custom;
  if (dSel) dSel.value = mode;
  if (dInp) {
    dInp.hidden = mode !== 'custom';
    if (document.activeElement !== dInp) dInp.value = custom;
  }
}

function updateMirrorPreference(nextMode, nextCustom) {
  if (typeof nextMode === 'string') {
    settings.updateMirrorMode = ['auto', 'mirror', 'direct', 'custom'].includes(nextMode) ? nextMode : 'auto';
  }
  if (typeof nextCustom === 'string') {
    const trimmed = nextCustom.trim();
    settings.updateCustomMirror = /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[^\s?#]*)?$/i.test(trimmed) ? trimmed : '';
  }
  syncUpdateMirrorControls();
  persistPreferences();
}

document.querySelector('#settingsUpdateMirrorSelect')?.addEventListener('change', (event) => {
  updateMirrorPreference(event.currentTarget.value);
});
document.querySelector('#settingsUpdateCustomMirrorInput')?.addEventListener('change', (event) => {
  const raw = event.currentTarget.value.trim();
  if (raw && !/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
    showToast('加速前缀需以 https:// 开头（例如 https://gh-proxy.com/）');
    return;
  }
  updateMirrorPreference(undefined, raw);
});
document.querySelector('#updateMirrorSelect')?.addEventListener('change', (event) => {
  updateMirrorPreference(event.currentTarget.value);
});
document.querySelector('#updateCustomMirrorInput')?.addEventListener('change', (event) => {
  const raw = event.currentTarget.value.trim();
  if (raw && !/^https:\/\/[a-z0-9.-]+/i.test(raw)) {
    showToast('加速前缀需以 https:// 开头（例如 https://gh-proxy.com/）');
    return;
  }
  updateMirrorPreference(undefined, raw);
});
syncUpdateMirrorControls();

function openUpdateDialog(info) {
  if (!updateDialog || !info) return;
  if (updateVersionBadge) updateVersionBadge.textContent = `v${info.currentVersion} → v${info.latestVersion}`;
  const sourceBadge = document.querySelector('#updateSourceBadge');
  if (sourceBadge) {
    const srcText = typeof info.sourceLabel === 'string' ? info.sourceLabel.trim() : '';
    sourceBadge.textContent = srcText ? (activeLocale() === 'en-US' ? `Route: ${srcText}` : `通道：${srcText}`) : '';
    sourceBadge.hidden = !srcText;
  }
  syncUpdateMirrorControls();
  if (updateMetaInfo) {
    const sizeLabel = formatUpdateBytes(info.assetSize) || '—';
    updateMetaInfo.textContent = info.installKind === 'portable'
      ? tr('update.metaPortable', { size: sizeLabel })
      : tr('update.metaInstaller', { size: sizeLabel });
  }
  if (updateNotes) {
    const notesText = typeof info.releaseNotes === 'string' ? info.releaseNotes.trim() : '';
    updateNotes.textContent = notesText;
    updateNotes.hidden = !notesText;
  }
  if (updateError) updateError.textContent = '';
  if (!updateInstalling) {
    if (updateProgressWrap) updateProgressWrap.hidden = true;
    if (updateProgressFill) updateProgressFill.style.width = '0%';
    if (updateProgressPct) updateProgressPct.textContent = '0%';
    if (updateInstallButton) {
      updateInstallButton.disabled = false;
      updateInstallButton.textContent = tr('update.installNow');
    }
    if (updateCancelButton) {
      updateCancelButton.disabled = false;
      updateCancelButton.textContent = tr('update.later');
    }
    if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = false;
  }
  if (updateManualButton) updateManualButton.hidden = !info.releaseUrl;
  if (!updateDialog.open) updateDialog.showModal();
}

async function startInAppUpdate() {
  if (updateInstalling || !pendingUpdateInfo || !window.dockAPI?.installUpdate) return;
  const dialogCustomInp = document.querySelector('#updateCustomMirrorInput');
  if (dialogCustomInp && settings.updateMirrorMode === 'custom') {
    updateMirrorPreference('custom', dialogCustomInp.value);
  }
  updateInstalling = true;
  if (updateError) updateError.textContent = '';
  if (updateInstallButton) {
    updateInstallButton.disabled = true;
    updateInstallButton.textContent = tr('update.installing');
  }
  if (updateCancelButton) updateCancelButton.textContent = tr('update.cancelDownload');
  if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = true;
  setUpdateProgressUI({ percent: 0, message: '正在连接更新通道并获取 SHA-256 校验文件…' });
  try {
    const res = await window.dockAPI.installUpdate({
      version: pendingUpdateInfo.latestVersion,
      installKind: pendingUpdateInfo.installKind,
      assetName: pendingUpdateInfo.assetName,
      assetUrl: pendingUpdateInfo.assetUrl,
      assetSize: pendingUpdateInfo.assetSize,
      checksumsUrl: pendingUpdateInfo.checksumsUrl,
      mirrorMode: settings.updateMirrorMode || 'auto',
      customMirror: settings.updateCustomMirror || null,
      preferMirror: Boolean(pendingUpdateInfo.usedMirror),
    });
    if (res?.ok && res?.restarting) {
      setUpdateProgressUI({ percent: 100, message: res.message || '校验通过，正在自动安装并重启…' });
      if (updateCancelButton) updateCancelButton.disabled = true;
      showToast(res.message || '正在更新并自动重启 Lume Dock…');
      return;
    }
    if (res?.canceled) {
      if (updateProgressWrap) updateProgressWrap.hidden = true;
      showToast('已取消更新');
    } else {
      if (updateError) updateError.textContent = res?.message || '自动更新失败，可切换更新通道重试或点击左下角浏览器手动下载';
    }
  } catch {
    if (updateError) updateError.textContent = '自动更新发生异常，可切换更新通道重试或点击左下角浏览器手动下载';
  } finally {
    if (!updateCancelButton?.disabled) {
      updateInstalling = false;
      if (updateInstallButton) {
        updateInstallButton.disabled = false;
        updateInstallButton.textContent = tr('update.retry');
      }
      if (updateCancelButton) updateCancelButton.textContent = tr('update.later');
      if (closeUpdateDialogButton) closeUpdateDialogButton.disabled = false;
    }
  }
}

window.dockAPI?.onUpdateProgress?.((payload) => {
  if (!payload || typeof payload !== 'object') return;
  setUpdateProgressUI({ percent: payload.percent, message: payload.message });
});
updateInstallButton?.addEventListener('click', () => void startInAppUpdate());
updateManualButton?.addEventListener('click', () => {
  if (pendingUpdateInfo?.releaseUrl) void window.dockAPI?.openTarget?.(pendingUpdateInfo.releaseUrl);
});
function handleCancelOrCloseUpdate() {
  if (updateInstalling) {
    void window.dockAPI?.cancelUpdate?.();
    return;
  }
  updateDialog?.close();
}
updateCancelButton?.addEventListener('click', handleCancelOrCloseUpdate);
closeUpdateDialogButton?.addEventListener('click', handleCancelOrCloseUpdate);
updateDialog?.addEventListener('cancel', (event) => {
  if (updateInstalling) {
    event.preventDefault();
    void window.dockAPI?.cancelUpdate?.();
  }
});

async function checkForUpdates() {
  const button = document.querySelector('#checkUpdateButton');
  if (pendingUpdateInfo?.canAutoUpdate && typeof window.dockAPI?.installUpdate === 'function') {
    openUpdateDialog(pendingUpdateInfo);
    return;
  }
  if (pendingUpdateUrl) {
    void window.dockAPI?.openTarget?.(pendingUpdateUrl);
    return;
  }
  if (updateCheckPending) return;
  if (!window.dockAPI?.checkForUpdates) { showToast('请在 Lume Dock 应用中检查更新'); return; }
  updateCheckPending = true;
  if (button) { button.disabled = true; button.textContent = '检查中…'; }
  try {
    let timeoutId = null;
    const result = await Promise.race([
      window.dockAPI.checkForUpdates({
        mirrorMode: settings.updateMirrorMode || 'auto',
        customMirror: settings.updateCustomMirror || '',
      }),
      new Promise(resolve => {
        timeoutId = setTimeout(() => resolve({ ok: false, message: '检查更新超时，建议在「设置 → 位置与行为」切为「国内镜像优先」后重试' }), 28000);
      }),
    ]).finally(() => { if (timeoutId !== null) clearTimeout(timeoutId); });
    const hasNew = Boolean(result?.hasUpdate || result?.updateAvailable);
    if (!result?.ok) {
      showToast(result?.message || '检查更新失败，请稍后重试');
      if (button) button.textContent = '检查更新';
    } else if (hasNew) {
      pendingUpdateUrl = result.releaseUrl || '';
      if (result.canAutoUpdate && typeof window.dockAPI?.installUpdate === 'function') {
        pendingUpdateInfo = result;
        if (button) button.textContent = tr('update.buttonAvailable', { version: result.latestVersion });
        openUpdateDialog(result);
      } else {
        pendingUpdateInfo = null;
        if (button) button.textContent = tr('update.buttonManual', { version: result.latestVersion });
        showToast(`发现新版本 v${result.latestVersion}（当前 v${result.currentVersion}），再点按钮打开下载页`);
      }
    } else {
      pendingUpdateInfo = null;
      pendingUpdateUrl = '';
      if (button) {
        button.textContent = '已是最新';
        clearTimeout(checkForUpdates._resetTimer);
        checkForUpdates._resetTimer = setTimeout(() => {
          if (!updateCheckPending && !pendingUpdateInfo && !pendingUpdateUrl && button.textContent === '已是最新') {
            button.textContent = '检查更新';
          }
        }, 4000);
      }
      const via = result.sourceLabel ? ` · ${result.sourceLabel}` : '';
      showToast(`当前已是最新版本（v${result.currentVersion}${via}）`);
    }
  } catch {
    showToast('检查更新失败，请检查网络连接');
    if (button) button.textContent = '检查更新';
  } finally {
    updateCheckPending = false;
    if (button) button.disabled = false;
  }
}

document.querySelector('#exportConfigButton').addEventListener('click', () => void exportConfig());
document.querySelector('#checkUpdateButton')?.addEventListener('click', () => void checkForUpdates());
document.querySelector('#exportDiagnosticsButton')?.addEventListener('click', () => void exportDiagnostics());
document.querySelector('#importConfigButton').addEventListener('click', () => void importConfig());
const sponsorDialog = document.querySelector('#sponsorDialog');
document.querySelector('#sponsorButton')?.addEventListener('click', () => {
  if (sponsorDialog && !sponsorDialog.open) sponsorDialog.showModal();
});
sponsorDialog?.addEventListener('click', (event) => {
  if (event.target === sponsorDialog) sponsorDialog.close();
});

const DEFAULT_DROP_HINT = '释放以添加到程序坞';

function canAcceptDroppedFiles(item) {
  if (!item || item.type === 'separator' || typeof item.target !== 'string') return false;
  const target = item.target.trim();
  return /^(?:[a-z]:[\\/]|\\\\|\/).+\.(?:exe|lnk)$/i.test(target) || /^(?:notepad|notepad\.exe|wt|wt\.exe|code|code\.exe)$/i.test(target);
}

// === v0.28.0: Local Daily App Usage Duration Tracker & Drop Shelf ===
let lastUsageSampleAt = 0;
function usageTodayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function recordActiveAppUsage(activeWin) {
  if (isSettingsWindow || isTopBarWindow || isMirrorDock || !activeWin?.appName) return;
  const now = Date.now();
  const elapsedSec = lastUsageSampleAt ? Math.round((now - lastUsageSampleAt) / 1000) : 0;
  lastUsageSampleAt = now;
  if (elapsedSec < 1 || elapsedSec > 20) return;
  try {
    const store = readJSON(USAGE_STATS_KEY, {});
    const today = usageTodayKey();
    const bucket = (store && typeof store[today] === 'object' && store[today]) ? store[today] : {};
    const key = String(activeWin.exeKey || activeWin.appName).toLowerCase().slice(0, 160);
    const cur = bucket[key] || { name: boundedString(activeWin.appName, 40) || '应用', seconds: 0 };
    cur.seconds = (Number(cur.seconds) || 0) + elapsedSec;
    cur.name = boundedString(activeWin.appName, 40) || cur.name;
    bucket[key] = cur;
    const pruned = {};
    const keys = Object.keys(store || {}).filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-6);
    for (const k of keys) pruned[k] = store[k];
    pruned[today] = bucket;
    localStorage.setItem(USAGE_STATS_KEY, JSON.stringify(pruned));
  } catch {}
}
function readTodayUsageStats() {
  try {
    const store = readJSON(USAGE_STATS_KEY, {});
    const bucket = store?.[usageTodayKey()];
    if (!bucket || typeof bucket !== 'object') return [];
    return Object.values(bucket).filter(v => v && v.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 12);
  } catch { return []; }
}

function readDropShelfItems() {
  const raw = readJSON(DROP_SHELF_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.map(entry => {
    if (!entry || typeof entry !== 'object') return null;
    const target = safeTarget(entry.path || entry.target);
    if (!target) return null;
    const k = targetKey(target);
    if (seen.has(k)) return null;
    seen.add(k);
    return { path: target, name: boundedString(entry.name || targetName(target), 64) || '文件' };
  }).filter(Boolean).slice(0, 32);
}
let dropShelfItems = readDropShelfItems();
function saveDropShelfItems(next) {
  dropShelfItems = Array.isArray(next) ? next.slice(0, 32) : [];
  try { localStorage.setItem(DROP_SHELF_KEY, JSON.stringify(dropShelfItems)); } catch {}
  updateDropShelfIcon();
  renderDropShelfPopover();
}
function updateDropShelfIcon() {
  const art = dockRow?.querySelector('[data-system-id="drop-shelf"]');
  if (!art) return;
  const dark = document.documentElement.dataset.theme !== 'light';
  const img = art.querySelector('.dock-icon img');
  const lbl = art.querySelector('.dock-label');
  const src = window.dockIcons?.dropShelfDataUrl?.(dropShelfItems.length, dark) || '';
  if (img && src) img.src = src;
  if (lbl) lbl.textContent = dropShelfItems.length ? `暂存架 (${dropShelfItems.length})` : '文件暂存架';
}
function addPathsToDropShelf(paths) {
  if (!Array.isArray(paths) || !paths.length) return 0;
  const seen = new Set(dropShelfItems.map(i => targetKey(i.path)));
  const added = [];
  for (const raw of paths) {
    const clean = safeTarget(raw);
    if (!clean) continue;
    const k = targetKey(clean);
    if (seen.has(k)) continue;
    seen.add(k);
    added.push({ path: clean, name: boundedString(targetName(clean), 64) || clean });
  }
  if (!added.length) { showToast('这些文件已在暂存架中'); return 0; }
  saveDropShelfItems([...added, ...dropShelfItems].slice(0, 32));
  showToast(`已暂存 ${added.length} 个文件到中转架`);
  return added.length;
}
function renderDropShelfPopover() {
  const listEl = document.querySelector('#dropShelfList');
  const emptyEl = document.querySelector('#dropShelfEmpty');
  if (!listEl) return;
  listEl.replaceChildren();
  if (emptyEl) emptyEl.hidden = dropShelfItems.length > 0;
  for (const entry of dropShelfItems) {
    const row = document.createElement('div');
    row.className = 'shelf-row';
    row.setAttribute('role', 'listitem');
    const main = document.createElement('button');
    main.type = 'button';
    main.className = 'shelf-row-main';
    main.title = entry.path;
    const nSpan = document.createElement('span');
    nSpan.className = 'shelf-row-name';
    nSpan.textContent = entry.name;
    const pSpan = document.createElement('span');
    pSpan.className = 'shelf-row-path';
    pSpan.textContent = entry.path;
    main.append(nSpan, pSpan);
    main.addEventListener('click', () => void window.dockAPI?.openTarget?.(entry.path));
    const revBtn = document.createElement('button');
    revBtn.type = 'button';
    revBtn.className = 'shelf-row-btn';
    revBtn.textContent = '📂';
    revBtn.title = '在文件夹中定位';
    revBtn.addEventListener('click', () => void window.dockAPI?.revealTarget?.(entry.path));
    const cpBtn = document.createElement('button');
    cpBtn.type = 'button';
    cpBtn.className = 'shelf-row-btn';
    cpBtn.textContent = '⧉';
    cpBtn.title = '复制文件路径';
    cpBtn.addEventListener('click', async () => {
      try {
        if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(entry.path);
        else await navigator.clipboard.writeText(entry.path);
        showToast('已复制文件路径');
      } catch {}
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'shelf-row-btn';
    delBtn.textContent = '×';
    delBtn.title = '从暂存架移除';
    delBtn.addEventListener('click', () => saveDropShelfItems(dropShelfItems.filter(it => it.path !== entry.path)));
    row.append(main, revBtn, cpBtn, delBtn);
    listEl.appendChild(row);
  }
}
async function toggleDropShelfPopover() {
  const pop = document.querySelector('#dropShelfPopover');
  if (!pop) return;
  if (!pop.hidden) { closeAllStatusFlyouts(); return; }
  renderDropShelfPopover();
  await openStatusFlyout(pop, 320);
}

function resolveDropIntent(eventTarget) {
  const islandHud = document.querySelector('#dynamicIslandHud');
  if (islandHud && !islandHud.hidden && eventTarget?.closest?.('#dynamicIslandHud')) {
    return { mode: 'drop-notch', article: null, dropPopover: islandHud, hint: '释放以存入灵动岛文件托盘', dropEffect: 'copy' };
  }
  const shelfPop = document.querySelector('#dropShelfPopover');
  if (shelfPop && !shelfPop.hidden && eventTarget?.closest?.('#dropShelfPopover')) {
    return { mode: 'drop-shelf', article: null, dropPopover: shelfPop, hint: '释放以暂存到文件中转架', dropEffect: 'copy' };
  }
  const gp = document.querySelector('#groupPopover');
  if (gp && !gp.hidden && groupPopoverState && eventTarget?.closest?.('#groupPopover')) {
    const group = items.find((entry) => entry.id === groupPopoverState.groupId && entry.type === 'group');
    if (group) {
      const card = eventTarget.closest('.group-app-card[data-child-id]');
      if (card) {
        const child = (group.children || []).find((c) => c.id === card.dataset.childId);
        if (child && canAcceptDroppedFiles(child)) {
          return { mode: 'open-with', article: null, dropCard: card, item: child, hint: `用 ${child.name} 打开`, dropEffect: 'link' };
        }
      }
      return { mode: 'add-to-group', article: null, dropPopover: gp, item: group, hint: `释放以添加到分组“${group.name}”`, dropEffect: 'copy' };
    }
  }
  const article = eventTarget?.closest?.('.dock-item');
  if (article?.dataset.systemId === 'drop-shelf') {
    return { mode: 'drop-shelf', article, hint: '释放以暂存到文件中转架', dropEffect: 'copy' };
  }
  if (article?.dataset.systemId === 'recycle-bin') {
    return { mode: 'trash', article, hint: '释放以移入回收站', dropEffect: 'move' };
  }
  if (article?.dataset.runningExe) {
    const group = openWindowsByExe.get(article.dataset.runningExe);
    if (group?.exe) {
      const virtualItem = { id: `running:${group.exeKey}`, name: group.appName, target: group.exe };
      if (canAcceptDroppedFiles(virtualItem)) {
        return { mode: 'open-with', article, item: virtualItem, hint: `用 ${group.appName} 打开`, dropEffect: 'link' };
      }
    }
  }
  if (article?.dataset.id) {
    const item = items.find((entry) => entry.id === article.dataset.id);
    if (item?.type === 'group') {
      return { mode: 'add-to-group', article, item, hint: `释放以添加到分组“${item.name}”`, dropEffect: 'copy' };
    }
    if (canAcceptDroppedFiles(item)) {
      return { mode: 'open-with', article, item, hint: `用 ${item.name} 打开`, dropEffect: 'link' };
    }
  }
  return { mode: 'pin', article: null, hint: DEFAULT_DROP_HINT, dropEffect: 'copy' };
}

function clearDropHover() {
  dockRow.querySelectorAll('.dock-item.is-drop-hover, .dock-item.is-drop-danger').forEach((node) => {
    node.classList.remove('is-drop-hover', 'is-drop-danger');
  });
  const gp = document.querySelector('#groupPopover');
  if (gp) {
    gp.classList.remove('is-external-drop');
    gp.querySelectorAll('.group-app-card.is-drop-target').forEach((node) => node.classList.remove('is-drop-target'));
  }
}

function applyDropVisual(intent) {
  clearDropHover();
  if (intent.article) {
    intent.article.classList.add('is-drop-hover');
    if (intent.mode === 'trash') intent.article.classList.add('is-drop-danger');
  }
  if (intent.dropPopover) intent.dropPopover.classList.add('is-external-drop');
  if (intent.dropCard) intent.dropCard.classList.add('is-drop-target');
  dockShell.classList.toggle('is-drop-target', intent.mode === 'pin');
  dropHint.classList.toggle('is-danger', intent.mode === 'trash');
  dropHint.textContent = intent.hint;
  dropHint.hidden = false;
}

function resetDropHint() {
  clearDropHover();
  dockShell.classList.remove('is-drop-target');
  dropHint.classList.remove('is-danger');
  dropHint.textContent = DEFAULT_DROP_HINT;
  dropHint.hidden = true;
}

function clearLaunchAnimations() {
  dockRow.querySelectorAll('.dock-item.is-launching').forEach((node) => {
    clearTimeout(node._launchBounceTimer);
    node.classList.remove('is-launching');
  });
}

function pulseDockArticle(article) {
  if (!article || isSettingsWindow || !isForegroundActive()) return;
  if (settings.clickSound && settings.clickSound !== 'off') {
    window.lumeSoundFx?.play?.(settings.clickSound, settings.customClickSoundData || '');
  }
  if (settings.clickEffect === 'off') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  clearTimeout(article._launchBounceTimer);
  article.classList.remove('is-launching');
  void article.offsetWidth;
  article.classList.add('is-launching');
  const finish = () => {
    clearTimeout(article._launchBounceTimer);
    article.classList.remove('is-launching');
  };
  article.addEventListener('animationend', finish, { once: true });
  article._launchBounceTimer = setTimeout(finish, 680);
}

let lastHoveredSoundCell = null;
dockRow?.addEventListener('pointerover', (event) => {
  if (isSettingsWindow || !settings.hoverSound || settings.hoverSound === 'off') return;
  const cell = event.target?.closest?.('.dock-item:not(.dock-separator)');
  if (!cell || cell === lastHoveredSoundCell) return;
  lastHoveredSoundCell = cell;
  window.lumeSoundFx?.playHover?.(settings.hoverSound, settings.customHoverSoundData || '');
});
dockRow?.addEventListener('pointerleave', () => { lastHoveredSoundCell = null; });

function pulseDockItem(id) {
  const article = [...dockRow.querySelectorAll('.dock-item[data-id]')].find((node) => node.dataset.id === id);
  pulseDockArticle(article);
}

resetDropHint();
window.addEventListener('dragend', resetDropHint);
window.addEventListener('blur', resetDropHint);
document.addEventListener('visibilitychange', () => { if (document.hidden) { resetDropHint(); clearLaunchAnimations(); } });
document.addEventListener('keydown', event => { if (event.key === 'Escape') { resetDropHint(); finishDockReorder({ commit: false }); } });

dockShell.addEventListener('dragenter', (event) => {
  if (![...event.dataTransfer?.types || []].includes('Files')) return;
  event.preventDefault();
  applyDropVisual(resolveDropIntent(event.target));
});
dockShell.addEventListener('dragover', (event) => {
  if (![...event.dataTransfer?.types || []].includes('Files')) return;
  event.preventDefault();
  const intent = resolveDropIntent(event.target);
  event.dataTransfer.dropEffect = intent.dropEffect;
  applyDropVisual(intent);
});
dockShell.addEventListener('dragleave', (event) => {
  if (event.relatedTarget && dockShell.contains(event.relatedTarget)) return;
  resetDropHint();
});
async function handleExternalFileDrop(eventTarget, paths) {
  const intent = resolveDropIntent(eventTarget);
  resetDropHint();
  if (!Array.isArray(paths) || !paths.length) return;
  if (intent.mode === 'drop-notch') {
    if (typeof v034Ctrl !== 'undefined' && v034Ctrl?.openDropNotch) {
      v034Ctrl.openDropNotch({ droppedPaths: paths, force: true });
    } else {
      addPathsToDropShelf(paths);
    }
    return;
  }
  if (intent.mode === 'drop-shelf') {
    if (addPathsToDropShelf(paths) > 0) {
      pulseDockArticle(dockRow?.querySelector('[data-system-id="drop-shelf"]'));
    }
    return;
  }
  if (intent.mode === 'trash') {
    if (!window.dockAPI?.trashFiles) { showToast('请在 Windows 应用中使用回收站'); return; }
    try {
      const result = await window.dockAPI.trashFiles(paths);
      if (result.ok) {
        pulseDockArticle(dockRow.querySelector('[data-system-id="recycle-bin"]'));
        setTimeout(() => void refreshRecycleBinState(true), 250);
        const extra = [];
        if (result.skipped) extra.push(`${result.skipped} 个受保护路径已跳过`);
        if (result.failed) extra.push(`${result.failed} 个未能移入`);
        showToast(`已将 ${result.trashed} 个项目移入回收站${extra.length ? `（${extra.join('，')}）` : ''}`);
      } else {
        showToast(result.message || '移入回收站失败');
      }
    } catch { showToast('移入回收站失败，请重试'); }
    return;
  }
  if (intent.mode === 'open-with' && intent.item) {
    if (!window.dockAPI?.openTargetWith) { showToast('请在桌面应用中使用拖入打开文件'); return; }
    try {
      const result = await window.dockAPI.openTargetWith(intent.item.target, paths);
      if (result.ok) {
        pulseDockItem(intent.item.id);
        recordRecent(intent.item);
        showToast(`已用 ${intent.item.name} 打开 ${result.count || paths.length} 个项目`);
      } else {
        showToast(result.message || `无法用 ${intent.item.name} 打开文件`);
      }
    } catch { showToast(`无法用 ${intent.item.name} 打开文件，请重试`); }
    return;
  }
  if (intent.mode === 'add-to-group' && intent.item) {
    addDroppedTargetsToGroup(intent.item.id, paths);
    return;
  }
  addDroppedTargets(paths);
}

window.__lumeExternalDrag = {
  over: (target) => {
    if (typeof iconEditor !== 'undefined' && iconEditor?.isOpen?.()) {
      iconEditor.setDropActive?.(true);
      return;
    }
    const bgDrop = target?.closest?.('#dockBgImageDropZone');
    document.querySelector('#dockBgImageDropZone')?.classList.toggle('is-drop-ready', Boolean(bgDrop));
    if (bgDrop || isSettingsWindow) return;
    applyDropVisual(resolveDropIntent(target));
  },
  leave: () => {
    if (typeof iconEditor !== 'undefined') iconEditor?.setDropActive?.(false);
    document.querySelector('#dockBgImageDropZone')?.classList.remove('is-drop-ready');
    resetDropHint();
  },
  drop: async (target, paths) => {
    document.querySelector('#dockBgImageDropZone')?.classList.remove('is-drop-ready');
    if (typeof iconEditor !== 'undefined' && iconEditor?.isOpen?.()) {
      await iconEditor.handleExternalDrop?.(paths);
      return;
    }
    if (target?.closest?.('#dockBgImageDropZone')) {
      await handleDockBgImagePathDrop(paths);
      return;
    }
    if (isSettingsWindow) return;
    await handleExternalFileDrop(target, paths);
  },
};

dockShell.addEventListener('drop', async (event) => {
  const hasFiles = [...event.dataTransfer?.types || []].includes('Files');
  const paths = hasFiles ? [...(event.dataTransfer?.files || [])].map((file) => window.dockAPI?.getPathForFile?.(file) || file.path || '').filter(Boolean) : [];
  if (!hasFiles) { resetDropHint(); return; }
  event.preventDefault();
  await handleExternalFileDrop(event.target, paths);
});

function iconContent(item) {
  if (item?.type === 'group') {
    const custom = window.customIconStore?.get(item);
    if (custom) return `<img src="${escapeHtml(custom)}" alt="" draggable="false" />`;
    const presetCover = item.coverIcon ? window.dockIcons?.groupCoverDataUrl?.(item.coverIcon) : null;
    if (presetCover) return `<img src="${escapeHtml(presetCover)}" alt="" draggable="false" />`;
    const preview = (Array.isArray(item.children) ? item.children : []).slice(0, 4);
    let cells = '';
    for (let i = 0; i < 4; i++) {
      const child = preview[i];
      if (!child) {
        cells += '<span class="dock-group-cell is-empty"></span>';
      } else {
        const src = window.dockIcons.preferred(child) || dockIconCache.get(targetKey(child.target)) || window.dockIcons.fallback(child);
        cells += `<span class="dock-group-cell" data-child-target="${escapeHtml(child.target)}"><img src="${escapeHtml(src)}" alt="" draggable="false" /></span>`;
      }
    }
    return `<span class="dock-group-grid" aria-hidden="true">${cells}</span>`;
  }
  const icon = window.dockIcons.preferred(item) || (item?.target ? dockIconCache.get(targetKey(item.target)) : null) || window.dockIcons.fallback(item);
  return `<img src="${escapeHtml(icon)}" alt="" draggable="false" />`;
}

function stylesFor(item) {
  const [bg, fg] = colorMap[item.color] || colorMap.amber;
  return `--icon-bg:${bg};--icon-color:${fg};`;
}

function renderDock() {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  const runningSection = settings.showRunningApps && dynamicRunningApps.length
    ? `<article class="dock-item dock-separator dock-running-divider" data-sep-role="running" role="separator" aria-label="运行中应用分隔线"><span></span></article>` + dynamicRunningApps.map(group => {
      const iconKey = group.rawExeKey || group.exeKey;
      const cachedIcon = runningIconCache.get(iconKey) || runningIconCache.get(group.exeKey);
      const fakeItem = { id: `running:${group.exeKey}`, name: group.appName, target: group.exe, glyph: group.appName.slice(0, 1).toUpperCase(), color: 'blue' };
      const imgMarkup = cachedIcon ? `<img src="${escapeHtml(cachedIcon)}" alt="" draggable="false" />` : iconContent(fakeItem);
      const instancePill = group.multiAccount && group.instanceIndex > 1
        ? `<span class="dock-instance-pill" aria-hidden="true">${group.instanceIndex}</span>`
        : '';
      const cls = `dock-item dock-running-item is-running${group.windows.length > 1 ? ' has-multi-windows' : ''}${group.active ? ' is-active-app' : ''}`;
      return `<article class="${cls}" data-running-exe="${escapeHtml(group.exeKey)}"${cachedIcon ? ' data-icon-loaded="true"' : ''}>
    <button class="dock-icon" style="${stylesFor({ color: 'blue' })}" type="button" aria-label="切换到 ${escapeHtml(group.appName)}（${group.windows.length} 个窗口）">${imgMarkup}${instancePill}</button>
    <span class="dock-label">${escapeHtml(group.appName)}</span>
  </article>`;
    }).join('')
    : '';
  const driveSection = settings.showRemovableDrives && removableDrives.length
    ? `<article class="dock-item dock-separator dock-drive-divider" data-sep-role="drive" role="separator" aria-label="可移动磁盘分隔线"><span></span></article>` + removableDrives.map(drive => {
      const iconUrl = window.dockIcons?.removableDriveIconDataUrl?.(drive.letter) || '';
      const tip = drive.sizeText ? `${drive.label} · ${drive.sizeText}（右键安全弹出）` : `${drive.label}（右键安全弹出）`;
      return `<article class="dock-item dock-drive-item" data-system-id="drive:${escapeHtml(drive.letter)}" data-drive-letter="${escapeHtml(drive.letter)}" data-drive-root="${escapeHtml(drive.rootPath)}" title="${escapeHtml(tip)}">
    <button class="dock-icon" type="button" aria-label="${escapeHtml(tip)}"><img src="${escapeHtml(iconUrl)}" alt="" draggable="false" /></button>
    <span class="dock-label">${escapeHtml(drive.label)}</span>
  </article>`;
    }).join('')
    : '';
  dockTrayById.clear();
  const visibleTray = computeVisibleDockTrayItems();
  const trayMode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
  const trayLayout = ['horizontal', 'vertical', 'grid'].includes(settings.dockTrayLayout) ? settings.dockTrayLayout : 'horizontal';
  const buildInlineTrayMarkup = (entries) => {
    if (!entries.length) return '';
    const usedTrayKeys = new Map();
    const prepared = entries.map((entry, idx) => {
      const baseKey = `${String(entry.target || entry.exe || '').trim().toLowerCase()}|${Number(entry.pid) || 0}|${String(entry.name || '').trim().toLowerCase()}` || `tray-slot-${idx}`;
      const seenCount = (usedTrayKeys.get(baseKey) || 0) + 1;
      usedTrayKeys.set(baseKey, seenCount);
      const trayStableKey = seenCount === 1 ? baseKey : `${baseKey}#${seenCount}`;
      dockTrayById.set(trayStableKey, entry);
      const iconSrc = resolveLocalTrayIcon(entry);
      const tip = `${entry.name}（后台托盘 · 左键唤起 / 右键菜单）`;
      const visual = iconSrc
        ? `<img src="${escapeHtml(iconSrc)}" alt="" draggable="false" />`
        : `<span class="dock-tray-badge">${escapeHtml((entry.name || '?').slice(0, 1).toUpperCase())}</span>`;
      const sig = `${trayStableKey}:${entry.runningHidden ? 1 : 0}:${iconSrc ? iconSrc.slice(0, 32) : 'b'}`;
      return { entry, trayStableKey, tip, visual, sig };
    });
    if (isTrayTwoRowStackActive()) {
      const cols = [];
      for (let i = 0; i < prepared.length; i += 2) {
        const pair = prepared.slice(i, i + 2);
        const stackKey = `stack:${pair.map(p => p.trayStableKey).join('||')}`;
        const stackSig = pair.map(p => p.sig).join('||');
        const slotsHtml = pair.map(p => `<div class="dock-tray-slot${p.entry.runningHidden ? ' is-hidden-resident' : ''}" data-tray-id="${escapeHtml(p.trayStableKey)}" data-tray-key="${escapeHtml(p.trayStableKey)}">
      <button class="dock-icon" type="button" aria-label="${escapeHtml(p.tip)}">${p.visual}</button>
      <span class="dock-label">${escapeHtml(p.entry.name)}</span>
    </div>`).join('');
        cols.push(`<article class="dock-item dock-tray-stack" data-tray-stack="1" data-tray-key="${escapeHtml(stackKey)}" data-tray-sig="${escapeHtml(stackSig)}">${slotsHtml}</article>`);
      }
      return cols.join('');
    }
    return prepared.map(p => `<article class="dock-item dock-tray-item${p.entry.runningHidden ? ' is-hidden-resident' : ''}" data-tray-id="${escapeHtml(p.trayStableKey)}" data-tray-key="${escapeHtml(p.trayStableKey)}">
    <button class="dock-icon" type="button" aria-label="${escapeHtml(p.tip)}">${p.visual}</button>
    <span class="dock-label">${escapeHtml(p.entry.name)}</span>
  </article>`).join('');
  };
  let dockTraySection = '';
  const trayInlineLimit = getEffectiveTrayInlineLimit();
  if (trayMode === 'collapsed') {
    const pinnedInline = visibleTray.filter(e => isTrayEntryPinned(e)).slice(0, trayInlineLimit);
    const foldedCount = pinnedInline.length > 0 ? Math.max(0, visibleTray.length - pinnedInline.length) : visibleTray.length;
    const tip = visibleTray.length > 0
      ? `后台托盘抽屉（${visibleTray.length} 个应用 · 左键展开开关 / 右键切换排列）`
      : '后台托盘抽屉（左键展开 / 右键切换排列）';
    dockTraySection = `<article class="dock-item dock-separator dock-tray-divider" data-sep-role="tray" role="separator" aria-label="后台托盘分隔线"><span></span></article>`
      + buildInlineTrayMarkup(pinnedInline)
      + `<article class="dock-item dock-tray-item dock-tray-folder" data-system-id="tray-folder" data-tray-folder="1">
    <button class="dock-icon" type="button" aria-label="${escapeHtml(tip)}"><span class="dock-tray-folder-chevron" aria-hidden="true">⌃</span>${settings.showTrayCountBadge && foldedCount > 0 ? `<span class="dock-tray-count-badge">${foldedCount > 99 ? '99+' : foldedCount}</span>` : ''}</button>
    <span class="dock-label">托盘</span>
  </article>`;
  } else if (trayMode === 'expanded') {
    if (visibleTray.length) {
      const shownTray = visibleTray.slice(0, trayInlineLimit);
      const overflowTrayCount = Math.max(0, visibleTray.length - shownTray.length);
      const trailingControl = overflowTrayCount > 0
        ? `<article class="dock-item dock-tray-item dock-tray-more" data-system-id="tray-more" data-tray-more="1">
    <button class="dock-icon" type="button" aria-label="查看其余 ${overflowTrayCount} 个后台托盘应用">+${overflowTrayCount}</button>
    <span class="dock-label">更多托盘</span>
  </article>`
        : '';
      dockTraySection = `<article class="dock-item dock-separator dock-tray-divider" data-sep-role="tray" role="separator" aria-label="后台托盘分隔线"><span></span></article>`
        + buildInlineTrayMarkup(shownTray)
        + trailingControl;
    }
  }
  const clockPos = settings.dockClockPosition || 'right';
  const isFloatClock = settings.showDockClock && (clockPos === 'float-right' || clockPos === 'float-left');
  let dockClockLeftSection = '';
  let dockClockBeforeTraySection = '';
  let dockClockRightSection = '';
  if (settings.showDockClock && !isFloatClock) {
    const clock = formatDockClockParts(new Date());
    const tileMarkup = `<article class="dock-item dock-clock-item is-style-${escapeHtml(clock.style)}" data-system-id="dock-clock" data-dock-clock="1" title="${escapeHtml(clock.titleText)}">
    <button class="dock-icon dock-clock-btn" id="dockClockBtn" type="button" aria-label="${escapeHtml(clock.titleText)}">
      <span class="dock-clock-time" id="dockClockTime">${escapeHtml(clock.timeText)}</span>
      <span class="dock-clock-sub${clock.subIsSeconds ? ' is-seconds' : ''}" id="dockClockSub"${clock.subText ? '' : ' hidden'}>${escapeHtml(clock.subText)}</span>
    </button>
    <span class="dock-label" id="dockClockLabel">${escapeHtml(clock.labelText)}</span>
  </article>`;
    const dividerMarkup = `<article class="dock-item dock-separator dock-clock-divider" data-sep-role="clock" role="separator" aria-label="时间方块分隔线"><span></span></article>`;
    if (clockPos === 'left') dockClockLeftSection = tileMarkup + dividerMarkup;
    else if (clockPos === 'before-tray') dockClockBeforeTraySection = dividerMarkup + tileMarkup;
    else dockClockRightSection = dividerMarkup + tileMarkup;
  }
  const nativeDragAttr = window.__TAURI__?.core?.invoke ? 'draggable="false"' : 'draggable="true"';
  const dropShelfSection = settings.showDropShelf ? `<article class="dock-item drop-shelf-item" data-system-id="drop-shelf" title="文件暂存中转架（拖入文件暂存，点击展开复制/打包 ZIP）">
    <button class="dock-icon" id="dropShelfButton" type="button" aria-label="文件暂存中转架"><img src="${escapeHtml(window.dockIcons?.dropShelfDataUrl?.(dropShelfItems.length, document.documentElement.dataset.theme !== 'light') || '')}" alt="" draggable="false" /></button>
    <span class="dock-label">${escapeHtml(dropShelfItems.length ? `暂存架 (${dropShelfItems.length})` : '文件暂存架')}</span>
  </article>` : '';
  const recycleBinSection = settings.showRecycleBin ? `<article class="dock-item recycle-bin-item" data-system-id="recycle-bin">
    <button class="dock-icon" id="recycleBinButton" type="button" aria-label="${escapeHtml(recycleBinCount > 0 ? tr('dock.openRecycleCountAria', { count: recycleBinCount }) : tr('dock.openRecycleAria'))}">${iconContent({ id: 'recycle-bin', name: tr('dock.recycleBin'), full: recycleBinCount > 0 })}</button>
    <span class="dock-label">${escapeHtml(recycleBinCount > 0 ? tr('dock.recycleBinCount', { count: recycleBinCount }) : tr('dock.recycleBin'))}</span>
  </article>` : '';
  const dockWidgetSection = buildDockWidgetsMarkup();
  const startMenuSection = settings.glassStartMenu ? `<article class="dock-item start-menu-dock-item" data-system-id="start-menu">
    <button class="dock-icon" id="startMenuButton" type="button" aria-label="${activeLocale() === 'en-US' ? 'Open Glass Start Menu' : '打开玻璃开始菜单'}" aria-controls="glassStartMenuPopover"><img src="${escapeHtml(window.dockIcons?.startMenuDataUrl?.(document.documentElement.dataset.theme !== 'light', settings.accentColor) || '')}" alt="" draggable="false" /></button>
    <span class="dock-label">${activeLocale() === 'en-US' ? 'Start' : '开始'}</span>
  </article>` : '';
  const settingsButtonSection = settings.showSettingsInDock
    ? `<article class="dock-item dock-footer" data-system-id="settings"><button class="dock-icon" id="settingsButton" type="button" aria-label="${escapeHtml(tr('dock.openSettingsAria'))}">${iconContent({id:'settings',name:tr('dock.settings')})}</button><span class="dock-label">${escapeHtml(tr('dock.settings'))}</span></article>`
    : '';
  const fullMarkup = dockClockLeftSection + startMenuSection + `<article class="dock-item launcher-dock-item" data-system-id="apps">
    <button class="dock-icon" id="appsButton" type="button" style="${stylesFor({ color: 'blue' })}" aria-label="${escapeHtml(tr('dock.openAppsAria'))}" aria-controls="launcherPanel">${iconContent({ id: 'apps', name: tr('dock.apps') })}</button>
    <span class="dock-label">${escapeHtml(tr('dock.apps'))}</span>
  </article>` + items.map((item) => item.type === 'separator' ? `<article class="dock-item dock-separator" data-id="${escapeHtml(item.id)}" ${nativeDragAttr} role="separator" aria-label="${escapeHtml(tr('dock.separator'))}"><span></span></article>` : `<article class="dock-item${item.type === 'group' ? ' dock-group-item' : ''}" data-id="${escapeHtml(item.id)}" ${nativeDragAttr}>
    <button class="dock-icon" style="${stylesFor(item)}" type="button" aria-label="${escapeHtml(item.type === 'group' ? tr('dock.openGroupAria', { name: item.name }) : tr('dock.openItemAria', { name: item.name }))}">${iconContent(item)}</button>
    <span class="dock-label">${escapeHtml(item.name)}</span>
  </article>`).join('') + runningSection + driveSection + dockWidgetSection + settingsButtonSection + dockClockBeforeTraySection + dockTraySection + dropShelfSection + recycleBinSection + dockClockRightSection;
  if (window.lumeDockPatch?.patchDockChildren) {
    const tpl = document.createElement('template');
    tpl.innerHTML = fullMarkup;
    window.lumeDockPatch.patchDockChildren(dockRow, [...tpl.content.children]);
  } else {
    dockRow.innerHTML = fullMarkup;
  }
  dockMotion.refresh({ preservePointer: Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.()) });
  renderFloatClock();
  paintRunningIndicators();
  hydrateDockIcons();
  dockSpanDeficitBoost = 0;
  dockSpanDeficitRetries = 0;
  scheduleSyncDockTightSpan();
  if (typeof syncDockIslandsLayout === 'function') {
    syncDockIslandsLayout();
    requestAnimationFrame(() => syncDockIslandsLayout());
  }
  scheduleReportHitRects();
}

function syncDockIslandsLayout({ deferred = false } = {}) {
  if (isSettingsWindow || isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  const dockEl = document.querySelector('#dock');
  if (!dockEl || !dockRow || !window.lumeDockIslands?.syncDockIslandsBackdrop) return;
  const enabled = settings.dockShape === 'islands' && !settings.hideDockBackground;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const padX = Number.isFinite(Number(settings.dockPaddingX)) ? Number(settings.dockPaddingX) : 14;
  const padY = Number.isFinite(Number(settings.dockPaddingY)) ? Number(settings.dockPaddingY) : 12;
  const opts = {
    enabled,
    vertical,
    padX: Math.max(8, Math.min(20, padX)),
    padY: Math.max(6, Math.min(18, padY)),
  };
  if (deferred && window.lumeDockIslands.scheduleSyncDockIslandsBackdrop) {
    window.lumeDockIslands.scheduleSyncDockIslandsBackdrop(dockEl, dockRow, opts);
  } else {
    window.lumeDockIslands.syncDockIslandsBackdrop(dockEl, dockRow, opts);
  }
}

function positionFloatClock() {
  if (!dockFloatClock || dockFloatClock.hidden || isSettingsWindow || isTopBarWindow) return;
  const shellEl = dockShell;
  const dockEl = document.querySelector('#dock');
  if (!shellEl || !dockEl) return;
  const shellRect = shellEl.getBoundingClientRect();
  if (shellRect.width < 40 || shellRect.height < 40) return;
  const pos = settings.dockClockPosition || 'right';
  const isRight = pos === 'float-right';
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const gap = Number.isFinite(Number(settings.dockClockGap)) ? settings.dockClockGap : 12;
  const offsetY = Number.isFinite(Number(settings.dockClockOffsetY)) ? settings.dockClockOffsetY : 0;
  const glassInset = currentGlassInset();
  const floatRect = dockFloatClock.getBoundingClientRect();
  const cw = floatRect.width || settings.dockClockWidth || 84;
  const ch = floatRect.height || settings.dockClockHeight || 60;
  const sampleIcon = settings.hideDockBackground
    ? dockRow?.querySelector('.dock-item:not(.dock-separator):not(.dock-clock-item)')
    : null;
  const sampleRect = sampleIcon?.getBoundingClientRect?.() || null;

  const padY = Number.isFinite(Number(settings.dockPaddingY)) ? Number(settings.dockPaddingY) : 12;
  if (!vertical) {
    shellEl.style.setProperty('--clock-float-reserve', `${Math.ceil(cw + gap + 14)}px`);
    // Evaluate crowding from the invariant unshifted centered natural Dock geometry so toggling
    // `.is-crowded-float` (which shifts `.dock` via translateX) never oscillates back and forth.
    const naturalDockW = Math.min(shellRect.width, parseFloat(dockEl.style.width) || dockEl.offsetWidth || shellRect.width);
    const unshiftedPillLeft = (shellRect.width - naturalDockW) / 2 + glassInset;
    const unshiftedPillRight = (shellRect.width + naturalDockW) / 2 - glassInset;
    const unshiftedIdealLeft = isRight ? (unshiftedPillRight + gap) : (unshiftedPillLeft - gap - cw);
    const crowded = isRight ? (unshiftedIdealLeft + cw + 6 > shellRect.width) : (unshiftedIdealLeft < 6);
    shellEl.classList.toggle('is-crowded-float', crowded);
    const dockRect = dockEl.getBoundingClientRect();
    const pillLeft = dockRect.left - shellRect.left + glassInset;
    const pillRight = dockRect.right - shellRect.left - glassInset;
    const idealLeft = isRight ? (pillRight + gap) : (pillLeft - gap - cw);
    const clampedLeft = Math.max(6, Math.min(Math.max(6, shellRect.width - cw - 6), Math.round(idealLeft)));
    dockFloatClock.style.left = `${clampedLeft}px`;
    dockFloatClock.style.right = '';
    if (settings.dockPosition === 'top') {
      const pillCenterY = sampleRect && sampleRect.height > 0
        ? (sampleRect.top + sampleRect.bottom) / 2
        : (dockRect.top + 4 + (settings.iconSize + padY * 2 + 8) / 2);
      const topPx = Math.max(4, Math.round((pillCenterY - shellRect.top) - ch / 2 + offsetY));
      dockFloatClock.style.top = `${topPx}px`;
      dockFloatClock.style.bottom = '';
    } else {
      const pillCenterY = sampleRect && sampleRect.height > 0
        ? (sampleRect.top + sampleRect.bottom) / 2
        : (dockRect.bottom - 4 - (settings.iconSize + padY * 2) / 2);
      const bottomPx = Math.max(4, Math.round((shellRect.bottom - pillCenterY) - ch / 2 - offsetY));
      dockFloatClock.style.bottom = `${bottomPx}px`;
      dockFloatClock.style.top = '';
    }
  } else {
    shellEl.style.setProperty('--clock-float-reserve', `${Math.ceil(ch + gap + 14)}px`);
    const naturalDockH = Math.min(shellRect.height, parseFloat(dockEl.style.height) || dockEl.offsetHeight || shellRect.height);
    const unshiftedPillTop = (shellRect.height - naturalDockH) / 2 + glassInset;
    const unshiftedPillBottom = (shellRect.height + naturalDockH) / 2 - glassInset;
    const unshiftedIdealTop = isRight ? (unshiftedPillBottom + gap) : (unshiftedPillTop - gap - ch);
    const crowded = isRight ? (unshiftedIdealTop + ch + 6 > shellRect.height) : (unshiftedIdealTop < 6);
    shellEl.classList.toggle('is-crowded-float', crowded);
    const dockRect = dockEl.getBoundingClientRect();
    const pillTop = dockRect.top - shellRect.top + glassInset;
    const pillBottom = dockRect.bottom - shellRect.top - glassInset;
    const idealTop = isRight ? (pillBottom + gap) : (pillTop - gap - ch);
    const clampedTop = Math.max(6, Math.min(Math.max(6, shellRect.height - ch - 6), Math.round(idealTop)));
    dockFloatClock.style.top = `${clampedTop}px`;
    dockFloatClock.style.bottom = '';
    if (settings.dockPosition === 'right') {
      const pillCenterX = sampleRect && sampleRect.width > 0
        ? (sampleRect.left + sampleRect.right) / 2
        : (dockRect.right - 4 - (settings.iconSize + 32) / 2);
      const rightPx = Math.max(4, Math.round((shellRect.right - pillCenterX) - cw / 2 - offsetY));
      dockFloatClock.style.right = `${rightPx}px`;
      dockFloatClock.style.left = '';
    } else {
      const pillCenterX = sampleRect && sampleRect.width > 0
        ? (sampleRect.left + sampleRect.right) / 2
        : (dockRect.left + 4 + (settings.iconSize + 32) / 2);
      const leftPx = Math.max(4, Math.round((pillCenterX - shellRect.left) - cw / 2 + offsetY));
      dockFloatClock.style.left = `${leftPx}px`;
      dockFloatClock.style.right = '';
    }
  }
  scheduleReportHitRects();
}

function renderFloatClock() {
  if (!dockFloatClock) return;
  const pos = settings.dockClockPosition || 'right';
  const showFloat = Boolean(settings.showDockClock && !isSettingsWindow && !isTopBarWindow && (pos === 'float-right' || pos === 'float-left'));
  if (!showFloat) {
    dockFloatClock.hidden = true;
    dockFloatClock.replaceChildren();
    dockShell?.classList.remove('is-crowded-float');
    return;
  }
  const clock = formatDockClockParts(new Date());
  dockFloatClock.hidden = false;
  dockFloatClock.className = `dock-float-clock is-style-${clock.style}`;
  dockFloatClock.dataset.dockClock = '1';
  dockFloatClock.title = clock.titleText;
  dockFloatClock.innerHTML = `<button class="dock-clock-btn dock-float-clock-btn" id="dockClockBtn" type="button" aria-label="${escapeHtml(clock.titleText)}">
    <span class="dock-clock-time" id="dockClockTime">${escapeHtml(clock.timeText)}</span>
    <span class="dock-clock-sub${clock.subIsSeconds ? ' is-seconds' : ''}" id="dockClockSub"${clock.subText ? '' : ' hidden'}>${escapeHtml(clock.subText)}</span>
  </button>`;
  positionFloatClock();
  requestAnimationFrame(positionFloatClock);
}

dockFloatClock?.addEventListener('click', event => {
  const btn = event.target.closest('#dockClockBtn');
  if (!btn) return;
  if (event.detail > 0) btn.blur();
  closeWindowPopover();
  closeFolderStack({ restoreHeight: false });
  closeGroupPopover({ restoreHeight: false });
  void toggleCalendarFlyout();
});

dockFloatClock?.addEventListener('contextmenu', async event => {
  event.preventDefault();
  if (contextMenuPending) return;
  closeWindowPopover();
  closeFolderStack();
  closeGroupPopover();
  const rect = dockFloatClock.getBoundingClientRect();
  const x = event.clientX || Math.round(rect.left + rect.width / 2);
  const y = event.clientY || Math.round(rect.top + rect.height / 2);
  await handleDockClockContextMenu(x, y);
});

let draggingDockId = null;
let draggingDockCommitted = false;
let pointerDockDrag = null;
let suppressNextDockClick = false;
let suppressNextDockClickTimer = null;

let stackMergeTimer = null;
let stackMergeHoverId = null;
let stackMergeArmedId = null;

function clearStackMergeState() {
  clearTimeout(stackMergeTimer);
  stackMergeTimer = null;
  stackMergeHoverId = null;
  stackMergeArmedId = null;
  dockRow?.querySelectorAll('.dock-item.is-stack-target').forEach(n => n.classList.remove('is-stack-target'));
  if (dropHint && !dockShell.classList.contains('is-drop-target')) {
    dropHint.hidden = true;
  }
}

function createGroupFromStack(targetId, draggedId) {
  const targetItem = items.find(e => e.id === targetId && e.type !== 'separator' && e.type !== 'group');
  const draggedItem = items.find(e => e.id === draggedId && e.type !== 'separator' && e.type !== 'group');
  if (!targetItem || !draggedItem || targetId === draggedId) return false;
  const members = [makeGroupMember(targetItem), makeGroupMember(draggedItem)].filter(Boolean);
  if (members.length < 2) return false;
  const group = {
    id: `group-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    type: 'group',
    name: boundedString(`${targetItem.name.slice(0, 6)}等`, 24) || '新建分组',
    children: members,
  };
  const nextItems = [];
  for (const entry of items) {
    if (entry.id === draggedId) continue;
    if (entry.id === targetId) nextItems.push(group);
    else nextItems.push(entry);
  }
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  showToast(`已将「${draggedItem.name}」与「${targetItem.name}」合并为分组（右键可改名）`);
  return true;
}

function reorderDockNodeAtPoint(draggingNode, clientX, clientY) {
  const siblings = [...dockRow.querySelectorAll('.dock-item[data-id]')].filter(node => node !== draggingNode);
  if (!siblings.length) return;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const coord = vertical ? clientY : clientX;
  const draggedEntry = items.find(e => e.id === draggingNode.dataset.id);
  // Stack-to-group detection: dragging a normal app over the center 56% core of another app or group for 480ms arms merge.
  if (draggedEntry && draggedEntry.type !== 'separator' && draggedEntry.type !== 'group') {
    const coreHit = siblings.find(node => {
      const entry = items.find(e => e.id === node.dataset.id);
      if (!entry || entry.type === 'separator') return false;
      const r = node.getBoundingClientRect();
      const span = vertical ? r.height : r.width;
      const start = (vertical ? r.top : r.left) + span * 0.22;
      const end = (vertical ? r.bottom : r.right) - span * 0.22;
      return coord >= start && coord <= end;
    });
    if (coreHit) {
      const tid = coreHit.dataset.id;
      if (stackMergeHoverId !== tid) {
        clearStackMergeState();
        stackMergeHoverId = tid;
        const targetEntry = items.find(e => e.id === tid);
        stackMergeTimer = setTimeout(() => {
          if (draggingDockId && stackMergeHoverId === tid && coreHit.isConnected) {
            stackMergeArmedId = tid;
            coreHit.classList.add('is-stack-target');
            if (dropHint) {
              dropHint.textContent = targetEntry?.type === 'group' ? `松开移入分组「${targetEntry.name}」` : `松开与「${targetEntry?.name || '应用'}」合并建组`;
              dropHint.hidden = false;
            }
          }
        }, 480);
      }
      if (stackMergeArmedId === tid) return;
    } else if (stackMergeHoverId || stackMergeArmedId) {
      clearStackMergeState();
    }
  }
  let insertTarget = null;
  for (const node of siblings) {
    const rect = node.getBoundingClientRect();
    const mid = vertical ? (rect.top + rect.height / 2) : (rect.left + rect.width / 2);
    if (coord < mid) {
      insertTarget = node;
      break;
    }
  }
  const lastSibling = siblings[siblings.length - 1];
  const refNode = insertTarget || lastSibling.nextSibling;
  if (refNode !== draggingNode && draggingNode.nextSibling !== refNode) {
    dockRow.insertBefore(draggingNode, refNode);
  }
}

const TEAR_OFF_ARM_PX = 68;
const TEAR_OFF_DISARM_PX = 44;

function computeDockTearOffDistance(clientX, clientY) {
  const rowRect = dockRow?.getBoundingClientRect?.();
  if (!rowRect) return 0;
  const pos = settings.dockPosition || 'bottom';
  if (pos === 'top') return clientY - rowRect.bottom;
  if (pos === 'left') return clientX - rowRect.right;
  if (pos === 'right') return rowRect.left - clientX;
  return rowRect.top - clientY;
}

function clearDockTearOffVisual() {
  dockRow?.querySelectorAll('.dock-item.is-tear-off').forEach(node => node.classList.remove('is-tear-off'));
  if (dropHint) {
    dropHint.classList.remove('is-tear-off');
    if (!dockShell.classList.contains('is-drop-target')) {
      dropHint.classList.remove('is-danger');
      dropHint.hidden = true;
    }
  }
}

function finishDockReorder({ commit = false } = {}) {
  const armedMergeTarget = commit ? stackMergeArmedId : null;
  const tearOffCommit = Boolean(commit && pointerDockDrag?.tearOffArmed);
  clearStackMergeState();
  clearDockTearOffVisual();
  document.body.classList.remove('is-reordering-dock');
  if (pointerDockDrag?.article && pointerDockDrag.pointerId != null) {
    try { pointerDockDrag.article.releasePointerCapture?.(pointerDockDrag.pointerId); } catch {}
  }
  pointerDockDrag = null;
  if (!draggingDockId) return;
  const activeId = draggingDockId;
  const alreadyCommitted = draggingDockCommitted;
  draggingDockId = null;
  draggingDockCommitted = false;
  dockRow.querySelectorAll('.dock-item.is-dragging').forEach(node => node.classList.remove('is-dragging'));
  if (tearOffCommit && !alreadyCommitted) {
    const removedIdx = items.findIndex(entry => entry.id === activeId);
    if (removedIdx >= 0) {
      const removedItem = items[removedIdx];
      const nextItems = items.filter(entry => entry.id !== activeId);
      if (commitItems(nextItems)) {
        draggingDockCommitted = true;
        renderDock();
        if (settingsPanel.classList.contains('is-open')) renderManageList();
        const label = removedItem.type === 'separator' ? '分隔线' : (removedItem.name || '应用');
        const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
        showToast(isEn ? `Removed “${label}” from Dock` : `已从程序坞移出「${label}」`, {
          actionLabel: isEn ? 'Undo' : '撤销',
          durationMs: 5200,
          onAction: () => {
            if (items.some(entry => entry.id === removedItem.id)) return;
            const restored = [...items];
            restored.splice(Math.min(removedIdx, restored.length), 0, removedItem);
            if (commitItems(restored, dismissedTargets, hiddenTargets, { replaceItems: true })) {
              renderDock();
              if (settingsPanel.classList.contains('is-open')) renderManageList();
              showToast(isEn ? `Restored “${label}”` : `已恢复「${label}」到程序坞`);
            }
          },
        });
        return;
      }
    }
  }
  if (commit && armedMergeTarget && armedMergeTarget !== activeId) {
    const targetItem = items.find(e => e.id === armedMergeTarget);
    if (targetItem?.type === 'group') {
      if (moveItemToGroup(activeId, armedMergeTarget)) return;
    } else if (targetItem && targetItem.type !== 'separator') {
      if (createGroupFromStack(armedMergeTarget, activeId)) return;
    }
  }
  if (commit && !alreadyCommitted) {
    const byId = new Map(items.map(entry => [entry.id, entry]));
    const nextOrder = [...dockRow.querySelectorAll('.dock-item[data-id]')].map(node => byId.get(node.dataset.id)).filter(Boolean);
    if (nextOrder.length === items.length) {
      const changed = nextOrder.some((entry, idx) => entry.id !== items[idx]?.id);
      if (changed && commitItems(nextOrder)) {
        draggingDockCommitted = true;
        renderDock();
        if (settingsPanel.classList.contains('is-open')) renderManageList();
        return;
      }
    }
  }
  if (!alreadyCommitted && activeId) renderDock();
}

// Pointer-based Dock reordering works reliably on Windows Tauri v2 WebView2 where
// native dragDropEnabled intercepts HTML5 dragstart/dragover events.
dockRow.addEventListener('pointerdown', event => {
  if (event.button !== 0 || isSettingsWindow) return;
  const article = event.target.closest('.dock-item[data-id]');
  if (!article) return;
  pointerDockDrag = {
    pointerId: event.pointerId,
    itemId: article.dataset.id,
    article,
    startX: event.clientX,
    startY: event.clientY,
    active: false,
    tearOffArmed: false,
  };
});
window.addEventListener('pointermove', event => {
  if (!pointerDockDrag || event.pointerId !== pointerDockDrag.pointerId) return;
  if (!pointerDockDrag.active) {
    if (Math.hypot(event.clientX - pointerDockDrag.startX, event.clientY - pointerDockDrag.startY) < 6) return;
    pointerDockDrag.active = true;
    draggingDockId = pointerDockDrag.itemId;
    draggingDockCommitted = false;
    pointerDockDrag.article.classList.add('is-dragging');
    document.body.classList.add('is-reordering-dock');
    closeWindowPopover();
    closeFolderStack();
    closeGroupPopover();
    dockMotion.reset();
    try { pointerDockDrag.article.setPointerCapture?.(event.pointerId); } catch {}
  }
  if (!pointerDockDrag.article.isConnected) {
    finishDockReorder({ commit: false });
    return;
  }
  const tearDist = computeDockTearOffDistance(event.clientX, event.clientY);
  if (!pointerDockDrag.tearOffArmed && tearDist >= TEAR_OFF_ARM_PX) {
    pointerDockDrag.tearOffArmed = true;
    clearStackMergeState();
    if (toast && !toast.classList.contains('has-action')) toast.classList.remove('show');
    pointerDockDrag.article.classList.add('is-tear-off');
    if (dropHint) {
      const entry = items.find(e => e.id === pointerDockDrag.itemId);
      const label = entry?.type === 'separator' ? '分隔线' : (entry?.name || '图标');
      const isEn = typeof activeLocale === 'function' && activeLocale() === 'en-US';
      dropHint.textContent = isEn ? `Release to remove “${label}”` : `松手移出「${label}」`;
      dropHint.classList.add('is-danger', 'is-tear-off');
      dropHint.hidden = false;
    }
    return;
  }
  if (pointerDockDrag.tearOffArmed) {
    if (tearDist <= TEAR_OFF_DISARM_PX) {
      pointerDockDrag.tearOffArmed = false;
      clearDockTearOffVisual();
    } else {
      return;
    }
  }
  reorderDockNodeAtPoint(pointerDockDrag.article, event.clientX, event.clientY);
});
window.addEventListener('pointerup', event => {
  if (!pointerDockDrag || event.pointerId !== pointerDockDrag.pointerId) return;
  const wasActive = pointerDockDrag.active;
  if (wasActive) {
    suppressNextDockClick = true;
    clearTimeout(suppressNextDockClickTimer);
    suppressNextDockClickTimer = setTimeout(() => { suppressNextDockClick = false; }, 260);
    finishDockReorder({ commit: true });
  } else {
    pointerDockDrag = null;
  }
});
window.addEventListener('pointercancel', event => {
  if (!pointerDockDrag || event.pointerId !== pointerDockDrag.pointerId) return;
  finishDockReorder({ commit: false });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && pointerDockDrag?.active) {
    event.preventDefault();
    finishDockReorder({ commit: false });
  }
});

dockRow.addEventListener('dragstart', event => {
  const article = event.target.closest('.dock-item[data-id]');
  if (!article) return;
  pointerDockDrag = null;
  draggingDockId = article.dataset.id;
  draggingDockCommitted = false;
  article.classList.add('is-dragging');
  closeWindowPopover();
  closeFolderStack();
  closeGroupPopover();
  dockMotion.reset();
  try {
    event.dataTransfer?.setData('application/x-lume-dock-item', draggingDockId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  } catch {}
});
dockRow.addEventListener('dragover', event => {
  if (!draggingDockId) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  const draggingNode = [...dockRow.querySelectorAll('.dock-item[data-id]')].find(node => node.dataset.id === draggingDockId);
  const over = event.target.closest('.dock-item[data-id]');
  if (!draggingNode || !over || over === draggingNode) return;
  const rect = over.getBoundingClientRect();
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const after = vertical ? (event.clientY > rect.top + rect.height / 2) : (event.clientX > rect.left + rect.width / 2);
  dockRow.insertBefore(draggingNode, after ? over.nextSibling : over);
});
dockRow.addEventListener('drop', event => {
  if (!draggingDockId) return;
  event.preventDefault();
  event.stopPropagation();
  finishDockReorder({ commit: true });
});
dockRow.addEventListener('dragend', () => finishDockReorder({ commit: true }));
window.addEventListener('blur', () => finishDockReorder({ commit: false }));

function hydrateDockIcons() {
  if (isSettingsWindow || powerPaused || !window.dockAPI?.getIcon) return;
  const generation = iconRequestGeneration;
  const byId = new Map(items.map(item => [item.id, item]));
  dockRow.querySelectorAll('.dock-item[data-id]').forEach((article) => {
    if (article.dataset.iconLoaded === 'true') return;
    const item = byId.get(article.dataset.id);
    if (!item) { article.dataset.iconLoaded = 'true'; return; }
    if (item.type === 'group') {
      article.dataset.iconLoaded = 'true';
      if (customIconStore.get(item)) return;
      article.querySelectorAll('.dock-group-cell[data-child-target]').forEach((cell) => {
        const target = cell.dataset.childTarget;
        const child = (item.children || []).find(c => c.target === target);
        if (!child || window.dockIcons.preferred(child) || dockIconCache.has(targetKey(target))) return;
        window.dockAPI.getIcon(target).then((icon) => {
          if (generation !== iconRequestGeneration || powerPaused || !icon) return;
          rememberDockIcon(target, icon);
          if (!cell.isConnected) return;
          cell.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
        }).catch(() => {});
      });
      return;
    }
    if (!item.target || window.dockIcons.preferred(item) || dockIconCache.has(targetKey(item.target))) { article.dataset.iconLoaded = 'true'; return; }
    window.dockAPI.getIcon(item.target).then((icon) => {
      if (generation !== iconRequestGeneration || powerPaused || !icon) return;
      rememberDockIcon(item.target, icon);
      if (!article.isConnected || customIconStore.get(item)) return;
      article.dataset.iconLoaded = 'true';
      const iconButton = article.querySelector('.dock-icon');
      iconButton.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
    }).catch(() => {});
  });
  dockRow.querySelectorAll('.dock-running-item[data-running-exe]').forEach((article) => {
    if (article.dataset.iconLoaded === 'true') return;
    const exeKey = article.dataset.runningExe;
    const group = openWindowsByExe.get(exeKey);
    if (!group?.exe) return;
    const cacheKey = group.rawExeKey || exeKey;
    const applyRunningIcon = (icon) => {
      if (!article.isConnected) return;
      article.dataset.iconLoaded = 'true';
      const iconButton = article.querySelector('.dock-icon');
      if (!iconButton) return;
      const pill = iconButton.querySelector('.dock-instance-pill');
      const badge = iconButton.querySelector('.dock-badge');
      iconButton.innerHTML = `<img src="${escapeHtml(icon)}" alt="" draggable="false" />`;
      if (pill) iconButton.appendChild(pill);
      if (badge) iconButton.appendChild(badge);
    };
    const cached = runningIconCache.get(cacheKey) || runningIconCache.get(exeKey);
    if (cached) {
      applyRunningIcon(cached);
      return;
    }
    window.dockAPI.getIcon(group.exe).then((icon) => {
      if (generation !== iconRequestGeneration || powerPaused || !icon) return;
      runningIconCache.set(cacheKey, icon);
      while (runningIconCache.size > 64) runningIconCache.delete(runningIconCache.keys().next().value);
      applyRunningIcon(icon);
    }).catch(() => {});
  });
}

function pickFocusAction(windows) {
  const list = Array.isArray(windows) ? windows.filter(w => w?.hwnd) : [];
  if (!list.length) return { action: 'launch' };
  if (list.length === 1) {
    const only = list[0];
    if (only.minimized) return { action: 'activate', hwnd: only.hwnd };
    if (only.active || only.topmostExternal) return { action: 'minimize', hwnd: only.hwnd };
    return { action: 'activate', hwnd: only.hwnd };
  }
  const frontIndex = list.findIndex(w => !w.minimized && (w.active || w.topmostExternal));
  if (frontIndex >= 0) return { action: 'activate', hwnd: list[(frontIndex + 1) % list.length].hwnd };
  const preferred = list.find(w => !w.minimized) || list[0];
  return { action: 'activate', hwnd: preferred.hwnd };
}

async function focusOrToggleWindows(windows, { article = null, targetForFallback = '', launchArgs = '' } = {}) {
  closeWindowPopover();
  const decision = pickFocusAction(windows);
  const invokeOpenTarget = () => launchArgs
    ? window.dockAPI?.openTarget?.(targetForFallback, launchArgs)
    : window.dockAPI?.openTarget?.(targetForFallback);
  if (decision.action === 'launch' || !window.dockAPI?.windowAction) {
    if (targetForFallback) {
      try {
        const res = await invokeOpenTarget();
        if (!res?.ok) showToast(res?.message || '暂时无法打开这个位置');
      } catch { showToast('暂时无法打开这个位置，请重试'); }
    }
    return;
  }
  try {
    const res = await window.dockAPI.windowAction({ action: decision.action, hwnd: decision.hwnd });
    if (res?.ok) {
      if (decision.action === 'activate' && article) pulseDockArticle(article);
      setTimeout(() => void refreshOpenWindows(), 180);
    } else if (res?.action === 'uipi_blocked' || res?.action === 'tray_hint') {
      if (res.message) showToast(res.message);
    } else if (targetForFallback) {
      const openRes = await invokeOpenTarget();
      if (!openRes?.ok) showToast(openRes?.message || res?.message || '无法切换到窗口');
      else if (article) pulseDockArticle(article);
    } else if (res?.message) {
      showToast(res.message);
    }
  } catch {
    showToast('窗口切换失败，请重试');
  }
}

function pinRunningApp(group) {
  if (!group?.exe) return false;
  if (items.length >= 500) { showToast('最多可保存 500 个入口'); return false; }
  if (hasPinnedTarget(group.exe)) {
    showToast(`${group.appName} 已固定在程序坞中`);
    return false;
  }
  const pinTwin = findEquivalentPinnedItem(group.exe);
  if (pinTwin) {
    showToast(`${group.appName} 已固定在程序坞中（${pinTwin.name}）`);
    return false;
  }
  const nextDismissed = new Set(dismissedTargets);
  nextDismissed.delete(targetKey(group.exe));
  const added = {
    id: `pinned-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: group.appName.slice(0, 40) || targetName(group.exe),
    target: group.exe,
    glyph: (group.appName || targetName(group.exe)).slice(0, 1).toUpperCase(),
    color: 'blue',
    pinned: true,
  };
  if (!commitItems([...items, added], nextDismissed)) return false;
  dynamicRunningOrder = dynamicRunningOrder.filter(k => k !== group.exeKey);
  syncDynamicRunningSection();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  showToast(`已固定 ${added.name}`);
  return true;
}

function getArticleWindowContext(article) {
  if (!article) return null;
  if (article.dataset.runningExe) {
    const group = openWindowsByExe.get(article.dataset.runningExe);
    if (!group?.windows?.length) return null;
    return { exeKey: group.exeKey, name: group.appName, target: group.exe, group, item: null, article };
  }
  if (article.dataset.id) {
    const item = items.find(entry => entry.id === article.dataset.id);
    if (!item || item.type === 'separator' || item.type === 'group') return null;
    const group = matchItemWindows(item);
    if (!group?.windows?.length) return null;
    return { exeKey: group.exeKey, name: item.name || group.appName, target: item.target || group.exe, group, item, article };
  }
  return null;
}

function positionWindowPopover(article) {
  if (!windowPopover || !article) return;
  const rect = article.getBoundingClientRect();
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  if (vertical) {
    const halfH = Math.max(120, Math.round((windowPopover.offsetHeight || 220) / 2) + 12);
    const centerY = Math.max(halfH, Math.min(window.innerHeight - halfH, rect.top + rect.height / 2));
    windowPopover.style.setProperty('--popover-y', `${Math.round(centerY)}px`);
  } else {
    const halfW = Math.max(162, Math.round((windowPopover.offsetWidth || 300) / 2) + 12);
    const centerX = Math.max(halfW, Math.min(window.innerWidth - halfW, rect.left + rect.width / 2));
    windowPopover.style.setProperty('--popover-x', `${Math.round(centerX)}px`);
  }
}

function renderThumbIntoFrame(frame, src, isMinimized, immediate = false) {
  const existingImg = frame.querySelector('img');
  if (existingImg) {
    if (existingImg.src !== src) existingImg.src = src;
    existingImg.classList.add('is-loaded');
    let badge = frame.querySelector('.window-thumb-badge');
    if (isMinimized) {
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'window-thumb-badge';
        frame.appendChild(badge);
      }
      badge.textContent = tr('window.minimized');
    } else if (badge) {
      badge.remove();
    }
    return;
  }
  const img = document.createElement('img');
  img.alt = '';
  img.draggable = false;
  if (immediate) img.classList.add('is-loaded');
  else img.onload = () => img.classList.add('is-loaded');
  img.src = src;
  if (isMinimized) {
    const badge = document.createElement('span');
    badge.className = 'window-thumb-badge';
    badge.textContent = tr('window.minimized');
    frame.replaceChildren(img, badge);
  } else {
    frame.replaceChildren(img);
  }
}

function hydrateWindowThumbnails(generation) {
  if (typeof window.dockAPI?.captureWindowThumbnail !== 'function' || !windowPopoverList) return;
  const frames = [...windowPopoverList.querySelectorAll('.window-thumb-frame[data-thumb-hwnd]')];
  for (const frame of frames) {
    const hwnd = frame.dataset.thumbHwnd;
    if (!hwnd) continue;
    const isMinimized = frame.dataset.minimized === '1';
    const cached = windowThumbCache.get(hwnd);
    if (cached) {
      // Paint any cached frame immediately with zero placeholder flash, then refresh silently if stale.
      renderThumbIntoFrame(frame, cached.src, isMinimized, true);
      if (isMinimized || Date.now() - cached.at < 1500) continue;
    }
    window.dockAPI.captureWindowThumbnail(hwnd).then((src) => {
      if (generation !== windowThumbGeneration || !frame.isConnected) return;
      if (!src) {
        if (!frame.querySelector('img')) {
          const ph = frame.querySelector('.window-thumb-placeholder');
          if (ph) ph.textContent = isMinimized ? `${tr('window.minimized')} · ${tr('window.clickToFocus')}` : tr('window.clickToFocus');
        }
        return;
      }
      windowThumbCache.set(hwnd, { at: Date.now(), src });
      while (windowThumbCache.size > 48) windowThumbCache.delete(windowThumbCache.keys().next().value);
      renderThumbIntoFrame(frame, src, isMinimized, Boolean(cached));
    }).catch(() => {
      if (generation !== windowThumbGeneration || !frame.isConnected) return;
      if (!frame.querySelector('img')) {
        const ph = frame.querySelector('.window-thumb-placeholder');
        if (ph) ph.textContent = isMinimized ? tr('window.minimized') : tr('window.clickToFocus');
      }
    });
  }
}

function useStandaloneWindowPreview() {
  return Boolean(window.__TAURI__ && typeof window.dockAPI?.showWindowPreview === 'function');
}

function buildStandalonePreviewRequest(group, article) {
  const wins = Array.isArray(group?.windows) ? group.windows : [];
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const count = Math.max(1, wins.length);
  const shown = Math.min(count, vertical ? 3 : 4);
  const previewWidth = vertical
    ? 264
    : Math.min(920, Math.max(264, shown * 226 + Math.max(0, shown - 1) * 8 + 44));
  const previewHeight = vertical
    ? Math.min(540, Math.max(240, shown * 176 + Math.max(0, shown - 1) * 8 + 76))
    : (count > 4 ? 258 : 246);
  const iconEl = article?.querySelector?.('.dock-icon') || article;
  const r = iconEl?.getBoundingClientRect?.() || { left: window.innerWidth / 2 - 32, top: 8, width: 64, height: 64 };
  const resolvedTheme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
  return {
    anchorLeft: Math.round(r.left),
    anchorTop: Math.round(r.top),
    anchorWidth: Math.max(24, Math.round(r.width)),
    anchorHeight: Math.max(24, Math.round(r.height)),
    previewWidth,
    previewHeight,
    payload: {
      exeKey: windowPopoverState?.exeKey || group?.exeKey || '',
      name: windowPopoverState?.name || group?.appName || '窗口',
      target: windowPopoverState?.target || null,
      launchArgs: windowPopoverState?.launchArgs || '',
      theme: resolvedTheme,
      glassStyle: settings.glassStyle || 'classic',
      accentColor: settings.accentColor || '#0A84FF',
      dockPosition: settings.dockPosition || 'bottom',
      liveWindowPreview: settings.liveWindowPreview !== false,
      lang: typeof activeLocale === 'function' ? activeLocale() : 'zh-CN',
      windows: wins.map(w => ({
        hwnd: String(w.hwnd),
        pid: Number(w.pid) || 0,
        title: w.title || '',
        active: Boolean(w.active),
        minimized: Boolean(w.minimized),
        topmost: Boolean(w.topmost),
        opacity: Number.isFinite(Number(w.opacity)) ? Math.round(Number(w.opacity)) : 100,
      })),
    },
  };
}

function renderWindowPopover(group) {
  if (!windowPopoverState || !group) return;
  if (useStandaloneWindowPreview()) {
    const anchorEl = windowPopoverState.article?.isConnected
      ? windowPopoverState.article
      : (windowPopoverState.itemId
        ? dockRow?.querySelector(`.dock-item[data-id="${CSS.escape(windowPopoverState.itemId)}"]`)
        : dockRow?.querySelector(`.dock-running-item[data-running-exe="${CSS.escape(windowPopoverState.exeKey || '')}"]`));
    if (anchorEl) windowPopoverState.article = anchorEl;
    void window.dockAPI.showWindowPreview(buildStandalonePreviewRequest(group, anchorEl));
    return;
  }
  if (!windowPopover) return;
  const supportsThumbs = typeof window.dockAPI?.captureWindowThumbnail === 'function';
  windowPopover.classList.toggle('has-thumbs', supportsThumbs);
  windowPopoverTitle.textContent = windowPopoverState.name || group.appName || '窗口';
  windowPopoverCount.textContent = String(group.windows.length);
  windowPopoverNew.hidden = !windowPopoverState.target;
  if (windowPopoverTile) windowPopoverTile.hidden = group.windows.length < 2;

  // In-place update when the exact same window list is already rendered so live windows-dirty
  // refreshes never destroy loaded thumbnails or flash the preview card.
  const existingRows = [...windowPopoverList.querySelectorAll(':scope > .window-row[data-hwnd]')];
  const sameWindows = existingRows.length === group.windows.length
    && existingRows.every((row, idx) => row.dataset.hwnd === String(group.windows[idx].hwnd));
  if (sameWindows) {
    for (let i = 0; i < group.windows.length; i++) {
      const w = group.windows[i];
      const row = existingRows[i];
      row.classList.toggle('is-active', Boolean(w.active));
      row.classList.toggle('is-minimized', Boolean(w.minimized));
      const mainBtn = row.querySelector('.window-row-main');
      if (mainBtn) mainBtn.title = w.title;
      const titleSpan = row.querySelector('.window-row-title');
      if (titleSpan && titleSpan.textContent !== w.title) titleSpan.textContent = w.title;
      const closeBtn = row.querySelector('.window-row-close');
      if (closeBtn) closeBtn.setAttribute('aria-label', `关闭 ${w.title}`);
      const pinBtn = row.querySelector('.window-tool-btn[data-win-act="toggle-topmost"]');
      if (pinBtn) {
        pinBtn.classList.toggle('is-pinned', Boolean(w.topmost));
        pinBtn.setAttribute('aria-pressed', String(Boolean(w.topmost)));
      }
      const opBtn = row.querySelector('.window-tool-btn[data-win-act="set-opacity"]');
      if (opBtn && Number.isFinite(Number(w.opacity))) {
        const opVal = Math.max(30, Math.min(100, Math.round(Number(w.opacity))));
        opBtn.dataset.opacity = String(opVal);
        opBtn.classList.toggle('is-opacity-dim', opVal < 100);
        opBtn.textContent = opVal < 100 ? `${opVal}%` : '◐';
        opBtn.title = `窗口透明度 ${opVal}%（点击循环切换 100/85/70/55%）`;
      }
      const frame = row.querySelector('.window-thumb-frame[data-thumb-hwnd]');
      if (frame) {
        frame.dataset.minimized = w.minimized ? '1' : '0';
        const existingBadge = frame.querySelector('.window-thumb-badge');
        if (w.minimized && frame.querySelector('img')) {
          if (!existingBadge) {
            const badge = document.createElement('span');
            badge.className = 'window-thumb-badge';
            badge.textContent = tr('window.minimized');
            frame.appendChild(badge);
          }
        } else if (!w.minimized && existingBadge) {
          existingBadge.remove();
        }
      }
    }
    return;
  }

  windowPopoverList.replaceChildren();
  const thumbGen = ++windowThumbGeneration;
  for (const w of group.windows) {
    const row = document.createElement('div');
    row.className = `window-row${w.active ? ' is-active' : ''}${w.minimized ? ' is-minimized' : ''}`;
    row.setAttribute('role', 'listitem');
    row.dataset.hwnd = w.hwnd;
    row.dataset.pid = String(Number(w.pid) || 0);
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'window-row-main';
    mainBtn.title = w.title;
    const dot = document.createElement('span');
    dot.className = 'window-row-dot';
    dot.setAttribute('aria-hidden', 'true');
    const titleSpan = document.createElement('span');
    titleSpan.className = 'window-row-title';
    titleSpan.textContent = w.title;
    if (supportsThumbs) {
      const head = document.createElement('div');
      head.className = 'window-row-head';
      head.append(dot, titleSpan);
      const frame = document.createElement('div');
      frame.className = 'window-thumb-frame';
      frame.dataset.thumbHwnd = w.hwnd;
      frame.dataset.minimized = w.minimized ? '1' : '0';
      const cached = windowThumbCache.get(w.hwnd);
      if (cached) {
        renderThumbIntoFrame(frame, cached.src, w.minimized, true);
      } else {
        const placeholder = document.createElement('span');
        placeholder.className = 'window-thumb-placeholder';
        placeholder.textContent = w.minimized ? tr('window.minimized') : tr('window.loadingPreview');
        frame.appendChild(placeholder);
      }
      mainBtn.append(head, frame);
    } else {
      mainBtn.append(dot, titleSpan);
      if (w.active || w.minimized) {
        const tag = document.createElement('span');
        tag.className = 'window-row-tag';
        tag.textContent = w.active ? '当前' : '最小化';
        mainBtn.appendChild(tag);
      }
    }
    const tools = document.createElement('div');
    tools.className = 'window-row-tools';
    const curOpacity = Number.isFinite(Number(w.opacity)) ? Math.max(30, Math.min(100, Math.round(Number(w.opacity)))) : 100;
    for (const [act, glyph, label, extraClass] of [
      ['snap-left', '◧', '左半屏', ''],
      ['snap-right', '◨', '右半屏', ''],
      ['snap-center', '▣', '居中', ''],
      ['snap-tl', '◰', '左上四分屏', 'is-quad'],
      ['snap-tr', '◳', '右上四分屏', 'is-quad'],
      ['snap-bl', '◱', '左下四分屏', 'is-quad'],
      ['snap-br', '◲', '右下四分屏', 'is-quad'],
      ['toggle-topmost', '📌', w.topmost ? '取消窗口置顶' : '窗口置顶 (Pin on Top)', w.topmost ? 'is-pinned' : ''],
      ['set-opacity', curOpacity < 100 ? `${curOpacity}%` : '◐', `窗口透明度 ${curOpacity}%（点击循环切换 100/85/70/55%）`, curOpacity < 100 ? 'is-opacity-dim' : ''],
    ]) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = `window-tool-btn${extraClass ? ` ${extraClass}` : ''}`;
      tb.dataset.winAct = act;
      if (act === 'set-opacity') tb.dataset.opacity = String(curOpacity);
      tb.textContent = glyph;
      tb.title = label;
      tb.setAttribute('aria-label', `${label} ${w.title}`);
      if (act === 'toggle-topmost') tb.setAttribute('aria-pressed', String(Boolean(w.topmost)));
      tools.appendChild(tb);
    }
    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'window-row-mute';
    muteBtn.hidden = true;
    paintInlineWindowMuteBtn(muteBtn, false);
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'window-row-close';
    closeBtn.textContent = '×';
    closeBtn.title = '关闭窗口';
    closeBtn.setAttribute('aria-label', `关闭 ${w.title}`);
    row.append(mainBtn, tools, muteBtn, closeBtn);
    windowPopoverList.appendChild(row);
  }
  if (supportsThumbs) hydrateWindowThumbnails(thumbGen);
  void hydrateInlineWindowAudioMute(thumbGen, group);
}

const WIN_SPEAKER_ON_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M11 5.6a3.4 3.4 0 0 1 0 4.8M12.9 3.9a5.8 5.8 0 0 1 0 8.2" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/></svg>';
const WIN_SPEAKER_MUTE_SVG = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.9v9.4L5.1 9.8H2.5z" fill="currentColor"/><path d="M10.8 6l3.4 4m0-4-3.4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

function paintInlineWindowMuteBtn(btn, muted) {
  const isMuted = Boolean(muted);
  const en = typeof activeLocale === 'function' && activeLocale() === 'en-US';
  btn.classList.toggle('is-muted', isMuted);
  btn.setAttribute('aria-pressed', String(isMuted));
  btn.innerHTML = isMuted ? WIN_SPEAKER_MUTE_SVG : WIN_SPEAKER_ON_SVG;
  const tip = isMuted ? (en ? 'Unmute app audio' : '取消应用静音') : (en ? 'Mute app audio' : '一键静音此应用');
  btn.title = tip;
  btn.setAttribute('aria-label', tip);
}

function matchWindowAudioSession(sessions, pid, exeKey, appName) {
  if (!Array.isArray(sessions) || !sessions.length) return null;
  const targetPid = Number(pid) || 0;
  if (targetPid > 0) {
    const exact = sessions.find(s => Number(s?.pid) === targetPid);
    if (exact) return exact;
  }
  const stem = String(exeKey || '').trim().toLowerCase().replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
  const lowName = String(appName || '').trim().toLowerCase();
  const candidates = sessions.filter(s => {
    const sStem = String(s?.exeName || '').trim().toLowerCase().replace(/^.*[/\\]/, '').replace(/\.exe$/i, '');
    const sName = String(s?.name || '').trim().toLowerCase();
    return (stem && sStem && sStem === stem) || (lowName && sName && sName === lowName);
  });
  return candidates.find(s => s.active) || candidates[0] || null;
}

async function hydrateInlineWindowAudioMute(gen, group) {
  if (!windowPopoverList || typeof window.dockAPI?.listAudioSessions !== 'function') return;
  const res = await window.dockAPI.listAudioSessions().catch(() => null);
  if (gen !== windowThumbGeneration || !res?.supported || !Array.isArray(res.sessions)) return;
  for (const row of windowPopoverList.querySelectorAll('.window-row[data-hwnd]')) {
    const btn = row.querySelector('.window-row-mute');
    if (!btn) continue;
    const session = matchWindowAudioSession(res.sessions, row.dataset.pid, windowPopoverState?.exeKey || group?.exeKey, windowPopoverState?.name || group?.appName);
    if (session && Number(session.pid) > 0) {
      btn.dataset.audioPid = String(session.pid);
      btn.hidden = false;
      row.classList.add('has-audio');
      paintInlineWindowMuteBtn(btn, session.muted);
    } else {
      btn.hidden = true;
      row.classList.remove('has-audio');
    }
  }
}

let popoverOpenSeq = 0;
let popoverShrinkTimer = null;
let nativePopoverExpanded = false;

function openWindowPopover(ctx) {
  if (!ctx?.group?.windows?.length) return;
  if (!useStandaloneWindowPreview() && !windowPopover) return;
  if (isSettingsWindow || !document.querySelector('#launcherPanel').hidden || (folderStackPanel && !folderStackPanel.hidden) || (groupPopover && !groupPopover.hidden) || contextMenuPending || draggingDockId) return;
  clearTimeout(windowPopoverOpenTimer);
  clearTimeout(windowPopoverCloseTimer);
  clearTimeout(popoverShrinkTimer);
  popoverShrinkTimer = null;
  const seq = ++popoverOpenSeq;
  const wasOpen = Boolean(windowPopoverState);
  windowPopoverState = { exeKey: ctx.exeKey, name: ctx.name, target: ctx.target, launchArgs: ctx.item?.launchArgs || '', itemId: ctx.item?.id || null, article: ctx.article || null };
  document.body.classList.add('has-window-popover');
  if (useStandaloneWindowPreview()) {
    // Tauri renders hover previews in a dedicated standalone overlay window that stays
    // SW_HIDE when idle: zero main-Dock SetWindowPos resize, zero DWM flicker, and tight
    // idle screenshot bounds.
    if (windowPopover) {
      windowPopover.classList.remove('is-preparing');
      windowPopover.hidden = true;
    }
    void window.dockAPI.showWindowPreview(buildStandalonePreviewRequest(ctx.group, ctx.article));
    return;
  }
  if (!wasOpen && !nativePopoverExpanded) {
    nativePopoverExpanded = true;
    // Keep opacity 0 while the Electron BrowserWindow expands to popover height so the
    // preview never renders a clipped frame or jumps during resize.
    windowPopover.classList.add('is-preparing');
    windowPopover.hidden = false;
    renderWindowPopover(ctx.group);
    const finishReveal = () => {
      if (seq !== popoverOpenSeq || !windowPopoverState || windowPopover.hidden) return;
      positionWindowPopover(ctx.article);
      windowPopover.classList.remove('is-preparing');
      scheduleReportHitRects();
    };
    const expandResult = window.dockAPI?.setPopoverOpen?.(true);
    Promise.resolve(expandResult).then(() => {
      if (seq !== popoverOpenSeq || !windowPopoverState || windowPopover.hidden) return;
      requestAnimationFrame(() => requestAnimationFrame(finishReveal));
    }).catch(() => finishReveal());
    return;
  }
  windowPopover.classList.remove('is-preparing');
  windowPopover.hidden = false;
  renderWindowPopover(ctx.group);
  positionWindowPopover(ctx.article);
  scheduleReportHitRects();
}

function closeWindowPopover({ notify = true, immediate = false } = {}) {
  popoverOpenedByHover = false;
  popoverAnchor = null;
  popoverOpenSeq++;
  windowThumbGeneration++;
  clearTimeout(windowPopoverOpenTimer);
  clearTimeout(windowPopoverCloseTimer);
  windowPopoverOpenTimer = null;
  windowPopoverCloseTimer = null;
  const standalone = useStandaloneWindowPreview();
  if (!windowPopoverState && (!windowPopover || windowPopover.hidden)) {
    if (standalone) void window.dockAPI?.hideWindowPreview?.();
    if (immediate && notify && nativePopoverExpanded) {
      clearTimeout(popoverShrinkTimer);
      popoverShrinkTimer = null;
      nativePopoverExpanded = false;
      void window.dockAPI?.setPopoverOpen?.(false);
    }
    return;
  }
  windowPopoverState = null;
  document.body.classList.remove('has-window-popover');
  if (windowPopover) {
    windowPopover.classList.remove('is-preparing');
    windowPopover.hidden = true;
  }
  if (standalone) {
    void window.dockAPI?.hideWindowPreview?.();
    return;
  }
  scheduleReportHitRects();
  if (!notify) {
    clearTimeout(popoverShrinkTimer);
    popoverShrinkTimer = null;
    nativePopoverExpanded = false;
    return;
  }
  if (immediate || window.__TAURI__) {
    clearTimeout(popoverShrinkTimer);
    popoverShrinkTimer = null;
    nativePopoverExpanded = false;
    void window.dockAPI?.setPopoverOpen?.(false);
    return;
  }
  // Grace window before shrinking the Electron BrowserWindow so sweeping across icons
  // never thrashes 188px <-> 398px window height or visibly bounces the Dock.
  clearTimeout(popoverShrinkTimer);
  popoverShrinkTimer = setTimeout(() => {
    popoverShrinkTimer = null;
    if (windowPopoverState || !nativePopoverExpanded) return;
    nativePopoverExpanded = false;
    void window.dockAPI?.setPopoverOpen?.(false);
  }, 260);
}

function scheduleCloseWindowPopover(delay = 180) {
  clearTimeout(windowPopoverOpenTimer);
  windowPopoverOpenTimer = null;
  clearTimeout(windowPopoverCloseTimer);
  windowPopoverCloseTimer = setTimeout(() => closeWindowPopover(), delay);
}

function windowPreviewMode() {
  return ['off', 'dwell', 'fast'].includes(settings.windowPreview) ? settings.windowPreview : 'off';
}

function cancelPendingWindowPopover() {
  clearTimeout(windowPopoverOpenTimer);
  windowPopoverOpenTimer = null;
}

// `off` (default): hovering never pops anything — a click launches/switches directly.
// `dwell`: only a cursor resting still on one icon for 3 s opens the preview; moving along
// the dock dismisses it again. `fast`: legacy ~0.26 s hover preview.
function armWindowPopover(article) {
  cancelPendingWindowPopover();
  const mode = windowPreviewMode();
  if (mode === 'off' || !article) return;
  windowPopoverOpenTimer = setTimeout(() => {
    windowPopoverOpenTimer = null;
    if (!article.isConnected) return;
    const fresh = getArticleWindowContext(article);
    if (!fresh) return;
    popoverOpenedByHover = mode === 'dwell';
    popoverAnchor = hoverPopoverPoint ? { ...hoverPopoverPoint } : null;
    openWindowPopover(fresh);
    if (!windowPopoverState) {
      popoverOpenedByHover = false;
      popoverAnchor = null;
    }
  }, mode === 'dwell' ? 3000 : 260);
}

dockRow.addEventListener('pointerover', (event) => {
  if (event.pointerType === 'touch' || isSettingsWindow || draggingDockId || contextMenuPending) return;
  const article = event.target.closest('.dock-item[data-id], .dock-running-item[data-running-exe]');
  if (!article) return;
  hoverPopoverArticle = article;
  hoverPopoverPoint = { x: event.clientX, y: event.clientY };
  const mode = windowPreviewMode();
  if (mode === 'off') {
    cancelPendingWindowPopover();
    if (windowPopoverState) closeWindowPopover();
    return;
  }
  const ctx = getArticleWindowContext(article);
  if (!ctx) {
    if (windowPopoverState) scheduleCloseWindowPopover(180);
    else cancelPendingWindowPopover();
    return;
  }
  clearTimeout(windowPopoverCloseTimer);
  windowPopoverCloseTimer = null;
  if (windowPopoverState) {
    if (windowPopoverState.exeKey === ctx.exeKey) {
      windowPopoverState.article = article;
      if (mode !== 'dwell') {
        if (useStandaloneWindowPreview()) renderWindowPopover(ctx.group);
        else positionWindowPopover(article);
      }
      return;
    }
    if (mode === 'dwell') {
      closeWindowPopover();
      armWindowPopover(article);
    } else {
      openWindowPopover(ctx);
    }
    return;
  }
  armWindowPopover(article);
});
dockRow.addEventListener('pointerleave', () => {
  hoverPopoverArticle = null;
  cancelPendingWindowPopover();
  if (windowPopoverState) scheduleCloseWindowPopover(useStandaloneWindowPreview() ? 260 : 200);
});
window.dockAPI?.onPreviewHoverState?.((hovered) => {
  if (!windowPopoverState) return;
  if (hovered === 'closed') {
    closeWindowPopover({ notify: false });
    return;
  }
  if (hovered) {
    clearTimeout(windowPopoverCloseTimer);
    windowPopoverCloseTimer = null;
  } else {
    scheduleCloseWindowPopover(180);
  }
});

// Dwell mode only: moving the cursor along the dock dismisses the preview immediately,
// and every move while it is still pending restarts the 3 s countdown.
window.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch' || isSettingsWindow) return;
  if (windowPreviewMode() !== 'dwell') return;
  if (windowPopover && !windowPopover.hidden && windowPopover.contains(event.target)) {
    hoverPopoverPoint = { x: event.clientX, y: event.clientY };
    return;
  }
  const article = event.target.closest?.('.dock-item[data-id], .dock-running-item[data-running-exe]') || null;
  if (windowPopoverState) {
    if (!popoverOpenedByHover || !dockRow.contains(event.target)) return;
    const anchor = popoverAnchor || hoverPopoverPoint;
    if (anchor && Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) <= 8) return;
    closeWindowPopover();
    hoverPopoverPoint = { x: event.clientX, y: event.clientY };
    if (article) {
      hoverPopoverArticle = article;
      armWindowPopover(article);
    }
    return;
  }
  if (!windowPopoverOpenTimer) return;
  if (!article || article !== hoverPopoverArticle) {
    if (!article) cancelPendingWindowPopover();
    return;
  }
  hoverPopoverPoint = { x: event.clientX, y: event.clientY };
  armWindowPopover(article);
});
windowPopover?.addEventListener('pointerenter', () => {
  clearTimeout(windowPopoverCloseTimer);
  windowPopoverCloseTimer = null;
});
windowPopover?.addEventListener('pointerleave', () => {
  if (windowPopoverState) scheduleCloseWindowPopover(180);
});
windowPopoverList?.addEventListener('click', async (event) => {
  const row = event.target.closest('.window-row');
  const hwnd = row?.dataset?.hwnd;
  if (!hwnd || !window.dockAPI?.windowAction) return;
  const toolBtn = event.target.closest('.window-tool-btn[data-win-act]');
  if (toolBtn) {
    event.stopPropagation();
    const act = toolBtn.dataset.winAct;
    if (act === 'toggle-topmost') {
      const res = await window.dockAPI.windowAction({
        action: 'toggle-topmost',
        hwnd,
        pinned: toolBtn.classList.contains('is-pinned'),
      }).catch(() => null);
      if (res?.ok) {
        const pinned = res.action === 'pinned';
        toolBtn.classList.toggle('is-pinned', pinned);
        toolBtn.setAttribute('aria-pressed', String(pinned));
        toolBtn.title = pinned ? '取消窗口置顶' : '窗口置顶 (Pin on Top)';
        showToast(pinned ? '已将该窗口置顶' : '已取消窗口置顶');
        setTimeout(() => void refreshOpenWindows(), 180);
      } else if (res?.message) {
        showToast(res.message);
      }
      return;
    }
    if (act === 'set-opacity') {
      const steps = [100, 85, 70, 55];
      const cur = Number(toolBtn.dataset.opacity) || 100;
      const idx = steps.indexOf(cur);
      const nextOp = steps[(idx >= 0 ? idx + 1 : 1) % steps.length];
      const res = await window.dockAPI.windowAction({ action: 'set-opacity', hwnd, opacity: nextOp }).catch(() => null);
      if (res?.ok) {
        toolBtn.dataset.opacity = String(nextOp);
        toolBtn.classList.toggle('is-opacity-dim', nextOp < 100);
        toolBtn.textContent = nextOp < 100 ? `${nextOp}%` : '◐';
        toolBtn.title = `窗口透明度 ${nextOp}%（点击循环切换 100/85/70/55%）`;
        showToast(nextOp < 100 ? `窗口透明度已设为 ${nextOp}%` : '窗口已恢复不透明');
        setTimeout(() => void refreshOpenWindows(), 180);
      } else if (res?.message) {
        showToast(res.message);
      }
      return;
    }
    closeWindowPopover();
    const res = await window.dockAPI.windowAction({ action: act, hwnd }).catch(() => null);
    if (res?.ok) {
      const labelMap = {
        'snap-left': '已贴靠左半屏', 'snap-right': '已贴靠右半屏', 'snap-center': '已居中排列',
        'snap-top': '已贴靠上半屏', 'snap-bottom': '已贴靠下半屏',
        'snap-tl': '已贴靠左上四分屏', 'snap-tr': '已贴靠右上四分屏',
        'snap-bl': '已贴靠左下四分屏', 'snap-br': '已贴靠右下四分屏',
      };
      showToast(labelMap[act] || '已调整窗口布局');
      setTimeout(() => void refreshOpenWindows(), 180);
    } else if (res?.message) {
      showToast(res.message);
    }
    return;
  }
  const muteBtn = event.target.closest('.window-row-mute');
  if (muteBtn) {
    event.stopPropagation();
    const audioPid = Number(muteBtn.dataset.audioPid) || 0;
    if (audioPid <= 0 || !window.dockAPI?.setAppAudioVolume) return;
    const nextMuted = !muteBtn.classList.contains('is-muted');
    for (const b of windowPopoverList.querySelectorAll(`.window-row-mute[data-audio-pid="${audioPid}"]`)) {
      paintInlineWindowMuteBtn(b, nextMuted);
    }
    const res = await window.dockAPI.setAppAudioVolume(audioPid, null, nextMuted).catch(() => null);
    if (res?.sessions) {
      const updated = res.sessions.find(s => Number(s?.pid) === audioPid);
      if (updated) {
        for (const b of windowPopoverList.querySelectorAll(`.window-row-mute[data-audio-pid="${audioPid}"]`)) {
          paintInlineWindowMuteBtn(b, updated.muted);
        }
      }
    }
    return;
  }
  if (event.target.closest('.window-row-close')) {
    const res = await window.dockAPI.windowAction({ action: 'close', hwnd }).catch(() => null);
    if (res?.ok) {
      row.remove();
      if (!windowPopoverList.children.length) closeWindowPopover();
      else windowPopoverCount.textContent = String(windowPopoverList.children.length);
      setTimeout(() => void refreshOpenWindows(), 240);
    } else if (res?.message) {
      showToast(res.message);
    }
    return;
  }
  closeWindowPopover();
  const res = await window.dockAPI.windowAction({ action: 'activate', hwnd }).catch(() => null);
  if (!res?.ok && res?.message) showToast(res.message);
  else setTimeout(() => void refreshOpenWindows(), 180);
});
windowPopoverTile?.addEventListener('click', async () => {
  const liveGroup = windowPopoverState?.exeKey ? openWindowsByExe.get(windowPopoverState.exeKey) : null;
  const hwnds = (liveGroup?.windows?.length
    ? liveGroup.windows.map(w => w.hwnd)
    : [...windowPopoverList.querySelectorAll('.window-row[data-hwnd]')].map(r => r.dataset.hwnd)
  ).filter(Boolean).slice(0, 4);
  if (hwnds.length < 2 || !window.dockAPI?.windowAction) return;
  closeWindowPopover();
  const res = await window.dockAPI.windowAction({ action: 'tile', hwnds }).catch(() => null);
  if (res?.ok) {
    showToast(`已并排平铺 ${res.closed || hwnds.length} 个窗口`);
    setTimeout(() => void refreshOpenWindows(), 220);
  } else {
    showToast(res?.message || '无法并排平铺这些窗口');
  }
});
windowPopoverFocus?.addEventListener('click', async () => {
  const exeKey = windowPopoverState?.exeKey || '';
  const liveGroup = exeKey ? openWindowsByExe.get(exeKey) : null;
  const hwnd = liveGroup?.windows?.[0]?.hwnd
    || windowPopoverList.querySelector('.window-row[data-hwnd]')?.dataset?.hwnd
    || '';
  if (!window.dockAPI?.windowAction) return;
  closeWindowPopover();
  const res = await window.dockAPI.windowAction({ action: 'minimize-others', target: exeKey, hwnd }).catch(() => null);
  if (res?.ok) {
    const n = Number(res.closed) || 0;
    showToast(n > 0 ? `专注模式：已最小化其余 ${n} 个窗口` : '当前已是唯一可见应用窗口');
    setTimeout(() => void refreshOpenWindows(), 220);
  } else {
    showToast(res?.message || '无法切换到专注模式');
  }
});
windowPopoverNew?.addEventListener('click', async () => {
  const target = windowPopoverState?.target;
  const itemId = windowPopoverState?.itemId;
  closeWindowPopover();
  if (itemId) { void openItem(itemId, { direct: true, forceNew: true }); return; }
  if (!target || !window.dockAPI?.openTarget) return;
  try {
    const res = await window.dockAPI.openTarget(target);
    if (!res?.ok) showToast(res?.message || '暂时无法打开新窗口');
    else setTimeout(() => void refreshOpenWindows(), 450);
  } catch { showToast('暂时无法打开新窗口'); }
});
document.addEventListener('pointerdown', (event) => {
  if (!windowPopover || windowPopover.hidden) return;
  if (event.target.closest('#windowPopover') || event.target.closest('.dock')) return;
  closeWindowPopover();
});

// Keep one set of handlers as the Dock is rebuilt after edits.
async function activateTrayEntry(entry, { article = null, closeFlyout = false } = {}) {
  if (!entry) return;
  if (closeFlyout) closeAllStatusFlyouts();
  const pid = Number(entry.pid) > 0 ? Number(entry.pid) : null;
  const res = await window.dockAPI?.activateSystemTrayIcon?.(entry.name, false, entry.target || '', false, pid).catch(() => null);
  const ok = res === true || (Boolean(res?.ok) && res?.action !== 'tray_hint');
  const msg = typeof res === 'object' && res ? String(res.message || '') : '';
  if (ok) {
    if (article) pulseDockArticle(article);
  } else if (msg) {
    showToast(msg);
  } else {
    showToast(`暂时无法唤起 ${entry.name}，可右键呼出原软件托盘菜单`);
  }
  setTimeout(() => {
    void refreshOpenWindows();
    void refreshDockTray(true);
  }, 380);
}

async function handleTrayContextAction(action, trayEntry, { fromFlyout = false } = {}) {
  if (!action || !trayEntry) return;
  const pid = Number(trayEntry.pid) > 0 ? Number(trayEntry.pid) : null;
  if (action === 'wake-tray-app') {
    await activateTrayEntry(trayEntry, { closeFlyout: fromFlyout });
  } else if (action === 'native-tray-menu') {
    if (fromFlyout) closeAllStatusFlyouts();
    const res = await window.dockAPI?.activateSystemTrayIcon?.(trayEntry.name, true, trayEntry.target || '', true, pid).catch(() => null);
    const ok = res === true || Boolean(res?.ok);
    if (!ok) {
      showToast(`未在系统托盘定位到 ${trayEntry.name}，已展开系统隐藏托盘`);
      await window.dockAPI?.openNativeTrayOverflow?.().catch(() => false);
    }
  } else if (action === 'toggle-tray-dock-pin') {
    setTrayEntryDockVisible(trayEntry, !isTrayEntryShownOnDock(trayEntry));
  } else if (action.startsWith('tray-layout:')) {
    setDockTrayLayout(action.slice('tray-layout:'.length));
  } else if (action === 'pin-tray-app' && trayEntry.target) {
    pinRunningApp({ appName: trayEntry.name, exe: trayEntry.target });
    setTimeout(() => void refreshDockTray(true), 200);
  } else if (action === 'reveal-tray-app' && trayEntry.target) {
    if (fromFlyout) closeAllStatusFlyouts();
    void revealDockItem({ target: trayEntry.target });
  } else if (action === 'hide-tray-app') {
    toggleHideTrayEntry(trayEntry);
  } else if (action === 'quit-tray-app' && trayEntry.target) {
    const res = await window.dockAPI?.quitTrayApp?.(trayEntry.target, pid).catch(() => null);
    if (res?.ok) {
      showToast(`已退出后台程序「${trayEntry.name}」`);
      setTimeout(() => {
        void refreshOpenWindows();
        void refreshDockTray(true);
        if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
      }, 320);
    } else {
      showToast(res?.message || `无法直接退出 ${trayEntry.name}，请尝试右键呼出原软件托盘菜单`);
    }
  } else if (action === 'open-tray-drawer') {
    const anchorEl = document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id]');
    void openTrayProxyPopover({ anchorEl, mode: 'all' });
  } else if (action === 'open-tray-overflow') {
    if (fromFlyout) closeAllStatusFlyouts();
    void window.dockAPI?.openNativeTrayOverflow?.();
  } else if (action === 'open-settings') {
    if (fromFlyout) closeAllStatusFlyouts();
    openSettings();
  }
}

async function openTrayEntryContextMenu(trayEntry, event, { anchorEl = null, fromFlyout = false } = {}) {
  if (!trayEntry || contextMenuPending) return;
  if (!window.dockAPI?.showDockContextMenu) {
    if (fromFlyout) closeAllStatusFlyouts();
    await window.dockAPI?.openNativeTrayOverflow?.().catch(() => false);
    return;
  }
  const rect = anchorEl?.getBoundingClientRect?.();
  const x = event?.clientX || (rect ? Math.round(rect.left + rect.width / 2) : 0);
  const y = event?.clientY || (rect ? Math.round(rect.top + rect.height / 2) : 0);
  const descriptor = {
    kind: 'tray-app',
    name: trayEntry.name,
    target: trayEntry.target || '',
    trayLayout: settings.dockTrayLayout || 'horizontal',
    trayShownOnDock: isTrayEntryShownOnDock(trayEntry),
    x,
    y,
  };
  contextMenuPending = true;
  let action = null;
  try {
    const isTauri = Boolean(window.__TAURI__);
    const dpr = isTauri ? (window.devicePixelRatio || 1) : 1;
    const payload = isTauri
      ? { ...descriptor, x: Math.round(descriptor.x * dpr), y: Math.round(descriptor.y * dpr), isPhysical: true, lang: activeLocale() }
      : { ...descriptor, lang: activeLocale() };
    const result = await window.dockAPI.showDockContextMenu(payload);
    action = result?.action || null;
  } catch { action = null; }
  finally { contextMenuPending = false; }
  if (action) await handleTrayContextAction(action, trayEntry, { fromFlyout });
}

dockRow.addEventListener('click', event => {
  if (suppressNextDockClick) {
    suppressNextDockClick = false;
    clearTimeout(suppressNextDockClickTimer);
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const button = event.target.closest('.dock-icon');
  if (!button) return;
  if (event.detail > 0) {
    button.blur();
    dockMotion.reset();
  }
  if (button.id === 'startMenuButton' || button.closest('.dock-item')?.dataset?.systemId === 'start-menu') {
    closeWindowPopover({ notify: false }); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false });
    void toggleGlassStartMenu();
  }
  else if (button.id === 'appsButton') { closeAllStatusFlyouts({ restoreWindow: false }); closeWindowPopover({ notify: false }); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false }); void launcher.open(); }
  else if (button.id === 'settingsButton') { closeWindowPopover({ notify: false }); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false }); openSettings(); }
  else if (button.id === 'recycleBinButton') { closeWindowPopover(); closeFolderStack(); closeGroupPopover(); void window.dockAPI?.openRecycleBin?.(); }
  else if (button.id === 'dropShelfButton' || button.closest('.dock-item')?.dataset?.systemId === 'drop-shelf') {
    closeWindowPopover(); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false });
    void toggleDropShelfPopover();
  }
  else {
    const article = button.closest('.dock-item');
    if (article?.dataset?.dockClock || button.id === 'dockClockBtn') {
      closeWindowPopover();
      closeFolderStack({ restoreHeight: false });
      closeGroupPopover({ restoreHeight: false });
      void toggleCalendarFlyout();
      return;
    }
    if (article?.dataset?.widgetKind) {
      const wk = article.dataset.widgetKind;
      pulseDockArticle(article);
      closeWindowPopover();
      closeFolderStack({ restoreHeight: false });
      closeGroupPopover({ restoreHeight: false });
      if (wk === 'weather') {
        if (String(settings.weatherCity || '').trim()) {
          void toggleWeatherFlyout();
        } else {
          openSettings();
          window.selectSettingsTab?.('modules');
          setTimeout(() => document.querySelector('#weatherCityInput')?.focus(), 140);
          showToast('请先在“模块与启动台”中填写城市名称');
        }
      } else if (wk === 'volume') {
        void toggleVolumeFlyout();
      } else if (wk === 'battery') {
        void window.dockAPI?.openTarget?.('ms-settings:powersleep');
      } else if (wk === 'disk') {
        const driveRoot = `${String(recordPerfSample._lastSnap?.diskDrive || 'C:').replace(/\\+$/, '')}\\`;
        void window.dockAPI?.openTarget?.(driveRoot);
      } else if (wk === 'clock') {
        void toggleCalendarFlyout();
      } else {
        void togglePerfFlyout();
      }
      return;
    }
    if (article?.dataset?.trayMore || article?.dataset?.trayFolder) {
      closeWindowPopover();
      closeFolderStack();
      closeGroupPopover();
      void openTrayProxyPopover({
        anchorEl: article,
        mode: article.dataset.trayMore ? 'overflow' : 'all',
      });
      return;
    }
    const trayHolder = button.closest('[data-tray-id]');
    if (trayHolder?.dataset?.trayId) {
      closeWindowPopover();
      closeFolderStack();
      closeGroupPopover();
      const trayEntry = dockTrayById.get(trayHolder.dataset.trayId);
      if (!trayEntry) return;
      void activateTrayEntry(trayEntry, { article: trayHolder.closest('.dock-item') || trayHolder });
      return;
    }
    if (article?.dataset?.driveRoot) {
      closeWindowPopover();
      closeFolderStack();
      closeGroupPopover();
      void window.dockAPI?.openTarget?.(article.dataset.driveRoot).then(res => {
        if (res?.ok) pulseDockArticle(article);
        else if (res?.message) showToast(res.message);
      }).catch(() => showToast('无法打开可移动磁盘'));
      return;
    }
    if (article?.dataset?.runningExe) {
      closeFolderStack();
      closeGroupPopover();
      const group = openWindowsByExe.get(article.dataset.runningExe);
      if (!group) return;
      if (event.shiftKey) {
        closeWindowPopover();
        void window.dockAPI?.openTarget?.(group.exe).then(res => {
          if (res?.ok) { pulseDockArticle(article); setTimeout(() => void refreshOpenWindows(), 450); }
          else if (res?.message) showToast(res.message);
        }).catch(() => showToast('暂时无法新建窗口'));
      } else {
        void focusOrToggleWindows(group.windows, { article, targetForFallback: group.exe });
      }
      return;
    }
    if (article?.dataset?.id) void openItem(article.dataset.id, { forceNew: event.shiftKey });
  }
});
dockRow.addEventListener('auxclick', event => {
  if (event.button !== 1) return;
  const button = event.target.closest('.dock-icon');
  if (!button) return;
  button.blur();
  dockMotion.reset();
  const article = button.closest('.dock-item');
  if (!article) return;
  if (article.dataset.widgetKind === 'volume') {
    event.preventDefault();
    if (window.dockAPI?.adjustVolume) {
      void Promise.resolve(window.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
    }
    return;
  }
  if (article.dataset.runningExe) {
    event.preventDefault();
    const group = openWindowsByExe.get(article.dataset.runningExe);
    if (!group?.exe) return;
    closeWindowPopover();
    void window.dockAPI?.openTarget?.(group.exe).then(res => {
      if (res?.ok) { pulseDockArticle(article); setTimeout(() => void refreshOpenWindows(), 450); }
      else if (res?.message) showToast(res.message);
    }).catch(() => showToast('暂时无法新建窗口'));
    return;
  }
  if (article.dataset.id) {
    event.preventDefault();
    void openItem(article.dataset.id, { direct: true, forceNew: true });
  }
});
function unpinDockItem(item) {
  if (!item) return false;
  const nextDismissed = new Set(dismissedTargets);
  if (item.target) nextDismissed.add(targetKey(item.target));
  if (item.type === 'group') {
    for (const child of item.children || []) if (child.target) nextDismissed.add(targetKey(child.target));
    if (groupPopoverState?.groupId === item.id) closeGroupPopover();
  }
  if (!commitItems(items.filter(entry => entry.id !== item.id), nextDismissed)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  showToast(item.type === 'separator' ? '已移除分隔线' : item.type === 'group' ? `已移除分组 ${item.name}` : `已取消固定 ${item.name}，仍可在全部应用中找到`);
  return true;
}

async function revealDockItem(item) {
  if (!item?.target) return;
  if (!window.dockAPI?.revealTarget) { showToast('请在 Electron 应用中打开文件位置'); return; }
  try {
    const result = await window.dockAPI.revealTarget(item.target);
    if (!result.ok) showToast(result.message || '无法打开文件所在位置');
  } catch { showToast('无法打开文件所在位置'); }
}

function applyDockClockAction(action) {
  if (!action) return false;
  if (action === 'open-calendar') {
    void toggleCalendarFlyout();
    return true;
  }
  if (action.startsWith('clock-style:')) {
    const nextStyle = action.slice('clock-style:'.length);
    if (['time-date', 'time-seconds', 'time-only'].includes(nextStyle)) {
      settings.dockClockStyle = nextStyle;
      persistPreferences();
      syncPreferenceControls();
      renderDock();
      syncSystemInfoTimers();
      const labels = { 'time-date': '时间 + 日期星期', 'time-seconds': '时间 + 实时秒数', 'time-only': '大字纯时间' };
      showToast(`时间方块已切换为：${labels[nextStyle]}`);
    }
    return true;
  }
  if (action.startsWith('clock-pos:')) {
    const nextPos = action.slice('clock-pos:'.length);
    if (['right', 'before-tray', 'left', 'float-right', 'float-left'].includes(nextPos)) {
      settings.dockClockPosition = nextPos;
      persistPreferences();
      syncPreferenceControls();
      applyDockPreferences();
      renderDock();
      const labels = {
        right: '程序坞最右侧',
        'before-tray': '设置图标旁',
        left: '程序坞最左侧',
        'float-right': '程序坞外右侧（独立方块）',
        'float-left': '程序坞外左侧（独立方块）',
      };
      showToast(`时间方块位置已切换为：${labels[nextPos]}`);
    }
    return true;
  }
  if (action.startsWith('clock-font:')) {
    const nextFont = action.slice('clock-font:'.length);
    if (['system', 'mono', 'condensed', 'rounded', 'serif', 'neon-led', 'hand'].includes(nextFont)) {
      settings.dockClockFont = nextFont;
      persistPreferences();
      syncPreferenceControls();
      applyDockPreferences();
      const labels = {
        system: '系统默认',
        mono: '极客等宽数字',
        condensed: '修长紧凑表盘',
        rounded: '圆润现代无衬线',
        serif: '优雅报刊衬线',
        'neon-led': '赛博霓虹数码',
        hand: '手写随笔体',
      };
      showToast(`时钟字体已切换为：${labels[nextFont]}`);
    }
    return true;
  }
  if (action === 'open-date-settings') {
    void window.dockAPI?.openTarget?.('ms-settings:dateandtime');
    return true;
  }
  if (action === 'open-clock-settings') {
    openSettings();
    return true;
  }
  if (action === 'hide-dock-clock') {
    settings.showDockClock = false;
    persistPreferences();
    syncPreferenceControls();
    applyDockPreferences();
    renderDock();
    syncSystemInfoTimers();
    showToast('已隐藏时间方块，可在设置中随时重新开启');
    return true;
  }
  return false;
}

async function handleDockClockContextMenu(x, y) {
  if (!window.dockAPI?.showDockContextMenu) return;
  contextMenuPending = true;
  let action = null;
  try {
    const isTauri = Boolean(window.__TAURI__);
    const dpr = isTauri ? (window.devicePixelRatio || 1) : 1;
    const descriptor = {
      kind: 'dock-clock',
      clockStyle: settings.dockClockStyle || 'time-date',
      clockPosition: settings.dockClockPosition || 'right',
      clockFont: settings.dockClockFont || 'system',
      x,
      y,
    };
    const payload = isTauri
      ? { ...descriptor, x: Math.round(x * dpr), y: Math.round(y * dpr), isPhysical: true, lang: activeLocale() }
      : { ...descriptor, lang: activeLocale() };
    const result = await window.dockAPI.showDockContextMenu(payload);
    action = result?.action || null;
  } catch { action = null; }
  finally { contextMenuPending = false; }
  applyDockClockAction(action);
}

let contextMenuPending = false;
const dockContextHost = document.querySelector('#dock') || dockRow;
dockContextHost.addEventListener('contextmenu', async event => {
  event.preventDefault();
  if (contextMenuPending) return;
  closeWindowPopover();
  closeFolderStack();
  closeGroupPopover();

  const article = event.target.closest('.dock-item');
  const isSeparator = Boolean(article?.classList.contains('dock-separator'));
  const isRecycleBin = article?.dataset.systemId === 'recycle-bin';
  const isDockClock = Boolean(article?.dataset.dockClock);
  const widgetKind = article?.dataset.widgetKind || '';
  const driveLetter = article?.dataset.driveLetter || '';
  const driveRoot = article?.dataset.driveRoot || '';
  const isTrayFolder = Boolean(article?.dataset.trayFolder || article?.dataset.trayMore);
  const trayHolder = event.target.closest('[data-tray-id]');
  const trayEntry = trayHolder?.dataset.trayId ? dockTrayById.get(trayHolder.dataset.trayId) : null;
  const isApps = Boolean(article?.querySelector('#appsButton'));
  const isSettings = Boolean(article?.querySelector('#settingsButton'));
  const runningGroup = article?.dataset.runningExe ? openWindowsByExe.get(article.dataset.runningExe) : null;
  const item = article?.dataset.id ? items.find(entry => entry.id === article.dataset.id) : null;
  const itemWinGroup = item ? matchItemWindows(item) : null;

  if (trayEntry) {
    await openTrayEntryContextMenu(trayEntry, event, { anchorEl: trayHolder || article, fromFlyout: false });
    return;
  }

  const rect = (article || dockContextHost).getBoundingClientRect();
  const x = event.clientX || Math.round(rect.left + rect.width / 2);
  const y = event.clientY || Math.round(rect.top + rect.height / 2);
  let descriptor;
  let iconTarget = item;
  if (!article) {
    descriptor = {
      kind: 'dock-bg',
      profiles: profileState.list.map(p => ({ id: p.id, name: p.name, active: p.id === profileState.activeId })),
      taskbarHidden: settings.taskbarMode !== 'off',
      settingsInDock: settings.showSettingsInDock === true,
      trayEnabled: settings.showDockTray !== false,
      trayHiddenCount: Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0,
      x,
      y,
    };
    iconTarget = null;
  } else if (isSeparator) {
    if (!item) {
      descriptor = {
        kind: 'dock-bg',
        profiles: profileState.list.map(p => ({ id: p.id, name: p.name, active: p.id === profileState.activeId })),
        taskbarHidden: settings.taskbarMode !== 'off',
        settingsInDock: settings.showSettingsInDock === true,
        trayEnabled: settings.showDockTray !== false,
        trayHiddenCount: Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0,
        x,
        y,
      };
      iconTarget = null;
    } else {
      descriptor = { kind: 'separator', x, y };
    }
  } else if (isDockClock) {
    descriptor = { kind: 'dock-clock', clockStyle: settings.dockClockStyle || 'time-date', clockPosition: settings.dockClockPosition || 'right', clockFont: settings.dockClockFont || 'system', x, y };
    iconTarget = null;
  } else if (widgetKind) {
    descriptor = { kind: 'dock-widget', widgetKind, x, y };
    iconTarget = null;
  } else if (isTrayFolder) {
    descriptor = { kind: 'tray-folder', trayLayout: settings.dockTrayLayout || 'horizontal', x, y };
    iconTarget = null;
  } else if (driveLetter) {
    descriptor = { kind: 'removable-drive', target: driveRoot || `${driveLetter}\\`, x, y };
    iconTarget = null;
  } else if (isRecycleBin) {
    descriptor = { kind: 'recycle-bin', x, y };
    iconTarget = { id: 'recycle-bin', name: '回收站' };
  } else if (isApps) {
    descriptor = { kind: 'apps', x, y };
    iconTarget = { id: 'apps', name: '全部应用' };
  } else if (isSettings) {
    descriptor = {
      kind: 'settings',
      profiles: profileState.list.map(p => ({ id: p.id, name: p.name, active: p.id === profileState.activeId })),
      taskbarHidden: settings.taskbarMode !== 'off',
      settingsInDock: true,
      trayEnabled: settings.showDockTray !== false,
      trayHiddenCount: Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0,
      x,
      y,
    };
    iconTarget = { id: 'settings', name: '设置' };
  } else if (runningGroup) {
    descriptor = { kind: 'running-app', name: runningGroup.appName, target: runningGroup.exe, windows: runningGroup.windows, x, y };
    iconTarget = null;
  } else if (item && item.type === 'group') {
    descriptor = { kind: 'group', name: item.name, groupExpandMode: settings.groupExpandMode || 'grid', x, y };
  } else if (item) {
    const groups = items.filter(entry => entry.type === 'group').map(g => ({ id: g.id, name: g.name }));
    descriptor = { kind: 'item', name: item.name, target: item.target || '', windows: itemWinGroup?.windows || [], groups, x, y };
  } else {
    descriptor = {
      kind: 'dock-bg',
      profiles: profileState.list.map(p => ({ id: p.id, name: p.name, active: p.id === profileState.activeId })),
      taskbarHidden: settings.taskbarMode !== 'off',
      settingsInDock: settings.showSettingsInDock === true,
      trayEnabled: settings.showDockTray !== false,
      trayHiddenCount: Array.isArray(settings.hiddenTrayApps) ? settings.hiddenTrayApps.length : 0,
      x,
      y,
    };
    iconTarget = null;
  }

  if (!window.dockAPI?.showDockContextMenu) {
    if (!article) {
      openSettings();
      return;
    }
    if (!isSeparator && !isRecycleBin && iconTarget) void iconEditor.open(iconTarget);
    return;
  }

  contextMenuPending = true;
  let action = null;
  try {
    const isTauri = Boolean(window.__TAURI__);
    const dpr = isTauri ? (window.devicePixelRatio || 1) : 1;
    const payload = isTauri
      ? { ...descriptor, x: Math.round(descriptor.x * dpr), y: Math.round(descriptor.y * dpr), isPhysical: true, lang: activeLocale() }
      : { ...descriptor, lang: activeLocale() };
    const result = await window.dockAPI.showDockContextMenu(payload);
    action = result?.action || null;
  } catch { action = null; }
  finally { contextMenuPending = false; }

  if (!action) return;
  if (action.startsWith('focus-window:')) {
    const hwnd = action.slice('focus-window:'.length);
    const res = await window.dockAPI?.windowAction?.({ action: 'activate', hwnd }).catch(() => null);
    if (!res?.ok && res?.message) showToast(res.message);
    else setTimeout(() => void refreshOpenWindows(), 180);
  } else if (action === 'close-all-windows') {
    const liveGroup = runningGroup
      ? (openWindowsByExe.get(runningGroup.exe) || runningGroup)
      : (item ? (matchItemWindows(item) || itemWinGroup) : itemWinGroup);
    const hwnds = [...new Set([
      ...(liveGroup?.windows || []).map(w => w.hwnd),
      ...((runningGroup || itemWinGroup)?.windows || []).map(w => w.hwnd),
    ].filter(Boolean))];
    if (hwnds.length) {
      const res = await window.dockAPI?.windowAction?.({ action: 'close-all', hwnds }).catch(() => null);
      if (res?.message) showToast(res.message);
      if (res?.ok) setTimeout(() => void refreshOpenWindows(), 260);
    } else {
      showToast('未找到可关闭的窗口');
    }
  } else if (action === 'pin-running' && runningGroup) {
    pinRunningApp(runningGroup);
  } else if (action === 'open-running' && runningGroup) {
    const res = await window.dockAPI?.openTarget?.(runningGroup.exe).catch(() => null);
    if (!res?.ok && res?.message) showToast(res.message);
    else setTimeout(() => void refreshOpenWindows(), 450);
  } else if (action === 'reveal-running' && runningGroup) {
    void revealDockItem({ target: runningGroup.exe });
  } else if (action === 'open' && item) void openItem(item.id, { direct: true, forceNew: true });
  else if (action === 'open-group' && item?.type === 'group') openGroupPopover(item.id);
  else if (action === 'rename-group' && item?.type === 'group') openGroupDialog({ mode: 'rename', groupId: item.id });
  else if (action === 'toggle-group-expand-mode' && item?.type === 'group') {
    settings.groupExpandMode = settings.groupExpandMode === 'subdock' ? 'grid' : 'subdock';
    persistPreferences();
    syncPreferenceControls();
    applyDockPreferences();
    openGroupPopover(item.id);
    showToast(settings.groupExpandMode === 'subdock' ? '已切换为子坞条 (Sub-Dock) 展开模式' : '已切换为网格弹窗展开模式');
  }
  else if (action === 'ungroup' && item?.type === 'group') ungroupItem(item.id);
  else if (action === 'open-widget-detail' && widgetKind) {
    if (widgetKind === 'weather') void toggleWeatherFlyout();
    else if (widgetKind === 'volume') void toggleVolumeFlyout();
    else if (widgetKind === 'clock') void toggleCalendarFlyout();
    else if (widgetKind === 'battery') void window.dockAPI?.openTarget?.('ms-settings:powersleep');
    else void togglePerfFlyout();
  }
  else if (action === 'toggle-mute') {
    if (window.dockAPI?.adjustVolume) {
      void Promise.resolve(window.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
    }
  }
  else if (action === 'open-sound-settings') void window.dockAPI?.openTarget?.('ms-settings:sound');
  else if (action === 'open-power-settings') void window.dockAPI?.openTarget?.('ms-settings:powersleep');
  else if (action === 'open-disk-root' || action === 'open-this-pc') {
    const driveRoot = `${String(recordPerfSample._lastSnap?.diskDrive || 'C:').replace(/\\+$/, '')}\\`;
    void window.dockAPI?.openTarget?.(driveRoot);
  }
  else if (action === 'open-storage-settings') void window.dockAPI?.openTarget?.('ms-settings:storagesense');
  else if (action === 'open-datetime-settings' || action === 'open-date-settings') void window.dockAPI?.openTarget?.('ms-settings:dateandtime');
  else if (action === 'open-taskmgr') void window.dockAPI?.openTarget?.('taskmgr.exe');
  else if (action === 'refresh-weather') void refreshWeather({ force: true, silent: false });
  else if (action === 'open-widget-settings') {
    openSettings();
    window.selectSettingsTab?.('modules');
  }
  else if (action === 'hide-widget' && widgetKind) {
    const keyMap = { cpu: 'dockWidgetCpu', ram: 'dockWidgetRam', net: 'dockWidgetNet', weather: 'dockWidgetWeather', battery: 'dockWidgetBattery', volume: 'dockWidgetVolume', disk: 'dockWidgetDisk', clock: 'dockWidgetClock' };
    const settingKey = keyMap[widgetKind];
    if (settingKey) {
      settings[settingKey] = false;
      persistPreferences();
      syncPreferenceControls();
      renderDock();
      syncSystemInfoTimers();
      showToast('已隐藏该仪表盘图标，可随时在“模块与启动台”重新开启');
    }
  }
  else if (action.startsWith('move-to-group:') && item && item.type !== 'group') moveItemToGroup(item.id, action.slice('move-to-group:'.length));
  else if (action === 'move-to-new-group' && item && item.type !== 'group') openGroupDialog({ mode: 'create', initialItemId: item.id });
  else if (action === 'reveal' && item) void revealDockItem(item);
  else if (action === 'edit-icon' && iconTarget) void iconEditor.open(iconTarget);
  else if ((action === 'unpin' || action === 'remove-separator') && item) unpinDockItem(item);
  else if (action === 'open-recycle-bin') void window.dockAPI?.openRecycleBin?.();
  else if (action === 'empty-recycle-bin') void emptyRecycleBin();
  else if (action === 'open-drive' && driveRoot) void window.dockAPI?.openTarget?.(driveRoot);
  else if (action === 'eject-drive' && driveLetter) {
    const res = await window.dockAPI?.ejectRemovableDrive?.(driveLetter).catch(() => null);
    if (res?.message) showToast(res.message);
    else showToast(res?.ok ? `已安全弹出 ${driveLetter}` : `弹出 ${driveLetter} 失败`);
    if (res?.ok) setTimeout(() => void refreshRemovableDrives(true), 250);
  }
  else if (action === 'open-tray-drawer') {
    const anchorEl = document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id]');
    void openTrayProxyPopover({ anchorEl, mode: 'all' });
  }
  else if (action === 'toggle-tray-badge') {
    settings.showTrayCountBadge = !settings.showTrayCountBadge;
    persistPreferences();
    syncPreferenceControls();
    renderDock();
    showToast(settings.showTrayCountBadge ? '已开启托盘数量角标' : '已隐藏托盘数量角标');
  }
  else if (action === 'toggle-tray-mode') {
    settings.dockTrayMode = settings.dockTrayMode === 'collapsed' ? 'expanded' : 'collapsed';
    settings.showDockTray = settings.dockTrayMode !== 'off';
    persistPreferences();
    syncPreferenceControls();
    renderDock();
    showToast(settings.dockTrayMode === 'collapsed' ? '托盘区已切换为折叠收纳模式' : '托盘区已切换为平铺展开模式');
  }
  else if (action.startsWith('tray-layout:')) {
    setDockTrayLayout(action.slice('tray-layout:'.length));
  }
  else if (action === 'open-tray-overflow') {
    void window.dockAPI?.openNativeTrayOverflow?.();
  }
  else if (applyDockClockAction(action)) {
    return;
  }
  else if (action === 'open-apps') void launcher.open();
  else if (action === 'open-winx-menu') void window.dockAPI?.openWinXMenu?.();
  else if (action === 'open-task-view') void window.dockAPI?.openTaskView?.();
  else if (action === 'restore-taskbar') void applyTaskbarModePreference('off');
  else if (action.startsWith('power:')) {
    void executePowerAction(action.slice('power:'.length));
  }
  else if (action.startsWith('switch-profile:')) {
    switchProfile(action.slice('switch-profile:'.length));
  } else if (action === 'opened-recent') {
    setTimeout(() => void refreshOpenWindows(), 420);
  } else if (action === 'toggle-settings-in-dock') {
    settings.showSettingsInDock = !settings.showSettingsInDock;
    syncPreferenceControls();
    persistPreferences();
    renderDock();
    showToast(settings.showSettingsInDock
      ? '已在程序坞显示设置图标'
      : '已隐藏程序坞设置图标（右键程序坞随时可打开设置）');
  } else if (action === 'open-settings') openSettings();
});

// Wheel micro-interaction on running Dock icons: smoothly cycle multi-window apps or restore/minimize single windows.
let lastIconWheelAt = 0;
dockRow.addEventListener('wheel', (event) => {
  if (isSettingsWindow) return;
  if (event.target.closest?.('.dock-widget-item[data-widget-kind="volume"]')) {
    handleVolumeWheel(event);
    return;
  }
  if (!settings.windowFocusOnClick || !window.dockAPI?.windowAction) return;
  const article = event.target.closest('.dock-item[data-id], .dock-running-item[data-running-exe]');
  if (!article) return;
  let winGroup = null;
  if (article.dataset.runningExe) {
    winGroup = openWindowsByExe.get(article.dataset.runningExe) || null;
  } else if (article.dataset.id) {
    const item = items.find(entry => entry.id === article.dataset.id);
    if (item && item.type !== 'separator' && item.type !== 'group') winGroup = matchItemWindows(item);
  }
  const wins = winGroup?.windows || [];
  if (!wins.length) return;
  // Never steal scroll wheel when the Dock itself is overflowing (especially vertical side Docks);
  // holding Shift still allows wheel-cycling windows over a scrollable Dock.
  if (dockRow.classList.contains('is-scrollable') && !event.shiftKey) return;
  event.preventDefault();
  event.stopPropagation();
  const now = Date.now();
  if (now - lastIconWheelAt < 180) return;
  lastIconWheelAt = now;
  const forward = event.deltaY > 0;
  if (wins.length === 1) {
    const single = wins[0];
    const act = forward ? (single.minimized ? null : 'minimize') : 'activate';
    if (act) {
      void window.dockAPI.windowAction({ action: act, hwnd: single.hwnd }).then(() => {
        setTimeout(() => void refreshOpenWindows(true), 160);
      }).catch(() => {});
    }
    return;
  }
  const curIdx = wins.findIndex(w => w.active || w.topmostExternal);
  const baseIdx = curIdx >= 0 ? curIdx : 0;
  const nextIdx = (baseIdx + (forward ? 1 : -1) + wins.length) % wins.length;
  const targetWin = wins[nextIdx];
  if (targetWin?.hwnd) {
    void window.dockAPI.windowAction({ action: 'activate', hwnd: targetWin.hwnd }).then(() => {
      pulseDockArticle(article);
      setTimeout(() => void refreshOpenWindows(true), 160);
    }).catch(() => {});
  }
}, { passive: false });

async function emptyRecycleBin() {
  if (!window.dockAPI?.emptyRecycleBin) { showToast('请在 Windows 应用中使用此功能'); return; }
  try {
    const result = await window.dockAPI.emptyRecycleBin();
    if (!result.ok) showToast(result.canceled ? '已取消清空' : result.message || '清空回收站失败');
    else {
      recycleBinCount = 0;
      updateRecycleBinNode();
      setTimeout(() => void refreshRecycleBinState(true), 400);
      showToast('回收站已清空');
    }
  } catch { showToast('清空回收站失败，请重试'); }
}

let pointerManageDrag = null;

function finishManageReorder({ commit = false } = {}) {
  document.body.classList.remove('is-reordering-manage');
  if (!pointerManageDrag) return;
  const { row, pointerId, active } = pointerManageDrag;
  pointerManageDrag = null;
  if (row && pointerId != null) {
    try { row.releasePointerCapture?.(pointerId); } catch {}
  }
  manageList.querySelectorAll('.manage-item.dragging').forEach(node => node.classList.remove('dragging'));
  if (!active) return;
  if (commit) {
    const byId = new Map(items.map(item => [item.id, item]));
    const order = [...manageList.querySelectorAll('.manage-item')].map(node => byId.get(node.dataset.id)).filter(Boolean);
    if (order.length === items.length && order.some((entry, idx) => entry.id !== items[idx]?.id)) {
      commitItems(order);
    }
  }
  renderDock();
  renderManageList();
}

manageList?.addEventListener('pointerdown', event => {
  if (event.button !== 0 || event.target.closest('button')) return;
  const row = event.target.closest('.manage-item[data-id]');
  if (!row) return;
  pointerManageDrag = {
    pointerId: event.pointerId,
    row,
    startY: event.clientY,
    active: false,
  };
});
window.addEventListener('pointermove', event => {
  if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
  if (!pointerManageDrag.active) {
    if (Math.abs(event.clientY - pointerManageDrag.startY) < 5) return;
    pointerManageDrag.active = true;
    pointerManageDrag.row.classList.add('dragging');
    document.body.classList.add('is-reordering-manage');
    try { pointerManageDrag.row.setPointerCapture?.(event.pointerId); } catch {}
  }
  if (!pointerManageDrag.row.isConnected) {
    finishManageReorder({ commit: false });
    return;
  }
  const siblings = [...manageList.querySelectorAll('.manage-item[data-id]')].filter(node => node !== pointerManageDrag.row);
  let insertTarget = null;
  for (const node of siblings) {
    const rect = node.getBoundingClientRect();
    if (event.clientY < rect.top + rect.height / 2) {
      insertTarget = node;
      break;
    }
  }
  if (siblings.length) {
    const refNode = insertTarget || siblings[siblings.length - 1].nextSibling;
    if (refNode !== pointerManageDrag.row && pointerManageDrag.row.nextSibling !== refNode) {
      manageList.insertBefore(pointerManageDrag.row, refNode);
    }
  }
  const listRect = manageList.getBoundingClientRect();
  if (event.clientY < listRect.top + 28) manageList.scrollTop -= 12;
  else if (event.clientY > listRect.bottom - 28) manageList.scrollTop += 12;
});
window.addEventListener('pointerup', event => {
  if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
  finishManageReorder({ commit: true });
});
window.addEventListener('pointercancel', event => {
  if (!pointerManageDrag || event.pointerId !== pointerManageDrag.pointerId) return;
  finishManageReorder({ commit: false });
});
window.addEventListener('blur', () => finishManageReorder({ commit: false }));

function renderManageList() {
  const byId = new Map(items.map(item => [item.id, item]));
  const manageDragAttr = window.__TAURI__?.core?.invoke ? 'draggable="false"' : 'draggable="true"';
  manageList.innerHTML = items.map((item) => `<div class="manage-item${item.type === 'group' ? ' is-group' : ''}" ${manageDragAttr} data-id="${escapeHtml(item.id)}">
    <div class="manage-left"><span class="manage-icon" style="${stylesFor(item)}">${item.type === 'separator' ? '│' : iconContent(item)}</span><div class="manage-name"><strong>${escapeHtml(item.name)}${item.launchArgs ? `<span class="manage-args-pill" title="${escapeHtml(item.launchArgs)}">参数</span>` : ''}</strong><small>${escapeHtml(item.type === 'separator' ? tr('manage.separatorSub') : item.type === 'group' ? tr('group.manageSub', { count: (item.children || []).length }) : (item.launchArgs ? `${item.target || tr('manage.pendingTarget')}  ${item.launchArgs}` : (item.target || tr('manage.pendingTarget'))))}</small></div></div>
    <div class="manage-actions">${item.type === 'group' ? `<button class="text-button rename-group" type="button" aria-label="${escapeHtml(tr('manage.rename'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.rename'))}</button><button class="text-button ungroup-item" type="button" aria-label="${escapeHtml(tr('manage.ungroup'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.ungroup'))}</button>` : ''}${item.type !== 'separator' && item.type !== 'group' ? `<button class="text-button edit-item" type="button" aria-label="编辑 ${escapeHtml(item.name)}">编辑</button>` : ''}${item.type !== 'separator' ? `<button class="change-icon" type="button" aria-label="${escapeHtml(tr('manage.icon'))} ${escapeHtml(item.name)}">${escapeHtml(tr('manage.icon'))}</button>` : ''}<button class="remove-item" type="button" aria-label="移除 ${escapeHtml(item.name)}">×</button></div>
  </div>`).join('');
  manageList.querySelectorAll('.rename-group').forEach(button => button.addEventListener('click', () => {
    openGroupDialog({ mode: 'rename', groupId: button.closest('.manage-item').dataset.id });
  }));
  manageList.querySelectorAll('.ungroup-item').forEach(button => button.addEventListener('click', () => {
    ungroupItem(button.closest('.manage-item').dataset.id);
  }));
  manageList.querySelectorAll('.edit-item').forEach(button => button.addEventListener('click', () => {
    const found = items.find(item => item.id === button.closest('.manage-item').dataset.id);
    if (found) openEditAppDialog(found);
  }));
  manageList.querySelectorAll('.change-icon').forEach(button => button.addEventListener('click', () => {
    void iconEditor.open(items.find(item => item.id === button.closest('.manage-item').dataset.id));
  }));
  manageList.querySelectorAll('.remove-item').forEach((button) => button.addEventListener('click', () => {
    const id = button.closest('.manage-item').dataset.id;
    const removed = items.find((item) => item.id === id);
    const nextDismissed = new Set(dismissedTargets);
    if (removed?.target) nextDismissed.add(targetKey(removed.target));
    if (removed?.type === 'group') {
      for (const child of removed.children || []) if (child.target) nextDismissed.add(targetKey(child.target));
    }
    if (!commitItems(items.filter((item) => item.id !== id), nextDismissed)) return;
    renderDock(); renderManageList(); showToast(`已移除 ${removed?.name || '快捷方式'}`);
  }));
  hydrateManageIcons();
  manageList.querySelectorAll('.manage-item').forEach((row) => {
    row.addEventListener('dragstart', () => { pointerManageDrag = null; row.classList.add('dragging'); });
    row.addEventListener('dragend', () => {
      row.classList.remove('dragging');
      const order = [...manageList.querySelectorAll('.manage-item')].map((node) => node.dataset.id);
      commitItems(order.map(id => byId.get(id)).filter(Boolean));
      renderDock(); renderManageList();
    });
    row.addEventListener('dragover', (event) => {
      event.preventDefault();
      const dragging = manageList.querySelector('.dragging');
      if (!dragging || dragging === row) return;
      const rect = row.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      manageList.insertBefore(dragging, after ? row.nextSibling : row);
    });
  });
}

function hydrateManageIcons() {
  if (powerPaused || !window.dockAPI?.getIcon || !settingsPanel.classList.contains('is-open')) return;
  const generation = iconRequestGeneration;
  const byId = new Map(items.map(item => [item.id, item]));
  manageList.querySelectorAll('.manage-item').forEach((row) => {
    if (row.dataset.iconLoaded === 'true') return;
    const item = byId.get(row.dataset.id);
    if (!item) { row.dataset.iconLoaded = 'true'; return; }
    if (item.type === 'group') {
      row.dataset.iconLoaded = 'true';
      if (customIconStore.get(item) || item.coverIcon) return;
      row.querySelectorAll('.dock-group-cell[data-child-target]').forEach((cell) => {
        const target = cell.dataset.childTarget;
        const child = (item.children || []).find(c => c.target === target);
        if (!child || window.dockIcons.preferred(child) || dockIconCache.has(targetKey(target))) return;
        window.dockAPI.getIcon(target).then((icon) => {
          if (generation !== iconRequestGeneration || powerPaused || !icon) return;
          rememberDockIcon(target, icon);
          if (!cell.isConnected) return;
          cell.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
        }).catch(() => {});
      });
      return;
    }
    if (!item.target || window.dockIcons.preferred(item) || dockIconCache.has(targetKey(item.target))) { row.dataset.iconLoaded = 'true'; return; }
    window.dockAPI.getIcon(item.target).then((icon) => {
      if (generation !== iconRequestGeneration || powerPaused || !icon) return;
      rememberDockIcon(item.target, icon);
      if (!row.isConnected || customIconStore.get(item)) return;
      row.dataset.iconLoaded = 'true';
      row.querySelector('.manage-icon').innerHTML = `<img src="${icon}" alt="" />`;
    }).catch(() => {});
  });
}

const folderStackPanel = document.querySelector('#folderStackPanel');
const folderStackTitle = document.querySelector('#folderStackTitle');
const folderStackMeta = document.querySelector('#folderStackMeta');
const folderStackBack = document.querySelector('#folderStackBack');
const folderStackGrid = document.querySelector('#folderStackGrid');
const folderStackEmpty = document.querySelector('#folderStackEmpty');
let folderStackState = null;
let folderStackGeneration = 0;

function isStackCandidate(target) {
  if (typeof target !== 'string') return false;
  const trimmed = target.trim();
  if (!/^(?:[a-z]:[\\/]|\/)/i.test(trimmed)) return false;
  return !/\.(?:exe|lnk|url|msi|bat|cmd|com|appref-ms)$/i.test(trimmed);
}

function formatStackSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatStackTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const diff = Math.max(0, Date.now() - ms);
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}小时前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}-${String(d.getDate()).padStart(2, '0')}`;
}

function isStackDirectory(entry) {
  return Boolean(entry && (entry.isDirectory || entry.isDir || entry.kind === 'folder'));
}

function stackBadgeLabel(entry) {
  const map = { folder: '文件夹', image: 'IMG', pdf: 'PDF', archive: 'ZIP', audio: 'AUD', video: 'VID', code: '</>', doc: 'DOC', app: 'APP' };
  const kind = entry?.kind || (isStackDirectory(entry) ? 'folder' : 'file');
  if (map[kind]) return map[kind];
  const ext = String(entry?.ext || '').replace(/^\./, '').toUpperCase().slice(0, 4);
  return ext || 'FILE';
}

function applyFolderStackView() {
  if (!folderStackPanel || !folderStackGrid) return;
  const view = ['grid', 'list', 'fan'].includes(settings.folderStackView) ? settings.folderStackView : 'grid';
  folderStackGrid.classList.toggle('view-list', view === 'list');
  folderStackGrid.classList.toggle('view-fan', view === 'fan');
  folderStackPanel.classList.toggle('is-fan-mode', view === 'fan');
  folderStackPanel.querySelectorAll('[data-stack-view]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.stackView === view));
  });
}

async function hydrateFolderStackIcons(generation) {
  if (powerPaused || !window.dockAPI?.getIcon || !folderStackGrid) return;
  const nodes = [...folderStackGrid.querySelectorAll('.stack-entry[data-dir="0"][data-path]')].slice(0, 60);
  let cursor = 0;
  const worker = async () => {
    while (cursor < nodes.length) {
      if (generation !== folderStackGeneration || !folderStackState || powerPaused) return;
      const btn = nodes[cursor++];
      const filePath = btn.dataset.path;
      if (!filePath || !btn.isConnected) continue;
      const cached = dockIconCache.get(targetKey(filePath));
      if (cached) {
        const badge = btn.querySelector('.stack-badge');
        if (badge) {
          badge.classList.add('has-icon');
          badge.innerHTML = `<img src="${escapeHtml(cached)}" alt="" draggable="false" />`;
        }
        continue;
      }
      try {
        const icon = await window.dockAPI.getIcon(filePath);
        if (generation !== folderStackGeneration || !folderStackState || powerPaused || !icon) continue;
        rememberDockIcon(filePath, icon);
        if (!btn.isConnected) continue;
        const badge = btn.querySelector('.stack-badge');
        if (badge) {
          badge.classList.add('has-icon');
          badge.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
        }
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, nodes.length) }, worker));
}

function renderFolderStack(result) {
  if (!folderStackPanel || !folderStackState) return;
  const current = folderStackState;
  current.lastResult = result;
  folderStackTitle.textContent = current.trail.length ? targetName(current.currentPath) : current.rootName;
  folderStackBack.hidden = current.trail.length === 0;
  folderStackMeta.textContent = result.truncated
    ? `显示前 ${result.items.length} / ${result.total} 项`
    : `${result.total} 项`;
  applyFolderStackView();
  folderStackPanel.querySelectorAll('[data-stack-sort]').forEach(btn => {
    btn.setAttribute('aria-pressed', String(btn.dataset.stackSort === current.sort));
  });
  folderStackGrid.replaceChildren();
  const entries = Array.isArray(result.items) ? result.items : [];
  folderStackEmpty.hidden = entries.length > 0;
  if (!entries.length) {
    folderStackEmpty.textContent = '这个文件夹目前是空的';
    return;
  }
  const isFan = settings.folderStackView === 'fan';
  const visibleEntries = isFan ? entries.slice(0, 5) : entries;
  const frag = document.createDocumentFragment();
  visibleEntries.forEach((entry, idx) => {
    const isDir = isStackDirectory(entry);
    const kind = entry.kind || (isDir ? 'folder' : 'file');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stack-entry';
    btn.setAttribute('role', 'listitem');
    btn.dataset.path = entry.path;
    btn.dataset.dir = isDir ? '1' : '0';
    btn.title = entry.name;
    if (isFan) {
      btn.style.setProperty('--fan-x', `${Math.round(Math.pow(idx, 1.32) * 4.5)}px`);
      btn.style.setProperty('--fan-rot', `${(idx * 1.45).toFixed(2)}deg`);
    }
    const badge = document.createElement('span');
    const cached = !isDir ? dockIconCache.get(targetKey(entry.path)) : null;
    badge.className = `stack-badge kind-${kind}${cached ? ' has-icon' : ''}`;
    if (cached) badge.innerHTML = `<img src="${escapeHtml(cached)}" alt="" draggable="false" />`;
    else badge.textContent = stackBadgeLabel(entry);
    const name = document.createElement('span');
    name.className = 'stack-name';
    name.textContent = entry.name;
    const sub = document.createElement('span');
    sub.className = 'stack-sub';
    sub.textContent = isDir ? '文件夹' : [formatStackSize(entry.size), formatStackTime(entry.mtimeMs)].filter(Boolean).join(' · ');
    btn.append(badge, name, sub);
    frag.appendChild(btn);
  });
  if (isFan && entries.length > visibleEntries.length) {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'stack-fan-more';
    moreBtn.textContent = `还有 ${entries.length - visibleEntries.length} 项 · 切换网格查看全部`;
    moreBtn.addEventListener('click', () => {
      settings.folderStackView = 'grid';
      applyFolderStackView();
      if (folderStackState?.lastResult) renderFolderStack(folderStackState.lastResult);
      persistPreferences();
    });
    frag.appendChild(moreBtn);
  }
  folderStackGrid.appendChild(frag);
  void hydrateFolderStackIcons(folderStackGeneration);
}

// Keeps a floating panel invisible while the transparent native window grows, so the
// freshly exposed WebView2 area never shows a black frame before it is painted.
let floatingRevealSeq = 0;
function revealAfterDockResize(panel, isValid) {
  const seq = ++floatingRevealSeq;
  const paintTwice = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 24))));
  Promise.resolve(window.dockAPI?.setHeight?.(480)).catch(() => {}).then(paintTwice).then(() => {
    if (seq !== floatingRevealSeq || !panel || !isValid()) return;
    panel.classList.remove('is-preparing');
  });
}
function closeFolderStack({ restoreHeight = true } = {}) {
  if (!folderStackPanel || folderStackPanel.hidden) return;
  floatingRevealSeq++;
  folderStackGeneration++;
  folderStackState = null;
  folderStackPanel.classList.remove('is-preparing');
  folderStackPanel.hidden = true;
  folderStackGrid?.replaceChildren();
  if (restoreHeight && !isSettingsWindow && !launcher.isOpen() && !settingsPanel.classList.contains('is-open')) {
    window.dockAPI?.setHeight?.(collapsedHeight());
  }
}

async function reloadFolderStack(dirPath, { pushCurrent = false } = {}) {
  if (!folderStackState || !window.dockAPI?.listFolder) return;
  const gen = ++folderStackGeneration;
  const prevPath = folderStackState.currentPath;
  const result = await window.dockAPI.listFolder(dirPath, { sort: folderStackState.sort });
  if (gen !== folderStackGeneration || !folderStackState) return;
  if (!result?.ok) {
    showToast(result?.message || '无法读取文件夹内容');
    return;
  }
  if (pushCurrent && prevPath && prevPath !== dirPath) folderStackState.trail.push(prevPath);
  folderStackState.currentPath = result.path || dirPath;
  renderFolderStack(result);
}

function openFolderStack(item, initialResult) {
  if (!folderStackPanel) return;
  closeGroupPopover({ restoreHeight: false });
  launcher.close(false);
  folderStackGeneration++;
  folderStackState = {
    itemId: item.id,
    rootPath: initialResult.path || item.target,
    rootName: item.name,
    currentPath: initialResult.path || item.target,
    trail: [],
    sort: initialResult.sort === 'name' ? 'name' : 'recent',
  };
  folderStackPanel.classList.add('is-preparing');
  folderStackPanel.hidden = false;
  renderFolderStack(initialResult);
  revealAfterDockResize(folderStackPanel, () => Boolean(folderStackState) && !folderStackPanel.hidden);
}

folderStackGrid?.addEventListener('click', async (event) => {
  const btn = event.target.closest('.stack-entry');
  if (!btn || !folderStackState) return;
  const entryPath = btn.dataset.path;
  if (!entryPath) return;
  if (btn.dataset.dir === '1') {
    await reloadFolderStack(entryPath, { pushCurrent: true });
    return;
  }
  const parentId = folderStackState.itemId;
  closeFolderStack();
  try {
    const result = await window.dockAPI?.openTarget?.(entryPath);
    if (!result?.ok) showToast(result?.message || '暂时无法打开这个文件');
    else pulseDockItem(parentId);
  } catch { showToast('暂时无法打开这个文件，请重试'); }
});
folderStackBack?.addEventListener('click', () => {
  if (!folderStackState?.trail.length) return;
  const prev = folderStackState.trail.pop();
  void reloadFolderStack(prev);
});
folderStackPanel?.querySelectorAll('[data-stack-sort]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (!folderStackState || folderStackState.sort === btn.dataset.stackSort) return;
    folderStackState.sort = btn.dataset.stackSort;
    void reloadFolderStack(folderStackState.currentPath);
  });
});
folderStackPanel?.querySelectorAll('[data-stack-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    const nextView = ['grid', 'list', 'fan'].includes(btn.dataset.stackView) ? btn.dataset.stackView : 'grid';
    if (settings.folderStackView === nextView) return;
    const prevWasFan = settings.folderStackView === 'fan';
    settings.folderStackView = nextView;
    applyFolderStackView();
    if ((prevWasFan || nextView === 'fan') && folderStackState?.lastResult) {
      renderFolderStack(folderStackState.lastResult);
    }
    persistPreferences();
  });
});
document.querySelector('#folderStackOpenExplorer')?.addEventListener('click', async () => {
  if (!folderStackState) return;
  const target = folderStackState.currentPath;
  const parentId = folderStackState.itemId;
  closeFolderStack();
  try {
    const result = await window.dockAPI?.openTarget?.(target);
    if (!result?.ok) showToast(result?.message || '暂时无法打开这个文件夹');
    else pulseDockItem(parentId);
  } catch { showToast('暂时无法打开这个文件夹，请重试'); }
});
document.querySelector('#folderStackClose')?.addEventListener('click', () => closeFolderStack());
document.addEventListener('pointerdown', (event) => {
  if (!folderStackPanel || folderStackPanel.hidden) return;
  if (event.target.closest('#folderStackPanel') || event.target.closest('.dock')) return;
  closeFolderStack();
});

// Virtual App Group Popover & Management
const groupPopover = document.querySelector('#groupPopover');
const groupPopoverTitle = document.querySelector('#groupPopoverTitle');
const groupPopoverCount = document.querySelector('#groupPopoverCount');
const groupPopoverGrid = document.querySelector('#groupPopoverGrid');
const groupPopoverEmpty = document.querySelector('#groupPopoverEmpty');

function makeGroupMember(entry) {
  if (!entry) return null;
  const target = safeTarget(entry.target);
  const name = boundedString(entry.name || targetName(target), 40);
  if (!target || !name) return null;
  const draft = {
    id: boundedString(entry.id, 120) || `group-child-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    name,
    target,
    glyph: boundedString(entry.glyph || name, 4),
    color: allowedColors.has(entry.color) ? entry.color : 'blue',
    pinned: true,
  };
  if (entry.iconVersion === 2 && typeof entry.icon === 'string' && entry.icon.length <= 128 * 1024 && /^data:image\/png;base64,[a-z\d+/=]+$/i.test(entry.icon)) {
    draft.icon = entry.icon;
    draft.iconVersion = 2;
  }
  if (typeof entry.collectedFrom === 'string' && safeTarget(entry.collectedFrom)) draft.collectedFrom = safeTarget(entry.collectedFrom);
  const cleanArgs = sanitizeLaunchArgs(entry.launchArgs);
  if (cleanArgs) draft.launchArgs = cleanArgs;
  return draft;
}

function groupMemberCandidates() {
  const byKey = new Map();
  const add = (entry, meta = {}) => {
    const draft = makeGroupMember(entry);
    if (!draft) return;
    const key = targetKey(draft.target);
    if (hiddenTargets.has(key)) return;
    if (byKey.has(key)) {
      if (meta.pinned) byKey.get(key).pinned = true;
      return;
    }
    byKey.set(key, { ...draft, key, pinned: meta.pinned ?? hasPinnedTarget(draft.target), kind: meta.kind === 'apps' || entry.kind === 'apps' ? 'apps' : 'shortcuts' });
  };
  let entries = [];
  try { entries = launcher?.getEntries?.() || []; } catch {}
  for (const entry of entries) if (!entry.hidden) add(entry, { kind: entry.kind });
  for (const entry of flattenPinnedApps(items)) add(entry, { pinned: true });
  for (const entry of libraryItems) add(entry);
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

function hydrateGroupMemberIcons() {
  if (!groupMemberList || powerPaused || !window.dockAPI?.getIcon) return;
  const listRect = groupMemberList.getBoundingClientRect();
  if (!listRect.height) return;
  const byKey = new Map((groupDialogState.members || []).map(member => [member.key, member]));
  for (const row of groupMemberList.querySelectorAll('.group-member:not([data-icon-requested])')) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom < listRect.top - 48 || rect.top > listRect.bottom + 48) continue;
    row.dataset.iconRequested = '1';
    const member = byKey.get(row.dataset.key);
    if (!member || window.dockIcons.preferred(member) || dockIconCache.has(member.key)) continue;
    void window.dockAPI.getIcon(member.target).then((icon) => {
      if (!icon) return;
      rememberDockIcon(member.target, icon);
      const img = groupMemberList.querySelector(`.group-member[data-key="${CSS.escape(member.key)}"] .group-member-art img`);
      if (img) img.src = icon;
    }).catch(() => {});
  }
}

function renderGroupMemberList() {
  if (!groupMemberList) return;
  const state = groupDialogState;
  const query = (groupMemberSearch?.value || '').trim().toLowerCase();
  const list = (state.members || []).filter((member) => !query || member.name.toLowerCase().includes(query) || member.target.toLowerCase().includes(query));
  if (groupSelectedCount) groupSelectedCount.textContent = `已选 ${state.selected.size} 个`;
  if (groupMemberEmpty) {
    groupMemberEmpty.hidden = list.length > 0;
    groupMemberEmpty.textContent = state.members.length ? '没有匹配的应用或快捷方式' : '暂无可加入分组的应用或快捷方式，可先到启动台刷新列表';
  }
  groupMemberList.innerHTML = list.map((member) => {
    const selected = state.selected.has(member.key);
    const icon = window.dockIcons.preferred(member) || dockIconCache.get(member.key) || window.dockIcons.fallback(member);
    const tag = member.pinned ? '已固定' : member.kind === 'apps' ? '应用' : '快捷方式';
    return `<label class="group-member${selected ? ' is-selected' : ''}" data-key="${escapeHtml(member.key)}"><input type="checkbox" ${selected ? 'checked' : ''} /><span class="group-member-art"><img src="${escapeHtml(icon)}" alt="" draggable="false" /></span><span class="group-member-name" title="${escapeHtml(member.name)}">${escapeHtml(member.name)}</span><span class="group-member-tag">${tag}</span></label>`;
  }).join('');
  hydrateGroupMemberIcons();
}

function openGroupDialog({ mode = 'create', groupId = null, initialItemId = null } = {}) {
  if (!groupDialog) return;
  const existing = groupId ? items.find(entry => entry.id === groupId && entry.type === 'group') : null;
  if (mode === 'rename' && !existing) return;
  const selected = new Map();
  if (existing) {
    for (const child of existing.children || []) {
      const draft = makeGroupMember(child);
      if (draft) selected.set(targetKey(draft.target), draft);
    }
  }
  const sourceItem = !existing && initialItemId ? flattenPinnedApps(items).find(entry => entry.id === initialItemId) || null : null;
  if (sourceItem) {
    const draft = makeGroupMember(sourceItem);
    if (draft) selected.set(targetKey(draft.target), draft);
  }
  const members = groupMemberCandidates();
  const known = new Set(members.map(member => member.key));
  for (const [key, draft] of selected) {
    if (known.has(key)) continue;
    members.push({ ...draft, key, pinned: false, kind: 'apps' });
    known.add(key);
  }
  members.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  groupDialogState = { mode, groupId, initialItemId, selected, members, coverIcon: existing?.coverIcon || '' };
  groupDialogTitle.textContent = mode === 'rename' ? '编辑应用分组' : initialItemId ? '新建分组并移入' : '新建应用分组';
  groupNameInput.value = mode === 'rename' && existing ? existing.name : '';
  groupError.textContent = '';
  if (groupMemberSearch) groupMemberSearch.value = '';
  if (!isSettingsWindow && !launcher.isOpen() && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden)) {
    window.dockAPI?.setHeight?.(560);
  }
  groupDialog.showModal();
  renderGroupDialogCoverPicker();
  renderGroupMemberList();
  groupNameInput.focus();
  if (mode === 'rename') groupNameInput.select();
}

const groupDialogCoverGrid = document.querySelector('#groupDialogCoverGrid');
function renderGroupDialogCoverPicker() {
  if (!groupDialogCoverGrid) return;
  const catalog = window.dockIcons?.GROUP_COVER_CATALOG || [];
  const active = groupDialogState.coverIcon || '';
  const collageBtn = `<button class="cover-preset-btn${active === '' ? ' is-active' : ''}" type="button" data-cover-id="" role="radio" aria-checked="${active === ''}" title="2×2 应用拼贴"><span class="cover-preset-collage" aria-hidden="true"><span></span><span></span><span></span><span></span></span><small>拼贴</small></button>`;
  const presetBtns = catalog.map((entry) => {
    const url = window.dockIcons.groupCoverDataUrl(entry.id);
    return `<button class="cover-preset-btn${active === entry.id ? ' is-active' : ''}" type="button" data-cover-id="${entry.id}" role="radio" aria-checked="${active === entry.id}" title="${entry.name}"><img src="${url}" alt="" draggable="false" /><small>${entry.name}</small></button>`;
  }).join('');
  groupDialogCoverGrid.innerHTML = collageBtn + presetBtns;
}
groupDialogCoverGrid?.addEventListener('click', (event) => {
  const btn = event.target.closest('.cover-preset-btn[data-cover-id]');
  if (!btn) return;
  groupDialogState.coverIcon = btn.dataset.coverId || '';
  renderGroupDialogCoverPicker();
});

groupDialog?.addEventListener('close', () => {
  groupDialogState = { mode: 'create', groupId: null, initialItemId: null, selected: new Map(), members: [], coverIcon: '' };
  if (!isSettingsWindow && !launcher.isOpen() && !settingsPanel.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden) && (!groupPopover || groupPopover.hidden)) {
    window.dockAPI?.setHeight?.(collapsedHeight());
  }
});
groupMemberSearch?.addEventListener('input', () => renderGroupMemberList());
groupMemberList?.addEventListener('scroll', () => hydrateGroupMemberIcons(), { passive: true });
groupMemberList?.addEventListener('change', (event) => {
  const input = event.target.closest('input[type="checkbox"]');
  const row = input?.closest('.group-member');
  if (!row) return;
  const key = row.dataset.key;
  const member = (groupDialogState.members || []).find(entry => entry.key === key);
  if (!member) return;
  if (input.checked) {
    if (!groupDialogState.selected.has(key) && groupDialogState.selected.size >= GROUP_MEMBER_LIMIT) {
      input.checked = false;
      groupError.textContent = `每个分组最多容纳 ${GROUP_MEMBER_LIMIT} 个应用`;
      showToast(`每个分组最多容纳 ${GROUP_MEMBER_LIMIT} 个应用`);
      return;
    }
    groupDialogState.selected.set(key, makeGroupMember(member));
  } else {
    groupDialogState.selected.delete(key);
  }
  groupError.textContent = '';
  row.classList.toggle('is-selected', input.checked);
  if (groupSelectedCount) groupSelectedCount.textContent = `已选 ${groupDialogState.selected.size} 个`;
});

function finalizeGroupMembers(drafts, excludeGroupId = null) {
  const keys = new Set(drafts.map(draft => targetKey(draft.target)).filter(Boolean));
  const usedIds = new Set();
  for (const entry of items) {
    if (entry.id === excludeGroupId) continue;
    if (entry.type === 'group') {
      for (const child of entry.children || []) if (!keys.has(targetKey(child.target))) usedIds.add(child.id);
    } else if (entry.type !== 'separator' && !keys.has(targetKey(entry.target))) {
      usedIds.add(entry.id);
    }
  }
  const children = [];
  const seenTargets = new Set();
  for (const draft of drafts) {
    const member = makeGroupMember(draft);
    if (!member) continue;
    const key = targetKey(member.target);
    if (seenTargets.has(key)) continue;
    seenTargets.add(key);
    let id = boundedString(member.id, 120);
    if (!id || usedIds.has(id)) id = `group-child-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    usedIds.add(id);
    children.push({ ...member, id });
    if (children.length >= GROUP_MEMBER_LIMIT) break;
  }
  return { keys: seenTargets, children };
}

function detachGroupMemberTargets(nextItems, keys, exceptGroupId = null) {
  return nextItems
    .filter(entry => entry.type === 'separator' || entry.type === 'group' || !keys.has(targetKey(entry.target)))
    .map(entry => {
      if (entry.type !== 'group') return entry;
      if (exceptGroupId && entry.id === exceptGroupId) return entry;
      const children = (entry.children || []).filter(child => !keys.has(targetKey(child.target)));
      return children.length === (entry.children || []).length ? entry : { ...entry, children };
    });
}

function setGroupCoverIcon(groupId, coverIcon = '') {
  const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
  const target = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!target) return false;
  const updated = { ...target };
  if (cleanCover) updated.coverIcon = cleanCover;
  else delete updated.coverIcon;
  const nextItems = items.map(entry => entry.id === groupId ? updated : entry);
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  return true;
}

function createGroup(name, initialItemId = null, members = null, coverIcon = '') {
  const cleanName = boundedString(name, 24);
  if (!cleanName) return null;
  const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
  const sourceItem = initialItemId ? flattenPinnedApps(items).find(entry => entry.id === initialItemId) || null : null;
  const groupId = `group-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const draftMap = new Map();
  const pushDraft = (entry) => {
    const draft = makeGroupMember(entry);
    if (!draft) return;
    const key = targetKey(draft.target);
    if (!draftMap.has(key)) draftMap.set(key, draft);
  };
  if (sourceItem) pushDraft(sourceItem);
  if (members !== null) for (const member of members) pushDraft(member);
  const { keys, children } = finalizeGroupMembers([...draftMap.values()], groupId);
  const newGroup = { id: groupId, type: 'group', name: cleanName, children, ...(cleanCover ? { coverIcon: cleanCover } : {}) };
  const sourceTopLevel = Boolean(sourceItem) && items.some(entry => entry.id === sourceItem.id && entry.type !== 'group' && entry.type !== 'separator');
  if (!sourceTopLevel && items.length >= 500) { showToast('最多可保存 500 个入口'); return null; }
  let nextItems = sourceTopLevel ? items.map(entry => entry.id === sourceItem.id ? newGroup : entry) : [...items, newGroup];
  nextItems = detachGroupMemberTargets(nextItems, keys, groupId);
  if (!commitItems(nextItems)) return null;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  showToast(sourceItem && children.length <= 1 ? `已创建分组“${cleanName}”并移入 ${sourceItem.name}` : children.length ? `已创建分组“${cleanName}”，包含 ${children.length} 个成员` : `已创建分组“${cleanName}”`);
  return newGroup;
}

function renameGroup(groupId, nextName, members = null, coverIcon = undefined) {
  const cleanName = boundedString(nextName, 24);
  if (!cleanName) return false;
  const target = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!target) return false;
  let updated = { ...target, name: cleanName };
  if (coverIcon !== undefined) {
    const cleanCover = typeof coverIcon === 'string' && /^preset:[a-z]{2,16}$/.test(coverIcon) ? coverIcon : '';
    if (cleanCover) {
      updated.coverIcon = cleanCover;
      if (customIconStore.get(target)) { try { customIconStore.set(target, null); } catch {} }
    } else {
      delete updated.coverIcon;
    }
  }
  let keys = null;
  if (members !== null) {
    const drafts = [];
    const seen = new Set();
    for (const member of members) {
      const draft = makeGroupMember(member);
      if (!draft) continue;
      const key = targetKey(draft.target);
      if (seen.has(key)) continue;
      seen.add(key);
      drafts.push(draft);
    }
    const finalized = finalizeGroupMembers(drafts, groupId);
    keys = finalized.keys;
    updated = { ...updated, children: finalized.children };
  }
  let nextItems = items.map(entry => entry.id === groupId ? updated : entry);
  if (keys) nextItems = detachGroupMemberTargets(nextItems, keys, groupId);
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  showToast(members !== null ? `分组“${cleanName}”已更新，共 ${(updated.children || []).length} 个成员` : `分组已重命名为“${cleanName}”`);
  return true;
}

function moveItemToGroup(itemId, groupId) {
  const source = items.find(entry => entry.id === itemId && entry.type !== 'separator' && entry.type !== 'group');
  const group = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!source || !group) return false;
  if ((group.children || []).length >= 32) { showToast('每个分组最多容纳 32 个应用'); return false; }
  const nextItems = items
    .filter(entry => entry.id !== source.id)
    .map(entry => entry.id === groupId ? { ...entry, children: [...(entry.children || []), { ...source }] } : entry);
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  pulseDockItem(groupId);
  showToast(`已将 ${source.name} 移入分组“${group.name}”`);
  return true;
}

function ejectFromGroup(groupId, childId) {
  const idx = items.findIndex(entry => entry.id === groupId && entry.type === 'group');
  if (idx < 0) return false;
  const group = items[idx];
  const child = (group.children || []).find(entry => entry.id === childId);
  if (!child) return false;
  const updatedGroup = { ...group, children: group.children.filter(entry => entry.id !== childId) };
  const nextItems = [...items.slice(0, idx), updatedGroup, { ...child }, ...items.slice(idx + 1)];
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  showToast(`已将 ${child.name} 移出到程序坞`);
  return true;
}

function ungroupItem(groupId) {
  const idx = items.findIndex(entry => entry.id === groupId && entry.type === 'group');
  if (idx < 0) return false;
  const group = items[idx];
  const restored = Array.isArray(group.children) ? group.children.map(c => ({ ...c })) : [];
  const nextItems = [...items.slice(0, idx), ...restored, ...items.slice(idx + 1)];
  if (groupPopoverState?.groupId === groupId) closeGroupPopover();
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  showToast(restored.length ? `已解散分组“${group.name}”，${restored.length} 个应用已放回程序坞` : `已解散空分组“${group.name}”`);
  return true;
}

function refreshGroupPopoverRunning() {
  if (!groupPopover || groupPopover.hidden || !groupPopoverState) return;
  const group = items.find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
  if (!group) return;
  const byId = new Map((group.children || []).map(c => [c.id, c]));
  groupPopoverGrid?.querySelectorAll('.group-app-card[data-child-id]').forEach(card => {
    const child = byId.get(card.dataset.childId);
    if (!child) return;
    const wg = matchItemWindows(child);
    const running = settings.runningIndicators && ((child.target && runningTargets.has(targetKey(child.target))) || Boolean(wg?.windows?.length));
    card.classList.toggle('is-running', Boolean(running));
  });
}

let draggingGroupChildId = null;

function reorderGroupChild(groupId, fromChildId, toChildId) {
  if (!groupId || !fromChildId || !toChildId || fromChildId === toChildId) return false;
  const group = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!group || !Array.isArray(group.children)) return false;
  const fromIdx = group.children.findIndex(c => c.id === fromChildId);
  const toIdx = group.children.findIndex(c => c.id === toChildId);
  if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return false;
  const nextChildren = [...group.children];
  const [moved] = nextChildren.splice(fromIdx, 1);
  nextChildren.splice(toIdx, 0, moved);
  const nextItems = items.map(entry => entry.id === groupId ? { ...entry, children: nextChildren } : entry);
  if (!commitItems(nextItems)) return false;
  renderDock();
  if (groupPopoverState?.groupId === groupId) renderGroupPopover();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  return true;
}

function renderGroupPopover() {
  if (!groupPopover || !groupPopoverState) return;
  const group = items.find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
  if (!group) { closeGroupPopover(); return; }
  const children = Array.isArray(group.children) ? group.children : [];
  groupPopoverTitle.textContent = group.name;
  groupPopoverCount.textContent = `${children.length} 个应用`;
  groupPopoverGrid.replaceChildren();
  groupPopoverEmpty.hidden = children.length > 0;
  const generation = iconRequestGeneration;
  const frag = document.createDocumentFragment();
  for (const child of children) {
    const card = document.createElement('div');
    const wg = matchItemWindows(child);
    const running = settings.runningIndicators && ((child.target && runningTargets.has(targetKey(child.target))) || Boolean(wg?.windows?.length));
    card.className = `group-app-card${running ? ' is-running' : ''}`;
    card.setAttribute('role', 'listitem');
    card.dataset.childId = child.id;
    card.draggable = true;
    card.addEventListener('dragstart', (event) => {
      draggingGroupChildId = child.id;
      card.classList.add('is-dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        try { event.dataTransfer.setData('text/lume-group-child', child.id); } catch {}
      }
    });
    card.addEventListener('dragend', () => {
      draggingGroupChildId = null;
      card.classList.remove('is-dragging');
      groupPopoverGrid?.querySelectorAll('.group-app-card.is-drop-target').forEach(el => el.classList.remove('is-drop-target'));
    });
    card.addEventListener('dragover', (event) => {
      if (!draggingGroupChildId || draggingGroupChildId === child.id) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      card.classList.add('is-drop-target');
    });
    card.addEventListener('dragleave', () => {
      if (draggingGroupChildId) card.classList.remove('is-drop-target');
    });
    card.addEventListener('drop', (event) => {
      if (!draggingGroupChildId || draggingGroupChildId === child.id) return;
      event.preventDefault();
      event.stopPropagation();
      const fromId = draggingGroupChildId;
      draggingGroupChildId = null;
      card.classList.remove('is-drop-target');
      reorderGroupChild(group.id, fromId, child.id);
    });
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'group-app-main';
    mainBtn.title = child.name;
    const iconBox = document.createElement('span');
    iconBox.className = 'group-app-icon';
    iconBox.style.cssText = stylesFor(child);
    iconBox.innerHTML = iconContent(child);
    const nameSpan = document.createElement('span');
    nameSpan.className = 'group-app-name';
    nameSpan.textContent = child.name;
    mainBtn.append(iconBox, nameSpan);
    const ejectBtn = document.createElement('button');
    ejectBtn.type = 'button';
    ejectBtn.className = 'group-app-eject';
    ejectBtn.textContent = '↗';
    ejectBtn.title = '移出到主程序坞';
    ejectBtn.setAttribute('aria-label', `将 ${child.name} 移出到程序坞`);
    card.append(mainBtn, ejectBtn);
    frag.appendChild(card);

    if (child.target && !window.dockIcons.preferred(child) && !dockIconCache.has(targetKey(child.target)) && window.dockAPI?.getIcon && !powerPaused) {
      window.dockAPI.getIcon(child.target).then(icon => {
        if (generation !== iconRequestGeneration || powerPaused || !icon) return;
        rememberDockIcon(child.target, icon);
        if (!iconBox.isConnected || customIconStore.get(child)) return;
        iconBox.innerHTML = `<img src="${icon}" alt="" draggable="false" />`;
      }).catch(() => {});
    }
  }
  groupPopoverGrid.appendChild(frag);
}

let groupHoverOpenTimer = null;
let groupHoverCloseTimer = null;

function clearGroupHoverTimers() {
  clearTimeout(groupHoverOpenTimer);
  clearTimeout(groupHoverCloseTimer);
  groupHoverOpenTimer = null;
  groupHoverCloseTimer = null;
}

function applyGroupPopoverMode(groupId) {
  if (!groupPopover) return;
  const isSubdock = settings.groupExpandMode === 'subdock';
  groupPopover.classList.toggle('is-subdock', isSubdock);
  const modeBtn = document.querySelector('#groupPopoverModeToggle');
  if (modeBtn) {
    modeBtn.textContent = isSubdock ? '网格' : '子坞条';
    modeBtn.title = isSubdock ? '切换回经典网格卡片视图' : '切换为悬浮迷你子坞条 (Sub-Dock)';
  }
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  if (isSubdock && !vertical && groupId && dockRow && dockShell) {
    const article = dockRow.querySelector(`.dock-item[data-id="${CSS.escape(groupId)}"]`);
    const shellRect = dockShell.getBoundingClientRect();
    const artRect = article?.getBoundingClientRect?.();
    if (shellRect.width > 0 && artRect && artRect.width > 0) {
      const centerX = artRect.left - shellRect.left + artRect.width / 2;
      const halfPad = Math.min(200, Math.max(132, shellRect.width * 0.22));
      const clampedX = Math.max(halfPad, Math.min(Math.max(halfPad, shellRect.width - halfPad), Math.round(centerX)));
      groupPopover.style.setProperty('--subdock-x', `${clampedX}px`);
    } else {
      groupPopover.style.removeProperty('--subdock-x');
    }
  } else {
    groupPopover.style.removeProperty('--subdock-x');
  }
}

function openGroupPopover(groupId, { fromHover = false } = {}) {
  if (!groupPopover) return;
  const group = items.find(entry => entry.id === groupId && entry.type === 'group');
  if (!group) return;
  clearGroupHoverTimers();
  closeWindowPopover();
  closeFolderStack({ restoreHeight: false });
  launcher.close(false);
  groupPopoverState = { groupId, fromHover: Boolean(fromHover) };
  applyGroupPopoverMode(groupId);
  groupPopover.classList.add('is-preparing');
  groupPopover.hidden = false;
  renderGroupPopover();
  revealAfterDockResize(groupPopover, () => Boolean(groupPopoverState) && !groupPopover.hidden);
  requestAnimationFrame(() => { if (groupPopoverState?.groupId === groupId) applyGroupPopoverMode(groupId); });
}

function closeGroupPopover({ restoreHeight = true } = {}) {
  clearGroupHoverTimers();
  if (!groupPopover || groupPopover.hidden) return;
  floatingRevealSeq++;
  groupPopoverState = null;
  groupPopover.classList.remove('is-preparing', 'is-subdock');
  groupPopover.style.removeProperty('--subdock-x');
  groupPopover.hidden = true;
  groupPopoverGrid?.replaceChildren();
  if (restoreHeight && !isSettingsWindow && !launcher.isOpen() && !settingsPanel.classList.contains('is-open') && (!folderStackPanel || folderStackPanel.hidden)) {
    window.dockAPI?.setHeight?.(collapsedHeight());
  }
}

dockRow?.addEventListener('pointerover', (event) => {
  if (!settings.groupHoverOpen || isSettingsWindow || isTopBarWindow || contextMenuPending || draggingDockId) return;
  if (launcher.isOpen() || settingsPanel.classList.contains('is-open') || groupDialog?.open || addDialog?.open) return;
  const groupArt = event.target.closest?.('.dock-group-item[data-id]');
  if (!groupArt) return;
  clearTimeout(groupHoverCloseTimer);
  const gid = groupArt.dataset.id;
  if (groupPopoverState?.groupId === gid && !groupPopover?.hidden) return;
  clearTimeout(groupHoverOpenTimer);
  groupHoverOpenTimer = setTimeout(() => {
    if (!settings.groupHoverOpen || contextMenuPending || draggingDockId) return;
    if (groupArt.isConnected && groupArt.matches(':hover')) openGroupPopover(gid, { fromHover: true });
  }, 240);
});
dockRow?.addEventListener('pointerout', (event) => {
  const fromGroup = event.target.closest?.('.dock-group-item[data-id]');
  if (!fromGroup) return;
  const related = event.relatedTarget;
  if (related && (fromGroup.contains(related) || groupPopover?.contains(related))) return;
  clearTimeout(groupHoverOpenTimer);
  if (groupPopoverState?.fromHover && !groupPopover?.hidden) {
    clearTimeout(groupHoverCloseTimer);
    groupHoverCloseTimer = setTimeout(() => {
      if (groupPopoverState?.fromHover && !groupPopover?.matches(':hover') && !dockRow?.querySelector(`.dock-group-item[data-id="${CSS.escape(groupPopoverState.groupId)}"]:hover`)) {
        closeGroupPopover();
      }
    }, 300);
  }
});
groupPopover?.addEventListener('pointerenter', () => { clearTimeout(groupHoverCloseTimer); });
groupPopover?.addEventListener('pointerleave', (event) => {
  if (!groupPopoverState?.fromHover || groupPopover.hidden) return;
  const related = event.relatedTarget;
  const gid = groupPopoverState.groupId;
  const anchor = gid ? dockRow?.querySelector(`.dock-group-item[data-id="${CSS.escape(gid)}"]`) : null;
  if (related && anchor?.contains(related)) return;
  clearTimeout(groupHoverCloseTimer);
  groupHoverCloseTimer = setTimeout(() => {
    if (groupPopoverState?.fromHover && !groupPopover?.matches(':hover')) closeGroupPopover();
  }, 300);
});

async function launchGroupChild(groupId, childId, { forceNew = false } = {}) {
  const group = items.find(entry => entry.id === groupId && entry.type === 'group');
  const child = group?.children?.find(entry => entry.id === childId);
  if (!child?.target) return;
  if (!window.dockAPI?.openTarget) { showToast('请在桌面应用中打开快捷方式'); return; }
  if (!forceNew && settings.windowFocusOnClick && window.dockAPI?.windowAction) {
    const article = dockRow.querySelector(`.dock-item[data-id="${CSS.escape(groupId)}"]`);
    const winGroup = await resolveLiveItemWindows(child);
    if (winGroup?.windows?.length) {
      closeGroupPopover();
      await focusOrToggleWindows(winGroup.windows, { article, targetForFallback: child.target, launchArgs: child.launchArgs || '' });
      return;
    }
    if (await tryRevealHiddenApp(child, { article })) {
      closeGroupPopover();
      return;
    }
  }
  closeGroupPopover();
  try {
    const result = child.launchArgs
      ? await window.dockAPI.openTarget(child.target, child.launchArgs)
      : await window.dockAPI.openTarget(child.target);
    if (!result?.ok) showToast(result?.message || '暂时无法打开这个位置');
    else { pulseDockItem(groupId); recordRecent(child); setTimeout(() => void refreshOpenWindows(), 450); }
  } catch { showToast('暂时无法打开这个位置，请重试'); }
}

groupPopoverGrid?.addEventListener('click', (event) => {
  if (!groupPopoverState) return;
  const card = event.target.closest('.group-app-card[data-child-id]');
  if (!card) return;
  if (event.target.closest('.group-app-eject')) {
    ejectFromGroup(groupPopoverState.groupId, card.dataset.childId);
    return;
  }
  void launchGroupChild(groupPopoverState.groupId, card.dataset.childId, { forceNew: event.shiftKey });
});
groupPopoverGrid?.addEventListener('auxclick', (event) => {
  if (event.button !== 1 || !groupPopoverState) return;
  const card = event.target.closest('.group-app-card[data-child-id]');
  if (!card) return;
  event.preventDefault();
  void launchGroupChild(groupPopoverState.groupId, card.dataset.childId, { forceNew: true });
});
groupPopover?.addEventListener('dragenter', (event) => {
  if (draggingGroupChildId || ![...event.dataTransfer?.types || []].includes('Files')) return;
  event.preventDefault();
  applyDropVisual(resolveDropIntent(event.target));
});
groupPopover?.addEventListener('dragover', (event) => {
  if (draggingGroupChildId || ![...event.dataTransfer?.types || []].includes('Files')) return;
  event.preventDefault();
  const intent = resolveDropIntent(event.target);
  if (event.dataTransfer) event.dataTransfer.dropEffect = intent.dropEffect;
  applyDropVisual(intent);
});
groupPopover?.addEventListener('dragleave', (event) => {
  if (draggingGroupChildId) return;
  if (event.relatedTarget && groupPopover.contains(event.relatedTarget)) return;
  resetDropHint();
});
groupPopover?.addEventListener('drop', async (event) => {
  if (draggingGroupChildId) return;
  const hasFiles = [...event.dataTransfer?.types || []].includes('Files');
  const paths = hasFiles ? [...(event.dataTransfer?.files || [])].map((file) => window.dockAPI?.getPathForFile?.(file) || file.path || '').filter(Boolean) : [];
  if (!hasFiles) { resetDropHint(); return; }
  event.preventDefault();
  event.stopPropagation();
  await handleExternalFileDrop(event.target, paths);
});
document.querySelector('#groupPopoverModeToggle')?.addEventListener('click', () => {
  if (!groupPopoverState) return;
  settings.groupExpandMode = settings.groupExpandMode === 'subdock' ? 'grid' : 'subdock';
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
  applyGroupPopoverMode(groupPopoverState.groupId);
  showToast(settings.groupExpandMode === 'subdock' ? '已切换为子坞条 (Sub-Dock) 模式' : '已切换为网格弹窗模式');
});
document.querySelector('#groupPopoverCover')?.addEventListener('click', () => {
  if (!groupPopoverState) return;
  const group = items.find(entry => entry.id === groupPopoverState.groupId && entry.type === 'group');
  if (!group) return;
  closeGroupPopover({ restoreHeight: false });
  void iconEditor.open(group);
});
document.querySelector('#groupPopoverAdd')?.addEventListener('click', () => {
  if (!groupPopoverState) return;
  openAddDialog(groupPopoverState.groupId);
});
document.querySelector('#groupPopoverRename')?.addEventListener('click', () => {
  if (!groupPopoverState) return;
  openGroupDialog({ mode: 'rename', groupId: groupPopoverState.groupId });
});
document.querySelector('#groupPopoverUngroup')?.addEventListener('click', () => {
  if (!groupPopoverState) return;
  ungroupItem(groupPopoverState.groupId);
});
document.querySelector('#groupPopoverClose')?.addEventListener('click', () => closeGroupPopover());
document.addEventListener('pointerdown', (event) => {
  if (!groupPopover || groupPopover.hidden) return;
  if (event.target.closest('#groupPopover') || event.target.closest('.dock') || groupDialog?.open || addDialog?.open) return;
  closeGroupPopover();
});
document.querySelector('#addGroupButton')?.addEventListener('click', () => openGroupDialog({ mode: 'create' }));
groupForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = boundedString(groupNameInput.value, 24);
  if (!name) { groupError.textContent = '请输入分组名称'; return; }
  const members = [...groupDialogState.selected.values()];
  const coverIcon = groupDialogState.coverIcon || '';
  if (groupDialogState.mode === 'rename' && groupDialogState.groupId) {
    if (renameGroup(groupDialogState.groupId, name, members, coverIcon)) groupDialog.close();
    return;
  }
  if (createGroup(name, groupDialogState.initialItemId, members, coverIcon)) groupDialog.close();
});

async function openItem(id, { direct = false, forceNew = false } = {}) {
  const item = items.find((candidate) => candidate.id === id);
  if (!item || item.type === 'separator') return;
  if (item.type === 'group') {
    if (groupPopoverState?.groupId === item.id) closeGroupPopover();
    else openGroupPopover(item.id);
    return;
  }
  if (!item.target) { openSettings(); showToast(`请先为“${item.name}”设置打开位置`); return; }
  if (!window.dockAPI?.openTarget) { showToast('请在 Electron 应用中打开快捷方式'); return; }
  if (!forceNew && settings.windowFocusOnClick && window.dockAPI?.windowAction) {
    const article = dockRow.querySelector(`.dock-item[data-id="${CSS.escape(item.id)}"]`);
    const winGroup = await resolveLiveItemWindows(item);
    if (winGroup?.windows?.length) {
      closeFolderStack();
      await focusOrToggleWindows(winGroup.windows, { article, targetForFallback: item.target, launchArgs: item.launchArgs || '' });
      return;
    }
    if (await tryRevealHiddenApp(item, { article })) {
      closeFolderStack();
      closeGroupPopover();
      return;
    }
  }
  if (!direct && window.dockAPI?.listFolder && isStackCandidate(item.target)) {
    closeWindowPopover();
    if (folderStackState?.itemId === item.id) { closeFolderStack(); return; }
    try {
      const listing = await window.dockAPI.listFolder(item.target, { sort: 'recent' });
      if (listing?.ok) { openFolderStack(item, listing); return; }
    } catch {}
  }
  closeWindowPopover();
  closeFolderStack();
  closeGroupPopover();
  if (item.target === 'lume:media-disc') {
    pulseDockItem(item.id);
    if (window.dockAPI?.controlMedia) {
      void window.dockAPI.controlMedia('play-pause');
    } else {
      showToast('迷你唱片媒体控制仅在 Windows 桌面环境下可用');
    }
    return;
  }
  if (item.target === 'ms-clock:') {
    pulseDockItem(item.id);
    void window.dockAPI?.openTarget?.('ms-settings:dateandtime');
    return;
  }
  if (item.target.startsWith('lume-action:')) {
    const act = item.target.slice('lume-action:'.length);
    pulseDockItem(item.id);
    if (act === 'toggle-theme') {
      void toggleSystemAndDockTheme();
      return;
    }
    if (act === 'keep-awake') {
      void toggleKeepAwakeMode();
      return;
    }
    if (act === 'color-picker') {
      void openScreenColorPicker();
      return;
    }
    if (act === 'pomodoro') {
      void openFocusHubFlyout('pomo');
      return;
    }
    if (act === 'notes') {
      void openFocusHubFlyout('notes');
      return;
    }
    if (act === 'sleep' || act === 'shutdown' || act === 'restart' || act === 'sign-out' || act === 'lock') {
      await executePowerAction(act, item.name);
      return;
    }
    if (!window.dockAPI?.runSystemAction) {
      showToast('该系统快捷指令仅在 Windows 客户端可用');
      return;
    }
    try {
      const res = await window.dockAPI.runSystemAction(act);
      if (res?.message) showToast(res.message);
      else if (!res?.ok) showToast(`无法执行「${item.name}」`);
    } catch { showToast(`无法执行「${item.name}」`); }
    return;
  }
  try {
    const result = item.launchArgs
      ? await window.dockAPI.openTarget(item.target, item.launchArgs)
      : await window.dockAPI.openTarget(item.target);
    if (!result.ok) showToast(result.message || '暂时无法打开这个位置');
    else { pulseDockItem(item.id); recordRecent(item); setTimeout(() => void refreshOpenWindows(), 450); }
  } catch { showToast('暂时无法打开这个位置，请重试'); }
}

function openSettings() {
  closeWindowPopover({ notify: false });
  closeFolderStack({ restoreHeight: false });
  closeGroupPopover({ restoreHeight: false });
  if (!isSettingsWindow && window.dockAPI?.openSettings) {
    launcher.close(false);
    window.dockAPI.setHeight(collapsedHeight());
    return window.dockAPI.openSettings();
  }
  try { launcher.close(false); } catch {}
  settingsPanel.inert = false;
  if (!isSettingsWindow) window.dockAPI?.setHeight?.(600);
  settingsPanel.classList.add('is-open');
  settingsPanel.setAttribute('aria-hidden', 'false');
  try { syncRunningTimer(); } catch {}
  try { renderProfileBar(); renderManageList(); } catch (error) {
    try { window.dockAPI?.reportRuntimeError?.('settings:renderManageList', error?.message || String(error)); } catch {}
  }
  void loadIntegrationStatus();
  void loadPrivilegeStatus();
  void loadTaskbarStatus();
  void checkLegacyMigration();
  void loadDisplays();
}

function closeSettings() {
  flushPendingPreferences();
  if (isSettingsWindow) return window.dockAPI?.closeSettings?.();
  settingsPanel.inert = true;
  settingsPanel.classList.remove('is-open');
  settingsPanel.setAttribute('aria-hidden', 'true');
  window.dockAPI?.setHeight?.(collapsedHeight());
  syncRunningTimer();
}

let activeGlassConfirmResolve = null;
async function lumeConfirm({ title = '', message = '', confirmText = '', cancelText = '', danger = false } = {}) {
  const isEn = activeLocale() === 'en-US';
  const dlg = document.querySelector('#glassConfirmDialog');
  if (!dlg || typeof dlg.showModal !== 'function') {
    return false;
  }
  if (activeGlassConfirmResolve) {
    const prev = activeGlassConfirmResolve;
    activeGlassConfirmResolve = null;
    try { if (dlg.open) dlg.close('cancel'); } catch {}
    prev(false);
  }
  const titleEl = document.querySelector('#glassConfirmTitle');
  const msgEl = document.querySelector('#glassConfirmMessage');
  const okBtn = document.querySelector('#glassConfirmOkBtn');
  const cancelBtn = document.querySelector('#glassConfirmCancelBtn');
  const closeBtn = document.querySelector('#glassConfirmCloseBtn');
  if (titleEl) titleEl.textContent = title || (isEn ? 'Confirm Action' : '确认操作');
  if (msgEl) msgEl.textContent = String(message || '');
  if (okBtn) {
    okBtn.textContent = confirmText || (isEn ? 'Confirm' : '确认');
    okBtn.classList.toggle('is-danger', Boolean(danger));
  }
  if (cancelBtn) cancelBtn.textContent = cancelText || (isEn ? 'Cancel' : '取消');

  const needDockExpand = !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !launcherOpenState;
  if (needDockExpand) {
    await window.dockAPI?.setPopoverOpen?.(true).catch(() => {});
  } else if (isTopBarWindow) {
    await window.dockAPI?.setTopBarHeight?.(280).catch(() => {});
  }

  return new Promise(resolve => {
    activeGlassConfirmResolve = resolve;
    const finish = (confirmed) => {
      if (activeGlassConfirmResolve !== resolve) return;
      activeGlassConfirmResolve = null;
      okBtn?.removeEventListener('click', onOk);
      cancelBtn?.removeEventListener('click', onCancel);
      closeBtn?.removeEventListener('click', onCancel);
      dlg.removeEventListener('cancel', onDialogCancel);
      dlg.removeEventListener('click', onBackdropClick);
      try { if (dlg.open) dlg.close(confirmed ? 'ok' : 'cancel'); } catch {}
      if (needDockExpand && !launcherOpenState && !hasOpenStatusFlyout()) {
        void window.dockAPI?.setPopoverOpen?.(false);
      } else if (isTopBarWindow && !hasOpenStatusFlyout()) {
        void window.dockAPI?.setTopBarHeight?.(0);
      }
      scheduleReportHitRects();
      resolve(Boolean(confirmed));
    };
    const onOk = () => finish(true);
    const onCancel = () => finish(false);
    const onDialogCancel = (ev) => { ev.preventDefault(); finish(false); };
    const onBackdropClick = (ev) => { if (ev.target === dlg) finish(false); };
    okBtn?.addEventListener('click', onOk);
    cancelBtn?.addEventListener('click', onCancel);
    closeBtn?.addEventListener('click', onCancel);
    dlg.addEventListener('cancel', onDialogCancel);
    dlg.addEventListener('click', onBackdropClick);
    try {
      dlg.showModal();
      (danger ? cancelBtn : okBtn)?.focus?.();
      scheduleReportHitRects();
    } catch {
      finish(false);
    }
  });
}
window.lumeConfirm = lumeConfirm;

function showToast(message, options = null) {
  const text = String(message || '');
  const hasAction = Boolean(options && options.actionLabel && typeof options.onAction === 'function');
  clearTimeout(showToast.timer);
  toast.replaceChildren();
  toast.classList.toggle('has-action', hasAction);
  if (hasAction) {
    const msgSpan = document.createElement('span');
    msgSpan.className = 'toast-msg';
    msgSpan.textContent = text;
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action';
    actionBtn.textContent = String(options.actionLabel);
    actionBtn.addEventListener('click', () => {
      clearTimeout(showToast.timer);
      toast.classList.remove('show', 'has-action');
      scheduleReportHitRects();
      try { options.onAction(); } catch {}
    });
    toast.append(msgSpan, actionBtn);
  } else {
    toast.textContent = text;
  }
  toast.classList.add('show');
  if (hasAction) scheduleReportHitRects();
  const durationMs = Number.isFinite(Number(options?.durationMs))
    ? Math.max(1200, Number(options.durationMs))
    : (hasAction ? 5200 : (text.length > 26 ? 3800 : 2200));
  showToast.timer = setTimeout(() => {
    toast.classList.remove('show', 'has-action');
    if (hasAction) scheduleReportHitRects();
  }, durationMs);
}

function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[char])); }

document.querySelector('#closeSettings').addEventListener('click', closeSettings);
if (!isMirrorDock) {
  window.dockAPI?.onTrayOpenSettings?.(() => openSettings());
  window.dockAPI?.onTrayAutoHide?.((enabled) => {
    settings.autoHide = enabled;
    const toggle = document.querySelector('#autoHideToggle');
    if (toggle) toggle.checked = enabled;
    if (isSettingsWindow) {
      savedSettings.autoHide = enabled;
    } else {
      persistPreferences();
    }
  });
  window.dockAPI?.onTrayDodgeWindow?.((enabled) => {
    settings.dodgeWindow = enabled;
    syncPreferenceControls();
    if (isSettingsWindow) savedSettings.dodgeWindow = enabled;
    else persistPreferences();
  });
  window.dockAPI?.onTrayHideTaskbar?.((enabled) => {
    const nextMode = enabled ? (settings.taskbarMode === 'full-hide' ? 'full-hide' : 'auto-hide') : 'off';
    settings.taskbarMode = nextMode;
    settings.hideTaskbar = nextMode !== 'off';
    syncPreferenceControls();
    if (isSettingsWindow) { savedSettings.taskbarMode = nextMode; savedSettings.hideTaskbar = settings.hideTaskbar; }
    else persistPreferences();
  });
  window.dockAPI?.onTrayTaskbarMode?.((mode) => {
    const nextMode = ['off', 'auto-hide', 'full-hide'].includes(mode) ? mode : 'off';
    settings.taskbarMode = nextMode;
    settings.hideTaskbar = nextMode !== 'off';
    syncPreferenceControls();
    if (isSettingsWindow) { savedSettings.taskbarMode = nextMode; savedSettings.hideTaskbar = settings.hideTaskbar; }
    else persistPreferences();
  });
  window.dockAPI?.onTrayDockPosition?.((position) => {
    if (!['bottom', 'left', 'right'].includes(position)) return;
    settings.dockPosition = position;
    applyDockPreferences();
    syncPreferenceControls();
    persistPreferences();
    dockMotion.reset();
    dockMotion.refresh();
  });
  window.dockAPI?.onTrayDisplayMode?.((mode) => {
    settings.displayMode = normalizeSettings({ ...settings, displayMode: mode }).displayMode;
    syncPreferenceControls();
    persistPreferences();
  });
}
let addDialogWebMode = false;
let addDialogEditItemId = null;
function openAddDialog(targetGroupId = null, { webMode = false } = {}) {
  addDialogGroupId = typeof targetGroupId === 'string' && targetGroupId ? targetGroupId : null;
  addDialogWebMode = Boolean(webMode);
  addDialogEditItemId = null;
  const form = document.querySelector('#addForm');
  form.reset();
  document.querySelector('#addError').textContent = '';
  const heading = document.querySelector('#addDialog h2');
  const submitBtn = document.querySelector('#addDialog button[type="submit"]');
  const presetBar = document.querySelector('#webPresetBar');
  const pickerRow = document.querySelector('#addDialog .target-picker');
  const argsField = document.querySelector('#addArgsField');
  const grp = addDialogGroupId ? items.find(entry => entry.id === addDialogGroupId && entry.type === 'group') : null;
  if (heading) heading.textContent = grp ? `添加到分组“${grp.name}”` : (addDialogWebMode ? '固定网页到程序坞' : '添加一个入口');
  if (submitBtn) submitBtn.textContent = grp ? '添加到分组' : (addDialogWebMode ? '固定网页' : '添加到程序坞');
  if (presetBar) presetBar.hidden = !addDialogWebMode;
  if (pickerRow) pickerRow.hidden = addDialogWebMode;
  if (argsField) argsField.hidden = addDialogWebMode;
  if (form?.elements?.name) form.elements.name.placeholder = addDialogWebMode ? '例如：GitHub / 哔哩哔哩' : '例如：工作文件夹';
  if (form?.elements?.target) form.elements.target.placeholder = addDialogWebMode ? '例如：https://github.com 或直接输入域名' : '文件夹路径或 https:// 链接';
  if (form?.elements?.launchArgs) form.elements.launchArgs.value = '';
  addDialog.showModal();
}
function openEditAppDialog(item) {
  if (!item || item.type === 'separator' || item.type === 'group') return;
  addDialogGroupId = null;
  addDialogWebMode = false;
  addDialogEditItemId = item.id;
  const form = document.querySelector('#addForm');
  form.reset();
  document.querySelector('#addError').textContent = '';
  const heading = document.querySelector('#addDialog h2');
  const submitBtn = document.querySelector('#addDialog button[type="submit"]');
  const presetBar = document.querySelector('#webPresetBar');
  const pickerRow = document.querySelector('#addDialog .target-picker');
  const argsField = document.querySelector('#addArgsField');
  if (heading) heading.textContent = `编辑「${item.name}」与启动参数`;
  if (submitBtn) submitBtn.textContent = '保存修改';
  if (presetBar) presetBar.hidden = true;
  if (pickerRow) pickerRow.hidden = false;
  if (argsField) argsField.hidden = false;
  if (form?.elements?.name) form.elements.name.value = item.name || '';
  if (form?.elements?.target) form.elements.target.value = item.target || '';
  if (form?.elements?.launchArgs) form.elements.launchArgs.value = item.launchArgs || '';
  if (form?.elements?.glyph) form.elements.glyph.value = item.glyph || '';
  if (form?.elements?.color) form.elements.color.value = allowedColors.has(item.color) ? item.color : 'blue';
  addDialog.showModal();
}
document.querySelector('#addButton').addEventListener('click', () => openAddDialog(null));
document.querySelector('#addWebShortcutBtn')?.addEventListener('click', () => openAddDialog(null, { webMode: true }));
document.querySelector('#webPresetBar')?.addEventListener('click', event => {
  const chip = event.target.closest('.web-preset-chip');
  if (!chip) return;
  const form = document.querySelector('#addForm');
  if (form?.elements?.name) form.elements.name.value = chip.dataset.webName || '';
  if (form?.elements?.target) form.elements.target.value = chip.dataset.webUrl || '';
});
addDialog?.addEventListener('close', () => { addDialogGroupId = null; addDialogWebMode = false; addDialogEditItemId = null; });
function targetKey(target) {
  const text = String(target).trim();
  return /^(?:[a-z]:[\\/]|\\\\)/i.test(text) ? text.replaceAll('/', '\\').toLowerCase() : text;
}

async function scanDesktop({ automatic = false } = {}) {
  if (desktopScanPending) return desktopScanPending;
  if (!window.dockAPI?.scanDesktop) {
    if (!automatic) showToast('请在程序坞应用中扫描桌面');
    return;
  }
  const button = document.querySelector('#importButton');
  button.disabled = true;
  button.textContent = '正在扫描…';
  desktopScanPending = (async () => {
    try {
      const result = await window.dockAPI.scanDesktop();
      const existing = new Set([...libraryItems, ...items].flatMap((item) => [targetKey(item.target), ...(item.collectedFrom ? [targetKey(item.collectedFrom)] : [])]));
      const freshItems = [];
      for (const item of result.items || []) {
        const key = targetKey(item.target);
        if (!safeTarget(item.target) || existing.has(key)) continue;
        existing.add(key);
        freshItems.push({ ...item, id: `desktop-${Date.now()}-${Math.random().toString(16).slice(2)}` });
      }
      if (freshItems.length) {
        const previous = libraryItems;
        libraryItems = normalizeItems([...libraryItems, ...freshItems], [], false, 2000);
        if (!writeSharedState([[LIBRARY_KEY, JSON.stringify(libraryItems)]])) { libraryItems = previous; return; }
        if (launcher.isOpen()) launcher.render();
        showToast(`已收录 ${freshItems.length} 个桌面入口到全部应用${result.warnings?.length ? '，部分桌面未能读取' : ''}`);
      } else if (result.error || result.warnings?.length) {
        showToast('部分桌面无法读取，可重新扫描或手动添加');
      } else if (!automatic) {
        showToast('桌面入口已收录到全部应用，点击星号可固定到程序坞');
      }
    } catch (error) {
      try { window.dockAPI?.reportRuntimeError?.('scan-desktop', error?.message || String(error)); } catch {}
      showToast('桌面扫描失败，可稍后重新扫描或手动添加');
    } finally {
      desktopScanPending = null;
      button.disabled = false;
      button.textContent = '重新扫描桌面';
    }
  })();
  return desktopScanPending;
}

document.querySelector('#importButton').addEventListener('click', () => void scanDesktop());

async function pickTarget(kind) {
  const errorCopy = document.querySelector('#addError');
  errorCopy.textContent = '';
  if (!window.dockAPI?.pickTarget) { errorCopy.textContent = '请在程序坞应用中选择文件，也可直接输入路径'; return; }
  const buttons = document.querySelectorAll('.target-picker button');
  buttons.forEach((button) => { button.disabled = true; });
  try {
    const result = await window.dockAPI.pickTarget(kind);
    if (result.error) { errorCopy.textContent = '无法选择文件，请直接输入路径'; return; }
    if (result.canceled) return;
    const form = document.querySelector('#addForm');
    form.elements.target.value = result.target;
    if (!form.elements.name.value.trim()) form.elements.name.value = result.name.slice(0, 20);
  } catch {
    errorCopy.textContent = '无法选择文件，请直接输入路径';
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}
document.querySelector('#pickFileButton').addEventListener('click', () => void pickTarget('file'));
document.querySelector('#pickFolderButton').addEventListener('click', () => void pickTarget('folder'));
document.querySelector('#quitButton').addEventListener('click', () => window.dockAPI?.quit?.());

document.querySelector('#addForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  let rawTarget = String(data.get('target') || '').trim();
  if (/^(?:javascript|data|vbscript):/i.test(rawTarget)) {
    document.querySelector('#addError').textContent = '不支持此类脚本或数据链接';
    return;
  }
  if (addDialogWebMode && rawTarget && !/^https?:\/\//i.test(rawTarget) && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[:/?#].*)?$/i.test(rawTarget)) {
    rawTarget = `https://${rawTarget}`;
  }
  const target = safeTarget(rawTarget);
  let name = boundedString(String(data.get('name') || ''), 40);
  if (!name && /^https?:\/\//i.test(target)) {
    try { name = new URL(target).hostname.replace(/^www\./i, '').slice(0, 20); } catch {}
  }
  const launchArgs = sanitizeLaunchArgs(String(data.get('launchArgs') || ''));
  if (!name || !target) return;
  if (addDialogEditItemId) {
    const existing = items.find(entry => entry.id === addDialogEditItemId);
    if (!existing) { addDialog.close(); return; }
    if (targetKey(target) !== targetKey(existing.target || '') && hasPinnedTarget(target)) {
      document.querySelector('#addError').textContent = '这个入口已在程序坞中';
      return;
    }
    const updated = {
      ...existing,
      name,
      target,
      glyph: boundedString(String(data.get('glyph') || existing.glyph || name.slice(0, 1)), 4),
      color: allowedColors.has(String(data.get('color') || '')) ? String(data.get('color')) : (existing.color || 'blue'),
    };
    if (launchArgs) updated.launchArgs = launchArgs;
    else delete updated.launchArgs;
    const nextItems = items.map(entry => entry.id === addDialogEditItemId ? updated : entry);
    if (!commitItems(nextItems)) return;
    addDialogEditItemId = null;
    renderDock(); renderManageList(); addDialog.close();
    showToast(`已更新 ${name}${launchArgs ? '（已保存启动参数）' : ''}`);
    if (launcher.isOpen()) launcher.render({ preserveScroll: true });
    return;
  }
  if (hasPinnedTarget(target)) {
    document.querySelector('#addError').textContent = '这个入口已在程序坞中';
    return;
  }
  const nextDismissed = new Set(dismissedTargets);
  nextDismissed.delete(targetKey(target));
  const added = {
    id: `custom-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name,
    target,
    glyph: String(data.get('glyph') || name.slice(0, 1)).trim(),
    color: String(data.get('color') || 'amber'),
    pinned: true,
    ...(launchArgs ? { launchArgs } : {}),
  };
  const maybeFetchFavicon = (itemObj) => {
    if (!/^https?:\/\//i.test(itemObj.target || '') || !window.dockAPI?.fetchWebsiteFavicon) return;
    void window.dockAPI.fetchWebsiteFavicon(itemObj.target).then(res => {
      if (res?.ok && typeof res.dataUrl === 'string' && res.dataUrl.startsWith('data:image/png;base64,')) {
        try {
          customIconStore.set(itemObj, res.dataUrl);
          renderDock();
          if (settingsPanel.classList.contains('is-open')) renderManageList();
        } catch {}
      }
    }).catch(() => {});
  };
  if (addDialogGroupId) {
    const grp = items.find(entry => entry.id === addDialogGroupId && entry.type === 'group');
    if (grp) {
      if ((grp.children || []).length >= 32) {
        document.querySelector('#addError').textContent = '该分组最多容纳 32 个应用';
        return;
      }
      const nextItems = items.map(entry => entry.id === addDialogGroupId ? { ...entry, children: [...(entry.children || []), added] } : entry);
      if (!commitItems(nextItems, nextDismissed)) return;
      renderDock(); renderManageList();
      if (groupPopoverState?.groupId === addDialogGroupId) renderGroupPopover();
      addDialogGroupId = null;
      addDialog.close();
      showToast(`已添加 ${name} 到分组“${grp.name}”`);
      maybeFetchFavicon(added);
      if (launcher.isOpen()) launcher.render();
      return;
    }
  }
  if (!commitItems([...items, added], nextDismissed)) return;
  renderDock(); renderManageList(); addDialog.close(); showToast(`已添加 ${name}`);
  maybeFetchFavicon(added);
  if (launcher.isOpen()) launcher.render();
});

['autoHide', 'launch', 'magnify', 'systemInfo'].forEach((key) => {
  const toggle = document.querySelector(`#${key}Toggle`);
  toggle.checked = Boolean(settings[key]);
  toggle.addEventListener('change', async () => {
    if (key === 'launch') {
      const desired = toggle.checked;
      const desiredElevated = desired && Boolean(settings.launchElevated);
      if (window.dockAPI?.configureLoginItem) {
        toggle.disabled = true;
        if (launchElevatedToggle) launchElevatedToggle.disabled = true;
        try {
          const res = await window.dockAPI.configureLoginItem(desired, desiredElevated, true);
          if (res?.ok) {
            settings.launch = Boolean(res.enabled);
            settings.launchElevated = Boolean(res.enabled && res.elevated);
            toggle.checked = settings.launch;
            if (launchElevatedToggle) launchElevatedToggle.checked = settings.launchElevated;
            persistPreferences();
            if (res.message) showToast(res.message);
          } else {
            settings.launch = Boolean(res?.enabled);
            settings.launchElevated = Boolean(res?.enabled && res?.elevated);
            toggle.checked = settings.launch;
            if (launchElevatedToggle) launchElevatedToggle.checked = settings.launchElevated;
            persistPreferences();
            if (res?.message) showToast(res.message);
          }
        } catch {
          toggle.checked = Boolean(settings.launch);
          showToast('更新开机自启设置失败，请重试');
        } finally {
          toggle.disabled = false;
          if (launchElevatedToggle) launchElevatedToggle.disabled = !privilegeRuntimeSupported;
        }
      } else {
        settings.launch = desired;
        if (!desired) settings.launchElevated = false;
        if (launchElevatedToggle) launchElevatedToggle.checked = Boolean(settings.launchElevated);
        persistPreferences();
        await window.dockAPI?.setLoginItem?.(desired);
      }
      return;
    }
    settings[key] = toggle.checked;
    persistPreferences();
    if (key === 'autoHide') await window.dockAPI?.setAutoHide?.(toggle.checked);
    if (key === 'magnify') {
      const isWave = settings.hoverEffect === 'magnify' || settings.hoverEffect === 'magnify-bounce';
      settings.hoverEffect = toggle.checked ? (isWave ? settings.hoverEffect : 'magnify') : (isWave ? 'none' : settings.hoverEffect);
      applyDockPreferences();
      syncPreferenceControls();
      persistPreferences();
      dockMotion.reset();
    }
    if (key === 'systemInfo') {
      document.querySelector('.dock-shell').classList.toggle('system-info-disabled', !toggle.checked);
      syncSystemInfoTimers();
      scheduleReportHitRects();
    }
  });
});

const launchElevatedToggle = document.querySelector('#launchElevatedToggle');
const launchElevatedHint = document.querySelector('#launchElevatedHint');
const privilegeStatusBadge = document.querySelector('#privilegeStatusBadge');
const privilegeStatusHint = document.querySelector('#privilegeStatusHint');
const relaunchElevatedBtn = document.querySelector('#relaunchElevatedBtn');
let privilegeRuntimeSupported = false;

function renderPrivilegeUi(status) {
  const supported = Boolean(status?.supported);
  const isElevated = Boolean(status?.isElevated);
  privilegeRuntimeSupported = supported;
  if (privilegeStatusBadge) {
    privilegeStatusBadge.textContent = isElevated ? '管理员运行中' : '普通权限';
    privilegeStatusBadge.classList.toggle('is-elevated', isElevated);
  }
  if (privilegeStatusHint) {
    if (!supported) {
      privilegeStatusHint.textContent = '管理员权限重启与高权限静默自启仅在 Windows 正式版可用';
    } else if (isElevated) {
      privilegeStatusHint.textContent = '当前已以管理员权限运行，可直接聚焦、最小化并关闭所有高权限游戏与系统窗口（提示：受 Windows 限制，管理员窗口不接收普通资源管理器拖入文件）';
    } else {
      privilegeStatusHint.textContent = '普通权限下已优先通过系统任务栏代理唤醒高权限窗口；若仍无法切出或关闭高权限游戏或系统工具，可点击右侧一键以管理员身份重启';
    }
  }
  if (relaunchElevatedBtn) {
    relaunchElevatedBtn.hidden = !supported || isElevated;
    relaunchElevatedBtn.disabled = !supported || isElevated;
  }
  if (launchElevatedToggle) {
    launchElevatedToggle.disabled = !supported;
    if (supported && typeof status?.autostartElevated === 'boolean') {
      settings.launchElevated = Boolean(status.autostartElevated);
      if (status.autostartElevated && status.autostartEnabled) {
        settings.launch = true;
        const launchToggleEl = document.querySelector('#launchToggle');
        if (launchToggleEl) launchToggleEl.checked = true;
      }
    }
    launchElevatedToggle.checked = Boolean(settings.launchElevated);
  }
  if (launchElevatedHint && !supported) {
    launchElevatedHint.textContent = '写入系统高权限计划任务仅在 Windows 正式版中可用';
  }
}

async function loadPrivilegeStatus() {
  if (!window.dockAPI?.getPrivilegeStatus) {
    renderPrivilegeUi({ supported: false, isElevated: false });
    return;
  }
  try {
    const status = await window.dockAPI.getPrivilegeStatus();
    renderPrivilegeUi(status);
  } catch {
    renderPrivilegeUi({ supported: false, isElevated: false });
  }
}

launchElevatedToggle?.addEventListener('change', async () => {
  const desired = launchElevatedToggle.checked;
  const launchToggleEl = document.querySelector('#launchToggle');
  const targetEnabled = desired ? true : Boolean(settings.launch);
  if (!window.dockAPI?.configureLoginItem) {
    launchElevatedToggle.checked = false;
    showToast('高权限静默自启仅在 Windows 正式版中可用');
    return;
  }
  launchElevatedToggle.disabled = true;
  if (launchToggleEl) launchToggleEl.disabled = true;
  try {
    const res = await window.dockAPI.configureLoginItem(targetEnabled, desired, true);
    settings.launch = Boolean(res?.enabled);
    settings.launchElevated = Boolean(res?.enabled && res?.elevated);
    launchElevatedToggle.checked = settings.launchElevated;
    if (launchToggleEl) launchToggleEl.checked = settings.launch;
    persistPreferences();
    if (res?.message) showToast(res.message);
    else showToast(settings.launchElevated ? '已开启管理员权限静默开机自启' : '已切换为普通权限开机自启');
  } catch {
    launchElevatedToggle.checked = Boolean(settings.launchElevated);
    showToast('更新高权限开机自启失败，请重试');
  } finally {
    launchElevatedToggle.disabled = !privilegeRuntimeSupported;
    if (launchToggleEl) launchToggleEl.disabled = false;
  }
});

relaunchElevatedBtn?.addEventListener('click', async () => {
  if (!window.dockAPI?.relaunchElevated) {
    showToast('管理员权限重启仅在 Windows 正式版中可用');
    return;
  }
  relaunchElevatedBtn.disabled = true;
  const oldLabel = relaunchElevatedBtn.textContent;
  relaunchElevatedBtn.textContent = '等待授权…';
  try {
    const res = await window.dockAPI.relaunchElevated(true);
    if (res?.ok) {
      showToast(res.message || '正在以管理员权限重启 Lume Dock…');
    } else {
      relaunchElevatedBtn.disabled = false;
      relaunchElevatedBtn.textContent = oldLabel;
      showToast(res?.message || '已取消管理员权限重启');
    }
  } catch {
    relaunchElevatedBtn.disabled = false;
    relaunchElevatedBtn.textContent = oldLabel;
    showToast('管理员权限重启失败，请重试');
  }
});

lyricsToggle.checked = Boolean(settings.lyricsBar);
lyricsConfig.hidden = !settings.lyricsBar;
lyricsToggle.addEventListener('change', () => {
  settings.lyricsBar = lyricsToggle.checked;
  lyricsConfig.hidden = !settings.lyricsBar;
  persistPreferences();
  renderLyrics({ reset: true });
  if (settings.lyricsBar && !lyricsLines().length) {
    openLyricsDialog();
    showToast('请先添加歌词内容');
  }
});

const recycleBinToggle = document.querySelector('#recycleBinToggle');
recycleBinToggle.checked = settings.showRecycleBin;
recycleBinToggle.addEventListener('change', () => {
  settings.showRecycleBin = recycleBinToggle.checked;
  persistPreferences();
  renderDock();
});

document.body.classList.toggle('no-magnify', !settings.magnify);
document.querySelector('.dock-shell').classList.toggle('system-info-disabled', !settings.systemInfo);
renderLyrics({ reset: true });
if (!isSettingsWindow) void window.dockAPI?.setAutoHide?.(Boolean(settings.autoHide));
async function hydrateDefaultTargets() {
  if (!window.dockAPI?.getDefaultTargets) return;
  const targetMap = await window.dockAPI.getDefaultTargets();
  let changed = false;
  items = items.map((item) => {
    const target = targetMap?.[item.id];
    if (!item.target && target) {
      changed = true;
      return { ...item, target };
    }
    return item;
  });
  if (changed) save();
  renderDock();
}

// v0.25.2: Hide/restore entries in All Apps, quick import of desktop shortcuts, dismiss floating overlays
function launcherEntryKeys(item) {
  if (!item?.target) return [];
  return [...new Set([targetKey(item.target), ...(Array.isArray(item.aliases) ? item.aliases.map(targetKey) : [])].filter(Boolean))];
}

function hideLauncherEntry(item) {
  const keys = launcherEntryKeys(item);
  if (!keys.length) return false;
  const keySet = new Set(keys);
  const nextHidden = new Set(hiddenTargets);
  for (const key of keys) nextHidden.add(key);
  const hasPinned = flattenPinnedApps(items).some(entry => entry.target && keySet.has(targetKey(entry.target)));
  let nextItems = items;
  if (hasPinned) {
    nextItems = items
      .filter(entry => entry.type === 'separator' || entry.type === 'group' || !keySet.has(targetKey(entry.target)))
      .map(entry => entry.type === 'group' ? { ...entry, children: (entry.children || []).filter(child => !keySet.has(targetKey(child.target))) } : entry);
  }
  if (!commitItems(nextItems, dismissedTargets, nextHidden)) return false;
  renderDock();
  if (groupPopoverState) renderGroupPopover();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  showToast(`已从列表移除 ${item.name}，可在“已隐藏”中恢复`);
  return true;
}

function restoreLauncherEntry(item) {
  const keys = launcherEntryKeys(item);
  if (!keys.length) return false;
  const nextHidden = new Set(hiddenTargets);
  let changed = false;
  for (const key of keys) if (nextHidden.delete(key)) changed = true;
  if (!changed) return true;
  if (!commitItems(items, dismissedTargets, nextHidden)) return false;
  showToast(`已恢复 ${item.name}`);
  return true;
}

function desktopImportPinnedKeys() {
  return new Set(flattenPinnedApps(items).map(entry => entry.target ? targetKey(entry.target) : '').filter(Boolean));
}

function syncDesktopImportControls() {
  const state = desktopImportState;
  if (desktopImportCount) desktopImportCount.textContent = `已选 ${state.selected.size} 个`;
  if (desktopImportSubmit) desktopImportSubmit.disabled = state.loading || state.selected.size === 0;
  if (desktopImportSelectNone) desktopImportSelectNone.disabled = state.loading || state.selected.size === 0;
  if (desktopImportSelectAll) {
    const pinnedKeys = desktopImportPinnedKeys();
    const selectable = state.items.some(entry => !pinnedKeys.has(entry.key));
    desktopImportSelectAll.disabled = state.loading || !selectable;
  }
}

let desktopImportIconGen = 0;

async function hydrateDesktopImportIcons(gen, entries) {
  if (powerPaused || !window.dockAPI?.getIcon || !desktopImportList || !desktopImportDialog?.open) return;
  const pending = entries.filter(entry => entry.target && !window.dockIcons.preferred(entry) && !dockIconCache.has(entry.key));
  if (!pending.length) return;
  let cursor = 0;
  const worker = async () => {
    while (cursor < pending.length) {
      if (gen !== desktopImportIconGen || powerPaused || !desktopImportDialog?.open) return;
      const entry = pending[cursor++];
      try {
        const icon = await window.dockAPI.getIcon(entry.target);
        if (gen !== desktopImportIconGen || powerPaused || !icon) continue;
        rememberDockIcon(entry.target, icon);
        const row = [...desktopImportList.querySelectorAll('.import-item')].find(el => el.dataset.key === entry.key);
        const img = row?.querySelector('.import-item-art img');
        if (img && img.isConnected) img.src = icon;
      } catch {}
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, pending.length) }, worker));
}

function renderDesktopImportList() {
  if (!desktopImportList) return;
  const state = desktopImportState;
  const query = (desktopImportSearch?.value || '').trim().toLowerCase();
  const list = state.items.filter(entry => !query || entry.name.toLowerCase().includes(query) || entry.target.toLowerCase().includes(query));
  const pinnedKeys = desktopImportPinnedKeys();
  if (desktopImportEmpty) {
    desktopImportEmpty.hidden = state.loading || list.length > 0;
    desktopImportEmpty.textContent = state.failed ? '读取桌面快捷方式失败，请稍后重试' : state.items.length ? '没有匹配的快捷方式' : '桌面上没有可导入的快捷方式';
  }
  desktopImportList.innerHTML = state.loading ? '' : list.map((entry) => {
    const isPinned = pinnedKeys.has(entry.key);
    const checked = !isPinned && state.selected.has(entry.key);
    const icon = window.dockIcons.preferred(entry) || dockIconCache.get(entry.key) || window.dockIcons.fallback(entry);
    const tag = isPinned ? '已固定' : hiddenTargets.has(entry.key) ? '已隐藏' : '桌面快捷方式';
    return `<label class="import-item${isPinned ? ' is-disabled' : ''}${checked ? ' is-selected' : ''}" data-key="${escapeHtml(entry.key)}"><input type="checkbox" ${checked ? 'checked' : ''} ${isPinned ? 'disabled' : ''} /><span class="import-item-art"><img src="${escapeHtml(icon)}" alt="" draggable="false" /></span><span class="import-item-name" title="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</span><span class="import-item-tag${isPinned ? ' is-pinned' : ''}">${tag}</span></label>`;
  }).join('');
  syncDesktopImportControls();
  const gen = ++desktopImportIconGen;
  if (!state.loading && list.length) void hydrateDesktopImportIcons(gen, list);
}

async function openDesktopImportDialog() {
  if (!desktopImportDialog) return;
  if (!window.dockAPI?.scanDesktop) { showToast('请在程序坞应用中读取桌面快捷方式'); return; }
  desktopImportState = { items: [], selected: new Set(), loading: true, failed: false };
  if (desktopImportSearch) desktopImportSearch.value = '';
  if (desktopImportError) desktopImportError.textContent = '';
  if (desktopImportHint) desktopImportHint.textContent = '正在读取桌面上的快捷方式…';
  if (!desktopImportDialog.open) desktopImportDialog.showModal();
  renderDesktopImportList();
  try {
    const result = await window.dockAPI.scanDesktop();
    const seen = new Set();
    const entries = [];
    for (const raw of result?.items || []) {
      const target = safeTarget(raw?.target);
      if (!target) continue;
      const key = targetKey(target);
      if (seen.has(key)) continue;
      seen.add(key);
      const name = boundedString(raw?.name || targetName(target), 40) || targetName(target);
      entries.push({ key, name, target, glyph: boundedString(raw?.glyph || name, 4), color: allowedColors.has(raw?.color) ? raw.color : 'blue' });
    }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    desktopImportState = { items: entries, selected: new Set(), loading: false, failed: false };
    if (desktopImportHint) desktopImportHint.textContent = entries.length
      ? `桌面共 ${entries.length} 个快捷方式，勾选后一键固定到程序坞${result?.warnings?.length ? '（部分桌面未能读取）' : ''}。`
      : '没有在桌面上找到快捷方式。';
  } catch (error) {
    try { window.dockAPI?.reportRuntimeError?.('import-desktop-dialog', error?.message || String(error)); } catch {}
    desktopImportState = { items: [], selected: new Set(), loading: false, failed: true };
    if (desktopImportHint) desktopImportHint.textContent = '读取桌面快捷方式失败，可关闭后重试。';
  }
  if (!desktopImportDialog.open) return;
  renderDesktopImportList();
}

desktopImportDialog?.addEventListener('close', () => {
  desktopImportState = { items: [], selected: new Set(), loading: false, failed: false };
  if (desktopImportError) desktopImportError.textContent = '';
});
desktopImportSearch?.addEventListener('input', () => renderDesktopImportList());
desktopImportList?.addEventListener('change', (event) => {
  const input = event.target.closest('input[type="checkbox"]');
  const row = input?.closest('.import-item');
  if (!row || input.disabled) return;
  if (input.checked) desktopImportState.selected.add(row.dataset.key);
  else desktopImportState.selected.delete(row.dataset.key);
  if (desktopImportError) desktopImportError.textContent = '';
  row.classList.toggle('is-selected', input.checked);
  syncDesktopImportControls();
});
desktopImportSelectAll?.addEventListener('click', () => {
  const query = (desktopImportSearch?.value || '').trim().toLowerCase();
  const pinnedKeys = desktopImportPinnedKeys();
  for (const entry of desktopImportState.items) {
    if (pinnedKeys.has(entry.key)) continue;
    if (query && !entry.name.toLowerCase().includes(query) && !entry.target.toLowerCase().includes(query)) continue;
    desktopImportState.selected.add(entry.key);
  }
  renderDesktopImportList();
});
desktopImportSelectNone?.addEventListener('click', () => {
  desktopImportState.selected.clear();
  renderDesktopImportList();
});
desktopImportForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const state = desktopImportState;
  if (state.loading) return;
  if (!state.selected.size) {
    if (desktopImportError) desktopImportError.textContent = '请先勾选要导入的快捷方式';
    return;
  }
  const pinnedKeys = desktopImportPinnedKeys();
  const remaining = Math.max(0, 500 - items.length);
  if (remaining === 0) {
    if (desktopImportError) desktopImportError.textContent = '程序坞已满（最多 500 个入口），请先移除一些入口';
    return;
  }
  const nextDismissed = new Set(dismissedTargets);
  const nextHidden = new Set(hiddenTargets);
  const added = [];
  let skippedPinned = 0;
  let skippedLimit = 0;
  const queue = state.items.filter(entry => state.selected.has(entry.key) && !pinnedKeys.has(entry.key));
  const identityTargets = [...new Set([...flattenPinnedApps(items).map(entry => entry.target), ...queue.map(entry => entry.target)].filter(Boolean))];
  const identities = await programIdentityIndex(identityTargets);
  if (desktopImportState !== state || !desktopImportDialog?.open) return;
  const takenKeys = new Set();
  for (const existing of flattenPinnedApps(items)) for (const k of identities.get(targetKey(existing.target)) || []) takenKeys.add(k);
  for (const entry of state.items) {
    if (!state.selected.has(entry.key)) continue;
    if (pinnedKeys.has(entry.key)) { skippedPinned++; continue; }
    const keys = identities.get(targetKey(entry.target)) || [];
    if (keys.some(k => takenKeys.has(k))) { skippedPinned++; continue; }
    if (added.length >= remaining) { skippedLimit++; continue; }
    for (const k of keys) takenKeys.add(k);
    pinnedKeys.add(entry.key);
    nextDismissed.delete(entry.key);
    nextHidden.delete(entry.key);
    const name = boundedString(entry.name, 40) || targetName(entry.target);
    added.push({
      id: `imported-desktop-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      name, target: entry.target, glyph: boundedString(entry.glyph || name, 4),
      color: allowedColors.has(entry.color) ? entry.color : 'blue', pinned: true, collectedFrom: entry.target,
    });
  }
  if (!added.length) {
    if (desktopImportError) desktopImportError.textContent = skippedLimit ? '程序坞已满（最多 500 个入口），请先移除一些入口' : '所选快捷方式已在程序坞中';
    return;
  }
  if (!commitItems([...items, ...added], nextDismissed, nextHidden)) {
    if (desktopImportError) desktopImportError.textContent = '保存失败，请检查存储空间后重试';
    return;
  }
  void refreshPinnedIdentityKeys();
  renderDock();
  if (settingsPanel.classList.contains('is-open')) renderManageList();
  if (launcher.isOpen()) launcher.render({ preserveScroll: true });
  desktopImportDialog.close();
  showToast(`已导入 ${added.length} 个桌面快捷方式到程序坞${skippedLimit ? `，${skippedLimit} 个因程序坞已满未导入` : ''}${skippedPinned ? `，${skippedPinned} 个已固定` : ''}`);
});

function dismissFloatingSurfaces() {
  if (isSettingsWindow) return false;
  if (document.querySelector('dialog[open]')) return false;
  const hadFlyout = hasOpenStatusFlyout();
  const hadLauncher = !isTopBarWindow && launcher.isOpen();
  const hadFolder = !isTopBarWindow && Boolean(folderStackPanel && !folderStackPanel.hidden);
  const hadGroup = !isTopBarWindow && Boolean(groupPopover && !groupPopover.hidden);
  const hadWindowPopover = !isTopBarWindow && (Boolean(windowPopoverState) || Boolean(windowPopover && !windowPopover.hidden));
  if (!hadLauncher && !hadFolder && !hadGroup && !hadWindowPopover && !hadFlyout) return false;
  if (hadLauncher) launcher.close(true);
  if (!isTopBarWindow) closeWindowPopover({ notify: false });
  if (hadFolder) closeFolderStack({ restoreHeight: false });
  if (hadGroup) closeGroupPopover({ restoreHeight: false });
  if (hadFlyout) closeAllStatusFlyouts({ restoreWindow: true });
  if (!hadLauncher && (hadFolder || hadGroup || (!useStandaloneWindowPreview() && hadWindowPopover)) && !isTopBarWindow && !settingsPanel.classList.contains('is-open')) {
    void window.dockAPI?.setHeight?.(collapsedHeight());
    syncRunningTimer();
  }
  return true;
}

var launcher = window.createLauncher({
  getPinned: () => flattenPinnedApps(items), getLibrary: () => libraryItems, getRecent: () => recentItems, recordRecent, keyForTarget: targetKey, escape: escapeHtml,
  getLauncherHeight: () => settings.launcherHeight,
  getLauncherConfig: () => ({
    mode: settings.launcherMode,
    density: settings.launcherDensity,
    gridMode: settings.launcherGridMode,
    gridCols: settings.launcherGridCols,
    gridRows: settings.launcherGridRows,
    iconScale: settings.launcherIconScale,
  }),
  getCustomSearchEngines: () => settings.customSearchEngines || '',
  getQuickBookmarks: () => settings.quickBookmarks || '',
  getQuickSnippets: () => settings.quickSnippets || '',
  getCustomActions: () => settings.customActions || '',
  getWindowSnapshots: () => (typeof readWindowSnapshots === 'function' ? readWindowSnapshots() : []),
  getWorkspaceScenes: () => (window.lumeWorkspaceScenes ? window.lumeWorkspaceScenes.listScenes() : []),
  getUsageStats: () => readTodayUsageStats(),
  getOpenWindows: () => [...openWindowsByExe.values()].flatMap(g => (g.windows || []).map(w => ({ ...w, appName: g.appName, exe: g.exe }))),
  refreshOpenWindowsForLauncher: async () => {
    if (!window.dockAPI?.listWindows) return [];
    try {
      const res = await window.dockAPI.listWindows();
      const raw = Array.isArray(res?.windows) ? res.windows : [];
      return raw.map(w => ({
        hwnd: String(w.hwnd || ''),
        title: String(w.title || ''),
        appName: String(w.appName || w.exeName || ''),
        exe: String(w.exe || ''),
        active: Boolean(w.active),
        minimized: Boolean(w.minimized),
      })).filter(w => w.hwnd);
    } catch { return []; }
  },
  focusWindowHwnd: async (hwnd) => {
    if (!hwnd || !window.dockAPI?.windowAction) return false;
    const res = await window.dockAPI.windowAction({ action: 'activate', hwnd: String(hwnd) }).catch(() => null);
    if (res?.ok) setTimeout(() => void refreshOpenWindows(true), 180);
    return Boolean(res?.ok);
  },
  isClipboardHistoryEnabled: () => Boolean(settings.clipboardHistory),
  onQuickAction: (act) => {
    if (act === 'toggle-keep-awake') void toggleKeepAwakeMode();
    else if (act === 'open-color-picker') void openScreenColorPicker();
    else if (act === 'open-focus-hub') void openFocusHubFlyout('pomo');
    else if (act === 'capture-snapshot') void captureAndSaveWindowSnapshot();
    else if (act === 'open-clipboard-popover') void openClipboardPopover();
    else if (act === 'toggle-presentation-mode') togglePresentationMode();
  },
  onLauncherVisibility: (active) => {
    launcherOpenState = active === true;
    if (isSettingsWindow) return;
    lastAppliedLayoutKey = '';
    applyDockPreferences({ forceLayout: true });
  },
  onFullscreenChange: async (active) => {
    const next = active === true;
    launcherFullscreenActive = next;
    lastAppliedLayoutKey = '';
    if (!isSettingsWindow) {
      await window.dockAPI?.setLayout?.({
        iconSize: settings.iconSize,
        dockWidth: settings.dockWidth,
        autoExpandDock: settings.autoExpandDock !== false,
        bottomGap: settings.dockBottomGap,
        position: settings.dockPosition,
        align: settings.dockAlign || 'center',
        offsetX: Number(settings.dockOffsetX) || 0,
        offsetY: Number(settings.dockOffsetY) || 0,
        zOrder: settings.dockZOrder || 'topmost',
        launcherWidth: settings.launcherWidth,
        launcherFullscreen: next,
        launcherOpen: launcherOpenState,
      });
    }
  },
  onCloseComplete: async ({ restore } = {}) => {
    launcherOpenState = false;
    launcherFullscreenActive = false;
    if (isSettingsWindow) return;
    const shouldRestore = Boolean(restore && !settingsPanel.classList.contains('is-open'));
    if (shouldRestore) {
      dockShell?.classList.add('is-dock-revealing');
      try {
        await window.dockAPI?.setHeight?.(collapsedHeight());
      } finally {
        lastAppliedLayoutKey = '';
        syncRunningTimer();
        scheduleReportHitRects();
        if (typeof positionFloatClock === 'function') positionFloatClock();
        // Wait 2 rAFs after the single atomic SetWindowPos collapse so WebView2's swapchain
        // is guaranteed settled at the final collapsed bounds before smoothly fading the Dock in.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          dockShell?.classList.remove('is-dock-revealing');
          if (!launcher.isOpen()) {
            scheduleSyncDockTightSpan();
            dockShell?.classList.add('is-dock-fade-in');
            setTimeout(() => dockShell?.classList.remove('is-dock-fade-in'), 170);
          }
        }));
      }
    } else {
      dockShell?.classList.remove('is-dock-revealing');
      lastAppliedLayoutKey = '';
      applyDockPreferences({ forceLayout: true });
    }
  },
  onToggleMode: () => {
    settings.launcherMode = settings.launcherMode === 'fullscreen' ? 'panel' : 'fullscreen';
    syncPreferenceControls();
    persistPreferences();
    void launcher.syncSize?.();
  },
  onSetDensity: (nextDensity) => {
    settings.launcherDensity = ['standard', 'compact', 'list'].includes(nextDensity) ? nextDensity : 'standard';
    syncPreferenceControls();
    persistPreferences();
    launcher.render({ preserveScroll: false });
  },
  refreshLibrary: () => scanDesktop({ automatic: true }),
  editIcon: item => void iconEditor.open(item),
  notify: showToast, beforeOpen: () => { closeWindowPopover({ notify: false }); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false }); if (!isSettingsWindow) closeSettings(); }, openAdd: () => openAddDialog(null), openSettings,
  restoreDock: () => { void window.dockAPI?.setHeight?.(collapsedHeight()); syncRunningTimer(); },
  getHiddenKeys: () => hiddenTargets,
  hideEntry: hideLauncherEntry,
  restoreEntry: restoreLauncherEntry,
  openDesktopImport: () => void openDesktopImportDialog(),
  addPinned: (item) => {
    if (hasPinnedTarget(item.target)) return false;
    const addTwin = findEquivalentPinnedItem(item.target);
    if (addTwin) {
      showToast(`“${item.name}”与已固定的“${addTwin.name}”是同一个程序，无需重复固定`);
      return false;
    }
    try { customIconStore.link(item); } catch (error) { showToast(error.message); return false; }
    const added = { ...item, id: `pinned-${Date.now()}-${Math.random().toString(16).slice(2)}`, color: 'blue', glyph: item.name.slice(0, 1), pinned: true };
    const nextDismissed = new Set(dismissedTargets);
    nextDismissed.delete(targetKey(item.target));
    if (!commitItems([...items, added], nextDismissed)) return false;
    renderDock();
    void refreshPinnedIdentityKeys([item.target]);
    showToast(`已固定 ${item.name}`);
    return true;
  },
  removePinned: (item) => {
    const key = targetKey(item.target);
    const aliases = new Set([key, ...(item.aliases || [])]);
    const matched = flattenPinnedApps(items).filter(entry => entry.target && aliases.has(targetKey(entry.target)));
    if (!matched.length) return false;
    const nextDismissed = new Set(dismissedTargets);
    for (const entry of matched) nextDismissed.add(targetKey(entry.target));
    const nextItems = items
      .filter(entry => entry.type === 'separator' || entry.type === 'group' || !aliases.has(targetKey(entry.target)))
      .map(entry => entry.type === 'group' ? { ...entry, children: (entry.children || []).filter(c => !aliases.has(targetKey(c.target))) } : entry);
    if (!commitItems(nextItems, nextDismissed)) return false;
    renderDock();
    void refreshPinnedIdentityKeys([]);
    if (groupPopoverState) renderGroupPopover();
    showToast(`已取消固定 ${item.name}，仍可在全部应用中找到`);
    return true;
  },
});
window.dockAPI?.onDismissFloating?.(() => {
  dismissFloatingSurfaces();
  if (typeof v034Ctrl !== 'undefined' && v034Ctrl?.isAltTabOpen?.()) {
    v034Ctrl.closeAltTabOverlay({ notifyHook: true });
  }
});
var iconEditor = window.createIconEditor({
  store: customIconStore, notify: showToast,
  setGroupCover: (item, coverId) => { if (item?.id) setGroupCoverIcon(item.id, coverId); },
  changed: () => { renderDock(); if (settingsPanel.classList.contains('is-open')) renderManageList(); if (launcher.isOpen()) launcher.render({ preserveScroll: true }); },
  beforeOpen: async () => { if (!isSettingsWindow && !launcher.isOpen()) await window.dockAPI?.setHeight?.(600); },
  afterClose: () => {
    if (!isSettingsWindow && !launcher.isOpen() && !settingsPanel.classList.contains('is-open')) void window.dockAPI?.setHeight?.(collapsedHeight());
    if (launcher.isOpen()) document.querySelector('#appSearch').focus();
    else if (!isSettingsWindow) document.querySelector('#appsButton')?.focus();
  },
});
if (!isMirrorDock) {
  window.dockAPI?.onShortcutOpenLauncher?.(() => void launcher.open());
  window.dockAPI?.onShortcutActivateSlot?.((slotIndex) => {
    if (isSettingsWindow) return;
    const idx = Number(slotIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx > 8) return;
    const slotItems = items.filter((item) => item && item.type !== 'separator');
    const target = slotItems[idx];
    if (target) void openItem(target.id);
  });
}
if (!isSettingsWindow) window.dockAPI?.onSettingsPreview?.(() => {
  launcher.close(false); dockMotion.reset(); syncRunningTimer();
});
const integrationToggle = document.querySelector('#desktopIntegrationToggle');
const integrationHint = document.querySelector('#desktopIntegrationHint');
async function loadIntegrationStatus() {
  if (!window.dockAPI?.integrationStatus) {
    integrationHint.textContent = '请在安装后的 Windows 版本中开启';
    return;
  }
  try {
    const result = await window.dockAPI.integrationStatus();
    integrationToggle.checked = result.enabled;
    integrationToggle.disabled = !result.supported;
    integrationHint.textContent = result.message || (result.supported ? '右键桌面快捷方式即可收录 · 菜单位于“显示更多选项”' : '请在安装后的 Windows 版本中开启');
  } catch { integrationHint.textContent = '设置读取失败，重新打开设置可重试'; }
}
integrationToggle.addEventListener('change', async () => {
  const desired = integrationToggle.checked;
  integrationToggle.disabled = true;
  try {
    const result = await window.dockAPI.setDesktopIntegration(desired);
    integrationToggle.checked = result.enabled;
    if (!result.ok) showToast(result.message || '右键菜单设置失败');
    else showToast(desired ? '已开启桌面右键收纳菜单' : '已关闭桌面右键菜单');
  } catch { integrationToggle.checked = !desired; showToast('右键菜单设置失败，请重试'); }
  finally { integrationToggle.disabled = false; }
});
let importPending = false;
let importAgain = false;
async function receiveDesktopImports() {
  if (!window.dockAPI?.pendingDesktopImports) return;
  if (importPending) { importAgain = true; return; }
  importPending = true;
  try {
    do {
      importAgain = false;
      const result = await window.dockAPI.pendingDesktopImports();
      if (result.error) showToast(result.error);
      for (const entry of result.items || []) {
        const oldItems = items;
        const oldDismissed = new Set(dismissedTargets);
        // Replace a previous auto-scan entry rather than adding a duplicate.
        const existing = items.find(item => targetKey(item.target) === targetKey(entry.source) || targetKey(item.target) === targetKey(entry.target) || (item.collectedFrom && targetKey(item.collectedFrom) === targetKey(entry.source)));
        const imported = { ...existing, id: existing?.id || `collected-${entry.id}`, name: entry.name,
          target: entry.target, collectedFrom: entry.source, pinned: true, color: 'blue' };
        items = items.filter(item => item !== existing && targetKey(item.target) !== targetKey(entry.source));
        items.push(imported);
        dismissedTargets.delete(targetKey(entry.source));
        if (!save()) { items = oldItems; dismissedTargets = oldDismissed; showToast('收纳保存失败，桌面快捷方式已保留'); break; }
        renderDock();
        if (settingsPanel.classList.contains('is-open')) renderManageList();
        if (launcher.isOpen()) launcher.render();
        const trashSource = Boolean(settings.trashCollectedShortcuts);
        const ack = await window.dockAPI.acknowledgeDesktopImport(entry.id, trashSource);
        showToast(
          ack.ok
            ? ack.warning || ack.message || (trashSource ? `已收纳 ${entry.name}，桌面快捷方式已移入回收站` : `已加入程序坞：${entry.name}（桌面原快捷方式已保留）`)
            : ack.message || '已加入，桌面快捷方式已保留，请重启后重试'
        );
      }
    } while (importAgain);
  } catch { showToast('收纳未完成，桌面快捷方式已保留，可重启程序重试'); }
  finally { importPending = false; }
}
if (!isSettingsWindow && !isMirrorDock) window.dockAPI?.onDesktopImportsChanged(() => void receiveDesktopImports());
settingsPanel.inert = true;
var dockMotion = window.createDockMotion(dockRow);
if (!window.dockAPI) document.body.classList.add('browser-preview');
renderDock();
async function importTaskbarPinned({ automatic = false } = {}) {
  if (!window.dockAPI?.scanTaskbarPinned) {
    if (!automatic) showToast('请在 Windows 应用中导入任务栏图标');
    return 0;
  }
  const btn = document.querySelector('#importTaskbarButton');
  if (btn && !automatic) { btn.disabled = true; btn.textContent = '导入中…'; }
  try {
    const res = await window.dockAPI.scanTaskbarPinned();
    const list = Array.isArray(res?.items) ? res.items : [];
    if (!list.length) {
      if (!automatic) showToast('未在系统任务栏中检测到已固定的快捷方式');
      return 0;
    }
    const existingTargets = new Set(flattenPinnedApps(items).map(entry => targetKey(entry.target)).filter(Boolean));
    const existingNames = new Set(flattenPinnedApps(items).map(entry => String(entry.name || '').trim().toLowerCase()).filter(Boolean));
    const fresh = [];
    for (const entry of list) {
      const tk = targetKey(entry.target);
      const nk = String(entry.name || '').trim().toLowerCase();
      if (!tk || existingTargets.has(tk)) continue;
      if (automatic && existingNames.has(nk)) continue;
      existingTargets.add(tk);
      existingNames.add(nk);
      fresh.push({
        id: `taskbar-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: entry.name,
        target: entry.target,
        glyph: entry.glyph || entry.name.slice(0, 1).toUpperCase(),
        color: entry.color || 'blue',
        pinned: true,
      });
    }
    if (fresh.length) {
      // Drop candidates that resolve to the same program as an existing pin
      // (e.g. Edge desktop shortcut vs msedge.exe) so the Dock never shows twins.
      const identityTargets = [...new Set([...flattenPinnedApps(items).map(entry => entry.target), ...fresh.map(entry => entry.target)].filter(Boolean))];
      const identities = await programIdentityIndex(identityTargets);
      if (identities.size) {
        const taken = new Set();
        for (const entry of flattenPinnedApps(items)) for (const k of identities.get(targetKey(entry.target)) || []) taken.add(k);
        const deduped = [];
        for (const candidate of fresh) {
          const keys = identities.get(targetKey(candidate.target)) || [];
          if (keys.some(k => taken.has(k))) continue;
          for (const k of keys) taken.add(k);
          deduped.push(candidate);
        }
        fresh.length = 0;
        fresh.push(...deduped);
      }
    }
    if (!fresh.length) {
      if (!automatic) showToast('任务栏中的常用图标已在程序坞里');
      return 0;
    }
    const room = Math.max(0, 500 - items.length);
    const toAdd = fresh.slice(0, Math.min(automatic ? 14 : 24, room));
    if (!toAdd.length) return 0;
    if (commitItems([...items, ...toAdd])) {
      renderDock();
      void refreshPinnedIdentityKeys();
      if (settingsPanel.classList.contains('is-open')) renderManageList();
      if (!automatic) showToast(`已导入 ${toAdd.length} 个任务栏固定应用`);
      return toAdd.length;
    }
    return 0;
  } catch {
    if (!automatic) showToast('读取任务栏固定应用失败，请重试');
    return 0;
  } finally {
    if (btn && !automatic) { btn.disabled = false; btn.textContent = activeLocale() === 'en-US' ? 'Import Taskbar' : '导入任务栏'; }
  }
}
document.querySelector('#importTaskbarButton')?.addEventListener('click', () => void importTaskbarPinned({ automatic: false }));

function maybeShowWelcomeTaskbarTip(importedCount = 0) {
  if (!welcomeTaskbarTip || isSettingsWindow || isMirrorDock || !window.__TAURI__) return;
  if (settings.taskbarMode !== 'off') return;
  try {
    if (localStorage.getItem(WELCOME_TASKBAR_DISMISSED_KEY)) return;
  } catch { return; }
  if (welcomeTaskbarText) {
    welcomeTaskbarText.textContent = importedCount > 0
      ? `已自动同步任务栏 ${importedCount} 个常用应用 · 是否隐藏原生 Windows 任务栏防重复？`
      : '是否隐藏原生 Windows 任务栏防底部重复？退出软件会自动无损恢复';
  }
  welcomeTaskbarTip.hidden = false;
  scheduleSyncDockTightSpan();
  scheduleReportHitRects();
}
function dismissWelcomeTaskbarTip() {
  try { localStorage.setItem(WELCOME_TASKBAR_DISMISSED_KEY, '1'); } catch {}
  if (welcomeTaskbarTip) welcomeTaskbarTip.hidden = true;
  scheduleSyncDockTightSpan();
  scheduleReportHitRects();
}
document.querySelector('#welcomeFullHideBtn')?.addEventListener('click', () => {
  dismissWelcomeTaskbarTip();
  void applyTaskbarModePreference('full-hide');
});
document.querySelector('#welcomeAutoHideBtn')?.addEventListener('click', () => {
  dismissWelcomeTaskbarTip();
  void applyTaskbarModePreference('auto-hide');
});
document.querySelector('#welcomeDismissBtn')?.addEventListener('click', dismissWelcomeTaskbarTip);

window.dockReady = (async () => {
  if (isSettingsWindow) { openSettings(); return; }
  if (isTopBarWindow || isWidgetsWindow || isSnapZonesWindow) return;
  // Earlier releases marked automatic scans with desktop-* IDs. Move only
  // those entries to the library; explicit pins/manual/collected entries stay.
  const legacyScans = items.filter(item => item.id.startsWith('desktop-') && !item.collectedFrom);
  if (legacyScans.length) {
    const legacyIds = new Set(legacyScans.map(item => item.id));
    if (commitItems(items.filter(item => !legacyIds.has(item.id)))) renderDock();
  }
  try { await hydrateDefaultTargets(); }
  catch { showToast('默认位置读取失败，可手动添加'); }
  if (!isMirrorDock) {
    let importedTaskbar = 0;
    if (window.__TAURI__?.core?.invoke) {
      let alreadyImported = false;
      try { alreadyImported = Boolean(localStorage.getItem(TASKBAR_IMPORTED_KEY)); } catch {}
      if (!alreadyImported) {
        try { localStorage.setItem(TASKBAR_IMPORTED_KEY, '1'); } catch {}
        importedTaskbar = await importTaskbarPinned({ automatic: true });
      }
      maybeShowWelcomeTaskbarTip(importedTaskbar);
      setTimeout(() => { if (!isSettingsWindow && !isMirrorDock) void scanDesktop({ automatic: true }); }, 1800);
    } else {
      await scanDesktop({ automatic: true });
    }
    if (!isMirrorDock) setTimeout(() => { void dedupePinnedPrograms(); }, 1600);
    await loadIntegrationStatus();
    await loadPrivilegeStatus();
    await receiveDesktopImports();
  }
})();
// The launch preference is persisted in localStorage, while Windows startup
// is controlled by OS task scheduler / login items. Defer non-interactive sync
// until after initial boot settles so it never competes with logon I/O.
if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !isMirrorDock) {
  setTimeout(() => {
    if (window.dockAPI?.configureLoginItem) {
      void window.dockAPI.configureLoginItem(Boolean(settings.launch), Boolean(settings.launchElevated), false);
    } else {
      void window.dockAPI?.setLoginItem?.(Boolean(settings.launch));
    }
  }, 3500);
}

for (const id of ['iconSize', 'iconGap', 'iconCornerRadius', 'iconShadow', 'iconSaturation', 'iconBrightness', 'reflectionOpacity', 'reflectionHeight', 'reflectionGap', 'labelFontSize', 'labelBgOpacity', 'indicatorSize', 'dockBorderWidth', 'dockPaddingX', 'dockPaddingY', 'dockBgImageOpacity', 'dockWidth', 'magnifyScale', 'magnifyRange', 'hoverSpeed', 'hoverLift', 'dockBottomGap', 'dockOffsetX', 'dockOffsetY']) {
  document.querySelector(`#${id}`)?.addEventListener('input', event => {
    settings[id] = Number(event.currentTarget.value);
    syncPreferenceControls(); applyGlassSettings(); applyDockPreferences(); persistPreferences(); dockMotion.refresh();
  });
}
document.querySelector('#hoverEffectSelect')?.addEventListener('change', event => {
  const next = ['magnify', 'magnify-bounce', 'lift', 'swing', 'pulse', 'glow', 'flip', 'spin', 'wave', 'ripple-hover', 'squish', 'wobble', 'none'].includes(event.currentTarget.value) ? event.currentTarget.value : 'magnify';
  settings.hoverEffect = next;
  settings.magnify = next === 'magnify' || next === 'magnify-bounce';
  const magToggle = document.querySelector('#magnifyToggle');
  if (magToggle) magToggle.checked = settings.magnify;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  dockMotion.reset();
});
document.querySelector('#magnifyCurveSelect')?.addEventListener('change', event => {
  settings.magnifyCurve = ['gaussian', 'wide', 'sharp'].includes(event.currentTarget.value) ? event.currentTarget.value : 'gaussian';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences(); dockMotion.reset();
});
document.querySelector('#attentionEffectSelect')?.addEventListener('change', event => {
  settings.attentionEffect = ['badge', 'bounce', 'pulse-glow', 'shake', 'ring'].includes(event.currentTarget.value) ? event.currentTarget.value : 'badge';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#dockShapeSelect')?.addEventListener('change', event => {
  settings.dockShape = ['pill', 'islands', 'bar', 'shelf-3d'].includes(event.currentTarget.value) ? event.currentTarget.value : 'pill';
  applyGlassSettings(); applyDockPreferences(); syncPreferenceControls(); persistPreferences();
  if (typeof syncDockIslandsLayout === 'function') {
    syncDockIslandsLayout();
    requestAnimationFrame(() => syncDockIslandsLayout());
  }
});
document.querySelector('#separatorStyleSelect')?.addEventListener('change', event => {
  settings.separatorStyle = ['line', 'dot', 'glow', 'space', 'hidden'].includes(event.currentTarget.value) ? event.currentTarget.value : 'line';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#dockBgImageFitSelect')?.addEventListener('change', event => {
  settings.dockBgImageFit = ['cover', 'tile', 'stretch'].includes(event.currentTarget.value) ? event.currentTarget.value : 'cover';
  applyGlassSettings(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#dockBgImageBtn')?.addEventListener('click', () => document.querySelector('#dockBgImageFile')?.click());
document.querySelector('#dockBgImageClearBtn')?.addEventListener('click', () => {
  settings.dockBgImage = '';
  applyGlassSettings(); syncPreferenceControls(); persistPreferences();
  showToast('已清除自定义底座背景图');
});
function applyDockBgImageFromUrl(srcUrl) {
  if (!srcUrl) return;
  const img = new Image();
  img.onload = () => {
    const maxW = 1600, maxH = 260;
    const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.round(img.width * scale));
    canvas.height = Math.max(32, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (dataUrl.length > 680000) { showToast('图片体积过大，请选择更小的皮肤图'); return; }
    settings.dockBgImage = dataUrl;
    if (settings.hideDockBackground) settings.hideDockBackground = false;
    applyGlassSettings(); syncPreferenceControls(); persistPreferences();
    showToast('已应用自定义底座背景图');
  };
  img.onerror = () => showToast('无法解析该图片文件');
  img.src = String(srcUrl);
}
function applyDockBgImageFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onerror = () => showToast('无法读取该图片文件');
  reader.onload = () => applyDockBgImageFromUrl(String(reader.result || ''));
  reader.readAsDataURL(file);
}
async function handleDockBgImagePathDrop(paths) {
  const first = Array.isArray(paths) ? paths.find((p) => /\.(png|jpe?g|webp|bmp|gif)$/i.test(String(p || ''))) : '';
  if (!first) { showToast('请拖入 PNG、JPG 或 WebP 图片文件'); return; }
  if (!window.dockAPI?.loadImageDataUrl) { showToast('当前环境请使用选择图片按钮'); return; }
  const res = await window.dockAPI.loadImageDataUrl(first).catch(() => null);
  if (res?.ok && res.icon) applyDockBgImageFromUrl(res.icon);
  else showToast(res?.message || '无法读取拖入的背景图片');
}
document.querySelector('#dockBgImageFile')?.addEventListener('change', event => {
  const file = event.currentTarget.files?.[0];
  event.currentTarget.value = '';
  applyDockBgImageFile(file);
});
const dockBgDropZone = document.querySelector('#dockBgImageDropZone');
dockBgDropZone?.addEventListener('dragenter', (event) => {
  if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
  event.preventDefault();
  event.stopPropagation();
  dockBgDropZone.classList.add('is-drop-ready');
});
dockBgDropZone?.addEventListener('dragover', (event) => {
  if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  dockBgDropZone.classList.add('is-drop-ready');
});
dockBgDropZone?.addEventListener('dragleave', (event) => {
  if (event.relatedTarget && dockBgDropZone.contains(event.relatedTarget)) return;
  dockBgDropZone.classList.remove('is-drop-ready');
});
dockBgDropZone?.addEventListener('drop', (event) => {
  if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
  event.preventDefault();
  event.stopPropagation();
  dockBgDropZone.classList.remove('is-drop-ready');
  const files = [...(event.dataTransfer?.files || [])];
  const imgFile = files.find((f) => /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name || ''));
  if (!imgFile) { showToast('请拖入 PNG、JPG 或 WebP 图片文件'); return; }
  applyDockBgImageFile(imgFile);
});
function bindColorOrMode(settingKey, modeSel, pickerSel, kws) {
  document.querySelector(modeSel)?.addEventListener('change', event => {
    const v = event.currentTarget.value;
    const picker = document.querySelector(pickerSel);
    settings[settingKey] = kws.includes(v) ? v : (String(picker?.value || '#38BDF8').toUpperCase());
    applyGlassSettings(); applyDockPreferences(); syncPreferenceControls(); persistPreferences();
  });
  document.querySelector(pickerSel)?.addEventListener('input', event => {
    const hex = String(event.currentTarget.value || '').toUpperCase();
    if (/^#[A-F\d]{6}$/.test(hex)) {
      settings[settingKey] = hex;
      applyGlassSettings(); applyDockPreferences(); syncPreferenceControls(); persistPreferences();
    }
  });
}
bindColorOrMode('dockBorderColor', '#dockBorderColorMode', '#dockBorderColorPicker', ['auto', 'accent']);
bindColorOrMode('labelColor', '#labelColorMode', '#labelColorPicker', ['auto']);
bindColorOrMode('indicatorColor', '#indicatorColorMode', '#indicatorColorPicker', ['accent']);
document.querySelector('#resetSkinAdvanced')?.addEventListener('click', () => {
  settings.dockBgImage = '';
  settings.dockBgImageFit = defaultSettings.dockBgImageFit;
  settings.dockBgImageOpacity = defaultSettings.dockBgImageOpacity;
  settings.dockBorderWidth = defaultSettings.dockBorderWidth;
  settings.dockBorderColor = defaultSettings.dockBorderColor;
  settings.dockPaddingX = defaultSettings.dockPaddingX;
  settings.dockPaddingY = defaultSettings.dockPaddingY;
  settings.separatorStyle = defaultSettings.separatorStyle;
  settings.dockShape = defaultSettings.dockShape;
  applyGlassSettings(); applyDockPreferences(); syncPreferenceControls(); persistPreferences(); dockMotion.refresh();
  showToast('已恢复默认高级皮肤设置');
});
document.querySelector('#iconColorizeSelect')?.addEventListener('change', event => {
  settings.iconColorize = ['none', 'mono', 'accent', 'warm', 'cyber'].includes(event.currentTarget.value) ? event.currentTarget.value : 'none';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#labelModeSelect')?.addEventListener('change', event => {
  settings.labelMode = ['hover', 'always', 'off'].includes(event.currentTarget.value) ? event.currentTarget.value : 'hover';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#indicatorStyleSelect')?.addEventListener('change', event => {
  settings.indicatorStyle = ['dot', 'bar', 'glow-bar', 'ring', 'off'].includes(event.currentTarget.value) ? event.currentTarget.value : 'dot';
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#resetIconFilters')?.addEventListener('click', () => {
  settings.iconShape = defaultSettings.iconShape;
  settings.iconCornerRadius = defaultSettings.iconCornerRadius;
  settings.iconShadow = defaultSettings.iconShadow;
  settings.iconColorize = defaultSettings.iconColorize;
  settings.iconSaturation = defaultSettings.iconSaturation;
  settings.iconBrightness = defaultSettings.iconBrightness;
  settings.labelMode = defaultSettings.labelMode;
  settings.labelFontSize = defaultSettings.labelFontSize;
  settings.labelColor = defaultSettings.labelColor;
  settings.labelBgOpacity = defaultSettings.labelBgOpacity;
  settings.indicatorStyle = defaultSettings.indicatorStyle;
  settings.indicatorColor = defaultSettings.indicatorColor;
  settings.indicatorSize = defaultSettings.indicatorSize;
  applyDockPreferences(); syncPreferenceControls(); persistPreferences();
  showToast('已恢复默认图标、标签与指示器样式');
});
document.querySelector('#dockAlignSelect')?.addEventListener('change', event => {
  settings.dockAlign = ['start', 'center', 'end'].includes(event.currentTarget.value) ? event.currentTarget.value : 'center';
  applyDockPreferences({ forceLayout: true }); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#dockZOrderSelect')?.addEventListener('change', event => {
  settings.dockZOrder = ['topmost', 'normal', 'desktop'].includes(event.currentTarget.value) ? event.currentTarget.value : 'topmost';
  applyDockPreferences({ forceLayout: true }); syncPreferenceControls(); persistPreferences();
});
document.querySelector('#resetDockOffset')?.addEventListener('click', () => {
  settings.dockAlign = defaultSettings.dockAlign;
  settings.dockOffsetX = 0;
  settings.dockOffsetY = 0;
  applyDockPreferences({ forceLayout: true }); syncPreferenceControls(); persistPreferences();
  showToast('已重置停靠对齐与坐标偏移');
});
document.querySelector('#windowPreviewSelect')?.addEventListener('change', event => {
  const next = ['off', 'dwell', 'fast'].includes(event.currentTarget.value) ? event.currentTarget.value : 'off';
  settings.windowPreview = next;
  if (next === 'off') {
    cancelPendingWindowPopover();
    if (windowPopoverState) closeWindowPopover();
  }
  syncPreferenceControls();
  persistPreferences();
});
document.querySelector('#hoverSpringToggle')?.addEventListener('change', event => {
  settings.hoverSpring = event.currentTarget.checked;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  dockMotion.reset();
});
document.querySelector('#resetHoverMotion')?.addEventListener('click', () => {
  settings.hoverEffect = defaultSettings.hoverEffect;
  settings.magnify = defaultSettings.magnify;
  settings.magnifyScale = defaultSettings.magnifyScale;
  settings.magnifyCurve = defaultSettings.magnifyCurve;
  settings.magnifyRange = defaultSettings.magnifyRange;
  settings.hoverSpeed = defaultSettings.hoverSpeed;
  settings.hoverLift = defaultSettings.hoverLift;
  settings.hoverSpring = defaultSettings.hoverSpring;
  const magToggle = document.querySelector('#magnifyToggle');
  if (magToggle) magToggle.checked = settings.magnify;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  dockMotion.refresh();
  showToast('已恢复默认触碰动画设置');
});
document.querySelector('#topBarToggle')?.addEventListener('change', event => {
  settings.topBar = event.currentTarget.checked;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) {
    void window.dockAPI?.setTopBar?.(settings.topBar);
    void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
  }
});
document.querySelector('#topBarStyleSelect')?.addEventListener('change', event => {
  settings.topBarStyle = event.currentTarget.value === 'floating' ? 'floating' : 'classic';
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  showToast(settings.topBarStyle === 'floating' ? '已切换为悬浮分段式顶部状态栏' : '已切换为经典贴边通栏顶栏');
});
document.querySelector('#topBarAllDisplaysToggle')?.addEventListener('change', event => {
  settings.topBarAllDisplays = event.currentTarget.checked;
  syncPreferenceControls();
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) void window.dockAPI?.setTopBarAllDisplays?.(settings.topBarAllDisplays);
  showToast(settings.topBarAllDisplays ? '已开启多显示器副屏独立顶栏同步' : '已切换为仅在主屏显示顶栏');
});
document.querySelector('#topBarTransparentToggle')?.addEventListener('change', event => {
  settings.topBarTransparent = event.currentTarget.checked;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  showToast(settings.topBarTransparent
    ? (settings.topBar ? '已开启透明顶部状态栏' : '已开启透明顶部状态栏（启用顶部状态栏后即时生效）')
    : '已恢复顶部状态栏磨砂背景');
});
document.querySelector('#transparentTaskbarToggle')?.addEventListener('change', event => {
  const wantClear = event.currentTarget.checked;
  void applyTaskbarAppearancePreference(wantClear ? 'clear' : 'default').then(() => syncPreferenceControls());
});
document.querySelector('#glassNotificationsToggle')?.addEventListener('change', async event => {
  const on = event.currentTarget.checked;
  settings.glassNotifications = on;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) {
    void window.dockAPI?.setGlassNotificationsWindow?.(on);
  }
  if (on) {
    if (window.dockAPI?.requestNotificationAccess) {
      const res = await window.dockAPI.requestNotificationAccess().catch(() => null);
      if (res?.supported && !res.ok && res.message) {
        showToast(res.message);
      } else {
        showToast('已开启玻璃质感通知（沿用当前 Dock 主题，可点「发送测试通知」预览）');
      }
    } else {
      showToast('已开启玻璃质感通知（沿用当前 Dock 主题）');
    }
  } else {
    showToast('已关闭玻璃质感通知');
  }
});
document.querySelector('#testGlassNotifBtn')?.addEventListener('click', () => {
  void window.dockAPI?.emitTestGlassNotification?.({
    appName: 'Lume Dock',
    title: activeLocale() === 'en-US' ? 'Glass Notification Preview' : '玻璃质感通知预览',
    body: activeLocale() === 'en-US'
      ? 'Matches your current Dock glass theme, blur, and accent color.'
      : '已实时沿用当前程序坞的深浅色、毛玻璃与液态光影皮肤。',
  });
  showToast('已发送一条测试玻璃通知到屏幕右上角');
});
document.querySelector('#openGlassNotifBtn')?.addEventListener('click', () => {
  void window.dockAPI?.toggleNotificationsDrawer?.();
});
document.querySelector('#grantGlassNotifBtn')?.addEventListener('click', async () => {
  if (window.dockAPI?.requestNotificationAccess) {
    const res = await window.dockAPI.requestNotificationAccess().catch(() => null);
    if (res?.ok) { showToast('已获得 Windows 系统通知读取权限'); return; }
    if (res?.message) showToast(res.message);
  }
  void window.dockAPI?.openTarget?.('ms-settings:privacy-notifications');
});
document.querySelector('#glassStartMenuToggle')?.addEventListener('change', event => {
  settings.glassStartMenu = event.currentTarget.checked;
  applyDockPreferences();
  renderDock();
  syncPreferenceControls();
  persistPreferences();
  if (!settings.glassStartMenu && glassStartMenuPopover && !glassStartMenuPopover.hidden) {
    closeAllStatusFlyouts();
  }
  showToast(settings.glassStartMenu
    ? '已开启玻璃质感开始菜单（点击程序坞起始位「开始」或顶栏 ⊞ 呼出）'
    : '已关闭玻璃质感开始菜单');
});
document.querySelector('#previewGlassStartBtn')?.addEventListener('click', () => {
  if (isSettingsWindow) {
    if (window.dockAPI?.toggleStartMenu) {
      void window.dockAPI.toggleStartMenu();
    } else {
      showToast('请点击桌面程序坞最左侧「开始」图标体验玻璃开始菜单');
    }
    return;
  }
  closeSettings();
  setTimeout(() => void toggleGlassStartMenu(), 120);
});
const V034_DEMO_KEY = 'lume-dock-v034-demo-v1';
function dispatchV034DemoAction(action) {
  if (isSettingsWindow && window.__TAURI__) {
    try { localStorage.setItem(V034_DEMO_KEY, JSON.stringify({ action, ts: Date.now() })); } catch {}
    window.dockAPI?.notifySharedState?.();
    if (action === 'test-otp') {
      void window.dockAPI?.emitTestGlassNotification?.({
        appName: '短信',
        title: 'Lume 安全验证',
        body: '【Lume Dock】您的登录验证码为 482910，5 分钟内有效，请勿泄露。',
      }).catch(() => null);
    }
    showToast(action === 'preview-alttab'
      ? '已在桌面弹出玻璃 Alt+Tab 窗口切换器预览'
      : '已在灵动岛发送测试卡片预览');
    return;
  }
  closeSettings();
  setTimeout(() => runV034DemoAction(action), 120);
}
function runV034DemoAction(action) {
  if (!v034Ctrl) return;
  if (action === 'preview-alttab') {
    void v034Ctrl.openOrStepAltTab({ step: 1, preview: true });
  } else if (action === 'test-otp') {
    v034Ctrl.handleIncomingNotification({
      appName: '短信',
      title: 'Lume 安全验证',
      body: '【Lume Dock】您的登录验证码为 482910，5 分钟内有效，请勿泄露。',
    }, { force: true });
  } else if (action === 'test-flyin') {
    v034Ctrl.pushDownloadFlyin({
      path: 'C:\\Users\\Demo\\Downloads\\Lume-Design-System.pdf',
      name: 'Lume-Design-System.pdf',
      ext: 'pdf',
      sizeBytes: 2480120,
      isImage: false,
      timestampMs: Date.now(),
    }, { force: true });
  } else if (action === 'test-drop-notch') {
    v034Ctrl.openDropNotch({ force: true });
  }
}
document.querySelector('#glassAltTabToggle')?.addEventListener('change', async event => {
  const enabled = event.currentTarget.checked;
  settings.glassAltTab = enabled;
  syncPreferenceControls();
  persistPreferences();
  const res = await window.dockAPI?.setGlassAltTab?.(enabled).catch(() => null);
  if (res && res.ok === false) {
    showToast(res.message || '开启玻璃 Alt+Tab 切换器失败');
    return;
  }
  showToast(enabled
    ? '已开启玻璃质感 Alt+Tab 窗口切换器（按 Alt+Tab 切窗，全屏游戏自动静默）'
    : '已关闭玻璃质感 Alt+Tab 窗口切换器，恢复系统默认');
});
document.querySelector('#previewGlassAltTabBtn')?.addEventListener('click', () => {
  dispatchV034DemoAction('preview-alttab');
});
document.querySelector('#screenshotFlyinToggle')?.addEventListener('change', event => {
  settings.screenshotFlyin = event.currentTarget.checked;
  persistPreferences();
  void window.dockAPI?.setScreenshotFlyin?.(Boolean(settings.dynamicIsland && settings.screenshotFlyin));
  showToast(settings.screenshotFlyin ? '已开启截图自动飞入灵动岛（含离线 OCR）' : '已关闭截图飞入灵动岛');
});
document.querySelector('#downloadFlyinToggle')?.addEventListener('change', event => {
  settings.downloadFlyin = event.currentTarget.checked;
  persistPreferences();
  void window.dockAPI?.setDownloadFlyin?.(Boolean(settings.dynamicIsland && settings.downloadFlyin));
  showToast(settings.downloadFlyin ? '已开启浏览器下载完成零轮询飞入灵动岛' : '已关闭下载飞入灵动岛');
});
document.querySelector('#otpCaptureToggle')?.addEventListener('change', event => {
  settings.otpCapture = event.currentTarget.checked;
  persistPreferences();
  void window.dockAPI?.setOtpCapture?.(Boolean(settings.dynamicIsland && settings.otpCapture));
  showToast(settings.otpCapture ? '已开启通知验证码自动提取到灵动岛' : '已关闭验证码自动提取');
});
document.querySelector('#dropNotchToggle')?.addEventListener('change', event => {
  settings.dropNotch = event.currentTarget.checked;
  persistPreferences();
  showToast(settings.dropNotch ? '已开启顶部拖拽自动张开灵动岛文件托盘' : '已关闭顶部拖拽灵动岛托盘');
});
document.querySelector('#liveWindowPreviewToggle')?.addEventListener('change', event => {
  settings.liveWindowPreview = event.currentTarget.checked;
  persistPreferences();
  showToast(settings.liveWindowPreview ? '已开启悬停多窗口预览实时画面刷新' : '已切换为悬停窗口静态快照预览');
});
document.querySelector('#autoWallpaperAccentToggle')?.addEventListener('change', async event => {
  settings.autoWallpaperAccent = event.currentTarget.checked;
  applyDockPreferences();
  persistPreferences();
  if (settings.autoWallpaperAccent) {
    const res = await window.dockAPI?.extractWallpaperAccent?.().catch(() => null);
    if (res?.ok && res.accent) {
      settings.accentColor = normalizeSettings({ ...settings, accentColor: res.accent }).accentColor;
      syncPreferenceControls();
      applyDockPreferences();
      persistPreferences();
      if (typeof v035Ctrl !== 'undefined') {
        v035Ctrl?.applyAdaptiveWallpaperTint?.({
          enabled: true,
          accent: res.accent,
          surfaceTint: res.surfaceTint,
        });
      }
      showToast(`已开启实时壁纸取色并同步主色 ${res.accent}`);
    } else {
      showToast('已开启实时壁纸取色，切换壁纸后将自动更新皮肤色调');
    }
  } else {
    if (typeof v035Ctrl !== 'undefined') v035Ctrl?.applyAdaptiveWallpaperTint?.({ enabled: false });
    showToast('已关闭壁纸实时取色，恢复手动强调色');
  }
});
document.querySelector('#testOtpIslandBtn')?.addEventListener('click', () => {
  dispatchV034DemoAction('test-otp');
});
document.querySelector('#testFlyinIslandBtn')?.addEventListener('click', () => {
  dispatchV034DemoAction('test-flyin');
});
document.querySelector('#testDropNotchBtn')?.addEventListener('click', () => {
  dispatchV034DemoAction('test-drop-notch');
});

// Built-in Windhawk Styler Glass Config generator & safe sync (extracted to renderer/windhawk-ui.js)
var windhawkUiCtrl = window.lumeWindhawkUi?.createWindhawkUiController?.({
  getSettings: () => settings,
  getSystemTheme: () => systemTheme,
  activeLocale,
  persistPreferences,
  showToast,
  isTopBarWindow,
  isMirrorDock,
}) || null;
function refreshWindhawkPreview() { windhawkUiCtrl?.refreshPreview?.(); }
function scheduleWindhawkRefreshAndSync() { windhawkUiCtrl?.scheduleRefreshAndSync?.(); }
async function copyTextSafe(text) { return windhawkUiCtrl?.copyTextSafe ? windhawkUiCtrl.copyTextSafe(text) : false; }
document.querySelector('#dynamicIslandToggle')?.addEventListener('change', event => {
  settings.dynamicIsland = event.currentTarget.checked;
  persistPreferences();
  if (!settings.dynamicIsland) hideDynamicIsland({ immediate: true });
  if (!isSettingsWindow && !isMirrorDock) {
    void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
    void window.dockAPI?.setScreenshotFlyin?.(Boolean(settings.dynamicIsland && settings.screenshotFlyin !== false))?.catch?.(() => null);
    void window.dockAPI?.setDownloadFlyin?.(Boolean(settings.dynamicIsland && settings.downloadFlyin !== false))?.catch?.(() => null);
    void window.dockAPI?.setOtpCapture?.(Boolean(settings.dynamicIsland && settings.otpCapture !== false))?.catch?.(() => null);
  }
  showToast(settings.dynamicIsland ? '已开启灵动岛胶囊 HUD（切歌/调音量/截图下载飞入/验证码）' : '已关闭灵动岛胶囊 HUD');
});
document.querySelector('#audioReactiveIslandToggle')?.addEventListener('change', event => {
  settings.audioReactiveIsland = event.currentTarget.checked;
  persistPreferences();
  syncAudioMeterTimer();
  showToast(settings.audioReactiveIsland ? '已开启 WASAPI 真实音频节拍频谱联动（零录音权限）' : '已关闭音频节拍联动，使用轻量动画');
});
let presentationHidDesktopIcons = false;
async function syncPresentationDesktopIcons(entering) {
  if (!window.dockAPI?.setDesktopIconsVisible) return;
  if (entering) {
    if (!settings.presentationHideDesktopIcons) return;
    try {
      const visible = await window.dockAPI?.getDesktopIconsVisible?.();
      if (visible === true) {
        const res = await window.dockAPI.setDesktopIconsVisible(false, true);
        if (res?.ok) presentationHidDesktopIcons = true;
      }
    } catch {}
  } else if (presentationHidDesktopIcons) {
    presentationHidDesktopIcons = false;
    try {
      await window.dockAPI.setDesktopIconsVisible(true, true);
    } catch {}
  }
}
function togglePresentationMode(forceValue) {
  const next = typeof forceValue === 'boolean' ? forceValue : !settings.presentationMode;
  settings.presentationMode = next;
  if (next) {
    hideDynamicIsland({ immediate: true });
    if (typeof closeAllStatusFlyouts === 'function') closeAllStatusFlyouts({ restoreWindow: true });
  }
  void syncPresentationDesktopIcons(next);
  if (typeof v034Ctrl !== 'undefined') v034Ctrl?.setQuietMode?.({ presentationMode: next });
  applyDockPreferences();
  syncPreferenceControls();
  renderFloatingLyrics();
  renderDock();
  persistPreferences();
  const extraIcons = next && settings.presentationHideDesktopIcons ? '（已同步隐藏桌面图标）' : '';
  showToast(next ? `🛡 已开启纯净录屏 / 演示护盾模式${extraIcons}` : '已关闭演示护盾模式，恢复日常显示');
}
document.querySelector('#audioReactiveDockToggle')?.addEventListener('change', event => {
  settings.audioReactiveDock = event.currentTarget.checked;
  applyDockPreferences();
  persistPreferences();
  if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
  syncAudioMeterTimer();
  showToast(settings.audioReactiveDock ? '已开启 Dock 底部音乐极光律动光带' : '已关闭 Dock 底部音乐极光光带');
});
document.querySelector('#presentationModeToggle')?.addEventListener('change', event => {
  togglePresentationMode(event.currentTarget.checked);
});
document.querySelector('#presentationHideDesktopIconsToggle')?.addEventListener('change', event => {
  settings.presentationHideDesktopIcons = event.currentTarget.checked;
  syncPreferenceControls();
  persistPreferences();
  if (settings.presentationMode) void syncPresentationDesktopIcons(settings.presentationHideDesktopIcons);
  showToast(settings.presentationHideDesktopIcons ? '开启演示护盾时将自动隐藏桌面图标，退出后自动恢复' : '演示护盾模式不再自动隐藏桌面图标');
});
document.querySelector('#desktopDblClickToggleIconsToggle')?.addEventListener('change', async event => {
  const enabled = event.currentTarget.checked;
  settings.desktopDblClickToggleIcons = enabled;
  syncPreferenceControls();
  persistPreferences();
  if (window.dockAPI?.setDesktopDblClickToggle) {
    const ok = await window.dockAPI.setDesktopDblClickToggle(enabled).catch(() => false);
    if (enabled && !ok) {
      showToast('双击桌面空白显隐图标仅在 Windows 正式版生效');
      return;
    }
  }
  showToast(enabled ? '已开启双击桌面空白处一键显隐桌面图标（零注入）' : '已关闭双击桌面空白处显隐桌面图标');
});
document.querySelector('#floatingLyricsToggle')?.addEventListener('change', event => {
  settings.floatingLyrics = event.currentTarget.checked;
  if (!settings.floatingLyrics) settings.floatingLyricsLocked = false;
  syncPreferenceControls();
  persistPreferences();
  renderFloatingLyrics();
  renderLyrics();
  if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
  showToast(settings.floatingLyrics ? '已开启独立悬浮桌面歌词胶囊' : '已关闭悬浮桌面歌词胶囊');
});
document.querySelector('#onlineLyricsEnabledToggle')?.addEventListener('change', event => {
  settings.onlineLyricsEnabled = event.currentTarget.checked;
  syncPreferenceControls();
  persistPreferences();
  void syncLyricsForCurrentTrack({ force: true });
  showToast(settings.onlineLyricsEnabled ? '已开启在线按需同步逐句 LRC 歌词（LRCLIB）' : '已关闭在线歌词拉取（仅使用本地 .lrc 与自定义歌词）');
});
document.querySelector('#pickLyricsDirBtn')?.addEventListener('click', async () => {
  if (!window.dockAPI?.pickTarget) { showToast('目录选择仅在桌面客户端可用'); return; }
  const picked = await window.dockAPI.pickTarget('folder').catch(() => null);
  if (!picked?.target) return;
  settings.localLyricsDir = safeTarget(picked.target);
  syncPreferenceControls();
  persistPreferences();
  void syncLyricsForCurrentTrack({ force: true });
  showToast(`已设置本地歌词目录：${settings.localLyricsDir}`);
});
document.querySelector('#clearLyricsDirBtn')?.addEventListener('click', () => {
  settings.localLyricsDir = '';
  syncPreferenceControls();
  persistPreferences();
  void syncLyricsForCurrentTrack({ force: true });
  showToast('已清除本地歌词目录');
});
for (const [id, min, max, unit] of [['floatingLyricsSize', 13, 28, 'px'], ['floatingLyricsOpacity', 35, 100, '%'], ['desktopWidgetScale', 80, 135, '%'], ['desktopWidgetOpacity', 35, 100, '%']]) {
  document.querySelector(`#${id}`)?.addEventListener('input', event => {
    settings[id] = Math.max(min, Math.min(max, Math.round(Number(event.currentTarget.value) || defaultSettings[id])));
    const out = document.querySelector(`#${id}Value`);
    if (out) out.textContent = `${settings[id]}${unit}`;
    applyDockPreferences();
    persistPreferences();
  });
}
document.querySelector('#desktopWidgetSkinSelect')?.addEventListener('change', event => {
  const val = ['glass', 'minimal', 'neon'].includes(event.currentTarget.value) ? event.currentTarget.value : 'glass';
  settings.desktopWidgetSkin = val;
  syncPreferenceControls();
  persistPreferences();
  renderDesktopWidgets();
  showToast(val === 'neon' ? '已切换小组件为赛博霓虹皮肤' : (val === 'minimal' ? '已切换小组件为极简无框大字风格' : '已切换小组件为液态玻璃风格'));
});
for (const key of ['desktopWidgets', 'desktopWidgetClock', 'desktopWidgetNotes', 'desktopWidgetPerf', 'desktopWidgetWeather', 'desktopWidgetCalendar', 'desktopWidgetMedia', 'desktopWidgetPomo', 'desktopWidgetsLocked']) {
  document.querySelector(`#${key}Toggle`)?.addEventListener('change', event => {
    settings[key] = event.currentTarget.checked;
    syncPreferenceControls();
    persistPreferences();
    renderDesktopWidgets();
    syncSystemInfoTimers();
    if (key === 'desktopWidgets') {
      if (!isTopBarWindow && !isMirrorDock) void window.dockAPI?.setDesktopWidgetsWindow?.(settings.desktopWidgets);
      if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
      showToast(settings.desktopWidgets ? '已开启独立桌面层极简小组件（可自由拖拽与 16px 吸附）' : '已关闭桌面小组件层');
    } else if (key === 'desktopWidgetsLocked') {
      showToast(settings.desktopWidgetsLocked ? '桌面小组件已锁定并启用鼠标穿透' : '已解锁桌面小组件，可直接拖动调整位置');
    } else if (key === 'desktopWidgetWeather' && settings.desktopWidgetWeather && settings.weatherCity) {
      void refreshWeather({ force: false, silent: true });
    } else if (key === 'desktopWidgetMedia' && !isSettingsWindow && !isMirrorDock) {
      void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
    }
  });
}
document.querySelector('#resetDesktopWidgetsPosBtn')?.addEventListener('click', () => {
  try { localStorage.removeItem(window.lumeDesktopWidgets?.WIDGET_LAYOUT_KEY || 'lume-dock-widget-layout-v1'); } catch {}
  desktopWidgetsCtrl?.resetLayout?.();
  persistPreferences();
  showToast('已重置全部桌面小组件位置为默认排布');
});
document.querySelector('#showDropShelfToggle')?.addEventListener('change', event => {
  settings.showDropShelf = event.currentTarget.checked;
  persistPreferences();
  renderDock();
  showToast(settings.showDropShelf ? '已在程序坞显示文件暂存中转架图标' : '已隐藏文件暂存中转架图标');
});
document.querySelector('#dynamicIconsToggle')?.addEventListener('change', event => {
  settings.dynamicIcons = event.currentTarget.checked;
  window.lumeDynamicIconsEnabled = settings.dynamicIcons;
  persistPreferences();
  renderDock();
});
document.querySelector('#wheelSwitchDesktopToggle')?.addEventListener('change', event => {
  settings.wheelSwitchDesktop = event.currentTarget.checked;
  persistPreferences();
});
document.querySelector('#iconShapeSelect')?.addEventListener('change', event => {
  const val = ['original', 'squircle', 'circle', 'custom'].includes(event.currentTarget.value) ? event.currentTarget.value : 'original';
  settings.iconShape = val;
  applyDockPreferences();
  syncPreferenceControls();
  persistPreferences();
});
document.querySelector('#clickSoundSelect')?.addEventListener('change', event => {
  const val = ['off', 'bubble', 'wood', 'click', 'pop', 'chime', 'custom'].includes(event.currentTarget.value) ? event.currentTarget.value : 'off';
  settings.clickSound = val;
  syncPreferenceControls();
  persistPreferences();
  if (val !== 'off') window.lumeSoundFx?.play?.(val, settings.customClickSoundData || '');
});
document.querySelector('#hoverSoundSelect')?.addEventListener('change', event => {
  const val = ['off', 'tick', 'bubble', 'wood', 'click', 'custom'].includes(event.currentTarget.value) ? event.currentTarget.value : 'off';
  settings.hoverSound = val;
  syncPreferenceControls();
  persistPreferences();
  if (val !== 'off') window.lumeSoundFx?.play?.(val, settings.customHoverSoundData || '', 0.65);
});
function bindCustomAudioPicker(kind, dataKey) {
  document.querySelector(`#custom${kind}SoundBtn`)?.addEventListener('click', () => document.querySelector(`#custom${kind}SoundFile`)?.click());
  document.querySelector(`#custom${kind}SoundTestBtn`)?.addEventListener('click', () => {
    window.lumeSoundFx?.play?.('custom', settings[dataKey] || '');
  });
  document.querySelector(`#custom${kind}SoundClearBtn`)?.addEventListener('click', () => {
    settings[dataKey] = '';
    syncPreferenceControls(); persistPreferences();
    showToast('已清除自定义音频');
  });
  document.querySelector(`#custom${kind}SoundFile`)?.addEventListener('change', event => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (file.size > 262144) { showToast('音频文件不能超过 256 KB，请使用短提示音'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const uri = String(reader.result || '').trim();
      if (!window.lumeSoundFx?.isSafeAudioDataUri?.(uri)) { showToast('不支持该音频格式，请选择 .wav / .mp3 / .ogg'); return; }
      settings[dataKey] = uri;
      syncPreferenceControls(); persistPreferences();
      window.lumeSoundFx?.play?.('custom', uri);
      showToast('已导入自定义音效');
    };
    reader.readAsDataURL(file);
  });
}
bindCustomAudioPicker('Click', 'customClickSoundData');
bindCustomAudioPicker('Hover', 'customHoverSoundData');

// 6-Tab Settings navigation + live cross-tab search
let activeSettingsTab = 'appearance';
try {
  const savedTab = sessionStorage.getItem('lume-settings-tab');
  if (['appearance', 'icons', 'motion', 'position', 'modules', 'apps'].includes(savedTab)) activeSettingsTab = savedTab;
} catch {}
function selectSettingsTab(tabId) {
  const valid = ['appearance', 'icons', 'motion', 'position', 'modules', 'apps'].includes(tabId) ? tabId : 'appearance';
  activeSettingsTab = valid;
  try { sessionStorage.setItem('lume-settings-tab', valid); } catch {}
  document.querySelectorAll('#settingsTabBar .settings-tab').forEach(btn => {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === valid));
  });
  document.querySelectorAll('#settingsTabBody .settings-tab-pane').forEach(pane => {
    pane.hidden = pane.dataset.tabPane !== valid;
  });
  if (valid === 'modules') void refreshSettingsTrayApps();
}
window.selectSettingsTab = selectSettingsTab;
selectSettingsTab(activeSettingsTab);
function applySettingsNavLayout() {
  const layout = settings.settingsNavLayout === 'horizontal' ? 'horizontal' : 'vertical';
  if (settingsPanel) settingsPanel.dataset.navLayout = layout;
  const tabBar = document.querySelector('#settingsTabBar');
  if (tabBar) tabBar.setAttribute('aria-orientation', layout);
  const isEn = activeLocale() === 'en-US';
  document.querySelectorAll('#settingsNavLayoutSwitch [data-nav-layout-btn]').forEach(btn => {
    const mode = btn.dataset.navLayoutBtn;
    const active = mode === layout;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    const tip = mode === 'horizontal'
      ? (isEn ? 'Top Horizontal Tabs' : '顶部横排导航')
      : (isEn ? 'Left Vertical Sidebar' : '左侧竖排侧边栏');
    btn.title = tip;
    btn.setAttribute('aria-label', tip);
  });
}
window.applySettingsNavLayout = applySettingsNavLayout;
applySettingsNavLayout();
document.querySelector('#settingsNavLayoutSwitch')?.addEventListener('click', event => {
  const btn = event.target.closest('[data-nav-layout-btn]');
  if (!btn) return;
  const next = btn.dataset.navLayoutBtn === 'horizontal' ? 'horizontal' : 'vertical';
  if (settings.settingsNavLayout === next) return;
  settings.settingsNavLayout = next;
  applySettingsNavLayout();
  persistPreferences();
});
document.querySelector('#settingsTabBar')?.addEventListener('click', event => {
  const btn = event.target.closest('.settings-tab[data-tab]');
  if (!btn) return;
  const searchEl = document.querySelector('#settingsSearchInput');
  if (searchEl && searchEl.value) { searchEl.value = ''; filterSettingsByQuery(''); }
  selectSettingsTab(btn.dataset.tab);
});
document.querySelector('#settingsTabBar')?.addEventListener('keydown', event => {
  const vertical = settings.settingsNavLayout !== 'horizontal';
  const nextKey = vertical ? 'ArrowDown' : 'ArrowRight';
  const prevKey = vertical ? 'ArrowUp' : 'ArrowLeft';
  const isNext = event.key === nextKey || event.key === 'ArrowRight' || event.key === 'ArrowDown';
  const isPrev = event.key === prevKey || event.key === 'ArrowLeft' || event.key === 'ArrowUp';
  if (!isNext && !isPrev && event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  const tabs = [...document.querySelectorAll('#settingsTabBar .settings-tab')];
  const idx = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
  if (idx < 0 || !tabs.length) return;
  const targetIdx = event.key === 'Home'
    ? 0
    : (event.key === 'End' ? tabs.length - 1 : (idx + (isNext ? 1 : -1) + tabs.length) % tabs.length);
  const next = tabs[targetIdx];
  if (next) { next.focus(); selectSettingsTab(next.dataset.tab); }
});
document.querySelector('#showSettingsInDockToggle')?.addEventListener('change', event => {
  settings.showSettingsInDock = event.currentTarget.checked;
  syncPreferenceControls();
  persistPreferences();
  renderDock();
  showToast(settings.showSettingsInDock
    ? '已在程序坞显示设置图标'
    : '已隐藏程序坞设置图标（右键程序坞随时可打开设置）');
});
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

function filterSettingsByQuery(raw) {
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
    panes.forEach(p => {
      p.classList.remove('is-search-empty-pane');
      p.hidden = p.dataset.tabPane !== activeSettingsTab;
      p.querySelectorAll('.is-search-hidden').forEach(n => n.classList.remove('is-search-hidden'));
      p.querySelectorAll('details[data-search-opened="1"]').forEach(d => {
        d.open = false;
        delete d.dataset.searchOpened;
      });
    });
    return;
  }
  body.classList.add('is-searching');
  let totalHits = 0;
  panes.forEach(pane => {
    pane.hidden = false;
    let paneHits = 0;
    const blocks = [...pane.querySelectorAll(':scope > .panel-column > .material-section, :scope > .panel-column > .adv-fold, :scope > .panel-column > .profile-section')];
    blocks.forEach(block => {
      const text = (block.textContent || '').toLowerCase();
      const matched = text.includes(q);
      block.classList.toggle('is-search-hidden', !matched);
      if (matched) {
        paneHits++;
        if (block.tagName === 'DETAILS' && !block.open) {
          block.open = true;
          block.dataset.searchOpened = '1';
        }
        // Also reveal any nested folds whose content matches the search term
        block.querySelectorAll('details.adv-fold').forEach(sub => {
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
    countEl.textContent = activeLocale() === 'en-US' ? `${totalHits}` : `${totalHits} 组`;
  }
}
document.querySelector('#settingsSearchInput')?.addEventListener('input', event => {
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
document.addEventListener('keydown', event => {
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
document.querySelector('#bossKeySelect')?.addEventListener('change', async event => {
  const prev = settings.bossKey || '';
  const next = event.currentTarget.value;
  if (window.dockAPI?.setBossKey) {
    const res = await window.dockAPI.setBossKey(next).catch(() => null);
    if (res && res.ok === false) {
      event.currentTarget.value = prev;
      showToast(res.message || '设置老板键失败');
      return;
    }
  }
  settings.bossKey = next;
  persistPreferences();
  showToast(next ? `已启用全局老板键：${next.replace('CommandOrControl', 'Ctrl')}` : '已关闭全局老板键');
});
document.querySelector('#clipboardHistoryToggle')?.addEventListener('change', async event => {
  const enabled = event.currentTarget.checked;
  settings.clipboardHistory = enabled;
  const clearBtn = document.querySelector('#clearClipboardBtn');
  if (clearBtn) clearBtn.hidden = !enabled;
  persistPreferences();
  await window.dockAPI?.setClipboardHistory?.(enabled).catch(() => null);
  showToast(enabled ? '已开启纯内存剪贴板历史（启动台输入 cb 检索）' : '已关闭并清空内存剪贴板历史');
});
document.querySelector('#clearClipboardBtn')?.addEventListener('click', async () => {
  await window.dockAPI?.clearClipboardHistory?.().catch(() => null);
  showToast('已清空内存剪贴板历史');
});
document.querySelector('#customSearchEnginesInput')?.addEventListener('input', event => {
  settings.customSearchEngines = String(event.currentTarget.value || '').slice(0, 4000);
  persistPreferences();
});
document.querySelector('#quickBookmarksInput')?.addEventListener('input', event => {
  settings.quickBookmarks = String(event.currentTarget.value || '').slice(0, 4000);
  persistPreferences();
});
document.querySelector('#quickSnippetsInput')?.addEventListener('input', event => {
  settings.quickSnippets = String(event.currentTarget.value || '').slice(0, 6000);
  persistPreferences();
});
document.querySelector('#customActionsInput')?.addEventListener('input', event => {
  settings.customActions = String(event.currentTarget.value || '').slice(0, 4000);
  persistPreferences();
});
document.querySelector('#winSnapHotkeysToggle')?.addEventListener('change', async event => {
  const enabled = event.currentTarget.checked;
  if (window.dockAPI?.setWindowSnapHotkeys) {
    const res = await window.dockAPI.setWindowSnapHotkeys(enabled).catch(() => null);
    if (res && res.ok === false) {
      event.currentTarget.checked = !enabled;
      showToast(res.message || '设置全局窗口分屏热键失败');
      return;
    }
    settings.winSnapHotkeys = enabled;
    persistPreferences();
    showToast(res?.message || (enabled ? '已启用全局分屏热键 Ctrl+Alt+←/→/↑/↓' : '已关闭全局分屏热键'));
    return;
  }
  settings.winSnapHotkeys = enabled;
  persistPreferences();
});
document.querySelector('#snapZonesToggle')?.addEventListener('change', async event => {
  settings.snapZonesEnabled = event.currentTarget.checked;
  syncPreferenceControls();
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) {
    await window.dockAPI?.setSnapZones?.(settings.snapZonesEnabled, settings.snapZonesLayout || 'code-browse', settings.snapZonesRatio || 65).catch(() => null);
  }
  showToast(settings.snapZonesEnabled ? '已开启按住 Shift 拖拽窗口显示液态玻璃分屏热区' : '已关闭 Shift 拖拽玻璃分屏热区');
});
document.querySelector('#snapZonesLayoutSelect')?.addEventListener('change', async event => {
  const allowed = ['code-browse', 'thirds', 'ultrawide-3', 'quad', 'stack-2', 'stack-3'];
  const val = allowed.includes(event.currentTarget.value) ? event.currentTarget.value : 'code-browse';
  settings.snapZonesLayout = val;
  syncPreferenceControls();
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) {
    await window.dockAPI?.setSnapZones?.(settings.snapZonesEnabled, val, settings.snapZonesRatio || 65).catch(() => null);
  }
  showToast('已更新 Shift 拖拽分屏热区布局');
});
document.querySelector('#snapZonesRatio')?.addEventListener('input', async event => {
  settings.snapZonesRatio = Math.max(40, Math.min(80, Math.round(Number(event.currentTarget.value) || 65)));
  const out = document.querySelector('#snapZonesRatioValue');
  if (out) out.textContent = `${settings.snapZonesRatio}%`;
  persistPreferences();
  if (!isTopBarWindow && !isMirrorDock) {
    await window.dockAPI?.setSnapZones?.(settings.snapZonesEnabled, settings.snapZonesLayout || 'code-browse', settings.snapZonesRatio).catch(() => null);
  }
});

async function refreshShortcutStatus() {
  const listEl = document.querySelector('#shortcutStatusList');
  if (!listEl) return;
  const isEn = activeLocale() === 'en-US';
  let rows = null;
  if (window.dockAPI?.getShortcutStatus) {
    rows = await window.dockAPI.getShortcutStatus().catch(() => null);
  }
  if (!Array.isArray(rows) || !rows.length) {
    rows = [
      { id: 'launcher', label: isEn ? 'App Launcher' : '全部应用启动台', accelerator: (settings.launcherShortcut || '未启用').replace('CommandOrControl', 'Ctrl'), status: settings.launcherShortcut ? 'registered' : 'disabled', detail: '' },
      { id: 'boss', label: isEn ? 'Global Boss Key' : '老板键（瞬间隐藏/恢复）', accelerator: (settings.bossKey || '未启用').replace('CommandOrControl', 'Ctrl'), status: settings.bossKey ? 'registered' : 'disabled', detail: '' },
      { id: 'clipboard', label: isEn ? 'Clipboard 2.0 Popover' : '剪贴板 2.0 独立浮窗', accelerator: (settings.clipboardShortcut || '未启用').replace('CommandOrControl', 'Ctrl'), status: settings.clipboardShortcut ? 'registered' : 'disabled', detail: '' },
      { id: 'winsnap', label: isEn ? 'Window Snap & Cross-Monitor' : '全局窗口分屏与跨屏扔窗', accelerator: 'Ctrl+Alt+←/→/↑/↓ (+Shift)', status: settings.winSnapHotkeys ? 'registered' : 'disabled', detail: '' },
      { id: 'slots', label: isEn ? 'Pinned Slots 1–9' : '固定应用槽位 1–9 速启', accelerator: settings.slotShortcutMode === 'off' ? (isEn ? 'Off' : '未启用') : `${settings.slotShortcutMode.toUpperCase()} + 1..9`, status: settings.slotShortcutMode && settings.slotShortcutMode !== 'off' ? 'registered' : 'disabled', detail: '' },
    ];
  }
  listEl.replaceChildren();
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'shortcut-status-row';
    row.setAttribute('role', 'listitem');
    row.title = r.detail || '';
    const lbl = document.createElement('span');
    lbl.textContent = r.label;
    const st = r.status === 'registered' ? 'registered' : (r.status === 'conflict' ? 'conflict' : 'disabled');
    const code = document.createElement('code');
    const rawAcc = String(r.accelerator || '').trim();
    code.textContent = (st === 'disabled' && (!rawAcc || rawAcc === '未启用' || rawAcc === 'Off')) ? '—' : (rawAcc || '—');
    const pill = document.createElement('span');
    pill.className = `shortcut-pill is-${st}`;
    pill.textContent = st === 'registered'
      ? (isEn ? 'Active' : '已生效')
      : (st === 'conflict' ? (isEn ? 'Conflict' : '有冲突') : (isEn ? 'Off' : '未启用'));
    row.append(lbl, code, pill);
    listEl.appendChild(row);
  }
}
document.querySelector('#refreshShortcutStatusBtn')?.addEventListener('click', () => {
  void refreshShortcutStatus();
  showToast('已刷新全局快捷键注册与冲突状态');
});
if (isSettingsWindow || document.querySelector('#shortcutStatusList')) {
  void refreshShortcutStatus();
}
document.querySelector('#clipboardShortcutSelect')?.addEventListener('change', async event => {
  const prev = settings.clipboardShortcut || '';
  const next = event.currentTarget.value;
  if (window.dockAPI?.setClipboardShortcut) {
    const res = await window.dockAPI.setClipboardShortcut(next).catch(() => null);
    if (res && res.ok === false) {
      event.currentTarget.value = prev;
      showToast(res.message || '设置剪贴板浮窗快捷键失败');
      return;
    }
  }
  settings.clipboardShortcut = next;
  persistPreferences();
  showToast(next ? `已启用剪贴板 2.0 独立浮窗快捷键：${next.replace('CommandOrControl', 'Ctrl')}` : '已关闭剪贴板独立浮窗快捷键');
});
document.querySelector('#glassTextureSelect')?.addEventListener('change', event => {
  const val = ['none', 'aurora', 'sunset', 'ocean', 'cyber', 'paper', 'custom'].includes(event.currentTarget.value) ? event.currentTarget.value : 'none';
  settings.glassTexture = val;
  if (val !== 'none' && settings.hideDockBackground) settings.hideDockBackground = false;
  applyDockPreferences();
  applyGlassSettings();
  syncPreferenceControls();
  persistPreferences();
});
for (const key of ['dockGradStart', 'dockGradEnd']) {
  document.querySelector(`#${key}`)?.addEventListener('input', event => {
    const hex = String(event.currentTarget.value || '').toUpperCase();
    if (/^#[A-F\d]{6}$/.test(hex)) {
      settings[key] = hex;
      applyDockPreferences();
      persistPreferences();
    }
  });
}
document.querySelector('#dockGradAngle')?.addEventListener('input', event => {
  settings.dockGradAngle = Math.max(0, Math.min(360, Math.round(Number(event.currentTarget.value) || 135)));
  const out = document.querySelector('#dockGradAngleValue');
  if (out) out.textContent = `${settings.dockGradAngle}°`;
  applyDockPreferences();
  persistPreferences();
});
document.querySelector('#autoProfileSwitchToggle')?.addEventListener('change', event => {
  settings.autoProfileSwitch = event.currentTarget.checked;
  persistPreferences();
  showToast(settings.autoProfileSwitch ? '已开启按前景软件自动切换场景' : '已关闭自动场景切换');
});
document.querySelector('#profileMatchAppsInput')?.addEventListener('input', event => {
  const rule = boundedString(event.currentTarget.value, 200);
  const nextProfiles = {
    activeId: profileState.activeId,
    list: profileState.list.map(p => p.id === profileState.activeId ? { ...p, matchApps: rule } : p),
  };
  if (writeSharedState([[PROFILES_KEY, JSON.stringify(nextProfiles)]])) {
    profileState = nextProfiles;
  }
});
const THEME_SHOWCASE_URL = 'https://github.com/Mark-shuai/lume-dock-windows/issues/2';
function openThemeShowcase() {
  if (window.dockAPI?.openTarget) {
    void window.dockAPI.openTarget(THEME_SHOWCASE_URL);
  } else {
    window.open(THEME_SHOWCASE_URL, '_blank', 'noopener');
  }
}
document.querySelector('#themeShowcaseBtn')?.addEventListener('click', openThemeShowcase);
document.querySelector('#themeCodeGalleryLink')?.addEventListener('click', openThemeShowcase);
document.querySelector('#copyThemeCodeBtn')?.addEventListener('click', async () => {
  const code = window.themeShare?.encodeThemeCode?.(settings);
  if (!code) { showToast('无法生成主题分享码'); return; }
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(code);
  } catch {}
  showToast('已复制主题分享码（不含本机软件路径），可直接发给好友一键导入');
});
const themeCodeDialog = document.querySelector('#themeCodeDialog');
const themeCodeInput = document.querySelector('#themeCodeInput');
document.querySelector('#importThemeCodeBtn')?.addEventListener('click', () => {
  if (!themeCodeDialog || !themeCodeInput) return;
  themeCodeInput.value = '';
  themeCodeDialog.showModal();
  themeCodeInput.focus();
});
document.querySelector('#themeCodeForm')?.addEventListener('submit', (event) => {
  if (event.submitter?.value === 'cancel') return;
  event.preventDefault();
  const res = window.themeShare?.decodeThemeCode?.(themeCodeInput?.value || '');
  if (!res?.ok) {
    showToast(res?.message || '主题分享码无效');
    return;
  }
  Object.assign(settings, res.patch);
  settings = normalizeSettings(settings);
  applyTheme();
  applyGlassSettings();
  applyDockPreferences({ forceLayout: true });
  syncPreferenceControls();
  document.body.classList.toggle('no-magnify', !settings.magnify);
  if (!isTopBarWindow && !isMirrorDock) void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
  renderDock();
  persistPreferences();
  themeCodeDialog?.close();
  showToast(`已成功导入主题分享码（同步 ${res.count} 项外观与动效）`);
});

// === v0.29.0: .lumepack Full Desk-Setup Skin Bundle Export & Import (Zero Personal Paths) ===
function sanitizeCustomIconsForLumePack() {
  const raw = customIconStore.export();
  const flat = flattenPinnedApps(items);
  const out = [];
  for (const rec of raw) {
    if (!rec || typeof rec.icon !== 'string' || !Array.isArray(rec.keys)) continue;
    const safeKeys = new Set();
    for (const k of rec.keys) {
      if (typeof k !== 'string' || !k) continue;
      if (k.startsWith('item:')) { safeKeys.add(k); continue; }
      const base = exeBasename(k);
      if (base && base.length <= 64) {
        safeKeys.add(base);
        const stem = base.replace(/\.(?:exe|lnk|appref-ms|url)$/i, '');
        if (stem) safeKeys.add(stem);
      }
    }
    for (const app of flat) {
      const appKeys = window.customIcons?.keysFor?.(app) || [];
      if (appKeys.some(ak => rec.keys.includes(ak))) {
        const cleanName = boundedString(app.name, 48).toLowerCase();
        if (cleanName) safeKeys.add(cleanName);
      }
    }
    if (safeKeys.size > 0) out.push({ keys: [...safeKeys].slice(0, 12), icon: rec.icon });
  }
  return out.slice(0, 64);
}

function applyLumePackIcons(packIcons) {
  if (!Array.isArray(packIcons) || !packIcons.length) return 0;
  const prevSnapshot = customIconStore.export();
  const flat = flattenPinnedApps(items);
  let applied = 0;
  const builtinOnly = [];
  for (const rec of packIcons) {
    if (!rec || typeof rec.icon !== 'string' || !Array.isArray(rec.keys) || !rec.keys.length) continue;
    const keySet = new Set(rec.keys.map(k => String(k || '').trim().toLowerCase()).filter(Boolean));
    let matchedAny = false;
    for (const app of flat) {
      const itemKey = `item:${String(app.id || '').toLowerCase()}`;
      const base = exeBasename(app.target || '');
      const stem = base.replace(/\.(?:exe|lnk|appref-ms|url)$/i, '');
      const nameKey = String(app.name || '').trim().toLowerCase();
      if (keySet.has(itemKey) || (base && keySet.has(base)) || (stem && keySet.has(stem)) || (nameKey && keySet.has(nameKey))) {
        try { customIconStore.set(app, rec.icon); applied++; matchedAny = true; } catch {}
      }
    }
    const itemKeys = [...keySet].filter(k => k.startsWith('item:'));
    if (!matchedAny && itemKeys.length) {
      builtinOnly.push({ keys: itemKeys, icon: rec.icon });
    }
  }
  if (builtinOnly.length) {
    try { customIconStore.import(builtinOnly); applied += builtinOnly.length; } catch {}
  }
  if (applied > 0) {
    try { localStorage.setItem(ICON_PACK_BACKUP_KEY, JSON.stringify({ savedAt: Date.now(), records: prevSnapshot })); } catch {}
  }
  return applied;
}

document.querySelector('#exportLumePackBtn')?.addEventListener('click', async () => {
  if (!window.dockAPI?.exportLumePack) { showToast('.lumepack 导出仅在桌面客户端可用'); return; }
  const code = window.themeShare?.encodeThemeCode?.(settings);
  const decoded = code ? window.themeShare?.decodeThemeCode?.(code) : null;
  const themeSettings = decoded?.ok ? decoded.patch : {};
  const activeProf = profileState.list.find(p => p.id === profileState.activeId);
  const payload = {
    name: activeProf?.name ? `Lume-${activeProf.name}` : 'Lume-Desk-Setup',
    author: 'Lume Dock User',
    themeSettings,
    backdropDataUrl: settings.dockBgImage || '',
    clickSoundDataUrl: settings.customClickSoundData || '',
    hoverSoundDataUrl: settings.customHoverSoundData || '',
    customIcons: sanitizeCustomIconsForLumePack(),
  };
  try {
    const res = await window.dockAPI.exportLumePack(payload);
    if (!res || res.canceled) return;
    if (!res.ok) { showToast(res.message || '导出 .lumepack 失败'); return; }
    const kb = Math.max(1, Math.round((Number(res.bytes) || 0) / 1024));
    showToast(`已导出 .lumepack 整套皮肤包（${kb} KB，零隐私路径）`);
    if (res.path) void window.dockAPI?.revealTarget?.(res.path);
  } catch {
    showToast('导出 .lumepack 失败，请重试');
  }
});

document.querySelector('#importLumePackBtn')?.addEventListener('click', async () => {
  if (!window.dockAPI?.importLumePack) { showToast('.lumepack 导入仅在桌面客户端可用'); return; }
  try {
    const res = await window.dockAPI.importLumePack();
    if (!res || res.canceled) return;
    if (!res.ok) { showToast(res.message || '导入 .lumepack 失败'); return; }
    recordTimeMachineAuto('导入 .lumepack 前');
    const patch = res.themeSettings && typeof res.themeSettings === 'object' ? res.themeSettings : {};
    Object.assign(settings, patch);
    if (typeof res.backdropDataUrl === 'string' && res.backdropDataUrl.startsWith('data:image/')) {
      settings.dockBgImage = res.backdropDataUrl;
    }
    if (typeof res.clickSoundDataUrl === 'string' && res.clickSoundDataUrl.startsWith('data:audio/')) {
      settings.customClickSoundData = res.clickSoundDataUrl;
      settings.clickSound = 'custom';
    }
    if (typeof res.hoverSoundDataUrl === 'string' && res.hoverSoundDataUrl.startsWith('data:audio/')) {
      settings.customHoverSoundData = res.hoverSoundDataUrl;
      settings.hoverSound = 'custom';
    }
    settings = normalizeSettings(settings);
    const iconCount = applyLumePackIcons(res.customIcons);
    applyTheme();
    applyGlassSettings();
    applyDockPreferences({ forceLayout: true });
    syncPreferenceControls();
    document.body.classList.toggle('no-magnify', !settings.magnify);
    if (!isTopBarWindow && !isMirrorDock) void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
    renderDock();
    persistPreferences();
    void window.dockAPI?.notifySharedState?.({ source: window.dockAPI?.getWindowLabel?.() || 'settings' });
    showToast(`已应用 .lumepack 皮肤包「${res.name || '社区皮肤'}」${iconCount > 0 ? `（含 ${iconCount} 枚自定义图标，已自动备份原图标）` : ''}`);
  } catch {
    showToast('导入 .lumepack 失败，请确认文件完整');
  }
});

// === v0.29.0: Workspace Layout Templates & Window Position Snapshots ===
function readWindowSnapshots() {
  const raw = readJSON(WINDOW_SNAPSHOTS_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(s => s && typeof s === 'object' && typeof s.id === 'string')
    .map(s => {
      const entries = Array.isArray(s.entries) ? s.entries : (Array.isArray(s.windows) ? s.windows : []);
      return entries.length ? { id: s.id, name: String(s.name || '布局快照'), savedAt: Number(s.savedAt) || 0, entries } : null;
    })
    .filter(Boolean)
    .slice(0, 8);
}

function saveWindowSnapshots(list) {
  const clean = Array.isArray(list) ? list.slice(0, 8) : [];
  try { localStorage.setItem(WINDOW_SNAPSHOTS_KEY, JSON.stringify(clean)); } catch {}
  renderWindowSnapshots();
}

async function applyWorkspaceLayoutById(layoutId) {
  if (!layoutId || !window.dockAPI?.applyWorkspaceLayout) {
    showToast('工作区自动排版仅在桌面客户端可用');
    return;
  }
  const res = await window.dockAPI.applyWorkspaceLayout(layoutId).catch(() => null);
  if (res?.message) showToast(res.message);
  else showToast(res?.ok ? '已应用工作区窗口排版' : '当前没有可排布的桌面窗口');
}

async function captureAndSaveWindowSnapshot() {
  if (!window.dockAPI?.captureWindowSnapshot) { showToast('窗口布局快照仅在桌面客户端可用'); return null; }
  const windows = await window.dockAPI.captureWindowSnapshot().catch(() => []);
  if (!Array.isArray(windows) || !windows.length) {
    showToast('未检测到可保存的常规桌面窗口');
    return null;
  }
  const now = new Date();
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const sampleApps = [...new Set(windows.map(w => w.appName).filter(Boolean))].slice(0, 2).join(' + ');
  const snap = {
    id: `ws-${Date.now().toString(36)}`,
    name: sampleApps ? `${sampleApps} (${hhmm})` : `桌面布局 ${hhmm}`,
    savedAt: Date.now(),
    entries: windows.slice(0, 24),
  };
  const next = [snap, ...readWindowSnapshots()].slice(0, 8);
  saveWindowSnapshots(next);
  showToast(`已保存窗口布局快照「${snap.name}」（共 ${snap.entries.length} 个窗口）`);
  return snap;
}

async function restoreWindowSnapshotById(id) {
  const target = readWindowSnapshots().find(s => s.id === id);
  if (!target || !window.dockAPI?.restoreWindowSnapshot) { showToast('未找到该布局快照'); return; }
  const res = await window.dockAPI.restoreWindowSnapshot(target.entries).catch(() => null);
  showToast(res?.message || `已尝试恢复「${target.name}」窗口位置`);
}

function renderWindowSnapshots() {
  const listEl = document.querySelector('#windowSnapshotsList');
  const emptyEl = document.querySelector('#windowSnapshotsEmpty');
  if (!listEl) return;
  const snaps = readWindowSnapshots();
  listEl.replaceChildren();
  if (emptyEl) emptyEl.hidden = snaps.length > 0;
  for (const snap of snaps) {
    const row = document.createElement('div');
    row.className = 'ws-snapshot-row';
    row.setAttribute('role', 'listitem');
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = snap.name;
    const isEn = activeLocale() === 'en-US';
    const meta = document.createElement('small');
    meta.textContent = isEn
      ? `${snap.entries.length} window${snap.entries.length > 1 ? 's' : ''} · ${snap.entries.slice(0, 3).map(w => w.appName).filter(Boolean).join(' / ')}`
      : `${snap.entries.length} 个窗口 · ${snap.entries.slice(0, 3).map(w => w.appName).filter(Boolean).join(' / ')}`;
    info.append(title, meta);
    const acts = document.createElement('div');
    acts.className = 'ws-snapshot-acts';
    const restoreBtn = document.createElement('button');
    restoreBtn.type = 'button';
    restoreBtn.className = 'text-button primary-link';
    restoreBtn.textContent = isEn ? 'Restore' : '恢复';
    restoreBtn.addEventListener('click', () => void restoreWindowSnapshotById(snap.id));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-button';
    delBtn.textContent = isEn ? 'Delete' : '删除';
    delBtn.addEventListener('click', () => {
      saveWindowSnapshots(readWindowSnapshots().filter(s => s.id !== snap.id));
      showToast('已删除该窗口布局快照');
    });
    acts.append(restoreBtn, delBtn);
    row.append(info, acts);
    listEl.appendChild(row);
  }
}

document.querySelectorAll('[data-ws-layout]').forEach(btn => {
  btn.addEventListener('click', () => {
    const layoutId = btn.dataset.wsLayout;
    if (typeof closeAllStatusFlyouts === 'function' && btn.closest('.status-flyout')) closeAllStatusFlyouts();
    void applyWorkspaceLayoutById(layoutId);
  });
});
document.querySelector('#captureSnapshotBtn')?.addEventListener('click', () => void captureAndSaveWindowSnapshot());
document.querySelector('#tbSaveSnapBtn')?.addEventListener('click', () => {
  if (typeof closeAllStatusFlyouts === 'function') closeAllStatusFlyouts();
  void captureAndSaveWindowSnapshot();
});
renderWindowSnapshots();

// === v0.32.0: One-Click Workspace Scenes Engine ===
let scenePickedTargets = [];
function renderWorkspaceScenePicker() {
  const picker = document.querySelector('#wsSceneTargetPicker');
  if (!picker) return;
  const pinned = flattenPinnedApps(items).filter(app => app && app.target);
  picker.replaceChildren();
  if (!pinned.length) {
    const empty = document.createElement('small');
    empty.className = 'ws-scene-pick-hint';
    empty.textContent = activeLocale() === 'en-US' ? 'Pin apps to Dock first to add them to a scene.' : '请先在程序坞固定常用应用后再创建场景。';
    picker.appendChild(empty);
    return;
  }
  for (const app of pinned) {
    const idx = scenePickedTargets.indexOf(app.target);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `ws-scene-chip${idx >= 0 ? ' is-selected' : ''}`;
    chip.dataset.sceneTarget = app.target;
    chip.setAttribute('aria-pressed', String(idx >= 0));
    if (idx >= 0) {
      const badge = document.createElement('span');
      badge.className = 'ws-scene-chip-idx';
      badge.textContent = String(idx + 1);
      chip.appendChild(badge);
    }
    const label = document.createElement('span');
    label.textContent = app.name || app.target;
    chip.appendChild(label);
    chip.addEventListener('click', () => {
      const cur = scenePickedTargets.indexOf(app.target);
      if (cur >= 0) {
        scenePickedTargets.splice(cur, 1);
      } else {
        if (scenePickedTargets.length >= 4) {
          showToast(activeLocale() === 'en-US' ? 'Select up to 4 apps per scene' : '每个场景最多绑定 4 个应用');
          return;
        }
        scenePickedTargets.push(app.target);
      }
      renderWorkspaceScenePicker();
    });
    picker.appendChild(chip);
  }
}

async function runWorkspaceSceneById(id) {
  if (!window.lumeWorkspaceScenes) return;
  const scene = window.lumeWorkspaceScenes.listScenes().find(s => s.id === id);
  if (!scene) { showToast('未找到该工作区场景'); return; }
  if (!window.dockAPI?.runWorkspaceScene) {
    showToast(`场景「${scene.name}」仅在桌面客户端可用`);
    return;
  }
  const res = await window.dockAPI.runWorkspaceScene(scene.targets, scene.layoutId, scene.ratio).catch(() => null);
  showToast(res?.message || `已启动工作区场景「${scene.name}」`);
}

function renderWorkspaceScenes() {
  const listEl = document.querySelector('#workspaceScenesList');
  const emptyEl = document.querySelector('#workspaceScenesEmpty');
  if (!listEl || !window.lumeWorkspaceScenes) return;
  const scenes = window.lumeWorkspaceScenes.listScenes();
  listEl.replaceChildren();
  if (emptyEl) emptyEl.hidden = scenes.length > 0;
  const isEn = activeLocale() === 'en-US';
  const pinnedByTarget = new Map(flattenPinnedApps(items).map(a => [a.target, a.name]));
  for (const scene of scenes) {
    const row = document.createElement('div');
    row.className = 'ws-scene-row';
    row.setAttribute('role', 'listitem');
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = scene.name;
    const names = scene.targets.map(t => pinnedByTarget.get(t) || t.split(/[\\/]/).pop() || t).slice(0, 4).join(' + ');
    const ratioNote = (scene.layoutId === 'code-browse' || scene.layoutId === 'stack-2') ? ` ${scene.ratio}%` : '';
    const meta = document.createElement('small');
    meta.textContent = `${window.lumeWorkspaceScenes.layoutLabel(scene.layoutId, isEn)}${ratioNote} · ${names}`;
    info.append(title, meta);
    const acts = document.createElement('div');
    acts.className = 'ws-scene-acts';
    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'text-button primary-link';
    runBtn.textContent = isEn ? 'Launch' : '一键启动';
    runBtn.addEventListener('click', () => void runWorkspaceSceneById(scene.id));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-button';
    delBtn.textContent = isEn ? 'Delete' : '删除';
    delBtn.addEventListener('click', () => {
      window.lumeWorkspaceScenes.removeScene(scene.id);
      renderWorkspaceScenes();
      showToast(`已删除工作区场景「${scene.name}」`);
    });
    acts.append(runBtn, delBtn);
    row.append(info, acts);
    listEl.appendChild(row);
  }
}

(() => {
  const form = document.querySelector('#workspaceSceneForm');
  const toggleBtn = document.querySelector('#toggleSceneComposerBtn');
  const cancelBtn = document.querySelector('#wsSceneCancelBtn');
  const nameInput = document.querySelector('#wsSceneNameInput');
  const layoutSelect = document.querySelector('#wsSceneLayoutSelect');
  const ratioWrap = document.querySelector('#wsSceneRatioWrap');
  const ratioInput = document.querySelector('#wsSceneRatioInput');
  const ratioVal = document.querySelector('#wsSceneRatioVal');
  if (!form || !toggleBtn) return;
  const syncRatioVisibility = () => {
    const val = layoutSelect?.value || 'code-browse';
    if (ratioWrap) ratioWrap.hidden = val !== 'code-browse' && val !== 'stack-2';
    if (ratioVal && ratioInput) ratioVal.textContent = `${ratioInput.value}%`;
  };
  toggleBtn.addEventListener('click', () => {
    const opening = form.hidden;
    form.hidden = !opening;
    if (opening) {
      scenePickedTargets = flattenPinnedApps(items).slice(0, 2).map(a => a.target).filter(Boolean);
      if (nameInput) { nameInput.value = ''; nameInput.focus(); }
      syncRatioVisibility();
      renderWorkspaceScenePicker();
    }
  });
  cancelBtn?.addEventListener('click', () => { form.hidden = true; });
  layoutSelect?.addEventListener('change', syncRatioVisibility);
  ratioInput?.addEventListener('input', syncRatioVisibility);
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!window.lumeWorkspaceScenes) return;
    const name = String(nameInput?.value || '').trim();
    if (!name) {
      showToast(activeLocale() === 'en-US' ? 'Please enter a scene name' : '请先输入场景名称');
      nameInput?.focus();
      return;
    }
    if (!scenePickedTargets.length) {
      showToast(activeLocale() === 'en-US' ? 'Select at least 1 app for this scene' : '请至少勾选 1 个应用');
      return;
    }
    window.lumeWorkspaceScenes.upsertScene({
      name,
      layoutId: layoutSelect?.value || 'code-browse',
      ratio: Number(ratioInput?.value) || 65,
      targets: [...scenePickedTargets],
    });
    form.hidden = true;
    renderWorkspaceScenes();
    showToast(`已保存工作区场景「${name}」（可在启动台输入「场景」一键唤起）`);
  });
})();
renderWorkspaceScenes();

// === v0.31.0: Offline Config Time Machine (5-Slot Auto Rollback) & Desk Setup Share Poster ===
function recordTimeMachineAuto(label = '自动备份') {
  if (!window.lumeTimeMachine?.recordSnapshot) return;
  window.lumeTimeMachine.recordSnapshot(settings, label);
  renderTimeMachineList();
}

function restoreTimeMachineSnapshot(entry) {
  if (!entry || !entry.settings) return;
  settings = normalizeSettings({ ...settings, ...entry.settings });
  applyTheme();
  applyGlassSettings();
  applyDockPreferences({ forceLayout: true });
  syncPreferenceControls();
  document.body.classList.toggle('no-magnify', !settings.magnify);
  if (!isTopBarWindow && !isMirrorDock) {
    void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
    void window.dockAPI?.setDesktopWidgetsWindow?.(Boolean(settings.desktopWidgets));
  }
  renderDock();
  persistPreferences();
  showToast(`已从时光机还原「${entry.label}」时的配置`);
}

function renderTimeMachineList() {
  const listEl = document.querySelector('#timeMachineList');
  const emptyEl = document.querySelector('#timeMachineEmpty');
  if (!listEl || !window.lumeTimeMachine) return;
  const snaps = window.lumeTimeMachine.listSnapshots();
  listEl.replaceChildren();
  if (emptyEl) emptyEl.hidden = snaps.length > 0;
  const isEn = activeLocale() === 'en-US';
  for (const snap of snaps) {
    const row = document.createElement('div');
    row.className = 'tm-row';
    row.setAttribute('role', 'listitem');
    const meta = document.createElement('div');
    meta.className = 'tm-meta';
    const dot = document.createElement('span');
    dot.className = 'tm-dot';
    dot.style.background = snap.accentColor || '#0A84FF';
    const copy = document.createElement('div');
    copy.className = 'tm-copy';
    const strong = document.createElement('strong');
    strong.textContent = snap.label;
    const small = document.createElement('small');
    small.textContent = `${window.lumeTimeMachine.formatSnapshotTime(snap.createdAt, activeLocale())} · ${snap.theme} / ${snap.glassStyle}`;
    copy.append(strong, small);
    meta.append(dot, copy);
    const acts = document.createElement('div');
    acts.className = 'tm-actions';
    const restBtn = document.createElement('button');
    restBtn.type = 'button';
    restBtn.className = 'text-button primary-link';
    restBtn.textContent = isEn ? 'Restore' : '还原';
    restBtn.addEventListener('click', () => restoreTimeMachineSnapshot(snap));
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'text-button';
    delBtn.textContent = '×';
    delBtn.title = isEn ? 'Remove' : '移除';
    delBtn.addEventListener('click', () => {
      window.lumeTimeMachine.removeSnapshot(snap.id);
      renderTimeMachineList();
    });
    acts.append(restBtn, delBtn);
    row.append(meta, acts);
    listEl.appendChild(row);
  }
}
document.querySelector('#saveTimeMachineBtn')?.addEventListener('click', () => {
  const activeProf = profileState.list.find(p => p.id === profileState.activeId);
  recordTimeMachineAuto(`手动备份 · ${activeProf?.name || '当前桌搭'}`);
  showToast('已存入配置时光机（最多保留最近 5 份回滚点）');
});
renderTimeMachineList();

let lastRenderedShareCardPng = '';
function refreshShareCardPreview() {
  const canvas = document.querySelector('#shareCardCanvas');
  const titleInput = document.querySelector('#shareCardTitleInput');
  if (!canvas || !window.lumeShareCard) return '';
  const code = window.themeShare?.encodeThemeCode?.(settings) || '';
  const title = boundedString(titleInput?.value || '', 32) || 'My Lume Dock Setup';
  lastRenderedShareCardPng = window.lumeShareCard.renderShareCardCanvas(canvas, settings, code, title) || '';
  return lastRenderedShareCardPng;
}
document.querySelector('#generateShareCardBtn')?.addEventListener('click', () => {
  const dlg = document.querySelector('#shareCardDialog');
  if (!dlg) return;
  const titleInput = document.querySelector('#shareCardTitleInput');
  if (titleInput && !titleInput.value) {
    const activeProf = profileState.list.find(p => p.id === profileState.activeId);
    titleInput.value = activeProf?.name ? `Lume Dock · ${activeProf.name}` : '我的 Lume Dock 桌搭';
  }
  refreshShareCardPreview();
  if (!dlg.open) dlg.showModal();
});
document.querySelector('#shareCardTitleInput')?.addEventListener('input', () => refreshShareCardPreview());
document.querySelector('#copyShareCardCodeBtn')?.addEventListener('click', async () => {
  const code = window.themeShare?.encodeThemeCode?.(settings) || '';
  if (!code) return;
  try {
    if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(code);
    else await navigator.clipboard.writeText(code);
    showToast('已复制 LUME1 主题分享码');
  } catch {}
});
document.querySelector('#saveShareCardPngBtn')?.addEventListener('click', async () => {
  const png = refreshShareCardPreview();
  if (!png) return;
  const titleInput = document.querySelector('#shareCardTitleInput');
  const name = boundedString(titleInput?.value || 'lume-dock-setup', 32) || 'lume-dock-setup';
  if (window.dockAPI?.saveShareCardPng) {
    const res = await window.dockAPI.saveShareCardPng(png, name).catch(() => null);
    if (res?.canceled) return;
    if (res?.ok) {
      showToast(res.message || '已保存高清桌搭分享海报卡片');
      if (res.path) void window.dockAPI?.revealTarget?.(res.path);
      return;
    }
    showToast(res?.message || '保存分享海报失败');
    return;
  }
  const a = document.createElement('a');
  a.href = png;
  a.download = `${name}.png`;
  a.click();
  showToast('已导出高清桌搭分享海报 PNG');
});

// === v0.28.0: Built-in Curated Theme Gallery Modal ===
const themeGalleryDialog = document.querySelector('#themeGalleryDialog');
const themeGalleryCats = document.querySelector('#themeGalleryCats');
const themeGalleryGrid = document.querySelector('#themeGalleryGrid');
const themeGallerySearch = document.querySelector('#themeGallerySearch');
let activeGalleryCat = 'all';
function applyGalleryThemeEntry(entry) {
  if (!entry) return;
  recordTimeMachineAuto(`套用「${entry.name || '精选主题'}」前`);
  const decoded = entry.code ? window.themeShare?.decodeThemeCode?.(entry.code) : null;
  const patch = decoded?.ok ? decoded.patch : (entry.settings || {});
  Object.assign(settings, patch);
  settings = normalizeSettings(settings);
  applyTheme();
  applyGlassSettings();
  applyDockPreferences({ forceLayout: true });
  syncPreferenceControls();
  document.body.classList.toggle('no-magnify', !settings.magnify);
  if (!isTopBarWindow && !isMirrorDock) void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
  renderDock();
  persistPreferences();
  themeGalleryDialog?.close();
  showToast(`已一键套用「${entry.name}」精选桌搭方案`);
}
const COMMUNITY_THEMES_CACHE_KEY = 'lume-dock-community-themes-v1';
function readCachedCommunityThemes() {
  try {
    const raw = JSON.parse(localStorage.getItem(COMMUNITY_THEMES_CACHE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
function renderThemeGallery() {
  const api = window.lumeThemeGallery;
  if (!api || !themeGalleryCats || !themeGalleryGrid) return;
  if (!themeGalleryCats.childElementCount) {
    for (const cat of api.CATEGORIES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-cat-btn';
      btn.dataset.cat = cat.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(cat.id === activeGalleryCat));
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        activeGalleryCat = cat.id;
        themeGalleryCats.querySelectorAll('.gallery-cat-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.cat === activeGalleryCat)));
        renderThemeGallery();
      });
      themeGalleryCats.appendChild(btn);
    }
  }
  const communityList = readCachedCommunityThemes();
  const list = api.filterGalleryThemes(activeGalleryCat, themeGallerySearch?.value || '', communityList);
  themeGalleryGrid.replaceChildren();
  if (!list.length) {
    const empty = document.createElement('p');
    empty.className = 'section-description';
    empty.textContent = activeGalleryCat === 'community'
      ? '尚未同步社区投稿主题，点击右上角「同步社区 ↻」按需拉取 GitHub 玩家分享码。'
      : '未找到匹配的精选主题，试试切换分类或清空搜索词。';
    themeGalleryGrid.appendChild(empty);
    return;
  }
  for (const item of list) {
    const card = document.createElement('article');
    card.className = 'gallery-card';
    card.setAttribute('role', 'listitem');
    card.dataset.themeId = item.id;
    const sw = Array.isArray(item.swatches) && item.swatches.length >= 2 ? item.swatches : ['#0A84FF', '#1E293B', '#64D2FF'];
    const banner = document.createElement('div');
    banner.className = 'gallery-banner';
    banner.style.background = `linear-gradient(135deg, ${sw[0]}, ${sw[1]})`;
    const pill = document.createElement('div');
    pill.className = 'gallery-banner-pill';
    if (item.settings?.hideDockBackground) {
      pill.style.background = 'transparent';
      pill.style.borderColor = 'transparent';
    }
    for (let i = 0; i < 5; i++) {
      const dot = document.createElement('span');
      dot.className = 'gallery-banner-dot';
      dot.style.background = sw[i % sw.length];
      pill.appendChild(dot);
    }
    banner.appendChild(pill);
    const head = document.createElement('div');
    head.className = 'gallery-card-head';
    const strong = document.createElement('strong');
    strong.textContent = item.name;
    const author = document.createElement('small');
    author.textContent = item.author || 'Lume 社区';
    head.append(strong, author);
    const tags = document.createElement('div');
    tags.className = 'gallery-tags';
    for (const t of (item.tags || []).slice(0, 4)) {
      const span = document.createElement('span');
      span.className = 'gallery-tag';
      span.textContent = t;
      tags.appendChild(span);
    }
    const acts = document.createElement('div');
    acts.className = 'gallery-card-actions';
    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className = 'primary-button';
    applyBtn.textContent = '一键套用';
    applyBtn.addEventListener('click', () => applyGalleryThemeEntry(item));
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'text-button';
    copyBtn.textContent = '复制分享码';
    copyBtn.addEventListener('click', async () => {
      if (!item.code) return;
      try {
        if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(item.code);
        else await navigator.clipboard.writeText(item.code);
        showToast(`已复制「${item.name}」的 LUME1 分享码`);
      } catch {}
    });
    acts.append(applyBtn, copyBtn);
    card.addEventListener('mouseenter', () => updateMiniDockPreview(item.settings, item.name));
    card.addEventListener('mouseleave', () => updateMiniDockPreview());
    card.append(banner, head, tags, acts);
    themeGalleryGrid.appendChild(card);
  }
}
document.querySelector('#syncCommunityThemesBtn')?.addEventListener('click', async () => {
  const btn = document.querySelector('#syncCommunityThemesBtn');
  if (!window.dockAPI?.fetchCommunityThemes) {
    showToast('当前环境不支持在线同步社区主题');
    return;
  }
  if (btn) btn.disabled = true;
  try {
    const res = await window.dockAPI.fetchCommunityThemes();
    if (!res?.ok) {
      showToast(res?.message || '同步社区主题失败，请检查网络后重试');
      return;
    }
    const rawItems = Array.isArray(res.items) ? res.items : (Array.isArray(res.themes) ? res.themes : []);
    const normalized = window.lumeThemeGallery?.normalizeCommunityThemes?.(rawItems, window.themeShare) || [];
    try { localStorage.setItem(COMMUNITY_THEMES_CACHE_KEY, JSON.stringify(normalized)); } catch {}
    if (normalized.length > 0) {
      activeGalleryCat = 'community';
      themeGalleryCats?.querySelectorAll('.gallery-cat-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.cat === 'community')));
    }
    renderThemeGallery();
    showToast(normalized.length > 0 ? `已同步 ${normalized.length} 套最新社区玩家主题` : '社区暂未发现新的有效 LUME1 分享码');
  } catch {
    showToast('同步社区主题失败');
  } finally {
    if (btn) btn.disabled = false;
  }
});
document.querySelector('#openThemeGalleryBtn')?.addEventListener('click', async () => {
  if (!themeGalleryDialog) return;
  if (themeGallerySearch) themeGallerySearch.value = '';
  activeGalleryCat = 'all';
  themeGalleryCats?.querySelectorAll('.gallery-cat-btn').forEach(b => b.setAttribute('aria-selected', String(b.dataset.cat === 'all')));
  renderThemeGallery();
  await expandMainWindowForDialog(themeGalleryDialog, 680);
  if (!themeGalleryDialog.open) themeGalleryDialog.showModal();
  scheduleReportHitRects();
});
themeGallerySearch?.addEventListener('input', () => renderThemeGallery());
document.querySelector('#themeGallerySubmitLink')?.addEventListener('click', openThemeShowcase);

const welcomeStudioDialogEl = document.querySelector('#welcomeStudioDialog');
const welcomeStudio = window.lumeWelcomeStudio?.createWelcomeStudio({
  dialogEl: welcomeStudioDialogEl,
  getLocale: activeLocale,
  beforeOpen: (dlg) => expandMainWindowForDialog(dlg, 680),
  onClose: () => scheduleMainWindowModalCollapse(),
  applyPreset: (presetId) => applyAppearancePreset(presetId, { silent: true }),
  applyModules: ({ topBar, island, clock, hideTaskbar }) => {
    settings.topBar = Boolean(topBar);
    if (topBar) settings.topBarStyle = 'floating';
    settings.dynamicIsland = Boolean(island);
    settings.audioReactiveIsland = Boolean(island);
    settings.showDockClock = Boolean(clock);
    if (hideTaskbar) {
      settings.taskbarMode = 'full-hide';
      settings.hideTaskbar = true;
    }
    applyTheme();
    applyGlassSettings();
    applyDockPreferences({ forceLayout: true });
    syncPreferenceControls();
    persistPreferences();
    if (!isTopBarWindow && !isMirrorDock) {
      void window.dockAPI?.setTopBar?.(settings.topBar);
      if (hideTaskbar) void window.dockAPI?.setTaskbarMode?.('full-hide');
      void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
    }
    renderDock();
  },
  importTaskbar: () => importTaskbarPinned({ automatic: true }),
  openGallery: () => document.querySelector('#openThemeGalleryBtn')?.click(),
  onComplete: () => showToast('30 秒桌搭向导已完成，随时可在设置重新打开'),
});
document.querySelector('#openWelcomeStudioBtn')?.addEventListener('click', () => void welcomeStudio?.open?.());
if (isMainDockDialogHost()) {
  const modalHostObserver = new MutationObserver((mutations) => {
    let anyOpened = null;
    let anyClosed = false;
    for (const m of mutations) {
      const dlg = m.target;
      if (dlg instanceof HTMLDialogElement) {
        if (dlg.open) anyOpened = dlg;
        else anyClosed = true;
      }
    }
    if (anyOpened) {
      if (!mainModalExpandedHost && !hasOtherExpandedDockSurface()) {
        mainModalExpandedHost = true;
        if (typeof closeWindowPopover === 'function') closeWindowPopover({ notify: false });
        void window.dockAPI?.setHeight?.(modalPreferredHeightForDialog(anyOpened));
      }
      scheduleReportHitRects();
      requestAnimationFrame(() => scheduleReportHitRects());
    } else if (anyClosed) {
      scheduleMainWindowModalCollapse();
    }
  });
  document.querySelectorAll('dialog').forEach((dlg) => {
    modalHostObserver.observe(dlg, { attributes: true, attributeFilter: ['open'] });
    dlg.addEventListener('close', () => scheduleMainWindowModalCollapse());
  });
}
function changeAccent(color) {
  settings.accentColor = normalizeSettings({ ...settings, accentColor: color }).accentColor;
  syncPreferenceControls(); applyDockPreferences(); persistPreferences();
  if (typeof scheduleWindhawkRefreshAndSync === 'function') scheduleWindhawkRefreshAndSync();
}
document.querySelector('#accentColor').addEventListener('input', event => changeAccent(event.currentTarget.value));
document.querySelectorAll('[data-accent]').forEach(button => button.addEventListener('click', () => changeAccent(button.dataset.accent)));
document.querySelector('#wallpaperAccentBtn')?.addEventListener('click', async () => {
  const btn = document.querySelector('#wallpaperAccentBtn');
  if (!window.dockAPI?.extractWallpaperAccent) { showToast('当前环境不支持壁纸取色'); return; }
  if (btn) btn.disabled = true;
  try {
    const res = await window.dockAPI.extractWallpaperAccent();
    if (!res?.ok || !res.accent) {
      showToast(res?.message || '未能从当前壁纸提取到强调色');
      return;
    }
    changeAccent(res.accent);
    const paletteRow = document.querySelector('#wallpaperPaletteRow');
    if (paletteRow && Array.isArray(res.palette) && res.palette.length) {
      paletteRow.replaceChildren();
      const label = document.createElement('span');
      label.textContent = activeLocale() === 'en-US' ? 'Wallpaper:' : '壁纸推荐：';
      paletteRow.appendChild(label);
      for (const hex of res.palette.slice(0, 4)) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.style.setProperty('--swatch', hex);
        sw.title = hex;
        sw.setAttribute('aria-label', hex);
        sw.addEventListener('click', () => changeAccent(hex));
        paletteRow.appendChild(sw);
      }
      paletteRow.hidden = false;
    }
    showToast(activeLocale() === 'en-US' ? `Applied wallpaper accent ${res.accent}` : `已应用壁纸主题色 ${res.accent}`);
  } catch {
    showToast('壁纸取色失败');
  } finally {
    if (btn) btn.disabled = false;
  }
});
async function toggleSystemAndDockTheme() {
  const currentlyDark = document.documentElement.dataset.theme === 'dark';
  const nextDark = !currentlyDark;
  if (window.dockAPI?.setSystemTheme) {
    try { await window.dockAPI.setSystemTheme(nextDark); } catch {}
  }
  settings.theme = nextDark ? 'dark' : 'light';
  applyTheme();
  syncPreferenceControls();
  persistPreferences();
  const tbThemeBtn = document.querySelector('#tbThemeToggleBtn');
  if (tbThemeBtn) tbThemeBtn.textContent = nextDark ? '☾' : '☀';
  showToast(nextDark
    ? (activeLocale() === 'en-US' ? 'Switched Windows & Dock to Dark mode' : '已同步切换 Windows 与程序坞为深色模式')
    : (activeLocale() === 'en-US' ? 'Switched Windows & Dock to Light mode' : '已同步切换 Windows 与程序坞为浅色模式'));
}
document.querySelector('#toggleSystemThemeBtn')?.addEventListener('click', () => void toggleSystemAndDockTheme());
document.querySelector('#autoExpandDockToggle')?.addEventListener('change', event => {
  settings.autoExpandDock = Boolean(event.currentTarget.checked);
  dockSpanDeficitBoost = 0;
  dockSpanDeficitRetries = 0;
  syncPreferenceControls();
  applyDockPreferences({ forceLayout: true });
  persistPreferences();
  dockMotion.refresh();
});
document.querySelector('#compactDockSize')?.addEventListener('click', () => {
  settings.iconSize = 44;
  settings.iconGap = 3;
  settings.dockWidth = 68;
  settings.magnifyScale = 142;
  settings.dockBottomGap = 4;
  syncPreferenceControls(); applyDockPreferences(); persistPreferences(); dockMotion.refresh();
  showToast('已切换为 14 寸小屏紧凑尺寸');
});
document.querySelector('#resetDockSize').addEventListener('click', () => {
  settings.iconSize = defaultSettings.iconSize;
  settings.iconGap = defaultSettings.iconGap;
  settings.dockWidth = defaultSettings.dockWidth;
  settings.autoExpandDock = defaultSettings.autoExpandDock;
  settings.magnifyScale = defaultSettings.magnifyScale;
  settings.dockBottomGap = defaultSettings.dockBottomGap;
  syncPreferenceControls(); applyDockPreferences({ forceLayout: true }); persistPreferences(); dockMotion.refresh();
});
for (const id of ['launcherWidth', 'launcherHeight', 'launcherOpacity', 'launcherBlur', 'launcherIconScale', 'launcherGridCols', 'launcherGridRows']) {
  document.querySelector(`#${id}`)?.addEventListener('input', event => {
    settings[id] = Number(event.currentTarget.value);
    syncPreferenceControls();
    applyGlassSettings();
    applyDockPreferences();
    if (!isSettingsWindow && launcher.isOpen()) {
      if (id === 'launcherHeight') void launcher.syncSize?.();
      else if (id === 'launcherIconScale' || id === 'launcherGridCols' || id === 'launcherGridRows') launcher.render({ preserveScroll: true });
    }
    persistPreferences();
  });
}
document.querySelector('#launcherModeSelect')?.addEventListener('change', event => {
  settings.launcherMode = event.currentTarget.value === 'fullscreen' ? 'fullscreen' : 'panel';
  syncPreferenceControls();
  applyDockPreferences();
  if (!isSettingsWindow && launcher.isOpen()) void launcher.syncSize?.();
  persistPreferences();
});
document.querySelector('#launcherDensitySelect')?.addEventListener('change', event => {
  const val = event.currentTarget.value;
  settings.launcherDensity = ['standard', 'compact', 'list'].includes(val) ? val : 'standard';
  syncPreferenceControls();
  if (!isSettingsWindow && launcher.isOpen()) launcher.render({ preserveScroll: false });
  persistPreferences();
});
document.querySelector('#launcherGridModeSelect')?.addEventListener('change', event => {
  settings.launcherGridMode = event.currentTarget.value === 'custom' ? 'custom' : 'auto';
  syncPreferenceControls();
  if (!isSettingsWindow && launcher.isOpen()) launcher.render({ preserveScroll: true });
  persistPreferences();
});
document.querySelector('#resetLauncherStyle')?.addEventListener('click', () => {
  settings.launcherWidth = defaultSettings.launcherWidth;
  settings.launcherHeight = defaultSettings.launcherHeight;
  settings.launcherOpacity = defaultSettings.launcherOpacity;
  settings.launcherBlur = defaultSettings.launcherBlur;
  settings.launcherMode = defaultSettings.launcherMode;
  settings.launcherDensity = defaultSettings.launcherDensity;
  settings.launcherGridMode = defaultSettings.launcherGridMode;
  settings.launcherGridCols = defaultSettings.launcherGridCols;
  settings.launcherGridRows = defaultSettings.launcherGridRows;
  settings.launcherIconScale = defaultSettings.launcherIconScale;
  syncPreferenceControls();
  applyGlassSettings();
  applyDockPreferences();
  if (!isSettingsWindow && launcher.isOpen()) void launcher.syncSize?.();
  persistPreferences();
});
document.querySelector('#addSeparator').addEventListener('click', () => {
  if (items.length >= 500) { showToast('最多可保存 500 个入口'); return; }
  if (!commitItems([...items, {id: `separator-${Date.now()}-${Math.random().toString(16).slice(2)}`, type: 'separator', name: '分隔线'}])) return;
  renderDock(); renderManageList();
});
document.querySelector('#addClockWidgetBtn')?.addEventListener('click', () => {
  if (items.some(i => i.target === 'ms-clock:' || i.dynamicKind === 'clock')) { showToast('程序坞里已有动态时钟图标'); return; }
  if (items.length >= 500) { showToast('最多可保存 500 个入口'); return; }
  if (!commitItems([...items, { id: `dynamic-clock`, name: '时钟', target: 'ms-clock:', dynamicKind: 'clock', color: 'blue', glyph: '🕒', pinned: true }])) return;
  renderDock(); renderManageList();
  showToast('已添加实时走针动态时钟图标');
});
document.querySelector('#addMediaDiscBtn')?.addEventListener('click', () => {
  if (items.some(i => i.target === 'lume:media-disc' || i.dynamicKind === 'media-disc')) { showToast('程序坞里已有迷你唱片图标'); return; }
  if (items.length >= 500) { showToast('最多可保存 500 个入口'); return; }
  if (!commitItems([...items, { id: `dynamic-media-disc`, name: '迷你唱片', target: 'lume:media-disc', dynamicKind: 'media-disc', color: 'rose', glyph: '♪', pinned: true }])) return;
  renderDock(); renderManageList();
  showToast('已添加迷你唱片图标（点击播放/暂停，滚轮调音量）');
});
document.querySelector('#addSystemActionSelect')?.addEventListener('change', event => {
  const actId = event.currentTarget.value;
  event.currentTarget.value = '';
  if (!actId) return;
  const catalog = window.dockIcons?.SYSTEM_ACTION_CATALOG || [];
  const spec = catalog.find(entry => entry.id === actId);
  if (!spec) return;
  if (hasPinnedTarget(spec.target)) { showToast(`程序坞里已有「${spec.name}」`); return; }
  if (items.length >= 500) { showToast('最多可保存 500 个入口'); return; }
  const nextItem = {
    id: `action-${spec.id}-${Date.now()}`,
    name: activeLocale() === 'en-US' ? spec.nameEn : spec.name,
    target: spec.target,
    color: 'blue',
    glyph: spec.name.slice(0, 1),
    pinned: true,
  };
  if (!commitItems([...items, nextItem])) return;
  renderDock(); renderManageList();
  showToast(`已将「${nextItem.name}」固定到程序坞`);
});
function applyIconPackResult(res, flat, label = '图标包') {
  if (!res || res.canceled) return;
  if (!res.ok) { showToast(res.message || `${label}导入失败`); return; }
  const byId = new Map(flat.map(it => [it.id, it]));
  const prevSnapshot = customIconStore.export();
  let applied = 0;
  for (const m of (res.matched || [])) {
    const targetItem = byId.get(m.id);
    if (targetItem && m.iconDataUrl) {
      try {
        customIconStore.set(targetItem, m.iconDataUrl);
        applied++;
      } catch {}
    }
  }
  if (applied > 0) {
    try {
      localStorage.setItem(ICON_PACK_BACKUP_KEY, JSON.stringify({ savedAt: Date.now(), records: prevSnapshot }));
    } catch {}
    syncPreferenceControls();
    void window.dockAPI?.notifySharedState?.({ source: window.dockAPI?.getWindowLabel?.() || 'settings' });
    renderDock();
    if (settingsPanel.classList.contains('is-open')) renderManageList();
    if (launcher.isOpen()) launcher.render({ preserveScroll: true });
    showToast(`已成功批量替换 ${applied} 个图标（扫描 ${res.scanned || 0} 张，换肤前已自动备份）`);
  } else {
    showToast(`扫描了 ${res.scanned || 0} 张图片，未匹配到当前固定应用名（可按软件名或进程名命名 PNG）`);
  }
}
document.querySelector('#importIconPackBtn')?.addEventListener('click', async () => {
  if (!window.dockAPI?.importIconPack) { showToast('批量换图标包仅在桌面客户端可用'); return; }
  const flat = flattenPinnedApps(items).filter(it => it.target && !it.target.startsWith('lume-action:') && !it.target.startsWith('preview:'));
  if (!flat.length) { showToast('当前没有可替换图标的固定应用'); return; }
  const targets = flat.map(it => ({ id: it.id, name: it.name, target: it.target }));
  try {
    const res = await window.dockAPI.importIconPack(targets);
    applyIconPackResult(res, flat, '文件夹图标包');
  } catch { showToast('批量导入图标包失败，请重试'); }
});
document.querySelector('#importIconPackZipBtn')?.addEventListener('click', async () => {
  if (!window.dockAPI?.importIconPackZip) { showToast('.zip 图标包一键换肤仅在桌面客户端可用'); return; }
  const flat = flattenPinnedApps(items).filter(it => it.target && !it.target.startsWith('lume-action:') && !it.target.startsWith('preview:'));
  if (!flat.length) { showToast('当前没有可替换图标的固定应用'); return; }
  const targets = flat.map(it => ({ id: it.id, name: it.name, target: it.target }));
  try {
    const res = await window.dockAPI.importIconPackZip(targets);
    applyIconPackResult(res, flat, '.zip 图标包');
  } catch { showToast('.zip 图标包导入失败，请确认压缩包内含 PNG/ICO 图片'); }
});
document.querySelector('#restoreIconPackBtn')?.addEventListener('click', () => {
  const backup = readJSON(ICON_PACK_BACKUP_KEY, null);
  if (!backup || !Array.isArray(backup.records)) { showToast('暂无可还原的换肤备份'); return; }
  try {
    customIconStore.clear();
    if (backup.records.length) customIconStore.import(backup.records);
    localStorage.removeItem(ICON_PACK_BACKUP_KEY);
    syncPreferenceControls();
    void window.dockAPI?.notifySharedState?.({ source: window.dockAPI?.getWindowLabel?.() || 'settings' });
    renderDock();
    if (settingsPanel.classList.contains('is-open')) renderManageList();
    if (launcher.isOpen()) launcher.render({ preserveScroll: true });
    showToast('已一键还原至上一次图标包换肤前的外观');
  } catch {
    showToast('还原图标包备份失败');
  }
});
document.querySelector('#resetAllCustomIconsBtn')?.addEventListener('click', async () => {
  const existing = customIconStore.export();
  if (!existing.length) { showToast('当前没有自定义或批量替换的图标'); return; }
  const isEn = activeLocale() === 'en-US';
  const confirmed = await lumeConfirm({
    title: isEn ? 'Reset Custom Icons' : '还原全部默认图标',
    message: isEn
      ? `Clear all ${existing.length} custom icons and restore system defaults?`
      : `确认清除全部 ${existing.length} 个自定义图标并还原为系统默认图标吗？`,
    confirmText: isEn ? 'Reset All' : '确认清除',
    danger: true,
  });
  if (!confirmed) return;
  try {
    customIconStore.clear();
    localStorage.removeItem(ICON_PACK_BACKUP_KEY);
    syncPreferenceControls();
    void window.dockAPI?.notifySharedState?.({ source: window.dockAPI?.getWindowLabel?.() || 'settings' });
    renderDock();
    if (settingsPanel.classList.contains('is-open')) renderManageList();
    if (launcher.isOpen()) launcher.render({ preserveScroll: true });
    showToast(`已清除 ${existing.length} 个自定义图标，恢复默认外观`);
  } catch {
    showToast('重置自定义图标失败');
  }
});

// === v0.28.0: One-Click Environment Health Check Wizard ===
const healthCheckDialog = document.querySelector('#healthCheckDialog');
const healthCheckSummary = document.querySelector('#healthCheckSummary');
const healthCheckList = document.querySelector('#healthCheckList');
async function runHealthCheckWizard() {
  if (!healthCheckDialog || !healthCheckList) return;
  if (healthCheckSummary) healthCheckSummary.textContent = '正在检测本机运行环境、多屏 DPI 与任务栏状态…';
  healthCheckList.replaceChildren();
  if (!healthCheckDialog.open) healthCheckDialog.showModal();
  const res = await window.dockAPI?.runHealthCheck?.().catch(() => null);
  const checks = Array.isArray(res?.checks) ? [...res.checks] : [
    { id: 'engine', status: 'info', title: '浏览器预览模式', detail: '当前未连接到桌面宿主管线，仅执行本地配置检测。' },
  ];
  const pinnedCount = flattenPinnedApps(items).length;
  checks.push({
    id: 'fullscreen-guard',
    status: settings.hideOnFullscreen ? 'ok' : 'warn',
    title: settings.hideOnFullscreen ? '全屏防误弹护盾已开启' : '未开启全屏游戏/视频防误弹',
    detail: settings.hideOnFullscreen
      ? '打游戏或全屏看视频时，光标贴边不会误弹出程序坞。'
      : '建议开启全屏防误弹，防止全屏游戏往下拉视角时误触弹出程序坞。',
    fixAction: settings.hideOnFullscreen ? null : 'enable-fullscreen-hide',
    fixLabel: settings.hideOnFullscreen ? null : '立即开启护盾',
  });
  checks.push({
    id: 'storage-health',
    status: pinnedCount > 0 ? 'ok' : 'warn',
    title: `本机配置与图标库正常（已固定 ${pinnedCount} 个入口）`,
    detail: `主题：${settings.theme} · 材质：${settings.glassStyle} · 顶栏：${settings.topBar ? (settings.topBarStyle === 'floating' ? '悬浮分段' : '经典通栏') : '关闭'}`,
    fixAction: 'export-diagnostics',
    fixLabel: '导出诊断报告',
  });
  const warnCount = checks.filter(c => c.status === 'warn').length;
  if (healthCheckSummary) {
    healthCheckSummary.textContent = warnCount === 0
      ? `✅ 全部 ${checks.length} 项环境检查健康通过，运行状态极佳！`
      : `⚠ 共检测 ${checks.length} 项，发现 ${warnCount} 项可一键优化项：`;
  }
  healthCheckList.replaceChildren();
  for (const c of checks) {
    const row = document.createElement('div');
    row.className = 'health-row';
    row.setAttribute('role', 'listitem');
    const dot = document.createElement('span');
    dot.className = `health-dot is-${c.status === 'warn' ? 'warn' : (c.status === 'info' ? 'info' : 'ok')}`;
    const copy = document.createElement('div');
    copy.className = 'health-copy';
    const title = document.createElement('strong');
    title.textContent = c.title || '';
    const detail = document.createElement('small');
    detail.textContent = c.detail || '';
    copy.append(title, detail);
    row.append(dot, copy);
    if (c.fixAction && c.fixLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'health-fix-btn';
      btn.textContent = c.fixLabel;
      btn.addEventListener('click', async () => {
        if (c.fixAction === 'taskbar-full-hide') {
          await applyTaskbarModePreference('full-hide');
          void runHealthCheckWizard();
        } else if (c.fixAction === 'taskbar-restore') {
          await applyTaskbarModePreference('off');
          void runHealthCheckWizard();
        } else if (c.fixAction === 'enable-fullscreen-hide') {
          settings.hideOnFullscreen = true;
          syncPreferenceControls();
          persistPreferences();
          void window.dockAPI?.setFullscreenHide?.(true);
          showToast('已开启全屏游戏/视频防误弹护盾');
          void runHealthCheckWizard();
        } else if (c.fixAction === 'export-diagnostics') {
          await exportDiagnostics();
        }
      });
      row.appendChild(btn);
    }
    healthCheckList.appendChild(row);
  }
}
document.querySelector('#runHealthCheckBtn')?.addEventListener('click', () => void runHealthCheckWizard());
document.querySelector('#healthRecheckBtn')?.addEventListener('click', () => void runHealthCheckWizard());
async function loadTaskbarStatus() {
  if (!taskbarModeSelect && !taskbarAppearanceSelect) return;
  if (!window.dockAPI?.taskbarStatus) {
    if (taskbarModeSelect) taskbarModeSelect.disabled = true;
    if (hideTaskbarHint) hideTaskbarHint.textContent = '仅在 Windows Tauri 精简版中支持系统任务栏联动';
    if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = true;
    if (taskbarAppearanceHint) taskbarAppearanceHint.textContent = '仅在 Windows Tauri 精简版中支持原生任务栏亚克力材质';
    return;
  }
  try {
    const st = await window.dockAPI.taskbarStatus();
    if (taskbarModeSelect) {
      taskbarModeSelect.disabled = !st?.supported;
      taskbarModeSelect.value = settings.taskbarMode || 'off';
    }
    if (hideTaskbarHint && !st?.supported) {
      hideTaskbarHint.textContent = st?.message || '仅在 Windows 环境下支持系统任务栏联动';
    }
    if (taskbarAppearanceSelect) {
      taskbarAppearanceSelect.disabled = !st?.supported || typeof window.dockAPI?.setTaskbarAppearance !== 'function';
      taskbarAppearanceSelect.value = settings.taskbarAppearance || 'default';
    }
    if (taskbarAppearanceHint && !st?.supported) {
      taskbarAppearanceHint.textContent = '仅在 Windows 环境下支持原生任务栏亚克力材质';
    }
  } catch {
    if (taskbarModeSelect) taskbarModeSelect.disabled = false;
    if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = false;
  }
}
async function applyTaskbarAppearancePreference(desiredMode) {
  const prevMode = settings.taskbarAppearance || 'default';
  const nextMode = ['default', 'acrylic', 'blur', 'clear'].includes(desiredMode) ? desiredMode : 'default';
  settings.taskbarAppearance = nextMode;
  if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = nextMode;
  persistPreferences();
  if (typeof window.dockAPI?.setTaskbarAppearance !== 'function') return;
  if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = true;
  try {
    const dark = document.documentElement.dataset.theme !== 'light';
    const res = await window.dockAPI.setTaskbarAppearance(nextMode, dark);
    if (!res?.ok) {
      settings.taskbarAppearance = prevMode;
      if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = prevMode;
      persistPreferences();
      showToast(res?.message || '设置原生任务栏材质失败');
    } else if (res.supported) {
      const labels = {
        default: '已恢复 Windows 原生任务栏默认材质',
        acrylic: '已为 Windows 任务栏开启亚克力磨砂（退出软件自动恢复）',
        blur: '已为 Windows 任务栏开启柔和高斯模糊（退出软件自动恢复）',
        clear: '已为 Windows 任务栏开启极简全透明（退出软件自动恢复）',
      };
      showToast(labels[nextMode] || labels.default);
    }
  } catch {
    settings.taskbarAppearance = prevMode;
    if (taskbarAppearanceSelect) taskbarAppearanceSelect.value = prevMode;
    persistPreferences();
    showToast('设置原生任务栏材质失败');
  } finally {
    if (taskbarAppearanceSelect) taskbarAppearanceSelect.disabled = false;
    const tbToggle = document.querySelector('#transparentTaskbarToggle');
    if (tbToggle) tbToggle.checked = settings.taskbarAppearance === 'clear';
  }
}
taskbarAppearanceSelect?.addEventListener('change', () => void applyTaskbarAppearancePreference(taskbarAppearanceSelect.value));
async function applyTaskbarModePreference(desiredMode) {
  const prevMode = settings.taskbarMode || 'off';
  const nextMode = ['off', 'auto-hide', 'full-hide'].includes(desiredMode) ? desiredMode : 'off';
  settings.taskbarMode = nextMode;
  settings.hideTaskbar = nextMode !== 'off';
  if (taskbarModeSelect) taskbarModeSelect.value = nextMode;
  persistPreferences();
  if (nextMode !== 'off') dismissWelcomeTaskbarTip();
  const applyFn = window.dockAPI?.setTaskbarMode
    ? () => window.dockAPI.setTaskbarMode(nextMode)
    : (window.dockAPI?.setTaskbarAutoHide ? () => window.dockAPI.setTaskbarAutoHide(nextMode !== 'off') : null);
  if (!applyFn) return;
  if (taskbarModeSelect) taskbarModeSelect.disabled = true;
  try {
    const res = await applyFn();
    if (!res?.ok) {
      settings.taskbarMode = prevMode;
      settings.hideTaskbar = prevMode !== 'off';
      if (taskbarModeSelect) taskbarModeSelect.value = prevMode;
      persistPreferences();
      showToast(res?.message || '切换系统任务栏模式失败');
    } else if (res.supported) {
      const msg = nextMode === 'full-hide'
        ? '已彻底隐藏 Windows 任务栏（贴边不冲突，右键设置图标或退出软件可随时恢复）'
        : (nextMode === 'auto-hide' ? '已自动隐藏 Windows 任务栏（退出后将自动恢复）' : '已恢复显示 Windows 原生任务栏');
      showToast(msg);
    }
  } catch {
    settings.taskbarMode = prevMode;
    settings.hideTaskbar = prevMode !== 'off';
    if (taskbarModeSelect) taskbarModeSelect.value = prevMode;
    persistPreferences();
    showToast('切换系统任务栏模式失败');
  } finally {
    if (taskbarModeSelect) taskbarModeSelect.disabled = false;
  }
}
taskbarModeSelect?.addEventListener('change', () => void applyTaskbarModePreference(taskbarModeSelect.value));

for (const key of ['dodgeWindow', 'runningIndicators', 'notificationBadges', 'showRunningApps', 'showRemovableDrives', 'windowFocusOnClick', 'hideOnFullscreen', 'showSystemMonitor', 'trashCollectedShortcuts']) {
  document.querySelector(`#${key}Toggle`)?.addEventListener('change', event => {
    settings[key] = event.currentTarget.checked; persistPreferences();
    if (key === 'hideOnFullscreen') void window.dockAPI?.setFullscreenHide?.(settings[key]);
    if (key === 'dodgeWindow') void window.dockAPI?.setDodgeWindow?.(settings[key]);
    if (key === 'showRunningApps' || key === 'notificationBadges') syncDynamicRunningSection();
    if (key === 'showRemovableDrives') void refreshRemovableDrives(true);
    if (key === 'showSystemMonitor') syncSystemMonitorTimer();
    syncRunningTimer();
  });
}
document.querySelector('#dockTrayModeSelect')?.addEventListener('change', event => {
  const mode = ['expanded', 'collapsed', 'off'].includes(event.currentTarget.value) ? event.currentTarget.value : 'expanded';
  settings.dockTrayMode = mode;
  settings.showDockTray = mode !== 'off';
  persistPreferences();
  syncPreferenceControls();
  if (!settings.showDockTray) {
    dockTrayItems = [];
    dockTraySignature = '';
    renderDock();
  } else {
    renderDock();
    void refreshDockTray(true);
  }
  syncRunningTimer();
  void refreshSettingsTrayApps();
});
document.querySelector('#dockTrayLayoutSelect')?.addEventListener('change', event => {
  setDockTrayLayout(event.currentTarget.value, { silent: true });
});
document.querySelector('#dockTrayIconSize')?.addEventListener('input', event => {
  const prevLimit = getEffectiveTrayInlineLimit(settings);
  const prevTwoRow = isTrayTwoRowStackActive(settings);
  const maxPx = Math.max(56, Math.min(128, Number(settings.iconSize) || 64));
  const size = Math.max(24, Math.min(maxPx, Math.round(Number(event.currentTarget.value) || 36)));
  settings.dockTrayIconSize = size;
  const out = document.querySelector('#dockTrayIconSizeValue');
  if (out) out.textContent = size >= (Number(settings.iconSize) || 64) ? `${size}px（同主图标）` : `${size}px`;
  applyDockPreferences();
  if (!isSettingsWindow) {
    if (getEffectiveTrayInlineLimit(settings) !== prevLimit || isTrayTwoRowStackActive(settings) !== prevTwoRow) {
      renderDock();
      if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
    } else {
      dockMotion.refresh({ preservePointer: false });
      scheduleSyncDockTightSpan();
    }
  }
  persistPreferences();
});
document.querySelector('#syncTrayIconSizeBtn')?.addEventListener('click', () => {
  const target = Math.max(24, Math.min(128, Math.round(Number(settings.iconSize) || 64)));
  const input = document.querySelector('#dockTrayIconSize');
  if (input) {
    input.max = String(Math.max(56, target));
    input.value = String(target);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    settings.dockTrayIconSize = target;
    applyDockPreferences();
    persistPreferences();
  }
  showToast(`已将单排托盘任务图标与主图标统一为 ${target}px`);
});
document.querySelector('#settingsTrayAppsFold')?.addEventListener('toggle', event => {
  if (event.currentTarget.open) void refreshSettingsTrayApps();
});
document.querySelector('#showTrayCountBadgeToggle')?.addEventListener('change', event => {
  settings.showTrayCountBadge = event.currentTarget.checked;
  persistPreferences();
  renderDock();
});
document.querySelector('#restoreHiddenTrayBtn')?.addEventListener('click', () => {
  settings.hiddenTrayApps = [];
  persistPreferences();
  syncPreferenceControls();
  renderDock();
  if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
  showToast('已恢复全部隐藏的托盘应用');
});
document.querySelector('#showDockClockToggle')?.addEventListener('change', event => {
  settings.showDockClock = event.currentTarget.checked;
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
  renderDock();
  syncSystemInfoTimers();
});
document.querySelector('#dockClockPositionSelect')?.addEventListener('change', event => {
  const pos = ['right', 'before-tray', 'left', 'float-right', 'float-left'].includes(event.currentTarget.value) ? event.currentTarget.value : 'right';
  settings.dockClockPosition = pos;
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
  renderDock();
});
document.querySelector('#dockClockStyleSelect')?.addEventListener('change', event => {
  const style = ['time-date', 'time-seconds', 'time-only'].includes(event.currentTarget.value) ? event.currentTarget.value : 'time-date';
  settings.dockClockStyle = style;
  persistPreferences();
  syncPreferenceControls();
  renderDock();
  syncSystemInfoTimers();
});
document.querySelector('#dockClockFontSelect')?.addEventListener('change', event => {
  const font = ['system', 'mono', 'condensed', 'rounded', 'serif', 'neon-led', 'hand', 'custom'].includes(event.currentTarget.value) ? event.currentTarget.value : 'system';
  settings.dockClockFont = font;
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
  if (font === 'custom') document.querySelector('#dockClockCustomFontInput')?.focus();
});
document.querySelector('#dockClockCustomFontInput')?.addEventListener('input', event => {
  settings.dockClockCustomFont = String(event.currentTarget.value || '').replace(/[\x00-\x1f\x7f"'\\;{}<>]/g, '').trim().slice(0, 64);
  applyDockPreferences();
  persistPreferences();
});
for (const [id, unit] of [['dockClockRadius', 'px'], ['dockClockWidth', 'px'], ['dockClockHeight', 'px'], ['dockClockFontSize', 'px'], ['dockClockOpacity', '%'], ['dockClockGap', 'px'], ['dockClockOffsetY', 'px']]) {
  const input = document.querySelector(`#${id}`);
  if (!input) continue;
  input.addEventListener('input', () => {
    settings[id] = Number(input.value);
    const out = document.querySelector(`#${id}Value`);
    if (out) out.textContent = `${settings[id]}${unit}`;
    applyDockPreferences();
    if (!isSettingsWindow) {
      if (id === 'dockClockWidth' || id === 'dockClockHeight' || id === 'dockClockFontSize' || id === 'dockClockGap') {
        updateSystemTime();
        dockMotion.refresh({ preservePointer: false });
        scheduleSyncDockTightSpan();
      }
      positionFloatClock();
    }
    persistPreferences();
  });
}
document.querySelector('#resetDockClock')?.addEventListener('click', () => {
  settings.dockClockPosition = defaultSettings.dockClockPosition;
  settings.dockClockStyle = defaultSettings.dockClockStyle;
  settings.dockClockFont = defaultSettings.dockClockFont;
  settings.dockClockCustomFont = defaultSettings.dockClockCustomFont;
  settings.dockClockRadius = defaultSettings.dockClockRadius;
  settings.dockClockWidth = defaultSettings.dockClockWidth;
  settings.dockClockHeight = defaultSettings.dockClockHeight;
  settings.dockClockFontSize = defaultSettings.dockClockFontSize;
  settings.dockClockOpacity = defaultSettings.dockClockOpacity;
  settings.dockClockGap = defaultSettings.dockClockGap;
  settings.dockClockOffsetY = defaultSettings.dockClockOffsetY;
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
  renderDock();
  syncSystemInfoTimers();
  showToast('已恢复时间方块默认样式、字体与位置');
});
for (const key of ['dockWidgetCpu', 'dockWidgetRam', 'dockWidgetNet', 'dockWidgetWeather', 'dockWidgetBattery', 'dockWidgetVolume', 'dockWidgetDisk', 'dockWidgetClock']) {
  document.querySelector(`#${key}Toggle`)?.addEventListener('change', (event) => {
    settings[key] = event.currentTarget.checked;
    persistPreferences();
    syncPreferenceControls();
    renderDock();
    syncSystemInfoTimers();
    if (key === 'dockWidgetWeather' && settings.dockWidgetWeather && settings.weatherCity) {
      void refreshWeather({ force: false, silent: true });
    }
    if (key === 'dockWidgetVolume' && settings.dockWidgetVolume) {
      void refreshSystemVolumeUI();
    }
  });
}
document.querySelector('#dockWidgetStyleSelect')?.addEventListener('change', (event) => {
  settings.dockWidgetStyle = ['ring', 'card', 'minimal'].includes(event.currentTarget.value) ? event.currentTarget.value : 'ring';
  persistPreferences();
  syncPreferenceControls();
  updateDockWidgetVisuals();
});
document.querySelector('#groupExpandModeSelect')?.addEventListener('change', (event) => {
  settings.groupExpandMode = event.currentTarget.value === 'subdock' ? 'subdock' : 'grid';
  persistPreferences();
  syncPreferenceControls();
  applyDockPreferences();
});
document.querySelector('#groupHoverOpenToggle')?.addEventListener('change', (event) => {
  settings.groupHoverOpen = event.currentTarget.checked;
  persistPreferences();
  syncPreferenceControls();
});
document.querySelector('#subDockIconSize')?.addEventListener('input', (event) => {
  settings.subDockIconSize = Math.max(36, Math.min(72, Number(event.currentTarget.value) || 48));
  const out = document.querySelector('#subDockIconSizeValue');
  if (out) out.textContent = `${settings.subDockIconSize}px`;
  applyDockPreferences();
  persistPreferences();
});
let dodgeExcludeTimer = null;
document.querySelector('#dodgeExcludeAppsInput')?.addEventListener('input', event => {
  settings.dodgeExcludeApps = event.currentTarget.value.slice(0, 1000);
  clearTimeout(dodgeExcludeTimer);
  dodgeExcludeTimer = setTimeout(() => {
    persistPreferences();
    void window.dockAPI?.setDodgeExcludeApps?.(parseDodgeExcludeList(settings.dodgeExcludeApps));
  }, 240);
});
function refreshVisibleDockStyles() {
  if (isSettingsWindow || isTopBarWindow || !nativeVisible || powerPaused || document.hidden) return;
  syncSharedState();
  requestAnimationFrame(() => {
    if (!nativeVisible || powerPaused || document.hidden) return;
    applyTheme();
    applyGlassSettings();
    applyDockPreferences();
    dockMotion.setVisible(true);
    scheduleReportHitRects();
  });
}
function clearDockRowFocus() {
  if (isSettingsWindow || isTopBarWindow || !dockRow) return;
  if (document.activeElement && dockRow.contains(document.activeElement)) {
    document.activeElement.blur();
  }
}
function syncActivityState() {
  const active = isForegroundActive();
  if (active && !isSettingsWindow) {
    if (document.activeElement && dockRow?.contains(document.activeElement) && !document.activeElement.matches(':focus-visible')) {
      document.activeElement.blur();
    }
    refreshVisibleDockStyles();
  }
  dockMotion.setVisible(nativeVisible && !powerPaused);
  launcher.setPaused?.(powerPaused);
  syncRunningTimer();
  syncSystemInfoTimers();
  renderLyrics();
  if (!active) { clearDockRowFocus(); resetDropHint(); clearLaunchAnimations(); closeWindowPopover({ immediate: true }); closeFolderStack({ restoreHeight: false }); closeGroupPopover({ restoreHeight: false }); }
  if (!powerPaused) { hydrateDockIcons(); hydrateManageIcons(); void refreshRecycleBinState(false); }
}
window.dockAPI?.onVisibilityChanged?.(visible => {
  if (nativeVisible === visible) return;
  nativeVisible = visible;
  syncActivityState();
});
let lastResizedDockAxisSpan = 0;
window.dockAPI?.onResized?.(() => {
  if (isSettingsWindow || isTopBarWindow) return;
  const vertical = settings.dockPosition === 'left' || settings.dockPosition === 'right';
  const axisSpan = dockRow ? (vertical ? dockRow.clientHeight : dockRow.clientWidth) : 0;
  const spanChanged = axisSpan !== lastResizedDockAxisSpan;
  lastResizedDockAxisSpan = axisSpan;
  const keepHover = Boolean(windowPopoverState) || Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.());
  if (spanChanged) {
    if (!keepHover) dockMotion.reset();
    dockMotion.refresh({ preservePointer: keepHover });
  }
  positionFloatClock();
  scheduleReportHitRects();
  requestAnimationFrame(() => {
    dockMotion.refresh({
      preservePointer: Boolean(windowPopoverState) || Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.()),
    });
    positionFloatClock();
    scheduleSettledTightSpanVerify(280);
    scheduleReportHitRects();
  });
});
window.addEventListener('blur', () => {
  if (isSettingsWindow || isTopBarWindow) return;
  clearDockRowFocus();
  if (!dockRow?.matches?.(':hover') && !windowPopoverState && !dockMotion.hasPointer?.()) dockMotion.reset();
});
window.dockAPI?.onPowerStateChanged?.(paused => {
  if (powerPaused === paused) return;
  powerPaused = paused;
  if (powerPaused) iconRequestGeneration++;
  syncActivityState();
});
window.dockAPI?.onGameModeChanged?.(active => {
  const next = Boolean(active);
  if (gameModeActive === next) return;
  gameModeActive = next;
  if (gameModeActive) iconRequestGeneration++;
  if (typeof v034Ctrl !== 'undefined') v034Ctrl?.setQuietMode?.({ fullscreenGame: next });
  syncActivityState();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !isSettingsWindow) refreshVisibleDockStyles();
  syncRunningTimer();
});
new MutationObserver(syncRunningTimer).observe(document.querySelector('#launcherPanel'), {attributes: true, attributeFilter: ['hidden']});
window.addEventListener('resize', () => {
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow) {
    dockMotion.refresh({
      preservePointer: Boolean(windowPopoverState) || Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.()),
    });
    positionFloatClock();
    syncDockIslandsLayout();
    scheduleSettledTightSpanVerify(280);
  }
  if (isWidgetsWindow) renderDesktopWidgets();
  scheduleReportHitRects();
});
window.addEventListener('load', () => {
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow) {
    scheduleSyncDockTightSpan();
  }
});
if (document.fonts?.ready && !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow) {
  void document.fonts.ready.then(() => scheduleSyncDockTightSpan());
}
dockRow.addEventListener('scroll', () => { syncDockIslandsLayout({ deferred: true }); scheduleReportHitRects(); }, { passive: true });
dockRow.addEventListener('pointermove', () => { if (settings.dockShape === 'islands') syncDockIslandsLayout({ deferred: true }); }, { passive: true });
dockRow.addEventListener('pointerleave', () => { if (settings.dockShape === 'islands') syncDockIslandsLayout({ deferred: true }); }, { passive: true });
window.addEventListener('beforeunload', () => { clearInterval(runningTimer); clearInterval(windowsTimer); clearInterval(recycleBinTimer); clearInterval(sysMonitorTimer); clearTimeout(runningLaunchTimer); clearTimeout(windowPopoverOpenTimer); clearTimeout(windowPopoverCloseTimer); clearTimeout(windowsDirtyTimer); });
applyDockPreferences({ forceLayout: true }); syncPreferenceControls(); syncRunningTimer();
if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !isMirrorDock) {
  void window.dockAPI?.setFullscreenHide?.(settings.hideOnFullscreen);
  void window.dockAPI?.setDodgeWindow?.(Boolean(settings.dodgeWindow));
  void window.dockAPI?.setDodgeExcludeApps?.(parseDodgeExcludeList(settings.dodgeExcludeApps));
  void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
  if (settings.topBarAllDisplays) void window.dockAPI?.setTopBarAllDisplays?.(true);
  if (settings.desktopWidgets) void window.dockAPI?.setDesktopWidgetsWindow?.(true);
  if (settings.glassNotifications) void window.dockAPI?.setGlassNotificationsWindow?.(true);
  if (settings.snapZonesEnabled) void window.dockAPI?.setSnapZones?.(true, settings.snapZonesLayout || 'code-browse', settings.snapZonesRatio || 65);
  if (window.dockAPI?.setTaskbarMode) void window.dockAPI.setTaskbarMode(settings.taskbarMode || 'off');
  else void window.dockAPI?.setTaskbarAutoHide?.(Boolean(settings.hideTaskbar));
  if (settings.taskbarAppearance && settings.taskbarAppearance !== 'default') {
    void window.dockAPI?.setTaskbarAppearance?.(settings.taskbarAppearance, document.documentElement.dataset.theme !== 'light');
  }
  void window.dockAPI?.setDisplayMode?.(settings.displayMode);
  if (typeof window.dockAPI?.queryRecycleBin === 'function') {
    void refreshRecycleBinState(true);
    recycleBinTimer = setInterval(() => { if (isForegroundActive()) void refreshRecycleBinState(false); }, 15000);
  }
  if (needsMediaPolling()) void window.dockAPI?.setMediaEnabled?.(true);
  if (settings.launcherShortcut !== defaultSettings.launcherShortcut) {
    void window.dockAPI?.setLauncherShortcut?.(settings.launcherShortcut);
  }
  if (settings.bossKey) {
    void window.dockAPI?.setBossKey?.(settings.bossKey);
  }
  if (settings.clipboardHistory) {
    void window.dockAPI?.setClipboardHistory?.(true);
  }
  if (settings.dynamicIsland && settings.screenshotFlyin !== false) {
    void window.dockAPI?.setScreenshotFlyin?.(true)?.catch?.(() => null);
  }
  if (settings.dynamicIsland && settings.downloadFlyin !== false) {
    void window.dockAPI?.setDownloadFlyin?.(true)?.catch?.(() => null);
  }
  if (settings.dynamicIsland && settings.otpCapture !== false) {
    void window.dockAPI?.setOtpCapture?.(true)?.catch?.(() => null);
  }
  if (settings.glassAltTab === true) {
    void window.dockAPI?.setGlassAltTab?.(true)?.catch?.(() => null);
  }
  if (settings.desktopDblClickToggleIcons === true) {
    void window.dockAPI?.setDesktopDblClickToggle?.(true)?.catch?.(() => null);
  }
  if (settings.clipboardShortcut) {
    void window.dockAPI?.setClipboardShortcut?.(settings.clipboardShortcut);
  }
  if (settings.winSnapHotkeys) {
    void window.dockAPI?.setWindowSnapHotkeys?.(true);
  }
  if (settings.slotShortcutMode !== 'off') {
    void window.dockAPI?.setSlotShortcutMode?.(settings.slotShortcutMode);
  }
  if (window.__TAURI__ && window.lumeWelcomeStudio?.shouldAutoShowWelcome?.()) {
    setTimeout(() => welcomeStudio?.open?.(), 900);
  }
} else if (isMirrorDock && typeof window.dockAPI?.queryRecycleBin === 'function') {
  void refreshRecycleBinState(true);
  recycleBinTimer = setInterval(() => { if (isForegroundActive()) void refreshRecycleBinState(false); }, 15000);
}

// Both windows load the same local document and share its Storage partition.
// On Windows WebView2, hidden (auto-hidden) windows may defer DOM storage events,
// so Tauri also broadcasts explicit `dock:state-sync` IPC events as a guaranteed path.
let sharedStateTimer;
let pendingSyncHint = null;
function scheduleSharedStateSync(hint = null) {
  if (hint && typeof hint.settingsJson === 'string' && hint.settingsJson) {
    pendingSyncHint = hint;
  }
  clearTimeout(sharedStateTimer);
  sharedStateTimer = setTimeout(() => {
    const nextHint = pendingSyncHint;
    pendingSyncHint = null;
    syncSharedState(nextHint);
  }, 0);
}
window.addEventListener('storage', event => {
  if (event.key === WEATHER_CACHE_KEY) { paintWeatherUI(readCachedWeather()); return; }
  if (event.key === DROP_SHELF_KEY) { dropShelfItems = readDropShelfItems(); updateDropShelfIcon(); renderDropShelfPopover(); return; }
  if (event.key === WINDOW_SNAPSHOTS_KEY) { renderWindowSnapshots(); return; }
  if (event.key === (window.lumeWorkspaceScenes?.SCENES_KEY || 'lume-dock-workspace-scenes-v1')) { renderWorkspaceScenes(); return; }
  if (event.key === QUICK_NOTES_KEY) { renderQuickNotes(); renderDesktopWidgetsNotes(); return; }
  if (event.key === V034_DEMO_KEY && !isSettingsWindow && !isMirrorDock) {
    try {
      const payload = JSON.parse(event.newValue || '{}');
      if (payload?.action && (Date.now() - Number(payload.ts || 0)) < 4000) {
        runV034DemoAction(payload.action);
      }
    } catch {}
    return;
  }
  if (event.key === (window.lumeDesktopWidgets?.WIDGET_LAYOUT_KEY || 'lume-dock-widget-layout-v1')) { desktopWidgetsCtrl?.reloadLayout?.(); renderDesktopWidgets(); return; }
  if (event.key !== null && !savedState.has(event.key) && event.key !== window.customIcons.STORAGE_KEY) return;
  scheduleSharedStateSync();
});
const myWindowLabel = window.dockAPI?.getWindowLabel?.() || '';
window.dockAPI?.onSharedStateSync?.((payload) => {
  if (payload?.source && myWindowLabel && payload.source === myWindowLabel) return;
  scheduleSharedStateSync(payload || null);
});
function syncSharedState(hint = null) {
  const iconsChanged = customIconStore.sync();
  const previous = settings;
  let hintedSettings = null;
  if (window.__TAURI__ && hint && typeof hint.settingsJson === 'string' && hint.settingsJson) {
    try { hintedSettings = JSON.parse(hint.settingsJson); } catch { hintedSettings = null; }
  }
  const rawStorageSettings = localStorage.getItem(SETTINGS_KEY);
  const storageAdvanced = Boolean(rawStorageSettings && rawStorageSettings !== savedState.get(SETTINGS_KEY));
  const incoming = normalizeSettings(
    storageAdvanced || !hintedSettings || (Date.now() - lastPersistCommitWallMs) < 120
      ? readJSON(SETTINGS_KEY, defaultSettings)
      : hintedSettings
  );
  const dirty = Object.fromEntries(Object.keys(settings).filter(key => settings[key] !== savedSettings[key]).map(key => [key, settings[key]]));
  savedSettings = { ...incoming };
  savedState.set(SETTINGS_KEY, JSON.stringify(incoming));
  settings = { ...incoming, ...dirty };
  const incomingItems = normalizeItems(readJSON(STORAGE_KEY, defaults), defaults, true);
  const itemsJSON = JSON.stringify(incomingItems);
  const itemsChanged = itemsJSON !== savedState.get(STORAGE_KEY);
  if (itemsChanged) { items = incomingItems; savedState.set(STORAGE_KEY, itemsJSON); }
  const incomingDismissed = readJSON(DISMISSED_KEY, []);
  dismissedTargets = new Set(Array.isArray(incomingDismissed) ? incomingDismissed.map(safeTarget).filter(Boolean).slice(0, 500) : []);
  savedState.set(DISMISSED_KEY, JSON.stringify([...dismissedTargets]));
  const incomingHidden = readJSON(HIDDEN_KEY, []);
  const nextHiddenSet = new Set(Array.isArray(incomingHidden) ? incomingHidden.map(safeTarget).map(targetKey).filter(Boolean).slice(0, 500) : []);
  const hiddenJSON = JSON.stringify([...nextHiddenSet]);
  const hiddenChanged = hiddenJSON !== savedState.get(HIDDEN_KEY);
  if (hiddenChanged) hiddenTargets = nextHiddenSet;
  savedState.set(HIDDEN_KEY, hiddenJSON);
  const incomingRecent = normalizeRecent(readJSON(RECENT_KEY, []));
  const recentJSON = JSON.stringify(incomingRecent);
  const recentChanged = recentJSON !== savedState.get(RECENT_KEY);
  if (recentChanged) recentItems = incomingRecent;
  savedState.set(RECENT_KEY, recentJSON);
  const incomingLibrary = normalizeItems(readJSON(LIBRARY_KEY, []), [], false, 2000);
  const libraryJSON = JSON.stringify(incomingLibrary);
  const libraryChanged = libraryJSON !== savedState.get(LIBRARY_KEY);
  if (libraryChanged) libraryItems = incomingLibrary;
  savedState.set(LIBRARY_KEY, libraryJSON);
  const incomingProfiles = normalizeProfiles(readJSON(PROFILES_KEY, null), items);
  const profilesJSON = JSON.stringify(incomingProfiles);
  const profilesChanged = profilesJSON !== savedState.get(PROFILES_KEY);
  if (profilesChanged) profileState = incomingProfiles;
  savedState.set(PROFILES_KEY, profilesJSON);
  const incomingSavedThemes = normalizeSavedThemes(readJSON(SAVED_THEMES_KEY, []));
  const savedThemesJSON = JSON.stringify(incomingSavedThemes);
  const savedThemesChanged = savedThemesJSON !== savedState.get(SAVED_THEMES_KEY);
  if (savedThemesChanged) savedThemes = incomingSavedThemes;
  savedState.set(SAVED_THEMES_KEY, savedThemesJSON);
  const hiddenTrayChangedEarly = JSON.stringify(previous.hiddenTrayApps || []) !== JSON.stringify(settings.hiddenTrayApps || []);
  const pinnedTrayChangedEarly = JSON.stringify(previous.pinnedTrayApps || []) !== JSON.stringify(settings.pinnedTrayApps || []);
  const willRenderDockSoon = itemsChanged
    || iconsChanged
    || previous.showRecycleBin !== settings.showRecycleBin
    || previous.showSettingsInDock !== settings.showSettingsInDock
    || previous.showDropShelf !== settings.showDropShelf
    || previous.showDockTray !== settings.showDockTray
    || previous.dockTrayMode !== settings.dockTrayMode
    || previous.dockTrayLayout !== settings.dockTrayLayout
    || previous.showTrayCountBadge !== settings.showTrayCountBadge
    || hiddenTrayChangedEarly
    || pinnedTrayChangedEarly
    || previous.presentationMode !== settings.presentationMode
    || previous.showDockClock !== settings.showDockClock
    || previous.dockClockStyle !== settings.dockClockStyle
    || previous.dockClockPosition !== settings.dockClockPosition
    || previous.dockClockFont !== settings.dockClockFont
    || previous.dockClockCustomFont !== settings.dockClockCustomFont
    || (settings.showDockClock && (previous.dockPosition !== settings.dockPosition || previous.iconSize !== settings.iconSize || previous.language !== settings.language))
    || previous.dockWidgetCpu !== settings.dockWidgetCpu
    || previous.dockWidgetRam !== settings.dockWidgetRam
    || previous.dockWidgetNet !== settings.dockWidgetNet
    || previous.dockWidgetWeather !== settings.dockWidgetWeather
    || previous.dockWidgetBattery !== settings.dockWidgetBattery
    || previous.dockWidgetVolume !== settings.dockWidgetVolume
    || previous.dockWidgetDisk !== settings.dockWidgetDisk
    || previous.dockWidgetClock !== settings.dockWidgetClock;
  syncPreferenceControls(); applyDockPreferences({ deferLayout: willRenderDockSoon }); applyGlassSettings(); applyTheme();
  if (!isSettingsWindow && previous.clickEffect !== settings.clickEffect && settings.clickEffect !== 'off') {
    const sample = dockRow?.querySelector('.dock-item');
    if (sample) pulseDockArticle(sample);
  }
  if (previous.language !== settings.language) applyLanguage();
  if (profilesChanged || itemsChanged) renderProfileBar();
  if (themeSelect) themeSelect.value = settings.theme;
  if (settingsPanel?.dataset?.pruned !== '1') {
    for (const [id, outputId, unit] of glassControls) {
      const inpEl = document.getElementById(id);
      const outEl = document.getElementById(outputId);
      if (inpEl) inpEl.value = settings[id];
      if (outEl) outEl.textContent = `${settings[id]}${unit}`;
    }
    for (const key of ['autoHide', 'launch', 'magnify', 'systemInfo']) {
      const el = document.getElementById(`${key}Toggle`);
      if (el) el.checked = settings[key];
    }
    if (recycleBinToggle) recycleBinToggle.checked = settings.showRecycleBin;
    if (lyricsToggle) lyricsToggle.checked = settings.lyricsBar;
    if (lyricsConfig) lyricsConfig.hidden = !settings.lyricsBar;
  }
  document.body.classList.toggle('no-magnify', !settings.magnify);
  dockShell.classList.toggle('system-info-disabled', !settings.systemInfo);
  if (itemsChanged || iconsChanged || previous.showRecycleBin !== settings.showRecycleBin || previous.showSettingsInDock !== settings.showSettingsInDock || previous.showDropShelf !== settings.showDropShelf) {
    if (itemsChanged && groupPopoverState && !items.some(i => i.type === 'group' && i.id === groupPopoverState.groupId)) {
      closeGroupPopover();
    }
    if (itemsChanged && folderStackState && !items.some(i => i.id === folderStackState.itemId)) {
      closeFolderStack();
    }
    renderDock();
    if (groupPopoverState) renderGroupPopover();
    if (settingsPanel.classList.contains('is-open')) renderManageList();
  }
  if (folderStackState && previous.folderStackView !== settings.folderStackView) {
    applyFolderStackView();
    if (folderStackState.lastResult) renderFolderStack(folderStackState.lastResult);
  }
  if (launcher.isOpen()) {
    const modeChanged = previous.launcherMode !== settings.launcherMode;
    const gridChanged = previous.launcherDensity !== settings.launcherDensity
      || previous.launcherGridMode !== settings.launcherGridMode
      || previous.launcherGridCols !== settings.launcherGridCols
      || previous.launcherGridRows !== settings.launcherGridRows
      || previous.launcherIconScale !== settings.launcherIconScale;
    if (previous.launcherHeight !== settings.launcherHeight || modeChanged) void launcher.syncSize?.();
    if (itemsChanged || libraryChanged || recentChanged || iconsChanged || hiddenChanged || modeChanged || gridChanged) launcher.render({ preserveScroll: previous.launcherDensity === settings.launcherDensity });
  }
  if (iconsChanged) iconEditor.refresh();
  const hiddenTrayChanged = JSON.stringify(previous.hiddenTrayApps || []) !== JSON.stringify(settings.hiddenTrayApps || []);
  const pinnedTrayChanged = JSON.stringify(previous.pinnedTrayApps || []) !== JSON.stringify(settings.pinnedTrayApps || []);
  const trayInlineLimitChanged = getEffectiveTrayInlineLimit(previous) !== getEffectiveTrayInlineLimit(settings)
    || isTrayTwoRowStackActive(previous) !== isTrayTwoRowStackActive(settings);
  if (itemsChanged || previous.runningIndicators !== settings.runningIndicators || previous.notificationBadges !== settings.notificationBadges || previous.showRunningApps !== settings.showRunningApps || previous.showRemovableDrives !== settings.showRemovableDrives || previous.showDockTray !== settings.showDockTray || previous.dockTrayMode !== settings.dockTrayMode || previous.dockTrayLayout !== settings.dockTrayLayout || trayInlineLimitChanged || previous.showTrayCountBadge !== settings.showTrayCountBadge || hiddenTrayChanged || pinnedTrayChanged || previous.windowFocusOnClick !== settings.windowFocusOnClick) {
    syncDynamicRunningSection();
    if (previous.showRemovableDrives !== settings.showRemovableDrives) void refreshRemovableDrives(true);
    if (previous.showDockTray !== settings.showDockTray || previous.dockTrayMode !== settings.dockTrayMode || previous.dockTrayLayout !== settings.dockTrayLayout || trayInlineLimitChanged || previous.showTrayCountBadge !== settings.showTrayCountBadge || hiddenTrayChanged || pinnedTrayChanged) {
      syncTrayProxyLayoutUi();
      if (!settings.showDockTray) { dockTrayItems = []; dockTraySignature = ''; renderDock(); }
      else {
        renderDock();
        void refreshDockTray(true);
        if (!trayProxyPopover?.hidden) void refreshTrayProxyList();
      }
    }
    syncRunningTimer();
  }
  const clockLayoutChanged = previous.showDockClock !== settings.showDockClock
    || previous.dockClockStyle !== settings.dockClockStyle
    || previous.dockClockPosition !== settings.dockClockPosition
    || previous.dockClockFont !== settings.dockClockFont
    || previous.dockClockCustomFont !== settings.dockClockCustomFont
    || (settings.showDockClock && (previous.dockPosition !== settings.dockPosition || previous.iconSize !== settings.iconSize || previous.language !== settings.language));
  const clockMetricChanged = settings.showDockClock && (
    previous.dockClockWidth !== settings.dockClockWidth
    || previous.dockClockHeight !== settings.dockClockHeight
    || previous.dockClockFontSize !== settings.dockClockFontSize
    || previous.dockClockGap !== settings.dockClockGap
    || previous.dockClockOffsetY !== settings.dockClockOffsetY
  );
  const tightSpanMetricChanged = previous.dockPaddingX !== settings.dockPaddingX
    || previous.dockPaddingY !== settings.dockPaddingY
    || previous.iconGap !== settings.iconGap
    || previous.iconSize !== settings.iconSize
    || previous.dockTrayIconSize !== settings.dockTrayIconSize
    || previous.dockWidth !== settings.dockWidth
    || previous.autoExpandDock !== settings.autoExpandDock
    || previous.hoverEffect !== settings.hoverEffect
    || previous.magnify !== settings.magnify
    || previous.magnifyScale !== settings.magnifyScale
    || previous.magnifyRange !== settings.magnifyRange
    || previous.magnifyCurve !== settings.magnifyCurve
    || previous.separatorStyle !== settings.separatorStyle
    || previous.hideDockBackground !== settings.hideDockBackground
    || previous.iconReflection !== settings.iconReflection;
  if (tightSpanMetricChanged || clockLayoutChanged || clockMetricChanged) {
    dockSpanDeficitBoost = 0;
    dockSpanDeficitRetries = 0;
  }
  if (previous.presentationMode !== settings.presentationMode) {
    if (settings.presentationMode) hideDynamicIsland({ immediate: true });
    renderFloatingLyrics();
    renderDock();
  }
  if (previous.audioReactiveDock !== settings.audioReactiveDock) {
    syncAudioMeterTimer();
    if (!isSettingsWindow && !isMirrorDock) void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
  }
  if (clockLayoutChanged) {
    renderDock();
    syncSystemInfoTimers();
  } else if (clockMetricChanged) {
    updateSystemTime();
    dockMotion.refresh({ preservePointer: Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.()) });
    positionFloatClock();
    scheduleSyncDockTightSpan();
  } else if (tightSpanMetricChanged) {
    dockMotion.refresh({ preservePointer: Boolean(dockRow?.matches?.(':hover')) || Boolean(dockMotion.hasPointer?.()) });
    scheduleSyncDockTightSpan();
  }
  const widgetsChanged = previous.dockWidgetCpu !== settings.dockWidgetCpu
    || previous.dockWidgetRam !== settings.dockWidgetRam
    || previous.dockWidgetNet !== settings.dockWidgetNet
    || previous.dockWidgetWeather !== settings.dockWidgetWeather
    || previous.dockWidgetBattery !== settings.dockWidgetBattery
    || previous.dockWidgetVolume !== settings.dockWidgetVolume
    || previous.dockWidgetDisk !== settings.dockWidgetDisk
    || previous.dockWidgetClock !== settings.dockWidgetClock;
  if (widgetsChanged) {
    renderDock();
    syncSystemInfoTimers();
  } else if (previous.dockWidgetStyle !== settings.dockWidgetStyle) {
    updateDockWidgetVisuals();
  }
  if (previous.autoDayNightTheme !== settings.autoDayNightTheme || previous.dayNightMode !== settings.dayNightMode || previous.dayThemeId !== settings.dayThemeId || previous.nightThemeId !== settings.nightThemeId || previous.dayStartHour !== settings.dayStartHour || previous.nightStartHour !== settings.nightStartHour) {
    syncDayNightTimer();
  }
  if (groupPopoverState && (previous.groupExpandMode !== settings.groupExpandMode || previous.subDockIconSize !== settings.subDockIconSize)) {
    applyGroupPopoverMode(groupPopoverState.groupId);
  }
  const dwChanged = previous.desktopWidgets !== settings.desktopWidgets
    || previous.desktopWidgetClock !== settings.desktopWidgetClock
    || previous.desktopWidgetNotes !== settings.desktopWidgetNotes
    || previous.desktopWidgetPerf !== settings.desktopWidgetPerf
    || previous.desktopWidgetWeather !== settings.desktopWidgetWeather
    || previous.desktopWidgetCalendar !== settings.desktopWidgetCalendar
    || previous.desktopWidgetMedia !== settings.desktopWidgetMedia
    || previous.desktopWidgetPomo !== settings.desktopWidgetPomo
    || previous.desktopWidgetSkin !== settings.desktopWidgetSkin
    || previous.desktopWidgetsLocked !== settings.desktopWidgetsLocked
    || previous.desktopWidgetScale !== settings.desktopWidgetScale
    || previous.desktopWidgetOpacity !== settings.desktopWidgetOpacity;
  if (previous.systemInfo !== settings.systemInfo || previous.showSystemMonitor !== settings.showSystemMonitor || dwChanged) syncSystemInfoTimers();
  if (dwChanged) {
    desktopWidgetsCtrl?.reloadLayout?.();
    renderDesktopWidgets();
  }
  if (previous.audioReactiveIsland !== settings.audioReactiveIsland) syncAudioMeterTimer();
  if (previous.onlineLyricsEnabled !== settings.onlineLyricsEnabled || previous.localLyricsDir !== settings.localLyricsDir) {
    void syncLyricsForCurrentTrack({ force: true });
  }
  if (previous.floatingLyrics !== settings.floatingLyrics || previous.floatingLyricsLocked !== settings.floatingLyricsLocked || previous.floatingLyricsSize !== settings.floatingLyricsSize || previous.floatingLyricsOpacity !== settings.floatingLyricsOpacity || previous.floatingLyricsX !== settings.floatingLyricsX || previous.floatingLyricsY !== settings.floatingLyricsY) {
    renderFloatingLyrics();
    renderLyrics();
  }
  if (previous.showWeather !== settings.showWeather || previous.dockWidgetWeather !== settings.dockWidgetWeather || previous.desktopWidgetWeather !== settings.desktopWidgetWeather || previous.weatherCity !== settings.weatherCity || previous.weatherUnit !== settings.weatherUnit) {
    paintWeatherUI(readCachedWeather());
    syncWeatherTimer();
  }
  if (Object.keys(settings).some(key => key.startsWith('lyrics') && settings[key] !== previous[key])) renderLyrics({ reset: true });
  if (!isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && !isMirrorDock) {
    if (previous.hideOnFullscreen !== settings.hideOnFullscreen) void window.dockAPI?.setFullscreenHide?.(settings.hideOnFullscreen);
    if (previous.dodgeWindow !== settings.dodgeWindow) void window.dockAPI?.setDodgeWindow?.(settings.dodgeWindow);
    if (previous.dodgeExcludeApps !== settings.dodgeExcludeApps) {
      void window.dockAPI?.setDodgeExcludeApps?.(parseDodgeExcludeList(settings.dodgeExcludeApps));
    }
    if (previous.topBar !== settings.topBar) void window.dockAPI?.setTopBar?.(Boolean(settings.topBar));
    if (previous.topBarAllDisplays !== settings.topBarAllDisplays) void window.dockAPI?.setTopBarAllDisplays?.(Boolean(settings.topBarAllDisplays));
    if (previous.desktopWidgets !== settings.desktopWidgets) void window.dockAPI?.setDesktopWidgetsWindow?.(Boolean(settings.desktopWidgets));
    if (previous.glassNotifications !== settings.glassNotifications) void window.dockAPI?.setGlassNotificationsWindow?.(Boolean(settings.glassNotifications));
    if (previous.glassStartMenu !== settings.glassStartMenu) {
      renderDock();
      if (!settings.glassStartMenu && glassStartMenuPopover && !glassStartMenuPopover.hidden) closeAllStatusFlyouts();
    }
    if (previous.dockShape !== settings.dockShape) {
      syncDockIslandsLayout();
      requestAnimationFrame(() => syncDockIslandsLayout());
    }
    if (previous.dynamicIsland !== settings.dynamicIsland || previous.screenshotFlyin !== settings.screenshotFlyin) {
      void window.dockAPI?.setScreenshotFlyin?.(Boolean(settings.dynamicIsland && settings.screenshotFlyin !== false));
    }
    if (previous.dynamicIsland !== settings.dynamicIsland || previous.downloadFlyin !== settings.downloadFlyin) {
      void window.dockAPI?.setDownloadFlyin?.(Boolean(settings.dynamicIsland && settings.downloadFlyin !== false));
    }
    if (previous.dynamicIsland !== settings.dynamicIsland || previous.otpCapture !== settings.otpCapture) {
      void window.dockAPI?.setOtpCapture?.(Boolean(settings.dynamicIsland && settings.otpCapture !== false));
    }
    if (previous.glassAltTab !== settings.glassAltTab) {
      void window.dockAPI?.setGlassAltTab?.(settings.glassAltTab === true);
    }
    if (previous.desktopDblClickToggleIcons !== settings.desktopDblClickToggleIcons) {
      void window.dockAPI?.setDesktopDblClickToggle?.(settings.desktopDblClickToggleIcons === true);
    }
    if (previous.presentationMode !== settings.presentationMode) {
      void syncPresentationDesktopIcons(settings.presentationMode === true);
    }
    try {
      const demoRaw = localStorage.getItem(V034_DEMO_KEY);
      if (demoRaw) {
        const demo = JSON.parse(demoRaw);
        const ts = Number(demo?.ts) || 0;
        if (demo?.action && ts > (window.__lumeLastV034DemoTs || 0) && (Date.now() - ts) < 4000) {
          window.__lumeLastV034DemoTs = ts;
          runV034DemoAction(demo.action);
        }
      }
    } catch {}
    if (previous.snapZonesEnabled !== settings.snapZonesEnabled || previous.snapZonesLayout !== settings.snapZonesLayout || previous.snapZonesRatio !== settings.snapZonesRatio) {
      void window.dockAPI?.setSnapZones?.(Boolean(settings.snapZonesEnabled), settings.snapZonesLayout || 'code-browse', settings.snapZonesRatio || 65);
    }
    if (previous.taskbarMode !== settings.taskbarMode) {
      if (window.dockAPI?.setTaskbarMode) void window.dockAPI.setTaskbarMode(settings.taskbarMode || 'off');
      else void window.dockAPI?.setTaskbarAutoHide?.(settings.taskbarMode !== 'off');
    }
    if (previous.taskbarAppearance !== settings.taskbarAppearance) {
      void window.dockAPI?.setTaskbarAppearance?.(settings.taskbarAppearance || 'default', document.documentElement.dataset.theme !== 'light');
    }
    if (previous.autoHide !== settings.autoHide) void window.dockAPI?.setAutoHide?.(settings.autoHide);
    if (previous.displayMode !== settings.displayMode) void window.dockAPI?.setDisplayMode?.(settings.displayMode);
    if (previous.mediaBar !== settings.mediaBar || previous.dynamicIsland !== settings.dynamicIsland || previous.topBar !== settings.topBar || previous.floatingLyrics !== settings.floatingLyrics) {
      renderMediaBar();
      void window.dockAPI?.setMediaEnabled?.(needsMediaPolling());
    }
    if (previous.launcherShortcut !== settings.launcherShortcut) void window.dockAPI?.setLauncherShortcut?.(settings.launcherShortcut);
    if (previous.clipboardShortcut !== settings.clipboardShortcut) void window.dockAPI?.setClipboardShortcut?.(settings.clipboardShortcut || '');
    if (previous.winSnapHotkeys !== settings.winSnapHotkeys) void window.dockAPI?.setWindowSnapHotkeys?.(Boolean(settings.winSnapHotkeys));
    if (previous.slotShortcutMode !== settings.slotShortcutMode) void window.dockAPI?.setSlotShortcutMode?.(settings.slotShortcutMode);
    if (previous.launch !== settings.launch && !settings.launchElevated && !window.dockAPI?.configureLoginItem) {
      void window.dockAPI?.setLoginItem?.(settings.launch);
    }
  } else if (isMirrorDock && previous.mediaBar !== settings.mediaBar) {
    renderMediaBar();
  }
  if (previous.dynamicIcons !== settings.dynamicIcons) {
    window.lumeDynamicIconsEnabled = settings.dynamicIcons !== false;
    renderDock();
  }
  if (previous.iconSize !== settings.iconSize || previous.iconGap !== settings.iconGap || previous.magnify !== settings.magnify || previous.hoverEffect !== settings.hoverEffect || previous.magnifyScale !== settings.magnifyScale || previous.magnifyRange !== settings.magnifyRange || previous.hoverSpeed !== settings.hoverSpeed || previous.hoverLift !== settings.hoverLift || previous.hoverSpring !== settings.hoverSpring || previous.dockPosition !== settings.dockPosition) {
    dockMotion.reset();
    dockMotion.refresh();
    if (previous.dockPosition !== settings.dockPosition && !isSettingsWindow && !isTopBarWindow) {
      requestAnimationFrame(() => { dockMotion.refresh(); scheduleReportHitRects(); });
      setTimeout(() => { dockMotion.refresh(); scheduleReportHitRects(); }, 140);
    }
  } else if ((previous.hideDockBackground !== settings.hideDockBackground || previous.iconReflection !== settings.iconReflection) && !isSettingsWindow && !isTopBarWindow) {
    dockMotion.refresh({ preservePointer: true });
    scheduleReportHitRects();
    setTimeout(() => scheduleReportHitRects(), 80);
  }
  statusCopy.textContent = `已固定 ${items.filter(item => item.type !== 'separator').length} 个应用`;
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (document.querySelector('dialog[open]')) return;
  if (hasOpenStatusFlyout()) {
    event.preventDefault();
    closeAllStatusFlyouts();
    return;
  }
  if (windowPopover && !windowPopover.hidden) {
    event.preventDefault();
    closeWindowPopover({ immediate: true });
    return;
  }
  if (groupPopover && !groupPopover.hidden) {
    event.preventDefault();
    closeGroupPopover();
    return;
  }
  if (folderStackPanel && !folderStackPanel.hidden) {
    event.preventDefault();
    closeFolderStack();
    return;
  }
  if (isSettingsWindow) closeSettings();
});

// === Dynamic live icons (Clock / Calendar / Spinning Media Disc) ===
function refreshDynamicIconsInDock() {
  if (isSettingsWindow || isTopBarWindow || !dockRow) return;
  const enabled = settings.dynamicIcons !== false;
  const now = new Date();
  const dark = document.documentElement.dataset.theme !== 'light';
  const lang = activeLocale();
  const accent = settings.accentColor || '#0A84FF';
  const playing = Boolean(window.lumeMediaPlaying);
  for (const article of dockRow.querySelectorAll('.dock-item[data-id]')) {
    const item = items.find(i => i.id === article.dataset.id);
    if (!item || window.customIconStore?.get(item)) continue;
    const dk = window.dockIcons?.dynamicKindFor?.(item);
    const img = article.querySelector('.dock-icon img');
    if (!img) continue;
    if (!dk) {
      if (article.classList.contains('is-media-spinning')) {
        article.classList.remove('is-media-spinning');
        const restored = window.dockIcons?.preferred?.(item) || window.dockIcons?.fallback?.(item);
        if (restored) img.src = restored;
      }
      continue;
    }
    if (dk === 'clock' && enabled) {
      img.src = window.dockIcons.dynamicClockDataUrl(now, dark);
    } else if (dk === 'calendar' && enabled) {
      const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${lang}`;
      if (dateKey !== refreshDynamicIconsInDock._dateKey || !img.src.startsWith('data:image/svg+xml')) {
        img.src = window.dockIcons.dynamicCalendarDataUrl(now, lang);
        refreshDynamicIconsInDock._dateKey = dateKey;
      }
    } else if (dk === 'media-disc') {
      article.classList.toggle('is-media-spinning', enabled && playing);
      if (enabled) img.src = window.dockIcons.dynamicMediaDiscDataUrl(playing, accent, window.lumeMediaCover || '');
    }
  }
}
if (!isSettingsWindow && !isTopBarWindow) {
  let lastDynamicIconDayCheckAt = 0;
  setInterval(() => {
    if (!isForegroundActive() || gameModeActive || settings.dynamicIcons === false) return;
    const hasClock = items.some(i => window.dockIcons?.dynamicKindFor?.(i) === 'clock');
    const nowMs = Date.now();
    if (!hasClock && (nowMs - lastDynamicIconDayCheckAt) < 30_000) return;
    lastDynamicIconDayCheckAt = nowMs;
    const now = new Date(nowMs);
    const dateKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${activeLocale()}`;
    if (hasClock || dateKey !== refreshDynamicIconsInDock._dateKey) refreshDynamicIconsInDock();
  }, 1000);
}

// === Dock wheel & precision touchpad two-finger horizontal swipe switch Virtual Desktops ===
let lastDesktopWheelAt = 0;
let desktopWheelAccum = 0;
let desktopWheelLastEventAt = 0;
function handleDesktopWheel(event) {
  if (!settings.wheelSwitchDesktop || !window.dockAPI?.switchVirtualDesktop) return;
  if (event.target.closest('.dock-item, .sound-chip, .media-chip, .topbar-media, .window-popover, .tray-proxy-popover')) return;
  if (dockRow?.classList.contains('is-scrollable') && event.target.closest('#dockRow')) return;
  const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
  const delta = horizontal ? event.deltaX : event.deltaY;
  if (Math.abs(delta) < 3) return;
  event.preventDefault();
  const now = performance.now();
  if (now - lastDesktopWheelAt < 420) {
    desktopWheelAccum = 0;
    return;
  }
  if (now - desktopWheelLastEventAt > 240) desktopWheelAccum = 0;
  desktopWheelLastEventAt = now;
  // Precision touchpad emits many small deltaX steps; accumulate momentum and fire once cleanly.
  if (horizontal && Math.abs(delta) < 60) {
    desktopWheelAccum += delta;
    if (Math.abs(desktopWheelAccum) < 65) return;
    const dir = desktopWheelAccum > 0 ? 1 : -1;
    desktopWheelAccum = 0;
    lastDesktopWheelAt = now;
    void window.dockAPI.switchVirtualDesktop(dir);
    return;
  }
  if (Math.abs(delta) < 10) return;
  desktopWheelAccum = 0;
  lastDesktopWheelAt = now;
  void window.dockAPI.switchVirtualDesktop(delta > 0 ? 1 : -1);
}
if (!isSettingsWindow) {
  dockShell?.addEventListener('wheel', handleDesktopWheel, { passive: false });
}

// === Zero-injection System Tray Proxy Popover + Built-in Status Flyouts (Calendar / Volume / Perf) ===
const trayProxyPopover = document.querySelector('#trayProxyPopover');
const trayProxyList = document.querySelector('#trayProxyList');
const trayProxyEmpty = document.querySelector('#trayProxyEmpty');
const calendarPopover = document.querySelector('#calendarPopover');
const volumePopover = document.querySelector('#volumePopover');
const perfPopover = document.querySelector('#perfPopover');
const focusHubPopover = document.querySelector('#focusHubPopover');
const eyedropperPopover = document.querySelector('#eyedropperPopover');
const weatherPopover = document.querySelector('#weatherPopover');
const dropShelfPopover = document.querySelector('#dropShelfPopover');
const activeAppMenuPopover = document.querySelector('#activeAppMenuPopover');
const clipboardPopover = document.querySelector('#clipboardPopover');
const glassStartMenuPopover = document.querySelector('#glassStartMenuPopover');
let startMenuExpandedHeight = false;
let trayProxyLoading = false;
let calViewYear = new Date().getFullYear();
let calViewMonth = new Date().getMonth();
// currentVolumeState initialized near top of file for live Dock volume widget safety.
let perfFlyoutTimer = null;

function hasOpenStatusFlyout() {
  return [trayProxyPopover, calendarPopover, volumePopover, perfPopover, focusHubPopover, eyedropperPopover, weatherPopover, dropShelfPopover, activeAppMenuPopover, clipboardPopover, glassStartMenuPopover].some(el => el && !el.hidden);
}

function closeAllStatusFlyouts({ restoreWindow = true } = {}) {
  const wasOpen = hasOpenStatusFlyout();
  const wasStartExpanded = startMenuExpandedHeight;
  startMenuExpandedHeight = false;
  trayProxyShowHidden = false;
  if (typeof glassStartMenuCtrl !== 'undefined') glassStartMenuCtrl?.resetPowerConfirm?.();
  stopEyedropperPolling();
  for (const el of [trayProxyPopover, calendarPopover, volumePopover, perfPopover, focusHubPopover, eyedropperPopover, weatherPopover, dropShelfPopover, activeAppMenuPopover, clipboardPopover, glassStartMenuPopover]) {
    if (el) el.hidden = true;
  }
  if (typeof v034Ctrl !== 'undefined') v034Ctrl?.hideClipboardPreviewBox?.();
  clearInterval(perfFlyoutTimer);
  perfFlyoutTimer = null;
  if (!wasOpen || !restoreWindow) return;
  if (isTopBarWindow) {
    void window.dockAPI?.setTopBarHeight?.(32);
  } else if (!launcher.isOpen() && !settingsPanel.classList.contains('is-open')) {
    if (wasStartExpanded) void window.dockAPI?.setHeight?.(collapsedHeight());
    void window.dockAPI?.setPopoverOpen?.(false);
    scheduleReportHitRects();
  }
}

let statusFlyoutOpenedAt = 0;

async function openStatusFlyout(targetEl, topBarHeightPx) {
  if (!targetEl) return false;
  if (!targetEl.hidden) {
    closeAllStatusFlyouts();
    return false;
  }
  closeAllStatusFlyouts({ restoreWindow: false });
  statusFlyoutOpenedAt = performance.now();
  if (isTopBarWindow) {
    await window.dockAPI?.setTopBarHeight?.(topBarHeightPx);
  } else {
    closeWindowPopover();
    closeFolderStack({ restoreHeight: false });
    closeGroupPopover({ restoreHeight: false });
    await window.dockAPI?.setPopoverOpen?.(true);
  }
  targetEl.hidden = false;
  scheduleReportHitRects();
  return true;
}

const TRAY_ICON_ALIAS_GROUPS = [
  ['wetype', ['微信输入法', 'wetype']],
  ['wechat', ['微信', 'wechat', 'weixin']],
  ['leigod', ['雷神', 'leigod', 'leishen']],
  ['huorong', ['火绒', 'huorong', 'usysdiag', 'hipstray']],
  ['uuremote', ['uu远程', 'uuremote']],
  ['uubooster', ['uu加速器', 'uubooster', 'neteaseuu']],
  ['cloudmusic', ['网易云', 'cloudmusic']],
  ['qqmusic', ['qq音乐', 'qqmusic']],
  ['heybox', ['小黑盒', 'heybox']],
  ['thunder', ['迅雷', 'xunlei', 'thunder']],
  ['sunlogin', ['向日葵', 'sunlogin']],
  ['baidunetdisk', ['百度网盘', 'baidunetdisk']],
  ['aliyundrive', ['阿里云盘', 'aliyundrive', 'alidrive']],
  ['quark', ['夸克网盘', 'quarkclouddrive']],
];

function trayIconAliasGroupOf(raw) {
  const s = String(raw || '').trim().toLowerCase().replace(/[\s\-_.:：()（）[\]·—|]+/g, '');
  if (!s) return '';
  for (const [id, keywords] of TRAY_ICON_ALIAS_GROUPS) {
    if (keywords.some(k => s.includes(k))) return id;
  }
  return '';
}

function exeStemOf(targetPath) {
  const raw = String(targetPath || '').trim().replace(/^"+|"+$/g, '');
  if (!raw) return '';
  const tail = raw.split(/[\\/]/).pop() || '';
  return tail.replace(/\.(exe|lnk|appref-ms)$/i, '').toLowerCase();
}

function resolveLocalTrayIcon(entry) {
  if (entry?.icon && typeof entry.icon === 'string' && entry.icon.startsWith('data:image/')) {
    return entry.icon;
  }
  const clean = String(entry?.name || '').trim().toLowerCase();
  const entryTargetStem = exeStemOf(entry?.target);
  const entryGroup = trayIconAliasGroupOf(clean) || trayIconAliasGroupOf(entry?.target);
  if (!clean && !entryTargetStem) return '';
  const base = clean.split(/\s[-—·|]\s|\s*\(|\s*（|\(|[:：·—]/)[0].trim();

  const matchesCandidate = (candName, candTarget) => {
    const an = String(candName || '').trim().toLowerCase();
    const candStem = exeStemOf(candTarget);
    const candGroup = trayIconAliasGroupOf(an) || trayIconAliasGroupOf(candTarget);
    if (entryGroup && candGroup && entryGroup !== candGroup) return false;
    if (entryTargetStem && candStem && entryTargetStem.length >= 3 && entryTargetStem === candStem) return true;
    if (entryGroup && candGroup && entryGroup === candGroup) return true;
    if (!an) return false;
    return an === clean || an === base || (base.length >= 2 && (an.includes(base) || base.includes(an)));
  };

  // 1. Check sibling tray items that already have a live extracted HD icon (handles UIA/resident pairs).
  const siblingPool = [...(Array.isArray(dockTrayItems) ? dockTrayItems : []), ...(Array.isArray(settingsTrayCache) ? settingsTrayCache : [])];
  for (const sib of siblingPool) {
    if (!sib || sib === entry || typeof sib.icon !== 'string' || !sib.icon.startsWith('data:image/')) continue;
    if (matchesCandidate(sib.name, sib.target)) return sib.icon;
  }

  // 2. Fall back to pinned Dock apps & Start Menu / Desktop scanned app library (including custom icons).
  const pool = [...flattenPinnedApps(items), ...(Array.isArray(libraryItems) ? libraryItems : [])];
  for (const app of pool) {
    if (!matchesCandidate(app?.name, app?.target)) continue;
    const custom = window.customIconStore?.get?.(app);
    if (custom) return custom;
    if (app.icon && typeof app.icon === 'string' && app.icon.startsWith('data:image/')) return app.icon;
  }
  return '';
}

const TRAY_POPOVER_OFFSET_KEY = 'lume-dock-tray-popover-offset-v1';
let trayProxyAnchorEl = null;
let trayProxyMode = 'all';
let trayProxyCustomOffset = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(TRAY_POPOVER_OFFSET_KEY) || 'null');
    if (raw && Number.isFinite(raw.dx) && Number.isFinite(raw.dy)) {
      return { dx: Math.round(raw.dx), dy: Math.round(raw.dy) };
    }
  } catch {}
  return { dx: 0, dy: 0 };
})();

function saveTrayProxyCustomOffset(dx, dy) {
  trayProxyCustomOffset = { dx: Math.round(dx), dy: Math.round(dy) };
  try {
    if (trayProxyCustomOffset.dx === 0 && trayProxyCustomOffset.dy === 0) {
      localStorage.removeItem(TRAY_POPOVER_OFFSET_KEY);
    } else {
      localStorage.setItem(TRAY_POPOVER_OFFSET_KEY, JSON.stringify(trayProxyCustomOffset));
    }
  } catch {}
  const resetBtn = document.querySelector('#trayProxyResetPos');
  if (resetBtn) resetBtn.hidden = Math.abs(trayProxyCustomOffset.dx) <= 4 && Math.abs(trayProxyCustomOffset.dy) <= 4;
}

function computeTrayProxyBasePosition() {
  if (!trayProxyPopover || trayProxyPopover.hidden || isTopBarWindow) return null;
  const popRect = trayProxyPopover.getBoundingClientRect();
  const popW = Math.max(196, Math.ceil(popRect.width || trayProxyPopover.offsetWidth || 244));
  const popH = Math.max(88, Math.ceil(popRect.height || trayProxyPopover.offsetHeight || 168));
  const vw = Math.max(240, window.innerWidth || 0);
  const vh = Math.max(160, window.innerHeight || 0);
  const dockEl = document.querySelector('#dock');
  const dockRect = dockEl?.getBoundingClientRect?.() || { left: 0, top: vh - 76, right: vw, bottom: vh, width: vw, height: 76 };
  const liveAnchor = (trayProxyAnchorEl && document.contains(trayProxyAnchorEl))
    ? trayProxyAnchorEl
    : (document.querySelector('.dock-tray-more') || document.querySelector('.dock-tray-folder') || document.querySelector('.dock-tray-stack') || document.querySelector('.dock-tray-item[data-tray-id]') || document.querySelector('#trayProxyBtn') || dockEl);
  const anchorRect = liveAnchor?.getBoundingClientRect?.() || dockRect;
  const pos = settings.dockPosition || 'bottom';
  let baseLeft = anchorRect.left + anchorRect.width / 2 - popW / 2;
  const visibleDockTop = Math.max(dockRect.top, anchorRect.top - 14);
  const visibleDockBottom = Math.min(dockRect.bottom, anchorRect.bottom + 14);
  let baseTop = visibleDockTop - popH - 12;
  let origin = 'bottom center';
  if (pos === 'top') {
    baseTop = visibleDockBottom + 12;
    origin = 'top center';
  } else if (pos === 'left') {
    baseLeft = Math.min(dockRect.right, anchorRect.right + 14) + 12;
    baseTop = anchorRect.top + anchorRect.height / 2 - popH / 2;
    origin = 'left center';
  } else if (pos === 'right') {
    baseLeft = Math.max(dockRect.left, anchorRect.left - 14) - popW - 12;
    baseTop = anchorRect.top + anchorRect.height / 2 - popH / 2;
    origin = 'right center';
  }
  const margin = 10;
  baseLeft = Math.max(margin, Math.min(vw - popW - margin, Math.round(baseLeft)));
  baseTop = Math.max(margin, Math.min(vh - popH - margin, Math.round(baseTop)));
  return { baseLeft, baseTop, popW, popH, vw, vh, margin, origin };
}

function positionTrayProxyPopover() {
  if (!trayProxyPopover || trayProxyPopover.hidden) return;
  if (isTopBarWindow) {
    trayProxyPopover.style.left = '';
    trayProxyPopover.style.top = '';
    trayProxyPopover.style.right = '';
    return;
  }
  const geom = computeTrayProxyBasePosition();
  if (!geom) return;
  const { baseLeft, baseTop, popW, popH, vw, vh, margin, origin } = geom;
  const left = Math.max(margin, Math.min(vw - popW - margin, baseLeft + trayProxyCustomOffset.dx));
  const top = Math.max(margin, Math.min(vh - popH - margin, baseTop + trayProxyCustomOffset.dy));
  trayProxyPopover.style.left = `${Math.round(left)}px`;
  trayProxyPopover.style.top = `${Math.round(top)}px`;
  trayProxyPopover.style.right = 'auto';
  trayProxyPopover.style.bottom = 'auto';
  trayProxyPopover.style.transformOrigin = origin;
  const resetBtn = document.querySelector('#trayProxyResetPos');
  if (resetBtn) resetBtn.hidden = Math.abs(trayProxyCustomOffset.dx) <= 4 && Math.abs(trayProxyCustomOffset.dy) <= 4;
}

async function refreshTrayProxyList() {
  if (!trayProxyList || trayProxyLoading) return;
  trayProxyLoading = true;
  try {
    const res = await window.dockAPI?.listSystemTrayIcons?.();
    const rawList = Array.isArray(res?.items) ? res.items.slice(0, 24) : [];
    if (!isSettingsWindow && !isTopBarWindow && settings.showDockTray) {
      const nextSig = rawList.map(t => `${t.name}|${t.source}|${t.target || ''}|${t.runningHidden ? 1 : 0}|${t.icon ? 1 : 0}`).join(';');
      if (nextSig !== dockTraySignature) {
        dockTrayItems = rawList;
        dockTraySignature = nextSig;
        renderDock();
      }
    }
    const activeTray = computeVisibleDockTrayItems(rawList, { respectMode: false });
    const hiddenEntries = rawList.filter(entry => isTrayEntryHidden(entry));
    const currentMode = settings.dockTrayMode || (settings.showDockTray === false ? 'off' : 'expanded');
    const inlineLimit = getEffectiveTrayInlineLimit();
    const isOverflowOnly = trayProxyMode === 'overflow'
      && !isTopBarWindow
      && currentMode === 'expanded'
      && activeTray.length > inlineLimit;
    const baseVisible = isOverflowOnly ? activeTray.slice(inlineLimit) : activeTray;
    const showHiddenNow = trayProxyShowHidden || (currentMode === 'expanded' && !isOverflowOnly && hiddenEntries.length > 0);
    const list = showHiddenNow ? [...baseVisible, ...hiddenEntries] : baseVisible;
    const isEn = activeLocale() === 'en-US';
    syncTrayProxyLayoutUi();
    const titleEl = document.querySelector('#trayProxyTitle');
    if (titleEl) {
      titleEl.textContent = isOverflowOnly
        ? (isEn ? 'More Tray' : '更多托盘')
        : (isEn ? 'System Tray' : '系统托盘');
    }
    const countEl = document.querySelector('#trayProxyCount');
    if (countEl) {
      countEl.textContent = String(list.length);
      countEl.hidden = list.length === 0;
    }
    const showHiddenBtn = document.querySelector('#trayProxyShowHidden');
    if (showHiddenBtn) {
      showHiddenBtn.hidden = hiddenEntries.length === 0;
      showHiddenBtn.classList.toggle('is-active', showHiddenNow);
      const hiddenTip = showHiddenNow
        ? (isEn ? 'Hide muted tray items' : '收起已隐藏托盘')
        : (isEn ? `Show hidden (${hiddenEntries.length})` : `显示已隐藏 (${hiddenEntries.length})`);
      showHiddenBtn.title = hiddenTip;
      showHiddenBtn.setAttribute('aria-label', hiddenTip);
    }
    const cols = Math.max(2, Math.min(4, list.length || 3));
    trayProxyList.style.setProperty('--tray-cols', String(cols));
    const hadItems = trayProxyList.children.length > 0;
    trayProxyList.replaceChildren();
    if (!hadItems) {
      trayProxyList.scrollTop = 0;
      trayProxyList.scrollLeft = 0;
    }
    if (!list.length) {
      if (trayProxyEmpty) {
        trayProxyEmpty.textContent = isEn ? 'No hidden tray apps right now' : '暂无更多后台托盘应用';
        trayProxyEmpty.hidden = false;
      }
      syncTrayProxyLayoutUi();
      positionTrayProxyPopover();
      scheduleReportHitRects();
      return;
    }
    if (trayProxyEmpty) trayProxyEmpty.hidden = true;
    for (const entry of list) {
      const hiddenEntry = isTrayEntryHidden(entry);
      const shownOnDock = isTrayEntryShownOnDock(entry, activeTray);
      const itemEl = document.createElement('div');
      itemEl.setAttribute('role', 'listitem');
      itemEl.tabIndex = 0;
      itemEl.className = `tray-proxy-item${hiddenEntry ? ' is-hidden-tray' : ''}${shownOnDock ? ' is-pinned-tray' : ''}`;
      itemEl.dataset.trayEntryKey = trayEntryHideKey(entry);
      itemEl.title = isEn
        ? `${entry.name}${shownOnDock ? ' (On Dock)' : ''} · Click to open · Right-click for menu`
        : `${entry.name}${hiddenEntry ? '（已收起）' : (shownOnDock ? '（已在 Dock 显示）' : '')} · 左键直唤 · 右键菜单`;
      itemEl.setAttribute('aria-label', itemEl.title);
      const iconWrap = document.createElement('span');
      iconWrap.className = 'tray-proxy-icon-wrap';
      const iconSrc = resolveLocalTrayIcon(entry);
      if (iconSrc) {
        const img = document.createElement('img');
        img.className = 'tray-proxy-img';
        img.src = iconSrc;
        img.alt = '';
        iconWrap.appendChild(img);
      } else {
        const badge = document.createElement('span');
        badge.className = 'tray-proxy-badge';
        badge.textContent = (entry.name || '?').slice(0, 1).toUpperCase();
        iconWrap.appendChild(badge);
      }
      if (entry.runningHidden && !hiddenEntry) {
        const dot = document.createElement('span');
        dot.className = 'tray-proxy-dot';
        iconWrap.appendChild(dot);
      }
      itemEl.appendChild(iconWrap);
      const label = document.createElement('span');
      label.className = 'tray-proxy-name';
      label.textContent = entry.name;
      itemEl.appendChild(label);
      const switchWrap = document.createElement('label');
      switchWrap.className = 'tray-proxy-dock-switch';
      switchWrap.title = isEn
        ? (shownOnDock ? 'Shown on Dock bar (toggle off to tuck)' : 'Show this app on the Dock bar')
        : (shownOnDock ? '已显示在程序坞（关闭可收起至托盘抽屉）' : '开启后直接显示在程序坞上');
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.className = 'tray-dock-toggle';
      toggle.checked = shownOnDock;
      toggle.setAttribute('aria-label', isEn ? `Show ${entry.name} on Dock` : `在程序坞上显示 ${entry.name}`);
      switchWrap.addEventListener('click', (ev) => ev.stopPropagation());
      switchWrap.addEventListener('mousedown', (ev) => ev.stopPropagation());
      toggle.addEventListener('change', (ev) => {
        ev.stopPropagation();
        setTrayEntryDockVisible(entry, toggle.checked);
      });
      switchWrap.appendChild(toggle);
      itemEl.appendChild(switchWrap);
      itemEl.addEventListener('click', (ev) => {
        if (ev.target.closest?.('.tray-proxy-dock-switch')) return;
        void activateTrayEntry(entry, { closeFlyout: true });
      });
      itemEl.addEventListener('keydown', (ev) => {
        if (ev.target !== itemEl) return;
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          void activateTrayEntry(entry, { closeFlyout: true });
        }
      });
      itemEl.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        void openTrayEntryContextMenu(entry, ev, { anchorEl: itemEl, fromFlyout: true });
      });
      trayProxyList.appendChild(itemEl);
    }
    syncTrayProxyLayoutUi();
    if (trayProxyList) {
      trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
    }
    positionTrayProxyPopover();
    requestAnimationFrame(() => {
      if (trayProxyList) {
        trayProxyList.classList.toggle('has-scroll', trayProxyList.scrollHeight > trayProxyList.clientHeight + 2);
      }
      positionTrayProxyPopover();
      scheduleReportHitRects();
    });
  } catch {
    if (trayProxyEmpty) trayProxyEmpty.hidden = false;
  } finally {
    trayProxyLoading = false;
  }
}

async function openTrayProxyPopover({ anchorEl = null, mode = 'all' } = {}) {
  trayProxyAnchorEl = anchorEl || document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id], #trayProxyBtn, #tbTrayProxyBtn');
  trayProxyMode = mode === 'overflow' ? 'overflow' : 'all';
  syncTrayProxyLayoutUi();
  if (!isTopBarWindow) {
    dockMotion.reset();
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }
  const layout = settings.dockTrayLayout || 'horizontal';
  const topH = layout === 'vertical' ? 404 : (layout === 'horizontal' ? 160 : 340);
  if (!(await openStatusFlyout(trayProxyPopover, topH))) return;
  if (trayProxyList) {
    trayProxyList.scrollTop = 0;
    trayProxyList.scrollLeft = 0;
  }
  positionTrayProxyPopover();
  await refreshTrayProxyList();
  requestAnimationFrame(() => {
    positionTrayProxyPopover();
    scheduleReportHitRects();
  });
}

function renderCalendarFlyout() {
  const grid = document.querySelector('#calGrid');
  const monthLabel = document.querySelector('#calMonthLabel');
  const lunarSummary = document.querySelector('#calLunarSummary');
  if (!grid || !window.lumeCalendar) return;
  const today = new Date();
  const isEn = activeLocale() === 'en-US';
  if (monthLabel) {
    monthLabel.textContent = isEn
      ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long' }).format(new Date(calViewYear, calViewMonth, 1))
      : `${calViewYear}年${calViewMonth + 1}月`;
  }
  const todayLunar = window.lumeCalendar.getLunarInfo(today);
  if (lunarSummary) {
    lunarSummary.textContent = todayLunar.month
      ? `${todayLunar.yearName ? `${todayLunar.yearName}年 ` : ''}${todayLunar.month}${todayLunar.dayText}${todayLunar.festival ? ` · ${todayLunar.festival}` : ''}`
      : '';
  }
  const weekdaysEl = document.querySelector('#calWeekdays');
  if (weekdaysEl) {
    const names = isEn ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] : ['一', '二', '三', '四', '五', '六', '日'];
    [...weekdaysEl.children].forEach((span, idx) => { span.textContent = names[idx] || ''; });
  }
  const { cells } = window.lumeCalendar.buildMonthGrid(calViewYear, calViewMonth, today);
  grid.replaceChildren();
  for (const c of cells) {
    const el = document.createElement('div');
    el.className = `cal-cell${c.inMonth ? '' : ' is-outside'}${c.isToday ? ' is-today' : ''}${c.isWeekend ? ' is-weekend' : ''}${c.lunar.isFestival ? ' is-festival' : ''}`;
    el.setAttribute('role', 'gridcell');
    const daySpan = document.createElement('span');
    daySpan.className = 'cal-day';
    daySpan.textContent = String(c.day);
    const subSpan = document.createElement('span');
    subSpan.className = 'cal-sub';
    subSpan.textContent = c.lunar.subLabel || '';
    el.append(daySpan, subSpan);
    grid.appendChild(el);
  }
}

async function toggleCalendarFlyout() {
  const now = new Date();
  calViewYear = now.getFullYear();
  calViewMonth = now.getMonth();
  renderCalendarFlyout();
  await openStatusFlyout(calendarPopover, 356);
}

let lastIslandVolumeKey = null;
function paintVolumeUI(vol) {
  if (!vol) return;
  currentVolumeState = {
    supported: Boolean(vol.supported),
    percent: Math.max(0, Math.min(100, Math.round(Number(vol.percent) || 0))),
    muted: Boolean(vol.muted),
  };
  const icon = currentVolumeState.muted || currentVolumeState.percent === 0 ? '🔇' : currentVolumeState.percent < 45 ? '🔉' : '🔊';
  const pctLabel = document.querySelector('#volPercentLabel');
  const slider = document.querySelector('#volSliderInput');
  const muteBtn = document.querySelector('#volMuteBtn');
  if (pctLabel) pctLabel.textContent = currentVolumeState.muted ? '静音' : `${currentVolumeState.percent}%`;
  if (slider && document.activeElement !== slider) slider.value = String(currentVolumeState.percent);
  if (muteBtn) {
    muteBtn.textContent = icon;
    muteBtn.classList.toggle('is-muted', currentVolumeState.muted);
  }
  const tbSound = document.querySelector('#tbSoundBtn');
  if (tbSound && currentVolumeState.supported) {
    tbSound.textContent = currentVolumeState.muted ? '🔇 静音' : `${icon} ${currentVolumeState.percent}%`;
  }
  if (soundStatusEl && currentVolumeState.supported) {
    soundStatusEl.textContent = currentVolumeState.muted ? '🔇 静音' : `${icon} ${currentVolumeState.percent}%`;
  }
  if (typeof updateDockWidgetVisuals === 'function') updateDockWidgetVisuals();
  if (islandExpanded) paintIslandVolumeControls();
  if (currentVolumeState.supported) {
    const nextVolKey = `${currentVolumeState.muted ? 1 : 0}:${currentVolumeState.percent}`;
    if (lastIslandVolumeKey !== null && nextVolKey !== lastIslandVolumeKey) {
      showDynamicIsland({
        mode: 'volume',
        title: currentVolumeState.muted ? '系统已静音' : `系统音量 ${currentVolumeState.percent}%`,
        sub: '滚轮微调 · 中键静音',
        glyph: icon,
        percent: currentVolumeState.muted ? 0 : currentVolumeState.percent,
        durationMs: 2200,
      });
    }
    lastIslandVolumeKey = nextVolKey;
  }
}

async function refreshSystemVolumeUI() {
  if (!window.dockAPI?.getSystemVolume) return;
  try {
    const vol = await window.dockAPI.getSystemVolume();
    if (vol?.supported) paintVolumeUI(vol);
  } catch {}
}

async function refreshControlCenterBrightness() {
  const wrap = document.querySelector('#ccBrightnessWrap');
  const valEl = document.querySelector('#ccBrightnessVal');
  const slider = document.querySelector('#ccBrightnessSlider');
  if (!wrap || !window.dockAPI?.getDisplayBrightness) return;
  try {
    const st = await window.dockAPI.getDisplayBrightness();
    if (st?.supported) {
      const pct = Math.max(0, Math.min(100, Math.round(Number(st.percent) || 0)));
      wrap.hidden = false;
      if (valEl) valEl.textContent = `${pct}%`;
      if (slider && document.activeElement !== slider) slider.value = String(pct);
    } else {
      wrap.hidden = true;
    }
  } catch {
    wrap.hidden = true;
  }
}

const appMixerTimers = new Map();
function renderControlCenterMixer(sessions) {
  const wrap = document.querySelector('#ccMixerWrap');
  const listEl = document.querySelector('#ccMixerList');
  const countEl = document.querySelector('#ccMixerCount');
  if (!wrap || !listEl) return;
  const rows = Array.isArray(sessions) ? sessions.slice(0, 8) : [];
  if (!rows.length) {
    wrap.hidden = true;
    listEl.innerHTML = '';
    if (countEl) countEl.textContent = '0';
    return;
  }
  wrap.hidden = false;
  if (countEl) countEl.textContent = String(rows.length);
  listEl.innerHTML = rows.map(s => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(s.percent) || 0)));
    const muted = Boolean(s.muted) || pct === 0;
    return `<div class="cc-mixer-row${s.active ? ' is-active' : ''}" data-mixer-pid="${s.pid}" role="listitem">
      <button class="cc-mixer-mute${muted ? ' is-muted' : ''}" type="button" data-mixer-mute="${s.pid}" aria-pressed="${muted}" title="切换静音">${muted ? '🔇' : '🔊'}</button>
      <span class="cc-mixer-name" title="${escapeHtml(s.name)}"><i class="cc-mixer-dot" aria-hidden="true"></i>${escapeHtml(s.name)}</span>
      <input class="vol-range cc-mixer-slider" type="range" min="0" max="100" step="1" value="${pct}" data-mixer-slider="${s.pid}" aria-label="${escapeHtml(s.name)} 音量" />
      <span class="cc-mixer-pct">${muted ? '静音' : `${pct}%`}</span>
    </div>`;
  }).join('');
}

async function refreshControlCenterMixer() {
  const wrap = document.querySelector('#ccMixerWrap');
  if (!wrap || !window.dockAPI?.listAudioSessions) { if (wrap) wrap.hidden = true; return; }
  try {
    const res = await window.dockAPI.listAudioSessions();
    if (res?.supported && Array.isArray(res.sessions) && res.sessions.length) {
      renderControlCenterMixer(res.sessions);
    } else {
      renderControlCenterMixer([]);
    }
  } catch {
    renderControlCenterMixer([]);
  }
}

document.querySelector('#ccMixerList')?.addEventListener('input', (event) => {
  const slider = event.target.closest('[data-mixer-slider]');
  if (!slider) return;
  const pid = Number(slider.dataset.mixerSlider) || 0;
  const pct = Math.max(0, Math.min(100, Math.round(Number(slider.value) || 0)));
  const row = slider.closest('.cc-mixer-row');
  const pctEl = row?.querySelector('.cc-mixer-pct');
  const muteBtn = row?.querySelector('.cc-mixer-mute');
  if (pctEl) pctEl.textContent = pct === 0 ? '静音' : `${pct}%`;
  if (muteBtn) {
    muteBtn.textContent = pct === 0 ? '🔇' : '🔊';
    muteBtn.classList.toggle('is-muted', pct === 0);
    muteBtn.setAttribute('aria-pressed', String(pct === 0));
  }
  clearTimeout(appMixerTimers.get(pid));
  appMixerTimers.set(pid, setTimeout(() => {
    void window.dockAPI?.setAppAudioVolume?.(pid, pct, pct === 0 ? true : false).catch(() => null);
  }, 45));
});

document.querySelector('#ccMixerList')?.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-mixer-mute]');
  if (!btn) return;
  const pid = Number(btn.dataset.mixerMute) || 0;
  const nextMuted = btn.getAttribute('aria-pressed') !== 'true';
  const res = await window.dockAPI?.setAppAudioVolume?.(pid, null, nextMuted).catch(() => null);
  if (res?.supported && Array.isArray(res.sessions)) renderControlCenterMixer(res.sessions);
});

const audioDeviceKindIcon = (kind) => ({ headphones: '🎧', bluetooth: 'ᛒ', monitor: '🖥', usb: '🔌' }[kind] || '🔊');

function renderControlCenterAudioDevices(devices) {
  const wrap = document.querySelector('#ccAudioDevicesWrap');
  const listEl = document.querySelector('#ccAudioDeviceList');
  const countEl = document.querySelector('#ccAudioDevicesCount');
  if (!wrap || !listEl) return;
  const rows = Array.isArray(devices) ? devices.slice(0, 8) : [];
  if (!rows.length) {
    wrap.hidden = true;
    listEl.innerHTML = '';
    if (countEl) countEl.textContent = '0';
    return;
  }
  wrap.hidden = false;
  if (countEl) countEl.textContent = String(rows.length);
  listEl.innerHTML = rows.map(d => `<button class="cc-audio-dev-btn${d.isDefault ? ' is-active' : ''}" type="button" role="listitem" data-audio-dev-id="${escapeHtml(d.id)}" aria-pressed="${Boolean(d.isDefault)}" title="${escapeHtml(d.name)}">
    <span class="cc-audio-dev-ico" aria-hidden="true">${audioDeviceKindIcon(d.kind)}</span>
    <span class="cc-audio-dev-name">${escapeHtml(d.name)}</span>
    ${d.isDefault ? '<span class="cc-audio-dev-check" aria-hidden="true">✓</span>' : ''}
  </button>`).join('');
}

async function refreshControlCenterAudioDevices() {
  const wrap = document.querySelector('#ccAudioDevicesWrap');
  if (!wrap || !window.dockAPI?.listAudioDevices) { if (wrap) wrap.hidden = true; return; }
  try {
    const res = await window.dockAPI.listAudioDevices();
    if (res?.supported && Array.isArray(res.devices) && res.devices.length) {
      renderControlCenterAudioDevices(res.devices);
    } else {
      renderControlCenterAudioDevices([]);
    }
  } catch {
    renderControlCenterAudioDevices([]);
  }
}

document.querySelector('#ccAudioDeviceList')?.addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-audio-dev-id]');
  if (!btn || !window.dockAPI?.setAudioDevice) return;
  const id = btn.dataset.audioDevId;
  if (!id) return;
  const res = await window.dockAPI.setAudioDevice(id).catch(() => null);
  if (res?.supported && Array.isArray(res.devices)) {
    renderControlCenterAudioDevices(res.devices);
    void refreshSystemVolumeUI();
    const active = res.devices.find(d => d.isDefault);
    showToast(active ? `已切换音频输出：${active.name}` : '已切换默认音频输出设备');
  } else {
    showToast(res?.message || '切换音频输出设备失败');
  }
});

async function toggleVolumeFlyout() {
  if (!(await openStatusFlyout(volumePopover, 580))) return;
  void refreshSystemVolumeUI();
  void refreshControlCenterBrightness();
  void refreshControlCenterAudioDevices();
  void refreshControlCenterMixer();
  void refreshKeepAwakeUI();
  const themeTile = document.querySelector('#ccTileTheme span');
  if (themeTile) themeTile.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
}

function buildSparkPoints(samples, maxVal, width = 240, height = 50) {
  if (!samples.length) return '';
  const peak = Math.max(maxVal, 1024);
  const step = samples.length > 1 ? width / (samples.length - 1) : width;
  return samples.map((val, idx) => {
    const x = (idx * step).toFixed(1);
    const ratio = Math.max(0, Math.min(1, val / peak));
    const y = (height - 3 - ratio * (height - 7)).toFixed(1);
    return `${x},${y}`;
  }).join(' ');
}

function recordPerfSample(snap) {
  if (!snap?.supported) return;
  recordPerfSample._lastSnap = snap;
  const hist = recordPerfSample._history || (recordPerfSample._history = []);
  hist.push({ down: Math.max(0, Number(snap.netDownBps) || 0), up: Math.max(0, Number(snap.netUpBps) || 0) });
  if (hist.length > 30) hist.shift();
  const pop = document.querySelector('#perfPopover');
  if (pop && !pop.hidden) renderPerfFlyout(snap);
  if (typeof renderDesktopWidgetsPerf === 'function') renderDesktopWidgetsPerf(snap);
}

function renderPerfFlyout(snap) {
  const s = snap || recordPerfSample._lastSnap;
  const hist = recordPerfSample._history || [];
  const cpu = Math.max(0, Math.min(100, Math.round(Number(s?.cpuPercent) || 0)));
  const mem = Math.max(0, Math.min(100, Math.round(Number(s?.memPercent) || 0)));
  const down = formatCompactRate(s?.netDownBps || 0);
  const up = formatCompactRate(s?.netUpBps || 0);
  const cpuVal = document.querySelector('#perfCpuVal');
  const memVal = document.querySelector('#perfMemVal');
  const cpuBar = document.querySelector('#perfCpuBar');
  const memBar = document.querySelector('#perfMemBar');
  const netLbl = document.querySelector('#perfNetLiveLabel');
  const memDet = document.querySelector('#perfMemDetail');
  const peakLbl = document.querySelector('#perfPeakLabel');
  const rxLine = document.querySelector('#perfSparkRx');
  const txLine = document.querySelector('#perfSparkTx');
  if (cpuVal) cpuVal.textContent = `${cpu}%`;
  if (memVal) memVal.textContent = `${mem}%`;
  if (cpuBar) cpuBar.style.width = `${cpu}%`;
  if (memBar) memBar.style.width = `${mem}%`;
  if (netLbl) netLbl.textContent = `↓${down}/s ↑${up}/s`;
  const gpuSuffix = Number.isFinite(s?.gpuPercent) ? ` · GPU ${Math.round(s.gpuPercent)}%` : '';
  if (memDet) memDet.textContent = (s?.memTotalGb ? `${s.memUsedGb} / ${s.memTotalGb} GB` : `MEM ${mem}%`) + gpuSuffix;
  const downs = hist.map(p => p.down);
  const ups = hist.map(p => p.up);
  const peak = Math.max(1024, ...downs, ...ups);
  if (peakLbl) peakLbl.textContent = `峰值 ${formatCompactRate(peak)}/s`;
  if (rxLine) rxLine.setAttribute('points', buildSparkPoints(downs, peak));
  if (txLine) txLine.setAttribute('points', buildSparkPoints(ups, peak));
}

async function togglePerfFlyout() {
  if (!(await openStatusFlyout(perfPopover, 266))) return;
  const pull = async () => {
    try {
      const snap = await window.dockAPI?.getSystemMonitor?.();
      if (snap?.supported) recordPerfSample(snap);
      else renderPerfFlyout(recordPerfSample._lastSnap);
    } catch {
      renderPerfFlyout(recordPerfSample._lastSnap);
    }
  };
  await pull();
  clearInterval(perfFlyoutTimer);
  perfFlyoutTimer = setInterval(() => { if (!perfPopover.hidden) void pull(); }, 1500);
}

document.querySelector('#calPrevMonthBtn')?.addEventListener('click', () => {
  calViewMonth -= 1;
  if (calViewMonth < 0) { calViewMonth = 11; calViewYear -= 1; }
  renderCalendarFlyout();
});
document.querySelector('#calNextMonthBtn')?.addEventListener('click', () => {
  calViewMonth += 1;
  if (calViewMonth > 11) { calViewMonth = 0; calViewYear += 1; }
  renderCalendarFlyout();
});
document.querySelector('#calTodayBtn')?.addEventListener('click', () => {
  const now = new Date();
  calViewYear = now.getFullYear();
  calViewMonth = now.getMonth();
  renderCalendarFlyout();
});
document.querySelector('#calOpenSettingsBtn')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openTarget?.('ms-settings:dateandtime');
});
let volSendTimer = null;
document.querySelector('#volSliderInput')?.addEventListener('input', (event) => {
  const val = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
  paintVolumeUI({ supported: true, percent: val, muted: val === 0 });
  clearTimeout(volSendTimer);
  volSendTimer = setTimeout(() => {
    void window.dockAPI?.setSystemVolume?.(val, val === 0 ? true : false).then(v => { if (v?.supported) paintVolumeUI(v); });
  }, 35);
});
document.querySelector('#volMuteBtn')?.addEventListener('click', async () => {
  const nextMuted = !currentVolumeState.muted;
  if (window.dockAPI?.setSystemVolume) {
    const v = await window.dockAPI.setSystemVolume(null, nextMuted);
    if (v?.supported) paintVolumeUI(v);
  } else if (window.dockAPI?.adjustVolume) {
    await window.dockAPI.adjustVolume(0, true);
  }
});
document.querySelector('#volOpenSettingsBtn')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openTarget?.('ms-settings:sound');
});
let brightnessSendTimer = null;
document.querySelector('#ccBrightnessSlider')?.addEventListener('input', (event) => {
  const pct = Math.max(0, Math.min(100, Math.round(Number(event.currentTarget.value) || 0)));
  const valEl = document.querySelector('#ccBrightnessVal');
  if (valEl) valEl.textContent = `${pct}%`;
  clearTimeout(brightnessSendTimer);
  brightnessSendTimer = setTimeout(() => {
    void window.dockAPI?.setDisplayBrightness?.(pct).catch(() => null);
  }, 80);
});
document.querySelector('#ccTileAwake')?.addEventListener('click', () => void toggleKeepAwakeMode());
document.querySelector('#ccTileTheme')?.addEventListener('click', async () => {
  await toggleSystemAndDockTheme();
  const sp = document.querySelector('#ccTileTheme span');
  if (sp) sp.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
});
document.querySelector('#ccTileWifi')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openTarget?.('ms-settings:network-wifi');
});
document.querySelector('#ccTileBluetooth')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openTarget?.('ms-settings:bluetooth');
});
async function executePowerAction(act, label = '') {
  const isEn = activeLocale() === 'en-US';
  const prompts = {
    shutdown: isEn ? 'Shut down your PC now? Unsaved work may be lost.' : '确认立即关闭电脑吗？未保存的工作可能会丢失。',
    restart: isEn ? 'Restart your PC now? Unsaved work may be lost.' : '确认立即重启电脑吗？未保存的工作可能会丢失。',
    'sign-out': isEn ? 'Sign out of your current Windows session now?' : '确认注销当前 Windows 账户吗？',
    sleep: isEn ? 'Put your PC to sleep now?' : '确认让电脑立即进入睡眠状态吗？',
  };
  const fallbackLabels = {
    shutdown: isEn ? 'Shut Down' : '关机',
    restart: isEn ? 'Restart' : '重启',
    'sign-out': isEn ? 'Sign Out' : '注销',
    sleep: isEn ? 'Sleep' : '睡眠',
    lock: isEn ? 'Lock Screen' : '锁屏',
  };
  if (prompts[act]) {
    const confirmed = await lumeConfirm({
      title: label || fallbackLabels[act] || (isEn ? 'Power Action' : '电源操作'),
      message: prompts[act],
      confirmText: fallbackLabels[act] || (isEn ? 'Confirm' : '确认'),
      danger: act !== 'sleep',
    });
    if (!confirmed) return false;
  }
  if (!window.dockAPI?.runSystemAction) {
    showToast(isEn ? 'Power actions are available in the Windows app' : '电源操作仅在 Windows 客户端可用');
    return false;
  }
  try {
    const res = await window.dockAPI.runSystemAction(act);
    if (res?.message) showToast(res.message);
    else if (!res?.ok) showToast(isEn ? `Unable to run ${label || fallbackLabels[act] || act}` : `无法执行「${label || fallbackLabels[act] || act}」`);
    return Boolean(res?.ok);
  } catch {
    showToast(isEn ? `Unable to run ${label || fallbackLabels[act] || act}` : `无法执行「${label || fallbackLabels[act] || act}」`);
    return false;
  }
}
document.querySelectorAll('[data-power-act]').forEach(btn => {
  btn.addEventListener('click', async () => {
    const act = btn.dataset.powerAct;
    if (!act) return;
    closeAllStatusFlyouts();
    await executePowerAction(act);
  });
});
document.querySelectorAll('[data-shutdown-min]').forEach(btn => {
  btn.addEventListener('click', async () => {
    const mins = Number(btn.dataset.shutdownMin) || 30;
    const res = await window.dockAPI?.scheduleShutdown?.(mins).catch(() => null);
    if (res?.message) showToast(res.message);
    else showToast(`已预约 ${mins} 分钟后关机`);
  });
});
document.querySelector('#ccShutdownCancelBtn')?.addEventListener('click', async () => {
  const res = await window.dockAPI?.scheduleShutdown?.(0).catch(() => null);
  if (res?.message) showToast(res.message);
});
document.querySelector('#perfOpenTaskMgrBtn')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openTarget?.('taskmgr.exe');
});

document.querySelector('#trayProxyBtn')?.addEventListener('click', ev => void openTrayProxyPopover({ anchorEl: ev.currentTarget, mode: 'all' }));
document.querySelector('#tbTrayProxyBtn')?.addEventListener('click', ev => void openTrayProxyPopover({ anchorEl: ev.currentTarget, mode: 'all' }));
document.querySelector('#trayProxyClose')?.addEventListener('click', () => closeAllStatusFlyouts());
document.querySelector('#trayProxyResetPos')?.addEventListener('click', () => {
  saveTrayProxyCustomOffset(0, 0);
  positionTrayProxyPopover();
  scheduleReportHitRects();
});
document.querySelector('#trayProxyRefresh')?.addEventListener('click', () => void refreshTrayProxyList());
document.querySelector('#trayProxyShowHidden')?.addEventListener('click', () => {
  trayProxyShowHidden = !trayProxyShowHidden;
  void refreshTrayProxyList();
});
document.querySelector('#trayLayoutSwitch')?.addEventListener('click', (ev) => {
  const btn = ev.target.closest?.('[data-tray-layout-btn]');
  if (!btn) return;
  ev.stopPropagation();
  setDockTrayLayout(btn.dataset.trayLayoutBtn, { silent: true });
});
trayProxyList?.addEventListener('wheel', (ev) => {
  if (trayProxyPopover?.dataset?.trayLayout !== 'horizontal') return;
  if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX) && trayProxyList.scrollWidth > trayProxyList.clientWidth + 1) {
    trayProxyList.scrollLeft += ev.deltaY;
    ev.preventDefault();
  }
}, { passive: false });
document.querySelector('#trayProxyOverflow')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  void window.dockAPI?.openNativeTrayOverflow?.();
});
(() => {
  const header = document.querySelector('#trayProxyHeader');
  if (!header || !trayProxyPopover || isTopBarWindow) return;
  let dragState = null;
  header.addEventListener('dblclick', (ev) => {
    if (ev.target.closest('button')) return;
    saveTrayProxyCustomOffset(0, 0);
    positionTrayProxyPopover();
    scheduleReportHitRects();
  });
  header.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || ev.target.closest('button')) return;
    const geom = computeTrayProxyBasePosition();
    if (!geom) return;
    const rect = trayProxyPopover.getBoundingClientRect();
    dragState = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      startLeft: rect.left,
      startTop: rect.top,
      geom,
      moved: false,
    };
    trayProxyPopover.classList.add('is-dragging');
    try { header.setPointerCapture(ev.pointerId); } catch {}
    ev.preventDefault();
  });
  header.addEventListener('pointermove', (ev) => {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    const dxMove = ev.clientX - dragState.startX;
    const dyMove = ev.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dxMove, dyMove) < 3) return;
    dragState.moved = true;
    const { popW, popH, vw, vh, margin } = dragState.geom;
    const nextLeft = Math.max(margin, Math.min(vw - popW - margin, Math.round(dragState.startLeft + dxMove)));
    const nextTop = Math.max(margin, Math.min(vh - popH - margin, Math.round(dragState.startTop + dyMove)));
    trayProxyPopover.style.left = `${nextLeft}px`;
    trayProxyPopover.style.top = `${nextTop}px`;
    trayProxyPopover.style.right = 'auto';
    trayProxyPopover.style.bottom = 'auto';
  });
  const finishDrag = (ev) => {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    const state = dragState;
    dragState = null;
    trayProxyPopover.classList.remove('is-dragging');
    try { header.releasePointerCapture(ev.pointerId); } catch {}
    if (state.moved) {
      const rect = trayProxyPopover.getBoundingClientRect();
      saveTrayProxyCustomOffset(rect.left - state.geom.baseLeft, rect.top - state.geom.baseTop);
      scheduleReportHitRects();
    }
  };
  header.addEventListener('pointerup', finishDrag);
  header.addEventListener('pointercancel', finishDrag);
})();
window.addEventListener('resize', () => {
  if (trayProxyPopover && !trayProxyPopover.hidden) {
    positionTrayProxyPopover();
    scheduleReportHitRects();
  }
});
document.querySelector('#dropShelfClose')?.addEventListener('click', () => closeAllStatusFlyouts());
document.querySelector('#dropShelfCopyAllBtn')?.addEventListener('click', async () => {
  if (!dropShelfItems.length) { showToast('暂存架当前为空'); return; }
  const text = dropShelfItems.map(i => i.path).join('\n');
  try {
    if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(text);
    else await navigator.clipboard.writeText(text);
    showToast(`已复制全部 ${dropShelfItems.length} 条文件路径`);
  } catch { showToast('复制路径失败'); }
});
document.querySelector('#dropShelfPackZipBtn')?.addEventListener('click', async () => {
  if (!dropShelfItems.length) { showToast('请先拖入文件到暂存架'); return; }
  if (!window.dockAPI?.packShelfZip) { showToast('原生 ZIP 打包仅在桌面客户端可用'); return; }
  const btn = document.querySelector('#dropShelfPackZipBtn');
  if (btn) btn.disabled = true;
  try {
    const res = await window.dockAPI.packShelfZip(dropShelfItems.map(i => i.path));
    if (res?.ok) {
      showToast(`已打包 ${res.fileCount || dropShelfItems.length} 个文件为 ZIP 并定位`);
      if (res.zipPath) void window.dockAPI?.revealTarget?.(res.zipPath);
    } else {
      showToast(res?.message || '打包 ZIP 失败');
    }
  } catch {
    showToast('打包 ZIP 失败，请重试');
  } finally {
    if (btn) btn.disabled = false;
  }
});
document.querySelector('#dropShelfClearBtn')?.addEventListener('click', () => {
  if (!dropShelfItems.length) return;
  saveDropShelfItems([]);
  showToast('已清空文件暂存中转架');
});
dropShelfPopover?.addEventListener('dragover', event => {
  if (!hasExternalFiles(event.dataTransfer)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  dropShelfPopover.classList.add('is-external-drop');
});
dropShelfPopover?.addEventListener('dragleave', event => {
  if (!dropShelfPopover.contains(event.relatedTarget)) dropShelfPopover.classList.remove('is-external-drop');
});
dropShelfPopover?.addEventListener('drop', async event => {
  event.preventDefault();
  dropShelfPopover.classList.remove('is-external-drop');
  const paths = extractDroppedPaths(event.dataTransfer);
  if (paths.length) addPathsToDropShelf(paths);
});
document.addEventListener('pointerdown', (event) => {
  if (!hasOpenStatusFlyout() || contextMenuPending) return;
  if (performance.now() - statusFlyoutOpenedAt < 140) return;
  if (event.target.closest('#trayProxyPopover, #calendarPopover, #volumePopover, #perfPopover, #focusHubPopover, #eyedropperPopover, #weatherPopover, #dropShelfPopover, #activeAppMenuPopover, #clipboardPopover, #glassStartMenuPopover, #startMenuButton, .start-menu-dock-item, #tbWinXBtn, #trayProxyBtn, #tbTrayProxyBtn, #tbActiveAppBtn, #tbClipboardBtn, #dropShelfButton, .drop-shelf-item, .dock-tray-folder, .dock-tray-more, .dock-clock-item, #dockFloatClock, #dockClockBtn, #systemTime, #tbClockBtn, #soundStatus, #tbSoundBtn, #sysMonitorStatus, #tbSysMonBtn, #focusStatusBtn, #tbFocusBtn, #tbColorPickerBtn, #screenColorPickerBtn, #weatherStatus, #tbWeatherBtn')) return;
  closeAllStatusFlyouts();
});

// === Glass Start Menu Controller (extracted to renderer/glass-start-menu.js) ===
var glassStartMenuCtrl = window.lumeGlassStartMenu?.createGlassStartMenuController?.({
  getPopover: () => glassStartMenuPopover,
  getSettings: () => settings,
  getItems: () => items,
  getLibraryItems: () => libraryItems,
  getRecentItems: () => recentItems,
  getLauncher: () => launcher,
  flattenPinnedApps,
  targetKey,
  targetName,
  escapeHtml,
  activeLocale,
  closeAllStatusFlyouts,
  closeWindowPopover,
  closeFolderStack,
  closeGroupPopover,
  collapsedHeight,
  scheduleReportHitRects,
  recordRecent,
  showToast,
  markStatusFlyoutOpened: () => { statusFlyoutOpenedAt = performance.now(); },
  setStartMenuExpandedHeight: (v) => { startMenuExpandedHeight = Boolean(v); },
  isTopBarWindow,
  isSettingsWindow,
  isWidgetsWindow,
  isSnapZonesWindow,
  isMirrorDock,
}) || null;
function resetStartMenuPowerConfirm() { glassStartMenuCtrl?.resetPowerConfirm?.(); }
function renderGlassStartMenu() { glassStartMenuCtrl?.render?.(); }
async function toggleGlassStartMenu() { if (glassStartMenuCtrl) await glassStartMenuCtrl.toggle(); }

// === v0.29.0: Standalone Clipboard 2.0 Popover (extracted to renderer/clipboard-ui.js) ===
var clipboardUiCtrl = window.lumeClipboardUi?.createClipboardUiController?.({
  getPopover: () => clipboardPopover,
  getSettings: () => settings,
  getV034Ctrl: () => (typeof v034Ctrl !== 'undefined' ? v034Ctrl : window.lumeV034),
  openStatusFlyout,
  closeAllStatusFlyouts,
  addPathsToDropShelf,
  showToast,
  isTopBarWindow,
  isSettingsWindow,
  isMirrorDock,
}) || null;
function renderClipboardPopover() { clipboardUiCtrl?.render?.(); }
async function refreshClipboardPopover() { if (clipboardUiCtrl) await clipboardUiCtrl.refresh(); }
async function openClipboardPopover() { if (clipboardUiCtrl) await clipboardUiCtrl.open(); }

// === v0.34.0 / v0.35.0: Unified Island Hub, Drop Notch, OTP Auto-Copy, Fly-in Stash, Clipboard 2.0 & Glass Alt+Tab ===
var v034Ctrl = window.lumeV034Controller?.createV034Controller?.({
  getSettings: () => settings,
  isEn: () => activeLocale() === 'en-US',
  showToast,
  addPathsToDropShelf,
  getDropShelfCount: () => dropShelfItems.length,
  openDropShelf: () => void toggleDropShelfPopover(),
  packDropShelfZip: () => document.querySelector('#dropShelfPackZipBtn')?.click(),
  scheduleReportHitRects,
  syncAudioMeterTimer,
  hasOpenStatusFlyout,
  isTopBarWindow,
  isSettingsWindow,
  isMirrorDock,
}) || null;
if (!isSettingsWindow && !isMirrorDock && v034Ctrl) {
  v034Ctrl.setQuietMode({ presentationMode: settings.presentationMode === true, fullscreenGame: Boolean(gameModeActive) });
  window.dockAPI?.onTestGlassNotification?.((payload) => {
    v034Ctrl.handleIncomingNotification(payload || {}, { force: false });
  });
}
window.lumeV034 = v034Ctrl;

// === v0.35.0: Safe Trial (--try), Crash Watchdog Status, Real-time Wallpaper Accent & On-Demand Providers ===
var v035Ctrl = window.lumeV035Controller?.createV035Controller?.({
  getSettings: () => settings,
  isEn: () => activeLocale() === 'en-US',
  showToast,
  isSettingsWindow,
  isTopBarWindow,
  isMirrorDock,
  applyWallpaperAccent: (res, { silent = false } = {}) => {
    if (!res?.accent) return;
    const nextAccent = normalizeSettings({ ...settings, accentColor: res.accent }).accentColor;
    const accentChanged = String(settings.accentColor || '').toUpperCase() !== String(nextAccent || '').toUpperCase();
    settings.accentColor = nextAccent;
    if (accentChanged) {
      syncPreferenceControls();
      applyDockPreferences();
      persistPreferences();
      if (typeof scheduleWindhawkRefreshAndSync === 'function') scheduleWindhawkRefreshAndSync();
    }
    v035Ctrl?.applyAdaptiveWallpaperTint?.({
      enabled: settings.autoWallpaperAccent === true,
      accent: nextAccent,
      surfaceTint: res.surfaceTint,
    });
    if (!silent && accentChanged) {
      showToast(activeLocale() === 'en-US'
        ? `Wallpaper changed · Synced accent ${nextAccent}`
        : `检测到壁纸切换 · 已自动同步玻璃色调 ${nextAccent}`);
    }
  },
}) || null;
window.lumeV035 = v035Ctrl;
if (settings.autoWallpaperAccent === true) {
  v035Ctrl?.applyAdaptiveWallpaperTint?.({ enabled: true, accent: settings.accentColor });
}

// === v0.30.0: Dedicated Desktop Widgets 2.0 (5 Free-Draggable Cards + 16px Snap + Interactive Todo) ===
function reportDesktopWidgetsHitRects() {
  if (isWidgetsWindow) {
    const dpr = window.__TAURI__ ? (window.devicePixelRatio || 1) : 1;
    const rects = desktopWidgetsCtrl?.collectHitRects?.(dpr) || [];
    void window.dockAPI?.setWidgetsHitRects?.(rects);
  } else {
    scheduleReportHitRects();
  }
}
if (!isSettingsWindow && !isTopBarWindow && !isSnapZonesWindow && window.lumeDesktopWidgets?.createDesktopWidgetsController) {
  desktopWidgetsCtrl = window.lumeDesktopWidgets.createDesktopWidgetsController({
    layerEl: document.querySelector('#desktopWidgetsLayer'),
    getSettings: () => settings,
    getLocale: activeLocale,
    readNotes: () => (typeof readQuickNotes === 'function' ? readQuickNotes() : []),
    saveNotes: (next) => { if (typeof saveQuickNotes === 'function') saveQuickNotes(next); },
    getCachedWeather: () => (typeof readCachedWeather === 'function' ? readCachedWeather() : null),
    formatTemp: (c) => (typeof formatWeatherTemp === 'function' ? formatWeatherTemp(c) : `${Math.round(Number(c) || 0)}°C`),
    getPerfSnap: () => recordPerfSample._lastSnap,
    getMediaState: () => ({
      ...mediaState,
      positionMs: window.lumeLrcSync ? window.lumeLrcSync.estimatePositionMs(mediaState) : (mediaState?.positionMs || 0),
    }),
    getSyncedLyricLine: () => getCurrentSyncedLyricPair().current || '',
    onMediaControl: (action) => void window.dockAPI?.controlMedia?.(action),
    getPomoState: () => ({ durationSec: pomoDurationSec, remainingSec: pomoRemainingSec, running: pomoRunning }),
    onPomoToggle: () => { if (typeof togglePomoRunning === 'function') togglePomoRunning(); },
    onPomoReset: () => { if (typeof setPomoMinutes === 'function') setPomoMinutes(Math.round(pomoDurationSec / 60)); },
    isDedicatedWindow: isWidgetsWindow,
    onOpenCalendar: () => { if (!isWidgetsWindow) void toggleCalendarFlyout(); },
    onOpenNotes: () => { if (!isWidgetsWindow) void openFocusHubFlyout('notes'); },
    onOpenPerf: () => { if (!isWidgetsWindow) void togglePerfFlyout(); },
    onOpenWeather: () => { if (!isWidgetsWindow) void toggleWeatherFlyout(); },
    onHitRectsChanged: reportDesktopWidgetsHitRects,
  });
}

function renderDesktopWidgetsNotes() {
  desktopWidgetsCtrl?.renderNotes?.();
}

function renderDesktopWidgetsPerf(snap = null) {
  desktopWidgetsCtrl?.renderPerf?.(snap);
}

function renderDesktopWidgets() {
  const layer = document.querySelector('#desktopWidgetsLayer');
  if (!layer) return;
  // On native Tauri desktop, the dedicated HWND_BOTTOM `widgets` window owns the cards;
  // in Electron preview / GUI tests (or inside the dedicated `widgets` window itself), render inline.
  const shouldRenderHere = isWidgetsWindow
    ? Boolean(settings.desktopWidgets)
    : Boolean(!isSettingsWindow && !isTopBarWindow && !isSnapZonesWindow && !window.__TAURI__ && settings.desktopWidgets);
  layer.hidden = !shouldRenderHere;
  if (!shouldRenderHere) {
    reportDesktopWidgetsHitRects();
    return;
  }
  updateSystemTime();
  desktopWidgetsCtrl?.render?.(settings);
}

// === v0.19.0: Keep-Awake (Caffeine), Screen Pixel Eyedropper, and Pomodoro + Offline Quick Notes ===
const AWAKE_DURATION_CYCLE = [0, 30, 60, 120];
let keepAwakeState = { supported: false, active: false, minutes: 0, remainingSec: 0 };
let keepAwakeDurationIdx = 0;

function paintKeepAwakeUI(st) {
  if (st) keepAwakeState = { ...keepAwakeState, ...st };
  const active = Boolean(keepAwakeState.active);
  const minsLeft = keepAwakeState.remainingSec > 0 ? Math.ceil(keepAwakeState.remainingSec / 60) : 0;
  const label = active ? (minsLeft > 0 ? `☕ ${minsLeft}m` : '☕') : '☕';
  const tip = active
    ? (minsLeft > 0 ? `防息屏已开启（剩余约 ${minsLeft} 分钟，点击关闭，右键切换时长）` : '防息屏已开启（持续模式，点击关闭，右键切换时长）')
    : '防息屏咖啡因模式（左键开启 · 右键切换定时）';
  for (const id of ['#tbKeepAwakeBtn', '#keepAwakeStatusBtn']) {
    const el = document.querySelector(id);
    if (!el) continue;
    el.classList.toggle('is-lit', active);
    el.textContent = label;
    el.title = tip;
    el.setAttribute('aria-pressed', String(active));
  }
  const ccAwake = document.querySelector('#ccTileAwake');
  if (ccAwake) {
    ccAwake.classList.toggle('is-lit', active);
    ccAwake.setAttribute('aria-pressed', String(active));
  }
}

async function refreshKeepAwakeUI() {
  if (!window.dockAPI?.getKeepAwake) return;
  try {
    const st = await window.dockAPI.getKeepAwake();
    if (st) paintKeepAwakeUI(st);
  } catch {}
}

async function toggleKeepAwakeMode(customMinutes = null) {
  if (!window.dockAPI?.setKeepAwake) {
    showToast('防息屏咖啡因模式仅在桌面客户端可用');
    return;
  }
  const nextActive = customMinutes !== null ? true : !keepAwakeState.active;
  const mins = customMinutes !== null ? customMinutes : AWAKE_DURATION_CYCLE[keepAwakeDurationIdx];
  try {
    const st = await window.dockAPI.setKeepAwake(nextActive, mins);
    paintKeepAwakeUI(st);
    if (st?.active) {
      showToast(mins > 0 ? `已开启防息屏咖啡因模式（${mins} 分钟后自动恢复）` : '已开启防息屏咖啡因模式（退出程序自动恢复）');
    } else {
      showToast('已关闭防息屏模式，恢复系统默认电源策略');
    }
  } catch {
    showToast('切换防息屏状态失败');
  }
}

function cycleKeepAwakeDuration(event) {
  event.preventDefault();
  keepAwakeDurationIdx = (keepAwakeDurationIdx + 1) % AWAKE_DURATION_CYCLE.length;
  const mins = AWAKE_DURATION_CYCLE[keepAwakeDurationIdx];
  void toggleKeepAwakeMode(mins);
}

for (const id of ['#tbKeepAwakeBtn', '#keepAwakeStatusBtn']) {
  const el = document.querySelector(id);
  el?.addEventListener('click', () => void toggleKeepAwakeMode());
  el?.addEventListener('contextmenu', cycleKeepAwakeDuration);
}
if (!isSettingsWindow) {
  void refreshKeepAwakeUI();
  setInterval(() => { if (!document.hidden && !powerPaused && !gameModeActive && keepAwakeState.active) void refreshKeepAwakeUI(); }, 15000);
}

// --- Screen Pixel Eyedropper ---
let eyedropperTimer = null;
let eyedropperOpenedAt = 0;
let eyedropperLocked = false;
let eyedropperCurrent = { hex: '#0A84FF', r: 10, g: 132, b: 255 };

function stopEyedropperPolling() {
  clearInterval(eyedropperTimer);
  eyedropperTimer = null;
}

function paintEyedropperSample(sample, locked = false) {
  const hex = typeof sample?.hex === 'string' && /^#[a-f\d]{6}$/i.test(sample.hex) ? sample.hex.toUpperCase() : '#0A84FF';
  const r = Math.max(0, Math.min(255, Number(sample?.r) || 0));
  const g = Math.max(0, Math.min(255, Number(sample?.g) || 0));
  const b = Math.max(0, Math.min(255, Number(sample?.b) || 0));
  eyedropperCurrent = { hex, r, g, b };
  const swatch = document.querySelector('#eyedropperSwatch');
  const hexEl = document.querySelector('#eyedropperHex');
  const rgbEl = document.querySelector('#eyedropperRgb');
  const hintEl = document.querySelector('#eyedropperHint');
  if (swatch) swatch.style.setProperty('--picked', hex);
  if (hexEl) hexEl.textContent = hex;
  if (rgbEl) rgbEl.textContent = `RGB(${r}, ${g}, ${b})`;
  if (hintEl) hintEl.textContent = locked ? `已锁定 ${hex}（已复制到剪贴板）` : '移动指针实时取色 · 左键锁定 · Esc 退出';
}

async function lockCurrentEyedropperColor() {
  eyedropperLocked = true;
  stopEyedropperPolling();
  paintEyedropperSample(eyedropperCurrent, true);
  try {
    if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(eyedropperCurrent.hex);
    else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(eyedropperCurrent.hex);
  } catch {}
  showToast(`已取色并复制：${eyedropperCurrent.hex}`);
}

async function openScreenColorPicker() {
  if (!eyedropperPopover) return;
  if (!window.dockAPI?.sampleCursorPixel) {
    showToast('屏幕像素取色仅在 Windows 桌面客户端可用');
    return;
  }
  eyedropperLocked = false;
  eyedropperOpenedAt = performance.now();
  if (isSettingsWindow) {
    eyedropperPopover.hidden = false;
  } else {
    if (!(await openStatusFlyout(eyedropperPopover, 196))) return;
  }
  const poll = async () => {
    if (eyedropperLocked || eyedropperPopover.hidden) return;
    try {
      const sample = await window.dockAPI.sampleCursorPixel();
      if (!sample || eyedropperLocked || eyedropperPopover.hidden) return;
      paintEyedropperSample(sample, false);
      const elapsed = performance.now() - eyedropperOpenedAt;
      if (elapsed > 260 && (sample.escDown || sample.rightDown)) {
        closeAllStatusFlyouts();
        return;
      }
      if (elapsed > 260 && sample.leftDown) {
        await lockCurrentEyedropperColor();
      }
    } catch {}
  };
  await poll();
  stopEyedropperPolling();
  eyedropperTimer = setInterval(() => void poll(), 65);
}

document.querySelector('#tbColorPickerBtn')?.addEventListener('click', () => void openScreenColorPicker());
document.querySelector('#screenColorPickerBtn')?.addEventListener('click', () => void openScreenColorPicker());
document.querySelector('#eyedropperCloseBtn')?.addEventListener('click', () => closeAllStatusFlyouts());
document.querySelector('#eyedropperLockBtn')?.addEventListener('click', () => void lockCurrentEyedropperColor());
document.querySelector('#eyedropperApplyAccentBtn')?.addEventListener('click', () => {
  const hex = eyedropperCurrent.hex;
  stopEyedropperPolling();
  if (hex && /^#[A-F\d]{6}$/i.test(hex)) {
    settings.accentColor = hex.toUpperCase();
    applyDockPreferences();
    syncPreferenceControls();
    persistPreferences();
    showToast(`已将 ${hex} 设为程序坞强调色`);
  }
  closeAllStatusFlyouts();
});

// --- Focus Hub: Pomodoro Timer + Offline Quick Notes ---
let focusActiveTab = 'pomo';
let pomoDurationSec = 25 * 60;
let pomoRemainingSec = 25 * 60;
let pomoRunning = false;
let pomoTimer = null;

function formatPomo(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function paintPomoUI() {
  const disp = document.querySelector('#pomoDisplay');
  const toggleBtn = document.querySelector('#pomoToggleBtn');
  if (disp) disp.textContent = formatPomo(pomoRemainingSec);
  if (toggleBtn) toggleBtn.textContent = pomoRunning ? '暂停专注' : (pomoRemainingSec < pomoDurationSec ? '继续专注' : '开始专注');
  for (const id of ['#tbFocusBtn', '#focusStatusBtn']) {
    const el = document.querySelector(id);
    if (!el) continue;
    el.classList.toggle('is-lit', pomoRunning);
    el.textContent = pomoRunning ? `🍅 ${formatPomo(pomoRemainingSec)}` : '🍅';
  }
  try {
    localStorage.setItem(window.lumeDesktopWidgets?.POMO_SYNC_KEY || 'lume-dock-pomo-state-v1', JSON.stringify({
      durationSec: pomoDurationSec,
      remainingSec: pomoRemainingSec,
      running: pomoRunning,
      updatedAt: Date.now(),
    }));
  } catch {}
  desktopWidgetsCtrl?.renderPomo?.({ durationSec: pomoDurationSec, remainingSec: pomoRemainingSec, running: pomoRunning });
}

function setPomoMinutes(mins) {
  clearInterval(pomoTimer);
  pomoTimer = null;
  pomoRunning = false;
  pomoDurationSec = Math.max(1, Math.min(180, Number(mins) || 25)) * 60;
  pomoRemainingSec = pomoDurationSec;
  paintPomoUI();
}

function togglePomoRunning() {
  if (pomoRunning) {
    clearInterval(pomoTimer);
    pomoTimer = null;
    pomoRunning = false;
    paintPomoUI();
    return;
  }
  if (pomoRemainingSec <= 0) pomoRemainingSec = pomoDurationSec;
  pomoRunning = true;
  paintPomoUI();
  showDynamicIsland({
    mode: 'focus',
    title: `🍅 专注开始 · ${Math.max(1, Math.round(pomoDurationSec / 60))} 分钟`,
    sub: 'Lume 番茄钟已启动，安心投入当下',
    glyph: '🍅',
    durationMs: 3200,
  });
  clearInterval(pomoTimer);
  pomoTimer = setInterval(() => {
    pomoRemainingSec -= 1;
    if (pomoRemainingSec <= 0) {
      pomoRemainingSec = 0;
      pomoRunning = false;
      clearInterval(pomoTimer);
      pomoTimer = null;
      paintPomoUI();
      window.lumeSoundFx?.playChime?.();
      showToast('🍅 专注倒计时完成！起来活动放松一下吧');
      showDynamicIsland({
        mode: 'focus',
        title: '🍅 专注倒计时完成！',
        sub: '起来活动放松一下吧',
        glyph: '🎉',
        durationMs: 5200,
      });
      return;
    }
    paintPomoUI();
  }, 1000);
}

function readQuickNotes() {
  const raw = readJSON(QUICK_NOTES_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(n => n && typeof n === 'object' && typeof n.text === 'string' && n.text.trim())
    .map(n => ({ id: String(n.id || Date.now()), text: boundedString(n.text, 200), done: Boolean(n.done) }))
    .slice(0, 50);
}

function saveQuickNotes(list) {
  try { localStorage.setItem(QUICK_NOTES_KEY, JSON.stringify(list.slice(0, 50))); } catch {}
  if (typeof renderDesktopWidgetsNotes === 'function') renderDesktopWidgetsNotes();
}

function renderQuickNotes() {
  const listEl = document.querySelector('#quickNoteList');
  const emptyEl = document.querySelector('#quickNotesEmpty');
  const clearDoneBtn = document.querySelector('#clearDoneNotesBtn');
  if (!listEl) return;
  const notes = readQuickNotes();
  listEl.replaceChildren();
  if (emptyEl) emptyEl.hidden = notes.length > 0;
  if (clearDoneBtn) clearDoneBtn.hidden = focusActiveTab !== 'notes' || !notes.some(n => n.done);
  for (const note of notes) {
    const li = document.createElement('li');
    li.className = `notes-item${note.done ? ' is-done' : ''}`;
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = note.done;
    chk.setAttribute('aria-label', `标记完成 ${note.text}`);
    chk.addEventListener('change', () => {
      const next = readQuickNotes().map(n => n.id === note.id ? { ...n, done: chk.checked } : n);
      saveQuickNotes(next);
      renderQuickNotes();
    });
    const txt = document.createElement('span');
    txt.className = 'notes-text';
    txt.textContent = note.text;
    txt.title = note.text;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'notes-act-btn';
    copyBtn.textContent = '⧉';
    copyBtn.title = '复制内容';
    copyBtn.addEventListener('click', async () => {
      try {
        if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(note.text);
        else if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(note.text);
        showToast('已复制便签内容');
      } catch {}
    });
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'notes-act-btn';
    delBtn.textContent = '×';
    delBtn.title = '删除便签';
    delBtn.addEventListener('click', () => {
      saveQuickNotes(readQuickNotes().filter(n => n.id !== note.id));
      renderQuickNotes();
    });
    li.append(chk, txt, copyBtn, delBtn);
    listEl.appendChild(li);
  }
}

function selectFocusTab(tab) {
  focusActiveTab = tab === 'notes' ? 'notes' : 'pomo';
  const pomoPane = document.querySelector('#focusPanePomo');
  const notesPane = document.querySelector('#focusPaneNotes');
  const pomoTab = document.querySelector('#focusTabPomo');
  const notesTab = document.querySelector('#focusTabNotes');
  const metaEl = document.querySelector('#focusHubMeta');
  if (pomoPane) pomoPane.hidden = focusActiveTab !== 'pomo';
  if (notesPane) notesPane.hidden = focusActiveTab !== 'notes';
  if (pomoTab) pomoTab.setAttribute('aria-selected', String(focusActiveTab === 'pomo'));
  if (notesTab) notesTab.setAttribute('aria-selected', String(focusActiveTab === 'notes'));
  if (metaEl) metaEl.textContent = focusActiveTab === 'notes' ? '离线保存在本机，永不上传' : '离线本地运行 · 到点和弦提醒';
  renderQuickNotes();
  paintPomoUI();
}

async function openFocusHubFlyout(tab = null) {
  if (!focusHubPopover) return;
  if (tab) selectFocusTab(tab);
  else selectFocusTab(focusActiveTab);
  await openStatusFlyout(focusHubPopover, 326);
  if (focusActiveTab === 'notes') document.querySelector('#quickNoteInput')?.focus();
}

document.querySelector('#tbFocusBtn')?.addEventListener('click', () => void openFocusHubFlyout());
document.querySelector('#focusStatusBtn')?.addEventListener('click', () => void openFocusHubFlyout());
document.querySelector('#focusTabPomo')?.addEventListener('click', () => selectFocusTab('pomo'));
document.querySelector('#focusTabNotes')?.addEventListener('click', () => selectFocusTab('notes'));
document.querySelectorAll('[data-pomo-min]').forEach(btn => {
  btn.addEventListener('click', () => setPomoMinutes(Number(btn.dataset.pomoMin)));
});
document.querySelector('#pomoToggleBtn')?.addEventListener('click', togglePomoRunning);
document.querySelector('#pomoResetBtn')?.addEventListener('click', () => setPomoMinutes(Math.round(pomoDurationSec / 60)));
document.querySelector('#quickNoteForm')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const input = document.querySelector('#quickNoteInput');
  const text = boundedString(input?.value || '', 200);
  if (!text) return;
  const next = [{ id: `note-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, text, done: false }, ...readQuickNotes()];
  saveQuickNotes(next);
  if (input) input.value = '';
  renderQuickNotes();
});
document.querySelector('#clearDoneNotesBtn')?.addEventListener('click', () => {
  saveQuickNotes(readQuickNotes().filter(n => !n.done));
  renderQuickNotes();
});
paintPomoUI();

// === Standalone macOS-style Top Status Bar Controller (?view=topbar) ===
if (isTopBarWindow) {
  const tbWinX = document.querySelector('#tbWinXBtn');
  tbWinX?.addEventListener('click', () => {
    if (settings.glassStartMenu) void toggleGlassStartMenu();
    else void window.dockAPI?.openWinXMenu?.();
  });
  tbWinX?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    void window.dockAPI?.openWinXMenu?.();
  });
  document.querySelector('#tbNotifBtn')?.addEventListener('click', () => void window.dockAPI?.toggleNotificationsDrawer?.());
  document.querySelector('#tbLauncherBtn')?.addEventListener('click', () => void window.dockAPI?.openLauncherFromBar?.());
  document.querySelector('#tbPrevDesktopBtn')?.addEventListener('click', () => void window.dockAPI?.switchVirtualDesktop?.(-1));
  document.querySelector('#tbTaskViewBtn')?.addEventListener('click', () => void window.dockAPI?.openTaskView?.());
  document.querySelector('#tbNextDesktopBtn')?.addEventListener('click', () => void window.dockAPI?.switchVirtualDesktop?.(1));
  document.querySelector('#tbClockBtn')?.addEventListener('click', () => void toggleCalendarFlyout());
  document.querySelector('#tbLyricsBtn')?.addEventListener('click', () => void window.dockAPI?.openSettings?.());
  document.querySelector('#tbMediaPrev')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('previous'));
  document.querySelector('#tbMediaPlay')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('play-pause'));
  document.querySelector('#tbMediaNext')?.addEventListener('click', () => void window.dockAPI?.controlMedia?.('next'));
  document.querySelector('#tbSysMonBtn')?.addEventListener('click', () => void togglePerfFlyout());
  document.querySelector('#tbWifiBtn')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:network-wifi'));
  document.querySelector('#tbBluetoothBtn')?.addEventListener('click', () => void window.dockAPI?.openTarget?.('ms-settings:bluetooth'));
  const tbSound = document.querySelector('#tbSoundBtn');
  tbSound?.addEventListener('click', () => void toggleVolumeFlyout());
  tbSound?.addEventListener('wheel', handleVolumeWheel, { passive: false });
  tbSound?.addEventListener('auxclick', (e) => {
    if (e.button === 1 && window.dockAPI?.adjustVolume) {
      e.preventDefault();
      void Promise.resolve(window.dockAPI.adjustVolume(0, true)).then(() => void refreshSystemVolumeUI());
    }
  });
  const tbPresentBtn = document.querySelector('#tbPresentBtn');
  if (tbPresentBtn) {
    tbPresentBtn.setAttribute('aria-pressed', String(settings.presentationMode === true));
    tbPresentBtn.addEventListener('click', () => togglePresentationMode());
  }
  const tbThemeBtn = document.querySelector('#tbThemeToggleBtn');
  if (tbThemeBtn) {
    tbThemeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
    tbThemeBtn.addEventListener('click', () => void toggleSystemAndDockTheme());
  }
  document.querySelector('#tbSettingsBtn')?.addEventListener('click', () => void window.dockAPI?.openSettings?.());

  let lastTopBarActiveWin = null;
  let lastTopBarOpacityMuted = false;
  document.querySelector('#tbActiveAppBtn')?.addEventListener('click', async () => {
    if (!activeAppMenuPopover) return;
    const titleEl = document.querySelector('#activeAppMenuTitle');
    const metaEl = document.querySelector('#activeAppMenuMeta');
    const isEn = activeLocale() === 'en-US';
    if (titleEl) titleEl.textContent = lastTopBarActiveWin?.appName || (isEn ? 'Desktop' : '桌面');
    if (metaEl) {
      metaEl.textContent = lastTopBarActiveWin?.title
        ? boundedString(lastTopBarActiveWin.title, 36)
        : (lastTopBarActiveWin?.hwnd ? '快捷窗口控制' : '当前位于桌面，切换到应用后可使用分屏与置顶');
    }
    document.querySelectorAll('#activeAppMenuGrid [data-app-act], #activeAppMonitorBar [data-move-mon]').forEach(btn => {
      btn.disabled = !lastTopBarActiveWin?.hwnd;
    });
    await openStatusFlyout(activeAppMenuPopover, 376);
  });
  document.querySelector('#activeAppMenuClose')?.addEventListener('click', () => closeAllStatusFlyouts());
  document.querySelector('#activeAppMonitorBar')?.addEventListener('click', async event => {
    const btn = event.target.closest('[data-move-mon]');
    if (!btn || btn.disabled || !lastTopBarActiveWin?.hwnd) return;
    const dir = btn.dataset.moveMon === 'prev' ? -1 : 1;
    const win = lastTopBarActiveWin;
    closeAllStatusFlyouts();
    const res = await window.dockAPI?.moveWindowToMonitor?.(dir, String(win.hwnd)).catch(() => null);
    showToast(res?.message || (res?.ok ? `已将「${win.appName}」移至相邻显示器` : '当前只有单个显示器或跨屏移动失败'));
  });
  document.querySelector('#activeAppMenuGrid')?.addEventListener('click', async event => {
    const btn = event.target.closest('[data-app-act]');
    if (!btn || btn.disabled || !lastTopBarActiveWin?.hwnd) return;
    const act = btn.dataset.appAct;
    const win = lastTopBarActiveWin;
    closeAllStatusFlyouts();
    if (act === 'kill-process') {
      const pid = Number(win.pid) || 0;
      if (!pid || !window.dockAPI?.killProcess) { showToast('当前应用无法获取进程 PID'); return; }
      const isEn = activeLocale() === 'en-US';
      const confirmed = await lumeConfirm({
        title: isEn ? 'Force Quit Process' : '强制结束进程',
        message: isEn
          ? `Force quit "${win.appName}" (PID ${pid})? Unsaved data may be lost.`
          : `确认强制结束「${win.appName}」(PID ${pid}) 吗？未保存的数据可能会丢失。`,
        confirmText: isEn ? 'Force Quit' : '强制结束',
        danger: true,
      });
      if (!confirmed) return;
      const res = await window.dockAPI.killProcess(pid).catch(() => null);
      showToast(res?.ok ? `已结束进程 ${win.appName}` : (res?.message || '结束进程失败'));
      return;
    }
    if (act === 'set-opacity') {
      lastTopBarOpacityMuted = !lastTopBarOpacityMuted;
      const opacity = lastTopBarOpacityMuted ? 82 : 100;
      const res = await window.dockAPI?.windowAction?.({ action: 'set-opacity', hwnd: String(win.hwnd), opacity }).catch(() => null);
      if (res?.ok) showToast(opacity < 100 ? `已将「${win.appName}」设为 82% 半透明` : `已恢复「${win.appName}」不透明`);
      return;
    }
    const res = await window.dockAPI?.windowAction?.({ action: act, hwnd: String(win.hwnd) }).catch(() => null);
    if (!res?.ok && res?.message) showToast(res.message);
  });

  let topBarTelemetryPending = false;
  const refreshTopBarTelemetry = async () => {
    if (topBarTelemetryPending) return;
    topBarTelemetryPending = true;
    try {
      updateSystemTime();
      if (tbThemeBtn) tbThemeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☾' : '☀';
      const tbLyrics = document.querySelector('#tbLyricsBtn');
      if (tbLyrics) {
        const lines = lyricsLines();
        const showLyr = Boolean(settings.lyricsBar && lines.length);
        tbLyrics.hidden = !showLyr;
        if (showLyr) tbLyrics.textContent = `♪ ${lines[lyricsIndex % lines.length]}`;
      }
      try {
        const winRes = await window.dockAPI?.listWindows?.();
        const activeWin = Array.isArray(winRes?.windows) ? winRes.windows.find(w => w.active) : null;
        lastTopBarActiveWin = activeWin || null;
        const appEl = document.querySelector('#tbActiveApp');
        const iconEl = document.querySelector('#tbActiveAppIcon');
        if (appEl) {
          const isEn = activeLocale() === 'en-US';
          appEl.textContent = activeWin?.appName || (isEn ? 'Desktop' : '桌面');
        }
        if (iconEl) {
          const src = activeWin ? resolveLocalTrayIcon({ name: activeWin.appName }) : '';
          if (src) { iconEl.src = src; iconEl.hidden = false; }
          else { iconEl.hidden = true; }
        }
      } catch {}
      try {
        const bat = await window.dockAPI?.getBattery?.();
        const batEl = document.querySelector('#tbBatteryChip');
        if (batEl) {
          const batPct = Number.isFinite(bat?.level) ? bat.level : (Number.isFinite(bat?.percent) ? bat.percent : NaN);
          if (bat && Number.isFinite(batPct)) {
            batEl.hidden = false;
            batEl.textContent = `${bat.charging ? '⚡' : ''}${Math.round(batPct)}%`;
          } else {
            batEl.hidden = true;
          }
        }
      } catch {}
      void refreshSystemVolumeUI();
      try {
        const tbMon = document.querySelector('#tbSysMonBtn');
        if (tbMon && window.dockAPI?.getSystemMonitor) {
          if (settings.showSystemMonitor) {
            const snap = await window.dockAPI.getSystemMonitor();
            if (snap?.supported) {
              recordPerfSample(snap);
              tbMon.hidden = false;
              const gpuPart = Number.isFinite(snap.gpuPercent) ? ` · GPU ${Math.round(snap.gpuPercent)}%` : '';
              tbMon.textContent = `↓${formatCompactRate(snap.netDownBps)} ↑${formatCompactRate(snap.netUpBps)} · CPU ${Math.round(snap.cpuPercent || 0)}%${gpuPart}`;
            } else tbMon.hidden = true;
          } else {
            tbMon.hidden = true;
          }
        }
      } catch {}
    } finally {
      topBarTelemetryPending = false;
    }
  };
  void refreshTopBarTelemetry();
  setInterval(() => { if (!document.hidden && !powerPaused && !gameModeActive) void refreshTopBarTelemetry(); }, 2500);
}
// === v0.23.0: Optional Minimal Weather Capsule (Default OFF, Zero Background Traffic) ===
function formatWeatherTemp(tempC) {
  const c = Math.round(Number(tempC) || 0);
  if (settings.weatherUnit === 'f') return `${Math.round((c * 9) / 5 + 32)}°F`;
  return `${c}°C`;
}

function readCachedWeather() {
  try {
    const raw = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null');
    if (!raw || typeof raw !== 'object' || !raw.ok) return null;
    return raw;
  } catch { return null; }
}

function paintWeatherUI(snap = null) {
  if (snap && snap.ok) lastWeatherSnap = snap;
  const activeSnap = (snap && snap.ok) ? snap : (lastWeatherSnap || readCachedWeather());
  const city = String(settings.weatherCity || '').trim();
  const visible = Boolean(settings.showWeather && city);
  const matched = activeSnap && activeSnap.queryCity && activeSnap.queryCity.toLowerCase() === city.toLowerCase() ? activeSnap : null;
  const chipText = matched ? `${matched.icon || '⛅'} ${formatWeatherTemp(matched.tempC)}` : `⛅ ${city.slice(0, 8)}`;
  const isEn = activeLocale() === 'en-US';
  for (const id of ['#weatherStatus', '#tbWeatherBtn']) {
    const el = document.querySelector(id);
    if (!el) continue;
    el.hidden = !visible;
    if (visible) {
      el.textContent = chipText;
      el.title = matched
        ? `${matched.city} · ${isEn ? (matched.conditionEn || matched.condition) : matched.condition} · ${formatWeatherTemp(matched.tempC)}`
        : `${city} · 点击获取实时天气`;
    }
  }
  const pop = document.querySelector('#weatherPopover');
  if (!pop) return;
  const titleEl = document.querySelector('#weatherCityTitle');
  const rangeEl = document.querySelector('#weatherRangeLabel');
  const iconEl = document.querySelector('#weatherBigIcon');
  const tempEl = document.querySelector('#weatherBigTemp');
  const condEl = document.querySelector('#weatherCondLabel');
  const feelsEl = document.querySelector('#weatherFeelsVal');
  const humEl = document.querySelector('#weatherHumVal');
  const windEl = document.querySelector('#weatherWindVal');
  const updEl = document.querySelector('#weatherUpdatedLabel');
  if (matched) {
    if (titleEl) titleEl.textContent = matched.city || city;
    if (rangeEl) rangeEl.textContent = `${formatWeatherTemp(matched.tempMinC)} ~ ${formatWeatherTemp(matched.tempMaxC)}`;
    if (iconEl) iconEl.textContent = matched.icon || '⛅';
    if (tempEl) tempEl.textContent = formatWeatherTemp(matched.tempC);
    if (condEl) condEl.textContent = isEn ? (matched.conditionEn || matched.condition) : matched.condition;
    if (feelsEl) feelsEl.textContent = formatWeatherTemp(matched.feelsLikeC);
    if (humEl) humEl.textContent = `${matched.humidity}%`;
    if (windEl) windEl.textContent = `${matched.windKmh} km/h`;
    if (updEl) {
      const ts = Number(matched.fetchedAtMs) || Date.now();
      const d = new Date(ts);
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      updEl.textContent = isEn ? `Updated ${hhmm}` : `更新于 ${hhmm}`;
    }
  } else {
    if (titleEl) titleEl.textContent = city || '实时天气';
    if (rangeEl) rangeEl.textContent = '-- ~ --';
    if (iconEl) iconEl.textContent = '⛅';
    if (tempEl) tempEl.textContent = '--°';
    if (condEl) condEl.textContent = city ? '点击下方“刷新”获取实况' : '请在设置填写城市名';
    if (feelsEl) feelsEl.textContent = '--';
    if (humEl) humEl.textContent = '--%';
    if (windEl) windEl.textContent = '-- km/h';
    if (updEl) updEl.textContent = '按需低频刷新';
  }
  updateDockWidgetVisuals();
  desktopWidgetsCtrl?.renderWeather?.(matched);
}

async function refreshWeather({ force = false, silent = true } = {}) {
  const city = String(settings.weatherCity || '').trim();
  const needsWeather = settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather);
  if (!needsWeather || !city) {
    paintWeatherUI(null);
    return null;
  }
  const cached = readCachedWeather();
  if (!force && cached && cached.queryCity?.toLowerCase() === city.toLowerCase() && (Date.now() - (Number(cached.fetchedAtMs) || 0)) < 25 * 60 * 1000) {
    paintWeatherUI(cached);
    return cached;
  }
  if (weatherPending || !window.dockAPI?.fetchWeather) {
    paintWeatherUI(cached);
    return cached;
  }
  weatherPending = true;
  try {
    const res = await window.dockAPI.fetchWeather(city);
    if (res?.ok) {
      const enriched = { ...res, queryCity: city, fetchedAtMs: Date.now() };
      try { localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(enriched)); } catch {}
      paintWeatherUI(enriched);
      if (!silent) showToast(`已更新 ${enriched.city} 天气：${enriched.icon} ${formatWeatherTemp(enriched.tempC)}`);
      return enriched;
    }
    if (!silent) showToast(res?.message || '获取天气失败，请检查城市名或网络');
    paintWeatherUI(cached);
    return null;
  } catch {
    if (!silent) showToast('获取天气失败，请稍后重试');
    return null;
  } finally {
    weatherPending = false;
  }
}

function syncWeatherTimer() {
  clearInterval(weatherTimer);
  weatherTimer = null;
  paintWeatherUI(readCachedWeather());
  const needsWeather = settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather);
  if (isSettingsWindow || isSnapZonesWindow || !needsWeather || !String(settings.weatherCity || '').trim() || !isForegroundActive() || !window.dockAPI?.fetchWeather) {
    return;
  }
  void refreshWeather({ force: false, silent: true });
  weatherTimer = setInterval(() => {
    if (!document.hidden && !powerPaused && !gameModeActive && (settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather))) void refreshWeather({ force: true, silent: true });
  }, 30 * 60 * 1000);
}

async function toggleWeatherFlyout() {
  if (!(await openStatusFlyout(weatherPopover, 232))) return;
  paintWeatherUI(readCachedWeather());
  void refreshWeather({ force: false, silent: true });
}

document.querySelector('#weatherStatus')?.addEventListener('click', () => void toggleWeatherFlyout());
document.querySelector('#tbWeatherBtn')?.addEventListener('click', () => void toggleWeatherFlyout());
document.querySelector('#weatherRefreshBtn')?.addEventListener('click', () => void refreshWeather({ force: true, silent: false }));
document.querySelector('#weatherConfigBtn')?.addEventListener('click', () => {
  closeAllStatusFlyouts();
  if (isTopBarWindow) void window.dockAPI?.openSettings?.();
  else {
    openSettings();
    window.selectSettingsTab?.('modules');
    setTimeout(() => document.querySelector('#weatherCityInput')?.focus(), 120);
  }
});
document.querySelector('#showWeatherToggle')?.addEventListener('change', (event) => {
  settings.showWeather = event.currentTarget.checked;
  const cfg = document.querySelector('#weatherConfig');
  if (cfg) cfg.hidden = !(settings.showWeather || settings.dockWidgetWeather || (settings.desktopWidgets && settings.desktopWidgetWeather));
  persistPreferences();
  syncWeatherTimer();
  if (settings.showWeather && settings.weatherCity) void refreshWeather({ force: false, silent: true });
});
document.querySelector('#weatherCityInput')?.addEventListener('input', (event) => {
  settings.weatherCity = boundedString(event.currentTarget.value || '', 48);
  persistPreferences();
});
document.querySelector('#weatherCityInput')?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    void refreshWeather({ force: true, silent: false });
  }
});
document.querySelector('#weatherUnitSelect')?.addEventListener('change', (event) => {
  settings.weatherUnit = event.currentTarget.value === 'f' ? 'f' : 'c';
  persistPreferences();
  paintWeatherUI(readCachedWeather());
});
document.querySelector('#weatherFetchNowBtn')?.addEventListener('click', () => {
  const input = document.querySelector('#weatherCityInput');
  if (input) settings.weatherCity = boundedString(input.value || '', 48);
  if (!settings.weatherCity) { showToast('请先输入城市名称（如 上海 / Beijing）'); input?.focus(); return; }
  if (!settings.dockWidgetWeather && !(settings.desktopWidgets && settings.desktopWidgetWeather)) {
    settings.showWeather = true;
    const tg = document.querySelector('#showWeatherToggle');
    if (tg) tg.checked = true;
  }
  persistPreferences();
  void refreshWeather({ force: true, silent: false });
});

// === v0.30.0: Shift-Drag Liquid Glass Snap Zones Overlay Controller (?view=snapzones) ===
function renderSnapZonesOverlay(state) {
  const overlay = document.querySelector('#snapZonesOverlay');
  if (!overlay) return;
  const active = Boolean(state && (state.visible ?? state.active));
  overlay.hidden = !active;
  if (!active) {
    overlay.replaceChildren();
    return;
  }
  const layout = String(state.layout || 'code-browse');
  const ratio = Math.max(40, Math.min(80, Number(state.ratio) || settings.snapZonesRatio || 65));
  const rem = 100 - ratio;
  const activeIdx = state.activeIndex !== null && state.activeIndex !== undefined && Number.isFinite(Number(state.activeIndex))
    ? Number(state.activeIndex)
    : -1;
  const isEn = activeLocale() === 'en-US';
  const defs = layout === 'thirds'
    ? [
        { x: 0, y: 0, w: 33.33, h: 100, label: isEn ? 'Left 1/3' : '左 1/3 栏', sub: '33%' },
        { x: 33.33, y: 0, w: 33.34, h: 100, label: isEn ? 'Center 1/3' : '中 1/3 栏', sub: '34%' },
        { x: 66.67, y: 0, w: 33.33, h: 100, label: isEn ? 'Right 1/3' : '右 1/3 栏', sub: '33%' },
      ]
    : layout === 'ultrawide-3'
      ? [
          { x: 0, y: 0, w: 25, h: 100, label: isEn ? 'Left Wing' : '左副栏', sub: '25%' },
          { x: 25, y: 0, w: 50, h: 100, label: isEn ? 'Center Stage' : '中央主屏', sub: '50%' },
          { x: 75, y: 0, w: 25, h: 100, label: isEn ? 'Right Wing' : '右副栏', sub: '25%' },
        ]
      : layout === 'quad'
        ? [
            { x: 0, y: 0, w: 50, h: 50, label: isEn ? 'Top Left' : '左上 1/4', sub: '2×2' },
            { x: 50, y: 0, w: 50, h: 50, label: isEn ? 'Top Right' : '右上 1/4', sub: '2×2' },
            { x: 0, y: 50, w: 50, h: 50, label: isEn ? 'Bottom Left' : '左下 1/4', sub: '2×2' },
            { x: 50, y: 50, w: 50, h: 50, label: isEn ? 'Bottom Right' : '右下 1/4', sub: '2×2' },
          ]
        : layout === 'stack-2'
          ? [
              { x: 0, y: 0, w: 100, h: ratio, label: isEn ? 'Upper Zone' : '上方主区', sub: `${ratio}%` },
              { x: 0, y: ratio, w: 100, h: rem, label: isEn ? 'Lower Zone' : '下方副区', sub: `${rem}%` },
            ]
          : layout === 'stack-3'
            ? [
                { x: 0, y: 0, w: 100, h: 33.33, label: isEn ? 'Top 1/3' : '上 1/3 行', sub: '33%' },
                { x: 0, y: 33.33, w: 100, h: 33.34, label: isEn ? 'Middle 1/3' : '中 1/3 行', sub: '34%' },
                { x: 0, y: 66.67, w: 100, h: 33.33, label: isEn ? 'Bottom 1/3' : '下 1/3 行', sub: '33%' },
              ]
            : [
                { x: 0, y: 0, w: ratio, h: 100, label: isEn ? 'Primary Zone' : '主开发工作区', sub: `${ratio}%` },
                { x: ratio, y: 0, w: rem, h: 100, label: isEn ? 'Secondary Zone' : '副浏览 / 文档', sub: `${rem}%` },
              ];
  overlay.replaceChildren();
  const pad = 12;
  defs.forEach((z, idx) => {
    const cell = document.createElement('div');
    cell.className = `snap-zone-cell${idx === activeIdx ? ' is-active' : ''}`;
    cell.style.left = `calc(${z.x}% + ${pad}px)`;
    cell.style.top = `calc(${z.y}% + ${pad}px)`;
    cell.style.width = `calc(${z.w}% - ${pad * 2}px)`;
    cell.style.height = `calc(${z.h}% - ${pad * 2}px)`;
    const title = document.createElement('strong');
    title.textContent = z.label;
    const sub = document.createElement('span');
    sub.textContent = `${z.sub}${idx === activeIdx ? (isEn ? ' · Release to Snap' : ' · 松手即吸附') : ''}`;
    cell.append(title, sub);
    overlay.appendChild(cell);
  });
}
window.renderSnapZonesOverlay = renderSnapZonesOverlay;
if (isSnapZonesWindow) {
  window.dockAPI?.onSnapZonesState?.((state) => renderSnapZonesOverlay(state));
}

syncWeatherTimer();
renderFloatingLyrics();
renderDesktopWidgets();

// Prune ~1,150 idle Settings form DOM nodes on dedicated Tauri Dock window (Settings always opens in its own native window).
if (window.__TAURI__ && !isSettingsWindow && !isTopBarWindow && !isWidgetsWindow && !isSnapZonesWindow && settingsPanel) {
  settingsPanel.querySelector('#settingsWorkspace')?.replaceChildren();
  settingsPanel.dataset.pruned = '1';
}

window.addEventListener('beforeunload', () => { flushPendingPreferences(); clearTimeout(sharedStateTimer); clearTimeout(drivesDirtyTimer); clearInterval(perfFlyoutTimer); clearInterval(pomoTimer); clearInterval(weatherTimer); clearInterval(audioMeterTimer); clearInterval(syncedLrcTicker); stopEyedropperPolling(); });
