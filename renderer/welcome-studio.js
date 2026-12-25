(function initWelcomeStudio(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeWelcomeStudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const WELCOME_DONE_KEY = 'lume-dock-welcome-done-v1';

  const WELCOME_STYLE_PRESETS = [
    {
      id: 'liquid-glass',
      title: '液态折射玻璃',
      titleEn: 'Liquid Glass',
      desc: '通透高光折射胶囊，macOS 现代旗舰质感',
      descEn: 'Translucent specular refraction pill',
      swatch: 'linear-gradient(135deg, #38bdf8, #6366f1 55%, #ec4899)',
    },
    {
      id: 'win11-acrylic',
      title: 'Win11 晨光亚克力',
      titleEn: 'Win11 Acrylic',
      desc: '细腻磨砂颗粒与 Windows 11 原生融为一体',
      descEn: 'Native Fluent acrylic grain',
      swatch: 'linear-gradient(135deg, #eff6ff, #93c5fd 60%, #e2e8f0)',
    },
    {
      id: 'shelf-3d-glass',
      title: 'Nexus 3D 立体台面',
      titleEn: '3D Glass Shelf',
      desc: '经典立体透视托盘 + 实时图标镜面倒影',
      descEn: 'Classic 3D perspective shelf + reflection',
      swatch: 'linear-gradient(180deg, #334155, #0f172a 70%, #64d2ff)',
    },
    {
      id: 'floating-reflection',
      title: '极简无背景浮空',
      titleEn: 'Frameless Float',
      desc: '隐藏底座边框，纯图标悬浮在壁纸之上',
      descEn: 'Pure icons floating over wallpaper',
      swatch: 'linear-gradient(135deg, #0f172a, #1e293b 50%, #38bdf8)',
    },
  ];

  function shouldAutoShowWelcome(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!storage) return false;
    try {
      if (storage.getItem(WELCOME_DONE_KEY) === '1') return false;
      // Existing users who already persisted settings should NOT be interrupted on upgrade.
      if (storage.getItem('lume-dock-settings-v1')) return false;
      return true;
    } catch {
      return false;
    }
  }

  function createWelcomeStudio(opts) {
    const {
      dialogEl,
      getLocale,
      applyPreset,
      applyModules,
      importTaskbar,
      openGallery,
      beforeOpen,
      onClose,
      onComplete,
    } = opts || {};

    let step = 1;
    let selectedStyle = 'liquid-glass';
    let opening = false;

    function renderStep() {
      if (!dialogEl) return;
      const isEn = getLocale?.() === 'en-US';
      dialogEl.querySelectorAll('[data-welcome-pane]').forEach((pane) => {
        pane.hidden = Number(pane.dataset.welcomePane) !== step;
      });
      dialogEl.querySelectorAll('[data-welcome-dot]').forEach((dot) => {
        const idx = Number(dot.dataset.welcomeDot);
        dot.classList.toggle('is-active', idx === step);
        dot.classList.toggle('is-done', idx < step);
      });
      const backBtn = dialogEl.querySelector('#welcomeBackBtn');
      const nextBtn = dialogEl.querySelector('#welcomeNextBtn');
      const finishBtn = dialogEl.querySelector('#welcomeFinishBtn');
      if (backBtn) backBtn.hidden = step <= 1;
      if (nextBtn) {
        nextBtn.hidden = step >= 3;
        nextBtn.textContent = isEn ? 'Next →' : '下一步 →';
      }
      if (finishBtn) {
        finishBtn.hidden = step < 3;
        finishBtn.textContent = isEn ? 'Start Using Lume Dock' : '完成并开始使用';
      }
      dialogEl.querySelectorAll('[data-welcome-style]').forEach((card) => {
        card.setAttribute('aria-pressed', String(card.dataset.welcomeStyle === selectedStyle));
      });
    }

    async function open() {
      if (!dialogEl || opening) return;
      opening = true;
      try {
        step = 1;
        renderStep();
        if (typeof beforeOpen === 'function') {
          await beforeOpen(dialogEl);
        }
        if (!dialogEl.open) dialogEl.showModal();
      } finally {
        opening = false;
      }
    }

    function markDone() {
      try { localStorage.setItem(WELCOME_DONE_KEY, '1'); } catch {}
    }

    function dismiss() {
      markDone();
      if (dialogEl?.open) dialogEl.close();
      onClose?.();
    }

    function finish({ openThemeGallery = false } = {}) {
      markDone();
      const topBar = Boolean(dialogEl?.querySelector('#welcomeModTopBar')?.checked);
      const island = Boolean(dialogEl?.querySelector('#welcomeModIsland')?.checked);
      const clock = Boolean(dialogEl?.querySelector('#welcomeModClock')?.checked);
      const hideTaskbar = Boolean(dialogEl?.querySelector('#welcomeModHideTaskbar')?.checked);
      applyModules?.({ topBar, island, clock, hideTaskbar });
      if (dialogEl?.open) dialogEl.close();
      onComplete?.();
      if (openThemeGallery) {
        openGallery?.();
      } else {
        onClose?.();
      }
    }

    if (dialogEl) {
      dialogEl.querySelectorAll('[data-welcome-style]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedStyle = btn.dataset.welcomeStyle || 'liquid-glass';
          applyPreset?.(selectedStyle);
          renderStep();
        });
      });
      dialogEl.querySelector('#welcomeBackBtn')?.addEventListener('click', () => {
        if (step > 1) { step -= 1; renderStep(); }
      });
      dialogEl.querySelector('#welcomeNextBtn')?.addEventListener('click', () => {
        if (step < 3) { step += 1; renderStep(); }
      });
      dialogEl.querySelector('#welcomeFinishBtn')?.addEventListener('click', () => finish());
      dialogEl.querySelector('#welcomeOpenGalleryBtn')?.addEventListener('click', () => finish({ openThemeGallery: true }));
      dialogEl.querySelector('#welcomeSkipBtn')?.addEventListener('click', () => dismiss());
      dialogEl.addEventListener('cancel', () => {
        markDone();
        onClose?.();
      });
      dialogEl.addEventListener('click', (event) => {
        if (event.target === dialogEl) dismiss();
      });
      dialogEl.querySelector('#welcomeImportTaskbarBtn')?.addEventListener('click', async () => {
        const statusEl = dialogEl.querySelector('#welcomeImportStatus');
        const btn = dialogEl.querySelector('#welcomeImportTaskbarBtn');
        if (btn) btn.disabled = true;
        try {
          const count = Number(await importTaskbar?.()) || 0;
          if (statusEl) {
            statusEl.textContent = count > 0
              ? `已成功导入 ${count} 个任务栏固定应用！`
              : '未检测到新任务栏图标（或已全部固定）';
          }
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    return { WELCOME_DONE_KEY, open, finish, dismiss, renderStep, getStep: () => step, getSelectedStyle: () => selectedStyle };
  }

  return { WELCOME_DONE_KEY, WELCOME_STYLE_PRESETS, shouldAutoShowWelcome, createWelcomeStudio };
});
