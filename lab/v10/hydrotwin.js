'use strict'
// Five observed stocks. The unresolved exchange with depth, adjacent cells and
// atmospheric forcing is deliberately kept separate from the fitted internal edges.
const patchStocks=['pool','soil','q','cloud','ice']
function patchVector(x){return [x.pool,x.soil,x.vapor*50,x.cloud,x.ice]}
function patchEdges(net){
 const keys=patchStocks
 return {keys,weights:keys.map(k=>net.weights[net.keys.indexOf(k)]),
  edges:net.edges.filter(e=>keys.includes(e.from)&&keys.includes(e.to)).map(e=>({...e,i:keys.indexOf(e.from),j:keys.indexOf(e.to)}))}
}
function learnPatch(frames,net){
 const sub=patchEdges(net),rows=[]
 for(let t=0;t<frames.length-1;t++)frames[t].local.forEach((p,i)=>{
  const x=patchVector(p),y=patchVector(frames[t+1].local[i]),base=networkStep(sub,x)
  rows.push({x,p,raw:y.map((v,j)=>v-x[j]),internal:base.map((v,j)=>v-x[j])})
 })
 // One shared transfer multiplier preserves edge balance across all stocks.
 let xx=0,xy=0
 for(const r of rows){xx+=dot8(r.internal,r.internal);xy+=dot8(r.internal,r.raw)}
 const rateScale=clamp(xy/(xx+1e-12))
 for(const r of rows)r.delta=r.raw.map((v,j)=>v-rateScale*r.internal[j])
 const names=['temp','light','rain','g','leaf','m','humid','drain']
 const features=(p,x)=>x.map(v=>Math.log1p(v)).concat(names.map(k=>p[k]))
 const X=rows.map(r=>features(r.p,r.x))
 const moments=X[0].map((_,i)=>moment(X.map(v=>v[i])))
 const mu=moments.map(x=>x.m),sd=moments.map(x=>Math.max(.02,x.sd))
 const points=X.map(x=>x.map((z,i)=>clamp((z-mu[i])/sd[i],-4,4)))
 const centers=clusterVectors(points,Math.min(22,Math.floor(Math.sqrt(rows.length/4))))
 const bins=centers.map(()=>[])
 rows.forEach((r,j)=>bins[nearest(points[j],centers)].push(r))
 function avgDelta(rs){return patchStocks.map((_,j)=>mean(rs.map(x=>x.delta[j])))}
 const closure=bins.map((rs,i)=>({center:centers[i],delta:avgDelta(rs),n:rs.length})).filter(b=>b.n)
 return {sub,rateScale,closure,mu,sd,names}
}
function patchAdvance(model,p,x){
 if(model.kind==='assembled')return advanceGraph10(model,x,p)
 const z=x.map(v=>Math.log1p(v)).concat(model.names.map(k=>p[k])).map((v,i)=>clamp((v-model.mu[i])/model.sd[i],-4,4))
 let total=0
 const ext=x.map(()=>0)
 for(const b of model.closure){
  let d=1
  for(let i=0;i<z.length;i++)d+=sq(z[i]-b.center[i])
  const weight=1/(d*d)
  total+=weight
  for(let i=0;i<ext.length;i++)ext[i]+=weight*b.delta[i]
 }
 const internal=networkStep(model.sub,x).map((v,j)=>x[j]+model.rateScale*(v-x[j])),next=internal.map((v,i)=>Math.max(0,v+ext[i]/total))
 const w=model.sub.weights
 return {next,exchange:dot8(w,next)-dot8(w,internal),drift:dot8(w,internal)-dot8(w,x)}
}
function fieldProjection(packet,trajectory){
 const {inputs,hydro}=packet
 let drift=0,external=0
 const result=[],x=inputs.map(patchVector)
 for(let t=0;t<trajectory.length;t++){
  const m=[],vapor=[],exchange=[]
  inputs.forEach((init,j)=>{
   const p={...init}
   if(t)for(const k of Object.keys(trajectory[t-1]))p[k]=trajectory[t-1][k][j]
   const capacity=init.m>.015&&init.soil>0?clamp(init.soil/init.m,40,120):hydro.capacity
   p.m=x[j][1]/capacity
   const r=patchAdvance(hydro.model,p,x[j]);x[j]=r.next
   drift=Math.max(drift,Math.abs(r.drift));external+=Math.abs(r.exchange)
   m.push(clamp(x[j][1]/capacity));vapor.push(x[j][2]/50);exchange.push(r.exchange)
  })
  result.push({m:Float64Array.from(m),vapor:Float64Array.from(vapor),exchange:Float64Array.from(exchange)})
 }
 return {result,drift,external:external/inputs.length/result.length}
}
function hydroPacket(frames,mechanism,calibration=null){
 if(!compileGraph10(mechanism)||frames.length<32)return null
 const source=frames.slice(-55),caps=source.at(-11).local.filter(p=>p.m>.015).map(r=>clamp(r.soil/r.m,40,120))
 const net=mechanism.net,capacity=mean(caps)||70
 // Internal validation uses prior observations only, no observed path during rollout.
 const cut=source.length-10,prefix=source.slice(0,cut),inputs=prefix.at(-1).local
 const model=learnPatch(prefix,net)
 const test=fieldProjection({inputs,hydro:{model,capacity}},Array.from({length:10},()=>({})))
 const gain={},use={}
 for(const k of ['m','vapor']){
  let base=0,err=0
  for(let t=0;t<10;t++)source[cut+t].local.forEach((p,j)=>{
   base+=sq(inputs[j][k]-p[k]);err+=sq(test.result[t][k][j]-p[k])
  })
  gain[k]=1-err/(base+1e-12);use[k]=model.rateScale>0&&base>1e-8&&gain[k]>.03
 }
 const levels=source.flatMap(f=>f.local.map(x=>x.m)).sort((a,b)=>a-b)
 const h=chooseGraph10(frames,mechanism,{model:learnPatch(source,net),capacity,gain,use,threshold:levels[Math.floor(.25*levels.length)],day:mechanism.day})
 if(!calibration?.prior){
  if(h.pendingEvidence)return null
  return h
 }
 check(calibration.prior.version===mechanism.version&&calibration.prior.day===mechanism.day,'校准时图版本不一致')
 const model2=localRates10(frames.slice(-64),compileGraph10(mechanism),calibration.prior.model)
 const activated=Object.fromEntries(twinKeys.map(k=>[k,calibration.bands.some(b=>b.fields[k].beta>0)]))
 return {...h,model:model2,stack:true,use:activated}
}
function fuseForecast(packet,roll){
 const hyd=fieldProjection(packet,roll.main),threshold=packet.hydro.threshold
 roll.hydrology=hyd
 for(let t=0;t<roll.main.length;t++){
  const x=hyd.result[t],raw=roll.main[t]
  x.reference={m:raw.m.slice(),vapor:raw.vapor.slice()}
  for(const k of ['m','vapor'])if(packet.hydro.use[k])raw[k]=x[k].slice()
  x.event=Float64Array.from(x.m,(q,j)=>((q<threshold)+(x.reference.m[j]<threshold)+(roll.alternate[t].m[j]<threshold))/3)
 }
 return roll
}
function hydroScore(t,now,idx){
 const x=t.hydrology.result[idx],cut=t.seed.hydro.threshold
 const brier=get=>mean(now.map((p,j)=>sq(get(j)-Number(p.m<cut))))
 return {network:rms8(now.map((p,j)=>x.m[j]-p.m)),reference:rms8(now.map((p,j)=>x.reference.m[j]-p.m)),brier:brier(j=>x.event[j]),persist:brier(j=>+(t.seed.inputs[j].m<cut)),frequency:mean(now.map(p=>+(p.m<cut))),forecast:mean(x.event)}
}
