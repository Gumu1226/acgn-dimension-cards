// 无参数以一对已发行 PNG 做本地预检。--url 直连正式版，绝不替换线上卡图。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { duplicateShards } from '../src/game/neptunia-catalog.js';
import { createStaticServer } from './serve.mjs';
import { projectRoot } from './project.mjs';
import { pilotCards } from '../src/data/pilot-draw.js';
import { encodeArchive, decodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';

const store = 'acgn-first-test-v1';
const card = pilotCards.find(c => c.id === 'bgm-7254');
const pack = 'acgn:1', next = 'acgnAnime:1';
const pending = key => ({pack:key, cards:[card.id], rest:[]});
// 老版等级，无 lifetimeExp 或新版奖杯记录。下一包也提前锁定，避免随机预加载其他 PNG。
const legacy = {
  keys:[card.id], favorites:[card.id], draws:17, dupes:16, level:{lv:23, charge:3},
  shards:741, baseLimited:true, guideSeen:true, sound:false,
  currentPack:pack, packs:{[pack]:1, [next]:4}, pending:pending(pack), parked:{[next]:pending(next)},
};
const initial = {...legacy, draws:9, shards:456, packs:{}, pending:null, parked:{}};
const releasePattern = /^release-[0-9a-f]{12}$/;

export function browserOptions(args, engine = process.env.PLAYWRIGHT_BROWSER || 'chromium') {
  const { values:{url, 'expect-release':expected} } = parseArgs({args, options:{
    url:{type:'string'}, 'expect-release':{type:'string'},
  }});
  assert(['chromium','webkit'].includes(engine), 'PLAYWRIGHT_BROWSER 仅支持 chromium 或 webkit');
  if (expected !== undefined) assert(url && releasePattern.test(expected), '--expect-release 需要 --url 和 release- 加 12 位小写十六进制');
  if (url === undefined) return {engine};
  const root = new URL(url);
  assert(root.protocol === 'https:' || (root.protocol === 'http:' && ['127.0.0.1','localhost'].includes(root.hostname)), '需要 HTTPS 或回环测试站');
  assert(root.pathname.endsWith('/') && !root.username && !root.password && !root.search && !root.hash, '--url 应为无参数的站点根地址');
  return {engine, url:root.href, expected};
}

export function checkRelease(root, base, entry, expected, inline) {
  const release = new URL(base).pathname.split('/').at(-2);
  assert(releasePattern.test(release) && base === new URL('./' + release + '/',root).href, '入口未指向本站发布目录');
  if (expected) assert.equal(release, expected, '页面目录与预期发布不符');
  if (inline) assert(!entry && inline === release, '内嵌主脚本与页面版本不符');
  else assert.equal(entry, new URL('src/main.js',base).href, '主脚本与页面版本不符');
  return release;
}

export function localServer() {
  const files = new Map();
  for (const side of ['front','back']) {
    const name = 'assets/card-prints/' + card.id + '/' + side + '.png';
    const path = join(projectRoot,name);
    try {
      files.set('/' + name, existsSync(path) ? readFileSync(path) : execFileSync('git',['cat-file','blob',':'+name], {
        cwd:projectRoot, env:{...process.env,GIT_NO_LAZY_FETCH:'1'}, maxBuffer:12*1024*1024, stdio:['ignore','pipe','pipe'],
      }));
    } catch { throw Error('本地缺少预检样卡 ' + name + '，请在稀疏检出中保留其目录'); }
  }
  const source = createStaticServer();
  return createServer((request,response) => {
    const data = files.get(new URL(request.url,'http://localhost').pathname);
    if (!data) return source.emit('request',request,response);
    response.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});
    response.end(data);
  });
}

const progress = ({draws,dupes,shards,keys,favorites,level,packs,currentPack,pending,parked,trophy}) =>
  ({draws,dupes,shards,keys,favorites,level,packs,currentPack,pending,parked,rewards:trophy?.pilot?.rewarded});

export function checkCharge(before, after) {
  assert.equal(after.draws,before.draws+1,'开包计数应只增加一次');
  assert.equal(after.dupes,before.dupes+1,'预抽的重复卡应只入账一次');
  assert.equal(after.shards,before.shards + duplicateShards[1],'R 卡应只折算一次星屑');
  const packs = {...before.packs};
  if (--packs[pack] === 0) delete packs[pack];
  assert.deepEqual(after.packs,packs,'应只消耗指定的一包');
  assert.deepEqual(after.keys,before.keys,'已收录角色变化');
  assert.deepEqual(after.favorites,before.favorites,'收藏变化');
  assert.equal(after.pending,null,'旧预抽未清除');
  assert.deepEqual(after.parked,before.parked,'其他暂存包变化');
}

function monitor(page) {
  const loading = new Set(), failures = new Map(), errors = [];
  const visiblePath = url => new URL(url).pathname;
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', r => {
    if (['document','script','stylesheet','image','fetch'].includes(r.resourceType()) && /^https?:/.test(r.url())) loading.add(r);
  });
  page.on('requestfinished', r => loading.delete(r));
  page.on('requestfailed', r => {
    if (!loading.delete(r)) return;
    const message = r.failure()?.errorText || '中断';
    // 导入存档会导航。浏览器会主动取消旧页尚未完成的后台名单或看板娘请求。
    if (/abort|cancel/i.test(message) && !/print-bundles|card-prints/.test(r.url())) return;
    failures.set(r.url(),message);
  });
  page.on('response', r => {
    if (!loading.has(r.request())) return;
    if (r.status() >= 400) failures.set(r.url(),r.status());
    else if (r.ok() && failures.delete(r.url())) console.warn('请求恢复',visiblePath(r.url()),r.status());
  });
  return {
    errors, failures,
    pending:() => [...loading].filter(r => ['document','script','stylesheet'].includes(r.resourceType())),
    summary:() => [...failures].map(([url,reason]) => reason+' '+visiblePath(url))
      .concat([...loading].map(r => '等待中 '+visiblePath(r.url()))).slice(0,6),
  };
}

async function checkGame(page, root, options, stage, net) {
  const live = Boolean(options.url);
  let release = options.expected;
  const save = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)),store);
  const home = async draws => {
    await page.waitForFunction(n => document.body?.dataset.screen === 'home' &&
      document.querySelector('#homeCount strong')?.textContent === String(n),draws,{timeout:live?90_000:20_000});
    assert.equal(page.url(),root,'意外跳转');
    assert((await page.locator('#gameTagline').innerText()).includes(String(pilotCards.length)), '首页卡池数量异常');
    if (live) {
      const {base,entry,pilot,inline} = await page.evaluate(() => ({
        base:document.baseURI, entry:document.querySelector('script[type=module]')?.src,
        inline:document.querySelector('script[type=module][data-acgn-entry]')?.dataset.acgnEntry,
        pilot:document.documentElement.hasAttribute('data-pilot-edition'),
      }));
      assert(pilot,'需要独立跨作品版入口');
      assert.equal(await page.locator('#homeView #pilotGallery').count(),0,'正式站首页不提供全卡预览');
      release = checkRelease(root,base,entry,release,inline);
      if (new URL(root).hostname === 'acgncards.com') {
        assert.equal(inline,release);
        assert.equal(await page.title(),'ACGN官网');
      }
    }
  };
  stage('首页');
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await page.goto(root,{waitUntil:'commit'});
      assert(response?.ok(),'入口 HTTP ' + response?.status());
      await home(initial.draws);
      break;
    } catch (error) {
      // 仅在首页请求中断或仍未传完时重试一次，禁止用重试掩盖脚本异常或已加载的白屏。
      const slow = error.name === 'TimeoutError' && net.pending().length;
      const interrupted = [...net.failures.values()].some(v => v >= 500 || v === 429 || typeof v === 'string');
      if (!live || attempt || net.errors.length || (!slow && !interrupted)) throw error;
      console.warn('首页网络异常，重试一次',...net.summary());
    }
  }
  const [front,back] = await page.evaluate(async ({id,printRevision,live}) => {
    const { pilotOnly } = await import(new URL('./src/data/edition.js',document.baseURI).href);
    if (pilotOnly !== live) throw Error('运行版本错误，请核对独立试玩版和本地源码');
    const { pilotPrint } = await import(new URL('./src/data/pilot-art.js',document.baseURI).href);
    return ['front','back'].map(side => new URL(pilotPrint(id,side,printRevision),document.baseURI).href.split('#')[0]);
  },{...card,live});
  assert(front !== back && [front,back].every(url => new URL(url).origin === new URL(root).origin),'双面资源路径异常');

  stage('拒绝破损存档');
  const original = progress(await save());
  const code = await encodeArchive(legacy,PILOT_ARCHIVE_FORMAT);
  await page.locator('#archiveButton').click();
  await page.locator('[data-archive-action="paste"]').click();
  const paste = async value => {
    await page.locator('#archiveText').fill(value);
    await page.locator('#archiveRead').click();
  };
  await paste(code.slice(0,-1) + (code.endsWith('0')?'1':'0'));
  await page.locator('#archiveMessage').filter({hasText:'无法读取'}).waitFor();
  assert.equal(await page.locator('#archiveConfirm').count(),0);
  assert.deepEqual(progress(await save()),original,'无效存档覆盖了进度');
  await paste(code);
  await page.locator('#archiveConfirm').waitFor();
  assert.deepEqual(progress(await save()),original,'确认前覆盖了进度');

  // 只在本地阻塞一次卡背并返回 503。线上不用 route，保留浏览器正常的 HTTP 缓存。
  const gate = Promise.withResolvers();
  const statuses = new Map();
  page.on('response', r => { if ([front,back].includes(r.url())) statuses.set(r.url(),r.status()); });
  let held = false;
  if (!live) await page.route(back,async route => {
    held = true;
    await gate.promise;
    await route.fulfill({status:503});
  },{times:1});
  const tap = async () => {
    const box = await page.locator('#pouch').boundingBox();
    assert(box && box.width > 0 && box.height > 0,'首页卡包不可见');
    await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  };
  const outcome = async () => {
    await page.waitForFunction(() => document.body.dataset.screen === 'result' ||
      document.querySelector('#homePrintNote')?.textContent.includes('重试'));
    return page.locator('body').getAttribute('data-screen');
  };
  let before;
  try {
    stage('ACGN1 旧档导入');
    await page.locator('#archiveConfirm').click();
    await home(legacy.draws);
    before = await save();
    for (const key of ['draws','dupes','keys','favorites','packs','currentPack','shards']) {
      assert.deepEqual(before[key],legacy[key],'导入时变化 ' + key);
    }
    assert.deepEqual([before.level.lv,before.level.charge,before.level.lifetimeExp],[23,9,223],'旧版等级迁移异常');
    assert.deepEqual(before.pending.cards,[card.id]);
    assert.deepEqual(before.parked[next].cards,[card.id]);
    stage(live?'点击卡包':'等待卡背时不扣包');
    await tap();
    if (!live) {
      await page.locator('#pouch[aria-busy="true"]').waitFor();
      await page.locator('#homePrintNote').filter({hasText:'正在准备'}).waitFor();
      assert(held,'未拦到该卡背请求');
      assert.deepEqual(progress(await save()),progress(before),'卡背返回前进度变化');
    }
  } finally { gate.resolve(); }
  stage('完整正反面与单次扣包');
  const first = await outcome();
  if (!live) {
    assert.equal(first,'home');
    assert.equal(statuses.get(back),503);
  }
  if (first === 'home') {
    assert.deepEqual(progress(await save()),progress(before),'卡背失败时进度变化');
    console.warn(live?'卡图未载入，点包重试一次':'预设卡背 503，原存档未变，点包重试',...net.summary());
    await tap();
  }
  if (await outcome() !== 'result') {
    assert.deepEqual(progress(await save()),progress(before),'卡图失败却改变存档');
    throw Error('卡图资源加载或解码失败，未扣包');
  }
  for (const url of [front,back]) assert([200,206].includes(statuses.get(url)),'未收到真实卡图响应 ' + url);
  const result = page.locator('#personCard');
  assert.equal(await result.getAttribute('data-name'),card.name,'开包结果与预抽不符');
  const hd = await result.evaluate(el => {
    const pair = [...el.querySelectorAll('.original-face')];
    return pair.length === 2 && pair[0].src !== pair[1].src &&
      pair.every(img => img.complete && img.naturalWidth === 1000 && img.naturalHeight === 1400);
  });
  assert(hd,'未显示两张不同的 1000 × 1400 卡图');
  const frontSource = await result.locator('.pc-front img').evaluateHandle(i => i.currentSrc);
  await result.tap();
  await page.locator('#personCard[data-side="back"]').waitFor();
  const after = await save();
  checkCharge(before,after);

  stage('图鉴正面');
  await page.locator('#againButton').click();
  await home(after.draws);
  await page.locator('#binderButton').click();
  const image = page.locator('.binder-open[data-person="'+card.id+'"] img');
  const retry = page.locator('#binderPrintNote button');
  await image.or(retry).first().waitFor();
  if (live && await retry.isVisible()) {
    console.warn('图鉴卡图重试一次',...net.summary());
    await retry.click();
    await image.or(retry).first().waitFor();
  }
  assert(await image.isVisible(),'图鉴卡图资源未载入');
  assert(await image.evaluate((i,src) => i.currentSrc === src && i.complete && i.naturalWidth === 1000 && i.naturalHeight === 1400,frontSource),
    '图鉴未展示刚才的高清卡面');
  await page.locator('#homeButton').click();
  await home(after.draws);
  stage('导出与刷新持久化');
  await page.waitForFunction(({store,next}) => JSON.parse(localStorage.getItem(store)).pending?.pack === next,{store,next});
  const saved = await save();
  assert.deepEqual(saved.pending.cards,[card.id]);
  for (const key of ['draws','dupes','shards','keys','favorites','packs']) assert.deepEqual(saved[key],after[key],key);
  await page.locator('#archiveButton').click();
  await page.locator('[data-archive-action="export"]').click();
  await page.waitForFunction(() => document.querySelector('#archiveText')?.value.startsWith('ACGN1.'));
  const exported = await decodeArchive(await page.locator('#archiveText').inputValue());
  assert.equal(exported.format,PILOT_ARCHIVE_FORMAT);
  assert.deepEqual(progress(exported.save),progress(saved),'导出进度不一致');
  await page.reload({waitUntil:'commit'});
  await home(saved.draws);
  assert.deepEqual(progress(await save()),progress(saved),'重载后进度不一致');
  console.log('样卡',card.name,'正背 HTTP',statuses.get(front), statuses.get(back),'1000×1400，开包 +1，库存 −1');
  return release;
}

async function run(options) {
  const { chromium, webkit, devices } = await import('playwright');
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const server = options.url ? null : localServer();
  let browser, timer, phase = '浏览器启动', expired = false;
  let net;
  try {
    if (server) await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const root = options.url || 'http://127.0.0.1:' + server.address().port + '/?pool=pilot';
    browser = options.engine === 'webkit' ? await webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
      await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome)?chrome:undefined),
        args:['--enable-unsafe-swiftshader']});
    console.log(options.engine, browser.version(), options.url || '本机单卡预检');
    timer = setTimeout(() => { expired = true; void browser.close().catch(() => {}); },210_000);
    const page = await browser.newPage({...devices['iPhone 13'],locale:'zh-CN',reducedMotion:'reduce',
      storageState:{cookies:[],origins:[{origin:new URL(root).origin,
        localStorage:[{name:store,value:JSON.stringify(initial)}]}]}});
    page.setDefaultTimeout(30_000);
    page.setDefaultNavigationTimeout(60_000);
    net = monitor(page);
    const release = await checkGame(page,root,options,name => { phase = name; console.log('检查',phase); },net);
    if (net.errors.length || net.failures.size) throw Error('浏览器报告异常');
    console.log('验收通过',release || '本机源码');
  } catch (error) {
    const kind = expired ? '总超时' : net?.errors.length ? '页面异常' :
      net?.failures.size || error.message.includes('资源') ? '资源异常' :
      error.name === 'TimeoutError' ? '等待超时' : '验收失败';
    throw Error([kind,phase,error.message,...(net?.errors.slice(0,3) || []),...(net?.summary() || [])].join(' | '));
  } finally {
    clearTimeout(timer);
    await browser?.close();
    server?.close();
    server?.closeAllConnections();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { await run(browserOptions(process.argv.slice(2))); }
  catch (error) {
    console.error(error.message.replace(/(?:ACGN1|NEP1)\.[\w.-]+/g,'[存档码]').slice(0,1400));
    process.exitCode = 1;
  }
}
