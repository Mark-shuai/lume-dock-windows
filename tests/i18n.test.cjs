const { test } = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../renderer/i18n');

test('resolveLocale handles explicit zh-CN, en-US, system detection, and safe fallback', () => {
  assert.equal(i18n.normalizeLanguagePref('zh-CN'), 'zh-CN');
  assert.equal(i18n.normalizeLanguagePref('en-US'), 'en-US');
  assert.equal(i18n.normalizeLanguagePref('system'), 'system');
  assert.equal(i18n.normalizeLanguagePref('invalid'), 'zh-CN');

  assert.equal(i18n.resolveLocale('zh-CN', 'en-US'), 'zh-CN');
  assert.equal(i18n.resolveLocale('en-US', 'zh-CN'), 'en-US');
  assert.equal(i18n.resolveLocale('system', 'zh-CN'), 'zh-CN');
  assert.equal(i18n.resolveLocale('system', 'zh-TW'), 'zh-CN');
  assert.equal(i18n.resolveLocale('system', 'en-GB'), 'en-US');
  assert.equal(i18n.resolveLocale('system', 'ja-JP'), 'en-US');
});

test('t() formats zh-CN and en-US templates cleanly with interpolation and fallback', () => {
  assert.equal(i18n.t('dock.recycleBinCount', { count: 4 }, 'zh-CN'), '回收站（4）');
  assert.equal(i18n.t('dock.recycleBinCount', { count: 4 }, 'en-US'), 'Recycle Bin (4)');
  assert.equal(i18n.t('dock.statusPinned', { count: 7 }, 'en-US'), '7 pinned');
  assert.equal(i18n.t('unknown.key', {}, 'en-US'), 'unknown.key');
  // Every zh-CN key must also exist in en-US
  for (const key of Object.keys(i18n.STRINGS['zh-CN'])) {
    assert.equal(typeof i18n.STRINGS['en-US'][key], 'string', `missing en-US key: ${key}`);
  }
});
