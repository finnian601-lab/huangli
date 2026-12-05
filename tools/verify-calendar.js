// 历法行为回归：北京时间边界、严格日期、窗口降级、13 时段与依赖实际行为。
// 用法：node tools/verify-calendar.js；不将公众号文案作为历法正确性的依据。
const assert = require('assert');
const path = require('path');
const childProcess = require('child_process');
const { Solar, LunarUtil } = require('lunar-javascript');
const libraryVersion = require('lunar-javascript/package.json').version;
const calendar = require('../utils/engine/calendar.js');
const DATA = require('../data/almanac-data.js');

let checks = 0;
function check(name, run) {
  run();
  checks++;
  console.log('PASS ' + name);
}
function minuteOf(hm) { return +hm.slice(0, 2) * 60 + +hm.slice(3); }

check('dependency and generated metadata', function () {
  assert.strictEqual(libraryVersion, '1.7.7');
  assert.strictEqual(DATA.metadata.source.version, libraryVersion);
  assert.strictEqual(DATA.metadata.schemaVersion, 3);
  assert.strictEqual(DATA.metadata.timeSlotEncoding.name, 'tianShenIndex0');
  assert.strictEqual(DATA.metadata.timeSlotEncoding.dictionary.length, 12);
  DATA.metadata.timeSlotEncoding.dictionary.forEach(function (entry, i) {
    assert.strictEqual(entry[0], LunarUtil.TIAN_SHEN[i + 1]);
    assert.strictEqual(entry[1], LunarUtil.TIAN_SHEN_TYPE_LUCK[LunarUtil.TIAN_SHEN_TYPE[entry[0]]]);
  });
  assert.strictEqual(DATA.metadata.conventions.timeZone, 'UTC+08:00');
  assert.strictEqual(DATA.metadata.conventions.fu, 'POSITION_FU_2');
  assert.deepStrictEqual(DATA.range, ['2026-01-01', '2028-12-31']);
});

check('invalid calendar dates fail explicitly', function () {
  [undefined, null, {}, [], '', '2026-2-01', '2026-02-1', '2026-11-25\n',
    '2026-02-29', '2028-02-30', '1900-02-29', '2026-04-31', '2026-00-01',
    '2026-13-01', '2026-01-00', '0000-01-01', '10000-01-01', '2026-11-25T00:00:00+08:00']
    .forEach(function (key) { assert.throws(function () { calendar.getAlmanac(key); }, RangeError); });
  [new Date(NaN), null, '2026-11-25', new Date(8640000000000000)]
    .forEach(function (date) { assert.throws(function () { calendar.dateKeyOf(date); }, RangeError); });
  assert.strictEqual(calendar.getAlmanac('2000-02-29').dateKey, '2000-02-29');
  assert.strictEqual(calendar.getAlmanac('0099-01-01').weekday, '星期四');
});

check('same instant has the same Beijing date in three host timezones', function () {
  const cases = [
    ['2026-11-24T15:59:59.999Z', '2026-11-24'],
    ['2026-11-24T16:00:00.000Z', '2026-11-25'],
    ['2026-11-25T15:00:00.000Z', '2026-11-25'],
    ['2026-11-25T16:00:00.000Z', '2026-11-26'],
    ['2026-12-31T16:00:00.000Z', '2027-01-01'],
    ['2028-02-28T16:00:00.000Z', '2028-02-29'],
  ];
  const modulePath = path.resolve(__dirname, '../utils/engine/calendar.js');
  const script = 'const c=require(' + JSON.stringify(modulePath) + ');'
    + 'const cases=' + JSON.stringify(cases) + ';'
    + 'console.log(JSON.stringify({offset:new Date(cases[0][0]).getTimezoneOffset(),'
    + 'keys:cases.map(x=>c.dateKeyOf(new Date(x[0]))),weekday:c.getAlmanac("2026-11-25").weekday}));';
  const offsets = [];
  ['UTC', 'Asia/Shanghai', 'America/New_York'].forEach(function (tz) {
    const result = JSON.parse(childProcess.execFileSync(process.execPath, ['-e', script], {
      env: Object.assign({}, process.env, { TZ: tz }), encoding: 'utf8', windowsHide: true,
    }));
    assert.deepStrictEqual(result.keys, cases.map(function (x) { return x[1]; }), tz);
    assert.strictEqual(result.weekday, '星期三', tz);
    offsets.push(result.offset);
  });
  // 确认子进程确实运行在不同宿主时区，而非只换了无效环境变量。
  assert.strictEqual(new Set(offsets).size, 3);
});

check('out-of-window dates preserve complete daily Ganzhi', function () {
  ['2025-12-31', '2029-01-01', '2032-02-29'].forEach(function (key) {
    const parts = key.split('-').map(Number);
    const expected = Solar.fromYmd(parts[0], parts[1], parts[2]).getLunar();
    const got = calendar.getAlmanac(key);
    assert.strictEqual(got.inWindow, false);
    assert.strictEqual(got.dayGz, expected.getDayInGanZhi(), key);
    assert.strictEqual(got.dayGan + got.dayZhi, got.dayGz, key);
    assert.strictEqual(got.dayWuxing, LunarUtil.WU_XING_ZHI[expected.getDayZhi()], key);
    assert.strictEqual(typeof got.lunar, 'undefined');
    assert.strictEqual(typeof got.jishi, 'undefined');
  });
});

check('1096 days preserve calendar fields and independently cover all 1440 minutes', function () {
  const keys = Object.keys(DATA.days).sort();
  assert.strictEqual(keys.length, 1096);
  const gui = ['西南', '西南', '正西', '西北', '东北', '正北', '东北', '东北', '正东', '东南'];
  let previousJdn;
  let splitLuckDays = 0, bothZiGoodDays = 0;
  keys.forEach(function (key) {
    const parts = key.split('-').map(Number);
    const solar = Solar.fromYmd(parts[0], parts[1], parts[2]);
    const l = solar.getLunar(), rec = DATA.days[key], got = calendar.getAlmanac(key);
    const jdn = calendar.gregorianToJdn(parts[0], parts[1], parts[2]);
    if (typeof previousJdn === 'number') assert.strictEqual(jdn, previousJdn + 1, key);
    previousJdn = jdn;
    assert.strictEqual(got.inWindow, true, key);
    assert.strictEqual(got.weekday, '星期' + solar.getWeekInChinese(), key);
    assert.strictEqual(got.dayGan + got.dayZhi, l.getDayInGanZhi(), key);
    assert.strictEqual(got.dayGz, l.getDayInGanZhi(), key);
    assert.deepStrictEqual(rec.gz, [l.getYearInGanZhi(), l.getMonthInGanZhi(), l.getDayInGanZhi()], key);
    assert.strictEqual(rec.l, l.getMonthInChinese() + '月' + l.getDayInChinese(), key);
    assert.strictEqual(rec.w, LunarUtil.WU_XING_ZHI[l.getDayZhi()], key);
    assert.strictEqual(rec.c, l.getDayChongShengXiao(), key);
    assert.strictEqual(rec.s, l.getDaySha(), key);
    assert.deepStrictEqual(rec.yi, l.getDayYi(), key);
    assert.deepStrictEqual(rec.ji, l.getDayJi(), key);
    assert.deepStrictEqual(rec.f, [l.getDayPositionCaiDesc(), l.getDayPositionFuDesc(2),
      l.getDayPositionXiDesc(), gui[l.getDayGanIndex()]], key);
    assert.strictEqual(rec.t, l.getDayTianShen(), key);
    assert.strictEqual(rec.tl, l.getDayTianShenLuck() === '吉' ? '黄道' : '黑道', key);
    assert.strictEqual(rec.zx, l.getZhiXing(), key);
    assert.strictEqual(rec.ts, l.getDayPositionTai().replace(/\s+/g, '、'), key);

    const times = l.getTimes();
    assert.strictEqual(times.length, 13, key);
    assert.strictEqual(rec.timeSlots.length, 13, key);
    assert.strictEqual(got.timeSlots.length, 13, key);
    assert.strictEqual(new Set(got.timeSlots.map(function (x) { return x.key; })).size, 13, key);
    rec.timeSlots.forEach(function (code, i) {
      assert.ok(Number.isInteger(code) && code >= 0 && code < 12, key);
      assert.strictEqual(LunarUtil.TIAN_SHEN[code + 1], times[i].getTianShen(), key);
    });
    let nextMinute = 0;
    got.timeSlots.forEach(function (slot, i) {
      const t = times[i];
      assert.strictEqual(slot.zhi, t.getZhi(), key);
      assert.strictEqual(slot.range, t.getMinHm() + '-' + t.getMaxHm(), key);
      assert.strictEqual(slot.tianShen, t.getTianShen(), key);
      assert.strictEqual(slot.luck, t.getTianShenLuck(), key);
      const bounds = slot.range.split('-');
      assert.strictEqual(minuteOf(bounds[0]), nextMinute, key);
      nextMinute = minuteOf(bounds[1]) + 1;
      // 另从公历时刻入口检查该时段首尾，防止只复制 getTimes 的错误切片。
      bounds.forEach(function (hm) {
        const at = Solar.fromYmdHms(parts[0], parts[1], parts[2], +hm.slice(0, 2), +hm.slice(3), 0).getLunar();
        assert.strictEqual(slot.tianShen, at.getTimeTianShen(), key + ' ' + hm);
        assert.strictEqual(slot.luck, at.getTimeTianShenLuck(), key + ' ' + hm);
      });
    });
    assert.strictEqual(nextMinute, 1440, key);
    assert.deepStrictEqual(rec.js, times.slice(0, 12).filter(function (t) { return t.getTianShenLuck() === '吉'; })
      .map(function (t) { return t.getZhi(); }), key);
    assert.deepStrictEqual(got.jishi, got.timeSlots.filter(function (x) { return x.luck === '吉'; })
      .map(function (x) { return { key: x.key, zhi: x.zhi, range: x.range }; }), key);
    if (got.timeSlots[0].luck !== got.timeSlots[12].luck) splitLuckDays++;
    if (got.timeSlots[0].luck === '吉' && got.timeSlots[12].luck === '吉') bothZiGoodDays++;
  });
  assert.ok(splitLuckDays > 0);
  assert.ok(bothZiGoodDays > 0);
  console.log('  early/late Zi with different luck: ' + splitLuckDays + '; both good: ' + bothZiGoodDays);
});

check('2026-11-25 early Zi is good, late Zi is bad and excluded from displayed good slots', function () {
  const day = calendar.getAlmanac('2026-11-25');
  assert.deepStrictEqual(day.timeSlots[0], {
    key: '00', zhi: '子', range: '00:00-00:59', tianShen: '司命', luck: '吉',
  });
  assert.deepStrictEqual(day.timeSlots[12], {
    key: '23', zhi: '子', range: '23:00-23:59', tianShen: '天牢', luck: '凶',
  });
  assert.ok(day.jishi.some(function (x) { return x.key === '00'; }));
  assert.ok(!day.jishi.some(function (x) { return x.key === '23'; }));
  assert.ok(day.jishi.every(function (x) { return x.range !== '23:00-00:59'; }));
});

console.log('Calendar verification complete: ' + checks + ' groups passed.');
