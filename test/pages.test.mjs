import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { projectRoot } from '../scripts/project.mjs';
import { cards } from '../src/data/neptunia.js';
import { portraitUrl } from '../src/data/neptunia-art.js';

const path = name => join(projectRoot, name);
const read = name => readFileSync(path(name), 'utf8');
const pages = ['pages-archive.html', 'pages-pilot.html'];

test('Pages 以归档页取代共享首页，仅打包旧档入口所需的站点资源', () => {
  assert.ok(!existsSync(path('.nojekyll')), '.nojekyll 会让 Pages 跳过 _config.yml，打包整份仓库');
  // 本项目的配置采用逐行列出的纯路径，不使用通配符。
  const config = readFileSync(path('_config.yml'), 'utf8').replace(/^\s*#.*$/gm, '').trim().split(/\r?\n/);
  assert.equal(config.shift(), 'exclude:');
  const excluded = config.filter(Boolean).map(line => {
    assert.match(line, /^  - [\w./\u4e00-\u9fff-]+$/);
    return line.slice(4);
  });
  const includes = f => !excluded.some(x => f === x || f.startsWith(x + '/'));
  assert.ok(!includes('assets/card-prints/example/front.png'));
  assert.ok(!includes('index.html'), '共享首页会绕过归档页直接启动海王星');
  for (const f of [...pages, 'src/main.js', 'src/game.js', 'assets/fonts/archive-regular.woff',
    'assets/fonts/archive-bold.woff', ...cards.map(c => portraitUrl(c.id).replace(/^\.\//, ''))]) {
    assert.ok(includes(f) && existsSync(path(f)), f);
  }
  // Pages 只替换这两个模块。源文件保留给本地、离线包与 here.now。
  const templates = new Map([
    ['pages-pilot-art.js', 'src/data/pilot-art.js'],
    ['pages-gift-picture.js', 'src/game/gift-picture.js'],
  ]);
  for (const [template, source] of templates) {
    assert.ok(includes(template) && !includes(source), source);
    const liquid = readFileSync(path(template), 'utf8');
    assert.ok(liquid.startsWith(`---\npermalink: /${source}\n---\n`));
    assert.ok(liquid.includes(`{% include_relative ${source} %}`));
    // 源码变化时防止 Liquid 静默跳过替换，导致站内开包或分享失效。
    const needle = liquid.match(/replace_first: '([^']+)'/)?.[1];
    const original = readFileSync(path(source), 'utf8');
    assert.ok(needle && original.split(needle).length === 2, source);
    assert.doesNotMatch(original, /\{[%{]/);
  }
  const art = readFileSync(path('pages-pilot-art.js'), 'utf8');
  assert.ok(art.includes("https://raw.githubusercontent.com/{{ site.github.repository_nwo }}/{{ site.github.build_revision | default: 'main' }}/assets/card-prints/"));
  assert.match(readFileSync(path('pages-gift-picture.js'), 'utf8'), /crossOrigin = "anonymous"/);
  if (!existsSync(path('.git'))) return;
  const tracked = execFileSync('git', ['ls-files', '-z'], {
    cwd: projectRoot, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
  });
  const replaced = new Set(templates.values());
  for (const f of tracked.split('\0').filter(f => f && !f.startsWith('.') && !f.startsWith('_'))) {
    const runtime = pages.includes(f) || (!f.endsWith('.html') && /^(src|assets\/(fonts|neptunia|mascot))\//.test(f));
    assert.equal(includes(f), templates.has(f) || (runtime && !replaced.has(f)), f);
  }
});

function pageBody(template, output) {
  const page = read(template);
  const header = `---\npermalink: /${output}\nlayout: none\n---\n`;
  assert.ok(page.startsWith(header), template);
  return page.slice(header.length);
}

test('Pages 归档入口不启动游戏或操作存档，仅旧跨作品书签在同站续接', () => {
  const archive = pageBody('pages-archive.html', 'index.html');
  assert.doesNotMatch(archive, /<script[^>]+src=|<iframe|http-equiv|localStorage|sessionStorage|src\/main\.js/i);
  assert.match(archive, /<h1>海王星测试站已归档<\/h1>/);
  assert.match(archive, /class="primary" href="https:\/\/acgncards\.com\/"/);
  assert.match(archive, /href="https:\/\/unbound-sketch-yeg9\.here\.now\/"/);
  assert.match(archive, /href="\.\/pilot\.html"/);
  assert.match(archive, /不会自动跨站同步/);
  assert.match(archive, /ACGN1/);
  const code = archive.match(/<script>([\s\S]*?)<\/script>/)[1];
  const base = 'https://gumu1226.github.io/acgn-dimension-cards/';
  for (const entry of ['', 'index.html']) {
    for (const [suffix, pilot] of [
      ['', false], ['?pool=neptunia', false], ['?from=pilot#pool=pilot', false],
      ['?pool=pilot', true], ['?from=old&pool=pilot&next=https%3A%2F%2Felsewhere.test#cards', true],
    ]) {
      const location = new URL(entry + suffix, base);
      const redirects = [];
      location.replace = dest => redirects.push(new URL(dest, location).href);
      runInNewContext(code, { location, URLSearchParams });
      assert.deepEqual(redirects, pilot ? [base + 'pilot.html' + suffix] : [], entry + suffix);
    }
  }
});

test('Pages 旧档页首帧即为跨作品版，不带参数也不能切回海王星', () => {
  const template = pageBody('pages-pilot.html', 'pilot.html');
  assert.ok(template.includes('{% include_relative index.html %}'));
  // 按模板顺序应用字面替换。共享首页改版时，任何失效或重复的匹配都应报错。
  let html = read('index.html');
  assert.doesNotMatch(html, /\{[%{]/);
  for (const [, before, after] of template.matchAll(/\| replace_first: '([^']+)', '([^']*)'/g)) {
    assert.equal(html.split(before).length, 2, before);
    html = html.replace(before, after);
  }
  assert.match(html, /<html [^>]*class="tab-layout pilot-edition" data-pilot-edition>/);
  assert.match(html, /<title>跨作品 · 角色收藏卡首测<\/title>/);
  assert.doesNotMatch(html, /海王星|游戏业界|pc-legacy|pc-launch/);
  assert.match(html, /<script type="module" src="\.\/src\/main\.js">/);
  assert.match(html, /id="archiveButton"/);
  assert.match(read('src/data/edition.js'), /export const pilotOnly = false;/);
});
