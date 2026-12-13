import assert from 'node:assert/strict';
import {digest, fallback, indexKey, readFile} from './bundle.mjs';

// ledger 永远只存在本机。首次发布前放置无需 JS 的原站入口。
// 先写切换意图再 PUT。请求中断时，按现存首页判断写入是否已生效。
export function newLedger(target) {
  return {version:1,target,assets:{},pages:{[digest(fallback)]:{html:fallback.toString(),requires:[]}},
    current:digest(fallback),previous:null,pending:null};
}
function checkAssets(state, remote, required) {
  for (const [key,meta] of remote) {
    if (key===indexKey) continue;
    const known=state.assets[key];
    assert(known && known.md5===meta.md5 && known.size===meta.size,'未知对象或同路径冲突 '+key);
  }
  for (const key of required) assert(remote.has(key),'缺少远端对象 '+key);
}
async function currentPage(store,state,remote) {
  if (!remote.has(indexKey)) {
    assert(!remote.size && !state.pending && state.current===digest(fallback) && !state.previous && !state.initialized,
      '入口丢失或非空桶，拒绝初始化');
    return null;
  }
  const html=await store.readIndex(remote.get(indexKey));
  const hash=digest(html);
  const known=state.pages[hash];
  assert(known && digest(Buffer.from(known.html))===hash,'入口不是已备案版本');
  if (state.pending) {
    const {from,to,back}=state.pending;
    assert(hash===from || hash===to,'切换期间首页发生变化');
    if (hash===to) {
      state.previous=back?null:from;
      state.current=to;
    }
    state.pending=null;
    store.save(state);
  }
  assert.equal(state.current,hash,'远端已切换到其他版本');
  if (!state.initialized) {
    state.initialized=true;
    store.save(state);
  }
  return hash;
}

export async function inspect(store,state,{rollback=false}={}) {
  assert(state.version===1 && state.target===store.target,'本机记录与目标站点不符');
  const remote=await store.list();
  const current=await currentPage(store,state,remote);
  // 回退允许正在出错的新版本缺件，只强制旧版本依赖完整。
  const required=rollback && state.previous ? state.pages[state.previous].requires : state.pages[state.current].requires;
  if (rollback) {
    for (const key of remote.keys()) assert(key===indexKey || Object.hasOwn(state.assets,key),'发现清单外对象');
    checkAssets(state,new Map(required.filter(k=>remote.has(k)).map(k=>[k,remote.get(k)])),required);
  } else checkAssets(state,remote,required);
  return {remote,current};
}

async function eachAsset(items,action) {
  let cursor=0, failure;
  await Promise.all(Array.from({length:4},async()=>{
    while (!failure && cursor<items.length) {
      const item=items[cursor++];
      try { await action(item); }
      catch (error) { failure??=error; }
    }
  }));
  if (failure) throw failure;
}

export async function stage(store,state,bundle) {
  const {remote,current}=await inspect(store,state);
  const missing=[];
  for (const f of bundle.assets.values()) {
    const saved=state.assets[f.key];
    if (saved) assert(saved.sha256===f.sha256,'不可覆盖已用版本路径 '+f.key);
    if (!remote.has(f.key)) missing.push(f);
  }
  for (const {key,sha256,md5,size,type,cache} of missing) state.assets[key]={sha256,md5,size,type,cache};
  store.save(state);
  if (!current) {
    await store.writeIndex(fallback,null);
    assert.equal((await inspect(store,state)).current,digest(fallback));
  }
  await eachAsset(missing,item=>store.create(item,readFile(item)));
  const after=await inspect(store,state);
  checkAssets(state,after.remote,bundle.assets.keys());
  return {created:missing.length,reused:bundle.assets.size-missing.length,index:after.current};
}

async function activate(store,state,to,back,expected) {
  const {remote,current}=await inspect(store,state,{rollback:back});
  assert(current && current===expected,'当前首页已变化，请重新核对');
  if (current===to) return {changed:false,index:to};
  const page=state.pages[to];
  assert(page && digest(Buffer.from(page.html))===to,'入口备份不完整');
  for (const key of page.requires) {
    const meta=remote.get(key);
    assert(meta && meta.md5===state.assets[key]?.md5 && meta.size===state.assets[key]?.size,'依赖不完整 '+key);
  }
  state.pending={from:current,to,back};
  store.save(state);
  await store.writeIndex(Buffer.from(page.html),remote.get(indexKey));
  const check=await inspect(store,state,{rollback:back});
  assert.equal(check.current,to,'入口切换未生效');
  return {changed:true,index:to,previous:current};
}

export async function publish(store,state,bundle,expected) {
  const {remote,current}=await inspect(store,state);
  assert(current,'需先完成 stage');
  assert.equal(current,expected,'当前首页与预期不符');
  checkAssets(state,remote,bundle.assets.keys());
  for (const f of bundle.assets.values()) assert.equal(state.assets[f.key].sha256,f.sha256,'本机记录与待发清单不符');
  const next=digest(bundle.index);
  await eachAsset([...bundle.assets.values()],f=>store.check(f,remote.get(f.key)));
  if (state.pages[next]) assert.deepEqual(state.pages[next].requires,[...bundle.assets.keys()],'同一入口不可替换依赖');
  state.pages[next]={html:bundle.index.toString(),requires:[...bundle.assets.keys()]};
  return activate(store,state,next,false,expected);
}

export async function rollback(store,state,expected) {
  const {current}=await inspect(store,state,{rollback:true});
  assert(current===expected,'当前首页与指定的待回退版本不符');
  assert(state.previous,'没有可回退的版本');
  return activate(store,state,state.previous,true,expected);
}
