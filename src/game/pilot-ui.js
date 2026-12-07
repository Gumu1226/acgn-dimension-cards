import { pilotCards, pilotWorks } from '../data/pilot.js';
import { pilotPrint, pilotThumbnailPath } from '../data/pilot-art.js';
import { cardFaces, escape, scoreSummary } from './card-faces.js';
import { currentPackKey, debutVolumes, packScopeLines, pilotScopes } from './pilot-packs.js';
import { renderPilotWrapper } from './pilot-cover.js';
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

export function mountPilot({ openDialog, closeDialog, packKind, eligibleWeights, eligibleCards, packRoutes, goToStock, currentOwned, selectOwned, binderCard }) {
  if (isPackedPrint(pilotThumbnailPath(pilotCards[0].id))) observePrints();
  const sheet=document.getElementById('dialogBody');
  let scope=pilotScopes[0], preview=0;
  const pageSize=24;
  const searchKeys=pilotCards.map(c=>[c.name,c.english,c.bgmId,c.rarity,...c.works.map(id=>works.get(id)?.name)].join(' ').toLowerCase());
  let query='', page=0, matches=[];
  let volume=debutVolumes[0].edition, inspected='', poolSlot=0, poolPage=0, poolQuery='';
  let infoBack=null;
  const sectionHints={standard:'全池与四大媒介',current:'新卡与每周主题',collection:'高稀有与图鉴补缺'};
  function ownedButton(row){
    const kind=packKind(row.key),format=Number(row.key.split(':')[1]);
    return `<button type="button" class="pc-route-owned" data-owned-use="${row.key}">去拆包 · ${kind.volume||format+' 张装'} ×${row.count}</button>`;
  }
  function sourceButton(source){
    return `<button type="button" class="pc-route-link" data-market-jump="${source.type}" data-route-key="${source.key}">${escape(source.label)}</button>`;
  }
  function routeBlock(key,compact=false){
    const {owned,sources,status}=packRoutes(key);
    const buttons=compact?(owned.length?[ownedButton(owned[0])]:sources.slice(0,1).map(sourceButton)):
      [...owned.map(ownedButton),...sources.map(sourceButton)];
    return `<div class="pc-pack-routes"><small>${escape(status)}</small>${buttons.join('')}</div>`;
  }
  function drawMenu(){
    const now=Date.now();
    const nav=pilotScopes.map(s=>`<button type="button" data-pilot-scope="${s.id}" aria-pressed="${s===scope}">${s.name}</button>`).join('');
    const options=scope.variants.map(id=>{
      const key=currentPackKey(packKind(id),volume,now),kind=packKind(key);
      const selector=id==='acgnDebut'?`<label class="pc-volume" for="pcVolume">预览分组<select id="pcVolume">${debutVolumes.map(v=>`<option value="${v.edition}" ${v.edition===volume?'selected':''}>${v.volume} · ${v.members.size} 张</option>`).join('')}</select></label>`:'';
      const lines=packScopeLines(kind);
      return `<article class="pc-pack-offer" data-guide-kind="${id}">
        <button class="pc-cover-link" type="button" data-pack-info="${key}" aria-label="查看${kind.name}详情"><canvas data-wrapper="${key}" aria-hidden="true"></canvas></button>
        <div class="pc-offer-copy"><strong>${kind.name}</strong><span>${kind.size} 张 · ${lines[0]}</span>${lines.slice(1).map(line=>`<span>${line}</span>`).join('')}</div>
        ${selector}<button class="pc-info-link" type="button" data-pack-info="${key}">名单与概率</button>${routeBlock(key,true)}</article>`;
    }).join('');
    openDialog('卡包一览',`<nav class="pc-scope pc-pack-tabs" aria-label="卡包分类" data-guide-slot="${Math.floor(now/900000)}">${nav}</nav><div class="pc-pack-offers pc-guide-grid">${options}</div>`);
    paintMenuCovers();
  }
  function paintMenuCovers(){
    for(const canvas of sheet.querySelectorAll('canvas[data-wrapper]')){
      const key=canvas.dataset.wrapper;
      renderPilotWrapper(canvas,packKind(key),Number(key.split(':')[1]));
    }
  }
  function showPackInfo(key,back=drawMenu){
    infoBack=back;inspected=key;poolSlot=0;poolPage=0;poolQuery='';
    const kind=packKind(key),range=packScopeLines(kind);
    const slotPicker=kind.id==='acgnDebut'?'<nav class="pc-actions" aria-label="卡位范围"><button data-pool-slot="0">本组新卡</button><button data-pool-slot="1">另外两个全池位</button></nav>':'';
    const note=kind.id==='acgnComplete'?'第一张先抽档，再从同档未收录卡中选择。该档收齐后仍按原档抽取。':'以下是无加成基础概率，当前开包概率可在主页等级条查看。';
    openDialog(kind.name,`<div class="pc-pack-preview"><canvas data-wrapper="${key}" aria-hidden="true"></canvas><div><strong>${kind.size} 张 · ${kind.range}</strong><p>${range.join('。')}</p></div></div>
      <div class="pc-detail-sources">${routeBlock(key)}</div>${slotPicker}<p class="pc-pool-odds"></p><p class="pc-note">${note}</p>
      <input class="pc-gallery-search" data-pool-search type="search" aria-label="搜索包内角色或作品" placeholder="搜索包内角色或作品">
      <nav class="pc-actions pc-gallery-pager" aria-label="卡包名单分页"><button data-pool-prev>上一页</button><span data-pool-count aria-live="polite"></span><button data-pool-next>下一页</button></nav>
      <ul class="pc-pool-list"></ul>${back?'<button class="pc-info-link" data-pack-menu>返回卡包一览</button>':''}`,back);
    paintMenuCovers();drawPoolPage();
  }
  function drawPoolPage(){
    const weights=eligibleWeights(inspected,undefined,poolSlot),total=weights.reduce((a,b)=>a+b,0);
    sheet.querySelector('.pc-pool-odds').textContent=colors.map((r,i)=>r+' '+(total?100*weights[i]/total:0).toFixed(1)+'%').join(' · ');
    const all=eligibleCards(inspected,poolSlot),term=poolQuery.trim().toLowerCase();
    const matches=term?all.filter(c=>[c.name,c.english,c.bgmId,...c.works.map(id=>works.get(id)?.name)].join(' ').toLowerCase().includes(term)):all;
    const pages=Math.max(1,Math.ceil(matches.length/pageSize));
    poolPage=Math.min(poolPage,pages-1);
    sheet.querySelector('[data-pool-count]').textContent=matches.length+' 张 · '+(poolPage+1)+' / '+pages;
    sheet.querySelector('[data-pool-prev]').disabled=poolPage===0;
    sheet.querySelector('[data-pool-next]').disabled=poolPage===pages-1;
    for(const button of sheet.querySelectorAll('[data-pool-slot]'))button.setAttribute('aria-pressed',String(Number(button.dataset.poolSlot)===poolSlot));
    sheet.querySelector('.pc-pool-list').innerHTML=matches.slice(poolPage*pageSize,(poolPage+1)*pageSize).map(c=>`<li><span>${escape(c.name)}</span><b>${c.rarity}</b></li>`).join('');
  }
  sheet.addEventListener('change',e=>{
    if(e.target.id==='pcVolume'){volume=e.target.value;drawMenu();sheet.querySelector('#pcVolume')?.focus({preventScroll:true});}
  });
  sheet.addEventListener('input',e=>{
    if(e.target.matches('[data-pool-search]')){poolQuery=e.target.value;poolPage=0;drawPoolPage();}
  });
  function refreshGuide(){
    if(!sheet.closest('dialog[open]'))return;
    const nav=sheet.querySelector('[data-guide-slot]');
    if(nav&&Number(nav.dataset.guideSlot)!==Math.floor(Date.now()/900000))drawMenu();
    const routes=sheet.querySelector('.pc-detail-sources');
    if(routes&&inspected)routes.innerHTML=routeBlock(inspected);
  }
  window.setInterval(refreshGuide,60000);
  document.addEventListener('visibilitychange',refreshGuide);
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
  const guide=document.getElementById('marketGuideLinks');
  guide.innerHTML=pilotScopes.map(s=>`<button type="button" data-guide-entry="${s.id}"><strong>${s.name}包</strong><small>${sectionHints[s.id]}</small><span>${s.variants.length} 款 ›</span></button>`).join('');
  guide.addEventListener('click',e=>{
    const button=e.target.closest('[data-guide-entry]');if(!button)return;
    scope=pilotScopes.find(s=>s.id===button.dataset.guideEntry);drawMenu();
  });
  document.getElementById('marketSupply').addEventListener('click',e=>{
    const button=e.target.closest('[data-supply-pool]');
    if(button)showPackInfo(button.dataset.supplyPool,null);
  });
  document.getElementById('homePackInfo').addEventListener('click',()=>{
    const key=currentOwned();if(key)showPackInfo(key,null);
  });
  document.getElementById('pilotGallery').addEventListener('click',gallery);
  sheet.addEventListener('input',e=>{
    if(e.target.matches('#pilotGallerySearch')){query=e.target.value;page=0;drawGalleryPage();}
  });
  document.getElementById('pilotSource').addEventListener('click',()=>{
    const entry=binderCard();
    if(entry)openDialog('资料与出处',pilotSources(entry));
  });
  sheet.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-pilot-scope')){scope=pilotScopes.find(s=>s.id===button.dataset.pilotScope);drawMenu();sheet.querySelector('[aria-pressed="true"]')?.focus();}
    else if(button.hasAttribute('data-owned-use')){
      if(!selectOwned(button.dataset.ownedUse))refreshGuide();
    }
    else if(button.hasAttribute('data-market-jump'))goToStock(button.dataset.marketJump,button.dataset.routeKey);
    else if(button.hasAttribute('data-pack-info'))showPackInfo(button.dataset.packInfo);
    else if(button.hasAttribute('data-pack-menu'))infoBack?.();
    else if(button.hasAttribute('data-pool-slot')){poolSlot=Number(button.dataset.poolSlot);poolPage=0;drawPoolPage();}
    else if(button.hasAttribute('data-pool-prev')){poolPage--;drawPoolPage();}
    else if(button.hasAttribute('data-pool-next')){poolPage++;drawPoolPage();}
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
