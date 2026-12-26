'use strict';

// Verify the actual deployment artifact and local preview entry points.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const dist = path.join(__dirname, 'h5', 'dist');
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const version = JSON.parse(fs.readFileSync(path.join(dist, 'version.json')));
assert.equal(version.version, require('../package.json').version);
assert.equal(version.libraryVersion, require('../data/copy-v1-library').libraryVersion);
assert.deepEqual(require('../data/copy-v1-library'), JSON.parse(fs.readFileSync(path.join(root, 'editorial/copy-library.authored.json'))));
assert.ok(!html.includes('{{'), 'HTML metadata placeholders must be replaced');
assert.ok(html.includes(require('../site.config.json').repositoryUrl));
['app', 'style'].forEach(function (name) {
  const extension = name === 'app' ? 'js' : 'css';
  const source = fs.readFileSync(path.join(dist, name + '.' + extension));
  const digest = crypto.createHash('sha256').update(source).digest('hex').slice(0, 8);
  assert.equal(version[name], name + '.' + digest + '.' + extension);
  assert.ok(html.includes(version[name]), 'HTML must load the current hashed asset');
});
const art = fs.readFileSync(path.join(dist, version.art));
assert.equal(version.art, 'art.' + crypto.createHash('sha256').update(art).digest('hex').slice(0, 8) + '.js');
assert.ok(html.includes(version.art) && html.includes('id="artSwitch"'));
for (const [key, hash] of Object.entries({
  portrait: 'ea2f4adda6d08404ded86785d4d34fa2477cbe426b24e4a89a94df236022f342',
  panorama: '238b8d0933b0a6fe51246c6d7d4a9fd58e867f4ee5068cc619f650861d48f11d'
})) {
  const file = 'assets/' + key + '.webp';
  assert.ok(art.includes(file));
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dist, file))).digest('hex'), hash);
}
assert.ok(!art.includes('jadeTools') && !html.includes('jadeTools'));
const visualAssets = ['sea.webp','forms.webp','bank.webp','jade.webp','panorama.webp','portrait.webp','body.woff2','title.ttf',
  'notoserifsc_OFL.txt','mashanzheng_OFL.txt'].map(name => 'assets/' + name);
[...visualAssets, 'LICENSE', 'THIRD_PARTY_NOTICES.txt', 'favicon.svg', 'assets/bg.jpg', 'assets/social-preview.jpg'].forEach(function (file) {
  assert.ok(fs.statSync(path.join(dist, file)).size > 0, 'missing public asset: ' + file);
});
['project.config.json', 'project.private.config.json', 'package.json', 'README.md', '.git', 'editorial', '_samples'].forEach(function (file) {
  assert.ok(!fs.existsSync(path.join(dist, file)), 'non-site file must not be deployed: ' + file);
});

async function main() {
  const child = spawn(process.execPath, [path.join(__dirname, 'serve-h5.js'), '--port', '0'], {
    cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let timeout;
  try {
    const url = await new Promise(function (resolve, reject) {
      let output = '';
      timeout = setTimeout(function () { reject(new Error('Preview server startup timed out')); }, 10000);
      child.on('error', reject);
      child.once('exit', function (code) { reject(new Error('Preview exited before ready: ' + code)); });
      child.stdout.on('data', function (data) {
        output += data.toString();
        const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
        if (match) { clearTimeout(timeout); resolve(match[0]); }
      });
    });
    for (const prefix of ['', 'huangli/']) {
      const page = await fetch(url + prefix);
      assert.equal(page.status, 200);
      assert.equal(await page.text(), html);
      for (const file of [version.app, version.style, version.art, ...visualAssets, 'assets/bg.jpg', 'favicon.svg', 'version.json', 'assets/social-preview.jpg']) {
        const asset = await fetch(url + prefix + file);
        assert.equal(asset.status, 200, prefix + file);
        assert.ok(Number(asset.headers.get('content-length')) > 0);
        await asset.arrayBuffer();
      }
    }
    assert.equal((await fetch(url + 'missing-file')).status, 404);
    assert.equal((await fetch(url + 'package.json')).status, 404);
    assert.equal((await fetch(url + '..%2f..%2fpackage.json')).status, 403);
    assert.equal((await fetch(url, { method: 'POST' })).status, 405);
    assert.equal((await fetch(url, { method: 'HEAD' })).status, 200);
    console.log('PASS public metadata, authored copy, hashed assets, licenses and root/subpath HTTP preview.');
  } finally {
    clearTimeout(timeout);
    child.kill();
  }
}
main().catch(function (error) { console.error(error); process.exitCode = 1; });
