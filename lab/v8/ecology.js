'use strict'
const GRASS=360,TREE=6400,CN=35
const animalC=(w,v)=>v.e*8e6/w.area
function fauna(w,B,shock){
 const {a,geo:b}=w,prey=new Map(),next=[],scale=8e6/w.area
 const wolves=w.animals.filter(v=>v.wolf),deer=w.animals.filter(v=>!v.wolf)
 for(const v of deer)prey.set(v.i,v)
 const threats=new Set(wolves.map(v=>v.i))
 for(const v of [...wolves,...deer]){
  if(v.dead)continue
  const r=rng(v.id^shock),wolf=v.wolf
  let best=-Infinity,target=v.i
  // A group may cross one cell edge, with probability set by distance travelled in one day.
  const adjacent=r()<Math.min(1,(wolf?15500:6300)/w.dx)
  for(const i of adjacent?[v.i,...w.near(v.i)]:[v.i]){
   if(b.water[i]||a.pool[i]>160||a.fire[i])continue
   const score=r()*.25-.14*a.snow[i]+(wolf?(prey.has(i)?2:0):a.g[i]+.08*a.m[i]-(threats.has(i)?.5:0))
   if(score>best){best=score;target=i}
  }
  const cost=Math.min(v.e,(target!==v.i?.00015*w.dx/1000:0)+(wolf?.007:.013)+.004*clamp(-a.meanT[target]/12))
  v.i=target;v.age++;v.e-=cost
  B.respired+=cost*scale;a.mineralN[target]+=cost*scale/CN
  let intake=0
  if(wolf){
   const food=prey.get(target)
   if(food&&v.e<.96){food.dead=true;prey.delete(target);intake=food.e}
  }else{
   intake=Math.min(.035*clamp(6*a.g[target])*(1-.74*a.snow[target]),a.g[target]*GRASS/scale)
   a.g[target]-=intake*scale/GRASS
  }
  const retained=Math.min(intake*(wolf?.72:.55),Math.max(0,1.8-v.e))
  v.e+=retained;a.soilC[target]+=(intake-retained)*scale
  if(v.e<.28||v.age>365*(wolf?7:10)||a.fire[target]){
   a.soilC[target]+=v.e*scale;continue
  }
  next.push(v)
  if(v.age>280&&v.e>1.2&&r()<.004&&next.length<w.N){
   next.push({id:hash(v.id^shock),i:target,wolf,e:.52,age:0});v.e-=.52
  }
 }
 w.animals=next
}
function biosphere(w,B){
 const {a,geo:b,N}=w,shock=hash(w.seed^Math.imul(w.day+1,34117)),flame=a.fire.slice()
 // Conservative dispersal of propagules. No colonisation from an empty neighbourhood.
 for(const key of ['herb','sedge','fungus','g','f']){
  const field=a[key],D=(key==='fungus'?4:key==='f'?.02:.6)*DAY/(w.dx*w.dx)
  const diff=new Float64Array(N),traits=key==='g'?new Float64Array(N):null
  for(const i of w.land)for(const j of [i%w.W===w.W-1?i:i+1,i+w.W]){
   if(j===i||j>=N||b.water[j])continue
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
  const energy=.53*a.light[i]*warm*(1-a.snow[i])*clamp(1-a.s[i])
  const green=clamp(1-a.pool[i]/80),canopy=f*a.leaf[i]
  const grass=energy*(1-canopy)*g*green*fit*(1-g)
  const wood=energy*canopy*green*clamp((water-.11)*3.6)*(1-f)
  const flowers=energy*(1-canopy)*(1-g)*clamp(a.herb[i]/24)*green*fast*.33
  const wet=energy*(1-canopy)*(1-g)*clamp(a.sedge[i]/35)*clamp(water*2)*clamp(1-a.pool[i]/360)*.48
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
  const input=.0014,out=a.mineralN[i]*.004*clamp(a.drain[i]/5)
  a.mineralN[i]+=input-out+(resp+fire+.74*digested)/CN;B.fixed+=input;B.leached+=out
 }
 fauna(w,B,shock)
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
