'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),v=require('./build_v10'),{engine}=require('./runstore_v10')
assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
const result={code:engine(),component:[],coupled:[]},file='evolution_v10_'+Date.now()+'.json'
const save=()=>fs.writeFileSync(file,JSON.stringify(result,null,2))
const sum=a=>a.reduce((a,b)=>a+b,0)
const count=(w,k)=>w.animals.reduce((a,b)=>a+(b.kind===k),0)
// Isolate movement and metabolism with no photosynthesis or additions. Same initial food and random draws per seed.
function prey(seed,treatment){
 const w=new v.World({size:0,seed,diverse:true}),B={respired:0}
 w.food={flows:{}};w.hunt={}
 if(treatment==='reduced encounter')w.hunt.width=12000
 if(treatment==='half basal')w.hunt.metabolism=.5
 if(treatment==='no prey links')w.links=false
 if(treatment==='start together'){
  const deer=w.animals.filter(a=>a.kind==='deer')
  w.animals.filter(a=>a.kind==='wolf').forEach((a,i)=>a.i=deer[i%deer.length].i)
 }
 if(treatment==='absent')w.animals=w.animals.filter(a=>a.kind!=='wolf')
 const z=v.inventories(w),n=count(w,'wolf'),days=365,series=[]
 let wolfDays=0,loss=null,maxGeneration=0
 for(let d=1;d<=days;d++){
  v.fauna(w,B,(seed^Math.imul(268771,d))>>>0)
  const nw=count(w,'wolf')
  wolfDays+=nw
  if(nw===0)loss??=d
  if(loss)assert.equal(nw,0)
  if(d%30===0||d===days)series.push([d,nw,count(w,'fox'),count(w,'hare'),count(w,'deer')])
  for(const a of w.animals)maxGeneration=Math.max(maxGeneration,a.generation||0)
 }
 const end=v.inventories(w),c=(end.carbon-z.carbon+B.respired)/w.N,N=(end.nitrogen-z.nitrogen)/w.N
 assert(Math.abs(c)<1e-8&&Math.abs(N)<1e-8,'C/N '+[c,N])
 const caught=Object.entries(w.food.flows).filter(([k])=>k.endsWith('>wolf')).reduce((s,[k,x])=>s+x,0)
 if(treatment==='no prey links'||treatment==='absent')assert.equal(caught,0)
 return {seed,treatment,n,loss,wolfDays,caught,c,N,maxGeneration,series}
}
for(const t of ['control','reduced encounter','half basal','no prey links','start together','absent']){
 const test=[]
 for(const s of [42,9119,247159,6124,774139,902,809,2031])test.push(prey(s,t))
 result.component.push(...test);save();console.log(file,t,sum(test.map(r=>r.wolfDays))/test.length)
}
for(const seed of [42,247159]){
 let i=-1
 for(const nest of [2,4,8,16]){
  const w=new v.World({size:0,seed,nest,diverse:true}),o=new v.Observatory(w)
  const test={seed,nest,days:16,fields:{},max:{},boundaries:[]}
  const peak=(k,x)=>{assert(Number.isFinite(x)&&Math.abs(x)<1e-7,k+' '+x);test.max[k]=Math.max(test.max[k]||0,Math.abs(x))}
  for(let d=0;d<test.days;d++){
   o.step()
   const q=w.patch
   if(i===-1)i=q.i
   assert.equal(i,q.i);assert.equal(q.days,w.day)
   assert(q.V.every(x=>x>=0));assert(q.H.every(Number.isFinite))
   peak('localWater',q.waterError);peak('localHeat',q.energyError)
   peak('restriction',sum(q.V)/q.V.length-w.a.rockWater[i])
   for(const k of ['water','energy','carbon','nitrogen','saltBudget','mud'])peak(k,w.ledger[k].error/w.N)
   for(const p of v.guildPlants10)for(const k of [p.key,p.root])assert(w.a[k].every(x=>x>=-1e-12))
   test.boundaries.push([q.exchange,q.heat,w.a.rockWater[i],w.a.rockT[i]])
  }
  for(const p of v.floraRich10)test.fields[p.key]=sum(w.a[p.key])/w.N
  test.groups=Object.fromEntries(Object.keys(v.guilds).map(k=>[k,count(w,k)]))
  const cp=v.unpack(structuredClone(v.pack(w,o,o.ids[0])))
  o.step();cp.obs.step()
  assert.deepEqual(cp.w.patch,w.patch)
  for(const k of v.fields)assert.deepEqual(cp.w.a[k],w.a[k])
  result.coupled.push(test);save();console.log('refine',seed,nest,test.boundaries.at(-1))
 }
}
