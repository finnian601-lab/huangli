// H5 构建：esbuild 打包 app.js + 引擎 + 数据 → dist/，并生成内容哈希文件名防缓存。
// dist 中同时保留无哈希的 app.js/style.css 供冒烟测试 require；index.html 引用哈希版本。
// 用法：在项目根目录运行 npm ci，然后 npm run build。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const src = path.join(__dirname, 'h5');
const dist = path.join(src, 'dist');

// Resolve and constrain the generated directory before recursive cleanup.
const expected = path.resolve(__dirname, 'h5', 'dist');
if (path.resolve(dist) !== expected || path.dirname(expected) !== path.resolve(src)) throw new Error('Unsafe build output');
if (fs.existsSync(dist)) {
  if (fs.lstatSync(dist).isSymbolicLink()) throw new Error('Refusing linked build output');
  const realParent = fs.realpathSync(src);
  if (path.dirname(fs.realpathSync(dist)) !== realParent) throw new Error('Build output escaped source directory');
}
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

esbuild.buildSync({
  entryPoints: [path.join(src, 'app.js')],
  bundle: true,
  minify: true,
  outfile: path.join(dist, 'app.js'),
  target: ['es2017'],
  legalComments: 'none',
});

// Only portable public assets belong in the build; domain verification is host-specific.
['index.html', 'style.css', 'art.js', 'favicon.svg'].forEach(function (f) {
  fs.copyFileSync(path.join(src, f), path.join(dist, f));
});
['LICENSE', 'THIRD_PARTY_NOTICES.txt'].forEach(function (f) {
  fs.copyFileSync(path.join(__dirname, '..', f), path.join(dist, f));
});
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

// 设计资产（夜空背景图等）一并打进部署包
const srcAssets = path.join(src, 'assets');
if (fs.existsSync(srcAssets)) {
  fs.cpSync(srcAssets, path.join(dist, 'assets'), { recursive: true });
}

// 内容哈希文件名：内容变则文件名变，浏览器缓存自动失效
function hashOf(name) {
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(dist, name))).digest('hex').slice(0, 8);
}
const appHashed = 'app.' + hashOf('app.js') + '.js';
const artHashed = 'art.' + hashOf('art.js') + '.js';
fs.renameSync(path.join(dist, 'art.js'), path.join(dist, artHashed));
const cssHashed = 'style.' + hashOf('style.css') + '.css';
fs.copyFileSync(path.join(dist, 'app.js'), path.join(dist, appHashed));
fs.copyFileSync(path.join(dist, 'style.css'), path.join(dist, cssHashed));

let html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const site = require('../site.config.json');
function attr(value) {
  return String(value).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}
const replacements = { SITE_URL: site.siteUrl, REPOSITORY_URL: site.repositoryUrl,
  DESCRIPTION: site.description, SOCIAL_IMAGE: new URL('assets/social-preview.jpg', site.siteUrl).href };
Object.keys(replacements).forEach(function (key) {
  html = html.split('{{' + key + '}}').join(attr(replacements[key]));
});
html = html.replace('href="style.css"', 'href="' + cssHashed + '"');
html = html.replace('src="app.js"', 'src="' + appHashed + '"');
html = html.replace('src="art.js"', 'src="' + artHashed + '"');
fs.writeFileSync(path.join(dist, 'index.html'), html, 'utf8');
const pkg = require('../package.json');
fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({
  version: pkg.version,
  ruleVersion: require('../utils/engine/zodiac-v1').RULE_VERSION,
  libraryVersion: require('../data/copy-v1-library').libraryVersion,
  commit: process.env.GITHUB_SHA || null,
  app: appHashed,
  style: cssHashed,
  art: artHashed,
}, null, 2) + '\n');

const size = fs.readdirSync(dist, {recursive:true}).reduce(function (sum, f) {
  const stat = fs.statSync(path.join(dist, f)); return sum + (stat.isFile() ? stat.size : 0);
}, 0);
console.log('H5 构建完成 →', dist);
console.log('资源引用:', appHashed, '|', cssHashed, '| 总体积', (size / 1024).toFixed(1) + ' KB');
