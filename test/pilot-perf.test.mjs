import test from 'node:test';
import assert from 'node:assert/strict';
import { frameP95, cacheHint, startPilotPerf } from '../src/game/pilot-perf.js';

function trial(pending=[], supported=true) {
  const events = {}, frames = new Map();
  let badge, next=0, time=0, lcp;
  const on = (kind,fn) => { events[kind]=fn; };
  const host = {
    addEventListener:on, matchMedia:()=>({matches:false}),
    document:{
      baseURI:'https://example.invalid/release-123456789abc/?perf=1&secret=hidden',
      addEventListener:on, getElementById:()=>badge,
      createElement:()=>({dataset:{},style:{},setAttribute(){}}),
      body:{append(node){badge=node;}},
    },
    performance:{now:()=>time, getEntriesByType:type=>type==='navigation'?[{type:'reload'}]:[]},
    requestAnimationFrame(fn){ frames.set(++next,fn); return next; },
    cancelAnimationFrame(id){ frames.delete(id); },
    PerformanceObserver:class {
      static supportedEntryTypes=supported?['largest-contentful-paint']:[];
      constructor(fn){lcp=fn;}
      observe(options){assert.deepEqual(options,{type:'largest-contentful-paint',buffered:true});}
    },
  };
  startPilotPerf(pending,host);
  return {
    badge,data:badge.dataset,
    mark(kind,ms){time=ms;host.__acgnPerf(kind);},
    draw(ms){
      const current=[...frames.values()];frames.clear();
      for (const fn of current) fn(ms);
    },
    hide(){host.document.hidden=true;events.visibilitychange();},
    lcp(ms){lcp({getEntries:()=>[{startTime:ms}]});},
  };
}

test('诊断回放保留导航时间，LCP 取最后一次，不泄露地址或推断冷热',()=>{
  const {badge,data,lcp,mark}=trial([['ready',2480],['roster-error',2700]]);
  assert.equal(badge.id,'pilotPerf');
  assert.match(badge.style.cssText,/pointer-events:none/);
  assert.equal(data.release,'release-123456789abc');
  assert.equal(data.readyMs,'2480');
  mark('ready',2900);mark('roster',4200);
  assert.equal(data.readyMs,'2480');
  assert.equal(data.errors,'1');
  assert.equal(data.rosterMs,'4200');
  lcp(1500);lcp(2130);
  assert.equal(data.lcpMs,'2130');
  assert.doesNotMatch(badge.textContent,/hidden|secret|热缓存|冷缓存|example/);
  assert.match(trial([],false).badge.textContent,/不支持/);
  assert.equal(cacheHint([{name:'/src/main.js',encodedBodySize:800,transferSize:0},
    {name:'/src/game.js',encodedBodySize:1,transferSize:100},{name:'/src/data/pilot-draw.js',transferSize:0},
    {name:'/assets/card-prints/front.png',encodedBodySize:80,transferSize:0}]),'1/2');
});

test('完整首卡与图鉴首组各自计时，失败后可重试，重复事件不覆盖首张',()=>{
  const {mark,data}=trial();
  mark('open',1000);mark('pack-error',1500);mark('first',1600);
  assert.equal(data.firstMs,undefined);
  mark('open',2000);mark('first',3180);mark('first',4000);
  assert.equal(data.firstMs,'1180');
  mark('album-open',5000);mark('album-error',6000);mark('album',6150);
  assert.equal(data.albumMs,undefined);
  mark('album-open',6200);mark('album',6600);mark('album',7000);
  assert.equal(data.albumMs,'400');
  assert.equal(data.errors,'2');
});

test('P95 按标准略去开头五帧，开包采样独立于首卡展示，切后台或迟到不伪报',()=>{
  assert.equal(frameP95([1,2,3,4,5]),undefined);
  assert.equal(frameP95([...Array(5).fill(200),...Array(96).fill(18),...Array(4).fill(96)]),18);
  const {mark,draw,data,hide}=trial();
  mark('open',100);
  for(let i=1;i<=220;i++)draw(100+i*16);
  assert.equal(data.p95Ms,'16.0');
  assert.equal(data.firstMs,undefined);
  mark('first',4500);
  assert.equal(data.firstMs,'4400');
  mark('open',6000);draw(6016);hide();draw(10000);
  assert.equal(data.p95Ms,undefined);
  assert.equal(data.lastError,'切后台');
  const late=trial([['open',200],['first',1400]]);
  late.draw(3800);
  assert.equal(late.data.p95Ms,undefined);
  assert.equal(late.data.firstMs,'1200');
});
