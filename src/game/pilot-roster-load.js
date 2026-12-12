// 首页已有完整的抽卡与检索字段。六维单独补齐，只有资料页才请求对应的图源分表。
import { pilotCards, pilotWorks } from '../data/pilot-draw.js';
import { initialCount, workIndex } from '../data/work-index.js';
import { trophyWaves } from '../data/trophy-index.js';
import { installPilotScores } from '../data/pilot-score-store.js';
import { trophyScoreMask } from './pilot-trophies.js';
import { detailReaders, readPart } from './pilot-roster-parts.js';

function readModules(part, retry, signal) {
  if (!retry || !/^https?:/.test(import.meta.url) || typeof Worker === 'undefined') return readPart(part);
  // 浏览器可能缓存了失败的动态 import。重试只在新的模块环境中读取失败的那一份。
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
    worker.postMessage(part);
  });
}

export function installWorkIndex() {
  if (pilotWorks.length !== workIndex.length || pilotWorks.some((work,i) => work.id !== workIndex[i].id)) {
    throw Error('作品检索表与抽卡表不一致');
  }
  pilotWorks.forEach((work, i) => Object.assign(work, workIndex[i]));
}

export function installScores(scores) {
  if (Object.keys(scores).length !== pilotCards.length) throw Error('六维评分数量不一致');
  let i = 0;
  for (const wave of trophyWaves) for (const mask of wave) {
    const id = pilotCards[i++].id;
    if (mask !== trophyScoreMask(scores[id])) throw Error('六维评分和奖杯索引不一致：' + id);
  }
  if (i !== pilotCards.length) throw Error('奖杯索引数量不一致');
  installPilotScores(scores);
  return i;
}

const sizes = [initialCount, trophyWaves[0].length - initialCount, ...trophyWaves.slice(1).map(wave=>wave.length)];
export const detailGroups = sizes.map((size, part) => ({
  start: sizes.slice(0, part).reduce((sum, n) => sum + n, 0), size,
}));
if (detailGroups.length !== detailReaders.length) throw Error('发行批次与资料分表不一致');

export function installDetails(part, cards) {
  const { start, size } = detailGroups[part];
  if (cards.length !== size) throw Error('角色资料分表数量不一致');
  // 全批校验后才能更新对象。搜索、预抽与当前查看的卡都保留原引用。
  for (const [i, full] of cards.entries()) {
    const card = pilotCards[start + i];
    if (full.id !== card.id || full.rarity !== card.rarity || full.works.join() !== card.works.join() ||
        !full.art || full.score == null) throw Error('抽卡表和资料对不上：' + card.id);
  }
  cards.forEach((full, i) => Object.assign(pilotCards[start + i], full));
  return size;
}

export function createRosterLoader(read, install, timeout = 30000) {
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
    promise ??= attempt().then(install).catch(error => {
      promise = undefined;
      retry = true;
      throw error;
    });
    return promise;
  };
}

function loadPart(part, install) {
  return createRosterLoader((retry,signal) => readModules(part,retry,signal), install);
}

export const loadPilotRoster = loadPart('scores', installScores);
const loaders = detailGroups.map((_, part) => loadPart(part, cards => installDetails(part, cards)));

export function loadPilotDetails(card) {
  const index = pilotCards.indexOf(card);
  const part = detailGroups.findIndex(({start,size}) => index >= start && index < start + size);
  if (part < 0) return Promise.reject(Error('未登记的角色卡'));
  return loaders[part]();
}
