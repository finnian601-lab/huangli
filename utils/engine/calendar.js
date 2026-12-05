// 黄历取数：优先查预计算数据（data/almanac-data.js，2026-2028），
// 窗口外自动降级为本地干支推算（排行/穿衣/文案仍可用）。
const ALMANAC = require('../../data/almanac-data.js');

const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];
const GANS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZHI_WUXING = ['水', '土', '木', '木', '土', '火', '火', '土', '金', '金', '土', '水'];
// 日历日期统一使用北京时间（UTC+8），不随设备所在时区改变。
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

// 格里历 → 儒略日数（proleptic Gregorian）
function gregorianToJdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy
    + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

// 干支纪日锚点：1949-10-01 为甲子日
const JDN_JIAZI = gregorianToJdn(1949, 10, 1);

function dayGzIndex(y, m, d) {
  let x = (gregorianToJdn(y, m, d) - JDN_JIAZI) % 60;
  if (x < 0) x += 60;
  return x;
}

function pad(n) { return n < 10 ? '0' + n : '' + n; }

function dateKeyOf(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new RangeError('dateKeyOf requires a valid Date');
  }
  const bj = new Date(date.getTime() + BEIJING_OFFSET_MS);
  const year = bj.getUTCFullYear();
  if (!Number.isInteger(year) || year < 1 || year > 9999) throw new RangeError('Date year must be between 0001 and 9999');
  return ('0000' + year).slice(-4) + '-' + pad(bj.getUTCMonth() + 1) + '-' + pad(bj.getUTCDate());
}

function parseDateKey(dateKey) {
  if (typeof dateKey !== 'string' || dateKey.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new RangeError('Date key must have the form YYYY-MM-DD');
  }
  const y = +dateKey.slice(0, 4), m = +dateKey.slice(5, 7), d = +dateKey.slice(8, 10);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > dim[m - 1]) {
    throw new RangeError('Date key must be a valid Gregorian date');
  }
  return { y: y, m: m, d: d };
}

// 每天只保存 13 个天神序号；固定时间范围和支序由位置恢复，名称/吉凶字典只存一份。
function decodeTimeSlots(codes) {
  const dict = ALMANAC.metadata.timeSlotEncoding.dictionary;
  return codes.map(function (code, i) {
    const start = i === 0 ? 0 : i * 2 - 1;
    const end = i === 0 ? 0 : i === 12 ? 23 : i * 2;
    return {
      key: pad(start), zhi: ZHI[i % 12],
      range: pad(start) + ':00-' + pad(end) + ':59',
      tianShen: dict[code][0], luck: dict[code][1],
    };
  });
}

function getAlmanac(dateKey) {
  const parts = parseDateKey(dateKey);
  const y = parts.y, m = parts.m, d = parts.d;
  const gzIdx = dayGzIndex(y, m, d);
  const dayGanIdx = gzIdx % 10;
  const dayZhiIdx = gzIdx % 12;
  const rec = ALMANAC.days[dateKey];

  const base = {
    dateKey,
    year: y, month: m, day: d,
    weekday: '星期' + WEEK_CN[(gregorianToJdn(y, m, d) + 1) % 7],
    dayGan: GANS[dayGanIdx],
    dayGz: GANS[dayGanIdx] + ZHI[dayZhiIdx],
    dayZhiIdx,
    dayZhi: ZHI[dayZhiIdx],
    dayWuxing: ZHI_WUXING[dayZhiIdx],
  };

  if (!rec) {
    // 窗口外降级：只保证干支/五行，传统黄历栏目缺省
    return Object.assign(base, { inWindow: false });
  }

  const timeSlots = decodeTimeSlots(rec.timeSlots);
  return Object.assign(base, {
    inWindow: true,
    lunar: rec.l,
    yearGz: rec.gz[0],
    monthGz: rec.gz[1],
    dayGz: rec.gz[2],
    chong: rec.c,
    sha: rec.s,
    chongDesc: ZHI[dayZhiIdx] + '日冲' + rec.c,
    yi: rec.yi,
    ji: rec.ji,
    positions: [
      { name: '财神', dir: rec.f[0] },
      { name: '福神', dir: rec.f[1] },
      { name: '喜神', dir: rec.f[2] },
      { name: '贵人', dir: rec.f[3] },
    ],
    tianShen: rec.t,
    tianShenLuck: rec.tl,
    zhiXing: rec.zx,
    taiShen: rec.ts,
    // 同一民用日期的早子与晚子是独立时段，不能用早子吉凶覆盖 23 点。
    // rec.js 只保留历史 12 支接口；展示从 13 个完整时间段筛选。
    timeSlots: timeSlots,
    jishi: timeSlots.filter(function (slot) { return slot.luck === '吉'; }).map(function (slot) {
      return { key: slot.key, zhi: slot.zhi, range: slot.range };
    }),
    // 幸运数字：日五行河图数（水1,6 / 火2,7 / 木3,8 / 金4,9 / 土5,10）
    luckyNums: { '水': [1, 6], '火': [2, 7], '木': [3, 8], '金': [4, 9], '土': [5, 10] }[base.dayWuxing],
  });
}

module.exports = {
  dateKeyOf,
  getAlmanac,
  dayGzIndex,
  gregorianToJdn,
  GANS,
  ZHI,
};
