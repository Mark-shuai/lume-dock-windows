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
    dockShape: 'shelf-3d',
    dockBorderWidth: 2,
    dockBorderColor: 'accent',
    dockPaddingX: 24,
    dockPaddingY: 16,
    separatorStyle: 'glow',
    iconColorize: 'mono',
    labelMode: 'always',
    indicatorStyle: 'glow-bar',
    magnifyCurve: 'sharp',
    attentionEffect: 'shake',
    hoverSound: 'tick',
    dockAlign: 'start',
    dockOffsetX: 60,
    dockOffsetY: -20,
    dockZOrder: 'normal',
    dockWidgetCpu: true,
    dockWidgetRam: true,
    dockWidgetNet: false,
    dockWidgetWeather: true,
    dockWidgetBattery: true,
    dockWidgetVolume: true,
    dockWidgetDisk: true,
    dockWidgetClock: true,
    dockWidgetStyle: 'card',
    folderStackView: 'fan',
    groupExpandMode: 'subdock',
    groupHoverOpen: true,
    subDockIconSize: 56,
    topBarStyle: 'floating',
    dynamicIsland: false,
    audioReactiveIsland: false,
    floatingLyrics: true,
    floatingLyricsSize: 22,
    floatingLyricsOpacity: 75,
    showDropShelf: true,
    desktopWidgets: true,
    desktopWidgetClock: true,
    desktopWidgetNotes: false,
    desktopWidgetPerf: true,
    desktopWidgetWeather: true,
    desktopWidgetCalendar: true,
    desktopWidgetMedia: true,
    desktopWidgetPomo: true,
    desktopWidgetSkin: 'neon',
    desktopWidgetScale: 115,
    desktopWidgetOpacity: 72,
    // Private & binary fields that must NEVER enter the share code:
    weatherCity: 'SecretHomeTown',
    localLyricsDir: 'C:\\Users\\Alice\\PrivateLyrics',
    customActions: '内网脚本=C:\\Users\\Alice\\secret.bat',
    dockBgImage: 'data:image/png;base64,PRIVATE_IMAGE_PAYLOAD_123456',
    customClickSoundData: 'data:audio/wav;base64,PRIVATE_AUDIO_PAYLOAD_123456',
    lyricsText: 'secret private note',
    lyricsTitle: 'My Private Track',
    quickBookmarks: '公司内网=https://internal.secret.corp',
    pinnedPaths: ['C:\\Users\\Alice\\Secret.exe'],
  };
  const code = encodeThemeCode(input);
  assert.ok(code.startsWith('LUME1:'), 'theme code starts with LUME1: prefix');
  assert.ok(code.length < 1400, `theme code stays compact for social posts (got ${code.length})`);
  assert.ok(!code.includes('secret') && !code.includes('SecretHomeTown') && !code.includes('PrivateLyrics') && !code.includes('Alice') && !code.includes('internal') && !code.includes('PRIVATE_IMAGE') && !code.includes('PRIVATE_AUDIO'));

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
  assert.equal(decoded.patch.dockShape, 'shelf-3d');
  assert.equal(decoded.patch.dockBorderWidth, 2);
  assert.equal(decoded.patch.dockBorderColor, 'accent');
  assert.equal(decoded.patch.dockPaddingX, 24);
  assert.equal(decoded.patch.dockPaddingY, 16);
  assert.equal(decoded.patch.separatorStyle, 'glow');
  assert.equal(decoded.patch.iconColorize, 'mono');
  assert.equal(decoded.patch.labelMode, 'always');
  assert.equal(decoded.patch.indicatorStyle, 'glow-bar');
  assert.equal(decoded.patch.magnifyCurve, 'sharp');
  assert.equal(decoded.patch.attentionEffect, 'shake');
  assert.equal(decoded.patch.hoverSound, 'tick');
  assert.equal(decoded.patch.dockAlign, 'start');
  assert.equal(decoded.patch.dockOffsetX, 60);
  assert.equal(decoded.patch.dockOffsetY, -20);
  assert.equal(decoded.patch.dockZOrder, 'normal');
  assert.equal(decoded.patch.dockWidgetCpu, true);
  assert.equal(decoded.patch.dockWidgetRam, true);
  assert.equal(decoded.patch.dockWidgetNet, false);
  assert.equal(decoded.patch.dockWidgetWeather, true);
  assert.equal(decoded.patch.dockWidgetBattery, true);
  assert.equal(decoded.patch.dockWidgetVolume, true);
  assert.equal(decoded.patch.dockWidgetDisk, true);
  assert.equal(decoded.patch.dockWidgetClock, true);
  assert.equal(decoded.patch.dockWidgetStyle, 'card');
  assert.equal(decoded.patch.folderStackView, 'fan');
  assert.equal(decoded.patch.groupExpandMode, 'subdock');
  assert.equal(decoded.patch.groupHoverOpen, true);
  assert.equal(decoded.patch.subDockIconSize, 56);
  assert.equal(decoded.patch.topBarStyle, 'floating');
  assert.equal(decoded.patch.dynamicIsland, false);
  assert.equal(decoded.patch.audioReactiveIsland, false);
  assert.equal(decoded.patch.floatingLyrics, true);
  assert.equal(decoded.patch.floatingLyricsSize, 22);
  assert.equal(decoded.patch.floatingLyricsOpacity, 75);
  assert.equal(decoded.patch.showDropShelf, true);
  assert.equal(decoded.patch.desktopWidgets, true);
  assert.equal(decoded.patch.desktopWidgetClock, true);
  assert.equal(decoded.patch.desktopWidgetNotes, false);
  assert.equal(decoded.patch.desktopWidgetPerf, true);
  assert.equal(decoded.patch.desktopWidgetWeather, true);
  assert.equal(decoded.patch.desktopWidgetCalendar, true);
  assert.equal(decoded.patch.desktopWidgetMedia, true);
  assert.equal(decoded.patch.desktopWidgetPomo, true);
  assert.equal(decoded.patch.desktopWidgetSkin, 'neon');
  assert.equal(decoded.patch.desktopWidgetScale, 115);
  assert.equal(decoded.patch.desktopWidgetOpacity, 72);
  assert.equal(decoded.patch.localLyricsDir, undefined);
  assert.equal(decoded.patch.customActions, undefined);
  assert.equal(decoded.patch.weatherCity, undefined);
  assert.equal(decoded.patch.dockBgImage, undefined);
  assert.equal(decoded.patch.customClickSoundData, undefined);
  assert.equal(decoded.patch.lyricsText, undefined);
  assert.equal(decoded.patch.pinnedPaths, undefined);
});

test('theme-share rejects malformed, truncated, or foreign codes safely', () => {
  assert.equal(decodeThemeCode('').ok, false);
  assert.equal(decodeThemeCode('OTHER:abc12345').ok, false);
  assert.equal(decodeThemeCode('LUME1:not!!valid!!base64').ok, false);
  assert.equal(decodeThemeCode('LUME1:e30').ok, false);
});
