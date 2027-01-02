const { app, BrowserWindow, ipcMain, screen, shell, dialog, Menu, Tray, nativeImage, globalShortcut, powerMonitor } = require('electron');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const helperProcesses = require('./helper-processes');

let win;
let settingsWin;
let topBarWin = null;
let topBarEnabled = false;
let topBarHeight = 32;
let settingsBounds;
let quitting = false;
const DOCK_HEIGHT = 188;
const DOCK_SIDE_GUTTER = 96;
let expanded = false;
let popoverOpen = false;
let panelHeight = 600;
let autoHide = false;
let dodgeWindow = false;
let dodgeOccluded = false;
let hideTimer;
let contextMenuOpen = false;
let activeContextMenu = null;
const autoHidePolicy = require('./auto-hide').createAutoHidePolicy();
let appCatalog;
let appIdentities;
let desktopIntegration;
let importError = '';
let trayController;
let iconService;
let appIconReader;
let processService;
let windowManager;
let fullscreenMonitor;
let mediaMonitor;
let mediaBarEnabled = false;
let powerController;
let layout = { iconSize: 64, dockWidth: 56, bottomGap: 8, position: 'bottom', align: 'center', offsetX: 0, offsetY: 0, zOrder: 'topmost' };
let launcherShortcut = 'CommandOrControl+Alt+Space';
let displayMode = 'primary';
let currentDisplayId = null;
const recentRuntimeErrors = [];
const displayTarget = require(path.join(__dirname, 'display-target'));
const fullscreenPolicy = require(path.join(__dirname, 'fullscreen-monitor')).createFullscreenPolicy();

function redactionContext() {
  let homeDir = '', userDataDir = '', username = '';
  try { homeDir = app.getPath('home'); } catch {}
  try { userDataDir = app.getPath('userData'); } catch {}
  try { username = require('os').userInfo?.().username || ''; } catch {}
  return { homeDir, userDataDir, appPath: app.getAppPath?.() || __dirname, username };
}

function recordRuntimeError(source, detail) {
  try {
    const { redactText } = require(path.join(__dirname, 'diagnostics'));
    const ctx = redactionContext();
    const raw = detail && typeof detail === 'object' ? detail : { message: String(detail || '') };
    const entry = {
      at: raw.at || new Date().toISOString(),
      source: String(source || 'unknown').slice(0, 64),
      ...(raw.code !== undefined && raw.code !== null && raw.code !== '' ? { code: String(raw.code).slice(0, 40) } : {}),
      ...(raw.signal ? { signal: String(raw.signal).slice(0, 32) } : {}),
      ...(raw.killed === true ? { killed: true } : {}),
      message: redactText(raw.message || '', ctx).slice(0, 320),
      stderr: raw.stderr ? redactText(raw.stderr, ctx).slice(0, 400) : '',
    };
    recentRuntimeErrors.push(entry);
    while (recentRuntimeErrors.length > 20) recentRuntimeErrors.shift();
    if (ctx.userDataDir && fs.existsSync?.(ctx.userDataDir)) {
      const logFile = path.join(ctx.userDataDir, 'runtime-errors.log');
      let existingSize = 0;
      try { existingSize = fs.statSync(logFile).size; } catch {}
      const line = JSON.stringify(entry) + '\n';
      if (existingSize > 64 * 1024) fs.writeFileSync?.(logFile, line, 'utf8');
      else fs.appendFileSync?.(logFile, line, 'utf8');
    }
  } catch {}
}

function watchWebContents(target, label, { onCrash = null, onFailLoad = null } = {}) {
  const wc = target?.webContents;
  if (!wc || typeof wc.on !== 'function') return;
  wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (errorCode === -3 || isMainFrame === false) return;
    recordRuntimeError(`${label}:did-fail-load`, { code: errorCode, message: `${errorDescription} (${validatedURL || ''})` });
    try { onFailLoad?.(errorCode, errorDescription); } catch {}
  });
  wc.on('render-process-gone', (_event, details) => {
    recordRuntimeError(`${label}:render-process-gone`, { code: details?.exitCode, message: `${details?.reason || 'unknown'}` });
    try { onCrash?.(details); } catch {}
  });
  wc.on('preload-error', (_event, preloadPath, error) => {
    recordRuntimeError(`${label}:preload-error`, { message: `${preloadPath}: ${error?.message || error}` });
  });
  wc.on('console-message', (...args) => {
    const first = args[0];
    const isErr = typeof first === 'object' && first !== null
      ? first.level === 'error'
      : args[1] === 3;
    if (!isErr) return;
    const msg = typeof first === 'object' && first !== null ? first.message : args[2];
    recordRuntimeError(`${label}:console`, { message: String(msg || '') });
  });
  target.on?.('unresponsive', () => recordRuntimeError(`${label}:unresponsive`, { message: 'window unresponsive' }));
}
function collapsedHeight() { return Math.max(118, Math.round(DOCK_HEIGHT + (layout.iconSize - 64) * 1.7)); }
function isEffectiveAutoHide() { return autoHide || (dodgeWindow && dodgeOccluded); }
function applyFullscreenState(active) {
  const wasHidden = fullscreenPolicy.shouldHide;
  fullscreenPolicy.update(active);
  if (!win || win.isDestroyed()) return;
  if (settingsWin && !settingsWin.isDestroyed()) setDockVisible(true);
  else if (fullscreenPolicy.shouldHide) setDockVisible(false);
  else if (wasHidden) { autoHidePolicy.reset(); setDockVisible(true); }
}
function applyOcclusionState(occluded) {
  const next = occluded === true;
  if (next === dodgeOccluded) return;
  dodgeOccluded = next;
  if (!win || win.isDestroyed()) return;
  if ((settingsWin && !settingsWin.isDestroyed()) || expanded || contextMenuOpen || popoverOpen || fullscreenPolicy.shouldHide) return;
  if (!autoHide) {
    if (dodgeWindow && dodgeOccluded) {
      syncAutoHideTimer();
    } else {
      autoHidePolicy.reset();
      syncAutoHideTimer();
      if (!win.isVisible()) setDockVisible(true);
    }
  }
}
function ensureFullscreenMonitor() {
  if (!fullscreenMonitor) {
    fullscreenMonitor = require(path.join(__dirname, 'fullscreen-monitor')).createFullscreenMonitor({
      onState: applyFullscreenState,
      onOcclusion: applyOcclusionState,
      getTargetPoint: dockMonitorPhysicalPoint,
      getDodgeRect: dockMonitorDodgePhysicalRect,
    });
    if (powerController?.paused) fullscreenMonitor.setPaused?.(true);
  }
  return fullscreenMonitor;
}
function ensureWindowManager() {
  if (!windowManager) {
    windowManager = require(path.join(__dirname, 'windows-windows')).createWindowManager({
      ownPid: process.pid,
      ownExecutable: process.execPath,
      onError: recordRuntimeError,
    });
    if (powerController?.paused) windowManager.setPaused?.(true);
  }
  return windowManager;
}
const ownsInstance = app.requestSingleInstanceLock();
const exitRequest = process.argv.includes('--quit');
if (!ownsInstance) app.quit();
function integration() {
  desktopIntegration ??= require(path.join(__dirname, 'windows-integration')).createIntegration({
    directory: app.getPath('userData'), executable: process.execPath,
    supported: process.platform === 'win32' && app.isPackaged,
    nativePath: process.platform === 'win32' ? path.win32 : path,
    desktops: async () => desktopRoots(), trashItem: (file) => shell.trashItem(file),
    notify: () => win?.webContents?.send('desktop-imports-changed'),
  });
  return desktopIntegration;
}
function setDockVisible(visible) {
  if (quitting) return;
  if (!win || win.isDestroyed()) return;
  if (visible !== win.isVisible()) {
    if (visible) win.showInactive();
    else win.hide();
  }
  // Native show/hide events may arrive late or be absent for an inactive window.
  sendToRenderer('dock:visibility', win.isVisible());
  syncMediaMonitor();
}

function syncMediaMonitor() {
  if (!mediaMonitor) return;
  const shouldPause = quitting || Boolean(powerController?.paused) || !mediaBarEnabled || expanded || !win || win.isDestroyed() || !win.isVisible();
  mediaMonitor.setPaused(shouldPause);
}

function showDock({ focus = false } = {}) {
  if (quitting) return;
  if (!win || win.isDestroyed()) return;
  fullscreenPolicy.reveal();
  autoHidePolicy.reset();
  if (!win.isVisible()) setDockVisible(true);
  if (focus) win.focus();
}

function sendToRenderer(channel, ...args) {
  if (!win || win.isDestroyed()) return;
  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', () => win.webContents.send(channel, ...args));
  } else {
    win.webContents.send(channel, ...args);
  }
}

function sendPowerState(target) {
  if (!target || target.isDestroyed()) return;
  const deliver = () => {
    if (!target.isDestroyed()) target.webContents.send('dock:power-state', Boolean(powerController?.paused));
  };
  if (target.webContents.isLoading?.()) target.webContents.once?.('did-finish-load', deliver);
  else deliver();
}

function applyPowerState(paused) {
  if (quitting) return;
  if (paused) {
    syncAutoHideTimer();
    fullscreenMonitor?.setPaused?.(true);
    windowManager?.setPaused?.(true);
    syncMediaMonitor();
    iconService?.setPaused?.(true);
    appIconReader?.setPaused?.(true);
    processService?.invalidate?.();
  } else {
    iconService?.setPaused?.(false);
    appIconReader?.setPaused?.(false);
    processService?.invalidate?.();
    handleDisplayMetricsChanged();
    syncAutoHideTimer();
    fullscreenMonitor?.setPaused?.(false);
    windowManager?.setPaused?.(false);
    syncMediaMonitor();
  }
  sendPowerState(win);
  sendPowerState(settingsWin);
}

function createTray() {
  trayController = require(path.join(__dirname, 'tray')).createTrayController({
    Tray, Menu, nativeImage,
    getAutoHide: () => autoHide,
    onShow: () => { powerController?.recoverIfActive?.(); showDock(); },
    onSettings: () => { powerController?.recoverIfActive?.(); openSettingsWindow(); },
    onToggleAutoHide: () => {
      powerController?.recoverIfActive?.();
      autoHide = !autoHide;
      syncAutoHideTimer();
      autoHidePolicy.reset();
      if (!isEffectiveAutoHide() && !fullscreenPolicy.shouldHide && win && !win.isDestroyed() && !win.isVisible()) setDockVisible(true);
      trayController?.refresh();
      sendToRenderer('tray:auto-hide', autoHide);
    },
    onQuit: () => app.quit(),
  });
}

function applyLauncherShortcut(accelerator = launcherShortcut) {
  const { normalizeAccelerator } = require(path.join(__dirname, 'update-check'));
  const normalized = normalizeAccelerator(accelerator, null);
  if (normalized === null) return { ok: false, accelerator: launcherShortcut, message: '快捷键格式无效，请包含至少一个修饰键（Ctrl/Alt/Shift）' };
  if (typeof globalShortcut?.unregisterAll === 'function') {
    try { globalShortcut.unregisterAll(); } catch {}
  }
  if (normalized === '') {
    launcherShortcut = '';
    return { ok: true, accelerator: '', registered: false, disabled: true };
  }
  if (typeof globalShortcut?.register !== 'function') {
    launcherShortcut = normalized;
    return { ok: true, accelerator: normalized, registered: false };
  }
  try {
    const ok = globalShortcut.register(normalized, () => {
      powerController?.recoverIfActive?.();
      showDock({ focus: true });
      sendToRenderer('shortcut:open-launcher');
    });
    if (!ok) {
      return { ok: false, accelerator: normalized, registered: false, message: `快捷键 ${normalized.replace('CommandOrControl', 'Ctrl')} 已被其他软件占用` };
    }
    launcherShortcut = normalized;
    return { ok: true, accelerator: normalized, registered: true };
  } catch {
    return { ok: false, accelerator: normalized, registered: false, message: '无法注册该全局快捷键' };
  }
}

function registerShortcuts() {
  applyLauncherShortcut(launcherShortcut);
}

function desktopRoots() {
  const nativePath = process.platform === 'win32' ? path.win32 : path;
  const roots = [app.getPath('desktop')];
  if (process.platform === 'win32') roots.push(nativePath.join(process.env.PUBLIC || nativePath.join(process.env.SystemDrive || 'C:', 'Users', 'Public'), 'Desktop'));
  return roots;
}
async function handleImport(argv) {
  const source = require(path.join(__dirname, 'windows-integration')).cliImport(argv);
  if (!source) return;
  try { await integration().prepare(source); }
  catch (error) { importError = error.message; win?.webContents?.send('desktop-imports-changed'); }
  if (win && !win.isDestroyed()) showDock();
}
app.on('second-instance', (_event, argv) => {
  if (argv.includes('--quit')) { app.quit(); return; }
  if (!quitting) void handleImport(argv);
});
ipcMain.handle('desktop-integration:status', () => integration().status());
ipcMain.handle('desktop-integration:set', (_event, enabled) => integration().setEnabled(enabled));
ipcMain.handle('desktop-integration:pending', async () => {
  const items = await integration().pending();
  const error = importError; importError = '';
  return { items, error };
});
ipcMain.handle('desktop-integration:ack', async (_event, id, trashSource) => {
  try { return await integration().acknowledge(id, { trashSource: trashSource === true }); }
  catch (error) { return { ok: false, message: error.message }; }
});

ipcMain.handle('list-apps', async (_event, options) => {
  appCatalog ??= require('./windows-apps').createAppCatalog({ onError: recordRuntimeError });
  appIdentities ??= require('./app-identities').createIdentityResolver({ onError: recordRuntimeError });
  const result = await appCatalog.list({ refresh: options?.refresh === true });
  const local = Array.isArray(options?.targets) ? options.targets.slice(0, 3000) : [];
  const identities = await appIdentities.get([...result.items.map(item => item.target), ...local], options?.refresh === true || result.invalidated === true);
  return { ...result, identities };
});

ipcMain.on?.('diagnostics:runtime-error', (_event, payload) => {
  if (!payload || typeof payload !== 'object') return;
  recordRuntimeError(payload.source || 'renderer', { message: String(payload.message || '') });
});

async function launchDetached(command, args = [], options = {}) {
  const spawnOptions = { detached: true, stdio: 'ignore', windowsHide: false };
  if (typeof options?.cwd === 'string' && options.cwd.trim()) {
    try { if (fs.existsSync?.(options.cwd)) spawnOptions.cwd = options.cwd; } catch {}
  }
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, spawnOptions);
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

function getAllDisplaysSafe(primary) {
  const all = screen.getAllDisplays?.();
  if (Array.isArray(all) && all.length) return all;
  return primary ? [primary] : [];
}

function targetDisplay({ allowCursorSwitch = true } = {}) {
  const primary = screen.getPrimaryDisplay();
  const displays = getAllDisplaysSafe(primary);
  let effectiveMode = displayMode;
  if (displayMode === 'cursor' && !allowCursorSwitch) {
    const locked = currentDisplayId !== null && displays.find(display => String(display.id) === String(currentDisplayId));
    if (locked) return locked;
    effectiveMode = 'primary';
  }
  const cursorPoint = effectiveMode === 'cursor' ? screen.getCursorScreenPoint?.() : null;
  const chosen = displayTarget.selectTargetDisplay({
    mode: effectiveMode,
    displays,
    primaryDisplay: primary,
    cursorPoint,
    currentDisplayId,
  }) || primary;
  if (chosen && chosen.id !== undefined) currentDisplayId = String(chosen.id);
  return chosen;
}

function displaySnapshot() {
  const primary = screen.getPrimaryDisplay();
  const displays = getAllDisplaysSafe(primary);
  return {
    mode: displayMode,
    activeId: currentDisplayId || (primary?.id !== undefined ? String(primary.id) : null),
    displays: displayTarget.describeDisplays(displays, primary?.id),
  };
}

function notifyDisplaysChanged() {
  const snapshot = displaySnapshot();
  sendToRenderer('displays:changed', snapshot);
  if (settingsWin && !settingsWin.isDestroyed()) {
    const deliver = () => {
      if (!settingsWin.isDestroyed()) settingsWin.webContents.send('displays:changed', snapshot);
    };
    if (settingsWin.webContents.isLoading?.()) settingsWin.webContents.once?.('did-finish-load', deliver);
    else deliver();
  }
}

function dockMonitorPhysicalPoint() {
  const display = targetDisplay({ allowCursorSwitch: false });
  if (!display?.bounds) return null;
  const dipCenter = {
    x: Math.round(display.bounds.x + display.bounds.width / 2),
    y: Math.round(display.bounds.y + display.bounds.height / 2),
  };
  if (typeof screen.dipToScreenPoint === 'function') {
    try { return screen.dipToScreenPoint(dipCenter); } catch {}
  }
  return dipCenter;
}

function dockMonitorDodgePhysicalRect() {
  const display = targetDisplay({ allowCursorSwitch: false });
  if (!display?.workArea) return null;
  const { computeDockVisualRect } = require(path.join(__dirname, 'windows-windows'));
  const collapsed = dockBounds(display, { forceCollapsed: true });
  const dipRect = computeDockVisualRect({ bounds: collapsed, layout, gutter: DOCK_SIDE_GUTTER });
  if (!dipRect) return null;
  if (typeof screen.dipToScreenRect === 'function' && win && !win.isDestroyed()) {
    try {
      const phys = screen.dipToScreenRect(win, dipRect);
      if (phys && phys.width > 0 && phys.height > 0) {
        return { left: phys.x, top: phys.y, right: phys.x + phys.width, bottom: phys.y + phys.height };
      }
    } catch {}
  }
  if (typeof screen.dipToScreenPoint === 'function') {
    try {
      const tl = screen.dipToScreenPoint({ x: dipRect.x, y: dipRect.y });
      const br = screen.dipToScreenPoint({ x: dipRect.x + dipRect.width, y: dipRect.y + dipRect.height });
      if (tl && br && br.x > tl.x && br.y > tl.y) {
        return { left: tl.x, top: tl.y, right: br.x, bottom: br.y };
      }
    } catch {}
  }
  const sf = Number.isFinite(display.scaleFactor) && display.scaleFactor > 0 ? display.scaleFactor : 1;
  return {
    left: Math.round(dipRect.x * sf),
    top: Math.round(dipRect.y * sf),
    right: Math.round((dipRect.x + dipRect.width) * sf),
    bottom: Math.round((dipRect.y + dipRect.height) * sf),
  };
}

function dockBounds(display = targetDisplay({ allowCursorSwitch: !expanded && !contextMenuOpen && !popoverOpen }), { forceCollapsed = false } = {}) {
  const { x, y, width, height } = display.workArea;
  const isExpanded = !forceCollapsed && expanded;
  if (isExpanded && layout.launcherFullscreen) {
    return { x, y, width, height };
  }
  const isPopover = !forceCollapsed && !isExpanded && popoverOpen;
  if (!isExpanded && (layout.position === 'left' || layout.position === 'right')) {
    const baseThickness = collapsedHeight();
    const dockThickness = Math.min(isPopover ? baseThickness + 336 : baseThickness, width - 16);
    const maxShelfLen = Math.max(460, height - DOCK_SIDE_GUTTER * 2 - 16);
    const shelfLength = Math.min(Math.max(Math.round(height * layout.dockWidth / 100), 460), maxShelfLen);
    const moduleReserveV = layout.autoExpandDock === false
      ? 0
      : Math.max(0, Math.min(maxShelfLen, Math.round(Number(layout.dockModuleSpan) || 0)));
    const maxWinLen = Math.max(120, height - 16);
    const baseDockLen = Math.min(shelfLength + moduleReserveV + DOCK_SIDE_GUTTER * 2, maxWinLen);
    const dockLength = layout.autoExpandDock === true && Number.isFinite(layout.dockContentSpan)
      ? Math.min(maxWinLen, Math.max(baseDockLen, Math.round(layout.dockContentSpan)))
      : baseDockLen;
    const posX = layout.position === 'left'
      ? Math.min(x + width - dockThickness - 8, x + layout.bottomGap)
      : Math.max(x + 8, x + width - dockThickness - layout.bottomGap);
    const align = layout.align || 'center';
    const baseY = align === 'start'
      ? y + 8
      : (align === 'end' ? Math.max(y + 8, y + height - dockLength - 8) : y + Math.round((height - dockLength) / 2));
    const ox = Number(layout.offsetX) || 0;
    const oy = Number(layout.offsetY) || 0;
    return {
      x: Math.max(x, Math.min(Math.max(x, x + width - dockThickness), posX + ox)),
      y: Math.max(y, Math.min(Math.max(y, y + height - dockLength), baseY + oy)),
      width: dockThickness,
      height: dockLength,
    };
  }
  const maxShelfWidth = Math.max(600, width - DOCK_SIDE_GUTTER * 2 - 16);
  const shelfWidth = Math.min(Math.max(Math.round(width * layout.dockWidth / 100), 600), maxShelfWidth);
  const moduleReserveH = layout.autoExpandDock === false
    ? 0
    : Math.max(0, Math.min(maxShelfWidth, Math.round(Number(layout.dockModuleSpan) || 0)));
  const maxWinWidth = Math.max(120, width - 16);
  const baseCollapsedWidth = Math.min(shelfWidth + moduleReserveH + DOCK_SIDE_GUTTER * 2, maxWinWidth);
  const autoExpandedWidth = layout.autoExpandDock === true && Number.isFinite(layout.dockContentSpan)
    ? Math.min(maxWinWidth, Math.max(baseCollapsedWidth, Math.round(layout.dockContentSpan)))
    : baseCollapsedWidth;
  const dockWidth = isExpanded && Number.isFinite(layout.launcherWidth)
    ? Math.min(Math.max(Math.round(width * layout.launcherWidth / 100), Math.min(560, maxWinWidth)), maxWinWidth)
    : (isExpanded ? Math.min(Math.max(720, shelfWidth + moduleReserveH) + DOCK_SIDE_GUTTER * 2, maxWinWidth) : autoExpandedWidth);
  const baseHeight = isExpanded ? panelHeight : (isPopover ? Math.max(collapsedHeight() + 360, 540) : collapsedHeight());
  const dockHeight = Math.min(baseHeight, height - 16);
  const posY = !isExpanded && layout.position === 'top'
    ? Math.min(y + height - dockHeight - 8, y + layout.bottomGap)
    : Math.max(y + 8, y + height - dockHeight - layout.bottomGap);
  const align = layout.align || 'center';
  const baseX = isExpanded
    ? x + Math.round((width - dockWidth) / 2)
    : (align === 'start' ? x + 8 : (align === 'end' ? Math.max(x + 8, x + width - dockWidth - 8) : x + Math.round((width - dockWidth) / 2)));
  const ox = isExpanded ? 0 : (Number(layout.offsetX) || 0);
  const oy = isExpanded ? 0 : (Number(layout.offsetY) || 0);
  return {
    x: isExpanded ? baseX : Math.max(x, Math.min(Math.max(x, x + width - dockWidth), baseX + ox)),
    y: isExpanded ? posY : Math.max(y, Math.min(Math.max(y, y + height - dockHeight), posY + oy)),
    width: dockWidth,
    height: dockHeight,
  };
}

function syncAutoHideTimer() {
  autoHidePolicy.reset();
  clearInterval(hideTimer);
  hideTimer = null;
  if (quitting || powerController?.paused || contextMenuOpen || popoverOpen || (!isEffectiveAutoHide() && displayMode !== 'cursor') || expanded || settingsWin || !win || win.isDestroyed()) return;
  hideTimer = setInterval(() => {
    if (expanded || contextMenuOpen || popoverOpen || !win || win.isDestroyed()) return;
    if (fullscreenPolicy.shouldHide) { if (win.isVisible()) setDockVisible(false); return; }
    const cursor = screen.getCursorScreenPoint();
    let activeDisplay;
    if (displayMode === 'cursor') {
      const primary = screen.getPrimaryDisplay();
      const displays = getAllDisplaysSafe(primary);
      const previousId = currentDisplayId;
      activeDisplay = displayTarget.selectTargetDisplay({
        mode: 'cursor',
        displays,
        primaryDisplay: primary,
        cursorPoint: cursor,
        currentDisplayId,
      }) || primary;
      const nextId = activeDisplay?.id !== undefined ? String(activeDisplay.id) : null;
      if (nextId !== null && nextId !== previousId) {
        currentDisplayId = nextId;
        autoHidePolicy.reset();
        win.setBounds(dockBounds(activeDisplay));
        fullscreenMonitor?.probeNow?.();
      }
    } else {
      activeDisplay = targetDisplay({ allowCursorSwitch: false });
    }
    if (!isEffectiveAutoHide()) return;
    const bounds = win.getBounds();
    const { bounds: display, workArea } = activeDisplay;
    const visible = win.isVisible();
    const desired = autoHidePolicy.update({ cursor, bounds, display, workArea, visible, now: Date.now(), position: layout.position });
    if (desired !== visible) setDockVisible(desired);
  }, isEffectiveAutoHide() ? 150 : 250);
}

function topBarBounds() {
  const display = targetDisplay({ allowCursorSwitch: false });
  const area = display.bounds || display.workArea;
  return {
    x: area.x,
    y: area.y,
    width: Math.max(320, area.width),
    height: Math.max(32, Math.min(360, topBarHeight)),
  };
}

function syncTopBarWindow() {
  if (quitting) return;
  if (!topBarEnabled) {
    if (topBarWin && !topBarWin.isDestroyed()) topBarWin.destroy();
    topBarWin = null;
    return;
  }
  const bounds = topBarBounds();
  if (topBarWin && !topBarWin.isDestroyed()) {
    topBarWin.setBounds(bounds);
    if (fullscreenPolicy.shouldHide && !settingsWin) topBarWin.hide?.();
    else if (!topBarWin.isVisible()) topBarWin.showInactive?.();
    return;
  }
  const bar = topBarWin = new BrowserWindow({
    ...bounds,
    title: 'Lume Dock Status Bar',
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    resizable: false,
    movable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  bar.setAlwaysOnTop?.(true, 'floating');
  bar.once('ready-to-show', () => {
    if (!bar.isDestroyed() && topBarEnabled && !(fullscreenPolicy.shouldHide && !settingsWin)) {
      bar.showInactive?.();
    }
  });
  bar.on('closed', () => { if (topBarWin === bar) topBarWin = null; });
  void bar.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { view: 'topbar' } });
}

function updateDisplayBounds() {
  // Do not round-trip settings window bounds on Dock slider changes.
  if (win && !win.isDestroyed()) win.setBounds(dockBounds());
  if (topBarEnabled) syncTopBarWindow();
  if (dodgeWindow) fullscreenMonitor?.probeNow?.();
}

function handleDisplayMetricsChanged() {
  autoHidePolicy.reset();
  updateDisplayBounds();
  notifyDisplaysChanged();
  if (!settingsWin || settingsWin.isDestroyed()) return;
  const current = settingsWin.getBounds();
  const next = clampSettingsBounds(current);
  if (['x', 'y', 'width', 'height'].some(key => current[key] !== next[key])) settingsWin.setBounds(next);
}

function clampSettingsBounds(previous) {
  const display = (previous && screen.getDisplayMatching?.(previous)) || targetDisplay({ allowCursorSwitch: false });
  const area = display.workArea;
  const width = Math.min(previous?.width || 1000, area.width - 24);
  const height = Math.min(previous?.height || 620, area.height - 24);
  return { width, height,
    x: Math.round(Math.max(area.x + 12, Math.min(previous?.x ?? area.x + (area.width - width) / 2, area.x + area.width - width - 12))),
    y: Math.round(Math.max(area.y + 12, Math.min(previous?.y ?? area.y + 20, area.y + area.height - height - 12))),
  };
}

function openSettingsWindow() {
  if (quitting) return;
  showDock();
  expanded = false;
  updateDisplayBounds();
  sendToRenderer('settings:preview');
  if (settingsWin && !settingsWin.isDestroyed()) {
    if (settingsWin.isMinimized?.()) settingsWin.restore?.();
    settingsWin.show?.();
    settingsWin.focus?.();
    settingsWin.webContents?.invalidate?.();
    return;
  }
  // Leave room for the largest Dock so every size adjustment stays visible.
  const area = targetDisplay({ allowCursorSwitch: false }).workArea;
  const bounds = clampSettingsBounds(settingsBounds || {
    width: Math.min(1000, area.width - 24), height: Math.min(620, Math.max(240, area.height - 236)),
    x: area.x + Math.round((area.width - Math.min(1000, area.width - 24)) / 2), y: area.y + 12,
  });
  let settingsIcon;
  try {
    const img = nativeImage?.createFromPath?.(path.join(__dirname, 'build', 'icon.png'));
    if (img && !img.isEmpty?.()) settingsIcon = img;
  } catch {}
  const panel = settingsWin = new BrowserWindow({
    ...bounds, title: 'Lume Dock · 程序坞设置',
    ...(settingsIcon ? { icon: settingsIcon } : {}),
    minWidth: Math.min(600, bounds.width), minHeight: Math.min(320, bounds.height),
    frame: false, transparent: false, backgroundColor: '#242428',
    resizable: true, movable: true, maximizable: false, minimizable: false,
    show: false, alwaysOnTop: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  syncAutoHideTimer();
  let revealed = false;
  let revealTimer = null;
  let repaintTimer = null;
  let retriedLoad = false;
  const revealPanel = () => {
    if (revealed || panel.isDestroyed()) return;
    revealed = true;
    clearTimeout(revealTimer);
    revealTimer = null;
    panel.show?.();
    panel.focus?.();
    panel.webContents?.invalidate?.();
    clearTimeout(repaintTimer);
    repaintTimer = setTimeout(() => {
      if (!panel.isDestroyed()) panel.webContents?.invalidate?.();
    }, 120);
    repaintTimer.unref?.();
  };
  panel.once('ready-to-show', revealPanel);
  panel.on('close', () => { settingsBounds = panel.getBounds(); });
  panel.on('closed', () => {
    clearTimeout(revealTimer);
    clearTimeout(repaintTimer);
    revealTimer = repaintTimer = null;
    if (settingsWin === panel) settingsWin = null;
    autoHidePolicy.reset();
    syncAutoHideTimer();
    if (fullscreenPolicy.shouldHide) setDockVisible(false);
  });
  const loadSettingsPage = () => panel.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { view: 'settings' } });
  watchWebContents(panel, 'settings', {
    onFailLoad: () => {
      if (retriedLoad || panel.isDestroyed()) return;
      retriedLoad = true;
      void loadSettingsPage();
    },
    onCrash: () => {
      if (!panel.isDestroyed()) panel.destroy();
    },
  });
  panel.webContents.on?.('did-finish-load', () => {
    if (powerController?.paused) sendPowerState(panel);
    if (!revealed && !panel.isDestroyed()) {
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => {
        if (!revealed && !panel.isDestroyed()) {
          recordRuntimeError('settings:ready-to-show-fallback', { message: 'ready-to-show delayed; forced show after did-finish-load' });
          revealPanel();
        }
      }, 450);
      revealTimer.unref?.();
    }
  });
  loadSettingsPage();
}

ipcMain.handle('settings:open', () => openSettingsWindow());
ipcMain.handle('settings:close', () => settingsWin?.close());

function createWindow() {
  const bounds = dockBounds();
  win = new BrowserWindow({
    ...bounds,
    minWidth: 120,
    minHeight: 120,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    frame: false,
    resizable: false,
    movable: false,
    show: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    roundedCorners: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(false);
  watchWebContents(win, 'dock');
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.on?.('did-finish-load', () => { if (powerController?.paused) sendPowerState(win); });
  win.once('ready-to-show', () => { if (!fullscreenPolicy.shouldHide) setDockVisible(true); });
  win.on?.('show', () => sendToRenderer('dock:visibility', true));
  win.on?.('hide', () => sendToRenderer('dock:visibility', false));
  syncAutoHideTimer();
  screen.on('display-metrics-changed', handleDisplayMetricsChanged);
  screen.on('display-added', handleDisplayMetricsChanged);
  screen.on('display-removed', handleDisplayMetricsChanged);
  win.on?.('closed', () => {
    settingsWin?.destroy();
    clearInterval(hideTimer);
    screen.removeListener?.('display-metrics-changed', handleDisplayMetricsChanged);
    screen.removeListener?.('display-added', handleDisplayMetricsChanged);
    screen.removeListener?.('display-removed', handleDisplayMetricsChanged);
    win = null;
  });
}

if (ownsInstance && !exitRequest) app.whenReady().then(() => {
  if (quitting) return;
  powerController = require(path.join(__dirname, 'power-state')).createPowerController({
    powerMonitor,
    onChange: applyPowerState,
  });
  createWindow();
  registerShortcuts();
  if (process.platform === 'win32') {
    createTray();
    void handleImport(process.argv);
  }
});
if (ownsInstance && exitRequest) app.whenReady().then(() => app.quit());

app.on('window-all-closed', () => app.quit());
app.on('before-quit', (event) => {
  event.preventDefault();
  if (quitting) return;
  quitting = true;
  powerController?.dispose();
  powerController = null;
  clearInterval(hideTimer);
  globalShortcut?.unregisterAll?.();
  trayController?.destroy();
  trayController = null;
  activeContextMenu?.closePopup?.();
  activeContextMenu = null;
  contextMenuOpen = false;
  fullscreenMonitor?.dispose();
  windowManager?.dispose?.();
  mediaMonitor?.dispose();
  iconService?.setPaused?.(true);
  appIconReader?.dispose();
  appCatalog?.dispose?.();
  processService?.clear();
  // Destroy all renderers before waiting; their close callbacks must not restart work.
  topBarWin?.destroy();
  topBarWin = null;
  settingsWin?.destroy();
  win?.destroy();
  void helperProcesses.stop().then(remaining => {
    if (remaining.length) {
      try { fs.writeFileSync(path.join(app.getPath('userData'), 'shutdown-last.json'), JSON.stringify({ at: new Date().toISOString(), helperPids: remaining })); } catch {}
    }
  }).finally(() => app.exit(0));
});

function parseCustomLaunchArgs(raw) {
  if (typeof raw !== 'string') return [];
  const cleaned = raw.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 1024);
  if (!cleaned) return [];
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let m;
  while ((m = re.exec(cleaned)) !== null && out.length < 32) {
    out.push(m[1] ?? m[2] ?? m[3]);
  }
  return out;
}

ipcMain.handle('open-target', async (_event, target, rawArgs = '') => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  if (typeof target !== 'string' || !target.trim()) return { ok: false, message: '没有设置打开目标' };
  target = target.trim();
  const extraArgs = parseCustomLaunchArgs(rawArgs);
  try {
    if (target.startsWith('apps-folder:')) {
      const appId = target.slice('apps-folder:'.length);
      if (process.platform !== 'win32' || !appId || appId.length > 2048 || /[\x00-\x1f]/.test(appId)) {
        return { ok: false, message: '无法启动这个 Windows 应用，请刷新应用列表后重试' };
      }
      const explorer = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');
      await launchDetached(explorer, [`shell:AppsFolder\\${appId}`]);
    }
    // Windows URI schemes (https:, ms-settings:, ms-calendar:, etc.) must go
    // through the shell. This also keeps custom protocol shortcuts working.
    else if (!path.win32.isAbsolute(target) && /^[a-z][a-z\d+.-]*:/i.test(target)) {
      await shell.openExternal(target);
    } else if (process.platform === 'win32' && /^(wt|wt\.exe|cmd|cmd\.exe|powershell|powershell\.exe|pwsh|pwsh\.exe|explorer|explorer\.exe|notepad|notepad\.exe|taskmgr|taskmgr\.exe|control|control\.exe|calc|calc\.exe)$/i.test(target)) {
      // shell.openPath cannot resolve a command that lives on PATH. Spawn it
      // detached so the dock stays responsive while the app remains open.
      await launchDetached(target, extraArgs);
    } else if (extraArgs.length && /\.(?:exe|com|bat|cmd)$/i.test(target)) {
      await launchDetached(target, extraArgs);
    } else {
      const result = await shell.openPath(target);
      if (result) return { ok: false, message: result };
    }
    processService?.invalidate();
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

ipcMain.handle('open-target-with', async (_event, target, rawPaths) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  const dockDrop = require(path.join(__dirname, 'dock-drop'));
  const files = dockDrop.normalizeDropPaths(rawPaths, { platform: process.platform });
  if (!files.length) return { ok: false, message: '没有可打开的本地文件' };
  const resolved = dockDrop.resolveOpenWithTarget(target, {
    platform: process.platform,
    readShortcutLink: typeof shell.readShortcutLink === 'function' ? file => shell.readShortcutLink(file) : null,
  });
  if (!resolved.ok) return resolved;
  try {
    await launchDetached(resolved.command, [...resolved.args, ...files], resolved.cwd ? { cwd: resolved.cwd } : undefined);
    processService?.invalidate();
    return { ok: true, count: files.length };
  } catch (error) {
    return { ok: false, message: error.message || '无法使用该程序打开文件' };
  }
});

ipcMain.handle('dock:list-folder', async (_event, target, options) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  const folderStack = require(path.join(__dirname, 'folder-stack'));
  return folderStack.listFolderStack(target, options);
});

ipcMain.handle('reveal-target', async (_event, target) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  const contextMenu = require(path.join(__dirname, 'dock-context-menu'));
  const resolved = contextMenu.resolveRevealPath(target, {
    platform: process.platform,
    readShortcutLink: typeof shell.readShortcutLink === 'function' ? file => shell.readShortcutLink(file) : null,
    existsSync: file => fs.existsSync(file),
  });
  if (!resolved.ok) return resolved;
  try {
    shell.showItemInFolder(resolved.path);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message || '无法打开文件所在位置' };
  }
});

ipcMain.handle('dock:context-menu', async (_event, descriptor) => {
  if (quitting || contextMenuOpen || !win || win.isDestroyed() || typeof Menu?.buildFromTemplate !== 'function') {
    return { action: null };
  }
  const { buildDockContextMenuTemplate } = require(path.join(__dirname, 'dock-context-menu'));
  return new Promise((resolve) => {
    let selected = null;
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      activeContextMenu = null;
      contextMenuOpen = false;
      autoHidePolicy.reset();
      syncAutoHideTimer();
      resolve({ action: selected });
    };
    const template = buildDockContextMenuTemplate(descriptor, {
      platform: process.platform,
      onSelect: (action) => { selected = action; finish(); },
    });
    if (!template.length) { resolve({ action: null }); return; }
    contextMenuOpen = true;
    syncAutoHideTimer();
    try {
      const menu = Menu.buildFromTemplate(template);
      activeContextMenu = menu;
      const x = Number(descriptor?.x);
      const y = Number(descriptor?.y);
      menu.popup({
        window: win,
        ...(Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y) } : {}),
        callback: () => (typeof setImmediate === 'function' ? setImmediate(finish) : Promise.resolve().then(finish)),
      });
    } catch {
      finish();
    }
  });
});

ipcMain.handle('recycle-bin:open', async () => {
  if (process.platform !== 'win32') return { ok: false, message: '回收站入口仅支持 Windows' };
  try {
    const explorer = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'explorer.exe');
    await launchDetached(explorer, ['shell:RecycleBinFolder']);
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

ipcMain.handle('recycle-bin:trash', async (_event, rawPaths) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  if (process.platform !== 'win32') return { ok: false, message: '回收站入口仅支持 Windows' };
  const dockDrop = require(path.join(__dirname, 'dock-drop'));
  const files = dockDrop.normalizeDropPaths(rawPaths, { platform: process.platform, limit: 50 });
  if (!files.length) return { ok: false, trashed: 0, skipped: 0, failed: 0, message: '没有可移入回收站的本地文件' };
  const protectedDirs = [
    process.env.ProgramFiles,
    process.env['ProgramFiles(x86)'],
    app.getPath('home'),
    app.getPath('userData'),
    path.win32.join(app.getPath('userData'), 'Shortcuts'),
    ...desktopRoots(),
  ].filter(Boolean);
  const systemRoots = [process.env.SystemRoot || 'C:\\Windows'].filter(Boolean);
  let trashed = 0;
  let skipped = 0;
  let failed = 0;
  for (const file of files) {
    if (dockDrop.isProtectedTrashPath(file, { platform: process.platform, protectedDirs, systemRoots })) {
      skipped++;
      continue;
    }
    try {
      await shell.trashItem(file);
      trashed++;
    } catch {
      failed++;
    }
  }
  if (!trashed && skipped && !failed) {
    return { ok: false, trashed, skipped, failed, message: '为避免误删，系统目录、桌面根目录或盘符根目录不能拖入回收站' };
  }
  if (!trashed) {
    return { ok: false, trashed, skipped, failed, message: '无法移入回收站，请检查文件权限或是否被占用' };
  }
  return { ok: true, trashed, skipped, failed };
});

ipcMain.handle('recycle-bin:empty', async () => {
  if (process.platform !== 'win32') return { ok: false, message: '清空回收站仅支持 Windows' };
  const confirmation = await dialog.showMessageBox(win, {
    type: 'warning',
    title: '清空回收站',
    message: '确定永久删除回收站中的所有项目吗？',
    detail: '此操作无法撤销。',
    buttons: ['取消', '清空回收站'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (confirmation.response !== 1) return { ok: false, canceled: true };
  try {
    await new Promise((resolve, reject) => {
      helperProcesses.track(execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Clear-RecycleBin -Force -ErrorAction Stop'], { windowsHide: true, timeout: 120000 }, (error) => error ? reject(error) : resolve()));
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

ipcMain.handle('scan-desktop', async () => {
  const nativePath = process.platform === 'win32' ? path.win32 : path;
  // Electron resolves redirected/OneDrive user desktops via the OS known folder.
  const desktops = desktopRoots();
  const items = [];
  const warnings = [];
  let readable = 0;
  for (const desktop of new Set(desktops)) {
    try {
      const entries = await fs.promises.readdir(desktop, { withFileTypes: true });
      readable++;
      for (const entry of entries) {
        if ((!entry.isFile() && !entry.isSymbolicLink()) || !/\.(lnk|url|exe|bat|cmd|ps1)$/i.test(entry.name)) continue;
        items.push({
          name: entry.name.replace(/\.(lnk|url|exe|bat|cmd|ps1)$/i, ''),
          target: nativePath.join(desktop, entry.name),
          glyph: entry.name.slice(0, 1).toUpperCase(),
          color: 'blue',
        });
      }
    } catch (error) {
      if (error.code !== 'ENOENT') warnings.push(`无法读取 ${desktop}：${error.message}`);
    }
  }
  return { items, warnings, ...(readable ? {} : { error: '无法读取桌面，请使用手动添加或稍后重新扫描' }) };
});

ipcMain.handle('pick-target', async (_event, kind) => {
  if (kind !== 'file' && kind !== 'folder') return { error: '请选择文件或文件夹' };
  try {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents?.(_event?.sender) || win, {
      title: kind === 'folder' ? '选择文件夹' : '选择程序或快捷方式',
      properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
      ...(kind === 'file' ? { filters: [
        { name: '程序与快捷方式', extensions: ['lnk', 'url', 'exe', 'bat', 'cmd', 'ps1'] },
        { name: '所有文件', extensions: ['*'] },
      ] } : {}),
    });
    if (result.canceled || !result.filePaths.length) return { canceled: true };
    const target = result.filePaths[0];
    const nativePath = process.platform === 'win32' ? path.win32 : path;
    const basename = nativePath.basename(target);
    return { target, name: kind === 'folder' ? basename : basename.replace(/\.[^.]+$/, '') };
  } catch (error) {
    return { error: error.message };
  }
});

let customIconPickerPending = false;
ipcMain.handle('pick-custom-icon', async (event) => {
  if (customIconPickerPending) return { ok: false, message: '请先完成当前图标选择' };
  customIconPickerPending = true;
  try {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents?.(event?.sender) || win, {
      title: '选择自定义图标', properties: ['openFile'],
      filters: [{ name: '图标图片', extensions: ['png', 'jpg', 'jpeg', 'ico'] }],
    });
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
    return { ok: true, icon: await require('./custom-icon-image').readCustomIcon(result.filePaths[0], nativeImage) };
  } catch (error) { return { ok: false, message: error.message || '无法读取图标图片' }; }
  finally { customIconPickerPending = false; }
});

ipcMain.handle('get-icon', async (_event, target) => {
  if (quitting || process.platform !== 'win32' || (powerController?.paused && !iconService)) return null;
  if (!iconService) {
    iconService = require('./icon-service').createIconService({
      load: require('./windows-icons').createWindowsIconLoader({
        onError: recordRuntimeError,
        readIcon: async file => {
          if (quitting || powerController?.paused) return null;
          if (file.startsWith('apps-folder:')) {
            if (!appIconReader) {
              appIconReader = require('./app-icon-reader').createAppIconReader();
              if (powerController?.paused) appIconReader.setPaused?.(true);
            }
            return appIconReader.get(file);
          }
          const icon = await app.getFileIcon(file, { size: 'large' });
          return icon.isEmpty() ? null : icon.toDataURL();
        },
      }),
    });
    if (powerController?.paused) iconService.setPaused?.(true);
  }
  return iconService.get(target);
});

ipcMain.handle('get-default-targets', () => ({
  files: app.getPath('home'),
  downloads: app.getPath('downloads'),
  music: app.getPath('music'),
  calendar: 'ms-calendar:',
  notes: 'ms-stickynotes:',
}));

ipcMain.handle('config:export', async (_event, payload) => {
  try {
    const serialized = JSON.stringify(payload, null, 2);
    if (Buffer.byteLength(serialized, 'utf8') > 8_000_000) return { ok: false, message: '配置文件过大，无法导出' };
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents?.(_event?.sender) || win, {
      title: '导出 Lume Dock 配置',
      defaultPath: 'lume-dock-config.json',
      filters: [{ name: 'Lume Dock 配置', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fs.promises.writeFile(result.filePath, serialized, 'utf8');
    return { ok: true, filePath: result.filePath };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

ipcMain.handle('diagnostics:export', async (event, rendererSummary) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  try {
    const os = require('os');
    const diagnostics = require(path.join(__dirname, 'diagnostics'));
    const pkgVersion = (() => { try { return require(path.join(__dirname, 'package.json')).version; } catch { return '0.0.0'; } })();
    const userDataDir = app.getPath('userData');
    let homeDir = '';
    try { homeDir = app.getPath('home'); } catch {}
    let username = '';
    try { username = os.userInfo?.().username || ''; } catch {}
    let integrationStatus = null;
    let pendingCount = 0;
    try {
      integrationStatus = integration().status();
      pendingCount = (await integration().pending()).length;
    } catch {}
    let shortcutsArchiveFiles = 0;
    try {
      const archived = await fs.promises.readdir(path.join(userDataDir, 'Shortcuts'));
      shortcutsArchiveFiles = Array.isArray(archived) ? archived.length : 0;
    } catch {}
    let lastShutdown = null;
    try {
      lastShutdown = JSON.parse(await fs.promises.readFile(path.join(userDataDir, 'shutdown-last.json'), 'utf8'));
    } catch {}
    const primary = screen.getPrimaryDisplay?.();
    const displays = screen.getAllDisplays?.() || (primary ? [primary] : []);
    const report = diagnostics.buildDiagnosticReport({
      version: pkgVersion,
      platform: process.platform,
      arch: process.arch,
      osRelease: os.release?.() || '',
      electron: process.versions?.electron || '',
      node: process.versions?.node || '',
      isPackaged: app.isPackaged === true,
      uptimeSeconds: typeof process.uptime === 'function' ? process.uptime() : 0,
      displays,
      primaryDisplayId: primary?.id,
      appMetrics: app.getAppMetrics?.() || [],
      runtime: {
        power: {
          paused: Boolean(powerController?.paused),
          locked: Boolean(powerController?.locked),
          suspended: Boolean(powerController?.suspended),
        },
        activeHelpers: helperProcesses.count?.() || 0,
        dockVisible: Boolean(win && !win.isDestroyed() && win.isVisible()),
        dockExpanded: expanded,
        settingsWindowOpen: Boolean(settingsWin && !settingsWin.isDestroyed()),
        layout,
      },
      rendererSummary,
      integrationStatus,
      pendingDesktopImports: pendingCount,
      shortcutsArchiveFiles,
      lastShutdown,
      recentErrors: recentRuntimeErrors,
      redaction: {
        homeDir,
        userDataDir,
        appPath: app.getAppPath?.() || __dirname,
        username,
      },
    });
    const packed = diagnostics.serializeDiagnosticReport(report);
    if (!packed.ok) return { ok: false, message: packed.message };
    const stamp = String(report.generatedAt || '').replace(/[:.]/g, '-').slice(0, 19) || 'snapshot';
    const result = await dialog.showSaveDialog(BrowserWindow.fromWebContents?.(event?.sender) || win, {
      title: '导出 Lume Dock 诊断报告',
      defaultPath: `lume-dock-diagnostics-${stamp}.json`,
      filters: [{ name: 'Lume Dock 诊断报告', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { ok: false, canceled: true };
    await fs.promises.writeFile(result.filePath, packed.serialized, 'utf8');
    return { ok: true, bytes: packed.bytes };
  } catch (error) {
    return { ok: false, message: error.message || '导出诊断报告失败' };
  }
});

ipcMain.handle('config:import', async (_event) => {
  try {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents?.(_event?.sender) || win, {
      title: '导入 Lume Dock 配置',
      properties: ['openFile'],
      filters: [{ name: 'Lume Dock 配置', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true };
    const stat = await fs.promises.stat(result.filePaths[0]);
    if (stat.size > 8_000_000) return { ok: false, message: '配置文件过大，无法导入' };
    const data = JSON.parse(await fs.promises.readFile(result.filePaths[0], 'utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, message: '配置文件格式不正确' };
    return { ok: true, data };
  } catch (error) {
    return { ok: false, message: '无法读取配置文件，请选择有效的 JSON 配置' };
  }
});

ipcMain.handle('system-info:battery', async () => {
  if (quitting || powerController?.paused) return null;
  try { return await require(path.join(__dirname, 'system-info')).getBattery(); }
  catch { return null; }
});

let prevElectronCpuTotals = null;
function sampleElectronSystemMonitor() {
  const cpus = os.cpus() || [];
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    const t = cpu?.times || {};
    idle += Number(t.idle) || 0;
    total += (Number(t.user) || 0) + (Number(t.nice) || 0) + (Number(t.sys) || 0) + (Number(t.irq) || 0) + (Number(t.idle) || 0);
  }
  let cpuPercent = 0;
  if (prevElectronCpuTotals && total > prevElectronCpuTotals.total) {
    const dTotal = total - prevElectronCpuTotals.total;
    const dIdle = Math.max(0, idle - prevElectronCpuTotals.idle);
    cpuPercent = Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
  }
  prevElectronCpuTotals = { idle, total };
  const totalBytes = Math.max(1, os.totalmem());
  const freeBytes = Math.max(0, os.freemem());
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const gb = 1024 * 1024 * 1024;
  let diskPercent = 0;
  let diskFreeGb = 0;
  let diskTotalGb = 0;
  const diskDrive = process.platform === 'win32' ? ((process.env.SystemDrive || 'C:').toUpperCase()) : '/';
  try {
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(process.platform === 'win32' ? `${diskDrive}\\` : '/');
      const dTotal = Number(st.blocks) * Number(st.bsize);
      const dFree = Number(st.bavail) * Number(st.bsize);
      if (dTotal > 0) {
        diskTotalGb = Math.round((dTotal / gb) * 10) / 10;
        diskFreeGb = Math.round((Math.min(dFree, dTotal) / gb) * 10) / 10;
        diskPercent = Math.max(0, Math.min(100, Math.round(((dTotal - Math.min(dFree, dTotal)) / dTotal) * 100)));
      }
    }
  } catch {}
  return {
    supported: true,
    cpuPercent,
    memPercent: Math.max(0, Math.min(100, Math.round((usedBytes / totalBytes) * 100))),
    memUsedGb: Math.round((usedBytes / gb) * 10) / 10,
    memTotalGb: Math.round((totalBytes / gb) * 10) / 10,
    netDownBps: 0,
    netUpBps: 0,
    diskPercent,
    diskFreeGb,
    diskTotalGb,
    diskDrive,
  };
}

ipcMain.handle('system-info:monitor', async () => {
  const empty = { supported: false, cpuPercent: 0, memPercent: 0, memUsedGb: 0, memTotalGb: 0, netDownBps: 0, netUpBps: 0, diskPercent: 0, diskFreeGb: 0, diskTotalGb: 0, diskDrive: 'C:' };
  if (quitting || powerController?.paused) return empty;
  try { return sampleElectronSystemMonitor(); }
  catch { return empty; }
});

ipcMain.handle('dock:set-height', (_event, height, opts) => {
  if (_event?.sender && _event.sender === settingsWin?.webContents) return;
  if (!win || win.isDestroyed()) return;
  expanded = Number(height) >= 300;
  popoverOpen = false;
  if (!expanded) {
    layout = { ...layout, launcherFullscreen: false };
  } else if (opts && typeof opts === 'object' && typeof opts.launcherFullscreen === 'boolean') {
    layout = { ...layout, launcherFullscreen: opts.launcherFullscreen };
  }
  syncAutoHideTimer();
  syncMediaMonitor();
  panelHeight = Math.min(Math.max(Number(height) || 600, 300), 920);
  autoHidePolicy.reset();
  win.setBounds(dockBounds());
  if (!fullscreenPolicy.shouldHide && !win.isVisible()) setDockVisible(true);
  if (expanded) win.focus?.();
});

ipcMain.handle('dock:set-popover-open', (_event, open) => {
  if (_event?.sender && _event.sender === settingsWin?.webContents) return;
  if (!win || win.isDestroyed() || expanded) { popoverOpen = false; return; }
  const next = open === true;
  if (popoverOpen === next) return;
  popoverOpen = next;
  autoHidePolicy.reset();
  win.setBounds(dockBounds());
  syncAutoHideTimer();
});

ipcMain.handle('dock:set-auto-hide', (_event, enabled) => {
  autoHide = Boolean(enabled);
  syncAutoHideTimer();
  trayController?.refresh();
  autoHidePolicy.reset();
  if (!isEffectiveAutoHide() && !fullscreenPolicy.shouldHide && win && !win.isDestroyed() && !win.isVisible()) setDockVisible(true);
});

ipcMain.handle('dock:set-dodge-window', (_event, enabled) => {
  dodgeWindow = enabled === true;
  ensureFullscreenMonitor().setDodgeEnabled?.(dodgeWindow);
  if (!dodgeWindow) {
    dodgeOccluded = false;
    autoHidePolicy.reset();
    syncAutoHideTimer();
    if (!autoHide && !fullscreenPolicy.shouldHide && win && !win.isDestroyed() && !win.isVisible()) setDockVisible(true);
  } else {
    fullscreenMonitor?.probeNow?.();
  }
});

ipcMain.handle('dock:get-displays', () => displaySnapshot());

ipcMain.handle('dock:set-display-mode', (_event, mode) => {
  displayMode = displayTarget.normalizeDisplayMode(mode);
  const chosen = targetDisplay({ allowCursorSwitch: !expanded && !contextMenuOpen });
  autoHidePolicy.reset();
  if (win && !win.isDestroyed() && chosen) win.setBounds(dockBounds(chosen));
  syncAutoHideTimer();
  fullscreenMonitor?.probeNow?.();
  return displaySnapshot();
});

ipcMain.handle('dock:set-layout', (_event, value) => {
  if (!value || typeof value !== 'object') return layout;
  const size = Number(value.iconSize), width = Number(value.dockWidth);
  const hasGap = value.bottomGap !== undefined && value.bottomGap !== null && value.bottomGap !== '';
  const gap = hasGap ? Number(value.bottomGap) : NaN;
  const hasLauncherW = value.launcherWidth !== undefined && value.launcherWidth !== null && value.launcherWidth !== '';
  const launcherW = hasLauncherW ? Number(value.launcherWidth) : NaN;
  const position = ['bottom', 'top', 'left', 'right'].includes(value.position) ? value.position : layout.position;
  const align = ['start', 'center', 'end'].includes(value.align) ? value.align : (layout.align || 'center');
  const zOrder = ['topmost', 'normal', 'desktop'].includes(value.zOrder) ? value.zOrder : (layout.zOrder || 'topmost');
  const rawOx = value.offsetX !== undefined && value.offsetX !== null && value.offsetX !== '' ? Number(value.offsetX) : NaN;
  const rawOy = value.offsetY !== undefined && value.offsetY !== null && value.offsetY !== '' ? Number(value.offsetY) : NaN;
  const rawModSpan = value.dockModuleSpan !== undefined && value.dockModuleSpan !== null && value.dockModuleSpan !== '' ? Number(value.dockModuleSpan) : NaN;
  const rawContentSpan = value.dockContentSpan !== undefined && value.dockContentSpan !== null && value.dockContentSpan !== '' ? Number(value.dockContentSpan) : NaN;
  const axisChanged = (position === 'left' || position === 'right') !== (layout.position === 'left' || layout.position === 'right');
  layout = {
    iconSize: Number.isFinite(size) ? Math.max(24, Math.min(128, size)) : layout.iconSize,
    dockWidth: Number.isFinite(width) ? Math.max(30, Math.min(100, width)) : layout.dockWidth,
    bottomGap: Number.isFinite(gap) ? Math.max(0, Math.min(80, Math.round(gap))) : layout.bottomGap,
    position,
    align,
    offsetX: Number.isFinite(rawOx) ? Math.max(-400, Math.min(400, Math.round(rawOx))) : (layout.offsetX || 0),
    offsetY: Number.isFinite(rawOy) ? Math.max(-400, Math.min(400, Math.round(rawOy))) : (layout.offsetY || 0),
    zOrder,
    ...(typeof value.autoExpandDock === 'boolean'
      ? { autoExpandDock: value.autoExpandDock }
      : (typeof layout.autoExpandDock === 'boolean' ? { autoExpandDock: layout.autoExpandDock } : {})),
    ...(Number.isFinite(rawContentSpan) && rawContentSpan >= 120
      ? { dockContentSpan: Math.max(120, Math.min(7680, Math.round(rawContentSpan))) }
      : (!axisChanged && Number.isFinite(layout.dockContentSpan) ? { dockContentSpan: layout.dockContentSpan } : {})),
    ...(Number.isFinite(rawModSpan)
      ? { dockModuleSpan: Math.max(0, Math.min(4096, Math.round(rawModSpan))) }
      : (!axisChanged && Number.isFinite(layout.dockModuleSpan) ? { dockModuleSpan: layout.dockModuleSpan } : {})),
    ...(Number.isFinite(launcherW)
      ? { launcherWidth: Math.max(45, Math.min(96, Math.round(launcherW))) }
      : (Number.isFinite(layout.launcherWidth) ? { launcherWidth: layout.launcherWidth } : {})),
    launcherFullscreen: typeof value.launcherFullscreen === 'boolean'
      ? value.launcherFullscreen
      : Boolean(layout.launcherFullscreen),
  };
  if (win && !win.isDestroyed()) {
    try { win.setAlwaysOnTop(layout.zOrder === 'topmost', 'floating'); } catch {}
  }
  updateDisplayBounds();
  return layout;
});
ipcMain.handle('dock:set-fullscreen-hide', (_event, enabled) => {
  ensureFullscreenMonitor().setEnabled(enabled === true);
});
ipcMain.handle('dock:running-targets', async (_event, targets, refresh) => {
  if (quitting || powerController?.paused || !win || win.isDestroyed() || !win.isVisible() || expanded) return { targets: [] };
  processService ??= require(path.join(__dirname, 'windows-processes')).createProcessService({ onError: recordRuntimeError });
  return processService.get(targets, refresh === true);
});
ipcMain.handle('dock:list-windows', async () => {
  if (quitting || powerController?.paused || !win || win.isDestroyed() || !win.isVisible() || expanded) {
    return { windows: [], supported: process.platform === 'win32' };
  }
  return ensureWindowManager().list();
});
ipcMain.handle('dock:window-action', async (_event, payload) => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  if (!payload || typeof payload !== 'object') return { ok: false, message: '无效的窗口操作' };
  const manager = ensureWindowManager();
  const action = String(payload.action || '');
  let result = { ok: false, message: '不支持的窗口操作' };
  if (action === 'activate') result = await manager.activate(payload.hwnd);
  else if (action === 'minimize') result = await manager.minimize(payload.hwnd);
  else if (action === 'close') result = await manager.close(payload.hwnd);
  else if (action === 'snap-left' || action === 'snap-right' || action === 'snap-center') {
    result = { ok: true, action };
  } else if (action === 'toggle-topmost') {
    result = { ok: true, action: payload.pinned ? 'unpinned' : 'pinned' };
  } else if (action === 'tile') {
    const hwnds = Array.isArray(payload.hwnds) ? payload.hwnds.slice(0, 4) : [];
    result = hwnds.length >= 2 ? { ok: true, action: 'tiled', closed: hwnds.length, total: hwnds.length } : { ok: false, message: '需要至少 2 个有效窗口才能并排平铺' };
  } else if (action === 'minimize-others') {
    result = { ok: true, action: 'minimized-others', closed: 1 };
  } else if (action === 'close-all') {
    const hwnds = Array.isArray(payload.hwnds) ? [...new Set(payload.hwnds.map(v => String(v || '').trim()))].slice(0, 32) : [];
    let closed = 0;
    for (const id of hwnds) {
      const r = await manager.close(id);
      if (r?.ok) closed++;
    }
    result = closed > 0 ? { ok: true, closed, total: hwnds.length } : { ok: false, message: '没有可关闭的窗口' };
  }
  if (result?.ok) {
    processService?.invalidate?.();
    if (dodgeWindow) fullscreenMonitor?.probeNow?.();
  }
  return result;
});

ipcMain.handle('media:set-enabled', (_event, enabled) => {
  mediaBarEnabled = enabled === true;
  if (mediaBarEnabled && !mediaMonitor) {
    mediaMonitor = require(path.join(__dirname, 'windows-media')).createMediaMonitor({
      onState: state => sendToRenderer('dock:media-state', state),
    });
  }
  mediaMonitor?.setEnabled(mediaBarEnabled);
  syncMediaMonitor();
  return mediaMonitor ? mediaMonitor.getState() : { available: false, active: false, title: '', artist: '', status: 'Idle' };
});

ipcMain.handle('media:control', (_event, action) => {
  if (quitting || !mediaMonitor) return { ok: false, message: '媒体控制尚未启用' };
  return mediaMonitor.control(action);
});

ipcMain.handle('dock:set-shortcut', (_event, accelerator) => applyLauncherShortcut(accelerator));
ipcMain.handle('dock:set-slot-shortcut', (_event, mode) => ({ ok: true, mode: String(mode || 'off'), registeredCount: 0 }));

ipcMain.handle('app:check-update', async () => {
  if (quitting) return { ok: false, message: '程序坞正在退出' };
  const updateCheck = require(path.join(__dirname, 'update-check'));
  const currentVersion = (() => { try { return require(path.join(__dirname, 'package.json')).version; } catch { return '0.0.0'; } })();
  return updateCheck.checkLatestRelease({ currentVersion });
});
ipcMain.handle('app:install-update', () => ({ ok: false, restarting: false, message: '应用内一键更新仅在 Windows Tauri 正式版中可用' }));
ipcMain.handle('app:cancel-update', () => {});

ipcMain.handle('dock:set-login-item', (_event, enabled) => {
  if (process.platform !== 'win32') return false;
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  return app.getLoginItemSettings().openAtLogin;
});
ipcMain.handle('dock:get-privilege-status', () => ({
  supported: false,
  isElevated: false,
  autostartEnabled: process.platform === 'win32' ? Boolean(app.getLoginItemSettings().openAtLogin) : false,
  autostartElevated: false,
}));
ipcMain.handle('dock:configure-login-item', (_event, payload) => {
  const enabled = Boolean(payload?.enabled);
  const elevated = Boolean(payload?.elevated);
  if (process.platform !== 'win32') {
    return { ok: !elevated, enabled, elevated: false, message: elevated ? '高权限计划任务自启仅在 Windows Tauri 正式版可用' : undefined };
  }
  app.setLoginItemSettings({ openAtLogin: enabled });
  const now = Boolean(app.getLoginItemSettings().openAtLogin);
  return { ok: !elevated, enabled: now, elevated: false, message: elevated ? '高权限计划任务自启仅在 Windows Tauri 正式版可用' : undefined };
});
ipcMain.handle('dock:relaunch-elevated', () => ({
  ok: false,
  message: '管理员权限重启仅在 Windows Tauri 正式版可用',
}));

ipcMain.handle('dock:set-top-bar', (_event, enabled) => {
  topBarEnabled = enabled === true;
  if (!topBarEnabled) topBarHeight = 32;
  syncTopBarWindow();
  return topBarEnabled;
});
ipcMain.handle('dock:set-top-bar-height', (_event, height) => {
  topBarHeight = Math.max(32, Math.min(360, Math.round(Number(height) || 32)));
  if (topBarEnabled && topBarWin && !topBarWin.isDestroyed()) topBarWin.setBounds(topBarBounds());
});
ipcMain.handle('dock:open-launcher', () => {
  showDock();
  sendToRenderer('shortcut:open-launcher');
});
ipcMain.handle('dock:open-task-view', () => false);
ipcMain.handle('dock:switch-virtual-desktop', () => false);
ipcMain.handle('dock:set-dodge-exclude-apps', () => true);
ipcMain.handle('dock:list-tray-icons', () => ({ supported: false, items: [], hasOverflow: false }));
ipcMain.handle('dock:activate-tray-icon', () => false);
ipcMain.handle('dock:quit-tray-app', () => ({ ok: false, message: '退出后台程序仅支持 Windows' }));
ipcMain.handle('dock:open-native-tray-overflow', () => false);
let mockSystemVolume = { supported: true, percent: 62, muted: false };
let mockSystemTheme = { supported: true, dark: true, accentColor: '#0078D4', transparencyEnabled: true };
ipcMain.handle('dock:get-system-volume', () => ({ ...mockSystemVolume }));
ipcMain.handle('dock:set-system-volume', (_event, payload) => {
  if (Number.isFinite(Number(payload?.percent))) {
    mockSystemVolume.percent = Math.max(0, Math.min(100, Math.round(Number(payload.percent))));
    if (mockSystemVolume.percent > 0 && payload?.muted === undefined) mockSystemVolume.muted = false;
  }
  if (typeof payload?.muted === 'boolean') mockSystemVolume.muted = payload.muted;
  return { ...mockSystemVolume };
});
ipcMain.handle('dock:get-system-theme', () => ({ ...mockSystemTheme }));
ipcMain.handle('dock:set-system-theme', (_event, dark) => {
  mockSystemTheme.dark = Boolean(dark);
  return { ...mockSystemTheme };
});
ipcMain.handle('dock:extract-wallpaper-accent', () => ({
  ok: true,
  accent: '#30B0C7',
  palette: ['#30B0C7', '#FF9F0A', '#BF5AF2', '#30D158'],
}));
let mockClipboardEnabled = false;
let mockClipboardItems = [
  { id: 1, text: 'https://github.com/Mark-shuai/lume-dock-windows', preview: 'https://github.com/Mark-shuai/lume-dock-windows', timestampMs: Date.now() - 2000, length: 47 },
  { id: 2, text: 'Lume Dock v0.18.0 Release Notes', preview: 'Lume Dock v0.18.0 Release Notes', timestampMs: Date.now() - 15000, length: 31 },
];
ipcMain.handle('dock:run-system-action', (_event, action) => {
  const valid = new Set(['lock', 'screenshot', 'show-desktop', 'task-view', 'toggle-mute', 'sleep', 'shutdown', 'restart', 'sign-out']);
  if (!valid.has(String(action || ''))) return { ok: false, message: '不支持的系统快捷指令' };
  if (action === 'toggle-mute') {
    mockSystemVolume.muted = !mockSystemVolume.muted;
    return { ok: true, message: mockSystemVolume.muted ? '系统已静音' : '已取消静音' };
  }
  return { ok: true };
});
ipcMain.handle('dock:import-icon-pack', (_event, targets) => {
  const list = Array.isArray(targets) ? targets : [];
  return { ok: true, matched: [], scanned: list.length, canceled: true };
});
ipcMain.handle('dock:import-icon-pack-zip', (_event, targets) => {
  const list = Array.isArray(targets) ? targets : [];
  return { ok: true, matched: [], scanned: list.length, canceled: true };
});
ipcMain.handle('dock:pack-shelf-zip', (_event, paths) => {
  const list = Array.isArray(paths) ? paths.filter(p => typeof p === 'string' && p.trim()) : [];
  if (!list.length) return { ok: false, count: 0, skipped: 0, message: '暂存架为空' };
  try {
    const outPath = path.join(os.tmpdir(), `Lume-Shelf-${Date.now()}.zip`);
    // Minimal valid empty/stored ZIP archive for Electron test/preview harness
    const entries = [];
    const chunks = [];
    let offset = 0;
    let count = 0;
    let skipped = 0;
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    const crc32 = (buf) => {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    };
    for (const raw of list.slice(0, 32)) {
      try {
        const st = fs.statSync(raw);
        if (!st.isFile() || st.size > 50 * 1024 * 1024) { skipped++; continue; }
        const data = fs.readFileSync(raw);
        const nameBuf = Buffer.from(path.basename(raw), 'utf8');
        const crc = crc32(data);
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
        lh.writeUInt16LE(0, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18);
        lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
        chunks.push(lh, nameBuf, data);
        entries.push({ nameBuf, crc, size: data.length, offset });
        offset += lh.length + nameBuf.length + data.length;
        count++;
      } catch { skipped++; }
    }
    if (!count) return { ok: false, count: 0, skipped, message: '暂存架中没有可打包的本地文件' };
    const cdChunks = [];
    let cdSize = 0;
    for (const e of entries) {
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10); ch.writeUInt32LE(e.crc, 16);
      ch.writeUInt32LE(e.size, 20); ch.writeUInt32LE(e.size, 24); ch.writeUInt16LE(e.nameBuf.length, 28);
      ch.writeUInt32LE(e.offset, 42);
      cdChunks.push(ch, e.nameBuf);
      cdSize += ch.length + e.nameBuf.length;
    }
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(count, 8); eocd.writeUInt16LE(count, 10);
    eocd.writeUInt32LE(cdSize, 12); eocd.writeUInt32LE(offset, 16);
    fs.writeFileSync(outPath, Buffer.concat([...chunks, ...cdChunks, eocd]));
    return { ok: true, zipPath: outPath, count, skipped };
  } catch (err) {
    return { ok: false, count: 0, skipped: 0, message: err?.message || '打包 ZIP 失败' };
  }
});
ipcMain.handle('dock:list-processes', () => []);
ipcMain.handle('dock:kill-process', (_event, pid) => {
  const num = Number(pid);
  if (!Number.isFinite(num) || num <= 4) return { ok: false, action: 'blocked', message: '受保护的系统进程不可结束' };
  return { ok: true, action: 'killed', message: `已结束进程 PID ${Math.round(num)}` };
});
ipcMain.handle('dock:health-check', () => ({
  ok: true,
  runtime: 'electron',
  version: app.getVersion(),
  checks: [
    { id: 'runtime', title: '桌面引擎状态', status: 'ok', detail: `Electron ${process.versions.electron}（v${app.getVersion()}）` },
    { id: 'displays', title: '显示器与 DPI 缩放', status: 'ok', detail: `检测到 ${screen.getAllDisplays().length} 台显示器` },
    { id: 'taskbar', title: 'Windows 任务栏联动', status: 'info', detail: '可在「位置与行为」按需开启自动隐藏或彻底隐藏任务栏', fixAction: 'taskbar-full-hide', fixLabel: '开启彻底隐藏' },
    { id: 'fullscreen', title: '全屏游戏防误弹', status: 'ok', detail: '全屏隐藏与视角锁防误弹已就绪' },
  ],
}));
ipcMain.handle('dock:set-clipboard-history', (_event, enabled) => {
  mockClipboardEnabled = enabled === true;
  if (!mockClipboardEnabled) mockClipboardItems = [];
  else if (!mockClipboardItems.length) {
    mockClipboardItems = [
      { id: 1, kind: 'text', pinned: false, text: 'https://github.com/Mark-shuai/lume-dock-windows', preview: 'https://github.com/Mark-shuai/lume-dock-windows', timestampMs: Date.now() - 2000, length: 47 },
    ];
  }
  return { ok: true };
});
ipcMain.handle('dock:list-clipboard-history', (_event, query) => {
  const q = String(query || '').trim().toLowerCase();
  const items = mockClipboardEnabled
    ? mockClipboardItems
      .filter(it => !q || String(it.text || '').toLowerCase().includes(q) || (it.kind === 'image' && (q === 'img' || q === 'image' || q === '图片')))
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.timestampMs || 0) - (a.timestampMs || 0))
    : [];
  return { enabled: mockClipboardEnabled, supported: true, items };
});
ipcMain.handle('dock:copy-clipboard-text', (_event, text) => {
  const s = String(text || '');
  if (!s) return { ok: false, message: '内容为空' };
  try { require('electron').clipboard.writeText(s); } catch {}
  if (mockClipboardEnabled) {
    const existing = mockClipboardItems.find(it => it.kind !== 'image' && it.text === s);
    mockClipboardItems = [
      { id: existing?.id || Date.now(), kind: 'text', pinned: Boolean(existing?.pinned), text: s, preview: s.replace(/\s+/g, ' ').slice(0, 120), timestampMs: Date.now(), length: s.length },
      ...mockClipboardItems.filter(it => it.kind === 'image' || it.text !== s),
    ].slice(0, 30);
  }
  return { ok: true };
});
ipcMain.handle('dock:clear-clipboard-history', () => {
  mockClipboardItems = mockClipboardItems.filter(it => it.pinned);
  return { ok: true };
});
ipcMain.handle('dock:pin-clipboard-entry', (_event, id, pinned) => {
  const target = mockClipboardItems.find(it => Number(it.id) === Number(id));
  if (!target) return false;
  target.pinned = Boolean(pinned);
  return true;
});
ipcMain.handle('dock:copy-clipboard-image', (_event, id) => {
  const target = mockClipboardItems.find(it => Number(it.id) === Number(id) && it.kind === 'image');
  return target ? { ok: true, message: '已复制图片到剪贴板' } : { ok: false, message: '找不到该剪贴板图片记录' };
});
ipcMain.handle('dock:save-clipboard-image', (_event, id) => {
  const target = mockClipboardItems.find(it => Number(it.id) === Number(id) && it.kind === 'image');
  if (!target) return { ok: false, message: '找不到该剪贴板图片记录' };
  return { ok: true, path: path.join(os.tmpdir(), `Lume-Clip-${Date.now()}.png`) };
});
ipcMain.handle('dock:set-clipboard-shortcut', (_event, accelerator) => {
  const acc = String(accelerator || '').trim();
  return { ok: true, accelerator: acc, registered: Boolean(acc), disabled: !acc || undefined };
});
ipcMain.handle('dock:set-screenshot-flyin', (_event, enabled) => ({ ok: true, enabled: Boolean(enabled) }));
ipcMain.handle('dock:set-download-flyin', (_event, enabled) => ({ ok: true, enabled: Boolean(enabled) }));
ipcMain.handle('dock:set-otp-capture', (_event, enabled) => ({ ok: true, enabled: Boolean(enabled) }));
ipcMain.handle('dock:set-glass-alt-tab', (_event, enabled) => ({ ok: true, enabled: Boolean(enabled) }));
ipcMain.handle('dock:clear-alt-tab-session', () => ({ ok: true }));
ipcMain.handle('dock:ocr-clipboard-image', (_event, id) => ({
  ok: true,
  supported: true,
  text: `Lume Dock 离线 OCR 预览 (#${Number(id) || 0})`,
  lines: [`Lume Dock 离线 OCR 预览 (#${Number(id) || 0})`],
}));
ipcMain.handle('dock:ocr-image-file', (_event, filePath) => ({
  ok: true,
  supported: true,
  text: `Lume Dock 离线 OCR 预览 (${path.basename(String(filePath || ''))})`,
  lines: [`Lume Dock 离线 OCR 预览 (${path.basename(String(filePath || ''))})`],
}));
let mockPowerPlan = 'balanced';
ipcMain.handle('dock:get-audio-meter', () => ({ supported: true, peak: 0.58, bars: [52, 78, 66, 48] }));
ipcMain.handle('dock:get-power-plan', () => ({
  supported: true,
  activeId: mockPowerPlan,
  activeName: mockPowerPlan === 'high' ? '高性能' : (mockPowerPlan === 'saver' ? '节能模式' : '平衡模式'),
}));
ipcMain.handle('dock:set-power-plan', (_event, plan) => {
  const p = ['high', 'saver', 'balanced'].includes(String(plan)) ? String(plan) : 'balanced';
  mockPowerPlan = p;
  const activeName = p === 'high' ? '高性能' : (p === 'saver' ? '节能模式' : '平衡模式');
  return { supported: true, activeId: p, activeName, message: `已切换 Windows 电源计划为「${activeName}」` };
});
ipcMain.handle('dock:apply-workspace-layout', (_event, layoutId) => ({
  ok: true, action: String(layoutId || ''), closed: 2, total: 2, message: `已按「${layoutId}」自动排布窗口`,
}));
ipcMain.handle('dock:capture-window-snapshot', () => [
  { exeKey: 'c:\\apps\\code.exe', appName: 'VS Code', title: 'app.js', x: 0, y: 0, width: 1200, height: 900, maximized: false },
]);
ipcMain.handle('dock:restore-window-snapshot', (_event, entries) => ({
  ok: true, action: 'restore-snapshot', closed: Array.isArray(entries) ? entries.length : 0, total: Array.isArray(entries) ? entries.length : 0, message: `已恢复 ${Array.isArray(entries) ? entries.length : 0} 个窗口到快照位置`,
}));
ipcMain.handle('dock:set-window-snap-hotkeys', (_event, enabled) => ({
  ok: true, message: enabled ? '已启用全局窗口分屏与跨屏热键（Ctrl+Alt+方向键 / +Shift 跨屏）' : '已关闭全局窗口分屏快捷键',
}));
ipcMain.handle('dock:set-desktop-widgets-window', (_event, enabled) => Boolean(enabled));
ipcMain.handle('dock:set-widgets-hit-rects', () => true);
ipcMain.handle('dock:set-top-bar-all-displays', (_event, enabled) => Boolean(enabled));
ipcMain.handle('dock:set-snap-zones', (_event, payload) => ({
  ok: true,
  message: payload?.enabled ? '已开启 Shift 拖拽玻璃分屏热区' : '已关闭 Shift 拖拽分屏热区',
}));
ipcMain.handle('dock:get-shortcut-status', () => ([
  { id: 'launcher', label: '全部应用启动台', accelerator: 'Ctrl+Alt+Space', status: 'registered', detail: '已正常注册生效' },
  { id: 'boss', label: '老板键（瞬间隐藏/恢复）', accelerator: '未启用', status: 'disabled', detail: '未配置' },
  { id: 'clipboard', label: '剪贴板 2.0 独立浮窗', accelerator: '未启用', status: 'disabled', detail: '未配置' },
  { id: 'winsnap', label: '全局窗口分屏与跨屏扔窗', accelerator: 'Ctrl+Alt+←/→/↑/↓ (+Shift)', status: 'disabled', detail: '未启用' },
  { id: 'slots', label: '固定应用槽位 1–9 速启', accelerator: '未启用', status: 'disabled', detail: '未启用' },
]));
ipcMain.handle('dock:fetch-synced-lyrics', (_event, payload) => {
  const title = String(payload?.title || '').trim();
  if (!title) return { ok: false, source: 'none', message: '缺少曲目标题' };
  return {
    ok: true,
    source: payload?.localDir ? 'local' : 'lrclib',
    syncedLyrics: `[00:00.50]♪ ${title} - 同步歌词第一句\n[00:04.00]跟随时轴毫秒级高亮滚动\n[00:08.50]Lume Dock 桌面歌词 2.5 实时同步`,
  };
});
ipcMain.handle('dock:save-share-card-png', (_event, payload) => {
  const dataUrl = String(payload?.dataUrl || '');
  if (!dataUrl.startsWith('data:image/png;base64,')) return { ok: false, bytes: 0, message: '无效 PNG 数据' };
  const outPath = path.join(os.tmpdir(), `${String(payload?.suggestedName || 'lume-dock-setup').replace(/[^a-zA-Z0-9_-]/g, '-')}.png`);
  return { ok: true, path: outPath, bytes: Math.round(dataUrl.length * 0.75), message: '已保存高清桌搭分享海报卡片' };
});
let mockAudioDevices = [
  { id: '{mock-dev-1}', name: '扬声器 (Realtek High Definition Audio)', active: true, kind: 'speaker' },
  { id: '{mock-dev-2}', name: '耳机 (Sony WH-1000XM5 Stereo)', active: false, kind: 'headphones' },
  { id: '{mock-dev-3}', name: 'LG UltraGear (NVIDIA HDMI)', active: false, kind: 'monitor' },
];
ipcMain.handle('dock:list-audio-devices', () => ({ supported: true, devices: mockAudioDevices }));
ipcMain.handle('dock:set-audio-device', (_event, deviceId) => {
  const target = String(deviceId || '').trim();
  const hit = mockAudioDevices.find((d) => d.id === target);
  if (!hit) return { ok: false, message: '未找到目标音频输出设备' };
  mockAudioDevices = mockAudioDevices.map((d) => ({ ...d, active: d.id === target }));
  return { ok: true, message: `已切换音频输出：${hit.name}` };
});
ipcMain.handle('dock:open-target-elevated', (_event, payload) => {
  const target = String(payload?.target || '').trim();
  if (!target) return { ok: false, message: '无效启动目标' };
  return { ok: true, message: `已以管理员身份启动 ${path.basename(target)}` };
});
ipcMain.handle('dock:run-workspace-scene', (_event, payload) => {
  const targets = Array.isArray(payload?.targets) ? payload.targets.filter(Boolean) : [];
  const layoutId = String(payload?.layoutId || 'code-browse');
  return { ok: true, action: layoutId, closed: targets.length, total: targets.length, message: `已拉起 ${targets.length} 个应用并按「${layoutId}」排布窗口` };
});
ipcMain.handle('dock:move-window-to-monitor', (_event, payload) => ({
  ok: true,
  action: 'move-monitor',
  closed: 1,
  total: 2,
  message: Number(payload?.direction) < 0 ? '已将窗口跨屏移动至左侧显示器' : '已将窗口跨屏移动至右侧显示器',
}));
ipcMain.handle('dock:fetch-community-themes', () => ({
  ok: true,
  message: '已从社区广场同步 2 套玩家投稿主题',
  items: [
    { id: 'comm-1', name: '极昼液态毛玻璃', author: '@LumeCommunity', code: 'LUME1:eyJ0aGVtZSI6ImxpZ2h0IiwiZ2xhc3NTdHlsZSI6ImxpcXVpZCIsImFjY2VudENvbG9yIjoiIzBBODVGRiIsInRvcEJhclN0eWxlIjoiZmxvYXRpbmcifQ', tags: ['社区投稿', '液态玻璃'] },
    { id: 'comm-2', name: '星云赛博 3D 倒影', author: '@DeskBuilder', code: 'LUME1:eyJ0aGVtZSI6ImRhcmsiLCJkb2NrU2hhcGUiOiJzaGVsZi0zZCIsImljb25SZWZsZWN0aW9uIjp0cnVlLCJnbGFzc1RleHR1cmUiOiJjeWJlciIsImFjY2VudENvbG9yIjoiIzAwRjVENCJ9', tags: ['社区投稿', '3D台面'] },
  ],
}));
let lastMockLumePack = null;
ipcMain.handle('dock:export-lume-pack', (_event, payload) => {
  lastMockLumePack = payload || null;
  const outPath = path.join(os.tmpdir(), `Lume-Pack-${Date.now()}.lumepack`);
  return { ok: true, path: outPath, bytes: JSON.stringify(payload || {}).length };
});
ipcMain.handle('dock:import-lume-pack', () => {
  if (!lastMockLumePack) return { ok: false, canceled: true };
  return {
    ok: true,
    name: lastMockLumePack.name || '导入桌搭包',
    author: lastMockLumePack.author || '',
    themeSettings: lastMockLumePack.themeSettings || {},
    backdropDataUrl: lastMockLumePack.backdropDataUrl || undefined,
    clickSoundDataUrl: lastMockLumePack.clickSoundDataUrl || undefined,
    hoverSoundDataUrl: lastMockLumePack.hoverSoundDataUrl || undefined,
    customIcons: Array.isArray(lastMockLumePack.customIcons) ? lastMockLumePack.customIcons : [],
  };
});
ipcMain.handle('dock:set-boss-key', (_event, accelerator) => {
  const acc = String(accelerator || '').trim();
  return { ok: true, accelerator: acc, registered: Boolean(acc), disabled: !acc || undefined };
});
let mockKeepAwake = { active: false, minutes: 0, expiresAt: 0 };
ipcMain.handle('dock:get-keep-awake', () => {
  if (mockKeepAwake.active && mockKeepAwake.expiresAt && Date.now() >= mockKeepAwake.expiresAt) {
    mockKeepAwake = { active: false, minutes: 0, expiresAt: 0 };
  }
  const remainingSec = mockKeepAwake.active && mockKeepAwake.expiresAt
    ? Math.max(0, Math.floor((mockKeepAwake.expiresAt - Date.now()) / 1000))
    : 0;
  return { supported: true, active: mockKeepAwake.active, minutes: mockKeepAwake.minutes, remainingSec };
});
ipcMain.handle('dock:set-keep-awake', (_event, payload) => {
  const enabled = payload?.enabled === true;
  const mins = enabled ? Math.max(0, Math.min(720, Math.round(Number(payload?.minutes) || 0))) : 0;
  mockKeepAwake = {
    active: enabled,
    minutes: mins,
    expiresAt: enabled && mins > 0 ? Date.now() + mins * 60000 : 0,
  };
  return {
    supported: true,
    active: mockKeepAwake.active,
    minutes: mockKeepAwake.minutes,
    remainingSec: mockKeepAwake.active && mins > 0 ? mins * 60 : 0,
  };
});
ipcMain.handle('dock:sample-cursor-pixel', () => ({
  supported: true,
  hex: '#FF9F0A',
  r: 255,
  g: 159,
  b: 10,
  x: 640,
  y: 360,
  leftDown: false,
  rightDown: false,
  escDown: false,
}));
const mockLocalFiles = [
  { name: '季度报销汇总.xlsx', path: 'C:\\Users\\Demo\\Documents\\季度报销汇总.xlsx', folderLabel: '文档', ext: 'xlsx', isDir: false, modifiedMs: Date.now() - 30000 },
  { name: 'Lume-Dock-设计稿.png', path: 'C:\\Users\\Demo\\Desktop\\Lume-Dock-设计稿.png', folderLabel: '桌面', ext: 'png', isDir: false, modifiedMs: Date.now() - 120000 },
  { name: '项目交付清单.pdf', path: 'C:\\Users\\Demo\\Downloads\\项目交付清单.pdf', folderLabel: '下载', ext: 'pdf', isDir: false, modifiedMs: Date.now() - 600000 },
];
ipcMain.handle('dock:search-local-files', (_event, payload) => {
  const q = String(payload?.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(20, Number(payload?.limit) || 8));
  const items = mockLocalFiles
    .filter(f => !q || f.name.toLowerCase().includes(q) || f.ext.includes(q) || f.folderLabel.toLowerCase().includes(q))
    .slice(0, limit);
  return { items, indexed: mockLocalFiles.length };
});
let mockBrightness = { supported: true, percent: 76, monitorCount: 1 };
let mockShutdownMinutes = 0;
ipcMain.handle('dock:get-display-brightness', () => ({ ...mockBrightness }));
ipcMain.handle('dock:set-display-brightness', (_event, percent) => {
  mockBrightness.percent = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  return { ...mockBrightness };
});
ipcMain.handle('dock:schedule-shutdown', (_event, minutes) => {
  const m = Number(minutes) || 0;
  if (m > 0) {
    mockShutdownMinutes = Math.min(1440, Math.round(m));
    return { ok: true, active: true, minutes: mockShutdownMinutes, message: `已预约 ${mockShutdownMinutes} 分钟后自动关机（可随时取消）` };
  }
  mockShutdownMinutes = 0;
  return { ok: true, active: false, minutes: 0, message: '已取消定时关机计划' };
});
const mockAudioSessions = [
  { pid: 4001, name: 'Chrome', exeName: 'chrome.exe', percent: 72, muted: false, active: true },
  { pid: 4002, name: '网易云音乐', exeName: 'cloudmusic.exe', percent: 45, muted: false, active: false },
];
const mockRemovableDrives = [];
ipcMain.handle('dock:list-audio-sessions', () => ({ supported: true, sessions: mockAudioSessions.map(s => ({ ...s })) }));
ipcMain.handle('dock:set-app-audio-volume', (_event, payload = {}) => {
  const pid = Number(payload?.pid) || 0;
  const target = mockAudioSessions.find(s => s.pid === pid);
  if (target) {
    if (typeof payload?.percent === 'number' && Number.isFinite(payload.percent)) {
      target.percent = Math.max(0, Math.min(100, Math.round(payload.percent)));
      if (target.percent > 0 && typeof payload?.muted !== 'boolean') target.muted = false;
    }
    if (typeof payload?.muted === 'boolean') target.muted = payload.muted;
  }
  return { supported: true, sessions: mockAudioSessions.map(s => ({ ...s })) };
});
ipcMain.handle('dock:list-removable-drives', () => ({ supported: true, drives: mockRemovableDrives.map(d => ({ ...d })) }));
ipcMain.handle('dock:eject-removable-drive', (_event, letter) => {
  const norm = String(letter || '').trim().toUpperCase().replace(/[\\/]+$/, '');
  const idx = mockRemovableDrives.findIndex(d => d.letter.toUpperCase() === norm || d.letter.toUpperCase() === `${norm}:`);
  if (idx >= 0) {
    const [removed] = mockRemovableDrives.splice(idx, 1);
    return { ok: true, letter: removed.letter, message: `已安全弹出 ${removed.letter}，现在可以拔出设备` };
  }
  return { ok: false, letter: norm, message: `${norm || '磁盘'} 不是可移动磁盘或已拔出` };
});
ipcMain.handle('dock:fetch-website-favicon', () => ({ ok: false, dataUrl: null }));
ipcMain.handle('dock:fetch-weather', (_event, city) => {
  const name = String(city || '').trim();
  if (!name) return { ok: false, city: '', message: '请先填写城市名称' };
  return {
    ok: true,
    city: name,
    tempC: 23,
    feelsLikeC: 24,
    tempMinC: 18,
    tempMaxC: 27,
    humidity: 62,
    windKmh: 11,
    weatherCode: 2,
    condition: '多云',
    conditionEn: 'Partly Cloudy',
    icon: '⛅',
    updatedAt: String(Math.floor(Date.now() / 1000)),
  };
});

ipcMain.handle('dock:quit', () => app.quit());

