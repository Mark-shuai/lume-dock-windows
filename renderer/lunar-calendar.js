// Zero-bloat offline Chinese Lunar Calendar & Festival engine powered by Intl zh-CN-u-ca-chinese.
// Works in both Browser (window.lumeCalendar) and Node (module.exports) for unit testing.
(function (root) {
  const LUNAR_DAYS = [
    '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
    '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
    '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
  ];

  const SOLAR_FESTIVALS = {
    '1-1': '元旦',
    '2-14': '情人节',
    '3-8': '妇女节',
    '5-1': '劳动节',
    '6-1': '儿童节',
    '10-1': '国庆',
    '12-25': '圣诞',
  };

  const LUNAR_FESTIVALS = {
    '正月-1': '春节',
    '正月-15': '元宵',
    '二月-2': '龙抬头',
    '五月-5': '端午',
    '七月-7': '七夕',
    '七月-15': '中元',
    '八月-15': '中秋',
    '九月-9': '重阳',
    '腊月-8': '腊八',
    '腊月-23': '小年',
  };

  let chineseFmt = null;
  try {
    chineseFmt = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    chineseFmt = null;
  }

  function parseChineseParts(date) {
    if (!chineseFmt) return null;
    try {
      const parts = chineseFmt.formatToParts(date);
      let yearName = '';
      let month = '';
      let dayNum = 0;
      for (const p of parts) {
        if (p.type === 'yearName') yearName = p.value;
        else if (p.type === 'month') month = p.value;
        else if (p.type === 'day') dayNum = parseInt(p.value, 10) || 0;
      }
      if (!month || dayNum < 1 || dayNum > 30) return null;
      return { yearName, month, dayNum, dayText: LUNAR_DAYS[dayNum] || String(dayNum) };
    } catch {
      return null;
    }
  }

  function getLunarInfo(date) {
    const d = date instanceof Date ? date : new Date(date);
    const info = parseChineseParts(d);
    const solarKey = `${d.getMonth() + 1}-${d.getDate()}`;
    const solarFestival = SOLAR_FESTIVALS[solarKey] || '';
    if (!info) {
      return {
        yearName: '',
        month: '',
        dayNum: 0,
        dayText: '',
        festival: solarFestival,
        subLabel: solarFestival,
        isFestival: Boolean(solarFestival),
      };
    }
    let lunarFestival = LUNAR_FESTIVALS[`${info.month}-${info.dayNum}`] || '';
    if (!lunarFestival && info.month === '腊月' && info.dayNum >= 29) {
      const tomorrow = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12);
      const next = parseChineseParts(tomorrow);
      if (next && next.month === '正月' && next.dayNum === 1) {
        lunarFestival = '除夕';
      }
    }
    const festival = lunarFestival || solarFestival;
    const subLabel = festival || (info.dayNum === 1 ? info.month : info.dayText);
    return {
      yearName: info.yearName,
      month: info.month,
      dayNum: info.dayNum,
      dayText: info.dayText,
      festival,
      subLabel,
      isFestival: Boolean(festival),
    };
  }

  function buildMonthGrid(year, monthIndex, today = new Date()) {
    const first = new Date(year, monthIndex, 1, 12);
    // Monday-first week layout (0=Mon .. 6=Sun)
    const startOffset = (first.getDay() + 6) % 7;
    const gridStart = new Date(year, monthIndex, 1 - startOffset, 12);
    const todayY = today.getFullYear();
    const todayM = today.getMonth();
    const todayD = today.getDate();
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i, 12);
      const inMonth = cellDate.getMonth() === monthIndex;
      const isToday = cellDate.getFullYear() === todayY && cellDate.getMonth() === todayM && cellDate.getDate() === todayD;
      const dow = cellDate.getDay();
      const isWeekend = dow === 0 || dow === 6;
      const lunar = getLunarInfo(cellDate);
      cells.push({
        year: cellDate.getFullYear(),
        month: cellDate.getMonth(),
        day: cellDate.getDate(),
        inMonth,
        isToday,
        isWeekend,
        lunar,
      });
    }
    return { year, monthIndex, cells };
  }

  const api = { getLunarInfo, buildMonthGrid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.lumeCalendar = api;
})(typeof window !== 'undefined' ? window : globalThis);
