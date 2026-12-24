const { test } = require('node:test');
const assert = require('node:assert/strict');
const lrcSync = require('../renderer/lrc-sync.js');
const timeMachine = require('../renderer/config-timemachine.js');
const shareCard = require('../renderer/share-card.js');
const desktopWidgets = require('../renderer/desktop-widgets.js');

function makeMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

test('lrc-sync parses multi-timestamp LRC, strips metadata tags, interpolates position and locates active/next lines', () => {
  const raw = [
    '[ti:七里香]',
    '[ar:周杰伦]',
    '[00:12.500]雨下整夜 我的爱溢出就像雨水',
    '[00:01.20][00:20.00]窗外的麻雀 在电线杆上多嘴',
    '[00:05.5]你说这一句 很有夏天的感觉',
    '[00:08.00]   ',
  ].join('\n');

  const entries = lrcSync.parseLrc(raw);
  assert.equal(entries.length, 4);
  assert.deepEqual(entries.map((e) => e.timeMs), [1200, 5500, 12500, 20000]);
  assert.equal(entries[0].text, '窗外的麻雀 在电线杆上多嘴');
  assert.equal(entries[3].text, '窗外的麻雀 在电线杆上多嘴');

  // Playing interpolation + clamping to duration
  const playing = { active: true, status: 'Playing', positionMs: 5000, durationMs: 25000, sampledAtMs: 10000 };
  assert.equal(lrcSync.estimatePositionMs(playing, 11200), 6200);
  assert.equal(lrcSync.estimatePositionMs(playing, 50000), 25000);
  // Paused freezes position without drift
  const paused = { active: true, status: 'Paused', positionMs: 5000, durationMs: 25000, sampledAtMs: 10000 };
  assert.equal(lrcSync.estimatePositionMs(paused, 18000), 5000);
  assert.equal(lrcSync.estimatePositionMs({ active: false }, 18000), 0);

  // Active & upcoming line lookup
  assert.deepEqual(lrcSync.findActiveLine(entries, 300), {
    index: -1,
    current: '窗外的麻雀 在电线杆上多嘴',
    next: '你说这一句 很有夏天的感觉',
  });
  assert.deepEqual(lrcSync.findActiveLine(entries, 6200), {
    index: 1,
    current: '你说这一句 很有夏天的感觉',
    next: '雨下整夜 我的爱溢出就像雨水',
  });
  assert.deepEqual(lrcSync.findActiveLine(entries, 22000), {
    index: 3,
    current: '窗外的麻雀 在电线杆上多嘴',
    next: '',
  });
  assert.equal(lrcSync.formatTrackClock(125000), '2:05');
  assert.equal(lrcSync.formatTrackClock(0), '0:00');
});

test('lrc-sync caches lyrics per track and evicts oldest entries past 24 tracks', () => {
  const storage = makeMemoryStorage();
  for (let i = 0; i < 27; i++) {
    lrcSync.writeCachedLyrics(`Song ${i}`, 'Artist', {
      syncedLyrics: `[00:01.00]Line ${i}`,
      source: 'local',
    }, storage);
  }
  const map = JSON.parse(storage.getItem(lrcSync.LRC_CACHE_KEY));
  assert.equal(Object.keys(map).length, 24);
  const hit = lrcSync.readCachedLyrics('song 26', 'artist', storage);
  assert.ok(hit && hit.syncedLyrics.includes('Line 26'));
  assert.equal(lrcSync.readCachedLyrics('', '', storage), null);
});

test('config-timemachine deduplicates identical configs, strips oversized binary blobs, caps at 5 slots and removes cleanly', () => {
  const storage = makeMemoryStorage();
  const hugeImg = 'data:image/png;base64,' + 'A'.repeat(200_000);
  const first = timeMachine.recordSnapshot(
    { theme: 'dark', glassStyle: 'liquid', accentColor: '#38BDF8', dockBgImage: hugeImg },
    '初始液态玻璃',
    storage,
  );
  assert.equal(first.length, 1);
  assert.equal(first[0].settings.dockBgImage, '');

  // Identical settings fingerprint is deduplicated
  const dup = timeMachine.recordSnapshot(
    { accentColor: '#38BDF8', dockBgImage: '', glassStyle: 'liquid', theme: 'dark' },
    '重复快照',
    storage,
  );
  assert.equal(dup.length, 1);
  assert.equal(dup[0].label, '初始液态玻璃');

  // Rolling 5-slot cap
  for (let i = 1; i <= 6; i++) {
    timeMachine.recordSnapshot({ theme: i % 2 ? 'light' : 'dark', iconSize: 48 + i }, `快照 ${i}`, storage);
  }
  const listed = timeMachine.listSnapshots(storage);
  assert.equal(listed.length, timeMachine.MAX_SLOTS);
  assert.equal(listed[0].label, '快照 6');

  const afterRemove = timeMachine.removeSnapshot(listed[0].id, storage);
  assert.equal(afterRemove.length, 4);
  assert.match(timeMachine.formatSnapshotTime(Date.now(), 'zh-CN'), /^\d{1,2}月\d{1,2}日 \d{2}:\d{2}$/);
  assert.match(timeMachine.formatSnapshotTime(Date.now(), 'en-US'), /^\d{1,2}\/\d{1,2} \d{2}:\d{2}$/);
});

test('share-card builds showcase poster metadata and renders 1200x630 canvas safely', () => {
  const meta = shareCard.buildShareCardMeta(
    {
      theme: 'dark',
      glassStyle: 'liquid',
      glassTexture: 'custom',
      dockGradStart: '#38BDF8',
      dockGradEnd: '#A855F7',
      dockShape: 'shelf-3d',
      accentColor: '#00f5d4',
      iconReflection: true,
      topBar: true,
      topBarStyle: 'floating',
      dynamicIsland: true,
      desktopWidgets: true,
    },
    'LUME1:DEMO_CODE_1234',
    '  极光液态玻璃桌搭超长标题测试一二三四五六七八九十零一二三四五六七八九十  ',
  );
  assert.equal(meta.accent, '#00F5D4');
  assert.equal(meta.isLight, false);
  assert.equal(meta.bgA, '#38BDF8');
  assert.equal(meta.bgB, '#A855F7');
  assert.equal(meta.badges.length, 5);
  assert.ok(meta.badges.includes('Liquid Glass') && meta.badges.includes('3D Shelf'));
  assert.equal(meta.swatches.length, 5);
  assert.equal(meta.title.length, 32);

  // Mock minimal 2D Canvas context to verify 1200x630 drawing pipeline in Node
  const calls = [];
  const gradStub = { addColorStop: () => {} };
  const ctx = {
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub,
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    beginPath: () => {},
    moveTo: () => {},
    arcTo: () => {},
    arc: () => {},
    lineTo: () => {},
    closePath: () => {},
    fill: () => {},
    stroke: () => {},
    save: () => {},
    restore: () => {},
    fillText: (t) => calls.push(['fillText', t]),
    measureText: (t) => ({ width: String(t).length * 9 }),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,MOCK_POSTER_PNG',
  };
  const png = shareCard.renderShareCardCanvas(canvas, { theme: 'light', topBar: true, iconReflection: true }, 'LUME1:ABC', '极简浅色桌搭');
  assert.equal(canvas.width, 1200);
  assert.equal(canvas.height, 630);
  assert.equal(png, 'data:image/png;base64,MOCK_POSTER_PNG');
  assert.ok(calls.some((c) => c[0] === 'fillText' && String(c[1]).includes('LUME1:ABC')));
});

test('desktop-widgets 2.5 exports 7 widget cards (including media & pomo) and validates free coordinates', () => {
  assert.equal(desktopWidgets.CARD_IDS.length, 7);
  assert.ok(desktopWidgets.CARD_IDS.includes('media') && desktopWidgets.CARD_IDS.includes('pomo'));
  assert.equal(desktopWidgets.POMO_SYNC_KEY, 'lume-dock-pomo-state-v1');
  const norm = desktopWidgets.normalizeWidgetLayout({
    media: { x: 48, y: 384 },
    pomo: { x: 304, y: 32 },
    unknown: { x: 10, y: 10 },
  });
  assert.deepEqual(norm, { media: { x: 48, y: 384 }, pomo: { x: 304, y: 32 } });
});
