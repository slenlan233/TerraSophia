'use strict'
// e is living group carbon in multiples of mass. Distance is a daily movement scale (m).
const guilds={
 deer:{mass:8e6,cn:8,move:6300,base:.012,eat:.096,eta:.50,mature:300,birth:.004,years:10,diet:{g:1,sedge:.32,herb:.6,legume:.8}},
 hare:{mass:7e5,cn:7,move:1800,base:.028,eat:.205,eta:.49,mature:95,birth:.007,years:4,diet:{legume:1,g:.55,herb:.95}},
 vole:{mass:1.8e5,cn:7,move:760,base:.038,eat:.32,eta:.51,mature:48,birth:.012,years:2,diet:{g:.51,herb:1,annual:.87,alpine:.78}},
 boar:{mass:9.6e6,cn:8,move:4800,base:.015,eat:.145,eta:.53,mature:340,birth:.0035,years:11,diet:{g:.47,legume:.77,reed:.5,vole:1,annual:.84}},
 fox:{mass:4e5,cn:6,move:7900,base:.014,eat:.17,eta:.68,mature:240,birth:.005,years:6,diet:{hare:1,vole:.89,herb:.12}},
 wolf:{mass:2.5e6,cn:6,move:15500,base:.009,eat:.22,eta:.76,mature:430,birth:.003,years:8,diet:{deer:1,hare:.48,boar:.74}}
}
const plantScale={g:360,sedge:1,legume:1,herb:1,annual:1,alpine:1,reed:1}
const animalC=(w,v)=>guilds[v.kind].mass*v.e/w.area
function seedWater(a,b,i){
 const V=a.pool[i]
 if(V>0){a.waterN[i]=V*.001;a.algae[i]=.0009*V;a.grazer[i]=.00015*V;a.oxygen[i]=.009*V}
 if(!b.water[i]){
  a.legume[i]=b.porous[i]>.4?13*a.g[i]:0
  a.anaerobe[i]=a.fungus[i]*.17
 }
}
function flux(w,from,to,value){
 if(value>0){const f=w.food.flows,k=from+'>'+to;f[k]=(f[k]||0)+value}
}
function aquatic(w,B,i,warm){
 const a=w.a,V=a.pool[i],lit=clamp(a.light[i]/13)*Math.exp(-.0015*V-70*a.sediment[i])
 const A=a.algae[i],Z=a.grazer[i],wet=clamp(V/18)
 if(!(A||Z||V||a.fish[i]||a.pike[i])){a.oxygen[i]=0;return}
 const gas=.009*V*clamp(1-.018*(a.temp[i]-18)-.17*clamp(a.s[i]),.48,1.5)
 let O=V?a.oxygen[i]+.38*(gas-a.oxygen[i]):0
 const oxygen=clamp(O/(.004*V+1e-10))
 const grow=Math.min(8*a.waterN[i],A*.38*warm*wet*lit*clamp(1-a.s[i])/(1+250*A/(V+1e-8)))
 const eat=Math.min(.32*A,.76*warm*oxygen*wet*Z*A/(A+.0004*V+1e-12))
 const loss=A*(.029+.34*(1-wet)),die=Z*(.024+.18*(1-oxygen)+.34*(1-wet))
 a.algae[i]+=grow-eat-loss;a.grazer[i]+=.4*eat-die
 const recycle=loss+.6*eat+die,resp=.48*recycle
 a.waterN[i]+=(loss+eat-grow)/8+(die-.4*eat)/6-(recycle-resp)/CN
 a.soilC[i]+=recycle-resp;B.respired+=resp;B.gross+=grow
 a.oxygen[i]=Math.max(0,O+2.67*(grow-resp))
 // Third trophic level. No recruitment from unoccupied water.
 const F=a.fish[i],meal=Math.min(a.grazer[i],.18*F*warm*oxygen*wet*clamp(1-a.s[i])*Z/(Z+.00017*V+1e-10))
 const death=F*(.009+.22*(1-oxygen)+.33*(1-wet)+.07*clamp(a.s[i])),gain=.31*meal
 const litter=.5*(death+meal-gain)
 a.grazer[i]-=meal;a.fish[i]+=gain-death;a.soilC[i]+=litter
 a.waterN[i]+=meal/6+(death-gain)/5-litter/CN;B.respired+=litter
 a.oxygen[i]=Math.max(0,a.oxygen[i]-2.67*litter)
 // Piscivore C:N = 5. Unassimilated prey and mortality recycle nitrogen locally.
 const predator=a.pike[i],prey=a.fish[i],oxy=clamp(a.oxygen[i]/(.004*V+1e-12))
 const catchC=Math.min(.29*prey,.13*predator*wet*warm*oxy*prey/(prey+.00001*V+1e-12))
 const lost=predator*(.005+.18*(1-oxy)+.3*(1-wet)+.04*clamp(a.s[i]))
 const deposit=.48*(lost+.72*catchC),co2=lost+.72*catchC-deposit
 a.pike[i]+=.28*catchC-lost;a.fish[i]-=catchC
 a.soilC[i]+=deposit;B.respired+=co2
 a.waterN[i]+=(co2+deposit)/5-deposit/CN
 a.oxygen[i]=Math.max(0,a.oxygen[i]-2.67*co2)
 flux(w,'fish','pike',catchC);flux(w,'pike','soilC',deposit)
 flux(w,'grazer','fish',meal);flux(w,'fish','soilC',litter)
 flux(w,'algae','grazer',eat);flux(w,'algae','soilC',.52*(loss+.6*eat));flux(w,'grazer','soilC',.52*die)
}
function fauna(w,B,shock){
 const {a,geo:b}=w,grid=new Map(),next=[]
 for(const v of w.animals){
  if(!grid.has(v.i))grid.set(v.i,[])
  grid.get(v.i).push(v)
 }
 // Predators act first. A caught group is not allowed another action.
 const order=v=>guilds[v.kind].rank??(v.kind==='wolf'?3:v.kind==='fox'?2:v.kind==='boar'?1:0)
 const activity=w.food.activity={births:0,deaths:0,moves:0,hunts:0,metabolism:0}
 const lookup=Object.fromEntries([...floraRich10.map(p=>[p.key,p.cn]),['seedBank',20]])
 for(const v of w.animals.slice().sort((x,y)=>+order(y)-order(x))){
  if(v.dead)continue
  const s=guilds[v.kind],scale=s.mass/w.area,r=rng(v.id^shock)
  const trait=v.trait??.5,cold=v.cold??.5,acuity=v.acuity??.5,thrift=v.thrift??.5
  let target=v.i,best=-Infinity,dinner=null
  for(const i of r()<Math.min(1,s.move*(.7+.6*trait)/w.dx)?[v.i,...w.near(v.i)]:[v.i]){
   if(b.water[i]||a.pool[i]>160||a.fire[i])continue
   let quality=0,food=null,risk=0
   for(const [k,weight] of Object.entries(s.diet))if(plantScale[k]){
    const q=weight*clamp(a[k][i]*plantScale[k]/10)*(1-.8*a.snow[i])
    if(q>quality){quality=q;food=k}
   }
   for(const p of grid.get(i)||[])if(!p.dead&&p.i===i&&w.links){
    const weight=s.diet[p.kind]
    if(weight){
     // Encounter area saturates with daily search and habitat openness.
     const search=s.move*(.7+.6*trait)*(1-.5*a.f[i]*a.leaf[i])
     const encounter=1-Math.exp(-search*(w.hunt?.width??120000)*(.55+.9*acuity)/w.area)
     const draw=hash(v.id^Math.imul(p.id,733)^shock)/4294967296
     const value=weight*clamp(p.e/.6)
     if(value>quality&&draw<encounter){quality=value;food=p}
    }
    if(guilds[p.kind].diet[v.kind])risk=.62
   }
   const score=quality-risk+r()*.18+.13*a.m[i]-.15*a.snow[i]
   if(score>best){target=i;best=score;dinner=food}
  }
  const cost=Math.min(v.e,(w.hunt?.metabolism??1)*(.86+.28*acuity)*(.88+.24*thrift)*s.base*(.84+.22*trait+.14*cold)+.006*(1-cold)*clamp(-a.meanT[target]/12)+.004*cold*clamp((a.meanT[target]-26)/10)+(target===v.i?0:.00015*w.dx/1000))
  v.e-=cost;v.age++;activity.metabolism+=cost*scale
  if(v.i!==target)activity.moves++
  if(v.i!==target){const previous=grid.get(v.i),at=previous.indexOf(v);if(at>=0)previous.splice(at,1);if(!grid.has(target))grid.set(target,[]);grid.get(target).push(v)}
  v.i=target
  a.mineralN[target]+=cost*scale/s.cn;B.respired+=cost*scale
  const competitors=(grid.get(target)||[]).filter(p=>p!==v&&p.i===target&&!p.dead&&p.kind===v.kind).length
  const access=1/(1+competitors*2.6e8/w.area)
  let intake=0,ratio=CN,source=dinner
  if(typeof dinner==='string'){
   const mass=a[dinner][target]*plantScale[dinner]
   intake=Math.min(mass,access*s.eat*scale*s.diet[dinner]*clamp(mass/4)*(1-.74*a.snow[target]))
   a[dinner][target]=(mass-intake)/plantScale[dinner];ratio=dinner==='legume'?19:(lookup[dinner]||CN)
  }else if(dinner&&v.e<1.12){
   intake=Math.min(animalC(w,dinner),s.eat*scale);source=dinner.kind;ratio=guilds[source].cn
   activity.hunts++
   dinner.e-=intake*w.area/guilds[source].mass
   if(dinner.e<.22){
    const corpse=Math.max(0,animalC(w,dinner));a.soilC[target]+=corpse
    a.mineralN[target]+=corpse*(1/ratio-1/CN);dinner.dead=true;activity.deaths++;flux(w,source,'soilC',corpse)
   }
  }
  // Carbon in excess of dietary nitrogen is respired, not subsidised by soil N.
  const retained=Math.min(intake*s.eta*(.89+.22*thrift),Math.max(0,1.8-v.e)*scale,.8*intake*s.cn/ratio)
  const waste=Math.min(intake-retained,(intake/ratio-retained/s.cn)*CN)
  a.mineralN[target]+=intake/ratio-retained/s.cn-waste/CN
  v.e+=retained/scale;a.soilC[target]+=waste;B.respired+=intake-retained-waste
  flux(w,source,v.kind,intake);flux(w,v.kind,'soilC',waste)
  if(r()<.5/(365*s.years)||v.e<.26||v.age>365*s.years||a.fire[target]){
   const corpse=animalC(w,v);a.soilC[target]+=corpse;a.mineralN[target]+=corpse*(1/s.cn-1/CN)
   flux(w,v.kind,'soilC',corpse);v.dead=true;activity.deaths++;continue
  }
  next.push(v)
  if(v.age>s.mature&&v.e>1.19&&r()<s.birth/(1+(grid.get(target)?.length||0)/3)){
   // Representative offspring. A second local parental line, if available, can
   // contribute alleles. Only the reproducing cohort transfers stored carbon.
   const mate=grid.get(target).find(p=>p!==v&&!p.dead&&p.i===target&&p.kind===v.kind&&p.age>s.mature&&p.e>.7)
   const inherit=(a,b)=>clamp((b!=null&&r()<.5?b:a)+.08*(r()-.5))
   next.push({id:hash(v.id^shock),i:target,kind:v.kind,trait:inherit(trait,mate?.trait),cold:inherit(cold,mate?.cold),...(w.diverse?{acuity:inherit(acuity,mate?.acuity),thrift:inherit(thrift,mate?.thrift)}:{}),generation:(v.generation||0)+1,e:.52,age:0})
   v.e-=.52;activity.births++
  }
 }
 w.animals=next.filter(v=>!v.dead)
}
function finishFood(w){
 const s=w.food.stocks={}
 for(const k of ['g','f','legume','herb','sedge','soilC','fungus','anaerobe','algae','grazer','fish','pike','seedBank','pollinator',...(w.diverse?floraRich10:flora).map(p=>p.key)])s[k+'C']=sum(w.a[k])*(k==='f'?TREE:plantScale[k]||1)/w.N
 if(w.diverse)for(const p of guildPlants10)s[p.key+'C']+=sum(w.a[p.root])/w.N
 for(const k of Object.keys(guilds))if(w.diverse||!guildAnimals10[k])s[k+'C']=0
 for(const v of w.animals)s[v.kind+'C']+=animalC(w,v)/w.N
 const genetics=w.food.genetics={}
 for(const k of Object.keys(guilds)){
  const group=w.animals.filter(p=>p.kind===k)
  if(group.length)genetics[k]={n:group.length,motion:mean(group.map(p=>p.trait??.5)),cold:mean(group.map(p=>p.cold??.5)),acuity:mean(group.map(p=>p.acuity??.5)),thrift:mean(group.map(p=>p.thrift??.5)),generation:group.reduce((n,p)=>Math.max(n,p.generation||0),0)}
 }
 for(const k in w.food.flows)w.food.flows[k]/=w.N
}
