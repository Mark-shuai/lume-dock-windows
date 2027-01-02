const test = require('node:test');
const assert = require('node:assert/strict');
const dockPatch = require('../renderer/dock-patch.js');
const desktopWidgets = require('../renderer/desktop-widgets.js');
const welcomeStudio = require('../renderer/welcome-studio.js');
const themeGallery = require('../renderer/theme-gallery.js');
const themeShare = require('../renderer/theme-share.js');

function makeFakeElement({ tag = 'article', className = '', dataset = {}, attrs = {}, label = '', imgSrc = '' } = {}) {
  const classes = new Set(String(className || '').split(/\s+/).filter(Boolean));
  const attrMap = new Map(Object.entries(attrs));
  const lblNode = label ? { textContent: label } : null;
  const imgNode = imgSrc ? {
    _src: imgSrc,
    getAttribute(k) { return k === 'src' ? this._src : ''; },
    setAttribute(k, v) { if (k === 'src') this._src = v; },
  } : null;
  const btnNode = {
    className: 'dock-icon',
    getAttribute(k) { return k === 'aria-label' ? (attrMap.get('aria-label') || label) : ''; },
  };
  const el = {
    tagName: tag.toUpperCase(),
    dataset: { ...dataset },
    parentNode: null,
    get className() { return [...classes].join(' '); },
    set className(v) {
      classes.clear();
      for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      contains: (c) => classes.has(c),
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
    },
    getAttribute: (k) => attrMap.get(k) || '',
    querySelector: (sel) => {
      if (sel === 'button') return btnNode;
      if (sel === 'img' || sel === '.dock-icon img') return imgNode;
      if (sel === '.dock-label') return lblNode;
      return null;
    },
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    },
  };
  return el;
}

function makeFakeContainer(initial = []) {
  const box = {
    children: [],
    insertBefore(node, ref) {
      if (node.parentNode) node.remove();
      node.parentNode = box;
      const idx = ref ? box.children.indexOf(ref) : -1;
      if (idx >= 0) box.children.splice(idx, 0, node);
      else box.children.push(node);
    },
  };
  for (const n of initial) box.insertBefore(n, null);
  return box;
}

test('v0.30.0 dock-patch preserves unchanged nodes, hydrated icons, and spinning vinyl discs in place', () => {
  const apps = makeFakeElement({ className: 'dock-item launcher-dock-item', dataset: { systemId: 'apps' }, label: '全部应用', imgSrc: 'svg:apps' });
  const spotify = makeFakeElement({ className: 'dock-item is-running is-media-spinning', dataset: { id: 'spotify', iconLoaded: 'true' }, label: 'Spotify', imgSrc: 'data:image/png;base64,AAA' });
  const vscode = makeFakeElement({ className: 'dock-item', dataset: { id: 'vscode' }, label: 'VS Code', imgSrc: 'svg:code' });
  const container = makeFakeContainer([apps, spotify, vscode]);

  assert.equal(dockPatch.computeDockNodeKey(apps), 'sys:apps');
  assert.equal(dockPatch.computeDockNodeKey(spotify), 'item:spotify');

  // Re-render with identical structure (fresh template lacks transient is-running / is-media-spinning classes)
  const appsNext = makeFakeElement({ className: 'dock-item launcher-dock-item', dataset: { systemId: 'apps' }, label: '全部应用', imgSrc: 'svg:apps' });
  const spotifyNext = makeFakeElement({ className: 'dock-item', dataset: { id: 'spotify' }, label: 'Spotify', imgSrc: '' });
  const chromeNew = makeFakeElement({ className: 'dock-item', dataset: { id: 'chrome' }, label: 'Chrome', imgSrc: 'svg:chrome' });
  const vscodeNext = makeFakeElement({ className: 'dock-item', dataset: { id: 'vscode' }, label: 'VS Code', imgSrc: 'svg:code' });

  const stats = dockPatch.patchDockChildren(container, [appsNext, vscodeNext, spotifyNext, chromeNew]);
  assert.equal(stats.reused, 3);
  assert.equal(stats.inserted, 1);
  assert.equal(stats.removed, 0);
  assert.equal(container.children[0], apps, 'apps node reused by reference');
  assert.equal(container.children[1], vscode, 'vscode reordered without recreation');
  assert.equal(container.children[2], spotify, 'spinning vinyl node kept intact without reset');
  assert.equal(container.children[3], chromeNew, 'new node inserted cleanly');
});

test('v0.30.0 desktop-widgets grid snap, layout normalization, and mini calendar math work accurately', () => {
  assert.equal(desktopWidgets.snapToGrid(25), 32);
  assert.equal(desktopWidgets.snapToGrid(23), 16);
  assert.equal(desktopWidgets.snapToGrid('bad'), 0);

  const norm = desktopWidgets.normalizeWidgetLayout({
    clock: { x: 48.4, y: -12 },
    weather: { x: 99999, y: 128 },
    unknownCard: { x: 10, y: 10 },
    notes: { x: 'NaN', y: 20 },
  });
  assert.deepEqual(norm, { clock: { x: 48, y: 0 }, weather: { x: 8000, y: 128 } });

  const cells = desktopWidgets.buildMiniCalendarCells(2026, 11, new Date(2026, 11, 24));
  const days = cells.filter(c => c.day > 0);
  assert.equal(days.length, 31);
  assert.equal(cells.find(c => c.today)?.day, 24);
  assert.equal(cells.filter(c => c.today).length, 1);
});

test('v0.30.0 welcome-studio only auto-shows on brand-new installs without prior settings', () => {
  assert.equal(welcomeStudio.WELCOME_STYLE_PRESETS.length, 4);
  const makeMem = (init = {}) => {
    const map = new Map(Object.entries(init));
    return { getItem: (k) => (map.has(k) ? map.get(k) : null) };
  };
  assert.equal(welcomeStudio.shouldAutoShowWelcome(makeMem()), true);
  assert.equal(welcomeStudio.shouldAutoShowWelcome(makeMem({ [welcomeStudio.WELCOME_DONE_KEY]: '1' })), false);
  assert.equal(welcomeStudio.shouldAutoShowWelcome(makeMem({ 'lume-dock-settings-v1': '{"theme":"dark"}' })), false);
});

test('v0.32.11 welcome-studio awaits beforeOpen before showModal and fires onClose on cancel/dismiss', async () => {
  const order = [];
  const listeners = new Map();
  const fakeDialog = {
    open: false,
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    showModal() { order.push('showModal'); this.open = true; },
    close() { order.push('close'); this.open = false; },
  };
  let closedCount = 0;
  const studio = welcomeStudio.createWelcomeStudio({
    dialogEl: fakeDialog,
    beforeOpen: async () => {
      order.push('beforeOpen:start');
      await new Promise(r => setTimeout(r, 10));
      order.push('beforeOpen:done');
    },
    onClose: () => { closedCount++; order.push('onClose'); },
  });
  await studio.open();
  assert.deepEqual(order, ['beforeOpen:start', 'beforeOpen:done', 'showModal']);
  assert.equal(fakeDialog.open, true);
  // Esc cancel event marks done and invokes onClose
  listeners.get('cancel')?.();
  assert.equal(closedCount, 1);
  // Backdrop click dismisses cleanly
  listeners.get('click')?.({ target: fakeDialog });
  assert.equal(fakeDialog.open, false);
  assert.equal(closedCount, 2);
});

test('v0.30.0 theme-gallery normalizes and filters online community LUME1 themes safely', () => {
  assert.ok(themeGallery.CATEGORIES.some(c => c.id === 'community'));
  const validCode = themeShare.encodeThemeCode({ theme: 'dark', glassStyle: 'liquid', accentColor: '#38BDF8', dockShape: 'shelf-3d', iconReflection: true });
  const raw = [
    { id: 'c1', name: '玩家极光方案', author: '@alice', code: validCode, tags: ['极光', '3D'] },
    { id: 'c2', name: '重复码', author: '@dup', code: validCode },
    { id: 'c3', name: '恶意坏码', author: '@bad', code: 'LUME1:not-valid!!!' },
  ];
  const normalized = themeGallery.normalizeCommunityThemes(raw, themeShare);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].category, 'community');
  assert.equal(normalized[0].settings.dockShape, 'shelf-3d');
  assert.equal(themeGallery.filterGalleryThemes('community', '', normalized).length, 1);
  assert.equal(themeGallery.filterGalleryThemes('community', '极光', normalized).length, 1);
  assert.equal(themeGallery.filterGalleryThemes('all', '', normalized).length, themeGallery.CURATED_THEMES.length + 1);
});

function readAllRustCommandSources() {
  const fs = require('node:fs');
  const path = require('node:path');
  const files = ['lib.rs', 'cmd_config_io.rs', 'cmd_dock.rs', 'cmd_glass_ui.rs', 'cmd_productivity.rs', 'cmd_shortcuts.rs', 'cmd_system_tools.rs'];
  return files
    .map((f) => path.join(__dirname, '../src-tauri/src', f))
    .filter((p) => fs.existsSync(p))
    .map((p) => fs.readFileSync(p, 'utf8'))
    .join('\n');
}

test('v0.32.12 startup Win32/WinRT commands stay async off UI thread and never use unbounded WinRT .get()', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const allCmdRs = readAllRustCommandSources();
  const shellRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_shell.rs'), 'utf8');
  const monitorRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_monitor.rs'), 'utf8');

  for (const cmd of [
    'cmd_set_media_enabled',
    'cmd_control_media',
    'cmd_set_layout',
    'cmd_set_height',
    'cmd_set_popover_open',
    'cmd_set_window_backdrop',
    'cmd_taskbar_status',
    'cmd_get_default_targets',
    'cmd_integration_status',
    'cmd_set_desktop_integration',
    'cmd_set_login_item',
    'cmd_adjust_volume',
    'cmd_run_health_check',
    'cmd_get_diagnostics',
    'cmd_detect_legacy_config',
    'cmd_migrate_legacy_config',
  ]) {
    assert.match(allCmdRs, new RegExp(`async fn ${cmd}\\b`), `${cmd} must be async so it never blocks or deadlocks the Win32 STA UI thread`);
  }

  // No unbounded WinRT `op.get()` (WaitForSingleObject INFINITE) in win_shell.rs / win_media.rs SMTC code
  const mediaRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_media.rs'), 'utf8');
  const nonCommentShell = `${shellRs}\n${mediaRs}`.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.equal(/\.\s*get\(\s*\)/.test(nonCommentShell), false, 'win_shell.rs / win_media.rs must use bounded wait_winrt_info() instead of unbounded WinRT .get()');
  assert.match(mediaRs, /fn wait_winrt_info\b/);
  assert.match(mediaRs, /COINIT_MULTITHREADED/);

  // WebView2 set_zoom(1.0) must ONLY run asynchronously via schedule_zoom_reset (never inline inside WebMessageReceived/setup)
  assert.equal(/\.set_zoom\(/.test(allCmdRs), false, 'command modules must use schedule_zoom_reset() instead of direct .set_zoom()');
  const zoomMatches = monitorRs.match(/\.set_zoom\(/g) || [];
  assert.equal(zoomMatches.length, 1, 'win_monitor.rs should only call .set_zoom() inside schedule_zoom_reset()');
});

test('v0.33.0 system glass & transparent bar switches default OFF and WinRT notification commands stay async/bounded', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const appJs = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const allCmdRs = readAllRustCommandSources();
  const notifRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_notifications.rs'), 'utf8');

  // All 4 system glass / transparent bar toggles MUST default to OFF
  assert.match(appJs, /\bglassNotifications:\s*false\b/);
  assert.match(appJs, /\bglassStartMenu:\s*false\b/);
  assert.match(appJs, /\btopBarTransparent:\s*false\b/);
  assert.match(appJs, /\btaskbarAppearance:\s*'default'/);

  // WinRT notification commands stay async off UI thread with bounded wait_winrt_info (never .get())
  for (const cmd of [
    'cmd_set_glass_notifications_window',
    'cmd_request_notification_access',
    'cmd_list_system_notifications',
    'cmd_dismiss_system_notification',
    'cmd_clear_system_notifications',
  ]) {
    assert.match(allCmdRs, new RegExp(`async fn ${cmd}\\b`), `${cmd} must stay async off the UI thread`);
  }
  const nonCommentNotif = notifRs.split('\n').filter(l => !l.trim().startsWith('//')).join('\n');
  assert.equal(/\.\s*get\(\s*\)/.test(nonCommentNotif), false, 'win_notifications.rs must never call unbounded WinRT .get()');
  assert.match(notifRs, /fn wait_winrt_info\b/);
  assert.match(notifRs, /COINIT_MULTITHREADED/);
});

test('v0.33.1 zero-sync-command policy eliminates Windows logon ABBA deadlocks & Explorer shell race', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const libRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/lib.rs'), 'utf8');
  const allCmdRs = readAllRustCommandSources();
  const monitorRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_monitor.rs'), 'utf8');
  const shellRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_shell.rs'), 'utf8');

  // 1. ZERO synchronous #[tauri::command] functions across all Rust command modules
  const syncCmds = [...allCmdRs.matchAll(/#\[tauri::command\]\s*\n\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+(\w+)/g)].map(m => m[1]);
  assert.deepEqual(syncCmds, [], `All Tauri commands must be async fn to prevent WebView2 WebMessageReceived deadlocks, found: ${syncCmds.join(', ')}`);

  // 2. tray_controls lock must NEVER be held while calling set_text() / set_checked()
  const applyLangBody = libRs.slice(libRs.indexOf('fn apply_tray_language'), libRs.indexOf('struct SharedApp'));
  const syncChecksBody = libRs.slice(libRs.indexOf('fn sync_tray_checks'), libRs.indexOf('fn app_data_dir'));
  assert.match(applyLangBody, /run_on_main_thread/);
  assert.match(syncChecksBody, /run_on_main_thread/);
  assert.equal(/if let Ok\(slot\) = shared\.tray_controls\.lock\(\)/.test(applyLangBody), false);
  assert.equal(/if let Ok\(slot\) = shared\.tray_controls\.lock\(\)/.test(syncChecksBody), false);

  // 3. win_monitor + win_monitor_probe must use cached HWND / IsWindowVisible and non-blocking main-thread dispatch
  const monitorProbeRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_monitor_probe.rs'), 'utf8');
  const monitorCombined = `${monitorRs}\n${monitorProbeRs}`;
  assert.match(monitorCombined, /fn is_window_visible_fast\b/);
  assert.match(monitorCombined, /fn hide_sync_non_blocking\b/);
  assert.match(monitorCombined, /static HWND_CACHE\b/);
  const zOrderBody = monitorProbeRs.slice(monitorProbeRs.indexOf('pub fn apply_window_z_order'), monitorProbeRs.indexOf('pub fn set_window_bounds_phys'));
  assert.match(zOrderBody, /run_on_main_thread/, 'apply_window_z_order must dispatch asynchronously to main thread');

  // 4. Cold-boot logon protection: Explorer shell readiness + PT3S logon trigger delay
  const autostartRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_autostart.rs'), 'utf8');
  assert.match(libRs, /win_shell::wait_for_explorer_shell_ready\(\)/);
  assert.match(shellRs, /fn wait_for_explorer_shell_ready\b/);
  assert.match(autostartRs, /<Delay>PT3S<\/Delay>/);
  assert.match(autostartRs, /fn autostart_task_matches\b/);
});

test('v0.33.2 built-in Windhawk Styler glass generator & zero-injection Rust integration', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const wh = require('../renderer/windhawk-styler.js');

  // 1. Dark Liquid Glass preset adapts Dock settings to Win11 Start Menu & Notification/Calendar configs
  const darkLiquid = wh.buildWindhawkBundle({
    theme: 'dark',
    glassStyle: 'liquid',
    glassTexture: 'aurora',
    glassOpacity: 35,
    glassBlur: 28,
    glassRadius: 24,
    glassHighlight: 80,
    dockBorderWidth: 1,
    dockBorderColor: 'auto',
    accentColor: '#38BDF8',
  }, { isDark: true, preset: 'follow-dock' });

  assert.equal(darkLiquid.startMenu.modId, 'windows-11-start-menu-styler');
  assert.equal(darkLiquid.notificationCenter.modId, 'windows-11-notification-center-styler');
  assert.equal(darkLiquid.profile.isDark, true);
  assert.equal(darkLiquid.profile.specular, true);
  assert.match(darkLiquid.profile.tintHex, /^#[0-9A-F]{8}$/);
  assert.match(darkLiquid.startMenu.yaml, /^theme: ""\n/m);
  assert.match(darkLiquid.startMenu.yaml, /Border#AcrylicBorder/);
  assert.match(darkLiquid.startMenu.yaml, /Border#AcrylicOverlay/);
  assert.match(darkLiquid.startMenu.yaml, /StartMenu\.CategoryControl > Grid > Border/);
  assert.match(darkLiquid.startMenu.yaml, /LinearGradientBrush/);
  assert.match(darkLiquid.notificationCenter.yaml, /Grid#NotificationCenterGrid/);
  assert.match(darkLiquid.notificationCenter.yaml, /Grid#CalendarCenterGrid/);
  assert.match(darkLiquid.notificationCenter.yaml, /ScrollViewer#CalendarControlScrollViewer/);
  assert.match(darkLiquid.notificationCenter.yaml, /ActionCenter\.FocusSessionControl#FocusSessionControl > Grid#FocusGrid/);
  assert.match(darkLiquid.notificationCenter.yaml, /Grid#ControlCenterRegion/);

  // 2. Light Acrylic preset keeps higher tint opacity for dark text legibility
  const lightAcrylic = wh.buildWindhawkBundle({
    theme: 'light',
    glassStyle: 'acrylic',
    glassOpacity: 40,
    glassBlur: 32,
    glassRadius: 18,
    dockBorderWidth: 1,
    dockBorderColor: 'accent',
    accentColor: '#0A84FF',
  }, { isDark: false, preset: 'frosted-acrylic' });
  assert.equal(lightAcrylic.profile.isDark, false);
  assert.ok(lightAcrylic.profile.opacityPercent >= 60, 'Light frosted acrylic must preserve dark text legibility');
  assert.ok(lightAcrylic.profile.blur >= 30);

  // 3. Flat JSON matches Windhawk Advanced settings schema & Rust allowlist key grammar
  const parsedStart = JSON.parse(darkLiquid.startMenu.json);
  const parsedNotif = JSON.parse(darkLiquid.notificationCenter.json);
  assert.equal(parsedStart.theme, '');
  assert.equal(parsedStart['controlStyles[0].target'], 'Border#AcrylicBorder');
  assert.equal(parsedNotif['controlStyles[0].target'], 'Grid#NotificationCenterGrid');
  const keyGrammar = /^(?:theme|disableNewStartMenuLayout|styleConstants\[\d+\]|themeResourceVariables\[\d+\]|controlStyles\[\d+\]\.(?:target|styles\[\d+\]))$/;
  for (const entry of [...darkLiquid.startMenu.entries, ...darkLiquid.notificationCenter.entries]) {
    assert.match(entry.key, keyGrammar, `Flat entry key must pass Rust allowlist: ${entry.key}`);
  }

  // 4. Rust integration is strictly async, allowlisted, zero DLL injection, and switches default OFF
  const allCmdRs = readAllRustCommandSources();
  const whRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_windhawk.rs'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  for (const cmd of [
    'cmd_detect_windhawk_status',
    'cmd_apply_windhawk_mod_settings',
    'cmd_restore_windhawk_mod_settings',
    'cmd_export_windhawk_config',
  ]) {
    assert.match(allCmdRs, new RegExp(`async fn ${cmd}\\b`), `${cmd} must be async`);
  }
  assert.equal(/CreateRemoteThread|VirtualAllocEx|SetWindowsHookEx/.test(whRs), false, 'win_windhawk.rs must remain 100% zero DLL injection');
  assert.match(whRs, /SettingsChangeTime/);
  assert.match(whRs, /save_backup_if_absent/);
  assert.match(appJs, /windhawkStartMenuSync:\s*false/);
  assert.match(appJs, /windhawkNotifCenterSync:\s*false/);
});

test('v0.33.3 built-in GitHub update acceleration enforces mirror failover, jsDelivr fallback, and SHA-256 security', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const updaterRs = fs.readFileSync(path.join(__dirname, '../src-tauri/src/win_updater.rs'), 'utf8');
  const appJs = fs.readFileSync(path.join(__dirname, '../renderer/app.js'), 'utf8');
  const bridgeJs = fs.readFileSync(path.join(__dirname, '../renderer/tauri-bridge.js'), 'utf8');

  assert.match(updaterRs, /BUILTIN_MIRRORS/);
  assert.match(updaterRs, /cdn\.jsdelivr\.net/);
  assert.match(updaterRs, /fn normalize_custom_mirror_prefix\b/);
  assert.match(updaterRs, /fn is_disallowed_mirror_host\b/);
  assert.match(updaterRs, /fn build_api_routes\b/);
  assert.match(updaterRs, /fn build_asset_routes\b/);
  assert.match(updaterRs, /fn check_via_jsdelivr_fallback\b/);
  assert.match(updaterRs, /actual_sha\.eq_ignore_ascii_case\(&expected_sha\)/);
  assert.match(appJs, /updateMirrorMode:\s*'auto'/);
  assert.match(bridgeJs, /mirrorMode/);
});
