// 把成卡路径绑到线上仍保留 print-bundles 的 release 目录。
// fresh 同目录用 ./assets/print-bundles/；增量发页必须改成 ../release-xxx/assets/print-bundles/，
// 否则新页面目录下会 404，发布脚本也认不出该沿用哪套成卡包。

const RELEASE = /^release-[0-9a-f]{12}$/;
const BUNDLE_PREFIX = /(?:\.\.\/release-[0-9a-f]{12}\/|\.\/)assets\/print-bundles\//g;

export function bindPrintReleasePaths(text, printRelease) {
  if (!RELEASE.test(printRelease)) throw Error('无效成卡包目录 ' + printRelease);
  return text.replace(BUNDLE_PREFIX, '../' + printRelease + '/assets/print-bundles/');
}

export function printReleasesInManifest(paths) {
  const found = new Set();
  for (const path of paths) {
    const match = /^(release-[0-9a-f]{12})\/assets\/print-bundles\//.exec(path);
    if (match) found.add(match[1]);
  }
  return [...found].sort();
}

export function resolvePrintRelease({ livePaths, liveRelease, artText }) {
  const onLive = printReleasesInManifest(livePaths);
  const fromArt = [...new Set([...artText.matchAll(/\.\.\/(release-[0-9a-f]{12})\/assets\/print-bundles\//g)].map(match => match[1]))];
  if (fromArt.length === 1 && onLive.includes(fromArt[0])) return fromArt[0];
  if (liveRelease && onLive.includes(liveRelease)) return liveRelease;
  if (onLive.length === 1) return onLive[0];
  if (!onLive.length) throw Error('线上没有 print-bundles，请改用 --fresh');
  throw Error(`线上成卡包分在多个目录（${onLive.join('、')}），且 pilot-art 未指向唯一目录；请改用 --fresh 或修好索引`);
}

// 新包压至 765 个文件，为上一版的 1,224 个包留足名额。旧包的寻址文本保持逐字兼容。
export const FRESH_BUNDLE_SIZE = 16;
export const bundleSizes = [10, FRESH_BUNDLE_SIZE];
export function printModule(ids, bundleRoot, bundleSize = 10) {
  if (!bundleSizes.includes(bundleSize)) throw Error('不支持的成卡包容量 ' + bundleSize);
  return `const slots = new Map(${JSON.stringify(ids)}.map((id, i) => [id, i]));
export function pilotPrint(id, side='front') {
  const slot = slots.get(id);
  if (slot === undefined) throw Error('未知成卡 ' + id);
  return '${bundleRoot}' + Math.floor(slot/${bundleSize}) + '-' + side + '.bin#' + (slot%${bundleSize});
}
export function pilotThumbnailPath(id) { return pilotPrint(id, 'thumb'); }
`;
}
