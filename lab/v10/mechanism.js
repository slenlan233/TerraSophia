'use strict'
// No access to the world, its accounting, or withheld endpoint data.
const dot8=(x,y)=>x.reduce((v,q,i)=>v+q*y[i],0)
const rms8=x=>Math.sqrt(mean(x.map(sq)))
function nullspace(X){
 const n=X[0].length,cols=X[0].map((_,i)=>X.map(x=>x[i]))
 const scales=cols.map(c=>rms8(c)||1)
 const A=cols.map((c,i)=>cols.map((d,j)=>dot8(c,d)/c.length/scales[i]/scales[j]))
 const V=cols.map((_,i)=>cols.map((_,j)=>+(i===j)))
 for(let pass=0;pass<60;pass++){
  let off=0
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
   const z=A[i][j]
   off=Math.max(off,Math.abs(z));if(Math.abs(z)<1e-13)continue
   const theta=.5*Math.atan2(2*z,A[j][j]-A[i][i]),c=Math.cos(theta),s=Math.sin(theta)
   for(const M of [A,V])for(const row of M){
    const a=row[i],b=row[j];row[i]=a*c-b*s;row[j]=a*s+b*c
   }
   for(let k=0;k<n;k++){
    const a=A[i][k],b=A[j][k];A[i][k]=a*c-b*s;A[j][k]=a*s+b*c
   }
  }
  if(off<1e-12)break
 }
 return A.map((row,i)=>({eigen:row[i],coeff:V.map((r,j)=>r[i]/scales[j])})).sort((a,b)=>a.eigen-b.eigen)
}
function inferBalance(rows,noise=0,omit=[]){
 const keys=Object.keys(rows[0].before).filter(k=>!omit.includes(k))
 const runCount=new Set(rows.map(x=>x.run)).size,cut=Math.floor(runCount*.7)
 const first=rows[0].run
 const delta=r=>keys.map(k=>r.after[k]-r.before[k]).concat([r.inlet,r.outlet])
 const matrix=rows.filter(x=>x.run<first+cut).map(delta),checkRows=rows.filter(x=>x.run>=first+cut).map(delta)
 const [v,next]=nullspace(matrix),a=v.coeff.map(x=>x/(-v.coeff.at(-2)||1e-16))
 const all=keys.concat(['inlet','outlet'])
 const coeff=Object.fromEntries(all.map((k,j)=>[k,Math.abs(a[j])<1e-7?0:a[j]]))
 const weights={},incompatible=[]
 for(const k of keys){
  if(!(k in ports)){if(Math.abs(coeff[k])>.000001&&noise===0)incompatible.push(k);continue}
  weights[k]=coeff[k]/convertUnit(1,ports[k],'mm')
 }
 const residual=r=>dot8(r,all.map(k=>k in ports||k==='inlet'||k==='outlet'?coeff[k]:0))
 const rmse=rms8(checkRows.map(residual)),train=rms8(matrix.map(residual))
 const passed=next.eigen>.00005&&v.eigen<next.eigen*.1&&coeff.outlet>0&&!incompatible.length&&
  Object.values(weights).every(v=>v>0)&&rmse<Math.max(1e-6,noise*3.5)
 return {passed,rmse,train,coeff,weights,eigen:[v.eigen,next.eigen],n:matrix.length,verify:checkRows.length}
}
function toMM(row,keys){return keys.map(k=>convertUnit(row[k],ports[k],'mm'))}
function doseVector(law,row){
 return Object.keys(law.weights).map(k=>k==='pool'?row.inlet/law.weights[k]:k==='ground'?-law.coeff.outlet*row.outlet/law.weights[k]:0)
}
function measuredChange(law,x){
 const keys=Object.keys(law.weights),a=toMM(x.before,keys),b=toMM(x.after,keys),u=doseVector(law,x)
 return {x:a.map((v,i)=>v+u[i]),y:b.map((v,i)=>v-a[i]-u[i])}
}
function rate(x,e){
 const v=Math.max(0,x[e.i])
 return e.power===1?v:e.power===2?v*v:Math.max(0,v-e.threshold)
}
// Sparse joint matching pursuit with nonnegative coordinate descent.
// Every basis column consumes one stock and produces another at the inferred exchange ratio.
function fitNetwork(law,rows,budget=17){
 check(law.passed,'未通过收支检验')
 const keys=Object.keys(law.weights),w=Object.values(law.weights),n=keys.length
 const pairs=rows.map(x=>measuredChange(law,x)),R=pairs.map(p=>p.y.slice()),pool=[],edges=[]
 for(let i=0;i<n;i++){
  const sorted=pairs.map(p=>p.x[i]).sort((a,b)=>a-b)
  for(let power of [1,2,3]){
   const threshold=power===3?sorted[Math.floor(.65*sorted.length)]:0
   const basis=pairs.map(p=>rate(p.x,{power,i,threshold})),norm=dot8(basis,basis)
   if(norm<1e-10)continue
   for(let j=0;j<n;j++)if(j!==i){
    const ratio=w[i]/w[j]
    pool.push({from:keys[i],to:keys[j],i,j,ratio,power,threshold,basis,norm:norm*(1+ratio*ratio),beta:0})
   }
  }
 }
 const gain=e=>{
  let g=0
  for(let t=0;t<R.length;t++)g+=e.basis[t]*(R[t][e.j]*e.ratio-R[t][e.i])
  return g
 }
 for(let h=0;h<budget;h++){
  let top=-1,best=.000001
  pool.forEach((e,i)=>{const score=gain(e)/Math.sqrt(e.norm);if(score>best){best=score;top=i}})
  if(top<0)break
  edges.push(pool.splice(top,1)[0])
  for(let pass=0;pass<16;pass++)for(const e of edges){
   const d=Math.max(-e.beta,gain(e)/e.norm);e.beta+=d
   for(let t=0;t<R.length;t++){R[t][e.i]+=d*e.basis[t];R[t][e.j]-=d*e.basis[t]*e.ratio}
  }
 }
 return {keys,weights:w,edges:edges.filter(e=>e.beta>1e-12).map(({basis,norm,...e})=>({...e,value:e.beta*mean(basis)}))}
}
function networkStep(net,x){
 const y=x.slice(),requested=x.map(()=>0)
 const flows=net.edges.map(e=>{const d=e.beta*rate(x,e);requested[e.i]+=d;return d})
 net.edges.forEach((e,j)=>{
  const d=flows[j]*Math.min(1,x[e.i]/(requested[e.i]||1))
  y[e.i]-=d;y[e.j]+=d*e.ratio
 })
 return y.map(v=>Math.max(0,v))
}
function projectBalance(y,w,total){
 const free=y.map(()=>true)
 for(let t=0;t<y.length;t++){
  const mask=w.map((v,i)=>free[i]?v:0),lambda=(dot8(y,mask)-total)/(dot8(mask,mask)||1)
  const z=y.map((v,i)=>free[i]?v-lambda*w[i]:0)
  if(z.every(v=>v>=0))return z
  z.forEach((v,i)=>{if(v<0)free[i]=false})
 }
 return y.map(()=>0)
}
function fitIndependent(law,rows){
 const pairs=rows.map(x=>measuredChange(law,x))
 return pairs[0].x.map((_,j)=>{
  const inputs=pairs.map(p=>p.x[j])
  const m=fitOLS([inputs],pairs.map(p=>p.y[j]))
  return {a:m.beta[0],b:m.c}
 })
}
function chamberRoll(packet,start,schedule,method){
 const {law,net,independent}=packet,keys=net.keys,w=net.weights
 let x=toMM(start,keys),mass=dot8(w,x)
 return schedule.map(r=>{
  const dose=doseVector(law,r)
  const input=x.map((v,i)=>v+dose[i])
  mass+=r.inlet-law.coeff.outlet*r.outlet
  const emp=method==='network'?null:independent.map(({a,b},i)=>input[i]*(1+a)+b)
  if(method==='joint'||method==='jointProjected'){
   const y=packet.joint.map((m,j)=>input[j]+m.c+dot8(input,m.beta))
   x=method==='joint'?y.map(v=>Math.max(0,v)):projectBalance(y,w,Math.max(0,mass))
  }else if(method==='network'){
   // If the scheduled draw is larger than predicted local stock, expose the contradiction.
   x=networkStep(net,input.map(v=>Math.max(0,v)))
  }
  else if(method==='projected')x=projectBalance(emp,w,Math.max(0,mass))
  else if(method==='free')x=emp.map(v=>Math.max(0,v))
  return {x,drift:dot8(w,x)-mass,overdraft:input.some(v=>v<0)}
 })
}
function chamberScore(packet,rows){
 const keys=packet.net.keys,groups=Object.values(Object.groupBy(rows,x=>x.run))
 const result={}
 for(const method of ['persist','free','projected','joint','jointProjected','network']){
  const errors=[],drifts=[],final=[];let infeasible=0
  for(const run of groups){
   const schedule=run.map(({inlet,command})=>({inlet,outlet:command}))
   const y=chamberRoll(packet,run[0].before,schedule,method)
   run.forEach((r,t)=>{
    const e=toMM(r.after,keys).map((v,i)=>v-y[t].x[i])
    infeasible+=Number(y[t].overdraft);errors.push(...e);drifts.push(y[t].drift)
    if(t===run.length-1)final.push(...e)
   })
  }
  result[method]={rmse:rms8(errors),drift:rms8(drifts),final:rms8(final),infeasible}
 }
 return result
}
function missingStore(law,rows,key){
 const keys=Object.keys(law.weights).filter(k=>k!==key),w=keys.map(k=>law.weights[k])
 const path=[]
 for(const run of Object.values(Object.groupBy(rows,r=>r.run))){
  const start=dot8(w,toMM(run[0].before,keys))
  let net=0
  for(const r of run){
   net+=r.inlet-law.coeff.outlet*r.outlet
   path.push((net+start-dot8(w,toMM(r.after,keys)))/law.weights[key])
  }
 }
 return path
}
function deriveMechanism(rows,noise=0){
 const fit=rows.filter(x=>x.run<32),tune=rows.filter(x=>x.run>=32&&x.run<42),verify=rows.filter(x=>x.run>=42)
 const law=inferBalance(fit,noise),partial=inferBalance(fit,noise,['ground'])
 const result={law,partial,scope:'计量双阀土柱 · 水汽隔绝 · 无侧流'}
 if(!law.passed)return result
 const independent=fitIndependent(law,fit)
 const trainPairs=fit.map(r=>measuredChange(law,r))
 const columns=trainPairs[0].x.map((_,i)=>trainPairs.map(p=>p.x[i]))
 const joint=columns.map((_,i)=>fitOLS(columns,trainPairs.map(p=>p.y[i])))
 const candidates=[6,12,20].map(budget=>{
  const net=fitNetwork(law,fit,budget),packet={net,law,independent,joint}
  const score=chamberScore(packet,tune).network
  return {net,score,loss:score.rmse*(1+.002*budget)}
 }).sort((a,b)=>a.loss-b.loss)
 const packet={law,net:candidates[0].net,independent,joint}
 const audit=chamberScore(packet,verify)
 const delta=missingStore(law,verify,'ground')
 const truth=verify.map(x=>1000*(x.after.ground-verify.find(y=>y.run===x.run).before.ground))
 const concealed={rmse:rms8(delta.map((v,i)=>v-truth[i])),signal:rms8(truth),path:delta.slice(0,6),measured:truth.slice(0,6)}
 const accepted=audit.network.rmse<audit.persist.rmse&&audit.network.drift<Math.max(.01,noise*5)
 return {...result,...packet,accepted,audit,concealed,candidates:candidates.map(x=>({n:x.net.edges.length,...x.score})),violated:audit.free.drift>Math.max(.01,noise*5)}
}

// Greedy log determinant of the regularised initial-state information matrix.
// Only the pre-experiment state is supplied to this design.
function selectColumns(starts,n){
 const keys=Object.keys(ports)
 const x=starts.map(p=>toMM(p,keys))
 const norms=keys.map((_,j)=>rms8(x.map(v=>v[j]))||1)
 const Z=x.map(v=>v.map((u,j)=>u/norms[j]).concat(1)),p=keys.length+1
 let A=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>i===j?2:0))
 const order=[]
 for(let t=0;t<n;t++){
  let best=-1,k,u
  Z.forEach((z,i)=>{
   if(order.includes(i))return
   const a=A.map(row=>dot8(row,z)),score=dot8(z,a)
   if(score>best){best=score;k=i;u=a}
  })
  order.push(k)
  A=A.map((row,i)=>row.map((x,j)=>x-u[i]*u[j]/(1+best)))
 }
 return order
}
