'use strict'
const fs=require('node:fs'),v=require('./build_v10'),assert=require('node:assert/strict'),{sha,engine}=require('./runstore_v10')
const id=Date.now(),file='ecosystem_v10_'+id+'.json',out={start:new Date().toISOString(),engine:engine(),script:sha(fs.readFileSync(__filename)),rivers:[],columns:[],meadows:[],predators:[]}
function flush(){fs.writeFileSync(file,JSON.stringify(out,null,2),{flush:true})}
function near(x,y,tol=1e-7){assert(Math.abs(x-y)<tol,JSON.stringify({x,y}))}
const total=a=>a.reduce((x,y)=>x+y,0)
function inventoryChanges(w){
 const cn={g:35,f:35,sedge:35,herb:35,soilC:35,fungus:35,algae:8,grazer:6,fish:5,pike:5,legume:19,anaerobe:14,seedBank:20,pollinator:6,...Object.fromEntries(v.flora.map(p=>[p.key,p.cn]))}
 const before=Object.fromEntries([...Object.keys(cn),'basinN','mineralN','waterN'].map(k=>[k,w.a[k].slice()]))
 const animals=()=>w.animals.map(p=>[v.animalC(w,p),v.guilds[p.kind].cn])
 const first=animals()
 return B=>{
  let c=0,n=0
  for(const k in before)for(let i=0;i<w.N;i++){
   const d=(w.a[k][i]-before[k][i])*(k==='g'?360:k==='f'?6400:1)
   if(cn[k]){c+=d;n+=d/cn[k]}else n+=d
  }
  for(const [m,r] of first){c-=m;n-=m/r}
  for(const [m,r] of animals()){c+=m;n+=m/r}
  const dc=c-((B.gross||0)-B.respired-(B.burnt||0)),dn=n-((B.fixed||0)+(B.deposition||0))
  out.peakC=Math.max(out.peakC||0,Math.abs(dc));out.peakN=Math.max(out.peakN||0,Math.abs(dn))
  near(dc,0);near(dn,0)
 }
}
try{
 for(const seed of [8756,23706,57108]){
  const w=new v.World({size:0,seed}),a=w.a
  for(let t=0;t<2;t++)w.step()
  const i=w.land.find(i=>w.geo.channel[i]===1&&a.pool[i]>1&&w.near(i).every(j=>!w.geo.water[j]))||w.land.find(i=>a.pool[i]>1)
  const before=sha(Buffer.from(a.pool.buffer))
  for(const open of [false,true])for(const n of [4,8,16,32]){
   const p=v.nestedPatch(w,i,n,6,open)
   for(const b of p.budget)near(b.end,b.expected,1e-10*Math.max(1,b.in+Math.abs(b.start)+b.out))
   if(open)assert(p.budget[0].in+p.budget[0].out>0)
   for(const row of [p.h,p.salt,p.nitrogen])assert(Math.min(...row)>=-1e-12)
   out.rivers.push({seed,i,n,open,budget:p.budget,min:Math.min(...p.h),max:Math.max(...p.h),mean:total(p.h)/(n*n)})
  }
  assert.equal(sha(Buffer.from(a.pool.buffer)),before)
  const j=a.basinDepth.findIndex((v,i)=>v>0&&a.pool[i]>0)
  const checks=[]
  for(const difference of [7,-7]){
   const q=w.clone(),b=q.a
   b.basinHeat[j]=.004186*b.basinDepth[j]*(b.temp[j]-difference)
   b.basinSalt[j]=b.saltMass[j]/b.pool[j]*b.basinDepth[j]
   const before=v.inventories(q),log={basinMix:0,basinHeatFlux:0}
   v.mixWater10(q,j,log,.25)
   const after=v.inventories(q)
   for(const k of ['water','energy','salt','nitrogen'])near(before[k],after[k])
   checks.push({difference,...log})
  }
  assert(checks[0].basinMix<checks[1].basinMix)
  const t=v.inventories(w),ledger={deepVolume:0}
  v.subsurface10(w,ledger,Array.from({length:3},()=>new Float64Array(w.N)))
  assert(ledger.deepVolume>0)
  const u=v.inventories(w);near(t.water,u.water);near(t.energy,u.energy)
  out.columns.push({seed,checks,ledger})
  // Independent controlled exposure of an existing meadow canopy. No births from outside.
  for(const pollination of [true,false]){
   const q=w.clone(),b=q.a
   q.animals=[];q.pollination=pollination
   for(const [name,value] of Object.entries({annual:12,pollinator:.02,dayLength:14,meanT:22,light:18,pool:0,soil:55,deep:140,m:.68,s:0,ice:0,snow:0}))b[name].fill(value)
   const events=[]
   for(let k=0;k<12;k++){
    const verify=inventoryChanges(q),B={respired:0,burnt:0,gross:0,fixed:0,deposition:0}
    v.biosphere(q,B);q.day++
    const end=v.inventories(q)
    verify(B)
    assert(Number.isFinite(end.carbon))
    events.push({k,seeds:total(b.seedBank),pollinators:total(b.pollinator),pike:total(b.pike),births:q.food.flows['annual>seedBank']})
   }
   out.meadows.push({seed,pollination,events})
  }
  assert(out.meadows.at(-2).events.at(-1).seeds>out.meadows.at(-1).events.at(-1).seeds)
  // Replicated predator-survival experiment. Vary initial co-location and foraging success separately.
  const land=w.land.filter(i=>a.pool[i]<1&&!a.fire[i])
  for(const together of [false,true])for(const links of [true,false]){
   const q=w.clone();q.animals=[];q.links=links;q.food={flows:{}}
   for(let k=0;k<14;k++){
    q.spawn(land[k*8],'wolf');q.spawn(land[k*8+(together?0:110)],'deer')
    q.spawn(land[k*8+4],'fox');q.spawn(land[k*8+(together?4:114)],'hare')
   }
   const founders=new Map(q.animals.map(p=>[p.id,[p.trait,p.cold]])),series=[]
   for(let k=0;k<110;k++){
    const B={respired:0},verify=inventoryChanges(q)
    v.fauna(q,B,Math.imul(seed,k+1));q.day++
    const end=v.inventories(q)
    verify(B);assert(Number.isFinite(end.carbon))
    for(const p of q.animals)if(founders.has(p.id))assert.deepEqual([p.trait,p.cold],founders.get(p.id))
    if(k%10===9)series.push({day:k+1,wolf:q.animals.filter(p=>p.kind==='wolf').length,fox:q.animals.filter(p=>p.kind==='fox').length,flows:{...q.food.flows}})
   }
   out.predators.push({seed,together,links,series})
  }
  flush()
 }
 out.success=true
}catch(e){out.failure=e.stack;console.error(e.stack);process.exitCode=1}finally{out.end=new Date().toISOString();flush();console.log(file,out.success)}
