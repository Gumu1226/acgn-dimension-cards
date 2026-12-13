import { KOMA_SCENES } from './koma-story.js';

// 剧场、五档画册、纪念卡共用。相同画稿只打包一次，未选用的旧稿留在设计资料中。
const album = ['N-0','R-1','SR-2','SSR-1','UR-1'];
export const KOMA_ART = [...new Set([...KOMA_SCENES.map(s => s.art), ...album])];
export const artUrl = id => './assets/mascot/koma/' + id + '.webp';
// 人物档案单独使用跨框立绘，不替换卡面、纪念卡或剧场插画。
export const KOMA_PROFILE = './assets/mascot/koma/profile.png';
// 联网时只取同尺寸传输图，断图可回退原 PNG。单文件版直接复用内嵌原稿。
export const KOMA_PROFILE_WEBP = './assets/mascot/koma/profile.webp';
export const KOMA_ASSETS = [KOMA_PROFILE, KOMA_PROFILE_WEBP, ...KOMA_ART.map(artUrl)].map(url => url.slice(2));
