'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10'),old=require('./build_v9')
const {sha,engine}=require('./runstore_v10')
const path='learning_v10_'+Date.now()+'.json'
const report={engine:engine(),start:new Date().toISOString(),hash:sha(fs.readFileSync(__filename)),train:[],rows:[],control:'new arms 60+16 independent check, V9 up to 60 (or 40), challenge budget 76',tape:'meter inputs and outputs in this file, answers never passed to policy'}
const save=()=>fs.writeFileSync(path,JSON.stringify(report),{flush:true})
const sum=x=>x.reduce((a,b)=>a+b,0),mean=x=>sum(x)/x.length
const rng=s=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
function relative(obs,real){
 const x=new Map()
 for(const p of real)x.set(p.from+'>'+p.to,-p.value)
 for(const p of obs){const key=p.from+'>'+p.to;x.set(key,(x.get(key)||0)+p.value)}
 return sum([...x.values()].map(Math.abs))/sum(real.map(p=>p.value))
}
function water(seed,j){
 const w=new v.World({size:0,seed,preset:j%4,instrument:j%3})
 w.day=(j*43+35)%365
 w.testNoise=[1,3,7,18][j%4]
 const ids=v.stationIds(w),i=ids[(j*5)%ids.length]
 return {i,keys:['pool','deep','soil','q','ground','ice','cloud'],noise:w.testNoise,day:w.day,read:(ops,n)=>v.assayProgram(w,ops,n),
  answer(){const audit=[];v.sampleLabels(w,i,audit);return audit.at(-1).links}}
}
// Controlled four-pool reactive tracer column. Units are mg N, hours. Diurnal
// rates and paths differ from the water column, no imported physical coefficients.
function nutrient(seed,j){
 const r=rng(seed),keys=['A','B','C','D'],initial=keys.map(()=>1+r()*5),noise=[1,3,7,18][j%4]
 const edges=[[0,1],[1,2],[2,3],[3,0],[1,3],[2,0]].slice(0,4+(j%3)).map(([a,b])=>({a,b,k:(.009+.066*r())*(j%2?2:.3),phase:r()*6.28}))
 function simulate(start,end){
  const x=initial.slice(),real=edges.map(e=>({from:keys[e.a],to:keys[e.b],value:0}))
  let dye,before
  for(let t=0;t<end*6;t++){
   if(t===start*6){before=x.slice();dye=x.map((v,i)=>x.map((_,j)=>i===j?v:0))}
   const y=x.slice(),copy=dye?.map(row=>row.slice())
   edges.forEach(({a,b,k,phase},m)=>{
    const f=k*(1+.7*Math.sin(phase+t*Math.PI/72))/6,load=f*y[a]
    x[a]-=load;x[b]+=load;real[m].value+=load
    if(dye)dye.forEach((row,i)=>{const d=f*copy[i][a];row[a]-=d;row[b]+=d})
   })
  }
  assert(Math.abs(sum(initial)-sum(x))<1e-10)
  return {before,real,dye}
 }
 return {keys,i:0,noise,read(ops,nonce){
  const p=v.compileProgram(ops),{before,dye}=simulate(p.start,p.end),r=rng(seed+nonce*89981+67*p.start+433*p.end),sigma=noise*p.precision
  return {...p,ops,before,uncertainty:sigma/Math.sqrt(6),dye:dye.map(row=>row.map(x=>Math.max(0,x+sigma*(r()+r()-1))))}
 },answer:()=>simulate(0,24).real}
}
function trial(world,seed,prior,opt){
 const tape=[]
 const p=v.planSequential10(world.i,(ops,nonce)=>{const obs=world.read(ops,nonce);tape.push({obs,nonce});return obs},world.keys,prior,seed,opt)
 assert.equal(p.total,sum(tape.map(r=>r.obs.cost)));assert(p.total<=76&&p.hold.length===4)
 assert.equal(p.records.length+4,tape.length)
 return {cost:p.total,links:p.links,teaching:p.teaching,loss:p.loss,program:p.tree,weights:p.design.trained,tape}
}
try{
 console.log(path)
 const trained=[]
 for(let j=0;j<12;j++){
  const seed=7820003+7993*j,meter=water(seed,j),p=trial(meter,seed,trained,{})
  trained.push({id:j+1,teaching:p.teaching})
  report.train.push({seed,day:meter.day,p})
 }
 const fingerprint=sha(Buffer.from(JSON.stringify(trained)))
 report.frozen=fingerprint;save()
 for(const [domain,factory] of [['water',water],['nutrient',nutrient]]){
  for(let j=0;j<24;j++){
   const seed=(domain==='water'?8712389:9374137)+j*7883,meter=factory(seed,j+18)
   const modes={cold:trial(meter,seed,[],{}),transfer:trial(meter,seed,trained,{}),fixed:trial(meter,seed,[],{fixed:true}),random:trial(meter,seed,[],{random:true})}
   if(domain==='water')for(const [label,policy,budget] of [['v9cheap40','cheap',40],['v9horizon40','horizon',40],['v9cheap','cheap',60],['v9horizon','horizon',60]]){
    const tape=[]
    const p=old.synthesize(meter.i,(ops,nonce)=>{const obs=meter.read(ops,nonce);tape.push({obs,nonce});return obs},{budget,seed,policy})
    modes[label]={cost:p.cost,links:p.links,tape}
   }
   const hash=sha(Buffer.from(JSON.stringify(modes)))
   const answer=meter.answer()
   for(const q of Object.values(modes))q.error=relative(q.links,answer)
   report.rows.push({domain,seed,j,i:meter.i,day:meter.day,noise:meter.noise,hash,modes,answer})
   assert.equal(sha(Buffer.from(JSON.stringify(trained))),fingerprint)
  }
  const rows=report.rows.filter(x=>x.domain===domain),table={}
  for(const key of Object.keys(rows[0].modes)){
   const errs=rows.map(v=>v.modes[key].error),mu=mean(errs)
   table[key]={mean:mu,sd:Math.sqrt(mean(errs.map(x=>(x-mu)**2))),cost:mean(rows.map(v=>v.modes[key].cost))}
  }
  report[domain]={table,wins:rows.filter(x=>x.modes.transfer.error<x.modes.cold.error).length,losses:rows.filter(x=>x.modes.transfer.error>x.modes.cold.error).length}
  console.log(domain,report[domain]);save()
 }
 report.success=true
}catch(e){report.failure=e.stack;throw e}finally{report.end=new Date().toISOString();save()}
