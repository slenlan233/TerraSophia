'use strict'
// Structural soak. Historical blocks are replayed to stress retention, not counted as new research.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const v=require('./build_v10'),{readBlob,recoverRun:openRun,sha,engine,unpackBytes}=require('./runstore_v10')
const frozen=require('./V10_FREEZE_9119/build_v10'),frozenCode=engine('V10_FREEZE_9119')
const recoverRun=(dir,seed,api,read)=>openRun(dir,seed,frozen,read,frozenCode)
const dir=path.resolve('V10_FREEZE_9119/run10_9119'),read=k=>readBlob(dir,k)
const report={kind:'R66 retention replay only',node:process.version,engine:engine(),seed:9119,start:new Date().toISOString(),checks:[],samples:[]}
const file='soak_v10_'+Date.now()+'.json'
function save(){fs.writeFileSync(file,JSON.stringify(report,null,2))}
function mark(test,data){report.checks.push({test,data});save();console.log(test,JSON.stringify(data).slice(0,300))}
function mem(){global.gc();return Object.fromEntries(Object.entries(process.memoryUsage()).map(([k,x])=>[k,Math.round(x/10485.76)/100]))}
function recover(){
 const heads=[0,1,2].map(k=>JSON.parse(read('gen'+k+'.json'))).sort((a,b)=>b.day-a.day)
 const latest=heads[0],bad=latest.file.slice(0,4)+'.json',tail=JSON.parse(read('D3650.json')).tail
 for(const [test,name] of [['torn-manifest',bad],['absent-hot-state',latest.file],['torn-cold-chunk',tail+'.part']]){
  const res=recoverRun(dir,9119,v,k=>{
   if(k!==name)return read(k)
   if(test==='absent-hot-state')throw Error('injected read error')
   return Buffer.from('incomplete')
  })
  assert.equal(res.w.day,3600)
  mark(test,{day:res.w.day,rejected:res.bad.length,segments:res.segments})
 }
 assert.throws(()=>recoverRun(dir,9119,v,k=>k.endsWith('.part')?Buffer.alloc(1):read(k)),/No intact checkpoint/)
 mark('all-heads-failed','closed')
}
function sample(active,label,byteTotal){
 const {w,obs:o}=active
 const hot=Object.fromEntries(Object.keys(v.archiveLimits).map(k=>[k,o.book[k]?.length||0]))
 hot.frames=o.frames.length;hot.history=w.history.length;hot.series=w.series.length
 const caps={...v.archiveLimits,frames:400,history:60,series:730}
 for(const [k,x] of Object.entries(hot))assert(x<=caps[k],k)
 assert.equal(o.cold.length,0)
 const size=mem()
 const timing=[]
 for(let i=0;i<3;i++){
  const t=performance.now();v.detect(o.frames,o.book.papers,o.book);timing.push(performance.now()-t)
 }
 const row={label,hot,counts:{...o.book.counter},memoryMiB:size,detectMs:timing,cumulativeInputBytes:byteTotal}
 report.samples.push(row);save();console.log(label,hot.papers,o.book.counter.papers,size.heapUsed,size.rss)
}
function replay(){
 const active=recoverRun(dir,9119,v),{w,obs:o}=active
 const refs=[]
 for(let h=active.tail;h;){
  const x=read(h+'.part')
  refs.unshift(h);h=unpackBytes(x,h).prev
 }
 const flow={...o.book.counter}
 let bytes=0,n=0,pruneTime=0,sinkBytes=0,total=0
 sample(active,0,0)
 // 8 passes of actual frozen entries. Keep references only for the current block + hot window.
 // Model the cold sink as a streaming hash, so no test archives persist or contend with the user.
 const digest=require('node:crypto').createHash('sha256')
 for(let j=1;j<=8;j++){
  for(const h of refs){
   const input=read(h+'.part')
   bytes+=input.length
   const {rows}=unpackBytes(input,h)
   for(const {type,items} of rows){
    const dst=type==='frames'?o.frames:type==='history'||type==='series'?w[type]:o.book[type]
    dst.push(...items)
    const t=performance.now();v.prune(o,w);pruneTime+=performance.now()-t;n++
   }
   for(const r of o.cold){
    const raw=require('node:v8').serialize(r)
    sinkBytes+=raw.length;digest.update(raw);total+=r.items.length
   }
   o.cold=[]
  }
  for(const [k,count] of Object.entries(flow))assert.equal(o.book.counter[k],(j+1)*count,k)
  sample(active,j,bytes)
 }
 const papers=o.book.papers.length+o.book.counter.papers
 assert(papers>=4800&&o.frames.length+o.book.counter.frames>=24000)
 mark('streamed-history',{passes:8,papers,frames:o.frames.length+o.book.counter.frames,n,pruneTime,sinkBytes,total,streamDigest:digest.digest('hex')})
}
async function roundtrip(){
 const {w,obs:o}=recoverRun(dir,9119,v)
 const a=v.pack(w,o,o.ids[0]),chunks=new Map()
 const m={day:w.day,...await v.makePages(a,(h,x)=>chunks.set(h,x))}
 const restored=await v.restorePages(m,h=>chunks.get(h))
 const b=v.unpack(restored)
 const normalized=x=>v.unportable(v.portable(x))
 // Object insertion order is immaterial. A byte hash of the entire JSON document is not.
 const compare=['book','pending','twin','frames'].map(k=>{
  const x=normalized(a.science[k]),y=normalized(b.obs.snapshot()[k])
  const same=require('node:util').isDeepStrictEqual(x,y)
  const rawEqual=sha(v.portable(x))===sha(v.portable(y))
  return {k,same,rawEqual}
 })
 mark('page-roundtrip',{bytes:m.bytes,compare})
 assert(compare.every(v=>v.same))
}
async function main(){
 if(!process.argv[2]||process.argv[2]==='recovery')recover()
 if(!process.argv[2]||process.argv[2]==='pages')await roundtrip()
 if(!process.argv[2]||process.argv[2]==='soak')replay()
 report.success=true
}
main().catch(e=>{report.error=e.stack;console.error(e.stack);process.exitCode=1}).finally(()=>{report.end=new Date().toISOString();save();console.log(file)})
