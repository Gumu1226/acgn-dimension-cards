// 网站标准自动检查：逐条给出 通过／不通过 和实测值，规则见 docs/project/网站标准.md。
// 用法：node scripts/check-site-standard.mjs [--json] [--shots <目录>] [--only P1,M3]
// 退出码：所有「必过」项通过为 0，否则为 1。「目标」项不通过只报告，不影响退出码。
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { projectRoot, runtimePath } from './project.mjs';

const args = process.argv.slice(2);
const arg = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const only = arg('--only')?.split(',');
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

// 阈值只由项目方改。Codex／Claude 迭代时改代码，不改这里。
const LIMIT = {
  firstJsKB: 1000, firstFontKB: 400, firstTotalKB: 1600,
  lcpMs: 2500, readyMs: 4000, blockingMs: 600,
  tapPx: 44, minFontPx: 11, fontSizes: 12, cssColors: 80, contrastFails: 0,
  printRatio: 2, canvasRatio: 2, frameP95Ms: 34,
  mascotLines: 3, legacyModules: 0,
};

// 本地静态服务，按线上 CDN 的做法压缩文本文件，这样传输量与弱网计时更接近真实。
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.bin': 'application/octet-stream' };
const cache = new Map();
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const file = runtimePath(projectRoot, url.pathname);
  if (!file) { res.writeHead(404); res.end(); return; }
  const type = types[extname(file)] || 'application/octet-stream';
  if (/^(text|application\/javascript)/.test(type) && /gzip/.test(req.headers['accept-encoding'] || '')) {
    const key = file + statSync(file).mtimeMs;
    if (!cache.has(key)) cache.set(key, gzipSync(readFileSync(file), { level: 6 }));
    const body = cache.get(key);
    res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
    res.end(body); return;
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': statSync(file).size, 'Cache-Control': 'no-cache' });
  createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/?pool=pilot`;

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ executablePath:process.env.CHROME_PATH || undefined, args: ['--enable-unsafe-swiftshader'] });
const phone = devices['iPhone 13'];
const results = [];
const record = (id, level, name, pass, value, limit, note = '') => results.push({ id, level, name, pass, value, limit, note });
const want = id => !only || only.includes(id);

async function newPage(options = {}) {
  const context = await browser.newContext({ ...phone, locale: 'zh-CN', ...options });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push('console: ' + m.text()); });
  return page;
}
const tap = (page, selector) => page.click(selector, { force: true, timeout: 5000 });
const settle = (page, ms = 1200) => page.waitForTimeout(ms);
const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shots, name + '.png') }); };

// 页面内量测：可见文字、字号、对比度、点按区域、横向溢出。
const measureScreen = page => page.evaluate(({ tapPx }) => {
  const visible = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.bottom > 0 && r.top < innerHeight; };
  const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => { const f = v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const background = e => { for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n);
      if (s.backgroundImage !== 'none') return null; const c = rgb(s.backgroundColor); if (c.length === 3 || c[3] > .9) return c.slice(0, 3); }
    return [255, 255, 255]; };
  const texts = [], sizes = new Set(), lowContrast = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    const e = n.parentElement, t = n.textContent.trim();
    if (!t || !e || !visible(e) || e.closest('svg,canvas,[aria-hidden=true]')) continue;
    const s = getComputedStyle(e), px = parseFloat(s.fontSize);
    texts.push({ t: t.slice(0, 24), px }); sizes.add(px);
    const bg = background(e), fg = rgb(s.color);
    if (bg && (fg.length === 3 || fg[3] > .9)) {
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x), ratio = (a + .05) / (b + .05);
      const large = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5)) lowContrast.push(`${t.slice(0, 12)}(${ratio.toFixed(2)})`);
    }
  }
  const smallTaps = [...document.querySelectorAll('button,a[href],[role=button],select,input')].filter(visible).map(e => {
    const r = e.getBoundingClientRect(); return { id: e.id || e.className || e.tagName, w: Math.round(r.width), h: Math.round(r.height) };
  }).filter(x => x.w < tapPx || x.h < tapPx);
  const unnamed = [...document.querySelectorAll('button,a[href]')].filter(visible).filter(e => !(e.textContent.trim() || e.getAttribute('aria-label') || e.title)).map(e => e.id || e.className);
  return { texts, sizes: [...sizes], lowContrast, smallTaps, unnamed,
    overflow: document.documentElement.scrollWidth - innerWidth, han: texts.filter(x => /[一-鿿]/.test(x.t)).length };
}, { tapPx: LIMIT.tapPx });

// ---- 1. 首屏传输、弱网计时、主线程阻塞（中端手机：4 倍 CPU 降速、约 9 Mbps 4G、往返 60ms）----
{
  const page = await newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 60, downloadThroughput: 9e6 / 8, uploadThroughput: 3e6 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const bytes = { js: 0, css: 0, font: 0, other: 0 }, art = { size: 0 }, files = [];
  cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => files.push({ requestId, size: encodedDataLength }));
  const urls = new Map();
  cdp.on('Network.responseReceived', ({ requestId, response }) => urls.set(requestId, response.url));
  await page.addInitScript(() => {
    window.__perf = { lcp: 0, blocking: 0 };
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(l => { for (const e of l.getEntries()) window.__perf.blocking += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
  });
  const start = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => document.body.dataset.screen && document.querySelector('#homeCount')?.textContent.trim(), null, { timeout: 180000 });
  const ready = Date.now() - start;
  await page.waitForLoadState('networkidle', { timeout: 180000 });
  await settle(page, 1500);
  const perf = await page.evaluate(() => window.__perf);
  for (const { requestId, size } of files) {
    const url = urls.get(requestId) || '';
    if (/\/(card-prints|print-bundles)\//.test(url)) { art.size += size; continue; }
    const kind = /\.js(\?|$)/.test(url) ? 'js' : /\.css(\?|$)/.test(url) ? 'css' : /\.woff2?(\?|$)/.test(url) ? 'font' : 'other';
    bytes[kind] += size;
  }
  const kb = n => Math.round(n / 1024);
  const total = Object.values(bytes).reduce((a, b) => a + b, 0);
  const legacy = [...urls.values()].filter(u => /\/data\/(history|names|generation)\.js/.test(u)).map(u => u.split('/').pop());
  if (want('P1')) record('P1', '必过', '首屏 JS 传输量（压缩后）', kb(bytes.js) <= LIMIT.firstJsKB, kb(bytes.js) + ' KB', '≤ ' + LIMIT.firstJsKB + ' KB');
  if (want('P2')) record('P2', '必过', '首屏字体传输量', kb(bytes.font) <= LIMIT.firstFontKB, kb(bytes.font) + ' KB', '≤ ' + LIMIT.firstFontKB + ' KB');
  if (want('P3')) record('P3', '目标', '首屏总传输量（不含卡图）', kb(total) <= LIMIT.firstTotalKB, kb(total) + ' KB', '≤ ' + LIMIT.firstTotalKB + ' KB', `含看板娘视频；另有卡图 ${kb(art.size)} KB 不计（本地是 PNG，线上是 WebP 包）`);
  if (want('P4')) record('P4', '必过', '中端手机 LCP', perf.lcp <= LIMIT.lcpMs, Math.round(perf.lcp) + ' ms', '≤ ' + LIMIT.lcpMs + ' ms');
  if (want('P5')) record('P5', '必过', '中端手机主页可开包', ready <= LIMIT.readyMs, ready + ' ms', '≤ ' + LIMIT.readyMs + ' ms');
  if (want('P6')) record('P6', '目标', '首屏主线程阻塞合计', perf.blocking <= LIMIT.blockingMs, Math.round(perf.blocking) + ' ms', '≤ ' + LIMIT.blockingMs + ' ms');
  if (want('P7')) record('P7', '必过', '首测站不加载旧模板数据', legacy.length <= LIMIT.legacyModules, legacy.join('、') || '无', '无', 'history／names／generation 是「历史人物抽卡」模板的数据');
  await page.context().close();
}

// ---- 2. 主流程：主页 → 开包 → 翻面 → 图鉴 → 市场 → 奖杯；量错误、版式、可读性 ----
const screens = {};
const page = await newPage();
await page.goto(BASE, { waitUntil: 'networkidle' });
await settle(page);
screens.home = await measureScreen(page); await shot(page, 'iphone-主页');
const canvas = await page.evaluate(() => { const c = document.getElementById('pack3d'), r = c.getBoundingClientRect(); return { ratio: c.width / r.width, dpr: devicePixelRatio }; });
// 开包时逐帧取间隔
await page.evaluate(() => { window.__frames = []; let last = performance.now(); const loop = t => { window.__frames.push(t - last); last = t; if (window.__frames.length < 240) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
await tap(page, '#packWrap');
await settle(page, 3500);
const frames = await page.evaluate(() => window.__frames.slice(5).sort((a, b) => a - b));
const p95 = frames[Math.floor(frames.length * .95)] || 0;
screens.front = await measureScreen(page); await shot(page, 'iphone-卡面');
const print = await page.evaluate(() => { const i = [...document.querySelectorAll('#personCard img')].find(i => i.getBoundingClientRect().width > 100);
  return i ? { ratio: i.naturalWidth / i.getBoundingClientRect().width, src: i.src.split('/').slice(-2).join('/') } : null; });
await page.mouse.click(195, 420); await settle(page);
screens.back = await measureScreen(page); await shot(page, 'iphone-卡背');
for (const [button, name] of [['#homeButton', null], ['#binderButton', 'collection'], ['#marketButton', 'market'], ['#trophyButton', 'trophy']]) {
  await page.evaluate(b => document.querySelector(b)?.click(), button); await settle(page);
  if (name) { screens[name] = await measureScreen(page); await shot(page, 'iphone-' + name); }
}
if (want('S1')) record('S1', '必过', '主流程无报错（pageerror／console.error）', page.errors.length === 0, page.errors.length + ' 条', '0 条', page.errors.slice(0, 3).join(' | '));
const all = Object.values(screens);
const sizes = [...new Set(all.flatMap(s => s.sizes))].sort((a, b) => a - b);
const minFont = Math.min(...all.flatMap(s => s.texts.map(t => t.px)));
const smallTaps = [...new Map(all.flatMap(s => s.smallTaps).map(x => [x.id, x])).values()];
const lowContrast = [...new Set(all.flatMap(s => s.lowContrast))];
const unnamed = [...new Set(all.flatMap(s => s.unnamed))];
if (want('M2')) record('M2', '必过', `可点元素 ≥ ${LIMIT.tapPx}×${LIMIT.tapPx}`, smallTaps.length === 0, smallTaps.length + ' 个', '0 个', smallTaps.slice(0, 6).map(x => `${x.id} ${x.w}×${x.h}`).join('、'));
if (want('M3')) record('M3', '必过', '最小字号', minFont >= LIMIT.minFontPx, minFont + ' px', '≥ ' + LIMIT.minFontPx + ' px');
if (want('D1')) record('D1', '目标', '字号种数（六个主画面合计）', sizes.length <= LIMIT.fontSizes, sizes.length + ' 种', '≤ ' + LIMIT.fontSizes + ' 种', sizes.join(' '));
if (want('D3')) record('D3', '必过', '文字对比度（WCAG AA）不达标处', lowContrast.length <= LIMIT.contrastFails, lowContrast.length + ' 处', '0 处', lowContrast.slice(0, 6).join('、'));
if (want('G1')) record('G1', '必过', '按钮和链接都有可读名称', unnamed.length === 0, unnamed.length + ' 个', '0 个', unnamed.slice(0, 5).join('、'));
if (want('E1')) record('E1', '必过', '卡面图像素 ≥ 显示宽度 × 2', !!print && print.ratio >= LIMIT.printRatio, print ? print.ratio.toFixed(2) + ' 倍' : '没找到卡图', '≥ ' + LIMIT.printRatio + ' 倍', print?.src || '');
if (want('E2')) record('E2', '目标', '主页卡包画布清晰度（手机）', canvas.ratio >= Math.min(canvas.dpr, LIMIT.canvasRatio) - .01, canvas.ratio.toFixed(2) + ' 倍', '≥ ' + LIMIT.canvasRatio + ' 倍', '须同时满足 F1');
if (want('F1')) record('F1', '必过', '开包动画 95% 帧间隔', p95 <= LIMIT.frameP95Ms, Math.round(p95) + ' ms', '≤ ' + LIMIT.frameP95Ms + ' ms', '云端无 GPU 时偏慢，以项目方 iPhone 实测为准');
await page.context().close();

// ---- 3. 不同手机宽度不横向溢出 ----
if (want('M1')) {
  const bad = [];
  for (const width of [320, 375, 390, 430]) {
    const p = await newPage({ viewport: { width, height: 760 } });
    await p.goto(BASE, { waitUntil: 'networkidle' }); await settle(p, 600);
    const home = await measureScreen(p);
    await tap(p, '#packWrap'); await settle(p, 3000);
    const card = await measureScreen(p);
    if (home.overflow > 0 || card.overflow > 0) bad.push(`${width}px`);
    await p.context().close();
  }
  record('M1', '必过', '320–430px 宽无横向滚动', bad.length === 0, bad.join('、') || '无', '无');
}

// ---- 4. 减少动态效果 ----
if (want('F2')) {
  const p = await newPage({ reducedMotion: 'reduce' });
  await p.goto(BASE, { waitUntil: 'networkidle' }); await settle(p, 1500);
  const loops = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
    .map(a => a.animationName || a.effect?.target?.id || a.effect?.target?.className).slice(0, 8));
  record('F2', '必过', '系统开启「减少动态效果」时无无限循环动画', loops.length === 0, loops.length + ' 个', '0 个', loops.join('、'));
  await p.context().close();
}

// ---- 5. 静态检查：页面头、色值、看板娘台词、语言 ----
const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');
const css = ['game', 'archive', 'neptunia', 'pilot', 'card-faces'].map(n => readFileSync(join(projectRoot, 'src/styles', n + '.css'), 'utf8')).join('\n');
const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)?.[1] || '';
if (want('M4')) record('M4', '必过', '用了 safe-area 就声明 viewport-fit=cover', !/env\(safe-area/.test(css) || /viewport-fit=cover/.test(viewport), viewport.includes('viewport-fit') ? '已声明' : '未声明', '已声明', '未声明时 iOS 的 env(safe-area-inset-*) 恒为 0');
if (want('G2')) record('G2', '必过', '允许双指缩放', !/user-scalable=no|maximum-scale=1\b/.test(viewport), viewport, '不含 user-scalable=no');
const colors = new Set((css.match(/#[0-9a-fA-F]{3,8}\b/g) || []).map(c => c.toLowerCase()));
if (want('D2')) record('D2', '目标', 'CSS 里直接写的色值种数', colors.size <= LIMIT.cssColors, colors.size + ' 种', '≤ ' + LIMIT.cssColors + ' 种', '其余改用 CSS 变量');
if (want('F3')) {
  const { MASCOT_LINES } = await import(join(projectRoot, 'src/game/mascot.js'));
  // groups 是「动画／漫画／游戏／轻小说」占位符词典，不是台词场合。
  const skip = /^(sfx|name$|hide$|show$|groups$)/;
  const thin = Object.entries(MASCOT_LINES.zh).filter(([k, v]) => !skip.test(k) && (Array.isArray(v) ? v.length : 1) < LIMIT.mascotLines).map(([k]) => k);
  record('F3', '目标', `看板娘每个场合 ≥ ${LIMIT.mascotLines} 句`, thin.length === 0, thin.length + ' 个场合不足', '0 个', thin.join('、'));
}
if (want('H1')) {
  // 项目方 2026-12-10 定：首测开放简体、繁体、英文、日文四种。卡上的人名和作品名按 Bangumi 原名显示时不算漏译。
  const OPEN = ['zh-Hant', 'en', 'ja'];
  // 繁体页面里仍是简体写法的常用字（启发式，够抓整句没转换的情况）
  const SIMPLIFIED = /[张图鉴开卡级场档说这个们对时为会发从后进过还没让给样么问题现经点与币领兑换货杯组设关闭页录览补满读间]/;
  const collect = async lang => {
    const p = await newPage();
    if (lang) await p.addInitScript(l => localStorage.setItem('acgn-first-test-lang', l), lang);
    await p.goto(BASE, { waitUntil: 'networkidle' }); await settle(p);
    const shown = await p.evaluate(() => ({ lang: document.documentElement.lang, button: !!document.getElementById('langButton')?.offsetParent }));
    const texts = [];
    for (const button of [null, '#marketButton', '#trophyButton', '#binderButton']) {
      if (button) { await p.evaluate(b => document.querySelector(b)?.click(), button); await settle(p); }
      texts.push(...(await p.evaluate(() => {
        const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode());) { const e = n.parentElement, t = n.textContent.trim();
          if (t && e?.offsetParent && !e.closest('#personCard,.pc-name,.pc-work,[data-name],[aria-hidden=true]')) out.push(t); }
        return out; })));
    }
    await p.context().close();
    return { ...shown, texts };
  };
  const zh = new Set((await collect(null)).texts.filter(t => /[\u4e00-\u9fff]/.test(t)));
  const bad = [];
  for (const lang of OPEN) {
    const got = await collect(lang);
    if (!got.lang.startsWith(lang.slice(0, 2)) || (lang === 'zh-Hant' && got.lang !== 'zh-Hant')) { bad.push(`${lang}：未生效`); continue; }
    const missed = [...new Set(got.texts.filter(t => zh.has(t) && (lang !== 'zh-Hant' || SIMPLIFIED.test(t))))];
    if (missed.length) bad.push(`${lang} ${missed.length} 处（${missed.slice(0, 4).join('、')}）`);
  }
  record('H1', '必过', '简繁英日四种语言可切换且无漏译', bad.length === 0, bad.join('；') || '0 处', '0 处');
}

await browser.close();
server.close();

if (args.includes('--json')) console.log(JSON.stringify(results, null, 1));
else {
  for (const r of results) console.log(`${r.pass ? '✓' : '✗'} ${r.id} [${r.level}] ${r.name}：${r.value}（标准 ${r.limit}）${r.note && !r.pass ? '  ' + r.note : ''}`);
  const must = results.filter(r => r.level === '必过'), goal = results.filter(r => r.level === '目标');
  console.log(`\n必过 ${must.filter(r => r.pass).length}/${must.length} · 目标 ${goal.filter(r => r.pass).length}/${goal.length}`);
}
process.exitCode = results.some(r => r.level === '必过' && !r.pass) ? 1 : 0;
