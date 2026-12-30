const path = require('node:path');

function isLocalAbsolutePath(value, platform = process.platform) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096 || /[\x00-\x1f\x7f]/.test(value)) return false;
  const trimmed = value.trim();
  if (platform === 'win32') return /^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/i.test(trimmed);
  return path.posix.isAbsolute(trimmed);
}

function canRevealTarget(target, { platform = process.platform } = {}) {
  if (!isLocalAbsolutePath(target, platform)) return false;
  const trimmed = target.trim();
  if (/^(?:apps-folder:|https?:|mailto:|ms-[a-z\d-]+:|file:)/i.test(trimmed)) return false;
  return true;
}

// Resolve a local file/folder path for "Show in Explorer". For .lnk shortcuts
// (including collected copies in userData/Shortcuts), prefer the real target
// when it exists locally, and fall back to the shortcut file itself.
function resolveRevealPath(target, { platform = process.platform, readShortcutLink = null, existsSync = null } = {}) {
  if (!canRevealTarget(target, { platform })) {
    return { ok: false, message: '该入口不是本地文件或文件夹，无法打开所在位置' };
  }
  const trimmed = target.trim();
  const exists = typeof existsSync === 'function' ? file => { try { return Boolean(existsSync(file)); } catch { return false; } } : () => true;

  if (platform === 'win32' && /\.lnk$/i.test(trimmed) && typeof readShortcutLink === 'function') {
    try {
      const details = readShortcutLink(trimmed);
      const linked = typeof details?.target === 'string' ? details.target.trim() : '';
      if (canRevealTarget(linked, { platform }) && exists(linked)) {
        return { ok: true, path: linked, resolvedFromShortcut: true };
      }
    } catch { /* Fall back to the shortcut itself when readable. */ }
  }

  if (!exists(trimmed)) {
    return { ok: false, message: '找不到该文件或文件夹，可能已被移动或删除' };
  }
  return { ok: true, path: trimmed, resolvedFromShortcut: false };
}

function buildDockContextMenuTemplate(descriptor, { platform = process.platform, onSelect = () => {} } = {}) {
  const kind = descriptor?.kind;
  const isEn = descriptor?.lang === 'en-US';
  const L = (zh, en) => (isEn ? en : zh);
  const pick = action => () => onSelect(action);

  if (kind === 'separator') {
    return [
      { label: L('移除分隔线', 'Remove Divider'), click: pick('remove-separator') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    ];
  }
  if (kind === 'group') {
    const mode = descriptor?.groupExpandMode;
    const rows = [
      { label: L('打开分组', 'Open Group'), click: pick('open-group') },
      { label: L('重命名分组…', 'Rename Group…'), click: pick('rename-group') },
    ];
    if (mode === 'grid' || mode === 'subdock') {
      rows.push({
        label: mode === 'subdock' ? L('切换为网格弹窗展开', 'Switch to Grid Popover') : L('切换为子坞条展开 (Sub-Dock)', 'Switch to Sub-Dock Strip'),
        click: pick('toggle-group-expand-mode'),
      });
    }
    rows.push(
      { label: L('解散分组（移回程序坞）', 'Ungroup (Return to Dock)'), click: pick('ungroup') },
      { type: 'separator' },
      { label: L('更换图标…', 'Change Icon…'), click: pick('edit-icon') },
      { label: L('移除分组', 'Remove Group'), click: pick('unpin') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    );
    return rows;
  }
  if (kind === 'dock-widget') {
    const wk = descriptor?.widgetKind || 'cpu';
    if (wk === 'weather') {
      return [
        { label: L('查看实时天气详情', 'Open Weather Details'), click: pick('open-widget-detail') },
        { label: L('立即刷新天气', 'Refresh Weather Now'), click: pick('refresh-weather') },
        { type: 'separator' },
        { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
        { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
      ];
    }
    if (wk === 'volume') {
      return [
        { label: L('展开音量与混音器', 'Open Volume & App Mixer'), click: pick('open-widget-detail') },
        { label: L('静音 / 取消静音', 'Toggle Mute'), click: pick('toggle-mute') },
        { type: 'separator' },
        { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
        { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
      ];
    }
    if (wk === 'battery') {
      return [
        { label: L('电源与电池设置', 'Power & Battery Settings'), click: pick('open-power-settings') },
        { type: 'separator' },
        { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
        { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
      ];
    }
    if (wk === 'disk') {
      return [
        { label: L('打开系统盘', 'Open System Drive'), click: pick('open-this-pc') },
        { label: L('查看实时性能曲线', 'Open Live Performance Card'), click: pick('open-widget-detail') },
        { type: 'separator' },
        { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
        { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
      ];
    }
    if (wk === 'clock') {
      return [
        { label: L('打开农历迷你月历', 'Open Mini Lunar Calendar'), click: pick('open-widget-detail') },
        { label: L('系统日期与时间设置', 'Windows Date & Time Settings'), click: pick('open-date-settings') },
        { type: 'separator' },
        { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
        { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
      ];
    }
    return [
      { label: L('查看实时性能曲线', 'Open Live Performance Card'), click: pick('open-widget-detail') },
      { label: L('打开任务管理器', 'Open Task Manager'), click: pick('open-taskmgr') },
      { type: 'separator' },
      { label: L('仪表盘样式与模块设置…', 'Widget Style & Settings…'), click: pick('open-widget-settings') },
      { label: L('隐藏此仪表盘图标', 'Hide This Widget'), click: pick('hide-widget') },
    ];
  }
  if (kind === 'recycle-bin') {
    return [
      { label: L('打开回收站', 'Open Recycle Bin'), click: pick('open-recycle-bin') },
      { label: L('清空回收站…', 'Empty Recycle Bin…'), click: pick('empty-recycle-bin') },
      { type: 'separator' },
      { label: L('更换图标…', 'Change Icon…'), click: pick('edit-icon') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    ];
  }
  if (kind === 'removable-drive') {
    return [
      { label: L('打开可移动磁盘', 'Open Removable Drive'), click: pick('open-drive') },
      { type: 'separator' },
      { label: L('⏏ 安全弹出磁盘', 'Eject Drive Safely'), click: pick('eject-drive') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    ];
  }
  if (kind === 'dock-clock') {
    const cur = descriptor?.clockStyle || 'time-date';
    const curPos = descriptor?.clockPosition || 'right';
    const curFont = descriptor?.clockFont || 'system';
    const mark = key => (cur === key ? '● ' : '  ');
    const pmark = key => (curPos === key ? '● ' : '  ');
    const fmark = key => (curFont === key ? '● ' : '  ');
    return [
      { label: L('打开农历迷你月历', 'Open Mini Lunar Calendar'), click: pick('open-calendar') },
      { type: 'separator' },
      { label: `${mark('time-date')}${L('时间 + 日期星期', 'Time & Date')}`, click: pick('clock-style:time-date') },
      { label: `${mark('time-seconds')}${L('时间 + 实时秒数', 'Time & Live Seconds')}`, click: pick('clock-style:time-seconds') },
      { label: `${mark('time-only')}${L('大字纯时间', 'Large Time Only')}`, click: pick('clock-style:time-only') },
      {
        label: L('切换显示位置', 'Clock Position'),
        submenu: [
          { label: `${pmark('right')}${L('程序坞最右侧', 'Far Right of Dock')}`, click: pick('clock-pos:right') },
          { label: `${pmark('before-tray')}${L('应用与托盘之间（托盘前）', 'Before Tray Area')}`, click: pick('clock-pos:before-tray') },
          { label: `${pmark('left')}${L('程序坞最左侧', 'Far Left of Dock')}`, click: pick('clock-pos:left') },
          { label: `${pmark('float-right')}${L('程序坞外右侧（独立悬浮方块）', 'Floating Right Outside Dock')}`, click: pick('clock-pos:float-right') },
          { label: `${pmark('float-left')}${L('程序坞外左侧（独立悬浮方块）', 'Floating Left Outside Dock')}`, click: pick('clock-pos:float-left') },
        ],
      },
      {
        label: L('切换时钟字体', 'Clock Font'),
        submenu: [
          { label: `${fmark('system')}${L('系统默认（Segoe UI）', 'System Default (Segoe UI)')}`, click: pick('clock-font:system') },
          { label: `${fmark('mono')}${L('极客等宽数字（Mono）', 'Monospace (Cascadia / Consolas)')}`, click: pick('clock-font:mono') },
          { label: `${fmark('condensed')}${L('修长紧凑表盘（Condensed）', 'Condensed Display (Bahnschrift)')}`, click: pick('clock-font:condensed') },
          { label: `${fmark('rounded')}${L('圆润现代无衬线（Rounded）', 'Rounded Modern (Trebuchet)')}`, click: pick('clock-font:rounded') },
          { label: `${fmark('serif')}${L('优雅报刊衬线（Serif）', 'Editorial Serif (Georgia)')}`, click: pick('clock-font:serif') },
          { label: `${fmark('neon-led')}${L('赛博霓虹数码（Neon LED）', 'Cyber Neon LED')}`, click: pick('clock-font:neon-led') },
          { label: `${fmark('hand')}${L('手写随笔体（Handwritten）', 'Handwritten Script')}`, click: pick('clock-font:hand') },
        ],
      },
      { type: 'separator' },
      { label: L('调节圆角、大小、字体与位置…', 'Customize Size, Font & Position…'), click: pick('open-clock-settings') },
      { label: L('系统日期与时间设置', 'Windows Date & Time Settings'), click: pick('open-date-settings') },
      { label: L('隐藏时间方块', 'Hide Dock Clock Tile'), click: pick('hide-dock-clock') },
    ];
  }
  if (kind === 'tray-folder') {
    const curLayout = descriptor?.trayLayout || 'horizontal';
    const lmark = k => (curLayout === k ? '● ' : '  ');
    return [
      { label: L('打开后台托盘面板', 'Open Background Tray Drawer'), click: pick('open-tray-drawer') },
      {
        label: L('托盘按钮排列方式', 'Tray Layout'),
        submenu: [
          { label: `${lmark('horizontal')}${L('横向排列（单行胶囊）', 'Horizontal Strip')}`, click: pick('tray-layout:horizontal') },
          { label: `${lmark('vertical')}${L('竖向排列（双行竖叠 / 列表）', 'Vertical Stack / List')}`, click: pick('tray-layout:vertical') },
          { label: `${lmark('grid')}${L('紧凑宫格（4 列网格）', 'Compact Grid')}`, click: pick('tray-layout:grid') },
        ],
      },
      { label: L('显示 / 隐藏数量角标', 'Show / Hide Count Badge'), click: pick('toggle-tray-badge') },
      { label: L('切换平铺展开 / 折叠收纳', 'Toggle Expanded / Collapsed Tray'), click: pick('toggle-tray-mode') },
      { type: 'separator' },
      { label: L('展开系统隐藏托盘 (Win+B)', 'Open System Hidden Tray (Win+B)'), click: pick('open-tray-overflow') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    ];
  }
  if (kind === 'tray-app') {
    const shownOnDock = descriptor?.trayShownOnDock === true;
    const curLayout = descriptor?.trayLayout || 'horizontal';
    const lmark = k => (curLayout === k ? '● ' : '  ');
    const target = typeof descriptor?.target === 'string' ? descriptor.target.trim() : '';
    const rows = [
      { label: L('打开 / 唤起窗口', 'Show Window'), click: pick('wake-tray-app') },
      { label: L('呼出原软件托盘菜单', 'Open App Native Tray Menu'), click: pick('native-tray-menu') },
      {
        label: shownOnDock
          ? L('从 Dock 栏收起（仅留托盘抽屉）', 'Remove from Dock Bar (Keep in Tray)')
          : L('在 Dock 栏上显示', 'Show on Dock Bar'),
        click: pick('toggle-tray-dock-pin'),
      },
    ];
    if (target) rows.push({ label: L('固定为常用应用图标', 'Pin as Dock App'), click: pick('pin-tray-app') });
    if (canRevealTarget(target, { platform })) {
      rows.push({ label: platform === 'win32' ? L('在资源管理器中显示', 'Show in Explorer') : L('打开文件所在位置', 'Reveal in Folder'), click: pick('reveal-tray-app') });
    }
    rows.push(
      { type: 'separator' },
      {
        label: L('托盘按钮排列方式', 'Tray Layout'),
        submenu: [
          { label: `${lmark('horizontal')}${L('横向排列（单行胶囊）', 'Horizontal Strip')}`, click: pick('tray-layout:horizontal') },
          { label: `${lmark('vertical')}${L('竖向排列（双行竖叠 / 列表）', 'Vertical Stack / List')}`, click: pick('tray-layout:vertical') },
          { label: `${lmark('grid')}${L('紧凑宫格（4 列网格）', 'Compact Grid')}`, click: pick('tray-layout:grid') },
        ],
      },
      { label: L('从托盘区隐藏此应用', 'Hide From Dock Tray'), click: pick('hide-tray-app') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    );
    return rows;
  }
  if (kind === 'apps') {
    return [
      { label: L('打开全部应用', 'Open All Apps'), click: pick('open-apps') },
      { type: 'separator' },
      { label: L('更换图标…', 'Change Icon…'), click: pick('edit-icon') },
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    ];
  }
  if (kind === 'settings' || kind === 'dock-bg') {
    const items = [
      { label: L('打开程序坞设置', 'Open Dock Settings'), click: pick('open-settings') },
      {
        label: L('电源操作', 'Power'),
        submenu: [
          { label: L('关机…', 'Shut Down…'), click: pick('power:shutdown') },
          { label: L('重启…', 'Restart…'), click: pick('power:restart') },
          { label: L('睡眠', 'Sleep'), click: pick('power:sleep') },
          { label: L('锁屏', 'Lock Screen'), click: pick('power:lock') },
          { label: L('注销…', 'Sign Out…'), click: pick('power:sign-out') },
        ],
      },
    ];
    const profiles = Array.isArray(descriptor?.profiles) ? descriptor.profiles.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string').slice(0, 6) : [];
    if (profiles.length > 1) {
      items.push({ type: 'separator' });
      for (const p of profiles) {
        const prefix = p.active ? '● ' : '  ';
        items.push({ label: `${prefix}${L('场景：', 'Profile: ')}${p.name.slice(0, 24)}`, click: pick(`switch-profile:${p.id}`) });
      }
    }
    if (kind === 'settings') {
      items.push(
        { type: 'separator' },
        { label: L('从程序坞隐藏设置图标', 'Hide Settings Icon from Dock'), click: pick('toggle-settings-in-dock') },
        { label: L('更换图标…', 'Change Icon…'), click: pick('edit-icon') },
      );
    } else {
      const showing = descriptor?.settingsInDock === true;
      items.push(
        { type: 'separator' },
        {
          label: showing
            ? L('从程序坞隐藏设置图标', 'Hide Settings Icon from Dock')
            : L('在程序坞显示设置图标', 'Show Settings Icon on Dock'),
          click: pick('toggle-settings-in-dock'),
        },
      );
    }
    return items;
  }
  if (kind === 'running-app') {
    const target = typeof descriptor?.target === 'string' ? descriptor.target.trim() : '';
    const windows = Array.isArray(descriptor?.windows) ? descriptor.windows.filter(w => w && typeof w.hwnd === 'string' && /^\d{1,20}$/.test(w.hwnd)).slice(0, 6) : [];
    const items = [];
    if (windows.length) {
      for (const w of windows) {
        const rawTitle = typeof w.title === 'string' ? w.title.replace(/[\x00-\x1f\x7f]/g, ' ').trim() : '';
        const clipped = rawTitle.length > 42 ? rawTitle.slice(0, 41) + '…' : (rawTitle || L('未命名窗口', 'Untitled Window'));
        const prefix = w.active ? '● ' : (w.minimized ? '○ ' : '  ');
        items.push({ label: `${prefix}${clipped}${w.minimized ? L('（已最小化）', ' (Minimized)') : ''}`, click: pick(`focus-window:${w.hwnd}`) });
      }
      items.push({ type: 'separator' });
    }
    items.push({ label: L('固定到程序坞', 'Pin to Dock'), click: pick('pin-running') });
    if (target) {
      items.push({ label: L('新建窗口', 'New Window'), click: pick('open-running') });
    }
    if (canRevealTarget(target, { platform })) {
      items.push({
        label: platform === 'win32'
          ? L('在资源管理器中显示', 'Show in Explorer')
          : L('打开文件所在位置', 'Reveal in Folder'),
        click: pick('reveal-running'),
      });
    }
    if (windows.length) {
      items.push(
        { type: 'separator' },
        {
          label: windows.length > 1
            ? (isEn ? `Close All Windows (${windows.length})` : `关闭全部窗口 (${windows.length})`)
            : L('关闭窗口', 'Close Window'),
          click: pick('close-all-windows'),
        },
      );
    }
    items.push(
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    );
    return items;
  }
  if (kind === 'item') {
    const target = typeof descriptor?.target === 'string' ? descriptor.target.trim() : '';
    const windows = Array.isArray(descriptor?.windows) ? descriptor.windows.filter(w => w && typeof w.hwnd === 'string' && /^\d{1,20}$/.test(w.hwnd)).slice(0, 6) : [];
    const items = [];
    if (windows.length) {
      for (const w of windows) {
        const rawTitle = typeof w.title === 'string' ? w.title.replace(/[\x00-\x1f\x7f]/g, ' ').trim() : '';
        const clipped = rawTitle.length > 42 ? rawTitle.slice(0, 41) + '…' : (rawTitle || L('未命名窗口', 'Untitled Window'));
        const prefix = w.active ? '● ' : (w.minimized ? '○ ' : '  ');
        items.push({ label: `${prefix}${clipped}${w.minimized ? L('（已最小化）', ' (Minimized)') : ''}`, click: pick(`focus-window:${w.hwnd}`) });
      }
      items.push({ type: 'separator' });
      items.push({ label: L('新建窗口', 'New Window'), click: pick('open') });
    } else {
      items.push({ label: L('打开', 'Open'), click: pick('open') });
    }
    if (canRevealTarget(target, { platform })) {
      items.push({
        label: platform === 'win32'
          ? L('在资源管理器中显示', 'Show in Explorer')
          : L('打开文件所在位置', 'Reveal in Folder'),
        click: pick('reveal'),
      });
    }
    items.push({ type: 'separator' });
    if (Array.isArray(descriptor?.groups)) {
      const groups = descriptor.groups
        .filter(g => g && typeof g.id === 'string' && typeof g.name === 'string')
        .slice(0, 12);
      const groupSubmenu = groups.map(g => ({
        label: g.name.slice(0, 32),
        click: pick(`move-to-group:${g.id}`),
      }));
      if (groupSubmenu.length) groupSubmenu.push({ type: 'separator' });
      groupSubmenu.push({ label: L('新建分组并移入…', 'New Group & Move…'), click: pick('move-to-new-group') });
      items.push({ label: L('移入分组', 'Move to Group'), submenu: groupSubmenu });
    }
    items.push(
      { label: L('更换图标…', 'Change Icon…'), click: pick('edit-icon') },
      { label: L('取消固定', 'Unpin'), click: pick('unpin') },
    );
    if (windows.length) {
      items.push(
        { type: 'separator' },
        {
          label: windows.length > 1
            ? (isEn ? `Close All Windows (${windows.length})` : `关闭全部窗口 (${windows.length})`)
            : L('关闭窗口', 'Close Window'),
          click: pick('close-all-windows'),
        },
      );
    }
    items.push(
      { type: 'separator' },
      { label: L('打开程序坞设置…', 'Dock Settings…'), click: pick('open-settings') },
    );
    return items;
  }
  return [];
}

module.exports = {
  canRevealTarget,
  resolveRevealPath,
  buildDockContextMenuTemplate,
};
