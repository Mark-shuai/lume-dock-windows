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
    { id: 'dock-settings', title: '程序坞设置', subtitle: '外观、多屏与固定项', action: 'open-settings', badge: 'DOCK', keywords: ['程序坞设置', 'cxwsz', 'dock settings', 'lume settings'] },
  ];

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

  function resolveQuickTools(raw) {
    const calc = evaluateMath(raw);
    const url = calc ? null : matchWebUrl(raw);
    const commands = calc || url ? [] : matchSystemCommands(raw, 4);
    const actions = url ? [url] : commands;
    return { calc, actions, hasResults: Boolean(calc || actions.length) };
  }

  const api = { evaluateMath, matchWebUrl, matchSystemCommands, resolveQuickTools, SYSTEM_COMMANDS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') globalThis.launcherQuickTools = api;
})();
