const { app, BrowserWindow, ipcMain, screen } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
const { safeCaptureToFile } = require('./safe-capture.cjs');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-settings-')));
require('../main');
let stage = 'startup';
setTimeout(() => { console.error('Settings test watchdog', stage, BrowserWindow.getAllWindows().map(win => ({ url: win.webContents.getURL(), loading: win.webContents.isLoading() }))); app.exit(1); }, 60000).unref();
let scans = 0, batteries = 0, pendingReads = 0, diagnosticPayloads = [], openedTargets = [], shortcutCalls = [], mediaControls = [];
for (const key of ['scan-desktop', 'system-info:battery', 'desktop-integration:pending', 'get-icon', 'list-apps', 'diagnostics:export', 'open-target', 'dock:set-shortcut', 'app:check-update', 'media:set-enabled', 'media:control', 'dock:list-windows']) ipcMain.removeHandler(key);
ipcMain.handle('list-apps', () => ({ items: [] }));
ipcMain.handle('dock:list-windows', () => ({ windows: [{ hwnd: '9001', title: 'Lume Notes', appName: 'Notepad', exe: 'C:\\Windows\\notepad.exe', active: true, minimized: false }] }));
ipcMain.handle('scan-desktop', () => { scans++; return { items: [] }; });
ipcMain.handle('system-info:battery', () => { batteries++; return { level: 80 }; });
ipcMain.handle('desktop-integration:pending', () => { pendingReads++; return { items: [] }; });
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', (_event, target) => { openedTargets.push(target); return { ok: true }; });
ipcMain.handle('dock:set-shortcut', (_event, acc) => { shortcutCalls.push(acc); return { ok: true, accelerator: acc, registered: Boolean(acc) }; });
const installUpdateCalls = [];
ipcMain.removeHandler('app:install-update');
ipcMain.handle('app:check-update', () => ({ ok: true, currentVersion: '0.12.17', latestVersion: '0.13.0', hasUpdate: true, releaseUrl: 'https://github.com/Mark-shuai/lume-dock-windows/releases/tag/v0.13.0' }));
ipcMain.handle('app:install-update', (_event, info) => {
  installUpdateCalls.push(info);
  return { ok: true, restarting: true, message: '校验通过，正在重启更新…' };
});
ipcMain.handle('media:set-enabled', () => ({ available: true, active: false, title: '', artist: '', status: 'Idle' }));
ipcMain.handle('media:control', (_event, action) => { mediaControls.push(action); return { ok: true }; });
ipcMain.handle('diagnostics:export', (_event, summary) => { diagnosticPayloads.push(summary); return { ok: true, bytes: 1024 }; });
let shelfZipCalls = [];
for (const key of ['dock:import-icon-pack-zip', 'dock:pack-shelf-zip', 'dock:health-check']) ipcMain.removeHandler(key);
const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
ipcMain.handle('dock:import-icon-pack-zip', (_event, targets) => {
  const first = Array.isArray(targets) && targets[0];
  return first
    ? { ok: true, scanned: 5, matched: [{ id: first.id, iconDataUrl: tinyPngDataUrl }] }
    : { ok: true, scanned: 0, matched: [] };
});
ipcMain.handle('dock:pack-shelf-zip', (_event, paths) => {
  shelfZipCalls.push(paths);
  return { ok: true, zipPath: 'C:\\Users\\Demo\\Desktop\\Lume-Shelf-test.zip', fileCount: Array.isArray(paths) ? paths.length : 0 };
});
ipcMain.handle('dock:health-check', () => ({
  ok: true,
  checks: [
    { id: 'engine', status: 'ok', title: '测试引擎正常', detail: 'Mock Electron 引擎运行正常' },
    { id: 'taskbar', status: 'warn', title: '系统任务栏未隐藏', detail: '建议开启任务栏联动隐藏', fixAction: 'taskbar-full-hide', fixLabel: '一键彻底隐藏' },
  ],
}));
let wsLayoutCalls = [], wsSnapshotRestores = [], winSnapHotkeyCalls = [], clipShortcutCalls = [];
let desktopWidgetsWinCalls = [], topBarAllDisplaysCalls = [], snapZonesCalls = [], shareCardSaveCalls = [];
let audioDeviceSwitchCalls = [], workspaceSceneCalls = [];
let mockAudioDevices = [
  { id: 'spk-1', name: 'Realtek 桌面音箱', kind: 'speakers', isDefault: true },
  { id: 'hp-2', name: 'AirPods Max 耳机', kind: 'headphones', isDefault: false },
];
let mockClipEntries = [
  { id: 101, kind: 'text', pinned: false, text: 'https://github.com/Mark-shuai/lume-dock-windows', preview: 'https://github.com/Mark-shuai/lume-dock-windows', timestampMs: Date.now() - 2000, length: 47 },
  { id: 102, kind: 'image', pinned: false, text: '', preview: '图片 1920×1080', imageDataUrl: tinyPngDataUrl, width: 1920, height: 1080, timestampMs: Date.now() - 1000, length: 0 },
];
let mockPackStore = null;
for (const key of [
  'system-info:monitor',
  'dock:apply-workspace-layout', 'dock:capture-window-snapshot', 'dock:restore-window-snapshot',
  'dock:set-window-snap-hotkeys', 'dock:set-clipboard-shortcut', 'dock:list-clipboard-history',
  'dock:pin-clipboard-entry', 'dock:clear-clipboard-history', 'dock:export-lume-pack', 'dock:import-lume-pack',
  'dock:set-desktop-widgets-window', 'dock:set-top-bar-all-displays', 'dock:set-snap-zones', 'dock:fetch-community-themes',
  'dock:get-shortcut-status', 'dock:fetch-synced-lyrics', 'dock:save-share-card-png',
  'dock:list-audio-devices', 'dock:set-audio-device', 'dock:run-workspace-scene',
]) ipcMain.removeHandler(key);
ipcMain.handle('dock:list-audio-devices', () => ({ supported: true, devices: mockAudioDevices }));
ipcMain.handle('dock:set-audio-device', (_e, id) => {
  audioDeviceSwitchCalls.push(id);
  mockAudioDevices = mockAudioDevices.map(d => ({ ...d, isDefault: d.id === id }));
  return { ok: true, supported: true, devices: mockAudioDevices, message: '已切换默认音频输出设备' };
});
ipcMain.handle('dock:run-workspace-scene', (_e, payload) => {
  workspaceSceneCalls.push(payload);
  return { ok: true, message: '已启动工作区场景并排版' };
});
ipcMain.handle('system-info:monitor', () => ({ supported: true, cpuPercent: 27, memPercent: 58, gpuPercent: 14, memUsedGb: 9.3, memTotalGb: 16, netDownBps: 1024, netUpBps: 512 }));
ipcMain.handle('dock:apply-workspace-layout', (_e, id) => { wsLayoutCalls.push(id); return { ok: true, action: id, closed: 2, total: 2, message: `已排版 ${id}` }; });
ipcMain.handle('dock:capture-window-snapshot', () => [{ exeKey: 'c:\\apps\\code.exe', appName: 'VS Code', title: 'app.js', x: 10, y: 20, width: 1100, height: 800, maximized: false }]);
ipcMain.handle('dock:restore-window-snapshot', (_e, entries) => { wsSnapshotRestores.push(entries); return { ok: true, action: 'restore-snapshot', closed: entries.length, total: entries.length, message: '已恢复快照' }; });
ipcMain.handle('dock:set-window-snap-hotkeys', (_e, enabled) => { winSnapHotkeyCalls.push(Boolean(enabled)); return { ok: true, message: enabled ? '已开启分屏热键' : '已关闭分屏热键' }; });
ipcMain.handle('dock:set-clipboard-shortcut', (_e, acc) => { clipShortcutCalls.push(acc); return { ok: true, accelerator: acc, registered: Boolean(acc) }; });
ipcMain.handle('dock:list-clipboard-history', () => [...mockClipEntries].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.timestampMs - a.timestampMs));
ipcMain.handle('dock:pin-clipboard-entry', (_e, id, pinned) => { const it = mockClipEntries.find(x => x.id === Number(id)); if (it) it.pinned = Boolean(pinned); return Boolean(it); });
ipcMain.handle('dock:clear-clipboard-history', () => { mockClipEntries = mockClipEntries.filter(x => x.pinned); return { ok: true }; });
ipcMain.handle('dock:export-lume-pack', (_e, payload) => { mockPackStore = payload; return { ok: true, path: 'C:\\Users\\Demo\\Desktop\\test.lumepack', bytes: 2048 }; });
ipcMain.handle('dock:import-lume-pack', () => mockPackStore ? { ok: true, ...mockPackStore } : { ok: false, canceled: true });
ipcMain.handle('dock:set-desktop-widgets-window', (_e, enabled) => { desktopWidgetsWinCalls.push(Boolean(enabled)); return { ok: true }; });
ipcMain.handle('dock:set-top-bar-all-displays', (_e, enabled) => { topBarAllDisplaysCalls.push(Boolean(enabled)); return { ok: true }; });
ipcMain.handle('dock:set-snap-zones', (_e, payload) => { snapZonesCalls.push({ enabled: Boolean(payload?.enabled), layout: payload?.layout, ratio: Number(payload?.ratio) || 65 }); return { ok: true }; });
ipcMain.handle('dock:get-shortcut-status', () => ([
  { id: 'launcher', label: '全部应用启动台', accelerator: 'Alt+Space', status: 'registered', detail: '已注册' },
  { id: 'boss', label: '老板键（瞬间隐藏/恢复）', accelerator: 'Ctrl+Alt+H', status: 'conflict', detail: '被其他软件占用' },
  { id: 'clipboard', label: '剪贴板 2.0 独立浮窗', accelerator: '未启用', status: 'disabled', detail: '' },
  { id: 'winsnap', label: '全局窗口分屏与跨屏扔窗', accelerator: 'Ctrl+Alt+←/→/↑/↓', status: 'registered', detail: '' },
  { id: 'slots', label: '固定应用槽位 1–9 速启', accelerator: '未启用', status: 'disabled', detail: '' },
]));
ipcMain.handle('dock:fetch-synced-lyrics', (_e, payload) => ({
  ok: true,
  source: 'lrclib',
  syncedLyrics: '[00:00.50]第一句铺垫歌词\n[00:03.00]第二句高潮实时歌词\n[00:09.00]第三句尾声歌词',
  plainLyrics: '',
  title: payload?.title || '',
}));
ipcMain.handle('dock:save-share-card-png', (_e, payload) => {
  shareCardSaveCalls.push({ name: payload?.suggestedName, len: String(payload?.dataUrl || '').length });
  return { ok: true, path: 'C:\\Users\\Demo\\Desktop\\lume-poster.png', bytes: 40960, message: '已保存高清桌搭分享海报卡片' };
});
ipcMain.handle('dock:fetch-community-themes', () => {
  const { encodeThemeCode } = require('../renderer/theme-share.js');
  return {
    ok: true,
    items: [{
      id: 'gh-9001',
      name: '深空液态琉璃',
      author: '@community_dev',
      code: encodeThemeCode({ theme: 'dark', glassStyle: 'liquid', accentColor: '#38BDF8', dockShape: 'pill', iconReflection: true }),
      tags: ['社区投稿', '液态玻璃'],
    }],
  };
});
const privilegeConfigureCalls = [];
const relaunchElevatedCalls = [];
let mockPrivilegeState = { supported: true, isElevated: false, autostartEnabled: false, autostartElevated: false };
let mockCancelNextAutostartUac = false;
for (const key of ['dock:get-privilege-status', 'dock:configure-login-item', 'dock:relaunch-elevated']) {
  ipcMain.removeHandler(key);
}
ipcMain.handle('dock:get-privilege-status', () => ({ ...mockPrivilegeState }));
ipcMain.handle('dock:configure-login-item', (_e, payload) => {
  privilegeConfigureCalls.push({ ...payload });
  if (payload?.interactive && mockCancelNextAutostartUac) {
    mockCancelNextAutostartUac = false;
    return { ok: false, enabled: mockPrivilegeState.autostartEnabled, elevated: mockPrivilegeState.autostartElevated, canceled: true, message: '已取消 UAC 授权，未更改开机自启设置' };
  }
  if (payload?.interactive) {
    mockPrivilegeState.autostartEnabled = Boolean(payload?.enabled);
    mockPrivilegeState.autostartElevated = Boolean(payload?.enabled && payload?.elevated);
  }
  return { ok: true, enabled: mockPrivilegeState.autostartEnabled, elevated: mockPrivilegeState.autostartElevated, message: mockPrivilegeState.autostartElevated ? '已开启管理员权限静默开机自启（开机不弹 UAC）' : '已更新开机自启' };
});
ipcMain.handle('dock:relaunch-elevated', (_e, payload) => {
  relaunchElevatedCalls.push({ ...payload });
  return { ok: true, message: '正在以管理员权限重启 Lume Dock…' };
});
const pause = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const near = (actual, expected, tol = 2, label = '') => assert.ok(Math.abs(actual - expected) <= tol, `${label ? label + ': ' : ''}expected ${actual} within ±${tol} of ${expected}`);
const boundsNear = (actual, expected, tol = 2, label = '') => {
  for (const key of ['x', 'y', 'width', 'height']) near(actual[key], expected[key], tol, `${label}.${key}`);
};
async function until(check, name) { for (let i = 0; i < 150; i++) { if (await check()) return; await pause(); } throw new Error('Timed out: ' + name); }
const run = (win, source) => win.webContents.executeJavaScript(source);
async function ready(win) {
  if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
  await run(win, 'window.dockReady');
}
app.whenReady().then(async () => {
  const dock = BrowserWindow.getAllWindows()[0];
  const js = source => run(dock, source);
  const errors = [];
  const watch = win => win.webContents.on('console-message', e => { if (e.level === 'error') errors.push(e.message); });
  watch(dock);
  try {
    await ready(dock); stage = 'open';
    await js('settings.autoHide=true;save();window.dockAPI.setAutoHide(true)');
    const initialScans = scans, initialPending = pendingReads;
    await js('launcher.open()');
    await js('window.dockAPI.openSettings()');
    let panel = BrowserWindow.getAllWindows().find(win => win !== dock);
    assert.ok(panel);
    watch(panel); await ready(panel); stage = 'preview'; await until(() => panel.isVisible(), 'settings visible');
    const prefs = source => run(panel, source);
    assert.equal(panel.isMovable(), true); assert.equal(panel.isResizable(), true);
    assert.equal(dock.isMovable(), false);
    near(dock.getBounds().height, 188, 2, 'initial dock height');
    assert.equal(await js('launcher.isOpen()'), false, 'opening settings from the native entry point closes the launcher');
    assert.equal(await js('getComputedStyle(document.querySelector(".dock")).visibility'), 'visible');
    assert.equal(await prefs('getComputedStyle(document.querySelector(".panel-header")).webkitAppRegion'), 'drag');
    assert.equal(await prefs('getComputedStyle(document.querySelector("#closeSettings")).webkitAppRegion'), 'no-drag');
    assert.equal(await prefs('runningTimer===null&&timeTimer===null&&batteryTimer===null&&lyricsTimer===null'), true);
    assert.equal(scans, initialScans); assert.equal(pendingReads, initialPending);
    assert.equal(await prefs('document.querySelectorAll("#dockRow .dock-item").length'), 0);
    await pause(1000); assert.equal(dock.isVisible(), true, 'auto hide is suspended during preview');
    const bounds = panel.getBounds();
    assert.ok(bounds.y + bounds.height <= dock.getBounds().y, 'initial settings placement leaves the entire Dock visible');
    const primaryArea = screen.getPrimaryDisplay().workArea;
    panel.setBounds({
      x: Math.min(bounds.x + 30, primaryArea.x + primaryArea.width - Math.min(bounds.width, primaryArea.width - 100) - 20),
      y: bounds.y + 20,
      width: Math.min(bounds.width, primaryArea.width - 100),
      height: Math.min(bounds.height, primaryArea.height - 80),
    });
    const moved = panel.getBounds();
    let settingsBoundsWrites = 0;
    const setSettingsBounds = panel.setBounds.bind(panel);
    panel.setBounds = (...args) => { settingsBoundsWrites++; return setSettingsBounds(...args); };
    const expectedDockWidth = percent => {
      const workW = screen.getPrimaryDisplay().workArea.width;
      const maxShelf = Math.max(600, workW - 192 - 16);
      const shelf = Math.min(Math.max(Math.round(workW * percent / 100), 600), maxShelf);
      return Math.min(shelf + 192, workW - 16);
    };
    await js('openSettings()');
    assert.equal(BrowserWindow.getAllWindows().length, 2, 'repeated open reuses the settings window');
    boundsNear(panel.getBounds(), moved, 2, 'reopening preserves drag position');
    await prefs(`(async()=>{for(const [id,value] of Object.entries({iconSize:72,dockWidth:80,glassRadius:38,glassOpacity:61,glassBlur:0,glassHighlight:0,glassShadow:0,accentColor:'#ff9f0a'})) {const c=document.getElementById(id);c.value=value;c.dispatchEvent(new Event('input',{bubbles:true}));}})()`);
    await until(() => js('settings.iconSize===72&&settings.dockWidth===80&&settings.glassRadius===38&&settings.glassBlur===0&&settings.accentColor==="#FF9F0A"'), 'live appearance');
    near(dock.getBounds().height, 202, 2, 'large dock height');
    near(dock.getBounds().width, expectedDockWidth(80), 2, 'large dock width');
    boundsNear(panel.getBounds(), moved, 2, 'increasing Dock size does not resize the settings window');
    assert.equal(await js('document.documentElement.style.getPropertyValue("--icon-size")'), '72px');
    assert.equal(await js('dockShell.style.getPropertyValue("--dock-radius")'), '38px');
    assert.equal(await js('dockShell.style.getPropertyValue("--dock-blur")'), '0px');
    await prefs('document.querySelector("#iconSize").value=40;document.querySelector("#iconSize").dispatchEvent(new Event("input"));document.querySelector("#dockWidth").value=40;document.querySelector("#dockWidth").dispatchEvent(new Event("input"))');
    await until(() => js('settings.iconSize===40&&settings.dockWidth===40'), 'smaller Dock live update');
    near(dock.getBounds().height, 147, 2, 'small dock height');
    near(dock.getBounds().width, expectedDockWidth(40), 2, 'small dock width');
    assert.equal(await js('document.documentElement.style.getPropertyValue("--icon-size")'), '40px');
    boundsNear(panel.getBounds(), moved, 2, 'decreasing Dock size does not resize the settings window');
    assert.equal(settingsBoundsWrites, 0, 'Dock changes never write native settings bounds, even when platform bounds conversion differs');
    await prefs('themeSelect.value="light";themeSelect.dispatchEvent(new Event("change"))');
    await until(() => js('document.documentElement.dataset.theme==="light"'), 'live theme');
    // One-click appearance presets update theme, accent and glass material live across both windows
    // without touching Dock size or settings window bounds.
    await prefs('document.querySelector(\'[data-preset="liquid-glass"]\').click()');
    await until(() => js('settings.glassRadius===28&&settings.glassOpacity===20&&settings.glassBlur===38&&settings.glassHighlight===90&&settings.glassShadow===16&&settings.accentColor==="#64D2FF"&&settings.theme==="system"'), 'liquid-glass preset live sync');
    assert.equal(await prefs('document.querySelector(\'[data-preset="liquid-glass"]\').getAttribute("aria-pressed")'), 'true');
    assert.equal(await js('settings.iconSize===40&&settings.dockWidth===40'), true, 'preset preserves user Dock size');
    assert.equal(settingsBoundsWrites, 0, 'applying a preset never mutates settings window bounds');
    await prefs('document.querySelector("#glassBlur").value=12;document.querySelector("#glassBlur").dispatchEvent(new Event("input"))');
    await until(() => js('settings.glassBlur===12'), 'custom slider tweak after preset');
    assert.equal(await prefs('[...document.querySelectorAll("[data-preset]")].every(b => b.getAttribute("aria-pressed") === "false")'), true, 'manual tweak deselects active preset');
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('document.documentElement.dataset.theme==="light"&&settings.glassOpacity===46&&settings.accentColor==="#0A84FF"'), 'macos-light preset live sync');
    // Auto-hide visibility cycle: style changes written while Dock is hidden must apply cleanly when revealed.
    dock.webContents.send('dock:visibility', false);
    await until(() => js('nativeVisible === false'), 'dock nativeVisible false');
    await prefs('document.querySelector(\'[data-preset="aurora-glass"]\').click()');
    dock.webContents.send('dock:visibility', true);
    await until(() => js('nativeVisible === true && settings.glassStyle === "liquid" && settings.glassRadius === 28 && settings.glassOpacity === 24 && settings.glassBlur === 40 && settings.accentColor === "#BF5AF2" && document.documentElement.dataset.glassStyle === "liquid" && dockShell.style.getPropertyValue("--dock-radius") === "28px"'), 'auto-hide reveal reapplies updated liquid glass styles');
    // Frameless floating preset, live mirror reflection & click effect selector sync cleanly across windows.
    await prefs('document.querySelector(\'[data-preset="floating-reflection"]\').click()');
    await until(() => js('settings.hideDockBackground === true && settings.iconReflection === true && settings.glassOpacity === 0 && document.documentElement.dataset.dockBg === "none" && document.documentElement.dataset.iconReflection === "on" && dockShell.style.getPropertyValue("--dock-opacity") === "0"'), 'floating-reflection preset syncs frameless & reflection');
    await prefs('(() => { const sel = document.querySelector("#clickEffectSelect"); sel.value = "jelly"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.clickEffect === "jelly" && document.documentElement.dataset.clickEffect === "jelly"'), 'clickEffect jelly syncs live');
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('document.documentElement.dataset.theme==="light"&&settings.glassStyle==="classic"&&settings.hideDockBackground===false&&settings.iconReflection===false&&settings.glassOpacity===46&&settings.accentColor==="#0A84FF"'), 'macos-light restored after auto-hide & floating tests');
    // Multi-monitor display target selection populates displays and syncs live without moving settings window.
    await until(() => prefs('document.querySelector("#displayModeSelect").options.length >= 3'), 'display list populated');
    await prefs('(()=>{const sel=document.querySelector("#displayModeSelect");sel.value="cursor";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.displayMode==="cursor"'), 'displayMode cursor live sync');
    assert.equal(settingsBoundsWrites, 0, 'switching display mode never writes settings window bounds');
    await prefs('(()=>{const sel=document.querySelector("#displayModeSelect");sel.value="primary";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.displayMode==="primary"'), 'displayMode primary restore');
    // Top horizontal dock position, iconGap, hoverEffect, theme share code & standalone Top Bar toggle sync cleanly.
    await prefs('(()=>{const sel=document.querySelector("#dockPositionSelect");sel.value="top";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.dockPosition==="top"&&document.body.dataset.dockPosition==="top"'), 'top horizontal dock sync');
    await prefs('(()=>{const sel=document.querySelector("#hoverEffectSelect");sel.value="lift";sel.dispatchEvent(new Event("change"));const gap=document.querySelector("#iconGap");gap.value=10;gap.dispatchEvent(new Event("input"));})()');
    await until(() => js('settings.hoverEffect==="lift"&&settings.iconGap===10&&document.documentElement.dataset.hoverEffect==="lift"'), 'hoverEffect lift and iconGap sync');
    await prefs('(()=>{const sel=document.querySelector("#hoverEffectSelect");sel.value="magnify";sel.dispatchEvent(new Event("change"));const gap=document.querySelector("#iconGap");gap.value=4;gap.dispatchEvent(new Event("input"));const pos=document.querySelector("#dockPositionSelect");pos.value="bottom";pos.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.dockPosition==="bottom"&&settings.hoverEffect==="magnify"&&settings.iconGap===4'), 'dock position & hover effect restored');
    // Dynamic calendar SVG icon renders today's real date automatically.
    assert.ok(await js(`document.querySelector('.dock-item[data-id="calendar"] img')?.src?.startsWith('data:image/svg+xml')`), 'calendar renders live dynamic SVG date icon');
    // Theme share code encode/decode roundtrip via UI dialog.
    const exportedCode = await prefs('window.themeShare.encodeThemeCode({ ...settings, hideDockBackground: true, iconReflection: true, reflectionOpacity: 50, clickEffect: "glow" })');
    await prefs(`(() => { document.querySelector('#importThemeCodeBtn').click(); document.querySelector('#themeCodeInput').value = ${JSON.stringify(exportedCode)}; document.querySelector('#themeCodeForm').requestSubmit(); })()`);
    await until(() => js('settings.hideDockBackground===true&&settings.iconReflection===true&&settings.reflectionOpacity===50&&settings.clickEffect==="glow"'), 'theme share code import applies live across windows');
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('settings.hideDockBackground===false&&settings.iconReflection===false'), 'theme restored after share code test');
    // Standalone Top Bar window spawns, renders status bar cleanly without errors, and destroys on toggle.
    await prefs('document.querySelector("#topBarToggle").click()');
    await until(() => BrowserWindow.getAllWindows().some(w => !w.isDestroyed() && w.getTitle() === 'Lume Dock Status Bar'), 'standalone Top Bar window created');
    const tbWin = BrowserWindow.getAllWindows().find(w => !w.isDestroyed() && w.getTitle() === 'Lume Dock Status Bar');
    await until(async () => {
      if (tbWin.isDestroyed() || tbWin.webContents.isLoading()) return false;
      return tbWin.webContents.executeJavaScript(`document.body.classList.contains('topbar-window') && getComputedStyle(document.querySelector('#topStatusBar')).display !== 'none' && /\\d{1,2}:\\d{2}/.test(document.querySelector('#tbClockBtn')?.textContent || '')`);
    }, 'standalone Top Bar renders live clock and hides dock');
    assert.equal(await tbWin.webContents.executeJavaScript(`getComputedStyle(document.querySelector('.dock')).display`), 'none', 'Top Bar window hides Dock DOM');
    // Top Bar built-in glass flyouts (Mini Lunar Calendar & Real System Volume Slider) open and expand cleanly.
    await tbWin.webContents.executeJavaScript(`document.querySelector('#tbClockBtn').click()`);
    await until(() => tbWin.webContents.executeJavaScript(`!document.querySelector('#calendarPopover').hidden && document.querySelectorAll('#calGrid .cal-cell').length === 42`), 'Top Bar mini lunar calendar flyout opens');
    await tbWin.webContents.executeJavaScript(`document.querySelector('#tbSoundBtn').click()`);
    await until(() => tbWin.webContents.executeJavaScript(`!document.querySelector('#volumePopover').hidden && document.querySelector('#calendarPopover').hidden && document.querySelector('#volPercentLabel').textContent === '62%'`), 'Top Bar volume flyout opens with real percent');
    await tbWin.webContents.executeJavaScript(`document.querySelector('#volMuteBtn').click()`);
    await until(() => tbWin.webContents.executeJavaScript(`document.querySelector('#volPercentLabel').textContent === '静音'`), 'Top Bar volume mute toggle works');
    await tbWin.webContents.executeJavaScript(`document.querySelector('#volMuteBtn').click()`);
    await prefs('document.querySelector("#topBarToggle").click()');
    await until(() => !BrowserWindow.getAllWindows().some(w => !w.isDestroyed() && w.getTitle() === 'Lume Dock Status Bar'), 'standalone Top Bar window destroyed');
    // Left/right vertical dock position switches live without moving settings window or breaking proportions.
    await prefs('(()=>{const sel=document.querySelector("#dockPositionSelect");sel.value="left";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.dockPosition==="left"&&document.body.dataset.dockPosition==="left"&&window.innerWidth<window.innerHeight'), 'left vertical dock sync');
    await new Promise(r => setTimeout(r, 160));
    const leftMetrics = await js(`(() => { const d = document.querySelector('.dock'); const r = d.getBoundingClientRect(); return { w: r.width, h: r.height, inlineW: d.style.width, vw: window.innerWidth, vh: window.innerHeight }; })()`);
    assert.ok(dock.getBounds().width < dock.getBounds().height, 'left dock uses vertical bounds');
    assert.equal(leftMetrics.inlineW, '', 'left dock clears stale horizontal inline width');
    assert.ok(leftMetrics.h > leftMetrics.w && leftMetrics.w <= leftMetrics.vw, `left dock proportions must stay vertical: ${JSON.stringify(leftMetrics)}`);
    assert.equal(settingsBoundsWrites, 0, 'switching dock position never moves settings window');
    await prefs('(()=>{const sel=document.querySelector("#dockPositionSelect");sel.value="bottom";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.dockPosition==="bottom"&&document.body.dataset.dockPosition==="bottom"&&window.innerWidth>window.innerHeight'), 'bottom dock restore');
    // Custom global launcher shortcut, slot number shortcuts, trashCollectedShortcuts default & manual GitHub update check.
    assert.equal(await js('settings.slotShortcutMode === "off" && settings.trashCollectedShortcuts === false'), true, 'new v0.14.1 defaults stay safe');
    await prefs('(()=>{const sel=document.querySelector("#slotShortcutModeSelect");sel.value="alt";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.slotShortcutMode==="alt"'), 'slotShortcutMode alt syncs live');
    await prefs('(()=>{const sel=document.querySelector("#slotShortcutModeSelect");sel.value="off";sel.dispatchEvent(new Event("change"));})()');
    await until(() => js('settings.slotShortcutMode==="off"'), 'slotShortcutMode off restores');
    await prefs('document.querySelector("#trashCollectedShortcutsToggle").click()');
    await until(() => js('settings.trashCollectedShortcuts===true'), 'trashCollectedShortcuts toggle syncs live');
    await prefs('document.querySelector("#trashCollectedShortcutsToggle").click()');
    await until(() => js('settings.trashCollectedShortcuts===false'), 'trashCollectedShortcuts toggle restores off');
    await prefs('(()=>{const sel=document.querySelector("#launcherShortcutSelect");sel.value="Alt+Q";sel.dispatchEvent(new Event("change"));})()');
    await until(() => shortcutCalls.includes('Alt+Q'), 'custom shortcut registered');
    await prefs('document.querySelector("#checkUpdateButton").click()');
    await until(() => prefs('document.querySelector("#checkUpdateButton").textContent.includes("0.13.0")'), 'update check shows new release');
    await prefs('document.querySelector("#checkUpdateButton").click()');
    await until(() => openedTargets.includes('https://github.com/Mark-shuai/lume-dock-windows/releases/tag/v0.13.0'), 'clicking update link opens safe release url');
    // In-app one-click update dialog: opens when canAutoUpdate=true, renders live progress and invokes app:install-update.
    await prefs(`(() => {
      pendingUpdateUrl = '';
      pendingUpdateInfo = {
        ok: true, hasUpdate: true, updateAvailable: true, canAutoUpdate: true,
        currentVersion: '0.14.2', latestVersion: '0.14.3', installKind: 'installer',
        assetName: 'Lume-Dock-Tauri-Setup-0.14.3-x64.exe',
        assetUrl: 'https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/Lume-Dock-Tauri-Setup-0.14.3-x64.exe',
        assetSize: 4437945,
        checksumsUrl: 'https://github.com/Mark-shuai/lume-dock-windows/releases/download/v0.14.3/SHA256SUMS.txt',
        releaseUrl: 'https://github.com/Mark-shuai/lume-dock-windows/releases/tag/v0.14.3',
        releaseNotes: ${JSON.stringify('### 本次更新内容（v0.14.3）\n\n> 正式版更新亮点\n\n- **一键应用内更新**：支持 `SHA-256` 自动校验与 <script>xss</script> 纯文本安全转义\n\n### Highlights (v0.14.3)\n\n- **One-click updater**: verified with `SHA-256`')},
      };
      openUpdateDialog(pendingUpdateInfo);
    })()`);
    await until(() => prefs('document.querySelector("#updateDialog").open && document.querySelector("#updateVersionBadge").textContent.includes("0.14.3") && !document.querySelector("#updateNotes").hidden && document.querySelectorAll("#updateNotes .update-notes-list li").length === 1 && document.querySelectorAll("#updateNotes script").length === 0 && !document.querySelector("#updateNotes").textContent.includes("Highlights")'), 'in-app update dialog renders structured locale-matched release notes safely');
    panel.webContents.send('update:progress', { stage: 'downloading', downloaded: 2800000, total: 4437945, percent: 63, message: '正在下载更新包（2.67 / 4.23 MiB）…' });
    await until(() => prefs('document.querySelector("#updateProgressPct").textContent === "63%" && document.querySelector("#updateProgressFill").style.width === "63%"'), 'live update progress bar renders');
    await prefs('document.querySelector("#updateInstallButton").click()');
    await until(() => installUpdateCalls.length === 1 && prefs('document.querySelector("#updateProgressPct").textContent === "100%"'), 'one-click update invokes app:install-update and reaches 100%');
    assert.equal(installUpdateCalls[0].assetName, 'Lume-Dock-Tauri-Setup-0.14.3-x64.exe');
    await prefs('updateInstalling = false; document.querySelector("#updateDialog").close();');
    // Live Windows media bar toggle & SMTC state rendering + control buttons.
    await prefs('document.querySelector("#mediaBarToggle").click()');
    await until(() => js('settings.mediaBar===true'), 'mediaBar enabled sync');
    dock.webContents.send('dock:media-state', { available: true, active: true, title: 'Midnight City', artist: 'M83', status: 'Playing' });
    await until(() => js('!document.querySelector("#mediaStatus").hidden && document.querySelector("#mediaTrack").textContent.includes("Midnight City")'), 'media track rendered');
    await js('document.querySelector("#mediaPlayBtn").click();document.querySelector("#mediaNextBtn").click()');
    await until(() => mediaControls.includes('next'), 'media controls dispatched');
    assert.deepEqual(mediaControls.slice(-2), ['play-pause', 'next']);
    await prefs('document.querySelector("#mediaBarToggle").click()');
    await until(() => js('settings.mediaBar===false && document.querySelector("#mediaStatus").hidden'), 'mediaBar disabled sync');
    // Magnify scale & bottom gap (including 0) sync live without mutating settings window bounds.
    await prefs('document.querySelector("#magnifyScale").value=180;document.querySelector("#magnifyScale").dispatchEvent(new Event("input"));document.querySelector("#dockBottomGap").value=0;document.querySelector("#dockBottomGap").dispatchEvent(new Event("input"))');
    await until(() => js('settings.magnifyScale===180&&settings.dockBottomGap===0'), 'magnifyScale and zero bottomGap live sync');
    assert.equal(settingsBoundsWrites, 0, 'adjusting magnifyScale/dockBottomGap never moves settings window');
    await prefs('document.querySelector("#resetDockSize").click()');
    await until(() => js('settings.iconSize===64&&settings.dockWidth===56&&settings.magnifyScale===162&&settings.dockBottomGap===8'), 'resetDockSize restores all 4 controls');
    await prefs('document.querySelector("#iconSize").value=40;document.querySelector("#iconSize").dispatchEvent(new Event("input"));document.querySelector("#dockWidth").value=40;document.querySelector("#dockWidth").dispatchEvent(new Event("input"))');
    await until(() => js('settings.iconSize===40&&settings.dockWidth===40'), 'restore 40/40 for subsequent assertions');
    // One-click diagnostics export sends sanitized summary without private lyrics or app paths.
    await prefs('settings.lyricsText="SECRET LYRIC";document.querySelector("#exportDiagnosticsButton").click()');
    await until(() => diagnosticPayloads.length === 1, 'diagnostics export triggered');
    assert.equal(JSON.stringify(diagnosticPayloads[0]).includes('SECRET LYRIC'), false);
    assert.equal(typeof diagnosticPayloads[0].counts?.pinnedItems, 'number');
    assert.equal(diagnosticPayloads[0].preferences?.theme, 'light');
    assert.equal(diagnosticPayloads[0].preferences?.displayMode, 'primary');
    await prefs('document.querySelector("#addSeparator").click()');
    await until(() => js('items.at(-1).type==="separator"'), 'separator sync');
    await js('addDroppedTargets(["C:/Apps/FromDock.exe"])');
    await until(() => prefs('items.at(-1).target==="C:/Apps/FromDock.exe"'), 'Dock additions sync back');
    await prefs('document.querySelector("#addButton").click();document.querySelector("#addForm").elements.name.value="From Settings";document.querySelector("#addForm").elements.target.value="C:/Apps/FromSettings.exe";document.querySelector("#addForm").requestSubmit()');
    await until(() => js('items.at(-1).target==="C:/Apps/FromSettings.exe"'), 'manual add sync');
    // Pointer-based reordering inside Settings manage list syncs back to Dock (works even when WebView2 intercepts HTML5 drag).
    await prefs('window.selectSettingsTab("apps")');
    await prefs(`(() => {
      const rows = [...document.querySelectorAll('#manageList .manage-item[data-id]')];
      const last = rows.at(-1);
      const prev = rows.at(-2);
      const rl = last.getBoundingClientRect();
      const rp = prev.getBoundingClientRect();
      last.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 9, clientX: rl.left + 20, clientY: rl.top + 10 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 9, clientX: rp.left + 20, clientY: rp.top + 2 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 9, clientX: rp.left + 20, clientY: rp.top + 2 }));
    })()`);
    await until(() => js('items.at(-2).target==="C:/Apps/FromSettings.exe"&&items.at(-1).target==="C:/Apps/FromDock.exe"'), 'pointer reorder in Settings syncs to Dock');
    await prefs(`(() => {
      const rows = [...document.querySelectorAll('#manageList .manage-item[data-id]')];
      const last = rows.at(-1);
      const prev = rows.at(-2);
      const rl = last.getBoundingClientRect();
      const rp = prev.getBoundingClientRect();
      last.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 10, clientX: rl.left + 20, clientY: rl.top + 10 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 10, clientX: rp.left + 20, clientY: rp.top + 2 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 10, clientX: rp.left + 20, clientY: rp.top + 2 }));
    })()`);
    await until(() => js('items.at(-1).target==="C:/Apps/FromSettings.exe"'), 'pointer reorder back restores order for subsequent assertions');
    // A recent-use save and a slider update must preserve both independently changed fields.
    await prefs('document.querySelector("#iconSize").value=48;document.querySelector("#iconSize").dispatchEvent(new Event("input"))');
    await js('recordRecent(items.find(item=>item.target==="C:/Apps/FromDock.exe"));save()');
    await until(() => js('settings.iconSize===48'), 'concurrent setting and recent write');
    await until(() => prefs('recentItems[0]?.target==="C:/Apps/FromDock.exe"'), 'recent sync back');
    await prefs('document.querySelector("#manageList .manage-item:last-child .remove-item").click()');
    await until(() => js('!items.some(item=>item.target==="C:/Apps/FromSettings.exe")'), 'remove sync');
    await prefs('document.querySelector("#systemInfoToggle").click()');
    await until(() => js('timeTimer!==null&&batteryTimer!==null'), 'Dock polling remains active');
    assert.equal(await prefs('timeTimer===null&&batteryTimer===null&&runningTimer===null'), true);
    assert.ok(batteries > 0);
    // Clicking Dock systemTime opens the built-in Mini Lunar Calendar flyout; footer opens Date & Time settings.
    await js('document.querySelector("#systemTime").click()');
    await until(() => js('!document.querySelector("#calendarPopover").hidden && document.querySelectorAll("#calGrid .cal-cell").length === 42'), 'Dock mini lunar calendar opens');
    await js('document.querySelector("#calOpenSettingsBtn").click();document.querySelector("#wifiStatus").click();document.querySelector("#bluetoothStatus").click();document.querySelector("#displayStatus").click()');
    await until(() => openedTargets.includes('ms-settings:display'), 'system info quick chips');
    assert.ok(openedTargets.includes('ms-settings:dateandtime') && openedTargets.includes('ms-settings:network-wifi') && openedTargets.includes('ms-settings:bluetooth'));
    // Wallpaper accent extraction & one-click OS+Dock theme toggle work from Settings.
    const prevTheme = await prefs('settings.theme');
    await prefs('document.querySelector("#wallpaperAccentBtn").click()');
    await until(() => js('settings.accentColor === "#30B0C7"'), 'wallpaper accent applies live to Dock');
    assert.ok(await prefs('!document.querySelector("#wallpaperPaletteRow").hidden && document.querySelectorAll("#wallpaperPaletteRow button").length === 4'), 'wallpaper palette renders 4 candidate swatches');
    await prefs('document.querySelector("#toggleSystemThemeBtn").click()');
    await until(() => js(`settings.theme !== ${JSON.stringify(prevTheme)}`), 'one-click system+dock theme toggle works');
    await prefs('document.querySelector("#toggleSystemThemeBtn").click()');
    await until(() => js(`settings.theme === ${JSON.stringify(prevTheme)}`), 'one-click theme toggle restores cleanly');
    await prefs('document.querySelector(\'[data-accent="#0A84FF"]\').click()');
    await until(() => js('settings.accentColor === "#0A84FF"'), 'accent restored');
    assert.ok(await js('/\\d+\\/\\d+/.test(document.querySelector("#systemTime").textContent)'), 'systemTime renders date + weekday + time');
    assert.equal(panel.isAlwaysOnTop(), false, 'settings window must not stay forced always-on-top');
    assert.deepEqual(await prefs('[...document.querySelectorAll("#taskbarModeSelect option")].map(o => o.value)'), ['off', 'auto-hide', 'full-hide'], '3-mode taskbar select present');
    // System status bar must fit completely inside the Dock viewport without clipping AND sit tightly above the glass pill (no huge gap).
    const statusRect = await js(`(() => { const d = document.querySelector('.dock').getBoundingClientRect(); const st = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-top')) || 0; const pillTop = d.top + st; const r = document.querySelector('#dockStatus').getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, pillTop, gap: Math.round(pillTop - r.bottom), vw: window.innerWidth, vh: window.innerHeight }; })()`);
    assert.ok(statusRect.top >= 0 && statusRect.left >= 0 && statusRect.right <= statusRect.vw && statusRect.bottom <= statusRect.vh, `system status bar clipped: ${JSON.stringify(statusRect)}`);
    assert.ok(statusRect.gap >= 4 && statusRect.gap <= 22, `system status bar gap above dock pill must stay compact (4-22px), got: ${JSON.stringify(statusRect)}`);
    // Pointer-clicking an app icon must clear focus so its tooltip never stays stuck after Dock hides and re-appears.
    const stuckTooltip = await js(`(() => { const entry = items.find(i => i.target === 'C:/Apps/FromDock.exe'); const btn = document.querySelector('.dock-item[data-id="' + entry.id + '"] .dock-icon'); btn.focus(); btn.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })); return { focused: document.activeElement === btn, opacity: getComputedStyle(btn.closest('.dock-item').querySelector('.dock-label')).opacity }; })()`);
    assert.deepEqual(stuckTooltip, { focused: false, opacity: '0' }, 'mouse-clicking an icon must clear focus and not leave its label tooltip stuck visible');
    // All Apps launcher size, opacity, blur, fullscreen mode & aspect-grid controls sync live to Dock and reset cleanly.
    await prefs(`(() => { for (const [id, val] of Object.entries({ launcherWidth: 82, launcherHeight: 620, launcherOpacity: 55, launcherBlur: 0, launcherIconScale: 72 })) { const el = document.getElementById(id); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); } const m = document.getElementById('launcherModeSelect'); m.value = 'fullscreen'; m.dispatchEvent(new Event('change', { bubbles: true })); const g = document.getElementById('launcherGridModeSelect'); g.value = 'custom'; g.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await until(() => js('settings.launcherWidth === 82 && settings.launcherHeight === 620 && settings.launcherOpacity === 55 && settings.launcherBlur === 0 && settings.launcherMode === "fullscreen" && settings.launcherGridMode === "custom" && settings.launcherIconScale === 72 && dockShell.style.getPropertyValue("--launcher-opacity") === "0.55" && dockShell.style.getPropertyValue("--launcher-blur") === "0px"'), 'launcher size, fullscreen mode & transparency live sync');
    await prefs('document.querySelector("#resetLauncherStyle").click()');
    await until(() => js('settings.launcherWidth === 68 && settings.launcherHeight === 740 && settings.launcherOpacity === 94 && settings.launcherBlur === 36 && settings.launcherMode === "panel" && settings.launcherGridMode === "auto" && settings.launcherIconScale === 48'), 'launcher style reset');
    // Two dialogs close independently; Esc in a dialog must not also close settings.
    await prefs('openAddDialog();document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    assert.equal(panel.isDestroyed(), false);
    await prefs('addDialog.close()');
    // Sponsor dialog opens cleanly on click, loads both uniform 320x320 QR codes, supports i18n and closes cleanly.
    await prefs('document.querySelector("#sponsorButton").click()');
    assert.equal(await prefs('document.querySelector("#sponsorDialog").open'), true);
    const qrMetrics = await prefs(`Promise.all([...document.querySelectorAll('#sponsorDialog img')].map(img => (img.complete && img.naturalWidth > 0) ? Promise.resolve([img.naturalWidth, img.naturalHeight]) : new Promise(r => { img.onload = () => r([img.naturalWidth, img.naturalHeight]); img.onerror = () => r([0, 0]); })))`);
    assert.deepEqual(qrMetrics, [[320, 320], [320, 320]], 'both sponsor QR images load at uniform 320x320');
    await prefs('window.lumeI18n.applyDOM("en-US")');
    assert.equal(await prefs('document.querySelector("#sponsorDialogTitle").textContent'), 'Support Lume Dock');
    assert.equal(await prefs('Boolean(document.querySelector("#sponsorWechatLabel .sponsor-dot")) && document.querySelector("#sponsorWechatLabel").textContent.trim() === "WeChat Pay"'), true);
    assert.equal(await prefs('Boolean(document.querySelector("#sponsorAlipayLabel .sponsor-dot")) && document.querySelector("#sponsorAlipayLabel").textContent.trim() === "Alipay"'), true);
    await prefs('window.lumeI18n.applyDOM("zh-CN")');
    assert.equal(await prefs('document.querySelector("#sponsorDialogTitle").textContent'), '支持作者');
    // Pressing Escape while sponsorDialog is open must NOT close the settings window itself.
    await prefs('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    assert.equal(panel.isDestroyed(), false, 'Esc in sponsor dialog must keep settings window open');
    await prefs('document.querySelector("#sponsorDialog [data-close-dialog]").click()');
    assert.equal(await prefs('document.querySelector("#sponsorDialog").open'), false);
    // Cross-window Dock Profiles switching & deletion must replace Dock items atomically without losing default items (P1-A regression).
    const defaultCountBefore = await js('items.length');
    const defaultTargetsBefore = await js('items.map(i => i.target || i.type)');
    await prefs('document.querySelector("#addProfileButton").click();document.querySelector("#profileNameInput").value="QA场景";document.querySelector("#profileCloneToggle").checked=true;document.querySelector("#profileForm").requestSubmit()');
    await until(() => js('profileState.activeId !== "default" && profileState.list.some(p => p.name === "QA场景")'), 'profile created and synced to Dock');
    await prefs('document.querySelector("#manageList .manage-item:first-child .remove-item").click()');
    await until(() => js(`items.length === ${defaultCountBefore - 1}`), 'removing item in cloned profile syncs to Dock');
    // Switch back to default profile from settings window -> Dock must immediately restore all original items!
    await prefs('document.querySelector(\'#profileBar .profile-pill[data-profile-id="default"]\').click()');
    await until(() => js(`profileState.activeId === "default" && items.length === ${defaultCountBefore}`), 'switching back to default profile restores Dock items live');
    assert.deepEqual(await js('items.map(i => i.target || i.type)'), defaultTargetsBefore);
    assert.equal(await js('JSON.parse(localStorage.getItem("lume-dock-items-v1")).length'), defaultCountBefore);
    // Create blank profile (clone unchecked) -> Dock switches cleanly to empty, then deleting it restores default!
    await prefs('document.querySelector("#addProfileButton").click();document.querySelector("#profileNameInput").value="空白";document.querySelector("#profileCloneToggle").checked=false;document.querySelector("#profileForm").requestSubmit()');
    await until(() => js('items.length === 0'), 'blank profile clears Dock live');
    await prefs('document.querySelector("#deleteProfileButton").click()');
    await until(() => js(`profileState.activeId === "default" && items.length === ${defaultCountBefore}`), 'deleting blank profile restores default items live');
    // Clean up cloned QA profile so reload tests persisted default items intact
    await prefs('document.querySelector(\'#profileBar .profile-pill:not([data-profile-id="default"])\').click()');
    await until(() => js(`items.length === ${defaultCountBefore - 1}`), 'switch to QA profile');
    await prefs('document.querySelector("#deleteProfileButton").click()');
    await until(() => js(`profileState.activeId === "default" && items.length === ${defaultCountBefore}`), 'deleting QA profile restores default items');

    assert.equal(await js('settings.iconHoverBg === false && document.documentElement.dataset.iconHoverBg === "off"'), true, 'iconHoverBg defaults OFF');
    await prefs('document.querySelector("#iconHoverBgToggle").click()');
    await until(() => js('settings.iconHoverBg === true && document.documentElement.dataset.iconHoverBg === "on"'), 'enabling iconHoverBg syncs live to Dock');
    await prefs('document.querySelector("#iconHoverBgToggle").click()');
    await until(() => js('settings.iconHoverBg === false && document.documentElement.dataset.iconHoverBg === "off"'), 'disabling iconHoverBg restores clean frameless hover');
    // v0.18.0: uniform icon shape, system action icon pin, boss key, custom search & in-memory clipboard history sync.
    await prefs('(() => { const s=document.querySelector("#iconShapeSelect"); s.value="squircle"; s.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await until(() => js('settings.iconShape === "squircle" && document.documentElement.dataset.iconShape === "squircle"'), 'uniform icon shape syncs live to Dock');
    await prefs('(() => { const s=document.querySelector("#iconShapeSelect"); s.value="original"; s.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await until(() => js('settings.iconShape === "original"'), 'icon shape restores');
    await prefs('(() => { const s=document.querySelector("#addSystemActionSelect"); s.value="lock"; s.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await until(() => js('items.some(i => i.target === "lume-action:lock")'), 'system action icon pins live to Dock');
    assert.ok(await js('Boolean(document.querySelector(\'.dock-item[data-id^="action-lock-"] img[src^="data:image/svg+xml"]\'))'), 'system action renders vector SVG icon');
    await prefs('(() => { const idx=items.findIndex(i=>i.target==="lume-action:lock"); if(idx>=0){ const btns=document.querySelectorAll("#manageList .remove-item"); btns[idx]?.click(); } })()');
    await until(() => js('!items.some(i => i.target === "lume-action:lock")'), 'system action cleanup syncs');
    // v0.35.4: Toggle Desktop Icons system action pins to Dock with vector SVG icon and cleans up cleanly
    await prefs('(() => { const s=document.querySelector("#addSystemActionSelect"); s.value="toggle-desktop-icons"; s.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await until(() => js('items.some(i => i.target === "lume-action:toggle-desktop-icons")'), 'toggle-desktop-icons system action pins live to Dock');
    assert.ok(await js('Boolean(document.querySelector(\'.dock-item[data-id^="action-toggle-desktop-icons-"] img[src^="data:image/svg+xml"]\'))'), 'toggle-desktop-icons renders crisp vector SVG icon');
    await prefs('(() => { const idx=items.findIndex(i=>i.target==="lume-action:toggle-desktop-icons"); if(idx>=0){ const btns=document.querySelectorAll("#manageList .remove-item"); btns[idx]?.click(); } })()');
    await until(() => js('!items.some(i => i.target === "lume-action:toggle-desktop-icons")'), 'toggle-desktop-icons cleanup syncs');
    await prefs('(() => { const b=document.querySelector("#bossKeySelect"); b.value="Alt+H"; b.dispatchEvent(new Event("change",{bubbles:true})); const c=document.querySelector("#clipboardHistoryToggle"); c.click(); const cs=document.querySelector("#customSearchEnginesInput"); cs.value="tb=淘宝=https://s.taobao.com/search?q=%s"; cs.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.bossKey === "Alt+H" && settings.clipboardHistory === true && settings.customSearchEngines.includes("tb=淘宝")'), 'boss key, clipboard history & custom search sync live');
    await prefs('(() => { const b=document.querySelector("#bossKeySelect"); b.value=""; b.dispatchEvent(new Event("change",{bubbles:true})); document.querySelector("#clipboardHistoryToggle").click(); })()');
    await until(() => js('settings.bossKey === "" && settings.clipboardHistory === false'), 'boss key & clipboard toggle restore cleanly');

    // v0.19.0: Focus Hub (Pomodoro + Offline Notes), Keep-Awake (Caffeine), and Screen Eyedropper -> Accent sync.
    await js('document.querySelector("#focusStatusBtn").click()');
    await until(() => js('!document.querySelector("#focusHubPopover").hidden'), 'focus hub flyout opens');
    await js('(() => { document.querySelector("#focusTabNotes").click(); const inp=document.querySelector("#quickNoteInput"); inp.value="v0.19 验收便签"; document.querySelector("#quickNoteForm").requestSubmit(); })()');
    await until(() => js('document.querySelectorAll("#quickNoteList .notes-item").length >= 1'), 'offline quick note persists and renders');
    await js('document.querySelector("#focusTabPomo").click(); document.querySelector("#pomoToggleBtn").click();');
    await until(() => js('document.querySelector("#focusStatusBtn").classList.contains("is-lit")'), 'pomodoro running lights up status chip');
    await js('document.querySelector("#pomoToggleBtn").click(); closeAllStatusFlyouts();');
    await js('document.querySelector("#keepAwakeStatusBtn").click()');
    await until(() => js('document.querySelector("#keepAwakeStatusBtn").classList.contains("is-lit")'), 'keep-awake caffeine chip lights up');
    await js('document.querySelector("#keepAwakeStatusBtn").click()');
    await until(() => js('!document.querySelector("#keepAwakeStatusBtn").classList.contains("is-lit")'), 'keep-awake caffeine chip turns off cleanly');
    await prefs('document.querySelector("#screenColorPickerBtn").click()');
    await until(() => prefs('!document.querySelector("#eyedropperPopover").hidden && document.querySelector("#eyedropperHex").textContent === "#FF9F0A"'), 'screen eyedropper samples pixel hex');
    await prefs('document.querySelector("#eyedropperApplyAccentBtn").click()');
    await until(() => js('settings.accentColor === "#FF9F0A"'), 'eyedropper applies accent color live to Dock');
    await prefs('document.querySelector(\'[data-accent="#0A84FF"]\').click()');
    await until(() => js('settings.accentColor === "#0A84FF"'), 'accent restored after eyedropper');

    // v0.20.0 + v0.26.0: 15 desk-setup presets (including 3D shelf, mono minimal, neon bar), deep hover motion tuning, and taskbar acrylic selector.
    assert.equal(await prefs('document.querySelectorAll("[data-preset]").length'), 15, '15 appearance presets rendered');
    await prefs('document.querySelector(\'[data-preset="win11-acrylic"]\').click()');
    await until(() => js('settings.glassStyle === "acrylic" && document.documentElement.dataset.glassStyle === "acrylic" && document.documentElement.dataset.theme === "light"'), 'win11-acrylic preset syncs Fluent Acrylic material live');
    await prefs('(() => { const sel=document.querySelector("#hoverEffectSelect"); sel.value="magnify-bounce"; sel.dispatchEvent(new Event("change",{bubbles:true})); const r=document.querySelector("#magnifyRange"); r.value="135"; r.dispatchEvent(new Event("input",{bubbles:true})); const sp=document.querySelector("#hoverSpeed"); sp.value="140"; sp.dispatchEvent(new Event("input",{bubbles:true})); const lf=document.querySelector("#hoverLift"); lf.value="10"; lf.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.hoverEffect === "magnify-bounce" && settings.magnifyRange === 135 && settings.hoverSpeed === 140 && settings.hoverLift === 10 && document.documentElement.dataset.hoverSpring === "on"'), 'deep hover motion tuning syncs live to Dock');
    await prefs('document.querySelector("#resetHoverMotion").click()');
    await until(() => js('settings.hoverEffect === "magnify" && settings.magnifyRange === 100 && settings.hoverSpeed === 100 && settings.hoverLift === 0 && settings.hoverSpring === false'), 'reset hover motion restores defaults cleanly');
    assert.deepEqual(
      await prefs('[...document.querySelectorAll("#taskbarAppearanceSelect option")].map(o => o.value)'),
      ['default', 'acrylic', 'blur', 'clear'],
      'native taskbar appearance selector exposes default, acrylic, blur, clear',
    );
    await prefs('document.querySelector(\'[data-preset="cyber-neon"]\').click()');
    await until(() => js('settings.glassTexture === "cyber" && document.documentElement.dataset.glassTexture === "cyber" && settings.accentColor === "#FF375F"'), 'cyber-neon preset syncs texture and accent live');
    await prefs('(() => { const sel=document.querySelector("#glassTextureSelect"); sel.value="custom"; sel.dispatchEvent(new Event("change",{bubbles:true})); const s=document.querySelector("#dockGradStart"); s.value="#10b981"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => prefs('!document.querySelector("#customGradRow").hidden') && js('settings.glassTexture === "custom" && settings.dockGradStart === "#10B981"'), 'custom 2-color gradient slot syncs live');
    await prefs('document.querySelector(\'[data-preset="macos-dark"]\').click()');
    await until(() => js('settings.glassTexture === "none" && settings.accentColor === "#0A84FF"'), 'macos-dark preset restores clean default');
    await prefs('(() => { const bm=document.querySelector("#quickBookmarksInput"); bm.value="报销系统=https://example.com/expense"; bm.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.quickBookmarks.includes("报销系统")'), 'quick bookmarks sync live to Dock');
    await js('(async () => { await launcher.open(); const s=document.querySelector("#appSearch"); s.value="bm"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelectorAll("#launcherQuick .quick-card-bookmark").length === 1'), 'launcher bm query lists saved bookmark');
    await js('(() => { const s=document.querySelector("#appSearch"); s.value="f 报销"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelectorAll("#launcherQuick .quick-card-file").length === 1 && Boolean(document.querySelector("#launcherQuick .quick-card-reveal"))'), 'launcher f query finds local file with reveal button');
    await js('launcher.close();');
    await prefs('(() => { const bm=document.querySelector("#quickBookmarksInput"); bm.value=""; bm.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.quickBookmarks === ""'), 'quick bookmarks cleared cleanly');

    // v0.21.0: Control Center flyout (DDC/CI brightness slider, quick tiles, scheduled shutdown) + Launcher offline converters.
    await js('document.querySelector("#soundStatus").click()');
    await until(() => js('!document.querySelector("#volumePopover").hidden && !document.querySelector("#ccBrightnessWrap").hidden && document.querySelector("#ccBrightnessVal").textContent === "76%"'), 'control center opens with DDC/CI brightness');
    // v0.22.0: Per-app audio mixer renders active sessions and responds to slider & mute controls.
    await until(() => js('!document.querySelector("#ccMixerWrap").hidden && document.querySelectorAll("#ccMixerList .cc-mixer-row").length === 2'), 'control center renders per-app audio mixer rows');
    await js('(() => { const sl=document.querySelector("#ccMixerList [data-mixer-slider=\'4001\']"); sl.value="33"; sl.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelector("#ccMixerList [data-mixer-pid=\'4001\'] .cc-mixer-pct").textContent === "33%"'), 'per-app mixer slider updates percentage live');
    await js('document.querySelector("#ccMixerList [data-mixer-mute=\'4002\']").click()');
    await until(() => js('document.querySelector("#ccMixerList [data-mixer-mute=\'4002\']").getAttribute("aria-pressed") === "true"'), 'per-app mixer mute button toggles session mute');
    await js('(() => { const sl=document.querySelector("#ccBrightnessSlider"); sl.value="55"; sl.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelector("#ccBrightnessVal").textContent === "55%"'), 'control center brightness slider updates live');
    await js('document.querySelector("#ccTileAwake").click()');
    await until(() => js('document.querySelector("#ccTileAwake").classList.contains("is-lit") && document.querySelector("#keepAwakeStatusBtn").classList.contains("is-lit")'), 'control center awake tile syncs with status chip');
    await js('document.querySelector("#ccTileAwake").click(); document.querySelector("[data-shutdown-min=\'30\']").click(); document.querySelector("#ccShutdownCancelBtn").click(); closeAllStatusFlyouts();');
    await js('(async () => { await launcher.open(); const s=document.querySelector("#appSearch"); s.value="#0A84FF"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('Boolean(document.querySelector("#launcherQuick .quick-color-swatch"))'), 'launcher renders live color swatch preview');
    await js('(() => { const s=document.querySelector("#appSearch"); s.value="100cm to inch"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelector("#launcherQuick .quick-card")?.textContent.includes("39.3701")'), 'launcher converts units offline');
    await js('launcher.close();');

    // v0.22.0: Web shortcut pinning (+ auto https:// & SVG badge), text snippets, window switcher, and removable USB drive icon.
    await prefs('document.querySelector("#addWebShortcutBtn").click()');
    await until(() => prefs('document.querySelector("#addDialog").open && !document.querySelector("#webPresetBar").hidden'), 'web shortcut dialog opens with presets');
    await prefs('(() => { const f=document.querySelector("#addForm"); f.elements.name.value="Rust Docs"; f.elements.target.value="docs.rs"; f.requestSubmit(); })()');
    await until(() => js('items.some(i => i.target === "https://docs.rs")'), 'web shortcut normalizes domain to https and syncs to Dock');
    assert.ok(await js('(() => { const it = items.find(i => i.target === "https://docs.rs"); const img = document.querySelector(`.dock-item[data-id="${it.id}"] img`); return Boolean(img && img.src.startsWith("data:image/svg+xml")); })()'), 'pinned web shortcut renders crisp SVG web badge');
    await prefs('(() => { const idx = items.findIndex(i => i.target === "https://docs.rs"); if (idx >= 0) { commitItems(items.filter((_, i) => i !== idx)); renderManageList(); } })()');
    await until(() => js('!items.some(i => i.target === "https://docs.rs")'), 'temporary web shortcut cleaned up');

    await prefs('(() => { const sn=document.querySelector("#quickSnippetsInput"); sn.value="mail=工作邮箱=dev@lumedock.app"; sn.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.quickSnippets.includes("dev@lumedock.app")'), 'quick snippets sync live to Dock');
    await js('(async () => { await launcher.open(); const s=document.querySelector("#appSearch"); s.value="s mail"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelectorAll("#launcherQuick .quick-card-snippet").length === 1'), 'launcher s query finds saved snippet');
    await js('(() => { const s=document.querySelector("#appSearch"); s.value="w"; s.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('document.querySelectorAll("#launcherQuick .quick-card-window").length >= 1'), 'launcher w query renders window switcher card');
    await js('launcher.close();');
    await prefs('(() => { const sn=document.querySelector("#quickSnippetsInput"); sn.value=""; sn.dispatchEvent(new Event("input",{bubbles:true})); })()');
    await until(() => js('settings.quickSnippets === ""'), 'quick snippets cleared cleanly');

    ipcMain.removeHandler('dock:list-removable-drives');
    let usbMounted = true;
    ipcMain.handle('dock:list-removable-drives', () => ({
      supported: true,
      drives: usbMounted ? [{ letter: 'E:', rootPath: 'E:\\', label: '工作U盘 (E:)', totalBytes: 64e9, freeBytes: 24e9, sizeText: '可用 22.4 / 59.6 GB' }] : [],
    }));
    await js('void refreshRemovableDrives(true)');
    await until(() => js('Boolean(document.querySelector(".dock-drive-item[data-drive-letter=\'E:\']"))'), 'plugged-in USB removable drive renders on Dock');
    await js('document.querySelector(".dock-drive-item[data-drive-letter=\'E:\'] .dock-icon").click()');
    await until(() => openedTargets.includes('E:\\'), 'clicking USB drive opens its root path');
    usbMounted = false;
    await js('void refreshRemovableDrives(true)');
    await until(() => js('!document.querySelector(".dock-drive-item[data-drive-letter=\'E:\']")'), 'ejected USB drive disappears from Dock');

    // v0.23.0: Full local backup/restore (with quick notes + redacted diagnostics) & optional minimal weather capsule/flyout.
    const backupCheck = await prefs(`(() => {
      settings.quickSnippets = 'priv=秘密=SECRET_SNIPPET_DATA';
      settings.weatherCity = 'SecretCity';
      localStorage.setItem('lume-dock-quick-notes-v1', JSON.stringify([{ id: 'n1', text: '备份测试便签', done: false }]));
      const diag = JSON.stringify(diagnosticSummary());
      const pack = exportPayload();
      localStorage.setItem('lume-dock-quick-notes-v1', '[]');
      const restored = applyImportedConfigData(pack, { toastPrefix: '恢复测试' });
      const notesAfter = JSON.parse(localStorage.getItem('lume-dock-quick-notes-v1') || '[]');
      settings.quickSnippets = '';
      settings.weatherCity = '';
      localStorage.setItem('lume-dock-quick-notes-v1', '[]');
      persistPreferences();
      return {
        diagClean: !diag.includes('SECRET_SNIPPET_DATA') && !diag.includes('SecretCity'),
        ver: pack.version,
        hasNotes: Array.isArray(pack.quickNotes) && pack.quickNotes.length === 1,
        restored,
        notesRestored: notesAfter.length === 1 && notesAfter[0].text === '备份测试便签',
      };
    })()`);
    assert.deepEqual(backupCheck, { diagClean: true, ver: 2, hasNotes: true, restored: true, notesRestored: true }, 'v2 full backup includes notes, restores cleanly, and redacts sensitive fields in diagnostics');

    assert.equal(await js('settings.showWeather === false && document.querySelector("#weatherStatus").hidden'), true, 'weather capsule stays off by default');
    await prefs('(() => { const t=document.querySelector("#showWeatherToggle"); t.click(); const c=document.querySelector("#weatherCityInput"); c.value="上海"; c.dispatchEvent(new Event("input",{bubbles:true})); document.querySelector("#weatherFetchNowBtn").click(); })()');
    await until(() => js('!document.querySelector("#weatherStatus").hidden && document.querySelector("#weatherStatus").textContent.includes("23°C")'), 'weather capsule lights up on Dock with live temp');
    await prefs('(() => { const u=document.querySelector("#weatherUnitSelect"); u.value="f"; u.dispatchEvent(new Event("change",{bubbles:true})); })()');
    await until(() => js('document.querySelector("#weatherStatus").textContent.includes("73°F")'), 'weather capsule converts unit to Fahrenheit live');
    await js('document.querySelector("#weatherStatus").click()');
    await until(() => js('!document.querySelector("#weatherPopover").hidden && document.querySelector("#weatherCityTitle").textContent === "上海" && document.querySelector("#weatherHumVal").textContent === "62%"'), 'weather flyout displays city, humidity, and range');
    await js('closeAllStatusFlyouts()');
    await prefs('(() => { document.querySelector("#weatherUnitSelect").value="c"; document.querySelector("#weatherUnitSelect").dispatchEvent(new Event("change",{bubbles:true})); document.querySelector("#showWeatherToggle").click(); })()');
    await until(() => js('settings.showWeather === false && document.querySelector("#weatherStatus").hidden && !weatherCtrl?.hasTimer?.()'), 'turning weather off hides capsule and stops timer');

    // v0.24.0: Inline background system tray strip trailing the Dock + hidden resident wake target propagation.
    const trayActivations = [];
    ipcMain.removeHandler('dock:list-tray-icons');
    ipcMain.handle('dock:list-tray-icons', () => ({
      supported: true,
      hasOverflow: true,
      items: [
        { id: 'resident-0', name: '小黑盒', source: 'resident', x: 0, y: 0, target: 'C:\\Program Files\\Heybox\\heybox.exe', runningHidden: true },
        { id: 'tray-1', name: 'Steam', source: 'taskbar', x: 1800, y: 1060, target: 'C:\\Program Files (x86)\\Steam\\steam.exe', runningHidden: false },
      ],
    }));
    ipcMain.removeHandler('dock:activate-tray-icon');
    ipcMain.handle('dock:activate-tray-icon', (_ev, payload) => {
      trayActivations.push(payload);
      return true;
    });
    assert.equal(await prefs('document.querySelector("#dockTrayModeSelect")?.value'), 'expanded', 'dockTrayMode defaults to expanded');
    await js('void refreshDockTray(true)');
    await until(() => js('document.querySelectorAll(".dock-tray-item").length === 2 && Boolean(document.querySelector(".dock-tray-item.is-hidden-resident"))'), 'background tray apps render inline trailing the Dock');
    const trayOrderOk = await js(`(() => {
      const nodes = [...document.querySelectorAll("#dockRow > .dock-item")];
      const lastPinnedIdx = nodes.map((n, i) => (n.dataset.id ? i : -1)).filter(i => i >= 0).pop() ?? -1;
      const trayIdx = nodes.findIndex(n => n.classList.contains("dock-tray-item"));
      return lastPinnedIdx >= 0 && trayIdx > lastPinnedIdx;
    })()`);
    assert.equal(trayOrderOk, true, 'background tray strip trails behind the Dock footer');
    await js('document.querySelector(".dock-tray-item.is-hidden-resident .dock-icon").click()');
    await until(() => trayActivations.some(a => a?.name === '小黑盒' && a?.rightClick === false && a?.target === 'C:\\Program Files\\Heybox\\heybox.exe'), 'clicking Dock tray icon passes hidden resident target for wake');
    // v0.24.3–v0.24.4: Collapsed tray folder mode renders cleanly with count badge off by default, and toggles live.
    await prefs('(() => { const s = document.querySelector("#dockTrayModeSelect"); s.value = "collapsed"; s.dispatchEvent(new Event("change")); })()');
    await until(() => js('settings.dockTrayMode === "collapsed" && document.querySelectorAll(".dock-tray-folder").length === 1 && !document.querySelector(".dock-tray-count-badge")'), 'collapsed tray mode hides count badge by default');
    await prefs('document.querySelector("#showTrayCountBadgeToggle").click()');
    await until(() => js('settings.showTrayCountBadge === true && document.querySelector(".dock-tray-count-badge")?.textContent === "2"'), 'enabling tray count badge renders live count');
    await prefs('document.querySelector("#showTrayCountBadgeToggle").click()');
    await until(() => js('settings.showTrayCountBadge === false && !document.querySelector(".dock-tray-count-badge")'), 'disabling tray count badge hides count cleanly');
    await prefs('(() => { const s = document.querySelector("#dockTrayModeSelect"); s.value = "off"; s.dispatchEvent(new Event("change")); })()');
    await until(() => js('settings.showDockTray === false && settings.dockTrayMode === "off" && document.querySelectorAll(".dock-tray-item").length === 0'), 'disabling dockTrayMode hides trailing tray strip');
    await prefs('(() => { const s = document.querySelector("#dockTrayModeSelect"); s.value = "expanded"; s.dispatchEvent(new Event("change")); })()');
    await until(() => js('settings.showDockTray === true && settings.dockTrayMode === "expanded"'), 're-enabling dockTrayMode restores expanded setting');
    // Verify tray deduplicates apps already pinned via .lnk (resolvedTargetExes) and centers "+10" without clipping.
    ipcMain.removeHandler('dock:list-tray-icons');
    ipcMain.handle('dock:list-tray-icons', () => ({
      supported: true,
      hasOverflow: true,
      items: [
        { id: 'dup-pinned', name: 'QQ', source: 'resident', x: 0, y: 0, target: 'C:\\Program Files\\Tencent\\QQNT\\QQ.exe', runningHidden: true },
        { id: 'dup-same-1', name: '小黑盒', source: 'taskbar', x: 1760, y: 1060, target: 'C:\\Program Files\\Heybox\\heybox.exe', runningHidden: false },
        { id: 'dup-same-2', name: '小黑盒 - 在线', source: 'resident', x: 0, y: 0, target: 'C:\\Program Files\\Heybox\\heybox.exe', runningHidden: true },
        ...Array.from({ length: 17 }, (_, idx) => ({
          id: `extra-${idx}`,
          name: `后台工具${idx + 1}`,
          source: 'resident',
          x: 0,
          y: 0,
          target: `C:\\Tools\\App${idx + 1}\\tool${idx + 1}.exe`,
          runningHidden: true,
        })),
      ],
    }));
    await js(`(() => {
      items.push({ id: 'pinned-qq-lnk', name: 'QQ', target: 'C:\\\\Users\\\\Demo\\\\Desktop\\\\QQ.lnk', glyph: 'Q', color: 'blue' });
      resolvedTargetExes.set(targetKey('C:\\\\Users\\\\Demo\\\\Desktop\\\\QQ.lnk'), targetKey('C:\\\\Program Files\\\\Tencent\\\\QQNT\\\\QQ.exe'));
      renderDock();
      void refreshDockTray(true);
    })()`);
    await until(() => js('document.querySelector(".dock-tray-more .dock-icon")?.textContent === "+10"'), 'tray deduplicates pinned .lnk and duplicate exe while computing exact +10 overflow');
    const trayMoreLayout = await js(`(() => {
      const btn = document.querySelector('.dock-tray-more .dock-icon');
      const r = btn?.getBoundingClientRect();
      return { text: btn?.textContent, sw: btn?.scrollWidth || 0, cw: btn?.clientWidth || 0, w: Math.round(r?.width || 0) };
    })()`);
    assert.ok(trayMoreLayout.cw > 0 && trayMoreLayout.sw <= trayMoreLayout.cw + 1, `tray +10 button must not overflow/clip: ${JSON.stringify(trayMoreLayout)}`);
    // v0.35.1: Clicking "+10" opens sleek floating glass popover showing ONLY the 10 overflow items (zero duplicates),
    // supports switching between Horizontal / Vertical (with per-app Dock visibility switches & 2-row inline stacks) / Compact 4-col Grid,
    // plus drag-to-reposition + reset.
    await js('document.querySelector(".dock-tray-more .dock-icon").click()');
    await until(() => js('!document.querySelector("#trayProxyPopover").hidden && document.querySelectorAll("#trayProxyList .tray-proxy-item").length === 10'), 'tray +10 popover opens with strictly the 10 overflow items (no inline duplicates)');
    const trayPopMetrics = await js(`(() => {
      const pop = document.querySelector('#trayProxyPopover');
      const more = document.querySelector('.dock-tray-more');
      const pr = pop.getBoundingClientRect();
      const mr = more.getBoundingClientRect();
      const names = [...document.querySelectorAll('#trayProxyList .tray-proxy-name')].map(el => el.textContent);
      return {
        layout: pop.dataset.trayLayout,
        title: document.querySelector('#trayProxyTitle')?.textContent,
        count: document.querySelector('#trayProxyCount')?.textContent,
        first: names[0],
        hasDupInline: names.includes('小黑盒') || names.includes('后台工具1'),
        popW: Math.round(pr.width),
        popH: Math.round(pr.height),
        popCenterX: Math.round(pr.left + pr.width / 2),
        moreCenterX: Math.round(mr.left + mr.width / 2),
        expectedCenterX: Math.round(Math.max(10 + pr.width / 2, Math.min(window.innerWidth - 10 - pr.width / 2, mr.left + mr.width / 2))),
        resetHidden: document.querySelector('#trayProxyResetPos')?.hidden,
      };
    })()`);
    assert.equal(trayPopMetrics.layout, 'horizontal');
    assert.equal(trayPopMetrics.title, '更多托盘');
    assert.equal(trayPopMetrics.count, '10');
    assert.equal(trayPopMetrics.hasDupInline, false, `overflow popover must never duplicate inline Dock tray items: ${JSON.stringify(trayPopMetrics)}`);
    assert.ok(trayPopMetrics.popW <= 468 && trayPopMetrics.popH <= 118, `horizontal tray glass bar must stay sleek and single-row: ${JSON.stringify(trayPopMetrics)}`);
    assert.ok(Math.abs(trayPopMetrics.popCenterX - trayPopMetrics.expectedCenterX) <= 12, `tray popover must anchor cleanly to clamped +10 center: ${JSON.stringify(trayPopMetrics)}`);
    assert.equal(trayPopMetrics.resetHidden, true);
    // Switch to Vertical layout: verifies vertical list with per-app Dock toggles + 2-row inline `.dock-tray-stack` on Dock
    await js('document.querySelector("#trayLayoutVertical").click()');
    await until(() => js('document.querySelector("#trayProxyPopover").dataset.trayLayout === "vertical" && document.querySelectorAll(".dock-tray-stack").length === 4 && document.querySelectorAll(".dock-tray-slot").length === 8'), 'vertical layout stacks 8 inline tray apps into 4 compact 2-row columns');
    const verticalMetrics = await js(`(() => {
      const pop = document.querySelector('#trayProxyPopover');
      const resetBtn = document.querySelector('#trayProxyResetPos');
      const hiddenBtn = document.querySelector('#trayProxyShowHidden');
      const prevReset = resetBtn.hidden;
      const prevHidden = hiddenBtn.hidden;
      resetBtn.hidden = false;
      hiddenBtn.hidden = false;
      const pr = pop.getBoundingClientRect();
      const countRect = document.querySelector('#trayProxyCount').getBoundingClientRect();
      const actionsRect = document.querySelector('.tray-proxy-actions').getBoundingClientRect();
      resetBtn.hidden = prevReset;
      hiddenBtn.hidden = prevHidden;
      const firstToggle = document.querySelector('#trayProxyList .tray-dock-toggle');
      const tr = firstToggle?.getBoundingClientRect();
      return {
        popW: Math.round(pr.width),
        popH: Math.round(pr.height),
        headerGap: Math.round(actionsRect.left - countRect.right),
        actionsInside: actionsRect.right <= pr.right + 1,
        toggleVisible: Boolean(tr && tr.width >= 24 && tr.height >= 14),
        hintVisible: !document.querySelector('#trayProxyHint')?.hidden,
      };
    })()`);
    assert.ok(verticalMetrics.popW <= 320 && verticalMetrics.popH <= 376, `vertical tray popover must stay compact: ${JSON.stringify(verticalMetrics)}`);
    assert.ok(verticalMetrics.headerGap >= 6 && verticalMetrics.actionsInside, `tray popover header badge and all 5 action buttons must never overlap: ${JSON.stringify(verticalMetrics)}`);
    assert.equal(verticalMetrics.toggleVisible, true, 'vertical tray popover exposes live per-app Dock visibility toggles');
    assert.equal(verticalMetrics.hintVisible, true, 'vertical tray popover displays toggle helper hint');
    // Switch to Compact 4-col Grid layout & verify tight grid bounds
    await js('document.querySelector("#trayLayoutGrid").click()');
    await until(() => js('document.querySelector("#trayProxyPopover").dataset.trayLayout === "grid" && document.querySelectorAll(".dock-tray-stack").length === 0'), 'grid layout restores horizontal single-row inline icons and 4-col grid popover');
    const gridMetrics = await js(`(() => {
      const pr = document.querySelector('#trayProxyPopover').getBoundingClientRect();
      return { popW: Math.round(pr.width), popH: Math.round(pr.height) };
    })()`);
    assert.ok(gridMetrics.popW <= 318 && gridMetrics.popH <= 332, `grid tray popover must stay compact: ${JSON.stringify(gridMetrics)}`);
    // Drag header by (-36, -24) and verify position updates & reset button appears, then reset snaps back.
    const dragRes = await js(`(() => {
      const hdr = document.querySelector('#trayProxyHeader');
      const pop = document.querySelector('#trayProxyPopover');
      const more = document.querySelector('.dock-tray-more');
      const before = pop.getBoundingClientRect();
      const hr = hdr.getBoundingClientRect();
      const sx = Math.round(hr.left + 20), sy = Math.round(hr.top + hr.height / 2);
      hdr.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: sx, clientY: sy, bubbles: true }));
      hdr.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, button: 0, clientX: sx - 36, clientY: sy - 24, bubbles: true }));
      hdr.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0, clientX: sx - 36, clientY: sy - 24, bubbles: true }));
      const after = pop.getBoundingClientRect();
      const resetVisible = !document.querySelector('#trayProxyResetPos')?.hidden;
      document.querySelector('#trayProxyResetPos').click();
      const restored = pop.getBoundingClientRect();
      const mr = more.getBoundingClientRect();
      const restoredCenterX = Math.round(restored.left + restored.width / 2);
      const expectedCenterX = Math.round(Math.max(10 + restored.width / 2, Math.min(window.innerWidth - 10 - restored.width / 2, mr.left + mr.width / 2)));
      const resetHiddenAfter = Boolean(document.querySelector('#trayProxyResetPos')?.hidden);
      return {
        dx: Math.round(after.left - before.left),
        dy: Math.round(after.top - before.top),
        resetVisible,
        restoredDx: Math.round(restored.left - before.left),
        restoredAnchorDrift: Math.abs(restoredCenterX - expectedCenterX),
        resetHiddenAfter,
      };
    })()`);
    assert.ok(dragRes.dx <= -10 || dragRes.dy <= -10, `dragging tray popover header must reposition popover: ${JSON.stringify(dragRes)}`);
    assert.equal(dragRes.resetVisible, true, 'reset button appears after custom drag');
    assert.equal(dragRes.resetHiddenAfter, true, 'reset button hides after snapping back to anchor');
    assert.ok(dragRes.restoredAnchorDrift <= 12, `reset button restores anchored X: ${JSON.stringify(dragRes)}`);
    await js('closeAllStatusFlyouts()');
    await until(() => js('document.querySelector("#trayProxyPopover").hidden'), 'tray popover closes cleanly');
    // Verify per-app "Show on Dock" toggle switch in Collapsed drawer mode (pin/unpin individual tray app onto Dock beside ⌃)
    await prefs('(() => { const s = document.querySelector("#dockTrayModeSelect"); s.value = "collapsed"; s.dispatchEvent(new Event("change")); })()');
    await until(() => js('settings.dockTrayMode === "collapsed" && document.querySelectorAll(".dock-tray-folder").length === 1 && document.querySelectorAll("[data-tray-id]").length === 0'), 'collapsed mode initially shows only ⌃ drawer trigger');
    await js('document.querySelector(".dock-tray-folder .dock-icon").click()');
    await until(() => js('!document.querySelector("#trayProxyPopover").hidden && document.querySelectorAll("#trayProxyList .tray-proxy-item").length === 18'), 'collapsed drawer opens with all 18 tray apps');
    await js('document.querySelector("#trayLayoutVertical").click()');
    await js('document.querySelector("#trayProxyList .tray-dock-toggle").click()');
    await until(() => js('document.querySelectorAll("[data-tray-id]").length === 1 && settings.pinnedTrayApps.length === 1'), 'flipping per-app tray switch ON shows that specific app directly on the Dock bar beside ⌃');
    await js('document.querySelector("#trayProxyList .tray-dock-toggle").click()');
    await until(() => js('document.querySelectorAll("[data-tray-id]").length === 0 && settings.pinnedTrayApps.length === 0'), 'flipping per-app tray switch OFF tucks it cleanly back into the drawer');
    await js('setDockTrayLayout("horizontal", { silent: true }); closeAllStatusFlyouts();');
    await prefs('(() => { const s = document.querySelector("#dockTrayModeSelect"); s.value = "expanded"; s.dispatchEvent(new Event("change")); })()');
    await until(() => js('settings.dockTrayMode === "expanded" && settings.dockTrayLayout === "horizontal"'), 'restores expanded horizontal tray defaults for subsequent tests');
    // v0.35.2: Adjustable Tray Icon Size slider (24px-56px, default 36px) scales both horizontal tray icons and vertical 2-row stacked slots live.
    const traySizeBefore = await js(`(() => {
      const icon = document.querySelector('.dock-tray-item .dock-icon');
      return {
        setting: settings.dockTrayIconSize,
        cssVar: getComputedStyle(document.documentElement).getPropertyValue('--tray-icon-size').trim(),
        w: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
      };
    })()`);
    assert.equal(traySizeBefore.setting, 36, 'dockTrayIconSize defaults to 36px');
    assert.equal(traySizeBefore.cssVar, '36px', '--tray-icon-size defaults to 36px');
    await prefs('(() => { const r = document.querySelector("#dockTrayIconSize"); r.value = "48"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockTrayIconSize === 48 && getComputedStyle(document.documentElement).getPropertyValue("--tray-icon-size").trim() === "48px"'), 'dockTrayIconSize slider syncs 48px live to Dock');
    const traySizeHorizontal48 = await js(`(() => {
      const icon = document.querySelector('.dock-tray-item .dock-icon');
      return {
        w: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
        inlineCount: document.querySelectorAll('.dock-tray-item[data-tray-id]').length,
      };
    })()`);
    assert.ok(traySizeHorizontal48.w > traySizeBefore.w + 8, `enlarging tray icon size to 48px must grow horizontal tray button (${traySizeBefore.w}px -> ${traySizeHorizontal48.w}px)`);
    assert.equal(traySizeHorizontal48.inlineCount, 5, 'enlarging horizontal tray icons to 48px must adapt inline count to 5 so +N and clock stay unclipped');
    // Switching to vertical layout while size is 48px (> 36px, equal to current 48px iconSize) engages 1:1 full-size parity with left-side app icons!
    await js('setDockTrayLayout("vertical", { silent: true })');
    await until(() => js('settings.dockTrayLayout === "vertical" && document.documentElement.dataset.trayFullSize === "on" && document.querySelectorAll(".dock-tray-item[data-tray-id]").length === 5 && document.querySelectorAll(".dock-tray-slot").length === 0'), 'vertical layout at main iconSize (48px) enables 1:1 full-size single-row parity with main Dock icons');
    const verticalLargeTask = await js(`(() => {
      const icon = document.querySelector('.dock-tray-item[data-tray-id] .dock-icon');
      const img = icon?.querySelector('img');
      const mainImg = document.querySelector('.dock-item[data-id] .dock-icon img');
      return {
        btnW: icon ? Math.round(icon.getBoundingClientRect().width) : 0,
        imgW: img ? Math.round(img.getBoundingClientRect().width) : 0,
        mainW: mainImg ? Math.round(mainImg.getBoundingClientRect().width) : 0,
      };
    })()`);
    assert.equal(verticalLargeTask.btnW, 48, `full-size tray task button must match main iconSize 48px, got ${JSON.stringify(verticalLargeTask)}`);
    if (verticalLargeTask.imgW > 0 && verticalLargeTask.mainW > 0) {
      assert.equal(verticalLargeTask.imgW, verticalLargeTask.mainW, `full-size tray artwork must match main app icon width 1:1 (${JSON.stringify(verticalLargeTask)})`);
    }
    // Lowering tray icon size back to 36px enters compact 2-row vertical stack, and lowering to 24px shrinks slots further
    await prefs('(() => { const r = document.querySelector("#dockTrayIconSize"); r.value = "36"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockTrayIconSize === 36 && document.documentElement.dataset.trayFullSize === "off" && document.querySelectorAll(".dock-tray-slot").length >= 2'), 'vertical layout at 36px restores compact 2-row tray stack');
    const traySlot36 = await js(`Math.round(document.querySelector('.dock-tray-slot').getBoundingClientRect().width)`);
    await prefs('(() => { const r = document.querySelector("#dockTrayIconSize"); r.value = "24"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockTrayIconSize === 24'), 'shrinks dockTrayIconSize to 24px live');
    const traySlot24 = await js(`Math.round(document.querySelector('.dock-tray-slot').getBoundingClientRect().width)`);
    assert.ok(traySlot36 > traySlot24 + 2, `dockTrayIconSize must scale vertical 2-row stacked tray slots (${traySlot24}px -> ${traySlot36}px)`);
    // Verify frontend Leigod brand alias fallback resolves a missing UIA icon from sibling/library icon.
    const leigodFallbackOk = await js(`(() => {
      const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const saved = libraryItems.slice();
      libraryItems.push({ id: 'lib-leigod', name: '雷神加速器', target: 'C:\\\\Program Files (x86)\\\\LeiGod_Acc\\\\leigod.exe', icon: samplePng });
      const resolved = resolveLocalTrayIcon({ name: '雷神网游加速器', target: '' });
      libraryItems.length = 0;
      libraryItems.push(...saved);
      return resolved === samplePng;
    })()`);
    assert.equal(leigodFallbackOk, true, 'resolveLocalTrayIcon must resolve Leigod UIA label via brand alias fallback');
    await prefs('(() => { const r = document.querySelector("#dockTrayIconSize"); r.value = "36"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await js('setDockTrayLayout("horizontal", { silent: true })');
    await until(() => js('settings.dockTrayIconSize === 36 && settings.dockTrayLayout === "horizontal"'), 'restores 36px horizontal tray default');
    // v0.35.3: In expanded mode with no overflow (<= inline limit) + hidden tray apps, NEVER render a lonely numberless chevron circle on Dock (manage via Dock right-click menu instead).
    const noChevronExpanded = await js(`(async () => {
      const prevHidden = settings.hiddenTrayApps.slice();
      const prevItems = dockTrayItems.slice();
      dockTrayItems = prevItems.slice(0, 6);
      settings.hiddenTrayApps = [trayEntryHideKey(prevItems[5])];
      renderDock();
      const folderCount = document.querySelectorAll('.dock-tray-folder').length;
      const moreCount = document.querySelectorAll('.dock-tray-more').length;
      const anchorEl = document.querySelector('.dock-tray-more, .dock-tray-folder, .dock-tray-stack, .dock-tray-item[data-tray-id]');
      await openTrayProxyPopover({ anchorEl, mode: 'all' });
      const popOpen = !document.querySelector('#trayProxyPopover').hidden;
      closeAllStatusFlyouts();
      settings.hiddenTrayApps = prevHidden;
      dockTrayItems = prevItems;
      renderDock();
      return { folderCount, moreCount, popOpen };
    })()`);
    assert.deepEqual(noChevronExpanded, { folderCount: 0, moreCount: 0, popOpen: true }, 'expanded mode without overflow hides lonely chevron circle while Dock context menu opens tray manager cleanly');
    // v0.32.11: Removing an earlier tray item shifts array indexes; reused DOM nodes MUST still invoke their OWN app (never jumping to the neighbor app!).
    ipcMain.removeHandler('dock:list-tray-icons');
    ipcMain.handle('dock:list-tray-icons', () => ({
      supported: true,
      hasOverflow: false,
      items: [
        { id: 't-leigod', name: 'leigod', pid: 1001, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\Leigod\\leigod.exe', runningHidden: true },
        { id: 't-cross', name: 'CrossDesk', pid: 1002, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\CrossDesk\\CrossDesk.exe', runningHidden: true },
        { id: 't-ev', name: 'Everything', pid: 1003, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\Everything\\Everything.exe', runningHidden: true },
        { id: 't-ls', name: 'Lossless Scaling', pid: 1004, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\LS\\LosslessScaling.exe', runningHidden: true },
      ],
    }));
    await js('void refreshDockTray(true)');
    await until(() => js('[...document.querySelectorAll(".dock-tray-item .dock-label")].map(e=>e.textContent).join(",") === "leigod,CrossDesk,Everything,Lossless Scaling"'), 'initial 4 tray items rendered');
    // Now leigod leaves tray -> CrossDesk shifts from index 1 -> 0, Lossless Scaling shifts from 3 -> 2
    ipcMain.removeHandler('dock:list-tray-icons');
    ipcMain.handle('dock:list-tray-icons', () => ({
      supported: true,
      hasOverflow: false,
      items: [
        { id: 't-cross', name: 'CrossDesk', pid: 1002, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\CrossDesk\\CrossDesk.exe', runningHidden: true },
        { id: 't-ev', name: 'Everything', pid: 1003, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\Everything\\Everything.exe', runningHidden: true },
        { id: 't-ls', name: 'Lossless Scaling', pid: 1004, source: 'resident', x: 0, y: 0, target: 'C:\\Apps\\LS\\LosslessScaling.exe', runningHidden: true },
      ],
    }));
    await js('void refreshDockTray(true)');
    await until(() => js('[...document.querySelectorAll(".dock-tray-item .dock-label")].map(e=>e.textContent).join(",") === "CrossDesk,Everything,Lossless Scaling"'), 'tray items shifted cleanly after leigod exited');
    const beforeClickCount = trayActivations.length;
    await js('document.querySelectorAll(".dock-tray-item .dock-icon")[0].click()');
    await js('document.querySelectorAll(".dock-tray-item .dock-icon")[2].click()');
    await until(() => trayActivations.length >= beforeClickCount + 2, 'reused tray nodes dispatched clicks');
    assert.equal(trayActivations[beforeClickCount].name, 'CrossDesk', 'clicking shifted CrossDesk node MUST activate CrossDesk, NOT Everything');
    assert.equal(trayActivations[beforeClickCount].target, 'C:\\Apps\\CrossDesk\\CrossDesk.exe');
    assert.equal(trayActivations[beforeClickCount + 1].name, 'Lossless Scaling', 'clicking shifted Lossless Scaling node MUST activate Lossless Scaling');
    assert.equal(trayActivations[beforeClickCount + 1].target, 'C:\\Apps\\LS\\LosslessScaling.exe');
    assert.equal(await js('document.querySelector(".dock-tray-item")?.hasAttribute("title")'), false, 'dock tray item omits redundant native HTML title so double tooltips never appear');
    await js(`(() => { items = items.filter(it => it.id !== 'pinned-qq-lnk'); resolvedTargetExes.delete(targetKey('C:\\\\Users\\\\Demo\\\\Desktop\\\\QQ.lnk')); renderDock(); })()`);
    assert.equal(await prefs('Boolean(document.querySelector("#dodgeExcludeAppsInput"))'), true, 'dodge/fullscreen exclusion input is present in settings');
    ipcMain.removeHandler('dock:list-tray-icons');
    ipcMain.handle('dock:list-tray-icons', () => ({ supported: true, hasOverflow: false, items: [] }));
    await js('void refreshDockTray(true)');

    // v0.24.2 / v0.28.0: Theme showcase link inside built-in gallery opens official GitHub Theme Showcase Issue #2.
    await prefs('document.querySelector("#themeGallerySubmitLink").click()');
    await until(() => openedTargets.includes('https://github.com/Mark-shuai/lume-dock-windows/issues/2'), 'Theme Showcase link opens GitHub theme gallery');

    // v0.25.7: Customizable Dock Clock Tile (3 display styles, 5 positions incl. independent floating glass island, radius/size/font/opacity/gap/offsetY sliders, and reset).
    assert.equal(await prefs('document.querySelector("#showDockClockToggle").checked === false && document.querySelector("#dockClockConfig").hidden === true'), true, 'dock clock tile defaults off and hides config section');
    assert.equal(await js('document.querySelector("#dockClockBtn") === null && document.querySelector("#dockFloatClock").hidden === true'), true, 'dock clock tile is absent while disabled');
    await prefs('document.querySelector("#showDockClockToggle").click()');
    await until(() => js('settings.showDockClock === true && Boolean(document.querySelector("#dockRow #dockClockBtn")) && /^\\d{2}:\\d{2}$/.test(document.querySelector("#dockClockTime")?.textContent || "") && Boolean(document.querySelector("#dockClockSub")?.textContent)'), 'enabling dock clock tile renders large HH:MM and date subtext');
    assert.equal(await prefs('!document.querySelector("#dockClockConfig").hidden && document.querySelector("#dockClockGapRow").hidden'), true, 'clock config reveals when enabled and keeps float gap row hidden while inline');
    const clockOrderOk = await js(`(() => {
      const nodes = [...document.querySelectorAll("#dockRow > .dock-item")];
      const lastPinnedIdx = nodes.map((n, i) => (n.dataset.id ? i : -1)).filter(i => i >= 0).pop() ?? -1;
      const clockIdx = nodes.findIndex(n => n.classList.contains("dock-clock-item"));
      return lastPinnedIdx >= 0 && clockIdx === nodes.length - 1 && clockIdx > lastPinnedIdx;
    })()`);
    assert.equal(clockOrderOk, true, 'dock clock tile defaults to far right end of the Dock');
    await prefs('(() => { const set = (id, v) => { const el = document.querySelector("#" + id); el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }; set("dockClockRadius", 0); set("dockClockWidth", 124); set("dockClockHeight", 72); set("dockClockFontSize", 28); set("dockClockOpacity", 0); set("dockClockOffsetY", -8); })()');
    await until(() => js('settings.dockClockRadius === 0 && settings.dockClockWidth === 124 && settings.dockClockHeight === 72 && settings.dockClockFontSize === 28 && settings.dockClockOpacity === 0 && settings.dockClockOffsetY === -8 && document.documentElement.dataset.clockTransparent === "on" && getComputedStyle(document.documentElement).getPropertyValue("--clock-radius").trim() === "0px"'), 'radius, width, height, fontSize, 0% transparency, and vertical offset sync live to Dock');
    await prefs('(() => { const s = document.querySelector("#dockClockPositionSelect"); s.value = "left"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockClockPosition === "left" && document.querySelector("#dockRow > .dock-item")?.classList.contains("dock-clock-item")'), 'switching position to left places clock tile at start of Dock');
    await prefs('(() => { const s = document.querySelector("#dockClockPositionSelect"); s.value = "float-right"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockClockPosition === "float-right" && !document.querySelector("#dockRow .dock-clock-item") && !document.querySelector("#dockFloatClock").hidden && Boolean(document.querySelector("#dockFloatClock #dockClockBtn"))'), 'switching position to float-right detaches clock into independent floating glass block');
    assert.equal(await prefs('!document.querySelector("#dockClockGapRow").hidden'), true, 'float gap slider becomes visible in detached floating mode');
    await prefs('(() => { const g = document.querySelector("#dockClockGap"); g.value = "28"; g.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockClockGap === 28 && getComputedStyle(document.documentElement).getPropertyValue("--clock-gap").trim() === "28px"'), 'float gap slider updates live');
    await js('document.querySelector("#dockFloatClock #dockClockBtn").click()');
    await until(() => js('!document.querySelector("#calendarPopover").hidden'), 'clicking floating dock clock opens mini lunar calendar flyout');
    await js('closeAllStatusFlyouts()');
    await until(() => js('document.querySelector("#calendarPopover").hidden'), 'mini lunar calendar closes cleanly');
    await prefs('(() => { const s = document.querySelector("#dockClockStyleSelect"); s.value = "time-seconds"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockClockStyle === "time-seconds" && /^\\d{2}:\\d{2}:\\d{2}$/.test(document.querySelector("#dockClockTime")?.textContent || "") && !document.querySelector("#dockClockSub")?.classList.contains("is-seconds")'), 'time-seconds renders continuous single-line HH:mm:ss on horizontal Dock');
    await prefs('(() => { const f = document.querySelector("#dockClockFontSelect"); f.value = "neon-led"; f.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockClockFont === "neon-led" && document.documentElement.dataset.clockFont === "neon-led"'), 'clock font preset syncs live to Dock');
    await prefs('(() => { const f = document.querySelector("#dockClockFontSelect"); f.value = "custom"; f.dispatchEvent(new Event("change", { bubbles: true })); const inp = document.querySelector("#dockClockCustomFontInput"); inp.value = "JetBrains Mono;bad"; inp.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockClockFont === "custom" && settings.dockClockCustomFont === "JetBrains Monobad" && document.documentElement.style.getPropertyValue("--clock-custom-font").includes("JetBrains Monobad")'), 'custom clock font sanitizes input and syncs CSS variable');
    await prefs('(() => { const s = document.querySelector("#dockClockStyleSelect"); s.value = "time-only"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockClockStyle === "time-only" && document.querySelector("#dockFloatClock")?.classList.contains("is-style-time-only") && (!document.querySelector("#dockClockSub") || document.querySelector("#dockClockSub").hidden)'), 'time-only style renders extra-large time without subtext');
    await prefs('document.querySelector("#resetDockClock").click()');
    await until(() => js('settings.dockClockPosition === "right" && settings.dockClockStyle === "time-date" && settings.dockClockFont === "system" && settings.dockClockCustomFont === "" && settings.dockClockRadius === 15 && settings.dockClockWidth === 84 && settings.dockClockHeight === 60 && settings.dockClockFontSize === 20 && settings.dockClockOpacity === 42 && settings.dockClockOffsetY === 0 && document.querySelector("#dockFloatClock").hidden === true && Boolean(document.querySelector("#dockRow .dock-clock-item"))'), 'reset button restores all default clock styles, font, and inline right position');
    await prefs('document.querySelector("#showDockClockToggle").click()');
    await until(() => js('settings.showDockClock === false && document.querySelector("#dockClockBtn") === null && document.querySelector("#dockFloatClock").hidden === true'), 'disabling dock clock tile removes it cleanly');

    // v0.26.0 & v0.35.1: 6-tab Settings Studio with switchable Vertical Left Sidebar / Horizontal Top Bar navigation (and intact SVG tab icons), cross-tab search, 3D shelf, etc.
    assert.equal(await prefs('document.querySelectorAll("#settingsTabBar .settings-tab").length'), 6, '6 settings tabs rendered');
    assert.equal(await prefs('document.querySelectorAll("#settingsTabBar .settings-tab svg").length'), 6, 'all 6 settings tabs retain crisp SVG icons after i18n apply');
    const navVerticalCheck = await prefs(`(() => {
      const panel = document.querySelector('#settingsPanel');
      const bar = document.querySelector('#settingsTabBar').getBoundingClientRect();
      const body = document.querySelector('#settingsTabBody').getBoundingClientRect();
      return { layout: panel.dataset.navLayout, verticalGeom: bar.height > bar.width && bar.right <= body.left + 2 };
    })()`);
    assert.equal(navVerticalCheck.layout, 'vertical', 'settings navigation defaults to vertical left sidebar');
    assert.equal(navVerticalCheck.verticalGeom, true, 'vertical sidebar renders left of settings content');
    await prefs('document.querySelector("#settingsNavHorizontalBtn").click()');
    const navHorizontalCheck = await prefs(`(() => {
      const panel = document.querySelector('#settingsPanel');
      const bar = document.querySelector('#settingsTabBar').getBoundingClientRect();
      const body = document.querySelector('#settingsTabBody').getBoundingClientRect();
      return { layout: panel.dataset.navLayout, horizontalGeom: bar.width > bar.height && bar.bottom <= body.top + 4 };
    })()`);
    assert.equal(navHorizontalCheck.layout, 'horizontal', 'clicking horizontal button switches settings nav to top bar');
    assert.equal(navHorizontalCheck.horizontalGeom, true, 'horizontal top bar sits cleanly above settings content');
    await prefs('document.querySelector("#settingsNavVerticalBtn").click()');
    assert.equal(await prefs('document.querySelector("#settingsPanel").dataset.navLayout'), 'vertical', 'clicking vertical button restores left sidebar');
    await prefs('document.querySelector(\'#settingsTabBar [data-tab="motion"]\').click()');
    assert.equal(await prefs('!document.querySelector(\'[data-tab-pane="motion"]\').hidden && document.querySelector(\'[data-tab-pane="appearance"]\').hidden'), true, 'clicking motion tab shows motion pane only');
    await prefs('(() => { const s = document.querySelector("#settingsSearchInput"); s.value = "3D"; s.dispatchEvent(new Event("input", { bubbles: true })); })()');
    assert.equal(await prefs('document.querySelector("#settingsTabBody").classList.contains("is-searching") && document.querySelector("#settingsSearchEmpty").hidden'), true, 'cross-tab search finds matching settings across tabs');
    await prefs('(() => { const s = document.querySelector("#settingsSearchInput"); s.value = ""; s.dispatchEvent(new Event("input", { bubbles: true })); window.selectSettingsTab("appearance"); })()');
    assert.equal(await prefs('!document.querySelector("#settingsTabBody").classList.contains("is-searching") && !document.querySelector(\'[data-tab-pane="appearance"]\').hidden'), true, 'clearing search restores active tab');
    await prefs('document.querySelector(\'[data-preset="shelf-3d-glass"]\').click()');
    await until(() => js('settings.dockShape === "shelf-3d" && document.documentElement.dataset.dockShape === "shelf-3d" && settings.separatorStyle === "glow" && settings.indicatorStyle === "glow-bar"'), '3D shelf preset syncs live to Dock');
    await prefs('(() => { const setSel = (id, v) => { const el = document.querySelector("#" + id); el.value = v; el.dispatchEvent(new Event("change", { bubbles: true })); }; const setRng = (id, v) => { const el = document.querySelector("#" + id); el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); }; setSel("iconColorizeSelect", "mono"); setSel("labelModeSelect", "always"); setSel("hoverEffectSelect", "flip"); setSel("clickEffectSelect", "spin"); setSel("attentionEffectSelect", "shake"); setSel("hoverSoundSelect", "tick"); setSel("dockAlignSelect", "start"); setSel("dockZOrderSelect", "normal"); setRng("dockPaddingX", 26); setRng("dockPaddingY", 18); setRng("dockOffsetX", 40); setRng("dockOffsetY", -16); })()');
    await until(() => js('settings.iconColorize === "mono" && document.documentElement.dataset.iconColorize === "mono" && settings.labelMode === "always" && document.documentElement.dataset.labelMode === "always" && settings.hoverEffect === "flip" && settings.clickEffect === "spin" && settings.attentionEffect === "shake" && settings.hoverSound === "tick" && settings.dockAlign === "start" && settings.dockOffsetX === 40 && settings.dockOffsetY === -16 && settings.dockZOrder === "normal" && settings.dockPaddingX === 26 && settings.dockPaddingY === 18'), 'all v0.26.0 Nexus customization controls sync live to Dock');
    await prefs('document.querySelector("#resetSkinAdvanced").click(); document.querySelector("#resetIconFilters").click(); document.querySelector("#resetHoverMotion").click(); document.querySelector("#resetDockOffset").click(); (() => { const s = document.querySelector("#dockZOrderSelect"); s.value = "topmost"; s.dispatchEvent(new Event("change", { bubbles: true })); const h = document.querySelector("#hoverSoundSelect"); h.value = "off"; h.dispatchEvent(new Event("change", { bubbles: true })); const c = document.querySelector("#clickEffectSelect"); c.value = "bounce"; c.dispatchEvent(new Event("change", { bubbles: true })); const a = document.querySelector("#attentionEffectSelect"); a.value = "badge"; a.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dockShape === "pill" && settings.iconColorize === "none" && settings.labelMode === "hover" && settings.hoverEffect === "magnify" && settings.dockAlign === "center" && settings.dockOffsetX === 0 && settings.dockZOrder === "topmost"'), 'all Nexus resets restore clean defaults');
    // Phase 2 & v0.27.0: All 8 Dock live dashboard widgets (CPU/RAM/Net/Disk/Battery/Volume/Clock/Weather), Sub-Dock strip mode & icon size live sync.
    await prefs('window.selectSettingsTab("modules")');
    await prefs('["dockWidgetCpuToggle","dockWidgetRamToggle","dockWidgetNetToggle","dockWidgetWeatherToggle","dockWidgetBatteryToggle","dockWidgetVolumeToggle","dockWidgetDiskToggle","dockWidgetClockToggle"].forEach(id => document.querySelector("#" + id).click())');
    await until(() => js('settings.dockWidgetCpu && settings.dockWidgetRam && settings.dockWidgetNet && settings.dockWidgetWeather && settings.dockWidgetBattery && settings.dockWidgetVolume && settings.dockWidgetDisk && settings.dockWidgetClock && document.querySelectorAll("#dockRow .dock-widget-item").length === 8 && [...document.querySelectorAll("#dockRow .dock-widget-item img")].every(img => img.src.startsWith("data:image/svg+xml"))'), 'all 8 Dock live widgets render SVG dashboard icons on Dock');
    await prefs('(() => { const s = document.querySelector("#dockWidgetStyleSelect"); s.value = "card"; s.dispatchEvent(new Event("change", { bubbles: true })); const m = document.querySelector("#groupExpandModeSelect"); m.value = "subdock"; m.dispatchEvent(new Event("change", { bubbles: true })); document.querySelector("#groupHoverOpenToggle").click(); const r = document.querySelector("#subDockIconSize"); r.value = "56"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('settings.dockWidgetStyle === "card" && settings.groupExpandMode === "subdock" && settings.groupHoverOpen === true && settings.subDockIconSize === 56 && getComputedStyle(document.documentElement).getPropertyValue("--subdock-icon-size").trim() === "56px"'), 'widget style & Sub-Dock preferences sync live to Dock');
    assert.equal(await prefs('!document.querySelector("#weatherConfig").hidden && !document.querySelector("#subDockIconSizeRow").hidden'), true, 'dependent weather city and Sub-Dock size controls reveal automatically');
    await prefs('["dockWidgetCpuToggle","dockWidgetRamToggle","dockWidgetNetToggle","dockWidgetWeatherToggle","dockWidgetBatteryToggle","dockWidgetVolumeToggle","dockWidgetDiskToggle","dockWidgetClockToggle","groupHoverOpenToggle"].forEach(id => document.querySelector("#" + id).click()); (() => { const s = document.querySelector("#dockWidgetStyleSelect"); s.value = "ring"; s.dispatchEvent(new Event("change", { bubbles: true })); const m = document.querySelector("#groupExpandModeSelect"); m.value = "grid"; m.dispatchEvent(new Event("change", { bubbles: true })); window.selectSettingsTab("appearance"); })()');
    await until(() => js('!settings.dockWidgetCpu && !settings.dockWidgetBattery && !settings.dockWidgetVolume && !settings.dockWidgetDisk && !settings.dockWidgetClock && !settings.dockWidgetWeather && document.querySelectorAll("#dockRow .dock-widget-item").length === 0 && settings.groupExpandMode === "grid" && settings.groupHoverOpen === false'), 'disabling all 8 widgets & Sub-Dock restores clean Dock');

    // v0.27.0 Theme Studio: Live Mini Dock Preview hover compare, Saved Custom Themes CRUD & Day/Night Smart Switcher.
    await prefs('document.querySelector(\'[data-preset="cyber-neon"]\').dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }))');
    assert.equal(await prefs('document.querySelector("#miniPreviewSummary").textContent.includes("赛博霓虹")'), true, 'hovering preset updates live mini preview compare summary');
    await prefs('document.querySelector(\'[data-preset="cyber-neon"]\').dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }))');
    await prefs('document.querySelector("#saveCustomThemeBtn").click()');
    await until(() => prefs('document.querySelectorAll("#savedThemesList .saved-theme-card").length === 1 && document.querySelector("#savedThemesEmpty").hidden'), 'saving custom theme renders saved theme card');
    await prefs('document.querySelector("#autoDayNightThemeToggle").click()');
    assert.equal(await prefs('!document.querySelector("#dayNightThemeConfig").hidden && document.querySelector("#dayThemeIdSelect").options.length >= 16'), true, 'day/night config opens and includes built-in presets plus saved themes');
    await prefs('(() => { const m = document.querySelector("#dayNightModeSelect"); m.value = "schedule"; m.dispatchEvent(new Event("change", { bubbles: true })); })()');
    assert.equal(await prefs('!document.querySelector("#dayNightHoursRow").hidden'), true, 'schedule mode reveals day/night start hour pickers');
    await prefs('document.querySelector("#autoDayNightThemeToggle").click(); document.querySelector("#savedThemesList [data-theme-act=\'delete\']").click();');
    await until(() => prefs('settings.autoDayNightTheme === false && document.querySelectorAll("#savedThemesList .saved-theme-card").length === 0 && !document.querySelector("#savedThemesEmpty").hidden'), 'disabling day/night & deleting saved theme restores clean state');

    // v0.27.0 Per-App Custom Launch Args edit flow in Manage list.
    await prefs('window.selectSettingsTab("apps")');
    await prefs('document.querySelector("#manageList .manage-item .edit-item").click()');
    await until(() => prefs('document.querySelector("#addDialog").open && !document.querySelector("#addArgsField").hidden'), 'edit item dialog opens with launchArgs input');
    await prefs('(() => { const f = document.querySelector("#addForm"); f.elements.launchArgs.value = "--fast-boot"; f.requestSubmit(); })()');
    await until(() => prefs('Boolean(document.querySelector("#manageList .manage-args-pill"))') && js('items.some(i => i.launchArgs === "--fast-boot")'), 'launchArgs saved and synced with badge');
    await prefs('document.querySelector("#manageList .manage-item .edit-item").click(); (() => { const f = document.querySelector("#addForm"); f.elements.launchArgs.value = ""; f.requestSubmit(); window.selectSettingsTab("appearance"); })()');
    await until(() => js('items.every(i => !i.launchArgs)'), 'clearing launchArgs restores clean item');

    // v0.28.0: Built-in Theme Gallery, .zip Icon Pack + Auto-Backup Rollback, Health Check Wizard, Dynamic Island HUD, Drop Shelf & Floating Top Bar Style.
    await prefs('document.querySelector("#openThemeGalleryBtn").click()');
    await until(() => prefs('document.querySelector("#themeGalleryDialog").open && document.querySelectorAll("#themeGalleryGrid .gallery-card").length === 12'), 'built-in theme gallery opens with 12 curated themes');
    await prefs('document.querySelector("#themeGalleryCats [data-cat=\'classic3d\']").click()');
    assert.ok(await prefs('document.querySelectorAll("#themeGalleryGrid .gallery-card").length >= 2'), 'category filter narrows gallery cards');
    await prefs('(() => { const s = document.querySelector("#themeGallerySearch"); s.value = "晶体"; s.dispatchEvent(new Event("input", { bubbles: true })); })()');
    assert.equal(await prefs('document.querySelectorAll("#themeGalleryGrid .gallery-card").length'), 1, 'keyword search narrows to 3D Crystal Shelf');
    await prefs('document.querySelector("#themeGalleryGrid .gallery-card .primary-button").click()');
    await until(() => prefs('!document.querySelector("#themeGalleryDialog").open') && js('settings.dockShape === "shelf-3d" && settings.iconReflection === true'), 'applying gallery theme syncs live to Dock');

    await prefs('window.selectSettingsTab("icons")');
    await prefs('document.querySelector("#importIconPackZipBtn").click()');
    await until(() => prefs('!document.querySelector("#restoreIconPackBtn").hidden && customIconStore.export().length >= 1'), 'zip icon pack applies icons and enables rollback button');
    await prefs('document.querySelector("#restoreIconPackBtn").click()');
    await until(() => prefs('document.querySelector("#restoreIconPackBtn").hidden'), 'one-click icon pack rollback restores prior state cleanly');

    await prefs('window.selectSettingsTab("apps")');
    await prefs('document.querySelector("#runHealthCheckBtn").click()');
    await until(() => prefs('document.querySelector("#healthCheckDialog").open && document.querySelectorAll("#healthCheckList .health-row").length >= 4'), 'health check wizard renders system and local checks');
    await prefs('document.querySelector("#healthCheckDialog [data-close-dialog]").click()');
    await until(() => prefs('!document.querySelector("#healthCheckDialog").open'), 'health check dialog closes cleanly');

    await prefs('window.selectSettingsTab("modules")');
    await prefs('document.querySelector("#showDropShelfToggle").click()');
    await until(() => js('settings.showDropShelf === true && Boolean(document.querySelector(\'[data-system-id="drop-shelf"]\'))'), 'enabling Drop Shelf renders Dock shelf icon');
    await js(`addPathsToDropShelf(['C:\\\\Temp\\\\alpha.txt', 'C:\\\\Temp\\\\beta.png'])`);
    await js(`document.querySelector('#dropShelfButton').click()`);
    await until(() => js('!document.querySelector("#dropShelfPopover").hidden && document.querySelectorAll("#dropShelfList .shelf-row").length === 2'), 'clicking Drop Shelf icon opens popover with 2 staged files');
    await js('document.querySelector("#dropShelfPackZipBtn").click()');
    await until(() => shelfZipCalls.length === 1 && shelfZipCalls[0].length === 2, 'packing Drop Shelf as ZIP sends all staged file paths');
    await js('document.querySelector("#dropShelfClearBtn").click(); closeAllStatusFlyouts();');
    await until(() => js('dropShelfItems.length === 0 && document.querySelector("#dropShelfPopover").hidden'), 'clearing Drop Shelf empties list cleanly');
    await prefs('document.querySelector("#showDropShelfToggle").click()');
    await until(() => js('settings.showDropShelf === false && !document.querySelector(\'[data-system-id="drop-shelf"]\')'), 'disabling Drop Shelf removes Dock shelf icon');

    await js(`(() => {
      const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      mediaState = { available: true, active: true, title: '夜曲', artist: '周杰伦', status: 'Playing', thumbnail: tiny };
      renderMediaBar();
    })()`);
    await until(() => js('!document.querySelector("#dynamicIslandHud").hidden && document.querySelector("#dynamicIslandHud").classList.contains("is-media-playing") && !document.querySelector("#islandArtImg").hidden && document.querySelector("#islandTitle").textContent === "夜曲"'), 'Dynamic Island HUD pops with real album art and animated equalizer');

    // v0.29.0: Dynamic Island 2.0 click-to-expand card + WASAPI audio beat EQ + Floating Desktop Lyrics capsule
    await until(() => js('document.querySelector("#dynamicIslandHud").classList.contains("is-audio-reactive") && document.querySelector("#dynamicIslandHud").style.getPropertyValue("--eq1").endsWith("%")'), 'WASAPI audio meter drives live Dynamic Island EQ bars');
    await js('document.querySelector("#dynamicIslandHud").click()');
    await until(() => js('document.querySelector("#dynamicIslandHud").classList.contains("is-expanded") && !document.querySelector("#islandExpandedDrawer").hidden'), 'clicking Dynamic Island expands big playback card');
    await js('document.querySelector("#islandCollapseBtn").click()');
    await until(() => js('!document.querySelector("#dynamicIslandHud").classList.contains("is-expanded") && document.querySelector("#islandExpandedDrawer").hidden'), 'collapse button shrinks Dynamic Island card');

    await prefs('document.querySelector("#floatingLyricsToggle").click()');
    await until(() => js('settings.floatingLyrics === true && !document.querySelector("#floatingLyricsBar").hidden && document.querySelector("#floatingLyricsText").textContent.includes("夜曲")'), 'floating lyrics capsule renders playing track above Dock');
    await prefs('(() => { const s = document.querySelector("#floatingLyricsSize"); s.value = "22"; s.dispatchEvent(new Event("input", { bubbles: true })); const o = document.querySelector("#floatingLyricsOpacity"); o.value = "70"; o.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => js('getComputedStyle(document.documentElement).getPropertyValue("--flyrics-size").trim() === "22px" && getComputedStyle(document.documentElement).getPropertyValue("--flyrics-opacity").trim() === "0.70"'), 'floating lyrics size & opacity sync live');
    await js('document.querySelector("#floatingLyricsLockBtn").click()');
    await until(() => js('document.querySelector("#floatingLyricsBar").classList.contains("is-locked")'), 'lock button enables click-through mode on floating lyrics');
    await prefs('document.querySelector("#floatingLyricsToggle").click()');
    await until(() => js('settings.floatingLyrics === false && document.querySelector("#floatingLyricsBar").hidden'), 'disabling floating lyrics hides capsule');
    await js('hideDynamicIsland({ immediate: true }); mediaState = { available: false, active: false, title: "", artist: "", status: "Idle" }; renderMediaBar();');

    // v0.29.0: Minimal Desktop Widgets Layer (Clock / Synced Quick Notes / Live Perf)
    await js(`saveQuickNotes([{ id: 'n1', text: '验收 v0.29.0 桌面小组件', done: false }]); recordPerfSample({ supported: true, cpuPercent: 27, memPercent: 58, gpuPercent: 14, netDownBps: 0, netUpBps: 0 });`);
    await prefs('document.querySelector("#desktopWidgetsToggle").click()');
    await until(() => js('settings.desktopWidgets === true && !document.querySelector("#desktopWidgetsLayer").hidden && document.querySelector("#dwidgetNotesList").textContent.includes("验收 v0.29.0") && document.querySelector("#dwidgetCpuVal").textContent === "27%" && document.querySelector("#dwidgetGpuVal").textContent === "14%"'), 'desktop widgets layer renders synced notes and live CPU/RAM/GPU metrics');
    await prefs('document.querySelector("#desktopWidgetsToggle").click()');
    await until(() => js('settings.desktopWidgets === false && document.querySelector("#desktopWidgetsLayer").hidden'), 'disabling desktop widgets hides layer cleanly');

    // v0.29.0: Standalone Clipboard 2.0 Popover (image thumbnail, pin/unpin, filter tabs, clear unpinned)
    await js('void openClipboardPopover()');
    await until(() => js('!document.querySelector("#clipboardPopover").hidden && document.querySelectorAll("#clipboardPopoverList .clip-row").length === 2 && Boolean(document.querySelector("#clipboardPopoverList .clip-thumb"))'), 'Clipboard 2.0 popover renders text and image thumbnail entries');
    await js('document.querySelector("#clipboardPopoverList .clip-row .clip-act-btn[aria-pressed]").click()');
    await until(() => js('document.querySelectorAll("#clipboardPopoverList .clip-row.is-pinned").length === 1'), 'pinning clipboard item marks it pinned');
    await js('document.querySelector(\'#clipboardFilterTabs [data-clip-tab="image"]\').click()');
    await until(() => js('document.querySelectorAll("#clipboardPopoverList .clip-row").length === 1 && Boolean(document.querySelector("#clipboardPopoverList .clip-thumb"))'), 'image tab filters to image entries only');
    await js('document.querySelector(\'#clipboardFilterTabs [data-clip-tab="all"]\').click(); document.querySelector("#clipboardClearUnpinnedBtn").click();');
    await until(() => js('document.querySelectorAll("#clipboardPopoverList .clip-row").length === 1 && document.querySelector("#clipboardPopoverList .clip-row").classList.contains("is-pinned")'), 'clearing unpinned clipboard entries preserves pinned favorites');
    await js('closeAllStatusFlyouts()');

    // v0.29.0: Workspace Layouts, Window Position Snapshots, Global Snap Hotkeys & Clipboard Shortcut
    await prefs('window.selectSettingsTab("position")');
    await prefs('document.querySelector(\'#settingsWsLayoutRow [data-ws-layout="code-browse"]\').click()');
    await until(() => wsLayoutCalls.includes('code-browse'), 'workspace layout button invokes applyWorkspaceLayout IPC');
    await prefs('document.querySelector("#captureSnapshotBtn").click()');
    await until(() => prefs('document.querySelectorAll("#windowSnapshotsList .ws-snapshot-row").length === 1 && document.querySelector("#windowSnapshotsEmpty").hidden'), 'capturing window snapshot adds row to list');
    await prefs('document.querySelector("#windowSnapshotsList .ws-snapshot-row .primary-link").click()');
    await until(() => wsSnapshotRestores.length === 1 && wsSnapshotRestores[0][0].appName === 'VS Code', 'restoring window snapshot passes captured geometry to IPC');
    await prefs('document.querySelectorAll("#windowSnapshotsList .ws-snapshot-row button")[1].click()');
    await until(() => prefs('document.querySelectorAll("#windowSnapshotsList .ws-snapshot-row").length === 0 && !document.querySelector("#windowSnapshotsEmpty").hidden'), 'deleting window snapshot removes row cleanly');
    await prefs('document.querySelector("#winSnapHotkeysToggle").click()');
    await until(() => winSnapHotkeyCalls.includes(true) && js('settings.winSnapHotkeys === true'), 'global snap hotkeys toggle syncs live');
    await prefs('document.querySelector("#winSnapHotkeysToggle").click()');
    await prefs('(() => { const s = document.querySelector("#clipboardShortcutSelect"); s.value = "Alt+V"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => clipShortcutCalls.includes('Alt+V') && js('settings.clipboardShortcut === "Alt+V"'), 'clipboard shortcut select syncs live');
    await prefs('(() => { const s = document.querySelector("#clipboardShortcutSelect"); s.value = ""; s.dispatchEvent(new Event("change", { bubbles: true })); })()');

    // v0.29.0: .lumepack Full Skin Bundle Export & Import (zero personal paths) + Full en-US i18n check
    await prefs('window.selectSettingsTab("appearance")');
    await prefs('document.querySelector(\'[data-preset="cyber-neon"]\').click()');
    await until(() => js('settings.accentColor === "#00F5D4" || settings.glassTexture === "cyber"'), 'cyber-neon preset active before .lumepack export');
    await prefs('document.querySelector("#exportLumePackBtn").click()');
    await until(() => Boolean(mockPackStore && mockPackStore.themeSettings && !JSON.stringify(mockPackStore).includes('C:\\\\Users')), '.lumepack export captures visual bundle without leaking personal paths');
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('document.documentElement.dataset.theme === "light"'), 'switched to light theme before .lumepack import');
    await prefs('document.querySelector("#importLumePackBtn").click()');
    await until(() => js('document.documentElement.dataset.theme === "dark" && settings.glassTexture === "cyber"'), 'importing .lumepack restores exported theme seamlessly');
    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "en-US"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#exportLumePackBtn").textContent === "Export .lumepack" && document.querySelector("#captureSnapshotBtn").textContent === "Save Current Layout"'), 'en-US localization translates v0.29.0 controls cleanly');
    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "zh-CN"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#exportLumePackBtn").textContent === "导出 .lumepack"'), 'switching back to zh-CN restores Chinese labels');

    await prefs('window.selectSettingsTab("modules")');
    await prefs('(() => { const sel = document.querySelector("#topBarStyleSelect"); sel.value = "floating"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.topBarStyle === "floating" && document.documentElement.dataset.topbarStyle === "floating"'), 'floating segmented topBarStyle syncs live');
    await prefs('(() => { const sel = document.querySelector("#topBarStyleSelect"); sel.value = "classic"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');

    // v0.30.0: Desktop Widgets 2.0 (5 cards, interactive inline Todo + checkbox, scale/opacity/lock/reset), Welcome Studio, Community Gallery Sync, Shift-Drag Snap Zones & Multi-Monitor Top Bar
    await prefs('document.querySelector("#desktopWidgetsToggle").click()');
    await until(() => desktopWidgetsWinCalls.includes(true) && js('settings.desktopWidgets === true && !document.querySelector("#desktopWidgetsLayer").hidden'), 'Desktop Widgets 2.0 enables layer and notifies native widgets window');
    await prefs('document.querySelector("#desktopWidgetWeatherToggle").click(); document.querySelector("#desktopWidgetCalendarToggle").click();');
    await until(() => js('!document.querySelector("#dwidgetWeatherCard").hidden && !document.querySelector("#dwidgetCalendarCard").hidden && document.querySelectorAll("#dwidgetCalGrid .dwidget-cal-day").length >= 28'), 'Weather and Mini Calendar desktop cards render live');
    await js('(() => { const inp = document.querySelector("#dwidgetNoteInput"); inp.value = "桌面直敲待办"; document.querySelector("#dwidgetNoteForm").requestSubmit(); })()');
    await until(() => js('readQuickNotes().some(n => n.text === "桌面直敲待办" && !n.done)'), 'inline desktop widget todo form persists new note');
    await js('document.querySelector("#dwidgetNotesList input[type=checkbox]").click()');
    await until(() => js('readQuickNotes().some(n => n.text === "桌面直敲待办" && n.done)'), 'clicking desktop widget checkbox toggles todo completion');
    await prefs('(() => { const s = document.querySelector("#desktopWidgetScale"); s.value = "115"; s.dispatchEvent(new Event("input", { bubbles: true })); const o = document.querySelector("#desktopWidgetOpacity"); o.value = "70"; o.dispatchEvent(new Event("input", { bubbles: true })); document.querySelector("#desktopWidgetsLockedToggle").click(); })()');
    await until(() => js('document.querySelector("#desktopWidgetsLayer").classList.contains("is-widgets-locked") && document.querySelector("#desktopWidgetsLayer").style.getPropertyValue("--dwidget-scale") === "1.15"'), 'widget scale, opacity & lock click-through sync live');
    await prefs('document.querySelector("#resetDesktopWidgetsPosBtn").click(); document.querySelector("#desktopWidgetsLockedToggle").click(); document.querySelector("#desktopWidgetWeatherToggle").click(); document.querySelector("#desktopWidgetCalendarToggle").click(); document.querySelector("#desktopWidgetsToggle").click();');
    await until(() => js('settings.desktopWidgets === false && document.querySelector("#desktopWidgetsLayer").hidden'), 'Desktop Widgets 2.0 cleans up cleanly');

    await prefs('document.querySelector("#topBarAllDisplaysToggle").click()');
    await until(() => topBarAllDisplaysCalls.includes(true) && js('settings.topBarAllDisplays === true'), 'multi-monitor Top Bar toggle syncs live');
    await prefs('document.querySelector("#topBarAllDisplaysToggle").click()');

    await prefs('window.selectSettingsTab("position")');
    await prefs('document.querySelector("#snapZonesToggle").click()');
    await until(() => snapZonesCalls.some(c => c.enabled === true) && js('settings.snapZonesEnabled === true'), 'Shift-drag Glass Snap Zones toggle syncs live');
    await prefs('(() => { const sel = document.querySelector("#snapZonesLayoutSelect"); sel.value = "thirds"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => snapZonesCalls.some(c => c.layout === 'thirds') && js('settings.snapZonesLayout === "thirds"'), 'Snap Zones layout selection syncs live');
    await prefs('document.querySelector("#snapZonesToggle").click()');

    await prefs('window.selectSettingsTab("appearance")');
    await prefs('document.querySelector("#openWelcomeStudioBtn").click()');
    await until(() => prefs('document.querySelector("#welcomeStudioDialog").open'), '30s Welcome Studio dialog opens from Settings');
    await prefs('document.querySelector(\'[data-welcome-style="shelf-3d-glass"]\').click()');
    await until(() => js('settings.dockShape === "shelf-3d"'), 'Welcome Studio live-previews selected 3D shelf style');
    await prefs('document.querySelector("#welcomeNextBtn").click(); document.querySelector("#welcomeModTopBar").checked = false; document.querySelector("#welcomeModClock").checked = false; document.querySelector("#welcomeNextBtn").click(); document.querySelector("#welcomeFinishBtn").click();');
    await until(() => prefs('!document.querySelector("#welcomeStudioDialog").open && localStorage.getItem("lume-dock-welcome-done-v1") === "1"'), 'Welcome Studio finishes cleanly and persists completion flag');

    // v0.32.11 regression: Brand-new first-run Welcome Studio opens directly in the main Dock window;
    // it MUST auto-expand the Dock window (>= 520px) so the dialog is never clipped or click-through deadlocked,
    // allow clicking style cards & finishing smoothly, and collapse the Dock back to resting height on close.
    const preWelcomeDockH = dock.getBounds().height;
    await js('void welcomeStudio.open()');
    await until(async () => (await js('document.querySelector("#welcomeStudioDialog").open')) && dock.getBounds().height >= 520, 'Main-window Welcome Studio auto-expands Dock window before showing modal');
    const welcomeRect = await js('(() => { const r = document.querySelector("#welcomeStudioDialog").getBoundingClientRect(); return { w: r.width, h: r.height, top: r.top, bottom: r.bottom, vh: window.innerHeight }; })()');
    assert.ok(welcomeRect.w >= 360 && welcomeRect.h >= 240, `Main-window Welcome Studio dialog must render at full interactive size, got ${JSON.stringify(welcomeRect)}`);
    assert.ok(welcomeRect.top >= 0 && welcomeRect.bottom <= welcomeRect.vh + 2, `Main-window Welcome Studio dialog must fit inside expanded viewport without clipping, got ${JSON.stringify(welcomeRect)}`);
    await js('document.querySelector("#welcomeStudioDialog [data-welcome-style=\\"win11-acrylic\\"]").click()');
    await until(() => js('settings.glassStyle === "acrylic" && document.documentElement.dataset.theme === "light"'), 'Clicking style card in main-window Welcome Studio updates Dock live without hanging');
    await js('document.querySelector("#welcomeStudioDialog #welcomeSkipBtn").click()');
    await until(async () => (await js('!document.querySelector("#welcomeStudioDialog").open')) && dock.getBounds().height <= Math.max(preWelcomeDockH + 24, 240), 'Closing main-window Welcome Studio collapses Dock window cleanly back to resting height');

    await prefs('document.querySelector("#openThemeGalleryBtn").click()');
    await until(() => prefs('document.querySelector("#themeGalleryDialog").open'), 'Theme Gallery opens for community sync');
    await prefs('document.querySelector("#syncCommunityThemesBtn").click()');
    await until(() => prefs('document.querySelectorAll("#themeGalleryGrid .gallery-card").length === 1 && document.querySelector("#themeGalleryGrid").textContent.includes("深空液态琉璃")'), 'Community online sync fetches and displays GitHub LUME1 theme');
    await prefs('document.querySelector("#themeGalleryDialog [data-close-dialog]").click()');

    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "en-US"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#openWelcomeStudioBtn").textContent === "30s Setup Wizard" && document.querySelector("#syncCommunityThemesBtn").textContent === "Sync Community ↻" && document.querySelector("#generateShareCardBtn").textContent === "Share Poster" && document.querySelector("#timeMachineTitle").textContent === "Offline Config Time Machine (1-Click Rollback)" && document.querySelector("#shortcutStatusTitle").textContent === "Global Shortcuts & Conflict Overview" && document.querySelector("#desktopWidgetSkinSelect option[value=\\"neon\\"]").textContent === "Cyber Neon Edge"'), 'en-US translates v0.30.0 & v0.31.0 controls cleanly');
    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "zh-CN"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');

    // v0.31.0: Offline Config Time Machine (auto & manual snapshots + 1-click rollback), Share Poster Generator, Snap Zones 2.0 Ratio + Shortcut Conflict Overview, Live Synced LRC & Desktop Widgets 2.5 (Vinyl + Pomodoro + 3 Skins)
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('document.documentElement.dataset.theme === "light"'), 'macos-light active before Time Machine test');
    await prefs('document.querySelector("#saveTimeMachineBtn").click()');
    await until(() => prefs('document.querySelectorAll("#timeMachineList .tm-row").length >= 1'), 'manual Time Machine rollback point saved');
    await prefs('document.querySelector(\'[data-preset="cyber-neon"]\').click()');
    await until(() => js('document.documentElement.dataset.theme === "dark" && settings.glassTexture === "cyber"'), 'preset switch mutates theme and records auto-rollback point');
    await prefs('document.querySelector("#timeMachineList .tm-row .primary-link").click()');
    await until(() => js('document.documentElement.dataset.theme === "light"'), '1-click Time Machine restore rolls back to prior theme');

    await prefs('document.querySelector("#generateShareCardBtn").click()');
    await until(() => prefs('document.querySelector("#shareCardDialog").open && document.querySelector("#shareCardCanvas").toDataURL("image/png").length > 2000'), 'Desk Setup Share Poster dialog renders 1200x630 canvas');
    await prefs('(() => { const i = document.querySelector("#shareCardTitleInput"); i.value = "极光液态桌搭"; i.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await prefs('document.querySelector("#saveShareCardPngBtn").click()');
    await until(() => shareCardSaveCalls.length === 1 && shareCardSaveCalls[0].name === '极光液态桌搭' && shareCardSaveCalls[0].len > 2000, 'saving Share Poster invokes native saveShareCardPng IPC with PNG payload');
    await prefs('document.querySelector("#shareCardDialog [data-close-dialog]").click()');
    await until(() => prefs('!document.querySelector("#shareCardDialog").open'), 'Share Poster dialog closes cleanly');

    await prefs('window.selectSettingsTab("position")');
    await until(() => prefs('document.querySelectorAll("#shortcutStatusList .shortcut-status-row").length === 5 && Boolean(document.querySelector("#shortcutStatusList .shortcut-pill.is-conflict")) && Boolean(document.querySelector("#shortcutStatusList .shortcut-pill.is-registered"))'), 'Global Shortcut Overview renders 5 groups with Active and Conflict pills');
    await prefs('document.querySelector("#snapZonesToggle").click()');
    await prefs('(() => { const sel = document.querySelector("#snapZonesLayoutSelect"); sel.value = "ultrawide-3"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#snapZonesRatioRow").hidden === true') && snapZonesCalls.some(c => c.layout === 'ultrawide-3'), 'ultrawide-3 hides ratio slider and syncs layout');
    await prefs('(() => { const sel = document.querySelector("#snapZonesLayoutSelect"); sel.value = "stack-2"; sel.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#snapZonesRatioRow").hidden === false'), 'stack-2 reveals custom ratio slider');
    await prefs('(() => { const r = document.querySelector("#snapZonesRatio"); r.value = "55"; r.dispatchEvent(new Event("input", { bubbles: true })); })()');
    await until(() => snapZonesCalls.some(c => c.layout === 'stack-2' && c.ratio === 55) && js('settings.snapZonesRatio === 55'), 'custom Snap Zones ratio syncs live to native overlay');
    await prefs('document.querySelector("#snapZonesToggle").click()');

    await prefs('window.selectSettingsTab("modules")');
    await prefs('document.querySelector("#floatingLyricsToggle").click(); document.querySelector("#onlineLyricsEnabledToggle").click();');
    await prefs('document.querySelector("#desktopWidgetsToggle").click(); document.querySelector("#desktopWidgetMediaToggle").click(); document.querySelector("#desktopWidgetPomoToggle").click();');
    await prefs('(() => { const sk = document.querySelector("#desktopWidgetSkinSelect"); sk.value = "neon"; sk.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await js(`(() => {
      const tiny = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      mediaState = { available: true, active: true, title: '七里香', artist: '周杰伦', status: 'Playing', thumbnail: tiny, positionMs: 4200, durationMs: 220000, sampledAtMs: Date.now() };
      renderMediaBar();
      void syncLyricsForCurrentTrack({ force: true });
    })()`);
    await until(() => js('document.querySelector("#floatingLyricsText").textContent.includes("第二句高潮实时歌词") && !document.querySelector("#floatingLyricsNext").hidden && document.querySelector("#floatingLyricsNext").textContent.includes("第三句尾声歌词")'), '2-line synced LRC Floating Lyrics renders active and upcoming lines from SMTC timeline');
    await until(() => js('document.querySelector("#desktopWidgetsLayer").dataset.widgetSkin === "neon" && !document.querySelector("#dwidgetMediaCard").hidden && document.querySelector("#dwidgetMediaLyric").textContent.includes("第二句高潮实时歌词") && !document.querySelector("#dwidgetPomoCard").hidden'), 'Desktop Widgets 2.5 renders neon skin, Vinyl Media card with synced lyric & Pomodoro card');
    await js('document.querySelector("#dwidgetPomoToggle").click()');
    await until(() => js('document.querySelector("#dwidgetPomoState").textContent === "专注中"'), 'clicking Pomodoro card starts live countdown');
    await js('document.querySelector("#dwidgetPomoReset").click(); hideDynamicIsland({ immediate: true }); mediaState = { available: false, active: false, title: "", artist: "", status: "Idle" }; renderMediaBar();');
    await prefs('(() => { const sk = document.querySelector("#desktopWidgetSkinSelect"); sk.value = "glass"; sk.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await prefs('document.querySelector("#desktopWidgetMediaToggle").click(); document.querySelector("#desktopWidgetPomoToggle").click(); document.querySelector("#desktopWidgetsToggle").click(); document.querySelector("#onlineLyricsEnabledToggle").click(); document.querySelector("#floatingLyricsToggle").click();');
    await until(() => js('settings.desktopWidgets === false && settings.floatingLyrics === false'), 'v0.31.0 lyrics & widgets clean up cleanly');

    // v0.32.0: Control Center Audio Output Switcher, Dock Music Aurora Bar, Presentation / Recording Shield, Workspace Scenes Engine & en-US i18n
    await js('void toggleVolumeFlyout()');
    await until(() => js('!document.querySelector("#volumePopover").hidden && !document.querySelector("#ccAudioDevicesWrap").hidden && document.querySelectorAll("#ccAudioDeviceList .cc-audio-dev-btn").length === 2'), 'Control Center renders Audio Output Switcher devices');
    await js('document.querySelectorAll("#ccAudioDeviceList .cc-audio-dev-btn")[1].click()');
    await until(() => audioDeviceSwitchCalls.includes('hp-2') && js('document.querySelectorAll("#ccAudioDeviceList .cc-audio-dev-btn")[1].classList.contains("is-active")'), 'clicking Audio Output Switcher switches default device live');
    await js('closeAllStatusFlyouts()');

    await prefs('document.querySelector("#audioReactiveDockToggle").click()');
    await js(`(() => { mediaState = { available: true, active: true, title: 'Aurora Beat', artist: 'Lume', status: 'Playing' }; renderMediaBar(); })()`);
    await until(() => js('settings.audioReactiveDock === true && document.documentElement.dataset.audioReactiveDock === "on" && document.querySelector("#dock").classList.contains("is-aurora-playing")'), 'Dock bottom Music Aurora Bar activates on playback');

    await prefs('document.querySelector("#floatingLyricsToggle").click(); document.querySelector("#presentationModeToggle").click();');
    await until(() => js('settings.presentationMode === true && document.documentElement.dataset.presentationMode === "on" && document.querySelector("#floatingLyricsBar").hidden && document.querySelector("#dynamicIslandHud").hidden'), 'Presentation Shield hides floating lyrics and Dynamic Island');
    await prefs('document.querySelector("#presentationModeToggle").click(); document.querySelector("#floatingLyricsToggle").click(); document.querySelector("#audioReactiveDockToggle").click();');
    await js('mediaState = { available: false, active: false, title: "", artist: "", status: "Idle" }; renderMediaBar();');
    await until(() => js('settings.presentationMode === false && settings.audioReactiveDock === false && !document.querySelector("#dock").classList.contains("is-aurora-playing")'), 'disabling Presentation Shield and Aurora Bar restores clean state');

    await prefs('window.selectSettingsTab("position")');
    await prefs('document.querySelector("#toggleSceneComposerBtn").click()');
    await until(() => prefs('!document.querySelector("#workspaceSceneForm").hidden && document.querySelectorAll("#wsSceneTargetPicker .ws-scene-chip").length >= 1'), 'Workspace Scene composer opens with pinned app chips');
    await prefs('(() => { document.querySelector("#wsSceneNameInput").value = "全栈写码台"; document.querySelector("#workspaceSceneForm").requestSubmit(); })()');
    await until(() => prefs('document.querySelectorAll("#workspaceScenesList .ws-scene-row").length === 1 && document.querySelector("#workspaceScenesEmpty").hidden'), 'saving Workspace Scene adds row to list');
    await prefs('document.querySelector("#workspaceScenesList .ws-scene-row .primary-link").click()');
    await until(() => workspaceSceneCalls.length === 1 && workspaceSceneCalls[0].targets.length >= 1, 'launching Workspace Scene invokes dock:run-workspace-scene IPC');
    await prefs('document.querySelectorAll("#workspaceScenesList .ws-scene-row button")[1].click()');
    await until(() => prefs('document.querySelectorAll("#workspaceScenesList .ws-scene-row").length === 0 && !document.querySelector("#workspaceScenesEmpty").hidden'), 'deleting Workspace Scene cleans list');

    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "en-US"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => prefs('document.querySelector("#workspaceScenesTitle").textContent === "One-Click Workspace Scenes (Launch + Snap)" && document.querySelector("#dockClockFontSelect option[value=\\"neon-led\\"]").textContent === "Cyber Neon LED"'), 'en-US translates v0.32.0 controls cleanly');
    await prefs('(() => { const l = document.querySelector("#languageSelect"); l.value = "zh-CN"; l.dispatchEvent(new Event("change", { bubbles: true })); })()');

    // v0.35.5 Route A: Upgraded Settings Search (Ctrl+F, Clear button, count pill, <mark> highlight) & Unified Glass Confirm Dialog
    const searchUpgradeRes = await prefs(`(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', ctrlKey: true, bubbles: true, cancelable: true }));
      const inp = document.querySelector('#settingsSearchInput');
      const focused = document.activeElement === inp;
      inp.value = '倒影';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      const marksDuring = document.querySelectorAll('#settingsTabBody mark.settings-search-mark').length;
      const clearVisible = !document.querySelector('#settingsSearchClear')?.hidden;
      const countText = document.querySelector('#settingsSearchCount')?.textContent || '';
      document.querySelector('#settingsSearchClear').click();
      const marksAfter = document.querySelectorAll('#settingsTabBody mark.settings-search-mark').length;
      const clearHiddenAfter = Boolean(document.querySelector('#settingsSearchClear')?.hidden);
      return { focused, marksDuring, clearVisible, countText, marksAfter, clearHiddenAfter, valueAfter: inp.value };
    })()`);
    assert.equal(searchUpgradeRes.focused, true, 'Ctrl+F must focus #settingsSearchInput');
    assert.ok(searchUpgradeRes.marksDuring >= 1, `Settings search must highlight matched keywords: ${JSON.stringify(searchUpgradeRes)}`);
    assert.equal(searchUpgradeRes.clearVisible, true, 'clear button must appear when query is non-empty');
    assert.ok(searchUpgradeRes.countText.length > 0, 'result count pill must populate during search');
    assert.equal(searchUpgradeRes.marksAfter, 0, 'clearing search must unwrap all <mark> nodes cleanly');
    assert.equal(searchUpgradeRes.clearHiddenAfter, true, 'clear button must hide once cleared');
    assert.equal(searchUpgradeRes.valueAfter, '', 'input value must clear');

    const confirmRes = await prefs(`(async () => {
      const p1 = window.lumeConfirm({ title: '危险确认测试', message: '确认执行测试操作？', confirmText: '确认执行', danger: true });
      await new Promise(r => setTimeout(r, 30));
      const dlg = document.querySelector('#glassConfirmDialog');
      const openedDanger = Boolean(dlg?.open && document.querySelector('#glassConfirmOkBtn')?.classList.contains('is-danger'));
      document.querySelector('#glassConfirmCancelBtn').click();
      const r1 = await p1;
      const p2 = window.lumeConfirm({ title: '普通确认', message: '确认继续？', danger: false });
      await new Promise(r => setTimeout(r, 30));
      document.querySelector('#glassConfirmOkBtn').click();
      const r2 = await p2;
      return { openedDanger, r1, r2, closedAfter: !dlg?.open };
    })()`);
    assert.deepEqual(confirmRes, { openedDanger: true, r1: false, r2: true, closedAfter: true }, 'Unified Glass Confirm Dialog resolves cancel/ok cleanly without blocking');

    // v0.32.9: Elevated relaunch & silent high-privilege ONLOGON autostart UI + UAC cancel rollback
    await prefs('window.selectSettingsTab("position")');
    await until(() => prefs('document.querySelector("#privilegeStatusBadge")?.textContent === "普通权限" && !document.querySelector("#relaunchElevatedBtn")?.hidden && !document.querySelector("#launchElevatedToggle")?.disabled'), 'privilege controls hydrate in non-elevated Windows mode');
    mockCancelNextAutostartUac = true;
    await prefs('document.querySelector("#launchElevatedToggle").click()');
    await until(() => privilegeConfigureCalls.some(c => c.interactive && c.elevated) && prefs('document.querySelector("#launchElevatedToggle").checked === false'), 'UAC cancel reverts launchElevated toggle cleanly');
    await prefs('document.querySelector("#launchElevatedToggle").click()');
    await until(() => prefs('document.querySelector("#launchElevatedToggle").checked === true && document.querySelector("#launchToggle").checked === true && settings.launchElevated === true && settings.launch === true'), 'accepting UAC enables silent elevated autostart and launchToggle together');
    await prefs('document.querySelector("#relaunchElevatedBtn").click()');
    await until(() => relaunchElevatedCalls.length === 1 && relaunchElevatedCalls[0].openSettings === true, 'relaunchElevated button invokes elevated relaunch IPC');
    mockPrivilegeState = { supported: true, isElevated: true, autostartEnabled: true, autostartElevated: true };
    await prefs('void loadPrivilegeStatus()');
    await until(() => prefs('document.querySelector("#privilegeStatusBadge").textContent === "管理员运行中" && document.querySelector("#privilegeStatusBadge").classList.contains("is-elevated") && document.querySelector("#relaunchElevatedBtn").hidden === true'), 'elevated runtime shows green admin badge and hides relaunch button');
    // Restore clean non-elevated state before subsequent reload assertions
    await prefs('document.querySelector("#launchToggle").click()');
    await until(() => prefs('settings.launch === false && settings.launchElevated === false && document.querySelector("#launchElevatedToggle").checked === false'), 'disabling launchToggle clears elevated autostart cleanly');

    await prefs('window.selectSettingsTab("appearance")');
    await prefs('document.querySelector(\'[data-preset="macos-light"]\').click()');
    await until(() => js('document.documentElement.dataset.theme === "light" && settings.dockShape === "pill" && settings.iconReflection === false'), 'restored macos-light cleanly before screenshot');

    // v0.33.2 + Route AF: Built-in Windhawk Styler Glass Config panel defaults OFF, lazy-loads windhawk-styler.js on expand, & renders live Win11 Start Menu + Notification/Calendar YAML/JSON
    assert.equal(await prefs('typeof window.windhawkStyler'), 'undefined', 'Settings boot must lazy-load windhawk-styler.js until #windhawkFold is expanded');
    await prefs('(() => { const f = document.querySelector("#windhawkFold"); if (f) f.open = true; })()');
    await until(() => prefs('Boolean(window.windhawkStyler?.buildWindhawkBundle) && (document.querySelector("#windhawkConfigPreview")?.textContent || "").includes("Border#AcrylicBorder")'), 'expanding #windhawkFold lazy-loads windhawk-styler.js and renders YAML preview');
    const whInitial = await prefs(`(() => ({
      startChecked: document.querySelector('#windhawkStartMenuSyncToggle')?.checked,
      notifChecked: document.querySelector('#windhawkNotifCenterSyncToggle')?.checked,
      preset: document.querySelector('#windhawkGlassPresetSelect')?.value,
      preview: document.querySelector('#windhawkConfigPreview')?.textContent || '',
      meta: document.querySelector('#windhawkPaletteMeta')?.textContent || '',
    }))()`);
    assert.equal(whInitial.startChecked, false, 'Windhawk Start Menu sync defaults OFF');
    assert.equal(whInitial.notifChecked, false, 'Windhawk Notification Center sync defaults OFF');
    assert.equal(whInitial.preset, 'follow-dock', 'Windhawk preset defaults to follow-dock');
    assert.match(whInitial.preview, /Border#AcrylicBorder/, 'Start Menu YAML includes Win11 24H2/25H2 AcrylicBorder target');
    assert.match(whInitial.preview, /<WindhawkBlur /, 'Start Menu YAML includes WindhawkBlur brush');
    assert.match(whInitial.meta, /浅色皮肤/, 'Palette meta tracks active macos-light theme');

    await prefs('document.querySelector("#windhawkTabNotif").click()');
    const whNotifYaml = await prefs('document.querySelector("#windhawkConfigPreview").textContent');
    assert.match(whNotifYaml, /Grid#NotificationCenterGrid/, 'Notification Center YAML styles NotificationCenterGrid');
    assert.match(whNotifYaml, /Grid#CalendarCenterGrid/, 'Notification Center YAML styles CalendarCenterGrid');
    assert.match(whNotifYaml, /FocusSessionControl > Grid#FocusGrid/, 'Notification Center YAML styles Focus timer bar');

    await prefs('document.querySelector("#windhawkFmtJson").click()');
    const whNotifJsonRaw = await prefs('document.querySelector("#windhawkConfigPreview").textContent');
    const whNotifJson = JSON.parse(whNotifJsonRaw);
    assert.equal(whNotifJson['controlStyles[0].target'], 'Grid#NotificationCenterGrid', 'Windhawk JSON tab outputs valid flat Windhawk Advanced JSON');
    await prefs('document.querySelector("#windhawkFmtYaml").click(); document.querySelector("#windhawkTabStart").click(); const f = document.querySelector("#windhawkFold"); if (f) f.open = false;');

    // v0.33.3: GitHub update acceleration channel defaults to auto and syncs between Settings & Update Dialog
    await prefs('window.selectSettingsTab("position")');
    const mirrorDefault = await prefs(`(() => ({
      settingsVal: document.querySelector('#settingsUpdateMirrorSelect')?.value,
      dialogVal: document.querySelector('#updateMirrorSelect')?.value,
      customHidden: document.querySelector('#settingsUpdateCustomMirrorRow')?.hidden,
    }))()`);
    assert.equal(mirrorDefault.settingsVal, 'auto', 'updateMirrorMode defaults to auto');
    assert.equal(mirrorDefault.dialogVal, 'auto', 'updateDialog mirror select syncs with auto');
    assert.equal(mirrorDefault.customHidden, true, 'custom mirror input stays hidden until custom is chosen');
    await prefs(`(() => {
      const sel = document.querySelector('#settingsUpdateMirrorSelect');
      sel.value = 'custom';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    assert.equal(await prefs('document.querySelector("#settingsUpdateCustomMirrorRow").hidden === false && document.querySelector("#updateMirrorSelect").value === "custom"'), true, 'selecting custom reveals prefix input and syncs dialog');
    await prefs(`(() => {
      const sel = document.querySelector('#settingsUpdateMirrorSelect');
      sel.value = 'auto';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await prefs('window.selectSettingsTab("appearance")');

    // v0.35.6 Route B E2E: #6 tear-off removal + Undo toast, #7 desktop icon toggles default OFF, #8 hover preview per-app mute, #9 drag-drop Dock bg & custom icon
    const routeBDefaults = await prefs(`(() => ({
      presHide: document.querySelector('#presentationHideDesktopIconsToggle')?.checked,
      dblClick: document.querySelector('#desktopDblClickToggleIconsToggle')?.checked,
      hasBgDrop: Boolean(document.querySelector('#dockBgImageDropZone')),
    }))()`);
    assert.deepEqual(routeBDefaults, { presHide: false, dblClick: false, hasBgDrop: true }, 'Route B desktop icon toggles default OFF and bg dropzone exists');

    // #6: Pointer tear-off drag past 68px arms danger hint, pointerup unpins + shows Undo toast, clicking Undo restores exact item & index
    const tearRes = await js(`(() => {
      const targetEl = dockRow.querySelector('.dock-item[data-id]');
      const targetId = targetEl.dataset.id;
      const beforeCount = items.length;
      const beforeIndex = items.findIndex(e => e.id === targetId);
      const r = targetEl.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      targetEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 41, clientX: cx, clientY: cy }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 41, clientX: cx, clientY: cy - 12 }));
      const rowTop = dockRow.getBoundingClientRect().top;
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 41, clientX: cx, clientY: Math.round(rowTop - 92) }));
      const armed = targetEl.classList.contains('is-tear-off') && !document.querySelector('#dropHint').hidden && document.querySelector('#dropHint').classList.contains('is-tear-off');
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 41, clientX: cx, clientY: Math.round(rowTop - 92) }));
      const afterRemoveCount = items.length;
      const removedGone = !items.some(e => e.id === targetId);
      const undoBtn = document.querySelector('#toast.show.has-action .toast-action');
      const hasUndo = Boolean(undoBtn);
      undoBtn?.click();
      const afterUndoCount = items.length;
      const restoredIdx = items.findIndex(e => e.id === targetId);
      return { armed, beforeCount, afterRemoveCount, removedGone, hasUndo, afterUndoCount, beforeIndex, restoredIdx };
    })()`);
    assert.equal(tearRes.armed, true, 'dragging pinned icon 92px above Dock must arm tear-off pill');
    assert.equal(tearRes.afterRemoveCount, tearRes.beforeCount - 1, 'releasing armed tear-off icon removes it from Dock');
    assert.equal(tearRes.removedGone, true, 'removed item disappears immediately');
    assert.equal(tearRes.hasUndo, true, 'interactive Undo button appears inside toast');
    assert.equal(tearRes.afterUndoCount, tearRes.beforeCount, 'clicking Undo restores item count');
    assert.equal(tearRes.restoredIdx, tearRes.beforeIndex, 'clicking Undo restores exact original index');

    // #8: Hover window preview popover renders single-app Mute button beside Close button and toggles mute state without closing popover
    let mockMuteState = false;
    const mockMuteCalls = [];
    ipcMain.removeHandler('dock:list-audio-sessions');
    ipcMain.removeHandler('dock:set-app-audio-volume');
    ipcMain.handle('dock:list-audio-sessions', () => ({
      supported: true,
      sessions: [{ pid: 4321, name: 'DemoPlayer', exeName: 'demoplayer.exe', percent: 80, muted: mockMuteState, active: true }],
    }));
    ipcMain.handle('dock:set-app-audio-volume', (_ev, args) => {
      mockMuteCalls.push(args);
      mockMuteState = Boolean(args?.muted);
      return {
        supported: true,
        sessions: [{ pid: 4321, name: 'DemoPlayer', exeName: 'demoplayer.exe', percent: 80, muted: mockMuteState, active: true }],
      };
    });
    const muteRes = await js(`(async () => {
      clearInterval(windowsTimer);
      windowsTimer = null;
      const fakeGroup = {
        exeKey: 'demoplayer.exe',
        appName: 'DemoPlayer',
        windows: [{ hwnd: '9001', pid: 4321, title: 'Demo Video - 1080p', active: true, minimized: false, topmost: false, opacity: 100 }],
      };
      try {
        openWindowsByExe.set('demoplayer.exe', fakeGroup);
        windowPopoverState = { exeKey: 'demoplayer.exe', name: 'DemoPlayer', target: null, launchArgs: '', itemId: null, article: dockRow.querySelector('.dock-item') };
        windowPopover.hidden = false;
        renderWindowPopover(fakeGroup);
        await new Promise(r => setTimeout(r, 120));
        const btn = windowPopoverList.querySelector('.window-row-mute');
        const visibleBefore = Boolean(btn && !btn.hidden);
        const pressedBefore = btn?.getAttribute('aria-pressed');
        btn?.click();
        await new Promise(r => setTimeout(r, 80));
        const pressedAfter = btn?.getAttribute('aria-pressed');
        const isMutedClass = Boolean(btn?.classList.contains('is-muted'));
        const stillOpen = !windowPopover.hidden;
        closeWindowPopover();
        return { visibleBefore, pressedBefore, pressedAfter, isMutedClass, stillOpen };
      } finally {
        openWindowsByExe.delete('demoplayer.exe');
        syncRunningTimer();
      }
    })()`);
    assert.equal(muteRes.visibleBefore, true, 'window preview card reveals mute button when matching audio session exists');
    assert.equal(muteRes.pressedBefore, 'false', 'mute button starts unmuted');
    assert.equal(muteRes.pressedAfter, 'true', 'clicking mute button sets aria-pressed=true');
    assert.equal(muteRes.isMutedClass, true, 'clicking mute button applies crimson .is-muted state');
    assert.equal(muteRes.stillOpen, true, 'clicking mute button keeps preview popover open');
    assert.equal(mockMuteCalls.length, 1, 'setAppAudioVolume invoked once');
    assert.equal(mockMuteCalls[0].pid, 4321);
    assert.equal(mockMuteCalls[0].muted, true);

    // #9 + Route D5: Drag-and-drop PNG image onto #dockBgImageDropZone stores heavy Base64 in dedicated media-assets key while keeping hot settings JSON slim
    const bgDropRes = await prefs(`(async () => {
      const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bytes], 'skin.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const zone = document.querySelector('#dockBgImageDropZone');
      zone.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const highlighted = zone.classList.contains('is-drop-ready');
      zone.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await new Promise(r => setTimeout(r, 140));
      const applied = Boolean(settings.dockBgImage && settings.dockBgImage.startsWith('data:image/'));
      const hotSaved = JSON.parse(localStorage.getItem('lume-dock-settings-v1') || '{}');
      const mediaSaved = JSON.parse(localStorage.getItem('lume-dock-media-assets-v1') || '{}');
      const slimHot = !('dockBgImage' in hotSaved);
      const storedInMedia = typeof mediaSaved.dockBgImage === 'string' && mediaSaved.dockBgImage.startsWith('data:image/');
      document.querySelector('#dockBgImageClearBtn')?.click();
      await new Promise(r => setTimeout(r, 80));
      const mediaAfterClear = JSON.parse(localStorage.getItem('lume-dock-media-assets-v1') || '{}');
      return { highlighted, applied, slimHot, storedInMedia, cleared: settings.dockBgImage === '' && !mediaAfterClear.dockBgImage };
    })()`);
    assert.equal(bgDropRes.highlighted, true, 'dragging image over #dockBgImageDropZone highlights .is-drop-ready');
    assert.equal(bgDropRes.applied, true, 'dropping PNG onto #dockBgImageDropZone applies dockBgImage');
    assert.equal(bgDropRes.slimHot, true, 'heavy dockBgImage Base64 must be stripped out of hot lume-dock-settings-v1 key');
    assert.equal(bgDropRes.storedInMedia, true, 'heavy dockBgImage Base64 must be stored in dedicated lume-dock-media-assets-v1 key');
    assert.equal(bgDropRes.cleared, true, 'clearing dockBgImage restores clean state in memory and media storage');

    // #9b: Drag-and-drop PNG image onto #iconDialog replaces custom icon immediately
    const iconDropRes = await prefs(`(async () => {
      const sampleItem = items.find(e => e.type !== 'separator');
      await iconEditor.open(sampleItem);
      const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
      const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bytes], 'custom.png', { type: 'image/png' });
      const dt = new DataTransfer();
      dt.items.add(file);
      const dlg = document.querySelector('#iconDialog');
      const dz = document.querySelector('#iconDropZone');
      dlg.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
      const highlighted = dz.classList.contains('is-drop-ready');
      dlg.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      await new Promise(r => setTimeout(r, 140));
      const stored = Boolean(customIconStore.get(sampleItem));
      document.querySelector('#resetCustomIcon')?.click();
      dlg.close();
      return { highlighted, stored, restored: !customIconStore.get(sampleItem) };
    })()`);
    assert.equal(iconDropRes.highlighted, true, 'dragging image over #iconDialog highlights #iconDropZone');
    assert.equal(iconDropRes.stored, true, 'dropping PNG onto #iconDialog stores custom icon');
    assert.equal(iconDropRes.restored, true, 'resetting custom icon cleans up test fixture');

    // Route C (v0.35.7): Modules anchor bar, slider modified dot + dblclick reset, per-tab reset with Undo, and hideDockBackground mutual-exclusion dimming
    stage = 'route-c-ux';
    const routeCAnchorRes = await prefs(`(() => {
      document.querySelector('#settingsTabBar button[data-tab="modules"]').click();
      const bar = document.querySelector('#modulesAnchorBar');
      const btns = bar ? [...bar.querySelectorAll('.modules-anchor-btn')] : [];
      const jumpBtn = bar?.querySelector('[data-jump-target="launcherStyleTitle"]');
      jumpBtn?.click();
      const targetSec = document.querySelector('#launcherStyleTitle')?.closest('.material-section');
      return {
        btnCount: btns.length,
        activeMarked: Boolean(jumpBtn?.classList.contains('is-active')),
        sectionFlashed: Boolean(targetSec?.classList.contains('section-jump-flash')),
      };
    })()`);
    assert.equal(routeCAnchorRes.btnCount, 5, 'modules anchor bar must render 5 quick-jump pills');
    assert.equal(routeCAnchorRes.activeMarked, true, 'clicking modules anchor marks pill active');
    assert.equal(routeCAnchorRes.sectionFlashed, true, 'clicking modules anchor flashes destination section');

    const routeCSliderRes = await prefs(`(async () => {
      document.querySelector('#settingsTabBar button[data-tab="icons"]').click();
      const prevIconSize = settings.iconSize;
      const sizeEl = document.querySelector('#iconSize');
      const gapEl = document.querySelector('#iconGap');
      sizeEl.value = '76';
      sizeEl.dispatchEvent(new Event('input', { bubbles: true }));
      sizeEl.dispatchEvent(new Event('change', { bubbles: true }));
      gapEl.value = '18';
      gapEl.dispatchEvent(new Event('input', { bubbles: true }));
      gapEl.dispatchEvent(new Event('change', { bubbles: true }));
      const sizeMod = Boolean(sizeEl.closest('.range-row')?.classList.contains('is-modified'));
      const gapMod = Boolean(gapEl.closest('.range-row')?.classList.contains('is-modified'));
      const resetBtn = document.querySelector('#resetActiveTabBtn');
      const btnHasModified = Boolean(resetBtn?.classList.contains('has-modified'));
      const btnTextBefore = resetBtn?.textContent || '';
      // Double-click #iconGap row resets only iconGap back to default
      gapEl.closest('.range-row').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const gapAfterDbl = settings.iconGap;
      const gapModAfterDbl = Boolean(gapEl.closest('.range-row')?.classList.contains('is-modified'));
      // Click per-tab Reset button -> confirm glass modal -> resets iconSize -> click Undo toast restores 76
      resetBtn.click();
      await new Promise(r => setTimeout(r, 40));
      const confirmOpen = Boolean(document.querySelector('#glassConfirmDialog')?.open);
      document.querySelector('#glassConfirmOkBtn')?.click();
      await new Promise(r => setTimeout(r, 80));
      const sizeAfterTabReset = settings.iconSize;
      const undoBtn = document.querySelector('#toast.show.has-action .toast-action');
      const hasUndo = Boolean(undoBtn);
      undoBtn?.click();
      await new Promise(r => setTimeout(r, 60));
      const sizeAfterUndo = settings.iconSize;
      // Restore expected iconSize=48 for subsequent reopen/reload assertions
      sizeEl.value = String(prevIconSize);
      sizeEl.dispatchEvent(new Event('input', { bubbles: true }));
      sizeEl.dispatchEvent(new Event('change', { bubbles: true }));
      return { sizeMod, gapMod, btnHasModified, btnTextBefore, gapAfterDbl, gapModAfterDbl, confirmOpen, sizeAfterTabReset, hasUndo, sizeAfterUndo, restoredSize: settings.iconSize };
    })()`);
    assert.equal(routeCSliderRes.sizeMod, true, 'modified #iconSize slider must show .is-modified dot');
    assert.equal(routeCSliderRes.gapMod, true, 'modified #iconGap slider must show .is-modified dot');
    assert.equal(routeCSliderRes.btnHasModified, true, '#resetActiveTabBtn must highlight .has-modified when tab settings differ from default');
    assert.match(routeCSliderRes.btnTextBefore, /\(\d+\)/, '#resetActiveTabBtn must show modified count badge');
    assert.equal(routeCSliderRes.gapAfterDbl, 4, 'double-clicking #iconGap range-row must reset it to default 4');
    assert.equal(routeCSliderRes.gapModAfterDbl, false, 'reset #iconGap must clear .is-modified');
    assert.equal(routeCSliderRes.confirmOpen, true, 'clicking #resetActiveTabBtn must open unified #glassConfirmDialog');
    assert.equal(routeCSliderRes.sizeAfterTabReset, 64, 'confirming per-tab reset must restore default iconSize=64');
    assert.equal(routeCSliderRes.hasUndo, true, 'per-tab reset must provide Undo toast action');
    assert.equal(routeCSliderRes.sizeAfterUndo, 76, 'clicking Undo toast must restore prior iconSize=76');
    assert.equal(routeCSliderRes.restoredSize, 48, 'fixture iconSize=48 restored cleanly');

    const routeCMutualRes = await prefs(`(() => {
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const tog = document.querySelector('#hideDockBackgroundToggle');
      const notice = document.querySelector('#hideBgMutualNotice');
      const group = document.querySelector('#dockSurfaceConfigGroup');
      tog.checked = true;
      tog.dispatchEvent(new Event('change', { bubbles: true }));
      const noticeShown = !notice.hidden;
      const groupDimmed = group.classList.contains('is-dimmed');
      tog.checked = false;
      tog.dispatchEvent(new Event('change', { bubbles: true }));
      return { noticeShown, groupDimmed, restoredHidden: notice.hidden && !group.classList.contains('is-dimmed') };
    })()`);
    assert.equal(routeCMutualRes.noticeShown, true, 'enabling hideDockBackground must reveal #hideBgMutualNotice banner');
    assert.equal(routeCMutualRes.groupDimmed, true, 'enabling hideDockBackground must visually dim #dockSurfaceConfigGroup');
    assert.equal(routeCMutualRes.restoredHidden, true, 'disabling hideDockBackground must hide notice and undim surface controls');

    // Routes F + G (v0.35.8): Modified-only cross-tab filter pill, English i18n coverage, decluttered apps toolbar + live filter, persistent tab memory, lazy script loader
    stage = 'route-fgh-ux';
    const routeFModRes = await prefs(`(async () => {
      const prevSize = settings.iconSize;
      const sizeEl = document.querySelector('#iconSize');
      const hideTog = document.querySelector('#hideDockBackgroundToggle');
      sizeEl.value = '76';
      sizeEl.dispatchEvent(new Event('input', { bubbles: true }));
      sizeEl.dispatchEvent(new Event('change', { bubbles: true }));
      hideTog.checked = true;
      hideTog.dispatchEvent(new Event('change', { bubbles: true }));
      const modBtn = document.querySelector('#settingsModifiedFilterBtn');
      const countText = Number(document.querySelector('#settingsModifiedFilterCount')?.textContent || 0);
      const visibleBefore = !modBtn.hidden;
      modBtn.click();
      const activeClass = Boolean(document.querySelector('#settingsTabBody')?.classList.contains('is-modified-filter'));
      const pressedAttr = modBtn.getAttribute('aria-pressed');
      const sizeRowVisible = !sizeEl.closest('.range-row')?.classList.contains('is-mod-hidden');
      const hideRowVisible = !hideTog.closest('.setting-row')?.classList.contains('is-mod-hidden');
      const hiddenRowsCount = document.querySelectorAll('#settingsTabBody .is-mod-hidden').length;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const exitedOnEsc = !document.querySelector('#settingsTabBody')?.classList.contains('is-modified-filter');
      hideTog.checked = false;
      hideTog.dispatchEvent(new Event('change', { bubbles: true }));
      sizeEl.value = String(prevSize);
      sizeEl.dispatchEvent(new Event('input', { bubbles: true }));
      sizeEl.dispatchEvent(new Event('change', { bubbles: true }));
      return { countText, visibleBefore, activeClass, pressedAttr, sizeRowVisible, hideRowVisible, hiddenRowsCount, exitedOnEsc };
    })()`);
    assert.equal(routeFModRes.visibleBefore, true, 'modified filter pill must be visible when settings differ from defaults');
    assert.ok(routeFModRes.countText >= 2, `modified filter count must be >=2, got ${routeFModRes.countText}`);
    assert.equal(routeFModRes.activeClass, true, 'clicking #settingsModifiedFilterBtn must enter .is-modified-filter mode');
    assert.equal(routeFModRes.pressedAttr, 'true', '#settingsModifiedFilterBtn must expose aria-pressed=true when active');
    assert.equal(routeFModRes.sizeRowVisible, true, 'modified #iconSize row must remain visible in modified filter mode');
    assert.equal(routeFModRes.hideRowVisible, true, 'modified #hideDockBackgroundToggle row must remain visible in modified filter mode');
    assert.ok(routeFModRes.hiddenRowsCount > 10, 'unmodified rows must be hidden in modified filter mode');
    assert.equal(routeFModRes.exitedOnEsc, true, 'pressing Escape must cleanly exit modified filter mode');

    const routeFI18nAppsRes = await prefs(`(() => {
      const langSel = document.querySelector('#languageSelect');
      langSel.value = 'en-US';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));
      const enAnchor1 = document.querySelector('#modulesAnchorBar [data-jump-target="dockModulesTitle"]')?.textContent?.trim();
      const enNotice = document.querySelector('#hideBgMutualNotice')?.textContent?.trim();
      const enModLabel = document.querySelector('#settingsModifiedFilterLabel')?.textContent?.trim();
      const enImportMenu = document.querySelector('#manageImportMenuSummary')?.textContent?.trim();
      const enResetBtn = document.querySelector('#resetActiveTabBtn')?.textContent?.trim();
      langSel.value = 'zh-CN';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));

      document.querySelector('#settingsTabBar button[data-tab="apps"]').click();
      const dropdownCount = document.querySelectorAll('#manageToolbar .toolbar-dropdown').length;
      const filterInput = document.querySelector('#manageFilterInput');
      const totalItems = document.querySelectorAll('#manageList .manage-item').length;
      filterInput.value = '___NO_MATCH_ZZZ___';
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
      const hiddenAfterFilter = document.querySelectorAll('#manageList .manage-item.is-filter-hidden').length;
      const countBadge = document.querySelector('#manageFilterCount')?.textContent?.trim() || '';
      filterInput.value = '';
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
      const hiddenAfterClear = document.querySelectorAll('#manageList .manage-item.is-filter-hidden').length;

      document.querySelector('#settingsTabBar button[data-tab="motion"]').click();
      const persistedMotionTab = localStorage.getItem('lume-settings-tab-v1');
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const persistedAppearanceTab = localStorage.getItem('lume-settings-tab-v1');
      const lazyApiReady = typeof window.lumeLoadScript === 'function' && typeof window.lumeLazyLoader?.isScriptQueued === 'function';
      return { enAnchor1, enNotice, enModLabel, enImportMenu, enResetBtn, dropdownCount, totalItems, hiddenAfterFilter, countBadge, hiddenAfterClear, persistedMotionTab, persistedAppearanceTab, lazyApiReady };
    })()`);
    assert.equal(routeFI18nAppsRes.enAnchor1, 'Tray & Modules', 'modules anchor pill must translate to English');
    assert.match(routeFI18nAppsRes.enNotice, /Frameless mode is ON/i, 'mutual-exclusion notice must translate to English');
    assert.equal(routeFI18nAppsRes.enModLabel, 'Modified', 'modified filter pill must translate to English');
    assert.equal(routeFI18nAppsRes.enImportMenu, 'Import & Icons', 'apps toolbar dropdown must translate to English');
    assert.match(routeFI18nAppsRes.enResetBtn, /^Reset Tab Defaults/, 'per-tab reset button must translate to English');
    assert.equal(routeFI18nAppsRes.dropdownCount, 3, '#manageToolbar must organize secondary actions into 3 glass dropdowns');
    assert.ok(routeFI18nAppsRes.totalItems > 0 && routeFI18nAppsRes.hiddenAfterFilter === routeFI18nAppsRes.totalItems, 'live #manageFilterInput must hide non-matching pinned items');
    assert.match(routeFI18nAppsRes.countBadge, /^0\s*\/\s*\d+/, '#manageFilterCount must show 0 / N when nothing matches');
    assert.equal(routeFI18nAppsRes.hiddenAfterClear, 0, 'clearing #manageFilterInput must restore all rows');
    assert.equal(routeFI18nAppsRes.persistedMotionTab, 'motion', 'switching tabs must persist active tab in localStorage');
    assert.equal(routeFI18nAppsRes.persistedAppearanceTab, 'appearance', 'restoring appearance tab updates persisted localStorage');
    assert.equal(routeFI18nAppsRes.lazyApiReady, true, 'lazy-loader API must be available in Settings window');

    // Routes I + J + K (v0.35.9): Unified switch modified dot + dblclick title reset, Pinyin + bilingual row-level search, Ctrl+1..6 tab shortcuts & extracted UI controllers
    stage = 'route-ijk-ux';
    const routeIjkRes = await prefs(`(() => {
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const hideTog = document.querySelector('#hideDockBackgroundToggle');
      const hideRow = hideTog.closest('.setting-row');
      hideTog.checked = true;
      hideTog.dispatchEvent(new Event('change', { bubbles: true }));
      const rowHasModDot = hideRow.classList.contains('is-modified');
      hideRow.querySelector('strong').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const resetAfterDbl = hideTog.checked === false && !hideRow.classList.contains('is-modified');

      const searchEl = document.querySelector('#settingsSearchInput');
      searchEl.value = 'tuopan';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const pinyinMatched = !document.querySelector('#settingsSearchEmpty').hidden === false;
      const hiddenSiblingRows = document.querySelectorAll('#settingsTabBody .material-section:not(.is-search-hidden) .setting-row.is-search-hidden').length;

      searchEl.value = 'blur';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const blurMarks = [...document.querySelectorAll('#settingsTabBody mark.settings-search-mark')].map((m) => m.textContent);
      const blurHighlightedZh = blurMarks.some((t) => t.includes('模糊'));

      searchEl.value = '';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));

      document.dispatchEvent(new KeyboardEvent('keydown', { key: '3', ctrlKey: true, bubbles: true, cancelable: true }));
      const tabAfterCtrl3 = document.querySelector('#settingsTabBar .settings-tab[aria-selected="true"]')?.dataset?.tab;
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true, cancelable: true }));
      const tabAfterCtrl1 = document.querySelector('#settingsTabBar .settings-tab[aria-selected="true"]')?.dataset?.tab;

      const modulesLoaded = Boolean(window.lumeManageAppsUI && window.lumeWorkspaceScenesUI && window.lumeSnapZonesUI);
      return { rowHasModDot, resetAfterDbl, pinyinMatched, hiddenSiblingRows, blurHighlightedZh, tabAfterCtrl3, tabAfterCtrl1, modulesLoaded };
    })()`);
    assert.equal(routeIjkRes.rowHasModDot, true, 'modified non-slider switch row must display .is-modified dot');
    assert.equal(routeIjkRes.resetAfterDbl, true, 'double-clicking modified switch row title must reset it to factory default');
    assert.equal(routeIjkRes.pinyinMatched, true, 'Settings search must match Chinese labels via Pinyin query ("tuopan")');
    assert.ok(routeIjkRes.hiddenSiblingRows > 0, 'Settings search must hide non-matching sibling rows inside matched cards');
    assert.equal(routeIjkRes.blurHighlightedZh, true, 'English alias query ("blur") must match and highlight Chinese "模糊"');
    assert.equal(routeIjkRes.tabAfterCtrl3, 'motion', 'Ctrl+3 must switch Settings to the 3rd tab (motion)');
    assert.equal(routeIjkRes.tabAfterCtrl1, 'appearance', 'Ctrl+1 must switch Settings back to the 1st tab (appearance)');
    assert.equal(routeIjkRes.modulesLoaded, true, 'extracted K1 UI controllers must be loaded');

    stage = 'route-lmn-ux';
    const routeLmnRes = await prefs(`(() => {
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const beforePreset = { theme: settings.theme, glassTexture: settings.glassTexture, accentColor: settings.accentColor, dockShape: settings.dockShape };
      document.querySelector('[data-preset="cyber-neon"]').click();
      const afterApply = {
        glassTexture: settings.glassTexture,
        toastHasAction: document.querySelector('#toast')?.classList.contains('has-action'),
        toastShown: document.querySelector('#toast')?.classList.contains('show'),
        undoText: document.querySelector('#toast .toast-action')?.textContent || '',
      };
      document.querySelector('#toast .toast-action')?.click();
      const afterUndo = {
        theme: settings.theme,
        glassTexture: settings.glassTexture,
        accentColor: settings.accentColor,
        dockShape: settings.dockShape,
      };
      const searchEl = document.querySelector('#settingsSearchInput');
      searchEl.value = 'blur';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const wrappedRangeMarks = document.querySelectorAll('#settingsTabBody .range-row > span > .range-label-text mark.settings-search-mark').length;
      searchEl.value = '';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const leftoverRangeWraps = document.querySelectorAll('#settingsTabBody span.range-label-text').length;
      const n1Loaded = Boolean(window.lumeFolderStackUI && window.lumeFocusHubUI && window.lumeWeatherUI && window.lumeTopBarUI);
      return { beforePreset, afterApply, afterUndo, wrappedRangeMarks, leftoverRangeWraps, n1Loaded };
    })()`);
    assert.equal(routeLmnRes.afterApply.glassTexture, 'cyber', 'clicking cyber-neon preset must apply cyber texture');
    assert.equal(routeLmnRes.afterApply.toastShown, true, 'preset click must show Toast');
    assert.equal(routeLmnRes.afterApply.toastHasAction, true, 'preset Toast must render actionable Undo button');
    assert.ok(routeLmnRes.afterApply.undoText.length > 0, 'preset Undo button must have non-empty label');
    assert.deepEqual(routeLmnRes.afterUndo, routeLmnRes.beforePreset, 'clicking Undo must cleanly restore previous visual settings');
    assert.ok(routeLmnRes.wrappedRangeMarks >= 1, 'slider search highlights must wrap inside .range-label-text to eliminate flex gaps');
    assert.equal(routeLmnRes.leftoverRangeWraps, 0, 'clearing search must unwrap all temporary .range-label-text spans');
    assert.equal(routeLmnRes.n1Loaded, true, 'extracted N1 UI controllers (folder-stack, focus-hub, weather, top-bar) must be loaded');

    stage = 'win11-xaml-taskbar-notice';
    const xamlNoticeRes = await prefs(`(async () => {
      const notice = document.querySelector('#taskbarXamlNotice');
      const hintText = document.querySelector('#taskbarAppearanceHint')?.textContent || '';
      const hiddenBefore = Boolean(notice?.hidden);
      const mockXamlApi = {
        taskbarStatus: async () => ({ supported: true, managed: false, systemAutoHide: false, mode: 'off', xamlTaskbar: true, ok: true }),
        setTaskbarAppearance: async (mode) => ({ supported: true, mode, xamlTaskbar: true, ok: true, message: '检测到当前为 Win11 新版 XAML 任务栏，系统会覆盖外部零注入透明接口（并非 Bug）；建议搭配微软商店开源工具 TranslucentTB，或隐藏原生任务栏并启用 Lume 透明顶部状态栏' }),
      };
      const mockClassicApi = {
        taskbarStatus: async () => ({ supported: true, managed: false, systemAutoHide: false, mode: 'off', xamlTaskbar: false, ok: true }),
        setTaskbarAppearance: async (mode) => ({ supported: true, mode, xamlTaskbar: false, ok: true }),
      };
      await loadTaskbarStatus(mockXamlApi);
      const visibleOnXaml = notice && notice.hidden === false;
      await applyTaskbarAppearancePreference('clear', mockXamlApi);
      const toastText = document.querySelector('#toast')?.textContent || '';
      await applyTaskbarAppearancePreference('default', mockClassicApi);
      await loadTaskbarStatus(mockClassicApi);
      const hiddenOnClassic = Boolean(notice?.hidden);
      return { hiddenBefore, hintText, visibleOnXaml, toastText, hiddenOnClassic };
    })()`);
    assert.equal(xamlNoticeRes.hiddenBefore, true, '#taskbarXamlNotice must start hidden when xamlTaskbar is false');
    assert.ok(xamlNoticeRes.hintText.includes('Win11') && xamlNoticeRes.hintText.includes('TranslucentTB'), 'taskbar appearance hint must explain Win11 XAML limitation');
    assert.equal(xamlNoticeRes.visibleOnXaml, true, '#taskbarXamlNotice must become visible when Rust reports xamlTaskbar: true');
    assert.ok(xamlNoticeRes.toastText.includes('XAML') && xamlNoticeRes.toastText.includes('TranslucentTB'), 'selecting Clear on Win11 XAML must show honest compatibility Toast');
    assert.equal(xamlNoticeRes.hiddenOnClassic, true, '#taskbarXamlNotice must stay hidden on Win10 / classic Win32 taskbars');

    stage = 'route-opqr-ux';
    const opqrRes = await prefs(`(async () => {
      // O4: Mica Alt backdrop option exists & normalizes cleanly
      const bdSel = document.querySelector('#nativeBackdropSelect');
      const hasMicaAltOpt = Boolean(bdSel?.querySelector('option[value="mica-alt"]'));
      const prevBackdrop = settings.nativeBackdrop;
      if (bdSel) {
        bdSel.value = 'mica-alt';
        bdSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
      const backdropApplied = settings.nativeBackdrop === 'mica-alt';
      if (bdSel) {
        bdSel.value = prevBackdrop || 'auto';
        bdSel.dispatchEvent(new Event('change', { bubbles: true }));
      }

      // O3: Top-edge native taskbar + Lume Top Bar shows #topBarDualNotice
      const prevTopBar = settings.topBar;
      const prevTaskbarMode = settings.taskbarMode;
      const mockTopApi = {
        taskbarStatus: async () => ({ supported: true, managed: false, systemAutoHide: false, mode: 'off', xamlTaskbar: true, taskbarEdge: 'top', ok: true }),
      };
      const mockBottomApi = {
        taskbarStatus: async () => ({ supported: true, managed: false, systemAutoHide: false, mode: 'off', xamlTaskbar: false, taskbarEdge: 'bottom', ok: true }),
      };
      settings.topBar = true;
      settings.taskbarMode = 'off';
      await loadTaskbarStatus(mockTopApi);
      const dualVisibleOnTop = document.querySelector('#topBarDualNotice')?.hidden === false;
      settings.taskbarMode = 'full-hide';
      syncTopBarDualNotice();
      const dualHiddenOnFullHide = document.querySelector('#topBarDualNotice')?.hidden === true;
      settings.topBar = prevTopBar;
      settings.taskbarMode = prevTaskbarMode;
      await loadTaskbarStatus(mockBottomApi);

      // Q1: Modified filter keeps row visible in place when toggled back to default
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const hideTog = document.querySelector('#hideDockBackgroundToggle');
      const hideRow = hideTog.closest('.setting-row');
      hideTog.checked = true;
      hideTog.dispatchEvent(new Event('change', { bubbles: true }));
      const modBtn = document.querySelector('#settingsModifiedFilterBtn');
      modBtn.click();
      const countBeforeReset = Number(document.querySelector('#settingsModifiedFilterCount')?.textContent || '0');
      hideTog.checked = false;
      hideTog.dispatchEvent(new Event('change', { bubbles: true }));
      const stayedVisibleInModFilter = !hideRow.classList.contains('is-mod-hidden');
      const dotClearedInModFilter = !hideRow.classList.contains('is-modified');
      const countAfterReset = Number(document.querySelector('#settingsModifiedFilterCount')?.textContent || '0');
      modBtn.click();

      // Q2: Scroll position is captured before search and restored on clear
      document.querySelector('#settingsTabBar button[data-tab="modules"]').click();
      const modCol = document.querySelector('.settings-tab-pane[data-tab-pane="modules"] > .panel-column');
      const canScroll = Boolean(modCol && modCol.scrollHeight > modCol.clientHeight + 40);
      if (canScroll) modCol.scrollTop = 140;
      const scrollBeforeSearch = modCol ? modCol.scrollTop : 0;
      const searchEl = document.querySelector('#settingsSearchInput');
      searchEl.value = '任务栏';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const jumpPillsCount = document.querySelectorAll('#settingsTabBody .search-tab-jump-pill').length;
      const posJumpPill = document.querySelector('#settingsTabBody .search-tab-jump-pill[data-jump-tab="position"]');
      const hasPosJumpPill = Boolean(posJumpPill);
      searchEl.value = '';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      const scrollAfterClear = modCol ? modCol.scrollTop : 0;

      // Q3: Clicking a search tab-jump pill clears search, switches tab & removes pills
      searchEl.value = '任务栏';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector('#settingsTabBody .search-tab-jump-pill[data-jump-tab="position"]')?.click();
      const tabAfterJump = document.querySelector('#settingsTabBar .settings-tab[aria-selected="true"]')?.dataset?.tab;
      const searchClearedAfterJump = searchEl.value === '';
      const pillsClearedAfterJump = document.querySelectorAll('#settingsTabBody .search-tab-jump-pill').length === 0;

      // R1: Group & Dynamic Island modules loaded
      const r1Loaded = Boolean(window.lumeGroupUI?.createGroupUI && window.lumeDynamicIslandUI?.createDynamicIslandUI);
      return {
        hasMicaAltOpt, backdropApplied, dualVisibleOnTop, dualHiddenOnFullHide,
        stayedVisibleInModFilter, dotClearedInModFilter, countDecremented: countAfterReset < countBeforeReset,
        canScroll, scrollBeforeSearch, scrollAfterClear,
        jumpPillsCount, hasPosJumpPill, tabAfterJump, searchClearedAfterJump, pillsClearedAfterJump, r1Loaded,
      };
    })()`);
    assert.equal(opqrRes.hasMicaAltOpt, true, '#nativeBackdropSelect must include mica-alt option');
    assert.equal(opqrRes.backdropApplied, true, 'selecting mica-alt must persist on settings.nativeBackdrop');
    assert.equal(opqrRes.dualVisibleOnTop, true, '#topBarDualNotice must show when nativeTaskbarEdge=top & topBar=true & taskbarMode=off');
    assert.equal(opqrRes.dualHiddenOnFullHide, true, '#topBarDualNotice must hide once taskbarMode becomes full-hide');
    assert.equal(opqrRes.stayedVisibleInModFilter, true, 'Q1: resetting a control inside Modified Filter must NOT immediately hide the row out from under the pointer');
    assert.equal(opqrRes.dotClearedInModFilter, true, 'Q1: resetting a control inside Modified Filter must still clear its .is-modified dot');
    assert.equal(opqrRes.countDecremented, true, 'Q1: resetting a control inside Modified Filter must decrement the Modified badge count');
    if (opqrRes.canScroll) {
      assert.ok(opqrRes.scrollAfterClear >= Math.max(40, opqrRes.scrollBeforeSearch - 8), `Q2: clearing search must restore previous column scrollTop (before=${opqrRes.scrollBeforeSearch}, after=${opqrRes.scrollAfterClear})`);
    }
    assert.ok(opqrRes.jumpPillsCount >= 1 && opqrRes.hasPosJumpPill, 'Q3: cross-tab search must render clickable .search-tab-jump-pill badges on matched cards');
    assert.equal(opqrRes.tabAfterJump, 'position', 'Q3: clicking position jump pill must switch active tab to position');
    assert.equal(opqrRes.searchClearedAfterJump, true, 'Q3: clicking jump pill must clear search query');
    assert.equal(opqrRes.pillsClearedAfterJump, true, 'Q3: clicking jump pill must remove temporary .search-tab-jump-pill buttons');
    assert.equal(opqrRes.r1Loaded, true, 'R1: extracted group-ui.js & dynamic-island-ui.js controllers must be loaded');

    stage = 'route-stuv-ux';
    const stuvRes = await prefs(`(async () => {
      // S1: Changing a previously-unsynced listener (#themeSelect) must live-update .is-modified dot & reset badge
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const themeSel = document.querySelector('#themeSelect');
      const themeRow = themeSel.closest('.setting-row');
      const prevTheme = settings.theme;
      themeSel.value = defaultSettings.theme;
      themeSel.dispatchEvent(new Event('change', { bubbles: true }));
      const themeModAtDefault = themeRow.classList.contains('is-modified');
      themeSel.value = defaultSettings.theme === 'light' ? 'dark' : 'light';
      themeSel.dispatchEvent(new Event('change', { bubbles: true }));
      const themeModAfterChange = themeRow.classList.contains('is-modified');
      const resetBtnTextAfterTheme = document.querySelector('#resetActiveTabBtn')?.textContent || '';
      themeSel.value = prevTheme;
      themeSel.dispatchEvent(new Event('change', { bubbles: true }));

      // S3: Composite color row (#dockBorderColorMode + #dockBorderColorPicker) marks .is-modified and resets via dblclick
      const borderMode = document.querySelector('#dockBorderColorMode');
      const borderPicker = document.querySelector('#dockBorderColorPicker');
      const borderRow = borderMode.closest('.setting-row');
      const prevBorder = settings.dockBorderColor;
      borderMode.value = 'custom';
      borderMode.dispatchEvent(new Event('change', { bubbles: true }));
      borderPicker.value = '#ff3399';
      borderPicker.dispatchEvent(new Event('input', { bubbles: true }));
      const borderModAfterCustom = borderRow.classList.contains('is-modified');
      borderRow.querySelector('strong').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const borderAfterDblReset = settings.dockBorderColor;
      const borderModAfterDblReset = borderRow.classList.contains('is-modified');
      if (settings.dockBorderColor !== prevBorder) {
        settings.dockBorderColor = prevBorder;
        syncPreferenceControls();
        persistPreferences({ immediate: true });
      }

      // S2: #snapZonesToggle maps to snapZonesEnabled and highlights .is-modified
      document.querySelector('#settingsTabBar button[data-tab="position"]').click();
      const snapTog = document.querySelector('#snapZonesToggle');
      const snapRow = snapTog.closest('.setting-row');
      const prevSnap = settings.snapZonesEnabled;
      snapTog.checked = !prevSnap;
      snapTog.dispatchEvent(new Event('change', { bubbles: true }));
      const snapModOnToggle = snapRow.classList.contains('is-modified');
      snapTog.checked = prevSnap;
      snapTog.dispatchEvent(new Event('change', { bubbles: true }));

      // V1: Extracted tray-status-popovers-ui.js loaded & functional
      const v1Loaded = Boolean(
        window.lumeTrayStatusPopoversUI?.createTrayStatusPopoversUI
        && window.lumeTrayStatusPopoversUI.trayIconAliasGroupOf('雷神加速器') === 'leigod'
      );
      return {
        themeModAtDefault,
        themeModAfterChange,
        hasResetCount: /\\(\\d+\\)/.test(resetBtnTextAfterTheme),
        borderModAfterCustom,
        borderAfterDblReset,
        borderModAfterDblReset,
        snapModOnToggle,
        v1Loaded,
      };
    })()`);
    assert.equal(stuvRes.themeModAtDefault, false, 'S1: setting #themeSelect to factory default must clear .is-modified');
    assert.equal(stuvRes.themeModAfterChange, true, 'S1: #themeSelect change must immediately add .is-modified dot via centralized commitPreferencesNow sync');
    assert.equal(stuvRes.hasResetCount, true, 'S1: #resetActiveTabBtn must immediately reflect modified count after #themeSelect change');
    assert.equal(stuvRes.borderModAfterCustom, true, 'S3: #dockBorderColorMode/Picker composite row must show .is-modified when customized');
    assert.equal(stuvRes.borderAfterDblReset, 'auto', 'S3: double-clicking modified composite color row title must reset dockBorderColor to default auto');
    assert.equal(stuvRes.borderModAfterDblReset, false, 'S3: double-click reset must clear .is-modified on composite color row');
    assert.equal(stuvRes.snapModOnToggle, true, 'S2: #snapZonesToggle must map to snapZonesEnabled and toggle .is-modified');
    assert.equal(stuvRes.v1Loaded, true, 'V1: extracted tray-status-popovers-ui.js module must be loaded and working');

    stage = 'route-wxyz-ux';
    const wxyzRes = await prefs(`(async () => {
      // W2: One-click Win11 System Accent button syncs accentColor from getSystemTheme()
      document.querySelector('#settingsTabBar button[data-tab="appearance"]').click();
      const prevAccent = settings.accentColor;
      const sysAccentBtn = document.querySelector('#systemAccentBtn');
      const hasSysAccentBtn = Boolean(sysAccentBtn);
      if (sysAccentBtn) {
        sysAccentBtn.click();
        await new Promise(r => setTimeout(r, 80));
      }
      const syncedAccent = settings.accentColor;
      settings.accentColor = prevAccent;
      applyDockPreferences({ forceLayout: false });
      syncPreferenceControls();
      persistPreferences({ immediate: true });

      // Y2: Focusing #settingsSearchInput reveals floating #settingsSearchChips; clicking a chip filters Settings and hides chips
      const searchEl = document.querySelector('#settingsSearchInput');
      const chipsWrap = document.querySelector('#settingsSearchChips');
      const chipsHiddenBeforeFocus = Boolean(chipsWrap?.hidden);
      searchEl.value = '';
      searchEl.dispatchEvent(new FocusEvent('focus'));
      const chipsVisibleOnFocus = Boolean(chipsWrap && !chipsWrap.hidden);
      const chipCount = chipsWrap ? chipsWrap.querySelectorAll('.settings-search-chip').length : 0;
      const firstChip = chipsWrap?.querySelector('.settings-search-chip');
      const firstChipQuery = firstChip?.dataset?.searchChip || '';
      if (firstChip) firstChip.click();
      const queryAfterChipClick = searchEl.value;
      const chipsHiddenAfterClick = Boolean(chipsWrap?.hidden);
      const searchMatchCount = document.querySelector('#settingsSearchCount')?.textContent || '';
      searchEl.value = '';
      searchEl.dispatchEvent(new Event('input', { bubbles: true }));
      searchEl.blur();

      // Y1: English locale translates newly added Settings headings/buttons while preserving #addArgsField input child
      const prevLang = settings.language;
      const langSel = document.querySelector('#languageSelect');
      langSel.value = 'en-US';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));
      const enIconTitle = document.querySelector('#iconLookTitle')?.textContent?.trim() || '';
      const enSysAccent = document.querySelector('#systemAccentBtn')?.textContent?.trim() || '';
      const enRelaunch = document.querySelector('#relaunchElevatedBtn')?.textContent?.trim() || '';
      const addArgsInputIntact = Boolean(document.querySelector('#addArgsField input[name="launchArgs"]'));
      const addArgsEnLabel = document.querySelector('#addArgsField')?.childNodes?.[0]?.nodeValue?.trim() || '';
      langSel.value = prevLang || 'auto';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));

      // Z1: Extracted window-popover-ui.js loaded and functional
      const z1Loaded = Boolean(
        window.lumeWindowPopoverUI?.createWindowPopoverUI
        && typeof window.lumeWindowPopoverUI.matchWindowAudioSession === 'function'
      );
      return {
        hasSysAccentBtn,
        syncedAccent,
        chipsHiddenBeforeFocus,
        chipsVisibleOnFocus,
        chipCount,
        firstChipQuery,
        queryAfterChipClick,
        chipsHiddenAfterClick,
        searchMatchCount,
        enIconTitle,
        enSysAccent,
        enRelaunch,
        addArgsInputIntact,
        addArgsEnLabel,
        z1Loaded,
      };
    })()`);
    assert.equal(wxyzRes.hasSysAccentBtn, true, 'W2: #systemAccentBtn must exist in Appearance tab');
    assert.equal(String(wxyzRes.syncedAccent || '').toLowerCase(), '#0078d4', `W2: clicking #systemAccentBtn must apply mocked Win11 accent #0078D4, got ${wxyzRes.syncedAccent}`);
    assert.equal(wxyzRes.chipsHiddenBeforeFocus, true, 'Y2: #settingsSearchChips must stay hidden before search focus');
    assert.equal(wxyzRes.chipsVisibleOnFocus, true, 'Y2: focusing #settingsSearchInput must reveal #settingsSearchChips');
    assert.ok(wxyzRes.chipCount >= 4, `Y2: #settingsSearchChips must render >=4 quick keyword chips, got ${wxyzRes.chipCount}`);
    assert.equal(wxyzRes.queryAfterChipClick, wxyzRes.firstChipQuery, 'Y2: clicking a quick chip must fill #settingsSearchInput');
    assert.equal(wxyzRes.chipsHiddenAfterClick, true, 'Y2: clicking a quick chip must collapse #settingsSearchChips');
    assert.ok(/\d+/.test(wxyzRes.searchMatchCount), `Y2: quick chip query must produce live match count, got ${wxyzRes.searchMatchCount}`);
    assert.equal(wxyzRes.enIconTitle, 'Icon Shape, Shadow & Reflection', `Y1: EN mode must translate #iconLookTitle, got ${wxyzRes.enIconTitle}`);
    assert.equal(wxyzRes.enSysAccent, 'Win11 Accent', `Y1: EN mode must translate #systemAccentBtn, got ${wxyzRes.enSysAccent}`);
    assert.equal(wxyzRes.enRelaunch, 'Relaunch as Admin', `Y1: EN mode must translate #relaunchElevatedBtn, got ${wxyzRes.enRelaunch}`);
    assert.equal(wxyzRes.addArgsInputIntact, true, 'Y1: EN translation of #addArgsField must preserve <input name="launchArgs">');
    assert.equal(wxyzRes.addArgsEnLabel, 'Launch Arguments (Optional)', `Y1: EN mode must translate #addArgsField label text node, got ${wxyzRes.addArgsEnLabel}`);
    assert.equal(wxyzRes.z1Loaded, true, 'Z1: extracted window-popover-ui.js must be loaded and functional');

    stage = 'dynamic-island-drag-and-dismiss';
    const islandRes = await js(`(async () => {
      const hud = document.querySelector('#dynamicIslandHud');
      showDynamicIsland({ mode: 'volume', title: '系统音量 70%', sub: '滚轮微调 · 中键静音', glyph: '🔊', percent: 70, durationMs: 8000 });
      await new Promise(r => setTimeout(r, 40));
      const shown = Boolean(hud && !hud.hidden);
      const before = hud.getBoundingClientRect();
      // Drag the Dynamic Island by (+80, -35) and verify it moves without expanding
      const sx = Math.round(before.left + before.width / 2);
      const sy = Math.round(before.top + before.height / 2);
      hud.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, button: 0, clientX: sx, clientY: sy, bubbles: true }));
      hud.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, button: 0, clientX: sx + 80, clientY: sy - 35, bubbles: true }));
      hud.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, button: 0, clientX: sx + 80, clientY: sy - 35, bubbles: true }));
      hud.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const after = hud.getBoundingClientRect();
      const customPosSet = hud.classList.contains('is-custom-pos');
      const notExpandedAfterDrag = !hud.classList.contains('is-expanded');
      const savedOffsetX = settings.dynamicIslandOffsetX;
      const savedOffsetY = settings.dynamicIslandOffsetY;
      // Double-click resets back to default centered position
      hud.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      const clearedAfterDblClick = !hud.classList.contains('is-custom-pos') && settings.dynamicIslandOffsetX === null && settings.dynamicIslandOffsetY === null;
      // Click × dismiss button closes immediately
      document.querySelector('#islandDismissBtn')?.click();
      const hiddenAfterDismiss = Boolean(hud.hidden);
      // Right-click also dismisses immediately
      showDynamicIsland({ mode: 'media', title: 'Test Song', sub: 'Artist', glyph: '♪', playing: true, durationMs: 8000 });
      hud.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      const hiddenAfterRightClick = Boolean(hud.hidden);
      return {
        shown,
        dx: Math.round(after.left - before.left),
        dy: Math.round(after.top - before.top),
        customPosSet,
        notExpandedAfterDrag,
        savedOffsetX,
        savedOffsetY,
        clearedAfterDblClick,
        hiddenAfterDismiss,
        hiddenAfterRightClick,
      };
    })()`);
    assert.equal(islandRes.shown, true, 'Dynamic Island opens cleanly');
    assert.ok(islandRes.dx >= 40 || islandRes.dy <= -15, `dragging Dynamic Island must actually relocate it: ${JSON.stringify(islandRes)}`);
    assert.equal(islandRes.customPosSet, true, 'dragging Dynamic Island applies .is-custom-pos');
    assert.equal(islandRes.notExpandedAfterDrag, true, 'dragging Dynamic Island must suppress click expansion');
    assert.ok(Number.isFinite(islandRes.savedOffsetX) && Number.isFinite(islandRes.savedOffsetY), 'dragged coordinates persist in settings');
    assert.equal(islandRes.clearedAfterDblClick, true, 'double-clicking Dynamic Island resets to default position');
    assert.equal(islandRes.hiddenAfterDismiss, true, 'clicking × button dismisses Dynamic Island immediately');
    assert.equal(islandRes.hiddenAfterRightClick, true, 'right-clicking Dynamic Island dismisses it immediately');

    // Verify Settings #dynamicIslandAlignSelect switches left/right/center live
    await prefs('(() => { document.querySelector("#settingsTabBar button[data-tab=\\"modules\\"]").click(); const s = document.querySelector("#dynamicIslandAlignSelect"); s.value = "left"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dynamicIslandAlign === "left" && document.querySelector("#dynamicIslandHud")?.dataset?.islandAlign === "left"'), 'align select syncs left placement live to Dock');
    await prefs('(() => { const s = document.querySelector("#dynamicIslandAlignSelect"); s.value = "center"; s.dispatchEvent(new Event("change", { bubbles: true })); })()');
    await until(() => js('settings.dynamicIslandAlign === "center"'), 'restores default center align');

    stage = 'boot-autostart-tray-matching';
    const bootTrayRes = await js(`(() => {
      const prevMode = settings.dockTrayMode;
      const prevShow = settings.showDockTray;
      const prevLayout = settings.dockTrayLayout;
      const prevTraySize = settings.dockTrayIconSize;
      const prevPinned = Array.isArray(settings.pinnedTrayApps) ? [...settings.pinnedTrayApps] : [];
      const prevHidden = Array.isArray(settings.hiddenTrayApps) ? [...settings.hiddenTrayApps] : [];
      const prevItems = Array.isArray(dockTrayItems) ? [...dockTrayItems] : [];
      try {
        // 1. Collapsed mode on cold boot: UIA item lacks target yet, but pinnedTrayApps stores 'leigod.exe'
        settings.dockTrayMode = 'collapsed';
        settings.showDockTray = true;
        settings.dockTrayLayout = 'horizontal';
        settings.pinnedTrayApps = ['leigod.exe'];
        settings.hiddenTrayApps = [];
        dockTrayItems = [
          { id: 'uia:boot-1', name: '雷神网游加速器', source: 'overflow', target: '', icon: '' },
          { id: 'uia:boot-2', name: 'Steam', source: 'overflow', target: '', icon: '' },
        ];
        renderDock();
        const collapsedInlineIds = [...document.querySelectorAll('.dock-tray-item[data-tray-id]')].map(el => el.dataset.trayId || '');
        const collapsedHasLeigod = collapsedInlineIds.some(id => id.includes('雷神网游加速器'));

        // 2. Expanded mode on cold boot: hiddenTrayApps stores .exe keys while UIA tooltips have empty target
        settings.dockTrayMode = 'expanded';
        settings.pinnedTrayApps = [];
        settings.hiddenTrayApps = ['crossdesk.exe', 'usysdiag.exe'];
        dockTrayItems = [
          { id: 'uia:boot-3', name: 'CrossDesk 远程桌面', source: 'overflow', target: '', icon: '' },
          { id: 'uia:boot-4', name: '火绒安全软件弹窗拦截程序', source: 'overflow', target: '', icon: '' },
          { id: 'uia:boot-5', name: 'Steam', source: 'overflow', target: '', icon: '' },
        ];
        renderDock();
        const expandedInlineIds = [...document.querySelectorAll('.dock-tray-item[data-tray-id]')].map(el => el.dataset.trayId || '');
        const expandedOnlySteam = expandedInlineIds.length === 1 && expandedInlineIds[0].includes('steam');
        const expandedNoChevron = !document.querySelector('.dock-tray-folder');

        // 3. setDockTrayLayout syncs data-tray-full-size immediately when size matches iconSize vs 2-row stack
        settings.dockTrayIconSize = 36;
        setDockTrayLayout('vertical', { silent: true });
        const fullSizeVerticalSmall = document.documentElement.dataset.trayFullSize;
        settings.dockTrayIconSize = settings.iconSize;
        applyDockPreferences();
        setDockTrayLayout('horizontal', { silent: true });
        const fullSizeHorizontalMain = document.documentElement.dataset.trayFullSize;

        return {
          collapsedInlineCount: collapsedInlineIds.length,
          collapsedHasLeigod,
          expandedInlineIds,
          expandedOnlySteam,
          expandedNoChevron,
          fullSizeVerticalSmall,
          fullSizeHorizontalMain,
        };
      } finally {
        settings.dockTrayMode = prevMode;
        settings.showDockTray = prevShow;
        settings.dockTrayLayout = prevLayout;
        settings.dockTrayIconSize = prevTraySize;
        settings.pinnedTrayApps = prevPinned;
        settings.hiddenTrayApps = prevHidden;
        dockTrayItems = prevItems;
        persistPreferences();
        applyDockPreferences();
        renderDock();
      }
    })()`);
    assert.equal(bootTrayRes.collapsedInlineCount, 1, `collapsed mode must keep pinned cold-boot tray app inline instead of lonely chevron: ${JSON.stringify(bootTrayRes)}`);
    assert.equal(bootTrayRes.collapsedHasLeigod, true, 'collapsed mode must match leigod.exe against cold-boot 雷神网游加速器');
    assert.equal(bootTrayRes.expandedOnlySteam, true, `expanded mode must keep hidden cold-boot apps suppressed: ${JSON.stringify(bootTrayRes)}`);
    assert.equal(bootTrayRes.expandedNoChevron, true, 'expanded mode must never show legacy numberless chevron');
    assert.equal(bootTrayRes.fullSizeVerticalSmall, 'off', 'vertical 2-row stack must keep trayFullSize off');
    assert.equal(bootTrayRes.fullSizeHorizontalMain, 'on', 'horizontal main-size tray layout must set trayFullSize on immediately');

    stage = 'routes-aa-ab-ac-ad';
    const aaToAdRes = await prefs(`(() => {
      // AB: Tab modified count micro-badges + inline ↺ reset button
      window.selectSettingsTab('appearance');
      const radiusInput = document.querySelector('#glassRadius');
      const origRadius = Number(settings.glassRadius);
      const testRadius = origRadius === 16 ? 28 : 16;
      radiusInput.value = String(testRadius);
      radiusInput.dispatchEvent(new Event('input', { bubbles: true }));
      radiusInput.dispatchEvent(new Event('change', { bubbles: true }));
      const tabBadgeText = document.querySelector('#settingsTabBar .settings-tab[data-tab="appearance"] > .settings-tab-mod-badge')?.textContent || '';
      const tabBadgeVisible = Boolean(document.querySelector('#settingsTabBar .settings-tab[data-tab="appearance"] > .settings-tab-mod-badge:not([hidden])'));
      const rangeRow = radiusInput.closest('.range-row');
      const resetBtn = rangeRow?.querySelector(':scope > .row-reset-btn');
      const hasResetBtn = Boolean(resetBtn);
      if (resetBtn) resetBtn.click();
      const radiusAfterReset = Number(settings.glassRadius);
      // Restore origRadius if it wasn't factory default
      if (radiusAfterReset !== origRadius) {
        radiusInput.value = String(origRadius);
        radiusInput.dispatchEvent(new Event('input', { bubbles: true }));
        radiusInput.dispatchEvent(new Event('change', { bubbles: true }));
      }

      // AB: EN translation for dayStartHourSelect / nightStartHourSelect / weatherUnitSelect
      const prevLang = settings.language;
      const langSel = document.querySelector('#languageSelect');
      langSel.value = 'en-US';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));
      const dayLblText = document.querySelector('#dayStartHourSelect')?.closest('label')?.childNodes?.[0]?.nodeValue?.trim() || '';
      const nightLblText = document.querySelector('#nightStartHourSelect')?.closest('label')?.childNodes?.[0]?.nodeValue?.trim() || '';
      const weatherUnitAria = document.querySelector('#weatherUnitSelect')?.getAttribute('aria-label') || '';
      const daySelectIntact = Boolean(document.querySelector('#dayStartHourSelect'));
      langSel.value = prevLang || 'auto';
      langSel.dispatchEvent(new Event('change', { bubbles: true }));

      // AD: Extracted dock-context-menu-ui.js & config-io-ui.js loaded and live
      const modulesLoaded = Boolean(
        window.lumeDockContextMenuUI?.createDockContextMenuUI
        && window.lumeConfigIoUI?.createConfigIoUI
        && typeof diagnosticSummary === 'function'
      );
      const diag = diagnosticSummary();
      const diagHasAutostart = Boolean(diag && 'counts' in diag && 'preferences' in diag);
      return {
        tabBadgeText,
        tabBadgeVisible,
        hasResetBtn,
        radiusAfterReset,
        defaultRadius: Number(defaultSettings.glassRadius),
        dayLblText,
        nightLblText,
        weatherUnitAria,
        daySelectIntact,
        modulesLoaded,
        diagHasAutostart,
      };
    })()`);
    assert.equal(aaToAdRes.tabBadgeVisible, true, `AB: appearance tab must show modified micro-badge: ${JSON.stringify(aaToAdRes)}`);
    assert.ok(Number(aaToAdRes.tabBadgeText) >= 1, `AB: tab badge count must be >=1, got ${aaToAdRes.tabBadgeText}`);
    assert.equal(aaToAdRes.hasResetBtn, true, 'AB: modified slider row must render inline ↺ .row-reset-btn');
    assert.equal(aaToAdRes.radiusAfterReset, aaToAdRes.defaultRadius, 'AB: clicking inline ↺ button must restore factory default');
    assert.equal(aaToAdRes.dayLblText, 'Day', `AB: EN mode must translate dayStartHourSelect label, got ${aaToAdRes.dayLblText}`);
    assert.equal(aaToAdRes.nightLblText, 'Night', `AB: EN mode must translate nightStartHourSelect label, got ${aaToAdRes.nightLblText}`);
    assert.equal(aaToAdRes.weatherUnitAria, 'Temperature Unit', `AB: EN mode must translate weatherUnitSelect aria-label, got ${aaToAdRes.weatherUnitAria}`);
    assert.equal(aaToAdRes.daySelectIntact, true, 'AB: EN translation must preserve #dayStartHourSelect child');
    assert.equal(aaToAdRes.modulesLoaded, true, 'AD: dock-context-menu-ui.js & config-io-ui.js must load cleanly');
    assert.equal(aaToAdRes.diagHasAutostart, true, 'AD: extracted diagnosticSummary must return valid report');

    stage = 'clock-proportional-scaling';
    const clockScaleRes = await js(`(() => {
      const prevShow = settings.showDockClock;
      const prevIconSize = settings.iconSize;
      const prevPadY = settings.dockPaddingY;
      const prevClockH = settings.dockClockHeight;
      const prevClockPos = settings.dockClockPosition;
      const measure = () => {
        const dockRect = document.querySelector('#dock').getBoundingClientRect();
        const shelfTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-top'));
        const pillTop = dockRect.top + shelfTop;
        const pillBottom = dockRect.bottom - 4;
        const btn = document.querySelector('#dockClockBtn');
        const timeEl = document.querySelector('#dockClockTime');
        const br = btn.getBoundingClientRect();
        return {
          h: Math.round(br.height),
          w: Math.round(br.width),
          font: parseFloat(getComputedStyle(timeEl).fontSize),
          insidePill: br.top >= pillTop + 1.5 && br.bottom <= pillBottom - 1.5,
          topMargin: Math.round((br.top - pillTop) * 10) / 10,
          bottomMargin: Math.round((pillBottom - br.bottom) * 10) / 10,
        };
      };
      try {
        settings.showDockClock = true;
        settings.dockClockPosition = 'right';
        settings.iconSize = 64;
        settings.dockPaddingY = 12;
        settings.dockClockHeight = 60;
        applyDockPreferences();
        renderDock();
        const at64 = measure();

        settings.iconSize = 48;
        settings.dockPaddingY = 12;
        settings.dockClockHeight = 60;
        applyDockPreferences();
        renderDock();
        const at48 = measure();

        settings.iconSize = 36;
        settings.dockPaddingY = 6;
        applyDockPreferences();
        renderDock();
        const at36 = measure();

        settings.iconSize = 28;
        settings.dockPaddingY = 4;
        settings.dockClockHeight = 84;
        applyDockPreferences();
        renderDock();
        const at28Max = measure();
        return { at64, at48, at36, at28Max };
      } finally {
        settings.showDockClock = prevShow;
        settings.iconSize = prevIconSize;
        settings.dockPaddingY = prevPadY;
        settings.dockClockHeight = prevClockH;
        settings.dockClockPosition = prevClockPos;
        applyDockPreferences();
        renderDock();
      }
    })()`);
    assert.equal(clockScaleRes.at64.h, 60, `clock at 64px baseline must be 60px: ${JSON.stringify(clockScaleRes)}`);
    assert.equal(clockScaleRes.at48.h, 60, `clock at 48px iconSize + 12px padY must preserve user-configured 60px height when it fits inside the 72px pill: ${JSON.stringify(clockScaleRes)}`);
    assert.equal(clockScaleRes.at48.insidePill, true, `clock at 48px iconSize must stay strictly inside glass pill: ${JSON.stringify(clockScaleRes)}`);
    assert.equal(clockScaleRes.at36.h, 42, `clock at 36px iconSize + 6px padY must clamp to 42px so it fills the slim pill without protruding: ${JSON.stringify(clockScaleRes)}`);
    assert.equal(clockScaleRes.at36.insidePill, true, `clock at 36px iconSize must stay strictly inside glass pill: ${JSON.stringify(clockScaleRes)}`);
    assert.ok(clockScaleRes.at36.font < clockScaleRes.at64.font && clockScaleRes.at36.w < clockScaleRes.at64.w, `overflowing clock font and width must scale down proportionally: ${JSON.stringify(clockScaleRes)}`);
    assert.equal(clockScaleRes.at28Max.insidePill, true, `even maxed 84px clockHeight at 28px iconSize + 4px padY must never protrude out of glass pill: ${JSON.stringify(clockScaleRes)}`);

    // Route AF E2E: .dock.is-hovering class (zero hot :has())
    stage = 'route-af-hover';
    const hoverClsRes = await js(`(() => {
      const row = document.querySelector('#dockRow');
      const dockEl = document.querySelector('#dock');
      const cell = row?.querySelector('.dock-item:not(.dock-separator)');
      if (!row || !dockEl || !cell) return { skipped: true };
      const r = cell.getBoundingClientRect();
      row.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
      const onHover = dockEl.classList.contains('is-hovering');
      row.dispatchEvent(new PointerEvent('pointerleave', { bubbles: false }));
      const afterLeave = dockEl.classList.contains('is-hovering');
      return { onHover, afterLeave };
    })()`);
    assert.equal(hoverClsRes.onHover, true, 'dock-motion must set .dock.is-hovering on pointermove');
    assert.equal(hoverClsRes.afterLeave, false, 'dock-motion must clear .dock.is-hovering on pointerleave');

    panel.setBounds({ width: 620, height: 360 }); await pause(250);
    assert.equal(await prefs('document.querySelector(".panel-body").scrollHeight>document.querySelector(".panel-body").clientHeight'), true);
    assert.equal(await prefs('document.querySelector("#closeSettings").getBoundingClientRect().bottom<innerHeight'), true);
    panel.setBounds(moved); await pause(250);
    // Clear transient test focus/toasts before capturing clean documentation screenshots
    await prefs('document.activeElement?.blur?.(); document.querySelector("#settingsSearchChips")?.setAttribute("hidden", ""); document.querySelector("#toast")?.classList.remove("show");');
    await js('document.querySelector("#toast")?.classList.remove("show");');
    await pause(120);
    const docs = path.join(__dirname, '../docs');
    await safeCaptureToFile(panel, path.join(docs, 'floating-settings.png'), 'floating-settings');
    await safeCaptureToFile(dock, path.join(docs, 'floating-settings-dock.png'), 'floating-settings-dock');
    const panelContents = panel.webContents;
    stage = 'close'; await prefs('setTimeout(()=>document.getElementById("closeSettings").click(),0)'); await until(() => panel.isDestroyed(), 'close destroys renderer');
    assert.equal(panelContents.isDestroyed(), true);
    assert.equal(BrowserWindow.getAllWindows().length, 1); assert.equal(dock.isDestroyed(), false);
    stage = 'reopen'; await js('openSettings()'); panel = BrowserWindow.getAllWindows().find(win => win !== dock); await ready(panel);
    assert.equal(await run(panel, 'settings.iconSize'), 48);
    const sf = screen.getPrimaryDisplay().scaleFactor || 1;
    const reopenTol = Number.isInteger(sf) ? 2 : Math.max(2, Math.ceil(sf * 8));
    boundsNear(panel.getBounds(), moved, reopenTol, 'position and size remembered in this session');
    panel.close(); await until(() => panel.isDestroyed(), 'close again');
    // Reload the Dock from persistent storage without an open settings renderer.
    stage = 'reload';
    // Keep the reload fixture visible; normal auto-hide is restored on settings close.
    await js('settings.autoHide=false;save();window.dockAPI.setAutoHide(false)');
    const loaded = new Promise(resolve => dock.webContents.once('did-finish-load', resolve)); dock.reload(); await loaded; await js('window.dockReady');
    assert.equal(await js('settings.iconSize'), 48);
    assert.equal(await js('recentItems[0]?.target'), 'C:/Apps/FromDock.exe');
    assert.equal(await js('items.some(item=>item.target==="C:/Apps/FromSettings.exe")'), false);
    // Route AF cold-boot E2E: none of the 4 heavy non-boot scripts load eagerly, and toggleCalendarFlyout lazy-loads lunar-calendar.js
    stage = 'route-af-cold-lazy';
    assert.equal(await js('typeof window.windhawkStyler'), 'undefined', 'cold dock boot must not eagerly load windhawk-styler.js');
    assert.equal(await js('typeof window.lumeCalendar'), 'undefined', 'cold dock boot must not eagerly load lunar-calendar.js');
    assert.equal(await js('typeof window.lumeDesktopWidgets'), 'undefined', 'cold dock boot must not eagerly load desktop-widgets.js');
    assert.equal(await js('typeof window.lumeSoundFx'), 'undefined', 'cold dock boot must not eagerly load sound-fx.js');
    await js('void toggleCalendarFlyout()');
    await until(() => js('Boolean(window.lumeCalendar) && !document.querySelector("#calendarPopover").hidden && document.querySelectorAll("#calGrid .cal-cell").length >= 28'), 'toggleCalendarFlyout lazy-loads lunar-calendar.js on demand from cold boot');
    await js('closeAllStatusFlyouts()');
    await until(() => js('document.querySelector("#calendarPopover").hidden === true'), 'calendar popover closes cleanly');
    assert.deepEqual(errors, []);
    console.log('Floating settings passed: movable/resizable native window, live Dock preview, auto-hide suspension, shared items/preferences/recent state, single polling owner, close/reopen and persisted reload.');
    app.exit(0);
  } catch(error) { console.error('[stage=' + stage + ']', error, 'rendererErrors=', errors); app.exit(1); }
});
