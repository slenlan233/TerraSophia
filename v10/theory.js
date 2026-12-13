'use strict'
// Compiler. The only world information used here is public geometry and permitted measurements at the origin.
const twinKeys=['temp','m','humid','vapor','pressure','g','f','s','n','dust','hardy','organic','snow']
function dependencies(m,defs){
 const keys=new Set(),seen=new Set()
 function visit(t){
  if(typeof t==='string'){
   const d=defs.find(v=>v.name===t)
   if(d){if(seen.has(t))return;seen.add(t);walk(d.ast);return}
   keys.add(t.replace(/^(nb_|lag_)/,''));return
  }
  if(t?.model){inspect(t.model);return}
  if(t){visit(t.a);visit(t.b)}
 }
 const walk=t=>Array.isArray(t)?t.slice(1).forEach(walk):visit(t)
 function inspect(v){if(v.ast!=null)walk(v.ast);else v.terms.forEach(visit)}
 inspect(m);return [...keys]
}
// Station-mean forcing is admitted only when it beats a frozen level across a later time block.
function cycleCandidate(frames,k){
 if(frames.length<55)return null
 frames=frames.slice(-144)
 const points=frames.map(f=>({x:{day:f.day},y:mean(f.local.map(x=>x[k]))}))
 const cut=Math.floor(.75*points.length),train=points.slice(0,cut),valid=points.slice(cut)
 const baseline=mean(valid.map(p=>sq(p.y-train.at(-1).y)))
 let best=null
 for(let d=6;d<=train.length*1.45;d+=.5){
  const terms=['sin','cos'].map(op=>({op,a:'day',v:d}))
  const h={terms,...fitOLS(terms.map(t=>train.map(r=>termValue(t,r.x))),train.map(r=>r.y))}
  h.err=mean(losses(h,train))
  if(!best||best.err>h.err)best=h
 }
 if(baseline<1e-10||best.err>.38*sq(moment(train.map(p=>p.y)).sd)||mean(losses(best,valid))>.54*baseline)return null
 return best
}
function prepareTwin(w,lab,{i=lab.ids[0],reuse=true,level=1}={}){
 check(publicCell(w,i)&&!w.geo.water[i],'请先选中公开区陆地')
 const W=24,H=18,ox=clamp(i%w.W-12,0,Math.floor(.72*w.W)-1-W),oy=clamp(Math.floor(i/w.W)-9,0,w.H-H)
 const ids=[],pixels=[]
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const j=(oy+y)*w.W+ox+x
  if(!w.geo.water[j]){ids.push(j);pixels.push(y*W+x)}
 }
 const neighbors=ids.map((j,n)=>w.near(j).map(u=>ids.includes(u)?ids.indexOf(u):n))
 const packet=compileFields(lab,level,reuse)
 const inputs=ids.map(j=>lab.readings(j))
 const calibration=hindcast(lab.frames,level,lab.book.processes?.at(-1))
 const hydro=hydroPacket(lab.frames,lab.book.processes?.at(-1),calibration)
 return cloneData({...packet,hydro,inputs,ids,neighbors,W,H,ox,oy,pixels,calibration})
}
function compileFields(lab,level,reuse){
 const frames=lab.frames.slice(-23)
 check(frames.length>=12,'推演需要至少 12 次日观测')
 const defs=lab.book.defs,records={}
 const select=(row,j)=>j%2===0
 const training=frames.map(f=>({...f,local:f.local.filter(select)}))
 for(const k of twinKeys){
  // Inner search ranks candidates on its own validation data. Reserve complete later days for the outer comparison.
  const cut=Math.floor((training.length-1)*.79)
  const rows=toRows(training.slice(0,cut+1),k),valid=toRows(training,k).slice(cut*(globalTarget(k)?1:training[0].local.length))
  const scale=Math.max(1e-5,moment(rows.map(r=>r.y)).sd)
  const base={offset:k,c:0,terms:[],beta:[],cost:0}
  const archived=reuse?lab.book.papers.findLast(p=>p.k===k&&p.status==='支持'&&!p.stale&&!p.test?.failed&&!p.deps.length):null
  const pool=search(rows,{level,offset:k,maxTerms:5,exclude:['day','x','y']})
  const pair=rankModels([base,...pool,...(archived?[{...archived.model,source:archived.id}]:[])],valid)
  const best=pair[0],alt=pair.find(p=>formula(p)!==formula(best))||best
  records[k]={cycle:cycleCandidate(lab.frames,k),best,alt,scale,cap:Math.max(1e-6,2*Math.max(...rows.map(r=>Math.abs(r.y-r.x[k])))),inputs:dependencies(best,defs).filter(u=>u!==k)}
 }
 const system=lab.book.campaigns?.at(-1),macro=system?.macro.passed?system.macro:null
 const guide=trajectoryGuide(lab.frames)
 const clock=search(toRows(lab.frames.slice(-96),'tide').map(r=>({x:{day:r.x.day},y:r.y})),{periodic:true,maxTerms:0})[0]
 return cloneData({day:frames.at(-1).day,records,macro,guide,clock,defs})
}
// Detached solver. No world, observation API, daily truth, or exogenous weather tape.
function internalRoll(seed,horizon=96){
 check(inRange(horizon,1,192))
 const {records,clock,neighbors,defs}=seed,keys=Object.keys(records)
 const net=seed.hydro,hydrology=net?{drift:0,external:0,result:[]}:null
 const stencil=Object.keys(seed.inputs[0]).filter(k=>k.startsWith('nb_'))
 function modelRun(alternative,physical=false){
  let current=seed.inputs,prev=current
  const trajectory=[]
  const stocks=physical?current.map(patchVector):null
  const caps=stocks&&current.map(p=>p.m>.015?clamp(p.soil/p.m,40,120):net.capacity)
  for(let t=1;t<=horizon;t++){
   if(stocks&&net.model.driver){
    const lateral=soilFaces10(stocks,caps,neighbors,net.model.driver.face)
    hydrology.faceResidual=Math.max(hydrology.faceResidual||0,Math.abs(sum(lateral)))
    hydrology.turnover=(hydrology.turnover||0)+sum(lateral.map(Math.abs))/(2*stocks.length*horizon)
   }
   const day=seed.day+t,tide=clock.period?predict(clock,{day:day-1}):current[0].tide
   const plane=stocks?{m:[],vapor:[],reference:{m:[],vapor:[]},exchange:[]}:null
   const next=current.map((row,j)=>{
    const x=withHistory(row,prev[j])
    for(const tag of stencil){
     const k=tag.slice(3)
     x[tag]=mean(neighbors[j].map(u=>current[u][k]))
    }
    for(const d of defs)x[d.name]=expr(d.ast,x)
    const y={...row,day,tide}
    const state=seed.macro&&!alternative?seed.macro.means[stateId(x,seed.macro)]:null
    if(state)y.leaf=clamp(row.leaf+.25*state[3])
    for(const tag of ['air','light','rain','cloud','soil','pool','evap','drain']){
     const item=seed.guide[tag]
     if(item?.cycle)y[tag]=tag==='air'?seed.inputs[j][tag]+seasonDiff(item,t):Math.max(0,seed.inputs[j][tag]+seasonDiff(item,t))
    }
    for(const k of keys){
     const rec=records[k],model=alternative?rec.alt:rec.best
     // Suppress unbounded integration of a small persistent local bias.
     let value=row[k]+clamp(predict(model,x)-row[k],-rec.cap,rec.cap)/Math.sqrt(1+sq((t-1)/9))
     const start=seed.inputs[j][k]
     if(rec.cycle&&!alternative){
      const season=predict(rec.cycle,{day})-predict(rec.cycle,{day:seed.day})
      value=.68*value+.32*(start+season)
     }else value=start+clamp(value-start,-2.25*rec.scale,2.25*rec.scale)
     if(!alternative){
      const h=seed.guide[k],m=['m','temp','g'].indexOf(k)
      if(state&&m>=0)value+=.025*state[m]/Math.sqrt(t)
      if(h.cycle){
       const mix=h.weight*(1-Math.exp(-t/5))
       value=value*(1-mix)+(start+seasonDiff(h,t))*mix
      }else if(!rec.cycle)value=start+(value-start)/(1+sq((t-1)/28)*.14)
      const relax=.008*h.mixing*(1-Math.exp(-t/18))
      const target=h.cycle? h.average+(h.cycle[(t-1)%h.cycle.length]-h.average)*h.weight:h.average
      value+=relax*(target-value)
     }
     const limited=k==='temp'?clamp(value,-65,75):k==='pressure'?clamp(value,-3,3):['dust','s','vapor'].includes(k)?clamp(value,0,4):clamp(value)
     check(Number.isFinite(limited),'方程发散')
     y[k]=limited
    }
    if(stocks){
     const cap=seed.inputs[j].m>.015?clamp(seed.inputs[j].soil/seed.inputs[j].m,40,120):net.capacity
     const h=patchAdvance(net.model,x,stocks[j]);stocks[j]=h.next
     const [pool,soil,q,cloud,ice]=h.next
     const bridge={m:clamp(soil/cap),vapor:q/50}
     for(const key of ['m','vapor']){
      plane.reference[key].push(y[key]);plane[key].push(bridge[key])
      if(net.stack||net.use[key])y[key]=bridge[key]
     }
     // Accepted transfers are coupled before the next ecological and spatial stencil.
     if(net.stack||net.use.m||net.use.vapor)Object.assign(y,{pool,soil,cloud,ice})
     plane.exchange.push(h.exchange)
     hydrology.drift=Math.max(hydrology.drift,Math.abs(h.drift))
     hydrology.external+=Math.abs(h.exchange)/(current.length*horizon)
    }
    return y
   })
   if(plane)hydrology.result.push(plane)
   trajectory.push(Object.fromEntries(keys.map(k=>[k,Float64Array.from(next,r=>r[k])])))
   prev=current;current=next
  }
  return trajectory
 }
 const main=modelRun(false,!!net&&!net.stack),alternate=modelRun(true)
 // Distinct physical and statistical trajectories, both closed after release.
 // Mixtures are issued as forecasts only. Neither integrator consumes a blended state.
 const coupled=net?.stack?modelRun(false,true):null
 if(seed.calibration)for(let j=0;j<horizon;j++)for(const k of keys){
  if(net?.use[k]&&!coupled)continue
  if(coupled){
   const {alpha,beta}=calibrationAt(seed,j+1,k)
   const x=main[j][k],y=coupled[j][k]
   if(k==='m'||k==='vapor')hydrology.result[j].reference[k]=x.slice()
   for(let n=0;n<x.length;n++){
    const initial=seed.inputs[n][k]
    x[n]=initial+alpha*(x[n]-initial)+(beta||0)*(y[n]-initial)
   }
   continue
  }
  const c=calibrationAt(seed,j+1,k),alpha=c.empirical??c.alpha
  const a=main[j][k]
  for(let n=0;n<a.length;n++)a[n]=seed.inputs[n][k]+alpha*(a[n]-seed.inputs[n][k])
 }
 const roll={seed,main,alternate,history:[],first:{},actual:null}
 if(net){
  roll.hydrology=hydrology
  hydrology.result.forEach((x,t)=>{
   x.event=Float64Array.from(x.m,(q,j)=>((q<net.threshold)+(x.reference.m[j]<net.threshold)+(alternate[t].m[j]<net.threshold))/3)
  })
 }
 return roll
}
function scoreTwin(t,now){
 const {seed,history,main,alternate}=t,idx=history.length
 const scores={},actual={}
 for(const k of Object.keys(seed.records)){
  actual[k]=Float64Array.from(now,r=>r[k])
  const rows=now.map((r,j)=>({p:main[idx][k][j],y:r[k],base:seed.inputs[j][k]}))
  const m=metric(rows,false)
  m.spread=Math.sqrt(mean(rows.map((r,j)=>sq(r.p-alternate[idx][k][j]))))
  const guide=seed.guide[k]
  m.climate=Math.sqrt(mean(rows.map(r=>sq(r.y-guide.average))))
  m.season=guide.cycle?Math.sqrt(mean(rows.map(r=>sq(r.y-r.base-seasonDiff(guide,idx+1))))):null
  if(seed.calibration&&(!seed.hydro?.use[k]||seed.hydro.stack)){
   const c=calibrationAt(seed,idx+1,k)
   m.alpha=c.alpha;m.beta=c.beta||0;m.radius=c.radius;m.coverage=mean(rows.map(r=>+(Math.abs(r.p-r.y)<=c.radius)))
  }
  m.relative=m.rmse/seed.records[k].scale
  scores[k]=m
  if(!t.first[k]&&m.relative>.5){
   const j=rows.reduce((p,v,i)=>Math.abs(v.p-v.y)>Math.abs(rows[p].p-rows[p].y)?i:p,0)
   t.first[k]={dt:idx+1,i:seed.ids[j],error:rows[j].p-rows[j].y,predecessors:seed.records[k].inputs.filter(u=>t.first[u]?.dt<idx+1)}
  }
 }
 if(t.hydrology)scores.m.process=hydroScore(t,now,idx)
 history.push(scores);t.actual=actual;return scores
}
function twinSnapshot(t){return t?{...t,first:{...t.first},history:t.history.slice()}:null}
function launchTwin(w,lab,i,horizon=96){
 check(!lab.twin||lab.twin.history.length===lab.twin.main.length,'预测尚未到期')
 const seed=prepareTwin(w,lab,{i})
 lab.charge(20+Math.ceil(seed.ids.length*horizon/250))
 lab.twin=internalRoll(seed,horizon)
 lab.book.notes.push({day:w.day,text:'冻结 '+seed.ids.length+' 个公开点的方程，外推 '+horizon+' 天'})
}
function advanceTwin(w,lab){
 const t=lab.twin
 if(!t||t.history.length>=t.main.length)return
 check(t.seed.day+t.history.length+1===w.day,'推演时钟不同步')
 const scores=scoreTwin(t,t.seed.ids.map(j=>sense(w,j))),dt=t.history.length
 for(const [k,m] of Object.entries(scores))lab.book.gaps[k]=Math.min(6,m.relative)
 if([1,5,30,96,t.main.length].includes(dt)){
  const worst=Object.keys(scores).sort((a,b)=>scores[b].relative-scores[a].relative)[0]
  lab.book.models.push({day:w.day,origin:t.seed.day,dt,scores,worst,first:cloneData(t.first),equations:dt===1?t.seed.records:undefined})

 }
}
function rollTest(w,obs,horizon,opts){
 const t=internalRoll(prepareTwin(w,obs,opts),horizon),truth=w.clone()
 for(let j=0;j<horizon;j++){truth.step();scoreTwin(t,t.seed.ids.map(i=>sense(truth,i)))}
 return t
}

// Infer periodic forcing from the mean of public sensors. Fit a lag on a prefix before estimating shrinkage.
function trajectoryGuide(frames){
 const result={}
 for(const k of [...twinKeys,'air','light','cloud','rain','soil','pool','evap','drain']){
  const z=frames.map(f=>mean(f.local.map(x=>x[k]))),n=z.length,cut=Math.floor(n*.81)
  let lag=null,best=.68
  const train=z.slice(0,cut)
  for(let p=12;p<=cut*.75;p++){
   const c=corr(train.slice(p),train.slice(0,-p))
   if(c>best){lag=p;best=c}
  }
  const spatial=mean(frames.map(f=>sq(moment(f.local.map(x=>x[k])).sd)))
  const temporal=sq(moment(z).sd)
  const h=result[k]={average:mean(z),weight:0,mixing:temporal/(temporal+spatial+1e-9)}
  if(lag){
   const truth=z.slice(cut).map(v=>v-z[cut-1]),forecast=truth.map((_,i)=>z[cut-lag+i%lag]-z[cut-1])
   const skill=1-sum(truth.map((v,j)=>sq(v-forecast[j])))/(1e-10+sum(truth.map(sq)))
   h.weight=clamp(skill);h.cycle=z.slice(-lag);h.validation=skill
  }
 }
 return result
}
function seasonDiff(h,t){return h.cycle[(t-1)%h.cycle.length]-h.cycle.at(-1)}

// Simulate a past forecasting origin with a new fit. Strip all features reconstructed later.
// Select an output blend, never feed an observation into either autonomous trajectory.
function hindcast(frames,level,mechanism){
 if(frames.length<32)return null
 const span=Math.min(96,Math.floor(frames.length*.48)),cut=frames.length-span
 const earlier=frames.slice(0,cut).map(f=>({...f,local:f.local.map(x=>Object.fromEntries(Object.entries(x).filter(([k])=>!/^phi|^D\d/.test(k))))}))
 const packet=compileFields({frames:earlier,book:{defs:[]}},level,false)
 packet.inputs=earlier.at(-1).local
 packet.neighbors=packet.inputs.map((_,j)=>[j,j,j,j])
 const sim=internalRoll(packet,span)
 const graph=mechanism?.day<=packet.day?compileGraph10(mechanism):null
 const options=graph?replayGraph10(earlier,graph,packet,span):[null]
 const scores=[]
 for(const checkRuns of options){
 const candidate=[]
 let from=0
 for(const end of [...new Set([1,5,15,35,span].filter(v=>v<=span))]){
  const band={end,fields:{}}
  for(const k of twinKeys){
   const pairs=[]
   for(let j=from;j<end;j++)for(let n=0;n<packet.inputs.length;n++){
    const x=packet.inputs[n][k]
    pairs.push([sim.main[j][k][n]-x,frames[cut+j].local[n][k]-x,n,
     checkRuns?checkRuns.refit[j][k][n]-x:0,checkRuns?checkRuns.boundary[j][k][n]-x:0])
   }
   const train=pairs.filter(p=>p[2]%2===0)
   const aa=sum(train.map(p=>p[0]*p[0])),ay=sum(train.map(p=>p[0]*p[1]))
   const alpha=clamp(ay/(aa+1e-12))
   const error=pairs.filter(p=>p[2]%2).map(p=>Math.abs(p[0]*alpha-p[1])).sort((a,b)=>a-b)
   band.fields[k]=checkRuns?weightReplay10(pairs,alpha):{alpha,radius:error[Math.floor(.8*error.length)]}
  }
  candidate.push(band);from=end
 }
 // Model family is common to the whole trajectory. Selection uses public hindcasts only.
 let gain=0
 if(checkRuns)for(const band of candidate)for(const k of ['m','vapor']){
  const c=band.fields[k]
  if(c.beta>0)gain+=1-c.risk.score/c.risk.ref
 }
 scores.push({model:checkRuns?.kind,gain,candidate})
 }
 const best=scores.reduce((a,b)=>a.gain>=b.gain?a:b)
 return {origin:packet.day,span,bands:best.candidate,comparison:scores.map(({model,gain})=>({model,gain})),prior:graph?{version:mechanism.version,day:mechanism.day,model:best.model}:null}
}
function calibrationAt(seed,t,k){
 const b=seed.calibration.bands
 return (b.find(h=>t<=h.end)||b.at(-1)).fields[k]
}
