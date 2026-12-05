const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const root = path.resolve(__dirname, '..');
const scripts = ['verify-zodiac-v1.js', 'verify-calendar.js', 'verify-editorial.js',
  'verify-editorial-cli.js', 'verify-pages.js', 'verify.js', 'verify-samples.js', 'check-structure.js', 'build-h5.js', 'smoke-h5.js', 'verify-public-package.js'];
const results = [];
for (const script of scripts) {
  const result = cp.spawnSync(process.execPath, [path.join(__dirname, script)], { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const item = { script: script, passed: result.status === 0, exitCode: result.status,
    summary: (result.stdout || '').trim().split(/\r?\n/).slice(-2).join(' | ') };
  results.push(item);
  console.log((item.passed ? 'PASS ' : 'FAIL ') + script + ' ' + item.summary);
  if (!item.passed) console.error(result.stderr || result.stdout || String(result.error));
}
// Original article provenance audits remain in the private research workspace.
// Public tests validate the shipped product without third-party article snapshots.
const report = { scope: 'public package verification; browser and deployment checks are separate',
  executedAt: new Date().toISOString(), activeProfile: require('../utils/engine/release').profile,
  ruleVersion: require('../utils/engine/zodiac-v1').RULE_VERSION,
  authoredCopyPresent: require('../data/copy-v1-library') !== null, results: results };
const out = path.join(root, 'artifacts', 'verification-result.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n', 'utf8');
if (results.some(function (r) { return !r.passed; })) process.exitCode = 1;
