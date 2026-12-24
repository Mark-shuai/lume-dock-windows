const { test } = require('node:test');
const assert = require('node:assert/strict');
const { evaluateMath, matchWebUrl, matchSystemCommands, resolveQuickTools } = require('../renderer/quick-tools');

test('evaluateMath safely computes arithmetic, parentheses, powers and full-width punctuation without eval', () => {
  assert.equal(evaluateMath('128 * 1.5').formatted, '192');
  assert.equal(evaluateMath('(12 + 8) / 4').formatted, '5');
  assert.equal(evaluateMath('0.1 + 0.2').formatted, '0.3');
  assert.equal(evaluateMath('2^10').formatted, '1024');
  assert.equal(evaluateMath('（１２＋８）×３÷２').formatted, '30');
  assert.equal(evaluateMath('= 42').formatted, '42');
  assert.equal(evaluateMath('-5 + 12').formatted, '7');
  assert.equal(evaluateMath('10 % 3').formatted, '1');
});

test('evaluateMath rejects plain numbers, division by zero, unsafe text and huge exponents', () => {
  assert.equal(evaluateMath('360'), null);
  assert.equal(evaluateMath('7-zip'), null);
  assert.equal(evaluateMath('1 / 0'), null);
  assert.equal(evaluateMath('10 % 0'), null);
  assert.equal(evaluateMath('2^999999'), null);
  assert.equal(evaluateMath('process.exit(1)'), null);
  assert.equal(evaluateMath('((1+2)'), null);
  assert.equal(evaluateMath('1 + '.repeat(40) + '1'), null);
});

test('matchWebUrl accepts http/https URLs only and rejects dangerous schemes', () => {
  assert.equal(matchWebUrl('https://github.com/Mark-shuai').target, 'https://github.com/Mark-shuai');
  assert.equal(matchWebUrl('http://localhost:3000').target, 'http://localhost:3000/');
  assert.equal(matchWebUrl('javascript:alert(1)'), null);
  assert.equal(matchWebUrl('file:///etc/passwd'), null);
  assert.equal(matchWebUrl('not a url'), null);
});

test('matchSystemCommands matches Chinese, pinyin initials and English system commands cleanly', () => {
  assert.equal(matchSystemCommands('rwglq')[0].target, 'taskmgr.exe');
  assert.equal(matchSystemCommands('任务管理器')[0].target, 'taskmgr.exe');
  assert.equal(matchSystemCommands('wifi')[0].target, 'ms-settings:network-wifi');
  assert.equal(matchSystemCommands('蓝牙')[0].target, 'ms-settings:bluetooth');
  assert.equal(matchSystemCommands('cxwsz')[0].action, 'open-settings');
  assert.deepEqual(matchSystemCommands('a'), []);
  assert.deepEqual(matchSystemCommands('zzzzz'), []);
  assert.equal(resolveQuickTools('128*2').calc.formatted, '256');
  assert.equal(resolveQuickTools('128*2').actions.length, 0);
  assert.equal(matchSystemCommands('rwst')[0].action, 'open-task-view');
  assert.equal(matchSystemCommands('截图')[0].target, 'ms-screenclip:');
  assert.equal(matchSystemCommands('关机')[0].target, 'lume-action:shutdown');
  assert.equal(matchSystemCommands('gj')[0].target, 'lume-action:shutdown');
  assert.equal(matchSystemCommands('重启')[0].target, 'lume-action:restart');
  assert.equal(matchSystemCommands('cq')[0].target, 'lume-action:restart');
  assert.equal(matchSystemCommands('睡眠')[0].target, 'lume-action:sleep');
  assert.equal(matchSystemCommands('注销')[0].target, 'lume-action:sign-out');
});

test('matchWebSearch resolves Bilibili, Google, Baidu, GitHub, Zhihu and Xiaohongshu prefix queries safely', () => {
  const { matchWebSearch } = require('../renderer/quick-tools.js');
  assert.equal(matchWebSearch('b Lume Dock').target, 'https://search.bilibili.com/all?keyword=Lume%20Dock');
  assert.equal(matchWebSearch('g rust tauri').target, 'https://www.google.com/search?q=rust%20tauri');
  assert.equal(matchWebSearch('gh tauri').target, 'https://github.com/search?q=tauri');
  assert.equal(matchWebSearch('bd 天气').target, 'https://www.baidu.com/s?wd=%E5%A4%A9%E6%B0%94');
  assert.equal(matchWebSearch('xhs 桌搭').target, 'https://www.xiaohongshu.com/search_result?keyword=%E6%A1%8C%E6%90%AD');
  assert.equal(matchWebSearch('unknown foo'), null);
  assert.equal(resolveQuickTools('b 桌面美化').actions[0].badge, 'B站');
});

test('parseCustomSearchEngines and matchWebSearch support user-defined prefixes safely', () => {
  const { parseCustomSearchEngines, matchWebSearch, matchClipboardQuery, resolveQuickTools } = require('../renderer/quick-tools.js');
  const raw = [
    '# comment line',
    'tb=淘宝=https://s.taobao.com/search?q=%s',
    'bad=XSS=javascript:alert(%s)',
    'noplace=无效=https://example.com/search',
    'g=自定义G=https://custom.example/search?q=%s',
  ].join('\n');
  const engines = parseCustomSearchEngines(raw);
  assert.equal(engines.length, 2);
  assert.equal(matchWebSearch('tb 机械键盘', raw).target, 'https://s.taobao.com/search?q=%E6%9C%BA%E6%A2%B0%E9%94%AE%E7%9B%98');
  assert.equal(matchWebSearch('g hello', raw).target, 'https://custom.example/search?q=hello');
  assert.equal(matchWebSearch('bad test', raw), null);
  assert.equal(resolveQuickTools('tb 键帽', { customSearchEngines: raw }).actions[0].badge, '淘宝');
  assert.deepEqual(matchClipboardQuery('cb'), { query: '' });
  assert.deepEqual(matchClipboardQuery('cb github'), { query: 'github' });
  assert.deepEqual(matchClipboardQuery('剪贴板 密码'), { query: '密码' });
  assert.equal(matchClipboardQuery('chrome'), null);
  assert.equal(matchSystemCommands('咖啡因')[0].action, 'toggle-keep-awake');
  assert.equal(matchSystemCommands('取色')[0].action, 'open-color-picker');
  assert.equal(matchSystemCommands('番茄钟')[0].action, 'open-focus-hub');
});

test('matchFileQuery, parseQuickBookmarks, and matchQuickBookmarks handle files and safe bookmarks cleanly', () => {
  const { matchFileQuery, matchBookmarkQuery, parseQuickBookmarks, matchQuickBookmarks, resolveQuickTools } = require('../renderer/quick-tools.js');
  assert.deepEqual(matchFileQuery('f'), { query: '', explicit: true });
  assert.deepEqual(matchFileQuery('f 报销单'), { query: '报销单', explicit: true });
  assert.deepEqual(matchFileQuery('文件 pdf'), { query: 'pdf', explicit: true });
  assert.equal(matchFileQuery('firefox'), null);

  assert.deepEqual(matchBookmarkQuery('bm'), { query: '', explicit: true });
  assert.deepEqual(matchBookmarkQuery('收藏 github'), { query: 'github', explicit: true });

  const rawBm = [
    '# comment',
    'GitHub=https://github.com/Mark-shuai',
    '蓝牙=ms-settings:bluetooth',
    'XSS=javascript:alert(1)',
    '报销目录=C:\\Users\\Demo\\Documents',
  ].join('\n');
  const parsed = parseQuickBookmarks(rawBm);
  assert.equal(parsed.length, 3);
  assert.equal(matchQuickBookmarks('bm', rawBm).length, 3);
  assert.equal(matchQuickBookmarks('github', rawBm)[0].target, 'https://github.com/Mark-shuai');
  assert.equal(resolveQuickTools('bm 蓝牙', { quickBookmarks: rawBm }).actions[0].badge, '★');
});

test('offline unit, base, color, timestamp converters and shutdown commands work accurately', () => {
  const {
    matchUnitConversion, matchBaseConversion, matchColorConversion,
    matchTimestampConversion, matchShutdownCommand, resolveQuickTools,
  } = require('../renderer/quick-tools.js');

  assert.equal(matchUnitConversion('100cm to inch').copyText, '39.3701 in');
  assert.equal(matchUnitConversion('37c to f').copyText, '98.6 °F');
  assert.equal(matchUnitConversion('256gb mb').copyText, '262144 MB');
  assert.equal(matchUnitConversion('5kg 斤').copyText, '10 斤');
  assert.equal(matchUnitConversion('10cm to kg'), null);

  assert.equal(matchBaseConversion('0xff').copyText, '255');
  assert.equal(matchBaseConversion('0b101010').copyText, '42');
  assert.equal(matchBaseConversion('255 to hex').copyText, '0xFF');
  assert.equal(matchBaseConversion('16 转 2').copyText, '0b10000');

  const cHex = matchColorConversion('#0a84ff');
  assert.equal(cHex.colorSwatch, '#0A84FF');
  assert.equal(cHex.copyText, 'rgb(10, 132, 255)');
  const cRgb = matchColorConversion('rgb(255, 159, 10)');
  assert.equal(cRgb.copyText, '#FF9F0A');
  assert.equal(matchColorConversion('rgb(300, 0, 0)'), null);

  const tsNow = matchTimestampConversion('ts', 1734420000123);
  assert.equal(tsNow.copyText, '1734420000');
  const tsParsed = matchTimestampConversion('1734420000');
  assert.match(tsParsed.copyText, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

  assert.equal(matchShutdownCommand('关机 45').minutes, 45);
  assert.equal(matchShutdownCommand('shutdown 30').minutes, 30);
  assert.equal(matchShutdownCommand('取消关机').minutes, 0);
  assert.equal(resolveQuickTools('#0A84FF').actions[0].colorSwatch, '#0A84FF');
});

test('window switcher and text snippets work in explicit and direct launcher queries', () => {
  const {
    parseQuickSnippets, matchSnippetQuery, matchQuickSnippets,
    matchWindowQuery, matchOpenWindows, resolveQuickTools,
  } = require('../renderer/quick-tools.js');

  assert.deepEqual(matchSnippetQuery('s'), { query: '' });
  assert.deepEqual(matchSnippetQuery('s mail'), { query: 'mail' });
  assert.deepEqual(matchSnippetQuery('片段 地址'), { query: '地址' });
  assert.equal(matchSnippetQuery('spotify'), null);

  const rawSnips = [
    '# comment',
    'mail=工作邮箱=me@example.com',
    'sig=邮件签名=谢谢，\\nLume Team',
    '收货地址=上海市浦东新区88号',
  ].join('\n');
  const parsed = parseQuickSnippets(rawSnips);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1].content, '谢谢，\nLume Team');
  assert.equal(matchQuickSnippets('s', rawSnips).length, 3);
  assert.equal(matchQuickSnippets('mail', rawSnips)[0].copyText, 'me@example.com');
  assert.equal(resolveQuickTools('s sig', { quickSnippets: rawSnips }).snippetMode, true);
  assert.equal(resolveQuickTools('mail', { quickSnippets: rawSnips }).actions[0].badge, 'TXT');

  assert.deepEqual(matchWindowQuery('w'), { query: '' });
  assert.deepEqual(matchWindowQuery('w chrome github'), { query: 'chrome github' });
  assert.deepEqual(matchWindowQuery('窗口 报销'), { query: '报销' });
  assert.equal(matchWindowQuery('wechat'), null);

  const wins = [
    { hwnd: '1001', title: 'lume-dock-windows - GitHub - Google Chrome', appName: 'Chrome', exe: 'chrome.exe', active: false, minimized: false },
    { hwnd: '1002', title: 'win_desktop.rs - Visual Studio Code', appName: 'VS Code', exe: 'Code.exe', active: true, minimized: false },
    { hwnd: '1003', title: '报销清单.xlsx - Excel', appName: 'Excel', exe: 'EXCEL.EXE', active: false, minimized: true },
  ];
  const allW = matchOpenWindows('w', wins);
  assert.equal(allW.length, 3);
  assert.equal(allW[0].hwnd, '1002');
  const hitW = matchOpenWindows('w chrome github', wins);
  assert.equal(hitW.length, 1);
  assert.equal(hitW[0].hwnd, '1001');
  assert.equal(hitW[0].action, 'focus-window');
  const directW = resolveQuickTools('报销清单', { openWindows: wins });
  assert.equal(directW.actions[0].hwnd, '1003');
  assert.equal(resolveQuickTools('w excel', { openWindows: wins }).windowMode, true);
});

test('developer & productivity utilities (uuid, pwd, b64, url, len) resolve offline safely', () => {
  const { matchDevUtility, resolveQuickTools } = require('../renderer/quick-tools.js');
  const u = matchDevUtility('uuid');
  assert.ok(u && u.action === 'copy-text');
  assert.match(u.copyText, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

  const pwDefault = matchDevUtility('pwd');
  assert.equal(pwDefault.copyText.length, 16);
  const pw24 = matchDevUtility('pwd 24');
  assert.equal(pw24.copyText.length, 24);
  const pwClamped = matchDevUtility('pwd 200');
  assert.equal(pwClamped.copyText.length, 64);

  const enc = matchDevUtility('b64 你好 Lume');
  assert.equal(enc.copyText, Buffer.from('你好 Lume', 'utf8').toString('base64'));
  const dec = matchDevUtility(`b64d ${enc.copyText}`);
  assert.equal(dec.copyText, '你好 Lume');
  assert.equal(matchDevUtility('b64d !!!invalid!!!'), null);

  const ue = matchDevUtility('url 桌面 图标&test=1');
  assert.equal(ue.copyText, encodeURIComponent('桌面 图标&test=1'));
  const ud = matchDevUtility(`urld ${ue.copyText}`);
  assert.equal(ud.copyText, '桌面 图标&test=1');

  const ln = matchDevUtility('len Lume Dock 好用');
  assert.equal(ln.copyText, '12');
  assert.ok(ln.title.includes('12 字符'));
  assert.equal(resolveQuickTools('uuid').actions[0].badge, 'UUID');
  assert.equal(resolveQuickTools('b64 hello').actions[0].copyText, 'aGVsbG8=');
});

test('v0.28.0 kill process, translate, and daily usage stats queries resolve safely', () => {
  const {
    matchKillQuery, matchTranslateQuery, matchUsageStatsQuery,
    buildUsageStatsActions, formatUsageMinutes, resolveQuickTools,
  } = require('../renderer/quick-tools.js');

  assert.deepEqual(matchKillQuery('kill'), { query: '' });
  assert.deepEqual(matchKillQuery('kill chrome'), { query: 'chrome' });
  assert.deepEqual(matchKillQuery('结束 微信'), { query: '微信' });
  assert.equal(matchKillQuery('killer'), null);

  const enToZh = matchTranslateQuery('tr hello world');
  assert.ok(Array.isArray(enToZh) && enToZh.length === 3);
  assert.ok(enToZh[0].target.includes('en/zh/hello%20world') && enToZh[1].target.includes('to=zh-CN'));
  const zhToEn = matchTranslateQuery('翻译 桌面程序坞');
  assert.ok(Array.isArray(zhToEn) && zhToEn[0].target.includes('zh/en/') && zhToEn[1].target.includes('to=en'));
  assert.equal(matchTranslateQuery('translate'), null);

  assert.equal(matchUsageStatsQuery('stats'), true);
  assert.equal(matchUsageStatsQuery('时长'), true);
  assert.equal(matchUsageStatsQuery('今日时长'), true);
  assert.equal(matchUsageStatsQuery('status'), false);

  assert.equal(formatUsageMinutes(45), '45 秒');
  assert.equal(formatUsageMinutes(720), '12 分钟');
  assert.equal(formatUsageMinutes(5400), '1 小时 30 分');

  const statsRes = resolveQuickTools('stats', {
    usageStats: [
      { name: 'VS Code', seconds: 5400 },
      { name: 'Chrome', seconds: 1800 },
    ],
  });
  assert.equal(statsRes.usageMode, true);
  assert.equal(statsRes.actions.length, 2);
  assert.ok(statsRes.actions[0].title.includes('VS Code') && statsRes.actions[0].title.includes('1 小时 30 分'));
  assert.equal(buildUsageStatsActions([]).length, 1);

  assert.equal(resolveQuickTools('kill notepad').killMode, true);
  assert.equal(resolveQuickTools('tr good morning').actions[0].badge, '译');
});

test('v0.29.0 workspace layouts, power plans, offline timezones, emoji search & custom actions resolve safely', () => {
  const {
    matchWorkspaceLayoutQuery, matchTimezoneQuery, matchEmojiQuery,
    matchPowerPlanQuery, parseCustomActions, matchCustomActions, resolveQuickTools,
  } = require('../renderer/quick-tools.js');

  const layoutsAll = matchWorkspaceLayoutQuery('layout', [{ id: 's1', name: '双屏写码', windows: [{ appName: 'Code' }] }]);
  assert.ok(layoutsAll.some(a => a.action === 'apply-layout' && a.layoutId === 'code-browse'));
  assert.ok(layoutsAll.some(a => a.action === 'capture-snapshot'));
  assert.ok(layoutsAll.some(a => a.action === 'restore-snapshot' && a.snapshotId === 's1'));
  assert.equal(resolveQuickTools('排版 四宫格').layoutMode, true);
  assert.equal(resolveQuickTools('排版 四宫格').actions[0].layoutId, 'quad');

  const tzTokyo = matchTimezoneQuery('tz tokyo');
  assert.ok(tzTokyo.length >= 1 && tzTokyo[0].title.includes('东京') && /\d{2}:\d{2}/.test(tzTokyo[0].copyText));
  assert.equal(matchTimezoneQuery('时区').length >= 6, true);
  assert.equal(resolveQuickTools('tz london').tzMode, true);

  const emojiFire = matchEmojiQuery('emoji 火');
  assert.ok(emojiFire.some(a => a.copyText === '🔥'));
  assert.ok(matchEmojiQuery(':rocket').some(a => a.copyText === '🚀'));
  assert.equal(resolveQuickTools('表情 笑').emojiMode, true);

  const highPlan = matchPowerPlanQuery('高性能');
  assert.equal(highPlan.length, 1);
  assert.equal(highPlan[0].action, 'set-power-plan');
  assert.equal(highPlan[0].powerPlan, 'high');
  assert.equal(matchPowerPlanQuery('电源').length, 3);
  assert.equal(resolveQuickTools('power').powerMode, true);

  const rawActs = [
    '# comment',
    '清理DNS=ipconfig=/flushdns',
    '坏指令=javascript:alert(1)',
    '工作终端=wt.exe=-d C:\\Code',
  ].join('\n');
  const parsedActs = parseCustomActions(rawActs);
  assert.equal(parsedActs.length, 2);
  assert.equal(parsedActs[0].args, '/flushdns');
  assert.equal(matchCustomActions('cmd 终端', rawActs)[0].target, 'wt.exe');
  assert.equal(resolveQuickTools('清理DNS', { customActions: rawActs }).actions[0].launchArgs, '/flushdns');

  // v0.30.0: Cross-monitor window throw commands in Launcher
  const monActions = matchWorkspaceLayoutQuery('跨屏');
  assert.equal(monActions.length, 2);
  assert.equal(monActions[0].action, 'move-monitor');
  assert.equal(monActions[0].direction, 1);
  assert.equal(monActions[1].direction, -1);
  assert.equal(resolveQuickTools('monitor 左').actions[0].direction, -1);
  assert.equal(resolveQuickTools('副屏').layoutMode, true);

  // v0.31.0: Ultrawide 25/50/25 & Vertical Stack-2 workspace layouts
  assert.ok(resolveQuickTools('排版 带鱼').actions.some(a => a.layoutId === 'ultrawide-3'));
  assert.equal(resolveQuickTools('排版 上下').actions[0].layoutId, 'stack-2');
});
