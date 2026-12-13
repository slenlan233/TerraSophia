'use strict'
// Pre-specified, paired design on fresh standardized aliquots. All schedules have 40 units.
// The operator uses earlier evidence. Four independent controls are also given the same first-site evidence.
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10'),v9=require('./build_v9')
const {sha,engine}=require('./runstore_v10')
const report={code:engine(),script:sha(fs.readFileSync(__filename)),training:'one public site, label the material for 1 h in each 3 h block',pilotCost:32,designBudget:40,rows:[]}
const out='operator_v10_'+Date.now()+'.json'
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
function err(edges,real){
 const f=new Map()
 for(const e of real)f.set(e.from+'/'+e.to,-e.value)
 for(const e of edges){const k=e.from+'/'+e.to;f.set(k,(f.get(k)||0)+e.value)}
 return [...f.values()].reduce((s,x)=>s+Math.abs(x),0)/real.reduce((s,e)=>s+e.value,0)
}
function run(j){
 const seed=12640019+7919*j,w=new v.World({size:0,seed,preset:j%4,instrument:j%3})
 w.day=(29+47*j)%365
 if(j>=32)w.testNoise=[6,12,18,24][j%4]
 const ids=v.stationIds(w),i=ids[j%ids.length],target=ids[(j+13)%ids.length]
 assert.notEqual(i,target)
 const pilot=Array.from({length:8},(_,n)=>v.assayProgram(w,[['sample',i],['advance',3*n+1],['label'],['advance',1],['measure',.0001],['mean']],900+n))
 const prior=[{id:1,day:w.day,operator:v.learnOperator(pilot)}]
 const design=v.planOperator(prior[0])
 let prev=0
 for(const [l,h] of design.windows){assert.equal(l,prev);prev=h}
 assert.equal(prev,24)
 const selected={}
 for(const policy of ['operator','cheap','high','horizon','random']){
  const method=policy==='operator'?v:v9
  const log=[]
  const trial=method.synthesize(target,(ops,n)=>{const r=v.assayProgram(w,ops,n);log.push(r.ops);return r},{policy,prior:policy==='operator'?prior:[],budget:40,seed})
  assert(trial.cost<=40)
  selected[policy]={links:trial.links,windows:trial.windows,cost:trial.cost,log}
 }
 const audit=[];v.sampleLabels(w,target,audit)
 const truth=audit.at(-1).links
 for(const row of Object.values(selected))row.error=err(row.links,truth)
 return {seed,instrument:w.instrument,noise:w.testNoise||w.instrument+1,phase:w.day,i,target,pilot,design,selected,truth}
}
function summarize(rows){
 const groups={}
 for(const key of Object.keys(rows[0].selected)){
  const value=rows.map(x=>x.selected[key].error),avg=mean(value)
  groups[key]={avg,sd:Math.sqrt(mean(value.map(x=>(x-avg)**2))),cost:mean(rows.map(x=>x.selected[key].cost)),count:mean(rows.map(x=>x.selected[key].windows.length)),vsCheap:rows.filter(x=>x.selected[key].error<x.selected.cheap.error-1e-10).length}
 }
 return groups
}
try{
 for(let j=0;j<64;j++)report.rows.push(run(j))
 report.mean=summarize(report.rows)
 report.nominal=summarize(report.rows.slice(0,32));report.shift=summarize(report.rows.slice(32))
 assert.throws(()=>v.planOperator({operator:[]}))
 console.log(report.mean)
}catch(e){report.failure=e.stack;throw e}finally{fs.writeFileSync(out,JSON.stringify(report));console.log(out)}
