'use strict'
const v=require('./build_v8'),assert=require('node:assert/strict'),fs=require('node:fs')
const runs=[]
for(let seed of [2201,3771,5527,8127,1349,9117,18103,90901]){
 const w=new v.World({seed,size:0,preset:seed%4})
 for(let noise of [0,.016,.5]){
  const rows=v.experimentBatch(w,52,6,seed,noise),p=v.deriveMechanism(rows,noise)
  const withheld=rows.map(r=>({...r,inlet:0,outlet:0}))
  const wrong=v.inferBalance(withheld,noise)
  const result={seed,noise,p,wrong}
  if(!noise){
   assert(p.law.passed&&!p.partial.passed&&!wrong.passed)
   assert(p.concealed.rmse<1e-6)
   assert(Math.abs(p.law.coeff.ground-1000)<1e-6)
  }
  if(p.net){
   const starts=rows.filter(r=>!r.t&&r.run<32).map(x=>x.before)
   const active=v.selectColumns(starts,11)
   const fit=ids=>({...p,net:v.fitNetwork(p.law,rows.filter(r=>ids.includes(r.run)),12)})
   const d=fit(active),random=fit(starts.slice(0,11).map((_,j)=>j))
   result.active=active
   for(const shift of [false,true]){
    const test=v.experimentBatch(w,18,24,seed+444321,noise,shift)
    result[shift?'ood':'iid']={scores:v.chamberScore(p,test),d:v.chamberScore(d,test).network,random:v.chamberScore(random,test).network}
   }
  }
  runs.push(result)
 }
}
const toy={passed:true,weights:{pool:1,soil:1,ground:1}}
const samples=Array.from({length:100},(_,j)=>{
 const pool=1+Math.cos(j),soil=1+Math.sin(j*3),ground=.003+.001*Math.sin(j*7)
 return {before:{pool,soil,ground},after:{pool:.8*pool,soil:.9*soil+.2*pool,ground:ground+.0001*soil},inlet:0,outlet:0}
})
const toyFit=v.fitNetwork({...toy,coeff:{outlet:1}},samples,12)
const z=v.networkStep(toyFit,[2,1,4])
assert(Math.abs(z[0]-1.6)<1e-4&&Math.abs(z[2]-4.1)<1e-4)
fs.writeFileSync('balances_v8.json',JSON.stringify({toyFit,runs},null,1))
console.log(toyFit,runs.filter(x=>x.p.law.passed).length)
