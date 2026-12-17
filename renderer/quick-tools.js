(() => {
  const MAX_EXPR_LENGTH = 120;
  const MAX_DEPTH = 32;

  const FULLWIDTH_MAP = {
    '＋': '+', '－': '-', '−': '-', '—': '-',
    '×': '*', '✕': '*', '＊': '*',
    '÷': '/', '／': '/',
    '％': '%', '＾': '^',
    '（': '(', '）': ')', '．': '.',
  };

  const SYSTEM_COMMANDS = [
    { id: 'sys-taskmgr', title: '任务管理器', subtitle: '查看进程与性能', target: 'taskmgr.exe', badge: 'SYS', keywords: ['任务管理器', 'rwglq', 'taskmgr', 'task manager', '进程', 'cpu', '内存'] },
    { id: 'sys-settings', title: 'Windows 设置', subtitle: '打开系统设置', target: 'ms-settings:', badge: 'SET', keywords: ['windows 设置', '系统设置', 'xtsz', 'settings', 'shezhi'] },
    { id: 'sys-control', title: '控制面板', subtitle: '传统控制面板', target: 'control.exe', badge: 'CTL', keywords: ['控制面板', 'kzmb', 'control', 'control panel'] },
    { id: 'sys-display', title: '显示器与缩放', subtitle: '分辨率、多屏与 DPI', target: 'ms-settings:display', badge: 'DSP', keywords: ['显示器', '亮度', '缩放', '分辨率', 'xsq', 'display', 'dpi'] },
    { id: 'sys-sound', title: '声音与音频', subtitle: '输出设备与音量', target: 'ms-settings:sound', badge: 'SND', keywords: ['声音', '音频', '音量', 'sy', 'sound', 'audio'] },
    { id: 'sys-wifi', title: '网络与 Wi-Fi', subtitle: '无线网络与代理', target: 'ms-settings:network-wifi', badge: 'NET', keywords: ['wifi', 'wi-fi', '网络', 'wl', 'network'] },
    { id: 'sys-bluetooth', title: '蓝牙与设备', subtitle: '配对耳机与外设', target: 'ms-settings:bluetooth', badge: 'BT', keywords: ['蓝牙', 'ly', 'bluetooth'] },
    { id: 'sys-apps', title: '已安装的应用', subtitle: '管理与卸载软件', target: 'ms-settings:appsfeatures', badge: 'APP', keywords: ['卸载', '应用管理', 'xz', 'uninstall'] },
    { id: 'sys-calc', title: '系统计算器', subtitle: '打开 Windows 计算器', target: 'calc.exe', badge: 'CALC', keywords: ['计算器', 'jsq', 'calc', 'calculator'] },
    { id: 'sys-taskview', title: '任务视图 / 虚拟桌面', subtitle: '查看与切换多个 Windows 桌面 (Win+Tab)', action: 'open-task-view', badge: 'DESK', keywords: ['任务视图', '虚拟桌面', '多桌面', 'rwst', 'xnzm', 'dzm', 'task view', 'desktop', 'desktops'] },
    { id: 'sys-screenshot', title: '屏幕截图', subtitle: '启动 Windows 截图工具', target: 'ms-screenclip:', badge: 'SNAP', keywords: ['截图', '截屏', 'jt', 'jp', 'screenshot', 'snip', 'screenclip'] },
    { id: 'sys-resmon', title: '资源监视器', subtitle: '查看实时磁盘/网络/内存详情', target: 'resmon.exe', badge: 'MON', keywords: ['资源监视器', 'zyjsq', 'resmon', 'resource monitor'] },
    { id: 'sys-lock', title: '一键锁屏', subtitle: '立即锁定当前 Windows 账户', target: 'lume-action:lock', badge: 'LOCK', keywords: ['锁屏', '锁定', 'sp', 'lock', 'lock screen'] },
    { id: 'sys-awake', title: '防息屏咖啡因模式', subtitle: '切换系统防休眠防息屏状态', action: 'toggle-keep-awake', badge: 'AWAKE', keywords: ['防息屏', '防休眠', '咖啡因', 'fxp', 'fxm', 'kfy', 'keep awake', 'caffeine', 'awake'] },
    { id: 'sys-eyedropper', title: '屏幕像素取色器', subtitle: '实时拾取屏幕任意颜色并复制 #HEX', action: 'open-color-picker', badge: 'PICK', keywords: ['取色', '吸管', '颜色', 'qs', 'xg', 'color picker', 'eyedropper', 'hex'] },
    { id: 'sys-pomodoro', title: '番茄专注钟 / 随手便签', subtitle: '打开内置专注倒计时与离线备忘便签', action: 'open-focus-hub', badge: 'FOCUS', keywords: ['番茄', '番茄钟', '专注', '倒计时', '便签', '待办', 'fqz', 'zz', 'bq', 'db', 'pomodoro', 'timer', 'notes', 'todo'] },
    { id: 'dock-settings', title: '程序坞设置', subtitle: '外观、多屏与固定项', action: 'open-settings', badge: 'DOCK', keywords: ['程序坞设置', 'cxwsz', 'dock settings', 'lume settings'] },
  ];

  const WEB_SEARCH_ENGINES = [
    { prefix: 'b', title: '哔哩哔哩搜索', badge: 'B站', url: q => `https://search.bilibili.com/all?keyword=${encodeURIComponent(q)}` },
    { prefix: 'g', title: 'Google 搜索', badge: 'G', url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    { prefix: 'bd', title: '百度搜索', badge: '百度', url: q => `https://www.baidu.com/s?wd=${encodeURIComponent(q)}` },
    { prefix: 'gh', title: 'GitHub 搜索', badge: 'GH', url: q => `https://github.com/search?q=${encodeURIComponent(q)}` },
    { prefix: 'zh', title: '知乎搜索', badge: '知乎', url: q => `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(q)}` },
    { prefix: 'xhs', title: '小红书搜索', badge: '小红书', url: q => `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(q)}` },
  ];

  function parseCustomSearchEngines(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const lines = raw.split(/\r?\n/);
    const out = [];
    const seen = new Set();
    for (const line of lines) {
      if (out.length >= 20) break;
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const parts = trimmed.split('=');
      if (parts.length < 3) continue;
      const prefix = parts[0].trim().toLowerCase();
      const name = parts[1].trim().slice(0, 24);
      const template = parts.slice(2).join('=').trim();
      if (!/^[a-z0-9]{1,8}$/.test(prefix) || seen.has(prefix) || !name) continue;
      if (!/^https?:\/\/[^\s]{4,512}$/i.test(template) || !template.includes('%s')) continue;
      seen.add(prefix);
      out.push({
        prefix,
        title: `${name}搜索`,
        badge: name.slice(0, 4).toUpperCase(),
        url: q => template.replace(/%s/g, encodeURIComponent(q)),
      });
    }
    return out;
  }

  function normalizeMathText(raw) {
    if (typeof raw !== 'string') return '';
    let out = '';
    for (const ch of raw) {
      const code = ch.charCodeAt(0);
      if (code >= 0xFF10 && code <= 0xFF19) out += String.fromCharCode(code - 0xFF10 + 48);
      else out += FULLWIDTH_MAP[ch] || ch;
    }
    return out.trim();
  }

  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (ch === ' ' || ch === '\t') { i++; continue; }
      if ('+-*/%^()'.includes(ch)) {
        tokens.push({ type: 'op', value: ch });
        i++;
        continue;
      }
      if ((ch >= '0' && ch <= '9') || ch === '.') {
        let start = i;
        let dots = 0;
        while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
          if (expr[i] === '.') dots++;
          i++;
        }
        const rawNum = expr.slice(start, i);
        if (dots > 1 || rawNum === '.') return null;
        const num = Number(rawNum);
        if (!Number.isFinite(num)) return null;
        tokens.push({ type: 'num', value: num });
        continue;
      }
      return null;
    }
    return tokens;
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return null;
    if (Math.abs(value) >= 1e15) return null;
    const normalized = Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(12));
    if (!Number.isFinite(normalized)) return null;
    return Object.is(normalized, -0) ? '0' : String(normalized);
  }

  function evaluateMath(raw) {
    const normalized = normalizeMathText(raw);
    if (!normalized || normalized.length > MAX_EXPR_LENGTH) return null;
    const explicit = normalized.startsWith('=');
    const expr = explicit ? normalized.slice(1).trim() : normalized;
    if (!expr || expr.length > MAX_EXPR_LENGTH) return null;
    if (!/^[0-9.+\-*/%^()\s]+$/.test(expr)) return null;
    if (!explicit && !/[+\-*/%^]/.test(expr)) return null;

    const tokens = tokenize(expr);
    if (!tokens || !tokens.length) return null;

    // Require at least one operator acting on numbers when not prefixed by '='.
    if (!explicit && !tokens.some(t => t.type === 'op' && '+-*/%^'.includes(t.value))) return null;
    if (!explicit && tokens.filter(t => t.type === 'num').length < 2 && !tokens.some(t => t.type === 'op' && t.value === '(')) return null;

    let pos = 0;
    function peek() { return tokens[pos] || null; }
    function consume() { return tokens[pos++]; }

    function parseExpr(depth) {
      if (depth > MAX_DEPTH) throw new Error('depth');
      let left = parseTerm(depth + 1);
      while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm(depth + 1);
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm(depth) {
      if (depth > MAX_DEPTH) throw new Error('depth');
      let left = parsePower(depth + 1);
      while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
        const op = consume().value;
        const right = parsePower(depth + 1);
        if (op === '*') left *= right;
        else if (op === '/') {
          if (right === 0) throw new Error('div0');
          left /= right;
        } else {
          if (right === 0) throw new Error('mod0');
          left %= right;
        }
      }
      return left;
    }

    function parsePower(depth) {
      if (depth > MAX_DEPTH) throw new Error('depth');
      const base = parseUnary(depth + 1);
      if (peek()?.type === 'op' && peek().value === '^') {
        consume();
        const exp = parsePower(depth + 1);
        if (Math.abs(exp) > 1000) throw new Error('exp');
        return base ** exp;
      }
      return base;
    }

    function parseUnary(depth) {
      if (depth > MAX_DEPTH) throw new Error('depth');
      if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const val = parseUnary(depth + 1);
        return op === '-' ? -val : val;
      }
      return parsePrimary(depth + 1);
    }

    function parsePrimary(depth) {
      if (depth > MAX_DEPTH) throw new Error('depth');
      const token = peek();
      if (!token) throw new Error('eof');
      if (token.type === 'num') { consume(); return token.value; }
      if (token.type === 'op' && token.value === '(') {
        consume();
        const val = parseExpr(depth + 1);
        if (peek()?.type !== 'op' || peek().value !== ')') throw new Error('paren');
        consume();
        return val;
      }
      throw new Error('unexpected');
    }

    try {
      const value = parseExpr(0);
      if (pos !== tokens.length) return null;
      const formatted = formatNumber(value);
      if (formatted === null) return null;
      return { expression: expr, value: Number(formatted), formatted };
    } catch {
      return null;
    }
  }

  function matchWebUrl(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!/^https?:\/\/[^\s]{3,2048}$/i.test(text)) return null;
    try {
      const parsed = new URL(text);
      if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) return null;
      return {
        id: 'quick-url',
        title: `打开网址 ${parsed.hostname}`,
        subtitle: parsed.href,
        target: parsed.href,
        badge: 'WEB',
      };
    } catch {
      return null;
    }
  }

  function matchSystemCommands(raw, limit = 4) {
    if (typeof raw !== 'string') return [];
    const q = raw.trim().toLowerCase();
    if (q.length < 2) return [];
    const scored = [];
    for (const cmd of SYSTEM_COMMANDS) {
      let best = -1;
      for (const kw of cmd.keywords) {
        const k = kw.toLowerCase();
        if (k === q) best = Math.max(best, 100);
        else if (k.startsWith(q)) best = Math.max(best, 70);
        else if (k.includes(q)) best = Math.max(best, 40);
      }
      if (best >= 0) scored.push({ cmd, score: best });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(entry => entry.cmd);
  }

  function matchWebSearch(raw, customEnginesRaw = '') {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const m = /^([a-z0-9]{1,8})\s+(.{1,200})$/i.exec(text);
    if (!m) return null;
    const prefix = m[1].toLowerCase();
    const term = m[2].trim();
    if (!term) return null;
    const customList = Array.isArray(customEnginesRaw)
      ? customEnginesRaw
      : parseCustomSearchEngines(customEnginesRaw);
    const engine = customList.find(item => item.prefix === prefix)
      || WEB_SEARCH_ENGINES.find(item => item.prefix === prefix);
    if (!engine) return null;
    return {
      id: `quick-search-${engine.prefix}`,
      title: `${engine.title}：${term}`,
      subtitle: `按 Enter 或点击在默认浏览器直达搜索`,
      target: engine.url(term),
      badge: engine.badge,
    };
  }

  function matchClipboardQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (/^(?:cb|clip|剪贴板)$/i.test(text)) return { query: '' };
    const m = /^(?:cb|clip|剪贴板)\s+(.{1,120})$/i.exec(text);
    if (m) return { query: m[1].trim() };
    return null;
  }

  function matchFileQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (/^(?:f|file|文件)$/i.test(text)) return { query: '', explicit: true };
    const m = /^(?:f|file|文件)\s+(.{1,120})$/i.exec(text);
    if (m) return { query: m[1].trim(), explicit: true };
    return null;
  }

  function matchBookmarkQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (/^(?:bm|收藏|书签)$/i.test(text)) return { query: '', explicit: true };
    const m = /^(?:bm|收藏|书签)\s+(.{1,120})$/i.exec(text);
    if (m) return { query: m[1].trim(), explicit: true };
    return null;
  }

  function parseQuickBookmarks(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const lines = raw.split(/\r?\n/);
    const out = [];
    const seen = new Set();
    for (const line of lines) {
      if (out.length >= 30) break;
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const name = trimmed.slice(0, eq).trim().slice(0, 32);
      const target = trimmed.slice(eq + 1).trim().slice(0, 512);
      if (!name || !target) continue;
      if (/^(?:javascript|vbscript|data):/i.test(target)) continue;
      const key = `${name.toLowerCase()}|${target.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ name, target });
    }
    return out;
  }

  function matchQuickBookmarks(raw, bookmarksRaw = '', limit = 6) {
    const list = Array.isArray(bookmarksRaw) ? bookmarksRaw : parseQuickBookmarks(bookmarksRaw);
    if (!list.length) return [];
    const bmPrefix = matchBookmarkQuery(raw);
    const q = (bmPrefix ? bmPrefix.query : String(raw || '').trim()).toLowerCase();
    if (!bmPrefix && q.length < 1) return [];
    const scored = [];
    for (let i = 0; i < list.length; i++) {
      const bm = list[i];
      const nl = bm.name.toLowerCase();
      const tl = bm.target.toLowerCase();
      let score = bmPrefix && !q ? 50 : -1;
      if (q) {
        if (nl === q) score = 120;
        else if (nl.startsWith(q)) score = 90;
        else if (nl.includes(q)) score = 60;
        else if (tl.includes(q)) score = 35;
      }
      if (score >= 0) {
        scored.push({
          score,
          item: {
            id: `quick-bm-${i}`,
            title: bm.name,
            subtitle: bm.target,
            target: bm.target,
            badge: '★',
            isBookmark: true,
          },
        });
      }
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit).map(s => s.item);
  }

  function resolveQuickTools(raw, options = {}) {
    const calc = evaluateMath(raw);
    const url = calc ? null : matchWebUrl(raw);
    const webSearch = calc || url ? null : matchWebSearch(raw, options?.customSearchEngines || '');
    const bmExplicit = calc || url || webSearch ? null : matchBookmarkQuery(raw);
    const bookmarks = calc || url || webSearch
      ? []
      : matchQuickBookmarks(raw, options?.quickBookmarks || '', bmExplicit ? 10 : 4);
    const commands = calc || url || webSearch || bmExplicit ? [] : matchSystemCommands(raw, 4);
    const actions = url
      ? [url]
      : (webSearch ? [webSearch] : (bmExplicit ? bookmarks : [...bookmarks, ...commands].slice(0, 6)));
    return { calc, actions, hasResults: Boolean(calc || actions.length), bookmarkMode: Boolean(bmExplicit) };
  }

  const api = {
    evaluateMath, matchWebUrl, matchWebSearch, matchClipboardQuery, matchFileQuery,
    matchBookmarkQuery, parseQuickBookmarks, matchQuickBookmarks,
    parseCustomSearchEngines, matchSystemCommands, resolveQuickTools,
    SYSTEM_COMMANDS, WEB_SEARCH_ENGINES,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.launcherQuickTools = api;
})();
