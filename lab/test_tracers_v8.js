'use strict'
const assert=require('node:assert/strict'),v=require('./build_v8'),fs=require('node:fs')
const raw=[]
for(const seed of [491,231,713,799,37,471,31037,5171]){
 const w=new v.World({seed,size:0,preset:seed%4})
 for(const i of v.stationIds(w).slice(0,5)){
  const audit=[]
  const readings=v.sampleLabels(w,i,audit)
  const predicted=v.inferPassage(structuredClone(readings))
  const scores=predicted.map(({links,validation,closure,hours},j)=>{
   const truth=audit[j].links
   const transfer=(rows,a,b)=>rows.find(x=>x.from===a&&x.to===b)?.value||0
   let err=0,volume=0,indirect=0
   for(let a of readings.keys)for(let b of readings.keys){
    const x=transfer(truth,a,b),p=transfer(links,a,b)
    err+=Math.abs(p-x);volume+=x
    if(!x)indirect+=p
   }
   assert(validation<.0001&&closure<.0001)
   return {hours,validation,closure,relative:err/volume,indirect:indirect/volume}
  })
  raw.push({seed,i,scores,predicted,audit,readings})
 }
}
const mean=(k,j)=>raw.reduce((s,x)=>s+x.scores[j][k],0)/raw.length
const summary=[0,1,2].map(j=>Object.fromEntries(['hours','validation','closure','relative','indirect'].map(k=>[k,mean(k,j)])))
console.log(summary)
fs.writeFileSync('tracers_v8.json',JSON.stringify({summary,raw},null,1))
