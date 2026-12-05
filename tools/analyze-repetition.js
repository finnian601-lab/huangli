// 只读分析：模拟「每个生肖各有一位读者，每天只看自己那张卡」，统计同一生肖跨天读到重复句子的频率，
// 并对比「按建议扩充文案池」「改变取句方式」的效果。不安装、不激活、不写任何产品文件，也不改计算规则。
// 用法：node tools/analyze-repetition.js [天数，默认 730，自 2026-01-01 起]
const facts = require('../utils/engine/daily-facts');
const copyV1 = require('../utils/engine/copy-v1');
const installed = require('../data/copy-v1-library');

const START = '2026-01-01';
const count = Number(process.argv[2] || 730);
if (!Number.isInteger(count) || count < 12 || count > 1096) throw new Error('days must be 12..1096');
const startTime = Date.parse(START + 'T00:00:00Z');
const days = [];
for (let i = 0; i < count; i++) days.push(facts.getDayFacts(new Date(startTime + i * 86400000).toISOString().slice(0, 10)));

function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function interpolate(template, values) {
  return template.replace(/\{([a-zA-Z]+)\}/g, function (_, key) { return values[key]; });
}
// 组段规则与 copy-v1.renderDay 保持一致：开场、十神必有，其余按状态顺序取到上限为止。选哪一条由 pick 决定。
function compose(day, library, pick) {
  const seen = {};
  const used = {};
  return day.items.map(function (item) {
    const values = {
      zodiac: item.zodiac, zhi: item.zhi, shiShen: item.shiShen,
      stateLabel: library.labels.states[item.state], relationLabel: library.labels.relations[item.relationKey],
      peachLabel: library.labels.peach[item.peachKey], voidLabel: item.void ? library.labels.void : '',
    };
    const relation = [library.blocks.relation[item.relationKey], 'relation:' + item.relationKey];
    const peach = [library.blocks.peach[item.peachKey], 'peach:' + item.peachKey];
    const voidPart = [item.void ? library.blocks.void : [], 'void'];
    const closing = [library.blocks.closing[item.state], 'closing:' + item.state];
    const candidates = [
      [library.blocks.opening[item.state], 'opening:' + item.state],
      [library.blocks.theme[item.shiShen], 'theme:' + item.shiShen],
    ].concat((item.state === 'steady' ? [peach, voidPart, relation, closing] : [relation, peach, voidPart, closing])
      .filter(function (candidate) { return candidate[0].length; })
      .slice(0, Math.max(0, copyV1.PART_BUDGET[item.state] - 2)));
    return candidates.map(function (candidate) {
      const pool = candidate[0], key = candidate[1];
      const slot = seen[key] || 0; seen[key] = slot + 1;
      used[key] = used[key] || [];
      const index = pick(pool.length, key, slot, item.branch, day.dateKey, used[key]);
      used[key].push(index);
      return { key: key, index: index, text: interpolate(pool[index], values) };
    });
  });
}

// 旧引擎基线：按日期哈希取，同一生肖相邻两天可能抽到同一条。
function enginePick(n, key, slot, branch, dateKey) { return (hash(dateKey + ':' + key) + slot) % n; }
// 原洗牌袋估算：个人一轮内不重复，但袋末无可选项时可能与当天其他生肖撞句。
// 仅保留作为历史模拟对照；实际引擎同时满足个人轮次和同日错开约束。
function bagPickFactory() {
  const bags = {};
  function shuffled(n, seed) {
    const items = Array.from({ length: n }, function (_, i) { return i; });
    let s = seed >>> 0;
    for (let i = n - 1; i > 0; i--) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      const j = s % (i + 1); const t = items[i]; items[i] = items[j]; items[j] = t;
    }
    return items;
  }
  return function (n, key, slot, branch, dateKey, used) {
    const id = branch + '|' + key;
    const state = bags[id] || (bags[id] = { bag: [], round: 0 });
    for (let guard = 0; guard <= n; guard++) {
      if (!state.bag.length) { state.bag = shuffled(n, hash(id + '|' + state.round)); state.round++; }
      const index = state.bag.shift();
      if (used.indexOf(index) < 0) return index;
      state.bag.push(index);
    }
    return state.bag.shift();
  };
}
// 取句方式 B（最小改动）：只保证同一生肖相邻两次读同一池不是同一句。
function noAdjacentPickFactory() {
  const last = {};
  return function (n, key, slot, branch, dateKey, used) {
    const id = branch + '|' + key;
    let index = enginePick(n, key, slot, branch, dateKey);
    if (index === last[id]) index = (index + 1) % n;
    for (let guard = 0; used.indexOf(index) >= 0 && guard <= n; guard++) index = (index + 1) % n;
    last[id] = index;
    return index;
  };
}
// 扩充方案用占位句代替真实文案，只用来计数：键是文案池路径，值是新增条数。
function libraryWith(extra) {
  const library = JSON.parse(JSON.stringify(installed));
  Object.keys(extra).forEach(function (path) {
    let pool = library.blocks;
    path.split('.').forEach(function (name) { pool = pool[name]; });
    for (let i = 1; i <= extra[path]; i++) pool.push('〔扩充占位·' + path + i + '〕。');
  });
  return library;
}
const AS_IS = function () { return enginePick; };
const CODEX_11 = { 'opening.steady': 4, 'closing.steady': 4, 'relation.sanhe': 3 };
const VOID_ONLY = { void: 6 };
const TARGETED = {
  void: 6, 'opening.steady': 8, 'closing.steady': 4, 'relation.sanhe': 3,
  'opening.caution': 3, 'opening.supportive': 3, 'closing.caution': 2, 'closing.supportive': 2,
};

// Run the ACTUAL renderer with lossless index markers of identical pool shapes.
// Selection depends on sizes/eligibility, not wording. The following comparison
// against the real text additionally verifies that this instrumentation is faithful.
const indexed = JSON.parse(JSON.stringify(installed));
Object.keys(indexed.blocks).forEach(function (kind) {
  const value = indexed.blocks[kind];
  if (Array.isArray(value)) indexed.blocks[kind] = value.map(function (_, i) { return JSON.stringify([kind, i]); });
  else Object.keys(value).forEach(function (key) {
    value[key] = value[key].map(function (_, i) { return JSON.stringify([kind + ':' + key, i]); });
  });
});
indexed.partSeparator = '\n';
const actualIndices = new Map();
days.forEach(function (day) {
  copyV1.renderDay(day, indexed).forEach(function (item) {
    item.text.split('\n').forEach(function (line) {
      const entry = JSON.parse(line);
      actualIndices.set(day.dateKey + '|' + item.branch + '|' + entry[0], entry[1]);
    });
  });
});
function actualEnginePick(n, key, slot, branch, dateKey) {
  const index = actualIndices.get(dateKey + '|' + branch + '|' + key);
  if (index === undefined || index >= n) throw new Error('Missing actual engine selection: ' + key);
  return index;
}
// 自检：本地组段必须与实际引擎逐字一致，否则下面的统计不可信。
days.slice(0, 60).forEach(function (day) {
  const mine = compose(day, installed, actualEnginePick).map(function (parts) {
    return parts.map(function (part) { return part.text; }).join(installed.partSeparator);
  });
  copyV1.renderDay(day, installed).forEach(function (item, i) {
    if (item.text !== mine[i]) throw new Error('组段逻辑与引擎不一致: ' + day.dateKey);
  });
});

// 「重复」指同一生肖在同一池里再次读到同一条句子；不衡量意思相近的不同句子。
function measure(label, library, pickFactory, showPools) {
  const pick = pickFactory();
  const perPool = {};
  const lastSeen = {};
  const lastUse = {};
  let sentences = 0, repeat7 = 0, repeat30 = 0, cardsWith7 = 0, cardsWith30 = 0;
  days.forEach(function (day, dayIndex) {
    compose(day, library, pick).forEach(function (parts, branch) {
      let hit7 = false, hit30 = false;
      parts.forEach(function (part) {
        const id = branch + '|' + part.key;
        const seenMap = lastSeen[id] || (lastSeen[id] = {});
        const poolPath = part.key.split(':');
        const poolSize = poolPath.length === 1 ? library.blocks[poolPath[0]].length : library.blocks[poolPath[0]][poolPath[1]].length;
        const pool = perPool[part.key] || (perPool[part.key] = { uses: 0, consecutive: 0, within7: 0, within30: 0, n: poolSize });
        sentences++; pool.uses++;
        if (lastUse[id] === part.index) pool.consecutive++;
        const previous = seenMap[part.index];
        if (previous !== undefined) {
          const gap = dayIndex - previous;
          if (gap <= 7) { repeat7++; pool.within7++; hit7 = true; }
          if (gap <= 30) { repeat30++; pool.within30++; hit30 = true; }
        }
        seenMap[part.index] = dayIndex; lastUse[id] = part.index;
      });
      if (hit7) cardsWith7++;
      if (hit30) cardsWith30++;
    });
  });
  const months = count / 30;
  console.log('\n== ' + label + ' ==');
  console.log('每个生肖每 30 天（30 张卡）：7 日内重复的句子 ' + (repeat7 / 12 / months).toFixed(1) +
    ' 句，30 日内重复 ' + (repeat30 / 12 / months).toFixed(1) + ' 句；带 7 日内重复句的卡 ' + (cardsWith7 / 12 / months).toFixed(1) +
    ' 张，带 30 日内重复句的卡 ' + (cardsWith30 / 12 / months).toFixed(1) + ' 张');
  if (showPools) {
    console.log('  池 ｜ 条数 ｜ 每生肖每 60 天用到 ｜ 相邻两次同一句 ｜ 7 日内重复 ｜ 30 日内重复');
    Object.keys(perPool).map(function (key) { return Object.assign({ key: key }, perPool[key]); })
      .sort(function (a, b) { return b.within30 - a.within30 || b.uses - a.uses; })
      .slice(0, 16)
      .forEach(function (p) {
        console.log('  ' + p.key + ' ｜ ' + p.n + ' ｜ ' + (p.uses / 12 / (count / 60)).toFixed(1) + ' 次 ｜ ' +
          (100 * p.consecutive / p.uses).toFixed(0) + '% ｜ ' + (100 * p.within7 / p.uses).toFixed(0) + '% ｜ ' +
          (100 * p.within30 / p.uses).toFixed(0) + '%');
      });
  }
  return perPool;
}

console.log('窗口：' + START + ' 起 ' + count + ' 天，12 个生肖各算一位每天只看自己那张卡的读者。每卡最多 ' +
  Math.max.apply(null, Object.keys(copyV1.PART_BUDGET).map(function (key) { return copyV1.PART_BUDGET[key]; })) + ' 句（平顺 ' +
  copyV1.PART_BUDGET.steady + ' 句）。');
measure('当前引擎实际取句', installed, function () { return actualEnginePick; }, true);
measure('旧日期哈希基线（同一文案库）', installed, AS_IS, false);
measure('只补旬空段 4 → 10 条', libraryWith(VOID_ONLY), AS_IS, false);
measure('只按建议补 11 条（平顺开场 4、平顺收尾 4、三合解释 3）', libraryWith(CODEX_11), AS_IS, false);
measure('只改取句：相邻两次不同', installed, noAdjacentPickFactory, false);
measure('原洗牌袋模拟（非当前引擎）', installed, bagPickFactory, false);
measure('补 11 条 + 原洗牌袋模拟', libraryWith(CODEX_11), bagPickFactory, false);
measure('针对性补 31 条（旬空 10、平顺开场 16、平顺收尾 12、三合 6、特吉与带衰开场 9、收尾 7）+ 原洗牌袋模拟', libraryWith(TARGETED), bagPickFactory, true);
