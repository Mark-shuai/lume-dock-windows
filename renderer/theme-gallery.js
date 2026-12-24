(function initThemeGallery(root, factory) {
  const api = factory(root?.themeShare || (typeof require === 'function' ? require('./theme-share.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeThemeGallery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, (themeShare) => {
  const CATEGORIES = [
    { id: 'all', label: '全部精选' },
    { id: 'minimal', label: '极简通透' },
    { id: 'cyber', label: '霓虹赛博' },
    { id: 'classic3d', label: '3D 经典' },
    { id: 'office', label: '浅色办公' },
    { id: 'community', label: '社区投稿' },
  ];

  const RAW_THEMES = [
    {
      id: 'sequoia-liquid',
      name: 'Sequoia 液态通透',
      author: 'Lume 官方精选',
      category: 'minimal',
      tags: ['液态玻璃', '圆润胶囊', '悬浮顶栏'],
      swatches: ['#0A84FF', '#64D2FF', '#1E293B'],
      settings: {
        theme: 'dark', glassStyle: 'liquid', glassTexture: 'none', dockShape: 'pill',
        hideDockBackground: false, iconReflection: false, accentColor: '#64D2FF',
        glassRadius: 28, glassOpacity: 20, glassBlur: 40, glassHighlight: 92, glassShadow: 18,
        dockBorderWidth: 1, dockBorderColor: 'auto', separatorStyle: 'line', indicatorStyle: 'dot',
        hoverEffect: 'magnify', clickEffect: 'bounce', topBarStyle: 'floating', dynamicIsland: true,
      },
    },
    {
      id: 'floating-zen-mirror',
      name: '零底浮空镜面',
      author: '桌搭社区热门',
      category: 'minimal',
      tags: ['无底座', '真实倒影', '果冻动效'],
      swatches: ['#38BDF8', '#0F172A', '#94A3B8'],
      settings: {
        theme: 'dark', glassStyle: 'classic', glassTexture: 'none', dockShape: 'pill',
        hideDockBackground: true, iconReflection: true, reflectionOpacity: 44, reflectionHeight: 58, reflectionGap: 2,
        accentColor: '#38BDF8', glassRadius: 22, glassOpacity: 0, glassBlur: 0, glassHighlight: 0, glassShadow: 0,
        hoverEffect: 'magnify-bounce', clickEffect: 'jelly', indicatorStyle: 'glow-bar', separatorStyle: 'dot',
      },
    },
    {
      id: 'aurora-nebula',
      name: '极光星云玻璃',
      author: 'Lume 官方精选',
      category: 'cyber',
      tags: ['极光渐变', '发光指示条', '液态'],
      swatches: ['#BF5AF2', '#38BDF8', '#F472B6'],
      settings: {
        theme: 'dark', glassStyle: 'liquid', glassTexture: 'aurora', dockShape: 'pill',
        hideDockBackground: false, iconReflection: false, accentColor: '#BF5AF2',
        glassRadius: 26, glassOpacity: 26, glassBlur: 38, glassHighlight: 88, glassShadow: 24,
        dockBorderWidth: 1, dockBorderColor: 'accent', separatorStyle: 'glow', indicatorStyle: 'glow-bar',
        hoverEffect: 'magnify-bounce', clickEffect: 'burst', topBarStyle: 'floating', dynamicIsland: true,
      },
    },
    {
      id: 'cyberpunk-2077-bar',
      name: '赛博流光贴边条',
      author: '小红书高赞桌搭',
      category: 'cyber',
      tags: ['贴边通栏', '霓虹紫粉', '3D翻转'],
      swatches: ['#FF375F', '#06B6D4', '#0F172A'],
      settings: {
        theme: 'dark', glassStyle: 'liquid', glassTexture: 'cyber', dockShape: 'bar',
        hideDockBackground: false, iconReflection: false, accentColor: '#FF375F',
        glassRadius: 16, glassOpacity: 46, glassBlur: 28, glassHighlight: 86, glassShadow: 30,
        dockBorderWidth: 2, dockBorderColor: 'accent', separatorStyle: 'glow', indicatorStyle: 'glow-bar',
        hoverEffect: 'flip', clickEffect: 'burst',
      },
    },
    {
      id: 'sunset-vapor',
      name: '落日蒸汽波',
      author: '桌搭社区热门',
      category: 'cyber',
      tags: ['落日渐变', '圆角方形', '星芒点击'],
      swatches: ['#FB923C', '#F43F5E', '#A855F7'],
      settings: {
        theme: 'dark', glassStyle: 'liquid', glassTexture: 'sunset', dockShape: 'pill',
        hideDockBackground: false, iconReflection: true, reflectionOpacity: 32,
        accentColor: '#FF9F0A', glassRadius: 24, glassOpacity: 32, glassBlur: 32, glassHighlight: 82, glassShadow: 24,
        iconShape: 'squircle', separatorStyle: 'glow', indicatorStyle: 'bar',
        hoverEffect: 'wave', clickEffect: 'ripple',
      },
    },
    {
      id: 'nexus-3d-crystal',
      name: 'Nexus 3D 晶体台面',
      author: 'Nexus 老玩家致敬',
      category: 'classic3d',
      tags: ['3D 立体台面', '镜面倒影', '子坞条'],
      swatches: ['#64D2FF', '#1E293B', '#E2E8F0'],
      settings: {
        theme: 'dark', glassStyle: 'classic', glassTexture: 'none', dockShape: 'shelf-3d',
        hideDockBackground: false, iconReflection: true, reflectionOpacity: 42, reflectionHeight: 54,
        accentColor: '#64D2FF', glassRadius: 14, glassOpacity: 36, glassBlur: 22, glassHighlight: 82, glassShadow: 36,
        separatorStyle: 'glow', indicatorStyle: 'glow-bar', groupExpandMode: 'subdock',
        hoverEffect: 'magnify', clickEffect: 'double-bounce',
      },
    },
    {
      id: 'deep-ocean-shelf',
      name: '深海 3D 磨砂台',
      author: 'Lume 官方精选',
      category: 'classic3d',
      tags: ['深海渐变', '3D台面', '稳重护眼'],
      swatches: ['#0EA5E9', '#1E3A8A', '#0F172A'],
      settings: {
        theme: 'dark', glassStyle: 'acrylic', glassTexture: 'ocean', dockShape: 'shelf-3d',
        hideDockBackground: false, iconReflection: true, reflectionOpacity: 34,
        accentColor: '#38BDF8', glassRadius: 16, glassOpacity: 44, glassBlur: 30, glassHighlight: 76, glassShadow: 28,
        separatorStyle: 'line', indicatorStyle: 'bar', hoverEffect: 'lift', clickEffect: 'bounce',
      },
    },
    {
      id: 'win11-fluent-light',
      name: 'Win11 晨光亚克力',
      author: 'Lume 官方精选',
      category: 'office',
      tags: ['浅色亚克力', '原生融合', '办公护眼'],
      swatches: ['#0A84FF', '#EFF6FF', '#CBD5E1'],
      settings: {
        theme: 'light', glassStyle: 'acrylic', glassTexture: 'none', dockShape: 'pill',
        hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF',
        glassRadius: 20, glassOpacity: 48, glassBlur: 34, glassHighlight: 78, glassShadow: 16,
        dockBorderWidth: 1, dockBorderColor: 'auto', separatorStyle: 'line', indicatorStyle: 'dot',
        hoverEffect: 'magnify', clickEffect: 'bounce', topBarStyle: 'floating',
      },
    },
    {
      id: 'warm-latte-paper',
      name: '拿铁暖纸极简',
      author: '桌搭社区热门',
      category: 'office',
      tags: ['暖纸质感', '低饱和', '温和不刺眼'],
      swatches: ['#D97706', '#FAF5EB', '#E7DEC8'],
      settings: {
        theme: 'light', glassStyle: 'classic', glassTexture: 'paper', dockShape: 'pill',
        hideDockBackground: false, iconReflection: false, accentColor: '#D97706',
        glassRadius: 22, glassOpacity: 62, glassBlur: 20, glassHighlight: 72, glassShadow: 14,
        separatorStyle: 'dot', indicatorStyle: 'dot', hoverEffect: 'lift', clickEffect: 'ripple',
      },
    },
    {
      id: 'monochrome-studio',
      name: '徕卡单色工作室',
      author: '极简主义玩家',
      category: 'minimal',
      tags: ['黑白着染', '极简圆点', '高冷质感'],
      swatches: ['#E2E8F0', '#475569', '#0F172A'],
      settings: {
        theme: 'dark', glassStyle: 'classic', glassTexture: 'none', dockShape: 'pill',
        hideDockBackground: false, iconReflection: false, iconColorize: 'mono',
        accentColor: '#E2E8F0', glassRadius: 20, glassOpacity: 44, glassBlur: 26, glassHighlight: 50, glassShadow: 20,
        separatorStyle: 'dot', indicatorStyle: 'bar', hoverEffect: 'lift', clickEffect: 'glow',
      },
    },
    {
      id: 'emerald-forest-glass',
      name: '森系翡翠微光',
      author: '桌搭社区热门',
      category: 'minimal',
      tags: ['翡翠绿', '自定义渐变', '灵动岛'],
      swatches: ['#10B981', '#065F46', '#34D399'],
      settings: {
        theme: 'dark', glassStyle: 'liquid', glassTexture: 'custom', dockGradStart: '#059669', dockGradEnd: '#0F172A', dockGradAngle: 135,
        dockShape: 'pill', hideDockBackground: false, iconReflection: false, accentColor: '#30D158',
        glassRadius: 26, glassOpacity: 36, glassBlur: 34, glassHighlight: 78, glassShadow: 22,
        separatorStyle: 'glow', indicatorStyle: 'dot', hoverEffect: 'magnify', clickEffect: 'bounce',
        topBarStyle: 'floating', dynamicIsland: true,
      },
    },
    {
      id: 'ivory-minimal-bar',
      name: '象牙白贴边办公栏',
      author: '效率办公推荐',
      category: 'office',
      tags: ['贴边长条', '常驻标签', '清爽高效'],
      swatches: ['#2563EB', '#F8FAFC', '#94A3B8'],
      settings: {
        theme: 'light', glassStyle: 'acrylic', glassTexture: 'none', dockShape: 'bar',
        hideDockBackground: false, iconReflection: false, accentColor: '#0A84FF',
        glassRadius: 14, glassOpacity: 60, glassBlur: 26, glassHighlight: 80, glassShadow: 14,
        labelMode: 'always', labelFontSize: 11, separatorStyle: 'line', indicatorStyle: 'bar',
        hoverEffect: 'lift', clickEffect: 'bounce',
      },
    },
  ];

  const CURATED_THEMES = RAW_THEMES.map((item) => ({
    ...item,
    code: themeShare?.encodeThemeCode ? themeShare.encodeThemeCode(item.settings) : '',
  }));

  function normalizeCommunityThemes(rawItems, shareApi = themeShare) {
    if (!Array.isArray(rawItems)) return [];
    const out = [];
    const seenCodes = new Set();
    for (const item of rawItems.slice(0, 24)) {
      if (!item || typeof item.code !== 'string') continue;
      const trimmedCode = item.code.trim();
      if (!trimmedCode || seenCodes.has(trimmedCode)) continue;
      const decoded = shareApi?.decodeThemeCode ? shareApi.decodeThemeCode(trimmedCode) : null;
      if (!decoded?.ok) continue;
      seenCodes.add(trimmedCode);
      const p = decoded.patch || {};
      const accent = p.accentColor || '#0A84FF';
      const dark = p.theme !== 'light';
      out.push({
        id: String(item.id || `comm-${out.length + 1}`),
        name: String(item.name || '社区桌搭').slice(0, 28),
        author: String(item.author || '@Community').slice(0, 32),
        category: 'community',
        tags: Array.isArray(item.tags) && item.tags.length ? item.tags.slice(0, 3) : ['社区投稿', 'LUME1'],
        swatches: [accent, dark ? '#0F172A' : '#F8FAFC', dark ? '#334155' : '#CBD5E1'],
        settings: p,
        code: trimmedCode,
        url: typeof item.url === 'string' ? item.url : '',
      });
    }
    return out;
  }

  function filterGalleryThemes(category = 'all', query = '', extraCommunity = []) {
    const cat = String(category || 'all').trim().toLowerCase();
    const q = String(query || '').trim().toLowerCase();
    const community = normalizeCommunityThemes(extraCommunity);
    const pool = cat === 'community' ? community : [...CURATED_THEMES, ...community];
    return pool.filter((t) => {
      if (cat && cat !== 'all' && t.category !== cat) return false;
      if (!q) return true;
      const hay = `${t.name} ${t.author} ${(t.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }

  return { CATEGORIES, CURATED_THEMES, normalizeCommunityThemes, filterGalleryThemes };
});
