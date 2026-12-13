import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

// 只跟随项目里的静态 import 和 re-export，跳过 import(...)。
function dependencies(path) {
  const pattern = /^[ \t]*(?:import\s+(?:[\w$*,{}\s]+\s+from\s+)?|export\s+(?:\*|\{[^}]*\})\s+from\s+)(['"])([^'"\n]+)\1/gm;
  return Array.from(read(path).matchAll(pattern), ([, , spec]) => {
    assert.match(spec, /^\.{1,2}\/[^?#]+\.js$/, path + ' 应使用离线版可映射的相对地址');
    return posix.join(posix.dirname(path), spec);
  });
}

test('入口并行发现游戏静态依赖，不重复两张预载表，不绕过版本适配器或提前加载动态模块', () => {
  const graph = new Set(['src/game.js']);
  for (const path of graph) {
    // 独立站在构建时替换此模块，只有原型和离线版会通过它继续引入海王星数据。
    if (path === 'src/data/edition.js') continue;
    for (const dep of dependencies(path)) graph.add(dep);
  }
  const main = dependencies('src/main.js');
  assert.deepEqual(main.slice(0, 2), ['src/game.js', 'src/game/dialog-gestures.js']);
  assert.doesNotMatch(read('src/main.js'), /\bimport\s*\(/);
  const preloads = Array.from(read('index.html').matchAll(/<link rel="modulepreload" href="\.\/([^"]+)"/g), m => m[1]);
  assert.deepEqual(preloads, ['src/data/pilot-draw.js', 'src/data/work-index.js']);
  const startup = [...main, ...preloads];
  assert.equal(new Set(startup).size, startup.length, '入口有重复依赖');
  assert.deepEqual(new Set(startup), graph, '入口须覆盖且仅覆盖游戏原有的静态依赖');
  for (const path of startup) {
    assert.doesNotMatch(path, /\/(?:pilot|pilot-scores|pilot-wave\d+|legacy-population|koma-journal|pilot-foil|pilot-perf)\.js$/);
  }
});
