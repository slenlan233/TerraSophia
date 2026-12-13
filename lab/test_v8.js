'use strict'
// Host-only prospective test. No score feeds back into the strategies.
const v=require('./build_v8'),v7=require('./build_v7'),v6=require('./build_v6')
const fs=require('node:fs'),assert=require('node:assert/strict')
const cases=[[13277,0,0,60],[63197,1,1,85],[31039,2,2,108],[71777,3,0,150],[59999,0,1,80],[71087,1,0,75]]
const output={cases,runs:[],negative:[],node:process.version}
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length,rms=a=>Math.sqrt(mean(a.map(x=>x*x)))
for(const [seed,preset,instrument,day] of cases){
 const w=new v.World({seed,preset,instrument,size:0}),lab=new v.Observatory(w)
 for(let t=0;t<day;t++)lab.step()
 const mech=lab.dispatch('investigate_balance')
 const report=lab.dispatch('study_system')
 const temp=lab.dispatch('infer_field').find(f=>f.k==='temp')||null
 const center=lab.ids[Math.floor(lab.ids.length*.5)]
 const packet=v.prepareTwin(w,lab,{i:center})
 assert(!/"ledger"|"seed"|"geo"|"sources"|"seasonName"/.test(JSON.stringify(packet)))
 const shared={...packet,hydro:null}
 const A=v6.internalRoll(shared,96),B=v7.internalRoll(shared,96),C=v.internalRoll(packet,96)
 assert.deepEqual(C.main.slice(0,5),v.internalRoll(structuredClone(packet),5).main)
 const scores=[]
 const truth=w.clone()
 for(let t=0;t<96;t++){
  truth.step()
  if(![1,5,30,96].includes(t+1))continue
  const readings=packet.ids.map(i=>v.sense(truth,i)),perField={}
  for(const k of Object.keys(packet.records)){
   const err=get=>rms(readings.map((p,j)=>get(j)-p[k]))
   const h=packet.guide[k]
   perField[k]={v6:err(j=>A.main[t][k][j]),v7:err(j=>B.main[t][k][j]),v8:err(j=>C.main[t][k][j]),
    persist:err(j=>packet.inputs[j][k]),mean:err(()=>h.average),
    seasonal:h.cycle?err(j=>packet.inputs[j][k]+h.cycle[t%h.cycle.length]-h.cycle.at(-1)):null,
    raw:C.hydrology?.result[t][k]?err(j=>C.hydrology.result[t][k][j]):null}
  }
  scores.push({h:t+1,perField,event:C.hydrology?v.hydroScore(C,readings,t):null})
 }
 const p={seed,preset,instrument,day,center,spent:lab.book.spent,report,mech,temp,centers:w.sources.filter(p=>v.publicCell(w,p.i)),
  gate:packet.hydro?{rate:packet.hydro.model.rateScale,use:packet.hydro.use,gain:packet.hydro.gain,threshold:packet.hydro.threshold,internalDrift:C.hydrology.drift,external:C.hydrology.external}:null,scores}
 output.runs.push(p)
 const blank=new v.World({seed,preset,instrument,size:0});blank.geo.heat.fill(0)
 const negative=new v.Observatory(blank)
 for(let t=0;t<day;t++)negative.step()
 output.negative.push({seed,temp:negative.dispatch('infer_field').find(f=>f.k==='temp')||null})
 fs.writeFileSync('science_v8.json',JSON.stringify(output,null,1))
 console.log(seed,p.gate)
}
