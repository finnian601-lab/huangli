'use strict';

// Read-only verification of the versioned fact API. No old presentation quota,
// public wording, reference-article rank, or generated data file is overwritten.
const assert = require('assert');
const { RULE_VERSION, buildFacts } = require('../utils/engine/zodiac-v1');
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const ZODIAC = '鼠牛虎兔龙蛇马羊猴鸡狗猪';
const RELATIONS = ['liuhe', 'sanhe', 'chong', 'xing', 'hai', 'po', 'self', 'same'];
const STATES = ['supportive', 'mixed', 'steady', 'caution'];
const KEYS = ['branch', 'zhi', 'zodiac', 'emoji', 'shiShen', 'state', 'relations',
  'primaryRelation', 'peachTags', 'void'].sort();

// Independent day-by-day fixtures, expressed as branch names rather than the
// implementation's numeric partner arrays and group predicates.
const RELATION_FIXTURES = [
  { liuhe: '丑', sanhe: '申辰', chong: '午', xing: '卯', hai: '未', po: '酉', self: '', same: '子' },
  { liuhe: '子', sanhe: '巳酉', chong: '未', xing: '戌未', hai: '午', po: '辰', self: '', same: '丑' },
  { liuhe: '亥', sanhe: '午戌', chong: '申', xing: '巳申', hai: '巳', po: '亥', self: '', same: '寅' },
  { liuhe: '戌', sanhe: '亥未', chong: '酉', xing: '子', hai: '辰', po: '午', self: '', same: '卯' },
  { liuhe: '酉', sanhe: '申子', chong: '戌', xing: '', hai: '卯', po: '丑', self: '辰', same: '辰' },
  { liuhe: '申', sanhe: '酉丑', chong: '亥', xing: '寅申', hai: '寅', po: '申', self: '', same: '巳' },
  { liuhe: '未', sanhe: '寅戌', chong: '子', xing: '', hai: '丑', po: '卯', self: '午', same: '午' },
  { liuhe: '午', sanhe: '亥卯', chong: '丑', xing: '丑戌', hai: '子', po: '戌', self: '', same: '未' },
  { liuhe: '巳', sanhe: '子辰', chong: '寅', xing: '寅巳', hai: '亥', po: '巳', self: '', same: '申' },
  { liuhe: '辰', sanhe: '巳丑', chong: '卯', xing: '', hai: '戌', po: '子', self: '酉', same: '酉' },
  { liuhe: '卯', sanhe: '寅午', chong: '辰', xing: '丑未', hai: '酉', po: '未', self: '', same: '戌' },
  { liuhe: '寅', sanhe: '卯未', chong: '巳', xing: '', hai: '申', po: '寅', self: '亥', same: '亥' },
];
// These explicitly locate every member, including neutral same/self cases and
// mixed combinations; they do not infer the expected state using stateOf's logic.
const STATE_FIXTURES = [
  { supportive: '牛龙猴', mixed: '', caution: '兔马羊鸡', steady: '鼠虎蛇狗猪' },
  { supportive: '鼠蛇鸡', mixed: '', caution: '龙马羊狗', steady: '牛虎兔猴猪' },
  { supportive: '马狗', mixed: '猪', caution: '蛇猴', steady: '鼠牛虎兔龙羊鸡' },
  { supportive: '羊狗猪', mixed: '', caution: '鼠龙马鸡', steady: '牛虎兔蛇猴' },
  { supportive: '鼠猴鸡', mixed: '', caution: '牛兔狗', steady: '虎龙蛇马羊猪' },
  { supportive: '牛鸡', mixed: '猴', caution: '虎猪', steady: '鼠兔龙蛇马羊狗' },
  { supportive: '虎羊狗', mixed: '', caution: '鼠牛兔', steady: '龙蛇马猴鸡猪' },
  { supportive: '兔马猪', mixed: '', caution: '鼠牛狗', steady: '虎龙蛇羊猴鸡' },
  { supportive: '鼠龙', mixed: '蛇', caution: '虎猪', steady: '牛兔马羊猴鸡狗' },
  { supportive: '牛龙蛇', mixed: '', caution: '鼠兔狗', steady: '虎马羊猴鸡猪' },
  { supportive: '虎兔马', mixed: '', caution: '牛龙羊鸡', steady: '鼠蛇猴狗猪' },
  { supportive: '兔羊', mixed: '虎', caution: '蛇猴', steady: '鼠牛龙马鸡狗猪' },
];

// Columns are the ten day stems, 甲 through 癸. Rows are zodiac branches, 子
// through 亥. Explicit reference labels detect reversed ShiShen orientation.
const SHISHEN_FIXTURES = [
  '伤官 食神 正财 偏财 正官 七杀 正印 偏印 劫财 比肩',
  '正官 七杀 正印 偏印 劫财 比肩 伤官 食神 正财 偏财',
  '比肩 劫财 食神 伤官 偏财 正财 七杀 正官 偏印 正印',
  '劫财 比肩 伤官 食神 正财 偏财 正官 七杀 正印 偏印',
  '七杀 正官 偏印 正印 比肩 劫财 食神 伤官 偏财 正财',
  '偏印 正印 比肩 劫财 食神 伤官 偏财 正财 七杀 正官',
  '正印 偏印 劫财 比肩 伤官 食神 正财 偏财 正官 七杀',
  '正官 七杀 正印 偏印 劫财 比肩 伤官 食神 正财 偏财',
  '偏财 正财 七杀 正官 偏印 正印 比肩 劫财 食神 伤官',
  '正财 偏财 正官 七杀 正印 偏印 劫财 比肩 伤官 食神',
  '七杀 正官 偏印 正印 比肩 劫财 食神 伤官 偏财 正财',
  '食神 伤官 偏财 正财 七杀 正官 偏印 正印 比肩 劫财',
].map(function (row) { return row.split(' '); });

const PEACH_FIXTURES = [
  { 红鸾: '卯', 天喜: '酉', 咸池: '卯未亥' },
  { 红鸾: '寅', 天喜: '申', 咸池: '' },
  { 红鸾: '丑', 天喜: '未', 咸池: '' },
  { 红鸾: '子', 天喜: '午', 咸池: '寅午戌' },
  { 红鸾: '亥', 天喜: '巳', 咸池: '' },
  { 红鸾: '戌', 天喜: '辰', 咸池: '' },
  { 红鸾: '酉', 天喜: '卯', 咸池: '丑巳酉' },
  { 红鸾: '申', 天喜: '寅', 咸池: '' },
  { 红鸾: '未', 天喜: '丑', 咸池: '' },
  { 红鸾: '午', 天喜: '子', 咸池: '子辰申' },
  { 红鸾: '巳', 天喜: '亥', 咸池: '' },
  { 红鸾: '辰', 天喜: '戌', 咸池: '' },
];
const VOID_FIXTURES = ['戌亥', '申酉', '午未', '辰巳', '寅卯', '子丑'];

let passed = 0;
function test(name, run) {
  try {
    run();
    passed++;
    console.log('PASS ' + name);
  } catch (error) {
    console.error('FAIL ' + name);
    throw error;
  }
}
function charSet(value) { return Array.from(value).sort().join(''); }

test('versioned, presentation-free API', function () {
  assert.strictEqual(RULE_VERSION, 'zodiac-v1.0.0');
  assert.deepStrictEqual(Object.keys(require('../utils/engine/zodiac-v1')).sort(), ['RULE_VERSION', 'buildFacts']);
});

test('60 days / 720 records: schema, branch order and independent relation/state/ShiShen/tag fixtures', function () {
  for (let gz = 0; gz < 60; gz++) {
    const gan = gz % 10, zhi = gz % 12;
    const facts = buildFacts(gan, zhi, Object.freeze({ gzIndex: gz }));
    assert.strictEqual(facts.length, 12);
    assert.deepStrictEqual(buildFacts(gan, zhi), facts, 'inferred cycle index ' + gz);
    assert.strictEqual(new Set(facts.map(function (it) { return it.branch; })).size, 12);
    facts.forEach(function (it, branch) {
      const label = 'cycle ' + gz + ', branch ' + branch;
      assert.deepStrictEqual(Object.keys(it).sort(), KEYS, label + ': no rank/score/text fields');
      assert.strictEqual(it.branch, branch, label);
      assert.strictEqual(it.zhi, ZHI[branch], label);
      assert.strictEqual(it.zodiac, ZODIAC[branch], label);
      assert.strictEqual(typeof it.emoji, 'string', label);
      assert.ok(it.emoji.length > 0, label);
      assert.strictEqual(it.shiShen, SHISHEN_FIXTURES[branch][gan], label);
      const expectedRelations = RELATIONS.filter(function (rel) {
        return RELATION_FIXTURES[zhi][rel].indexOf(it.zhi) >= 0;
      });
      assert.deepStrictEqual(it.relations, expectedRelations, label);
      assert.strictEqual(new Set(it.relations).size, it.relations.length, label);
      const expectedStates = STATES.filter(function (state) {
        return STATE_FIXTURES[zhi][state].indexOf(it.zodiac) >= 0;
      });
      assert.strictEqual(expectedStates.length, 1, label + ': fixture completeness');
      assert.strictEqual(it.state, expectedStates[0], label);
      if (it.relations.indexOf('chong') >= 0) assert.strictEqual(it.primaryRelation, 'chong', label);
      else if (!it.relations.length) assert.strictEqual(it.primaryRelation, null, label);
      else assert.ok(it.relations.indexOf(it.primaryRelation) >= 0, label);
      const expectedPeach = ['红鸾', '天喜', '咸池'].filter(function (tag) {
        return PEACH_FIXTURES[zhi][tag].indexOf(it.zhi) >= 0;
      });
      assert.deepStrictEqual(it.peachTags, expectedPeach, label);
      assert.strictEqual(typeof it.void, 'boolean', label);
      assert.strictEqual(it.void, VOID_FIXTURES[Math.floor(gz / 10)].indexOf(it.zhi) >= 0, label);
    });
    assert.strictEqual(facts.filter(function (it) { return it.void; }).length, 2);
  }
});

test('compound relationships survive; collision is primary and all same/self cases stay steady', function () {
  const jiaYin = buildFacts(0, 2, { gzIndex: 50 });
  assert.deepStrictEqual(jiaYin[11].relations, ['liuhe', 'po']);
  assert.strictEqual(jiaYin[11].state, 'mixed');
  assert.strictEqual(jiaYin[11].primaryRelation, 'liuhe');
  assert.deepStrictEqual(jiaYin[8].relations, ['chong', 'xing']);
  assert.strictEqual(jiaYin[8].primaryRelation, 'chong');
  assert.deepStrictEqual(jiaYin[5].relations, ['xing', 'hai']);
  assert.strictEqual(jiaYin[5].primaryRelation, 'hai');
  const bingShen = buildFacts(2, 8, { gzIndex: 32 });
  assert.deepStrictEqual(bingShen[5].relations, ['liuhe', 'xing', 'po']);
  assert.strictEqual(bingShen[5].state, 'mixed');
  assert.strictEqual(bingShen[5].primaryRelation, 'liuhe');
  const jiWei = buildFacts(5, 7, { gzIndex: 55 });
  assert.deepStrictEqual(jiWei[10].relations, ['xing', 'po']);
  assert.strictEqual(jiWei[10].primaryRelation, 'xing');
  for (let branch = 0; branch < 12; branch++) {
    const self = buildFacts(branch % 2, branch)[branch];
    assert.strictEqual(self.state, 'steady');
    assert.strictEqual(self.relations.indexOf('sanhe'), -1);
    assert.strictEqual(self.primaryRelation, '辰午酉亥'.indexOf(self.zhi) >= 0 ? 'self' : 'same');
  }
});

test('overlapping peach tags and caution-state peach tags are retained without outcome claims', function () {
  const jiaZi = buildFacts(0, 0);
  assert.deepStrictEqual(jiaZi[3].peachTags, ['红鸾', '咸池']);
  assert.strictEqual(jiaZi[3].state, 'caution');
  const yiMao = buildFacts(1, 3);
  assert.deepStrictEqual(yiMao[6].peachTags, ['天喜', '咸池']);
  assert.strictEqual(yiMao[6].state, 'caution');
});

test('six xun boundaries; void does not replace members or change states', function () {
  [0, 9, 10, 19, 20, 29, 30, 39, 40, 49, 50, 59].forEach(function (gz) {
    const facts = buildFacts(gz % 10, gz % 12, { gzIndex: gz });
    assert.strictEqual(charSet(facts.filter(function (it) { return it.void; }).map(function (it) { return it.zhi; }).join('')),
      charSet(VOID_FIXTURES[Math.floor(gz / 10)]));
  });
  // 癸卯: 辰 is harmed and void; it remains caution rather than being swapped out.
  const guiMao = buildFacts(9, 3, { gzIndex: 39 });
  assert.strictEqual(guiMao[4].void, true);
  assert.deepStrictEqual(guiMao[4].relations, ['hai']);
  assert.strictEqual(guiMao[4].state, 'caution');
  // 巳申: simultaneous combination, constraints and void keep the mixed state.
  const bingShen = buildFacts(2, 8, { gzIndex: 32 });
  assert.strictEqual(bingShen[5].void, true);
  assert.strictEqual(bingShen[5].state, 'mixed');
  // Different xun/stems of the same day branch must not change relationship states.
  const baseline = buildFacts(0, 0).map(function (it) { return it.state; });
  [12, 24, 36, 48].forEach(function (gz) {
    assert.deepStrictEqual(buildFacts(gz % 10, 0, { gzIndex: gz }).map(function (it) { return it.state; }), baseline);
  });
});

test('no negative-member filler and no forced state quota', function () {
  const yin = buildFacts(0, 2);
  const zi = buildFacts(0, 0);
  assert.deepStrictEqual(yin[9].relations, []); // Former 寅日补位生肖: 酉鸡.
  assert.strictEqual(yin[9].state, 'steady');
  assert.strictEqual(yin.filter(function (it) { return it.state === 'caution'; }).length, 2);
  assert.strictEqual(zi.filter(function (it) { return it.state === 'caution'; }).length, 4);
  assert.strictEqual(yin.filter(function (it) { return it.state === 'supportive'; }).length, 2);
  assert.strictEqual(zi.filter(function (it) { return it.state === 'supportive'; }).length, 3);
});

test('input validation: ranges, invalid 60-cycle pairs, context and inconsistent cycle indices', function () {
  [undefined, null, '0', 0.5, NaN, Infinity].forEach(function (value) {
    assert.throws(function () { buildFacts(value, 0); }, TypeError);
    assert.throws(function () { buildFacts(0, value); }, TypeError);
  });
  [-1, 10].forEach(function (value) { assert.throws(function () { buildFacts(value, 0); }, RangeError); });
  [-1, 12].forEach(function (value) { assert.throws(function () { buildFacts(0, value); }, RangeError); });
  for (let gan = 0; gan < 10; gan++) {
    for (let zhi = 0; zhi < 12; zhi++) {
      if (gan % 2 !== zhi % 2) assert.throws(function () { buildFacts(gan, zhi); }, RangeError);
    }
  }
  [null, [], 'ctx', 1, new Date(), Object.create({ gzIndex: 0 })].forEach(function (ctx) {
    assert.throws(function () { buildFacts(0, 0, ctx); }, TypeError);
  });
  [undefined, null, '0', 0.5, NaN, Infinity].forEach(function (gzIndex) {
    assert.throws(function () { buildFacts(0, 0, { gzIndex }); }, TypeError);
  });
  [-1, 60].forEach(function (gzIndex) {
    assert.throws(function () { buildFacts(0, 0, { gzIndex }); }, RangeError);
  });
  [1, 10, 12].forEach(function (gzIndex) {
    assert.throws(function () { buildFacts(0, 0, { gzIndex }); }, RangeError);
  });
  assert.deepStrictEqual(buildFacts(0, 0, Object.create(null)), buildFacts(0, 0));
});

test('deterministic fresh results; callers cannot mutate subsequent calculations', function () {
  const original = buildFacts(0, 0);
  const snapshot = JSON.parse(JSON.stringify(original));
  original[3].relations.push('injected');
  original[3].peachTags.length = 0;
  original[3].shiShen = 'injected';
  original.reverse();
  assert.deepStrictEqual(buildFacts(0, 0), snapshot);
});

console.log('\nPASS ' + passed + ' suites; exhaustively checked all 60 valid days and 720 zodiac facts.');
