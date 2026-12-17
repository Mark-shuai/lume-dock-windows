const { test } = require('node:test');
const assert = require('node:assert/strict');
const { getLunarInfo, buildMonthGrid } = require('../renderer/lunar-calendar.js');

test('lunar calendar resolves Chinese lunar dates, festivals, and Eve accurately', () => {
  const springFestival = getLunarInfo(new Date(2026, 1, 17, 12)); // 2026-02-17 丙午年正月初一
  assert.equal(springFestival.month, '正月');
  assert.equal(springFestival.dayNum, 1);
  assert.equal(springFestival.dayText, '初一');
  assert.equal(springFestival.festival, '春节');
  assert.equal(springFestival.isFestival, true);

  const lunarEve = getLunarInfo(new Date(2026, 1, 16, 12)); // 2026-02-16 除夕
  assert.equal(lunarEve.festival, '除夕');

  const midAutumn = getLunarInfo(new Date(2026, 8, 25, 12)); // 2026-09-25 中秋
  assert.equal(midAutumn.month, '八月');
  assert.equal(midAutumn.dayNum, 15);
  assert.equal(midAutumn.festival, '中秋');

  const nationalDay = getLunarInfo(new Date(2026, 9, 1, 12)); // 2026-10-01 国庆
  assert.equal(nationalDay.festival, '国庆');
});

test('buildMonthGrid produces 42 Monday-first cells marking today and weekends', () => {
  const today = new Date(2026, 11, 17, 12);
  const grid = buildMonthGrid(2026, 11, today);
  assert.equal(grid.cells.length, 42);
  const todayCells = grid.cells.filter(c => c.isToday);
  assert.equal(todayCells.length, 1);
  assert.equal(todayCells[0].day, 17);
  assert.equal(todayCells[0].inMonth, true);
  assert.ok(todayCells[0].lunar.subLabel.length > 0);
  // Columns 5 & 6 of each row must be Saturday & Sunday
  assert.equal(grid.cells[5].isWeekend, true);
  assert.equal(grid.cells[6].isWeekend, true);
  assert.equal(grid.cells[0].isWeekend, false);
});
