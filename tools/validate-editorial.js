const fs = require('fs');
const path = require('path');
const renderer = require('../utils/engine/copy-v1');
const facts = require('../utils/engine/daily-facts');

function validateFile(filename) {
  if (!filename) throw new Error('Usage: node tools/validate-editorial.js <authored-library.json>');
  const library = JSON.parse(fs.readFileSync(path.resolve(filename), 'utf8').replace(/^\uFEFF/, ''));
  const result = renderer.validateLibrary(library);
  const counts = {};
  for (let i = 0; i < 60; i++) {
    const date = new Date(Date.UTC(2026, 10, 24 + i)).toISOString().slice(0, 10);
    const day = facts.getDayFacts(date);
    const rendered = renderer.renderDay(day, library);
    if (rendered.length !== 12 || rendered.some(function (x) { return !x.text.trim() || !x.starLine.trim(); })) {
      throw new Error('EMPTY_RENDER:' + date);
    }
    const daily = {};
    day.items.forEach(function (x) {
      [['opening', x.state], ['theme', x.shiShen], ['relation', x.relationKey], ['peach', x.peachKey], ['closing', x.state]].forEach(function (pair) {
        const key = pair.join(':'); daily[key] = (daily[key] || 0) + 1;
      });
    });
    Object.keys(daily).forEach(function (key) { counts[key] = Math.max(counts[key] || 0, daily[key]); });
  }
  const repetitionWarnings = Object.keys(counts).filter(function (key) {
    const pair = key.split(':'); const pool = library.blocks[pair[0]][pair[1]];
    return pool.length > 0 && pool.length < counts[key];
  }).map(function (key) { return { pool: key, maximumDailyUses: counts[key] }; });
  return { library: library, summary: Object.assign(result, { renderedItems: 720, repetitionWarnings: repetitionWarnings,
    semanticReview: 'required; structural validation does not assess the truth or tone of wording' }) };
}
if (require.main === module) {
  try {
    if (process.argv.length !== 3) throw new Error('Usage: node tools/validate-editorial.js <authored-library.json>');
    console.log(JSON.stringify(validateFile(process.argv[2]).summary, null, 2));
  }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
module.exports = { validateFile };
