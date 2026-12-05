// Export computational evidence and empty writing slots, never product copy.
const fs = require('fs');
const path = require('path');
const facts = require('../utils/engine/daily-facts');
const copy = require('../utils/engine/copy-v1');
const zodiac = require('../utils/engine/zodiac-v1');
if (process.argv.length > 4) throw new Error('Usage: node tools/export-editorial.js [YYYY-MM-DD] [count]');
const start = process.argv[2] === undefined ? '2026-11-24' : process.argv[2];
const count = Number(process.argv[3] === undefined ? 14 : process.argv[3]);
if (!Number.isInteger(count) || count < 1 || count > 366) throw new RangeError('count must be 1..366');
facts.getDayFacts(start); // Reject invalid dates before writing.
const out = path.resolve(__dirname, '..', 'editorial', 'handoff');
fs.mkdirSync(out, { recursive: true });
function save(name, data) { fs.writeFileSync(path.join(out, name), JSON.stringify(data, null, 2) + '\n', 'utf8'); }
const startTime = Date.parse(start + 'T00:00:00Z');
const days = [];
for (let i = 0; i < count; i++) days.push(facts.getDayFacts(new Date(startTime + i * 86400000).toISOString().slice(0, 10)));
const cycle = [];
for (let gz = 0; gz < 60; gz++) cycle.push({ gzIndex: gz, items: zodiac.buildFacts(gz % 10, gz % 12, { gzIndex: gz }) });
save('daily-facts.json', { ruleVersion: facts.RULE_VERSION, days: days });
save('cycle-60.json', { ruleVersion: facts.RULE_VERSION, cycle: cycle });
save('coverage.json', facts.getCoverage());
save('copy-library.template.json', copy.createTemplate());
save('manifest.json', {
  schemaVersion: 'editorial-handoff-v1', ruleVersion: facts.RULE_VERSION,
  from: start, days: count, cycleItems: 720,
  status: 'awaiting-authored-copy', activeProfile: require('../utils/engine/release').profile,
  authorOutput: 'editorial/copy-library.authored.json',
  validation: 'node tools/validate-editorial.js editorial/copy-library.authored.json',
});
console.log(JSON.stringify({ output: out, dates: count, facts: count * 12, cycleFacts: 720, userCopyWritten: false }));
