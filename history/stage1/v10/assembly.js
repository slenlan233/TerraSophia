'use strict'
// The compiler accepts observed frames, an inferred balance, and a laboratory graph.
// There is no simulator, forecast-time observation channel, or access to the scoring network.
function compileGraph10(mechanism){
 if(!mechanism?.accepted||!mechanism.law?.passed||!mechanism.net)return null
 const {net,law}=mechanism
 if(!Array.isArray(net.keys)||new Set(net.keys).size!==net.keys.length)return null
 for(const k of patchStocks){
  const w=law.weights[k],j=net.keys.indexOf(k)
  if(j<0||!(w>0&&Number.isFinite(w))||Math.abs(net.weights[j]-w)>1e-8||!Number.isFinite(net.weights[j]))return null
 }
 const graph=patchEdges(net)
 if(!graph.edges.length)return null
 for(const e of graph.edges){
  const left=graph.weights[e.i],right=e.ratio*graph.weights[e.j]
  if(![1,2,3].includes(e.power)||!Number.isFinite(right)||!Number.isFinite(e.threshold)||!Number.isFinite(e.beta)||e.beta<0||e.i===e.j||Math.abs(left-right)>1e-7)return null
 }
 return graph
}
function localRates10(frames,graph,mode){
 const sub=cloneData(graph),pairs=[]
 if(mode==='boundary')sub.edges=[]
 for(let t=1;t<frames.length;t++){
  const a=frames[t-1],b=frames[t]
  for(let i=0;i<a.local.length;i++){
   const x=patchVector(a.local[i]),y=patchVector(b.local[i])
   pairs.push({x,y,err:y.map((v,j)=>v-x[j])})
  }
 }
 const mult=[]
 if(mode==='refit'){
  const basis=sub.edges.map(e=>pairs.map(({x})=>e.beta*rate(x,e)))
  // Coordinate descent on directed edge multipliers with shrinkage toward the prior.
  // Each column of the design matrix has zero dot product with the learned mass vector.
  for(let j=0;j<sub.edges.length;j++)mult[j]=0
  for(let pass=0;pass<12;pass++)sub.edges.forEach((e,j)=>{
   const vec=basis[j],norm=(1+e.ratio**2)*dot8(vec,vec)
   if(norm<=1e-15)return
   const penalty=.025*norm
   let gradient=penalty*(1-mult[j])
   for(let n=0;n<pairs.length;n++)gradient+=vec[n]*(e.ratio*pairs[n].err[e.j]-pairs[n].err[e.i])
   const diff=clamp(mult[j]+gradient/(norm+penalty),0,4)-mult[j]
   for(let n=0;n<pairs.length;n++){
    const d=vec[n]*diff
    pairs[n].err[e.i]+=d;pairs[n].err[e.j]-=e.ratio*d
   }
   mult[j]+=diff
  })
  sub.edges.forEach((e,j)=>{e.beta*=mult[j]})
 }else for(const e of sub.edges)mult.push(1)
 const moves=pairs.map(r=>networkStep(sub,r.x))
 // The external term is an effective closure, never labelled as an identified hidden reservoir.
 const closure=sub.keys.map((k,i)=>{
  const after=moves.map(x=>x[i]),mu=mean(after)
  const d=pairs.map((p,n)=>p.y[i]-after[n]),offset=mean(d)
  let cov=0,xx=0
  for(let n=0;n<d.length;n++){const z=after[n]-mu;cov+=z*(d[n]-offset);xx+=z*z}
  return {mu,offset,relax:clamp(-cov/(xx+1e-8))}
 })
 return {kind:'assembled',sub,mode,mult,closure,rateScale:mult.length?mean(mult):0}
}
function advanceGraph10(model,x){
 const mid=networkStep(model.sub,x),w=model.sub.weights
 const next=mid.map((v,i)=>{
  const {mu,offset,relax}=model.closure[i]
  const request=offset+relax*(mu-v)
  return v+Math.max(-v,request)
 })
 const drift=dot8(w,mid)-dot8(w,x),exchange=dot8(w,next)-dot8(w,mid)
 check(Number.isFinite(exchange)&&Math.abs(drift)<1e-6,'编译后的交换图违反收支约束')
 return {next,exchange,drift}
}
function chooseGraph10(frames,mechanism,legacy){
 const graph=compileGraph10(mechanism)
 if(!graph||frames.length<36)return legacy
 const source=frames.slice(-64),modes=['legacy','boundary','carried','refit']
 const scores=modes.map(mode=>({mode,m:0,vapor:0}))
 const base={m:0,vapor:0}
 for(const cut of [source.length-16,source.length-8]){
  const prefix=source.slice(0,cut),inputs=prefix.at(-1).local
  const caps=inputs.filter(x=>x.m>.015).map(x=>clamp(x.soil/x.m,40,120))
  const capacity=mean(caps)||70
  for(const entry of scores){
   const model=entry.mode==='legacy'?learnPatch(prefix,mechanism.net):localRates10(prefix,graph,entry.mode)
   const forecast=fieldProjection({inputs,hydro:{model,capacity}},Array.from({length:8},()=>({})))
   for(let step=0;step<8;step++)source[cut+step].local.forEach((r,j)=>{
    for(const k of ['m','vapor']){
     entry[k]+=sq(forecast.result[step][k][j]-r[k])
     if(entry===scores[0])base[k]+=sq(inputs[j][k]-r[k])
    }
   })
  }
 }
 for(const q of scores){
  for(const k of ['m','vapor'])q[k]/=base[k]+1e-10
  q.loss=(q.m+q.vapor)/2
 }
 const winner=scores.filter(q=>q.mode!=='boundary').sort((a,b)=>a.loss-b.loss)[0],control=scores[1]
 const model=winner.mode==='legacy'?legacy.model:localRates10(source,graph,winner.mode)
 const use={},gain={}
 for(const k of ['m','vapor']){
  gain[k]=1-winner[k]
  use[k]=model.rateScale>0&&base[k]>1e-8&&winner[k]<.97&&winner[k]<control[k]*.99
 }
 return {...legacy,model,use,gain,competition:{scores,winner:winner.mode,origins:[source.at(-17).day,source.at(-9).day],version:mechanism.version}}
}
