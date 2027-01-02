// Thin Tauri v2 adapter implementing the exact window.dockAPI contract used by
// renderer/app.js and renderer/launcher.js. When running inside Electron (where
// preload.js already exposes window.dockAPI) or a plain browser preview, this
// file is a complete no-op.
(() => {
  if (window.dockAPI || !window.__TAURI__?.core?.invoke) return;

  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  const eventApi = window.__TAURI__.event;
  const webviewApi = window.__TAURI__.webview;

  function subscribe(eventName, handler) {
    if (!eventApi?.listen) return () => {};
    let disposed = false;
    let unlisten = null;
    void eventApi.listen(eventName, (event) => {
      if (!disposed) handler(event?.payload);
    }).then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    }).catch(() => {});
    return () => {
      disposed = true;
      if (typeof unlisten === 'function') {
        try { unlisten(); } catch {}
        unlisten = null;
      }
    };
  }

  window.dockAPI = {
    openSettings: () => invoke('cmd_open_settings'),
    closeSettings: () => invoke('cmd_close_settings').catch(() => {}),
    notifySharedState: (settingsJson) => {
      void invoke('cmd_notify_shared_state', {
        settingsJson: typeof settingsJson === 'string' && settingsJson ? settingsJson : null,
      }).catch(() => {});
    },
    onSharedStateSync: (cb) => subscribe('dock:state-sync', (payload) => cb(payload)),
    getWindowLabel: () => {
      try {
        return webviewApi?.getCurrentWebview?.()?.label || '';
      } catch {
        return '';
      }
    },
    setWindowBackdrop: (backdrop, dark) => invoke('cmd_set_window_backdrop', { backdrop: String(backdrop || 'mica'), dark: dark === true }),
    setLanguage: (lang) => {
      void invoke('cmd_set_language', { lang: String(lang || 'zh-CN') }).catch(() => {});
    },
    onSettingsPreview: (cb) => subscribe('settings:preview', () => cb()),
    openTarget: (target, args) => invoke('cmd_open_target', args ? { target, args: String(args) } : { target }),
    openTargetWith: (target, paths) => invoke('cmd_open_target_with', { target, paths }),
    revealTarget: (target) => invoke('cmd_reveal_target', { target }),
    listFolder: (target, options) => invoke('cmd_list_folder', { target, options: options || null }),
    showDockContextMenu: (descriptor) => invoke('cmd_show_dock_context_menu', { descriptor }),
    openRecycleBin: () => invoke('cmd_open_recycle_bin'),
    queryRecycleBin: () => invoke('cmd_query_recycle_bin'),
    trashFiles: (paths) => invoke('cmd_trash_files', { paths }),
    emptyRecycleBin: () => invoke('cmd_empty_recycle_bin'),
    scanDesktop: () => invoke('cmd_scan_desktop'),
    scanTaskbarPinned: () => invoke('cmd_scan_taskbar_pinned'),
    openWinXMenu: () => invoke('cmd_open_winx_menu'),
    openTaskView: () => invoke('cmd_open_task_view'),
    switchVirtualDesktop: (direction) => invoke('cmd_switch_virtual_desktop', { direction: Number(direction) || 1 }),
    listSystemTrayIcons: () => invoke('cmd_list_system_tray_icons'),
    activateSystemTrayIcon: (name, rightClick = false, target = '', forceNativeMenu = false, pid = null) => invoke('cmd_activate_system_tray_icon', {
      name: String(name || ''),
      rightClick: rightClick === true,
      target: target ? String(target) : null,
      forceNativeMenu: forceNativeMenu === true,
      pid: Number.isInteger(Number(pid)) && Number(pid) > 0 ? Number(pid) : null,
    }),
    quitTrayApp: (target, pid = null) => invoke('cmd_quit_tray_app', {
      target: String(target || ''),
      pid: Number.isInteger(Number(pid)) && Number(pid) > 0 ? Number(pid) : null,
    }),
    openNativeTrayOverflow: () => invoke('cmd_open_native_tray_overflow'),
    setTopBar: (enabled) => invoke('cmd_set_top_bar', { enabled: enabled === true }),
    setTopBarHeight: (height) => invoke('cmd_set_top_bar_height', { height: Number(height) || 32 }),
    openLauncherFromBar: () => invoke('cmd_open_launcher'),
    listApps: (options) => invoke('cmd_list_apps', { options: options || null }),
    pickTarget: (kind) => invoke('cmd_pick_target', { kind }),
    getIcon: (target) => invoke('cmd_get_icon', { target }),
    pickCustomIcon: () => invoke('cmd_pick_custom_icon'),
    getPathForFile: (file) => (file && typeof file.path === 'string' ? file.path : ''),
    getDefaultTargets: () => invoke('cmd_get_default_targets'),
    exportConfig: (payload) => invoke('cmd_export_config', { payload }),
    getDiagnostics: (summary) => invoke('cmd_get_diagnostics', { summary: summary || null }),
    exportDiagnostics: (summary) => invoke('cmd_export_diagnostics', { summary: summary || null }),
    reportRuntimeError: (source, message) => {
      void invoke('cmd_report_runtime_error', { source: String(source || 'renderer'), message: String(message || '') }).catch(() => {});
    },
    importConfig: () => invoke('cmd_import_config'),
    getBattery: () => invoke('cmd_get_battery'),
    getSystemMonitor: () => invoke('cmd_get_system_monitor'),
    adjustVolume: (delta, mute = false) => invoke('cmd_adjust_volume', { delta: Number(delta) || 0, mute: mute === true }),
    setHeight: (height, opts) => invoke('cmd_set_height', {
      height: Number(height) || 188,
      launcherOpen: typeof opts?.launcherOpen === 'boolean' ? opts.launcherOpen : null,
      launcherFullscreen: typeof opts?.launcherFullscreen === 'boolean' ? opts.launcherFullscreen : null,
    }),
    setPopoverOpen: (open) => invoke('cmd_set_popover_open', { open: open === true }),
    showWindowPreview: (request) => invoke('cmd_show_window_preview', { request }),
    hideWindowPreview: () => invoke('cmd_hide_window_preview').catch(() => {}),
    onPreviewHoverState: (cb) => subscribe('preview:hover-state', (state) => cb(state === 'closed' ? 'closed' : state === true)),
    showCalendarPopover: (request) => invoke('cmd_show_calendar_popover', { request }),
    hideCalendarPopover: () => invoke('cmd_hide_calendar_popover').catch(() => {}),
    onCalendarState: (cb) => subscribe('calendar:state', (open) => cb(open === true)),
    setHitRects: (rects) => {
      void invoke('cmd_set_hit_rects', { rects: Array.isArray(rects) ? rects : [] }).catch(() => {});
    },
    setLayout: (layout) => invoke('cmd_set_layout', { layout }),
    setFullscreenHide: (enabled) => invoke('cmd_set_fullscreen_hide', { enabled: enabled === true }),
    setDodgeWindow: (enabled) => invoke('cmd_set_dodge_window', { enabled: enabled === true }),
    setDodgeExcludeApps: (apps) => invoke('cmd_set_dodge_exclude_apps', { apps: Array.isArray(apps) ? apps : [] }),
    getRunningTargets: (targets) => invoke('cmd_get_running_targets', { targets: Array.isArray(targets) ? targets : [] }),
    listWindows: () => invoke('cmd_list_windows'),
    captureWindowThumbnail: (hwnd) => invoke('cmd_capture_window_thumbnail', { hwnd: String(hwnd || '') }),
    captureWindowThumbnailsBatch: (hwnds, maxW = 320, maxH = 200, live = true) => invoke('cmd_capture_window_thumbnails_batch', {
      hwnds: Array.isArray(hwnds) ? hwnds.map((h) => String(h || '')).filter(Boolean).slice(0, 8) : [],
      maxW,
      maxH,
      live: live !== false,
    }),
    onWindowsDirty: (cb) => subscribe('dock:windows-dirty', (seq) => cb(seq)),
    onDrivesDirty: (cb) => subscribe('dock:drives-dirty', (seq) => cb(seq)),
    windowAction: (payload) => invoke('cmd_window_action', { payload }),
    onVisibilityChanged: (cb) => subscribe('dock:visibility', (v) => cb(v === true)),
    onResized: (cb) => subscribe('dock:resized', () => cb()),
    onPowerStateChanged: (cb) => subscribe('dock:power-state', (v) => cb(v === true)),
    setAutoHide: (enabled) => invoke('cmd_set_auto_hide', { enabled: Boolean(enabled) }),
    getDisplays: () => invoke('cmd_get_displays'),
    setDisplayMode: (mode) => invoke('cmd_set_display_mode', { mode: String(mode || 'primary') }),
    onDisplaysChanged: (cb) => subscribe('displays:changed', (snap) => cb(snap)),
    setLoginItem: (enabled) => invoke('cmd_set_login_item', { enabled: Boolean(enabled) }),
    getPrivilegeStatus: () => invoke('cmd_get_privilege_status'),
    configureLoginItem: (enabled, elevated = false, interactive = true) => invoke('cmd_configure_login_item', {
      enabled: Boolean(enabled),
      elevated: Boolean(elevated),
      interactive: interactive !== false,
    }),
    relaunchElevated: (openSettings = true) => invoke('cmd_relaunch_elevated', { openSettings: openSettings !== false }),
    setLauncherShortcut: (accelerator) => invoke('cmd_set_launcher_shortcut', { accelerator: String(accelerator || '') }),
    setSlotShortcutMode: (mode) => invoke('cmd_set_slot_shortcut_mode', { mode: String(mode || 'off') }),
    checkForUpdates: (opts = {}) => invoke('cmd_check_for_updates', {
      mirrorMode: typeof opts?.mirrorMode === 'string' ? opts.mirrorMode : 'auto',
      customMirror: typeof opts?.customMirror === 'string' && opts.customMirror.trim() ? opts.customMirror.trim() : null,
    }),
    installUpdate: (info) => invoke('cmd_install_update', { info }),
    cancelUpdate: () => invoke('cmd_cancel_update').catch(() => {}),
    onUpdateProgress: (cb) => subscribe('update:progress', (payload) => cb(payload)),
    setMediaEnabled: (enabled) => invoke('cmd_set_media_enabled', { enabled: enabled === true }),
    controlMedia: (action) => invoke('cmd_control_media', { action: String(action || '') }),
    onMediaStateChanged: (cb) => subscribe('dock:media-state', (state) => cb(state)),
    integrationStatus: () => invoke('cmd_integration_status'),
    setDesktopIntegration: (enabled) => invoke('cmd_set_desktop_integration', { enabled: Boolean(enabled) }),
    pendingDesktopImports: () => invoke('cmd_pending_desktop_imports'),
    acknowledgeDesktopImport: (id, trashSource = false) => invoke('cmd_acknowledge_desktop_import', { id: String(id || ''), trashSource: trashSource === true }),
    onTrayOpenSettings: (cb) => subscribe('tray:open-settings', () => cb()),
    onTrayAutoHide: (cb) => subscribe('tray:auto-hide', (v) => cb(Boolean(v))),
    onTrayDodgeWindow: (cb) => subscribe('tray:dodge-window', (v) => cb(Boolean(v))),
    onTrayHideTaskbar: (cb) => subscribe('tray:hide-taskbar', (v) => cb(Boolean(v))),
    onTrayTaskbarMode: (cb) => subscribe('tray:taskbar-mode', (v) => cb(String(v || 'off'))),
    onTrayDockPosition: (cb) => subscribe('tray:dock-position', (v) => cb(String(v || 'bottom'))),
    onTrayDisplayMode: (cb) => subscribe('tray:display-mode', (v) => cb(String(v || 'primary'))),
    onShortcutOpenLauncher: (cb) => subscribe('shortcut:open-launcher', () => cb()),
    onShortcutActivateSlot: (cb) => subscribe('shortcut:activate-slot', (idx) => cb(Number(idx))),
    onDesktopImportsChanged: (cb) => subscribe('desktop-imports-changed', () => cb()),
    onDismissFloating: (cb) => subscribe('dock:dismiss-floating', () => cb()),
    onOpenClipboard: (cb) => subscribe('dock:open-clipboard', () => cb()),
    onGameModeChanged: (cb) => subscribe('dock:game-mode', (v) => cb(Boolean(v))),
    onSnapZonesState: (cb) => subscribe('dock:snap-zones-state', (p) => cb(p || { visible: false })),
    setTopBarAllDisplays: (enabled) => invoke('cmd_set_top_bar_all_displays', { enabled: enabled === true }),
    setDesktopWidgetsWindow: (enabled) => invoke('cmd_set_desktop_widgets_window', { enabled: enabled === true }),
    setWidgetsHitRects: (rects) => invoke('cmd_set_widgets_hit_rects', { rects: Array.isArray(rects) ? rects : [] }),
    setGlassNotificationsWindow: (enabled) => invoke('cmd_set_glass_notifications_window', { enabled: enabled === true }),
    setNotificationsHitRects: (rects) => invoke('cmd_set_notifications_hit_rects', { rects: Array.isArray(rects) ? rects : [] }),
    requestNotificationAccess: () => invoke('cmd_request_notification_access'),
    listSystemNotifications: () => invoke('cmd_list_system_notifications'),
    onNotificationsSync: (cb) => subscribe('dock:notifications-sync', (p) => cb(p || {})),
    dismissSystemNotification: (id) => invoke('cmd_dismiss_system_notification', { id: Number(id) || 0 }),
    clearSystemNotifications: () => invoke('cmd_clear_system_notifications'),
    detectWindhawkStatus: () => invoke('cmd_detect_windhawk_status'),
    applyWindhawkModSettings: (modId, entries) => invoke('cmd_apply_windhawk_mod_settings', {
      modId: String(modId || ''),
      entries: Array.isArray(entries) ? entries : [],
    }),
    restoreWindhawkModSettings: (modId) => invoke('cmd_restore_windhawk_mod_settings', { modId: String(modId || '') }),
    exportWindhawkConfig: (filename, content) => invoke('cmd_export_windhawk_config', {
      filename: String(filename || 'lume-windhawk-styler.yaml'),
      content: String(content || ''),
    }),
    emitTestGlassNotification: (payload = {}) => invoke('cmd_emit_test_glass_notification', {
      appName: payload?.appName ? String(payload.appName) : null,
      title: payload?.title ? String(payload.title) : null,
      body: payload?.body ? String(payload.body) : null,
    }),
    toggleNotificationsDrawer: () => invoke('cmd_toggle_notifications_drawer'),
    toggleStartMenu: () => invoke('cmd_toggle_start_menu'),
    getCurrentUsername: () => invoke('cmd_get_current_username'),
    onTestGlassNotification: (cb) => subscribe('dock:test-notification', (p) => cb(p || {})),
    onToggleNotificationsDrawer: (cb) => subscribe('dock:toggle-notifications-drawer', () => cb()),
    onToggleStartMenu: (cb) => subscribe('dock:toggle-start-menu', () => cb()),
    setSnapZones: (enabled, layout = 'code-browse', ratio = 65) => invoke('cmd_set_snap_zones', {
      enabled: enabled === true,
      layout: String(layout || 'code-browse'),
      ratio: Math.max(40, Math.min(80, Math.round(Number(ratio) || 65))),
    }),
    getShortcutStatus: () => invoke('cmd_get_shortcut_status'),
    fetchSyncedLyrics: (title, artist = '', durationSec = null, localDir = '', allowOnline = false) => invoke('cmd_fetch_synced_lyrics', {
      title: String(title || ''),
      artist: artist ? String(artist) : null,
      durationSec: Number.isFinite(Number(durationSec)) && Number(durationSec) > 0 ? Math.round(Number(durationSec)) : null,
      localDir: localDir ? String(localDir) : null,
      allowOnline: allowOnline === true,
    }),
    saveShareCardPng: (dataUrl, suggestedName = 'lume-dock-setup') => invoke('cmd_save_share_card_png', {
      dataUrl: String(dataUrl || ''),
      suggestedName: suggestedName ? String(suggestedName) : null,
    }),
    moveWindowToMonitor: (direction = 1, hwnd = '') => invoke('cmd_move_window_to_monitor', { direction: Number(direction) < 0 ? -1 : 1, hwnd: hwnd ? String(hwnd) : null }),
    fetchCommunityThemes: () => invoke('cmd_fetch_community_themes'),
    taskbarStatus: () => invoke('cmd_taskbar_status'),
    setTaskbarAutoHide: (enabled) => invoke('cmd_set_taskbar_auto_hide', { enabled: enabled === true }),
    setTaskbarMode: (mode) => invoke('cmd_set_taskbar_mode', { mode: String(mode || 'off') }),
    setTaskbarAppearance: (mode, dark) => invoke('cmd_set_taskbar_appearance', { mode: String(mode || 'default'), dark: dark !== false }),
    detectLegacyConfig: () => invoke('cmd_detect_legacy_config'),
    migrateLegacyConfig: () => invoke('cmd_migrate_legacy_config'),
    getSystemVolume: () => invoke('cmd_get_system_volume'),
    setSystemVolume: (percent, muted) => invoke('cmd_set_system_volume', {
      percent: percent !== undefined && percent !== null ? Math.max(0, Math.min(100, Math.round(Number(percent)))) : null,
      muted: typeof muted === 'boolean' ? muted : null,
    }),
    getSystemTheme: () => invoke('cmd_get_system_theme'),
    setSystemTheme: (dark) => invoke('cmd_set_system_theme', { dark: Boolean(dark) }),
    extractWallpaperAccent: () => invoke('cmd_extract_wallpaper_accent'),
    runSystemAction: (action) => invoke('cmd_run_system_action', { action: String(action || '') }),
    importIconPack: (targets) => invoke('cmd_import_icon_pack', { targets: Array.isArray(targets) ? targets : [] }),
    importIconPackZip: (targets) => invoke('cmd_import_icon_pack_zip', { targets: Array.isArray(targets) ? targets : [] }),
    packShelfZip: (paths) => invoke('cmd_pack_shelf_zip', { paths: Array.isArray(paths) ? paths : [] }),
    listProcesses: () => invoke('cmd_list_processes'),
    killProcess: (pid) => invoke('cmd_kill_process', { pid: Number(pid) || 0 }),
    runHealthCheck: () => invoke('cmd_run_health_check'),
    setClipboardHistory: (enabled) => invoke('cmd_set_clipboard_history', { enabled: enabled === true }),
    listClipboardHistory: (query = '') => invoke('cmd_list_clipboard_history', { query: String(query || '') }),
    copyClipboardText: (text) => invoke('cmd_copy_clipboard_text', { text: String(text || '') }),
    clearClipboardHistory: () => invoke('cmd_clear_clipboard_history'),
    pinClipboardEntry: (id, pinned) => invoke('cmd_pin_clipboard_entry', { id: Number(id) || 0, pinned: Boolean(pinned) }),
    copyClipboardImage: (id) => invoke('cmd_copy_clipboard_image', { id: Number(id) || 0 }),
    saveClipboardImage: (id) => invoke('cmd_save_clipboard_image', { id: Number(id) || 0 }),
    setClipboardShortcut: (accelerator) => invoke('cmd_set_clipboard_shortcut', { accelerator: String(accelerator || '') }),
    setScreenshotFlyin: (enabled) => invoke('cmd_set_screenshot_flyin', { enabled: enabled === true }),
    setDownloadFlyin: (enabled) => invoke('cmd_set_download_flyin', { enabled: enabled === true }),
    setOtpCapture: (enabled) => invoke('cmd_set_otp_capture', { enabled: enabled === true }),
    setGlassAltTab: (enabled) => invoke('cmd_set_glass_alt_tab', { enabled: enabled === true }),
    clearAltTabSession: () => invoke('cmd_clear_alt_tab_session').catch(() => {}),
    ocrClipboardImage: (id) => invoke('cmd_ocr_clipboard_image', { id: Number(id) || 0 }),
    ocrImageFile: (path) => invoke('cmd_ocr_image_file', { path: String(path || '') }),
    onClipboardScreenshot: (cb) => subscribe('dock:clipboard-screenshot', (p) => cb(p || {})),
    onDownloadCompleted: (cb) => subscribe('dock:download-completed', (p) => cb(p || {})),
    onNotificationArrived: (cb) => subscribe('dock:notification-arrived', (p) => cb(p || {})),
    onAltTabStep: (cb) => subscribe('dock:alt-tab-step', (p) => cb(p || { step: 1 })),
    onAltTabCommit: (cb) => subscribe('dock:alt-tab-commit', () => cb()),
    onAltTabCancel: (cb) => subscribe('dock:alt-tab-cancel', () => cb()),
    getRuntimeFlags: () => invoke('cmd_get_runtime_flags'),
    syncProviderDemand: (demand) => invoke('cmd_sync_provider_demand', { demand: demand || {} }),
    getProviderStatus: () => invoke('cmd_get_provider_status'),
    onWallpaperAccentChanged: (cb) => subscribe('dock:wallpaper-accent-changed', (p) => cb(p || {})),
    onDropNotchHover: (cb) => subscribe('dock:drop-notch-hover', (p) => cb(p || {})),
    getDesktopIconsVisible: () => invoke('cmd_get_desktop_icons_visible'),
    setDesktopIconsVisible: (visible, fromPresentation = false) => invoke('cmd_set_desktop_icons_visible', {
      visible: visible === true,
      fromPresentation: fromPresentation === true,
    }),
    setDesktopDblClickToggle: (enabled) => invoke('cmd_set_desktop_dblclick_toggle', { enabled: enabled === true }),
    onDesktopIconsToggled: (cb) => subscribe('dock:desktop-icons-toggled', (p) => cb(p || {})),
    getAudioMeter: () => invoke('cmd_get_audio_meter'),
    getPowerPlan: () => invoke('cmd_get_power_plan'),
    setPowerPlan: (plan) => invoke('cmd_set_power_plan', { plan: String(plan || 'balanced') }),
    applyWorkspaceLayout: (layoutId) => invoke('cmd_apply_workspace_layout', { layoutId: String(layoutId || '') }),
    captureWindowSnapshot: () => invoke('cmd_capture_window_snapshot'),
    restoreWindowSnapshot: (entries) => invoke('cmd_restore_window_snapshot', { entries: Array.isArray(entries) ? entries : [] }),
    setWindowSnapHotkeys: (enabled) => invoke('cmd_set_window_snap_hotkeys', { enabled: enabled === true }),
    exportLumePack: (payload) => invoke('cmd_export_lume_pack', { payload: payload || {} }),
    importLumePack: () => invoke('cmd_import_lume_pack'),
    setBossKey: (accelerator) => invoke('cmd_set_boss_key', { accelerator: String(accelerator || '') }),
    getKeepAwake: () => invoke('cmd_get_keep_awake'),
    setKeepAwake: (enabled, minutes = 0) => invoke('cmd_set_keep_awake', { enabled: enabled === true, minutes: Number(minutes) || 0 }),
    sampleCursorPixel: () => invoke('cmd_sample_cursor_pixel'),
    searchLocalFiles: (query = '', limit = 8, refresh = false) => invoke('cmd_search_local_files', { query: String(query || ''), limit: Number(limit) || 8, refresh: refresh === true }),
    getDisplayBrightness: () => invoke('cmd_get_display_brightness'),
    setDisplayBrightness: (percent) => invoke('cmd_set_display_brightness', { percent: Math.max(0, Math.min(100, Math.round(Number(percent) || 0))) }),
    scheduleShutdown: (minutes = 0) => invoke('cmd_schedule_shutdown', { minutes: Number(minutes) > 0 ? Math.round(Number(minutes)) : null }),
    listAudioSessions: () => invoke('cmd_list_audio_sessions'),
    setAppAudioVolume: (pid, percent = null, muted = null) => invoke('cmd_set_app_audio_volume', {
      pid: Number(pid) || 0,
      percent: percent === null || percent === undefined ? null : Math.max(0, Math.min(100, Math.round(Number(percent) || 0))),
      muted: typeof muted === 'boolean' ? muted : null,
    }),
    listAudioDevices: () => invoke('cmd_list_audio_devices'),
    setAudioDevice: (deviceId) => invoke('cmd_set_audio_device', { deviceId: String(deviceId || '') }),
    openTargetElevated: (target, launchArgs = '') => invoke('cmd_open_target_elevated', {
      target: String(target || ''),
      launchArgs: launchArgs ? String(launchArgs) : null,
    }),
    runWorkspaceScene: (targets = [], layoutId = 'code-browse', ratio = 65) => invoke('cmd_run_workspace_scene', {
      targets: Array.isArray(targets) ? targets.map((t) => String(t || '')).filter(Boolean).slice(0, 4) : [],
      layoutId: String(layoutId || 'code-browse'),
      ratio: Math.max(40, Math.min(80, Math.round(Number(ratio) || 65))),
    }),
    listRemovableDrives: () => invoke('cmd_list_removable_drives'),
    ejectRemovableDrive: (letter) => invoke('cmd_eject_removable_drive', { letter: String(letter || '') }),
    fetchWebsiteFavicon: (url) => invoke('cmd_fetch_website_favicon', { url: String(url || '') }),
    fetchWeather: (city) => invoke('cmd_fetch_weather', { city: String(city || '') }),
    loadCustomIconFromPath: (path) => invoke('cmd_load_custom_icon_from_path', { path: String(path || '') }),
    loadImageDataUrl: (path) => invoke('cmd_load_image_data_url', { path: String(path || '') }),
    quit: () => invoke('cmd_quit'),
  };

  // Native WebView2 drag-drop events provide full local file paths in Tauri v2.
  try {
    const current = webviewApi?.getCurrentWebview?.();
    if (current?.onDragDropEvent) {
      void current.onDragDropEvent((event) => {
        const payload = event?.payload;
        if (!payload) return;
        const dpr = window.devicePixelRatio || 1;
        const pos = payload.position;
        const target = pos
          ? document.elementFromPoint(pos.x / dpr, pos.y / dpr)
          : null;
        if (payload.type === 'enter' || payload.type === 'over') {
          window.__lumeExternalDrag?.over(target);
        } else if (payload.type === 'leave') {
          window.__lumeExternalDrag?.leave();
        } else if (payload.type === 'drop') {
          const paths = Array.isArray(payload.paths) ? payload.paths.filter(Boolean) : [];
          void window.__lumeExternalDrag?.drop(target, paths);
        }
      });
    }
  } catch {}
})();
