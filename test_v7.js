'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs')
const v=require('./build_v7'),old=require('./build_v6')
const {World,Observatory,ResearchSession,Branches,publicCell,stationIds,internalRoll,prepareTwin,sense,pack,unpack}=v
const results={runs:[],controls:[],policy:[],fixture:{}}
const avg=a=>a.reduce((p,q)=>p+q,0)/a.length
async function main(){
 assert.throws(()=>v.dimension(['add','m','temp']))
 for(const [seed,preset] of [[89,0],[412,1],[237,2],[731,3],[8351,0],[1513,2],[2207,1],[9874,3]]){
  const w=new World({size:0,seed,preset,mode:seed%3,instrument:preset%3}),o=new Observatory(w)
  for(let j=0;j<192;j++)o.step()
  const b=o.book,i=o.ids[25]
  const report=o.dispatch('study_system')
  assert(report.invariant.closed.passed&&!report.invariant.open.passed)
  const latents=o.dispatch('infer_field'),temp=latents.find(a=>a.k==='temp')
  const centers=w.sources.filter(p=>publicCell(w,p.i))
  const pos=temp?.components.filter(c=>c.amp>0)||[]
  const distances=centers.map(p=>pos.length?Math.min(...pos.map(q=>Math.hypot(p.x-q.x,p.y-q.y))):null)
  const compiled=prepareTwin(w,o,{i}),frozen=JSON.parse(JSON.stringify(compiled))
  const a=internalRoll(frozen,96),raw=internalRoll({...frozen,calibration:null},96),base=old.internalRoll(frozen,96),without=internalRoll({...frozen,macro:null},96)
  assert(!/"seed"|"geo"|"ledger"|"law"/.test(JSON.stringify(frozen)))
  const truth=w.clone(),scores=[]
  for(let d=1;d<=96;d++){
   truth.step()
   if(![1,5,30,96].includes(d))continue
   const observed=frozen.ids.map(j=>sense(truth,j))
   const perField={}
   for(const k of Object.keys(frozen.records)){
    const rmse=get=>Math.sqrt(avg(observed.map((x,j)=>(x[k]-get(j))**2)))
    const measure=t=>rmse(j=>t.main[d-1][k][j])
    const h=frozen.guide[k]
    const interval=avg(observed.map((x,j)=>+((x[k]-a.main[d-1][k][j])*(x[k]-a.alternate[d-1][k][j])<=0)))
    const band=compiled.calibration.bands.find(h=>h.end>=d)||compiled.calibration.bands.at(-1),{alpha,radius}=band.fields[k]
    perField[k]={alpha,radius,coverage:avg(observed.map((x,j)=>+(Math.abs(x[k]-a.main[d-1][k][j])<=radius))),raw:measure(raw),v7:measure(a),ablate:measure(without),v6:measure(base),persist:rmse(j=>frozen.inputs[j][k]),mean:rmse(()=>h.average),season:h.cycle?rmse(j=>frozen.inputs[j][k]+h.cycle[(d-1)%h.cycle.length]-h.cycle.at(-1)):null,interval}
   }
   scores.push({d,perField})
  }
  assert.deepEqual(a.main.slice(0,5),internalRoll(frozen,5).main)
  const control=new Branches(w,i,'g');control.simulate(4);assert.deepEqual(control.a.a,control.b.a)
  const x=o.dispatch('probe_water',{i,value:12,days:5});assert.deepEqual(x,o.dispatch('probe_water',{i,value:12,days:5}))
  const tiny=o.dispatch('probe_water',{i,value:.001,days:12})
  assert.equal(w.day,192)
  const held=stationIds(w,true)[0]
  for(const name of ['observe_region','probe_water','forecast_patch'])assert(!o.call(name,{i:held}).ok)
  for(const name of ['get_fields','get_system','search_knowledge','get_trials','get_forecasts']){
   assert(!/"ledger"|"hold"|"audit"|"sources"|"geo"|"seed"|"seasonName"/.test(JSON.stringify(o.dispatch(name))))
  }
  assert(!o.call('define_variable',{ast:['add','heat',1]}).ok)
  const first=o.plan()
  for(let j=0;j<2;j++)o.step()
  const copy=unpack(structuredClone(pack(w,o,i)))
  for(let j=0;j<3;j++){o.step();copy.obs.step()}
  assert.deepEqual(w.a,copy.w.a);assert.deepEqual(o.twin,copy.obs.twin);assert.deepEqual(b,copy.obs.book)
  const session=new ResearchSession(o)
  assert((await session.run(()=>({name:'define_variable',args:{ast:['mul','m','s']}}))).ok)
  await assert.rejects(session.run(()=>new Promise(()=>{}),{timeout:10,retries:0}),/timeout/)
  results.runs.push({seed,preset,report,distances,centers,peaks:pos,scores,pulse:x,tiny,first:first.k})

  console.log(seed,report.macro.k,report.macro.period,report.macro.gain,distances)
 }
 for(const seed of [42,812,991,731]){
  const w=new World({size:0,seed,limited:true})
  w.geo.heat.fill(0)
  const o=new Observatory(w)
  for(let j=0;j<58;j++)o.step()
  const f=o.dispatch('infer_field').find(t=>t.k==='temp')
  results.controls.push({seed,temperatureCandidate:f||null})
  o.dispatch('create_experiment',{i:o.ids[2],k:'m'})
  assert(!o.call('intervene',{key:'m',value:.5}).ok)
 }
 // Same 6 decisions, methods, observations and budget, change only the ranking rule.
 for(const seed of [3,29,81]){
  for(const arm of ['V6','V7','random']){
   const w=new World({seed,size:0}),o=new Observatory(w),topics=[]
   for(let d=0;d<41;d++)o.step()
   o.dispatch('study_system')
   for(let j=0;j<6;j++){
    const candidates=(arm==='V6'?old:v).detect(o.frames,o.book.papers,o.book)
    const k=candidates[arm==='random'?Math.floor(((seed*107+j*277)%991)/991*candidates.length):0].k
    o.dispatch('plan_research',{k});topics.push(k)
    for(let d=0;d<5;d++)o.step()
   }
   const exam=v.forecastExam(w,o)
   results.policy.push({seed,arm,topics,spent:o.book.spent,exam})
   console.log(arm,seed,exam.score,exam.coverage)
  }
 }
 const data=Array.from({length:160},(_,j)=>{let m=Math.sin(j),n=Math.cos(1.7*j);return {x:{m,n},y:.3+1.7*m*n}})
 const model=v.search(data,{level:2})[0]
 assert(Math.abs(v.predict(model,{m:1,n:2})-3.7)<1e-5)
 results.fixture.product=v.formula(model)
 const w=new World({size:0,mode:0}),o=new Observatory(w)
 for(let j=0;j<85;j++)o.step()
 const law=o.dispatch('fit_model',{k:'tide'}).models[0]
 results.fixture.period=[w.law.period,law.period];assert.equal(law.period,w.law.period)
 fs.writeFileSync('science_v7.json',JSON.stringify(results,null,1))
}
main().catch(e=>{console.error(e.stack);process.exitCode=1})
