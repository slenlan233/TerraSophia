'use strict'
function biosphere(w){
 const {a,geo:b,N}=w,shock=hash(w.seed^Math.imul(w.day+1,34117))
 const grass=a.g.slice(),wood=a.f.slice(),flame=a.fire.slice()
 for(const i of w.land){
  const T=a.temp[i],m=a.m[i],g=grass[i],f=wood[i],p=a.hardy[i],water=clamp((a.deep[i]/180+m)/2)
  const ns=w.near(i),avg=ar=>(ar[ns[0]]+ar[ns[1]]+ar[ns[2]]+ar[ns[3]])*.25
  const flags=w.flags(i)
  a.degree[i]=.91*a.degree[i]+Math.max(0,T-5)
  const bud=clamp((a.degree[i]-22)/58)*clamp((a.light[i]-2)/8)*clamp(5*water)
  a.leaf[i]+=(bud-a.leaf[i])*(bud>a.leaf[i]?.28:.12)
  const risk=w.risk(i),burn=flame[i]>0&&risk>.01&&a.flow[i]<5
  const lightning=.00062*clamp(a.cloud[i]/2)*clamp((T-14)/12)
  const spread=avg(flame)*.71+flame[ns[a.u[i]>0?0:1]]*.33+flame[ns[a.v[i]>0?2:3]]*.23
  a.fire[i]=burn?flame[i]-1:!flame[i]&&hash(i^shock)/4294967296<risk*(spread+lightning)?2:0
  const light=1-Math.exp(-a.light[i]/9),warm=clamp((T+3)/16)*clamp((44-T)/17)
  const stress=clamp((.27-water)*3)+clamp(a.s[i])*.72+clamp(a.pool[i]/75)
  const decay=a.organic[i]*(.003+.014*warm)*clamp(water*2)*(flags&2?1.45:1)
  const resource=warm*light*(1-a.snow[i])*clamp(1-a.s[i])*clamp(1-a.pool[i]/80)*clamp(3*a.n[i])
  const fast=clamp((water-.09)*3),tough=.76*clamp(water*5)
  const seeds=.014*avg(grass),space=Math.max(0,1-g)
  const grow=Math.min(space,(.147*g+seeds)*resource*space*(1-.71*f)*(flags&1?1.2:1)*((1-p)*fast+p*tough))
  const sap=Math.min(1-f,(.069*f+.005*avg(wood))*resource*a.leaf[i]*clamp((water-.11)*3.6)*(1-f))
  const loss=g*(burn?.82:.008+.035*stress*(1-.42*p)+.008*(1-warm)+.007*f)
  const litter=f*(burn?.57:.002+.011*stress+.003*(1-a.leaf[i]))
  a.g[i]=g+grow-loss;a.f[i]=f+sap-litter
  const parental=(g*p+seeds*avg(a.hardy))/(g+seeds||1)
  const inherited=.002+.996*parental
  const fit=inherited*tough+(1-inherited)*fast
  if(a.g[i]>1e-10)a.hardy[i]=clamp((p*(g-loss)+grow*(fit?inherited*tough/fit:p))/a.g[i])
  a.ash[i]=burn?1:.965*a.ash[i]
  a.litter[i]=loss+litter
  a.organic[i]=a.organic[i]-decay+(burn?.16:.8)*(loss+litter)
  a.n[i]=clamp(a.n[i]+.53*decay+.012*a.ash[i]-.28*grow-.43*sap-.002*a.n[i]*clamp(a.drain[i]/5))
 }
}
// Read-only human diagnostics. No output of this module participates in a transition.
function diagnose(w){
 const h=forcing(w,w.day)
 if(!w.diagnostics)return h
 let rain=0,temp=0,cloud=0
 for(const i of w.land){rain+=w.a.flow[i];temp+=w.a.temp[i];cloud+=w.a.cloud[i]}
 const n=w.land.length
 rain/=n
 return {...h,rain,temp:temp/n,kind:rain>4?'强降水':rain>.65?'降雨':cloud/n>.24?'多云':'少云'}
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
 if(w.day%8===0){
  const frame={day:w.day}
  for(const k of ['f','m','leaf','snow','wetland','g'])frame[k]=Uint8Array.from(a[k],v=>round(255*clamp(v)))
  if(w.history.at(-1)?.day===w.day)w.history.pop()
  w.history.push(frame);if(w.history.length>121)w.history.shift()
 }
}
function humanSeason(w,i){
 const a=w.a
 if(a.ice[i]>4)return '积雪期'
 if(a.leaf[i]>.6)return '展叶期'
 if(a.degree[i]<22)return '低积温期'
 return a.m[i]<.23?'水分受限':'物候过渡'
}
