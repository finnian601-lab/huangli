// 构建期脚本：用 lunar-javascript 预计算每日黄历数据，生成 ../data/almanac-data.js
// 小程序运行时不再依赖 lunar.js（436KB），只查这张表。
// 用法：node tools/build-data.js [起始年] [结束年]   默认 2026 2028
const fs = require('fs');
const path = require('path');
const { Solar, LunarUtil } = require('lunar-javascript');
const LUNAR_VERSION = require('lunar-javascript/package.json').version;

const START_YEAR = Number(process.argv[2] || '2026');
const END_YEAR = Number(process.argv[3] || '2028');
if (!Number.isInteger(START_YEAR) || !Number.isInteger(END_YEAR)
    || START_YEAR < 1 || END_YEAR > 9999 || START_YEAR > END_YEAR) {
  throw new RangeError('Year range must be ordered integers between 1 and 9999');
}

// 8卦方位名 → 描述（艮=东北 等），与 lunar 库一致
const DESC = LunarUtil.POSITION_DESC;

function pad(n) { return n < 10 ? '0' + n : '' + n; }

// 保留项目现有阳贵人方位表，本次历法修复不切换取法。
// 甲未(西南) 乙申(西南) 丙酉(正西) 丁亥(西北) 戊丑(东北) 己子(正北) 庚丑(东北) 辛寅(东北) 壬卯(正东) 癸巳(东南)
// 这不是直接输出库的 POSITION_YANG_GUI：庚位保留项目既有的东北。
const YANG_GUI_DESC = ['西南', '西南', '正西', '西北', '东北', '正北', '东北', '东北', '正东', '东南'];
// 依赖的 12 天神各自固定对应吉凶，字典只写入 metadata 一次。
const TIME_SHEN = LunarUtil.TIAN_SHEN.slice(1);
const TIME_SHEN_DICTIONARY = TIME_SHEN.map(function (name) {
  return [name, LunarUtil.TIAN_SHEN_TYPE_LUCK[LunarUtil.TIAN_SHEN_TYPE[name]]];
});

function buildDay(y, m, d) {
  const solar = Solar.fromYmd(y, m, d);
  const l = solar.getLunar();
  const dayGan = l.getDayGanIndex();   // 天干序 0-9
  const dayZhi = l.getDayZhiIndex();   // 地支序 0-11

  // 农历：库的月名本身已带「闰」前缀（如「闰五」），不要再手动加
  const lunarText = l.getMonthInChinese() + '月' + l.getDayInChinese();

  // 保留现有 POSITION_FU_2（甲己正北、乙庚西南、丙辛西北、丁壬东南、戊癸东北）。
  // 与库的 POSITION_FU 是两张不同表，生成物须明确记录，不依公众号样本切换。
  const fu = DESC[LunarUtil.POSITION_FU_2[dayGan + 1]];
  const cai = DESC[LunarUtil.POSITION_CAI[dayGan + 1]];
  const xi = DESC[LunarUtil.POSITION_XI[dayGan + 1]];
  const gui = YANG_GUI_DESC[dayGan];

  // getTimes() 覆盖同一民用日期 00:00 至 23:59 的 13 个时段。
  // 23 点仍属于当天日期，但库以次一干支日计算时干和时天神；早晚子必须分别保留。
  const times = l.getTimes();
  const timeSlots = times.map(function (t) {
    const code = TIME_SHEN.indexOf(t.getTianShen());
    if (code < 0 || TIME_SHEN_DICTIONARY[code][1] !== t.getTianShenLuck()) {
      throw new Error('Time TianShen/luck does not match the generated dictionary');
    }
    return code;
  });
  // 旧接口仍只表示早子至亥的 12 支吉时，不作为实际时间范围的展示依据。
  const jishi = times.slice(0, 12).filter(t => t.getTianShenLuck() === '吉').map(t => t.getZhi());

  // 值日天神黄黑道
  const luck = l.getDayTianShenLuck() === '吉' ? '黄道' : '黑道';

  return {
    l: lunarText,
    gz: [l.getYearInGanZhi(), l.getMonthInGanZhi(), l.getDayInGanZhi()],
    w: LunarUtil.WU_XING_ZHI[l.getDayZhi()],    // 日支五行（表按支名为键）
    c: l.getDayChongShengXiao(),            // 冲生肖
    s: l.getDaySha(),                       // 煞方
    yi: l.getDayYi(),
    ji: l.getDayJi(),
    f: [cai, fu, xi, gui],                  // 财神/福神(POSITION_FU_2)/喜神/项目阳贵表
    t: l.getDayTianShen(),                  // 值日天神
    tl: luck,
    zx: l.getZhiXing(),                     // 建除十二神
    ts: l.getDayPositionTai().replace(/\s+/g, '、'), // 胎神（库以空格分隔内外两段，改为顿号）
    js: jishi,
    timeSlots: timeSlots,
  };
}

const days = {};
const keys = [];
for (let y = START_YEAR; y <= END_YEAR; y++) {
  for (let m = 1; m <= 12; m++) {
    const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
    const dim = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
    for (let d = 1; d <= dim; d++) {
      const key = ('0000' + y).slice(-4) + '-' + pad(m) + '-' + pad(d);
      days[key] = buildDay(y, m, d);
      keys.push(key);
    }
  }
}

const metadata = {
  schemaVersion: 3,
  source: { name: 'lunar-javascript', version: LUNAR_VERSION, license: 'MIT' },
  timeSlotEncoding: {
    name: 'tianShenIndex0',
    positions: '00,01,03,05,07,09,11,13,15,17,19,21,23',
    dictionary: TIME_SHEN_DICTIONARY,
  },
  conventions: {
    timeZone: 'UTC+08:00',
    dateBoundary: '00:00',
    yearGanZhi: 'getYearInGanZhi / lunar new year',
    monthGanZhi: 'getMonthInGanZhi / solar-term calendar date',
    dayGanZhi: 'getDayInGanZhi / civil calendar date',
    timeSlots: 'getTimes / 13 civil-day slots / exact day changes at 23:00',
    fu: 'POSITION_FU_2',
    yangGui: YANG_GUI_DESC,
  },
};
const header = '// 本文件由 tools/build-data.js 生成，请勿手改；重新生成：node tools/build-data.js'
  + ' ' + START_YEAR + ' ' + END_YEAR + '\n'
  + '// 数据源：lunar-javascript ' + LUNAR_VERSION + '（MIT）；福神 POSITION_FU_2；阳贵保留项目表\n'
  + '// 北京时间民用日；年随春节、月随节令日期；00点早子与23点晚子分别计算时天神吉凶\n'
  + '// timeSlots：13个时段的天神序号（0起），按 metadata.timeSlotEncoding 解码\n'
  + 'module.exports = {\n'
  + '  range: ["' + keys[0] + '","' + keys[keys.length - 1] + '"],\n'
  + '  metadata: ' + JSON.stringify(metadata) + ',\n'
  + '  days: ';
const body = JSON.stringify(days);
const footer = '\n};\n';

const out = path.join(__dirname, '..', 'data', 'almanac-data.js');
fs.writeFileSync(out, header + body + footer, 'utf8');

const size = fs.statSync(out).size;
console.log('生成完成:', out);
console.log('天数:', keys.length, '| 范围:', keys[0], '→', keys[keys.length - 1]);
console.log('文件大小:', (size / 1024).toFixed(1) + ' KB');
console.log('样本 2026-09-17:', JSON.stringify(days['2026-09-17'], null, 0).slice(0, 500));
