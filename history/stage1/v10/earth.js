'use strict'
// Reduced two-slab regional model. Dry mass is normalised by the SAME reference in both layers.
const flora=[
 {key:'pine',cn:34,opt:10,span:19,depth:.78,capacity:840,eff:.29,turn:.00043,salt:.23,wet:44,shade:.45},
 {key:'shrub',cn:27,opt:21,span:21,depth:.51,capacity:190,eff:.39,turn:.0015,salt:.57,wet:65,shade:.68},
 {key:'reed',cn:21,opt:19,span:16,depth:.18,capacity:155,eff:.53,turn:.004,salt:.72,wet:550,shade:.9}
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
 a.fish[i]=a.pool[i]>60&&a.s[i]<.5?.08*a.grazer[i]:0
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
// Non-interactive replay of an actual parent cell. Disaggregate its extensive water,
// downscale bed slopes, accept measured rain, close the four sides. Never add to parent inventory.
function nestedPatch(w,i,n=8,hours=6){
 check(inRange(n,2,32)&&inRange(hours,1,48)&&inRange(i,0,w.N-1))
 const N=n*n,dx=w.dx/n,area=dx*dx,[l,r,t,b]=w.near(i),a=w.a
 const h=new Float64Array(N).fill(a.pool[i]),z=h.slice(),dh=h.slice()
 for(let j=0;j<N;j++)z[j]=a.bed[i]+((j%n+.5)/n-.5)*(a.bed[r]-a.bed[l])/2+((Math.floor(j/n)+.5)/n-.5)*(a.bed[b]-a.bed[t])/2
 const initial=sum(h)*area,steps=Math.ceil(hours*3600/Math.min(120,dx/8)),dt=hours*3600/steps
 for(let u=0;u<steps;u++){
  dh.fill(0)
  for(let j=0;j<N;j++)for(let side=0;side<4;side++){
   const k=side===0?j-n:side===1?j+n:side===2?j-1:j+1
   if(k<0||k>=N||(side===2&&!(j%n))||(side===3&&!((j+1)%n)))continue
   const drop=z[j]-z[k]+(h[j]-h[k])*.001
   if(drop<=0)continue
   const q=Math.min(.24*h[j],240*drop,h[j]*dt/dx*manning(h[j]*.001,drop,.04+.06*a.g[i]+.12*a.f[i],dx))
   dh[j]-=q;dh[k]+=q
  }
  for(let j=0;j<N;j++)h[j]+=dh[j]+a.flow[i]*hours/(24*steps)
 }
 const expected=initial+a.flow[i]*hours/24*w.area
 return {day:w.day,i,n,dx,h,z,hours,initial,expected,residual:sum(h)*area-expected}
}
