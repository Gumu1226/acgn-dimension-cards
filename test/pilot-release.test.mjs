import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pilotCards } from '../src/data/pilot.js';
import { printModule } from '../scripts/bind-print-release.mjs';
import {
  checkBundle, checkPilotIndex, checkPrintIndex, checkPrintPaths, checkRange,
} from '../scripts/check-pilot-release.mjs';

test('缺少单侧原稿时即使稀疏检出也能定位卡号', () => {
  const paths = ['assets/card-prints/demo/front.png','assets/card-prints/demo/back.png'];
  checkPrintPaths(paths,['demo']);
  assert.throws(() => checkPrintPaths(paths.slice(0,1),['demo']), /demo\/back.png/);
});

test('验收拒绝旧发布目录或过期的分享卡数', () => {
  const version = 'release-123456789abc';
  const count = pilotCards.length;
  const copy = count.toLocaleString('en-US') + ' 张双面角色收藏卡，涵盖动画、漫画、游戏与轻小说。';
  const page = '<html data-pilot-edition><head><base href="./' + version + '/">' +
    '<meta property="og:description" content="' + copy + '"><meta name="twitter:description" content="' + copy +
    '"></head><body>共 ' + count + ' 张 ·<script src="./src/main.js"></script></body></html>';
  assert.equal(checkPilotIndex(page,version),version);
  assert.throws(() => checkPilotIndex(page,'release-bbbbbbbbbbbb'), /页面目录/);
  assert.throws(() => checkPilotIndex(page.replace(copy,'12 张'),version), /og:description/);
});

test('新打包及跨版本沿用均核对卡位顺序、三面分组、末包数量和所有偏移', async () => {
  const ids = Array.from({length:11},(_,i)=>'demo-'+i);
  for (const root of ['./assets/print-bundles/','../release-abcdef012345/assets/print-bundles/']) {
    const art = printModule(ids, root);
    // 仅执行测试现场生成的本地文本。独立验证生成器确实按十张一包分配三个图面。
    const module = await import('data:text/javascript,' + encodeURIComponent(art));
    for (const [i,id] of ids.entries()) {
      const ref = side => root + Math.floor(i/10) + '-' + side + '.bin#' + (i%10);
      assert.equal(module.pilotPrint(id),ref('front'));
      assert.equal(module.pilotPrint(id,'back'),ref('back'));
      assert.equal(module.pilotThumbnailPath(id),ref('thumb'));
    }
    const index = {};
    for (const side of ['front','back','thumb']) {
      index[root+'0-'+side+'.bin'] = Array.from({length:10},(_,i)=>100 + i*100);
      index[root+'1-'+side+'.bin'] = [80];
    }
    const check = (cards=ids) => checkPrintIndex(art,'export default '+JSON.stringify(index)+';\n',cards);
    assert.equal(check().root,root);
    for (const invalid of [art.replace('[id, i]','[id, 0]'), art.replace('+ side +',"+ 'back' +"), art.replace("'thumb'","'front'")]) {
      assert.throws(() => checkPrintIndex(invalid,JSON.stringify(index),ids), /寻址/);
    }
    assert.throws(() => check([...ids].reverse()), /顺序/);
    index[root+'0-front.bin'][2] = 200;
    assert.throws(check,/偏移/);
    index[root+'0-front.bin'][2] = 300;
    delete index[root+'1-back.bin'];
    assert.throws(check,/1-back/);
  }
});

test('沿用包必须有清单和正确长度，新包还要核对包头与 WebP 数据', t => {
  const path = 'release-123456789abc/assets/print-bundles/1-front.bin';
  const dir = mkdtempSync(join(tmpdir(),'acgn-bundle-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const local = join(dir,'sample.bin');
  const bytes = Buffer.alloc(28);
  bytes.writeUInt32LE(1,0);
  bytes.writeUInt32LE(bytes.length,4);
  bytes.write('RIFF',8);
  bytes.writeUInt32LE(12,12);
  bytes.write('WEBP',16);
  writeFileSync(local,bytes);
  const file = {local,size:bytes.length};
  const check = () => checkBundle(path,[bytes.length],file);
  check();
  checkBundle(path,[28],{carried:true,size:28,hash:'a'.repeat(64)});
  for (const hash of [undefined, '', 'bad']) {
    assert.throws(()=>checkBundle(path,[28],{carried:true,size:28,hash}),/SHA-256/);
  }
  assert.throws(()=>checkBundle(path,[28],undefined),/缺包/);
  assert.throws(()=>checkBundle(path,[28],{carried:true,size:27}),/长度/);
  bytes.writeUInt32LE(26,4);
  writeFileSync(local,bytes);
  assert.throws(check,/包头/);
  bytes.writeUInt32LE(28,4);
  bytes.write('HTML',16);
  writeFileSync(local,bytes);
  assert.throws(check,/WebP/);
});

test('公网分段响应拒绝整包回退、错误区间及截断内容', () => {
  const check = (status,range,length) => checkRange({status,headers:new Headers({'Content-Range':range})},
    Buffer.alloc(length),10,19,64,'demo.bin');
  check(206,'bytes 10-19/64',10);
  assert.throws(()=>check(200,'bytes 10-19/64',10),/HTTP/);
  assert.throws(()=>check(206,'bytes 11-20/64',10),/HTTP/);
  assert.throws(()=>check(206,'bytes 10-19/64',9),/HTTP/);
});
