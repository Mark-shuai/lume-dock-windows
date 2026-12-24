const test = require('node:test');
const assert = require('node:assert/strict');
const wsScenes = require('../renderer/workspace-scenes.js');
const quickTools = require('../renderer/quick-tools.js');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('workspace-scenes CRUD sanitizes targets, clamps ratio, caps at 8 scenes, and formats labels', () => {
  const storage = makeMemoryStorage();
  assert.deepEqual(wsScenes.listScenes(storage), []);

  const first = wsScenes.upsertScene({
    name: '全栈写码',
    layoutId: 'code-browse',
    ratio: 95, // clamped to 80
    targets: [
      'C:\\Apps\\Code.exe',
      'javascript:alert(1)', // stripped
      'C:\\Apps\\Chrome.exe',
      'C:\\Apps\\Code.exe', // deduplicated
      'C:\\Apps\\WT.exe',
      'C:\\Apps\\Notion.exe',
      'C:\\Apps\\Extra5.exe', // capped at 4
    ],
  }, storage);
  assert.equal(first.length, 1);
  assert.equal(first[0].ratio, 80);
  assert.deepEqual(first[0].targets, [
    'C:\\Apps\\Code.exe',
    'C:\\Apps\\Chrome.exe',
    'C:\\Apps\\WT.exe',
    'C:\\Apps\\Notion.exe',
  ]);

  // Update same scene by id
  const updated = wsScenes.upsertScene({
    id: first[0].id,
    name: '全栈写码 Pro',
    layoutId: 'ultrawide-3',
    ratio: 30, // clamped to 40
    targets: ['C:\\Apps\\Code.exe'],
  }, storage);
  assert.equal(updated.length, 1);
  assert.equal(updated[0].name, '全栈写码 Pro');
  assert.equal(updated[0].layoutId, 'ultrawide-3');
  assert.equal(updated[0].ratio, 40);

  // Add 10 scenes -> capped at MAX_SCENES (8)
  for (let i = 0; i < 10; i++) {
    wsScenes.upsertScene({
      name: `场景 ${i}`,
      layoutId: 'quad',
      targets: [`C:\\Apps\\App${i}.exe`],
    }, storage);
  }
  const list = wsScenes.listScenes(storage);
  assert.equal(list.length, wsScenes.MAX_SCENES);

  // Remove first scene
  const afterRemove = wsScenes.removeScene(list[0].id, storage);
  assert.equal(afterRemove.length, wsScenes.MAX_SCENES - 1);
  assert.equal(wsScenes.layoutLabel('ultrawide-3', false), '带鱼屏 25/50/25');
  assert.equal(wsScenes.layoutLabel('ultrawide-3', true), 'Ultrawide 25/50/25');
});

test('quick-tools v0.32.0 handles offline JSON formatter/minifier, Regex tester, audio switcher, scene runner & presentation shield', () => {
  // JSON formatter
  const jsonRes = quickTools.resolveQuickTools('json {"a":1,"b":[2,3]}');
  assert.equal(jsonRes.hasResults, true);
  assert.equal(jsonRes.actions[0].badge, 'JSON');
  assert.equal(jsonRes.actions[0].action, 'copy-text');
  assert.equal(jsonRes.actions[0].copyText, '{\n  "a": 1,\n  "b": [\n    2,\n    3\n  ]\n}');

  // JSON minifier
  const minRes = quickTools.resolveQuickTools('jsonmin { "x": 42, "ok": true }');
  assert.equal(minRes.actions[0].copyText, '{"x":42,"ok":true}');

  // Invalid JSON reports clear syntax hint without throwing
  const badJson = quickTools.resolveQuickTools('json {bad}');
  assert.equal(badJson.actions[0].action, 'noop');
  assert.match(badJson.actions[0].title, /语法有误/);

  // Regex tester (matches + capture groups + invalid regex guard)
  const reRes = quickTools.resolveQuickTools('re /([a-z]+)(\\d+)/g foo12 bar34');
  assert.equal(reRes.actions[0].badge, 'REG');
  assert.equal(reRes.actions[0].action, 'copy-text');
  assert.match(reRes.actions[0].title, /命中 2 项/);
  assert.equal(reRes.actions[0].copyText, 'foo12 | bar34');
  const badRe = quickTools.resolveQuickTools('re /[unclosed/ abc');
  assert.equal(badRe.actions[0].action, 'noop');

  // Audio device switcher query trigger
  const audioQ = quickTools.resolveQuickTools('耳机 sony');
  assert.equal(audioQ.audioMode, true);
  assert.equal(audioQ.audioQuery, 'sony');
  assert.equal(quickTools.resolveQuickTools('audio').audioMode, true);

  // Workspace scene runner query
  const scenes = [
    { id: 's1', name: '全栈写码', layoutId: 'code-browse', ratio: 65, targets: ['C:\\Code.exe', 'C:\\Chrome.exe'] },
    { id: 's2', name: '影音剪辑', layoutId: 'ultrawide-3', ratio: 50, targets: ['C:\\PR.exe'] },
  ];
  const sceneRes = quickTools.resolveQuickTools('场景 写码', { workspaceScenes: scenes });
  assert.equal(sceneRes.actions.length, 1);
  assert.equal(sceneRes.actions[0].action, 'run-workspace-scene');
  assert.equal(sceneRes.actions[0].sceneName, '全栈写码');
  assert.deepEqual(sceneRes.actions[0].sceneTargets, ['C:\\Code.exe', 'C:\\Chrome.exe']);

  // Presentation / Recording shield command
  const shieldRes = quickTools.resolveQuickTools('演示');
  assert.ok(shieldRes.actions.some(a => a.action === 'toggle-presentation-mode'), '演示 matches Presentation Shield');
  const shieldEn = quickTools.resolveQuickTools('shield');
  assert.ok(shieldEn.actions.some(a => a.action === 'toggle-presentation-mode'), 'shield matches Presentation Shield');
});
