const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeDropPaths,
  isProtectedTrashPath,
  parseShortcutArgs,
  resolveOpenWithTarget,
} = require('../dock-drop');

test('normalizeDropPaths keeps unique local absolute paths, rejects control/URL inputs and enforces bounds', () => {
  const input = [
    'C:\\Users\\Demo\\a.txt',
    'c:/users/demo/a.txt',
    'D:\\Work\\中文 & File.md',
    '\\\\fileserver\\share\\doc.pdf',
    'https://example.com',
    'relative\\file.txt',
    'C:\\bad\npath.txt',
    '',
    null,
  ];
  assert.deepEqual(normalizeDropPaths(input, { platform: 'win32' }), [
    'C:\\Users\\Demo\\a.txt',
    'D:\\Work\\中文 & File.md',
    '\\\\fileserver\\share\\doc.pdf',
  ]);
  const many = Array.from({ length: 80 }, (_, i) => `C:\\Temp\\f-${i}.txt`);
  assert.equal(normalizeDropPaths(many, { platform: 'win32', limit: 32 }).length, 32);
});

test('isProtectedTrashPath blocks drive roots, system directories and core user roots while allowing normal files', () => {
  const options = {
    platform: 'win32',
    protectedDirs: [
      'C:\\Program Files',
      'C:\\Users\\Demo',
      'C:\\Users\\Demo\\Desktop',
      'C:\\Users\\Public\\Desktop',
      'C:\\Users\\Demo\\AppData\\Roaming\\lume-dock',
    ],
    systemRoots: ['C:\\Windows'],
  };
  for (const blocked of [
    'C:\\',
    'D:/',
    '\\\\server\\share',
    'C:\\Windows',
    'C:\\windows\\System32\\cmd.exe',
    'C:\\Program Files',
    'C:\\Users\\Demo',
    'C:\\Users\\Demo\\Desktop\\',
    'c:/users/public/desktop',
    'C:\\Users\\Demo\\AppData\\Roaming\\lume-dock',
    'https://example.com',
  ]) {
    assert.equal(isProtectedTrashPath(blocked, options), true, `${blocked} must be protected`);
  }
  for (const allowed of [
    'C:\\Users\\Demo\\Desktop\\draft.txt',
    'C:\\Users\\Demo\\Downloads\\archive.zip',
    'D:\\Projects\\old-folder',
    '\\\\server\\share\\docs\\note.md',
  ]) {
    assert.equal(isProtectedTrashPath(allowed, options), false, `${allowed} should be allowed`);
  }
});

test('parseShortcutArgs splits quoted arguments safely and rejects malformed input', () => {
  assert.deepEqual(parseShortcutArgs('--profile "My Work" -n'), ['--profile', 'My Work', '-n']);
  assert.deepEqual(parseShortcutArgs(''), []);
  assert.equal(parseShortcutArgs('--broken "unterminated'), null);
  assert.equal(parseShortcutArgs('bad\narg'), null);
});

test('resolveOpenWithTarget accepts executables, safe commands and .lnk pointing to .exe; rejects scripts and URLs', () => {
  assert.deepEqual(resolveOpenWithTarget('C:\\Tools\\Code.exe', { platform: 'win32' }), {
    ok: true, command: 'C:\\Tools\\Code.exe', args: [], cwd: '',
  });
  assert.deepEqual(resolveOpenWithTarget('notepad.exe', { platform: 'win32' }), {
    ok: true, command: 'notepad.exe', args: [], cwd: '',
  });

  const resolvedLnk = resolveOpenWithTarget('C:\\Desktop\\Editor.lnk', {
    platform: 'win32',
    readShortcutLink: () => ({ target: 'C:\\Apps\\Editor.exe', args: '--reuse-window "Main Workspace"', cwd: 'C:\\Apps' }),
  });
  assert.deepEqual(resolvedLnk, {
    ok: true,
    command: 'C:\\Apps\\Editor.exe',
    args: ['--reuse-window', 'Main Workspace'],
    cwd: 'C:\\Apps',
  });

  // Shortcuts pointing to batch scripts or URLs are rejected.
  assert.equal(resolveOpenWithTarget('C:\\Desktop\\Run.lnk', {
    platform: 'win32',
    readShortcutLink: () => ({ target: 'C:\\Tools\\run.bat', args: '' }),
  }).ok, false);

  for (const unsupported of [
    'https://example.com',
    'apps-folder:Microsoft.WindowsNotepad!App',
    'C:\\Tools\\script.bat',
    'C:\\Tools\\script.cmd',
    'C:\\Tools\\script.ps1',
    'C:\\Users\\Demo\\Downloads',
    'ms-settings:sound',
  ]) {
    assert.equal(resolveOpenWithTarget(unsupported, { platform: 'win32' }).ok, false, `${unsupported} must be rejected`);
  }
});
