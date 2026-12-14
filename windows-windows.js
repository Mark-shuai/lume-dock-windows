const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('./helper-processes');
const { executableKey } = require('./windows-processes');

const NOISE_EXECUTABLES = new Set([
  'searchhost.exe',
  'searchapp.exe',
  'shellexperiencehost.exe',
  'startmenuexperiencehost.exe',
  'textinputhost.exe',
  'lockapp.exe',
  'runtimebroker.exe',
  'systemsettingsbroker.exe',
  'widgets.exe',
  'widgetservice.exe',
  'applicationframehost.exe',
  'nvidia overlay.exe',
  'nvcontainer.exe',
]);

function cleanText(value, max = 160) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function isValidHwnd(value) {
  return typeof value === 'string' && /^\d{1,20}$/.test(value) && value !== '0';
}

function isNoiseExecutable(exePath, className = '', ownExecutable = '') {
  const key = executableKey(exePath);
  if (!key) return true;
  if (ownExecutable && key === executableKey(ownExecutable)) return true;
  const base = path.win32.basename(key).toLowerCase();
  if (NOISE_EXECUTABLES.has(base)) return true;
  if (base === 'explorer.exe') {
    return className !== 'CabinetWClass' && className !== 'ExploreWClass';
  }
  return false;
}

function normalizeWindowRecords(raw, { ownExecutable = '' } = {}) {
  if (!Array.isArray(raw)) return [];
  const seenHwnd = new Set();
  const list = [];
  let assignedFrontmost = false;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const hwnd = typeof entry.hwnd === 'number' ? String(entry.hwnd) : String(entry.hwnd || '').trim();
    if (!isValidHwnd(hwnd) || seenHwnd.has(hwnd)) continue;
    const exe = typeof entry.exe === 'string' ? entry.exe.trim() : '';
    const exeKey = executableKey(exe);
    const className = cleanText(entry.className, 80);
    if (!exeKey || isNoiseExecutable(exe, className, ownExecutable)) continue;
    const title = cleanText(entry.title, 160);
    if (!title) continue;
    seenHwnd.add(hwnd);
    const minimized = entry.minimized === true;
    const active = entry.active === true;
    const topmostExternal = !minimized && !assignedFrontmost;
    if (topmostExternal) assignedFrontmost = true;
    const fallbackName = path.win32.basename(exe).replace(/\.exe$/i, '');
    const appName = cleanText(entry.appName, 60) || fallbackName || title;
    list.push({
      hwnd,
      pid: Number.isSafeInteger(Number(entry.pid)) ? Number(entry.pid) : 0,
      title,
      exe,
      exeKey,
      appName,
      minimized,
      active,
      topmostExternal,
    });
    if (list.length >= 120) break;
  }
  return list;
}

function groupWindowsByApp(windows) {
  const groups = new Map();
  for (const win of Array.isArray(windows) ? windows : []) {
    if (!win?.exeKey) continue;
    let group = groups.get(win.exeKey);
    if (!group) {
      group = {
        exe: win.exe,
        exeKey: win.exeKey,
        appName: win.appName,
        windows: [],
        active: false,
        hasFrontmost: false,
        allMinimized: true,
      };
      groups.set(win.exeKey, group);
    }
    group.windows.push(win);
    if (win.active) group.active = true;
    if (win.topmostExternal) group.hasFrontmost = true;
    if (!win.minimized) group.allMinimized = false;
  }
  return [...groups.values()];
}

function pickWindowFocusAction(windows) {
  const list = Array.isArray(windows) ? windows.filter(w => isValidHwnd(w?.hwnd)) : [];
  if (!list.length) return { action: 'launch' };
  if (list.length === 1) {
    const only = list[0];
    if (only.minimized) return { action: 'activate', hwnd: only.hwnd };
    if (only.active || only.topmostExternal) return { action: 'minimize', hwnd: only.hwnd };
    return { action: 'activate', hwnd: only.hwnd };
  }
  const frontIndex = list.findIndex(w => !w.minimized && (w.active || w.topmostExternal));
  if (frontIndex >= 0) {
    const next = list[(frontIndex + 1) % list.length];
    return { action: 'activate', hwnd: next.hwnd };
  }
  const preferred = list.find(w => !w.minimized) || list[0];
  return { action: 'activate', hwnd: preferred.hwnd };
}

// Compute the visible Dock glass pill rectangle in DIP coordinates (excluding
// transparent magnification headroom and side gutters) for smart-dodge overlap.
function computeDockVisualRect({ bounds, layout, gutter = 96 } = {}) {
  if (!bounds || !Number.isFinite(bounds.x) || !Number.isFinite(bounds.y) || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)) {
    return null;
  }
  const iconSize = Number.isFinite(Number(layout?.iconSize)) ? Math.max(40, Math.min(72, Number(layout.iconSize))) : 64;
  const position = layout?.position === 'left' || layout?.position === 'right' ? layout.position : 'bottom';
  const pillThickness = Math.min(iconSize + 36, Math.max(48, position === 'bottom' ? bounds.height : bounds.width));
  if (position === 'left') {
    const trimY = bounds.height > gutter * 2 + 64 ? gutter : 0;
    return {
      x: Math.round(bounds.x + 4),
      y: Math.round(bounds.y + trimY),
      width: Math.round(pillThickness),
      height: Math.round(Math.max(48, bounds.height - trimY * 2)),
    };
  }
  if (position === 'right') {
    const trimY = bounds.height > gutter * 2 + 64 ? gutter : 0;
    return {
      x: Math.round(bounds.x + bounds.width - pillThickness - 4),
      y: Math.round(bounds.y + trimY),
      width: Math.round(pillThickness),
      height: Math.round(Math.max(48, bounds.height - trimY * 2)),
    };
  }
  const trimX = bounds.width > gutter * 2 + 64 ? gutter : 0;
  return {
    x: Math.round(bounds.x + trimX),
    y: Math.round(bounds.y + bounds.height - pillThickness - 4),
    width: Math.round(Math.max(64, bounds.width - trimX * 2)),
    height: Math.round(pillThickness),
  };
}

function createWindowManager({
  supported = process.platform === 'win32',
  spawnProcess = spawn,
  ownPid = process.pid,
  ownExecutable = process.execPath,
  readScript = () => fs.readFileSync(path.join(__dirname, 'scripts/window-manager.ps1'), 'utf8'),
  timeoutMs = 8000,
  idleMs = 30000,
  later = setTimeout,
  cancelLater = clearTimeout,
  onError = null,
} = {}) {
  let paused = false;
  let disposed = false;
  let command;
  let child;
  let buffer = '';
  let idleTimer = null;
  let inFlight = null;
  let queue = Promise.resolve();

  function reportError(source, error) {
    try {
      onError?.(source, {
        code: error?.code ?? null,
        signal: error?.signal ?? null,
        killed: Boolean(error?.killed),
        message: String(error?.message || error || ''),
        stderr: typeof error?.stderr === 'string' ? error.stderr : '',
      });
    } catch {}
  }

  function clearIdle() {
    if (idleTimer) { cancelLater(idleTimer); idleTimer = null; }
  }

  function scheduleIdle() {
    clearIdle();
    if (!child || inFlight || idleMs <= 0) return;
    idleTimer = later(() => {
      idleTimer = null;
      if (!inFlight) drop();
    }, idleMs);
    idleTimer?.unref?.();
  }

  function rejectInFlight(reason) {
    if (!inFlight) return;
    const current = inFlight;
    inFlight = null;
    cancelLater(current.deadline);
    current.reject(reason instanceof Error ? reason : new Error(String(reason || 'window manager failed')));
  }

  function drop(reason) {
    clearIdle();
    const previous = child;
    child = null;
    buffer = '';
    if (reason) rejectInFlight(reason);
    previous?.kill?.();
  }

  function start() {
    if (child) return child;
    const executable = path.win32.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    command ??= Buffer.from('& {\n' + readScript() + '\n} -DockPid ' + (Number.isSafeInteger(ownPid) && ownPid > 0 ? ownPid : process.pid), 'utf16le').toString('base64');
    const current = spawnProcess(executable, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderrTail = '';
    child = current;
    current.stdout.setEncoding('utf8');
    current.stdout.on('data', chunk => {
      if (current !== child) return;
      buffer += chunk;
      if (buffer.length > 1024 * 1024) {
        const err = new Error('Window manager output exceeded limit');
        drop(err);
        return;
      }
      let end;
      while ((end = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, end).trim().replace(/^\uFEFF/, '');
        buffer = buffer.slice(end + 1);
        if (!line) continue;
        if (!inFlight) continue;
        const activeReq = inFlight;
        inFlight = null;
        cancelLater(activeReq.deadline);
        try {
          activeReq.resolve(JSON.parse(line));
        } catch (parseErr) {
          activeReq.reject(parseErr);
        }
        scheduleIdle();
      }
    });
    current.stderr?.on?.('data', chunk => {
      stderrTail = (stderrTail + String(chunk || '')).slice(-600);
    });
    const onAbort = (err) => {
      if (current !== child) return;
      const failure = err instanceof Error ? err : new Error('Window manager exited');
      if (stderrTail && !failure.stderr) failure.stderr = stderrTail;
      drop(failure);
    };
    current.stdin?.on?.('error', onAbort);
    current.on('error', onAbort);
    current.on('exit', () => onAbort(new Error('Window manager exited')));
    return current;
  }

  function sendCommand(line) {
    const task = queue.then(() => {
      if (!supported || paused || disposed) return Promise.reject(new Error('Window manager unavailable'));
      clearIdle();
      return new Promise((resolve, reject) => {
        let proc;
        try { proc = start(); } catch (err) { reject(err); return; }
        const deadline = later(() => {
          const err = new Error('Window manager timed out');
          drop(err);
        }, timeoutMs);
        inFlight = { resolve, reject, deadline };
        try {
          proc.stdin.write(line + '\n');
        } catch (err) {
          drop(err);
        }
      });
    });
    queue = task.catch(() => {});
    return task;
  }

  return {
    async list() {
      if (!supported || paused || disposed) return { windows: [], supported };
      try {
        const raw = await sendCommand('list');
        return { windows: normalizeWindowRecords(raw, { ownExecutable }), supported: true };
      } catch (error) {
        reportError('window-manager:list', error);
        return { windows: [], supported: true, error: '窗口列表暂不可用' };
      }
    },
    async activate(hwnd) {
      if (!supported || disposed) return { ok: false, message: '窗口切换仅支持 Windows' };
      const id = String(hwnd || '').trim();
      if (!isValidHwnd(id)) return { ok: false, message: '无效的窗口句柄' };
      try {
        const res = await sendCommand(`activate ${id}`);
        return res && typeof res === 'object' ? res : { ok: false, message: '无法切换到窗口' };
      } catch (error) {
        reportError('window-manager:activate', error);
        return { ok: false, message: '无法切换到窗口' };
      }
    },
    async minimize(hwnd) {
      if (!supported || disposed) return { ok: false, message: '窗口控制仅支持 Windows' };
      const id = String(hwnd || '').trim();
      if (!isValidHwnd(id)) return { ok: false, message: '无效的窗口句柄' };
      try {
        const res = await sendCommand(`minimize ${id}`);
        return res && typeof res === 'object' ? res : { ok: false, message: '无法最小化窗口' };
      } catch (error) {
        reportError('window-manager:minimize', error);
        return { ok: false, message: '无法最小化窗口' };
      }
    },
    async close(hwnd) {
      if (!supported || disposed) return { ok: false, message: '窗口控制仅支持 Windows' };
      const id = String(hwnd || '').trim();
      if (!isValidHwnd(id)) return { ok: false, message: '无效的窗口句柄' };
      try {
        const res = await sendCommand(`close ${id}`);
        return res && typeof res === 'object' ? res : { ok: false, message: '无法关闭窗口' };
      } catch (error) {
        reportError('window-manager:close', error);
        return { ok: false, message: '无法关闭窗口' };
      }
    },
    setPaused(value) {
      const next = value === true;
      if (paused === next) return;
      paused = next;
      if (paused) drop(new Error('Window manager paused'));
    },
    dispose() {
      disposed = true;
      paused = true;
      drop(new Error('Window manager disposed'));
    },
  };
}

module.exports = {
  createWindowManager,
  normalizeWindowRecords,
  groupWindowsByApp,
  pickWindowFocusAction,
  computeDockVisualRect,
  isNoiseExecutable,
  isValidHwnd,
};
