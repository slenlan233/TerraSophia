'use strict'
const assert=require('node:assert/strict'),fs=require('fs')
const {heatFlux,World,fields,inventories}=require('./build_v7')
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
const out={node:process.version,years:[],perf:[],steps:0,max:{water:0,energy:0,salt:0,dust:0},min:Infinity,cfl:0}
function check(w){
 const b=w.ledger;out.steps++;out.incoming=(out.incoming||0)+b.tideIn;out.outgoing=(out.outgoing||0)+b.tideOut
 for(const [k,v] of Object.entries({water:b.water.error,energy:b.energy.error,salt:b.saltBudget.error,dust:b.residual})){
  out.max[k]=Math.max(out.max[k],Math.abs(v)/w.N)
  assert(Math.abs(v)/w.N<1e-7)
 }
 out.cfl=Math.max(out.cfl,b.cfl);assert(b.cfl<.8)
 if(w.day%12===0)for(const k of fields)for(const x of w.a[k]){
  assert(Number.isFinite(x),k)
  if(!['u','v','temp','air','pressure'].includes(k)){out.min=Math.min(out.min,x);assert(x>=-1e-8,k+' '+x)}
 }
}
for(const [seed,preset] of [[42,0],[791,1],[38,2],[63,3]]){
 const w=new World({size:0,seed,preset,mode:preset%3})
 for(let y=0;y<6;y++){
  const reg=[[],[]]
  for(let t=1;t<=96;t++){
   w.step();check(w)
   const l=[0,0],n=[0,0]
   for(let i of w.land){const j=+(w.geo.z[i]>.45);n[j]++;l[j]+=w.a.leaf[i]}
   reg.forEach((a,j)=>a.push(l[j]/n[j]))
  }
  const rows=w.series.slice(-96),summary={}
  for(const k of ['temp','m','flow','ice','wet','forest','active','ground','fire','deer','wolf','hardy'])summary[k]=avg(rows.map(a=>a[k]))
  const spans=reg.map(a=>{const t=a.map((_,j)=>j).filter(j=>j>=2&&Math.min(...a.slice(j-2,j+1))>.5);return {first:t.length?t[0]+1:null,last:t.length?t.at(-1)+1:null,days:t.length}})
  out.years.push({seed,preset,y:y+1,spans,summary})
 }
 console.log(seed,out.years.slice(-6).map(v=>v.spans.map(s=>s.first)),out.years.at(-1).summary)
}
for(let size=0;size<4;size++){
 const w=new World({size})
 for(let i=0;i<5;i++)w.step()
 const start=performance.now()
 for(let i=0;i<24;i++){w.step();check(w)}
 out.perf.push({size,N:w.N,ms:(performance.now()-start)/24})
}
const a=new World({size:0}),b=new World({size:0,diagnostics:false})
for(let j=0;j<120;j++){a.step();b.step()}
assert.deepEqual(a.a,b.a);assert.deepEqual(a.animals,b.animals)
out.diagnosticInvariant=true
const experiments=[]
for(const opt of [{},{flatHeat:true},{feedback:false},{sub:1},{sub:4},{sub:8}]){
 const w=new World({size:0,...opt}),ocean=[],land=[]
 for(let d=0;d<112;d++){
  w.step();check(w)
  ocean.push(avg(w.a.temp.filter((_,i)=>w.geo.water[i])))
  land.push(w.series.at(-1).temp)
 }
 const osc=a=>Math.max(...a)-Math.min(...a)
 experiments.push({opt,seaRange:osc(ocean),landRange:osc(land),m:w.series.at(-1).m,forest:w.series.at(-1).forest,land})
}
out.ablation=experiments.map(({land,...row})=>({...row,rmseVs8:Math.sqrt(avg(land.map((x,i)=>(x-experiments.at(-1).land[i])**2)))}))
// Manufactured diffusion mode on a periodic interval, spanning the same physical length.
out.diffusion=[16,32,64].map(n=>{
 let z=Array.from({length:n},(_,i)=>Math.cos(2*Math.PI*i/n))
 const dt=.1/n**2,steps=n*n/4
 for(let t=0;t<steps;t++)z=z.map((x,i)=>x+heatFlux(z[(i+n-1)%n],x,.1/.095)+heatFlux(z[(i+1)%n],x,.1/.095))
 return {n,error:Math.abs(z[0]-Math.exp(-4*Math.PI**2*dt*steps))}
})
assert(out.incoming>0&&out.outgoing>0)
assert(out.diffusion[2].error<out.diffusion[0].error/10)
fs.writeFileSync('nature_v7.json',JSON.stringify(out,null,2))
console.log(out.max,out.perf,out.ablation,out.diffusion)
