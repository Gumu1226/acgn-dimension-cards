import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { cancelAlbumPage, showAlbumPage } from '../src/game/album-prints.js';

// 两列四行。用可控制完成顺序的解码代替网络，保留图鉴和实际图片加载器。
function fixture(t) {
  const element = () => ({
    children:[], dataset:{}, hidden:false, remove(){}, setAttribute(){}, removeAttribute(){},
    append(...nodes){ this.children.push(...nodes); },
    replaceChildren(...nodes){ this.children = nodes; },
    set textContent(text){ this.children=[]; this.text=text; },
    getBoundingClientRect(){ return {top:0}; },
  });
  globalThis.window = new EventTarget();
  globalThis.document = {createElement:element};
  globalThis.getComputedStyle = () => ({gridTemplateColumns:'100px 100px'});
  t.after(() => {
    cancelAlbumPage();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  });
  const list = Object.assign(element(),{clientWidth:200}), status = element(), root = Object.assign(element(),{clientHeight:720});
  const start = (name,decode) => {
    const children = Array.from({length:8},(_,index) => {
      const img = {dataset:{albumPrint:'./'+name+index+'.png'}, complete:false,
        naturalWidth:1000,naturalHeight:1400,async decode(){ await decode(index); this.complete=true; }};
      return {name,querySelector:() => img};
    });
    showAlbumPage(list,status,root,{children},[]);
  };
  return {list,status,start};
}

test('图鉴失败停止本轮，重试不与旧加载队列叠加，整组完成前保留上页',async t => {
  const {list,status,start} = fixture(t);
  const first = Promise.withResolvers(), others = Promise.withResolvers(), seen = [];
  list.children = ['old'];
  start('new',i => {
    seen.push(i);
    if (i===0 && seen.length===1) return first.promise;
    return others.promise;
  });
  await tick();
  assert.equal(seen.length,4);
  first.reject(Error('卡图异常'));
  await tick();
  const retry = status.children[0];
  assert.equal(typeof retry.onclick,'function');
  others.resolve();
  await tick();
  assert.equal(seen.length,4,'失败后旧队列不可继续发起任务');
  assert.deepEqual(list.children,['old']);
  retry.onclick();
  retry.onclick();
  await tick();
  assert.equal(list.children.filter(item => item.name==='new').length,8);
  assert.equal(seen.length,12);
});

test('翻页取消过时结果，迟到的失败不能改变新页面或触发重连重试',async t => {
  const {list,status,start} = fixture(t);
  const late = Promise.withResolvers();
  start('old',() => late.promise);
  await tick();
  const fresh = Promise.withResolvers();
  start('new',i => i===7 ? fresh.promise : Promise.resolve());
  await tick();
  assert.equal(list.children.length,0);
  fresh.resolve();
  await tick();
  late.reject(Error('迟到'));
  window.dispatchEvent(new Event('online'));
  await tick();
  assert.equal(list.children.filter(item => item.name==='new').length,8);
  assert.equal(status.hidden,true);
});

test('联网后只自动恢复一次，仍然失败可手动重试',async t => {
  const {list,status,start} = fixture(t);
  let attempts=0;
  start('retry',async i => {
    if (!i && ++attempts <= 2) throw TypeError('网络中断');
  });
  await tick();
  window.dispatchEvent(new Event('online'));
  await tick();
  assert.equal(attempts,2);
  window.dispatchEvent(new Event('online'));
  await tick();
  assert.equal(attempts,2);
  await status.children[0].onclick();
  await tick();
  assert.equal(attempts,3);
  assert.equal(list.children.filter(item => item.name==='retry').length,8);
});
