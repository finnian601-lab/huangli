// A text-free renderer/validator. All visible wording must come from an authored library.
const facts = require('./daily-facts');
const SCHEMA = 'zodiac-copy-v1';
const TOKENS = ['zodiac', 'zhi', 'shiShen', 'stateLabel', 'relationLabel', 'peachLabel', 'voidLabel'];
function fail(code) { throw new Error('EDITORIAL_' + code); }
function own(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }
function record(value) { return value && typeof value === 'object' && !Array.isArray(value)
  && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null); }
function dense(arr, path) {
  for (let i = 0; i < arr.length; i++) { if (!own(arr, i)) fail('SPARSE_POOL:' + path); }
}
function text(value, path, allowEmpty) {
  if (typeof value !== 'string' || (!allowEmpty && !value.trim())) fail('TEXT_REQUIRED:' + path);
  if (value.length > 4000 || /[<>]/.test(value)) fail('PLAIN_TEXT_REQUIRED:' + path);
  const leftovers = value.replace(/\{([a-zA-Z]+)\}/g, function (_, token) {
    if (TOKENS.indexOf(token) < 0) fail('UNKNOWN_TOKEN:' + path + ':' + token);
    return '';
  });
  if (/[{}]/.test(leftovers)) fail('INVALID_TOKEN:' + path);
}
function keysExact(obj, expected, path) {
  if (!record(obj)) fail('OBJECT_REQUIRED:' + path);
  const actual = Object.keys(obj).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected.slice().sort())) fail('KEYS:' + path);
}
function pools(obj, keys, path, optional) {
  keysExact(obj, keys, path);
  keys.forEach(function (key) {
    const arr = obj[key];
    if (!Array.isArray(arr) || (!optional && !arr.length) || arr.length > 100) fail('POOL:' + path + '.' + key);
    dense(arr, path + '.' + key);
    arr.forEach(function (entry, index) { text(entry, path + '.' + key + '[' + index + ']', false); });
  });
}
function labels(obj, keys, path, optionalKeys) {
  keysExact(obj, keys, path);
  keys.forEach(function (key) {
    text(obj[key], path + '.' + key, (optionalKeys || []).indexOf(key) >= 0);
    if (/[{}]/.test(obj[key])) fail('LITERAL_LABEL_REQUIRED:' + path + '.' + key);
  });
}
function validateLibrary(library) {
  if (!record(library)) fail('LIBRARY_MISSING');
  keysExact(library, ['schemaVersion', 'ruleVersion', 'libraryVersion', 'labels', 'starLineParts', 'starLineSeparator', 'partSeparator', 'blocks'], 'library');
  if (library.schemaVersion !== SCHEMA) fail('SCHEMA_MISMATCH');
  if (library.ruleVersion !== facts.RULE_VERSION) fail('RULE_VERSION_MISMATCH');
  if (typeof library.libraryVersion !== 'string' || !/^[a-zA-Z0-9._-]{1,80}$/.test(library.libraryVersion)) fail('LIBRARY_VERSION');
  const coverage = facts.getCoverage();
  keysExact(library.labels, ['states', 'relations', 'peach', 'void'], 'labels');
  labels(library.labels.states, coverage.states, 'labels.states');
  labels(library.labels.relations, coverage.relations, 'labels.relations', ['none']);
  labels(library.labels.peach, coverage.peach, 'labels.peach', ['none']);
  text(library.labels.void, 'labels.void', false);
  if (/[{}]/.test(library.labels.void)) fail('LITERAL_LABEL_REQUIRED:labels.void');
  if (!Array.isArray(library.starLineParts) || !library.starLineParts.length || library.starLineParts.length > 10) fail('STAR_LINE_PARTS');
  dense(library.starLineParts, 'starLineParts');
  library.starLineParts.forEach(function (part, index) { text(part, 'starLineParts[' + index + ']', false); });
  ['shiShen', 'relationLabel', 'peachLabel', 'voidLabel'].forEach(function (token) {
    if (library.starLineParts.join('').indexOf('{' + token + '}') < 0) fail('STAR_LINE_FACT_MISSING:' + token);
  });
  text(library.starLineSeparator, 'starLineSeparator', true);
  text(library.partSeparator, 'partSeparator', true);
  if (/[{}]/.test(library.starLineSeparator + library.partSeparator)) fail('LITERAL_SEPARATOR_REQUIRED');
  keysExact(library.blocks, ['opening', 'theme', 'relation', 'peach', 'void', 'closing'], 'blocks');
  pools(library.blocks.opening, coverage.states, 'blocks.opening', false);
  pools(library.blocks.theme, coverage.shiShen, 'blocks.theme', false);
  pools(library.blocks.relation, coverage.relations, 'blocks.relation', true);
  pools(library.blocks.peach, coverage.peach, 'blocks.peach', true);
  if (!Array.isArray(library.blocks.void) || library.blocks.void.length > 100) fail('POOL:blocks.void');
  dense(library.blocks.void, 'blocks.void');
  library.blocks.void.forEach(function (entry, i) { text(entry, 'blocks.void[' + i + ']', false); });
  pools(library.blocks.closing, coverage.states, 'blocks.closing', true);
  // The semantic relationship and romance features remain available and cannot silently vanish.
  coverage.relations.filter(function (key) { return key !== 'none' && key !== 'same'; }).forEach(function (key) {
    if (!library.blocks.relation[key].length) fail('RELATION_COVERAGE:' + key);
  });
  coverage.peach.filter(function (key) { return key !== 'none'; }).forEach(function (key) {
    if (!library.blocks.peach[key].length) fail('PEACH_COVERAGE:' + key);
  });
  return { coverage: coverage, ruleVersion: library.ruleVersion, libraryVersion: library.libraryVersion };
}
function hash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) { h ^= value.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function interpolate(template, values) {
  return template.replace(/\{([a-zA-Z]+)\}/g, function (_, key) { return values[key]; });
}
// Every card keeps its opening and theme, then at most this many parts in total, taken in priority order:
// relationship, peach, void, closing (steady cards take peach and void before their own-branch relationship).
// The card face has a fixed size, so this bounds how much text one card can carry. The star line still
// reports every fact.
const PART_BUDGET = { supportive: 4, mixed: 4, steady: 4, caution: 4 };
function candidatesFor(item, library) {
  const relation = [library.blocks.relation[item.relationKey], 'relation:' + item.relationKey];
  const peach = [library.blocks.peach[item.peachKey], 'peach:' + item.peachKey];
  const voidPart = [item.void ? library.blocks.void : [], 'void'];
  const closing = [library.blocks.closing[item.state], 'closing:' + item.state];
  const optional = (item.state === 'steady' ? [peach, voidPart, relation, closing] : [relation, peach, voidPart, closing])
    .filter(function (candidate) { return candidate[0].length; });
  return [
    [library.blocks.opening[item.state], 'opening:' + item.state],
    [library.blocks.theme[item.shiShen], 'theme:' + item.shiShen],
  ].concat(optional.slice(0, Math.max(0, PART_BUDGET[item.state] - 2)));
}

// Fixed anchor, independent of the installed almanac window and of query order.
// Under zodiac-v1 all pool eligibility repeats every 60 days. A 60*n-day block
// contains a whole number of n-use bags for EVERY zodiac, so block boundaries
// never discard a partially consumed bag. Negative blocks cover earlier dates.
const BAG_ANCHOR = Date.parse('2026-01-01T00:00:00Z');
const BAG_DAY_MS = 86400000;
const bagContexts = new Map(); // Two pool layouts, one block per pool: bounded disposable memoization.
function shuffledIndices(n, seed) {
  const indices = Array.from({ length: n }, function (_, i) { return i; });
  let state = seed >>> 0;
  for (let i = n - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1), value = indices[i];
    indices[i] = indices[j]; indices[j] = value;
  }
  return indices;
}
function bagContext(library) {
  // Text/labels do not affect slot eligibility. Include every size/empty flag:
  // editing an optional pool can change which later parts fit in PART_BUDGET.
  const layout = [];
  Object.keys(library.blocks).sort().forEach(function (kind) {
    const value = library.blocks[kind];
    if (Array.isArray(value)) layout.push([kind, value.length]);
    else Object.keys(value).sort().forEach(function (key) { layout.push([kind + ':' + key, value[key].length]); });
  });
  const id = JSON.stringify([library.ruleVersion, PART_BUDGET, layout]);
  if (bagContexts.has(id)) {
    const hit = bagContexts.get(id); bagContexts.delete(id); bagContexts.set(id, hit); return hit;
  }
  const context = { schedules: new Map(), plans: new Map() };
  for (let day = 0; day < 60; day++) {
    const dateKey = new Date(BAG_ANCHOR + day * BAG_DAY_MS).toISOString().slice(0, 10);
    facts.getDayFacts(dateKey).items.forEach(function (item) {
      candidatesFor(item, library).forEach(function (candidate) {
        const key = candidate[1], n = candidate[0].length;
        if (!context.schedules.has(key)) context.schedules.set(key, {
          n: n, days: Array.from({ length: 60 }, function () { return []; }), counts: Array(12).fill(0),
        });
        const schedule = context.schedules.get(key);
        schedule.days[day].push(item.branch); schedule.counts[item.branch]++;
        // If demand exceeds stock, same-day uniqueness is mathematically impossible.
        // Refuse this layout instead of silently repeating a sentence.
        if (schedule.days[day].length > n) fail('POOL_CAPACITY:' + key + ':' + schedule.days[day].length);
      });
    });
  }
  if (bagContexts.size >= 2) bagContexts.delete(bagContexts.keys().next().value);
  bagContexts.set(id, context);
  return context;
}
function avoidBagBoundaryRepeats(sequences, previous, key, block, n) {
  const links = [];
  sequences.forEach(function (sequence, branch) {
    if (!sequence.length) return;
    // Keep this block's last colour fixed. Its successor can therefore obtain
    // that colour from the RAW plan alone, without replaying earlier blocks.
    sequence[sequence.length - 1].fixed = true;
    let previousColour = -1;
    for (let day = previous.length / 12 - 1; day >= 0; day--) {
      if (previous[day * 12 + branch] >= 0) { previousColour = previous[day * 12 + branch]; break; }
    }
    for (let index = 0; index < sequence.length; index += n) {
      const link = { a: index ? sequence[index - 1] : null, b: sequence[index], previousColour: previousColour };
      links.push(link); link.b.links.push(link); if (link.a) link.a.links.push(link);
    }
  });
  function repeated(link) { return (link.a ? link.a.colour : link.previousColour) === link.b.colour; }
  let progress = true, pass = 0;
  while (progress) {
    progress = false;
    links.forEach(function (link) {
      if (!repeated(link)) return;
      let changed = false;
      [link.b, link.a].forEach(function (start) {
        if (!start || start.fixed || changed) return;
        const a = start.colour;
        const alternatives = shuffledIndices(n, hash(key + '|' + block + '|' + start.output + '|' + pass));
        for (const b of alternatives) {
          if (b === a) continue;
          // Swap an entire two-colour component, not just the new bag's first
          // entry: this preserves EVERY bag and EVERY day's distinct colours.
          const component = new Set([start]), queue = [start], affected = new Set();
          let fixed = false;
          for (let i = 0; i < queue.length; i++) {
            const edge = queue[i];
            if (edge.fixed) { fixed = true; break; }
            edge.links.forEach(function (other) { affected.add(other); });
            [edge.left[a], edge.left[b], edge.right[a], edge.right[b]].forEach(function (next) {
              if (next && !component.has(next)) { component.add(next); queue.push(next); }
            });
          }
          if (fixed) continue;
          const before = Array.from(affected).filter(repeated).length;
          queue.forEach(function (edge) { edge.colour = edge.colour === a ? b : a; });
          if (Array.from(affected).filter(repeated).length >= before) {
            queue.forEach(function (edge) { edge.colour = edge.colour === a ? b : a; });
            continue;
          }
          queue.forEach(function (edge) { edge.left[a] = null; edge.left[b] = null; edge.right[a] = null; edge.right[b] = null; });
          queue.forEach(function (edge) { edge.left[edge.colour] = edge; edge.right[edge.colour] = edge; });
          changed = true; progress = true; break;
        }
      });
    });
    pass++;
  }
  // Every accepted swap strictly reduces the total, so this always terminates.
  // If a future, very tight layout has no improving component, retain its valid
  // allocation rather than violate same-day uniqueness or a complete bag.
}
function makeBagPlan(schedule, key, block, rawOnly) {
  const n = schedule.n, span = 60 * n;
  const plan = new Int16Array(span * 12); plan.fill(-1);
  const occurrences = Array(12).fill(0), bags = new Map(), edges = [];
  const sequences = Array.from({ length: 12 }, function () { return []; });
  // Bipartite edge colouring: left node = one zodiac's n-use bag; right node =
  // one civil day. A sentence index (colour) is unique at BOTH endpoints.
  // Greedy independent bags can dead-end when two users have the same last
  // sentence left. An alternating-path swap resolves that conflict without
  // consuming/skipping a slot or repeating anything within either bag.
  // The entire fixed block is solved before any answer is returned; later
  // queries cannot recolour an already published answer.
  for (let day = 0; day < span; day++) {
    const right = Array(n).fill(null);
    schedule.days[day % 60].forEach(function (branch) {
      const round = Math.floor(occurrences[branch]++ / n);
      const id = branch + ':' + round;
      if (!bags.has(id)) bags.set(id, {
        slots: Array(n).fill(null),
        preference: shuffledIndices(n, hash(branch + '|' + key + '|' + (block * schedule.counts[branch] + round))),
      });
      const bag = bags.get(id), left = bag.slots, preference = bag.preference;
      let colour = preference.find(function (c) { return !left[c] && !right[c]; });
      if (colour === undefined) {
        const alpha = preference.find(function (c) { return !left[c]; });
        const beta = preference.find(function (c) { return !right[c]; });
        const path = [];
        let node = left, fromLeft = true, next = beta;
        while (node[next]) {
          const edge = node[next]; path.push(edge);
          node = fromLeft ? edge.right : edge.left;
          fromLeft = !fromLeft; next = next === beta ? alpha : beta;
        }
        path.forEach(function (edge) { edge.left[edge.colour] = null; edge.right[edge.colour] = null; });
        path.forEach(function (edge) {
          edge.colour = edge.colour === alpha ? beta : alpha;
          edge.left[edge.colour] = edge; edge.right[edge.colour] = edge;
        });
        colour = beta;
      }
      const edge = { left: left, right: right, colour: colour, output: day * 12 + branch, links: [], fixed: false };
      left[colour] = edge; right[colour] = edge; edges.push(edge);
      sequences[branch].push(edge);
    });
  }
  if (!rawOnly && n > 1) {
    avoidBagBoundaryRepeats(sequences, makeBagPlan(schedule, key, block - 1, true), key, block, n);
  }
  edges.forEach(function (edge) { plan[edge.output] = edge.colour; });
  return plan;
}
function renderDay(dayFacts, library) {
  validateLibrary(library);
  if (dayFacts.ruleVersion !== library.ruleVersion) fail('FACT_VERSION_MISMATCH');
  const context = bagContext(library);
  const offset = (Date.parse(dayFacts.dateKey + 'T00:00:00Z') - BAG_ANCHOR) / BAG_DAY_MS;
  if (!Number.isInteger(offset)) fail('INVALID_DATE');
  function choose(pool, key, branch) {
    if (!pool.length) return '';
    const span = 60 * pool.length, block = Math.floor(offset / span);
    let cached = context.plans.get(key);
    if (!cached || cached.block !== block) {
      cached = { block: block, indices: makeBagPlan(context.schedules.get(key), key, block) };
      context.plans.set(key, cached);
    }
    const index = cached.indices[(offset - block * span) * 12 + branch];
    if (index < 0) fail('POOL_SCHEDULE_MISMATCH:' + key);
    return pool[index];
  }
  return dayFacts.items.map(function (item) {
    const values = {
      zodiac: item.zodiac, zhi: item.zhi, shiShen: item.shiShen,
      stateLabel: library.labels.states[item.state], relationLabel: library.labels.relations[item.relationKey],
      peachLabel: library.labels.peach[item.peachKey], voidLabel: item.void ? library.labels.void : '',
    };
    const parts = candidatesFor(item, library)
      .map(function (candidate) { return interpolate(choose(candidate[0], candidate[1], item.branch), values); })
      .filter(Boolean);
    return Object.assign({}, item, {
      tier: facts.STYLE_KEYS[item.state], tierName: values.stateLabel,
      starLine: library.starLineParts.filter(function (part) {
        const tokens = part.match(/\{([a-zA-Z]+)\}/g) || [];
        return !tokens.length || tokens.some(function (token) { return !!values[token.slice(1, -1)]; });
      }).map(function (part) { return interpolate(part, values); }).filter(Boolean).join(library.starLineSeparator),
      text: parts.join(library.partSeparator),
      ruleVersion: dayFacts.ruleVersion, libraryVersion: library.libraryVersion,
    });
  });
}
function createTemplate() {
  const c = facts.getCoverage();
  function map(keys, value) { const result = {}; keys.forEach(function (key) { result[key] = value(); }); return result; }
  return {
    schemaVersion: SCHEMA, ruleVersion: facts.RULE_VERSION, libraryVersion: '',
    labels: { states: map(c.states, function () { return ''; }), relations: map(c.relations, function () { return ''; }), peach: map(c.peach, function () { return ''; }), void: '' },
    starLineParts: [], starLineSeparator: '', partSeparator: '',
    blocks: { opening: map(c.states, function () { return []; }), theme: map(c.shiShen, function () { return []; }), relation: map(c.relations, function () { return []; }), peach: map(c.peach, function () { return []; }), void: [], closing: map(c.states, function () { return []; }) },
  };
}
module.exports = { SCHEMA, validateLibrary, renderDay, createTemplate, PART_BUDGET };
