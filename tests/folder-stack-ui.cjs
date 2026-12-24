const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-stacks-')));
require('../main');

setTimeout(() => { console.error('Folder stack UI test watchdog'); app.exit(1); }, 30000).unref();

const launched = [];
for (const name of ['scan-desktop', 'list-apps', 'get-icon', 'open-target']) {
  ipcMain.removeHandler(name);
}
ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.handle('list-apps', () => ({ items: [] }));
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', (_event, target) => { launched.push(target); return { ok: true }; });

const pause = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label) {
  for (let i = 0; i < 120; i++) {
    if (await check()) return;
    await pause();
  }
  throw new Error('Timed out: ' + label);
}

app.whenReady().then(async () => {
  const dock = BrowserWindow.getAllWindows()[0];
  const js = source => dock.webContents.executeJavaScript(source);
  const errors = [];
  dock.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });

  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-stack-dir-'));
  try {
    const subDir = path.join(fixtureRoot, 'SubDocs');
    const oldFile = path.join(fixtureRoot, 'alpha.txt');
    const newFile = path.join(fixtureRoot, 'recent-photo.png');
    const subFile = path.join(subDir, 'inside.pdf');
    fs.mkdirSync(subDir);
    fs.writeFileSync(oldFile, 'older content');
    fs.writeFileSync(newFile, 'png bytes');
    fs.writeFileSync(subFile, 'pdf bytes');
    fs.writeFileSync(path.join(fixtureRoot, 'desktop.ini'), '[.ShellClassInfo]');
    const now = Date.now() / 1000;
    fs.utimesSync(oldFile, now - 400, now - 400);
    fs.utimesSync(subDir, now - 200, now - 200);
    fs.utimesSync(newFile, now - 10, now - 10);

    await js('window.dockReady');
    await js(`(() => {
      items = [{ id: 'my-downloads', name: '我的下载', target: ${JSON.stringify(fixtureRoot)}, glyph: '下', color: 'blue', pinned: true }];
      save(); renderDock();
    })()`);

    // 1. Clicking pinned folder opens the stack popover above the Dock and filters desktop.ini.
    await js('document.querySelector(\'.dock-item[data-id="my-downloads"] .dock-icon\').click()');
    await until(() => js('!document.querySelector("#folderStackPanel").hidden'), 'stack opened');
    assert.ok(dock.getBounds().height >= 400, 'Dock window expanded for stack popover');
    const recentOrder = await js('[...document.querySelectorAll("#folderStackGrid .stack-name")].map(n => n.textContent)');
    assert.deepEqual(recentOrder, ['recent-photo.png', 'SubDocs', 'alpha.txt']);

    // 2. Switching sort to "name" places subfolder first.
    await js('document.querySelector(\'[data-stack-sort="name"]\').click()');
    await until(() => js('document.querySelector("#folderStackGrid .stack-name")?.textContent === "SubDocs"'), 'name sort');
    const nameOrder = await js('[...document.querySelectorAll("#folderStackGrid .stack-name")].map(n => n.textContent)');
    assert.deepEqual(nameOrder, ['SubDocs', 'alpha.txt', 'recent-photo.png']);

    // 2b. Switching view mode between grid, list, and macOS fan persists cleanly.
    await js('document.querySelector(\'[data-stack-view="list"]\').click()');
    await until(() => js('document.querySelector("#folderStackGrid").classList.contains("view-list") && settings.folderStackView === "list"'), 'list view enabled');
    await js('document.querySelector(\'[data-stack-view="fan"]\').click()');
    await until(() => js('document.querySelector("#folderStackPanel").classList.contains("is-fan-mode") && document.querySelector("#folderStackGrid").classList.contains("view-fan") && settings.folderStackView === "fan" && Boolean(document.querySelector("#folderStackGrid .stack-entry")?.style.getPropertyValue("--fan-rot"))'), 'fan curved view enabled');
    await js('document.querySelector(\'[data-stack-view="grid"]\').click()');
    await until(() => js('!document.querySelector("#folderStackGrid").classList.contains("view-list") && !document.querySelector("#folderStackPanel").classList.contains("is-fan-mode") && settings.folderStackView === "grid"'), 'grid view restored');

    // 3. Clicking subfolder drills down and reveals back button.
    await js('document.querySelector("#folderStackGrid .stack-entry[data-dir=\'1\']").click()');
    await until(() => js('!document.querySelector("#folderStackBack").hidden && document.querySelector("#folderStackGrid .stack-name")?.textContent === "inside.pdf"'), 'subfolder drilldown');

    // 4. Clicking back returns to parent folder.
    await js('document.querySelector("#folderStackBack").click()');
    await until(() => js('document.querySelector("#folderStackBack").hidden && document.querySelectorAll("#folderStackGrid .stack-entry").length === 3'), 'back to parent');

    // 5. Clicking a file opens it via open-target and collapses the stack cleanly.
    await js('[...document.querySelectorAll("#folderStackGrid .stack-entry")].find(b => b.querySelector(".stack-name").textContent === "recent-photo.png").click()');
    await until(() => js('document.querySelector("#folderStackPanel").hidden'), 'stack closed after file launch');
    assert.equal(launched.at(-1), newFile);
    assert.ok(Math.abs(dock.getBounds().height - 188) <= 2, `collapsed height ${dock.getBounds().height}`);

    // 6. Reopen and dismiss via Escape key.
    await js('document.querySelector(\'.dock-item[data-id="my-downloads"] .dock-icon\').click()');
    await until(() => js('!document.querySelector("#folderStackPanel").hidden'), 'stack reopened');
    await js('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    await until(() => js('document.querySelector("#folderStackPanel").hidden'), 'stack closed on Escape');

    // 7. Direct open (used by right-click "打开") opens folder directly without stack popover.
    await js('openItem("my-downloads", { direct: true })');
    await until(() => launched.at(-1) === fixtureRoot, 'direct folder open');
    assert.equal(await js('document.querySelector("#folderStackPanel").hidden'), true);

    assert.deepEqual(errors, []);
    console.log('Folder stack UI passed: recent/name sort, noise filter, subfolder drilldown/back, file launch, Escape dismiss and direct open.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
