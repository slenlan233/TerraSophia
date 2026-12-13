'use strict'
const v=require('./build_v9'),assert=require('node:assert/strict'),fs=require('node:fs')
const {World,fields,faceFlux}=v
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length
const r={node:process.version,years:[],days:0,max:{},perf:[],limits:{faces:0,limited:0,cfl:0,hydroCFL:0,throttled:0},ablation:[]}
function bench(n,u,D,dim){
 const L=160000,dx=L/n,N=dim?n*n:n,t=40000,steps=Math.ceil(t*(2*Math.abs(u)/dx+4*D/dx**2)/.6),dt=t/steps
 const exact=(i,s)=>Math.cos(2*Math.PI*((i%n+(dim?Math.floor(i/n):0))*dx-u*s*(dim?2:1))/L)*Math.exp(-D*(2*Math.PI/L)**2*s*(dim?2:1))
 let a=Float64Array.from({length:N},(_,i)=>exact(i,0))
 for(let k=0;k<steps;k++){
  const b=a.slice()
  for(let i=0;i<N;i++)for(const j of dim?[i%n===n-1?i-n+1:i+1,(i+n)%N]:[(i+1)%n]){
   const f=faceFlux(a[i],a[j],u,D,dx,dt);b[i]-=f;b[j]+=f
  }
  a=b
 }
 return Math.sqrt(avg(a.map((x,i)=>(x-exact(i,t))**2)))
}
r.transport=[16,32,64].map(n=>({n,advect:bench(n,1,0,false),diffuse:bench(n,0,5000,false),both2D:bench(n,1,600,true)}))
for(let k of ['advect','diffuse','both2D'])assert(r.transport[2][k]<r.transport[0][k])
const b=new World({size:0}),buf=Array.from({length:9},()=>new Float64Array(b.N))
b.a.bed.fill(0);b.a.pool.fill(1000);b.a.bed[70]=.5;b.a.pool[70]=500
v.waterStep(b,{exportMud:0,eroded:0,deposited:0},buf,250)
assert.equal(Math.max(...b.a.drain),0)
r.standards={lake:Math.max(...b.a.drain),manning:v.manning(1,10,.04,10000),darcy:v.darcy(.0001,5,10,1000,86400),night:v.solar(45,80).flux,noon:v.solar(0,80.5).flux,translation:faceFlux(1,0,1,0,20000,86400)*20000}
assert.equal(r.standards.night,0);assert.equal(r.standards.translation,86400);assert(Math.abs(r.standards.darcy-.432)<1e-12)
function advance(w){
 w.step();const t=w.ledger;r.days++
 for(const [k,d] of Object.entries({water:t.water.error,energy:t.energy.error,salt:t.saltBudget.error,dust:t.residual,mud:t.mud.error,carbon:t.carbon.error,nitrogen:t.nitrogen.error})){
  r.max[k]=Math.max(r.max[k]||0,Math.abs(d)/w.N)
  assert(Math.abs(d)/w.N<1e-7,k+' '+d+' D'+w.day)
 }
 for(const k in r.limits)if(k.toLowerCase().includes('cfl'))r.limits[k]=Math.max(t[k],r.limits[k]);else r.limits[k]+=t[k]
 assert(t.cfl<=.881)
 if(w.day%10===1)for(const k of fields){
  const signed=['temp','meanT','pressure','u','v','air','subT','bed'].includes(k)
  for(const x of w.a[k])assert(Number.isFinite(x)&&(signed||x>=-1e-8),k+' '+x+' D'+w.day)
 }
}
for(let size=0;size<=3;size++){
 const w=new World({size})
 for(let i=0;i<4;i++)w.step()
 const start=performance.now()
 for(let j=0;j<8;j++)advance(w)
 r.perf.push({size,N:w.N,ms:(performance.now()-start)/8,mem:process.memoryUsage()})
}
const a=new World({size:0}),d=new World({size:0,diagnostics:false})
d.flags=()=>{throw Error('classification feedback')}
for(let j=0;j<55;j++){a.step();d.step()}
assert.deepEqual(a.a,d.a);assert.deepEqual(a.animals,d.animals);r.labels=true
for(let opt of [{},{sub:12},{sub:24},{sub:48},{flatHeat:true},{feedback:false},{dx:10000},{dx:40000}]){
 const w=new World({size:0,...opt}),trace=[]
 for(let i=0;i<25;i++){advance(w);trace.push(w.series.at(-1).temp)}
 const span=k=>Math.max(...w.trace.map(x=>x[k]))-Math.min(...w.trace.map(x=>x[k]))
 r.ablation.push({opt,trace,land:span('land'),sea:span('ocean'),m:w.series.at(-1).m,trace24:w.trace})
}
for(let x of r.ablation.slice(0,4))x.rmse=Math.sqrt(avg(x.trace.map((v,j)=>(v-r.ablation[3].trace[j])**2)))

const base=new World({size:0,seed:26262})
base.spawn(base.land[33],'wolf');base.spawn(base.land[33],'deer')
base.animals.at(-2).e=.66
const noPredation=base.clone(),noFixation=base.clone(),noChannels=base.clone()
noPredation.links=false;noFixation.fixation=false;noChannels.channels=false
r.ablateLife=[]
for(let day=0;day<65;day++){
 for(const u of [base,noPredation,noFixation,noChannels])advance(u)
 r.ablateLife.push([base,noPredation,noFixation,noChannels].map(w=>({day:w.day,animals:w.animals.length,flows:w.food.flows,stocks:w.food.stocks,n:w.ledger.nitrogen.after,m:w.series.at(-1).m})))
}
assert.notDeepEqual(noPredation.animals,base.animals)
assert.notDeepEqual(noFixation.a.mineralN,base.a.mineralN)
assert.notDeepEqual(noChannels.a.pool,base.a.pool)
fs.writeFileSync('standards_v9.json',JSON.stringify(r,null,2))
console.log(r.standards,r.days,r.max)
