'use strict'
const DAY=86400,YEAR=365,CW=.004186,CA=5,LV=2.45,LF=.334,DEG=Math.PI/180
const saturation=T=>14*Math.exp(17.27*T/(237.3+T))
const capacity=(w,i)=>(w.flatHeat?3:w.geo.thermal[i])+CW*(w.a.pool[i]+w.a.soil[i])
const lowerC=(a,i)=>4+CW*(a.deep[i]+a.ground[i])
function solar(latitude,d){
 const lat=latitude*DEG,dec=Math.asin(Math.sin(23.44*DEG)*Math.sin(TAU*(d-80)/YEAR))
 const p=Math.sin(lat)*Math.sin(dec),q=Math.cos(lat)*Math.cos(dec)
 return {length:24/Math.PI*Math.acos(clamp(-p/q,-1,1)),flux:1361*Math.max(0,p-q*Math.cos(d*TAU))}
}
const faceFlux=(x,y,u,D,dx,seconds)=>seconds/dx*((u>=0?x:y)*u+D*(x-y)/dx)
function rotateWind(u,v,f,drag,seconds){
 const a=1+drag*seconds,b=f*seconds,r=1/(a*a+b*b)
 return [(a*u-b*v)*r,(a*v+b*u)*r]
}
// Damped reduced-pressure layer on a Cartesian grid. East and south face velocities.
function airStep(w,B,buf,seconds){
 if(w.a.upperMass&&!w.sealed){
  const a=w.a
  const upper={mass:a.upperMass,air:a.upperT,q:a.upperQ,cloud:a.cirrus,u:a.upperU,v:a.upperV,pressure:a.upperP,f:a.f,bed:a.bed}
  evolveLayer(w,B,buf,seconds,upper,true)
 }
 evolveLayer(w,B,buf,seconds,w.a,false)
}
function evolveLayer(w,B,buf,seconds,a,aloft){
 const {W,N,geo:b,dx}=w,D=aloft?1050:600
 let max=0
 for(let i=0;i<N;i++){
  a.pressure[i]=.012*(1.44*(a.mass[i]-1)-.062*(a.air[i]+.006*a.bed[i]-(aloft?0:12)))
 }
 for(let i=0;i<N;i++){
  const R=(i+1)%W?i+1:i,S=i+W<N?i+W:i
  const g=seconds/(.012*dx)
  const [u,v]=rotateWind(a.u[i]+g*(a.pressure[i]-a.pressure[R]),a.v[i]+g*(a.pressure[i]-a.pressure[S]),
   .00014584*Math.sin(b.lat[i]*DEG),aloft?.000018:(.6+.85*a.f[i]+.8*b.ridge[i])/22000,seconds)
  a.u[i]=R===i?0:u;a.v[i]=S===i?0:v
  max=Math.max(max,Math.abs(a.u[i]),Math.abs(a.v[i]))
 }
 const limit=4*(max+D/dx)*seconds/dx,n=Math.max(1,Math.ceil(limit/.88)),dt=seconds/n
 if(n>128)throw Error('大气输运步长过小')
 B.airSteps+=n;B.cfl=Math.max(B.cfl,limit/n)
 const core=engines10.get(w)?.wasm,source=a
 if(core)a=core.begin(source)
 const [dm,dq,dc,dh,du,dv]=core?core.buf:buf
 for(let pass=0;pass<n;pass++){
  dm.fill(0);dq.fill(0);dc.fill(0);dh.fill(0);du.fill(0);dv.fill(0)
  for(let i=0;i<N;i++)for(let k=0;k<2;k++){
   const j=k?i+W:i+1
   if(j>=N||(!k&&j%W===0))continue
   const u=k?a.v[i]:a.u[i]
   const m=faceFlux(a.mass[i],a.mass[j],u,D,dx,dt)
   const h=faceFlux(a.air[i]*a.mass[i],a.air[j]*a.mass[j],u,D,dx,dt)
   const q=faceFlux(a.q[i],a.q[j],u,D,dx,dt)
   const c=faceFlux(a.cloud[i],a.cloud[j],u,D,dx,dt)
   const pu=faceFlux(a.u[i]*a.mass[i],a.u[j]*a.mass[j],u,D,dx,dt)
   const pv=faceFlux(a.v[i]*a.mass[i],a.v[j]*a.mass[j],u,D,dx,dt)
   du[i]-=pu;du[j]+=pu;dv[i]-=pv;dv[j]+=pv
   dm[i]-=m;dm[j]+=m;dh[i]-=h;dh[j]+=h
   dq[i]-=q;dq[j]+=q;dc[i]-=c;dc[j]+=c
  }
  if(core){core.f();continue}
  for(let i=0;i<N;i++){
   const m=a.mass[i]+dm[i]
   a.u[i]=(a.u[i]*a.mass[i]+du[i])/m
   a.v[i]=(a.v[i]*a.mass[i]+dv[i])/m
   a.air[i]=(a.air[i]*a.mass[i]+dh[i])/m;a.mass[i]=m
   a.q[i]+=dq[i];a.cloud[i]+=dc[i]
  }
 }
 if(core)core.end(source)
}
const manning=(depth,drop,n,dx)=>depth>0&&drop>0?Math.cbrt(depth*depth)*Math.sqrt(drop/dx)/n:0
const darcy=(K,H,drop,dx,seconds)=>1000*K*H*drop*seconds/(dx*dx)
function stripSpeed(d,delta,areaFraction,rough,dx){
 const inset=areaFraction<1?Math.min(d,.85*areaFraction):0
 return areaFraction===1?manning(d,delta,rough,dx):(
  inset*manning(inset/areaFraction,delta,.037,dx)+(d-inset)*manning(d-inset,delta,rough,dx))/d
}
// Optional full-grid subcycling over the SAME physical interval. No state is changed by the estimate.
// Check all downhill faces, since bank and channel depths can differ at a given head drop.
function flowClock(w,B,buf,seconds){
 if(!w.adaptiveFlow){waterStep(w,B,buf,seconds);B.waterSteps++;return}
 const {W,N,a,geo:b,dx}=w
 let left=seconds,cycles=0
 while(left>1e-8){
  let peak=0
  for(let i=0;i<N;i++)if(a.pool[i]>0){
   const depth=a.pool[i]*.001,z=a.bed[i]+depth
   let speed=0
   for(let k=0;k<4;k++){
    if(!k&&i%W===0||k===1&&(i+1)%W===0)continue
    const j=k===0?i-1:k===1?i+1:k===2?i-W:i+W
    if(j<0||j>=N)continue
    const delta=z-(a.bed[j]+a.pool[j]*.001)
    if(delta<=0)continue
    const d=Math.min(depth,delta+a.pool[j]*.001)
    speed=Math.max(speed,stripSpeed(d,delta,w.channels&&b.channel[i]===1?.035:1,.04+.06*a.g[i]+.12*a.f[i],dx))
   }
   peak=Math.max(peak,speed)
  }
  check(Number.isFinite(peak)&&++cycles<=96,'水动力子循环超限')
  const dt=peak?Math.min(left,.22*dx/peak):left
  waterStep(w,B,buf,dt);B.waterSteps++;left-=dt
 }
}
function waterStep(w,B,buf,seconds){
 const {W,N,a,geo:b,dx}=w,dt=seconds/DAY
 const [dw,ds,dh,dg,dl,dd,dm,dn,ox]=buf
 for(const x of buf)x.fill(0)
 const now=buf[9]||new Float64Array(N)
 for(let i=0;i<N;i++){
  const areaFraction=w.channels&&b.channel[i]===1?.035:1
  const depth=a.pool[i]*.001,z=a.bed[i]+depth,rough=.04+.06*a.g[i]+.12*a.f[i]
  const head=a.bed[i]-1.8+a.ground[i]/180
  for(let k=0;k<4;k++){
   if(k===0&&!(i%W)||k===1&&!((i+1)%W))continue
   const j=k===0?i-1:k===1?i+1:k===2?i-W:i+W
   if(j<0||j>=N)continue
   const delta=z-(a.bed[j]+a.pool[j]*.001)
   if(delta>0&&depth>0){
    const d=Math.min(depth,delta+a.pool[j]*.001)
    // Parallel strips have equal bed slope, floodplain conveyance starts at bankfull.
    const speed=stripSpeed(d,delta,areaFraction,rough,dx)
    const request=1000*d*speed*seconds/dx
    // Symmetric face ceiling prevents overshooting either a wet equilibrium or a dry bank.
    const flow=Math.min(request,.24*Math.min(a.pool[i],delta*1000))
    if(flow<request){B.limited++;B.throttled+=request-flow}
    B.faces++;B.hydroCFL=Math.max(B.hydroCFL,speed*seconds/dx)
    const fraction=flow/a.pool[i],salt=Math.min(.26*flow,fraction*a.saltMass[i]),heat=flow*CW*a.temp[i],sand=fraction*a.sediment[i]
    const mineral=flow*a.dust[i]/(a.pool[i]+a.soil[i])
    const nutrient=fraction*a.waterN[i],oxygen=fraction*a.oxygen[i]
    dn[i]-=nutrient;dn[j]+=nutrient;ox[i]-=oxygen;ox[j]+=oxygen
    dw[i]-=flow;dw[j]+=flow;ds[i]-=salt;ds[j]+=salt;dh[i]-=heat;dh[j]+=heat
    dm[i]-=sand;dm[j]+=sand;dd[i]-=mineral;dd[j]+=mineral
    now[i]=Math.max(now[i],fraction*dx/seconds);a.speed[i]=Math.max(a.speed[i],fraction*dx/seconds);a.drain[i]+=flow
    if(b.water[i]!==b.water[j]){if(b.water[i])B.tideIn+=flow;else B.tideOut+=flow}
   }
   const gradient=head-(a.bed[j]-1.8+a.ground[j]/180)
   if(gradient>0){
    const flux=Math.min(.23*a.ground[i],darcy(.00002+.00012*(b.porous[i]+b.porous[j]),a.ground[i]/180,gradient,dx,seconds))
    const heat=flux*CW*a.subT[i]
    dg[i]-=flux;dg[j]+=flux;dl[i]-=heat;dl[j]+=heat
   }
  }
 }
 for(let i=0;i<N;i++){
  let h=capacity(w,i)*a.temp[i]+dh[i],low=lowerC(a,i)*a.subT[i]+dl[i]
  a.waterN[i]+=dn[i];a.oxygen[i]+=ox[i]
  a.pool[i]+=dw[i];a.saltMass[i]+=ds[i];a.ground[i]+=dg[i];a.sediment[i]+=dm[i];a.dust[i]+=dd[i]
  a.temp[i]=h/capacity(w,i);a.subT[i]=low/lowerC(a,i)
  // Finite erodible veneer. Net bed elevation is part of the next hydraulic head.
  if(!b.water[i]){
   const entrain=Math.min(Math.max(0,1500*(a.bed[i]+.4-b.z[i]*1800)),.0006*dt*sq(now[i])*(1-.7*a.f[i])*(1-.6*a.g[i]))
   const settle=a.sediment[i]*(1-Math.exp(-dt*.09/Math.max(.001,a.pool[i]*.001)))
   a.sediment[i]+=entrain-settle;a.bed[i]+=(settle-entrain)/1500
   B.eroded+=entrain;B.deposited+=settle
  }else{
   B.exportMud+=a.sediment[i];a.sediment[i]=0
  }
 }
}
