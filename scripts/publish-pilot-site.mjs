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
import http from 'node:http';
import https from 'node:https';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { pilotCards } from '../src/data/pilot.js';
import { resolvePrintRelease } from './bind-print-release.mjs';
import { checkPilotBuild, checkPilotLive } from './check-pilot-release.mjs';
import { fontFolderIn } from './pilot-fonts.mjs';
import { checkPilotPool, loadPilotPool } from './check-pilot-pool.mjs';
import { assertCurrentMain, verifyPublishedSite, workflowPlan } from './pilot-publish-plan.mjs';
import { projectRoot } from './project.mjs';

const API = process.env.HERENOW_BASE_URL || 'https://here.now';
const SLUG = process.env.HERENOW_SLUG || 'unbound-sketch-yeg9';
const FILE_LIMIT = 2500;
const SHARE_TITLE = '跨作品 角色收藏卡首测';
const shareDescription = () => `${pilotCards.length.toLocaleString('en-US')} 张双面角色收藏卡，涵盖动画、漫画、游戏与轻小说。`;
const { values } = parseArgs({ options: {
  'dry-run': { type: 'boolean', default: false }, fresh: { type: 'boolean', default: false }, dir: { type: 'string' },
} });
const { 'dry-run': dryRun, fresh } = values;
if (values.dir === '') throw Error('--dir 需要有效的站点目录');
const client = (process.env.HERENOW_CLIENT || 'unknown') + '/acgn-publish';

const actions = process.env.GITHUB_ACTIONS === 'true';
const suppliedKey = process.env.HERENOW_API_KEY?.trim();
delete process.env.HERENOW_API_KEY; // git 和构建子进程无需发布密钥。
if (actions) {
  const plan = workflowPlan();
  if (!['reuse', 'fresh'].includes(plan.mode) || (plan.mode === 'fresh' && !fresh) || plan.dryRun !== dryRun) {
    throw Error('当前工作流不允许此发布操作');
  }
}

function apiKey() {
  if (suppliedKey) return suppliedKey;
  if (actions) throw Error('仓库未设置有效的 HERENOW_API_KEY，未发布');
  const file = join(homedir(), '.herenow/credentials');
  const stored = existsSync(file) && readFileSync(file, 'utf8').trim();
  if (stored) return stored;
  throw Error('没有 here.now 密钥：设置 HERENOW_API_KEY，或写入 ~/.herenow/credentials');
}
const key = apiKey();

// 用 node:https 直接发请求：服务器提前回应并断开时（如清单太大），fetch 只报 EPIPE，这里能读到真正的状态码和原因。
function send(method, path, body) {
  const data = body && Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const request = (API.startsWith('https:') ? https : http).request(API + path, {
      method,
      headers: { authorization: 'Bearer ' + key, 'x-herenow-client': client, ...(data && { 'content-type': 'application/json', 'content-length': data.length }) },
    }, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, type: response.headers['content-type'] || '', bytes: Buffer.concat(chunks) }));
      response.on('error', reject);
    });
    let writeError = null;
    request.on('error', error => { writeError = error; setTimeout(() => reject(error), 3000); });
    request.end(data);
  });
}

async function api(method, path, body) {
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await send(method, path, body);
    } catch (error) {
      const size = body ? JSON.stringify(body).length : 0;
      if (attempt < 4) {
        console.log(`${method} ${path} 网络错误 ${error.code || error.message}（请求体 ${size} 字节），第 ${attempt} 次重试`);
        await new Promise(r => setTimeout(r, 3000 * attempt));
        continue;
      }
      throw Error(`${method} ${path} 网络错误 ${error.code || error.message}（请求体 ${size} 字节）`);
    }
    if (response.status >= 200 && response.status < 300) return response.type.includes('json') ? JSON.parse(response.bytes.toString('utf8')) : response.bytes;
    const text = response.bytes.toString('utf8');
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
const readSite = () => api('GET', `/api/v1/publish/${SLUG}`);
const site = await readSite();
if (!site.currentVersionId) throw Error('无法获取线上基准版本，已中止发布');
const live = new Map(site.manifest.map(file => [file.path, { ...file, size: Number(file.size) }]));
const liveIndex = readLive('index.html').then(bytes => bytes.toString('utf8'));
const liveRelease = (await liveIndex).match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
console.log(`线上版本 ${site.currentVersionId}，${live.size} 个文件，页面目录 ${liveRelease ?? '未知'}`);

// 2. 下载线上页面目录的卡表、评分和成卡索引，供构建脚本核对卡池没变并原样沿用索引。
async function fetchLiveIndex(root) {
  if (!liveRelease) throw Error('读不到线上 index.html 的 release 目录，请改用 --fresh');
  const queue = ['src/data/pilot.js', 'src/data/pilot-scores.js', 'src/data/pilot-art.js', 'src/data/print-offsets.js'];
  const seen = new Set();
  while (queue.length) {
    const path = queue.shift();
    if (!/^src\/data\/[a-zA-Z0-9._-]+\.js$/.test(path)) throw Error('异常的卡表引用 ' + path);
    if (seen.has(path)) continue;
    seen.add(path);
    const bytes = await readLive(`${liveRelease}/${path}`);
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
    if (path === 'src/data/pilot-art.js' || path === 'src/data/print-offsets.js') continue;
    const source = readFileSync(join(projectRoot,path),'utf8');
    for (const [, spec] of source.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      queue.push(join(dirname(path), spec).replaceAll('\\', '/'));
    }
  }
}

// 3. 构建。增量发页时先定位线上仍有 print-bundles 的 release，再改写索引路径。
let siteDir = values.dir && resolve(values.dir);
if (!siteDir) {
  const buildArgs = [join(projectRoot, 'scripts/build-pilot-site.mjs')];
  const liveRoot = fresh ? null : mkdtempSync(join(tmpdir(), 'acgn-live-'));
  let build;
  try {
    if (fresh) buildArgs.push('--webp');
    else {
      await fetchLiveIndex(liveRoot);
      const artText = readFileSync(join(liveRoot, 'src/data/pilot-art.js'), 'utf8');
      const printRelease = resolvePrintRelease({ livePaths: [...live.keys()], liveRelease, artText });
      console.log(`沿用成卡包目录 ${printRelease}`);
      buildArgs.push('--live-prints', liveRoot, '--print-release', printRelease);
    }
    build = spawnSync(process.execPath, buildArgs, { cwd: projectRoot, encoding: 'utf8' });
  } finally {
    if (liveRoot) rmSync(liveRoot, { recursive: true, force: true });
  }
  if (build.error) throw build.error;
  if (build.stderr) process.stderr.write(build.stderr);
  if (build.status !== 0) {
    // 只有构建脚本明确报卡池差异时才通知工作流改走 fresh。其他失败不得绕过。
    if (!fresh && /^Error: 卡池或评分有变，请用 --webp 重新构建成卡包$/m.test(build.stderr)) process.exit(78);
    throw Error('构建跨作品首测失败');
  }
  siteDir = build.stdout.trimEnd().split('\n').at(-1);
  if (!siteDir || !siteDir.startsWith(join(projectRoot, 'outputs/站点发布/跨作品首测-'))) throw Error('构建脚本未返回有效的站点目录');
}
if (!existsSync(join(siteDir, 'index.html'))) throw Error('站点目录里没有 index.html：' + siteDir);
const newRelease = readFileSync(join(siteDir, 'index.html'), 'utf8').match(/<base href="\.\/(release-[0-9a-f]{12})\/">/)?.[1];
// 成卡包所在的 release 目录：新版 print-offsets.js 里以 ../release-xxx/ 开头的条目。
const offsetsFile = newRelease && join(siteDir, newRelease, 'src/data/print-offsets.js');
const offsetsText = offsetsFile && existsSync(offsetsFile) ? readFileSync(offsetsFile, 'utf8') : '';
const artText = newRelease && existsSync(join(siteDir, newRelease, 'src/data/pilot-art.js'))
  ? readFileSync(join(siteDir, newRelease, 'src/data/pilot-art.js'), 'utf8') : '';
const bundleReleases = [...new Set([...offsetsText.matchAll(/"\.\.\/(release-[0-9a-f]{12})\//g)].map(m => m[1]))];
if (!fresh && offsetsText.includes('"./assets/print-bundles/')) {
  throw Error('增量发布后成卡索引仍是 ./assets/print-bundles/，会在新页面目录 404；请检查 --print-release 绑定');
}
if (!fresh && !bundleReleases.length) {
  throw Error('增量发布后成卡索引没有 ../release-xxx/assets/print-bundles/，无法沿用线上成卡包');
}

// 4. 组装清单：本次构建的文件 + 必须保留的线上成卡包目录 + 名额允许时保留上一版页面目录（让已打开的页面继续能加载）。
const files = new Map();
for (const path of listFiles(siteDir)) {
  const full = join(siteDir, path);
  files.set(path, { path, size: statSync(full).size, contentType: contentType(path), hash: sha256(full), local: full });
}
const carry = prefix => [...live.values()].filter(file => file.path.startsWith(prefix + '/') && !files.has(file.path));
const carried = [];
for (const release of bundleReleases) {
  const bundles = carry(release).filter(file => file.path.startsWith(release + '/assets/print-bundles/'));
  if (!bundles.length) throw Error(`线上没有 ${release}/assets/print-bundles，不能沿用；请改用 --fresh`);
  carried.push(...bundles);
}
for (const file of carried) files.set(file.path, { ...file, carried: true });
const referenced = new Set([...offsetsText.matchAll(/"\.\.\/(release-[0-9a-f]{12}\/assets\/print-bundles\/[^"#]+)"/g)].map(m => m[1]));
const absent = [...referenced].filter(path => !files.has(path));
if (absent.length) throw Error(`成卡索引引用的文件线上没有：${absent.slice(0, 5).join('，')}`);
for (const release of bundleReleases) {
  if (!artText.includes('../' + release + '/assets/print-bundles/')) {
    throw Error(`pilot-art.js 未指向成卡包目录 ${release}`);
  }
}
let keptPrevious = 0;
if (liveRelease && liveRelease !== newRelease && !bundleReleases.includes(liveRelease)) {
  const previous = carry(liveRelease);
  // 老页面可能尚未请求字体。只随上一版保留其字体，未变的地址已在本次清单里。
  const previousFonts = fontFolderIn(await liveIndex);
  if (previousFonts) previous.push(...carry(previousFonts));
  if (files.size + previous.length <= FILE_LIMIT) {
    for (const file of previous) files.set(file.path, { ...file, carried: true });
    keptPrevious = previous.length;
  }
}
if (files.size > FILE_LIMIT) throw Error(`文件数 ${files.size} 超过 here.now 单站上限 ${FILE_LIMIT}`);
checkPilotBuild({ siteDir, files });
if (!actions) console.log(checkPilotPool(await loadPilotPool()));
const changed = [...files.values()].filter(file => live.get(file.path)?.hash !== file.hash);
console.log(`新页面目录 ${newRelease}；共 ${files.size} 个文件，沿用成卡包 ${carried.length} 个（${bundleReleases.join('、') || '无'}），保留上一版 ${keptPrevious} 个，需上传约 ${changed.length} 个`);

if (dryRun) {
  if (liveRelease && newRelease && liveRelease !== newRelease) {
    // 和线上页面目录逐个比对，便于发现线上有、仓库里没有的改动。
    const mine = new Map([...files.values()].filter(f => f.path.startsWith(newRelease + '/')).map(f => [f.path.slice(newRelease.length + 1), f.hash]));
    const theirs = new Map([...live.values()].filter(f => f.path.startsWith(liveRelease + '/')).map(f => [f.path.slice(liveRelease.length + 1), f.hash]));
    const differs = [...new Set([...mine.keys(), ...theirs.keys()])].filter(path => mine.get(path) !== theirs.get(path)).sort();
    console.log(`与线上页面目录 ${liveRelease} 相比有 ${differs.length} 个文件不同：`);
    for (const path of differs) console.log(`  ${!theirs.has(path) ? '新增' : !mine.has(path) ? '线上独有' : '内容不同'} ${path}`);
  }
  for (const file of changed.slice(0, 40)) console.log('  ↑ ' + file.path);
  if (changed.length > 40) console.log(`  … 另有 ${changed.length - 40} 个`);
  console.log('--dry-run：未改动线上。');
  process.exit(0);
}

// 5. 提交新版本（带 baseVersionId，若别人刚发布过会得到 409 而不是互相覆盖），上传，生效。
const manifest = [...files.values()].map(({ path, size, contentType, hash }) => ({ path, size, contentType, hash }));
if (actions) assertCurrentMain(process.env.GITHUB_SHA);
const staged = await api('PUT', `/api/v1/publish/${SLUG}`, { files: manifest, baseVersionId: site.currentVersionId });
const version = staged.upload.versionId;
if (typeof version !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(version)) throw Error('here.now 未返回有效的待发布版本号');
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
if (actions) assertCurrentMain(process.env.GITHUB_SHA);
if ((await readSite()).currentVersionId !== site.currentVersionId) throw Error('上传期间线上版本发生变化，中止切换');
const result = await api('POST', `/api/v1/publish/${SLUG}/finalize`, { versionId: version });
if (result.currentVersionId && result.currentVersionId !== version) throw Error('here.now 返回的生效版本与待发布版本不一致');
await verifyPublishedSite(readSite, site.currentVersionId, version, manifest);
for (const warning of result.warnings ?? []) console.warn('here.now 提示：' + JSON.stringify(warning));
// 分享预览文案存在 here.now 的 viewer 元数据里，平台注入 og:description；与卡池张数一并同步。
const description = shareDescription();
await api('PATCH', `/api/v1/publish/${SLUG}/metadata`, {
  displayName: SHARE_TITLE,
  displayDescription: description,
  viewer: { title: SHARE_TITLE, description },
});
console.log(`已同步分享预览：${description}`);
const url = `https://${SLUG}.here.now/`;
// Actions 在后续独立步骤执行无密钥的公网与浏览器验收，并将页面目录锁定到本次发布。
if (actions) appendFileSync(process.env.GITHUB_OUTPUT, `release=${newRelease}\nversion=${version}\n`);
else await checkPilotLive({ url, expectRelease: newRelease });
const commit = (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: projectRoot, encoding: 'utf8' }).trim(); } catch { return '未知'; } })();
const line = `here.now 版本 \`${version}\` · 页面目录 \`${newRelease}\` · 基于提交 \`${commit}\` · ${files.size} 个文件 · 发布者 ${client}`;
console.log('已上线 ' + url);
console.log('日志用：' + line);
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, '### 已发布跨作品首测\n\n' + line + `\n\n分享预览：${description}\n`, { flag: 'a' });
