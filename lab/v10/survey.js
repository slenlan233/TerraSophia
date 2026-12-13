'use strict'
// Instrument package. Western readings have a blind strip between them and the evaluation network.
const publicCell=(w,i)=>inRange(i,0,w.N-1)&&i%w.W<Math.floor(.72*w.W)-1
const heldCell=(w,i)=>i%w.W>=Math.ceil(.78*w.W)+1
function stationIds(w,hold=false){
 const take=hold?21:w.instrument===2?31:55
 const region=w.land.filter(i=>hold?heldCell(w,i):publicCell(w,i))
 const r=rng(hold?418177:99121)
 return Array.from({length:take},(_,j)=>region[Math.floor((j+r())*region.length/take)])
}
const sigma={ice:.14,air:.36,light:.28,leaf:.018,flow:.035,pool:.22,cloud:.045,soil:.4,evap:.045,drain:.03,temp:.45,m:.017,n:.011,s:.008,humid:.019,g:.014,f:.014,dust:.0004,pressure:.012,vapor:.016,snow:.012,organic:.012,hardy:.01}
function sensor(w,i,k,rep=0){
 const v=w.a[k][i]
 if(!w.instrument||!sigma[k])return v
 const code=hash(i^Math.imul(fields.indexOf(k)+1,53087))
 const r=rng(code^Math.imul(w.day+1,91939)^Math.imul(rep,911219))
 const bias=w.instrument===2&&rep===0?(hash(code+239)/4294967296-.5)*2.4:0
 const z=v+(r()+r()+r()-1.5+bias)*sigma[k]*w.instrument
 return k==='temp'||k==='air'||k==='pressure'?z:['ice','flow','pool','light','cloud','soil','evap','drain','vapor','s','dust'].includes(k)?Math.max(0,z):clamp(z)
}
function regionSignals(w,ids){
 let deer=0,wolf=0
 for(const a of w.animals)if(publicCell(w,a.i)){if(a.kind==='wolf')wolf++;else if(a.kind==='deer')deer++}
 const out={day:w.day,tide:w.sky.tide,deer,wolf}
 for(const k of ['m','g','f','humid','fire'])out[k]=mean(ids.map(i=>sensor(w,i,k)))
 return out
}
const surveyKeys=['temp','m','s','f','n','humid','vapor','pressure','snow','organic','dust','g']
function surveyDesign(w){
 const region=w.land.filter(i=>publicCell(w,i)),rank=region.map(i=>[hash(i^4781),i]).sort((a,b)=>a[0]-b[0])
 const count=Math.min(rank.length,w.instrument===2?244:612)
 return rank.slice(0,count).map((v,j)=>({i:v[1],x:v[1]%w.W,y:Math.floor(v[1]/w.W),split:j%5===0?'test':j%5===1?'tune':'fit'}))
}
function sweep(w,sites){
 const matrix={}
 for(const k of [...surveyKeys,"air","light","evap","cloud","leaf","pool"])matrix[k]=Float64Array.from(sites,v=>sensor(w,v.i,k))
 matrix.z=Float64Array.from(sites,v=>w.a.bed[v.i]/1800)
 matrix.lat=Float64Array.from(sites,v=>w.geo.lat[v.i]/90)
 return {day:w.day,matrix}
}
function basis(pt,c){
 const r=c.aspect||1
 const r2=(((pt.x-c.x)/r)**2+((pt.y-c.y)*r)**2)/(c.width**2)
 return Math.exp(-.5*r2)
}
const fieldAt=(field,p)=>sum(field.components.map(c=>basis(p,c)*c.amp))
function attachFields(row,fields){
 for(const v of fields)row['phi'+v.id]=fieldAt(v,row)
 return row
}
function spatialResiduals(sites,frames,k,simple){
 // Predict the contemporaneous spatial profile relative to a common reference level.
 const keys=(simple===2?['z','lat','air','light','cloud','evap','snow','leaf','f','pool']:simple?['z','lat']:['z','lat','f','snow','pressure']).filter(j=>j!==k)
 const fit=[],tune=[],test=[]
 sites.forEach((v,i)=>({fit,tune,test}[v.split].push(i)))
 const profiles=frames.map(({matrix:m})=>{
  const model=fitOLS(keys.map(b=>fit.map(i=>m[b][i])),fit.map(i=>m[k][i]))
  // Huber-style trimmed refit limits leverage of isolated hot spots.
  const res=i=>m[k][i]-model.c-sum(keys.map((b,j)=>model.beta[j]*m[b][i]))
  const kept=fit.slice().sort((i,j)=>Math.abs(res(i))-Math.abs(res(j))).slice(0,Math.floor(fit.length*.86))
  const h=fitOLS(keys.map(b=>kept.map(i=>m[b][i])),kept.map(i=>m[k][i]))
  return sites.map((_,i)=>m[k][i]-h.c-sum(keys.map((b,j)=>h.beta[j]*m[b][i])))
 })
 const split=Math.floor(profiles.length/2)
 const avg=(a,i)=>mean(a.map(r=>r[i]))
 const early=fit.map(i=>avg(profiles.slice(0,split),i)),late=fit.map(i=>avg(profiles.slice(split),i))
 const stability=corr(early,late)
 const residual=sites.map((_,i)=>avg(profiles,i))
 const noise=Math.sqrt(mean(early.map((v,j)=>sq(v-late[j])))/2)
 return {fit,tune,test,stability,noise,residual,profiles}
}
function invertField(sites,frames,k,W,H,extra,simple=false){
 const {fit,tune,test,stability,noise,residual,profiles}=spatialResiduals(sites,frames,k,simple)
 let added=0
 if(extra&&stability>.45){
  const more=extra(k,fit,residual)
  if(more.length){
   added=more.length
   sites=sites.concat(more)
   for(const p of more){
    const j=residual.length
    if(p.split==='fit')fit.push(j)
    else tune.push(j)
    residual.push(p.value)
   }
  }
 }
 const base=mean(tune.map(i=>sq(residual[i])))
 if(base<1e-12||stability<.22)return null
 const components=[],adjusted=residual.slice()
 const scoreAt=(x,y,width,aspect)=>{
  if(x<0||y<0||x>=W*.72||y>=H||width<W*.014||width>W*.16)return null
  const c={x,y,width,aspect}
  let dot=0,norm=0,support=0
  for(const i of fit){const b=basis(sites[i],c);dot+=b*adjusted[i];norm+=b*b;if(b>.24)support++}
  if(norm<.68||support<3)return null
  c.amp=dot/norm;c.gain=dot*c.amp
  return c
 }
 let error=base
 for(let step=0;step<5;step++){
  let best=null
  const tryPoint=(x,y,d,a=1)=>{const p=scoreAt(x,y,d,a);if(p&&p.gain>(best?.gain||0))best=p}
  for(const i of fit)for(const f of [.025,.05,.095])tryPoint(sites[i].x,sites[i].y,W*f)
  if(!best)break
  for(const i of fit.slice().sort((i,j)=>Math.abs(adjusted[j])-Math.abs(adjusted[i])).slice(0,12))
   for(const a of [.62,1.55])for(const d of [.025,.05,.09])tryPoint(sites[i].x,sites[i].y,d*W,a)
  for(const delta of [.018,.009,.0045,.002]){
   const {x,y,width,aspect}=best
   for(const a of [-1,0,1])for(const b of [-1,0,1])for(const c of [-1,0,1])tryPoint(x+a*delta*W,y+b*delta*W,width+c*delta*W*.6,aspect)
  }
  const next=mean(tune.map(i=>sq(adjusted[i]-basis(sites[i],best)*best.amp)))
  if(error-next<Math.max(.018*base,error*.05))break
  error=next;components.push(best)
  for(let i=0;i<sites.length;i++)adjusted[i]-=basis(sites[i],best)*best.amp
 }
 if(!components.length)return null
 const gain=1-error/base
 const alt=components[0]
 const initial=fit.filter(i=>i<profiles[0].length)
 const trace=profiles.map(a=>sum(initial.map(i=>a[i]*basis(sites[i],alt)))/sum(initial.map(i=>sq(basis(sites[i],alt)))))
 const field={k,simple,added,components,stability,noise,gain,quality:gain*Math.max(0,stability)/(1+.025*components.length),trace,day:frames.at(-1).day,n:fit.length,first:frames[0].day}
 return {field,audit:()=>({n:test.length,rmse:Math.sqrt(mean(test.map(i=>sq(adjusted[i])))),base:Math.sqrt(mean(test.map(i=>sq(residual[i]))))})}
}
function inferFields(sites,frames,W,H,extra){
 if(frames.length<6)return []
 return surveyKeys.map(k=>{
  const first=invertField(sites,frames,k,W,H,extra)
  if(first&&first.field.quality>.48)return first
  const second=invertField(sites,frames,k,W,H,null,true)
  const third=invertField(sites,frames,k,W,H,null,2)
  return [first,second,third].filter(Boolean).sort((a,b)=>b.field.quality-a.field.quality)[0]
 }).filter(Boolean).sort((a,b)=>b.field.quality-a.field.quality)
}
function assay(w,sites,v){
 // Revisit a high-amplitude point with independent readouts. This is not proof of a cause.
 const top=v.components[0]
 const candidates=sites.filter(p=>p.split==='fit').sort((a,b)=>basis(b,top)-basis(a,top))
 const i=candidates[0].i,vals=[1,2,3,4].map(r=>sensor(w,i,v.k,r))
 const gap=Math.abs(sensor(w,i,v.k)-mean(vals))
 return {i,gap,spread:moment(vals).sd,ambiguous:gap>Math.abs(top.amp)*.4}
}

// A follow-up field campaign on the current day only. Never read previous states at new points.
function targetedSurvey(w,sites){
 const occupied=new Set(sites.map(p=>p.i))
 return (k,fit,residual)=>{
  const peaks=[]
  for(const j of fit.slice().sort((a,b)=>Math.abs(residual[b])-Math.abs(residual[a]))){
   if(!peaks.some(p=>w.distance(p,sites[j].i)<.14*w.W))peaks.push(sites[j].i)
   if(peaks.length>=3)break
  }
  const more=[]
  for(const p of peaks){
   const list=w.disk(p,Math.ceil(.082*w.W)).filter(i=>publicCell(w,i)&&!w.geo.water[i]&&!occupied.has(i))
   list.sort((a,b)=>hash(a)-hash(b))
   for(const i of list.slice(0,32))if(!more.some(j=>j.i===i))more.push({i,x:i%w.W,y:Math.floor(i/w.W),split:more.length%4?'fit':'tune'})
  }
  if(!more.length)return []
  const keys=['z','lat','f','snow','pressure'].filter(b=>b!==k)
  const row=p=>Object.fromEntries([...keys,k].map(b=>[b,b==='z'||b==='lat'?w.geo[b][p.i]:mean([1,2,3].map(r=>sensor(w,p.i,b,r)))]))
  const base=fit.slice().sort((a,b)=>Math.abs(residual[a])-Math.abs(residual[b])).slice(0,Math.floor(.86*fit.length)).map(j=>row(sites[j]))
  const model=fitOLS(keys.map(b=>base.map(x=>x[b])),base.map(x=>x[k]))
  return more.map(p=>{const x=row(p);return {...p,value:x[k]-model.c-sum(keys.map((b,j)=>model.beta[j]*x[b]))}})
 }
}

// A matched pair challenges the explanation "the gradient is carried by current surface stocks alone".
// Use fitting sites only. Do not give the agent the simulator's latent coordinates.
function challengeField(w,sites,field){
 const fit=sites.filter(p=>p.split==='fit'&&w.disk(p.i,1).every(j=>publicCell(w,j)))
 const high=fit.slice().sort((a,b)=>Math.abs(fieldAt(field,b))-Math.abs(fieldAt(field,a)))[0]
 if(!high)return null
 const amplitude=Math.abs(fieldAt(field,high))
 const discrepancy=p=>Math.abs(w.geo.z[p.i]-w.geo.z[high.i])+Math.abs(w.geo.lat[p.i]-w.geo.lat[high.i])/90
 const low=fit.filter(p=>w.distance(p.i,high.i)>4&&Math.abs(fieldAt(field,p))<amplitude*.12).sort((a,b)=>discrepancy(a)-discrepancy(b))[0]
 if(!low)return null
 const samples=[high,low].map(({i})=>{const {z:a,p}=tile10(w,i);return {a,b:a.clone(),p}}),settings={}
 for(const key of controls){
  const v=clamp((sensor(w,high.i,key)+sensor(w,low.i,key))/2)
  settings[key]=v
  for(const {b,p} of samples)b.intervene(p,key,v,1)
 }
 const contrast=u=>sensor(samples[0][u],samples[0].p,field.k)-sensor(samples[1][u],samples[1].p,field.k)
 const curve=[]
 for(let d=0;d<=3;d++){
  if(d)for(const {a,b} of samples){a.step();b.step()}
  const reference=contrast('a'),treated=contrast('b')
  curve.push({d,reference,treated,effect:treated-reference})
 }
 const {treated,reference}=curve.at(-1)
 const resolution=Math.max(1e-6,field.noise,field.assay.spread)*2
 const conclusion=Math.abs(reference)<=resolution?'参照差异过小':Math.abs(treated)<=resolution?'重置后差异不明显':Math.sign(treated)!==Math.sign(reference)?'差异反向':Math.abs(treated)<Math.abs(reference)*.5?'差异减弱':'差异仍在'
 return {domain:"fixed-sky-5x5",high:high.i,low:low.i,matchDistance:discrepancy(low),settings,radius:1,curve,resolution,conclusion,cost:6}
}
