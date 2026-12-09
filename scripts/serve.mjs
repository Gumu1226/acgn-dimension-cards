import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectRoot, runtimePath } from './project.mjs';

const contentTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.woff': 'font/woff', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
};

export function createStaticServer(root = projectRoot) {
  return createServer((request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return;
    }
    let url, file;
    try {
      url = new URL(request.url, 'http://localhost');
      file = runtimePath(root, url.pathname);
    } catch {
      response.writeHead(400); response.end('Bad request'); return;
    }
    if (!file || !existsSync(file)) {
      response.writeHead(404); response.end('Not found'); return;
    }
    if (basename(file) === 'index.html' && !url.pathname.endsWith('/') && !url.pathname.endsWith('/index.html')) {
      response.writeHead(308, { Location: url.pathname + '/' + url.search }); response.end(); return;
    }
    const stat = statSync(file);
    const etag = `W/"${stat.size}-${stat.mtimeMs}"`;
    const headers = { 'Content-Type': contentTypes[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache', ETag: etag, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes' };
    if (request.headers['if-none-match'] === etag) {
      response.writeHead(304, headers); response.end(); return;
    }
    // iPhone 的浏览器只有在服务器支持分段请求时才肯播放视频
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
    let start = 0, end = stat.size - 1;
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
      if (range[1] && range[2]) end = Math.min(Number(range[2]), stat.size - 1);
      if (start >= stat.size || start > end) {
        response.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); response.end(); return;
      }
      response.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    } else response.writeHead(200, { ...headers, 'Content-Length': stat.size });
    if (request.method === 'HEAD') { response.end(); return; }
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const portIndex = args.indexOf('--port');
  const port = portIndex < 0 ? (args.includes('--dist') ? 4173 : 5173) : Number(args[portIndex + 1]);
  const root = args.includes('--dist') ? resolve(projectRoot, 'dist') : projectRoot;
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !existsSync(root)) {
    console.error('Invalid port or missing dist/. Run npm run build before preview.');
    process.exitCode = 1;
  } else {
    const server = createStaticServer(root);
    server.on('error', error => { console.error(error.message); process.exitCode = 1; });
    server.listen(port, '127.0.0.1', () => console.log(`Serving ${args.includes('--dist') ? 'dist/' : 'source'} at http://127.0.0.1:${port}`));
    for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close());
  }
}
