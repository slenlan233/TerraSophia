'use strict'
// Reduced two-slab regional model. Dry mass is normalised by the SAME reference in both layers.
const flora=[
 {key:'pine',cn:34,opt:10,span:19,depth:.78,capacity:840,eff:.29,turn:.00043,salt:.23,wet:44,shade:.45},
 {key:'shrub',cn:27,opt:21,span:21,depth:.51,capacity:190,eff:.39,turn:.0015,salt:.57,wet:65,shade:.68},
 {key:'reed',cn:21,opt:19,span:16,depth:.18,capacity:155,eff:.53,turn:.004,salt:.72,wet:550,shade:.9,marsh:true},
 {key:'alpine',cn:28,opt:8,span:13,depth:.31,capacity:86,eff:.31,turn:.0028,salt:.28,wet:43,shade:.82,dispersal:.23},
 {key:'broad',cn:33,opt:25,span:17,depth:.68,capacity:1070,eff:.47,turn:.00058,salt:.18,wet:55,shade:.36,dispersal:.016},
 {key:'riparian',cn:30,opt:18,span:18,depth:.82,capacity:680,eff:.38,turn:.00075,salt:.44,wet:670,shade:.64,marsh:true,dispersal:.17},
 {key:'annual',cn:20,opt:23,span:14,depth:.12,capacity:85,eff:.77,turn:.009,salt:.35,wet:33,shade:.95,seed:true,dispersal:.06}
]
function initLayers(w,i,life){
 const a=w.a,b=w.geo
 a.upperMass[i]=1;a.upperT[i]=a.air[i]-12;a.upperQ[i]=a.q[i]*.36
 a.rockWater[i]=300+230*b.porous[i];a.rockT[i]=a.subT[i]+.8
 if(!life)return
 if(!b.water[i]){
  a.pine[i]=b.ridge[i]>.19?36*a.g[i]:0
  a.shrub[i]=b.porous[i]<.6?21*a.g[i]:0
  a.reed[i]=a.pool[i]>1?4:0
 }
 const V=a.pool[i]
 if(b.water[i]||b.channel[i]===3){
  const D=a.basinDepth[i]=b.water[i]?6500:1300+2500*b.porous[i]
  a.basinHeat[i]=D*CW*(a.subT[i]-.7)
  a.basinN[i]=D*.001;a.basinO[i]=D*.008
  a.basinSalt[i]=D*(V?a.saltMass[i]/V:0)
 }
 if(!b.water[i]){
  const patch=hash(w.seed^i^5123)/4294967296
  a.alpine[i]=b.ridge[i]>.42?6*a.g[i]:0
  a.broad[i]=b.porous[i]>.38?28*a.f[i]:0
  a.riparian[i]=b.bank[i]?16*a.g[i]:0
  a.seedBank[i]=patch>.25?.65*a.g[i]:0
  a.pollinator[i]=a.herb[i]*.003
 }
 a.fish[i]=a.pool[i]>60&&a.s[i]<.5?.08*a.grazer[i]:0
 a.pike[i]=a.fish[i]*.045
}
function layerMix(a,b,i,B,dt,sky){
 // Exchange equal masses. Instability strengthens mixing; a dry lapse offset models ascent work.
 const m=a.mass[i],n=a.upperMass[i],da=a.air[i]-a.upperT[i]-12
 const lift=clamp((da+1.5)/7),mix=(1-Math.exp(-dt*(.19+2.3*lift)))*m*n/(m+n)
 const heat=mix*da,water=mix*(a.q[i]/m-a.upperQ[i]/n)
 B.layerHeat+=CA*heat
 const du=mix*(a.u[i]-a.upperU[i]),dv=mix*(a.v[i]-a.upperV[i])
 a.u[i]-=du/m;a.upperU[i]+=du/n;a.v[i]-=dv/m;a.upperV[i]+=dv/n
 a.air[i]-=heat/m;a.upperT[i]+=heat/n
 a.q[i]-=water;a.upperQ[i]+=water;B.convected+=water
 const add=(1-n)*(1-Math.exp(-dt)),T=a.upperT[i],bath=add*(add>0?sky-12:T)+.21*dt*n*(sky-12-T)
 B.bath+=CA*bath;a.upperMass[i]+=add;a.upperT[i]=(n*T+bath)/(n+add)
 const cond=Math.max(0,a.upperQ[i]-.8*saturation(a.upperT[i])*(n+add))*(1-Math.exp(-dt*4))
 a.upperT[i]+=LV*cond/(CA*(n+add));a.upperQ[i]-=cond;a.cirrus[i]+=cond;B.cond+=cond;B.upperCond+=cond
 const fall=a.cirrus[i]*(1-Math.exp(-1.65*dt))
 a.cirrus[i]-=fall;a.cloud[i]+=fall;B.falling+=fall
 // Leakage between unconfined and deeper stores; heads share a local datum.
 const gradient=a.ground[i]/180-a.rockWater[i]/480
 const leak=clamp(dt*(.024+.34*sq(b.porous[i]))*gradient,-a.rockWater[i],a.ground[i])
 const L=a.subT[i],R=a.rockT[i],H=CW*leak*(leak>0?L:R)+dt*.016*(L-R)
 const low=lowerC(a,i)*L-H,rock=(12+CW*a.rockWater[i])*R+H
 a.ground[i]-=leak;a.rockWater[i]+=leak;B.leak+=leak;B.heatRock+=H
 a.subT[i]=low/lowerC(a,i);a.rockT[i]=rock/(12+CW*a.rockWater[i])
}
// Finite-volume child. Freeze the parent and optional adjacent boundary conditions.
// Position and grid spacing use the same parent footprint at every refinement.
function nestedPatch(w,i,n=8,hours=6,open=false){
 check(inRange(n,2,32)&&inRange(hours,1,48)&&inRange(i,0,w.N-1))
 const N=n*n,dx=w.dx/n,area=dx*dx,[l,r,t,b]=w.near(i),a=w.a
 const h=new Float64Array(N).fill(a.pool[i]),z=h.slice(),dh=h.slice()
 for(let j=0;j<N;j++)z[j]=a.bed[i]+((j%n+.5)/n-.5)*(a.bed[r]-a.bed[l])/2+((Math.floor(j/n)+.5)/n-.5)*(a.bed[b]-a.bed[t])/2
 const state=[h,...['saltMass','waterN'].map(k=>new Float64Array(N).fill(a[k][i])),new Float64Array(N).fill(CW*a.temp[i]*h[0])]
 const delta=[dh,...state.slice(1).map(()=>new Float64Array(N))]
 const totals=()=>state.map(row=>sum(row)*area)
 const start=totals(),incoming=[0,0,0,0],outgoing=incoming.slice(),edges=[t,b,l,r]
 const initial=start[0],steps=Math.ceil(hours*3600/Math.min(120,dx/8)),dt=hours*3600/steps
 const rain=a.flow[i]*hours/(24*steps),rough=.04+.06*a.g[i]+.12*a.f[i]
 const border=edges.map(k=>[a.pool[k],a.saltMass[k],a.waterN[k],CW*a.temp[k]*a.pool[k]])
 for(let u=0;u<steps;u++){
  for(const row of delta)row.fill(0)
  for(let j=0;j<N;j++)for(let side=0;side<4;side++){
   const k=side===0?j-n:side===1?j+n:side===2?j-1:j+1
   const edge=k<0||k>=N||(side===2&&!(j%n))||(side===3&&!((j+1)%n))
   if(edge&&(!open||edges[side]===i))continue
   const ghost=border[side]
   const drop=edge?(a.bed[i]-a.bed[edges[side]])/n+(h[j]-ghost[0])*.001:z[j]-z[k]+(h[j]-h[k])*.001
   if(!edge&&drop<=0||drop===0)continue
   const back=drop<0,src=back?ghost[0]:h[j]
   if(src<=0)continue
   const fraction=Math.min(.24,240*Math.abs(drop)/src,dt/dx*manning(src*.001,Math.abs(drop),rough,dx))
   for(let c=0;c<4;c++){
    const amount=fraction*(back?ghost[c]:state[c][j])
    delta[c][j]+=back?amount:-amount
    if(edge)(back?incoming:outgoing)[c]+=amount*area
    else delta[c][k]+=amount
   }
  }
  for(let c=0;c<4;c++)for(let j=0;j<N;j++)state[c][j]+=delta[c][j]
  for(let j=0;j<N;j++){h[j]+=rain;state[3][j]+=rain*CW*a.air[i]}
 }
 const inputs=[rain*steps*w.area,0,0,rain*steps*w.area*CW*a.air[i]]
 const budget=totals().map((end,c)=>{
  const expected=start[c]+inputs[c]+incoming[c]-outgoing[c]
  return {start:start[c],input:inputs[c],in:incoming[c],out:outgoing[c],end,expected,residual:end-expected}
 })
 return {day:w.day,i,n,dx,h,z,hours,initial,open,budget,salt:state[1],nitrogen:state[2],heat:state[3],expected:budget[0].expected,residual:budget[0].residual}
}
