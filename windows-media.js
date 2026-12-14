const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('./helper-processes');

const ALLOWED_COMMANDS = new Set(['play-pause', 'previous', 'next']);
const EMPTY_STATE = { available: false, active: false, title: '', artist: '', status: 'Idle' };

function sanitizeMediaState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const clean = (value, max) => typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, max) : '';
  const status = clean(raw.status, 24) || 'Idle';
  return {
    available: raw.available === true,
    active: raw.active === true,
    title: clean(raw.title, 120),
    artist: clean(raw.artist, 80),
    status,
  };
}

function sameState(a, b) {
  if (!a || !b) return false;
  return a.available === b.available
    && a.active === b.active
    && a.title === b.title
    && a.artist === b.artist
    && a.status === b.status;
}

function createMediaMonitor({
  supported = process.platform === 'win32',
  spawnProcess = spawn,
  onState = () => {},
  readScript = () => fs.readFileSync(path.join(__dirname, 'scripts/media-session.ps1'), 'utf8'),
  intervalMs = 3000,
  timeoutMs = 10000,
  now = Date.now,
  setTimer = setInterval,
  clearTimer = clearInterval,
  later = setTimeout,
  cancelLater = clearTimeout,
} = {}) {
  let enabled = false;
  let paused = false;
  let command;
  let child;
  let timer;
  let deadline;
  let waiting = false;
  let buffer = '';
  let failures = 0;
  let retryAt = 0;
  let lastState = { ...EMPTY_STATE };

  function publish(next) {
    if (sameState(lastState, next)) return;
    lastState = next;
    onState({ ...lastState });
  }

  function drop() {
    const previous = child;
    child = null;
    waiting = false;
    buffer = '';
    cancelLater(deadline);
    deadline = null;
    previous?.kill?.();
  }

  function fail(source) {
    if (source !== child) return;
    failures++;
    retryAt = now() + Math.min(30000, 3000 * 2 ** Math.min(failures - 1, 3));
    drop();
  }

  function start() {
    const executable = path.win32.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    let current;
    try {
      command ??= Buffer.from(readScript(), 'utf16le').toString('base64');
      current = spawnProcess(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch {
      failures++;
      retryAt = now() + 30000;
      return;
    }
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
          const parsed = sanitizeMediaState(JSON.parse(line));
          if (!waiting || !parsed) { fail(current); return; }
          waiting = false;
          cancelLater(deadline);
          deadline = null;
          failures = 0;
          retryAt = 0;
          publish(parsed);
        } catch {
          fail(current);
          return;
        }
      }
    });
    current.stderr.on('data', () => {});
    current.stdin.on('error', () => fail(current));
    current.on('error', () => fail(current));
    current.on('exit', () => fail(current));
  }

  function sendLine(line) {
    if (!enabled || !supported || paused || waiting || now() < retryAt) return false;
    if (!child) start();
    const current = child;
    if (!current) return false;
    waiting = true;
    deadline = later(() => fail(current), timeoutMs);
    try {
      current.stdin.write(`${line}\n`);
      return true;
    } catch {
      fail(current);
      return false;
    }
  }

  return {
    setEnabled(value) {
      const desired = value === true && supported;
      if (enabled === desired) return;
      enabled = desired;
      clearTimer(timer);
      timer = null;
      if (!enabled) {
        drop();
        failures = 0;
        retryAt = 0;
        publish({ ...EMPTY_STATE });
        return;
      }
      if (paused) return;
      sendLine('probe');
      timer = setTimer(() => sendLine('probe'), intervalMs);
      timer?.unref?.();
    },
    setPaused(value) {
      const desired = value === true;
      if (paused === desired) return;
      paused = desired;
      clearTimer(timer);
      timer = null;
      failures = 0;
      retryAt = 0;
      if (paused) {
        drop();
        return;
      }
      if (!enabled || !supported) return;
      sendLine('probe');
      timer = setTimer(() => sendLine('probe'), intervalMs);
      timer?.unref?.();
    },
    control(action) {
      if (!ALLOWED_COMMANDS.has(action)) return { ok: false, message: '不支持的媒体控制指令' };
      if (!supported) return { ok: false, message: '仅 Windows 版本支持实时媒体控制' };
      if (!enabled || paused) return { ok: false, message: '当前未启用媒体控制' };
      retryAt = 0;
      const sent = sendLine(action);
      return sent ? { ok: true } : { ok: false, message: '媒体控制正忙，请稍后重试' };
    },
    getState() { return { ...lastState }; },
    dispose() {
      enabled = false;
      paused = false;
      clearTimer(timer);
      timer = null;
      drop();
    },
  };
}

module.exports = { createMediaMonitor, sanitizeMediaState };
