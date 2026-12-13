import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, realpathSync, statSync} from 'node:fs';
import {join, posix, resolve} from 'node:path';
import {projectRoot} from '../project.mjs';
import {checkPilotBuild, checkPrintIndex} from '../check-pilot-release.mjs';

export const root = resolve(projectRoot,'outputs/受控验收');
export const defaultManifest = join(root,'香港公网候选/同版成品清单.json');
export const defaultSource = join(root,'香港私网试玩');
export const firstDigest = 'c47542ef74bddf171ca040451137240ba9ef8393de42dc8f4a80e4aefc80b351';
export const digest = (bytes, kind='sha256') => createHash(kind).update(bytes).digest('hex');
export const indexKey = 'index.html';
export const homeURL = 'https://unbound-sketch-yeg9.here.now/';
export const homeType = 'text/html; charset=utf-8';
export const noCache = 'no-store';
export const immutable = 'public, max-age=31536000, immutable';
export const fallback = Buffer.from('<!doctype html><html lang="zh-CN"><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'+
  '<title>跨作品卡牌 · 测试站</title><main style="font:18px/1.8 system-ui;max-width:32em;margin:12vh auto;padding:1em">'+
  '<h1>测试站暂未开放</h1><p>原试玩站仍可使用。两个站点的浏览器存档各自独立。</p>'+
  '<a rel="noreferrer" href="'+homeURL+'">打开原试玩站</a></main></html>');
const mime = {'.html':homeType,'.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.txt':'text/plain; charset=utf-8','.png':'image/png','.webp':'image/webp','.woff':'font/woff',
  '.mp4':'video/mp4','.bin':'application/octet-stream'};

export function readFile(file) {
  assert.equal(realpathSync(file.local),file.local,'拒绝链接路径 '+file.key);
  const b = readFileSync(file.local);
  assert(b.length===file.size && digest(b)===file.sha256,'本地内容变化 '+file.key);
  return b;
}

// 仅以已核对摘要的清单为准。页面和媒体分开存放，不扫描或上传父目录。
export function loadBundle({manifest=defaultManifest, source=defaultSource, pin=firstDigest}={}) {
  const raw = readFileSync(manifest);
  assert.equal(digest(raw),pin,'清单 SHA-256 不符');
  const {summary:s,objects} = JSON.parse(raw);
  for (const folder of [s.page,s.media]) assert(/^release-[a-f0-9]{12}$/.test(folder));
  assert.equal(Object.keys(objects).length,s.files);
  const files = new Map();
  let total = 0;
  for (const [key,meta] of Object.entries(objects)) {
    const ext = posix.extname(key), media = ['.mp4','.bin'].includes(ext);
    const ok = key===indexKey || /^fonts-[0-9a-f]{16}\/(archive-(bold|regular)\.woff|LICENSE\.txt)$/.test(key) ||
      (ext==='.bin' ? key.startsWith(s.media+'/') && /^release-[a-f0-9]{12}\/assets\/print-bundles\/\d+-(front|back|thumb)\.bin$/.test(key)
        : key.startsWith(s.page+'/') && /^release-[a-f0-9]{12}\/(src|assets)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9._-]+\.(js|css|webp|png|mp4)$/.test(key));
    assert(ok && !key.includes('..') && !key.includes('/.') && mime[ext] && mime[ext]===meta.contentType,'清单路径或类型错误 '+key);
    const local = resolve(source,media?'媒体':'页面',key);
    assert(statSync(local).isFile() && meta.size>0);
    const file = {key,local,size:meta.size,sha256:meta.sha256,type:mime[ext],cache:key===indexKey?noCache:immutable};
    const b = readFile(file);
    file.md5 = digest(b,'md5');
    files.set(key,file);
    total += file.size;
  }
  assert.equal(total,s.bytes);
  const page = checkPilotBuild({siteDir:resolve(source,'页面'),files});
  assert.equal(page,s.page);
  const script = name => readFile(files.get(page+'/src/data/'+name+'.js')).toString();
  const {offsets,slots} = checkPrintIndex(script('pilot-art'),script('print-offsets'));
  let parts=0;
  for (const [ref,ends] of Object.entries(offsets)) {
    const file=files.get(posix.join(page,ref));
    file.ends=ends;
    parts+=ends.length;
  }
  assert.equal(parts,s.parts);
  assert.equal(parts,3*slots.length);
  assert.equal([...files.keys()].filter(k=>k.endsWith('.bin')).length,Object.keys(offsets).length);
  const index=readFile(files.get(indexKey));
  const assets=new Map(files);
  assets.delete(indexKey);
  return {pin,page,assets,index,files,summary:{files:files.size,bytes:total,parts,cards:slots.length}};
}
