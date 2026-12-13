'use strict'
const fs=require('fs'),assert=require('assert/strict'),a=require('./build_v9'),old=require('./build_v8')
const data={training:[],runs:[],raw:null,blind:[],seed:102111}
const prior=[]
for(let j=-6;j<64;j++){
 const seed=data.seed+j,w=new a.World({size:0,preset:(j+8)%4,seed,instrument:(j+6)%3})
 if(j>=32)w.testNoise=12+(j%4)*6
 w.day=(seed*47)%365
 const i=a.stationIds(w)[(j+6)%31],truth=[],pilot=a.sampleLabels(w,i,truth),baseline=old.inferPassage(pilot).at(-1).links
 const real=truth.at(-1).links,err=links=>{
  const z={}
  for(const e of real)z[e.from+e.to]=-e.value
  for(const e of links)z[e.from+e.to]=(z[e.from+e.to]||0)+e.value
  return Object.values(z).reduce((s,x)=>s+Math.abs(x),0)/real.reduce((s,e)=>s+e.value,0)
 }
 const row={seed,day:w.day,i,instrument:w.instrument,truth:real,V8:err(baseline)}
 for(const policy of j<0?['horizon']:['low','high','cheap','random','plan','transfer','horizon']){
  const result=a.synthesize(i,(ops,n)=>a.assayProgram(w,ops,n),{policy,prior,budget:40,seed})
  const {links,cost,windows,gap,decisions,records}=result
  assert(cost<=40);if(policy==='horizon')assert(Number.isFinite(result.design.loss)&&windows.length>1)
  row[policy]={error:err(links),windows,cost,gap,decisions,links,design:result.design,source:result.inherited}
  if(j<0)prior.push({id:seed,windows,design:result.design.windows,utility:(records[0].gap+records[1].gap-gap)/cost})
  if(!j&&policy==='horizon')data.raw=result
 }
 data[j<0?'training':'runs'].push(row)
 for(const mode of ['leak','storage','sealed','bias','delayed']){
  const rows=a.blindBench(seed,mode,j%2?.04:.001),answer=a.hiddenFit(rows)
  data.blind.push({seed,mode,memory:answer.memory,candidates:answer.candidates})
 }
}
for(const p of ['V8','low','random','high','cheap','plan','transfer','horizon']){
 const rows=data.runs.map(r=>p==='V8'?r[p]:r[p].error)
 console.log(p,rows.reduce((s,x)=>s+x,0)/rows.length,'best vs high',rows.filter((v,i)=>v<data.runs[i].high.error).length)
}
console.log('blind wrong including observational equivalents',data.blind.filter(v=>v.memory!==(v.mode==='storage')).length)
fs.writeFileSync('holdout_v9.json',JSON.stringify(data,null,2))
