const { app, BrowserWindow, ipcMain, powerMonitor } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-power-')));
const png = `data:image/png;base64,${fs.readFileSync(path.join(__dirname, '../renderer/assets/macos/generic.png')).toString('base64')}`;
const catalog = Array.from({ length: 240 }, (_, i) => ({
  id: `power-${i}`,
  name: `Power App ${String(i).padStart(4, '0')}`,
  target: `C:\\Tools\\Power-${i}.exe`,
  source: '模拟应用',
}));

require('../main');

for (const name of ['list-apps', 'scan-desktop', 'get-icon', 'dock:running-targets', 'system-info:battery']) {
  ipcMain.removeHandler(name);
}
let holdTarget = '';
const heldResolvers = [];
let runningCalls = 0;
let batteryCalls = 0;
const iconCalls = [];
let pausedByTest = false;

ipcMain.handle('list-apps', () => ({ items: catalog, warnings: [] }));
ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.handle('dock:running-targets', (_event, targets) => {
  runningCalls++;
  return { targets: Array.isArray(targets) ? targets.slice(0, 1) : [] };
});
ipcMain.handle('system-info:battery', () => {
  batteryCalls++;
  return { level: 88, charging: true };
});
ipcMain.handle('get-icon', (_event, target) => {
  iconCalls.push({ target, pausedByTest });
  if (pausedByTest) return null;
  if (holdTarget && target === holdTarget) {
    return new Promise(resolve => heldResolvers.push(resolve));
  }
  return png;
});

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
setTimeout(() => { console.error('Power UI test timed out'); app.exit(1); }, 35000).unref();

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const js = source => win.webContents.executeJavaScript(source);
  const errors = [];
  win.webContents.on('console-message', event => {
    if (event.level === 'error') errors.push(event.message);
  });

  async function waitUntil(check, message, tries = 80) {
    for (let i = 0; i < tries; i++) {
      if (await check()) return;
      await pause(25);
    }
    throw new Error(message);
  }

  try {
    if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');

    // Enable system info, lyrics auto-play and running indicators so every renderer timer is active.
    await js(`(() => {
      settings.systemInfo = true;
      settings.lyricsBar = true;
      settings.lyricsText = '第一句歌词\\n第二句歌词\\n第三句歌词';
      settings.lyricsAutoPlay = true;
      settings.lyricsInterval = 1;
      settings.runningIndicators = true;
      syncSystemInfoTimers();
      renderLyrics({ reset: true });
      syncRunningTimer();
      dockShell.classList.add('is-drop-target');
      dropHint.hidden = false;
    })()`);
    await waitUntil(() => js('timeTimer !== null && batteryTimer !== null && lyricsTimer !== null && runningTimer !== null'), 'renderer timers should start while active');

    const runningBeforeLock = runningCalls;
    const batteryBeforeLock = batteryCalls;
    await js('lyricsIndex = 1');

    // Lock screen: every renderer background timer and drop hint pauses cleanly.
    pausedByTest = true;
    powerMonitor.emit('lock-screen');
    await waitUntil(() => js('powerPaused === true && timeTimer === null && batteryTimer === null && lyricsTimer === null && runningTimer === null && runningLaunchTimer === null'), 'lock-screen must stop all renderer timers');
    assert.equal(await js('dropHint.hidden'), true, 'lock-screen clears active drop hint');

    // Suspend followed by wake onto lock screen must keep everything paused.
    powerMonitor.emit('suspend');
    powerMonitor.emit('resume');
    await pause(120);
    assert.equal(await js('powerPaused === true && timeTimer === null && batteryTimer === null && lyricsTimer === null && runningTimer === null'), true, 'resume while still locked must remain paused');
    assert.equal(runningCalls, runningBeforeLock, 'no running-target polls while locked/suspended');
    assert.equal(batteryCalls, batteryBeforeLock, 'no battery polls while locked/suspended');

    // Unlock restores timers, refreshes running/battery/time and preserves lyric index.
    pausedByTest = false;
    powerMonitor.emit('unlock-screen');
    await waitUntil(() => js('powerPaused === false && timeTimer !== null && batteryTimer !== null && lyricsTimer !== null && runningTimer !== null'), 'unlock-screen must restore all renderer timers');
    await waitUntil(() => runningCalls > runningBeforeLock && batteryCalls > batteryBeforeLock, 'unlock-screen refreshes running indicators and battery');
    assert.equal(await js('lyricsIndex'), 1, 'lyric playback resumes from preserved line instead of resetting');

    // Icon timing across lock/unlock: an in-flight launcher icon interrupted by lock
    // must not leave a sticky fallback once unlocked.
    holdTarget = 'C:\\Tools\\Power-239.exe';
    await js(`(async () => {
      await launcher.open();
      appSearch.value = 'Power App 0239';
      appSearch.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await waitUntil(() => heldResolvers.length >= 1, 'launcher should start loading visible icon');

    pausedByTest = true;
    powerMonitor.emit('lock-screen');
    await waitUntil(() => js('powerPaused === true'), 'launcher receives power pause');
    // Resolve the interrupted pre-lock request with null.
    heldResolvers.splice(0).forEach(resolve => resolve(null));
    await pause(80);
    assert.equal(await js('appSearch.value'), 'Power App 0239', 'lock preserves launcher query');

    // Unlock with real icon responses enabled: visible cell reloads without reopening launcher.
    holdTarget = '';
    pausedByTest = false;
    powerMonitor.emit('unlock-screen');
    await waitUntil(async () => js(`(() => {
      const img = document.querySelector('.app-cell .app-art img');
      return Boolean(img && img.getAttribute('src') === ${JSON.stringify(png)} && img.complete && img.naturalWidth > 0);
    })()`), 'visible launcher cell must recover artwork after unlock');
    await js('launcher.close()');

    // Dock pinned entry rendered during pause must hydrate its native icon once unlocked.
    pausedByTest = true;
    powerMonitor.emit('suspend');
    await waitUntil(() => js('powerPaused === true'), 'suspend pauses Dock icon hydration');
    const callsBeforePausedDockRender = iconCalls.length;
    await js(`(() => {
      items = [...items, { id: 'power-dock-item', name: 'Power Pinned', target: 'C:\\\\Tools\\\\Power-Pinned.exe', glyph: 'P', color: 'blue', pinned: true }];
      renderDock();
    })()`);
    await pause(60);
    assert.equal(iconCalls.length, callsBeforePausedDockRender, 'paused Dock render does not start native icon fetches');

    pausedByTest = false;
    powerMonitor.emit('resume');
    await waitUntil(async () => js(`(() => {
      const img = document.querySelector('.dock-item[data-id="power-dock-item"] .dock-icon img');
      return Boolean(img && img.getAttribute('src') === ${JSON.stringify(png)});
    })()`), 'Dock item hydrates missing icon on resume');

    // Independent settings window handles lock/unlock without renderer errors.
    await js('window.dockAPI.openSettings()');
    await waitUntil(() => BrowserWindow.getAllWindows().length === 2, 'settings window opens');
    const settingsWin = BrowserWindow.getAllWindows().find(candidate => candidate !== win);
    if (settingsWin.webContents.isLoading()) await new Promise(resolve => settingsWin.webContents.once('did-finish-load', resolve));
    powerMonitor.emit('lock-screen');
    await pause(60);
    powerMonitor.emit('unlock-screen');
    await pause(60);
    await js('window.dockAPI.closeSettings()');
    await waitUntil(() => BrowserWindow.getAllWindows().length === 1, 'settings window closes');

    assert.deepEqual(errors, []);
    console.log('Power UI passed: lock/suspend/resume/unlock pause & restore timers, launcher icon recovery, Dock icon hydration and settings sync.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
