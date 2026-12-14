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
});
