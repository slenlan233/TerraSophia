'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),z=require('node:zlib')
const v=require('./build_v10'),frozen=require('./V10_FREEZE_9119/build_v10'),v8=require('./build_v8'),v9=require('./build_v9')
const {sha,engine}=require('./runstore_v10')
const out='field_v10_'+Date.now(),report={code:engine(),script:sha(fs.readFileSync(__filename)),horizon:32,fitDays:40,started:new Date().toISOString(),rows:[]}
fs.mkdirSync(out)
const pathFor=n=>path.join(out,n)
function save(){fs.writeFileSync(pathFor('summary.json'),JSON.stringify(report,null,2),{flush:true})}
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
const keys=['m','vapor','temp','g']
function seal(api,w,lab,i,ids,empirical=false){
 const seed=api.prepareTwin(w,lab,{i})
 assert.deepEqual(seed.ids,ids)
 if(empirical)seed.hydro=null
 const t=api.internalRoll(structuredClone(seed),report.horizon)
 const selected=t.main.map(r=>Object.fromEntries(keys.map(k=>[k,Array.from(r[k])])))
 const probabilities=t.hydrology?.result.map(x=>Array.from(x.event))
 return {selected,probabilities,parameters:seed.hydro,drift:t.hydrology?.drift,seed}
}
function take(j){
 const seed=3985397+6287*j,preset=j%4
 const w=new v.World({seed,size:0,preset,instrument:j<4?0:1})
 const lab=new v.Observatory(w)
 for(let d=0;d<report.fitDays;d++)lab.step()
 const result=lab.dispatch('investigate_balance',{})
 const i=lab.ids[Math.floor(lab.ids.length/2)]
 const evolved=v.prepareTwin(w,lab,{i}),ids=evolved.ids
 if(result.accepted){
  const bogus=structuredClone(result)
  const e=bogus.net.edges.find(e=>['pool','soil','q','ice','cloud'].includes(e.from)&&['pool','soil','q','ice','cloud'].includes(e.to))
  if(e){e.ratio*=2;assert.equal(v.compileGraph10(bogus),null)}
 }
 const initial=evolved.inputs
 const methods={persist:{selected:Array.from({length:report.horizon},()=>Object.fromEntries(keys.map(k=>[k,initial.map(x=>x[k])]))) }}
 for(const [name,api] of [['V8',v8],['V9',v9],['frozen',frozen],['empirical',v],['coupled',v]]){
  const roll=seal(api,w,lab,i,ids,name==='empirical')
  assert.deepEqual(roll.seed.inputs,initial);assert.equal(roll.seed.day,w.day)
  methods[name]=roll
 }
 assert.equal(w.day,report.fitDays)
 const snapshot=z.gzipSync(v.portable({seed,preset,i,ids,result,methods}),{level:2})
 fs.writeFileSync(pathFor(seed+'.before.gz'),snapshot,{flag:'wx',flush:true})
 const hash=sha(snapshot)
 if(evolved.hydro?.stack){for(const b of evolved.calibration.bands)for(const c of Object.values(b.fields))assert(c.alpha>=0&&c.beta>=0&&c.alpha+c.beta<=1.00000001&&Number.isFinite(c.radius))}
 // No experiment above can query this tape. Re-evaluate the already-frozen outputs from disk.
 const truth=[]
 for(let d=0;d<report.horizon;d++){
  w.step()
  const observations=ids.map(i=>v.sense(w,i))
  truth.push(Object.fromEntries(keys.map(k=>[k,observations.map(x=>x[k])])))
 }
 fs.writeFileSync(pathFor(seed+'.future.gz'),z.gzipSync(JSON.stringify(truth)),{flag:'wx',flush:true})
 const closed=fs.readFileSync(pathFor(seed+'.before.gz'))
 assert.equal(sha(closed),hash)
 const locked=v.unportable(z.gunzipSync(closed).toString()).methods
 const scores={}
 for(const [name,m] of Object.entries(locked)){
  const rows=scores[name]={}
  for(const h of [1,8,32]){
   const r=rows[h]={}
   for(const k of keys){
    const err=truth.slice(0,h).flatMap((obs,d)=>obs[k].map((x,n)=>(m.selected[d][k][n]-x)**2))
    r[k]=Math.sqrt(avg(err));assert(Number.isFinite(r[k]))
   }
   if(m.probabilities){
    const cut=m.parameters.threshold
    r.brier=avg(truth.slice(0,h).flatMap((obs,d)=>obs.m.map((x,n)=>(m.probabilities[d][n]-Number(x<cut))**2)))
   }
  }
 }
 if(methods.coupled.drift!=null)assert(methods.coupled.drift<1e-6)
 const r={seed,preset,i,n:ids.length,hash,accepted:result.accepted,weights:evolved.calibration?.bands.map(b=>[b.end,b.fields.m,b.fields.vapor]),competition:evolved.hydro?.competition,gate:evolved.hydro?.use,drift:methods.coupled.drift,scores}
 report.rows.push(r);save()
 console.log(seed,ids.length,r.competition?.winner,r.gate,scores.V9[32].m,scores.coupled[32].m)
}
try{
 console.log(out)
 for(let j=0;j<8;j++){take(j);global.gc()}
 const means=report.means={}
 for(const k of Object.keys(report.rows[0].scores)){
  means[k]={}
  for(const h of [1,8,32])means[k][h]=Object.fromEntries(keys.map(v=>[v,avg(report.rows.map(x=>x.scores[k][h][v]))]))
 }
 report.success=true
}catch(e){report.failure=e.stack;throw e}finally{report.end=new Date().toISOString();save()}
