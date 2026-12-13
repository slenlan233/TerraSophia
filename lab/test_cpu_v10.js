'use strict'
// Fixed initial world, identical observation rights and audit every simulated day.
const fs=require('node:fs'), assert=require('node:assert/strict'),crypto=require('node:crypto'),os=require('node:os')
const {engine}=require('./runstore_v10')
assert(process.env.GRID_GUARD_PID,'Use guard_v10.py')
const [suite='base',size='3',count='5',mode='nature',seed='3081133996']=process.argv.slice(2)
const cfg={size:+size,seed:+seed,dx:20000,sub:8,preset:0,mode:1,...(suite==='rich'?{diverse:true,nest:4}:{})}
assert(['nature','science','intensive'].includes(mode)&&Number.isInteger(+count)&&+count>0&&+count<=500&&cfg.size>=0&&cfg.size<=3)
const root='./V10_FREEZE_247159',engine0=engine(root)
const ref=require(root+'/build_v10')
const file='cpu10_'+suite+'_'+Date.now()+'.json'
const sha=(w,keys)=>{const h=crypto.createHash('sha256');for(const k of keys)h.update(w.a[k]);return h.update(JSON.stringify(w.animals)).digest('hex')}
const summary=(rows,key)=>{const a=rows.map(r=>r[key]).sort((x,y)=>x-y),p=x=>a[Math.ceil(a.length*x)-1];return {p50:p(.5),p95:p(.95),p99:p(.99),mean:a.reduce((s,x)=>s+x,0)/a.length}}
const runs=[],save=()=>fs.writeFileSync(file,JSON.stringify({engine0,cfg,mode,count:+count,affinityMax:+process.env.GRID_CPU_LIMIT,node:process.version,cpu:os.cpus()[0].model,runs},null,1))
const schema=suite==='rich'?require('./build_v10'):ref,keys=schema.fields,start=sha(new schema.World(cfg),keys)
async function run(kind,n){
 const original=kind==='base',v=original?ref:require('./build_v10')
 const w=new v.World(cfg)
 assert.equal(sha(w,keys),start)
 const lab=new v.Observatory(w)
 if(mode==='intensive')v.setCredits(lab,{...lab.credit,mode:'free'},0)
 const rows=[],record={kind,n,start,engine:original?engine0:engine(),rows};runs.push(record)
 const init=performance.now()
 const pool=original?null:await require('./cpu_v10').createCPU(w,kind,n)
 if(pool)assert.equal(pool.stats().backend,kind)
 record.initMs=performance.now()-init
 try{
 for(let j=0;j<+count;j++){
  const t=performance.now(),cpu=process.cpuUsage()
  if(mode!=='nature'){lab.plan();if(mode==='intensive'&&lab.frames.length>=12)assert(lab.call('discover_ast',{k:'m'}).ok)}
  const t1=performance.now()
  if(pool)await lab.stepAsync(pool)
  else lab.step()
  const ms=performance.now()-t,usage=process.cpuUsage(cpu)
  const errors={}
  for(const key of ['water','energy','carbon','nitrogen','saltBudget','mud']){
   errors[key]=w.ledger[key].error/w.N
   assert(Math.abs(errors[key])<1e-7,key+' '+errors[key])
  }
  for(const k of ['mass','upperMass','ice','pool','q','soil','ground','deep','waterN','rockWater','mineralN','oxygen']){
   for(const x of w.a[k])if(!(x>=-1e-10))throw Error(k+' '+x)
  }
  rows.push({day:w.day,ms,research:t1-t,cores:(usage.user+usage.system)/1000/ms,...w.timing,spent:lab.book.spent,rss:process.memoryUsage().rss,errors,hash:sha(w,keys),nativeHash:sha(w,v.fields),patchHash:w.patch&&crypto.createHash('sha256').update(JSON.stringify(w.patch)).digest('hex'),pool:pool?.stats()})
  if(j%5===0)save()
 }
 const warm=rows.slice(+count>2?2:0)
 record.summary=Object.fromEntries(['ms','column','water','air','life','cores','research'].map(k=>[k,summary(warm,k)]))
 record.dps=1000/record.summary.ms.mean
 record.papers=lab.book.papers.map(p=>[p.k,p.status,p.public?.skill])
 if(runs.length>1){record.same=rows.every((r,i)=>r.hash===runs[0].rows[i].hash);assert(record.same,'trajectory changed');assert.deepEqual(record.papers,runs[0].papers)
  const peer=runs.find(x=>x!==record&&x.engine===record.engine)
  if(peer)for(const [i,r] of rows.entries()){
   for(const k of ['nativeHash','patchHash','spent'])assert.equal(r[k],peer.rows[i][k],k+' mismatch D'+r.day)
  }}
 console.log(file,kind,n,'ms',record.summary.ms.mean,'d/s',record.dps,'same',record.same)
 }finally{await pool?.close();save()}
}
;(async()=>{
 const cases={rich:[['js',1],['js',4],['simd',4]],base:[['base',1]],matrix:[['base',1],['js',1],['wasm',1],['simd',1],['js',2],['js',4],['js',6],['js',8],['simd',4]],pair:[['js',1],['simd',4]],full:[['js',1],['js',4],['simd',4]],oldnew:[['base',1],['js',1]]}
 for(const [k,n] of cases[suite]){if(n<=+process.env.GRID_CPU_LIMIT)await run(k,n);global.gc()}
})().catch(e=>{save();console.error(e);process.exitCode=1})
