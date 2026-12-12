import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodePrint, resolvePrint } from '../src/game/print-media.js';
import printOffsets from '../src/data/print-offsets.js';

// The first two card images in this small binary fixture have different byte lengths.
const first = Buffer.alloc(400, 43);
const second = Buffer.alloc(250, 87);
const header = Buffer.alloc(12);
header.writeUInt32LE(2);
header.writeUInt32LE(12 + first.length, 4);
header.writeUInt32LE(12 + first.length + second.length, 8);
const bundle = Buffer.concat([header, first, second]);

if (typeof FileReader === 'undefined') {
  globalThis.FileReader = class {
    async readAsDataURL(blob) {
      this.result = 'data:image/webp;base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
      this.onload();
    }
  };
}
const decoded = url => Buffer.from(url.split(',')[1], 'base64');

test('a known slot uses one request and switching a prefetch does not abort another reader', async t => {
  const file='./assets/print-bundles/23-front.bin';
  printOffsets[file]=[412,662];
  t.after(()=>{delete printOffsets[file];});
  let release,started;
  const gate=new Promise(resolve=>{release=resolve;});
  const once=new Promise(resolve=>{started=resolve;});
  const read=t.mock.method(globalThis,'fetch',async (_url,options)=>{
    assert.equal(options.headers.Range,'bytes=412-661');started();
    await gate;
    assert.equal(options.signal.aborted,false);
    return new Response(second,{status:206,headers:{'Content-Range':'bytes 412-661/662'}});
  });
  const controller=new AbortController();
  const prefetch=resolvePrint(file+'#1',controller.signal),player=resolvePrint(file+'#1');
  await once;controller.abort();
  await assert.rejects(prefetch,{name:'AbortError'});
  release();assert.deepEqual(decoded(await player),second);
  assert.equal(read.mock.callCount(),1);
});

test('only the selected print is fetched, and warming and displaying it share the request', async t => {
  const ranges = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const range = new Headers(options?.headers).get('Range');
    ranges.push(range);
    if (!range) return new Response(bundle);
    const [, a, b] = /^bytes=(\d+)-(\d+)$/.exec(range);
    return new Response(bundle.subarray(+a, +b + 1), { status:206,
      headers:{'Content-Range':`bytes ${a}-${b}/${bundle.length}`} });
  });
  const file = '../release-0123456789ab/assets/print-bundles/12-front.bin';
  const [warm, face] = await Promise.all([resolvePrint(file+'#1'), resolvePrint(file+'#1')]);
  assert.deepEqual(decoded(face), second);
  assert.equal(warm, face);
  await resolvePrint(file+'#1');
  assert.deepEqual(ranges, ['bytes=0-259', 'bytes=412-661']);
  assert.deepEqual(decoded(await resolvePrint(file+'#0')), first);
  assert.equal(ranges.at(-1), 'bytes=12-411');
});

test('a server that returns a whole bundle serves both slots from that one response', async t => {
  const read = t.mock.method(globalThis, 'fetch', async () => new Response(bundle, {status:200}));
  const file = './assets/print-bundles/13-back.bin';
  assert.deepEqual(decoded(await resolvePrint(file+'#0')), first);
  assert.deepEqual(decoded(await resolvePrint(file+'#1')), second);
  assert.equal(read.mock.callCount(), 1);
});

test('a response for the wrong byte range is rejected and the same card can retry', async t => {
  let broken = true;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const range = new Headers(options?.headers).get('Range');
    if (!range) return new Response(bundle);
    const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(range);
    const a = +start && broken ? 0 : +start, b = a + (+end - +start);
    return new Response(bundle.subarray(a, b+1), {status:206,headers:{'Content-Range':`bytes ${a}-${b}/${bundle.length}`}});
  });
  const file = './assets/print-bundles/14-front.bin#0';
  await assert.rejects(resolvePrint(file));
  broken = false;
  assert.deepEqual(decoded(await resolvePrint(file)), first);
});

test('416 后仅回退一次整包，另一个槽位继续复用同包',async t => {
  const read = t.mock.method(globalThis,'fetch',async (_url,options) =>
    options.headers ? new Response(null,{status:416}) : new Response(bundle));
  const file='./assets/print-bundles/24-front.bin';
  printOffsets[file]=[412,662];
  t.after(() => { delete printOffsets[file]; });
  assert.deepEqual(decoded(await resolvePrint(file+'#1')),second);
  assert.deepEqual(decoded(await resolvePrint(file+'#0')),first);
  assert.equal(read.mock.callCount(),2);
});

test('解码卡住时即使已有像素尺寸也不能亮卡，迟到结果不可覆盖失败',async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const slow = Promise.withResolvers();
  const image = {complete:true,naturalWidth:1000,naturalHeight:1400,decode:() => slow.promise};
  const pending = decodePrint(image);
  t.mock.timers.tick(10001);
  slow.resolve();
  await assert.rejects(pending,{name:'TimeoutError'});
  image.decode=async()=>{throw Error('损坏的图像');};
  await assert.rejects(decodePrint(image));
  image.decode=async()=>{};
  image.naturalWidth=250;
  await assert.rejects(decodePrint(image,undefined,true),/尺寸/);
});

test('停止最后一位读者时取消下载，旧响应不能覆盖重试成功的同一卡图',async t => {
  const file='./assets/print-bundles/25-back.bin';
  printOffsets[file]=[412,662];
  t.after(() => { delete printOffsets[file]; });
  const gate=Promise.withResolvers(), started=Promise.withResolvers();
  let requests=0;
  t.mock.method(globalThis,'fetch',async (_url,{signal}) => {
    const old = ++requests===1;
    if (old) {
      started.resolve(signal);
      await gate.promise;
    }
    return new Response(old?Buffer.alloc(250,127):second,{status:206,headers:{'Content-Range':'bytes 412-661/662'}});
  });
  const controller=new AbortController();
  const firstTry=resolvePrint(file+'#1',controller.signal);
  const signal=await started.promise;
  controller.abort();
  await assert.rejects(firstTry,{name:'AbortError'});
  assert(signal.aborted);
  assert.deepEqual(decoded(await resolvePrint(file+'#1')),second);
  gate.resolve();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(decoded(await resolvePrint(file+'#1')),second);
  assert.equal(requests,2);
});

test('慢读到期与主动取消分开处理，错误不会留在内存缓存',async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const file='./assets/print-bundles/26-front.bin';
  printOffsets[file]=[412,662];
  t.after(() => { delete printOffsets[file]; });
  const started=Promise.withResolvers();
  let attempts=0;
  t.mock.method(globalThis,'fetch',(_url,{signal}) => {
    if (++attempts===2) return new Response(second,{status:206,headers:{'Content-Range':'bytes 412-661/662'}});
    return new Promise((resolve,reject) => {
      signal.addEventListener('abort',()=>reject(signal.reason));
      started.resolve();
    });
  });
  const read=resolvePrint(file+'#1');
  await started.promise;
  t.mock.timers.tick(10001);
  await assert.rejects(read,{name:'TimeoutError'});
  assert.deepEqual(decoded(await resolvePrint(file+'#1')),second);
  assert.equal(attempts,2);
});

test('无 decode 的旧浏览器等待 load 事件，已缓存直接可读，错误和取消都不能亮卡',async () => {
  const image=Object.assign(new EventTarget(),{complete:false,naturalWidth:1000,naturalHeight:1400});
  const pending=decodePrint(image,undefined,true);
  image.complete=true;
  image.dispatchEvent(new Event('load'));
  await pending;
  await decodePrint(image,undefined,true);
  image.complete=false;
  const failed=decodePrint(image,undefined,true);
  image.dispatchEvent(new Event('error'));
  await assert.rejects(failed,{name:'EncodingError'});
  const controller=new AbortController();
  const cancelled=decodePrint(image,controller.signal,true);
  controller.abort();
  await assert.rejects(cancelled,{name:'AbortError'});
  image.complete=true;
  image.naturalWidth=240;
  image.naturalHeight=320;
  await decodePrint(image); // Pages 旧图与图库缩图不受高清开包要求影响。
});
