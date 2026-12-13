'use strict'
const fs=require('fs'),v=require('./build_v9'),assert=require('assert/strict')
const out={seeds:[],eco:[],indistinguishable:[],world:[]}
for(let s=0;s<40;s++){
 const seed=28565+s,w=new v.World({seed,size:0,preset:s%4,instrument:s%3})
 w.day=seed*29%365
 const i=v.stationIds(w)[s%31],audit=[]
 v.sampleLabels(w,i,audit)
 const truth=audit.at(-1).links
 const prior=out.seeds.slice(0,8).map(r=>r.method)
 const run=library=>{
  const model=v.synthesize(i,(ops,n)=>v.assayProgram(w,ops,n),{policy:'horizon',prior:library})
  const errors={}
  for(const e of truth)errors[e.from+e.to]=-e.value
  for(const e of model.links)errors[e.from+e.to]=(errors[e.from+e.to]||0)+e.value
  const err=Object.values(errors).reduce((s,x)=>s+Math.abs(x),0)/truth.reduce((s,e)=>s+e.value,0)
  assert(Number.isFinite(model.design.loss)&&model.cost<=40)
  return {err,design:model.design,used:model.inherited,gap:model.gap,cost:model.cost}
 }
 const cold=run([]),carry=s>=8?run(prior):null
 out.seeds.push({seed,day:w.day,i,truth,cold,carry,method:{id:seed,utility:(cold.design.risks[0]+cold.design.risks[1]-cold.gap)/cold.cost,design:cold.design.windows,windows:cold.design.windows.map(r=>r.slice(0,2))}})
 const x=v.blindBench(seed,'storage'),y=v.blindBench(seed,'delayed')
 const distance=Math.max(...x.flat().map((r,j)=>Math.abs(r.y-y.flat()[j].y)))
 assert(distance<1e-10)
 out.indistinguishable.push({seed,distance})
}
for(let seed=53;seed<59;seed++){
 const w=new v.World({seed,size:0}),obs=new v.Observatory(w)
 for(let j=0;j<10;j++)obs.step()
 const fields=structuredClone(w.a),animals=structuredClone(w.animals)
 const evidence=[]
 for(let j=0;j<6;j++){
  for(const name of ['food_test','group_test']){
   const p=obs.dispatch(name)
   assert(!/flows|guilds|diet|ledger/.test(JSON.stringify(p)))
   evidence.push({target:p.target,n:p.rows.length,effects:p.effects})
  }
 }
 assert.deepEqual(fields,w.a);assert.deepEqual(animals,w.animals)
 out.eco.push({seed,evidence})
}
const w=new v.World({seed:511,size:0}),obs=new v.Observatory(w)
for(let n=0;n<11;n++){obs.step();obs.dispatch('investigate_balance')}
const restored=v.unpack(structuredClone(v.pack(w,obs,0)))
assert.deepEqual(obs.book.netHistory,restored.obs.book.netHistory);assert.equal(obs.book.netHistory.length,11)
out.archive=restored.obs.book.netHistory.map(p=>p.version)
fs.writeFileSync('replication_v9.json',JSON.stringify(out,null,2))
for(const name of ['cold','carry']){
 const rows=out.seeds.slice(8)
 console.log(name,rows.reduce((s,x)=>s+x[name].err,0)/32,rows.filter(x=>x[name].used).length,rows.filter(x=>x.cold.err>x.carry.err).length)
}
