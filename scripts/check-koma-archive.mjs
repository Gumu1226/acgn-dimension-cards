// 仓库根目录运行 node scripts/check-koma-archive.mjs。仅在两个临时回环站点间转移合成档。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium, devices, webkit } from 'playwright';
import { decodeArchive, encodeArchive, PILOT_ARCHIVE_FORMAT } from '../src/game/archive-code.js';
import { createStaticServer } from './serve.mjs';
import { projectRoot } from './project.mjs';

const key = 'acgn-first-test-v1';
const memory = key + '-koma-v1';
const card = 'bgm-7254', pack = 'acgn:1';
const game = {
  draws:17, keys:[card], favorites:[card], shards:741, dupes:16, sound:false, guideSeen:true,
  level:{lv:999, charge:0}, baseLimited:true, packs:{[pack]:6}, currentPack:pack,
  pending:{pack, cards:[card], rest:[]},
};
const partial = {story:2, visited:true, opened:false,
  choices:Object.fromEntries(Array.from({length:18}, (_,i) => [i+1, i%2]))};
const sealed = {...partial, choices:{...partial.choices, 19:1}};
const opened = {...sealed, opened:true};
const pilotCode = data => encodeArchive(data, PILOT_ARCHIVE_FORMAT);
const read = (page, name = key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), name);
const snapshot = page => Promise.all([read(page), read(page,memory)]);
const click = (page, selector) => page.locator(selector).click();
const action = (page, name) => click(page, '[data-archive-action="'+name+'"]');
const close = page => click(page, '#dialogClose');
const index = async page => {
  await click(page, '#komaButton');
  await click(page, '.kj-nav [data-kj=index]');
};
const home = page => page.waitForFunction(k => document.body?.dataset.screen === 'home' &&
  document.querySelector('#pouch')?.disabled === false && JSON.parse(localStorage.getItem(k))?.pending?.cards?.length, key);

async function exportCode(page, expected) {
  await click(page, '#archiveButton');
  await action(page, 'export');
  await page.waitForFunction(() => document.querySelector('#archiveText')?.value.startsWith('ACGN1.'));
  const code = await page.locator('#archiveText').inputValue();
  const {save, format} = await decodeArchive(code);
  assert.equal(format, PILOT_ARCHIVE_FORMAT);
  assert.deepEqual(save.koma, expected, '导出的陪伴记录');
  const summary = await page.locator('#dialogBody').innerText();
  if (expected) {
    assert.ok(summary.includes('已读 '+Object.keys(expected.choices).length+' 幕'));
    assert.ok(summary.includes(expected.opened ? '纪念卡已拆封' : '纪念卡未拆封'));
  } else assert.ok(summary.includes('全幕试读记录不会导出'));
  const file = await page.locator('#archiveDownload').evaluate(async link => (await fetch(link.href)).text());
  assert.equal(file, code, '可下载的存档文件与复制框内容一致');
  await close(page);
  return code;
}

async function paste(page, code) {
  await page.locator('#archiveText').fill(code);
  await click(page, '#archiveRead');
}

// 在目标站第一次导入之前检查取消和三种写入失败。仅对临时页面注入一次写入异常。
async function checkFailures(page, code) {
  const state = () => page.evaluate(k => [k, k+'-backup', k+'-koma-v1'].map(name => localStorage.getItem(name)), key);
  await page.evaluate(k => localStorage.setItem(k+'-backup', JSON.stringify({keys:[], draws:4})), key);
  const original = await state();
  await click(page, '#pilotArchive');
  await action(page, 'paste');
  await paste(page, code);
  await action(page, 'cancel');
  assert.deepEqual(await state(), original);
  await action(page, 'paste');
  await paste(page, code);
  for (const name of [key+'-backup', memory, key]) {
    await page.evaluate(target => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k, value) {
        if (k !== target) return write.call(this, k, value);
        Storage.prototype.setItem = write;
        throw new DOMException('quota', 'QuotaExceededError');
      };
    }, name);
    await click(page, '#archiveConfirm');
    const message = await page.locator('#archiveMessage').innerText();
    assert.match(message, name === memory ? /无法合并本机的可玛记录/ : /无法保存导入/);
    assert.deepEqual(await state(), original, '写入失败未回滚 '+name);
    assert.ok(await page.locator('#archiveConfirm').isEnabled());
  }
  await close(page);
}

async function transfer(page, code, expected, file = false) {
  const [before, history] = await snapshot(page);
  await click(page, before.draws ? '#archiveButton' : '#pilotArchive');
  if (file) {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), action(page,'import')]);
    await picker.setFiles({name:'save.txt', mimeType:'text/plain', buffer:Buffer.from(code)});
  } else {
    await action(page, 'paste');
    await paste(page, code);
  }
  await page.locator('#archiveConfirm').waitFor();
  assert.deepEqual(await snapshot(page), [before,history], '确认前不得写入');
  const {save} = await decodeArchive(code);
  const note = await page.locator('#dialogBody').innerText();
  if (await page.locator('html[data-koma-preview]').count()) assert.ok(note.includes('全幕试读不会导入'));
  else if (save.koma) assert.ok(note.includes('首次选择'));
  else assert.ok(note.includes('没有可玛记录'));
  await Promise.all([page.waitForEvent('domcontentloaded'), click(page, '#archiveConfirm')]);
  await home(page);
  const [after, actual] = await snapshot(page);
  assert.ok(!Object.hasOwn(after, 'koma'), '抽卡主档中不应留下可玛记录的副本');
  for (const field of ['keys','favorites','draws','shards','dupes','packs','currentPack','pending','level']) {
    assert.deepEqual(after[field], save[field], '普通档 '+field);
  }
  assert.deepEqual(actual, expected, '导入后的陪伴记录');
}

async function exercise(ctx, [from, to]) {
  const a = await ctx.newPage(), b = await ctx.newPage();
  await a.addInitScript(({key,memory,game,partial}) => {
    if (localStorage.getItem(key) !== null) return;
    localStorage.setItem(key, JSON.stringify(game));
    localStorage.setItem(memory, JSON.stringify(partial));
  }, {key,memory,game,partial});
  await Promise.all([a.goto(from), b.goto(to)]);
  await Promise.all([home(a), home(b)]);
  assert.equal(await read(b,memory), null);
  assert.equal((await read(b)).draws, 0);

  // 先转一份未读完的档。换站不能绕过等级门槛。
  const first = await exportCode(a, partial);
  await checkFailures(b, first);
  await transfer(b, first, partial);
  await index(b);
  assert.equal(await b.locator('.kj-count span').innerText(), '已读 18 / 19');
  assert.ok(await b.locator('.kj-row[data-id="19"]').isDisabled());
  await close(b);

  // 在源站跨过等级门槛，再由玩家选择末幕回答。目的站手动拆包，源站仍未拆。
  await a.evaluate(k => {
    const save = JSON.parse(localStorage.getItem(k));
    save.level.lv = 1000;
    localStorage.setItem(k, JSON.stringify(save));
  }, key);
  await a.reload();
  await home(a);
  await index(a);
  await click(a, '.kj-row[data-id="19"]');
  await click(a, '[data-choice="1"]');
  await close(a);
  const gift = await exportCode(a, sealed);
  const original = await snapshot(a);
  await transfer(b, gift, sealed);
  await click(b, '#komaButton');
  await click(b, '.kj-bio [data-kj=gift]');
  await click(b, '.kp-sheet[data-state=sealed]');
  await b.locator('.kp-sheet[data-print=gift][data-state=card]').waitFor();
  assert.deepEqual(await read(b,memory), opened);
  assert.deepEqual(await snapshot(a), original, '新站拆封不得修改原站');
  await close(b);

  // 反向导回已拆记录，刷新、重导、重读换答都保留首选和拆封状态。
  const done = await exportCode(b, opened);
  await transfer(a, done, opened, true);
  await a.reload();
  await home(a);
  assert.deepEqual(await read(a,memory), opened);
  await transfer(a, done, opened, true);
  await index(a);
  assert.equal(await a.locator('.kj-count span').innerText(), '已读 19 / 19');
  await click(a, '.kj-row[data-id="19"]');
  await click(a, '[data-choice="0"]');
  await click(a, '.kj-words [data-kj=gift]');
  await a.locator('.kp-sheet[data-print=gift][data-state=card]').waitFor();
  assert.deepEqual(await read(a,memory), opened);
  await close(a);

  const {koma, ...normal} = (await decodeArchive(done)).save;
  const before = await snapshot(a);
  await click(a, '#archiveButton');
  await action(a, 'paste');
  for (const invalid of [
    done.slice(0,-1)+(done.endsWith('0') ? '1' : '0'),
    await encodeArchive(normal), // 有效校验和的 NEP1
    await pilotCode({...normal, koma:{...partial, opened:true}}),
  ]) {
    await paste(a, invalid);
    await a.locator('#archiveRead:enabled').waitFor();
    await a.locator('#archiveMessage').filter({hasText:'无法读取'}).waitFor();
    assert.equal(await a.locator('#archiveConfirm').count(), 0);
    assert.deepEqual(await snapshot(a), before, '错误输入不得修改任一存档');
  }
  await close(a);
  // 旧码仍能更新普通档。较早的新码有冲突时也不回退拆封、已读和本机首选。
  await transfer(a, await pilotCode({...normal, shards:742}), opened);
  const earlier = {...partial, choices:{...partial.choices, 1:1}};
  await transfer(a, await pilotCode({...normal, koma:earlier}), opened);
  await exportCode(a, opened);

  // 全幕试读和普通档在同一域，试读页仍不参与陪伴记录的导入、导出。
  const preview = readFileSync(resolve(projectRoot,'index.html'),'utf8').replace('<html ', '<html data-koma-preview ');
  await b.evaluate(({memory,partial}) => localStorage.setItem(memory,JSON.stringify(partial)), {memory,partial});
  await b.route(to, route => route.fulfill({contentType:'text/html', body:preview}));
  await b.reload();
  await home(b);
  await exportCode(b, undefined);
  await transfer(b, done, partial);
}

const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wk = resolve(projectRoot,'outputs/受控验收/WebKit2405/pw_run.sh');
const engines = [
  [webkit, {executablePath:process.env.WEBKIT_PATH || (existsSync(wk) ? wk : undefined)}],
  [chromium, {executablePath:process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined),
    args:['--disable-background-networking','--no-proxy-server','--enable-unsafe-swiftshader']}],
];
const servers = [createStaticServer(), createStaticServer()];
try {
  const roots = await Promise.all(servers.map(async server => {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:'+server.address().port+'/';
  }));
  for (const [engine, options] of engines) {
    const browser = await engine.launch(options);
    try {
      const ctx = await browser.newContext({...devices['iPhone 13'], deviceScaleFactor:1, locale:'zh-CN', serviceWorkers:'block'});
      ctx.setDefaultTimeout(15000);
      const errors = [];
      ctx.on('page', page => page.on('pageerror', err => errors.push(err.message)));
      await ctx.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!roots.includes(url.origin+'/')) {
          if (['blob:','data:'].includes(url.protocol)) return route.continue();
          errors.push('拦截了非测试站请求');
          return route.abort();
        }
        // 采用独立试玩站的适配器，开发版 ?pool=pilot 仍兼容 NEP1。
        if (url.pathname === '/src/data/edition.js') return route.fulfill({contentType:'text/javascript',
          body:'export const pilotOnly=true, cards=[], works=[], groupNames={}, portraitUrl=()=>"";'});
        return route.continue();
      });
      await exercise(ctx, roots);
      assert.deepEqual(errors, []);
      console.log(engine.name()+' 通过 · 可玛跨站粘贴和文件导入、等级、换答、拆封、重导、旧码、坏码、取消、回滚及试读隔离');
    } finally {
      await browser.close();
    }
  }
} finally {
  for (const server of servers) {
    server.close();
    server.closeAllConnections();
  }
}
