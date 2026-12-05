'use strict';

// Read-only integration checks. Fixtures contain TEST_* tokens/placeholders only;
// they are never installed, exported, or used as authored product copy.
// Passing these checks validates mechanics, not an editor's semantic judgment.
const assert = require('assert');
const facts = require('../utils/engine/daily-facts');
const copyV1 = require('../utils/engine/copy-v1');
const content = require('../utils/engine/content');
const { watchDay } = require('../utils/engine/day-watch');
const COVERAGE = facts.getCoverage();
const DATES = Array.from({ length: 60 }, function (_, offset) {
  return new Date(Date.UTC(2026, 10, 24 + offset)).toISOString().slice(0, 10);
});
let passed = 0, failed = 0;

function test(name, run) {
  try {
    run();
    passed++;
    console.log('PASS ' + name);
  } catch (error) {
    failed++;
    console.error('FAIL ' + name + ': ' + error.message.slice(0, 1800));
  }
}
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function own(value, key) { return Object.prototype.hasOwnProperty.call(value, key); }
function at(value, path) { return path.reduce(function (part, key) { return part[key]; }, value); }
function replaceAt(value, path, replacement) {
  at(value, path.slice(0, -1))[path[path.length - 1]] = replacement;
}
function rejected(change, code) {
  const library = fixture();
  change(library);
  assert.throws(function () { copyV1.validateLibrary(library); }, code || /EDITORIAL_/);
}
function variants(prefix, suffix) {
  return Array.from({ length: 12 }, function (_, index) {
    return prefix + '_' + index + (suffix ? ' ' + suffix : '');
  });
}
function fixture() {
  const library = copyV1.createTemplate();
  library.libraryVersion = 'TEST_LIBRARY_1';
  COVERAGE.states.forEach(function (key, index) {
    library.labels.states[key] = 'TEST_STATE_' + index;
    library.blocks.opening[key] = variants('TEST_OPEN_' + index, '{zodiac} {stateLabel}');
    library.blocks.closing[key] = variants('TEST_CLOSE_' + index, '{zhi}');
  });
  COVERAGE.shiShen.forEach(function (key, index) {
    library.blocks.theme[key] = variants('TEST_THEME_' + index, '{shiShen}');
  });
  COVERAGE.relations.forEach(function (key, index) {
    library.labels.relations[key] = key === 'none' ? '' : 'TEST_RELATION_LABEL_' + index;
    library.blocks.relation[key] = key === 'none' ? [] : variants('TEST_RELATION_' + index, '{relationLabel}');
  });
  COVERAGE.peach.forEach(function (key, index) {
    library.labels.peach[key] = key === 'none' ? '' : 'TEST_PEACH_LABEL_' + index;
    library.blocks.peach[key] = key === 'none' ? [] : variants('TEST_PEACH_' + index, '{peachLabel}');
  });
  library.labels.void = 'TEST_VOID_LABEL';
  library.blocks.void = variants('TEST_VOID', '{voidLabel}');
  library.starLineParts = ['{shiShen}', '{relationLabel}', '{peachLabel}', '{voidLabel}'];
  library.starLineSeparator = '|';
  library.partSeparator = '\n';
  return library;
}

function fakeClock(iso) {
  let timestamp = Date.parse(iso), nextId = 0;
  const tasks = new Map();
  const callbacks = [];
  return {
    options: {
      now: function () { return new Date(timestamp); },
      setTimeout: function (callback, delay) {
        assert.ok(Number.isFinite(delay) && delay > 0, 'watcher schedules a bounded positive delay');
        const id = ++nextId;
        tasks.set(id, { callback: callback, due: timestamp + delay });
        callbacks.push(callback);
        return id;
      },
      clearTimeout: function (id) { tasks.delete(id); },
    },
    pending: function () { return tasks.size; },
    staleCallback: function () { return callbacks[callbacks.length - 1]; },
    advance: function (milliseconds) {
      const end = timestamp + milliseconds;
      let count = 0;
      while (tasks.size) {
        const entry = Array.from(tasks.entries()).sort(function (a, b) { return a[1].due - b[1].due; })[0];
        if (entry[1].due > end) break;
        assert.ok(++count < 10000, 'watcher must not schedule an immediate infinite loop');
        tasks.delete(entry[0]);
        timestamp = entry[1].due;
        entry[1].callback();
      }
      timestamp = end;
    },
  };
}

content.setCloudDaily(null);
content.setEditorialLibrary(null);
const LEGACY_BASELINE = DATES.map(function (dateKey) { return clone(content.getDay(dateKey, 'legacy')); });

test('template contains no authored text and cannot be mistaken for a completed library', function () {
  const template = copyV1.createTemplate();
  assert.strictEqual(template.libraryVersion, '');
  assert.deepStrictEqual(template.starLineParts, []);
  assert.strictEqual(template.starLineSeparator, '');
  assert.strictEqual(template.partSeparator, '');
  assert.strictEqual(template.labels.void, '');
  ['states', 'relations', 'peach'].forEach(function (kind) {
    Object.values(template.labels[kind]).forEach(function (label) { assert.strictEqual(label, ''); });
  });
  Object.keys(template.blocks).forEach(function (kind) {
    if (kind === 'void') assert.deepStrictEqual(template.blocks[kind], []);
    else Object.values(template.blocks[kind]).forEach(function (pool) { assert.deepStrictEqual(pool, []); });
  });
  assert.throws(function () { copyV1.validateLibrary(template); }, /EDITORIAL_/);
  template.libraryVersion = 'TEST_EMPTY';
  assert.throws(function () { copyV1.validateLibrary(template); }, /EDITORIAL_/);
  [null, undefined, {}, [], 'TEST_LIBRARY'].forEach(function (value) {
    assert.throws(function () { copyV1.validateLibrary(value); }, /EDITORIAL_/);
  });
  assert.throws(function () { content.getDay(DATES[0], 'v1'); }, /EDITORIAL_LIBRARY_MISSING/);
});

test('complete TEST fixture validates; all metadata versions and mandatory keys are enforced', function () {
  const library = fixture();
  const validation = copyV1.validateLibrary(library);
  assert.deepStrictEqual(validation.coverage, COVERAGE);
  assert.strictEqual(validation.ruleVersion, facts.RULE_VERSION);
  assert.strictEqual(validation.libraryVersion, library.libraryVersion);
  rejected(function (x) { x.schemaVersion = 'TEST_OTHER_SCHEMA'; }, /SCHEMA_MISMATCH/);
  rejected(function (x) { x.ruleVersion = 'TEST_OTHER_RULE'; }, /RULE_VERSION_MISMATCH/);
  ['', 'TEST SPACE', 'TEST'.repeat(30), null].forEach(function (version) {
    rejected(function (x) { x.libraryVersion = version; }, /LIBRARY_VERSION/);
  });
  const paths = [
    ['labels'], ['starLineParts'], ['starLineSeparator'], ['partSeparator'], ['blocks'],
    ['labels', 'states', COVERAGE.states[0]],
    ['labels', 'relations', COVERAGE.relations[0]],
    ['labels', 'peach', COVERAGE.peach[0]], ['labels', 'void'],
    ['blocks', 'opening', COVERAGE.states[0]], ['blocks', 'theme', COVERAGE.shiShen[0]],
    ['blocks', 'relation', COVERAGE.relations[0]], ['blocks', 'peach', COVERAGE.peach[0]],
    ['blocks', 'void'], ['blocks', 'closing', COVERAGE.states[0]],
  ];
  paths.forEach(function (path) {
    rejected(function (x) { delete at(x, path.slice(0, -1))[path[path.length - 1]]; });
  });
  const day = facts.getDayFacts(DATES[0]);
  day.ruleVersion = 'TEST_OTHER_FACT_VERSION';
  assert.throws(function () { copyV1.renderDay(day, library); }, /FACT_VERSION_MISMATCH/);
});

test('HTML, malformed or unknown tokens, invalid labels/separators and blank entries are refused', function () {
  ['<b>TEST</b>', '<script>TEST</script>', '{unknown}', '{zodiac_extra}', '{{zodiac}}', '{zodiac', '}', '', '   ', 'TEST'.repeat(1001)]
    .forEach(function (entry) {
      rejected(function (x) { x.blocks.opening.supportive[0] = entry; });
    });
  rejected(function (x) { x.labels.states.supportive = '{zodiac}'; }, /LITERAL_LABEL_REQUIRED/);
  rejected(function (x) { x.labels.void = '{voidLabel}'; }, /LITERAL_LABEL_REQUIRED/);
  rejected(function (x) { x.labels.peach.none = '<TEST>'; }, /PLAIN_TEXT_REQUIRED/);
  rejected(function (x) { x.starLineSeparator = '{zhi}'; }, /LITERAL_SEPARATOR_REQUIRED/);
  rejected(function (x) { x.partSeparator = '<br>'; }, /PLAIN_TEXT_REQUIRED/);
  ['shiShen', 'relationLabel', 'peachLabel', 'voidLabel'].forEach(function (token) {
    rejected(function (x) {
      x.starLineParts = x.starLineParts.filter(function (part) { return part !== '{' + token + '}'; });
    }, /STAR_LINE_FACT_MISSING/);
  });
});

test('relationship and peach coverage cannot silently disappear, including compound keys', function () {
  COVERAGE.relations.filter(function (key) { return key !== 'none' && key !== 'same'; }).forEach(function (key) {
    rejected(function (x) { x.blocks.relation[key] = []; }, /RELATION_COVERAGE/);
  });
  COVERAGE.peach.filter(function (key) { return key !== 'none'; }).forEach(function (key) {
    rejected(function (x) { x.blocks.peach[key] = []; }, /PEACH_COVERAGE/);
  });
  COVERAGE.states.forEach(function (key) {
    rejected(function (x) { x.blocks.opening[key] = []; }, /POOL/);
  });
  COVERAGE.shiShen.forEach(function (key) {
    rejected(function (x) { x.blocks.theme[key] = []; }, /POOL/);
  });
  const optional = fixture();
  optional.blocks.relation.none = [];
  optional.blocks.relation.same = [];
  optional.blocks.peach.none = [];
  optional.blocks.void = [];
  COVERAGE.states.forEach(function (key) { optional.blocks.closing[key] = []; });
  copyV1.validateLibrary(optional); // Explicit optional body sections still leave star-line facts present.
});

test('sparse arrays and unexpected/prototype dictionary keys cannot masquerade as authored pools', function () {
  const paths = [
    ['starLineParts'], ['blocks', 'opening', COVERAGE.states[0]],
    ['blocks', 'theme', COVERAGE.shiShen[0]], ['blocks', 'relation', COVERAGE.relations[0]],
    ['blocks', 'peach', COVERAGE.peach[0]], ['blocks', 'void'],
    ['blocks', 'closing', COVERAGE.states[0]],
  ];
  paths.forEach(function (path) { rejected(function (x) { replaceAt(x, path, new Array(1)); }, /SPARSE_POOL/); });
  ['__proto__', 'constructor', 'prototype', 'TEST_EXTRA'].forEach(function (key) {
    rejected(function (x) {
      Object.defineProperty(x, key, { value: { TEST_POLLUTED: true }, enumerable: true });
    }, /KEYS/);
    rejected(function (x) {
      Object.defineProperty(x.labels.states, key, { value: 'TEST_EXTRA', enumerable: true });
    }, /KEYS/);
  });
  rejected(function (x) { Object.setPrototypeOf(x, { TEST_INHERITED: true }); });
  rejected(function (x) { Object.setPrototypeOf(x.labels.states, { TEST_INHERITED: true }); });
  rejected(function (x) { x.toJSON = function () { return null; }; }, /KEYS/);
  assert.strictEqual({}.TEST_POLLUTED, undefined);
  const nullProto = fixture();
  nullProto.labels.states = Object.assign(Object.create(null), nullProto.labels.states);
  copyV1.validateLibrary(nullProto);
});

test('60 consecutive days render 720 stable records; facts, relationships and state remain unchanged', function () {
  const library = fixture();
  const libraryBefore = clone(library);
  const seenCycles = new Set(), seenRelations = new Set(), seenPeach = new Set();
  DATES.forEach(function (dateKey) {
    const day = facts.getDayFacts(dateKey);
    const snapshot = clone(day);
    seenCycles.add(day.gzIndex);
    assert.strictEqual(day.timeZone, 'Asia/Shanghai');
    assert.deepStrictEqual(day.groups.flatMap(function (group) { return group.branches; }).sort(function (a, b) { return a - b; }),
      Array.from({ length: 12 }, function (_, branch) { return branch; }));
    const output = copyV1.renderDay(day, library);
    assert.strictEqual(output.length, 12);
    assert.deepStrictEqual(copyV1.renderDay(day, library), output);
    assert.deepStrictEqual(day, snapshot, 'renderer must not modify facts');
    output.forEach(function (item, branch) {
      const source = day.items[branch];
      Object.keys(source).forEach(function (key) { assert.deepStrictEqual(item[key], source[key], key); });
      assert.strictEqual(item.branch, branch);
      assert.strictEqual(own(item, 'rank'), false);
      assert.strictEqual(own(item, 'score'), false);
      assert.strictEqual(item.tier, facts.STYLE_KEYS[source.state]);
      assert.strictEqual(item.tierName, library.labels.states[source.state]);
      assert.strictEqual(item.ruleVersion, facts.RULE_VERSION);
      assert.strictEqual(item.libraryVersion, library.libraryVersion);
      assert.ok(item.text.startsWith('TEST_OPEN_'));
      assert.ok(item.text.indexOf('TEST_THEME_' + COVERAGE.shiShen.indexOf(source.shiShen) + '_') >= 0);
      assert.strictEqual(/[{}<>]/.test(item.text + item.starLine), false);
      assert.strictEqual(item.text.indexOf('undefined'), -1);
      const labels = [source.shiShen, library.labels.relations[source.relationKey],
        library.labels.peach[source.peachKey], source.void ? library.labels.void : ''].filter(Boolean);
      assert.strictEqual(item.starLine, labels.join('|'));
      // Beyond the per-state budget, parts are dropped from the end. Steady cards take peach and void before
      // their own-branch relationship, so that note can be dropped; a guiding relationship never is.
      const has = { relation: source.relationKey !== 'none', peach: source.peachKey !== 'none', void: source.void };
      const order = source.state === 'steady' ? ['peach', 'void', 'relation'] : ['relation', 'peach', 'void'];
      const shown = order.filter(function (part) { return has[part]; }).concat('closing')
        .slice(0, Math.max(0, copyV1.PART_BUDGET[source.state] - 2));
      assert.deepStrictEqual(item.text.split('\n').map(function (part) { return part.split(' ')[0].split('_')[1]; }),
        ['OPEN', 'THEME'].concat(shown.map(function (part) { return { relation: 'RELATION', peach: 'PEACH', void: 'VOID', closing: 'CLOSE' }[part]; })));
      if (has.relation && source.state !== 'steady') assert.ok(item.text.indexOf(library.labels.relations[source.relationKey]) >= 0);
      if (has.peach) assert.ok(item.text.indexOf(library.labels.peach[source.peachKey]) >= 0);
      seenRelations.add(source.relationKey);
      seenPeach.add(source.peachKey);
    });
  });
  assert.strictEqual(seenCycles.size, 60);
  assert.deepStrictEqual(Array.from(seenRelations).sort(), COVERAGE.relations);
  assert.deepStrictEqual(Array.from(seenPeach).sort(), COVERAGE.peach);
  assert.deepStrictEqual(library, libraryBefore);
});

test('same-day variants rotate within each shared state/theme/relation/peach/void/closing pool', function () {
  const library = fixture();
  DATES.forEach(function (dateKey) {
    const day = facts.getDayFacts(dateKey), rendered = copyV1.renderDay(day, library);
    const shared = new Map();
    rendered.forEach(function (item) {
      item.text.split('\n').forEach(function (part) {
        // First word is TEST_<pool>_<variant>; values after it must not hide duplicate selections.
        const firstWord = part.split(' ')[0];
        const match = /^(TEST_.+)_([0-9]+)$/.exec(firstWord);
        assert.ok(match, 'fixture line has a distinguishable variant');
        if (!shared.has(match[1])) shared.set(match[1], []);
        shared.get(match[1]).push(Number(match[2]));
      });
    });
    shared.forEach(function (indices) {
      assert.strictEqual(new Set(indices).size, indices.length, 'no duplicate variant before a pool is exhausted');
      // Bag allocation need not be numerically adjacent; same-day uniqueness is the contract.
    });
  });
});

function freshRenderer() {
  const filename = require.resolve('../utils/engine/copy-v1');
  const cached = require.cache[filename];
  delete require.cache[filename];
  const renderer = require(filename);
  require.cache[filename] = cached;
  return renderer;
}
function resizeFixture(library, lengths) {
  function resize(pool, n, key) {
    const template = pool.length ? pool[0] : 'TEST_ADDED_' + key + '_0';
    return Array.from({ length: n }, function (_, index) {
      return template.replace(/^(TEST_\S+)_0/, '$1_' + index);
    });
  }
  Object.keys(library.blocks).forEach(function (kind) {
    if (Array.isArray(library.blocks[kind])) library.blocks[kind] = resize(library.blocks[kind], lengths(kind), kind);
    else Object.keys(library.blocks[kind]).forEach(function (key) {
      library.blocks[kind][key] = resize(library.blocks[kind][key], lengths(kind, key), kind + '_' + key);
    });
  });
  return library;
}
function dateAt(offset) { return new Date(Date.parse('2026-01-01T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10); }
function slots(item) {
  return item.text.split('\n').map(function (part) {
    const match = /^(TEST_.+)_([0-9]+)$/.exec(part.split(' ')[0]);
    assert.ok(match); return { key: match[1], index: +match[2] };
  });
}
function checkBagWindow(library, days, checkAdjacent) {
  const sizes = {}, rounds = new Map(), snapshots = new Map(), last = new Map();
  Object.values(library.blocks).forEach(function (group) {
    (Array.isArray(group) ? [group] : Object.values(group)).forEach(function (pool) {
      if (pool.length) sizes[/^(TEST_.+)_([0-9]+)$/.exec(pool[0].split(' ')[0])[1]] = pool.length;
    });
  });
  let completeBags = 0;
  for (let offset = 0; offset < days; offset++) {
    const date = dateAt(offset), rendered = copyV1.renderDay(facts.getDayFacts(date), library);
    snapshots.set(date, rendered.map(function (x) { return x.text; }));
    const today = new Map();
    rendered.forEach(function (item) {
      slots(item).forEach(function (slot) {
        assert.ok(slot.index >= 0 && slot.index < sizes[slot.key], 'selected index belongs to the pool');
        const id = item.branch + '|' + slot.key;
        if (checkAdjacent && sizes[slot.key] > 1) {
          assert.notStrictEqual(last.get(id), slot.index, 'adjacent uses repeated across a bag/block boundary: ' + id + ' ' + date);
        }
        last.set(id, slot.index);
        if (!rounds.has(id)) rounds.set(id, new Set());
        const bag = rounds.get(id);
        assert.ok(!bag.has(slot.index), 'bag repeated before exhaustion: ' + id + ' ' + date);
        bag.add(slot.index);
        if (bag.size === sizes[slot.key]) { bag.clear(); completeBags++; }
        if (!today.has(slot.key)) today.set(slot.key, new Set());
        assert.ok(!today.get(slot.key).has(slot.index), 'same-day conflict: ' + slot.key + ' ' + date);
        today.get(slot.key).add(slot.index);
      });
    });
  }
  assert.ok(completeBags > 100, 'exercise repeated bag exhaustion and renewal');
  return snapshots;
}

test('actual pool sizes: 1096 days preserve bags, same-day uniqueness AND no adjacent repeats across block boundaries', function () {
  const installed = require('../data/copy-v1-library');
  const library = resizeFixture(fixture(), function (kind, key) {
    return key === undefined ? installed.blocks[kind].length : installed.blocks[kind][key].length;
  });
  const snapshots = checkBagWindow(library, 1096, true);
  const dates = [0, 1, 59, 60, 179, 180, 479, 480, 719, 720, 1095].map(dateAt);
  dates.reverse().forEach(function (date) {
    const fresh = freshRenderer();
    assert.deepStrictEqual(fresh.renderDay(facts.getDayFacts(date), clone(library)).map(function (x) { return x.text; }), snapshots.get(date));
    const reordered = facts.getDayFacts(date); reordered.items.reverse();
    assert.deepStrictEqual(fresh.renderDay(reordered, library).sort(function (a, b) { return a.branch - b.branch; }).map(function (x) { return x.text; }), snapshots.get(date));
  });
});

test('tight pools resolve shared last-slot conflicts without discarding or repeating bag entries', function () {
  const limits = { supportive: 3, mixed: 1, steady: 7, caution: 4 };
  const library = resizeFixture(fixture(), function (kind, key) {
    if (key === 'none') return 0;
    if (kind === 'opening' || kind === 'closing') return limits[key];
    if (kind === 'theme' || kind === 'void') return 2;
    return key === 'sanhe' || key === '咸池' ? 2 : 1;
  });
  checkBagWindow(library, 840);
  const tooSmall = clone(library); tooSmall.blocks.opening.steady.pop();
  assert.throws(function () { copyV1.renderDay(facts.getDayFacts(dateAt(0)), tooSmall); }, /POOL_CAPACITY:opening:steady/);
});

test('expanded pools above twelve entries keep full bags and every variant remains reachable', function () {
  const library = resizeFixture(fixture(), function (kind, key) {
    if (kind === 'opening' && key === 'steady') return 16;
    if (key === 'none') return 0;
    return 12;
  });
  assert.strictEqual(library.blocks.opening.steady.length, 16);
  checkBagWindow(library, 1020, true); // Includes the 60*16 block boundary.
});

test('cold random-access windows preserve cross-bag avoidance before the anchor and around distant blocks', function () {
  const installed = require('../data/copy-v1-library');
  const library = resizeFixture(fixture(), function (kind, key) {
    return key === undefined ? installed.blocks[kind].length : installed.blocks[kind][key].length;
  });
  [-100, -60, 0, 180, 240, 360, 420, 540, 600, 720, 960, 27000].forEach(function (middle) {
    const renderer = freshRenderer(), last = new Map();
    const dates = Array.from({ length: 121 }, function (_, i) { return dateAt(middle - 60 + i); });
    const results = new Map();
    // Query in reverse order, then assess chronological adjacent uses.
    dates.slice().reverse().forEach(function (date) { results.set(date, renderer.renderDay(facts.getDayFacts(date), library)); });
    dates.forEach(function (date) {
      results.get(date).forEach(function (item) {
        slots(item).forEach(function (slot) {
          const id = item.branch + '|' + slot.key;
          assert.notStrictEqual(last.get(id), slot.index, 'adjacent repeat in random-access window: ' + id + ' ' + date);
          last.set(id, slot.index);
        });
      });
    });
  });
});

test('random access, earlier dates, distant dates and same-version layout edits never depend on cache history', function () {
  const library = fixture();
  const cases = ['2025-12-31', '2025-01-01', '2026-01-01', '2029-01-01', '2099-12-31', '0001-01-01', '9999-12-31'];
  cases.forEach(function (date) {
    const baseline = freshRenderer().renderDay(facts.getDayFacts(date), library);
    const changed = clone(library); changed.blocks.peach.none = ['TEST_NEW_0', 'TEST_NEW_1', 'TEST_NEW_2', 'TEST_NEW_3', 'TEST_NEW_4', 'TEST_NEW_5', 'TEST_NEW_6', 'TEST_NEW_7', 'TEST_NEW_8', 'TEST_NEW_9', 'TEST_NEW_10', 'TEST_NEW_11'];
    const smaller = clone(library); smaller.blocks.opening.steady.pop();
    copyV1.renderDay(facts.getDayFacts(date), changed);
    copyV1.renderDay(facts.getDayFacts(date), smaller);
    assert.deepStrictEqual(copyV1.renderDay(facts.getDayFacts(date), library), baseline);
    // Optional pool changes affect actual use counts; compare against a cold renderer too.
    assert.deepStrictEqual(copyV1.renderDay(facts.getDayFacts(date), changed), freshRenderer().renderDay(facts.getDayFacts(date), changed));
  });
});

test('setEditorialLibrary snapshots external data; failed updates leave the working snapshot intact', function () {
  const supplied = fixture();
  content.setEditorialLibrary(supplied);
  const before = clone(content.getDay(DATES[0], 'v1'));
  supplied.libraryVersion = 'TEST_EXTERNAL_MUTATION';
  supplied.labels.states.supportive = 'TEST_EXTERNAL_MUTATION';
  supplied.blocks.opening.supportive.fill('TEST_EXTERNAL_MUTATION');
  supplied.blocks.theme[COVERAGE.shiShen[0]].length = 0;
  assert.deepStrictEqual(content.getDay(DATES[0], 'v1'), before);
  assert.throws(function () { content.setEditorialLibrary(supplied); }, /EDITORIAL_/);
  assert.deepStrictEqual(content.getDay(DATES[0], 'v1'), before);
  const day = content.getDay(DATES[0], 'v1');
  assert.strictEqual(day.rank.length, 12);
  day.rank.forEach(function (item) { assert.strictEqual(own(item, 'rank'), false); });
  day.groups.forEach(function (group) {
    assert.ok(group.items.length > 0);
    assert.ok(group.items.every(function (item) { return item.state === group.state; }));
  });
});

test('the release profile drives the default; old cloud text cannot affect v1 and missing v1 copy never falls back', function () {
  // The default follows utils/engine/release.js, so this test holds both before and after the v1 release.
  const release = require('../utils/engine/release');
  assert.ok(['legacy', 'v1'].indexOf(release.profile) >= 0, 'unknown release profile: ' + release.profile);
  assert.strictEqual(content.RULE_PROFILE, release.profile);
  content.setCloudDaily(null);
  content.setEditorialLibrary(fixture());
  DATES.forEach(function (dateKey, index) {
    assert.deepStrictEqual(content.getDay(dateKey, 'legacy'), LEGACY_BASELINE[index]);
    assert.deepStrictEqual(content.getDay(dateKey), content.getDay(dateKey, release.profile));
  });
  const baselineV1 = clone(content.getDay(DATES[0], 'v1'));
  const cloud = {};
  cloud[DATES[0]] = { texts: {}, quote: 'TEST_CLOUD_QUOTE' };
  for (let branch = 0; branch < 12; branch++) cloud[DATES[0]].texts[branch] = 'TEST_CLOUD_' + branch;
  content.setCloudDaily(cloud);
  assert.deepStrictEqual(content.getDay(DATES[0], 'v1'), baselineV1);
  const legacyCloud = content.getDay(DATES[0], 'legacy');
  assert.strictEqual(legacyCloud.quote, 'TEST_CLOUD_QUOTE');
  legacyCloud.rank.forEach(function (item) { assert.strictEqual(item.text, 'TEST_CLOUD_' + item.branch); });
  content.setEditorialLibrary(null);
  assert.throws(function () { content.getDay(DATES[0], 'v1'); }, /EDITORIAL_LIBRARY_MISSING/);
  assert.strictEqual(content.getDay(DATES[0], 'legacy').quote, 'TEST_CLOUD_QUOTE');
  content.setCloudDaily(null);
  assert.deepStrictEqual(content.getDay(DATES[0], 'legacy'), LEGACY_BASELINE[0]);
  assert.throws(function () { content.getDay(DATES[0], 'TEST_UNKNOWN_PROFILE'); }, /UNKNOWN_RULE_PROFILE/);
});

test('day-watch refreshes once after Beijing midnight and stops all future or stale callbacks', function () {
  const clock = fakeClock('2026-11-24T15:59:59.500Z');
  const changes = [];
  const stop = watchDay(function (dateKey) { changes.push(dateKey); }, clock.options);
  assert.deepStrictEqual(changes, []);
  assert.strictEqual(clock.pending(), 1);
  clock.advance(500); // Exactly UTC+8 midnight; watcher includes a small boundary cushion.
  assert.deepStrictEqual(changes, []);
  clock.advance(20);
  assert.deepStrictEqual(changes, ['2026-11-25']);
  clock.advance(120000);
  assert.deepStrictEqual(changes, ['2026-11-25']);
  assert.strictEqual(clock.pending(), 1);
  const stale = clock.staleCallback();
  stop();
  stop(); // Idempotent cleanup.
  assert.strictEqual(clock.pending(), 0);
  clock.advance(2 * 86400000);
  stale(); // A timer already queued by the host must also be harmless after stop.
  assert.strictEqual(clock.pending(), 0);
  assert.deepStrictEqual(changes, ['2026-11-25']);
});

test('day-watch can be stopped inside its change callback without scheduling a replacement', function () {
  const clock = fakeClock('2026-11-24T15:59:59.900Z');
  const changes = [];
  let stop;
  stop = watchDay(function (dateKey) { changes.push(dateKey); stop(); }, clock.options);
  clock.advance(120);
  assert.deepStrictEqual(changes, ['2026-11-25']);
  assert.strictEqual(clock.pending(), 0);
  clock.advance(86400000);
  assert.deepStrictEqual(changes, ['2026-11-25']);
});

// Process-local state only; no fixtures are persisted and no live runtime is affected.
content.setCloudDaily(null);
content.setEditorialLibrary(null);
console.log('\nEditorial integration: ' + passed + ' passed, ' + failed + ' failed.');
console.log('TEST fixtures verify rendering mechanics only; authored meaning and quality require editorial review.');
process.exitCode = failed ? 1 : 0;
