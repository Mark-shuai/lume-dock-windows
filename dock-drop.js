const path = require('node:path');

const SAFE_DROP_COMMANDS = /^(?:notepad|notepad\.exe|wt|wt\.exe|code|code\.exe)$/i;

function normalizePathKey(value, platform = process.platform) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 4096 || /[\x00-\x1f\x7f]/.test(trimmed)) return '';
  if (platform === 'win32') {
    const normalized = path.win32.normalize(trimmed.replaceAll('/', '\\'));
    const stripped = normalized.replace(/[\\]+$/, '');
    return stripped.toLowerCase();
  }
  const normalized = path.posix.normalize(trimmed);
  return normalized.length > 1 ? normalized.replace(/\/+$/, '') : normalized;
}

function isLocalAbsolutePath(value, platform = process.platform) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096 || /[\x00-\x1f\x7f]/.test(value)) return false;
  const trimmed = value.trim();
  if (platform === 'win32') return /^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/i.test(trimmed);
  return path.posix.isAbsolute(trimmed);
}

function normalizeDropPaths(paths, { platform = process.platform, limit = 32 } = {}) {
  if (!Array.isArray(paths)) return [];
  const seen = new Set();
  const result = [];
  for (const raw of paths) {
    if (!isLocalAbsolutePath(raw, platform)) continue;
    const trimmed = raw.trim();
    const key = normalizePathKey(trimmed, platform);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= limit) break;
  }
  return result;
}

function isProtectedTrashPath(filePath, { platform = process.platform, protectedDirs = [], systemRoots = [] } = {}) {
  if (!isLocalAbsolutePath(filePath, platform)) return true;
  const key = normalizePathKey(filePath, platform);
  if (!key) return true;
  if (platform === 'win32') {
    // Reject drive roots (C:, C:\) and UNC share roots (\\server\share).
    if (/^[a-z]:$/i.test(key)) return true;
    if (/^\\\\[^\\]+\\[^\\]+$/.test(key)) return true;
  } else if (key === '/') {
    return true;
  }
  for (const dir of protectedDirs) {
    const protectedKey = normalizePathKey(dir, platform);
    if (protectedKey && key === protectedKey) return true;
  }
  for (const root of systemRoots) {
    const rootKey = normalizePathKey(root, platform);
    if (!rootKey) continue;
    const sep = platform === 'win32' ? '\\' : '/';
    if (key === rootKey || key.startsWith(rootKey + sep)) return true;
  }
  return false;
}

function parseShortcutArgs(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return [];
  if (raw.length > 4096 || /[\x00-\x1f\x7f]/.test(raw)) return null;
  const args = [];
  let current = '';
  let quote = '';
  let hasToken = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) quote = '';
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
    } else if (/\s/.test(ch)) {
      if (hasToken) { args.push(current); current = ''; hasToken = false; }
    } else {
      current += ch;
      hasToken = true;
    }
  }
  if (quote) return null;
  if (hasToken) args.push(current);
  return args;
}

function resolveOpenWithTarget(target, { platform = process.platform, readShortcutLink = null } = {}) {
  if (typeof target !== 'string' || !target.trim() || target.length > 4096 || /[\x00-\x1f\x7f]/.test(target)) {
    return { ok: false, message: '没有设置有效的目标程序' };
  }
  const trimmed = target.trim();
  if (platform === 'win32' && SAFE_DROP_COMMANDS.test(trimmed)) {
    return { ok: true, command: trimmed, args: [], cwd: '' };
  }
  if (platform === 'win32' && isLocalAbsolutePath(trimmed, 'win32')) {
    if (/\.exe$/i.test(trimmed)) {
      return { ok: true, command: trimmed, args: [], cwd: '' };
    }
    if (/\.lnk$/i.test(trimmed)) {
      if (typeof readShortcutLink !== 'function') {
        return { ok: false, message: '无法解析该快捷方式指向的程序' };
      }
      let details;
      try { details = readShortcutLink(trimmed); }
      catch { return { ok: false, message: '无法解析该快捷方式指向的程序' }; }
      const resolvedTarget = typeof details?.target === 'string' ? details.target.trim() : '';
      if (!isLocalAbsolutePath(resolvedTarget, 'win32') || !/\.exe$/i.test(resolvedTarget)) {
        return { ok: false, message: '该快捷方式未指向可执行程序，无法直接拖入打开' };
      }
      const parsedArgs = parseShortcutArgs(details?.args || '');
      if (parsedArgs === null) {
        return { ok: false, message: '快捷方式参数格式不支持直接拖入打开' };
      }
      const cwd = typeof details?.cwd === 'string' && isLocalAbsolutePath(details.cwd, 'win32') ? details.cwd.trim() : '';
      return { ok: true, command: resolvedTarget, args: parsedArgs, cwd };
    }
  }
  return { ok: false, message: '该入口不支持直接拖入文件打开' };
}

module.exports = {
  normalizeDropPaths,
  isProtectedTrashPath,
  parseShortcutArgs,
  resolveOpenWithTarget,
};
