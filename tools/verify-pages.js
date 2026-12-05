// Page-runtime tests with a controlled clock, wx storage and setData.
// No real timers or graphical rendering; WXML checks below validate the rank guard and the peek bindings only.
// Existing engine output is read as test input. No product copy is authored here.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const content = require('../utils/engine/content.js');
const calendar = require('../utils/engine/calendar.js');

const root = path.resolve(__dirname, '..');
const RealDate = Date;
const BEFORE_MIDNIGHT = '2026-11-24T15:59:59.000Z';
const AFTER_MIDNIGHT = '2026-11-24T16:00:00.000Z';
const PAGE_NAMES = ['index', 'ranking', 'almanac'];
let checks = 0;

function check(name, run) {
  run();
  checks++;
  console.log('PASS ' + name);
}
function clone(value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); }

function harness(name, initialStoredValue, options) {
  options = options || {};
  let clock = RealDate.parse(options.now || BEFORE_MIDNIGHT);
  class TestDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
  }
  const storage = new Map([['myZodiac', initialStoredValue]]);
  const watches = [];
  let definition;
  let buildCalls = 0;
  const filename = path.join(root, 'pages', name, name + '.js');
  const localRequire = createRequire(filename);
  const contentPath = require.resolve('../utils/engine/content.js');
  const pageContent = Object.assign({}, content, {
    watchDay(handler) {
      const watch = { active: true, handler: handler };
      watches.push(watch);
      return function () { watch.active = false; };
    },
  });
  if (options.withoutRanks) {
    pageContent.getDay = function (dateKey) {
      // Exercise the v1-facing no-rank contract using existing text, without adding a copy fixture.
      const day = clone(content.getDay(dateKey));
      day.rank.forEach(function (item) { delete item.rank; });
      day.groups.forEach(function (group) {
        group.items.forEach(function (item) { delete item.rank; });
      });
      return day;
    };
  }
  vm.runInNewContext(fs.readFileSync(filename, 'utf8'), {
    Date: TestDate,
    require(request) { return localRequire.resolve(request) === contentPath ? pageContent : localRequire(request); },
    Page(value) {
      assert.strictEqual(definition, undefined, name + ' registered multiple Page definitions');
      definition = value;
    },
    wx: {
      getStorageSync(key) { return storage.get(key); },
      setStorageSync(key, value) { storage.set(key, value); },
      vibrateShort() {},
      navigateTo() {},
    },
    setInterval() { throw new Error('Unexpected real animation/timer path in page lifecycle test'); },
    clearInterval() {},
  }, { filename: filename });
  assert.ok(definition && typeof definition.onLoad === 'function', name + ' did not register Page');

  const page = Object.assign({}, definition, {
    data: clone(definition.data),
    setData(patch) {
      Object.keys(patch).forEach(function (key) {
        const fields = key.replace(/\[(\d+)\]/g, '.$1').split('.');
        let target = page.data;
        fields.slice(0, -1).forEach(function (field, i) {
          if (target[field] === undefined) target[field] = /^\d+$/.test(fields[i + 1]) ? [] : {};
          target = target[field];
        });
        target[fields[fields.length - 1]] = clone(patch[key]);
      });
    },
    build() { buildCalls++; return definition.build.call(page); },
  });
  return {
    page: page,
    setNow(instant) { clock = RealDate.parse(instant); assert.ok(Number.isFinite(clock)); },
    get buildCalls() { return buildCalls; },
    get activeWatches() { return watches.filter(function (watch) { return watch.active; }).length; },
    fireActiveWatches() {
      watches.slice().filter(function (watch) { return watch.active; })
        .forEach(function (watch) { watch.handler(); });
    },
  };
}

function dateKey(page, name) { return name === 'almanac' ? page.data.a.dateKey : page.data.dateKey; }
function displayedStrings(value, out) {
  out = out || [];
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') Object.keys(value).forEach(function (key) { displayedStrings(value[key], out); });
  return out;
}

check('all three pages load using the real content engine', function () {
  PAGE_NAMES.forEach(function (name) {
    const h = harness(name, 0);
    h.page.onLoad();
    assert.strictEqual(h.buildCalls, 1, name);
    assert.strictEqual(dateKey(h.page, name), '2026-11-24', name);
    assert.strictEqual(h.page.data.inWindow, true, name);
    if (name !== 'almanac') {
      const items = h.page.data.groups.reduce(function (out, group) { return out.concat(group.items); }, []);
      assert.strictEqual(items.length, 12, name);
      assert.strictEqual(new Set(items.map(function (item) { return item.branch; })).size, 12, name);
      assert.ok(items.every(function (item) { return typeof item.text === 'string' && item.text.length; }), name);
    }
    h.page.onUnload();
  });
});

check('stored Zodiac rejects invalid numbers and coercible non-numbers, accepts 0 and 11', function () {
  ['index', 'ranking'].forEach(function (name) {
    [12, -1, NaN, Infinity, -Infinity, 3.5, '0', '11', null, undefined, true, {}, []].forEach(function (stored) {
      const h = harness(name, stored);
      h.page.onLoad();
      assert.strictEqual(h.page.data.hasZodiac, false, name + ': ' + String(stored));
      assert.strictEqual(h.page.data.myBranch, -1, name);
      assert.deepStrictEqual(h.page.data.expanded, {}, name);
      if (name === 'index') {
        assert.strictEqual(h.page.data.myZodiacName, '', name);
        h.page.onCardTap({ currentTarget: { dataset: { idx: 0 } } });
        assert.strictEqual(h.page.data.showPicker, true, name);
        assert.ok(h.page.data.flips.every(function (value) { return value === false; }), name);
      }
      h.page.onUnload();
    });
    [0, 11].forEach(function (stored) {
      const h = harness(name, stored);
      h.page.onLoad();
      assert.strictEqual(h.page.data.hasZodiac, true, name);
      assert.strictEqual(h.page.data.myBranch, stored, name);
      assert.strictEqual(h.page.data.expanded[stored], true, name);
      h.page.onUnload();
    });
  });
});

check('onShow rebuilds at Beijing midnight and keeps only one active watcher', function () {
  PAGE_NAMES.forEach(function (name) {
    const h = harness(name, 0);
    h.page.onLoad();
    h.page.onShow();
    h.page.onShow();
    assert.strictEqual(h.buildCalls, 1, name + ' rebuilt during same day');
    assert.strictEqual(h.activeWatches, 1, name + ' accumulated watchers');
    h.page.onHide();
    assert.strictEqual(h.activeWatches, 0, name);
    h.setNow(AFTER_MIDNIGHT);
    h.fireActiveWatches();
    assert.strictEqual(h.buildCalls, 1, name + ' hidden page refreshed through stopped watcher');
    h.page.onShow();
    assert.strictEqual(h.buildCalls, 2, name);
    assert.strictEqual(dateKey(h.page, name), '2026-11-25', name);
    assert.strictEqual(h.activeWatches, 1, name);
    h.page.onUnload();
    assert.strictEqual(h.activeWatches, 0, name);
  });
});

check('foreground watch callback refreshes all pages and onHide stops it', function () {
  PAGE_NAMES.forEach(function (name) {
    const h = harness(name, 0);
    h.page.onLoad();
    h.page.onShow();
    h.setNow(AFTER_MIDNIGHT);
    h.fireActiveWatches();
    assert.strictEqual(h.buildCalls, 2, name);
    assert.strictEqual(dateKey(h.page, name), '2026-11-25', name);
    h.page.onHide();
    assert.strictEqual(h.activeWatches, 0, name);
    h.setNow('2026-11-25T16:00:00.000Z');
    h.fireActiveWatches();
    assert.strictEqual(h.buildCalls, 2, name);
    h.page.onUnload();
  });
});

check('index flips persist within the day and reset on both resumed and foreground day changes', function () {
  ['resume', 'foreground'].forEach(function (mode) {
    const h = harness('index', 0);
    h.page.onLoad();
    h.page.onShow();
    h.page.onCardTap({ currentTarget: { dataset: { idx: 0 } } });
    assert.strictEqual(h.page.flipped[0], true, mode);
    assert.strictEqual(h.page.data.flips[0], true, mode + ' setData bracket path failed');
    h.page.onShow();
    assert.strictEqual(h.page.data.flips[0], true, mode + ' same-day flip was lost');
    if (mode === 'resume') h.page.onHide();
    h.setNow(AFTER_MIDNIGHT);
    if (mode === 'resume') h.page.onShow();
    else h.fireActiveWatches();
    assert.strictEqual(h.page.data.flips.length, 12, mode);
    assert.ok(h.page.data.flips.every(function (value) { return value === false; }), mode);
    assert.ok(h.page.flipped.every(function (value) { return value === false; }), mode);
    h.page.onUnload();
  });
});

check('index: a quick upward flick anywhere on the centre card flies today\'s card out and raises tomorrow\'s; a tap or a downward flick brings today back', function () {
  const h = harness('index', 0);
  const page = h.page;
  page.onLoad();
  const tomorrow = content.getDay('2026-11-25');
  const tm = tomorrow.rank.filter(function (x) { return x.branch === 0; })[0];
  assert.strictEqual(page.data.canPeek, true);
  assert.strictEqual(page.data.peek, null);
  assert.strictEqual(page.data.peekY, '960.0', 'tomorrow\'s card waits below the stage');
  assert.strictEqual(page.data.peekMaskOn, false);
  // The page test has no real timers: stand in for the glide by jumping to its target.
  let glided = null;
  page.startPeekGlide = function (target) { glided = target; this.setPeekPos(target); this.finishPeek(target); };
  const start = function (x, y, t) { page.onTouchStart({ touches: [{ clientX: x, clientY: y }], timeStamp: t }); };
  const move = function (x, y, t) { page.onTouchMove({ touches: [{ clientX: x, clientY: y }], timeStamp: t }); };
  const end = function (x, y, t) { page.onTouchEnd({ changedTouches: [{ clientX: x, clientY: y }], timeStamp: t }); };
  const flick = function (y0, y1, t0) {   // 60ms, |y1 - y0| px
    start(195, y0, t0); move(195, (y0 + y1) / 2, t0 + 30); end(195, y1, t0 + 60);
  };
  let clock = RealDate.parse(BEFORE_MIDNIGHT);
  const later = function () { clock += 900; h.setNow(new RealDate(clock).toISOString()); }; // past the tap guard
  const home = page.data.styles[0];
  const gone = 'transform: translateY(-960.0rpx) ' + home.slice('transform: '.length);
  // A shaky tap (32px downward slip, quick): nothing swaps, nothing flips, and the trailing tap is ignored.
  start(195, 400, 1000); move(194, 432, 1030); end(194, 432, 1050);
  assert.strictEqual(glided, 0, 'a downward slip must settle on today');
  assert.ok(Math.abs(page.peekPos) < 1e-9); assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.styles[0], home);
  page.onCardTap({ currentTarget: { dataset: { idx: 0 } } });
  assert.strictEqual(page.flipped[0], false, 'a downward slip must not flip the card');
  // Slow drag up 60px: both cards move together, following the finger, with no transition.
  glided = null;
  start(195, 420, 2000); move(195, 360, 2030);
  assert.ok(/^transform: translateY\(-205\.7rpx\) translateX\(0\.00%\)/.test(page.data.styles[0]), 'today\'s card flies up with the finger');
  assert.strictEqual(page.data.peekY, '754.3', 'tomorrow\'s card rises from below, a fixed distance behind');
  assert.strictEqual(page.data.peekDim, '0.154'); assert.strictEqual(page.data.peekMaskOn, true);
  assert.strictEqual(page.data.animating, false, 'no transition while following the finger');
  assert.strictEqual(page.data.peek.text, tm.text); assert.strictEqual(page.data.peek.starLine, tm.starLine);
  assert.strictEqual(page.data.peek.tierName, tm.tierName);
  assert.strictEqual(page.data.peek.compact, tm.starLine.length >= 19 && tm.text.replace(/\n/g, '').length >= 126);
  end(195, 360, 2150);   // released after a pause: too short to count
  assert.strictEqual(glided, 0); assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.styles[0], home);
  assert.strictEqual(page.peekShown, false);
  // A quick 60px flick: tomorrow's card takes the place.
  glided = null;
  flick(420, 360, 3000);
  assert.strictEqual(glided, 1);
  assert.strictEqual(page.data.peekY, '0.0'); assert.strictEqual(page.data.styles[0], gone);
  assert.strictEqual(page.data.peekDim, '0.720'); assert.strictEqual(page.data.peekMaskOn, true);
  assert.strictEqual(page.peekShown, true);
  // While tomorrow is in place: a horizontal swipe does not change the zodiac, and tapping a card does not flip it.
  glided = null;
  start(300, 420, 4000); move(160, 420, 4060); end(160, 420, 4120);
  assert.strictEqual(page.pos, 0, 'no zodiac change while tomorrow is in place'); assert.strictEqual(glided, null);
  later();
  page.onCardTap({ currentTarget: { dataset: { idx: 0 } } });
  assert.strictEqual(page.flipped[0], false, 'a tap on the deck returns to today instead of flipping');
  page.onStageTap();
  assert.strictEqual(glided, 0, 'a tap returns to today');
  assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.styles[0], home); assert.strictEqual(page.data.peekMaskOn, false);
  // A quick downward flick on today's card (like trying to scroll) stays on today: the target is clamped to 0.
  glided = null;
  flick(360, 420, 5000);
  assert.strictEqual(glided, 0); assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.styles[0], home);
  // An upward flick while tomorrow is in place stays on tomorrow: the target is clamped to 1.
  flick(420, 360, 6000);
  assert.strictEqual(glided, 1);
  glided = null;
  flick(360, 300, 6500);
  assert.strictEqual(glided, 1); assert.strictEqual(page.data.peekY, '0.0'); assert.strictEqual(page.data.styles[0], gone);
  // A downward flick brings today back.
  glided = null;
  flick(360, 420, 7000);
  assert.strictEqual(glided, 0); assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.styles[0], home);
  // Slow drags go by where they stop: 180px down returns, 100px down stays.
  flick(420, 360, 8000);
  glided = null;
  start(195, 300, 9000); move(195, 480, 9100); end(195, 480, 9220);
  assert.strictEqual(glided, 0, 'a slow 180px downward drag returns to today');
  flick(420, 360, 10000);
  glided = null;
  start(195, 300, 11000); move(195, 400, 11100); end(195, 400, 11220);
  assert.strictEqual(glided, 1, 'a slow 100px downward drag stays on tomorrow');
  // Catching the swap mid-glide: a tap, or a horizontal move, lets it finish; a vertical drag continues from where it stopped.
  page._peekGlide = 1; page.setPeekPos(0.6); page.peekShown = false;
  glided = null;
  start(195, 420, 12000); end(195, 420, 12050);
  assert.strictEqual(glided, 1, 'a tap that stops the glide lets it finish'); assert.strictEqual(page._peekGlide, null);
  page._peekGlide = 1; page.setPeekPos(0.4); page.peekShown = false;
  glided = null;
  start(300, 420, 13000); move(160, 420, 13060); end(160, 420, 13120);
  assert.strictEqual(glided, 0, 'a horizontal move that stops the glide lets it finish'); assert.strictEqual(page._peekGlide, null);
  page._peekGlide = 1; page.setPeekPos(0.6); page.peekShown = false;
  glided = null;
  start(195, 420, 14000); move(195, 300, 14030);
  assert.ok(page.peekPos > 1 && page.peekPos < 1.01, 'the drag continues from the stopped position with a rubber band');
  end(195, 300, 14090);
  assert.strictEqual(glided, 1);
  later();
  page.onStageTap();
  assert.strictEqual(page.data.peekY, '960.0');
  // Only the centre card starts the swap: a vertical swipe that begins on the side stack does nothing.
  page._cardW = 320; page._stageCx = 187.5;
  page.peekBranch = -1; glided = null;
  start(370, 420, 16000); move(370, 360, 16030);
  assert.strictEqual(page._axis, 'x', 'a swipe that starts beside the centre card is not a peek'); assert.strictEqual(page.peekPos, 0);
  end(370, 360, 16060);
  assert.strictEqual(glided, null);
  start(100, 420, 17000); move(100, 360, 17030);
  assert.strictEqual(page._axis, 'y'); assert.strictEqual(page.data.peek.text, tm.text);
  end(100, 360, 17150);
  assert.strictEqual(glided, 0);
  // Back on today: flipping and horizontal swiping work as before.
  later();
  page.onCardTap({ currentTarget: { dataset: { idx: 0 } } });
  assert.strictEqual(page.flipped[0], true);
  let glidedX = null;
  page.startGlide = function (target) { glidedX = target; };
  start(300, 400, 15000); move(160, 404, 15060);
  assert.strictEqual(page._axis, 'x'); assert.strictEqual(page.data.peekY, '960.0', 'no vertical movement on a horizontal swipe');
  end(160, 404, 15120);
  assert.strictEqual(glidedX, 1);
  // Rebuilding on a new day resets the swap.
  flick(420, 360, 18000);
  assert.strictEqual(page.peekShown, true);
  h.setNow(AFTER_MIDNIGHT);
  page.build();
  assert.strictEqual(page.data.peek, null); assert.strictEqual(page.data.peekY, '960.0'); assert.strictEqual(page.data.peekMaskOn, false);
  assert.strictEqual(page.peekPos, 0); assert.strictEqual(page.peekShown, false); assert.strictEqual(page.data.styles[0], home);
  assert.ok(displayedStrings(page.data).every(function (text) { return !text.includes('undefined'); }));
  page.onUnload();
  // The WXML / WXSS must wire the same handlers and layers (static check; no rendering here).
  const wxml = fs.readFileSync(path.join(root, 'pages/index/index.wxml'), 'utf8');
  ['catchtouchmove="onTouchMove"', "{{canPeek ? '✦ 上滑看明日运势 ✦' : '✦ 点我翻回生肖 ✦'}}", 'class="peek-layer"',
    'class="peek-mask {{peekMaskOn ? \'on\' : \'\'}}"', 'style="transform: translateY({{peekY}}rpx);"',
    "fortune-text {{peek.compact ? 'compact' : ''}}"].forEach(function (s) {
    assert.ok(wxml.indexOf(s) >= 0, 'index.wxml must contain ' + s);
  });
  assert.strictEqual((wxml.match(/bindtap="onStageTap"/g) || []).length, 2, 'both the stage and the page mask return to today on tap');
  ['peek-tip', 'peekOpen', 'peekDate', 'onPeekTouchMove'].forEach(function (s) {
    assert.strictEqual(wxml.indexOf(s), -1, 'index.wxml must no longer contain ' + s);
  });
  const wxss = fs.readFileSync(path.join(root, 'pages/index/index.wxss'), 'utf8');
  ['.cf-wrap', '.peek-mask', '.peek-layer', '.peek-veil', '.peek-card', 'translateY(960rpx)'].forEach(function (s) {
    assert.ok(wxss.indexOf(s) >= 0, 'index.wxss must contain ' + s);
  });
  assert.strictEqual(wxss.indexOf('.peek-tip'), -1, 'index.wxss must no longer style the old hint');
});

check('all pages retain day Ganzhi outside the almanac window without undefined text', function () {
  const key = '2029-01-01';
  const expected = calendar.getAlmanac(key).dayGz;
  PAGE_NAMES.forEach(function (name) {
    const h = harness(name, 0, { now: '2028-12-31T16:00:00.000Z' });
    h.page.onLoad();
    assert.strictEqual(dateKey(h.page, name), key, name);
    assert.strictEqual(h.page.data.inWindow, false, name);
    if (name === 'index') {
      assert.strictEqual(h.page.data.dayGz, expected);
      assert.strictEqual(h.page.data.dateBig, expected + '日');
    } else if (name === 'ranking') assert.ok(h.page.data.dateLine.includes(expected + '日'));
    else assert.strictEqual(h.page.data.a.dayGz, expected);
    assert.ok(displayedStrings(h.page.data).every(function (text) { return !text.includes('undefined'); }), name);
    const share = h.page.onShareAppMessage();
    assert.ok(typeof share.title === 'string' && !share.title.includes('undefined'), name);
    h.page.onUnload();
  });
});

check('rank-free page data remains usable and both WXML number labels require item.rank', function () {
  ['index', 'ranking'].forEach(function (name) {
    const h = harness(name, 0, { withoutRanks: true });
    h.page.onLoad();
    const items = h.page.data.groups.reduce(function (out, group) { return out.concat(group.items); }, []);
    assert.strictEqual(items.length, 12, name);
    assert.ok(items.every(function (item) { return !Object.prototype.hasOwnProperty.call(item, 'rank'); }), name);
    const wxml = fs.readFileSync(path.join(root, 'pages', name, name + '.wxml'), 'utf8');
    const labels = wxml.match(/<text\b[^>]*>\s*NO\.\{\{item\.rank\}\}\s*<\/text>/g) || [];
    assert.ok(labels.length > 0, name + ' rank binding not found');
    labels.forEach(function (tag) {
      assert.match(tag, /wx:if="\{\{item\.rank\}\}"/, name + ' unguarded rank label');
    });
    assert.ok(items.every(function (item) { return !Boolean(item.rank); }), name);
    assert.strictEqual(Boolean({ rank: 1 }.rank), true);
    h.page.onUnload();
  });
});

console.log('Page verification complete: ' + checks + ' groups passed (runtime stubs; no graphical preview).');
