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

  const blueTint = v035.deriveGlassTintRgb('#0A84FF').split(',').map((n) => Number(n.trim()));
  assert.equal(blueTint.length, 3);
  assert.ok(blueTint[2] > blueTint[0], 'calm blue glass tint must keep blue channel dominant');
  const greenTint = v035.deriveGlassTintRgb('#4CAF50').split(',').map((n) => Number(n.trim()));
  assert.ok(greenTint[1] > greenTint[0] && greenTint[1] > greenTint[2], 'calm green glass tint must keep green channel dominant');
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
  const wallpaperRs = fs.readFileSync(path.join(srcDir, 'win_wallpaper.rs'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'renderer/app.js'), 'utf8');
  assert.match(powerRs, /SPI_SETDESKWALLPAPER/);
  assert.match(powerRs, /WM_SETTINGCHANGE/);
  assert.match(powerRs, /pub fn wallpaper_change_epoch\b/);
  assert.match(wallpaperRs, /pub fn derive_wallpaper_surface_tint\b/);
  assert.match(wallpaperRs, /current_wallpaper_signature/);
  assert.match(desktopRs, /pub use crate::win_wallpaper::/);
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
  // 9. Regression guard: wallpaper tint MUST target `.dock::before` & `.dock-island-pill`
  //    (NEVER raw `#dock`, which paints a huge rectangular bounding box around the rounded pill)
  //    and MUST respect `:not([data-dock-bg="none"])`.
  const overlaysCss = fs.readFileSync(path.join(ROOT, 'renderer/overlays.css'), 'utf8');
  assert.equal(
    /data-wallpaper-tint="1"[^\n{]*#dock\b/.test(overlaysCss),
    false,
    'overlays.css must NEVER paint data-wallpaper-tint directly on outer #dock container',
  );
  assert.match(
    overlaysCss,
    /:root\[data-theme="dark"\]\[data-wallpaper-tint="1"\]:not\(\[data-dock-shape="islands"\]\):not\(\[data-dock-bg="none"\]\)\s+\.dock::before/,
  );
  assert.match(
    overlaysCss,
    /:root\[data-theme="light"\]\[data-wallpaper-tint="1"\]:not\(\[data-dock-shape="islands"\]\):not\(\[data-dock-bg="none"\]\)\s+\.dock::before/,
  );
  assert.match(wallpaperRs, /pub fn has_meaningful_frame_pixels\b/);
  assert.match(wallpaperRs, /pub fn parse_wallpaper_engine_selected_file\b/);
  assert.match(wallpaperRs, /pub fn decode_image_file_rgb_48\b/);

  // 10. Settings UI declutter & Dock right-click Settings entry guards
  assert.match(appJs, /showSettingsInDock:\s*false/);
  const ctxRs = fs.readFileSync(path.join(srcDir, 'context_menu.rs'), 'utf8');
  assert.match(ctxRs, /"settings"\s*\|\s*"dock-bg"/);
  assert.match(ctxRs, /ctx:toggle-settings-in-dock/);
  assert.equal(html.includes('id="transparentTaskbarToggle"'), false, 'duplicate transparentTaskbarToggle must stay removed');
  assert.ok(html.includes('id="showSettingsInDockToggle"'), 'showSettingsInDockToggle must exist in Settings');
  assert.ok(html.includes('id="windhawkFold"'), 'Windhawk config preview must stay folded inside adv-fold');
  assert.ok(html.includes('id="themeLibraryFold"'), 'Theme share/saved/timemachine/day-night must stay folded');
  assert.ok(html.includes('id="systemMaintenanceFold"'), 'System telemetry/maintenance must stay folded');
  assert.ok(html.includes('id="launcherPowerFold"'), 'Launcher power textareas must stay folded');

  // 11. System Tray orientation switcher (Horizontal / Vertical 2-row stack / Grid) & per-app Dock toggle switches
  assert.match(appJs, /dockTrayLayout:\s*'horizontal'/);
  assert.match(appJs, /pinnedTrayApps:\s*\[\]/);
  assert.match(appJs, /function setDockTrayLayout\b/);
  assert.match(appJs, /function setTrayEntryDockVisible\b/);
  const trayStatusPopoversJs = fs.readFileSync(path.join(ROOT, 'renderer/tray-status-popovers-ui.js'), 'utf8');
  assert.match(trayStatusPopoversJs, /tray-dock-toggle/);
  assert.match(ctxRs, /ctx:toggle-tray-dock-pin/);
  assert.match(ctxRs, /ctx:tray-layout:\{lk\}/);
  assert.match(ctxRs, /\("horizontal",\s*"横向排列/);
  assert.match(ctxRs, /\("vertical",\s*"竖向排列/);
  assert.match(ctxRs, /\("grid",\s*"紧凑宫格/);
  assert.ok(html.includes('id="trayLayoutSwitch"'), 'tray orientation switcher must exist in tray popover');
  assert.ok(html.includes('id="dockTrayLayoutSelect"'), 'tray orientation selector must exist in Settings');
  assert.ok(html.includes('id="settingsTrayAppsFold"'), 'per-app tray Dock toggle list must exist in Settings');

  // 12. Settings navigation layout switcher (Vertical left sidebar <-> Horizontal top bar) & tab SVG icon preservation
  assert.match(appJs, /settingsNavLayout:\s*'vertical'/);
  assert.match(appJs, /function applySettingsNavLayout\b/);
  assert.ok(html.includes('id="settingsNavLayoutSwitch"'), 'settings nav layout switcher must exist in Settings header');
  assert.ok(html.includes('id="settingsNavHorizontalBtn"'), 'horizontal nav layout button must exist');
  assert.ok(html.includes('id="settingsNavVerticalBtn"'), 'vertical nav layout button must exist');
  const i18nJs = fs.readFileSync(path.join(ROOT, 'renderer/i18n.js'), 'utf8');
  assert.match(i18nJs, /#settingsTabBar \[data-tab="appearance"\] span/, 'i18n must target tab label span so SVG icons are never wiped');

  // 13. Unified Surface Design System across Dock, Modules/Flyouts, and Settings Studio
  assert.match(appJs, /--lume-panel-radius/);
  assert.match(appJs, /--lume-card-radius/);
  for (const token of [
    ':root[data-glass-style="liquid"] .settings-panel',
    ':root[data-glass-texture="aurora"] .settings-panel',
    ':root[data-glass-texture="ocean"] .settings-panel',
    ':root[data-glass-texture="paper"] .settings-panel',
    ':root[data-glass-texture="aurora"] .dock-island-pill',
    ':root[data-theme="dark"][data-wallpaper-tint="1"] .settings-panel',
    ':root[data-theme="dark"][data-wallpaper-tint="1"] .tray-proxy-popover',
  ]) {
    assert.ok(overlaysCss.includes(token), `overlays.css must unify surface styling for ${token}`);
  }

  // 14. Regression guards: stacked tray slot tooltip isolation & tray popover header no-overlap width
  const stylesCss = fs.readFileSync(path.join(ROOT, 'renderer/styles.css'), 'utf8');
  assert.match(stylesCss, /\.dock-item:hover\s*>\s*\.dock-label/, 'global hover label rule must use direct child > so stacked tray slots never show both labels at once');
  assert.match(stylesCss, /\.tray-proxy-popover\[data-tray-layout="vertical"\]\s*\{[^}]*width:\s*298px/, 'vertical tray popover must reserve enough width for all 5 header buttons + count badge');

  // 15. Regression guards: configurable Tray Icon Size (24px-56px) & Leigod/Chinese tray brand alias matcher
  assert.match(appJs, /dockTrayIconSize:\s*36/);
  assert.match(appJs, /--tray-icon-size/);
  assert.ok(html.includes('id="dockTrayIconSize"'), 'Settings must include #dockTrayIconSize range slider');
  assert.match(stylesCss, /--tray-stack-slot:/, 'vertical 2-row tray slots must derive size from --tray-icon-size');
  const trayRs = fs.readFileSync(path.join(srcDir, 'win_tray_proxy.rs'), 'utf8');
  assert.match(trayRs, /fn tray_alias_group\b/, 'win_tray_proxy.rs must define shared tray_alias_group');
  assert.match(trayRs, /"leigod"/, 'win_tray_proxy.rs must include Leigod Accelerator brand aliases');
  const winWinRs = fs.readFileSync(path.join(srcDir, 'win_windows.rs'), 'utf8');
  const trayHeuristicsRs = fs.readFileSync(path.join(srcDir, 'win_tray_heuristics.rs'), 'utf8');
  assert.match(trayHeuristicsRs, /"leigod\.exe"/, 'win_tray_heuristics.rs must recognize Leigod Accelerator resident processes');
  assert.match(winWinRs, /pub use crate::win_tray_heuristics::\*;/, 'win_windows.rs must re-export win_tray_heuristics');

  // 16. Regression guards: no lonely numberless chevron in expanded tray mode; Dock context menu opens tray manager; full main-icon size parity
  assert.equal(/hiddenTrayCount\s*>\s*0\s*\?\s*`<article class="dock-item dock-tray-item dock-tray-folder"/.test(appJs), false, 'expanded tray mode must not render a lonely chevron circle when overflow is 0');
  assert.match(ctxRs, /"settings"\s*\|\s*"dock-bg"[\s\S]*?ctx:open-tray-drawer/, 'Dock right-click menu must expose background tray manager');
  assert.match(stylesCss, /:root\[data-tray-full-size="on"\]\s+\.dock-tray-item\[data-tray-id\]/, 'full-size tray mode must match main --icon-size 1:1');
  assert.ok(html.includes('id="syncTrayIconSizeBtn"'), 'Settings must provide 1-click Match Main Icons button for tray task icons');
  assert.match(appJs, /iconHoverBg:\s*false/, 'iconHoverBg must default OFF');
  assert.ok(html.includes('id="iconHoverBgToggle"'), 'Settings must include #iconHoverBgToggle switch');
  assert.equal(/(?<!\[data-icon-hover-bg="on"\])\[data-glass-style="(?:liquid|acrylic)"\][^\n{]*\.dock-icon:hover/.test(stylesCss), false, 'liquid/acrylic icon hover rounded backdrop must be gated behind data-icon-hover-bg="on"');

  // 17. System action: Toggle Desktop Icons (zero-injection Explorer SHELLDLL_DefView WM_COMMAND 0x7402)
  const desktopIconsRs = fs.readFileSync(path.join(srcDir, 'win_desktop_icons.rs'), 'utf8');
  const audioRs = fs.readFileSync(path.join(srcDir, 'win_audio.rs'), 'utf8');
  assert.match(desktopRs, /"toggle-desktop-icons"/, 'win_desktop.rs must implement toggle-desktop-icons system action');
  assert.match(desktopIconsRs, /0x7402/, 'win_desktop_icons.rs must toggle Explorer desktop icons via official WM_COMMAND 0x7402');
  const iconsJs = fs.readFileSync(path.join(ROOT, 'renderer/icons.js'), 'utf8');
  assert.match(iconsJs, /'toggle-desktop-icons'/, 'icons.js must define toggle-desktop-icons catalog item & vector SVG');
  assert.ok(html.includes('value="toggle-desktop-icons"'), 'Settings system action picker must include toggle-desktop-icons');
  const quickToolsJs = fs.readFileSync(path.join(ROOT, 'renderer/quick-tools.js'), 'utf8');
  assert.match(quickToolsJs, /lume-action:toggle-desktop-icons/, 'quick-tools.js must expose toggle-desktop-icons in Launcher search');

  // 18. Route A hardening: 0 native window.confirm(), coalesced persistence, idle DOM pruning, WM_DEVICECHANGE drives, upgraded Settings search
  for (const name of fs.readdirSync(path.join(ROOT, 'renderer')).filter(f => f.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'renderer', name), 'utf8');
    assert.equal(/\bwindow\.confirm\s*\(/.test(src), false, `renderer/${name} must use window.lumeConfirm instead of blocking native window.confirm()`);
  }
  assert.match(appJs, /const PERSIST_COALESCE_MS\s*=/);
  assert.match(appJs, /function flushPendingPreferences\b/);
  assert.match(appJs, /settingsPanel\.dataset\.pruned\s*=\s*'1'/);
  const settingsUiJs = fs.readFileSync(path.join(ROOT, 'renderer/settings-ui.js'), 'utf8');
  assert.match(settingsUiJs, /function highlightSettingsSearchMatches\b/);
  assert.ok(html.includes('id="glassConfirmDialog"'), 'index.html must include unified #glassConfirmDialog');
  assert.ok(html.includes('id="settingsSearchClear"'), 'index.html must include #settingsSearchClear button');
  assert.match(overlaysCss, /\.glass-confirm-dialog\b/);
  const eventsRs = fs.readFileSync(path.join(srcDir, 'win_events.rs'), 'utf8');
  assert.match(eventsRs, /WM_DEVICECHANGE_MSG/);
  assert.match(monRs, /dock:drives-dirty/);
  const bridgeJs = fs.readFileSync(path.join(ROOT, 'renderer/tauri-bridge.js'), 'utf8');
  assert.match(bridgeJs, /onDrivesDirty/);

  // 19. Route B (v0.35.6): Dock icon tear-off removal + Undo toast, blank-desktop double-click & presentation hide desktop icons, hover preview per-app mute, Settings drag-drop image loaders
  assert.match(appJs, /const TEAR_OFF_ARM_PX\s*=/);
  assert.match(appJs, /function computeDockTearOffDistance\b/);
  assert.match(appJs, /toast\.classList\.contains\('has-action'\)/);
  assert.match(appJs, /presentationHideDesktopIcons:\s*false/);
  assert.match(appJs, /desktopDblClickToggleIcons:\s*false/);
  const windowPopoverUiJs = fs.readFileSync(path.join(ROOT, 'renderer/window-popover-ui.js'), 'utf8');
  assert.match(windowPopoverUiJs, /function hydrateInlineWindowAudioMute\b/);
  assert.match(appJs, /function applyDockBgImageFile\b/);
  assert.ok(html.includes('id="presentationHideDesktopIconsToggle"'), 'index.html must include #presentationHideDesktopIconsToggle');
  assert.ok(html.includes('id="desktopDblClickToggleIconsToggle"'), 'index.html must include #desktopDblClickToggleIconsToggle');
  assert.ok(html.includes('id="dockBgImageDropZone"'), 'index.html must include #dockBgImageDropZone');
  assert.ok(html.includes('id="iconDropZone"'), 'index.html must include #iconDropZone');
  const iconEditorJs = fs.readFileSync(path.join(ROOT, 'renderer/icon-editor.js'), 'utf8');
  assert.match(iconEditorJs, /handleExternalDrop/);
  const previewHtml = fs.readFileSync(path.join(ROOT, 'renderer/preview.html'), 'utf8');
  const previewPageJs = fs.readFileSync(path.join(ROOT, 'renderer/preview-page.js'), 'utf8');
  assert.match(previewHtml, /\.win-mute\b/);
  assert.match(previewPageJs, /cmd_list_audio_sessions/);
  assert.match(previewPageJs, /cmd_set_app_audio_volume/);
  assert.match(desktopIconsRs, /pub struct DesktopBlankDoubleClickState/);
  assert.match(desktopIconsRs, /pub fn set_desktop_dblclick_toggle_enabled/);
  assert.match(desktopIconsRs, /pub fn restore_desktop_icons_on_exit/);
  for (const [label, src] of [['win_desktop.rs', desktopRs], ['win_desktop_icons.rs', desktopIconsRs], ['win_audio.rs', audioRs]]) {
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${label} must never contain injection API ${banned}`);
    }
  }
  const iconsRs = fs.readFileSync(path.join(srcDir, 'win_icons.rs'), 'utf8');
  assert.match(iconsRs, /pub fn load_image_data_url_file/);
  const sysToolsRs = fs.readFileSync(path.join(srcDir, 'cmd_system_tools.rs'), 'utf8');
  assert.match(sysToolsRs, /pub async fn cmd_set_desktop_dblclick_toggle/);
  assert.match(sysToolsRs, /pub async fn cmd_set_desktop_icons_visible/);
  assert.match(bridgeJs, /loadCustomIconFromPath/);
  assert.match(bridgeJs, /setDesktopDblClickToggle/);

  // 20. Routes C + D + E (v0.35.7): Settings schema/UI modularization, slider dblclick reset & tab reset, modules anchor bar, mutual exclusion dimming, split media-asset storage, renderDock short-circuit, managed timers, Rust win_desktop split
  const schema = require(path.join(ROOT, 'renderer/settings-schema.js'));
  assert.ok(Array.isArray(schema.SLIDER_SPECS) && schema.SLIDER_SPECS.length >= 50, 'SLIDER_SPECS must cover all >=50 persisted Settings sliders');
  const seenSliderIds = new Set();
  for (const spec of schema.SLIDER_SPECS) {
    assert.ok(!seenSliderIds.has(spec.id), `duplicate slider spec id: ${spec.id}`);
    seenSliderIds.add(spec.id);
    assert.ok(html.includes(`id="${spec.id}"`), `index.html missing slider #${spec.id} referenced in settings-schema.js`);
  }
  for (const tabKey of ['appearance', 'icons', 'motion', 'position', 'modules']) {
    const grp = schema.TAB_RESET_GROUPS[tabKey];
    assert.ok(grp && Array.isArray(grp.keys) && grp.keys.length > 0, `TAB_RESET_GROUPS.${tabKey} must list resettable keys`);
  }
  assert.equal(schema.MODULES_ANCHORS.length, 5, 'MODULES_ANCHORS must define 5 quick-jump sections');
  for (const anchor of schema.MODULES_ANCHORS) {
    assert.ok(html.includes(`id="${anchor.targetId}"`), `index.html missing modules anchor target #${anchor.targetId}`);
  }
  assert.equal(schema.formatSliderValue(schema.SLIDER_BY_ID.get('iconSize'), 64), '64px');
  assert.equal(schema.formatSliderValue(schema.SLIDER_BY_ID.get('magnifyScale'), 138), '1.38×');
  assert.equal(schema.countTabModified({ iconSize: 72, iconGap: 10 }, { iconSize: 64, iconGap: 10 }, 'icons'), 1);
  assert.deepEqual(schema.MEDIA_ASSET_KEYS, ['dockBgImage', 'customClickSoundData', 'customHoverSoundData']);

  const schemaIdx = html.indexOf('./settings-schema.js');
  const uiIdx = html.indexOf('./settings-ui.js');
  const appIdx = html.indexOf('./app.js');
  assert.ok(schemaIdx > 0 && uiIdx > schemaIdx && appIdx > uiIdx, 'index.html must load settings-schema.js -> settings-ui.js -> app.js in order');
  assert.ok(html.includes('id="modulesAnchorBar"'), 'index.html must include #modulesAnchorBar');
  assert.ok(html.includes('id="hideBgMutualNotice"'), 'index.html must include #hideBgMutualNotice');
  assert.ok(html.includes('id="dockSurfaceConfigGroup"'), 'index.html must include #dockSurfaceConfigGroup');
  assert.ok(html.includes('id="resetActiveTabBtn"'), 'index.html must include #resetActiveTabBtn');

  assert.match(settingsUiJs, /function createSettingsUIController\b/);
  assert.match(settingsUiJs, /skipBind/);
  assert.match(appJs, /const MEDIA_ASSETS_KEY\s*=\s*'lume-dock-media-assets-v1'/);
  assert.match(appJs, /function stripMediaAssets\b/);
  assert.match(appJs, /function readMergedSettingsFromStorage\b/);
  assert.match(appJs, /var lastRenderedDockMarkup\s*=/);
  assert.match(appJs, /function scheduleRenderDock\b/);
  assert.match(appJs, /function syncDynamicIconsTimer\b/);
  assert.match(appJs, /function syncKeepAwakeTimer\b/);
  assert.match(appJs, /topBarCtrl\?\.dispose\?\.\(\)/);
  assert.match(fs.readFileSync(path.join(ROOT, 'renderer/top-bar-ui.js'), 'utf8'), /clearInterval\(topBarTelemetryTimer\)/);
  assert.match(appJs, /const prefElCache\s*=\s*new Map/);
  assert.match(stylesCss, /\.modules-anchor-bar\b/);
  assert.match(stylesCss, /\.setting-mutual-notice\b/);
  assert.match(stylesCss, /\.dock-surface-config-group\.is-dimmed\b/);
  assert.match(stylesCss, /\.range-row\.is-modified\b/);
  assert.match(stylesCss, /\.reset-tab-btn\.has-modified\b/);

  assert.match(libRs, /^mod win_audio;/m);
  assert.match(libRs, /^mod win_desktop_icons;/m);
  assert.match(desktopRs, /pub use crate::win_audio::\{/);
  assert.match(desktopRs, /pub use crate::win_desktop_icons::\{/);
  assert.ok(desktopRs.split('\n').length < 4800, `win_desktop.rs should stay slim (<4800 lines) after splitting submodules, got ${desktopRs.split('\n').length}`);
  assert.match(audioRs, /pub fn get_system_volume\b/);
  assert.match(audioRs, /pub fn list_audio_sessions\b/);
  assert.match(audioRs, /pub fn list_audio_output_devices\b/);
  for (const [label, src] of [['win_desktop_icons.rs', desktopIconsRs], ['win_audio.rs', audioRs]]) {
    const nonTestPart = src.split('#[cfg(test)]')[0];
    assert.equal(/\.lock\(\)\.unwrap\(\)/.test(nonTestPart), false, `${label} must have 0 non-test .lock().unwrap()`);
  }

  // 21. Routes F + G + H (v0.35.8): Modified-only filter pill, full English i18n, decluttered apps toolbar + live filter, persistent tab memory, dirty-checked CSS/dataset cache, lazy modal script loader, gated recycle-bin timer, frontend/Rust modularization & cached audio peak meter COM worker
  assert.equal(schema.resolveControlSettingKey({ id: 'iconSize' }, { iconSize: 64 }), 'iconSize');
  assert.equal(schema.resolveControlSettingKey({ id: 'hideDockBackgroundToggle' }, { hideDockBackground: false }), 'hideDockBackground');
  assert.equal(schema.resolveControlSettingKey({ id: 'dockShapeSelect' }, { dockShape: 'pill' }), 'dockShape');
  assert.equal(schema.isControlModified({ id: 'iconSize' }, { iconSize: 76 }, { iconSize: 64 }), true);
  assert.equal(schema.isControlModified({ id: 'iconSize' }, { iconSize: 64 }, { iconSize: 64 }), false);
  assert.equal(
    schema.countAllModified(
      { iconSize: 76, hideDockBackground: true, dockShape: 'pill' },
      { iconSize: 64, hideDockBackground: false, dockShape: 'pill' },
    ),
    2,
    'countAllModified must count cross-tab modified keys without duplicates',
  );

  const lazyLoader = require(path.join(ROOT, 'renderer/lazy-loader.js'));
  assert.equal(typeof lazyLoader.lumeLoadScript, 'function', 'lazy-loader.js must export lumeLoadScript');
  assert.equal(typeof lazyLoader.isScriptQueued, 'function', 'lazy-loader.js must export isScriptQueued');

  const clockMenuMod = require(path.join(ROOT, 'renderer/dock-clock-menu.js'));
  const mockClockSettings = { dockClockStyle: 'time-date', dockClockPosition: 'right', dockClockFont: 'system', showDockClock: true };
  let clockPersisted = 0;
  const clockCtrl = clockMenuMod.createDockClockMenuController({
    getSettings: () => mockClockSettings,
    persistPreferences: () => { clockPersisted++; },
  });
  assert.equal(clockCtrl.applyDockClockAction('clock-style:time-seconds'), true);
  assert.equal(mockClockSettings.dockClockStyle, 'time-seconds');
  assert.equal(clockCtrl.applyDockClockAction('clock-pos:float-right'), true);
  assert.equal(mockClockSettings.dockClockPosition, 'float-right');
  assert.equal(clockCtrl.applyDockClockAction('clock-font:mono'), true);
  assert.equal(mockClockSettings.dockClockFont, 'mono');
  assert.equal(clockCtrl.applyDockClockAction('hide-dock-clock'), true);
  assert.equal(mockClockSettings.showDockClock, false);
  assert.equal(clockPersisted, 4);

  const themeStudioMod = require(path.join(ROOT, 'renderer/theme-studio-ui.js'));
  assert.equal(typeof themeStudioMod.createThemeStudioUI, 'function', 'theme-studio-ui.js must export createThemeStudioUI');
  assert.equal(typeof themeStudioMod.COMMUNITY_THEMES_CACHE_KEY, 'string');

  assert.ok(html.includes('id="settingsModifiedFilterBtn"'), 'index.html must include #settingsModifiedFilterBtn');
  assert.ok(html.includes('id="manageComponentsMenu"'), 'index.html must include #manageComponentsMenu dropdown');
  assert.ok(html.includes('id="manageImportMenu"'), 'index.html must include #manageImportMenu dropdown');
  assert.ok(html.includes('id="manageBackupMenu"'), 'index.html must include #manageBackupMenu dropdown');
  assert.ok(html.includes('id="manageFilterInput"'), 'index.html must include #manageFilterInput');
  assert.ok(html.includes('./lazy-loader.js'), 'index.html must load ./lazy-loader.js');
  assert.ok(html.includes('./dock-clock-menu.js'), 'index.html must load ./dock-clock-menu.js');
  assert.ok(html.includes('./theme-studio-ui.js'), 'index.html must load ./theme-studio-ui.js');
  assert.equal(html.includes('src="./share-card.js"'), false, 'share-card.js must be lazy-loaded on demand');
  assert.equal(html.includes('src="./theme-gallery.js"'), false, 'theme-gallery.js must be lazy-loaded on demand');
  assert.equal(html.includes('src="./welcome-studio.js"'), false, 'welcome-studio.js must be lazy-loaded on demand');

  for (const enSelector of [
    '#modulesAnchorBar [data-jump-target="dockModulesTitle"]',
    '#dockModulesTitle',
    '#dockTrayLayoutSelect option[value="horizontal"]',
    '#hideBgMutualNotice',
    '#settingsModifiedFilterLabel',
    '#resetActiveTabBtn',
    '#glassConfirmOkBtn',
    '#manageImportMenuSummary',
    '#manageFilterInput',
  ]) {
    assert.ok(i18nJs.includes(enSelector), `i18n.js must include English translation for ${enSelector}`);
  }
  assert.match(settingsUiJs, /localStorage\.setItem\(SETTINGS_TAB_KEY/);
  assert.match(settingsUiJs, /function setModifiedFilter\b/);
  assert.match(appJs, /const cssVarCache\s*=\s*new WeakMap/);
  assert.match(appJs, /function setCssVar\b/);
  assert.match(appJs, /function setDataset\b/);
  assert.match(appJs, /var glassPostLayoutFrame\s*=/);
  assert.match(appJs, /function syncRecycleBinTimer\b/);
  assert.ok(appJs.split('\n').length < 15750, `renderer/app.js should stay slim (<15750 lines) after Route H extraction, got ${appJs.split('\n').length}`);

  const commonRs = fs.readFileSync(path.join(srcDir, 'win_common.rs'), 'utf8');
  const lumePackRs = fs.readFileSync(path.join(srcDir, 'win_lume_pack.rs'), 'utf8');
  const snapRs = fs.readFileSync(path.join(srcDir, 'win_snap.rs'), 'utf8');
  const thumbRs = fs.readFileSync(path.join(srcDir, 'win_thumbnail.rs'), 'utf8');
  for (const modName of ['win_common', 'win_lume_pack', 'win_wallpaper', 'win_snap', 'win_thumbnail']) {
    assert.match(libRs, new RegExp(`^mod ${modName};`, 'm'), `lib.rs must declare mod ${modName}`);
  }
  assert.match(commonRs, /pub(?:\(crate\))?\s+struct ComApartmentGuard/);
  assert.match(audioRs, /PEAK_METER_WORKER/);
  assert.match(audioRs, /ComApartmentGuard/);
  assert.match(desktopRs, /pub use crate::win_lume_pack::/);
  assert.match(winWinRs, /pub use crate::win_snap::/);
  assert.match(winWinRs, /pub use crate::win_thumbnail::/);
  assert.match(thumbRs, /pub fn capture_window_thumbnails_batch\b/);
  assert.match(snapRs, /pub fn snap_window_to_rect\b/);
  assert.match(lumePackRs, /pub fn build_lume_pack_bytes\b/);
  assert.match(lumePackRs, /pub fn parse_lume_pack_bytes\b/);
  assert.ok(desktopRs.split('\n').length < 2800, `win_desktop.rs should stay <2800 lines after splitting wallpaper & lume_pack, got ${desktopRs.split('\n').length}`);
  assert.ok(winWinRs.split('\n').length < 6200, `win_windows.rs should stay <6200 lines after splitting snap & thumbnail, got ${winWinRs.split('\n').length}`);
  for (const [label, src] of [
    ['win_common.rs', commonRs],
    ['win_lume_pack.rs', lumePackRs],
    ['win_wallpaper.rs', wallpaperRs],
    ['win_snap.rs', snapRs],
    ['win_thumbnail.rs', thumbRs],
  ]) {
    const prod = src.split('#[cfg(test)]')[0];
    assert.equal(/\.lock\(\)\.unwrap\(\)/.test(prod), false, `${label} must have 0 non-test .lock().unwrap()`);
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${label} must never contain injection API ${banned}`);
    }
  }

  // 22. Routes I + J + K (v0.35.9): Unified switch/select modified dots + dblclick reset, Pinyin + bilingual row-level Settings search, anchor scroll-spy + Ctrl+1..6 shortcuts, syncPreferenceControls slimming, multi-window DOM pruning, text/textarea coalesce, top-bar split cadence, dock-motion CSSOM dirty check, frontend & Rust modularization
  const settingsUiMod = require(path.join(ROOT, 'renderer/settings-ui.js'));
  assert.ok(settingsUiMod.expandQueryTerms('blur').includes('模糊'), 'bilingual search alias must expand blur -> 模糊');
  assert.ok(settingsUiMod.expandQueryTerms('tray').includes('托盘'), 'bilingual search alias must expand tray -> 托盘');
  assert.ok(settingsUiMod.expandQueryTerms('mica').includes('云母'), 'bilingual search alias must expand mica -> 云母');
  const appSearchMod = require(path.join(ROOT, 'renderer/app-search.js'));
  assert.deepEqual(appSearchMod.findPinyinSpan('程序坞内置模块与托盘', 'tuopan'), [8, 10], 'findPinyinSpan must locate exact Chinese substring for Pinyin query');
  assert.deepEqual(appSearchMod.findPinyinSpan('显示回收站图标', 'hsz'), [2, 5], 'findPinyinSpan must locate Pinyin initials substring');

  const snapZonesUiMod = require(path.join(ROOT, 'renderer/snap-zones-ui.js'));
  assert.equal(snapZonesUiMod.computeSnapZoneDefs('quad', 65, false).length, 4);
  const cbZones = snapZonesUiMod.computeSnapZoneDefs('code-browse', 70, true);
  assert.equal(cbZones[0].w, 70);
  assert.equal(cbZones[1].w, 30);

  const manageAppsUiMod = require(path.join(ROOT, 'renderer/manage-apps-ui.js'));
  const workspaceScenesUiMod = require(path.join(ROOT, 'renderer/workspace-scenes-ui.js'));
  assert.equal(typeof manageAppsUiMod.createManageAppsUI, 'function');
  assert.equal(typeof workspaceScenesUiMod.createWorkspaceScenesUI, 'function');

  for (const scriptSrc of ['./manage-apps-ui.js', './workspace-scenes-ui.js', './snap-zones-ui.js']) {
    const pos = html.indexOf(scriptSrc);
    assert.ok(pos > 0 && pos < appIdx, `index.html must load ${scriptSrc} before app.js`);
  }
  assert.match(stylesCss, /\.setting-row\.is-modified\s*>\s*span\s*>\s*strong::before/);
  assert.match(settingsUiJs, /syncModulesScrollSpy/);
  assert.match(settingsUiJs, /getRowPinyinIndex/);
  assert.match(appJs, /cachedModControlRows/);
  assert.match(appJs, /lastTimeMachineSyncSig/);
  assert.match(appJs, /lastSnapshotsSyncSig/);
  assert.match(appJs, /lastScenesSyncSig/);
  assert.match(appJs, /function pruneIdleWindowDom\b/);
  const topBarUiJs = fs.readFileSync(path.join(ROOT, 'renderer/top-bar-ui.js'), 'utf8');
  assert.match(topBarUiJs, /lastTopBarBatteryAt/);
  assert.match(topBarUiJs, /lastTopBarVolumeAt/);
  assert.match(appJs, /target\.tagName === 'TEXTAREA'/);
  assert.ok(appJs.split('\n').length < 15350, `renderer/app.js should stay slim (<15350 lines) after Route K1 extraction, got ${appJs.split('\n').length}`);

  const dockMotionJs = fs.readFileSync(path.join(ROOT, 'renderer/dock-motion.js'), 'utf8');
  assert.match(dockMotionJs, /function applyCellVars\b/);
  assert.match(dockMotionJs, /function applyGlassExpansion\b/);

  const mediaRs = fs.readFileSync(path.join(srcDir, 'win_media.rs'), 'utf8');
  const autostartRs = fs.readFileSync(path.join(srcDir, 'win_autostart.rs'), 'utf8');
  const shellRs = fs.readFileSync(path.join(srcDir, 'win_shell.rs'), 'utf8');
  for (const modName of ['win_tray_heuristics', 'win_media', 'win_autostart']) {
    assert.match(libRs, new RegExp(`^mod ${modName};`, 'm'), `lib.rs must declare mod ${modName}`);
  }
  assert.match(shellRs, /pub use crate::win_media::/);
  assert.match(shellRs, /pub use crate::win_autostart::/);
  assert.ok(winWinRs.split('\n').length < 5100, `win_windows.rs should stay <5100 lines after extracting win_tray_heuristics, got ${winWinRs.split('\n').length}`);
  assert.ok(shellRs.split('\n').length < 1800, `win_shell.rs should stay <1800 lines after extracting win_media & win_autostart, got ${shellRs.split('\n').length}`);
  for (const [label, src] of [
    ['win_tray_heuristics.rs', trayHeuristicsRs],
    ['win_media.rs', mediaRs],
    ['win_autostart.rs', autostartRs],
  ]) {
    const prod = src.split('#[cfg(test)]')[0];
    assert.equal(/\.lock\(\)\.unwrap\(\)/.test(prod), false, `${label} must have 0 non-test .lock().unwrap()`);
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${label} must never contain injection API ${banned}`);
    }
  }

  // 23. Routes L + M + N (v0.35.10): O(1) cross-window raw-string sync short-circuit, zero-reflow hover/islands, debounced launcher file scan, clock DOM cache, preset Undo Toast, search coalesce & slider <mark> gap fix, mini-preview cache & CSS contain, frontend & Rust layout modularization
  const customIconsJs = fs.readFileSync(path.join(ROOT, 'renderer/custom-icons.js'), 'utf8');
  const dockIslandsJs = fs.readFileSync(path.join(ROOT, 'renderer/dock-islands.js'), 'utf8');
  const launcherJs = fs.readFileSync(path.join(ROOT, 'renderer/launcher.js'), 'utf8');
  assert.match(customIconsJs, /if \(raw === lastRaw\) return false;/);
  assert.match(appJs, /const mediaFieldChanged = MEDIA_ASSET_FIELDS\.some/);
  assert.match(appJs, /const rawItems = localStorage\.getItem\(STORAGE_KEY\)/);
  assert.match(appJs, /const clockDomRefs =/);
  assert.match(appJs, /let lastClockMinuteKey = ''/);
  assert.match(dockMotionJs, /let cachedRowRect = null/);
  assert.match(dockIslandsJs, /const childRects = new Array/);
  assert.match(launcherJs, /function scheduleLocalFileQuickItems\b/);

  const appearancePresetsUiJs = fs.readFileSync(path.join(ROOT, 'renderer/appearance-presets-ui.js'), 'utf8');
  assert.match(appJs, /function restoreVisualSnapshot\b/);
  assert.match(appearancePresetsUiJs, /const miniDock = \$pref\('#settingsMiniDock'\)/);
  assert.match(appearancePresetsUiJs, /setCssVar\(miniDock, '--mini-radius'/);
  assert.match(settingsUiJs, /range-label-text/);
  assert.match(settingsUiJs, /SEARCH_COALESCE_MS\s*=\s*45/);
  assert.match(settingsUiJs, /function scheduleSettingsSearchFilter\b/);
  assert.match(settingsUiJs, /addEventListener\('compositionend'/);
  assert.match(i18nJs, /\.range-label-text/);
  assert.match(stylesCss, /\.range-row > span > \.range-label-text/);
  assert.match(stylesCss, /contain:\s*layout style;/);

  const folderStackUiMod = require(path.join(ROOT, 'renderer/folder-stack-ui.js'));
  const focusHubUiMod = require(path.join(ROOT, 'renderer/focus-hub-ui.js'));
  const weatherUiMod = require(path.join(ROOT, 'renderer/weather-ui.js'));
  const topBarUiMod = require(path.join(ROOT, 'renderer/top-bar-ui.js'));
  assert.equal(folderStackUiMod.isStackCandidate('C:\\Users\\Demo\\Docs'), true);
  assert.equal(folderStackUiMod.isStackCandidate('C:\\Apps\\demo.exe'), false);
  assert.equal(folderStackUiMod.formatStackSize(2048), '2.0 KB');
  assert.equal(folderStackUiMod.stackBadgeLabel({ kind: 'pdf' }), 'PDF');
  assert.equal(focusHubUiMod.formatPomo(125), '02:05');
  assert.equal(weatherUiMod.formatWeatherTemp(20, 'c'), '20°C');
  assert.equal(weatherUiMod.formatWeatherTemp(20, 'f'), '68°F');
  assert.equal(typeof topBarUiMod.createTopBarUI, 'function');
  for (const scriptSrc of ['./folder-stack-ui.js', './focus-hub-ui.js', './weather-ui.js', './top-bar-ui.js']) {
    const pos = html.indexOf(scriptSrc);
    assert.ok(pos > 0 && pos < appIdx, `index.html must load ${scriptSrc} before app.js`);
  }
  assert.ok(appJs.split('\n').length < 14650, `renderer/app.js should stay <14650 lines after Route N1 extraction, got ${appJs.split('\n').length}`);

  const winLayoutRs = fs.readFileSync(path.join(srcDir, 'win_window_layout.rs'), 'utf8');
  const winMonitorRs = fs.readFileSync(path.join(srcDir, 'win_monitor.rs'), 'utf8');
  assert.match(libRs, /^mod win_window_layout;/m, 'lib.rs must declare mod win_window_layout');
  assert.match(winMonitorRs, /pub use crate::win_window_layout::/);
  assert.ok(winMonitorRs.split('\n').length < 3150, `win_monitor.rs should stay <3150 lines after extracting win_window_layout.rs, got ${winMonitorRs.split('\n').length}`);
  const winLayoutProd = winLayoutRs.split('#[cfg(test)]')[0];
  assert.equal(/\.lock\(\)\.unwrap\(\)/.test(winLayoutProd), false, 'win_window_layout.rs must have 0 non-test .lock().unwrap()');
  for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
    assert.equal(winLayoutRs.includes(banned), false, `win_window_layout.rs must never contain injection API ${banned}`);
  }

  // 24. Win11 22H2–26H2 XAML taskbar compatibility detection & honest notice (v0.35.11)
  const winTaskbarRs = fs.readFileSync(path.join(srcDir, 'win_taskbar.rs'), 'utf8');
  assert.match(winTaskbarRs, /pub fn is_win11_xaml_taskbar\b/);
  assert.match(winTaskbarRs, /DesktopWindowContentBridge/);
  assert.match(winTaskbarRs, /pub xaml_taskbar:\s*bool/);
  assert.match(winTaskbarRs, /pub fn taskbar_appearance_compat_note\b/);
  assert.match(html, /id="taskbarXamlNotice"/);
  assert.match(html, /Win11 22H2–26H2 XAML/);
  assert.match(i18nJs, /#taskbarXamlNotice/);
  const healthImportUiJs = fs.readFileSync(path.join(ROOT, 'renderer/health-import-ui.js'), 'utf8');
  assert.match(healthImportUiJs, /setPrefHidden\('#taskbarXamlNotice'/);

  // 25. Routes O + P + Q + R (v0.35.12): Win11 26H2 top-taskbar & TranslucentTB anti-flicker & Mica Alt, O(1) hit-rects & drag-throttle & SVG memoization, modified-filter anti-jump & scroll restore & search tab-jump pills, frontend + Rust modularization
  const winBackdropRs = fs.readFileSync(path.join(srcDir, 'win_backdrop.rs'), 'utf8');
  assert.match(winTaskbarRs, /pub fn detect_taskbar_edge\b/);
  assert.match(winTaskbarRs, /pub fn primary_taskbar_edge\b/);
  assert.match(winTaskbarRs, /pub taskbar_edge:\s*String/);
  assert.match(winTaskbarRs, /!platform::is_win11_xaml_taskbar\(\)/);
  assert.match(winMonitorRs, /primary_disp\s*\n\s*\.work_phys/);
  assert.match(winBackdropRs, /"mica-alt"/);
  assert.match(winBackdropRs, /DWMSBT_TABBEDWINDOW/);
  assert.match(html, /value="mica-alt"/);
  assert.match(html, /id="topBarDualNotice"/);
  assert.match(html, /id="topBarHideNativeTaskbarBtn"/);
  assert.match(i18nJs, /#topBarDualNoticeText/);
  assert.match(i18nJs, /#topBarHideNativeTaskbarBtn/);
  assert.match(appJs, /function syncTopBarDualNotice\b/);

  assert.match(appJs, /const hitRectDomCache = new Map/);
  assert.match(appJs, /function getHitRectEl\b/);
  assert.match(appJs, /let deferredDragUiSync = false/);
  assert.match(appearancePresetsUiJs, /let cachedPresetButtons = null/);
  assert.match(appJs, /var lastDynamicItemsSig = ''/);
  assert.match(settingsUiJs, /function getModFilterRefs\b/);
  assert.match(iconsJs, /function memoizeSvgUrl\b/);
  // Verify SVG memoization returns identical cached strings
  const vm = require('node:vm');
  const iconSandbox = { window: {}, globalThis: {} };
  vm.runInNewContext(iconsJs, iconSandbox);
  assert.equal(iconSandbox.window.dockIcons.dropShelfDataUrl(3, true), iconSandbox.window.dockIcons.dropShelfDataUrl(3, true));
  assert.equal(iconSandbox.window.dockIcons.startMenuDataUrl(true, '#0A84FF'), iconSandbox.window.dockIcons.startMenuDataUrl(true, '#0A84FF'));
  assert.equal(iconSandbox.window.dockIcons.removableDriveIconDataUrl('E:'), iconSandbox.window.dockIcons.removableDriveIconDataUrl('E:'));

  assert.match(settingsUiJs, /function captureNormalScrollState\b/);
  assert.match(settingsUiJs, /function restoreNormalScrollState\b/);
  assert.match(settingsUiJs, /function attachSearchTabJumpPill\b/);
  assert.match(settingsUiJs, /function refreshModifiedFilter\(\)\s*\{\s*(?:\/\/[^\n]*\n\s*)*updateModifiedFilterBadge\(\);\s*\}/);
  assert.match(stylesCss, /\.search-tab-jump-pill\b/);
  assert.match(stylesCss, /#topBarDualNotice\b/);

  const groupUiMod = require(path.join(ROOT, 'renderer/group-ui.js'));
  const dynamicIslandUiMod = require(path.join(ROOT, 'renderer/dynamic-island-ui.js'));
  assert.equal(typeof groupUiMod.createGroupUI, 'function');
  assert.equal(typeof dynamicIslandUiMod.createDynamicIslandUI, 'function');
  for (const scriptSrc of ['./group-ui.js', './dynamic-island-ui.js']) {
    const pos = html.indexOf(scriptSrc);
    assert.ok(pos > 0 && pos < appIdx, `index.html must load ${scriptSrc} before app.js`);
  }
  assert.ok(appJs.split('\n').length < 13900, `renderer/app.js should stay <13900 lines after Route R1 extraction, got ${appJs.split('\n').length}`);

  const cmdConfigIoRs = fs.readFileSync(path.join(srcDir, 'cmd_config_io.rs'), 'utf8');
  const winTaskbarUiaRs = fs.readFileSync(path.join(srcDir, 'win_taskbar_uia.rs'), 'utf8');
  assert.match(libRs, /^mod cmd_config_io;/m, 'lib.rs must declare mod cmd_config_io');
  assert.match(libRs, /^mod win_taskbar_uia;/m, 'lib.rs must declare mod win_taskbar_uia');
  assert.match(libRs, /cmd_config_io::cmd_export_diagnostics/);
  assert.match(winWinRs, /crate::win_taskbar_uia::/);
  assert.ok(winWinRs.split('\n').length < 4200, `win_windows.rs should stay <4200 lines after Route R2 extraction, got ${winWinRs.split('\n').length}`);
  assert.ok(libRs.split('\n').length < 3400, `lib.rs should stay <3400 lines after Route R2 extraction, got ${libRs.split('\n').length}`);
  for (const [label, src] of [
    ['cmd_config_io.rs', cmdConfigIoRs],
    ['win_taskbar_uia.rs', winTaskbarUiaRs],
  ]) {
    const prod = src.split('#[cfg(test)]')[0];
    assert.equal(/\.lock\(\)\.unwrap\(\)/.test(prod), false, `${label} must have 0 non-test .lock().unwrap()`);
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(src.includes(banned), false, `${label} must never contain injection API ${banned}`);
    }
  }
  assert.equal(/#\[tauri::command\]\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+/.test(cmdConfigIoRs), false, 'cmd_config_io.rs must have 0 synchronous #[tauri::command]');

  // 26. Routes S + T + U + V (v0.35.13): Centralized modified-indicator sync + expanded TAB_RESET_GROUPS + composite color overrides, Win11 26H2 COM IDesktopWallpaper & Energy Saver & preview DWMWCP_ROUND & top-taskbar AutoHide, zero-layout GPU eq-bounce + targeted widget cache + Arc<Vec<String>>, tray/status popovers & win_workspace_ops extraction
  assert.match(appJs, /writeSharedState\(updates\);\s*\n\s*if \(settingsPanel\?\.dataset\?\.pruned !== '1'\)/);
  for (const [tab, expectedKeys] of [
    ['appearance', ['glassNotifications', 'glassStartMenu', 'glassAltTab', 'windhawkGlassPreset']],
    ['motion', ['notificationBadges']],
    ['position', ['displayMode', 'showSettingsInDock', 'taskbarMode', 'taskbarAppearance', 'bossKey', 'winSnapHotkeys']],
    ['modules', ['clipboardHistory', 'mediaBar', 'lyricsBar', 'desktopWidgetClock', 'weatherUnit', 'autoProfileSwitch']],
  ]) {
    const keys = schema.TAB_RESET_GROUPS[tab].keys;
    for (const k of expectedKeys) {
      assert.ok(keys.includes(k), `TAB_RESET_GROUPS.${tab} must include ${k}`);
    }
  }
  const allResetKeys = new Set(Object.values(schema.TAB_RESET_GROUPS).flatMap((g) => g.keys));
  for (const excluded of ['language', 'launch', 'launchElevated', 'dodgeExcludeApps', 'weatherCity', 'customSearchEngines', 'quickBookmarks', 'quickSnippets', 'customActions']) {
    assert.equal(allResetKeys.has(excluded), false, `TAB_RESET_GROUPS must NOT reset personal/OS key ${excluded}`);
  }
  for (const [cid, expectedKey] of [
    ['dockBorderColorMode', 'dockBorderColor'],
    ['dockBorderColorPicker', 'dockBorderColor'],
    ['labelColorMode', 'labelColor'],
    ['labelColorPicker', 'labelColor'],
    ['indicatorColorMode', 'indicatorColor'],
    ['indicatorColorPicker', 'indicatorColor'],
    ['snapZonesToggle', 'snapZonesEnabled'],
  ]) {
    assert.equal(schema.CONTROL_ID_KEY_OVERRIDES[cid], expectedKey, `CONTROL_ID_KEY_OVERRIDES.${cid} must map to ${expectedKey}`);
  }

  const winWallpaperRs = fs.readFileSync(path.join(srcDir, 'win_wallpaper.rs'), 'utf8');
  assert.match(winWallpaperRs, /IDesktopWallpaper/);
  assert.match(winWallpaperRs, /fn resolve_com_desktop_wallpaper_path\b/);
  assert.match(winWallpaperRs, /fn capture_desktop_wallpaper_host_rgb_48\b/);
  assert.match(winWallpaperRs, /pub fn is_hdr_jxr_wallpaper\b/);
  assert.match(shellRs, /pub energy_saver:\s*bool/);
  assert.match(shellRs, /pub has_battery:\s*bool/);
  assert.match(shellRs, /pub fn parse_power_status\b/);
  assert.match(winBackdropRs, /pub fn apply_rounded_corners\b/);
  const cmdDockRs = fs.readFileSync(path.join(srcDir, 'cmd_dock.rs'), 'utf8');
  assert.match(cmdDockRs, /win_backdrop::apply_rounded_corners/);
  const stateRs = fs.readFileSync(path.join(srcDir, 'state.rs'), 'utf8');
  assert.match(stateRs, /let has_top_inset = work_area\.y > display\.y \+ 4/);
  assert.match(appJs, /(?:let|var) energySaverActive = false/);
  assert.match(topBarUiJs, /bat\.hasBattery !== false/);
  const dynamicIslandUiJs = fs.readFileSync(path.join(ROOT, 'renderer/dynamic-island-ui.js'), 'utf8');
  assert.match(dynamicIslandUiJs, /isEnergySaverActive\(\)\s*\?\s*360\s*:\s*130/);

  assert.match(overlaysCss, /@keyframes eq-bounce\s*\{\s*0%\s*\{\s*transform:\s*scaleY/);
  for (const cssFile of fs.readdirSync(path.join(ROOT, 'renderer')).filter((f) => f.endsWith('.css'))) {
    const cssText = fs.readFileSync(path.join(ROOT, 'renderer', cssFile), 'utf8');
    const kfMatches = [...cssText.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n?\}/g)];
    for (const m of kfMatches) {
      assert.equal(
        /(?:^|[;{\s])(?:height|width|top|left|right|bottom|margin|padding)\s*:/i.test(m[1]),
        false,
        `${cssFile} @keyframes must be GPU-composited with zero layout properties: ${m[0].slice(0, 80)}`,
      );
    }
  }
  const dockWidgetsUiJs = fs.readFileSync(path.join(ROOT, 'renderer/dock-widgets-ui.js'), 'utf8');
  assert.match(dockWidgetsUiJs, /(?:let|var) dockWidgetNodeCache = null/);
  assert.match(appJs, /function updateDockWidgetVisuals\(onlyKinds = null\)/);
  assert.match(dockWidgetsUiJs, /updateDockWidgetVisuals\(\['clock'\]\)/);
  assert.match(stateRs, /pub dodge_exclude_apps:\s*Arc<Vec<String>>/);
  assert.match(winMonitorRs, /Arc::clone\(&g\.dodge_exclude_apps\)/);

  const trayPopoversMod = require(path.join(ROOT, 'renderer/tray-status-popovers-ui.js'));
  assert.equal(typeof trayPopoversMod.createTrayStatusPopoversUI, 'function');
  assert.equal(trayPopoversMod.trayIconAliasGroupOf('雷神加速器'), 'leigod');
  assert.equal(trayPopoversMod.exeStemOf('C:\\Program Files\\WeChat\\WeChat.exe'), 'wechat');
  assert.match(trayPopoversMod.buildSparkPoints([0, 512, 1024], 1024, 240, 50), /^0\.0,/);
  const trayScriptPos = html.indexOf('./tray-status-popovers-ui.js');
  assert.ok(trayScriptPos > 0 && trayScriptPos < appIdx, 'index.html must load ./tray-status-popovers-ui.js before app.js');
  assert.ok(appJs.split('\n').length < 13000, `renderer/app.js should stay <13000 lines after Route V1 extraction, got ${appJs.split('\n').length}`);

  const winWorkspaceOpsRs = fs.readFileSync(path.join(srcDir, 'win_workspace_ops.rs'), 'utf8');
  assert.match(libRs, /^mod win_workspace_ops;/m, 'lib.rs must declare mod win_workspace_ops');
  assert.match(winWinRs, /pub use crate::win_workspace_ops::/);
  assert.ok(winWinRs.split('\n').length < 3600, `win_windows.rs should stay <3600 lines after Route V2 extraction, got ${winWinRs.split('\n').length}`);
  const winWsProd = winWorkspaceOpsRs.split('#[cfg(test)]')[0];
  assert.equal(/\.lock\(\)\.unwrap\(\)/.test(winWsProd), false, 'win_workspace_ops.rs must have 0 non-test .lock().unwrap()');
  for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
    assert.equal(winWorkspaceOpsRs.includes(banned), false, `win_workspace_ops.rs must never contain injection API ${banned}`);
  }

  // 27. Routes W + X + Y + Z: Win11 26H2 DWM border compensation + Peek protection + Accent/Reduced-Transparency, 120Hz indicator cache + resting fast-path + float clock read-before-write, full EN i18n + search quick chips, window-popover-ui.js & win_net_tools.rs extraction
  const winSnapW = fs.readFileSync(path.join(srcDir, 'win_snap.rs'), 'utf8');
  const winLayoutW = fs.readFileSync(path.join(srcDir, 'win_window_layout.rs'), 'utf8');
  const winDesktopW = fs.readFileSync(path.join(srcDir, 'win_desktop.rs'), 'utf8');
  const winNetToolsW = fs.readFileSync(path.join(srcDir, 'win_net_tools.rs'), 'utf8');

  assert.match(winSnapW, /pub fn compensate_dwm_frame_margins\b/);
  assert.match(winSnapW, /pub fn adjust_rect_for_dwm_frame\b/);
  assert.match(winSnapW, /DWMWA_EXTENDED_FRAME_BOUNDS/);
  assert.match(winWorkspaceOpsRs, /adjust_rect_for_dwm_frame/);
  assert.match(winBackdropRs, /pub fn apply_excluded_from_peek\b/);
  assert.match(winBackdropRs, /DWMWA_EXCLUDED_FROM_PEEK/);
  assert.match(winLayoutW, /apply_excluded_from_peek/);
  assert.match(libRs, /win_backdrop::apply_excluded_from_peek/);
  assert.match(winDesktopW, /pub accent_color:\s*Option<String>/);
  assert.match(winDesktopW, /pub transparency_enabled:\s*bool/);
  assert.match(winDesktopW, /pub fn abgr_dword_to_hex\b/);
  assert.match(html, /id="systemAccentBtn"/);
  assert.match(stylesCss, /prefers-reduced-transparency:\s*reduce/);
  assert.match(stylesCss, /data-reduced-transparency="on"/);
  assert.match(appJs, /function syncSystemTransparencyPreference\b/);

  assert.match(appJs, /var dockIndicatorNodeCache = null/);
  assert.match(appJs, /function getDockIndicatorCache\b/);
  assert.match(appJs, /function toggleClassDirty\b/);
  assert.match(appJs, /if \(resting\)\s*\{\s*\/\/ Fast path: single-pass resting measurement/);
  assert.match(appJs, /const preDockRect = dockEl\.getBoundingClientRect\(\)/);

  for (const enKey of [
    '#systemAccentBtn', '#iconLookTitle', '#systemGlassTitle', '#relaunchElevatedBtn',
    '#topBarHideNativeTaskbarBtn', '#resetActiveTabBtn', '#addArgsField', '#themeGalleryTitle',
  ]) {
    assert.ok(i18nJs.includes(`'${enKey}'`), `renderer/i18n.js must include EN translation for ${enKey}`);
  }
  assert.match(html, /id="settingsSearchChips"/);
  assert.match(settingsUiJs, /SEARCH_QUICK_CHIPS/);
  assert.match(stylesCss, /\.settings-search-chips\b/);
  assert.match(stylesCss, /\.setting-row\.is-modified > span > strong:hover/);

  const winPopoverMod = require(path.join(ROOT, 'renderer/window-popover-ui.js'));
  assert.equal(typeof winPopoverMod.createWindowPopoverUI, 'function');
  assert.equal(typeof winPopoverMod.matchWindowAudioSession, 'function');
  assert.equal(
    winPopoverMod.matchWindowAudioSession(
      [{ pid: 101, exeName: 'chrome.exe', name: 'Chrome', active: false }, { pid: 202, exeName: 'chrome.exe', name: 'Chrome', active: true }],
      101,
      'chrome.exe',
      'Chrome',
    )?.pid,
    101,
    'matchWindowAudioSession must prioritize exact PID match',
  );
  assert.equal(
    winPopoverMod.matchWindowAudioSession(
      [{ pid: 101, exeName: 'chrome.exe', name: 'Chrome', active: false }, { pid: 202, exeName: 'chrome.exe', name: 'Chrome', active: true }],
      0,
      'C:\\Program Files\\Chrome\\chrome.exe',
      'Chrome',
    )?.pid,
    202,
    'matchWindowAudioSession must fall back to active session matching exe stem',
  );
  const winPopScriptPos = html.indexOf('./window-popover-ui.js');
  assert.ok(winPopScriptPos > 0 && winPopScriptPos < appIdx, 'index.html must load ./window-popover-ui.js before app.js');
  assert.ok(appJs.split('\n').length < 12350, `renderer/app.js should stay <12350 lines after Route Z1 extraction, got ${appJs.split('\n').length}`);

  assert.match(libRs, /^mod win_net_tools;/m, 'lib.rs must declare mod win_net_tools');
  assert.match(winDesktopW, /pub use crate::win_net_tools::/);
  assert.ok(winDesktopW.split('\n').length < 2000, `win_desktop.rs should stay <2000 lines after Route Z2 extraction, got ${winDesktopW.split('\n').length}`);
  const winNetProd = winNetToolsW.split('#[cfg(test)]')[0];
  assert.equal(/\.lock\(\)\.unwrap\(\)/.test(winNetProd), false, 'win_net_tools.rs must have 0 non-test .lock().unwrap()');
  for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
    assert.equal(winNetToolsW.includes(banned), false, `win_net_tools.rs must never contain injection API ${banned}`);
  }

  // 28. Draggable Dynamic Island + align presets + dismiss button + wheel/middle-click volume
  assert.match(html, /id="islandDismissBtn"/);
  assert.match(html, /id="islandResetPosBtn"/);
  assert.match(html, /id="dynamicIslandAlignSelect"/);
  assert.match(html, /id="resetIslandPosBtn"/);
  assert.match(dynamicIslandUiJs, /function applyIslandPosition\b/);
  assert.match(dynamicIslandUiJs, /function resetIslandPosition\b/);
  assert.match(dynamicIslandUiJs, /suppressIslandClickUntil/);
  assert.match(overlaysCss, /\.dynamic-island\[data-island-align="left"\]/);
  assert.match(overlaysCss, /\.dynamic-island\.is-custom-pos/);
  assert.match(overlaysCss, /\.island-dismiss-btn\b/);
  assert.ok(schema.TAB_RESET_GROUPS.modules.keys.includes('dynamicIslandAlign'));
  assert.ok(schema.TAB_RESET_GROUPS.modules.keys.includes('dynamicIslandOffsetX'));
  assert.ok(schema.TAB_RESET_GROUPS.modules.keys.includes('dynamicIslandOffsetY'));

  // 29. Boot-only Dock tray regression fix: autostart stale HKCU\Run cleanup, <WorkingDirectory>, cold-boot TTL & fuzzy pin/hide matching
  const winAutostartRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_autostart.rs'), 'utf8');
  const winTrayProxyRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_tray_proxy.rs'), 'utf8');
  assert.match(winAutostartRs, /LEGACY_RUN_VALUE_NAMES/);
  assert.match(winAutostartRs, /fn cleanup_legacy_run_entries\b/);
  assert.match(winAutostartRs, /<WorkingDirectory>/);
  assert.match(winAutostartRs, /fn autostart_task_points_to_exe\b/);
  assert.match(winTrayProxyRs, /pub fn app_candidates_cache_ttl_secs\b/);
  assert.match(winTrayProxyRs, /pub fn tray_list_cache_ttl_ms\b/);
  assert.match(appJs, /function scheduleBootTraySettleRefresh\b/);
  assert.match(appJs, /configureLoginItem\(true, Boolean\(settings\.launchElevated\), false\)/);
  assert.match(appJs, /function scheduleTrayBadgeIconUpgrade\b/);
  assert.match(appJs, /let lastVisibleTrayDedupSig = ''/);

  const trayUiMod = require(path.join(ROOT, 'renderer/tray-status-popovers-ui.js'));
  assert.equal(typeof trayUiMod.trayStoredKeyMatchesEntry, 'function');
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('leigod.exe', { name: '雷神网游加速器', target: '' }),
    true,
    'cold-boot UIA item without target must still match stored leigod.exe via brand alias',
  );
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('crossdesk.exe', { name: 'CrossDesk 远程桌面', target: '' }),
    true,
    'cold-boot UIA item without target must still match stored crossdesk.exe via stem word',
  );
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('losslessscaling.exe', { name: 'Lossless Scaling', target: '' }),
    true,
    'cold-boot UIA item without target must still match stored losslessscaling.exe via compact stem',
  );
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('usysdiag.exe', { name: '火绒安全软件弹窗拦截程序', target: '' }),
    true,
    'cold-boot Huorong tray tooltip without target must match stored usysdiag.exe',
  );
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('qq.exe', { name: 'QQ音乐', target: '' }),
    false,
    'short qq.exe key must not false-match QQ音乐',
  );
  assert.equal(
    trayUiMod.trayStoredKeyMatchesEntry('qqmusic.exe', { name: 'QQ', target: 'C:\\Tencent\\QQ.exe' }),
    false,
    'qqmusic.exe must not false-match QQ',
  );

  // 30. Routes AA + AB + AC + AD: zero-reflow dock-motion, GPU bars/drag, low-power secondary pages, Settings tab badges & inline reset, Rust dodge fast-reject, and 3 new modules
  {
    const topbarPageJs30 = fs.readFileSync(path.join(ROOT, 'renderer/topbar-page.js'), 'utf8');
    const widgetsPageJs30 = fs.readFileSync(path.join(ROOT, 'renderer/widgets-page.js'), 'utf8');
    const desktopWidgetsJs30 = fs.readFileSync(path.join(ROOT, 'renderer/desktop-widgets.js'), 'utf8');
    const previewPageJs30 = fs.readFileSync(path.join(ROOT, 'renderer/preview-page.js'), 'utf8');
    const winMonitorRs30 = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_monitor.rs'), 'utf8');
    const winMonitorProbeRs30 = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_monitor_probe.rs'), 'utf8');
    const cmdProdRs30 = fs.readFileSync(path.join(ROOT, 'src-tauri/src/cmd_productivity.rs'), 'utf8');

    // AA: zero-reflow dock-motion, low-power secondary pages, GPU scaleX bars & translate3d drag
    assert.match(dockMotionJs, /let cachedMaxScroll = 0/);
    assert.match(dockMotionJs, /const dockMaxPrimary = dockMaxRaw\.endsWith\('px'\)/);
    assert.match(topbarPageJs30, /function topbarRelevantSig\b/);
    assert.match(topbarPageJs30, /onWindowsDirty/);
    assert.match(topbarPageJs30, /beforeunload/);
    assert.match(widgetsPageJs30, /function widgetsRelevantSig\b/);
    assert.match(widgetsPageJs30, /function syncFastWidgetTimer\b/);
    assert.match(widgetsPageJs30, /beforeunload/);
    assert.match(desktopWidgetsJs30, /translate3d\(/);
    assert.match(desktopWidgetsJs30, /scaleX\(/);
    assert.match(overlaysCss, /\.island-meter-fill\s*\{[^}]*transition:\s*transform/);
    assert.match(overlaysCss, /\.dwidget-bar b\s*\{[^}]*transition:\s*transform/);

    // AB: dead schema keys removed, last 3 selects localized, tab badges & inline reset button
    assert.equal('dayStartHourInput' in schema.CONTROL_ID_KEY_OVERRIDES, false);
    assert.equal('nightStartHourInput' in schema.CONTROL_ID_KEY_OVERRIDES, false);
    assert.ok(i18nJs.includes("'dayStartHourSelect'"));
    assert.ok(i18nJs.includes("'nightStartHourSelect'"));
    assert.ok(i18nJs.includes("'weatherUnitSelect'"));
    assert.match(settingsUiJs, /function syncTabModifiedBadges\b/);
    assert.match(settingsUiJs, /function resetSettingsRowToDefault\b/);
    assert.match(settingsUiJs, /row-reset-btn/);
    assert.match(stylesCss, /\.settings-tab-mod-badge\b/);
    assert.match(stylesCss, /\.row-reset-btn\b/);

    // AC: Rust dodge fast-reject, preview lifecycle/energySaver, autostart health audit
    assert.match(winMonitorProbeRs30, /pub fn coarse_rect_might_intersect\b/);
    assert.match(winAutostartRs, /pub autostart_path_matches:\s*bool/);
    assert.match(winAutostartRs, /pub has_legacy_run_entry:\s*bool/);
    assert.match(cmdProdRs30, /autostart-clean-sync/);
    assert.match(previewPageJs30, /state\?\.energySaver \? 2200 : 900/);
    assert.match(previewPageJs30, /window\.addEventListener\('blur', stopLiveRefresh\)/);

    // AD: Frontend dock-context-menu-ui.js + config-io-ui.js & Rust win_monitor_probe.rs
    const ctxMenuMod = require(path.join(ROOT, 'renderer/dock-context-menu-ui.js'));
    const configIoMod = require(path.join(ROOT, 'renderer/config-io-ui.js'));
    assert.equal(typeof ctxMenuMod.createDockContextMenuUI, 'function');
    assert.equal(typeof ctxMenuMod.buildDockContextDescriptor, 'function');
    const bgDesc = ctxMenuMod.buildDockContextDescriptor({
      article: null,
      profileState: { activeId: 'p1', list: [{ id: 'p1', name: 'Work' }] },
      settings: { taskbarMode: 'full-hide', showSettingsInDock: false, showDockTray: true, hiddenTrayApps: ['a.exe'] },
      x: 100,
      y: 200,
    });
    assert.equal(bgDesc.descriptor.kind, 'dock-bg');
    assert.equal(bgDesc.descriptor.taskbarHidden, true);
    assert.equal(bgDesc.descriptor.trayHiddenCount, 1);

    assert.equal(typeof configIoMod.createConfigIoUI, 'function');
    assert.equal(typeof configIoMod.sanitizeLumePackIconRecords, 'function');
    const sanitized = configIoMod.sanitizeLumePackIconRecords(
      [{ keys: ['C:\\Users\\SecretUser\\AppData\\Local\\Chrome\\chrome.exe', 'item:apps'], icon: 'data:image/png;base64,AA==' }],
      [{ id: '1', name: 'Chrome', target: 'C:\\Users\\SecretUser\\chrome.exe' }],
    );
    assert.equal(sanitized.length, 1);
    assert.equal(sanitized[0].keys.some((k) => k.includes('secretuser') || k.includes('\\')), false, 'lumepack sanitizer must strip all personal paths');
    assert.ok(sanitized[0].keys.includes('chrome.exe') && sanitized[0].keys.includes('chrome'));

    const ctxPos = html.indexOf('./dock-context-menu-ui.js');
    const cfgPos = html.indexOf('./config-io-ui.js');
    assert.ok(ctxPos > 0 && ctxPos < appIdx, 'index.html must load ./dock-context-menu-ui.js before app.js');
    assert.ok(cfgPos > 0 && cfgPos < appIdx, 'index.html must load ./config-io-ui.js before app.js');
    assert.ok(appJs.split('\n').length < 11900, `renderer/app.js should stay <11900 lines after Route AD extraction, got ${appJs.split('\n').length}`);

    assert.match(libRs, /^mod win_monitor_probe;/m, 'lib.rs must declare mod win_monitor_probe');
    assert.match(winMonitorRs30, /pub use crate::win_monitor_probe::/);
    assert.ok(winMonitorRs30.split('\n').length < 2000, `win_monitor.rs should stay <2000 lines after Route AD extraction, got ${winMonitorRs30.split('\n').length}`);
    const winProbeProd = winMonitorProbeRs30.split('#[cfg(test)]')[0];
    assert.equal(/\.lock\(\)\.unwrap\(\)/.test(winProbeProd), false, 'win_monitor_probe.rs must have 0 non-test .lock().unwrap()');
    for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
      assert.equal(winMonitorProbeRs30.includes(banned), false, `win_monitor_probe.rs must never contain injection API ${banned}`);
    }
  }

  // 31. Dock Clock preserves user's configured size when it fits & clamps proportionally only when exceeding the Dock pill
  {
    const clockMod = require(path.join(ROOT, 'renderer/dock-clock-menu.js'));
    assert.equal(typeof clockMod.computeEffectiveClockMetrics, 'function');

    const at64 = clockMod.computeEffectiveClockMetrics({
      iconSize: 64, dockPaddingY: 12, dockPosition: 'bottom', dockClockPosition: 'right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15,
    });
    assert.deepEqual(
      { width: at64.width, height: at64.height, fontSize: at64.fontSize, radius: at64.radius },
      { width: 84, height: 60, fontSize: 20, radius: 15 },
      '64px baseline must preserve exact configured clock dimensions',
    );

    const at48 = clockMod.computeEffectiveClockMetrics({
      iconSize: 48, dockPaddingY: 12, dockPosition: 'bottom', dockClockPosition: 'right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15,
    });
    assert.deepEqual(
      { width: at48.width, height: at48.height, fontSize: at48.fontSize, radius: at48.radius },
      { width: 84, height: 60, fontSize: 20, radius: 15 },
      '48px iconSize + 12px padY (72px pill, 66px inner max) must keep user-configured 60px clock at 100% without unwanted shrinking',
    );

    const at36Slim = clockMod.computeEffectiveClockMetrics({
      iconSize: 36, dockPaddingY: 6, dockPosition: 'bottom', dockClockPosition: 'right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15,
    });
    assert.equal(at36Slim.height, 42);
    assert.ok(at36Slim.height <= 36 + (6 - 3) * 2, '36px slim Dock must clamp 60px clock strictly inside 48px glass pill');
    assert.ok(at36Slim.width < at48.width && at36Slim.fontSize < at48.fontSize);

    const extremeMin = clockMod.computeEffectiveClockMetrics({
      iconSize: 24, dockPaddingY: 4, dockPosition: 'bottom', dockClockPosition: 'right',
      dockClockWidth: 180, dockClockHeight: 84, dockClockFontSize: 34, dockClockRadius: 36,
    });
    assert.ok(
      extremeMin.height <= 24 + (4 - 3) * 2,
      `extreme 24px iconSize + 84px clockHeight + 4px padY must never protrude out of 32px pill, got ${extremeMin.height}`,
    );
    assert.ok(extremeMin.radius <= Math.floor(extremeMin.height / 2));

    const zeroRadius = clockMod.computeEffectiveClockMetrics({
      iconSize: 36, dockPaddingY: 6, dockClockRadius: 0, dockClockWidth: 124, dockClockHeight: 72, dockClockFontSize: 28,
    });
    assert.equal(zeroRadius.radius, 0, 'explicit 0px square clock radius must remain 0px when clamped');

    const at96 = clockMod.computeEffectiveClockMetrics({
      iconSize: 96, dockPaddingY: 12, dockPosition: 'bottom', dockClockPosition: 'right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15,
    });
    assert.equal(at96.height, 60, 'larger icons must preserve user-configured clock height instead of artificially bloating it');
    assert.equal(at96.width, 84);
    assert.equal(at96.fontSize, 20);

    const float48 = clockMod.computeEffectiveClockMetrics({
      iconSize: 48, dockPaddingY: 12, dockPosition: 'bottom', dockClockPosition: 'float-right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15, dockClockGap: 28,
    });
    assert.equal(float48.height, 60);
    assert.equal(float48.gap, 28);

    const float36Slim = clockMod.computeEffectiveClockMetrics({
      iconSize: 36, dockPaddingY: 6, dockPosition: 'bottom', dockClockPosition: 'float-right',
      dockClockWidth: 84, dockClockHeight: 60, dockClockFontSize: 20, dockClockRadius: 15, dockClockGap: 28,
    });
    assert.equal(float36Slim.height, 48, 'floating clock must clamp to outer Dock pill height when Dock is shorter');
  }

  // 32. Smooth zero-jank Launcher close: single-segment GPU curve, no live backdrop-filter/drop-shadow during exit, deferred DOM/cache teardown, and coalesced resize/polling
  {
    const launcherJs32 = fs.readFileSync(path.join(ROOT, 'renderer/launcher.js'), 'utf8');
    const outKf = stylesCss.match(/@keyframes launcher-out\s*\{[\s\S]*?\n\}/)?.[0] || '';
    const outFsKf = stylesCss.match(/@keyframes launcher-out-fs\s*\{[\s\S]*?\n\}/)?.[0] || '';
    assert.equal(outKf.includes('65%'), false, 'launcher-out must be a single-segment from->to curve with zero mid-flight 65% velocity hitch');
    assert.equal(outFsKf.includes('65%'), false, 'launcher-out-fs must be a single-segment from->to curve with zero mid-flight 65% velocity hitch');
    assert.match(outKf, /translate3d\(/, 'launcher-out must use GPU translate3d');
    assert.match(stylesCss, /\.launcher-panel\.is-closing\s*\{[^}]*backdrop-filter:\s*none\s*!important/, 'closing launcher must release live backdrop-filter for locked 60/120fps');
    assert.match(stylesCss, /\.launcher-panel\.is-closing\s+\.app-art\s+img\s*\{[^}]*filter:\s*none\s*!important/, 'closing launcher must pause per-icon drop-shadow re-rasterization');
    assert.match(launcherJs32, /function pauseBackgroundIconWork\b/);
    assert.match(launcherJs32, /function flushDeferredCloseCleanup\b/);
    assert.match(launcherJs32, /addEventListener\('animationend',\s*closeAnimHandler\)/);
    assert.match(appJs, /function schedulePostResizeRefresh\b/);
    assert.match(appJs, /is-dock-revealing/);
  }

  // 33. Routes AE + AF + AG + AH: Atomic Launcher IPC + bounded warm LRU icon cache, lazy-loaded non-boot scripts + zero hot :has() selectors, Rust icon disk cache + singleflight + zero-alloc 22Hz monitor loop, and breaking lib.rs / win_windows.rs / app.js (<10k lines)
  {
    const tauriBridgeJs = fs.readFileSync(path.join(ROOT, 'renderer/tauri-bridge.js'), 'utf8');
    const preloadJs = fs.readFileSync(path.join(ROOT, 'preload.js'), 'utf8');
    const mainJs = fs.readFileSync(path.join(ROOT, 'main.js'), 'utf8');
    const launcherJs33 = fs.readFileSync(path.join(ROOT, 'renderer/launcher.js'), 'utf8');
    const windhawkUiJs = fs.readFileSync(path.join(ROOT, 'renderer/windhawk-ui.js'), 'utf8');
    const trayPopoversJs = fs.readFileSync(path.join(ROOT, 'renderer/tray-status-popovers-ui.js'), 'utf8');
    const winIconsRs = fs.readFileSync(path.join(srcDir, 'win_icons.rs'), 'utf8');
    const cmdShortcutsRs = fs.readFileSync(path.join(srcDir, 'cmd_shortcuts.rs'), 'utf8');
    const winWindowOpsRs = fs.readFileSync(path.join(srcDir, 'win_window_ops.rs'), 'utf8');

    // AE: Atomic single-IPC Launcher open + bounded warm LRU icon cache
    assert.match(cmdDockRs, /launcher_open:\s*Option<bool>/);
    assert.match(cmdDockRs, /launcher_fullscreen:\s*Option<bool>/);
    assert.match(tauriBridgeJs, /setHeight:\s*\(height,\s*opts\)/);
    assert.match(preloadJs, /setHeight:\s*\(height,\s*opts\)/);
    assert.match(mainJs, /ipcMain\.handle\('dock:set-height',\s*\(_event,\s*height,\s*opts\)/);
    assert.match(launcherJs33, /const WARM_CLOSE_ICON_LIMIT\s*=\s*72/);
    assert.match(launcherJs33, /const WARM_CLOSE_ICON_BYTES\s*=\s*1800 \* 1024/);
    assert.match(launcherJs33, /function trimWarmIconCache\b/);
    assert.match(launcherJs33, /deferLayout:\s*true/);
    assert.match(launcherJs33, /launcherOpen:\s*true,\s*launcherFullscreen:\s*fs/);

    // AF: Lazy-load 4 heavy non-boot scripts + eliminate hot :has() selectors
    for (const lazySrc of ['./windhawk-styler.js', './desktop-widgets.js', './lunar-calendar.js', './sound-fx.js']) {
      assert.equal(html.includes(`src="${lazySrc}"`), false, `index.html must lazy-load ${lazySrc} instead of blocking boot`);
    }
    assert.match(windhawkUiJs, /lumeLoadScript\(['"]\.\/windhawk-styler\.js['"]\)/);
    assert.match(trayPopoversJs, /lumeLoadScript\(['"]\.\/lunar-calendar\.js['"]\)/);
    assert.match(appJs, /lumeLoadScript\(['"]\.\/sound-fx\.js['"]\)/);
    assert.match(appJs, /lumeLoadScript\(['"]\.\/desktop-widgets\.js['"]\)/);
    assert.equal(stylesCss.includes('.dock:has(.dock-item:hover)'), false, 'styles.css must replace hot .dock:has(.dock-item:hover) with .dock.is-hovering');
    assert.equal(stylesCss.includes('.dock:has(.dock-row.is-scrollable)'), false, 'styles.css must replace hot .dock:has(.dock-row.is-scrollable) with .dock.is-scrollable');
    assert.match(stylesCss, /\.dock\.is-hovering\b/);
    assert.match(stylesCss, /\.dock\.is-scrollable\b/);
    assert.match(dockMotionJs, /is-hovering/);
    assert.match(dockMotionJs, /is-scrollable/);

    // AG: Rust icon disk cache + singleflight dedup + PID path cache + stack buffer + zero-alloc monitor loop
    assert.match(winIconsRs, /pub fn init_disk_cache_dir\b/);
    assert.match(winIconsRs, /fn compute_disk_cache_filename\b/);
    assert.match(winIconsRs, /fn run_singleflight\b/);
    assert.match(winIconsRs, /fn prune_disk_cache_dir\b/);
    assert.match(libRs, /win_icons::init_disk_cache_dir/);
    assert.match(libRs, /icon-cache-v1/);
    assert.match(winWinRs, /static PID_PATH_CACHE\b/);
    assert.match(winWinRs, /\[0u16;\s*520\]/);
    assert.match(winMonitorRs, /taskbar_full_hide/);
    assert.match(winMonitorRs, /taskbar_custom_appearance/);

    // AH: Rust splits (cmd_shortcuts, cmd_dock, win_window_ops) & Frontend app.js < 10,000 lines
    for (const modName of ['cmd_shortcuts', 'cmd_dock', 'win_window_ops']) {
      assert.match(libRs, new RegExp(`^mod ${modName};`, 'm'), `lib.rs must declare mod ${modName}`);
    }
    assert.ok(libRs.split('\n').length < 2100, `lib.rs must stay <2100 lines after Route AH split, got ${libRs.split('\n').length}`);
    assert.ok(winWinRs.split('\n').length < 3200, `win_windows.rs must stay <3200 lines after Route AH split, got ${winWinRs.split('\n').length}`);
    assert.ok(appJs.split('\n').length < 10000, `renderer/app.js must break below 10,000 lines after Route AH split, got ${appJs.split('\n').length}`);

    for (const [label, src] of [
      ['win_icons.rs', winIconsRs],
      ['cmd_shortcuts.rs', cmdShortcutsRs],
      ['cmd_dock.rs', cmdDockRs],
      ['win_window_ops.rs', winWindowOpsRs],
    ]) {
      const prod = src.split('#[cfg(test)]')[0];
      assert.equal(/\.lock\(\)\.unwrap\(\)/.test(prod), false, `${label} must have 0 non-test .lock().unwrap()`);
      for (const banned of ['CreateRemoteThread', 'WriteProcessMemory', 'VirtualAllocEx', 'LoadLibraryW']) {
        assert.equal(src.includes(banned), false, `${label} must never contain injection API ${banned}`);
      }
      if (label.startsWith('cmd_')) {
        assert.equal(/#\[tauri::command\]\s*(?:pub(?:\([^)]*\))?\s+)?fn\s+/.test(src), false, `${label} must have 0 synchronous #[tauri::command]`);
      }
    }

    const newFrontendModules = [
      './appearance-presets-ui.js',
      './dock-tray-ui.js',
      './dock-widgets-ui.js',
      './updater-ui.js',
      './drop-shelf-ui.js',
      './health-import-ui.js',
    ];
    for (const scriptSrc of newFrontendModules) {
      const pos = html.indexOf(scriptSrc);
      assert.ok(pos > 0 && pos < appIdx, `index.html must load ${scriptSrc} before app.js`);
    }

    const presetsMod = require(path.join(ROOT, 'renderer/appearance-presets-ui.js'));
    assert.equal(typeof presetsMod.createAppearancePresetsUI, 'function');
    assert.ok(presetsMod.APPEARANCE_PRESETS['liquid-glass']);
    const snap = presetsMod.extractVisualSnapshot({ theme: 'dark', glassBlur: 32, unrelatedKey: 'drop-me' });
    assert.deepEqual(snap, { theme: 'dark', glassBlur: 32 });

    const dockTrayMod = require(path.join(ROOT, 'renderer/dock-tray-ui.js'));
    assert.equal(dockTrayMod.isTrayTwoRowStackActive({ dockTrayLayout: 'vertical', dockTrayIconSize: 36 }), true);
    assert.equal(dockTrayMod.isTrayTwoRowStackActive({ dockTrayLayout: 'vertical', dockTrayIconSize: 48 }), false);
    assert.equal(dockTrayMod.getEffectiveTrayInlineLimit({ dockTrayLayout: 'horizontal', dockTrayIconSize: 52 }), 5);
    assert.equal(dockTrayMod.trayEntryHideKey({ target: 'C:\\Apps\\Steam\\steam.exe', name: 'Steam' }), 'steam.exe');
    assert.equal(dockTrayMod.trayNormalizeTitleToken('雷神加速器 - 加速中'), '雷神加速器');

    const widgetsMod = require(path.join(ROOT, 'renderer/dock-widgets-ui.js'));
    assert.equal(widgetsMod.formatCompactRate(512), '512B');
    assert.equal(widgetsMod.formatCompactRate(2048), '2K');
    assert.equal(widgetsMod.formatCompactRate(5 * 1024 * 1024), '5.0M');

    const updaterMod = require(path.join(ROOT, 'renderer/updater-ui.js'));
    assert.equal(updaterMod.formatUpdateBytes(0), '');
    assert.equal(updaterMod.formatUpdateBytes(5 * 1048576), '5.00 MiB');

    const dropShelfMod = require(path.join(ROOT, 'renderer/drop-shelf-ui.js'));
    assert.equal(dropShelfMod.canAcceptDroppedFiles({ target: 'C:\\Apps\\Code.exe' }), true);
    assert.equal(dropShelfMod.canAcceptDroppedFiles({ type: 'separator' }), false);
    assert.equal(dropShelfMod.canAcceptDroppedFiles({ target: 'https://example.com' }), false);
    assert.equal(dropShelfMod.usageTodayKey(new Date(2027, 0, 2)), '2027-01-02');

    const healthImportMod = require(path.join(ROOT, 'renderer/health-import-ui.js'));
    assert.equal(typeof healthImportMod.createHealthImportUI, 'function');

    // Release notes automation & bilingual structured updater dialog rendering
    const releaseNotesScript = require(path.join(ROOT, 'scripts/build-release-notes.cjs'));
    const notesV3517 = releaseNotesScript.buildReleaseNotes('v0.35.17', { rootDir: ROOT });
    assert.match(notesV3517, /^### 本次更新内容（v0\.35\.17）/);
    assert.match(notesV3517, /### Highlights \(v0\.35\.17\)/);
    assert.ok(notesV3517.includes('`[u16; 520]`'), 'English clause splitter must never split semicolons inside inline code');
    const zhBlocks = updaterMod.parseReleaseNotes(notesV3517, 'zh-CN');
    const enBlocks = updaterMod.parseReleaseNotes(notesV3517, 'en-US');
    assert.ok(zhBlocks.some(b => b.type === 'heading' && b.text.includes('本次更新内容')));
    assert.equal(zhBlocks.some(b => b.type === 'heading' && b.text.includes('Highlights')), false, 'zh-CN updater must show only Chinese section when bilingual notes exist');
    assert.ok(enBlocks.some(b => b.type === 'heading' && b.text.includes('Highlights')));
    assert.equal(enBlocks.some(b => b.type === 'heading' && b.text.includes('本次更新内容')), false, 'en-US updater must show only English section when bilingual notes exist');
    const strippedBoilerplate = updaterMod.parseReleaseNotes("## What's Changed\n* fix: demo by @u in https://github.com/Mark-shuai/lume-dock-windows/pull/4\n\n**Full Changelog**: https://github.com/Mark-shuai/lume-dock-windows/compare/v0.35.16...v0.35.17", 'zh-CN');
    assert.equal(strippedBoilerplate.some(b => b.text.includes('Full Changelog') || b.text.includes('https://github.com')), false, 'parser must strip Full Changelog boilerplate and raw GitHub PR URLs');
    const tauriCiYml = fs.readFileSync(path.join(ROOT, '.github/workflows/tauri-ci.yml'), 'utf8');
    assert.match(tauriCiYml, /scripts\/build-release-notes\.cjs/);
    assert.match(tauriCiYml, /--notes-file \$notesPath/);
  }
});

test('standalone zero-drift calendar window & popover width stability', () => {
  const cmdDockRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/cmd_dock.rs'), 'utf8');
  const libRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/lib.rs'), 'utf8');
  const stateRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/state.rs'), 'utf8');
  const winMonitorProbeRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_monitor_probe.rs'), 'utf8');
  const winWindowLayoutRs = fs.readFileSync(path.join(ROOT, 'src-tauri/src/win_window_layout.rs'), 'utf8');
  const capsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'src-tauri/capabilities/default.json'), 'utf8'));
  const tauriBridgeJs = fs.readFileSync(path.join(ROOT, 'renderer/tauri-bridge.js'), 'utf8');
  const popoversUiJs = fs.readFileSync(path.join(ROOT, 'renderer/tray-status-popovers-ui.js'), 'utf8');
  const calendarHtml = fs.readFileSync(path.join(ROOT, 'renderer/calendar.html'), 'utf8');
  const calendarPageJs = fs.readFileSync(path.join(ROOT, 'renderer/calendar-page.js'), 'utf8');

  for (const cmd of [
    'cmd_show_calendar_popover',
    'cmd_hide_calendar_popover',
    'cmd_get_calendar_state',
    'cmd_calendar_ready',
    'cmd_calendar_close_done',
  ]) {
    assert.match(cmdDockRs, new RegExp(`pub async fn ${cmd}\\b`), `${cmd} must be async in cmd_dock.rs`);
    assert.match(libRs, new RegExp(`cmd_dock::${cmd}\\b`), `${cmd} must be registered in lib.rs`);
  }
  assert.ok(capsJson.windows.includes('calendar'), 'capabilities/default.json must include "calendar" window');
  assert.match(winMonitorProbeRs, /lbl == "calendar"/, 'calendar window must be kept topmost in win_monitor_probe.rs');
  assert.match(stateRs, /pub fn compute_calendar_origin_pct\b/, 'state.rs must compute exact clock anchor origin percentages');
  assert.match(winWindowLayoutRs, /pub fn hide_calendar_window_animated\b/, 'win_window_layout.rs must support symmetric animated close');
  assert.match(winWindowLayoutRs, /pub fn finish_calendar_close\b/, 'win_window_layout.rs must finish animated close via generation guard');
  assert.match(stateRs, /let min_popover_w = 420\.min\(resting_cap\);\s*resting_span\.max\(min_popover_w\)/, 'in-DOM popovers must preserve resting_span to prevent horizontal Dock drift');

  assert.match(tauriBridgeJs, /showCalendarPopover:\s*\(request\)\s*=>\s*invoke\('cmd_show_calendar_popover'/);
  assert.match(tauriBridgeJs, /hideCalendarPopover:\s*\(\)\s*=>\s*invoke\('cmd_hide_calendar_popover'/);
  assert.match(tauriBridgeJs, /onCalendarState:\s*\(cb\)\s*=>\s*subscribe\('calendar:state'/);

  assert.match(calendarHtml, /<script src="\.\/lunar-calendar\.js"><\/script>/);
  assert.match(calendarHtml, /<script src="\.\/calendar-page\.js"><\/script>/);
  assert.match(calendarHtml, /transform-origin:\s*var\(--origin-x\)\s+var\(--origin-y\)/);
  assert.match(calendarHtml, /@keyframes cal-genie-in\b/);
  assert.match(calendarHtml, /@keyframes cal-genie-out\b/);
  for (const m of calendarHtml.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n?\}/g)) {
    assert.equal(
      /(?:^|[;{\s])(?:height|width|top|left|right|bottom|margin|padding)\s*:/i.test(m[1]),
      false,
      `calendar.html @keyframes must be GPU-composited with zero layout properties: ${m[0].slice(0, 80)}`,
    );
  }
  assert.match(calendarPageJs, /invoke\('cmd_get_calendar_state'\)/);
  assert.match(calendarPageJs, /invoke\('cmd_calendar_ready'\)/);
  assert.match(calendarPageJs, /invoke\('cmd_hide_calendar_popover'\)/);
  assert.match(calendarPageJs, /invoke\('cmd_calendar_close_done'/);
  assert.match(calendarPageJs, /listen\?\.\('calendar:closing'/);
  assert.equal(/\.innerHTML\s*=/.test(calendarPageJs), false, 'calendar-page.js must construct DOM safely without innerHTML');

  assert.match(popoversUiJs, /function useStandaloneCalendarWindow\(\)/);
  assert.match(popoversUiJs, /showCalendarPopover\(buildStandaloneCalendarRequest\(anchorEl\)\)/);
  assert.match(popoversUiJs, /if \(!keepCalendar\)\s*\{\s*void globalScope\.dockAPI\?\.hideCalendarPopover\?\.\(\);/);
  assert.match(popoversUiJs, /function syncFlyoutAnchorOrigin\(/);

  // Standalone Window Preview macOS origin morph + glass texture parity
  const previewHtml = fs.readFileSync(path.join(ROOT, 'renderer/preview.html'), 'utf8');
  const previewPageJs = fs.readFileSync(path.join(ROOT, 'renderer/preview-page.js'), 'utf8');
  for (const cmd of ['cmd_preview_ready', 'cmd_preview_close_done']) {
    assert.match(cmdDockRs, new RegExp(`pub async fn ${cmd}\\b`), `${cmd} must be async in cmd_dock.rs`);
    assert.match(libRs, new RegExp(`cmd_dock::${cmd}\\b`), `${cmd} must be registered in lib.rs`);
  }
  assert.match(winWindowLayoutRs, /pub fn hide_preview_window_animated\b/);
  assert.match(winWindowLayoutRs, /pub fn finish_preview_close\b/);
  assert.match(previewHtml, /@keyframes preview-genie-in\b/);
  assert.match(previewHtml, /@keyframes preview-genie-out\b/);
  assert.match(previewHtml, /transform-origin:\s*var\(--origin-x\)\s+var\(--origin-y\)/);
  assert.match(previewHtml, /data-glass-texture="aurora"/);
  for (const m of previewHtml.matchAll(/@keyframes\s+[\w-]+\s*\{([\s\S]*?)\n?\}/g)) {
    assert.equal(
      /(?:^|[;{\s])(?:height|width|top|left|right|bottom|margin|padding)\s*:/i.test(m[1]),
      false,
      `preview.html @keyframes must be GPU-composited with zero layout properties: ${m[0].slice(0, 80)}`,
    );
  }
  assert.match(previewPageJs, /invoke\('cmd_preview_ready'\)/);
  assert.match(previewPageJs, /invoke\('cmd_preview_close_done'/);
  assert.match(previewPageJs, /listen\?\.\('preview:closing'/);

  // Folder stack, group popover & Dynamic Island symmetric reverse collapse
  const folderStackJs = fs.readFileSync(path.join(ROOT, 'renderer/folder-stack-ui.js'), 'utf8');
  const groupUiJs = fs.readFileSync(path.join(ROOT, 'renderer/group-ui.js'), 'utf8');
  const islandUiJs = fs.readFileSync(path.join(ROOT, 'renderer/dynamic-island-ui.js'), 'utf8');
  const overlaysCss = fs.readFileSync(path.join(ROOT, 'renderer/overlays.css'), 'utf8');
  assert.match(folderStackJs, /function syncFolderStackOrigin\(/);
  assert.match(groupUiJs, /--popover-origin-x/);
  assert.match(islandUiJs, /finalizeHideDynamicIsland/);
  assert.match(overlaysCss, /@keyframes island-dismiss\b/);
});
