// 生肖运势排名引擎：由「日干支 × 十二支关系」确定性推出当日排行。
//
// Historical comparison engines. Production release selection is in release.js;
// the independently specified v1 facts are in zodiac-v1.js. No profile here is
// a universal traditional standard. See docs/implementation-2026-11-24.md.
// ★ 历史规则档位（RULE_PROFILE）：
//   'legacy'  旧规则：由 2026-09 公众号原文（9/17）+ 转载站 5 天样本归纳。十神以生肖为「我」；
//             特吉3/次吉3/平3/带衰3；带衰=冲害破刑，不足补「冲支后一位」。
//   'current' 候选规则：对 2026-11 公众号连续 8 天样本作归纳；不作为 v1 标准：
//             十神以当天日干为「我」（并非用户出生八字的日主）；特吉3/次吉6/带衰3；
//             带衰=本命值日+六冲+六害（刑破不入带衰），害逢日空亡且有非空之刑时改取该刑。
// 两档的输出字段结构一致，下游（文案/界面）不感知档位。
const GANS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const EMOJI = ['🐭', '🐮', '🐯', '🐰', '🐲', '🐍', '🐴', '🐑', '🐵', '🐔', '🐶', '🐷'];

// ---- 十二支关系表 ----
// 六合：子丑 寅亥 卯戌 辰酉 巳申 午未
const LIUHE = { 0: 1, 1: 0, 2: 11, 11: 2, 3: 10, 10: 3, 4: 9, 9: 4, 5: 8, 8: 5, 6: 7, 7: 6 };
// 三合局：申子辰(水) 亥卯未(木) 寅午戌(火) 巳酉丑(金)
const SANHE = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];
// 相害：子未 丑午 寅巳 卯辰 申亥 酉戌
const HAI = { 0: 7, 7: 0, 1: 6, 6: 1, 2: 5, 5: 2, 3: 4, 4: 3, 8: 11, 11: 8, 9: 10, 10: 9 };
// 相破：子酉 丑辰 寅亥 卯午 巳申 戌未
const PO = { 0: 9, 9: 0, 1: 4, 4: 1, 2: 11, 11: 2, 3: 6, 6: 3, 5: 8, 8: 5, 10: 7, 7: 10 };
// 相刑：子卯互刑；寅巳申、丑戌未三刑；辰午酉亥自刑
const ZIXING = [4, 6, 9, 11]; // 辰午酉亥
function xingPartner(d, b) {
  if (d === 0 || d === 3) return (b === 0 || b === 3) && b !== d; // 子卯互刑
  if (d === 2 || d === 5 || d === 8) return (b === 2 || b === 5 || b === 8) && b !== d;
  if (d === 1 || d === 7 || d === 10) return (b === 1 || b === 7 || b === 10) && b !== d;
  return false;
}
// 咸池桃花（按生肖自身三合局）：申子辰在酉 亥卯未在子 寅午戌在卯 巳酉丑在午
const TAOHUA = {}; // branch -> 该支三合局的桃花位
SANHE.forEach(function (g) {
  const peach = { '8,0,4': 9, '11,3,7': 0, '2,6,10': 3, '5,9,1': 6 }[g.join(',')];
  g.forEach(function (b) { TAOHUA[b] = peach; });
});
// 红鸾（按日支）：子卯 丑寅 寅丑 卯子 辰亥 巳戌 午酉 未申 申未 酉午 戌巳 亥辰
const HONGLUAN = [3, 2, 1, 0, 11, 10, 9, 8, 7, 6, 5, 4];

// ---- 十神 ----
// 各支本气藏干：子癸 丑己 寅甲 卯乙 辰戊 巳丙 午丁 未己 申庚 酉辛 戌戊 亥壬
const HIDDEN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8]; // 干序
const GAN_ELEM = ['木', '木', '火', '火', '土', '土', '金', '金', '水', '水'];
const GEN = { '木': '火', '火': '土', '土': '金', '金': '水', '水': '木' };  // 我生
const KE = { '木': '土', '土': '水', '水': '火', '火': '金', '金': '木' };   // 我克

// 十神：以「我」的五行对照「客」的五行（同阴阳为比/食/偏/杀，异阴阳为劫/伤/正/官/印）
function shiShen(meGanIdx, otherGanIdx) {
  const me = GAN_ELEM[meGanIdx], other = GAN_ELEM[otherGanIdx];
  const samePol = (meGanIdx % 2) === (otherGanIdx % 2);
  if (me === other) return samePol ? '比肩' : '劫财';
  if (GEN[me] === other) return samePol ? '食神' : '伤官';
  if (KE[me] === other) return samePol ? '偏财' : '正财';
  if (KE[other] === me) return samePol ? '七杀' : '正官';
  if (GEN[other] === me) return samePol ? '偏印' : '正印';
  return '';
}

// 桃花星：红鸾/天喜按日支，咸池按生肖自身三合局；相冲日不带桃花。只用于判词行文。
function peachTag(dayZhiIdx, b, isChong) {
  if (isChong) return '';
  if (HONGLUAN[dayZhiIdx] === b) return '红鸾';
  if ((HONGLUAN[dayZhiIdx] + 6) % 12 === b) return '天喜';
  if (TAOHUA[b] === dayZhiIdx) return '咸池';
  return '';
}

const TIER_NAME = { top: '特吉', good: '次吉', mid: '平', low: '带衰' };

// ======================= 旧规则（legacy） =======================
// 中性支的十神优先序（源自 9/17 样本：食神>七杀>偏印>正财>偏财，其余类推）
const SS_PRIORITY = { '食神': 9, '七杀': 8, '偏印': 7, '正财': 6, '偏财': 5, '正官': 4, '正印': 3, '伤官': 2, '比肩': 1, '劫财': 0 };

// 关系判定（本命日优先；其余按 合 > 冲 > 害 > 破 > 刑）。十神以生肖为本气为「我」、日干为客。
function classifyLegacy(dayZhiIdx, dayGanIdx, b) {
  const ss = shiShen(HIDDEN[b], dayGanIdx);
  let rel = 'ping', score = 50 + (SS_PRIORITY[ss] || 0);
  if (b === dayZhiIdx) {
    if (ZIXING.indexOf(dayZhiIdx) >= 0) { rel = 'zixing'; score = 40; }
  } else if (LIUHE[dayZhiIdx] === b) { rel = 'liuhe'; score = 100; }
  else if (SANHE.some(function (g) { return g.indexOf(dayZhiIdx) >= 0 && g.indexOf(b) >= 0; })) { rel = 'sanhe'; score = 90; }
  else if (b === (dayZhiIdx + 6) % 12) { rel = 'chong'; score = 10; }
  else if (HAI[dayZhiIdx] === b) { rel = 'hai'; score = 28; }
  else if (PO[dayZhiIdx] === b) { rel = 'po'; score = 36; }
  else if (xingPartner(dayZhiIdx, b)) { rel = 'xing'; score = 32; }
  return { rel, score, ss };
}
const REL_STAR_LEGACY = {
  liuhe: '「六合」吉星入命', sanhe: '「三合」吉星入命', chong: '「犯冲」衰星入命', hai: '「犯害」衰星入命',
};
const REL_SECONDARY_LEGACY = {
  po: function (d, b) { return ZHI[b] + ZHI[d] + '相破'; },
  xing: function (d, b) { return ZHI[b] + ZHI[d] + '相刑'; },
  zixing: function (d) { return ZHI[d] + ZHI[d] + '自刑'; },
};

function rankLegacy(dayGanIdx, dayZhiIdx) {
  const items = [];
  for (let b = 0; b < 12; b++) {
    const c = classifyLegacy(dayZhiIdx, dayGanIdx, b);
    items.push({
      branch: b, zhi: ZHI[b], zodiac: ZODIAC[b], emoji: EMOJI[b],
      shiShen: c.ss, rel: c.rel, peach: peachTag(dayZhiIdx, b, c.rel === 'chong'), score: c.score,
      negs: [], chong: c.rel === 'chong', hai: c.rel === 'hai', benming: false, zixing: c.rel === 'zixing', void: false, yueling: false,
    });
  }
  const byScore = function (a, b) { return b.score - a.score || a.branch - b.branch; };
  const pos = items.filter(function (i) { return i.rel === 'liuhe' || i.rel === 'sanhe'; }).sort(byScore);
  const negs = items.filter(function (i) { return ['chong', 'hai', 'po', 'xing'].indexOf(i.rel) >= 0; }).sort(byScore);
  const neutrals = items.filter(function (i) { return i.rel === 'ping' || i.rel === 'zixing'; }).sort(byScore);

  // 历史行为：不足 3 人补位；超过 3 人不裁剪。v1 不使用此补位规则。
  if (negs.length < 3 && neutrals.length > 0) {
    const need = 3 - negs.length;
    for (let i = 0; i < need && neutrals.length > 0; i++) {
      const chongNext = (dayZhiIdx + 7) % 12;
      let idx = -1;
      for (let k = 0; k < neutrals.length; k++) { if (neutrals[k].branch === chongNext) { idx = k; break; } }
      if (idx < 0) idx = neutrals.length - 1;
      const picked = neutrals.splice(idx, 1)[0];
      picked.rel = 'lowfill';
      negs.push(picked);
    }
  }
  negs.sort(byScore);

  const ordered = pos.concat(neutrals, negs);
  ordered.forEach(function (it, idx) {
    it.rank = idx + 1;
    if (idx < 3) it.tier = 'top';
    else if (it.rel === 'lowfill' || ['chong', 'hai', 'po', 'xing'].indexOf(it.rel) >= 0) it.tier = 'low';
    else it.tier = idx < 6 ? 'good' : 'mid';
    let line = it.shiShen + '主事';
    const starBits = [];
    if (REL_STAR_LEGACY[it.rel]) starBits.push(REL_STAR_LEGACY[it.rel]);
    if (it.peach) starBits.push('「' + it.peach + '」桃花入命');
    const sec = REL_SECONDARY_LEGACY[it.rel] ? REL_SECONDARY_LEGACY[it.rel](dayZhiIdx, it.branch) : '';
    if (starBits.length && sec) line += '，' + starBits.join('、') + '、' + sec;
    else if (starBits.length) line += '，' + starBits.join('、');
    else if (sec) line += '，' + sec;
    it.starLine = line;
  });
  return ordered;
}

// ======================= 新规则（current） =======================
// 次吉组内的先后（公众号各日不一，此处取传统「吉神在前」的自洽顺序）：
// 财官印食为四吉神，比肩居中，偏印劫财次之，伤官七杀再次
const SS_ORDER = { '正财': 9, '偏财': 8, '正官': 7, '食神': 6, '正印': 5, '比肩': 4, '偏印': 3, '劫财': 2, '伤官': 1, '七杀': 0 };
// 立春日（年支切换；数据窗口 2026–2028 的立春均为 2 月 4 日，香港天文台节气表）
const LICHUN_MMDD = '02-04';

// ctx 可选：{ dateKey, gzIndex（六十甲子序 0-59，用于日空亡）, yueZhi（月支序）, nianZhi（年支序） }
function rankCurrent(dayGanIdx, dayZhiIdx, ctx) {
  ctx = ctx || {};
  const d = dayZhiIdx;

  // 日空亡（旬空）：所在旬旬首甲子的后两支
  let kong = [];
  if (typeof ctx.gzIndex === 'number') {
    const xunShou = ctx.gzIndex - (ctx.gzIndex % 10);
    kong = [(xunShou + 10) % 12, (xunShou + 11) % 12];
  }
  let nianZhi = ctx.nianZhi;
  if (typeof nianZhi !== 'number' && ctx.dateKey) {
    const y = +ctx.dateKey.slice(0, 4);
    nianZhi = (y - 4 + (ctx.dateKey.slice(5) >= LICHUN_MMDD ? 0 : -1) + 24) % 12; // 2026 丙午年 午=6
  }

  const items = [];
  for (let b = 0; b < 12; b++) {
    const benming = b === d;
    const chong = b === (d + 6) % 12;
    const xing = xingPartner(d, b);
    const hai = HAI[d] === b;
    const po = PO[d] === b;
    const negs = [];
    if (chong) negs.push(b === nianZhi ? '岁破之冲' : '冲');
    if (xing) negs.push('刑');
    if (hai) negs.push('害');
    if (po) negs.push('破');

    let rel = 'ping';
    if (benming) rel = 'benming';
    else if (LIUHE[d] === b) rel = 'liuhe';
    else if (SANHE.some(function (g) { return g.indexOf(d) >= 0 && g.indexOf(b) >= 0; })) rel = 'sanhe';
    else if (chong) rel = 'chong';
    else if (hai) rel = 'hai';
    else if (xing) rel = 'xing';
    else if (po) rel = 'po';

    items.push({
      branch: b, zhi: ZHI[b], zodiac: ZODIAC[b], emoji: EMOJI[b],
      shiShen: shiShen(dayGanIdx, HIDDEN[b]), // 以日干为我
      rel, negs, chong, hai, benming,
      zixing: benming && ZIXING.indexOf(d) >= 0,
      void: kong.indexOf(b) >= 0,
      yueling: typeof ctx.yueZhi === 'number' && b === ctx.yueZhi,
      peach: peachTag(d, b, chong),
    });
  }

  // 特吉：合局（六合在前，三合按地支序）
  const isTop = function (i) { return i.rel === 'liuhe' || i.rel === 'sanhe'; };
  const top = items.filter(isTop)
    .sort(function (a, b) { return (a.rel === b.rel ? a.branch - b.branch : a.rel === 'liuhe' ? -1 : 1); });

  // 带衰：本命值日、六冲、六害；害逢空亡且另有不逢空的刑时改取该刑（样本 11/25 癸卯日：龙害逢空→取鼠刑）
  const low = [];
  const pick = function (test) {
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (isTop(it) || low.indexOf(it) >= 0 || !test(it)) continue;
      low.push(it);
      return true;
    }
    return false;
  };
  pick(function (i) { return i.benming; });
  pick(function (i) { return i.chong; });
  const haiTaken = pick(function (i) { return i.hai && !i.void; });
  if (!haiTaken) {
    const xingTaken = pick(function (i) { return i.negs.indexOf('刑') >= 0 && !i.void; });
    if (!xingTaken) {
      if (!pick(function (i) { return i.hai; })) {
        if (!pick(function (i) { return i.negs.indexOf('刑') >= 0; })) pick(function (i) { return i.negs.indexOf('破') >= 0 && !i.void; });
      }
    }
  }
  // 组内顺序：本命 → 害（或补位的刑）→ 冲
  const lowOrder = function (i) { return i.benming ? 0 : i.chong ? 2 : 1; };
  low.sort(function (a, b) { return lowOrder(a) - lowOrder(b) || a.branch - b.branch; });

  // 次吉：其余 6 人。无刑破且不逢空者在前，其次逢空者，再次带刑破者；同档按十神吉序
  const good = items.filter(function (i) { return !isTop(i) && low.indexOf(i) < 0; })
    .sort(function (a, b) {
      const cls = function (i) { return i.negs.length ? 2 : i.void ? 1 : 0; };
      return cls(a) - cls(b) || (SS_ORDER[b.shiShen] || 0) - (SS_ORDER[a.shiShen] || 0) || a.branch - b.branch;
    });

  const ordered = top.concat(good, low);
  ordered.forEach(function (it, idx) {
    it.rank = idx + 1;
    it.tier = idx < 3 ? 'top' : idx < 9 ? 'good' : 'low';
    it.starLine = starLineCurrent(it);
  });
  return ordered;
}

// 星曜行：如「正官主事，三合吉星入命」「偏印主事，犯冲犯刑衰星入命」「偏印主事，逢空」
function starLineCurrent(it) {
  let line = it.shiShen + '主事';
  if (it.tier === 'top') return line + '，' + (it.rel === 'liuhe' ? '六合' : '三合') + '吉星入命';
  const tags = [];
  if (it.benming) tags.push('本命值日');
  if (it.zixing) tags.push('自刑入命');
  if (it.negs.length) {
    if (it.tier === 'low') {
      if (it.chong && it.negs.length === 1 && it.negs[0] === '岁破之冲') tags.push('犯岁破之冲，衰星入命');
      else tags.push('犯' + it.negs.join('犯') + (it.void ? '逢空' : '') + '衰星入命');
    } else {
      tags.push('犯' + it.negs.join('犯') + (it.void ? '逢空' : ''));
    }
  } else if (it.yueling) {
    tags.push('月令入命');
  } else if (it.void) {
    tags.push('逢空');
  }
  return tags.length ? line + '，' + tags.join('，') : line;
}

// ======================= 入口 =======================
// 当日十二生肖排行。dayGanIdx/dayZhiIdx 为日干、日支序（0-11）；ctx 见 rankCurrent；
// profile 不传时用 RULE_PROFILE。
const RULE_PROFILE = 'legacy';
function buildRank(dayGanIdx, dayZhiIdx, ctx, profile) {
  const p = profile || RULE_PROFILE;
  return p === 'current' ? rankCurrent(dayGanIdx, dayZhiIdx, ctx) : rankLegacy(dayGanIdx, dayZhiIdx);
}

module.exports = { buildRank, shiShen, ZHI, ZODIAC, EMOJI, TIER_NAME, RULE_PROFILE };
