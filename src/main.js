import { gameReady } from './game.js';
import { initDialogGestures, initTouchGestures } from './game/dialog-gestures.js';

initTouchGestures();
initDialogGestures();
gameReady.then(() => {
  window.dispatchEvent(new Event('acgn:ready'));
}, error => {
  window.dispatchEvent(new Event('acgn:startup-error'));
  console.error('游戏启动失败', error);
});

// 让浏览器收到入口时就能并行请求 game.js 必用的模块，按发布版传输大小大致排序。
// 保留上面的原始导入顺序，同一地址只求值一次。两张预载表和按需加载的模块不列在这里。
import './data/print-offsets.js';
import './game/mascot.js';
import './game/wish-catalog.js';
import './data/pilot-art.js';
import './data/pilot-pack-editions.js';
import './game/pilot-ui.js';
import './data/pilot-series.js';
import './game/audio.js';
import './game/pilot-cover.js';
import './game/pilot-trophies.js';
import './game/print-media.js';
import './game/koma-memory.js';
import './data/trophy-index.js';
import './game/mascot-player.js';
import './game/pilot-market.js';
import './game/card-faces.js';
import './data/pilot-wave3-editions.js';
import './game/pilot-roster-load.js';
import './game/gift-picture.js';
import './game/pilot-packs.js';
import './game/album-prints.js';
import './game/pack-rules.js';
import './game/level-rules.js';
import './game/card-gifts.js';
import './game/neptunia-catalog.js';
import './game/opening-prints.js';
import './game/archive-code.js';
import './game/chest-rewards.js';
import './game/save-storage.js';
import './i18n/dom.js';
import './game/card-utils.js';
import './i18n/loader.js';
import './game/pilot-roster-parts.js';
import './data/pilot-score-store.js';
import './data/edition.js';
import './game/constants.js';
