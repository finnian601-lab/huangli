// H5 冒烟测试：DOM 桩环境下加载 dist/app.js，验证 coverflow 轮盘的构建与交互
// 用法：node tools/smoke-h5.js
function makeEl() {
  const handlers = {};
  return {
    innerHTML: '', textContent: '', style: {}, children: [],
    classList: {
      _set: {},
      add(c) { this._set[c] = true; },
      remove(c) { delete this._set[c]; },
      toggle(c, force) {
        if (typeof force === 'boolean') { this._set[c] = force; }
        else { this._set[c] = !this._set[c]; }
        return this._set[c];
      },
      contains(c) { return !!this._set[c]; },
    },
    addEventListener(ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); },
    fire(ev, arg) { (handlers[ev] || []).forEach(function (fn) { fn(arg || { target: null }); }); },
    getAttribute() { return null; },
    querySelectorAll() { return []; },
    appendChild(c) { this.children.push(c); return c; },
    remove() {},
  };
}

const els = {};
const docListeners = {};
global.document = {
  getElementById(id) { els[id] = els[id] || makeEl(); return els[id]; },
  createElement() { return makeEl(); },
  querySelectorAll() { return []; },
  addEventListener(ev, fn) { docListeners[ev] = fn; },
  body: makeEl(),
};
global.localStorage = {
  _s: { myZodiac: '7' }, // 预选属羊（羊=地支未=序7）
  getItem(k) { return this._s[k] || null; },
  setItem(k, v) { this._s[k] = v; },
};
global.navigator = {};

const content = require('../utils/engine/content');
require('./h5/dist/app.js');
docListeners['DOMContentLoaded']();
// 今天牌堆里某个生肖的那张卡（用来对比浮卡确实换成了明天）
function byBranchToday(b) {
  return content.getDay(content.dateKeyOf(new Date())).rank.filter(function (x) { return x.branch === b; })[0];
}

let fail = 0;
function ok(cond, msg) {
  if (cond) { console.log('  ✓ ' + msg); }
  else { fail++; console.log('  ✗ ' + msg); }
}

const stage = els.cfStage;
ok((els.topline.textContent || '').indexOf('星期') >= 0, '头部金线行渲染星期：' + els.topline.textContent);
ok((els.dateBig.textContent || '').indexOf('年') >= 0, '鎏金大字行渲染：' + els.dateBig.textContent);
ok((els.dateSub.innerHTML || '').indexOf('日') >= 0, '干支细行渲染');
ok(stage.children.length === 12, '轮盘 12 张卡（实际 ' + stage.children.length + '）');
ok(stage.children[7] && stage.children[7].children[0] && stage.children[7].children[0].classList.contains('cf-flipped') === false, '初始未翻面');

// 点击中心卡（7=羊）→ 翻出运势
stage.children[7].fire('click');
ok(stage.children[7].children[0].classList.contains('cf-flipped') === true, '点击中心卡翻出运势');

// 左滑（dx 为负 → 下一张，8=猴）
stage.fire('pointerdown', { clientX: 300 });
stage.fire('pointermove', { clientX: 160 });
stage.fire('pointerup', { clientX: 160 });
ok((stage.children[8].style.transform || '').indexOf('translateX(0.00%)') >= 0, '滑动后第 8 卡（猴）居中放大');
ok((stage.children[8].style.transform || '').indexOf('rotate(0.0deg)') >= 0, '中心卡无扇形角');
ok((stage.children[7].style.transform || '').indexOf('rotate(-12.0deg)') >= 0, '左邻卡带对称扇形角（-12°）');
ok(stage.children[9] && (stage.children[9].style.transform || '').indexOf('rotate(12.0deg)') >= 0, '右邻卡带对称扇形角（+12°）');
ok(parseFloat(stage.children[6].style.opacity) === 0, '第二邻卡隐入牌堆（透明）');
ok(stage.children[7].children[0].classList.contains('cf-flipped') === false, '滑走后翻回背面（新版要求）');

// 排行/黄历面板内容照常（现位于滑出面板内）
ok((els['panel-ranking'].innerHTML || '').indexOf('特吉') >= 0, '排行面板渲染');
// NO.x 名次只在旧规则（legacy）下存在；新规则（v1）不排名次，跟随发布配置断言
const release = require('../utils/engine/release.js');
if (release.profile === 'legacy') {
  ok((els['panel-ranking'].innerHTML || '').indexOf('NO.1') >= 0, '排行面板保留 NO.x');
} else {
  ok((els['panel-ranking'].innerHTML || '').indexOf('NO.') === -1, '新规则不显示名次 NO.x');
  ok((els['panel-ranking'].innerHTML || '').indexOf('吉中带阻') >= 0 || (els['panel-ranking'].innerHTML || '').indexOf('平顺') >= 0, '新规则状态名来自文案库');
}
ok((els['panel-almanac'].innerHTML || '').indexOf('今日宜忌') >= 0, '黄历面板渲染');
ok((els['panel-almanac'].innerHTML || '').indexOf('五行穿衣') >= 0, '穿衣指南渲染');
// 2026-11 审计：每日卦象原算法与原文不符，已下线，面板不得再出现该板块
ok((els['panel-almanac'].innerHTML || '').indexOf('卦象') === -1, '黄历面板不含卦象（已下线）');
ok((els['panel-almanac'].innerHTML || '').indexOf('js-item') >= 0, '吉时渲染');

// 底部导航 → 滑出面板交互
els.btnAlmanac.fire('click');
ok(els['sheet-almanac'].classList.contains('open') === true, '点导航弹出黄历面板');
els.sheetMask.fire('click');
ok(els['sheet-almanac'].classList.contains('open') === false, '点遮罩收起面板');
els.btnRank.fire('click');
ok(els['sheet-ranking'].classList.contains('open') === true, '点导航弹出排行面板');
els.sheetMask.fire('click');
els.btnPick.fire('click');
ok(els['sheet-picker'].classList.contains('open') === true, '点导航弹出生肖选择');
ok((els.zodiacGrid.innerHTML || '').indexOf('cell') >= 0, '生肖网格渲染');

// 防误触保护期（50ms）过后，新中心卡可点击翻面
setTimeout(function () {
  stage.children[8].fire('click');
  ok(stage.children[8].children[0].classList.contains('cf-flipped') === true, '新中心卡点击可翻');
  // 回归：真实点按链路（pointerdown→pointerup→click）不能被松手抑制吃掉
  stage.fire('pointerdown', { clientX: 195 });
  stage.fire('pointerup', { clientX: 195 });
  stage.children[8].fire('click');
  ok(stage.children[8].children[0].classList.contains('cf-flipped') === false, '真实点按链路可翻回（松手抑制不挡点按）');

  // ===== 今天 ⇄ 明天：在正中那张卡上上滑，今天这张向上飞出、明天那张从下方升上来补到原位；点一下或下滑换回 =====
  const centre = function () { return stage.children[8]; };
  const centreFlipped = function () { return centre().children[0].classList.contains('cf-flipped'); };
  const backFace = function () { return centre().children[0].children[1]; };  // inner 的第二个面：运势文字
  const peekAt = function () { return els.peekCard.style.transform || ''; };    // 明天那张的位置：translateY(480px) 在下方待命，translateY(0px) 在原位
  const home = 'translateX(0.00%) translateY(0px) rotate(0.0deg) scale(1.000)';
  const gone = 'translateY(-480.0px) ' + home;                                   // 今天这张飞出卡牌区后的位置
  const tmItem = content.getDay(content.dateKeyOf(new Date(Date.now() + 86400000))).rank.filter(function (x) { return x.branch === 8; })[0];
  const flick = function (y0, y1, t0) {   // 一次「快甩」：60ms 内划过 |y1 - y0| 像素
    stage.fire('pointerdown', { clientX: 195, clientY: y0, timeStamp: t0 });
    stage.fire('pointermove', { clientX: 195, clientY: (y0 + y1) / 2, timeStamp: t0 + 30 });
    stage.fire('pointerup', { clientX: 195, clientY: y1, timeStamp: t0 + 60 });
  };
  const tap = function () {
    stage.fire('pointerdown', { clientX: 195, clientY: 420 });
    stage.fire('pointerup', { clientX: 195, clientY: 420 });
    centre().fire('click');   // 卡自己的点击处理
    stage.fire('click');      // 再冒泡到卡牌区
  };

  centre().fire('click');
  ok(centreFlipped() === true, '先翻开中心卡');
  ok(backFace().children.length === 4 && backFace().children[3].textContent === '✦ 上滑看明日运势 ✦', '运势面底部只有一行提示：上滑看明日运势');
  // 手指向下滑了一点（像点按时手抖）：不换卡，不把卡翻回去，明天那张也不动
  stage.fire('pointerdown', { clientX: 195, clientY: 400 });
  stage.fire('pointermove', { clientX: 194, clientY: 432 });
  stage.fire('pointerup', { clientX: 194, clientY: 432 });
  centre().fire('click');
  ok(centreFlipped() === true && peekAt() === 'translateY(480.0px)' && !els.peekMask.classList.contains('on'), '手指下滑：不换卡、不误翻');
  // 慢慢往上拖 60px：两张卡一起往上走（今天这张向上，明天那张从下方跟上来）
  stage.fire('pointerdown', { clientX: 195, clientY: 420, timeStamp: 1000 });
  stage.fire('pointermove', { clientX: 195, clientY: 360, timeStamp: 1030 });
  ok(centre().style.transform === 'translateY(-102.9px) ' + home && peekAt() === 'translateY(377.1px)', '上滑途中两张卡一起往上走');
  // 停一下再松手（没有速度）：拖得不远，回到今天
  stage.fire('pointerup', { clientX: 195, clientY: 360, timeStamp: 1150 });
  ok(centre().style.transform === home && peekAt() === 'translateY(480.0px)', '慢慢拖 60px 就松手：回到今天');
  // 轻轻一甩（60px / 60ms）：换到明天
  flick(420, 360, 2000);
  ok(peekAt() === 'translateY(0.0px)' && centre().style.transform === gone, '轻轻一甩：今天这张飞出，明天这张升到原位');
  ok(els.peekMask.classList.contains('on') === true && els.peekVeil.style.opacity === '0.720', '明天在原位时页面其它部分与牌堆压暗');
  ok(els.peekName.textContent === '属' + tmItem.zodiac && els.peekText.textContent === tmItem.text && els.peekStar.textContent === tmItem.starLine,
    '升上来的是这个生肖明天的运势');
  ok(tmItem.text !== byBranchToday(8).text, '明天和今天同一生肖的正文不是同一段');
  ok(centreFlipped() === true, '上滑不改变今天这张的翻面状态');
  // 明天在原位时：左右滑不换生肖
  const neighbour = stage.children[9].style.transform;
  stage.fire('pointerdown', { clientX: 300, clientY: 420, timeStamp: 3000 });
  stage.fire('pointermove', { clientX: 160, clientY: 420, timeStamp: 3060 });
  stage.fire('pointerup', { clientX: 160, clientY: 420, timeStamp: 3120 });
  ok(peekAt() === 'translateY(0.0px)' && stage.children[9].style.transform === neighbour, '明天在原位时，左右滑不换生肖');
  // 点卡牌区：换回今天
  tap();
  ok(peekAt() === 'translateY(480.0px)' && centre().style.transform === home && !els.peekMask.classList.contains('on'), '点一下：换回今天');
  ok(centreFlipped() === true, '换回今天时，今天这张保持着原来的翻面状态');
  // 再甩到明天，然后往下一甩：换回今天
  flick(420, 360, 4000);
  ok(peekAt() === 'translateY(0.0px)', '再甩到明天');
  flick(360, 420, 5000);
  ok(peekAt() === 'translateY(480.0px)' && centre().style.transform === home, '往下一甩：换回今天');
  // 在今天这张上快往下一划（像想滚页面）：只轻轻让一下，换卡不越界、牌堆不会变空
  flick(360, 420, 5500);
  ok(peekAt() === 'translateY(480.0px)' && centre().style.transform === home && !els.peekMask.classList.contains('on'), '今天在位时快往下一划：停在今天');
  // 明天在位时再往上一划：停在明天，两张卡不会一起飞出去
  flick(420, 360, 6000);
  flick(360, 300, 6500);
  ok(peekAt() === 'translateY(0.0px)' && centre().style.transform === gone, '明天在位时再往上一划：停在明天');
  tap();
  ok(peekAt() === 'translateY(480.0px)' && centre().style.transform === home, '点一下：换回今天');
  // 换回之后，翻卡照常
  tap();
  ok(centreFlipped() === false, '换回今天后，点卡翻回生肖面');
  // 换回之后，左右滑照常
  stage.fire('pointerdown', { clientX: 300, clientY: 420, timeStamp: 6000 });
  stage.fire('pointermove', { clientX: 160, clientY: 420, timeStamp: 6060 });
  stage.fire('pointerup', { clientX: 160, clientY: 420, timeStamp: 6120 });
  ok(stage.children[9].style.transform.indexOf('translateX(0.00%)') === 0, '换回今天后，左右滑照常换生肖');

  console.log('\n===== 冒烟结果：失败 ' + fail + ' =====');
  if (fail) process.exitCode = 1;
}, 80);
