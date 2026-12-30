(function initQrCode(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeQrCode = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  // Zero-dependency ISO/IEC 18004 QR Code Encoder (Byte Mode, Error Correction Level L, Versions 1..10)
  // Plus lightweight CSS Color Swatch Parser for Clipboard 2.0.

  // Capacity in bytes for Byte Mode at Error Correction Level L (Versions 1..10)
  // Format: [version, totalCodewords, ecCodewordsPerBlock, numBlocksGroup1, dataCodewordsGroup1, numBlocksGroup2, dataCodewordsGroup2]
  const VERSION_SPECS = [
    null,
    [1,  26,  7, 1, 19, 0,  0],
    [2,  44, 10, 1, 34, 0,  0],
    [3,  70, 15, 1, 55, 0,  0],
    [4, 100, 20, 1, 80, 0,  0],
    [5, 134, 26, 1, 108, 0, 0],
    [6, 172, 18, 2, 68, 0,  0],
    [7, 196, 20, 2, 78, 0,  0],
    [8, 242, 24, 2, 97, 0,  0],
    [9, 292, 30, 2, 116, 0, 0],
    [10, 346, 18, 2, 68, 2, 69],
  ];

  const ALIGN_CENTERS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
  ];

  // GF(256) exp/log tables with primitive polynomial 0x11D
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return rem;
  }

  function utf8Bytes(text) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(text));
    }
    const str = unescape(encodeURIComponent(String(text)));
    const out = new Uint8Array(str.length);
    for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i);
    return out;
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const [, , , b1, d1, b2, d2] = VERSION_SPECS[v];
      const totalDataBytes = b1 * d1 + b2 * d2;
      const charCountBits = v <= 9 ? 8 : 16;
      const capacityBytes = Math.floor((totalDataBytes * 8 - 4 - charCountBits) / 8);
      if (byteLen <= capacityBytes) return v;
    }
    return -1;
  }

  function buildCodewords(bytes, version) {
    const [, , ecPerBlock, b1, d1, b2, d2] = VERSION_SPECS[version];
    const totalData = b1 * d1 + b2 * d2;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    // Byte mode indicator = 0100
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    // Terminator (up to 4 zero bits)
    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = new Uint8Array(totalData);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
      data[idx++] = b;
    }
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (idx < totalData) {
      data[idx++] = padBytes[p++ & 1];
    }

    // Split into RS blocks
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const slice = data.subarray(offset, offset + d1);
      offset += d1;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const slice = data.subarray(offset, offset + d2);
      offset += d2;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }

    // Interleave data codewords, then EC codewords
    const out = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) out.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const blk of ecBlocks) {
        out.push(blk[i]);
      }
    }
    return new Uint8Array(out);
  }

  function makeFunctionMatrix(version) {
    const size = version * 4 + 17;
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const modules = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      isFunc[r][c] = 1;
      modules[r][c] = dark ? 1 : 0;
    };

    const drawFinder = (cr, cc) => {
      for (let dr = -4; dr <= 4; dr++) {
        for (let dc = -4; dc <= 4; dc++) {
          const r = cr + dr;
          const c = cc + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r, c, dist !== 2 && dist !== 4);
        }
      }
    };

    drawFinder(3, 3);
    drawFinder(3, size - 4);
    drawFinder(size - 4, 3);

    // Alignment patterns
    const centers = ALIGN_CENTERS[version];
    for (let i = 0; i < centers.length; i++) {
      for (let j = 0; j < centers.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) {
          continue;
        }
        const cr = centers[i];
        const cc = centers[j];
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setFunc(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!isFunc[6][i]) setFunc(6, i, (i & 1) === 0);
      if (!isFunc[i][6]) setFunc(i, 6, (i & 1) === 0);
    }

    // Dark module + reserve format info areas
    setFunc(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        isFunc[8][i] = 1;
        isFunc[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      isFunc[8][size - 1 - i] = 1;
      isFunc[size - 1 - i][8] = 1;
    }

    // Version info for v >= 7 (18-bit Golay code)
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) !== 0;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setFunc(a, b, dark);
        setFunc(b, a, dark);
      }
    }

    return { size, isFunc, modules };
  }

  function drawFormatBits(modules, size, mask) {
    // EC Level L => 01 (2 bits) + 3-bit mask
    const data = (0b01 << 3) | (mask & 7);
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;

    for (let i = 0; i <= 5; i++) modules[i][8] = (bits >>> i) & 1;
    modules[7][8] = (bits >>> 6) & 1;
    modules[8][8] = (bits >>> 7) & 1;
    modules[8][7] = (bits >>> 8) & 1;
    for (let i = 9; i < 15; i++) modules[8][14 - i] = (bits >>> i) & 1;

    for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (bits >>> i) & 1;
    for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (bits >>> i) & 1;
  }

  function placeData(modules, isFunc, size, codewords) {
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const upward = (((right + 1) & 2) === 0);
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? (size - 1 - vert) : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (isFunc[r][c]) continue;
          let dark = 0;
          if (bitIdx < totalBits) {
            dark = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          modules[r][c] = dark;
        }
      }
    }
  }

  function applyMask(base, isFunc, size, mask) {
    const m = base.map((row) => Uint8Array.from(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (isFunc[r][c]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (r + c) % 2 === 0; break;
          case 1: invert = r % 2 === 0; break;
          case 2: invert = c % 3 === 0; break;
          case 3: invert = (r + c) % 3 === 0; break;
          case 4: invert = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; break;
          case 5: invert = ((r * c) % 2) + ((r * c) % 3) === 0; break;
          case 6: invert = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0; break;
          case 7: invert = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0; break;
        }
        if (invert) m[r][c] ^= 1;
      }
    }
    drawFormatBits(m, size, mask);
    return m;
  }

  function penaltyScore(m, size) {
    let score = 0;
    // Rule 1: adjacent same-color runs
    for (let r = 0; r < size; r++) {
      let runLen = 1;
      for (let c = 1; c < size; c++) {
        if (m[r][c] === m[r][c - 1]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let runLen = 1;
      for (let r = 1; r < size; r++) {
        if (m[r][c] === m[r - 1][c]) {
          runLen++;
          if (runLen === 5) score += 3;
          else if (runLen > 5) score += 1;
        } else {
          runLen = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) dark += m[r][c];
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encodeQr(text) {
    const raw = String(text ?? '');
    if (!raw) return null;
    const bytes = utf8Bytes(raw);
    const version = chooseVersion(bytes.length);
    if (version < 0) return null;

    const codewords = buildCodewords(bytes, version);
    const { size, isFunc, modules } = makeFunctionMatrix(version);
    placeData(modules, isFunc, size, codewords);

    let bestMask = 0;
    let bestMatrix = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const candidate = applyMask(modules, isFunc, size, mask);
      const s = penaltyScore(candidate, size);
      if (s < bestScore) {
        bestScore = s;
        bestMask = mask;
        bestMatrix = candidate;
      }
    }

    return {
      version,
      mask: bestMask,
      size,
      modules: bestMatrix,
    };
  }

  function renderQrSvg(text, { quietZone = 3, fg = '#0f172a', bg = '#ffffff', sizePx = 168 } = {}) {
    const qr = encodeQr(text);
    if (!qr) return '';
    const dim = qr.size + quietZone * 2;
    const parts = [];
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          parts.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="${bg}" rx="2"/><path d="${parts.join('')}" fill="${fg}"/></svg>`;
  }

  function renderQrDataUrl(text, opts = {}) {
    const svg = renderQrSvg(text, opts);
    if (!svg) return '';
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  /**
   * Detects pure CSS color values in clipboard entries so Clipboard 2.0 can render
   * an instant color swatch chip (`#RGB`, `#RRGGBB`, `#RRGGBBAA`, `rgb()`, `hsl()`, `oklch()`).
   */
  const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const FUNC_COLOR_RE = /^(?:rgba?\(\s*\d{1,3}%?\s*[,\s]\s*\d{1,3}%?\s*[,\s]\s*\d{1,3}%?(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|\d{1,3}%))?\s*\)|hsla?\(\s*-?\d+(?:\.\d+)?(?:deg|rad|turn)?\s*[,\s]\s*\d{1,3}%\s*[,\s]\s*\d{1,3}%(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|\d{1,3}%))?\s*\)|oklch\(\s*\d+(?:\.\d+)?%?\s+\d+(?:\.\d+)?\s+\d+(?:\.\d+)?(?:\s*\/\s*(?:0?\.\d+|1(?:\.0+)?|\d{1,3}%))?\s*\))$/i;

  function parseColorSwatch(raw) {
    const text = String(raw || '').trim();
    if (!text || text.length > 64) return null;
    if (HEX_COLOR_RE.test(text)) {
      return { css: text.toUpperCase(), label: text.toUpperCase(), format: 'hex' };
    }
    if (FUNC_COLOR_RE.test(text)) {
      const format = text.slice(0, text.indexOf('(')).toLowerCase();
      return { css: text, label: text, format };
    }
    return null;
  }

  return {
    encodeQr,
    renderQrSvg,
    renderQrDataUrl,
    parseColorSwatch,
  };
});
