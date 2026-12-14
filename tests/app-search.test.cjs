const { test } = require('node:test');
const assert = require('node:assert/strict');
const { indexNames, prepareQuery, score, usageBoost } = require('../renderer/app-search');
const match = (names, query) => score(indexNames(names), prepareQuery(query));

test('search ranks exact, prefix, word start, substring, acronym and compact subsequence', () => {
  const names = ['VSC', 'VSCodium', 'Launch VSC', 'AVSCopy', 'Visual Studio Code', 'Visual Scape'];
  const scores = names.map(name => match([name], 'vsc'));
  for (let i = 1; i < scores.length; i++) assert.ok(scores[i - 1] > scores[i], `${names[i - 1]} should precede ${names[i]}`);
  assert.ok(scores.at(-1) >= 0);
  assert.ok(match(['Google Chrome'], 'gchr') >= 0);
  assert.ok(match(['WindowsTerminal'], 'wt') >= 0, 'camel-case word boundaries');
  assert.ok(match(['Visual Studio Code'], 'vs') >= 0, 'two-letter acronym');
});

test('normalization, literal punctuation and Chinese queries stay predictable', () => {
  assert.ok(match(['Visual Studio Code'], ' ＶＳＣ ') >= 0);
  assert.ok(match(['Notepad++'], '++') >= 0);
  assert.ok(match(['微信'], '微信') > match(['微信开发者工具'], '微信'));
  assert.ok(match(['腾讯会议'], '会议') >= 0);
  assert.equal(match(['腾讯视频会议'], '腾讯会议'), -1, 'Chinese is not a fuzzy subsequence');
  assert.equal(match(['Visual Studio Code'], 'vc'), -1, 'two-letter scattered coincidence is rejected');
  assert.equal(match(['Visual Studio Code'], 'vxsc'), -1);
  assert.equal(match(['a' + 'x'.repeat(100) + 'bc'], 'abc'), -1, 'spread-out coincidence is rejected');
  assert.equal(match(['Steam'], '.*'), -1, 'query is text, never a regular expression');
  assert.equal(match(['Steam'], ''), 0);
});

test('all query tokens must match aliases and indexes are reusable without mutation', () => {
  const index = indexNames(['Visual Studio Code', '代码编辑器']);
  const before = JSON.stringify(index);
  assert.ok(score(index, prepareQuery('code 代码')) >= 0);
  assert.ok(score(index, prepareQuery('studio visual')) >= 0);
  assert.equal(score(index, prepareQuery('studio missing')), -1);
  assert.ok(score(index, prepareQuery('vsc')) >= 0);
  assert.equal(JSON.stringify(index), before);
  assert.equal(match(['Visual Studio', 'Code Viewer'], 'vsc'), -1, 'fuzzy letters cannot span unrelated aliases');
});

test('Chinese pinyin initials, full pinyin, polyphones, mixed CJK/ASCII and ranking stay accurate', () => {
  // Exact full pinyin > prefix full pinyin > mid-name full pinyin; same hierarchy for initials.
  assert.ok(match(['微信'], 'weixin') > match(['微信开发者工具'], 'weixin'));
  assert.ok(match(['微信开发者工具'], 'weixin') > match(['企业微信'], 'weixin'));
  assert.ok(match(['企业微信'], 'weixin') >= 0);
  assert.ok(match(['微信'], 'wx') > match(['微信开发者工具'], 'wx'));
  assert.ok(match(['微信开发者工具'], 'wx') > match(['企业微信'], 'wx'));
  assert.ok(match(['企业微信'], 'wx') >= 0);
  assert.ok(match(['微信'], 'weix') > match(['微信开发者工具'], 'weix'));

  // Polyphones and ü/u variants in real Chinese app names.
  for (const [name, queries] of [
    ['网易云音乐', ['wyyyy', 'wyyyl', 'wyy', 'wangyiyun', 'wangyiyunyinyue', 'wangyy', 'yinyue']],
    ['腾讯会议', ['txhy', 'tengxun', 'tengxunhuiyi', 'txhuiyi', 'huiyi', 'hy']],
    ['高德地图', ['gddt', 'gaode', 'ditu', 'gaodeditu']],
    ['火绒安全', ['hraq', 'huorong']],
    ['番茄时钟', ['fqsz', 'fanqie', 'shizhong']],
    ['绿色软件', ['lsrj', 'lvse', 'luse', 'lvseruanjian']],
    ['命令行', ['mlx', 'minglingxing']],
    ['注册表编辑器', ['zcbbjq', 'zhucebiao']],
    ['计算器', ['jsq', 'jisuanqi']],
    ['截图工具', ['jtgj', 'jietu']],
    ['飞书', ['fs', 'feishu']],
    ['钉钉', ['dd', 'dingding']],
    ['芒果TV', ['mgtv', 'mangguotv', 'mangguo']],
    ['微软Edge', ['wre', 'wredge', 'weiruan', 'weiruanedge']],
    ['微信PC版', ['wxpc', 'wxpcb', 'weixinpc']],
  ]) {
    for (const query of queries) {
      assert.ok(match([name], query) >= 0, `${name} should match "${query}"`);
    }
  }

  // Multi-token mixed English + pinyin alias search without mutating the index.
  const index = indexNames(['Visual Studio Code', '代码编辑器']);
  const before = JSON.stringify(index);
  assert.ok(score(index, prepareQuery('code dmbjq')) >= 0);
  assert.ok(score(index, prepareQuery('daima vsc')) >= 0);
  assert.equal(JSON.stringify(index), before);

  // Conservative noise guards: no 1-letter pinyin flood, no character skipping, no mid-syllable slice.
  assert.equal(match(['微信'], 'w'), -1, 'single ASCII letter does not trigger pinyin matching');
  assert.equal(match(['腾讯视频会议'], 'txhy'), -1, 'pinyin initials do not skip intermediate characters');
  assert.equal(match(['微信'], 'eix'), -1, 'pinyin never matches mid-syllable slices');
  assert.equal(match(['百度网盘'], 'du'), -1, 'short 2-letter query does not match a single mid-name character');
});

test('usageBoost is bounded, monotonic and never overrides stronger match tiers', () => {
  assert.equal(usageBoost(0), 0);
  assert.equal(usageBoost(-5, -1), 0);
  assert.ok(usageBoost(1, 5) > 0);
  assert.ok(usageBoost(10, 0) > usageBoost(1, 0));
  assert.ok(usageBoost(1, 0) > usageBoost(1, 10));
  assert.equal(usageBoost(999999, 0), 35, 'boost is strictly capped');
  // Even max usage boost cannot let a prefix match beat an exact match.
  assert.ok(match(['微信'], '微信') > match(['微信开发者工具'], '微信') + usageBoost(9999, 0));
  assert.ok(match(['微信'], 'weixin') > match(['微信开发者工具'], 'weixin') + usageBoost(9999, 0));
});
