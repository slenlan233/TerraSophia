'use strict'
// Ideal water-label apparatus. Each of 12 independent aliquots starts with a different
// known dilution pattern. The passive measurements cannot affect a transfer amount.
function aliquotStocks(w){
 // Optional host-supplied, measured initial load for controlled column tests (mm).
 // This affects only the isolated aliquot. No in-place change to the field or its clock.
 const wet={pool:18,soil:30,deep:141,ground:190,ice:8,cloud:3,q:25}
 if(w.assayStart){
  for(const [k,v] of Object.entries(w.assayStart)){
   check(Object.hasOwn(wet,k)&&Number.isFinite(v)&&v>=0&&v<=300,'初始装样量越界')
   wet[k]=v
  }
 }
 return wet
}
function sampleLabels(w,i,audit=null){
 const keys=Object.keys(ports),r=rng(hash(w.day^i^911)),c=Object.create(World.prototype)
 Object.assign(c,{W:1,H:1,N:1,day:w.day,seed:w.seed,geo:{},a:{},sealed:true})
 for(const k of ['mode','preset','feedback','flatHeat','law','area','dx'])c[k]=w[k]
 for(const k in w.geo)c.geo[k]=[w.geo[k][i]]
 for(const k of fields)c.a[k]=[w.a[k][i]]
 // Standardised wet start on a public lithology. Never return in-situ deep reserves.
 const wet=aliquotStocks(w)
 for(const k of keys)c.a[k][0]=wet[k]
 c.a.mass[0]=1;c.a.air[0]=c.a.temp[0]=c.a.subT[0]=8
 derived(c,0)
 const tags=Array.from({length:12},()=>keys.map(()=>.05+.85*r()))
 const dye=tags.map(row=>row.map((f,j)=>wet[keys[j]]*f))
 c.passive={move(from,to,m,stock){
  if(m<=0)return
  const a=keys.indexOf(from),b=keys.indexOf(to)
  for(const row of dye){
   const f=row[a]*m/stock;row[a]-=f;row[b]+=f
  }
 }}
 const before=keys.map(k=>wet[k])
 const B=Object.fromEntries('ocean exchange sun longwave bath geo seaHeat sensible conduction salt source removed rain evap melt cond snow freeze open shallow uptake infil rise perc seep recharge capillary'.split(' ').map(k=>[k,0]))
 const samples=[]
 for(let t=1;t<=24;t++){
  vertical(c,B,1/24,w.day+(t-.5)/24)
  if([1,6,24].includes(t)){
   const after=keys.map(k=>c.a[k][0])
   samples.push({hours:t,after,dye:dye.map(row=>row.slice())})
   if(audit)audit.push({hours:t,links:realLinks(B,1)})
  }
 }
 return {keys,tags,before,samples}
}
// Inverse problem. Only endpoint volumes and the dilution protocol are supplied.
function inferPassage({keys,tags,before,samples}){
 const X=keys.map((_,j)=>tags.map(t=>t[j]))
 return samples.map(({hours,after,dye})=>{
  const links=[],res=[]
  for(let j=0;j<keys.length;j++){
   const col=dye.map(row=>row[j]),fit=fitOLS(X.map(c=>c.slice(0,9)),col.slice(0,9))
   for(let t=9;t<tags.length;t++)res.push(dot8(tags[t],fit.beta)+fit.c-col[t])
   fit.beta.forEach((value,i)=>{
    if(i!==j&&value>1e-5)links.push({from:keys[i],to:keys[j],value})
   })
  }
  const closure=keys.map((k,i)=>after[i]-before[i]+sum(links.filter(x=>x.from===k).map(x=>x.value))-sum(links.filter(x=>x.to===k).map(x=>x.value)))
  return {hours,links,validation:rms8(res),closure:rms8(closure)}
 })
}
function chase(lab,w,i,audit){
 const b=lab.book,p=b.processes.at(-1)
 check(p?.law.passed,'需要已通过的开放收支')
 const data=sampleLabels(w,i,audit),estimates=inferPassage(data)
 const fit=estimates.at(-1)
 const result={day:w.day,i,parent:p.version,estimates,data,conflicts:p.net.edges.filter(e=>e.value>.01&&!fit.links.some(v=>v.from===e.from&&v.to===e.to)).map(e=>[e.from,e.to])}
 b.chases=[...(b.chases||[]).slice(-5),result]
 b.notes.push({day:w.day,text:'示踪复核 #'+p.version+' · 24 h 终点未检出 '+result.conflicts.length+' 条模型候选路径',i})
 return result
}
