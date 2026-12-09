// 把跨作品首测发布到 here.now 原试玩网址。Claude、Codex 和 GitHub Actions 共用这一条命令。
//
//   npm run publish:pilot                 默认：沿用线上成卡包，只换页面与脚本（无需本机 PNG）
//   npm run publish:pilot -- --fresh      卡池或评分有变：用本机 PNG 重新打成卡包后发布
//   npm run publish:pilot -- --dry-run    只构建并列出将要上传的文件，不改线上
//   npm run publish:pilot -- --dir <目录>  发布已经构建好的站点目录
//
// 密钥：环境变量 HERENOW_API_KEY，或本机 ~/.herenow/credentials。不要把密钥写进仓库。
// 署名：HERENOW_CLIENT=claude-code | codex | github-actions，会记在 here.now 每个版本上。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { projectRoot } from './project.mjs';

const API = process.env.HERENOW_BASE_URL || 'https://here.now';
const SLUG = process.env.HERENOW_SLUG || 'unbound-sketch-yeg9';
const FILE_LIMIT = 2500;
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const dryRun = flag('--dry-run');
const fresh = flag('--fresh');
const client = (process.env.HERENOW_CLIENT || 'unknown') + '/acgn-publish';

function apiKey() {
  if (process.env.HERENOW_API_KEY) return process.env.HERENOW_API_KEY.trim();
  const file = join(homedir(), '.herenow/credentials');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  throw Error('没有 here.now 密钥：设置 HERENOW_API_KEY，或写入 ~/.herenow/credentials');
}
const key = apiKey();

async function api(method, path, body) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(API + path, {
      method,
      headers: { authorization: 'Bearer ' + key, 'x-herenow-client': client, ...(body && { 'content-type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
    if (response.ok) return response.headers.get('content-type')?.includes('json') ? response.json() : Buffer.from(await response.arrayBuffer());
    const text = await response.text();
    if ((response.status >= 500 || response.status === 429) && attempt < 4) {
      await new Promise(r => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw Error(`${method} ${path} → ${response.status} ${text.slice(0, 500)}`);
  }
}
const readLive = path => api('GET', `/api/v1/publish/${SLUG}/files/${path.split('/').map(encodeURIComponent).join('/')}`);

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.mp4': 'video/mp4', '.woff': 'font/woff', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};
const contentType = path => types[extname(path).toLowerCase()] || 'application/octet-stream';
const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const listFiles = root => readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath ?? entry.path, entry.name).slice(root.length + 1).replaceAll('\\', '/'))
  .filter(path => !path.split('/').some(part => part.startsWith('.')))
  .sort();

// 1. 读线上版本：当前版本号和完整文件清单（含 SHA-256），据此只传有变化的文件。
const site = await api('GET', `/api/v1/publish/${SLUG}`);
const live = new Map(site.manifest.map(file => [file.path, file]));
const liveIndex = readLive('index.html').then(bytes => bytes.toString('utf8'));
const liveRelease = (await liveIndex).match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
console.log(`线上版本 ${site.currentVersionId}，${live.size} 个文件，页面目录 ${liveRelease ?? '未知'}`);

// 2. 找到线上成卡包所在的 release 目录，下载它的卡表模块供构建脚本核对卡池没变。
async function fetchReuseRelease() {
  if (!liveRelease) throw Error('读不到线上 index.html 的 release 目录，请改用 --fresh');
  const art = (await readLive(`${liveRelease}/src/data/pilot-art.js`)).toString('utf8');
  const printRelease = art.match(/'\.\.\/(release-[0-9a-f]{12})\/assets\/print-bundles\/'/)?.[1] ?? liveRelease;
  // 线上的成卡包目录可能只剩 .bin 文件，卡表和索引取自当前页面目录，再按成卡包目录的格式重写索引。
  const root = join(mkdtempSync(join(tmpdir(), 'acgn-reuse-')), printRelease);
  const queue = ['src/data/pilot.js', 'src/data/pilot-scores.js'];
  const seen = new Set();
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const bytes = await readLive(`${liveRelease}/${path}`);
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
    for (const [, spec] of bytes.toString('utf8').matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      queue.push(join(dirname(path), spec).replaceAll('\\', '/'));
    }
  }
  const liveOffsets = JSON.parse((await readLive(`${liveRelease}/src/data/print-offsets.js`)).toString('utf8')
    .replace(/^\s*export default\s*/, '').replace(/;\s*$/, ''));
  const offsets = {};
  for (const [key, ends] of Object.entries(liveOffsets)) {
    const name = key.match(/^(?:\.\.\/release-[0-9a-f]{12}|\.)\/assets\/print-bundles\/([^/]+\.bin)$/)?.[1];
    if (name && (key.startsWith('./') ? liveRelease : key.slice(3, 23)) === printRelease) offsets['./assets/print-bundles/' + name] = ends;
  }
  if (!Object.keys(offsets).length) throw Error('线上页面目录里找不到成卡包索引，请改用 --fresh');
  const { pilotCards: liveCards } = await import(pathToFileURL(join(root, 'src/data/pilot.js')));
  writeFileSync(join(root, 'src/data/print-offsets.js'), 'export default ' + JSON.stringify(offsets) + ';\n');
  writeFileSync(join(root, 'src/data/pilot-art.js'), `const slots = new Map(${JSON.stringify(liveCards.map(card => card.id))}.map((id, i) => [id, i]));
export function pilotPrint(id, side='front') {
  return './assets/print-bundles/' + Math.floor(slots.get(id)/10) + '-' + side + '.bin#' + (slots.get(id)%10);
}
`);
  console.log(`沿用 ${printRelease} 的成卡包`);
  return { root, printRelease };
}

// 3. 构建。
let siteDir = option('--dir');
let carriedRelease = null;
if (!siteDir) {
  const buildArgs = [join(projectRoot, 'scripts/build-pilot-site.mjs')];
  if (fresh) buildArgs.push('--webp');
  else {
    const reuse = await fetchReuseRelease();
    carriedRelease = reuse.printRelease;
    buildArgs.push('--reuse-prints', reuse.root);
  }
  siteDir = execFileSync(process.execPath, buildArgs, { cwd: projectRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim().split('\n').at(-1);
}
if (!existsSync(join(siteDir, 'index.html'))) throw Error('站点目录里没有 index.html：' + siteDir);
const newRelease = readFileSync(join(siteDir, 'index.html'), 'utf8').match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
if (!carriedRelease && newRelease) {
  const art = join(siteDir, newRelease, 'src/data/pilot-art.js');
  carriedRelease = existsSync(art) && readFileSync(art, 'utf8').match(/'\.\.\/(release-[0-9a-f]{12})\//)?.[1];
}

// 4. 组装清单：本次构建的文件 + 必须保留的线上成卡包目录 + 名额允许时保留上一版页面目录（让已打开的页面继续能加载）。
const files = new Map();
for (const path of listFiles(siteDir)) {
  const full = join(siteDir, path);
  files.set(path, { path, size: statSync(full).size, contentType: contentType(path), hash: sha256(full), local: full });
}
const carry = prefix => [...live.values()].filter(file => file.path.startsWith(prefix + '/') && !files.has(file.path));
const carried = carriedRelease ? carry(carriedRelease) : [];
for (const file of carried) files.set(file.path, { ...file, carried: true });
if (carriedRelease && !carried.length && ![...files.keys()].some(path => path.startsWith(carriedRelease + '/assets/print-bundles/'))) {
  throw Error(`线上没有 ${carriedRelease}/assets/print-bundles，不能沿用；请改用 --fresh`);
}
let keptPrevious = 0;
if (liveRelease && liveRelease !== newRelease && liveRelease !== carriedRelease) {
  const previous = carry(liveRelease);
  if (files.size + previous.length <= FILE_LIMIT) {
    for (const file of previous) files.set(file.path, { ...file, carried: true });
    keptPrevious = previous.length;
  }
}
if (files.size > FILE_LIMIT) throw Error(`文件数 ${files.size} 超过 here.now 单站上限 ${FILE_LIMIT}`);
const changed = [...files.values()].filter(file => live.get(file.path)?.hash !== file.hash);
console.log(`新页面目录 ${newRelease}；共 ${files.size} 个文件，沿用成卡包 ${carried.length} 个，保留上一版 ${keptPrevious} 个，需上传约 ${changed.length} 个`);

if (dryRun) {
  for (const file of changed.slice(0, 40)) console.log('  ↑ ' + file.path);
  if (changed.length > 40) console.log(`  … 另有 ${changed.length - 40} 个`);
  console.log('--dry-run：未改动线上。');
  process.exit(0);
}

// 5. 提交新版本（带 baseVersionId，若别人刚发布过会得到 409 而不是互相覆盖），上传，生效。
const manifest = [...files.values()].map(({ path, size, contentType, hash }) => ({ path, size, contentType, hash }));
const staged = await api('PUT', `/api/v1/publish/${SLUG}`, { files: manifest, baseVersionId: site.currentVersionId });
const uploads = staged.upload.uploads;
const lacking = uploads.filter(upload => !files.get(upload.path)?.local);
if (lacking.length) throw Error('服务器要求上传本地没有的文件：' + lacking.slice(0, 5).map(u => u.path).join('，'));
let done = 0;
async function worker() {
  while (uploads.length) {
    const upload = uploads.shift();
    const file = files.get(upload.path);
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(upload.url, {
        method: 'PUT',
        headers: { 'content-type': upload.headers?.['Content-Type'] ?? file.contentType },
        body: readFileSync(file.local),
      });
      if (response.ok) break;
      if (attempt >= 4) throw Error(`上传失败 ${upload.path} → ${response.status}`);
      await new Promise(r => setTimeout(r, 1500 * attempt));
    }
    if (++done % 50 === 0) console.log(`  已上传 ${done}`);
  }
}
const total = uploads.length;
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`上传 ${total} 个，服务器端沿用 ${staged.upload.skipped?.length ?? 0} 个`);
const result = await api('POST', `/api/v1/publish/${SLUG}/finalize`, { versionId: staged.upload.versionId });
for (const warning of result.warnings ?? []) console.warn('here.now 提示：' + JSON.stringify(warning));
const version = result.currentVersionId ?? staged.upload.versionId;
const commit = (() => { try { return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).trim(); } catch { return '未知'; } })();
const line = `here.now 版本 \`${version}\` · 页面目录 \`${newRelease}\` · 基于提交 \`${commit}\` · ${files.size} 个文件 · 发布者 ${client}`;
console.log('已上线 https://' + SLUG + '.here.now/');
console.log('日志用：' + line);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, '### 已发布跨作品首测\n\n' + line + '\n', { flag: 'a' });
