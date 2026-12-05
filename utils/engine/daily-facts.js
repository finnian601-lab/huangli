// Structured facts for editorial work. No user-facing prose is generated here.
const calendar = require('./calendar');
const zodiac = require('./zodiac-v1');
const dress = require('./dress');
const STATES = ['supportive', 'mixed', 'steady', 'caution'];
const STYLE_KEYS = { supportive: 'top', mixed: 'good', steady: 'mid', caution: 'low' };

function relationKey(item) { return item.relations.slice().sort().join('+') || 'none'; }
function peachKey(item) { return item.peachTags.slice().sort().join('+') || 'none'; }

function getDayFacts(dateKey) {
  const a = calendar.getAlmanac(dateKey);
  const gzIndex = calendar.dayGzIndex(a.year, a.month, a.day);
  const items = zodiac.buildFacts(gzIndex % 10, gzIndex % 12, { gzIndex: gzIndex });
  items.forEach(function (item) {
    item.basisId = zodiac.RULE_VERSION + '/' + gzIndex + '/' + item.branch;
    item.relationKey = relationKey(item);
    item.peachKey = peachKey(item);
  });
  return {
    schemaVersion: 'daily-facts-v1', ruleVersion: zodiac.RULE_VERSION,
    dateKey: dateKey, timeZone: 'Asia/Shanghai', gzIndex: gzIndex,
    almanac: a, items: items,
    groups: STATES.map(function (state) {
      return { state: state, branches: items.filter(function (x) { return x.state === state; }).map(function (x) { return x.branch; }) };
    }).filter(function (group) { return group.branches.length > 0; }),
    dressFacts: dress.build(a.dayWuxing).map(function (x, index) {
      return { position: index, elem: x.elem, colors: x.colors };
    }),
  };
}

function getCoverage() {
  const keys = { states: STATES.slice(), shiShen: [], relations: [], peach: [] };
  for (let gz = 0; gz < 60; gz++) {
    zodiac.buildFacts(gz % 10, gz % 12, { gzIndex: gz }).forEach(function (item) {
      [['shiShen', item.shiShen], ['relations', relationKey(item)], ['peach', peachKey(item)]].forEach(function (pair) {
        if (keys[pair[0]].indexOf(pair[1]) < 0) keys[pair[0]].push(pair[1]);
      });
    });
  }
  keys.shiShen.sort(); keys.relations.sort(); keys.peach.sort();
  return keys;
}

module.exports = { getDayFacts, getCoverage, relationKey, peachKey, STATES, STYLE_KEYS, RULE_VERSION: zodiac.RULE_VERSION };
