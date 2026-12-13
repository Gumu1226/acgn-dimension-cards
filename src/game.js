import { portraitUrl, pilotOnly, cards as legacyCards, works as legacyWorks, groupNames as legacyGroups } from './data/edition.js';
import { zoomedTouch } from './game/dialog-gestures.js';
import { createPackRules, weighted } from './game/pack-rules.js';
import { createPilotMarket, completionReady, debutSupply, exchangeDay, exchangeResetsAt, hourResetsAt, marketReceipt, marketTierWeights, readSupplyReceipts, recentOwned, supplyHour, themeSupply } from './game/pilot-market.js';
import { createDomTranslator } from './i18n/dom.js';
import { pilotCards, pilotWorks } from './data/pilot-draw.js';
import { pilotScores } from './data/pilot-score-store.js';
import { installWorkIndex, loadPilotRoster, loadPilotDetails } from './game/pilot-roster-load.js';
import { scoreAxes, formatAxisValue } from './game/card-faces.js';
import { createGiftCatalog, giftCodeFor, giftDailyLimit, giftUnlockLevel, giftRefusal, receivedToday } from './game/card-gifts.js';
import { giftPicture, readGiftPicture } from './game/gift-picture.js';
import { mountPilot, pilotFaces, pilotSources, decoratePilotCard, pilotThumbnail, turnUpStackPrint } from './game/pilot-ui.js';
import { pilotPrint } from './data/pilot-art.js';
import { cancelAlbumPage, showAlbumPage } from './game/album-prints.js';
import { setPrintWindow, readyPrintPair, hasPrintPair, mountPrintPair } from './game/opening-prints.js';
import { decodePrint, printAttribute } from './game/print-media.js';
import { paintPilotCover } from './game/pilot-cover.js';
import { currentPackKey, debutVolumes, packScopeLines } from './game/pilot-packs.js';
import { createCatalog, cardPerson, duplicateShards, defaultSortDirection } from './game/neptunia-catalog.js';
import { createGameAudio } from './game/audio.js';
import { LEVEL_CELLS, LEVEL_CHARGE, PILOT_BATCH_LEVEL, creditExperience, levelCost, readLevel, urPityUnlocked, validLevel } from './game/level-rules.js';
import { claimTrophyPacks, createPilotTrophies, migrateTrophyPacks, newPilotTrophies, pilotTrophyGrade, readPilotTrophies, recordPilotExchange, recordPilotPack, trophyCategories, trophyExperience, trophyPackRewards } from './game/pilot-trophies.js';
import { addPilotChestRewards, readPilotChestRewards, rollChestPack, takePilotChestRewards } from './game/chest-rewards.js';
import { trophyWaves } from './data/trophy-index.js';
import { pilotSeries } from './data/pilot-series.js';
import { CHIANG_ID, BUFFETT_ID } from './game/constants.js';
import { owns, last, TOTAL, clamp, randomFor, pick, RARITIES } from './game/card-utils.js';
import { WISH_CALLS, RECENT_WISH_LIMIT, validWish } from './game/wish-catalog.js';
import { createLanguageLoader } from './i18n/loader.js';
import { createSaveStorage, retireNeptuniaStorage } from './game/save-storage.js';
import { createMascot, MASCOT_CLIPS } from './game/mascot.js';
import { readKomaArchive } from './game/koma-memory.js';
import { encodeArchive, decodeArchive, ARCHIVE_FORMAT, ARCHIVE_VERSION, PILOT_ARCHIVE_FORMAT } from './game/archive-code.js';

export const gameReady = (async()=>{
const pilotMode = pilotOnly || new URLSearchParams(location.search).get('pool') === 'pilot' || document.documentElement.hasAttribute('data-pilot-edition');
if (pilotOnly) retireNeptuniaStorage(window);
if (pilotMode) installWorkIndex();
const characterCards = pilotMode ? [...legacyCards, ...pilotCards] : legacyCards;
const gameWorks = pilotMode ? [...legacyWorks, ...pilotWorks] : legacyWorks;
const groupNames = pilotMode ? {...legacyGroups, 动画:'动画', 游戏:'游戏', 漫画:'漫画', 轻小说:'轻小说'} : legacyGroups;
const { cardsById, worksById, cardsByWork, relatedWorks, searchCards } = createCatalog(characterCards, gameWorks, groupNames, pilotScores);
document.documentElement.classList.toggle('pilot-edition', pilotMode);
const olderEngine=typeof Array.prototype.findLast!=='function'||typeof Object.hasOwn!=='function';
// 只有旧原型需要人口模拟。首测开包和旧档都从同一张角色表取卡。
const legacy = pilotMode ? null : await import('./game/legacy-population.js');
const number = n => n.toLocaleString('zh-CN');
const calendar = year => year < 1 ? `公元前${1-year}年` : `公元${year}年`;
const personKey = person => person.card ? person.id : person.id + ':' + person.age;
function loadPerson(key) {
  const entry = cardsById.get(key);
  if (!entry) throw Error('未知角色卡');
  return cardPerson(entry);
}

/* ===================== presentation layer: art ===================== */
const byId = id => document.getElementById(id);
const TAU=Math.PI*2;
const hexRgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const mixHex=(a,b,t)=>{const x=hexRgb(a),y=hexRgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const rgba=(h,a)=>{const [r,g,b]=hexRgb(h);return `rgba(${r},${g},${b},${a})`;};

function spacedText(ctx,text,x,y,track){
  const chars=[...text],widths=chars.map(c=>ctx.measureText(c).width);
  let px=x-(widths.reduce((a,b)=>a+b,0)+track*(chars.length-1))/2;
  ctx.textAlign='left';
  chars.forEach((c,i)=>{ctx.fillText(c,px,y);px+=widths[i]+track;});
}
function paperTexture(strength){
  const c=document.createElement('canvas');c.width=c.height=180;
  const ctx=c.getContext('2d'),img=ctx.createImageData(180,180),rng=randomFor(20261112,0x5eed);
  for(let i=0;i<img.data.length;i+=4){const v=rng();img.data[i]=img.data[i+1]=img.data[i+2]=v<.5?70:255;img.data[i+3]=Math.floor(rng()*22*strength);}
  ctx.putImageData(img,0,0);
  ctx.lineCap='round';
  for(let i=0;i<220;i++){
    const x=rng()*180,y=rng()*180,a=rng()*TAU,l=3+rng()*9;
    ctx.strokeStyle=rng()<.5?`rgba(90,70,40,${.1*strength})`:`rgba(255,255,255,${.3*strength})`;ctx.lineWidth=.4+rng()*.5;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+Math.cos(a)*l*.5+rng()*2,y+Math.sin(a)*l*.5+rng()*2,x+Math.cos(a)*l,y+Math.sin(a)*l);ctx.stroke();
  }
  return c.toDataURL();
}
function drawCardBack(canvas){
  const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,u=w/100;
  paintSpace(ctx,w,h,13);
  ctx.strokeStyle='rgba(225,232,255,.85)';ctx.lineWidth=1.1*u;ctx.strokeRect(5*u,5*u,w-10*u,h-10*u);
  ctx.strokeStyle='rgba(205,215,255,.35)';ctx.lineWidth=.35*u;ctx.strokeRect(7.4*u,7.4*u,w-14.8*u,h-14.8*u);
  const g=ctx.createRadialGradient(w/2,h/2,w*.2,w/2,h/2,w*.38);g.addColorStop(0,'rgba(120,190,255,.6)');g.addColorStop(1,'rgba(120,190,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  paintEmblem(ctx,w/2,h/2,w*.25,'#e7caff');
}

/* ---------- portraits ---------- */
const SKIN_TONES=[['#f2d5bd','#dcb399'],['#eac4a4','#d0a184'],['#deb18b','#c18f70'],['#cf9e77','#b07d5e'],['#ba8865','#9c6b50'],['#a47556','#875a42'],['#8f5f47','#744939'],['#7a503d','#623d30'],['#6b4537','#55342c']];
const SKIN_RANGE={'东非':[4,9],'西非':[4,9],'北非':[2,7],'欧洲':[0,5],'东亚':[0,5],'南亚':[2,8],'东南亚':[2,8],'美洲':[1,8],'西亚':[1,7],'大洋洲':[2,9]};
const SCENES=[
  {sky:['#7f7fb4','#dfa39c','#f7d9b4'],disc:'#fff2d6',far:'#b58aa2',near:'#6f5b88'},
  {sky:['#7fadd0','#c4dde6','#f2ecd9'],disc:'#fffdf4',far:'#98b9bb',near:'#668d90'},
  {sky:['#6f5486','#dc8a5e','#f8d290'],disc:'#fff3c8',far:'#ae6552',near:'#66394f'},
  {sky:['#22244f','#7d5488','#eea588'],disc:'#ffdcc8',far:'#56467c',near:'#2c2a55'},
  {sky:['#0a0e2c','#1c2757','#465290'],disc:'#eef2ff',far:'#273063',near:'#131739',stars:true},
  {sky:['#96aaa8','#cbd4cb','#efe9da'],disc:'#ffffff',far:'#a3b3aa',near:'#788e87'},
  {sky:['#0d3945','#2c7b83','#c2e5d2'],disc:'#f4fff2',far:'#2a666d',near:'#143f49'},
];
const CLOTH=[['#8e3b46','#6c2934','#e6c79a'],['#2f4f6f','#213a54','#d8c08a'],['#3f6b5a','#2c4f43','#e9d7a8'],['#b8763a','#905827','#f3e1b6'],['#5b4a86','#433568','#e2cfee'],['#c9b99a','#a69577','#7a5a3a'],['#7d8a5a','#5f6b42','#efe3b8'],['#a24f3a','#7d3929','#f0d2a0'],['#3a3e47','#25282f','#c9ccd6'],['#e6dfd0','#c7beab','#8a6a3c'],['#5f7f96','#466276','#f1e6c8'],['#8a5a6e','#6a4154','#f0d6c0']];
const HAIR_DARK=['#1c1614','#2a1f1a','#231a18','#33241c','#161316'];
const HAIR_LIGHT=['#5a4032','#7a5638','#a07a4c','#c2a06a','#8a4226'];

// Pixel portraits: a tiny figure standing in a small isometric diorama of the place and time they lived. Every card is alive.
const PX_W=84,PX_H=44,ISO_OX=42,ISO_OY=-8;
const pxRgbCache=new Map();
const pxRgb=h=>{let v=pxRgbCache.get(h);if(!v){v=[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];pxRgbCache.set(h,v);}return v;};
const pxMix=(a,b,t)=>{const x=pxRgb(a),y=pxRgb(b);return '#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('');};
const pxPick=(r,list)=>list[Math.floor(r()*list.length)];
const isoX=(gx,gy)=>ISO_OX+(gx-gy)*4,isoY=(gx,gy,z=0)=>ISO_OY+(gx+gy)*2-z;
function pxBuffer(d,tint){
  const col=tint?c=>tint(c):c=>c;
  const B={d,
    raw(x,y,c){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=PX_W||y>=PX_H)return;const v=pxRgb(c),i=(y*PX_W+x)*4;d[i]=v[0];d[i+1]=v[1];d[i+2]=v[2];d[i+3]=255;},
    set(x,y,c){B.raw(x,y,col(c));},
    rect(x,y,w,h,c){for(let j=0;j<h;j++)for(let i=0;i<w;i++)B.set(x+i,y+j,c);},
    oval(cx,cy,rx,ry,c,c2){for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++)if((x/rx)**2+(y/ry)**2<=1.08)B.set(cx+x,cy+y,c2&&(x>rx*.25||y>ry*.45)?c2:c);},
    stamp(rows,x,y,pal){rows.forEach((row,j)=>{for(let i=0;i<row.length;i++){const ch=row[i];if(ch!=='.'&&pal[ch])B.set(x+i,y+j,pal[ch]);}});},
    shade(x,y,f){x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=PX_W||y>=PX_H)return;const i=(y*PX_W+x)*4;d[i]*=f;d[i+1]*=f;d[i+2]*=f;},
    shadow(cx,cy,rx){for(let x=-rx;x<=rx;x++){B.shade(cx+x,cy,.8);if(Math.abs(x)<rx-1)B.shade(cx+x,cy+1,.8);}},
    // A box standing on the grid: its top and the two faces turned to the viewer.
    box(gx,gy,w,d2,h,[top,left,right],z0=0,opt={}){
      const Lx=isoX(gx,gy+d2),Ly=isoY(gx,gy+d2),Bx=isoX(gx,gy),By=isoY(gx,gy),Rx=isoX(gx+w,gy),Fx=isoX(gx+w,gy+d2),Fy=isoY(gx+w,gy+d2);
      const lo=x=>Math.floor(x<Fx?Ly+(x-Lx+1)/2:Fy-(x-Fx)/2)-z0,up=x=>Math.floor(x<Bx?Ly-(x-Lx+1)/2:By+(x-Bx)/2)-z0;
      const x0=Math.round(Lx),x1=Math.round(Rx),rim=pxMix(top,'#ffffff',.22);
      for(let x=x0;x<x1;x++){
        const yb=lo(x)-h,yt=up(x)-h;
        for(let y=yt;y<yb;y++)B.set(x,y,y===yb-1&&h>0?rim:top);
        for(let y=yb;y<yb+h;y++)B.set(x,y,x<Fx?left:right);
        if(opt.crenel&&(x-x0)%2===0)B.set(x,yb-1,x<Fx?left:right);
      }
      if(h>1)for(let y=0;y<h;y++)B.set(Math.round(Fx)-1,lo(Math.round(Fx)-1)-1-y,pxMix(left,'#ffffff',.14));
      const fw=Math.round(Fx)-x0,rw=x1-Math.round(Fx);
      return {fw,rw,h,
        lf:(i,k,c,rawc)=>{const x=x0+i;(rawc?B.raw:B.set)(x,lo(x)-1-k,c);},
        rf:(i,k,c,rawc)=>{const x=Math.round(Fx)+i;(rawc?B.raw:B.set)(x,lo(x)-1-k,c);},
        topX:(Lx+Rx)/2,topY:(By+Fy)/2-z0-h};
    },
    // A hipped roof, cone or pyramid over a footprint: two visible slopes meeting at the apex.
    roof(gx,gy,w,d2,hh,[left,right],z0=0){
      const Lx=isoX(gx,gy+d2),Ly=isoY(gx,gy+d2)-z0,Rx=isoX(gx+w,gy),Ry=isoY(gx+w,gy)-z0,Fx=isoX(gx+w,gy+d2),Fy=isoY(gx+w,gy+d2)-z0;
      const Ax=isoX(gx+w/2,gy+d2/2),Ay=isoY(gx+w/2,gy+d2/2)-z0-hh;
      for(let x=Math.round(Lx);x<Math.round(Rx);x++){
        const yb=Math.floor(x<Fx?Ly+(x-Lx+1)/2:Fy-(x-Fx)/2);
        const yt=Math.round(x<Ax?Ly+(Ay-Ly)*(x-Lx)/(Ax-Lx||1):Ay+(Ry-Ay)*(x-Ax)/(Rx-Ax||1));
        for(let y=yt;y<yb;y++)B.set(x,y,x<Ax?(y===yt?pxMix(left,'#ffffff',.25):left):right);
      }
      return {x:Math.round(Ax),y:Math.round(Ay)};
    },
  };
  return B;
}
const PX_BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
// ground kinds: [tile, alternate tile, seam]
const PX_GROUND={
  g:['#8fd36a','#89cd64','#7cc058'],j:['#6cba5a','#66b454','#58a648'],y:['#dcc474','#d6be6e','#c4ac5c'],s:['#ecd49c','#e8cf96','#d8be84'],
  d:['#c8a070','#c39b6b','#b08a5c'],p:['#d4d0c8','#cecac2','#b8b4ac'],a:['#8c90a0','#888c9c','#7a7e8e'],t:['#e8dec8','#e2d8c0','#cfc2a8'],
  w:['#4aa8d8','#46a4d4','#3f98c8'],f:['#e8c860','#dcbc54','#c4a444'],r:['#8ed0a4','#86c89c','#6cb488'],n:['#f4f6fa','#eceff6','#d8dde8'],
  m:['#a8b888','#a2b282','#909f72'],k:['#b8b0a8','#b2aaa2','#9c948c'],
};
const pxF3=(top,c,k=.2)=>[top,c,pxMix(c,'#2a2440',k)];
const pxR2=(c,k=.22)=>[c,pxMix(c,'#2a2440',k)];
const PX_SPR={
  tree:['...ggg...','.gGGgggd.','gGGggggdd','gGgggggdd','ggggggddd','.ggggddd.','..dddDd..','....o....','....o....'],
  pine:['...G...','..gGd..','.ggGdd.','..gGd..','.ggGdd.','gggGddd','.ggGdd.','ggggddd','...o...'],
  cypress:['..G..','.gGd.','.gGd.','.gGd.','ggGdd','ggGdd','ggGdd','.gGd.','..o..'],
  palm:['.gg...gg.','gGGg.gGGg','..gGgGg..','.gg.o.gg.','g...o...g','....o....','...o.....','...o.....','...o.....','...o.....'],
  bamboo:['.g..G.','gG.gG.','.G..Gg','.G.gG.','gG..G.','.G..Gg','.G..G.','.G..G.','.G..G.','.G..G.'],
  acacia:['..ggGGggg...','gGGGGGGGGgd.','.ggggGggddd.','...o..o.....','....oo......','....o.......','....o.......'],
  baobab:['g.gg.gg.g','.gGgGgGg.','..o.o.o..','..ooooo..','...oOo...','...oOo...','...oOo...','..ooOoo..'],
  cactus:['..gG..','..gG.g','g.gG.g','g.gGgg','gggG..','..gG..','..gG..'],
  bush:['.gGg.','gGggd','gggdd'],
  rock:['.lll.','llrrd','lrrdd'],
  torii:['kkkkkkkkkkk','.rrrrrrrrr.','..r.....r..','.rrrrrrrrr.','..r.....r..','..r.....r..','..r.....r..','..r.....r..'],
  lamp:['.k.','yYy','.k.','.k.','.k.','.k.','.k.','.k.'],
  pole:['.kkkkk.','...k...','.kkkkk.','...k...','...k...','...k...','...k...','...k...','...k...','...k...'],
  llama:['w....','ww...','.w...','.wwww','.wwww','.w..w'],
  lantern:['.k.','rYr','rYr','.k.','.k.','.k.'],
  column:['www','.w.','.w.','.w.','.w.','www'],
  cow:['....kk','bwwwwb','bwbwwb','b....b'],
};
const PX_SPR_PAL={
  tree:{g:'#5fae4a',G:'#86d06a',d:'#3f8a3a',D:'#2f6a30',o:'#8a5a3a'},blossom:{g:'#ffa8c8',G:'#ffd0e0',d:'#e87aa8',D:'#c85a88',o:'#8a5a3a'},
  autumn:{g:'#e8923a',G:'#ffc054',d:'#c86a2a',D:'#a8501e',o:'#8a5a3a'},pine:{g:'#3f8a54',G:'#5aa86a',d:'#2a6a44',o:'#6a4a30'},
  cypress:{g:'#3f8a54',G:'#5aa86a',d:'#2a6a44',o:'#6a4a30'},palm:{g:'#3f9a4a',G:'#6cc45a',o:'#9a7a50'},bamboo:{g:'#7cc45a',G:'#5a9a44'},
  acacia:{g:'#6aa040',G:'#86ba4a',d:'#4a7a30',o:'#5a3a2a'},baobab:{g:'#5f9a3a',G:'#7cba4a',o:'#a88a68',O:'#8a6c4e'},cactus:{g:'#4a9a5a',G:'#6aba70'},
  bush:{g:'#5fae4a',G:'#86d06a',d:'#3f8a3a'},rock:{l:'#b4b4be',r:'#94949e',d:'#70707a'},torii:{k:'#3a2a2a',r:'#d8433a'},
  lamp:{k:'#3a3a44',y:'#3a3a44',Y:'#ffe08a'},pole:{k:'#5a4a40'},llama:{w:'#f4ecd8'},lantern:{k:'#5a4038',r:'#d8433a',Y:'#ffe08a'},column:{w:'#f4f0e6'},
  cow:{k:'#3a2a2a',b:'#6a4a3a',w:'#f4ecd8'},
};
// Scenery pieces. C: {T tinted buffer, r rng, anim, lit, dark}; gx,gy: back corner of a 3x3 plot (or the cell, for small pieces).
const PX_OBJ={
  sprite(C,gx,gy,name,palName){const rows=PX_SPR[name],x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5);
    C.T.shadow(x,y,Math.min(4,rows[0].length>>1));C.T.stamp(rows,x-(rows[0].length>>1),y-rows.length+1,PX_SPR_PAL[palName||name]);
    if(name==='lamp'||name==='lantern'){const ly=y-rows.length+2;if(C.dark>.2){C.T.raw(x,ly,'#fff6c0');for(const [dx,dy] of[[-2,0],[2,0],[0,-1],[-1,1],[1,1]])C.T.shade(x+dx,ly+dy,1.25);}}
  },
  windows(C,b,rowsK,o={}){const glass=C.dark>.2?null:(o.glass||'#5a7aa8');
    for(const k of rowsK){for(let i=1+(o.off||0);i<b.fw-1;i+=o.step||3){const lit=C.r()<(C.dark>.2?.7:0);b.lf(i,k,lit?'#ffe08a':glass||'#3a4468',lit);}
      for(let i=1;i<b.rw-1;i+=o.step||3){const lit=C.r()<(C.dark>.2?.6:0);b.rf(i,k,lit?'#f0c868':pxMix(glass||'#3a4468','#2a2440',.25),lit);}}},
  door(C,b,i,h=3,c='#5a3828'){for(let k=0;k<h;k++){b.lf(i,k,c);b.lf(i+1,k,c);}},
  smoke(C,x,y){C.anim.push((B,t)=>{for(let k=0;k<4;k++){const a=(t*.35+k/4)%1;const px=x+Math.round(Math.sin(a*5+k*2)*1.6+a*2),py=y-Math.round(a*9);B.raw(px,py,a<.5?'#e8e8f0':'#d0d0dc');if(a>.35)B.raw(px+1,py,'#dcdce6');if(a>.6)B.raw(px,py-1,'#d0d0dc');}});},
  fire(C,gx,gy){const x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5);C.T.rect(x-2,y,5,1,'#6a4a30');C.T.set(x-1,y+1,'#5a3a28');C.T.set(x+1,y+1,'#5a3a28');
    C.anim.push((B,t)=>{const f=Math.floor(t*6)%3;B.stamp([['.r.','ryr','ryr'],['r..','ryr','ryy'],['..r','ryr','yyr']][f],x-1,y-3,{r:'#ff7a3a',y:'#ffd866'});if(f===1)B.raw(x,y-4,'#ffb04a');
      const a=(t*.5)%1;B.raw(x+Math.round(Math.sin(a*7)*2),y-4-Math.round(a*7),a<.5?'#ffd866':'#c8c8d0');});
    if(C.dark>.1)for(let dy=-1;dy<=3;dy++)for(let dx=-5;dx<=5;dx++)if(Math.abs(dx)+Math.abs(dy*2)<7)C.T.shade(x+dx,y+dy,1.22);},
  flag(C,x,y,c){C.T.rect(x,y,1,5,'#5a4a4a');C.anim.push((B,t)=>{const f=Math.floor(t*4)%2;B.raw(x+1,y,c);B.raw(x+2,y+(f?0:1),c);B.raw(x+3,y+(f?1:0),c);B.raw(x+1,y+1,c);B.raw(x+2,y+(f?1:2),pxMix(c,'#000000',.15));});},
  eastHouse(C,gx,gy,o={}){const wall=o.wall||'#f2e8d4',roof=o.roof||'#565a6c',post=o.post||'#b8433a';
    C.T.box(gx-.15,gy+.35,3.3,2.3,1,pxF3('#d8d0c0','#c4bcac'));
    const b=C.T.box(gx,gy+.5,3,2,5,pxF3(wall,wall,.14),1);
    for(const i of[0,b.fw-1])for(let k=0;k<5;k++)b.lf(i,k,post);for(let k=0;k<5;k++)b.rf(b.rw-1,k,pxMix(post,'#2a2440',.2));
    PX_OBJ.door(C,b,5,3,'#6a4030');b.lf(2,2,C.dark>.2?'#ffe08a':'#8a6a50',C.dark>.2);b.lf(9,2,C.dark>.2?'#ffe08a':'#8a6a50',C.dark>.2);b.rf(3,2,'#7a5a44');
    const a=C.T.roof(gx-.45,gy+.05,3.9,2.9,5,pxR2(roof),6);C.T.set(a.x,a.y-1,o.tip||'#c9a04a');
    C.T.set(isoX(gx-.45,gy+2.95),isoY(gx-.45,gy+2.95)-7,roof);C.T.set(isoX(gx+3.45,gy+.05)-1,isoY(gx+3.45,gy+.05)-7,pxMix(roof,'#2a2440',.22));},
  pagoda(C,gx,gy,o={}){const wall=o.wall||'#f2e8d4',roof=o.roof||'#565a6c';let z=0;const cx=gx+1.5,cy=gy+1.5;
    C.T.box(cx-1.4,cy-1.4,2.8,2.8,1,pxF3('#d8d0c0','#c4bcac'));z=1;
    for(let k=0;k<3;k++){const s=2.1-k*.45;const b=C.T.box(cx-s/2,cy-s/2,s,s,3,pxF3(wall,wall,.14),z);b.lf(b.fw>>1,0,'#b8433a');b.lf(b.fw>>1,1,'#b8433a');
      const a=C.T.roof(cx-s/2-.4,cy-s/2-.4,s+.8,s+.8,2,pxR2(roof),z+3);z+=4;if(k===2){C.T.set(a.x,a.y-1,'#c9a04a');C.T.set(a.x,a.y-2,'#c9a04a');}}},
  torii(C,gx,gy){PX_OBJ.sprite(C,gx+1,gy+1.6,'torii');},
  cottage(C,gx,gy,o={}){const wall=o.wall||'#f0e4cc',roof=o.roof||'#c9a05a';
    const b=C.T.box(gx+.5,gy+.5,2,2,4,pxF3(wall,wall,.16));
    if(o.timber!==false){for(let k=0;k<4;k++){b.lf(0,k,'#7a5a3a');b.lf(b.fw-1,k,'#7a5a3a');}for(let i=0;i<b.fw;i++)b.lf(i,3,'#7a5a3a');}
    PX_OBJ.door(C,b,3,3);b.lf(6,2,C.dark>.2?'#ffe08a':'#6a8ab0',C.dark>.2);b.rf(3,2,'#5a6a8a');
    C.T.roof(gx+.2,gy+.2,2.6,2.6,5,pxR2(roof),4);
    if(o.chimney!==false){const cx=isoX(gx+2,gy+1.2),cy=isoY(gx+2,gy+1.2)-7;C.T.rect(cx,cy,1,3,'#8a6a5a');PX_OBJ.smoke(C,cx,cy-1);}},
  brickHouse(C,gx,gy,o={}){const wall=o.wall||'#c8785a';
    const b=C.T.box(gx+.5,gy+.5,2,2,8,pxF3(wall,wall,.2));PX_OBJ.windows(C,b,[2,5],{step:2});PX_OBJ.door(C,b,3,3,'#4a3428');
    C.T.roof(gx+.3,gy+.3,2.4,2.4,3,pxR2(o.roof||'#5a5058'),8);
    const cx=isoX(gx+2.1,gy+1.1),cy=isoY(gx+2.1,gy+1.1)-11;C.T.rect(cx,cy,1,3,'#7a5248');PX_OBJ.smoke(C,cx,cy-1);},
  rowHouse(C,gx,gy,o={}){for(let k=0;k<3;k++){const wall=k%2?'#b8644a':'#c8805e';
      const b=C.T.box(gx+k,gy+.6,1,1.8,7+k%2,pxF3('#5a5058',wall,.2));PX_OBJ.windows(C,b,[2,5],{step:2});b.lf(1,0,'#4a3428');b.lf(1,1,'#4a3428');}
    const cx=isoX(gx+1.5,gy+1),cy=isoY(gx+1.5,gy+1)-11;C.T.rect(cx,cy,1,3,'#7a5248');PX_OBJ.smoke(C,cx,cy-1);},
  mudHouse(C,gx,gy,o={}){const wall=o.wall||'#dcc098';
    const b=C.T.box(gx+.4,gy+.4,2.2,2.2,5,pxF3(pxMix(wall,'#ffffff',.12),wall,.16));PX_OBJ.door(C,b,3,3,'#4a3020');b.lf(7,3,'#4a3020');b.rf(3,3,'#3a2418');b.rf(6,3,'#3a2418');
    C.T.box(gx+.4,gy+.4,2.2,2.2,1,pxF3(pxMix(wall,'#ffffff',.12),pxMix(wall,'#ffffff',.06),.12),5,{crenel:o.crenel});
    if(C.r()<.6){const b2=C.T.box(gx+.5,gy+.5,1.1,1.1,3,pxF3(pxMix(wall,'#ffffff',.12),wall,.16),6);b2.lf(2,1,'#4a3020');}
    if(o.awning){C.T.box(gx+.2,gy+2.6,1.4,.6,1,pxF3(o.awning,o.awning,.2),4);}},
  hut(C,gx,gy,o={}){const wall=o.wall||'#b88a5a';const b=C.T.box(gx+.85,gy+.85,1.5,1.5,3,pxF3(wall,wall,.2));b.lf(2,0,'#3a2418');b.lf(2,1,'#3a2418');b.lf(3,0,'#3a2418');b.lf(3,1,'#3a2418');
    C.T.roof(gx+.4,gy+.4,2.4,2.4,6,pxR2(o.roof||'#e0b85a',.2),3);},
  stilt(C,gx,gy,o={}){for(const [px,py] of[[.6,2.4],[2.4,2.4],[2.4,.6]]){const x=isoX(gx+px,gy+py),y=isoY(gx+px,gy+py);C.T.rect(x,y-4,1,4,'#6a4a30');}
    const b=C.T.box(gx+.5,gy+.5,2,2,3,pxF3('#b8845a','#a8744a',.2),4);b.lf(3,0,'#4a3020');b.lf(3,1,'#4a3020');b.lf(6,1,'#4a3020');
    C.T.roof(gx+.1,gy+.1,2.8,2.8,6,pxR2('#c9a05a',.2),7);
    {const x=isoX(gx+1,gy+2.5),y=isoY(gx+1,gy+2.5);for(let k=0;k<4;k++)C.T.set(x-k,y-4+k,'#7a5a3a');}},
  tent(C,gx,gy,o={}){const c=o.c||'#c9a878';const a=C.T.roof(gx+.5,gy+.5,2,2,7,pxR2(c,.2));const x=isoX(gx+1.5,gy+2.5),y=isoY(gx+1.5,gy+2.5);
    C.T.set(a.x,a.y-1,'#6a4a30');C.T.set(a.x-1,a.y-2,'#6a4a30');C.T.set(a.x+1,a.y-2,'#6a4a30');for(let k=0;k<3;k++){C.T.set(x-3,y-2-k,'#4a3428');if(k<2)C.T.set(x-2,y-2-k,'#4a3428');}
    if(o.stripe)for(let k=1;k<6;k+=2)C.T.set(a.x-k,a.y+k+1,o.stripe);},
  cave(C,gx,gy){const rock=pxF3('#a8a4b0','#8c8894',.2);const b=C.T.box(gx,gy,3,3,6,rock);C.T.box(gx+.4,gy+.3,2.1,2.1,4,pxF3('#b4b0bc','#98949f',.2),6);C.T.box(gx+.9,gy+.7,1,1,3,pxF3('#bcb8c4','#a09ca8',.2),10);
    for(let i=3;i<8;i++)for(let k=0;k<(i===3||i===7?3:4);k++)b.lf(i,k,'#2a2430');
    for(const [i,k] of[[1,4],[9,3],[10,1]])b.lf(i,k,'#78747f');b.rf(4,3,'#5f5b66');b.rf(8,2,'#5f5b66');},
  hill(C,gx,gy,o={}){const top=o.top||'#8fd36a',side=o.side||'#9a7a54';
    C.T.box(gx,gy,3,3,4,pxF3(top,side,.2));C.T.box(gx+.5,gy+.4,2,2,4,pxF3(top,side,.2),4);C.T.box(gx+1,gy+.8,1,1,3,pxF3(o.cap||top,o.capSide||side,.2),8);
    if(o.tree){PX_OBJ.sprite(C,gx+2.2,gy+2.2,o.tree==='pine'?'pine':'tree',o.tree);}},
  peak(C,gx,gy,o={}){const c=o.c||'#8a94b0';C.T.roof(gx-.5,gy-.5,4,4,o.h||19,pxR2(c,.22));const k=4*5/(o.h||19);C.T.roof(gx+1.5-k/2,gy+1.5-k/2,k,k,5,pxR2('#ffffff',.1),(o.h||19)-5);},
  pyramid(C,gx,gy,o={}){const s=o.s||4;C.T.roof(gx,gy,s,s,s*3.3,pxR2(o.c||'#ecc880',.2));if(s>3){const cx=isoX(gx+s/2,gy+s/2);for(let k=3;k<s*3;k+=3)C.T.set(cx-k*.6,isoY(gx+s/2,gy+s/2)-s*3.3+k+2,'#d8b468');}},
  ziggurat(C,gx,gy,o={}){const c=o.c||'#d4a86a',cs=[c,pxMix(c,'#ffffff',.1),pxMix(c,'#ffffff',.18)];let z=0;
    for(let k=0;k<3;k++){const s=4-k*1.1,off=k*.55;const b=C.T.box(gx+off,gy+off,s,s,3,pxF3(pxMix(cs[k],'#ffffff',.15),cs[k],.2),z);for(let q=0;q<3;q++){b.lf((b.fw>>1)-1,q,'#f0d8a8');b.lf(b.fw>>1,q,'#f0d8a8');}z+=3;}
    const t=C.T.box(gx+1.6,gy+1.6,.8,.8,3,pxF3('#8ab8d8','#6a98c0',.2),z);t.lf(1,0,'#3a2a2a');t.lf(1,1,'#3a2a2a');},
  stepPyramid(C,gx,gy){let z=0;for(let k=0;k<4;k++){const s=4-k*.85,off=k*.425;const c=k%2?'#a4a894':'#b0b4a0';const b=C.T.box(gx+off,gy+off,s,s,3,pxF3(pxMix(c,'#ffffff',.14),c,.22),z);for(let q=0;q<3;q++){b.lf((b.fw>>1)-1,q,'#d4d8c4');b.lf(b.fw>>1,q,'#d4d8c4');}z+=3;}
    const t=C.T.box(gx+1.55,gy+1.55,.9,.9,3,pxF3('#c8584a','#b8483c',.2),z);t.lf(1,0,'#2a2420');t.lf(1,1,'#2a2420');t.lf(2,0,'#2a2420');},
  temple(C,gx,gy,o={}){C.T.box(gx-.1,gy+.3,3.2,2.4,1,pxF3('#ece6d8','#d8d2c4',.14));C.T.box(gx+.05,gy+.45,2.9,2.1,1,pxF3('#f4f0e6','#e0dace',.14),1);
    const b=C.T.box(gx+.3,gy+.7,2.4,1.6,6,pxF3('#f4f0e6','#b8b0a0',.2),2);
    for(let i=0;i<b.fw;i++)if(i%3===0)for(let k=0;k<6;k++)b.lf(i,k,'#fbf8f0');for(let i=0;i<b.rw;i++)if(i%3===0)for(let k=0;k<6;k++)b.rf(i,k,'#dcd6c8');
    C.T.box(gx+.2,gy+.6,2.6,1.8,1,pxF3('#f4f0e6','#ece6d8',.14),8);C.T.roof(gx+.2,gy+.6,2.6,1.8,3,pxR2(o.roof||'#e8e2d4',.16),9);},
  church(C,gx,gy,o={}){const wall=o.wall||'#e4dccc',roof=o.roof||'#7a5a4a';
    const b=C.T.box(gx+.3,gy+.8,2.4,1.6,6,pxF3(wall,wall,.16));for(const i of[2,5,8]){b.lf(i,2,C.dark>.2?'#ffe08a':'#6a8ab0',C.dark>.2);b.lf(i,3,C.dark>.2?'#ffe08a':'#6a8ab0',C.dark>.2);}
    C.T.roof(gx+.1,gy+.6,2.8,2,4,pxR2(roof),6);
    const t=C.T.box(gx+.3,gy+1.4,1,1,12,pxF3(wall,wall,.16));t.lf(1,0,'#4a3428');t.lf(1,1,'#4a3428');t.lf(2,0,'#4a3428');t.lf(2,1,'#4a3428');t.lf(2,8,'#4a3428');t.lf(1,8,'#4a3428');
    const a=C.T.roof(gx+.15,gy+1.25,1.3,1.3,7,pxR2(roof),12);C.T.set(a.x,a.y-1,'#c9a04a');C.T.set(a.x,a.y-2,'#c9a04a');C.T.set(a.x-1,a.y-2,'#c9a04a');C.T.set(a.x+1,a.y-2,'#c9a04a');C.T.set(a.x,a.y-3,'#c9a04a');},
  castle(C,gx,gy,o={}){const st=o.c||'#b4b0ac';const b=C.T.box(gx,gy+.3,3,2.7,6,pxF3(pxMix(st,'#ffffff',.12),st,.2),0,{crenel:true});
    for(let k=0;k<4;k++){b.lf(5,k,'#3a2a24');b.lf(6,k,'#3a2a24');}b.lf(4,0,'#3a2a24');b.lf(4,1,'#3a2a24');b.lf(7,0,'#3a2a24');b.lf(7,1,'#3a2a24');b.lf(2,3,'#4a4450');b.lf(10,3,'#4a4450');b.rf(3,3,'#3a3440');b.rf(7,3,'#3a3440');
    const k2=C.T.box(gx+.9,gy+.9,1.3,1.3,13,pxF3(pxMix(st,'#ffffff',.18),pxMix(st,'#ffffff',.06),.2),0,{crenel:true});k2.lf(2,9,'#4a4450');k2.rf(2,9,'#3a3440');
    const t=C.T.box(gx-.1,gy+2.3,.9,.9,9,pxF3(pxMix(st,'#ffffff',.18),pxMix(st,'#ffffff',.06),.2),0,{crenel:true});t.lf(1,6,'#4a4450');
    PX_OBJ.flag(C,Math.round(k2.topX),Math.round(k2.topY)-6,o.flag||'#d8433a');},
  mosque(C,gx,gy,o={}){const wall=o.wall||'#ecdcb8',dome=o.dome||'#4aa8b8';
    const b=C.T.box(gx+.3,gy+.3,2.4,2.4,5,pxF3(pxMix(wall,'#ffffff',.14),wall,.16));for(let k=0;k<4;k++){b.lf(4,k,'#5a4030');b.lf(5,k,'#5a4030');}b.lf(3,0,'#5a4030');b.lf(3,1,'#5a4030');b.lf(3,2,'#5a4030');b.lf(6,0,'#5a4030');b.lf(6,1,'#5a4030');b.lf(6,2,'#5a4030');b.lf(1,3,'#4a6a8a');b.lf(8,3,'#4a6a8a');b.rf(3,3,'#3a5a7a');b.rf(6,3,'#3a5a7a');
    C.T.oval(Math.round(b.topX),Math.round(b.topY)-2,4,4,dome,pxMix(dome,'#2a2440',.22));C.T.set(Math.round(b.topX)-1,Math.round(b.topY)-5,pxMix(dome,'#ffffff',.4));C.T.rect(Math.round(b.topX),Math.round(b.topY)-8,1,2,'#e8c048');
    if(o.minaret!==false){const m=C.T.box(gx+2.5,gy+2.5,.6,.6,14,pxF3(pxMix(wall,'#ffffff',.14),wall,.16));const a=C.T.roof(gx+2.35,gy+2.35,.9,.9,3,pxR2(dome),14);C.T.set(a.x,a.y-1,'#e8c048');m.lf(1,10,'#5a4030');}},
  shikhara(C,gx,gy,o={}){const c=o.c||'#d8a070';const b=C.T.box(gx+.3,gy+.3,2.4,2.4,4,pxF3(pxMix(c,'#ffffff',.14),c,.2));for(let k=0;k<3;k++){b.lf(4,k,'#4a2a1c');b.lf(5,k,'#4a2a1c');}
    let z=4;for(let k=0;k<5;k++){const s=1.9-k*.33;C.T.box(gx+1.5-s/2,gy+1.5-s/2,s,s,2,pxF3(pxMix(c,'#ffffff',.2),k%2?c:pxMix(c,'#ffffff',.1),.2),z);z+=2;}
    const x=isoX(gx+1.5,gy+1.5),y=isoY(gx+1.5,gy+1.5)-z;C.T.rect(x-1,y-1,2,1,'#e8c048');C.T.set(x,y-2,'#e8c048');},
  stupa(C,gx,gy){const b=C.T.box(gx+.3,gy+.3,2.4,2.4,2,pxF3('#fbf7ee','#e8e2d4',.14));C.T.box(gx+.7,gy+.7,1.6,1.6,1,pxF3('#fbf7ee','#e8e2d4',.14),2);
    const x=Math.round(b.topX),y=Math.round(b.topY);C.T.oval(x,y-3,4,3,'#fbf7ee','#dcd6c8');C.T.rect(x-1,y-8,2,2,'#e8e2d4');for(let k=0;k<4;k++)C.T.set(x,y-9-k,'#e8c048');},
  factory(C,gx,gy,o={}){const wall=o.wall||'#9a6a5a';const b=C.T.box(gx,gy+.5,3,2,6,pxF3('#6a6068',wall,.2));PX_OBJ.windows(C,b,[2,3],{step:3});PX_OBJ.door(C,b,5,2,'#3a2a2a');
    for(let k=0;k<3;k++)C.T.roof(gx+k,gy+.5,1,2,2,['#7a7078','#5a5058'],6);
    const ch=C.T.box(gx+2.2,gy+.7,.6,.6,15,pxF3('#8a5a4c','#8a5a4c',.2));ch.lf(0,13,'#d8d0c8');ch.lf(1,13,'#d8d0c8');ch.rf(0,13,'#b8b0a8');ch.rf(1,13,'#b8b0a8');PX_OBJ.smoke(C,Math.round(ch.topX),Math.round(ch.topY)-1);},
  apartment(C,gx,gy,o={}){const wall=o.wall||'#e8e0d8';const b=C.T.box(gx+.4,gy+.4,2.2,2.2,o.h||15,pxF3('#a89a94',wall,.16));PX_OBJ.windows(C,b,[2,5,8,11].filter(k=>k<(o.h||15)-1),{step:2,glass:'#6aa8d8'});PX_OBJ.door(C,b,4,2,'#5a4a4a');
    C.T.box(gx+1,gy+1,.6,.6,2,pxF3('#b8aaa4','#988a84',.2),o.h||15);},
  tower(C,gx,gy,o={}){const h=o.h||22,c=o.c||'#7a9ac8';const b=C.T.box(gx+.5,gy+.5,2,2,h,pxF3(pxMix(c,'#ffffff',.3),c,.24));
    for(let k=1;k<h-1;k+=2){for(let i=0;i<b.fw;i++){const lit=C.dark>.2&&C.r()<.45;b.lf(i,k,lit?'#ffe9a8':pxMix(c,'#ffffff',i%3?.28:.5),lit);}for(let i=0;i<b.rw;i++){const lit=C.dark>.2&&C.r()<.35;b.rf(i,k,lit?'#f0c868':pxMix(c,'#1a2040',i%3?.1:.28),lit);}}
    const x=Math.round(b.topX),y=Math.round(b.topY);C.T.rect(x,y-4,1,4,'#5a5a68');C.anim.push((B,t)=>{if(Math.floor(t*1.2)%2)B.raw(x,y-5,'#ff5a5a');});},
  farmhouse(C,gx,gy,o={}){const b=C.T.box(gx+.5,gy+.5,2,2,4,pxF3('#f8f4ec','#f0ece4',.16));PX_OBJ.door(C,b,3,3,'#6a4a30');b.lf(6,2,C.dark>.2?'#ffe08a':'#6aa8d8',C.dark>.2);b.rf(3,2,'#5a8ab8');
    C.T.roof(gx+.25,gy+.25,2.5,2.5,5,pxR2(o.roof||'#c8544a'),4);const cx=isoX(gx+2,gy+1.2),cy=isoY(gx+2,gy+1.2)-7;C.T.rect(cx,cy,1,3,'#8a6a5a');PX_OBJ.smoke(C,cx,cy-1);},
  barn(C,gx,gy){const b=C.T.box(gx+.4,gy+.6,2.2,1.8,5,pxF3('#b8483c','#b8483c',.22));for(let k=0;k<4;k++){b.lf(3,k,'#f4ecd8');b.lf(6,k,'#f4ecd8');}for(let i=3;i<7;i++)b.lf(i,3,'#f4ecd8');b.lf(4,0,'#6a2a24');b.lf(5,0,'#6a2a24');b.lf(4,1,'#6a2a24');b.lf(5,1,'#6a2a24');
    C.T.roof(gx+.2,gy+.4,2.6,2.2,4,pxR2('#6a6470'),5);
    const s=C.T.box(gx+2.5,gy+2.3,.7,.7,9,pxF3('#d8dce4','#c4c8d4',.2));C.T.oval(Math.round(s.topX),Math.round(s.topY)-1,1,1,'#e4e8f0','#b4b8c4');},
  windmill(C,gx,gy,o={}){const b=C.T.box(gx+1,gy+1,1.2,1.2,9,pxF3('#f4ecdc','#ece4d4',.18));b.lf(2,0,'#5a3828');b.lf(2,1,'#5a3828');b.lf(2,5,'#5a6a8a');C.T.roof(gx+.85,gy+.85,1.5,1.5,3,pxR2('#8a5a4a'),9);
    const x=isoX(gx+1,gy+2.2)+2,y=isoY(gx+1,gy+2.2)-9;
    C.anim.push((B,t)=>{const f=Math.floor(t*3)%4,c='#6a4a30',s='#f4ecd8';const arms=[[[1,0],[0,1],[-1,0],[0,-1]],[[1,1],[-1,1],[-1,-1],[1,-1]]][f%2];
      for(const [dx,dy] of arms)for(let k=1;k<=4;k++){B.raw(x+dx*k,y+dy*k*(dx&&dy?1:1),c);if(k>1)B.raw(x+dx*k+(dy?1:0)*(dx?0:1),y+dy*k+(dx?1:0)*(dy?0:1),s);}B.raw(x,y,'#3a2a2a');});},
  moai(C,gx,gy){const b=C.T.box(gx+.3,gy+.3,.8,.8,9,pxF3('#8c8c94','#7a7a84',.24));for(let i=0;i<b.fw;i++)b.lf(i,6,'#4a4a54');b.lf(2,5,'#4a4a54');b.lf(2,4,'#94949c');b.lf(1,2,'#4a4a54');b.lf(2,2,'#4a4a54');C.T.box(gx+.25,gy+.25,.9,.9,1,pxF3('#a0584a','#904838',.2),9);},
  obelisk(C,gx,gy){C.T.box(gx+.1,gy+.1,.8,.8,1,pxF3('#e0c890','#c8b078',.2));const b=C.T.box(gx+.3,gy+.3,.45,.45,12,pxF3('#f0d8a0','#e0c488',.22),1);C.T.roof(gx+.3,gy+.3,.45,.45,2,pxR2('#e8c048'),13);for(const k of[3,6,9])b.lf(0,k,'#b89858');},
  sphinx(C,gx,gy){C.T.box(gx,gy+.3,2,.9,2,pxF3('#e8c880','#d8b468',.2));const h=C.T.box(gx,gy+.9,.8,.6,5,pxF3('#f0d090','#e0bc74',.2));h.lf(1,3,'#5a4030');C.T.box(gx-.05,gy+.85,.9,.7,1,pxF3('#e8b830','#4a6ab8',.2),5);},
  ruins(C,gx,gy){for(const [dx,dy,h] of[[0,.6,7],[.9,.6,4],[1.8,.6,6]]){C.T.box(gx+dx,gy+dy,.5,.5,h,pxF3('#f4f0e6','#e4dfd2',.18));}C.T.box(gx,gy+.6,1.4,.5,1,pxF3('#f4f0e6','#e4dfd2',.18),7);},
  well(C,gx,gy){const b=C.T.box(gx+.15,gy+.15,.7,.7,2,pxF3('#3a5a8a','#a8a4a0',.2));C.T.rect(Math.round(b.topX)-2,Math.round(b.topY)-4,1,4,'#6a4a30');C.T.rect(Math.round(b.topX)+2,Math.round(b.topY)-4,1,4,'#6a4a30');C.T.rect(Math.round(b.topX)-2,Math.round(b.topY)-5,5,1,'#8a5a3a');},
  haystack(C,gx,gy){C.T.shadow(isoX(gx+.5,gy+.5),isoY(gx+.5,gy+.5)+1,3);C.T.roof(gx,gy,1,1,4,pxR2('#f0d070',.18));},
  stall(C,gx,gy,o={}){const b=C.T.box(gx+.1,gy+.2,.9,.6,2,pxF3('#b8845a','#a8744a',.2));b.lf(1,1,'#e85a5a');b.lf(2,1,'#f0b83a');
    const x0=isoX(gx+.1,gy+.8),y0=isoY(gx+.1,gy+.8);C.T.rect(x0,y0-5,1,5,'#6a4a30');C.T.rect(isoX(gx+1,gy+.8)-1,isoY(gx+1,gy+.8)-5,1,5,'#6a4a30');
    const c=o.c||pxPick(C.r,['#d8433a','#4a8ad8','#e8a030']);const t=C.T.box(gx-.1,gy,1.3,1,1,pxF3(c,'#fbf7ee',.1),5);for(let i=0;i<t.fw;i+=2)t.lf(i,0,c);},
  boat(C,gx,gy,o={}){const x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5),sail=o.sail||'#f4f0e6';
    C.anim.push((B,t)=>{const b=Math.floor(t*1.5+gx)%2;B.stamp(['....m..','...sm..','..ssm..','.sssm..','....m..','hhhhhhh','.hhhhh.'],x-3,y-6+b,{m:'#6a4a30',s:sail,h:'#8a5a3a'});B.raw(x-4,y+1,'#a8d8f0');B.raw(x+4,y+1,'#a8d8f0');});},
  wall(C,gx,gy,o={}){for(let i=0;i<o.n;i++){const tower=i%4===1;C.T.box(gx+i,gy,1,.7,tower?6:4,pxF3('#c8b89a','#b8a88a',.2),0,{crenel:true});}},
  fence(C,gx,gy,o={}){for(let i=0;i<o.n;i++){const x=isoX(gx+i+.5,gy),y=isoY(gx+i+.5,gy);C.T.rect(x,y-2,1,2,'#a87a4a');C.T.set(x+1,y-1,'#c49a6a');C.T.set(x+2,y,'#c49a6a');C.T.set(x-1,y-2,'#c49a6a');}},
  flowers(C,gx,gy){const x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5);for(let k=0;k<3;k++){const dx=Math.floor(C.r()*7)-3,dy=Math.floor(C.r()*3)-1;C.T.set(x+dx,y+dy,pxPick(C.r,['#ffffff','#ff9ab8','#ffe066','#ff7a6a']));C.T.set(x+dx,y+dy+1,'#4f9e38');}},
  reeds(C,gx,gy){const x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5);for(const dx of[-2,0,2]){C.T.rect(x+dx,y-3,1,3,'#5a9a44');C.T.set(x+dx,y-4,'#8a5a3a');}},
  lotus(C,gx,gy){const x=isoX(gx+.5,gy+.5),y=isoY(gx+.5,gy+.5);C.T.rect(x-1,y,3,1,'#5aae5a');C.T.set(x,y-1,'#ffa8c8');C.T.rect(x+3,y+1,2,1,'#5aae5a');},
};
for(const name of ['tree','pine','cypress','palm','bamboo','acacia','baobab','cactus','bush','rock','lamp','pole','llama','lantern','column','cow'])PX_OBJ[name]=(C,gx,gy)=>PX_OBJ.sprite(C,gx,gy,name);
PX_OBJ.blossom=(C,gx,gy)=>PX_OBJ.sprite(C,gx,gy,'tree','blossom');PX_OBJ.autumn=(C,gx,gy)=>PX_OBJ.sprite(C,gx,gy,'tree','autumn');
function pxCulture(p){
  if(p.id===CHIANG_ID&&p.year>=1912)return 'republic';
  const k=p.profile,y=p.year,c=p.historical?.country;
  if(y>=1945)return /农|牧|渔|采集|猎/.test(p.role||'')?'modernRural':'modern';
  if(k==='early'||y<-8000)return 'stone';
  if(c==='KR'||c==='KP'||k==='korea')return 'korea';
  if(k==='eastafrica')return 'eastafrica';
  if(k==='vietnam'||k==='thai'||k==='filipino')return 'seasia';
  if(k==='southasiaMuslim')return 'india';
  if(k==='turkish')return y>=1450&&y<1923?'ottoman':'arab';
  if(c==='JP'||k==='japan')return y>=1890?'interwar':'japan';
  if(k==='chinaEarly'||k==='chinaImperial'||k==='chinaModern')return y>=1912?'republic':y>=1645?'qing':'china';
  if(k==='india'||k==='tamil')return 'india';
  if(k==='southeast'||k==='indoModern')return 'seasia';
  if(k==='westAncient')return 'mesopotamia';
  if(k==='iran'||k==='persian')return 'persia';
  if(k==='west')return y>=1450&&y<1923?'ottoman':'arab';
  if(k==='swahili')return 'swahili';
  if(k==='africa')return p.region==='东非'?'eastafrica':'westafrica';
  if(k==='egypt')return 'egypt';
  if(k==='nileLate')return y<400?'classical':'arab';
  if(k==='mediterranean')return y<500?'classical':'medieval';
  if(k==='americaEarly')return 'mesoamerica';
  if(k==='andes')return 'andes';
  if(k==='ocean')return 'oceania';
  return y<1500?'medieval':y<1690?'renaissance':y<1800?'georgian':y<1914?'victorian':'interwar';
}
// ---- figures: half templates, mirrored. k outline, h/H hair, s skin, e eye, p cheek, a/A headwear, c/C cloth, d trim, t legs, o shoes ----
const PX_HEADS={
  short:['.....','..kkk','.khhh','khhHh','khhhh','khsss','ksses','kpsss','.ksss'],
  crop:['.....','..kkk','.khhh','khHhh','khsss','kssss','ksses','kpsss','.ksss'],
  bald:['.....','..kkk','.ksss','kssss','kssss','kssss','ksses','kpsss','.ksss'],
  topknot:['....k','...kh','..kkh','.khhh','khhHh','khsss','ksses','kpsss','.ksss'],
  bun:['...kk','..khh','.kkhh','.khhh','khhHh','khsss','ksses','kpsss','.ksss'],
  long:['.....','..kkk','.khhh','khHhh','khhhh','khhss','khses','khpss','khkss'],
  bob:['.....','..kkk','.khhh','khHhh','khhhh','khhss','khses','khpss','.kkss'],
  afro:['.kkkk','khhhh','khhhh','khhHh','khhhh','khsss','ksses','kpsss','.ksss'],
  tails:['.....','..kkk','kkhhh','khHhh','khhhh','khsss','kkses','khpss','khkss'],
  scarf:['.....','..kkk','.kaaa','kaaAa','kaaaa','kasss','kases','kapss','kakss'],
  turban:['..kkk','.kaaa','kaaAa','kaaaa','kkaaa','khsss','ksses','kpsss','.ksss'],
  helmet:['....k','..kka','.kaaa','kaaAa','kaaaa','kasss','kases','kpsss','.ksss'],
  hood:['.....','..kkk','.kaaa','kaaAa','kaass','kasss','kases','kapss','.kass'],
  nemes:['.....','..kkk','.kaaa','kaAaa','kaaaa','kasss','kAses','kapss','kAkss'],
};
const PX_BODIES={
  robe:['kcccd','kcCcc','kcCcc','.kCcc','..kok'],
  sash:['kcccd','kcCcc','kdddd','.kCcc','..kok'],
  shirt:['.kccd','kccCc','kscCc','..ktt','..kok'],
  dress:['.kccd','kccCc','.kcCc','kccCc','..kok'],
  bare:['.ksss','kssss','kssss','..kcc','..ksk'],
  wrap:['.kscc','kscCc','ksccc','..kCc','..ksk'],
  toga:['kccds','kcCcd','kcCcc','.kCcc','..ksk'],
  armor:['kaaad','kaAaa','ksccc','..ktt','..kok'],
  suit:['.kccd','kccCd','kscCc','..ktt','..kok'],
  child:['.kccd','.kcCc','..kok'],
  childBare:['.kssc','.kscc','..ksk'],
  baby:['.kccc','.kkkk'],
};
const PX_SKIN={'东亚':['#ffe0c4','#f8d0ac','#f0c49c'],'东南亚':['#e8b88c','#d8a478','#c8946a'],'南亚':['#d8a070','#c08a5c','#a8744c'],'西亚':['#f0c8a0','#e0b088','#d09c74'],
  '北非':['#e0b088','#c8946a','#b88058'],'东非':['#8a5a40','#74482f','#5f3a26'],'西非':['#7a4a32','#643a26','#52301f'],'欧洲':['#ffe4cc','#ffd8bc','#f4c8a8'],
  '美洲':['#d8a074','#c88c60','#e8b890'],'大洋洲':['#c08a5c','#a8744c','#d8a070']};
const PX_CLOTH={
  plain:['#f4ecd8','#e0d4b8','#c8b890','#a89878','#d8c8a8'],earth:['#a8744a','#8a6a44','#c49a6a','#7a5a3a','#b8946a'],
  bright:['#e85a5a','#4a8ad8','#f0b83a','#5ab86a','#b86ad8','#f08a4a','#3ab8b8'],soft:['#f4a6b8','#a8c8ec','#f8d88a','#b8e0a8','#d8b8ec','#ffc8a0'],
  deep:['#3a4a7a','#7a2a3a','#2a5a4a','#4a3a6a','#5a4a3a'],dark:['#3a3a48','#4a4a5a','#5a4a44','#2a3a54'],white:['#fbf7ee','#f0ece0'],
  royal:['#b8283a','#6a3aa8','#e8b830','#2a4aa8'],
};
// per culture: [male heads, female heads, male bodies, female bodies, cloth groups, hat chance list]
const PX_DRESS={
  stone:[['short','crop','long'],['long','tails'],['bare','wrap'],['wrap'],['earth'],[]],
  china:[['topknot'],['bun','long'],['robe','sash'],['robe','sash'],['plain','soft','deep'],[['conical',.25,'farm']]],
  qing:[['crop','bald'],['bun'],['robe','sash'],['robe','sash'],['deep','plain','soft'],[['conical',.25,'farm'],['skullcap',.3]]],
  republic:[['short','crop'],['bob','bun'],['robe','suit'],['dress','robe'],['deep','dark','plain','soft'],[]],
  korea:[['topknot'],['bun','long'],['robe'],['robe','dress'],['white','soft'],[['gat',.35]]],
  japan:[['topknot','crop'],['bun','long'],['sash'],['sash'],['deep','plain','soft'],[['conical',.2,'farm']]],
  india:[['short','turban'],['long','scarf'],['wrap','robe'],['robe','dress'],['bright','white'],[]],
  seasia:[['short','crop'],['long','bun'],['wrap','bare'],['dress','robe'],['bright','earth'],[['conical',.3,'farm']]],
  mesopotamia:[['short','long'],['long','scarf'],['wrap','toga'],['robe'],['plain','earth'],[]],
  persia:[['turban','short'],['scarf','long'],['robe','sash'],['robe'],['bright','deep'],[]],
  arab:[['turban','hood'],['scarf'],['robe'],['robe'],['white','plain','deep'],[]],
  ottoman:[['turban','short'],['scarf'],['robe','sash'],['robe'],['bright','deep'],[['fez',.3]]],
  swahili:[['crop','turban'],['scarf','bun'],['robe','wrap'],['dress','robe'],['white','bright'],[]],
  eastafrica:[['crop','bald'],['crop','bun'],['wrap','toga'],['dress','wrap'],['bright','earth'],[]],
  westafrica:[['crop','afro'],['afro','scarf'],['robe','wrap'],['dress'],['bright'],[]],
  egypt:[['short','crop','bald'],['long','bob'],['bare','wrap'],['dress'],['white'],[]],
  classical:[['short','crop'],['bun','long'],['toga'],['robe','toga'],['white','plain'],[]],
  medieval:[['short','bob','hood'],['long','scarf','hood'],['shirt','robe'],['dress'],['earth','deep','plain'],[]],
  renaissance:[['bob','short'],['bun','long'],['shirt','suit'],['dress'],['deep','royal','earth'],[['beret',.3]]],
  georgian:[['bob','short'],['bun','long'],['suit'],['dress'],['deep','soft','royal'],[['tricorn',.3]]],
  victorian:[['short','crop'],['bun'],['suit','shirt'],['dress'],['dark','deep'],[['tophat',.3],['flatcap',.25]]],
  interwar:[['short','crop'],['bob','bun'],['suit','shirt'],['dress'],['dark','deep','earth'],[['flatcap',.25],['fedora',.2]]],
  modern:[['short','crop'],['long','bob','tails','bun'],['shirt'],['shirt','dress'],['bright','soft','dark','white'],[['cap',.12]]],
  modernRural:[['short','crop'],['long','bob','scarf'],['shirt'],['shirt','dress'],['earth','bright','plain'],[['straw',.4]]],
  mesoamerica:[['short','long'],['long','tails'],['bare','wrap'],['dress'],['white','bright'],[['feather',.2]]],
  andes:[['short','bob'],['tails','long'],['robe','shirt'],['dress'],['bright','earth'],[['chullo',.4]]],
  oceania:[['afro','short','long'],['long','afro'],['bare','wrap'],['wrap','dress'],['earth','bright'],[['flower',.3]]],
};
const PX_HATS={ // drawn over the head; x offset from figure left, y offset from head top
  conical:[['....yy....','..yyyyyy..','yyyYYYYyyy'],0,2,{y:'#e8c878',Y:'#c8a458'}],
  straw:[['...yyyy...','...yYYy...','yyyyyyyyyy'],0,1,{y:'#f0d078',Y:'#b8433a'}],
  skullcap:[['...kkkk...','..kaaaak..'],0,1,{k:'#2a2430',a:'#3a3448'}],
  gat:[['...kkkk...','...kkkk...','kkkkkkkkkk'],0,0,{k:'#2a2430'}],
  fez:[['...rrrr...','...rrrr...'],0,0,{r:'#c8343a'}],
  beret:[['..aaaaa...','.aaaaaaa..'],0,1,{a:'#7a2a3a'}],
  tricorn:[['..kkkkkk..','kkkkkkkkkk'],0,1,{k:'#2a2430'}],
  tophat:[['...kkkk...','...kkkk...','...kkkk...','.kkkkkkkk.'],0,-1,{k:'#2a2430'}],
  flatcap:[['..aaaaaa..','.aaaaaaaaa'],0,1,{a:'#6a5a4a'}],
  fedora:[['...aaaa...','...AAAA...','.aaaaaaaa.'],0,0,{a:'#5a4a44',A:'#2a2430'}],
  cap:[['..aaaaaa..','.aaaaaaaaa'],0,1,{a:'#e85a5a'}],
  feather:[['.g.r.y.r.g','.g.r.y.r.g','..gggggg..'],0,-1,{g:'#3ab86a',r:'#e85a5a',y:'#f0b83a'}],
  chullo:[['...rrrr...','..ryyyyr..','.rrrrrrrr.'],0,1,{r:'#d8433a',y:'#f0b83a'}],
  flower:[['.t........','tyt.......','.t........'],1,3,{t:'#ff7aa8',y:'#ffe066'}],
  crown:[['..g.gg.g..','..gggggg..'],0,0,{g:'#f0c040'}],
  laurel:[['..g....g..','.g......g.'],0,2,{g:'#5ab86a'}],
  wig:[['..wwwwww..','.wwwwwwww.','wwww..wwww','ww......ww','ww......ww'],0,1,{w:'#f0ece4'}],
};
const PX_ITEMS={ // right-hand side
  hoe:[['.mm','.n.','.n.','.n.','.n.','.n.'],10,7,{m:'#9aa3a8',n:'#8a6a44'}],
  spear:[['.m.','.m.','.n.','.n.','.n.','.n.','.n.','.n.','.n.'],10,4,{m:'#c8d0d8',n:'#8a6a44'}],
  rod:[['...n','..n.','.n..','.n..','.n..','.n..'],9,7,{n:'#8a6a44'}],
  staff:[['.n.','.n.','.n.','.n.','.n.','.n.','.n.'],10,6,{n:'#8a6a44'}],
  book:[['kkk','kbk','kkk'],9,10,{k:'#3b2433',b:'#c8443a'}],
  fan:[['.kkk.','kfffk','kfFfk','.kfk.','..n..'],8,8,{k:'#3b2433',f:'#ffffff',F:'#dcd8e8',n:'#a0703f'}],
  brush:[['.k.','.n.','.n.'],10,9,{k:'#3b2433',n:'#a0703f'}],
  cane:[['kk.','.k.','.k.','.k.','.k.'],9,9,{k:'#6a4a30'}],
  sword:[['.m.','.m.','.m.','.m.','ggg','.n.'],10,6,{m:'#d8e0e8',g:'#e8b830',n:'#6a4a30'}],
  lyre:[['g.g','ggg','.g.'],9,9,{g:'#e8b830'}],
  ball:[['.w.','wkw','.w.'],9,11,{w:'#ffffff',k:'#3a3a44'}],
  flask:[['.w.','.w.','gGg','ggg'],9,9,{w:'#e4f0f8',g:'#6ad0a8',G:'#a8f0d0'}],
  slate:[['nnnn','nkwn','nwkn','nnnn'],9,10,{n:'#a0703f',k:'#2f3a34',w:'#f4f0e6'}], // a small chalk slate
  scroll:[['www','wkw','www'],9,10,{w:'#f4ecd8',k:'#8a6a44'}],
  palette:[['.nn','nrb','nny'],9,10,{n:'#c49a6a',r:'#e85a5a',b:'#4a8ad8',y:'#f0b83a'}],
  note:[['.kk','.k.','kk.'],10,8,{k:'#3b2433'}],
};
function pxFigure(p){
  const r=randomFor(p.id,0x7f3a91c5),culture=pxCulture(p),ageY=p.age/12,male=!p.female,H=p.historical,cat=H?.categoryIndex,occ=H?.occupation||'',role=p.role||'';
  const D=PX_DRESS[culture]||PX_DRESS.modern;
  const skin=pxPick(r,PX_SKIN[p.region]||PX_SKIN['欧洲']);
  const darkHair=p.region!=='欧洲'&&!(p.region==='美洲'&&['north','spanish'].includes(p.profile))&&!(p.region==='大洋洲'&&p.profile==='north');
  let hair=darkHair?pxPick(r,['#2a2228','#3a2a2a','#2a2228','#33262a']):pxPick(r,['#3a2a2a','#6a4630','#9a5236','#c89a4a','#e0c070','#b85a34','#4a3428']);
  const grayRoll=r();
  if(ageY>=68||ageY>=52&&grayRoll<(ageY-48)/22)hair=ageY>=66?'#eceaf0':'#a8a4b0';
  let head=pxPick(r,male?D[0]:D[1]),body=pxPick(r,male?D[2]:D[3]);
  const group=pxPick(r,D[4]);let cloth=pxPick(r,PX_CLOTH[group]);
  let trim=pxPick(r,['#fbf7ee','#f0c040','#3a4a7a','#b8283a','#fbf7ee']),legs=pxPick(r,['#4a6aa8','#5a4a44','#3a3a48','#8a7a5a']),accent=pxPick(r,PX_CLOTH.bright),hat=null,item=null;
  if(ageY>=40&&male&&!['bald','turban','hood','nemes','helmet','scarf','topknot'].includes(head)&&r()<(ageY-35)/90)head='bald';
  for(const [name,chance,cond] of D[5]){if(cond==='farm'&&!/农|耕|渔|牧/.test(role))continue;if(r()<chance){hat=name;break;}}
  if(culture==='georgian'&&male&&H&&cat!==3)hat='wig';
  // role
  const pre=p.year<1900;
  if(H){
    if(cat===2&&p.year<1800&&!['north','spanish'].includes(p.profile)){hat=culture==='classical'&&male?'laurel':'crown';if(culture==='egypt'&&male){head='nemes';hat=null;}cloth=pxPick(r,PX_CLOTH.royal);trim='#f0c040';if(body==='bare'||body==='wrap')body='robe';}
    else if(cat===3){if(pre){head='helmet';body='armor';item=culture==='china'||culture==='japan'||culture==='korea'?'spear':'sword';hat=null;}else{cloth=pxPick(r,['#5a6a4a','#4a5a7a','#6a6a5a']);hat='flatcap';}}
    else if(cat===5){cloth=pxPick(r,[...PX_CLOTH.plain,...PX_CLOTH.white,'#e8923a','#8a2a3a']);if(body!=='robe'&&body!=='toga')body='robe';item='staff';hat=null;}
    else if(cat===1){item='scroll';}
    else if(cat===4){item=pre?'scroll':null;}
    if(/SOCCER|BASKETBALL|TENNIS|ATHLETE|CRICKET|BOXER|SWIMMER|FOOTBALL/.test(occ)){body='shirt';cloth=pxPick(r,PX_CLOTH.bright);legs='#fbf7ee';item='ball';hat=null;}
    else if(/PAINTER|SCULPTOR|COMIC|ARCHITECT|DESIGNER/.test(occ))item='palette';
    else if(/COMPOSER|MUSICIAN|SINGER/.test(occ))item=culture==='classical'?'lyre':'note';
    else if(/WRITER|JOURNALIST|PHILOSOPHER|HISTORIAN/.test(occ))item=pre&&['china','qing','japan','korea','classical','medieval','arab','persia','india'].includes(culture)?'scroll':'book';
    else if(/CHEMIST|BIOLOGIST|PHYSICIAN/.test(occ))item=p.year<1600?'scroll':'flask'; // only lab sciences hold a flask
    else if(/PHYSICIST|INVENTOR|ENGINEER|MATHEMATICIAN|ASTRONOMER|COMPUTER/.test(occ)||cat===0&&!item)item=p.year<1600?'scroll':'slate';
    if(H.qid==='Q8581'||/诸葛亮/.test(p.name))item='fan';
  }else if(ageY>=14){
    if(/农|耕/.test(role))item='hoe';else if(/渔/.test(role))item='rod';else if(/兵|士卒|武士|卫|军/.test(role)){item='spear';if(pre&&p.year>-3000){head='helmet';body='armor';hat=null;}}
    else if(/牧|猎/.test(role))item=pre?'spear':'staff';else if(/书|学|师|文|僧|吏/.test(role)&&pre)item='scroll';
  }
  if(ageY>=70&&!item)item='cane';
  if(p.id===CHIANG_ID&&ageY>=24){head='bald';body='suit';cloth='#59634a';trim='#c5b28a';legs='#454d3b';hat=null;item=ageY>=70?'cane':null;}
  const buffett=p.id===BUFFETT_ID&&ageY>=24;
  if(buffett){head='crop';body='suit';cloth='#293c58';trim='#b83b50';legs='#2a344b';hat=null;item='book';}
  // assemble
  let rows,beard=false;
  if(ageY<1.5){rows=[...PX_HEADS.bald.slice(1),...PX_BODIES.baby];hat=null;item=null;head='bald';}
  else if(ageY<12){
    if(['helmet','turban','nemes','bald'].includes(head))head=male?'crop':'tails';if(head==='topknot'||head==='bun')head=male?'crop':'tails';
    rows=[...PX_HEADS[head],...(body==='bare'||body==='wrap'?PX_BODIES.childBare:PX_BODIES.child)];if(hat!=='conical'&&hat!=='straw')hat=null;item=null;
  }else{
    rows=[...PX_HEADS[head],...PX_BODIES[body]];
    beard=male&&ageY>=24&&r()<(['arab','persia','ottoman','mesopotamia','medieval','classical','china','victorian'].includes(culture)?.55:.2)+(ageY>=55?.2:0);
  }
  if(p.id===CHIANG_ID||buffett)beard=false;
  const full=rows.map(row=>row+[...row].reverse().join(''));
  if(buffett){
    full[5]='ksggssggsk';
    full[6]='ksgeggegsk';
    full[7]='ksggssggsk';
  }
  const headCloth=['scarf','hood','turban'].includes(head)?pxPick(r,[...PX_CLOTH[group],...PX_CLOTH.white]):head==='nemes'?'#e8b830':'#aab4c0';
  const pal={k:'#3b2433',h:hair,H:pxMix(hair,'#ffffff',.22),s:skin,S:pxMix(skin,'#b8604a',.25),e:'#3b2433',p:pxMix(skin,'#ff7a8a',.45),
    a:headCloth,A:head==='nemes'?'#3a5aa8':pxMix(headCloth,'#ffffff',.3),c:cloth,C:pxMix(cloth,'#3b2433',.16),d:trim,t:legs,o:'#5a4038'};
  if(body==='armor'){pal.a=head==='helmet'?'#aab4c0':'#aab4c0';pal.A='#d8e0e8';if(head!=='helmet'){pal.a='#aab4c0';}}
  if(buffett){pal.g='#514442';pal.s='#f2be94';pal.p='#d99479';}
  if(ageY<1.5)pal.h=skin;
  return {full,pal,hat,item,beard,hair,accent,culture,headRows:ageY<1.5?8:9,baby:ageY<1.5,ageY,headStyle:head};
}
// culture -> diorama. g: ground kind; mods: ground features; M/L/R: landmark choices for the back, left and right plots; props: small pieces.
const PX_SCENES={
  stone:{g:'g',mods:['pondL'],M:[['peak'],['hill',{tree:'pine'}]],L:['cave','tent'],R:['tent',['hill',{tree:'tree'}]],near:'fire',props:['rock','pine','tree','bush','flowers','rock'],amb:['bird','butterfly']},
  china:{g:'g',mods:['path','pondR','paddyL'],M:[['hill',{top:'#9ad0a0',tree:'pine'}],['wall',{n:9}],null],L:['eastHouse','pagoda'],R:['eastHouse','pagoda'],near:'lantern',props:['bamboo','pine','blossom','bamboo','rock','flowers'],water:['lotus'],amb:['petal','bird']},
  qing:{g:'g',mods:['plaza','path'],M:[null,['wall',{n:9}]],L:['eastHouse'],R:['pagoda','eastHouse'],near:'lantern',props:['pine','blossom','rock','lantern','tree'],amb:['bird'],house:{roof:'#c8a040',post:'#b8433a',wall:'#c8443a'}},
  republic:{g:'p',mods:['road'],M:[null],L:['brickHouse','eastHouse'],R:['rowHouse','eastHouse'],near:'lamp',props:['tree','lamp','pole','bush'],amb:['bird'],house:{roof:'#4a4a58',post:'#6a4a3a',wall:'#e0d8c8'}},
  korea:{g:'g',mods:['path','pondR'],M:[['hill',{tree:'pine'}],['peak',{c:'#8a9cb0',h:16}]],L:['eastHouse'],R:['pagoda','eastHouse'],near:'lantern',props:['pine','autumn','rock','pine','flowers'],water:['lotus'],amb:['leaf','bird'],house:{wall:'#f4ecd8',roof:'#5a5a64',post:'#7a4a34'}},
  japan:{g:'g',mods:['path','pondL'],M:[['peak',{c:'#8a9ac8',h:20}]],L:['eastHouse','torii'],R:['pagoda','eastHouse'],near:'lantern',props:['blossom','pine','blossom','bamboo','rock','flowers'],water:['lotus'],amb:['petal','bird'],house:{wall:'#f4ecd8',roof:'#4a4a5a',post:'#6a4a34'}},
  india:{g:'d',mods:['plaza','pondR'],M:[null],L:['shikhara','stupa'],R:['mudHouse','stupa'],near:'cow',props:['palm','tree','palm','bush','stall'],water:['lotus'],amb:['bird','butterfly'],mud:{wall:'#e8c8a0',awning:'#e85a5a'}},
  seasia:{g:'j',mods:['river','paddyR'],M:[['hill',{top:'#6cba5a',tree:'tree'}],null],L:['stilt','stupa'],R:['stilt'],near:'bush',props:['palm','palm','tree','bush','palm','flowers'],water:['reeds','lotus'],amb:['bird','butterfly']},
  mesopotamia:{g:'s',mods:['river','fieldR'],M:['ziggurat'],L:['mudHouse'],R:['mudHouse'],near:'well',props:['palm','palm','bush','rock','stall'],water:['reeds','boat'],amb:['bird','sand'],mud:{wall:'#dcc098'}},
  persia:{g:'s',mods:['plaza','pondR'],M:[['peak',{c:'#c8a888',h:15}],null],L:[['mosque',{minaret:false,dome:'#3ab0c0'}]],R:['ruins','mudHouse'],near:'well',props:['cypress','cypress','palm','bush','stall'],amb:['bird'],mud:{wall:'#e4cca0',awning:'#4a8ad8'}},
  arab:{g:'s',mods:['pondR'],M:[['pyramid',{s:2.6,c:'#e8cc90'}],null],L:[['tent',{c:'#e8e0d0',stripe:'#b8433a'}],'mudHouse'],R:['mosque','mudHouse'],near:'well',props:['palm','palm','rock','palm','stall'],water:['reeds'],amb:['sand','bird'],mud:{wall:'#e8d4a8',crenel:true}},
  ottoman:{g:'p',mods:['plaza'],M:[null],L:[['mosque',{wall:'#f0e8dc',dome:'#6a8ac8'}]],R:['mudHouse','brickHouse'],near:'stall',props:['cypress','tree','cypress','stall','lamp'],amb:['bird'],mud:{wall:'#f0e4d0',awning:'#d8433a'}},
  swahili:{g:'s',mods:['sea'],M:[null],L:['mudHouse'],R:['hut'],near:'stall',props:['palm','palm','palm','bush','rock'],amb:['bird'],mud:{wall:'#f4f0e4',crenel:true},boats:'#f4ecd8'},
  eastafrica:{g:'y',mods:['pondL'],M:[['hill',{top:'#dcc474',side:'#b08a5c'}],null],L:['hut'],R:['hut'],near:'cow',props:['acacia','acacia','bush','rock','baobab','cow'],amb:['bird'],hut:{wall:'#b8845a',roof:'#d8b060'}},
  westafrica:{g:'d',mods:['fieldL'],M:[null],L:['hut','mudHouse'],R:['hut'],near:'stall',props:['baobab','palm','bush','hut','tree'],amb:['bird','butterfly'],hut:{wall:'#c88a54',roof:'#e0b85a'},mud:{wall:'#c89868',crenel:true}},
  egypt:{g:'s',mods:['river','fieldR'],M:['pyramid'],L:['mudHouse','sphinx'],R:[['pyramid',{s:2.8}],'obelisk'],near:'obelisk',props:['palm','palm','bush','palm','rock'],water:['reeds','boat'],amb:['sand','bird'],mud:{wall:'#e8d4a8'}},
  classical:{g:'m',mods:['sea','plaza'],M:[null],L:['temple'],R:[['cottage',{wall:'#f8f4ec',roof:'#d8744a',timber:false,chimney:false}],'ruins'],near:'column',props:['cypress','tree','cypress','bush','rock'],amb:['bird'],boats:'#f4f0e6'},
  medieval:{g:'g',mods:['path','fieldR'],M:[['hill',{tree:'tree'}],null],L:['castle','church'],R:['cottage','windmill'],near:'haystack',props:['tree','tree','bush','haystack','well','flowers','cow'],amb:['bird','butterfly']},
  renaissance:{g:'g',mods:['plaza','path'],M:[['hill',{tree:'tree'}],null],L:['church'],R:[['cottage',{wall:'#f0e0c4',roof:'#c8644a'}],'windmill'],near:'well',props:['cypress','tree','bush','stall','flowers'],amb:['bird','butterfly']},
  georgian:{g:'g',mods:['path','fieldL'],M:[null],L:['church',['brickHouse',{wall:'#e8dcc8',roof:'#6a5a5a'}]],R:[['cottage',{wall:'#e8dcc8',roof:'#6a5a5a'}],'windmill'],near:'well',props:['tree','autumn','bush','haystack','flowers','cow'],amb:['bird','leaf']},
  victorian:{g:'k',mods:['road'],M:[null],L:['factory'],R:['rowHouse'],near:'lamp',props:['lamp','tree','lamp','pole'],amb:['bird']},
  interwar:{g:'k',mods:['road'],M:[null],L:['factory',['apartment',{h:11,wall:'#d8c8b0'}]],R:['rowHouse','brickHouse'],near:'lamp',props:['lamp','pole','tree','tree'],amb:['bird']},
  modern:{g:'p',mods:['road'],M:[['tower',{h:26,c:'#8a9ac8'}]],L:[['tower',{h:18}],'apartment'],R:[['tower',{h:21,c:'#6ab0b8'}],'apartment'],near:'lamp',props:['tree','lamp','bush','tree'],amb:['bird']},
  modernRural:{g:'g',mods:['fieldR','path'],M:[['hill',{tree:'tree'}],null],L:['farmhouse'],R:['barn'],near:'haystack',props:['pole','tree','haystack','cow','bush','flowers'],amb:['bird','butterfly']},
  mesoamerica:{g:'j',mods:['fieldL','pondR'],M:['stepPyramid'],L:['hut'],R:['hut'],near:'stall',props:['palm','cactus','palm','bush','tree'],amb:['bird','butterfly'],hut:{wall:'#e8dcc0',roof:'#c8a050'}},
  andes:{g:'m',mods:['path'],M:[['peak',{h:21}]],L:[['hut',{wall:'#a89a8a',roof:'#c8a868'}]],R:[['hill',{top:'#a8b888',side:'#8a7a64',cap:'#f4f6fa'}]],near:'llama',props:['cactus','llama','rock','bush','rock','llama'],amb:['bird']},
  oceania:{g:'s',mods:['sea'],M:[null],L:['hut'],R:['moai','hut'],near:'fire',props:['palm','palm','palm','bush','rock'],amb:['bird'],boats:'#e8c890',hut:{wall:'#c8a070',roof:'#d8b868'}},
};
const PX_SKIES=[[['#7ec8ff','#c9ecff'],6,'day'],[['#8fd3ff','#e4f6ff'],3,'day'],[['#5a4a98','#e87a7a','#ffcf8a'],3,'dusk'],[['#ffb8c8','#ffe4b8'],2,'dawn'],[['#141a44','#34407e'],2,'night']];
const PX_SLOTS=[[1,7],[7,1],[2,6],[6,2],[0,9],[9,0],[12,5],[5,12],[12,7],[7,12],[14,6],[6,14],[13,10],[10,13],[15,9],[9,15],[16,8],[8,16]];
function pxGroundKind(S,cx,cy){
  const m=S.mods||[];
  if(m.includes('sea')){if(cx+cy<=8)return 'w';if(cx+cy===9)return 's';}
  if(m.includes('river')&&(cx+cy===17||cx+cy===18))return 'w';
  if(m.includes('pondR')&&(cx-13.6)**2+(cy-6.8)**2<2.9)return 'w';
  if(m.includes('pondL')&&(cx-6.8)**2+(cy-13.6)**2<2.9)return 'w';
  if(m.includes('road')&&(cy===12||cy===13))return 'a';
  if(m.includes('plaza')&&Math.abs(cx-10)<=2&&Math.abs(cy-10)<=2)return S.g==='p'||S.g==='k'?'t':'p';
  if(m.includes('path')&&cx===10&&cy<10)return 't';
  if(cx>=12&&cy>=9&&cy<=14){if(m.includes('fieldR'))return 'f';if(m.includes('paddyR'))return 'r';}
  if(cy>=12&&cx>=6&&cx<=10){if(m.includes('fieldL'))return 'f';if(m.includes('paddyL'))return 'r';}
  return S.g;
}
function pxBuild(p){
  const F=pxFigure(p),S=PX_SCENES[F.culture]||PX_SCENES.modern,r=randomFor(p.id,0x49ca4fc1);
  let total=0;for(const s of PX_SKIES)total+=s[1];let roll=r()*total,sky=PX_SKIES[0];
  for(const s of PX_SKIES){if((roll-=s[1])<0){sky=s;break;}}
  const [stops,,time]=sky,dark=time==='night'?.3:0;
  const tint=time==='night'?c=>pxMix(c,'#22307a',.34):time==='dusk'?c=>pxMix(c,'#e8785a',.13):time==='dawn'?c=>pxMix(c,'#ffc8c0',.08):null;
  const d=new Uint8ClampedArray(PX_W*PX_H*4),T=pxBuffer(d,tint),anim=[],C={T,r,anim,dark,time};
  // sky behind the far edge of the land
  for(let y=0;y<16;y++){const t=y/15*(stops.length-1),i=Math.min(Math.floor(t),stops.length-2),f=t-i;
    for(let x=0;x<PX_W;x++){const q=f*3,lv=Math.min(1,(Math.floor(q)+(q-Math.floor(q)>PX_BAYER[(y%4)*4+x%4]/16?1:0))/3);T.raw(x,y,pxMix(stops[i],stops[i+1],lv));}}
  const sunX=r()<.5?7:76;
  if(time==='night'){T.oval(sunX,4,2,2,'#fff3b0');T.raw(sunX+1,3,'#141a44');}else T.oval(sunX,time==='day'?4:8,time==='day'?2:3,time==='day'?2:3,time==='day'?'#fff6c8':'#ffe9a8');
  const skyCopy=d.slice(0,16*PX_W*4);
  // ground
  const water=[],kinds=new Map(),kindAt=(cx,cy)=>{const k=cx*64+cy;let v=kinds.get(k);if(!v){v=pxGroundKind(S,cx,cy);kinds.set(k,v);}return v;};
  for(let y=0;y<PX_H;y++)for(let x=0;x<PX_W;x++){
    const u=(x+.5-ISO_OX)/4,v=(y+.5-ISO_OY)/2,gx=(u+v)/2,gy=(v-u)/2;if(gx<0||gy<0)continue;
    const cx=Math.floor(gx),cy=Math.floor(gy),fx=gx-cx,fy=gy-cy,kind=kindAt(cx,cy),G=PX_GROUND[kind];
    let c=(cx+cy)%2?G[1]:G[0];
    if(kind==='w'){
      if(fy<.34&&cy>0&&kindAt(cx,cy-1)!=='w'||fx<.34&&cx>0&&kindAt(cx-1,cy)!=='w')c=pxMix(PX_GROUND[S.g][2],'#5a4030',.45);
      else{water.push(y*PX_W+x);if((fy<.6&&cy>0&&kindAt(cx,cy-1)!=='w')||(fx<.6&&cx>0&&kindAt(cx-1,cy)!=='w'))c=G[2];}
    }else if(fx<.13||fy<.13)c=G[2];
    else if(kind==='f'&&Math.floor(gy*4)%2)c=G[2];
    else if(kind==='r'&&Math.floor(gx*4)%2===0&&Math.floor(gy*3)%2===0)c='#5aa878';
    else if(kind==='a'&&cy===12&&fy>.8&&Math.floor(gx*1.5)%2)c='#e8e4d8';
    else if(kind==='a'&&((cy===12&&fy<.26)||(cy===13&&fy>.8)))c='#b8b4ac';
    else if((kind==='g'||kind==='j'||kind==='m'||kind==='y')&&r()<.035)c=pxMix(G[0],'#ffffff',.2);
    else if((kind==='s'||kind==='d')&&r()<.03)c=pxMix(G[2],'#7a5a30',.2);
    T.set(x,y,c);
  }
  // back edge of the land: a thin lip against the sky
  for(let x=0;x<PX_W;x++){const y=Math.floor(Math.abs(x+.5-ISO_OX)/2+ISO_OY);if(y>=0&&y<PX_H)T.set(x,y,pxMix(PX_GROUND[S.g][0],'#ffffff',.25));}
  // landmarks and props, drawn back to front
  const list=[],taken=new Set();
  const put=(entry,gx,gy,depth)=>{if(!entry)return;const [name,o]=Array.isArray(entry)?entry:[entry,null];
    const opt=o||(name==='eastHouse'||name==='pagoda'?S.house:name==='mudHouse'?S.mud:name==='hut'?S.hut:undefined)||{};
    list.push([depth,()=>PX_OBJ[name](C,gx,gy,opt)]);return name;};
  const mid=pxPick(r,S.M),left=pxPick(r,S.L),right=pxPick(r,S.R);
  const midName=Array.isArray(mid)?mid[0]:mid;
  if(mid){if(midName==='wall')put(mid,0,3,3);else if(['pyramid','ziggurat','stepPyramid'].includes(midName))put(mid,3.3,3.3,8);else put(mid,4,4,8.5);}
  put(left,2,8,12);put(right,8,2,12.01);
  if(!mid)for(const [x,y] of[[5,5],[6,4],[4,6],[3,3]])if(r()<.7)put(pxPick(r,S.props.filter(n=>!['stall','cow','llama','haystack','well','lantern','lamp'].includes(n))),x,y,x+y);
  const small=n=>['stall','well','haystack','obelisk','moai','fire'].includes(n);
  if(S.near&&kindAt(12,9)!=='w')put(S.near,small(S.near)?12.1:12,small(S.near)?9.1:9,21);
  for(const [x,y] of PX_SLOTS){
    const kind=kindAt(x,y);
    if(kind==='w'){if(S.water&&r()<.7){const n=pxPick(r,S.water);put(n,x,y,x+y+.5);}continue;}
    if(kind==='a')continue;
    if(r()<(x+y>20?.62:.8)){let n=pxPick(r,S.props);if((kind==='f'||kind==='r')&&!['haystack','cow'].includes(n))continue;put(n,x,y,x+y+.5);}
  }
  if(S.mods?.includes('sea')){put(['boat',{sail:S.boats}],2+Math.floor(r()*2),4,1);if(r()<.6)put(['boat',{sail:S.boats}],5,1,1.1);}
  list.sort((a,b)=>a[0]-b[0]);for(const [,draw] of list)draw();
  // what is still open sky
  const skyMask=new Uint8Array(16*PX_W);for(let i=0;i<16*PX_W;i++)skyMask[i]=d[i*4]===skyCopy[i*4]&&d[i*4+1]===skyCopy[i*4+1]&&d[i*4+2]===skyCopy[i*4+2]?1:0;
  const skyPx=(B,x,y,c)=>{x=Math.round(x);y=Math.round(y);if(x>=0&&x<PX_W&&y>=0&&y<16&&skyMask[y*PX_W+x])B.raw(x,y,c);};
  const pre=[];
  if(time==='night'){const stars=[];for(let i=0;i<26;i++)stars.push([Math.floor(r()*PX_W),Math.floor(r()*14),r()*6]);
    pre.push((B,t)=>{for(const [x,y,ph] of stars){const k=Math.sin(t*1.8+ph);if(k>-.5)skyPx(B,x,y,k>.5?'#ffffff':'#a8b0e0');}});}
  else{const clouds=[[r()*90,2+Math.floor(r()*3),1.1],[r()*90,6+Math.floor(r()*4),.7]],cc=time==='day'?'#ffffff':'#ffe4d8';
    pre.push((B,t)=>{for(const [x0,y,sp] of clouds){const x=Math.floor((x0+t*sp)%(PX_W+26))-13;for(let i=0;i<10;i++){skyPx(B,x+i,y,cc);skyPx(B,x+i,y+1,cc);}for(let i=2;i<7;i++)skyPx(B,x+i,y-1,cc);for(let i=4;i<6;i++)skyPx(B,x+i,y-2,cc);}});}
  if(water.length){const hi=time==='night'?'#7a9ad8':'#b8e4f8',lo=tint?tint('#3f98c8'):'#3f98c8';
    pre.push((B,t)=>{const f=Math.floor(t*2.2);for(const n of water){const x=n%PX_W,y=(n/PX_W)|0,k=(x*3+y*11+f*5)%31;if(k<2)B.raw(x,y,hi);else if(k===9)B.raw(x,y,lo);}});}
  // ambient life
  const amb=(S.amb||[]).slice();if(time==='night'&&'gjmy'.includes(S.g))amb.push('firefly');
  for(const kind of amb){
    if(kind==='bird'&&time!=='night'){const n=1+Math.floor(r()*2),y0=3+r()*5,sp=4+r()*3,off=r()*100,dir=r()<.5?1:-1;
      anim.push((B,t)=>{for(let i=0;i<n;i++){let x=((off+t*sp+i*7)%(PX_W+20))-10;if(dir<0)x=PX_W-x;const y=Math.round(y0+i*2+Math.sin(t*1.3+i)*1.2),up=Math.floor(t*5+i)%2;x=Math.round(x);
        B.raw(x,y,'#3a3440');B.raw(x-1,y+(up?-1:0),'#3a3440');B.raw(x+1,y+(up?-1:0),'#3a3440');}});}
    else if(kind==='butterfly'&&time!=='night'){const pts=[[14+r()*14,30+r()*8],[56+r()*16,28+r()*10]],cs=['#ffffff','#ffd866','#ff9ab8'];
      anim.push((B,t)=>{pts.forEach(([x,y],i)=>{const px=x+Math.sin(t*.9+i*2)*5,py=y+Math.sin(t*1.7+i)*3,c=cs[i%3];B.raw(px,py,c);if(Math.floor(t*8+i)%2)B.raw(px+1,py-1,c);else B.raw(px-1,py-1,c);});});}
    else if(kind==='firefly'){const pts=[];for(let i=0;i<7;i++)pts.push([8+r()*68,20+r()*20,r()*6]);
      anim.push((B,t)=>{for(const [x,y,ph] of pts){if(Math.sin(t*2.2+ph)>0)B.raw(x+Math.sin(t*.6+ph)*3,y+Math.cos(t*.5+ph)*2,'#f8ff9a');}});}
    else if(kind==='petal'||kind==='leaf'){const pts=[];for(let i=0;i<7;i++)pts.push([r()*PX_W,r()*PX_H,.6+r()*.6]);const c=kind==='petal'?'#ffc0d8':'#f0a040';
      anim.push((B,t)=>{for(const [x,y,sp] of pts){B.raw((x+t*sp*3+Math.sin(t*2+y)*2)%PX_W,(y+t*sp*4)%PX_H,c);}});}
    else if(kind==='sand'){const pts=[];for(let i=0;i<5;i++)pts.push([r()*PX_W,22+r()*20,r()*9]);
      anim.push((B,t)=>{for(const [x,y,ph] of pts){const a=((t*.5+ph)%3);if(a<1){const px=(x+a*16)%PX_W;B.raw(px,y,'#fff0c8');B.raw(px+1,y,'#fff0c8');B.raw(px+2,y+(a>.5?-1:0),'#f8e4b0');}}});}
  }
  // the person
  const absent=p.historical?.qid==='Q9458';
  if(!absent){
    const x=37,ground=isoY(10.5,10.5),ft=dark?c=>pxMix(c,'#1a2050',.16):time==='dusk'?c=>pxMix(c,'#e8785a',.06):c=>c;
    T.shadow(x+5,ground,4);
    const map=pal=>Object.fromEntries(Object.entries(pal).map(([k,v])=>[k,ft(v)]));
    const pal=map(F.pal),palBlink={...pal,e:pal.s},rows=F.full,h=rows.length,legs=F.baby?0:Math.min(2,h-F.headRows);
    const upper=rows.slice(0,h-legs),lower=rows.slice(h-legs),hat=F.hat&&PX_HATS[F.hat],item=F.item&&PX_ITEMS[F.item],hair=ft(F.hair);
    const hatPal=hat&&map(hat[3]),itemPal=item&&map(item[3]),phase=(p.id%977)/97;
    anim.push((B,t0)=>{const t=t0+phase,bob=Math.floor(t*1.5)%2,blink=(t%3.7)<.16,y=ground-h+1;
      B.stamp(lower,x,y+h-legs,pal);B.stamp(upper,x,y+bob,blink?palBlink:pal);
      if(F.beard){const by=y+bob+F.headRows-1;for(let i=3;i<7;i++)B.raw(x+i,by,hair);B.raw(x+4,by+1,hair);B.raw(x+5,by+1,hair);}
      if(F.baby){B.raw(x+4,y+bob,'#3a2a2a');B.raw(x+5,y+bob,'#3a2a2a');}
      if(hat)B.stamp(hat[0],x+hat[1],y+bob+hat[2],hatPal);
      if(item)B.stamp(item[0],x+item[1],ground-13+item[2]+bob,itemPal);});
  }
  return {base:d,anim:[...pre,...anim],phase:(p.id%613)/61};
}
// ---- drawing and the shared clock ----
// Each card canvas is the scene's own 84x44 bitmap, scaled up by CSS. Nothing is shared between cards,
// so one card can never show another card's frame.
const pxFrameData=new Uint8ClampedArray(PX_W*PX_H*4),pxFrameBuffer=pxBuffer(pxFrameData);
function pxPaint(canvas,scene,t){
  if(canvas.width!==PX_W||canvas.height!==PX_H){canvas.width=PX_W;canvas.height=PX_H;}
  pxFrameData.set(scene.base);for(const step of scene.anim)step(pxFrameBuffer,t+scene.phase);
  const ctx=canvas.getContext('2d');
  canvas._pxImage??=ctx.createImageData(PX_W,PX_H);
  canvas._pxImage.data.set(pxFrameData);ctx.putImageData(canvas._pxImage,0,0);
}
const portraitCache=new Map(),pxLive=new Map();
let pxTimer=0;
const pxSeen=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries){const live=pxLive.get(e.target);if(live)live.visible=e.isIntersecting;}}):null;
function pxTick(){
  const t=performance.now()/1000;
  for(const [canvas,live] of pxLive){
    if(!canvas.isConnected){pxLive.delete(canvas);pxSeen?.unobserve(canvas);continue;}
    if(live.visible&&!document.hidden&&!canvas.closest('[hidden]')&&(pxSeen||canvas.offsetParent!==null))pxPaint(canvas,live.scene,t);
  }
  if(!pxLive.size){clearInterval(pxTimer);pxTimer=0;}
}
function portrait(canvas,p){
  const key=`${p.id}:${p.age}`;let scene=portraitCache.get(key);
  if(!scene){scene=pxBuild(p);cachePut(portraitCache,key,scene,mobileRender?48:120);}
  pxPaint(canvas,scene,performance.now()/1000);
  if(motion.matches)return;
  pxLive.set(canvas,{scene,visible:true});pxSeen?.observe(canvas);
  if(!pxTimer)pxTimer=setInterval(pxTick,110);
}


/* ===================== presentation layer: 3D foil pack (WebGL, no assets) ===================== */
const EARTH_LAND=[
 [[-168,66],[-156,71],[-140,70],[-125,70],[-110,68],[-95,72],[-82,73],[-78,68],[-64,60],[-55,52],[-66,45],[-70,42],[-75,36],[-81,31],[-80,25],[-84,30],[-90,29],[-97,26],[-97,20],[-91,18],[-87,21],[-87,15],[-83,10],[-78,8],[-80,7],[-86,11],[-92,14],[-97,16],[-105,20],[-110,24],[-112,30],[-117,33],[-123,38],[-124,46],[-130,55],[-140,60],[-152,59],[-162,55],[-165,62]],
 [[-55,60],[-44,60],[-22,70],[-20,78],[-35,83],[-58,82],[-70,77],[-55,70]],
 [[-78,8],[-72,12],[-62,10],[-52,5],[-50,0],[-35,-6],[-38,-14],[-41,-22],[-48,-27],[-54,-34],[-58,-38],[-65,-42],[-68,-52],[-72,-53],[-75,-46],[-72,-36],[-71,-20],[-76,-14],[-81,-5],[-80,1]],
 [[-17,21],[-10,30],[-6,35],[10,37],[20,32],[32,31],[35,28],[38,18],[43,12],[51,12],[48,4],[40,-3],[40,-15],[35,-22],[32,-28],[27,-34],[19,-35],[15,-28],[12,-17],[13,-8],[9,0],[9,4],[-4,5],[-10,5],[-16,12]],
 [[-9,37],[-9,43],[-1,44],[-4,48],[2,51],[8,54],[8,57],[12,56],[5,60],[8,63],[15,69],[28,71],[40,67],[45,68],[60,69],[70,73],[90,76],[105,78],[115,74],[140,73],[160,70],[180,69],[180,65],[172,61],[162,58],[156,51],[142,54],[140,48],[132,43],[128,36],[126,34],[122,31],[121,25],[115,22],[108,21],[109,12],[105,9],[102,13],[99,8],[103,2],[101,6],[98,10],[97,17],[92,22],[87,21],[80,15],[78,8],[73,16],[72,21],[66,25],[57,25],[52,28],[48,30],[56,26],[59,22],[52,17],[45,13],[43,17],[39,22],[35,28],[34,31],[36,36],[30,37],[27,37],[23,36],[22,40],[19,42],[14,45],[18,40],[16,38],[12,42],[8,44],[3,43],[0,39],[-5,36]],
 [[114,-22],[122,-17],[130,-12],[136,-12],[137,-16],[142,-11],[146,-19],[153,-26],[151,-34],[146,-39],[140,-38],[135,-35],[129,-32],[123,-34],[115,-34]],
 [[-5,50],[1,51],[0,54],[-2,57],[-5,58],[-6,55],[-3,53],[-5,52]],[[-10,52],[-6,52],[-6,55],[-10,54]],[[-24,65],[-14,66],[-14,64],[-22,63]],
 [[130,32],[135,34],[140,36],[142,40],[141,43],[145,44],[143,42],[140,40],[138,36],[133,34]],[[44,-16],[50,-15],[47,-25],[44,-23]],
 [[109,1],[117,7],[118,1],[114,-4],[110,-2]],[[95,5],[104,-3],[106,-6],[100,-1]],[[106,-7],[114,-7],[114,-8],[106,-8]],[[131,-1],[141,-3],[150,-6],[146,-9],[138,-8],[132,-4]],
 [[173,-35],[178,-38],[175,-41],[171,-44],[167,-46],[170,-42],[173,-40]],[[120,18],[124,14],[126,8],[122,7],[120,14]],[[80,9],[82,7],[81,6],[80,7]],[[-84,22],[-75,20],[-78,22]],[[-74,19],[-68,18],[-71,20]],
];
let earthCanvas=null;
function paintEarth(){
  if(earthCanvas)return earthCanvas;
  const c=document.createElement('canvas');c.width=1024;c.height=512;
  const ctx=c.getContext('2d'),X=lon=>(lon+180)/360*1024,Y=lat=>(90-lat)/180*512,rng=randomFor(4543,0xea27);
  let g=ctx.createLinearGradient(0,0,0,512);
  g.addColorStop(0,'#0c3f8f');g.addColorStop(.3,'#0f58b8');g.addColorStop(.5,'#1668c9');g.addColorStop(.7,'#0f58b8');g.addColorStop(1,'#0c3f8f');
  ctx.fillStyle=g;ctx.fillRect(0,0,1024,512);
  const land=()=>{ctx.beginPath();for(const poly of EARTH_LAND){poly.forEach(([lon,lat],i)=>i?ctx.lineTo(X(lon),Y(lat)):ctx.moveTo(X(lon),Y(lat)));ctx.closePath();}ctx.rect(0,Y(-70),1024,60);};
  ctx.save();ctx.shadowColor='#4fb3f0';ctx.shadowBlur=9;ctx.fillStyle='#2f8fd8';land();ctx.fill();ctx.restore();
  ctx.save();land();ctx.clip();
  g=ctx.createLinearGradient(0,0,0,512);
  for(const [lat,color] of [[90,'#f4f8fb'],[74,'#e3ecec'],[66,'#7f9a78'],[56,'#3f7d46'],[42,'#5f9650'],[33,'#a9a866'],[25,'#d1b77b'],[17,'#b3a862'],[10,'#4f9648'],[0,'#2a7a3c'],[-12,'#4f9648'],[-22,'#b9a765'],[-30,'#c5ad72'],[-38,'#5c9450'],[-55,'#6f8f6a'],[-66,'#e9f0f2'],[-90,'#ffffff']])g.addColorStop((90-lat)/180,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,1024,512);
  for(let i=0;i<2600;i++){ctx.fillStyle=rng()<.5?'rgba(20,60,25,.16)':'rgba(240,230,170,.12)';ctx.beginPath();ctx.ellipse(rng()*1024,rng()*512,1+rng()*5,1+rng()*3,rng()*3,0,TAU);ctx.fill();}
  ctx.restore();
  ctx.fillStyle='#f6fafc';ctx.fillRect(0,0,1024,Y(82));
  ctx.save();ctx.filter='blur(3px)';
  for(let i=0;i<150;i++){
    const lat=(rng()*2-1)*72,x=rng()*1024,w=14+rng()*46,h=2+rng()*7;
    ctx.fillStyle=`rgba(255,255,255,${.16+rng()*.42})`;
    for(const dx of [-1024,0,1024]){ctx.beginPath();ctx.ellipse(x+dx,Y(lat),w,h,(rng()-.5)*.5,0,TAU);ctx.fill();}
  }
  ctx.restore();
  return earthCanvas=c;
}
function drawGlobe2D(ctx,cx,cy,R,spin=1.9){
  const src=paintEarth().getContext('2d').getImageData(0,0,1024,512).data,size=Math.ceil(R*2),img=ctx.createImageData(size,size);
  const L=[-.5,-.62,.6],ct=Math.cos(.41),st=Math.sin(.41),ca=Math.cos(spin),sa=Math.sin(spin);
  for(let py=0;py<size;py++)for(let px=0;px<size;px++){
    const x=(px+.5-R)/R,y=-(py+.5-R)/R,r2=x*x+y*y;
    if(r2>1)continue;
    const z=Math.sqrt(1-r2),tx=x*ct-y*st,ty=x*st+y*ct,qx=tx*ca+z*sa,qz=-tx*sa+z*ca;
    const u=((Math.atan2(qx,qz)/TAU+.5)*1024|0)&1023,v=Math.min(511,(.5-Math.asin(ty)/Math.PI)*512|0),k=(v*1024+u)*4,o=(py*size+px)*4;
    const day=.3+.85*Math.max(0,Math.min(1,(x*L[0]-y*L[1]+z*L[2]+.25)/.8)),rim=Math.pow(1-z,2.4)*.7;
    img.data[o]=Math.min(255,src[k]*day*(1-rim)+128*rim);img.data[o+1]=Math.min(255,src[k+1]*day*(1-rim)+190*rim);img.data[o+2]=Math.min(255,src[k+2]*day*(1-rim)+255*rim);
    img.data[o+3]=255*Math.min(1,(1-Math.sqrt(r2))*R);
  }
  const tmp=document.createElement('canvas');tmp.width=tmp.height=size;tmp.getContext('2d').putImageData(img,0,0);
  ctx.drawImage(tmp,cx-R,cy-R);
}
// Each pack kind has its own night-sky palette: base gradient stops, then five nebula colours.
const PACK_SKIES={
  base:[['#2a2f74','#1a1c52','#0e1136'],['#7b52d6','#2f7fc0','#c25aa6','#3a4fd0','#5ad0d0']],
  africa:[['#5a2e3a','#3a1d2c','#1c0f1c'],['#e07a3a','#c2462e','#f0b04a','#8a3a6a','#f6d08a']],
  asia:[['#4a1f3c','#2c1430','#140b1e'],['#d6405a','#2fa58a','#f08aa6','#6a3aa6','#7ad6b8']],
  europe:[['#1f3f66','#142a4a','#0a1530'],['#3a8ad6','#6a5ad6','#7ad0e6','#2f5fb0','#c0d8ff']],
  americas:[['#1f4a46','#12302e','#081a1c'],['#2fc28a','#7a4ad6','#e6c04a','#2f7fa6','#8af0c0']],
  oceania:[['#0f4a5e','#0a3044','#051a28'],['#2fd6d0','#3a7ae6','#8af0e6','#1f9ab0','#d6fff8']],
  rare:[['#3a2458','#24163e','#120b22'],['#f0b43a','#b45ae6','#ffd97a','#7a3ac2','#ffe9b0']],
  gold:[['#8a5a14','#5e3a0c','#2e1c06'],['#ffd060','#f0a020','#fff0b0','#c87a18','#ffe9a0']],
  namesake:[['#5e2a3c','#42182a','#220a14'],['#ff9ab0','#ffc890','#ffe8ec','#c84a70','#ffd0d8']],
  past:[['#1c4a5e','#123244','#081a26'],['#7ae0e8','#b0a0ff','#e0fbff','#4a8ac8','#c8f4ff']],
};
function paintSpace(ctx,w,h,seed,kind='base'){
  const u=w/104,r=randomFor(seed,0x57a2c3),[base,neb]=PACK_SKIES[kind]??PACK_SKIES.base;
  let g=ctx.createLinearGradient(0,0,w*.6,h);
  g.addColorStop(0,base[0]);g.addColorStop(.5,base[1]);g.addColorStop(1,base[2]);
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  for(const [x,y,rad,c,a] of [[.18,.22,.6,neb[0],.45],[.88,.72,.62,neb[1],.38],[.62,.12,.42,neb[2],.24],[.22,.88,.5,neb[3],.32],[.8,.35,.3,neb[4],.14]]){
    const n=ctx.createRadialGradient(x*w,y*h,0,x*w,y*h,rad*w);n.addColorStop(0,rgba(c,a));n.addColorStop(1,rgba(c,0));ctx.fillStyle=n;ctx.fillRect(0,0,w,h);
  }
  const count=Math.round((w/u)*(h/u)*.034);
  for(let i=0;i<count;i++){const big=r()>.92;ctx.fillStyle=`rgba(255,255,255,${.25+r()*.75})`;ctx.beginPath();ctx.arc(r()*w,r()*h,(big?.32+r()*.3:.1+r()*.2)*u,0,TAU);ctx.fill();}
  for(let i=0;i<7;i++){
    const x=r()*w,y=r()*h,k=(.7+r()*1.3)*u;
    const glow=ctx.createRadialGradient(x,y,0,x,y,k*3);glow.addColorStop(0,'rgba(200,215,255,.5)');glow.addColorStop(1,'rgba(200,215,255,0)');ctx.fillStyle=glow;ctx.fillRect(x-k*3,y-k*3,k*6,k*6);
    ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(x,y-k*2);ctx.quadraticCurveTo(x,y,x+k*2,y);ctx.quadraticCurveTo(x,y,x,y+k*2);ctx.quadraticCurveTo(x,y,x-k*2,y);ctx.quadraticCurveTo(x,y,x,y-k*2);ctx.fill();
  }
}
const PACK_CHIPS={N:['#d9d1c1','#f3ede1','#5a5046'],R:['#1d4590','#4a86e6','#eef6ff'],SR:['#4f2796','#9c6cf0','#f8efff'],SSR:['#a86c0d','#f6d470','#3a2500'],UR:['#ff3d7f','#f5c400','#ffffff']};
function paintTierRow(ctx,cx,y,keys,scale=1){
  ctx.font=`750 ${3.3*scale}px Archive,sans-serif`;
  const pad=1.3*scale,gap=1.4*scale,h=4.8*scale,widths=keys.map(k=>ctx.measureText(k).width+pad*2);
  let x=cx-(widths.reduce((a,b)=>a+b,0)+gap*(keys.length-1))/2;
  keys.forEach((k,i)=>{
    const [a,b,ink]=PACK_CHIPS[k],w=widths[i];
    let g=ctx.createLinearGradient(x,0,x+w,0);
    if(k==='UR')['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7'].forEach((c,j,arr)=>g.addColorStop(j/(arr.length-1),c));
    else{g.addColorStop(0,a);g.addColorStop(.5,b);g.addColorStop(1,a);}
    ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(x,y-h/2,w,h,1);ctx.fill();
    ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(k,x+w/2,y+.2);
    x+=w+gap;
  });
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
// Packs drawn with a symbol instead of the globe, on a patterned ground instead of the night sky.
const SYMBOL_PACKS=new Set(['past','namesake']);
function paintPattern(ctx,w,h,kind){
  if(kind==='past'){ // 前世回忆: dusk teal and indigo, overlapping waves (seigaiha)
    let g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#16324f');g.addColorStop(.55,'#1d4b5e');g.addColorStop(1,'#0c1c30');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    const R=8;ctx.lineWidth=.32;
    for(let row=0,y=-R;y<h+R;row++,y+=R*.5)for(let x=(row%2?R:0)-R;x<w+R;x+=R*2)for(let k=0;k<3;k++){
      ctx.strokeStyle=`rgba(150,230,235,${.16-k*.035})`;ctx.beginPath();ctx.arc(x,y,R-k*2.4,Math.PI,TAU);ctx.stroke();}
    const fog=ctx.createRadialGradient(52,64,4,52,64,48);fog.addColorStop(0,'rgba(190,240,250,.32)');fog.addColorStop(1,'rgba(190,240,250,0)');ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
    return;
  }
  // 同名之缘: rose red, a lattice of small four-petal flowers
  let g=ctx.createLinearGradient(0,0,w*.5,h);g.addColorStop(0,'#7a1f3d');g.addColorStop(.5,'#9c2a48');g.addColorStop(1,'#4a0f24');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const S=9;ctx.strokeStyle='rgba(255,205,215,.13)';ctx.lineWidth=.3;
  for(let x=-h;x<w+h;x+=S){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h,h);ctx.stroke();ctx.beginPath();ctx.moveTo(x+h,0);ctx.lineTo(x,h);ctx.stroke();}
  for(let y=0;y<h+S;y+=S)for(let x=((y/S)%2?S/2:0);x<w+S;x+=S){
    ctx.fillStyle='rgba(255,215,190,.22)';for(let a=0;a<4;a++){ctx.beginPath();ctx.ellipse(x+Math.cos(a*Math.PI/2)*1.1,y+Math.sin(a*Math.PI/2)*1.1,.9,.55,a*Math.PI/2,0,TAU);ctx.fill();}
    ctx.fillStyle='rgba(255,230,160,.5)';ctx.beginPath();ctx.arc(x,y,.35,0,TAU);ctx.fill();}
  const glow=ctx.createRadialGradient(52,64,4,52,64,46);glow.addColorStop(0,'rgba(255,200,170,.3)');glow.addColorStop(1,'rgba(255,200,170,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
}
function paintSymbol(ctx,kind){
  const cx=52,cy=64.6;
  if(kind==='past'){ // an hourglass inside a ring of twelve hours
    ctx.strokeStyle='rgba(210,245,250,.85)';ctx.lineWidth=.6;ctx.beginPath();ctx.arc(cx,cy,23,0,TAU);ctx.stroke();
    ctx.lineWidth=.25;ctx.beginPath();ctx.arc(cx,cy,20.6,0,TAU);ctx.stroke();
    for(let i=0;i<12;i++){const a=i*Math.PI/6,big=i%3===0;ctx.fillStyle=big?'#ffe7a6':'rgba(210,245,250,.8)';ctx.beginPath();ctx.arc(cx+Math.sin(a)*21.8,cy-Math.cos(a)*21.8,big?.85:.45,0,TAU);ctx.fill();}
    const gold=ctx.createLinearGradient(cx-8,0,cx+8,0);gold.addColorStop(0,'#c8913a');gold.addColorStop(.5,'#ffe7a6');gold.addColorStop(1,'#b07a2a');
    ctx.fillStyle=gold;ctx.fillRect(cx-9,cy-15.5,18,2);ctx.fillRect(cx-9,cy+13.5,18,2);
    ctx.fillStyle='rgba(200,240,250,.22)';ctx.strokeStyle='rgba(225,250,255,.9)';ctx.lineWidth=.45;
    ctx.beginPath();ctx.moveTo(cx-7,cy-13.5);ctx.bezierCurveTo(cx-7,cy-4,cx-1.2,cy-2,cx-1,cy);ctx.bezierCurveTo(cx-1.2,cy+2,cx-7,cy+4,cx-7,cy+13.5);
    ctx.lineTo(cx+7,cy+13.5);ctx.bezierCurveTo(cx+7,cy+4,cx+1.2,cy+2,cx+1,cy);ctx.bezierCurveTo(cx+1.2,cy-2,cx+7,cy-4,cx+7,cy-13.5);ctx.closePath();ctx.fill();ctx.stroke();
    const sand=ctx.createLinearGradient(0,cy-10,0,cy+13);sand.addColorStop(0,'#ffd27a');sand.addColorStop(1,'#e8a040');ctx.fillStyle=sand;
    ctx.beginPath();ctx.moveTo(cx-5.2,cy-7.5);ctx.quadraticCurveTo(cx,cy-6,cx+5.2,cy-7.5);ctx.bezierCurveTo(cx+4,cy-3.5,cx+1,cy-1.6,cx,cy);ctx.bezierCurveTo(cx-1,cy-1.6,cx-4,cy-3.5,cx-5.2,cy-7.5);ctx.fill();
    ctx.fillRect(cx-.25,cy,.5,9.5);
    ctx.beginPath();ctx.moveTo(cx-6.6,cy+13.4);ctx.quadraticCurveTo(cx,cy+6.5,cx+6.6,cy+13.4);ctx.fill();
    for(const [x,y,s] of [[cx-15,cy-24,1],[cx+17,cy-19,.7],[cx+21,cy+18,.9],[cx-20,cy+15,.6]]){ctx.fillStyle='#e8fbff';ctx.beginPath();ctx.moveTo(x,y-s*2);ctx.quadraticCurveTo(x,y,x+s*2,y);ctx.quadraticCurveTo(x,y,x,y+s*2);ctx.quadraticCurveTo(x,y,x-s*2,y);ctx.quadraticCurveTo(x,y,x,y-s*2);ctx.fill();}
    return;
  }
  // two golden rings bound by one red thread
  const ring=(x,c1,c2)=>{const g=ctx.createLinearGradient(x-11,cy-11,x+11,cy+11);g.addColorStop(0,c1);g.addColorStop(.5,'#fff4c8');g.addColorStop(1,c2);ctx.strokeStyle=g;ctx.lineWidth=2.6;ctx.beginPath();ctx.arc(x,cy,10.5,0,TAU);ctx.stroke();};
  ring(cx-6.5,'#e0a43a','#a8661c');ring(cx+6.5,'#f0b84a','#b87422');
  // re-draw the left ring over the right one at the top crossing so they interlock
  {const g=ctx.createLinearGradient(cx-17,cy-11,cx+4,cy+11);g.addColorStop(0,'#e0a43a');g.addColorStop(.5,'#fff4c8');g.addColorStop(1,'#a8661c');ctx.strokeStyle=g;ctx.lineWidth=2.6;ctx.beginPath();ctx.arc(cx-6.5,cy,10.5,-.65,.05);ctx.stroke();}
  ctx.strokeStyle='#ff3a4a';ctx.lineWidth=.75;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(cx-30,cy+20);ctx.bezierCurveTo(cx-24,cy+4,cx-14,cy+24,cx-6.5,cy+10.5);ctx.bezierCurveTo(cx,cy-2,cx+2,cy+18,cx+6.5,cy+10.5);ctx.bezierCurveTo(cx+14,cy-4,cx+22,cy+22,cx+30,cy+14);ctx.stroke();
  ctx.lineCap='butt';
  for(const [x,y,s] of [[cx-20,cy-20,1],[cx+20,cy-17,.8],[cx+2,cy-24,.6]]){ctx.fillStyle='#ffe2ea';ctx.beginPath();ctx.moveTo(x,y-s*2);ctx.quadraticCurveTo(x,y,x+s*2,y);ctx.quadraticCurveTo(x,y,x,y+s*2);ctx.quadraticCurveTo(x,y,x-s*2,y);ctx.quadraticCurveTo(x,y,x,y-s*2);ctx.fill();}
}
// ---- pack faces: every family of pack has its own look, and foil packs never look like plain ones ----
const PACK_ART={ // ground, emblem, ink, accent, shape
  cn:['#c4161c','#ffd84a','#b0121a','#ffd84a','disc'],jp:['#f3efe6','#d7263d','#ffffff','#d7263d','disc'],kr:['#f3efe6','#1f4fa3','#ffffff','#d7263d','disc'],
  in:['#f08a24','#ffffff','#138808','#1c3f94','disc'],pk:['#0b5d3b','#ffffff','#0b5d3b','#ffffff','diamond'],vn:['#d62a1e','#ffde3a','#c41f14','#ffde3a','diamond'],
  th:['#2d3a8c','#ffffff','#c8102e','#c8102e','band'],ph:['#1846a8','#ffd23f','#c8102e','#ffffff','disc'],id:['#d6202a','#ffffff','#d6202a','#ffffff','band'],
  tr:['#d81f2a','#ffffff','#d81f2a','#ffffff','disc'],ir:['#1f8a4c','#ffffff','#c8102e','#c8102e','band'],ar:['#0f6b4a','#f3ecd8','#0f6b4a','#1a1a1a','diamond'],
  eg:['#1c5fa8','#f0c860','#f0c860','#ffe9a0','disc'],ng:['#118a4e','#ffffff','#118a4e','#ffffff','band'],et:['#1c8a3c','#ffd23f','#d62a1e','#d62a1e','disc'],
  ke:['#1c6b3a','#c8102e','#ffffff','#1a1a1a','band'],gb:['#1c2f6e','#ffffff','#c8102e','#c8102e','diamond'],fr:['#1f3fa0','#ffffff','#e1343f','#e1343f','band'],
  de:['#1a1a1a','#ffce00','#1a1a1a','#c8102e','band'],it:['#128c4a','#ffffff','#cf2a36','#cf2a36','disc'],es:['#c8102e','#ffc400','#8a1020','#ffc400','band'],
  gr:['#1464b4','#ffffff','#1464b4','#ffffff','diamond'],ru:['#f1f1f1','#1c4fb0','#ffffff','#d62a1e','band'],us:['#1c2f6e','#ffffff','#c8102e','#c8102e','disc'],
  mx:['#e9d29c','#1c8a3c','#1c8a3c','#c8102e','diamond'],br:['#159a48','#ffd400','#1c3f94','#1c3f94','diamond'],pe:['#d62a1e','#ffffff','#d62a1e','#ffffff','disc'],
  au:['#14285a','#ffffff','#14285a','#c8102e','diamond'],
  kid:['#ffb53a','#ffffff','','#ff5f7a',''],youth:['#2f9bff','#ffffff','','#ffe066',''],elder:['#6b5a4a','#f3e6c8','','#c9a24a',''],women:['#e0558a','#ffffff','','#ffd0e0',''],men:['#2f6fd0','#ffffff','','#bfe0ff',''],
  genius:['#3a2a7a','#ffe066','','#c9c2e8',''],beauty:['#b03a6a','#ffe9f0','','#f6c84e',''],lucky:['#1c8a4c','#b9f27a','','#ffe066',''],strong:['#7a2a1a','#f0d9c0','','#c9a24a',''],happy:['#ff8a3a','#ffe066','','#7a3a08',''],warrior:['#3a3f4a','#e3e8f0','','#c8102e',''],
  africa:['#b5541e','#2a1408','#f6c56a','#f6c56a','disc'],asia:['#8c1f4a','#ffd0dc','#8c1f4a','#2fa58a','disc'],europe:['#234f8a','#e8f0ff','#234f8a','#f0c860','disc'],
  americas:['#1f6f8a','#ffd23f','#167a5c','#9bd45a','disc'],oceania:['#0e7f9a','#ffe9b0','#0e6a86','#bff6ff','disc'],
};
const ERA_ART={ancient:['#6a4124','#2b170c','#f0c987'],antiquity:['#147078','#082e34','#f4ead0'],medieval:['#6e1d3a','#2a0a18','#efd2a6'],earlymodern:['#27497a','#0c1c36','#f3e3bd'],modern:['#1d4a5c','#08202a','#8fecf6']};
const FOILS={
  blue:[['#bfe0ff','#5b93f0','#1f4db8','#7fb4ff','#cfe8ff','#3f73d8'],'#0f2a6e'],
  purple:[['#e2c8ff','#9a63ee','#4a1ba6','#b488fa','#ecd8ff','#7038d0'],'#2a0d5e'],
  gold:[['#ffe9a0','#eab53a','#a66a08','#f2cc5e','#ffefb8','#c98a18'],'#4a2c05'],
};
const JEWEL_PACKS=new Set(['superRare','mega','gold']);
function packLook(key) {
  const name = String(key).split(':')[0], kind = packKind(key);
  const foil = ['blue', 'purple', 'gold'].includes(kind.shelf) ? kind.shelf : null;
  return {name, base: name, kind, family: 'neptunia', foil};
}
const packSpin=key=>{const look=packLook(key);return look.family==='symbol'?-999:look.family!=='globe'?-2000:look.kind.lon===null?-99:look.kind.lon*Math.PI/180;};
function paintFoil(ctx,w,h,tone,seed){
  const [stops]=FOILS[tone],r=randomFor(seed,0x51f0);
  const g=ctx.createLinearGradient(0,0,w,h);stops.forEach((c,i)=>g.addColorStop(i/(stops.length-1),c));ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  // prismatic bands
  const hues=['#ff7ad0','#7ad8ff','#fff3a0','#9dffd0','#c9a0ff'];
  ctx.save();ctx.globalCompositeOperation='soft-light';
  for(let i=0;i<14;i++){const x=-h+i*(w+h)/13,bw=3+r()*7;ctx.fillStyle=rgba(hues[i%hues.length],.5);ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+bw,0);ctx.lineTo(x+bw+h*.6,h);ctx.lineTo(x+h*.6,h);ctx.closePath();ctx.fill();}
  ctx.restore();
  for(let i=0;i<5;i++){const x=-h*.4+i*(w+h)/4;const s=ctx.createLinearGradient(x,0,x+16,0);s.addColorStop(0,'rgba(255,255,255,0)');s.addColorStop(.5,'rgba(255,255,255,.32)');s.addColorStop(1,'rgba(255,255,255,0)');ctx.save();ctx.transform(1,0,.6,1,0,0);ctx.fillStyle=s;ctx.fillRect(x-h*.3,0,16,h);ctx.restore();}
  for(let i=0;i<26;i++){const x=r()*w,y=r()*h,k=.5+r()*1.1;ctx.fillStyle='rgba(255,255,255,.95)';ctx.beginPath();ctx.moveTo(x,y-k*2);ctx.quadraticCurveTo(x,y,x+k*2,y);ctx.quadraticCurveTo(x,y,x,y+k*2);ctx.quadraticCurveTo(x,y,x-k*2,y);ctx.quadraticCurveTo(x,y,x,y-k*2);ctx.fill();}
}
function paintGround(ctx,w,h,c1,c2){
  const g=ctx.createLinearGradient(0,0,w*.3,h);g.addColorStop(0,c1);g.addColorStop(1,c2);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  const v=ctx.createRadialGradient(w/2,h*.42,10,w/2,h*.42,h*.7);v.addColorStop(0,'rgba(255,255,255,.14)');v.addColorStop(1,'rgba(0,0,0,.22)');ctx.fillStyle=v;ctx.fillRect(0,0,w,h);
}
const shade=(hex,k)=>{const [r,g,b]=hexRgb(hex).map(v=>Math.round(k<0?v*(1+k):v+(255-v)*k));return `rgb(${r},${g},${b})`;};
// One picture per country or continent, drawn around (0,0) inside ±30. c: main colour, a: accent.
const NATION_ICONS={
  kid(x,c,a,T){x.fillRect(-1.3,0,2.6,30);for(let i=0;i<4;i++){x.save();x.rotate(i*Math.PI/2);x.fillStyle=i%2?a:c;T.poly([[0,0],[0,-24],[15,-13]]);x.restore();}x.fillStyle=a;T.dot(0,0,3);},
  youth(x,c,a,T){T.poly([[-28,0],[29,-20],[4,26],[-2,8]]);x.fillStyle='rgba(0,0,0,.22)';T.poly([[29,-20],[4,26],[-2,8]]);x.strokeStyle=a;x.lineWidth=1.4;x.lineCap='round';x.setLineDash([3,4]);x.beginPath();x.moveTo(-30,24);x.quadraticCurveTo(-22,12,-10,14);x.stroke();x.setLineDash([]);},
  elder(x,c,a,T){x.beginPath();x.ellipse(-2,8,19,14,0,0,TAU);x.fill();T.poly([[14,2],[30,-8],[29,-2],[16,12]]);x.beginPath();x.ellipse(-2,-7,9,3,0,0,TAU);x.fill();T.dot(-2,-11,2.6);x.strokeStyle=c;x.lineWidth=3;x.beginPath();x.arc(-22,7,8,.7,TAU-.9);x.stroke();x.fillStyle=a;x.fillRect(-17,3,30,2.4);x.strokeStyle=a;x.lineWidth=1.6;x.lineCap='round';for(const k of [-8,3]){x.beginPath();x.moveTo(k,-18);x.bezierCurveTo(k+5,-23,k-5,-27,k,-32);x.stroke();}},
  women(x,c,a,T){x.strokeStyle=c;x.lineWidth=6;x.lineCap='round';x.beginPath();x.arc(0,-10,14,0,TAU);x.stroke();x.beginPath();x.moveTo(0,4);x.lineTo(0,29);x.moveTo(-11,17);x.lineTo(11,17);x.stroke();},
  men(x,c,a,T){x.strokeStyle=c;x.lineWidth=6;x.lineCap='round';x.lineJoin='round';x.beginPath();x.arc(-6,8,14,0,TAU);x.stroke();x.beginPath();x.moveTo(4,-2);x.lineTo(23,-21);x.moveTo(9,-22);x.lineTo(23.5,-21.5);x.lineTo(23,-7);x.stroke();},
  genius(x,c,a,T){for(let i=0;i<7;i++){const q=Math.PI+i*Math.PI/6;x.strokeStyle=c;x.lineWidth=2;x.lineCap='round';x.beginPath();x.moveTo(Math.cos(q)*23,-8+Math.sin(q)*23);x.lineTo(Math.cos(q)*29,-8+Math.sin(q)*29);x.stroke();}T.dot(0,-8,16);T.poly([[-9,4],[9,4],[7,12],[-7,12]]);x.fillStyle=a;x.fillRect(-7,13,14,4);x.fillRect(-5,18.500,10,3.500);T.dot(0,24,3);x.strokeStyle='rgba(0,0,0,.35)';x.lineWidth=1.5;x.beginPath();x.moveTo(-5,2);x.lineTo(-3,-8);x.lineTo(0,-3);x.lineTo(3,-8);x.lineTo(5,2);x.stroke();},
  beauty(x,c,a,T){x.fillStyle=a;x.beginPath();x.roundRect(-3.500,6,7,24,3.500);x.fill();x.beginPath();x.ellipse(0,-9,17,20,0,0,TAU);x.fill();x.fillStyle=c;x.beginPath();x.ellipse(0,-9,13,16,0,0,TAU);x.fill();x.strokeStyle='rgba(255,255,255,.9)';x.lineWidth=2;x.lineCap='round';x.beginPath();x.moveTo(-7,-14);x.lineTo(-1,-20);x.moveTo(-6,-6);x.lineTo(3,-15);x.stroke();},
  lucky(x,c,a,T){x.strokeStyle=c;x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(0,4);x.quadraticCurveTo(4,20,-6,30);x.stroke();for(let i=0;i<4;i++){x.save();x.translate(0,-4);x.rotate(i*Math.PI/2+Math.PI/4);x.fillStyle=c;x.beginPath();x.moveTo(0,0);x.bezierCurveTo(-16,-6,-12,-24,0,-15);x.bezierCurveTo(12,-24,16,-6,0,0);x.fill();x.restore();}x.fillStyle=a;T.dot(0,-4,2.6);},
  strong(x,c,a,T){x.fillRect(-18,-2.800,36,5.600);for(const s of [-1,1]){x.fillStyle=c;x.beginPath();x.roundRect(s<0?-29:21,-15,8,30,2.500);x.fill();x.fillStyle=a;x.beginPath();x.roundRect(s<0?-21:16,-10.500,5,21,2);x.fill();}},
  happy(x,c,a,T){T.dot(0,0,25);x.fillStyle=a;T.dot(-9,-6,3.200);T.dot(9,-6,3.200);x.strokeStyle=a;x.lineWidth=3.200;x.lineCap='round';x.beginPath();x.arc(0,1,14,.25,Math.PI-.25);x.stroke();},
  warrior(x,c,a,T){for(const s of [-1,1]){x.save();x.rotate(s*.72);x.fillStyle=c;T.poly([[-3,-26],[0,-33],[3,-26],[3,10],[-3,10]]);x.fillStyle=a;x.fillRect(-10,10,20,3.600);x.fillStyle=c;x.fillRect(-2.200,13.600,4.400,10);T.dot(0,25.500,3);x.restore();}},
  cn(x,c,a,T){for(let i=0;i<3;i++){const w=22+i*13,y=-19+i*11;T.poly([[-w/2-4,y+5],[-w/2+3,y],[w/2-3,y],[w/2+4,y+5]]);x.fillRect(-w/2+2,y+5,w-4,6);}T.dot(0,-22,2.6);x.fillRect(-27,16,54,4);x.fillRect(-31,21,62,4);x.fillStyle=a;x.fillRect(-3,7,6,9);},
  jp(x,c,a,T){T.dot(0,-7,20);x.fillStyle='#1a1a1a';T.poly([[-29,-8],[29,-8],[25,-2],[-25,-2]]);x.fillRect(-21,3,42,4);x.fillRect(-17,-2,5,30);x.fillRect(12,-2,5,30);},
  kr(x,c,a,T){x.rotate(-.55);T.dot(0,0,23);x.fillStyle=a;x.beginPath();x.arc(0,0,23,Math.PI,TAU);x.arc(11.5,0,11.5,0,Math.PI);x.arc(-11.5,0,11.5,0,Math.PI,true);x.fill();},
  in(x,c,a,T){x.fillRect(-28,-12,4,30);x.fillRect(24,-12,4,30);T.dot(-26,-13,3);T.dot(26,-13,3);x.fillRect(-17,-3,34,21);T.dot(0,-8,11);T.dot(-12,-5,4.5);T.dot(12,-5,4.5);x.fillRect(-.8,-27,1.6,9);x.fillRect(-31,18,62,4);x.fillStyle=a;x.beginPath();x.moveTo(-5,18);x.lineTo(-5,8);x.quadraticCurveTo(0,0,5,8);x.lineTo(5,18);x.fill();},
  pk(x,c,a,T){T.crescent(-3,0,22,9,-4,18);T.star(11,-4,8);},
  vn(x,c,a,T){x.beginPath();x.moveTo(0,-18);x.lineTo(30,10);x.quadraticCurveTo(0,20,-30,10);x.closePath();x.fill();x.strokeStyle='rgba(0,0,0,.28)';x.lineWidth=.8;for(const k of [-.6,-.2,.2,.6]){x.beginPath();x.moveTo(0,-18);x.lineTo(k*30,13.5-Math.abs(k)*4);x.stroke();}x.strokeStyle=c;x.lineWidth=1.6;x.beginPath();x.moveTo(-14,14);x.quadraticCurveTo(0,34,14,14);x.stroke();},
  th(x,c,a,T){x.fillRect(-25,19,50,5);x.fillRect(-20,13,40,6);x.beginPath();x.moveTo(-15,13);x.quadraticCurveTo(-15,-6,-4,-8);x.lineTo(4,-8);x.quadraticCurveTo(15,-6,15,13);x.fill();T.poly([[-3.5,-8],[0,-32],[3.5,-8]]);x.fillStyle=a;x.fillRect(-15,8,30,2);x.fillRect(-5,-12,10,2);},
  ph(x,c,a,T){T.dot(0,0,11);for(let i=0;i<8;i++){x.save();x.rotate(i*Math.PI/4);T.poly([[-4,-14],[0,-28],[4,-14]]);x.restore();}},
  id(x,c,a,T){for(let i=0;i<4;i++)x.fillRect(-29+i*6.5,16-i*8,58-i*13,7);x.beginPath();x.moveTo(-7,-8);x.quadraticCurveTo(-7,-20,0,-22);x.quadraticCurveTo(7,-20,7,-8);x.fill();x.fillRect(-1,-30,2,9);},
  tr(x,c,a,T){x.beginPath();x.moveTo(-6,14);x.bezierCurveTo(-30,-2,-22,-30,0,-30);x.bezierCurveTo(22,-30,30,-2,6,14);x.closePath();x.fill();x.fillStyle=a;x.beginPath();x.moveTo(-3,13);x.bezierCurveTo(-13,-2,-10,-28,0,-30);x.bezierCurveTo(10,-28,13,-2,3,13);x.closePath();x.globalAlpha=.35;x.fill();x.globalAlpha=1;x.fillStyle=c;x.fillRect(-5,20,10,8);x.strokeStyle=c;x.lineWidth=.9;x.beginPath();x.moveTo(-6,14);x.lineTo(-5,20);x.moveTo(6,14);x.lineTo(5,20);x.stroke();},
  ir(x,c,a,T){x.beginPath();x.moveTo(-12,-26);x.lineTo(12,-26);x.quadraticCurveTo(14,6,28,26);x.lineTo(-28,26);x.quadraticCurveTo(-14,6,-12,-26);x.moveTo(-9,26);x.lineTo(-9,6);x.quadraticCurveTo(-9,-8,0,-14);x.quadraticCurveTo(9,-8,9,6);x.lineTo(9,26);x.closePath();x.fill('evenodd');x.fillStyle=a;x.fillRect(-12,-22,24,2.5);},
  ar(x,c,a,T){x.beginPath();x.ellipse(-2,8,18,9,0,0,TAU);x.fill();T.poly([[12,3],[31,-9],[30,-3],[15,13]]);T.poly([[-9,0],[-2,-11],[5,0]]);T.dot(-2,-12,2.2);T.poly([[-10,16],[6,16],[10,22],[-14,22]]);x.strokeStyle=c;x.lineWidth=2.4;x.beginPath();x.arc(-22,6,7,.6,TAU-.9);x.stroke();x.strokeStyle=a;x.lineWidth=1.2;x.beginPath();x.moveTo(30,-12);x.bezierCurveTo(36,-20,22,-22,28,-30);x.stroke();},
  eg(x,c,a,T){x.fillStyle=a;T.dot(19,-19,6.5);x.fillStyle=c;T.poly([[-6,-22],[25,20],[-31,20]]);T.poly([[16,-2],[31,20],[1,20]]);x.fillStyle='rgba(0,0,0,.25)';T.poly([[-6,-22],[25,20],[4,20]]);T.poly([[16,-2],[31,20],[21,20]]);},
  ng(x,c,a,T){T.poly([[-17,-15],[17,-15],[6,6],[11,26],[-11,26],[-6,6]]);x.fillStyle=a;x.beginPath();x.ellipse(0,-15,17,5.5,0,0,TAU);x.fill();x.strokeStyle='rgba(0,0,0,.4)';x.lineWidth=1;x.beginPath();for(let i=0;i<5;i++){x.moveTo(-15+i*7.5,-11);x.lineTo(-5+i*2.5,6);x.lineTo(-11+i*7.5,-11);}x.stroke();x.fillStyle='rgba(0,0,0,.4)';x.fillRect(-7,4.5,14,2.4);},
  et(x,c,a,T){x.beginPath();x.moveTo(-17,-4);x.lineTo(17,-4);x.quadraticCurveTo(17,20,0,20);x.quadraticCurveTo(-17,20,-17,-4);x.fill();x.beginPath();x.ellipse(0,24,23,3,0,0,TAU);x.fill();x.strokeStyle=c;x.lineWidth=3;x.beginPath();x.arc(19,5,6.5,-1.2,1.4);x.stroke();x.strokeStyle=a;x.lineWidth=2;x.lineCap='round';for(const k of [-7,2,11]){x.beginPath();x.moveTo(k-2,-10);x.bezierCurveTo(k+4,-16,k-6,-20,k,-28);x.stroke();}},
  ke(x,c,a,T){x.strokeStyle='#f3efe6';x.lineWidth=2.2;x.lineCap='round';for(const s of [-1,1]){x.beginPath();x.moveTo(-26*s,26);x.lineTo(24*s,-24);x.stroke();x.fillStyle='#f3efe6';T.poly([[24*s,-24],[29*s,-31],[20*s,-27]]);T.poly([[24*s,-24],[29*s,-31],[27*s,-20]]);}x.fillStyle=c;x.beginPath();x.moveTo(0,-28);x.quadraticCurveTo(19,-8,0,28);x.quadraticCurveTo(-19,-8,0,-28);x.moveTo(0,-28);x.bezierCurveTo(20,-14,20,14,0,28);x.bezierCurveTo(-20,14,-20,-14,0,-28);x.fill();x.fillStyle='#f3efe6';x.beginPath();x.ellipse(0,0,3.6,13,0,0,TAU);x.fill();x.fillStyle=a;T.dot(0,-19,2.4);T.dot(0,19,2.4);},
  gb(x,c,a,T){x.fillRect(-8,-10,16,36);x.fillRect(-10.5,-24,21,15);T.poly([[-10,-24],[10,-24],[1.2,-38],[-1.2,-38]]);x.fillRect(-13,26,26,3.5);x.fillStyle=a;T.dot(0,-16.5,5.6);x.fillStyle=c;T.dot(0,-16.5,4);x.strokeStyle=a;x.lineWidth=1;x.beginPath();x.moveTo(0,-16.5);x.lineTo(0,-19.5);x.moveTo(0,-16.5);x.lineTo(2.4,-15.6);x.stroke();x.fillStyle='rgba(0,0,0,.3)';for(let i=0;i<4;i++)x.fillRect(-5.5+i*3,-4,1.4,26);},
  fr(x,c,a,T){x.beginPath();x.moveTo(-1.8,-32);x.lineTo(1.8,-32);x.quadraticCurveTo(4,2,20,28);x.lineTo(11,28);x.quadraticCurveTo(0,6,-11,28);x.lineTo(-20,28);x.quadraticCurveTo(-4,2,-1.8,-32);x.fill();x.fillRect(-7,-9,14,2.6);x.fillRect(-11.5,7,23,3.2);x.fillRect(-.6,-38,1.2,7);},
  de(x,c,a,T){x.fillRect(-29,-12,58,7);x.fillRect(-25,-16,50,4);x.fillRect(-7,-25,14,9);T.poly([[-4,-25],[0,-31],[4,-25]]);for(let i=0;i<6;i++)x.fillRect(-27+i*9.9,-5,4.5,25);x.fillRect(-31,20,62,4.5);},
  it(x,c,a,T){x.rotate(.1);x.fillRect(-10,-20,20,44);x.fillRect(-8,-28,16,8);x.fillStyle='rgba(0,0,0,.3)';for(let j=0;j<6;j++)for(let i=0;i<4;i++){x.beginPath();x.moveTo(-8.4+i*4.4,-13+j*7+4.6);x.lineTo(-8.4+i*4.4,-13+j*7+1.6);x.arc(-7+i*4.4,-13+j*7+1.6,1.4,Math.PI,0);x.lineTo(-5.6+i*4.4,-13+j*7+4.6);x.fill();}x.rotate(-.1);x.fillStyle=a;x.fillRect(-28,24,56,3);},
  es(x,c,a,T){x.rotate(.62);T.dot(0,13,13);T.dot(0,-2,9.5);x.fillRect(-2.4,-30,4.8,24);x.fillRect(-4,-37,8,8);x.fillStyle='rgba(0,0,0,.45)';T.dot(0,5,4);x.fillRect(-5,17,10,2.2);x.strokeStyle='rgba(0,0,0,.35)';x.lineWidth=.5;for(const k of [-1.2,0,1.2]){x.beginPath();x.moveTo(k,-30);x.lineTo(k,18);x.stroke();}},
  gr(x,c,a,T){x.strokeStyle=c;x.lineWidth=2.6;for(const s of [-1,1]){x.beginPath();x.moveTo(4*s,-21);x.quadraticCurveTo(17*s,-22,11*s,-6);x.stroke();}x.beginPath();x.moveTo(-6,-27);x.lineTo(6,-27);x.lineTo(4.5,-17);x.bezierCurveTo(19,-10,16,14,4,22);x.lineTo(7,28);x.lineTo(-7,28);x.lineTo(-4,22);x.bezierCurveTo(-16,14,-19,-10,-4.5,-17);x.closePath();x.fill();x.fillStyle=a;x.globalAlpha=.55;x.fillRect(-13,-3,26,2);x.fillRect(-13,3,26,2);x.globalAlpha=1;},
  ru(x,c,a,T){x.fillRect(-5.5,-6,11,30);x.fillRect(-20,4,8,20);x.fillRect(12,4,8,20);x.fillRect(-27,24,54,4);T.onion(0,-10,8.5);x.fillRect(-.7,-34,1.4,7);x.fillStyle=a;T.onion(-16,1,6);T.onion(16,1,6);},
  us(x,c,a,T){T.poly([[-4,6],[4,6],[2.6,30],[-2.6,30]]);T.poly([[-13,-3],[13,-3],[7,7],[-7,7]]);x.fillRect(-14,-6,28,3.4);x.fillStyle=a;x.beginPath();x.moveTo(0,-34);x.bezierCurveTo(4,-24,13,-20,9,-9);x.bezierCurveTo(8,-6,-8,-6,-9,-9);x.bezierCurveTo(-12,-17,-4,-18,-4,-25);x.bezierCurveTo(-2,-23,-1,-28,0,-34);x.fill();},
  mx(x,c,a,T){x.beginPath();x.roundRect(-5.5,-28,11,54,5.5);x.fill();x.strokeStyle=c;x.lineWidth=8;x.lineCap='round';x.lineJoin='round';x.beginPath();x.moveTo(-5,8);x.lineTo(-18,8);x.lineTo(-18,-8);x.moveTo(5,0);x.lineTo(18,0);x.lineTo(18,-17);x.stroke();x.fillStyle=a;T.dot(0,-29,3);T.dot(18,-21,2.4);x.fillStyle='rgba(0,0,0,.3)';x.beginPath();x.ellipse(0,27,24,2.6,0,0,TAU);x.fill();},
  br(x,c,a,T){x.fillStyle=a;x.beginPath();x.moveTo(-31,30);x.quadraticCurveTo(0,6,31,30);x.fill();x.fillStyle=c;T.dot(0,-24,4.2);x.fillRect(-29,-17,58,5.6);T.poly([[-6,-17],[6,-17],[8.5,19],[-8.5,19]]);},
  pe(x,c,a,T){x.beginPath();x.roundRect(-18,0,28,13,5);x.fill();x.fillRect(-16,10,4,17);x.fillRect(-9,10,3.6,16);x.fillRect(0,10,3.6,16);x.fillRect(5.5,10,4,17);x.beginPath();x.roundRect(4,-22,7.5,28,3);x.fill();x.beginPath();x.roundRect(4,-28,15,8,3.4);x.fill();T.poly([[5,-27],[6.5,-35],[9.5,-27]]);T.dot(-18.5,3,3);x.fillStyle=a;x.fillRect(-12,0,15,7.5);x.fillStyle='rgba(0,0,0,.4)';T.dot(14.5,-25,1);},
  au(x,c,a,T){const sail=(px,h)=>{x.beginPath();x.moveTo(px,18);x.quadraticCurveTo(px-3,18-h*.95,px+h*.6,18-h);x.quadraticCurveTo(px+h*.42,18-h*.35,px+h*.8,18);x.closePath();x.fill();};sail(-30,22);sail(-17,34);sail(2,25);sail(14,15);x.fillRect(-31,18,62,4);x.strokeStyle=a;x.lineWidth=1.5;x.lineCap='round';x.beginPath();for(let i=0;i<4;i++){x.moveTo(-28+i*15,28);x.quadraticCurveTo(-24+i*15,24.5,-20+i*15,28);}x.stroke();},
  africa(x,c,a,T){x.fillStyle=a;T.dot(13,-13,11);x.fillStyle=c;T.poly([[-2.5,26],[2.5,26],[3.5,-2],[-3.5,-2]]);x.strokeStyle=c;x.lineWidth=2.4;x.lineCap='round';x.beginPath();x.moveTo(0,6);x.lineTo(-14,-8);x.moveTo(0,4);x.lineTo(14,-6);x.stroke();x.beginPath();x.ellipse(0,-9,28,7,0,0,TAU);x.fill();x.beginPath();x.ellipse(-9,-15,13,5,0,0,TAU);x.fill();x.fillRect(-31,26,62,2.4);},
  asia(x,c,a,T){x.fillStyle=a;x.beginPath();x.ellipse(0,20,29,6,0,0,TAU);x.fill();const petal=(r,l,w,col)=>{x.save();x.rotate(r);x.fillStyle=col;x.beginPath();x.moveTo(0,0);x.bezierCurveTo(-w,-l*.4,-w*.7,-l*.8,0,-l);x.bezierCurveTo(w*.7,-l*.8,w,-l*.4,0,0);x.fill();x.strokeStyle='rgba(0,0,0,.18)';x.lineWidth=.6;x.stroke();x.restore();};x.translate(0,19);for(const r of [-1.25,1.25])petal(r,27,9,c);for(const r of [-.7,.7])petal(r,33,10,c);petal(0,38,11,c);},
  europe(x,c,a,T){T.poly([[-9,28],[9,28],[5,-6],[-5,-6]]);T.dot(0,-8,6);x.fillStyle='rgba(0,0,0,.4)';x.fillRect(-2.5,18,5,10);x.fillStyle=a;x.translate(0,-8);x.rotate(.42);for(let i=0;i<4;i++){x.rotate(Math.PI/2);T.poly([[2,-1.2],[27,-1.2],[27,5.5],[6,5.5]]);x.fillRect(0,-1.2,27,1.6);}T.dot(0,0,2.4);},
  americas(x,c,a,T){x.beginPath();x.ellipse(0,-5,9.5,24,0,0,TAU);x.fill();x.fillStyle='rgba(0,0,0,.2)';for(let j=0;j<9;j++)for(let i=0;i<3;i++)T.dot(-5+i*5+(j%2?2.2:0)*.4,-24+j*5,.9);x.fillStyle=a;for(const s of [-1,1]){x.beginPath();x.moveTo(0,30);x.quadraticCurveTo(-25*s,16,-15*s,-12);x.quadraticCurveTo(-9*s,10,0,30);x.fill();}},
  oceania(x,c,a,T){x.beginPath();x.moveTo(-26,22);x.quadraticCurveTo(-2,6,24,22);x.fill();x.strokeStyle=c;x.lineWidth=3;x.lineCap='round';x.beginPath();x.moveTo(-4,14);x.quadraticCurveTo(-6,-6,4,-16);x.stroke();x.lineWidth=2.6;for(const [ex,ey,cx2,cy2] of [[24,-12,16,-26],[-16,-12,-8,-26],[22,-24,12,-30],[-8,-28,0,-26],[10,-2,14,-14]]){x.beginPath();x.moveTo(4,-16);x.quadraticCurveTo(cx2,cy2,ex,ey);x.stroke();}x.strokeStyle=a;x.lineWidth=1.6;x.beginPath();for(let i=0;i<4;i++){x.moveTo(-30+i*16,28);x.quadraticCurveTo(-26+i*16,24.5,-22+i*16,28);}x.stroke();},
};
function paintNation(ctx,look){
  const [ground,c,,a]=PACK_ART[look.base],cx=52,cy=look.foil?68:62;
  const T={
    poly(p){ctx.beginPath();p.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();ctx.fill();},
    dot(px,py,r){ctx.beginPath();ctx.arc(px,py,r,0,TAU);ctx.fill();},
    star(px,py,r){ctx.beginPath();for(let i=0;i<10;i++){const q=i*Math.PI/5-Math.PI/2,k=i%2?r*.42:r;ctx.lineTo(px+Math.cos(q)*k,py+Math.sin(q)*k);}ctx.closePath();ctx.fill();},
    crescent(px,py,R,dx,dy,r){ctx.save();ctx.beginPath();ctx.rect(-60,-60,120,120);ctx.arc(px+dx,py+dy,r,0,TAU,true);ctx.clip('evenodd');T.dot(px,py,R);ctx.restore();},
    onion(px,py,r){ctx.beginPath();ctx.moveTo(px,py-2.3*r);ctx.bezierCurveTo(px+.3*r,py-1.3*r,px+1.45*r,py-.8*r,px+.8*r,py+.4*r);ctx.lineTo(px-.8*r,py+.4*r);ctx.bezierCurveTo(px-1.45*r,py-.8*r,px-.3*r,py-1.3*r,px,py-2.3*r);ctx.fill();},
  };
  if(look.foil){ // on foil the picture sits in a medallion of the country's own colour
    ctx.save();ctx.shadowColor='rgba(0,0,30,.45)';ctx.shadowBlur=6;ctx.shadowOffsetY=2;const g=ctx.createRadialGradient(cx-8,cy-10,3,cx,cy,33);g.addColorStop(0,shade(ground,.14));g.addColorStop(1,shade(ground,-.22));ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,31,0,TAU);ctx.fill();ctx.restore();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(cx,cy,31,0,TAU);ctx.stroke();
  }else{const glow=ctx.createRadialGradient(cx,cy,4,cx,cy,44);glow.addColorStop(0,'rgba(255,255,255,.2)');glow.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=glow;ctx.fillRect(0,14,104,100);}
  ctx.save();ctx.translate(cx,cy);const k=look.foil?.74:1.06;ctx.scale(k,k);
  if(!look.foil){ctx.shadowColor='rgba(0,0,0,.3)';ctx.shadowBlur=3;ctx.shadowOffsetY=1.5;}
  ctx.fillStyle=c;ctx.strokeStyle=c;ctx.lineJoin='round';
  NATION_ICONS[look.base](ctx,c,a,T);
  ctx.restore();
}
function paintEraIcon(ctx,era,c){
  const cx=52,cy=62;ctx.fillStyle=c;ctx.strokeStyle=c;ctx.lineWidth=2;ctx.lineJoin='round';ctx.lineCap='round';
  const glow=ctx.createRadialGradient(cx,cy,4,cx,cy,40);glow.addColorStop(0,rgba(c,.3));glow.addColorStop(1,rgba(c,0));ctx.fillStyle=glow;ctx.fillRect(0,18,104,90);ctx.fillStyle=c;
  if(era==='ancient'){ // a fire on crossed logs
    ctx.beginPath();ctx.moveTo(cx,cy-30);ctx.bezierCurveTo(cx+8,cy-18,cx+20,cy-10,cx+16,cy+6);ctx.bezierCurveTo(cx+14,cy+17,cx-14,cy+17,cx-16,cy+6);ctx.bezierCurveTo(cx-19,cy-4,cx-9,cy-8,cx-8,cy-18);ctx.bezierCurveTo(cx-4,cy-14,cx-2,cy-22,cx,cy-30);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.moveTo(cx,cy-10);ctx.bezierCurveTo(cx+9,cy-2,cx+8,cy+12,cx,cy+12);ctx.bezierCurveTo(cx-8,cy+12,cx-7,cy+2,cx,cy-10);ctx.fill();
    ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(cx-24,cy+16);ctx.lineTo(cx+24,cy+28);ctx.moveTo(cx+24,cy+16);ctx.lineTo(cx-24,cy+28);ctx.stroke();
  }else if(era==='antiquity'){ // a temple front
    ctx.beginPath();ctx.moveTo(cx,cy-30);ctx.lineTo(cx+30,cy-12);ctx.lineTo(cx-30,cy-12);ctx.closePath();ctx.fill();
    ctx.fillRect(cx-28,cy-9,56,4);for(let i=0;i<5;i++)ctx.fillRect(cx-25+i*11.5,cy-3,5,24);
    ctx.fillRect(cx-29,cy+22,58,4);ctx.fillRect(cx-33,cy+27,66,4);
  }else if(era==='medieval'){ // a castle
    const tower=(x,w,top)=>{ctx.fillRect(x,top+5,w,cy+30-top-5);for(let i=0;i<3;i++)ctx.fillRect(x+i*(w-4)/2,top,4,6);};
    tower(cx-30,16,cy-26);tower(cx+14,16,cy-26);tower(cx-14,28,cy-8);
    ctx.fillStyle='rgba(0,0,0,.45)';ctx.beginPath();ctx.moveTo(cx-6,cy+30);ctx.lineTo(cx-6,cy+16);ctx.arc(cx,cy+16,6,Math.PI,0);ctx.lineTo(cx+6,cy+30);ctx.fill();
    ctx.fillRect(cx-24,cy-12,4,8);ctx.fillRect(cx+20,cy-12,4,8);
  }else if(era==='earlymodern'){ // a ship under sail
    ctx.beginPath();ctx.moveTo(cx-30,cy+12);ctx.lineTo(cx+32,cy+12);ctx.quadraticCurveTo(cx+24,cy+28,cx+10,cy+28);ctx.lineTo(cx-16,cy+28);ctx.quadraticCurveTo(cx-26,cy+26,cx-30,cy+12);ctx.fill();
    ctx.fillRect(cx-1.5,cy-32,3,44);
    ctx.beginPath();ctx.moveTo(cx+4,cy-30);ctx.quadraticCurveTo(cx+30,cy-12,cx+26,cy+7);ctx.lineTo(cx+4,cy+7);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(cx-4,cy-22);ctx.quadraticCurveTo(cx-24,cy-8,cx-22,cy+7);ctx.lineTo(cx-4,cy+7);ctx.closePath();ctx.fill();
    ctx.lineWidth=1.6;ctx.beginPath();for(let i=0;i<3;i++){ctx.moveTo(cx-36+i*24,cy+34);ctx.quadraticCurveTo(cx-30+i*24,cy+30,cx-24+i*24,cy+34);}ctx.stroke();
  }else{ // a skyline
    const b=[[cx-32,cy-2,12],[cx-18,cy-22,13],[cx-3,cy-10,11],[cx+10,cy-30,12],[cx+24,cy+2,10]];
    for(const [x,top,w] of b)ctx.fillRect(x,top,w,cy+30-top);
    ctx.fillRect(cx+15.2,cy-38,1.6,9);
    ctx.fillStyle='rgba(0,0,0,.4)';for(const [x,top,w] of b)for(let y=top+4;y<cy+26;y+=6)for(let k=0;k<2;k++)ctx.fillRect(x+2.2+k*(w-6.4),y,2,3);
  }
}
function paintJewel(ctx,name){
  const cx=52,cy=62,dark=name==='gold'?'#3a2206':'#1e0b45',rim=name==='gold'?'#ffe9a0':'#e9d2ff';
  ctx.save();ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=6;ctx.shadowOffsetY=2;
  const d=ctx.createRadialGradient(cx-8,cy-10,2,cx,cy,30);d.addColorStop(0,shade(dark,.25));d.addColorStop(1,dark);ctx.fillStyle=d;ctx.beginPath();ctx.arc(cx,cy,29,0,TAU);ctx.fill();ctx.restore();
  ctx.strokeStyle=rim;ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(cx,cy,29,0,TAU);ctx.stroke();ctx.lineWidth=.4;ctx.beginPath();ctx.arc(cx,cy,25.6,0,TAU);ctx.stroke();
  if(name==='gold'){ // crown
    const g=ctx.createLinearGradient(0,cy-18,0,cy+16);g.addColorStop(0,'#fff3b8');g.addColorStop(.5,'#f5c64e');g.addColorStop(1,'#c9891a');ctx.fillStyle=g;
    ctx.beginPath();ctx.moveTo(cx-19,cy+10);ctx.lineTo(cx-21,cy-10);ctx.lineTo(cx-10,cy);ctx.lineTo(cx,cy-17);ctx.lineTo(cx+10,cy);ctx.lineTo(cx+21,cy-10);ctx.lineTo(cx+19,cy+10);ctx.closePath();ctx.fill();
    ctx.fillRect(cx-19,cy+12,38,4.5);
    for(const [x,y] of [[cx-21,cy-11],[cx,cy-18],[cx+21,cy-11]]){ctx.beginPath();ctx.arc(x,y,2.6,0,TAU);ctx.fill();}
    ctx.fillStyle='#d7263d';ctx.beginPath();ctx.arc(cx,cy+3,2.6,0,TAU);ctx.fill();ctx.fillStyle='#2f7bff';for(const x of [cx-10,cx+10]){ctx.beginPath();ctx.arc(x,cy+5,1.8,0,TAU);ctx.fill();}
  }else if(name==='superRare'){ // a cut gem
    const P=[[cx-10,cy-16],[cx+10,cy-16],[cx+20,cy-5],[cx,cy+20],[cx-20,cy-5]],F=[['#ffffff','#d9b8ff',[0,1,5]],['#c79bff','#8a4df0',[1,2,5]],['#9a5cf5','#5a22c0',[2,3,5]],['#b98cff','#6a30d0',[3,4,5]],['#f1e2ff','#b98cff',[4,0,5]]],Q=[...P,[cx,cy-5]];
    for(const [a,b,idx] of F){const g=ctx.createLinearGradient(cx-20,cy-16,cx+20,cy+20);g.addColorStop(0,a);g.addColorStop(1,b);ctx.fillStyle=g;ctx.beginPath();idx.forEach((i,k)=>k?ctx.lineTo(...Q[i]):ctx.moveTo(...Q[i]));ctx.closePath();ctx.fill();}
    ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=.5;ctx.beginPath();P.forEach((p,i)=>i?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.stroke();
  }else{ // ten cards: a fan and the number
    for(const [a,c] of [[-.42,'#8a55e0'],[-.14,'#b888f8'],[.14,'#d9b8ff'],[.42,'#f7e8ff']]){ctx.save();ctx.translate(cx,cy+16);ctx.rotate(a);ctx.fillStyle=c;ctx.strokeStyle='#2a0d5e';ctx.lineWidth=.6;ctx.beginPath();ctx.roundRect(-7,-33,14,20,1.6);ctx.fill();ctx.stroke();ctx.restore();}
    ctx.font='750 17px Archive,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=2.4;ctx.strokeStyle='#1e0b45';ctx.strokeText('×10',cx,cy+10);ctx.fillStyle='#ffe9a0';ctx.fillText('×10',cx,cy+10);ctx.textAlign='left';ctx.textBaseline='alphabetic';
  }
}
const FAMOUS_REGION_EMBLEMS={
  europe:'M-7 2L-5-2-2-4-3-7 1-11 4-9 3-5 6-7 10-5 9 0 6 1 5 4 2 3 1 8-2 5-4 7-8 5Z M-8-5L-7-9-5-6-6-3Z',
  asia:'M-11-4L-7-7-2-6 1-9 7-8 11-5 8-2 7 2 4 5 2 3 4 8 2 9-2 3-4 7-8 4-11 1Z M8 3L10 0 11 2 9 5Z',
  americas:'M-10-9L-4-11 3-9 6-11 9-8 5-6 3-2-1 0 2 2 2 4-2 2-6-2-8-5Z M2 3L7 3 10 6 7 9 5 11 3 10 3 7 1 5Z',
};
function paintFamousEmblem(ctx,kind){
  const gold=kind.shelf==='gold',rim=gold?'#fff0b1':'#ebd7ff',ink=gold?'#4a2c05':'#2a0d5e';
  ctx.save();ctx.translate(52,63);
  const field=ctx.createRadialGradient(-8,-11,3,0,0,30);
  field.addColorStop(0,gold?'#9b5815':'#6938a3');field.addColorStop(1,ink);
  ctx.fillStyle=field;ctx.strokeStyle=rim;ctx.lineWidth=1.5;
  ctx.beginPath();ctx.arc(0,0,29,0,TAU);ctx.fill();ctx.stroke();
  ctx.lineWidth=.55;ctx.beginPath();ctx.arc(0,0,25.8,0,TAU);ctx.stroke();
  const relief=ctx.createLinearGradient(-12,-19,13,20);
  relief.addColorStop(0,'#ffffff');relief.addColorStop(.44,rim);relief.addColorStop(1,gold?'#cd8c35':'#a171e8');
  ctx.fillStyle=relief;
  ctx.beginPath();
  ctx.moveTo(-16,18);ctx.quadraticCurveTo(-14,12,-6,9);ctx.lineTo(-5,3);
  ctx.bezierCurveTo(-12,0,-13,-12,-7,-17);ctx.bezierCurveTo(-2,-22,7,-19,9,-13);
  ctx.lineTo(10,-7);ctx.lineTo(14,-3);ctx.lineTo(11,-1);ctx.lineTo(10,3);
  ctx.quadraticCurveTo(9,5,5,4);ctx.lineTo(5,10);ctx.quadraticCurveTo(14,12,17,18);
  ctx.closePath();ctx.fill();
  ctx.fillStyle=ink;ctx.beginPath();ctx.arc(7,-8,1,0,TAU);ctx.fill();
  ctx.fillStyle=rim;
  if(kind.region){
    ctx.fillStyle=ink;ctx.beginPath();ctx.arc(22,16,12.5,0,TAU);ctx.fill();ctx.stroke();
    ctx.translate(22,16);ctx.scale(.82,.82);ctx.fillStyle=rim;
    ctx.fill(new Path2D(FAMOUS_REGION_EMBLEMS[kind.region]));
  }else if(gold){
    for(const side of [-1,1]){
      ctx.save();ctx.scale(side,1);
      for(let i=0;i<5;i++){
        const angle=.55+i*.25;
        const x=22*Math.sin(angle),y=22*Math.cos(angle);
        ctx.beginPath();ctx.ellipse(x,y,1.15,3.25,angle-.6,0,TAU);ctx.fill();
      }
      ctx.restore();
    }
  }else{
    for(const x of [-19,19]){
      ctx.beginPath();ctx.moveTo(x,-9);ctx.lineTo(x+3,-5);ctx.lineTo(x,-1);ctx.lineTo(x-3,-5);ctx.closePath();ctx.fill();
    }
  }
  ctx.restore();
}
function paintFamousTitle(ctx,title,ink,back){
  const words=title.split(/\s+/),lines=[title];
  let size=8.5;
  ctx.font=`750 ${size}px Archive,sans-serif`;
  if(ctx.measureText(title).width>84&&words.length>1){
    let best=Infinity;
    for(let split=1;split<words.length;split++){
      const first=words.slice(0,split).join(' '),second=words.slice(split).join(' ');
      const width=Math.max(ctx.measureText(first).width,ctx.measureText(second).width);
      if(width<best){best=width;lines.splice(0,lines.length,first,second);}
    }
  }
  const width=Math.max(...lines.map(line=>ctx.measureText(line).width));
  if(width>84){size*=84/width;ctx.font=`750 ${size}px Archive,sans-serif`;}
  const center=back?77:106;
  if(!back){
    const w=Math.min(width,84)+10;
    ctx.fillStyle=rgba(ink,.93);ctx.strokeStyle='#ffffffbf';ctx.lineWidth=.5;
    ctx.beginPath();ctx.roundRect(52-w/2,96,w,21,4);ctx.fill();ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=back?ink:'#ffffff';
  lines.forEach((line,i)=>ctx.fillText(line,52,center+(i-(lines.length-1)/2)*10));
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
}
function paintEmblem(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.strokeStyle = color;
  ctx.lineWidth = .075;
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-.7, -.7, 1.4, 1.4);
  ctx.rotate(-Math.PI / 4);
  ctx.beginPath();
  ctx.moveTo(-.6, 0); ctx.lineTo(.6, 0);
  ctx.moveTo(0, -.6); ctx.lineTo(0, .6);
  ctx.stroke();
  ctx.restore();
}
function paintLabel(canvas, back, flatGlobe, packKey = pack3d.packKey) {
  const ctx = canvas.getContext('2d'), scale = canvas.width / 104;
  const {kind, name, foil} = packLook(packKey);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (kind.pilot) {
    paintPilotCover(ctx, kind, packCards(packKey), back);
    return;
  }
  const colors = {vii: ['#32243f', '#944f87'], reverse: ['#273264', '#7763c0'], svs: ['#3e2858', '#9275be']};
  const [dark, light] = colors[name] ?? ['#2e1d50', '#7660ad'];
  if (foil) paintFoil(ctx, 104, 150, foil, back ? 11 : 7);
  else paintGround(ctx, 104, 150, light, dark);
  const ink = foil ? FOILS[foil][1] : '#f7f0ff';
  ctx.strokeStyle = ink; ctx.lineWidth = .5;
  ctx.strokeRect(5, 15.5, 94, 119);
  for (const y of [2, 139]) {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff55' : '#23123260';
      ctx.fillRect(0, y + i * 1.8, 104, .65);
    }
  }
  ctx.fillStyle = ink; ctx.textAlign = 'center';
  ctx.font = '650 5px system-ui,sans-serif'; ctx.fillText('G A M I N D U S T R I', 52, 28);
  paintEmblem(ctx, 52, back ? 64 : 61, back ? 14 : 23, ink);
  ctx.fillStyle = ink; ctx.font = '750 9px system-ui,sans-serif';
  ctx.fillText(back ? '海王星 · 次元图鉴' : kind.name, 52, 102, 85);
  ctx.font = '600 6px system-ui,sans-serif';
  ctx.fillText(packCards(packKey) + ' 张', 52, 114);
  if (!back) paintTierRow(ctx, 52, 124, packTiers(packKey), .88);
}
const PACK_VS=`
attribute vec3 aP;
uniform mat3 uM;uniform float uTear,uPass,uFly,uAspect,uKappa,uScale;
varying vec2 vUV;varying float vSide,vTheta;
const float HH=1.4423;const float V0=.118;
float pillow(vec2 uv){float x=abs(uv.x*2.-1.);float fu=pow(max(1.-x*x*x,0.),.7);float gv=smoothstep(.085,.22,uv.y)*smoothstep(.915,.78,uv.y);return .17*fu*gv+.004;}
void main(){
  vec2 uv=aP.xy;
  vec3 p=vec3(uv.x*2.-1.,(1.-2.*uv.y)*HH,aP.z*pillow(uv));
  float th=0.;
  if(uPass>.5){
    float px=uTear*2.-1.,yl=(1.-2.*V0)*HH,d=max(0.,px-p.x),k=max(uKappa,.001),h=p.y-yl;
    th=k*d;
    if(d>0.){p.xy=vec2(px,yl)+vec2(-sin(th)/k,(1.-cos(th))/k)+h*vec2(sin(th),cos(th));p.z+=d*.24;}
    p.xy+=uFly*vec2(1.5,2.4);p.z+=uFly*.9;
  }
  vTheta=th;vUV=uv;vSide=aP.z;
  vec3 q=uM*(p*uScale);
  float w=9.-q.z;
  gl_Position=vec4(q.x*4.333/uAspect,q.y*4.333,-q.z*.3,w);
}`;
const PACK_FS=`
precision highp float;
uniform sampler2D uTex,uTexB,uTexE;uniform mat3 uM;uniform float uTear,uPass,uTime,uAlpha,uSpin;uniform vec3 uGlow;
varying vec2 vUV;varying float vSide,vTheta;
const float HH=1.4423;const float V0=.118;
float tri(float x){return abs(fract(x)-.5)*2.;}
float pillow(vec2 uv){float x=abs(uv.x*2.-1.);float fu=pow(max(1.-x*x*x,0.),.7);float gv=smoothstep(.085,.22,uv.y)*smoothstep(.915,.78,uv.y);return .17*fu*gv+.004;}
vec2 globe(vec2 uv){return (vec2(uv.x*2.-1.,(1.-2.*uv.y)*HH)-vec2(0.,.2))/.46;}
float height(vec2 uv,float side){
  float h=pillow(uv);
  float seal=1.-smoothstep(.083,.092,uv.y)*smoothstep(.917,.908,uv.y);
  h+=seal*.0055*sin(uv.x*276.46);
  float dS=min(abs(uv.y-.09),abs(uv.y-.91));
  h+=(1.-seal)*.0024*sin(uv.x*58.+sin(uv.y*9.)*1.6)*exp(-dS*11.);
  h+=.0035*sin(uv.x*7.+uv.y*5.+sin(uv.y*11.)*2.);
  if(side>0.&&uSpin>-1500.){float r2=dot(globe(uv),globe(uv));if(r2<1.)h+=.21*sqrt(1.-r2);}
  return h;
}
void main(){
  vec2 uv=vUV;
  float zz=.011*tri(uv.x*26.);
  if(uv.y<zz||uv.y>1.-zz)discard;
  float jag=V0+.008*(tri(uv.x*23.7)-.5)+.005*(tri(uv.x*61.3+.3)-.5);
  bool strip=uv.y<jag;
  if(uPass<.5){if(strip&&uv.x<uTear)discard;}else{if(!strip||uv.x>uTear)discard;}
  float e=.0022;
  float hx=(height(uv+vec2(e,0.),vSide)-height(uv-vec2(e,0.),vSide))/(4.*e);
  float hy=-(height(uv+vec2(0.,e),vSide)-height(uv-vec2(0.,e),vSide))/(4.*e*HH);
  vec3 N=normalize(vec3(-hx,-hy,1.));
  if(uPass>.5){float c=cos(vTheta),s=sin(vTheta);N.xy=vec2(N.x*c+N.y*s,-N.x*s+N.y*c);}
  if(vSide<0.)N=-N;
  vec3 Nw=normalize(uM*N);
  bool inner=Nw.z<0.;
  if(inner)Nw=-Nw;
  vec3 alb=vSide>0.?texture2D(uTex,uv).rgb:texture2D(uTexB,vec2(1.-uv.x,uv.y)).rgb;
  vec3 L1=normalize(vec3(-.5,.75,.8)),L2=normalize(vec3(.75,.15,.5)),V=vec3(0.,0.,1.);
  float diff=.5+.5*max(dot(Nw,L1),0.)+.12*max(dot(Nw,L2),0.);
  float sp=pow(max(dot(Nw,normalize(L1+V)),0.),70.)*1.1+pow(max(dot(Nw,normalize(L2+V)),0.),22.)*.22;
  vec3 R=reflect(-V,Nw);
  float env=pow(.5+.5*sin(R.y*7.+R.x*3.5+1.2),7.)*.27+pow(.5+.5*sin(R.x*5.-R.y*2.+3.),10.)*.12;
  float fres=pow(1.-Nw.z,3.);
  vec3 col=alb*diff+(sp+env)*vec3(1.,.97,.92)+fres*vec3(.62,.68,1.)*.38;
  if(vSide>0.){
    vec2 e=globe(uv);float r=length(e);
    if(r<1.&&uSpin>-500.){
      vec3 n=vec3(e,sqrt(1.-r*r));
      vec3 t=vec3(n.x*.917-n.y*.399,n.x*.399+n.y*.917,n.z);
      float a=uSpin<-9.?uTime*.2+1.9:uSpin+.32*sin(uTime*.35);
      vec3 q=vec3(t.x*cos(a)+t.z*sin(a),t.y,-t.x*sin(a)+t.z*cos(a));
      vec3 tex=texture2D(uTexE,vec2(atan(q.x,q.z)/6.2832+.5,.5-asin(clamp(q.y,-1.,1.))/3.1416)).rgb;
      vec3 Ns=normalize(uM*n);if(Ns.z<0.)Ns=-Ns;
      float day=smoothstep(-.3,.55,dot(Ns,L1));
      float sea=step(tex.r*1.45,tex.b)*step(tex.g,tex.b);
      vec3 ec=tex*(.26+.9*day)+sea*pow(max(dot(Ns,normalize(L1+V)),0.),34.)*.7+pow(max(dot(Ns,normalize(L1+V)),0.),120.)*.5;
      ec=mix(ec,vec3(.5,.76,1.),pow(1.-Ns.z,2.3)*.8);
      col=mix(col,ec,smoothstep(1.,.965,r));
    }
  }
  if(inner)col=vec3(.74,.76,.9)*(.3+.45*diff)+uGlow*.75+sp*.3;
  float edge=smoothstep(.0055,.0,abs(uv.y-jag))*step(uv.x,uTear+.004);
  col=mix(col,vec3(.96,.95,1.),edge*.85);
  gl_FragColor=vec4(col*uAlpha,uAlpha);
}`;
// Bounded rendering caches and mobile GPU budget; no changes to card or reward generation.
const mobileRender=matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const limitedRender=mobileRender&&(olderEngine||(navigator.deviceMemory>0&&navigator.deviceMemory<=4));
const renderDpr=(width=innerWidth,height=innerHeight,limit=mobileRender?1.25:2)=>
  Math.min(devicePixelRatio||1,limit,Math.sqrt((mobileRender?1100000:3500000)/Math.max(1,width*height)));
function cachePut(map,key,value,limit,dispose){if(map.has(key))map.delete(key);map.set(key,value);while(map.size>limit){const k=map.keys().next().value;const old=map.get(k);map.delete(k);if(dispose)dispose(old);}return value;}
function cacheGet(map,key){if(!map.has(key))return undefined;const v=map.get(key);map.delete(key);map.set(key,v);return v;}
const pack3d={packKey:'base:1',ok:false,gl:null,face:0,spin:1,fly:0,flyStart:0,glow:[.5,.55,.8],last:0,raf:0,count:0};
function initPack3d(){
  const canvas=byId('pack3d');
  try{
    const gl=canvas.getContext('webgl',{failIfMajorPerformanceCaveat:true,alpha:true,antialias:true,premultipliedAlpha:true});
    if(!gl)return false;
    const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
    const prog=gl.createProgram();
    gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
    gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const NU=44,NV=72,verts=[];
    for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){
      const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;
      verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);
    }
    pack3d.count=verts.length/3;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    pack3d.u={};
    for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB','uTexE','uSpin'])pack3d.u[name]=gl.getUniformLocation(prog,name);
    pack3d.tex=[gl.createTexture(),gl.createTexture(),gl.createTexture()];
    gl.uniform1i(pack3d.u.uTex,0);gl.uniform1i(pack3d.u.uTexB,1);gl.uniform1i(pack3d.u.uTexE,2);
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,pack3d.tex[2]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paintEarth());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    pack3d.gl=gl;pack3d.canvas=canvas;pack3d.ok=true;
    paintPackTextures();
    if(!canvas._recoverBound){canvas._recoverBound=true;canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();pack3d.ok=false;showPackFallback();});canvas.addEventListener('webglcontextrestored',()=>{if(initPack3d()){hidePackFallback();wakePack();}});}
    return true;
  }catch(error){pack3d.ok=false;return false;}
}
// Painted pack labels (front, back), kept for the packs the player owns so a swap never has to paint mid-animation.
const packLabels=new Map();
function packLabelPair(key){
  let pair=cacheGet(packLabels,key);
  if(!pair){pair=[false,true].map(back=>{const c=document.createElement('canvas');c.width=c.height=limitedRender?512:1024;paintLabelSquare(c,back,key);return c;});cachePut(packLabels,key,pair,mobileRender?4:6);}
  return pair;
}
let labelWarmTimer=0;
function warmPackLabels(keys){
  clearTimeout(labelWarmTimer);
  if(limitedRender||document.hidden)return;
  const warm=[pack3d.packKey,...keys.filter(k=>k!==pack3d.packKey)].slice(0,4);
  const next=()=>{
    if(document.hidden||screen!=='home')return;
    if(opening||grip||swapping||chestBusy||dialog.open||performance.now()<miniInputUntil){labelWarmTimer=setTimeout(next,300);return;}
    const key=warm.find(k=>!packLabels.has(k));
    if(key){packLabelPair(key);labelWarmTimer=setTimeout(next,220);return;}
  };
  labelWarmTimer=setTimeout(next,1000);
}
function uploadPackTexture(gl,tex,source){
  gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
}
function paintPackTextures(){
  if(!pack3d.ok){if(pack3d.fallback)showPackFallback();return;}
  const gl=pack3d.gl,pair=packLabelPair(pack3d.packKey);
  [false,true].forEach((back,i)=>{
    const c=pair[i];
    gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,pack3d.tex[i]);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  });
}
function paintLabelSquare(square,back,key=pack3d.packKey){
  const label=document.createElement('canvas');label.width=Math.round(square.width*.8125);label.height=Math.round(square.width*1.171875);
  paintLabel(label,back,false,key);
  square.getContext('2d').drawImage(label,0,0,square.width,square.height);
}
function showPackFallback(){
  const c=byId('pack3d');
  if(!pack3d.fallback){
    const flat=document.createElement('canvas');
    flat.className='pack-fallback';flat.setAttribute('aria-hidden','true');
    flat.width=312;flat.height=450;c.after(flat);pack3d.fallback=flat;
  }
  pack3d.canvas=c;
  pack3d.fallback.getContext('2d').drawImage(flatPackArt(pack3d.packKey).canvas,0,0);
  c.style.visibility='hidden';
}
function hidePackFallback(){if(pack3d.fallback){pack3d.fallback.remove();pack3d.fallback=null;}byId('pack3d').style.visibility='';}
function sizePack3d(){
  if(!pack3d.ok)return;
  const c=pack3d.canvas,width=c.clientWidth,height=c.clientHeight;
  // 单独按首测主卡包的画布面积分配像素。切包和全屏特效沿用原有倍率。
  const dpr=pilotMode&&mobileRender?renderDpr(width,height,2):renderDpr();
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(w&&h&&(c.width!==w||c.height!==h)){c.width=w;c.height=h;}
}
function drawPack3d(now){
  const gl=pack3d.gl,u=pack3d.u,c=pack3d.canvas;
  sizePack3d();
  if(!c.width||!c.height)return;
  const t=now/1000,dt=Math.min(.05,Math.max(0,(now-pack3d.last)/1000));pack3d.last=now;
  const still=motion.matches;
  const target=grip||progress>0||opening?1:0;
  pack3d.face+=(target-pack3d.face)*(still?1:1-Math.exp(-dt*11));
  pack3d.spin*=still?0:Math.exp(-dt*3.4);
  if(pack3d.spin<.001)pack3d.spin=0;
  const {yaw,pitch,roll,scale}=bigPose(t);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  // M = Ry * Rx * Rz, column-major
  const m=[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz, -cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz, sy*cx,-sx,cy*cx];
  pack3d.fly=pack3d.flyStart?Math.min(1,Math.pow((now-pack3d.flyStart)/430,1.4)):0;
  gl.viewport(0,0,c.width,c.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.uM,false,m);
  gl.uniform1f(u.uAspect,c.width/c.height);gl.uniform1f(u.uTear,progress);gl.uniform1f(u.uKappa,.55+1.25*progress);
  gl.uniform1f(u.uScale,scale);gl.uniform1f(u.uTime,t);
  gl.uniform1f(u.uSpin,packSpin(pack3d.packKey));
  const shine=Math.min(1,progress*3);
  gl.uniform3f(u.uGlow,pack3d.glow[0]*shine,pack3d.glow[1]*shine,pack3d.glow[2]*shine);
  gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.drawArrays(gl.TRIANGLES,0,pack3d.count);
  if(progress>0&&pack3d.fly<1){
    gl.uniform1f(u.uPass,1);gl.uniform1f(u.uFly,pack3d.fly);gl.uniform1f(u.uAlpha,1-pack3d.fly);
    gl.drawArrays(gl.TRIANGLES,0,pack3d.count);
  }
}
/* light and motes pouring out of the torn mouth, drawn behind the pack */
const MOUTH_COLORS=[['#c9d3e6','#e6ecf6','#a9b7d0'],['#2f7bff','#6fb0ff','#9ccbff'],['#8b4dff','#b98cff','#ff6fd0'],['#ff9f0a','#ffc93c','#ff7a1a'],['#ff3d7f','#ff9f0a','#ffd60a','#22d39a','#2f9bff','#a855f7']];
let motes=[],moteLast=0,moteBurst=0;
function drawMouthLight(now){
  const c=byId('ribbons'),ctx=c.getContext('2d'),dpr=Math.min(window.devicePixelRatio||1,2);
  const w=Math.round(c.clientWidth*dpr),h=Math.round(c.clientHeight*dpr);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,c.clientWidth,c.clientHeight);
  const dt=Math.min(.05,Math.max(0,(now-moteLast)/1000));moteLast=now;
  if(motion.matches||(progress<=0&&!motes.length))return;
  const box=c.getBoundingClientRect(),pr=pouch.getBoundingClientRect();
  const colors=MOUTH_COLORS[glowTier()],burst=pack3d.flyStart?Math.min(1,(now-pack3d.flyStart)/420):0,eb=1-Math.pow(1-burst,3);
  const x0=pr.x-box.x+pr.width*.04,x1=pr.x-box.x+pr.width*Math.max(.1,progress*.97),y=pr.y-box.y+pr.height*.135;
  if(progress>0){
    const shine=Math.min(1,progress*3)*(1-burst*.5),rays=11,span=x1-x0;
    for(let i=0;i<rays;i++){
      const f=(i+.5)/rays,bx=x0+span*f,color=colors[i%colors.length];
      const angle=-Math.PI/2+(f-.5)*(.55+eb*1.5)+Math.sin(now*.0014+i*2.1)*.07;
      const length=pr.height*(.3+.55*progress)*(1+.25*Math.sin(now*.003+i*1.7))+eb*innerHeight*.9;
      const dx=Math.cos(angle),dy=Math.sin(angle),near=span/rays*.6,far=near+length*(.07+eb*.05);
      const g=ctx.createLinearGradient(bx,y,bx+dx*length,y+dy*length);
      g.addColorStop(0,rgba(color,.62*shine));g.addColorStop(.35,rgba(color,.3*shine));g.addColorStop(1,rgba(color,0));
      ctx.fillStyle=g;ctx.beginPath();
      ctx.moveTo(bx+dy*near,y-dx*near);ctx.lineTo(bx+dx*length+dy*far,y+dy*length-dx*far);ctx.lineTo(bx+dx*length-dy*far,y+dy*length+dx*far);ctx.lineTo(bx-dy*near,y+dx*near);
      ctx.closePath();ctx.fill();
    }
    const cxm=(x0+x1)/2,glow=ctx.createRadialGradient(cxm,y,0,cxm,y,span*.7+20);
    glow.addColorStop(0,`rgba(255,255,255,${.9*shine})`);glow.addColorStop(.3,rgba(colors[0],.5*shine));glow.addColorStop(1,rgba(colors[0],0));
    ctx.fillStyle=glow;ctx.fillRect(x0-60,y-70,span+120,110);
    let spawn=dt*(30+90*progress)*(grip||opening?1:.4);
    if(pack3d.flyStart&&moteBurst!==pack3d.flyStart){moteBurst=pack3d.flyStart;spawn+=110;}
    for(let n=Math.floor(spawn)+(Math.random()<spawn%1?1:0);n>0;n--){
      const fast=!!pack3d.flyStart,a=-Math.PI/2+(Math.random()-.5)*(fast?2.2:1),v=(fast?260:70)+Math.random()*(fast?620:170);
      motes.push({x:x0+Math.random()*span,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:0,life:.5+Math.random()*.9,size:1.2+Math.random()*3.4,color:colors[Math.floor(Math.random()*colors.length)],star:Math.random()<.22});
    }
  }
  motes=motes.filter(m=>(m.age+=dt)<m.life);if(motes.length>(mobileRender?110:230))motes.splice(0,motes.length-(mobileRender?110:230));
  for(const m of motes){
    m.vx*=Math.exp(-1.6*dt);m.vy=m.vy*Math.exp(-1.6*dt)+60*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;
    const t=m.age/m.life,alpha=t<.15?t/.15:1-(t-.15)/.85,r=m.size*(1.2-.5*t);
    ctx.globalAlpha=alpha;ctx.fillStyle=m.color;ctx.beginPath();
    if(m.star){const k=r*2.4;ctx.moveTo(m.x,m.y-k);ctx.quadraticCurveTo(m.x,m.y,m.x+k,m.y);ctx.quadraticCurveTo(m.x,m.y,m.x,m.y+k);ctx.quadraticCurveTo(m.x,m.y,m.x-k,m.y);ctx.quadraticCurveTo(m.x,m.y,m.x,m.y-k);}
    else ctx.arc(m.x,m.y,r,0,TAU);
    ctx.fill();
  }
  ctx.globalAlpha=1;
}
function packFrame(now){
  pack3d.raf=0;
  if(screen!=='home'||document.hidden)return;
  // while nobody touches the pack it only sways, so it is drawn at 30 frames a second to keep the phone cool
  const idle=progress<=0&&!grip&&!motes.length&&!stage.classList.contains('opening')&&!stage.classList.contains('swapping');
  if(!idle||!pack3d.active)pack3d.active=now;
  if(idle&&!pack3d.ok&&!pack3d.mouthDirty)return;
  if(idle&&now-(pack3d.drawn??0)<(limitedRender?72:40)){pack3d.raf=requestAnimationFrame(packFrame);return;}
  pack3d.drawn=now;
  if(pack3d.ok&&!stage.classList.contains('swapping'))drawPack3d(now);
  if(progress>0||motes.length||pack3d.mouthDirty){drawMouthLight(now);pack3d.mouthDirty=progress>0||motes.length>0;}
  if(pack3d.ok&&!motion.matches||progress>0||motes.length||pack3d.face>.01&&pack3d.face<.99)pack3d.raf=requestAnimationFrame(packFrame);
}
function wakePack(){pack3d.active=performance.now();stage?.classList.remove('resting');if(!pack3d.raf)pack3d.raf=requestAnimationFrame(packFrame);}

// Flat pictures of a pack's front, for the tray and the market shelf.
const packThumbs=new Map();
function flatPackArt(key){
  let art=cacheGet(packThumbs,key);
  if(!art){
    const canvas=document.createElement('canvas');canvas.width=312;canvas.height=450;
    paintLabel(canvas,false,true,key);art={canvas};cachePut(packThumbs,key,art,mobileRender?18:36);
  }
  return art;
}
function packThumb(key){
  const art=flatPackArt(key);
  return art.url??=art.canvas.toDataURL();
}

/* Small packs (tray, market) use the same foil shader: one hidden WebGL canvas draws each of them in turn. */
const miniPack={ok:false,items:new Set(),tex:new Map(),raf:0,W:300,H:400};
function initMiniPack(){
  if(miniPack.tried)return miniPack.ok;miniPack.tried=true;
  if(limitedRender)return false;
  try{
    const canvas=miniPack.canvas||document.createElement('canvas');canvas.width=miniPack.W;canvas.height=miniPack.H;
    const gl=canvas.getContext('webgl',{failIfMajorPerformanceCaveat:true,alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl)return false;
    const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
    const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
    gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const NU=30,NV=48,verts=[];
    for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);}
    miniPack.count=verts.length/3;
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    miniPack.u={};for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB','uTexE','uSpin'])miniPack.u[name]=gl.getUniformLocation(prog,name);
    gl.uniform1i(miniPack.u.uTex,0);gl.uniform1i(miniPack.u.uTexB,1);gl.uniform1i(miniPack.u.uTexE,2);
    const earth=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,earth);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paintEarth());
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
    Object.assign(miniPack,{ok:true,gl,canvas});
    if(!canvas._recoverBound){canvas._recoverBound=true;canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();miniPack.ok=false;miniPack.tex.clear();});
    canvas.addEventListener('webglcontextrestored',()=>{miniPack.tried=false;miniPack.ok=false;miniPack.tex.clear();if(initMiniPack()){for(const item of miniPack.items)if(item.fallback||!item.drawnAt)item.drawnAt=0;kickMini();}});}
    return true;
  }catch(error){miniPack.ok=false;return false;}
}
function miniTextures(key){
  if(miniPack.tex.has(key))return cacheGet(miniPack.tex,key);
  const gl=miniPack.gl,pair=[false,true].map(back=>{
    const c=document.createElement('canvas');c.width=c.height=512;paintLabelSquare(c,back,key);
    const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;});
  cachePut(miniPack.tex,key,pair,mobileRender?8:16,old=>old.forEach(t=>gl.deleteTexture(t)));return pair;
}
function drawMini(item,now){
  const gl=miniPack.gl,u=miniPack.u,t=now/1000,ph=item.phase,still=motion.matches;
  const [front,back]=miniTextures(item.key);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,front);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,back);
  const lift=item.canvas.matches?.(':hover')?1:0;
  const yaw=still?0:.38*Math.sin(t*.8+ph),pitch=still?0:.08*Math.sin(t*.55+ph*1.7)-.05,roll=item.roll;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.viewport(0,0,miniPack.W,miniPack.H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,miniPack.W/miniPack.H);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,1.32+lift*.05);gl.uniform1f(u.uTime,t+ph*3);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.uniform1f(u.uSpin,packSpin(item.key));
  gl.drawArrays(gl.TRIANGLES,0,miniPack.count);
  const c=item.canvas,ctx=item.ctx;
  if(c.width!==Math.round(c.clientWidth*2)){c.width=Math.round(c.clientWidth*2);c.height=Math.round(c.clientHeight*2);}
  ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(miniPack.canvas,0,0,c.width,c.height);
  // keep the finished picture, so the tray can be rebuilt without reading the GPU again
  const keep=document.createElement('canvas');keep.width=c.width;keep.height=c.height;keep.getContext('2d').drawImage(c,0,0);cachePut(miniCache,item.key+'|'+item.phase+'|'+c.width,keep,mobileRender?24:48);
}
// Small packs are rendered once each (a 3D render copied off the GPU every frame was what made phones hot);
// their gentle sway is a CSS animation on the finished picture. A pack is redrawn only when it first shows or changes size.
const miniSeen=new WeakMap(),miniWatch='IntersectionObserver' in window?new IntersectionObserver(entries=>{for(const e of entries)miniSeen.set(e.target,e.isIntersecting);kickMini();}):null;
const miniCache=new Map();
// Let touch/click processing run before optional thumbnail work. This is independent of the chest lock.
let miniInputUntil=0,miniInputTimer=0;
for(const event of ['touchstart','touchend','pointerdown','pointerup'])document.addEventListener(event,()=>{miniInputUntil=performance.now()+160;},{capture:true,passive:true});
function kickMini(){if(!miniPack.raf&&miniPack.items.size&&!document.hidden)miniPack.raf=requestAnimationFrame(miniLoop);}
function paintMini(item,w){
  const c=item.canvas,h=Math.round(c.clientHeight*2);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  const kept=cacheGet(miniCache,item.key+'|'+item.phase+'|'+w);
  if(kept){item.ctx.clearRect(0,0,w,h);item.ctx.drawImage(kept,0,0);}
  else if(miniPack.ok&&!miniPack.gl.isContextLost())drawMini(item,(item.phase*1.3+.6)*1000);
  else{
    item.ctx.clearRect(0,0,w,h);
    item.ctx.drawImage(flatPackArt(item.key).canvas,w*.10,h*.05,w*.8,h*.9);
  }
  item.drawnAt=w;
}
function miniLoop(now){
  miniPack.raf=0;let left=false,rendered=0,more=false;
  for(const item of [...miniPack.items]){
    if(!item.canvas.isConnected){miniPack.items.delete(item);miniWatch?.unobserve(item.canvas);continue;}
    const c=item.canvas;
    // Hidden views are not measured, painted, or used to invalidate a previously drawn canvas.
    if(c.closest('[hidden]'))continue;
    if(miniSeen.get(c)===false){left=true;continue;}
    const w=Math.round(c.clientWidth*2);
    if(item.drawnAt===w&&w)continue;
    if(c.offsetParent===null||!w){left=true;continue;}
    if(performance.now()<miniInputUntil){clearTimeout(miniInputTimer);miniInputTimer=setTimeout(kickMini,Math.ceil(miniInputUntil-performance.now())+1);continue;}
    if(!miniCache.has(item.key+'|'+item.phase+'|'+w)){
      if(rendered>=(mobileRender?1:2)){more=true;continue;}
      rendered++;if(!miniPack.tried)initMiniPack();
    }
    paintMini(item,w);
  }
  if(more)kickMini();
  if(left&&!miniWatch&&!document.hidden){clearTimeout(miniPack.retry);miniPack.retry=setTimeout(kickMini,400);} // IntersectionObserver wakes visible items
}
document.addEventListener('visibilitychange',kickMini);
addEventListener('resize',kickMini);
function unmountMiniPack(canvas){
  if(!canvas)return;
  for(const item of miniPack.items)if(item.canvas===canvas){miniPack.items.delete(item);miniWatch?.unobserve(canvas);break;}
}
function mountMiniPack(canvas,key,phase=0,roll=0){
  miniPack.items.add({canvas,ctx:canvas.getContext('2d'),key,phase,roll});miniWatch?.observe(canvas);
  canvas.classList.add('mini-sway');canvas.style.setProperty('--ph',(-phase*1.7%5).toFixed(2)+'s');
  if(!miniPack.raf)miniPack.raf=requestAnimationFrame(miniLoop);
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&miniPack.items.size&&!miniPack.raf)miniPack.raf=requestAnimationFrame(miniLoop);});

/* Pack swap: both packs stay real 3D the whole way. Each flies on its own full-screen layer with the same shader,
   starting from exactly the pose it had and ending on exactly the pose it will have, so the hand-off is invisible. */
const swap3d={layers:null,busy:false};
function swapLayer(forChest=false){
  const canvas=document.createElement('canvas');canvas.className='swap-layer';canvas.hidden=true;document.body.appendChild(canvas);
  const gl=canvas.getContext('webgl',{failIfMajorPerformanceCaveat:true,alpha:true,antialias:true,premultipliedAlpha:true});
  if(!gl){canvas.remove();return null;}
  try{
  const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;};
  const prog=gl.createProgram();gl.attachShader(prog,compile(gl.VERTEX_SHADER,PACK_VS));gl.attachShader(prog,compile(gl.FRAGMENT_SHADER,PACK_FS));
  gl.bindAttribLocation(prog,0,'aP');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const NU=44,NV=72,verts=[];
  for(const side of [1,-1])for(let j=0;j<NV;j++)for(let i=0;i<NU;i++){const u0=i/NU,u1=(i+1)/NU,v0=j/NV,v1=(j+1)/NV;verts.push(u0,v0,side,u1,v0,side,u1,v1,side,u0,v0,side,u1,v1,side,u0,v1,side);}
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
  const u={};for(const name of ['uM','uTear','uPass','uFly','uAspect','uKappa','uScale','uTime','uAlpha','uGlow','uTex','uTexB','uTexE','uSpin'])u[name]=gl.getUniformLocation(prog,name);
  gl.uniform1i(u.uTex,0);gl.uniform1i(u.uTexB,1);gl.uniform1i(u.uTexE,2);
  const tex=[gl.createTexture(),gl.createTexture()],earth=gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,earth);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paintEarth());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(forChest){cancelChestFlights();canvas.remove();chestFx.layer=null;}else{const old=swap3d.layers;if(!Array.isArray(old)||!old.some(L=>L.canvas===canvas))return;swap3d.finish?.();swap3d.layers=null;for(const L of old)L.canvas.remove();}});
  return {canvas,gl,u,tex,key:null};
  }catch(error){canvas.remove();gl.getExtension('WEBGL_lose_context')?.loseContext();throw error;}
}
function initSwap3d(){
  if(swap3d.layers===null){let a=null,b=null;try{a=swapLayer();b=a&&swapLayer();swap3d.layers=a&&b?[a,b]:false;}catch(e){swap3d.layers=false;}if(!swap3d.layers){a?.canvas.remove();b?.canvas.remove();}}
  return swap3d.layers||null;
}
function swapLayerKey(layer,key){
  if(layer.key===key)return;
  const gl=layer.gl,pair=packLabelPair(key);
  pair.forEach((c,i)=>{gl.activeTexture(gl.TEXTURE0+i);uploadPackTexture(gl,layer.tex[i],c);});
  layer.key=key;
}
// Poses, matching drawPack3d (big) and drawMini (tray) exactly.
function bigPose(t){
  const loose=1-pack3d.face,still=motion.matches;
  return {yaw:(still?0:.44*Math.sin(t*.85))*loose-6.2*pack3d.spin**2,
    pitch:(still?0:.09*Math.sin(t*.6+1)-.05)*loose,roll:-.07*loose,scale:1-.45*pack3d.spin,time:t};
}
const miniPose=(t,mini,lift)=>({yaw:.38*Math.sin(t*.8+mini.phase),pitch:.08*Math.sin(t*.55+mini.phase*1.7)-.05,roll:mini.roll,scale:1.32+lift*.05,time:t+mini.phase*3});
function drawSwapLayer(layer,rect,aspect,pose,key){
  const {gl,u,canvas}=layer,dpr=canvas.width/innerWidth;
  const {yaw,pitch,roll}=pose,cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.viewport(Math.round(rect.x*dpr),Math.round(canvas.height-(rect.y+rect.h)*dpr),Math.max(1,Math.round(rect.w*dpr)),Math.max(1,Math.round(rect.h*dpr)));
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,aspect);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,pose.scale);gl.uniform1f(u.uTime,pose.time);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);
  gl.uniform1f(u.uSpin,packSpin(key));
  gl.drawArrays(gl.TRIANGLES,0,6*44*72*2);
}
const SWAP_SHADOW_BIG=[0,16,14,.24,'58,42,26'],SWAP_SHADOW_TRAY=[0,6,5,.33,'42,26,58'];
function swapShadow(k){
  const a=SWAP_SHADOW_BIG,b=SWAP_SHADOW_TRAY,l=i=>a[i]+(b[i]-a[i])*k,rgb=a[4].split(',').map((v,i)=>Math.round(+v+(+b[4].split(',')[i]-v)*k));
  return `drop-shadow(0 ${l(1).toFixed(1)}px ${l(2).toFixed(1)}px rgba(${rgb},${l(3).toFixed(3)}))`;
}
/* outKey leaves the big spot for trayCanvas; inKey leaves trayRect for the big spot. bigCanvas is #pack3d. */
function runPackSwap({outKey,inKey,bigCanvas,trayCanvas,trayRect,fromMini,toMini,onStart,onEnd}){
  if(limitedRender)return false;
  const layers=initSwap3d();if(!layers)return false;
  const [outL,inL]=layers;
  try{swapLayerKey(outL,outKey);swapLayerKey(inL,inKey);}catch{return false;}
  swap3d.busy=true;
  const finish=()=>{
    if(swap3d.finish!==finish)return;
    swap3d.busy=false;swap3d.finish=null;
    try{onEnd();}finally{for(const L of layers){L.canvas.hidden=true;L.canvas.style.filter='';L.canvas.width=L.canvas.height=1;}}
  };
  swap3d.finish=finish;
  const dpr=renderDpr();
  for(const L of layers){const w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);if(L.canvas.width!==w||L.canvas.height!==h){L.canvas.width=w;L.canvas.height=h;}}
  const total=swap3d.total||760;
  let start;
  const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
  const box=r=>({x:r.x,y:r.y,w:r.width,h:r.height});
  const lerpRect=(a,b,e,side)=>{const x=a.x+(b.x-a.x)*e,y=a.y+(b.y-a.y)*e,w=a.w+(b.w-a.w)*e,h=a.h+(b.h-a.h)*e,arc=Math.sin(Math.PI*e)*side;return {x:x+arc,y,w,h};};
  const lerpPose=(a,b,e,turn)=>({yaw:a.yaw+(b.yaw-a.yaw)*e+turn*Math.PI*2*e,pitch:a.pitch+(b.pitch-a.pitch)*e,roll:a.roll+(b.roll-a.roll)*e,scale:a.scale+(b.scale-a.scale)*e,time:a.time+(b.time-a.time)*e});
  let started=false;
  const frame=now=>{
    if(swap3d.finish!==finish)return;
    if(screen!=='home'||document.hidden||layers.some(L=>L.gl.isContextLost())){finish();return;}
    try{
    start??=now;
    const T=swap3d.forceT??Math.min(1,(now-start)/total),e=ease(T),t=now/1000;
    const big=box(bigCanvas.getBoundingClientRect()),bigAspect=big.w/big.h,tray=box(trayCanvas.getBoundingClientRect()),lift=trayCanvas.matches(':hover')?1:0;
    const side=Math.min(90,innerWidth*.18);
    // outgoing: big -> tray
    drawSwapLayer(outL,lerpRect(big,tray,e,-side),bigAspect+(.75-bigAspect)*e,lerpPose(bigPose(t),miniPose(toMini.phase*1.3+.6,toMini,lift),e,-1),outKey);
    outL.canvas.style.filter=swapShadow(e);
    // incoming: tray slot -> big
    drawSwapLayer(inL,lerpRect(box(trayRect),big,e,side),.75+(bigAspect-.75)*e,lerpPose(miniPose(fromMini.phase*1.3+.6,fromMini,0),bigPose(t),e,1),inKey);
    inL.canvas.style.filter=swapShadow(1-e);
    if(!started){started=true;for(const L of layers)L.canvas.hidden=false;onStart();}
    if(T<1){requestAnimationFrame(frame);return;}
    // the real packs take over on this same frame
    finish();
    }catch(e){console.warn('Pack swap interrupted',e);finish();}
  };
  requestAnimationFrame(frame);
  return true;
}

const {PACK_KINDS,hasPackKind,validPack,packKind,packCards,packTiers,eligibleWeights,eligibleCards,drawCharacter}=createPackRules(RARITIES, weighted, pilotMode ? {cards:pilotCards, works:pilotWorks, only:pilotOnly} : null);

const STORE=pilotMode?'acgn-first-test-v1':'neptunia-community-v1';
let storageIssue=false;
const validKey = key => cardsById.has(key);
function validPackKey(key){
  return validPack(key)&&(!pilotOnly||eligibleWeights(key).some(Boolean));
}
const BASIC_PACK=pilotMode?'acgn:1':'base:1',BASE_START=10;
const pilotMarket=pilotMode?createPilotMarket(PACK_KINDS,id=>eligibleWeights(id).some(Boolean)):null;
const shelfSize=pilotMarket?.shelfSize??6;
// a pity that was never saved belongs to a player who started before it existed: off
const readPity=(p,cap,keys)=>p&&typeof p==='object'&&!p.off?{off:false,boost:Math.max(0,Math.min(cap,Number(p.boost)||0))}:{off:p?true:keys.length>0,boost:0};
function readUrPity(value,keys,gifted){
  if(value===-1||Number.isInteger(value)&&value>=0&&value<=500)return value;
  const gifts=new Set(gifted);
  return keys.some(key=>!gifts.has(key)&&loadPerson(key).tier===4)?-1:0;
}
const freshSave=()=>({recentPacks:[],completionReward:{played:null,claimed:null},weeklyPacks:{played:null,claimed:null},shards:0,dupes:0,keys:[],favorites:[],pending:null,draws:0,sound:true,guideSeen:false,wishHistory:[],cardWishes:{},drama:{queue:[]},packs:{[BASIC_PACK]:BASE_START},baseLimited:true,chests:0,...(pilotMode?{chestRewards:[0,0,0]}:{}),pity:{off:false,boost:0},pitySR:{off:false,boost:0},urPity:0,currentPack:BASIC_PACK,market:null,gifted:[],pastLives:{},nameOverrides:{},freeUsed:[],giftDay:null,trophy:pilotMode?{n:{},pilot:newPilotTrophies()}:null,level:readLevel(null,pilotMode),parked:{}});
function normalizeSave(raw){
  const keys=Array.isArray(raw.keys)?[...new Set(raw.keys.filter(validKey))]:[];
  const present=new Set(keys);
  const favorites=Array.isArray(raw.favorites)?[...new Set(raw.favorites.filter(key=>present.has(key)))]:[];
  const cardWishes=Object.fromEntries(Object.entries(raw.cardWishes??{}).filter(([key,id])=>present.has(key)&&validWish(id)&&id>0));
  const wishHistory=Array.isArray(raw.wishHistory)?raw.wishHistory.slice(-RECENT_WISH_LIMIT).map(id=>validWish(id)?id:0):
    keys.slice(-RECENT_WISH_LIMIT).map(key=>loadPerson(key).wishId);
  const drama={queue:[]};
  const packs=Object.fromEntries(Object.entries(raw.packs??{}).filter(([key,count])=>validPackKey(key)&&Number.isInteger(count)&&count>0));
  if(raw.baseLimited!==true)packs[pilotOnly?BASIC_PACK:'base:1']=BASE_START;
  const currentPack=validPackKey(raw.currentPack)&&packs[raw.currentPack]?raw.currentPack:(Object.keys(packs)[0]??BASIC_PACK);
  const rm=raw.market,str=v=>typeof v==='string'?v.slice(0,24):'';
  const validShelf=Array.isArray(rm?.offers)&&rm.offers.length===shelfSize&&rm.offers.every(validPackKey);
  const market=rm&&typeof rm==='object'?{
    slot:validShelf?str(rm.slot):'', offers:validShelf?(pilotMarket?.restoreShelf(rm.offers)??rm.offers.slice()):[],
    claimed:validShelf&&Array.isArray(rm.claimed)?[...new Set(rm.claimed.filter(i=>Number.isInteger(i)&&i>=0&&i<shelfSize))]:[],
    goldClaimLevel:readGoldClaimLevel(rm),baseAt:Number.isFinite(rm.baseAt)?rm.baseAt:0,
    ...(pilotMarket?{exchange:pilotMarket.readExchange(rm.exchange),...readSupplyReceipts(rm)}:{})
  }:null;
  const rt=raw.trophy,cnt=v=>Number.isSafeInteger(v)&&v>=0?v:0,cmap=(o,max)=>Object.fromEntries(Object.entries(o&&typeof o==='object'?o:{}).filter(([k,v])=>k.length<12&&Number.isSafeInteger(v)&&v>=0&&v<max).slice(0,80));
  const trophy=rt&&typeof rt==='object'?{
    seen:cmap(rt.seen,20), n:rt.n&&typeof rt.n==='object'?cmap(rt.n,1e9):null,
    legacy:rt.n?undefined:{market:cnt(rt.market),gifts:cnt(rt.gifts),ads:cnt(rt.ads),streak:cnt(rt.streak)},
    kinds:Array.isArray(rt.kinds)?rt.kinds.filter(hasPackKind).slice(0,200):[],
    day:typeof rt.day==='string'?rt.day.slice(0,12):'',
    ...(pilotMode?{pilot:readPilotTrophies(rt.pilot)}:{}),
  }:null;
  const level=readLevel(raw.level,pilotMode);
  const freeUsed=Array.isArray(raw.freeUsed)?raw.freeUsed.filter(k=>typeof k==='string'&&k.length<20).slice(0,20):[];
  const giftDay=raw.giftDay&&typeof raw.giftDay.day==='string'&&Number.isInteger(raw.giftDay.count)?{day:raw.giftDay.day.slice(0,12),count:Math.max(0,raw.giftDay.count)}:null;
  const pastLives=Object.fromEntries(Object.entries(raw.pastLives??{}).filter(([key,name])=>present.has(key)&&typeof name==='string').map(([key,name])=>[key,name.slice(0,20)]));
  const nameOverrides=Object.fromEntries(Object.entries(raw.nameOverrides??{}).filter(([key,name])=>present.has(key)&&typeof name==='string').map(([key,name])=>[key,name.slice(0,20)]));
  const gifted=Array.isArray(raw.gifted)?raw.gifted.filter(key=>present.has(key)):[];
  const urPity=readUrPity(raw.urPity,keys,gifted);
  // a pre-drawn pack keeps all of its cards, so neither a reload nor a detour can redraw it
  function readPending(value) {
    if (!value || !validPackKey(value.pack) || !Array.isArray(value.cards) || value.cards.length !== 1 ||
        !validKey(value.cards[0]) || !Array.isArray(value.rest) || value.rest.length !== packCards(value.pack) - 1 ||
        !value.rest.every(item => item && validKey(item.key))) return null;
    return { pack: value.pack, cards: value.cards.slice(), queue: [], wishId: 0,
      rest: value.rest.map(({key}) => ({key, tier: loadPerson(key).tier, wishId: 0, queue: []})) };
  }
  const pending = readPending(raw.pending);
  const parked = Object.fromEntries(Object.entries(raw.parked ?? {})
    .map(([key, value]) => [key, readPending(value)]).filter(([key, value]) => value && key === value.pack));
  const periodRecord=row=>({played:Number.isSafeInteger(row?.played)?row.played:null,claimed:Number.isSafeInteger(row?.claimed)?row.claimed:null});
  const weeklyPacks=periodRecord(raw.weeklyPacks);
  const completionReward=periodRecord(raw.completionReward);
  const recentPacks=Array.isArray(raw.recentPacks)?[...new Set(raw.recentPacks.filter(validPackKey))]:[];
  const chests=cnt(raw.chests);
  const chestRewards=pilotMode?{chestRewards:readPilotChestRewards(chests,raw.chestRewards)}:{};
  return {recentPacks,weeklyPacks,completionReward,keys,favorites,wishHistory,cardWishes,pending,shards:cnt(raw.shards),dupes:cnt(raw.dupes),draws:Number.isSafeInteger(raw.draws)&&raw.draws>=0?raw.draws:0,sound:raw.sound!==false,guideSeen:raw.guideSeen===true,drama,packs,currentPack,market,gifted,pastLives,nameOverrides,freeUsed,giftDay,trophy,level,parked,baseLimited:true,chests,...chestRewards,pity:readPity(raw.pity,.8,keys),pitySR:readPity(raw.pitySR,.5,keys),urPity};
}
const saveStorage=createSaveStorage(STORE,normalizeSave,freshSave,pilotMode);
let save=saveStorage.load();
storageIssue=saveStorage.blocked?'read':false;
const isNamesakeCard=key=>owns(save.nameOverrides,key);
const loadCollectedPerson=loadPerson;
function storeSave(next=save){
  try{saveStorage.write(next);save=next;storageIssue=false;return true;}
  catch(error){
    storageIssue=saveStorage.blocked?'read':'write';
    if(error.name==='InvalidStateError')location.reload();
    return false;
  }
}
save.level??=readLevel(null,pilotMode);

// Romanized given and family names by language, for guessing where a typed Latin-letter name comes from.
const NAME_LANGS={
  en:['british','north'],es:['iberian','spanish'],pt:['brazil'],fr:['french'],it:['italian'],de:['europe'],ru:['russian'],tr:['turkish'],
  vi:['vietnam'],th:['thai'],tl:['filipino'],id:['indoModern','southeast'],ko:['korea'],ja:['japan'],zh:['chinaEarly','chinaImperial','chinaModern'],
  ar:['west'],fa:['persian','iran'],hi:['india','tamil'],ur:['southasiaMuslim'],ea:['eastafrica','swahili'],wa:['africa'],
};
const NAME_DICT={
  en:'john james william thomas george henry richard edward charles robert michael david daniel matthew andrew christopher joseph mark paul steven kevin brian jason ryan jack harry oliver charlie noah liam ethan mason logan tyler austin brandon justin mary elizabeth sarah emily emma olivia jessica jennifer ashley amanda megan lauren hannah grace chloe lily sophie charlotte amelia ella jane anne margaret susan karen nancy linda patricia barbara helen ruth smith jones williams brown taylor davies evans wilson johnson roberts walker wright thompson white hughes green hall wood harris clarke jackson miller davis moore anderson martin clark lewis young allen king scott baker adams nelson hill campbell mitchell carter phillips parker cook morgan bell murphy bailey cooper richardson cox howard ward peterson gray watson brooks kelly sanders price bennett barnes ross henderson coleman jenkins perry powell long patterson butler simmons foster bryant alexander russell griffin hayes myers ford hamilton graham sullivan wallace west cole stewart',
  es:'jose juan antonio francisco manuel pedro diego miguel luis fernando alonso rodrigo javier pablo carlos alejandro sergio jorge alberto raul ruben enrique ramon andres santiago mateo sebastian valentina camila sofia lucia maria carmen isabel ana juana ines catalina teresa rosa pilar dolores mercedes elena paula laura marta cristina guadalupe ximena daniela gabriela fernanda alejandra garcia fernandez gonzalez rodriguez lopez martinez sanchez perez gomez martin jimenez ruiz hernandez diaz moreno alvarez munoz romero navarro torres dominguez vazquez ramos gil ramirez serrano blanco molina morales ortega delgado castro ortiz rubio marin sanz nunez iglesias medina garrido cortes castillo santos guerrero lozano cano prieto mendez cruz flores herrera pena leon marquez cabrera gallego calvo vidal campos reyes vega fuentes carrasco diez caballero nieto aguilar pascual herrero montero lorenzo hidalgo gimenez ibanez ferrer duran santiago benitez mora vicente vargas arias carmona crespo roman pastor soto saez velasco moya soler parra esteban bravo gallardo rojas',
  pt:'joao jose antonio francisco carlos paulo pedro lucas gabriel rafael marcos luiz felipe thiago tiago danilo mateus matheus guilherme gustavo bruno rodrigo leonardo eduardo vinicius caio enzo heitor davi arthur maria ana francisca antonia adriana juliana marcia fernanda patricia aline camila bruna leticia larissa beatriz mariana gabriela vitoria isabela manuela silva santos oliveira souza sousa rodrigues ferreira alves pereira lima gomes costa ribeiro martins carvalho araujo melo barbosa cardoso rocha dias nascimento andrade moreira nunes marques machado mendes freitas cavalcanti ramos monteiro moura correia teixeira vieira pinto azevedo goncalves fernandes',
  fr:'jean pierre louis michel philippe francois jacques henri andre rene guillaume nicolas hubert etienne julien mathieu thierry olivier pascal laurent bernard christophe sebastien vincent antoine maxime alexandre benoit yves gerard marie jeanne catherine isabelle sophie camille marguerite louise antoinette claire mathilde juliette josephine helene nathalie sylvie veronique chantal brigitte celine aurelie amelie manon chloe lea martin bernard dubois thomas robert richard petit durand leroy moreau simon laurent lefebvre michel garcia david bertrand roux vincent fournier morel girard andre lefevre mercier dupont lambert bonnet francois martinez legrand garnier faure rousseau blanc guerin muller henry roussel nicolas perrin morin mathieu clement gauthier dumont lopez fontaine chevalier robin',
  it:'giuseppe giovanni antonio marco luca francesco pietro paolo lorenzo alessandro andrea matteo giulio enrico carlo filippo stefano roberto massimo davide riccardo leonardo gabriele salvatore vincenzo domenico mario luigi angelo maria giulia sofia chiara francesca lucia rosa anna eleonora bianca caterina isabella alda giuseppina giovanna valentina martina alessia federica elisa silvia rossi russo ferrari esposito bianchi romano colombo ricci marino greco bruno gallo conti deluca costa giordano mancini rizzo lombardi moretti barbieri fontana santoro mariani rinaldi caruso ferrara galli martini leone longo gentile martinelli vitale lombardo serra coppola desantis dangelo marchetti parisi villa conte ferraro ferri fabbri bianco marchi grasso valentini messina sala deangelis gatti pellegrini palumbo sanna farina rizzi monti cattaneo moretti',
  de:'hans peter klaus jurgen wolfgang dieter gunter helmut heinz karl friedrich wilhelm heinrich otto hermann ernst walter fritz ludwig johann lukas leon finn jonas felix maximilian paul elias ben noah luis emil anton jan stefan andreas thomas michael markus florian tobias sebastian matthias dirk uwe sven ursula ingrid helga gisela renate monika sabine petra claudia andrea birgit brigitte heike anja katrin julia lena hanna mia emma lea sophie marie anna laura lara greta frieda muller schmidt schneider fischer weber meyer wagner becker schulz hoffmann schafer koch bauer richter klein wolf schroder neumann schwarz zimmermann braun kruger hofmann hartmann lange schmitt werner schmitz krause meier lehmann schmid schulze maier kohler herrmann konig walter mayer huber kaiser fuchs peters lang scholz moller weiss jung hahn vogel friedrich keller gunther frank berger winkler roth beck lorenz baumann franke albrecht schuster simon ludwig bohm winter kraus martin schumacher kramer vogt stein jager otto sommer gross seidel heinrich brandt haas schreiber graf schulte dietrich ziegler kuhn kuhn pohl engel horn busch bergmann thomas voigt sauer arnold wolff pfeiffer de van der den jansen janssen visser smit bakker vries meijer bos mulder dekker brouwer kowalski nowak wisniewski wojcik kowalczyk kaminski lewandowski zielinski szymanski wozniak dabrowski kozlowski andersson johansson karlsson nilsson eriksson larsson olsson persson svensson gustafsson hansen nielsen jensen pedersen olsen larsen novak svoboda dvorak nagy kovacs toth szabo horvath',
  ru:'ivan dmitry dmitri sergey sergei alexei alexey mikhail nikolai andrei andrey vladimir boris yuri yury vasily petr pyotr alexander grigory fyodor pavel leonid viktor oleg igor anatoly evgeny yevgeny maxim artem denis roman vitaly natasha natalia olga irina tatiana tatyana anastasia ekaterina yekaterina svetlana ludmila lyudmila galina elena yelena valentina nina daria darya ksenia oksana yulia marina larisa vera nadezhda polina sofia alina ivanov petrov smirnov popov sokolov kuznetsov morozov volkov lebedev kozlov novikov fedorov mikhailov pavlov semenov stepanov orlov makarov nikolaev zakharov zaitsev solovyov borisov yakovlev grigoriev romanov vorobyov sergeev frolov alexandrov dmitriev korolev gusev kiselev ilyin maksimov polyakov sorokin vinogradov kovalev belov medvedev antonov tarasov zhukov baranov filippov komarov davydov belyaev gerasimov bogdanov osipov sidorov matveev titov markov mironov krylov kulikov karpov vlasov melnikov denisov gavrilov tikhonov kazakov afanasyev danilov savelyev timofeev fomin chernov abramov martynov efimov fedotov shcherbakov nazarov kalinin isaev chernyshev bykov maslov rodionov konovalov lazarev voronin klimov filatov ponomarev golubev kudryavtsev prokhorov naumov potapov zhuravlev ovchinnikov trofimov leonov sobolev ermakov kolesnikov goncharov emelyanov nikiforov grachev kotov grishin efremov arkhipov gromov kirillov malyshev panov moiseev rumyantsev akimov kondratyev biryukov gorbunov anisimov eremin tikhomirov galkin lukyanov mikheev skvortsov yudin belousov nesterov simonov prokofyev kharitonov knyazev tsvetkov levin mitrofanov voronov shevchenko kovalenko bondarenko tkachenko kravchenko boyko melnyk',
  tr:'mustafa ahmet ahmed mehmet hasan osman emre burak kemal arslan hakan cetin omer selim ibrahim yildirim murat bayram tarkan huseyin ali halil suleyman yusuf ismail recep ramazan kadir orhan erdogan serkan volkan baris tolga can efe kerem berk eren ayse fatma zeynep elif merve hatice emine gul sevim esra demet yurda tuba gulten feride nazli ozlem sibel derya burcu ebru gamze yasemin selin ceren yilmaz kaya demir sahin celik aydin ozturk aslan dogan koc yildiz ozkan cakir korkmaz ozdemir arslan kilic sari aksoy polat erdem kurt ozer bulut keskin unal guler tekin yavuz cetin gunes karaca tas uysal akin bozkurt durmaz kaplan',
  vi:'nguyen tran le pham hoang huynh phan vu vo dang bui do ho ngo duong ly van thi minh duc quang thanh hung tuan anh dung long nam hai son trung hieu khanh phuong linh huong lan mai hoa thu trang ngoc thuy hien tuyet hang',
  th:'somchai somsak prasert prayut thaksin chuan banharn surayud anand sarit chatchai suchinda thanom samak somkid wichai anan supachai kittisak siriporn somsri malee suda nipa yingluck pranee wanna kanya ratana boonmee srisuk chaiyaporn thongchai saengthong wongsuwan sukhum charoen kaewkla rattanakorn',
  tl:'dela delacruz cruz reyes bautista ocampo mendoza aquino marcos ramos santos villanueva castillo navarro macapagal estrada duterte rizal bonifacio aguinaldo mabini dimaculangan dimagiba bayani maganda ligaya marites jhun rommel arnel jomar mylene rowena maricel jocelyn analyn',
  id:'agung budi adi bayu hasan riza farid dharma wayan made nyoman ketut putu gede dewi sri ayu rani tika yuli wida tiwi maya rina putra saputra wijaya sari susanto setiawan hidayat kurniawan pratama santoso wibowo gunawan siregar nasution hutapea simanjuntak sitompul lubis harahap',
  ko:'kim lee park choi jung jeong kang cho yoon yun jang chang lim im han oh seo shin kwon hwang ahn an song ryu yoo hong jeon jun ko moon mun yang son bae baek huh heo nam noh roh minsu minjun jihoon seojun doyun siwoo yejun hajun jiho jiwon jieun seoyeon seoyun jiwoo hayoon minseo eunji sooyoung soojin hyejin yuna jimin taehyung jungkook hoseok namjoon seokjin yoongi',
  ja:'tanaka sato suzuki takahashi watanabe ito yamamoto nakamura kobayashi kato yoshida yamada sasaki yamaguchi matsumoto inoue kimura hayashi shimizu yamazaki mori abe ikeda hashimoto ishikawa ogawa okada goto hasegawa murakami kondo ishii saito sakamoto endo aoki fujii nishimura fukuda ota miura fujiwara okamoto matsuda nakagawa nakano harada ono tamura takeuchi kaneko wada nakayama ishida ueda morita hara shibata sakai kudo yokoyama miyazaki miyamoto uchida takagi taro ichiro jiro hiroshi takashi kenji yuki haruto sota yuto hinata riku kaito ren yamato sora hana yui aoi sakura himari mei rin yuna akari koharu mio emi yoko keiko yumiko naoko akiko tomoko hiroko kazuko michiko',
  zh:'wang li zhang liu chen yang huang zhao wu zhou xu sun ma zhu hu guo he gao lin luo zheng liang xie song tang han feng deng cao peng zeng xiao tian dong yuan pan cai jiang yu du ye cheng wei su lu ding ren shen yao jin xue jia xia fu fang zou xiong bai meng qin qiu hou jiang yin xiaoming wei jun hao yi ming hua jian ping lei jie tao bin bo chao gang qiang xin yong long fei lan mei ling hong fang yan xia na jing ting xiu juan qing xiaohong lili yuxuan zihan haoran yichen zixuan',
  ar:'mohammed muhammad mohamed ahmed ahmad ali omar umar hassan hussein hussain youssef yusuf ibrahim ismail khalid salim musa karim abdullah abdul abdel mahmoud mustafa hamza bilal tariq faisal saad nasser fahad sultan rashid saeed fatima fatma laila leila maryam mariam zainab aisha aysha amina salma yasmin nadia khadija huda noor nour rania layla sara hala dina rana alhassan alsaud almansour elsayed abdelaziz haddad khoury nasr saleh salah hamdan qasim jaber mansour aziz hamid habib',
  fa:'reza hossein abbas majid bahram hamid farhad nasser mehdi amir ali dariush kourosh cyrus babak arash kamran parviz shirin farideh leila parisa yasaman maryam sara niloufar golnar azadeh roya mahsa nasrin hosseini rahimi karimi amini nouri ahmadi mohammadi rezaei moradi hashemi jafari ghorbani sadeghi tehrani esfahani shirazi',
  hi:'anand ravi gopal nanda aditya vijay vishnu ashok vikram chandra pawan arjun karan rajan surya ramesh mahesh krishna vinay rahul rohit amit sunil anil sanjay raj raju rakesh suresh dinesh mukesh deepak manoj rajesh priya pooja neha anjali kavita kamala lata sita meera uma padma sunita anita rekha geeta asha lakshmi divya shreya sharma verma gupta kumar singh patel shah mehta desai joshi reddy rao nair iyer menon pillai das sen dutta bose chatterjee banerjee mukherjee agarwal jain yadav mishra pandey tiwari dubey chauhan thakur kapoor malhotra khanna chopra bhatt naidu',
  ur:'imran farooq hamid rashid naveed tariq usman zafar irfan nadeem shahid asif kamran waseem saima nasreen razia shabana rukhsana zahida tasleem firdous shireen sadia khan chaudhry chaudhary sheikh shaikh hussain malik rahman qazi mirza butt bhutto islam kabir afridi qureshi siddiqui ansari abbasi akhtar baig chughtai',
  ea:'abebe haile tesfaye getachew otieno kamau mwangi kipchoge ochola isaias yohannes mugo kibaki ngugi wainaina opeka ruto museveni kagame mbugua aster meseret tirunesh wanjiru akinyi nakato atieno zahra mercy wambui nyambura chebet jepchirchir gebre mekonnen kiprono mugabe nkata okon wamala abera desta kahinde mbaga nyerere odinga kenyatta kariuki njoroge omondi ochieng onyango wekesa kiplagat cheruiyot juma baraka amani neema zawadi rehema',
  wa:'kofi kwame kojo kwaku olu ade sanu yakubu chinedu chukwuemeka emeka obinna ikenna uche tunde femi segun bayo kayode babatunde oluwaseun ama akua adwoa abena akosua aminata fatou ngozi chioma adaeze amara funmilayo folake yetunde bisi adeyemi balogun okoro diallo sanogo okafor okonkwo nwosu eze obi adebayo ogunleye mensah asante boateng owusu osei traore keita toure coulibaly diop ndiaye fall sow ba',
};
const NAME_SUFFIXES=[ // ending, language, weight
  ['son','en',1.2],['ton','en',.8],['ford','en',1],['ley','en',1],['worth','en',1.4],['field','en',1],['ez','es',1.6],['az','es',.8],['ero','es',.8],['inho','pt',1.6],['eira','pt',1.4],['ao','pt',1.2],['oes','pt',1.2],
  ['eau','fr',1.6],['eux','fr',1.6],['ier','fr',1.2],['ault','fr',1.6],['ette','fr',1.4],['ini','it',1.6],['etti','it',1.6],['ucci','it',1.8],['elli','it',1.6],['one','it',.8],['ino','it',.8],['ese','it',1],
  ['mann','de',1.6],['berg','de',1.2],['stein','de',1.4],['ski','de',1.4],['wicz','de',1.8],['sson','de',1.6],['sen','de',1.2],['escu','de',1.8],['ovic','de',1.6],['ic','de',.6],['ova','ru',1.6],['ov','ru',1.6],['ev','ru',1.4],['eva','ru',1.4],['in','ru',.5],['enko','ru',1.6],['sky','ru',1],
  ['oglu','tr',2],['kaya','tr',1.4],['oglu','tr',2],['chai','th',1.6],['porn','th',1.6],['sak','th',1.2],['wong','th',.8],['akorn','th',1.6],
  ['moto','ja',1.6],['mura','ja',1.6],['yama','ja',1.6],['kawa','ja',1.6],['shi','ja',.8],['ko','ja',.6],['ro','ja',.6],['ta','ja',.3],
  ['adeh','fa',1.6],['ian','fa',.6],['pour','fa',1.6],['ullah','ur',1.4],['uddin','ur',1.6],['ani','hi',.6],['esh','hi',1.2],['endra','hi',1.6],['ajan','hi',1],['oye','wa',1.2],['wu','wa',1.2],['enge','ea',.8],
];
const NAME_INDEX=(()=>{const map=new Map();for(const [lang,list] of Object.entries(NAME_DICT))for(const word of new Set(list.split(' ')))if(word){(map.get(word)??map.set(word,[]).get(word)).push(lang);}return map;})();
const deaccent=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').replace(/[đĐ]/g,'d').replace(/ı/g,'i').replace(/ł/g,'l').toLowerCase();
// Scores every language by how likely its people are to carry this Latin-letter name; the phone language only tips close calls.
function latinNameLanguage(name){
  const score={};const add=(lang,w)=>{score[lang]=(score[lang]??0)+w;};
  const letters=[[/[ñ]/i,'es',2.5],[/[ãõ]/i,'pt',3],[/[ç]/i,'pt',.8],[/[ç]/i,'fr',.8],[/[ç]/i,'tr',.6],[/[ğşı]/i,'tr',4],[/[äöüß]/i,'de',1.6],[/[öü]/i,'tr',.8],[/[éèêëàâîôûùœ]/i,'fr',1.6],[/[ìòù]/i,'it',1.2],[/[ąęłżźśćń]/i,'de',3],[/[őű]/i,'de',3],[/[åæø]/i,'de',3],[/[ăâđêôơư]|[ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i,'vi',5]];
  for(const [re,lang,w] of letters)if(re.test(name))add(lang,w);
  const words=deaccent(name).split(/[^a-z]+/).filter(Boolean);
  for(const [i,word] of words.entries()){
    const known=NAME_INDEX.get(word)??NAME_INDEX.get(word.replace(/-/g,''));
    if(known)for(const lang of known)add(lang,3/known.length);
    else for(const [end,lang,w] of NAME_SUFFIXES)if(word.length>end.length+1&&word.endsWith(end)){add(lang,w);break;}
    if(i===0&&words.length>1&&NAME_INDEX.get(words.slice(0,2).join(''))){for(const lang of NAME_INDEX.get(words.slice(0,2).join('')))add(lang,1);}
  }
  // two Chinese syllables or a Korean/Japanese structure tell more than single words
  if(words.length&&words.every(w=>/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(i|u|v|a|o|e|ai|ei|ao|ou|an|en|ang|eng|ong|ia|ie|iao|iu|ian|in|iang|ing|iong|ua|uo|uai|ui|uan|un|uang|ueng|ve|van|vn|er)+$/.test(w)&&w.length<=12))add('zh',1.2);
  const langs=(navigator.languages?.length?navigator.languages:[navigator.language||'']).map(l=>l.toLowerCase().slice(0,2));
  const phone={en:'en',es:'es',pt:'pt',fr:'fr',it:'it',de:'de',nl:'de',pl:'de',sv:'de',da:'de',nb:'de',fi:'de',cs:'de',hu:'de',ro:'de',ru:'ru',uk:'ru',tr:'tr',vi:'vi',th:'th',tl:'tl',fil:'tl',id:'id',ms:'id',ko:'ko',ja:'ja',zh:'zh',ar:'ar',fa:'fa',hi:'hi',ur:'ur',bn:'hi',sw:'ea',am:'ea',yo:'wa',ig:'wa',ha:'wa'};
  const prior=phone[langs[0]];if(prior)add(prior,.7);
  const best=Object.entries(score).sort((a,b)=>b[1]-a[1]);
  if(!best.length||best[0][1]<=.7&&!prior)return 'en';
  return best[0][0];
}

/* ---------- languages: translate explicitly when rendering text and labels ----------
   Exact phrases first, then patterns
   (numbers, 「国家 · 时期」 lines, trophy goals), each captured piece translated in turn. */
const LANGS=[['en','English'],['zh','简体中文'],['zh-Hant','繁體中文'],['ja','日本語'],['ko','한국어'],['es','Español'],['pt','Português'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['ru','Русский'],['ar','العربية'],['hi','हिन्दी'],['id','Bahasa Indonesia'],['tr','Türkçe'],['vi','Tiếng Việt'],['th','ไทย']];
// Each language owns its phrases, patterns and interface labels.
const I18N=Object.fromEntries(LANGS.filter(([code])=>code!=='zh').map(([code])=>[code,{ready:false,words:{},pats:{}}]));
I18N.zh={ready:true,words:{},pats:{},ui:{"trophy":{"stop":["停止连抽","下一张后停止"],"centuries":["跨世纪","收集 {n} 张在抽到时已跨越世纪的卡"],"silver":["银发传奇","收集 {n} 张已满 70 岁且有 SSR 及以上天赋的卡"]},"binderSort":["图鉴排序","从高到低排序","最新收录","体质","智力","幸福","名气","相貌","运气","一生寿命"]}};
const loadLanguage=createLanguageLoader(I18N,WISH_CALLS,i18nWishes);
// wishes are built from templates: fill a language's templates with the same picks as the Chinese
function i18nWishes(lang,M){
  const W=I18N[lang].words;
  for(const [pattern,opts] of WISH_CALLS){
    const ep=M[pattern];if(!ep||pattern==='{}')continue;
    const zo=opts.map(o=>o.split('/')),eo=opts.map(o=>M[o]?.split('/'));
    if(eo.some(x=>!x))continue;
    const indexed=/\{\d\}/.test(ep);
    const walk=(k,zt,picks)=>{
      if(k===zo.length){let n=0;W[zt]=indexed?ep.replace(/\{(\d)\}/g,(_,d)=>eo[d][picks[d]]):ep.replace(/\{\}/g,()=>eo[n][picks[n++]]);return;}
      zo[k].forEach((z,i)=>walk(k+1,zt.replace('{}',z),[...picks,i]));
    };
    walk(0,pattern,[]);
  }
}
// patterns: id, regex over the Chinese text. $1.. in a language's template are filled with the (translated) captures.
const I18N_PATS=[
  ['lv',/^([\d,]+) 级$/],['lvSplash',/^([\d,]+)级$/],['pts',/^([\d,]+) 分$/],['cards',/^([\d,]+)张$/],['times',/^([\d,]+) ?次$/],['countX',/^×([\d,]+)$/],
  ['birthplace',/^出生于(.+)$/],
  ['bornDBC',/^公元前([\d,]+)年([\d,]+)月([\d,]+)日出生$/],['bornD',/^公元([\d,]+)年([\d,]+)月([\d,]+)日出生$/],['yearAD',/^公元([\d,]+)年$/],['yearsM',/^年([\d,]+)个月$/],['quote',/^「(.+)」$/],['rankOf',/^第 ([\d,]+) 名 \/ ([\d,]+) 人$/],['rankN',/^第 ([\d,]+) 名$/],['peopleN',/^([\d,]+) 人$/],['beyond',/^超越了 ([\d.]+)% 的人类。$/],['tooEarly',/^(.+)要到 (-?\d+) 年前后才出现。$/],
  ['bornBC',/^公元前([\d,]+)年出生$/],['bornMBC',/^公元前([\d,]+)年([\d,]+)月出生$/],['bornM',/^公元([\d,]+)年([\d,]+)月出生$/],['topOf',/^全人类排名前([\d,]+)分之一$/],['born',/^(?:公元)?([\d,]+)年出生$/],['yearBC',/^公元前([\d,]+)年$/],['year',/^([\d,]+)年$/],
  ['ageY',/^([\d,]+)岁$/],['ageYM',/^([\d,]+)岁([\d,]+)个月$/],['ageM',/^([\d,]+)个月$/],['yearsMonths',/^岁([\d,]+)个月$/],
  ['collected',/^已收录 ([\d,]+) 张卡 · ([\d,]+) 张已收藏$/],['rankAria',/^(\w+) ([\d,]+)，查看卡片排名$/],
  ['attrAria',/^(.+)，([\d,]+) 分(?:，(\w+)级)?，超越了 ([\d.]+)% 的人类，查看排名$/],
  ['giftQuota',/^今日已领取 (\d+) \/ (\d+) 份礼物$/],
  ['shelfReset',/^货架重置$/],['goldLv',/^([\d,]+)级可免费领取$/],
  ['g_open',/^开启 ([\d,]+) 包$/],['g_cards',/^拥有 ([\d,]+) 张卡$/],['g_level',/^升到 ([\d,]+) 级$/],['g_tier',/^拥有 ([\d,]+) 张 (R|SR|SSR|UR)$/],['g_rainbow',/^集齐 ([\d,]+) 种稀有度$/],
  ['g_places',/^收集 ([\d,]+) 个地区的人$/],['g_home',/^同一个地区收集 ([\d,]+) 人$/],['g_eras',/^五个时代各收集 ([\d,]+) 人$/],['g_old',/^收集 ([\d,]+) 个公元前 5000 年以前出生的人$/],
  ['g_now',/^收集 ([\d,]+) 个 1950 年以后出生的人$/],['g_roles',/^收集 ([\d,]+) 种职业$/],['g_elders',/^收集 ([\d,]+) 位活过 80 岁的人$/],['g_century',/^收集 ([\d,]+) 位活过 100 岁的人$/],
  ['g_babies',/^收集 ([\d,]+) 个不满 1 岁的人$/],['g_talents',/^收集 ([\d,]+) 种不同的天赋$/],['g_gifted',/^拥有 ([\d,]+) 张带 3 个以上天赋的卡$/],['g_genius',/^拥有 ([\d,]+) 个 SSR 以上的天赋$/],
  ['g_peak',/^拥有 ([\d,]+) 张单项属性达到 SSR 的卡$/],['g_hex',/^拥有 ([\d,]+) 张六项属性都不低于 60 的卡$/],['g_attr',/^拥有 ([\d,]+) 张(.+)达到 R 的卡$/],
  ['g_kinds',/^开过 ([\d,]+) 种卡包$/],['g_ten',/^开启 ([\d,]+) 个 10 张的卡包$/],['g_gold',/^开启 ([\d,]+) 个黄金包$/],['g_blue',/^开启 ([\d,]+) 个稀有类卡包$/],
  ['g_twin',/^([\d,]+) 次在一包里开出 2 张以上 SR$/],['g_hot',/^连续 ([\d,]+) 包都开出 R 以上$/],['g_dry',/^连续 ([\d,]+) 包只开出 N$/],['g_night',/^在凌晨 0–5 点开启 ([\d,]+) 包$/],
  ['g_dawn',/^在清晨 5–8 点开启 ([\d,]+) 包$/],['g_streak',/^连续 ([\d,]+) 天开包$/],['g_market',/^在市场领取 ([\d,]+) 包$/],['g_refresh',/^刷新货架 ([\d,]+) 次$/],
  ['g_past',/^回忆起 ([\d,]+) 个前世$/],['g_namesake',/^找到 ([\d,]+) 个同名的人$/],['g_fav',/^收藏 ([\d,]+) 张卡$/],['g_shares',/^分享 ([\d,]+) 次卡片$/],['g_gifts',/^领取 ([\d,]+) 份礼物$/],
  ['g_total',/^获得 ([\d,]+) 个奖杯$/],
  ['expGain',/^(.+) exp\+([\d,]+)$/],['pastOf',/^(.+)的前世是：$/],
  ['packN',/^(.+包) ([\d,]+)张$/],['rarePack',/^稀有(.+)包$/],['pack',/^(.+)包$/], // the generic ones last
];
let LANG='zh';
const LANG_KEY=pilotOnly?'acgn-first-test-lang':'neptunia-community-lang';
function detectLang(){
  const supported=code=>LANGS.some(([available])=>available===code);
  try{
    const saved=localStorage.getItem(LANG_KEY);
    if(supported(saved))return saved;
  }catch{}
  const preferred=navigator.languages?.length?navigator.languages:[navigator.language];
  for(const locale of preferred){
    if(!locale)continue;
    const [base,variant]=locale.toLowerCase().split(/[-_]/);
    const code=base==='zh'&&['hant','tw','hk','mo'].includes(variant)?'zh-Hant':base;
    if(supported(code))return code;
  }
  return 'en';
}
const HAN=/[一-鿿]/;
function trIn(lang,s){
  const pack=I18N[lang];if(!pack)return null;
  const hit=pack.words[s];if(hit!==undefined)return hit;
  if(s.startsWith('「')&&s.endsWith('」')){
    const wish=s.slice(1,-1);
    const translation=(lang==='en'?legacy?.historicalProfileWishes.get(wish):null)??pack.words[wish];
    // A missing wish must fall through to the English lookup, not just change its quotation marks.
    return translation&&translation!==wish?pack.pats.quote.replace('$1',()=>translation):null;
  }
  for(const [id,re] of I18N_PATS){
    const m=s.match(re);if(!m)continue;
    const tpl=pack.pats[id];if(tpl===undefined)continue;
    const num=x=>/^\d{1,3}(,\d{3})+$/.test(x)?Number(x.replace(/,/g,'')).toLocaleString(lang==='zh-Hant'?'zh':lang):x; // grouped numbers follow the language
    return typeof tpl==='function'?tpl(...m.slice(1).map(x=>x===undefined?x:HAN.test(x)?tr(x,lang):(/^[\d,]+$/.test(x)?x.replace(/,/g,''):x))):tpl.replace(/\$(\d)/g,(_,i)=>{const x=m[i]??'';return HAN.test(x)?tr(x,lang):num(x);});
  }
  if(s.includes(' · ')){const parts=s.split(' · ').map(p=>tr(p,lang));return parts.join(' · ');}
  return null;
}
// translate one piece of Chinese text into the current language (English, then the original, when a phrase is missing)
function tr(s,lang=LANG){
  if(lang==='zh'||!s||!HAN.test(s))return s;
  if(lang==='zh-Hant')return I18N[lang].words[s]??toHant(s);
  const t=s.trim();if(!t)return s;
  const name=legacy?.translatedName(t,lang);
  if(name)return t===s?name:s.replace(t,name);
  let out=trIn(lang,t)??(lang!=='en'?trIn('en',t):null);
  if(out===null)return s;
  const post=I18N[lang]?.post;if(post)out=post(out);
  return t===s?out:s.replace(t,out);
}
const domI18n=createDomTranslator(tr);
let langRequest=0, toHant;
async function setLang(code,save=true){
  const request=++langRequest;
  try{
    if(code==='zh-Hant'||code==='ja'){
      const conversion=await import('./i18n/traditional.js');
      toHant=s=>conversion.toHant(s,legacy?.isPersonName(s));
    }
    await loadLanguage(code);
  }
  catch(error){if(request!==langRequest)return false;throw error;}
  if(request!==langRequest)return false;
  domI18n.restore(document.body);
  LANG=code;document.documentElement.lang=code;
  const heading=byId('gameTitle');
  domI18n.text(heading.firstElementChild,pilotMode?'跨作品':'海王星');
  heading.lastChild.nodeValue=pilotMode?' · 角色收藏卡':' · 次元图鉴';
  domI18n.text(byId('gameTagline'),pilotMode?`共 ${pilotCards.length} 张 · 动画、漫画、游戏与轻小说`:'拆开卡包，收集游戏业界的角色与女神形态。');
  document.title=pilotMode?(location.hostname==='acgncards.com'?'ACGN官网':'跨作品 · 角色收藏卡'):'海王星 · 次元图鉴';
  if(save)try{localStorage.setItem(LANG_KEY,code);}catch{}
  domI18n.translate(document.body);
  document.dispatchEvent(new Event('langchange'));
  return true;
}
const LANG_ICON='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="12" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M5.6 12.6 8.5 6.3l2.9 6.3M6.6 10.5h3.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><rect x="9.5" y="8.5" width="12" height="12" rx="3" fill="#fffdf8" stroke="currentColor" stroke-width="1.5"/><text x="15.5" y="18.3" text-anchor="middle" font-size="8.6" font-weight="700" fill="currentColor" font-family="system-ui,sans-serif">文</text></svg>';

/* ===================== presentation layer: sound, motion, interface ===================== */
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const shapes={
  star:'<path fill="currentColor" stroke="none" d="M12 1c.7 5.6 4.4 9.3 11 11-6.6 1.7-10.3 5.4-11 11-.7-5.6-4.4-9.3-11-11C7.6 10.3 11.300 6.600 12 1Z"/>',
  arrow:'<path d="M4 12h15m-5.500-5.500L19 12l-5.500 5.500"/>',
  back:'<path d="M20 12H5m5.500 5.500L5 12l5.500-5.500"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9.300 9.200a2.800 2.800 0 0 1 5.500.700c0 1.900-2.800 2.200-2.800 4.100m0 2.900h.010"/>',
  book:'<rect x="4.500" y="3.500" width="15" height="17" rx="2"/><path d="M8.500 3.500v17m3-12.500h4.500m-4.500 3.500h3.500"/>',
  heart:'<path d="M20.500 8.700c0 4.300-8.500 9.800-8.500 9.800s-8.500-5.500-8.500-9.800A4.300 4.300 0 0 1 12 7.100a4.300 4.300 0 0 1 8.500 1.600Z"/>',
  sound:'<path d="M4 9.500v5h3.500l4.500 3.800V5.700L7.500 9.500H4Zm11.500 0a4 4 0 0 1 0 5m2.700-7.300a7.500 7.500 0 0 1 0 9.600"/>',
  mute:'<path d="M4 9.500v5h3.500l4.500 3.800V5.700L7.500 9.500H4Zm12 .500 4 4m0-4-4 4"/>',
  shield:'<path d="M12 3 4 6v6c0 4.5 4 7.5 8 9 4-1.5 8-4.5 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  file:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
  archive:'<path d="M4 9h16v11H4zM3 4h18v5H3zM9 13h6"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 10.300v5.200m0-8.100h.010"/>',
};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>domI18n.html(el,icon(el.dataset.icon)));

const gameAudio=createGameAudio(()=>save.sound);
const {audio,sfx,tearStart,tearDrive,tearStop}=gameAudio;

/* ---------- starfield ---------- */
const sky=byId('sky'),skyCtx=sky.getContext('2d');
let stars=[],skyDpr=1,meteor=null,nextMeteor=5000;
function sizeSky(){
  skyDpr=Math.min(window.devicePixelRatio||1,2);
  sky.width=Math.round(innerWidth*skyDpr);sky.height=Math.round(innerHeight*skyDpr);
  const rng=randomFor(1000,0x57a2),count=Math.min(280,Math.round(innerWidth*innerHeight/2400));
  stars=Array.from({length:count},()=>{
    const depth=rng();
    return {x:rng(),y:rng(),r:(.35+depth*depth*1.15)*skyDpr,a:.18+depth*.7,speed:.4+rng()*1.6,phase:rng()*TAU,warm:rng()<.22};
  });
  drawSky(performance.now());
}
function drawSky(now){
  const w=sky.width,h=sky.height,t=now/1000;
  skyCtx.clearRect(0,0,w,h);
  for(const s of stars){
    const twinkle=motion.matches?1:.62+.38*Math.sin(t*s.speed+s.phase);
    skyCtx.globalAlpha=s.a*twinkle;
    skyCtx.fillStyle=s.warm?'#ffe9c4':'#dfe4ff';
    const y=((s.y+t*.0016*s.r/skyDpr)%1)*h;
    skyCtx.beginPath();skyCtx.arc(s.x*w,y,s.r,0,TAU);skyCtx.fill();
  }
  if(meteor){
    const p=(now-meteor.start)/meteor.span;
    if(p>=1)meteor=null;
    else{
      const x=meteor.x+meteor.dx*p,y=meteor.y+meteor.dy*p,tail=.16;
      const g=skyCtx.createLinearGradient(x,y,x-meteor.dx*tail,y-meteor.dy*tail);
      g.addColorStop(0,`rgba(255,246,222,${Math.sin(p*Math.PI)*.9})`);g.addColorStop(1,'rgba(255,246,222,0)');
      skyCtx.globalAlpha=1;skyCtx.strokeStyle=g;skyCtx.lineWidth=1.2*skyDpr;skyCtx.lineCap='round';
      skyCtx.beginPath();skyCtx.moveTo(x,y);skyCtx.lineTo(x-meteor.dx*tail,y-meteor.dy*tail);skyCtx.stroke();
    }
  }
  skyCtx.globalAlpha=1;
}
let skyFrame=0;
function skyLoop(now){
  if(++skyFrame%2===0){
    if(!meteor&&now>nextMeteor){
      meteor={start:now,span:900,x:(.15+Math.random()*.7)*sky.width,y:Math.random()*.3*sky.height,dx:(.25+Math.random()*.2)*sky.width*(Math.random()<.5?-1:1),dy:.22*sky.height};
      nextMeteor=now+6000+Math.random()*9000;
    }
    drawSky(now);
  }
}

/* ---------- particles ---------- */
const fx=byId('fx'),fxCtx=fx.getContext('2d'),flash=byId('flash');
const TIER_COLORS=[['#a9b6cc','#c9d3e3','#8e9bb3'],['#2f7bff','#6fb0ff','#1d5fe0'],['#8b4dff','#b98cff','#ff6fd0','#6a35e0'],['#ff9f0a','#ffc93c','#ff7a1a','#ffd978'],['#ff3d7f','#ff9f0a','#ffd60a','#22d39a','#2f9bff','#a855f7']];
let fxDpr=1,particles=[],rings=[],fxRunning=false,fxLast=0,fxRaf=0;
const sprites=new Map();
function sprite(color){
  let c=sprites.get(color);
  if(!c){
    c=document.createElement('canvas');c.width=c.height=64;
    const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'#ffffff');g.addColorStop(.2,color);g.addColorStop(.42,rgba(color,.55));g.addColorStop(1,rgba(color,0));
    x.fillStyle=g;x.fillRect(0,0,64,64);sprites.set(color,c);
  }
  return c;
}
function sizeFx(){fxDpr=renderDpr();const w=Math.max(1,Math.round(innerWidth*fxDpr)),h=Math.max(1,Math.round(innerHeight*fxDpr));if(fx.width!==w||fx.height!==h){fx.width=w;fx.height=h;}}
function clearFxSurface(){fxCtx.setTransform(1,0,0,1,0,0);fxCtx.globalAlpha=1;fxCtx.globalCompositeOperation='source-over';fxCtx.clearRect(0,0,fx.width,fx.height);}
function clearTransientFx(){particles.length=0;rings.length=0;bubbles.length=0;bands.length=0;flyers.length=0;clearFxSurface();flash.classList.remove('go');if(!fxHooks.length){if(fxRaf)cancelAnimationFrame(fxRaf);fxRaf=0;fxRunning=false;fx.hidden=true;}}
function clearMouthFx(){motes.length=0;pack3d.mouthDirty=false;const c=byId('ribbons'),ctx=c.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;ctx.clearRect(0,0,c.width,c.height);c.width=c.height=1;}
let chestEffectOwner=null;
function emit(x,y,count,{colors,angle=-Math.PI/2,spread=Math.PI,speed=[80,400],life=[.5,1.2],size=[1.5,4],gravity=420,drag=2,delay=0,jitter=0,confetti=false}){
  if(motion.matches||document.hidden)return;
  if(mobileRender)count=Math.ceil(count*.60);
  for(let i=0;i<count;i++){
    const a=angle+(Math.random()-.5)*spread,v=speed[0]+Math.random()*(speed[1]-speed[0]);
    particles.push({x:x+(Math.random()-.5)*jitter,y:y+(Math.random()-.5)*jitter*.3,vx:Math.cos(a)*v,vy:Math.sin(a)*v,age:-delay-Math.random()*.08,
      life:life[0]+Math.random()*(life[1]-life[0]),size:size[0]+Math.random()*(size[1]-size[0]),gravity,drag,color:colors[Math.floor(Math.random()*colors.length)],spin:Math.random()*TAU,star:Math.random()<.22,confetti,owner:chestEffectOwner,turn:(Math.random()-.5)*14,flip:6+Math.random()*10});
  }
  const cap=mobileRender?240:600;if(particles.length>cap)particles.splice(0,particles.length-cap);
  startFx();
}
let bubbles=[],bands=[],flyers=[],fxHooks=[];
function startFx(){if(!fxRunning){fxRunning=true;fxLast=performance.now();sizeFx();fx.hidden=false;fxRaf=requestAnimationFrame(fxLoop);}}
function ring(x,y,color,radius,span,delay=0){
  if(motion.matches)return;
  rings.push({x,y,color,radius,span,age:-delay,owner:chestEffectOwner});if(rings.length>(mobileRender?12:32))rings.shift();startFx();
}
function ripples(x,y,colors,count,radius,span=1.6,gap=.28){for(let i=0;i<count;i++)ring(x,y,colors[i%colors.length],radius*(1-i*.07),span,i*gap);}
function bubble(x,y,count,{colors,spreadX=60,spreadY=16,size=[3,10],rise=[30,90],life=[1.8,3.2],window=.8}={}){
  if(motion.matches)return;
  for(let i=0;i<count;i++)bubbles.push({x:x+(Math.random()-.5)*2*spreadX,y:y+(Math.random()-.5)*2*spreadY,r:size[0]+Math.random()*(size[1]-size[0]),vy:-(rise[0]+Math.random()*(rise[1]-rise[0])),amp:3+Math.random()*9,freq:.8+Math.random()*1.4,phase:Math.random()*TAU,age:-Math.random()*window,life:life[0]+Math.random()*(life[1]-life[0]),color:colors[Math.floor(Math.random()*colors.length)]});
  const cap=mobileRender?55:130;if(bubbles.length>cap)bubbles.splice(0,bubbles.length-cap);
  startFx();
}
function band(colors,{duration=1.4,thick=.5,amp=16,alpha=.8,delay=0}={}){
  if(motion.matches)return;
  bands.push({colors,duration,thick,amp,alpha,age:-delay,phase:Math.random()*TAU});if(bands.length>(mobileRender?2:4))bands.shift();startFx();
}
function mote(x,y,r,color,alpha,star){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||!Number.isFinite(alpha)||r<=0||alpha<=0)return;
  fxCtx.globalAlpha=Math.min(1,alpha);fxCtx.fillStyle=color;fxCtx.beginPath();
  if(star){const k=r*2.2;fxCtx.moveTo(x,y-k);fxCtx.quadraticCurveTo(x,y,x+k,y);fxCtx.quadraticCurveTo(x,y,x,y+k);fxCtx.quadraticCurveTo(x,y,x-k,y);fxCtx.quadraticCurveTo(x,y,x,y-k);}
  else fxCtx.arc(x,y,r,0,TAU);
  fxCtx.fill();
}
const easeInOut=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function fxLoop(now){
  fxRaf=0;
  if(mobileRender&&now-fxLast<30&&!document.hidden){fxRaf=requestAnimationFrame(fxLoop);return;}
  const ageDt=Math.max(0,(now-fxLast)/1000),dt=Math.min(.05,ageDt);fxLast=now;
  const w=innerWidth,h=innerHeight,t=now/1000;
  clearFxSurface();fxCtx.setTransform(fxDpr,0,0,fxDpr,0,0);
  bands=bands.filter(b=>(b.age+=ageDt)<b.duration);
  for(const b of bands){
    if(b.age<0)continue;
    const u=easeInOut(b.age/b.duration),th=b.thick*h,lead=h+b.amp*2-u*(h+th+b.amp*4);
    const lead_y=x=>lead+b.amp*Math.sin(x*.012+t*2.2+b.phase)+b.amp*.45*Math.sin(x*.031-t*3.1+b.phase*2);
    const trail_y=x=>lead+th+b.amp*Math.sin(x*.014-t*2+b.phase+1.3)+b.amp*.4*Math.sin(x*.027+t*2.6);
    const g=fxCtx.createLinearGradient(0,lead,0,lead+th);
    g.addColorStop(0,rgba(b.colors[0],0));
    b.colors.forEach((c,i)=>g.addColorStop(.2+.6*i/Math.max(1,b.colors.length-1),c));
    g.addColorStop(1,rgba(b.colors[b.colors.length-1],0));
    fxCtx.globalAlpha=b.alpha;fxCtx.fillStyle=g;fxCtx.beginPath();
    for(let x=0;x<=w+8;x+=8)fxCtx.lineTo(x,lead_y(x));
    for(let x=Math.ceil((w+8)/8)*8;x>=0;x-=8)fxCtx.lineTo(x,trail_y(x));
    fxCtx.closePath();fxCtx.fill();
  }
  rings=rings.filter(r=>(r.age+=ageDt)<r.span);
  for(const r of rings){
    if(r.age<0)continue;
    const p=r.age/r.span,e=1-Math.pow(1-p,4),a=Math.pow(1-p,1.5);
    fxCtx.strokeStyle=r.color;
    fxCtx.globalAlpha=a*.5;fxCtx.lineWidth=1.2;fxCtx.beginPath();fxCtx.arc(r.x,r.y,r.radius*e,0,TAU);fxCtx.stroke();
  }
  bubbles=bubbles.filter(b=>(b.age+=ageDt)<b.life);
  for(const b of bubbles){
    if(b.age<0)continue;
    const q=b.age/b.life,y=b.y+b.vy*b.age,x=b.x+Math.sin(b.age*b.freq*Math.PI+b.phase)*b.amp;
    const pop=q>.86?(q-.86)/.14:0,r=b.r*Math.min(1,b.age*3)*(1+pop*.45),a=(q<.12?q/.12:1)*(1-pop);
    if(r<=.2)continue;
    mote(x,y,Math.min(r,4.2),b.color,a*.9,b.r>7.5);
  }
  particles=particles.filter(p=>(p.age+=ageDt)<p.life);
  for(const p of particles){
    if(p.age<0)continue;
    const damp=Math.exp(-p.drag*dt);
    p.vx*=damp;p.vy=p.vy*damp+p.gravity*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
    const t2=p.age/p.life,fade=t2<.15?t2/.15:Math.pow(1-t2,1.3),flicker=.8+.2*Math.sin(p.age*9+p.spin);
    mote(p.x,p.y,p.size*(1.15-.45*t2),p.color,fade*flicker,p.star);
  }
  flyers=flyers.filter(f=>(f.age+=ageDt)<f.life);
  for(const f of flyers){ // the same motes, flown along a spiral to a target
    if(f.age<0)continue;
    const k=f.age/f.life,e=k*k*(3-2*k),r=f.rad*Math.sin(Math.PI*k)*(1-k*.4),a=f.phase+f.turn*TAU*e;
    mote(f.sx*(1-e)+f.tx*e+Math.cos(a)*r,f.sy*(1-e)+f.ty*e+Math.sin(a)*r*.7,f.size*(1.2-.45*k),f.color,Math.min(1,k*6)*(k>.9?(1-k)*10:1)*(.8+.2*Math.sin(f.age*9+f.phase)),f.star);
  }
  fxHooks=fxHooks.filter(hook=>{try{return hook(dt)!==false;}catch(e){console.warn('Effect interrupted',e);recoverChargeFx();return false;}});
  fxCtx.globalAlpha=1;
  if(particles.length||rings.length||bubbles.length||bands.length||flyers.length||fxHooks.length)fxRaf=requestAnimationFrame(fxLoop);
  else{fxRunning=false;clearFxSurface();fx.hidden=true;}
}
const DOT_COLORS=MOUTH_COLORS;
function floatDots(x,y,tier,count,spread){emit(x,y,count,{colors:DOT_COLORS[tier],spread:TAU,speed:[20,140],life:[1.4,3],size:[1.4,3.8],gravity:-34,drag:1.4,jitter:spread});}
function burstFx(rect,tier){
  const x=rect.x+rect.width*.5,y=rect.y+rect.height*.14;
  flash.className='flash '+RARITIES[tier].key;void flash.offsetWidth;flash.classList.add('go');
  ripples(x,y,TIER_COLORS[tier],2+Math.min(tier,2),Math.max(innerWidth,innerHeight)*(.3+tier*.08),1.4,.22);
  emit(x,y,30+tier*22,{colors:DOT_COLORS[tier],spread:2.2,speed:[90,420+tier*60],life:[.8,1.6+tier*.2],size:[1.2,3.4],gravity:-40,drag:2.2,jitter:rect.width*.6});
}
const dim=byId('dim'),urSplash=byId('urSplash'),frame=byId('frame'),rays=byId('rays'),beat=byId('beat');
function dimTo(value){
  dim.style.opacity=String(value);
  if(pilotMode) document.body.toggleAttribute('data-dimmed',value > 0.25);
}
let packCeremonyAudio=null;
function endCeremony(){
  packCeremonyAudio=null;
  revealTimers.forEach(clearTimeout);revealTimers=[];ctaRow?.classList.remove('waiting');
  clearTransientFx();dimTo(0);urSplash.classList.remove('go');rays.classList.remove('go');beat.classList.remove('go');card?.classList.remove('foil','dissolve');
}
function cardCenter(){const r=card.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r];}
const ctaRow=document.querySelector('.cta-row');
const REVEAL_DONE=[650,1250,2600,4700,7000];
const SSR_EFFECT_END=8400,UR_EFFECT_END=10200;
function ceremony(person,cue=null){
  if(!cue&&resultSource==='home'&&manualPack.length>1)packCeremonyAudio={sources:[],end:0};
  const play=(effect,tier)=>sfx(effect,tier,cue??packCeremonyAudio);
  const tier=person.tier,colors=TIER_COLORS[tier],at=(ms,run)=>revealTimers.push(setTimeout(run,ms));
  at(REVEAL_DONE[tier],()=>{ctaRow.classList.remove('waiting');if(resultSource!=='batch'&&!revealQueue.length)checkTrophies();});
  const present=()=>{
    cardStage.classList.add('lit');
    presentResultCard(cue);
    card.classList.add('reveal-'+tier);
  };
  const big=Math.max(innerWidth,innerHeight);
  if(tier===0){present();play('reveal',0);return;}
  if(tier===1){
    present();play('flip');
    at(620,()=>{play('reveal',1);const [x,y,r]=cardCenter();ripples(x,y,colors,2,big*.55,1.7,.32);floatDots(x,y,1,24,r.width*.8);});
    return;
  }
  const rise=(bandColors,soft)=>{ // the old SSR build-up, now used for SR
    dimTo(.5);play('swell',tier);
    band(bandColors[0],{duration:1.7,thick:.45,amp:18,alpha:.55});
    band(bandColors[1],{duration:1.9,thick:.28,amp:12,alpha:.42,delay:.2});
    bubble(innerWidth/2,innerHeight+10,30,{colors,spreadX:innerWidth*.5,size:[3,12],rise:[120,260],life:[2,3.2],window:1.2});
    at(700,()=>{present();play('flip');});
    at(2000,()=>{play('reveal',soft?2:3);const [x,y,r]=cardCenter();ripples(x,y,colors,4,big*.85,2.1,.3);bubble(x,r.bottom-10,22,{colors,spreadX:r.width*.7,size:[2,6],rise:[40,130],window:1.6});floatDots(x,y,tier,70,r.width*1.2);});
    for(const d of [2100,2300,2520,2800,3080])at(d,()=>play('bloop',tier));
    at(5400,()=>dimTo(0));
  };
  if(tier===2){rise([['#efe4ff','#b98cff','#8b4dff','#efe4ff'],['#fbf6ff','#d9c2ff','#fbf6ff']],true);return;}
  const splash=(text,cls)=>{domI18n.text(urSplash.querySelector('b'),text);urSplash.className='ur-splash '+cls;void urSplash.offsetWidth;at(380,()=>urSplash.classList.add('go'));};
  if(tier===3){ // the old UR ceremony, in gold
    dimTo(.7);play('urIntro');
    const gold=['#fff1cc','#ffd36b','#f5a623','#ff7a1a','#ffd36b','#fff1cc'];
    band(gold,{duration:2.7,thick:1.35,amp:26,alpha:.86});
    band(gold.slice().reverse(),{duration:2.9,thick:.6,amp:18,alpha:.45,delay:.25});
    bubble(innerWidth/2,innerHeight+10,60,{colors,spreadX:innerWidth*.55,size:[4,16],rise:[140,320],life:[2.2,3.4],window:2});
    splash('SSR','ssr');
    at(2600,()=>{present();play('flip');});
    at(4100,()=>{play('reveal',4);const [x,y,r]=cardCenter();ripples(x,y,colors,6,big,2.5,.26);bubble(x,r.bottom,22,{colors,spreadX:r.width*.8,size:[2,6],rise:[40,150],window:2});floatDots(x,y,3,80,r.width*1.4);});
    for(const d of [4200,4380,4560,4820,5100])at(d,()=>play('bloop',3));
    at(5440,()=>{play('bloop',3);if(cue)waitForBatchCue(cue);});
    at(5600,()=>{const end=performance.now()+2400;const drift=()=>{if(performance.now()>end||screen!=='result')return;floatDots(Math.random()*innerWidth,innerHeight*(.3+Math.random()*.6),3,2,40);revealTimers.push(setTimeout(drift,140));};drift();});
    at(SSR_EFFECT_END,()=>{dimTo(0);if(cue)batchVisualFinished(cue);});
    return;
  }
  // UR: a beat builds (light pulses on every kick), drops into the UR mark, then the card arrives sheathed in holographic foil that breaks into light
  dimTo(.9);play('urBuild');
  const holo=['#e8437f','#f08a2c','#e8c22a','#2fc08c','#3b82f6','#8b5cf6','#e8437f'];
  rays.classList.remove('go');void rays.offsetWidth;rays.classList.add('go');
  const cx=innerWidth/2,cy=innerHeight*.45,pulse=(k,scale)=>{ripples(cx,cy,[holo[k%6]],1,big*scale,.9,0);beat.classList.remove('go');void beat.offsetWidth;beat.classList.add('go');};
  [0,750,1350,1800].forEach((d,i)=>at(d+450,()=>pulse(i,.35+i*.1)));
  for(let i=0;i<8;i++)at(1000+Math.pow(i/8,.7)*1000,()=>floatDots(cx+(Math.random()-.5)*innerWidth*.6,cy+(Math.random()-.5)*innerHeight*.4,4,3,30));
  at(2000,()=>{
    play('urDrop');splash('UR','ur');
    flash.className='flash UR';void flash.offsetWidth;flash.classList.add('go');
    band(holo,{duration:3,thick:1.5,amp:28,alpha:.9});band(holo.slice().reverse(),{duration:3.2,thick:.7,amp:20,alpha:.5,delay:.3});
    bubble(innerWidth/2,innerHeight+10,50,{colors,spreadX:innerWidth*.55,size:[4,16],rise:[140,320],life:[2.2,3.4],window:2});
  });
  for(let i=0;i<4;i++)at(2900+i*950+420,()=>pulse(i+4,.3));
  at(4000,()=>{card.classList.add('foil');present();});
  at(5100,()=>{
    play('urShimmer');card.classList.add('dissolve');
    const r=card.getBoundingClientRect(),start=performance.now(),dur=1300;
    const shed=()=>{const k=(performance.now()-start)/dur;if(k>1||screen!=='result')return;
      const y=r.top+r.height*k;for(let i=0;i<7;i++)emit(r.left+r.width*Math.random(),y,1,{colors:holo,angle:-Math.PI/2,spread:1.4,speed:[40,160],life:[.7,1.4],size:[1.2,3],gravity:-60,drag:1.6});
      revealTimers.push(setTimeout(shed,30));};
    shed();
  });
  at(6400,()=>{
    play('urLand');if(cue)waitForBatchCue(cue);card.classList.remove('foil','dissolve');
    const [x,y,r]=cardCenter();ripples(x,y,colors,6,big*1.1,2.4,.24);floatDots(x,y,4,80,r.width*1.4);
    for(let k=0;k<3;k++)at(k*240,()=>emit(innerWidth/2,-12,30,{colors:holo,spread:TAU,speed:[30,150],life:[2.6,3.8],size:[2,4.2],gravity:150,drag:1.1,jitter:innerWidth*.55}));
  });
  at(7200,()=>{const end=performance.now()+2600;const drift=()=>{if(performance.now()>end||screen!=='result')return;floatDots(Math.random()*innerWidth,innerHeight*(.3+Math.random()*.6),4,2,40);revealTimers.push(setTimeout(drift,140));};drift();});
  at(UR_EFFECT_END,()=>{dimTo(0);rays.classList.remove('go');if(cue)batchVisualFinished(cue);});
}
function setupTwinkles(){
  card.querySelectorAll('.twinkles i').forEach(star=>{
    const place=()=>{
      star.style.left=(6+Math.random()*88).toFixed(1)+'%';star.style.top=(4+Math.random()*92).toFixed(1)+'%';
      star.style.setProperty('--s',(9+Math.random()*13).toFixed(1)+'px');star.style.setProperty('--d',(1.5+Math.random()*1.9).toFixed(2)+'s');
    };
    place();star.style.setProperty('--delay',(-Math.random()*3).toFixed(2)+'s');
    star.addEventListener('animationiteration',place);
  });
}
/* ---------- interface ---------- */
function formatAge(months){
  if(months<12)return `<strong>${months}</strong>个月`;
  const years=Math.floor(months/12),rest=months%12;
  return `<strong>${years}</strong>岁${rest?rest+'个月':''}`;
}
function formatRemaining(months){
  if(months<12)return `<strong>${months}</strong>个月`;
  return `<strong>${Math.floor(months/12)}</strong>年${months%12?months%12+'个月':''}`;
}
const htmlEscapes={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'};
const safe=value=>String(value).replace(/[&<>"]/g,ch=>htmlEscapes[ch]);
function birthplaceMarkup(p){
  return `<bdi>出生于${safe(p.nation||p.place)}</bdi>`;
}
function birthLabel(p){
  const hist=p.historical;
  if(!hist)return calendar(p.birth);
  return calendar(p.birth)+(hist.birthDetail?hist.birthDetail+'月'+(hist.birthDay?hist.birthDay+'日':''):'');
}
const badge=tier=>tier?`<span class="rarity ${RARITIES[tier].key}">${RARITIES[tier].key}</span>`:'';
function cardGrade({tier,score},key=''){
  const grade=RARITIES[tier].key;
  return `<button type="button" class="rarity card-grade ${grade}" data-score-rank="${key}" aria-label="${grade} ${score}，查看卡片排名">${grade}<strong>${score}</strong></button>`;
}
const serial=p=>`<span class="serial">NO. ${String(p.id).padStart(11,'0')}</span>`;
const views={home:byId('homeView'),result:byId('resultView'),packSummary:byId('packSummaryView'),binder:byId('binderView'),market:byId('marketView'),trophy:byId('trophyView')};
const stage=byId('stage'),pouch=byId('pouch'),card=byId('personCard'),cardStage=byId('cardStage'),dialog=byId('dialog'),packWrap=byId('packWrap');
var mascot=null; // 看板娘白间可玛，仅首测版
let screen='home',viewed=null,resultSource='home',binderReturn=null,opening=false,binderFilter=false,binderTier=null,binderPage=0,returnFocus=null;
function navigationLocked(){
  return opening||batchOpening||chestBusy||swapping||!!grip||dialog.open||!levelDialog.hidden;
}
const BINDER_PAGE=20;
const batchButton=byId('baseBatchButton'),BATCH_UNLOCK_LEVEL=pilotMode?PILOT_BATCH_LEVEL:20,OTHER_BATCH_MIN=10;
function canBatchOpen(){
  const key=save.currentPack,count=shownCount(key);
  return key===BASIC_PACK?save.level.lv>=BATCH_UNLOCK_LEVEL&&count>0:count>=OTHER_BATCH_MIN;
}
function updateBatchButton(){batchButton.hidden=!canBatchOpen();}
const batchStopButton=byId('batchStopButton');
let batchOpening=false,batchPack=null,batchPacksLeft=0,batchShown=0,batchTimer=0,batchCue=null,batchStopAfter=null;
function paintBatchStop(){
  batchStopButton.hidden=!batchOpening;
  batchStopButton.disabled=batchStopAfter!==null;
  domI18n.text(batchStopButton,I18N[LANG].ui.trophy.stop[batchStopButton.disabled?1:0]);
}

const tierFilter=byId('tierFilter'),binderSortSelect=byId('binderSort');
const binderDirectionButton=byId('binderDirection');
const binderOptions = new Map([['recent','获得时间'],['tier','稀有度'],['name','角色名']]);
if (pilotMode) for (const axis of scoreAxes) binderOptions.set(axis,axis);
const sortPrefKey=STORE+'-binder-order';
let binderOrder={sort:'recent',direction:null};
try {
  const pref=JSON.parse(localStorage.getItem(sortPrefKey));
  if (pref && binderOptions.has(pref.sort) && [null,'asc','desc'].includes(pref.direction)) binderOrder=pref;
} catch {}
const binderDirection=()=>binderOrder.direction ?? defaultSortDirection(binderOrder.sort);
const binderSearch=byId('binderSearch'),binderRegion=byId('binderRegion'),binderEra=byId('binderEra');
let showWorks = false, trophyAxisFilter = '';
const filterToggle = byId('binderFilterToggle');
const wideFilters = matchMedia('(min-width: 680px)');
let filtersExpanded = wideFilters.matches;
function updateFilterPanel() {
  byId('binderSelects').hidden = showWorks || (pilotMode && !filtersExpanded);
  filterToggle.hidden = !pilotMode || showWorks;
  if (!pilotMode) return;
  filterToggle.setAttribute('aria-expanded', String(filtersExpanded && !showWorks));
  const count = Number(Boolean(binderRegion.value)) + Number(Boolean(binderEra.value));
  const badge = byId('binderFilterCount');
  badge.hidden = count === 0;
  badge.textContent = String(count);
  filterToggle.setAttribute('aria-label', count ? `筛选，已选 ${count} 项` : '筛选');
}
if (pilotMode) {
  const closeButton = byId('dialogClose');
  closeButton.hidden = false;
  closeButton.addEventListener('click', () => dialog.close());
  document.querySelector('.pilot-tear-hint').hidden = false;
  document.querySelector('meta[name="theme-color"]').content = '#f4efe4';
  filterToggle.addEventListener('click', () => {
    filtersExpanded = !filtersExpanded;
    updateFilterPanel();
  });
  wideFilters.addEventListener('change', event => {
    filtersExpanded = event.matches;
    updateFilterPanel();
  });
}
function paintBinderFilters() {
  binderSearch.setAttribute('aria-label', '搜索角色或作品');
  binderSearch.placeholder = showWorks ? '搜索作品名称' : '搜索角色、形态或作品';
  binderRegion.setAttribute('aria-label', '按作品筛选');
  binderEra.setAttribute('aria-label', pilotMode ? '按媒介筛选' : '按角色组筛选');
  binderRegion.replaceChildren(new Option('全部作品',''), ...gameWorks.map(work => new Option(work.short, work.id)));
  binderEra.replaceChildren(new Option(pilotMode ? '全部媒介' : '全部角色组',''), ...Object.entries(groupNames).map(([id,name]) => new Option(name,id)));
  updateFilterPanel();
}
function paintBinderSort() {
  binderSortSelect.replaceChildren(...Array.from(binderOptions, ([key,label])=>new Option(label,key)));
  binderSortSelect.value=binderOrder.sort;
  binderSortSelect.toggleAttribute('data-sorted',binderOrder.sort!=='recent');
  const asc=binderDirection()==='asc';
  binderDirectionButton.innerHTML=asc?'<span aria-hidden="true">↑</span> 升序':'<span aria-hidden="true">↓</span> 降序';
  binderDirectionButton.title=asc?'当前升序，切换为降序':'当前降序，切换为升序';
  binderDirectionButton.setAttribute('aria-label',binderDirectionButton.title);
}
paintBinderSort();
document.addEventListener('langchange', paintBinderFilters);
document.addEventListener('langchange', paintBinderSort);
domI18n.html(tierFilter,RARITIES.map((rarity,tier)=>`<button type="button" class="rarity ${rarity.key}" data-tier="${tier}" aria-pressed="false">${rarity.key}</button>`).join(''));
function keyTier(key) { return loadPerson(key).tier; }
const savedPending=()=>save.pending?loadPerson(save.pending.cards[0]):null;
let pending=savedPending(),revealQueue=[],revealTotal=1,manualPack=[];
const skipPackButton=byId('skipPackButton'),packSummaryCards=byId('packSummaryCards');
const packSummaryStatus=byId('packSummaryStatus'),packSummaryRetry=byId('packSummaryRetry');
let packSummaryPrints=null;
let progress=0,tearFrame=0;
let warmTimer=0, tearDeadline=0, mediaTurn=0, changingCard=false, displayedPair=null;
let futureSingles=[];
const homePrintNote=byId('homePrintNote'), resultPrintNote=byId('resultPrintNote');

function clearPrintAction(){
  mediaTurn++;
  changingCard=false;
  for(const el of [homePrintNote,resultPrintNote]){
    el.hidden=true; el.textContent='';
  }
  printRetry.hidden=true;
  printRetry.onclick=null;
}
function notePrint(el,text){
  el.textContent=text;
  el.hidden=!text;
}
function scheduleSelectedPrint(){
  clearTimeout(warmTimer);
  if(!pilotMode || screen!=='home' || opening || batchOpening || document.hidden)return;
  const key=save.currentPack;
  warmTimer=setTimeout(()=>{
    if(screen!=='home'||opening||batchOpening||swapping||key!==save.currentPack||!hasPack()||document.hidden||saveStorage.blocked)return;
    createPending();
    setPrintWindow([pending?.card]);
  },140);
}
function pendingCards(record){
  if(!record)return [];
  return [cardsById.get(record.cards[0]),...record.rest.map(item=>cardsById.get(item.key))];
}
function preparePackPrints(record){
  const cards=pendingCards(record),first=cards[0];
  if(!first?.bgmId)return;
  if(cards.length===1||hasPrintPair(first)){setPrintWindow(cards);return;}
  setPrintWindow([first]);
  readyPrintPair(first).then(()=>{
    if(save.pending===record&&opening&&screen==='home')setPrintWindow(cards);
  },()=>{});
}
const dragThreshold=6;
let grip=null,clickBlocked=false;

const mainViewport=document.querySelector('#frame>main'),sharedDock=byId('sharedDock');
const tabIds={home:'homeButton',binder:'binderButton',trophy:'trophyButton',market:'marketButton'};
const tabScroll={home:0,binder:0,trophy:0,market:0};
function updateSharedDock(target){
  const isTab=Object.prototype.hasOwnProperty.call(tabIds,target);
  document.documentElement.classList.toggle('tab-layout',isTab);
  sharedDock.hidden=!isTab;
  for(const [key,id] of Object.entries(tabIds)){
    const button=byId(id),active=key===target;
    button.classList.toggle('selected',active);
    if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  }
}
function show(target){
  const previous=screen;
  if(previous==='home'&&target!=='home'&&opening)recoverPackInput();
  if(target!==previous){
    clearTimeout(warmTimer);
    if(previous==='binder')cancelAlbumPage();
    if(previous==='packSummary'){
      packSummaryPrints?.abort();
      packSummaryPrints=null;
      packSummaryCards.replaceChildren();
    }
    clearPrintAction();
    if(target!=='result')displayedPair=null;
    if(target!=='result'&&!opening)setPrintWindow([]);
  }
  if(target!==previous&&Object.prototype.hasOwnProperty.call(tabIds,previous))tabScroll[previous]=mainViewport.scrollTop;
  if(target!==screen){clearTransientFx();if(screen==='home'){clearTrophyText();swap3d.finish?.();clearMouthFx();if(typeof cancelChestFlights==='function')cancelChestFlights();}if(screen==='result')endCeremony();}
  if(screen==='home'&&target!=='home'){
    views.home.classList.add('home-entered');
    for(const slot of tray.children)slot.classList.remove('tray-new','landed');
    clearTimeout(labelWarmTimer);
  }
  if(target==='home'&&screen!=='home'){pack3d.spin=1;pack3d.flyStart=0;}
  screen=target;document.body.dataset.screen=target;
  for(const key of Object.keys(views))views[key].hidden=key!==target;
  updateSharedDock(target);
  if(target!==previous){window.scrollTo(0,0);mainViewport.scrollTop=tabScroll[target]??0;}
  if(target==='home'){wakePack();scheduleSelectedPrint();}
  kickMini();
  mascot?.mount(target);
  if(target==='home')queueMicrotask(mascotHome);else queueMicrotask(()=>mascotPage(target));
}
function updateSound(){
  const button=byId('soundButton');
  const label=save.sound?'关闭音效':'开启音效';
  domI18n.html(button,icon(save.sound?'sound':'mute'));
  domI18n.attribute(button,'aria-label',label);domI18n.attribute(button,"title",label);
}
let freshTimer=0;
function counters(){
  const count=`已开启 <strong>${number(save.draws)}</strong> 包 · ${number(save.shards)} 星屑`;
  const message=storageIssue==='read'?'存档读取失败，原始数据已保留':storageIssue?'当前浏览器未能保存进度':saveStorage.recovered?'已从备份恢复存档':'';
  const suffix=message?' · '+message:'';
  domI18n.html(byId('homeCount'),count+suffix);
  byId('archiveButton').hidden=save.draws<1&&!saveStorage.blocked;
  {const fresh=!save.draws&&!save.keys.length,body=document.body.classList; // a new player's home fills in two seconds after the first pack opens
    if(fresh)body.add('fresh');else if(body.contains('fresh')&&!freshTimer)freshTimer=setTimeout(()=>body.remove('fresh'),2000);}
}
function updateFavoriteButton(button,active){
  const label=active?'取消收藏':'收藏档案';
  button.setAttribute('aria-pressed',String(active));
  domI18n.attribute(button,'aria-label',label);
  domI18n.attribute(button,"title",label);
}
function favoriteState(){
  const button=byId('favoriteButton');
  updateFavoriteButton(button,!!viewed&&save.favorites.includes(personKey(viewed)));
}
function toggleFavorite(key,button){
  const index=save.favorites.indexOf(key);
  const active=index===-1;
  if(active){
    save.favorites.push(key);sfx('fav');
    if(button){
      button.classList.remove('pop');void button.offsetWidth;button.classList.add('pop');
      const r=button.getBoundingClientRect();
      emit(r.x+r.width/2,r.y+r.height/2,12,{colors:['#ff8fb4','#ffd0e0','#ffffff'],spread:TAU,speed:[40,170],life:[.35,.75],size:[.8,1.8],gravity:120,drag:2.4});
    }
  }else{save.favorites.splice(index,1);sfx('unfav');}
  storeSave();counters();
  if(pilotMode&&active)checkTrophies();
  return active;
}
const exceededPercent=rank=>((TOTAL-rank)*100/TOTAL).toFixed(2);
const radarSlope=Math.sqrt(3)/2;
const RADAR_DIRECTIONS=[[0,-1],[radarSlope,-.5],[radarSlope,.5],[0,1],[-radarSlope,.5],[-radarSlope,-.5]];
const RADAR_LABELS=[[50,5.5],[87,31],[87,69],[50,94.5],[13,69],[13,31]];
const RADAR_ATTRIBUTE_ORDER=[0,1,2,3,5,4];
function radarMarkup(attributes){
  const axesAttributes=RADAR_ATTRIBUTE_ORDER.map(index=>attributes[index]);
  const peak=Math.max(...axesAttributes.map(item=>item.score));
  const full=peak>100?45:58;
  const reach=score=>score<=100?full*Math.max(0,score)/100:full+(58-full)*Math.min(1,(score-100)/80);
  const point=(axis,score)=>{
    const [x,y]=RADAR_DIRECTIONS[axis],radius=reach(score);
    return [(120+x*radius).toFixed(2),(80+y*radius).toFixed(2)];
  };
  const ring=value=>RADAR_DIRECTIONS.map((_,i)=>point(i,value).join(',')).join(' ');
  const grids=[25,50,75,100].map(value=>`<polygon class="radar-grid${value===100?' radar-limit':''}" points="${ring(value)}"/>`).join('');
  const axes=RADAR_DIRECTIONS.map((_,i)=>{
    const [x,y]=point(i,Math.max(100,axesAttributes[i].score));
    return `<line class="radar-axis" x1="120" y1="80" x2="${x}" y2="${y}"/>`;
  }).join('');
  const vertices=axesAttributes.map(({score},i)=>point(i,score));
  const dots=vertices.map(([x,y],i)=>`<circle class="radar-dot ${RARITIES[axesAttributes[i].tier].key}" cx="${x}" cy="${y}" r="${axesAttributes[i].tier?3.4:2.4}"/>`).join('');
  const buttons=axesAttributes.map(({name,score,rank,tier},i)=>{
    const [x,y]=RADAR_LABELS[i];
    const rarity=RARITIES[tier].key,level=tier?`，${rarity}级`:'';
    return `<button type="button" class="radar-label ${rarity}" data-attribute="${RADAR_ATTRIBUTE_ORDER[i]}" style="--label-x:${x}%;--label-y:${y}%" aria-label="${name}，${score} 分${level}，超越了 ${exceededPercent(rank)}% 的人类，查看排名"><span>${name}</span><span class="radar-readout"><b>${score}</b>${badge(tier)}</span></button>`;
  }).join('');
  return `<div class="attributes"><div class="radar" role="group" aria-label="六项属性雷达图"><svg viewBox="0 0 240 160" aria-hidden="true">${grids}${axes}<polygon class="radar-shape" points="${vertices.map(vertex=>vertex.join(',')).join(' ')}"/>${dots}</svg>${buttons}</div></div>`;
}
const nativeCardUnits=CSS.supports('(width:1cqi) and (container-type:inline-size)');
function fitCardText(){
  if(!nativeCardUnits&&card.clientWidth){
    card.style.setProperty('--archive-cqi',`${card.clientWidth/100}px`);
  }
  const content=card.querySelector('.record-content');
  if(!content?.clientHeight)return;
  const last=content.lastElementChild;
  const limit=content.clientHeight-(parseFloat(getComputedStyle(content).paddingBottom)||0);
  const fits=()=>last.offsetTop+last.offsetHeight<=limit+2;
  const setScale=step=>card.style.setProperty('--card-font-scale',Math.max(.66,step/25));
  card.style.removeProperty('--card-font-scale');
  // Measure the content's natural height without the radar row taking up unused space.
  card.classList.add('measuring-text');
  if(fits()){
    card.classList.remove('measuring-text');
    return;
  }
  let low=16,high=25;
  while(high-low>1){
    const step=Math.floor((low+high)/2);
    setScale(step);
    if(fits())low=step;
    else high=step;
  }
  setScale(low);
  card.classList.remove('measuring-text');
}
let revealTimers=[];
const tagMarkup=tag=>{const rarity=RARITIES[tag.tier].key;return `<button class="ability-tag ${rarity}" data-ability="${tag.i}"><b>${rarity}</b><span>${legacy.ABILITIES[tag.i].name}</span></button>`;};
// long-word languages fit two talents to a row
const tagsPerRow=()=>['zh','zh-Hant','ja','ko'].includes(LANG)?3:2;
function allTags(){
  if(!viewed)return;
  openDialog('天赋',`<div class="tag-row all-tags${tagsPerRow()===2?' two':''}">${viewed.tags.map(tagMarkup).join('')}</div>`);
}
const UR_MOTES=Array.from({length:16},(_,i)=>{const r=randomFor(77+i,0x51);return `<i class="${r()<.35?'star':''}" style="--x:${(4+r()*92).toFixed(1)}%;--d:${(5+r()*5).toFixed(2)}s;--t:${(-r()*10).toFixed(2)}s;--s:${(.6+r()*.9).toFixed(2)};--h:${Math.floor(r()*360)}deg;--w:${((r()-.5)*24).toFixed(1)}px"></i>`;}).join('');
// famous people keep their own name outside Chinese
function nameOf(p){
  if((LANG==='zh'||LANG==='zh-Hant')&&p.profile==='japan'&&!p.historical&&p.name!==save.nameOverrides?.[personKey(p)]){
    const [given,family]=p.name.split('·');
    if(family)return family+given;
  }
  if(LANG==='ja'&&p.historical&&/^(CN|JP|KR|KP|TW|HK|MO)$/.test(p.historical.country))return toHant(p.name);
  return !LANG.startsWith('zh')&&p.historical?legacy?.historicalById.get(p.id)?.[16]??p.name:p.name;
}
function characterImage(entry) {
  if(entry.bgmId)return pilotThumbnail(entry);
  return `<img src="${portraitUrl(entry.id)}" alt="${safe(entry.name)}" decoding="async">`;
}
const printRetry=byId('printRetry');
function batchFrontReady(cue){
  if(!cue||cue!==batchCue||cue.visibleSince!=null||views.result.hasAttribute('data-awaiting-card'))return;
  const state=card.querySelector('.pc-front')?.dataset.printState;
  if(viewed?.card?.bgmId&&state!=='full')return;
  cue.visibleSince=performance.now();
  if(cue.quick){
    card.classList.add('batch-flip');
    batchRarityParticles(viewed.tier);
    sfx('batchReveal',viewed.tier,cue);
    waitForBatchCue(cue);
  }
  scheduleBatchAdvance(cue);
}
// The reveal clock starts only once the prepared print is on screen.
function presentResultCard(cue=null){
  const front=card.querySelector('.pc-front img');
  const current=()=>screen==='result'&&(!front||card.contains(front));
  const showControls=()=>{
    if(!current())return;
    views.result.removeAttribute('data-awaiting-card');
    if(window.__acgnPerf&&resultSource==='home'&&revealQueue.length===revealTotal-1){
      requestAnimationFrame(()=>{
        if(!current()||document.hidden||card.classList.contains('hold'))return;
        const images=[...card.querySelectorAll('.original-face')];
        window.__acgnPerf?.(images.length===2&&images.every(img=>img.complete&&img.naturalWidth===1000&&img.naturalHeight===1400)?'first':'pack-error');
      });
    }
    if(resultSource==='home'&&!revealQueue.length&&!skipPackButton.hidden)paintPackSkip(false);
    if(front&&!batchOpening&&!dialog.open)card.focus({preventScroll:true});
    batchFrontReady(cue);
  };
  const present=()=>{
    if(!current())return;
    cardStage.classList.remove('stack-pending');
    card.classList.remove('hold');
    if(card.classList.contains('pc-next-print')&&!motion.matches)turnUpStackPrint(card,showControls);
    else{card.classList.remove('pc-next-print');showControls();}
  };
  if(front?.parentElement.hasAttribute('data-print-state'))present();
  else if(front?.dataset.packedPrint){
    decodePrint(front).then(present,present);
  }else if(front&&!front.complete){
    front.addEventListener('load',present,{once:true});
    front.addEventListener('error',present,{once:true});
  }else present();
}
function renderPerson(p,source,animate=false,cue=null,pair=null){
  if(p.card?.bgmId&&!pair){
    const ticket=++mediaTurn,from=screen;
    setPrintWindow([p.card]);
    const origin=from==='binder'?byId('binderPrintNote'):resultPrintNote;
    notePrint(origin,'正在准备卡片…');
    readyPrintPair(p.card).then(images=>{
      if(ticket!==mediaTurn||screen!==from)return;
      notePrint(origin,'');renderPerson(p,source,animate,cue,images);
    },()=>{
      if(ticket===mediaTurn&&screen===from)notePrint(origin,'卡图暂未载入，可再点一次重试');
    });
    return;
  }
  displayedPair=pair;
  viewed=p;resultSource=source;
  {const owner=save.pastLives?.[personKey(p)],line=byId('pastLine');line.hidden=!owner;domI18n.text(line,owner?owner+'的前世是：':'');}
  endCeremony();
  const batch=source==='batch',quick=batch&&p.tier<3;
  const reveal=animate&&!quick&&!motion.matches&&!p.gainedShards;
  const entry = p.card, character = cardsById.get(entry.characterId);
  const openingPrint=Boolean(pair)&&(source==='home'||batch);
  if(cue)cue.quick=Boolean(quick&&openingPrint);
  printRetry.hidden=true;printRetry.onclick=null;
  const grade=RARITIES[p.tier].key;
  cardStage.className='card-stage '+grade+(reveal?'':' lit')+(quick?' batch-rarity':'');
  card.className=`card rarity-frame ${grade}${reveal||entry.bgmId?' hold':''}${quick&&!openingPrint?' batch-flip':''}`;
  const stack=source==='home'&&revealTotal>1;
  const turnFromStack=stack&&animate&&entry.bgmId&&!motion.matches&&revealQueue.length<revealTotal-1;
  card.classList.toggle('pc-next-print',Boolean(turnFromStack));
  renderCardStack(stack?revealTotal:0,reveal||turnFromStack);
  views.result.toggleAttribute('data-awaiting-card',Boolean(entry.bgmId));
  if(entry.bgmId&&source==='binder')cardStage.dataset.binderTier=grade;
  else delete cardStage.dataset.binderTier;
  byId('pilotSource').hidden=!(entry.bgmId&&source==='binder');
  byId('pilotCardNote').hidden=!entry.bgmId || batchOpening;
  if(entry.bgmId){
    card.innerHTML=pilotFaces(entry,Boolean(pair));
    if(pair)mountPrintPair(card,pair);
    decoratePilotCard(card,entry);
    byId('pilotDuplicate').textContent=p.gainedShards?'重复卡 · +'+p.gainedShards+' 星屑':'';
  }else{
    for(const attr of ['role','tabindex','aria-label','aria-pressed','data-side','data-name','data-tier'])card.removeAttribute(attr);
    domI18n.html(card,`<div class="card-body">${[1,2,3].map(z=>`<i class="edge" style="--z:-${z}px"></i>`).join('')}${reveal&&p.tier?'<div class="card-back" aria-hidden="true"></div>':''}<div class="card-inner">${reveal&&p.tier===4?'<div class="foil-skin" aria-hidden="true"><i></i></div>':''}${p.tier===3?`<div class="twinkles" aria-hidden="true">${'<i></i>'.repeat(11)}</div>`:''}${p.tier===4?`<div class="ur-motes" aria-hidden="true">${UR_MOTES}</div>`:''}<div class="portrait nep-hero" data-group="${entry.group}">${characterImage(entry)}</div>
    <div class="record"><div class="record-content">
      <div class="name-row"><span class="rarity name-grade ${grade}">${grade}</span><h2 id="personName" tabindex="-1">${safe(p.name)}</h2></div>
      <p class="nep-english" lang="en">${safe(entry.english)}</p>
      <p class="nep-group">${safe(groupNames[entry.group])}${entry.formId === 'base' ? '' : ' · ' + safe(character.name)}</p>
      ${entry.formId === 'base' ? `<p class="nep-bio">${safe(entry.description)}</p>` : ''}
      <div class="nep-tags">${relatedWorks(entry).map(work => `<span>${safe(work.short)}</span>`).join('')}</div>
      ${p.gainedShards ? `<p class="nep-duplicate">重复卡 · +${p.gainedShards} 星屑</p>` : ''}
    </div></div></div></div>`);
  }
  if(reveal&&p.tier)prepareCardBackArt();
  domI18n.text(byId('resultBackLabel'),source==='binder'?'返回图鉴':source==='gift'?'返回':'返回开包');
  updateAgain(source);
  ctaRow.hidden=source==='binder'||source==='gift'||batchOpening;
  paintBatchStop();
  card.inert=batchOpening;
  byId('favoriteButton').disabled=batchOpening;
  byId('shareButton').hidden=!(pilotMode && entry.bgmId && !batch && save.keys.includes(entry.id) && !isGifted(entry.id));
  favoriteState();counters();show('result');
  fitCardText();
  if(!reveal&&(entry.bgmId||cue))presentResultCard(cue);
  if(!entry.bgmId&&!batchOpening)byId('personName').focus({preventScroll:true});
  setupTwinkles();
  ctaRow.classList.toggle('waiting',reveal);
  if(reveal)ceremony(p,cue);
  else if(batch&&cue){
    if(!cue.quick){
      if(quick)batchRarityParticles(p.tier);
      sfx('reveal',p.tier,cue);
      waitForBatchCue(cue);
    }
    batchVisualFinished(cue);
  }else if(quick)batchRarityParticles(p.tier);
  else if(source==='home'&&!revealQueue.length)checkTrophies();
}
function batchRarityParticles(tier){
  if(!tier||motion.matches)return;
  const [,y,rect]=cardCenter();
  // Small, short-lived sparks flank the card while the text stays readable.
  for(const [x,direction] of [[rect.left,Math.PI],[rect.right,0]]){
    emit(x,y,tier===2?14:6,{colors:DOT_COLORS[tier],angle:direction,spread:1.8,
      speed:[25,105],life:[.21,.34],size:[1.4,3.2],gravity:-28,drag:2.2,jitter:rect.width*.5});
  }
}
if(typeof ResizeObserver==='function')new ResizeObserver(fitCardText).observe(card);
else addEventListener('resize',fitCardText);
document.fonts?.addEventListener('loadingdone',fitCardText);
// Lenticular frame follows the card's turn (--mx runs from 130% at rest to below 0% fully turned).
let lentBox=null;
function startLenticular(box){
  const first=!lentBox;lentBox=box;
  if(!first)return;
  const step=()=>{
    if(!lentBox?.isConnected||screen!=='result'){lentBox=null;return;}
    const body=lentBox.closest('.card-body');
    const mx=parseFloat(getComputedStyle(body).getPropertyValue('--mx'));
    const t=Number.isFinite(mx)?clamp((105-mx)/85,0,1):0;
    const next=t.toFixed(3);
    if(lentBox.style.getPropertyValue('--lt')!==next)lentBox.style.setProperty('--lt',next);
    if(t>=1){lentBox=null;return;}
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function tiltCard(event){
  const bounds=card.getBoundingClientRect();
  const x=clamp((event.clientX-bounds.x)/bounds.width,0,1),y=clamp((event.clientY-bounds.y)/bounds.height,0,1);
  clearTimeout(restTimer);card.classList.remove('rest');card.classList.add('tilting');
  card.style.setProperty('--ry',((x-.5)*13).toFixed(2)+'deg');
  card.style.setProperty('--rx',((.5-y)*8).toFixed(2)+'deg');
  card.style.setProperty('--mx',(120-x*150).toFixed(1)+'%');
}
let restTimer=0;
function resetTilt(){
  if(!card.classList.contains('tilting'))return;
  card.classList.remove('tilting');card.classList.add('rest');
  for(const name of ['--rx','--ry','--mx'])card.style.removeProperty(name);
  clearTimeout(restTimer);restTimer=setTimeout(()=>card.classList.remove('rest'),460);
}
card.addEventListener('pointermove',event=>{if(!mobileRender&&!motion.matches&&screen==='result'&&!event.buttons&&!card.hasAttribute('data-foil-motion')&&!cardStage.classList.contains('advancing'))tiltCard(event);});
for(const type of ['pointerleave','pointerup','pointercancel'])card.addEventListener(type,resetTilt);

const PACK_GLOW=[[.72,.78,.9],[.25,.5,1],[.6,.35,1],[1,.62,.15],[1,.55,.8]];
function setTear(value){
  progress=clamp(value,0,1);
  const p=progress;
  packWrap.classList.toggle('torn',p>0);
  packWrap.style.setProperty('--tear',(p*100).toFixed(3)+'%');
  const tier=glowTier();
  const glow=Math.min(tier>=2?1:.72,p*3.2);
  packWrap.dataset.tier=String(tier);
  packWrap.style.setProperty('--shine',glow.toFixed(3));
  pack3d.glow=PACK_GLOW[tier];
  wakePack();
}
function tearPoint(){
  const rect=pouch.getBoundingClientRect();
  return [rect.x+rect.width*progress,rect.y+rect.height*.125];
}
// Country and era packs: anyone born there (or then), at the pack's odds.
// Exact duplicates are skipped, but the same person at a different age can still appear.
// a new player who still has no R after the second pack quietly gets +20% R per pack, until the first R or better;
// the same for SR, +2% per pack, until the first SR or better
function pityWeights(w,state=save){
  if(!w[0])return w;
  const total=w.reduce((a,b)=>a+b,0),out=w.slice();
  for(const [p,tier] of [[state.pity,1],[state.pitySR,2]]){
    if(!p||p.off||!p.boost||!w[tier])continue;
    const move=Math.min(out[0],total*p.boost);out[0]-=move;out[tier]+=move;
  }
  return out;
}
// Store misses as an integer. -1 permanently closes the first-UR bonus.
function urPityWeights(weights,level,state=save){
  if(!urPityUnlocked(level,pilotMode)||state.urPity<=0)return weights;
  const total=weights.reduce((sum,w)=>sum+w,0),ur=weights[4],other=total-ur;
  if(other<=0)return weights;
  const move=Math.min(other,total*state.urPity/500),scale=(other-move)/other;
  return weights.map((weight,tier)=>tier===4?ur+move:weight*scale);
}
function packPityProgress(level=save.level){
  const {lv,charge,lifetimeExp}=level;
  return {lv,charge,lifetimeExp};
}
function advancePackPity(progress,tier,state=save){
  if(tier===4)state.urPity=-1;
  else if(urPityUnlocked(progress,pilotMode)&&state.urPity>=0)state.urPity=Math.min(500,state.urPity+1);
  creditExperience(progress,LEVEL_CHARGE[tier],tier,pilotMode);
}
function pityAfterPack(people,state=save){
  const best=Math.max(...people.map(who=>who.tier));
  for(const [field,tier,step,cap] of [['pity',1,.2,.8],['pitySR',2,.02,.5]]){
    const p=state[field];if(!p||p.off)continue;
    if(best>=tier){state[field]={off:true,boost:0};continue;}
    if(state.draws>=2)p.boost=Math.min(cap,(p.boost??0)+step);
  }
}
function packOdds(key, level = save.level, slot=0, state=save) {
  const base = eligibleWeights(key,undefined,slot);
  let weights = pityWeights(base,state);
  if (base[4] > 0) weights = urPityWeights(weights, level,state);
  const allowed = eligibleWeights(key, weights, slot);
  return allowed.some(weight => weight > 0) ? allowed : base;
}
function drawFromPack(key, level=save.level, slot=0, state=save) {
  const owned=slot===0&&packKind(key).id==='acgnComplete'?new Set(state.keys):undefined;
  return { person:cardPerson(drawCharacter(key,packOdds(key,level,slot,state),Math.random,slot,owned)), queue:[] };
}
function collectCard(person, queue, preview = false) {
  const key = personKey(person);
  if (!save.keys.includes(key)) {
    save.keys.push(key);
  } else if (!preview) {
    person.gainedShards = duplicateShards[person.tier];
    save.shards += person.gainedShards;
    save.dupes += 1;
    if (isGifted(key)) save.gifted=save.gifted.filter(gift => gift!==key);
  }
}
// Every card of a multi-card pack is decided before tearing, so the tear can glow with the pack's best card.
function drawPackRest(first,queue,packKey){
  const total=packCards(packKey);if(total<=1)return [];
  const keep={keys:save.keys,wishHistory:save.wishHistory.slice(),cardWishes:{...save.cardWishes},drama:JSON.parse(JSON.stringify(save.drama)),urPity:save.urPity};
  const rest=[],progress=packPityProgress();
  save.keys=keep.keys.slice();
  try{
    collectCard(first,queue,true);
    advancePackPity(progress,first.tier);
    for(let n=1;n<total;n++){
      const next=drawFromPack(packKey,progress,n);
      const who=next.person;
      collectCard(who,next.queue,true);
      advancePackPity(progress,who.tier);
      rest.push({key:personKey(who),wishId:who.wishId,queue:next.queue,tier:who.tier});
    }
  }finally{Object.assign(save,keep);}
  return rest;
}
const pendingTier=()=>Math.max(pending?.tier??0,...(save.pending?.rest??[]).map(card=>card.tier??0));
// Every light shown while a pack opens follows its best card.
const glowTier=pendingTier;
function parkPending(){ // set the pre-drawn pack aside, untouched, until the player comes back to it
  if(!pending||!save.pending)return;
  (save.parked??={})[save.pending.pack??BASIC_PACK]=save.pending;pending=null;save.pending=null;
}
function createPending(){
  if(pending&&(save.pending?.pack??BASIC_PACK)!==save.currentPack)parkPending();
  if(!pending){
    const parked=save.parked?.[save.currentPack];
    if(parked){
      delete save.parked[save.currentPack];
      save.pending=parked;pending=savedPending();
    }else if(batchOpening&&futureSingles.length&&batchPack===save.currentPack){
      save.pending=futureSingles.shift();
      pending=savedPending();
    }else{
      const next=drawFromPack(save.currentPack);
      pending=next.person;
      save.pending={cards:[personKey(pending)],queue:next.queue,wishId:pending.wishId,pack:save.currentPack};
      save.pending.rest=drawPackRest(pending,next.queue,save.currentPack);
    }
    storeSave();counters();
  }
}

// Only an active batch may reserve more than its selected pack. Project rarity boosts,
// ownership and level on a copy, then use those exact rolls when each pack is opened.
function upcomingBatchCards(){
  if(!batchOpening||batchStopAfter!==null||batchPacksLeft<1||batchPack!==save.currentPack||!hasPack())return [];
  createPending();
  const next=pendingCards(save.pending);
  if(next.length!==1)return next.slice(0,3);
  const count=Math.min(3,batchPacksLeft,save.packs[batchPack]);
  const state={...save,keys:save.keys.slice(),pity:{...save.pity},pitySR:{...save.pitySR},
    level:{...save.level,tints:[...(save.level.tints||[])]}};
  let current=pending;
  for(let i=0;i<count-1;i++){
    const tier=current.tier;
    if(!state.keys.includes(current.id))state.keys.push(current.id);
    advancePackPity(packPityProgress(state.level),tier,state);
    state.draws++;pityAfterPack([current],state);gainExp(tier,state);
    if(!futureSingles[i]){
      const {person,queue}=drawFromPack(batchPack,state.level,0,state);
      futureSingles[i]={pack:batchPack,cards:[personKey(person)],queue,wishId:person.wishId,rest:[]};
    }
    current=loadPerson(futureSingles[i].cards[0]);
    next.push(current.card);
  }
  return next;
}
function warmRemaining(){
  if(!pilotMode)return;
  setPrintWindow([...revealQueue.map(who=>who.card),...upcomingBatchCards()]);
}
function cancelTearFrame(){
  if(tearFrame)cancelAnimationFrame(tearFrame);
  tearFrame=0;
}
function springBack(){
  cancelTearFrame();
  if(progress===0||motion.matches){setTear(0);return;}
  const start=performance.now();
  const distance=progress;
  const frequency=16;
  function tick(now){
    const time=Math.max(0,(now-start)/1000);
    const left=distance*(1+frequency*time)*Math.exp(-frequency*time);
    if(left<.0015||time>.56){
      tearFrame=0;
      setTear(0);
      return;
    }
    setTear(left);
    tearFrame=requestAnimationFrame(tick);
  }
  tearFrame=requestAnimationFrame(tick);
}
function dismissGuide(){
  if(save.guideSeen)return;
  save.guideSeen=true;
  packWrap.classList.add('has-interacted');
  storeSave();
}
function beginGrip(event){
  if(opening||swapping||dialog.open||screen!=='home'||grip||event.button!==0||!event.isPrimary)return;
  if(!hasPack())return; // nothing left to open
  if(chestBusy&&shownCount(save.currentPack)<1)cancelChestFlights();
  clickBlocked=false;
  if(zoomedTouch(event))return; // Native pan or the button's usual click.
  cancelTearFrame();
  dismissGuide();
  const control=event.currentTarget;
  const width=control.getBoundingClientRect().width;
  grip={id:event.pointerId,x:event.clientX,y:event.clientY,start:progress,control,active:false,
    travel:clamp(width*.72,92,170)};
  control.setPointerCapture(event.pointerId);
  control.classList.add('dragging');
  packWrap.classList.add('gripped');
  wakePack();
  audio();
}
function clearGrip(){
  const {control,id}=grip;
  grip=null;
  tearStop();
  control.classList.remove('dragging');
  packWrap.classList.remove('gripped');
  if(control.hasPointerCapture(id))control.releasePointerCapture(id);
}
function gripProgress(clientX){
  const distance=grip.start*grip.travel+clientX-grip.x;
  return distance>=grip.travel-3?1:clamp(distance/grip.travel,0,1);
}
function moveGrip(event){
  if(grip?.id!==event.pointerId||opening)return;
  const dx=event.clientX-grip.x,dy=event.clientY-grip.y;
  if(Math.hypot(dx,dy)>=dragThreshold)clickBlocked=true;
  if(!grip.active){
    if(Math.abs(dx)<dragThreshold||Math.abs(dx)<Math.abs(dy)*.58)return;
    if(dx<0&&grip.start===0)return;
    grip.active=true;
    createPending();
    tearStart();
  }
  const value=gripProgress(event.clientX);
  const delta=value-progress;
  tearDrive(Math.abs(delta),value);
  if(delta>.004){
    const [x,y]=tearPoint();
    emit(x,y,delta>.03?3:1,{colors:TIER_COLORS[glowTier()],angle:-Math.PI/2.4,spread:1.9,speed:[40,220],life:[.3,.7],size:[.7,1.9],gravity:380,drag:2.2});
  }
  if(value>=1){
    cancelTearFrame();
    setTear(1);
    clearGrip();
    finishPack();
    return;
  }
  cancelTearFrame();
  tearFrame=requestAnimationFrame(()=>{
    tearFrame=0;
    setTear(value);
  });
}
function endGrip(event){
  if(grip?.id!==event.pointerId)return;
  const released=event.type==='pointerup';
  const tap=released&&!grip.active&&Math.hypot(event.clientX-grip.x,event.clientY-grip.y)<10;
  if(!tap)clickBlocked=true;
  if(released&&grip.active)setTear(gripProgress(event.clientX));
  clearGrip();
  if(progress>=1){cancelTearFrame();finishPack();}
  else if(tap){clickBlocked=false;autoTear(event);}
  else springBack();
}
function autoTear(event){
  if(opening||swapping||grip||dialog.open||screen!=='home'||(event.detail>0&&clickBlocked))return;
  if(!hasPack())return;
  window.__acgnPerf?.('open');
  dismissGuide();
  cancelTearFrame();
  createPending();
  animateTear();
}
function animateTear(){
  clearTimeout(warmTimer);
  notePrint(homePrintNote,'');
  if(pending?.card?.bgmId)preparePackPrints(save.pending);
  sfx('tear');
  opening=true;mascot?.close();
  pouch.setAttribute('aria-busy','true');
  const from=progress;
  const started=performance.now();
  const duration=(motion.matches?240:760)*(1-from);
  // Leave a paint frame and layout time inside the pilot's 1.23 second budget.
  tearDeadline=started+duration+(pending?.card?.bgmId?(motion.matches?40:415):(motion.matches?45:470));
  let sparkAt=0;
  function animate(now){
    try{
    const linear=duration>0?clamp((now-started)/duration,0,1):1;
    const step=linear<.5?2*linear*linear:1-Math.pow(-2*linear+2,2)/2;
    setTear(from+(1-from)*step);
    if(now-sparkAt>28){
      sparkAt=now;
      const [x,y]=tearPoint();
      emit(x,y,2,{colors:TIER_COLORS[glowTier()],angle:-Math.PI/2.4,spread:1.9,speed:[50,240],life:[.3,.7],size:[.7,1.9],gravity:380,drag:2.2});
    }
    if(linear<1){
      tearFrame=requestAnimationFrame(animate);
      return;
    }
    tearFrame=0;
    opening=false;
    finishPack();
    }catch(e){console.warn('Pack animation interrupted',e);recoverPackInput();}
  }
  tearFrame=requestAnimationFrame(animate);
}
pouch.addEventListener('click',autoTear);
pouch.addEventListener('pointerdown',beginGrip);
pouch.addEventListener('pointermove',moveGrip);
pouch.addEventListener('pointerup',endGrip);
pouch.addEventListener('pointercancel',endGrip);
pouch.addEventListener('lostpointercapture',endGrip);
function prepareNext(){
  if(opening||batchOpening)return;
  const fromBatch=screen==='result'&&resultSource==='batch';
  if(fromBatch)clearBatchPlayback();
  endCeremony();
  revealQueue=[];
  const packed=fromBatch?null:mascotPack;mascotPack=null;
  manualPack=[];
  renderCardStack(0);
  show('home');
  if(packed)mascotComment(packed);
  if(fromBatch){
    // Batch experience is earned per card and displayed together on returning home.
    const before=levelShown.lv;
    shownFromSave();renderLevel();
    if(levelShown.lv>before){levelFrom??=before;levelUpFx();}
    nextBanner();
  }
  syncCurrentPack();checkTrophies();if(trophyReady){dockToQueue();updateMarketDot();}setTimeout(playCharge,350);
  cancelTearFrame();
  setTear(0);
  if(!mobileRender)pouch.focus({preventScroll:true});
}
function recoverPackInput(){
  window.__acgnPerf?.('pack-error');
  tearDeadline=0;stopBatch();
  cancelTearFrame();opening=false;clickBlocked=false;
  if(grip){try{clearGrip();}catch{grip=null;}}
  stage.classList.remove('opening');pack3d.flyStart=0;pouch.removeAttribute('aria-busy');
  try{setTear(0);}catch(e){console.warn('Pack visual recovery interrupted',e);}
}
function collectPendingPack(batch=false){
  let person=pending;
  revealQueue=[];
  const packKey=save.pending?.pack??save.currentPack,total=packCards(packKey);
  const pityProgress=packPityProgress(),rest=save.pending?.rest,ownedBefore=save.keys.length;
  const collect=(who,queue)=>{
    collectCard(who,queue);
    advancePackPity(pityProgress,who.tier);
  };
  save.draws++;trophyDay();
  if(pilotMode)save.recentPacks=recentOwned(save.packs,save.recentPacks,packKey);
  if(pilotMode)save.completionReward.played=exchangeDay(Date.now());
  collect(person,save.pending?.queue??save.drama.queue);
  if(rest)for(const card of rest){const who=loadPerson(card.key);collect(who,card.queue);revealQueue.push(who);}
  else for(let n=1;n<total;n++){const next=drawFromPack(packKey,pityProgress,n);const who=next.person;collect(who,next.queue);revealQueue.push(who);}
  revealTotal=total;
  if(save.packs[packKey]){save.packs[packKey]--;if(!save.packs[packKey]){delete save.packs[packKey];save.currentPack=ownedPacks()[0]??BASIC_PACK;}}
  save.pending=null;
  const people=[person,...revealQueue],tiers=people.map(p=>p.tier);
  manualPack=pilotMode&&!batch&&people.length>1?people:[];
  if(!batch)mascotPack=people;
  trophyOnPack(packKey,people,save.keys.length-ownedBefore);pityAfterPack(people);
  if(batch){
    batchPacksLeft--;
    for(const tier of tiers)gainExp(tier);
  }else addCharge(tiers);
  storeSave();counters();
  return person;
}
async function finishPack(){
  if(opening||progress<1||!pending||!hasPack())return;
  opening=true;mascot?.close();
  pouch.setAttribute('aria-busy','true');
  const ticket=++mediaTurn;
  const deadline=tearDeadline || performance.now()+(motion.matches?45:470);
  tearDeadline=0;
  const first=pending,record=save.pending;
  let collected=false;
  const slow=setTimeout(()=>{if(ticket===mediaTurn&&opening)notePrint(homePrintNote,'正在准备卡包…');},Math.max(0,deadline-performance.now()));
  try{
    let pair=null;
    if(first.card?.bgmId){
      preparePackPrints(record);
      if(!hasPrintPair(first.card))setTear(0);
      pair=await readyPrintPair(first.card);
    }
    if(ticket!==mediaTurn||screen!=='home'||save.pending!==record)return;
    const rect=pouch.getBoundingClientRect(),best=glowTier();
    const remaining=Math.max(0,deadline-performance.now());
    if(remaining>32){
      stage.classList.add('opening');pack3d.flyStart=performance.now();wakePack();
    }
    try{burstFx(rect,best);sfx('burst',best);}catch(e){console.warn('Pack burst interrupted',e);}
    const person=collectPendingPack(batchOpening);
    collected=true;
    pending=null;
    warmRemaining();
    if(remaining>0)await new Promise(resolve=>setTimeout(resolve,Math.max(0,deadline-performance.now())));
    if(ticket!==mediaTurn||screen!=='home')return;
    opening=false;stage.classList.remove('opening');pack3d.flyStart=0;
    pouch.removeAttribute('aria-busy');setTear(0);notePrint(homePrintNote,'');
    if(batchOpening)showBatchCard(person,pair);else renderPerson(person,'home',true,null,pair);
  }catch(error){
    if(ticket===mediaTurn){
      recoverPackInput();
      notePrint(homePrintNote,collected?'本包已收入图鉴':'卡图暂未载入，点卡包重试');
    }
  }finally{clearTimeout(slow);}
}
function clearBatchPlayback(){
  const cue=batchCue;
  batchCue=null;
  clearTimeout(batchTimer);batchTimer=0;
  if(!cue)return;
  cue.unlisten?.();
  for(const source of cue.sources){try{source.stop();}catch{}}
}
function stopBatch(){
  clearPrintAction();futureSingles=[];
  clearBatchPlayback();
  batchOpening=false;
  batchPack=null;
  batchPacksLeft=0;
  batchStopAfter=null;
  paintBatchStop();
  batchButton.disabled=false;
  card.inert=false;
  byId('favoriteButton').disabled=false;
  if(screen==='result'&&resultSource==='batch'){
    ctaRow.hidden=false;
    ctaRow.classList.remove('waiting');
  }
}
function scheduleBatchAdvance(cue){
  if(batchCue!==cue||!batchOpening||document.hidden||cue.waiting||!cue.visualFinished||cue.visibleSince==null)return;
  // Even on a cold image load, give the player time to see the revealed card.
  clearTimeout(batchTimer);
  const dwell=cue.quick?1100:520;
  batchTimer=setTimeout(advanceBatch,Math.max(0,dwell-(performance.now()-cue.visibleSince)));
}
function batchVisualFinished(cue){
  if(batchCue!==cue||!batchOpening)return;
  cue.visualFinished=true;
  scheduleBatchAdvance(cue);
}
function waitForBatchCue(cue){
  if(batchCue!==cue||!batchOpening||!cue.finished||cue.context.state!=='running')return;
  const {context}=cue;
  cue.waiting=true;
  let watchdog;
  const stopWatching=()=>{
    clearTimeout(watchdog);
    context.removeEventListener('statechange',onState);
    cue.unlisten=null;
  };
  const onState=()=>{
    if(document.hidden||context.state==='running')return;
    stopWatching();
    cue.waiting=false;
    scheduleBatchAdvance(cue);
  };
  cue.unlisten=stopWatching;
  context.addEventListener('statechange',onState);
  const finish=()=>{
    if(batchCue!==cue||!cue.waiting)return;
    stopWatching();cue.waiting=false;
    scheduleBatchAdvance(cue);
  };
  // A mobile audio interruption can swallow "ended" even after the scheduled last note.
  watchdog=setTimeout(finish,Math.max(0,(cue.end-context.currentTime)*1000)+200);
  cue.finished.then(finish);
}
function presentBatchCard(person,pair){
  clearBatchPlayback();
  batchCue={sources:[],end:0,finished:null,visualFinished:false,waiting:false};
  renderPerson(person,'batch',true,batchCue,pair);
}
function showBatchCard(person,pair){
  batchShown++;
  checkTrophies();
  batchOpening=batchStopAfter!==null||revealQueue.length>0||batchPacksLeft>0&&shownCount(batchPack)>0;
  if(!batchOpening){batchPack=null;batchButton.disabled=false;}
  presentBatchCard(person,pair);
  warmRemaining();
}
async function advanceBatch(){
  batchTimer=0;
  if(!batchOpening||changingCard||screen!=='result'||document.hidden)return;
  if(batchStopAfter!==null&&batchShown>=batchStopAfter){
    stopBatch();
    prepareNext();
    return;
  }
  const inPack=revealQueue.length>0;
  if(!inPack&&(batchPacksLeft===0||save.currentPack!==batchPack||!hasPack())){stopBatch();prepareNext();return;}
  if(!inPack){
    createPending();
    if(!pending||save.pending?.pack!==batchPack){stopBatch();return;}
    if(pending.card?.bgmId)setPrintWindow([...pendingCards(save.pending),...futureSingles.flatMap(pendingCards)]);
  }
  const next=inPack?revealQueue[0]:pending;
  if(batchStopAfter!==null&&next.card?.bgmId&&!hasPrintPair(next.card)){
    stopBatch();setPrintWindow(revealQueue.map(who=>who.card));return;
  }
  const ticket=++mediaTurn;
  changingCard=true;printRetry.hidden=true;notePrint(resultPrintNote,'');
  const stillCurrent=()=>ticket===mediaTurn&&batchOpening&&screen==='result'&&!document.hidden;
  const slow=setTimeout(()=>{if(stillCurrent())notePrint(resultPrintNote,'正在准备下一张…');},450);
  let pair;
  try{
    pair=await readyPrintPair(next.card);
  }catch(error){
    if(stillCurrent()){
      changingCard=false;notePrint(resultPrintNote,'下一张卡图暂未载入');
      printRetry.hidden=false;printRetry.onclick=advanceBatch;
    }
    return;
  }finally{clearTimeout(slow);}
  if(!stillCurrent())return;
  changingCard=false;notePrint(resultPrintNote,'');
  const person=inPack?revealQueue.shift():collectPendingPack(true);
  if(!inPack)pending=null;
  showBatchCard(person,pair);
}
batchStopButton.addEventListener('click',()=>{
  if(!batchOpening||screen!=='result'||batchStopAfter!==null)return;
  if(changingCard||!printRetry.hidden){
    stopBatch();setPrintWindow(revealQueue.map(who=>who.card));return;
  }
  // During a rare-card intro the card has not appeared yet.
  batchStopAfter=batchShown+(card.classList.contains('hold')?0:1);
  paintBatchStop();
});
function startBatch(){
  if(batchOpening||opening||swapping||grip||chestBusy||dialog.open||
      !levelDialog.hidden||screen!=='home'||!canBatchOpen())return;
  batchPack=save.currentPack;
  batchPacksLeft=batchPack===BASIC_PACK?shownCount(batchPack):OTHER_BATCH_MIN;
  batchShown=0;
  batchOpening=true;
  batchButton.disabled=true;
  try{dismissGuide();cancelTearFrame();createPending();animateTear();}
  catch(e){console.warn('Batch opening interrupted',e);recoverPackInput();}
}
batchButton.addEventListener('click',startBatch);
function suspendPrints(){
  clearTimeout(warmTimer);
  setPrintWindow([]);
  cancelAlbumPage();
  packSummaryPrints?.abort();
}
// Navigation may already forbid new fetches before WebKit sends pagehide.
window.addEventListener('beforeunload',suspendPrints);
window.addEventListener('pagehide',suspendPrints);
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  if(screen==='home')scheduleSelectedPrint();
  else if(screen==='binder')renderBinder();
  else if(screen==='packSummary')void loadPackSummaryPrints();
  else if(screen==='result')warmRemaining();
});
document.addEventListener('visibilitychange',()=>{
  if(screen==='home'&&document.hidden&&!opening)suspendPrints();
  if(screen==='home'&&!document.hidden)scheduleSelectedPrint();
  if(!batchOpening||screen!=='result'||resultSource!=='batch'||!viewed)return;
  if(document.hidden){clearPrintAction();clearBatchPlayback();endCeremony();return;}
  presentBatchCard(viewed,displayedPair);
});
function updateBinderCount(){
  domI18n.text(byId('binderCount'),`已收录 ${number(save.keys.length)} 张卡 · ${number(save.favorites.length)} 张已收藏`);
}
function renderBinder(){
  const list=byId('binderList');
  if(screen==='binder'){mediaTurn++;setPrintWindow([]);}
  cancelAlbumPage();
  const favored=new Set(save.favorites);
  byId('worksTab').setAttribute('aria-pressed', String(showWorks));
  byId('binderOrder').hidden = showWorks;
  updateFilterPanel();
  tierFilter.hidden = showWorks;
  binderSearch.placeholder = showWorks ? '搜索作品名称' : '搜索角色、形态或作品';
  const axisChip=byId('trophyAxisFilter');
  axisChip.hidden=showWorks||!trophyAxisFilter;
  if(trophyAxisFilter)axisChip.textContent=trophyAxisFilter+' ≥ 70 ×';
  if (showWorks) {
    byId('allTab').setAttribute('aria-pressed', 'false');
    byId('favoritesTab').setAttribute('aria-pressed', 'false');
    byId('binderMatches').hidden = true;
    byId('binderPager').hidden = true;
    updateBinderCount();
    renderWorkCollections(list);
    return;
  }
  const eligible=trophyAxisFilter?save.keys.filter(id=>pilotTrophies.matchesAxis(id,trophyAxisFilter)):save.keys;
  const ordered = searchCards(eligible, favored, {
    query: binderSearch.value, work: binderRegion.value, group: binderEra.value, tier: binderTier,
    sort: binderOrder.sort, direction: binderDirection(), favoritesOnly: binderFilter,
  });
  const filtered=!!(binderSearch.value.trim()||binderRegion.value||binderEra.value!==''||binderTier!==null||trophyAxisFilter);
  const matches=byId('binderMatches');matches.hidden=!filtered;
  matches.textContent=tr('匹配卡片')+'：'+number(ordered.length);
  tierFilter.classList.toggle('active',binderTier!==null);
  tierFilter.querySelectorAll('button').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.tier)===binderTier)));
  byId('allTab').setAttribute('aria-pressed',String(!binderFilter));
  byId('favoritesTab').setAttribute('aria-pressed',String(binderFilter));
  updateBinderCount();
  const pages=Math.max(1,Math.ceil(ordered.length/BINDER_PAGE));binderPage=Math.min(binderPage,pages-1);
  const pager=byId('binderPager');pager.hidden=pages<=1;
  domI18n.html(pager,`<button type="button" data-page="-1" aria-label="上一页" ${binderPage?'':'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button><span><b>${binderPage+1}</b> / ${pages}</span><button type="button" data-page="1" aria-label="下一页" ${binderPage<pages-1?'':'disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`);
  if(ordered.length===0){
    domI18n.html(list,`<p class="empty">${filtered?'没有符合条件的卡片':binderFilter?'暂无收藏':'暂无卡片'}</p>`);
    return;
  }
  const start = binderPage * BINDER_PAGE;
  const staging=pilotMode?document.createElement('div'):list;
  domI18n.html(staging, ordered.slice(start, start+BINDER_PAGE).map(entry => {
    const active = favored.has(entry.id), label = active ? '取消收藏' : '收藏角色';
    const axis=binderOrder.sort, score=pilotScores[entry.id]?.[axis];
    const rating=Number.isFinite(score)?`<span class="binder-axis">${axis} ${formatAxisValue(axis,score)}</span>`:'';
    const image=entry.bgmId?`<img class="pc-print-thumb" decoding="async" data-album-print="${safe(pilotPrint(entry.id,'front',entry.printRevision))}" alt="${safe(entry.name+' · '+entry.rarity+' 正面')}">`:characterImage(entry);
    return `<article class="binder-card rarity-frame ${entry.rarity}">
      <button type="button" class="binder-open" data-person="${entry.id}">
        <span class="thumb nep-thumb" data-group="${entry.group}">${image}</span>
        <span class="binder-meta"><strong>${safe(entry.name)}</strong><small class="binder-facts"><span>${safe(groupNames[entry.group])}${pilotMode?'':' · '+entry.rarity}</span>${rating}${isGifted(entry.id)?'<span>受赠</span>':''}</small></span>
      </button>
      <button type="button" class="binder-favorite favorite" data-favorite="${entry.id}" aria-pressed="${active}" aria-label="${label}">${icon('heart')}</button>
    </article>`;
  }).join(''));
  if(pilotMode){
    const next=ordered.slice(start+BINDER_PAGE,start+2*BINDER_PAGE).filter(c=>c.bgmId).map(c=>pilotPrint(c.id,'front',c.printRevision));
    showAlbumPage(list,byId('binderPrintNote'),mainViewport,staging,next);
  }
}
function renderWorkCollections(list) {
  const query = binderSearch.value.trim().toLowerCase(), owned = new Set(save.keys);
  const visible = gameWorks.filter(work => (work.name + ' ' + work.english).toLowerCase().includes(query));
  domI18n.html(list, visible.map(work => {
    const members = cardsByWork.get(work.id), count = members.filter(card => owned.has(card.id)).length;
    const complete = pilotMode && members.length > 0 && count === members.length;
    return `<button type="button" class="nep-work${complete ? ' complete' : ''}" data-work="${work.id}">
      <strong>${safe(work.name)}</strong><span>${count} / ${members.length} 张</span>
      <progress value="${count}" max="${members.length}" aria-label="${safe(work.name)}收集进度"></progress>
    </button>`;
  }).join('') || '<p class="empty">没有符合条件的作品</p>');
}
function openWork(id) {
  const work = worksById.get(id);
  if (!work) return;
  const owned = new Set(save.keys), members = cardsByWork.get(id);
  openDialog(work.name, `<p>已获得 ${members.filter(card => owned.has(card.id)).length} / ${members.length} 张</p>
    <ul class="nep-checklist">${members.map(card => `<li>${pilotMode&&owned.has(card.id)?`<button type="button" data-owned-card="${card.id}">${safe(card.name)} · ${card.rarity}</button>`:`<span>${safe(card.name)} · ${card.rarity}</span>`}<small>${owned.has(card.id) ? '已获得' : '未获得'}</small></li>`).join('')}</ul>
    ${pilotMode ? '' : '<button type="button" class="archive-action" id="nepWorkClose">关闭</button>'}`);
  byId('nepWorkClose')?.addEventListener('click', () => dialog.close());
  for(const button of byId('dialogBody').querySelectorAll('[data-owned-card]'))button.onclick=()=>{dialog.close();renderPerson(loadCollectedPerson(button.dataset.ownedCard),'binder');};
}
function showBinder(){
  window.__acgnPerf?.('album-open');
  show('binder');renderBinder();
}
let dialogBack=null;
function openDialog(title,html,back=null){
  dialogBack=back;
  const heading=byId('dialogTitle');
  domI18n.text(heading,title);
  domI18n.html(byId('dialogBody'),html);
  if(!dialog.open){
    returnFocus=document.activeElement;
    dialog.showModal();
    heading.focus({preventScroll:true});
    sfx('sheet');
  }
  dialog.scrollTop=0;
  byId('dialogBody').scrollTop=0;
}
function rankPanel(tier,value,place){
  const rarity=RARITIES[tier];
  const head=tier?`<div class="rank-head">${badge(tier)}<span>全人类排名${rarity.rank}</span></div>`:'';
  return `<div class="rank-panel ${rarity.key}">${head}<strong>${value}</strong><small>${place}</small></div>`;
}
function placementDetails(title,tier,value,placement){
  openDialog(title,rankPanel(tier,value,`第 ${number(1+Math.round(placement.above))} 名 / ${number(placement.total)} 人`));
}
function lifeDetails(person){
  if(!legacy||!person)return;
  if(person.life===null){
    openDialog('寿命排名','<p>暂无排名</p>');
    return;
  }
  const approximate='';
  placementDetails('寿命排名',legacy.lifespanTier(person.life),approximate+formatAge(person.life).replace(/<\/?strong>/g,''),legacy.lifespanPlacement(person.life));
}
function rules(){
  openDialog('开包说明','<p>每包一张。点击卡包，或向右拖动封口即可撕开。撕到一半松手会回弹。</p><p>相同编号代表同一人，年龄可不同。</p>');
}
function attributeDetails(index){
  const item=viewed?.attributes[index];
  if(!item)return;
  const rarity=RARITIES[item.tier];
  const percentile=exceededPercent(item.rank);
  openDialog(item.name,rankPanel(item.tier,`${item.score} 分`,`第 ${number(item.rank)} 名 / ${number(TOTAL)} 人`)+`<p>超越了 ${percentile}% 的人类。</p>`);
}
function abilityDetails(i,back=null){
  if(!legacy)return;
  const tag=viewed?.tags.find(item=>item.i===i);
  if(!tag)return;
  const ability=legacy.ABILITIES[i],rarity=RARITIES[tag.tier];
  openDialog(ability.name,rankPanel(tag.tier,`第 ${number(tag.rank)} 名`,`${number(TOTAL)} 人`)+`${tag.early?`<p><b>生得太早</b>　${ability.name}要到 ${ability.since} 年前后才出现。</p>`:''}<p>${ability.description}</p>${ability.examples?`<p><b>可体现于</b>　${ability.examples}</p>`:''}`,back);
}
const cardStack=byId('cardStack');
let cardBackArtStarted=false;
function prepareCardBackArt(){
  if(pilotMode||cardBackArtStarted)return;
  cardBackArtStarted=true;
  const texture=document.createElement('canvas');
  texture.width=1440;
  texture.height=2880;
  drawCardBack(texture);
  texture.toBlob(blob=>{
    if(!blob){cardBackArtStarted=false;return;}
    cardStage.style.setProperty('--card-back-art',`url(${URL.createObjectURL(blob)})`);
  });
}
function renderCardStack(total,faceDown=false){
  const hasStack=total>1,behind=hasStack?revealQueue.length:0;
  cardStage.classList.toggle('with-stack',hasStack);
  cardStage.classList.toggle('stack-pending',hasStack&&faceDown);
  if(!hasStack){
    cardStage.style.removeProperty('--stack-space');
    cardStack.replaceChildren();
    return;
  }
  prepareCardBackArt();
  const stepX=Math.min(8,28/(total-1)),stepY=Math.min(12,40/(total-1));
  cardStage.style.setProperty('--stack-step-x',`${stepX}px`);
  cardStage.style.setProperty('--stack-step-y',`${stepY}px`);
  // Keep the controls at the same height until the whole pack is finished.
  cardStage.style.setProperty('--stack-space',`${(total-1)*stepY}px`);
  const sheets=Array.from({length:behind},(_,i)=>{
    const sheet=document.createElement('div');
    sheet.className='stack-sheet';
    sheet.style.setProperty('--stack-depth',behind-i);
    return sheet;
  });
  cardStack.replaceChildren(...sheets);
}

function canAdvanceResult(){
  return screen==='result'&&resultSource!=='binder'&&!batchOpening&&!dialog.open&&
    !views.result.hasAttribute('data-awaiting-card')&&!card.classList.contains('pc-next-print')&&
    !ctaRow.classList.contains('waiting')&&!cardStage.classList.contains('advancing');
}
function resetCardSwipe(settle=false){
  card.classList.toggle('swipe-reset',settle);
  card.classList.remove('swiping');
  for(const property of ['--swipe-x','--swipe-y','--swipe-angle'])card.style.removeProperty(property);
}
async function advanceResult(direction=-1){
  if(changingCard||!canAdvanceResult())return;
  if(!revealQueue.length&&resultSource!=='home'){sfx('tick');prepareNext();return;}
  let pair=null;
  const outgoing=viewed;
  if(revealQueue[0]?.card?.bgmId){
    const ticket=++mediaTurn;
    changingCard=true;printRetry.hidden=true;
    const slow=setTimeout(()=>{if(ticket===mediaTurn)notePrint(resultPrintNote,'正在准备下一张…');},450);
    try{
      pair=await readyPrintPair(revealQueue[0].card);
      if(ticket!==mediaTurn||screen!=='result'||viewed!==outgoing)return;
      notePrint(resultPrintNote,'');
    }catch(error){
      if(ticket===mediaTurn){
        notePrint(resultPrintNote,'下一张卡图暂未载入');
        printRetry.hidden=false;printRetry.onclick=()=>advanceResult(direction);
      }
      return;
    }finally{clearTimeout(slow);if(ticket===mediaTurn)changingCard=false;}
  }
  cardStage.classList.add('advancing');
  let slide;
  sfx(revealQueue.length?'flip':'tick');
  try{
    if(!motion.matches&&typeof card.animate==='function'){
      const start=getComputedStyle(card).transform;
      const exit=direction*Math.min(innerWidth,card.offsetWidth*1.4);
      slide=card.animate([
        {transform:start,opacity:1},
        {transform:`translate3d(${exit*.34}px,-8px,0) rotate(${direction*6}deg)`,opacity:.98,offset:.46},
        {transform:`translate3d(${exit}px,10px,0) rotate(${direction*14}deg)`,opacity:0},
      ],{duration:revealQueue.length?320:240,easing:'cubic-bezier(.32,.06,.5,1)',fill:'forwards'});
      try{await slide.finished;}catch{}
    }
  }finally{
    if(screen==='result'&&viewed===outgoing&&cardStage.classList.contains('advancing')){
      resetCardSwipe();
      cardStage.classList.remove('advancing');
      if(revealQueue.length){renderPerson(revealQueue.shift(),'home',true,null,pair);warmRemaining();}
      else prepareNext();
    }
    slide?.cancel();
  }
}
byId('againButton').addEventListener('click',()=>advanceResult());
function paintPackSkip(skipping){
  domI18n.text(skipPackButton,skipping?'跳过':'本包结果');
  domI18n.attribute(skipPackButton,'aria-label',skipping?'跳过并查看本包结果':'查看本包结果');
}
async function loadPackSummaryPrints(){
  packSummaryPrints?.abort();
  const job=packSummaryPrints=new AbortController();
  const {signal}=job;
  const images=[...packSummaryCards.querySelectorAll('img')].filter(img=>!img.classList.contains('loaded'));
  let failed=false;
  packSummaryRetry.hidden=true;
  notePrint(packSummaryStatus,'正在载入卡图…');
  async function loadNext(){
    while(images.length&&!signal.aborted){
      const img=images.shift();
      try{
        await decodePrint(img,signal);
        if(!signal.aborted)img.classList.add('loaded');
      }catch{failed=true;}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,images.length)},loadNext));
  if(signal.aborted)return;
  notePrint(packSummaryStatus,failed?'部分卡图暂未载入':'');
  packSummaryRetry.hidden=!failed;
}
function showPackSummary(){
  if(screen!=='result'||resultSource!=='home'||dialog.open||manualPack.length<2)return;
  const shards=manualPack.reduce((total,p)=>total+(p.gainedShards||0),0);
  domI18n.text(byId('packSummaryCount'),`共 ${number(manualPack.length)} 张${shards?' · 重复获得 '+number(shards)+' 星屑':''}`);
  domI18n.html(packSummaryCards,manualPack.map(person=>{
    const {card:entry,gainedShards}=person;
    const art=pilotPrint(entry.id,'front',entry.printRevision);
    return `<li class="pack-summary-item ${entry.rarity}">
      <div class="pack-summary-print"><img data-deferred-print="${safe(art)}" alt="" decoding="async"></div>
      <strong>${safe(person.name)}</strong>
      <p>${entry.rarity}${gainedShards?' · 重复':''}</p>
    </li>`;
  }).join(''));
  resetCardSwipe();
  cardStage.classList.remove('advancing');
  revealQueue=[];
  for(const source of packCeremonyAudio?.sources??[]){try{source.stop();}catch{}}
  sfx('nav');
  // Keep the front requests already running for the skipped cards.
  void loadPackSummaryPrints();
  show('packSummary');
  byId('packSummaryTitle').focus({preventScroll:true});
}
skipPackButton.addEventListener('click',showPackSummary);
packSummaryRetry.addEventListener('click',()=>void loadPackSummaryPrints());
byId('packSummaryDone').addEventListener('click',()=>{sfx('nav');prepareNext();});
{
  const view=views.result;
  let gesture=null,blockClickUntil=0;
  document.addEventListener('acgn:cancel-gesture',()=>{
    if(grip){clickBlocked=true;clearGrip();springBack();}
    if(gesture){gesture=null;resetCardSwipe();}
  });
  view.addEventListener('pointerdown',e=>{
    if(e.target.closest('.pilot-card, #skipPackButton')||!e.isPrimary||e.button!==0||!canAdvanceResult()||zoomedTouch(e))return;
    blockClickUntil=0;
    resetCardSwipe();
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,horizontal:false};
  },{passive:true});
  window.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return;
    const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
    if(!gesture.horizontal){
      if(Math.max(Math.abs(dx),Math.abs(dy))<9)return;
      if(Math.abs(dx)<=Math.abs(dy)*1.25){gesture=null;return;}
      gesture.horizontal=true;
    }
    if(motion.matches)return;
    card.classList.add('swiping');
    card.style.setProperty('--swipe-x',`${dx}px`);
    card.style.setProperty('--swipe-y',`${dy*.25}px`);
    card.style.setProperty('--swipe-angle',`${clamp(dx*.075,-12,12)}deg`);
  },{passive:true});
  const endSwipe=e=>{
    if(gesture?.id!==e.pointerId)return;
    const {x,y,horizontal}=gesture,dx=e.clientX-x,dy=e.clientY-y;
    gesture=null;
    const horizontalRelease=e.type==='pointerup'&&Math.abs(dx)>Math.abs(dy)*1.5;
    if(horizontal||horizontalRelease&&Math.abs(dx)>50)blockClickUntil=performance.now()+400;
    if(horizontalRelease&&Math.abs(dx)>50&&canAdvanceResult())advanceResult(Math.sign(dx));
    else resetCardSwipe(horizontal);
  };
  window.addEventListener('pointerup',endSwipe,{passive:true});
  window.addEventListener('pointercancel',endSwipe,{passive:true});
  view.addEventListener('click',e=>{
    if(e.detail&&performance.now()<blockClickUntil){e.preventDefault();e.stopImmediatePropagation();}
  },true);
}
byId('resultBack').addEventListener('click',()=>{sfx('nav');resultSource==='binder'?showBinder():prepareNext();});
byId('homeButton').addEventListener('click',()=>{if(navigationLocked()||screen==='home')return;sfx('nav');prepareNext();});
byId('binderButton').addEventListener('click',()=>{
  if(navigationLocked()||screen==='binder')return;
  sfx('nav');showBinder();
});
byId('worksTab').addEventListener('click',()=>{sfx('tick');showWorks=true;binderPage=0;renderBinder();});
byId('allTab').addEventListener('click',()=>{sfx('tick');showWorks=false;binderFilter=false;binderPage=0;renderBinder();});
byId('favoritesTab').addEventListener('click',()=>{sfx('tick');showWorks=false;binderFilter=true;binderPage=0;renderBinder();});
for(const [element,event] of [[binderSearch,'input'],[binderRegion,'change'],[binderEra,'change']]){
  element.addEventListener(event,()=>{binderPage=0;renderBinder();});
}
tierFilter.addEventListener('click',event=>{
  const button=event.target.closest('[data-tier]');
  if(!button)return;
  const tier=Number(button.dataset.tier);
  sfx('tick');binderTier=binderTier===tier?null:tier;binderPage=0;renderBinder();
});
function changeBinderOrder(){
  sfx('tick');binderPage=0;
  try { localStorage.setItem(sortPrefKey,JSON.stringify(binderOrder)); } catch {}
  paintBinderSort();
  renderBinder();mainViewport.scrollTop=0;tabScroll.binder=0;
}
binderSortSelect.addEventListener('change',()=>{binderOrder.sort=binderSortSelect.value;changeBinderOrder();});
binderDirectionButton.addEventListener('click',()=>{binderOrder.direction=binderDirection()==='asc'?'desc':'asc';changeBinderOrder();});
byId('binderPager').addEventListener('click',event=>{const b=event.target.closest('[data-page]');if(!b||b.disabled)return;sfx('tick');binderPage+=Number(b.dataset.page);renderBinder();mainViewport.scrollTop=0;tabScroll.binder=0;});
byId('binderList').addEventListener('click',event=>{
  const work = event.target.closest('[data-work]');
  if (work) { openWork(work.dataset.work); return; }
  const favorite=event.target.closest('[data-favorite]');
  if(favorite){
    const active=toggleFavorite(favorite.dataset.favorite,favorite);
    if(binderFilter&&!active){
      renderBinder();
      byId('favoritesTab').focus({preventScroll:true});
    }else{
      updateFavoriteButton(favorite,active);
      updateBinderCount();
    }
    return;
  }
  const entry=event.target.closest('[data-person]');
  if(entry){sfx('flip');renderPerson(loadCollectedPerson(entry.dataset.person),'binder');}
});
byId('favoriteButton').addEventListener('click',event=>{
  if(!viewed||batchOpening)return;
  toggleFavorite(personKey(viewed),event.currentTarget);
  favoriteState();
});
byId('soundButton').addEventListener('click',()=>{
  save.sound=!save.sound;storeSave();updateSound();counters();
  if(save.sound)sfx('tick');
  else gameAudio.mute();
});
function cardTarget(event){
  if(event.target.closest('button'))return event.target;
  const x=event.clientX,y=event.clientY;
  let best=null,area=Infinity;
  for(const button of card.querySelectorAll('button')){
    const r=button.getBoundingClientRect();
    if(x>=r.left-3&&x<=r.right+3&&y>=r.top-3&&y<=r.bottom+3&&r.width*r.height<area){best=button;area=r.width*r.height;}
  }
  return best??event.target;
}
card.addEventListener('click',event=>{
  if(batchOpening)return;
  const target=cardTarget(event);
  if(target.closest('[data-more-tags]')){allTags();return;}
  if(target.closest('[data-life-rank]')){lifeDetails(viewed);return;}
  const tag=target.closest('[data-ability]');
  if(tag)abilityDetails(Number(tag.dataset.ability));
  const attribute=target.closest('[data-attribute]');
  if(attribute)attributeDetails(Number(attribute.dataset.attribute));
});
dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const bounds=dialog.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom){if(dialogBack){const back=dialogBack;dialogBack=null;back();}else dialog.close();}
});
dialog.addEventListener('click',event=>{const tag=event.target.closest('#dialogBody [data-ability]');if(tag){const fromList=!!event.target.closest('.all-tags');abilityDetails(Number(tag.dataset.ability),fromList?allTags:null);}});
// A detail opened from the full talent list steps back to the list instead of closing.
dialog.addEventListener('cancel',event=>{if(dialogBack){event.preventDefault();const back=dialogBack;dialogBack=null;back();}});
dialog.addEventListener('close',()=>{
  if (!dialog.open) dialog.querySelector('.koma-journal')?.remove();
  if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});
});

// 直接绘制当前包，避免跨作品首屏先生成一套旧模板纹理。
pack3d.packKey=save.currentPack;
if(!initPack3d())showPackFallback();
else wakePack();
// 首次排版不等字体。跨作品包装使用系统字，只有旧模板画布用到 Archive。
if(document.fonts?.load){
  const fonts=document.fonts;
  for(const [weight,name] of [[400,'regular'],[750,'bold']]){
    if(Array.from(fonts).some(face=>face.family==='Archive'&&face.weight===String(weight)&&face.status==='loaded'))continue;
    const ready=()=>requestAnimationFrame(()=>{
      fitTitle();fitDock();
      if(weight===750&&!pilotMode)refreshPackArt();
    });
    const retry=async()=>{
      // 失败的 CSS FontFace 不能原地重新加载。只补失败的字重，同一次联网最多尝试一次。
      const folder=document.documentElement.dataset.fonts;
      const base=folder?'../'+folder+'/':'./assets/fonts/';
      const url=new URL(base+'archive-'+name+'.woff?retry=1',document.baseURI);
      try{
        const face=new FontFace('Archive','url("'+url.href+'")',{weight:String(weight),display:'swap'});
        fonts.add(await face.load());
        ready();
      }catch{addEventListener('online',retry,{once:true});}
    };
    fonts.load(weight+' 16px Archive','1000亿分之一').then(faces=>{
      if(faces.length)ready();
    },()=>{
      if(!/^https?:$/.test(location.protocol))return;
      if(navigator.onLine)retry();
      else addEventListener('online',retry,{once:true});
    });
  }
}
document.documentElement.style.setProperty('--paper-tex',`url(${paperTexture(1)})`);
document.documentElement.style.setProperty('--desk-tex',`url(${paperTexture(.55)})`);
sizeFx();fx.hidden=true;
addEventListener('resize',()=>{sizeFx();wakePack();});
stage.addEventListener('pointerdown',wakePack,{capture:true});stage.addEventListener('pointerenter',wakePack);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)wakePack();});
packWrap.classList.toggle('has-interacted',save.guideSeen);
setTear(progress);updateSound();counters();

/* ---------- next / next card button ---------- */
function updateAgain(source){
  const label=byId('againLabel'),dots=byId('againDots');
  skipPackButton.hidden=source!=='home'||manualPack.length<2;
  if(!skipPackButton.hidden)paintPackSkip(true);
  const back=byId('resultBack');
  back.hidden=!skipPackButton.hidden;
  back.style.visibility=source==='home'||source==='batch'?'hidden':''; // cards from a pack move on with the button below or a swipe
  const multiCard=(source==='home'||source==='batch')&&revealTotal>1;
  byId('againButton').classList.toggle('pack-progress',multiCard);
  const progress=byId('resultProgress');
  progress.hidden=!multiCard;
  if(multiCard){
    const shown=revealTotal-revealQueue.length;
    domI18n.text(progress,`${shown} / ${revealTotal}`);
    domI18n.text(label,revealQueue.length?'下一张':source==='batch'?'返回开包':'下一包');
    domI18n.html(dots,Array.from({length:revealTotal},(_,i)=>`<i class="${i<shown?'on':''}"></i>`).join(''));
    return;
  }
  domI18n.text(label,source==='batch'?'返回开包':'下一包');domI18n.html(dots,'');
}

/* ---------- entries ---------- */
const ENTRY_ICONS={
  home:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7M5.5 9v11h13V9M9.5 20v-6h5v6"/></svg>`,
  binder:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="6.5" width="11" height="14" rx="1.8" transform="rotate(-8 9 13.5)"/><rect x="9.5" y="4" width="11" height="14" rx="1.8" transform="rotate(8 15 11)" fill="#1c1630"/><path d="M15.2 8.2l.9 1.9 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" stroke-width="1.1"/></svg>`,
  market:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5l1.6-5h12.8l1.6 5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0"/><path d="M5.5 12.5V20h13v-7.5"/><path d="M10 20v-4.5h4V20"/></svg>`,
  trophy:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4h9v5a4.500 4.500 0 0 1-9 0z"/><path d="M7.500 5.500H4.500c0 3 1.200 4.600 3.400 5M16.500 5.500h3c0 3-1.200 4.600-3.400 5"/><path d="M12 13.500V17"/><path d="M8.500 20h7M9.500 17h5v3h-5z"/></svg>`,
  gift:`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><rect x="4" y="10" width="16" height="11" rx="2" fill="#dd737d" stroke="#a34658" stroke-width=".8"/><rect x="2.5" y="7.5" width="19" height="4.5" rx="1.3" fill="#ee9b91" stroke="#a34658" stroke-width=".8"/><path d="M10 7.5h4V21h-4z" fill="#f6d57f"/><path d="M12 7.5C8 7.5 5.3 5.9 6.8 3.9 8.3 1.9 11 5 12 7.5Zm0 0c4 0 6.7-1.6 5.2-3.6C15.7 1.9 13 5 12 7.5Z" stroke="#c79538" stroke-width="1.6" stroke-linejoin="round"/><path d="M5.3 9h13.4" stroke="#fff" stroke-opacity=".35" stroke-linecap="round"/></svg>`,
};
for(const el of document.querySelectorAll('[data-entry]'))domI18n.html(el,ENTRY_ICONS[el.dataset.entry]);

/* ---------- market: the shelf resets on each quarter hour ---------- */
const dayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const SHELF_INTERVAL=15*60*1000;
const shelfSlot=now=>Math.floor(now/SHELF_INTERVAL);
const slotKey=now=>'15m#'+shelfSlot(now);
const shelfKinds=shelf=>Object.keys(PACK_KINDS).filter(k=>PACK_KINDS[k].shelf===shelf && (!pilotMode || (PACK_KINDS[k].pilot && eligibleWeights(k).some(Boolean))));
const SHELF_TIER={normal:0,blue:1,purple:2,gold:3};
const shelfOf=key=>packKind(key).shelf??'normal';
function rollShelf(){
  const offers=[],used=new Set();
  for(let i=0;i<6;i++){
    const cat=weighted(marketTierWeights,Math.random);
    const pool=shelfKinds(cat),unused=pool.filter(k=>!used.has(k));
    // Reuse a kind once this tier has run out of distinct packs.
    const kind=pick(unused.length?unused:pool,Math.random);
    used.add(kind);
    offers.push(kind+':'+(cat==='normal'?(Math.random()<.5?3:5):cat==='blue'?3:(PACK_KINDS[kind].size??(kind==='mega'?10:1))));
  }
  return offers;
}
function marketState(now=Date.now()){
  const slot=slotKey(now);
  const m=save.market??={slot:'',offers:[],claimed:[],goldClaimLevel:0,baseAt:0};
  let changed=false;
  if(m.slot!==slot||m.offers.length!==shelfSize){
    m.offers=pilotMarket?pilotMarket.rollShelf(m.offers):rollShelf();
    m.slot=slot;m.claimed=[];changed=true;
  }
  if(pilotMarket&&m.exchange?.day!==exchangeDay(now)){
    m.exchange={day:exchangeDay(now),offers:pilotMarket.rollExchange(m.exchange?.offers)};
    changed=true;
  }
  if(changed)storeSave();
  return m;
}
// Legacy saves claimed one gold pack per ten levels, so recover the last milestone earned.
function readGoldClaimLevel(m){
  if(Number.isSafeInteger(m.goldClaimLevel)&&m.goldClaimLevel>=0)return m.goldClaimLevel;
  return Number.isSafeInteger(m.goldClaims)&&m.goldClaims>=0?m.goldClaims*10:0;
}
function goldNeed(m){
  // Continue above the last claimed milestone, including claims from the old schedule.
  return (Math.floor((m.goldClaimLevel??0)/10)+1)*10;
}
const goldTaken=m=>save.level.lv<goldNeed(m);
// five basic packs, taken again five minutes after each claim
const BASE_GIFT=BASIC_PACK,BASE_GIFT_N=5,BASE_CD=5*60*1000;
const baseLeft=m=>Math.max(0,(m.baseAt??0)+BASE_CD-Date.now());
function updateMarketDot(){
  const now=Date.now(),m=marketState(now);
  let free=m.offers.length-m.claimed.length;
  if(pilotMarket){
    const theme=themeSupply(now);
    if(!(m.debutReceipt?.hour>=supplyHour(now)))free++;
    if(theme&&!(m.themeReceipt?.day>=theme.day))free++;
    if(completionReady(save.completionReward,now))free++;
  }else{
    if(!goldTaken(m))free++;
    if(!baseLeft(m))free++;
  }
  const button=byId('marketButton');
  let badge=button.querySelector('.entry-badge');
  if(!badge){badge=document.createElement('i');badge.className='entry-badge';button.querySelector('.entry-icon').appendChild(badge);}
  domI18n.text(badge,free);badge.hidden=!free;button.classList.toggle('nudge',free>0);
  return free;
}
setInterval(()=>{if(screen==='home')updateMarketDot();},60000);
let marketTimer=0;
function tickMarket(){
  const now=Date.now(),m=marketState(now);
  if(byId('marketGrid').dataset.slot!==m.slot||(pilotMarket&&byId('nepExchange').dataset.day!==String(m.exchange.day))){renderMarket(m);return;}
  const shelfEnd=(shelfSlot(now)+1)*SHELF_INTERVAL;
  const pad=s=>[Math.floor(s/3600),Math.floor(s%3600/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
  domI18n.html(byId('marketTimer'),`货架重置 <b>${pad(Math.ceil((shelfEnd-now)/1000))}</b>`);
  if(pilotMarket){
    const midnight=pad(Math.ceil((exchangeResetsAt(now)-now)/1000));
    for(const id of ['exchangeTimer','themeClock','completionClock'])byId(id).textContent=midnight;
    byId('supplyClock').textContent=pad(Math.ceil((hourResetsAt(now)-now)/1000));
    return;
  }
  const left=baseLeft(m),box=byId('baseOffer');
  if(box&&box.classList.contains('taken')!==(left>0))renderBaseOffer();
  else if(left)domI18n.html(byId('baseTimer'),`重置 <b>${pad(Math.ceil(left/1000))}</b>`);
}
const MARKET_FREE='gold:1';
const FREE_CLAIM_LABEL='免费领取<i class="entry-badge" aria-hidden="true">1</i>';
function renderBaseOffer(){
  const left=baseLeft(marketState());let box=byId('baseOffer');
  if(!box){box=document.createElement('div');box.id='baseOffer';byId('marketFree').after(box);}
  const oldCanvas=box.querySelector('canvas');
  if(oldCanvas)unmountMiniPack(oldCanvas);
  box.className='offer free base'+(left?' taken':'');
  domI18n.html(box,`<div class="offer-pack"><canvas data-mini="${BASE_GIFT}" aria-hidden="true"></canvas></div><div class="free-side"><div class="offer-name">${packKind(BASE_GIFT).name}<span> ×${BASE_GIFT_N}</span></div><p class="market-timer free-timer" id="baseTimer">${left?'':'&nbsp;'}</p><button type="button" class="claim" data-base ${left?'disabled':''}>${left?'已领取':FREE_CLAIM_LABEL}</button></div>`);
  mountMiniPack(box.querySelector('canvas'),BASE_GIFT,1.1,.05);
}
const legacyShardOffers=new Map([['rare:3',30],['ascension:1',120]]);
const exchangePrice=key=>pilotMarket?pilotMarket.price(key):legacyShardOffers.get(key);
function renderExchange(state,message='') {
  const root=byId('nepExchange');
  const keys=pilotMarket?state.exchange.offers:[...legacyShardOffers.keys()];
  root.dataset.day=pilotMarket?String(state.exchange.day):'';
  const clock=pilotMarket?'<span class="exchange-clock" title="每天北京时间 00:00 刷新">每日换新 <b id="exchangeTimer"></b></span>':'';
  domI18n.html(root,`<div class="exchange-heading"><h3>星屑兑换</h3>${clock}</div>
    <p class="exchange-balance">持有 <b>${number(save.shards)}</b> 星屑</p>
    <div class="exchange-grid">${keys.map(key=>{
      const kind=packKind(key),cost=exchangePrice(key);
      return `<button type="button" class="exchange-offer" data-exchange="${key}" data-shelf="${kind.shelf}" aria-label="兑换${safe(kind.name)}，${packCards(key)} 张，${cost} 星屑" ${save.shards<cost?'disabled':''}>
        <b>${safe(kind.name)}</b><span>${packCards(key)} 张${kind.pilot?' · '+kind.range:''}</span><strong>${cost} 星屑</strong></button>`;
    }).join('')}</div><p class="exchange-message" id="exchangeMessage" role="status">${safe(message)}</p>`);
}
let supplyVolume=save.market?.debutReceipt?.key.split(':')[2]??debutVolumes[0].edition;
function renderRewardOffer(root,key,content,phase){
  const kind=packKind(key);
  root.dataset.cover=kind.cover||kind.id;
  let art=root.querySelector('canvas');
  if(art?.dataset.mini!==key){
    if(art)unmountMiniPack(art);
    root.innerHTML=`<div class="offer-pack"><canvas data-mini="${key}" aria-hidden="true"></canvas></div><div class="free-side"></div>`;
    art=root.querySelector('canvas');
    mountMiniPack(art,key,phase,-.04);
  }
  root.querySelector('.free-side').innerHTML=`<div class="offer-name">${safe(kind.name)}</div>${content}`;
}
function renderPilotDebut(state,now){
  const {key,hour}=debutSupply(now,supplyVolume),kind=packKind(key);
  const claimed=state.debutReceipt?.hour>=hour;
  const label=claimed?'本小时已领 · '+packKind(state.debutReceipt.key).volume:'免费领取';
  renderRewardOffer(byId('supplyOffer'),key,`
    <p class="pc-reward-detail">${packCards(key)} 张 · ${packScopeLines(kind).join('，')}</p>
    <div class="pc-supply-choices"><label for="supplyVolume">新卡分组</label><select id="supplyVolume">
    ${debutVolumes.map(v=>`<option value="${v.edition}" ${v.edition===kind.edition?'selected':''}>${v.volume} · ${v.members.size} 张</option>`).join('')}
    </select><button type="button" class="pc-roster" data-supply-pool="${key}">看本组名单</button></div>
    <button class="claim" type="button" data-supply="${key}" data-source="debut" data-period="${hour}" ${claimed?'disabled':''}>${label}</button>
    <small class="pc-reward-time">每小时限领 1 包 · 刷新 <b id="supplyClock"></b></small>`,.8);
}
function renderPilotRewards(state,now=Date.now()){
  byId('marketSupply').hidden=false;
  renderPilotDebut(state,now);
  const day=exchangeDay(now),reward=save.completionReward,ready=completionReady(reward,now);
  const theme=themeSupply(now),themeKey=theme?.key??currentPackKey(PACK_KINDS.acgnTheme,undefined,now);
  const themeClaimed=state.themeReceipt?.day>=day;
  const themeLabel=theme?(themeClaimed?'今日已领':'免费领取'):'今日未供货';
  renderRewardOffer(byId('themeOffer'),themeKey,`
    <p class="pc-reward-detail">${packCards(themeKey)} 张 · ${packScopeLines(packKind(themeKey)).join('，')}</p>
    <button class="claim" type="button" data-supply="${themeKey}" data-source="theme" data-period="${day}" ${!theme||themeClaimed?'disabled':''}>${themeLabel}</button>
    <small class="pc-reward-time">${theme?'供货日限领 1 包 · 换日':'下次供货'} <b id="themeClock"></b></small>`,1.6);
  const label=reward.claimed>=day?'今日已领':ready?'免费领取':'待开包';
  renderRewardOffer(byId('marketDaily'),'acgnComplete:3',`
    <p class="pc-reward-detail">今日拆 1 包后可领 · 每天 1 包</p>
    <button type="button" class="claim" data-completion="${day}" ${ready?'':'disabled'}>${label}</button>
    <small class="pc-reward-time">每日零点刷新 · <b id="completionClock"></b></small>`,2.4);
}
byId('marketSupply').addEventListener('change',e=>{
  if(e.target.id!=='supplyVolume'||!debutVolumes.some(v=>v.edition===e.target.value))return;
  supplyVolume=e.target.value;
  const now=Date.now();
  renderPilotDebut(marketState(now),now);tickMarket();
  byId('supplyVolume').focus({preventScroll:true});
});
function marketNotice(message){byId('marketReceiptNotice').textContent=message;}
async function claimPilotOrder(order,sourceButton){
  if(!sourceButton||sourceButton.disabled||screen!=='market')return;
  sourceButton.disabled=true;
  const apply=()=>{
    const purchase=order.source==='exchange';
    if(screen!=='market'||(purchase&&(!sourceButton.isConnected||!dialog.open)))return;
    const now=Date.now();marketState(now);
    const receipt=marketReceipt(save,order,now,pilotMarket);
    if(!receipt){if(purchase&&dialog.open)dialog.close();renderMarket();marketNotice('供货或领取状态已更新，请查看当前货架。');return;}
    if(purchase)receipt.save.trophy=recordPilotExchange(receipt.save.trophy,packKind(receipt.key).id);
    if(!storeSave(receipt.save)){marketNotice('保存失败，请重试。');return;}
    if(purchase&&dialog.open)dialog.close();
    sfx('claim');trophyBump('market');counters();syncCurrentPack();renderMarket();
    const label=packKind(receipt.key).name;
    const message=label+' ×'+receipt.quantity+' 已放入卡包栏';
    marketNotice(message);if(order.source==='exchange')byId('exchangeMessage').textContent=message;
  };
  try{
    if(navigator.locks)await navigator.locks.request(STORE+'-exchange',apply);else apply();
  }catch{marketNotice('领取尚未完成，请重试。');}
  finally{if(sourceButton.isConnected)sourceButton.disabled=false;}
}
byId('nepExchange').addEventListener('click', event=>{
  const button=event.target.closest('[data-exchange]');if(!button||button.disabled)return;
  const key=button.dataset.exchange,cost=exchangePrice(key);
  if(cost===undefined||save.shards<cost)return;
  if(pilotMarket){
    const day=Number(byId('nepExchange').dataset.day);
    openDialog('确认兑换',`<div class="pc-purchase"><strong>${safe(packKind(key).name)} · ${packCards(key)} 张</strong>
      <p>${safe(packScopeLines(packKind(key)).join('。'))}</p><p>使用 ${cost} 星屑，兑换后剩余 ${number(save.shards-cost)} 星屑。</p>
      <button type="button" class="pc-pack-action" id="marketConfirmBuy">确认兑换 · ${cost} 星屑</button></div>`);
    byId('marketConfirmBuy').onclick=e=>claimPilotOrder({source:'exchange',key,day},e.currentTarget);
    return;
  }
  const packs={...save.packs,[key]:(save.packs[key]??0)+1};
  if(storeSave({...save,shards:save.shards-cost,packs,currentPack:packs[save.currentPack]?save.currentPack:key})){
    renderExchange(marketState(),'已兑换'+packKind(key).name+' ×1');tickMarket();counters();syncCurrentPack();sfx('claim');
  }
});
function renderLegacyRewards(state){
  const gold=goldTaken(state),free=byId('marketFree');
  free.hidden=false;
  free.querySelectorAll('canvas').forEach(unmountMiniPack);
  domI18n.html(free,`<div class="offer free famous-offer${gold?' locked':''}"><div class="offer-pack"><canvas data-mini="${MARKET_FREE}" aria-hidden="true"></canvas></div><div class="free-side"><div class="offer-name">${packKind(MARKET_FREE).name}</div><p class="market-timer free-timer" id="freeTimer">${goldNeed(state)}级可免费领取</p><button type="button" class="claim" data-free ${gold?'disabled':''}>${FREE_CLAIM_LABEL}</button></div></div>`);
  free.dataset.level=String(goldNeed(state));
  mountMiniPack(free.querySelector('canvas'),MARKET_FREE,.4,-.05);
  renderBaseOffer();
}
function renderMarket(state=marketState()){
  renderExchange(state);
  if(pilotMarket)renderPilotRewards(state);else renderLegacyRewards(state);
  const grid=byId('marketGrid');
  grid.querySelectorAll('canvas').forEach(unmountMiniPack);
  grid.dataset.slot=state.slot;
  domI18n.html(grid,state.offers.map((key,i)=>{
    const taken=state.claimed.includes(i),kind=packKind(key);
    return `<div class="offer shelf-${shelfOf(key)}${kind.famous?' famous-offer':''}${taken?' taken':''}" style="--i:${i}"><div class="offer-pack"><canvas data-mini="${key}" aria-hidden="true"></canvas></div><div class="offer-name">${kind.name}</div><button type="button" class="claim" data-claim="${i}" data-stock-key="${key}" ${taken?'disabled':''}>${taken?'已领取':'领取'}</button></div>`;
  }).join(''));
  grid.querySelectorAll('[data-mini]').forEach((c,i)=>mountMiniPack(c,c.dataset.mini,i*1.3,i%2?.06:-.06));
  tickMarket();
  updateMarketDot();
}
function animateMarketClaim(button,tier){
  const offer=button.closest('.offer');
  offer.classList.add('claiming');
  const r=offer.querySelector('.offer-pack').getBoundingClientRect();
  floatDots(r.x+r.width/2,r.y+r.height/2,tier,26,r.width*.4);
  return offer;
}
function claimGoldPack(button,state){
  if(goldTaken(state))return;
  state.goldClaimLevel=goldNeed(state);
  save.packs[MARKET_FREE]=(save.packs[MARKET_FREE]??0)+1;
  storeSave();sfx('claim');trophyBump('market');
  const offer=animateMarketClaim(button,SHELF_TIER.gold);
  button.disabled=true;
  domI18n.text(byId('freeTimer'),goldNeed(state)+'级可免费领取');
  setTimeout(()=>{
    offer.classList.remove('claiming');
    const locked=goldTaken(state);
    offer.classList.toggle('locked',locked);
    button.disabled=locked;
  },520);
  updateMarketDot();
}
function showMarket(){
  if(navigationLocked()||screen==='market')return;
  sfx('nav');renderMarket();show('market');
  clearInterval(marketTimer);marketTimer=setInterval(()=>{if(screen==='market')tickMarket();else clearInterval(marketTimer);},1000);
}
byId('marketButton').addEventListener('click',showMarket);
byId('marketView').addEventListener('click',event=>{
  const button=event.target.closest('[data-claim],[data-free],[data-base],[data-supply],[data-completion]');
  if(!button||button.disabled||screen!=='market')return;
  if(pilotMarket){
    let order;
    if('supply' in button.dataset){
      const period=Number(button.dataset.period),key=button.dataset.supply;
      order=button.dataset.source==='debut'?{source:'debut',key,hour:period}:{source:'theme',key,day:period};
    }else if('completion' in button.dataset)order={source:'completion',day:Number(button.dataset.completion)};
    else if('claim' in button.dataset)order={source:'shelf',slot:byId('marketGrid').dataset.slot,index:Number(button.dataset.claim),key:button.dataset.stockKey};
    else return;
    claimPilotOrder(order,button);return;
  }
  const state=marketState();
  if('free' in button.dataset){claimGoldPack(button,state);return;}
  if('base' in button.dataset){
    if(baseLeft(state))return;
    state.baseAt=Date.now();save.packs[BASE_GIFT]=(save.packs[BASE_GIFT]??0)+BASE_GIFT_N;
    storeSave();sfx('claim');trophyBump('market');
    const offer=animateMarketClaim(button,0);
    button.disabled=true;domI18n.text(button,'已领取');
    setTimeout(()=>{offer.classList.add('taken');tickMarket();},520);
    updateMarketDot();return;
  }
  // The button may still represent the old shelf if a timer was delayed in the background.
  if(button.closest('#marketGrid').dataset.slot!==state.slot){renderMarket(state);return;}
  const i=Number(button.dataset.claim),key=state.offers[i];
  if(!key||state.claimed.includes(i))return;
  state.claimed.push(i);
  const k=key.split(':')[0];
  // Remember claimed name packs for saves carried back to the ad-supported build.
  if((k==='past'||k==='namesake')&&!save.freeUsed.includes(k))save.freeUsed.push(k);
  save.packs[key]=(save.packs[key]??0)+1;
  storeSave();sfx('claim');trophyBump('market');
  const offer=animateMarketClaim(button,SHELF_TIER[shelfOf(key)]??0);
  button.disabled=true;domI18n.text(button,'已领取');setTimeout(()=>offer.classList.add('taken'),520);
  updateMarketDot();
});

/* ---------- pack tray: the other packs wait in a shallow groove under the pack ---------- */
const tray=byId('tray'),trayWrap=byId('trayWrap');

let trayDrag=null,suppressTrayClick=false;
tray.addEventListener('pointerdown',event=>{
  suppressTrayClick=false;
  if(event.pointerType!=='mouse'||event.button!==0||tray.scrollWidth<=tray.clientWidth)return;
  trayDrag={id:event.pointerId,x:event.clientX,left:tray.scrollLeft};
});
window.addEventListener('pointermove',event=>{
  if(trayDrag?.id!==event.pointerId)return;
  if(!(event.buttons&1)){finishTrayDrag();return;}
  const delta=event.clientX-trayDrag.x;
  if(!suppressTrayClick){
    if(Math.abs(delta)<6)return;
    suppressTrayClick=true;
    tray.setPointerCapture(event.pointerId);
    tray.classList.add('is-dragging');
  }
  event.preventDefault();
  tray.scrollLeft=trayDrag.left-delta;
});
function finishTrayDrag(event){
  if(!trayDrag||(event&&event.pointerId!==trayDrag.id))return;
  trayDrag=null;
  tray.classList.remove('is-dragging');
}
window.addEventListener('pointerup',finishTrayDrag);
window.addEventListener('pointercancel',finishTrayDrag);
tray.addEventListener('lostpointercapture',finishTrayDrag);
window.addEventListener('blur',()=>finishTrayDrag());
var chestIncoming={}; // packs out of a chest that are still in the air
const shownCount=key=>Math.max(0,(save.packs[key]??0)-(chestIncoming[key]??0));
const packCountLabel=key=>'×'+shownCount(key);
function ownedPacks(){const keys=Object.keys(save.packs).filter(key=>save.packs[key]>0);return keys.includes(BASIC_PACK)?[BASIC_PACK,...keys.filter(k=>k!==BASIC_PACK)]:keys;}
const hasPack=()=>save.packs[save.currentPack]>0;
// 看板娘只在主页、不开包时开口；同一件事只提醒一次
var mascotEmptySaid=false,mascotChestSaid=0,mascotPack=null,mascotLastWork=null,mascotGroups=[],mascotDrawsSeen=null;
const MASCOT_MILESTONES=[10,50,100,300,500,1000,2000,5000];
// 开完一包回到主页：按这包里最好的一张卡点评
function mascotComment(people){
  if(!mascot||!people?.length)return;
  const best=people.reduce((a,b)=>b.tier>a.tier?b:a),card=best.card??{};
  const work=worksById.get(card.works?.[0]),workName=work?.short||work?.name||'';
  const sameWork=!!work&&work.id===mascotLastWork;
  mascotLastWork=work?.id??null;
  mascotGroups=[...mascotGroups,card.group].slice(-3);
  const milestone=mascotDrawsSeen===null?null:MASCOT_MILESTONES.find(n=>mascotDrawsSeen<n&&save.draws>=n);
  mascotDrawsSeen=save.draws;
  if(card.rarity==='UR'){mascot.say('packUR',{kind:'shout',sfx:'sfxUR',clip:'surprise'});return;}
  if(card.rarity==='SSR'){mascot.say('packSSR',{sfx:'sfxSSR',clip:'surprise'});return;}
  if(milestone){mascot.say('milestone',{n:number(milestone),kind:'shout',clip:'surprise'});return;}
  if(people.every(p=>p.gainedShards)){mascot.say('dupe');return;}
  if(sameWork&&workName){mascot.say('sameWork',{work:workName});return;}
  if(mascotGroups.length===3&&mascotGroups.every(g=>g&&g===mascotGroups[0])){mascot.say('streak',{group:card.group});mascotGroups=[];return;}
  if(!best.gainedShards&&workName&&Math.random()<.45)mascot.say('newCard',{work:workName,name:best.name});
}
function mascotGreeting(){
  try{if(sessionStorage.getItem(STORE+'-mascot-hello'))return false;sessionStorage.setItem(STORE+'-mascot-hello','1');}catch{return false;}
  const h=new Date().getHours();
  return mascot.say(h>=5&&h<10?'morning':h>=11&&h<14?'noon':h>=23||h<5?'night':'evening');
}
// 图鉴、奖杯、市场：进页面时说一句这一页的情况；情况没变就不重复，点她会再说一遍
const mascotPageSaid={};
function mascotPageLine(name){
  if(name==='binder'){
    const n=save.keys.length,total=pilotCards.length;
    return n?['binderProgress',{n:number(n),left:number(Math.max(0,total-n))},'b'+n]:['binderEmpty',{},'b0'];
  }
  if(name==='trophy'&&pilotTrophies){
    const near=pilotTrophies.states(save).rows.filter(r=>!r.done&&!r.blocked&&r.target>r.value).sort((a,b)=>b.ratio-a.ratio)[0];
    return near?['trophyNear',{name:near.track.name,left:number(near.target-near.value)},'t'+near.track.id+':'+near.value]:['trophyIdle',{},'t'];
  }
  if(name==='market'){
    const free=updateMarketDot();
    return free?['marketFree',{n:number(free),clip:'point'},'m'+free]:['marketNone',{},'m0'];
  }
  return null;
}
function mascotPage(name,again=false){
  if(!mascot||screen!==name||opening)return false;
  const line=mascotPageLine(name);
  if(!line)return false;
  const [id,extra,key]=line;
  if(!again&&mascotPageSaid[name]===key)return false;
  if(!mascot.say(id,extra))return false;
  mascotPageSaid[name]=key;
  return true;
}
function mascotHome(){
  if(!mascot||screen!=='home'||opening||batchOpening)return;
  if(mascot.speaking)return;
  let welcome=null;
  try{welcome=sessionStorage.getItem(STORE+'-mascot-welcome');sessionStorage.removeItem(STORE+'-mascot-welcome');}catch{}
  if(welcome!==null){
    const n=Object.values(save.packs).reduce((sum,count)=>sum+(count>0?count:0),0);
    mascot.say(n?'welcome':'welcomeNone',{n:number(n)});
    try{sessionStorage.setItem(STORE+'-mascot-hello','1');}catch{}
    mascotChestSaid=chestShown();
    return;
  }
  if(!hasPack()){if(!mascotEmptySaid)mascotEmptySaid=mascot.say('empty');return;}
  mascotEmptySaid=false;
  if(!save.draws||mascot.introduce()||mascotGreeting())return;
  const chests=chestShown();
  if(chests>mascotChestSaid){if(mascot.say('chest'))mascotChestSaid=chests;}
  else if(!chests)mascotChestSaid=0;
}
function renderTray(){
  const keys=pilotMode?ownedPacks():ownedPacks().filter(key=>key!==save.currentPack);
  const wanted=new Set(keys);
  const existing=new Map([...tray.children].map(slot=>[slot.dataset.pack,slot]));
  let added=false;
  trayWrap.hidden=pilotMode&&!keys.length;trayWrap.classList.toggle('tray-none',!keys.length);
  // A removed pack is the only canvas we discard. Existing canvases keep their GPU-rendered pixels.
  for(const [key,slot] of existing){if(wanted.has(key))continue;
    const canvas=slot.querySelector('canvas');unmountMiniPack(canvas);slot.remove();existing.delete(key);
  }
  for(let i=0;i<keys.length;i++){
    const key=keys[i];let slot=existing.get(key);
    if(!slot){
      slot=document.createElement('button');slot.type='button';slot.className='tray-pack tray-new';slot.dataset.pack=key;
      if(!pilotMode)slot.setAttribute('role','listitem');
      domI18n.attribute(slot,'aria-label',packKind(key).name+' '+packCards(key)+'张 '+(packKind(key).volume||''));
      domI18n.html(slot,`<span class="tray-art"><canvas data-mini="${key}" aria-hidden="true"></canvas></span><b class="tray-count"></b>${pilotMode?'<span class="pc-tray-name"></span><small class="pc-tray-size"></small>':''}`);
      if(pilotMode){
        const kind=packKind(key);
        slot.querySelector('.pc-tray-name').textContent=kind.name;
        slot.querySelector('.pc-tray-size').textContent=(kind.volume?kind.volume+' · ':'')+packCards(key)+' 张';
      }
      // Existing slots never restart their entrance. New ones keep the original animation.
      slot.addEventListener('animationend',e=>{if(e.target===slot&&e.animationName==='tray-pack-in')slot.classList.remove('tray-new');});
      slot.addEventListener('animationend',e=>{if(e.target===slot&&e.animationName==='tray-landed')slot.classList.remove('landed');});
      tray.insertBefore(slot,tray.children[i]||null);
      mountMiniPack(slot.querySelector('canvas'),key,i*1.7,i%2?.07:-.07);added=true;
    }else if(tray.children[i]!==slot){tray.insertBefore(slot,tray.children[i]||null);}
    if(slot.style.getPropertyValue('--i')!==String(i))slot.style.setProperty('--i',i);
    if(pilotMode)slot.setAttribute('aria-pressed',String(key===save.currentPack));
    const count=slot.querySelector('.tray-count'),label=packCountLabel(key),visibility=shownCount(key)?'':'hidden';
    if(count.textContent!==label)domI18n.text(count,label);
    if(slot.style.visibility!==visibility)slot.style.visibility=visibility;
  }
  // No warming/texture upload/thumbnail reconstruction just because the player returns home.
  if(added)warmPackLabels([...new Set([save.currentPack,...keys])]);
  renderPile();kickMini();
}
// how many of the floating pack are left, shown beside it
function renderPile(){
  const key=save.currentPack,total=shownCount(key),chip=byId('pileCount');
  chip.hidden=false;if(chip.textContent!=='×'+total)domI18n.text(chip,'×'+total);stage.classList.toggle('no-packs',total<1);
  if(pilotMode){
    const has=hasPack(),kind=packKind(key);
    byId('homePackSummary').hidden=!has;byId('homeEmpty').hidden=has;
    views.home.classList.toggle('pc-bag-empty',!has);
    byId('homePackName').textContent=kind.name;
    byId('homePackSpec').textContent=packCards(key)+' 张 · '+packScopeLines(kind).join(' · ')+' · 持有 ×'+total;
    mascotHome();
  }
  updateBatchButton();
}
function changePackArt(key,blend=false){
  if(pack3d.packKey===key)return;
  const source=pack3d.ok?pack3d.canvas:pack3d.fallback;
  let previous;
  if(blend&&!motion.matches&&source?.clientWidth&&typeof source.animate==='function'){
    if(pack3d.ok)drawPack3d(performance.now());
    previous=document.createElement('canvas');previous.className='pack-snapshot';previous.setAttribute('aria-hidden','true');
    previous.width=source.width;previous.height=source.height;
    previous.getContext('2d').drawImage(source,0,0);
    const geometry=getComputedStyle(source);
    for(const prop of ['left','top','width','height','filter'])previous.style[prop]=geometry[prop];
  }
  pack3d.packKey=key;paintPackTextures();
  if(pack3d.ok&&screen==='home'&&!stage.classList.contains('swapping'))drawPack3d(performance.now());
  if(previous){
    source.after(previous);
    const fade=previous.animate([{opacity:1},{opacity:0}],{duration:250,easing:'ease-in-out'});
    fade.finished.then(()=>previous.remove(),()=>previous.remove());
  }
  wakePack();
}
function syncCurrentPack(blend=false){
  if(!save.packs[save.currentPack]){const next=ownedPacks()[0]??BASIC_PACK;if(next!==save.currentPack){save.currentPack=next;storeSave();}} // the next pack in the tray takes the empty spot
  changePackArt(save.currentPack,blend);
  renderTray();scheduleSelectedPrint();
}
let swapping=false;
function setOwnedSelection(key){
  if(!shownCount(key)||opening||grip||swapping||chestBusy||progress>0)return false;
  const previous=save.currentPack;
  const recent=recentOwned(save.packs,[previous,...save.recentPacks],key);
  const next={...save,currentPack:key,recentPacks:recent};
  const park=save.pending&&save.pending.pack!==key;
  if(park){next.parked={...save.parked,[save.pending.pack]:save.pending};next.pending=null;}
  if(!storeSave(next))return false;
  if(park)pending=null;
  if(previous!==key){
    clearTimeout(warmTimer);
    setPrintWindow([]);
    notePrint(homePrintNote,'');
  }
  return true;
}
tray.addEventListener('click',event=>{
  if(suppressTrayClick&&event.detail>0){suppressTrayClick=false;return;}
  const item=event.target.closest('[data-pack]');
  if(!item||swapping||opening||grip||progress>0)return;
  const key=item.dataset.pack,old=save.currentPack,trayCanvas=item.querySelector('canvas');
  if(key===old||!setOwnedSelection(key))return;
  const landingCanvas=pilotMode?tray.querySelector(`[data-pack="${CSS.escape(old)}"] canvas`):trayCanvas;
  swapping=true;sfx('flip');
  const restoreCanvases=()=>{
    stage.classList.remove('swapping');trayCanvas.style.visibility='';
    if(landingCanvas)landingCanvas.style.visibility='';
  };
  try{
    const miniOf=canvas=>[...miniPack.items].find(m=>m.canvas===canvas)||{phase:0,roll:0};
    const fromMini=miniOf(trayCanvas),trayRect=trayCanvas.getBoundingClientRect();
    let committed=false;
    const replacePictures=(blend=false)=>{
      if(committed)return;
      if(!pilotMode){
        // The legacy tray only contains the other packs, so the clicked slot changes identity.
        item.dataset.pack=old;trayCanvas.dataset.mini=old;
        domI18n.text(item.querySelector('.tray-count'),packCountLabel(old));
        domI18n.attribute(item,'aria-label',packKind(old).name+' '+packCards(old)+'张');
        if(fromMini.canvas){
          fromMini.key=old;fromMini.drawnAt=null;
          const width=Math.round(trayCanvas.clientWidth*2);
          if(width)paintMini(fromMini,width);
        }
      }
      changePackArt(key,blend);
      if(pilotMode)renderTray();else renderPile();
      committed=true;
    };
    const finish=()=>{
      restoreCanvases();
      try{
        replacePictures();
        if(pack3d.ok&&screen==='home'&&!document.hidden)drawPack3d(performance.now());
      }finally{swapping=false;scheduleSelectedPrint();}
    };
    const railBox=tray.getBoundingClientRect(),landing=landingCanvas?.getBoundingClientRect();
    const visibleLanding=landing&&(!pilotMode||(landing.left>=railBox.left-1&&landing.right<=railBox.right+1));
    const flying=!motion.matches&&pack3d.ok&&visibleLanding&&runPackSwap({
      outKey:old,inKey:key,bigCanvas:pack3d.canvas,trayCanvas:landingCanvas,trayRect,fromMini,toMini:miniOf(landingCanvas),
      onStart:()=>{stage.classList.add('swapping');trayCanvas.style.visibility='hidden';landingCanvas.style.visibility='hidden';replacePictures();},
      onEnd:finish,
    });
    if(!flying){replacePictures(true);swapping=false;scheduleSelectedPrint();}
  }catch(e){
    console.warn('Pack selection interrupted',e);swap3d.finish?.();swapping=false;restoreCanvases();
    try{syncCurrentPack();}catch{}
  }
});
syncCurrentPack();updateMarketDot();
function inventoryRows(){
  return recentOwned(save.packs,save.recentPacks,save.currentPack).filter(key=>shownCount(key)>0)
    .map(key=>({key,count:shownCount(key),current:key===save.currentPack}));
}
function packRoutes(key,now=Date.now()){
  const kind=packKind(key),state=marketState(now),day=exchangeDay(now);
  const same=other=>kind.id===packKind(other).id&&(!kind.edition||other===key);
  const owned=inventoryRows().filter(r=>same(r.key));
  const sources=[];
  const add=(type,stock,label)=>sources.push({type,key:stock,label});
  if(kind.id==='acgnComplete'&&completionReady(save.completionReward,now))add('completion',key,'去领每日奖励');
  const theme=themeSupply(now);
  if(kind.id==='acgnDebut'&&!(state.debutReceipt?.hour>=supplyHour(now)))
    add('debut',debutSupply(now,kind.edition).key,'去领本小时新卡');
  if(kind.id==='acgnTheme'&&theme&&same(theme.key)&&!(state.themeReceipt?.day>=day))
    add('theme',theme.key,'去领当周主题');
  for(const [i,offer] of state.offers.entries()){
    if(same(offer)&&!state.claimed.includes(i))add('shelf',offer,'去领货架现货 · '+packCards(offer)+' 张');
  }
  for(const offer of state.exchange.offers){
    if(same(offer))add('exchange',offer,'去兑换 · '+exchangePrice(offer)+' 星屑');
  }
  let status;
  if(sources.length)status='当前有货';
  else if(kind.id==='acgnComplete')status=save.completionReward.claimed>=day?'今日已领 · 零点刷新':'今天拆 1 包后可领';
  else if(kind.id==='acgnDebut')status='本小时已领 · 下个整点刷新';
  else if(kind.id==='acgnTheme')status=theme&&same(theme.key)&&state.themeReceipt?.day===day?'今日已领 · 零点换新':'今日未供货';
  else if(kind.id==='acgn')status='初始卡包 · 升级宝箱可获得';
  else if(!Object.hasOwn(PACK_KINDS,kind.id))status='已停止发放';
  else{
    const next=new Date((shelfSlot(now)+1)*SHELF_INTERVAL+8*3600000).toISOString().slice(11,16);
    const taken=state.offers.some((k,i)=>same(k)&&state.claimed.includes(i));
    status=(taken?'本轮已领':'当前未上架')+' · '+next+' 货架刷新';
  }
  return {owned,sources,status};
}
function goToStock(type,key){
  if(dialog.open)dialog.close();
  if(screen!=='market')showMarket();
  if(screen!=='market')return;
  const available=packRoutes(key).sources.some(route=>route.type===type&&route.key===key);
  if(available&&type==='debut')supplyVolume=packKind(key).edition;
  renderMarket();
  if(!available){marketNotice('该包供应已变化，请查看当前货架。');return;}
  const fixed={completion:'marketDaily',debut:'supplyOffer',theme:'themeOffer'};
  const item=fixed[type]?byId(fixed[type]):type==='shelf'?
    byId('marketGrid').querySelector('[data-stock-key="'+CSS.escape(key)+'"]')?.closest('.offer'):
    byId('nepExchange').querySelector('[data-exchange="'+CSS.escape(key)+'"]');
  if(!item){marketNotice('货架已换新，请查看当前供应。');return;}
  item.classList.remove('pc-stock-focus');void item.offsetWidth;item.classList.add('pc-stock-focus');
  item.scrollIntoView({block:'center',behavior:motion.matches?'instant':'smooth'});
  item.tabIndex=-1;item.focus({preventScroll:true});
  setTimeout(()=>item.classList.remove('pc-stock-focus'),2500);
}
if(pilotMode){
  tray.setAttribute('role','group');
  byId('marketGuide').hidden=false;
  document.querySelector('.pc-shelf-heading').hidden=false;
  byId('emptyToMarket').addEventListener('click',showMarket);
  mountPilot({
    openDialog,closeDialog:()=>dialog.close(),packKind,eligibleWeights,eligibleCards,packRoutes,goToStock,
    currentOwned:()=>hasPack()?save.currentPack:null,
    selectOwned(key){
      if(!setOwnedSelection(key))return false;
      if(dialog.open)dialog.close();
      if(screen!=='home')prepareNext();
      syncCurrentPack(true);sfx('flip');pouch.focus({preventScroll:true});return true;
    },
  });
}

/* ---------- sharing: a card becomes a sealed code, and a picture that carries the same code ---------- */
const findGift = createGiftCatalog(pilotCards);
function isGifted(key) { return save.gifted.includes(key); }
const shareButton=byId('shareButton');
let sharePicture=null;
shareButton.addEventListener('click',async()=>{
  const entry=viewed?.card;
  if(!entry?.bgmId || !save.keys.includes(entry.id) || isGifted(entry.id) || shareButton.disabled)return;
  const code=giftCodeFor(entry);
  sharePicture=null;
  openDialog('分享角色卡',`<div class="gift-art-box" id="giftArtBox" aria-busy="true"><span role="status">正在生成分享图…</span></div>
    <p class="share-code">${code}</p><div class="share-actions"><button type="button" class="claim" data-share="save" disabled>保存图片</button><button type="button" class="claim" data-share="copy" data-code="${code}">复制礼物码</button></div>
    <p class="share-note">把图片或礼物码发给朋友，对方可以在「礼物」中领取，你仍保留这张卡。</p>`);
  trophyBump('shares');
  const box=byId('giftArtBox'),download=dialog.querySelector('[data-share="save"]');
  try {
    const picture=await giftPicture(entry,worksById.get(entry.works[0]).short,code);
    const image=new Image();
    image.className='share-picture';image.alt=entry.name+'的分享图';
    image.src=picture.toDataURL('image/png');
    await image.decode();
    if(!box.isConnected||!dialog.open)return;
    box.replaceChildren(image);sharePicture=picture;download.disabled=false;
  } catch {
    if(box.isConnected)box.textContent='分享图未能载入，可以复制下方礼物码。';
  } finally {box.setAttribute('aria-busy','false');}
});
async function copyText(text){
  try{await navigator.clipboard.writeText(text);return true;}catch{}
  const area=document.createElement('textarea');area.value=text;area.style.cssText='position:fixed;opacity:0';dialog.appendChild(area);area.select();
  let ok=false;try{ok=document.execCommand('copy');}catch{}area.remove();return ok;
}
// Inside Claude the page is sandboxed and may only save through the host; elsewhere the share sheet or a plain download works.
let hostDownloads=null;
try{window.claude?.use?.('downloads').then(d=>{hostDownloads=d;},()=>{});}catch{}
function savePicture(canvas,button){
  const failed=()=>{domI18n.text(button,'长按图片保存');};
  canvas.toBlob(async blob=>{
    if(!blob){failed();return;}
    if(hostDownloads){
      for(const data of [blob,canvas.toDataURL('image/png')]){try{await hostDownloads.save({filename:'card.png',data});return;}catch(e){if(/declin|cancel|abort/i.test(String(e?.code??e?.name??e?.message)))return;}}
    }
    try{
      const file=new File([blob],'角色赠礼.png',{type:'image/png'});
      if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}
    }catch(e){if(e?.name==='AbortError')return;}
    if(hostDownloads||window.self!==window.top){failed();return;} // a sandboxed frame silently drops plain downloads
    try{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='card.png';dialog.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);}catch{failed();}
  },'image/png');
}
// ---- gift ----
for(const [locale,[quota,limit]] of Object.entries({
  en:['Gifts claimed today: $1 / $2','Daily gift limit reached'],
  ja:['今日受け取ったギフト：$1 / $2','今日のギフト受け取り上限に達しました'],
  ko:['오늘 받은 선물: $1 / $2','오늘 받을 수 있는 선물을 모두 받았습니다'],
  es:['Regalos recibidos hoy: $1 / $2','Has alcanzado el límite diario de regalos'],
  pt:['Presentes resgatados hoje: $1 / $2','Você atingiu o limite diário de presentes'],
  fr:['Cadeaux reçus aujourd’hui : $1 / $2','Limite quotidienne de cadeaux atteinte'],
  de:['Heute erhaltene Geschenke: $1 / $2','Tägliches Geschenkelimit erreicht'],
  it:['Regali riscattati oggi: $1 / $2','Limite giornaliero di regali raggiunto'],
  ru:['Подарков получено сегодня: $1 / $2','Достигнут дневной лимит подарков'],
  ar:['الهدايا المستلمة اليوم: $1 / $2','بلغت الحد اليومي للهدايا'],
  hi:['आज लिए गए उपहार: $1 / $2','आज के उपहारों की सीमा पूरी हो गई'],
  id:['Hadiah yang diklaim hari ini: $1 / $2','Batas hadiah harian tercapai'],
  tr:['Bugün alınan hediyeler: $1 / $2','Günlük hediye sınırına ulaşıldı'],
  vi:['Quà đã nhận hôm nay: $1 / $2','Đã đạt giới hạn nhận quà hôm nay'],
  th:['ของขวัญที่รับวันนี้: $1 / $2','ถึงขีดจำกัดการรับของขวัญวันนี้แล้ว'],
})){
  I18N[locale].pats.giftQuota=quota;
  I18N[locale].words['今日礼物已领完']=limit;
}
const giftQuota=()=>`今日已领取 ${receivedToday(save,dayKey())} / ${giftDailyLimit} 份礼物`;
let giftPending=null;
function openGift(){
  if(!pilotMode || save.level.lv<giftUnlockLevel)return;
  giftPending=null;
  openDialog('礼物',`<label class="gift-lead" for="giftInput">粘贴朋友分享的礼物码，或从相册导入分享图。</label>
    <textarea class="gift-input" id="giftInput" rows="2" maxlength="150" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ACG1-…"></textarea>
    <div class="share-actions"><button type="button" class="archive-action" data-gift="photo">从相册导入</button><button type="button" class="claim" data-gift="claim">查看礼物</button></div>
    <p class="gift-quota" id="giftQuota">${giftQuota()}</p><p class="gift-message" id="giftMessage" role="status"></p>
    <button type="button" class="gift-to-binder" data-gift="binder">去图鉴选卡赠送 →</button><input type="file" id="giftFile" accept="image/*" hidden>`);
}
function redeemGift(text){
  const entry=findGift(text),issue=giftRefusal(save,entry,dayKey());
  byId('giftQuota').textContent=giftQuota();
  if(issue){byId('giftMessage').textContent=issue;return;}
  giftPending=entry;
  sfx('flip');
  openDialog('确认礼物',`<img class="gift-preview" alt="${safe(entry.name)}的卡片正面" ${printAttribute(pilotPrint(entry.id,'front',entry.printRevision))}><p class="gift-card-name"><b>${safe(entry.name)}</b><br>${safe(worksById.get(entry.works[0]).short)} · ${entry.rarity}</p>
    <button type="button" class="claim gift-confirm" data-gift="confirm">确认领取</button><p class="gift-quota">${giftQuota()}</p><p class="gift-message" id="giftMessage" role="status"></p>`,openGift);
}
async function confirmGift(button){
  const entry=giftPending;
  if(!entry || button.disabled)return;
  button.disabled=true;
  const commit=()=>{
    if(!dialog.open || !button.isConnected || giftPending!==entry)return;
    const day=dayKey(),issue=giftRefusal(save,entry,day);
    if(issue){byId('giftMessage').textContent=issue;return;}
    const tier=cardPerson(entry).tier;
    const next={...save,keys:[...save.keys,entry.id],gifted:[...save.gifted,entry.id],
      giftDay:{day,count:receivedToday(save,day)+1},
      level:{...save.level,tints:[...save.level.tints]},
      trophy:{...save.trophy,n:{...save.trophy.n,gifts:(save.trophy.n.gifts??0)+1}}};
    gainExp(tier,next);
    saveStorage.write(next);
    save=next;storageIssue=false;giftPending=null;
    chargeQueue.push(chargeItem(tier,'pack'));
    counters();dialog.close();revealQueue=[];renderPerson(loadCollectedPerson(entry.id),'gift',true);
    if(motion.matches)checkTrophies();
  };
  try {
    if(navigator.locks)await navigator.locks.request(STORE+'-gift',commit);
    else commit();
  } catch(error) {
    if(!button.isConnected)return;
    if(error.name==='InvalidStateError'){
      byId('giftMessage').innerHTML='存档已在其他页面更新。<button type="button" data-gift="reload">刷新存档</button>';
    }else{
      byId('giftMessage').textContent='礼物未保存，请重试。';
      button.disabled=false;
    }
  }
}
byId('giftButton').addEventListener('click',()=>{if(!navigationLocked()){sfx('nav');openGift();}});
dialog.addEventListener('click',event=>{
  const share=event.target.closest('[data-share]'),gift=event.target.closest('[data-gift]');
  if(share?.dataset.share==='copy')copyText(share.dataset.code).then(ok=>{domI18n.text(share,ok?'已复制':'复制失败');});
  if(share?.dataset.share==='save'&&sharePicture)savePicture(sharePicture,share);
  if(gift?.dataset.gift==='claim')redeemGift(byId('giftInput').value);
  if(gift?.dataset.gift==='photo'){
    byId('giftQuota').textContent=giftQuota();
    if(receivedToday(save,dayKey())>=giftDailyLimit){byId('giftMessage').textContent='今日礼物已领完';return;}
    byId('giftFile').click();
  }
  if(gift?.dataset.gift==='binder'){dialog.close();showWorks=false;binderFilter=false;binderPage=0;showBinder();}
  if(gift?.dataset.gift==='reload')location.reload();
  if(gift?.dataset.gift==='confirm')confirmGift(gift);
});
dialog.addEventListener('change',event=>{
  if(event.target.id!=='giftFile')return;
  const input=event.target,file=input.files?.[0];if(!file)return;
  const image=new Image(),url=URL.createObjectURL(file);
  input.value='';
  const active=()=>dialog.open&&byId('giftFile')===input;
  image.onload=()=>{
    URL.revokeObjectURL(url);
    if(!active())return;
    let code;
    try { code=readGiftPicture(image,findGift); } catch {}
    if(code)redeemGift(code);else domI18n.text(byId('giftMessage'),'无法识别');
  };
  image.onerror=()=>{URL.revokeObjectURL(url);if(active())domI18n.text(byId('giftMessage'),'无法识别');};
  image.src=url;
});

/* ---------- level: cards and trophies charge a ten-cell bar; every level improves the odds of the ordinary packs ---------- */
const levelRow=byId('levelRow'),levelBar=byId('levelBar'),levelNum=byId('levelNum');
domI18n.html(levelBar,'<i></i>'.repeat(LEVEL_CELLS));
save.level.tints??=[];
const levelShown={lv:save.level.lv,charge:save.level.charge,tints:save.level.tints.slice()};
const EXP_NAMES=['普通卡','稀有卡','超稀有卡','SSR卡','UR卡'];
const EXP_BASE=[['#9aa6ba'],['#2f7bff'],['#8b4dff'],['#ff9412'],['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7']];
// every rarity flies in many shades of its own colour
const EXP_SHADES=EXP_BASE.map(list=>list.flatMap(c=>[mixHex(c,'#ffffff',.5),mixHex(c,'#ffffff',.25),c,c,mixHex(c,'#000000',.18),mixHex(c,'#000000',.34)]));
const EXP_FILL=['linear-gradient(180deg,#e6ebf3,#aab4c6)','linear-gradient(180deg,#8cc0ff,#2f6fe0)','linear-gradient(180deg,#c9a3ff,#7a3fe0)','linear-gradient(180deg,#ffd27a,#f08a12)','linear-gradient(90deg,#ff3d7f,#ff9f0a,#f5c400,#18c98f,#2f9bff,#a855f7)'];
let chargeQueue=[],chargeBusy=false,chargeEpoch=0,activeChargeItems=[];
let fastTrophyItems=[],fastTrophyRunning=false,trophyUpgradePending=false,trophyFlushTimer=0;
const cellTimers=new Map();
function clearTint(cell){clearTimeout(cellTimers.get(cell));cellTimers.delete(cell);cell.style.background='';cell.classList.remove('tint','ur');}
const paintCell=(cell,tier)=>{cell.classList.toggle('ur',tier===4);cell.style.background=tier===4?'':EXP_FILL[tier];}; // rainbow cells take the UR look from the stylesheet
// the market opens at level 2 and gifts at level 3
function renderDock(){
  let changed=!renderDock.ready;
  byId('giftButton').hidden=!(pilotMode && levelShown.lv>=giftUnlockLevel);
  const marketButton=byId('marketButton'), marketAvailable=levelShown.lv>=2;
  if (marketButton.hidden===marketAvailable) {
    changed=true;
    if (marketAvailable&&renderDock.ready) marketButton.classList.add('unlock');
    marketButton.hidden=!marketAvailable;
  }
  if(changed){document.querySelector('.home-entries').style.gridTemplateColumns=`repeat(${3+Number(marketAvailable)},1fr)`;renderDock.ready=true;
    if(typeof fitDock==='function')requestAnimationFrame(fitDock);}

}
function barPosition(){
  return levelShown.charge * LEVEL_CELLS / levelCost(levelShown.lv,pilotMode);
}
function barIndex(position=barPosition()){
  return Math.min(LEVEL_CELLS-1,Math.max(0,Math.floor(position)));
}
function renderLevelCells(){
  const position=barPosition(), needed=levelCost(levelShown.lv,pilotMode);
  [...levelBar.children].forEach((cell,i)=>{
    const fill=Math.min(1,Math.max(0,position-i));
    cell.classList.toggle('on',fill>0);
    cell.style.clipPath=fill>0&&fill<1?`inset(0 ${(1-fill)*100}% 0 0 round 3px)`:'';
    if(cellTimers.has(cell))return;
    cell.classList.remove('tint');
    if(fill>0)paintCell(cell,levelShown.tints[Math.min(levelShown.charge-1,Math.floor((i+1)*needed/LEVEL_CELLS)-1)]??0);
    else{cell.style.background='';cell.classList.remove('ur');}
  });
  if(pilotMode){
    levelBar.setAttribute('aria-valuemax',needed);
    levelBar.setAttribute('aria-valuenow',levelShown.charge);
    levelBar.title=`经验 ${levelShown.charge} / ${needed}`;
  }
}
if(pilotMode){
  levelBar.removeAttribute('aria-hidden');
  levelBar.setAttribute('role','progressbar');
  levelBar.setAttribute('aria-label','升级经验');
}
function renderLevel(){
  renderDock();renderChest();updateBatchButton();
  if(renderLevel.lastLv!==levelShown.lv){renderLevel.lastLv=levelShown.lv;domI18n.text(levelNum,levelShown.lv+' 级');}
  renderLevelCells();
}
// The saved level advances when the award is earned. The bar animates it afterwards.
function gainExp(tier,state=save,xp=LEVEL_CHARGE[tier]??0){
  const before=state.level.lv;
  const levels=creditExperience(state.level,xp,tier,pilotMode);
  if(pilotMode&&levels)addPilotChestRewards(state,before,levels);
  state.chests=(state.chests??0)+levels;
}
const chargeItem=(tier,from,name,xp=LEVEL_CHARGE[tier])=>({tier,from,xp,label:(name??EXP_NAMES[tier])+' exp+'+xp});
function addCharge(tiers){for(const tier of tiers){gainExp(tier);chargeQueue.push(chargeItem(tier,'pack'));}}
function levelUpFx(){
  levelRow.classList.remove('up');void levelRow.offsetWidth;levelRow.classList.add('up');sfx('levelUp');
  const bar=levelBar.getBoundingClientRect(),num=levelNum.getBoundingClientRect(),cx=bar.x+bar.width/2,cy=bar.y+bar.height/2,gold=['#ffe9a6','#f6c84e','#ffffff','#8fe07a','#35b04f'];
  for(let i=0;i<LEVEL_CELLS;i++)emit(bar.x+bar.width*(i+.5)/LEVEL_CELLS,cy,7,{colors:gold,angle:-Math.PI/2,spread:Math.PI*1.2,speed:[90,360],life:[.6,1.3],size:[1.6,4],gravity:380,drag:1.6,delay:i*.018});
  ring(cx,cy,'#f6c84e',bar.width*.75,.8);ring(cx,cy,'#8fe07a',bar.width*1.1,1,.08);ring(num.x+num.width/2,num.y+num.height/2,'#ffe9a6',60,.7,.05);
  const splash=byId('levelSplash');domI18n.text(splash,levelShown.lv+' 级');splash.classList.remove('go');void splash.offsetWidth;splash.classList.add('go');
}
function levelUnit(tier){ // one cell lights in the colour of what filled it, and turns green a second later
  if(levelShown.charge>=levelCost(levelShown.lv,pilotMode)){levelShown.charge=0;levelShown.tints=[];levelShown.lv++;[...levelBar.children].forEach(clearTint);renderLevel();levelUpFx();}
  const cell=levelBar.children[barIndex()];levelShown.charge++;levelShown.tints.push(tier);renderLevelCells();
  clearTint(cell);cell.classList.add('on','tint');paintCell(cell,tier);
  cell.classList.remove('pop');void cell.offsetWidth;cell.classList.add('pop');
  cellTimers.set(cell,setTimeout(()=>{cellTimers.delete(cell);cell.classList.remove('tint');},1000)); // the glow fades, the colour stays
}
const CHARGE_T={burst:.42,gather:.34,hold:.26,depart:.42,fly:.5,gap:.5};
// card exp rises from the collection entry, trophy exp from the trophy entry
const expStack=[]; // one column of slots for both entries, so bubbles never overlap
function chargeSource(from){
  const r=byId(from==='pack'?'binderButton':'trophyButton').getBoundingClientRect();
  return {x:r.x+r.width/2,y:r.y+r.height/2,w:r.width,h:r.height,top:r.y};
}
function expBubble(item,src){ // a new bubble takes the lowest slot and lifts the ones before it
  const stack=expStack,el=document.createElement('div'),cut=item.label.lastIndexOf(' ');
  el.className='exp-tag t'+item.tier;domI18n.html(el,`<i></i><span>${item.label.slice(0,cut)}</span><b>${item.label.slice(cut+1)}</b>`);
  document.body.appendChild(el);
  const half=el.offsetWidth/2+8;el.style.left=Math.max(half,Math.min(innerWidth-half,src.x))+'px';el.style.top=(src.top-8)+'px';
  stack.unshift(el);stack.forEach((bubble,i)=>bubble.style.setProperty('--slot',i));
  void el.offsetWidth;el.classList.add('in');
  item.el=el;item.stack=stack;
}
function expBubbleGone(item,quick){
  const el=item.el;if(!el)return;item.el=null;
  const i=item.stack.indexOf(el);if(i>=0)item.stack.splice(i,1);
  if(quick){el.remove();return;}
  el.classList.add('out');setTimeout(()=>el.remove(),460);
}
// Trophy text stays above its entry for the same reading time as card EXP.
const trophyTextItems=new Set();
function showTrophyText(item,src){
  const label={tier:item.tier,label:item.label};
  expBubble(label,src);label.el.classList.add('trophy-exp-tag');
  trophyTextItems.add(label);
  label.timer=setTimeout(()=>{
    trophyTextItems.delete(label);expBubbleGone(label);
  },(CHARGE_T.burst+CHARGE_T.gather+CHARGE_T.hold+CHARGE_T.depart)*1000);
}
function clearTrophyText(){
  for(const label of trophyTextItems){clearTimeout(label.timer);expBubbleGone(label,true);}
  trophyTextItems.clear();
  document.querySelectorAll('.trophy-exp-tag').forEach(el=>el.remove());
}
// the bar on screen is the save minus the exp still waiting to fly in, so nothing is played twice
function shownFromSave(){
  const L=save.level;let lv=L.lv,charge=L.charge,tints=(L.tints??=[]).slice();
  const pending=[...chargeQueue,...activeChargeItems,...dockCharges,...fastTrophyItems].filter(item=>!item.credited);
  for(const item of pending.reverse())for(let n=Math.max(0,item.xp-(item.filled??0));n>0;n--){if(charge===0){if(lv<=1)break;lv--;charge=levelCost(lv,pilotMode);tints=Array(charge).fill(0);}charge--;tints.pop();}
  levelShown.lv=lv;levelShown.charge=charge;levelShown.tints=tints;
}
// Trophy rewards are saved by gainExp once. Their fast visuals never block card exp.
function announceTrophyUpgrade(){
  if(!trophyUpgradePending||screen!=='home'||opening||grip)return;
  trophyUpgradePending=false;
  const before=levelShown.lv;
  // A trophy crossed a saved level boundary. Earlier earned card exp may still be in flight:
  // settle those units now as part of the same level, but let their original visuals finish.
  for(const item of [...chargeQueue,...activeChargeItems,...dockCharges,...fastTrophyItems]){
    item.credited=true;item.filled=item.xp;
  }
  clearTimeout(levelSoon);levelSoon=null;
  for(const cell of levelBar.children)clearTint(cell);
  shownFromSave();renderLevel();
  if(levelShown.lv>before){
    levelFrom=levelFrom===null?before:Math.min(levelFrom,before);
    levelUpFx();levelUpDialog();levelFrom=levelShown.lv;
  }else if(levelFrom!==null){levelUpDialog();}
}
function flushTrophyExp(){
  if(screen!=='home'||opening||batchOpening||typeof dockCharges==='undefined')return;
  if(!dockCharges.length&&!trophyUpgradePending)return;
  if(grip){if(!trophyFlushTimer)trophyFlushTimer=setTimeout(()=>{trophyFlushTimer=0;flushTrophyExp();},80);return;}
  clearTimeout(trophyFlushTimer);trophyFlushTimer=0;
  announceTrophyUpgrade();
  if(!dockCharges.length)return;
  const exp=dockCharges.splice(0);
  if(motion.matches){const before=levelShown.lv;shownFromSave();renderLevel();if(levelShown.lv>before){levelFrom??=before;levelUpFx();levelUpDialog();}return;}
  const now=performance.now(),src=chargeSource('dock');
  for(const item of exp){
    const units=item.xp,count=Math.min(mobileRender?28:54,18+units*2),shades=EXP_SHADES[item.tier];
    item.start=now;item.filled=item.credited?units:0;item.arrived=0;
    item.parts=Array.from({length:count},(_,i)=>({sx:src.x+(Math.random()-.5)*src.w*.35,sy:src.y+(Math.random()-.5)*8,leave:CHARGE_T.depart*.5*i/count,bend:(Math.random()-.5)*110,size:(1.8+Math.random()*2.4)*(item.tier>=3?1.2:1),color:shades[Math.floor(Math.random()*shades.length)],star:i%3===0,hist:[],done:false}));
    showTrophyText(item,src);
    fastTrophyItems.push(item);
  }
  if(fastTrophyRunning)return;
  fastTrophyRunning=true;
  fxHooks.push(()=>{
    if(screen!=='home'){
      for(const item of fastTrophyItems)expBubbleGone(item,true);fastTrophyItems=[];fastTrophyRunning=false;shownFromSave();renderLevel();return false;
    }
    const time=performance.now();
    for(const item of fastTrophyItems){
      const t=(time-item.start)/1000,units=item.xp;
      const cell=levelBar.children[barIndex(barPosition()>=LEVEL_CELLS?0:barPosition())].getBoundingClientRect(),tx=cell.x+cell.width/2,ty=cell.y+cell.height/2;
      for(const p of item.parts){
        if(p.done||t<p.leave)continue;
        const k=Math.min(1,(t-p.leave)/(CHARGE_T.fly*.5)),e=easeInOut(k),u=1-e;
        const cx=(p.sx+tx)/2+p.bend,cy=Math.min(p.sy,ty)-60-Math.abs(p.bend)*.3;
        const x=u*u*p.sx+2*u*e*cx+e*e*tx,y=u*u*p.sy+2*u*e*cy+e*e*ty,size=p.size*(1-.5*e);
        if(k>=1){p.done=true;item.arrived++;continue;}
        p.hist.push(x,y);if(p.hist.length>8)p.hist.splice(0,2);
        for(let h=0;h<p.hist.length-2;h+=2){const f=(h/2+1)/(p.hist.length/2);mote(p.hist[h],p.hist[h+1],size*f*.7,p.color,f*.35,false);}
        mote(x,y,size,p.color,Math.min(1,k*8),p.star);
      }
      const due=Math.floor(item.arrived/item.parts.length*units+1e-6);
      while(item.filled<due){item.filled++;levelUnit(item.tier);sfx('cell',barIndex(Math.ceil(barPosition())-1));}
      item.done=item.arrived>=item.parts.length;
    }
    fastTrophyItems=fastTrophyItems.filter(item=>!item.done);
    if(fastTrophyItems.length)return true;
    fastTrophyRunning=false;
    const before=levelShown.lv;shownFromSave();renderLevel();
    if(levelShown.lv>before){levelFrom??=before;levelUpFx();levelUpDialog();}
    return false;
  });
  startFx();
}
function playCharge(){
  if(batchOpening||screen==='result'&&resultSource==='batch')return;
  flushTrophyExp();
  if(chargeBusy||opening)return; // a pack being torn: the exp waits until the player is back home
  if(!chargeQueue.length){if((levelFrom!==null||deferredLevelFrom!==null)&&levelDialog.hidden)levelUpDialog();return;}
  levelFrom??=levelShown.lv;
  const settle=()=>{shownFromSave();renderLevel();checkTrophies();};
  if(motion.matches||screen!=='home'){chargeQueue=[];settle();levelUpDialog();return;}
  chargeBusy=true;const epoch=++chargeEpoch;
  if(save.level.lv>levelShown.lv)blockForLevel(true); // a level-up is coming: hold the player still until its window is closed
  const T=CHARGE_T,streamAt=T.burst+T.gather+T.hold,items=[];activeChargeItems=items;let clock=0;
  const take=()=>{const gap=chargeQueue.length>=3?T.gap*.35:T.gap; // a pile of exp at once (several trophies) streams in quicker
    while(chargeQueue.length){const item=chargeQueue.shift();items.push({...item,start:Math.max(clock,items.length?last(items).start+gap:0),parts:null,done:false,filled:item.credited?item.xp:0,arrived:0});}};
  const finish=()=>{if(epoch!==chargeEpoch)return;for(const item of items)expBubbleGone(item,true);activeChargeItems=[];chargeBusy=false;settle();if(chargeQueue.length)playCharge();else levelUpDialog();};
  let lastFrameAt=performance.now();
  try{take();}catch(error){
    console.warn('Experience animation interrupted',error);
    recoverChargeFx();
    return;
  }
  fxHooks.push(()=>{
    if(epoch!==chargeEpoch)return false;
    const now=performance.now(),dt=Math.min(.1,(now-lastFrameAt)/1000);lastFrameAt=now; // real time, so a slow phone does not play it in slow motion
    clock+=dt;take();
    if(screen!=='home'){for(const item of items)expBubbleGone(item,true);activeChargeItems=[];chargeQueue=[];chargeBusy=false;settle();blockForLevel(false);return false;}
    const tipCell=levelBar.children[barIndex(barPosition()>=LEVEL_CELLS?0:barPosition())].getBoundingClientRect();
    const tx=tipCell.x+tipCell.width/2,ty=tipCell.y+tipCell.height/2; // particles home in on the live tip of the bar
    for(const item of items){
      const t=clock-item.start;if(t<0||item.done)continue;
      if(!item.parts){ // born: a burst out of the entry, and its bubble above it
        const src=chargeSource(item.from),units=item.xp,count=Math.min(54,18+units*2),shades=EXP_SHADES[item.tier];
        item.parts=Array.from({length:count},(_,i)=>{const ang=-Math.PI/2+(Math.random()-.5)*2.4;return {sx:src.x+(Math.random()-.5)*src.w*.4,sy:src.y,vx:Math.cos(ang),vy:Math.sin(ang),reach:40+Math.random()*60,
          spin:(Math.random()<.5?-1:1)*(1.2+Math.random()*1.4),phase:Math.random()*TAU,orbit:.75+Math.random()*.55,
          size:(1.8+Math.random()*2.4)*(item.tier>=3?1.2:1),color:shades[Math.floor(Math.random()*shades.length)],star:i%3===0,
          leave:streamAt+T.depart*(i/count)+Math.random()*.05,bend:(Math.random()-.5)*120,hist:[],done:false};});
        item.count=count;
        expBubble(item,src);
      }
      const tag=item.el?.getBoundingClientRect();if(tag){item.gx=tag.x+tag.width/2;item.gy=tag.y+tag.height/2;item.gw=tag.width*.56;}
      if(t>=streamAt&&item.el&&!item.el.classList.contains('drain'))item.el.classList.add('drain');
      const gw=item.gw??50;
      for(const p of item.parts){
        if(p.done)continue;
        // 1 burst up and out, 2 settle into a ring around the bubble, 3 stream into the bar one after another
        const k1=Math.min(1,t/T.burst),e1=1-Math.pow(1-k1,3);
        const ax=p.sx+p.vx*p.reach*e1,ay=p.sy+p.vy*p.reach*e1;
        const ao=p.phase+t*p.spin*2.2,bx=item.gx+Math.cos(ao)*gw*p.orbit,by=item.gy+Math.sin(ao)*14*p.orbit;
        let x=ax,y=ay,size=p.size,alpha=Math.min(1,t*8);
        if(t>T.burst){const k2=Math.min(1,(t-T.burst)/T.gather),e2=k2*k2*(3-2*k2);x=ax+(bx-ax)*e2;y=ay+(by-ay)*e2;}
        if(t>p.leave){
          if(p.fx===undefined){p.fx=x;p.fy=y;}
          const k3=Math.min(1,(t-p.leave)/T.fly),e3=k3<.5?4*k3*k3*k3:1-Math.pow(-2*k3+2,3)/2;
          const cx=(p.fx+tx)/2+p.bend,cy=Math.min(p.fy,ty)-60-Math.abs(p.bend)*.3; // a curved path, a little different for each mote
          const u=1-e3;x=u*u*p.fx+2*u*e3*cx+e3*e3*tx;y=u*u*p.fy+2*u*e3*cy+e3*e3*ty;size=p.size*(1-.5*e3);
          if(k3>=1){p.done=true;item.arrived++;continue;}
        }
        p.hist.push(x,y);if(p.hist.length>10)p.hist.splice(0,2);
        for(let h=0;h<p.hist.length-2;h+=2){const f=(h/2+1)/(p.hist.length/2);mote(p.hist[h],p.hist[h+1],size*f*.7,p.color,alpha*f*.35,false);}
        mote(x,y,size,p.color,alpha*(.85+.15*Math.sin(clock*10+p.phase)),p.star);
      }
      // the bar fills as the stream lands, one cell per share of the motes
      const units=item.xp,due=Math.floor(item.arrived/item.count*units+1e-6);
      while(item.filled<Math.min(units,due)){item.filled++;levelUnit(item.tier);sfx('cell',barIndex(Math.ceil(barPosition())-1));
        const c=levelBar.children[barIndex(Math.ceil(barPosition())-1)].getBoundingClientRect();
        emit(c.x+c.width/2,c.y+c.height/2,6,{colors:EXP_SHADES[item.tier],spread:TAU,speed:[40,140],life:[.25,.5],size:[1,2.4],gravity:40,drag:3});}
      if(item.el&&item.parts.every(p=>p.done||p.fx!==undefined))expBubbleGone(item); // the bubble fades once its last mote has left
      if(item.arrived>=item.count){while(item.filled<units){item.filled++;levelUnit(item.tier);}item.done=true;expBubbleGone(item);}
    }
    // the bar is full: the level-up and its window come at once, without waiting for the rest of the exp
    if(levelShown.charge>=levelCost(levelShown.lv,pilotMode)&&save.level.lv>levelShown.lv&&!levelSoon)levelSoon=setTimeout(()=>{
      levelSoon=null;if(screen!=='home'||levelShown.charge<levelCost(levelShown.lv,pilotMode))return;
      levelShown.charge=0;levelShown.tints=[];levelShown.lv++;[...levelBar.children].forEach(clearTint);renderLevel();levelUpFx();
      levelFrom??=levelShown.lv-1;levelUpDialog();levelFrom=levelShown.lv;
    },250);
    if(items.length&&items.every(item=>item.done)&&!chargeQueue.length){setTimeout(finish,1050);return false;}
  });
  startFx();
}
// while a level-up plays out, nothing else on the page can be touched
function blockForLevel(on){byId('levelBlock').hidden=true;} // only the visible upgrade window may intercept input
function recoverChargeFx(){
  clearTrophyText();
  if(!chargeBusy&&!fastTrophyRunning)return;
  fastTrophyItems=[];fastTrophyRunning=false;
  ++chargeEpoch;chargeBusy=false;chargeQueue=[];activeChargeItems=[];
  clearTimeout(levelSoon);levelSoon=null;
  for(const el of expStack)el.remove();expStack.length=0;
  document.querySelectorAll('.exp-tag').forEach(el=>el.remove());
  blockForLevel(false);
  try{shownFromSave();renderLevel();checkTrophies();levelUpDialog();}catch(e){console.warn('Level visual recovery interrupted',e);}
}
function oddsPct(weights,i){
  const p=100*weights[i]/weights.reduce((a,b)=>a+b,0);
  const rounded=p.toFixed(4);
  return p>0&&rounded==='0.0000'?'&lt;0.0001%':rounded+'%';
}
// the level-up window: where the player was, where they are, and what each rarity's odds became
let levelFrom=null,levelSoon=null,levelDialogFrom=null,levelDialogTo=null,deferredLevelFrom=null;
const levelDialog=byId('levelDialog');
function levelUpDialog(){
  if(dialog.open){
    if(levelFrom!==null)deferredLevelFrom=Math.min(deferredLevelFrom??levelFrom,levelFrom);
    return;
  }
  if(screen!=='home'||opening||grip){blockForLevel(false);return;} // shown the next time the player is home
  if(deferredLevelFrom!==null){levelFrom=Math.min(levelFrom??deferredLevelFrom,deferredLevelFrom);deferredLevelFrom=null;}
  const open=!levelDialog.hidden&&levelDialogFrom!==null,from=open?levelDialogFrom:levelFrom,to=levelShown.lv;levelFrom=null;
  if(from===null||to<=from){if(!open)blockForLevel(false);return;}
  if(open&&to===levelDialogTo)return; // already showing this
  levelDialogFrom=from;levelDialogTo=to;
  domI18n.html(byId('levelDialogBody'),`<div class="lu-rays" aria-hidden="true"></div>
    <p class="lu-title">升级</p>
    <div class="lu-levels"><span class="lu-old">${from}</span><svg viewBox="0 0 40 16" aria-hidden="true"><path d="M2 8h30M26 2l8 6-8 6" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="lu-new">${to}</span><i>级</i></div>
    <p class="nep-level-reward">获得 ${number(to - from)} 个升级宝箱</p>
    <button type="button" class="lu-ok" id="levelDialogOk">太棒了！</button>`);
  if(!open){levelDialog.hidden=false;void levelDialog.offsetWidth;levelDialog.classList.add('in');sfx('levelParty');}
  byId('levelDialogOk').focus({preventScroll:true});
}
dialog.addEventListener('close',()=>{if(deferredLevelFrom!==null)levelUpDialog();});
levelDialog.addEventListener('click',event=>{
  if(!event.target.closest('#levelDialogOk')&&event.target.closest('#levelDialogBody'))return;
  sfx('nav');levelDialogFrom=levelDialogTo=null;levelDialog.classList.remove('in');levelDialog.hidden=true;blockForLevel(false);
  if(mascot?.say('levelUp',{kind:'shout',sfx:'sfxLevel',clip:'surprise'}))mascotChestSaid=chestShown();
});
function showOdds(){
  const key=save.currentPack,kind=packKind(key);
  const slots=kind.id==='acgnDebut'?['本期 '+kind.volume+'新卡位','另外两个全池位']:['当前单张概率'];
  const odds=slots.map((label,slot)=>{
    const weights=packOdds(key,save.level,slot);
    return `<p class="odds-sub">${safe(kind.name)} · ${label}</p><div class="odds">${RARITIES.map((r,i)=>`<div class="odds-row"><span class="rarity ${r.key}">${r.key}</span><b>${oddsPct(weights,i)}</b></div>`).join('')}</div>`;
  }).join('');
  const note=kind.id==='acgnComplete'?'第一张先抽档位，再优先从同档未收录卡中抽取。该档已集齐时按同档常规抽取。':'同一档内均匀抽取。稀有卡加成可能随进度变化。';
  sfx('nav');openDialog('抽卡几率',odds+'<p class="odds-note">'+note+'</p>');
}
byId('levelInfo').addEventListener('click',showOdds);
renderLevel();

/* ---------- level chests ---------- */
var levelChest=byId('levelChest'),chestBadge=byId('chestBadge'),chestSeen=null,chestBusy=false,chestUnlaunched=0;
// the chest counts the levels the bar has shown, not the ones still flying in
const chestShown=()=>Math.max(0,(save.chests??0)-Math.max(0,save.level.lv-levelShown.lv));
function renderChest(){
  if(!levelChest)return;
  const n=chestShown()+(chestUnlaunched||0);
  if(n===chestSeen)return;
  levelChest.classList.toggle('has',n>0);chestBadge.hidden=!n;domI18n.text(chestBadge,n);
  if(chestSeen!==null&&n>chestSeen){levelChest.classList.remove('got');void levelChest.offsetWidth;levelChest.classList.add('got');setTimeout(()=>levelChest.classList.remove('got'),620);}
  chestSeen=n;
}
// the pack rises out of the chest, spins, and flies down to where it will wait; several can be in the air at once
const chestFx={layer:null,flights:[],raf:0,queue:[],timer:0,nextAt:0};
const CHEST_T=1700,CHEST_GAP=500,CHEST_PACK_GAP=160;
const chestTier=key=>key===BASIC_PACK?0:SHELF_TIER[shelfOf(key)]??0;
function chestLayer(){
  if(chestFx.layer===null){try{chestFx.layer=swapLayer(true)||false;}catch(e){chestFx.layer=false;}}
  return chestFx.layer||null;
}
// Each flight owns exactly two textures, released as soon as that flight lands.
function chestTex(L,f){
  if(!f.tex){const gl=L.gl;f.tex=[];try{packLabelPair(f.key).forEach((c,i)=>{const t=gl.createTexture();if(!t)throw new Error('Chest texture unavailable');f.tex.push(t);gl.activeTexture(gl.TEXTURE0+i);uploadPackTexture(gl,t,c);});}catch(e){chestReleaseTex(f);throw e;}}
  return f.tex;
}
function chestReleaseTex(f){const L=chestFx.layer;if(f.tex&&L){const gl=L.gl;for(let i=0;i<f.tex.length;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,null);gl.deleteTexture(f.tex[i]);}}f.tex=null;}
function chestResetTex(){for(const f of chestFx.flights)chestReleaseTex(f);}
function chestWithFx(f,fn){const previous=chestEffectOwner;chestEffectOwner=f;try{return fn();}finally{chestEffectOwner=previous;}}
function chestReleaseFlight(f){chestReleaseTex(f);f.halo?.remove();f.img?.remove();f.halo=f.img=null;particles=particles.filter(p=>p.owner!==f);rings=rings.filter(r=>r.owner!==f);}
function chestHideLayer(){const L=chestFx.layer;if(L){L.canvas.hidden=true;L.canvas.width=L.canvas.height=1;}}
function chestDraw(L,rect,aspect,pose,f){
  const {gl,u,canvas}=L,dpr=canvas.width/innerWidth,pair=chestTex(L,f),key=f.key;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,pair[0]);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,pair[1]);
  const {yaw,pitch,roll}=pose,cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.viewport(Math.round(rect.x*dpr),Math.round(canvas.height-(rect.y+rect.h)*dpr),Math.max(1,Math.round(rect.w*dpr)),Math.max(1,Math.round(rect.h*dpr)));
  gl.uniformMatrix3fv(u.uM,false,[cy*cz+sy*sx*sz,cx*sz,-sy*cz+cy*sx*sz,-cy*sz+sy*sx*cz,cx*cz,sy*sz+cy*sx*cz,sy*cx,-sx,cy*cx]);
  gl.uniform1f(u.uAspect,aspect);gl.uniform1f(u.uTear,0);gl.uniform1f(u.uKappa,.55);gl.uniform1f(u.uScale,pose.scale);gl.uniform1f(u.uTime,pose.time);
  gl.uniform3f(u.uGlow,0,0,0);gl.uniform1f(u.uPass,0);gl.uniform1f(u.uFly,0);gl.uniform1f(u.uAlpha,1);gl.uniform1f(u.uSpin,packSpin(key));
  gl.drawArrays(gl.TRIANGLES,0,6*44*72*2);
}
// where a pack lands: the floating pack when it is the one on show, otherwise its tray slot
function chestTarget(key){
  if(key!==save.currentPack){
    const canvas=tray.querySelector(`[data-pack="${CSS.escape(key)}"] canvas`);
    if(canvas){
      const r=canvas.getBoundingClientRect(),mini=[...miniPack.items].find(m=>m.canvas===canvas)||{phase:0,roll:0};
      const bounds=tray.getBoundingClientRect();
      const x=pilotMode?Math.max(bounds.left,Math.min(r.x,bounds.right-r.width)):r.x;
      return {rect:{x,y:r.y,w:r.width,h:r.height},pose:t=>miniPose(t,mini,0),slot:canvas.closest('[data-pack]')};
    }
  }
  const r=pack3d.canvas.getBoundingClientRect();return {rect:{x:r.x,y:r.y,w:r.width,h:r.height},pose:t=>bigPose(t),big:true};
}
const lerpBox=(a,b,e)=>({x:a.x+(b.x-a.x)*e,y:a.y+(b.y-a.y)*e,w:a.w+(b.w-a.w)*e,h:a.h+(b.h-a.h)*e});
const chestEase=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,chestOut=x=>1-Math.pow(1-x,3);
function chestBurst(x,y,tier,big){ // blue and better packs make more of a show
  const colors=DOT_COLORS[tier];
  if(!tier){emit(x,y,big?18:14,{colors,spread:TAU,speed:[30,150],life:[.4,.9],size:[1,2.6],gravity:120,drag:2});return;}
  const k=big?1:.7;
  emit(x,y,Math.round((30+tier*28)*k),{colors,spread:TAU,speed:[60,220+tier*90],life:[.6,1.1+tier*.25],size:[1.2,3+tier*.5],gravity:60,drag:1.8});
  ripples(x,y,TIER_COLORS[tier],1+tier,(70+tier*40)*k,1+tier*.15,.12);
  if(tier>=3)emit(x,y,Math.round(40*k),{colors:['#fff6d0','#ffe9a6','#ffffff'],spread:TAU,speed:[160,420],life:[.4,.8],size:[.8,2],gravity:0,drag:2.6});
}
function chestLoop(now){
  try{chestLoopFrame(now);}catch(e){console.warn('Chest animation interrupted',e);cancelChestFlights();}
}
function chestLoopFrame(now){
  chestFx.raf=0;const L=chestFx.layer||null,t=now/1000;
  if(document.hidden||screen!=='home'||(L&&L.gl.isContextLost())){cancelChestFlights();return;}
  if(L){const {gl,canvas}=L;gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);}
  for(const f of chestFx.flights.slice()){
    const p=chestFly.forceP??Math.min(1,Math.max(0,(now-f.start)/CHEST_T)),to=chestTarget(f.key),goal=to.pose(t);
    if(p>=1){chestFx.flights.splice(chestFx.flights.indexOf(f),1);chestReleaseFlight(f);chestLand(f.key,to,f.tier);continue;}
    let r,aspect=.75;
    if(p<.32)r=lerpBox(f.from,f.mid,chestOut(p/.32));
    else if(p<.5){r={...f.mid,y:f.mid.y-Math.sin((p-.32)/.18*Math.PI)*6};if(!f.peak){f.peak=true;if(f.tier){chestWithFx(f,()=>chestBurst(r.x+r.w/2,r.y+r.h/2,f.tier,true));sfx('reveal',Math.min(4,f.tier+1));if(f.tier>=3){flash.className='flash '+RARITIES[3].key;void flash.offsetWidth;flash.classList.add('go');}}}}
    else{const e=chestEase((p-.5)/.5);r=lerpBox(f.mid,to.rect,e);r.x+=Math.sin(Math.PI*e)*Math.min(70,innerWidth*.15)*f.side;aspect=.75+(to.rect.w/to.rect.h-.75)*e;}
    const k=Math.max(0,(p-.5)/.5);
    if(f.halo){const s=r.w*(1.9+f.tier*.25)*(p<.5?Math.min(1,p/.3):1-.55*k);f.halo.style.transform=`translate(${r.x+r.w/2-s/2}px,${r.y+r.h/2-s/2}px)`;f.halo.style.width=f.halo.style.height=s+'px';}
    if(f.img){const scale=.82+.18*Math.abs(Math.cos(TAU*chestOut(p)));f.img.style.width=r.w+'px';f.img.style.height=r.h+'px';f.img.style.transform=`translate(${r.x}px,${r.y}px) scaleX(${scale}) rotate(${Math.sin(p*Math.PI)*10*f.side}deg)`;}else if(L){try{chestDraw(L,r,aspect,{yaw:goal.yaw*p+TAU*3*chestOut(p),pitch:goal.pitch*k,roll:goal.roll*k,scale:1.32+(goal.scale-1.32)*k,time:goal.time},f);}catch(e){chestReleaseTex(f);const img=document.createElement('img');img.className='chest-flight';img.alt='';img.src=packThumb(f.key);document.body.appendChild(img);f.img=img;}}
    if(f.tier&&Math.random()<.35+f.tier*.2)chestWithFx(f,()=>emit(r.x+r.w/2,r.y+r.h*.5,1+f.tier,{colors:DOT_COLORS[f.tier],spread:TAU,speed:[10,60],life:[.4,.9],size:[1,2.4+f.tier*.4],gravity:-20,drag:2,jitter:r.w*.3}));
  }
  if(L){if(chestFx.flights.length)L.canvas.hidden=false;else chestHideLayer();}
  if(chestFx.flights.length)chestFx.raf=requestAnimationFrame(chestLoop);
  else chestIdle();
}
function chestLand(key,to,tier){
  chestIncoming[key]=Math.max(0,(chestIncoming[key]??0)-1);
  if(to.slot){const c=to.slot.querySelector('.tray-count');domI18n.text(c,packCountLabel(key));to.slot.style.visibility='';to.slot.classList.remove('landed');void to.slot.offsetWidth;to.slot.classList.add('landed');}
  else{if(pack3d.packKey!==save.currentPack)syncCurrentPack();else renderPile();}
  chestBurst(to.rect.x+to.rect.w/2,to.rect.y+to.rect.h/2,tier,!!to.big);
  sfx('flip');
}
function setChestLock(on){chestBusy=on;document.body.classList.toggle('chest-collecting',on);if(on)levelChest.setAttribute('aria-busy','true');else levelChest.removeAttribute('aria-busy');}
function chestIdle(){if(chestFx.flights.length||chestFx.queue.length||chestFx.timer)return;chestFx.nextAt=0;chestUnlaunched=0;if(chestBusy){setChestLock(false);renderChest();}}
// Keep consecutive packs from the same chest together.
function chestSchedule(){
  if(chestFx.timer||!chestFx.queue.length)return;
  const next=chestFx.queue[0],at=Math.max(next.earliest,chestFx.nextAt),wait=at-performance.now();
  if(wait>0){chestFx.timer=setTimeout(()=>{chestFx.timer=0;chestSchedule();},Math.ceil(wait));return;}
  chestFx.queue.shift();
  if(next.startsChest)chestUnlaunched=Math.max(0,chestUnlaunched-1);
  try{renderChest();chestLaunch(next.key);}
  catch(e){console.warn('Chest launch interrupted',e);cancelChestFlights();return;}
  chestFx.nextAt=performance.now()+(chestFx.queue[0]?.startsChest?CHEST_GAP:CHEST_PACK_GAP);
  chestSchedule();chestIdle();
}
function cancelChestFlights(){
  if(!chestBusy&&!chestFx.flights.length&&!chestFx.queue.length)return;
  if(chestFx.raf)cancelAnimationFrame(chestFx.raf);chestFx.raf=0;
  clearTimeout(chestFx.timer);chestFx.timer=0;chestFx.nextAt=0;
  for(const f of chestFx.flights)chestReleaseFlight(f);chestFx.flights.length=0;chestFx.queue.length=0;
  chestHideLayer();
  clearTimeout(chestLaunch.lid);levelChest.classList.remove('pop');chestIncoming={};chestUnlaunched=0;setChestLock(false);
  // All accepted rewards were already committed to the existing save before animation.
  renderTray();renderPile();renderChest();
}
function chestLaunch(key){
  if(screen!=='home'){chestIncoming[key]=Math.max(0,(chestIncoming[key]??0)-1);renderTray();renderPile();chestIdle();return;}
  const tier=chestTier(key),cr=levelChest.getBoundingClientRect(),cx=cr.x+cr.width/2,from={x:cx-11,y:cr.y+2,w:22,h:29};
  levelChest.classList.remove('pop');void levelChest.offsetWidth;levelChest.classList.add('pop');clearTimeout(chestLaunch.lid);chestLaunch.lid=setTimeout(()=>levelChest.classList.remove('pop'),500);
  sfx('claim');
  const flight={key,tier,halo:null,img:null,tex:null,start:performance.now(),from};
  chestWithFx(flight,()=>{emit(cx,cr.y+cr.height*.4,20+tier*14,{colors:DOT_COLORS[tier],angle:-Math.PI/2,spread:1.6,speed:[60,240+tier*60],life:[.5,1.1],size:[1.2,3.2],gravity:260,drag:1.8});
  if(tier)ripples(cx,cr.y+cr.height/2,TIER_COLORS[tier],tier,30+tier*12,.6,.1);});
  if(key!==save.currentPack&&!tray.querySelector(`[data-pack="${CSS.escape(key)}"]`))renderTray(); // a new kind gets its (still empty) slot now
  const L=motion.matches?null:chestLayer();
  if(motion.matches){chestReleaseFlight(flight);chestLand(key,chestTarget(key),tier);chestIdle();return;}
  if(L){const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(innerWidth*dpr),h=Math.round(innerHeight*dpr);if(L.canvas.width!==w||L.canvas.height!==h){L.canvas.width=w;L.canvas.height=h;}L.canvas.style.filter=swapShadow(1);L.canvas.hidden=false;}
  let img=null;if(!L){img=document.createElement('img');img.className='chest-flight';img.alt='';img.src=packThumb(key);document.body.appendChild(img);}
  const n=chestFx.flights.length,mw=Math.min(170,innerWidth*.44),off=(n%3-1)*mw*.35; // packs in the air at once spread out a little
  let halo=null;if(tier){halo=document.createElement('i');halo.className='chest-halo t'+tier;document.body.appendChild(halo);}
  Object.assign(flight,{halo,img,start:performance.now(),mid:{x:innerWidth/2-mw/2+off,y:from.y+from.h+18+(n%2)*12,w:mw,h:mw/.75},side:n%2?-1:1});
  chestFx.flights.push(flight);
  if(!chestFx.raf)chestFx.raf=requestAnimationFrame(chestLoop);
}
function chestFly(){} // chestFly.forceP freezes every flight at one moment, for screenshots
function openChest(){
  if(chestBusy||chestShown()<1||screen!=='home'||opening||grip||swapping||dialog.open||!levelDialog.hidden)return;
  const count=chestShown(),requestedAt=performance.now();
  const next={...save,packs:{...save.packs},chests:save.chests-count};
  const groups=pilotMode
    ? takePilotChestRewards(save.chests,save.chestRewards,count)
    : {groups:[{count,packs:1,oldOdds:true}]};
  if(pilotMode)next.chestRewards=groups.remaining;
  const queue=[];
  for(const group of groups.groups){
    for(let i=0;i<group.count;i++) for(let j=0;j<group.packs;j++){
      const key=rollChestPack(BASIC_PACK,shelfKinds,PACK_KINDS,group.oldOdds);
      next.packs[key]=(next.packs[key]??0)+1;
      queue.push({key,earliest:requestedAt,startsChest:j===0});
    }
  }
  // Commit the full batch before starting the animation.
  if(!storeSave(next))return;
  setChestLock(true);chestUnlaunched=count;
  for(const {key} of queue)chestIncoming[key]=(chestIncoming[key]??0)+1;
  chestFx.queue=queue;
  try{renderChest();if(pack3d.packKey!==save.currentPack||!save.packs[save.currentPack])syncCurrentPack();else renderPile();chestSchedule();}
  catch(e){console.warn('Chest batch interrupted',e);cancelChestFlights();}
}
levelChest.addEventListener('click',openChest);
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearTrophyText();swap3d.finish?.();if(grip){try{clearGrip();cancelTearFrame();clickBlocked=false;setTear(0);}catch(e){recoverPackInput();}}cancelChestFlights();clearTransientFx();clearMouthFx();clearTimeout(labelWarmTimer);}else{sizeFx();if(fxRunning&&!fxRaf){fxRunning=false;startFx();}if(screen==='home')wakePack();kickMini();}});
renderChest();

/* ---------- trophies: ladders of goals. Reaching a rung shows a banner; nothing to claim. ---------- */
const TROPHY_GRADES=[['#f6f8fb','#8d98ac'],['#6aa8ff','#1d4fc0'],['#b98cff','#5a2ac0'],['#ffb347','#c96a08'],['#ffffff','#7a3fe0']]; // white, blue, purple, orange, rainbow
var trophyReady=false;
const trophyFirstRun=pilotMode?!save.trophy?.pilot?.rewardRules:!save.trophy||!save.trophy.n;
{
  const old=save.trophy??{};
  save.trophy={seen:old.seen??{},n:old.n??old.legacy??{},kinds:old.kinds??[],day:old.day??'',
    ...(pilotMode?{pilot:old.pilot??newPilotTrophies(old.n,false)}:{})};
}
const pilotTrophies=pilotMode?createPilotTrophies({
  cards:pilotCards, works:pilotWorks, trophyWaves, seriesByWork:pilotSeries,
  packKinds:Object.values(PACK_KINDS).filter(pack=>pack.pilot).map(pack=>pack.id),
  paidKinds:Object.values(PACK_KINDS).filter(pack=>pack.pilot&&pilotMarket.price(pack.id+':'+pack.size)!==undefined).map(pack=>pack.id),
}):null;
const tn=key=>save.trophy.n[key]??0;
// a rung is [goal, grade]; grade 0 white, 1 blue, 2 purple, 3 orange, 4 rainbow. Hard goals start on a higher grade.
const TW=0,TB=1,TP=2,TO=3,TX=4;
const trophyText = (track, n) => [track.name, track.goal(n)];
const collectionSteps=[[1,TW],[6,TB],[12,TP],[18,TO]].filter(([n])=>n<characterCards.length);
collectionSteps.push([characterCards.length,TX]);
const TROPHY_TRACKS = [
  {id:'cards',name:'角色图鉴',goal:n=>`获得 ${n} 张不同的卡`,steps:collectionSteps,value:()=>save.keys.length},
  {id:'forms',name:'女神觉醒',goal:n=>`获得 ${n} 张女神形态卡`,steps:[[1,TW],[3,TP],[6,TX]],value:s=>s.forms},
  {id:'works',name:'同作集齐',goal:n=>`集齐 ${n} 部作品的卡片`,steps:[[1,TB],[2,TP],[gameWorks.length,TX]],value:s=>s.works},
  {id:'open',name:'拆包日记',goal:n=>`开启 ${n} 个卡包`,steps:[[3,TW],[15,TB],[50,TP],[100,TO]],value:()=>save.draws},
  {id:'dupes',name:'星屑收藏家',goal:n=>`获得 ${n} 张重复卡`,steps:[[1,TW],[10,TB],[50,TP]],value:()=>save.dupes},
  {id:'fav',name:'心头好',goal:n=>`标记 ${n} 张喜欢的卡`,steps:[[1,TW],[6,TB],[12,TP]],value:()=>save.favorites.length},
].filter(track=>!pilotOnly || track.id!=='forms');
const attainableTrophies=TROPHY_TRACKS.reduce((sum,track)=>sum+track.steps.length,0);
const totalSteps=pilotOnly ? [[3,TW],[10,TB],[attainableTrophies,TX]] : [[3,TW],[10,TB],[18,TP],[21,TX]];
TROPHY_TRACKS.push({id:'total',name:'奖杯陈列室',goal:n=>`获得 ${n} 个其他奖杯`,steps:totalSteps,value:s=>s.total});
const stepGoal=(track,k)=>track.steps[k][0],stepGrade=(track,k)=>k<0?-1:track.steps[k][1];
function trophyStats() {
  const owned = new Set(save.keys);
  return {
    forms: save.keys.filter(id => cardsById.get(id).formId !== 'base').length,
    works: [...cardsByWork.values()].filter(members => members.every(card => owned.has(card.id))).length,
  };
}
function trophyStates(){
  const stats=trophyStats(),state=track=>{
    const value=track.value(stats)||0;
    let reached=track.steps.filter(([n])=>value>=n).length;
    // Earned milestones in the overall trophy ladder survive the removal of a track.
    if(track.id==='total')reached=Math.max(reached,Math.min(track.steps.length,save.trophy.seen.total??0));
    if(track.retired){
      if(!reached)return null;
      track={...track,steps:track.steps.slice(0,reached)};
    }
    const done=reached>=track.steps.length,level=Math.min(reached,track.steps.length-1),target=stepGoal(track,level);
    return {track,value,reached,done,level,target,ratio:done?1:Math.min(1,value/target)};
  };
  const rest=TROPHY_TRACKS.filter(t=>t.id!=='total').map(state).filter(Boolean);
  stats.total=rest.reduce((n,s)=>n+s.reached,0);
  return [...rest,state(TROPHY_TRACKS.find(t=>t.id==='total'))];
}
let cupSeq=0;
const cupIcon=level=>{
  const g=Math.min(Math.max(level,0),TROPHY_GRADES.length-1),rainbow=g===4,id='cupg'+(++cupSeq),[a,b]=TROPHY_GRADES[g],fill=rainbow?`url(#${id})`:a,line=rainbow?'#8a63d2':b;
  // rainbow cups use the UR look: the holo colours slide across, with a sweep of light
  const defs=rainbow?`<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0" spreadMethod="repeat">${['#ff3d7f','#ff9f0a','#f5c400','#18c98f','#2f9bff','#a855f7','#ff3d7f'].map((c,i)=>`<stop offset="${(i/6).toFixed(3)}" stop-color="${c}"/>`).join('')}<animateTransform attributeName="gradientTransform" type="translate" from="0 0" to="-1 0" dur="2.6s" repeatCount="indefinite"/></linearGradient><linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".46" stop-color="#fff" stop-opacity=".72"/><stop offset=".52" stop-color="#fff" stop-opacity=".25"/><stop offset=".66" stop-color="#fff" stop-opacity="0"/><animateTransform attributeName="gradientTransform" type="translate" values="-1 0;1.2 0;1.2 0" keyTimes="0;.6;1" dur="2.6s" repeatCount="indefinite"/></linearGradient></defs>`:'';
  const bowl='M9 5h14v7a7 7 0 0 1-14 0z',base='M11.200 23h9.600a1.200 1.200 0 0 1 1.200 1.200v1.200a1.200 1.200 0 0 1-1.200 1.200h-9.600a1.200 1.200 0 0 1-1.200-1.200v-1.200a1.200 1.200 0 0 1 1.200-1.200z';
  const shine=rainbow?`<path d="${bowl}" fill="url(#${id}s)"/><path d="${base}" fill="url(#${id}s)"/>`:'';
  return `<svg class="cup${rainbow?' rainbow':''}" viewBox="0 0 32 32" aria-hidden="true">${defs}<path d="M9 7H5.500c0 4 1.600 6.400 4.600 6.900M23 7h3.500c0 4-1.600 6.400-4.600 6.900" fill="none" stroke="${line}" stroke-width="2" stroke-linecap="round"/><path d="${bowl}" fill="${fill}" stroke="${line}" stroke-width="1"/><path d="M14.200 18.500h3.600l.7 4.500h-5z" fill="${line}"/><path d="${base}" fill="${fill}" stroke="${line}" stroke-width="1"/>${shine}<path d="M12 7.500v4.500a4 4 0 0 0 1.600 3.200" fill="none" stroke="#ffffffc0" stroke-width="1.400" stroke-linecap="round"/></svg>`;
};
// ---- banner ----
const trophyBanner=byId('trophyBanner');let bannerQueue=[],bannerBusy=false;var dockCharges=[];
const pilotBatchAwards=[];
function pilotAwardBanner(awards){
  const first=awards[0],grade=Math.max(...awards.map(item=>pilotTrophyGrade(item.track,item.index)));
  const summary=awards.length===1?[first.track.name,first.track.goal(first.goal),grade]:
    [`解锁 ${awards.length} 个奖杯阶段`,
      [...new Set(awards.map(item=>item.track.name))].slice(0,3).join(' · '),grade];
  const xp=awards.reduce((sum,award)=>sum+award.xp,0);
  const packs=awards.reduce((sum,award)=>sum+award.packCount,0);
  const chests=awards.reduce((sum,award)=>sum+award.chestCount,0);
  const rewards=[xp?`${xp} 点经验`:'',chests?`${chests} 只宝箱`:'',packs?`${packs} 包入背包`:''].filter(Boolean);
  if(rewards.length)summary[1]=rewards.join(' · ');
  return {summary};
}
// trophies charge the level bar too: from the banner when the player is home, otherwise from the trophy entry on the way back
function dockToQueue(){flushTrophyExp();}
function nextBanner(){
  if(bannerBusy||batchOpening||screen==='result'&&resultSource==='batch')return;
  if(pilotBatchAwards.length)bannerQueue.push(pilotAwardBanner(pilotBatchAwards.splice(0)));
  const entry=bannerQueue.shift();
  if(!entry)return;
  bannerBusy=true;
  const [name,goal,grade]=entry.summary??[
    ...trophyText(entry.track,stepGoal(entry.track,entry.level)),stepGrade(entry.track,entry.level)];
  domI18n.html(trophyBanner,`${cupIcon(grade)}<span class="tb-text"><b>${safe(name)}</b><i>${safe(goal)}</i></span>`);
  trophyBanner.hidden=false;void trophyBanner.offsetWidth;trophyBanner.classList.add('in');sfx('fav');
  if(!opening)mascot?.say('trophy');
  setTimeout(()=>{trophyBanner.classList.remove('in');setTimeout(()=>{trophyBanner.hidden=true;bannerBusy=false;nextBanner();},420);},2600);
}
trophyBanner.addEventListener('click',()=>{if(!opening&&(screen!=='result'||!revealQueue.length))showTrophies();});
function checkTrophies(quiet=false){
  if(!trophyReady)return null;
  if(pilotTrophies){
    const next={...save,trophy:{...save.trophy,pilot:{...save.trophy.pilot}}};
    const progress=next.trophy.pilot;
    const {rows,unlocked,changed}=pilotTrophies.states(next,quiet);
    const legacyPacks=quiet?migrateTrophyPacks(progress):[];
    const packs=[...legacyPacks];
    const before=save.level.lv;
    let xp=0,grade=0;
    if(unlocked.length){
      next.level={...save.level,tints:save.level.tints.slice()};
      for(const award of unlocked){
        const {track,index}=award;
        const previousLevel=next.level.lv;
        const rewardPacks=claimTrophyPacks(progress,track,index);
        const stageGrade=pilotTrophyGrade(track,index);
        award.xp=trophyExperience(track,index,previousLevel);
        if(award.xp)gainExp(stageGrade,next,award.xp);
        award.chestCount=next.level.lv-previousLevel;
        award.packCount=rewardPacks.length;
        packs.push(...rewardPacks);
        xp+=award.xp;
        grade=Math.max(grade,stageGrade);
      }
    }
    if(packs.length){
      next.packs={...save.packs};
      for(const key of packs)next.packs[key]=(next.packs[key]??0)+1;
    }
    if((changed||quiet)&&storeSave(next)){
      if(xp){
        dockCharges.push(chargeItem(grade,'dock','奖杯',xp));
        if(next.level.lv>before)trophyUpgradePending=true;
      }
      if(unlocked.length){
        if(batchOpening||screen==='result'&&resultSource==='batch')pilotBatchAwards.push(...unlocked);
        else bannerQueue.push(pilotAwardBanner(unlocked));
      }
      if(legacyPacks.length)bannerQueue.push({summary:['历史奖杯补发',`${legacyPacks.length} 包已入背包`,TO]});
      if(packs.length&&screen==='home'&&!opening&&!batchOpening)syncCurrentPack();
      nextBanner();flushTrophyExp();
    }
    if(screen==='trophy')renderTrophies(rows);
    return rows;
  }
  const states=trophyStates();let changed=false;
  for(const s of states){
    const seen=save.trophy.seen[s.track.id]??0;
    if(s.reached>seen){
      save.trophy.seen[s.track.id]=s.reached;changed=true;
      if(!quiet){for(let step=seen;step<s.reached;step++){const tier=stepGrade(s.track,step),before=save.level.lv;gainExp(tier);if(save.level.lv>before)trophyUpgradePending=true;dockCharges.push(chargeItem(tier,'dock','奖杯'));}bannerQueue.push({track:s.track,level:s.reached-1});}
    }
  }
  if(changed){storeSave();nextBanner();flushTrophyExp();}
  if(screen==='trophy')renderTrophies(states);
  return states;
}
function trophyBump(field){if(!trophyReady)return;save.trophy.n[field]=tn(field)+1;storeSave();checkTrophies();}
function trophyDay(){ // called when a pack is opened
  const today=dayKey(),t=save.trophy;if(!t?.n||t.day===today)return;
  const y=new Date();y.setDate(y.getDate()-1);
  t.n.streak=t.day===dayKey(y)?tn('streak')+1:1;t.day=today;
}
function trophyOnPack(packKey,people,newCards=0){ // counted at the tear; banners wait for the last card
  const t=save.trophy;if(!t?.n)return;
  const name=String(packKey).split(':')[0],kind=packKind(packKey),n=t.n,add=k=>{n[k]=(n[k]??0)+1;};
  if(!t.kinds.includes(name))t.kinds.push(name);
  if(pilotTrophies)recordPilotPack(t.pilot,{kind:name,grades:people.map(person=>person.tier),newCards});
  if(packCards(packKey)===10)add('ten');if(kind.shelf==='gold')add('gold');if(kind.shelf==='blue'||kind.shelf==='purple')add('blue');
  if(people.filter(p=>p.tier>=2).length>=2)add('twin');
  if(people.some(p=>p.tier>0)){add('hot');n.hotMax=Math.max(n.hotMax??0,n.hot);}
  else n.hot=0;
  if(name!=='past'&&name!=='namesake'){
    n.dry=people.every(p=>p.tier===0)?(n.dry??0)+1:0;
    n.dryMax=Math.max(n.dryMax??0,n.dry);
  }
  const h=new Date().getHours();if(h<5)add('night');else if(h<8)add('dawn');
}
// ---- the trophy screen ----
function renderTrophies(states=pilotTrophies?pilotTrophies.states(save).rows:trophyStates()){
  if(pilotTrophies){renderPilotTrophyList(states);return;}
  const rows=states.slice().sort((a,b)=>a.done-b.done||b.ratio-a.ratio||b.reached-a.reached);
  const got=states.reduce((n,s)=>n+s.reached,0),all=states.reduce((n,s)=>n+s.track.steps.length,0);
  domI18n.html(byId('trophyCount'),`<b>${got}</b> / ${all}`);
  domI18n.html(byId('trophyList'),rows.map((s,i)=>{
    const {track}=s,pips=track.steps.map((_,k)=>`<i class="${k<s.reached?'on':''}"></i>`).join('');
    const [name,goal]=trophyText(track,s.target),custom=I18N[LANG].ui.trophy[track.id]?' custom-goal':'';
    return `<div class="trophy-row${custom}${s.done?' done':''}${s.reached?'':' none'}" style="--i:${Math.min(i,14)}">${cupIcon(stepGrade(track,s.reached-1))}<div class="t-main"><div class="t-head"><b>${name}</b><span class="t-pips">${pips}</span></div><div class="t-goal">${goal}</div>${s.done?'':`<div class="t-bar"><i style="width:${Math.round(s.ratio*100)}%"></i></div>`}</div>${s.done?'':`<span class="t-num">${number(Math.min(s.value,s.target))}/${number(s.target)}</span>`}</div>`;
  }).join(''));
}
const trophyList=byId('trophyList'), trophyCategory=byId('trophyCategory');
if(pilotTrophies){
  trophyCategory.closest('label').hidden=false;
  trophyCategories.forEach((label,id)=>trophyCategory.add(new Option(label,String(id))));
  trophyCategory.addEventListener('change',()=>renderTrophies());
}
function renderPilotTrophyList(states){
  const expanded=new Set([...trophyList.querySelectorAll('[data-trophy-breakdown][open]')].map(node=>node.dataset.trophyBreakdown));
  const historyOpen=trophyList.querySelector('[data-trophy-history]')?.open;
  const category=trophyCategory.value;
  const rows=states.filter(row=>category===''||String(row.track.category)===category)
    .sort((a,b)=>a.done-b.done||a.blocked-b.blocked||b.ratio-a.ratio||b.reached-a.reached);
  const earned=states.reduce((sum,row)=>sum+row.reached,0);
  const total=states.reduce((sum,row)=>sum+row.stages.length,0);
  domI18n.html(byId('trophyCount'),`<b>${earned}</b> / ${total} 阶段`);
  const historyIds=new Set(save.trophy.pilot.historical);
  const content=rows.map((s,i)=>{
    const {track}=s;
    const historical=s.stages.filter(stage=>historyIds.has(track.id+':'+stage.goal)).length;
    const pips=s.stages.map(stage=>`<i class="${stage.earned?'on':!stage.available?'locked':''}"></i>`).join('');
    const packLabels=trophyPackRewards(track,s.level).map(key=>packKind(key).name);
    const xp=s.done?0:trophyExperience(track,s.level,save.level.lv);
    const rewards=[xp?`${xp} 点经验`:'',...packLabels].filter(Boolean);
    const missing=s.breakdown?.map(([key,count])=>`<li><span>${safe(key)}</span><span>${number(Math.max(0,s.target-count))} 张</span></li>`).join('');
    const details=missing&&!s.done?`<details class="trophy-breakdown" data-trophy-breakdown="${safe(track.id)}" ${expanded.has(track.id)?'open':''}>
      <summary>查看各项缺口</summary><ul>${missing}</ul></details>`:'';
    return `<article class="trophy-row pilot-trophy-row${s.done?' done':''}${s.reached?'':' none'}" style="--i:${Math.min(i,14)}">
      ${cupIcon(pilotTrophyGrade(track,s.reached-1))}
      <div class="t-main">
        <div class="t-head"><b>${safe(track.name)}</b><span class="t-pips" aria-hidden="true">${pips}</span></div>
        <p class="pilot-trophy-category">${trophyCategories[track.category]} · ${s.reached}/${s.stages.length} 阶段${historical?` · 历史完成 ${historical} 档`:''}</p>
        <div class="t-goal">${s.done?'全部阶段已解锁':safe(track.goal(s.target))}</div>
        ${!s.done&&!s.blocked&&rewards.length?`<div class="pilot-trophy-reward">${safe(rewards.join(' · '))}</div>`:''}
        ${s.done?'':`<div class="t-bar" aria-hidden="true"><i style="width:${s.ratio*100}%"></i></div>`}
        <div class="pilot-trophy-links">${s.blocked?'<span>随扩池开放</span>':''}${track.axis?`<button type="button" data-trophy-axis="${track.axis}">查看${track.axis}图鉴</button>`:''}</div>
        ${details}
      </div>
      ${s.done?'':`<span class="t-num">${number(Math.min(s.value,s.target))}/${number(s.target)}</span>`}
    </article>`;
  }).join('');
  const history=TROPHY_TRACKS.filter(track=>save.trophy.seen[track.id]>0);
  const prior=category===''&&history.length?`<details class="pilot-trophy-history" data-trophy-history ${historyOpen?'open':''}>
    <summary>旧版奖杯记录</summary><ul>${history.map(track=>`<li>${safe(track.name)} · ${save.trophy.seen[track.id]} 个已解锁阶段</li>`).join('')}</ul></details>`:'';
  domI18n.html(trophyList,content+prior);
}
if(pilotTrophies){
  trophyList.addEventListener('click',event=>{
    const axis=event.target.closest('[data-trophy-axis]')?.dataset.trophyAxis;
    if(!scoreAxes.includes(axis))return;
    trophyAxisFilter=axis;showWorks=false;binderFilter=false;binderTier=null;binderPage=0;
    binderSearch.value='';binderRegion.value='';binderEra.value='';
    binderOrder={sort:axis,direction:'desc'};paintBinderSort();
    showBinder();mainViewport.scrollTop=0;tabScroll.binder=0;
  });
  byId('trophyAxisFilter').addEventListener('click',()=>{trophyAxisFilter='';binderPage=0;renderBinder();});
}
function showTrophies(){
  if(navigationLocked()||screen==='trophy')return;
  sfx('nav');show('trophy');renderTrophies(checkTrophies());
}
byId('trophyButton').addEventListener('click',showTrophies);
document.body.dataset.screen??=screen;

trophyReady=true;
checkTrophies(trophyFirstRun);
document.addEventListener('keydown',event=>{if(event.key==='Tab')document.body.classList.add('kbd');});document.addEventListener('pointerdown',()=>document.body.classList.remove('kbd'));

/* Batch lock is intentionally active only for the chest collection sequence. */
{
  const stop=e=>{if(chestBusy&&e.isTrusted){if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();}};
  for(const type of ['pointerdown','pointerup','pointermove','touchstart','touchmove','touchend','click','dblclick','contextmenu','wheel','keydown','keyup'])
    document.addEventListener(type,stop,{capture:true,passive:false});
}
/* Mobile home buttons: dispatch one click at touch-end, instead of depending on Safari's delayed/suppressed compatibility click. */
{
  const selector='#homeView button:not(#pouch),#soundButton,#sharedDock button';
  let tap=null,lastTap=null;
  const eligible=b=>b instanceof HTMLButtonElement&&!b.disabled&&!b.closest('[hidden]')&&getComputedStyle(b).visibility==='visible';
  document.addEventListener('touchstart',e=>{
    tap=null;if(chestBusy||!Object.prototype.hasOwnProperty.call(tabIds,screen)||dialog.open||!levelDialog.hidden||e.touches.length!==1)return;
    const b=e.target.closest?.(selector);if(!eligible(b))return;
    const t=e.changedTouches[0];if(t)tap={b,id:t.identifier,x:t.clientX,y:t.clientY};
  },{capture:true,passive:true});
  document.addEventListener('touchmove',e=>{
    if(!tap)return;const t=[...e.touches].find(t=>t.identifier===tap.id);
    if(e.touches.length!==1||!t||Math.hypot(t.clientX-tap.x,t.clientY-tap.y)>14)tap=null;
  },{capture:true,passive:true});
  document.addEventListener('touchcancel',()=>{tap=null;},{capture:true,passive:true});
  document.addEventListener('touchend',e=>{
    const a=tap;tap=null;if(!a||chestBusy||!Object.prototype.hasOwnProperty.call(tabIds,screen)||dialog.open||!levelDialog.hidden||e.touches.length||!eligible(a.b))return;
    const t=[...e.changedTouches].find(t=>t.identifier===a.id);if(!t||Math.hypot(t.clientX-a.x,t.clientY-a.y)>14)return;
    const r=a.b.getBoundingClientRect();if(t.clientX<r.left-8||t.clientX>r.right+8||t.clientY<r.top-8||t.clientY>r.bottom+8)return;
    if(e.cancelable)e.preventDefault();
    lastTap={b:a.b,at:performance.now()};a.b.click();
  },{capture:true,passive:false});
  document.addEventListener('click',e=>{
    if(e.isTrusted&&lastTap&&performance.now()-lastTap.at<750&&e.target.closest?.(selector)===lastTap.b){lastTap=null;if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();}
  },{capture:true});
}

/* ---------- the language button and switching ---------- */
const paintLangButton=()=>{domI18n.html(byId('langButton'),LANG_ICON+`<span>${LANGS.find(([c])=>c===LANG)?.[1]??''}</span>`);};
document.addEventListener('langchange',paintLangButton);
const archiveFile=document.createElement('input');
archiveFile.type='file';
archiveFile.accept='.txt,.json,text/plain,application/json';
archiveFile.hidden=true;
document.body.append(archiveFile);

function showArchiveMenu(message=saveStorage.blocked?'无法读取此存档文件。':''){
  openDialog('存档管理',`
    ${pilotOnly?'<p>本站使用跨作品存档（ACGN1）。</p>':''}
    <div class="save-actions">
      <button class="archive-action" type="button" data-archive-action="export">导出存档</button>
      <button class="archive-action" type="button" data-archive-action="import">导入存档</button>
      <button class="archive-action" type="button" data-archive-action="paste">粘贴存档码</button>
      ${mascot?'<button class="archive-action" type="button" id="mascotToggle" data-i18n="manual"></button>':''}
    </div>
    <p class="save-message" id="archiveMessage" role="status"></p>
  `);
  archiveMessage(message);
  const mascotToggle=byId('mascotToggle');
  if(mascotToggle){
    mascotToggle.textContent=mascot.toggleLabel();
    mascotToggle.addEventListener('click',()=>{sfx('nav');mascot.setHidden(!mascot.hidden);mascotToggle.textContent=mascot.toggleLabel();if(!mascot.hidden)mascotHome();});
  }
}
function archiveMessage(message){domI18n.text(byId('archiveMessage'),message);}
function komaArchiveSummary(koma){
  const count=Object.keys(koma.choices).length;
  return `可玛小剧场已读 ${count} 幕，纪念卡${koma.opened?'已':'未'}拆封。`;
}
async function showArchiveExport(){
  const koma=mascot?.memory.archive();
  openDialog('导出存档',`
    ${koma?`<p>${komaArchiveSummary(koma)}首次选择随存档码保存。</p>`:''}
    ${koma&&!mascot.memory.persistent?'<p>浏览器存储异常，只能带上本页可读的可玛记录。</p>':''}
    ${mascot?.memory.preview?'<p>全幕试读记录不会导出。</p>':''}
    <div class="save-actions">
      <a class="archive-action" id="archiveDownload" download hidden>保存存档文件</a>
      <button class="archive-action" type="button" id="archiveCopy" disabled>复制存档码</button>
    </div>
    <textarea class="gift-input archive-text" id="archiveText" rows="3" readonly spellcheck="false" aria-label="存档码"></textarea>
    <p class="save-message" id="archiveMessage" role="status"></p>
  `,showArchiveMenu);
  const field=byId('archiveText'),link=byId('archiveDownload');
  archiveMessage('正在生成存档码…');
  let text;
  try{text=await encodeArchive(koma?{...save,koma}:save,pilotMode?PILOT_ARCHIVE_FORMAT:ARCHIVE_FORMAT);}
  catch{
    if(field.isConnected&&dialog.open)archiveMessage('无法导出存档。');
    return;
  }
  if(!field.isConnected||!dialog.open)return;
  field.value=text;
  byId('archiveCopy').disabled=false;
  archiveMessage('');
  try{
    const blob=new Blob([text],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob);
    const name=(pilotMode?'acgn-save-':'neptunia-save-')+new Date().toISOString().slice(0,10)+'.txt';
    link.href=url;
    link.download=name;
    link.hidden=false;
    const watch=new MutationObserver(()=>{
      if(link.isConnected&&dialog.open)return;
      watch.disconnect();
      setTimeout(()=>URL.revokeObjectURL(url),60_000);
    });
    watch.observe(dialog,{attributes:true,attributeFilter:['open'],childList:true,subtree:true});
    if(typeof File==='function'&&navigator.share&&navigator.canShare){
      const file=new File([blob],name,{type:blob.type});
      link.addEventListener('click',async event=>{
        if(!navigator.canShare({files:[file]}))return;
        event.preventDefault();
        try{await navigator.share({files:[file]});}
        catch(error){if(error?.name!=='AbortError'&&link.isConnected&&dialog.open)archiveMessage('无法导出存档。');}
      });
    }
  }catch{}
  byId('archiveCopy').addEventListener('click',async()=>{
    try{
      if(!navigator.clipboard?.writeText)throw Error();
      await navigator.clipboard.writeText(text);
      if(field.isConnected&&dialog.open)archiveMessage('已复制存档码。');
      return;
    }catch{}
    if(!field.isConnected||!dialog.open)return;
    field.focus();
    field.select();
    field.setSelectionRange(0,text.length);
    let copied=false;
    try{copied=document.execCommand('copy');}catch{}
    archiveMessage(copied?'已复制存档码。':'已选中存档码，请长按复制。');
  });
}
function showArchivePaste(){
  openDialog('粘贴存档码',`
    <textarea class="gift-input archive-text" id="archiveText" rows="4" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="存档码" placeholder="粘贴存档码"></textarea>
    <div class="save-actions"><button class="claim" type="button" id="archiveRead">导入存档</button></div>
    <p class="save-message" id="archiveMessage" role="status"></p>
  `,showArchiveMenu);
  byId('archiveRead').addEventListener('click',async event=>{
    const field=byId('archiveText'),button=event.currentTarget;
    button.disabled=true;
    try{
      const imported=await readArchive(field.value);
      if(field.isConnected&&dialog.open)confirmArchiveImport(imported);
    }catch{if(field.isConnected&&dialog.open)archiveMessage('无法读取此存档文件。');}
    finally{button.disabled=false;}
  });
}
function readArchiveFile(file){
  if(typeof file.text==='function')return file.text();
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(reader.error);
    reader.readAsText(file);
  });
}
async function readArchive(text){
  const backup=await decodeArchive(text);
  const accepted = (pilotMode && backup?.format===PILOT_ARCHIVE_FORMAT) || (!pilotOnly && backup?.format===ARCHIVE_FORMAT);
  if(!accepted || backup.version!==ARCHIVE_VERSION)throw Error('Unknown save format');
  const {save:raw}=backup;
  const {keys,packs,draws,level}=raw;
  if(!Array.isArray(keys)||!keys.every(validKey)||!packs||typeof packs!=='object'||Array.isArray(packs)||
      !Object.entries(packs).every(([key,count])=>validPackKey(key)&&Number.isSafeInteger(count)&&count>0)||
      !Number.isSafeInteger(draws)||draws<0||!validLevel(level,pilotMode))throw Error('Invalid save data');
  const koma=backup.format===PILOT_ARCHIVE_FORMAT&&Object.hasOwn(raw,'koma')?readKomaArchive(raw.koma):null;
  return {game:normalizeSave(raw),koma};
}
function confirmArchiveImport({game:imported,koma}){
  const memory=mascot?.memory;
  const note=!memory?'':memory.preview?'全幕试读不会导入可玛记录。':
    !koma?'这份存档没有可玛记录，本机记录会保留。':
    `${komaArchiveSummary(koma)}导入时合并已读和拆封记录，同一幕保留本机的首次选择。`;
  openDialog('导入存档',`
    <p>导入会覆盖此设备上的当前存档。</p>
    ${note?`<p>${note}</p>`:''}
    <div class="save-actions">
      <button class="claim" type="button" id="archiveConfirm">确认导入</button>
      <button class="archive-action" type="button" data-archive-action="cancel">取消</button>
    </div>
    <p class="save-message" id="archiveMessage" role="status"></p>
  `,showArchiveMenu);
  byId('archiveConfirm').addEventListener('click',event=>{
    const button=event.currentTarget;
    button.disabled=true;
    let merging=false;
    const merge=()=>{
      merging=true;
      const undo=memory.stageImport(koma);
      merging=false;
      return undo;
    };
    try{saveStorage.write(imported,true,koma?merge:undefined);}
    catch{
      archiveMessage(merging?'无法合并本机的可玛记录，导入已停止。请先导出当前存档，再检查浏览器存储。':'无法保存导入的存档。');
      button.disabled=false;
      return;
    }
    save=imported;
    try{sessionStorage.setItem(STORE+'-mascot-welcome','1');}catch{}
    suspendPrints();
    location.reload();
  });
}
archiveFile.addEventListener('change',async()=>{
  const file=archiveFile.files[0],button=dialog.querySelector('[data-archive-action="import"]');
  archiveFile.value='';
  if(!file||!button)return;
  button.disabled=true;
  archiveMessage('');
  let imported;
  try{imported=await readArchive(await readArchiveFile(file));}
  catch{
    if(dialog.open&&button.isConnected){archiveMessage('无法读取此存档文件。');button.disabled=false;}
    return;
  }
  if(dialog.open&&button.isConnected)confirmArchiveImport(imported);
});
byId('pilotArchive').addEventListener('click',()=>showArchiveMenu());
byId('archiveButton').addEventListener('click',()=>{
  if((save.draws<1&&!saveStorage.blocked)||navigationLocked())return;
  sfx('nav');
  showArchiveMenu();
});
dialog.addEventListener('click',event=>{
  const button=event.target.closest('[data-archive-action]');
  switch(button?.dataset.archiveAction){
    case 'cancel':showArchiveMenu();break;
    case 'import':archiveFile.click();break;
    case 'paste':showArchivePaste();break;
    case 'export':showArchiveExport();break;
  }
});

byId('langButton').addEventListener('click',()=>{
  sfx('nav');
  openDialog('语言',`<div class="lang-list">${LANGS.map(([code,name])=>`<button type="button" class="lang-item${code===LANG?' on':''}" data-lang="${code}" lang="${code}">${name}</button>`).join('')}</div>`);
});
byId('dialogBody').addEventListener('click',async event=>{
  const b=event.target.closest('[data-lang]');if(!b||b.disabled)return;
  const menu=b.closest('.lang-list');
  b.disabled=true;b.setAttribute('aria-busy','true');
  menu.parentElement.querySelector('.lang-error')?.remove();
  try{
    if(await setLang(b.dataset.lang)){
      sfx('tick');if(menu.isConnected)dialog.close();
    }
  }catch(error){
    console.warn('Language pack could not be loaded.',error);
    if(menu.isConnected){
      const message=document.createElement('p');
      message.className='lang-error';message.setAttribute('role','alert');
      domI18n.text(message,tr('语言包加载失败，请重试。'));menu.after(message);
    }
  }finally{b.disabled=false;b.removeAttribute('aria-busy');}
});
function refreshPackArt(){
  packThumbs.clear();miniCache.clear();packLabels.clear();
  if(miniPack.gl)for(const pair of miniPack.tex.values())for(const t of pair)miniPack.gl.deleteTexture(t);
  miniPack.tex.clear();if(typeof chestResetTex==='function')chestResetTex();
  if(swap3d.layers)for(const layer of swap3d.layers)layer.key=null;
  try{paintPackTextures();wakePack();}catch{}
  for(const item of miniPack.items)item.drawnAt=0;kickMini();
}
let packLanguage=LANG;
document.addEventListener('langchange',()=>{ // pictures with words in them are painted again
  if(packLanguage!==LANG){packLanguage=LANG;refreshPackArt();}
  renderTray();renderLevel();
  if(screen==='market')renderMarket();
  if(screen==='trophy')renderTrophies();
  if(screen==='binder')renderBinder();
  if(screen==='result'&&viewed){
    if(resultSource==='batch'&&batchOpening)presentBatchCard(viewed);
    else renderPerson(viewed,resultSource);
  }
});
// the title keeps clear of the language button in long-word languages
function fitTitle(){
  const h=byId('gameTitle');h.style.fontSize='';
  const room=document.documentElement.clientWidth-32,r=document.createRange();r.selectNodeContents(h);
  let size=parseFloat(getComputedStyle(h).fontSize);
  for(let n=0;n<30&&r.getBoundingClientRect().width>room&&size>18;n++){size-=1;h.style.fontSize=size+'px';}
}
document.addEventListener('langchange',()=>requestAnimationFrame(fitTitle));
addEventListener('resize',fitTitle);
// dock labels shrink to stay inside their buttons, so long words never touch the screen edges
function fitDock(){
  const entries=[...document.querySelectorAll('.home-entries .entry:not([hidden])')];
  entries.forEach(e=>e.style.fontSize='');
  if(!entries.length)return;
  let size=parseFloat(getComputedStyle(entries[0]).fontSize);
  const over=()=>entries.some(e=>e.scrollWidth>e.clientWidth+1);
  for(let n=0;n<14&&over()&&size>9;n++){size-=.5;entries.forEach(e=>e.style.fontSize=size+'px');}
}
document.addEventListener('langchange',()=>requestAnimationFrame(fitDock));
addEventListener('resize',fitDock);

updateSharedDock(screen);
try{await setLang('zh',false);}
catch(error){
  console.warn('Initial language could not be loaded; using Chinese.',error);
  await setLang('zh',false);
}
paintLangButton();
fitTitle();
fitDock();
if(pilotMode){
  mascotDrawsSeen=save.draws;
  const preview = document.documentElement.hasAttribute('data-koma-preview');
  mascot=createMascot({preview,slots:{home:levelRow,binder:document.querySelector('.binder-heading'),trophy:byId('trophyTitle'),market:byId('marketTitle')},storeKey:STORE+'-mascot',lang:()=>LANG,image:'./assets/mascot/tiaoge-lean.webp',faces:Object.fromEntries(['happy','surprised','wink','sleepy','point'].map(name=>[name,'./assets/mascot/tiaoge-face-'+name+'.webp'])),clips:Object.fromEntries(MASCOT_CLIPS.map(name=>[name,'./assets/mascot/tiaoge-lean-'+name+'.mp4'])),reducedMotion:motion});
  mascot.onPoke=page=>page!=='home'&&mascotPage(page,true);
  // 只在点开后并行取样式和脚本。已成功的样式保留，失败的链接允许下次重建。
  const sheets = new Map();
  function journalStyles() {
    if (document.querySelector('style[data-koma]')) return;
    return Promise.all(['koma-journal','koma-cards'].map(name => {
      if (!sheets.has(name)) sheets.set(name,new Promise((resolve,reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = './src/styles/' + name + '.css';
        link.onload = () => resolve();
        link.onerror = () => { link.remove(); sheets.delete(name); reject(new Error(name)); };
        document.head.append(link);
      }));
      return sheets.get(name);
    }));
  }

  // WebKit 会记住子模块加载失败的入口。重试时直接重取失败依赖，并换一个入口请求。
  // 单文件版始终用字面量导入，交给内嵌的 import map 处理。
  let journalCode, journalFailures = 0;
  function journalModule(dependencies) {
    if (journalCode) return journalCode;
    const entry = journalFailures && !document.querySelector('style[data-koma]')
      ? dependencies.then(() => import('./game/koma-journal.js?retry=' + journalFailures))
      : import('./game/koma-journal.js');
    journalCode = entry.catch(error => {
      journalFailures++;
      journalCode = null;
      throw error;
    });
    return journalCode;
  }

  byId('komaButton').addEventListener('click', () => {
    if (navigationLocked()) return;
    openDialog(preview ? '白间可玛 · 全幕试读' : '白间可玛', '<div class="koma-journal" data-i18n="manual"></div>');
    const host = dialog.querySelector('.koma-journal');
    let portrait;
    const active = () => dialog.open && host.isConnected;
    async function load() {
      host.innerHTML = '<p role="status">翻开画稿中…</p>';
      try {
        // 使用同一个 Image 挂载，慢脚本不会拖住立绘，也不会为已失败的 WebP 再发请求。
        const story = import('./game/koma-story.js');
        const cards = import('./game/koma-cards.js');
        const art = import('./game/koma-art.js').then(({KOMA_PROFILE_WEBP}) => {
          if (active() && !portrait) {
            portrait = new Image();
            portrait.src = KOMA_PROFILE_WEBP;
          }
        });
        // 预热失败时由入口的静态依赖判定最终结果，不能让预热本身阻止重试。
        const dependencies = Promise.allSettled([story, cards, art]);
        const [journal] = await Promise.all([journalModule(dependencies), journalStyles(), dependencies]);
        if (active()) journal.mountJournal(host, {memory:mascot.memory, level:save.level.lv, preview, sound:sfx, portrait});
      } catch (error) {
        if (!active()) return;
        host.innerHTML = '<p role="status">画稿没能打开。</p><button type="button" data-kj="reload">重新载入</button>';
        host.querySelector('button').addEventListener('click',load,{once:true});
        console.warn('可玛的画稿暂未载入', error);
      }
    }
    load();
  });
  mascot.mount(screen);
  mascotHome();
}
window.requestIdleCallback?.(prepareCardBackArt);
// 监听器已绑定、卡包可用且中心实际能接收触摸。只在性能诊断页做命中测试。
if(pilotMode&&window.__acgnPerf){
  const until=performance.now()+5000;
  const probe=()=>{
    const r=pouch.getBoundingClientRect();
    if(hasPack()&&screen==='home'&&!opening&&!swapping&&!dialog.open&&!document.hidden&&
        !pouch.disabled&&r.width>0&&r.height>0&&pouch.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))){
      window.__acgnPerf?.('ready');
    }else if(hasPack()&&performance.now()<until&&screen==='home')requestAnimationFrame(probe);
    else window.__acgnPerf?.('unavailable');
  };
  requestAnimationFrame(probe);
}
if(pilotMode){
  const retryButton=byId('rosterRetry'), sheet=byId('dialogBody');
  const delays=[1500,5000,15000];
  let source;
  // 评分和每次打开的资料页各自管理重试。底层按分表复用下载，关闭或换卡后不再改写弹窗。
  function retryable(read, active, update){
    let loading=false, done=false, retries=0, timer;
    return async function kick(){
      if(loading||done||!active())return;
      clearTimeout(timer);
      loading=true;
      update(false);
      let count;
      try{
        count=await read();
      }catch(error){
        if(!active())return;
        window.__acgnPerf?.('roster-error');
        console.warn('角色资料没有下完',error);
        update(true);
        if(navigator.onLine!==false&&retries<delays.length)timer=setTimeout(kick,delays[retries++]);
        return;
      }finally{
        loading=false;
      }
      done=true;
      if(active())update(false,count);
    };
  }
  function refreshSource(){
    if(source?.active())domI18n.html(sheet,pilotSources(source.card,source.failed||!retryButton.hidden));
  }
  const scores=retryable(loadPilotRoster,()=>true,(failed,count)=>{
    retryButton.hidden=!failed;
    refreshSource();
    if(count){
      window.__acgnPerf?.('roster');
      if(screen==='binder')renderBinder();
      console.info('后台名单已到',count);
    }
  });
  byId('pilotSource').addEventListener('click',()=>{
    const card=screen==='result'&&resultSource==='binder'?viewed?.card:null;
    if(!card?.bgmId)return;
    openDialog('资料与出处',pilotSources(card,!retryButton.hidden));
    const task=source={card,failed:false};
    task.active=()=>source===task&&dialog.open&&viewed?.card===card&&
      sheet.querySelector('[data-waiting-source]')?.dataset.waitingSource===card.id;
    task.kick=retryable(()=>loadPilotDetails(card),task.active,failed=>{
      task.failed=failed;
      refreshSource();
    });
    if(!card.art)task.kick();
  });
  function retry(){
    scores();
    source?.kick();
  }
  window.addEventListener('online',retry);
  retryButton.addEventListener('click',scores);
  sheet.addEventListener('click',event=>{
    if(event.target.closest('[data-retry-roster]'))retry();
  });
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(scores));
  else setTimeout(scores,0);
}

})();
