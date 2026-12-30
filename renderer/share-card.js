(function initShareCard(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeShareCard = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  function buildShareCardMeta(settings = {}, themeCode = '', setupTitle = '') {
    const s = settings || {};
    const accent = /^#[a-f\d]{6}$/i.test(String(s.accentColor || '')) ? String(s.accentColor).toUpperCase() : '#0A84FF';
    const isLight = s.theme === 'light';
    const bgA = s.glassTexture === 'custom' && /^#[a-f\d]{6}$/i.test(String(s.dockGradStart || ''))
      ? s.dockGradStart
      : (isLight ? '#E0F2FE' : '#0B1120');
    const bgB = s.glassTexture === 'custom' && /^#[a-f\d]{6}$/i.test(String(s.dockGradEnd || ''))
      ? s.dockGradEnd
      : (isLight ? '#F8FAFC' : '#1E1B4B');
    const badges = [];
    const styleMap = { liquid: 'Liquid Glass', acrylic: 'Win11 Acrylic', classic: 'Classic Glass' };
    badges.push(styleMap[s.glassStyle] || 'Classic Glass');
    if (s.dockShape === 'shelf-3d') badges.push('3D Shelf');
    else if (s.dockShape === 'islands') badges.push('Glass Islands');
    else if (s.dockShape === 'bar') badges.push('Edge Bar');
    else if (s.hideDockBackground) badges.push('Frameless Float');
    else badges.push('Floating Pill');
    if (s.iconReflection) badges.push('Reflection');
    if (s.topBar) badges.push(s.topBarStyle === 'floating' ? 'Floating Top Bar' : 'Top Bar');
    if (s.dynamicIsland !== false) badges.push('Dynamic Island');
    if (s.desktopWidgets) badges.push('Desktop Widgets');
    const swatches = [
      accent,
      bgA,
      bgB,
      isLight ? '#0F172A' : '#F8FAFC',
      s.glassStyle === 'liquid' ? '#64D2FF' : '#818CF8',
    ];
    return {
      title: String(setupTitle || 'My Lume Dock Setup').trim().slice(0, 32) || 'My Lume Dock Setup',
      subtitle: 'Windows 10/11 · Rust + Tauri v2 · 1-Click Clone via LUME1 Code',
      accent,
      isLight,
      bgA,
      bgB,
      badges: badges.slice(0, 5),
      swatches,
      code: String(themeCode || '').trim(),
    };
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /**
   * Renders a crisp 1200x630 Desk Setup Showcase Poster onto a `<canvas>` element.
   */
  function renderShareCardCanvas(canvas, settings, themeCode, setupTitle = '') {
    if (!canvas || typeof canvas.getContext !== 'function') return null;
    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const meta = buildShareCardMeta(settings, themeCode, setupTitle);
    const s = settings || {};

    // 1. Rich ambient desktop wallpaper backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, meta.bgA);
    bgGrad.addColorStop(0.55, meta.isLight ? '#EFF6FF' : '#0F172A');
    bgGrad.addColorStop(1, meta.bgB);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Accent ambient orbs
    const orb1 = ctx.createRadialGradient(220, 120, 10, 220, 120, 380);
    orb1.addColorStop(0, `${meta.accent}55`);
    orb1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, W, H);

    const orb2 = ctx.createRadialGradient(980, 480, 10, 980, 480, 420);
    orb2.addColorStop(0, meta.isLight ? 'rgba(99,102,241,0.22)' : 'rgba(168,85,247,0.34)');
    orb2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, W, H);

    // 2. Outer glass card frame
    roundRectPath(ctx, 44, 38, W - 88, H - 76, 30);
    ctx.fillStyle = meta.isLight ? 'rgba(255,255,255,0.68)' : 'rgba(15,23,42,0.58)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = meta.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.18)';
    ctx.stroke();

    const fg = meta.isLight ? '#0F172A' : '#F8FAFC';
    const subFg = meta.isLight ? 'rgba(15,23,42,0.66)' : 'rgba(226,232,240,0.72)';

    // 3. Header brand & setup title
    ctx.fillStyle = meta.accent;
    roundRectPath(ctx, 84, 78, 12, 48, 6);
    ctx.fill();

    ctx.fillStyle = fg;
    ctx.font = '700 38px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText(meta.title, 114, 114);

    ctx.fillStyle = subFg;
    ctx.font = '500 18px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText(meta.subtitle, 114, 146);

    // Brand watermark pill top-right
    roundRectPath(ctx, W - 260, 82, 174, 38, 19);
    ctx.fillStyle = meta.isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.10)';
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = '600 16px "Segoe UI", sans-serif';
    ctx.fillText('✦ LUME DOCK', W - 234, 107);

    // 4. Feature badges + 5 palette swatches
    let bx = 84;
    ctx.font = '600 15px "Segoe UI", "PingFang SC", sans-serif';
    for (const badge of meta.badges) {
      const tw = Math.ceil(ctx.measureText(badge).width) + 28;
      roundRectPath(ctx, bx, 172, tw, 32, 16);
      ctx.fillStyle = meta.isLight ? 'rgba(15,23,42,0.07)' : 'rgba(255,255,255,0.10)';
      ctx.fill();
      ctx.strokeStyle = meta.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.fillText(badge, bx + 14, 193);
      bx += tw + 10;
    }

    // Swatches right side
    meta.swatches.forEach((hex, idx) => {
      const sx = W - 88 - (meta.swatches.length - 1 - idx) * 34;
      ctx.beginPath();
      ctx.arc(sx, 188, 12, 0, Math.PI * 2);
      ctx.fillStyle = hex;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = meta.isLight ? '#FFFFFF' : 'rgba(255,255,255,0.45)';
      ctx.stroke();
    });

    // 5. Center live Dock preview stage
    roundRectPath(ctx, 84, 226, W - 168, 222, 24);
    const stageGrad = ctx.createLinearGradient(84, 226, W - 84, 448);
    stageGrad.addColorStop(0, meta.isLight ? '#DBEAFE' : '#1E293B');
    stageGrad.addColorStop(1, meta.isLight ? '#F1F5F9' : '#0B1120');
    ctx.fillStyle = stageGrad;
    ctx.fill();
    ctx.strokeStyle = meta.isLight ? 'rgba(15,23,42,0.10)' : 'rgba(255,255,255,0.14)';
    ctx.stroke();

    // Optional mini floating Top Bar inside stage
    if (s.topBar) {
      roundRectPath(ctx, 114, 242, W - 228, 24, 12);
      ctx.fillStyle = meta.isLight ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.68)';
      ctx.fill();
      ctx.fillStyle = subFg;
      ctx.font = '600 12px "Segoe UI", sans-serif';
      ctx.fillText('⊞  Lume Dock · Top Bar', 130, 258);
      ctx.fillText('12:30  Wi-Fi  🔊  100%', W - 262, 258);
    }

    // Dock pill / bar / 3D shelf mockup
    const dockW = s.dockShape === 'bar' ? W - 220 : 660;
    const dockH = 84;
    const dockX = (W - dockW) / 2;
    const dockY = 332;
    if (!s.hideDockBackground) {
      if (s.dockShape === 'shelf-3d') {
        ctx.beginPath();
        ctx.moveTo(dockX + 26, dockY + 26);
        ctx.lineTo(dockX + dockW - 26, dockY + 26);
        ctx.lineTo(dockX + dockW + 10, dockY + dockH + 8);
        ctx.lineTo(dockX - 10, dockY + dockH + 8);
        ctx.closePath();
        ctx.fillStyle = meta.isLight ? 'rgba(255,255,255,0.65)' : 'rgba(30,41,59,0.72)';
        ctx.fill();
        ctx.strokeStyle = `${meta.accent}99`;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        roundRectPath(ctx, dockX, dockY, dockW, dockH, Math.min(34, Number(s.glassRadius) || 24));
        ctx.fillStyle = meta.isLight ? 'rgba(255,255,255,0.70)' : 'rgba(15,23,42,0.62)';
        ctx.fill();
        ctx.strokeStyle = s.glassStyle === 'liquid' ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // 7 vivid app icons inside Dock preview
    const iconPalette = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F', '#64D2FF', '#6366F1'];
    const iconGlyphs = ['⊞', '🌐', '💻', '🎵', '💬', '📁', '⚙'];
    const iconSize = 54;
    const iconGap = 24;
    const totalIconsW = iconPalette.length * iconSize + (iconPalette.length - 1) * iconGap;
    const startIx = (W - totalIconsW) / 2;
    iconPalette.forEach((col, i) => {
      const ix = startIx + i * (iconSize + iconGap);
      const iy = dockY + 14;
      const rad = s.iconShape === 'circle' ? 27 : 15;
      roundRectPath(ctx, ix, iy, iconSize, iconSize, rad);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 24px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(iconGlyphs[i], ix + iconSize / 2, iy + iconSize / 2 + 1);
      // Running dot under middle icons
      if (i >= 1 && i <= 4) {
        ctx.beginPath();
        ctx.arc(ix + iconSize / 2, iy + iconSize + 8, 3, 0, Math.PI * 2);
        ctx.fillStyle = meta.accent;
        ctx.fill();
      }
      // Optional reflection
      if (s.iconReflection) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        roundRectPath(ctx, ix, iy + iconSize + 13, iconSize, 16, 8);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.restore();
      }
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // 6. Footer Theme Share Code box
    roundRectPath(ctx, 84, 470, W - 168, 92, 18);
    ctx.fillStyle = meta.isLight ? 'rgba(15,23,42,0.06)' : 'rgba(2,6,23,0.58)';
    ctx.fill();
    ctx.strokeStyle = meta.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = meta.accent;
    ctx.font = '700 14px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillText('LUME1 THEME SHARE CODE · 在 Lume Dock 设置 → 导入主题分享码 一键复刻', 108, 498);

    ctx.fillStyle = fg;
    ctx.font = '500 13px "Consolas", "SF Mono", monospace';
    const codeText = meta.code || 'LUME1:';
    const line1 = codeText.slice(0, 96);
    const line2 = codeText.slice(96, 188) + (codeText.length > 188 ? '…' : '');
    ctx.fillText(line1, 108, 524);
    if (line2) ctx.fillText(line2, 108, 544);

    return canvas.toDataURL('image/png');
  }

  return { buildShareCardMeta, renderShareCardCanvas };
});
