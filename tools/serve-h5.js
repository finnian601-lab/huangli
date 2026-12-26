'use strict';

// A dependency-free local preview server. Only the generated website is served.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, 'h5', 'dist');
const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = Number(portIndex < 0 ? 4173 : args[portIndex + 1]);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid --port');
if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('No website build found. Run npm run build first, or use npm run dev.');
  process.exit(1);
}
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.gif': 'image/gif',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer(function (req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return;
  }
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch (_) { res.writeHead(400); res.end('Bad request'); return; }
  // /huangli/ exercises the same subdirectory layout as GitHub project Pages.
  if (pathname === '/huangli') { res.writeHead(302, { Location: '/huangli/' }); res.end(); return; }
  if (pathname.startsWith('/huangli/')) pathname = pathname.slice('/huangli'.length);
  if (pathname.endsWith('/')) pathname += 'index.html';
  const filename = path.resolve(root, '.' + pathname);
  const relative = path.relative(root, filename);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.stat(filename, function (error, stat) {
    if (error || !stat.isFile()) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
      'Content-Length': stat.size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') { res.end(); return; }
    const stream = fs.createReadStream(filename);
    stream.on('error', function () { res.destroy(); });
    stream.pipe(res);
  });
});
server.on('error', function (error) { console.error(error.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', function () {
  const actualPort = server.address().port;
  console.log('黄历预览：http://127.0.0.1:' + actualPort + '/');
  console.log('子目录验证：http://127.0.0.1:' + actualPort + '/huangli/');
  console.log('修改源码后重新运行 npm run build，再刷新浏览器。Ctrl+C 停止。');
});
