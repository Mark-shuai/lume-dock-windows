const { test } = require('node:test');
const assert = require('node:assert/strict');
const soundFx = require('../renderer/sound-fx.js');

test('soundFx normalizes presets strictly and degrades safely without AudioContext', () => {
  assert.equal(soundFx.normalizePreset('bubble'), 'bubble');
  assert.equal(soundFx.normalizePreset('WOOD'), 'wood');
  assert.equal(soundFx.normalizePreset('click'), 'click');
  assert.equal(soundFx.normalizePreset('off'), 'off');
  assert.equal(soundFx.normalizePreset('invalid-preset'), 'off');
  assert.equal(soundFx.play('off'), false);
  assert.equal(soundFx.play('bubble'), false);
  assert.equal(soundFx.playChime(), false);
});
