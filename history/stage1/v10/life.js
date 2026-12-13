'use strict'
// e is living group carbon in multiples of mass. Distance is a daily movement scale (m).
const guilds={
 deer:{mass:8e6,cn:8,move:6300,base:.012,eat:.096,eta:.50,mature:300,birth:.004,years:10,diet:{g:1,sedge:.32,herb:.6,legume:.8}},
 hare:{mass:7e5,cn:7,move:1800,base:.028,eat:.205,eta:.49,mature:95,birth:.007,years:4,diet:{legume:1,g:.55,herb:.95}},
 fox:{mass:4e5,cn:6,move:7900,base:.014,eat:.17,eta:.68,mature:240,birth:.005,years:6,diet:{hare:1,herb:.12}},
 wolf:{mass:2.5e6,cn:6,move:15500,base:.009,eat:.22,eta:.76,mature:430,birth:.003,years:8,diet:{deer:1,hare:.48}}
}
const plantScale={g:360,sedge:1,legume:1,herb:1}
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
 if(!(A||Z||V||a.fish[i])){a.oxygen[i]=0;return}
 const gas=.009*V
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
 const order=v=>Object.keys(guilds[v.kind].diet).some(k=>guilds[k])
 for(const v of w.animals.slice().sort((x,y)=>+order(y)-order(x))){
  if(v.dead)continue
  const s=guilds[v.kind],scale=s.mass/w.area,r=rng(v.id^shock)
  const trait=v.trait??.5
  let target=v.i,best=-Infinity,dinner=null
  for(const i of r()<Math.min(1,s.move*(.7+.6*trait)/w.dx)?[v.i,...w.near(v.i)]:[v.i]){
   if(b.water[i]||a.pool[i]>160||a.fire[i])continue
   let quality=0,food=null,risk=0
   for(const [k,weight] of Object.entries(s.diet))if(plantScale[k]){
    const q=weight*clamp(a[k][i]*plantScale[k]/10)*(1-.8*a.snow[i])
    if(q>quality){quality=q;food=k}
   }
   for(const p of grid.get(i)||[])if(!p.dead&&p.i===i&&w.links){
    if(s.diet[p.kind]>quality){quality=s.diet[p.kind];food=p}
    if(guilds[p.kind].diet[v.kind])risk=.62
   }
   const score=quality-risk+r()*.18+.13*a.m[i]-.15*a.snow[i]
   if(score>best){target=i;best=score;dinner=food}
  }
  const cost=Math.min(v.e,s.base*(.91+.22*trait)+.003*clamp(-a.meanT[target]/12)+(target===v.i?0:.00015*w.dx/1000))
  v.e-=cost;v.age++
  if(v.i!==target){if(!grid.has(target))grid.set(target,[]);grid.get(target).push(v)}
  v.i=target
  a.mineralN[target]+=cost*scale/s.cn;B.respired+=cost*scale
  const competitors=(grid.get(target)||[]).filter(p=>p!==v&&p.i===target&&!p.dead&&p.kind===v.kind).length
  const access=1/(1+competitors*2.6e8/w.area)
  let intake=0,ratio=CN,source=dinner
  if(typeof dinner==='string'){
   const mass=a[dinner][target]*plantScale[dinner]
   intake=Math.min(mass,access*s.eat*scale*s.diet[dinner]*clamp(mass/4)*(1-.74*a.snow[target]))
   a[dinner][target]=(mass-intake)/plantScale[dinner];if(dinner==='legume')ratio=19
  }else if(dinner&&v.e<1.12){
   intake=Math.min(animalC(w,dinner),s.eat*scale);source=dinner.kind;ratio=guilds[source].cn
   dinner.e-=intake*w.area/guilds[source].mass
   if(dinner.e<.22){
    const corpse=Math.max(0,animalC(w,dinner));a.soilC[target]+=corpse
    a.mineralN[target]+=corpse*(1/ratio-1/CN);dinner.dead=true;flux(w,source,'soilC',corpse)
   }
  }
  // Carbon in excess of dietary nitrogen is respired, not subsidised by soil N.
  const retained=Math.min(intake*s.eta,Math.max(0,1.8-v.e)*scale,.8*intake*s.cn/ratio)
  const waste=Math.min(intake-retained,(intake/ratio-retained/s.cn)*CN)
  a.mineralN[target]+=intake/ratio-retained/s.cn-waste/CN
  v.e+=retained/scale;a.soilC[target]+=waste;B.respired+=intake-retained-waste
  flux(w,source,v.kind,intake);flux(w,v.kind,'soilC',waste)
  if(r()<.5/(365*s.years)||v.e<.26||v.age>365*s.years||a.fire[target]){
   const corpse=animalC(w,v);a.soilC[target]+=corpse;a.mineralN[target]+=corpse*(1/s.cn-1/CN)
   flux(w,v.kind,'soilC',corpse);v.dead=true;continue
  }
  next.push(v)
  if(v.age>s.mature&&v.e>1.19&&r()<s.birth/(1+(grid.get(target)?.length||0)/3)){
   next.push({id:hash(v.id^shock),i:target,kind:v.kind,trait:clamp(trait+.08*(r()-.5)),e:.52,age:0});v.e-=.52
  }
 }
 w.animals=next
}
function finishFood(w){
 const s=w.food.stocks={}
 for(const k of ['g','f','legume','herb','sedge','soilC','fungus','anaerobe','algae','grazer','fish',...flora.map(p=>p.key)])s[k+'C']=sum(w.a[k])*(k==='f'?TREE:plantScale[k]||1)/w.N
 for(const k of Object.keys(guilds))s[k+'C']=0
 for(const v of w.animals)s[v.kind+'C']+=animalC(w,v)/w.N
 for(const k in w.food.flows)w.food.flows[k]/=w.N
}
