# 看板娘动作出现频率模拟：按 src/game/mascot.js 里的 CLIP_CHOICES、BIG_CLIPS、IDLE_EXTRAS 规则，
# 模拟一局「主页每 30 秒开一个 3 张包、共 20 分钟，期间进图鉴、市场、奖杯各一次，点她几下，最后挂机 5 分钟」，跑 2000 局取平均。
# 开包结果按普通包每张 [10,7,4,2,1] 的权重，升级按 level-rules.js 的经验与升级门槛（起始 10 级）；重复卡、同作品等是估计值。
# 用法：python3 scripts/mascot-clip-frequency.py
import re,random,collections,sys
import os
src=open(os.path.join(os.path.dirname(__file__),'..','src','game','mascot.js'),encoding='utf-8').read()
BIG=set(re.search(r"BIG_CLIPS = \[(.*?)\]",src).group(1).replace("'",'').replace(' ','').split(','))
YAWNGATE='YAWN_AFTER' in src
tbl=re.search(r'const CLIP_CHOICES = \{(.*?)\n\};',src,re.S).group(1)
CHO={m[0]:{k:int(v) for k,v in re.findall(r"(\w+): (\d+)",m[1])} for m in re.findall(r"\n  (\w+): \{([^}]*)\}",tbl)}
HAVE=set(re.search(r"MASCOT_CLIPS = \[(.*?)\]",src).group(1).replace("'","").replace(' ','').split(','))
EXTRAS=['look','hum','yawn']
FACE={'chest':'point','empty':'point','marketFree':'point','trophyNear':'point','binderEmpty':'point','packUR':'surprise','packSSR':'surprise','levelUp':'surprise'}
W=[10,7,4,2,1];CH=[1,2,4,8,16]
def run(seed,active_min=20,pack_every=30,idle_min=5,lv=10):
    R=random.Random(seed);cnt=collections.Counter();t=0.0;last=None;lastBig=-1e9;lastExtra=None
    charge=0;draws=0;works=[];groups=[]
    def cost(l):return 12 if l<5 else 20 if l<20 else 30 if l<50 else 40
    def clip(id,forced=None):
        nonlocal last,lastBig
        if id in CHO:
            opts=[(k,w) for k,w in CHO[id].items() if k in HAVE]
            if id!='packUR' and t-lastBig<45:
                calm=[o for o in opts if o[0] not in BIG]
                if calm:opts=calm
            if len(opts)>1:opts=[o for o in opts if o[0]!=last]
            r=R.random()*sum(w for _,w in opts)
            for k,w in opts:
                r-=w
                if r<0:break
            name=k
        else:name=forced or FACE.get(id,'talk')
        last=name;cnt[name]+=1
        if name in BIG:lastBig=t
    def idle_gap(sec,can_sleep):
        # idle loops of 5s; extras every 3..6 loops; sleep after 75s without input
        nonlocal t,lastExtra,last
        end=t+sec;since=0;loops=0;nxt=R.randint(3,6)
        while t<end:
            if can_sleep and since>=75:
                cnt['sleep']+=1;t=end;return
            t+=5;since+=5;loops+=1;cnt['idle']+=1
            if loops>=nxt:
                ex=[e for e in EXTRAS if e in HAVE and e!=lastExtra and (e!='yawn' or not YAWNGATE or since>=30)];e=R.choice(ex);lastExtra=e;cnt[e]+=1;t+=5;since+=5;loops=0;nxt=R.randint(3,6)
    clip('evening')
    npk=int(active_min*60/pack_every)
    for i in range(npk):
        tiers=[R.choices(range(5),W)[0] for _ in range(3)];best=max(tiers);draws+=1
        g=R.choice('ABCD');groups=(groups+[g])[-3:]
        dupe=R.random()<0.02+0.002*i
        same=R.random()<0.03
        charge+=sum(CH[x] for x in tiers);lvup=False
        while charge>=cost(lv):charge-=cost(lv);lv+=1;lvup=True
        if best==4:clip('packUR')
        elif best==3:clip('packSSR')
        elif draws in(10,50,100):clip('milestone')
        elif dupe:clip('dupe')
        elif same:clip('sameWork')
        elif len(groups)==3 and len(set(groups))==1:clip('streak');groups=[]
        elif R.random()<.45:clip('newCard')
        t+=5
        if lvup:clip('levelUp');t+=5
        idle_gap(pack_every-10 if lvup else pack_every-5,False)
        if i in(8,20,32):  # visit binder, market, trophy
            clip(['binderProgress','marketNone','trophyNear'][(i//12)%3]);t+=5
        if i%7==3:clip('tips');t+=5   # single tap on her
        if i==15:clip('poke1','poke');clip('poke2','poke')
    idle_gap(idle_min*60,True)
    return cnt,t


tot=collections.Counter();N=2000;T=0
for sd in range(N):
    c,t=run(sd);tot.update(c);T+=t
print(f'每局约 {T/N/60:.1f} 分钟')
for n in ['talk','wink','cheer','surprise','poke','sigh','point','wave','look','hum','yawn','sleep','idle']:
    print(f'{n:9s}{tot[n]/N:6.1f} 次')
