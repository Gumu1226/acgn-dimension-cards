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
