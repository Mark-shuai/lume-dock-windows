const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeDisplayMode,
  describeDisplays,
  selectTargetDisplay,
} = require('../display-target');

const primary = {
  id: 100,
  label: 'Built-in Retina',
  scaleFactor: 1.5,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1032 },
};
const leftMonitor = {
  id: 200,
  label: 'Dell U2723QE',
  scaleFactor: 2,
  bounds: { x: -2560, y: 0, width: 2560, height: 1440 },
  workArea: { x: -2560, y: 0, width: 2560, height: 1400 },
};
const rightMonitor = {
  id: 300,
  label: '',
  scaleFactor: 1,
  bounds: { x: 1920, y: 0, width: 1920, height: 1080 },
  workArea: { x: 1920, y: 0, width: 1920, height: 1040 },
};

test('normalizeDisplayMode accepts primary, cursor and bounded numeric id keys only', () => {
  assert.equal(normalizeDisplayMode('primary'), 'primary');
  assert.equal(normalizeDisplayMode('cursor'), 'cursor');
  assert.equal(normalizeDisplayMode('id:2528732444'), 'id:2528732444');
  assert.equal(normalizeDisplayMode(' id:-42 '), 'id:-42');
  assert.equal(normalizeDisplayMode('id:abc'), 'primary');
  assert.equal(normalizeDisplayMode('id:123456789012345678901'), 'primary');
  assert.equal(normalizeDisplayMode('secondary'), 'primary');
  assert.equal(normalizeDisplayMode(null), 'primary');
  assert.equal(normalizeDisplayMode({}), 'primary');
});

test('describeDisplays puts primary first, orders secondary monitors by geometry and cleans labels', () => {
  const dirtyRight = { ...rightMonitor, label: 'LG\u0007 UltraFine\n' };
  const list = describeDisplays([dirtyRight, leftMonitor, primary], primary.id);
  assert.deepEqual(list.map(d => d.id), ['100', '200', '300']);
  assert.equal(list[0].primary, true);
  assert.equal(list[0].key, 'id:100');
  assert.equal(list[0].label, '显示器 1（主屏幕 · Built-in Retina · 1920×1080）');
  assert.equal(list[1].primary, false);
  assert.equal(list[1].label, '显示器 2（Dell U2723QE · 2560×1440）');
  assert.equal(list[2].label, '显示器 3（LG UltraFine · 1920×1080）');
});

test('selectTargetDisplay handles primary, specific monitor, unplug fallback and negative-x cursor tracking', () => {
  const displays = [primary, leftMonitor, rightMonitor];

  assert.equal(selectTargetDisplay({ mode: 'primary', displays, primaryDisplay: primary, cursorPoint: { x: -500, y: 500 } }).id, 100);
  assert.equal(selectTargetDisplay({ mode: 'id:200', displays, primaryDisplay: primary }).id, 200);
  assert.equal(selectTargetDisplay({ mode: 'id:999', displays, primaryDisplay: primary }).id, 100);

  // Cursor inside left negative-x monitor
  assert.equal(selectTargetDisplay({ mode: 'cursor', displays, primaryDisplay: primary, cursorPoint: { x: -1, y: 500 } }).id, 200);
  // Boundary x = 0 belongs to primary, x = 1920 belongs to rightMonitor
  assert.equal(selectTargetDisplay({ mode: 'cursor', displays, primaryDisplay: primary, cursorPoint: { x: 0, y: 500 } }).id, 100);
  assert.equal(selectTargetDisplay({ mode: 'cursor', displays, primaryDisplay: primary, cursorPoint: { x: 1920, y: 500 } }).id, 300);

  // Cursor outside all bounds keeps currentDisplayId if still connected, else primary
  assert.equal(selectTargetDisplay({ mode: 'cursor', displays, primaryDisplay: primary, cursorPoint: { x: 99999, y: 99999 }, currentDisplayId: '300' }).id, 300);
  assert.equal(selectTargetDisplay({ mode: 'cursor', displays: [primary], primaryDisplay: primary, cursorPoint: { x: 99999, y: 99999 }, currentDisplayId: '300' }).id, 100);
});
