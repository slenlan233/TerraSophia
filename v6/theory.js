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
 const W=16,H=12,ox=clamp(i%w.W-8,0,Math.floor(.72*w.W)-1-W),oy=clamp(Math.floor(i/w.W)-6,0,w.H-H)
 const ids=[],pixels=[]
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const j=(oy+y)*w.W+ox+x
  if(!w.geo.water[j]){ids.push(j);pixels.push(y*W+x)}
 }
 const neighbors=ids.map((j,n)=>w.near(j).map(u=>ids.includes(u)?ids.indexOf(u):n))
 const frames=lab.frames.slice(-23)
 check(frames.length>=12,'推演需要至少 12 次日观测')
 const defs=lab.book.defs,records={},inputs=ids.map(j=>lab.readings(j))
 const select=(row,j)=>j%2===0
 const training=frames.map(f=>({...f,local:f.local.filter(select)}))
 for(const k of twinKeys){
  const rows=toRows(training,k),valid=rows.slice(Math.floor(rows.length*.76))
  const scale=Math.max(1e-5,moment(rows.map(r=>r.y)).sd)
  const base={offset:k,c:0,terms:[],beta:[],cost:0}
  const archived=reuse?lab.book.papers.findLast(p=>p.k===k&&p.status==='支持'&&!p.stale&&!p.test?.failed&&!p.deps.length):null
  const pool=search(rows,{level,offset:k,maxTerms:5,exclude:['day','x','y']})
  const pair=rankModels([base,...pool,...(archived?[{...archived.model,source:archived.id}]:[])],valid)
  const best=pair[0],alt=pair.find(p=>formula(p)!==formula(best))||best
  records[k]={cycle:cycleCandidate(lab.frames,k),best,alt,scale,cap:Math.max(1e-6,2*Math.max(...rows.map(r=>Math.abs(r.y-r.x[k])))),inputs:dependencies(best,defs).filter(u=>u!==k)}
 }
 const clock=search(toRows(lab.frames,'tide').map(r=>({x:{day:r.x.day},y:r.y})),{periodic:true,maxTerms:0})[0]
 return cloneData({day:frames.at(-1).day,records,clock,inputs,defs,ids,neighbors,W,H,ox,oy,pixels})
}
// Detached solver. No world, observation API, daily truth, or exogenous weather tape.
function internalRoll(seed,horizon=96){
 check(inRange(horizon,1,192))
 const {records,clock,neighbors,defs}=seed,keys=Object.keys(records)
 const stencil=Object.keys(seed.inputs[0]).filter(k=>k.startsWith('nb_'))
 function modelRun(alternative){
  let current=seed.inputs,prev=current
  const trajectory=[]
  for(let t=1;t<=horizon;t++){
   const day=seed.day+t,tide=clock.period?predict(clock,{day:day-1}):current[0].tide
   const next=current.map((row,j)=>{
    const x=withHistory(row,prev[j])
    for(const tag of stencil){
     const k=tag.slice(3)
     x[tag]=mean(neighbors[j].map(u=>current[u][k]))
    }
    for(const d of defs)x[d.name]=expr(d.ast,x)
    const y={...row,day,tide}
    for(const k of keys){
     const rec=records[k],model=alternative?rec.alt:rec.best
     // Suppress unbounded integration of a small persistent local bias.
     let value=row[k]+clamp(predict(model,x)-row[k],-rec.cap,rec.cap)/Math.sqrt(1+sq((t-1)/9))
     const start=seed.inputs[j][k]
     if(rec.cycle&&!alternative){
      const season=predict(rec.cycle,{day})-predict(rec.cycle,{day:seed.day})
      value=.68*value+.32*(start+season)
     }else value=start+clamp(value-start,-2.25*rec.scale,2.25*rec.scale)
     const limited=k==='temp'?clamp(value,-65,75):k==='pressure'?clamp(value,-3,3):k==='dust'?clamp(value,0,4):clamp(value)
     check(Number.isFinite(limited),'方程发散')
     y[k]=limited
    }
    return y
   })
   trajectory.push(Object.fromEntries(keys.map(k=>[k,Float32Array.from(next,r=>r[k])])))
   prev=current;current=next
  }
  return trajectory
 }
 return {seed,main:modelRun(false),alternate:modelRun(true),history:[],first:{},actual:null}
}
function scoreTwin(t,now){
 const {seed,history,main,alternate}=t,idx=history.length
 const scores={},actual={}
 for(const k of Object.keys(seed.records)){
  actual[k]=Float32Array.from(now,r=>r[k])
  const rows=now.map((r,j)=>({p:main[idx][k][j],y:r[k],base:seed.inputs[j][k]}))
  const m=metric(rows,false)
  m.spread=Math.sqrt(mean(rows.map((r,j)=>sq(r.p-alternate[idx][k][j]))))
  m.relative=m.rmse/seed.records[k].scale
  scores[k]=m
  if(!t.first[k]&&m.relative>.5){
   const j=rows.reduce((p,v,i)=>Math.abs(v.p-v.y)>Math.abs(rows[p].p-rows[p].y)?i:p,0)
   t.first[k]={dt:idx+1,i:seed.ids[j],error:rows[j].p-rows[j].y,predecessors:seed.records[k].inputs.filter(u=>t.first[u]?.dt<idx+1)}
  }
 }
 history.push(scores);t.actual=actual;return scores
}
function twinSnapshot(t){return t?{...t,first:{...t.first},history:t.history.slice()}:null}
function launchTwin(w,lab,i,horizon=96){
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
  if(lab.book.models.length>80)lab.book.models.shift()
 }
}
function rollTest(w,obs,horizon,opts){
 const t=internalRoll(prepareTwin(w,obs,opts),horizon),truth=w.clone()
 for(let j=0;j<horizon;j++){truth.step();scoreTwin(t,t.seed.ids.map(i=>sense(truth,i)))}
 return t
}
