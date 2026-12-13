'use strict'
const assert=require('node:assert/strict')
const {World,Observatory,Branches,pack,unpack,fields,benchmark,aggregate,search,predict,stationIds,formula}=require('./build_v6')
const fs=require('node:fs')
let report={runtime:process.version,performance:[],periods:[],trials:[],iterations:0,maxResidual:0}
function checkWorld(w,n){
 const t=performance.now()
 for(let j=0;j<n;j++){
  w.step();report.iterations++
  const d=w.ledger
  report.maxResidual=Math.max(report.maxResidual,Math.abs(d.residual))
  assert(Math.abs(d.residual)<.00005)
  if(j%23===0||j===n-1){
   for(const k of fields)for(const a of w.a[k]){
    assert(Number.isFinite(a))
    if(!['temp','fire','dust','pressure'].includes(k))assert(a>=-1e-6&&a<=1.000001,k)
   }
   for(const v of w.animals)assert(!w.geo.water[v.i])
  }
 }
 return (performance.now()-t)/n
}
const {jsonTool,ResearchSession,invalidation,publicCell,internalRoll,prepareTwin,rollTest,stressTrial,doseSeries,transfer,expr}=require('./build_v6')
async function run(){
for(let size=0;size<4;size++){
 const w=new World({size,seed:42})
 for(let n=0;n<12;n++)w.step()
 let t=performance.now()
 for(let n=0;n<65;n++)w.step()
 report.performance.push({cells:w.N,ms:(performance.now()-t)/65})
}
for(let preset=0;preset<4;preset++)for(const seed of [0,43,785]){
 const w=new World({preset,seed,size:0,mode:seed%3})
 checkWorld(w,400)
 const u=w.clone();w.step();u.step();assert.deepEqual(w.a,u.a);assert.deepEqual(w.animals,u.animals)
}
checkWorld(new World({seed:37,size:3,mode:2}),115)
for(let mode=0;mode<3;mode++)for(const seed of [2,6,11,23,42,178]){
 const w=new World({size:0,mode,seed}),s=new Observatory(w)
 for(let i=0;i<80;i++)s.step()
 const m=s.dispatch('plan_research',{k:'tide'}).model
 for(let i=0;i<5;i++)s.step()
 const p=s.book.papers.at(-1)
 report.periods.push({mode,seed,truePeriod:w.law.period,period:m.period||null,skill:p.public.skill,rmse:p.public.rmse,multi:p.multi})
 if(mode===0){assert.equal(w.law.period,m.period);assert(p.multi<1e-5)}
}
{
 const w=new World({size:0}),s=new Observatory(w)
 const i=s.ids[0]
 for(let j=0;j<32;j++)s.step()
 const original=structuredClone(pack(w,s,i))
 const b=new Branches(w,i,'m')
 b.simulate(3);assert.deepEqual(b.a.a,b.b.a)
 assert.deepEqual(original,pack(w,s,i))
 assert(!s.call('read_law').ok);assert(!s.call('observe_region',{i,radius:48}).ok)
 assert(!s.call('observe_region',{i:stationIds(w,true)[0]}).ok)
 assert(!s.call('register_hypothesis',{k:'n',factor:'constructor',slope:1,intercept:0}).ok)
 const obs=s.dispatch('observe_region',{i,radius:1});assert(!/seed|law|phase|heat|porous|down|site/.test(JSON.stringify(obs)))
 s.dispatch('create_experiment',{i,k:'m'});s.dispatch('intervene',{key:'m',value:.01})
 s.dispatch('simulate',{days:2})
 assert(!s.call('simulate',{days:95}).ok)
 assert.deepEqual(w.a,original.a);assert.equal(w.day,32)
 s.dispatch('register_hypothesis',{k:'m',factor:'m',intercept:5,slope:1})
 for(let j=0;j<5;j++)s.step()
 assert.equal(s.book.papers[0].status,'失配')
 s.dispatch('plan_research',{k:'m'});assert.equal(s.pending.level,1)
 s.step();s.step()
 const saved=structuredClone(pack(w,s,i)),copy=unpack(saved)
 for(let j=0;j<3;j++){s.step();copy.obs.step()}
 assert.deepEqual(w.a,copy.w.a);assert.deepEqual(s.book,copy.obs.book)
 s.dispatch('plan_research',{k:'m'});assert.equal(s.pending.used,2)
 assert(!s.call('plan_research',{k:'dust'}).ok)

 s.dispatch('forecast_patch',{i,days:30});s.step()
 const detached=s.dispatch('read_forecast',{k:'g',days:30})
 assert.deepEqual(detached.prediction,Array.from(s.twin.main[29].g))
 assert(!s.call('read_forecast',{k:'g',days:31}).ok)
 const buf=structuredClone(pack(w,s,i)),loaded=unpack(buf)
 for(let j=0;j<6;j++){s.step();loaded.obs.step()}
 assert.deepEqual(w.a,loaded.w.a);assert.deepEqual(s.book,loaded.obs.book);assert.deepEqual(s.twin,loaded.obs.twin)
 const snap=structuredClone(w.a)
 const a=doseSeries(w,s,i,'m','g'),d=doseSeries(w,s,i,'m','g')
 assert.deepEqual(a,d);assert.deepEqual(snap,w.a)
 report.dose=a.series.map(v=>({value:v.value,curve:v.curve}))
 assert(!s.call('register_expression',{ast:['add',1,'heat'],k:'g'}).ok)
 for(const ast of [['constructor',1],['add','m'],['log','m'],['mul','prototype','m'],1e7,{},null])assert(!s.call('define_variable',{ast}).ok)
 assert(!s.call('define_variable',{ast:JSON.parse('{"__proto__":5}')}).ok)
 const api=(name,args={})=>JSON.parse(jsonTool(s,JSON.stringify({v:1,id:7,name,args})))
 assert(api('observe_region',{i}).ok);assert(!api('world').ok)
 assert(!JSON.parse(jsonTool(s,'x')).ok)
 assert(!JSON.parse(jsonTool(s,' '.repeat(8200))).ok)
 assert(!api('forecast_patch',{i:stationIds(w,true)[0],days:3}).ok)
 const session=new ResearchSession(s)
 let captured,tries=0
 const ast=['mul','m',['sub',1,'s']]
 const decision={name:'define_variable',args:{ast}}
 const res=await session.run(async hook=>{
  captured=hook
  if(++tries===1)throw Error('temporary')
  assert.throws(()=>hook('define_variable',{ast}))
  return decision
 })
 assert(res.ok&&tries===2);assert.throws(()=>captured('get_fields'))
 const x=s.dispatch('observe_region',{i})[0].x;assert.equal(x.D1,expr(ast,x))
 const pending=()=>new Promise(()=>{})
 await assert.rejects(session.run(pending,{timeout:12,retries:0}),/timeout/)
 let promise=session.run(pending);session.cancel();await assert.rejects(promise)
 let attempt=0
 promise=session.run(()=>++attempt===1?pending():decision)
 await Promise.resolve();session.pause();await assert.rejects(promise);assert((await session.resume()).ok)
 const result=await session.run(()=>({name:'register_expression',args:{ast:['add','g',['mul',.01,'D1']],k:'g'}}))
 assert(result.ok)
 for(let j=0;j<5;j++)s.step()
 assert(Number.isFinite(s.book.papers.at(-1).public.rmse))
 s.budget=s.book.spent;assert(!s.call('observe_history').ok)
 report.protocol={retry:tries,timeout:true,cancel:true,pauseResume:true,ast:true,budget:true,restoredTwin:true}
}
const papers=[{id:1,deps:[]},{id:2,deps:[1]},{id:3,deps:[2]},{id:4,deps:[]}]
assert.deepEqual(invalidation(papers,1),[1,2,3]);assert(!papers[3].stale)
report.sources=[];report.twins=[]
for(const mode of [1,2])for(const seed of [42,2,11,99,1207,9031,771,892]){
 const w=new World({size:0,seed,mode,instrument:mode===2?2:0}),s=new Observatory(w)
 for(let j=0;j<36;j++)s.step()
 const candidates=s.dispatch('infer_field'),f=candidates.find(p=>p.k==='temp')
 if(candidates[0]?.challenge)assert.equal(candidates[0].challenge.curve.length,4)
 const centers=w.sources.filter(p=>publicCell(w,p.i)),peaks=(f?.components||[]).filter(p=>p.amp>0)
 const distances=centers.map(p=>peaks.length?Math.min(...peaks.map(q=>Math.hypot(p.x-q.x,p.y-q.y))):null)
 report.sources.push({seed,mode,centers,peaks,distances,challenge:f?.challenge,audit:f?s.audits[f.id]:null})
 assert(!JSON.stringify(s.dispatch('get_fields')).includes('rmse'))
 assert.equal(w.day,36)
 if(seed===42||seed===11){
  const i=s.ids[25],origin=w.day
  const t=rollTest(w,s,96,{i})
  assert.equal(origin,w.day)
  const detached=JSON.parse(JSON.stringify(t.seed));s.step()
  assert.deepEqual(internalRoll(detached,5).main,t.main.slice(0,5))
  assert(!('world' in detached))
  const scores=[1,5,30,96].map(d=>({d,scores:t.history[d-1]}))
  for(const h of t.history)for(const v of Object.values(h))assert(Number.isFinite(v.rmse))
  report.twins.push({seed,mode,i,n:t.seed.ids.length,scores,first:t.first})
 }
}
{
 const w=new World({size:0}),obs=new Observatory(w)
 for(let j=0;j<w.N;j++){w.a.temp[j]-=w.geo.heat[j];w.geo.heat[j]=0}
 for(let j=0;j<36;j++)obs.step()
 report.negativeControl=obs.dispatch('infer_field').find(v=>v.k==='temp')||null
}
{
 const w=new World({seed:42,size:0}),s=new Observatory(w)
 for(let j=0;j<110;j++)s.step()
 const t=rollTest(w,s,96,{i:s.ids[25]})
 report.longHistory={cycles:Object.entries(t.seed.records).filter(([k,v])=>v.cycle).map(([k,v])=>[k,v.cycle.terms[0].v]),scores:[1,5,30,96].map(d=>({d,temp:t.history[d-1].temp}))}
}
report.agents=[];report.ablation=[]
let methods={}
for(const seed of [9,42]){
 const w=new World({seed,size:0}),s=new Observatory(w)
 for(let j=0;j<36;j++)s.step()
 s.book.methods=methods
 for(let j=0;j<13;j++){s.plan();for(let h=0;h<5;h++)s.step()}
 methods=transfer(s.book)
 report.agents.push({seed,methods,spent:s.book.spent,papers:s.book.papers.map(p=>({id:p.id,k:p.k,kind:p.kind,status:p.status,deps:p.deps,skill:p.public.skill,hold:p.hold,ablation:p.ablation}))})
}
for(const seed of [991,27,500])report.ablation.push(stressTrial(seed,seed%3,methods))
report.numeric=aggregate([0,1,2].flatMap(j=>Array.from({length:8},(_,i)=>benchmark(i+57,j))))
const rows=Array.from({length:150},(_,j)=>{const a=Math.sin(j*2.6),b=Math.cos(j*1.3);return {x:{m:a,n:b},y:1.2*a*b+.42}})
const model=search(rows,{level:2})[0];report.formula=formula(model);assert(Math.abs(predict(model,{m:2,n:3})-7.62)<1e-5)
fs.writeFileSync('results_v6.json',JSON.stringify(report,null,2))
console.log('OK',report.iterations,report.performance,report.maxResidual,report.formula)
}
run().catch(e=>{console.error(e.stack);process.exitCode=1})
