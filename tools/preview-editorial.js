// 只读的文案审读工具：把已编写的文案库套在真实计算结果上打印出来，供人工审阅。
// 不安装、不激活、不写任何产品文件，也不改动计算规则。
// 用法：
//   node tools/preview-editorial.js                     今天，完整十二生肖
//   node tools/preview-editorial.js 2026-11-24          指定某一天
//   node tools/preview-editorial.js 2026-11-24 14       自某日起连续多天（每行一生肖）
//   node tools/preview-editorial.js --stats 14          只看连续多天的重复与长度统计
// 审读时会标出：同日重复句、卡内重复短语、超过卡面长度的正文、超过段数上限的正文、需人工确认的词。
const fs = require('fs');
const path = require('path');
const content = require('../utils/engine/content');
const copyV1 = require('../utils/engine/copy-v1');

const ROOT = path.resolve(__dirname, '..');
const LIBRARY = path.resolve(ROOT, 'editorial', 'copy-library.authored.json');
function inside(target) {
  const rel = path.relative(ROOT, path.resolve(target));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}
if (!inside(LIBRARY)) throw new Error('library path must stay inside the project root');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
// 仅供审读时提示：占卜改运类断语、绝对化承诺、个人八字口径
const WATCH_WORDS = ['算命', '占卜', '改运', '转运', '化解', '预测', '风水', '开光', '注定', '必然', '一定', '灾', '凶', '祸',
  '八字', '命盘', '日主', '身旺', '身弱', '排盘', '三刑', '化局', '合化', '烂桃花', '第几名', '垫底', '第一名'];

const library = JSON.parse(fs.readFileSync(LIBRARY, 'utf8').replace(/^\uFEFF/, ''));
copyV1.validateLibrary(library);
content.setEditorialLibrary(library);

let start = process.argv[2] && process.argv[2] !== '--stats' ? process.argv[2] : content.dateKeyOf(new Date());
let count = 1;
let statsOnly = false;
if (process.argv[2] === '--stats') { statsOnly = true; start = content.dateKeyOf(new Date()); count = Number(process.argv[3] || 14); }
else if (process.argv[3] !== undefined) count = Number(process.argv[3]);
if (!DATE_RE.test(start)) throw new Error('date must look like YYYY-MM-DD');
if (!Number.isInteger(count) || count < 1 || count > 60) throw new Error('count must be 1..60');

const startTime = Date.parse(start + 'T00:00:00Z');
const days = [];
for (let i = 0; i < count; i++) {
  days.push(content.getDay(new Date(startTime + i * 86400000).toISOString().slice(0, 10), 'v1'));
}

// 卡面上一段一行，段与段之间用换行符分隔；审读时先去掉换行符再断句。
function sentences(text) { return text.replace(/\n+/g, '').split(/(?<=[。！？])/).filter(Boolean); }
// 卡面容量：2026-11-30 把三年 13,152 张卡在浏览器里按 360 / 390 宽度逐张量过排版，
// 正文（不含换行）最长 145 字、星语行最长 22 字的卡都能完整显示；更长的卡没量过，必须先复测排版。
const CARD_TEXT_LIMIT = 145;
const CARD_STAR_LIMIT = 22;
const maxParts = Math.max.apply(null, Object.keys(copyV1.PART_BUDGET).map(function (key) { return copyV1.PART_BUDGET[key]; }));
function longestCommon(a, b) {
  let best = 0, end = 0; const row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = b.length; j >= 1; j--) {
      row[j] = a[i - 1] === b[j - 1] ? row[j - 1] + 1 : 0;
      if (row[j] > best) { best = row[j]; end = i; }
    }
  }
  return a.slice(end - best, end);
}
// 同一张卡里，不同句子之间重复出现的短语（5 字及以上）
function repeatPhrases(parts) {
  const found = new Set();
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      let a = parts[i], b = parts[j];
      for (let k = 0; k < 4; k++) {
        const common = longestCommon(a, b);
        if (common.length < 5) break;
        const piece = common.split(/[，、：；。！？—\s]/).sort(function (x, y) { return y.length - x.length; })[0];
        if (piece.length >= 5) found.add(piece);
        a = a.split(common).join('#'); b = b.split(common).join('#');
      }
    }
  }
  return Array.from(found);
}

let problems = 0;
const perZodiac = {};
let tooLong = 0, tooMany = 0, repeated = 0;
days.forEach(function (day) {
  const seen = {};
  const labelOf = {};
  day.groups.forEach(function (g) { g.items.forEach(function (it) { labelOf[it.branch] = g.name; }); });
  if (!statsOnly) {
    console.log('\n===== ' + day.facts.dateKey + ' ' + day.almanac.dayGz + '日 ｜ ' +
      day.groups.map(function (g) { return g.name + '·' + g.items.map(function (i) { return i.zodiac; }).join(''); }).join('  ') + ' =====');
  }
  day.rank.forEach(function (it) {
    sentences(it.text).forEach(function (s) { (seen[s] = seen[s] || []).push(it.zodiac); });
    (perZodiac[it.zodiac] = perZodiac[it.zodiac] || []).push(it);
    if (!it.text.startsWith('属' + it.zodiac + '人')) { problems++; console.log('  ✗ 开头不是「属' + it.zodiac + '人」: ' + it.text.slice(0, 20)); }
    if (/undefined|[{}<>]/.test(it.text + it.starLine)) { problems++; console.log('  ✗ 残留占位符: ' + it.text); }
    const hit = WATCH_WORDS.filter(function (w) { return it.text.indexOf(w) >= 0 || it.starLine.indexOf(w) >= 0; });
    if (hit.length) { problems++; console.log('  ⚠ ' + day.facts.dateKey + ' ' + it.zodiac + ' 含需人工确认的词 [' + hit.join('、') + ']: ' + it.text.slice(0, 40) + '…'); }
    // 上限按「段」计（卡面上一段一行）；重复短语按「句」查。
    const parts = it.text.split('\n').filter(Boolean); const chars = it.text.replace(/\n+/g, '').length;
    if (chars > CARD_TEXT_LIMIT) { problems++; tooLong++; console.log('  ✗ 正文超过 ' + CARD_TEXT_LIMIT + ' 字，超出已实测的卡面容量，需要复测排版: ' + day.facts.dateKey + ' ' + it.zodiac + '（' + chars + ' 字）'); }
    if (it.starLine.length > CARD_STAR_LIMIT) { problems++; tooLong++; console.log('  ✗ 星语行超过 ' + CARD_STAR_LIMIT + ' 字，会多占一行，超出已实测的卡面容量，需要复测排版: ' + day.facts.dateKey + ' ' + it.zodiac + '（' + it.starLine.length + ' 字）'); }
    const limit = copyV1.PART_BUDGET[it.state] || maxParts;
    if (parts.length > limit) { problems++; tooMany++; console.log('  ✗ 段数超过上限 ' + limit + ': ' + day.facts.dateKey + ' ' + it.zodiac + '（' + parts.length + ' 段）'); }
    repeatPhrases(sentences(it.text)).forEach(function (phrase) { problems++; repeated++; console.log('  ✗ 卡内重复短语「' + phrase + '」: ' + day.facts.dateKey + ' ' + it.zodiac); });
    if (!statsOnly) {
      console.log('  [' + it.tierName + '] ' + it.starLine);
      console.log('      ' + it.text);
    }
  });
  Object.keys(seen).forEach(function (s) {
    if (seen[s].length > 1) { problems++; console.log('  ✗ ' + day.facts.dateKey + ' 同日重复句（' + seen[s].join('/') + '）: ' + s.slice(0, 30)); }
  });
});

// 连续多天：每个生肖读到的句子新鲜度
console.log('\n----- 连续 ' + days.length + ' 天审读统计 -----');
let total = 0, minLen = Infinity, maxLen = 0, sentencesTotal = 0;
days.forEach(function (day) {
  day.rank.forEach(function (it) {
    total++; const n = it.text.replace(/\n+/g, '').length;
    minLen = Math.min(minLen, n); maxLen = Math.max(maxLen, n); sentencesTotal += sentences(it.text).length;
  });
});
console.log('条数 ' + total + ' ｜ 正文字数 最短 ' + minLen + ' / 平均 ' + Math.round(total && days.reduce(function (s, d) { return s + d.rank.reduce(function (x, i) { return x + i.text.length; }, 0); }, 0) / total) + ' / 最长 ' + maxLen + ' ｜ 平均句数 ' + (sentencesTotal / total).toFixed(1));
if (days.length > 1) {
  const fresh = Object.keys(perZodiac).map(function (z) {
    const all = []; perZodiac[z].forEach(function (it) { sentences(it.text).slice(1).forEach(function (s) { all.push(s); }); });
    const uniq = Array.from(new Set(all));
    return { zodiac: z, all: all.length, uniq: uniq.length, texts: new Set(perZodiac[z].map(function (it) { return it.text; })).size };
  });
  console.log('逐生肖（' + days.length + ' 天内）：生肖｜不同正文数｜正文句总数｜不同句数');
  fresh.forEach(function (f) { console.log('  ' + f.zodiac + ' ｜ ' + f.texts + ' 篇 ｜ ' + f.all + ' 句 ｜ ' + f.uniq + ' 句不同'); });
}
const stateUse = {};
days.forEach(function (day) { day.rank.forEach(function (it) { stateUse[it.tierName] = (stateUse[it.tierName] || 0) + 1; }); });
console.log('状态分布: ' + Object.keys(stateUse).map(function (k) { return k + ' ' + stateUse[k]; }).join(' ｜ '));
console.log('超出已实测的卡面容量（正文 ' + CARD_TEXT_LIMIT + ' 字 / 星语行 ' + CARD_STAR_LIMIT + ' 字）: ' + tooLong + ' ｜ 超过段数上限: ' + tooMany + ' ｜ 卡内重复短语: ' + repeated);
console.log('需人工处理的提示数: ' + problems);
