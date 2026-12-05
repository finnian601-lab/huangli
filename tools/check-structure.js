// 结构自检：JSON 合法性 / 页面注册 / 组件 / 事件处理器 / 引擎加载
// 用法：node tools/check-structure.js
// （JS 语法检查请另跑：node --check 各文件）
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
let fail = 0;

function ok(cond, msg) {
  if (cond) { console.log('  ✓ ' + msg); }
  else { fail++; console.log('  ✗ ' + msg); }
}

// 目录遍历：结果强制约束在 root 内（边界校验，防路径穿越）
function walk(dir, out) {
  const resolvedRoot = path.resolve(root);
  fs.readdirSync(dir).forEach(function (f) {
    if (['node_modules', '.git', '.github', 'artifacts'].indexOf(f) >= 0) return;
    const p = path.resolve(dir, f);
    if (!p.startsWith(resolvedRoot + path.sep)) return;
    if (p.startsWith(path.join(resolvedRoot, 'tools'))) return; // 本脚本只查小程序主体
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  });
  return out;
}

console.log('===== 1. app.json 页面完整性 =====');
const appJson = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const projectConfig = JSON.parse(fs.readFileSync(path.join(root, 'project.config.json'), 'utf8'));
['tools', 'docs', 'editorial'].forEach(function (folder) {
  ok(projectConfig.packOptions.ignore.some(function (entry) { return entry.type === 'folder' && entry.value === folder; }),
    '开发及文案交接材料不进入小程序包：' + folder);
});
appJson.pages.forEach(function (p) {
  const base = path.join(root, p);
  ok(['.js', '.wxml', '.json', '.wxss'].every(function (ext) { return fs.existsSync(base + ext); }),
    '页面四件套齐全：' + p);
});

console.log('===== 2. JSON 可解析 =====');
walk(root, []).filter(function (p) { return p.endsWith('.json'); })
  .forEach(function (p) {
    try { JSON.parse(fs.readFileSync(p, 'utf8')); ok(true, 'JSON 合法：' + path.relative(root, p)); }
    catch (e) { ok(false, 'JSON 解析失败：' + path.relative(root, p) + ' ' + e.message); }
  });

console.log('===== 3. WXML 事件处理器存在 =====');
appJson.pages.forEach(function (p) {
  const dir = path.dirname(path.join(root, p));
  const name = path.basename(p);
  const wxml = fs.readFileSync(path.join(dir, name + '.wxml'), 'utf8');
  const js = fs.readFileSync(path.join(dir, name + '.js'), 'utf8');
  const matches = wxml.match(/(?:bindtap|catchtap|bind:select|bind:close)="[^"]+"/g) || [];
  matches.forEach(function (mm) {
    const h = mm.split('"')[1];
    ok(js.indexOf(h) >= 0, name + ' 处理器已定义：' + h);
  });
});

console.log('===== 4. 组件注册与文件 =====');
const idxJson = JSON.parse(fs.readFileSync(path.join(root, 'pages/index/index.json'), 'utf8'));
const compPath = idxJson.usingComponents['zodiac-picker'];
ok(!!compPath, 'index.json 引用了 zodiac-picker：' + compPath);
const compBase = path.join(root, compPath.slice(1));
ok(['.js', '.wxml', '.json', '.wxss'].every(function (ext) { return fs.existsSync(compBase + ext); }),
  '组件四件套齐全');

console.log('===== 5. 引擎加载与今日数据 =====');
const content = require('../utils/engine/content.js');
const today = content.getDay(content.dateKeyOf(new Date()));
ok(today.rank.length === 12, '今日 12 生肖排行生成');
ok(today.rank.every(function (r) { return r.text && r.text.length >= 20; }), '今日文案全部生成');
ok(today.dress.length === 5, '穿衣五档生成');
// NO.1—12 名次只在旧规则（legacy）下存在；新规则（v1）不排名次
const sample = content.getDay('2026-09-17', 'legacy');
ok(sample.rank[0].zodiac === '羊' && sample.rank[0].rank === 1, 'legacy 规则下 9/17 首位=未羊 NO.1');
ok(today.groups.every(function (g) { return g.items.length > 0; }), '今日分组均非空');

console.log('\n===== 结果：失败 ' + fail + ' =====');
if (fail) process.exitCode = 1;
