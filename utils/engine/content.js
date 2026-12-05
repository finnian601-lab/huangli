// 内容总入口：黄历 + 生肖排行 + 穿衣 + 文案，一处取齐。
// 预留云端覆盖：注册小程序并开通云开发后，把每日精品文案（手写/AI 生成）
// 推入云数据库并在 app.js 启动时调用 setCloudDaily() 注入即可，零改版生效。
// 注：不提供「每日卦象」——2026-11 审计确认原算法（按日推一卦）与原文样本
// 全部对不上，属编造内容，已移除；在拿到足够样本还原真实规则前不再上线。
const calendar = require('./calendar');
const zodiac = require('./zodiac');
const dress = require('./dress');
const copy = require('./copy');
const facts = require('./daily-facts');
const copyV1 = require('./copy-v1');
const release = require('./release');
const dayWatch = require('./day-watch');
let editorialLibrary = require('../../data/copy-v1-library');

let cloudDaily = null; // { 'YYYY-MM-DD': { texts: { '0'..'11': '文案' }, quote: '金句' } }

function setCloudDaily(data) { cloudDaily = data; }

function setEditorialLibrary(library) {
  if (library === null) { editorialLibrary = null; return; }
  copyV1.validateLibrary(library);
  editorialLibrary = JSON.parse(JSON.stringify(library));
}

function getV1Day(dateKey) {
  const dayFacts = facts.getDayFacts(dateKey);
  const items = copyV1.renderDay(dayFacts, editorialLibrary);
  const groups = dayFacts.groups.map(function (group) {
    return { key: facts.STYLE_KEYS[group.state], state: group.state,
      name: editorialLibrary.labels.states[group.state],
      items: items.filter(function (item) { return item.state === group.state; }) };
  });
  return { almanac: dayFacts.almanac, rank: groups.reduce(function (out, group) { return out.concat(group.items); }, []),
    groups: groups, dress: dress.build(dayFacts.almanac.dayWuxing), quote: '',
    ruleVersion: facts.RULE_VERSION, libraryVersion: editorialLibrary.libraryVersion, facts: dayFacts };
}

const GROUP_DEFS = [
  { key: 'top', name: '特吉' },
  { key: 'good', name: '次吉' },
  { key: 'mid', name: '平' },
  { key: 'low', name: '带衰' },
];

// profile 可选：'legacy'（旧规则）/ 'current'（新规则），不传用 zodiac.RULE_PROFILE
function getDay(dateKey, profile) {
  profile = profile || release.profile;
  if (profile === 'v1') return getV1Day(dateKey);
  if (profile !== 'legacy' && profile !== 'current') throw new Error('UNKNOWN_RULE_PROFILE');
  const a = calendar.getAlmanac(dateKey);
  const gzIdx = calendar.dayGzIndex(a.year, a.month, a.day);
  const rank = zodiac.buildRank(gzIdx % 10, a.dayZhiIdx, {
    dateKey,
    gzIndex: gzIdx,
    yueZhi: a.monthGz ? calendar.ZHI.indexOf(a.monthGz[1]) : -1,
  }, profile);

  const cloud = cloudDaily && cloudDaily[dateKey];
  // 判词按「当日 + 同组内位次」错开取变体，需传入整日排行（见 copy.js）
  rank.forEach(function (it) {
    it.text = (cloud && cloud.texts && cloud.texts[it.branch])
      || copy.zodiacText(dateKey, it, rank);
  });

  // 分组：只保留当日出现的档位（新规则没有「平」）
  const groups = GROUP_DEFS
    .filter(function (g) { return rank.some(function (it) { return it.tier === g.key; }); })
    .map(function (g) { return { key: g.key, name: g.name, items: [] }; });
  rank.forEach(function (it) {
    groups.filter(function (g) { return g.key === it.tier; })[0].items.push(it);
  });

  return {
    almanac: a,
    rank,
    groups,
    dress: dress.build(a.dayWuxing),
    quote: (cloud && cloud.quote) || copy.dailyQuote(dateKey),
  };
}

function myFortune(day, branch) {
  for (let i = 0; i < day.rank.length; i++) {
    if (day.rank[i].branch === branch) return day.rank[i];
  }
  return null;
}

module.exports = { getDay, getDayFacts: facts.getDayFacts, myFortune, setCloudDaily, setEditorialLibrary,
  dateKeyOf: calendar.dateKeyOf, watchDay: dayWatch.watchDay, RULE_PROFILE: release.profile, RULE_VERSION: facts.RULE_VERSION };
