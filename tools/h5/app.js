// H5 入口：复用小程序同一套引擎（utils/engine/*），纯浏览器运行。
// 首页为 coverflow 生肖卡轮盘：鼠→猪固定序，左右滑动换卡，点击中心卡翻面（头像面 ⇄ 运势文字面），
// 每张卡的翻面状态独立记忆（滑走再滑回来保持）。
// 在正中那张卡上上滑：今天这张向上飞出，这张卡明天的样子从下方升上来补到原位（跟手、轻甩即成，
// 与左右滑同一种手感），点一下或下滑换回；页面本身始终是今天。
const content = require('../../utils/engine/content.js');
const zodiac = require('../../utils/engine/zodiac.js');

function el(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

const KEY_ZODIAC = 'myZodiac';
let day = null;
let myBranch = -1;

// 转盘摊牌参数：两侧各露一张（对称同角同缩放），其余隐入两侧牌堆（与小程序一致）
const FAN_GAP = 52, STACK_STEP = 7, FAN_ANGLE = 12, FAN_LIFT = 5, FADE_END = 1.55;

let cardNodes = [];   // [{root, inner, hintF, hintB}]
let flipped = [];     // 每卡翻面状态（会话内记忆）
let pos = 0;
let hasZodiac = false;
let tomorrow = null;   // 明天那一整天（本地按规则算出，不联网）；拿不到时上滑不生效、也不显示提示

// 存储被浏览器禁用或已满时，本页仍能读取日运并在换日后保留本次选择。
let temporaryBranch = -1;
function getMyBranch() {
  if (temporaryBranch >= 0) return temporaryBranch;
  let v;
  try { v = localStorage.getItem(KEY_ZODIAC); }
  catch { return myBranch; }
  const n = parseInt(v, 10);
  return isNaN(n) || n < 0 || n > 11 ? -1 : n;
}

function renderHead() {
  const a = day.almanac;
  el('topline').textContent = a.weekday + ' · ' + a.month + '月' + a.day + '日';
  if (a.inWindow) {
    el('dateBig').textContent = a.yearGz + '年 ' + a.lunar;
    el('dateSub').innerHTML = esc(a.monthGz + '月 ' + a.dayGz + '日')
      + ' · <b>' + esc(a.dayWuxing) + '日</b> · ' + esc(a.chongDesc + '（' + a.sha + '）');
    el('almanacTitle').textContent = '今日黄历 · ' + a.dayGz + '日';
  } else {
    el('dateBig').textContent = a.dayGz + '日';
    el('dateSub').innerHTML = '五行属<b>' + esc(a.dayWuxing) + '</b>';
    el('almanacTitle').textContent = '今日黄历';
  }
}

// 「紧凑字号」卡：星语行会换成两行、正文又长的少数卡，字号小半档，保证正文不被卡面截断。
// 门槛来自三年 13,152 张卡在 360 / 390 宽度下的实测：命中的卡（约 0.6%）用紧凑字号后最少还余 1 行，
// 没命中的卡在正常字号下都放得下。改文案后用 `node tools/preview-editorial.js --stats 60` 复查。
const COMPACT_STAR = 19;
const COMPACT_TEXT = 126;
function isCompactCard(it) {
  return it.starLine.length >= COMPACT_STAR && it.text.replace(/\n/g, '').length >= COMPACT_TEXT;
}

// ===== Coverflow 轮盘 =====
function buildCoverflow() {
  const stage = el('cfStage');
  stage.innerHTML = '';
  cardNodes = [];
  for (let b = 0; b < 12; b++) {
    const it = byBranchOf(b);
    const root = document.createElement('div');
    root.className = 'cf-card';
    root.datasetIndex = b;

    const inner = document.createElement('div');
    inner.className = 'cf-inner';

    // 默认面：生肖头像
    const front = document.createElement('div');
    front.className = 'face cf-front';
    const sealWrap = document.createElement('div');
    sealWrap.className = 'cf-seal-wrap';
    const seal = document.createElement('div');
    seal.className = 'seal';
    const emoji = document.createElement('span');
    emoji.className = 'seal-emoji';
    emoji.textContent = it.emoji;
    seal.appendChild(emoji);
    const zoChar = document.createElement('span');
    zoChar.className = 'zo-char serif';
    zoChar.textContent = it.zodiac;
    sealWrap.appendChild(seal);
    sealWrap.appendChild(zoChar);
    const hintF = document.createElement('div');
    hintF.className = 'flip-hint';
    front.appendChild(sealWrap);
    front.appendChild(hintF);

    // 翻面：运势文字
    const back = document.createElement('div');
    back.className = 'face cf-back';
    const row = document.createElement('div');
    row.className = 'zo-row';
    row.innerHTML =
      '<span class="zo-emoji">' + it.emoji + '</span>' +
      '<span class="zo-name serif">属' + esc(it.zodiac) + '</span>' +
      '<span class="tier tier-' + it.tier + '">' + esc(it.tierName || zodiac.TIER_NAME[it.tier]) + '</span>';
    const star = document.createElement('div');
    star.className = 'star-line serif';
    star.textContent = it.starLine;
    const text = document.createElement('div');
    text.className = 'fortune-text';
    if (isCompactCard(it)) text.classList.add('compact');
    text.textContent = it.text;
    // 运势面底部只有这一行提示（用户 2026-11-30 定）：取得到明天时提示上滑，取不到时退回「点我翻回生肖」
    const hintB = document.createElement('div');
    hintB.className = 'flip-hint';
    hintB.textContent = tomorrow ? '✦ 上滑看明日运势 ✦' : '✦ 点我翻回生肖 ✦';
    back.appendChild(row);
    back.appendChild(star);
    back.appendChild(text);
    back.appendChild(hintB);

    inner.appendChild(front);
    inner.appendChild(back);
    root.appendChild(inner);
    stage.appendChild(root);
    root.addEventListener('click', function () { onCardTap(b); });
    cardNodes.push({ root: root, inner: inner, hintF: hintF });
  }
  updateLayout(true);
}

let byBranchCache = [];
function byBranchOf(b) { return byBranchCache[b]; }

// 一张卡相对中心偏移 o 个卡位时的摆位
function layoutTransform(o) {
  const t = Math.abs(o);
  const dir = o < 0 ? -1 : 1;
  const near = Math.min(t, 1);
  const stack = Math.min(Math.max(t - 1, 0), 1.2);
  const tx = dir * (FAN_GAP * near + STACK_STEP * stack);
  const ty = -FAN_LIFT * near;
  const rot = dir * FAN_ANGLE * near;
  const scale = 1 - 0.28 * near;
  return 'translateX(' + tx.toFixed(2) + '%) translateY(' + ty.toFixed(0) + 'px) rotate(' + rot.toFixed(1) + 'deg) scale(' + scale.toFixed(3) + ')';
}

function updateLayout(anim) {
  const stage = el('cfStage');
  stage.classList.toggle('cf-anim', !!anim);
  for (let b = 0; b < 12; b++) {
    const o = b - pos;
    const t = Math.abs(o);
    const op = t <= 1 ? 1 - 0.06 * t : Math.max(0, 1 - (t - 1) / (FADE_END - 1));
    const n = cardNodes[b];
    n.root.style.transform = layoutTransform(o);
    n.root.style.opacity = op.toFixed(2);
    n.root.style.zIndex = 100 - Math.round(Math.min(t, 1.2) * 10);
    // 滑离中心 → 翻回背面（头像面）
    if (t > 0.6 && flipped[b]) flipped[b] = false;
    n.inner.classList.toggle('cf-flipped', !!flipped[b]);
    n.hintF.textContent = hasZodiac ? '✦ 点我翻看运势 ✦' : '✦ 点我选生肖 ✦';
    n.hintF.style.display = t < 0.5 ? '' : 'none';
  }
}

function onCardTap(b) {
  if (suppressClick) return;
  if (peekShown || peekPos > 0) return; // 明天那张在原位（或正在换）时，点击由卡牌区统一处理：换回今天
  if (Math.round(pos) !== b) {
    pos = b; // 点侧卡：滑到它
    updateLayout(true);
    return;
  }
  if (!hasZodiac) {
    openPicker();
    return;
  }
  if (navigator.vibrate) navigator.vibrate(15);
  flipped[b] = !flipped[b];
  cardNodes[b].inner.classList.toggle('cf-flipped', !!flipped[b]);
}

// ===== 手势（pointer events，兼容触屏与鼠标） =====
// 慢拖 1:1 跟手；快甩=确认朝甩方向前进一张（不加码多张，用户定稿），指数减速滑行，
// 停点四舍五入到整数卡位（必有一张居中）；端点有橡皮筋回弹；滑行中按住可截停接着拖。
let dragStartX = 0, dragStartPos = 0, dragMoved = false, suppressClick = false;
let downCaughtGlide = false; // 这次按下截停了滑行（松手不算点击）
let dragStarted = false;     // 已按下（悬停移动不算拖拽）
let dragSamples = [];   // 最近触点采样 [{t,x}]，用于甩动测速
let cardPx = 210; // 卡宽 px 兜底，onload 后实测校准
let dragStartY = 0, dragAxis = '', dragCanPeek = false, dragPeekStart = 0;
let dragCaughtPeek = false; // 这次按下截停了「今天 ⇄ 明天」的滑行（结果不是竖向拖动时，要让它接着滑完）
// dragAxis：'' 未判定 | 'x' 横向换生肖 | 'y' 竖向（今天 ⇄ 明天）

const FLING_MIN_V = 0.35;  // px/ms，低于此视为轻放，仅就近吸附
const FLING_DIR_BIAS = 0.6; // 甩动确认：朝甩动方向偏移的卡位量
const GLIDE_TAU = 95;      // 滑行衰减时间常数 ms
const RUBBER_MAX = 0.35;   // 端点橡皮筋最大越界（卡位）
const PEEK_AXIS_LOCK = 14; // px，竖向位移超过它才判定为竖向手势（比横向的 10 稍宽容，防点按时手指下滑误判）
const PEEK_TRAVEL = 480;   // px，卡面从原位飞出卡牌区（或在下方待命）的距离
const PEEK_DRAG = 280;     // px，手指慢拖这么远算换了一整张；轻甩不看距离、看速度，判定与左右滑相同

const glide = { on: false, target: 0, raf: 0, second: null };

function suppressHold(ms) {
  suppressClick = true;
  setTimeout(function () { suppressClick = false; }, ms);
}

function samplePoint(e) {
  return {
    t: (typeof e.timeStamp === 'number' && e.timeStamp > 0) ? e.timeStamp : Date.now(),
    x: e.clientX,
    y: typeof e.clientY === 'number' ? e.clientY : 0,
  };
}

// 最近约 90ms 内沿某个方向的速度（px/ms）
function flickVelocity(axis) {
  const s = dragSamples;
  if (s.length < 2) return 0;
  const b = s[s.length - 1];
  let a = b;
  let i;
  for (i = s.length - 1; i >= 0; i--) {
    a = s[i];
    if (b.t - s[i].t > 90) break;   // 只取最近 90ms 窗口测速
  }
  const dt = b.t - a.t;
  if (dt < 16) return 0;            // 合成事件/间隔过短，不判甩动
  return (b[axis] - a[axis]) / dt;
}

function rubberClamp(p) {
  if (p < 0) return -Math.min(RUBBER_MAX, -p * 0.25);
  if (p > 11) return 11 + Math.min(RUBBER_MAX, (p - 11) * 0.25);
  return p;
}

function cancelGlide() {
  glide.on = false;
  if (glide.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(glide.raf);
  glide.raf = 0;
}

function catchGlide() {
  cancelGlide();          // pos 停在当前视觉位置，从此处接着拖
  suppressClick = true;
}

function startGlide(target, proj) {
  cancelGlide();
  if (typeof requestAnimationFrame !== 'function') {   // 测试桩环境：直接吸附
    pos = target;
    updateLayout(true);
    suppressHold(50);
    return;
  }
  // 端点回弹：惯性越出边界 → 先滑到界外一点，再弹回边界
  let first = target;
  let second = null;
  if (proj < -0.25) { first = -0.22; second = 0; }
  else if (proj > 11.25) { first = 11.22; second = 11; }
  glide.on = true;
  glide.target = first;
  glide.second = second;
  glide.last = 0;
  glide.start = 0;
  const step = function (now) {
    if (!glide.on) return;
    if (!glide.last) { glide.last = now; glide.start = now; }
    const dt = Math.min(120, now - glide.last);  // 页签被节流时放宽单帧，保证能滑完
    glide.last = now;
    pos += (glide.target - pos) * (1 - Math.exp(-dt / GLIDE_TAU));
    const arrived = Math.abs(glide.target - pos) < 0.03;
    const timeout = now - glide.start > 1600;    // 后台页签兜底：超时直接吸附
    if (arrived || timeout) {
      pos = timeout ? Math.max(0, Math.min(11, Math.round(glide.target))) : glide.target;
      if (glide.second !== null && glide.second !== glide.target) {
        glide.target = glide.second;
        glide.second = null;
      } else {
        pos = Math.round(pos);           // 停点必为整数卡位
        glide.on = false;
        updateLayout(false);
        suppressHold(50);
        return;
      }
    }
    updateLayout(false);
    glide.raf = requestAnimationFrame(step);
  };
  glide.raf = requestAnimationFrame(step);
}

// ===== 今天 ⇄ 明天：上滑时今天这张向上飞出，明天那张从下方升上来补到原位；点一下或下滑换回 =====
// peekPos 是这次换卡走了多少：0 = 今天这张在原位，1 = 明天那张在原位。两张卡始终相隔一段固定距离，
// 所以看起来是连成一列往上走；卡牌区的上下边界会把飞出去的部分裁掉。
let peekPos = 0;
let peekShown = false;   // 明天那张已停在原位
let peekBranch = -1;     // 明天那张是哪个生肖
const peekGlide = { on: false, target: 0, raf: 0, last: 0, start: 0 };
const PEEK_DIM = 0.72;   // 明天那张在原位时，页面其它部分与牌堆压暗到什么程度

function setPeekPos(p) {
  peekPos = p;
  const dim = (Math.max(0, Math.min(1, p)) * PEEK_DIM).toFixed(3);
  el('peekCard').style.transform = 'translateY(' + ((1 - p) * PEEK_TRAVEL).toFixed(1) + 'px)';
  el('peekVeil').style.opacity = dim;
  el('peekMask').style.opacity = dim;
  el('peekMask').classList.toggle('on', p > 0.01);
  const b = Math.round(pos);
  const n = cardNodes[b];
  if (n) n.root.style.transform = 'translateY(' + (-p * PEEK_TRAVEL).toFixed(1) + 'px) ' + layoutTransform(b - pos);
}

// 慢拖时跟手：以按下时的位置为起点，往上加、往下减；两端有橡皮筋
function dragPeekTo(dy) {
  let p = dragPeekStart - dy / PEEK_DRAG;
  if (p > 1) p = 1 + Math.min(RUBBER_MAX, (p - 1) * 0.25);
  if (p < 0) p = -Math.min(RUBBER_MAX, -p * 0.25);
  setPeekPos(p);
}

// 把明天那张填成当前正中这个生肖明天的样子
function fillPeekCard(b) {
  if (peekBranch === b || !tomorrow) return;
  let it = null;
  tomorrow.rank.forEach(function (x) { if (x.branch === b) it = x; });
  if (!it) return;
  peekBranch = b;
  el('peekEmoji').textContent = it.emoji;
  el('peekName').textContent = '属' + it.zodiac;
  const tier = el('peekTier');
  tier.className = 'tier tier-' + it.tier;
  tier.textContent = it.tierName || zodiac.TIER_NAME[it.tier];
  el('peekStar').textContent = it.starLine;
  const text = el('peekText');
  text.classList.toggle('compact', isCompactCard(it));
  text.textContent = it.text;
}

function cancelPeekGlide() {
  peekGlide.on = false;
  if (peekGlide.raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(peekGlide.raf);
  peekGlide.raf = 0;
}

function finishPeek(target) {
  peekShown = target === 1;
  if (peekShown && navigator.vibrate) navigator.vibrate(15);
  if (!peekShown) updateLayout(false); // 今天这张回到正常摆位
  suppressHold(50);
}

// 松手后滑到 0 或 1：指数减速，与左右滑同一种手感
function startPeekGlide(target) {
  cancelPeekGlide();
  if (typeof requestAnimationFrame !== 'function') {   // 测试桩环境：直接到位
    setPeekPos(target);
    finishPeek(target);
    return;
  }
  peekGlide.on = true;
  peekGlide.target = target;
  peekGlide.last = 0;
  peekGlide.start = 0;
  const step = function (now) {
    if (!peekGlide.on) return;
    if (!peekGlide.last) { peekGlide.last = now; peekGlide.start = now; }
    const dt = Math.min(120, now - peekGlide.last);  // 页签被节流时放宽单帧，保证能滑完
    peekGlide.last = now;
    setPeekPos(peekPos + (peekGlide.target - peekPos) * (1 - Math.exp(-dt / GLIDE_TAU)));
    const arrived = Math.abs(peekGlide.target - peekPos) < 0.004;
    if (arrived || now - peekGlide.start > 1600) {
      setPeekPos(peekGlide.target);
      peekGlide.on = false;
      finishPeek(peekGlide.target);
      return;
    }
    peekGlide.raf = requestAnimationFrame(step);
  };
  peekGlide.raf = requestAnimationFrame(step);
}

// 换回今天：点卡牌区、点暗处，或下滑
function closePeek() {
  if (peekPos === 0 && !peekGlide.on) return;
  startPeekGlide(0);
}

// 换日重建前：立刻复位，不带动画
function resetPeek() {
  cancelPeekGlide();
  peekShown = false;
  peekBranch = -1;
  setPeekPos(0);
}

// 竖向手势：今天这张在原位时，只认牌堆正中的那一张卡（手指可以落在它的任何位置，正文上也行）；
// 明天那张在原位时，卡牌区任何位置都可以往下拖
function canPeekFrom(e) {
  if (!tomorrow || !cardNodes.length) return false;
  if (peekShown || peekPos > 0) return true;
  const target = e.target;
  if (!target || typeof target.closest !== 'function') return true; // 拿不到事件目标（测试桩）时按中心卡处理
  const card = target.closest('.cf-card');
  return !!card && card === cardNodes[Math.round(pos)].root;
}

function bindGestures() {
  const stage = el('cfStage');
  stage.addEventListener('pointerdown', function (e) {
    downCaughtGlide = glide.on;
    if (downCaughtGlide) catchGlide();
    const caughtPeek = peekGlide.on;
    if (caughtPeek) cancelPeekGlide(); // 截停换卡滑行，从这里接着拖
    dragStarted = true;
    dragStartX = e.clientX;
    dragStartY = typeof e.clientY === 'number' ? e.clientY : 0;
    dragStartPos = pos;
    dragPeekStart = peekPos;
    dragCaughtPeek = caughtPeek;
    dragMoved = false;
    dragAxis = '';
    dragCanPeek = canPeekFrom(e);
    if (!downCaughtGlide && !caughtPeek) suppressClick = false;
    dragSamples = [samplePoint(e)];
  });
  stage.addEventListener('pointermove', function (e) {
    if (!dragStarted) return; // 未按下（如桌面悬停）：不是拖拽
    const dx = e.clientX - dragStartX;
    const dy = (typeof e.clientY === 'number' ? e.clientY : dragStartY) - dragStartY;
    if (!dragAxis) {
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 10 && ay < PEEK_AXIS_LOCK) return;
      // 先动起来的是哪个方向就定哪个，之后不再改：竖向 → 今天 ⇄ 明天；其余照旧横向换生肖
      dragAxis = (dragCanPeek && ay >= PEEK_AXIS_LOCK && ay > ax * 1.2) ? 'y' : 'x';
      if (dragAxis === 'y') stage.classList.remove('cf-anim'); // 跟手期间不做过渡
    }
    dragMoved = true;
    suppressClick = true;
    dragSamples.push(samplePoint(e));
    if (dragSamples.length > 8) dragSamples.shift();
    if (dragAxis === 'y') {
      dragCaughtPeek = false;
      fillPeekCard(Math.round(pos));
      dragPeekTo(dy);
      return;
    }
    if (peekShown || peekPos > 0) { // 明天那张在原位（或正在换）时，不换生肖；刚截停的那段滑行接着滑完
      if (dragCaughtPeek) { dragCaughtPeek = false; startPeekGlide(Math.round(peekPos)); }
      return;
    }
    pos = rubberClamp(dragStartPos - dx / cardPx);
    updateLayout(false);
  });
  function endDrag(e) {
    if (!dragStarted) return; // 未按下：忽略
    dragStarted = false;
    if (dragAxis === 'y') {
      dragAxis = '';
      dragCaughtPeek = false;
      dragSamples.push(samplePoint(e)); // 松手那一刻的位置也算进去：轻甩时中间往往只报得出两三个点
      // 与左右滑同一套判定：朝某个方向甩得够快就认定换过去；否则看停在哪一边近
      const v = -flickVelocity('y');     // px/ms，正=向上
      let dir = 0;
      if (Math.abs(v) > FLING_MIN_V) dir = v > 0 ? 1 : -1;
      const proj = Math.max(0, Math.min(1, peekPos)) + dir * FLING_DIR_BIAS;
      startPeekGlide(Math.max(0, Math.min(1, Math.round(proj)))); // 目标只有两头：今天 / 明天
      return;
    }
    dragSamples.push(samplePoint(e));
    if (!dragMoved) {
      // 按住截停了换卡滑行又没拖：让它接着滑完
      if (dragCaughtPeek) { dragCaughtPeek = false; startPeekGlide(Math.round(peekPos)); }
      // 纯点按：不放抑制，让 click 正常触发翻面；只有截停滑行才需要挡住
      if (downCaughtGlide) suppressHold(250);
      return;
    }
    if (peekShown || peekPos > 0) return;
    const v = flickVelocity('x');
    let dir = 0;
    if (Math.abs(v) > FLING_MIN_V) dir = v > 0 ? -1 : 1;  // 右甩上一张，左甩下一张
    const proj = pos + dir * FLING_DIR_BIAS;
    let target = Math.round(proj);
    if (target < 0) target = 0;
    if (target > 11) target = 11;
    startGlide(target, proj);
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  // 明天那张在原位时，点卡牌区的任何位置、或点被压暗的地方，都换回今天（各卡自己的点击处理这时不动作）
  const tapToReturn = function () { if (peekShown && !suppressClick) closePeek(); };
  stage.addEventListener('click', tapToReturn);
  el('peekMask').addEventListener('click', tapToReturn);
}

// 侧牌带缩放。只按未变形的牌宽量横拨距离，在宽屏保留原来的手势行程。
function calibrate() {
  const w = cardNodes[0] && cardNodes[0].root.offsetWidth;
  if (w > 0) cardPx = Math.min(310,w) * 0.72;
}
if (typeof window !== 'undefined') window.addEventListener('resize', calibrate);

function renderRanking() {
  const parts = day.groups.map(function (g) {
    const items = g.items.map(function (it) {
      const mine = it.branch === myBranch;
      return '<div class="item' + (mine ? ' mine open' : '') + '" data-branch="' + it.branch + '">' +
        '<div class="item-row">' +
          (it.rank ? '<span class="no serif">NO.' + it.rank + '</span>' : '') +
          '<span class="emoji">' + it.emoji + '</span>' +
          '<span class="name serif">属' + it.zodiac + '</span>' +
          (mine ? '<span class="mine-tag">我的</span>' : '') +
          '<span class="arrow">展开/收起</span>' +
        '</div>' +
        '<div class="star-line">' + esc(it.starLine) + '</div>' +
        '<div class="text">' + esc(it.text) + '</div>' +
      '</div>';
    }).join('');
    return '<div class="group-head"><span class="gdot gdot-' + g.key + '"></span>' +
      '<span class="group-name serif">' + esc(g.name) + '</span>' +
      '<span class="group-count">' + g.items.length + '席</span></div>' + items;
  }).join('');
  el('panel-ranking').innerHTML = parts;
  Array.prototype.forEach.call(el('panel-ranking').querySelectorAll('.item'), function (node) {
    node.addEventListener('click', function () { node.classList.toggle('open'); });
  });
}

function renderAlmanac() {
  const a = day.almanac;
  if (!a.inWindow) {
    el('panel-almanac').innerHTML = '<div class="block">当日黄历明细不在数据窗口内（2026-2028），仅显示生肖运势与穿衣。</div>';
    return;
  }
  const yiTags = a.yi.map(function (t) { return '<span class="yj-tag">' + esc(t) + '</span>'; }).join('');
  const jiTags = a.ji.map(function (t) { return '<span class="yj-tag">' + esc(t) + '</span>'; }).join('');
  const positions = a.positions.map(function (p) {
    return '<div class="pos"><span class="pos-name">' + p.name + '</span><span class="pos-dir serif">' + esc(p.dir) + '</span></div>';
  }).join('');
  const jishi = a.jishi.map(function (j) {
    return '<div class="js-item"><span class="js-zhi serif">' + j.zhi + '时</span><span class="js-range">' + j.range + '</span></div>';
  }).join('');
  const dress = day.dress.map(function (d, i) {
    const dots = d.colors.map(function (c) {
      return '<span class="dc"><span class="dc-dot" style="background:' + c.hex + '"></span><span class="dc-name">' + esc(c.name) + '</span></span>';
    }).join('');
    return '<div class="block dress g' + (i + 1) + '">' +
      '<div class="dress-head">' +
        '<span class="dress-grade g' + (i + 1) + '">' + d.grade + '</span>' +
        '<span class="dress-label serif">' + d.label + '</span>' +
        '<span class="dress-elem">' + d.elem + '</span>' +
        '<span class="dress-tagline">' + esc(d.tagline) + '</span>' +
      '</div>' +
      '<div class="dress-colors">' + dots + '</div>' +
      '<div class="dress-note">' + esc(d.note) + '</div>' +
      '<div class="dress-gems">配饰参考：' + esc(d.gems) + '</div>' +
    '</div>';
  }).join('');

  el('panel-almanac').innerHTML =
    '<div class="sec-title serif">今日宜忌</div>' +
    '<div class="yiji">' +
      '<div class="yj yiji-yi"><span class="yj-title serif">宜</span><div class="yj-tags">' + yiTags + '</div></div>' +
      '<div class="yj yiji-ji"><span class="yj-title serif">忌</span><div class="yj-tags">' + jiTags + '</div></div>' +
    '</div>' +
    '<div class="sec-title serif">冲煞 · 胎神</div>' +
    '<div class="block">' +
      '<div class="kv"><span class="k">冲煞</span><span class="v">' + esc(a.chongDesc) + '，煞' + esc(a.sha) + '方——对属' + esc(a.chong) + '的人不太有利</span></div>' +
      '<div class="kv"><span class="k">胎神</span><span class="v">' + esc(a.taiShen) + '</span></div>' +
      '<div class="kv"><span class="k">幸运数字</span><span class="v">' + a.luckyNums.join('、') + '</span></div>' +
    '</div>' +
    '<div class="sec-title serif">吉神方位</div>' +
    '<div class="pos-grid">' + positions + '</div>' +
    '<div class="sec-title serif">今日吉时</div>' +
    '<div class="jishi">' + jishi + '</div>' +
    '<div class="sec-title serif">五行穿衣指南</div>' + dress;
}

// ===== 底部滑出面板 =====
const SHEET_IDS = ['sheet-almanac', 'sheet-ranking', 'sheet-picker'];
function openSheet(id) {
  el('sheetMask').classList.add('open');
  SHEET_IDS.forEach(function (sid) { el(sid).classList.toggle('open', sid === id); });
  document.body.style.overflow = 'hidden'; // 锁住背景滚动
}
function closeSheets() {
  el('sheetMask').classList.remove('open');
  SHEET_IDS.forEach(function (sid) { el(sid).classList.remove('open'); });
  document.body.style.overflow = '';
}

function openPicker() {
  const grid = el('zodiacGrid');
  const cells = [];
  for (let b = 0; b < 12; b++) {
    cells.push('<div class="cell' + (b === myBranch ? ' active' : '') + '" data-b="' + b + '">' +
      '<span class="cell-emoji">' + zodiac.EMOJI[b] + '</span>' +
      '<span class="cell-name">属' + zodiac.ZODIAC[b] + '</span>' +
      '<span class="cell-zhi">' + zodiac.ZHI[b] + '</span></div>');
  }
  grid.innerHTML = cells.join('');
  Array.prototype.forEach.call(grid.querySelectorAll('.cell'), function (node) {
    node.addEventListener('click', function () {
      myBranch = parseInt(node.getAttribute('data-b'), 10);
      try {
        localStorage.setItem(KEY_ZODIAC, String(myBranch));
        temporaryBranch = -1;
      } catch { temporaryBranch = myBranch; }
      hasZodiac = true;
      closeSheets();
      pos = myBranch; // 选完滑到我的生肖
      updateLayout(true);
      renderRanking();
    });
  });
  openSheet('sheet-picker');
}

// 明天的数据是本地按规则算出来的，不联网；换日时重取。取不到时卡面提示退回「点我翻回生肖」
function loadTomorrow() {
  try {
    const d = content.getDay(content.dateKeyOf(new Date(Date.now() + 86400000)));
    tomorrow = d && d.rank && d.rank.length === 12 ? d : null;
  } catch (err) {
    tomorrow = null;
  }
}

function loadCurrentDay() {
  resetPeek();     // 换日时如果明天那张还在原位，先立刻复位
  loadTomorrow();
  const dateKey = content.dateKeyOf(new Date());
  day = content.getDay(dateKey);
  myBranch = getMyBranch();
  hasZodiac = myBranch >= 0;

  byBranchCache = [];
  day.rank.forEach(function (it) { byBranchCache[it.branch] = it; });
  flipped = [];
  for (let i = 0; i < 12; i++) flipped[i] = false;
  pos = hasZodiac ? myBranch : 0;

  renderHead();
  buildCoverflow();
  renderRanking();
  renderAlmanac();
  calibrate();
}

function init() {
  loadCurrentDay();
  bindGestures();
  content.watchDay(loadCurrentDay);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && day.almanac.dateKey !== content.dateKeyOf(new Date())) loadCurrentDay();
  });

  // 底部导航：黄历 / 生肖 / 排行 → 滑出面板
  el('btnAlmanac').addEventListener('click', function () { openSheet('sheet-almanac'); });
  el('btnRank').addEventListener('click', function () { openSheet('sheet-ranking'); });
  el('btnPick').addEventListener('click', openPicker);
  el('sheetMask').addEventListener('click', closeSheets);
  Array.prototype.forEach.call(document.querySelectorAll('.sheet-close'), function (node) {
    node.addEventListener('click', closeSheets);
  });
}

document.addEventListener('DOMContentLoaded', init);

// ===== 背景星尘粒子（demo 同款：40 颗缓慢上浮的金色光尘）=====
// 全程环境防御：冒烟测试的 DOM 桩没有 canvas/rAF，直接跳过
(function stars(){
  try {
    var cv = document.getElementById('stars');
    if (!cv || !cv.getContext || typeof requestAnimationFrame !== 'function' ||
        (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var ctx = cv.getContext('2d');
    if (!ctx) return;
    var W, H, ps = [];
    function resize(){
      W = cv.width = cv.clientWidth || cv.offsetWidth || 390;
      H = cv.height = cv.clientHeight || cv.offsetHeight || 780;
      ps = [];
      for (var i = 0; i < 40; i++){
        ps.push({
          x: Math.random()*W, y: Math.random()*H,
          r: 0.6 + Math.random()*1.3,
          vx: (Math.random()-.5)*.12, vy: (-.04 - Math.random()*.12),
          a: .12 + Math.random()*.3, tw: Math.random()*Math.PI*2
        });
      }
    }
    function frame(t){
      ctx.clearRect(0,0,W,H);
      ps.forEach(function(p){
        p.x += p.vx; p.y += p.vy;
        if (p.y < -4) { p.y = H+4; p.x = Math.random()*W; }
        if (p.x < -4) p.x = W+4;
        if (p.x > W+4) p.x = -4;
        var a = p.a * (0.65 + 0.35*Math.sin(t/1400 + p.tw));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI*2);
        ctx.fillStyle = 'rgba(240,215,140,' + a.toFixed(3) + ')';
        ctx.fill();
      });
      requestAnimationFrame(frame);
    }
    resize();
    window.addEventListener('resize', resize);
    requestAnimationFrame(frame);
  } catch (e) { /* 环境不支持时静默跳过，背景图本身仍在 */ }
})();
