// Legacy compatibility only: old sample matches are not the v1 rule specification.
// 引擎校验：以 2026-09-17 公众号原文（雲臥三更仙夢醒）为基准逐项对照，
// 外加 1096 天本地干支公式与预计算表的一致性断言。
// 用法：node tools/verify.js
const content = require('../utils/engine/content.js');
const calendar = require('../utils/engine/calendar.js');
const DATA = require('../data/almanac-data.js');

let pass = 0, fail = 0, deltas = 0;
function check(name, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a === e) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + '\n      期望: ' + e + '\n      实际: ' + a); }
}
function note(name, msg) { deltas++; console.log('  △ ' + name + '：' + msg); }

console.log('===== 一、2026-09-17 黄历对照 =====');
const day = content.getDay('2026-09-17', 'legacy');
const a = day.almanac;
check('农历', a.lunar, '八月初七');
check('年月日干支', [a.yearGz, a.monthGz, a.dayGz], ['丙午', '丁酉', '甲午']);
check('日五行', a.dayWuxing, '火');
check('冲生肖', a.chong, '鼠');
check('煞方', a.sha, '北');
check('宜', a.yi, ['嫁娶', '祭祀', '理发', '进人口', '作灶', '移柩', '冠笄', '会亲友']);
check('忌', a.ji, ['开仓', '出货财', '伐木', '纳畜', '开市', '上梁', '盖屋', '破土', '启钻', '栽种']);
check('财神方位', a.positions[0].dir, '东北');
check('福神方位（五合局表·公众号现行口径）', a.positions[1].dir, '正北');
check('喜神方位', a.positions[2].dir, '东北');
check('贵人方位（阳贵·甲未西南）', a.positions[3].dir, '西南');
note('第四方位', '样本为"生门·东南"（奇门概念，本产品未实现），以"贵人"（阳贵方位）替代');
note('福神方位', '9/17 该篇写「东南」，属《玉匣记》逐干表；公众号 2026-11 起 8 天样本全部为五合局表（甲→正北），本产品从现行口径');
check('值日星神', [a.tianShen, a.tianShenLuck], ['金匮', '黄道']);
check('建除十二神', a.zhiXing, '收');
check('胎神', a.taiShen, '占门碓、房内北');
check('吉时', a.jishi.map(function (j) { return j.zhi; }), ['子', '丑', '卯', '午', '申', '酉']);
check('早子时起止（民用日内）', a.jishi[0].range, '00:00-00:59');
note('幸运数字', '样本为 2、3（来源规则未知），本产品采用日五行河图数（火→2、7）');

console.log('===== 二、2026-09-17 生肖排行对照 =====');
const expectOrder = ['未羊', '寅虎', '戌狗', '亥猪', '辰龙', '巳蛇', '酉鸡', '申猴', '午马', '卯兔', '丑牛', '子鼠'];
check('NO.1-12 顺序', day.rank.map(function (r) { return r.zhi + r.zodiac; }), expectOrder);
const expectSS = { '未': '正官', '寅': '比肩', '戌': '七杀', '亥': '食神', '辰': '七杀', '巳': '偏印', '酉': '正财', '申': '偏财', '午': '正印', '卯': '劫财', '丑': '正官', '子': '伤官' };
check('十二生肖十神', day.rank.map(function (r) { return expectSS[r.zhi] === r.shiShen; }).every(Boolean), true);
check('特吉分组', day.groups[0].items.map(function (i) { return i.zodiac; }), ['羊', '虎', '狗']);
check('次吉分组', day.groups[1].items.map(function (i) { return i.zodiac; }), ['猪', '龙', '蛇']);
check('平分组', day.groups[2].items.map(function (i) { return i.zodiac; }), ['鸡', '猴', '马']);
check('带衰分组（恒3人，午马自刑归平组）', day.groups[3].items.map(function (i) { return i.zodiac; }), ['兔', '牛', '鼠']);
const byName = {};
day.rank.forEach(function (r) { byName[r.zodiac] = r; });
check('未羊星曜行', byName['羊'].starLine, '正官主事，「六合」吉星入命');
check('酉鸡星曜行', byName['鸡'].starLine, '正财主事，「红鸾」桃花入命');
check('卯兔星曜行', byName['兔'].starLine, '劫财主事，「天喜」桃花入命、卯午相破');
check('午马星曜行', byName['马'].starLine, '正印主事，午午自刑');
check('丑牛星曜行', byName['牛'].starLine, '正官主事，「犯害」衰星入命、「咸池」桃花入命');
check('巳蛇星曜行', byName['蛇'].starLine, '偏印主事，「咸池」桃花入命');
check('子鼠星曜行', byName['鼠'].starLine, '伤官主事，「犯冲」衰星入命');

console.log('===== 三、穿衣指南对照（火日） =====');
const d = day.dress;
check('贵人色系（土）', d[0].colors.map(function (c) { return c.name; }), ['黄色', '咖啡', '棕色', '卡其', '褐色']);
check('合作色系（火）', d[1].colors.map(function (c) { return c.name; }), ['红色', '粉色', '橙色', '紫色', '花色']);
check('招财色系（水）', d[2].colors.map(function (c) { return c.name; }), ['黑色', '蓝色', '灰色']);
check('消耗色系（木）', d[3].colors.map(function (c) { return c.name; }), ['绿色', '青色', '翠色', '浅绿']);
check('不利色系（金）', d[4].colors.map(function (c) { return c.name; }), ['白色', '银色', '杏色', '乳白']);

console.log('===== 四、2026-11 审计修复回归 =====');
// 卦象：原「按日推一卦」算法与原文样本全部不符，已下线（content.getDay 不再返回 gua）
check('每日卦象已下线', typeof day.gua, 'undefined');
// 吉时：库的 getTimes() 第 13 项是次日的「晚子时」，曾导致子时重复出现
check('旧12支记录·2026-08-01', DATA.days['2026-08-01'].js, ['寅', '卯', '巳', '申', '戌', '亥']);
check('旧12支记录·2026-02-15', DATA.days['2026-02-15'].js, ['子', '丑', '辰', '巳', '未', '戌']);
let dupJi = 0, maxJi = 0;
for (const key in DATA.days) {
  const js = DATA.days[key].js;
  maxJi = Math.max(maxJi, js.length);
  if (js.length !== js.filter(function (z, i) { return js.indexOf(z) === i; }).length) dupJi++;
}
check('历史12支数组无重复（不约束新的13时段接口）', dupJi, 0);
check('历史12支数组 ≤ 6 个（不约束新的13时段接口）', maxJi <= 6, true);
// 闰月：库的月名自带「闰」，曾重复成「闰闰五月」
check('闰月显示·2028-06-23', content.getDay('2028-06-23', 'legacy').almanac.lunar, '闰五月初一');
check('闰月显示·2028-07-21', content.getDay('2028-07-21', 'legacy').almanac.lunar, '闰五月廿九');
// 贵人方位：权威阳贵表（阳贵起于子顺行），与公众号 8 天样本、转载样本逐日核对
const guiOf = function (key) { return content.getDay(key, 'legacy').almanac.positions[3].dir; };
check('贵人·2026-02-15 庚申（东北）', guiOf('2026-02-15'), '东北');
check('贵人·2026-03-23 丙申（正西）', guiOf('2026-03-23'), '正西');
check('贵人·2026-08-01 丁未（西北）', guiOf('2026-08-01'), '西北');
check('贵人·2026-02-14 己未（正北）', guiOf('2026-02-14'), '正北');
check('贵人·2026-11-21 己亥（公众号原文 正北）', guiOf('2026-11-21'), '正北');
check('贵人·2026-11-24 壬寅（公众号原文 正东）', guiOf('2026-11-24'), '正东');
check('贵人·2026-11-25 癸卯（公众号原文 东南）', guiOf('2026-11-25'), '东南');
// 福神方位：五合局表，公众号 2026-11 连续 8 天覆盖丙丁戊己庚辛壬癸八个天干
const fuExpect = { '2026-11-18': '西北', '2026-11-19': '东南', '2026-11-20': '东北', '2026-11-21': '正北', '2026-11-22': '西南', '2026-11-23': '西北', '2026-11-24': '东南', '2026-11-25': '东北' };
let fuBad = 0;
Object.keys(fuExpect).forEach(function (k) { if (content.getDay(k, 'legacy').almanac.positions[1].dir !== fuExpect[k]) fuBad++; });
check('福神·公众号 8 天全中', fuBad, 0);
// 胎神分隔（原文「仓库厕、房内东」）
check('胎神·2026-08-01', content.getDay('2026-08-01', 'legacy').almanac.taiShen, '仓库厕、房内东');

console.log('===== 五、1096 天干支公式一致性 =====');
let bad = 0, total = 0;
const GZ = [];
for (let i = 0; i < 60; i++) {
  const g = '甲乙丙丁戊己庚辛壬癸'[i % 10], z = '子丑寅卯辰巳午未申酉戌亥'[i % 12];
  GZ.push(g + z);
}
for (const key in DATA.days) {
  total++;
  const p = key.split('-').map(Number);
  const rec = DATA.days[key];
  if (GZ[calendar.dayGzIndex(p[0], p[1], p[2])] !== rec.gz[2]) bad++;
}
check('本地干支公式 vs 预计算表（' + total + ' 天）', bad, 0);

console.log('===== 六、文案抽查 =====');
day.rank.forEach(function (r) {
  if (!r.text || r.text.length < 20) { fail++; console.log('  ✗ ' + r.zodiac + ' 文案过短: ' + r.text); }
});
console.log('  ✓ 12 生肖文案均生成（示例·羊）: ' + byName['羊'].text);
console.log('  ✓ 每日金句: ' + day.quote);

console.log('===== 七、多日样本分组回归（7 个日期，来源：chinaqchp 转载+公众号原文）=====');
// 分组规则（特吉=合局3人；带衰=负关系补足3人，补位=冲煞后一位）在多日样本上的稳定性
const SAMPLES = [
  { date: '2026-01-07', top: ['牛','鸡','猴'], low: ['鼠','虎','猪'] },
  { date: '2026-02-12', top: ['猴','牛','鸡'], low: ['鼠','虎','猪'] },
  { date: '2026-02-14', top: ['马','兔','猪'], low: ['狗','鼠','牛'] },
  { date: '2026-02-15', top: ['鼠','蛇','龙'], low: ['兔','猪','虎'] },
  { date: '2026-03-23', top: ['鼠','蛇','龙'], low: ['兔','猪','虎'] },
  { date: '2026-08-01', top: ['马','兔','猪'], low: ['狗','鼠','牛'] },
];
function setEq(a, b) { return a.slice().sort().join('') === b.slice().sort().join(''); }
SAMPLES.forEach(function (s) {
  const d = content.getDay(s.date, 'legacy');
  const topGot = d.groups[0].items.map(function (i) { return i.zodiac; });
  const lowGot = d.groups[3].items.map(function (i) { return i.zodiac; });
  if (setEq(topGot, s.top)) { pass++; console.log('  ✓ ' + s.date + ' 特吉=' + s.top.join('')); }
  else { fail++; console.log('  ✗ ' + s.date + ' 特吉，期望 ' + s.top.join('') + '，实际 ' + topGot.join(',')); }
  if (setEq(lowGot, s.low)) { pass++; console.log('  ✓ ' + s.date + ' 带衰=' + s.low.join('')); }
  else { fail++; console.log('  ✗ ' + s.date + ' 带衰，期望 ' + s.low.join('') + '，实际 ' + lowGot.join(',')); }
  if (lowGot.length === 3) { pass++; console.log('  ✓ ' + s.date + ' 带衰恒3人'); }
  else { fail++; console.log('  ✗ ' + s.date + ' 带衰非3人: ' + lowGot.length); }
  if (topGot.length === 3) { pass++; console.log('  ✓ ' + s.date + ' 特吉恒3人'); }
  else { fail++; console.log('  ✗ ' + s.date + ' 特吉非3人: ' + topGot.length); }
});

console.log('\n===== 结果：通过 ' + pass + ' ｜ 失败 ' + fail + ' ｜ 已声明差异 ' + deltas + ' =====');
process.exit(fail ? 1 : 0);
