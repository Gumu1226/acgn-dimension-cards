import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolvePrint } from '../src/game/print-media.js';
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
