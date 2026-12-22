const test = require('node:test');
const assert = require('node:assert/strict');
const { encodeThemeCode, decodeThemeCode } = require('../renderer/theme-share.js');

test('theme-share encodes and decodes visual/motion preferences while stripping all private paths and lyrics', () => {
  const input = {
    theme: 'dark',
    glassStyle: 'acrylic',
    glassTexture: 'custom',
    dockGradStart: '#38bdf8',
    dockGradEnd: '#a855f7',
    dockGradAngle: 120,
    hideDockBackground: true,
    iconReflection: true,
    reflectionOpacity: 52,
    clickEffect: 'ripple',
    clickSound: 'bubble',
    iconShape: 'squircle',
    hoverEffect: 'magnify-bounce',
    magnifyRange: 135,
    hoverSpeed: 140,
    hoverLift: 12,
    hoverSpring: true,
    accentColor: '#64d2ff',
    iconSize: 48,
    iconGap: 8,
    dockPosition: 'top',
    topBar: true,
    showDockClock: true,
    dockClockStyle: 'time-seconds',
    dockClockPosition: 'float-right',
    dockClockRadius: 24,
    dockClockWidth: 112,
    dockClockHeight: 68,
    dockClockFontSize: 26,
    dockClockOpacity: 0,
    dockClockGap: 20,
    dockClockOffsetY: -6,
    dynamicIcons: true,
    launcherMode: 'fullscreen',
    launcherIconScale: 62,
    // Private fields that must NEVER enter the share code:
    lyricsText: 'secret private note',
    lyricsTitle: 'My Private Track',
    quickBookmarks: '公司内网=https://internal.secret.corp',
    pinnedPaths: ['C:\\Users\\Alice\\Secret.exe'],
  };
  const code = encodeThemeCode(input);
  assert.ok(code.startsWith('LUME1:'), 'theme code starts with LUME1: prefix');
  assert.ok(code.length < 560, `theme code stays compact for social posts (got ${code.length})`);
  assert.ok(!code.includes('secret') && !code.includes('Alice') && !code.includes('internal'));

  const decoded = decodeThemeCode(`  ${code.slice(0, 20)}\n${code.slice(20)}  `);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.patch.glassStyle, 'acrylic');
  assert.equal(decoded.patch.glassTexture, 'custom');
  assert.equal(decoded.patch.dockGradStart, '#38BDF8');
  assert.equal(decoded.patch.dockGradEnd, '#A855F7');
  assert.equal(decoded.patch.dockGradAngle, 120);
  assert.equal(decoded.patch.quickBookmarks, undefined);
  assert.equal(decoded.patch.hideDockBackground, true);
  assert.equal(decoded.patch.iconReflection, true);
  assert.equal(decoded.patch.reflectionOpacity, 52);
  assert.equal(decoded.patch.clickEffect, 'ripple');
  assert.equal(decoded.patch.clickSound, 'bubble');
  assert.equal(decoded.patch.iconShape, 'squircle');
  assert.equal(decoded.patch.hoverEffect, 'magnify-bounce');
  assert.equal(decoded.patch.magnifyRange, 135);
  assert.equal(decoded.patch.hoverSpeed, 140);
  assert.equal(decoded.patch.hoverLift, 12);
  assert.equal(decoded.patch.hoverSpring, true);
  assert.equal(decoded.patch.accentColor, '#64D2FF');
  assert.equal(decoded.patch.iconGap, 8);
  assert.equal(decoded.patch.dockPosition, 'top');
  assert.equal(decoded.patch.topBar, true);
  assert.equal(decoded.patch.showDockClock, true);
  assert.equal(decoded.patch.dockClockStyle, 'time-seconds');
  assert.equal(decoded.patch.dockClockPosition, 'float-right');
  assert.equal(decoded.patch.dockClockRadius, 24);
  assert.equal(decoded.patch.dockClockWidth, 112);
  assert.equal(decoded.patch.dockClockHeight, 68);
  assert.equal(decoded.patch.dockClockFontSize, 26);
  assert.equal(decoded.patch.dockClockOpacity, 0);
  assert.equal(decoded.patch.dockClockGap, 20);
  assert.equal(decoded.patch.dockClockOffsetY, -6);
  assert.equal(decoded.patch.launcherMode, 'fullscreen');
  assert.equal(decoded.patch.launcherIconScale, 62);
  assert.equal(decoded.patch.lyricsText, undefined);
  assert.equal(decoded.patch.pinnedPaths, undefined);
});

test('theme-share rejects malformed, truncated, or foreign codes safely', () => {
  assert.equal(decodeThemeCode('').ok, false);
  assert.equal(decodeThemeCode('OTHER:abc12345').ok, false);
  assert.equal(decodeThemeCode('LUME1:not!!valid!!base64').ok, false);
  assert.equal(decodeThemeCode('LUME1:e30').ok, false);
});
