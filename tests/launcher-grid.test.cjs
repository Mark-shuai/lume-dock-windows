const test = require('node:test');
const assert = require('node:assert/strict');
const { describeAspectRatio, computeAspectGrid } = require('../renderer/launcher-grid.js');

test('describeAspectRatio classifies common landscape, ultrawide, and portrait displays', () => {
  assert.equal(describeAspectRatio(1920, 1080), '16:9');
  assert.equal(describeAspectRatio(2560, 1440), '16:9');
  assert.equal(describeAspectRatio(2560, 1600), '16:10');
  assert.equal(describeAspectRatio(3440, 1440), '21:9');
  assert.equal(describeAspectRatio(2560, 1080), '21:9');
  assert.equal(describeAspectRatio(3840, 1080), '32:9');
  assert.equal(describeAspectRatio(1024, 768), '4:3');
  assert.equal(describeAspectRatio(1080, 1920), '9:16');
});

test('computeAspectGrid scales grid columns proportionally for 16:9, 16:10, 21:9, and portrait screens', () => {
  const g16x9 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 48 });
  assert.equal(g16x9.aspectLabel, '16:9');
  assert.equal(g16x9.rows, 5);
  assert.equal(g16x9.cols, 9);
  assert.equal(g16x9.pageSize, 45);
  assert.ok(Math.abs(g16x9.cellWidth / g16x9.cellHeight - 1) < 0.2, '16:9 cells should stay near-square');

  const g16x10 = computeAspectGrid({ gridWidth: 1720, gridHeight: 980, screenWidth: 1920, screenHeight: 1200, iconScale: 48 });
  assert.equal(g16x10.aspectLabel, '16:10');
  assert.equal(g16x10.cols, 8);
  assert.equal(g16x10.rows, 5);

  const g21x9 = computeAspectGrid({ gridWidth: 2360, gridHeight: 860, screenWidth: 2560, screenHeight: 1080, iconScale: 48 });
  assert.equal(g21x9.aspectLabel, '21:9');
  assert.equal(g21x9.rows, 5);
  assert.equal(g21x9.cols, 12);
  assert.ok(g21x9.cols > g16x9.cols, '21:9 ultrawide should allocate more columns than 16:9');

  const portrait = computeAspectGrid({ gridWidth: 960, gridHeight: 1620, screenWidth: 1080, screenHeight: 1920, iconScale: 48 });
  assert.equal(portrait.aspectLabel, '9:16');
  assert.ok(portrait.rows > portrait.cols, 'portrait display should have more rows than columns');
});

test('computeAspectGrid supports 20%–80% monotonic icon scaling and custom column/row overrides', () => {
  const s20 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 20 });
  const s50 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 50 });
  const s80 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 80 });
  assert.equal(s20.scalePct, 20);
  assert.equal(s80.scalePct, 80);
  assert.ok(s20.iconPx < s50.iconPx && s50.iconPx < s80.iconPx, `icon size must grow monotonically: ${s20.iconPx} < ${s50.iconPx} < ${s80.iconPx}`);
  assert.ok(s80.iconPx <= s80.cellHeight - 24, '80% scaled icon still leaves safe room for app label');

  const clampedLow = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, iconScale: 5 });
  const clampedHigh = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, iconScale: 150 });
  assert.equal(clampedLow.scalePct, 20);
  assert.equal(clampedHigh.scalePct, 80);

  const custom = computeAspectGrid({ gridWidth: 1200, gridHeight: 720, gridMode: 'custom', cols: 6, rows: 3, iconScale: 60 });
  assert.equal(custom.cols, 6);
  assert.equal(custom.rows, 3);
  assert.equal(custom.pageSize, 18);
});

test('computeAspectGrid compact density packs more icons per page with safe icon/label clearance', () => {
  const std16x9 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 48, density: 'standard' });
  const cmp16x9 = computeAspectGrid({ gridWidth: 1720, gridHeight: 860, screenWidth: 1920, screenHeight: 1080, iconScale: 48, density: 'compact' });
  assert.equal(cmp16x9.density, 'compact');
  assert.ok(cmp16x9.rows > std16x9.rows, `compact rows (${cmp16x9.rows}) should exceed standard (${std16x9.rows})`);
  assert.ok(cmp16x9.cols >= std16x9.cols, `compact cols (${cmp16x9.cols}) should be >= standard (${std16x9.cols})`);
  assert.ok(cmp16x9.pageSize > std16x9.pageSize * 1.5, `compact pageSize (${cmp16x9.pageSize}) should pack far more items than standard (${std16x9.pageSize})`);
  assert.ok(cmp16x9.iconPx >= 20 && cmp16x9.iconPx <= cmp16x9.cellHeight - 22, 'compact icon stays visible with safe label room');

  const stdPort = computeAspectGrid({ gridWidth: 960, gridHeight: 1620, screenWidth: 1080, screenHeight: 1920, iconScale: 48, density: 'standard' });
  const cmpPort = computeAspectGrid({ gridWidth: 960, gridHeight: 1620, screenWidth: 1080, screenHeight: 1920, iconScale: 48, density: 'compact' });
  assert.ok(cmpPort.pageSize > stdPort.pageSize, 'compact density also increases capacity on portrait screens');
});
