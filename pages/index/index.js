const content = require('../../utils/engine/content.js');
const zodiac = require('../../utils/engine/zodiac.js');

const KEY_ZODIAC = 'myZodiac';

// 转盘摊牌参数：两侧各露一张（对称同角同缩放），其余隐入两侧牌堆
const FAN_GAP = 52;      // 侧卡横移（%卡宽）
const STACK_STEP = 7;    // 牌堆每级附加横移
const FAN_ANGLE = 12;    // 侧卡扇形角（左右对称）
const FAN_LIFT = 10;     // 侧卡上抬（rpx）
const FADE_END = 1.55;   // 超过此偏移完全隐藏

// 滑动手感：慢拖 1:1 跟手，快甩=确认朝甩方向前进一张（不加码多张，用户定稿），
// 指数减速滑行，停点必为整数卡位，端点橡皮筋回弹
const FLING_MIN_V = 0.35;  // px/ms，低于此视为轻放，仅就近吸附
const FLING_DIR_BIAS = 0.6; // 甩动确认：朝甩动方向偏移的卡位量
const GLIDE_TAU = 95;      // 滑行衰减时间常数 ms
const GLIDE_TICK = 16;     // 滑行步进间隔 ms
const RUBBER_MAX = 0.35;   // 端点橡皮筋最大越界（卡位）

// 「上滑看明天」：在正中那张卡上往上滑（卡面任何位置都行），今天这张向上飞出卡牌区，明天那张从下方
// 升上来补到原位；点一下或下滑换回。页面本身始终是今天。松手后的判定与左右滑相同：甩得够快就认定
// 换过去，否则看停在哪一边近。与 H5（tools/h5/app.js）同一套参数。
const PEEK_AXIS_LOCK = 14;  // px，竖向位移超过它才判定为竖向手势（比横向的 10 稍宽容，防点按时手指下滑误判）
const PEEK_TRAVEL = 960;    // rpx，卡面从原位飞出卡牌区（或在下方待命）的距离
const PEEK_DRAG = 280;      // px，手指慢拖这么远算换了一整张
const PEEK_DIM = 0.72;      // 明天那张在原位时，页面其它部分与牌堆压暗到什么程度
const PEEK_HOME = PEEK_TRAVEL.toFixed(1); // 明天那张在卡牌区下方待命时的位置（rpx）

// 「紧凑字号」卡：星语行会换成两行、正文又长的少数卡，字号小半档，保证正文不被卡面截断。
// 门槛来自三年 13,152 张卡在浏览器里的实测（360 / 390 宽度），与 H5 同值。
const COMPACT_STAR = 19;
const COMPACT_TEXT = 126;
function isCompactCard(it) {
  return it.starLine.length >= COMPACT_STAR && it.text.replace(/\n/g, '').length >= COMPACT_TEXT;
}

Page({
  data: {
    dateKey: '',
    topline: '',
    dateBig: '',
    monthGz: '',
    dayGz: '',
    chongLine: '',
    dayWuxing: '',
    lunar: '',
    inWindow: true,
    hasZodiac: false,
    myZodiacName: '',
    myBranch: -1,
    cards: [],       // 12 张卡静态数据（鼠→猪固定序）
    styles: [],      // 每卡 transform/opacity/z-index（随滑动更新）
    centers: [],     // 每卡是否居中（控制提示显隐）
    flips: [],       // 每卡翻面状态（会话内独立记忆）
    animating: false,
    showPicker: false,
    openSheet: '',   // 当前滑出面板：'' | 'almanac' | 'ranking'
    groups: [],      // 排行面板数据
    expanded: {},    // 排行项展开状态
    alm: null,       // 黄历面板数据
    dress: null,
    canPeek: false,     // 明天的数据可用时，才显示「上滑看明日运势」
    peek: null,         // 明天那张卡的内容 { emoji, zodiac, tier, tierName, starLine, text, compact }
    peekY: PEEK_HOME,   // 明天那张卡的位置（rpx）：960 = 在卡牌区下方待命，0 = 在原位
    peekDim: '0.000',   // 压暗程度 0 – 0.72
    peekMaskOn: false,  // 明天那张露头之后，页面其它部分点一下即换回今天
  },

  onLoad() {
    this.pos = 0;          // 当前连续位置（0-11）
    this.flipped = [];     // branch -> bool（仅内存，滑走再回来保持）
    for (let i = 0; i < 12; i++) this.flipped[i] = false;
    this._tomorrow = null; // 明天那一整天，build() 里取
    this.peekPos = 0;       // 这次换卡走了多少：0 = 今天这张在原位，1 = 明天那张在原位
    this.peekShown = false; // 明天那张已停在原位
    this.peekBranch = -1;   // 明天那张填的是哪个生肖
    this.build();
  },

  onShow() {
    if (this.data.dateKey && this.data.dateKey !== content.dateKeyOf(new Date())) {
      this.build();
    }
    if (this._stopDayWatch) this._stopDayWatch();
    this._stopDayWatch = content.watchDay(() => this.build());
  },

  onHide() { if (this._stopDayWatch) this._stopDayWatch(); },

  onUnload() {
    if (this._stopDayWatch) this._stopDayWatch();
    this.stopGlide();
    this.cancelPeekGlide();
  },

  onReady() {
    // 量卡宽（px），用于手指位移→卡位换算；再量卡牌区的横向中心与宽度（670rpx），
    // 推出正中那张卡（620rpx）的横向范围：上滑只认手指落在这张卡上
    wx.createSelectorQuery()
      .select('.cf-card').boundingClientRect(function (r) {
        if (r) this._cardPx = r.width * 0.72;
      }.bind(this))
      .select('.cf-stage').boundingClientRect(function (r) {
        if (r) { this._stageCx = r.left + r.width / 2; this._cardW = r.width * 620 / 670; }
      }.bind(this))
      .exec();
  },

  build() {
    const dateKey = content.dateKeyOf(new Date());
    if (this.data.dateKey && this.data.dateKey !== dateKey) this.flipped = Array(12).fill(false);
    const day = content.getDay(dateKey);
    const a = day.almanac;
    this._day = day;

    const myBranch = wx.getStorageSync(KEY_ZODIAC);
    const hasZodiac = Number.isInteger(myBranch) && myBranch >= 0 && myBranch < 12;
    this.pos = hasZodiac ? myBranch : 0;

    // 固定鼠→猪（branch 0-11）
    const byBranch = [];
    day.rank.forEach(function (it) { byBranch[it.branch] = it; });
    this._byBranch = byBranch;

    // 明天那一整天：本地按规则算出，不联网；拿不到时上滑不生效、也不显示提示
    let tomorrow = null;
    try {
      const next = content.getDay(content.dateKeyOf(new Date(Date.now() + 86400000)));
      if (next && next.rank && next.rank.length === 12) tomorrow = next;
    } catch (err) {
      tomorrow = null;
    }
    this._tomorrow = tomorrow;

    const cards = [];
    for (let b = 0; b < 12; b++) {
      const it = byBranch[b];
      cards.push({
        branch: b,
        emoji: it.emoji,
        zodiac: it.zodiac,
        tier: it.tier,
        tierName: it.tierName || zodiac.TIER_NAME[it.tier],
        starLine: it.starLine,
        text: it.text,
        compact: isCompactCard(it),
      });
    }

    const expanded = {};
    if (hasZodiac) expanded[myBranch] = true;
    const dress = day.dress.map(function (d, i) {
      return Object.assign({}, d, { gradeKey: 'g' + (i + 1) });
    });

    this.resetPeek(); // 换日重建时，如果明天那张还在原位，先立刻复位
    this.setData({
      dateKey,
      topline: a.weekday + ' · ' + a.month + '月' + a.day + '日',
      dateBig: a.inWindow ? (a.yearGz + '年 ' + a.lunar) : (a.dayGz + '日'),
      monthGz: a.monthGz || '',
      dayGz: a.dayGz || '',
      chongLine: a.inWindow ? (a.chongDesc + '（' + a.sha + '）') : '',
      dayWuxing: a.dayWuxing,
      lunar: a.lunar || '',
      inWindow: a.inWindow,
      hasZodiac,
      myZodiacName: hasZodiac ? zodiac.ZODIAC[myBranch] : '',
      myBranch: hasZodiac ? myBranch : -1,
      cards,
      flips: this.flipped.slice(),
      animating: true,
      styles: [],
      centers: [],
      canPeek: !!tomorrow,
      peek: null,
      peekY: PEEK_HOME,
      peekDim: '0.000',
      peekMaskOn: false,
      groups: day.groups.map(function (g) {
        return { key: g.key, name: g.name, items: g.items };
      }),
      expanded: expanded,
      alm: a,
      dress: dress,
    });
    this.applyLayout(true, true);
  },

  // 一张卡相对中心偏移 o 个卡位时的摆位；peek > 0（今天 ⇄ 明天换卡途中）时整张卡再向上飞出一段
  cardStyle(o, peek) {
    const t = Math.abs(o);
    const dir = o < 0 ? -1 : 1;
    const near = Math.min(t, 1);                       // 0..1 中心→侧卡
    const stack = Math.min(Math.max(t - 1, 0), 1.2);   // 侧卡之后的堆叠
    const peekPart = peek ? 'translateY(-' + (peek * PEEK_TRAVEL).toFixed(1) + 'rpx) ' : '';
    const op = t <= 1 ? 1 - 0.06 * t : Math.max(0, 1 - (t - 1) / (FADE_END - 1));
    return 'transform: ' + peekPart + 'translateX(' + (dir * (FAN_GAP * near + STACK_STEP * stack)).toFixed(2) +
      '%) translateY(' + (-FAN_LIFT * near).toFixed(0) + 'rpx) rotate(' + (dir * FAN_ANGLE * near).toFixed(1) +
      'deg) scale(' + (1 - 0.28 * near).toFixed(3) + '); opacity:' + op.toFixed(2) +
      '; z-index:' + (100 - Math.round(Math.min(t, 1.2) * 10)) + ';';
  },

  // 转盘摊牌布局：中心大卡，两侧各一张同角同缩放的预览，其余隐入牌堆
  applyLayout(anim, silent) {
    const styles = [];
    const centers = [];
    let flipsChanged = false;
    for (let b = 0; b < 12; b++) {
      const o = b - this.pos;
      const t = Math.abs(o);
      styles.push(this.cardStyle(o));
      centers.push(t < 0.5);
      if (t > 0.6 && this.flipped[b]) {
        this.flipped[b] = false;
        flipsChanged = true;
      }
    }
    const patch = { styles: styles, centers: centers };
    if (flipsChanged) patch.flips = this.flipped.slice();
    if (!silent) patch.animating = anim;
    this.setData(patch);
  },

  onTouchStart(e) {
    const caughtPeek = !!this._peekGlide;
    if (this._glide) this.catchGlide(); // 截停滑行，从当前视觉位置接着拖
    if (caughtPeek) this.cancelPeekGlide(); // 截停「今天 ⇄ 明天」的滑行，从这里接着拖
    this._peekCaught = caughtPeek;
    const t = e.touches[0];
    this._sx = t.clientX;
    this._sy = t.clientY;
    this._axis = ''; // '' 未判定 | 'x' 横向换生肖 | 'y' 竖向（今天 ⇄ 明天）
    this._moved = false;
    this._startPos = this.pos;
    this._peekFrom = this.peekPos;
    // 今天这张在原位时，竖向手势只认牌堆正中的那张卡（手指可以落在它的任何位置，正文上也行）；
    // 明天那张在原位时，卡牌区任何位置都可以往下拖
    this._canPeek = !!this._tomorrow && (this.peekPos > 0 || this.onCentreCard(t.clientX));
    this._evtClock = typeof e.timeStamp === 'number' && e.timeStamp > 0; // 整次手势只用一个时钟测速
    this._samples = [{ t: this.stamp(e), x: t.clientX, y: t.clientY }];
  },

  // 手指是否落在牌堆正中那张卡上（还没量到尺寸时按落在卡上处理）
  onCentreCard(x) {
    if (!this._cardW || !this._stageCx) return true;
    return Math.abs(x - this._stageCx) <= this._cardW / 2;
  },

  // 采样时间：整次手势只用一个时钟（事件自带的 timeStamp，拿不到才用 Date.now()），混用会让测速失真
  stamp(e) {
    if (!this._evtClock) return Date.now();
    if (typeof e.timeStamp === 'number' && e.timeStamp > 0) return e.timeStamp;
    const s = this._samples;
    return s.length ? s[s.length - 1].t : 0; // 这一个事件没带时间：按上一次的时刻算
  },

  onTouchMove(e) {
    const t = e.touches[0];
    const dx = t.clientX - this._sx;
    const dy = t.clientY - this._sy;
    if (!this._axis) {
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (ax < 10 && ay < PEEK_AXIS_LOCK) return;
      // 先动起来的是哪个方向就定哪个，之后不再改：竖向 → 今天 ⇄ 明天；其余照旧横向换生肖
      this._axis = (this._canPeek && ay >= PEEK_AXIS_LOCK && ay > ax * 1.2) ? 'y' : 'x';
      if (this._axis === 'y' && this.data.animating) this.setData({ animating: false }); // 跟手期间不做过渡
    }
    if (this._axis === 'y') {
      this._moved = true;
      this._peekCaught = false;
      this._catchAt = Date.now(); // 松手后补发的 tap 不算点击
      this._samples.push({ t: this.stamp(e), x: t.clientX, y: t.clientY });
      if (this._samples.length > 8) this._samples.shift();
      this.fillPeekCard(Math.round(this.pos));
      this.dragPeekTo(dy);
      return;
    }
    if (!this._moved && Math.abs(dx) < 10) return;
    if (this.peekPos > 0) { // 明天那张在原位（或正在换）时，不换生肖；刚截停的那段滑行接着滑完
      if (this._peekCaught) { this._peekCaught = false; this.startPeekGlide(Math.round(this.peekPos)); }
      return;
    }
    this._moved = true;
    if (!this._cardPx) this._cardPx = 280; // 兜底
    this._samples.push({ t: this.stamp(e), x: t.clientX });
    if (this._samples.length > 8) this._samples.shift();
    this.pos = this.rubberClamp(this._startPos - dx / this._cardPx);
    this.applyLayout(false);
  },

  onTouchEnd(e) {
    if (this._axis === 'y') {
      this._axis = '';
      this._peekCaught = false;
      const t = (e.changedTouches && e.changedTouches[0]) || {};
      if (typeof t.clientY === 'number') { // 松手那一刻的位置也要算进去：轻甩时中间往往只报得出两三个点
        this._samples.push({ t: this.stamp(e), x: t.clientX, y: t.clientY });
        if (this._samples.length > 8) this._samples.shift();
      }
      // 与左右滑同一套判定：朝某个方向甩得够快就认定换过去；否则看停在哪一边近
      const v = -this.flickVelocityY(); // px/ms，正=向上
      let dir = 0;
      if (Math.abs(v) > FLING_MIN_V) dir = v > 0 ? 1 : -1;
      const proj = Math.max(0, Math.min(1, this.peekPos)) + dir * FLING_DIR_BIAS;
      this.startPeekGlide(Math.max(0, Math.min(1, Math.round(proj)))); // 目标只有两头：今天 / 明天
      return;
    }
    this._samples.push({
      t: (e.changedTouches && e.changedTouches[0] && e.changedTouches[0].timeStamp) || Date.now(),
      x: (e.changedTouches && e.changedTouches[0]) ? e.changedTouches[0].clientX : this._sx,
    });
    if (!this._moved) {
      if (this._peekCaught) { this._peekCaught = false; this.startPeekGlide(Math.round(this.peekPos)); } // 按住截停后松手：接着滑完
      if (this._glideJustCaught()) this._catchAt = Date.now(); // 按停滑行不算点击
      return; // 纯点击交给 onCardTap
    }
    const v = this.flickVelocity();
    let dir = 0;
    if (Math.abs(v) > FLING_MIN_V) dir = v > 0 ? -1 : 1; // 右甩上一张，左甩下一张
    const proj = this.pos + dir * FLING_DIR_BIAS;
    let target = Math.round(proj);
    if (target < 0) target = 0;
    if (target > 11) target = 11;
    this.startGlide(target, proj);
  },

  // ===== 惯性滑行 =====
  rubberClamp(p) {
    if (p < 0) return -Math.min(RUBBER_MAX, -p * 0.25);
    if (p > 11) return 11 + Math.min(RUBBER_MAX, (p - 11) * 0.25);
    return p;
  },

  flickVelocity() {
    const s = this._samples || [];
    if (s.length < 2) return 0;
    const b = s[s.length - 1];
    let a = b;
    for (let i = s.length - 1; i >= 0; i--) {
      a = s[i];
      if (b.t - s[i].t > 90) break; // 只取最近 90ms 窗口测速
    }
    const dt = b.t - a.t;
    if (dt < 16) return 0;
    return (b.x - a.x) / dt; // px/ms，正=向右
  },

  // 最近约 90ms 内的竖向速度（px/ms，正=向下），窗口取法与横向相同
  flickVelocityY() {
    const s = this._samples || [];
    if (s.length < 2) return 0;
    const b = s[s.length - 1];
    let a = b;
    for (let i = s.length - 1; i >= 0; i--) {
      a = s[i];
      if (b.t - s[i].t > 90) break;
    }
    const dt = b.t - a.t;
    if (dt < 16) return 0;
    return (b.y - a.y) / dt;
  },

  startGlide(target, proj) {
    this.stopGlide();
    let first = target;
    let second = null;
    if (proj < -0.25) { first = -0.22; second = 0; }        // 端点回弹
    else if (proj > 11.25) { first = 11.22; second = 11; }
    this._glideTarget = first;
    this._glideSecond = second;
    this._glideLast = 0;
    this._glide = setInterval(() => {
      const now = Date.now();
      if (!this._glideLast) { this._glideLast = now; this._glideStart = now; }
      const dt = Math.min(120, now - this._glideLast); // 小程序后台时放宽单帧，保证能滑完
      this._glideLast = now;
      this.pos += (this._glideTarget - this.pos) * (1 - Math.exp(-dt / GLIDE_TAU));
      const arrived = Math.abs(this._glideTarget - this.pos) < 0.03;
      const timeout = now - this._glideStart > 1600;   // 后台兜底：超时直接吸附
      if (arrived || timeout) {
        this.pos = timeout ? Math.max(0, Math.min(11, Math.round(this._glideTarget))) : this._glideTarget;
        if (this._glideSecond !== null && this._glideSecond !== this._glideTarget) {
          this._glideTarget = this._glideSecond;
          this._glideSecond = null;
        } else {
          this.pos = Math.round(this.pos); // 停点必为整数卡位
          this.stopGlide();
          this._catchAt = Date.now();
          this.applyLayout(false);
          return;
        }
      }
      this.applyLayout(false);
    }, GLIDE_TICK);
  },

  stopGlide() {
    if (this._glide) {
      clearInterval(this._glide);
      this._glide = null;
    }
  },

  catchGlide() {
    this.stopGlide();
    this._catchAt = Date.now();
  },

  _glideJustCaught() {
    return Date.now() - (this._catchAt || 0) < 60;
  },

  onCardTap(e) {
    if (Date.now() - (this._catchAt || 0) < 120) return; // 甩动/截停刚结束，防误翻
    if (this.peekPos > 0 || this.peekShown) return; // 明天那张在原位（或正在换）时，点击由卡牌区统一处理：换回今天
    const idx = +e.currentTarget.dataset.idx;
    if (idx !== Math.round(this.pos)) {
      // 点侧卡：滑到它
      this.pos = idx;
      this.applyLayout(true);
      return;
    }
    if (!this.data.hasZodiac) {
      this.setData({ showPicker: true });
      return;
    }
    // 点中心卡：翻面
    wx.vibrateShort({ type: 'light' });
    this.flipped[idx] = !this.flipped[idx];
    this.setData({ ['flips[' + idx + ']']: this.flipped[idx] });
  },

  // 明天那张在原位时，点卡牌区的任何位置、或点被压暗的地方，都换回今天（各卡自己的点击处理在这时不动作）
  onStageTap() {
    if (this.peekShown && Date.now() - (this._catchAt || 0) >= 120) this.closePeek();
  },

  // ===== 今天 ⇄ 明天：今天这张向上飞出卡牌区，明天那张从下方升上来补到原位；点一下或下滑换回 =====
  // 两张卡始终相隔一段固定距离（PEEK_TRAVEL），所以看起来是连成一列往上走；卡牌区的上下边界会把飞出去的部分裁掉。
  setPeekPos(p) {
    this.peekPos = p;
    const b = Math.round(this.pos);
    const patch = {
      peekY: ((1 - p) * PEEK_TRAVEL).toFixed(1),
      peekDim: (Math.max(0, Math.min(1, p)) * PEEK_DIM).toFixed(3),
      peekMaskOn: p > 0.01,
    };
    patch['styles[' + b + ']'] = this.cardStyle(b - this.pos, p);
    this.setData(patch);
  },

  // 慢拖时跟手：以按下时的位置为起点，往上加、往下减；两端有橡皮筋
  dragPeekTo(dy) {
    let p = this._peekFrom - dy / PEEK_DRAG;
    if (p > 1) p = 1 + Math.min(RUBBER_MAX, (p - 1) * 0.25);
    if (p < 0) p = -Math.min(RUBBER_MAX, -p * 0.25);
    this.setPeekPos(p);
  },

  // 把明天那张填成当前正中这个生肖明天的样子
  fillPeekCard(b) {
    if (this.peekBranch === b || !this._tomorrow) return;
    let it = null;
    this._tomorrow.rank.forEach(function (x) { if (x.branch === b) it = x; });
    if (!it) return;
    this.peekBranch = b;
    this.setData({
      peek: {
        emoji: it.emoji,
        zodiac: it.zodiac,
        tier: it.tier,
        tierName: it.tierName || zodiac.TIER_NAME[it.tier],
        starLine: it.starLine,
        text: it.text,
        compact: isCompactCard(it),
      },
    });
  },

  // 松手后滑到 0 或 1：指数减速，与左右滑同一种手感
  startPeekGlide(target) {
    this.cancelPeekGlide();
    this._peekTarget = target;
    this._peekLast = 0;
    this._peekGlide = setInterval(() => {
      const now = Date.now();
      if (!this._peekLast) { this._peekLast = now; this._peekT0 = now; }
      const dt = Math.min(120, now - this._peekLast); // 小程序后台时放宽单帧，保证能滑完
      this._peekLast = now;
      this.setPeekPos(this.peekPos + (this._peekTarget - this.peekPos) * (1 - Math.exp(-dt / GLIDE_TAU)));
      const arrived = Math.abs(this._peekTarget - this.peekPos) < 0.004;
      if (arrived || now - this._peekT0 > 1600) { // 后台兜底：超时直接到位
        this.setPeekPos(this._peekTarget);
        this.cancelPeekGlide();
        this.finishPeek(this._peekTarget);
        return;
      }
    }, GLIDE_TICK);
  },

  cancelPeekGlide() {
    if (this._peekGlide) {
      clearInterval(this._peekGlide);
      this._peekGlide = null;
    }
  },

  // 滑行结束：明天那张停在原位（轻震一下），或今天这张回到正常摆位
  finishPeek(target) {
    this.peekShown = target === 1;
    if (this.peekShown) wx.vibrateShort({ type: 'light' });
    else this.applyLayout(false);
    this._catchAt = Date.now(); // 刚到位时补发的 tap 不算点击
  },

  // 换回今天：点卡牌区、点暗处，或下滑
  closePeek() {
    if (this.peekPos === 0 && !this._peekGlide) return;
    this.startPeekGlide(0);
  },

  // 换日重建前：立刻复位，不带动画
  resetPeek() {
    this.cancelPeekGlide();
    this.peekPos = 0;
    this.peekShown = false;
    this.peekBranch = -1;
  },

  // ===== 底部导航 → 滑出面板 =====
  toggleSheet(e) {
    const key = e.currentTarget.dataset.sheet;
    this.setData({ openSheet: this.data.openSheet === key ? '' : key });
  },

  closeSheet() {
    this.setData({ openSheet: '' });
  },

  onToggle(e) {
    const branch = e.currentTarget.dataset.branch;
    this.setData({ ['expanded.' + branch]: !this.data.expanded[branch] });
  },

  openPicker() {
    this.setData({ showPicker: true });
  },

  onPickerClose() {
    this.setData({ showPicker: false });
  },

  onZodiacSelect(e) {
    wx.setStorageSync(KEY_ZODIAC, e.detail.branch);
    this.setData({ showPicker: false });
    this.build(); // 选完自动滑到我的生肖
  },

  onShareAppMessage() {
    if (this.data.hasZodiac) {
      const it = this._byBranch[wx.getStorageSync(KEY_ZODIAC)];
      return {
        title: '我的生肖「' + it.zodiac + '」今日' + (it.tierName || zodiac.TIER_NAME[it.tier]) + '，你也来翻一张',
        path: '/pages/index/index',
      };
    }
    return { title: '翻一张今日运 · 黄历生肖运势', path: '/pages/index/index' };
  },
});
