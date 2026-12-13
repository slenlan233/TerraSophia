'use strict'
// Each horizontal cell represents 20 km x 20 km. All fluxes below are integrated over dt.
const LV=2.45,LF=.334,CA=5
const saturation=T=>14*Math.exp(17.27*T/(237.3+T))
const capacity=(w,i)=>w.flatHeat?3:w.geo.thermal[i]
function initialColumn(w,i,m,r){
 const a=w.a,b=w.geo,sea=b.water[i],ch=b.channel[i]
 b.cap[i]=52+45*b.porous[i]
 b.thermal[i]=sea?23:ch===3?12:2.1+1.3*b.porous[i]
 a.temp[i]=10-10*b.z[i]-7*b.lat[i]+[0,3,7,-5][w.preset]
 a.air[i]=a.temp[i];a.q[i]=saturation(a.air[i])*(.49+.38*m)
 a.soil[i]=m*b.cap[i];a.deep[i]=180*m;a.ground[i]=275*m
 a.pool[i]=sea?400:ch===3?480:ch===1?62:0
 a.ice[i]=Math.max(0,-a.temp[i]*1.5)
 a.saltMass[i]=(sea?1:b.seaDist[i]<.04?.11:.003)*(5+a.pool[i]+a.soil[i])
 a.n[i]=.39+.38*r();a.organic[i]=.2+.43*r();a.hardy[i]=.18+.54*r()
 if(!sea){a.f[i]=r()*.36*m;a.g[i]=(.24+.55*r())*m;a.leaf[i]=.18;a.dust[i]=b.site[i]===4?.6:0}
 derived(w,i)
}
function derived(w,i){
 const a=w.a
 a.m[i]=a.soil[i]/w.geo.cap[i];a.aquifer[i]=a.ground[i]/300
 a.snow[i]=1-Math.exp(-a.ice[i]/12);a.vapor[i]=a.q[i]/50
 a.s[i]=a.saltMass[i]/(5+a.pool[i]+a.soil[i])
 a.humid[i]=clamp(a.q[i]/saturation(a.air[i]))
 a.wetland[i]=a.pool[i]/(a.pool[i]+24)
 a.flood[i]=+(a.pool[i]>45)
}
function inventories(w){
 const a=w.a
 let water=0,energy=0,salt=0,dust=0
 for(let i=0;i<w.N;i++){
  water+=a.q[i]+a.cloud[i]+a.ice[i]+a.pool[i]+a.soil[i]+a.deep[i]+a.ground[i]
  energy+=capacity(w,i)*a.temp[i]+CA*a.air[i]+LV*a.q[i]-LF*a.ice[i]
  salt+=a.saltMass[i];dust+=a.dust[i]
 }
 return {water,energy,salt,dust}
}
function heatFlux(a,b,dt){return .095*dt*(a-b)}
function forcing(w,d){
 const year=TAU*(d-22)/96,phase=TAU*d/509,theta=.45*year+.68*Math.sin(TAU*d/33)
 const tide=.119+.066*Math.sin(TAU*d/w.law.period+w.law.phase)+(w.mode?.017*Math.cos(TAU*d/29):0)
 const n=Math.floor(d/4),v=d/4-n,front=j=>hash(w.seed+Math.imul(j,98317))/4294967296-.5
 return {sun:Math.sin(year),slow:Math.sin(phase),tide,wind:.57+.58*Math.cos(theta),south:.62*Math.sin(theta),front:(1-v)*front(n)+v*front(n+1)}
}
function integrate(w){
 const {W,N,a,geo:b,sub}=w,dt=1/sub,prev=inventories(w)
 const B={tideIn:0,tideOut:0,ocean:0,exchange:0,sun:0,longwave:0,bath:0,geo:0,salt:0,source:0,removed:0,rain:0,evap:0,melt:0,cfl:0}
 const buf=Array.from({length:7},()=>new Float64Array(N))
 for(const k of ['evap','light','drain','flow'])a[k].fill(0)
 for(let step=0;step<sub;step++){
  const hour=(step+.5)*dt,d=w.day+hour,h=forcing(w,d)
  const wave=Float64Array.from({length:W},(_,x)=>Math.sin(TAU*(x/W*1.6-d/19)))
  const cross=Float64Array.from({length:w.H},(_,y)=>Math.cos(TAU*(y/w.H+d/27)))
  const lightFactor=1-.88*Math.sin(TAU*hour)
  for(let i=0;i<N;i++){
   const pressure=.52*wave[i%W]+.37*cross[Math.floor(i/W)]-.042*(a.air[i]-12)-.014*a.q[i]
   a.pressure[i]+=dt*.63*(pressure-a.pressure[i])
  }
  // Upwind fluxes per donor, no losses on reflected edges. Diffusive face exchanges use old state.
  const [dq,dc,dh,dw,ds,dg,dd]=buf
  for(const ar of buf)ar.fill(0)
  for(let i=0;i<N;i++){
   const x=i%W,L=x?i-1:i,R=x<W-1?i+1:i,U=i<W?i:i-W,D=i+W<N?i+W:i
   const u=a.u[i]=h.wind+.35*b.wx[i]+1.25*(a.pressure[L]-a.pressure[R])
   const v=a.v[i]=h.south+1.25*(a.pressure[U]-a.pressure[D])
   const ratio=Math.min(.78/(Math.abs(u)+Math.abs(v)+1e-9),.47*dt)
   B.cfl=Math.max(B.cfl,ratio*(Math.abs(u)+Math.abs(v)))
   const z=b.z[i]*1800+a.pool[i]*.001
   for(let dir=0;dir<4;dir++){
    const j=dir===0?L:dir===1?R:dir===2?U:D
    if(j===i)continue
    const adv=Math.max(0,dir===0?-u:dir===1?u:dir===2?-v:v)*ratio
    const q=(adv+.016*dt)*a.q[i],cloud=(adv+.016*dt)*a.cloud[i]
    dq[i]-=q;dq[j]+=q;dc[i]-=cloud;dc[j]+=cloud
    if(j>i){
     const heat=heatFlux(a.air[i],a.air[j],dt)
     dh[i]-=heat;dh[j]+=heat
    }
    const slope=Math.max(0,z-1800*b.z[j]-.001*a.pool[j])
    const tidal=b.water[i]!==b.water[j]&&b.z[i]<.001&&b.z[j]<.001
    const runoff=tidal?dt*.22*Math.min(a.pool[i],slope*1000):dt*.23*Math.min(1,Math.sqrt(slope/35))*a.pool[i]*a.pool[i]/(6+a.pool[i])/(1+.56*a.g[i]+.55*a.f[i])
    if(tidal){if(b.water[i])B.tideIn+=runoff;else B.tideOut+=runoff}
    const salt=runoff*a.s[i]
    dw[i]-=runoff;dw[j]+=runoff;ds[i]-=salt;ds[j]+=salt;a.drain[i]+=runoff
    const gw=dt*Math.min(.045*a.ground[i],(.002+.009*b.porous[i])*Math.max(0,a.ground[i]-a.ground[j]+85*(b.z[i]-b.z[j])))
    dg[i]-=gw;dg[j]+=gw
    const mineral=a.dust[i]*(w.law.diff*dt*.25+runoff/(12+a.pool[i]+a.soil[i])*.58)
    dd[i]-=mineral;dd[j]+=mineral
   }
  }
  for(let i=0;i<N;i++){
   a.q[i]+=dq[i];a.cloud[i]+=dc[i];a.air[i]+=dh[i]/CA
   a.pool[i]+=dw[i];a.saltMass[i]+=ds[i];a.ground[i]+=dg[i]
   const sink=a.dust[i]*w.law.decay*dt,src=b.site[i]===4?.044*dt*(.28+a.m[i]):0
   a.dust[i]+=dd[i]+src-sink;B.source+=src;B.removed+=sink
   if(b.water[i]){
    const sea=320+h.tide*700+18*a.u[i],delta=sea-a.pool[i]
    const salt=delta>0?delta:delta*a.saltMass[i]/(5+a.pool[i]+a.soil[i])
    B.ocean+=delta;B.salt+=salt;a.pool[i]=sea;a.saltMass[i]+=salt
   }
   const T=a.temp[i],A=a.air[i],C=capacity(w,i)
   const skyT=12+[0,2,6,-8][w.preset]-11*b.z[i]-6*b.lat[i]+h.slow*1.7+4*h.front
   const ambient=.88+[0,.16,-.23,.04][w.preset]+.23*h.front+.085*wave[i%W]
   const exchange=w.sealed?0:.22*dt*(saturation(skyT+5*h.sun+4.2+3*b.z[i])*ambient-a.q[i])
   a.q[i]+=exchange;B.exchange+=exchange
   const cover=1-Math.exp(-a.cloud[i]*.53)
   const vegetation=w.feedback?a.f[i]*a.leaf[i]:0
   const albedo=.21+.53*a.snow[i]-.075*vegetation-.095*a.wetland[i]
   const sw=(16+10*h.sun+1.5*h.slow-4*b.lat[i])*lightFactor*(1-.61*cover)*dt
   const solar=sw*(1-albedo),lw=dt*(7.9+.35*(T-10)-.15*(A-10)-2.7*cover)
   const bath=dt*.39*(skyT-A),geo=dt*(.009+.225*b.heat[i]),sensible=dt*.62*(T-A)
   B.sun+=solar;B.longwave+=lw;B.geo+=geo;B.bath+=bath;a.light[i]+=sw
   const sat=saturation(A),deficit=Math.max(0,1-a.q[i]/sat)
   const potential=clamp((T+3)/12)*(.22*sw+dt*.92)*(.17+deficit)
   const open=Math.min(a.pool[i],potential)
   const shallow=Math.min(a.soil[i],(potential-open)*(.42+.34*a.g[i])*(a.soil[i]/b.cap[i]))
   const uptake=Math.min(a.deep[i],(potential-open-shallow)*vegetation*clamp(a.deep[i]/100))
   const ev=open+shallow+uptake
   a.pool[i]-=open;a.soil[i]-=shallow;a.deep[i]-=uptake;a.q[i]+=ev;B.evap+=ev;a.evap[i]+=ev
   const up=a.u[i]>0?(i%W?i-1:i):(i%W<W-1?i+1:i)
   const cond=Math.max(0,a.q[i]-sat*(1-.48*Math.max(0,b.z[i]-b.z[up])))*(1-Math.exp(-2.6*dt))
   a.q[i]-=cond;a.cloud[i]+=cond
   const rain=Math.max(0,a.cloud[i]-.12)*(1-Math.exp(-1.26*dt))
   a.cloud[i]-=rain;a.flow[i]+=rain;B.rain+=rain
   const snow=rain*clamp((1-A)/2)
   a.ice[i]+=snow;a.pool[i]+=rain-snow
   const melt=Math.min(a.ice[i],Math.max(0,T)*dt*1.6)
   a.ice[i]-=melt;a.pool[i]+=melt;B.melt+=melt
   a.temp[i]+=(solar-lw+geo-sensible-LV*ev-LF*melt)/C
   a.air[i]+=(bath+sensible+LV*cond+LF*snow)/CA
   const infil=Math.min(a.pool[i],Math.max(0,b.cap[i]-a.soil[i]),dt*(3+19*b.porous[i]+(w.feedback?6*a.organic[i]:0)))
   a.pool[i]-=infil;a.soil[i]+=infil
   const perc=dt*.26*Math.max(0,a.soil[i]-.59*b.cap[i])
   const rise=Math.min(a.deep[i],dt*.034*Math.max(0,a.deep[i]*.38-a.soil[i]))
   a.soil[i]+=rise-perc;a.deep[i]+=perc-rise
   const recharge=dt*.069*Math.max(0,a.deep[i]-96)
   const capillary=dt*.018*Math.max(0,a.ground[i]*.65-a.deep[i])
   a.deep[i]+=capillary-recharge;a.ground[i]+=recharge-capillary
   const seep=dt*(b.site[i]===1?.06:b.site[i]===3?.035:.012)*Math.max(0,a.ground[i]-68*(.2+b.z[i]))
   a.ground[i]-=seep;a.pool[i]+=seep
   const mineral=b.site[i]===2?.062*dt:0
   a.saltMass[i]+=mineral;B.salt+=mineral
   derived(w,i)
  }
 }
 biosphere(w)
 const end=inventories(w)
 const balance=(k,net)=>({before:prev[k],after:end[k],net,error:end[k]-prev[k]-net})
 w.ledger={...B,before:prev.dust,after:end.dust,residual:end.dust-prev.dust-B.source+B.removed,
 water:balance('water',B.ocean+B.exchange),energy:balance('energy',B.sun-B.longwave+B.bath+B.geo+LV*B.exchange),saltBudget:balance('salt',B.salt)}
}
