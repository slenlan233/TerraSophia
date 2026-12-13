'use strict'
function initialColumn(w,i,m,r){
 const a=w.a,b=w.geo,sea=b.water[i],ch=b.channel[i]
 b.cap[i]=52+45*b.porous[i]
 b.thermal[i]=sea?20:1.1+.85*b.porous[i]
 a.bed[i]=sea?-.32:b.z[i]*1800
 a.mass[i]=1
 a.temp[i]=a.meanT[i]=a.subT[i]=13-.006*a.bed[i]-.55*(b.lat[i]-39)+[0,2,4,-4][w.preset]
 a.dayLength[i]=solar(b.lat[i],80).length
 a.air[i]=a.temp[i];a.q[i]=saturation(a.air[i])*(.49+.38*m)
 a.soil[i]=m*b.cap[i];a.deep[i]=180*m;a.ground[i]=275*m
 a.pool[i]=sea?440:ch===3?480:ch===1?62:0
 a.ice[i]=Math.max(0,-a.temp[i]*1.5)
 const salt=sea?.035:b.seaDist[i]<.04?.00385:.000105
 a.saltMass[i]=salt*a.pool[i];a.soilSalt[i]=salt*a.soil[i]
 a.mineralN[i]=5+5*r();a.soilC[i]=1100+2200*r();a.hardy[i]=.18+.54*r()
 if(!sea){
  a.f[i]=.85*r()*m;a.g[i]=(.24+.55*r())*m;a.leaf[i]=.18;a.dust[i]=b.site[i]===4?.6:0
  a.fungus[i]=4+7*r();a.herb[i]=r()<.4?2*r():0;a.sedge[i]=r()<.36?3*r():0
 }
 seedWater(a,b,i);initLayers(w,i,true)
 derived(w,i)
}
function derived(w,i){
 const a=w.a
 a.m[i]=a.soil[i]/w.geo.cap[i];a.aquifer[i]=a.ground[i]/324
 a.snow[i]=1-Math.exp(-a.ice[i]/12);a.vapor[i]=a.q[i]/50
 const V=a.pool[i]+a.soil[i]
 a.s[i]=V?Math.min(.26,(a.saltMass[i]+a.soilSalt[i])/V)/.035:0
 a.humid[i]=clamp(a.q[i]/(saturation(a.air[i])*a.mass[i]))
 a.wetland[i]=a.pool[i]/(a.pool[i]+24)
 a.flood[i]=+(a.pool[i]>45)
 a.n[i]=a.mineralN[i]/12;a.organic[i]=a.soilC[i]/5000
}
function inventories(w){
 const a=w.a
 const active=(w.diverse?floraRich10:flora).map(p=>({field:a[p.key],root:p.root?a[p.root]:null,cn:p.cn}))
 let water=0,energy=0,salt=0,dust=0,carbon=0,nitrogen=0,mud=0
 for(let i=0;i<w.N;i++){
  water+=a.basinDepth[i];salt+=a.basinSalt[i];energy+=a.basinHeat[i];nitrogen+=a.basinN[i]
  carbon+=a.pike[i]+a.seedBank[i]+a.pollinator[i]
  nitrogen+=a.pike[i]*(1/5-1/CN)+a.seedBank[i]*(1/20-1/CN)+a.pollinator[i]*(1/6-1/CN)
  water+=a.upperQ[i]+a.cirrus[i]+a.rockWater[i]+a.q[i]+a.cloud[i]+a.ice[i]+a.pool[i]+a.soil[i]+a.deep[i]+a.ground[i]
  energy+=CA*a.upperMass[i]*a.upperT[i]+LV*a.upperQ[i]+(12+CW*a.rockWater[i])*a.rockT[i]+capacity(w,i)*a.temp[i]+lowerC(a,i)*a.subT[i]+CA*a.mass[i]*a.air[i]+LV*a.q[i]-LF*a.ice[i]
  salt+=a.saltMass[i]+a.soilSalt[i];dust+=a.dust[i]
  carbon+=a.fish[i];nitrogen+=a.fish[i]*(1/5-1/CN)
  for(const p of active){
   const c=p.field[i]+(p.root?p.root[i]:0)
   carbon+=c;nitrogen+=c*(1/p.cn-1/CN)
  }
  carbon+=a.g[i]*GRASS+a.f[i]*TREE+a.herb[i]+a.sedge[i]+a.fungus[i]+a.soilC[i]
  carbon+=a.legume[i]+a.anaerobe[i]+a.algae[i]+a.grazer[i]
  nitrogen+=a.mineralN[i]+a.waterN[i]+a.legume[i]*(1/19-1/CN)+a.algae[i]*(1/8-1/CN)+a.grazer[i]*(1/6-1/CN)+a.anaerobe[i]*(1/14-1/CN)
  mud+=a.sediment[i]+1500*(a.bed[i]-(w.geo.water[i]?-.32:w.geo.z[i]*1800))
 }
 for(const v of w.animals){const c=animalC(w,v);carbon+=c;nitrogen+=c*(1/guilds[v.kind].cn-1/CN)}
 return {water,energy,salt,dust,carbon,nitrogen:nitrogen+carbon/CN,mud}
}
function forcing(w,d){
 const tide=.119+.115*Math.sin(TAU*d/w.law.period+w.law.phase)+(w.mode?.095*Math.cos(TAU*d/1.035):0)
 return {tide,wind:w.a.u[0],south:w.a.v[0]}
}
const basalInput=(b,i)=>.0864*(.07+b.heat[i])
function vertical(w,B,dt,d,lo=0,hi=w.N){
 const {a,geo:b,N,W}=w,tide=forcing(w,d).tide
 let sun,moisture
 const relax=1-Math.exp(-2*dt),ex=1-Math.exp(-.39*dt),cloudRate=1-Math.exp(-3.5*dt),rainRate=1-Math.exp(-1.26*dt)
 for(let i=lo;i<hi;i++){
  if(i%W===0){
   sun=solar(b.lat[i],d+80)
   moisture=noise(d/4,(i/W+(w.origin||0))*w.dx/460000,w.seed^9237)-.5
  }
  a.dayLength[i]=sun.length
  const trace=w.passive
  const T=a.temp[i],A=a.air[i],L=a.subT[i]
  let top=capacity(w,i)*T,low=lowerC(a,i)*L
  if(b.water[i]){
   const sea=320+tide*1000+12*a.u[i],delta=sea-a.pool[i]
   const salt=delta>0?.035*delta:delta*a.saltMass[i]/a.pool[i]
   const heat=delta*CW*(delta>0?L:T)
   // Incoming coastal water uses the same concentrations as the initial boundary.
   // Ebb removes the well-mixed dissolved fraction, never the entire grid's stock.
   const importN=delta>0?.001*delta:0,exportN=delta<0?-delta*a.waterN[i]/a.pool[i]:0
   a.waterN[i]+=importN-exportN;B.seaN+=importN;B.leached+=exportN
   a.oxygen[i]+=delta>0?.009*delta:delta*a.oxygen[i]/a.pool[i]
   B.ocean+=delta;B.salt+=salt;B.seaHeat+=heat;top+=heat;a.pool[i]=sea;a.saltMass[i]+=salt
  }
  // Free-troposphere relaxation against a prescribed external column.
  const sky=w.labClimate?15:13+[0,2,5,-6][w.preset]-.006*a.bed[i]-.48*(b.lat[i]-39)+2.35*(sun.length-12)
  const ambient=w.labClimate?.78:[.93,1.04,.58,.89][w.preset]*(1+.56*moisture)
  const mass=a.mass[i],add=(1-mass)*relax
  const bath=CA*(add*(add>0?sky:A)+dt*.14*mass*(sky-A))
  const exchange=w.sealed?0:ex*(saturation(sky)*ambient-a.q[i])
  a.mass[i]+=add;a.q[i]+=exchange;B.exchange+=exchange
  const cover=1-Math.exp(-a.cloud[i]*.53-(w.sealed?0:a.cirrus[i]*.37)),vegetation=w.feedback?clamp(a.f[i]*a.leaf[i]+(w.sealed?0:.38*clamp(a.pine[i]/500)+.28*clamp(a.shrub[i]/190)+.5*clamp(a.broad[i]/800)+.35*clamp(a.riparian[i]/520)+(w.diverse?.55*clamp(a.rootCanopy[i]):0))):0
  const albedo=.21+.53*a.snow[i]-.075*vegetation-.095*a.wetland[i]
  const sw=(w.labClimate?.54:.69)*sun.flux*(1-.61*cover)*dt*.0864
  const solarHeat=sw*(1-albedo),lw=dt*(6.85+.39*(T-10)-.19*(A-10)-2.7*cover)
  const geo=dt*basalInput(b,i),sensible=dt*.71*(T-A),conduction=dt*.29*(L-T)
  B.sun+=solarHeat;B.longwave+=lw;B.geo+=geo;B.bath+=bath;B.sensible+=sensible;B.conduction+=conduction;a.light[i]+=sw
  const sat=saturation(A)*a.mass[i],deficit=Math.max(0,1-a.q[i]/sat)
  const potential=clamp((T+3)/12)*(.22*sw+dt*.92)*(.17+deficit)
  const open=Math.min(a.pool[i],potential)
  const shallow=Math.min(a.soil[i],(potential-open)*(.42+.34*a.g[i]+.1*clamp(a.legume[i]/50))*(a.soil[i]/b.cap[i]))
  const uptake=Math.min(a.deep[i],(potential-open-shallow)*vegetation*clamp(a.deep[i]/100))
  const ev=open+shallow+uptake
  if(trace){
   trace.move('pool','q',open,a.pool[i]);trace.move('soil','q',shallow,a.soil[i]);trace.move('deep','q',uptake,a.deep[i])
  }
  a.pool[i]-=open;a.soil[i]-=shallow;a.deep[i]-=uptake;a.q[i]+=ev;B.evap+=ev;a.evap[i]+=ev
  B.open+=open;B.shallow+=shallow;B.uptake+=uptake
  const up=a.u[i]>0?(i%W?i-1:i):(i%W<W-1?i+1:i)
  const cond=Math.max(0,a.q[i]-sat*Math.exp(-.35-.00036*Math.max(0,a.bed[i]-a.bed[up]))) *cloudRate
  if(trace)trace.move('q','cloud',cond,a.q[i])
  a.q[i]-=cond;a.cloud[i]+=cond;B.cond+=cond
  const rain=Math.max(0,a.cloud[i]-.12)*rainRate
  a.cloud[i]-=rain;a.flow[i]+=rain;B.rain+=rain
  const snow=rain*clamp((1-A)/2)
  if(trace){
   trace.move('cloud','pool',rain-snow,a.cloud[i]+rain)
   trace.move('cloud','ice',snow,a.cloud[i]+snow)
  }
  B.snow+=snow;a.ice[i]+=snow;a.pool[i]+=rain-snow
  const melt=Math.min(a.ice[i],Math.max(0,T)*dt*1.6)
  if(trace)trace.move('ice','pool',melt,a.ice[i])
  a.ice[i]-=melt;a.pool[i]+=melt;B.melt+=melt
  const freeze=Math.min(a.pool[i],Math.max(0,-T-1.8*clamp(a.s[i]))*dt*1.5)
  if(trace)trace.move('pool','ice',freeze,a.pool[i])
  a.pool[i]-=freeze;a.ice[i]+=freeze;B.freeze+=freeze
  top+=solarHeat-lw-sensible+conduction-LV*(open+shallow)+LF*(freeze-melt)
  low+=geo-conduction-LV*uptake
  a.air[i]=(CA*mass*A+bath+sensible+LV*cond+LF*snow)/(CA*a.mass[i])
  const infil=Math.min(a.pool[i],Math.max(0,b.cap[i]-a.soil[i]),dt*(3+19*b.porous[i]+(w.feedback?6*a.organic[i]:0)))
  const sol=a.pool[i]?Math.min(.26,a.saltMass[i]/a.pool[i])*infil:0
  a.saltMass[i]-=sol;a.soilSalt[i]+=sol
  if(trace)trace.move('pool','soil',infil,a.pool[i])
  a.pool[i]-=infil;a.soil[i]+=infil;B.infil+=infil
  const perc=dt*.26*Math.max(0,a.soil[i]-.59*b.cap[i])
  const rise=Math.min(a.deep[i],Math.max(0,b.cap[i]-a.soil[i]),dt*.034*Math.max(0,a.deep[i]*.38-a.soil[i]))
  if(trace){
   trace.move('deep','soil',rise,a.deep[i]);trace.move('soil','deep',perc,a.soil[i]+rise)
  }
  a.soil[i]+=rise-perc;a.deep[i]+=perc-rise;B.perc+=perc;B.rise+=rise
  const recharge=dt*.069*Math.max(0,a.deep[i]-96)
  const capillary=dt*.018*Math.max(0,a.ground[i]*.65-a.deep[i])
  if(trace){
   trace.move('ground','deep',capillary,a.ground[i]);trace.move('deep','ground',recharge,a.deep[i]+capillary)
  }
  a.deep[i]+=capillary-recharge;a.ground[i]+=recharge-capillary;B.recharge+=recharge;B.capillary+=capillary
  const seep=dt*(b.site[i]===1?.06:b.site[i]===3?.035:.012)*Math.max(0,a.ground[i]-68*(.2+b.z[i]))
  if(trace)trace.move('ground','pool',seep,a.ground[i])
  a.ground[i]-=seep;a.pool[i]+=seep;B.seep+=seep
  const adv=CW*((rise+seep)*L-perc*T)
  a.temp[i]=(top+adv)/capacity(w,i);a.subT[i]=(low-adv)/lowerC(a,i)
  if(!w.sealed){
   layerMix(a,b,i,B,dt,sky)
   if(a.basinDepth[i]&&w.stratify&&a.pool[i]>0)mixWater10(w,i,B,dt)
  }
  const mineral=b.site[i]===2?.00217*dt:0
  a.soilSalt[i]+=mineral;B.salt+=mineral
  const sink=a.dust[i]*w.law.decay*dt,src=b.site[i]===4?.044*dt*(.28+a.m[i]):0
  a.dust[i]+=src-sink;B.source+=src;B.removed+=sink
  a.meanT[i]+=.5*dt*(T+a.temp[i])
  derived(w,i)
 }
}
function integrate(w){
 const it=physicsStages10(w)
 it.next()
}
function* physicsStages10(w,cpu){
 const {a,N}=w,prev=inventories(w)
 const B=Object.fromEntries('basinMix basinHeatFlux deepVolume layerHeat upperCond convected falling leak heatRock tideIn tideOut ocean exchange sun longwave bath geo seaHeat seaN sensible conduction salt source removed rain evap melt cfl cond snow freeze open shallow uptake infil rise perc seep recharge capillary eroded deposited exportMud limited throttled faces hydroCFL airSteps gross respired burnt fixed deposition leached'.split(' ').map(k=>[k,0]))
 const timing=w.timing={air:0,water:0,column:0,life:0}
 const buf=w.scratch??=Array.from({length:10},()=>new Float64Array(N))
 for(const k of ['evap','light','drain','flow','speed','meanT'])a[k].fill(0)
 const sub=B.steps=Math.max(w.sub,Math.ceil(1.2*DAY/(.66*w.dx))),dt=1/sub
 B.waterSteps=0
 w.trace=[]
 for(let step=0;step<sub;step++){
  const d=w.day+(step+.5)*dt
  let t=performance.now()
  airStep(w,B,buf,dt*DAY)
  timing.air+=performance.now()-t;t=performance.now()
  flowClock(w,B,buf,dt*DAY)
  timing.water+=performance.now()-t;t=performance.now()
  if(w.sealed||w.passive)vertical(w,B,dt,d)
  else if(cpu?.run)yield [B,dt,d]
  else merge10(B,stripe10(w,dt,d))
  timing.column+=performance.now()-t
  if(w.diagnostics){
   let land=0,ocean=0,n=0
   for(let i=0;i<N;i++)if(w.geo.water[i])ocean+=a.temp[i];else{land+=a.temp[i];n++}
   w.trace.push({time:(step+1)*24*dt,land:land/n,ocean:ocean/(N-n||1),flux:solar(w.geo.lat[N>>1],d+80).flux})
  }
 }
 const geoTime=performance.now()
 subsurface10(w,B,buf)
 timing.water+=performance.now()-geoTime
 const t=performance.now();biosphere(w,B);timing.life=performance.now()-t
 const end=inventories(w)
 const balance=(k,net)=>({before:prev[k],after:end[k],net,error:end[k]-prev[k]-net})
 w.ledger={...B,before:prev.dust,after:end.dust,residual:end.dust-prev.dust-B.source+B.removed,
 water:balance('water',B.ocean+B.exchange),energy:balance('energy',B.sun-B.longwave+B.bath+B.geo+B.seaHeat+LV*B.exchange),
 carbon:balance('carbon',B.gross-B.respired-B.burnt),nitrogen:balance('nitrogen',B.fixed+B.deposition+B.seaN-B.leached),mud:balance('mud',-B.exportMud),saltBudget:balance('salt',B.salt)}
}
