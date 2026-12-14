const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  canRevealTarget,
  resolveRevealPath,
  buildDockContextMenuTemplate,
} = require('../dock-context-menu');

test('canRevealTarget allows local absolute paths and rejects URLs, UWP IDs and short commands', () => {
  for (const valid of ['C:\\Program Files\\App\\app.exe', 'D:/Docs/report.pdf', '\\\\server\\share\\file.txt']) {
    assert.equal(canRevealTarget(valid, { platform: 'win32' }), true, valid);
  }
  for (const invalid of [
    '', null, 'https://example.com', 'ms-calendar:', 'apps-folder:Vendor.App!Main',
    'wt.exe', 'notepad.exe', 'relative\\path.exe', 'C:\\bad\npath.exe',
  ]) {
    assert.equal(canRevealTarget(invalid, { platform: 'win32' }), false, String(invalid));
  }
});

test('resolveRevealPath prefers real .lnk target when present and falls back cleanly', () => {
  const existing = new Set(['C:\\Apps\\Editor.exe', 'C:\\Shortcuts\\Editor.lnk', 'C:\\Shortcuts\\BrokenTarget.lnk']);
  const existsSync = file => existing.has(file);

  const fromShortcut = resolveRevealPath('C:\\Shortcuts\\Editor.lnk', {
    platform: 'win32',
    existsSync,
    readShortcutLink: () => ({ target: 'C:\\Apps\\Editor.exe' }),
  });
  assert.deepEqual(fromShortcut, { ok: true, path: 'C:\\Apps\\Editor.exe', resolvedFromShortcut: true });

  const fallbackShortcut = resolveRevealPath('C:\\Shortcuts\\BrokenTarget.lnk', {
    platform: 'win32',
    existsSync,
    readShortcutLink: () => ({ target: 'C:\\Missing\\Gone.exe' }),
  });
  assert.deepEqual(fallbackShortcut, { ok: true, path: 'C:\\Shortcuts\\BrokenTarget.lnk', resolvedFromShortcut: false });

  const missingFile = resolveRevealPath('C:\\Missing\\File.exe', { platform: 'win32', existsSync });
  assert.equal(missingFile.ok, false);

  const url = resolveRevealPath('https://example.com', { platform: 'win32', existsSync });
  assert.equal(url.ok, false);
});

test('buildDockContextMenuTemplate constructs exact actions for all Dock entry types', () => {
  const picked = [];
  const collect = descriptor => {
    picked.length = 0;
    const template = buildDockContextMenuTemplate(descriptor, {
      platform: 'win32',
      onSelect: action => picked.push(action),
    });
    const labels = template.map(item => item.type === 'separator' ? '---' : item.label);
    for (const item of template) item.click?.();
    return { labels, actions: [...picked] };
  };

  assert.deepEqual(collect({ kind: 'item', target: 'C:\\Tools\\Code.exe' }), {
    labels: ['打开', '在资源管理器中显示', '---', '更换图标…', '取消固定'],
    actions: ['open', 'reveal', 'edit-icon', 'unpin'],
  });
  assert.deepEqual(collect({ kind: 'item', target: 'https://www.bing.com' }), {
    labels: ['打开', '---', '更换图标…', '取消固定'],
    actions: ['open', 'edit-icon', 'unpin'],
  });
  assert.deepEqual(collect({ kind: 'separator' }), {
    labels: ['移除分隔线'],
    actions: ['remove-separator'],
  });
  assert.deepEqual(collect({ kind: 'recycle-bin' }), {
    labels: ['打开回收站', '清空回收站…', '---', '更换图标…'],
    actions: ['open-recycle-bin', 'empty-recycle-bin', 'edit-icon'],
  });
  assert.deepEqual(collect({ kind: 'apps' }), {
    labels: ['打开全部应用', '---', '更换图标…'],
    actions: ['open-apps', 'edit-icon'],
  });
  assert.deepEqual(collect({ kind: 'settings' }), {
    labels: ['打开程序坞设置', '---', '更换图标…'],
    actions: ['open-settings', 'edit-icon'],
  });
  assert.deepEqual(collect({ kind: 'unknown' }), { labels: [], actions: [] });
});
