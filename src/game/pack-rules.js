import { cards, works } from '../data/edition.js';
import { pilotPackKinds, retiredPilotPacks, issuedPilotKinds } from './pilot-packs.js';

export function weighted(items, rng){
  let value = rng() * items.reduce((sum, item) => sum + item[0], 0);
  for(const [weight, item] of items){
    if((value -= weight) < 0) return item;
  }
  return items[items.length - 1][1];
}

export function createPackRules(rarities, chooseWeighted = weighted, pilot = null) {
  const BASE_CARD_WEIGHTS = [10, 10, 5, 2, 1];
  const PACK_KINDS = pilot?.only ? {} : {
    base: { name: '游戏业界包', weights: BASE_CARD_WEIGHTS },
    rare: { name: '稀有角色包', shelf: 'blue', weights: [0, 50, 10, 5, 1] },
    superRare: { name: '女神变身包', shelf: 'purple', formsOnly: true, weights: [0, 0, 10, 5, 1] },
    mega: { name: '次元十连包', shelf: 'purple', weights: [0, 50, 10, 5, 1] },
    gold: { name: '至臻 SSR 包', shelf: 'gold', weights: [0, 0, 0, 1, 0] },
    ascension: { name: '女神之心包', shelf: 'gold', formsOnly: true, weights: [0, 0, 0, 5, 1] },
  };
  for(const work of pilot?.only ? [] : works)
    PACK_KINDS[work.id]={ name:work.short+' 包', shelf:'normal', work:work.id, weights:BASE_CARD_WEIGHTS };
  if(pilot)Object.assign(PACK_KINDS,pilotPackKinds());
  const knownKinds=new Map(Object.entries(PACK_KINDS));
  const issues=new Map();
  if(pilot){
    for(const kind of retiredPilotPacks)knownKinds.set(kind.id,kind);
    for(const kind of issuedPilotKinds(PACK_KINDS))issues.set(kind.id+':'+kind.size+':'+kind.edition,kind);
  }
  const defaultKind=pilot?.only?PACK_KINDS.acgn:PACK_KINDS.base;
  const packKind=key=>issues.get(key)??knownKinds.get(String(key).split(':')[0])??defaultKind;
  const hasPackKind=id=>knownKinds.has(id);
  const packCards=key=>Number(String(key).split(':')[1])||1;
  function validPack(key){
    if(typeof key!=='string')return false;
    const [id,size]=key.split(':');
    if(id==='acgnDebut'||id==='acgnTheme')return issues.has(key);
    return knownKinds.has(id)&&key===id+':'+size&&['1','3','5','10'].includes(size)&&(id!=='acgnComplete'||size==='3');
  }
  const media=new Map(pilot?.works.map(w=>[w.id,w.medium]));
  const pools=new Map(), restPools=new Map(), byMembers=new Map();
  function byTier(roster){return rarities.map(r=>roster.filter(card=>card.rarity===r.key));}
  function snapshot(members){
    if(!byMembers.has(members))byMembers.set(members,byTier(pilot.cards.filter(c=>members.has(c.id))));
    return byMembers.get(members);
  }
  for(const kind of [...knownKinds.values(),...issues.values()]){
    const roster=kind.pilot?pilot.cards:cards;
    const tiers=kind.members?snapshot(kind.members):byTier(roster.filter(card=>
      (!kind.work||card.works.includes(kind.work))&&(!kind.formsOnly||card.formId!=='base')&&
      (!kind.medium||card.works.some(id=>media.get(id)===kind.medium))));
    if(!kind.pilot&&!tiers.some((pool,i)=>pool.length&&kind.weights[i]>0))
      throw Error('卡包缺少符合条件的角色：'+kind.name);
    pools.set(kind,tiers);
    if(kind.restMembers)restPools.set(kind,snapshot(kind.restMembers));
  }
  function poolFor(kind,slot){return (slot>0&&restPools.get(kind))||pools.get(kind);}
  function eligibleWeights(key,weights,slot=0){
    const kind=packKind(key), tiers=poolFor(kind,slot);
    weights??=kind.weights.map((n,i)=>kind.pilot?n*tiers[i].length:n);
    return weights.map((w,i)=>kind.weights[i]&&tiers[i].length?w:0);
  }
  function packTiers(key){return eligibleWeights(key).flatMap((w,i)=>w>0?[rarities[i].key]:[]);}
  function eligibleCards(key,slot=0){
    const kind=packKind(key);
    return poolFor(kind,slot).flatMap((pool,i)=>kind.weights[i]>0?pool:[]);
  }
  function rollCardTier(weights=BASE_CARD_WEIGHTS,rng=Math.random){
    return chooseWeighted(weights.map((w,i)=>[w,i]).filter(([w])=>w>0),rng);
  }
  function drawCharacter(key,weights,rng=Math.random,slot=0,owned){
    if(!weights.some(w=>w>0))throw Error('本包暂无符合条件的卡');
    const kind=packKind(key), tier=rollCardTier(weights,rng);
    let pool=poolFor(kind,slot)[tier];
    if(slot===0&&kind.id==='acgnComplete'&&owned){
      const missing=pool.filter(card=>!owned.has(card.id));
      if(missing.length)pool=missing;
    }
    return pool[Math.floor(rng()*pool.length)];
  }
  return {BASE_CARD_WEIGHTS,PACK_KINDS,hasPackKind,validPack,packKind,packCards,packTiers,rollCardTier,eligibleWeights,eligibleCards,drawCharacter};
}
