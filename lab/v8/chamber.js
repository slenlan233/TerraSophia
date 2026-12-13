'use strict'
// Instrument host. Two metered ports, air sealed, no horizontal faces.
// Only the prescribed valve doses and endpoint scale readings leave the apparatus.
const ports={pool:'mm',deep:'cm',soil:'mm',q:'mm',ground:'m',ice:'cm',cloud:'mm'}
function experimentBatch(w,count=52,days=6,nonce=0,noise=0,shift=false){
 const rows=[],ids=stationIds(w),r=rng(77731^nonce^w.day),meter=rng(2991^nonce)
 for(let run=0;run<count;run++){
  const i=ids[run%ids.length],c=Object.create(World.prototype)
  Object.assign(c,{W:1,H:1,N:1,land:[0],day:Math.floor(r()*365),seed:w.seed,geo:{},a:{},animals:[],sealed:true})
  for(const k of ['mode','preset','sub','feedback','flatHeat','law','area','dx'])c[k]=w[k]
  for(const k in w.geo)c.geo[k]=[w.geo[k][i]]
  for(const k of fields)c.a[k]=[w.a[k][i]]
  const a=c.a
  a.temp[0]=a.meanT[0]=a.air[0]=a.subT[0]=r()*45-15
  a.pool[0]=r()*45;a.deep[0]=r()*180;a.soil[0]=c.geo.cap[0]*r();a.ground[0]=r()*300
  a.ice[0]=r()*25;a.cloud[0]=r()*6;a.q[0]=r()*32
  derived(c,0)
  const weigh=()=>Object.fromEntries(Object.entries(ports).map(([k,u])=>[k,convertUnit(Math.max(0,a[k][0]+noise*(meter()+meter()-1)),'mm',u)]).concat([['g',a.g[0]],['temp',a.temp[0]]]))
  let before=weigh()
  for(let t=0;t<days;t++){
   const feed=r()<.44?r()*(shift?26:10):0,draw=r()<.4?r()*3:0
   // Withdraw only when available. Positive amounts on both meters.
   const outlet=Math.min(draw,a.ground[0])
   a.pool[0]+=feed;a.ground[0]-=outlet;derived(c,0)
   integrate(c);c.day++
   const after=weigh()
   rows.push({run,t,before,after,inlet:feed,outlet,command:draw})
   before=after
  }
 }
 return rows
}
function realLinks(B,N){
 return [['pool','soil',B.infil],['soil','deep',B.perc],['deep','soil',B.rise],['deep','ground',B.recharge],['ground','deep',B.capillary],['ground','pool',B.seep],['pool','q',B.open],['soil','q',B.shallow],['deep','q',B.uptake],['q','cloud',B.cond],['cloud','pool',B.rain-B.snow],['cloud','ice',B.snow],['ice','pool',B.melt],['pool','ice',B.freeze]].map(([from,to,value])=>({from,to,value:value/N}))
}
