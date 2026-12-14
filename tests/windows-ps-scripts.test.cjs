const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const batchScripts = [
  'scripts/resolve-icons.ps1',
  'scripts/resolve-targets.ps1',
  'scripts/app-identities.ps1',
  'scripts/resolve-app-icons.ps1',
];

function runPs51(scriptSource, stdinText, extraArgs = []) {
  const exe = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const encoded = Buffer.from(scriptSource, 'utf16le').toString('base64');
  const result = spawnSync(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-STA', ...extraArgs, '-EncodedCommand', encoded], {
    input: stdinText,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 45000,
    maxBuffer: 32 * 1024 * 1024,
  });
  assert.equal(result.error, undefined, result.error?.message);
  assert.equal(result.status, 0, `PS exited ${result.status}: ${result.stderr || result.stdout}`);
  return result.stdout.replace(/^\uFEFF/, '').trim();
}

test('batch PowerShell scripts never use PS 5.1 nested @(ConvertFrom-Json) array wrapping', () => {
  for (const rel of batchScripts) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.match(src, /function ConvertFrom-LumeJsonArray/, `${rel} must define ConvertFrom-LumeJsonArray`);
    assert.match(src, /\$ProgressPreference\s*=\s*'SilentlyContinue'/, `${rel} must silence progress stream`);
    assert.equal(/@\(\s*ConvertFrom-Json/.test(src), false, `${rel} must not use @(ConvertFrom-Json ...)`);
    assert.equal(/@\([^)]*\|\s*ConvertFrom-Json\s*\)/.test(src), false, `${rel} must not use @(... | ConvertFrom-Json)`);
  }
  const listApps = fs.readFileSync(path.join(root, 'scripts/list-apps.ps1'), 'utf8');
  assert.match(listApps, /\$ProgressPreference\s*=\s*'SilentlyContinue'/);
  assert.match(listApps, /Shell\.Application/);
  assert.match(listApps, /shell:AppsFolder/);
  const runningProcs = fs.readFileSync(path.join(root, 'scripts/running-processes.ps1'), 'utf8');
  assert.match(runningProcs, /\[System\.Diagnostics\.Process\]::GetProcesses\(\)/);
  assert.match(runningProcs, /Get-CimInstance Win32_Process/);
});

test('Windows PowerShell 5.1 batch scripts unpack 0, 1, and multi-element JSON arrays accurately', { skip: process.platform !== 'win32' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-ps51-batch-'));
  try {
    const notepad = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'notepad.exe');
    const cmdExe = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'cmd.exe');
    const lnkA = path.win32.join(tmp, 'Alpha.lnk');
    const lnkB = path.win32.join(tmp, 'Beta.lnk');
    const mkLinks = `
$s = New-Object -ComObject WScript.Shell
$a = $s.CreateShortcut(${JSON.stringify(lnkA)}); $a.TargetPath = ${JSON.stringify(notepad)}; $a.Save()
$b = $s.CreateShortcut(${JSON.stringify(lnkB)}); $b.TargetPath = ${JSON.stringify(cmdExe)}; $b.Save()
`;
    runPs51(mkLinks, '');

    // 1. resolve-targets.ps1 with 3 elements, 1 element, and 0 elements
    const targetsSrc = fs.readFileSync(path.join(root, 'scripts/resolve-targets.ps1'), 'utf8');
    const res3 = JSON.parse(runPs51(targetsSrc, JSON.stringify([lnkA, lnkB, notepad])));
    assert.equal(res3.length, 3);
    assert.ok(res3.every(r => typeof r.source === 'string'), JSON.stringify(res3));
    assert.equal(res3[0].target.toLowerCase(), notepad.toLowerCase());
    assert.equal(res3[1].target.toLowerCase(), cmdExe.toLowerCase());
    assert.equal(res3[2].target.toLowerCase(), notepad.toLowerCase());
    const res1 = JSON.parse(runPs51(targetsSrc, JSON.stringify([lnkA])));
    assert.equal(res1.length, 1);
    assert.equal(res1[0].target.toLowerCase(), notepad.toLowerCase());
    const res0 = JSON.parse(runPs51(targetsSrc, JSON.stringify([])));
    assert.deepEqual(res0, []);

    // 2. app-identities.ps1 with 3 elements (2 real .lnk + 1 apps-folder)
    const idSrc = fs.readFileSync(path.join(root, 'scripts/app-identities.ps1'), 'utf8');
    const id3 = JSON.parse(runPs51(idSrc, JSON.stringify([lnkA, lnkB, 'apps-folder:Vendor.Fake!App'])));
    assert.equal(id3.length, 3, JSON.stringify(id3));
    assert.ok(id3.every(r => typeof r.source === 'string'), JSON.stringify(id3));
    assert.equal(id3[0].target.toLowerCase(), notepad.toLowerCase());
    assert.equal(id3[1].target.toLowerCase(), cmdExe.toLowerCase());
    assert.equal(id3[2].appId, 'Vendor.Fake!App');

    // 3. resolve-icons.ps1 with 3 elements (no nested PS 5.1 source object)
    const iconSrc = fs.readFileSync(path.join(root, 'scripts/resolve-icons.ps1'), 'utf8');
    const ic3 = JSON.parse(runPs51(iconSrc, JSON.stringify([lnkA, lnkB, path.win32.join(tmp, 'Missing.lnk')])));
    assert.equal(ic3.length, 3, JSON.stringify(ic3));
    assert.ok(ic3.every(r => typeof r.source === 'string'), JSON.stringify(ic3));
    assert.ok(ic3[0].candidates.some(c => c.toLowerCase() === notepad.toLowerCase()));
    assert.ok(ic3[1].candidates.some(c => c.toLowerCase() === cmdExe.toLowerCase()));

    // 4. resolve-app-icons.ps1 with multi-element JSONL batch + single-element batch
    const appIconSrc = fs.readFileSync(path.join(root, 'scripts/resolve-app-icons.ps1'), 'utf8');
    const appIconOut = runPs51(
      appIconSrc,
      JSON.stringify(['apps-folder:Fake.One!App', 'apps-folder:Fake.Two!App']) + '\n' +
      JSON.stringify(['apps-folder:Fake.Single!App']) + '\n'
    );
    const lines = appIconOut.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    assert.equal(lines.length, 2);
    assert.equal(lines[0].length, 2);
    assert.deepEqual(lines[0].map(r => r.source), ['apps-folder:Fake.One!App', 'apps-folder:Fake.Two!App']);
    assert.equal(lines[1].length, 1);
    assert.equal(lines[1][0].source, 'apps-folder:Fake.Single!App');

    // 5. list-apps.ps1 with -InputFormat None returns a valid JSON array
    const listSrc = fs.readFileSync(path.join(root, 'scripts/list-apps.ps1'), 'utf8');
    const catalog = JSON.parse(runPs51(listSrc, '', ['-InputFormat', 'None']));
    assert.equal(Array.isArray(catalog), true);

    // 6. running-processes.ps1 returns non-empty array of absolute exe paths without WMI failure
    const runProcSrc = fs.readFileSync(path.join(root, 'scripts/running-processes.ps1'), 'utf8');
    const running = JSON.parse(runPs51(runProcSrc, '', ['-InputFormat', 'None']));
    assert.equal(Array.isArray(running), true);
    assert.ok(running.length > 0 && running.some(p => /powershell\.exe$/i.test(p)), JSON.stringify(running.slice(0, 10)));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
