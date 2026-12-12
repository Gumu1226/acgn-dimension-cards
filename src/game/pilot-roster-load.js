// 全量名单在首页可点之后再下载。抽卡始终用已经到齐的小表。
import { pilotCards, pilotWorks } from '../data/pilot-draw.js';
import { installPilotScores } from '../data/pilot-score-store.js';
import { trophyScoreMask } from './pilot-trophies.js';

function readModules(retry, signal) {
  if (!retry || !/^https?:/.test(import.meta.url) || typeof Worker === 'undefined') {
    return Promise.all([import('../data/pilot.js'), import('../data/pilot-scores.js')]);
  }
  // 同一页面可能缓存了失败的子模块（如 pilot-wave4.js）。重试时用独立模块环境，
  // 不刷新页面，不中断当前开包。离线单文件版仍走上面的 import map。
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pilot-roster-worker.js', import.meta.url), {type:'module'});
    signal.addEventListener('abort', () => worker.terminate(), {once:true});
    const fail = () => {
      worker.terminate();
      reject(Error('重新下载角色资料失败'));
    };
    worker.onmessage = event => {
      if (!event.data) return fail();
      worker.terminate();
      resolve(event.data);
    };
    worker.onerror = event => { event.preventDefault(); fail(); };
    worker.onmessageerror = fail;
  });
}

export function installRoster([roster, scores]) {
  if (roster.pilotCards.length !== pilotCards.length || roster.pilotWorks.length !== pilotWorks.length) {
    throw Error('抽卡表与完整名单数量不一致');
  }
  // 先检查完整个名单，再同步写回，避免末尾一张出错时只更新了半份资料。
  for (const [i, card] of pilotCards.entries()) {
    const full = roster.pilotCards[i];
    if (full.id !== card.id || full.rarity !== card.rarity || full.works.join() !== card.works.join()) {
      throw Error('抽卡表和名单对不上：' + card.id);
    }
    trophyScoreMask(scores.pilotScores[card.id]);
  }
  if (pilotWorks.some((work, i) => work.id !== roster.pilotWorks[i].id)) throw Error('作品表对不上');
  for (const [i, card] of pilotCards.entries()) {
    const full = roster.pilotCards[i];
    Object.assign(card, full);
  }
  pilotWorks.forEach((work, i) => Object.assign(work, roster.pilotWorks[i]));
  installPilotScores(scores.pilotScores);
  return pilotCards.length;
}

export function createRosterLoader(read = readModules, timeout = 180000) {
  let promise, retry = false;
  async function attempt() {
    const controller = new AbortController();
    const offline = () => controller.abort(Error('网络已断开'));
    const timer = setTimeout(() => controller.abort(Error('角色资料下载超时')), timeout);
    const {signal} = controller;
    const cancelled = new Promise((_,reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {once:true});
    });
    if (/^https?:/.test(import.meta.url)) window.addEventListener('offline', offline);
    try {
      // import() 本身不能取消。胜出的请求才可写入，旧请求迟到也不会覆盖新资料。
      return await Promise.race([read(retry, signal), cancelled]);
    } finally {
      clearTimeout(timer);
      if (/^https?:/.test(import.meta.url)) window.removeEventListener('offline', offline);
    }
  }
  return () => {
    promise ??= attempt().then(installRoster).catch(error => {
      promise = undefined;
      retry = true;
      throw error;
    });
    return promise;
  };
}

export const loadPilotRoster = createRosterLoader();
