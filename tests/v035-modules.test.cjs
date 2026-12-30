const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const v035 = require('../renderer/v035-controller.js');
const islandHub = require('../renderer/island-hub.js');

test('v0.35.0 computeProviderDemand keeps disabled providers idle and presentation mode silent', () => {
  const minimal = v035.computeProviderDemand({
    dynamicIsland: false,
    topBar: false,
    mediaBar: false,
    glassNotifications: false,
    glassAltTab: false,
    clipboardHistory: false,
    autoWallpaperAccent: false,
  });
  assert.equal(Object.values(minimal).some(Boolean), false, 'All providers must stay idle when features are off');

  const active = v035.computeProviderDemand({
    dynamicIsland: true,
    dropNotch: true,
    otpCapture: true,
    downloadFlyin: true,
    screenshotFlyin: true,
    autoWallpaperAccent: true,
    glassNotifications: true,
    glassAltTab: true,
    dockWidgetCpu: true,
    dockWidgetBattery: true,
  });
  assert.equal(active.dropNotch, true);
  assert.equal(active.wallpaperAccent, true);
  assert.equal(active.notifications, true);
  assert.equal(active.altTab, true);
  assert.equal(active.sysMon, true);
  assert.equal(active.battery, true);
  assert.equal(active.clipboard, true);
  assert.equal(active.downloads, true);

  const quiet = v035.computeProviderDemand({
    dynamicIsland: true,
    dropNotch: true,
    otpCapture: true,
    downloadFlyin: true,
    presentationMode: true,
  });
  assert.equal(quiet.dropNotch, false);
  assert.equal(quiet.otp, false);
  assert.equal(quiet.downloads, false);

  assert.equal(v035.deriveGlassTintRgb('#0A84FF'), '10, 132, 255');
  assert.equal(v035.deriveGlassTintRgb('bad-hex'), '');
});

test('v0.35.0 island-hub gives drop-notch top priority (110) over OTP and fly-in cards', () => {
  const hub = islandHub.createIslandHub({
    setTimer: () => 1,
    clearTimer: () => {},
  });
  assert.equal(islandHub.PRIORITY['drop-notch'], 110);
  hub.push({ kind: 'otp', title: 'OTP', otp: { code: '123456' } });
  assert.equal(hub.getSnapshot().active.kind, 'otp');
  hub.push({ kind: 'drop-notch', title: 'Drop Files' });
  assert.equal(hub.getSnapshot().active.kind, 'drop-notch');
  // Lower-priority fly-in must not hijack active drop-notch
  hub.push({ kind: 'flyin-download', title: 'file.pdf' });
  assert.equal(hub.getSnapshot().active.kind, 'drop-notch');
});

test('v0.35.0 ships all 5 features with zero sync commands, zero .lock().unwrap(), and zero DLL injection', () => {
  const srcDir = path.join(ROOT, 'src-tauri/src');
  const rsFiles = fs.readdirSync(srcDir).filter((f) => f.endsWith('.rs'));

  // 1. ZERO non-test .lock().unwrap() & ZERO sync #[tauri::command] across ALL .rs files
  const badLocks = [];
  const syncCmds = [];
  for (const file of rsFiles) {
    const raw = fs.readFileSync(path.join(srcDir, file), 'utf8');
    const prod = raw.split('#[cfg(test)]')[0];
    const locks = prod.match(/\.lock\(\)\.unwrap\(\)/g);
    if (locks?.length) badLocks.push(`${file}:${locks.length}`);
    for (const m of prod.matchAll(/#\[tauri::command\]\s*\n\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+(\w+)/g)) {
      syncCmds.push(`${file}:${m[1]}`);
    }
  }
  assert.deepEqual(badLocks, [], `Found non-test .lock().unwrap(): ${badLocks.join(', ')}`);
  assert.deepEqual(syncCmds, [], `Found synchronous Tauri commands: ${syncCmds.join(', ')}`);

  // 2. Feature 1: Safe Trial (--try) + Out-of-process Crash Watchdog
  const wdRs = fs.readFileSync(path.join(srcDir, 'win_watchdog.rs'), 'utf8');
  const libRs = fs.readFileSync(path.join(srcDir, 'lib.rs'), 'utf8');
  assert.match(wdRs, /PROCESS_SYNCHRONIZE/);
  assert.match(wdRs, /WaitForSingleObject/);
  assert.match(wdRs, /restore_if_taken_over/);
  assert.match(libRs, /win_watchdog::parse_cli_flags/);
  assert.match(libRs, /win_watchdog::run_watchdog_and_exit/);
  assert.match(libRs, /win_watchdog::ensure_watchdog_spawned/);
  assert.match(libRs, /try_mode/);

  // 3. Feature 2: Real-Time Dynamic Wallpaper Accent
  const powerRs = fs.readFileSync(path.join(srcDir, 'win_power.rs'), 'utf8');
  const desktopRs = fs.readFileSync(path.join(srcDir, 'win_desktop.rs'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');
  assert.match(powerRs, /SPI_SETDESKWALLPAPER/);
  assert.match(powerRs, /WM_SETTINGCHANGE/);
  assert.match(powerRs, /pub fn wallpaper_change_epoch\b/);
  assert.match(desktopRs, /pub fn derive_wallpaper_surface_tint\b/);
  assert.match(desktopRs, /current_wallpaper_signature/);
  assert.match(appJs, /autoWallpaperAccent:\s*false/);

  // 4. Feature 3: Drag-to-Top Drop Notch
  const monRs = fs.readFileSync(path.join(srcDir, 'win_monitor.rs'), 'utf8');
  const v034Js = fs.readFileSync(path.join(ROOT, 'renderer/v034-controller.js'), 'utf8');
  assert.match(monRs, /pub struct TopNotchDragDetector\b/);
  assert.match(monRs, /dock:drop-notch-hover/);
  assert.match(v034Js, /openDropNotch/);
  assert.match(v034Js, /onDropNotchHover/);

  // 5. Feature 4: Live Multi-Window Thumbnails
  const winRs = fs.readFileSync(path.join(srcDir, 'win_windows.rs'), 'utf8');
  const previewJs = fs.readFileSync(path.join(ROOT, 'renderer/preview-page.js'), 'utf8');
  assert.match(winRs, /capture_window_thumbnails_batch/);
  assert.match(previewJs, /cmd_capture_window_thumbnails_batch/);
  assert.match(previewJs, /startLiveRefresh/);
  assert.match(previewJs, /win-live-badge/);

  // 6. Feature 5: Zebar-style On-Demand Reactive Providers
  const provRs = fs.readFileSync(path.join(srcDir, 'providers.rs'), 'utf8');
  assert.match(provRs, /pub struct ProviderRegistry\b/);
  assert.match(provRs, /AtomicU32/);
  assert.match(monRs, /providers\.is_active/);

  // 7. HTML wiring & zero DLL injection in new Rust modules
  const html = fs.readFileSync(path.join(ROOT, 'renderer/index.html'), 'utf8');
  const appPos = html.indexOf('./app.js');
  const v35Pos = html.indexOf('./v035-controller.js');
  assert.ok(v35Pos > 0 && v35Pos < appPos, 'v035-controller.js must load before app.js');
  for (const id of [
    'tryModeBanner',
    'autoWallpaperAccentToggle',
    'dropNotchToggle',
    'testDropNotchBtn',
    'liveWindowPreviewToggle',
    'watchdogStatusBadge',
    'providerStatusStrip',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `Missing v0.35.0 HTML hook #${id}`);
  }
  for (const [name, src] of [['win_watchdog.rs', wdRs], ['providers.rs', provRs]]) {
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${name} must never contain injection API ${banned}`);
    }
  }

  // 8. Brand hygiene: zero competitor/benchmark app names in user-facing UI strings
  const uiFiles = [
    'renderer/index.html',
    'renderer/i18n.js',
    'renderer/theme-gallery.js',
    'renderer/welcome-studio.js',
  ];
  const bannedUiBrandRe = /\b(?:Smooth\s*(?:风格|Style)|Nexus\s*(?:级|经典|风格|模块|Pro|3D|老玩家)|Seelen|Yasb|FancyZones|Muelle|Zebar|boring\.notch|MyDockFinder|Dropover|RocketDock|ObjectDock|Winstep)\b|Smooth\s*风格|平替\s*FancyZones|燕云十六声/i;
  for (const rel of uiFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const match = content.match(bannedUiBrandRe);
    assert.equal(match, null, `User-facing file ${rel} must not contain third-party benchmark branding: ${match?.[0]}`);
  }
});
