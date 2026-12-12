import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { createClipPlayer } from '../src/game/mascot-player.js';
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

// 只替换 WebGL、帧时钟和视频设备。资源分配、调度与低电量回退均执行实际播放器代码。
function fixture(t) {
  const videos = [], effects = [], frames = new Map();
  const gl = new Proxy({getProgramParameter:()=>true, drawArrays:()=>effects.push('draw')},
    {get:(target,key)=>target[key]??(()=>{})});
  let next = 0;
  const browser = {
    requestAnimationFrame(fn) { frames.set(++next,fn); return next; },
    cancelAnimationFrame(id) { frames.delete(id); },
    window:new EventTarget(),
    document:{
      body:{append(){}},
      createElement(name) {
        if (name === 'div') return {style:{},setAttribute(){},append(video){videos.push(video);}};
        assert.equal(name,'video');
        return {
          readyState:2, paused:true, currentTime:0, videoWidth:360, videoHeight:636, plays:0,
          setAttribute(){}, removeAttribute(){}, remove(){}, load(){},
          pause(){ this.paused=true; },
          async play(){
            this.plays++;
            if (this.blocked) throw new DOMException('禁止自动播放','NotAllowedError');
            this.paused=false;
          },
        };
      },
    },
  };
  for (const [key,value] of Object.entries(browser)) {
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
  }
  const player = createClipPlayer({getContext:()=>gl},Object.fromEntries(MASCOT_CLIPS.map(n=>[n,n+'.mp4'])),
    painted=>effects.push(painted));
  async function step() {
    await Promise.resolve();
    const callbacks=[...frames.values()];
    frames.clear();
    for(const fn of callbacks)fn();
  }
  return {player,videos,effects,step,tap:()=>browser.window.dispatchEvent(new Event('pointerdown'))};
}

test('播放器按需取片，首帧绘制后再交给画布，慢动作切换保持原画面',async t=>{
  const {player,videos,step,effects}=fixture(t);
  for(const name of MASCOT_CLIPS)assert(player.has(name));
  assert.equal(player.play('missing'),false);
  assert.equal(videos.length,0);
  player.play('idle',{loop:true});
  assert.deepEqual(videos.map(v=>v.src),['idle.mp4']);
  assert(videos[0].muted&&videos[0].playsInline);
  assert.deepEqual(effects,[]);
  await step();
  assert.deepEqual(effects,['draw',true]);
  player.play('point');
  assert(videos[0].paused);
  videos[1].readyState=1;
  await step();
  assert.deepEqual(effects,['draw',true]);
  videos[1].readyState=2;
  await step();
  assert.deepEqual(effects,['draw',true,'draw',true]);
  player.play('idle');
  assert.equal(videos.length,2);
  player.stop();
  await step();
  assert(videos.every(v=>v.paused));
  assert.equal(player.name,null);
});

test('自动播放被拒时保留静帧，首次触摸补播，隐藏后废弃旧重试',async t=>{
  const {player,videos,step,effects,tap}=fixture(t);
  player.play('idle');
  player.stop();
  videos[0].blocked=true;
  player.play('idle');
  await step();
  assert.deepEqual(effects,[false]);
  videos[0].blocked=false;
  tap();
  await step();
  assert.deepEqual(effects,[false,'draw',true]);
  videos[0].blocked=true;
  player.play('idle');
  await step();
  const count=videos[0].plays;
  player.stop();
  tap();
  await step();
  assert.equal(videos[0].plays,count);
});

test('睡眠动作从暂停位置续播，已切走的结束回调不能打断新动作',async t=>{
  const {player,videos,step}=fixture(t);
  player.play('sleep',{holdAt:2.1});
  videos[0].currentTime=2.2;
  await step();
  assert(videos[0].paused);
  player.resume(()=>player.play('idle'));
  await step();
  assert.equal(player.time,2.2);
  assert.equal(videos[0].paused,false);
  const wake=videos[0].onended;
  player.play('wave');
  wake();
  assert.equal(player.name,'wave');
  assert.equal(videos.length,2);
});
