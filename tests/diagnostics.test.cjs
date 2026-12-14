const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const {
  MAX_DIAGNOSTIC_BYTES,
  redactText,
  buildDiagnosticReport,
  serializeDiagnosticReport,
} = require('../diagnostics');
const { createHelperRegistry } = require('../helper-processes');

test('redactText masks home, userData, app directory and OS usernames while keeping Public intact', () => {
  const opts = {
    homeDir: 'C:\\Users\\Alice',
    userDataDir: 'C:\\Users\\Alice\\AppData\\Roaming\\lume-dock',
    appPath: 'D:\\Apps\\Lume Dock\\resources\\app.asar',
    username: 'Alice',
  };
  assert.equal(
    redactText('Failed reading C:\\Users\\Alice\\AppData\\Roaming\\lume-dock\\Shortcuts\\Work.lnk', opts),
    'Failed reading <USER_DATA>\\Shortcuts\\Work.lnk'
  );
  assert.equal(
    redactText('Desktop file C:/Users/Alice/Desktop/secret.txt', opts),
    'Desktop file <HOME>/Desktop/secret.txt'
  );
  assert.equal(
    redactText('Other profile C:\\Users\\Bob\\Documents\\a.txt and C:\\Users\\Public\\Desktop', opts),
    'Other profile C:\\Users\\<USER>\\Documents\\a.txt and C:\\Users\\Public\\Desktop'
  );
  assert.equal(
    redactText('POSIX /Users/charlie/docs and /home/dave/app', {}),
    'POSIX /Users/<USER>/docs and /home/<USER>/app'
  );
  assert.equal(redactText('Error in D:\\Apps\\Lume Dock\\resources\\app.asar\\main.js', opts), 'Error in <APP_DIR>\\main.js');
  const longCmd = `Command failed: C:\\Windows\\powershell.exe -EncodedCommand ${'A'.repeat(1004)}\nAccess denied in C:\\Users\\Alice\\file`;
  const redactedCmd = redactText(longCmd, opts);
  assert.match(redactedCmd, /-EncodedCommand <base64>/);
  assert.match(redactedCmd, /Access denied in <HOME>\\file/);
});

test('buildDiagnosticReport reuses reports fields and excludes all private user content', () => {
  const report = buildDiagnosticReport({
    version: '0.12.14',
    platform: 'win32',
    arch: 'x64',
    osRelease: '10.0.22631',
    electron: '44.8.0',
    node: '24.14.0',
    isPackaged: true,
    uptimeSeconds: 3600.8,
    generatedAt: '2026-12-13T00:00:00.000Z',
    primaryDisplayId: 1,
    displays: [
      { id: 1, scaleFactor: 1.5, bounds: { x: 0, y: 0, width: 2560, height: 1440 }, workArea: { x: 0, y: 0, width: 2560, height: 1392 } },
    ],
    appMetrics: [
      { pid: 12345, type: 'Browser', cpu: { percentCPUUsage: 0.456 }, memory: { workingSetSize: 42000, privateBytes: 28000 } },
    ],
    runtime: {
      power: { paused: false, locked: false, suspended: false },
      activeHelpers: 1,
      dockVisible: true,
      dockExpanded: false,
      settingsWindowOpen: true,
      layout: { iconSize: 64, dockWidth: 56 },
    },
    rendererSummary: {
      preferences: {
        autoHide: true,
        theme: 'dark',
        accentColor: '#0a84ff',
        glassBlur: 0,
        lyricsBar: true,
        lyricsTitle: 'PRIVATE SONG TITLE',
        lyricsArtist: 'PRIVATE ARTIST',
        lyricsText: 'PRIVATE LYRIC LINE 1\nPRIVATE LYRIC LINE 2',
      },
      counts: {
        pinnedItems: 14,
        separators: 2,
        libraryItems: 96,
        recentItems: 7,
        dismissedTargets: 3,
        customIcons: 4,
        lyricsLines: 2,
      },
      items: [{ name: 'SecretApp', target: 'C:\\Users\\Alice\\Secret.exe' }],
    },
    integrationStatus: { supported: true, enabled: false, message: '无法写入 C:\\Users\\Alice\\AppData\\Roaming\\lume-dock\\desktop-integration.json' },
    pendingDesktopImports: 0,
    shortcutsArchiveFiles: 5,
    lastShutdown: { at: '2026-12-12T20:00:00.000Z', helperPids: [4321, 9876] },
    recentErrors: [
      { at: '2026-12-13T00:00:00.000Z', source: 'list-apps', code: 1, message: 'Failed in C:\\Users\\Alice\\AppData\\Roaming\\lume-dock', stderr: 'Access denied for C:\\Users\\Alice' },
    ],
    redaction: {
      homeDir: 'C:\\Users\\Alice',
      userDataDir: 'C:\\Users\\Alice\\AppData\\Roaming\\lume-dock',
      username: 'Alice',
    },
  });

  const packed = serializeDiagnosticReport(report);
  assert.equal(packed.ok, true);
  assert.ok(packed.bytes < 16 * 1024);

  // Strict privacy checks on serialized output.
  for (const secret of ['PRIVATE SONG', 'PRIVATE ARTIST', 'PRIVATE LYRIC', 'SecretApp', 'Alice', '12345', '4321', '9876']) {
    assert.equal(packed.serialized.includes(secret), false, `diagnostics must not contain "${secret}"`);
  }

  assert.equal(report.format, 'lume-dock-diagnostics');
  assert.equal(report.units.electronWorkingSetSize, 'KiB');
  assert.equal(report.displays[0].scaleFactor, 1.5);
  assert.equal(report.processes[0].memory.workingSetSize, 42000);
  assert.equal(report.preferences.glassBlur, 0, 'zero preference value preserved');
  assert.equal(report.preferences.accentColor, '#0A84FF');
  assert.equal(report.counts.pinnedItems, 14);
  assert.equal(report.counts.customIcons, 4);
  assert.equal(report.counts.shortcutsArchiveFiles, 5);
  assert.match(report.counts.desktopIntegrationNote, /<USER_DATA>/);
  assert.deepEqual(report.lastShutdown, { at: '2026-12-12T20:00:00.000Z', remainingHelpers: 2 });
  assert.equal(report.recentErrors.length, 1);
  assert.equal(report.recentErrors[0].source, 'list-apps');
  assert.match(report.recentErrors[0].message, /<USER_DATA>/);
  assert.match(report.recentErrors[0].stderr, /<HOME>/);
});

test('serializeDiagnosticReport enforces size cap and helper registry count tracks live children', () => {
  const oversized = serializeDiagnosticReport({ blob: 'x'.repeat(MAX_DIAGNOSTIC_BYTES + 100) });
  assert.equal(oversized.ok, false);

  const registry = createHelperRegistry();
  assert.equal(registry.count(), 0);
  const child = new EventEmitter();
  child.kill = () => {};
  registry.track(child);
  assert.equal(registry.count(), 1);
  child.emit('close', 0);
  assert.equal(registry.count(), 0);
});
