const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createMediaMonitor, sanitizeMediaState } = require('../windows-media');

function fixture(options = {}) {
  let time = 0;
  const timers = new Set();
  const deadlines = new Set();
  const children = [];
  const states = [];
  const monitor = createMediaMonitor({
    supported: true,
    now: () => time,
    onState: s => states.push(s),
    setTimer: fn => { timers.add(fn); return fn; },
    clearTimer: fn => timers.delete(fn),
    later: fn => { deadlines.add(fn); return fn; },
    cancelLater: fn => deadlines.delete(fn),
    ...options,
    spawnProcess: (exe, args, opts) => {
      const child = new EventEmitter();
      child.exe = exe;
      child.args = args;
      child.opts = opts;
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
  return {
    monitor, timers, deadlines, children, states,
    tick: (t = time) => { time = t; [...timers].forEach(fn => fn()); },
    answer: obj => children.at(-1).stdout.emit('data', JSON.stringify(obj) + '\n'),
  };
}

test('sanitizeMediaState strips control chars and bounds title/artist lengths', () => {
  const s = sanitizeMediaState({ available: true, active: true, title: 'Song\u0007 Name', artist: 'Artist\nOne', status: 'Playing' });
  assert.deepEqual(s, { available: true, active: true, title: 'Song Name', artist: 'ArtistOne', status: 'Playing' });
  assert.equal(sanitizeMediaState(null), null);
});

test('media monitor starts on demand, deduplicates state, supports allowlisted controls and pauses cleanly', () => {
  const f = fixture();
  assert.equal(f.children.length, 0);
  f.monitor.setEnabled(true);
  assert.equal(f.children.length, 1);
  assert.equal(f.children[0].writes[0], 'probe\n');
  f.answer({ available: true, active: true, title: 'Night Drive', artist: 'Lume', status: 'Playing' });
  assert.equal(f.states.length, 1);
  assert.equal(f.states[0].title, 'Night Drive');

  // Duplicate response does not re-emit
  f.tick(3000);
  f.answer({ available: true, active: true, title: 'Night Drive', artist: 'Lume', status: 'Playing' });
  assert.equal(f.states.length, 1);

  // Control commands: allowlisted work, invalid rejected
  assert.equal(f.monitor.control('eval-bad').ok, false);
  assert.equal(f.monitor.control('play-pause').ok, true);
  assert.equal(f.children[0].writes.at(-1), 'play-pause\n');
  f.answer({ available: true, active: true, title: 'Night Drive', artist: 'Lume', status: 'Paused' });
  assert.equal(f.states.at(-1).status, 'Paused');

  // Pause drops helper and clears timers; resume restarts cleanly
  f.monitor.setPaused(true);
  assert.equal(f.children[0].killed, true);
  assert.equal(f.timers.size, 0);
  assert.equal(f.monitor.control('next').ok, false);
  f.monitor.setPaused(false);
  assert.equal(f.children.length, 2);
  assert.equal(f.timers.size, 1);
  f.monitor.dispose();
  assert.equal(f.timers.size, 0);
});

test('unsupported host never spawns media helper or timers', () => {
  const monitor = createMediaMonitor({
    supported: false,
    spawnProcess: () => assert.fail('must not spawn'),
    setTimer: () => assert.fail('must not start timer'),
  });
  monitor.setEnabled(true);
  assert.equal(monitor.control('play-pause').ok, false);
  monitor.dispose();
});

test('media-session.ps1 parses cleanly in Windows PowerShell 5.1', (t) => {
  if (process.platform !== 'win32') { t.skip('Windows PowerShell only'); return; }
  const { spawnSync } = require('node:child_process');
  const path = require('node:path');
  const scriptPath = path.join(__dirname, '../scripts/media-session.ps1');
  const check = `$errs = $null; [void][System.Management.Automation.Language.Parser]::ParseFile(${JSON.stringify(scriptPath)}, [ref]$null, [ref]$errs); if ($errs.Count -gt 0) { $errs | ForEach-Object { [Console]::Error.WriteLine($_.Message) }; exit 2 }; [Console]::WriteLine('PARSE_OK')`;
  const ps = path.win32.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
  const res = spawnSync(ps, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(check, 'utf16le').toString('base64')], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  assert.match(res.stdout, /PARSE_OK/);
});
