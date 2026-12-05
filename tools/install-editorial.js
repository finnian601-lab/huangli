// Local installation only. Does not publish, deploy, or contact any external service.
const fs = require('fs');
const path = require('path');
const validate = require('./validate-editorial').validateFile;
const filename = process.argv[2];
const flags = process.argv.slice(3);
if (flags.some(function (flag) { return ['--install', '--activate'].indexOf(flag) < 0; })) throw new Error('Unknown flag');
const result = validate(filename);
if (!flags.length) {
  console.log(JSON.stringify({ mode: 'validate-only', result: result.summary }, null, 2));
} else {
  const root = path.resolve(__dirname, '..');
  const target = path.join(root, 'data', 'copy-v1-library.js');
  const release = path.join(root, 'utils', 'engine', 'release.js');
  // Preserve the previous installed library and release configuration before each installation.
  const backup = path.join(root, 'editorial', 'install-backups', new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid);
  fs.mkdirSync(backup, { recursive: true });
  fs.copyFileSync(target, path.join(backup, 'copy-v1-library.js'));
  fs.copyFileSync(release, path.join(backup, 'release.js'));
  fs.writeFileSync(target, '// Validated authored library. Source: editorial handoff.\nmodule.exports = ' + JSON.stringify(result.library) + ';\n', 'utf8');
  if (flags.indexOf('--activate') >= 0) fs.writeFileSync(release, "module.exports = { profile: 'v1' };\n", 'utf8');
  console.log(JSON.stringify({ installed: target, activated: flags.indexOf('--activate') >= 0, backup: backup, deployed: false }));
}
