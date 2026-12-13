import test from 'node:test';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { projectRoot } from '../scripts/project.mjs';
import { KOMA_SCENES as scenes } from '../src/game/koma-story.js';
import { KOMA_ART, KOMA_PROFILE, KOMA_PROFILE_WEBP, KOMA_ASSETS, artUrl } from '../src/game/koma-art.js';
import { available } from '../src/game/koma-journal.js';
import { levelCost } from '../src/game/level-rules.js';

test('第一卷 19 幕都有两种不同回应，按顺序解锁，重看不要求重新练级', () => {
  const state = { choices: {} };
  assert.equal(scenes.length, 19);
  let xp = 0, level = 1;
  for (const [index, s] of scenes.entries()) {
    assert.equal(s.id, index + 1);
    assert.ok(s.title && s.stage && s.ending && s.lines.length >= 2 && s.lines.length <= 4);
    assert.equal(s.choices.length, 2);
    for (const key of ['text', 'reply']) {
      assert.ok(s.choices.every(c => c[key].trim()));
      assert.notEqual(s.choices[0][key], s.choices[1][key]);
    }
    assert.ok(Number.isInteger(s.level) && (index ? s.level > level : s.level === 1));
    assert.equal(available(s, {choices:{}}, 1200), !index);
    assert.equal(available(s, {choices:{}}, 1, true), true);
    assert.equal(available(s, state, s.level - 1), false);
    assert.equal(available(s, state, s.level), true);
    state.choices[s.id] = index % 2;
    assert.equal(available(s, state, 1), true);
    while (level < s.level) xp += levelCost(level++, true);
  }
  assert.equal(xp, 48248);
});

test('剧场 19 幕各有独立画面，12 张新稿按幕号对应，每张都指定手机取景', () => {
  const replaced = new Set([2,3,4,6,10,12,13,14,16,17,18,19]);
  const seen = new Set();
  for (const {id,art,focusY} of scenes) {
    if (replaced.has(id)) assert.equal(art, 'scene-' + String(id).padStart(2,'0'));
    else assert.ok(!art.startsWith('scene-'));
    assert.ok(Number.isFinite(focusY) && focusY >= 0 && focusY <= 100);
    const data = readFileSync(join(projectRoot, artUrl(art)));
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WEBP');
    assert.equal(data.readUInt32LE(4) + 8, data.length);
    // 忽略 WebP 元数据，防止同一画面只改标记后冒充两幅图。
    let hash;
    for (let pos=12; pos+8 <= data.length;) {
      const size=data.readUInt32LE(pos+4);
      assert.ok(pos+8+size <= data.length);
      if (['VP8 ','VP8L'].includes(data.toString('ascii',pos,pos+4))) {
        hash=createHash('sha256').update(data.subarray(pos+8,pos+8+size)).digest('hex');
      }
      pos+=8+size+(size%2);
    }
    assert.ok(hash && !seen.has(hash), art);
    seen.add(hash);
  }
  assert.equal(seen.size,19);
});

test('打包包含全部剧场和画册用图，同一张只算一次，旧画稿保持逐字节一致', () => {
  const expected = new Set([...scenes.map(s=>s.art),'N-0','R-1','SR-2','SSR-1','UR-1']);
  assert.equal(expected.size,20);
  assert.deepEqual(new Set(KOMA_ART),expected);
  assert.equal(KOMA_ASSETS.length,expected.size+2);
  assert.deepEqual(new Set(KOMA_ASSETS), new Set([KOMA_PROFILE,KOMA_PROFILE_WEBP,...Array.from(expected,artUrl)].map(s=>s.slice(2))));
  const root = join(projectRoot, 'docs/project/design/看板娘/可玛卡图');
  for (const id of KOMA_ART.filter(id => !id.startsWith('scene-'))) {
    const files = readdirSync(root).filter(n => n.startsWith(id+'_') && n.endsWith('.webp') && !n.includes('握拳版'));
    assert.equal(files.length, 1);
    assert.ok(readFileSync(join(root, files[0])).equals(readFileSync(join(projectRoot, artUrl(id)))), id);
  }
});

test('人物档案逐字节沿用指定全身 PNG，开场仍为卡摊横线', () => {
  const source = join(projectRoot, 'docs/project/design/看板娘/跳格/跳格-跨框-全身参考.png');
  assert.ok(readFileSync(source).equals(readFileSync(join(projectRoot,KOMA_PROFILE))));
  assert.equal(scenes[0].art, 'N-0');
});

test('档案传输图保留全身尺寸、透明通道和 PNG 的生成标识，体积小于原图四分之一', () => {
  assert.equal(KOMA_PROFILE_WEBP, './assets/mascot/koma/profile.webp');
  const png = readFileSync(join(projectRoot, KOMA_PROFILE));
  const webp = readFileSync(join(projectRoot, KOMA_PROFILE_WEBP));
  assert.ok(webp.length < png.length / 4);
  assert.equal(webp.toString('ascii', 0, 4), 'RIFF');
  assert.equal(webp.readUInt32LE(4) + 8, webp.length);
  assert.equal(webp.toString('ascii', 8, 16), 'WEBPVP8X');
  assert.equal(webp.readUIntLE(24, 3) + 1, png.readUInt32BE(16));
  assert.equal(webp.readUIntLE(27, 3) + 1, png.readUInt32BE(20));
  assert.equal(webp[20] & 0x14, 0x14); // ALPH + XMP
  const start = png.indexOf('<?xml');
  const end = png.indexOf('<?xpacket end=', start);
  assert.ok(start > 0 && end > start);
  const xmp = png.subarray(start, png.indexOf('?>', end) + 2);
  assert.ok(xmp.includes('TC260:AIGC'));
  assert.ok(webp.includes(xmp));
});
