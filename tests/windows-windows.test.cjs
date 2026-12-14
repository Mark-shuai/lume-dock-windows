const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const {
  createWindowManager,
  normalizeWindowRecords,
  groupWindowsByApp,
  pickWindowFocusAction,
  computeDockVisualRect,
  isNoiseExecutable,
  isValidHwnd,
} = require('../windows-windows');

function mockManager(options = {}) {
  const launches = [];
  const children = [];
  const errors = [];
  const timers = new Set();
  const manager = createWindowManager({
    supported: true,
    ownPid: 4242,
    ownExecutable: 'C:\\Apps\\Lume Dock\\Lume Dock.exe',
    readScript: () => 'param([int]$DockPid)\n# mock window manager',
    later: (fn) => { timers.add(fn); return fn; },
    cancelLater: (fn) => { timers.delete(fn); },
    onError: (src, detail) => errors.push({ src, detail }),
    ...options,
    spawnProcess: (exe, args, opts) => {
      launches.push({ exe, args, opts });
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stdout.setEncoding = () => {};
      child.stderr = new EventEmitter();
      child.stdin = new EventEmitter();
      child.writes = [];
      child.stdin.write = (line) => child.writes.push(line);
      child.kill = () => { child.killed = true; child.emit('exit', 0); };
      children.push(child);
      return child;
    },
  });
  return {
    manager,
    launches,
    children,
    errors,
    timers,
    reply: (payload) => children.at(-1).stdout.emit('data', JSON.stringify(payload) + '\r\n'),
  };
}

test('isNoiseExecutable filters system shells and own executable while keeping real explorer folder windows', () => {
  assert.equal(isNoiseExecutable('C:\\Windows\\SystemApps\\SearchHost.exe', 'ApplicationFrameWindow'), true);
  assert.equal(isNoiseExecutable('C:\\Windows\\explorer.exe', 'Progman'), true);
  assert.equal(isNoiseExecutable('C:\\Windows\\explorer.exe', 'Shell_TrayWnd'), true);
  assert.equal(isNoiseExecutable('C:\\Windows\\explorer.exe', 'CabinetWClass'), false);
  assert.equal(isNoiseExecutable('C:\\Windows\\explorer.exe', 'ExploreWClass'), false);
  assert.equal(isNoiseExecutable('C:\\Apps\\Lume Dock\\Lume Dock.exe', 'Chrome_WidgetWin_1', 'C:\\Apps\\Lume Dock\\Lume Dock.exe'), true);
  assert.equal(isNoiseExecutable('C:\\Program Files\\App\\Code.exe', 'Chrome_WidgetWin_1', 'C:\\Apps\\Lume Dock\\Lume Dock.exe'), false);
});

test('normalizeWindowRecords & groupWindowsByApp sanitize records, mark topmostExternal and preserve Z-order', () => {
  const raw = [
    { hwnd: '0', pid: 1, title: 'Bad zero', exe: 'C:\\Apps\\Code.exe' },
    { hwnd: 'abc', pid: 2, title: 'Bad non-digit', exe: 'C:\\Apps\\Code.exe' },
    { hwnd: '101', pid: 10, title: 'Minimized first', exe: 'C:\\Apps\\Notes.exe', appName: 'Notes', minimized: true, active: false },
    { hwnd: '102', pid: 11, title: 'Search overlay', exe: 'C:\\Windows\\SearchHost.exe', appName: 'Search', minimized: false, active: false },
    { hwnd: '103', pid: 12, title: 'main.js - VS Code', exe: 'C:\\Apps\\Code.exe', appName: 'Visual Studio Code', minimized: false, active: true },
    { hwnd: '104', pid: 12, title: 'README.md - VS Code', exe: 'C:\\Apps\\Code.exe', appName: 'Visual Studio Code', minimized: false, active: false },
    { hwnd: '103', pid: 12, title: 'Duplicate hwnd', exe: 'C:\\Apps\\Code.exe', appName: 'Visual Studio Code', minimized: false, active: false },
  ];
  const normalized = normalizeWindowRecords(raw, { ownExecutable: 'C:\\Apps\\Lume Dock.exe' });
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].hwnd, '101');
  assert.equal(normalized[0].topmostExternal, false, 'minimized window cannot be topmostExternal');
  assert.equal(normalized[1].hwnd, '103');
  assert.equal(normalized[1].topmostExternal, true, 'first visible non-minimized window is topmostExternal');
  assert.equal(normalized[2].hwnd, '104');
  assert.equal(normalized[2].topmostExternal, false);

  const groups = groupWindowsByApp(normalized);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].exeKey, 'c:\\apps\\notes.exe');
  assert.equal(groups[0].allMinimized, true);
  assert.equal(groups[1].exeKey, 'c:\\apps\\code.exe');
  assert.equal(groups[1].windows.length, 2);
  assert.equal(groups[1].active, true);
  assert.equal(groups[1].hasFrontmost, true);
  assert.equal(groups[1].allMinimized, false);
});

test('pickWindowFocusAction activates, minimizes frontmost single window, and cycles multi-window apps', () => {
  assert.deepEqual(pickWindowFocusAction([]), { action: 'launch' });
  assert.deepEqual(pickWindowFocusAction([{ hwnd: '10', minimized: true, active: false, topmostExternal: false }]), { action: 'activate', hwnd: '10' });
  assert.deepEqual(pickWindowFocusAction([{ hwnd: '10', minimized: false, active: false, topmostExternal: false }]), { action: 'activate', hwnd: '10' });
  assert.deepEqual(pickWindowFocusAction([{ hwnd: '10', minimized: false, active: true, topmostExternal: true }]), { action: 'minimize', hwnd: '10' });
  assert.deepEqual(pickWindowFocusAction([{ hwnd: '10', minimized: false, active: false, topmostExternal: true }]), { action: 'minimize', hwnd: '10' });

  // Multi-window app with first window frontmost cycles to second window
  assert.deepEqual(pickWindowFocusAction([
    { hwnd: '20', minimized: false, active: true, topmostExternal: true },
    { hwnd: '21', minimized: false, active: false, topmostExternal: false },
  ]), { action: 'activate', hwnd: '21' });

  // Multi-window app in background focuses its highest non-minimized window
  assert.deepEqual(pickWindowFocusAction([
    { hwnd: '30', minimized: true, active: false, topmostExternal: false },
    { hwnd: '31', minimized: false, active: false, topmostExternal: false },
  ]), { action: 'activate', hwnd: '31' });

  // All minimized restores the first
  assert.deepEqual(pickWindowFocusAction([
    { hwnd: '40', minimized: true, active: false, topmostExternal: false },
    { hwnd: '41', minimized: true, active: false, topmostExternal: false },
  ]), { action: 'activate', hwnd: '40' });
});

test('computeDockVisualRect trims magnification headroom and side gutters across bottom, left and right docks', () => {
  const bottom = computeDockVisualRect({
    bounds: { x: 400, y: 844, width: 1120, height: 188 },
    layout: { iconSize: 64, position: 'bottom' },
    gutter: 96,
  });
  assert.deepEqual(bottom, { x: 496, y: 928, width: 928, height: 100 });

  const left = computeDockVisualRect({
    bounds: { x: 8, y: 120, width: 188, height: 800 },
    layout: { iconSize: 64, position: 'left' },
    gutter: 96,
  });
  assert.deepEqual(left, { x: 12, y: 216, width: 100, height: 608 });

  const right = computeDockVisualRect({
    bounds: { x: 1724, y: 120, width: 188, height: 800 },
    layout: { iconSize: 64, position: 'right' },
    gutter: 96,
  });
  assert.deepEqual(right, { x: 1808, y: 216, width: 100, height: 608 });
});

test('createWindowManager reuses one persistent helper, validates hwnds, pauses and recovers cleanly', async () => {
  const f = mockManager();
  assert.equal(isValidHwnd('12345'), true);
  assert.equal(isValidHwnd('0'), false);
  assert.equal(isValidHwnd('123;rm'), false);

  const listPromise = f.manager.list();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.children.length, 1);
  assert.equal(f.children[0].writes[0], 'list\n');
  f.reply([{ hwnd: '777', pid: 90, title: 'Doc.txt - Notepad', exe: 'C:\\Windows\\System32\\notepad.exe', appName: 'Notepad', className: 'Notepad', minimized: false, active: true }]);
  const listed = await listPromise;
  assert.equal(listed.windows.length, 1);
  assert.equal(listed.windows[0].hwnd, '777');

  // Invalid hwnd rejected without touching helper stdin
  const bad = await f.manager.activate('not-a-handle');
  assert.equal(bad.ok, false);
  assert.equal(f.children[0].writes.length, 1);

  // Valid activate reuses the same helper
  const actPromise = f.manager.activate('777');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.children.length, 1);
  assert.equal(f.children[0].writes[1], 'activate 777\n');
  f.reply({ ok: true, action: 'activated' });
  assert.deepEqual(await actPromise, { ok: true, action: 'activated' });

  // Pause kills helper; resume spawns cleanly on next call
  f.manager.setPaused(true);
  assert.equal(f.children[0].killed, true);
  assert.deepEqual((await f.manager.list()).windows, []);
  f.manager.setPaused(false);

  const closePromise = f.manager.close('777');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.children.length, 2);
  assert.equal(f.children[1].writes[0], 'close 777\n');
  f.reply({ ok: true, action: 'closed' });
  assert.deepEqual(await closePromise, { ok: true, action: 'closed' });

  f.manager.dispose();
  assert.equal(f.children[1].killed, true);
});

test('window-manager.ps1 C# Win32 helper compiles and lists windows cleanly on Windows PS 5.1', (t) => {
  if (process.platform !== 'win32') { t.skip('Windows PowerShell only'); return; }
  const src = fs.readFileSync(path.join(__dirname, '../scripts/window-manager.ps1'), 'utf8');
  const match = src.match(/Add-Type -TypeDefinition @'\r?\n([\s\S]*?)\r?\n'@/);
  assert.ok(match, 'C# type block found');
  const checkScript = `Add-Type -TypeDefinition @'\n${match[1]}\n'@\nforeach ($m in @('ListWindows','ActivateWindow','MinimizeWindow','CloseWindow')) { if (-not ([LumeWindowManager].GetMethod($m))) { exit 2 } }\n$json = [LumeWindowManager]::ListWindows($PID)\n[Console]::WriteLine($json)`;
  const encoded = Buffer.from(checkScript, 'utf16le').toString('base64');
  const ps = path.win32.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const res = spawnSync(ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  const parsed = JSON.parse(res.stdout.trim());
  assert.ok(Array.isArray(parsed), 'ListWindows returns JSON array');
});
