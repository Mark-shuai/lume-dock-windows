const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeThemeCode } = require('../renderer/theme-share.js');
const { CATEGORIES, CURATED_THEMES, filterGalleryThemes } = require('../renderer/theme-gallery.js');

test('built-in theme gallery exposes 6 categories (incl. community) and 12 valid LUME1 curated themes', () => {
  assert.equal(CATEGORIES.length, 6);
  assert.equal(CURATED_THEMES.length, 12);
  const ids = new Set();
  for (const theme of CURATED_THEMES) {
    assert.ok(theme.id && !ids.has(theme.id), `duplicate or empty theme id: ${theme.id}`);
    ids.add(theme.id);
    assert.ok(theme.code.startsWith('LUME1:'), `${theme.id} generates LUME1 code`);
    const decoded = decodeThemeCode(theme.code);
    assert.equal(decoded.ok, true, `${theme.id} share code decodes cleanly`);
    assert.ok(decoded.count >= 6, `${theme.id} encodes meaningful visual patch`);
  }
});

test('filterGalleryThemes filters by category and Chinese/English keywords cleanly', () => {
  assert.equal(filterGalleryThemes('all', '').length, 12);
  const cyber = filterGalleryThemes('cyber', '');
  assert.ok(cyber.length >= 2 && cyber.every(t => t.category === 'cyber'));
  const classic3d = filterGalleryThemes('classic3d', '');
  assert.ok(classic3d.length >= 2 && classic3d.every(t => t.category === 'classic3d'));
  const hits3d = filterGalleryThemes('all', '3D');
  assert.ok(hits3d.some(t => t.id === 'nexus-3d-crystal'));
  const hitsNarrow = filterGalleryThemes('office', '拿铁');
  assert.equal(hitsNarrow.length, 1);
  assert.equal(hitsNarrow[0].id, 'warm-latte-paper');
  assert.equal(filterGalleryThemes('minimal', '不存在的词').length, 0);
});
