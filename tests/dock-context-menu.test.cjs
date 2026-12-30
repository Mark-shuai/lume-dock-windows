const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  canRevealTarget,
  resolveRevealPath,
  buildDockContextMenuTemplate,
} = require('../dock-context-menu');

test('canRevealTarget allows local absolute paths and rejects URLs, UWP IDs and short commands', () => {
  for (const valid of ['C:\\Program Files\\App\\app.exe', 'D:/Docs/report.pdf', '\\\\server\\share\\file.txt']) {
    assert.equal(canRevealTarget(valid, { platform: 'win32' }), true, valid);
  }
  for (const invalid of [
    '', null, 'https://example.com', 'ms-calendar:', 'apps-folder:Vendor.App!Main',
    'wt.exe', 'notepad.exe', 'relative\\path.exe', 'C:\\bad\npath.exe',
  ]) {
    assert.equal(canRevealTarget(invalid, { platform: 'win32' }), false, String(invalid));
  }
});

test('resolveRevealPath prefers real .lnk target when present and falls back cleanly', () => {
  const existing = new Set(['C:\\Apps\\Editor.exe', 'C:\\Shortcuts\\Editor.lnk', 'C:\\Shortcuts\\BrokenTarget.lnk']);
  const existsSync = file => existing.has(file);

  const fromShortcut = resolveRevealPath('C:\\Shortcuts\\Editor.lnk', {
    platform: 'win32',
    existsSync,
    readShortcutLink: () => ({ target: 'C:\\Apps\\Editor.exe' }),
  });
  assert.deepEqual(fromShortcut, { ok: true, path: 'C:\\Apps\\Editor.exe', resolvedFromShortcut: true });

  const fallbackShortcut = resolveRevealPath('C:\\Shortcuts\\BrokenTarget.lnk', {
    platform: 'win32',
    existsSync,
    readShortcutLink: () => ({ target: 'C:\\Missing\\Gone.exe' }),
  });
  assert.deepEqual(fallbackShortcut, { ok: true, path: 'C:\\Shortcuts\\BrokenTarget.lnk', resolvedFromShortcut: false });

  const missingFile = resolveRevealPath('C:\\Missing\\File.exe', { platform: 'win32', existsSync });
  assert.equal(missingFile.ok, false);

  const url = resolveRevealPath('https://example.com', { platform: 'win32', existsSync });
  assert.equal(url.ok, false);
});

test('buildDockContextMenuTemplate constructs exact actions for all Dock entry types', () => {
  const picked = [];
  const collect = descriptor => {
    picked.length = 0;
    const template = buildDockContextMenuTemplate(descriptor, {
      platform: 'win32',
      onSelect: action => picked.push(action),
    });
    const labels = template.map(item => item.type === 'separator' ? '---' : item.label);
    for (const item of template) item.click?.();
    return { labels, actions: [...picked] };
  };

  assert.deepEqual(collect({ kind: 'item', target: 'C:\\Tools\\Code.exe' }), {
    labels: ['打开', '在资源管理器中显示', '---', '更换图标…', '取消固定', '---', '打开程序坞设置…'],
    actions: ['open', 'reveal', 'edit-icon', 'unpin', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'item', target: 'https://www.bing.com' }), {
    labels: ['打开', '---', '更换图标…', '取消固定', '---', '打开程序坞设置…'],
    actions: ['open', 'edit-icon', 'unpin', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'separator' }), {
    labels: ['移除分隔线', '---', '打开程序坞设置…'],
    actions: ['remove-separator', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'recycle-bin' }), {
    labels: ['打开回收站', '清空回收站…', '---', '更换图标…', '---', '打开程序坞设置…'],
    actions: ['open-recycle-bin', 'empty-recycle-bin', 'edit-icon', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'removable-drive', target: 'E:\\' }), {
    labels: ['打开可移动磁盘', '---', '⏏ 安全弹出磁盘', '---', '打开程序坞设置…'],
    actions: ['open-drive', 'eject-drive', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'dock-clock', clockStyle: 'time-seconds', clockPosition: 'float-right', clockFont: 'neon-led' }), {
    labels: ['打开农历迷你月历', '---', '  时间 + 日期星期', '● 时间 + 实时秒数', '  大字纯时间', '切换显示位置', '切换时钟字体', '---', '调节圆角、大小、字体与位置…', '系统日期与时间设置', '隐藏时间方块'],
    actions: ['open-calendar', 'clock-style:time-date', 'clock-style:time-seconds', 'clock-style:time-only', 'open-clock-settings', 'open-date-settings', 'hide-dock-clock'],
  });
  const clockPosPicked = [];
  const clockMenu = buildDockContextMenuTemplate(
    { kind: 'dock-clock', clockStyle: 'time-date', clockPosition: 'float-right', clockFont: 'neon-led' },
    { platform: 'win32', onSelect: action => clockPosPicked.push(action) },
  );
  const posSub = clockMenu.find(e => e.label === '切换显示位置');
  assert.ok(posSub && Array.isArray(posSub.submenu) && posSub.submenu.length === 5);
  assert.equal(posSub.submenu[3].label, '● 程序坞外右侧（独立悬浮方块）');
  posSub.submenu[2].click();
  posSub.submenu[3].click();
  assert.deepEqual(clockPosPicked, ['clock-pos:left', 'clock-pos:float-right']);
  const fontSub = clockMenu.find(e => e.label === '切换时钟字体');
  assert.ok(fontSub && Array.isArray(fontSub.submenu) && fontSub.submenu.length === 7);
  assert.equal(fontSub.submenu[5].label, '● 赛博霓虹数码（Neon LED）');
  clockPosPicked.length = 0;
  fontSub.submenu[1].click();
  fontSub.submenu[5].click();
  assert.deepEqual(clockPosPicked, ['clock-font:mono', 'clock-font:neon-led']);
  assert.deepEqual(collect({ kind: 'dock-clock', clockStyle: 'time-only', clockPosition: 'left', lang: 'en-US' }), {
    labels: ['Open Mini Lunar Calendar', '---', '  Time & Date', '  Time & Live Seconds', '● Large Time Only', 'Clock Position', 'Clock Font', '---', 'Customize Size, Font & Position…', 'Windows Date & Time Settings', 'Hide Dock Clock Tile'],
    actions: ['open-calendar', 'clock-style:time-date', 'clock-style:time-seconds', 'clock-style:time-only', 'open-clock-settings', 'open-date-settings', 'hide-dock-clock'],
  });
  assert.deepEqual(collect({ kind: 'apps' }), {
    labels: ['打开全部应用', '---', '更换图标…', '---', '打开程序坞设置…'],
    actions: ['open-apps', 'edit-icon', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'settings' }), {
    labels: ['打开程序坞设置', '电源操作', '---', '从程序坞隐藏设置图标', '更换图标…'],
    actions: ['open-settings', 'toggle-settings-in-dock', 'edit-icon'],
  });
  assert.deepEqual(collect({ kind: 'dock-bg', settingsInDock: false }), {
    labels: ['打开程序坞设置', '电源操作', '---', '在程序坞显示设置图标'],
    actions: ['open-settings', 'toggle-settings-in-dock'],
  });
  assert.deepEqual(collect({ kind: 'dock-bg', settingsInDock: true, lang: 'en-US' }), {
    labels: ['Open Dock Settings', 'Power', '---', 'Hide Settings Icon from Dock'],
    actions: ['open-settings', 'toggle-settings-in-dock'],
  });
  const powerPicked = [];
  const settingsTpl = buildDockContextMenuTemplate({ kind: 'settings' }, { platform: 'win32', onSelect: a => powerPicked.push(a) });
  const powerMenu = settingsTpl.find(e => e.label === '电源操作');
  assert.ok(powerMenu && Array.isArray(powerMenu.submenu));
  assert.deepEqual(powerMenu.submenu.map(e => e.label), ['关机…', '重启…', '睡眠', '锁屏', '注销…']);
  powerMenu.submenu.forEach(e => e.click());
  assert.deepEqual(powerPicked, ['power:shutdown', 'power:restart', 'power:sleep', 'power:lock', 'power:sign-out']);
  assert.deepEqual(collect({ kind: 'unknown' }), { labels: [], actions: [] });

  assert.deepEqual(collect({
    kind: 'item',
    target: 'C:\\Tools\\Code.exe',
    windows: [
      { hwnd: '101', title: 'main.js', active: true, minimized: false },
      { hwnd: '102', title: 'README.md', active: false, minimized: true },
    ],
  }), {
    labels: ['● main.js', '○ README.md（已最小化）', '---', '新建窗口', '在资源管理器中显示', '---', '更换图标…', '取消固定', '---', '关闭全部窗口 (2)', '---', '打开程序坞设置…'],
    actions: ['focus-window:101', 'focus-window:102', 'open', 'reveal', 'edit-icon', 'unpin', 'close-all-windows', 'open-settings'],
  });

  assert.deepEqual(collect({
    kind: 'running-app',
    target: 'C:\\Windows\\System32\\notepad.exe',
    windows: [{ hwnd: '201', title: 'Notes.txt', active: false, minimized: false }],
  }), {
    labels: ['  Notes.txt', '---', '固定到程序坞', '新建窗口', '在资源管理器中显示', '---', '关闭窗口', '---', '打开程序坞设置…'],
    actions: ['focus-window:201', 'pin-running', 'open-running', 'reveal-running', 'close-all-windows', 'open-settings'],
  });

  assert.deepEqual(collect({
    kind: 'settings',
    profiles: [
      { id: 'default', name: '默认', active: true },
      { id: 'work', name: '办公', active: false },
    ],
  }), {
    labels: ['打开程序坞设置', '电源操作', '---', '● 场景：默认', '  场景：办公', '---', '从程序坞隐藏设置图标', '更换图标…'],
    actions: ['open-settings', 'switch-profile:default', 'switch-profile:work', 'toggle-settings-in-dock', 'edit-icon'],
  });

  // Virtual App Group context menu & "Move to Group" submenu on pinned items
  assert.deepEqual(collect({ kind: 'group', name: '开发工具' }), {
    labels: ['打开分组', '重命名分组…', '解散分组（移回程序坞）', '---', '更换图标…', '移除分组', '---', '打开程序坞设置…'],
    actions: ['open-group', 'rename-group', 'ungroup', 'edit-icon', 'unpin', 'open-settings'],
  });

  const subPicked = [];
  const itemWithGroups = buildDockContextMenuTemplate(
    { kind: 'item', target: 'C:\\Tools\\Code.exe', groups: [{ id: 'g1', name: '开发工具' }] },
    { platform: 'win32', onSelect: action => subPicked.push(action) },
  );
  const moveMenu = itemWithGroups.find(e => e.label === '移入分组');
  assert.ok(moveMenu && Array.isArray(moveMenu.submenu));
  assert.deepEqual(moveMenu.submenu.map(e => e.type === 'separator' ? '---' : e.label), ['开发工具', '---', '新建分组并移入…']);
  moveMenu.submenu[0].click();
  moveMenu.submenu[2].click();
  assert.deepEqual(subPicked, ['move-to-group:g1', 'move-to-new-group']);

  // English context menu labels when lang === 'en-US'
  assert.deepEqual(collect({ kind: 'group', name: 'Dev', lang: 'en-US' }), {
    labels: ['Open Group', 'Rename Group…', 'Ungroup (Return to Dock)', '---', 'Change Icon…', 'Remove Group', '---', 'Dock Settings…'],
    actions: ['open-group', 'rename-group', 'ungroup', 'edit-icon', 'unpin', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'recycle-bin', lang: 'en-US' }), {
    labels: ['Open Recycle Bin', 'Empty Recycle Bin…', '---', 'Change Icon…', '---', 'Dock Settings…'],
    actions: ['open-recycle-bin', 'empty-recycle-bin', 'edit-icon', 'open-settings'],
  });
  // Phase 2: Group expand mode toggle & Dock live widgets context menus
  assert.deepEqual(collect({ kind: 'group', name: '开发工具', groupExpandMode: 'grid' }), {
    labels: ['打开分组', '重命名分组…', '切换为子坞条展开 (Sub-Dock)', '解散分组（移回程序坞）', '---', '更换图标…', '移除分组', '---', '打开程序坞设置…'],
    actions: ['open-group', 'rename-group', 'toggle-group-expand-mode', 'ungroup', 'edit-icon', 'unpin', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'group', name: 'Dev', groupExpandMode: 'subdock', lang: 'en-US' }), {
    labels: ['Open Group', 'Rename Group…', 'Switch to Grid Popover', 'Ungroup (Return to Dock)', '---', 'Change Icon…', 'Remove Group', '---', 'Dock Settings…'],
    actions: ['open-group', 'rename-group', 'toggle-group-expand-mode', 'ungroup', 'edit-icon', 'unpin', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'cpu' }), {
    labels: ['查看实时性能曲线', '打开任务管理器', '---', '仪表盘样式与模块设置…', '隐藏此仪表盘图标'],
    actions: ['open-widget-detail', 'open-taskmgr', 'open-widget-settings', 'hide-widget'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'weather', lang: 'en-US' }), {
    labels: ['Open Weather Details', 'Refresh Weather Now', '---', 'Widget Style & Settings…', 'Hide This Widget'],
    actions: ['open-widget-detail', 'refresh-weather', 'open-widget-settings', 'hide-widget'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'volume' }), {
    labels: ['展开音量与混音器', '静音 / 取消静音', '---', '仪表盘样式与模块设置…', '隐藏此仪表盘图标'],
    actions: ['open-widget-detail', 'toggle-mute', 'open-widget-settings', 'hide-widget'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'battery' }), {
    labels: ['电源与电池设置', '---', '仪表盘样式与模块设置…', '隐藏此仪表盘图标'],
    actions: ['open-power-settings', 'open-widget-settings', 'hide-widget'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'disk' }), {
    labels: ['打开系统盘', '查看实时性能曲线', '---', '仪表盘样式与模块设置…', '隐藏此仪表盘图标'],
    actions: ['open-this-pc', 'open-widget-detail', 'open-widget-settings', 'hide-widget'],
  });
  assert.deepEqual(collect({ kind: 'dock-widget', widgetKind: 'clock', lang: 'en-US' }), {
    labels: ['Open Mini Lunar Calendar', 'Windows Date & Time Settings', '---', 'Widget Style & Settings…', 'Hide This Widget'],
    actions: ['open-widget-detail', 'open-date-settings', 'open-widget-settings', 'hide-widget'],
  });
  // System Tray folder & app context menus (orientation submenu + per-app Dock visibility toggle)
  const trayFolderRes = collect({ kind: 'tray-folder', trayLayout: 'vertical' });
  assert.deepEqual(trayFolderRes, {
    labels: ['打开后台托盘面板', '托盘按钮排列方式', '显示 / 隐藏数量角标', '切换平铺展开 / 折叠收纳', '---', '展开系统隐藏托盘 (Win+B)', '---', '打开程序坞设置…'],
    actions: ['open-tray-drawer', 'toggle-tray-badge', 'toggle-tray-mode', 'open-tray-overflow', 'open-settings'],
  });
  const trayFolderPicked = [];
  const trayFolderMenu = buildDockContextMenuTemplate(
    { kind: 'tray-folder', trayLayout: 'vertical' },
    { platform: 'win32', onSelect: a => trayFolderPicked.push(a) },
  );
  const trayLayoutSub = trayFolderMenu.find(e => e.label === '托盘按钮排列方式');
  assert.ok(trayLayoutSub && Array.isArray(trayLayoutSub.submenu) && trayLayoutSub.submenu.length === 3);
  assert.equal(trayLayoutSub.submenu[1].label, '● 竖向排列（双行竖叠 / 列表）');
  trayLayoutSub.submenu.forEach(e => e.click());
  assert.deepEqual(trayFolderPicked, ['tray-layout:horizontal', 'tray-layout:vertical', 'tray-layout:grid']);

  assert.deepEqual(collect({ kind: 'tray-app', target: 'C:\\Apps\\WeChat\\WeChat.exe', trayShownOnDock: true, trayLayout: 'horizontal' }), {
    labels: ['打开 / 唤起窗口', '呼出原软件托盘菜单', '从 Dock 栏收起（仅留托盘抽屉）', '固定为常用应用图标', '在资源管理器中显示', '---', '托盘按钮排列方式', '从托盘区隐藏此应用', '---', '打开程序坞设置…'],
    actions: ['wake-tray-app', 'native-tray-menu', 'toggle-tray-dock-pin', 'pin-tray-app', 'reveal-tray-app', 'hide-tray-app', 'open-settings'],
  });
  assert.deepEqual(collect({ kind: 'tray-app', target: 'C:\\Apps\\WeChat\\WeChat.exe', trayShownOnDock: false, trayLayout: 'grid', lang: 'en-US' }), {
    labels: ['Show Window', 'Open App Native Tray Menu', 'Show on Dock Bar', 'Pin as Dock App', 'Show in Explorer', '---', 'Tray Layout', 'Hide From Dock Tray', '---', 'Dock Settings…'],
    actions: ['wake-tray-app', 'native-tray-menu', 'toggle-tray-dock-pin', 'pin-tray-app', 'reveal-tray-app', 'hide-tray-app', 'open-settings'],
  });
});
