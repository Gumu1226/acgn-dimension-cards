// SSR／UR 新卡面正面（2026-12-10 定稿框）。只出正面，卡背沿用旧版。
// 用法：node scripts/card-v2/render-front.mjs <工作目录>
//   读 <工作目录>/sample.json（[{id, rarity, name, form, work}]）、<工作目录>/art/<id>.webp、
//   <工作目录>/assets/SSR框.png 与 UR框.png（取自 docs/project/design/卡面改版/），
//   写 <工作目录>/plain/<id>.png（1000×1400，透明外轮廓，未加工艺层）。
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createStaticServer } from '../serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const dir = resolve(process.argv[2] || '');
if (!process.argv[2]) throw Error('用法：node scripts/card-v2/render-front.mjs <工作目录>');
const cards = JSON.parse(await readFile(join(dir, 'sample.json'), 'utf8'));
const data = async p => 'data:image/' + (p.endsWith('.png') ? 'png' : 'webp') + ';base64,' + (await readFile(p)).toString('base64');
const frames = { SSR: await data(join(dir, 'assets/SSR框.png')), UR: await data(join(dir, 'assets/UR框.png')) };
// 整卡轮廓遮罩（框 alpha 填满内洞），防止画面露出框的切角外
const sils = { SSR: await data(join(dir, 'assets/SSR轮廓.png')), UR: await data(join(dir, 'assets/UR轮廓.png')) };

// 窗口坐标按 1000×1400 记，见卡面改版 README。页面按 400×560 排，截图放大 2.5 倍。
const css = `
body{margin:0;background:transparent}
#c{position:relative;width:400px;height:560px;font-family:var(--sans)}
#c .art{position:absolute;object-fit:cover;object-position:center top}
#c .frame{position:absolute;inset:0;width:400px;height:560px}
#c[data-t=SSR] .art{left:13.6px;top:13.2px;width:372px;height:532.8px}
#c[data-t=UR] .art{left:11.6px;top:16.8px;width:375.2px;height:530.8px}
#c .plate{position:absolute;color:#fff3d7}
#c[data-t=SSR] .plate{left:8px;right:8px;bottom:8px;padding:9px 22px 17px;background:linear-gradient(#2e2618f0,#241d12f7);border-top:1px solid #c9a66a}
#c[data-t=UR] .plate{left:24px;right:24px;bottom:30px;padding:8px 14px 9px;border-radius:7px;background:#1b2530b8;border:1px solid #c9d8e8aa;backdrop-filter:blur(2px)}
#c .line{display:flex;align-items:baseline;gap:8px}
#c .name{font:750 30px/1.25 var(--serif);letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:280px}
#c .name.m{font-size:25px}#c .name.l{font-size:20px}
#c .form{margin-left:auto;font:450 11.5px/1.4 var(--sans);color:#eee5d4;white-space:nowrap}
#c[data-t=UR] .form{display:none}
#c .work{display:block;font:450 12px/1.5 var(--sans);color:#e8dfcc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#c .badge{position:absolute;display:inline-flex;align-items:center;gap:5px;font:bold 15px/1 var(--latin)}
#c[data-t=SSR] .badge{right:26px;top:24px;padding:5px 8px;border-radius:5px;color:#ffe0a0;background:#3c301fe6;border:1px solid #d7ba7d}
#c[data-t=UR] .badge{right:14px;top:50%;transform:translateY(-50%);padding:4px 6px;border-radius:4px;color:#2b2f3a;background:linear-gradient(120deg,#bdf0e4,#f0c8f2,#f6e2a0,#b5e3d4)}
#c .badge i{display:inline-block;background:currentColor}
#c[data-t=SSR] .badge i{width:16px;height:12.4px;clip-path:var(--print-wings)}
#c[data-t=UR] .badge i{display:none}
#c[data-t=UR] .plate{padding-right:70px}
`;

const server = createStaticServer();
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 400, height: 560 }, deviceScaleFactor: 2.5 });
  await page.route(origin + '/v2', route => route.fulfill({ contentType: 'text/html', body:
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><link rel="stylesheet" href="/src/styles/card-faces.css"><style>${css}</style><div id="c" class="pilot-card"></div></html>` }));
  await page.goto(origin + '/v2');
  await mkdir(join(dir, 'plain'), { recursive: true });
  let made = 0;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  for (const c of cards) {
    const file = join(dir, 'plain', c.id + '.png');
    if (existsSync(file)) continue;
    const art = await data(join(dir, 'art', c.id + '.webp'));
    const size = c.name.length > 12 ? ' l' : c.name.length >= 8 ? ' m' : '';
    const plate = `<span class="plate"><span class="line"><span class="name${size}">${esc(c.name)}</span><span class="form">${esc(c.form)}</span></span><span class="work">${esc(c.work)}</span>
      ${c.rarity === 'UR' ? '<span class="badge"><i></i>UR</span>' : ''}</span>`;
    // SSR 名牌垫在框下面，让框的切角和底边盖住名牌四角；UR 浮动名牌仍在框上面
    const frameImg = `<img class="frame" src="${frames[c.rarity]}">`;
    const html = `<img class="art" src="${art}">` + (c.rarity === 'SSR' ? plate + frameImg : frameImg + plate)
      + (c.rarity === 'SSR' ? '<span class="badge"><i></i>SSR</span>' : '');
    await page.evaluate(async ({ html, t, sil }) => {
      const n = document.querySelector('#c'); n.dataset.t = t; n.innerHTML = html;
      n.style.webkitMaskImage = n.style.maskImage = `url(${sil})`; n.style.webkitMaskSize = n.style.maskSize = '100% 100%'; n.style.maskMode = 'luminance';
      await Promise.all(Array.from(n.querySelectorAll('img'), i => i.decode())); await document.fonts.ready;
    }, { html, t: c.rarity, sil: sils[c.rarity] });
    await writeFile(file, await page.locator('#c').screenshot({ omitBackground: true }));
    made++;
  }
  console.log(`出正面 ${made} 张，共 ${cards.length} 张`);
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
