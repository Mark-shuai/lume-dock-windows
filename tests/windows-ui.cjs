const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-windows-ui-')));
require('../main');

const launches = [];
const launchCalls = [];
const windowActions = [];
const dodgeChanges = [];
let mockContextAction = null;
let mockWindows = [
  {
    hwnd: '1001', pid: 401, title: 'main.js - Visual Studio Code',
    exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
    appName: 'Visual Studio Code', minimized: false, active: true, topmostExternal: true,
  },
  {
    hwnd: '1002', pid: 401, title: 'README.md - Visual Studio Code',
    exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
    appName: 'Visual Studio Code', minimized: false, active: false, topmostExternal: false,
  },
  {
    hwnd: '2001', pid: 502, title: 'Untitled - Notepad',
    exe: 'C:\\Windows\\System32\\notepad.exe', exeKey: 'c:\\windows\\system32\\notepad.exe',
    appName: 'Notepad', minimized: false, active: false, topmostExternal: false,
  },
];

for (const name of [
  'scan-desktop', 'get-icon', 'list-apps', 'dock:running-targets', 'open-target',
  'dock:list-windows', 'dock:window-action', 'dock:set-dodge-window', 'dock:context-menu',
  'dock:list-processes', 'dock:kill-process', 'dock:apply-workspace-layout', 'dock:set-power-plan',
  'dock:move-window-to-monitor', 'dock:restore-window-snapshot', 'dock:set-widgets-hit-rects', 'system-info:monitor',
]) {
  ipcMain.removeHandler(name);
}
const killedPids = [];
const appliedLayouts = [];
const powerPlans = [];
const moveMonitorCalls = [];
const hotplugRestores = [];
ipcMain.handle('dock:restore-window-snapshot', (_event, entries) => {
  hotplugRestores.push(entries);
  return { ok: true, message: '已按快照还原外接屏窗口' };
});
ipcMain.handle('dock:set-widgets-hit-rects', () => ({ ok: true }));
ipcMain.handle('system-info:monitor', () => ({ supported: true, cpuPercent: 31, memPercent: 52, gpuPercent: 18 }));
ipcMain.handle('dock:move-window-to-monitor', (_event, payload) => {
  moveMonitorCalls.push({ direction: Number(payload?.direction), hwnd: payload?.hwnd || '' });
  return { ok: true, message: `已将窗口移至${Number(payload?.direction) < 0 ? '左侧' : '右侧'}显示器` };
});
ipcMain.handle('dock:apply-workspace-layout', (_event, layoutId) => {
  appliedLayouts.push(layoutId);
  return { ok: true, action: layoutId, closed: 2, total: 2, message: `已排版 ${layoutId}` };
});
ipcMain.handle('dock:set-power-plan', (_event, planId) => {
  powerPlans.push(planId);
  return { supported: true, activeId: planId, activeName: planId === 'high' ? '高性能' : '平衡模式', message: `已切换电源计划 ${planId}` };
});
ipcMain.handle('dock:list-processes', () => [
  { pid: 4321, name: 'chrome.exe', title: 'Google Chrome', exe: 'C:\\Chrome\\chrome.exe' },
  { pid: 4322, name: 'notepad.exe', title: '记事本', exe: 'C:\\Windows\\notepad.exe' },
]);
ipcMain.handle('dock:kill-process', (_event, pid) => {
  killedPids.push(Number(pid));
  return { ok: true, message: `已结束进程 ${pid}` };
});

ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.handle('list-apps', () => ({ items: [], warnings: [] }));
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', (_event, target, args) => { launches.push(target); launchCalls.push({ target, args }); return { ok: true }; });
ipcMain.handle('dock:running-targets', (_event, targets) => ({
  targets: (targets || []).filter(t => /Code\.lnk$/i.test(t)),
  resolved: { 'C:\\Desktop\\Code.lnk': 'c:\\apps\\vscode\\code.exe' },
  supported: true,
}));
let mockAttentionExes = [];
ipcMain.handle('dock:list-windows', () => ({ windows: mockWindows, attentionExes: mockAttentionExes, supported: true }));
ipcMain.handle('dock:window-action', (_event, payload) => {
  windowActions.push(payload);
  if (payload?.action === 'close') {
    mockWindows = mockWindows.filter(w => w.hwnd !== payload.hwnd);
  }
  if (payload?.action === 'reveal-app') {
    const t = String(payload?.target || '');
    if (/hoyoplay/i.test(t)) return { ok: false, action: 'tray_hint', message: '该应用以管理员权限驻留系统托盘，请直接点击托盘图标唤醒' };
    const matched = /traywechat/i.test(t);
    return matched ? { ok: true, action: 'revealed' } : { ok: false };
  }
  if (payload?.action === 'activate' && payload?.hwnd === '7777') {
    return { ok: false, action: 'uipi_blocked', message: '该应用以管理员权限运行，为避免重复弹 UAC 请从托盘或任务栏切换' };
  }
  if (payload?.action === 'toggle-topmost') {
    return { ok: true, action: payload?.pinned ? 'unpinned' : 'pinned' };
  }
  if (payload?.action === 'set-opacity') {
    const target = mockWindows.find(w => w.hwnd === payload.hwnd);
    if (target) target.opacity = payload.opacity;
    return { ok: true, action: 'opacity', opacity: payload.opacity };
  }
  return { ok: true, action: payload?.action };
});
ipcMain.handle('dock:set-dodge-window', (_event, enabled) => { dodgeChanges.push(Boolean(enabled)); });
ipcMain.handle('dock:context-menu', (_event, descriptor) => {
  const chosen = typeof mockContextAction === 'function' ? mockContextAction(descriptor) : mockContextAction;
  mockContextAction = null;
  return { action: chosen };
});

setTimeout(() => { console.error('Windows UI test timed out'); app.exit(1); }, 45000).unref();

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const js = (source) => win.webContents.executeJavaScript(source);
  const pause = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
  async function until(expr, label) {
    for (let i = 0; i < 80; i++) {
      if (typeof expr === 'function' ? await expr() : await js(expr)) return;
      await pause(30);
    }
    assert.fail('Timed out waiting for: ' + label);
  }

  try {
    if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');
    await js(`commitItems([{ id: 'vscode', name: 'VS Code', target: 'C:\\\\Desktop\\\\Code.lnk', color: 'blue', glyph: 'V', pinned: true }]); renderDock(); syncRunningTimer();`);
    await until(`document.querySelectorAll('.dock-running-item').length === 1 && document.querySelector('.dock-item[data-id="vscode"].is-running.has-multi-windows') !== null`, 'pinned .lnk matched & unpinned Notepad shown in dynamic running section');

    // 1. Left click on multi-window frontmost pinned app cycles to second window instead of spawning open-target
    await js(`document.querySelector('.dock-item[data-id="vscode"] .dock-icon').click()`);
    await pause(60);
    assert.equal(launches.length, 0, 'clicking running pinned app must not spawn duplicate open-target');
    assert.deepEqual(windowActions.at(-1), { action: 'activate', hwnd: '1002' });

    // 2. Shift+click forces launching a new instance
    await js(`document.querySelector('.dock-item[data-id="vscode"] .dock-icon').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`);
    await pause(60);
    assert.equal(launches.at(-1), 'C:\\Desktop\\Code.lnk', 'Shift+click launches new instance');

    // 3. Left click on background unpinned running app focuses it
    await js(`document.querySelector('.dock-running-item .dock-icon').click()`);
    await pause(60);
    assert.deepEqual(windowActions.at(-1), { action: 'activate', hwnd: '2001' });

    // 4. Hover preview is off by default; dwell mode needs a 3 s rest and moves dismiss it.
    const setPreviewMode = (value) => js(`(() => { const sel = document.querySelector('#windowPreviewSelect'); sel.value = ${JSON.stringify(value)}; sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const hoverIcon = () => js(`(() => { const el = document.querySelector('.dock-item[data-id="vscode"]'); el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', clientX: 10, clientY: 10 })); })()`);
    assert.equal(await js(`settings.windowPreview`), 'off', 'window hover preview defaults to off');
    await hoverIcon();
    await pause(600);
    assert.equal(await js(`document.querySelector('#windowPopover').hidden`), true, 'hovering does nothing while hover preview is off');
    await setPreviewMode('dwell');
    await hoverIcon();
    await pause(900);
    assert.equal(await js(`document.querySelector('#windowPopover').hidden`), true, 'dwell preview waits for a full 3 s rest');
    await until(`!document.querySelector('#windowPopover').hidden && document.querySelectorAll('#windowPopoverList .window-row').length === 2`, 'window popover opens with 2 rows after 3 s dwell');
    await js(`(() => { const el = document.querySelector('.dock-item[data-id="vscode"]'); el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 70, clientY: 10 })); })()`);
    await until(`document.querySelector('#windowPopover').hidden`, 'dwell preview closes as soon as the pointer moves along the dock');
    await pause(340);
    await setPreviewMode('off');
    await setPreviewMode('fast');
    // Fast hover mode keeps the legacy ~0.26 s preview for users who opt in.
    const collapsedBounds = win.getBounds();
    await hoverIcon();
    await until(`!document.querySelector('#windowPopover').hidden && document.querySelectorAll('#windowPopoverList .window-row').length === 2`, 'window popover opens with 2 rows');
    const expandedBounds = win.getBounds();
    assert.ok(expandedBounds.height > collapsedBounds.height, 'popover expands window height upward');
    assert.ok(Math.abs((expandedBounds.y + expandedBounds.height) - (collapsedBounds.y + collapsedBounds.height)) <= 2, 'bottom edge remains anchored');

    // Closing a window row from popover sends close action and removes row
    await js(`document.querySelector('#windowPopoverList .window-row[data-hwnd="1002"] .window-row-close').click()`);
    await pause(80);
    assert.deepEqual(windowActions.at(-1), { action: 'close', hwnd: '1002' });
    assert.equal(await js(`document.querySelectorAll('#windowPopoverList .window-row').length`), 1);

    // Escape closes popover and restores collapsed height
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await until(`document.querySelector('#windowPopover').hidden`, 'popover closes on Escape');
    await pause(80);
    assert.ok(Math.abs(win.getBounds().height - collapsedBounds.height) <= 2, 'window height restores after closing popover');
    await setPreviewMode('off');

    // 5. Right-clicking dynamic running app and choosing pin-running pins it and removes it from dynamic section
    let seenDescriptor = null;
    mockContextAction = (desc) => { seenDescriptor = desc; return 'pin-running'; };
    await js(`document.querySelector('.dock-running-item').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
    await until(`items.some(i => /notepad\\.exe$/i.test(i.target)) && document.querySelectorAll('.dock-running-item').length === 0`, 'pinning dynamic app moves it to pinned items without duplication');
    assert.equal(seenDescriptor?.kind, 'running-app');
    assert.equal(seenDescriptor?.windows?.length, 1);

    // 6. Toggling smart dodge & showRunningApps preferences
    await js(`(() => { const t = document.querySelector('#dodgeWindowToggle'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await pause(50);
    assert.equal(dodgeChanges.at(-1), true, 'dodgeWindowToggle invokes dock:set-dodge-window');

    // 7. Dock Profiles: create a blank "办公" profile, add a distinct app, switch back via right-click settings menu
    await js(`(() => {
      document.querySelector('#addProfileButton').click();
      document.querySelector('#profileNameInput').value = '办公';
      document.querySelector('#profileCloneToggle').checked = false;
      document.querySelector('#profileForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    await pause(60);
    assert.equal(await js('profileState.list.length'), 2);
    assert.equal(await js('items.length'), 0, 'blank profile starts with 0 pinned items');
    await js(`commitItems([{ id: 'work-app', name: 'WorkApp', target: 'C:\\\\Work\\\\App.exe', color: 'mint', glyph: 'W', pinned: true }]); renderDock();`);
    assert.equal(await js('document.querySelectorAll(".dock-item[data-id]").length'), 1);

    // Switch back to default profile via Dock background right-click menu
    let settingsMenuDesc = null;
    mockContextAction = (desc) => { settingsMenuDesc = desc; return 'switch-profile:default'; };
    await js(`document.querySelector('#dock').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
    await until(`profileState.activeId === 'default' && items.some(i => i.id === 'vscode')`, 'switched back to default profile via dock background context menu');
    assert.equal(settingsMenuDesc?.kind, 'dock-bg');
    assert.equal(settingsMenuDesc?.profiles?.length, 2);

    // 8. Virtual App Groups: create group from right-click menu, move another app in, open popover, eject, and ungroup
    await js(`(() => {
      const grp = createGroup('开发套件', 'vscode');
      if (!grp) throw new Error('createGroup failed');
    })()`);
    await until(`document.querySelectorAll('.dock-group-item').length === 1 && document.querySelectorAll('.dock-group-item .dock-group-cell').length === 4`, 'group rendered with 2x2 tile icon');
    // Group inherits running indicator from its child VS Code
    assert.equal(await js(`document.querySelector('.dock-group-item').classList.contains('is-running')`), true, 'group lights up running indicator when child runs');
    // Click group icon to open popover & test Nexus Sub-Dock strip toggle + custom group cover icons
    await js(`document.querySelector('.dock-group-item .dock-icon').click()`);
    await until(`!document.querySelector('#groupPopover').hidden && document.querySelectorAll('#groupPopoverGrid .group-app-card').length === 1`, 'group popover opens with child card');
    await js(`document.querySelector('#groupPopoverModeToggle').click()`);
    await until(`settings.groupExpandMode === 'subdock' && document.querySelector('#groupPopover').classList.contains('is-subdock')`, 'clicking Sub-Dock button switches popover into Nexus floating strip');
    // Test built-in curated cover icon gallery via #groupPopoverCover -> #iconDialog
    await js(`document.querySelector('#groupPopoverCover').click()`);
    await until(`document.querySelector('#iconDialog').open && !document.querySelector('#groupCoverPresetSection').hidden && document.querySelectorAll('#iconDialogGroupPresets .cover-preset-btn').length === 13`, 'group cover icon gallery opens with 2x2 collage + 12 curated presets');
    await js(`document.querySelector('#iconDialogGroupPresets .cover-preset-btn[data-cover-id="preset:code"]').click()`);
    await until(`items.find(i => i.type === 'group')?.coverIcon === 'preset:code' && !document.querySelector('.dock-group-item .dock-group-grid') && Boolean(document.querySelector('.dock-group-item .dock-icon > img[src^="data:image/svg+xml"]'))`, 'picking curated group cover replaces 2x2 collage with vector cover icon');
    await js(`document.querySelector('#closeIconDialog').click()`);
    await until(`!document.querySelector('#iconDialog').open`, 'icon dialog closes cleanly');
    // Re-open group in Sub-Dock mode, toggle back to grid, then eject & restore
    await js(`document.querySelector('.dock-group-item .dock-icon').click()`);
    await until(`!document.querySelector('#groupPopover').hidden && document.querySelector('#groupPopover').classList.contains('is-subdock')`, 'group re-opens directly in Sub-Dock strip mode');
    await js(`document.querySelector('#groupPopoverModeToggle').click()`);
    await until(`settings.groupExpandMode === 'grid' && !document.querySelector('#groupPopover').classList.contains('is-subdock')`, 'toggling back restores grid mode');
    // Eject child back to main Dock
    await js(`document.querySelector('#groupPopoverGrid .group-app-eject').click()`);
    await until(`items.some(i => i.id === 'vscode') && document.querySelectorAll('#groupPopoverGrid .group-app-card').length === 0`, 'eject returns child to main dock');
    // Move VS Code back into group via right-click context menu action
    const groupId = await js(`items.find(i => i.type === 'group').id`);
    mockContextAction = () => `move-to-group:${groupId}`;
    await js(`document.querySelector('.dock-item[data-id="vscode"]').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
    await until(`!items.some(i => i.id === 'vscode') && items.find(i => i.id === ${JSON.stringify(groupId)})?.children?.length === 1`, 'right-click move-to-group moves item into group');
    // Ungroup restores child in-place and removes group
    await js(`ungroupItem(${JSON.stringify(groupId)})`);
    await until(`!items.some(i => i.type === 'group') && items.some(i => i.id === 'vscode')`, 'ungroup restores apps cleanly');

    // 9. Three-layer shortcut window matching (wrapper/versioned dir) + slot shortcut skips separators
    mockWindows.push({
      hwnd: '3001', pid: 603, title: 'WeChat',
      exe: 'D:\\Apps\\WeChat\\WeChat.exe', exeKey: 'd:\\apps\\wechat\\wechat.exe',
      appName: 'WeChat', minimized: false, active: false, topmostExternal: false,
    });
    const launchesBeforeWrap = launches.length;
    await js(`(() => {
      resolvedTargetExes.set(targetKey('C:\\\\Desktop\\\\WeChat.lnk'), 'd:\\\\apps\\\\wechat\\\\wechatlauncher.exe');
      commitItems([
        { id: 'vscode', name: 'VS Code', target: 'C:\\\\Desktop\\\\Code.lnk', color: 'blue', glyph: 'V', pinned: true },
        { id: 'sep-slot', type: 'separator', name: '分隔线' },
        { id: 'wechat', name: 'WeChat', target: 'C:\\\\Desktop\\\\WeChat.lnk', color: 'mint', glyph: 'W', pinned: true },
      ]);
      renderDock();
    })()`);
    await js(`refreshOpenWindows(true)`);
    await until(`document.querySelector('.dock-item[data-id="wechat"].is-running') !== null`, 'wrapper launcher .lnk matches sibling main exe in same install dir');
    // Activate slot 1 (2nd pinned app) via global slot shortcut -> skips separator and activates WeChat without launching duplicate
    win.webContents.send('shortcut:activate-slot', 1);
    await pause(80);
    assert.equal(launches.length, launchesBeforeWrap, 'activating wrapper shortcut via slot 1 must focus existing window instead of relaunching');
    assert.deepEqual(windowActions.at(-1), { action: 'activate', hwnd: '3001' });

    // 9b. Tray-hidden app (e.g. WeChat closed via X to system tray): clicking icon invokes reveal-app
    //     and restores the hidden main window instead of calling open-target (which spawns a duplicate login window).
    await js(`(() => {
      commitItems([
        ...items,
        { id: 'tray-wechat', name: 'TrayWeChat', target: 'D:\\\\Apps\\\\TrayWeChat\\\\TrayWeChat.exe', color: 'mint', glyph: 'W', pinned: true },
      ]);
      renderDock();
    })()`);
    const launchesBeforeTrayReveal = launches.length;
    await js(`document.querySelector('.dock-item[data-id="tray-wechat"] .dock-icon').click()`);
    await pause(80);
    assert.equal(launches.length, launchesBeforeTrayReveal, 'tray-hidden app reveal must not call open-target');
    assert.deepEqual(windowActions.at(-1), { action: 'reveal-app', target: 'D:\\Apps\\TrayWeChat\\TrayWeChat.exe' });
    // Shift+click still bypasses reveal-app and launches a new instance directly
    await js(`document.querySelector('.dock-item[data-id="tray-wechat"] .dock-icon').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))`);
    await pause(80);
    assert.equal(launches.at(-1), 'D:\\Apps\\TrayWeChat\\TrayWeChat.exe', 'Shift+click still launches new instance');

    // 10. Bilingual UI toggle: switch to en-US and verify live DOM + Dock built-in labels, then restore zh-CN
    await js(`(() => {
      const sel = document.querySelector('#languageSelect');
      sel.value = 'en-US';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await until(`document.documentElement.lang === 'en-US' && document.querySelector('#settingsPanel .panel-header h1').textContent === 'Dock Settings' && document.querySelector('.launcher-dock-item .dock-label').textContent === 'All Apps'`, 'UI translates live to en-US');
    await js(`(() => {
      const sel = document.querySelector('#languageSelect');
      sel.value = 'zh-CN';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await until(`document.documentElement.lang === 'zh-CN' && document.querySelector('#settingsPanel .panel-header h1').textContent === '程序坞设置' && document.querySelector('.launcher-dock-item .dock-label').textContent === '全部应用'`, 'UI restores cleanly to zh-CN');

    // 14. Unread badges & background Shell Flash dot, Liquid Glass preset, wheel window cycling, and All-Displays mode
    mockWindows = [
      {
        hwnd: '3001', pid: 601, title: '(5) VS Code',
        exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
        appName: 'Visual Studio Code', minimized: false, active: false, topmostExternal: false,
        attention: true, unreadCount: 5,
      },
      {
        hwnd: '3002', pid: 601, title: 'Settings - VS Code',
        exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
        appName: 'Visual Studio Code', minimized: false, active: true, topmostExternal: true,
        attention: false, unreadCount: 0,
      },
    ];
    mockAttentionExes = ['c:\\apps\\traywechat\\weixin.exe'];
    await js(`commitItems([
      { id: 'vscode', name: 'VS Code', target: 'C:\\\\Desktop\\\\Code.lnk', color: 'blue', glyph: 'V', pinned: true },
      { id: 'wx', name: 'WeChat', target: 'C:\\\\Apps\\\\TrayWeChat\\\\Weixin.exe', color: 'mint', glyph: 'W', pinned: true },
    ]); renderDock(); void refreshOpenWindows(true);`);
    await until(`document.querySelector('.dock-item[data-id="vscode"] .dock-badge')?.textContent === '5'`, 'unread numeric badge renders on Dock icon');
    await until(`document.querySelector('.dock-item[data-id="wx"] .dock-badge.is-dot') !== null`, 'background Shell Flash red dot renders on tray-hidden app');

    // Wheel scroll over multi-window VS Code icon cycles to the next window
    const beforeWheel = windowActions.length;
    await js(`(() => {
      const icon = document.querySelector('.dock-item[data-id="vscode"] .dock-icon');
      icon.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
    })()`);
    await pause(80);
    const wheelAct = windowActions.slice(beforeWheel).find(a => a.action === 'activate');
    assert.ok(wheelAct && wheelAct.hwnd === '3001', 'wheel scroll over multi-window icon cycles to next window');

    // Liquid Glass preset sets optical data-glass-style="liquid" and All-Displays option is selectable
    await js(`document.querySelector('[data-preset="liquid-glass"]').click()`);
    assert.equal(await js(`document.documentElement.dataset.glassStyle`), 'liquid', 'Liquid Glass preset activates optical style');
    assert.equal(await js(`Boolean(document.querySelector('#displayModeSelect option[value="all"]'))`), true, 'All-Displays mode option exists');

    // 15. Zero-flicker popover in-place refresh preserves row DOM nodes across live windows-dirty updates
    await js(`(() => {
      const art = document.querySelector('.dock-item[data-id="vscode"]');
      openWindowPopover(getArticleWindowContext(art));
    })()`);
    await until(`!document.querySelector('#windowPopover').hidden && !document.querySelector('#windowPopover').classList.contains('is-preparing')`, 'window popover reveals cleanly after resize settle');
    await js(`window.__firstPopoverRow = document.querySelector('#windowPopoverList .window-row');`);
    mockWindows[0].title = '(6) VS Code - Updated';
    await js(`void refreshOpenWindows(true);`);
    await until(`document.querySelector('#windowPopoverList .window-row .window-row-title')?.textContent === '(6) VS Code - Updated'`, 'popover updates window title in-place');
    assert.equal(await js(`document.querySelector('#windowPopoverList .window-row') === window.__firstPopoverRow`), true, 'in-place popover refresh preserves existing DOM nodes without flicker');
    await js(`closeWindowPopover()`);

    // 16. Vertical side Dock (left & right, scrollable & non-scrollable) keeps icons centered inside glass pill and scrolls smoothly
    const measureSideAlignment = async () => js(`(() => {
      const dock = document.querySelector('#dock');
      const dockRect = dock.getBoundingClientRect();
      const before = getComputedStyle(dock, '::before');
      const glassW = parseFloat(before.width);
      const leftPx = parseFloat(before.left);
      const rightPx = parseFloat(before.right);
      const pos = document.body.dataset.dockPosition;
      const glassLeft = pos === 'right' ? (dockRect.right - rightPx - glassW) : (dockRect.left + leftPx);
      const glassRight = glassLeft + glassW;
      const iconRect = document.querySelector('#dockRow .dock-item').getBoundingClientRect();
      return {
        pos,
        scrollable: document.querySelector('#dockRow').classList.contains('is-scrollable'),
        glassLeft, glassRight, glassCenter: (glassLeft + glassRight) / 2,
        iconLeft: iconRect.left, iconRight: iconRect.right, iconCenter: (iconRect.left + iconRect.right) / 2,
      };
    })()`);
    await js(`(() => {
      const many = Array.from({ length: 18 }, (_, i) => ({
        id: 'side-app-' + i, name: 'App ' + i, target: 'C:\\\\Apps\\\\App' + i + '.exe', color: 'blue', glyph: 'A', pinned: true,
      }));
      commitItems(many);
      settings.dockPosition = 'left';
      applyDockPreferences({ forceLayout: true });
      renderDock();
    })()`);
    await until(`window.innerWidth <= 220 && document.querySelector('#dockRow').classList.contains('is-scrollable') && document.querySelector('#dockRow').scrollHeight > document.querySelector('#dockRow').clientHeight`, 'vertical side dock computes real scrollable overflow');
    await pause(120);
    const leftAlign = await measureSideAlignment();
    assert.ok(
      Math.abs(leftAlign.glassCenter - leftAlign.iconCenter) <= 1.5 && leftAlign.glassLeft < leftAlign.iconLeft && leftAlign.glassRight > leftAlign.iconRight,
      `left scrollable dock glass pill misaligned with icons: ${JSON.stringify(leftAlign)}`
    );
    await js(`(() => {
      const row = document.querySelector('#dockRow');
      row.dispatchEvent(new WheelEvent('wheel', { deltaY: 160, bubbles: true, cancelable: true }));
    })()`);
    assert.ok(await js(`document.querySelector('#dockRow').scrollTop > 0`), 'mouse wheel scrolls vertical side dock smoothly');
    await js(`settings.dockPosition = 'right'; applyDockPreferences({ forceLayout: true }); renderDock();`);
    await until(`window.innerWidth <= 220 && document.body.dataset.dockPosition === 'right' && document.querySelector('#dockRow').classList.contains('is-scrollable')`, 'right vertical side dock switches cleanly');
    await pause(120);
    const rightAlign = await measureSideAlignment();
    assert.ok(
      Math.abs(rightAlign.glassCenter - rightAlign.iconCenter) <= 1.5 && rightAlign.glassLeft < rightAlign.iconLeft && rightAlign.glassRight > rightAlign.iconRight,
      `right scrollable dock glass pill misaligned with icons: ${JSON.stringify(rightAlign)}`
    );
    // Also verify compact iconSize (44px) non-scrollable left/right alignment
    await js(`(() => {
      commitItems([
        { id: 'c1', name: 'A', target: 'C:\\\\Apps\\\\A.exe', color: 'blue', glyph: 'A', pinned: true },
        { id: 'c2', name: 'B', target: 'C:\\\\Apps\\\\B.exe', color: 'mint', glyph: 'B', pinned: true },
      ]);
      settings.iconSize = 44;
      settings.dockPosition = 'left';
      applyDockPreferences({ forceLayout: true });
      renderDock();
    })()`);
    await pause(120);
    const compactLeft = await measureSideAlignment();
    assert.ok(
      Math.abs(compactLeft.glassCenter - compactLeft.iconCenter) <= 1.5 && compactLeft.glassLeft < compactLeft.iconLeft && compactLeft.glassRight > compactLeft.iconRight,
      `compact left dock misaligned: ${JSON.stringify(compactLeft)}`
    );
    await js(`settings.iconSize = 64; settings.dockPosition = 'bottom'; applyDockPreferences({ forceLayout: true }); renderDock();`);

    // 16. v0.18.0 + v0.19.0: Hover window card quick snap/pin, multi-window Tile & Focus mode + Auto-Profile switch
    mockWindows = [
      {
        hwnd: '5001', pid: 701, title: 'index.ts - Visual Studio Code',
        exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
        appName: 'Visual Studio Code', minimized: false, active: true, topmostExternal: true, topmost: false,
      },
      {
        hwnd: '5002', pid: 701, title: 'app.js - Visual Studio Code',
        exe: 'C:\\Apps\\VSCode\\Code.exe', exeKey: 'c:\\apps\\vscode\\code.exe',
        appName: 'Visual Studio Code', minimized: false, active: false, topmostExternal: false, topmost: false,
      },
    ];
    await js(`commitItems([
      { id: 'vscode', name: 'VS Code', target: 'C:\\\\Desktop\\\\Code.lnk', color: 'blue', glyph: 'V', pinned: true },
    ]); renderDock(); void refreshOpenWindows(true);`);
    await until(`document.querySelector('.dock-item[data-id="vscode"].is-running') !== null`, 'vscode running ready for snap toolbar test');
    await js(`openWindowPopover(getArticleWindowContext(document.querySelector('.dock-item[data-id="vscode"]')))`);
    await until(`!document.querySelector('#windowPopover').hidden && document.querySelectorAll('#windowPopoverList .window-tool-btn').length === 18 && !document.querySelector('#windowPopoverTile').hidden`, 'window popover renders snap/quadrant/pin/opacity tool buttons and multi-window tile button');
    await js(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="toggle-topmost"]').click()`);
    await until(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="toggle-topmost"]').classList.contains('is-pinned')`, 'toggle-topmost pins window card live');
    assert.equal(windowActions.at(-1).action, 'toggle-topmost');
    await js(`document.querySelector('#windowPopoverTile').click()`);
    await until(`document.querySelector('#windowPopover').hidden`, 'tile button closes popover');
    assert.deepEqual(windowActions.at(-1), { action: 'tile', hwnds: ['5001', '5002'] });
    await js(`openWindowPopover(getArticleWindowContext(document.querySelector('.dock-item[data-id="vscode"]')))`);
    await until(`!document.querySelector('#windowPopover').hidden`, 'reopen popover for focus mode');
    await js(`document.querySelector('#windowPopoverFocus').click()`);
    await until(`document.querySelector('#windowPopover').hidden`, 'focus button closes popover');
    assert.equal(windowActions.at(-1).action, 'minimize-others');
    await js(`openWindowPopover(getArticleWindowContext(document.querySelector('.dock-item[data-id="vscode"]')))`);
    await until(`!document.querySelector('#windowPopover').hidden`, 'reopen popover for snap-left');
    await js(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="snap-left"]').click()`);
    await until(`document.querySelector('#windowPopover').hidden`, 'snap-left closes popover after snapping');
    assert.deepEqual(windowActions.at(-1), { action: 'snap-left', hwnd: '5001' });

    // Auto-Profile switches automatically when foreground window matches profile matchApps rule
    await js(`(() => {
      profileState = {
        activeId: 'default',
        list: [
          { id: 'default', name: '默认', items },
          { id: 'dev-auto', name: '开发', matchApps: 'code, cursor', items: [{ id: 'dev-term', name: '终端', target: 'C:\\\\Windows\\\\wt.exe', color: 'slate', glyph: 'T', pinned: true }] },
        ],
      };
      settings.autoProfileSwitch = true;
      lastManualProfileSwitchAt = 0;
    })()`);
    await js(`void refreshOpenWindows(true)`);
    await until(`profileState.activeId === 'dev-auto' && items.some(i => i.id === 'dev-term')`, 'auto-profile switches Dock when foreground app matches rule');

    // 18. Multi-account QQ (3 distinct PIDs) renders Account #1 on pinned icon + #2/#3 as independent running Dock icons and preserves multiple tray accounts
    mockWindows = [
      {
        hwnd: '6001', pid: 9001, title: '账号A',
        exe: 'C:\\Program Files\\Tencent\\QQNT\\QQ.exe', exeKey: 'c:\\program files\\tencent\\qqnt\\qq.exe',
        appName: 'QQ', minimized: false, active: false, topmostExternal: false,
      },
      {
        hwnd: '6002', pid: 9002, title: '账号B',
        exe: 'C:\\Program Files\\Tencent\\QQNT\\QQ.exe', exeKey: 'c:\\program files\\tencent\\qqnt\\qq.exe',
        appName: 'QQ', minimized: false, active: false, topmostExternal: false,
      },
      {
        hwnd: '6003', pid: 9003, title: '账号C',
        exe: 'C:\\Program Files\\Tencent\\QQNT\\QQ.exe', exeKey: 'c:\\program files\\tencent\\qqnt\\qq.exe',
        appName: 'QQ', minimized: false, active: false, topmostExternal: false,
      },
    ];
    await js(`(() => {
      settings.autoProfileSwitch = false;
      commitItems([{ id: 'qq-pin', name: 'QQ', target: 'C:\\\\Program Files\\\\Tencent\\\\QQNT\\\\QQ.exe', color: 'blue', glyph: 'Q', pinned: true }]);
      renderDock();
      void refreshOpenWindows(true);
    })()`);
    await until(`document.querySelectorAll('.dock-running-item[data-running-exe*="#pid:"]').length === 2`, '2nd and 3rd logged-in QQ PIDs surface as separate Dock icons');
    const multiQqState = await js(`(() => {
      const extras = [...document.querySelectorAll('.dock-running-item[data-running-exe*="#pid:"]')];
      return extras.map(el => ({
        label: el.querySelector('.dock-label')?.textContent,
        pill: el.querySelector('.dock-instance-pill')?.textContent,
      }));
    })()`);
    assert.deepEqual(multiQqState, [
      { label: 'QQ · 账号B', pill: '2' },
      { label: 'QQ · 账号C', pill: '3' },
    ]);
    const beforeQqClick = windowActions.length;
    await js(`document.querySelector('.dock-running-item[data-running-exe$="#pid:9002"] .dock-icon').click()`);
    await pause(80);
    const qqAct = windowActions.slice(beforeQqClick).find(a => a.action === 'activate');
    assert.ok(qqAct && qqAct.hwnd === '6002', 'clicking 2nd QQ Dock icon activates PID 9002 exact HWND');
    // Multi-account tray items (e.g. 2 additional accounts minimized in tray) stay distinct instead of being collapsed or hidden by pinned QQ.
    const multiTrayCount = await js(`(() => {
      dockTrayItems = [
        { id: 't1', name: 'QQ: 账号D(444)', source: 'taskbar', target: 'C:\\\\Program Files\\\\Tencent\\\\QQNT\\\\QQ.exe', pid: 9004, runningHidden: true },
        { id: 't2', name: 'QQ: 账号E(555)', source: 'taskbar', target: 'C:\\\\Program Files\\\\Tencent\\\\QQNT\\\\QQ.exe', pid: 9005, runningHidden: true },
      ];
      return computeVisibleDockTrayItems().length;
    })()`);
    assert.equal(multiTrayCount, 2, 'multi-account QQ tray entries stay individually visible');

    // 19. v0.27.0: HoYoPlay tray_hint & elevated uipi_blocked never fall through to open-target (prevents repeated UAC prompts)
    const launchesBeforeUac = launches.length;
    await js(`(() => {
      commitItems([{ id: 'hoyo', name: '米哈游启动器', target: 'C:\\\\Games\\\\HoYoPlay\\\\launcher.exe', color: 'blue', glyph: 'H', pinned: true }]);
      renderDock();
    })()`);
    mockWindows = [];
    await js(`void refreshOpenWindows(true)`);
    await pause(80);
    await js(`openItem('hoyo')`);
    await pause(100);
    assert.equal(launches.length, launchesBeforeUac, 'tray_hint from reveal-app must NOT fall through to open-target');

    mockWindows = [{
      hwnd: '7777', pid: 7777, title: '米哈游启动器',
      exe: 'C:\\Games\\HoYoPlay\\launcher.exe', exeKey: 'c:\\games\\hoyoplay\\launcher.exe',
      appName: 'HoYoPlay', minimized: true, active: false, topmostExternal: false, opacity: 100,
    }];
    await js(`void refreshOpenWindows(true)`);
    await until(`openWindowsByExe.has('c:\\\\games\\\\hoyoplay\\\\launcher.exe')`, 'elevated HoYoPlay window loaded');
    await js(`openItem('hoyo')`);
    await pause(100);
    assert.equal(launches.length, launchesBeforeUac, 'uipi_blocked from activate must NOT fall through to open-target');

    // 20. v0.27.0: Window Preview Popover Quadrant Snap (snap-tl / snap-br) + Opacity Cycle (100 -> 85 -> 70)
    await js(`openWindowPopover(getArticleWindowContext(document.querySelector('.dock-item[data-id="hoyo"]')))`);
    await until(`!document.querySelector('#windowPopover').hidden`, 'open popover for quadrant snap & opacity');
    await js(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="set-opacity"]').click()`);
    await until(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="set-opacity"]')?.textContent === '85%'`, 'opacity tool button updates to 85%');
    assert.deepEqual(windowActions.at(-1), { action: 'set-opacity', hwnd: '7777', opacity: 85 });
    await js(`document.querySelector('#windowPopoverList .window-tool-btn[data-win-act="snap-tl"]').click()`);
    await until(`document.querySelector('#windowPopover').hidden`, 'quadrant snap closes popover');
    assert.deepEqual(windowActions.at(-1), { action: 'snap-tl', hwnd: '7777' });

    // 21. v0.27.0: Sub-Dock member drag-reorder + external file drop into open Sub-Dock + custom launchArgs forwarding
    await js(`(() => {
      commitItems([
        { id: 'dev-grp', type: 'group', name: '开发组', children: [
          { id: 'c1', name: 'App1', target: 'C:\\\\Tools\\\\App1.exe', color: 'blue', glyph: '1', pinned: true, launchArgs: '--incognito' },
          { id: 'c2', name: 'App2', target: 'C:\\\\Tools\\\\App2.exe', color: 'mint', glyph: '2', pinned: true },
        ] },
        { id: 'arg-app', name: 'Chrome工作', target: 'C:\\\\Chrome\\\\chrome.exe', color: 'amber', glyph: 'C', pinned: true, launchArgs: '--profile-directory="Work"' },
      ]);
      renderDock();
      openGroupPopover('dev-grp');
    })()`);
    await until(`!document.querySelector('#groupPopover').hidden`, 'group popover opened');
    assert.equal(await js(`reorderGroupChild('dev-grp', 'c2', 'c1')`), true);
    assert.deepEqual(await js(`items.find(i => i.id === 'dev-grp').children.map(c => c.id)`), ['c2', 'c1']);
    await js(`handleExternalFileDrop(document.querySelector('#groupPopover'), ['C:\\\\Tools\\\\App3.exe'])`);
    await pause(80);
    assert.equal(await js(`items.find(i => i.id === 'dev-grp').children.length`), 3, 'dropping external file onto open Sub-Dock adds it to the group');
    await js(`closeGroupPopover()`);
    mockWindows = [];
    await js(`void openItem('arg-app', { forceNew: true })`);
    await pause(80);
    assert.deepEqual(launchCalls.at(-1), { target: 'C:\\Chrome\\chrome.exe', args: '--profile-directory="Work"' });

    // 22. v0.28.0: Stack-to-Group merge, Drop Shelf external drop, Launcher kill / tr / stats
    await js(`(() => {
      commitItems([
        { id: 'st-a', name: '浏览器', target: 'C:\\\\Apps\\\\Chrome.exe', color: 'blue', glyph: 'B', pinned: true },
        { id: 'st-b', name: '终端', target: 'C:\\\\Apps\\\\WT.exe', color: 'slate', glyph: 'T', pinned: true },
      ]);
      renderDock();
    })()`);
    assert.equal(await js(`createGroupFromStack('st-a', 'st-b')`), true, 'stacking two apps creates a new group atomically');
    assert.equal(await js(`items.length === 1 && items[0].type === 'group' && items[0].children.length === 2`), true, 'merged group contains both stacked apps');

    await js(`(() => {
      settings.showDropShelf = true;
      renderDock();
      handleExternalFileDrop(document.querySelector('[data-system-id="drop-shelf"]'), ['C:\\\\Temp\\\\draft.docx', 'C:\\\\Temp\\\\slide.pptx']);
    })()`);
    assert.equal(await js(`dropShelfItems.length === 2 && items.length === 1`), true, 'dropping files onto Drop Shelf stages them without polluting pinned items');

    await js(`(() => {
      recordActiveAppUsage({ appName: 'VS Code', exeKey: 'c:\\\\code.exe' }, 600);
      recordActiveAppUsage({ appName: 'Chrome', exeKey: 'c:\\\\chrome.exe' }, 180);
    })()`);
    await js(`(async () => { await launcher.open(); const s = document.querySelector('#appSearch'); s.value = 'stats'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelectorAll('#launcherQuick .quick-card').length >= 2 && document.querySelector('#launcherQuick').textContent.includes('VS Code')`, 'launcher stats command renders daily usage ranking');
    await js(`(() => { const s = document.querySelector('#appSearch'); s.value = 'tr hello lume'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card')?.textContent.includes('hello lume')`, 'launcher tr command resolves translation card');
    await js(`(() => { const s = document.querySelector('#appSearch'); s.value = 'kill chrome'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card-kill')?.textContent.includes('4321')`, 'launcher kill command lists matching user process');
    await js(`document.querySelector('#launcherQuick .quick-card-kill').click()`);
    await until(() => killedPids.includes(4321), 'clicking kill card calls killProcess IPC');

    // 23. v0.29.0: Launcher Workspace Layout, Power Plan, Offline Timezone, Emoji & Custom Actions
    await js(`(() => { settings.customActions = '工作终端=wt.exe=-d C:\\\\Code'; const s = document.querySelector('#appSearch'); s.value = 'layout'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelectorAll('#launcherQuick .quick-card').length >= 4 && document.querySelector('#launcherQuick').textContent.includes('65%')`, 'launcher layout command renders workspace templates');
    await js(`document.querySelector('#launcherQuick .quick-card').click()`);
    await until(() => appliedLayouts.includes('code-browse'), 'clicking workspace layout card calls applyWorkspaceLayout IPC');
    await until('!launcher.isOpen()', 'launcher closes after workspace layout completes');

    await js(`(async () => { await launcher.open(); const s = document.querySelector('#appSearch'); s.value = '高性能'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card')?.textContent.includes('高性能')`, 'launcher power plan query renders high performance card');
    await js(`document.querySelector('#launcherQuick .quick-card').click()`);
    await until(() => powerPlans.includes('high'), 'clicking power plan card calls setPowerPlan IPC');
    await until('!launcher.isOpen()', 'launcher closes after power plan switch completes');

    await js(`(async () => { await launcher.open(); const s = document.querySelector('#appSearch'); s.value = 'tz tokyo'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card')?.textContent.includes('东京')`, 'launcher tz query renders Tokyo time');
    await js(`(() => { const s = document.querySelector('#appSearch'); s.value = 'emoji 火'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card')?.textContent.includes('🔥')`, 'launcher emoji query renders fire emoji');
    await js(`(() => { const s = document.querySelector('#appSearch'); s.value = 'cmd 工作终端'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelector('#launcherQuick .quick-card')?.textContent.includes('工作终端')`, 'launcher custom action renders user command');
    await js(`document.querySelector('#launcherQuick .quick-card').click()`);
    await until(() => launchCalls.some(c => c.target === 'wt.exe' && c.args === '-d C:\\Code'), 'clicking custom action passes target and args');
    await js(`launcher.close();`);

    // 24. v0.30.0: Launcher Cross-Monitor Throw, Keyed Incremental renderDock() Zero-Flicker Node Reuse & Snap Zones Overlay
    await js(`(async () => { await launcher.open(); const s = document.querySelector('#appSearch'); s.value = '跨屏'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await until(`document.querySelectorAll('#launcherQuick .quick-card').length === 2`, 'launcher 跨屏 query renders left/right monitor throw cards');
    await js(`document.querySelector('#launcherQuick .quick-card').click()`);
    await until(() => moveMonitorCalls.some(c => c.direction === 1), 'clicking monitor card invokes moveWindowToMonitor IPC');
    await until('!launcher.isOpen()', 'launcher closes after cross-monitor throw');

    await js(`(() => {
      commitItems([{ id: 'music-app', name: '网易云音乐', target: 'C:\\\\Apps\\\\Music.exe', color: 'rose', glyph: 'M', pinned: true }]);
      renderDock();
      const el = document.querySelector('.dock-item[data-id="music-app"]');
      el.classList.add('is-media-spinning');
      window.__musicNodeRef = el;
      renderDock();
    })()`);
    assert.equal(await js(`document.querySelector('.dock-item[data-id="music-app"]') === window.__musicNodeRef`), true, 'incremental keyed renderDock reuses spinning music DOM node in place');

    await js(`window.renderSnapZonesOverlay({ active: true, layout: 'thirds', activeIndex: 1 })`);
    assert.equal(await js(`!document.querySelector('#snapZonesOverlay').hidden && document.querySelectorAll('#snapZonesOverlay .snap-zone-cell').length === 3 && document.querySelectorAll('#snapZonesOverlay .snap-zone-cell')[1].classList.contains('is-active')`), true, 'Shift-drag Glass Snap Zones overlay renders active zone cleanly');
    await js(`window.renderSnapZonesOverlay({ active: false })`);

    // 25. v0.31.0: External Display Hotplug Snapshot Restore Banner
    await js(`saveWindowSnapshots([{ id: 'snap-dual', name: '双屏研发', createdAt: Date.now(), entries: [{ exeKey: 'c:\\\\code.exe', appName: 'VS Code', title: 'app.js', x: 0, y: 0, width: 1200, height: 800 }] }])`);
    win.webContents.send('displays:changed', { displays: [{ id: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } }] });
    await pause(80);
    win.webContents.send('displays:changed', {
      displays: [
        { id: '1', bounds: { x: 0, y: 0, width: 1920, height: 1080 } },
        { id: '2', bounds: { x: 1920, y: 0, width: 2560, height: 1440 } },
      ],
    });
    await until(`!document.querySelector('#displaySnapshotBanner').hidden && document.querySelector('#displaySnapshotBannerText').textContent.includes('双屏研发')`, 'external display topology change triggers 1-click snapshot restore banner');
    await js(`document.querySelector('#displaySnapshotRestoreBtn').click()`);
    await until(() => hotplugRestores.length === 1 && hotplugRestores[0][0].appName === 'VS Code', 'clicking hotplug banner restores saved window snapshot');
    await until(`document.querySelector('#displaySnapshotBanner').hidden`, 'hotplug banner hides after restore');

    // 26. v0.31.0: Ultra-Light Standalone widgets.html & snapzones.html Smoke Verification (0 console/page errors, zero app.js weight)
    await js(`(() => {
      const s = JSON.parse(localStorage.getItem('lume-dock-settings-v1') || '{}');
      Object.assign(s, { desktopWidgets: true, desktopWidgetClock: true, desktopWidgetNotes: true, desktopWidgetPerf: true, desktopWidgetWeather: true, desktopWidgetCalendar: true, desktopWidgetMedia: true, desktopWidgetPomo: true, desktopWidgetSkin: 'neon' });
      localStorage.setItem('lume-dock-settings-v1', JSON.stringify(s));
    })()`);
    const preloadPath = path.join(__dirname, '../preload.js');
    const widgetsWin = new BrowserWindow({
      width: 1120, height: 700, show: false,
      webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false },
    });
    const widgetErrors = [];
    widgetsWin.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) widgetErrors.push(msg); });
    await widgetsWin.loadFile(path.join(__dirname, '../renderer/widgets.html'));
    await widgetsWin.webContents.executeJavaScript('window.widgetsReady');
    widgetsWin.webContents.send('dock:media-state', { active: true, title: '晴天', artist: '周杰伦', status: 'Playing', positionMs: 30000, durationMs: 269000, sampledAtMs: Date.now() });
    await pause(120);
    const widgetStats = await widgetsWin.webContents.executeJavaScript(`({
      noAppJs: typeof openSettings === 'undefined',
      skin: document.querySelector('#desktopWidgetsLayer').dataset.widgetSkin,
      visibleCards: [...document.querySelectorAll('.dwidget-card')].filter(c => !c.hidden).length,
      mediaTitle: document.querySelector('#dwidgetMediaTitle').textContent,
    })`);
    assert.deepEqual(widgetStats, { noAppJs: true, skin: 'neon', visibleCards: 7, mediaTitle: '晴天' });
    assert.deepEqual(widgetErrors, [], 'standalone widgets.html boots with zero console errors');
    widgetsWin.destroy();

    const snapWin = new BrowserWindow({
      width: 1120, height: 680, show: false,
      webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false },
    });
    const snapErrors = [];
    snapWin.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) snapErrors.push(msg); });
    await snapWin.loadFile(path.join(__dirname, '../renderer/snapzones.html'));
    const snapStats = await snapWin.webContents.executeJavaScript(`(() => {
      window.renderSnapZonesOverlay({ visible: true, layout: 'ultrawide-3', activeIndex: 1 });
      const uwCount = document.querySelectorAll('#snapZonesOverlay .snap-zone-cell').length;
      const uwActive = document.querySelectorAll('#snapZonesOverlay .snap-zone-cell')[1]?.classList.contains('is-active');
      window.renderSnapZonesOverlay({ visible: true, layout: 'stack-2', ratio: 55, activeIndex: 0 });
      const stText = document.querySelector('#snapZonesOverlay .snap-zone-cell')?.textContent || '';
      return { noAppJs: typeof openSettings === 'undefined', uwCount, uwActive, has55: stText.includes('55%') };
    })()`);
    assert.deepEqual(snapStats, { noAppJs: true, uwCount: 3, uwActive: true, has55: true });
    assert.deepEqual(snapErrors, [], 'standalone snapzones.html boots with zero console errors');
    snapWin.destroy();

    // 27. v0.32.0: Ultra-Light Standalone topbar.html Smoke Verification (0 console errors, zero app.js weight, Presentation Shield sync)
    await js(`(() => {
      const s = JSON.parse(localStorage.getItem('lume-dock-settings-v1') || '{}');
      Object.assign(s, { theme: 'dark', topBarStyle: 'floating', showSystemMonitor: true, presentationMode: false });
      localStorage.setItem('lume-dock-settings-v1', JSON.stringify(s));
    })()`);
    const topbarWin = new BrowserWindow({
      width: 1280, height: 42, show: false,
      webPreferences: { preload: preloadPath, contextIsolation: true, nodeIntegration: false },
    });
    const topbarErrors = [];
    topbarWin.webContents.on('console-message', (_e, level, msg) => { if (level >= 2) topbarErrors.push(msg); });
    await topbarWin.loadFile(path.join(__dirname, '../renderer/topbar.html'));
    await topbarWin.webContents.executeJavaScript('window.topbarReady');
    topbarWin.webContents.send('dock:media-state', { active: true, title: '稻香', artist: '周杰伦', status: 'Playing' });
    await pause(120);
    const tbBefore = await topbarWin.webContents.executeJavaScript(`({
      noAppJs: typeof openSettings === 'undefined',
      style: document.documentElement.dataset.topbarStyle,
      mediaVisible: !document.querySelector('#tbMediaChip').hidden,
      mediaTitle: document.querySelector('#tbMediaTitle').textContent,
      shield: document.querySelector('#tbPresentBtn').getAttribute('aria-pressed'),
    })`);
    assert.deepEqual(tbBefore, { noAppJs: true, style: 'floating', mediaVisible: true, mediaTitle: '稻香 · 周杰伦', shield: 'false' });
    await topbarWin.webContents.executeJavaScript(`document.querySelector('#tbPresentBtn').click()`);
    await pause(80);
    const tbAfter = await topbarWin.webContents.executeJavaScript(`({
      shield: document.querySelector('#tbPresentBtn').getAttribute('aria-pressed'),
      presAttr: document.documentElement.dataset.presentationMode,
      mediaHidden: document.querySelector('#tbMediaChip').hidden,
      persisted: JSON.parse(localStorage.getItem('lume-dock-settings-v1') || '{}').presentationMode === true,
    })`);
    assert.deepEqual(tbAfter, { shield: 'true', presAttr: 'on', mediaHidden: true, persisted: true });
    assert.deepEqual(topbarErrors, [], 'standalone topbar.html boots with zero console errors');
    topbarWin.destroy();

    console.log('Windows UI passed: .lnk window matching, click focus/cycle, Shift+click new instance, dynamic unpinned running section, hover window popover & quadrant snap/opacity toolbar, UAC tray_hint/uipi_blocked guards, Sub-Dock reorder & file drop, custom launchArgs, multi-account QQ, v0.28.0–v0.32.0 Launcher/Workspace/PowerPlan/CrossMonitor/IncrementalPatch/HotplugBanner/StandalonePages suites.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
