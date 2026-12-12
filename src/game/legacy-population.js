import { HISTORICAL_ROWS_ALL, RETIRED_HISTORICAL_IDS, HISTORICAL_FAME_ORDER_ALL, HISTORICAL_OCCUPATION_CODES_ALL, HISTORICAL_OCCUPATIONS, HISTORICAL_PROFILES, HISTORICAL_WISH_FIXES, HISTORICAL_WISH_REPLACEMENTS, HISTORICAL_EDITORIAL_TALENTS } from '../data/history.js';
import { NL_TOK, NL_HAN, NL_LOCAL, NL_EARLY } from '../data/names.js';
import { BIRTH_ANCHORS, FAMOUS_MERIT_BY_NAME, ATTRIBUTE_QUANTILES } from '../data/generation.js';
import { CHIANG_ID, BUFFETT_ID } from './constants.js';
import { weighted } from './pack-rules.js';
import { owns, last, lastIndexWhere, lastWhere, TOTAL, clamp, tokens, randomFor, pick, RARITIES } from './card-utils.js';
import {
  WISH_GROUPS, COMMON_WISH_ITEMS, FAMOUS_OWN_WISHES, WU_ZETIAN_EMPRESS_WISH, CHIANG_WISHES,
  WISH_BY_ID, RECENT_WISH_LIMIT,
} from './wish-catalog.js';
import { toHant } from '../i18n/traditional.js';

// Latin spellings of ordinary people's names, shown in every language except Chinese.
const NAME_LATIN=new Map();
const NL_COMBO=(()=>{
  const m=new Map(),sp=s=>s.split('/');
  const add=(A,B)=>{const [za,la]=A.map(sp),[zb,lb]=B.map(sp);za.forEach((a,i)=>zb.forEach((b,j)=>{if(a!==b&&!m.has(a+b))m.set(a+b,la[i]+lb[j]);}));};
  add(NL_EARLY[0],NL_EARLY[1]);add(NL_EARLY[2],NL_EARLY[3]);add(NL_EARLY[4],NL_EARLY[5]);
  return m;
})();
const nlCap=s=>s[0].toUpperCase()+s.slice(1);
function nlPinyin(s){
  let out='';
  for(const ch of s){const p=NL_HAN[ch];if(!p)return null;out+=(out&&/^[aeo]/.test(p)?"'":'')+p;}
  return out?nlCap(out):null;
}
function nlPart(part,key){
  const own=NL_TOK[key];
  if(own&&own[part])return own[part];
  if(NL_COMBO.has(part))return NL_COMBO.get(part);
  if(part==='本')return 'ibn';
  if(part==='宾特')return 'bint';
  if(part.endsWith('娃')){const base=own?.[part.slice(0,-1)+'夫'];if(base)return base+'a';}
  for(const k in NL_TOK)if(NL_TOK[k][part])return NL_TOK[k][part];
  return nlPinyin(part);
}
function nlFamily(s,key){
  let best='';
  for(const f of NAME_POOLS[key]?.[2]??[])if(f.length>best.length&&f.length<s.length&&s.startsWith(f))best=f;
  return best;
}
function latinName(zh,key,look=nlPart,join=' '){
  if(zh.includes('·')){
    const raw=zh.split('·'),own=NL_TOK[key]??{},parts=[];
    for(let i=0;i<raw.length;i++){
      const two=raw[i]+'·'+raw[i+1];
      const dual=i+1<raw.length&&own[two]?(look===nlPart?own[two]:look(two,key)??own[two]):null;if(dual){parts.push(dual);i++;}else parts.push(look(raw[i],key));
    }
    return parts.every(Boolean)?parts.join(join):null;
  }
  if(key.startsWith('china')){const f=nlFamily(zh,key)||zh[0],a=nlPinyin(f),b=nlPinyin(zh.slice(f.length));return a&&b?a+' '+b:nlPinyin(zh);}
  const f=nlFamily(zh,key);
  if(f){const a=look(f,key),b=look(zh.slice(f.length),key);if(a&&b)return a+join+b;}
  return look(zh,key);
}
const NAME_KEY=new Map();
function registerLatinName(zh,key){
  if(!NAME_LATIN.has(zh)){const latin=latinName(zh,key);if(latin){NAME_LATIN.set(zh,latin);NAME_KEY.set(zh,key);}}
  return zh;
}
// players see people from their own country in their own script: kanji in Japanese, Hangul in Korean, Cyrillic in Russian
const NAME_LOCAL_CACHE=new Map();
function localName(zh,lang){
  const key=NAME_KEY.get(zh);if(!key)return null;
  if(lang==='ja'&&/^(china|korea|japan)/.test(key)){const n=toHant(zh,true);return key==='japan'?n.replace(/阿(?!部)/g,'お').replace(/·/g,'・'):n;}
  const own=NL_LOCAL[lang]?.[key];if(!own)return null;
  const id=lang+'|'+zh;if(NAME_LOCAL_CACHE.has(id))return NAME_LOCAL_CACHE.get(id);
  const look=(part,k)=>own[part]??(part.endsWith('娃')&&own[part.slice(0,-1)+'夫']?own[part.slice(0,-1)+'夫']+'а':null);
  const out=latinName(zh,key,look,lang==='ko'?'':' ');
  NAME_LOCAL_CACHE.set(id,out);return out;
}

const TOTAL_BIG = BigInt(TOTAL);
const HISTORICAL_BONUS=99;
const PRESENT_MONTH=2026*12+10;
const HISTORICAL_CATEGORIES=['科学家','哲学家','国家或政府首脑','将领','大臣','宗教人物','其他历史名人'];
// Only people whose whole life is known: the living are left out.


const supportedPersonId=id=>id===BUFFETT_ID||(id>=1&&id<=TOTAL);
const HISTORICAL_ROWS=HISTORICAL_ROWS_ALL.filter(row=>row[7]!==null);
HISTORICAL_ROWS.push([88202537867,"蒋介石",3,"统帅",22653,10,31,23703,4,"中国","东亚","CN",0,0,"Q16574",[[214,637,4],[203,873,4],[190,18427,3],[211,53681,3],[215,2137486,2],[217,3864219,2],[86,103728451,1],[78,257913682,1]],"Chiang Kai-shek",65,42]);
HISTORICAL_OCCUPATIONS.set(CHIANG_ID,'MILITARY PERSONNEL');
HISTORICAL_ROWS.push([BUFFETT_ID,"沃伦·巴菲特",6,"投资家",23167,8,30,24323,12,"美国","美洲","US",0,0,"Q47213",[],"Warren Buffett",52,75,1]);
HISTORICAL_OCCUPATIONS.set(BUFFETT_ID,'BUSINESSPERSON');
const HISTORICAL_OCCUPATION_CODES=HISTORICAL_OCCUPATION_CODES_ALL.filter((_,i)=>HISTORICAL_ROWS_ALL[i][7]!==null);
const HISTORICAL_FAME_ORDER=HISTORICAL_FAME_ORDER_ALL.filter(id=>HISTORICAL_ROWS.some(row=>row[0]===id));
HISTORICAL_FAME_ORDER.push(CHIANG_ID);
const historicalById=new Map(HISTORICAL_ROWS.map(row=>[row[0],row]));
const retiredHistoricalIds=new Set(RETIRED_HISTORICAL_IDS);
const DRAW_WEIGHT=TOTAL+HISTORICAL_BONUS*HISTORICAL_ROWS.length;
function idForTicket(ticket){
  if(ticket<TOTAL)return ticket+1;
  return HISTORICAL_ROWS[Math.floor((ticket-TOTAL)/HISTORICAL_BONUS)][0];
}
function drawId(){
  const sample = new Uint32Array(2);
  const space = 2 ** 53;
  const limit = space - space % DRAW_WEIGHT;
  let id;
  do {
    let raw;
    do {
      crypto.getRandomValues(sample);
      raw = (sample[0] & 0x1fffff) * 4294967296 + sample[1];
    } while(raw >= limit);
    id=idForTicket(raw % DRAW_WEIGHT);
  } while(retiredHistoricalIds.has(id));
  return id;
}
// Card score from X, the geometric mean of the card's ranks: six attributes, lifespan (when known) and every R-or-better talent.
// Averaging in log space lets one outstanding rank make up for an ordinary one. Lower X is better.
const SCORE_A=3415230401.7532887,SCORE_Q=0.632747328071192,SCORE_B=SCORE_A*SCORE_Q;
const TIER_X=[Infinity,SCORE_A,SCORE_A*SCORE_Q**2,SCORE_A*SCORE_Q**4,SCORE_A*SCORE_Q**6];
const CARD_SCORE_THRESHOLDS=[0,100,120,140,160];
const lifeRankCache=new Map();
function lifeRank(months){
  if(!lifeRankCache.has(months))lifeRankCache.set(months,1+lifespanSurvival(months)*TOTAL);
  return lifeRankCache.get(months);
}
function cardX(attributes,tags,life,historical=false){
  let sum=0,count=0;
  for(const item of attributes){sum+=Math.log(item.scoreRank??item.rank);count++;}
  if(!historical&&life!==null&&life!==undefined){sum+=Math.log(lifeRank(life));count++;} // famous people: lifespan left out
  for(const tag of tags)if(tag.tier>=1){sum+=Math.log(tag.rank);count++;}
  return Math.exp(sum/count);
}
// Below the R line: share of ordinary draws whose X is larger (worse), as a percent; N_SCORE_X[s-1] is the X with s% of draws above it.
const N_SCORE_X=[66683898974,61448702458,57800361499,54844061924,52274890907,49946018858,47808022551,45770543144,43876621736,42080068673,40435216524,38920721356,37562504717,36324010145,35199444880,34191673115,33261581275,32400622958,31591105148,30833623083,30116973003,29433519546,28777203135,28150527446,27543249165,26963634783,26396400957,25856208165,25327242206,24812542517,24314760769,23829462221,23358472783,22902856489,22455409131,22020963972,21600954037,21191235083,20793412606,20402116403,20022835635,19653919206,19294175942,18945609291,18604016387,18271605255,17945989195,17627726231,17313159162,17007077081,16707804427,16409035425,16117743142,15826285544,15544277273,15263361417,14986692827,14715447878,14449224600,14184312816,13922562140,13667131766,13412063652,13160214874,12910755897,12665011812,12418470012,12174898257,11934171787,11696835548,11460171338,11224361983,10990379318,10757394230,10521876467,10289172455,10057106938,9825765016,9589988843,9356406685,9123689147,8887647895,8649671883,8410823949,8169621857,7924347329,7676217134,7420910167,7161396276,6895249810,6622495362,6336295009,6037428794,5722903550,5381852887,5011164566,4592747772,4088889539];
function scoreForX(x){
  // 10 points per order of magnitude above the R line, like the attributes: each rarity spans 20.
  if(x<=SCORE_A)return Math.floor(100+10*Math.log(x/SCORE_A)/Math.log(SCORE_Q)+1e-9);
  let score=0;
  while(score<98&&score<N_SCORE_X.length&&x<N_SCORE_X[score])score++;
  return score;
}
const tierForX=x=>lastIndexWhere(TIER_X,limit=>x<=limit);
function cardScore(attributes,tags,life){return scoreForX(cardX(attributes,tags,life));}
const cardTier=score=>lastIndexWhere(CARD_SCORE_THRESHOLDS,threshold=>score>=threshold);
// Whole-year lifetime bands, separate from the rank of an attribute or ability.
function lifespanTier(months){
  if(months===null)return 0;
  return [94,115,120,122].filter(years=>months>=years*12).length;
}
const ATTRIBUTES=['体质','智力','幸福','名气','相貌','运气'].map((name,i)=>{
  const rng=randomFor(18769+i*821,0x6b55193d);
  let multiplier=2*Math.floor(rng()*(TOTAL/2))+1;
  if(multiplier%5===0)multiplier+=2;
  return {name,multiplier:BigInt(multiplier),offset:BigInt(Math.floor(rng()*TOTAL))};
});
const naturalRankAt=(attribute,index)=>Number((attribute.multiplier*index+attribute.offset)%TOTAL_BIG)+1;
/* Gifted people: fixed blocks of the population are born SR, SSR or (rarely) UR. A gifted person keeps every natural rank
   except a few standout ones, which is what lifts the whole card into that rarity. Who is gifted, and how, is fixed by the id. */
const GIFT_MULT=2654435761n,GIFT_OFFSET=7919n;
// tier, first slot, count. The last block puts back the UR places famous people gave up when their rarity came to follow merit.
const GIFT_BLOCKS=[[4,0,2000],[3,2000,300000],[2,302000,20000000],[1,20302000,200000000],[4,220302000,1892]];
// a slot of the given tier, u in [0,1) spread over every block of that tier
function giftSlotAt(tier,u){const blocks=GIFT_BLOCKS.filter(([t])=>Math.min(3,t)===tier),total=blocks.reduce((s,b)=>s+b[2],0);let k=Math.floor(u*total);for(const [,first,count] of blocks){if(k<count)return first+k;k-=count;}return blocks[0][1];}
const giftSlot=index=>Number((GIFT_MULT*index+GIFT_OFFSET)%TOTAL_BIG);
function giftTierOf(index){const k=giftSlot(index);for(const [tier,first,count] of GIFT_BLOCKS)if(k>=first&&k<first+count)return tier;return 0;}
let giftIndex=-1n,giftOverrides=null;
const giftResolved=new Map();
function giftCandidates(){
  if(!giftCandidates.list){
    ATTRIBUTES.forEach((a,i)=>{a._g=i;});ABILITIES.forEach((a,i)=>{a._g=100+i;});
    giftCandidates.list={attrs:[0,1,2,4,5].map(i=>ATTRIBUTES[i]),talents:ABILITIES.filter(a=>!a.minAge)};
  }
  return giftCandidates.list;
}
// One build per attempt, weakest first: either a few standout ranks (most people) or an all-rounder (some SR/SSR, every UR).
function giftBuild(tier,attempt,id){
  const {attrs,talents}=giftCandidates(),style=randomFor(id,0x91f6)(),r=randomFor(id,0x91f70000+attempt),map=new Map();
  if(tier===4||style<.15){
    const centre=9.6-.3*attempt;
    for(const a of attrs)map.set(a._g,Math.max(1,Math.floor(10**(centre+(r()-.5)*1.2))));
    return map;
  }
  const n=1+attempt%3,top=Math.log10(RARITIES[tier].threshold)+1-Math.floor(attempt/3);
  const pool=attrs.concat(talents.slice().sort(()=>r()-.5).slice(0,6)).sort(()=>r()-.5);
  for(let k=0;k<n;k++)map.set(pool[k]._g,Math.max(1,Math.floor(10**(top-r()*1.5))));
  return map;
}
function giftFor(index){
  const tier=giftTierOf(index);if(!tier)return null;
  let found=giftResolved.get(index);
  if(found===undefined){
    const id=Number(index)+1;found=null;let fallback=null;
    for(let attempt=0;attempt<18&&!found;attempt++){
      giftIndex=index;giftOverrides=giftBuild(tier,attempt,id);
      const identity=identityOf(id);
      for(const f of [.3,.5,.7,.9]){const t=rawSnapshot(identity,Math.floor(identity.maxAge*f)).tier;if(t===tier){found=giftOverrides;break;}if(t>tier&&!fallback)fallback=giftOverrides;}
    }
    found=found??fallback??giftOverrides;
    if(giftResolved.size>4000)giftResolved.delete(giftResolved.keys().next().value);
    giftResolved.set(index,found);
  }
  return found;
}
function rankAt(attribute,index){
  if(index!==giftIndex){giftIndex=index;giftOverrides=null;const g=giftFor(index);giftIndex=index;giftOverrides=g;}
  if(giftOverrides){const rank=giftOverrides.get(attribute._g);if(rank!==undefined)return rank;}
  return naturalRankAt(attribute,index);
}
function scoreForRank(rank){
  const cutoff=RARITIES[1].threshold;
  if(rank>=cutoff)return Math.floor((TOTAL-rank)/cutoff);
  return Math.floor(99+10*Math.log10(cutoff/rank)+1e-10);
}
const TRAITS = [
  ['耐力','保持长时间活动，在疲劳下继续稳定工作的天赋。','跋涉、耕作、长跑'],
  ['爆发力','在极短时间内发出力量、加速或起跳的天赋。','短跑、投掷、负重'],
  ['身体协调','精确控制身体姿态、动作衔接与平衡的天赋。','攀爬、舞蹈、球类'],
  ['反应速度','察觉变化并迅速作出动作的天赋。','躲闪、对抗、紧急操作'],
  ['手眼协调','让双手精确跟随眼睛感知的位置与轨迹的天赋。','缝制、雕刻、精密装配'],
  ['空间推理','在脑海里旋转物体、想象结构与相对位置的天赋。','营造、制图、机械设计'],
  ['数量直觉','快速理解数量关系、规律和数量级的天赋。','估算、交易、数学'],
  ['情景记忆','记住经历中的人物、地点和细节的天赋。','寻路、口述传承、学习'],
  ['语言习得','分辨发音、掌握词汇与语言结构的天赋。','交涉、翻译、口头表达'],
  ['音高辨识','区分和再现声音高低、音程与旋律的天赋。','歌唱、调律、作曲'],
  ['节奏感','感知节拍与时间间隔，并稳定复现它们的天赋。','歌舞、合奏、协同劳动'],
  ['图案辨识','从复杂细节里发现重复规律与微小差异的天赋。','辨踪、织造、资料分析'],
  ['情绪感知','从语气、神情与动作中察觉情绪变化的天赋。','照护、调解、团队协作'],
  ['创意联想','在不同经验之间建立新联系、想到新办法的天赋。','讲故事、发明、创作'],
  ['嗅觉辨别','在混合气味中分辨细小差别的天赋。','料理、寻迹、调香'],
  ['味觉辨别','对食物中的细微味道和变化特别敏感。','品鉴、酿造、调味'],
  ['触觉分辨','用指尖辨认细微纹理与形状的天赋。','雕刻、纺织、修复'],
  ['色彩辨别','分辨相近颜色、明暗和色温的天赋。','染色、绘画、材料辨识'],
  ['方向感','感知身体方位并记住路线的天赋。','旅行、寻路、航行'],
  ['专注力','持续投入同一项任务并抵御干扰的天赋。','抄写、测量、训练'],
  ['手指灵活','快速精确地独立控制手指的天赋。','演奏、编织、装配'],
  ['听觉定位','根据声响判断来源位置与距离的天赋。','辨踪、协作、表演'],
  ['视觉搜索','从拥挤的视野中快速找出目标的天赋。','采集、质检、搜索'],
  ['运动模仿','看过动作后迅速理解并复现的天赋。','舞蹈、体操、手工'],
];
const SKILLS = `-190000|10|0:厨艺:把不同食材、火候和调味组合成一道好菜/2:食物保存:控制温度、盐分、湿度或干燥过程，延长食物保存时间
-9000|12|6:发酵:调节原料、温度与时间，让酿造及其他发酵过程稳定进行/8:烘焙:调配原料并控制醒发、炉温与烘烤时间
-190000|10|13:植物辨识:根据外形、气味和生长环境辨认植物/14:追踪:从脚印、断枝和其他环境痕迹辨认行进路线/15:垂钓:选用钓点、饵料与合适的时机/18:野外寻水:根据地形、植被和天气判断水源位置/19:生火:根据材料与环境条件稳定获得并维持火种
-10000|11|21:耕作:依照土地、天气与季节安排种植和农事/22:灌溉:引水并按土壤与作物分配用水/23:畜牧:辨认牲畜状态，安排放牧、饲料和照料/24:园艺:培育、修剪并养护多种植物/27:动物训练:让动物逐渐适应指令和协作
-3000|13|29:制盐:选择卤水并控制蒸发结晶
-190000|10|30:制器:选择材料并把它加工成适合使用的工具/31:雕刻:根据木、石或骨等材料的质地刻出形体和纹样/34:皮革加工:把原皮加工成稳定柔韧、适于制作物品的材料/35:编织:用草、藤、绳线等材料编出稳固的器物或织面/38:缝纫:让布料或皮革精确拼合/39:染色:用媒染和染浴让颜色均匀持久
-12000|12|41:制陶:处理陶土、塑形并控制干燥和烧制/43:纺织:处理纤维并控制经纬密度、纹样和布面质感/44:刺绣:用针脚在材料表面表现纹样/45:纺纱:将纤维捻成粗细和张力均匀的线
-4500|14|48:金属加工:通过铸造、锻打或切削把金属制成可用部件/50:首饰制作:切磨、搭配并固定不同饰品材料/51:玻璃工艺:处理玻璃原料并控制熔化、成形和冷却
-1500|15|52:锻造:通过加热、锤打和冷却使金属成形
-200|13|55:造纸:制备纤维浆并抄成均匀的纸张/56:装裱:为纸本和织物作品整平、衬托和加固
550|14|57:印刷:制备版面，控制上墨与转印效果
-190000|11|60:木工:量取尺寸并制作稳定的木质部件/62:造船:让船体具有足够的浮力、结构强度和稳定性/63:划船:根据水流和船体状态调整划桨与转向/64:野外搭建:用现有材料搭建能防风避雨的临时住处/65:辨路:结合地形和地标选择路线并保持方向/66:攀登:在陡峭地形中选择路线、抓点和落脚点/67:游泳:控制水中姿势、呼吸和体力分配
-7000|14|68:营造:依据用途、材料和受力条件搭建稳定结构/72:道路施工:处理路基、排水和路面材料
-3500|15|74:航海:结合风、水流和船舶状态控制航向/75:导航:借助位置观测和参照物确定方位与行程/76:驾驭:稳定控制早期车马或其他陆上役用交通工具/78:制图:把实地测量结果转换成清晰的地图
-190000|9|80:歌唱:稳定控制音准、音色和呼吸/81:舞蹈:编排并准确表现身体动作/82:讲故事:组织叙事节奏与细节，让听众跟上情节/84:打击乐:准确控制节奏、力度和音色/86:绘画:用线条、色彩和明暗描绘形体或组织画面/88:装饰设计:根据用途组织纹样、材料和配色
-4000|13|89:乐器演奏:用稳定的指法或气息控制音准、力度和音色/91:作曲:组织旋律、节奏和曲式/92:诗歌:用节奏、意象和结构表达情绪与思想/93:书法:用笔画、字形和章法组织文字/94:写作:把观察、见闻和复杂事项组织成清晰的文字/95:导演:统筹表演、空间和叙事的节奏/97:翻译:在不同语言之间准确传达含义与语气
-190000|10|98:照护:观察被照顾者的需求并提供持续帮助/99:护理:清洁、包扎并持续观察伤病变化/100:修补:判断损坏原因并选择合适的修复方式/101:教学:根据学习者表现调整讲解和练习/102:协商:协调不同人的利益并找到可接受的方案/103:纠纷调解:听取多方意见并化解矛盾/106:物资管理:在有限资源下安排存放、周转与分配
-6000|13|107:交易:判断需求、价值与时机，完成交换/108:仓储:按保质、周转与搬运条件安排库房/109:会计:记账、核对收支并识别数量差异
-3300|14|110:算术:熟练处理数量、比例与基本计算/111:几何:用图形与逻辑理解空间和形状关系/112:历法:辨认自然周期并组织成可使用的纪时规则/113:天文观测:持续记录天空变化并识别周期与异常/114:文献整理:归类、校勘并保存不同来源的记载/116:草药辨识:观察形态并区分相近的传统药用植物
1500|15|118:实验设计:控制变量并设置可重复的对照/119:测量:用仪器或参照物估计尺寸、距离及其误差
1800|15|120:机械维修:根据运转状况排查并修复机械故障/122:摄影:借助取景、光线和曝光表现画面/123:交通调度:协调交通工具、线路与运行时刻
1870|16|125:电路维修:根据线路结构找出并修复电气故障/126:驾驶:在不同路况下稳定控制机动车辆/127:录音:安排拾音、增益和各音轨的平衡/128:剪辑:安排镜头、声音和片段的顺序及节奏
1905|17|129:飞行:在各个飞行阶段稳定操控航空器/131:影像诊断:根据成像辨认身体结构与异常
1945|16|132:编程:把任务和规则转化为可靠的程序/133:数据分析:清理数据并从数量关系中提炼结论/134:电子设计:设计和调试电子装置
1990|13|136:建模:构建可用的三维结构、拓扑和材质/137:游戏设计:用规则、反馈与关卡组织互动体验
-190000|11|138:石器制作:选择并加工石料以形成合用的刃口|-1800
-3300|12|140:抄写:手工复制书籍或文书并保持文本准确|1910
-1700|15|142:帆船操控:依风向调整船帆及航向以保持船速
-1200|14|143:皮甲制作:拼接并加固护具使其贴合身体|1790
-900|14|144:弓术:掌握开弓、瞄准和稳定发力/145:摔跤:用重心变化与技术控制对手/187:武术:掌握攻防动作、步法与身体控制
850|15|146:活字排版:把字模排成版面并校正错字和留白|1975
1780|16|147:蒸汽机操作:调节压力和供汽使动力设备平稳工作|1970
1850|15|148:新闻采访:核实线索并通过提问取得可用材料/149:平面设计:用版式、图形与文字清楚传达信息
1890|15|150:电影表演:在镜头前维持连贯的动作、情绪和节奏/151:电影摄影:用镜头、光线和运动组织画面叙事
1900|16|152:汽车维修:诊断车辆故障并检修机械与电子部件/153:供应链管理:协调供货、库存和运输以应对需求变化
1920|16|154:广播主持:用声音和节奏组织现场节目/155:工业设计:在功能、结构与量产工艺之间取得平衡
1930|16|156:飞行导航:用航图与仪表判断航向并规划飞行/157:运动训练:安排专项练习与恢复来提升竞技表现
1863|14|160:足球:处理传接、跑位和射门中的时机
1867|15|161:拳击:控制步法、距离和出拳节奏
1891|14|158:篮球:运用跑位、控球和投篮协作得分/159:乒乓球:读取旋转和落点并组织回合
1955|16|162:质量管理:追踪缺陷来源并改进生产流程/163:自动化:用传感器与控制系统稳定重复流程
1965|16|164:软件架构:组织模块、接口和数据流以支持维护/165:计算机图形:用算法表现几何、材质和光照
1975|15|166:芯片设计:组织电路结构并验证逻辑与时序/167:数字音频:处理、混合和修复数字声音
1985|16|168:产品设计:验证用户需求并改进产品结构与体验/169:用户研究:通过访谈与测试理解用户的需求和行为
1993|14|170:网页开发:实现网页界面、交互与浏览器兼容性/171:网络管理:配置网络并诊断连接和性能问题/172:数字绘画:用数字工具完成构图、色彩与笔触表达
1995|15|173:信息安全:识别系统风险并制定防护措施/174:交互设计:安排界面反馈、流程和状态以支持操作/175:数字特效:把数字图像与实拍画面融合成连贯镜头
2000|13|176:电子竞技:在竞技游戏中练习操作、判断和团队协作/177:短片制作:组织镜头、叙事与剪辑完成短片
2005|15|178:网络运营:维护线上社群并根据反馈调整内容/179:数据可视化:将数据变成能准确传达信息的图表/180:移动开发:为手机实现流畅而可靠的应用
2010|15|181:无人机操控:规划航线并在变化的环境中稳定飞行/182:云平台运维:管理云端服务的容量、监控和故障恢复/183:短视频创作:用短时长的视听表达讲清主题/184:直播主持:实时组织内容、回应观众并维持节奏
2013|16|185:机器学习:选择数据与模型并检验预测质量/186:增强现实:把数字内容对齐到真实空间与画面`.trim().split('\n').flatMap(line=>{
  const [since,minAge,entries,until]=line.split('|');
  return entries.split('/').map(entry=>{
    const [index,name,description]=entry.split(':');
    return {seed:Number(index)+TRAITS.length,name,description:description+'。',since:Number(since),until:until?Number(until):Infinity,minAge:Number(minAge)*12};
  });
});
const EXTRA_TRAITS=`握力:手部抓握与持续发力特别强
平衡感:在窄处、斜坡和晃动中稳住身体
耐寒:在寒冷中保持体温与灵活
耐渴:长时间缺水仍能维持状态
愈合力:伤口与劳损恢复得快
夜视:在昏暗光线下看清细节
敏锐听力:能听见极细微的声音
投掷准度:扔出的东西落点精准
弹跳力:起跳高度与距离出众
水性:在水中自然放松，浮得稳游得快
耐痛:能承受明显的疼痛而不失控
消化力:什么都吃得下，吸收得好
手稳:双手长时间保持稳定不抖
晨间精力:一早醒来就精神饱满
心算:不借工具就能快速算出结果
逻辑推理:从已知条件一步步推出结论
抽象思维:把具体事物归纳成一般规律
类比能力:在不同事物间找到相似结构
好奇心:对新事物总想弄个明白
工作记忆:脑中同时处理多件事不乱
长期记忆:多年前的事也记得清楚
面孔记忆:见过一面的人就认得
名字记忆:听过的名字很少忘记
数字记忆:一串数字过目不忘
时间感:不看时间也能估得很准
估距:目测距离误差很小
估重:掂一掂就知道有多重
预判:提前猜到事情会怎么发展
谋略:善于安排步骤、权衡得失
规律学习:很快摸清一件事的门道
语法感:一听就知道句子通不通
口音模仿:能学像各地的口音
词汇量:记得住并用得出大量词语
想象力:脑中能浮现生动具体的画面
审美力:一眼看出什么好看、什么别扭
色彩记忆:记得住见过的颜色
形状记忆:记得住物体的轮廓细节
空间记忆:走过一遍的地方都记得布局
音色辨别:分得清相似声音的细微差别
和声感:听得出几个声音是否和谐
耐心:能长时间等待和重复而不烦躁
毅力:认定的事能坚持很久
冷静:危急时刻依旧头脑清楚
胆量:面对危险敢于上前
乐观:困境中也看得到出路
幽默感:能让周围的人笑出来
同理心:设身处地体会他人的处境
说服力:三言两语就让人改变主意
口才:说话条理清楚、引人入胜
领导力:众人愿意听从其安排
合作性:与人配合默契
感染力:情绪能带动身边的人
自律:不用人管也能按计划行事
好胜心:越有竞争越能发挥
适应力:换了环境很快就能习惯
抗压力:压力之下依然能正常发挥
细心:很少遗漏细节
条理性:做事有先后、有章法`.split('\n').map((line,i)=>{const [name,description]=line.split(':');return {seed:1000+i,name,description:description+'。'};});
const ABILITIES = TRAITS.map(([name,description,examples],seed)=>({seed,name,description,examples}))
  .concat(SKILLS,EXTRA_TRAITS)
  .map(ability=>{
    const rng=randomFor(7001+ability.seed*857,0xbb67ae85);
    let multiplier=2*Math.floor(rng()*(TOTAL/2))+1;
    if(multiplier%5===0)multiplier+=2;
    return {...ability,multiplier:BigInt(multiplier),offset:BigInt(Math.floor(rng()*TOTAL))};
  });
const ABILITY_INDEX_BY_NAME=new Map(ABILITIES.map(({name},i)=>[name,i]));
// Hand-authored biographies keyed by the existing person ID.

const historicalProfile = id => owns(HISTORICAL_PROFILES, id) ? HISTORICAL_PROFILES[id] : null;
const historicalProfileWishes = new Map();
for (const [,,,wishes] of Object.values(HISTORICAL_PROFILES)) {
  for (const [,zh,en] of wishes) historicalProfileWishes.set(zh,en);
}


// Replacements are applied only when the original wish fails an identifiable fit check.

for(const texts of Object.values(HISTORICAL_WISH_REPLACEMENTS)){
  historicalProfileWishes.set(...texts);
}
for(const phases of Object.values(HISTORICAL_WISH_FIXES)){
  for(const [,zh,en] of phases)historicalProfileWishes.set(zh,en);
}
const ELECTED_OFFICE_COUNTRIES=new Set(['US','GB','CA','AU','NZ','IN','JP','ZA','BR','AR','CL','MX','KR','PH','IS','IE','IL']);
const EAST_ASIAN_EXAM_COUNTRIES=new Set(['CN','TW','HK','MO','KR','KP','VN']);
const ZHANG_QIAN_ID=43617863174;
const DAVID_RICARDO_ID=83617642782; // Ricardo worked as a stockbroker before writing on economics.
function correctedHistoricalWish(id,historical,age,year,wish){
  const personal=lastWhere(HISTORICAL_WISH_FIXES[id],([fromAge])=>age>=fromAge);
  if(personal)return {text:personal[1],kind:'famous',id:0};
  if(!wish)return wish;

  const {occupation,country,categoryIndex}=historical;
  const text=wish.text;
  const rawTitle=historicalById.get(id)?.[3]??historical.title;
  const rulerWithElection=categoryIndex===2&&/(总统|首相|总理)/.test(rawTitle)&&
    (ELECTED_OFFICE_COUNTRIES.has(country)||country==='FR'&&year>=1870||country==='DE'&&year>=1949);
  const mathematician=occupation==='MATHEMATICIAN'||/数学家/.test(rawTitle);
  const officeExam=categoryIndex===4&&(!EAST_ASIAN_EXAM_COUNTRIES.has(country)&&year<1800||country==='CN'&&year<605);

  let correction;
  if(occupation==='ASTRONAUT'&&age>=14*12)correction=age<18*12?'training':'flight';
  else if(occupation==='ECONOMIST'&&categoryIndex===6&&id!==DAVID_RICARDO_ID&&/小买卖|橱窗|生意|起步的钱|合伙人|大买卖|公司|账面|产业/.test(text)){
    correction=age<18*12?'economyYouth':age<55*12?'economy':'economyElder';
  }else if(rulerWithElection&&text==='希望儿孙们别为了这把椅子反目')correction='elected';
  else if(year<1200&&text==='想把家里的钟拆开看看')correction='clock';
  else if(year<1400&&text==='希望能有一间自己的小实验室'&&(mathematician||occupation==='LINGUIST'||occupation==='PHILOSOPHER'))correction='earlyStudy';
  else if(year<1450&&text==='希望研究的钱能批下来')correction='earlySupport';
  else if(text==='希望明天观测是个晴天'){
    if(mathematician||occupation==='COMPUTER SCIENTIST'||occupation==='LINGUIST')correction='computation';
    else if(occupation==='CHEMIST')correction='laboratory';
  }else if(year<1200&&mathematician&&text==='希望这个实验能成功')correction='proof';
  else if(year<1500&&text==='希望这次稿子别被退回来')correction='manuscript';
  else if(year<500&&text==='希望第一本书能出版')correction='scholarship';
  else if(officeExam&&text==='希望这次考试能中')correction='official';
  else if(officeExam&&text==='希望能考个好名次让家里高兴')correction='childhoodReading';
  else if(occupation==='DANCER'&&/练琴|嗓子|没写完的曲子|写出一首/.test(text))correction=age>=55*12?'danceLate':'dance';
  else if(occupation==='SCULPTOR'&&text==='希望能画出心里那种颜色')correction='marble';
  else if(id===ZHANG_QIAN_ID&&text==='想知道海的那边是什么')correction='overland';
  return correction?{text:HISTORICAL_WISH_REPLACEMENTS[correction][0],kind:'famous',id:0}:wish;
}

// The complete list of historical talents, keyed by card identity.


function curatedTalents(talents) {
  return talents.map(([name,rank,fromAge]) => ({
    i:ABILITY_INDEX_BY_NAME.get(name), rank, tier:tierForRank(rank), fromAge,
  }));
}
const ABILITY_ERAS=[...new Set(ABILITIES.flatMap(({since,until})=>[since,until]).filter(Number.isFinite))].sort((a,b)=>a-b);
const ABILITY_POOLS=ABILITY_ERAS.map(year=>ABILITIES.flatMap((ability,i)=>
  !ability.minAge||year>=ability.since&&year<ability.until?[i]:[],
));
function abilityRanks(identity,year){
  const index=BigInt(identity.id-1);
  const era=lastIndexWhere(ABILITY_ERAS,since=>since<=year);
  return ABILITY_POOLS[Math.max(0,era)].map(i=>({i,rank:rankAt(ABILITIES[i],index)}));
}
function abilities(identity,age,year,aptitude){
  const ranks=abilityRanks(identity,year),tags=[];
  for(const {i,rank} of ranks){
    if(rank>RARITIES[1].threshold)continue;
    const ability=ABILITIES[i];
    tags.push({i,rank,tier:tierForRank(rank)});
  }
  const early=earlyTalent(identity,age);
  if(early)tags.push(early);
  return tags.sort((a,b)=>a.rank-b.rank);
}
// A few people born long before a modern craft existed still carry a rare gift for it.
const MODERN_TALENTS=ABILITIES.flatMap((ability,i)=>ability.since>=1850&&ability.minAge?[i]:[]);
function earlyTalent(identity,age){
  if(identity.historical||age<96)return null;
  const index=BigInt(identity.id-1),lucky=randomFor(identity.id,0x7e1a0c31)()<.02;
  let best=null;
  for(const i of MODERN_TALENTS){
    if(ABILITIES[i].since<=identity.birth+110)continue;
    const rank=rankAt(ABILITIES[i],index);
    if(rank<=RARITIES[2].threshold||lucky&&rank<=RARITIES[1].threshold)if(!best||rank<best.rank)best={i,rank,tier:tierForRank(rank),early:true};
  }
  return best;
}
// Careers that can put a rare talent to use; anyone else with that talent is working against it.
const CAREER_FIT=[
  ['足球',/足球|运动员|教练/,'足球运动员'],['篮球',/篮球|运动员|教练/,'篮球运动员'],['乒乓球',/乒乓|运动员|教练/,'乒乓球运动员'],
  ['拳击',/拳击|运动员|教练/,'拳击手'],['运动训练',/运动员|教练/,'教练'],['电子竞技',/电竞|主播/,'电竞选手'],
  ['编程',/程序|工程师|研究/,'程序员'],['软件架构',/程序|工程师/,'程序员'],['网页开发',/程序|工程师|设计/,'程序员'],['移动开发',/程序|工程师/,'程序员'],
  ['机器学习',/程序|工程师|研究|分析/,'算法工程师'],['数据分析',/分析|研究|会计|程序/,'数据分析师'],['信息安全',/程序|工程师/,'安全工程师'],
  ['云平台运维',/程序|工程师|运维/,'运维工程师'],['芯片设计',/工程师|研究/,'芯片工程师'],['电子设计',/工程师|研究|维修/,'电子工程师'],
  ['歌唱',/歌手|音乐|主播|演员/,'歌手'],['作曲',/音乐|歌手/,'音乐人'],['乐器演奏',/音乐|歌手/,'乐手'],['电影表演',/演员/,'演员'],
  ['绘画',/画|设计|艺术/,'画家'],['数字绘画',/画|设计/,'插画师'],['写作',/作家|作者|记者|编辑|创作者/,'作家'],['诗歌',/诗人|作家|编辑/,'诗人'],
  ['导演',/导演|摄影|创作者/,'导演'],['电影摄影',/摄影|导演/,'摄影师'],['短视频创作',/创作者|主播/,'网络创作者'],['飞行',/飞行员/,'飞行员'],
].map(([name,fits,job])=>({i:ABILITY_INDEX_BY_NAME.get(name),fits,job}));
function careerTalent(tags,year,age){
  if(year<1950||age<216)return null;
  let best=null;
  for(const fit of CAREER_FIT){
    const tag=tags.find(tag=>tag.i===fit.i&&!tag.early&&tag.tier>=2);
    if(tag&&(!best||tag.rank<best.tag.rank))best={...fit,tag};
  }
  return best;
}
const EPOCHS = [
  [-189999,-49999,7.8561,2,2_000_000,.41,.14,52],
  [-49999,-7999,1.13779,2_000_000,5_000_000,.43,.12,51],
  [-7999,1,46.02533,5_000_000,300_000_000,.44,.11,53],
  [1,1201,26.59134,300_000_000,450_000_000,.43,.1,55],
  [1201,1651,12.782,450_000_000,500_000_000,.42,.10,55],
  [1651,1751,3.17193,500_000_000,795_000_000,.40,.09,56],
  [1751,1851,4.04624,795_000_000,1_265_000_000,.39,.08,58],
  [1851,1901,2.90024,1_265_000_000,1_656_000_000,.34,.07,60],
  [1901,1951,3.39020,1_656_000_000,2_499_000_000,.26,.05,66],
  [1951,2001,6.06499,2_499_000_000,6_149_000_000,.13,.027,73],
  [2001,2011,1.364,6_149_000_000,6_986_000_000,.075,.013,76],
  [2011,2023,1.69028,6_986_000_000,7_963_500_000,.046,.009,79],
  [2023,2027,.51,7_963_500_000,8_250_000_000,.037,.007,80],
].map(row=>[row[2],row]);
const REGIONS = ['东非','西亚','南亚','东亚','欧洲','北非','美洲','东南亚','大洋洲','西非'];
const REGIONAL_WEIGHTS = [
  [100,0,0,0,0,0,0,0,0,0],
  [56,12,8,7,4,5,0,3,2,3],
  [9,16,19,26,12,8,3,3,1,3],
  [5,11,24,30,13,5,5,3,1,3],
  [5,9,25,29,15,4,5,4,1,3],
  [4,8,23,30,17,4,4,5,1,4],
  [4,8,22,30,18,4,5,5,1,4],
  [5,6,21,28,19,3,9,5,1,3],
  [5,6,21,24,18,3,12,6,1,4],
  [7,6,24,22,11,4,13,7,1,5],
  [9,6,25,19,8,5,13,8,1,6],
  [10,6,25,17,8,5,13,8,1,7],
  [12,6,24,14,7,6,13,8,1,9],
];
const AGRARIAN_WORK=/农|耕|牧|采集|编篮|制绳|摘果|樵|渔民|放羊/;
const PROFILES = {
  // [male given names, female given names, family or bynames, art, livelihoods]
  early:['阿卡/纳鲁/伊塔/乌安/阿罗/桑努/塔姆/洛卡','伊拉/娜拉/乌玛/阿沙/艾纳/米卡/苏安/塔娅','岩雀/赤石/小鹿/北风/芦苇/细雨/白羽/星火','tribal','采集者/制石人/猎手/采蜜人/火种照看者/编篮人'],
  chinaEarly:['昌/羽/成/武/启/丰/吉/安/季/平','姬/姜/瑶/兰/婉/宁/桑/辛/芷/妤','田/陈/宋/韩/吴/郑/周/秦/梁/许/孟/李/赵/冯/邓/任/吕/张/王/杨/郭/朱/高','han','农人/陶工/制弓人/木匠/织户/盐工/赶车人/磨坊帮工'],
  chinaImperial:['明远/元和/庆安/伯安/德明/子宁/仲平/景文/守义/安成/存善/彦青/如松/伯玉','阿莲/素月/玉娘/静娘/小满/春桃/清禾/芸娘/荷香/阿梅/云英/月娥/翠珠/阿绣','陈/吴/赵/沈/周/王/孙/李/郑/钱/林/何/杨/柳/徐/陆/张/许/朱/黄/宋/冯/罗/胡/刘/梁','han','农户/制纸人/织工/挑夫/木匠/卖茶人/药铺帮工/陶工/船工'],
  chinaModern:['建国/志远/子航/伟民/文泽/明宇/永安/浩然/志成/海平/嘉乐/立新','雨桐/晓梅/丽华/秋萍/思宁/佳怡/欣悦/子涵/文静/雨薇/慧珍/佳敏','张/王/陈/李/刘/黄/吴/赵/林/何/杨/周/朱/徐/罗/梁/谢/许/邓/韩','modern','教师/司机/车间工人/厨师/护士/店员/工程师/果农/邮递员'],
  japan:['太郎/一郎/次郎/义直/清次/新吉/宗助/彦三/定吉/康平','阿菊/阿梅/小春/阿松/小夜/阿鹤/铃/千代/志乃/阿花','石井/田中/藤原/佐藤/山本/小林/高桥/井上/松田','han','农人/木匠/织工/渔民/制陶人/店铺帮工'],
  india:['阿南达/拉维/戈帕尔/南达/阿迪蒂亚/维贾亚/苏达尔山/德瓦/马达夫/维什努','米拉/乌玛/卡维塔/卡玛拉/拉塔/高丽/西塔/玛拉/帕德玛/沙萝迦','达塔/森/达斯/拉奥/古普塔/库马尔/夏尔马','drape','农人/磨坊帮工/陶工/织工/牧人/香料商贩/油灯匠/挑水人'],
  indoModern:['阿里夫/拉赫曼/阿迪/巴尤/哈桑/里扎/法里德/达尔马','阿尤/拉妮/蒂卡/尤莉/维达/蒂薇/玛雅/丽娜','普特拉/萨普特拉/维贾亚/萨里','modern','教师/渔民/商店店员/司机/邮递员/护士/裁缝'],
  southeast:['阿贡/瓦扬/古德/达尔马/阿南/苏拉/詹达/维拉','斯丽/蒂薇/阿尤/达拉/占塔/拉蒂/阿妮/玛雅','稻香/雨季/白鹭/河湾/木棉','drape','稻农/制篮人/捕鱼人/染布工/船匠/赶集小贩'],
  tamil:['坎南/马兰/塞尔万/阿鲁兰/维兰/帕兰尼/库马兰/穆图','瓦莉/卡妮/阿穆达/米娜/蓬妮/卡亚尔/坦加姆/塞尔薇','穆图/坎南/维兰','drape','稻农/纺纱人/捕鱼人/陶工/卖花人/织工/赶集小贩'],
  iran:['阿尔达希尔/巴赫拉姆/纳尔塞/霍尔米兹德/瓦尔丹/米赫尔达特/沙普尔/法尔哈德','阿娜希塔/鲁达贝/阿扎德/帕丽/阿尔忒米西亚/古尔娜尔/霍玛/米特拉','米赫尔/巴赫拉姆/达里乌什','wrap','牧人/织工/陶工/修渠人/磨坊帮工/驿站帮工/染布工'],
  persian:['礼萨/侯赛因/阿巴斯/马吉德/巴赫拉姆/哈米德/法尔哈德/纳赛尔','法丽德/设林/蕾拉/帕丽萨/雅丝敏/玛丽亚姆/萨拉/尼卢法尔','侯赛尼/拉希米/卡里米/阿米尼/努里','wrap','织工/农人/陶工/木匠/赶驼人/染布工/烘饼师'],
  swahili:['贾马尔/哈桑/贾法尔/哈米西/卡西姆/朱马/哈米德/阿里','阿米娜/莱拉/扎伊娜布/阿莎/哈利玛/玛丽亚姆/阿米拉/法蒂玛','哈桑/阿里/朱马/马苏德','wrap','渔民/编篮人/市集商贩/码头工/染布工/木匠/椰农'],
  nileLate:['阿波罗/塞拉皮翁/赫拉克利德斯/托勒迈奥斯/哈里波克拉特斯/伊西多罗斯','赫拉伊斯/塔伊斯/尤多西娅/克莱娅/贝勒尼基/索菲娅/菲罗忒拉','河湾人/南岸人/船工之家','egypt','船工/尼罗河农人/制陶人/编席工/磨坊帮工/面包师/渔民'],
  westAncient:['纳布·伊丁/伊鲁姆/巴鲁/阿达德/拉马苏/恩利尔/伊丁/伊什梅','伊娜娜/塔什美图/阿玛特/尼娜/贝拉特/阿雅/塔巴妮/伊拉特','陶工之子/河西人/织户之家/来自东渠','drape','泥砖匠/牧羊人/制陶人/运粮人/纺织工/耕作者'],
  west:['哈桑/奥马尔/优素福/伊斯梅尔/哈立德/阿里/萨利姆/易卜拉欣/穆萨/卡里姆/艾哈迈德','法蒂玛/莱拉/玛丽亚姆/扎伊娜布/阿伊莎/阿米娜/萨尔玛/雅斯敏/纳迪娅/哈迪贾','本·哈桑/本·优素福/本·穆萨/本·萨利姆','wrap','陶工/农人/赶驼人/木匠/染布工/香料商贩/驿站帮工/面包师'],
  mediterranean:['盖乌斯/马库斯/提图斯/卢基乌斯/费利克斯/尼坎德罗斯/腓力/狄奥尼西奥斯/克里昂','尤利娅/奥克塔维娅/莉维娅/福斯塔/普里玛/菲拉/泰娅诺/墨利忒/阿瑞忒','瓦莱里乌斯/弗拉维乌斯/科尔内利乌斯/塞孔杜斯','roman','橄榄农/制瓦工/陶工/渔民/磨坊帮工/船员/羊倌/搬运工'],
  europe:['托马斯/马丁/彼得/扬/约翰/伊万/雅各布/安德烈/尼古拉/亨利/保罗/马泰奥','安娜/伊丽莎白/海伦娜/阿格妮丝/玛格丽特/卡塔琳娜/索菲娅/玛尔塔/贝娅特丽丝/约翰娜/玛丽','米勒/施密特/贝克/彼得森/诺瓦克/杜邦/泰勒/费舍尔/克劳斯','cap','佃农/磨坊工/牧羊人/制鞋匠/铁匠/裁缝/面包师/码头工'],
  egypt:['阿蒙摩斯/霍里/帕内赫西/帕赫里/哈伊/潘赫西/纳赫特/门图','梅丽特/塔伊塞特/穆特梅里/娜芙蕾/亨努特/伊西特/塔赫内特/奈杰梅特','河湾人/棕榈园人/陶户之家','egypt','船工/尼罗河农人/制陶人/编席工/搬运工/面包师/渔民'],
  africa:['科菲/夸梅/科乔/夸库/奥卢/阿德/萨努/穆萨/科阿梅/雅库巴','阿玛/阿夸/阿杜瓦/阿贝娜/阿基瓦/阿米娜/萨拉/阿约/亚娅/法图','阿德耶米/巴洛贡/奥科罗/迪亚洛/萨诺','wrap','农人/染布工/牧人/捕鱼人/陶工/制篮人/市集商贩'],
  americaEarly:['巴拉姆/阿豪/伊察姆/基尼奇/纳乌阿/夸乌特利/托奇特利/科阿特尔','伊什切尔/伊什奇克/萨西尔/希洛嫩/索奇特尔/米娅瓦特尔/梅茨特利/基亚维特尔','玉米/雨水/河湾/白云','woven','玉米农/制陶人/织工/采集者/渔民/石匠'],
  andes:['因蒂/图帕克/瓦曼/鲁米/阿马鲁/库西/坎查','基利亚/苏玛克/西萨/丘斯卡/帕里亚/乌米娜/奇斯卡','山谷/细雨/白石','woven','梯田农人/牧人/织工/制绳人/制陶人/采集者'],
  spanish:['米格尔/路易斯/胡安/卡洛斯/迭戈/拉斐尔/罗萨里奥/何塞/塞巴斯蒂安','露西亚/玛利亚/伊内斯/卡门/安娜/克拉拉/露易莎/加布里埃拉/埃莱娜','加西亚/罗哈斯/洛佩斯/托雷斯/马丁内斯/佩雷斯/里韦拉/科尔特斯','modern','农人/司机/厨师/店员/渔民/教师/裁缝/护士'],
  north:['詹姆斯/威廉/丹尼尔/托马斯/利亚姆/本杰明/约瑟夫/马修','艾玛/艾米莉/玛格丽特/露丝/伊丽莎白/玛丽/索菲娅/安娜','史密斯/威尔逊/布朗/米勒/戴维斯/罗宾逊/安德森','modern','店员/司机/厨师/技术工/教师/工厂工人/护士/果农'],
  korea:['敏洙/在贤/成浩/东旭/俊浩/志勋/永植/相宇/炳哲/光洙/正浩/泰民/贤宇/石甫/大成/德守/斗植/万石/甲石/顺吉/成万/奉吉/敏俊/道允/时宇/俊瑞/夏俊/宇振/在民/承宪/东建/贤俊','智恩/秀珍/敏静/惠英/善美/恩惠/玉顺/英淑/美京/贞淑/恩珠/瑞妍/智媛/恩智/顺伊/粉伊/末顺/福姬/秀妍/河恩/智友/瑞允/夏恩/允瑞/多恩/彩媛/明淑/贞子/顺任/英姬','金/李/朴/崔/郑/姜/赵/尹/张/林/韩/吴/徐/申/权/黄/安/宋/柳/洪/全/高/文/梁/孙/裴/白/许/南/卢','han','稻农/渔民/陶工/木匠/织工/盐工/赶集小贩/樵夫/铁匠/挑夫'],
  eastafrica:['阿贝贝/海尔/特斯法耶/格塔丘/奥蒂诺/卡马乌/姆万吉/基普乔格/奥乔拉/伊萨亚斯/约哈内斯/穆格/基巴基/恩贡吉/瓦伊纳伊纳/奥佩卡/鲁托/穆塞韦/卡加梅/姆布古阿','阿斯特/梅塞雷特/蒂鲁内什/万吉鲁/阿基尼/纳卡托/阿特诺/扎拉/默西/伊吉/万布伊/尼亚姆布拉/阿戴/阿约/奇波/赫鲁伊/梅克德斯/洛姆/卡内姆/基莫','特斯法耶/格布雷/梅科宁/卡马乌/姆万吉/奥蒂诺/基普罗诺/奥乔拉/穆加贝/恩卡塔/奥孔/瓦玛拉/阿伯拉/德斯塔/海莱/卡伊塔/基贝特/姆巴加/尼雷尔/奥丁加','wrap','牧人/农人/咖啡农/织工/铁匠/赶集小贩/渔民/制陶人/挑水人'],
  turkish:['穆斯塔法/艾哈迈德/穆罕默德/哈桑/奥斯曼/埃姆雷/布拉克/凯末尔/阿尔斯兰/哈坎/切廷/厄梅尔/塞利姆/伊布拉欣/叶尔丹/穆拉特/巴伊拉姆/塔尔坎','艾谢/法特玛/泽伊内普/埃利夫/梅尔维/哈蒂杰/埃米内/居尔/塞维姆/艾丝拉/德米特/尤尔达/图芭/居尔泰金/菲丽兹/纳兹勒','耶尔马兹/卡亚/德米尔/沙欣/切利克/阿伊丁/厄兹蒂尔克/阿尔斯兰/多安/科奇/于尔德兹/奥兹坎/恰克尔/科尔克马兹','wrap','农人/织毯工/牧人/陶工/铜匠/面包师/驼队帮工/香料商贩'],
  russian:['伊万/德米特里/谢尔盖/阿列克谢/米哈伊尔/尼古拉/安德烈/弗拉基米尔/鲍里斯/尤里/瓦西里/彼得/亚历山大/格里高利/费奥多尔/帕维尔/列昂尼德/维克多','娜塔莎/奥尔加/伊琳娜/塔季扬娜/安娜斯塔西娅/叶卡捷琳娜/玛丽亚/斯维特兰娜/柳德米拉/加琳娜/叶莲娜/瓦莲京娜/尼娜/达里娅/克谢尼娅/阿克西尼娅','伊万诺夫/彼得罗夫/斯米尔诺夫/波波夫/索科洛夫/库兹涅佐夫/莫罗佐夫/沃尔科夫/列别杰夫/科兹洛夫/诺维科夫/费多罗夫/米哈伊洛夫/巴甫洛夫/谢苗诺夫/斯捷潘诺夫','cap','农奴/伐木工/铁匠/马车夫/织工/磨坊工/渔民/皮匠/面包师'],
  british:['约翰/威廉/托马斯/詹姆斯/乔治/亨利/理查德/爱德华/查尔斯/罗伯特/沃尔特/休/杰弗里/弗雷德里克/阿瑟/哈里/奥利弗/杰克','玛丽/伊丽莎白/安妮/简/玛格丽特/凯瑟琳/艾丽丝/萨拉/埃莉诺/艾米莉/夏洛特/艾达/弗洛伦斯/伊迪丝/露西/格蕾丝','史密斯/琼斯/威廉姆斯/布朗/泰勒/戴维斯/埃文斯/威尔逊/约翰逊/罗伯茨/沃克/赖特/汤普森/怀特/休斯/格林/霍尔/伍德','cap','佃农/磨坊工/牧羊人/制鞋匠/铁匠/裁缝/面包师/码头工/织工'],
  iberian:['胡安/何塞/安东尼奥/弗朗西斯科/曼努埃尔/佩德罗/迭戈/米格尔/路易斯/费尔南多/阿隆索/罗德里戈/哈维尔/巴勃罗/卡洛斯/哈辛托','玛丽亚/卡门/伊莎贝尔/安娜/胡安娜/伊内斯/卡塔利娜/露西亚/特蕾莎/罗莎/皮拉尔/多洛雷斯/梅塞德斯/埃尔维拉','加西亚/费尔南德斯/冈萨雷斯/罗德里格斯/洛佩斯/马丁内斯/桑切斯/佩雷斯/戈麦斯/马丁/希门尼斯/鲁伊斯/埃尔南德斯/迪亚斯/莫雷诺/阿尔瓦雷斯','cap','佃农/牧羊人/葡萄农/铁匠/裁缝/面包师/渔民/陶工'],
  italian:['朱塞佩/乔瓦尼/安东尼奥/马可/卢卡/弗朗切斯科/彼得罗/保罗/洛伦佐/亚历山德罗/安德烈亚/马泰奥/朱利奥/恩里科/卡洛/菲利波','玛丽亚/朱莉娅/索菲娅/基娅拉/弗朗切斯卡/卢恰/罗莎/安娜/埃莱奥诺拉/比安卡/卡特琳娜/伊莎贝拉/阿尔达/朱塞平娜','罗西/鲁索/费拉里/埃斯波西托/比安奇/罗马诺/科伦坡/里奇/马里尼/格雷科/布鲁诺/加洛/孔蒂/德卢卡/科斯塔/乔达诺','cap','佃农/葡萄农/石匠/铁匠/织工/面包师/渔民/陶工/羊毛工'],
  french:['让/皮埃尔/路易/米歇尔/菲利普/弗朗索瓦/雅克/亨利/安德烈/勒内/纪尧姆/尼古拉/于贝尔/埃蒂安/朱利安/马蒂厄','玛丽/让娜/凯瑟琳/伊莎贝尔/苏菲/卡米耶/玛格丽特/路易丝/安托瓦内特/克莱尔/玛蒂尔德/朱丽叶/若瑟芬/伊莲娜','马丁/贝尔纳/杜邦/迪朗/勒菲弗/莫罗/西蒙/洛朗/米歇尔/加尼耶/卢梭/布朗/吉拉尔/博纳尔/勒梅特/富尼耶','cap','佃农/葡萄农/磨坊工/铁匠/裁缝/面包师/织工/马车夫'],
  brazil:['若昂/若泽/安东尼奥/弗朗西斯科/卡洛斯/保罗/佩德罗/卢卡斯/加布里埃尔/拉斐尔/马科斯/路易斯/费利佩/蒂亚戈/达尼洛/马特乌斯','玛丽亚/安娜/弗朗西斯卡/安东尼娅/阿德里亚娜/朱莉安娜/玛西娅/费尔南达/帕特里夏/阿琳/卡米拉/布鲁娜/莱蒂西亚/拉丽莎','席尔瓦/桑托斯/奥利维拉/苏扎/罗德里格斯/费雷拉/阿尔维斯/佩雷拉/利马/戈麦斯/科斯塔/里贝罗/马丁斯/卡瓦略/阿劳若/梅洛','modern','农人/甘蔗工/咖啡农/渔民/店员/司机/厨师/裁缝'],
  vietnam:['文雄/文明/明俊/德胜/春长/光海/国宝/文安/成功/文勇/玉山/德寿/文战/友福/春福/世荣/克孝/文才','氏兰/氏梅/氏香/秋江/玉英/氏和/凤/春花/氏莲/金银/氏燕/青竹/氏翠/秋菊/氏玄/明珠','阮/陈/黎/范/黄/潘/武/邓/裴/杜/胡/吴/段/林/丁/郑','drape','稻农/渔民/编篮人/陶工/船夫/赶集小贩/织工/木匠'],
  thai:['颂猜/巴颂/索拉/阿南/差猜/威猜/通猜/他信/班汉/沙玛/巴育/颂萨/他威/甘朋/差瓦立/汶玛','玛丽/素帕/玛莉卡/甘雅/帕维/拉妲/娜帕/素达/尼帕/英拉/帕丽/婉娜/素丽/金达/萍萍','西里/差伦/本纳/通普/萨瓦特/甘塔/西那瓦/占西里/素旺/本雅/差猜旺/通塔/拉达纳/西塔','drape','稻农/渔民/编篮人/船夫/赶集小贩/织工/木匠/象夫'],
  filipino:['何塞/胡安/马里亚诺/安德烈斯/罗德里戈/马克/约翰/安东尼奥/曼努埃尔/拉蒙/费迪南/贝尼尼奥/埃米利奥/弗朗西斯科/维森特/阿波利纳里奥','玛丽亚/罗莎/卡门/克里斯蒂娜/安娜/玛丽/科拉松/格洛丽亚/特蕾西塔/莉萨/梅/约瑟芬/内妮/米拉','桑托斯/雷耶斯/克鲁斯/巴蒂斯塔/奥坎波/门多萨/加西亚/托雷斯/德拉克鲁斯/阿基诺/马科斯/拉莫斯/弗洛雷斯/维拉/卡斯蒂略/纳瓦罗','drape','稻农/渔民/编篮人/船夫/赶集小贩/椰农/木匠/裁缝'],
  southasiaMuslim:['穆罕默德/阿里/艾哈迈德/伊姆兰/法鲁克/哈米德/拉希德/阿卜杜勒/卡里姆/努尔/扎法尔/阿米尔/赛义德/伊尔凡/纳维德/塔里克/哈桑/乌斯曼','法蒂玛/艾莎/赛玛/纳斯琳/拉齐娅/沙巴娜/鲁克萨娜/萨尔玛/扎希达/马丽娅姆/努斯拉特/塔斯林/菲尔多斯/希琳/纳迪娅/萨迪娅','汗/阿里/谢赫/乔杜里/拉希德/侯赛因/马利克/艾哈迈德/拉赫曼/卡齐/米尔扎/巴特/布托/伊斯兰/卡比尔/阿夫里迪','drape','农人/织工/陶工/牧人/香料商贩/铁匠/船夫/裁缝'],
  ocean:['塔内/拉基/马努/塔瓦/特阿里基/马伊/塔维/库佩','莫阿娜/特阿罗哈/阿罗哈/玛拉玛/阿塔/海妮/蕾阿/玛纳','南风/海鸟/白浪/繁星','woven','捕鱼人/采集者/编席人/独木舟匠/种植者'],
};
const NAME_ADDITIONS=new Map(`japan|健太/健一/修一/清志/清太/庄吉/寅吉/定次郎/茂吉/源助/友吉/正夫/宏/信夫/一平/直人/洋介/诚/稔/义男/武志/仁/浩二/春夫/雅人/胜次/光男/吉郎/嘉一/文太/宗吉/新太/庄助/次平/长吉/银次|千代子/富美/登美/房子/节子/八重/阿竹/静江/鹤子/绫子/咲/时江/芳子/千春/初江/美代/清/百合/早苗/惠/信子/秋子/冬子/阿绢/阿染/阿雪/阿鹭/阿藤/阿常/阿绫/阿叶/阿鹤|铃木/渡边/伊藤/中村/斋藤/山田/佐佐木/山口/松本/木村/林/清水/山崎/森/阿部/池田/桥本/石川/前田/藤田/冈田/长谷川/村上/近藤/坂本/远藤/青木/藤井/西村/福田/太田/三浦/竹内/中岛/小川/高田/宫本/平野/星野/黑田/东野/山下/岛田/水野/小野/大野
india|阿肖克/维克拉姆/钱德拉/帕万/阿尔琼/卡兰/拉詹/苏里亚/拉梅什/马赫什/克里希纳/维奈/贾亚/巴斯卡尔/拉古/莫汉/卡皮尔/纳文/尼拉杰/桑贾伊/拉凯什/巴拉特/萨钦/西达尔特/普拉卡什/希夫/纳拉扬/格文德/达摩达尔/帕塔布|萨维特丽/阿努帕玛/迪帕/吉塔/塔拉/安贾莉/妮莎/罗希妮/苏妮塔/阿尔蒂/帕尔瓦蒂/迦耶特丽/拉迪卡/拉丽塔/乌莎/雷努卡/萨罗贾/拉克希米/尼鲁帕玛/卡吉尔/纳莉妮/桑吉塔/普莉娅/科马尔/马杜/蒂普蒂/普娜姆/希玛/沙希/阿帕尔娜|辛格/普拉萨德/班纳吉/穆克吉/查特吉/博斯/罗伊/戈什/乔杜里/德赛/帕特尔/梅塔/沙阿/乔希/奈尔/雷迪/拉纳/萨克塞纳/提瓦里/潘迪/特里帕蒂/萨哈/瓦尔马/阿加瓦尔/索尼/达万/杜贝/钱德拉/帕尔/巴特/比斯瓦斯/巴苏/戈帕尔/米什拉
tamil|拉曼/苏布拉马尼/卡尔提克/森蒂尔/阿拉甘/穆鲁甘/卡蒂雷桑/维韦克/阿南坦/马尼/戈文丹/坦加拉杰/阿里武/乌达亚/巴拉/阿肖甘/伊兰科/阿拉温丹/佩鲁马尔/维拉萨米|阿比拉米/安达尔/帕瓦伊/玛杜米塔/伊妮雅/库穆达/莉拉/卡纳吉/泰纳莫莉/玛尼梅加莱/莫莉/瓦迪武/罗哈妮/扬妮/赛尔瓦妮/穆迪拉西/阿穆塔/维贾亚/帕瓦娜/普妮塔|拉曼/塞尔万/穆鲁甘/纳塔拉詹/拉詹/苏布拉马尼/维拉潘/萨米纳坦/甘地桑/坦加韦尔/马尼卡姆/桑卡兰/钱德兰/瓦苏德万/帕拉尼萨米/拉贾戈帕尔/帕提班/帕拉尼阿潘
indoModern|维迪/德维安/阿古斯/哈迪/苏里亚/法查尔/法兹里/拉赫马特/尤素夫/萨利姆/亨德拉/班邦/埃科/维万/艾哈迈德/伊尔凡/迪马斯/古纳万/拉姆丹/尤迪/安德里/卢克曼/达尼/阿克巴|拉赫玛/妮萨/萨尔玛/西蒂/伊卡/丽斯塔/诺维/普特丽/恩达/英妲/阿妮莎/尤妮/尤莉娅/娜迪娅/伊达/梅兰蒂/尤维塔/里斯玛/维娜/妮娅/维蒂/拉蒂/卡蒂卡/阿德莉娜|普拉塔玛/努格拉哈/库斯马/普拉博沃/维博沃/哈迪安托/苏桑托/拉哈约/哈亚特/古纳万/乌塔马/阿迪亚/维多多/普尔诺莫/维纳塔/维拉万/潘格斯图/菲特里/乌塔米/塞蒂亚万/阿古斯蒂安/普尔巴/普尔纳马/德维
southeast|索克/蒙/洛/维猜/披耶/素拉/坤猜/颂猜/玛尼/达拉/苏湾/銮/占提/阿塔/苏曼/达图/苏提/古奈/蓬拉/班亚|玛丽/素丽/芭达/娜拉/索帕/布萨/诺拉/妮拉/占帕/班迪/苏妮/萨尼/维妮/玛莱/苏万娜/达妮/利拉/蒂拉/班妲/苏达|棕榈湾/雨后谷/椰树村/河上渡口/金稻坡/雾谷/莲塘/东河村/白沙洲/山脚村/竹林寨/芒果园/银叶坡/清水岸/南港/东岸/渔网村/芦苇湾/绿田/山雨
iran|阿扎特/阿尔沙克/贝赫拉姆/阿拉什/纳里曼/罗斯塔姆/达里安/凯霍斯鲁/凯卡乌斯/霍斯鲁/博尔佐伊/格尔沙斯普/萨姆/扎尔/伊斯凡迪亚尔/帕巴格/帕尔斯/米尔班/法里博尔兹/巴赫曼|戈尔杜耶/迪娜格/阿塔班努/法兰吉斯/古尔达法丽德/塔赫米娜/霍姆娅/布兰/阿扎尔米多赫特/帕丽卓/古尔沙赫/迪尔娅/苏珊/纳希德/法兰吉丝/米赫兰吉兹/赛塔蕾/米娜/罗克莎娜/沙赫巴努|米赫兰/苏伦/卡伦/达比尔/帕尔斯人/山口人/东谷人/赫卡尼亚人/西河人/帕提亚人/石渠人/高地人/驿道边/丝路人/麦地人/雪山谷/枣园人
persian|阿米尔/哈桑/礼萨/贾瓦德/阿里礼萨/法尔赞/佩曼/帕尔萨/达里尤什/阿什坎/卡姆兰/费里敦/沙欣/纳维德/拉明/法尔希德/阿尔曼/莫森/阿夫辛/沙普尔/索赫拉布/拉赫曼/阿卜杜拉/穆罕默德/马哈茂德|纳尔吉丝/沙赫尔扎德/法蒂玛/哈尼耶/佐赫拉/帕万内/罗娅/索玛娅/阿扎德/法尔扎娜/达莉娅/阿芙莎奈/帕丽娜兹/内达/纳希德/芭哈蕾/西敏/玛赫莎/古丽/蕾哈内/比塔/梅利卡/阿祖/法伊泽|侯赛因扎德/阿巴西/马赫达维/伊斯梅利/塔巴塔巴伊/贾法里/穆萨维/拉马扎尼/巴赫蒂亚里/贾利利/纳贾菲/艾哈迈迪/雷扎伊/萨法里/哈希米/扎雷/扎德/沙里菲/莫拉迪/穆罕默迪/阿德利/萨迪吉/纳德里
swahili|姆维尼/萨义德/贾比尔/哈吉/阿卜杜拉/巴拉卡/拉希迪/拉贾布/阿卜杜勒/苏莱曼/奥斯曼/姆巴拉克/扎基/塔里克/扎伊德/亚辛/巴卡里/萨米/奥马里/萨利姆/乌马里|雷赫玛/内玛/瓦尔达/娜迪拉/萨比娜/布希拉/菲尔达乌丝/朱玛娜/祖赫拉/赛达/茹凯亚/萨尔玛/迪娜/阿姆拉/萨菲亚/哈迪娅/娜吉玛/萨布里娜/哈比巴/琳达|谢赫/马布鲁克/哈米斯/奥马里/阿卜迪/萨义迪/哈马迪/祖贝里/萨利姆/穆巴拉克/马瓦利/拉希迪/贾马利/巴卡里/奥斯曼/马苏迪/卡拉马/姆卡帕/哈鲁尼/姆温多
nileLate|阿基拉斯/季米特里奥斯/阿波罗尼奥斯/狄奥斯库罗斯/赫耳墨斯/菲拉蒙/尤多罗斯/皮洛斯/忒翁/帕福努提奥斯/赫利奥多罗斯/奥里翁/欧克利德/墨南德/尼卡诺尔/阿明塔斯/伊西多尔/索塔斯/马里诺斯/约安尼斯|克娄狄娅/安菲忒娅/伊西多拉/塔西翁/克丽托/索特莉娅/赫耳弥奥涅/狄迪墨/阿斯克勒庇娅/伊瑞妮/赫利俄多拉/泽诺比娅/欧律狄刻/阿尔西诺厄/尼卡瑞忒/忒娥多拉/尤菲米娅/卡莉丝忒/阿波罗尼娅/马尔基娅|河湾人/渡口人/亚历山大里亚人/北岸人/奥克西林库斯人/谷仓户/棕榈岸/沙洲人/捕鱼户/西岸人/陶院户/东市人/海门人/白沙岸/石桥户/谷渠人/灯塔边/榕荫里
westAncient|阿比拉姆/阿比苏/阿希塔布/伊什塔尔丁/纳丁/贝勒乌苏尔/舒鲁马/伊里布/萨马什/阿舒尔/西努赫/扎吉吉/舒伊利舒/塔拉姆/达甘/亚迪努/哈尼什/萨拉鲁/乌尔南穆/纳姆塔尔/萨贡/拉巴希/扎库/塔里布/巴尼/伊鲁苏/萨迪/古杜/卡鲁|阿拉特/贝尔蒂娅/阿比什蒂/阿玛吉娜/乌布拉/达姆琪娜/塔丽塔/亚拉娅/沙拉/努伽/伊鲁莎/穆比拉特/兰姆阿尼/塔米娅/阿马希/阿迪姆/西拉娅/艾亚娜/巴乌/尼娜娅/拉姆娅/伊什哈拉|南渠人/陶户之家/芦苇渡/牧羊人家/盐道边/木梁巷/枣园户/城西人/河湾人/砖窑户/谷仓人/南门户/芦席人/石阶户/东岸人/井边人/旧城人/泥塔人/长渠人/渡桥户/织坊人
west|阿卜杜拉/萨义德/法伊萨尔/阿卜杜勒拉赫曼/哈姆扎/奥斯曼/萨巴赫/巴希尔/祖海尔/纳比勒/马哈茂德/哈立姆/哈鲁恩/尤尼斯/扎卡里亚/萨米尔/瓦利德/纳赛尔/哈比卜/贾比尔/阿巴斯/哈基姆/马万/拉希德/优努斯/塔里克/伊德里斯/卡西姆|拉妮娅/丽姆/努尔/萨娜/马纳尔/萨菲娅/玛莉卡/阿米拉/萨米拉/拉希达/瑞玛/哈比芭/海法/穆妮拉/阿迪莱/丽玛/萨哈尔/赫巴/达莉娅/拉赫玛/娜瓦尔/扎赫拉/拉蒂法/拉玛/哈拉/娜吉娅/苏阿德/芭丝玛|阿里/赛义德/祖海尔/哈立德/易卜拉欣/法里德/奥马尔/阿卜杜拉/哈鲁恩/纳赛尔/祖贝尔/瓦利德/雅各布/扎卡里亚/奥斯曼/拉希德/阿明/努尔/卡里姆/卡西姆/苏莱曼/哈姆扎/阿萨德/马赫迪/贾比尔/亚辛/拉曼/哈基姆/伊德里斯/哈菲兹
mediterranean|奥卢斯/德基穆斯/塞克斯图斯/奎图斯/普布利乌斯/提比略/瓦罗/盖尔曼/波利比乌斯/德米特里奥斯/克莱奥墨涅斯/泰奥多罗斯/尼科劳斯/奥勒留/塞维鲁斯/格拉库斯/卢菲努斯/诺尼乌斯/卡托/马鲁斯/阿盖乌斯/庞培/伊里涅乌斯/利西马科斯/阿加托斯|克劳狄娅/科尔内利娅/瓦莱里娅/塞维拉/玛尔琪娅/特蕾娅/普布莉娅/卢琪娅/维比娅/普里斯卡/伊瑞涅/克莱奥/阿斯帕西娅/忒娥多拉/安提戈涅/阿尔西诺厄/卡莉斯托/黛米特拉/泽诺比娅/娜伊丝/欧多拉/蓓萝/安东妮娅/普拉西狄娅|尤利乌斯/塞尔维利乌斯/安东尼乌斯/奥克塔维乌斯/克劳狄乌斯/埃米利乌斯/曼利乌斯/梅特鲁斯/卢基利乌斯/安涅乌斯/韦图里乌斯/萨尔维乌斯/波尔基乌斯/维比乌斯/赫拉克利德/尼科马库斯/阿波罗多罗斯/阿提卡人/山城人/克里特人/港口人/洛克里人
europe|艾蒂安/米歇尔/皮埃尔/路易/卢卡/尼科洛/乔瓦尼/阿尔贝托/托尔斯滕/奥拉夫/雅各/安东/帕维尔/谢尔盖/米哈伊尔/扬内克/米洛什/约瑟夫/海因里希/弗里德里希/奥托/恩斯特/菲利普/康拉德/埃米尔/奥斯卡/亚瑟/罗伯特/乔治/埃德蒙/西蒙/埃利亚斯/雨果/格雷戈尔/鲁道夫/阿尔诺/伊萨克/古斯塔夫/威廉/艾伯特|埃莉诺/艾格尼丝/伊达/尤利娅/卡罗琳/塞西尔/萝莎莉/路易莎/伊莎贝尔/布丽吉特/马格达莱娜/安东尼娅/伊丽娜/维拉/娜佳/奥尔加/伊莉娅/尤迪特/阿德莱德/卡特琳/埃尔莎/格蕾特/露西娅/特蕾莎/维多利亚/简/奥黛丽/露丝/艾娃/伊莲/克拉拉/伊迪丝/娜塔莉/伊冯娜/诺拉/米娜/塞西莉娅/阿尔玛/路易丝|布朗/沃克/库珀/贝内特/克拉克/威廉斯/哈里斯/摩尔/刘易斯/杜朗/勒鲁瓦/佩蒂/莫罗/卢梭/加尼耶/拉科斯特/韦伯/瓦格纳/霍夫曼/施奈德/舒尔茨/科赫/鲍尔/迈尔/鲁索/罗西/马里诺/罗马诺/科斯塔/贝利尼/孔蒂/贝尔蒂/沃伊切赫/科瓦尔斯基/泽林斯基/瓦西里耶夫/彼得罗夫/伊万诺夫/斯米尔诺夫/洛伦岑/拉尔森/安德森/林德/尼尔森/扬森/梅耶尔/德弗里斯/范戴克/斯文松/埃里克松/穆勒/戈尔斯基/贝格/费舍/卡尔松/布鲁克纳/博伊尔/马伦
egypt|伊姆霍特普/哈普/哈艾姆瓦塞/帕塞尔/拉摩斯/帕内杰姆/乌杰哈托/卡伊/尼塞苏/图提摩斯/佩皮/奈赫西/佩涅布/梅鲁/门凯/阿蒙埃姆哈特/帕迪阿蒙/佩特奥西里斯/帕舍杜/图提/赫里霍尔/伊普伊/安凯夫/门图霍特普|萨特阿蒙/穆特诺杰梅特/塔奈赫梅特/塔塞瑞特/赫特菲尔丝/凯佩西特/伊妮娅/塔穆特/塔娜丝/塔乌赛尔/梅瑞特阿蒙/森涅布/伊泰特/海努特塔维/贝克塔蒙/塔拜凯特/塔舒/玛雅/蒂亚/穆特霍特普|南渠人/渡口人/芦苇塘/磨房户/麦场人/水渠边/陶窑户/棕榈地/北田户/西村人/驳船家/谷仓边/东岸人/河岛人/石阶户/矮屋村/长坡户/尼罗河南岸/河堤人/西港
africa|阿约德勒/巴巴通德/阿金/阿德巴约/奥贡/阿金拉德/奥拉瓦莱/科瓦米/夸西/科瓦库/科乔/塞库/马马杜/苏莱曼/阿马杜/萨利夫/巴卡里/拉明/穆萨/阿杜/夸比纳/夸梅纳/阿德昆勒/凯因德/泰沃/科拉/代伊/阿达马/图雷|阿贝米/阿约米德/博拉/博塞/叶通德/阿德托昆博/阿黛/莫伦尼凯/阿尤米/伊耶/阿基娅/阿科苏阿/阿菲娅/阿弗娅/阿吉奥娅/米娜塔/库姆巴/马丽亚玛/法蒂/宾图/艾萨塔/阿米纳塔/纳菲萨/娅辛/胡利娅/阿达娅/法图玛/阿德奥拉|奥卢瓦莱/阿金托拉/阿德巴约/阿德昆勒/奥科耶/恩沃苏/奥科夫/奥比/阿布巴卡尔/恩迪亚耶/凯塔/西塞/科内/特拉奥雷/库利巴利/卡马拉/巴/索乌/法耶/博阿滕/门萨/奥乌苏/奥塞/阿多/阿萨莫阿/阿杰曼/恩克鲁玛/阿克拉西/奥科福/丹夸
americaEarly|卡纳尔/阿卡尔/恰克/萨克/卡维尔/阿温/埃克/阿哈乌/帕卡尔/乌卡纳尔/卡维尔查克/哈萨乌/亚什/伊赫/奥塞洛特尔/夸乌特莫克/奥林/特佩乌/特拉洛克/尤卡特尔/阿卡特尔/索洛特尔/特拉科特尔/托纳提乌/伊茨特利|伊什塔布/娜阿尔/伊什卡亚/萨克妮克/伊莎兹/伊什查克/伊什卡维尔/伊什阿温/纳伊/萨西尔哈/奇马尔玛/奇瓦/伊兹塔/米斯特利/伊特萨/科约尔/阿亚乌特尔/查尔奇/夸乌什/纳耶莉/萨卡特尔/夸特莉库/阿措西|石阶/雨林边/盐湖岸/白花谷/西玉米坡/赤土/鹿径/清泉湾/蓝鸟/薄雾岭/绿羽/蜂房/晒谷地/东水泽/旧石路/山门/乌云/雁阵/羽冠/豹影/玉溪/墨岩/棕榈谷
andes|瓦伊纳/帕查克/孔多尔/帕查/楚基/皮斯科/万卡/马尤/科查/楚利/安卡/卡里/丘奇/康多里/坦博/查斯基/温图尔/亚瓦尔/曼科/威拉科查/阿塔瓦尔/萨里/塔里/阿查|科丽/楚斯皮/米斯基/阿利娅/伊玛/奎拉娅/莎拉/帕查娅/苏里/基丘/卡丽娅/米娜/乌尔皮/瓦伊塔/阿利亚娅/科察/图伊娅/奇斯卡娅/纳伊拉/瓦里/卡拉/萨伊丽/库伊莉|高谷/青坡/南梯田/羊驼路/雪山脚/盐田/东石桥/麦色坡/云隘/赤岭/崖边村/石屋/鹰谷/石渠/芦苇坡/雨后山谷/北河湾/青石/草坡/松石/山涧/石阶/冰泉
spanish|马特奥/马丁/佩德罗/安东尼奥/曼努埃尔/弗朗西斯科/加布里埃尔/阿尔瓦罗/伊格纳西奥/劳尔/费尔南多/埃米利奥/埃斯特班/赫苏斯/哈维尔/马科斯/塞尔希奥/丹尼尔/路西亚诺/圣地亚哥/阿德里安/冈萨洛/吉列尔莫/安德烈斯/莱昂/胡里奥/尼古拉斯/恩里克/奥斯卡/费利佩/维克托|伊莎贝尔/罗莎/路易莎/伊娃/阿德拉/瓦莱丽娅/安德烈娅/娜塔莉娅/罗萨莉娅/帕乌拉/何塞菲娜/布兰卡/特蕾莎/帕特里夏/阿莉西亚/卡塔莉娜/洛拉/伊雷妮/阿玛莉娅/塞西莉娅/艾米莉娅/莱奥诺尔/洛雷娜/莱蒂西娅/玛丽亚娜/格拉谢拉/多洛雷丝/弗洛伦西娅/露贝卡/埃斯梅拉达|冈萨雷斯/桑切斯/罗德里格斯/埃尔南德斯/费尔南德斯/希门尼斯/莫雷诺/罗梅罗/阿尔瓦雷斯/鲁伊斯/纳瓦罗/拉米雷斯/苏亚雷斯/穆尼奥斯/奥尔特加/德尔加多/卡斯蒂略/莫拉莱斯/格雷罗/努涅斯/莫利纳/埃雷拉/门多萨/巴尔加斯/卡斯特罗/维加/塞拉诺/卡布雷拉/罗哈斯/马林/罗萨莱斯/阿科斯塔/索托/罗萨斯/贝拉斯克斯/比利亚/萨拉萨尔/蒙特罗
north|亨利/爱德华/查尔斯/乔治/亚历山大/约翰/杰克/亨特/伊桑/利奥/塞缪尔/诺亚/卢卡斯/迈克尔/安德鲁/克里斯托弗/乔纳森/大卫/卢克/乔舒亚/内森/罗伯特/奥利弗/菲利普/保罗/亨德森/卡尔/亚伦/卡梅伦/路易斯/加布里埃尔/杰里米/塞巴斯蒂安/哈里/艾萨克/瑞安|凯瑟琳/格蕾丝/艾丽丝/简/玛蒂尔达/克莱尔/伊迪丝/诺拉/夏洛特/米娅/奥利维娅/艾娃/梅根/艾琳/安妮/塞西莉亚/露西/艾芙琳/伊莎贝拉/萨拉/乔安娜/海伦/丽贝卡/薇奥拉/萝丝/茱莉娅/塔拉/菲奥娜/埃莉诺/奥黛丽/多萝西/维多利亚/艾莉森/莱拉/茱恩/朱迪/蒂娜|琼斯/约翰逊/威廉姆斯/贝克/泰勒/沃克/怀特/刘易斯/李/霍尔/艾伦/扬/格林/金/赖特/斯科特/特纳/哈里斯/格雷/罗斯/摩根/库珀/彼得森/费舍尔/伍德/伯恩斯/沃德/菲利普斯/沃森/贝内特/科林斯/普莱斯/里德/布鲁克斯/凯利/桑德斯/科尔/福斯特/詹金斯/鲍威尔/佩里/朗/帕克/福特/海斯/博伊德/汉密尔顿/奥尼尔/麦克唐纳/贝尔/坎贝尔/格雷厄姆
ocean|赫米/塔伊/鲁阿/里基/卡伊/纳陶/泰阿/劳鲁/毛伊/佩卡/洛阿/纳里/科阿/法纳/塔穆/库卡/拉尼/普阿/凯卢阿/乌阿/塔伊里/马鲁/哈鲁/哈纳/奥罗/瓦伊/霍努|利娅/莫阿/纳娅/希内/阿妮/纳尼/阿诺/奥拉/泰玛/卡拉/西娜/阿洛菲/玛赫/阿劳/帕娅/乌里/欧内/卡拉娅/玛拉/丽妮/卡梅亚/玛伊/海娅/莱奥/哈伊/梅莉娅/海拉|南礁/海风/潮岸/海鸟湾/远帆/椰影/星潮/珊瑚滩/盐石/北湾/白浪崖/双礁/潮歌/赤沙/蓝礁/椰叶村/风洞/雨涌/星港/晨潮/岛背/礁石湾/沙舟/水鸟角/贝壳径`.split('\n').map(line=>{
  const [key,...lists]=line.split('|');
  return [key,lists.map(tokens)];
}));
const combineNames=(first,last,join='')=>tokens(first).flatMap(a=>tokens(last).filter(b=>a!==b).map(b=>a+join+b));
const CHINESE_SURNAMES=tokens('孙/胡/朱/马/罗/郑/梁/宋/谢/唐/许/韩/邓/曹/彭/曾/萧/田/董/袁/潘/于/蒋/蔡/余/杜/叶/程/魏/苏/吕/丁/任/卢/姜/崔/谭/廖/范/汪/陆/金/石/姚/邵/戴/夏/韦/贾/邱/白/方/侯/孟/龚/邢/万/尹/易/常/武/乔/贺/赖/文/施/齐/欧阳/司马');
const CHINESE_NAME_PARTS={
  chinaEarly:[
    ['昌/羽/成/武/启/丰/吉/安/季/平/昶/稷/仲/侯/勇/言/辛/齐/敖/苍/彭/骧/安/昌/午/丁/元/石/公/让/良/仪/修/戎/朔/和/永/福/简/商/谷/望/承/奚/牧/成/遂/康/喜/云/定/炎','伯/仲/季/叔/公/元/子','昌/安/和/吉/成/良/定/羽/谷/丰/云/修/平'],
    ['姬/姜/瑶/兰/婉/宁/桑/辛/芷/妤/玉/妍/琴/梅/蕙/桃/杏/芝/娴/茹/蓉/娟/华/素/静/竹/莲/云/清/黛/媛/仪/昭/和/婕/圆/茵/春/夏/秋/冬/燕/颜/娥/薇/珠/秀/巧/宜/安','兰/玉/素/清/小/文/季','桑/宁/华/秀/兰/竹/云/春/静/珠/妍/婉/芝'],
  ],
  chinaImperial:[
    ['','明/景/文/德/元/子/世/庆/安/仲/伯/守/彦/承/永/思/怀/正/允/惟/志/清/道/宗/立/继/维/光/良/茂/敬/友/有/从/希/崇/克/载/延/兴','远/和/安/宁/明/成/善/义/文/平/泰/修/林/松/柏/泉/山/彦/清/达/信/庆/康/贤/礼/章/民/仁/德/志/行/正/直/功/福/富/寿/荣/良/玉/春/惠/乐/谦/望/立/业/方/同/宽/实/深/新/显/学/济/川/定'],
    ['','玉/素/静/清/春/秋/小/阿/碧/桂/云/月/翠/兰/秀/瑞/映/宝/绣/巧/淑/香/采/芸/柔/锦/新/金/惠/珍/银/红/晓/丹/雪/海/紫/绮/绫/婉','月/娘/英/莲/桃/珠/梅/荷/禾/香/娥/兰/绣/菊/萍/云/春/秋/芳/华/芬/秀/霞/巧/兰/芝/玉/桂/玲/静/青/柔/意/明/容/仪/惠/龄/叶/果/菱/蓉/燕/芷'],
  ],
  chinaModern:[
    ['','建/志/子/文/明/永/浩/海/嘉/立/国/伟/兴/泽/宇/书/思/启/承/俊/德/向/光/康/瑞/荣/宏/强/振/正/家/远/昊/景/晨/晓/华/冠/新/东/旭/松/云','国/远/航/民/泽/宇/安/然/成/平/乐/新/峰/伟/华/坤/强/林/松/博/杰/铭/瑜/皓/轩/辰/军/栋/辉/阳/志/明/松/洋/帆/宁/凯/昱/谦/阳/磊/哲/彬/清/康/川/祥/凡/勇/良/仁/恒/昕/昊/超/腾'],
    ['','雨/晓/丽/秋/思/佳/欣/子/文/慧/静/玉/芳/梦/若/可/宁/清/诗/婉/芷/舒/语/含/怡/雪/明/心/慕/佩/书/嘉/沐/锦/晨/小/悦/依/梓/瑾/星/婧/钰','桐/梅/华/萍/宁/怡/悦/涵/静/薇/珍/敏/芬/颖/慧/淇/岚/雯/蕊/晴/雨/瑶/菲/兰/琳/琪/媛/雅/洁/婧/敏/萱/瑾/媛/珊/韵/希/萌/玲/欣/可/夏/然/琦/倩/彤/燕/霞/妍/姗/曼/乐/笑/芮/歆'],
  ],
};
const EARLY_BYS=combineNames('赤/白/青/灰/远/冷/暖/斜/浅/深/薄/晚/晨/长/矮/静/南/北/东/西/野/初/细/旧/新','石/风/雨/溪/羽/砂/雾/星/原/松/枝/崖/坡/湾/鹭/雀/浪/谷/岸/云/火/林');
const EARLY_FIRST=[
  combineNames('阿/纳/伊/乌/桑/塔/洛/哈/米/卡/安/苏/达/库/图/巴/玛/多/亚/帕/格/布/诺/拉/努/奥/雅/兰/姆/凯/尤/吉/蒙/陶/扎/古','卡/鲁/塔/安/罗/努/姆/克/瓦/蒙/勒/托/奎/坦/昆/都/凯/图/格/科/森/木/克安/罗克/库达/西/纳/达/穆/拉'),
  combineNames('伊/娜/乌/阿/艾/米/苏/塔/玛/拉/妮/露/达/茉/安/卡/雅/丽/夏/尤/莉/娅/莎/洛/梅/茵/珂/琪/希/萨/芙/爱','拉/娜/玛/沙/纳/卡/安/娅/露/莉/露亚/琪/莎/琳/尼/希/妮/雅/妲/阿/娅拉/兰/米/雅娜/拉米/薇/西/达/伊娜/夏'),
];
const NAME_POOLS=Object.fromEntries(Object.entries(PROFILES).map(([key,[male,woman,family]])=>{
  const base=[male,woman,family].map(tokens);
  const additions=NAME_ADDITIONS.get(key)??[[],[],[]];
  const expanded=base.map((list,i)=>list.concat(additions[i]));
  if(key==='early'){
    expanded[0].push(...EARLY_FIRST[0]);
    expanded[1].push(...EARLY_FIRST[1]);
    expanded[2].push(...EARLY_BYS);
  }
  if(CHINESE_NAME_PARTS[key]){
    CHINESE_NAME_PARTS[key].forEach(([single,first,last],i)=>{
      if(single)expanded[i].push(...tokens(single));
      expanded[i].push(...combineNames(first,last));
    });
    expanded[2].push(...CHINESE_SURNAMES);
  }
  return [key,expanded.map(list=>[...new Set(list)])];
}));
const SURNAME_PROFILES=new Set(['turkish','russian','british','iberian','italian','french','brazil','thai','filipino','southasiaMuslim','eastafrica','europe','west','india','africa','indoModern','mediterranean','spanish','north','persian','swahili']);
// Splits the broad cultures into the peoples who live there. Uses its own draw (extra), so nothing else about a person changes.
function nationalProfile(profile,region,year,extra){
  const {key,place}=profile,x=extra();
  if(key==='early')return region==='东非'&&year>=1000?{key:'eastafrica',place}:profile;
  if(region==='东亚'&&key.startsWith('china')&&year>-300&&x<.055)return {key:'korea',place:'朝鲜半岛'};
  if(key==='europe'){
    if(place==='不列颠群岛')return {key:'british',place};
    if(place==='伊比利亚半岛')return {key:'iberian',place};
    if(place==='东欧平原')return {key:'russian',place};
    if(x<.22)return {key:'italian',place:'意大利半岛'};
    if(x<.46)return {key:'french',place:'法兰西'};
    return profile;
  }
  if(key==='spanish'&&place==='南美大西洋沿岸')return {key:'brazil',place};
  if(key==='west'&&year>=1100&&x<.3)return {key:'turkish',place:'安纳托利亚'};
  if((key==='southeast'||key==='indoModern')&&year>=900){
    if(place==='中南半岛')return {key:'vietnam',place};
    if(place==='湄公河流域')return {key:'thai',place};
    if(year>=1600&&x<.4)return {key:'filipino',place:'菲律宾群岛'};
  }
  if(key==='india'&&year>=1200&&x<.32)return {key:'southasiaMuslim',place};
  return profile;
}
function culturalProfile(region, year, rng){
  if(year < -3199) return {key:'early', place:region};
  switch(region){
    case '东亚': {
      if(year > 600 && rng() < .09) return {key:'japan',place:'日本列岛'};
      const key = year < 500 ? 'chinaEarly' : year < 1949 ? 'chinaImperial' : 'chinaModern';
      return {key, place:pick(tokens('黄河流域/长江流域/关中/江淮/川盆地/珠江流域'),rng).replace('川盆地','四川盆地')};
    }
    case '南亚': {
      if(year < -1500) return {key:'early',place:pick(tokens('印度河流域/恒河平原/德干高原'),rng)};
      if(year >= -300 && rng()<.22) return {key:'tamil',place:pick(tokens('南印度沿岸/德干高原南缘'),rng)};
      return {key:'india',place:pick(tokens('恒河平原/印度河流域/德干高原'),rng)};
    }
    case '西亚': {
      if(year >= -750 && rng()<.28) return {key:year<650?'iran':'persian',place:'伊朗高原'};
      if(year < -200) return {key:'westAncient',place:'两河流域'};
      if(year < 650) return rng()<.42?{key:'iran',place:'两河流域'}:{key:'mediterranean',place:pick(tokens('安纳托利亚/黎凡特'),rng)};
      return {key:'west',place:pick(tokens('两河流域/阿拉伯半岛/黎凡特'),rng)};
    }
    case '欧洲': return {key:year < -900 ? 'early' : year < 500 ? 'mediterranean' : 'europe',place:pick(year < 500 ? tokens('地中海北岸/巴尔干半岛/意大利半岛') : tokens('莱茵河流域/伊比利亚半岛/中欧平原/多瑙河流域/不列颠群岛/东欧平原'),rng)};
    case '北非': return {key:year < -3100 ? 'early' : year < -300 ? 'egypt' : year < 640 ? 'nileLate' : 'west',place:year < 640 ? '尼罗河流域' : pick(tokens('尼罗河流域/马格里布'),rng)};
    case '东非': return year > 950 && rng()<.32 ? {key:'swahili',place:'东非沿岸'} : {key:'early',place:pick(tokens('东非大湖区/东非高原'),rng)};
    case '西非': return {key:year < 300 ? 'early' : 'africa',place:pick(tokens('尼日尔河流域/西非草原/几内亚湾沿岸'),rng)};
    case '东南亚': return {key:year < 500 ? 'early' : year < 1940 ? 'southeast' : 'indoModern',place:pick(tokens('中南半岛/湄公河流域/马来群岛'),rng)};
    case '美洲': {
      if(year < -1500) return {key:'early',place:pick(tokens('中美洲/安第斯山地/北美大陆'),rng)};
      if(year < 1500) return rng()<.54 ? {key:'americaEarly',place:year < 1300 ? '中美洲' : '墨西哥高原'} : {key:'andes',place:'安第斯山地'};
      if(year < 1620 || rng()<.74) return {key:'spanish',place:pick(tokens('墨西哥高原/中美洲/加勒比海沿岸/安第斯山地/南美大西洋沿岸'),rng)};
      return {key:'north',place:pick(tokens('北美东岸/北美内陆/北美西岸'),rng)};
    }
    default: return {key:year < 1000 ? 'early' : year < 1800 || rng()<.46 ? 'ocean' : 'north',place:year < 1000 ? '大洋洲' : pick(tokens('澳洲东岸/波利尼西亚群岛/南太平洋沿岸'),rng)};
  }
}
function profileName(profile,female,year,rng,id){return registerLatinName(profileNameBase(profile,female,year,rng,id),profile.key);}
function profileNameBase(profile,female,year,rng,id){
  const key=profile.key;
  const [male,woman,family]=NAME_POOLS[key],givenPool=female?woman:male;
  // Keep the same birth and lifespan random sequence as existing character IDs.
  const given=pick(givenPool,rng),suffix=pick(family,rng);
  const variant=randomFor(id,0x3c3ae271);
  if(key.startsWith('china')||key==='korea'||key==='vietnam')return suffix+given;
  if(key==='russian'&&female)return given+'·'+(suffix.endsWith('夫')?suffix.slice(0,-1)+'娃':suffix);
  if(key==='japan')return year<1875&&rng()<.8?given+'·'+suffix:suffix+given;
  if(key==='early'){
    const informal=year>=-3199||rng()<.55;
    return informal&&variant()<.08?given:suffix+'·'+given;
  }
  if(key==='west'&&year>650&&year<1860&&rng()<.57)return given+(female?'·宾特·':'·本·')+last(suffix.split('·'));
  const formal=SURNAME_PROFILES.has(key)&&(year>1500||rng()<.37);
  if(formal&&year>=1650&&['europe','spanish','north'].includes(key)&&variant()<.42){
    const second=pick(givenPool,variant);
    if(second!==given)return given+'·'+second+'·'+suffix;
  }
  return given+'·'+(key==='west'?last(suffix.split('·')):suffix);
}
const jobTable=text=>text.split('/').map(entry=>{const [name,weight]=entry.split('*');return [Number(weight??1),name];});
// Weights follow the rough share of each kind of work in its period; farming dominates until late in the twentieth century.
const MODERN_JOBS=[
  [2012,jobTable('农民*22/工厂工人*9/建筑工*6/小摊贩*5/店员*5/服务员*4/办公室职员*5/销售员*4/司机*3/外卖员*3/快递员*3/网约车司机*1.5/保安*2/清洁工*3/家政工*2/保姆*1/仓库工人*2/收银员*2/厨师*3/教师*3/护士*2/客服*2/维修工*2/电工*1/水管工*1/理发师*1/美甲师*.5/裁缝*1/渔民*1.5/矿工*1/会计*1.5/程序员*1.5/工程师*1.5/设计师*1/医生*1/警察*1/士兵*1/健身教练*.5/主播*.4/健身房前台*.3/搬家工人*.5/装修工*1.5/保险推销员*.6/药剂师*.4/牧民*1')],
  [1980,jobTable('农民*32/工厂工人*11/建筑工*5/小摊贩*5/店员*4/售货员*2/司机*3/出租车司机*1/办公室职员*5/纺织工*3/矿工*1.5/教师*3/护士*1.5/厨师*2/服务员*2/装卸工*2/维修工*2/电工*1/渔民*2/裁缝*1.5/理发师*1/会计*1/打字员*.6/邮递员*1/铁路工人*1/士兵*1.5/警察*.8/医生*.8/工程师*1/保安*1/清洁工*2/家政工*2/推销员*1/程序员*.3/牧民*1.2/伐木工*.5/焊工*.8')],
  [1950,jobTable('农民*45/工厂工人*9/建筑工*4/小贩*5/店员*3/纺织工*3/矿工*2/装卸工*2/司机*2/拖拉机手*1/教师*2.5/护士*1/职员*3/打字员*.8/电话接线员*.5/渔民*2/裁缝*2/铁匠*.6/木匠*1.5/士兵*2/佣人*2/洗衣工*1/理发师*.8/铁路工人*1/邮递员*.7/厨师*1.5/医生*.5/会计*.7/牧民*1.5/伐木工*.6/鞋匠*.6')],
  [1920,jobTable('农民*55/佃农*6/工厂工人*6/纺织工*3/矿工*3/码头工*2/小贩*4/店员*2/佣人*3/洗衣工*2/裁缝*2/木匠*2/铁匠*1/车夫*2/人力车夫*1/士兵*3/渔民*2/铁路工人*1/教师*1.5/职员*1.5/厨师*1/理发师*.6/邮差*.5/护士*.5/打字员*.3/牧民*2/鞋匠*.8')],
];
const SETTLED_JOBS=jobTable('雇工*1.5/佣人*1/士兵*.8/挑夫*.6/樵夫*.6/放羊人*.6/船夫*.5/石匠*.4/砖瓦匠*.4/铁匠*.4/洗衣工*.4/屠夫*.3/烧炭工*.3/皮匠*.3/车夫*.3/守夜人*.2/接骨人*.1');
const EARLY_MODERN_JOBS=jobTable('矿工*.4/水手*.4/磨坊工*.3/印刷工*.1');
const PROFILE_JOBS=Object.fromEntries(Object.entries(PROFILES).map(([key,profile])=>[key,tokens(profile[4]).map(role=>[AGRARIAN_WORK.test(role)?5:1,role])]));
function professionFor(key,year,age,rng){
  if(age<72)return '幼儿';
  if(age<168)return year>=1900&&rng()<.8?'学生':'孩童';
  if(age<216&&year>=1950&&rng()<.73)return '学生';
  const modern=MODERN_JOBS.find(([since])=>year>=since);
  if(modern)return weighted(modern[1],rng);
  const own=PROFILE_JOBS[key];
  if(key==='early'||year<-3000)return weighted(own,rng);
  const scale=own.reduce((sum,[weight])=>sum+weight,0)/16;
  const extra=(year>=1500?SETTLED_JOBS.concat(EARLY_MODERN_JOBS):SETTLED_JOBS).map(([weight,role])=>[weight*scale,role]);
  return weighted(own.concat(extra),rng);
}
// The ordinal is the position in the cumulative birth distribution, including the birth month.
// Cumulative birth ordinals at equally spaced calendar checkpoints.

const BIRTH_PERIODS=EPOCHS.map(([,epoch],i)=>{
  const end=epoch[1]===2027?2026*12+11:epoch[1]*12;
  const duration=end-epoch[0]*12;
  return {begin:epoch[0]*12,duration,last:last(BIRTH_ANCHORS[i]),epoch};
});
function monthOfBirth(id,epochIndex){
  const {begin,duration}=BIRTH_PERIODS[epochIndex];
  const edges=BIRTH_ANCHORS[epochIndex];
  let lo=0,hi=edges.length-1;
  while(lo<hi){
    const middle=(lo+hi)>>1;
    if(edges[middle]<id)lo=middle+1;
    else hi=middle;
  }
  const prior=lo?edges[lo-1]:(BIRTH_PERIODS[epochIndex-1]?.last??0);
  const firstMonth=Math.floor(duration*lo/edges.length);
  const span=Math.floor(duration*(lo+1)/edges.length)-firstMonth;
  return begin+firstMonth+Math.floor((id-prior-1)*span/(edges[lo]-prior));
}
// A post, not a description: "乾隆皇帝" is shown as 皇帝, "德国外交部长" as 外交部长, "唐朝将领" as 将领.
const TITLE_PREFIX=/^(美国|英国|法国|德国|苏联|苏俄|日本|印度|俄罗斯帝国|俄罗斯|俄国|奥斯曼|奥地利|意大利|伊拉克|土耳其|智利|加纳|肯尼亚|坦桑尼亚|新加坡|刚果|古巴|埃及|南非|沙特阿拉伯|巴基斯坦|朝鲜|越南|伊朗|莫卧儿|清朝|明朝|唐朝|唐代|北宋|南宋|西汉|东汉末年|东汉|蜀汉|曹魏|孙吴|东吴|武周|秦朝|秦国|齐国|战国赵国|战国|春秋|雅典|马其顿|罗马|东罗马|西罗马|迦太基|阿拉伯|倭马亚王朝|阿拔斯王朝|阿拔斯|塞尔柱|法蒂玛王朝|阿尤布王朝|蒙古帝国|蒙古|帖木儿帝国|萨法维王朝|卡扎尔王朝|孔雀王朝|托勒密王朝|阿卡德王国|古巴比伦|新巴比伦|古埃及|波斯|斯巴达|本都|伊庇鲁斯|英格兰与丹麦|英格兰|苏格兰|大不列颠|威塞克斯|丹麦|瑞典|普鲁士|哈布斯堡|神圣罗马帝国|神圣罗马|西班牙|卡斯蒂利亚|夏威夷|祖鲁|阿散蒂|马里帝国|印加|阿兹特克|蒲甘王朝|吴哥|东吁王朝|阮朝|越南陈朝|陈朝|南唐|后金|高句丽|吐蕃|匈人|德意志帝国|德川家|明郑|江户幕府|日本战国|战国|明治时期|美利坚联盟国|大哥伦比亚|南美独立战争|墨西哥革命|印度起义|古巴独立战争|海地革命|胡斯派|瓦拉几亚|波兰立陶宛|波兰|扎波罗热哥萨克|恩东戈与马坦巴|拉科塔部落|拉科塔战争|阿帕奇|迈索尔|马拉塔|伊斯兰教|基督教|天主教|唐代佛教|东晋佛教|陆军|海军|亚历山大麾下|切鲁西部族|国家或|苏联对外贸易|开国|早期|伊朗|英国陆军|法兰克|法兰克军队|蜀汉|奥斯曼海军|明朝水师|朝鲜水军|雅典海军)/;
function plainTitle(title){
  let t=String(title||'').split('、')[0];
  if(/皇帝$|^汉高祖$|^汉武帝$|^汉光武帝$|^隋文帝$|^唐太宗$|^唐玄宗$|^宋太祖$|^元世祖$|^明太祖$|^明成祖$/.test(t))return '皇帝';
  for(const [re,post] of [[/天皇$/,'天皇'],[/沙皇$/,'沙皇'],[/法老$/,'法老'],[/女王$/,'女王'],[/王后$/,'王后'],[/国王$/,'国王'],[/赞普$/,'赞普'],[/大汗$/,'大汗'],[/苏丹$/,'苏丹'],[/沙阿$/,'沙阿'],[/哈里发$/,'哈里发'],[/大公$/,'大公'],[/君主$/,'君主'],
    [/(创始人|创立者|开祖)$/,/王朝/.test(t)?'君主':'宗教领袖'],[/统治者$/,'君主'],[/核心人物$|宗教领袖$|圣徒运动领袖$/,'宗教领袖'],[/主席$/,'主席'],[/僧人$/,'僧人'],[/将领$/,'将领'],[/统帅$/,'统帅'],[/元帅$/,'元帅'],[/委员长$/,'委员长'],[/总督$/,'总督']])if(re.test(t))return post;
  for(let n=0;n<4;n++){const m=t.match(TITLE_PREFIX);if(!m||m[0].length>=t.length||t[m[0].length]==='教')break;t=t.slice(m[0].length);}
  return t;
}
function historicalIdentity(row){
  const [id,name,categoryIndex,title,birthMonth,birthDetail,birthDay,deathMonth,deathDetail,place,region,country,female,,qid,talents,originalName,looksEstimate,happyEstimate,deathDay]=row;
  const birth=Math.floor(birthMonth/12),month=birthMonth-birth*12;
  let profile=nationalProfile(culturalProfile(region,birth,randomFor(id,0x19ccfe83)),region,birth,randomFor(id,0x6e47a1c3)).key;
  if(['CN','TW','HK','MO'].includes(country))profile=birth<500?'chinaEarly':birth<1949?'chinaImperial':'chinaModern';
  if(country==='JP')profile='japan';
  if(['KR','KP'].includes(country))profile='korea';
  if(country==='MN')profile='chinaImperial';
  if(region==='欧洲')profile=birth<600?'mediterranean':'europe';
  if(country==='EG'&&birth<650)profile=birth<-330?'egypt':'nileLate';
  if(country==='US'||country==='CA'||country==='AU'||country==='NZ')profile='north';
  const life=deathMonth===null?null:Math.max(1,deathMonth-birthMonth-(deathDay!==undefined&&deathDay<birthDay?1:0));
  const maxAge=life===null?Math.max(0,Math.min(PRESENT_MONTH-birthMonth,59*12)):life-1;
  const historical={
    category:HISTORICAL_CATEGORIES[categoryIndex],categoryIndex,title:plainTitle(title),originalName,qid,country,birthDetail,birthDay,deathDetail,looksEstimate,happyEstimate,
    occupation:HISTORICAL_OCCUPATIONS.get(id),
  };
  historical.tags=curatedTalents(HISTORICAL_EDITORIAL_TALENTS[id])
    .sort((a,b)=>a.rank-b.rank);
  // The original estimates still feed the six-attribute model for legacy cards.
  historical.attributeTags=historicalProfile(id)?null:
    (id===CHIANG_ID?talents.map(([i,rank,tier])=>({i,rank,tier})):
      famousTalents(id,birth,categoryIndex,FAMOUS_CRAFT[name]??historical.occupation,talents.map(([i,rank,tier])=>({i,rank,tier}))))
      .sort((a,b)=>a.rank-b.rank);
  return {id,name,birth,month,birthMonth,maxAge,life,region,place,female:!!female,profile,historical};
}
// Extra talents for famous people, drawn from what their field calls for; the most famous get more, and some rank among history's top ten.
const FAMOUS_TALENT_POOLS={
  科学家:'逻辑推理/抽象思维/数量直觉/实验设计/好奇心/专注力/心算/工作记忆/测量/几何/图案辨识/空间推理/类比能力/毅力/细心/长期记忆',
  哲学家:'抽象思维/逻辑推理/类比能力/语言习得/写作/口才/好奇心/专注力/词汇量/想象力/长期记忆/冷静',
  国家或政府首脑:'领导力/谋略/说服力/口才/预判/冷静/抗压力/协商/感染力/面孔记忆/名字记忆/胆量/自律/适应力',
  将领:'谋略/领导力/预判/胆量/冷静/方向感/抗压力/耐力/驾驭/弓术/估距/好胜心/适应力/记路',
  大臣:'谋略/协商/条理性/说服力/文献整理/写作/口才/纠纷调解/会计/细心/耐心',
  宗教人物:'感染力/同理心/口才/毅力/讲故事/耐心/语言习得/自律/冷静/乐观',
};
// The first names are the person's signature talents.
const FAMOUS_OCCUPATION_POOLS=[
  [/^SOCCER/,'足球/身体协调/爆发力/反应速度/耐力/预判/好胜心/平衡感/运动模仿/弹跳力'],
  [/AMERICAN FOOTBALL/,'爆发力/身体协调/投掷准度/反应速度/耐力/好胜心/胆量'],
  [/BASKETBALL/,'篮球/弹跳力/身体协调/爆发力/反应速度/投掷准度/好胜心/耐力'],
  [/TABLE TENNIS/,'乒乓球/反应速度/手眼协调/预判/专注力/手稳/好胜心'],
  [/BOXER/,'拳击/爆发力/反应速度/耐力/耐痛/胆量/好胜心/身体协调'],
  [/MARTIAL/,'武术/身体协调/爆发力/反应速度/平衡感/自律/运动模仿/耐力'],
  [/SWIMMER/,'游泳/水性/耐力/爆发力/身体协调/自律'],
  [/CRICKETER/,'手眼协调/投掷准度/反应速度/身体协调/耐力/好胜心'],
  [/RACING/,'驾驶/反应速度/胆量/冷静/手眼协调/好胜心/预判'],
  [/ATHLETE/,'耐力/爆发力/身体协调/反应速度/好胜心/平衡感/自律'],
  [/CHESS/,'谋略/预判/工作记忆/专注力/逻辑推理/冷静/图案辨识'],
  [/COMPOSER/,'作曲/和声感/音高辨识/节奏感/乐器演奏/音色辨别/专注力/想象力'],
  [/MUSICIAN/,'乐器演奏/音高辨识/节奏感/和声感/音色辨别/手指灵活/感染力'],
  [/SINGER/,'歌唱/感染力/音高辨识/节奏感/音色辨别/舞蹈'],
  [/DANCER/,'舞蹈/节奏感/身体协调/平衡感/运动模仿/感染力'],
  [/PAINTER/,'绘画/色彩辨别/审美力/形状记忆/想象力/色彩记忆/手稳/空间推理'],
  [/CALLIGRAPHER/,'书法/审美力/手稳/形状记忆/专注力/写作'],
  [/COMIC ARTIST/,'绘画/讲故事/想象力/幽默感/形状记忆/审美力'],
  [/^ARTIST/,'绘画/审美力/想象力/创意联想/色彩辨别/雕刻'],
  [/SCULPTOR/,'雕刻/空间推理/手稳/审美力/形状记忆/毅力'],
  [/ARCHITECT/,'营造/空间推理/审美力/测量/几何/装饰设计/想象力'],
  [/FASHION DESIGNER/,'审美力/装饰设计/缝纫/色彩辨别/色彩记忆/想象力'],
  [/^DESIGNER/,'审美力/工业设计/装饰设计/平面设计/空间推理/想象力'],
  [/JOURNALIST/,'新闻采访/写作/口才/好奇心/词汇量/胆量'],
  [/WRITER/,'写作/讲故事/词汇量/想象力/语法感/诗歌/情绪感知/长期记忆'],
  [/FILM DIRECTOR|PRODUCER/,'导演/讲故事/审美力/想象力/领导力/电影摄影/剪辑/情绪感知'],
  [/COMEDIAN/,'幽默感/电影表演/口音模仿/感染力/运动模仿/情绪感知'],
  [/ACTOR/,'电影表演/感染力/口音模仿/情绪感知/运动模仿/幽默感'],
  [/MATHEMATICIAN/,'数量直觉/逻辑推理/抽象思维/心算/几何/图案辨识/工作记忆/专注力'],
  [/PHYSICIST/,'抽象思维/数量直觉/逻辑推理/实验设计/好奇心/心算/专注力'],
  [/ASTRONOMER/,'天文观测/数量直觉/几何/历法/测量/细心/好奇心'],
  [/CHEMIST/,'实验设计/细心/逻辑推理/好奇心/测量/嗅觉辨别'],
  [/BIOLOGIST/,'植物辨识/好奇心/细心/实验设计/图案辨识/耐心'],
  [/GEOLOGIST/,'测量/图案辨识/好奇心/细心/攀登/耐力'],
  [/COMPUTER/,'编程/逻辑推理/抽象思维/数据分析/数量直觉/软件架构'],
  [/INVENTOR/,'创意联想/机械维修/实验设计/空间推理/毅力/好奇心/电路维修'],
  [/ENGINEER/,'空间推理/测量/机械维修/数量直觉/营造/电路维修'],
  [/PSYCHOLOGIST/,'情绪感知/同理心/抽象思维/写作/逻辑推理/好奇心'],
  [/PHYSICIAN/,'护理/细心/同理心/草药辨识/逻辑推理/冷静'],
  [/LINGUIST/,'语言习得/语法感/词汇量/口音模仿/翻译/长期记忆'],
  [/HISTORIAN/,'文献整理/写作/长期记忆/语言习得/条理性/细心'],
  [/GEOGRAPHER/,'制图/方向感/测量/空间推理/好奇心/耐力'],
  [/ARCHAEOLOGIST|ANTHROPOLOGIST/,'好奇心/文献整理/细心/耐心/语言习得/图案辨识'],
  [/SOCIOLOGIST|POLITICAL SCIENTIST/,'抽象思维/写作/逻辑推理/数据分析/同理心/好奇心'],
  [/ECONOMIST/,'数量直觉/逻辑推理/抽象思维/数据分析/写作/预判'],
  [/BUSINESS/,'交易/谋略/预判/说服力/领导力/协商/会计'],
  [/LAWYER|JUDGE/,'口才/逻辑推理/说服力/纠纷调解/冷静/写作/长期记忆'],
  [/SOCIAL ACTIVIST/,'感染力/口才/说服力/毅力/同理心/领导力/胆量'],
  [/EXPLORER/,'方向感/胆量/航海/导航/耐力/适应力'],
  [/PILOT/,'飞行/飞行导航/冷静/反应速度/方向感/胆量'],
  [/ASTRONAUT/,'飞行/冷静/抗压力/耐力/反应速度/胆量'],
  [/PIRATE/,'航海/帆船操控/胆量/谋略/导航/领导力'],
  [/NOBLEMAN/,'驾驭/领导力/谋略/口才/审美力/弓术'],
  [/PUBLIC WORKER/,'条理性/协商/细心/耐心/文献整理/合作性'],
  [/POLITICIAN|DIPLOMAT/,'口才/说服力/协商/谋略/领导力/冷静/感染力'],
];
// What a few people are best known for, where the occupation on record points elsewhere.
const FAMOUS_CRAFT={'李小龙':'MARTIAL ARTS','迈克尔·杰克逊':'SINGER','弗雷迪·默丘里':'SINGER','鲍勃·马利':'SINGER','列奥纳多·达·芬奇':'PAINTER','玛丽·居里':'CHEMIST','王羲之':'CALLIGRAPHER','王献之':'CALLIGRAPHER','颜真卿':'CALLIGRAPHER','柳公权':'CALLIGRAPHER','欧阳询':'CALLIGRAPHER','怀素':'CALLIGRAPHER','米芾':'CALLIGRAPHER','赵孟頫':'CALLIGRAPHER','沃尔特·迪士尼':'COMIC ARTIST'};
const FAMOUS_CRAFT_NAMES=new Set(Object.values(FAMOUS_CRAFT));
// Occupations that are a role rather than a craft: their pool follows the person's category (ruler, general, minister...).
const FAMOUS_ROLE_OCCUPATIONS=/^(POLITICIAN|MILITARY PERSONNEL|NOBLEMAN|RELIGIOUS FIGURE|PHILOSOPHER|DIPLOMAT)$/;
const FAMOUS_FALLBACK='毅力/专注力/好奇心/冷静/适应力/想象力/口才/自律/长期记忆/细心';
const MIND_TALENTS=new Set('逻辑推理/抽象思维/数量直觉/心算/工作记忆/长期记忆/类比能力/谋略/预判/口才/说服力/语言习得/词汇量/语法感/空间推理/图案辨识/实验设计/几何/算术/专注力/规律学习/想象力/创意联想/写作/作曲/编程/领导力/协商/情景记忆/好奇心'.split('/').map(n=>ABILITY_INDEX_BY_NAME.get(n)).filter(i=>i!==undefined));
const BODY_TALENTS=new Set('耐力/爆发力/身体协调/反应速度/平衡感/握力/弹跳力/投掷准度/水性/耐痛/愈合力/耐寒/足球/篮球/乒乓球/拳击/武术/摔跤/游泳/舞蹈/攀登/运动模仿'.split('/').map(n=>ABILITY_INDEX_BY_NAME.get(n)).filter(i=>i!==undefined));
const famousOrder=id=>HISTORICAL_FAME_INDEX.get(id)??HISTORICAL_ROWS.length;
function famousPool(categoryIndex,occupation){
  // Rulers, generals, ministers, philosophers and religious figures are defined by their role; everyone else by their occupation.
  const occ=occupation||'',byRole=categoryIndex>=1&&categoryIndex<=5&&!FAMOUS_CRAFT_NAMES.has(occ)?FAMOUS_TALENT_POOLS[HISTORICAL_CATEGORIES[categoryIndex]]:null;
  return ((byRole??FAMOUS_OCCUPATION_POOLS.find(([re])=>re.test(occ))?.[1]??FAMOUS_TALENT_POOLS[HISTORICAL_CATEGORIES[categoryIndex]]??'')+'/'+FAMOUS_FALLBACK)
    .split('/').map(name=>ABILITY_INDEX_BY_NAME.get(name)).filter(i=>i!==undefined);
}
// Signature talent rank: the most famous are among history's best at it.
// Fame is not ability. Each famous person's card rarity follows what they could actually do:
// the all-time greats of their field are UR; most accomplished figures SSR; those famous mainly for a post, a birth or notoriety SR or R.

const famousMeritCache=new Map();
function famousMerit(id){
  if(id===CHIANG_ID||id===BUFFETT_ID)return 4;
  if(famousMeritCache.has(id))return famousMeritCache.get(id);
  const row=historicalById.get(id),order=famousOrder(id);
  let m=row?FAMOUS_MERIT_BY_NAME[row[16]]:undefined;
  if(m===undefined&&row){const cat=row[2];m=/^Pope /.test(row[16])?2:cat===4?2:cat===2?(order<600?3:2):cat===3?(order<1000?3:2):3;}
  m??=3;famousMeritCache.set(id,m);return m;
}
// a person's two best talents sit inside their own rarity: a UR genius can be among history's top ten, an SR figure cannot
const signatureRank=(id,order,k)=>{
  const m=famousMerit(id),h=id+k*7919;
  if(m>=4)return 1+h%(order<10?10:order<200?100:1000);
  return [0,1e7,1e5,1e3][m]+1+h%([0,9e8,9.9e6,9.9e4][m]);
};
function famousTalents(id,birth,categoryIndex,occupation,existing){
  const order=famousOrder(id),merit=famousMerit(id),count=merit<4?[0,3,5,7][merit]:order<10?14:order<100?11:order<900?8:6;
  // below UR, only the two signature talents reach the card's own rarity; every other talent sits at least one rarity lower
  const below=merit<4?RARITIES[merit].threshold+1:0;
  const r=randomFor(id,0x7a1e57),out=[],taken=new Set();
  const pool=famousPool(categoryIndex,occupation).filter(i=>(ABILITIES[i].since??-1e9)<=birth+30&&(ABILITIES[i].until??1e9)>birth);
  // the first pool entry is always the person's best talent, the second their next best
  const sig=[signatureRank(id,order,0),signatureRank(id,order,1)].sort((a,b)=>a-b);if(sig[1]===sig[0])sig[1]++;
  pool.slice(0,2).forEach((i,k)=>{const rank=sig[k];out.push({i,rank,tier:tierForRank(rank)});taken.add(i);});
  for(const tag of existing)if(!taken.has(tag.i)&&out.length<count){const rank=Math.max(tag.rank,sig[1]+1+tag.i,below);out.push({...tag,rank,tier:tierForRank(rank)});taken.add(tag.i);}
  // the rest spread across every rarity, rarest least often
  for(const i of pool.slice(2)){
    if(out.length>=count)break;if(taken.has(i))continue;taken.add(i);
    const roll=r(),rank=roll<.08?1+Math.floor(r()*1000):roll<.3?1001+Math.floor(r()*99000):roll<.65?100001+Math.floor(r()*9.8e6):2e7+Math.floor(r()*9.7e8);
    const kept=Math.max(rank,sig[1]+1+i,below);out.push({i,rank:kept,tier:tierForRank(kept)});
  }
  return out;
}
// Adult deaths follow a Gompertz law (mortality doubling roughly every 7 years), conditioned on reaching 15.
const GOMPERTZ_B=.1,GOMPERTZ_MODE_SHIFT=5.5;
function gompertzAge(mean,u){
  const c=Math.exp(-GOMPERTZ_B*(mean+GOMPERTZ_MODE_SHIFT));
  return Math.log(Math.exp(15*GOMPERTZ_B)-Math.log(u)/c)/GOMPERTZ_B;
}
function gompertzSurvival(years,mean){
  if(years<=15)return 1;
  const c=Math.exp(-GOMPERTZ_B*(mean+GOMPERTZ_MODE_SHIFT));
  return Math.exp(-c*(Math.exp(GOMPERTZ_B*years)-Math.exp(15*GOMPERTZ_B)));
}
function baseIdentityOf(id){
  const row=historicalById.get(id);
  if(row)return historicalIdentity(row);
  const rng=randomFor(id,0x243f6a88);
  const i=BIRTH_PERIODS.findIndex(period=>id<=period.last);
  const {epoch}=BIRTH_PERIODS[i];
  const [,,,,,underFive,young,adultMean]=epoch;
  const birthMonth=monthOfBirth(id,i);
  const birth=Math.floor(birthMonth/12),month=birthMonth-birth*12;
  const region=weighted(REGIONAL_WEIGHTS[i].map((weight,index)=>[weight,REGIONS[index]]),rng);
  const profile=nationalProfile(culturalProfile(region,birth,rng),region,birth,randomFor(id,0x6e47a1c3));
  const female=rng()<.491;
  const name=profileName(profile,female,birth,rng,id);
  const roll=rng();
  let life;
  if(roll<underFive)life=1+Math.floor(59*rng()**2);
  else if(roll<underFive+young)life=60+Math.floor(120*rng()*(.8+.2*rng()));
  else life=clamp(Math.round(12*gompertzAge(adultMean+(female?1.8:-1.8),Math.max(1e-12,rng()))),180,122*12);
  const maxAge=Math.min(life-1,PRESENT_MONTH-birthMonth);
  return {id,name,birth,month,birthMonth,maxAge,life,region,place:profile.place,female,profile:profile.key,birthPeriod:i};
}
const CHIANG_ROLES=[[1906,'学生'],[1911,'军人'],[1924,'军校校长'],[1926,'统帅'],[1928,'国民政府主席'],[1937,'统帅'],[1943,'国民政府主席'],[1948,'总统']];
const WU_ZETIAN_ROLES=[[637,'才人'],[649,'尼姑'],[652,'昭仪'],[655,'皇后'],[684,'皇太后'],[690,'皇帝']];
function snapshot(identity,age){
  const person=rawSnapshot(identity,age);
  return !person.historical&&person.tier===4?
    {...person,tier:3,score:CARD_SCORE_THRESHOLDS[4]-1}:person;
}
function rawSnapshot(identity,age){
  const {id,birth,month,profile,life}=identity;
  const year=birth+Math.floor((month+age)/12);
  const historical=identity.historical;
  const datedRole=id===CHIANG_ID?lastWhere(CHIANG_ROLES,([since])=>year>=since)?.[1]:historical?.qid==='Q9738'?lastWhere(WU_ZETIAN_ROLES,([since])=>year>=since)?.[1]:null;
  const role=datedRole??(historical&&age>=216?historical.title:
    historical&&age>=168?'青少年':professionFor(profile,year,age,randomFor(id,0xc3194a51)));
  const aptitude=historical?null:aptitudeFor(identity);
  const tags=historical?historical.tags:abilities(identity,age,year,aptitude);
  let career=professionContext(identity,year,age,role);
  const talent=historical?null:careerTalent(tags,year,age);
  if(talent&&!talent.fits.test(career.role)&&randomFor(id,0x2c1f6b3d)()<.4)career={...career,role:talent.job};
  const attributes=attributesFor(identity,age,year,career,tags,aptitude);
  const wish=wishFor(identity,age,year,attributes);
  const x=attributes.targetX??cardX(attributes,tags,life,!!historical),score=scoreForX(x),tier=tierForX(x);
  const art=year>=1950?'modern':PROFILES[profile][3];
  return specialSnapshot({...identity,nation:originOf(identity)[0],era:eraFor(identity),year,age,remaining:life===null?null:life-age,role:career.role,wish:wish?.text,wishKind:wish?.kind,wishId:wish?.id??0,attributes,tags,x,score,tier,art});
}
// A few hand-made cards: fixed age and chosen talents. Two of them are prehistoric look-alikes.
const SPECIAL_PEOPLE={
  11451419198:{age:288,life:61*12,role:'说书人',attr:[88,96,118,152,128,92],tags:[['讲故事',4],['舞蹈',4],['歌唱',3],['运动模仿',3],['感染力',3],['口音模仿',2],['情绪感知',2],['幽默感',2]]},
  1635859085:{name:'埃伦·里福·马斯可',latin:'Elun Reef Musko',female:false,age:480,life:83*12,role:'制石人',attr:[72,166,58,171,62,124],tags:[['好奇心',4],['创意联想',4],['胆量',3],['毅力',3],['投掷准度',3],['制器',3],['抽象思维',2],['好胜心',2],['工作记忆',2]]},
  4469487301:{name:'唐纳多·约翰·特朗朴',latin:'Donuld Jon Trumpp',female:false,age:840,life:96*12,role:'交换货物的行商',attr:[96,118,104,176,74,142],tags:[['口才',4],['说服力',4],['感染力',3],['交易',3],['协商',3],['营造',3],['好胜心',3],['胆量',2],['抗压力',2]]},
};
for(const sp of Object.values(SPECIAL_PEOPLE))if(sp.latin)NAME_LATIN.set(sp.name,sp.latin);
function identityOf(id){
  const base=baseIdentityOf(id),sp=SPECIAL_PEOPLE[id];
  return sp?{...base,...(sp.name?{name:sp.name}:{}),...(sp.female!==undefined?{female:sp.female}:{}),life:sp.life,maxAge:sp.life}:base;
}
function specialSnapshot(p){
  const sp=SPECIAL_PEOPLE[p.id];if(!sp)return p;
  const attributes=p.attributes.map((a,i)=>{const rank=rankForScore(sp.attr[i]);return {...a,score:sp.attr[i],rank,scoreRank:rank,tier:tierForRank(rank)};});
  const tags=sp.tags.map(([name,tier],k)=>({i:ABILITY_INDEX_BY_NAME.get(name),rank:Math.max(1,Math.floor(RARITIES[tier].threshold*(.3-k*.02))),tier}));
  const x=TIER_X[4]*.4; // just inside UR, like a famous person's card
  return {...p,role:sp.role,attributes,tags,x,score:scoreForX(x),tier:4};
}
function drawSnapshot(identity){
  const value=crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;
  const fixed=SPECIAL_PEOPLE[identity.id]?.age;
  return snapshot(identity,fixed??Math.floor(value*(identity.maxAge+1)));
}
function drawPerson(id=drawId()){return drawSnapshot(identityOf(id));}

const PHYSICAL_TRAITS=new Set(['耐力','爆发力','身体协调','反应速度','运动模仿']);
const COGNITIVE_TRAITS=new Set(['空间推理','数量直觉','情景记忆','语言习得','图案辨识','创意联想','专注力']);
const PHYSICAL_SKILLS=new Set(['攀登','游泳','舞蹈','驾驭','弓术','摔跤','武术','篮球','乒乓球','足球','拳击','运动训练']);
const COGNITIVE_SKILLS=new Set(['算术','几何','天文观测','实验设计','编程','数据分析','会计','制图','翻译','导航','软件架构','芯片设计','计算机图形','飞行导航','数据可视化','机器学习','自动化','网页开发']);
const PHYSICAL_INNATE=ABILITIES.filter(ability=>PHYSICAL_TRAITS.has(ability.name));
const COGNITIVE_INNATE=ABILITIES.filter(ability=>COGNITIVE_TRAITS.has(ability.name));
const PHYSICAL_ABILITY_INDICES=ABILITIES.flatMap(({name},i)=>PHYSICAL_TRAITS.has(name)||PHYSICAL_SKILLS.has(name)?[i]:[]);
const HISTORICAL_FAME_UR=900;
const HISTORICAL_FAME_INDEX=new Map(HISTORICAL_FAME_ORDER.map((id,i)=>[id,i]));
const historicalFame=new Map(HISTORICAL_FAME_ORDER.map((id,i)=>[
  id,i<HISTORICAL_FAME_UR?i+1:RARITIES[4].threshold+i-HISTORICAL_FAME_UR+1,
]));
historicalFame.set(BUFFETT_ID,937);
const percentileOfRank=rank=>(TOTAL-rank)*100/TOTAL;
const rankForPercentile=pct=>clamp(Math.round(TOTAL*(1-pct/100)),1,TOTAL);
const tierForRank=rank=>lastIndexWhere(RARITIES,rarity=>rank<=rarity.threshold);
function rankForScore(score){
  if(score<99)return rankForPercentile(score+.25);
  return Math.max(1,Math.floor(RARITIES[1].threshold*10**((99-score)/10)));
}
function aptitudeInputs(identity){
  const index=BigInt(identity.id-1);
  const ranks=ATTRIBUTES.map(attribute=>rankAt(attribute,index));
  const means=[PHYSICAL_INNATE,COGNITIVE_INNATE].map(group=>
    group.reduce((sum,ability)=>sum+percentileOfRank(rankAt(ability,index)),0)/group.length,
  );
  const lifeYears=identity.life===null?null:identity.life/12;
  const adultMean=identity.birthPeriod===undefined?63:BIRTH_PERIODS[identity.birthPeriod].epoch[7];
  const physicalLife=lifeYears===null?0:lifeYears<15?-7:clamp((lifeYears-adultMean)*.62,-12,19);
  const longevityFloor=lifeYears===null?0:
    lifeYears>=120?92:lifeYears>=110?79:lifeYears>=100?60:lifeYears>=90?43:lifeYears>=80?23:0;
  return {
    ranks,longevityFloor,
    physical:percentileOfRank(ranks[0])+physicalLife+(means[0]-50)*.38,
    cognitive:percentileOfRank(ranks[1])+(means[1]-50)*.62,
  };
}
function aptitudeFor(identity){
  const inputs=aptitudeInputs(identity);
  return {
    ranks:inputs.ranks,
    fitness:Math.max(inputs.longevityFloor,Math.min(98.8,attributePercentile(0,inputs.physical))),
    thinking:Math.min(98.8,attributePercentile(1,inputs.cognitive)),
  };
}
function traitFloor(tags,traits,skills,physical,seedRank=TOTAL/2){
  let pct=0;
  for(const tag of tags){
    const {name}=ABILITIES[tag.i],innate=traits.has(name);
    if(!innate&&!skills.has(name))continue;
    const direct=physical&&['耐力','爆发力','身体协调'].includes(name);
    const floor=(direct?[0,76,90,97,99.2]:innate?[0,69,84,94,97.5]:[0,62,77,88,95])[tag.tier];
    const variation=(Math.min(98.8,Math.max(0,99.6-floor)))*percentileOfRank(seedRank)*.003;
    pct=Math.max(pct,floor+variation);
  }
  return pct;
}

const AGRARIAN=AGRARIAN_WORK;
const PUBLIC_ROLE=/作者|学者|官员|说书|艺人|演员|歌手|音乐|记者|编辑|运动员|创作者|教师|研究|医者|商人|商贩|行商|掌柜|店主|书吏|抄写/;
const LARGE_AUDIENCE=/作者|记者|艺人|演员|歌手|音乐|运动员|创作者|官员/;
const WRITTEN_CULTURES=new Set(['korea','eastafrica','turkish','russian','british','iberian','italian','french','brazil','vietnam','thai','filipino','southasiaMuslim','chinaEarly','chinaImperial','chinaModern','japan','india','tamil','iran','persian','west','westAncient','mediterranean','egypt','nileLate','europe','north','spanish','swahili','indoModern','southeast']);
function professionContext(identity,year,age,originalRole){
  if(identity.historical)return {role:originalRole,urban:false};
  const rng=randomFor(identity.id,0x5279d8ef);
  const farming=AGRARIAN.test(originalRole);
  const urbanChance=year>=2000?.59:year>=1950?.44:year>=1850?.28:year>=1500?.17:year>=0?.10:year>=-3000?.065:0;
  const urban=rng()<urbanChance*(farming?.34:1);
  if(age<216||!urban||rng()>.43)return {role:originalRole,urban};
  const choices=year>=2005?jobTable('教师*5/小店店主*5/商人*4/工程师*3/公务员*3/会计*2/程序员*2/医师*1.5/研究人员*1.5/设计师*1.5/律师*1/记者*1/编辑*1/网络创作者*.8/音乐人*.5/演员*.4/运动员*.4'):
    year>=1920?jobTable('教师*5/店主*5/商人*4/职员*4/工程师*2/会计*2/医师*1.5/律师*1/记者*1/编辑*1/音乐人*.5/演员*.4/运动员*.4'):
    year>=1500?jobTable('商贩*5/商人*3/掌柜*3/医者*1.5/书吏*1.5/说书人*.6/学者*.8/印刷工*.6'):
    year>=-3000&&WRITTEN_CULTURES.has(identity.profile)?jobTable('市集商贩*5/手艺人*5/书吏*1.2/医者*1/抄写员*.8/行商*2/学者*.5'):
    jobTable('交换货物的行商/手艺人/搬运工');
  return {role:weighted(choices,rng),urban};
}
function fameExposure(year,age,{role,urban},rank,looks=50){
  const time=year>=2005?40:year>=1995?33:year>=1950?23+(year-1950)*.19:
    year>=1800?10+(year-1800)*.08:year>=1450?6+(year-1450)*.01:year>=0?2+(year/1450)*4:year>=-3500?1:0;
  const publicRole=PUBLIC_ROLE.test(role),largeAudience=LARGE_AUDIENCE.test(role);
  const isolated=!urban&&AGRARIAN.test(role);
  const career=age<72?-11:age<216?-6:Math.min(9,(age-216)/75);
  const reach=urban?9:isolated?-9:0;
  const imageReach=year>=1920&&/演员|歌手|创作者/.test(role)?(looks-50)*.11:0;
  const occupation=(largeAudience?19:publicRole?12:0)+imageReach;
  return {score:percentileOfRank(rank)*.72+time+career+reach+occupation,publicRole,largeAudience,isolated};
}
function ordinaryFameRank(rank,year,age,exposure){
  const historicalSSR=HISTORICAL_FAME_ORDER.length-HISTORICAL_FAME_UR;
  const urbanCareer=exposure.publicRole||exposure.score>=92;
  if(age>=180&&!(year<1450&&exposure.isolated)){
    const penalty=year>=1995?(urbanCareer?1:4):year>=1800?(urbanCareer?2:12):(urbanCareer?3:35);
    const tail=rank*penalty;
    if(tail<=RARITIES[1].threshold){
      return tail+HISTORICAL_FAME_UR+(tail>RARITIES[4].threshold-HISTORICAL_FAME_UR?historicalSSR:0);
    }
  }
  return rankForPercentile(Math.min(98.95,attributePercentile(2,exposure.score)));
}
const SPORTS_OCCUPATIONS=new Set(['AMERICAN FOOTBALL PLAYER','ATHLETE','BASEBALL PLAYER','BASKETBALL PLAYER','BOXER','CRICKETER','CYCLIST','DANCER','GYMNAST','MARTIAL ARTS','SOCCER PLAYER','SWIMMER','TABLE TENNIS PLAYER','TENNIS PLAYER','WRESTLER']);
const RESEARCH_OCCUPATIONS=new Set(['ANTHROPOLOGIST','ARCHAEOLOGIST','ASTRONOMER','BIOLOGIST','CHEMIST','COMPUTER SCIENTIST','ECONOMIST','LINGUIST','MATHEMATICIAN','PHYSICIST','POLITICAL SCIENTIST','PSYCHOLOGIST','SOCIOLOGIST']);
const HISTORICAL_SKILLS={
  'ACTOR':'电影表演','ARCHITECT':'营造','BASKETBALL PLAYER':'篮球','BIOLOGIST':'实验设计','BOXER':'拳击','CHEMIST':'实验设计',
  'COMPOSER':'作曲','COMPUTER SCIENTIST':'编程','DANCER':'舞蹈','DIPLOMAT':'协商','FILM DIRECTOR':'导演',
  'HISTORIAN':'文献整理','JOURNALIST':'新闻采访','MARTIAL ARTS':'武术','MUSICIAN':'乐器演奏','PAINTER':'绘画','PILOT':'飞行',
  'SCULPTOR':'雕刻','SINGER':'歌唱','SOCCER PLAYER':'足球','SWIMMER':'游泳','TABLE TENNIS PLAYER':'乒乓球','WRITER':'写作','WRESTLER':'摔跤',
};
const ABILITY_INDEX=new Map(ABILITIES.map(({name},i)=>[name,i]));
function historicalSkillIndex(historical){
  const name=historical.title.includes('武术家')?'武术':HISTORICAL_SKILLS[historical.occupation];
  return ABILITY_INDEX.get(name);
}
function legacyHistoricalAbilities({id,historical},age,year){
  if(id===CHIANG_ID)return historical.attributeTags;
  const i=historicalSkillIndex(historical),ability=ABILITIES[i];
  if(!ability||year<ability.since||year>=ability.until||age<ability.minAge+72||historical.attributeTags.some(tag=>tag.i===i))return historical.attributeTags;
  const order=famousOrder(id),rank=signatureRank(id,order,2)+(order<10?10:order<200?100:order<900?1000:5000);
  return historical.attributeTags.concat({i,rank,tier:tierForRank(rank)}).sort((a,b)=>a.rank-b.rank);
}
const HISTORICAL_MIND=[97,95,82,86,85,77,68];
const HISTORICAL_CASES={
  Q859:{body:122},Q913:{body:108},Q91:{body:112},Q8479:{body:124},Q3044:{body:112},Q720:{body:118},Q8409:{body:118}, // known for size, strength or a soldier's life
  Q5588:{body:[18,24]},Q8007:{body:[39,28]}, // an accident at 18; polio at 39
  Q762:{body:108,looks:115},Q42786:{looks:142},Q106529:{looks:140},Q34851:{looks:142},X89299638955:{looks:138},Q5679:{looks:122},Q36107:{body:146}, // famous looks and build
  Q4604:{body:118,why:{0:'身材高大，精通射箭和驾车，活到七十多岁。'},source:'https://en.wikipedia.org/wiki/Confucius'},
  Q937:{mind:154,why:{1:'创立相对论，并因光电效应定律获诺贝尔物理学奖。'},source:'https://www.nobelprize.org/prizes/physics/1921/einstein/facts/'},
  Q7186:{mind:151,why:{1:'研究放射性，分别获得诺贝尔物理学奖和化学奖。'},source:'https://www.nobelprize.org/prizes/chemistry/1911/marie-curie/facts/'},
  Q17714:{mind:147,body:[21,20],luck:86,why:{0:'成年后患运动神经元病，行动能力逐步受限。',1:'在黑洞物理与宇宙学研究中取得重要成果。',5:'确诊后仍继续生活和研究数十年。'},source:'https://www.cai.cam.ac.uk/stephen-hawking-caius-speech'},
  Q16397:{body:143,why:{0:'少年时代开始习武，成年后从事武术教学和动作电影。'},source:'https://brucelee.com/bruce-lee/'},
  Q4616:{looks:146,luck:36,why:{4:'她的银幕形象成为二十世纪流行文化的一部分。',5:'获得广泛的事业机会，36 岁时去世。'},source:'https://www.smithsonianmag.com/arts-culture/just-the-right-touch-73544002/'},
  Q38203:{mind:109,luck:39,why:{1:'幼年失去视听能力后，学会多种沟通方式并从事写作。',5:'幼年失去视听能力，后来得到安妮·沙利文长期指导。'},source:'https://www.afb.org/about-afb/history/online-museums/helen-keller-museum/childhood'},
  Q8023:{luck:46,why:{5:'生平有超过 27 年在狱中度过，获释后出任南非总统。'},source:'https://www.nelsonmandela.org/trials-and-prison-chronology'},
  Q5582:{luck:32,why:{5:'生前经历健康困扰，艺术声誉主要在身后扩大。'},source:'https://www.vangoghmuseum.nl/en/art-and-stories/stories/vincents-illness-and-the-healing-power-of-art'},
};
function historicalAgeBoundaries({id,historical,birthMonth,maxAge}){
  const profile=historicalProfile(id);
  if(profile){
    const [,changes,talents,wishes]=profile;
    const points=[...changes.map(change=>change[0]),...talents.map(tag=>tag[2]),...wishes.map(wish=>wish[0])];
    return [0,...new Set(points.filter(age=>age>0&&age<=maxAge)),maxAge+1].sort((a,b)=>a-b);
  }
  const skill=ABILITIES[historicalSkillIndex(historical)];
  const biography=HISTORICAL_CASES[historical.qid];
  const milestones=[];
  if(skill)milestones.push(Math.max(skill.minAge+72,skill.since*12-birthMonth),skill.until*12-birthMonth);
  if(Array.isArray(biography?.body))milestones.push(biography.body[0]*12);
  if(biography?.looks!==undefined)milestones.push(16*12);
  return [0,...new Set(milestones.filter(age=>age>0&&age<=maxAge).sort((a,b)=>a-b)),maxAge+1];
}
const HISTORICAL_ATTRIBUTE_BASIS=[
  '参考生平寿命、职业的身体要求与相关专长。',
  '参考本人职业、公开成就与相关专长。',
  '参考生平记载中的际遇与心境。',
  '参考 Pantheon 历史知名度及在人物卡名单中的次序。',
  '参考画像、照片与同时代人的描述。',
  '参考所处年代、寿命及有记录的重要际遇。',
];
const FAMOUS_WARRIORS=new Set(['项羽','吕布','关羽','张飞','赵云','马超','典韦','许褚','李存孝','霍去病','李广','薛仁贵','尉迟恭','秦琼','岳飞','常遇春','斯巴达克斯','列奥尼达一世','阿喀琉斯','亚历山大大帝','理查一世','汉尼拔','冉闵','高长恭','罗成','杨再兴','戚继光','宫本武藏','本多忠胜','真田幸村','源义经','乙支文德','西莫·海耶','萨拉丁','贝尔特朗·杜·盖克兰','威廉·华莱士','罗伯特一世','贞德','圣女贞德','图帕克·阿马鲁']);
function historicalCardTarget(id,merit){
  if(id===CHIANG_ID)return SCORE_A*SCORE_Q**6.2;
  if(id===BUFFETT_ID)return SCORE_A*SCORE_Q**6.9;
  if(id===88284372141||id===87801627524)return SCORE_A*SCORE_Q**6.2; // Adolf Hitler and Joseph Stalin, card score only.
  const count=HISTORICAL_FAME_ORDER.length,order=HISTORICAL_FAME_INDEX.get(id)??count;
  const [lo,hi]=[[0,0],[104,118],[121,138],[141,158],[161,174]][merit];
  const score=Math.min(hi,lo+(hi-lo)*(1-Math.log(order+1)/Math.log(count))+randomFor(id,0x5c0e)()*3);
  return SCORE_A*SCORE_Q**((score-100)/10);
}
function historicalAttributes(identity,age){
  const profile=historicalProfile(identity.id);
  if(profile){
    const [base,changes,,,basis,source]=profile;
    const scores=base.slice();
    for(const [fromAge,axis,score] of changes){
      if(fromAge>age)break;
      if(axis!==0)scores[axis]=score;
    }
    const list=ATTRIBUTES.map(({name},i)=>{
      if(i===3){
        // Historically curated profiles share the original fame rankings.
        const rank=identity.id===CHIANG_ID?rankForScore(169):historicalFame.get(identity.id);
        return {name,rank,scoreRank:rank,score:scoreForRank(rank),tier:tierForRank(rank),
          basis:HISTORICAL_ATTRIBUTE_BASIS[i],source:null};
      }
      const rank=rankForScore(scores[i]);
      return {name,rank,scoreRank:rank,score:scores[i],tier:tierForRank(rank),basis,source};
    });
    list.targetX=historicalCardTarget(identity.id,famousMerit(identity.id));
    return list;
  }
  if(identity.id===CHIANG_ID){
    const values=[87,126,42,169,65,91];
    const notes=['参考军事训练与较长寿命，未设定为顶尖体能。','参考军政组织与权力协调能力，同时考虑重大决策的局限。','游戏估值：长期政治与战争压力，无法直接测量个人幸福。','参考其在二十世纪中国近现代史中的广泛知名度。','游戏估值，依据历史照片。','游戏估值：较长寿命与政治际遇，亦经历重大挫折。'];
    const list=ATTRIBUTES.map(({name},i)=>{const rank=rankForScore(values[i]);return {name,rank,scoreRank:rank,score:values[i],tier:tierForRank(rank),basis:notes[i],source:null};});
    list.targetX=SCORE_A*SCORE_Q**6.2;
    return list;
  }
  const {id,historical:{qid,occupation,categoryIndex,looksEstimate,happyEstimate},life,birth,birthMonth}=identity;
  const year=Math.floor((birthMonth+age)/12);
  const tags=legacyHistoricalAbilities(identity,age,year);
  const referenceAge=Math.min(30*12,identity.maxAge);
  const bodyTags=legacyHistoricalAbilities(identity,referenceAge,Math.floor((birthMonth+referenceAge)/12));
  const custom=HISTORICAL_CASES[qid]??{};
  const years=life===null?null:life/12;
  const sports=SPORTS_OCCUPATIONS.has(occupation);
  const active=sports||categoryIndex===3||['ASTRONAUT','EXPLORER','PILOT'].includes(occupation);
  const baselineBody=years===null?56:clamp(57+(years-60)*.49,42,96);
  // Commanders before the modern era rode and fought with their troops; the famous fighters among them were exceptional.
  const generalBody=categoryIndex!==3?0:FAMOUS_WARRIORS.has(identity.name)?128+randomFor(id,0x6b0d)()*12:birth<1800?100+randomFor(id,0x6b0d)()*14:84+randomFor(id,0x6b0d)()*10;
  const sportsBody=!sports?0:/RACING/.test(occupation)?96+randomFor(id,0x5b1d)()*8:(famousMerit(id)>=3?128:114)+randomFor(id,0x5b1d)()*12; // champions are among the fittest people who ever lived
  const trainedBody=Math.max(baselineBody,sports?sportsBody:active?76:0,generalBody,traitFloor(bodyTags,PHYSICAL_TRAITS,PHYSICAL_SKILLS,true));
  const body=typeof custom.body==='number'?custom.body:trainedBody;
  const merit=famousMerit(id),mindFloor=merit>=4?HISTORICAL_MIND[categoryIndex]:merit===3?HISTORICAL_MIND[categoryIndex]-8:merit===2?Math.min(HISTORICAL_MIND[categoryIndex]-18,70):56;
  const mind=Math.max(mindFloor,RESEARCH_OCCUPATIONS.has(occupation)?(merit>=3?101:84):0,
    ['CHESS PLAYER','INVENTOR','ENGINEER','PHILOSOPHER'].includes(occupation)?103:0,
    ['ARCHITECT','COMPOSER','WRITER','HISTORIAN','LAWYER','DIPLOMAT'].includes(occupation)?87:0,
    traitFloor(tags,COGNITIVE_TRAITS,COGNITIVE_SKILLS,false));
  const contemporaryLife=birth>=1900?69:birth>=1750?62:55;
  const luck=years===null?50:clamp(50+(years-contemporaryLife)*.52,22,90);
  // Looks and happiness come from recorded descriptions where they exist; otherwise from the life itself plus individual variation.
  const jitter=(salt,span)=>(randomFor(id,salt)()-.5)*span;
  const happy=happyEstimate??clamp(50+(years===null?0:(years-contemporaryLife)*.25)-(years!==null&&years<35?10:0)+jitter(0x4a17,24),15,85);
  const looks=looksEstimate??clamp(52+jitter(0x10c5,28)+(birth>=1900&&['ACTOR','SINGER','DANCER'].includes(occupation)?16:0),25,88);
  const scores=[body,custom.mind??mind,happy,0,age>=16*12?(custom.looks??looks):clamp(looks,30,70),Math.min(custom.luck??luck,luckCap(life))];
  const raw=scores.map((score,i)=>i===3?historicalFame.get(id):rankForScore(Math.floor(score)));
  // Intellect and physique cannot sit far below the talents that depend on them.
  for(const [slot,set,material] of [[1,MIND_TALENTS,tags],[0,BODY_TALENTS,bodyTags]]){
    const ranks=material.filter(tag=>set.has(tag.i)&&tag.tier===4).map(tag=>tag.rank).sort((a,b)=>a-b);
    if(ranks.length>=2)raw[slot]=Math.min(raw[slot],ranks[1]*30);
    else if(ranks.length===1)raw[slot]=Math.min(raw[slot],ranks[0]*400);
  }
  const target=historicalCardTarget(id,merit);
  // The rarity is set by merit alone; the numbers shown are the person's own estimates, unscaled.
  const list=ATTRIBUTES.map(({name},i)=>{
    // Shown values are the historical estimates; the card score uses the pulled-up ranks so every famous card stays UR.
    // when the card is pulled down, what is shown comes down with it: no more brilliant numbers on a modest card
    const rank=raw[i],scoreRank=rank;
    const note=(i===4&&age<16*12)||(i===0&&Array.isArray(custom.body))?null:custom.why?.[i];
    return {name,rank,scoreRank,score:scoreForRank(rank),tier:tierForRank(rank),
      basis:note??HISTORICAL_ATTRIBUTE_BASIS[i],source:note?custom.source:null};
  });
  list.targetX=target;
  return list;
}
// Luck has to fit the whole life: above 50 nobody dies before 3, above 90 everyone passes 10, above 99 everyone passes 20.
const luckCap=life=>life===null||life===undefined?Infinity:life<36?50:life<120?90:life<240?99:Infinity;
const cappedLuck=(id,pct,cap)=>pct<=cap?pct:cap-randomFor(id,0x1ac7)()*cap*.3;
function attributesFor(identity,age,year,career,tags,aptitude){
  if(identity.historical)return historicalAttributes(identity,age);
  const {ranks,fitness,thinking}=aptitude;
  // Base the physique bonuses on the person's birth era, independent of the drawn age.
  const index=BigInt(identity.id-1),bodyTags=[];
  for(const i of PHYSICAL_ABILITY_INDICES){
    const {minAge,since,until}=ABILITIES[i];
    if(minAge&&(identity.birth<since||identity.birth>=until))continue;
    const rank=rankAt(ABILITIES[i],index);
    if(rank<=RARITIES[1].threshold)bodyTags.push({i,tier:tierForRank(rank)});
  }
  const baseBodyPct=Math.max(fitness,traitFloor(bodyTags,PHYSICAL_TRAITS,PHYSICAL_SKILLS,true,ranks[0]));
  const bodyPct=Math.max(fitness,traitFloor(tags,PHYSICAL_TRAITS,PHYSICAL_SKILLS,true,ranks[0]));
  const mindPct=Math.max(thinking,traitFloor(tags,COGNITIVE_TRAITS,COGNITIVE_SKILLS,false,ranks[1]));
  const ageYears=age/12;
  const relativeLife=identity.life/12-BIRTH_PERIODS[identity.birthPeriod].epoch[7];
  const cap=luckCap(identity.life);
  const luckPct=cappedLuck(identity.id,clamp(percentileOfRank(ranks[5])+clamp(relativeLife*.17,-9,9),0,98.8),cap);
  const looksPct=clamp(percentileOfRank(ranks[4])+(bodyPct-50)*.075-clamp((ageYears-66)*.19,0,7),0,98.8);
  const happyBase=percentileOfRank(ranks[2]);
  const happyPct=clamp(happyBase+(bodyPct-50)*.13+(luckPct-50)*.10,0,98.8);
  const fame=ordinaryFameRank(ranks[3],year,age,fameExposure(year,age,career,ranks[3],looksPct));
  // A percentile clamped to zero would put everyone on the very last rank; spread them over the bottom 1% instead.
  const spread=(rank,axis)=>rank<TOTAL?rank:TOTAL-Math.floor(randomFor(identity.id,0x5b10+axis)()*(RARITIES[1].threshold-1));
  const preserveRare=(axis,pct)=>ranks[axis]<=RARITIES[1].threshold?ranks[axis]:rankForPercentile(pct);
  const linked=[
    Math.min(ranks[0]<=RARITIES[1].threshold?ranks[0]:TOTAL,rankForPercentile(baseBodyPct)),
    Math.min(ranks[1]<=RARITIES[1].threshold?ranks[1]:TOTAL,rankForPercentile(mindPct)),
    preserveRare(2,happyPct),fame,preserveRare(4,looksPct),cap<=99?rankForPercentile(luckPct):preserveRare(5,luckPct),
  ].map(spread);
  return ATTRIBUTES.map(({name},i)=>{
    const rank=linked[i];
    return {name,rank,score:scoreForRank(rank),tier:tierForRank(rank)};
  });
}
function trainingAdjustment(ability,aptitude){
  const score=PHYSICAL_SKILLS.has(ability.name)?aptitude.fitness:
    COGNITIVE_SKILLS.has(ability.name)?aptitude.thinking:50;
  return Math.round((50-score)*.46);
}
// Breakpoints are estimated from the same simulated population used to generate cards.

function attributePercentile(axis,score){
  const quantiles=ATTRIBUTE_QUANTILES[axis];
  if(!quantiles.length)return clamp(score,0,98.9);
  let low=0,high=quantiles.length-1;
  if(score<=quantiles[low])return 0;
  if(score>=quantiles[high])return 100;
  while(high-low>1){
    const middle=(low+high)>>1;
    if(quantiles[middle]<=score)low=middle;
    else high=middle;
  }
  const start=quantiles[low],end=quantiles[high];
  return 100*(low+(score-start)/Math.max(.000001,end-start))/(quantiles.length-1);
}

// a few lives took a turn: [from month, to month, wish group]
const FAMOUS_WISH_SPECIAL={89369473026:[[14*12,26*12,'famous-painter-youth']]};
const FAMOUS_WISH_ROLES=[[/SOCCER|BASKETBALL|TENNIS|BOXER|MARTIAL|SWIMMER|ATHLETE|CRICKETER|RACING|SKATER|WRESTLER|GYMNAST|CYCLIST|GOLFER/,'athlete'],
  [/PAINTER|SCULPTOR|ARCHITECT|DESIGNER|COMIC ARTIST|PHOTOGRAPHER/,'artist'],[/COMPOSER|MUSICIAN|SINGER|DANCER|CONDUCTOR/,'musician'],
  [/WRITER|JOURNALIST|POET/,'writer'],[/FILM DIRECTOR|PRODUCER/,'director'],[/ACTOR|COMEDIAN/,'actor'],[/EXPLORER|PILOT|ASTRONAUT|PIRATE/,'explorer'],
  [/BUSINESS|ECONOMIST/,'business'],[/MATHEMATICIAN|PHYSICIST|ASTRONOMER|CHEMIST|BIOLOGIST|GEOLOGIST|INVENTOR|ENGINEER|PHYSICIAN|COMPUTER/,'scientist']];
const FAMOUS_WISH_BY_CATEGORY=['scientist','philosopher','ruler','general','minister','religious',null];
function famousWish({id,historical},age,year){
  const profile=historicalProfile(id);
  if(profile){
    const stage=lastWhere(profile[3],([fromAge])=>age>=fromAge);
    // The age and person already determine this wish, so gift codes do not need a new wish ID.
    return stage?{text:stage[1],kind:'famous',id:0}:null;
  }
  if(id===CHIANG_ID){const a=age/12;return CHIANG_WISHES[a<14?0:a<24?1:a<37?2:a<49?3:a<61?4:a<68?5:a<81?6:7];}
  if(historical.qid==='Q9738'&&year>=655&&year<684)return WU_ZETIAN_EMPRESS_WISH;
  const role=FAMOUS_WISH_BY_CATEGORY[historical.categoryIndex]??FAMOUS_WISH_ROLES.find(([re])=>re.test(historical.occupation||''))?.[1]??'other';
  const stage=age<14*12?0:age<30*12?1:age<55*12?2:3,special=FAMOUS_WISH_SPECIAL[id]?.find(([from,to])=>age>=from&&age<to);
  const group=special?.[2]??(FAMOUS_OWN_WISHES[id]?.[stage]?`own-${id}-${stage}`:`famous-${role}-${stage}`);
  const wish=wishChoice(group,randomFor(id,0x3a11c5^Math.imul(age,0x9e3779b9)));
  return correctedHistoricalWish(id,historical,age,year,wish);
}
function rememberWish(history,id){
  return [...history.slice(-(RECENT_WISH_LIMIT-1)),id||0];
}
function applyWish(person,id){
  if (person.card) return person;
  // Replace the old wish on this version of the card even if a gift supplied it explicitly.
  if(historicalProfile(person.id)||person.id===CHIANG_ID||person.wishId===WU_ZETIAN_EMPRESS_WISH.id)return person;
  const wish=WISH_BY_ID[id];
  if(!wish||wish.kind!==person.wishKind)return person;
  const next=person.historical&&wish.kind==='famous'
    ? correctedHistoricalWish(person.id,person.historical,person.age,person.year,wish)
    : wish;
  return {...person,wish:next.text,wishId:next.id};
}
function availableWish(person,seen){
  if (person.card) return person;
  if(!person.wishId||person.wishKind==='famous')return person;
  const recentGoals=new Set([...seen].map(id=>WISH_BY_ID[id]?.goal));
  if(!seen.has(person.wishId)&&!recentGoals.has(WISH_BY_ID[person.wishId].goal))return person;
  const pool=WISH_GROUPS.get('variant-'+person.wishKind);
  const rng=randomFor(person.id,0x275694a1^Math.imul(person.age,0x7feb352d));
  const start=Math.floor(rng()*pool.length);
  let fallback=seen.has(person.wishId)?0:person.wishId;
  for(let i=0;i<pool.length;i++){
    const wish=pool[(start+i)%pool.length];
    if(seen.has(wish.id))continue;
    if(!recentGoals.has(wish.goal))return applyWish(person,wish.id);
    fallback ||= wish.id;
  }
  return applyWish(person,fallback);
}

function wishChoice(group,rng){
  return pick(WISH_GROUPS.get(group),rng);
}
function commonWish(group,rng){
  return pick(COMMON_WISH_ITEMS[group],rng);
}
function wishFor(identity,age,year,attributes){
  if(age<72)return null;
  if(identity.historical)return famousWish(identity,age,year);
  const rng=randomFor(identity.id,0x51d729a3^Math.imul(age,0x9e3779b9));
  const wish=pickWish(identity,age,year,attributes,rng);
  if(attributes[1].score>=25||wish.common&&!/[，。]/.test(wish.text))return wish;
  return wishChoice((rng()<.2?'direct-':'variant-')+wish.kind,rng);
}
function pickWish(identity,age,year,attributes,rng){
  const [body,intellect,happiness,fame,,luck]=attributes.map(attribute=>attribute.score);
  const child=age<168,elder=age>=720,forage=year<-8000,modern=year>=1880,money=year>=-500&&(modern||!['tribal','woven'].includes(PROFILES[identity.profile][3]));
  const healthChance=body<=20?.40-body*.01:body<=40?.10:.027;
  if(rng()<healthChance){
    if(!child&&money&&rng()<.22)return commonWish('health',rng);
    return wishChoice(child?'healChild':money&&rng()<.38?'care':'health',rng);
  }
  const cherishChance=happiness>=80?.28+Math.min(.12,(happiness-80)*.006):.065;
  if(rng()<cherishChance){
    if(!child&&rng()<.20)return commonWish('cherish',rng);
    return wishChoice(child?'childCherish':'cherish',rng);
  }
  if(child){
    if(rng()<.16)return commonWish('child',rng);
    if(rng()<(forage?.24:.09))return rng()<.50?commonWish('food',rng):wishChoice('food',rng);
    return wishChoice('child',rng);
  }
  if(!modern&&rng()<(forage?.24:.17)){
    return rng()<.52?commonWish('food',rng):wishChoice(forage?'food':'farm',rng);
  }
  if(money&&rng()<(modern?.18:.11))return rng()<.48?commonWish('money',rng):wishChoice('money',rng);
  if(elder&&rng()<.27)return wishChoice('elder',rng);
  if(luck<=16&&rng()<.13)return wishChoice('quiet',rng);
  if(fame>=85&&rng()<.22)return wishChoice('quiet',rng);
  if(intellect>=80&&rng()<.15&&year>=-2500)return wishChoice('learn',rng);
  if(forage)return wishChoice(pick(['forage','strength','food','travel'],rng),rng);
  const choices=modern?['work','memory','travel','learn','strength','quiet','modern','modern']:
    ['farm','work','memory','travel','strength','quiet'].concat(year>=-2500?['learn']:[]);
  return wishChoice(pick(choices,rng),rng);
}

/* ---------- where and when: every card names a present-day country and that country's own period, like 「中国 · 唐代」 ---------- */
// code: [name, timeline key, (later name, from year)]
const NATIONS={
  CN:['中国','CN'],JP:['日本','JP'],KR:['朝鲜','KR','韩国',1948],KP:['朝鲜','KR'],VN:['越南','VN'],MM:['缅甸','MM'],KH:['柬埔寨','KH'],LA:['老挝','LA'],TH:['泰国','TH'],
  PH:['菲律宾','PH'],ID:['印度尼西亚','ID'],MY:['马来西亚','MY'],UG:['乌干达','UG'],TZ:['坦桑尼亚','TZ'],RW:['卢旺达','RW'],BI:['布隆迪','BI'],KE:['肯尼亚','KE'],ET:['埃塞俄比亚','ET'],
  TR:['土耳其','TR'],EG:['埃及','EG'],SD:['苏丹','SD'],MA:['摩洛哥','MA'],DZ:['阿尔及利亚','DZ'],TN:['突尼斯','TN'],LY:['利比亚','LY'],
  IN:['印度','IN'],INS:['印度','INS'],IND:['印度','IND'],PK:['巴基斯坦','PK'],BD:['孟加拉国','BD'],NP:['尼泊尔','NP'],LK:['斯里兰卡','LK'],
  AU:['澳大利亚','AU'],NZ:['新西兰','NZ'],POLY:['波利尼西亚','POLY'],GB:['英国','GB'],IE:['爱尔兰','IE'],RU:['俄罗斯','RU'],UA:['乌克兰','UA'],BY:['白俄罗斯','BY'],
  DE:['德国','DE'],PL:['波兰','PL'],CZ:['捷克','CZ'],AT:['奥地利','AT'],HU:['匈牙利','HU'],RO:['罗马尼亚','RO'],RS:['塞尔维亚','RS'],SK:['斯洛伐克','SK'],NL:['荷兰','NL'],CH:['瑞士','CH'],
  ES:['西班牙','ES'],PT:['葡萄牙','PT'],GR:['希腊','GR'],BG:['保加利亚','BG'],AL:['阿尔巴尼亚','AL'],IT:['意大利','IT'],FR:['法国','FR'],
  MX:['墨西哥','MX'],GT:['危地马拉','CAM'],HN:['洪都拉斯','CAM'],SV:['萨尔瓦多','CAM'],NI:['尼加拉瓜','CAM'],CU:['古巴','CU'],HT:['海地','HT'],DO:['多米尼加','DO'],JM:['牙买加','JM'],
  US:['美国','US'],USN:['美国','NAM'],CA:['加拿大','CA'],BR:['巴西','BR'],PE:['秘鲁','PE'],BO:['玻利维亚','BO'],EC:['厄瓜多尔','EC'],CO:['哥伦比亚','CO'],CL:['智利','CL'],
  IQ:['伊拉克','IQ'],SY:['叙利亚','SY'],LB:['黎巴嫩','LB'],JO:['约旦','JO'],PS:['巴勒斯坦','PS'],IL:['以色列','IL'],SA:['沙特阿拉伯','SA'],YE:['也门','YE'],OM:['阿曼','OM'],
  IR:['伊朗','IR'],AF:['阿富汗','AF'],NG:['尼日利亚','NG'],GH:['加纳','GH'],CI:['科特迪瓦','CI'],BJ:['贝宁','BJ'],ML:['马里','ML'],NE:['尼日尔','NE'],BF:['布基纳法索','BF'],SN:['塞内加尔','SN'],
};
// each place: [code, weight, from year, to year, name culture]; the culture of the person's name settles it where it can
const PLACE_NATIONS={
  关中:[['CN',1]],四川盆地:[['CN',1]],江淮:[['CN',1]],珠江流域:[['CN',1]],长江流域:[['CN',1]],黄河流域:[['CN',1]],
  日本列岛:[['JP',1]],朝鲜半岛:[['KR',3],['KP',1,1948]],
  中南半岛:[['VN',1,,,'vietnam'],['MM',4],['KH',2],['LA',1]],湄公河流域:[['TH',1,,,'thai'],['KH',3],['LA',2]],
  菲律宾群岛:[['PH',1]],马来群岛:[['ID',8],['MY',2]],
  东非大湖区:[['UG',3],['TZ',3],['KE',2],['RW',1],['BI',1]],东非沿岸:[['TZ',2],['KE',1]],东非高原:[['ET',5],['KE',2]],
  安纳托利亚:[['TR',1]],尼罗河流域:[['EG',6],['SD',2]],马格里布:[['MA',3],['DZ',3],['TN',1],['LY',1]],
  南印度沿岸:[['INS',9],['LK',1]],德干高原南缘:[['INS',1]],德干高原:[['IND',1]],印度河流域:[['PK',8],['IN',2]],恒河平原:[['IN',7],['BD',2],['NP',1]],
  南太平洋沿岸:[['AU',2],['NZ',1]],波利尼西亚群岛:[['POLY',1]],澳洲东岸:[['AU',1]],
  不列颠群岛:[['GB',8],['IE',2]],东欧平原:[['RU',6],['UA',3],['BY',1]],中欧平原:[['DE',5],['PL',4],['CZ',1]],伊比利亚半岛:[['ES',4],['PT',1]],
  地中海北岸:[['GR',1]],多瑙河流域:[['AT',3],['HU',3],['RO',2],['RS',1],['SK',1]],巴尔干半岛:[['GR',3],['BG',3],['AL',1]],
  意大利半岛:[['IT',1]],法兰西:[['FR',1]],莱茵河流域:[['DE',5],['NL',2],['CH',1]],
  中美洲:[['MX',4],['GT',3],['HN',1],['SV',1],['NI',1]],加勒比海沿岸:[['CU',3],['HT',2],['DO',2],['JM',1]],
  北美东岸:[['US',9],['CA',1]],北美内陆:[['US',8],['CA',2]],北美西岸:[['US',8],['CA',2]],北美大陆:[['USN',1]],
  南美大西洋沿岸:[['BR',1]],墨西哥高原:[['MX',1]],安第斯山地:[['PE',4],['BO',2],['EC',2],['CO',2],['CL',1]],
  两河流域:[['IQ',7],['SY',2]],伊朗高原:[['IR',8],['AF',1]],阿拉伯半岛:[['SA',6],['YE',3],['OM',1]],黎凡特:[['SY',3],['LB',1],['JO',1],['PS',2],['IL',2,1948]],
  几内亚湾沿岸:[['NG',5],['GH',3],['CI',1],['BJ',1]],尼日尔河流域:[['ML',3],['NG',3],['NE',2]],西非草原:[['ML',3],['BF',2],['SN',2],['NE',1]],
};
const NATION_TL={
  CN:[[-3300,'新石器时代'],[-2070,'夏代'],[-1600,'商代'],[-1046,'西周'],[-770,'东周'],[-221,'秦代'],[-206,'西汉'],[9,'新朝'],[25,'东汉'],[220,'三国时期'],[280,'西晋'],[317,'东晋十六国'],[420,'南北朝'],[589,'隋代'],[618,'唐代'],[907,'五代十国'],[960,'宋代'],[1279,'元代'],[1368,'明代'],[1644,'清代'],[1912,'民国时期'],[1949,'现代']],
  JP:[[-14000,'绳文时代'],[-300,'弥生时代'],[250,'古坟时代'],[592,'飞鸟时代'],[710,'奈良时代'],[794,'平安时代'],[1185,'镰仓时代'],[1336,'室町时代'],[1573,'安土桃山时代'],[1603,'江户时代'],[1868,'明治时代'],[1912,'大正时代'],[1926,'昭和时代'],[1989,'平成时代'],[2019,'令和时代']],
  KR:[[-1000,'古朝鲜时期'],[-57,'三国时代'],[668,'统一新罗时期'],[918,'高丽'],[1392,'朝鲜王朝'],[1897,'大韩帝国'],[1910,'日本殖民时期'],[1945,'现代']],
  VN:[[-3300,'新石器时代'],[-2000,'文郎国时期'],[-111,'北属时期'],[939,'吴朝与前黎朝'],[1009,'李朝'],[1225,'陈朝'],[1428,'后黎朝'],[1802,'阮朝'],[1887,'法属时期'],[1945,'现代']],
  MM:[[-3300,'新石器时代'],[-1000,'青铜时代'],[-200,'骠国时期'],[849,'蒲甘王朝'],[1287,'诸王国时期'],[1510,'东吁王朝'],[1752,'贡榜王朝'],[1885,'英属时期'],[1948,'现代']],
  KH:[[-3300,'新石器时代'],[-1000,'青铜时代'],[100,'扶南时期'],[550,'真腊时期'],[802,'吴哥王朝'],[1431,'后吴哥时期'],[1863,'法属时期'],[1953,'现代']],
  LA:[[-3300,'新石器时代'],[-1000,'青铜时代'],[1353,'澜沧王国'],[1707,'诸王国时期'],[1893,'法属时期'],[1953,'现代']],
  TH:[[-3300,'新石器时代'],[-1500,'班清文化时期'],[650,'堕罗钵底时期'],[1238,'素可泰王朝'],[1351,'阿瑜陀耶王朝'],[1767,'吞武里王朝'],[1782,'曼谷王朝'],[1932,'现代']],
  PH:[[1565,'西班牙殖民时期'],[1898,'美国殖民时期'],[1946,'现代']],
  ID:[[-3300,'新石器时代'],[-500,'东山文化时期'],[650,'室利佛逝时期'],[1293,'满者伯夷时期'],[1500,'苏丹国时期'],[1800,'荷属时期'],[1945,'现代']],
  MY:[[-3300,'新石器时代'],[-500,'东山文化时期'],[650,'室利佛逝时期'],[1400,'马六甲苏丹国'],[1511,'葡荷殖民时期'],[1824,'英属时期'],[1957,'现代']],
  UG:[[-3300,'新石器时代'],[-500,'铁器时代'],[1300,'诸王国时期'],[1894,'英国保护国时期'],[1962,'现代']],
  TZ:[[-3300,'新石器时代'],[-500,'铁器时代'],[900,'斯瓦希里城邦时期'],[1500,'葡萄牙与阿曼时期'],[1885,'德属时期'],[1919,'英国托管时期'],[1961,'现代']],
  RW:[[-3300,'新石器时代'],[-500,'铁器时代'],[1500,'卢旺达王国'],[1897,'殖民时期'],[1962,'现代']],BI:[[-3300,'新石器时代'],[-500,'铁器时代'],[1680,'布隆迪王国'],[1897,'殖民时期'],[1962,'现代']],
  KE:[[-3300,'新石器时代'],[-500,'铁器时代'],[900,'斯瓦希里城邦时期'],[1500,'葡萄牙与阿曼时期'],[1895,'英属时期'],[1963,'现代']],
  ET:[[-3300,'新石器时代'],[-980,'达蒙特王国'],[100,'阿克苏姆王国'],[960,'扎格维王朝'],[1270,'所罗门王朝'],[1769,'王子时代'],[1855,'埃塞俄比亚帝国'],[1974,'现代']],
  TR:[[-3300,'青铜时代'],[-1650,'赫梯时期'],[-1180,'诸国时期'],[-550,'波斯统治时期'],[-334,'希腊化时期'],[-133,'罗马时期'],[395,'拜占庭时期'],[1071,'塞尔柱时期'],[1299,'奥斯曼帝国'],[1923,'现代']],
  EG:[[-3300,'前王朝时期'],[-3100,'早王朝'],[-2686,'古王国'],[-2125,'第一中间期'],[-2055,'中王国'],[-1773,'第二中间期'],[-1550,'新王国'],[-1069,'第三中间期'],[-664,'后期王朝'],[-332,'希腊化时期'],[-305,'托勒密王朝'],[-30,'罗马统治时期'],[395,'拜占庭时期'],[642,'早期伊斯兰时期'],[969,'法蒂玛王朝'],[1171,'阿尤布王朝'],[1250,'马穆鲁克王朝'],[1517,'奥斯曼统治时期'],[1867,'赫迪夫时期'],[1922,'埃及王国'],[1953,'现代']],
  SD:[[-3300,'新石器时代'],[-2500,'库施王国'],[350,'努比亚诸王国'],[1504,'芬吉苏丹国'],[1821,'奥斯曼-埃及统治时期'],[1899,'英埃共管时期'],[1956,'现代']],
  MA:[[-800,'迦太基与毛里塔尼亚时期'],[40,'罗马时期'],[700,'早期伊斯兰时期'],[1040,'穆拉比特王朝'],[1147,'穆瓦希德王朝'],[1244,'马林王朝'],[1549,'萨阿德王朝'],[1631,'阿拉维王朝'],[1912,'法国保护国时期'],[1956,'现代']],
  DZ:[[-800,'努米底亚时期'],[-46,'罗马时期'],[700,'早期伊斯兰时期'],[1050,'柏柏尔诸王朝'],[1516,'奥斯曼统治时期'],[1830,'法属时期'],[1962,'现代']],
  TN:[[-814,'迦太基时期'],[-146,'罗马时期'],[700,'早期伊斯兰时期'],[909,'法蒂玛与齐里时期'],[1229,'哈夫斯王朝'],[1574,'奥斯曼统治时期'],[1881,'法国保护国时期'],[1956,'现代']],
  LY:[[-630,'昔兰尼时期'],[-74,'罗马时期'],[700,'早期伊斯兰时期'],[1551,'奥斯曼统治时期'],[1911,'意属时期'],[1951,'现代']],
  IN:[[-3300,'新石器时代'],[-2600,'印度河文明'],[-1500,'吠陀时期'],[-600,'列国时期'],[-322,'孔雀王朝'],[-185,'诸王国时期'],[320,'笈多王朝'],[550,'诸王国时期'],[1206,'德里苏丹国'],[1526,'莫卧儿帝国'],[1858,'英属时期'],[1947,'现代']],
  INS:[[-300,'桑伽姆时期'],[600,'帕拉瓦与朱罗时期'],[1336,'维查耶那加尔帝国'],[1650,'诸邦时期'],[1800,'英属时期'],[1947,'现代']],
  IND:[[-3300,'新石器时代'],[-1000,'铁器时代'],[-230,'萨塔瓦哈纳王朝'],[250,'诸王国时期'],[1347,'巴赫曼尼苏丹国'],[1527,'德干苏丹国时期'],[1674,'马拉塔帝国'],[1818,'英属时期'],[1947,'现代']],
  PK:[[-2600,'印度河文明'],[-1900,'印度河文明晚期'],[-1500,'吠陀时期'],[-518,'波斯统治时期'],[-326,'希腊化时期'],[-322,'孔雀王朝'],[-180,'印度-希腊时期'],[30,'贵霜帝国'],[375,'诸王国时期'],[712,'早期伊斯兰时期'],[1206,'德里苏丹国'],[1526,'莫卧儿帝国'],[1799,'锡克帝国'],[1849,'英属时期'],[1947,'现代']],
  BD:[[-300,'孔雀王朝'],[750,'波罗王朝'],[1204,'孟加拉苏丹国'],[1576,'莫卧儿帝国'],[1757,'英属时期'],[1947,'东巴基斯坦时期'],[1971,'现代']],
  NP:[[400,'李查维王朝'],[1200,'马拉王朝'],[1768,'沙阿王朝'],[2008,'现代']],
  LK:[[-377,'阿努拉德普勒王国'],[1017,'波隆纳鲁沃王国'],[1232,'诸王国时期'],[1505,'葡荷殖民时期'],[1796,'英属时期'],[1948,'现代']],
  AU:[[-60000,'原住民时期'],[1788,'英国殖民时期'],[1901,'现代']],NZ:[[1250,'毛利时期'],[1840,'英国殖民时期'],[1907,'现代']],POLY:[[900,'酋邦时期'],[1840,'殖民时期'],[1960,'现代']],
  GB:[[-800,'铁器时代'],[43,'罗马统治时期'],[410,'盎格鲁-撒克逊时期'],[1066,'诺曼与金雀花王朝'],[1485,'都铎王朝'],[1603,'斯图亚特王朝'],[1714,'乔治时代'],[1837,'维多利亚时代'],[1901,'爱德华时代'],[1914,'现代']],
  IE:[[400,'早期基督教时期'],[795,'维京时期'],[1169,'诺曼时期'],[1541,'爱尔兰王国'],[1801,'联合王国时期'],[1922,'现代']],
  RU:[[500,'东斯拉夫部落时期'],[862,'基辅罗斯'],[1240,'蒙古统治时期'],[1480,'莫斯科大公国'],[1547,'沙皇俄国'],[1721,'俄罗斯帝国'],[1917,'苏联时期'],[1991,'现代']],
  UA:[[500,'东斯拉夫部落时期'],[882,'基辅罗斯'],[1240,'蒙古统治时期'],[1362,'立陶宛与波兰统治时期'],[1648,'哥萨克国'],[1764,'俄罗斯帝国时期'],[1922,'苏联时期'],[1991,'现代']],
  BY:[[500,'东斯拉夫部落时期'],[882,'基辅罗斯'],[1240,'立陶宛大公国'],[1569,'波兰-立陶宛联邦'],[1795,'俄罗斯帝国时期'],[1922,'苏联时期'],[1991,'现代']],
  DE:[[500,'法兰克王国'],[962,'神圣罗马帝国'],[1806,'德意志诸邦'],[1871,'德意志帝国'],[1918,'魏玛共和国'],[1933,'纳粹时期'],[1945,'现代']],
  PL:[[500,'西斯拉夫部落时期'],[966,'皮雅斯特王朝'],[1386,'雅盖隆王朝'],[1569,'波兰-立陶宛联邦'],[1795,'瓜分时期'],[1918,'第二共和国'],[1939,'二战占领时期'],[1945,'现代']],
  CZ:[[500,'斯拉夫部落时期'],[870,'波希米亚公国'],[1198,'波希米亚王国'],[1526,'哈布斯堡统治时期'],[1918,'捷克斯洛伐克'],[1993,'现代']],
  AT:[[500,'中世纪早期'],[976,'奥地利边疆区'],[1282,'哈布斯堡时期'],[1804,'奥地利帝国'],[1867,'奥匈帝国'],[1918,'现代']],
  HU:[[500,'阿瓦尔汗国'],[895,'马扎尔部落时期'],[1000,'匈牙利王国'],[1526,'奥斯曼与哈布斯堡时期'],[1867,'奥匈帝国'],[1918,'现代']],
  RO:[[500,'中世纪早期'],[1330,'瓦拉几亚与摩尔达维亚'],[1859,'联合公国'],[1881,'罗马尼亚王国'],[1947,'现代']],
  RS:[[500,'斯拉夫部落时期'],[1166,'塞尔维亚王国'],[1459,'奥斯曼统治时期'],[1815,'塞尔维亚公国'],[1918,'南斯拉夫时期'],[2006,'现代']],
  SK:[[500,'中世纪早期'],[1000,'匈牙利王国时期'],[1918,'捷克斯洛伐克'],[1993,'现代']],
  NL:[[500,'法兰克王国'],[962,'神圣罗马帝国时期'],[1581,'荷兰共和国'],[1795,'法国统治时期'],[1815,'荷兰王国'],[1945,'现代']],
  CH:[[500,'法兰克王国'],[1291,'旧瑞士邦联'],[1798,'海尔维第共和国'],[1848,'现代']],
  ES:[[-218,'罗马统治时期'],[418,'西哥特王国'],[711,'安达卢斯时期'],[1479,'西班牙王国'],[1700,'波旁王朝'],[1931,'第二共和国'],[1939,'佛朗哥时期'],[1975,'现代']],
  PT:[[-218,'罗马统治时期'],[418,'西哥特王国'],[711,'安达卢斯时期'],[1139,'葡萄牙王国'],[1910,'第一共和国'],[1933,'新国家时期'],[1974,'现代']],
  GR:[[-3200,'爱琴海青铜时代'],[-1600,'迈锡尼时期'],[-1100,'黑暗时代'],[-800,'古风时期'],[-480,'古典时期'],[-323,'希腊化时期'],[-146,'罗马统治时期'],[395,'拜占庭时期'],[1453,'奥斯曼统治时期'],[1830,'希腊王国'],[1974,'现代']],
  BG:[[-3200,'青铜时代'],[-1000,'色雷斯时期'],[46,'罗马统治时期'],[395,'拜占庭时期'],[681,'第一保加利亚帝国'],[1185,'第二保加利亚帝国'],[1396,'奥斯曼统治时期'],[1878,'保加利亚公国'],[1946,'现代']],
  AL:[[-3200,'青铜时代'],[-1000,'伊利里亚时期'],[-168,'罗马统治时期'],[395,'拜占庭时期'],[1479,'奥斯曼统治时期'],[1912,'现代']],
  IT:[[-3200,'青铜时代'],[-900,'伊特鲁里亚时期'],[-509,'罗马共和国'],[-27,'罗马帝国'],[476,'中世纪早期'],[1000,'城邦时期'],[1350,'文艺复兴时期'],[1559,'外国统治时期'],[1861,'意大利王国'],[1922,'法西斯时期'],[1946,'现代']],
  FR:[[-600,'高卢时期'],[-50,'罗马高卢'],[481,'墨洛温王朝'],[751,'加洛林王朝'],[987,'卡佩王朝'],[1328,'瓦卢瓦王朝'],[1589,'波旁王朝'],[1789,'大革命时期'],[1804,'第一帝国'],[1815,'复辟时期'],[1848,'第二共和国与第二帝国'],[1870,'第三共和国'],[1940,'二战时期'],[1946,'现代']],
  MX:[[-3300,'古代期'],[-2000,'前古典期'],[250,'古典期'],[900,'后古典期'],[1428,'阿兹特克帝国'],[1521,'新西班牙时期'],[1821,'独立初期'],[1876,'波菲里奥时期'],[1910,'墨西哥革命时期'],[1920,'现代']],
  CAM:[[-3300,'古代期'],[-2000,'前古典期'],[250,'玛雅古典期'],[900,'玛雅后古典期'],[1524,'西班牙殖民时期'],[1821,'独立时期'],[1950,'现代']],
  CU:[[1511,'西班牙殖民时期'],[1902,'共和国时期'],[1959,'现代']],HT:[[1492,'殖民时期'],[1804,'独立时期'],[1950,'现代']],DO:[[1492,'西班牙殖民时期'],[1844,'独立时期'],[1950,'现代']],JM:[[1494,'西班牙殖民时期'],[1655,'英国殖民时期'],[1962,'现代']],
  US:[[1607,'殖民地时期'],[1776,'建国初期'],[1861,'内战与重建时期'],[1877,'镀金时代'],[1917,'现代']],
  NAM:[[-8000,'古代期'],[-1000,'林地期'],[800,'密西西比时期']],
  CA:[[1608,'新法兰西时期'],[1763,'英属北美时期'],[1867,'加拿大自治领'],[1931,'现代']],
  BR:[[1500,'葡萄牙殖民时期'],[1822,'巴西帝国'],[1889,'旧共和国'],[1930,'瓦加斯时期'],[1946,'现代']],
  PE:[[-3300,'前陶器时期'],[-3000,'卡拉尔时期'],[-900,'查文时期'],[-200,'纳斯卡与莫切时期'],[600,'瓦里帝国'],[1000,'奇穆时期'],[1438,'印加帝国'],[1532,'西班牙殖民时期'],[1821,'共和国时期'],[1950,'现代']],
  BO:[[-3300,'古代期'],[-1500,'早期村落时期'],[500,'蒂瓦纳库时期'],[1000,'艾马拉诸国时期'],[1450,'印加帝国'],[1538,'西班牙殖民时期'],[1825,'共和国时期'],[1950,'现代']],
  EC:[[-3500,'瓦尔迪维亚时期'],[1460,'印加帝国'],[1534,'西班牙殖民时期'],[1830,'共和国时期'],[1950,'现代']],
  CO:[[-3300,'古代期'],[600,'穆伊斯卡时期'],[1538,'西班牙殖民时期'],[1819,'共和国时期'],[1950,'现代']],CL:[[-3300,'古代期'],[1000,'马普切时期'],[1541,'西班牙殖民时期'],[1818,'共和国时期'],[1950,'现代']],
  IQ:[[-3300,'乌鲁克时期'],[-2900,'苏美尔早王朝'],[-2334,'阿卡德帝国'],[-2112,'乌尔第三王朝'],[-1894,'古巴比伦'],[-1595,'加喜特巴比伦'],[-911,'新亚述帝国'],[-626,'新巴比伦'],[-539,'波斯统治时期'],[-331,'希腊化时期'],[-141,'安息与萨珊统治时期'],[637,'早期伊斯兰时期'],[750,'阿拔斯王朝'],[1258,'蒙古统治时期'],[1534,'奥斯曼统治时期'],[1921,'伊拉克王国'],[1958,'现代']],
  SY:[[-3300,'青铜时代'],[-2500,'埃布拉时期'],[-1200,'阿拉姆诸国时期'],[-539,'波斯统治时期'],[-312,'塞琉古王国'],[-64,'罗马统治时期'],[395,'拜占庭时期'],[634,'早期伊斯兰时期'],[661,'倭马亚王朝'],[750,'阿拔斯时期'],[1098,'十字军与阿尤布时期'],[1260,'马穆鲁克时期'],[1516,'奥斯曼统治时期'],[1920,'法国托管时期'],[1946,'现代']],
  LB:[[-3300,'青铜时代'],[-3000,'腓尼基时期'],[-539,'波斯统治时期'],[-64,'罗马统治时期'],[395,'拜占庭时期'],[636,'早期伊斯兰时期'],[1516,'奥斯曼统治时期'],[1920,'法国托管时期'],[1943,'现代']],
  JO:[[-312,'纳巴泰时期'],[106,'罗马统治时期'],[395,'拜占庭时期'],[636,'早期伊斯兰时期'],[1516,'奥斯曼统治时期'],[1921,'外约旦时期'],[1946,'现代']],
  PS:[[-312,'希腊化时期'],[-63,'罗马统治时期'],[395,'拜占庭时期'],[636,'早期伊斯兰时期'],[1099,'十字军时期'],[1260,'马穆鲁克时期'],[1516,'奥斯曼统治时期'],[1920,'英国托管时期'],[1948,'现代']],IL:[[1948,'现代']],
  SA:[[632,'正统哈里发时期'],[661,'倭马亚与阿拔斯时期'],[1258,'诸埃米尔国时期'],[1517,'奥斯曼统治时期'],[1744,'沙特诸国时期'],[1932,'现代']],
  YE:[[632,'早期伊斯兰时期'],[897,'栽德伊玛目时期'],[1538,'奥斯曼统治时期'],[1918,'也门王国'],[1962,'现代']],
  OM:[[632,'早期伊斯兰时期'],[1507,'葡萄牙统治时期'],[1650,'亚鲁巴王朝'],[1744,'赛义德王朝'],[1970,'现代']],
  IR:[[-1000,'米底时期'],[-550,'阿契美尼德帝国'],[-330,'希腊化时期'],[-247,'安息帝国'],[224,'萨珊帝国'],[651,'早期伊斯兰时期'],[1037,'塞尔柱帝国'],[1256,'伊儿汗国'],[1501,'萨非王朝'],[1736,'阿夫沙尔与赞德时期'],[1789,'恺加王朝'],[1925,'巴列维王朝'],[1979,'现代']],
  AF:[[-550,'波斯统治时期'],[-330,'希腊化时期'],[30,'贵霜帝国'],[650,'诸王国时期'],[977,'伽色尼王朝'],[1219,'蒙古统治时期'],[1747,'杜兰尼帝国'],[1919,'现代']],
  NG:[[-3300,'新石器时代'],[-1000,'诺克文化时期'],[700,'诸王国时期'],[1450,'贝宁与奥约王国'],[1804,'索科托哈里发国'],[1900,'英国殖民时期'],[1960,'现代']],
  GH:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1200,'阿肯诸国时期'],[1701,'阿散蒂帝国'],[1874,'英国殖民时期'],[1957,'现代']],
  CI:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1700,'孔王国'],[1893,'法国殖民时期'],[1960,'现代']],BJ:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1600,'达荷美王国'],[1894,'法国殖民时期'],[1960,'现代']],
  ML:[[-3300,'新石器时代'],[-1000,'铁器时代'],[-250,'杰内-杰诺时期'],[700,'加纳帝国'],[1235,'马里帝国'],[1464,'桑海帝国'],[1591,'诸王国时期'],[1892,'法国殖民时期'],[1960,'现代']],
  NE:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1000,'卡奈姆与豪萨诸国'],[1500,'桑海与豪萨诸国'],[1900,'法国殖民时期'],[1960,'现代']],
  BF:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1100,'莫西王国'],[1896,'法国殖民时期'],[1960,'现代']],SN:[[-3300,'新石器时代'],[-1000,'铁器时代'],[1350,'若洛夫帝国'],[1549,'沃洛夫诸王国'],[1850,'法国殖民时期'],[1960,'现代']],
};
// famous people from these places share a timeline (their own country name is kept)
const NATION_ALIAS={TW:'CN',HK:'CN',MO:'CN',KP:'KR'};
Object.assign(NATION_TL,{
  SE:[[793,'维京时代'],[1050,'瑞典王国早期'],[1397,'卡尔马联合'],[1523,'瓦萨王朝'],[1611,'瑞典帝国时期'],[1721,'自由时代'],[1772,'古斯塔夫时代'],[1809,'近代'],[1945,'现代']],
  NO:[[793,'维京时代'],[1050,'挪威王国'],[1397,'卡尔马联合'],[1536,'丹麦-挪威时期'],[1814,'瑞典-挪威联合'],[1905,'现代']],
  DK:[[793,'维京时代'],[1050,'丹麦王国'],[1397,'卡尔马联合'],[1536,'丹麦-挪威时期'],[1849,'君主立宪时期'],[1945,'现代']],
  FI:[[1150,'瑞典统治时期'],[1809,'芬兰大公国'],[1917,'现代']],
  BE:[[-50,'罗马高卢'],[481,'法兰克王国'],[1384,'勃艮第尼德兰'],[1482,'哈布斯堡尼德兰'],[1795,'法国统治时期'],[1815,'荷兰联合王国'],[1830,'比利时王国'],[1945,'现代']],
  AR:[[1536,'西班牙殖民时期'],[1816,'独立初期'],[1880,'寡头共和国'],[1946,'庇隆时期'],[1955,'现代']],
  UY:[[1726,'西班牙殖民时期'],[1828,'共和国时期'],[1950,'现代']],PY:[[1537,'西班牙殖民时期'],[1811,'共和国时期'],[1950,'现代']],VE:[[1522,'西班牙殖民时期'],[1811,'独立时期'],[1950,'现代']],
  ZA:[[1652,'荷兰开普殖民地'],[1806,'英国殖民时期'],[1910,'南非联邦'],[1948,'种族隔离时期'],[1994,'现代']],
  GE:[[-550,'科尔基斯与伊比利亚'],[337,'基督教王国时期'],[1008,'格鲁吉亚王国'],[1490,'诸王国时期'],[1801,'俄罗斯帝国时期'],[1921,'苏联时期'],[1991,'现代']],
  AM:[[-860,'乌拉尔图'],[-331,'亚美尼亚王国'],[428,'诸国统治时期'],[1828,'俄罗斯帝国时期'],[1920,'苏联时期'],[1991,'现代']],
  AZ:[[651,'早期伊斯兰时期'],[1501,'萨非王朝'],[1828,'俄罗斯帝国时期'],[1920,'苏联时期'],[1991,'现代']],
  UZ:[[-550,'粟特与花剌子模时期'],[651,'早期伊斯兰时期'],[1220,'蒙古统治时期'],[1370,'帖木儿帝国'],[1500,'诸汗国时期'],[1865,'俄罗斯帝国时期'],[1924,'苏联时期'],[1991,'现代']],
  TM:[[-247,'安息帝国'],[651,'早期伊斯兰时期'],[1037,'塞尔柱帝国'],[1220,'蒙古统治时期'],[1881,'俄罗斯帝国时期'],[1924,'苏联时期'],[1991,'现代']],
  KZ:[[552,'突厥汗国时期'],[1220,'蒙古统治时期'],[1465,'哈萨克汗国'],[1847,'俄罗斯帝国时期'],[1920,'苏联时期'],[1991,'现代']],KG:[[552,'突厥汗国时期'],[1220,'蒙古统治时期'],[1876,'俄罗斯帝国时期'],[1924,'苏联时期'],[1991,'现代']],
  MN:[[-209,'匈奴时期'],[552,'突厥汗国时期'],[1206,'蒙古帝国'],[1368,'北元时期'],[1691,'清朝统治时期'],[1911,'博格多汗国'],[1924,'现代']],
  HR:[[925,'克罗地亚王国'],[1102,'匈牙利联合时期'],[1527,'哈布斯堡时期'],[1918,'南斯拉夫时期'],[1991,'现代']],
  SI:[[1335,'哈布斯堡时期'],[1918,'南斯拉夫时期'],[1991,'现代']],MK:[[-808,'马其顿王国'],[-146,'罗马统治时期'],[395,'拜占庭时期'],[1395,'奥斯曼统治时期'],[1912,'南斯拉夫时期'],[1991,'现代']],
  LT:[[1236,'立陶宛大公国'],[1569,'波兰-立陶宛联邦'],[1795,'俄罗斯帝国时期'],[1918,'第一共和国'],[1940,'苏联时期'],[1990,'现代']],
  LV:[[1201,'利沃尼亚时期'],[1561,'波兰与瑞典统治时期'],[1721,'俄罗斯帝国时期'],[1918,'第一共和国'],[1940,'苏联时期'],[1991,'现代']],
  EE:[[1219,'丹麦与利沃尼亚时期'],[1561,'瑞典统治时期'],[1721,'俄罗斯帝国时期'],[1918,'第一共和国'],[1940,'苏联时期'],[1991,'现代']],
  CY:[[-1200,'希腊化城邦时期'],[-58,'罗马统治时期'],[395,'拜占庭时期'],[1192,'吕西尼昂王国'],[1571,'奥斯曼统治时期'],[1878,'英国统治时期'],[1960,'现代']],
  SG:[[1819,'英国殖民时期'],[1965,'现代']],
});
const PREHISTORY=year=>year<-10000?'旧石器时代':'新石器时代';
const nationCache=new Map();
// which present-day country an ordinary person comes from: fixed for the person, settled by place, year and name culture
function nationOf(identity){
  const key=identity.id;if(nationCache.has(key))return nationCache.get(key);
  let code=null;
  if(identity.historical)code=identity.historical.country||null;
  else{
    const list=(PLACE_NATIONS[identity.place]??[]).filter(([,,from,to])=>(from===undefined||identity.birth>=from)&&(to===undefined||identity.birth<to));
    const byName=list.find(entry=>entry[4]&&entry[4]===identity.profile);
    if(byName)code=byName[0];
    else{const pool=list.filter(entry=>!entry[4]),total=pool.reduce((s,e)=>s+e[1],0);let x=randomFor(identity.id,0x7a11e5)()*total;for(const e of pool){if((x-=e[1])<0){code=e[0];break;}}code??=pool[0]?.[0]??null;}
  }
  nationCache.set(key,code);return code;
}
// the label pair shown on a card: [country, period]
function originOf(identity){
  if(identity.historical?.qid==='Q9312')return ['哥尼斯堡','普鲁士王国'];
  const code=nationOf(identity),year=identity.birth;
  if(!code)return [identity.place,year<-3000?PREHISTORY(year):'史前时期'];
  const nation=NATIONS[code],[name,tl,later,from]=nation??[identity.place,NATION_ALIAS[code]??code],rows=NATION_TL[tl];
  if(!rows)return [name,''];
  const entry=lastWhere(rows,([start])=>year>=start);
  return [later&&year>=from?later:name,entry?entry[1]:year<-3000?PREHISTORY(year):'史前时期'];
}

const LOCAL_TIMELINES={
  china:[[-1600,'商代'],[-1046,'西周'],[-770,'东周'],[-221,'秦代'],[-206,'西汉'],[9,'新朝'],[25,'东汉'],[220,'三国时期'],[280,'西晋'],[317,'东晋与十六国'],[420,'南北朝'],[589,'隋代'],[618,'唐代'],[907,'五代十国'],[960,'宋辽金时期'],[1279,'元代'],[1368,'明代'],[1644,'清代'],[1912,'民国时期'],[1949,'现代']],
  japan:[[250,'古坟时期'],[592,'飞鸟时代'],[710,'奈良时代'],[794,'平安时代'],[1185,'镰仓时代'],[1333,'建武新政时期'],[1336,'室町时代'],[1573,'安土桃山时代'],[1603,'江户时代'],[1868,'明治时代'],[1912,'大正时代'],[1926,'昭和时代'],[1989,'平成时代'],[2019,'令和时代']],
  egypt:[[-3100,'古埃及早王朝时期'],[-2686,'古埃及古王国'],[-2125,'古埃及第一中间期'],[-2055,'古埃及中王国'],[-1773,'古埃及第二中间期'],[-1550,'古埃及新王国'],[-1069,'古埃及第三中间期'],[-664,'古埃及后期'],[-332,'希腊化埃及'],[-305,'托勒密王朝'],[-30,'罗马治下的埃及'],[395,'东罗马治下的埃及'],[642,'早期伊斯兰时期'],[969,'法蒂玛王朝'],[1171,'阿尤布王朝'],[1250,'马穆鲁克时期'],[1517,'奥斯曼治下的埃及'],[1867,'埃及赫迪夫时期'],[1914,'埃及苏丹国'],[1922,'埃及王国'],[1953,'埃及共和国时期']],
  italy:[[-753,'罗马王政时期'],[-509,'罗马共和国时期'],[-27,'罗马帝国时期'],[476,'意大利早期中世纪'],[1000,'意大利城邦兴起时期'],[1350,'意大利文艺复兴'],[1600,'意大利诸邦时期'],[1861,'意大利王国'],[1946,'意大利共和国时期']],
  greece:[[-800,'古希腊古风时期'],[-480,'古希腊古典时期'],[-323,'希腊化时期'],[-146,'罗马治下的希腊'],[395,'东罗马时期'],[1204,'希腊中世纪晚期'],[1500,'奥斯曼时代的希腊'],[1830,'近代希腊'],[1974,'希腊第三共和国']],
  mesopotamia:[[-3300,'两河城市兴起时期'],[-2900,'苏美尔早王朝'],[-2334,'阿卡德时期'],[-2112,'乌尔第三王朝'],[-2004,'两河诸王国时期'],[-1894,'古巴比伦时期'],[-1595,'两河晚青铜时代'],[-911,'新亚述时期'],[-626,'新巴比伦时期'],[-539,'阿契美尼德时期'],[-331,'希腊化两河流域'],[-141,'安息时期'],[224,'萨珊时期'],[637,'早期伊斯兰时期'],[750,'阿拔斯时期'],[1258,'蒙古伊儿汗时期'],[1335,'两河中世纪晚期'],[1638,'奥斯曼时代的两河流域'],[1921,'伊拉克王国'],[1958,'伊拉克共和国时期']],
  iran:[[-550,'阿契美尼德时期'],[-330,'伊朗希腊化时期'],[-247,'安息时期'],[224,'萨珊时期'],[651,'早期伊斯兰时期'],[1050,'塞尔柱时期'],[1220,'伊朗蒙古时期'],[1335,'伊朗诸王朝时期'],[1501,'萨法维王朝'],[1736,'伊朗后萨法维时期'],[1796,'卡扎尔王朝'],[1925,'巴列维时期'],[1979,'伊朗伊斯兰共和国时期']],
  indus:[[-2600,'印度河文明成熟期'],[-1900,'印度河文明晚期'],[-1300,null]],
  northIndia:[[-1500,'吠陀时期'],[-600,'列国时期'],[-322,'孔雀王朝时期'],[-185,'南亚古典早期'],[320,'笈多王朝时期'],[550,'北印度诸王国时期'],[1206,'德里苏丹国时期'],[1526,'莫卧儿时代'],[1858,'英属印度时期'],[1947,null]],
  southIndia:[[-300,'南印度早期诸王国'],[600,'南印度中世纪早期'],[850,'南印度中世纪诸王国'],[1350,'南印度诸邦时期'],[1800,'南印度殖民时期'],[1947,null]],
  mesoamerica:[[-2000,'中美洲前古典期'],[250,'中美洲古典期'],[900,'中美洲后古典期'],[1521,'中美洲殖民时期'],[1821,null]],
  andes:[[-900,'安第斯早期地平线'],[-200,'安第斯早期中间期'],[600,'安第斯中地平线'],[1000,'安第斯晚期中间期'],[1470,'安第斯晚期地平线'],[1532,'安第斯殖民时期'],[1825,null]],
  deccan:[[-100,'萨塔瓦哈纳时期'],[250,'德干诸王国时期'],[1300,'德干苏丹国时代'],[1700,'德干近世诸邦时期'],[1858,'南亚殖民时期'],[1947,null]],
  mainlandSEA:[[1,'中南半岛早期港市时期'],[700,'中南半岛早期诸王国'],[900,'中南半岛中世纪诸王国'],[1500,'中南半岛近世诸王国'],[1800,'中南半岛殖民时代'],[1954,null]],
  maritimeSEA:[[650,'东南亚海上王国时期'],[1400,'东南亚港口贸易兴盛期'],[1700,'马来群岛殖民时代'],[1950,null]],
  iberia:[[-200,'罗马时代的伊比利亚'],[500,'伊比利亚中世纪早期'],[711,'伊比利亚中世纪诸王国'],[1500,'伊比利亚大航海时代'],[1700,'伊比利亚近世王国'],[1800,null]],
  rhine:[[800,'莱茵地区中世纪早期'],[1000,'神圣罗马帝国时代'],[1806,'莱茵地区近代早期'],[1871,null]],
  maghreb:[[-800,'马格里布古典早期'],[-146,'罗马时代的马格里布'],[700,'马格里布早期伊斯兰时期'],[1050,'马格里布中世纪诸王朝'],[1500,'马格里布近世诸邦'],[1800,'马格里布殖民时代'],[1962,null]],
  westAfrica:[[700,'西非萨赫勒诸王国时期'],[1500,'西非近世诸国'],[1800,null]],
  swahili:[[900,'斯瓦希里沿海城镇兴起时期'],[1200,'斯瓦希里城邦时期'],[1500,null]],
  britain:[[43,'罗马不列颠时期'],[410,'不列颠早期中世纪'],[1066,'不列颠中世纪'],[1485,'都铎时代'],[1603,'斯图亚特时代'],[1714,'乔治时代'],[1837,'维多利亚时代'],[1901,'爱德华时代'],[1910,null]],
  france:[[843,'西法兰克时期'],[987,'卡佩王朝时期'],[1328,'瓦卢瓦时代'],[1589,'波旁王朝时期'],[1789,'法国革命时期'],[1799,'法国执政府时期'],[1804,'法兰西第一帝国'],[1815,'波旁复辟时期'],[1830,'七月王朝'],[1848,'法兰西第二共和国'],[1852,'法兰西第二帝国'],[1870,'法兰西第三共和国'],[1940,'法国战时时期'],[1946,'法兰西第四共和国'],[1958,'法兰西第五共和国']],
  korea:[[-57,'朝鲜半岛三国时代'],[668,'朝鲜半岛南北国时代'],[918,'高丽时代'],[1392,'朝鲜王朝'],[1897,'大韩帝国时期'],[1910,'日本殖民统治时期'],[1945,null]],
};
const TIMELINE_BY_COUNTRY={CN:'china',JP:'japan',EG:'egypt',IT:'italy',GR:'greece',IQ:'mesopotamia',IR:'iran',GB:'britain',FR:'france',KR:'korea',KP:'korea'};
const TIMELINE_BY_PLACE={
  '日本列岛':'japan','尼罗河流域':'egypt','意大利半岛':'italy','两河流域':'mesopotamia','伊朗高原':'iran',
  '恒河平原':'northIndia','印度河流域':'indus','南印度沿岸':'southIndia','德干高原南缘':'southIndia',
  '中美洲':'mesoamerica','墨西哥高原':'mesoamerica','安第斯山地':'andes','东非沿岸':'swahili','不列颠群岛':'britain',
  '德干高原':'deccan','中南半岛':'mainlandSEA','湄公河流域':'mainlandSEA','马来群岛':'maritimeSEA',
  '伊比利亚半岛':'iberia','莱茵河流域':'rhine','马格里布':'maghreb','西非草原':'westAfrica','尼日尔河流域':'westAfrica',
};
function centuryLabel(year){
  if(year<=-9999)return '史前时期';
  return ''; // a bare century or millennium only repeats the birth year
}
function eraFor(person){const period=originOf(person)[1];return period||oldEraFor(person);}
function oldEraFor(person){
  const country=person.historical?.country;
  const timeline=country?TIMELINE_BY_COUNTRY[country]:
    person.profile.startsWith('china')?'china':TIMELINE_BY_PLACE[person.place];
  const rows=LOCAL_TIMELINES[timeline];
  const entry=lastWhere(rows,([start])=>person.birth>=(start<0?start+1:start));
  return entry?.[1]??centuryLabel(person.birth);
}

// Population: HYDE 3.3 (2023), Gapminder Population v7, and UN WPP 2024, via Our World in Data.
// https://ourworldindata.org/population-sources
// https://ourworldindata.org/grapher/number-of-births-per-year
// Before 1950, period birth mass is allocated by estimated population share; from 1950, by annual live births.
// Before 10,000 BCE the game retains its migration model. Birthplaces are represented by broad geographic groups.
const BIRTH_GEOGRAPHY_MASS=[[6684310890,0,0,0,0,0,0,0,0,0,0],[501096219,116168160,76999232,0,68158494,43400910,46027791,36647135,28664791,22308789,28609599],[365141586,4273882109,12938022304,5757914382,1377571091,4201698547,1885870051,6392340390,836539297,338762809,792606022],[362811639,1819793776,9004082816,3624607321,440019089,2603081400,910763744,2293691392,595963899,88173578,882077669],[289783114,535077072,3481829346,1989650207,361697985,1750030279,298892434,1033218261,384344389,35315524,715641818],[73389974,120507233,887886663,491709882,156725580,524870854,59258951,61037484,108888832,8261769,206278506],[99309958,110758708,830802599,1067952631,149153899,670702011,49293423,115922249,116649474,90975919,141195756],[95561627,77671190,545650749,658846536,95948445,585274610,38210966,169922897,106536654,6672453,87353954],[90090796,92324843,573186782,673673278,127122703,673173621,52214165,322615209,167041469,12225621,100860833],[338811579,273249549,1362602278,980628903,138679201,415137778,168304458,626219689,453082372,20192016,383448931],[115872267,64849144,333872062,142327420,18884984,64588480,43344257,129423438,98040206,5247615,144100534],[162957687,92084841,379007935,159501784,20094350,76625532,62060715,147401051,115453763,7070132,215905803],[57840701,29376281,117626240,28750025,5124056,20404366,19336418,43577656,33315005,2275815,76303575]];
const BIRTH_GEOGRAPHY_ACCEPT=[[0.882538,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.815746,0.886275,0.571764,0.0,0.467635,0.864465,1.0,0.0,0.786894,0.431706,0.44911],[0.091434,0.604547,1.0,0.603997,0.341569,0.689632,0.633048,1.0,0.5677,0.324118,0.307584],[0.283045,0.648058,0.95361,0.489564,0.608345,0.682614,0.846657,0.372634,0.700018,0.146017,0.592475],[0.470314,0.484507,0.736464,0.604059,0.592453,0.82742,0.72255,0.349206,0.704389,0.121666,1.0],[0.59998,0.49468,0.8226,0.581519,1.0,0.88237,0.577274,0.103913,0.64334,0.114697,0.871154],[0.642816,0.359983,0.637129,1.0,0.753508,0.843136,0.380199,0.125004,0.545674,1.0,0.472124],[0.683539,0.464943,0.605542,0.913044,0.717383,0.962815,0.542806,0.140616,0.688408,0.101311,0.537962],[0.551276,0.472788,0.544169,0.931778,0.948618,1.0,0.634532,0.171292,0.769482,0.1588,0.398531],[0.827778,0.782173,0.632718,0.827087,0.63105,0.564079,0.857467,0.171558,1.0,0.146607,0.677535],[0.979054,0.825398,0.661772,0.618045,0.442439,0.536564,0.785523,0.157657,0.841881,0.169415,0.943462],[1.0,0.945808,0.606223,0.62468,0.424592,0.513683,0.907612,0.144896,0.800038,0.184193,0.977759],[0.980316,1.0,0.649539,0.453147,0.435733,0.518114,0.781028,0.141974,0.765122,0.196504,0.890751]];

const BIRTH_GROUPS=['东非','西亚','南亚','中国','东亚其他','欧洲','北非','美洲','东南亚','大洋洲','西非'];
const BIRTH_GROUP_WEIGHTS=BIRTH_GROUPS.map((_,i)=>[BIRTH_GEOGRAPHY_MASS.reduce((sum,year)=>sum+year[i],0),i]);
function birthGroup(person){
  if(person.region==='东亚')return person.profile.startsWith('china')?3:4;
  return BIRTH_GROUPS.indexOf(person.region);
}
function acceptsBirthDate(person,group,rng=Math.random){
  return rng()<BIRTH_GEOGRAPHY_ACCEPT[person.birthPeriod][group];
}
function rollBirthGroup(rng=Math.random){
  return weighted(BIRTH_GROUP_WEIGHTS,rng);
}

const ORDINARY_POPULATION=TOTAL-HISTORICAL_FAME_ORDER.length;
const HISTORICAL_LIFETIMES=HISTORICAL_ROWS.flatMap(row=>row[7]===null?[]:[Math.max(1,row[7]-row[4])]);

// Distribution of the sum of the twelve uniform draws in the lifespan model.
const UNIFORM_12_COEFFICIENTS=[1,-12,66,-220,495,-792,924];
function uniformSumCdf(x){
  if(x<=0)return 0;
  if(x>=12)return 1;
  if(x>6)return 1-uniformSumCdf(12-x);
  let sum=0;
  for(let k=0;k<=Math.floor(x);k++)sum+=UNIFORM_12_COEFFICIENTS[k]*(x-k)**12;
  return clamp(sum/479001600,0,1);
}
function lifespanSurvival(months){
  if(months<1)return 1;
  if(months>=122*12)return 0;
  const underFive=1-Math.sqrt(Math.min(1,months/59));
  const youth=(clamp((months-59)/120,0,1));
  const young=1-(Math.sqrt(.64+.8*youth)-.8)/.4;
  const years=(months+.5)/12;
  let last=0,survival=0;
  for(const {epoch,last:end} of BIRTH_PERIODS){
    const [start,,,,,infantRate,youngRate,mean]=epoch;
    const spread=start>=1951?13:16;
    const adult=months<180?1:.491*gompertzSurvival(years,mean+1.8)+.509*gompertzSurvival(years,mean-1.8);
    survival+=(end-last)/TOTAL*(infantRate*underFive+youngRate*young+(1-infantRate-youngRate)*adult);
    last=end;
  }
  return clamp(survival,0,1);
}
function lifespanPlacement(months){
  const longer=lifespanSurvival(months);
  const asLong=lifespanSurvival(months-1);
  let above=longer*ORDINARY_POPULATION;
  let below=(1-asLong)*ORDINARY_POPULATION;
  let tied=(asLong-longer)*ORDINARY_POPULATION;
  for(const life of HISTORICAL_LIFETIMES){
    if(life>months)above++;
    else if(life<months)below++;
    else tied++;
  }
  return {above,below:TOTAL-above-tied,tied,total:TOTAL};
}

let historicalNames;
export function isPersonName(text) {
  historicalNames ??= new Set(HISTORICAL_ROWS.map(row => row[1]));
  return NAME_LATIN.has(text) || historicalNames.has(text);
}
export function translatedName(text, lang) {
  const latin = NAME_LATIN.get(text);
  return latin && (localName(text, lang) ?? latin);
}

export { historicalById, lifespanTier, ABILITIES, historicalProfileWishes, lifespanPlacement, drawPerson };
