import { weighted } from './pack-rules.js';
import { currentTheme, debutVolumes, issuedDebutVolumes } from './pilot-packs.js';

export const marketTierWeights = [[60,'normal'],[24,'blue'],[12,'purple'],[4,'gold']];
const hourMs = 3_600_000;
const dayMs = 24 * hourMs;
const beijingOffset = 8 * hourMs;
export const supplyHour = now => Math.floor(now / hourMs);
export const hourResetsAt = now => (supplyHour(now) + 1) * hourMs;
export const exchangeDay = now => Math.floor((now + beijingOffset) / dayMs);
export const exchangeResetsAt = now => (exchangeDay(now) + 1) * dayMs - beijingOffset;

const firstSupplyDay = exchangeDay(Date.UTC(2026,11,7));
export function debutSupply(now, edition) {
  const volume=debutVolumes.find(v=>v.edition===edition)??debutVolumes[0];
  return {hour:supplyHour(now),key:'acgnDebut:3:'+volume.edition};
}

export function themeSupply(now) {
  const day=exchangeDay(now);
  if((day-firstSupplyDay)%2===0)return null;
  return {day,key:'acgnTheme:3:'+currentTheme(now).edition};
}

export function readSupplyReceipts(stock) {
  const old=stock.supplyReceipt;
  let debut=stock.debutReceipt;
  // The old daily receipt lacked a timestamp. Use its last saved shelf hour on that day.
  if(!debut&&Number.isSafeInteger(old?.day)&&typeof old.key==='string'&&old.key.startsWith('acgnDebut:')){
    const start=(old.day*24)-8;
    const slot=/^15m#(\d+)$/.exec(stock.slot);
    const lastHour=slot?Math.floor(Number(slot[1])/4):start;
    debut={hour:lastHour>=start&&lastHour<start+24?lastHour:start,key:old.key};
  }
  const theme=stock.themeReceipt??old;
  const validDebut=Number.isSafeInteger(debut?.hour)&&typeof debut.key==='string'&&
    issuedDebutVolumes.some(volume=>debut.key==='acgnDebut:3:'+volume.edition);
  const validTheme=Number.isSafeInteger(theme?.day)&&typeof theme.key==='string'&&
    themeSupply(theme.day*dayMs-beijingOffset)?.key===theme.key;
  return {debutReceipt:validDebut?{hour:debut.hour,key:debut.key}:null,
    themeReceipt:validTheme?{day:theme.day,key:theme.key}:null};
}

export function completionReady(reward,now) {
  const day=exchangeDay(now);
  return reward.played===day && (reward.claimed===null || reward.claimed<day);
}

export function recentOwned(packs,recent,current) {
  return [...new Set([current,...recent,...Object.keys(packs)])].filter(key=>packs[key]>0);
}

// Only actual market stock can issue a pack. Catalogue and inventory actions never call this.
export function marketReceipt(save,order,now,market) {
  const stock=save.market, day=exchangeDay(now);
  if(!stock||!order)return null;
  let key=order.key, balance=save.shards, completion=save.completionReward;
  const nextStock={...stock};
  switch(order.source){
    case 'debut': {
      if(typeof key!=='string')return null;
      const supply=debutSupply(now,key.split(':')[2]);
      if(order.hour!==supply.hour||key!==supply.key||stock.debutReceipt?.hour>=supply.hour)return null;
      nextStock.debutReceipt=supply;
      break;
    }
    case 'theme': {
      const supply=themeSupply(now);
      if(!supply||order.day!==day||key!==supply.key||stock.themeReceipt?.day>=day)return null;
      nextStock.themeReceipt=supply;break;
    }
    case 'completion':
      if(order.day!==day||!completionReady(completion,now))return null;
      key='acgnComplete:3';completion={...completion,claimed:day};break;
    case 'exchange': {
      const cost=market.price(key);
      if(order.day!==day||stock.exchange?.day!==day||!stock.exchange.offers.includes(key)||cost===undefined||balance<cost)return null;
      balance-=cost;break;
    }
    case 'shelf': {
      const i=order.index;
      if(!market.hasShelfKey(key)||!Number.isInteger(i)||stock.slot!==order.slot||stock.slot!=='15m#'+Math.floor(now/900000)||
        !key||stock.offers[i]!==key||stock.claimed.includes(i))return null;
      nextStock.claimed=[...stock.claimed,i];break;
    }
    default:return null;
  }
  const packs={...save.packs,[key]:(save.packs[key]||0)+1};
  return {key,quantity:1,save:{...save,packs,market:nextStock,completionReward:completion,shards:balance,
    currentPack:packs[save.currentPack]?save.currentPack:key}};
}

function drawStock(candidates, count, previous, random) {
  const remaining = candidates.slice();
  const previousKinds = new Set(previous.map(key => key.split(':')[0]));
  const offers = [];
  while (offers.length < count && remaining.length) {
    const tiers = marketTierWeights.filter(([,tier]) => remaining.some(kind => kind.shelf === tier));
    const tier = weighted(tiers, random);
    const pool = remaining.filter(kind => kind.shelf === tier);
    const fresh = pool.filter(kind => !previousKinds.has(kind.id));
    const choices = fresh.length ? fresh : pool;
    const kind = choices[Math.floor(random() * choices.length)];
    remaining.splice(remaining.indexOf(kind), 1);
    const size = tier === 'normal' ? (random() < .5 ? 3 : 5) : kind.size;
    offers.push(kind.id + ':' + size);
  }
  return offers;
}

export function createPilotMarket(kinds, hasCards) {
  const free = Object.values(kinds).filter(kind => kind.pilot &&
    marketTierWeights.some(([,tier]) => tier === kind.shelf) && hasCards(kind.id));
  const byId=new Map(free.map(kind=>[kind.id,kind]));
  function hasShelfKey(key){
    if(typeof key!=='string')return false;
    const [id,size]=key.split(':');
    const kind=byId.get(id);
    return !!kind&&key===id+':'+size&&(kind.shelf==='normal'?['3','5'].includes(size):size===String(kind.size));
  }
  const paid = free.filter(kind => kind.shelf !== 'normal');
  const costs = {blue:30, purple:60, gold:120};
  const prices = new Map(paid.map(kind => [kind.id + ':' + kind.size, kind.id === 'acgnTen' ? 90 : costs[kind.shelf]]));
  const shelfSize = Math.min(6,free.length), exchangeSize = Math.min(4,paid.length);
  return {
    shelfSize,hasShelfKey,
    price: key => prices.get(key),
    restoreShelf(offers) {
      const ids = new Set(offers.filter(hasShelfKey).map(key => key.split(':')[0]));
      // Fill retired slots in place so a restored shelf keeps its claims and never rerolls.
      const replacements = marketTierWeights.flatMap(([,tier]) =>
        free.filter(kind => kind.shelf === tier && !ids.has(kind.id)));
      return offers.map(key => {
        if (hasShelfKey(key)) return key;
        const kind = replacements.shift();
        const oldSize=key.split(':')[1];
        const size = kind.shelf==='normal'&&['3','5'].includes(oldSize)?oldSize:kind.size;
        return kind.id + ':' + size;
      });
    },
    rollShelf: (previous = [], random = Math.random) => drawStock(free,shelfSize,previous,random),
    rollExchange: (previous = [], random = Math.random) => drawStock(paid,exchangeSize,previous,random),
    readExchange(value) {
      if (!Number.isSafeInteger(value?.day) || !Array.isArray(value.offers) ||
          value.offers.length !== exchangeSize || new Set(value.offers).size !== exchangeSize ||
          !value.offers.every(key => prices.has(key))) return null;
      return {day:value.day, offers:value.offers.slice()};
    },
  };
}
