(function initV034Controller(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeV034Controller = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function escapeHtml(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Self-contained UI orchestrator for v0.34.0 features:
   *  - Unified Dynamic Island Hub rendering (OTP auto-copy capsule + Screenshot/Download fly-in cards)
   *  - Clipboard 2.0 inline QR code preview + WinRT offline OCR modal/drawer
   *  - Glass Alt+Tab Window Switcher overlay with thumbnails, type-to-filter, 1–9 jump & close
   */
  function createV034Controller(deps = {}) {
    const getSettings = deps.getSettings || (() => ({}));
    const isEn = deps.isEn || (() => false);
    const showToast = deps.showToast || (() => {});
    const addPathsToDropShelf = deps.addPathsToDropShelf || (() => 0);
    const getDropShelfCount = deps.getDropShelfCount || (() => 0);
    const openDropShelf = deps.openDropShelf || (() => {});
    const packDropShelfZip = deps.packDropShelfZip || (() => {});
    const scheduleReportHitRects = deps.scheduleReportHitRects || (() => {});
    const syncAudioMeterTimer = deps.syncAudioMeterTimer || (() => {});
    const hasOpenStatusFlyout = deps.hasOpenStatusFlyout || (() => false);
    const isTopBarWindow = Boolean(deps.isTopBarWindow);
    const isSettingsWindow = Boolean(deps.isSettingsWindow);
    const isMirrorDock = Boolean(deps.isMirrorDock);

    const hub = window.lumeIslandHub?.createIslandHub?.({
      onChange: (snap) => renderIslandHubSnapshot(snap),
    }) || null;

    const otpDeduper = window.lumeOtpParser?.createOtpDeduper?.({ ttlMs: 60000 }) || null;
    const altTabState = window.lumeAltTabSwitcher?.createSwitcherState?.() || null;

    let altTabPinnedForFilter = false;
    let altTabThumbCache = new Map();
    let altTabIconCache = new Map();
    let altTabRenderToken = 0;
    let dropNotchLeaveTimer = null;

    function isIslandOwner() {
      if (isSettingsWindow || isMirrorDock) return false;
      const s = getSettings();
      if (!s.dynamicIsland || s.presentationMode === true) return false;
      if (!isTopBarWindow && s.topBar) return false;
      return true;
    }

    function setIslandWindowHeight(px) {
      if (isTopBarWindow && !hasOpenStatusFlyout()) {
        void window.dockAPI?.setTopBarHeight?.(px);
      } else if (!isTopBarWindow && window.__TAURI__) {
        void window.dockAPI?.setPopoverOpen?.(px > 40);
      }
    }

    function copyTextSafe(text) {
      const value = String(text || '');
      if (!value) return Promise.resolve(false);
      if (window.dockAPI?.copyClipboardText) {
        return window.dockAPI.copyClipboardText(value).then(() => true).catch(() => false);
      }
      if (navigator.clipboard?.writeText) {
        return navigator.clipboard.writeText(value).then(() => true).catch(() => false);
      }
      return Promise.resolve(false);
    }

    function renderIslandHubSnapshot(snap) {
      const hud = document.querySelector('#dynamicIslandHud');
      const actionsRow = document.querySelector('#islandQuickActions');
      const otpPill = document.querySelector('#islandOtpBadge');
      if (!hud) return;

      if (!snap?.visible || !snap.active) {
        if (actionsRow) {
          actionsRow.hidden = true;
          actionsRow.replaceChildren();
        }
        if (otpPill) {
          otpPill.hidden = true;
          otpPill.textContent = '';
        }
        hud.dataset.islandKind = '';
        if (hud.dataset.hubManaged === '1') {
          hud.dataset.hubManaged = '0';
          hud.hidden = true;
          hud.classList.remove('is-media-playing', 'is-expanded', 'is-audio-reactive', 'is-rich-card', 'is-otp-card', 'is-drop-notch');
          setIslandWindowHeight(32);
          syncAudioMeterTimer();
          scheduleReportHitRects();
        }
        return;
      }

      const ev = snap.active;
      const isRich = ev.kind === 'otp'
        || ev.kind === 'flyin-screenshot'
        || ev.kind === 'flyin-download'
        || ev.kind === 'drop-notch';
      if (!isRich) return;

      const img = document.querySelector('#islandArtImg');
      const gl = document.querySelector('#islandGlyph');
      const titleEl = document.querySelector('#islandTitle');
      const subEl = document.querySelector('#islandSub');
      const meter = document.querySelector('#islandMeter');
      const eq = document.querySelector('#islandEq');
      const ctrls = document.querySelector('#islandMediaControls');
      const drawer = document.querySelector('#islandExpandedDrawer');

      hud.dataset.hubManaged = '1';
      hud.dataset.islandKind = ev.kind;
      hud.classList.remove('is-media-playing', 'is-expanded', 'is-audio-reactive');
      hud.classList.add('is-rich-card');
      hud.classList.toggle('is-otp-card', ev.kind === 'otp');
      hud.classList.toggle('is-drop-notch', ev.kind === 'drop-notch');

      if (drawer) drawer.hidden = true;
      if (meter) meter.hidden = true;
      if (eq) eq.hidden = true;
      if (ctrls) ctrls.hidden = true;

      if (titleEl) titleEl.textContent = ev.title || '';
      if (subEl) {
        subEl.textContent = ev.sub || '';
        subEl.hidden = !ev.sub;
      }

      if (img && gl) {
        if (ev.cover && /^data:image\//i.test(ev.cover)) {
          img.src = ev.cover;
          img.hidden = false;
          gl.hidden = true;
        } else {
          img.hidden = true;
          gl.hidden = false;
          gl.textContent = ev.glyph || '✦';
        }
      }

      if (otpPill) {
        if (ev.kind === 'otp' && ev.otp?.displayCode) {
          otpPill.textContent = ev.otp.displayCode;
          otpPill.hidden = false;
        } else {
          otpPill.hidden = true;
          otpPill.textContent = '';
        }
      }

      if (actionsRow) {
        actionsRow.replaceChildren();
        const actions = Array.isArray(ev.actions) ? ev.actions : [];
        for (const act of actions) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `island-chip-btn${act.primary ? ' is-primary' : ''}`;
          btn.textContent = act.label;
          if (act.title) btn.title = act.title;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (typeof act.onClick === 'function') void act.onClick();
          });
          actionsRow.appendChild(btn);
        }
        actionsRow.hidden = actions.length === 0;
      }

      hud.hidden = false;
      if (typeof deps.applyIslandPosition === 'function') deps.applyIslandPosition();
      setIslandWindowHeight(154);
      syncAudioMeterTimer();
      scheduleReportHitRects();
    }

    function pushOtpCapsule(otp, { force = false } = {}) {
      if (!hub || !otp?.code) return false;
      if (!force && !isIslandOwner()) return false;
      if (!force && otpDeduper && !otpDeduper.accept(otp.code)) return false;

      const en = isEn();
      hub.push({
        kind: 'otp',
        dedupeKey: `otp:${otp.code}`,
        glyph: '🔐',
        title: en ? `Verification Code · ${otp.source}` : `验证码 · ${otp.source}`,
        sub: otp.snippet || '',
        otp,
        durationMs: 12000,
        actions: [
          {
            label: en ? 'Copy Code' : '一键复制',
            primary: true,
            onClick: async () => {
              const ok = await copyTextSafe(otp.code);
              showToast(ok
                ? (en ? `Copied code ${otp.code}` : `已复制验证码 ${otp.code}`)
                : (en ? 'Copy failed' : '复制验证码失败'));
              hub.dismiss(null, { force: true });
            },
          },
          {
            label: en ? 'Dismiss' : '关闭',
            onClick: () => hub.dismiss(null, { force: true }),
          },
        ],
      });
      return true;
    }

    function pushScreenshotFlyin(shot, { force = false } = {}) {
      if (!hub || !shot) return false;
      const s = getSettings();
      if (!force && (!isIslandOwner() || s.screenshotFlyin === false)) return false;

      const en = isEn();
      const id = Number(shot.id) || 0;
      const dims = shot.width && shot.height ? `${shot.width}×${shot.height}` : 'PNG';

      hub.push({
        kind: 'flyin-screenshot',
        dedupeKey: `shot:${id || shot.timestampMs || Date.now()}`,
        glyph: '📸',
        cover: typeof shot.previewDataUrl === 'string' ? shot.previewDataUrl : '',
        title: en ? 'Screenshot Captured' : '截图已就绪',
        sub: en ? `${dims} · Ready in memory` : `${dims} · 已暂存内存`,
        durationMs: 8500,
        actions: [
          {
            label: en ? 'OCR Text' : '离线识字',
            primary: true,
            onClick: async () => {
              await runClipboardOcrAndShow(id);
            },
          },
          {
            label: en ? 'Save PNG' : '存桌面',
            onClick: async () => {
              const res = await window.dockAPI?.saveClipboardImage?.(id).catch(() => null);
              if (res?.ok) {
                showToast(en ? `Saved to ${res.path || 'Desktop'}` : `已保存截图至 ${res.path || '桌面'}`);
                if (res.path) void window.dockAPI?.revealTarget?.(res.path);
              } else {
                showToast(res?.message || (en ? 'Save failed' : '保存截图失败'));
              }
              hub.dismiss(null, { force: true });
            },
          },
          {
            label: en ? 'To Shelf' : '暂存架',
            onClick: async () => {
              const res = await window.dockAPI?.saveClipboardImage?.(id).catch(() => null);
              if (res?.ok && res.path) {
                addPathsToDropShelf([res.path]);
                showToast(en ? 'Saved and added to Drop Shelf' : '已保存截图并加入文件暂存架');
              } else {
                showToast(res?.message || (en ? 'Could not add to shelf' : '加入暂存架失败'));
              }
              hub.dismiss(null, { force: true });
            },
          },
          {
            label: '×',
            title: en ? 'Dismiss' : '关闭',
            onClick: () => hub.dismiss(null, { force: true }),
          },
        ],
      });
      return true;
    }

    function pushDownloadFlyin(dl, { force = false } = {}) {
      if (!hub || !dl?.path) return false;
      const s = getSettings();
      if (!force && (!isIslandOwner() || s.downloadFlyin === false)) return false;

      const en = isEn();
      const sizeStr = formatFileSize(dl.sizeBytes);
      const actions = [
        {
          label: en ? 'Open' : '打开',
          primary: true,
          onClick: () => {
            void window.dockAPI?.openTarget?.(dl.path);
            hub.dismiss(null, { force: true });
          },
        },
        {
          label: en ? 'Folder' : '定位',
          onClick: () => {
            void window.dockAPI?.revealTarget?.(dl.path);
            hub.dismiss(null, { force: true });
          },
        },
        {
          label: en ? 'Shelf' : '暂存架',
          onClick: () => {
            addPathsToDropShelf([dl.path]);
            showToast(en ? 'Added download to Drop Shelf' : '已将下载文件加入暂存架');
            hub.dismiss(null, { force: true });
          },
        },
      ];
      if (dl.isImage) {
        actions.push({
          label: en ? 'OCR' : '识字',
          onClick: async () => {
            await runFileOcrAndShow(dl.path);
          },
        });
      }
      actions.push({
        label: '×',
        title: en ? 'Dismiss' : '关闭',
        onClick: () => hub.dismiss(null, { force: true }),
      });

      hub.push({
        kind: 'flyin-download',
        dedupeKey: `dl:${String(dl.path).toLowerCase()}`,
        glyph: dl.isImage ? '🖼' : '⬇',
        cover: typeof dl.previewDataUrl === 'string' ? dl.previewDataUrl : '',
        title: dl.name || (en ? 'Download Complete' : '下载完成'),
        sub: en ? `Downloaded · ${sizeStr}` : `下载完成 · ${sizeStr}`,
        durationMs: 8500,
        actions,
      });
      return true;
    }

    function handleIncomingNotification(item, { force = false } = {}) {
      const s = getSettings();
      if (!force && s.otpCapture === false) return false;
      const otp = window.lumeOtpParser?.extractOtpFromNotification?.(item);
      if (!otp) return false;
      return pushOtpCapsule(otp, { force });
    }

    // ---- Clipboard 2.0 QR Code & Offline OCR Inline Drawer ----
    function showClipboardPreviewBox({ mode, title, svgMarkup = '', text = '' }) {
      const box = document.querySelector('#clipboardPreviewBox');
      const titleEl = document.querySelector('#clipboardPreviewTitle');
      const bodyEl = document.querySelector('#clipboardPreviewBody');
      const copyBtn = document.querySelector('#clipboardPreviewCopyBtn');
      if (!box || !bodyEl) return;
      if (titleEl) titleEl.textContent = title || '';
      bodyEl.replaceChildren();
      if (mode === 'qr' && svgMarkup) {
        const wrap = document.createElement('div');
        wrap.className = 'clip-qr-stage';
        wrap.innerHTML = svgMarkup;
        const caption = document.createElement('small');
        caption.className = 'clip-qr-caption';
        caption.textContent = text.length > 72 ? `${text.slice(0, 72)}…` : text;
        bodyEl.append(wrap, caption);
        if (copyBtn) {
          copyBtn.hidden = false;
          copyBtn.onclick = async () => {
            await copyTextSafe(text);
            showToast(isEn() ? 'Copied source text' : '已复制原始文本');
          };
        }
      } else {
        const pre = document.createElement('pre');
        pre.className = 'clip-ocr-result';
        pre.textContent = text || '';
        bodyEl.appendChild(pre);
        if (copyBtn) {
          copyBtn.hidden = !text;
          copyBtn.onclick = async () => {
            await copyTextSafe(text);
            showToast(isEn() ? 'Copied OCR text' : '已复制识别文字');
          };
        }
      }
      box.hidden = false;
      scheduleReportHitRects();
    }

    function hideClipboardPreviewBox() {
      const box = document.querySelector('#clipboardPreviewBox');
      if (box) box.hidden = true;
      scheduleReportHitRects();
    }

    function showQrForText(text) {
      const raw = String(text || '').trim();
      if (!raw) return;
      const svg = window.lumeQrCode?.renderQrSvg?.(raw, {
        sizePx: 148,
        quietZone: 3,
        fg: '#0f172a',
        bg: '#ffffff',
      });
      if (!svg) {
        showToast(isEn() ? 'Text too long for QR code (max ~270 bytes)' : '内容过长，超出离线二维码容量（约 270 字节）');
        return;
      }
      showClipboardPreviewBox({
        mode: 'qr',
        title: isEn() ? 'Offline QR Code (Scan with Phone)' : '离线二维码（手机扫码直达）',
        svgMarkup: svg,
        text: raw,
      });
    }

    async function runClipboardOcrAndShow(id) {
      const en = isEn();
      if (!window.dockAPI?.ocrClipboardImage) {
        showToast(en ? 'Offline OCR requires the Windows desktop app' : '离线 OCR 需在 Windows 客户端内运行');
        return null;
      }
      showToast(en ? 'Recognizing text offline…' : '正在调用 Win11 离线 OCR 识别文字…');
      const res = await window.dockAPI.ocrClipboardImage(id).catch(() => null);
      if (res?.ok && res.text) {
        await copyTextSafe(res.text);
        showToast(en ? 'OCR text copied to clipboard' : `已离线识别 ${res.lines?.length || 1} 行文字并自动复制`);
        const clipPop = document.querySelector('#clipboardPopover');
        if (clipPop && !clipPop.hidden) {
          showClipboardPreviewBox({
            mode: 'ocr',
            title: en ? 'Offline OCR Result (Copied)' : 'Win11 离线识字结果（已复制）',
            text: res.text,
          });
        } else if (hub) {
          hub.push({
            kind: 'otp',
            dedupeKey: `ocr-res:${Date.now()}`,
            glyph: '文',
            title: en ? 'OCR Text Copied' : '离线识字完成（已复制）',
            sub: res.text.replace(/\s+/g, ' ').slice(0, 80),
            durationMs: 6500,
            actions: [
              {
                label: en ? 'Copy Again' : '再复制',
                primary: true,
                onClick: async () => {
                  await copyTextSafe(res.text);
                  showToast(en ? 'Copied' : '已复制');
                },
              },
              { label: '×', onClick: () => hub.dismiss(null, { force: true }) },
            ],
          });
        }
        return res;
      }
      showToast(res?.message || (en ? 'No text detected in image' : '未识别到文字'));
      return res;
    }

    async function runFileOcrAndShow(filePath) {
      const en = isEn();
      if (!window.dockAPI?.ocrImageFile) {
        showToast(en ? 'Offline OCR requires the Windows desktop app' : '离线 OCR 需在 Windows 客户端内运行');
        return null;
      }
      showToast(en ? 'Recognizing text offline…' : '正在调用 Win11 离线 OCR 识别图片文字…');
      const res = await window.dockAPI.ocrImageFile(filePath).catch(() => null);
      if (res?.ok && res.text) {
        await copyTextSafe(res.text);
        showToast(en ? 'OCR text copied to clipboard' : `已离线识别 ${res.lines?.length || 1} 行文字并自动复制`);
        hub?.dismiss?.(null, { force: true });
      } else {
        showToast(res?.message || (en ? 'No text detected in image' : '未识别到文字'));
      }
      return res;
    }

    // ---- Glass Enhanced Alt+Tab Window Switcher ----
    function getAltTabOverlay() {
      return document.querySelector('#altTabOverlay');
    }

    function renderAltTabOverlay() {
      const overlay = getAltTabOverlay();
      const grid = document.querySelector('#altTabGrid');
      const countEl = document.querySelector('#altTabCount');
      const emptyEl = document.querySelector('#altTabEmpty');
      if (!overlay || !grid || !altTabState) return;

      const snap = altTabState.snapshot();
      overlay.hidden = !snap.open;
      if (!snap.open) {
        scheduleReportHitRects();
        return;
      }

      if (countEl) {
        countEl.textContent = isEn()
          ? `${snap.items.length} window${snap.items.length === 1 ? '' : 's'}`
          : `${snap.items.length} 个窗口`;
      }
      if (emptyEl) emptyEl.hidden = snap.items.length > 0;

      const token = ++altTabRenderToken;
      grid.replaceChildren();

      snap.items.forEach((win, idx) => {
        const card = document.createElement('div');
        card.className = `alttab-card${idx === snap.selectedIndex ? ' is-selected' : ''}${win.minimized ? ' is-minimized' : ''}`;
        card.setAttribute('role', 'option');
        card.setAttribute('aria-selected', String(idx === snap.selectedIndex));
        card.dataset.hwnd = String(win.hwnd);
        card.dataset.index = String(idx);

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'alttab-thumb-wrap';

        const cachedThumb = altTabThumbCache.get(win.hwnd);
        if (cachedThumb) {
          const img = document.createElement('img');
          img.className = 'alttab-thumb';
          img.src = cachedThumb;
          img.alt = '';
          thumbWrap.appendChild(img);
        } else {
          const ph = document.createElement('div');
          ph.className = 'alttab-thumb-placeholder';
          ph.textContent = (win.appName || win.title || 'W').slice(0, 2).toUpperCase();
          thumbWrap.appendChild(ph);
          if (window.dockAPI?.captureWindowThumbnail) {
            void window.dockAPI.captureWindowThumbnail(win.hwnd).then((url) => {
              if (!url || !/^data:image\//i.test(url)) return;
              altTabThumbCache.set(win.hwnd, url);
              if (token !== altTabRenderToken || !altTabState.isOpen()) return;
              const img = document.createElement('img');
              img.className = 'alttab-thumb';
              img.src = url;
              img.alt = '';
              thumbWrap.replaceChildren(img);
            }).catch(() => {});
          }
        }

        if (idx < 9) {
          const numBadge = document.createElement('span');
          numBadge.className = 'alttab-num-badge';
          numBadge.textContent = String(idx + 1);
          thumbWrap.appendChild(numBadge);
        }

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'alttab-close-btn';
        closeBtn.title = isEn() ? 'Close window (Delete / Ctrl+W)' : '关闭窗口 (Delete / Ctrl+W)';
        closeBtn.setAttribute('aria-label', closeBtn.title);
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          void closeAltTabWindow(win.hwnd);
        });
        thumbWrap.appendChild(closeBtn);

        const meta = document.createElement('div');
        meta.className = 'alttab-meta';
        const iconSlot = document.createElement('span');
        iconSlot.className = 'alttab-app-icon';
        const cachedIcon = win.exe ? altTabIconCache.get(win.exe) : null;
        if (cachedIcon) {
          const ic = document.createElement('img');
          ic.src = cachedIcon;
          ic.alt = '';
          iconSlot.appendChild(ic);
        } else {
          iconSlot.textContent = (win.appName || '?').slice(0, 1).toUpperCase();
          if (win.exe && window.dockAPI?.getIcon) {
            void window.dockAPI.getIcon(win.exe).then((url) => {
              if (!url || !/^data:image\//i.test(url)) return;
              altTabIconCache.set(win.exe, url);
              if (token !== altTabRenderToken || !altTabState.isOpen()) return;
              const ic = document.createElement('img');
              ic.src = url;
              ic.alt = '';
              iconSlot.replaceChildren(ic);
            }).catch(() => {});
          }
        }

        const titles = document.createElement('div');
        titles.className = 'alttab-titles';
        const titleStrong = document.createElement('strong');
        titleStrong.textContent = win.title || win.appName || 'Window';
        const appSmall = document.createElement('small');
        appSmall.textContent = win.minimized
          ? `${win.appName || ''} · ${isEn() ? 'Minimized' : '已最小化'}`
          : (win.appName || '');
        titles.append(titleStrong, appSmall);
        meta.append(iconSlot, titles);

        card.append(thumbWrap, meta);
        card.addEventListener('mouseenter', () => {
          altTabState.selectIndex(idx);
          grid.querySelectorAll('.alttab-card').forEach((el, i) => {
            el.classList.toggle('is-selected', i === idx);
            el.setAttribute('aria-selected', String(i === idx));
          });
        });
        card.addEventListener('click', () => {
          altTabState.selectIndex(idx);
          void commitAltTabSelection();
        });
        grid.appendChild(card);
      });

      const activeCard = grid.children[snap.selectedIndex];
      activeCard?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      scheduleReportHitRects();
    }

    async function openOrStepAltTab({ step = 1, preview = false } = {}) {
      if (!altTabState || isSettingsWindow || isTopBarWindow || isMirrorDock) return;
      if (!preview && getSettings().presentationMode === true) return;
      if (altTabState.isOpen()) {
        altTabState.step(step);
        renderAltTabOverlay();
        return;
      }

      altTabPinnedForFilter = Boolean(preview);
      altTabThumbCache.clear();
      let list = [];
      try {
        const res = await window.dockAPI?.listWindows?.();
        if (Array.isArray(res?.windows)) list = res.windows;
        else if (Array.isArray(res)) list = res;
      } catch {}

      if (!list.length && preview) {
        list = [
          { hwnd: 'demo-1', appName: 'VS Code', title: 'Lume Dock — v0.34.0 Architecture', exe: 'code.exe', exeKey: 'code', active: true, minimized: false },
          { hwnd: 'demo-2', appName: 'Chrome', title: 'GitHub · lume-dock-windows', exe: 'chrome.exe', exeKey: 'chrome', active: false, minimized: false },
          { hwnd: 'demo-3', appName: 'Windows Terminal', title: 'cargo test --lib', exe: 'wt.exe', exeKey: 'wt', active: false, minimized: false },
          { hwnd: 'demo-4', appName: 'WeChat', title: '产品讨论群 (3)', exe: 'wechat.exe', exeKey: 'wechat', active: false, minimized: true },
        ];
      }
      if (!list.length) {
        void window.dockAPI?.clearAltTabSession?.();
        return;
      }

      altTabState.openWith(list, { step });
      const searchInput = document.querySelector('#altTabSearchInput');
      if (searchInput) searchInput.value = '';

      if (window.__TAURI__) {
        void window.dockAPI?.setPopoverOpen?.(true);
      }
      renderAltTabOverlay();
      if (preview) {
        requestAnimationFrame(() => searchInput?.focus());
      }
    }

    async function commitAltTabSelection() {
      if (!altTabState?.isOpen()) return;
      const picked = altTabState.selectedWindow();
      closeAltTabOverlay({ notifyHook: true });
      if (picked && picked.hwnd && !String(picked.hwnd).startsWith('demo-')) {
        await window.dockAPI?.windowAction?.({ action: 'activate', hwnd: String(picked.hwnd) }).catch(() => null);
      } else if (picked && String(picked.hwnd).startsWith('demo-')) {
        showToast(isEn() ? `Preview selected: ${picked.appName}` : `预览切换至：${picked.appName}`);
      }
    }

    async function closeAltTabWindow(hwnd) {
      if (!altTabState?.isOpen() || !hwnd) return;
      if (!String(hwnd).startsWith('demo-')) {
        await window.dockAPI?.windowAction?.({ action: 'close', hwnd: String(hwnd) }).catch(() => null);
      }
      altTabState.removeHwnd(hwnd);
      if (!altTabState.isOpen()) {
        closeAltTabOverlay({ notifyHook: true });
      } else {
        renderAltTabOverlay();
      }
    }

    function closeAltTabOverlay({ notifyHook = true } = {}) {
      if (!altTabState) return;
      altTabPinnedForFilter = false;
      altTabState.close();
      const overlay = getAltTabOverlay();
      if (overlay) overlay.hidden = true;
      if (notifyHook) void window.dockAPI?.clearAltTabSession?.();
      if (window.__TAURI__ && !hasOpenStatusFlyout()) {
        void window.dockAPI?.setPopoverOpen?.(false);
      }
      scheduleReportHitRects();
    }

    // Bind static DOM controls once
    document.querySelector('#clipboardPreviewCloseBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideClipboardPreviewBox();
    });

    const altTabSearch = document.querySelector('#altTabSearchInput');
    altTabSearch?.addEventListener('input', () => {
      if (!altTabState?.isOpen()) return;
      altTabPinnedForFilter = true;
      void window.dockAPI?.clearAltTabSession?.();
      altTabState.setQuery(altTabSearch.value);
      renderAltTabOverlay();
    });

    document.querySelector('#altTabCloseOverlayBtn')?.addEventListener('click', () => {
      closeAltTabOverlay({ notifyHook: true });
    });

    getAltTabOverlay()?.addEventListener('click', (e) => {
      if (e.target === getAltTabOverlay()) {
        closeAltTabOverlay({ notifyHook: true });
      }
    });

    window.addEventListener('keydown', (e) => {
      if (!altTabState?.isOpen()) return;
      const inSearch = document.activeElement === altTabSearch;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeAltTabOverlay({ notifyHook: true });
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        void commitAltTabSelection();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        altTabState.step(e.shiftKey ? -1 : 1);
        renderAltTabOverlay();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        altTabState.step(1);
        renderAltTabOverlay();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        altTabState.step(-1);
        renderAltTabOverlay();
        return;
      }
      if ((e.key === 'Delete' && !inSearch) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w')) {
        e.preventDefault();
        const sel = altTabState.selectedWindow();
        if (sel) void closeAltTabWindow(sel.hwnd);
        return;
      }
      if (!inSearch && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const snap = altTabState.snapshot();
        if (idx < snap.items.length) {
          e.preventDefault();
          altTabState.selectIndex(idx);
          void commitAltTabSelection();
          return;
        }
      }
      if (!inSearch && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1 && altTabSearch) {
        altTabPinnedForFilter = true;
        void window.dockAPI?.clearAltTabSession?.();
        altTabSearch.focus();
      }
    });

    function openDropNotch({ droppedPaths = null, force = false } = {}) {
      if (!hub) return false;
      const s = getSettings();
      if (!force && (s.dropNotch === false || !isIslandOwner())) return false;
      clearTimeout(dropNotchLeaveTimer);
      dropNotchLeaveTimer = null;
      const en = isEn();
      const count = getDropShelfCount();
      if (Array.isArray(droppedPaths) && droppedPaths.length > 0) {
        const added = addPathsToDropShelf(droppedPaths);
        const total = getDropShelfCount();
        const firstName = String(droppedPaths[0] || '').split(/[\\/]/).filter(Boolean).pop() || '文件';
        const title = droppedPaths.length === 1
          ? (en ? `Stashed · ${firstName}` : `已存入灵动岛托盘 · ${firstName}`)
          : (en ? `Stashed ${droppedPaths.length} files` : `已存入 ${droppedPaths.length} 个文件到暂存托盘`);
        const sub = en
          ? `Drop Shelf now holds ${total} item(s)${added === 0 ? ' (already stashed)' : ''}`
          : `文件暂存架共 ${total} 项 · 可随时一键打包 ZIP 或复制路径`;
        hub.push({
          kind: 'drop-notch',
          dedupeKey: 'drop-notch-tray',
          glyph: '📥',
          title,
          sub,
          durationMs: 7500,
          actions: [
            {
              label: en ? 'Open Shelf' : '打开暂存架',
              primary: true,
              onClick: () => {
                hub.dismiss(null, { force: true });
                void openDropShelf();
              },
            },
            {
              label: en ? 'Pack ZIP' : '打包 ZIP',
              onClick: () => {
                hub.dismiss(null, { force: true });
                void packDropShelfZip();
              },
            },
            {
              label: en ? 'Copy Path' : '复制路径',
              onClick: async () => {
                const ok = await copyTextSafe(droppedPaths.join('\n'));
                showToast(ok ? (en ? 'Copied file paths' : '已复制文件路径') : (en ? 'Copy failed' : '复制失败'));
              },
            },
            {
              label: '×',
              onClick: () => hub.dismiss(null, { force: true }),
            },
          ],
        });
        return true;
      }
      hub.push({
        kind: 'drop-notch',
        dedupeKey: 'drop-notch-tray',
        glyph: '📥',
        title: en ? 'Drop Files into Notch Tray' : '释放文件到灵动岛临时托盘',
        sub: en
          ? `Release here to stash instantly · ${count} item(s) waiting in Drop Shelf`
          : `松手即可暂存，跨应用随时取用 · 当前暂存架已有 ${count} 项`,
        durationMs: 9000,
        actions: count > 0
          ? [
              {
                label: en ? `Open Shelf (${count})` : `查看暂存 (${count})`,
                primary: true,
                onClick: () => {
                  hub.dismiss(null, { force: true });
                  void openDropShelf();
                },
              },
              {
                label: en ? 'Pack ZIP' : '打包 ZIP',
                onClick: () => {
                  hub.dismiss(null, { force: true });
                  void packDropShelfZip();
                },
              },
              {
                label: '×',
                onClick: () => hub.dismiss(null, { force: true }),
              },
            ]
          : [
              {
                label: en ? 'Cancel' : '取消',
                onClick: () => hub.dismiss(null, { force: true }),
              },
            ],
      });
      return true;
    }

    function scheduleCloseDropNotch() {
      clearTimeout(dropNotchLeaveTimer);
      dropNotchLeaveTimer = setTimeout(() => {
        const snap = hub?.getSnapshot?.();
        if (snap?.active?.kind === 'drop-notch') {
          hub.dismiss(snap.active.id, { force: false });
        }
      }, 700);
    }

    // Sync Island hover state with hub & accept HTML5 file drops directly onto Drop Notch
    const hudEl = document.querySelector('#dynamicIslandHud');
    hudEl?.addEventListener('pointerenter', () => {
      if (hudEl.dataset.hubManaged === '1') hub?.setHover?.(true);
    });
    hudEl?.addEventListener('pointerleave', () => {
      if (hudEl.dataset.hubManaged === '1') hub?.setHover?.(false);
    });
    hudEl?.addEventListener('dragover', (event) => {
      if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      hudEl.classList.add('is-drop-active');
      if (hudEl.dataset.islandKind !== 'drop-notch') {
        openDropNotch({ force: false });
      }
    });
    hudEl?.addEventListener('dragleave', (event) => {
      if (event.relatedTarget && hudEl.contains(event.relatedTarget)) return;
      hudEl.classList.remove('is-drop-active');
    });
    hudEl?.addEventListener('drop', (event) => {
      if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
      event.preventDefault();
      event.stopPropagation();
      hudEl.classList.remove('is-drop-active');
      const paths = [...(event.dataTransfer?.files || [])]
        .map((f) => window.dockAPI?.getPathForFile?.(f) || f.path || '')
        .filter(Boolean);
      if (paths.length) {
        openDropNotch({ droppedPaths: paths, force: true });
      }
    });

    // Subscribe to backend v0.34.0 / v0.35.0 events
    if (!isSettingsWindow && !isMirrorDock) {
      window.dockAPI?.onClipboardScreenshot?.((shot) => {
        pushScreenshotFlyin(shot);
      });
      window.dockAPI?.onDownloadCompleted?.((dl) => {
        pushDownloadFlyin(dl);
      });
      window.dockAPI?.onNotificationArrived?.((item) => {
        handleIncomingNotification(item);
      });
      window.dockAPI?.onDropNotchHover?.((payload) => {
        if (payload?.active) {
          openDropNotch({ force: false });
        } else {
          scheduleCloseDropNotch();
        }
      });
      window.dockAPI?.onAltTabStep?.((payload) => {
        if (getSettings().glassAltTab === true) {
          void openOrStepAltTab({ step: Number(payload?.step) < 0 ? -1 : 1, preview: false });
        }
      });
      window.dockAPI?.onAltTabCommit?.(() => {
        if (altTabState?.isOpen() && !altTabPinnedForFilter) {
          void commitAltTabSelection();
        }
      });
      window.dockAPI?.onAltTabCancel?.(() => {
        if (altTabState?.isOpen()) {
          closeAltTabOverlay({ notifyHook: false });
        }
      });
    }

    return {
      hub,
      pushOtpCapsule,
      pushScreenshotFlyin,
      pushDownloadFlyin,
      openDropNotch,
      handleIncomingNotification,
      showQrForText,
      hideClipboardPreviewBox,
      runClipboardOcrAndShow,
      runFileOcrAndShow,
      openOrStepAltTab,
      commitAltTabSelection,
      closeAltTabOverlay,
      isAltTabOpen: () => Boolean(altTabState?.isOpen?.()),
      isHubHoldingIsland: () => Boolean(hub?.getSnapshot?.()?.visible),
      setQuietMode: (q) => {
        hub?.setQuietMode?.(q);
        if (q?.presentationMode || q?.fullscreenGame) {
          if (altTabState?.isOpen()) closeAltTabOverlay({ notifyHook: true });
        }
      },
      dismissHub: () => hub?.dismiss?.(null, { force: true }),
    };
  }

  return {
    createV034Controller,
    formatFileSize,
  };
});
