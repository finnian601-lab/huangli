'use strict';

// All CLI execution happens in a fresh OS temporary sandbox. TEST_* copy is
// written/installed only there. This script never installs or activates the project.
// The sandbox is deliberately retained; no recursive deletion is performed.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const copyV1 = require('../utils/engine/copy-v1');
const facts = require('../utils/engine/daily-facts');

const PROJECT = path.resolve(__dirname, '..');
const TEMP_ROOT = fs.realpathSync(os.tmpdir());
const SANDBOX = fs.realpathSync(fs.mkdtempSync(path.join(TEMP_ROOT, 'zodiac-editorial-cli-')));
function contained(root, target) {
  const relative = path.relative(path.resolve(root), path.resolve(target));
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}
assert.ok(contained(TEMP_ROOT, SANDBOX), 'resolved sandbox must be beneath OS temp');
assert.ok(path.basename(SANDBOX).startsWith('zodiac-editorial-cli-'));
function sandboxPath(relative) {
  const full = path.resolve(SANDBOX, relative);
  assert.ok(contained(SANDBOX, full), 'sandbox target must remain inside its resolved root');
  return full;
}
function digest(filename) {
  if (!fs.existsSync(filename)) return null;
  const stat = fs.statSync(filename, { bigint: true });
  return { bytes: String(stat.size), modified: String(stat.mtimeNs),
    sha256: crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex') };
}
const PROTECTED = ['data/copy-v1-library.js', 'utils/engine/release.js', 'editorial/copy-library.authored.json'];
const projectBefore = PROTECTED.map(function (name) { return digest(path.join(PROJECT, name)); });

function copyFile(relative) {
  const target = sandboxPath(relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(path.join(PROJECT, relative), target);
}
fs.readdirSync(path.join(PROJECT, 'utils', 'engine'), { withFileTypes: true }).forEach(function (entry) {
  if (entry.isFile() && entry.name.endsWith('.js')) copyFile(path.join('utils', 'engine', entry.name));
});
['data/almanac-data.js', 'data/copy-v1-library.js', 'tools/export-editorial.js',
  'tools/validate-editorial.js', 'tools/install-editorial.js'].forEach(copyFile);

const LIBRARY = sandboxPath('data/copy-v1-library.js');
const RELEASE = sandboxPath('utils/engine/release.js');
// A controlled baseline makes the test reusable even after a real release.
fs.writeFileSync(LIBRARY, 'module.exports = null;\n', 'utf8');
fs.writeFileSync(RELEASE, "module.exports = { profile: 'legacy' };\n", 'utf8');
const BASE_LIBRARY = fs.readFileSync(LIBRARY);
const BASE_RELEASE = fs.readFileSync(RELEASE);

function fixture(version) {
  const value = copyV1.createTemplate(), coverage = facts.getCoverage();
  value.libraryVersion = version;
  coverage.states.forEach(function (key, index) {
    value.labels.states[key] = 'TEST_STATE_' + index;
    value.blocks.opening[key] = Array.from({ length: 12 }, function (_, n) { return 'TEST_OPEN_' + index + '_' + n + ' {zodiac}'; });
    value.blocks.closing[key] = [];
  });
  coverage.shiShen.forEach(function (key, index) {
    value.blocks.theme[key] = Array.from({ length: 12 }, function (_, n) { return 'TEST_THEME_' + index + '_' + n + ' {shiShen}'; });
  });
  coverage.relations.forEach(function (key, index) {
    value.labels.relations[key] = key === 'none' ? '' : 'TEST_RELATION_' + index;
    value.blocks.relation[key] = key === 'none' ? [] : Array.from({ length: 12 }, function (_, n) { return 'TEST_REL_' + index + '_' + n + ' {relationLabel}'; });
  });
  coverage.peach.forEach(function (key, index) {
    value.labels.peach[key] = key === 'none' ? '' : 'TEST_PEACH_' + index;
    value.blocks.peach[key] = key === 'none' ? [] : Array.from({ length: 12 }, function (_, n) { return 'TEST_PEACH_' + index + '_' + n + ' {peachLabel}'; });
  });
  value.labels.void = 'TEST_VOID';
  value.blocks.void = ['TEST_VOID_0 {voidLabel}', 'TEST_VOID_1 {voidLabel}'];
  value.starLineParts = ['{shiShen}', '{relationLabel}', '{peachLabel}', '{voidLabel}'];
  value.starLineSeparator = '|';
  value.partSeparator = '\n';
  return value;
}
function writeJson(relative, value, bom) {
  const file = sandboxPath(relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, (bom ? '\uFEFF' : '') + JSON.stringify(value, null, 2) + '\n', 'utf8');
  return file;
}
const AUTHORED = writeJson('editorial/copy-library.authored.json', fixture('TEST_LIBRARY_1'));
const SPACED = writeJson('editorial/TEST authored library.json', fixture('TEST_LIBRARY_1'), true);
const authoredBefore = digest(AUTHORED);

function snapshot() {
  const files = {};
  function walk(directory) {
    fs.readdirSync(directory, { withFileTypes: true }).sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (entry) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) files[path.relative(SANDBOX, file).split(path.sep).join('/')] = digest(file);
      else throw new Error('Unexpected non-file entry in sandbox');
    });
  }
  walk(SANDBOX);
  return files;
}
function changedFiles(before, after) {
  return Array.from(new Set(Object.keys(before).concat(Object.keys(after)))).filter(function (name) {
    return JSON.stringify(before[name]) !== JSON.stringify(after[name]);
  }).sort();
}
function relativeFile(filename) { return path.relative(SANDBOX, filename).split(path.sep).join('/'); }
function cli(name, args) {
  const result = spawnSync(process.execPath, [sandboxPath('tools/' + name + '.js')].concat(args || []), {
    cwd: SANDBOX, encoding: 'utf8', timeout: 30000, windowsHide: true,
  });
  if (result.error) throw result.error;
  return result;
}
function success(result) {
  assert.strictEqual(result.status, 0, 'CLI failed: ' + result.stderr.slice(0, 2000));
  return JSON.parse(result.stdout);
}
function rejectedWithoutChanges(name, args) {
  const before = snapshot();
  const result = cli(name, args);
  assert.notStrictEqual(result.status, 0, 'CLI accepted invalid arguments/input: ' + name + ' ' + args.join(' '));
  assert.deepStrictEqual(snapshot(), before, 'failed command must not alter sandbox files');
}
function moduleValue(filename) {
  const resolved = require.resolve(filename);
  delete require.cache[resolved];
  return require(resolved);
}
let passed = 0, failed = 0;
function test(name, run) {
  try { run(); passed++; console.log('PASS ' + name); }
  catch (error) { failed++; console.error('FAIL ' + name + ': ' + error.message.slice(0, 2000)); }
}

test('validate CLI accepts a BOM JSON path with spaces and writes nothing', function () {
  const before = snapshot();
  const summary = success(cli('validate-editorial', [SPACED]));
  assert.strictEqual(summary.libraryVersion, 'TEST_LIBRARY_1');
  assert.strictEqual(summary.renderedItems, 720);
  assert.ok(summary.semanticReview.indexOf('required') >= 0);
  assert.deepStrictEqual(summary.repetitionWarnings, []);
  assert.deepStrictEqual(snapshot(), before);
});

test('default install command validates only and leaves library/profile/backups untouched', function () {
  const before = snapshot();
  const result = success(cli('install-editorial', [SPACED]));
  assert.strictEqual(result.mode, 'validate-only');
  assert.strictEqual(result.result.renderedItems, 720);
  assert.deepStrictEqual(snapshot(), before);
  assert.deepStrictEqual(fs.readFileSync(LIBRARY), BASE_LIBRARY);
  assert.deepStrictEqual(fs.readFileSync(RELEASE), BASE_RELEASE);
});

test('export creates only facts, coverage and empty writing slots; authored work is preserved', function () {
  const result = success(cli('export-editorial', ['2026-11-24', '2']));
  assert.ok(contained(SANDBOX, result.output));
  assert.strictEqual(result.userCopyWritten, false);
  assert.strictEqual(result.dates, 2);
  assert.strictEqual(result.facts, 24);
  assert.strictEqual(result.cycleFacts, 720);
  const handoff = sandboxPath('editorial/handoff');
  assert.deepStrictEqual(fs.readdirSync(handoff).sort(), ['copy-library.template.json', 'coverage.json', 'cycle-60.json', 'daily-facts.json', 'manifest.json']);
  const daily = JSON.parse(fs.readFileSync(path.join(handoff, 'daily-facts.json'), 'utf8'));
  assert.deepStrictEqual(daily.days.map(function (day) { return day.dateKey; }), ['2026-11-24', '2026-11-25']);
  assert.ok(daily.days.every(function (day) { return day.items.length === 12; }));
  const cycle = JSON.parse(fs.readFileSync(path.join(handoff, 'cycle-60.json'), 'utf8'));
  assert.strictEqual(cycle.cycle.length, 60);
  assert.ok(cycle.cycle.every(function (day) { return day.items.length === 12; }));
  const template = JSON.parse(fs.readFileSync(path.join(handoff, 'copy-library.template.json'), 'utf8'));
  assert.deepStrictEqual(template, copyV1.createTemplate());
  assert.throws(function () { copyV1.validateLibrary(template); }, /EDITORIAL_/);
  assert.deepStrictEqual(digest(AUTHORED), authoredBefore);
  assert.deepStrictEqual(fs.readFileSync(LIBRARY), BASE_LIBRARY);
  assert.deepStrictEqual(fs.readFileSync(RELEASE), BASE_RELEASE);
});

test('export rejects invalid dates and counts before changing existing output or authored files', function () {
  ['', 'TEST_DATE', '2026-02-30', '2026-13-01', '2026-1-01'].forEach(function (date) {
    rejectedWithoutChanges('export-editorial', [date, '2']);
  });
  ['', '0', '-1', '1.5', '367', 'TEST_COUNT', 'NaN'].forEach(function (count) {
    rejectedWithoutChanges('export-editorial', ['2026-11-24', count]);
  });
  assert.deepStrictEqual(digest(AUTHORED), authoredBefore);
});

test('all CLIs reject unknown or surplus parameters without writing files', function () {
  rejectedWithoutChanges('validate-editorial', [SPACED, '--unknown']);
  rejectedWithoutChanges('validate-editorial', [SPACED, 'TEST_EXTRA']);
  rejectedWithoutChanges('export-editorial', ['2026-11-24', '2', '--unknown']);
  rejectedWithoutChanges('export-editorial', ['2026-11-24', '2', 'TEST_EXTRA']);
  rejectedWithoutChanges('install-editorial', [SPACED, '--unknown']);
  rejectedWithoutChanges('install-editorial', [SPACED, '--install', '--unknown']);
  rejectedWithoutChanges('install-editorial', [SPACED, '--activate', '--unknown']);
  rejectedWithoutChanges('validate-editorial', []);
  rejectedWithoutChanges('install-editorial', []);
});

test('bad libraries cannot write installed files, profile or backups in any install mode', function () {
  const cases = [];
  cases.push(writeJson('editorial/TEST empty.json', copyV1.createTemplate()));
  const wrongVersion = fixture('TEST_BAD_RULE');
  wrongVersion.ruleVersion = 'TEST_OTHER_RULE';
  cases.push(writeJson('editorial/TEST rule mismatch.json', wrongVersion));
  const missing = fixture('TEST_MISSING');
  delete missing.blocks.theme[Object.keys(missing.blocks.theme)[0]];
  cases.push(writeJson('editorial/TEST missing key.json', missing));
  const html = fixture('TEST_HTML');
  html.blocks.opening.supportive[0] = '<b>TEST_HTML</b>';
  cases.push(writeJson('editorial/TEST html.json', html));
  const extra = fixture('TEST_PROTO');
  Object.defineProperty(extra, '__proto__', { value: { TEST_POLLUTED: true }, enumerable: true });
  cases.push(writeJson('editorial/TEST prototype key.json', extra));
  const malformed = sandboxPath('editorial/TEST invalid JSON.json');
  fs.writeFileSync(malformed, 'TEST_INVALID_JSON\n', 'utf8');
  cases.push(malformed);
  cases.push(sandboxPath('editorial/TEST missing file.json'));
  cases.forEach(function (file) {
    rejectedWithoutChanges('validate-editorial', [file]);
    [[], ['--install'], ['--activate']].forEach(function (flags) {
      rejectedWithoutChanges('install-editorial', [file].concat(flags));
    });
  });
  assert.strictEqual({}.TEST_POLLUTED, undefined);
});

test('--install changes only the installed library and creates restorable prior-state backups', function () {
  const filesBefore = snapshot();
  const profileBefore = digest(RELEASE);
  const result = success(cli('install-editorial', [SPACED, '--install']));
  assert.strictEqual(path.resolve(result.installed), LIBRARY);
  assert.strictEqual(result.activated, false);
  assert.strictEqual(result.deployed, false);
  assert.ok(contained(SANDBOX, result.backup));
  assert.deepStrictEqual(changedFiles(filesBefore, snapshot()), [
    relativeFile(LIBRARY), relativeFile(path.join(result.backup, 'copy-v1-library.js')),
    relativeFile(path.join(result.backup, 'release.js')),
  ].sort());
  assert.deepStrictEqual(fs.readFileSync(path.join(result.backup, 'copy-v1-library.js')), BASE_LIBRARY);
  assert.deepStrictEqual(fs.readFileSync(path.join(result.backup, 'release.js')), BASE_RELEASE);
  assert.deepStrictEqual(digest(RELEASE), profileBefore);
  assert.strictEqual(moduleValue(RELEASE).profile, 'legacy');
  const installed = moduleValue(LIBRARY);
  assert.deepStrictEqual(installed, fixture('TEST_LIBRARY_1'));
  copyV1.validateLibrary(installed);
  assert.deepStrictEqual(digest(AUTHORED), authoredBefore);
});

test('--activate installs the new library and v1 profile; both previous files restore exactly', function () {
  const next = fixture('TEST_LIBRARY_2');
  next.labels.states.supportive = 'TEST_STATE_REVISION_2';
  const file = writeJson('editorial/TEST activate.json', next);
  const filesBefore = snapshot();
  const priorLibrary = fs.readFileSync(LIBRARY), priorRelease = fs.readFileSync(RELEASE);
  const result = success(cli('install-editorial', [file, '--activate']));
  assert.strictEqual(result.activated, true);
  assert.strictEqual(result.deployed, false);
  assert.ok(contained(SANDBOX, result.backup));
  assert.deepStrictEqual(changedFiles(filesBefore, snapshot()), [
    relativeFile(LIBRARY), relativeFile(RELEASE),
    relativeFile(path.join(result.backup, 'copy-v1-library.js')),
    relativeFile(path.join(result.backup, 'release.js')),
  ].sort());
  assert.deepStrictEqual(moduleValue(LIBRARY), next);
  assert.strictEqual(moduleValue(RELEASE).profile, 'v1');
  const backupLibrary = path.resolve(result.backup, 'copy-v1-library.js');
  const backupRelease = path.resolve(result.backup, 'release.js');
  assert.ok(contained(SANDBOX, backupLibrary) && contained(SANDBOX, backupRelease));
  assert.deepStrictEqual(fs.readFileSync(backupLibrary), priorLibrary);
  assert.deepStrictEqual(fs.readFileSync(backupRelease), priorRelease);
  // Restore only the two explicitly checked files inside this temporary sandbox.
  fs.copyFileSync(backupLibrary, LIBRARY);
  fs.copyFileSync(backupRelease, RELEASE);
  assert.deepStrictEqual(fs.readFileSync(LIBRARY), priorLibrary);
  assert.deepStrictEqual(fs.readFileSync(RELEASE), priorRelease);
  assert.strictEqual(moduleValue(RELEASE).profile, 'legacy');
  assert.strictEqual(moduleValue(LIBRARY).libraryVersion, 'TEST_LIBRARY_1');
  assert.deepStrictEqual(digest(AUTHORED), authoredBefore);
});

test('protected main-project library, release profile and authored file remain untouched', function () {
  assert.deepStrictEqual(PROTECTED.map(function (name) { return digest(path.join(PROJECT, name)); }), projectBefore);
});

console.log('\nEditorial CLI sandbox: ' + passed + ' passed, ' + failed + ' failed.');
console.log('Retained TEST-only sandbox: ' + SANDBOX);
console.log('No main-project installation, activation, publication or cleanup was performed.');
process.exitCode = failed ? 1 : 0;
