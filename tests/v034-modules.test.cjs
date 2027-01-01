const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const islandHub = require(path.join(ROOT, 'renderer/island-hub.js'));
const otpParser = require(path.join(ROOT, 'renderer/otp-parser.js'));
const qrCode = require(path.join(ROOT, 'renderer/qr-code.js'));
const dockIslands = require(path.join(ROOT, 'renderer/dock-islands.js'));
const altTabSwitcher = require(path.join(ROOT, 'renderer/alt-tab-switcher.js'));

test('v0.34.0 island-hub enforces strict priority preemption, hover pause, and quiet mode', () => {
  let nowMs = 1000;
  let nextTimerId = 1;
  const timers = new Map();
  const snapshots = [];

  const hub = islandHub.createIslandHub({
    now: () => nowMs,
    setTimer: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, at: nowMs + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    onChange: (snap) => snapshots.push(snap),
  });

  // Media plays first
  hub.push({ kind: 'media', title: 'Song A', durationMs: 3000 });
  assert.equal(hub.getActive().kind, 'media');

  // Fly-in screenshot preempts media
  hub.push({ kind: 'flyin-screenshot', title: 'Screenshot', durationMs: 8000 });
  assert.equal(hub.getActive().kind, 'flyin-screenshot');

  // Lower-priority media update cannot overwrite screenshot fly-in
  hub.push({ kind: 'media', title: 'Song B', durationMs: 3000 });
  assert.equal(hub.getActive().kind, 'flyin-screenshot');

  // Highest-priority OTP preempts screenshot fly-in
  hub.push({ kind: 'otp', title: 'OTP', durationMs: 12000 });
  assert.equal(hub.getActive().kind, 'otp');

  // Hover pauses auto-dismiss timers
  hub.setHover(true);
  assert.equal(timers.size, 0);
  hub.setHover(false);
  assert.equal(timers.size, 1);

  // Presentation mode immediately silences and blocks new pushes
  hub.setQuietMode({ presentationMode: true });
  assert.equal(hub.getSnapshot().visible, false);
  assert.equal(hub.push({ kind: 'otp', title: 'Blocked' }), null);
  assert.equal(hub.getSnapshot().visible, false);

  // Fullscreen game mode also silences
  hub.setQuietMode({ presentationMode: false, fullscreenGame: true });
  assert.equal(hub.push({ kind: 'flyin-download', title: 'Blocked' }), null);
  hub.setQuietMode({ fullscreenGame: false });
  assert.ok(hub.push({ kind: 'flyin-download', title: 'Allowed' }));
  assert.equal(hub.getActive().kind, 'flyin-download');
});

test('v0.34.0 otp-parser extracts Chinese & English verification codes and rejects false positives', () => {
  const cases = [
    { appName: '短信', title: '微信安全', body: '【微信】您的登录验证码为 482910，5 分钟内有效。', expect: '482910' },
    { appName: '手机连接', title: '阿里云', body: '验证码：8392（请勿泄露给他人）', expect: '8392' },
    { appName: 'Mail', title: 'GitHub', body: 'Your GitHub verification code is 914-628. Do not share.', expect: '914628' },
    { appName: 'Slack', title: 'Security', body: '753190 is your one-time passcode to sign in.', expect: '753190' },
    { appName: 'Steam', title: 'Steam Guard', body: '您的动态码：A7K9M2，请及时输入。', expect: 'A7K9M2' },
  ];
  for (const c of cases) {
    const res = otpParser.extractOtpFromNotification(c);
    assert.ok(res, `Expected OTP from: ${c.body}`);
    assert.equal(res.code, c.expect);
  }

  const falsePositives = [
    { appName: '银行', title: '消费提醒', body: '您尾号 8824 信用卡于 2026 年消费 ¥1280 元。' },
    { appName: '系统', title: '更新可用', body: 'Lume Dock v0.34.0 已发布，版本号 20261230。' },
    { appName: '日历', title: '会议提醒', body: '今天 14:30 在 302 会议室开会，联系电话 13812345678。' },
    { appName: '短信', title: '验证码说明', body: '请勿将您的尾号 5566 卡片金额 ¥4800 的验证码发给他人。' },
  ];
  for (const fp of falsePositives) {
    assert.equal(otpParser.extractOtpFromNotification(fp), null, `Unexpected OTP from: ${fp.body}`);
  }

  let t = 0;
  const deduper = otpParser.createOtpDeduper({ ttlMs: 60000, now: () => t });
  assert.equal(deduper.accept('482910'), true);
  assert.equal(deduper.accept('482910'), false);
  t = 65000;
  assert.equal(deduper.accept('482910'), true);
});

test('v0.34.0 qr-code encodes valid ISO QR matrices/SVGs and detects CSS color swatches', () => {
  const shortQr = qrCode.encodeQr('https://github.com/Mark-shuai/lume-dock-windows');
  assert.ok(shortQr);
  assert.ok(shortQr.version >= 2 && shortQr.version <= 5);
  assert.equal(shortQr.size, shortQr.version * 4 + 17);
  // Check top-left finder pattern center 3x3 block is dark
  assert.equal(shortQr.modules[3][3], 1);
  assert.equal(shortQr.modules[0][0], 1);
  assert.equal(shortQr.modules[1][1], 0);

  const zhSvg = qrCode.renderQrSvg('你好 Lume Dock v0.34.0');
  assert.ok(zhSvg.startsWith('<svg ') && zhSvg.includes('<path d="M'));
  assert.ok(qrCode.renderQrDataUrl('https://example.com').startsWith('data:image/svg+xml;charset=utf-8,'));
  assert.equal(qrCode.encodeQr('x'.repeat(500)), null);

  // Color swatch detector
  assert.equal(qrCode.parseColorSwatch('#0a84ff')?.css, '#0A84FF');
  assert.equal(qrCode.parseColorSwatch('#fff')?.format, 'hex');
  assert.equal(qrCode.parseColorSwatch('rgb(10, 132, 255)')?.format, 'rgb');
  assert.equal(qrCode.parseColorSwatch('rgba(10, 132, 255, 0.8)')?.format, 'rgba');
  assert.equal(qrCode.parseColorSwatch('hsl(210, 100%, 50%)')?.format, 'hsl');
  assert.equal(qrCode.parseColorSwatch('oklch(0.65 0.18 250 / 0.9)')?.format, 'oklch');
  assert.equal(qrCode.parseColorSwatch('hello world'), null);
  assert.equal(qrCode.parseColorSwatch('#12345'), null);
});

test('v0.34.0 dock-islands partitions apps, running apps, modules, system/tray, and clock cleanly', () => {
  const descriptors = [
    { isSeparator: false }, // 0: launcher
    { isSeparator: false }, // 1: chrome
    { isSeparator: false }, // 2: vscode
    { isSeparator: true, sepRole: 'running' }, // 3: sep
    { isSeparator: false }, // 4: running app
    { isSeparator: false, isWidget: true }, // 5: cpu widget
    { isSeparator: false, isFooter: true }, // 6: settings
    { isSeparator: true, sepRole: 'tray' }, // 7: tray sep
    { isSeparator: false }, // 8: tray icon 1
    { isSeparator: false }, // 9: recycle bin
    { isSeparator: true, sepRole: 'clock' }, // 10: clock sep
    { isSeparator: false, isClock: true }, // 11: clock tile
  ];
  const groups = dockIslands.partitionDockItems(descriptors);
  assert.deepEqual(
    groups.map((g) => ({ kind: g.kind, indices: g.indices })),
    [
      { kind: 'apps', indices: [0, 1, 2] },
      { kind: 'running', indices: [4, 5] },
      { kind: 'system', indices: [6] },
      { kind: 'tray', indices: [8, 9] },
      { kind: 'clock', indices: [11] },
    ],
  );
});

test('v0.34.0 alt-tab-switcher handles MRU selection, cycling, fuzzy filtering, and closing windows', () => {
  const windows = [
    { hwnd: '0x1', appName: 'VS Code', title: 'app.js — Lume Dock', exeKey: 'code', active: true },
    { hwnd: '0x2', appName: 'Chrome', title: 'GitHub Actions', exeKey: 'chrome', active: false },
    { hwnd: '0x3', appName: 'WeChat', title: 'Design Chat', exeKey: 'wechat', active: false },
  ];
  const sw = altTabSwitcher.createSwitcherState();
  const opened = sw.openWith(windows, { step: 1 });
  assert.equal(opened.open, true);
  assert.equal(opened.selectedIndex, 1); // Starts on MRU previous window (Chrome)
  assert.equal(sw.selectedWindow().hwnd, '0x2');

  sw.step(1);
  assert.equal(sw.selectedWindow().hwnd, '0x3');
  sw.step(1);
  assert.equal(sw.selectedWindow().hwnd, '0x1'); // Wraps cleanly
  sw.step(-1);
  assert.equal(sw.selectedWindow().hwnd, '0x3');

  sw.setQuery('git');
  assert.equal(sw.snapshot().items.length, 1);
  assert.equal(sw.selectedWindow().hwnd, '0x2');

  sw.setQuery('');
  sw.removeHwnd('0x2');
  assert.equal(sw.snapshot().items.length, 2);
  sw.close();
  assert.equal(sw.isOpen(), false);
});

test('v0.34.0 preserves defaults (pill shape, Alt+Tab off), zero sync commands, and zero DLL injection', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
  const allCmdRs = ['lib.rs', 'cmd_glass_ui.rs', 'cmd_productivity.rs', 'cmd_system_tools.rs']
    .map((f) => fs.readFileSync(path.join(ROOT, 'src-tauri/src', f), 'utf8'))
    .join('\n');
  const ocrRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_ocr.rs'), 'utf8');
  const dlRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_downloads.rs'), 'utf8');
  const swRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_switcher.rs'), 'utf8');

  // Defaults preserved
  assert.match(appJs, /dockShape:\s*'pill'/);
  assert.match(appJs, /glassAltTab:\s*false/);

  // New UI hooks exist in index.html & scripts loaded before app.js
  for (const id of [
    'islandOtpBadge',
    'islandQuickActions',
    'clipboardPreviewBox',
    'altTabOverlay',
    'glassAltTabToggle',
    'screenshotFlyinToggle',
    'downloadFlyinToggle',
    'otpCaptureToggle',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing HTML element #${id}`);
  }
  assert.ok(html.includes('value="islands"'), 'Missing islands option in dockShapeSelect');
  const appScriptPos = html.indexOf('./app.js');
  for (const script of [
    './island-hub.js',
    './otp-parser.js',
    './qr-code.js',
    './dock-islands.js',
    './alt-tab-switcher.js',
    './v034-controller.js',
  ]) {
    const pos = html.indexOf(script);
    assert.ok(pos > 0 && pos < appScriptPos, `${script} must be loaded before app.js`);
  }

  // Zero synchronous #[tauri::command] across lib.rs and all cmd_*.rs modules
  const syncCmds = [...allCmdRs.matchAll(/#\[tauri::command\]\s*\n\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(syncCmds, [], `Found synchronous Tauri commands: ${syncCmds.join(', ')}`);

  // Bounded WinRT wait in win_ocr.rs (never unbounded .get())
  assert.ok(ocrRs.includes('wait_winrt_info'), 'win_ocr.rs must use bounded wait_winrt_info');
  assert.equal(/\.get\(\)/.test(ocrRs), false, 'win_ocr.rs must never call unbounded WinRT .get()');

  // Zero DLL injection across all new Rust modules
  for (const [name, src] of [['win_ocr.rs', ocrRs], ['win_downloads.rs', dlRs], ['win_switcher.rs', swRs]]) {
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${name} must never contain injection API ${banned}`);
    }
  }
});

test('v0.34.1 architectural & performance hardening: poison-safe locks, event clipboard, adaptive sleep, modular split', () => {
  const srcDir = path.join(ROOT, 'src-tauri/src');
  const rsFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.rs'));

  // 1. ZERO non-test `.lock().unwrap()` across entire Rust codebase
  const badLocks = [];
  for (const file of rsFiles) {
    const raw = fs.readFileSync(path.join(srcDir, file), 'utf8');
    const prodCode = raw.split('#[cfg(test)]')[0];
    const hits = prodCode.match(/\.lock\(\)\.unwrap\(\)/g);
    if (hits && hits.length > 0) badLocks.push(`${file}:${hits.length}`);
  }
  assert.deepEqual(badLocks, [], `Found non-test .lock().unwrap() calls: ${badLocks.join(', ')}`);

  const stateRs = fs.readFileSync(path.join(srcDir, 'state.rs'), 'utf8');
  assert.match(stateRs, /pub trait MutexExt/);
  assert.match(stateRs, /fn lock_ok\b/);

  // 2. True Win32 event-driven clipboard listener (replaces 400ms monitor loop polling)
  const clipRs = fs.readFileSync(path.join(srcDir, 'win_clipboard.rs'), 'utf8');
  const monRs = fs.readFileSync(path.join(srcDir, 'win_monitor.rs'), 'utf8');
  const libRs = fs.readFileSync(path.join(srcDir, 'lib.rs'), 'utf8');
  assert.match(clipRs, /AddClipboardFormatListener/);
  assert.match(clipRs, /RemoveClipboardFormatListener/);
  assert.match(clipRs, /WM_CLIPBOARDUPDATE/);
  assert.match(clipRs, /pub fn spawn_clipboard_listener\b/);
  assert.match(clipRs, /pub fn stop_clipboard_listener\b/);
  assert.match(libRs, /win_clipboard::spawn_clipboard_listener/);
  assert.match(libRs, /win_clipboard::stop_clipboard_listener/);
  assert.equal(/win_clipboard::poll_if_enabled/.test(monRs), false, 'win_monitor.rs must not poll clipboard when OS listener is active');

  // 3. Adaptive monitor sleep & single-producer unified notification/OTP push
  const notifRs = fs.readFileSync(path.join(srcDir, 'win_notifications.rs'), 'utf8');
  const notifPageJs = fs.readFileSync(path.join(ROOT, 'renderer/notifications-page.js'), 'utf8');
  const bridgeJs = fs.readFileSync(path.join(ROOT, 'renderer/tauri-bridge.js'), 'utf8');
  const monProbeRs = fs.readFileSync(path.join(srcDir, 'win_monitor_probe.rs'), 'utf8');
  assert.match(`${monRs}\n${monProbeRs}`, /fn compute_monitor_sleep_ms\b/);
  assert.match(monRs, /spawn_blocking/);
  assert.match(monRs, /dock:notifications-sync/);
  assert.match(monRs, /dock:notification-arrived/);
  assert.match(notifRs, /pub struct BoundedSeenIds\b/);
  assert.match(notifRs, /pub fn notify_access_changed\b/);
  assert.match(bridgeJs, /onNotificationsSync/);
  assert.match(notifPageJs, /onNotificationsSync/);

  // 4. Segmented islands rAF coalescing + geometry diff cache
  const islandsJs = fs.readFileSync(path.join(ROOT, 'renderer/dock-islands.js'), 'utf8');
  assert.match(islandsJs, /scheduleSyncDockIslandsBackdrop/);
  assert.match(islandsJs, /_lumeGeom/);

  // 5. Modular frontend split wired cleanly in index.html & loadable as UMD modules
  const html = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
  assert.ok(html.includes('./overlays.css'), 'index.html must load split overlays.css');
  assert.ok(html.indexOf('./styles.css') < html.indexOf('./overlays.css'), 'overlays.css must load after styles.css');
  const appPos = html.indexOf('./app.js');
  for (const mod of ['./windhawk-ui.js', './glass-start-menu.js', './clipboard-ui.js']) {
    const pos = html.indexOf(mod);
    assert.ok(pos > 0 && pos < appPos, `${mod} must load before app.js`);
  }
  const whUi = require('../renderer/windhawk-ui.js');
  const gsmUi = require('../renderer/glass-start-menu.js');
  const clipUi = require('../renderer/clipboard-ui.js');
  assert.equal(typeof whUi.createWindhawkUiController, 'function');
  assert.equal(typeof gsmUi.createGlassStartMenuController, 'function');
  assert.equal(typeof clipUi.createClipboardUiController, 'function');
});
