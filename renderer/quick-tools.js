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
    { id: 'sys-desktop-icons', title: '显隐桌面图标', subtitle: '一键隐藏或恢复桌面全部图标与文件夹，纯净欣赏壁纸', target: 'lume-action:toggle-desktop-icons', badge: 'VIEW', keywords: ['隐藏桌面图标', '显示桌面图标', '显隐桌面图标', '桌面图标', '清爽桌面', '壁纸', 'yczmtb', 'xszmtb', 'xyzmtb', 'zmtb', 'desktop icons', 'hide icons', 'show icons', 'clean desktop'] },
    { id: 'sys-resmon', title: '资源监视器', subtitle: '查看实时磁盘/网络/内存详情', target: 'resmon.exe', badge: 'MON', keywords: ['资源监视器', 'zyjsq', 'resmon', 'resource monitor'] },
    { id: 'sys-lock', title: '一键锁屏', subtitle: '立即锁定当前 Windows 账户', target: 'lume-action:lock', badge: 'LOCK', keywords: ['锁屏', '锁定', 'sp', 'lock', 'lock screen'] },
    { id: 'sys-shutdown', title: '立即关机', subtitle: '安全恢复任务栏并关闭电脑（需确认）', target: 'lume-action:shutdown', badge: 'PWR', keywords: ['关机', '关闭电脑', '电源', 'gj', 'shutdown', 'power off', 'poweroff'] },
    { id: 'sys-restart', title: '重启电脑', subtitle: '重新启动 Windows（需确认）', target: 'lume-action:restart', badge: 'PWR', keywords: ['重启', '重新启动', 'cq', 'restart', 'reboot'] },
    { id: 'sys-sleep', title: '快速睡眠', subtitle: '让电脑进入低功耗睡眠模式', target: 'lume-action:sleep', badge: 'SLEEP', keywords: ['睡眠', '休眠', '待机', 'sm', 'sleep', 'suspend'] },
    { id: 'sys-signout', title: '注销账户', subtitle: '退出当前 Windows 会话（需确认）', target: 'lume-action:sign-out', badge: 'USER', keywords: ['注销', '切换用户', 'zx', 'sign out', 'log off', 'logout'] },
    { id: 'sys-awake', title: '防息屏咖啡因模式', subtitle: '切换系统防休眠防息屏状态', action: 'toggle-keep-awake', badge: 'AWAKE', keywords: ['防息屏', '防休眠', '咖啡因', 'fxp', 'fxm', 'kfy', 'keep awake', 'caffeine', 'awake'] },
    { id: 'sys-eyedropper', title: '屏幕像素取色器', subtitle: '实时拾取屏幕任意颜色并复制 #HEX', action: 'open-color-picker', badge: 'PICK', keywords: ['取色', '吸管', '颜色', 'qs', 'xg', 'color picker', 'eyedropper', 'hex'] },
    { id: 'sys-pomodoro', title: '番茄专注钟 / 随手便签', subtitle: '打开内置专注倒计时与离线备忘便签', action: 'open-focus-hub', badge: 'FOCUS', keywords: ['番茄', '番茄钟', '专注', '倒计时', '便签', '待办', 'fqz', 'zz', 'bq', 'db', 'pomodoro', 'timer', 'notes', 'todo'] },
    { id: 'sys-presentation', title: '纯净录屏 / 演示护盾模式', subtitle: '一键隐藏未读红点、私密待办、歌词与剪贴板浮窗', action: 'toggle-presentation-mode', badge: 'SHIELD', keywords: ['演示', '录屏', '护盾', '纯净', '投屏', '共享屏幕', 'ys', 'lp', 'present', 'presentation', 'shield', 'record'] },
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

  const UNIT_DEFS = {
    // Length (base: meter)
    mm: { cat: 'len', factor: 0.001, label: 'mm' },
    cm: { cat: 'len', factor: 0.01, label: 'cm' },
    m: { cat: 'len', factor: 1, label: 'm' },
    km: { cat: 'len', factor: 1000, label: 'km' },
    in: { cat: 'len', factor: 0.0254, label: 'in' },
    inch: { cat: 'len', factor: 0.0254, label: 'in' },
    inches: { cat: 'len', factor: 0.0254, label: 'in' },
    ft: { cat: 'len', factor: 0.3048, label: 'ft' },
    foot: { cat: 'len', factor: 0.3048, label: 'ft' },
    feet: { cat: 'len', factor: 0.3048, label: 'ft' },
    yd: { cat: 'len', factor: 0.9144, label: 'yd' },
    mi: { cat: 'len', factor: 1609.344, label: 'mi' },
    mile: { cat: 'len', factor: 1609.344, label: 'mi' },
    miles: { cat: 'len', factor: 1609.344, label: 'mi' },
    '毫米': { cat: 'len', factor: 0.001, label: 'mm' },
    '厘米': { cat: 'len', factor: 0.01, label: 'cm' },
    '米': { cat: 'len', factor: 1, label: 'm' },
    '公里': { cat: 'len', factor: 1000, label: 'km' },
    '千米': { cat: 'len', factor: 1000, label: 'km' },
    '英寸': { cat: 'len', factor: 0.0254, label: 'in' },
    '英尺': { cat: 'len', factor: 0.3048, label: 'ft' },
    '英里': { cat: 'len', factor: 1609.344, label: 'mi' },
    // Mass (base: gram)
    mg: { cat: 'mass', factor: 0.001, label: 'mg' },
    g: { cat: 'mass', factor: 1, label: 'g' },
    kg: { cat: 'mass', factor: 1000, label: 'kg' },
    t: { cat: 'mass', factor: 1e6, label: 't' },
    oz: { cat: 'mass', factor: 28.349523125, label: 'oz' },
    lb: { cat: 'mass', factor: 453.59237, label: 'lb' },
    lbs: { cat: 'mass', factor: 453.59237, label: 'lb' },
    '克': { cat: 'mass', factor: 1, label: 'g' },
    '千克': { cat: 'mass', factor: 1000, label: 'kg' },
    '公斤': { cat: 'mass', factor: 1000, label: 'kg' },
    '斤': { cat: 'mass', factor: 500, label: '斤' },
    '两': { cat: 'mass', factor: 50, label: '两' },
    '磅': { cat: 'mass', factor: 453.59237, label: 'lb' },
    // Storage (base: byte, IEC 1024)
    b: { cat: 'data', factor: 1, label: 'B' },
    byte: { cat: 'data', factor: 1, label: 'B' },
    kb: { cat: 'data', factor: 1024, label: 'KB' },
    mb: { cat: 'data', factor: 1024 ** 2, label: 'MB' },
    gb: { cat: 'data', factor: 1024 ** 3, label: 'GB' },
    tb: { cat: 'data', factor: 1024 ** 4, label: 'TB' },
    // Temperature
    c: { cat: 'temp', kind: 'c', label: '°C' },
    '℃': { cat: 'temp', kind: 'c', label: '°C' },
    '摄氏': { cat: 'temp', kind: 'c', label: '°C' },
    '摄氏度': { cat: 'temp', kind: 'c', label: '°C' },
    f: { cat: 'temp', kind: 'f', label: '°F' },
    '℉': { cat: 'temp', kind: 'f', label: '°F' },
    '华氏': { cat: 'temp', kind: 'f', label: '°F' },
    '华氏度': { cat: 'temp', kind: 'f', label: '°F' },
    k: { cat: 'temp', kind: 'k', label: 'K' },
  };

  function formatCompactFloat(v) {
    if (!Number.isFinite(v)) return null;
    const rounded = Math.abs(v) < 1e-10 ? 0 : Number(v.toFixed(4));
    return String(rounded);
  }

  function matchUnitConversion(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const m = /^(-?\d+(?:\.\d+)?)\s*([a-z℃℉\u4e00-\u9fa5]{1,8})\s*(?:to|in|->|=>|=|转|换算成|换算|成|\s)\s*([a-z℃℉\u4e00-\u9fa5]{1,8})$/i.exec(text);
    if (!m) return null;
    const val = Number(m[1]);
    if (!Number.isFinite(val)) return null;
    const fromDef = UNIT_DEFS[m[2].toLowerCase()];
    const toDef = UNIT_DEFS[m[3].toLowerCase()];
    if (!fromDef || !toDef || fromDef.cat !== toDef.cat) return null;
    if (fromDef.label === toDef.label && fromDef.factor === toDef.factor && fromDef.kind === toDef.kind) return null;
    let outVal;
    if (fromDef.cat === 'temp') {
      let c = val;
      if (fromDef.kind === 'f') c = (val - 32) * (5 / 9);
      else if (fromDef.kind === 'k') c = val - 273.15;
      if (toDef.kind === 'c') outVal = c;
      else if (toDef.kind === 'f') outVal = c * (9 / 5) + 32;
      else outVal = c + 273.15;
    } else {
      outVal = (val * fromDef.factor) / toDef.factor;
    }
    const formatted = formatCompactFloat(outVal);
    if (formatted === null) return null;
    const copyText = `${formatted} ${toDef.label}`;
    return {
      id: 'quick-unit',
      title: `${val} ${fromDef.label} = ${copyText}`,
      subtitle: '单位换算 · 按 Enter 或点击复制结果',
      action: 'copy-text',
      copyText,
      resultText: copyText,
      badge: 'UNIT',
    };
  }

  function matchBaseConversion(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const hexMatch = /^0x([0-9a-f]{1,12})$/i.exec(text);
    if (hexMatch) {
      const n = parseInt(hexMatch[1], 16);
      if (!Number.isSafeInteger(n)) return null;
      return {
        id: 'quick-base-hex',
        title: `0x${hexMatch[1].toUpperCase()} = ${n}`,
        subtitle: `二进制 0b${n.toString(2)} · 按 Enter 或点击复制十进制`,
        action: 'copy-text',
        copyText: String(n),
        resultText: String(n),
        badge: 'HEX',
      };
    }
    const binMatch = /^0b([01]{2,48})$/i.exec(text);
    if (binMatch) {
      const n = parseInt(binMatch[1], 2);
      if (!Number.isSafeInteger(n)) return null;
      return {
        id: 'quick-base-bin',
        title: `0b${binMatch[1]} = ${n}`,
        subtitle: `十六进制 0x${n.toString(16).toUpperCase()} · 按 Enter 或点击复制十进制`,
        action: 'copy-text',
        copyText: String(n),
        resultText: String(n),
        badge: 'BIN',
      };
    }
    const toBase = /^(\d{1,14})\s*(?:to|转)\s*(hex|bin|oct|16|2|8)$/i.exec(text);
    if (toBase) {
      const n = Number(toBase[1]);
      if (!Number.isSafeInteger(n)) return null;
      const target = toBase[2].toLowerCase();
      const out = (target === 'hex' || target === '16')
        ? `0x${n.toString(16).toUpperCase()}`
        : (target === 'bin' || target === '2')
          ? `0b${n.toString(2)}`
          : `0o${n.toString(8)}`;
      return {
        id: 'quick-base-to',
        title: `${n} → ${out}`,
        subtitle: '进制转换 · 按 Enter 或点击复制结果',
        action: 'copy-text',
        copyText: out,
        resultText: out,
        badge: 'BASE',
      };
    }
    return null;
  }

  function rgbToHslText(r, g, b) {
    const rf = r / 255, gf = g / 255, bf = b / 255;
    const max = Math.max(rf, gf, bf), min = Math.min(rf, gf, bf);
    const l = (max + min) / 2;
    let h = 0, s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rf) h = ((gf - bf) / d + (gf < bf ? 6 : 0)) / 6;
      else if (max === gf) h = ((bf - rf) / d + 2) / 6;
      else h = ((rf - gf) / d + 4) / 6;
    }
    return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
  }

  function matchColorConversion(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const hexM = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (hexM) {
      let body = hexM[1].toUpperCase();
      if (body.length === 3) body = body.split('').map(c => c + c).join('');
      const r = parseInt(body.slice(0, 2), 16);
      const g = parseInt(body.slice(2, 4), 16);
      const b = parseInt(body.slice(4, 6), 16);
      const hex = `#${body}`;
      const rgb = `rgb(${r}, ${g}, ${b})`;
      const hsl = rgbToHslText(r, g, b);
      return {
        id: 'quick-color-hex',
        title: `${hex} → ${rgb}`,
        subtitle: `${hsl} · 按 Enter 或点击复制 RGB`,
        action: 'copy-text',
        copyText: rgb,
        colorSwatch: hex,
        badge: 'CLR',
      };
    }
    const rgbM = /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.%]+)?\s*\)$/i.exec(text);
    if (rgbM) {
      const r = Number(rgbM[1]), g = Number(rgbM[2]), b = Number(rgbM[3]);
      if (r > 255 || g > 255 || b > 255) return null;
      const hex = `#${[r, g, b].map(n => n.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      const hsl = rgbToHslText(r, g, b);
      return {
        id: 'quick-color-rgb',
        title: `rgb(${r}, ${g}, ${b}) → ${hex}`,
        subtitle: `${hsl} · 按 Enter 或点击复制 HEX`,
        action: 'copy-text',
        copyText: hex,
        colorSwatch: hex,
        badge: 'CLR',
      };
    }
    return null;
  }

  function formatLocalDateTime(date) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function matchTimestampConversion(raw, nowMs = Date.now()) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (/^(?:ts|now|timestamp|时间戳)$/i.test(text)) {
      const sec = Math.floor(nowMs / 1000);
      const dt = formatLocalDateTime(new Date(nowMs));
      return {
        id: 'quick-ts-now',
        title: `当前时间戳：${sec}`,
        subtitle: `本地时间 ${dt}（毫秒 ${nowMs}）· 点击复制秒级时间戳`,
        action: 'copy-text',
        copyText: String(sec),
        resultText: String(sec),
        badge: 'TIME',
      };
    }
    if (/^\d{10}$/.test(text) || /^\d{13}$/.test(text)) {
      const ms = text.length === 10 ? Number(text) * 1000 : Number(text);
      if (!Number.isFinite(ms) || ms < 0 || ms > 8.64e15) return null;
      const dt = formatLocalDateTime(new Date(ms));
      return {
        id: 'quick-ts-parse',
        title: `${text} → ${dt}`,
        subtitle: `${text.length === 10 ? '秒级' : '毫秒级'} Unix 时间戳 · 点击复制本地时间`,
        action: 'copy-text',
        copyText: dt,
        resultText: dt,
        badge: 'TIME',
      };
    }
    return null;
  }

  function matchShutdownCommand(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (/^(?:cancel\s+shutdown|取消关机|取消定时关机)$/i.test(text)) {
      return {
        id: 'quick-shutdown-cancel',
        title: '取消系统定时关机',
        subtitle: '立即撤销等待中的 Windows 定时关机计划 (shutdown /a)',
        action: 'schedule-shutdown',
        minutes: 0,
        badge: 'PWR',
      };
    }
    const m = /^(?:shutdown|关机|定时关机)\s+(\d{1,4})(?:\s*(?:m|min|分|分钟))?$/i.exec(text);
    if (m) {
      const mins = Math.max(1, Math.min(1440, Number(m[1]) || 0));
      return {
        id: `quick-shutdown-${mins}`,
        title: `预约 ${mins} 分钟后自动关机`,
        subtitle: '执行系统原生定时关机（可随时输入「取消关机」撤销）',
        action: 'schedule-shutdown',
        minutes: mins,
        badge: 'PWR',
      };
    }
    return null;
  }

  function parseQuickSnippets(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return [];
    const list = [];
    const seen = new Set();
    for (const line of rawText.split(/\r?\n/)) {
      const trimmed = line.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq1 = trimmed.indexOf('=');
      if (eq1 <= 0) continue;
      const part1 = trimmed.slice(0, eq1).trim();
      const rest = trimmed.slice(eq1 + 1);
      let key = '';
      let title = '';
      let content = '';
      const eq2 = rest.indexOf('=');
      if (eq2 > 0 && part1.length <= 24 && !/\s/.test(part1)) {
        key = part1.toLowerCase();
        title = rest.slice(0, eq2).trim().slice(0, 48) || part1;
        content = rest.slice(eq2 + 1).trim();
      } else {
        title = part1.slice(0, 48);
        key = title.toLowerCase().slice(0, 24);
        content = rest.trim();
      }
      if (!content) continue;
      content = content.replace(/\\n/g, '\n').slice(0, 1200);
      const dedup = `${key}|${title}|${content.slice(0, 40)}`;
      if (seen.has(dedup)) continue;
      seen.add(dedup);
      list.push({ key, title, content });
      if (list.length >= 60) break;
    }
    return list;
  }

  function matchSnippetQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const m = /^(?:s|sn|snip|snippet|片段|短语)(?:\s+(.*))?$/i.exec(text);
    if (!m) return null;
    return { query: (m[1] || '').trim() };
  }

  function matchQuickSnippets(raw, snippetsText, limit = 6) {
    const snippets = parseQuickSnippets(snippetsText);
    const explicit = matchSnippetQuery(raw);
    if (explicit) {
      if (!snippets.length) {
        return [{
          id: 'quick-snippet-empty',
          title: '尚未添加常用文本片段（Snippets）',
          subtitle: '点击前往设置填写：缩写=标题=文本内容（如 mail=邮箱=me@example.com）',
          action: 'open-settings',
          badge: 'TXT',
          isSnippet: true,
        }];
      }
      const q = explicit.query.toLowerCase();
      const hit = q
        ? snippets.filter(s => s.key.includes(q) || s.title.toLowerCase().includes(q) || s.content.toLowerCase().includes(q))
        : snippets;
      if (!hit.length) {
        return [{
          id: 'quick-snippet-none',
          title: `文本片段中未找到“${explicit.query}”`,
          subtitle: '可前往设置页添加新的常用短语或邮箱模板',
          action: 'open-settings',
          badge: 'TXT',
          isSnippet: true,
        }];
      }
      return hit.slice(0, limit).map((s, idx) => {
        const preview = s.content.replace(/\s+/g, ' ').slice(0, 56);
        return {
          id: `quick-snippet-${idx}-${s.key}`,
          title: s.title,
          subtitle: `${s.key ? `[${s.key}] ` : ''}${preview}${s.content.length > 56 ? '…' : ''} · 回车复制`,
          action: 'copy-text',
          copyText: s.content,
          badge: 'TXT',
          isSnippet: true,
        };
      });
    }
    if (!snippets.length || typeof raw !== 'string') return [];
    const q = raw.trim().toLowerCase();
    if (!q) return [];
    const scored = [];
    for (let i = 0; i < snippets.length; i++) {
      const s = snippets[i];
      let score = 0;
      if (s.key && s.key === q) score = 100;
      else if (q.length >= 2 && s.key && s.key.startsWith(q)) score = 70;
      else if (q.length >= 2 && s.title.toLowerCase().includes(q)) score = 50;
      if (score > 0) scored.push({ s, score, idx: i });
    }
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    return scored.slice(0, limit).map(({ s, idx }) => {
      const preview = s.content.replace(/\s+/g, ' ').slice(0, 56);
      return {
        id: `quick-snippet-${idx}-${s.key}`,
        title: s.title,
        subtitle: `${s.key ? `[${s.key}] ` : ''}${preview}${s.content.length > 56 ? '…' : ''} · 回车复制`,
        action: 'copy-text',
        copyText: s.content,
        badge: 'TXT',
        isSnippet: true,
      };
    });
  }

  function matchWindowQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    const m = /^(?:w|win|window|窗口)(?:\s+(.*))?$/i.exec(text);
    if (!m) return null;
    return { query: (m[1] || '').trim() };
  }

  function matchOpenWindows(raw, windowsList, limit = 8) {
    const list = Array.isArray(windowsList) ? windowsList.filter(w => w && w.hwnd) : [];
    const explicit = matchWindowQuery(raw);
    const q = explicit ? explicit.query.toLowerCase() : String(raw || '').trim().toLowerCase();
    if (!explicit && q.length < 2) return [];
    if (explicit && !list.length) {
      return [{
        id: 'quick-win-empty',
        title: '当前没有可切换的外部窗口',
        subtitle: '打开任意桌面软件后即可在此输入 w 关键词秒切窗口',
        action: 'noop',
        badge: 'WIN',
        isWindow: true,
      }];
    }
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
    const matched = [];
    for (const w of list) {
      const title = String(w.title || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim();
      const appName = String(w.appName || '').trim();
      const hay = `${title} ${appName} ${String(w.exe || '')}`.toLowerCase();
      if (tokens.length && !tokens.every(tok => hay.includes(tok))) continue;
      let score = w.active ? 20 : (w.minimized ? 0 : 10);
      if (q && title.toLowerCase().includes(q)) score += 40;
      else if (q && appName.toLowerCase().includes(q)) score += 25;
      matched.push({ w, title: title || appName || '未命名窗口', appName, score });
    }
    matched.sort((a, b) => b.score - a.score);
    if (explicit && !matched.length) {
      return [{
        id: 'quick-win-none',
        title: `未找到标题包含“${explicit.query}”的运行窗口`,
        subtitle: '直接输入 w 可浏览全部已打开的桌面窗口',
        action: 'noop',
        badge: 'WIN',
        isWindow: true,
      }];
    }
    return matched.slice(0, limit).map(({ w, title, appName }) => {
      const clipped = title.length > 54 ? `${title.slice(0, 53)}…` : title;
      const stateTag = w.minimized ? ' · 已最小化' : (w.active ? ' · 当前前景' : '');
      return {
        id: `quick-win-${w.hwnd}`,
        title: clipped,
        subtitle: `${appName || '桌面窗口'}${stateTag} · 回车切到前台`,
        action: 'focus-window',
        hwnd: String(w.hwnd),
        badge: 'WIN',
        isWindow: true,
      };
    });
  }

  function generateUuidV4() {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      globalThis.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function generateStrongPassword(len = 16) {
    const size = Math.max(8, Math.min(64, Math.floor(Number(len) || 16)));
    const sets = [
      'ABCDEFGHJKLMNPQRSTUVWXYZ',
      'abcdefghijkmnopqrstuvwxyz',
      '23456789',
      '!@#$%&*_-+=?',
    ];
    const all = sets.join('');
    const pick = (pool) => {
      if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const arr = new Uint32Array(1);
        globalThis.crypto.getRandomValues(arr);
        return pool[arr[0] % pool.length];
      }
      return pool[Math.floor(Math.random() * pool.length)];
    };
    const chars = sets.map(pick);
    while (chars.length < size) chars.push(pick(all));
    for (let i = chars.length - 1; i > 0; i--) {
      let j = Math.floor(Math.random() * (i + 1));
      if (typeof globalThis.crypto?.getRandomValues === 'function') {
        const arr = new Uint32Array(1);
        globalThis.crypto.getRandomValues(arr);
        j = arr[0] % (i + 1);
      }
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  function utf8ToBase64(text) {
    if (typeof Buffer !== 'undefined') return Buffer.from(text, 'utf8').toString('base64');
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const clean = String(b64 || '').trim().replace(/-/g, '+').replace(/_/g, '/');
    const padded = clean + '==='.slice((clean.length + 3) % 4);
    if (typeof Buffer !== 'undefined') return Buffer.from(padded, 'base64').toString('utf8');
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  }

  function matchDevUtility(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    if (/^uuid$/i.test(text)) {
      const val = generateUuidV4();
      return {
        id: 'quick-dev-uuid',
        title: val,
        subtitle: '随机 UUID v4 · 按 Enter 或点击直接复制',
        action: 'copy-text',
        copyText: val,
        resultText: val,
        badge: 'UUID',
      };
    }
    const pwdMatch = /^(?:pwd|pass|password|密码)(?:\s+(\d{1,3}))?$/i.exec(text);
    if (pwdMatch) {
      const len = pwdMatch[1] ? Math.max(8, Math.min(64, Number(pwdMatch[1]))) : 16;
      const val = generateStrongPassword(len);
      return {
        id: 'quick-dev-pwd',
        title: val,
        subtitle: `${len} 位高强度随机密码（含大小写/数字/符号）· 按 Enter 复制`,
        action: 'copy-text',
        copyText: val,
        resultText: val,
        badge: 'PWD',
      };
    }
    const b64Enc = /^(?:b64|base64)\s+(.+)$/i.exec(text);
    if (b64Enc) {
      try {
        const out = utf8ToBase64(b64Enc[1]);
        return {
          id: 'quick-dev-b64e',
          title: out.length > 56 ? `${out.slice(0, 55)}…` : out,
          subtitle: `Base64 编码结果（${out.length} 字符）· 按 Enter 复制`,
          action: 'copy-text',
          copyText: out,
          resultText: out,
          badge: 'B64',
        };
      } catch { return null; }
    }
    const b64Dec = /^(?:b64d|unb64|base64d)\s+([A-Za-z0-9+/_=-]{4,})$/i.exec(text);
    if (b64Dec) {
      try {
        const out = base64ToUtf8(b64Dec[1]);
        return {
          id: 'quick-dev-b64d',
          title: out.length > 56 ? `${out.slice(0, 55)}…` : out,
          subtitle: 'Base64 解码结果 · 按 Enter 复制',
          action: 'copy-text',
          copyText: out,
          resultText: out,
          badge: 'DEC',
        };
      } catch { return null; }
    }
    const urlEnc = /^(?:url|urlencode)\s+(.+)$/i.exec(text);
    if (urlEnc) {
      const out = encodeURIComponent(urlEnc[1]);
      return {
        id: 'quick-dev-urle',
        title: out.length > 56 ? `${out.slice(0, 55)}…` : out,
        subtitle: 'URL 编码结果 · 按 Enter 复制',
        action: 'copy-text',
        copyText: out,
        resultText: out,
        badge: 'URL',
      };
    }
    const urlDec = /^(?:urld|urldecode)\s+(.+)$/i.exec(text);
    if (urlDec) {
      try {
        const out = decodeURIComponent(urlDec[1]);
        return {
          id: 'quick-dev-urld',
          title: out.length > 56 ? `${out.slice(0, 55)}…` : out,
          subtitle: 'URL 解码结果 · 按 Enter 复制',
          action: 'copy-text',
          copyText: out,
          resultText: out,
          badge: 'URL',
        };
      } catch { return null; }
    }
    const lenMatch = /^(?:len|count|字数)\s+(.+)$/i.exec(text);
    if (lenMatch) {
      const body = lenMatch[1];
      const chars = [...body].length;
      const nonSpace = [...body.replace(/\s+/g, '')].length;
      const bytes = typeof Buffer !== 'undefined' ? Buffer.byteLength(body, 'utf8') : new TextEncoder().encode(body).length;
      const summary = `${chars} 字符（不含空格 ${nonSpace}） · ${bytes} 字节`;
      return {
        id: 'quick-dev-len',
        title: summary,
        subtitle: '字数与 UTF-8 字节统计 · 按 Enter 复制字符数',
        action: 'copy-text',
        copyText: String(chars),
        resultText: summary,
        badge: 'LEN',
      };
    }
    const jsonMatch = /^(json|jsonmin)\s+([\s\S]+)$/i.exec(text);
    if (jsonMatch) {
      const minify = jsonMatch[1].toLowerCase() === 'jsonmin';
      const src = jsonMatch[2].trim();
      if (src.length <= 16_000) {
        try {
          const parsed = JSON.parse(src);
          const formatted = minify ? JSON.stringify(parsed) : JSON.stringify(parsed, null, 2);
          const preview = formatted.replace(/\s+/g, ' ').slice(0, 62);
          return {
            id: minify ? 'quick-dev-jsonmin' : 'quick-dev-json',
            title: preview + (formatted.length > 62 ? '…' : ''),
            subtitle: minify
              ? `JSON 压缩成功（${formatted.length} 字符）· 按 Enter 复制`
              : `JSON 校验通过并格式化（${formatted.split('\n').length} 行）· 按 Enter 复制`,
            action: 'copy-text',
            copyText: formatted,
            resultText: formatted,
            badge: 'JSON',
          };
        } catch (err) {
          return {
            id: 'quick-dev-json-err',
            title: `JSON 语法有误：${String(err?.message || '解析失败').slice(0, 56)}`,
            subtitle: '请检查引号、逗号或括号匹配',
            action: 'noop',
            badge: 'ERR',
          };
        }
      }
    }
    const reMatch = /^(?:re|regex|正则)\s+\/((?:\\.|[^/\\\r\n])+)\/([gimsuy]{0,6})\s+([\s\S]+)$/i.exec(text);
    if (reMatch) {
      const [, pat, flagsRaw, sample] = reMatch;
      if (pat.length <= 200 && sample.length <= 2000) {
        try {
          const uniqueFlags = [...new Set(flagsRaw.replace(/[^gimsuy]/g, ''))].join('');
          const rx = new RegExp(pat, uniqueFlags);
          const hits = uniqueFlags.includes('g')
            ? [...sample.matchAll(rx)].slice(0, 12).map((m) => m[0])
            : (() => {
                const m = rx.exec(sample);
                return m ? [m[0], ...m.slice(1).filter((v) => v !== undefined)] : [];
              })();
          const hitText = hits.length ? hits.join(' | ') : '未命中任何匹配';
          return {
            id: 'quick-dev-regex',
            title: hits.length ? `命中 ${hits.length} 项：${hitText.slice(0, 56)}` : '正则未匹配到目标文本',
            subtitle: `/${pat}/${uniqueFlags} · ${hits.length ? '按 Enter 复制命中结果' : '调整表达式实时测试'}`,
            action: hits.length ? 'copy-text' : 'noop',
            copyText: hits.length ? hitText : '',
            resultText: hitText,
            badge: 'REG',
          };
        } catch (err) {
          return {
            id: 'quick-dev-regex-err',
            title: `正则表达式无效：${String(err?.message || '').slice(0, 56)}`,
            subtitle: '示例：re /\\d{4}-\\d{2}/ 2026-12-24',
            action: 'noop',
            badge: 'ERR',
          };
        }
      }
    }
    return null;
  }

  function matchAudioDeviceQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:audio|sound|output|声卡|音频输出|切换音频|耳机|音箱)(?:\s+(.*))?$/i.exec(text);
    if (!m) return null;
    const keyword = (m[1] || '').trim();
    const implicitFilter = /^(?:耳机|音箱)$/.test(text) ? text : keyword;
    return { query: implicitFilter };
  }

  function matchWorkspaceSceneQuery(raw, scenes = []) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const list = Array.isArray(scenes) ? scenes.filter((s) => s && s.name && Array.isArray(s.targets) && s.targets.length) : [];
    const m = /^(?:scene|scenes|场景|工作区场景)(?:\s+(.*))?$/i.exec(text);
    if (m) {
      const q = (m[1] || '').trim().toLowerCase();
      const matched = list.filter((s) => !q || s.name.toLowerCase().includes(q));
      if (!matched.length) {
        return [{
          id: 'quick-scene-empty',
          title: list.length ? `未找到匹配“${m[1]}”的工作区场景` : '暂未配置工作区场景',
          subtitle: '前往「设置 → 位置与快捷键 → 工作区场景」创建一键拉起并自动分屏的场景',
          action: 'open-settings',
          badge: 'SCENE',
        }];
      }
      return matched.slice(0, 6).map((s) => ({
        id: `quick-scene-${s.id}`,
        title: `启动场景：${s.name}`,
        subtitle: `${s.targets.length} 个应用 · 自动「${s.layoutId}」排版 · 按 Enter 一键启动`,
        action: 'run-workspace-scene',
        sceneTargets: s.targets,
        sceneLayout: s.layoutId,
        sceneRatio: s.ratio || 65,
        sceneName: s.name,
        badge: 'SCENE',
      }));
    }
    return null;
  }

  function matchKillQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:kill|杀进程|结束进程|强退)(?:\s+(.*))?$/i.exec(text) || /^结束\s+(.+)$/.exec(text);
    if (!m) return null;
    return { query: (m[1] || '').trim() };
  }

  function matchTranslateQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:tr|fy|翻译)\s+(.+)$/i.exec(text);
    if (!m) return null;
    const body = m[1].trim();
    if (!body || body.length > 300) return null;
    const hasCjk = /[\u4e00-\u9fa5]/.test(body);
    const enc = encodeURIComponent(body);
    const dirLabel = hasCjk ? '中 → 英' : '英 → 中';
    const tl = hasCjk ? 'en' : 'zh-CN';
    const dlPair = hasCjk ? 'zh/en' : 'en/zh';
    return [
      {
        id: 'quick-tr-deepl',
        title: `DeepL 翻译 (${dirLabel})：${body.length > 36 ? `${body.slice(0, 35)}…` : body}`,
        subtitle: '回车在浏览器直达 DeepL 高质量翻译',
        target: `https://www.deepl.com/translator#${dlPair}/${enc}`,
        badge: '译',
      },
      {
        id: 'quick-tr-bing',
        title: `必应词典 / 翻译 (${dirLabel})：${body.length > 34 ? `${body.slice(0, 33)}…` : body}`,
        subtitle: '国内免梯直连 · 查词与整句翻译',
        target: `https://cn.bing.com/translator/?text=${enc}&to=${tl}`,
        badge: 'Bing',
      },
      {
        id: 'quick-tr-youdao',
        title: `有道词典查词：${body.length > 40 ? `${body.slice(0, 39)}…` : body}`,
        subtitle: '音标、释义与例句速查',
        target: `https://dict.youdao.com/result?word=${enc}&lang=en`,
        badge: '有道',
      },
    ];
  }

  function matchUsageStatsQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    return /^(?:stats|usage|时长|今日时长|统计|今日统计)$/i.test(text);
  }

  function formatUsageMinutes(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    if (s < 60) return `${s} 秒`;
    const mins = Math.floor(s / 60);
    if (mins < 60) return `${mins} 分钟`;
    const h = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${h} 小时 ${rem} 分` : `${h} 小时`;
  }

  function buildUsageStatsActions(usageList = []) {
    const list = Array.isArray(usageList) ? usageList.filter(u => u && u.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 8) : [];
    if (!list.length) {
      return [{
        id: 'quick-stats-empty',
        title: '今日暂无应用使用时长记录',
        subtitle: '保持程序坞运行，将自动在本地离线统计你最常用的桌面应用',
        action: 'noop',
        badge: 'STAT',
      }];
    }
    const total = list.reduce((acc, u) => acc + u.seconds, 0) || 1;
    return list.map((u, idx) => {
      const pct = Math.max(1, Math.round((u.seconds / total) * 100));
      return {
        id: `quick-stats-${idx}`,
        title: `#${idx + 1} ${u.name} · ${formatUsageMinutes(u.seconds)}`,
        subtitle: `今日活跃占比 ${pct}%（仅本机离线保存，零上传）`,
        action: 'copy-text',
        copyText: `${u.name}: ${formatUsageMinutes(u.seconds)} (${pct}%)`,
        badge: `${pct}%`,
      };
    });
  }

  // === v0.29.0: Workspace Layouts, Offline World Timezones, Emoji Picker, Power Plans & Custom Actions ===
  const WORKSPACE_LAYOUTS = [
    { id: 'code-browse', title: '工作区排版：左 65% + 右 35%（代码 + 浏览器）', subtitle: '自动将前 2 个可见窗口按 65/35 黄金比例排布', badge: '65/35' },
    { id: 'thirds', title: '工作区排版：带鱼屏三等分（33% × 3）', subtitle: '将前 3 个可见窗口横向均分铺满屏幕', badge: '3-COL' },
    { id: 'ultrawide-3', title: '工作区排版：带鱼屏黄金三栏（25% + 50% + 25%）', subtitle: '主窗口居中 50%，左右两侧各 25% 辅助参考', badge: '25/50' },
    { id: 'stack-2', title: '工作区排版：竖屏上下二分（50% + 50%）', subtitle: '适合竖屏副屏或上下对照阅读，将前 2 窗上下平分', badge: '上下' },
    { id: 'quad', title: '工作区排版：四宫格监控（2×2）', subtitle: '将前 4 个可见窗口整齐排列为四象限网格', badge: '2×2' },
    { id: 'focus-center', title: '工作区排版：居中大屏专注（最小化其余窗口）', subtitle: '主窗口居中 74%×86%，其余窗口一键收入后台', badge: 'FOCUS' },
  ];

  function matchWorkspaceLayoutQuery(raw, savedSnapshots = []) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:layout|workspace|monitor|排版|布局|工作区|跨屏|副屏)(?:\s+(.*))?$/i.exec(text);
    if (!m) return null;
    const isMonitorOnly = /^(?:monitor|跨屏|副屏)/i.test(text);
    const q = (m[1] || '').trim().toLowerCase();
    const out = [];
    const monCards = [
      {
        id: 'quick-monitor-next',
        title: '跨屏扔窗：将当前窗口移至右侧 / 下一显示器',
        subtitle: '按目标屏比例自动缩放适配（热键 Ctrl+Alt+Shift+→）',
        action: 'move-monitor',
        direction: 1,
        badge: '屏→',
      },
      {
        id: 'quick-monitor-prev',
        title: '跨屏扔窗：将当前窗口移至左侧 / 上一显示器',
        subtitle: '按目标屏比例自动缩放适配（热键 Ctrl+Alt+Shift+←）',
        action: 'move-monitor',
        direction: -1,
        badge: '←屏',
      },
    ];
    if (isMonitorOnly) {
      if (!q) return monCards;
      const filtered = monCards.filter(c => `${c.title} ${c.subtitle} ${c.direction < 0 ? 'left prev 左' : 'right next 右'}`.toLowerCase().includes(q));
      return filtered.length ? filtered : monCards;
    }
    for (const l of WORKSPACE_LAYOUTS) {
      if (!q || `${l.id} ${l.title} ${l.badge}`.toLowerCase().includes(q)) {
        out.push({
          id: `quick-layout-${l.id}`,
          title: l.title,
          subtitle: l.subtitle,
          action: 'apply-layout',
          layoutId: l.id,
          badge: l.badge,
        });
      }
    }
    if (!q || '左屏 右屏 副屏 跨屏 monitor'.includes(q)) {
      out.push(...monCards);
    }
    if (!q || '保存 快照 save snapshot'.includes(q)) {
      out.push({
        id: 'quick-layout-capture',
        title: '保存当前桌面窗口布局快照',
        subtitle: '记住当前所有可见窗口的位置与大小，随时一键还原',
        action: 'capture-snapshot',
        badge: 'SAVE',
      });
    }
    const snaps = Array.isArray(savedSnapshots) ? savedSnapshots : [];
    for (const s of snaps.slice(0, 4)) {
      const list = Array.isArray(s?.entries) ? s.entries : (Array.isArray(s?.windows) ? s.windows : null);
      if (!s || !s.name || !list || !list.length) continue;
      if (!q || s.name.toLowerCase().includes(q)) {
        out.push({
          id: `quick-snap-${s.id}`,
          title: `恢复布局快照：${s.name} (${list.length} 窗)`,
          subtitle: '一键把已运行窗口归位到快照记录的屏幕坐标',
          action: 'restore-snapshot',
          snapshotId: s.id,
          snapshotEntries: list,
          snapshotName: s.name,
          badge: 'SNAP',
        });
      }
    }
    return out;
  }

  const WORLD_CITIES = [
    { id: 'beijing', name: '北京 / 上海', tz: 'Asia/Shanghai', keys: ['beijing', 'shanghai', 'cn', 'china', 'bj', 'sh', '北京', '上海', '中国'] },
    { id: 'tokyo', name: '东京 Tokyo', tz: 'Asia/Tokyo', keys: ['tokyo', 'jp', 'japan', 'jst', '东京', '日本'] },
    { id: 'seoul', name: '首尔 Seoul', tz: 'Asia/Seoul', keys: ['seoul', 'kr', 'korea', 'kst', '首尔', '韩国'] },
    { id: 'singapore', name: '新加坡 Singapore', tz: 'Asia/Singapore', keys: ['singapore', 'sg', 'sgt', '新加坡'] },
    { id: 'sydney', name: '悉尼 Sydney', tz: 'Australia/Sydney', keys: ['sydney', 'au', 'australia', 'aest', '悉尼', '澳洲'] },
    { id: 'dubai', name: '迪拜 Dubai', tz: 'Asia/Dubai', keys: ['dubai', 'uae', 'gst', '迪拜'] },
    { id: 'london', name: '伦敦 London', tz: 'Europe/London', keys: ['london', 'uk', 'utc', 'gmt', 'bst', '伦敦', '英国'] },
    { id: 'berlin', name: '柏林 / 巴黎 CET', tz: 'Europe/Berlin', keys: ['berlin', 'paris', 'eu', 'cet', 'germany', 'france', '柏林', '巴黎', '欧洲'] },
    { id: 'ny', name: '纽约 New York', tz: 'America/New_York', keys: ['ny', 'nyc', 'newyork', 'est', 'edt', 'us-east', '纽约', '美东'] },
    { id: 'sf', name: '旧金山 / 洛杉矶', tz: 'America/Los_Angeles', keys: ['sf', 'la', 'pst', 'pdt', 'california', 'silicon', 'us-west', '旧金山', '洛杉矶', '美西', '加州'] },
  ];

  function matchTimezoneQuery(raw, nowDate = new Date()) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:tz|timezone|时区|世界时间)(?:\s+(.*))?$/i.exec(text);
    if (!m) return null;
    const q = (m[1] || '').trim().toLowerCase();
    const matched = q
      ? WORLD_CITIES.filter(c => c.name.toLowerCase().includes(q) || c.keys.some(k => k.includes(q) || q.includes(k)))
      : WORLD_CITIES.slice(0, 6);
    const list = matched.length ? matched.slice(0, 6) : WORLD_CITIES.slice(0, 5);
    return list.map(c => {
      let formatted = '--:--';
      try {
        formatted = new Intl.DateTimeFormat('zh-CN', {
          timeZone: c.tz, month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
        }).format(nowDate);
      } catch {}
      return {
        id: `quick-tz-${c.id}`,
        title: `${c.name} · ${formatted}`,
        subtitle: `时区 ${c.tz} · 按 Enter 或点击复制当地时间`,
        action: 'copy-text',
        copyText: `${c.name} ${formatted}`,
        badge: 'TZ',
      };
    });
  }

  const EMOJI_CATALOG = [
    ['🔥', 'fire hot 火 热门 爆'], ['🚀', 'rocket launch ship 火箭 发布 启动'], ['✅', 'check ok done 勾 完成 通过'],
    ['❌', 'cross fail no 叉 错误 失败'], ['💡', 'idea tip bulb 灵感 点子 提示'], ['🎉', 'party tada congrats 庆祝 派对 恭喜'],
    ['❤️', 'heart love red 爱心 喜欢 红心'], ['😂', 'joy laugh lol 笑哭 哈哈 开心'], ['👍', 'thumbs up good 赞 厉害 牛'],
    ['👀', 'eyes look watch 看 围观 关注'], ['✨', 'sparkles magic star 闪光 亮点 精美'], ['⚡', 'zap fast lightning 闪电 极速 快'],
    ['⭐', 'star fav favorite 星星 收藏 五星'], ['📌', 'pin tack 置顶 固定 钉住'], ['🔒', 'lock secure safe 锁 安全 加密'],
    ['📂', 'folder dir 文件夹 目录'], ['⏰', 'alarm clock time 闹钟 定时 时间'], ['🍅', 'tomato pomo focus 番茄 专注'],
    ['☕', 'coffee cafe awake 咖啡 提神 防息屏'], ['🌙', 'moon dark night 月亮 深色 夜晚'], ['☀️', 'sun light day 太阳 浅色 白天'],
    ['🌈', 'rainbow color 彩虹 渐变'], ['🎯', 'target goal bullseye 目标 精准'], ['📝', 'note memo write 笔记 便签 备忘'],
    ['🔧', 'wrench tool fix 工具 修复 设置'], ['🛡️', 'shield guard protect 护盾 保护 防误弹'], ['🎨', 'palette theme art 主题 调色 桌搭'],
    ['🏆', 'trophy win champion 冠军 奖杯 旗舰'], ['🙏', 'pray thanks please 感谢 拜托 谢谢'], ['🤝', 'handshake deal 合作 握手'],
    ['💬', 'chat message comment 聊天 消息 评论'], ['📸', 'camera screenshot photo 截图 拍照 相机'], ['🎵', 'music note song 音乐 歌曲 旋律'],
    ['💻', 'laptop code dev 电脑 代码 开发'], ['🐛', 'bug insect debug 虫子 漏洞 调试'], ['📦', 'package box zip 打包 压缩包 安装包'],
    ['🗑️', 'trash bin delete 回收站 删除 清理'], ['⚠️', 'warning alert 注意 警告 提醒'], ['🤖', 'robot ai bot 机器人 智能'],
    ['🌸', 'blossom sakura flower 樱花 好看'], ['😎', 'cool sunglasses 酷 帅 墨镜'], ['🤔', 'think hmm 思考 疑问'],
    ['😭', 'cry sad tears 哭 流泪 委屈'], ['🥳', 'celebrate birthday 欢呼 庆祝'], ['🔋', 'battery power 电池 电量 续航'],
    ['🖥️', 'desktop monitor screen 显示器 屏幕 桌面'], ['⌨️', 'keyboard shortcut 键盘 快捷键'], ['💎', 'gem diamond 钻石 精品'],
  ];

  function matchEmojiQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim();
    if (!text) return null;
    const m = /^(?:emoji|em|表情)(?:\s+(.*))?$/i.exec(text) || /^:([a-z\u4e00-\u9fa5]{1,16})$/i.exec(text);
    if (!m) return null;
    const q = (m[1] || '').trim().toLowerCase();
    const hits = q
      ? EMOJI_CATALOG.filter(([, kw]) => kw.toLowerCase().includes(q))
      : EMOJI_CATALOG.slice(0, 8);
    if (!hits.length) return [];
    return hits.slice(0, 8).map(([glyph, kw], idx) => ({
      id: `quick-emoji-${idx}`,
      title: `${glyph}  ${kw.split(' ').slice(0, 4).join(' / ')}`,
      subtitle: '离线 Emoji 速查 · 按 Enter 或点击复制表情',
      action: 'copy-text',
      copyText: glyph,
      badge: glyph,
    }));
  }

  function matchPowerPlanQuery(raw) {
    if (typeof raw !== 'string') return null;
    const text = raw.trim().toLowerCase();
    if (!text) return null;
    const plans = [
      { id: 'high', title: '切换 Windows 电源计划：高性能', subtitle: '游戏 / 编译满血释放性能（纯 Win32 powrprof）', badge: '⚡MAX', keys: ['高性能', '性能', 'high', 'power', '电源', '电源计划', 'dyjh'] },
      { id: 'balanced', title: '切换 Windows 电源计划：平衡模式', subtitle: '日常办公推荐，性能与静音兼顾', badge: '⚖BAL', keys: ['平衡', 'balanced', 'power', '电源', '电源计划', 'dyjh'] },
      { id: 'saver', title: '切换 Windows 电源计划：节能模式', subtitle: '笔记本外出延长电池续航', badge: '🌿ECO', keys: ['节能', '省电', 'saver', 'eco', 'power', '电源', '电源计划', 'dyjh'] },
    ];
    const hits = plans.filter(p => p.keys.some(k => k === text || (text.length >= 2 && (k.includes(text) || text.includes(k)))));
    if (!hits.length) return null;
    return hits.map(p => ({
      id: `quick-power-${p.id}`,
      title: p.title,
      subtitle: p.subtitle,
      action: 'set-power-plan',
      powerPlan: p.id,
      badge: p.badge,
    }));
  }

  function parseCustomActions(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return [];
    const out = [];
    for (const line of raw.split(/\r?\n/).slice(0, 30)) {
      const clean = line.trim();
      if (!clean || clean.startsWith('#')) continue;
      const parts = clean.split('=');
      if (parts.length < 2) continue;
      const name = parts[0].trim().slice(0, 32);
      const target = parts[1].trim().slice(0, 512);
      const args = parts.slice(2).join('=').trim().slice(0, 512);
      if (!name || !target || /^(?:javascript:|data:|vbscript:)/i.test(target)) continue;
      out.push({ name, target, args });
    }
    return out;
  }

  function matchCustomActions(raw, customRaw = '') {
    if (typeof raw !== 'string') return [];
    const q = raw.trim().toLowerCase();
    if (!q) return [];
    const list = parseCustomActions(customRaw);
    if (!list.length) return [];
    const explicit = /^(?:cmd|run|动作|命令)(?:\s+(.*))?$/i.exec(q);
    const needle = explicit ? (explicit[1] || '').trim() : q;
    return list
      .filter(a => !needle || a.name.toLowerCase().includes(needle) || a.target.toLowerCase().includes(needle))
      .slice(0, 6)
      .map((a, idx) => ({
        id: `quick-custom-act-${idx}`,
        title: a.name,
        subtitle: a.args ? `${a.target} ${a.args}` : a.target,
        target: a.target,
        launchArgs: a.args,
        badge: 'CMD',
      }));
  }

  function resolveQuickTools(raw, options = {}) {
    const calc = evaluateMath(raw);
    const url = calc ? null : matchWebUrl(raw);
    const webSearch = calc || url ? null : matchWebSearch(raw, options?.customSearchEngines || '');
    const translateActions = calc || url || webSearch ? null : matchTranslateQuery(raw);
    const usageMode = !calc && !url && !webSearch && !translateActions && matchUsageStatsQuery(raw);
    const sceneActions = calc || url || webSearch || translateActions || usageMode ? null : matchWorkspaceSceneQuery(raw, options?.workspaceScenes || []);
    const layoutActions = calc || url || webSearch || translateActions || usageMode || sceneActions ? null : matchWorkspaceLayoutQuery(raw, options?.windowSnapshots || []);
    const tzActions = calc || url || webSearch || translateActions || usageMode || sceneActions || layoutActions ? null : matchTimezoneQuery(raw, options?.nowDate || new Date());
    const emojiActions = calc || url || webSearch || translateActions || usageMode || sceneActions || layoutActions || tzActions ? null : matchEmojiQuery(raw);
    const powerActions = calc || url || webSearch || translateActions || usageMode || sceneActions || layoutActions || tzActions || emojiActions ? null : matchPowerPlanQuery(raw);
    const blockedSpecial = Boolean(calc || url || webSearch || translateActions || usageMode || sceneActions || layoutActions || tzActions || emojiActions || powerActions);
    const convert = blockedSpecial
      ? null
      : (matchDevUtility(raw) || matchUnitConversion(raw) || matchBaseConversion(raw) || matchColorConversion(raw) || matchTimestampConversion(raw) || matchShutdownCommand(raw));
    const winExplicit = blockedSpecial || convert ? null : matchWindowQuery(raw);
    const snipExplicit = blockedSpecial || convert || winExplicit ? null : matchSnippetQuery(raw);
    const bmExplicit = blockedSpecial || convert || winExplicit || snipExplicit ? null : matchBookmarkQuery(raw);

    const customActs = blockedSpecial || convert || winExplicit || snipExplicit || bmExplicit
      ? []
      : matchCustomActions(raw, options?.customActions || '');
    const windows = blockedSpecial || convert || snipExplicit || bmExplicit
      ? []
      : matchOpenWindows(raw, options?.openWindows || [], winExplicit ? 10 : 3);
    const snippets = blockedSpecial || convert || winExplicit || bmExplicit
      ? []
      : matchQuickSnippets(raw, options?.quickSnippets || '', snipExplicit ? 10 : 3);
    const bookmarks = blockedSpecial || convert || winExplicit || snipExplicit
      ? []
      : matchQuickBookmarks(raw, options?.quickBookmarks || '', bmExplicit ? 10 : 4);
    const commands = blockedSpecial || convert || winExplicit || snipExplicit || bmExplicit ? [] : matchSystemCommands(raw, 4);
    const actions = url
      ? [url]
      : (webSearch
        ? [webSearch]
        : (translateActions
          ? translateActions
          : (usageMode
            ? buildUsageStatsActions(options?.usageStats || [])
            : (sceneActions
              ? sceneActions
              : (layoutActions
                ? layoutActions
                : (tzActions
                  ? tzActions
                  : (emojiActions
                    ? emojiActions
                    : (powerActions
                      ? powerActions
                      : (convert
                        ? [convert]
                        : (winExplicit
                          ? windows
                          : (snipExplicit
                            ? snippets
                            : (bmExplicit ? bookmarks : [...customActs, ...snippets, ...windows, ...bookmarks, ...commands].slice(0, 6)))))))))))));
    const audioMatch = matchAudioDeviceQuery(raw);
    return {
      calc,
      actions,
      hasResults: Boolean(calc || actions.length),
      bookmarkMode: Boolean(bmExplicit),
      windowMode: Boolean(winExplicit),
      snippetMode: Boolean(snipExplicit),
      killMode: Boolean(matchKillQuery(raw)),
      audioMode: Boolean(audioMatch),
      audioQuery: audioMatch ? audioMatch.query : '',
      sceneMode: Boolean(sceneActions),
      usageMode: Boolean(usageMode),
      layoutMode: Boolean(layoutActions),
      tzMode: Boolean(tzActions),
      emojiMode: Boolean(emojiActions),
      powerMode: Boolean(powerActions),
      isConverted: Boolean(convert || translateActions || usageMode || sceneActions || layoutActions || tzActions || emojiActions || powerActions),
    };
  }

  const api = {
    evaluateMath, matchWebUrl, matchWebSearch, matchClipboardQuery, matchFileQuery,
    matchKillQuery, matchAudioDeviceQuery, matchWorkspaceSceneQuery,
    matchTranslateQuery, matchUsageStatsQuery, buildUsageStatsActions, formatUsageMinutes,
    matchWorkspaceLayoutQuery, matchTimezoneQuery, matchEmojiQuery, matchPowerPlanQuery, parseCustomActions, matchCustomActions,
    matchBookmarkQuery, parseQuickBookmarks, matchQuickBookmarks,
    matchSnippetQuery, parseQuickSnippets, matchQuickSnippets,
    matchWindowQuery, matchOpenWindows,
    matchDevUtility, matchUnitConversion, matchBaseConversion, matchColorConversion, matchTimestampConversion, matchShutdownCommand,
    parseCustomSearchEngines, matchSystemCommands, resolveQuickTools,
    SYSTEM_COMMANDS, WEB_SEARCH_ENGINES, WORKSPACE_LAYOUTS,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.launcherQuickTools = api;
})();
