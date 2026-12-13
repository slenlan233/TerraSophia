'use strict'
// Separate metrology fixture. Identical initial designs, disturbance tape and test draws.
const strategies=['线性 · 随机','符号 · 随机','符号 · 分歧']
const suites=['同参数新样本','边界外推','换参数冻结','隐藏驱动']
function benchmark(seed,policy,n=48){
 const gen=rng(seed^76131),design=rng(seed^817711),tape=rng(seed^1237)
 const a=.25+.55*gen(),b=.12+.2*gen(),threshold=.25+.34*gen()
 const point=(r,range=.72)=>({m:r()*range,s:r()*range,f:r()*range})
 const oracle=(x,j,r)=>.12+(j===2?a*.48:a)*x.m-b*x.s+.39*x.f*x.m-.52*Math.max(0,x.m-threshold)+(j===3?.37*Math.sin(11*x.f+TAU*r()):0)
 const rows=[],trajectory=[]
 let models
 for(let step=0;step<n;step++){
  if(step>=12&&step%6===0)models=search(rows,{level:policy?2:0,maxTerms:policy?5:3})
  const options=Array.from({length:22},()=>point(design));let x=options[0]
  if(policy===2&&models){
   let best=-1
   for(const p of options){
    const dis=moment(models.map(m=>predict(m,p))).sd
    const novelty=Math.min(...rows.map(v=>Math.hypot(v.x.m-p.m,v.x.s-p.s,v.x.f-p.f)))
    const gain=dis+.07*novelty
    if(gain>best){best=gain;x=p}
   }
  }
  const y=oracle(x,0,tape)+.025*(tape()-.5)
  trajectory.push([step,x.m,x.s,x.f,y,models?predict(models[0],x):null])
  rows.push({x,y})
 }
 const model=search(rows,{level:policy?2:0,maxTerms:policy?5:3})[0]
 const metrics=suites.map((_,j)=>{
  const r=rng(seed^90481),tests=[]
  for(let i=0;i<240;i++){
   const x=point(r);if(j===1)x.m=.72+r()*.28
   const y=oracle(x,j,r),p=predict(model,x)
   tests.push({p,y,base:mean(rows.map(v=>v.y))})
  }
  return metric(tests,false).rmse
 })
 return {seed,policy,n,cost:model.cost,model,metrics,trajectory}
}
function aggregate(records){
 return strategies.map((name,j)=>{
  const rows=records.filter(v=>v.policy===j)
  return {name,n:rows.length,metrics:suites.map((_,u)=>{
   const values=rows.map(r=>r.metrics[u]),{m,sd}=moment(values)
   return {m,se:values.length>1?sd/Math.sqrt(values.length-1):null}
  })}
 })
}
function pack(w,obs,sel){
 return {version:10,revision:3,patch:w.patch,food:w.food,trace:w.trace,history:w.history,config:w.config(),day:w.day,a:w.a,animals:w.animals,events:w.events,series:w.series,ledger:w.ledger,science:obs.snapshot(),sel}
}
function extendState10(data,n){
 if(data.version!==10)return
 if(data.revision>=3)return
 for(const k of extKeys10)if(!data.a[k])data.a[k]=new Float64Array(n)
 // Existing saves do not acquire new biomass, dissolved material or water upon migration.
 for(const k of additions10)if(!data.a[k])data.a[k]=new Float64Array(n)
 data.revision=3
}
function unpack(data){
 check([8,9,10].includes(data.version),'不支持的存档版本')
 const w=new World(data.config);extendState10(data,w.N)
 if(data.version===8){
  for(const k of fields)if(!data.a[k])data.a[k]=new Float64Array(w.N)
  for(const v of data.animals){v.kind=v.wolf?'wolf':'deer';v.e*=8e6/guilds[v.kind].mass;delete v.wolf}
  data.science.pending=null;data.science.twin=null
  data.science.book.notes.push({day:data.day,text:'从 V8 迁入。新功能群无初始个体，需新世界观察完整群落。旧模型待复核。'})
  for(const v of data.science.book.papers)v.stale=true
  for(const v of data.science.book.campaigns)v.law=null
  data.science.book.defs=[]
  for(const f of [...data.science.frames,...data.science.shadow])for(const x of f.local)
   for(const key in x)if(/^D\d+$/.test(key))delete x[key]
 }
 if(data.version<10){
  for(const k of fields)if(!data.a[k])data.a[k]=new Float64Array(w.N)
  for(let i=0;i<w.N;i++)initLayers({a:data.a,geo:w.geo},i,false)
  data.science.pending=null;data.science.twin=null
  for(const p of data.science.book.papers)p.stale=true
  data.science.book.notes.push({day:data.day,text:'已迁入 V10，新增地层及上层大气按当前条件初始化，原论文待复核。'})
 }
 w.patch=data.patch
 w.food=data.food
 for(const k of fields)check(data.a[k] instanceof Float64Array&&data.a[k].length===w.N,'无效字段')
 for(const k of ['trace','history','day','a','animals','events','series','ledger'])w[k]=data[k]
 w.sky=diagnose(w)
 const obs=new Observatory(w);obs.restore(data.science);prune(obs,w)
 return {w,obs,sel:data.sel}
}

// Available only to the evaluation host. No route in toolSchema.
function forecastExam(w,lab){
 const truth=w.clone(),ids=stationIds(w,true)
 const measure=()=>reframe(observeFrame(truth,ids),lab.book.latent,lab.book.defs)
 const chosen=localKeys.map(k=>lab.book.papers.findLast(p=>p.k===k&&!p.stale&&p.status==='支持'))
 let a=measure(),prev=a
 const data=localKeys.map(()=>[])
 for(let d=1;d<=5;d++){
  const inputs=ids.map((_,j)=>localInput(a,prev,j))
  const pred=localKeys.map((k,n)=>inputs.map(x=>chosen[n]?predict(chosen[n].model,x):x[k]))
  truth.step()
  const after=measure()
  localKeys.forEach((k,n)=>inputs.forEach((x,j)=>data[n].push({base:x[k],p:pred[n][j],y:after.local[j][k]})))
  prev=a;a=after
 }
 const results=localKeys.map((k,n)=>{
  const m=metric(data[n],binaryKeys.includes(k)),p=sq(m.rmse),q=sq(m.base)
  return {k,id:chosen[n]?.id??null,...m,bounded:(q-p)/(p+q+1e-12)}
 })
 return {day:w.day,n:ids.length,coverage:chosen.filter(Boolean).length,score:mean(results.map(r=>r.bounded)),results}
}
