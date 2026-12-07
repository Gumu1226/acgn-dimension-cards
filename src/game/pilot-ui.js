import { pilotCards, pilotWorks } from '../data/pilot.js';
import { pilotPrint, pilotThumbnailPath } from '../data/pilot-art.js';
import { cardFaces, escape, scoreSummary } from './card-faces.js';
import { pilotScopes } from './pilot-packs.js';
import { decodePrint, isPackedPrint, observePrints, printAttribute } from './print-media.js';

const works = new Map(pilotWorks.map(work => [work.id, work]));
const colors = ['N','R','SR','SSR','UR'];
const decimal = value => Number(value).toFixed(2);
const urlLink = (url, label) => `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;

export function pilotThumbnail(entry) {
  return `<img class="pc-print-thumb" ${printAttribute(pilotThumbnailPath(entry.id, entry.printRevision))} alt="${escape(entry.name+' · '+entry.rarity+' 正面')}" decoding="async" loading="lazy">`;
}

export function pilotFaces(card, opening=false) {
  return cardFaces(card, opening ? works.get(card.works[0])?.short || '角色卡' : '');
}

let nextOpeningPrint;
export function warmOpeningPrint(card) {
  if (!card?.bgmId) return;
  const path = pilotThumbnailPath(card.id, card.printRevision);
  if (nextOpeningPrint?.path === path) return;
  const image = new Image();
  image.dataset.deferredPrint = path;
  const warm = {path, image, decoded:false};
  nextOpeningPrint = warm;
  decodePrint(image).then(()=>{ warm.decoded=true; },()=>{ if (nextOpeningPrint === warm) nextOpeningPrint = null; });
}

// The thumbnail and HD print depict the same permanent card and occupy the same flip surface.
export function loadOpeningPrint(node, card, changed) {
  const face = node.querySelector('.pc-front'), message = face.querySelector('.pc-load-message');
  let full = face.querySelector('.original-face'), preview = face.querySelector('.pc-preview-image');
  const small = pilotThumbnailPath(card.id, card.printRevision);
  const large = pilotPrint(card.id, 'front', card.printRevision), distinct = small !== large;
  const warm = nextOpeningPrint?.path === small ? nextOpeningPrint : null;
  if (warm) {
    const image = warm.image, slot = distinct ? preview : full;
    nextOpeningPrint = null;
    image.className = slot.className; image.alt = slot.alt; image.draggable = false;
    slot.replaceWith(image);
    if (distinct) preview = image; else full = image;
  }
  if (distinct) preview.dataset.deferredPrint = small;
  let generation = 0;
  function load() {
    const attempt = ++generation;
    const current = () => generation === attempt && node.contains(face);
    function set(state) {
      face.dataset.printState = state;
      changed(state);
    }
    let outstanding = distinct ? 2 : 1;
    message.textContent = '正在载入卡图';
    set('loading');
    function watch(img, state, path) {
      if (attempt>1 && !isPackedPrint(path) && !/^(data|blob):/i.test(path)) {
        const url = new URL(path,document.baseURI);
        url.searchParams.set('retry', String(attempt));
        img.dataset.deferredPrint = url.href;
      }
      if (warm?.decoded && img===warm.image) {
        if (face.dataset.printState !== 'full') set(state);
        return;
      }
      decodePrint(img).then(()=>{
        if (current() && face.dataset.printState !== 'full') set(state);
      },()=>{
        if (--outstanding || !current() || face.dataset.printState !== 'loading') return;
        message.textContent = '卡图暂时未能载入';
        set('error');
      });
    }
    if (distinct) watch(preview,'preview',small);
    watch(full,'full',large);
  }
  load();
  return load;
}

export async function flipPilotCard(node, direction=1) {
  const turner=node.querySelector('.pc-turner');
  if(!turner||node.inert||node.classList.contains('hold')||node.classList.contains('pc-next-print'))return;
  const back=(turner.dataset.requestedSide??node.dataset.side)!=='back';
  const side=back?'back':'front';
  turner.dataset.requestedSide=side;
  const image=turner.querySelector('.pc-'+side+' img');
  const canShowFront=!back&&turner.querySelector('.pc-front')?.dataset?.printState;
  if(!canShowFront&&(!image.complete||!image.naturalWidth)){
    try{await decodePrint(image);}catch{if(turner.dataset.requestedSide===side)delete turner.dataset.requestedSide;return;}
  }
  if(!node.contains(turner)||turner.dataset.requestedSide!==side)return;
  if(back&&!turner.getAnimations?.().length)turner.style.setProperty('--pc-turn-angle',direction<0?'-180deg':'180deg');
  node.dataset.side=side;
  turner.querySelector('.pc-front').setAttribute('aria-hidden',String(back));
  turner.querySelector('.pc-back').setAttribute('aria-hidden',String(!back));
  node.setAttribute('aria-pressed',String(back));
  node.setAttribute('aria-label',`${node.dataset.name}，${back?'背面，查看正面':'正面，查看背面'}`);
}

// The incoming print starts with the same sleeve that was visible underneath the outgoing card.
export async function turnUpStackPrint(node,onFront) {
  const turner=node.querySelector('.pc-turner');
  if(typeof turner.animate!=='function'){
    node.classList.remove('pc-next-print');onFront();return;
  }
  const edge='rotateY(-90deg)';
  turner.setAttribute('data-sleeve','');
  turner.style.transform=edge;
  const lift=turner.animate([{transform:'rotateY(-180deg)'},{transform:edge}],{
    duration:190,easing:'cubic-bezier(.42,0,.77,.56)'
  });
  try{await lift.finished;}catch{}
  if(!node.contains(turner))return;
  turner.removeAttribute('data-sleeve');
  turner.style.removeProperty('transform');
  const settle=turner.animate([{transform:edge},{transform:'rotateY(0deg)'}],{
    duration:240,easing:'cubic-bezier(.18,.48,.36,1)'
  });
  onFront();
  try{await settle.finished;}catch{}
  if(node.contains(turner))node.classList.remove('pc-next-print');
}
export function decoratePilotCard(node, card) {
  node.classList.add('pilot-card');
  node.dataset.tier=card.rarity; node.dataset.name=card.name; node.dataset.side='front';
  node.tabIndex=0;node.setAttribute('role','button');node.setAttribute('aria-pressed','false');node.setAttribute('aria-label',card.name+'，正面，查看背面');
}

// A tap or a deliberate sideways swipe flips the card. Vertical gestures scroll the page.
export function bindPilotFlips(container) {
  let down=null, swipeClick=false;
  container.addEventListener('pointerdown',event=>{
    const node=event.target.closest('.pilot-card');
    if(!node||!event.isPrimary||event.button!==0)return;
    down={node,id:event.pointerId,x:event.clientX,y:event.clientY};
    node.setPointerCapture(event.pointerId);
    swipeClick=false;
  });
  container.addEventListener('pointerup',event=>{
    if(down?.id!==event.pointerId)return;
    const {node,x,y}=down;down=null;
    const dx=Math.abs(event.clientX-x),dy=Math.abs(event.clientY-y);
    swipeClick=Math.max(dx,dy)>12;
    if(dx>40 && dx>dy*1.2)flipPilotCard(node,Math.sign(event.clientX-x));
  });
  container.addEventListener('pointercancel',event=>{if(down?.id===event.pointerId)down=null;});
  container.addEventListener('click',event=>{
    const node=event.target.closest('.pilot-card');
    if(node && (!event.detail||!swipeClick))flipPilotCard(node);
    swipeClick=false;
  });
  container.addEventListener('keydown',event=>{
    if(event.target.matches('.pilot-card') && ['Enter',' ','ArrowLeft','ArrowRight'].includes(event.key)){
      event.preventDefault();if(!event.repeat)flipPilotCard(event.target,event.key==='ArrowLeft'?-1:1);
    }
  });
}

export function pilotSources(card) {
  const art=card.art;
  const work=works.get(card.works[0]);
  return `<div class="pc-sources"><p><b>${escape(card.name)} · 通常形象</b><br>${escape(card.location)}</p>
    <p>${urlLink(card.source,'取分依据')} · ${urlLink('https://bgm.tv/character/'+card.bgmId,'人物档案')} · ${urlLink(work.source,work.name)}
    ${card.otherSource?' · '+urlLink(card.otherSource,'另挂作品依据'):''}</p>
    <p>收藏评分 ${decimal(card.score)}，人物关注 ${decimal(card.attention)} ＋ 本作叙事 ${card.narrative} ＋ 形象意义 ${card.significance}。</p>
    <p><b>角色六维</b><br>${escape(scoreSummary(card))}<br>${urlLink('https://github.com/Gumu1226/acgn-dimension-cards/blob/main/docs/project/data/card-scores.csv','角色六维评分总表')}</p>
    <p><b>${escape(art.title)}</b><br>${escape(art.kind)} · ${escape(art.edition)}<br>${escape(art.credit)}<br>${escape(art.published)} · ${escape(art.dateNote)}<br>
    ${art.versionNote?escape(art.versionNote)+'<br>':''}${urlLink(art.dateSource,'发表记录')} · ${urlLink(art.page,'取图出处')} · ${urlLink(art.original,'完整原图')}</p><p>成卡版式 v1.4。原图 ${art.size.join(' × ')}，取景［${art.crop.join('，')}］。</p></div>`;
}

export function mountPilot({ openDialog, closeDialog, packKind, eligibleWeights, selectPack, binderCard }) {
  if (isPackedPrint(pilotThumbnailPath(pilotCards[0].id))) observePrints();
  const sheet=document.getElementById('dialogBody');
  let scope=pilotScopes[0], preview=0;
  const pageSize=24;
  const searchKeys=pilotCards.map(c=>[c.name,c.english,c.bgmId,c.rarity,...c.works.map(id=>works.get(id)?.name)].join(' ').toLowerCase());
  let query='', page=0, matches=[];
  function drawMenu() {
    const nav=pilotScopes.map(s=>`<button type="button" data-pilot-scope="${s.id}" aria-pressed="${s===scope}">${s.name}</button>`).join('');
    const options=scope.variants.map(id=>{
      const kind=packKind(id), weights=eligibleWeights(id), total=weights.reduce((a,b)=>a+b,0);
      const chances=weights.map((n,i)=>n?`<span>${colors[i]}&nbsp;${(n/total*100).toFixed(1)}%</span>`:'').filter(Boolean).join(' · ');
      return `<button class="pc-offer" type="button" data-shelf="${kind.shelf}" data-pilot-pack="${id}:${kind.size}" ${total?'':'disabled'}><strong>${kind.name}</strong><span>${kind.size} 张</span><small>${total?chances:'待制卡 · 暂无可抽卡'}</small></button>`;
    }).join('');
    openDialog('首测选包',`<nav class="pc-scope" aria-label="七个常用选包入口">${nav}</nav><p class="pc-note">领取一包并选中。下列为无加成基础几率，主页概率窗显示本次实际几率。</p><div class="pc-offers">${options}</div>`);
  }
  function drawGalleryPage() {
    const term=query.trim().toLowerCase();
    matches=pilotCards.flatMap((_,i)=>searchKeys[i].includes(term)?[i]:[]);
    const pages=Math.ceil(matches.length/pageSize);
    page=Math.min(page,Math.max(0,pages-1));
    const start=page*pageSize;
    const grid=sheet.querySelector('.pc-gallery');
    grid.innerHTML=matches.slice(start,start+pageSize).map((id,index)=>{
      const c=pilotCards[id];
      return `<button type="button" data-pilot-preview="${start+index}"><span>${pilotThumbnail(c)}</span><b>${escape(c.name)}</b><small>${c.rarity} · ${escape(works.get(c.works[0]).short)}</small></button>`;
    }).join('');
    sheet.querySelector('[data-gallery-count]').textContent=matches.length?`${matches.length} 张 · 第 ${page+1} / ${pages} 页`:'没有找到匹配的卡片';
    sheet.querySelector('[data-gallery-back]').disabled=page===0;
    sheet.querySelector('[data-gallery-forward]').disabled=page+1>=pages;
  }
  function gallery() {
    openDialog('全卡预览',`<input type="search" class="pc-gallery-search" id="pilotGallerySearch" name="pilotGallerySearch" aria-label="搜索角色、作品或卡号" placeholder="搜索角色、作品或卡号" value="${escape(query)}"><nav class="pc-actions pc-gallery-pager" aria-label="预览分页"><button data-gallery-back>上一页</button><span data-gallery-count aria-live="polite"></span><button data-gallery-forward>下一页</button></nav><div class="pc-gallery"></div>`);
    drawGalleryPage();
  }
  function showPreview(i) {
    preview=i;page=Math.floor(i/pageSize);const c=pilotCards[matches[i]];
    openDialog('卡片预览',`<div id="pilotPreviewCard" class="pc-preview">${pilotFaces(c)}</div>
      <p class="pc-flip-hint">左右滑动或轻点卡片翻面</p>
      <div class="pc-actions"><button data-pilot-prev>上一张</button><button data-pilot-next>下一张</button><button data-pilot-gallery>返回列表</button></div>`,gallery);
    decoratePilotCard(document.getElementById('pilotPreviewCard'),c);
  }
  document.getElementById('pilotPacks').addEventListener('click',drawMenu);
  document.getElementById('pilotGallery').addEventListener('click',gallery);
  sheet.addEventListener('input',e=>{
    if(e.target.matches('.pc-gallery-search')){query=e.target.value;page=0;drawGalleryPage();}
  });
  document.getElementById('pilotSource').addEventListener('click',()=>{
    const entry=binderCard();
    if(entry)openDialog('资料与出处',pilotSources(entry));
  });
  sheet.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-pilot-scope')){scope=pilotScopes.find(s=>s.id===button.dataset.pilotScope);drawMenu();sheet.querySelector('[aria-pressed="true"]')?.focus();}
    else if(button.hasAttribute('data-pilot-pack')){if(selectPack(button.dataset.pilotPack))closeDialog();}
    else if(button.hasAttribute('data-pilot-preview'))showPreview(Number(button.dataset.pilotPreview));
    else if(button.hasAttribute('data-pilot-prev'))showPreview((preview+matches.length-1)%matches.length);
    else if(button.hasAttribute('data-pilot-next'))showPreview((preview+1)%matches.length);
    else if(button.hasAttribute('data-gallery-back')){page--;drawGalleryPage();}
    else if(button.hasAttribute('data-gallery-forward')){page++;drawGalleryPage();}
    else if(button.hasAttribute('data-pilot-gallery'))gallery();
  });
  bindPilotFlips(document.getElementById('personCard'));
  bindPilotFlips(sheet);
}
