(function initOtpParser(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeOtpParser = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const ZH_KEYWORD_RE = /(验证码|校验码|动态码|动态密码|安全码|确认码|登录码|短信码|认证码|一次性密码|口令码|登录口令|授权码)/;
  const EN_KEYWORD_RE = /\b(verification\s*code|security\s*code|one[-\s]?time\s*(?:pass)?code|otp|2fa\s*code|auth(?:entication)?\s*code|login\s*code|sign[-\s]?in\s*code|confirm(?:ation)?\s*code|passcode|pin\s*code)\b/i;

  // Strongly anchored patterns (keyword right next to code)
  const ANCHORED_PATTERNS = [
    /(?:验证码|校验码|动态码|动态密码|安全码|确认码|登录码|短信码|认证码|授权码|口令码)\s*(?:为|是|[:：]|如下[:：]?)?\s*[\[【(（"'`]?([0-9]{4,8}|[0-9]{3}-[0-9]{3})[\]】)）"'`]?/,
    /\b(?:verification\s*code|security\s*code|one[-\s]?time\s*(?:pass)?code|passcode|otp|2fa(?:\s*code)?|auth(?:entication)?\s*code|login\s*code|sign[-\s]?in\s*code|confirm(?:ation)?\s*code|code)\s*(?:is|:|=|-)?\s*[\[("'`]?([0-9]{4,8}|[0-9]{3}-[0-9]{3})[\])"'`]?(?![0-9])/i,
    /[\[【(（"']([0-9]{4,8})[\]】)）"']\s*(?:为|是)?(?:您的|你的)?(?:验证码|校验码|动态码|安全码|登录码)/,
    /\b([0-9]{4,8}|[0-9]{3}-[0-9]{3})\s+is\s+your\s+(?:[a-z0-9._-]+\s+){0,3}(?:verification|security|login|sign-in|confirmation|one-time|2fa|auth)\s*code\b/i,
  ];

  // Alphanumeric 6-char OTP only when explicitly preceded by a strong keyword (e.g. "验证码：A7K9M2")
  const ANCHORED_ALNUM_RE = /(?:验证码|校验码|动态码|verification\s*code|security\s*code|one[-\s]?time\s*code|otp)\s*(?:为|是|[:：])?\s*[\[【(（"']?((?=[A-Z0-9]{6}\b)(?=[A-Z0-9]*[0-9])(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6})[\]】)）"']?/i;

  function isLikelyFalsePositive(rawDigits, fullText, matchStart, matchEnd) {
    const digits = rawDigits.replace(/-/g, '');
    if (digits.length < 4 || digits.length > 8) return true;

    const before = fullText.slice(Math.max(0, matchStart - 10), matchStart);
    const after = fullText.slice(matchEnd, Math.min(fullText.length, matchEnd + 10));

    // Reject phone numbers, order numbers, or longer digit runs
    if (/[0-9]$/.test(before) || /^[0-9]/.test(after)) return true;

    // Reject currency amounts
    if (/[¥￥$€£]\s*$/.test(before) || /^\s*(?:元|块|人民币|美元|USD|CNY|RMB)\b/i.test(after)) return true;

    // Reject version strings & IP addresses (e.g. v0.34.0 or 192.168)
    if (/\.[0-9]*$/.test(before) || /^\.[0-9]/.test(after)) return true;

    // Reject dates/times (e.g. 2026年, 2026-12, 12:30)
    if (/^\s*(?:年|月|日|小时|分钟|秒)/.test(after)) return true;
    if (/^:\d{2}/.test(after) || /\d{1,2}:$/.test(before)) return true;
    if (/^\d{4}$/.test(digits)) {
      const n = Number(digits);
      if (n >= 1990 && n <= 2039 && (/(?:年|\/|-)\s*$/.test(before) || /^\s*(?:年|\/|-)/.test(after))) {
        return true;
      }
    }

    // Reject inside URLs
    if (/https?:\/\/\S*$/i.test(before)) return true;

    // Reject "尾号 1234" (card/phone last 4 digits)
    if (/(?:尾号|末四位|ending\s+in|last\s+4(?:\s+digits)?)\s*[:：]?\s*$/i.test(before)) return true;

    return false;
  }

  function extractOtpFromNotification(input) {
    if (!input) return null;
    const appName = String(input.appName || '').trim();
    const title = String(input.title || '').trim();
    const body = String(input.body || '').trim();
    const combined = [title, body].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
    if (!combined || combined.length < 4) return null;

    const hasZhKeyword = ZH_KEYWORD_RE.test(combined);
    const hasEnKeyword = EN_KEYWORD_RE.test(combined);
    if (!hasZhKeyword && !hasEnKeyword) return null;

    // 1. Anchored numeric patterns (highest precision)
    for (const re of ANCHORED_PATTERNS) {
      const m = re.exec(combined);
      if (m && m[1]) {
        const raw = m[1];
        const idx = m.index + m[0].indexOf(raw);
        if (!isLikelyFalsePositive(raw, combined, idx, idx + raw.length)) {
          const code = raw.replace(/-/g, '');
          return {
            code,
            displayCode: code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code,
            source: appName || title || '系统通知',
            snippet: combined.slice(0, 90),
            confidence: 'high',
          };
        }
      }
    }

    // 2. Fallback: scan standalone 4–8 digit tokens in a verified OTP message
    const tokenRe = /(?<![0-9A-Za-z])([0-9]{4,8}|[0-9]{3}-[0-9]{3})(?![0-9A-Za-z])/g;
    let best = null;
    let m;
    while ((m = tokenRe.exec(combined)) !== null) {
      const raw = m[1];
      if (isLikelyFalsePositive(raw, combined, m.index, m.index + raw.length)) continue;
      const code = raw.replace(/-/g, '');
      // Prefer 6-digit codes, then 4/5/8-digit codes
      const score = code.length === 6 ? 3 : (code.length === 4 ? 2 : 1);
      if (!best || score > best.score) {
        best = { code, score };
      }
    }
    if (best) {
      return {
        code: best.code,
        displayCode: best.code.length === 6 ? `${best.code.slice(0, 3)} ${best.code.slice(3)}` : best.code,
        source: appName || title || '系统通知',
        snippet: combined.slice(0, 90),
        confidence: 'medium',
      };
    }

    // 3. Explicit alphanumeric 6-char OTP (e.g. Steam Guard / AWS)
    const alnum = ANCHORED_ALNUM_RE.exec(combined);
    if (alnum && alnum[1]) {
      const code = alnum[1].toUpperCase();
      return {
        code,
        displayCode: code,
        source: appName || title || '系统通知',
        snippet: combined.slice(0, 90),
        confidence: 'medium',
      };
    }

    return null;
  }

  /**
   * Tracks recently surfaced OTP codes to avoid repeating the same capsule within `ttlMs`.
   */
  function createOtpDeduper({ ttlMs = 60000, now = () => Date.now() } = {}) {
    const seen = new Map();
    return {
      accept(code) {
        const key = String(code || '').trim();
        if (!key) return false;
        const ts = now();
        for (const [k, exp] of seen.entries()) {
          if (exp <= ts) seen.delete(k);
        }
        if (seen.has(key)) return false;
        seen.set(key, ts + ttlMs);
        return true;
      },
      clear() {
        seen.clear();
      },
    };
  }

  return {
    extractOtpFromNotification,
    createOtpDeduper,
  };
});
