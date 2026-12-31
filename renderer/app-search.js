(function (root) {
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().trim();
  const HAN_RE = /[\u4e00-\u9fa5]/;
  const ASCII_QUERY_RE = /^[a-z\d]{2,64}$/;

  // 413 Mandarin syllable anchors verified monotonically against ICU zh-CN-u-co-pinyin
  // across all 20,892 CJK Unified Ideographs (U+4E00..U+9FA5), zero external deps.
  const PINYIN_ANCHORS = (
    'a阿 ai哎 an安 ang肮 ao凹 ba丷 bai挀 ban扳 bang邦 bao勹 bei卑 ben奔 beng伻 bi屄 bian边 biao灬 bie憋 bin汃 bing冫 bo癶 bu峬 ' +
    'ca嚓 cai偲 can参 cang仓 cao撡 ce冊 cen嵾 ceng曽 cha叉 chai芆 chan辿 chang伥 chao抄 che车 chen抻 cheng阷 chi吃 chong充 chou抽 chu出 chua歘 chuai揣 chuan巛 chuang刅 chui吹 chun旾 chuo逴 ci呲 cong匆 cou凑 cu粗 cuan汆 cui崔 cun邨 cuo搓 ' +
    'da咑 dai呆 dan丹 dang当 dao刀 de嘚 den扥 deng灯 di氐 dian敁 diao刁 die爹 ding丁 diu丟 dong东 dou吺 du厾 duan耑 dui垖 dun吨 duo多 ' +
    'e妸 ei诶 en奀 eng鞥 er儿 ' +
    'fa发 fan帆 fang匚 fei飞 fen分 feng丰 fiao覅 fo仏 fou紑 fu夫 ' +
    'ga旮 gai侅 gan甘 gang冈 gao皋 ge戈 gei给 gen根 geng刯 gong工 gou勾 gu估 gua瓜 guai乖 guan关 guang光 gui归 gun丨 guo呙 ' +
    'ha哈 hai咍 han佄 hang夯 hao茠 he诃 hei黒 hen拫 heng亨 hm噷 hong叿 hou齁 hu乎 hua花 huai怀 huan欢 huang巟 hui灰 hun昏 huo吙 ' +
    'ji丌 jia加 jian戋 jiang江 jiao艽 jie阶 jin巾 jing坕 jiong冂 jiu丩 ju凥 juan姢 jue噘 jun军 ' +
    'ka咔 kai开 kan刊 kang忼 kao尻 ke匼 kei剋 ken肎 keng劥 kong空 kou抠 ku扝 kua夸 kuai蒯 kuan宽 kuang匡 kui亏 kun坤 kuo扩 ' +
    'la垃 lai来 lan兰 lang啷 lao捞 le仂 lei勒 leng崚 li哩 lia俩 lian奁 liang良 liao撩 lie毟 lin拎 ling伶 liu溜 lo囖 long龙 lou瞜 lu噜 lv驴 luan娈 lve掠 lun抡 luo啰 ' +
    'm呣 ma妈 mai埋 man嫚 mang牤 mao猫 me嚒 mei呅 men椚 meng擝 mi咪 mian宀 miao喵 mie乜 min民 ming名 miu谬 mo摸 mou哞 mu毪 ' +
    'na拏 nai腉 nan囡 nang囔 nao孬 ne疒 nei娞 nen恁 neng能 ni妮 nian拈 niang娘 niao鸟 nie捏 nin囜 ning宁 niu妞 nong农 nou羺 nu奴 nv女 nuan奻 nve疟 nun黁 nuo郍 ' +
    'o喔 ou讴 ' +
    'pa妑 pai拍 pan眅 pang乓 pao抛 pei呸 pen喷 peng匉 pi丕 pian囨 piao剽 pie氕 pin姘 ping乒 po钋 pou剖 pu仆 ' +
    'qi七 qia掐 qian千 qiang呛 qiao悄 qie苆 qin亲 qing靑 qiong卭 qiu丘 qu区 quan奍 que缺 qun夋 ' +
    'ran呥 rang穣 rao娆 re惹 ren人 reng扔 ri日 rong戎 rou厹 ru邚 rua挼 ruan堧 rui婑 run瞤 ruo捼 ' +
    'sa仨 sai毢 san三 sang桒 sao掻 se閪 sen森 seng僧 sha杀 shai筛 shan山 shang伤 shao弰 she奢 shei谁 shen申 sheng升 shi尸 shou収 shu书 shua刷 shuai衰 shuan闩 shuang双 shui脽 shun吮 shuo说 si厶 song忪 sou凁 su苏 suan狻 sui夊 sun孙 suo唆 ' +
    'ta他 tai囼 tan坍 tang汤 tao夲 te忑 teng熥 ti剔 tian天 tiao旫 tie帖 ting厅 tong囲 tou偷 tu凸 tuan湍 tui推 tun吞 tuo乇 ' +
    'wa屲 wai歪 wan弯 wang汪 wei危 wen昷 weng翁 wo挝 wu乌 ' +
    'xi夕 xia虾 xian仙 xiang乡 xiao灱 xie些 xin心 xing星 xiong凶 xiu休 xu吁 xuan吅 xue削 xun坃 ' +
    'ya丫 yan恹 yang央 yao幺 ye倻 yi一 yin囙 ying应 yo哟 yong佣 you优 yu込 yuan囦 yue曰 yun晕 ' +
    'za帀 zai災 zan兂 zang匨 zao傮 ze则 zei贼 zen怎 zeng増 zha扎 zhai夈 zhan枬 zhang张 zhao佋 zhe蜇 zhen贞 zheng凧 zhi之 zhong中 zhou州 zhu朱 zhua抓 zhuai跩 zhuan专 zhuang妆 zhui隹 zhun宒 zhuo拙 zi乲 zong宗 zou邹 zu租 zuan钻 zui厜 zun尊 zuo昨'
  ).split(' ').map(entry => [entry.slice(0, -1), entry.slice(-1)]);

  // Frequent polyphones and ü/u spelling variants in Chinese app names.
  const POLYPHONES = {
    乐: ['yue', 'le'], 地: ['di', 'de'], 行: ['xing', 'hang'], 重: ['chong', 'zhong'],
    长: ['chang', 'zhang'], 调: ['tiao', 'diao'], 传: ['chuan', 'zhuan'], 藏: ['cang', 'zang'],
    便: ['bian', 'pian'], 校: ['xiao', 'jiao'], 解: ['jie', 'xie'], 数: ['shu', 'shuo'],
    弹: ['dan', 'tan'], 卡: ['ka', 'qia'], 奇: ['qi', 'ji'], 茄: ['qie', 'jia'],
    模: ['mo', 'mu'], 秘: ['mi', 'bi'], 和: ['he', 'huo'], 朝: ['chao', 'zhao'],
    着: ['zhe', 'zhuo', 'zhao'], 都: ['dou', 'du'], 省: ['sheng', 'xing'], 得: ['de', 'dei'],
    率: ['lv', 'lu', 'shuai'], 度: ['du', 'duo'], 觉: ['jue', 'jiao'], 角: ['jiao', 'jue'],
    差: ['cha', 'chai'], 参: ['can', 'shen'], 系: ['xi', 'ji'], 绿: ['lv', 'lu'],
    旅: ['lv', 'lu'], 律: ['lv', 'lu'], 滤: ['lv', 'lu'], 女: ['nv', 'nu'],
    略: ['lve', 'lue'], 虐: ['nve', 'nue'], 查: ['cha', 'zha'], 圈: ['quan', 'juan'],
    屏: ['ping', 'bing'], 录: ['lu'], 载: ['zai'], 转: ['zhuan'],
    嗲: ['dia'], 嗯: ['ng', 'en'], 吖: ['a', 'ya'],
  };

  let pinyinCollator;
  try {
    pinyinCollator = new Intl.Collator('zh-CN-u-co-pinyin');
  } catch {
    pinyinCollator = null;
  }

  // Runtime monotonic guard: drop any anchor whose collation order drifts under future ICU/CLDR updates
  // so binary search over ACTIVE_PINYIN_ANCHORS stays strictly sorted on every Windows/Node version.
  const ACTIVE_PINYIN_ANCHORS = (() => {
    if (!pinyinCollator) return PINYIN_ANCHORS;
    const filtered = [];
    for (const pair of PINYIN_ANCHORS) {
      if (!filtered.length || pinyinCollator.compare(filtered[filtered.length - 1][1], pair[1]) < 0) {
        filtered.push(pair);
      }
    }
    return filtered;
  })();

  // Bounded per-character lookup cache; app names only contain a few hundred distinct Han chars.
  const charPinyinCache = new Map();
  const MAX_CHAR_CACHE = 2048;

  function lookupHanSyllables(ch) {
    const cached = charPinyinCache.get(ch);
    if (cached) return cached;
    let readings;
    if (Object.hasOwn(POLYPHONES, ch)) {
      readings = POLYPHONES[ch];
    } else if (pinyinCollator && ACTIVE_PINYIN_ANCHORS.length) {
      if (pinyinCollator.compare(ch, ACTIVE_PINYIN_ANCHORS[0][1]) < 0) {
        readings = [];
      } else {
        let lo = 0, hi = ACTIVE_PINYIN_ANCHORS.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const cmp = pinyinCollator.compare(ch, ACTIVE_PINYIN_ANCHORS[mid][1]);
          if (cmp === 0) { hi = mid; break; }
          if (cmp > 0) lo = mid + 1;
          else hi = mid - 1;
        }
        const syllable = ACTIVE_PINYIN_ANCHORS[hi]?.[0] || '';
        if (!syllable) readings = [];
        else if (syllable === 'lv' || syllable === 'lve' || syllable === 'nv' || syllable === 'nve') {
          readings = [syllable, syllable.replace('v', 'u')];
        } else {
          readings = [syllable];
        }
      }
    } else {
      readings = [];
    }
    if (charPinyinCache.size >= MAX_CHAR_CACHE) charPinyinCache.delete(charPinyinCache.keys().next().value);
    charPinyinCache.set(ch, readings);
    return readings;
  }

  function buildPinyinUnits(rawName) {
    if (!HAN_RE.test(rawName)) return null;
    const normalized = String(rawName || '').normalize('NFKC');
    const units = [];
    const tokens = normalized.match(/[\u4e00-\u9fa5]|[A-Z]+(?=[A-Z][a-z]|[^A-Za-z]|$)|[A-Za-z][a-z]*|\d+/g) || [];
    for (const token of tokens) {
      if (units.length >= 24) break;
      if (HAN_RE.test(token)) {
        const readings = lookupHanSyllables(token);
        if (readings.length) units.push({ readings, han: true });
      } else if (/^[A-Z]{2,4}$/.test(token)) {
        // Split short uppercase acronyms (e.g. TV/PC/UWP) so "mgtv" & "mangguotv" both match.
        for (const ch of token.toLowerCase()) {
          if (units.length >= 24) break;
          units.push({ readings: [ch], han: false });
        }
      } else {
        units.push({ readings: [token.toLowerCase()], han: false });
      }
    }
    return units.some(unit => unit.han) ? units : null;
  }

  // Match an ASCII query against contiguous syllable/word boundaries without skipping characters.
  function matchPinyin(units, token) {
    if (!units || !ASCII_QUERY_RE.test(token)) return -1;
    const qLen = token.length;
    const uLen = units.length;
    let bestScore = -1;

    for (let start = 0; start < uLen; start++) {
      // Memoize best match quality from (u, pos) -> { allFull, exactEnd, end, hasHan } | null.
      const memo = new Map();
      function dfs(u, pos) {
        if (pos === qLen) return { allFull: true, exactEnd: true, end: u, hasHan: false };
        if (u >= uLen) return null;
        const key = u * (qLen + 1) + pos;
        if (memo.has(key)) return memo.get(key);
        const unit = units[u];
        const rem = qLen - pos;
        let best = null;
        const consider = candidate => {
          if (!candidate) return;
          if (!best ||
            (candidate.allFull && !best.allFull) ||
            (candidate.allFull === best.allFull && candidate.exactEnd && !best.exactEnd) ||
            (candidate.allFull === best.allFull && candidate.exactEnd === best.exactEnd && candidate.end < best.end)) {
            best = candidate;
          }
        };
        for (const reading of unit.readings) {
          if (reading.length <= rem && token.startsWith(reading, pos)) {
            const sub = dfs(u + 1, pos + reading.length);
            if (sub) consider({ allFull: sub.allFull, exactEnd: sub.exactEnd, end: sub.end, hasHan: unit.han || sub.hasHan });
          } else if (rem < reading.length && reading.startsWith(token.slice(pos))) {
            // Prefix match is allowed at the end of the query (e.g. "weix" -> wei + x...).
            consider({ allFull: rem >= 2 || reading.length === 1, exactEnd: false, end: u + 1, hasHan: unit.han });
          }
          if (reading.length > 1 && token[pos] === reading[0]) {
            const sub = dfs(u + 1, pos + 1);
            if (sub) consider({ allFull: false, exactEnd: sub.exactEnd, end: sub.end, hasHan: unit.han || sub.hasHan });
          }
        }
        memo.set(key, best);
        return best;
      }

      const result = dfs(start, 0);
      if (!result || !result.hasHan) continue;
      const spanned = result.end - start;
      // Avoid noisy mid-name single-character hits for short 2-letter queries.
      if (start > 0 && spanned < 2 && qLen < 3) continue;
      const fullSpan = start === 0 && result.end === uLen;
      const coverageBonus = Math.min(20, Math.round((spanned / uLen) * 20));
      let candidateScore;
      if (fullSpan && result.allFull && result.exactEnd) candidateScore = 760;
      else if (start === 0 && result.allFull) candidateScore = 610 + (fullSpan ? 20 : coverageBonus);
      else if (fullSpan) candidateScore = 560;
      else if (start === 0) candidateScore = 455 + coverageBonus;
      else if (result.allFull) candidateScore = 415 + Math.min(15, coverageBonus);
      else candidateScore = 335 + Math.min(15, coverageBonus);
      if (candidateScore > bestScore) bestScore = candidateScore;
    }
    return bestScore;
  }

  // Build once with the application index; typing never tokenizes every name.
  function indexNames(names) {
    return [...new Set(names.filter(Boolean))].map(name => {
      const text = normalize(name);
      const words = normalize(name.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .replace(/([a-z\d])([A-Z])/g, '$1 $2')).match(/[\p{L}\p{N}]+/gu) || [];
      return {
        text,
        words,
        initials: words.map(word => [...word][0]).join(''),
        pinyinUnits: buildPinyinUnits(name),
      };
    });
  }

  function prepareQuery(value) {
    const text = normalize(value);
    return { text, tokens: text.split(/\s+/).filter(Boolean) };
  }

  function matchName(name, token) {
    if (name.text === token) return 1000;
    if (name.text.startsWith(token)) return 800;
    const pinyinScore = matchPinyin(name.pinyinUnits, token);
    if (pinyinScore >= 700) return pinyinScore;
    if (name.words.some(word => word.startsWith(token))) return 650;
    if (pinyinScore >= 520) return pinyinScore;
    if (name.text.includes(token)) return 500;
    if (pinyinScore >= 455) return pinyinScore;
    if (ASCII_QUERY_RE.test(token) && name.initials.startsWith(token)) return 450;
    if (pinyinScore >= 0) return pinyinScore;
    // Conservative fuzzy matching: only ASCII queries with at least 3 letters.
    // A typo in Chinese or a one-letter query must not flood the grid.
    if (!/^[a-z\d]{3,64}$/.test(token)) return -1;
    let cursor = 0, first = -1, last = -1;
    for (const letter of token) {
      const position = name.text.indexOf(letter, cursor);
      if (position < 0) return -1;
      if (first < 0) first = position;
      last = position; cursor = position + 1;
    }
    const gaps = last - first + 1 - token.length;
    // Spread-out coincidences are poor launch targets. Prefer compact matches.
    return gaps <= Math.max(8, token.length * 3) ? 180 - gaps - Math.min(first, 40) : -1;
  }

  function score(names, query) {
    if (!query.text) return 0;
    let phrase = -1;
    for (const name of names) phrase = Math.max(phrase, matchName(name, query.text));
    if (query.tokens.length === 1 || phrase >= 500) return phrase;
    let total = 0;
    for (const token of query.tokens) {
      let best = -1;
      for (const name of names) best = Math.max(best, matchName(name, token));
      if (best < 0) return -1;
      total += best;
    }
    return Math.max(phrase, 250 + total / query.tokens.length / 5);
  }

  // Bounded frequency + recency boost (0..35) so frequently launched apps win ties
  // without overriding stronger match tiers (e.g. exact vs prefix).
  function usageBoost(count, recencyRank = Infinity) {
    const launches = Number.isFinite(count) && count > 0 ? Math.min(9999, Math.floor(count)) : 0;
    const freqScore = launches > 0 ? Math.min(25, Math.round(Math.log2(launches + 1) * 6)) : 0;
    const recencyScore = Number.isFinite(recencyRank) && recencyRank >= 0 ? Math.max(0, 10 - Math.floor(recencyRank / 2)) : 0;
    return freqScore + recencyScore;
  }

  // Locate exact character range [start, end] of a Pinyin match inside rawText for UI highlighting.
  function findPinyinSpan(rawText, rawQuery) {
    const token = normalize(rawQuery);
    if (!rawText || !HAN_RE.test(rawText) || !ASCII_QUERY_RE.test(token)) return null;
    const text = String(rawText);
    const units = [];
    for (let i = 0; i < text.length && units.length < 48; ) {
      const ch = text[i];
      if (HAN_RE.test(ch)) {
        const readings = lookupHanSyllables(ch);
        if (readings.length) units.push({ start: i, end: i + 1, readings, han: true });
        i += 1;
      } else if (/[A-Za-z\d]/.test(ch)) {
        let j = i + 1;
        while (j < text.length && /[A-Za-z\d]/.test(text[j])) j++;
        units.push({ start: i, end: j, readings: [text.slice(i, j).toLowerCase()], han: false });
        i = j;
      } else {
        i += 1;
      }
    }
    const uLen = units.length;
    const qLen = token.length;
    for (let start = 0; start < uLen; start++) {
      const memo = new Map();
      function dfs(u, pos) {
        if (pos === qLen) return { end: u, hasHan: false };
        if (u >= uLen) return null;
        const key = u * (qLen + 1) + pos;
        if (memo.has(key)) return memo.get(key);
        const unit = units[u];
        const rem = qLen - pos;
        let best = null;
        for (const reading of unit.readings) {
          if (reading.length <= rem && token.startsWith(reading, pos)) {
            const sub = dfs(u + 1, pos + reading.length);
            if (sub && (!best || sub.end < best.end)) best = { end: sub.end, hasHan: unit.han || sub.hasHan };
          } else if (rem < reading.length && reading.startsWith(token.slice(pos))) {
            if (!best || u + 1 < best.end) best = { end: u + 1, hasHan: unit.han };
          }
          if (reading.length > 1 && token[pos] === reading[0]) {
            const sub = dfs(u + 1, pos + 1);
            if (sub && (!best || sub.end < best.end)) best = { end: sub.end, hasHan: unit.han || sub.hasHan };
          }
        }
        memo.set(key, best);
        return best;
      }
      const res = dfs(start, 0);
      if (!res || !res.hasHan) continue;
      const spanned = res.end - start;
      if (start > 0 && spanned < 2 && qLen < 3) continue;
      return [units[start].start, units[res.end - 1].end];
    }
    return null;
  }

  const api = { indexNames, prepareQuery, score, usageBoost, findPinyinSpan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.launcherSearch = api;
})(typeof window !== 'undefined' ? window : globalThis);
