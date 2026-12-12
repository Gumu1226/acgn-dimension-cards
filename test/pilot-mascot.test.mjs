import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { MASCOT_CLIPS } from '../src/game/mascot.js';

test('正式站构建与可玛播放器共用全部动作，素材齐全', () => {
  const directory = new URL('../assets/mascot/', import.meta.url);
  const files = readdirSync(directory).filter(name => name.endsWith('.mp4'));
  const expected = MASCOT_CLIPS.map(clip => 'tiaoge-lean-' + clip + '.mp4');
  assert.deepEqual(expected.sort(), files.sort());
  for (const name of files) {
    const bytes = readFileSync(new URL(name, directory));
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp', name);
  }
  const build = readFileSync(new URL('../scripts/build-pilot-site.mjs', import.meta.url), 'utf8');
  assert.match(build, /for \(const clip of MASCOT_CLIPS\) include\(`assets\/mascot\/tiaoge-lean-\$\{clip\}\.mp4`\)/);
});
