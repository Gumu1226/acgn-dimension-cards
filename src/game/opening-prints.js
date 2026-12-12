import { pilotPrint } from '../data/pilot-art.js';
import { decodePrint, forgetPrint, resolvePrint } from './print-media.js';

const entries = new Map();
let order = [], active = 0;

function entryFor(card) {
  const paths = ['front','back'].map(side => pilotPrint(card.id,side,card.printRevision));
  const entry = {card,paths,controller:new AbortController(),started:false};
  entry.bytes = new Promise((resolve,reject) => Object.assign(entry,{resolve,reject}));
  entry.bytes.catch(()=>{});
  return entry;
}

function pump() {
  for (const entry of order) {
    if (active >= 2) break;
    if (entry.started) continue;
    entry.started = true;
    active++;
    Promise.all(entry.paths.map(path => resolvePrint(path,entry.controller.signal)))
      .then(entry.resolve, error=>{
        entry.failed=true;
        entry.controller.abort();
        entry.reject(error);
      })
      .finally(()=>{active--;pump();});
  }
}

function pictures(entry) {
  if (!entry.images) {
    entry.images = entry.bytes.then(sources => Promise.all(sources.map(async (src,i) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = src;
      try { await decodePrint(image,entry.controller.signal,true); }
      catch (error) {
        if (error.name === 'EncodingError') forgetPrint(entry.paths[i]);
        throw error;
      }
      return image;
    })));
    entry.images.then(pair=>{entry.pair=pair;},()=>{entry.failed=true;entry.controller.abort();});
  }
  return entry.images;
}

// Keep the compressed pack in flight, but only expand the nearest cards to full-size bitmaps.
export function setPrintWindow(cards) {
  const unique = new Map(cards.filter(card=>card?.bgmId).map(card=>[card.id,card]));
  for (const [id,entry] of entries) {
    if (unique.has(id) && !entry.failed) continue;
    entries.delete(id);
    entry.controller.abort();
    if (!entry.started) entry.reject(new DOMException('Aborted','AbortError'));
  }
  order = Array.from(unique, ([id,card]) => {
    if (!entries.has(id)) entries.set(id,entryFor(card));
    return entries.get(id);
  });
  order.slice(0,3).forEach(pictures);
  pump();
}

export function hasPrintPair(card) { return Boolean(entries.get(card?.id)?.pair); }

export function readyPrintPair(card) {
  if (!card?.bgmId) return Promise.resolve(null);
  const entry=entries.get(card.id);
  if (!entry || entry.failed) setPrintWindow([card,...order.map(item=>item.card)]);
  return pictures(entries.get(card.id));
}

export function mountPrintPair(node,images) {
  for (const [i,slot] of node.querySelectorAll('.original-face').entries()) {
    const image=images[i];
    image.className=slot.className;
    image.alt=slot.alt;
    image.draggable=false;
    slot.replaceWith(image);
  }
  node.querySelector('.pc-front').dataset.printState='full';
}
