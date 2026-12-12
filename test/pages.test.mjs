import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { projectRoot } from '../scripts/project.mjs';
import { cards } from '../src/data/neptunia.js';
import { portraitUrl } from '../src/data/neptunia-art.js';

test('Pages 仅打包海王星站所需文件，稀疏检出时也检查 Git 中的成卡路径', () => {
  const path = name => join(projectRoot, name);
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
  for (const f of ['index.html', 'src/main.js', 'src/game.js', 'assets/fonts/archive-regular.woff',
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
    const runtime = f === 'index.html' || /^(src|assets\/(fonts|neptunia|mascot))\//.test(f);
    assert.equal(includes(f), templates.has(f) || (runtime && !replaced.has(f)), f);
  }
});
