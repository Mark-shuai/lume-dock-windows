const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('./helper-processes');
function createFullscreenMonitor({ supported = process.platform === 'win32', spawnProcess = spawn, onState = () => {}, onOcclusion = () => {}, ownPid = process.pid,
  getTargetPoint = null, getDodgeRect = null,
  readScript = () => fs.readFileSync(path.join(__dirname, 'scripts/session-monitor.ps1'), 'utf8'),
  intervalMs = 2000, dodgeIntervalMs = 750, timeoutMs = 15000, now = Date.now, setTimer = setInterval, clearTimer = clearInterval,
  later = setTimeout, cancelLater = clearTimeout } = {}) {
  let fullscreenEnabled = false;
  let dodgeEnabled = false;
  let paused = false;
  let command;
  let child;
  let timer;
  let deadline;
  let waiting = false;
  let buffer = '';
  let failures = 0;
  let retryAt = 0;
  let lastState = false;
  let lastOccluded = false;
  function isActive() { return (fullscreenEnabled || dodgeEnabled) && supported; }
  function currentInterval() { return dodgeEnabled ? dodgeIntervalMs : intervalMs; }
  function drop() {
    const previous = child;
    child = null; waiting = false; buffer = '';
    cancelLater(deadline); deadline = null;
    previous?.kill();
  }
  function fail(source) {
    if (source !== child) return;
    failures++;
    retryAt = now() + Math.min(30000, 2000 * 2 ** Math.min(failures - 1, 4));
    drop();
    // Keep the last known state when probing fails; do not flash over a game.
  }
  function start() {
    const executable = path.win32.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    let current;
    try {
      // Electron reads inside app.asar; the external PowerShell process cannot use -File there.
      command ??= Buffer.from('& {\n' + readScript() + '\n} -DockPid ' + (Number.isSafeInteger(ownPid) && ownPid > 0 ? ownPid : process.pid), 'utf16le').toString('base64');
      current = spawnProcess(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', command], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch { failures++; retryAt = now() + 30000; return; }
    child = current;
    current.stdout.setEncoding('utf8');
    current.stdout.on('data', text => {
      if (current !== child) return;
      buffer += text;
      if (buffer.length > 65536) { fail(current); return; }
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).trim().replace(/^\uFEFF/, '');
        buffer = buffer.slice(end + 1);
        if (!line) continue;
        try {
          const state = JSON.parse(line);
          if (!waiting || typeof state.fullscreen !== 'boolean' || typeof state.own !== 'boolean') { fail(current); return; }
          waiting = false; cancelLater(deadline); deadline = null;
          failures = 0; retryAt = 0;
          if (fullscreenEnabled && !state.own && state.fullscreen !== lastState) { lastState = state.fullscreen; onState(lastState); }
          if (dodgeEnabled && typeof state.occluded === 'boolean' && state.occluded !== lastOccluded) { lastOccluded = state.occluded; onOcclusion(lastOccluded); }
        } catch { fail(current); return; }
      }
    });
    // Drain diagnostics without retaining unbounded output or logging user data.
    current.stderr.on('data', () => {});
    current.stdin.on('error', () => fail(current));
    current.on('error', () => fail(current));
    current.on('exit', () => fail(current));
  }
  function probe() {
    if (!isActive() || paused || waiting || now() < retryAt) return;
    if (!child) start();
    const current = child;
    if (!current) return;
    waiting = true;
    deadline = later(() => fail(current), timeoutMs);
    let pt = null;
    if (typeof getTargetPoint === 'function') {
      try {
        const candidate = getTargetPoint();
        if (candidate && Number.isFinite(candidate.x) && Number.isFinite(candidate.y)) pt = candidate;
      } catch {}
    }
    let rect = null;
    if (dodgeEnabled && typeof getDodgeRect === 'function') {
      try {
        const candidate = getDodgeRect();
        if (candidate && Number.isFinite(candidate.left) && Number.isFinite(candidate.top) && Number.isFinite(candidate.right) && Number.isFinite(candidate.bottom) && candidate.right > candidate.left && candidate.bottom > candidate.top) {
          rect = candidate;
        }
      } catch {}
    }
    let cmd = 'probe\n';
    if (rect) {
      const tx = pt ? Math.round(pt.x) : Math.round((rect.left + rect.right) / 2);
      const ty = pt ? Math.round(pt.y) : Math.round((rect.top + rect.bottom) / 2);
      cmd = `probe ${tx} ${ty} ${Math.round(rect.left)} ${Math.round(rect.top)} ${Math.round(rect.right)} ${Math.round(rect.bottom)}\n`;
    } else if (pt) {
      cmd = `probe ${Math.round(pt.x)} ${Math.round(pt.y)}\n`;
    }
    try { current.stdin.write(cmd); } catch { fail(current); }
  }
  function syncLifecycle() {
    clearTimer(timer); timer = null;
    if (!isActive()) {
      drop();
      failures = 0; retryAt = 0;
      return;
    }
    if (paused) return;
    probe();
    timer = setTimer(probe, currentInterval());
    timer?.unref?.();
  }
  return {
    setEnabled(value) {
      const desired = value === true && supported;
      if (fullscreenEnabled === desired) return;
      fullscreenEnabled = desired;
      if (!fullscreenEnabled) { lastState = false; onState(false); }
      syncLifecycle();
    },
    setDodgeEnabled(value) {
      const desired = value === true && supported;
      if (dodgeEnabled === desired) return;
      dodgeEnabled = desired;
      if (!dodgeEnabled) { lastOccluded = false; onOcclusion(false); }
      syncLifecycle();
    },
    setPaused(value) {
      const desired = value === true;
      if (paused === desired) return;
      paused = desired;
      clearTimer(timer); timer = null;
      failures = 0; retryAt = 0;
      if (paused) {
        // Release the PowerShell helper without flashing the Dock out of fullscreen.
        drop();
        return;
      }
      if (!isActive()) return;
      probe(); timer = setTimer(probe, currentInterval());
      timer?.unref?.();
    },
    probeNow() { probe(); },
    dispose() { fullscreenEnabled = false; dodgeEnabled = false; paused = false; clearTimer(timer); timer = null; drop(); },
  };
}
function createFullscreenPolicy() {
  let active = false;
  let exempt = false;
  return {
    update(value) { active = value === true; if (!active) exempt = false; },
    reveal() { if (active) exempt = true; },
    get shouldHide() { return active && !exempt; },
  };
}
module.exports = { createFullscreenMonitor, createFullscreenPolicy };
