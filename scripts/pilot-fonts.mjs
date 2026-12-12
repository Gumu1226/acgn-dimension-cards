import { createHash } from 'node:crypto';

// 单独按两款字体和许可的内容命名。换脚本、换卡包或换样式均不改变原字体的地址。
export const fontPaths = ['archive-regular.woff','archive-bold.woff','LICENSE.txt'].map(n => 'assets/fonts/' + n);

export function fontFolder(read) {
  const hash = createHash('sha256');
  for (const path of fontPaths) hash.update(path).update('\0').update(read(path)).update('\0');
  return 'fonts-' + hash.digest('hex').slice(0, 16);
}

export function fontFolderIn(html) {
  return html.match(/ data-fonts="(fonts-[a-f0-9]{16})"/)?.[1];
}

export function bindFonts(css, folder) {
  const text = css.toString().replaceAll('../../assets/fonts/', '../../../' + folder + '/');
  for (const path of fontPaths.filter(path => path.endsWith('.woff'))) {
    if (!text.includes("url('../../../" + folder + '/' + path.split('/').pop() + "')")) throw Error('找不到字体引用 ' + path);
  }
  return Buffer.from(text);
}
