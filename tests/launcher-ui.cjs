const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { safeCaptureToFile } = require('./safe-capture.cjs');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-launcher-')));
require('../main');
let fail = false;
let failLaunch = false;
let requests = 0;
const launched = [];
const names = ['Google Chrome', '微信', 'QQ', 'Visual Studio Code', 'Windows Terminal', '计算器', '画图', '截图工具', 'Microsoft Edge', 'Microsoft Word', 'Microsoft Excel', 'Microsoft PowerPoint', '网易云音乐', '腾讯会议', '钉钉', '飞书', '7-Zip', 'Notepad++', 'OBS Studio', 'Steam', '设置', '相机', '照片', '录音机'];
const records = names.map((name, index) => ({ id: `test-app-${index}`, name, target: `apps-folder:Test_${index}!App`, source: '测试应用' }));
ipcMain.removeHandler('list-apps');
ipcMain.handle('list-apps', async () => {
  requests++;
  await new Promise((resolve) => setTimeout(resolve, 60));
  if (fail) throw new Error('Test catalog unavailable');
  return { items: records, warnings: [] };
});
ipcMain.removeHandler('scan-desktop');
ipcMain.handle('scan-desktop', () => ({ items: [] }));
ipcMain.removeHandler('open-target');
ipcMain.handle('open-target', (_event, target) => {
  launched.push(target);
  return failLaunch ? { ok: false, message: '测试启动失败' } : { ok: true };
});

app.whenReady().then(async () => {
  const win = BrowserWindow.getAllWindows()[0];
  const errors = [];
  win.webContents.on('console-message', (event) => { if (event.level === 'error') errors.push(event.message); });
  const js = (source) => win.webContents.executeJavaScript(source);
  const pause = () => new Promise((resolve) => setTimeout(resolve, 180));
  const near = (actual, expected, tol = 2, label = '') => assert.ok(Math.abs(actual - expected) <= tol, `${label ? label + ': ' : ''}expected ${actual} within ±${tol} of ${expected}`);
  async function query(value) {
    await js(`(() => { const input = document.querySelector('#appSearch'); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  }
  async function screenshot(name) {
    await pause();
    await safeCaptureToFile(win, path.join(__dirname, '../docs', name), name);
  }
  try {
    await new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
    await js('window.dockReady');
    // Actual button click opens the launcher and moves focus into the search.
    await js('document.querySelector("#appsButton").click()');
    for (let i = 0; i < 40; i++) {
      if (await js('document.querySelectorAll(".app-cell").length === 27')) break;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), false);
    assert.equal(await js('document.activeElement.id'), 'appSearch');
    near(win.getBounds().height, Math.min(740, require('electron').screen.getPrimaryDisplay().workArea.height - 16), 2, 'launcher height');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 27, await js('document.querySelector("#launcherStatus").textContent'));
    await screenshot('launcher-preview.png');
    // English name matching is case-insensitive; Chinese names are searchable.
    await query('cHrOmE');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 1);
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Google Chrome');
    const readsBeforeSmartSearch = requests;
    await query('vsc');
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Visual Studio Code');
    await query('gchr');
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Google Chrome');
    await query('  ＶＳＣ  ');
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Visual Studio Code');
    await query('wt');
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Windows Terminal');
    // Chinese pinyin initials and full pinyin search inside Chromium ICU.
    for (const [term, expected] of [
      ['wx', '微信'], ['weixin', '微信'], ['txhy', '腾讯会议'], ['wyyyy', '网易云音乐'],
      ['wyyyl', '网易云音乐'], ['wangyiyun', '网易云音乐'], ['jsq', '计算器'],
      ['feishu', '飞书'], ['dd', '钉钉'], ['jtgj', '截图工具'],
    ]) {
      await query(term);
      assert.equal(await js('document.querySelector(".app-name").textContent'), expected, `query "${term}" should rank "${expected}" first`);
    }
    assert.equal(requests, readsBeforeSmartSearch, 'smart searching does not rescan apps');
    await query('微信');
    assert.equal(await js('document.querySelector(".app-name").textContent'), '微信');
    await screenshot('launcher-search-preview.png');
    await query('an-app-that-does-not-exist');
    assert.equal(await js('document.querySelector("#launcherEmpty").hidden'), false);
    // IME Enter must not start an app before the Chinese text is committed.
    await query('微信');
    await js('document.querySelector("#appSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }))');
    assert.equal(launched.length, 0);
    // Pinning changes both the dock and the filtered pinned list.
    await js('document.querySelector(".app-pin").click()');
    assert.equal(await js('items.filter((item) => item.name === "微信").length'), 1);
    assert.equal(await js('document.querySelector(".app-pin").disabled'), false);
    await js('document.querySelector(".app-pin").click()');
    assert.equal(await js('items.some(item => item.name === "微信")'), false);
    assert.equal(await js('document.querySelector(".app-pin").getAttribute("aria-pressed")'), 'false');
    await js('document.querySelector(".app-pin").click()');
    await js('document.querySelector("[data-filter=pinned]").click()');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 1);
    await query('');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 4);
    // Keyboard Down enters the grid; Up in its first row returns to search.
    await js('document.querySelector("#appSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }))');
    assert.equal(await js('document.activeElement.className'), 'app-open');
    await js('document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }))');
    assert.equal(await js('document.activeElement.id'), 'appSearch');
    // Failed refresh and failed launch preserve a usable panel.
    fail = true;
    await js('launcher.refresh()');
    assert.match(await js('document.querySelector("#launcherStatus").textContent'), /读取失败/);
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 4);
    assert.equal(await js('document.querySelector("#refreshApps").disabled'), false);
    fail = false;
    await js('launcher.refresh()');
    assert.ok(requests >= 3);
    await query('微信');
    failLaunch = true;
    await js('document.querySelector(".app-open").click()');
    await pause();
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), false);
    assert.match(await js('document.querySelector("#toast").textContent'), /启动失败/);
    // Enter launches the exact AppsFolder target and returns to the dock.
    failLaunch = false;
    await js('document.querySelector("#appSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))');
    await pause();
    assert.equal(launched.at(-1), 'apps-folder:Test_1!App');
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), true);
    near(win.getBounds().height, 188, 2, 'collapsed dock height');
    await js('launcher.open()');
    await js('document.querySelector("[data-filter=recent]").click()');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 1);
    assert.equal(await js('document.querySelector(".app-name").textContent'), '微信');
    assert.equal(await js('JSON.parse(localStorage.getItem("lume-dock-recent-v1")).length'), 1);
    await js('launcher.close()');
    // The launcher button is permanent even after changing fixed entries.
    await js('launcher.open()');
    await query('微信');
    await js('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    assert.equal(await js('document.querySelector("#appSearch").value'), '');
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), false);
    await js('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))');
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), true);
    const reloaded = new Promise((resolve) => win.webContents.once('did-finish-load', resolve));
    win.reload(); await reloaded; await js('window.dockReady');
    assert.equal(await js('items.filter((item) => item.name === "微信").length'), 1);
    await js('launcher.open()');
    // A narrow dock still has a scrollable, unclipped grid.
    win.setBounds({ ...win.getBounds(), width: 720 });
    await pause();
    const layout = await js(`(() => {
      const grid = document.querySelector('#appGrid');
      const panel = document.querySelector('#launcherPanel').getBoundingClientRect();
      return { fits: panel.right <= innerWidth, scrolls: grid.scrollHeight > grid.clientHeight, columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length };
    })()`);
    assert.ok(layout.fits && layout.scrolls && layout.columns >= 4);
    await screenshot('launcher-narrow-preview.png');
    await js(`(() => {
      document.querySelector('#launcherAdd').click();
      const form = document.querySelector('#addForm');
      form.elements.name.value = '绿色软件';
      form.elements.target.value = 'D:\\\\Portable\\\\MyApp.exe';
      form.requestSubmit();
    })()`);
    assert.equal(await js('document.querySelector("#addDialog").open'), false);
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), false);
    await query('绿色软件');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 1);
    assert.equal(await js('document.querySelector(".app-name").textContent'), '绿色软件');
    await query('lsrj');
    assert.equal(await js('document.querySelector(".app-name").textContent'), '绿色软件');
    await query('lvse');
    assert.equal(await js('document.querySelector(".app-name").textContent'), '绿色软件');
    // Usage frequency boost elevates a repeatedly launched app among equal-tier matches
    // and persists launch count across reload.
    await query('microsoft');
    const firstBeforeBoost = await js('document.querySelector(".app-name").textContent');
    assert.notEqual(firstBeforeBoost, 'Microsoft Word');
    await js(`(() => {
      const target = 'apps-folder:Test_9!App';
      for (let i = 0; i < 4; i++) recordRecent({ id: 'test-app-9', name: 'Microsoft Word', target });
    })()`);
    await query('microsoft');
    assert.equal(await js('document.querySelector(".app-name").textContent'), 'Microsoft Word');
    assert.equal(await js('recentItems.find(item => item.target === "apps-folder:Test_9!App")?.count'), 4);
    // Quick math calculator & Windows quick commands work in search without polluting app browsing.
    await query('128*1.5');
    assert.equal(await js('document.querySelector("#launcherQuick").hidden'), false);
    assert.equal(await js('document.querySelector("#launcherEmpty").hidden'), true);
    assert.equal(await js('document.querySelector(".quick-result")?.textContent'), '192');
    await js('document.querySelector("#appSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))');
    await pause();
    assert.match(await js('document.querySelector("#toast").textContent'), /192/);
    await query('rwglq');
    assert.equal(await js('document.querySelector("#launcherQuick").hidden'), false);
    assert.match(await js('document.querySelector("#launcherQuick").textContent'), /任务管理器/);
    await js('document.querySelector("#appSearch").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))');
    await pause();
    assert.equal(launched.at(-1), 'taskmgr.exe');
    assert.equal(await js('document.querySelector("#launcherPanel").hidden'), true);
    // Fullscreen Launchpad mode: fills display workArea, divides by display aspect ratio,
    // supports 20%–80% icon scaling and multi-page pagination, then restores cleanly.
    await js('document.querySelector("#appsButton").click()');
    await pause();
    await js('document.querySelector("#toggleLauncherMode").click()');
    await pause();
    const wa = require('electron').screen.getPrimaryDisplay().workArea;
    const fsBounds = win.getBounds();
    near(fsBounds.width, wa.width, 4, 'fullscreen launchpad width');
    near(fsBounds.height, wa.height, 4, 'fullscreen launchpad height');
    assert.equal(await js('document.querySelector("#launcherPanel").classList.contains("is-fullscreen")'), true);
    const fsMetrics = await js('launcher.getGridMetrics()');
    assert.ok(fsMetrics && fsMetrics.cols >= 4 && fsMetrics.rows >= 3 && fsMetrics.iconPx >= 24, `invalid fullscreen grid metrics: ${JSON.stringify(fsMetrics)}`);
    await js('settings.launcherIconScale = 20; launcher.render({ preserveScroll: true });');
    const px20 = await js('launcher.getGridMetrics().iconPx');
    await js('settings.launcherIconScale = 80; launcher.render({ preserveScroll: true });');
    const px80 = await js('launcher.getGridMetrics().iconPx');
    assert.ok(px80 > px20, `fullscreen icon scale 80% (${px80}px) must exceed 20% (${px20}px)`);
    await js('settings.launcherGridMode = "custom"; settings.launcherGridCols = 4; settings.launcherGridRows = 3; launcher.render();');
    assert.equal(await js('document.querySelector("#launcherPager").hidden'), false, 'pagination appears when items exceed 4x3 page');
    assert.equal(await js('document.querySelectorAll(".app-cell").length'), 12);
    await js('document.querySelector("#launcherNextPage").click()');
    assert.equal(await js('launcher.getPageState().currentPage'), 1);
    assert.match(await js('document.querySelector("#launcherPageLabel").textContent'), /^2 \/ \d+$/);
    await js('document.querySelector("#toggleLauncherMode").click()');
    await pause();
    assert.equal(await js('document.querySelector("#launcherPanel").classList.contains("is-fullscreen")'), false);
    await js('document.querySelector("#closeLauncher").click()');
    await pause();
    assert.deepEqual(errors, []);
    console.log('Launcher UI passed: button, grid, Chinese/English/pinyin search, usage boost, quick calc & commands, empty, IME, pin, filters, keyboard, refresh recovery, failed/successful launch, persistence, 720px layout, and fullscreen aspect-ratio Launchpad + pagination + 20%-80% icon scale');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
