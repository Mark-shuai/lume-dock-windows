const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAccelerator, parseSemver, compareSemver, isSafeReleaseUrl, checkLatestRelease, RELEASES_PAGE } = require('../update-check');

test('normalizeAccelerator accepts safe modifier+key combos, empty disable, and rejects bare or malformed keys', () => {
  assert.equal(normalizeAccelerator(''), '');
  assert.equal(normalizeAccelerator('ctrl+alt+space'), 'CommandOrControl+Alt+Space');
  assert.equal(normalizeAccelerator('Alt+q'), 'Alt+Q');
  assert.equal(normalizeAccelerator('Ctrl+Shift+f12'), 'CommandOrControl+Shift+F12');
  assert.equal(normalizeAccelerator('Space', null), null);
  assert.equal(normalizeAccelerator('Alt+Alt+A', null), null);
  assert.equal(normalizeAccelerator('A', null), null);
  assert.equal(normalizeAccelerator('Ctrl+Delete', null), null);
});

test('semver parser, comparator and release URL validator stay strict', () => {
  assert.deepEqual(parseSemver('v0.12.17'), [0, 12, 17]);
  assert.equal(compareSemver('0.12.17', '0.12.16'), 1);
  assert.equal(compareSemver('0.12.16', '0.12.16'), 0);
  assert.equal(compareSemver('0.12.15', '0.12.16'), -1);
  assert.equal(isSafeReleaseUrl('https://github.com/Mark-shuai/lume-dock-windows/releases/tag/v0.12.17'), true);
  assert.equal(isSafeReleaseUrl('https://evil.example/releases/tag/v1.0.0'), false);
  assert.equal(isSafeReleaseUrl('javascript:alert(1)'), false);
});

test('checkLatestRelease detects newer releases, sanitizes foreign URLs and handles network errors gracefully', async () => {
  const newer = await checkLatestRelease({
    currentVersion: '0.12.16',
    fetchJson: async () => ({
      tag_name: 'v0.12.17',
      html_url: 'https://github.com/Mark-shuai/lume-dock-windows/releases/tag/v0.12.17',
      published_at: '2026-12-14T10:00:00Z',
    }),
  });
  assert.equal(newer.ok, true);
  assert.equal(newer.hasUpdate, true);
  assert.equal(newer.latestVersion, '0.12.17');

  const untrustedUrl = await checkLatestRelease({
    currentVersion: '0.12.17',
    fetchJson: async () => ({ tag_name: 'v0.12.17', html_url: 'https://evil.example/phish' }),
  });
  assert.equal(untrustedUrl.ok, true);
  assert.equal(untrustedUrl.hasUpdate, false);
  assert.equal(untrustedUrl.releaseUrl, RELEASES_PAGE);

  const failed = await checkLatestRelease({
    currentVersion: '0.12.17',
    fetchJson: async () => { throw new Error('offline'); },
  });
  assert.equal(failed.ok, false);
  assert.match(failed.message, /offline/);
});
