<div align="center">

# Lume Dock

**A calm, ultra-compact Windows 10 / 11 desktop dock and app launcher.**

**~4.7 MiB Installer · ~3.2 MiB Portable · Rust + Tauri v2 · 0 PowerShell · Native Win32 / DWM**

[简体中文](./README.md) · [English](./README.en.md) · [Download Latest Release](https://github.com/Mark-shuai/lume-dock-windows/releases/latest) · [🎨 Theme Showcase](https://github.com/Mark-shuai/lume-dock-windows/issues/2)

![Windows 10 / 11 x64](https://img.shields.io/badge/Windows%2010%20%2F%2011-x64-0A84FF?style=flat-square&logo=windows11)
![Rust + Tauri v2](https://img.shields.io/badge/Rust%20%2B-Tauri%20v2-F97316?style=flat-square&logo=tauri)
![Installer 4.7 MiB](https://img.shields.io/badge/NSIS%20Installer-~4.7%20MiB-30D158?style=flat-square)
![Portable 3.2 MiB](https://img.shields.io/badge/Portable%20ZIP-~3.2%20MiB-30D158?style=flat-square)
![Zero PowerShell](https://img.shields.io/badge/PowerShell%20Helpers-0-6366F1?style=flat-square)
![License PolyForm-Noncommercial-1.0.0](https://img.shields.io/badge/License-PolyForm--Noncommercial--1.0.0-E11D48?style=flat-square)

</div>

<p align="center">
  <img src="./docs/macos-dock-preview.png" alt="Lume Dock Preview" width="88%" />
</p>

---

## Why Lume Dock (`v0.14.0` Rust + Tauri v2)

Rebuilt from a `110 MiB` Electron app into a **pure Rust + Win32 / COM / DWM / WinRT / WinHTTP + Tauri v2** desktop dock that reuses Windows 11's built-in WebView2 runtime — cutting installer size by **96.2%** while eliminating every PowerShell background helper:

| Dimension | Legacy Electron (`v0.13.0`) | **Rust + Tauri v2 (`v0.14.0`)** |
| :--- | :--- | :--- |
| **NSIS Installer** | `110.42 MiB` | **`4.21 MiB`** (**-96.2%**) |
| **Portable ZIP** | `156.57 MiB` | **`2.68 MiB`** (**-98.3%**) |
| **PowerShell Helpers** | 7 `.ps1` scripts | **`0`** (100% native Win32 / COM / WinRT) |
| **Transparent Click-Through** | No | **Pixel-aware click-through** (zero dead-zone blocking) |
| **Window / Dodge Detection** | 750ms–3000ms polling | **Win32 `SetWinEventHook` event-driven (`<80ms`)** |
| **Hover Window Preview** | Text title list | **On-demand `PrintWindow` live thumbnail cards** |
| **Windows Taskbar Sync** | Manual | **Native `SHAppBarMessage` auto-hide + auto-restore on exit** |
| **Settings Backdrop** | Translucent dark | **Native Win11 Mica / Acrylic + DWM rounded corners** |
| **Legacy Config Migration** | Manual JSON export/import | **Zero-dep Rust LevelDB + Snappy auto-detect & 1-click migrate** |
| **Languages** | Simplified Chinese | **Simplified Chinese / English / Follow System** |

---

## Key Features

- **Pixel-Aware Click-Through & Magnification**: Transparent headroom and margins around the floating glass pill pass clicks straight through to windows behind; hovering smoothly activates an asymmetric cushion so magnified icons and external file drag-and-drop never jitter or miss.
- **Event-Driven Smart Dodge & Window Management**: Uses `SetWinEventHook` (zero DLL injection) for instant occlusion dodging, fullscreen auto-hide, and `SW_SHOWNOACTIVATE` edge reveals without stealing keyboard focus. Click running icons to focus/minimize/cycle windows, hover for live `PrintWindow` thumbnail cards, and see unpinned running apps in a dynamic section.
- **Native Windows Taskbar Auto-Hide Sync**: Optionally hides the native Windows taskbar while Lume Dock runs and automatically restores your exact prior taskbar setting when disabled or on app exit.
- **Virtual App Groups, Folder Stacks & Dock Profiles**:
  - Group apps into **2×2 mini-tile folders** on the Dock with inherited running dots, drag-to-group, right-click "Move to Group", and instant ungrouping.
  - The create/edit group dialog now includes a **searchable multi-select member picker** with a live selected count and a 32-member cap, so you can add or remove many apps at once.
  - Browse pinned local folders in **Grid or List view** with async native file icons and subfolder drill-down.
  - Switch between up to **6 independent Dock Profiles** (Work / Dev / Gaming / Daily) from Settings or the right-click Settings menu.
- **Fast App Launcher (`Ctrl + Alt + Space`)**: Discovers Start Menu, registered desktop apps, and UWP `AppsFolder` apps with camel-case/initials search, Chinese pinyin search, built-in safe math calculator, quick Windows commands, and URL launching.
  - **Quick Import from Desktop**: A launcher toolbar dialog lists every desktop `.lnk` / `.url` shortcut with search, select-all/clear, disabled already-pinned rows, and one-click batch pinning.
  - **Hide & Restore Entries**: Any app or shortcut can be removed from the list with `✕` (also unpinning it if pinned) and restored later from the **Hidden** filter, persisted across reloads and synced with shared state.
  - **Click Blank Space to Dismiss**: Clicking blank desktop space or another app (window focus loss, broadcast as `dock:dismiss-floating`) or the transparent panel margin closes the floating launcher, folder stack, group popover and window preview overlays, while open modal dialogs are respected.
- **Customizable Glass & Native Win11 Materials**: Independent floating Settings window with live Dock preview, Win11 Mica / Acrylic backdrops, Light / Dark / System themes, 4 presets, custom PNG/JPG/ICO icons, dynamic empty/full Recycle Bin (`SHQueryRecycleBinW`), optional SMTC media bar, and strict local CSP.
- **Clean Uninstall & Privacy**: Local-only storage with zero telemetry (update check runs only when clicked via native WinHTTP); NSIS post-uninstall hook cleanly removes startup and desktop context-menu registry entries.

---

## Download (Windows 10 / 11 x64)

Grab the latest release from [GitHub Releases](https://github.com/Mark-shuai/lume-dock-windows/releases/latest):

- **Installer**: `Lume-Dock-Tauri-Setup-0.34.1-x64.exe` (`~5.3 MiB`, includes WebView2 bootstrapper and silent in-app one-click updates)
- **Portable**: `Lume-Dock-Tauri-Portable-0.34.1-x64.zip` (`~4.0 MiB`, supports in-place one-click updates)
- **Checksums**: Verify via `SHA256SUMS.txt` (`Get-FileHash <file> -Algorithm SHA256`).
- **🎨 Theme Showcase & `.lumepack`**: Browse and sync community `LUME1:` theme codes directly inside the in-app Theme Gallery or visit the official [Theme Showcase (Issue #2)](https://github.com/Mark-shuai/lume-dock-windows/issues/2).
- **What's New in `v0.34.1`**: Core performance, event-driven architecture & modularization hardening with zero behavior regressions: eliminated all 76 non-test `.lock().unwrap()` calls across the Rust backend via poison-safe `MutexExt::lock_ok()`; upgraded clipboard capture to a true Win32 `HWND_MESSAGE` + `AddClipboardFormatListener` + `WM_CLIPBOARDUPDATE` OS event listener (removing the 400ms monitor loop poll); added adaptive monitor sleep (`400ms` paused/hidden, `45ms` active, `140ms` idle) and unified Glass Notifications + OTP detection into a single `spawn_blocking` producer with 60s unauthorized backoff, fullscreen-game pause, bounded FIFO `BoundedSeenIds`, and dual push broadcast (`dock:notifications-sync` + `dock:notification-arrived`); added rAF coalescing + `< 0.5px` geometry diff caching for Segmented Glass Islands (`dock-islands.js`) and fullscreen-game throttling on frontend timers; modularized `lib.rs` (-30%, extracting `cmd_glass_ui.rs`, `cmd_productivity.rs`, `cmd_system_tools.rs`), `styles.css` (-47%, extracting `overlays.css`), and `app.js` (-664 lines, extracting `windhawk-ui.js`, `glass-start-menu.js`, `clipboard-ui.js`).
- **What's New in `v0.34.0`**: Major modular architecture & Smooth-inspired productivity upgrade with 100% zero DLL injection and 0 synchronous Tauri commands: added a **Unified Dynamic Island Event Hub** (`island-hub.js`, priority preemption `OTP > Screenshot/Download Fly-in > Alerts > Media`, hover-hold & presentation/fullscreen-game quiet shield) plus 5 standalone JS engines (`otp-parser.js`, `qr-code.js`, `dock-islands.js`, `alt-tab-switcher.js`, `v034-controller.js`) and 3 event-driven Rust modules (`win_downloads.rs`, `win_ocr.rs`, `win_switcher.rs`); added an optional **Segmented Glass Islands Dock Shape** (`dockShape: 'islands'`, keeping `'pill'` as the default) that separates apps, running apps, widgets, system/tray, and clock into breathing floating glass islands inheriting all glass styles and textures; added zero-polling **Screenshot & Browser Download Fly-in** (`ReadDirectoryChangesW` + `OVERLAPPED` kernel wait ignoring `.crdownload`/`.part`/`.tmp`, sliding rich preview cards into Dynamic Island with Open / Reveal / OCR / Drop Shelf actions); added **Notification OTP Auto-Copy** (bilingual ZH/EN 4–8 digit & alphanumeric verification code extraction with strict false-positive guards); added an opt-in **Glass `Alt+Tab` Window Switcher** (default OFF, live thumbnails, type-to-filter, `1–9` jump, `Delete`/`Ctrl+W` close, auto-suppressed in fullscreen games); and upgraded **Clipboard History 2.0** with inline CSS color swatches (`#HEX`/`rgb`/`hsl`/`oklch`), a zero-dependency ISO QR code generator, offline Win11 WinRT `OcrEngine` text recognition (MTA COM + bounded `wait_winrt_info`), and unified 14px monochrome line SVG icons.
- **What's New in `v0.33.3`**: Added a built-in **Multi-Node GitHub Acceleration Updater** so users in mainland China and restricted networks can check and download one-click updates reliably without a VPN: integrates 4 curated acceleration nodes (`gh-proxy.com`, `gh-proxy.org`, `hk.gh-proxy.com`, `ghproxy.net`) for both release metadata and binary downloads, defaults to **Smart Acceleration** (fast 3.5s direct probe with automatic failover to China mirrors + zero-rate-limit `cdn.jsdelivr.net` / `fastly.jsdelivr.net` version discovery backed by live `SHA256SUMS.txt` verification), and automatically switches to the next healthy node if any mirror stalls or fails verification; preserves strict canonical release URL checks, mandatory FIPS 180-4 SHA-256 + PE header verification before installation, and SSRF-safe custom HTTPS mirror prefix validation; exposes 4 synced channel modes (`Smart Acceleration`, `China Mirrors First`, `Direct GitHub Only`, `Custom Mirror Prefix`) in both Settings → Position & Behavior and the Update Dialog with live active-node badges and progress labels.
- **What's New in `v0.33.2`**: Added a built-in, 100% zero-injection **Windhawk Styler Glass Config Generator & Safe Sync** panel under Settings → Appearance & Themes (**both sync toggles default OFF**): dynamically translates your active Dock theme (dark/light, classic/acrylic/liquid glass, textures, blur, opacity, corner radius, specular border, and accent color) into ready-to-use **Windhawk Textual Mode YAML** and **Advanced Flat JSON** with 4 curated presets (`Follow Active Dock Skin`, `Liquid Glass Specular`, `Minimal Translucent Blur`, `Dense Frosted Acrylic`) targeting both **Windows 11 Start Menu Styler** (24H2/25H2 redesigned + classic `Border#AcrylicBorder`, `Border#AcrylicOverlay`, search bar, category cards, hover states & shadow cleanup) and **Windows 11 Notification Center Styler** (`Grid#NotificationCenterGrid`, `Grid#CalendarCenterGrid`, Lunar Calendar scroll surface, Focus timer bar `FocusGrid`, Quick Settings & flyouts); added strictly allowlisted async Rust helpers (`win_windhawk.rs`) for local Windhawk/mod detection, first-write original settings backup, live `SettingsChangeTime` hot-reload sync, one-click backup restore, file export, and graceful non-admin clipboard fallback; hardened the `tests/settings-ui.cjs` tray popover reset anchor check against 1024px CI drift.
- **What's New in `v0.33.1`**: Permanently eliminated remaining Windows logon autostart **"Lume Dock (Not Responding)"** freezes caused by deep concurrency deadlocks and cold-boot shell races: eliminated the `tray_controls` ABBA deadlock (cloning `TrayControls` and dispatching `set_text`/`set_checked` asynchronously via `run_on_main_thread` with zero locks held, and releasing all global-shortcut mutexes before `unregister`); converted all 39 remaining synchronous `#[tauri::command]` handlers in `lib.rs` to `async fn` (**0 synchronous commands** left inside WebView2 `WebMessageReceived`); added lock-free-friendly `HWND_CACHE` + kernel-direct `is_window_visible_fast()` (`IsWindowVisible`) and non-blocking `run_on_main_thread` dispatch for `apply_window_z_order()` & `hide_sync_non_blocking()` in `win_monitor.rs`; added `wait_for_explorer_shell_ready()` before window creation (`<1ms` on normal launches, waits up to 8s for `Shell_TrayWnd` to answer `WM_NULL` on cold boot), added `<Delay>PT3S</Delay>` to the Task Scheduler logon XML, skipped redundant boot `schtasks /Create` writes when matching, and deferred non-interactive frontend autostart sync by 3.5s.
- **What's New in `v0.33.0`**: Added 4 opt-in **System UI Glass & Transparency** toggles under Settings → Appearance & Themes (**all default OFF**, 100% zero-injection, live-inheriting the active Dock theme, glass material, 6 glass textures, blur, opacity, radius, and accent): **Glass Notifications** (`glassNotifications`) powered by official WinRT `UserNotificationListener` (non-blocking MTA COM + bounded `wait_winrt_info` timeouts) in a dedicated top-right click-through overlay (`notifications.html`) with live toast stack, hover-pause, Notification Center drawer, test preview, privacy helper, and automatic Top Bar / Top-or-Right Dock & fullscreen-game avoidance; **Glass Start Menu** (`glassStartMenu`) with a Dock `⊞` button and Top Bar left-click integration (right-click still opens Windows native Start), live search, 6-column pinned grid, 2-column recent apps, quick folders, user badge, and 2-click-guarded power actions; plus **Transparent Top Status Bar** (`topBarTransparent`, classic & floating styles) and **Transparent Windows Taskbar** (synced bidirectionally with `taskbarAppearance = 'clear'`).
- **What's New in `v0.32.13`**: Added a 3-mode **View Density Switcher** (`Grid` / `Compact` / `List`) directly to the **All Apps Launcher** header (synced with Settings → Modules & Launcher and persisted across restarts, with full EN/ZH localization): **Compact Grid** tightens panel chrome and packs `~3×` more apps per screen (`76×80px` cells, crisp `32px` icons, `18px` corner hover buttons, clip-free inset focus rings, plus denser auto-fit rows/columns in Fullscreen Launchpad); **Multi-Column List** renders dense `36px` horizontal rows (`22px` icons + single-line ellipsized names + inline right-aligned hover actions) and smoothly switches Fullscreen Launchpad to a full-width virtualized scrollable multi-column list for effortless browsing across 300+ apps.
- **What's New in `v0.32.12`**: Eliminated the Windows logon/autostart **"Lume Dock (Not Responding)"** white-titlebar ghost-window freeze caused by main Win32 STA UI-thread deadlocks: converted startup `cmd_set_media_enabled` & `cmd_control_media` to `async fn` + `spawn_blocking`, replaced all 7 unbounded WinRT `op.get()` (`WaitForSingleObject(INFINITE)`) calls in `win_shell.rs` with bounded-deadline cooperative `wait_winrt_info()` (`IAsyncInfo::Status`/`Cancel`) running under `COINIT_MULTITHREADED` (MTA) with a single-flight `MEDIA_IN_FLIGHT` guard; eliminated WebView2 `WebMessageReceived` COM re-entrancy deadlocks by routing `set_zoom(1.0)` through asynchronous `schedule_zoom_reset()` and converting `cmd_set_layout`, `cmd_set_height` (with lock-free `is_visible()`), `cmd_set_popover_open`, and `cmd_set_window_backdrop` to `async fn`; moved all remaining blocking Win32/COM/Shell/Registry/Disk commands (`cmd_taskbar_status`, `cmd_get_default_targets`, `cmd_integration_status`, `cmd_set_desktop_integration`, `cmd_set_login_item`, `cmd_adjust_volume`, `cmd_run_health_check`, `cmd_get_diagnostics`, `cmd_detect_legacy_config`, `cmd_migrate_legacy_config`, `cmd_open_recycle_bin`, `cmd_trash_files`, `cmd_copy_clipboard_image`, `cmd_sample_cursor_pixel`, `cmd_set_keep_awake`) onto `async fn` + `spawn_blocking` so the main UI message pump stays 100% responsive even during cold Windows logon.
- **What's New in `v0.32.11`**: Fixed a critical first-run deadlock where brand-new installs auto-opened the 30-second **Welcome Studio** ("Pick Your Style") dialog directly inside the tight-resting main Dock window without expanding the window or registering `dialog[open]` hit rects — leaving the dialog clipped/click-through (`WS_EX_TRANSPARENT`) while the Dock behind it was `inert` on every restart; added a unified main-window `<dialog>` host manager (auto-expand on open, restore resting height on close, `dialog[open]` hit-rect reporting, unobstructed live-Dock floating layout, and `Esc`/backdrop dismiss persistence) covering Welcome Studio, Theme Gallery, Add Item, Update, and Import dialogs; fixed Dock system-tray icons opening neighboring/wrong apps (`CrossDesk` → `Everything`, `Filee` → `WeType`, `Lossless Scaling` → `Huorong`) by replacing positional `dock-tray-${idx}` IDs with stable `target|pid|name` keys included in `dock-patch.js` signatures and tightening `win_tray_proxy` word-boundary/character-count matching (guarding `微信输入法` vs `微信`); promoted single-instance IPC and silent UIA wake ahead of raw `ShowWindowAsync` and rejected `EVR Fullscreen Window`, `VideoRenderer`, `D3DWindow`, `DXGI`, `BorderWnd`, `HaloWnd`, and `WS_EX_LAYERED` `alpha < 20` ghost frames so custom-chrome accelerators and scaling tools open cleanly; removed duplicate native HTML `title` tooltips on Dock tray icons.
- **What's New in `v0.32.10`**: Rebuilt Dock inline system-tray wake into a strictly zero-cursor-jump, zero-native-overflow-popup direct pipeline: fixed `specific_account_req` mistakenly treating every `pid`-bearing single-instance tray item as a multi-account chat disambiguation (which had bypassed zero-jump silent wake paths), enabled direct reveal & zero-UAC single-instance activation when Lume Dock runs in Admin Mode, promoted safe single-instance activation (`CrossDesk`, `Argus Monitor`, `Everything`, `ToDesk`, `Clash`, etc., with multi-window browser/editor deny guards) and hidden `WS_EX_TOOLWINDOW` main-window detection ahead of strictly silent UIA `InvokePattern` (with CamelCase stem splitting), stopped left-clicks and ordinary right-clicks from ever teleporting the cursor to Windows' native taskbar/5×3 overflow flyout, and eliminated duplicate frontend fallback retries; redesigned the `+N` **More Tray** popover into a compact, borderless 4-column macOS-style icon grid anchored directly over the `+N` button (all 4 dock edges + post-render hit-rect sync + tooltip cleanup), showing strictly the overflow items with zero duplication of inline Dock tray icons, and supporting free drag-to-reposition via the slim header with persisted custom offset & one-click/double-click reset.
- **What's New in `v0.32.9`**: Added zero-UAC Windows Taskbar UIA proxy activation for elevated (High-IL) windows (such as admin game launchers and system tools blocked by UIPI without system tray icons) by matching and invoking `explorer.exe`'s primary/secondary taskbar buttons (`Appid:` on Win11 and `MSTaskListWClass` on Win10, including multi-window thumbnail fallback and full-hide zero-flicker support) for both restore/focus and foreground minimize; added an optional **Admin Privilege Mode** section in Settings → Position & Behavior with live elevation badge, one-click **Restart as Administrator** (`--relaunch-wait-pid` single-instance lock handoff), and **Silent Elevated Login Autostart** via UTF-16LE Task Scheduler 1.2 XML (`HighestAvailable`, battery-safe, `PT0S` unlimited runtime, zero UAC on logon).
- **What's New in `v0.32.8`**: Eliminated Dock jumping/convulsing when launching other apps or dragging module position/size/radius sliders: replaced the resize-lagging `appliedSpan / window.innerWidth` feedback loop (which could snowball under `wry`'s async `SWP_ASYNCWINDOWPOS` and briefly fling the Dock toward the bottom-left) with the stateless identity `window.devicePixelRatio / scaleFactor` plus monotonic `layoutRequestSeq` and `280ms` settled verification; fixed `positionFloatClock()` to evaluate `.is-crowded-float` from unshifted natural Dock geometry so dragging clock radius/size/gap never oscillates at 60Hz; deferred `syncSharedState()` layout emission until after `renderDock()` and restricted `cmd_set_layout` to the authoritative main Dock window; locked WebView2 zoom once per window instead of every drag tick and limited `SWP_NOCOPYBITS` to major vertical/axis/DPI transitions.
- **What's New in `v0.32.7`**: Added an **Auto-Expand All Icons (No Scroll)** toggle (`autoExpandDock`, enabled by default) in Settings → Icons & Labels so the resting Dock automatically grows up to the full display work area (`work_area - 16`) to show every icon and module without wheel scrolling while still tightly hugging the visible pill (turning it off strictly enforces the manual Max Width % slider); locked WebView2 zoom to `1.0` (`zoomHotkeysEnabled: false` + `set_zoom(1.0)` on launch, layout sync, and DPI changes) and added live `appliedSpan / window.innerWidth` viewport-scale & `scrollWidth` self-healing with automatic scroll-offset reset so WebView2 zoom or Windows text-scaling mismatches can never trap the trailing clock off-screen.
- **What's New in `v0.32.6`**: Added automatic Dock span expansion (`dockModuleSpan`) for enabled built-in Dock modules (inline system tray strip, inline/floating Dock Clock, live Dock dashboard widgets, Drop Shelf, and removable drives): `compute_dock_bounds` now reserves enabled module span on top of the configured `dockWidth` app-strip budget (clamped safely inside display work area `-16 DIP`) so turning on tray + clock never clips under the default `56%` width, while resting HWNDs still hug the visible pill tightly and shrink back automatically when modules are turned off.
- **What's New in `v0.32.5`**: Fixed right-side inline Dock Clock clipping introduced with tight resting HWND bounds: eliminated `0.01ms` CSS layout-transition under-measurement under `prefers-reduced-motion: reduce` (Windows Animation Effects OFF), removed the `<= 760px` `gap: 2px` override that shrunk pre-tray spans, upgraded `measureRestingDockSpan()` and `dock-motion.js` to subpixel-accurate flex geometry with `+12 DIP` multiples-of-8 DPI-safe headroom and resting bounding-rect cross-checks, and added self-healing tight-span re-sync on resize, font load, clock font-size changes, launcher collapse, and axis switches.
- **What's New in `v0.32.4`**: Fixed a Windows 11 system tray wake bug where clicking Dock inline tray icons (such as `Everything` or `ToDesk` / remote desktop tools while the native taskbar is hidden) could expose Windows 11's native `5×3` `TopLevelWindowForOverflowXamlIsland` flyout in the upper-right and leave it stuck or frozen in a ~45% semi-transparent ghost state — added silent single-instance wake before touching native overflow for known non-elevated tray apps, hidden-container UIA `InvokePattern` wake first, an RAII `FullHideSuspendGuard` pausing the 350ms `enforce_full_hide` monitor mid-wake, unconditional 4-step focus-safe overflow dismissal before re-hiding `Shell_TrayWnd`, and an unfocused orphan-overflow sweeper.
- **What's New in `v0.32.3`**: Tightened the idle native Win32 Dock `HWND` bounds to hug the visible glass pill (shrinking screenshot-tool window detection boxes in WeChat / QQ / PixPin / Snipaste by **82%–88%** across width and height via resting icon-span measurement, dynamic `--dock-side-pad`, and demand-driven thickness without reserving permanent `540px` transparent headroom); moved hover live window previews into a dedicated ultra-light standalone overlay (`preview.html`) that stays `SW_HIDE` when idle and pops up smoothly on hover with **zero main-Dock resize and zero DWM flicker**.
- **What's New in `v0.32.2`**: Rebuilt the native Windows icon extractor onto a dedicated STA worker pool with a 5-stage pipeline (direct Steam/Epic/GOG `.url` `IconFile`/`IconIndex` parsing, `.lnk` `GetIconLocation` + target `.exe` fallback for PWAs/launchers, multi-flag UWP/Store `AppsFolder` extraction without `SIIGBF_ICONONLY` blind spots, `PrivateExtractIconsW`/`ExtractIconExW`/`SHGetFileInfoW` fallbacks, PARGB un-premultiplication, and 24-bit `HICON` mask transparency); wired live native icon hydration into the Desktop Shortcut Import dialog and Settings group mini-grids, eliminated permanent negative `null` caching, and replaced identical `generic.png` placeholders with distinct 12-palette macOS-style monogram squircles.
- **What's New in `v0.32.1`**: Eliminated the 1-frame Dock blink and asymmetric warp when dismissing the panel Launcher by clicking outside via single atomic Win32 collapse, transparent-surface resize choreography, and centered symmetric glide toward `#appsButton`; upgraded file/folder reveal (`reveal_target`) to detect third-party default file managers (**Arke** with live `--api` exact-folder + item selection, **Files**, **OneCommander**, **Directory Opus**, etc.) without flashing native File Explorer or opening the wrong folder, switched default Explorer reveals to Win32 `SHOpenFolderAndSelectItems`, and fixed `CommandExt::raw_arg` quoting (`/select,"<path>"`) for paths with spaces.
- **What's New in `v0.32.0`**: macOS Launchpad-style bidirectional zoom-back close animation anchored to the Dock Launcher icon with atomic post-animation window collapse; Dock Clock Tile 2.0 with single-line `HH:mm:ss` live seconds auto-width + 7 offline display fonts (`system`, `mono`, `condensed`, `rounded`, `serif`, `neon-led`, `hand`) + custom locally installed Windows font family & right-click font submenu; pure Win32 CoreAudio `IPolicyConfig` audio output device switcher (Control Center & Launcher `audio`) + Launcher 3.0 `Ctrl+Shift+Enter` elevated `runas` launch, `Ctrl+Enter` reveal folder, and offline JSON formatter/minifier (`json`/`jsonmin`) & Regex tester (`re /pat/flags text`); optional WASAPI-reactive 2.5px Dock bottom Music Aurora ribbon (0% Game-Mode CPU) & 1-click Presentation / Recording Shield hiding badges, notes, lyrics, clipboard, drop shelf & Dynamic Island popups; ultra-light standalone `topbar.html` for secondary monitors (45–60% less WebView2 RAM) and One-Click Workspace Scenes engine launching & snapping 1–4 apps in one click.

### Windows 10 Compatibility

- **Supported OS**: **Windows 10 (1809+ x64, e.g. 20H2 / 21H2 / 22H2)** and **Windows 11 x64**.
- **WebView2 Runtime**: Use the **Installer (`.exe`)** on Windows 10 so the embedded bootstrapper installs WebView2 Runtime automatically if missing (the Portable `.zip` requires Microsoft Edge / WebView2 Runtime already installed).
- **Graceful Fallback**: Native Mica / Acrylic window materials and DWM rounded corners on the Settings window are Windows 11-only; on Windows 10 the Settings window cleanly falls back to a solid dark/light surface while all Dock features (glass/liquid glass, auto-hide, smart dodge, live window previews, unread badges, taskbar sync, and launcher) remain available. Primary hardware QA has been run on Windows 11; please open an Issue if you hit any Windows 10-specific quirk.

> **Windows SmartScreen note**: Because this build is not yet code-signed with a commercial certificate, Windows may show a SmartScreen warning on first launch. Verify the SHA-256 hash, then choose **More info → Run anyway**.

---

## Building from Source

Requires Rust stable (`x86_64-pc-windows-msvc` on Windows) and Node.js 22+:

```powershell
# Run Rust unit tests (80 tests)
cd src-tauri
cargo test --lib

# Build the Windows x64 NSIS installer
cd ..
npx --yes @tauri-apps/cli@2 build --bundles nsis

# Run Node & Electron regression tests
npm ci
npm test
```

---

## Support the Author

Lume Dock is source-available and completely free for personal, noncommercial use. If it makes your Windows desktop calmer and faster, feel free to buy the author a coffee (also accessible via **Settings → Support Author** inside the app):

<div align="center">
<table>
  <tr>
    <td align="center">
      <img src="./renderer/assets/sponsor-wechat.png" width="180" alt="WeChat Pay QR" /><br />
      <strong>WeChat Pay</strong>
    </td>
    <td align="center">
      <img src="./renderer/assets/sponsor-alipay.png" width="180" alt="Alipay QR" /><br />
      <strong>Alipay</strong>
    </td>
  </tr>
</table>
</div>

---

## License

Released under the **[PolyForm Noncommercial License 1.0.0](./LICENSE)** (`PolyForm-Noncommercial-1.0.0`). All built-in Dock icons are original vector-rendered assets covered by the same license.

- **Permitted (Free)**: Personal everyday use (at home or on your personal work PC), learning, hobby modification, and noncommercial redistribution with the `Required Notice` and license terms preserved.
- **Not Permitted Without Commercial License**: Any commercial use, including reselling, rebranding/repackaging for profit, paid redistribution, stripping copyright notices, or bundling/integrating into commercial software.
- **Commercial Licensing**: Please open a GitHub Issue to contact the author for commercial inquiries.
- *Note: This license applies to all source code and releases published from the date of the license update onward.*
