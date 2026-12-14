const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createAppCatalog } = require('../windows-apps');

const file = (name) => ({ name, isDirectory: () => false, isFile: () => true });
const directory = (name) => ({ name, isDirectory: () => true, isFile: () => false });
function fixture({ run, readdir } = {}) {
  const calls = [];
  const options = {
    platform: 'win32', env: { APPDATA: 'C:\\User', ProgramData: 'C:\\Common', SystemRoot: 'C:\\Windows' },
    io: { readFile: (...args) => fs.readFile(...args), readdir: readdir || (async (root) => {
      if (root.endsWith('Tools')) return [file('Editor.lnk')];
      return root.includes('Common') ? [file('EDITOR.lnk'), file('Help.url')] : [directory('Tools')];
    }) },
    run: async (...args) => {
      calls.push(args);
      if (run) return run(...args);
      return { stdout: '\uFEFF' + JSON.stringify([
        { name: 'Editor', appId: 'Vendor.Editor', icon: null },
        { name: '计算器', appId: 'Microsoft.WindowsCalculator_123!App', icon: 'data:image/png;base64,AAAA' },
      ]) };
    },
  };
  return { options, calls };
}

test('collects nested Start menu shortcuts and registered apps without hiding same-name programs before identity resolution', async () => {
  const { options, calls } = fixture();
  const result = await createAppCatalog(options).list();
  assert.equal(result.items.length, 5);
  assert.equal(result.warnings.length, 0);
  assert.match(result.items.find((app) => app.name === 'Editor').target, /Tools\\Editor.lnk$/);
  const calculator = result.items.find((app) => app.name === '计算器');
  assert.equal(calculator.target, 'apps-folder:Microsoft.WindowsCalculator_123!App');
  assert.equal(calculator.icon, undefined, 'catalog never retains native image data');
  assert.equal(calculator.iconVersion, undefined);
  assert.equal(calls[0][0], 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  assert.equal(calls[0][2].windowsHide, true);
  assert.equal(calls[0][2].timeout, 45000);
  const script = Buffer.from(calls[0][1].at(-1), 'base64').toString('utf16le');
  assert.match(script, /Get-StartApps/);
  assert.doesNotMatch(script, /SHCreateItemFromParsingName|Add-Type|LumeShellIcon|System.Drawing/, 'discovery does not extract icons');
});

test('PowerShell failure preserves Start menu apps and malformed results do not crash', async () => {
  for (const run of [async () => { throw new Error('denied'); }, async () => ({ stdout: 'invalid JSON' })]) {
    const { options } = fixture({ run });
    const result = await createAppCatalog(options).list();
    assert.equal(result.items.length, 3);
    assert.equal(result.error, undefined);
    assert.equal(result.warnings.length, 1);
  }
});

test('concurrent and cached requests share discovery; explicit refresh reruns it', async () => {
  const { options, calls } = fixture();
  const catalog = createAppCatalog(options);
  const [a, b] = await Promise.all([catalog.list(), catalog.list()]);
  assert.equal(a, b);
  assert.equal(calls.length, 1);
  await catalog.list();
  assert.equal(calls.length, 1);
  await catalog.list({ refresh: true });
  assert.equal(calls.length, 2);
});

test('failed refresh keeps a usable cache; no sources produces retryable error', async () => {
  let fail = false;
  const { options } = fixture({ run: async () => {
    if (fail) throw new Error('blocked');
    return { stdout: JSON.stringify([{ name: '计算器', appId: 'Vendor!Calculator' }]) };
  }, readdir: async () => { throw new Error('access denied'); } });
  const catalog = createAppCatalog(options);
  const first = await catalog.list();
  assert.equal(first.items.length, 1);
  fail = true;
  const result = await catalog.list({ refresh: true });
  assert.equal(result.stale, true);
  assert.equal(result.items.length, 1);
  const failed = await createAppCatalog(options).list();
  assert.ok(failed.error);
  assert.equal(failed.items.length, 0);
});

test('unsupported hosts do not invoke Windows discovery', async () => {
  const { options, calls } = fixture();
  const result = await createAppCatalog({ ...options, platform: 'darwin' }).list();
  assert.ok(result.error);
  assert.equal(calls.length, 0);
});


test('large metadata catalogs do not retain legacy inline artwork', async () => {
  const records = Array.from({ length: 1000 }, (_, i) => ({ name: 'App ' + i, appId: 'Vendor.App.' + i,
    icon: 'data:image/png;base64,' + 'A'.repeat(4096) }));
  const { options } = fixture({ run: async () => ({ stdout: JSON.stringify(records) }), readdir: async () => [] });
  const result = await createAppCatalog(options).list();
  assert.equal(result.items.length, 1000);
  assert.ok(result.items.every(item => !Object.hasOwn(item, 'icon')));
  assert.ok(JSON.stringify(result).length < 200000, 'catalog size depends on metadata, not PNG strings');
});

test('Start menu directory watch debounces bursts, short-circuits storms and invalidates lazily', async () => {
  const { EventEmitter } = require('node:events');
  const timers = new Set();
  let timerCreations = 0;
  const watchers = [];
  let extraApp = false;
  let time = 1000;
  const { options, calls } = fixture({
    readdir: async (root) => {
      if (root.includes('Common')) return extraApp ? [file('NewTool.lnk'), file('Help.url')] : [file('Help.url')];
      return [];
    },
  });
  const catalog = createAppCatalog({
    ...options,
    now: () => time,
    debounceMs: 1500,
    later: (fn, ms) => { timerCreations++; const token = { fn, ms }; timers.add(token); return token; },
    cancel: token => timers.delete(token),
    watch: (root, watchOpts, listener) => {
      assert.equal(watchOpts.recursive, true);
      assert.equal(watchOpts.persistent, false);
      const watcher = new EventEmitter();
      watcher.root = root;
      watcher.listener = listener;
      watcher.closed = false;
      watcher.close = () => { watcher.closed = true; };
      watchers.push(watcher);
      return watcher;
    },
  });

  const first = await catalog.list();
  assert.equal(calls.length, 1);
  assert.equal(watchers.length, 2);
  assert.equal(first.items.some(item => item.name === 'NewTool'), false);

  // 50 rapid installer events coalesce into one debounce timer and trigger zero background scans.
  extraApp = true;
  for (let i = 0; i < 50; i++) watchers[1].listener('rename', `pkg-${i}.lnk`);
  assert.equal(timers.size, 1);
  assert.equal(calls.length, 1, 'watch events never proactively run PowerShell');

  // Fire debounce -> marks cache dirty without scanning yet.
  const [pendingTimer] = [...timers];
  timers.delete(pendingTimer);
  pendingTimer.fn();
  assert.equal(calls.length, 1);

  // 200 further storm events after already dirty create zero new timers.
  const creationsAfterDirty = timerCreations;
  for (let i = 0; i < 200; i++) watchers[1].listener('change', `storm-${i}.lnk`);
  assert.equal(timerCreations, creationsAfterDirty, 'already-dirty cache ignores storm bursts in O(1)');
  assert.equal(timers.size, 0);

  // Next list() within the 60s TTL rescans lazily and returns the new shortcut.
  time += 5000;
  const refreshed = await catalog.list();
  assert.equal(calls.length, 2);
  assert.equal(refreshed.invalidated, true);
  assert.equal(refreshed.items.some(item => item.name === 'NewTool'), true);

  // Subsequent list() reuses fresh cache.
  await catalog.list();
  assert.equal(calls.length, 2);

  // Dispose closes all watchers and cancels timers cleanly.
  watchers[0].listener('change', 'pending.lnk');
  assert.equal(timers.size, 1);
  catalog.dispose();
  assert.equal(timers.size, 0);
  assert.ok(watchers.every(w => w.closed), 'dispose closes every Start menu watcher');
});

test('Start menu watch errors degrade safely and failed invalidated refresh retains previous catalog', async () => {
  const { EventEmitter } = require('node:events');
  const watchers = [];
  let failAll = false;
  let time = 1000;
  const { options, calls } = fixture({
    run: async () => {
      if (failAll) throw new Error('ps failed');
      return { stdout: JSON.stringify([{ name: 'Alpha', appId: 'Vendor.Alpha' }]) };
    },
    readdir: async () => {
      if (failAll) throw new Error('io denied');
      return [file('Beta.lnk')];
    },
  });
  const catalog = createAppCatalog({
    ...options,
    now: () => time,
    later: fn => { fn(); return null; },
    cancel: () => {},
    watch: (root, _opts, listener) => {
      if (root.includes('User')) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      const watcher = new EventEmitter();
      watcher.listener = listener;
      watcher.closed = false;
      watcher.close = () => { watcher.closed = true; };
      watchers.push(watcher);
      return watcher;
    },
  });

  const initial = await catalog.list();
  assert.equal(initial.items.length, 3);
  assert.equal(watchers.length, 1);

  // Watcher runtime error closes itself without breaking manual refresh.
  watchers[0].emit('error', new Error('watcher dropped'));
  assert.equal(watchers[0].closed, true);

  // Failed refresh after invalidation keeps the prior usable catalog and stays retryable.
  catalog.invalidate();
  failAll = true;
  const stale = await catalog.list();
  assert.equal(stale.stale, true);
  assert.equal(stale.items.length, 3);
  failAll = false;
  const recovered = await catalog.list();
  assert.equal(recovered.items.length, 3);
  assert.equal(recovered.stale, undefined);
  assert.ok(calls.length >= 3);
  catalog.dispose();
});

test('registered app discovery passes -InputFormat None and records diagnostic error details instead of swallowing', async () => {
  const reported = [];
  const { options, calls } = fixture({
    run: async () => {
      const err = new Error('StartLayout failed');
      err.code = 1;
      err.stderr = 'Get-StartApps : Access denied';
      throw err;
    },
  });
  const catalog = createAppCatalog({ ...options, onError: (src, detail) => reported.push({ src, detail }) });
  const result = await catalog.list();
  assert.equal(result.warnings.length, 1);
  assert.ok(calls[0][1].includes('-InputFormat') && calls[0][1].includes('None'));
  assert.equal(reported.length, 1);
  assert.equal(reported[0].src, 'list-apps');
  assert.equal(reported[0].detail.code, 1);
  assert.match(reported[0].detail.stderr, /Access denied/);
  assert.equal(catalog.diagnostics().lastRegisteredError.code, 1);
});
