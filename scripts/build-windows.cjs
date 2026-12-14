const fs = require('node:fs');
const path = require('node:path');
const { build, Platform, Arch } = require('electron-builder');
const { NsisTarget } = require('app-builder-lib/out/targets/nsis/NsisTarget');
const { patchedInstaller } = require('./prepare-nsis.cjs');
const pkg = require('../package.json');

// Apply a guarded build-process-only template transform. Keep the normal two-pass
// uninstaller generation: nsis.script would disable that pipeline in this builder.
const compileScript = NsisTarget.prototype.computeFinalScript;
if (typeof compileScript !== 'function') throw new Error('NSIS builder API changed; review the upgrade patch');
NsisTarget.prototype.computeFinalScript = function (script, installer, archs) {
  return compileScript.call(this, installer && !this.isPortable ? patchedInstaller(script) : script, installer, archs);
};

function emitCiError(title, message) {
  if (process.env.GITHUB_ACTIONS === 'true') {
    const clean = String(message || '').replace(/\r?\n/g, ' | ');
    const summary = clean.length <= 1800
      ? clean
      : `${clean.slice(0, 350)} ... [TAIL] ... ${clean.slice(-1400)}`;
    console.log(`::error title=${title}::${summary}`);
  }
}

async function main() {
  const artifacts = await build({
    targets: Platform.WINDOWS.createTarget('nsis', Arch.x64),
    publish: 'never',
  });
  const distDir = path.resolve(__dirname, '..', 'dist');
  const expectedName = `Lume-Dock-Setup-${pkg.version}-x64.exe`;
  const expectedPath = path.join(distDir, expectedName);
  const distEntries = fs.existsSync(distDir) ? fs.readdirSync(distDir).sort() : [];
  console.log('Built artifacts:', JSON.stringify(artifacts));
  console.log('dist entries:', JSON.stringify(distEntries));
  if (!fs.existsSync(expectedPath) || fs.statSync(expectedPath).size <= 0) {
    throw new Error(
      `Expected NSIS installer missing: ${expectedName}. Returned artifacts=${JSON.stringify(artifacts)}; dist entries=${JSON.stringify(distEntries)}`
    );
  }
  console.log(`Verified NSIS installer: ${expectedName} (${fs.statSync(expectedPath).size} bytes)`);
}

main().catch(error => {
  console.error(error);
  emitCiError('build-windows failed', error && (error.stack || error.message) ? (error.stack || error.message) : String(error));
  process.exit(1);
});
