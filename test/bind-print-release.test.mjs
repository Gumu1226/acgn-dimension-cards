import assert from 'node:assert/strict';
import { bindPrintReleasePaths, printReleasesInManifest, resolvePrintRelease } from '../scripts/bind-print-release.mjs';

const printRelease = 'release-2a75e8592f15';
const pageRelease = 'release-d2ede32e7f42';

{
  const art = `return './assets/print-bundles/' + Math.floor(slot/10) + '-' + side + '.bin#' + (slot%10);`;
  const bound = bindPrintReleasePaths(art, printRelease);
  assert.match(bound, new RegExp(`\\.\\./${printRelease}/assets/print-bundles/`));
  assert.doesNotMatch(bound, /\.\/assets\/print-bundles\//);
}

{
  const offsets = JSON.stringify({
    './assets/print-bundles/0-front.bin': [1, 2],
    './assets/print-bundles/0-thumb.bin': [3, 4],
  });
  const bound = bindPrintReleasePaths(offsets, printRelease);
  assert.equal(bound.includes(`"../${printRelease}/assets/print-bundles/0-front.bin"`), true);
  assert.equal(bound.includes('"./assets/print-bundles/'), false);
}

{
  const already = `return '../${printRelease}/assets/print-bundles/' + name;`;
  assert.equal(bindPrintReleasePaths(already, printRelease), already);
}

{
  const paths = [
    `${pageRelease}/src/data/pilot-art.js`,
    `${printRelease}/assets/print-bundles/0-front.bin`,
    `${printRelease}/assets/print-bundles/0-thumb.bin`,
  ];
  assert.deepEqual(printReleasesInManifest(paths), [printRelease]);
  // 当前页用 ./assets，成卡包在上一 release → 应绑到有包的那一版
  assert.equal(resolvePrintRelease({
    livePaths: paths,
    liveRelease: pageRelease,
    artText: "return './assets/print-bundles/' + side;",
  }), printRelease);
  // art 已写 ../release-xxx 时沿用
  assert.equal(resolvePrintRelease({
    livePaths: paths,
    liveRelease: pageRelease,
    artText: `return '../${printRelease}/assets/print-bundles/' + side;`,
  }), printRelease);
}

{
  const collocated = [
    `${printRelease}/src/main.js`,
    `${printRelease}/assets/print-bundles/0-front.bin`,
  ];
  assert.equal(resolvePrintRelease({
    livePaths: collocated,
    liveRelease: printRelease,
    artText: "return './assets/print-bundles/' + side;",
  }), printRelease);
}

console.log('bind-print-release ok');
