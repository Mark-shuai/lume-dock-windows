const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

function entry(name, directory = false) {
  return { name, isFile: () => !directory, isSymbolicLink: () => false };
}

function harness({ spawnError = false, readDesktop, selection, pickerError, confirmation = true, argv = [], ownsInstance = true, importService, catalogService, identityService, appIconReader, displays: initialDisplays } = {}) {
  const handlers = {};
  const calls = [];
  const events = {};
  const intervals = new Set();
  const screenEvents = new EventEmitter();
  let tick;
  let cursor = { x: -1, y: -1 };
  let now = 0;
  let window;
  let fullscreenState;
  let occlusionState;
  let dodgeStates = [];
  let fullscreenPaused = [];
  let windowManagerPaused = [];
  const windowActions = [];
  const mockWindows = [{ hwnd: '501', pid: 88, title: 'Editor', exe: 'C:\\Apps\\Editor.exe', exeKey: 'c:\\apps\\editor.exe', appName: 'Editor', minimized: false, active: true, topmostExternal: true }];
  let trayOptions;
  let shortcutAction;
  let idleState = 'active';
  const powerMonitor = new EventEmitter();
  powerMonitor.getSystemIdleState = () => idleState;
  const processRequests = [];
  const processService = { get: async (...args) => { processRequests.push(args); return { targets: args[0] }; }, invalidate: () => calls.push(['invalidate']), clear() {} };
  const area = { x: 100, y: 50, width: 1920, height: 1040 };
  let activeDisplays = initialDisplays || [{ id: 1, label: 'Primary', scaleFactor: 1.25, workArea: area, bounds: { ...area, height: 1080 } }];
  class Window {
    constructor(bounds) { this.bounds = bounds; this.visible = true; this.visibilityChanges = []; this.boundsWrites = 0; this.windowEvents = new EventEmitter(); this.webContents = { isLoading: () => false, send: (...args) => calls.push(['send', ...args]) }; window = this; }
    setAlwaysOnTop() {}
    setIgnoreMouseEvents() {}
    loadFile() {}
    on(name, fn) { this.windowEvents.on(name, fn); }
    once(name, fn) { this.windowEvents.once(name, fn); }
    isDestroyed() { return this.destroyed === true; }
    destroy() { this.destroyed = true; this.visible = false; }
    getBounds() { return this.bounds; }
    setBounds(bounds) { this.bounds = bounds; this.boundsWrites++; }
    isVisible() { return this.visible; }
    showInactive() { this.visible = true; this.visibilityChanges.push(true); }
    hide() { this.visible = false; this.visibilityChanges.push(false); }
    focus() {}
  }
  const electron = {
    app: {
      requestSingleInstanceLock: () => ownsInstance, isPackaged: true,
      whenReady: () => ({ then: (fn) => fn() }), on: (name, fn) => { events[name] = fn; }, quit: () => calls.push(['quit']),
      exit: code => calls.push(['exit',code]),
      getPath: (key) => `C:\\Users\\Demo\\${key}`,
      getAppPath: () => 'C:\\Apps\\Lume Dock',
      getAppMetrics: () => [{ pid: 999, type: 'Browser', cpu: { percentCPUUsage: 0.2 }, memory: { workingSetSize: 32000, privateBytes: 21000 } }],
      setLoginItemSettings() {}, getLoginItemSettings: () => ({ openAtLogin: true }),
    },
    BrowserWindow: Window,
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; } },
    screen: {
      getPrimaryDisplay: () => activeDisplays[0],
      getAllDisplays: () => activeDisplays,
      getCursorScreenPoint: () => cursor,
      on: (name, fn) => screenEvents.on(name, fn),
      removeListener: (name, fn) => screenEvents.removeListener(name, fn),
    },
    shell: {
      openExternal: async (target) => { calls.push(['external', target]); },
      openPath: async (target) => { calls.push(['path', target]); return ''; },
      showItemInFolder: (target) => { calls.push(['reveal', target]); },
      trashItem: async (target) => { calls.push(['trash', target]); },
      readShortcutLink: (target) => {
        if (target.endsWith('Bad.lnk')) return { target: 'C:\\Tools\\script.bat', args: '' };
        return { target: 'C:\\Apps\\Editor.exe', args: '--open "Work Dir"', cwd: 'C:\\Apps' };
      },
    },
    Menu: {
      buildFromTemplate: (template) => {
        const menu = {
          template,
          closed: false,
          closePopup: () => { menu.closed = true; },
          popup: (opts) => { calls.push(['menu-popup', template, opts, menu]); },
        };
        return menu;
      },
    },
    dialog: { showMessageBox: async (_win, options) => { calls.push(['message', options]); return { response: confirmation ? 1 : 0 }; }, showOpenDialog: async (_win, options) => {
      calls.push(['dialog', options]);
      if (pickerError) throw new Error('picker unavailable');
      return selection || { canceled: true, filePaths: [] };
    }, showSaveDialog: async (_win, options) => {
      calls.push(['save-dialog', options]);
      return selection?.savePath ? { canceled: false, filePath: selection.savePath } : { canceled: true };
    } },
    globalShortcut: {
      register: (_accelerator, fn) => { shortcutAction = fn; return true; },
      unregisterAll: () => { shortcutAction = null; },
    },
    powerMonitor,
  };
  const context = {
    __dirname: path.resolve(__dirname, '..'), process: { argv, execPath: 'C:\\Apps\\Lume Dock.exe', platform: 'win32', env: { PUBLIC: 'C:\\Users\\Public' } },
    setInterval: (fn) => { tick = fn; intervals.add(fn); return fn; }, clearInterval: fn => intervals.delete(fn),
    Date: { now: () => now },
    require: (name) => {
      if (name === 'electron') return electron;
      if (name === './icon-service' || name === './windows-icons') return require(path.join('..',name));
      if (name === './auto-hide') return require('../auto-hide');
      if (name === './helper-processes') return { track: child => child, count: () => 0, stop: () => { calls.push(['helpers-stop']); return Promise.resolve([]); } };
      if (name === './windows-apps' && catalogService) return { createAppCatalog: () => catalogService };
      if (name === './app-icon-reader' && appIconReader) return { createAppIconReader: () => appIconReader };
      if (name === './app-identities' && identityService) return { createIdentityResolver: () => identityService };
      if (name === path.resolve(__dirname, '../fullscreen-monitor')) return {
        createFullscreenPolicy: require('../fullscreen-monitor').createFullscreenPolicy,
        createFullscreenMonitor: ({ onState, onOcclusion }) => {
          fullscreenState = onState;
          occlusionState = onOcclusion;
          return {
            setEnabled: value => { if (!value) onState(false); },
            setDodgeEnabled: value => { dodgeStates.push(value); if (!value) onOcclusion?.(false); },
            setPaused: value => fullscreenPaused.push(value),
            probeNow() {},
            dispose() {},
          };
        },
      };
      if (name === path.resolve(__dirname, '../windows-windows')) return {
        ...require('../windows-windows'),
        createWindowManager: () => ({
          list: async () => ({ windows: mockWindows, supported: true }),
          activate: async (hwnd) => { windowActions.push(['activate', hwnd]); return { ok: true, action: 'activated' }; },
          minimize: async (hwnd) => { windowActions.push(['minimize', hwnd]); return { ok: true, action: 'minimized' }; },
          close: async (hwnd) => { windowActions.push(['close', hwnd]); return { ok: true, action: 'closed' }; },
          setPaused: value => windowManagerPaused.push(value),
          dispose() {},
        }),
      };
      if (name === path.resolve(__dirname, '../power-state')) return require('../power-state');
      if (name === path.resolve(__dirname, '../dock-drop')) return require('../dock-drop');
      if (name === path.resolve(__dirname, '../dock-context-menu')) return require('../dock-context-menu');
      if (name === path.resolve(__dirname, '../diagnostics')) return require('../diagnostics');
      if (name === path.resolve(__dirname, '../system-info')) return { getBattery: async () => { calls.push(['battery']); return { level: 80, charging: false }; } };
      if (name === path.resolve(__dirname, '../windows-processes')) return { createProcessService: () => processService };
      if (name === path.resolve(__dirname, '../tray')) return { createTrayController: options => { trayOptions = options; return { refresh() {}, destroy() {} }; } };
      if (name === path.resolve(__dirname, '../windows-integration') && importService) return { cliImport: require('../windows-integration').cliImport, createIntegration: () => importService };
      if (name === 'fs') return {
        existsSync: (file) => !String(file).includes('Missing'),
        promises: {
          readdir: readDesktop || (async (directory) => directory.includes('Public') ? [] : [entry('Editor.lnk'), entry('readme.txt')]),
          readFile: async (file) => file.endsWith('shutdown-last.json') ? JSON.stringify({ at: '2026-12-12T10:00:00.000Z', helperPids: [987654321] }) : '{}',
          writeFile: async (file, content) => { calls.push(['writeFile', file, content]); },
        },
      };
      if (name === 'child_process') return { execFile: (target, args, options, callback) => { calls.push(['execFile', target, args]); callback?.(null); }, spawn: (target, args) => {
        calls.push(['spawn', target]);
        calls.push(['args', args]);
        const child = new EventEmitter();
        child.unref = () => {};
        queueMicrotask(() => child.emit(spawnError ? 'error' : 'spawn', new Error('command missing')));
        return child;
      } };
      return require(name);
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../main.js'), 'utf8'), context);
  return {
    invoke: (name, ...args) => handlers[name](null, ...args), calls, window, events, processRequests,
    fullscreen: value => fullscreenState(value), occlusion: value => occlusionState?.(value), dodgeStates, windowActions, windowManagerPaused, reveal: () => trayOptions.onShow(),
    triggerShortcut: () => shortcutAction?.(),
    powerMonitor, fullscreenPaused, setIdleState: value => { idleState = value; },
    setDisplays: next => { activeDisplays = next; },
    emitScreen: event => screenEvents.emit(event),
    screenListeners: () => ['display-metrics-changed', 'display-added', 'display-removed'].reduce((sum, name) => sum + screenEvents.listenerCount(name), 0),
    activeTimers: () => intervals.size,
    tick: (point, time) => { cursor = point; now = time; tick(); },
  };
}

test('application list resolves both catalog and local shortcut identities and forwards explicit refresh', async () => {
  const targets = [], refreshes = [];
  let disposed = 0;
  const h = harness({ catalogService: {
    list: async options => { refreshes.push(options.refresh); return { items: [{ name: 'App', target: 'apps-folder:Vendor.App' }], ...(options.refresh ? {} : { invalidated: true }) }; },
    dispose: () => { disposed++; },
  },
    identityService: { get: async (input, refresh) => { targets.push(...input); refreshes.push(['id', refresh]); return [{ source: input[0], identity: ['app:vendor.app'] }]; } } });
  const result = await h.invoke('list-apps', { refresh: true, targets: ['C:/Desktop/App.lnk'] });
  assert.deepEqual([...targets], ['apps-folder:Vendor.App', 'C:/Desktop/App.lnk']);
  assert.deepEqual(refreshes, [true, ['id', true]]);
  assert.equal(result.identities[0].source, 'apps-folder:Vendor.App');
  // An invalidated catalog rescan also refreshes shortcut identities without explicit UI refresh.
  await h.invoke('list-apps', { refresh: false });
  assert.deepEqual(refreshes.slice(-2), [false, ['id', true]]);
  h.events['before-quit']({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disposed, 1, 'quit disposes Start menu catalog watchers');
});

test('quit is idempotent, destroys the Dock, cancels polling and waits for helper shutdown', async () => {
  const h = harness();
  await h.invoke('dock:set-auto-hide',true);
  assert.equal(h.activeTimers(),1);
  let prevented=0;
  h.events['before-quit']({preventDefault:()=>prevented++});
  h.events['before-quit']({preventDefault:()=>prevented++});
  assert.equal(prevented,2);assert.equal(h.window.isDestroyed(),true);assert.equal(h.activeTimers(),0);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.calls.filter(call=>call[0]==='helpers-stop').length,1);
  assert.equal(h.calls.filter(call=>call[0]==='exit').length,1);
  await h.invoke('dock:set-auto-hide',true);assert.equal(h.activeTimers(),0);
  const result=await h.invoke('open-target','C:/Apps/App.exe');assert.equal(result.ok,false);
});

test('quit command reaches the owner and a cold quit request creates no window', () => {
  const h=harness();h.events['second-instance'](null,['Lume Dock.exe','--quit']);
  assert.deepEqual(h.calls.at(-1),['quit']);
  const cold=harness({argv:['Lume Dock.exe','--quit']});
  assert.equal(cold.window,undefined);assert.deepEqual(cold.calls,[['quit']]);
});

test('Windows paths stay file paths; URLs and system protocols use the shell', async () => {
  const h = harness();
  for (const target of ['C:\\Tools\\Editor.exe', 'D:/Work/项目']) {
    assert.equal((await h.invoke('open-target', target)).ok, true);
    assert.deepEqual(h.calls.at(-1), ['path', target]);
  }
  for (const target of ['https://example.com', 'ms-calendar:', 'file:///C:/Work']) {
    assert.equal((await h.invoke('open-target', target)).ok, true);
    assert.deepEqual(h.calls.at(-1), ['external', target]);
  }
});

test('recycle bin opens through Explorer and empty action requires confirmation', async () => {
  const h = harness();
  assert.equal((await h.invoke('recycle-bin:open')).ok, true);
  assert.deepEqual(h.calls.at(-2), ['spawn', 'C:\\Windows\\explorer.exe']);
  assert.deepEqual(Array.from(h.calls.at(-1)[1]), ['shell:RecycleBinFolder']);
  const empty = await h.invoke('recycle-bin:empty');
  assert.equal(empty.ok, true);
  assert.equal(h.calls.at(-1)[0], 'execFile');
  const canceled = await harness({ confirmation: false }).invoke('recycle-bin:empty');
  assert.equal(canceled.ok, false);
  assert.equal(canceled.canceled, true);
});

test('PATH commands resolve on spawn and report missing executable errors', async () => {
  const h = harness();
  assert.equal((await h.invoke('open-target', 'wt.exe')).ok, true);
  assert.deepEqual(h.calls.at(-2), ['spawn', 'wt.exe']);
  const failed = await harness({ spawnError: true }).invoke('open-target', 'wt.exe');
  assert.equal(failed.ok, false);
  assert.equal(failed.message, 'command missing');
  assert.equal((await h.invoke('open-target', {})).ok, false);
});

test('packaged applications launch through Explorer with one literal argument', async () => {
  const h = harness();
  const id = 'Microsoft.Calculator_123!App';
  assert.equal((await h.invoke('open-target', `apps-folder:${id}`)).ok, true);
  assert.deepEqual(h.calls[0], ['spawn', 'C:\\Windows\\explorer.exe']);
  assert.deepEqual(Array.from(h.calls[1][1]), [`shell:AppsFolder\\${id}`]);
  assert.equal((await h.invoke('open-target', 'apps-folder:bad\nvalue')).ok, false);
  assert.equal((await h.invoke('open-target', 'apps-folder:')).ok, false);
});

test('desktop scanning returns the items envelope consumed by the renderer', async () => {
  const result = await harness().invoke('scan-desktop');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].name, 'Editor');
  assert.match(result.items[0].target, /Editor\.lnk$/);
});

test('scanner reads user and public desktops without a 30-entry limit and excludes folders', async () => {
  const roots = [];
  const result = await harness({ readDesktop: async (directory) => {
    roots.push(directory);
    return directory.includes('Public') ? [entry('Shared.url')] : [
      ...Array.from({ length: 45 }, (_, i) => entry(`App-${i}.lnk`)),
      entry('fake.exe', true), entry('notes.txt'),
    ];
  } }).invoke('scan-desktop');
  assert.equal(roots.length, 2);
  assert.equal(result.items.length, 46);
  assert.ok(result.items.some((item) => item.name === 'Shared'));
});

test('inaccessible desktop does not discard results from the other desktop', async () => {
  const result = await harness({ readDesktop: async (directory) => {
    if (directory.includes('Public')) throw Object.assign(new Error('Access denied'), { code: 'EACCES' });
    return [entry('Editor.lnk')];
  } }).invoke('scan-desktop');
  assert.equal(result.items.length, 1);
  assert.equal(result.warnings.length, 1);
  assert.equal(result.error, undefined);
  const failed = await harness({ readDesktop: async () => { throw new Error('Unavailable'); } }).invoke('scan-desktop');
  assert.equal(failed.items.length, 0);
  assert.ok(failed.error);
});

test('native picker returns a useful name, supports folders, and handles cancellation/errors', async () => {
  const h = harness({ selection: { canceled: false, filePaths: ['C:\\Tools\\编辑器.lnk'] } });
  const file = await h.invoke('pick-target', 'file');
  assert.equal(file.target, 'C:\\Tools\\编辑器.lnk');
  assert.equal(file.name, '编辑器');
  assert.equal(h.calls.at(-1)[1].properties[0], 'openFile');
  const folder = await harness({ selection: { canceled: false, filePaths: ['D:\\Work\\项目.v2'] } }).invoke('pick-target', 'folder');
  assert.equal(folder.name, '项目.v2');
  assert.equal((await harness().invoke('pick-target', 'file')).canceled, true);
  assert.ok((await harness({ pickerError: true }).invoke('pick-target', 'file')).error);
  assert.ok((await h.invoke('pick-target', 'invalid')).error);
});

test('bounds respect work-area origin and auto-hide reveals at the taskbar edge', async () => {
  const h = harness();
  const bounds = h.window.getBounds();
  assert.equal(bounds.y + bounds.height, 1082);
  await h.invoke('dock:set-auto-hide', true);
  h.tick({ x: -1, y: -1 }, 0);
  h.tick({ x: -1, y: -1 }, 900);
  assert.equal(h.window.visible, false);
  h.tick({ x: bounds.x + 20, y: 1089 }, 1000);
  assert.equal(h.window.visible, true);
  await h.invoke('dock:set-height', 600);
  h.tick({ x: -1, y: -1 }, 1200);
  h.tick({ x: -1, y: -1 }, 2200);
  assert.equal(h.window.visible, true);
});

test('auto-hide polls only while enabled with a collapsed Dock and never stacks timers', async () => {
  const h = harness();
  assert.equal(h.activeTimers(), 0);
  await h.invoke('dock:set-auto-hide', true);
  await h.invoke('dock:set-auto-hide', true);
  assert.equal(h.activeTimers(), 1);
  await h.invoke('dock:set-height', 740);
  assert.equal(h.activeTimers(), 0);
  await h.invoke('dock:set-height', 188);
  assert.equal(h.activeTimers(), 1);
  await h.invoke('dock:set-auto-hide', false);
  assert.equal(h.activeTimers(), 0);
});


test('right-click cold launch and second instance deliver literal shortcut paths to the existing process', async () => {
  const imported = [];
  const service = { prepare: async file => imported.push(file) };
  const first = 'C:\\Users\\Demo\\desktop\\中文 & App.lnk';
  const second = 'C:\\Users\\Public\\Desktop\\New App.url';
  const h = harness({ argv: ['Lume Dock.exe', '--dock-import', first], importService: service });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(imported, [first]);
  h.events['second-instance'](null, ['Lume Dock.exe', '--dock-import', second]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(imported, [first, second]);
  const extra = harness({ ownsInstance: false });
  assert.equal(extra.window, undefined);
  assert.deepEqual(extra.calls, [['quit']]);
});

test('layout clamps values, keeps expansion height and restores the selected icon height', async () => {
  const h = harness();
  await h.invoke('dock:set-layout', { iconSize: 40, dockWidth: 40 });
  assert.equal(h.window.bounds.height, 147); assert.equal(h.window.bounds.width, 960);
  await h.invoke('dock:set-layout', { iconSize: 72, dockWidth: 80 });
  assert.equal(h.window.bounds.height, 202); assert.equal(h.window.bounds.width, 1728);
  await h.invoke('dock:set-layout', { iconSize: 40, dockWidth: 40 });
  assert.equal(h.window.bounds.height, 147); assert.equal(h.window.bounds.width, 960);
  await h.invoke('dock:set-height', 740);
  await h.invoke('dock:set-layout', { iconSize: 1000, dockWidth: 1000 });
  assert.equal(h.window.bounds.height, 740); assert.equal(h.window.bounds.width, 1904);
  await h.invoke('dock:set-height', 188); assert.equal(h.window.bounds.height, 297);
  const value = await h.invoke('dock:set-layout', { iconSize: 'bad', dockWidth: -1 });
  assert.equal(value.iconSize, 128); assert.equal(value.dockWidth, 30); assert.equal(value.bottomGap, 8);
  assert.equal(h.window.bounds.y + h.window.bounds.height, 1082);
  const zeroGap = await h.invoke('dock:set-layout', { bottomGap: 0 });
  assert.equal(zeroGap.bottomGap, 0);
  assert.equal(h.window.bounds.y + h.window.bounds.height, 1090);
  const maxGap = await h.invoke('dock:set-layout', { bottomGap: 99 });
  assert.equal(maxGap.bottomGap, 80);
  assert.equal(h.window.bounds.y + h.window.bounds.height, 1010);
  const aligned = await h.invoke('dock:set-layout', { position: 'bottom', bottomGap: 8, iconSize: 64, dockWidth: 56, align: 'start', offsetX: 30, offsetY: -20, zOrder: 'normal' });
  assert.equal(aligned.align, 'start');
  assert.equal(aligned.offsetX, 30);
  assert.equal(aligned.offsetY, -20);
  assert.equal(aligned.zOrder, 'normal');
  assert.equal(h.window.bounds.x, 100 + 8 + 30);
  const left = await h.invoke('dock:set-layout', { position: 'left', bottomGap: 8, iconSize: 64, dockWidth: 56, align: 'center', offsetX: 0, offsetY: 0, zOrder: 'topmost' });
  assert.equal(left.position, 'left');
  assert.equal(h.window.bounds.x, 108);
  assert.equal(h.window.bounds.width, 188);
  assert.ok(h.window.bounds.height > 600);
  const right = await h.invoke('dock:set-layout', { position: 'right' });
  assert.equal(right.position, 'right');
  assert.equal(h.window.bounds.x + h.window.bounds.width, 100 + 1920 - 8);
});
test('fullscreen hiding takes precedence over edge reveal; explicit show lasts until fullscreen ends', async () => {
  const h = harness();
  await h.invoke('dock:set-fullscreen-hide', true); await h.invoke('dock:set-auto-hide', true);
  h.fullscreen(true); assert.equal(h.window.visible, false);
  h.tick({ x: 900, y: 1089 }, 1000); assert.equal(h.window.visible, false);
  await h.invoke('dock:set-auto-hide', false); assert.equal(h.window.visible, false);
  h.reveal(); assert.equal(h.window.visible, true);
  h.fullscreen(true); assert.equal(h.window.visible, true);
  h.fullscreen(false); h.fullscreen(true); assert.equal(h.window.visible, false);
  await h.invoke('dock:set-fullscreen-hide', false); assert.equal(h.window.visible, true);
});
test('running IPC pauses hidden and expanded windows and invalidates after launch', async () => {
  const h = harness(), targets = ['C:/Tools/App.exe'];
  await h.invoke('dock:running-targets', targets, true); assert.deepEqual(h.processRequests[0], [targets, true]);
  await h.invoke('open-target', targets[0]); assert.equal(h.calls.at(-1)[0], 'invalidate');
  h.window.hide(); await h.invoke('dock:running-targets', targets); assert.equal(h.processRequests.length, 1);
  h.window.showInactive(); await h.invoke('dock:set-height', 740);
  await h.invoke('dock:running-targets', targets); assert.equal(h.processRequests.length, 1);
  await h.invoke('dock:set-height', 188); await h.invoke('dock:running-targets', targets); assert.equal(h.processRequests.length, 2);
});

test('programmatic fullscreen hide and explicit reveal publish native visibility', () => {
  const h = harness();
  h.invoke('dock:set-fullscreen-hide', true);
  h.fullscreen(true);
  assert.equal(h.window.isVisible(), false);
  assert.ok(h.calls.some(call => call[0] === 'send' && call[1] === 'dock:visibility' && call[2] === false));
  h.reveal();
  assert.equal(h.window.isVisible(), true);
  assert.ok(h.calls.some(call => call[0] === 'send' && call[1] === 'dock:visibility' && call[2] === true));
});

test('AppsFolder artwork loads on demand, shares bounded cache and never scans the catalog', async () => {
  const artwork = 'data:image/png;base64,AAAA';
  let reads = 0, disposed = 0;
  const h = harness({
    catalogService: { list: async () => { throw new Error('icon loading must not scan the catalog'); } },
    appIconReader: { get: async target => { reads++; return target === 'apps-folder:Vendor.App' ? artwork : null; }, dispose: () => disposed++ },
  });
  assert.equal(await h.invoke('get-icon','apps-folder:Vendor.App'), artwork);
  assert.equal(await h.invoke('get-icon','apps-folder:Vendor.App'), artwork);
  assert.equal(reads, 1, 'shared icon service caches the recovered icon');
  assert.equal(await h.invoke('get-icon','apps-folder:Vendor.Missing'), null);
  assert.equal(reads, 2);
  h.events['before-quit']({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(disposed, 1);
  assert.equal(await h.invoke('get-icon', 'apps-folder:After.Quit'), null);
  assert.equal(reads, 2, 'quit cannot restart the reader');
});


test('fast bottom approach crosses window gap and taskbar without hiding or showing twice', async () => {
  for (const iconSize of [40,64,72]) {
    const h = harness();
    await h.invoke('dock:set-layout',{iconSize,dockWidth:56});
    await h.invoke('dock:set-auto-hide',true);
    const bounds=h.window.getBounds(), x=bounds.x+bounds.width/2;
    h.tick({x:-1,y:-1},0);h.tick({x:-1,y:-1},900);
    assert.equal(h.window.visible,false);
    h.window.visibilityChanges.length=0;
    const messages=h.calls.filter(call=>call[0]==='send'&&call[1]==='dock:visibility').length;
    h.tick({x,y:1089},1000); // work-area bottom activates immediately
    h.tick({x,y:1084},1150); // gap under the native window, outside old 4px trigger
    h.tick({x,y:1084},2050);
    assert.equal(h.window.visible,true,'bottom gap remains interactive');
    h.tick({x,y:1110},2200); // inside the Windows taskbar band
    h.tick({x,y:1110},3100);
    assert.equal(h.window.visible,true,'taskbar transit must not count as leaving');
    h.tick({x:bounds.x-8,y:bounds.y+60},3250);
    h.tick({x:bounds.x-8,y:bounds.y+60},4150);
    assert.equal(h.window.visible,true,'small side jitter stays in retention range');
    h.tick({x,y:1129},4300); // physical screen bottom
    h.tick({x,y:bounds.y+80},4450); // settles onto the actual Dock
    assert.deepEqual(h.window.visibilityChanges,[true]);
    assert.equal(h.calls.filter(call=>call[0]==='send'&&call[1]==='dock:visibility').length,messages+1,'stationary cursor does not republish show notifications');
    h.tick({x:-1,y:-1},4600);h.tick({x:-1,y:-1},5200);
    assert.equal(h.window.visible,true);
    h.tick({x:-1,y:-1},5350);assert.equal(h.window.visible,false,'leaving still hides normally');
    assert.equal(h.activeTimers(),1);
  }
});

test('fresh edge reveal is protected from a quick overshoot and still yields to fullscreen', async () => {
  const h=harness();await h.invoke('dock:set-auto-hide',true);await h.invoke('dock:set-fullscreen-hide',true);
  const b=h.window.getBounds(), edge={x:b.x+50,y:1129};
  h.tick({x:-1,y:-1},0);h.tick({x:-1,y:-1},900);
  h.tick(edge,1000);h.tick({x:-1,y:-1},1010);h.tick({x:-1,y:-1},1800);
  assert.equal(h.window.visible,true,'minimum visible interval protects a fast overshoot');
  h.fullscreen(true);assert.equal(h.window.visible,false,'fullscreen overrides reveal hold');
  h.tick(edge,1900);assert.equal(h.window.visible,false);
  h.fullscreen(false);assert.equal(h.window.visible,true);
});

test('cursor on a display below the primary does not reveal its Dock', async () => {
  const h=harness();await h.invoke('dock:set-auto-hide',true);
  h.tick({x:-1,y:-1},0);h.tick({x:-1,y:-1},900);
  const b=h.window.getBounds();h.tick({x:b.x+50,y:1300},1000);
  assert.equal(h.window.visible,false);
});

test('lock-screen and suspend uniformly pause polling, fullscreen, running targets, battery and icons until unlock', async () => {
  let readerPaused = [];
  let iconReads = 0;
  const artwork = 'data:image/png;base64,AAAA';
  const h = harness({
    appIconReader: {
      get: async () => { iconReads++; return artwork; },
      setPaused: value => readerPaused.push(value),
      dispose() {},
    },
  });
  await h.invoke('dock:set-auto-hide', true);
  await h.invoke('dock:set-fullscreen-hide', true);
  assert.equal(h.activeTimers(), 1);
  assert.equal(await h.invoke('get-icon', 'apps-folder:Initial.App'), artwork);
  assert.equal(iconReads, 1);

  // Move cursor away just before locking so awaySince would expire across sleep unless reset.
  h.tick({ x: -1, y: -1 }, 100);
  h.setIdleState('locked');
  h.powerMonitor.emit('lock-screen');
  assert.equal(h.activeTimers(), 0, 'auto-hide polling stops on lock');
  assert.deepEqual(h.fullscreenPaused, [true]);
  assert.deepEqual(readerPaused, [true]);
  assert.deepEqual(h.calls.filter(c => c[0] === 'send' && c[1] === 'dock:power-state').map(c => c[2]), [true]);

  // Suspend + wake onto lock screen stays paused.
  h.powerMonitor.emit('suspend');
  h.powerMonitor.emit('resume');
  assert.equal(h.activeTimers(), 0);
  await h.invoke('dock:set-auto-hide', true);
  assert.equal(h.activeTimers(), 0, 'settings changes cannot restart polling while paused');
  assert.deepEqual(Array.from((await h.invoke('dock:running-targets', ['C:\\Tools\\App.exe'])).targets), []);
  assert.equal(h.processRequests.length, 0);
  assert.equal(await h.invoke('system-info:battery'), null);
  assert.equal(h.calls.filter(c => c[0] === 'battery').length, 0);
  assert.equal(await h.invoke('get-icon', 'apps-folder:WhileLocked.App'), null);
  assert.equal(iconReads, 1, 'paused icon request never hits reader');

  // Unlock resumes all background monitors, invalidates running cache and restores icon loading.
  h.setIdleState('active');
  h.powerMonitor.emit('unlock-screen');
  assert.equal(h.activeTimers(), 1);
  assert.deepEqual(h.fullscreenPaused, [true, false]);
  assert.deepEqual(readerPaused, [true, false]);
  assert.deepEqual(h.calls.filter(c => c[0] === 'send' && c[1] === 'dock:power-state').map(c => c[2]), [true, false]);
  // Freshly resumed auto-hide must not immediately hide using a pre-sleep timestamp.
  h.tick({ x: -1, y: -1 }, 999999);
  assert.equal(h.window.visible, true);
  assert.equal(await h.invoke('get-icon', 'apps-folder:WhileLocked.App'), artwork, 'pre-unlock miss was not negatively cached');
  assert.equal(iconReads, 2);
  await h.invoke('dock:running-targets', ['C:\\Tools\\App.exe']);
  assert.equal(h.processRequests.length, 1);
  assert.deepEqual(await h.invoke('system-info:battery'), { level: 80, charging: false });

  // Missed unlock-screen recovers on interactive tray/shortcut activation when host is active.
  h.powerMonitor.emit('lock-screen');
  assert.equal(h.activeTimers(), 0);
  h.setIdleState('locked');
  h.reveal();
  assert.equal(h.activeTimers(), 0, 'still locked host does not recover');
  h.setIdleState('active');
  h.triggerShortcut();
  assert.equal(h.activeTimers(), 1, 'shortcut on unlocked host recovers stale pause');

  // Quit disposes power listeners so late resume events cannot restart timers.
  h.powerMonitor.emit('suspend');
  h.events['before-quit']({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  h.powerMonitor.emit('resume');
  assert.equal(h.activeTimers(), 0);
});

test('open-target-with resolves executables and .lnk shortcuts cleanly and invalidates running cache', async () => {
  const h = harness();
  await h.invoke('dock:running-targets', ['C:\\Tools\\Editor.exe']);
  const res1 = await h.invoke('open-target-with', 'C:\\Tools\\Editor.exe', ['C:\\Users\\Demo\\doc 1.txt', 'D:\\note.md']);
  assert.equal(res1.ok, true);
  assert.equal(res1.count, 2);
  assert.deepEqual(h.calls.at(-3), ['spawn', 'C:\\Tools\\Editor.exe']);
  assert.deepEqual(Array.from(h.calls.at(-2)[1]), ['C:\\Users\\Demo\\doc 1.txt', 'D:\\note.md']);
  assert.deepEqual(h.calls.at(-1), ['invalidate']);

  const res2 = await h.invoke('open-target-with', 'C:\\Users\\Demo\\Desktop\\Editor.lnk', ['D:\\readme.md']);
  assert.equal(res2.ok, true);
  assert.deepEqual(h.calls.at(-3), ['spawn', 'C:\\Apps\\Editor.exe']);
  assert.deepEqual(Array.from(h.calls.at(-2)[1]), ['--open', 'Work Dir', 'D:\\readme.md']);

  assert.equal((await h.invoke('open-target-with', 'C:\\Users\\Demo\\Desktop\\Bad.lnk', ['D:\\readme.md'])).ok, false);
  assert.equal((await h.invoke('open-target-with', 'https://example.com', ['D:\\readme.md'])).ok, false);
  assert.equal((await h.invoke('open-target-with', 'C:\\Tools\\Editor.exe', ['https://example.com'])).ok, false);
});

test('recycle-bin:trash moves normal files to trash while blocking system and root directories', async () => {
  const h = harness();
  const blocked = await h.invoke('recycle-bin:trash', ['C:\\', 'C:\\Windows\\System32\\cmd.exe', 'C:\\Users\\Demo\\desktop']);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.trashed, 0);
  assert.equal(blocked.skipped, 3);
  assert.equal(h.calls.filter(c => c[0] === 'trash').length, 0);

  const mixed = await h.invoke('recycle-bin:trash', ['C:\\Users\\Demo\\desktop\\temp.txt', 'C:\\', 'D:\\old.log']);
  assert.equal(mixed.ok, true);
  assert.equal(mixed.trashed, 2);
  assert.equal(mixed.skipped, 1);
  assert.deepEqual(h.calls.filter(c => c[0] === 'trash'), [
    ['trash', 'C:\\Users\\Demo\\desktop\\temp.txt'],
    ['trash', 'D:\\old.log'],
  ]);
});

test('diagnostics:export writes a sanitized local report and honors save cancellation', async () => {
  const canceled = await harness().invoke('diagnostics:export', { preferences: { theme: 'dark' }, counts: { pinnedItems: 3 } });
  assert.equal(canceled.ok, false);
  assert.equal(canceled.canceled, true);

  const h = harness({ selection: { savePath: 'D:\\Temp\\diag.json' } });
  const res = await h.invoke('diagnostics:export', {
    preferences: { theme: 'dark', glassBlur: 0, lyricsText: 'SHOULD_NOT_LEAK' },
    counts: { pinnedItems: 5, customIcons: 2 },
  });
  assert.equal(res.ok, true);
  assert.ok(res.bytes > 0 && res.bytes < 32 * 1024);
  const written = h.calls.find(c => c[0] === 'writeFile');
  assert.equal(written[1], 'D:\\Temp\\diag.json');
  assert.equal(written[2].includes('SHOULD_NOT_LEAK'), false);
  assert.equal(written[2].includes('987654321'), false, 'raw helper PIDs are not exported');
  const parsed = JSON.parse(written[2]);
  assert.equal(parsed.format, 'lume-dock-diagnostics');
  assert.equal(parsed.displays[0].scaleFactor, 1.25);
  assert.equal(parsed.processes[0].memory.workingSetSize, 32000);
  assert.equal(parsed.counts.pinnedItems, 5);
  assert.deepEqual(parsed.lastShutdown, { at: '2026-12-12T10:00:00.000Z', remainingHelpers: 1 });
});

test('reveal-target opens resolved .lnk target or file folder and rejects missing or URL targets', async () => {
  const h = harness();
  assert.equal((await h.invoke('reveal-target', 'C:\\Users\\Demo\\Desktop\\Editor.lnk')).ok, true);
  assert.deepEqual(h.calls.at(-1), ['reveal', 'C:\\Apps\\Editor.exe']);
  assert.equal((await h.invoke('reveal-target', 'D:\\Work\\doc.txt')).ok, true);
  assert.deepEqual(h.calls.at(-1), ['reveal', 'D:\\Work\\doc.txt']);
  assert.equal((await h.invoke('reveal-target', 'D:\\Missing\\file.txt')).ok, false);
  assert.equal((await h.invoke('reveal-target', 'https://example.com')).ok, false);
});

test('dock:context-menu suspends auto-hide while open, prevents reentry and restores on close or selection', async () => {
  const h = harness();
  await h.invoke('dock:set-auto-hide', true);
  assert.equal(h.activeTimers(), 1);

  const pending = h.invoke('dock:context-menu', { kind: 'item', target: 'C:\\Tools\\Editor.exe', x: 120, y: 80 });
  assert.equal(h.activeTimers(), 0, 'auto-hide pauses while native context menu is open');
  assert.equal((await h.invoke('dock:context-menu', { kind: 'separator' })).action, null, 'reentrant menu request is ignored');

  const [, template] = h.calls.find(c => c[0] === 'menu-popup');
  template.find(entry => entry.label === '取消固定').click();
  assert.equal((await pending).action, 'unpin');
  assert.equal(h.activeTimers(), 1, 'auto-hide resumes after selection');

  // Dismissing without clicking resolves null and restores auto-hide.
  const dismissed = h.invoke('dock:context-menu', { kind: 'recycle-bin', x: 50, y: 50 });
  assert.equal(h.activeTimers(), 0);
  const [, , opts] = h.calls.filter(c => c[0] === 'menu-popup').at(-1);
  opts.callback();
  assert.equal((await dismissed).action, null);
  assert.equal(h.activeTimers(), 1);

  // Quit closes any active popup menu cleanly.
  const openDuringQuit = h.invoke('dock:context-menu', { kind: 'apps', x: 10, y: 10 });
  const [, , , menuRef] = h.calls.filter(c => c[0] === 'menu-popup').at(-1);
  h.events['before-quit']({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(menuRef.closed, true);
  void openDuringQuit;
});

test('multi-monitor display selection supports specific screen, unplug fallback, cursor following and clean listener teardown', async () => {
  const mainScreen = { id: 1, label: 'Primary', scaleFactor: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 0, width: 1920, height: 1040 } };
  const leftScreen = { id: 2, label: 'Left 4K', scaleFactor: 2, bounds: { x: -2560, y: 0, width: 2560, height: 1440 }, workArea: { x: -2560, y: 0, width: 2560, height: 1400 } };
  const h = harness({ displays: [mainScreen, leftScreen] });

  assert.equal(h.activeTimers(), 0, 'primary mode without auto-hide starts zero timers');
  const snap = await h.invoke('dock:get-displays');
  assert.equal(snap.mode, 'primary');
  assert.equal(snap.displays.length, 2);
  assert.equal(snap.displays[1].key, 'id:2');

  // Pin Dock to left negative-x monitor
  await h.invoke('dock:set-display-mode', 'id:2');
  assert.equal(h.activeTimers(), 0, 'specific monitor without auto-hide starts zero timers');
  assert.ok(h.window.bounds.x < 0 && h.window.bounds.x >= -2560, 'Dock moves into negative-x left monitor workArea');
  assert.equal(h.window.bounds.y + h.window.bounds.height, 1400 - 8);

  // Unplugging the selected monitor falls back cleanly to primary and notifies renderer
  h.setDisplays([mainScreen]);
  h.emitScreen('display-removed');
  assert.ok(h.window.bounds.x >= 0 && h.window.bounds.x < 1920, 'unplugged monitor falls back to primary');
  assert.ok(h.calls.some(c => c[0] === 'send' && c[1] === 'displays:changed'));

  // Reconnect left monitor and switch to cursor-follow mode
  h.setDisplays([mainScreen, leftScreen]);
  h.emitScreen('display-added');
  await h.invoke('dock:set-display-mode', 'cursor');
  assert.equal(h.activeTimers(), 1, 'cursor mode uses a single timer');

  // Move cursor to left monitor -> Dock jumps once; stationary cursor does not rewrite bounds
  h.tick({ x: -800, y: 500 }, 1000);
  assert.ok(h.window.bounds.x < 0, 'Dock follows cursor to left monitor');
  const writesAfterMove = h.window.boundsWrites;
  h.tick({ x: -750, y: 500 }, 1250);
  assert.equal(h.window.boundsWrites, writesAfterMove, 'staying on the same monitor avoids redundant setBounds');

  // Expanding launcher pauses cursor switching so the launcher does not jump screens mid-use
  await h.invoke('dock:set-height', 600);
  assert.equal(h.activeTimers(), 0, 'expanded launcher suspends cursor timer');
  assert.ok(h.window.bounds.x < 0, 'launcher remains on the monitor where it opened');
  await h.invoke('dock:set-height', 188);
  assert.equal(h.activeTimers(), 1);

  // Lock screen pauses cursor timer; unlock resumes it
  h.powerMonitor.emit('lock-screen');
  assert.equal(h.activeTimers(), 0);
  h.powerMonitor.emit('unlock-screen');
  assert.equal(h.activeTimers(), 1);

  // Closing the Dock window removes all display topology listeners
  assert.equal(h.screenListeners(), 3);
  h.window.windowEvents.emit('closed');
  assert.equal(h.screenListeners(), 0);
});

test('dock:set-shortcut validates accelerators, disables cleanly and media:control rejects disabled/bad actions', async () => {
  const h = harness();
  assert.equal((await h.invoke('dock:set-shortcut', 'Alt+Q')).ok, true);
  assert.equal((await h.invoke('dock:set-shortcut', '')).disabled, true);
  assert.equal((await h.invoke('dock:set-shortcut', 'Space')).ok, false);
  assert.equal((await h.invoke('media:control', 'play-pause')).ok, false);
  assert.equal((await h.invoke('media:control', 'bad-cmd')).ok, false);
});

test('smart dodge hides on window occlusion, reveals when clear, popover suspends dodge and window actions work', async () => {
  const h = harness();
  await h.invoke('dock:set-dodge-window', true);
  assert.deepEqual(h.dodgeStates, [true]);
  assert.equal(h.activeTimers(), 0, 'not occluded yet, zero pointer timer');
  assert.equal(h.window.isVisible(), true);

  // Window overlaps Dock -> smart dodge activates auto-hide timer and hides once cursor is away
  h.occlusion(true);
  assert.equal(h.activeTimers(), 1);
  h.tick({ x: 150, y: 150 }, 100);
  h.tick({ x: 150, y: 150 }, 900);
  assert.equal(h.window.isVisible(), false, 'Dock dodges overlapping window');

  // Window moves away / minimizes -> occlusion clears and Dock reappears immediately
  h.occlusion(false);
  assert.equal(h.window.isVisible(), true, 'Dock reappears once clear');
  assert.equal(h.activeTimers(), 0);

  // Opening hover popover expands height upward keeping bottom edge anchored and suspends dodge timer
  const before = { ...h.window.bounds };
  h.occlusion(true);
  assert.equal(h.activeTimers(), 1);
  await h.invoke('dock:set-popover-open', true);
  assert.equal(h.activeTimers(), 0, 'popover suspends dodge timer');
  assert.ok(h.window.bounds.height > before.height);
  assert.equal(h.window.bounds.y + h.window.bounds.height, before.y + before.height);
  await h.invoke('dock:set-popover-open', false);
  assert.equal(h.window.bounds.height, before.height);

  // Window list & actions IPC + power pause
  const listed = await h.invoke('dock:list-windows');
  assert.equal(listed.windows.length, 1);
  assert.equal((await h.invoke('dock:window-action', { action: 'activate', hwnd: '501' })).ok, true);
  assert.equal((await h.invoke('dock:window-action', { action: 'minimize', hwnd: '501' })).ok, true);
  assert.equal((await h.invoke('dock:window-action', { action: 'close-all', hwnds: ['501', '502'] })).closed, 2);
  assert.deepEqual(h.windowActions, [['activate', '501'], ['minimize', '501'], ['close', '501'], ['close', '502']]);

  h.powerMonitor.emit('lock-screen');
  assert.equal(h.windowManagerPaused.at(-1), true);
  h.powerMonitor.emit('unlock-screen');
  assert.equal(h.windowManagerPaused.at(-1), false);
});
