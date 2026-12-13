'use strict'
// Device boundary. Each measurement is made on a new aliquot, never on the live world.
// Orthogonal labels on parallel aliquots.
function labelHost(w,i,start,end,resolution,repeat,nonce){
 const keys=Object.keys(ports),r=rng(hash(w.day^i^911)),c=Object.create(World.prototype)
 Object.assign(c,{W:1,H:1,N:1,day:w.day,seed:w.seed,geo:{},a:{},sealed:true})
 for(const k of ['mode','preset','feedback','flatHeat','law','area','dx'])c[k]=w[k]
 for(const k in w.geo)c.geo[k]=[w.geo[k][i]]
 for(const k of fields)c.a[k]=[w.a[k][i]]
 // Standardised wet start on a public lithology. Never return in-situ deep reserves.
 const wet={pool:18,soil:30,deep:141,ground:190,ice:8,cloud:3,q:25}
 for(const k of keys)c.a[k][0]=wet[k]
 c.a.mass[0]=1;c.a.air[0]=c.a.temp[0]=c.a.subT[0]=8
 derived(c,0)
 const tags=keys.map((_,j)=>keys.map((_,k)=>+(k===j)))
 const dye=tags.map(row=>row.map((f,j)=>wet[keys[j]]*f))
 c.passive={move(from,to,m,stock){
  if(m<=0)return
  const a=keys.indexOf(from),b=keys.indexOf(to)
  for(const row of dye){
   const f=row[a]*m/stock;row[a]-=f;row[b]+=f
  }
 }}
 const mark=c.passive;c.passive=null
 const B=Object.fromEntries('ocean exchange sun longwave bath geo seaHeat sensible conduction salt source removed rain evap melt cond snow freeze open shallow uptake infil rise perc seep recharge capillary'.split(' ').map(k=>[k,0]))
 let before
 for(let t=0;t<end;t++){
  if(t===start){
   before=keys.map(k=>c.a[k][0])
   for(let j=0;j<keys.length;j++)dye[j][j]=before[j]
   c.passive=mark
  }
  vertical(c,B,1/24,w.day+(t+.5)/24)
 }
 const noise=rng(hash(i+w.day*911+start*41+end+nonce*811))
 const sigma=resolution*(w.testNoise??(w.instrument+1))
 const readings=Array.from({length:repeat},()=>dye.map(row=>row.map(x=>Math.max(0,x+sigma*(noise()+noise()-1)))))
 return {before,readings,sigma}
}

// Workflow grammar is deliberately non Turing complete. Slots are integer hours.
// Parallel passive labels correspond to one unit pulse in each accessible compartment.
function compileProgram(ops){
 check(Array.isArray(ops)&&ops.length>=6&&ops.length<=9,'无效操作长度')
 const take=(j,k,n)=>{let p=ops[j];check(Array.isArray(p)&&p[0]===k&&p.length===n+1,'无效操作 '+k);return p[1]}
 const i=take(0,'sample',1),start=take(1,'advance',1)
 take(2,'label',0)
 const dt=take(3,'advance',1),precision=take(4,'measure',1)
 const repeats=ops[5]?.[0]==='repeat'?take(5,'repeat',1):1
 const reduce=ops.at(-1)
 check(Array.isArray(reduce)&&reduce.length===1&&['mean','median'].includes(reduce[0])&&ops.length===(ops[5]?.[0]==='repeat'?7:6))
 check(inRange(start,0,23)&&inRange(dt,1,24-start)&&inRange(repeats,1,5)&&[.0001,.002].includes(precision))
 return {i,start,end:start+dt,repeats,precision,reduce:reduce[0],cost:1+repeats*(precision===.002?1:3)}
}
function assayProgram(w,ops,nonce=0){
 const p=compileProgram(ops)
 check(publicCell(w,p.i)&&!w.geo.water[p.i],'非公开样本')
 const {before,readings,sigma}=labelHost(w,p.i,p.start,p.end,p.precision,p.repeats,nonce)
 const uncertainty=sigma/Math.sqrt(6*p.repeats)
 const dye=readings[0].map((row,i)=>row.map((_,j)=>{
  const a=readings.map(t=>t[i][j]).sort((a,b)=>a-b)
  return p.reduce==='median'?a[a.length>>1]:mean(a)
 }))
 return {...p,before,dye,uncertainty,ops}
}
// Two path constructions with the same endpoints. A mobile fraction may pass
// through a middle stock even when that stock's final change is zero.
function ambiguity(v){
 const {before,dye}=v
 const alternatives=[]
 for(let i=0;i<dye.length;i++)for(let j=0;j<dye.length;j++)if(j!==i){
  for(let k=0;k<dye.length;k++)if(k!==i&&k!==j){
   const a=dye[i][j],b=dye[j][k],c=dye[i][k]
   const predicted=.5*a*b/Math.max(1e-9,before[j])
   const via=Math.min(c,predicted)
   if(via>2*v.uncertainty&&Math.min(a,b,before[j])>3*v.uncertainty)alternatives.push({i,j,k,via,endpoint:c})
  }
 }
 // A second virtual model applies the measured transition twice at half intensity.
 // Off-diagonal differences estimate the value of opening this interval.
 let gap=0
 for(let i=0;i<dye.length;i++)for(let k=0;k<dye.length;k++)if(i!==k){
  let y=0
  for(let j=0;j<dye.length;j++)if(before[j]>1e-8)
   y+=(dye[i][j]-(i===j?before[j]:0))*(dye[j][k]-(k===j?before[j]:0))/before[j]/4
  gap+=Math.abs(y)
 }
 return {gap,alternatives:alternatives.sort((a,b)=>b.via-a.via).slice(0,4)}
}
function operationsFor(i,start,end,n,precision){
 return [['sample',i],['advance',start],['label'],['advance',end-start],['measure',precision],...(n>1?[['repeat',n]]:[]),[n>=3?'median':'mean']]
}
// Resource-constrained partition problem on the observed time axis.
// A local multi-hop alias decays quadratically with the sampling interval.
// The error allowance for rectified sensor noise grows with each measurement.
function allocateHours(pilot,limit,prior){
 const risk=Array.from({length:24},(_,i)=>pilot[Math.floor(i/12)].gap/144)
 const noise=pilot[0].uncertainty/pilot[0].precision
 check(Number.isFinite(noise),'仪器噪声未知')
 const cost=(l,h,n,q)=>sum(risk.slice(l,h))*(h-l)+14*noise*q/Math.sqrt(n)
 const dp=Array.from({length:25},()=>Array(limit+1))
 dp[0][0]={loss:0,windows:[]}
 let tried=0
 for(let l=0;l<24;l++)for(let h=l+1;h<=24;h++){
  for(const q of [.002,.0001])for(const n of [1,3]){
   const fee=compileProgram(operationsFor(0,l,h,n,q)).cost,v=cost(l,h,n,q)
   for(let b=fee;b<=limit;b++){
    const prev=dp[l][b-fee]
    if(!prev)continue
    tried++
    if(!dp[h][b]||prev.loss+v<dp[h][b].loss)dp[h][b]={loss:prev.loss+v,windows:[...prev.windows,[l,h,n,q]]}
   }
  }
 }
 const options=dp[24].filter(Boolean).sort((a,b)=>a.loss-b.loss)
 const best=options[0]
 const old=prior.filter(p=>p.design&&p.utility>0).map(p=>({id:p.id,windows:p.design,loss:sum(p.design.map(x=>cost(...x)))})).sort((a,b)=>a.loss-b.loss)[0]
 const winner=old&&old.loss<=1.02*best.loss?old:best
 return {...winner,tried,runner:options[1]?.loss,risks:pilot.map(v=>v.gap),noise}
}
function synthesize(i,read,{budget=40,policy='plan',prior=[],seed=0}={}){
 const r=rng(seed),keys=Object.keys(ports),records=[],decisions=[]
 let cost=0
 const probe=(lo,hi,n=1,q=.0001)=>{
  const ops=operationsFor(i,lo,hi,n,q),p=compileProgram(ops)
  check(cost+p.cost<=budget);cost+=p.cost
  const v=read(ops,records.length)
  const out={...v,...ambiguity(v)};records.push(out);return out
 }
 const template=prior.filter(t=>t.utility>0&&t.windows.length<=Math.floor(budget/4)).sort((a,b)=>b.utility-a.utility)[0]
 let cuts=[0,24]
 if(policy==='transfer'&&template)cuts=[0,...template.windows.map(p=>p[1])]
 if(['high','cheap','random'].includes(policy)){
  const count=Math.min(24,Math.floor(budget/(policy==='cheap'?2:4)))
  while(cuts.length<=count){
   const h=policy==='random'?1+Math.floor(r()*23):round(24*(cuts.length-1)/count)
   if(!cuts.includes(h))cuts.push(h)
  }
  cuts.sort((a,b)=>a-b)
 }
 let design
 if(policy==='horizon')design=allocateHours([probe(0,12,1,.002),probe(12,24,1,.002)],budget-cost,prior)
 const parts=design?design.windows.map(p=>probe(...p)):cuts.slice(1).map((h,j)=>probe(cuts[j],h,1,policy==='cheap'?.002:.0001))
 let discrepancy=0
 while(['plan','transfer'].includes(policy)&&cost+4<=budget){
  const actions=[]
  for(const p of parts){
   const length=p.end-p.start
   if(length<2)continue
   for(const q of [.002,.0001])for(const n of [1,3]){
    const m=p.start+Math.floor(length/2)
    const fee=2*compileProgram(operationsFor(i,p.start,m,n,q)).cost
    if(cost+fee>budget)continue
    const noise=p.uncertainty*q/p.precision*Math.sqrt(p.repeats/n)
    const gain=p.gap-42*noise
    actions.push({p,m,n,q,fee,gain,score:gain/fee})
   }
  }
  actions.sort((a,b)=>b.score-a.score)
  if(!actions.length||actions[0].score<=0)break
  const {p,m,n,q,fee,gain}=actions[0],a=probe(p.start,m,n,q),b=probe(m,p.end,n,q)
  let difference=0
  for(let j=0;j<keys.length;j++)for(let k=0;k<keys.length;k++)if(j!==k)
   difference+=Math.abs(a.dye[j][k]+b.dye[j][k]-p.dye[j][k])
  discrepancy+=difference
  decisions.push({lo:p.start,hi:p.end,m,n,q,fee,gain,difference,choices:actions.length,runner:actions[1]?.score})
  parts.splice(parts.indexOf(p),1,a,b)
 }
 const uncertainty=Math.sqrt(sum(parts.map(x=>sq(x.uncertainty))))
 const links=[]
 for(let j=0;j<keys.length;j++)for(let k=0;k<keys.length;k++)if(j!==k){
  const value=sum(parts.map(p=>p.dye[j][k]))
  if(value>3*uncertainty*Math.sqrt(parts.length))links.push({from:keys[j],to:keys[k],value})
 }
 return {design,policy,keys,links,uncertainty,cost,budget,decisions,records,windows:parts.map(p=>[p.start,p.end]),gap:sum(parts.map(p=>p.gap)),discrepancy,
  inherited:policy==='transfer'?template?.id:design?.id||null,ambiguity:parts.flatMap(p=>p.alternatives).sort((a,b)=>b.via-a.via).slice(0,5)}
}
function pathStudy(lab,w,i){
 const b=lab.book,prior=b.procedures
 const policy='horizon'
 const packet=synthesize(i,(ops,n)=>assayProgram(w,ops,n),{policy,prior})
 // Validate by repeating with an independent instrument tape. Self-consistency is not ground truth.
 const replay=packet.windows.map(([l,h],n)=>assayProgram(w,operationsFor(i,l,h,1,.0001),400+n))
 const diff=packet.links.map(e=>e.value-sum(replay.map(p=>p.dye[packet.keys.indexOf(e.from)][packet.keys.indexOf(e.to)])))
 const repeatError=rms8(diff),initial=sum(packet.design.risks)
 const id=Math.max(b.paths.at(-1)?.id||0,...prior.map(p=>p.id))+1
 const utility=packet.windows.length>1&&repeatError<.005?(initial-packet.gap-42*repeatError)/packet.cost:0
 const method={id,design:packet.design.windows,parent:packet.inherited,windows:packet.windows,programs:packet.records.map(v=>v.ops),utility,repeatError,day:w.day}
 if(method.parent&&utility<=0){const m=prior.find(v=>v.id===method.parent);if(m)m.utility*=.5}
 b.procedures=[...prior.slice(-31),method]
 lab.charge(packet.cost+4*replay.length,'methods')
 const result={...packet,repeatError,id,day:w.day,i,parent:b.processes.at(-1)?.version,utility}
 b.paths.push(result)
 b.notes.push({day:w.day,i,text:'分时示踪 #'+id+' · '+packet.windows.length+' 段，复测差 '+fmt(repeatError,5)+' mm'})
 return result
}
// Measurement-only inference on a sealed bench with unknown internal capacity.
// No chamber names, hidden dimensions, simulator fluxes or evaluation flags are inputs.
function hiddenFit(rows){
 const states=[]
 for(const group of rows){
  let X=0
  states.push(group.map(({x,y,input})=>{
   const missing=input+x-y,obs={x,X,missing,input}
   X+=missing;return obs
  }))
 }
 const train=states.slice(0,-2).flat(),valid=states.at(-2),test=states.at(-1)
 const candidates=[[],['x'],['x','X'],['x','input'],['x','input','X']].map(keys=>{
  const fit=fitOLS(keys.map(k=>train.map(v=>v[k])),train.map(v=>v.missing))
  const predict=v=>fit.c+dot8(fit.beta,keys.map(k=>v[k]))
  const score=rs=>rms8(rs.map(v=>predict(v)-v.missing))
  return {keys,fit,loss:score(valid)+.00001*keys.length,test:score(test)}
 }).sort((a,b)=>a.loss-b.loss)
 const first=candidates[0],plain=candidates.find(v=>!v.keys.includes('X'))
 const memory=first.keys.includes('X')&&first.fit.beta[first.keys.indexOf('X')]<0&&first.loss<plain.loss*.68&&first.test<plain.test*.82
 return {memory,candidates,series:test}
}
function blindBench(seed,mode,noise=.001){
 const random=rng(seed),k=.06+.32*random(),b=.04+.17*random()
 return Array.from({length:8},(_,j)=>{
  let x=5,H=0,returnFlux=0
  const read=()=>x+noise*(random()-.5)
  let obs=read()
  return Array.from({length:42},(_,t)=>{
   const input=t%(3+j)===0?2+random()*8:0
   const out=mode==='delayed'?x*k-returnFlux:mode==='bias'?.03:mode==='sealed'?0:x*k-(mode==='storage'?b*H:0)
   if(mode==='delayed')returnFlux=(1-b)*returnFlux+b*k*x
   else if(mode==='storage')H+=out
   x+=input-out
   const row={x:obs,y:read(),input};obs=row.y;return row
  })
 })
}
