'use strict'
// Bounded component and coupling checks. No calibration to real-world data.
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10'),{engine,sha}=require('./runstore_v10')
const report={node:process.version,script:sha(fs.readFileSync(__filename)),engine:engine(),start:new Date().toISOString(),tests:[],max:{},limits:{faces:0,limited:0,airCFL:0,hydroCFL:0},days:0}
const filename='natural_v10_'+Date.now()+'.json'
const output=()=>fs.writeFileSync(filename,JSON.stringify(report,null,2))
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const sum=a=>a.reduce((x,y)=>x+y,0)
function save(name,x){report.tests.push({name,x});output();console.log(name,JSON.stringify(x).slice(0,210))}
function near(x,y,eps=1e-9){assert(Math.abs(x-y)<eps,'|'+x+' - '+y+'| ≥ '+eps)}
function buffers(n){return Array.from({length:10},()=>new Float64Array(n))}
function audit(w){
 const t=w.ledger
 for(const k of ['water','energy','carbon','nitrogen','mud','saltBudget','dust']){
  const x=Math.abs(k==='dust'?t.residual:t[k].error)/w.N
  report.max[k]=Math.max(report.max[k]||0,x)
  assert(x<1e-7,k+' D'+w.day+' '+x)
 }
 for(const k of v.fields){
  const signed=['air','subT','upperT','upperU','upperV','upperP','u','v','temp','meanT','pressure','bed','rockT','basinHeat'].includes(k)
  for(const x of w.a[k])assert(Number.isFinite(x)&&(signed||x>=-1e-9),k+' '+x+' D'+w.day)
 }
 assert(t.cfl<=.880001)
 report.limits.faces+=t.faces;report.limits.limited+=t.limited
 report.limits.airCFL=Math.max(report.limits.airCFL,t.cfl)
 report.limits.hydroCFL=Math.max(report.limits.hydroCFL,t.hydroCFL)
 report.days++
}
function manufactured(n,u,D){
 const L=160000,t=24000,dx=L/n,k=2*Math.PI/L
 const steps=Math.ceil(t*(Math.abs(u)/dx+2*D/dx**2)/.31),dt=t/steps
 const exact=(i,t)=>2+Math.sin(k*((i+.5)*dx-u*t))*Math.exp(-k*k*D*t)
 let x=Float64Array.from({length:n},(_,i)=>exact(i,0)),next=x.slice()
 for(let s=0;s<steps;s++){
  for(let i=0;i<n;i++){
   const flux=(i,j)=>v.faceFlux(x[i],x[j],u,D,dx,dt)
   next[i]=x[i]+flux((i+n-1)%n,i)-flux(i,(i+1)%n)
  }
  ;[x,next]=[next,x]
 }
 near(sum(x),2*n);return {n,steps,rmse:Math.sqrt(mean(x.map((z,i)=>(z-exact(i,t))**2)))}
}
function analytic(){
 near(v.solar(35,80).flux,0);near(v.faceFlux(1,0,1,0,20000,86400)*20000,86400)
 near(v.darcy(.0001,5,10,1000,86400),.432)
 const out=[[0,1800],[1.2,0],[1.2,1800]].map(([u,D])=>{
  const grid=[32,64,128].map(n=>manufactured(n,u,D))
  assert(grid[0].rmse>grid[1].rmse&&grid[1].rmse>grid[2].rmse)
  return {u,D,grid}
 })
 const w=new v.World({size:0,seed:8971}),a=w.a
 a.bed.fill(0);a.pool.fill(1000);a.pool[127]=375;a.bed[127]=.625
 v.waterStep(w,{exportMud:0,eroded:0,deposited:0},buffers(w.N),600)
 near(sum(a.drain),0);save('analytic',{lake:sum(a.drain),out})
}
function mixing(){
 const w=new v.World({size:0,seed:29}),i=0,a=w.a
 a.u[i]=3;a.v[i]=1;a.upperU[i]=-2;a.upperV[i]=-.5
 a.upperMass[i]=1;a.mass[i]=1.3;a.q[i]=42;a.upperQ[i]=14
 a.air[i]=22;a.upperT[i]=-1;a.subT[i]=9;a.rockT[i]=14
 const m=k=>a.mass[i]*a[k][i]+a.upperMass[i]*a['upper'+k.toUpperCase()][i]
 const p=[m('u'),m('v')],before=v.inventories(w)
 const B={convected:0,falling:0,leak:0,heatRock:0,bath:0,cond:0,upperCond:0,layerHeat:0}
 v.layerMix(a,w.geo,i,B,1/8,25)
 const after=v.inventories(w)
 near(p[0],m('u'));near(p[1],m('v'))
 const water=after.water-before.water,energy=after.energy-before.energy-B.bath
 near(water,0,1e-7);near(energy,0,1e-7)
 assert(B.upperCond>0&&B.convected>0&&B.falling>0)
 save('vertical-exchange',{water,energy,B,p})
}
function integration(){
 for(let preset=0;preset<4;preset++){
  const seed=7700+preset,w=new v.World({size:0,seed,preset}),r=w.clone()
  r.diagnostics=false;r.flags=()=>{throw Error('classification feedback')}
  const log=[]
  for(let d=0;d<20;d++){
   w.step();audit(w)
   if(d<5){r.step();assert.deepEqual(r.a,w.a);assert.deepEqual(r.animals,w.animals)}
   log.push({day:w.day,air:mean(w.a.air),upper:mean(w.a.upperT),pool:mean(w.a.pool),rain:w.sky.rain,cirrus:mean(w.a.cirrus),incomingN:w.ledger.seaN,outgoingN:w.ledger.leached,rockLeak:w.ledger.leak,animals:w.animals.length})
  }
  assert(log.some(x=>x.incomingN>0)&&log.some(x=>x.outgoingN>0))
  const k=w.land.find(i=>w.a.pool[i]>.01)??w.land[0]
  const zz=w.a.pool.slice(),patch=[4,8,16].map(n=>{
   const q=v.nestedPatch(w,k,n,6),meanHeight=mean(q.h),residual=q.residual
   assert(Math.min(...q.h)>=0&&Math.abs(residual)<1e-10*Math.max(1,q.expected))
   return {n,residual,meanHeight,peak:Math.max(...q.h)}
  })
  assert.deepEqual(zz,w.a.pool);save('coupling',{seed,preset,diagnosticPairs:5,patch,log})
 }
 const sub=[8,12,24,48]
 const clocks=sub.map(t=>{
  const w=new v.World({size:0,seed:141897,sub:t})
  for(let i=0;i<4;i++){w.step();audit(w)}
  return w
 })
 const ref=clocks.at(-1).a
 save('time-refinement',clocks.map(w=>({sub:w.sub,errors:Object.fromEntries(['temp','pool','upperT','rockWater','ground'].map(k=>[k,Math.sqrt(mean(w.a[k].map((x,i)=>(x-ref[k][i])**2)))]))})))
}
function ecology(){
 const w=new v.World({size:0,seed:335}),i=w.land.find(j=>w.a.pool[j]<1)
 const baseline=w.clone()
 for(const v of [w,baseline]){
  v.animals=[];v.spawn(i,'wolf');v.spawn(i,'deer');v.spawn(i,'fox');v.spawn(i,'hare')
  v.food={flows:{}}
 }
 baseline.links=false
 let accounting=[]
 for(const r of [w,baseline]){
  const prev=v.inventories(r),B={respired:0}
  v.fauna(r,B,19628)
  const end=v.inventories(r)
  near(end.carbon-prev.carbon+B.respired,0,1e-7);near(end.nitrogen,prev.nitrogen,1e-7)
  accounting.push({on:r.links,flows:r.food.flows,e:r.animals.map(v=>[v.kind,v.e])})
 }
 assert(accounting[0].flows['deer>wolf']>0&&!accounting[1].flows['deer>wolf'])
 const a=new v.World({size:0,seed:61}),b=a.clone()
 b.fixation=false
 for(const r of [a,b]){
  r.animals=[];r.a.fish.fill(0);r.a.pine.fill(0)
  for(let j=0;j<16;j++){r.step();audit(r)}
  near(sum(r.a.fish),0);near(sum(r.a.pine),0);assert.equal(r.animals.length,0)
 }
 assert(a.ledger.fixed>0);near(b.ledger.fixed,0)
 save('food-web',{accounting,fixation:[a.ledger.fixed,b.ledger.fixed],deltaMineralN:sum(a.a.mineralN)-sum(b.a.mineralN),noSpontaneousRecruitment:true})
}
function resources(){
 const w=new v.World({size:0,seed:917})
 w.resources={mode:'fixed',initial:0}
 const lab=new v.Observatory(w)
 for(let i=0;i<12;i++){lab.plan();lab.step()}
 assert(lab.waiting&&w.day===12);assert.equal(lab.book.spent,0)
 v.setCredits(lab,{mode:'renew',amount:350,period:2},0)
 lab.step();lab.step();lab.plan()
 assert(lab.book.spent>0&&lab.pending)
 const x=v.unpack(v.pack(w,lab,lab.ids[0]))
 for(let i=0;i<6;i++){lab.step();x.obs.step()}
 assert.deepEqual(w.a,x.w.a);assert.deepEqual(lab.book.papers,x.obs.book.papers)
 save('resources',{day:w.day,spent:lab.book.spent,balance:lab.credit.balance,papers:lab.book.papers.length})
}
function adaptive(){
 const samples=[]
 for(const seed of [23741,45019,97013]){
  const configs=[[8,false],[8,true],[48,true]]
  const trials=configs.map(([sub,adaptiveFlow])=>{
   const w=new v.World({size:0,seed,sub,adaptiveFlow}),t=performance.now()
   let cfl=0,faces=0,lim=0,steps=0
   for(let j=0;j<4;j++){
    w.step();audit(w);const b=w.ledger;cfl=Math.max(cfl,b.hydroCFL)
    faces+=b.faces;lim+=b.limited;steps+=b.waterSteps
   }
   if(adaptiveFlow)assert(cfl<=.220001)
   return {w,sub,adaptiveFlow,cfl,steps,ms:performance.now()-t,limited:lim/faces}
  })
  const ref=trials.at(-1).w.a
  samples.push({seed,trials:trials.map(({w,...r})=>({...r,rmse:Math.sqrt(mean(w.a.pool.map((x,i)=>(x-ref.pool[i])**2)))}))})
 }
 save('adaptive',samples)
}
function supervisor(){
 const vm=require('node:vm'),fn=require('./v10/watchdog')
 const calls=[],self={postMessage:p=>calls.push(p)}
 let clock=0,tick,pings=0
 vm.runInNewContext('('+fn.toString()+')()',{self,performance:{now:()=>clock},setInterval:f=>tick=f})
 const msg=data=>self.onmessage({data}),port={postMessage:()=>pings++}
 const step=(n,reply=false)=>{for(let i=0;i<n;i++){clock+=2000;tick();if(reply)port.onmessage()}}
 msg({port});step(200);assert.equal(pings,0)
 msg({id:1});clock+=3600000;tick();assert.equal(calls.length,0)
 step(49);assert.equal(pings,1);assert.equal(calls.length,2);assert(calls[1].stop)
 msg({done:true,id:1});port.onmessage();msg({id:2});step(151,true)
 assert(calls.at(-1).stop&&calls.at(-1).id===2);msg({done:true,id:2})
 msg({id:3});step(3,true);msg({done:true,id:3});step(600)
 assert.equal(calls.length,3)
 const seed=44127,w=new v.World({seed,size:0}),i=v.stationIds(w)[0]
 const design=Array.from({length:20},(_,j)=>[j,j===19?24:j+1,1,.002])
 const s=v.synthesize(i,(ops,n)=>v.assayProgram(w,ops,n),{policy:'horizon',budget:40,prior:[{utility:1,design,windows:design,id:7}]})
 assert(s.cost<=40&&!s.design.id)
 save('supervisor',{timing:'virtual, 2 second ticks',calls,pings,seed,scheduleCost:s.cost})
}
const cases={analytic,mixing,integration,ecology,resources,adaptive,supervisor}
try{
 for(const name of process.argv[2]?[process.argv[2]]:Object.keys(cases))cases[name]()
 report.success=true
}catch(e){report.failure=e.stack;throw e}finally{report.end=new Date().toISOString();output();console.log(filename)}
