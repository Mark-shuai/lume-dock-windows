const path = require('node:path');

function isLocalAbsolutePath(value, platform = process.platform) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096 || /[\x00-\x1f\x7f]/.test(value)) return false;
  const trimmed = value.trim();
  if (platform === 'win32') return /^(?:[a-z]:[\\/]|\\\\[^\\/]+[\\/][^\\/]+)/i.test(trimmed);
  return path.posix.isAbsolute(trimmed);
}

function canRevealTarget(target, { platform = process.platform } = {}) {
  if (!isLocalAbsolutePath(target, platform)) return false;
  const trimmed = target.trim();
  if (/^(?:apps-folder:|https?:|mailto:|ms-[a-z\d-]+:|file:)/i.test(trimmed)) return false;
  return true;
}

// Resolve a local file/folder path for "Show in Explorer". For .lnk shortcuts
// (including collected copies in userData/Shortcuts), prefer the real target
// when it exists locally, and fall back to the shortcut file itself.
function resolveRevealPath(target, { platform = process.platform, readShortcutLink = null, existsSync = null } = {}) {
  if (!canRevealTarget(target, { platform })) {
    return { ok: false, message: '该入口不是本地文件或文件夹，无法打开所在位置' };
  }
  const trimmed = target.trim();
  const exists = typeof existsSync === 'function' ? file => { try { return Boolean(existsSync(file)); } catch { return false; } } : () => true;

  if (platform === 'win32' && /\.lnk$/i.test(trimmed) && typeof readShortcutLink === 'function') {
    try {
      const details = readShortcutLink(trimmed);
      const linked = typeof details?.target === 'string' ? details.target.trim() : '';
      if (canRevealTarget(linked, { platform }) && exists(linked)) {
        return { ok: true, path: linked, resolvedFromShortcut: true };
      }
    } catch { /* Fall back to the shortcut itself when readable. */ }
  }

  if (!exists(trimmed)) {
    return { ok: false, message: '找不到该文件或文件夹，可能已被移动或删除' };
  }
  return { ok: true, path: trimmed, resolvedFromShortcut: false };
}

function buildDockContextMenuTemplate(descriptor, { platform = process.platform, onSelect = () => {} } = {}) {
  const kind = descriptor?.kind;
  const pick = action => () => onSelect(action);

  if (kind === 'separator') {
    return [{ label: '移除分隔线', click: pick('remove-separator') }];
  }
  if (kind === 'recycle-bin') {
    return [
      { label: '打开回收站', click: pick('open-recycle-bin') },
      { label: '清空回收站…', click: pick('empty-recycle-bin') },
      { type: 'separator' },
      { label: '更换图标…', click: pick('edit-icon') },
    ];
  }
  if (kind === 'apps') {
    return [
      { label: '打开全部应用', click: pick('open-apps') },
      { type: 'separator' },
      { label: '更换图标…', click: pick('edit-icon') },
    ];
  }
  if (kind === 'settings') {
    return [
      { label: '打开程序坞设置', click: pick('open-settings') },
      { type: 'separator' },
      { label: '更换图标…', click: pick('edit-icon') },
    ];
  }
  if (kind === 'item') {
    const target = typeof descriptor?.target === 'string' ? descriptor.target.trim() : '';
    const items = [
      { label: '打开', click: pick('open') },
    ];
    if (canRevealTarget(target, { platform })) {
      items.push({ label: platform === 'win32' ? '在资源管理器中显示' : '打开文件所在位置', click: pick('reveal') });
    }
    items.push(
      { type: 'separator' },
      { label: '更换图标…', click: pick('edit-icon') },
      { label: '取消固定', click: pick('unpin') },
    );
    return items;
  }
  return [];
}

module.exports = {
  canRevealTarget,
  resolveRevealPath,
  buildDockContextMenuTemplate,
};
