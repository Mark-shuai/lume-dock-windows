const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const assert = require('node:assert/strict');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-organize-')));
require('../main');

const catalog = [
  { id: 'cat-word', name: '文档工具', target: 'C:/Program Files/Office/word.exe' },
  { id: 'cat-calc', name: '计算器', target: 'C:/Windows/System32/calc.exe' },
  { id: 'cat-paint', name: '画图', target: 'C:/Windows/System32/mspaint.exe' },
];
const desktop = [
  { name: '桌面项目甲', target: 'C:/Users/Test/Desktop/Alpha.lnk', glyph: '甲', color: 'blue' },
  { name: '桌面项目乙', target: 'C:/Users/Test/Desktop/Beta.lnk', glyph: '乙', color: 'amber' },
  { name: '已固定的桌面项', target: 'C:/Users/Test/Desktop/Pinned.lnk', glyph: '固', color: 'mint' },
];
for (const name of ['list-apps', 'scan-desktop', 'get-icon', 'open-target']) ipcMain.removeHandler(name);
ipcMain.handle('list-apps', () => ({ items: catalog, identities: [] }));
ipcMain.handle('scan-desktop', () => ({ items: desktop, warnings: [] }));
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', () => ({ ok: true }));

const pause = (ms = 80) => new Promise(resolve => setTimeout(resolve, ms));
setTimeout(() => { console.error('Organize UI timed out'); app.exit(1); }, 60000).unref();

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const js = source => win.webContents.executeJavaScript(source);
  const query = text => js(`appSearch.value=${JSON.stringify(text)};appSearch.dispatchEvent(new Event('input'))`);
  const count = () => js('document.querySelectorAll(".app-cell").length');
  const kind = name => js(`document.querySelector('[data-kind="${name}"]').click()`);
  const errors = [];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });
  async function until(source, label = source) {
    for (let i = 0; i < 150; i++) {
      if (await js(source)) return;
      await pause(60);
    }
    throw new Error('Timed out: ' + label);
  }
  try {
    if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');
    await until('libraryItems.length === 3', 'desktop scan feeds the library');
    assert.equal(await js('items.length'), 7);

    // Pin one desktop shortcut first so quick import can mark it as already pinned.
    await js('launcher.open()');
    await kind('shortcuts');
    await query('已固定的桌面项');
    await js('document.querySelector(".app-pin").click()');
    assert.equal(await js('items.filter(i => /Pinned\.lnk$/i.test(i.target)).length'), 1);
    await js('launcher.close()');

    // A. Quick import dialog from the launcher toolbar.
    await js('launcher.open()');
    await pause(150);
    await js('document.querySelector("#launcherImportDesktop").click()');
    await until('desktopImportDialog.open && !desktopImportState.loading', 'desktop import dialog opens and finishes scanning');
    assert.equal(await js('document.querySelectorAll("#desktopImportList .import-item").length'), 3);
    assert.equal(await js('desktopImportList.querySelectorAll("input:disabled").length'), 1, 'already pinned desktop shortcut is disabled');
    assert.match(await js('[...document.querySelectorAll("#desktopImportList .import-item")].find(r => r.querySelector("input").disabled).textContent'), /已固定/);
    assert.equal(await js('desktopImportSubmit.disabled'), true, 'nothing selected yet');
    await js('desktopImportSearch.value="Alpha";desktopImportSearch.dispatchEvent(new Event("input"))');
    assert.equal(await js('document.querySelectorAll("#desktopImportList .import-item").length'), 1);
    await js('desktopImportSearch.value="";desktopImportSearch.dispatchEvent(new Event("input"))');
    await js('desktopImportSelectAll.click()');
    assert.equal(await js('desktopImportState.selected.size'), 2, 'select all skips pinned entries');
    assert.equal(await js('desktopImportCount.textContent'), '已选 2 个');
    assert.equal(await js('desktopImportSubmit.disabled'), false);
    await js('desktopImportSelectNone.click()');
    assert.equal(await js('desktopImportState.selected.size'), 0);
    await js('desktopImportSelectAll.click()');
    const beforeImport = await js('items.length');
    await js('desktopImportSubmit.click()');
    await until('!desktopImportDialog.open', 'import dialog closes after submit');
    assert.equal(await js('items.length'), beforeImport + 2, 'only the two unpinned shortcuts are imported');
    assert.equal(await js('items.filter(i => /Alpha\.lnk$/i.test(i.target)).length'), 1);
    assert.equal(await js('items.filter(i => /Beta\.lnk$/i.test(i.target)).length'), 1);
    assert.equal(await js('items.filter(i => /Pinned\.lnk$/i.test(i.target)).length'), 1, 'no duplicate for pinned shortcut');
    assert.equal(await js('items.every(i => !/Alpha\.lnk$/i.test(i.target) || i.pinned === true)'), true);
    await js('document.querySelector("#launcherImportDesktop").click()');
    await until('desktopImportDialog.open && !desktopImportState.loading', 'reopen import dialog');
    assert.equal(await js('desktopImportList.querySelectorAll("input:disabled").length'), 3, 'imported shortcuts now show as pinned');
    await js('desktopImportDialog.close()');

    // B. Hide from All Apps and restore from the Hidden filter.
    await kind('shortcuts');
    await js('document.querySelector("[data-filter=all]").click()');
    await query('桌面项目甲');
    assert.equal(await count(), 1);
    assert.equal(await js('document.querySelector("[data-filter=hidden]").hidden'), true, 'hidden filter stays hidden until something is hidden');
    await js('document.querySelector(".app-remove").click()');
    await pause(120);
    assert.equal(await count(), 0, 'hidden entry leaves All');
    assert.equal(await js('document.querySelector("[data-filter=hidden]").hidden'), false);
    assert.equal(await js('document.querySelector("[data-filter=hidden] [data-hidden-count]").textContent'), '1');
    await js('document.querySelector("[data-filter=hidden]").click()');
    await query('桌面项目甲');
    assert.equal(await count(), 1, 'hidden entry is listed under Hidden');
    assert.equal(await js('!!document.querySelector(".app-restore")'), true);
    await js('document.querySelector(".app-restore").click()');
    await pause(120);
    assert.equal(await js('document.querySelector("[data-filter=all]").getAttribute("aria-pressed")'), 'true', 'empty Hidden falls back to All');
    assert.equal(await count(), 1, 'restored entry returns to All');
    assert.equal(await js('document.querySelector("[data-filter=hidden]").hidden'), true);

    // Hiding a pinned entry also removes its dock pin; restoring keeps it in All Apps.
    await query('桌面项目乙');
    assert.equal(await count(), 1);
    assert.equal(await js('document.querySelector(".app-pin").getAttribute("aria-pressed")'), 'true', 'imported shortcut is pinned');
    assert.equal(await js('items.filter(i => /Beta\.lnk$/i.test(i.target)).length'), 1);
    await js('document.querySelector(".app-remove").click()');
    await pause(120);
    assert.equal(await count(), 0);
    assert.equal(await js('items.some(i => /Beta\.lnk$/i.test(i.target))'), false, 'hiding a pinned entry unpins it from the dock');
    await js('document.querySelector("[data-filter=hidden]").click()');
    await query('桌面项目乙');
    assert.equal(await count(), 1);
    await js('document.querySelector(".app-restore").click()');
    await pause(120);
    assert.equal(await count(), 1);
    assert.equal(await js('document.querySelector(".app-pin").getAttribute("aria-pressed")'), 'false', 'restored entry returns as an unpinned library entry');
    // Hidden state survives a reload.
    await js('document.querySelector(".app-remove").click()');
    await pause(120);
    await js('launcher.close()');
    const reloaded = new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    win.reload();
    await reloaded;
    await js('window.dockReady');
    assert.equal(await js('hiddenTargets.has(targetKey("C:/Users/Test/Desktop/Beta.lnk"))'), true, 'hidden targets persist');
    assert.equal(await js('JSON.parse(localStorage.getItem("lume-dock-hidden-v1") || "[]").length'), 1);

    // C. Group dialog multi-select members (create + edit).
    await js('launcher.open()');
    await until('launcher.getEntries().length >= 5', 'launcher catalog loads after reload');
    await js('openGroupDialog({ mode: "create" })');
    await pause(120);
    assert.equal(await js('groupDialog.open'), true);
    assert.ok(await js('document.querySelectorAll("#groupMemberList .group-member").length') >= 5, 'picker lists apps and shortcuts');
    await js('groupMemberSearch.value="计算器";groupMemberSearch.dispatchEvent(new Event("input"))');
    assert.equal(await js('document.querySelectorAll("#groupMemberList .group-member").length'), 1);
    await js('document.querySelector("#groupMemberList .group-member input").click()');
    assert.equal(await js('groupSelectedCount.textContent'), '已选 1 个');
    assert.equal(await js('document.querySelector("#groupMemberList .group-member").classList.contains("is-selected")'), true);
    await js('groupMemberSearch.value="";groupMemberSearch.dispatchEvent(new Event("input"))');
    await js(`(() => { const row = [...document.querySelectorAll('#groupMemberList .group-member')].find(r => r.textContent.includes('画图')); row.querySelector('input').click(); })()`);
    assert.equal(await js('groupSelectedCount.textContent'), '已选 2 个');
    await js('groupNameInput.value="办公套件";groupForm.requestSubmit()');
    await pause(150);
    assert.equal(await js('groupDialog.open'), false);
    const created = JSON.parse(await js('JSON.stringify(items.find(i => i.type === "group"))'));
    assert.equal(created.name, '办公套件');
    assert.deepEqual(created.children.map(c => c.name).sort(), ['画图', '计算器'].sort());
    assert.equal(await js('items.filter(i => i.type !== "group").some(i => /calc\.exe$|mspaint\.exe$/i.test(i.target))'), false, 'selected top-level apps move into the group');

    // Re-open in edit mode: existing children are preselected; uncheck one, check another shortcut, rename.
    await js(`openGroupDialog({ mode: 'rename', groupId: ${JSON.stringify(created.id)} })`);
    await pause(120);
    assert.equal(await js('groupSelectedCount.textContent'), '已选 2 个');
    assert.equal(await js(`(() => { const row = [...document.querySelectorAll('#groupMemberList .group-member')].find(r => r.textContent.includes('计算器')); return row.querySelector('input').checked; })()`), true);
    await js(`(() => { const row = [...document.querySelectorAll('#groupMemberList .group-member')].find(r => r.textContent.includes('计算器')); row.querySelector('input').click(); })()`);
    // Beta was hidden above and is not offered while hidden; 桌面项目甲 is available.
    assert.equal(await js(`[...document.querySelectorAll('#groupMemberList .group-member')].some(r => r.textContent.includes('桌面项目乙'))`), false, 'hidden entries are not offered as members');
    await js(`(() => { const row = [...document.querySelectorAll('#groupMemberList .group-member')].find(r => r.textContent.includes('桌面项目甲')); row.querySelector('input').click(); })()`);
    await js('groupNameInput.value="效率套件";groupForm.requestSubmit()');
    await pause(150);
    assert.equal(await js('groupDialog.open'), false);
    const edited = JSON.parse(await js('JSON.stringify(items.find(i => i.type === "group"))'));
    assert.equal(edited.name, '效率套件');
    assert.deepEqual(edited.children.map(c => c.name).sort(), ['画图', '桌面项目甲'].sort());
    assert.equal(await js('items.some(i => /Alpha\.lnk$/i.test(i.target) && i.type !== "group")'), false, 'shortcut added to the group is moved out of the top level');
    assert.equal(await js('items.some(i => /calc\.exe$/i.test(i.target))'), false, 'unchecked member is not left on the dock');

    // 32-member limit is enforced in the picker UI.
    await js('launcher.close()');
    await js('commitItems([...items, ...Array.from({ length: 36 }, (_, i) => ({ id: "bulk-" + i, name: "批量 " + i, target: "C:/Bulk/" + i + ".exe", glyph: "B", color: "blue", pinned: true }))]); renderDock()');
    await js('openGroupDialog({ mode: "create" })');
    await pause(120);
    await js(`(() => { const rows = [...document.querySelectorAll('#groupMemberList .group-member input')]; for (const input of rows.slice(0, 33)) input.click(); })()`);
    assert.equal(await js('groupDialogState.selected.size'), 32);
    assert.match(await js('groupError.textContent'), /最多容纳 32 个/);
    assert.equal(await js('groupSelectedCount.textContent'), '已选 32 个');
    await js('groupDialog.close()');
    await pause(80);

    // D. Dismissing floating surfaces (blank click / window blur path).
    await js('launcher.open()');
    await pause(120);
    await js('document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))');
    assert.equal(await js('launcher.isOpen()'), false, 'clicking the blank margin closes the floating launcher');
    await js('launcher.open()');
    await pause(120);
    assert.equal(await js('dismissFloatingSurfaces()'), true);
    assert.equal(await js('launcher.isOpen()'), false, 'dock blur dismisses the launcher');
    const groupId = created.id;
    await js(`openGroupPopover(${JSON.stringify(groupId)})`);
    await pause(80);
    assert.equal(await js('groupPopover.hidden'), false);
    assert.equal(await js('dismissFloatingSurfaces()'), true);
    assert.equal(await js('groupPopover.hidden'), true, 'dock blur dismisses the group popover');
    // Open modal dialogs block blur dismissal so native pickers do not close the launcher behind them.
    await js('launcher.open()');
    await pause(120);
    await js('document.querySelector("#launcherImportDesktop").click()');
    await until('desktopImportDialog.open && !desktopImportState.loading', 'dialog opens for dismissal guard');
    assert.equal(await js('dismissFloatingSurfaces()'), false);
    assert.equal(await js('launcher.isOpen()'), true);
    await js('desktopImportDialog.close()');
    await pause(80);
    assert.equal(await js('dismissFloatingSurfaces()'), true);
    assert.equal(await js('launcher.isOpen()'), false);

    assert.deepEqual(errors, []);
    console.log('Organize UI passed: desktop quick import, hide/restore with persistence, group multi-select create/edit with 32 limit, and blank-click/blur dismissal.');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
