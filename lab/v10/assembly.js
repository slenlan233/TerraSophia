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
 const driven=mode==='flux'||mode==='fluxNull'
 if(mode==='boundary'||mode==='fluxNull')sub.edges=[]
 for(let t=1;t<frames.length;t++){
  const a=frames[t-1],b=frames[t]
  for(let i=0;i<a.local.length;i++){
   const x=patchVector(a.local[i]),y=patchVector(b.local[i])
   pairs.push({x,y,p:a.local[i],err:y.map((v,j)=>v-x[j])})
  }
 }
 const mult=[]
 if(mode==='refit'||mode==='flux'){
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
 const driver=driven?boundaryFit10(pairs,moves):null
 return {kind:'assembled',sub,mode,mult,closure,driver,rateScale:mult.length?mean(mult):0}
}
function advanceGraph10(model,x,p){
 const forecast=model.driver&&p?forcingEstimate10(model.driver,p,x):null
 const mid=networkStep(model.sub,x),w=model.sub.weights
 const next=mid.map((v,i)=>{
  const {mu,offset,relax}=model.closure[i]
  const request=forecast?forecast[i]:offset+relax*(mu-v)
  return v+Math.max(-v,request)
 })
 const drift=dot8(w,mid)-dot8(w,x),exchange=dot8(w,next)-dot8(w,mid)
 check(Number.isFinite(exchange)&&Math.abs(drift)<1e-6,'编译后的交换图违反收支约束')
 return {next,exchange,drift}
}
// Historical prefix only. Unseen stations contribute neither rates nor closure.
function replayGraph10(earlier,graph,packet,span){
 const fit=earlier.slice(-64).map(f=>({...f,local:f.local.filter((_,n)=>n%2===0)}))
 const caps=fit.at(-1).local.filter(p=>p.m>.015).map(x=>clamp(x.soil/x.m,40,120))
 const capacity=mean(caps)||70
 const run=mode=>internalRoll({...packet,hydro:{model:localRates10(fit,graph,mode),
  capacity,use:{m:true,vapor:true},threshold:0}},span).main
 return [{kind:'refit',refit:run('refit'),boundary:run('boundary')},{kind:'flux',refit:run('flux'),boundary:run('fluxNull')}]
}
// A constrained three-way mixture per target and horizon. Control for an equally
// flexible model having the same external closure but no internal transfers.
function weightReplay10(pairs,empirical){
 const learn=pairs.filter(p=>p[2]%2===0),valid=pairs.filter(p=>p[2]%2)
 function fit(index){
  let xx=0,xz=0,zz=0,xy=0,zy=0,yy=0
  for(const p of learn){
   const [x,y]=p,z=p[index]
   xx+=x*x;xz+=x*z;zz+=z*z;xy+=x*y;zy+=z*y;yy+=y*y
  }
  let loss=Infinity,best
  for(let j=0;j<=20;j++){
   const beta=j/20,alpha=clamp((xy-beta*xz)/(xx+1e-12),0,1-beta)
   const l=yy-2*(alpha*xy+beta*zy)+alpha*alpha*xx+2*alpha*beta*xz+beta*beta*zz+.01*beta*beta*yy
   if(l<loss){best={alpha,beta};loss=l}
  }
  return best
 }
 const risk=(i,{alpha,beta})=>mean(valid.map(p=>sq(alpha*p[0]+beta*p[i]-p[1])))
 const base={alpha:empirical,beta:0},blend=fit(3),ref=risk(3,base),nullRisk=risk(4,fit(4)),score=risk(3,blend)
 const use=blend.beta>0&&score<.97*ref&&score<.99*nullRisk&&ref>1e-12
 const choice=use?blend:base
 const errors=valid.map(p=>Math.abs(choice.alpha*p[0]+choice.beta*p[3]-p[1])).sort((a,b)=>a-b)
 return {...choice,empirical,radius:errors[Math.floor(.8*errors.length)],risk:{ref,nullRisk,score},n:errors.length}
}
function chooseGraph10(frames,mechanism,legacy){
 const graph=compileGraph10(mechanism)
 if(!graph||frames.length<36||mechanism.day>frames.at(-17).day)return {...legacy,use:{m:false,vapor:false},pendingEvidence:true}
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
