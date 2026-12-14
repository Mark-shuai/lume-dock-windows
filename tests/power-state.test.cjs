const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createPowerController } = require('../power-state');
const { createFullscreenMonitor } = require('../fullscreen-monitor');
const { createAppIconReader } = require('../app-icon-reader');
const { createIconService } = require('../icon-service');

const png = 'data:image/png;base64,AAAA';
const frame = () => new Promise(resolve => setImmediate(resolve));

test('power controller merges lock-screen and suspend/resume without premature resume on lock screen', () => {
  const monitor = new EventEmitter();
  let idleState = 'active';
  monitor.getSystemIdleState = () => idleState;
  const changes = [];
  const controller = createPowerController({
    powerMonitor: monitor,
    onChange: (paused, detail) => changes.push({ paused, ...detail }),
  });

  assert.equal(controller.paused, false);
  // Redundant resume/unlock while already active are no-ops.
  monitor.emit('resume');
  monitor.emit('unlock-screen');
  assert.deepEqual(changes, []);

  // Lock -> suspend -> resume (still on lock screen) -> unlock.
  idleState = 'locked';
  monitor.emit('lock-screen');
  monitor.emit('lock-screen');
  assert.equal(controller.paused, true);
  monitor.emit('suspend');
  monitor.emit('suspend');
  assert.equal(controller.paused, true);
  assert.equal(changes.length, 1);

  monitor.emit('resume');
  assert.equal(controller.paused, true, 'waking onto the lock screen stays paused');
  assert.equal(controller.suspended, false);
  assert.equal(controller.locked, true);
  assert.equal(changes.length, 1);

  // Interactive recovery refuses to unpause while OS still reports locked.
  assert.equal(controller.recoverIfActive(), false);
  assert.equal(controller.paused, true);

  idleState = 'active';
  monitor.emit('unlock-screen');
  assert.equal(controller.paused, false);
  assert.equal(changes.length, 2);
  assert.deepEqual(changes[1], { paused: false, event: 'unlock-screen', locked: false, suspended: false });

  // Direct suspend -> resume without lock screen.
  monitor.emit('suspend');
  assert.equal(controller.paused, true);
  monitor.emit('resume');
  assert.equal(controller.paused, false);
  assert.equal(changes.length, 4);

  // Modern Standby / S0ix: unlock-screen clears both locked and suspended even if resume was missed.
  monitor.emit('suspend');
  monitor.emit('lock-screen');
  monitor.emit('unlock-screen');
  assert.equal(controller.paused, false);
  assert.equal(controller.suspended, false);

  // Interactive recovery heals a missed unlock-screen when desktop is active.
  monitor.emit('lock-screen');
  assert.equal(controller.paused, true);
  assert.equal(controller.recoverIfActive(), true);
  assert.equal(controller.paused, false);
  assert.equal(changes.at(-1).event, 'interactive-recovery');

  // Dispose detaches all listeners and ignores late events.
  controller.dispose();
  assert.equal(monitor.listenerCount('suspend'), 0);
  assert.equal(monitor.listenerCount('resume'), 0);
  assert.equal(monitor.listenerCount('lock-screen'), 0);
  assert.equal(monitor.listenerCount('unlock-screen'), 0);
  const count = changes.length;
  monitor.emit('suspend');
  assert.equal(controller.recoverIfActive(), false);
  assert.equal(changes.length, count);
});

test('power controller degrades safely without powerMonitor', () => {
  const controller = createPowerController();
  assert.equal(controller.paused, false);
  assert.equal(controller.recoverIfActive(), false);
  controller.dispose();
});

test('fullscreen monitor pauses helper without flashing out of fullscreen and probes immediately on resume', () => {
  let time = 0;
  const timers = new Set();
  const deadlines = new Set();
  const children = [];
  const states = [];
  const monitor = createFullscreenMonitor({
    supported: true,
    now: () => time,
    onState: value => states.push(value),
    readScript: () => 'probe-script',
    setTimer: fn => { timers.add(fn); return fn; },
    clearTimer: fn => timers.delete(fn),
    later: fn => { deadlines.add(fn); return fn; },
    cancelLater: fn => deadlines.delete(fn),
    spawnProcess: () => {
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stdout.setEncoding = () => {};
      child.stderr = new EventEmitter();
      child.stdin = new EventEmitter();
      child.writes = [];
      child.stdin.write = value => child.writes.push(value);
      child.kill = () => { child.killed = true; child.emit('exit', 0); };
      children.push(child);
      return child;
    },
  });

  monitor.setEnabled(true);
  children[0].stdout.emit('data', '{"fullscreen":true,"own":false}\n');
  assert.deepEqual(states, [true]);

  // Trigger a failure to enter backoff, then pause before retry.
  [...timers].forEach(fn => fn());
  children[0].emit('error', new Error('transient'));
  monitor.setPaused(true);
  assert.equal(timers.size, 0);
  assert.equal(deadlines.size, 0);
  assert.deepEqual(states, [true], 'pausing never emits false and flashes the Dock');

  // Resuming clears old backoff and probes immediately.
  const launchedBeforeResume = children.length;
  monitor.setPaused(false);
  assert.equal(children.length, launchedBeforeResume + 1);
  assert.equal(timers.size, 1);
  children.at(-1).stdout.emit('data', '{"fullscreen":false,"own":false}\n');
  assert.deepEqual(states, [true, false]);

  // Enabling while paused defers spawning until resumed.
  monitor.setEnabled(false);
  monitor.setPaused(true);
  const countWhilePaused = children.length;
  monitor.setEnabled(true);
  assert.equal(children.length, countWhilePaused);
  assert.equal(timers.size, 0);
  monitor.setPaused(false);
  assert.equal(children.length, countWhilePaused + 1);
  assert.equal(timers.size, 1);

  monitor.dispose();
  assert.equal(timers.size, 0);
  assert.equal(deadlines.size, 0);
});

test('app icon reader releases helper on pause, rejects paused reads and restarts cleanly after resume', async () => {
  const children = [];
  const timers = new Set();
  const reader = createAppIconReader({
    supported: true,
    readScript: () => 'reader-script',
    later: (fn, ms) => { const timer = { fn, ms }; timers.add(timer); return timer; },
    cancel: timer => timers.delete(timer),
    spawnProcess: () => {
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stdout.setEncoding = () => {};
      child.stderr = new EventEmitter();
      child.stdin = new EventEmitter();
      child.batches = [];
      child.stdin.write = text => child.batches.push(JSON.parse(text));
      child.kill = () => { child.killed = true; };
      child.reply = records => child.stdout.emit('data', JSON.stringify(records) + '\n');
      children.push(child);
      return child;
    },
  });

  const inFlight = reader.get('apps-folder:InFlight.App');
  await frame();
  const queued = reader.get('apps-folder:Queued.App');
  assert.equal(children.length, 1);

  reader.setPaused(true);
  assert.equal(await inFlight, null);
  assert.equal(await queued, null);
  assert.equal(children[0].killed, true);
  assert.equal(timers.size, 0);

  // Requests while paused resolve immediately without spawning.
  assert.equal(await reader.get('apps-folder:WhilePaused.App'), null);
  await frame();
  assert.equal(children.length, 1);

  // Resuming restores normal on-demand loading.
  reader.setPaused(false);
  const resumed = reader.get('apps-folder:Resumed.App');
  await frame();
  assert.equal(children.length, 2);
  children[1].reply([{ source: 'apps-folder:Resumed.App', icon: png }]);
  assert.equal(await resumed, png);

  // Dispose stays permanent even if setPaused(false) is called later.
  reader.dispose();
  reader.setPaused(false);
  assert.equal(await reader.get('apps-folder:AfterDispose.App'), null);
  assert.equal(children.length, 2);
});

test('icon service never pollutes negative cache across power pause/resume and clears stale misses on resume', async () => {
  const resolvers = new Map();
  let loads = 0;
  let failMissing = true;
  const service = createIconService({
    concurrency: 1,
    load: target => {
      loads++;
      if (target === 'C:\\Cached.exe') return Promise.resolve(png);
      if (target === 'C:\\Transient.exe') return Promise.resolve(failMissing ? null : png);
      return new Promise(resolve => {
        const list = resolvers.get(target) || [];
        list.push(resolve);
        resolvers.set(target, list);
      });
    },
  });

  // Prime one positive hit and one transient miss before pause.
  assert.equal(await service.get('C:\\Cached.exe'), png);
  assert.equal(await service.get('C:\\Transient.exe'), null);
  assert.equal(await service.get('C:\\Transient.exe'), null);
  assert.equal(loads, 2, 'normal negative cache prevents duplicate misses before pause');

  // Start one active load and one queued load, then pause.
  const activeBeforePause = service.get('C:\\Slow.exe');
  const queuedBeforePause = service.get('C:\\Queued.exe');
  await frame();
  assert.equal(loads, 3);

  service.setPaused(true);
  assert.equal(await queuedBeforePause, null, 'queued load resolves immediately on pause');
  // Cached positive icon remains readable with zero native I/O; uncached returns null without loading.
  assert.equal(await service.get('C:\\Cached.exe'), png);
  assert.equal(await service.get('C:\\UncachedWhilePaused.exe'), null);
  assert.equal(loads, 3);

  // Resume before the pre-pause active load finishes, then start a fresh request for the same key.
  failMissing = false;
  service.setPaused(false);
  const afterResume = service.get('C:\\Slow.exe');
  const retriedTransient = service.get('C:\\Transient.exe');
  const retriedQueued = service.get('C:\\Queued.exe');
  await frame();

  // Complete the stale pre-pause request with null: must not resolve or poison the fresh request.
  resolvers.get('C:\\Slow.exe').shift()(null);
  assert.equal(await activeBeforePause, null);
  await frame();

  // Resolve the fresh post-resume requests with real icons.
  resolvers.get('C:\\Slow.exe').shift()(png);
  assert.equal(await afterResume, png, 'fresh request recovers instead of hitting a stale negative cache');
  assert.equal(await retriedTransient, png, 'transient miss cleared on resume');
  await frame();
  resolvers.get('C:\\Queued.exe').shift()(png);
  assert.equal(await retriedQueued, png);
});
