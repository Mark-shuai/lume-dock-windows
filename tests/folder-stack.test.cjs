const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isLocalFolderPath, shouldIgnoreEntry, listFolderStack } = require('../folder-stack');

test('isLocalFolderPath accepts local paths and rejects URLs, protocols and control chars', () => {
  assert.equal(isLocalFolderPath('C:\\Users\\Demo\\Downloads'), true);
  assert.equal(isLocalFolderPath('/Users/demo/Downloads'), true);
  assert.equal(isLocalFolderPath('https://example.com'), false);
  assert.equal(isLocalFolderPath('ms-settings:sound'), false);
  assert.equal(isLocalFolderPath('apps-folder:Vendor.App'), false);
  assert.equal(isLocalFolderPath('C:\\Bad\nPath'), false);
  assert.equal(isLocalFolderPath(''), false);
});

test('shouldIgnoreEntry filters system noise and hidden files', () => {
  assert.equal(shouldIgnoreEntry('desktop.ini'), true);
  assert.equal(shouldIgnoreEntry('Thumbs.db'), true);
  assert.equal(shouldIgnoreEntry('.DS_Store'), true);
  assert.equal(shouldIgnoreEntry('~$budget.docx'), true);
  assert.equal(shouldIgnoreEntry('report.pdf'), false);
});

test('listFolderStack returns recent and name sorted entries, ignores noise and detects non-directories', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-stack-'));
  try {
    const subDir = path.join(root, 'Projects');
    const olderFile = path.join(root, 'alpha.txt');
    const newerFile = path.join(root, 'photo.png');
    const noiseFile = path.join(root, 'desktop.ini');
    const hiddenFile = path.join(root, '.hidden');
    fs.mkdirSync(subDir);
    fs.writeFileSync(olderFile, 'old');
    fs.writeFileSync(newerFile, 'new-image-bytes');
    fs.writeFileSync(noiseFile, 'noise');
    fs.writeFileSync(hiddenFile, 'hidden');
    const now = Date.now() / 1000;
    fs.utimesSync(olderFile, now - 300, now - 300);
    fs.utimesSync(subDir, now - 100, now - 100);
    fs.utimesSync(newerFile, now - 10, now - 10);

    const recent = await listFolderStack(root, { sort: 'recent', limit: 10 });
    assert.equal(recent.ok, true);
    assert.equal(recent.total, 3);
    assert.equal(recent.truncated, false);
    assert.deepEqual(recent.items.map(i => i.name), ['photo.png', 'Projects', 'alpha.txt']);
    assert.equal(recent.items[0].kind, 'image');
    assert.equal(recent.items[1].isDirectory, true);
    assert.equal(recent.items[1].kind, 'folder');

    const byName = await listFolderStack(root, { sort: 'name', limit: 2 });
    assert.equal(byName.ok, true);
    assert.equal(byName.truncated, true);
    assert.deepEqual(byName.items.map(i => i.name), ['Projects', 'alpha.txt']);

    const notDir = await listFolderStack(olderFile);
    assert.equal(notDir.ok, false);
    assert.equal(notDir.notDirectory, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
