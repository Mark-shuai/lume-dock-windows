const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('dockAPI', {
  openSettings: () => ipcRenderer.invoke('settings:open'),
  closeSettings: () => { void ipcRenderer.invoke('settings:close').catch(() => {}); },
  onSettingsPreview: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('settings:preview', listener);
    return () => ipcRenderer.removeListener('settings:preview', listener);
  },
  openTarget: (target, args) => ipcRenderer.invoke('open-target', target, args),
  openTargetWith: (target, paths) => ipcRenderer.invoke('open-target-with', target, paths),
  revealTarget: (target) => ipcRenderer.invoke('reveal-target', target),
  listFolder: (target, options) => ipcRenderer.invoke('dock:list-folder', target, options),
  showDockContextMenu: (descriptor) => ipcRenderer.invoke('dock:context-menu', descriptor),
  openRecycleBin: () => ipcRenderer.invoke('recycle-bin:open'),
  trashFiles: (paths) => ipcRenderer.invoke('recycle-bin:trash', paths),
  emptyRecycleBin: () => ipcRenderer.invoke('recycle-bin:empty'),
  scanDesktop: () => ipcRenderer.invoke('scan-desktop'),
  listApps: (options) => ipcRenderer.invoke('list-apps', options),
  pickTarget: (kind) => ipcRenderer.invoke('pick-target', kind),
  getIcon: (target) => ipcRenderer.invoke('get-icon', target),
  pickCustomIcon: () => ipcRenderer.invoke('pick-custom-icon'),
  getPathForFile: (file) => {
    try { return webUtils.getPathForFile(file); } catch { return ''; }
  },
  getDefaultTargets: () => ipcRenderer.invoke('get-default-targets'),
  exportConfig: (payload) => ipcRenderer.invoke('config:export', payload),
  exportDiagnostics: (summary) => ipcRenderer.invoke('diagnostics:export', summary),
  reportRuntimeError: (source, message) => ipcRenderer.send('diagnostics:runtime-error', { source, message }),
  importConfig: () => ipcRenderer.invoke('config:import'),
  getBattery: () => ipcRenderer.invoke('system-info:battery'),
  getSystemMonitor: () => ipcRenderer.invoke('system-info:monitor'),
  setHeight: (height, opts) => ipcRenderer.invoke('dock:set-height', height, opts),
  setPopoverOpen: (open) => ipcRenderer.invoke('dock:set-popover-open', open === true),
  setLayout: (layout) => ipcRenderer.invoke('dock:set-layout', layout),
  setFullscreenHide: (enabled) => ipcRenderer.invoke('dock:set-fullscreen-hide', enabled),
  setDodgeWindow: (enabled) => ipcRenderer.invoke('dock:set-dodge-window', enabled === true),
  setDodgeExcludeApps: (apps) => ipcRenderer.invoke('dock:set-dodge-exclude-apps', Array.isArray(apps) ? apps : []),
  getRunningTargets: (targets, refresh = false) => ipcRenderer.invoke('dock:running-targets', targets, refresh === true),
  listWindows: () => ipcRenderer.invoke('dock:list-windows'),
  windowAction: (payload) => ipcRenderer.invoke('dock:window-action', payload),
  onVisibilityChanged: (callback) => {
    const listener = (_event, visible) => callback(visible === true);
    ipcRenderer.on('dock:visibility', listener);
    return () => ipcRenderer.removeListener('dock:visibility', listener);
  },
  onPowerStateChanged: (callback) => {
    const listener = (_event, paused) => callback(paused === true);
    ipcRenderer.on('dock:power-state', listener);
    return () => ipcRenderer.removeListener('dock:power-state', listener);
  },
  setAutoHide: (enabled) => ipcRenderer.invoke('dock:set-auto-hide', enabled),
  getDisplays: () => ipcRenderer.invoke('dock:get-displays'),
  setDisplayMode: (mode) => ipcRenderer.invoke('dock:set-display-mode', mode),
  onDisplaysChanged: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('displays:changed', listener);
    return () => ipcRenderer.removeListener('displays:changed', listener);
  },
  setLoginItem: (enabled) => ipcRenderer.invoke('dock:set-login-item', enabled),
  getPrivilegeStatus: () => ipcRenderer.invoke('dock:get-privilege-status'),
  configureLoginItem: (enabled, elevated = false, interactive = true) => ipcRenderer.invoke('dock:configure-login-item', {
    enabled: Boolean(enabled),
    elevated: Boolean(elevated),
    interactive: interactive !== false,
  }),
  relaunchElevated: (openSettings = true) => ipcRenderer.invoke('dock:relaunch-elevated', { openSettings: openSettings !== false }),
  setLauncherShortcut: (accelerator) => ipcRenderer.invoke('dock:set-shortcut', accelerator),
  setSlotShortcutMode: (mode) => ipcRenderer.invoke('dock:set-slot-shortcut', mode),
  checkForUpdates: () => ipcRenderer.invoke('app:check-update'),
  installUpdate: (info) => ipcRenderer.invoke('app:install-update', info),
  cancelUpdate: () => ipcRenderer.invoke('app:cancel-update'),
  onUpdateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('update:progress', listener);
    return () => ipcRenderer.removeListener('update:progress', listener);
  },
  setMediaEnabled: (enabled) => ipcRenderer.invoke('media:set-enabled', enabled),
  controlMedia: (action) => ipcRenderer.invoke('media:control', action),
  onMediaStateChanged: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on('dock:media-state', listener);
    return () => ipcRenderer.removeListener('dock:media-state', listener);
  },
  integrationStatus: () => ipcRenderer.invoke('desktop-integration:status'),
  setDesktopIntegration: (enabled) => ipcRenderer.invoke('desktop-integration:set', enabled),
  pendingDesktopImports: () => ipcRenderer.invoke('desktop-integration:pending'),
  acknowledgeDesktopImport: (id, trashSource = false) => ipcRenderer.invoke('desktop-integration:ack', id, trashSource === true),
  onTrayOpenSettings: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('tray:open-settings', listener);
    return () => ipcRenderer.removeListener('tray:open-settings', listener);
  },
  onTrayAutoHide: (callback) => {
    const listener = (_event, enabled) => callback(Boolean(enabled));
    ipcRenderer.on('tray:auto-hide', listener);
    return () => ipcRenderer.removeListener('tray:auto-hide', listener);
  },
  onShortcutOpenLauncher: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('shortcut:open-launcher', listener);
    return () => ipcRenderer.removeListener('shortcut:open-launcher', listener);
  },
  onShortcutActivateSlot: (callback) => {
    const listener = (_event, idx) => callback(Number(idx));
    ipcRenderer.on('shortcut:activate-slot', listener);
    return () => ipcRenderer.removeListener('shortcut:activate-slot', listener);
  },
  onDesktopImportsChanged: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('desktop-imports-changed', listener);
    return () => ipcRenderer.removeListener('desktop-imports-changed', listener);
  },
  onDismissFloating: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('dock:dismiss-floating', listener);
    return () => ipcRenderer.removeListener('dock:dismiss-floating', listener);
  },
  onOpenClipboard: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('dock:open-clipboard', listener);
    return () => ipcRenderer.removeListener('dock:open-clipboard', listener);
  },
  onGameModeChanged: (callback) => {
    const listener = (_event, active) => callback(Boolean(active));
    ipcRenderer.on('dock:game-mode', listener);
    return () => ipcRenderer.removeListener('dock:game-mode', listener);
  },
  onSnapZonesState: (callback) => {
    const listener = (_event, payload) => callback(payload || { visible: false });
    ipcRenderer.on('dock:snap-zones-state', listener);
    return () => ipcRenderer.removeListener('dock:snap-zones-state', listener);
  },
  setTopBar: (enabled) => ipcRenderer.invoke('dock:set-top-bar', enabled === true),
  setTopBarAllDisplays: (enabled) => ipcRenderer.invoke('dock:set-top-bar-all-displays', enabled === true),
  setTopBarHeight: (height) => ipcRenderer.invoke('dock:set-top-bar-height', Number(height) || 32),
  openLauncherFromBar: () => ipcRenderer.invoke('dock:open-launcher'),
  openTaskView: () => ipcRenderer.invoke('dock:open-task-view'),
  switchVirtualDesktop: (direction) => ipcRenderer.invoke('dock:switch-virtual-desktop', Number(direction) || 1),
  listSystemTrayIcons: () => ipcRenderer.invoke('dock:list-tray-icons'),
  activateSystemTrayIcon: (name, rightClick = false, target = '', forceNativeMenu = false, pid = null) => ipcRenderer.invoke('dock:activate-tray-icon', {
    name: String(name || ''),
    rightClick: rightClick === true,
    target: target ? String(target) : '',
    forceNativeMenu: forceNativeMenu === true,
    pid: Number.isInteger(Number(pid)) && Number(pid) > 0 ? Number(pid) : null,
  }),
  quitTrayApp: (target, pid = null) => ipcRenderer.invoke('dock:quit-tray-app', String(target || ''), Number.isInteger(Number(pid)) && Number(pid) > 0 ? Number(pid) : null),
  openNativeTrayOverflow: () => ipcRenderer.invoke('dock:open-native-tray-overflow'),
  getSystemVolume: () => ipcRenderer.invoke('dock:get-system-volume'),
  setSystemVolume: (percent, muted) => ipcRenderer.invoke('dock:set-system-volume', { ...(percent !== undefined && percent !== null ? { percent: Number(percent) } : {}), ...(typeof muted === 'boolean' ? { muted } : {}) }),
  getSystemTheme: () => ipcRenderer.invoke('dock:get-system-theme'),
  setSystemTheme: (dark) => ipcRenderer.invoke('dock:set-system-theme', Boolean(dark)),
  extractWallpaperAccent: () => ipcRenderer.invoke('dock:extract-wallpaper-accent'),
  runSystemAction: (action) => ipcRenderer.invoke('dock:run-system-action', String(action || '')),
  importIconPack: (targets) => ipcRenderer.invoke('dock:import-icon-pack', Array.isArray(targets) ? targets : []),
  importIconPackZip: (targets) => ipcRenderer.invoke('dock:import-icon-pack-zip', Array.isArray(targets) ? targets : []),
  packShelfZip: (paths) => ipcRenderer.invoke('dock:pack-shelf-zip', Array.isArray(paths) ? paths : []),
  listProcesses: () => ipcRenderer.invoke('dock:list-processes'),
  killProcess: (pid) => ipcRenderer.invoke('dock:kill-process', Number(pid) || 0),
  runHealthCheck: () => ipcRenderer.invoke('dock:health-check'),
  setClipboardHistory: (enabled) => ipcRenderer.invoke('dock:set-clipboard-history', enabled === true),
  listClipboardHistory: (query = '') => ipcRenderer.invoke('dock:list-clipboard-history', String(query || '')),
  copyClipboardText: (text) => ipcRenderer.invoke('dock:copy-clipboard-text', String(text || '')),
  clearClipboardHistory: () => ipcRenderer.invoke('dock:clear-clipboard-history'),
  pinClipboardEntry: (id, pinned) => ipcRenderer.invoke('dock:pin-clipboard-entry', Number(id) || 0, Boolean(pinned)),
  copyClipboardImage: (id) => ipcRenderer.invoke('dock:copy-clipboard-image', Number(id) || 0),
  saveClipboardImage: (id) => ipcRenderer.invoke('dock:save-clipboard-image', Number(id) || 0),
  setClipboardShortcut: (accelerator) => ipcRenderer.invoke('dock:set-clipboard-shortcut', String(accelerator || '')),
  setScreenshotFlyin: (enabled) => ipcRenderer.invoke('dock:set-screenshot-flyin', enabled === true),
  setDownloadFlyin: (enabled) => ipcRenderer.invoke('dock:set-download-flyin', enabled === true),
  setOtpCapture: (enabled) => ipcRenderer.invoke('dock:set-otp-capture', enabled === true),
  setGlassAltTab: (enabled) => ipcRenderer.invoke('dock:set-glass-alt-tab', enabled === true),
  clearAltTabSession: () => ipcRenderer.invoke('dock:clear-alt-tab-session'),
  ocrClipboardImage: (id) => ipcRenderer.invoke('dock:ocr-clipboard-image', Number(id) || 0),
  ocrImageFile: (path) => ipcRenderer.invoke('dock:ocr-image-file', String(path || '')),
  getAudioMeter: () => ipcRenderer.invoke('dock:get-audio-meter'),
  getPowerPlan: () => ipcRenderer.invoke('dock:get-power-plan'),
  setPowerPlan: (plan) => ipcRenderer.invoke('dock:set-power-plan', String(plan || 'balanced')),
  applyWorkspaceLayout: (layoutId) => ipcRenderer.invoke('dock:apply-workspace-layout', String(layoutId || '')),
  captureWindowSnapshot: () => ipcRenderer.invoke('dock:capture-window-snapshot'),
  restoreWindowSnapshot: (entries) => ipcRenderer.invoke('dock:restore-window-snapshot', Array.isArray(entries) ? entries : []),
  setWindowSnapHotkeys: (enabled) => ipcRenderer.invoke('dock:set-window-snap-hotkeys', enabled === true),
  setDesktopWidgetsWindow: (enabled) => ipcRenderer.invoke('dock:set-desktop-widgets-window', enabled === true),
  setWidgetsHitRects: (rects) => ipcRenderer.invoke('dock:set-widgets-hit-rects', Array.isArray(rects) ? rects : []),
  setSnapZones: (enabled, layout = 'code-browse', ratio = 65) => ipcRenderer.invoke('dock:set-snap-zones', {
    enabled: enabled === true,
    layout: String(layout || 'code-browse'),
    ratio: Math.max(40, Math.min(80, Math.round(Number(ratio) || 65))),
  }),
  getShortcutStatus: () => ipcRenderer.invoke('dock:get-shortcut-status'),
  fetchSyncedLyrics: (title, artist = '', durationSec = null, localDir = '', allowOnline = false) => ipcRenderer.invoke('dock:fetch-synced-lyrics', {
    title: String(title || ''),
    artist: String(artist || ''),
    durationSec: Number.isFinite(Number(durationSec)) ? Number(durationSec) : null,
    localDir: String(localDir || ''),
    allowOnline: allowOnline === true,
  }),
  saveShareCardPng: (dataUrl, suggestedName = 'lume-dock-setup') => ipcRenderer.invoke('dock:save-share-card-png', {
    dataUrl: String(dataUrl || ''),
    suggestedName: String(suggestedName || 'lume-dock-setup'),
  }),
  listAudioDevices: () => ipcRenderer.invoke('dock:list-audio-devices'),
  setAudioDevice: (deviceId) => ipcRenderer.invoke('dock:set-audio-device', String(deviceId || '')),
  openTargetElevated: (target, launchArgs = '') => ipcRenderer.invoke('dock:open-target-elevated', {
    target: String(target || ''),
    launchArgs: String(launchArgs || ''),
  }),
  runWorkspaceScene: (targets = [], layoutId = 'code-browse', ratio = 65) => ipcRenderer.invoke('dock:run-workspace-scene', {
    targets: Array.isArray(targets) ? targets.map((t) => String(t || '')).filter(Boolean).slice(0, 4) : [],
    layoutId: String(layoutId || 'code-browse'),
    ratio: Math.max(40, Math.min(80, Math.round(Number(ratio) || 65))),
  }),
  moveWindowToMonitor: (direction = 1, hwnd = '') => ipcRenderer.invoke('dock:move-window-to-monitor', { direction: Number(direction) < 0 ? -1 : 1, hwnd: String(hwnd || '') }),
  fetchCommunityThemes: () => ipcRenderer.invoke('dock:fetch-community-themes'),
  exportLumePack: (payload) => ipcRenderer.invoke('dock:export-lume-pack', payload || {}),
  importLumePack: () => ipcRenderer.invoke('dock:import-lume-pack'),
  setBossKey: (accelerator) => ipcRenderer.invoke('dock:set-boss-key', String(accelerator || '')),
  getKeepAwake: () => ipcRenderer.invoke('dock:get-keep-awake'),
  setKeepAwake: (enabled, minutes = 0) => ipcRenderer.invoke('dock:set-keep-awake', { enabled: enabled === true, minutes: Number(minutes) || 0 }),
  sampleCursorPixel: () => ipcRenderer.invoke('dock:sample-cursor-pixel'),
  searchLocalFiles: (query = '', limit = 8, refresh = false) => ipcRenderer.invoke('dock:search-local-files', { query: String(query || ''), limit: Number(limit) || 8, refresh: refresh === true }),
  getDisplayBrightness: () => ipcRenderer.invoke('dock:get-display-brightness'),
  setDisplayBrightness: (percent) => ipcRenderer.invoke('dock:set-display-brightness', Number(percent) || 0),
  scheduleShutdown: (minutes = 0) => ipcRenderer.invoke('dock:schedule-shutdown', Number(minutes) || 0),
  listAudioSessions: () => ipcRenderer.invoke('dock:list-audio-sessions'),
  setAppAudioVolume: (pid, percent = null, muted = null) => ipcRenderer.invoke('dock:set-app-audio-volume', { pid, percent, muted }),
  listRemovableDrives: () => ipcRenderer.invoke('dock:list-removable-drives'),
  ejectRemovableDrive: (letter) => ipcRenderer.invoke('dock:eject-removable-drive', String(letter || '')),
  fetchWebsiteFavicon: (url) => ipcRenderer.invoke('dock:fetch-website-favicon', String(url || '')),
  fetchWeather: (city) => ipcRenderer.invoke('dock:fetch-weather', String(city || '')),
  quit: () => ipcRenderer.invoke('dock:quit'),
});
