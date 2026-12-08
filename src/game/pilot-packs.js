import { debutGroups, firstWaveIds, themeEditions } from '../data/pilot-pack-editions.js';
import { waveThreeDebutGroups } from '../data/pilot-wave3-editions.js';

const media = [
  ['Anime','动画','正片开播','特别放送'], ['Manga','漫画','连载开幕','卷头彩'],
  ['Game','游戏','按下 START','EX 关卡'], ['Novel','轻小说','文库本','文库特装版'],
];

export const pilotScopes = [
  {id:'standard', name:'常驻', variants:['acgn','acgnRare','acgnTen', ...media.flatMap(([key])=>['acgn'+key,'acgn'+key+'Rare'])]},
  {id:'current', name:'本期', variants:['acgnDebut','acgnTheme']},
  {id:'collection', name:'收藏', variants:['acgnStar','acgnSSR','acgnPremium','acgnComplete']},
];

const perCard = [10,7,4,2,1];
const fullRange = ['N 至 UR','R 至 UR','SR 至 UR','SSR 或 UR'];
const weekMs = 7 * 86400000;
const launchWeek = Date.UTC(2026,11,6,16); // Monday 00:00 in Beijing.
export const packWeek = (now=Date.now()) => Math.floor((now-launchWeek)/weekMs);

function createDebutVolumes(groups, prefix, restMembers) {
  return groups.map((ids, i) => {
    const letter=String.fromCharCode(65+i);
    return {edition:prefix+letter, wave:prefix, volume:letter+' 组', members:new Set(ids), restMembers};
  });
}
const waveTwoPool = new Set([...firstWaveIds,...debutGroups.flat()]);
const waveThreePool = new Set([...waveTwoPool,...waveThreeDebutGroups.flat()]);
const waveTwoVolumes = createDebutVolumes(debutGroups, 'w2', waveTwoPool);
export const debutVolumes = createDebutVolumes(waveThreeDebutGroups, 'w3', waveThreePool);
export const issuedDebutVolumes = [...waveTwoVolumes,...debutVolumes];
const themes = themeEditions.map(({ids,...theme})=>({...theme,members:new Set(ids)}));
export const currentTheme = (now=Date.now()) => themes[Math.max(0,packWeek(now))%themes.length];

// Keep retired serials valid for inventories, archives and pre-drawn packs.
export const retiredPilotPacks = [
  ['acgnTales','仙乐传说包','1557'], ['acgnClass','暗杀教室包','48620'],
].map(([id,name,work])=>({id,name,work,weights:perCard,size:3,shelf:'normal',pilot:true,scope:name.slice(0,-1),range:fullRange[0]}));

export function pilotPackKinds() {
  const kinds={};
  function add(id,name,min,size,shelf,medium) {
    const fixed=id==='acgnSSR';
    kinds[id]={id,name,size,shelf,medium,pilot:true,scope:medium||'综合',
      range:fixed?'固定 SSR':fullRange[min],
      weights:perCard.map((w,i)=>i>=min&&(!fixed||i===3)?w:0)};
  }
  add('acgn','随机登场',0,1,'base');
  add('acgnRare','增援登场',1,3,'blue');
  add('acgnTen','角色大乱入！',1,10,'purple');
  for(const [key,medium,ordinary,rare] of media) {
    add('acgn'+key,ordinary,0,3,'normal',medium);
    add('acgn'+key+'Rare',rare,1,3,'blue',medium);
  }
  add('acgnStar','前方高能',2,1,'purple');
  add('acgnSSR','金框锁定',3,1,'gold');
  add('acgnPremium','保金冲虹',3,1,'gold');
  add('acgnDebut','新卡实装',0,3,'event');
  add('acgnTheme',themes[0].name,0,3,'event');
  add('acgnComplete','图鉴补完计划',0,3,'daily');
  return kinds;
}

export function issuedPilotKinds(kinds) {
  return [
    ...issuedDebutVolumes.map(v=>({...kinds.acgnDebut,...v})),
    ...themes.map(t=>({...kinds.acgnTheme,...t})),
  ];
}

export function currentPackKey(kind, volume=debutVolumes[0].edition, now=Date.now()) {
  const stem=kind.id+':'+kind.size;
  if(kind.id==='acgnDebut')return stem+':'+volume;
  if(kind.id==='acgnTheme')return stem+':'+currentTheme(now).edition;
  return stem;
}

export function packScopeLines(kind) {
  if(kind.id==='acgnDebut')return ['至少 1 张本期'+(kind.volume?' '+kind.volume:'')+'新卡','其余 2 张同期全池'];
  if(kind.id==='acgnTheme')return ['每张'+(kind.axis||themes[0].axis)+' ≥ '+(kind.minimum||70)];
  if(kind.id==='acgnComplete')return ['全池 · 1 张同档优先补缺'];
  return [kind.scope+' · '+kind.range];
}
