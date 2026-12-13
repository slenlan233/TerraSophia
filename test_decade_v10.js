'use strict'
// Archive load test only. The hot state is stationary, the archive clock is artificial.
// Replay every real record, without creating invented experiments in a live world.
const fs=require('node:fs'),z=require('node:zlib'),assert=require('node:assert/strict'),v8=require('node:v8')
const {sha,engine}=require('./runstore_v10'),{Station,measured}=require('./station_v10')
assert(+process.env.GRID_GUARD_PID===process.ppid)
const id=Date.now(),file='stress10_'+id+'.sqlite',out='pressure_v10_'+id+'.json'
const cfg={world:{size:0,seed:9119},mode:'archive-replay-only'}
const report={id,script:sha(fs.readFileSync(__filename)),engine:engine(),file,kind:cfg.mode,started:new Date().toISOString(),repetitions:7,rows:[],checks:[]}
const flush=()=>fs.writeFileSync(out,JSON.stringify(report),{flush:true})
const get=(h,suffix)=>{
 const raw=fs.readFileSync('V10_FREEZE_9119/run10_9119/'+suffix)
 assert.equal(sha(raw),h)
 return v8.deserialize(z.inflateRawSync(raw,{maxOutputLength:96*1048576}))
}
let station
try{
 console.log(out)
 const names=[]
 let h=get('b6f309b4e653dd2f1bcb639b9eea19b24b1e380af56971a1b0508f52c0567ac2','D3650.bin').tail
 while(h){assert(names.length<49);names.unshift(h);h=get(h,h+'.part').prev}
 assert.equal(names.length,49);report.source=names
 global.gc()
 station=new Station(file,cfg,{cap:1024})
 const {w,obs:o}=station.load()
 for(let r=0;r<report.repetitions;r++){
  const times=[]
  for(const key of names){
   const {rows}=get(key,key+'.part')
   for(const x of rows){
    x.day+=3650*r
    o.book.counter[x.type]=(o.book.counter[x.type]||0)+x.items.length
   }
   o.cold=rows
   const q=station.save(w,o)
   assert.equal(o.cold.length,0)
   times.push(q.saveMs)
   report.rows.push({cycle:r+1,source:key,lastStamp:rows.at(-1).day,saveMs:q.saveMs,ram:q.rss,heap:q.heap,external:q.external,bytes:q.chainBytes})
  }
  global.gc()
  const blocks=station.db.prepare('SELECT COUNT(*) AS n FROM cold').get().n
  const hot=station.db.prepare('SELECT COUNT(*) AS n FROM heads').get().n
  assert.equal(hot,3)
  const t=performance.now(),evidence=station.lookup('papers',3650*r,3650*(r+1),3)
  assert(evidence.length>0)
  const check={stampDays:3650*(r+1),hot,blocks,lookupMs:performance.now()-t,history:{...o.book.counter},bytes:station.total,times:measured(times),memory:process.memoryUsage()}
  report.checks.push(check);flush()
  console.log('replay-years',10*(r+1),blocks,station.total,Math.round(check.memory.rss/1048576),'MiB')
 }
 const tail=station.tail,total=station.total
 station.close();station=null
 const start=performance.now()
 station=new Station(file,cfg)
 const x=station.load()
 assert.deepEqual(x.obs.book.counter,o.book.counter);assert.equal(x.w.day,0)
 assert.equal(tail,station.tail);assert.equal(total,station.total)
 const early=station.lookup('papers',0,3650,1),late=station.lookup('papers',24000,25550,1)
 assert(early.length&&late.length)
 report.recovery={ms:performance.now()-start,tail,total,early,late}
 report.success=true
}catch(e){report.failure=e.stack;process.exitCode=1;console.error(e.stack.slice(0,500))}
finally{station?.close();report.end=new Date().toISOString();flush()}
