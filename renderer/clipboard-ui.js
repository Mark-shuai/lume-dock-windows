(function initClipboardUi(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeClipboardUi = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const CLIP_SVG = Object.freeze({
    ocr: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5V3.5A1 1 0 0 1 3.5 2.5H5M11 2.5h1.5a1 1 0 0 1 1 1V5M13.5 11v1.5a1 1 0 0 1-1 1H11M5 13.5H3.5a1 1 0 0 1-1-1V11"/><path d="M5.5 6h5M8 6v4.5"/></svg>',
    save: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.2M5.2 7.2 8 10l2.8-2.8M3 12.8h10"/></svg>',
    shelf: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.2 5.2 8 2.4l5.8 2.8L8 8 2.2 5.2Z"/><path d="M2.2 8.2 8 11l5.8-2.8M2.2 11.2 8 14l5.8-2.8"/></svg>',
    qr: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="4" height="4" rx=".6"/><rect x="9.5" y="2.5" width="4" height="4" rx=".6"/><rect x="2.5" y="9.5" width="4" height="4" rx=".6"/><path d="M9.5 9.5h1.5v1.5M12.5 9.5h1v4h-4v-1"/></svg>',
    pin: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2.5h4l-.6 4 2.1 2v1H8.7v3.8L8 14l-.7-.7V9.5H4.5v-1l2.1-2L6 2.5Z"/></svg>',
  });

  /**
   * Self-contained Clipboard History 2.0 Popover controller:
   * in-memory text/image list, pinning, CSS color swatches, offline QR code & WinRT OCR hooks.
   */
  function createClipboardUiController(deps = {}) {
    const getPopover = deps.getPopover || (() => document.querySelector('#clipboardPopover'));
    const getSettings = deps.getSettings || (() => ({}));
    const getV034Ctrl = deps.getV034Ctrl || (() => window.lumeV034 || null);
    const openStatusFlyout = deps.openStatusFlyout || (async () => false);
    const closeAllStatusFlyouts = deps.closeAllStatusFlyouts || (() => {});
    const addPathsToDropShelf = deps.addPathsToDropShelf || (() => {});
    const showToast = deps.showToast || (() => {});
    const isTopBarWindow = Boolean(deps.isTopBarWindow);
    const isSettingsWindow = Boolean(deps.isSettingsWindow);
    const isMirrorDock = Boolean(deps.isMirrorDock);

    let filterTab = 'all';
    let items = [];

    function render() {
      const listEl = document.querySelector('#clipboardPopoverList');
      const emptyEl = document.querySelector('#clipboardPopoverEmpty');
      const query = String(document.querySelector('#clipboardSearchInput')?.value || '').trim().toLowerCase();
      if (!listEl) return;
      const settings = getSettings();
      const v034Ctrl = getV034Ctrl();

      document.querySelectorAll('#clipboardFilterTabs [data-clip-tab]').forEach(btn => {
        btn.setAttribute('aria-selected', String(btn.dataset.clipTab === filterTab));
      });
      const filtered = (Array.isArray(items) ? items : []).filter(item => {
        if (filterTab === 'pinned' && !item.pinned) return false;
        if (filterTab === 'image' && item.kind !== 'image') return false;
        if (!query) return true;
        const hay = `${item.preview || ''} ${item.text || ''} ${item.kind === 'image' ? 'image 图片 截图' : ''}`.toLowerCase();
        return hay.includes(query);
      });
      listEl.replaceChildren();
      if (emptyEl) {
        emptyEl.hidden = filtered.length > 0;
        if (!settings.clipboardHistory && !items.length) {
          emptyEl.textContent = '剪贴板历史当前未开启，可在设置 -> 模块与启动台一键启用（纯内存不落盘）';
        } else if (query) {
          emptyEl.textContent = `未找到包含「${query}」的剪贴板记录`;
        } else {
          emptyEl.textContent = '暂无剪贴板记录；开启后复制文本或截图将纯内存暂存于此';
        }
      }
      for (const item of filtered) {
        const row = document.createElement('div');
        row.className = `clip-row${item.pinned ? ' is-pinned' : ''}`;
        row.setAttribute('role', 'listitem');
        const mainBtn = document.createElement('button');
        mainBtn.type = 'button';
        mainBtn.className = 'clip-row-main';
        if (item.kind === 'image' && typeof item.imageDataUrl === 'string' && item.imageDataUrl.startsWith('data:image/')) {
          const img = document.createElement('img');
          img.className = 'clip-thumb';
          img.src = item.imageDataUrl;
          img.alt = '';
          mainBtn.appendChild(img);
        } else if (item.kind !== 'image') {
          const swatch = window.lumeQrCode?.parseColorSwatch?.(item.text || item.preview || '');
          if (swatch) {
            const chip = document.createElement('span');
            chip.className = 'clip-color-swatch';
            chip.style.background = swatch.css;
            chip.title = `${swatch.label} (${swatch.format})`;
            mainBtn.appendChild(chip);
          }
        }
        const col = document.createElement('span');
        col.className = 'clip-copy-col';
        const txt = document.createElement('span');
        txt.className = 'clip-text';
        txt.textContent = item.kind === 'image'
          ? (item.preview || `图片 ${item.width || 0}×${item.height || 0}`)
          : (item.preview || item.text || '');
        const meta = document.createElement('span');
        meta.className = 'clip-meta';
        const ts = Number(item.timestampMs) ? new Date(Number(item.timestampMs)) : null;
        const hhmm = ts ? `${String(ts.getHours()).padStart(2, '0')}:${String(ts.getMinutes()).padStart(2, '0')}` : '';
        meta.textContent = item.kind === 'image'
          ? `${item.width || 0}×${item.height || 0} PNG${hhmm ? ` · ${hhmm}` : ''}`
          : `${Number(item.length) || String(item.text || '').length} 字符${hhmm ? ` · ${hhmm}` : ''}`;
        col.append(txt, meta);
        mainBtn.appendChild(col);
        mainBtn.addEventListener('click', async () => {
          if (item.kind === 'image') {
            const res = await window.dockAPI?.copyClipboardImage?.(item.id).catch(() => null);
            showToast(res?.ok ? '已复制该图片回剪贴板，可直接 Ctrl+V 粘贴' : (res?.message || '复制图片失败'));
          } else {
            const text = String(item.text || '');
            if (window.dockAPI?.copyClipboardText) await window.dockAPI.copyClipboardText(text).catch(() => null);
            else await navigator.clipboard?.writeText?.(text).catch(() => null);
            showToast('已复制文本到剪贴板');
          }
          closeAllStatusFlyouts();
        });
        row.appendChild(mainBtn);
        if (item.kind === 'image') {
          const ocrBtn = document.createElement('button');
          ocrBtn.type = 'button';
          ocrBtn.className = 'clip-act-btn clip-ocr-btn';
          ocrBtn.innerHTML = CLIP_SVG.ocr;
          ocrBtn.title = 'Win11 离线 OCR 识别图片文字并复制';
          ocrBtn.setAttribute('aria-label', ocrBtn.title);
          ocrBtn.addEventListener('click', async (event) => {
            event.stopPropagation();
            await v034Ctrl?.runClipboardOcrAndShow?.(item.id);
          });
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'clip-act-btn';
          saveBtn.innerHTML = CLIP_SVG.save;
          saveBtn.title = '另存为 PNG 图片到桌面';
          saveBtn.setAttribute('aria-label', saveBtn.title);
          saveBtn.addEventListener('click', async (event) => {
            event.stopPropagation();
            const res = await window.dockAPI?.saveClipboardImage?.(item.id).catch(() => null);
            if (res?.ok) {
              showToast(`已保存图片至 ${res.path || '桌面'}`);
              if (res.path) void window.dockAPI?.revealTarget?.(res.path);
            } else showToast(res?.message || '另存图片失败');
          });
          const shelfBtn = document.createElement('button');
          shelfBtn.type = 'button';
          shelfBtn.className = 'clip-act-btn';
          shelfBtn.innerHTML = CLIP_SVG.shelf;
          shelfBtn.title = '保存并丢入文件暂存架';
          shelfBtn.setAttribute('aria-label', shelfBtn.title);
          shelfBtn.addEventListener('click', async (event) => {
            event.stopPropagation();
            const res = await window.dockAPI?.saveClipboardImage?.(item.id).catch(() => null);
            if (res?.ok && res.path) {
              addPathsToDropShelf([res.path]);
              showToast('已保存截图并加入文件暂存架');
            } else showToast(res?.message || '加入暂存架失败');
          });
          row.append(ocrBtn, saveBtn, shelfBtn);
        } else {
          const rawText = String(item.text || item.preview || '').trim();
          if (rawText && rawText.length <= 240) {
            const qrBtn = document.createElement('button');
            qrBtn.type = 'button';
            qrBtn.className = 'clip-act-btn clip-qr-btn';
            qrBtn.innerHTML = CLIP_SVG.qr;
            qrBtn.title = '生成离线二维码（手机扫码直达）';
            qrBtn.setAttribute('aria-label', qrBtn.title);
            qrBtn.addEventListener('click', (event) => {
              event.stopPropagation();
              v034Ctrl?.showQrForText?.(rawText);
            });
            row.appendChild(qrBtn);
          }
        }
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = `clip-act-btn${item.pinned ? ' is-active' : ''}`;
        pinBtn.innerHTML = CLIP_SVG.pin;
        pinBtn.title = item.pinned ? '取消置顶收藏' : '置顶收藏（清空时保留）';
        pinBtn.setAttribute('aria-label', pinBtn.title);
        pinBtn.setAttribute('aria-pressed', String(Boolean(item.pinned)));
        pinBtn.addEventListener('click', async (event) => {
          event.stopPropagation();
          const nextPinned = !item.pinned;
          await window.dockAPI?.pinClipboardEntry?.(item.id, nextPinned).catch(() => null);
          item.pinned = nextPinned;
          items.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (Number(b.timestampMs) || 0) - (Number(a.timestampMs) || 0));
          render();
        });
        row.appendChild(pinBtn);
        listEl.appendChild(row);
      }
    }

    async function refresh() {
      if (!window.dockAPI?.listClipboardHistory) {
        items = [];
        render();
        return;
      }
      try {
        const list = await window.dockAPI.listClipboardHistory('');
        items = Array.isArray(list) ? list : (Array.isArray(list?.items) ? list.items : []);
      } catch {
        items = [];
      }
      render();
    }

    async function open() {
      const popover = getPopover();
      if (!popover) return;
      if (!(await openStatusFlyout(popover, 336))) return;
      await refresh();
      document.querySelector('#clipboardSearchInput')?.focus();
    }

    document.querySelector('#tbClipboardBtn')?.addEventListener('click', () => void open());
    document.querySelector('#clipboardPopoverClose')?.addEventListener('click', () => closeAllStatusFlyouts());
    document.querySelector('#clipboardSearchInput')?.addEventListener('input', () => render());
    document.querySelectorAll('#clipboardFilterTabs [data-clip-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        filterTab = btn.dataset.clipTab || 'all';
        render();
      });
    });
    document.querySelector('#clipboardClearUnpinnedBtn')?.addEventListener('click', async () => {
      await window.dockAPI?.clearClipboardHistory?.().catch(() => null);
      await refresh();
      showToast('已清空未置顶的剪贴板记录');
    });
    if (!isSettingsWindow && !isMirrorDock) {
      window.dockAPI?.onOpenClipboard?.(() => {
        if (isTopBarWindow || !getSettings().topBar) {
          void open();
        }
      });
    }

    return { render, refresh, open };
  }

  return { createClipboardUiController, CLIP_SVG };
});
