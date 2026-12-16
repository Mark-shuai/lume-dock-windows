const { app, BrowserWindow, ipcMain, powerMonitor } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');

app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-drop-')));
require('../main');

for (const name of ['scan-desktop', 'list-apps', 'get-icon', 'open-target', 'open-target-with', 'recycle-bin:trash']) {
  ipcMain.removeHandler(name);
}
const opened = [];
const openedWith = [];
const trashed = [];

ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.handle('list-apps', () => ({ items: [], warnings: [] }));
ipcMain.handle('get-icon', () => null);
ipcMain.handle('open-target', (_event, target) => { opened.push(target); return { ok: true }; });
ipcMain.handle('open-target-with', (_event, target, files) => {
  openedWith.push({ target, files });
  return { ok: true, count: files.length };
});
ipcMain.handle('recycle-bin:trash', (_event, files) => {
  trashed.push(files);
  return { ok: true, trashed: files.length, skipped: 0, failed: 0 };
});

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
setTimeout(() => { console.error('Dock drop UI test timed out'); app.exit(1); }, 30000).unref();

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const js = source => win.webContents.executeJavaScript(source);
  const errors = [];
  win.webContents.on('console-message', event => { if (event.level === 'error') errors.push(event.message); });

  try {
    if (win.webContents.isLoading()) await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');
    await js(`(() => {
      commitItems([
        { id: 'editor', name: '代码编辑器', target: 'C:\\\\Tools\\\\Code.exe', glyph: 'C', color: 'blue', pinned: true },
        { id: 'web', name: '网站', target: 'https://example.com', glyph: 'W', color: 'mint', pinned: true },
        { id: 'folder', name: '资料', target: 'D:\\\\Docs', glyph: 'D', color: 'amber', pinned: true },
      ]);
      renderDock();
    })()`);

    // Helper to synthesize a Files DragEvent carrying a mocked local file path.
    await js(`(() => {
      window.__fireDrop = (selector, type, filePaths) => {
        const target = document.querySelector(selector);
        const dt = new DataTransfer();
        for (const p of filePaths) {
          const f = new File(['demo'], p.split(/[\\\\/]/).pop());
          Object.defineProperty(f, 'path', { value: p });
          dt.items.add(f);
        }
        target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
      };
    })()`);

    // 1. Hovering an executable Dock icon switches hint to "用 <name> 打开" and highlights the item.
    await js(`window.__fireDrop('.dock-item[data-id="editor"] .dock-icon', 'dragover', ['D:\\\\note.txt'])`);
    assert.equal(await js('dropHint.hidden'), false);
    assert.equal(await js('dropHint.textContent'), '用 代码编辑器 打开');
    assert.equal(await js('document.querySelector(\'.dock-item[data-id="editor"]\').classList.contains("is-drop-hover")'), true);
    assert.equal(await js('dockShell.classList.contains("is-drop-target")'), false);

    // Dropping dispatches open-target-with, bounces the icon and records recent launch.
    await js(`window.__fireDrop('.dock-item[data-id="editor"] .dock-icon', 'drop', ['D:\\\\note.txt', 'D:\\\\plan.md'])`);
    await pause(60);
    assert.equal(openedWith.length, 1);
    assert.equal(openedWith[0].target, 'C:\\Tools\\Code.exe');
    assert.deepEqual(openedWith[0].files, ['D:\\note.txt', 'D:\\plan.md']);
    assert.equal(await js('dropHint.hidden'), true);
    assert.equal(await js('recentItems[0]?.target'), 'C:\\Tools\\Code.exe');

    // 2. Hovering URL or folder icons falls back to pinning ("释放以添加到程序坞").
    await js(`window.__fireDrop('.dock-item[data-id="web"] .dock-icon', 'dragover', ['D:\\\\tool.exe'])`);
    assert.equal(await js('dropHint.textContent'), '释放以添加到程序坞');
    assert.equal(await js('dockShell.classList.contains("is-drop-target")'), true);
    await js(`window.__fireDrop('.dock-item[data-id="folder"] .dock-icon', 'dragover', ['D:\\\\tool.exe'])`);
    assert.equal(await js('dropHint.textContent'), '释放以添加到程序坞');
    await js(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    assert.equal(await js('dropHint.hidden'), true);

    // 3. Hovering recycle bin highlights danger ring & dropping sends paths to recycle-bin:trash.
    await js(`window.__fireDrop('[data-system-id="recycle-bin"] .dock-icon', 'dragover', ['D:\\\\junk.tmp'])`);
    assert.equal(await js('dropHint.textContent'), '释放以移入回收站');
    assert.equal(await js('dropHint.classList.contains("is-danger")'), true);
    assert.equal(await js('document.querySelector(\'[data-system-id="recycle-bin"]\').classList.contains("is-drop-danger")'), true);
    await js(`window.__fireDrop('[data-system-id="recycle-bin"] .dock-icon', 'drop', ['D:\\\\junk.tmp'])`);
    await pause(60);
    assert.deepEqual(trashed, [['D:\\junk.tmp']]);
    assert.equal(await js('dropHint.hidden'), true);
    assert.equal(await js('dropHint.classList.contains("is-danger")'), false);
    assert.equal(await js('dropHint.textContent'), '释放以添加到程序坞');

    // 4. Launch bounce runs on click, stops cleanly on power pause and is skipped when magnify is disabled.
    win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await js(`document.querySelector('.dock-item[data-id="editor"] .dock-icon').click()`);
    await pause(40);
    assert.equal(opened.at(-1), 'C:\\Tools\\Code.exe');
    assert.equal(await js('document.querySelector(\'.dock-item[data-id="editor"]\').classList.contains("is-launching")'), true);
    powerMonitor.emit('lock-screen');
    await pause(60);
    assert.equal(await js('document.querySelectorAll(".dock-item.is-launching").length'), 0, 'power pause clears active bounce animations');
    powerMonitor.emit('unlock-screen');
    await pause(60);

    await js('settings.clickEffect = "off"; applyGlassSettings();');
    await js(`document.querySelector('.dock-item[data-id="editor"] .dock-icon').click()`);
    await pause(40);
    assert.equal(await js('document.querySelectorAll(".dock-item.is-launching").length'), 0, 'click effect respects clickEffect=off preference');
    await js('settings.clickEffect = "ripple"; applyGlassSettings(); document.body.classList.add("no-magnify");');
    await js(`document.querySelector('.dock-item[data-id="editor"] .dock-icon').click()`);
    await pause(40);
    assert.equal(await js('document.querySelector(\'.dock-item[data-id="editor"]\').classList.contains("is-launching")'), true, 'independent click effect still plays when hover magnification is off');
    await js('settings.clickEffect = "bounce"; applyGlassSettings(); clearLaunchAnimations();');
    win.webContents.debugger.detach();

    // 5. Direct drag-to-reorder on the Dock shelf reorders pinned items without showing external file dropHint.
    await js(`(() => {
      const first = document.querySelector('.dock-item[data-id="editor"]');
      const second = document.querySelector('.dock-item[data-id="web"]');
      const rect = second.getBoundingClientRect();
      const dt = new DataTransfer();
      const mk = (type, extra = {}) => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt, ...extra });
      first.dispatchEvent(mk('dragstart'));
      second.dispatchEvent(mk('dragover', { clientX: rect.right - 2, clientY: rect.top + 10 }));
      second.dispatchEvent(mk('drop', { clientX: rect.right - 2, clientY: rect.top + 10 }));
    })()`);
    await pause(40);
    assert.deepEqual(await js('items.slice(0, 2).map(i => i.id)'), ['web', 'editor']);
    assert.equal(await js('dropHint.hidden'), true, 'internal Dock reorder never triggers external file dropHint');

    // 6. Pointer-based Dock reordering (used in Tauri v2 WebView2 where HTML5 drag is intercepted)
    //    must reorder cleanly and suppress the trailing click so the dragged app is not launched.
    const opensBeforePointerDrag = opened.length;
    await js(`(() => {
      const first = document.querySelector('.dock-item[data-id="web"]');
      const second = document.querySelector('.dock-item[data-id="editor"]');
      const r1 = first.getBoundingClientRect();
      const r2 = second.getBoundingClientRect();
      first.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerId: 7, clientX: r1.left + 10, clientY: r1.top + 10 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, clientX: r2.right - 2, clientY: r2.top + 10 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: r2.right - 2, clientY: r2.top + 10 }));
      first.querySelector('.dock-icon')?.click();
    })()`);
    await pause(60);
    assert.deepEqual(await js('items.slice(0, 2).map(i => i.id)'), ['editor', 'web'], 'pointer drag reorders Dock icons');
    assert.equal(opened.length, opensBeforePointerDrag, 'pointer drag suppresses trailing click launch');

    assert.deepEqual(errors, []);
    console.log('Dock drop UI passed: open-with executable icon, URL/folder pin fallback, recycle-bin drop, cancel cleanup, launch bounce and direct Dock reorder.');
    app.exit(0);
  } catch (error) {
    console.error(error);
    app.exit(1);
  }
});
