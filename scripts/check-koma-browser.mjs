// 启动脚本 scripts/preview-pilot.mjs --release release-xxxxxxxxxxxx --koma，再传入终端显示的回环地址。
import assert from 'node:assert/strict';
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, webkit, devices } from 'playwright';
import { komaEcho } from '../src/game/koma-memory.js';
import { artUrl } from '../src/game/koma-art.js';
import { KOMA_SCENES as scenes } from '../src/game/koma-story.js';

const readURL = new URL(process.argv[2]);
assert.equal(readURL.hostname, '127.0.0.1');
assert.equal(readURL.pathname, '/read');
const base = new URL('/', readURL).href;
const engine = process.env.PLAYWRIGHT_BROWSER || 'chromium';
const output = process.env.KOMA_SHOTS;
if (output) mkdirSync(output, {recursive:true});
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = engine === 'webkit' ? await webkit.launch({executablePath:process.env.WEBKIT_PATH}) :
  await chromium.launch({executablePath:process.env.CHROME_PATH || (existsSync(chrome) ? chrome : undefined), args:['--enable-unsafe-swiftshader']});
const store='acgn-first-test-v1';
const errors=[];
const ctx=await browser.newContext({...devices['iPhone 13'], deviceScaleFactor:1});
const page=await ctx.newPage();
page.setDefaultTimeout(7500);
const requests=[];
page.on('request', req=>requests.push(req.url()));
page.on('pageerror', err=>errors.push(err.message));
const hit = sel=>page.locator(sel).click();
const tap = action=>hit('.kj-nav [data-kj="'+action+'"]:visible');
const wait = sel=>page.locator(sel).first().waitFor({state:'visible'});
const shot = async name=>{
  if (!output) return;
  await page.waitForTimeout(150);
  await page.screenshot({path:join(output,engine+'-'+name+'.png')});
};
const save = () => page.evaluate(k=>localStorage.getItem(k),store);
const history = () => page.evaluate(k=>localStorage.getItem(k+'-koma-v1'),store);
const picture = async () => page.locator('.kj-art img').evaluate(img=>img.decode());
const open = async () => {await hit('#komaButton'); await wait('.kj-cover'); await picture();};
// 透明 PNG 中的发梢、鞋底、墨框四个边界都要在档案图窗内。
async function checkPortrait() {
  const bounds = await page.locator('.kj-cover img').evaluate(img=>{
    const {width:w, left:x, height:h, top:y} = img.getBoundingClientRect();
    const box = img.closest('.kj-cover').getBoundingClientRect();
    return {
      source:img.getAttribute('src'), size:[img.naturalWidth,img.naturalHeight],
      inFrame:x+.08*w>=box.left && x+.92*w<=box.right && y+.15*h>=box.top && y+.80*h<=box.bottom,
    };
  });
  assert.match(bounds.source,/profile\.png$/);
  assert.deepEqual(bounds.size,[1248,1872]);
  assert.ok(bounds.inFrame);
}
const close = async () => {await hit('#dialogClose'); await page.locator('#dialog').waitFor({state:'hidden'});};
const fits = async () => {
  const bad=await page.evaluate(()=>[...document.querySelectorAll('#dialogBody,.kj-page,.kp-book,.koma-journal')].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
  assert.deepEqual(bad,[]);
};
try {
  await page.goto(base);
  await wait('#homeCount:not(:empty)');
  assert(!requests.some(u=>/koma-(journal|story|cards|art)|mascot\/koma\//.test(u)));
  await shot('home');
  const before=await save();
  await open();
  assert(!requests.some(u=>/\/mascot\/koma\/.+\.webp$/.test(u)));
  await checkPortrait();
  await shot('profile');
  await tap('index');
  assert.equal(await page.locator('.kj-row:enabled').count(),1);
  await hit('.kj-row[data-id="1"]');
  await picture();
  assert.match(await page.locator('.kj-panel img').getAttribute('src'),/N-0\.webp$/);
  await shot('scene1');
  await hit('.kj-expand');
  await wait('.kj-full');
  assert.equal(await page.locator('.kj-full img').evaluate(e=>getComputedStyle(e).objectFit),'contain');
  await hit('.kj-expand');
  await hit('[data-choice="0"]');
  await wait('.kj-end');
  await hit('.kj-replay');
  await hit('[data-choice="1"]');
  await wait('.kj-end');
  await tap('cards');
  assert(await page.locator('.kp-gift').isDisabled());
  await close();
  const persisted=await history();
  assert.equal(JSON.parse(persisted).choices[1],0);
  assert.equal(await save(),before);
  await page.reload();
  await open();
  await tap('index');
  assert.equal(await page.locator('.kj-row[data-id="1"] small').innerText(),'重读');
  await close();
  await page.goto(readURL.href);
  await open();
  await tap('index');
  assert.equal(await page.locator('.kj-row:enabled').count(),19);
  await shot('index');
  // 首次打开前就拦截，避免 WebKit 直接重用刚解码过的图。
  await page.setViewportSize({width:320,height:568});
  const drawing = '**/assets/mascot/koma/scene-10.webp';
  await page.route(drawing, r=>r.abort());
  const failedDrawing = page.waitForEvent('requestfailed', r => r.url().endsWith('/scene-10.webp'));
  await hit('.kj-row[data-id="10"]');
  await failedDrawing;
  await wait('.kj-panel [data-kj="retry"]');
  await page.unroute(drawing);
  await hit('.kj-panel [data-kj="retry"]');
  await picture();
  await fits();
  await shot('small-scene');
  await page.setViewportSize({width:844,height:390});
  await fits();
  await shot('landscape-scene');
  await hit('.kj-expand');
  await fits();
  await hit('.kj-expand');
  await page.setViewportSize({width:390,height:664});
  await tap('index');
  await hit('.kj-contents .kj-primary[data-kj="scene"]');
  for (const scene of scenes) {
    assert.equal(await page.locator('.kj-read h3').innerText(),scene.title);
    await picture();
    await fits();
    const src = await page.locator('.kj-panel img').getAttribute('src');
    assert.equal(src,artUrl(scene.art));
    assert.ok(await page.locator('.kj-panel').evaluate((panel, scene) => {
      const pic = panel.querySelector('img');
      const bounds = pic.getBoundingClientRect();
      return (!scene.art.startsWith('scene-') || (pic.naturalWidth === 1728 && pic.naturalHeight === 2304)) &&
        panel.querySelector(':scope > span').getBoundingClientRect().top >= bounds.bottom - 1 &&
        bounds.height >= bounds.width * (scene.tall ? .82 : .68);
    }, scene), '取景或图注有误：'+scene.id);
    await shot('scene'+scene.id);
    if (scene.id === 19) assert.equal(await page.locator('.kj-speech p').first().innerText(),scene.earlyGreeting);
    await hit('.kj-expand');
    assert.equal(await page.locator('.kj-full img').evaluate(i=>getComputedStyle(i).objectFit),'contain');
    await hit('.kj-expand');
    for (const i of [0,1]) {
      await hit('[data-choice="'+i+'"]');
      assert.equal(await page.locator('.kj-speech p').innerText(),scene.choices[i].reply);
      assert.equal(await page.locator('.kj-end').innerText(),scene.ending);
      if (!i) await hit('.kj-replay');
    }
    await hit('.kj-words .kj-primary');
  }
  await wait('.kp-sheet[data-state=sealed]');
  await shot('packet');
  await hit('.kp-sheet');
  await wait('.kp-sheet[data-state=card]');
  await shot('page2');
  await hit('.kp-sheet');
  await wait('.kp-reverse');
  await page.waitForTimeout(550);
  await shot('signature');
  await hit('.kp-gift');
  await wait('.kp-sheet[data-state=card]');
  for(const tier of ['N','R','SR','SSR','UR']) {
    await hit('.kp-index [data-tier="'+tier+'"]');
    await wait('.kp-sheet[data-state=card]');
    await fits();
    await shot('tier-'+tier);
    await hit('.kp-sheet');
    await wait('.kp-reverse');
  }
  await close();
  assert.equal(await history(),persisted);
  await open();
  await tap('cards');
  await hit('.kp-gift');
  await wait('.kp-sheet[data-print=gift][data-state=card]');
  await close();
  await page.setViewportSize({width:320,height:568});
  const cover = '**/assets/mascot/koma/profile.png';
  await page.route(cover, route=>route.abort());
  await hit('#komaButton');
  await wait('.kj-cover [data-kj="retry"]');
  await page.unroute(cover);
  await hit('.kj-cover [data-kj="retry"]');
  await wait('.kj-cover img');
  await picture();
  await fits();
  await checkPortrait();
  await shot('small');
  await page.setViewportSize({width:844,height:390});
  await checkPortrait();
  await shot('horizontal');
  await page.setViewportSize({width:320,height:568});
  await tap('index');
  await tap('cards');
  await wait('.kp-sheet[data-state=card]');
  await fits();
  await shot('small-card');
  await page.setViewportSize({width:844,height:390});
  await fits();
  await close();
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto(base);
  // 仅在临时测试来源创建一个老玩家存档，检查高等级解锁和原看板娘点按。
  await page.evaluate(key=>localStorage.setItem(key, JSON.stringify({level:{lv:1010,charge:0},draws:5,keys:['bgm-7254'],sound:false,baseLimited:true,packs:{'acgn:1':3},guideSeen:true})),store);
  await page.reload();
  await wait('.mascot-figure');
  await shot('veteran');
  const high=await save();
  await open();
  await tap('index');
  assert.equal(await page.locator('.kj-row:enabled').count(),2);
  await hit('.kj-row[data-id="2"]');
  await hit('[data-choice="1"]');
  await close();
  assert.equal(await save(),high);
  // 欢迎语显示期间点她会先收起原话，等她说完再验证新台词。
  await page.locator('.mascot-bubble').waitFor({state:'hidden'});
  await hit('.mascot-figure');
  await wait('.mascot-bubble:not([hidden])');
  const echo = komaEcho(JSON.parse(await history()));
  assert.ok(echo);
  assert.equal(await page.locator('.mascot-bubble span').innerText(), echo);
  await shot('echo');
  await page.goto(readURL.href);
  await open();
  // 暂断一个画格。封包要保留到画稿全部恢复，且关闭对话框后不能误拆。
  await tap('index');
  await hit('.kj-row[data-id="19"]');
  await hit('[data-choice="1"]');
  await hit('.kj-words .kj-primary');
  const rain = '**/assets/mascot/koma/N-3.webp';
  await page.route(rain, route=>route.abort());
  await hit('.kp-sheet');
  await wait('.kp-sheet[data-state=error]');
  assert.equal(await page.locator('.kp-envelope').count(),1);
  await page.unroute(rain);
  await hit('.kp-sheet');
  await wait('.kp-sheet[data-state=card]');
  assert.equal(await history().then(v=>Object.keys(JSON.parse(v).choices).length),2);
  // 在普通档验证第 19 幕等级边界、主动拆包以及刷新后的重温。
  await close();
  await page.goto(base);
  await page.evaluate(key=>{
    const state=JSON.parse(localStorage.getItem(key));
    state.level={lv:999,charge:0};
    localStorage.setItem(key,JSON.stringify(state));
    const choices=Object.fromEntries(Array.from({length:18},(_,i)=>[i+1,0]));
    localStorage.setItem(key+'-koma-v1',JSON.stringify({story:2,visited:true,choices,opened:false}));
  },store);
  await page.reload();
  await open();
  await tap('index');
  assert(await page.locator('.kj-row[data-id="19"]').isDisabled());
  await close();
  await page.evaluate(key=>{
    const state=JSON.parse(localStorage.getItem(key));
    state.level.lv=1000;
    localStorage.setItem(key,JSON.stringify(state));
  },store);
  await page.reload();
  await open();
  const atFinale=await save();
  await tap('index');
  await hit('.kj-row[data-id="19"]');
  assert.equal(await page.locator('.kj-speech p').first().innerText(),scenes.at(-1).lines[0]);
  await hit('[data-choice="0"]');
  await close();
  await open();
  await hit('.kj-bio [data-kj="gift"]');
  await wait('.kp-sheet[data-state=sealed]');
  assert.equal(JSON.parse(await history()).opened,false);
  await hit('.kp-sheet');
  await wait('.kp-sheet[data-state=card]');
  assert.equal(JSON.parse(await history()).opened,true);
  assert.equal(await save(),atFinale);
  await page.reload();
  await open();
  await tap('cards');
  await hit('.kp-gift');
  await wait('.kp-sheet[data-print=gift][data-state=card]');
  assert.deepEqual(errors,[]);
  console.log(engine+' 通过 · 首页按需加载、普通档与试读隔离、19 幕 38 回应、5 卡翻面、拆包及重播、小屏横屏、旧档续读、看板娘轻点');
} finally {
  await browser.close();
}
