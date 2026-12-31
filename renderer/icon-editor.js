window.createIconEditor = function ({ store, changed, notify, beforeOpen, afterClose, setGroupCover }) {
  const dialog = document.querySelector('#iconDialog');
  const dropZone = document.querySelector('#iconDropZone') || dialog?.querySelector('.icon-preview');
  const image = document.querySelector('#customIconPreview');
  const name = document.querySelector('#customIconName');
  const error = document.querySelector('#customIconError');
  const choose = document.querySelector('#chooseCustomIcon');
  const reset = document.querySelector('#resetCustomIcon');
  const close = document.querySelector('#closeIconDialog');
  const groupPresetSection = document.querySelector('#groupCoverPresetSection');
  const groupPresetGrid = document.querySelector('#iconDialogGroupPresets');
  let selected;
  let busy = false;
  let opening = false;
  let revision = 0;

  function hasCustomVisual(item) {
    return Boolean(store.get(item) || (item?.type === 'group' && item.coverIcon));
  }

  function renderGroupPresetPicker() {
    if (!groupPresetSection || !groupPresetGrid) return;
    const isGroup = selected?.type === 'group';
    groupPresetSection.hidden = !isGroup;
    if (!isGroup) return;
    const catalog = window.dockIcons?.GROUP_COVER_CATALOG || [];
    const activeCover = store.get(selected) ? '__upload__' : (selected.coverIcon || '');
    const collageBtn = `<button class="cover-preset-btn${activeCover === '' ? ' is-active' : ''}" type="button" data-cover-id="" title="恢复默认 2×2 应用拼贴"><span class="cover-preset-collage" aria-hidden="true"><span></span><span></span><span></span><span></span></span><small>2×2 拼贴</small></button>`;
    const presetBtns = catalog.map((entry) => {
      const url = window.dockIcons.groupCoverDataUrl(entry.id);
      return `<button class="cover-preset-btn${activeCover === entry.id ? ' is-active' : ''}" type="button" data-cover-id="${entry.id}" title="${entry.name}"><img src="${url}" alt="" draggable="false" /><small>${entry.name}</small></button>`;
    }).join('');
    groupPresetGrid.innerHTML = collageBtn + presetBtns;
  }

  function preview() {
    reset.disabled = !hasCustomVisual(selected);
    image.src = window.dockIcons.preferred(selected) || window.dockIcons.fallback(selected);
    renderGroupPresetPicker();
    const current = ++revision;
    if (!window.dockIcons.preferred(selected) && window.dockAPI?.getIcon && selected.target) {
      window.dockAPI.getIcon(selected.target).then(icon => {
        if (icon && dialog.open && revision === current && !store.get(selected)) image.src = icon;
      }).catch(() => {});
    }
  }
  function setBusy(value) {
    busy = value;
    choose.disabled = close.disabled = value;
    reset.disabled = value || !hasCustomVisual(selected);
    choose.textContent = value ? '正在读取…' : '选择图片…';
  }
  function setDropActive(active) {
    dropZone?.classList.toggle('is-drop-ready', Boolean(active && dialog?.open && !busy));
  }
  function applyDecodedIcon(dataUrl) {
    if (!selected || !dataUrl) return;
    if (selected.type === 'group' && selected.coverIcon) {
      selected.coverIcon = undefined;
      if (typeof setGroupCover === 'function') setGroupCover(selected, '');
    }
    store.set(selected, dataUrl);
    changed();
    preview();
    error.textContent = '';
    notify('图标已更换');
  }
  function normalizeImageFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file || file.size > 8 * 1024 * 1024) {
        reject(new Error('图标文件大小超出限制（最大 8 MB）'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('无法读取该图片文件'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('不支持的图片格式或文件已损坏'));
        img.onload = () => {
          const maxSide = 256;
          const scale = Math.min(1, maxSide / Math.max(1, img.width, img.height));
          const w = Math.max(16, Math.round(img.width * scale));
          const h = Math.max(16, Math.round(img.height * scale));
          const side = Math.max(w, h);
          const canvas = document.createElement('canvas');
          canvas.width = side;
          canvas.height = side;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, Math.round((side - w) / 2), Math.round((side - h) / 2), w, h);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }
  async function applyDroppedFile(file) {
    if (busy || !selected || !file) return;
    error.textContent = '';
    setBusy(true);
    try {
      const filePath = window.dockAPI?.getPathForFile?.(file) || file.path || '';
      if (filePath && window.dockAPI?.loadCustomIconFromPath) {
        const result = await window.dockAPI.loadCustomIconFromPath(filePath);
        if (result?.ok && result.icon) {
          applyDecodedIcon(result.icon);
          return;
        }
      }
      const dataUrl = await normalizeImageFileToDataUrl(file);
      applyDecodedIcon(dataUrl);
    } catch (failure) {
      error.textContent = failure?.message || '无法读取拖入的图片文件';
    } finally {
      setDropActive(false);
      setBusy(false);
    }
  }
  async function handleExternalDrop(paths) {
    setDropActive(false);
    if (busy || !dialog?.open || !selected) return false;
    const first = Array.isArray(paths) ? paths.find((p) => /\.(png|jpe?g|webp|ico|bmp|gif)$/i.test(String(p || ''))) : '';
    if (!first) {
      error.textContent = '请拖入 PNG、JPG、WebP 或 ICO 图片文件';
      return true;
    }
    if (!window.dockAPI?.loadCustomIconFromPath) {
      error.textContent = '当前环境不支持按路径读取图片，请点击选择图片';
      return true;
    }
    error.textContent = '';
    setBusy(true);
    try {
      const result = await window.dockAPI.loadCustomIconFromPath(first);
      if (result?.ok && result.icon) applyDecodedIcon(result.icon);
      else error.textContent = result?.message || '无法读取拖入的图片文件';
    } catch (failure) {
      error.textContent = failure?.message || '图标保存失败，请重试';
    } finally {
      setBusy(false);
    }
    return true;
  }

  dialog?.addEventListener('dragenter', (event) => {
    if (!dialog.open || busy || ![...(event.dataTransfer?.types || [])].includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    setDropActive(true);
  });
  dialog?.addEventListener('dragover', (event) => {
    if (!dialog.open || busy || ![...(event.dataTransfer?.types || [])].includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    setDropActive(true);
  });
  dialog?.addEventListener('dragleave', (event) => {
    if (event.relatedTarget && dialog.contains(event.relatedTarget)) return;
    setDropActive(false);
  });
  dialog?.addEventListener('drop', (event) => {
    if (!dialog.open || ![...(event.dataTransfer?.types || [])].includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    setDropActive(false);
    const files = [...(event.dataTransfer?.files || [])];
    const imgFile = files.find((f) => /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|ico|bmp|gif)$/i.test(f.name || ''));
    if (!imgFile) {
      error.textContent = '请拖入 PNG、JPG、WebP 或 ICO 图片文件';
      return;
    }
    void applyDroppedFile(imgFile);
  });

  groupPresetGrid?.addEventListener('click', (event) => {
    const btn = event.target.closest('.cover-preset-btn[data-cover-id]');
    if (!btn || busy || !selected || selected.type !== 'group') return;
    const coverId = btn.dataset.coverId || '';
    try {
      if (store.get(selected)) store.set(selected, null);
      selected.coverIcon = coverId || undefined;
      if (typeof setGroupCover === 'function') setGroupCover(selected, coverId);
      changed();
      preview();
      error.textContent = '';
      notify(coverId ? '分组封面图标已更换' : '已恢复 2×2 默认拼贴');
    } catch (failure) {
      error.textContent = failure.message || '封面保存失败，请重试';
    }
  });
  choose.addEventListener('click', async () => {
    if (busy) return;
    if (!window.dockAPI?.pickCustomIcon) { error.textContent = '请在 Lume Dock 应用中选择本地图片'; return; }
    error.textContent = '';
    setBusy(true);
    try {
      const result = await window.dockAPI.pickCustomIcon();
      if (result.ok) applyDecodedIcon(result.icon);
      else if (!result.canceled) error.textContent = result.message || '无法读取这张图片';
    } catch (failure) { error.textContent = failure.message || '图标保存失败，请重试'; }
    finally { setBusy(false); }
  });
  reset.addEventListener('click', () => {
    try {
      if (store.get(selected)) store.set(selected, null);
      if (selected?.type === 'group' && selected.coverIcon) {
        selected.coverIcon = undefined;
        if (typeof setGroupCover === 'function') setGroupCover(selected, '');
      }
      changed(); preview(); error.textContent = ''; notify('已恢复默认图标');
    } catch (failure) { error.textContent = failure.message || '图标保存失败，请重试'; }
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => { setDropActive(false); revision++; selected = null; afterClose(); });
  return {
    async open(item) {
      if (!item || item.type === 'separator' || dialog.open || opening) return;
      opening = true;
      selected = item;
      name.textContent = item.name;
      error.textContent = '';
      try {
        await beforeOpen();
        dialog.showModal(); preview(); choose.focus();
      } catch { selected = null; afterClose(); notify('窗口调整失败，请重试'); }
      finally { opening = false; }
    },
    refresh() { if (dialog.open && selected && !busy) preview(); },
    isOpen() { return Boolean(dialog?.open); },
    setDropActive,
    handleExternalDrop,
  };
};
