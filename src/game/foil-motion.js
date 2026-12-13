// 动作权限只在真实手势期间申请。每次换卡重设基准，授权状态由本页共享。
const permissionKey = 'acgn-foil-consent-once';
let permission, pending;
const subscribers = new Set();

function orientationAPI() {
  if (!window.isSecureContext || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return window.DeviceOrientationEvent;
}

function initialPermission(api) {
  if (!api) return 'unavailable';
  if (typeof api.requestPermission !== 'function') return 'granted';
  if (permission === undefined) {
    permission = 'prompt';
    // 本机领包页可在进入游戏前取得授权。只接收一次，并且和存档分开。
    try {
      const result = sessionStorage.getItem(permissionKey);
      if (result === 'granted' || result === 'denied') {
        permission = result;
        sessionStorage.removeItem(permissionKey);
      }
    } catch { /* 禁用存储时仍可用卡面手势 */ }
  }
  return permission;
}

export function requestCardMotion() {
  const api = orientationAPI();
  const state = initialPermission(api);
  if (state !== 'prompt') return Promise.resolve(state);
  if (pending) return pending;
  // 保持在 pointerup 的调用栈里，iOS 需要当前这次用户操作。
  let result;
  try { result = api.requestPermission(); }
  catch { return Promise.resolve('unavailable'); }
  pending = Promise.resolve(result).then(value => {
    permission = value === 'granted' ? 'granted' : 'denied';
    if (permission === 'granted') for (const subscribe of subscribers) subscribe();
    return permission;
  }, () => 'unavailable').finally(() => { pending = null; });
  return pending;
}

export function watchOrientation(callback, signal) {
  if (signal?.aborted) return () => {};
  const subscribe = () => {
    if (signal?.aborted || initialPermission(orientationAPI()) !== 'granted') return;
    window.addEventListener('deviceorientation', callback);
  };
  function unsubscribe() {
    window.removeEventListener('deviceorientation', callback);
    subscribers.delete(subscribe);
    signal?.removeEventListener('abort', unsubscribe);
  }
  subscribers.add(subscribe);
  signal?.addEventListener('abort', unsubscribe, {once:true});
  subscribe();
  return unsubscribe;
}
