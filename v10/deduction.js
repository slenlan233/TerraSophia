'use strict'
// Eliminate one measured store in a weighted open balance. Test against a fresh valve schedule.
// This tests a conditional identity, not the ability to name or locate an unknown physical store.
function eliminate10(p,rows){
 check(p?.law?.passed&&p.net&&rows.length,'缺少已通过验证的守恒模型')
 const {keys,weights:w}=p.net
 const j=w.map((q,j)=>({j,q:Math.abs(q)})).sort((x,y)=>y.q-x.q)[0].j
 const weights=w.map((v,i)=>i===j?0:-v/w[j])
 const input=-p.law.coeff.inlet/w[j],output=-p.law.coeff.outlet/w[j]
 const estimates=rows.map(r=>{
  const dx=toMM(r.after,keys).map((v,i)=>v-convertUnit(r.before[keys[i]],ports[keys[i]],'mm'))
  const forecast=weights.reduce((s,a,i)=>a?s+a*dx[i]:s,input*r.inlet+output*r.outlet)
  return {run:r.run,t:r.t,forecast,actual:dx[j]}
 })
 return {name:keys[j],parent:p.version,keys,weights,input,output,unit:'mm',scope:p.scope,
  n:rows.length,rmse:rms8(estimates.map(v=>v.forecast-v.actual)),persistence:rms8(estimates.map(v=>v.actual)),estimates}
}
function equilibrium10(net,start){
 const x=start.slice(),n=x.length
 check(net.weights.length===n&&net.weights.every(t=>t>0)&&net.edges.every(e=>e.beta>=0&&Math.abs(net.weights[e.i]-net.weights[e.j]*e.ratio)<1e-8),'交换边与定律冲突')
 let y=x,residual=Infinity,t=0
 for(;t<2048&&residual>1e-9;t++){
  const next=networkStep(net,y);residual=Math.max(...next.map((v,i)=>Math.abs(v-y[i])));y=next
 }
 const base=networkStep(net,y)
 const jac=y.map((v,j)=>{
  const h=Math.max(1,v)*1e-6,z=y.slice();z[j]+=h
  return networkStep(net,z).map((x,i)=>(x-base[i])/h)
 })
 // Eliminate mass-neutral mode. Power iteration on w^T delta=0 is a local diagnostic only.
 let delta=y.map((_,i)=>i===0?1:i===1?-net.weights[0]/net.weights[1]:0),gain=0
 for(let k=0;k<80;k++){
  const step=y.map((_,i)=>sum(jac.map((col,j)=>col[i]*delta[j])))
  step[n-1]-=dot8(net.weights,step)/net.weights[n-1]
  gain=Math.hypot(...step);if(!gain)break
  delta=step.map(x=>x/gain)
 }
 const pair=n===2&&net.edges.every(e=>e.power===1)&&net.edges.length===2&&net.edges[0].i!==net.edges[1].i
 let analytic
 if(pair){
  const [a,b]=[0,1].map(i=>net.edges.find(e=>e.i===i).beta)
  if(Math.min(a,b)>0&&Math.max(a,b)<=1){
   const ratio=a*net.weights[0]/(b*net.weights[1]),eigen=1-a-b
   analytic={ratio,eigen,tau:Math.abs(eigen)<1?(eigen===0?0:-1/Math.log(Math.abs(eigen))):null}
  }
 }
 return {x,y,t,residual,converged:residual<=1e-9,jacobianColumns:jac,gain,analytic,drift:dot8(net.weights,y)-dot8(net.weights,x)}
}
// Primitive integer dimensionless products. Affine temperatures and a zero denominator are not admitted.
function products10(keys,units){
 check(keys.length<=8&&new Set(keys).size===keys.length)
 const dims=keys.map(k=>measureDim(units[k]))
 check(!dims.some(v=>v.affine),'仅允许绝对温标或温差')
 const out=[]
 function walk(e,cost){
  if(e.length===keys.length){
   if(e.filter(Boolean).length<2||e.find(x=>x)!==1)return
   if(dims[0].v.every((_,i)=>sum(e.map((x,j)=>x*dims[j].v[i]))===0)){
    const terms=keys.flatMap((k,j)=>e[j]?[{k,power:e[j],scale:dims[j].scale}]:[])
    out.push(terms)
   }
   return
  }
  for(let v=-2;v<=2;v++)if(cost+Math.abs(v)<=4)walk([...e,v],cost+Math.abs(v))
 }
 walk([],0)
 return out
}
function ratioTest10(frames){
 check(frames.length>=12)
 const list=products10(['rain','evap','drain','pool','soil','dt'],{...unitMap,dt:'d'})
 const rows=[]
 for(let t=0;t<frames.length-1;t++){
  const a=frames[t],b=frames[t+1]
  a.local.forEach((x,j)=>{if(x.soil>1&&b.day-a.day===1)rows.push({x:{...x,dt:1},y:(b.local[j].soil-x.soil)/x.soil,t})})
 }
 const cut=frames.length*.55,tune=frames.length*.77,options=[]
 for(const terms of list){
  const groups=[[],[],[]]
  for(const {x,y,t} of rows){
   const value=terms.reduce((p,a)=>p*(x[a.k]*a.scale)**a.power,1)
   if(Number.isFinite(value)&&Math.abs(value)<1e6)groups[t<cut?0:t<tune?1:2].push({value,y})
  }
  const [train,valid,held]=groups
  if(groups.some(g=>g.length<15)||sum(groups.map(g=>g.length))<rows.length*.95)continue
  const fit=fitOLS([train.map(a=>a.value)],train.map(a=>a.y)),m=mean(train.map(a=>a.y))
  const loss=r=>rms8(r.map(a=>a.y-fit.c-a.value*fit.beta[0]))
  const score=loss(valid)
  if(Number.isFinite(score))options.push({terms,slope:fit.beta[0],c:fit.c,score,held})
 }
 const best=options.sort((a,b)=>a.score-b.score)[0]
 if(!best)return {n:0}
 const {held,...out}=best
 return {...out,n:options.length,heldN:held.length,error:rms8(held.map(a=>a.y-out.c-out.slope*a.value)),base:rms8(held.map(a=>a.y))}
}
function deriveStudy10(o,w){
 const p=o.book.processes.at(-1),day=w.day
 check(p?.net&&p.law.passed&&o.budget-o.book.spent>=28)
 const start=toMM(o.book.chamber[0].before,p.net.keys)
 const fixed=equilibrium10(p.net,start)
 const probe=experimentBatch(w,8,3,hash(day^p.version^33919),p.noise,true)
 const relation=eliminate10(p,probe),r={day,parent:p.version,relation,fixed}
 o.charge(28,'derive');o.book.insights??=[];o.book.insights.push(r)
 return r
}
// A frozen clock may spend on independent samples or historical evidence. Never repeat the same query at the same cutoff.
function think10(o,w){
 const b=o.book,day=w.day
 if(b.desk?.day!==day)b.desk={day,done:[]}
 const done=b.desk.done,left=o.budget-b.spent-(o.fit10?.reserve||0)
 const before=b.spent
 let action,result
 if(o.frames.length>=12&&!done.includes('ratio')&&left>=8){
  action='ratio';result=ratioTest10(o.frames.slice(-48));o.charge(8,'ratio')
  b.ratio={...result,day}
 }else if(b.processes.at(-1)?.net&&!done.includes('derive')&&left>=28){
  action='derive';result=deriveStudy10(o,w)
 }else{
  const options=agenda(o).filter(x=>!['forecast_patch','infer_field','study_system'].includes(x.name)&&(!w.limited||!['food_test','group_test','thermal_probe'].includes(x.name))&&x.cost<=left&&x.score>.82&&!done.includes(x.name))
  const q=options[0]
  if(!q)return {wait:left<8?'可用科研资源不足':'本批证据已分析，等待自然日推进'}
  const r=o.call(q.name,q.args);check(r.ok,r.error)
  b.review[q.name]=q;action=q.name
 }
 done.push(action);b.notes.push({day,text:'固定日期研究 · '+(action==='ratio'?'无量纲组合筛选':action==='derive'?'按守恒消元并换柱验证':action)+' · '+(b.spent-before)+' 单位'})
 prune(o,w)
 return {action,cost:b.spent-before}
}
