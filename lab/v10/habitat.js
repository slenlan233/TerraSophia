'use strict'
// Optional trait ensemble. Effective cohort coefficients, uncalibrated. All stocks are g C / m².
const guildPlants10=[
 ['fir','冷杉',38,7,15,.62,960,.28,.00036,.16,42,.26,.05,.35,.15],
 ['birch','桦木',31,14,17,.50,680,.53,.00098,.23,85,.94,.21,.28,.35],
 ['willow','柳丛',27,17,18,.73,410,.51,.0016,.39,780,.53,.26,.31,.25],
 ['understory','林下蕨',24,18,14,.33,66,.24,.0024,.18,74,.08,.40,.29,.38],
 ['steppe','暖季禾草',29,28,16,.60,144,.72,.0033,.51,30,.92,.28,.40,.47],
 ['saltHerb','盐生草本',21,21,16,.27,95,.39,.005,1.45,310,.83,.11,.21,.62],
 ['heath','矮灌丛',32,11,15,.45,154,.26,.001,.30,55,.58,.12,.46,.26],
 ['succulent','旱生多肉',30,24,15,.18,74,.19,.0012,.76,14,.97,.035,.17,.13]
].map(([key,name,cn,opt,span,depth,capacity,eff,turn,salt,wet,shade,dispersal,allocation,fire])=>({key,name,cn,opt,span,depth,capacity,eff,turn,salt,wet,shade,dispersal,allocation,fire,root:key+'Root',marsh:key==='willow'}))
const herbFields10=guildPlants10.flatMap(p=>[p.key,p.root]).concat(['rootCanopy'])
const guildAnimals10={
 squirrel:['松鼠',2e5,7,1200,.024,.19,.53,160,.006,5,{seedBank:1,fir:.28,birch:.34},1],
 goat:['岩羊',6.8e6,8,3700,.013,.116,.5,330,.003,10,{heath:.96,shrub:.61,g:.77,alpine:1},1],
 weasel:['鼬',1.2e5,6,4200,.034,.32,.68,120,.008,4,{vole:1,squirrel:.58,seedBird:.62},3],
 lynx:['猞猁',9e5,6,11500,.013,.19,.68,420,.0032,10,{hare:1,squirrel:.67,vole:.46,goat:.4},4],
 owl:['鸮',1.4e5,6,10500,.033,.27,.74,240,.004,9,{vole:1,shrew:.7,seedBird:.36},3],
 seedBird:['食籽鸟',7e4,6,7400,.04,.29,.6,130,.009,4,{seedBank:1,annual:.56,steppe:.28},1],
 shrew:['鼩鼱',5e4,6,680,.045,.42,.63,65,.012,2,{beetle:1,locust:.78},2],
 locust:['食草昆虫',3e4,6,1300,.022,.31,.43,35,.028,.55,{steppe:1,g:.87,annual:.31},1],
 beetle:['捕食甲虫',2e4,6,500,.017,.23,.61,55,.016,1.4,{locust:1},2]
}
function installTraits10(){
 for(const p of guildPlants10){
  labels[p.key]=p.name;labels[p.root]=p.name+'根碳';plantScale[p.key]=1
 }
 labels.seedBank='休眠种子';labels.rootCanopy='根系支持的冠层';plantScale.seedBank=1;plantScale.shrub=1
 for(const [k,[name,mass,cn,move,base,eat,eta,mature,birth,years,diet,rank]] of Object.entries(guildAnimals10)){
  labels[k]=name;guilds[k]={mass,cn,move,base,eat,eta,mature,birth,years,diet,rank}
 }
}
installTraits10()
const floraRich10=flora.concat(guildPlants10)
function found10(w){
 const a=w.a,r=rng(w.seed^91377)
 for(const i of w.land){
  for(const p of guildPlants10){
   const T=a.temp[i],m=a.m[i],wet=p.marsh?w.geo.bank[i]:a.pool[i]<p.wet
   const area=p.key==='succulent'?1-m:p.key==='understory'?a.f[i]:p.key==='saltHerb'?clamp(a.s[i]*8):m
   if(wet&&r()<area*clamp(1-sq((T-p.opt)/p.span))*.58){
    const c=p.capacity*(.012+.075*r())
    a[p.key][i]=c*(1-p.allocation);a[p.root][i]=c*p.allocation
   }
  }
 }
 // Source density is specified per area. No spontaneous recruitment at later dates.
 for(const k of Object.keys(guildAnimals10)){
  const expected=w.land.length*w.area/4e8*(guilds[k].rank>=3?.002:.006)
  for(let j=0;j<Math.floor(expected+r());j++)w.spawn(choice(r,w.land),k)
 }
}
function allocateRoots10(w,B,p,i,grow,burn,stress){
 const a=w.a,v=p.root[i],tissue=p.tissue[i]
 const scarcity=clamp(1-a.m[i]*2),newRoot=grow*(p.allocation+.16*scarcity)
 const turnover=v*(.001+stress*.0012+(burn?.25*p.fire:0))
 const bud=Math.min(v-turnover,.012*v*clamp(1-tissue/(v+.0001))*clamp(a.degree[i]/150)*clamp(a.m[i]*4))
 p.root[i]+=newRoot-turnover-bud
 a.soilC[i]+=turnover;a.mineralN[i]+=turnover*(1/p.cn-1/CN)
 if(turnover>0)w.food.flows[p.litter]=(w.food.flows[p.litter]||0)+turnover
 a.rootCanopy[i]+=p.depth*clamp(v/(.16*p.capacity))*clamp(tissue/p.capacity)
 return grow-newRoot+bud
}
