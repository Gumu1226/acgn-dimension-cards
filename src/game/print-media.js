import printOffsets from '../data/print-offsets.js';

// Hosted editions can put several WebP prints in one file. Each image keeps its own slot.
const bundles = new Map();
const prints = new Map();
const transfers = new Map();
let pageActive=true;
if(typeof window!=='undefined'){
  window.addEventListener('pagehide',()=>{
    pageActive=false;
    for(const job of transfers.values())job.controller.abort();
    transfers.clear();
  });
  window.addEventListener('pageshow',()=>{pageActive=true;});
}
const loading = new WeakMap();
const aborted = () => new DOMException('卡图加载已取消','AbortError');

// 仅 ?perf=1 时保留最近 100 次分段、缓存和解码记录，不收集网址、卡号或存档。
function trace(stage, started, result, status) {
  if (!globalThis.__acgnPerf) return;
  const records = globalThis.__acgnPrintTrace ??= [];
  records.push({stage,ms:Math.round(performance.now()-started),result,status});
  if (records.length > 100) records.shift();
}
export const isPackedPrint = path => path.startsWith('./assets/print-bundles/') ||
  /^\.\.\/release-[0-9a-f]{12}\/assets\/print-bundles\//.test(path);

function cached(map, key, limit, load) {
  let request = map.get(key);
  if (request) map.delete(key);
  else {
    request = load();
    request.catch(() => { if (map.get(key) === request) map.delete(key); });
  }
  map.set(key, request);
  if (map.size > limit) map.delete(map.keys().next().value);
  return request;
}

async function readRange(file, start, end, signal) {
  const controller = new AbortController();
  const started = performance.now();
  let timedOut = false, status;
  const abort = () => controller.abort();
  if (!pageActive||signal?.aborted) throw new DOMException('Aborted','AbortError');
  signal?.addEventListener('abort',abort,{once:true});
  const timeout = setTimeout(() => { timedOut=true; controller.abort(); }, 10000);
  try {
    let response = await fetch(file, {headers:{Range:`bytes=${start}-${end}`}, signal:controller.signal});
    if (response.status === 416) {
      trace('download',started,'fallback',416);
      response = await fetch(file, {signal:controller.signal});
    }
    status = response.status;
    if (!response.ok) throw Error('卡图读取失败 ' + response.status);
    const bytes = await response.arrayBuffer();
    if (controller.signal.aborted) throw aborted();
    if (response.status === 200) {
      trace('download',started,'whole',status);
      return {bytes,total:bytes.byteLength,whole:true};
    }
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get('Content-Range') || '');
    if (response.status !== 206 || !range || +range[1] !== start ||
        +range[2] !== Math.min(end, +range[3]-1) || bytes.byteLength !== +range[2]-start+1) {
      throw Error('卡图分段不匹配');
    }
    trace('download',started,'range',status);
    return {bytes, total:+range[3], whole:false};
  } catch (error) {
    const reason = timedOut ? new DOMException('卡图下载超时','TimeoutError') : signal?.aborted ? aborted() : error;
    trace('download',started,reason.name,status);
    throw reason;
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort',abort); }
}

async function readIndex(file) {
  const ends=printOffsets[file];
  if (ends) return {offsets:[4*(ends.length+1),...ends],total:ends[ends.length-1],whole:null};
  // Up to 64 slots. Only retain the full buffer when the host ignores Range.
  const {bytes, total, whole} = await readRange(file, 0, 259);
  const view = new DataView(bytes);
  const count = view.getUint32(0, true);
  if (!count || count > 64 || bytes.byteLength < 4*(count+1)) throw Error('卡图索引无效');
  const offsets = [4*(count+1)];
  for (let i=1; i<=count; i++) {
    const end = view.getUint32(4*i, true);
    if (end <= offsets[i-1] || end > total) throw Error('卡图内容不完整');
    offsets.push(end);
  }
  if (offsets[count] !== total) throw Error('卡图索引与文件大小不符');
  return {offsets, total, whole:whole ? bytes : null};
}

let cachePromise, writes=0;
function artCache(){
  if (!globalThis.caches || !globalThis.document) return Promise.resolve(null);
  return cachePromise??=caches.open('acgn-card-art-v1').catch(()=>null);
}
function cacheKey(file,slot){
  const url=new URL(file,document.baseURI);
  url.searchParams.set('card-slot',slot);
  return url.href;
}
async function remember(cache,key,blob){
  try {
    await cache.put(key,new Response(blob));
    if (writes++%12===0){
      const keys=await cache.keys();
      await Promise.all(keys.slice(0,Math.max(0,keys.length-120)).map(item=>cache.delete(item)));
    }
  } catch { /* Storage quotas and private browsing do not block opening a card. */ }
}
function asDataUrl(blob){
  const reader=new FileReader();
  const done=new Promise((resolve,reject)=>{
    reader.onload=()=>resolve(reader.result);
    reader.onerror=reader.onabort=()=>reject(reader.error || Error('卡图读取中断'));
  });
  reader.readAsDataURL(blob);
  return done;
}
async function readPrint(path,signal) {
  const [file, index] = path.split('#');
  const started=performance.now();
  const cache=await artCache(), key=cache&&cacheKey(file,index);
  const saved=cache&&await cache.match(key).catch(()=>null);
  if(!pageActive||signal?.aborted)throw new DOMException('Aborted','AbortError');
  if(saved){
    trace('cache',started,'storage');
    return asDataUrl(await saved.blob());
  }
  const bundle = await cached(bundles, file, 16, () => readIndex(file));
  if(signal.aborted)throw aborted();
  const slot = Number(index), start = bundle.offsets[slot], end = bundle.offsets[slot+1];
  if (!index || start === undefined || end === undefined) throw Error('未知卡图位置');
  let bytes;
  if (!bundle.whole) {
    const part = await readRange(file, start, end-1,signal);
    if(signal.aborted)throw aborted();
    if (part.total !== bundle.total) throw Error('卡图文件大小已变更');
    if (part.whole) bundle.whole = part.bytes;
    else bytes = part.bytes;
  }
  if (bundle.whole) bytes = new Uint8Array(bundle.whole, start, end-start);
  const blob=new Blob([bytes],{type:'image/webp'});
  if(cache)void remember(cache,key,blob);
  return asDataUrl(blob);
}

export async function resolvePrint(path, signal) {
  if(signal?.aborted)throw aborted();
  if(!isPackedPrint(path))return path;
  if(prints.has(path)){
    trace('cache',performance.now(),'memory');
    const src=prints.get(path);
    prints.delete(path);prints.set(path,src);
    return src;
  }
  let job=transfers.get(path);
  if(!job){
    job={controller:new AbortController(),users:0};
    transfers.set(path,job);
    job.promise=readPrint(path,job.controller.signal).then(src=>{
      if(job.controller.signal.aborted)throw aborted();
      prints.set(path,src);
      if(prints.size>48)prints.delete(prints.keys().next().value);
      return src;
    }).finally(()=>{if(transfers.get(path)===job)transfers.delete(path);});
  }
  if(job.users)trace('cache',performance.now(),'shared');
  job.users++;
  return new Promise((resolve,reject)=>{
    let active=true;
    const finish=(callback,value)=>{
      if(!active)return;
      active=false;signal?.removeEventListener('abort',abort);
      job.users--;callback(value);
    };
    const abort=()=>{
      finish(reject,new DOMException('Aborted','AbortError'));
      if(!job.users&&transfers.get(path)===job){transfers.delete(path);job.controller.abort();}
    };
    signal?.addEventListener('abort',abort,{once:true});
    job.promise.then(src=>finish(resolve,src),error=>finish(reject,error));
  });
}

export function forgetPrint(path){
  prints.delete(path);
  if(!isPackedPrint(path))return;
  const [file,slot]=path.split('#');
  bundles.delete(file);
  void artCache().then(cache=>cache?.delete(cacheKey(file,slot))).catch(()=>{});
}

export function printAttribute(path) {
  return (isPackedPrint(path) ? 'data-packed-print' : 'src') + '="' + path.replaceAll('&', '&amp;').replaceAll('"', '&quot;') + '"';
}

function imageReady(image,signal,full) {
  return new Promise((resolve,reject) => {
    const started = performance.now();
    let finished = false;
    const finish = error => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      image.removeEventListener?.('load',loaded);
      image.removeEventListener?.('error',failed);
      trace('decode',started,error?.name ?? 'ready');
      if (error) reject(error); else resolve();
    };
    const cancel = () => finish(aborted());
    const failed = () => finish(new DOMException('卡图未能解码','EncodingError'));
    const loaded = () => {
      if (!image.complete || !image.naturalWidth || !image.naturalHeight) return failed();
      if (full && (image.naturalWidth !== 1000 || image.naturalHeight !== 1400)) {
        return finish(new DOMException('高清卡图尺寸异常','EncodingError'));
      }
      finish();
    };
    // 读到图片头时已有 naturalWidth，不能据此判断完整解码成功。
    const timer = setTimeout(() => finish(new DOMException('卡图解码超时','TimeoutError')),10000);
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort',cancel,{once:true});
    if (typeof image.decode === 'function') {
      try { image.decode().then(loaded,failed); } catch { failed(); }
    } else if (image.complete) {
      loaded();
    } else {
      image.addEventListener('load',loaded,{once:true});
      image.addEventListener('error',failed,{once:true});
    }
  });
}

export function decodePrint(image, signal, full=false) {
  const path = image.dataset?.packedPrint || image.dataset?.deferredPrint;
  if (!path) return imageReady(image,signal,full);
  if (loading.has(image)) return loading.get(image);
  const ready = resolvePrint(path,signal).then(src => {
    if (signal?.aborted) throw aborted();
    image.src = src;
    return imageReady(image,signal,full).catch(error => {
      if (error.name === 'EncodingError') forgetPrint(path);
      // WebKit 会沿用同一节点上一次失败的 src，重试前先清掉失败状态。
      if (error.name !== 'AbortError') image.removeAttribute?.('src');
      throw error;
    });
  });
  loading.set(image, ready);
  ready.catch(() => loading.delete(image));
  return ready;
}

export function observePrints() {
  const selector = 'img[data-packed-print]';
  const load = image => decodePrint(image).catch(() => {});
  const visible = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) { visible.unobserve(target); load(target); }
    }
  }, { rootMargin: '160px' });
  const watch = image => image.loading === 'lazy' && visible ? visible.observe(image) : load(image);
  const observer = new MutationObserver(changes => {
    for (const change of changes) for (const node of change.addedNodes) {
      if (node.nodeType !== 1) continue;
      if (node.matches(selector)) watch(node);
      else node.querySelectorAll(selector).forEach(watch);
    }
    if (visible) for (const change of changes) for (const node of change.removedNodes) {
      if (node.nodeType !== 1 || node.isConnected) continue;
      if (node.matches(selector)) visible.unobserve(node);
      else node.querySelectorAll(selector).forEach(image => visible.unobserve(image));
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  document.querySelectorAll(selector).forEach(watch);
}
