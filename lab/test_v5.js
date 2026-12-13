'use strict'
const assert=require('node:assert/strict')
const {World,Observatory,Branches,pack,unpack,fields,benchmark,aggregate,search,predict,stationIds,formula}=require('./build_v5')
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
    if(!['temp','fire','dust'].includes(k))assert(a>=-1e-6&&a<=1.000001,k)
   }
   for(const v of w.animals)assert(!w.geo.water[v.i])
  }
 }
 return (performance.now()-t)/n
}
for(let size=0;size<4;size++){
 const w=new World({size,seed:42})
 for(let n=0;n<12;n++)w.step()
 let t=performance.now()
 for(let n=0;n<65;n++)w.step()
 report.performance.push({cells:w.N,ms:(performance.now()-t)/65})
}
for(let preset=0;preset<4;preset++)for(const seed of [0,42,783]){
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
 assert(!s.call('simulate',{days:16}).ok)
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
 const snap=structuredClone(pack(w,s,i))
 s.step();const rewound=unpack(snap);rewound.obs.step()
 assert.deepEqual(w.a,rewound.w.a);assert.deepEqual(s.pending,rewound.obs.pending)
 s.budget=s.book.spent;assert(!s.call('observe_region',{i}).ok)
 report.isolationAndReplay='pass'
}
for(const seed of [42,9]){
 const w=new World({size:0,seed}),s=new Observatory(w)
 for(let j=0;j<36;j++)s.step()
 for(let n=0;n<18;n++){
  s.plan()
  for(let j=0;j<5;j++)s.step()
  const e=s.book.papers.at(-1)
  report.trials.push({seed,id:e.id,k:e.k,day:e.day,status:e.status,model:formula(e.model),hold:e.hold?.skill,skill:e.public.skill,effectError:e.test?.error,rmse:e.public.rmse,withoutRefs:e.ablation?.rmse,used:e.used,deps:e.deps})
 }
 assert(new Set(s.book.papers.map(e=>e.k)).size>4)
}
report.comparison=aggregate(Array.from({length:36},(_,i)=>benchmark(81001+Math.floor(i/3),i%3)))
fs.writeFileSync('v5/test-results.json',JSON.stringify(report,null,2))
console.log({iterations:report.iterations,maxResidual:report.maxResidual,performance:report.performance,recovery: [0,1,2].map(k=>report.periods.filter(e=>e.mode===k&&e.truePeriod===e.period).length),trials:report.trials.length})
console.log(JSON.stringify(report.comparison))
