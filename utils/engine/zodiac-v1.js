'use strict';

// Internal facts only. This module does not select wording, ranks, scores or quotas.
// Versioned product conventions:
// - ShiShen keeps the legacy reference: the zodiac branch's principal hidden stem
//   is "me", and the day's stem is the other party. This is not a personal chart.
// - sanhe means membership in the same three-branch group, not an asserted
//   completed/transformed combination. xing records the existing pair convention.
// - same/self are retained as facts; neither alone changes the daily state.
// - Peach tags and day-xun void are annotations, not automatic promotions,
//   demotions, replacement members, or conclusions about romantic outcomes.
const RULE_VERSION = 'zodiac-v1.0.0';

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const ZODIAC = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];
const EMOJI = ['🐭', '🐮', '🐯', '🐰', '🐲', '🐍', '🐴', '🐑', '🐵', '🐔', '🐶', '🐷'];
const HIDDEN = [9, 5, 0, 1, 4, 2, 3, 5, 6, 7, 4, 8];

const LIUHE = [1, 0, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const HAI = [7, 6, 5, 4, 3, 2, 1, 0, 11, 10, 9, 8];
const PO = [9, 4, 11, 6, 1, 8, 3, 10, 5, 0, 7, 2];
const SANHE = [[8, 0, 4], [11, 3, 7], [2, 6, 10], [5, 9, 1]];
const XING = [[0, 3], [2, 5, 8], [1, 10, 7]];
const SELF = [4, 6, 9, 11];
const HONGLUAN = [3, 2, 1, 0, 11, 10, 9, 8, 7, 6, 5, 4];
// Indexed by the zodiac branch; value is its xianchi day branch.
const XIANCHI = [9, 6, 3, 0, 9, 6, 3, 0, 9, 6, 3, 0];

// A summary selector only. It never removes other entries from relations.
const PRIMARY_ORDER = ['chong', 'liuhe', 'sanhe', 'hai', 'xing', 'po', 'self', 'same'];
const CONSTRAINTS = ['chong', 'xing', 'hai', 'po'];

function requireIndex(value, name, upperBound) {
  if (!Number.isInteger(value)) throw new TypeError(name + ' must be an integer');
  if (value < 0 || value >= upperBound) {
    throw new RangeError(name + ' must be in [0, ' + (upperBound - 1) + ']');
  }
}

function resolveGzIndex(dayGanIdx, dayZhiIdx, ctx) {
  requireIndex(dayGanIdx, 'dayGanIdx', 10);
  requireIndex(dayZhiIdx, 'dayZhiIdx', 12);
  if (dayGanIdx % 2 !== dayZhiIdx % 2) {
    throw new RangeError('dayGanIdx and dayZhiIdx must form a valid sexagenary day');
  }
  if (!ctx || typeof ctx !== 'object' || Array.isArray(ctx)
    || (Object.getPrototypeOf(ctx) !== Object.prototype && Object.getPrototypeOf(ctx) !== null)) {
    throw new TypeError('ctx must be a plain object');
  }
  if (Object.prototype.hasOwnProperty.call(ctx, 'gzIndex')) {
    requireIndex(ctx.gzIndex, 'gzIndex', 60);
    if (ctx.gzIndex % 10 !== dayGanIdx || ctx.gzIndex % 12 !== dayZhiIdx) {
      throw new RangeError('gzIndex must match both dayGanIdx and dayZhiIdx');
    }
    return ctx.gzIndex;
  }
  // Every valid stem/branch pair determines exactly one index in the 60-day cycle.
  for (let i = dayGanIdx; i < 60; i += 10) {
    if (i % 12 === dayZhiIdx) return i;
  }
  throw new RangeError('Unable to resolve the sexagenary day');
}

function sharesGroup(groups, dayBranch, branch) {
  return dayBranch !== branch && groups.some(function (group) {
    return group.indexOf(dayBranch) >= 0 && group.indexOf(branch) >= 0;
  });
}

function shiShen(me, other) {
  // Element indices follow the generating cycle: wood, fire, earth, metal, water.
  const delta = (Math.floor(other / 2) - Math.floor(me / 2) + 5) % 5;
  const samePolarity = me % 2 === other % 2;
  const names = [
    ['比肩', '劫财'], ['食神', '伤官'], ['偏财', '正财'],
    ['七杀', '正官'], ['偏印', '正印'],
  ];
  return names[delta][samePolarity ? 0 : 1];
}

function relationsOf(dayBranch, branch) {
  const relations = [];
  if (LIUHE[dayBranch] === branch) relations.push('liuhe');
  if (sharesGroup(SANHE, dayBranch, branch)) relations.push('sanhe');
  if ((dayBranch + 6) % 12 === branch) relations.push('chong');
  if (sharesGroup(XING, dayBranch, branch)) relations.push('xing');
  if (HAI[dayBranch] === branch) relations.push('hai');
  if (PO[dayBranch] === branch) relations.push('po');
  if (dayBranch === branch) {
    if (SELF.indexOf(branch) >= 0) relations.push('self');
    relations.push('same');
  }
  return relations;
}

function stateOf(relations) {
  const support = relations.indexOf('liuhe') >= 0 || relations.indexOf('sanhe') >= 0;
  const constraint = CONSTRAINTS.some(function (rel) { return relations.indexOf(rel) >= 0; });
  if (support) return constraint ? 'mixed' : 'supportive';
  return constraint ? 'caution' : 'steady';
}

function peachTagsOf(dayBranch, branch) {
  const tags = [];
  if (HONGLUAN[dayBranch] === branch) tags.push('红鸾');
  if ((HONGLUAN[dayBranch] + 6) % 12 === branch) tags.push('天喜');
  if (XIANCHI[branch] === dayBranch) tags.push('咸池');
  return tags;
}

function buildFacts(dayGanIdx, dayZhiIdx, ctx = {}) {
  const gzIndex = resolveGzIndex(dayGanIdx, dayZhiIdx, ctx);
  const xunStart = gzIndex - gzIndex % 10;
  const voidBranches = [(xunStart + 10) % 12, (xunStart + 11) % 12];
  const facts = [];
  for (let branch = 0; branch < 12; branch++) {
    const relations = relationsOf(dayZhiIdx, branch);
    const primaryRelation = PRIMARY_ORDER.find(function (rel) {
      return relations.indexOf(rel) >= 0;
    }) || null;
    facts.push({
      branch,
      zhi: ZHI[branch],
      zodiac: ZODIAC[branch],
      emoji: EMOJI[branch],
      shiShen: shiShen(HIDDEN[branch], dayGanIdx),
      state: stateOf(relations),
      relations,
      primaryRelation,
      peachTags: peachTagsOf(dayZhiIdx, branch),
      void: voidBranches.indexOf(branch) >= 0,
    });
  }
  return facts;
}

module.exports = { RULE_VERSION, buildFacts };
