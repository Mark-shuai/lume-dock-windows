const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { safeCaptureToFile } = require('./safe-capture.cjs');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'lume-appearance-')));
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 760, show: false, webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.webContents.setBackgroundThrottling(false);
  const js = (source) => win.webContents.executeJavaScript(source);
  const pause = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(check, label, timeoutMs = 6000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await check()) return;
      await pause(100);
    }
    assert.fail('Timed out: ' + label);
  }
  const imagesLoaded = () => js(`Promise.all([...document.images].map(image => image.decode().catch(() => {}))).then(() => [...document.images].every(image => image.naturalWidth > 0))`);
  async function screenshot(name) { await pause(); await safeCaptureToFile(win, path.join(__dirname, '../docs/', name), name); }
  try {
    await win.loadFile(path.join(__dirname, '../renderer/index.html'));
    win.showInactive();
    win.webContents.focus();
    await js('window.dockReady');
    assert.equal(await imagesLoaded(), true);
    const restAlign = await js(`(() => {
      const dockEl = document.querySelector('#dock');
      const cell = document.querySelectorAll('.dock-item')[4];
      const dockRect = dockEl.getBoundingClientRect();
      const shelfTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-top'));
      const pillTop = dockRect.top + shelfTop;
      const pillBottom = dockRect.bottom - 4;
      const pillCenterY = (pillTop + pillBottom) / 2;
      const cellRect = cell.getBoundingClientRect();
      const cellCenterY = (cellRect.top + cellRect.bottom) / 2;
      cell.classList.add('is-running');
      const dotBottom = parseFloat(getComputedStyle(cell, '::after').bottom);
      const dotHeight = parseFloat(getComputedStyle(cell, '::after').height);
      cell.classList.remove('is-running');
      return {
        topGap: Math.round((cellRect.top - pillTop) * 10) / 10,
        bottomGap: Math.round((pillBottom - cellRect.bottom) * 10) / 10,
        centerDiff: Math.abs(cellCenterY - pillCenterY),
        dotBottom,
        dotHeight,
      };
    })()`);
    assert.ok(restAlign.centerDiff <= 0.5, `resting icons should sit vertically centered inside Dock pill: ${JSON.stringify(restAlign)}`);
    assert.equal(restAlign.topGap, restAlign.bottomGap, `top & bottom glass padding should match: ${JSON.stringify(restAlign)}`);
    assert.ok(restAlign.dotBottom === -6 && restAlign.dotHeight === 4, `running dot should hug icon snugly inside bottom margin: ${JSON.stringify(restAlign)}`);
    // Verify clock tile stays vertically centered and scales proportionally with iconSize across default (64px), compact (48px), tiny (32px), and detached floating modes without protruding out of the glass pill.
    const measureClock = () => js(`(() => {
      const dockRect = document.querySelector('#dock').getBoundingClientRect();
      const shelfTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-top'));
      const pillTop = dockRect.top + shelfTop;
      const pillBottom = dockRect.bottom - 4;
      const pillCenterY = (pillTop + pillBottom) / 2;
      const iconRect = document.querySelectorAll('.dock-item')[2].getBoundingClientRect();
      const iconCenterY = (iconRect.top + iconRect.bottom) / 2;
      const btn = document.querySelector('#dockClockBtn');
      const br = btn.getBoundingClientRect();
      return {
        diffPill: Math.round(Math.abs((br.top + br.bottom) / 2 - pillCenterY) * 10) / 10,
        diffIcon: Math.round(Math.abs((br.top + br.bottom) / 2 - iconCenterY) * 10) / 10,
        h: Math.round(br.height),
        w: Math.round(br.width),
        insidePill: br.top >= pillTop + 1.5 && br.bottom <= pillBottom - 1.5,
      };
    })()`);
    await js(`settings.showDockClock = true; settings.dockClockPosition = 'right'; settings.iconSize = 64; settings.dockPaddingY = 12; applyDockPreferences(); renderDock();`);
    await pause(80);
    const inline64 = await measureClock();
    await js(`settings.iconSize = 48; applyDockPreferences(); renderDock();`);
    await pause(80);
    const inline48 = await measureClock();
    await js(`settings.iconSize = 32; settings.dockPaddingY = 6; applyDockPreferences(); renderDock();`);
    await pause(80);
    const inline32 = await measureClock();
    await js(`settings.iconSize = 48; settings.dockPaddingY = 12; settings.dockClockPosition = 'float-right'; applyDockPreferences(); renderDock(); positionFloatClock();`);
    await pause(80);
    const float48 = await measureClock();
    await js(`settings.iconSize = 64; applyDockPreferences(); renderDock(); positionFloatClock();`);
    await pause(80);
    const float64 = await measureClock();
    await js(`settings.showDockClock = false; settings.dockClockPosition = 'right'; settings.iconSize = 64; settings.dockPaddingY = 12; applyDockPreferences(); renderDock();`);
    await pause(80);
    const clockAlign = { inline64, inline48, inline32, float48, float64 };
    const expectedH = { inline64: 60, inline48: 60, inline32: 38, float48: 60, float64: 60 };
    for (const [label, m] of Object.entries(clockAlign)) {
      assert.ok(
        m.diffPill <= 1 && m.diffIcon <= 1 && m.h === expectedH[label] && (!label.startsWith('inline') || m.insidePill),
        `clock tile (${label}) should preserve user size when fitting or clamp cleanly inside glass pill (expected h=${expectedH[label]}): ${JSON.stringify(clockAlign)}`,
      );
    }
    assert.ok(inline32.w < inline48.w && inline48.w === inline64.w, `clock width must stay at user width when fitting and shrink when clamped: ${JSON.stringify(clockAlign)}`);
    await win.webContents.debugger.attach('1.3');
    await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled', { enabled: true });
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const point = await js(`(() => { const cell = document.querySelectorAll('.dock-item')[4]; const rect = cell.getBoundingClientRect(); return { x: Math.round(rect.x + rect.width/2), y: Math.round(rect.y + 45) }; })()`);
    await js(`document.querySelector('#dockRow').dispatchEvent(new PointerEvent('pointermove', {clientX:${point.x}, clientY:${point.y}, pointerType:'mouse', bubbles:true}))`);
    await js(`document.querySelectorAll('.dock-icon')[4].focus()`);
    await until(() => js(`Number(document.querySelectorAll('.dock-item')[4].style.getPropertyValue('--dock-scale')) > 1.5 && getComputedStyle(document.querySelectorAll('.dock-item')[4].querySelector('.dock-label')).opacity === '1'`), 'magnify scale > 1.5 and tooltip visible');
    await pause(250);
    const magnified = await js(`(() => { const cells = [...document.querySelectorAll('.dock-item')]; return { scales: cells.map(cell => Number(cell.style.getPropertyValue('--dock-scale'))), offsets: cells.map(cell => parseFloat(cell.style.getPropertyValue('--dock-shift'))), tooltip: getComputedStyle(cells[4].querySelector('.dock-label')).opacity, rows: cells.map(cell => ({left:cell.getBoundingClientRect().left, right:cell.getBoundingClientRect().right})) }; })()`);
    assert.ok(magnified.scales[4] > 1.5, JSON.stringify(magnified));
    assert.ok(magnified.scales[4] > magnified.scales[3] && magnified.scales[3] > magnified.scales[2]);
    assert.ok(magnified.offsets[1] < 0 && magnified.offsets[7] > 0);
    assert.equal(magnified.tooltip, '1');
    assert.ok(magnified.rows[0].left >= 0 && magnified.rows.at(-1).right <= 1100);
    await screenshot('macos-dock-preview.png');
    await js(`document.activeElement.blur(); document.querySelector('#dockRow').dispatchEvent(new PointerEvent('pointerleave'))`);
    await until(() => js(`[...document.querySelectorAll('.dock-item')].every(cell => Math.abs(Number(cell.style.getPropertyValue('--dock-scale')) - 1) < .002)`), 'pointerleave reset convergence');
    assert.ok(await js(`[...document.querySelectorAll('.dock-item')].every(cell => Math.abs(Number(cell.style.getPropertyValue('--dock-scale')) - 1) < .002)`));
    await js(`document.body.classList.add('no-magnify'); dockMotion.reset()`);
    await js(`document.querySelector('#dockRow').dispatchEvent(new PointerEvent('pointermove', {clientX:${point.x}, clientY:${point.y}, pointerType:'mouse', bubbles:true}))`);
    await pause();
    assert.ok(await js(`[...document.querySelectorAll('.dock-item')].every(cell => Number(cell.style.getPropertyValue('--dock-scale')) === 1)`));
    await js(`document.body.classList.remove('no-magnify')`);
    win.webContents.setBackgroundThrottling(false);
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await js(`document.querySelector('#dockRow').dispatchEvent(new PointerEvent('pointermove', {clientX:${point.x}, clientY:${point.y}, pointerType:'mouse', bubbles:true}))`);
    await pause();
    assert.ok(await js(`[...document.querySelectorAll('.dock-item')].every(cell => Number(cell.style.getPropertyValue('--dock-scale')) === 1)`));
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [] });
    win.webContents.debugger.detach();
    await js('launcher.open()');
    assert.equal(await imagesLoaded(), true);
    assert.match(await js('document.querySelector("#launcherStatus").textContent'), /外观预览/);
    await pause();
    assert.equal(await js('getComputedStyle(document.querySelector("#dock")).visibility'), 'hidden');
    await screenshot('macos-apps-preview.png');
    await js(`document.querySelector('.app-pin').click()`);
    assert.ok(await js('items.every(item => !item.target.startsWith("preview:"))'));
    await js('launcher.close()');
    win.setBounds({width:720,height:760});
    await pause();
    assert.ok(await js(`document.querySelector('#dockRow').classList.contains('is-scrollable')`), '64px icons retain the selected size and scroll on narrow screens');
    await js(`settings.iconSize = 40; applyDockPreferences(); dockMotion.refresh()`);
    await pause();
    assert.ok(await js(`document.querySelector('#dockRow').scrollWidth === document.querySelector('#dockRow').clientWidth`), '40px icons fit at 720px');
    assert.equal(await imagesLoaded(), true);
    // With many entries, the visible strip remains scrollable and all assets resolve.
    await js(`for (let i=0;i<25;i++) items.push({id:'extra-'+i,name:'App '+i,target:'preview-extra-'+i}); renderDock()`);
    assert.ok(await js(`document.querySelector('#dockRow').scrollWidth > document.querySelector('#dockRow').clientWidth`));
    console.log('Appearance UI passed: real icon assets, continuous magnification, neighbor displacement, tooltip, reset, disable, reduced motion, browser preview and overflow');
    app.exit(0);
  } catch (error) { console.error(error); app.exit(1); }
});
