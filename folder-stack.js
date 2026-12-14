const fs = require('node:fs');
const path = require('node:path');

const MAX_SCAN_ENTRIES = 200;
const IGNORED_NAMES = new Set(['desktop.ini', 'thumbs.db', '.ds_store']);

const EXT_KIND = new Map([
  ['.png', 'image'], ['.jpg', 'image'], ['.jpeg', 'image'], ['.webp', 'image'], ['.gif', 'image'], ['.svg', 'image'], ['.bmp', 'image'], ['.heic', 'image'], ['.ico', 'image'],
  ['.pdf', 'pdf'],
  ['.zip', 'archive'], ['.7z', 'archive'], ['.rar', 'archive'], ['.tar', 'archive'], ['.gz', 'archive'], ['.xz', 'archive'],
  ['.mp3', 'audio'], ['.wav', 'audio'], ['.flac', 'audio'], ['.m4a', 'audio'], ['.ogg', 'audio'], ['.aac', 'audio'],
  ['.mp4', 'video'], ['.mkv', 'video'], ['.mov', 'video'], ['.avi', 'video'], ['.webm', 'video'],
  ['.js', 'code'], ['.ts', 'code'], ['.jsx', 'code'], ['.tsx', 'code'], ['.json', 'code'], ['.html', 'code'], ['.css', 'code'], ['.py', 'code'], ['.ps1', 'code'], ['.sh', 'code'], ['.md', 'code'], ['.yml', 'code'], ['.yaml', 'code'], ['.c', 'code'], ['.cpp', 'code'], ['.go', 'code'], ['.rs', 'code'], ['.java', 'code'],
  ['.doc', 'doc'], ['.docx', 'doc'], ['.xls', 'doc'], ['.xlsx', 'doc'], ['.ppt', 'doc'], ['.pptx', 'doc'], ['.txt', 'doc'], ['.rtf', 'doc'], ['.csv', 'doc'],
  ['.exe', 'app'], ['.msi', 'app'], ['.lnk', 'app'], ['.appref-ms', 'app'],
]);

function isLocalFolderPath(target) {
  if (typeof target !== 'string') return false;
  const trimmed = target.trim();
  if (!trimmed || trimmed.length > 4096 || /[\x00-\x1f\x7f]/.test(trimmed)) return false;
  if (/^(?:https?|mailto|file|ms-[a-z0-9-]+|apps-folder|javascript|data|vbscript):/i.test(trimmed)) return false;
  return /^(?:[a-z]:[\\/]|\/)/i.test(trimmed);
}

function shouldIgnoreEntry(name) {
  if (typeof name !== 'string' || !name) return true;
  if (name.startsWith('.') || name.startsWith('~$')) return true;
  return IGNORED_NAMES.has(name.toLowerCase());
}

function classifyKind(ext, isDirectory) {
  if (isDirectory) return 'folder';
  return EXT_KIND.get(String(ext || '').toLowerCase()) || 'file';
}

async function listFolderStack(target, { sort = 'recent', limit = 48 } = {}, fsPromises = fs.promises) {
  if (!isLocalFolderPath(target)) {
    return { ok: false, notDirectory: true, message: '不是本地文件夹路径' };
  }
  const cleanTarget = target.trim();
  let rootStat;
  try {
    rootStat = await fsPromises.stat(cleanTarget);
  } catch {
    return { ok: false, notDirectory: true, message: '找不到该文件夹' };
  }
  if (!rootStat?.isDirectory?.()) {
    return { ok: false, notDirectory: true, message: '目标不是文件夹' };
  }

  let dirents;
  try {
    dirents = await fsPromises.readdir(cleanTarget, { withFileTypes: true });
  } catch {
    return { ok: false, notDirectory: false, message: '无法读取文件夹内容' };
  }

  const visible = dirents.filter(entry => entry && !shouldIgnoreEntry(entry.name));
  const total = visible.length;
  const sample = visible.slice(0, MAX_SCAN_ENTRIES);
  const pathLib = /^[a-z]:[\\/]/i.test(cleanTarget) ? path.win32 : path;

  const detailed = (await Promise.all(sample.map(async (entry) => {
    const fullPath = pathLib.join(cleanTarget, entry.name);
    let isDirectory = Boolean(entry.isDirectory?.());
    let size = 0;
    let mtimeMs = 0;
    try {
      const info = await fsPromises.stat(fullPath);
      if (info) {
        isDirectory = Boolean(info.isDirectory?.());
        size = Number.isFinite(info.size) && info.size >= 0 ? info.size : 0;
        mtimeMs = Number.isFinite(info.mtimeMs) ? info.mtimeMs : 0;
      }
    } catch {
      return null;
    }
    const ext = isDirectory ? '' : pathLib.extname(entry.name).toLowerCase();
    return {
      name: entry.name,
      path: fullPath,
      isDirectory,
      ext,
      kind: classifyKind(ext, isDirectory),
      size,
      mtimeMs,
    };
  }))).filter(Boolean);

  const normalizedSort = sort === 'name' ? 'name' : 'recent';
  if (normalizedSort === 'name') {
    detailed.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
    });
  } else {
    detailed.sort((a, b) => {
      if (b.mtimeMs !== a.mtimeMs) return b.mtimeMs - a.mtimeMs;
      return a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' });
    });
  }

  const safeLimit = Math.max(1, Math.min(80, Math.floor(Number(limit) || 48)));
  const items = detailed.slice(0, safeLimit);
  return {
    ok: true,
    path: cleanTarget,
    sort: normalizedSort,
    total,
    truncated: total > items.length,
    items,
  };
}

module.exports = {
  isLocalFolderPath,
  shouldIgnoreEntry,
  classifyKind,
  listFolderStack,
};
