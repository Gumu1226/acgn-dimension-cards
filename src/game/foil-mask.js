// 单文件离线包在构建时替换这个模块，使用内嵌的 13 张共用遮罩。
export function foilMask(tier, name) {
  return new URL('../foil/' + tier + '/' + name + '.png', import.meta.url).href;
}
