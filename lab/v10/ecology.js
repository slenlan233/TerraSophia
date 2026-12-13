const GRASS=360,TREE=6400,CN=35
function biosphere(w,B){
 const {a,geo:b,N}=w,shock=hash(w.seed^Math.imul(w.day+1,34117)),flame=a.fire.slice()
 // Bind the heterogeneous trait definitions once. Keep a monomorphic numerical record per guild,
 // while preserving the biological loop order and the original rounding at each transfer.
 const plants=(w.diverse?floraRich10:flora).map(p=>({
  key:p.key,tissue:a[p.key],root:p.root?a[p.root]:null,depth:p.depth,marsh:!!p.marsh,shade:p.shade,eff:p.eff,
  opt:p.opt,span:p.span,salt:p.salt,wet:p.wet,capacity:p.capacity,cn:p.cn,seed:!!p.seed,fire:p.fire??.4,
  turn:p.turn,dispersal:p.dispersal??.6,allocation:p.allocation??0,litter:p.key+'>soilC',gross:0
 }))
 const tmp=w.scratch?.[0]||new Float64Array(N),traitBuf=w.scratch?.[1]||new Float64Array(N)
 w.food={day:w.day+1,flows:{}}
 // Conservative dispersal of propagules. No colonisation from an empty neighbourhood.
 for(const key of ['herb','sedge','fungus','g','f','legume','anaerobe','pollinator','seedBank',...plants.map(p=>p.key)]){
  const field=a[key],D=(key==='fungus'?4:key==='f'?.02:key==='pollinator'?3:key==='seedBank'?1:plants.find(p=>p.key===key)?.dispersal??.6)*DAY/(w.dx*w.dx)
  const diff=tmp.fill(0),traits=key==='g'?traitBuf.fill(0):null
  for(const i of w.land)for(let face=0;face<2;face++){
   const j=face?i+w.W:i+1
   if(!face&&j%w.W===0||j>=N||b.water[j])continue
   const flux=D*(field[i]-field[j]);diff[i]-=flux;diff[j]+=flux
   if(traits){const h=D*(field[i]*a.hardy[i]-field[j]*a.hardy[j]);traits[i]-=h;traits[j]+=h}
  }
  for(const i of w.land){
   const y=field[i]+diff[i]
   if(traits&&y>1e-18)a.hardy[i]=clamp((field[i]*a.hardy[i]+traits[i])/y)
   field[i]=y
  }
 }
 for(const i of w.land){
  const T=a.meanT[i],m=a.m[i],g=a.g[i],f=a.f[i],p=a.hardy[i],water=clamp((a.deep[i]/180+m)/2)
  const ns=w.near(i),avg=ar=>(ar[ns[0]]+ar[ns[1]]+ar[ns[2]]+ar[ns[3]])*.25
  a.degree[i]=.96*a.degree[i]+Math.max(0,T-5)
  const bud=clamp((a.degree[i]-42)/110)*clamp((a.dayLength[i]-8)/4)*clamp(5*water)
  a.leaf[i]+=(bud-a.leaf[i])*(bud>a.leaf[i]?.14:.08)
  const risk=w.risk(i),burn=flame[i]>0&&risk>.01&&a.flow[i]<5
  const lightning=.00062*clamp(a.cloud[i]/2)*clamp((T-14)/12)
  const spread=avg(flame)*.71+flame[ns[a.u[i]>0?0:1]]*.33+flame[ns[a.v[i]>0?2:3]]*.23
  a.fire[i]=burn?flame[i]-1:!flame[i]&&hash(i^shock)/4294967296<risk*(spread*Math.min(1,8000/w.dx)+lightning)?2:0
  const warm=clamp((T+3)/16)*clamp((44-T)/17)
  const stress=clamp((.27-water)*3)+clamp(a.s[i])*.72+clamp(a.pool[i]/75)
  const fast=clamp((water-.09)*3),tough=.76*clamp(water*5)
  const inherited=.002+.996*p,fit=inherited*tough+(1-inherited)*fast
  const shade=Math.exp(-a.pine[i]/460-a.shrub[i]/170-a.reed[i]/190-a.broad[i]/600-a.riparian[i]/430)
  const energy=shade*.53*a.light[i]*warm*(1-a.snow[i])*clamp(1-a.s[i])
  const green=clamp(1-a.pool[i]/80),canopy=f*a.leaf[i]
  const grass=energy/(1+a.legume[i]/65)*(1-canopy)*g*green*fit*(1-g)
  const wood=energy*canopy*green*clamp((water-.11)*3.6)*(1-f)
  const flowers=energy*(1-canopy)*(1-g)*clamp(a.herb[i]/24)*clamp(1-a.herb[i]/140)*green*fast*.33
  const wet=energy*(1-canopy)*(1-g)*clamp(a.sedge[i]/35)*clamp(1-a.sedge[i]/230)*clamp(water*2)*clamp(1-a.pool[i]/360)*.48
  const request=grass+wood+flowers+wet,lim=request?Math.min(1,a.mineralN[i]*CN/request):0
  const gain=request*lim
  a.mineralN[i]-=gain/CN;B.gross+=gain
  const lostG=g*GRASS*(burn?.65:.002+.012*stress*(1-.42*p)+.002*(1-warm)+.003*f)
  const lostF=f*TREE*(burn?.32:.00012+.00075*stress+.00012*(1-a.leaf[i]))
  const lostH=a.herb[i]*(burn?.78:.008+.02*stress),lostS=a.sedge[i]*(burn?.6:.006+.06*clamp(.42-water))
  const lost=lostG+lostF+lostH+lostS
  a.g[i]=g+(grass*lim-lostG)/GRASS;a.f[i]=f+(wood*lim-lostF)/TREE
  a.herb[i]+=flowers*lim-lostH;a.sedge[i]+=wet*lim-lostS
  if(a.g[i]>1e-12)a.hardy[i]=clamp((p*(g*GRASS-lostG)+grass*lim*(fit?inherited*tough/fit:p))/(a.g[i]*GRASS))
  const resp=burn?0:.25*lost,fire=burn?.85*lost:0
  B.burnt+=fire;B.respired+=resp;a.ash[i]=burn?1:.965*a.ash[i]
  const digested=Math.min(a.soilC[i],.19*a.fungus[i]*warm*clamp(water*2)/(1+a.pool[i]/30)*a.soilC[i]/(a.soilC[i]+700))
  const death=.022*a.fungus[i]
  a.fungus[i]+=.26*digested-death;a.litter[i]=lost-resp-fire+death
  a.soilC[i]+=a.litter[i]-digested;B.respired+=.74*digested
  flux(w,'soilC','fungus',digested);flux(w,'fungus','soilC',death)
  const retain=1-(burn?.85:.25)
  flux(w,'g','soilC',lostG*retain);flux(w,'f','soilC',lostF*retain)
  flux(w,'herb','soilC',lostH*retain);flux(w,'sedge','soilC',lostS*retain)
  const leg=a.legume[i],newC=energy*.38*green*(1-canopy)*(1-g)*leg/(leg+14)*clamp(1-leg/110)*fast
  const fix=w.fixation!==false?Math.min(newC/19,.0018*leg*warm/(1+a.mineralN[i])):0
  const build=Math.min(newC,(a.mineralN[i]+fix)*19),wilt=leg*(burn?.72:.009+.027*stress)
  a.legume[i]+=build-wilt;a.mineralN[i]+=fix-build/19+wilt*(1/19-1/CN);a.soilC[i]+=wilt;B.fixed+=fix;B.gross+=build
  flux(w,'legume','soilC',wilt)
  const an=a.anaerobe[i],consume=Math.min(a.soilC[i],an*.18*warm*clamp(a.pool[i]/35)*a.soilC[i]/(500+a.soilC[i]))
  a.anaerobe[i]+=.18*consume-.011*an;a.soilC[i]+=.011*an-consume
  a.mineralN[i]+=(consume-.011*an)/CN+(.011*an-.18*consume)/14;B.respired+=.82*consume
  flux(w,'soilC','anaerobe',consume);flux(w,'anaerobe','soilC',.011*an)
  // Additional guilds share mineral N simultaneously. Above-ground respiration and litter return C and N.
  const seeds=a.seedBank[i],flower=warm*clamp((a.dayLength[i]-8)/5)*green
  const germ=seeds*(burn?0:.13*flower*fast),rot=seeds*(burn?.2:.0013)
  a.seedBank[i]-=germ+rot;a.annual[i]+=germ;a.soilC[i]+=rot
  a.mineralN[i]+=rot*(1/20-1/CN)
  flux(w,'seedBank','annual',germ);flux(w,'seedBank','soilC',rot)
  const insects=a.pollinator[i],nectar=flower*(a.herb[i]+a.annual[i])
  const feed=Math.min(.06*a.annual[i],insects*.23*flower*a.annual[i]/(2+nectar))
  const pollen=Math.min(.06*a.herb[i],insects*.18*flower*a.herb[i]/(2+nectar))
  const growInsect=.21*feed+.125*pollen,dead=insects*(burn?.65:.012+.023*(1-warm))
  const droppings=.22*(feed+pollen)+dead
  a.pollinator[i]+=growInsect-dead;a.annual[i]-=feed;a.herb[i]-=pollen
  a.soilC[i]+=droppings;B.respired+=feed+pollen-growInsect-.22*(feed+pollen)
  a.mineralN[i]+=feed/20+pollen/CN+(dead-growInsect)/6-droppings/CN
  flux(w,'annual','pollinator',feed);flux(w,'herb','pollinator',pollen);flux(w,'pollinator','soilC',droppings)
  const set=flower*(.08+(w.pollination!==false?.92*insects/(insects+.003):0))
  let demand=0
  if(w.diverse)a.rootCanopy[i]=0
  for(const p of plants){
   const v=p.tissue[i],root=p.root?clamp(p.root[i]/(.15*v+1e-8)):1
   const available=(1-p.depth)*m+p.depth*root*clamp(a.deep[i]/130)
   const light=clamp(1-p.shade*canopy)*shade*clamp(1-.43*g)*(1-a.snow[i])
   const niche=p.marsh?clamp((available+a.pool[i]/75-.44)*2):clamp(2.7*available)
   const gross=p.eff*a.light[i]*light*niche*clamp(1-sq((T-p.opt)/p.span))*clamp(1-a.s[i]/p.salt)*clamp(1-a.pool[i]/p.wet)*v/(v+p.capacity*.17)*clamp(1-v/p.capacity)
   demand+=gross/p.cn
   p.gross=gross
  }
  const scale=demand?clamp(a.mineralN[i]/demand):0
  for(const p of plants){
   const v=p.tissue[i],grow=p.gross*scale,loss=v*(burn?(p.fire??.4):p.turn*(1+2*stress)),litter=loss*(burn?.2:.72)
   const fruits=p.seed?.42*set*grow:0
   if(fruits){a.seedBank[i]+=fruits;flux(w,p.key,'seedBank',fruits)}
   const gainAbove=p.root?allocateRoots10(w,B,p,i,grow,burn,stress):grow
   p.tissue[i]+=gainAbove-loss-fruits;a.soilC[i]+=litter;a.mineralN[i]+=(loss-grow)/p.cn-litter/CN
   B.gross+=grow;if(burn)B.burnt+=loss-litter;else B.respired+=loss-litter
   if(litter>0)w.food.flows[p.litter]=(w.food.flows[p.litter]||0)+litter
  }
  const input=.0014,out=a.mineralN[i]*.004*clamp(a.drain[i]/5)
  a.mineralN[i]+=input-out+(resp+fire+.74*digested)/CN;B.deposition+=input;a.waterN[i]+=out
 }
 for(let i=0;i<N;i++)aquatic(w,B,i,clamp((a.meanT[i]+2)/18)*clamp((40-a.meanT[i])/12))
 fauna(w,B,shock);finishFood(w)
 for(const i of w.land)derived(w,i)
}
// Read-only human diagnostics. No output of this module participates in a transition.
function diagnose(w){
 const h=forcing(w,w.day)
 if(!w.diagnostics)return h
 let rain=0,temp=0,cloud=0
 for(const i of w.land){rain+=w.a.flow[i];temp+=w.a.temp[i];cloud+=w.a.cloud[i]}
 const n=w.land.length
 rain/=n
 return {...h,wind:mean(w.land.map(i=>w.a.u[i])),south:mean(w.land.map(i=>w.a.v[i])),rain,temp:temp/n,kind:rain>4?'强降水':rain>.65?'降雨':cloud/n>.24?'多云':'少云'}
}
function archive(w,row){
 const a=w.a
 for(const k of ['temp','flow','pool','ice','leaf','ground','light','evap'])row[k]=0
 let forest=0,wet=0,active=0
 for(const i of w.land){
  for(const k of ['temp','flow','pool','ice','leaf','ground','light','evap'])row[k]+=a[k][i]
  forest+=+(a.f[i]>.42);wet+=+(a.pool[i]>20);active+=+(a.leaf[i]>.5)
 }
 for(const k of ['temp','flow','pool','ice','leaf','ground','light','evap'])row[k]/=w.land.length
 Object.assign(row,{forest:forest/w.land.length,wet:wet/w.land.length,active:active/w.land.length})
 if(w.day%30===0){
  const frame={day:w.day}
  for(const k of ['f','m','leaf','snow','wetland','g'])frame[k]=Uint8Array.from(a[k],v=>round(255*clamp(v)))
  if(w.history.at(-1)?.day===w.day)w.history.pop()
  w.history.push(frame);if(w.history.length>244)w.history.shift()
 }
}
function humanSeason(w,i){
 const a=w.a
 if(a.ice[i]>4)return '积雪期'
 if(a.leaf[i]>.6)return '展叶期'
 if(a.degree[i]<42)return '低积温期'
 return a.m[i]<.23?'水分受限':'物候过渡'
}
