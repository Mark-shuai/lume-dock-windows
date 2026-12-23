window.createIconEditor = function ({ store, changed, notify, beforeOpen, afterClose, setGroupCover }) {
  const dialog = document.querySelector('#iconDialog');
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
      if (result.ok) {
        if (selected?.type === 'group' && selected.coverIcon) {
          selected.coverIcon = undefined;
          if (typeof setGroupCover === 'function') setGroupCover(selected, '');
        }
        store.set(selected, result.icon);
        changed(); preview(); notify('图标已更换');
      } else if (!result.canceled) error.textContent = result.message || '无法读取这张图片';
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
  dialog.addEventListener('close', () => { revision++; selected = null; afterClose(); });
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
  };
};
