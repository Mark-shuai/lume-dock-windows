const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-context-menu-')));
require('../main');

for (const name of ['scan-desktop', 'list-apps', 'get-icon', 'open-target', 'reveal-target', 'dock:context-menu', 'recycle-bin:open', 'recycle-bin:empty']) {
  ipcMain.removeHandler(name);
}

const calls = [];
let nextAction = null;

ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.handle('list-apps', () => ({ items: [], warnings: [] }));
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', (_event, target) => { calls.push(['open', target]); return { ok: true }; });
ipcMain.handle('reveal-target', (_event, target) => { calls.push(['reveal', target]); return { ok: true }; });
ipcMain.handle('recycle-bin:open', () => { calls.push(['recycle-open']); return { ok: true }; });
ipcMain.handle('recycle-bin:empty', () => { calls.push(['recycle-empty']); return { ok: true }; });
ipcMain.handle('dock:context-menu', async (_event, descriptor) => {
  calls.push(['menu', descriptor.kind, descriptor.target || '']);
  await new Promise(resolve => setTimeout(resolve, 20));
  return { action: nextAction };
});

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
setTimeout(() => { console.error('Context menu UI test timed out'); app.exit(1); }, 30000).unref();

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const js = source => win.webContents.executeJavaScript(source);
  const errors = [];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });

  async function rightClick(selector, action) {
    nextAction = action;
    await js(`document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))`);
    await pause(60);
  }

  try {
    if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');
    await js(`(() => {
      commitItems([
        { id: 'editor', name: '编辑器', target: 'C:\\\\Tools\\\\Editor.exe', glyph: 'E', color: 'blue', pinned: true },
        { id: 'sep-1', type: 'separator', name: '分隔线' },
      ]);
      renderDock();
    })()`);

    // 1. Open and Reveal from pinned app context menu.
    await rightClick('.dock-item[data-id="editor"] .dock-icon', 'open');
    assert.deepEqual(calls.slice(-2), [['menu', 'item', 'C:\\Tools\\Editor.exe'], ['open', 'C:\\Tools\\Editor.exe']]);
    assert.equal(await js('recentItems[0]?.target'), 'C:\\Tools\\Editor.exe');

    await rightClick('.dock-item[data-id="editor"] .dock-icon', 'reveal');
    assert.deepEqual(calls.slice(-2), [['menu', 'item', 'C:\\Tools\\Editor.exe'], ['reveal', 'C:\\Tools\\Editor.exe']]);

    // 2. Edit icon opens dialog and expands Dock height, Escape closes cleanly.
    await rightClick('.dock-item[data-id="editor"] .dock-icon', 'edit-icon');
    assert.equal(await js('document.querySelector("#iconDialog").open'), true);
    await js('document.querySelector("#closeIconDialog").click()');
    await pause(50);
    assert.equal(await js('document.querySelector("#iconDialog").open'), false);

    // 3. Unpin removes from Dock while retaining the entry in All Apps library.
    await rightClick('.dock-item[data-id="editor"] .dock-icon', 'unpin');
    assert.equal(await js('items.some(item => item.id === "editor")'), false);
    assert.equal(await js('libraryItems.some(item => item.target === "C:\\\\Tools\\\\Editor.exe")'), true, 'unpinned item stays searchable in All Apps');

    // 4. Separator context menu removes the separator directly.
    await rightClick('.dock-separator[data-id="sep-1"]', 'remove-separator');
    assert.equal(calls.at(-1)[1], 'separator');
    assert.equal(await js('items.some(item => item.id === "sep-1")'), false);

    // 5. Recycle bin supports open, empty and custom icon editing without accidental empty.
    await rightClick('[data-system-id="recycle-bin"] .dock-icon', 'open-recycle-bin');
    assert.deepEqual(calls.slice(-2), [['menu', 'recycle-bin', ''], ['recycle-open']]);
    await rightClick('[data-system-id="recycle-bin"] .dock-icon', 'empty-recycle-bin');
    assert.deepEqual(calls.slice(-2), [['menu', 'recycle-bin', ''], ['recycle-empty']]);
    await rightClick('[data-system-id="recycle-bin"] .dock-icon', 'edit-icon');
    assert.equal(await js('document.querySelector("#iconDialog").open'), true);
    assert.equal(await js('document.querySelector("#customIconName").textContent'), '回收站');
    await js('document.querySelector("#closeIconDialog").click()');
    await pause(50);

    // 6. Settings button is hidden on Dock by default; right-clicking Dock background opens Settings & can toggle icon.
    assert.equal(await js('Boolean(document.querySelector("#settingsButton"))'), false, 'settings button hidden on Dock by default');
    await rightClick('#appsButton', 'open-apps');
    assert.equal(await js('launcher.isOpen()'), true);
    await js('launcher.close()');
    await pause(50);

    await rightClick('#dock', 'open-settings');
    await pause(120);
    assert.equal(BrowserWindow.getAllWindows().length, 2);
    await js('window.dockAPI.closeSettings()');
    await pause(120);

    await rightClick('#dock', 'toggle-settings-in-dock');
    await pause(80);
    assert.equal(await js('Boolean(document.querySelector("#settingsButton"))'), true, 'context menu toggle shows settings button on Dock');
    await rightClick('#settingsButton', 'toggle-settings-in-dock');
    await pause(80);
    assert.equal(await js('Boolean(document.querySelector("#settingsButton"))'), false, 'context menu toggle hides settings button back off Dock');

    assert.deepEqual(errors, []);
    console.log('Context menu UI passed: open, reveal, edit-icon, unpin retention, separator removal, recycle bin actions and builtin buttons.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
