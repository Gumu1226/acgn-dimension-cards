import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { copyFile, realpath, stat } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
export const site = resolve(here, '../../../outputs/受控验收/phase5a/site');
const files = ['index.html', 'compare.html', 'studio.css', 'studio.js', 'compare.js', 'light.js', 'controls.js'];
const types = {'.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
               '.css':'text/css; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg'};
const asset = /^(?:cards\/bgm-\d+\/(?:original|still|tex)\.png|proofs\/bgm-\d+-(?:left\.png|right\.png|thumb\.jpg)|masks\/(?:SSR|UR)\/(?:foil|n[LRUD]|etch|tile)\.png)$/;

export async function syncSite(names = files) {
  await stat(resolve(site, 'cards.js'));
  for (const name of names) await copyFile(resolve(here, name), resolve(site, name));
}

export async function start(ip = '127.0.0.1', port = 0) {
  const root = await realpath(site);
  const server = createServer(async (req, res) => {
    const fail = code => { res.writeHead(code); res.end(); };
    if (!['GET', 'HEAD'].includes(req.method)) return fail(405);
    if (req.headers.host !== ip + ':' + server.address().port) return fail(403);
    const path = req.url.split('?')[0];
    const name = path === '/' ? 'index.html' : path.slice(1);
    if (!path.startsWith('/') || (!files.includes(name) && name !== 'cards.js' && !asset.test(name))) return fail(404);
    try {
      const file = resolve(root, name);
      if (await realpath(file) !== file) return fail(404);
      const info = await stat(file);
      if (!info.isFile()) return fail(404);
      res.writeHead(200, {'Content-Type':types[extname(file)], 'Content-Length':info.size,
        'Cache-Control':types[extname(file)].startsWith('image/') ? 'private, max-age=3600' : 'no-cache', 'X-Content-Type-Options':'nosniff',
        'Content-Security-Policy':"default-src 'none'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"});
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      res.on('close', () => stream.destroy());
      stream.on('error', () => res.destroy()).pipe(res);
    } catch { fail(404); }
  });
  await new Promise((ok, fail) => server.once('error', fail).listen(port, ip, ok));
  return {url: 'http://' + ip + ':' + server.address().port + '/', close: () => server.close()};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await syncSite();
  const local = await start();
  console.log('Mac  ' + local.url);
  if (process.argv.includes('--lan')) {
    const entries = Object.entries(networkInterfaces()).filter(([name]) => /^en\d+$/.test(name));
    const lan = entries.flatMap(([, addrs]) => addrs).find(a => !a.internal && a.family === 'IPv4'
      && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address));
    if (lan) {
      const phone = await start(lan.address);
      console.log('iPhone Safari  ' + phone.url);
    } else console.log('未找到局域网地址。请连接同一 Wi-Fi 后重开，Mac 仍可体验。');
    spawn('open', [local.url], {stdio:'ignore'}).on('error', () => {});
  }
  console.log('结束预览请在此窗口按 Control+C。');
}
