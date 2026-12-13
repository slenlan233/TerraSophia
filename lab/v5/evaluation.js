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
 return {version:5,config:w.config(),day:w.day,a:w.a,animals:w.animals,events:w.events,series:w.series,ledger:w.ledger,science:obs.snapshot(),sel}
}
function unpack(data){
 check(data.version===5,'不支持的存档版本')
 const w=new World(data.config)
 for(const k of fields)check(data.a[k] instanceof Float32Array&&data.a[k].length===w.N,'无效字段')
 for(const k of ['day','a','animals','events','series','ledger'])w[k]=data[k]
 w.sky=climate(w,w.day)
 const obs=new Observatory(w);obs.restore(data.science)
 return {w,obs,sel:data.sel}
}
