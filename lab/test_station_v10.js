'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process')
const {Station,signature}=require('./station_v10'),api=require('./build_v10')
const config={world:{seed:146931,size:0,sub:8},mode:'science'}
if(process.argv[2]==='crash'){
 const s=new Station(process.argv[3],config),{w,obs}=s.load()
 obs.step()
 s.save(w,obs,{},()=>process.exit(71))
 throw Error('Fault injection was not reached')
}
async function main(){
const t=Date.now(),out='station_v10_'+t+'.json',file='lab10_'+t+'.sqlite'
const r={config,signature,file,start:new Date().toISOString(),tests:[]}
const save=(name,v)=>{r.tests.push([name,v]);fs.writeFileSync(out,JSON.stringify(r,null,2),{flush:true});console.log(name,v)}
let s
try{
 s=new Station(file,config)
 const {w,obs:o}=s.load()
 const retired=w.clone(),slots=retired.a,keeper=w.clone()
 const advance=()=>{if(!o.pending&&o.frames.length>=10)o.plan();o.step()}
 s.save(w,o)
 while(w.day<11)advance()
 const checkpoint=api.recycledWorld10(w,retired)
 assert.equal(checkpoint.a,slots);assert.deepEqual(checkpoint,w.clone())
 assert.notEqual(checkpoint.a.m.buffer,w.a.m.buffer);assert.notEqual(keeper.a.m.buffer,slots.m.buffer)
 const digest=checkpoint.a.temp.slice()
 assert(o.pending);s.save(w,o)
 const second=new Station(file,config),other=second.load()
 while(w.day<12)advance()
 for(let n=0;n<112;n++)o.book.notes.push({text:'archive pressure '+n,day:w.day})
 api.prune(o,w)
 const batched=o.cold.length
 const old=s.cap;s.cap=1
 assert.throws(()=>s.save(w,o),/冷段/);assert.equal(o.cold.length,batched)
 s.cap=old;s.save(w,o);assert(!o.cold.length)
 save('quotaRetry',batched)
 assert.throws(()=>second.save(other.w,other.obs),/其他进程/)
 second.close()
 const hits=s.lookup('notes',0,13)
 assert(hits.some(p=>p.n>=64));save('oldEvidence',hits[0].n)
 const output=file+'.gs10all'
 await s.export(output,w,o)
 const b1=fs.readFileSync(output),d1=new Blob([b1.subarray(8,8+b1.readUInt32LE(4))])
 const state=await api.readPortable10(d1)
 assert.equal(state.p.day,w.day);assert.deepEqual(state.p.a,w.a)
 await assert.rejects(api.readPortable10(d1.slice(0,-7)))
 save('bundle',{name:output,bytes:fs.statSync(output).size})
 s.close();s=null
 const kill=cp.spawnSync(process.execPath,['--max-old-space-size=144',__filename,'crash',file],{timeout:12000,encoding:'utf8',windowsHide:true})
 assert.equal(kill.status,71,kill.stderr)
 s=new Station(file,config)
 const a=s.load();assert.equal(a.w.day,12);assert.equal(a.obs.pending.steps,o.pending.steps)
 save('rollbackAfterExit',a.w.day)
 for(let k=0;k<5;k++){
  advance();if(!a.obs.pending)a.obs.plan();a.obs.step()
 }
 for(const k of api.fields)assert.deepEqual(w.a[k],a.w.a[k])
 assert.deepEqual(w.animals,a.w.animals)
 // Same canonical snapshot schema. A fresh book omits optional properties which snapshot() stores as undefined.
 const optional=['cadence','desk','memory','insights']
 const keys=new Set([...Object.keys(o.book),...Object.keys(a.obs.book)])
 for(const k of keys)if(Object.hasOwn(o.book,k)!==Object.hasOwn(a.obs.book,k)){
  assert(optional.includes(k));assert.equal(o.book[k],undefined);assert.equal(a.obs.book[k],undefined)
 }
 assert.deepEqual(o.snapshot().book,a.obs.snapshot().book)
 assert.deepEqual(o.pending,a.obs.pending)
 assert.deepEqual(checkpoint.a.temp,digest);assert.equal(checkpoint.day,11)
 save('privateBufferReuse',true)
 save('replayed',{day:w.day,papers:o.book.papers.length,spent:o.book.spent})
 s.save(w,o)
 s.db.exec("UPDATE heads SET hot=x'00' WHERE seq=(SELECT max(seq) FROM heads)")
 s.close();s=new Station(file,config)
 const b=s.load();assert.equal(b.w.day,12)
 save('badHot',s.rejected)
 s.db.exec("UPDATE cold SET packed=x'00'")
 s.close();s=new Station(file,config)
 const c=s.load();assert.equal(c.w.day,11)
 save('badCold',s.rejected)
 r.success=true
}catch(e){r.failure=e.stack;process.exitCode=1;console.error(e.stack.slice(0,600))}
finally{s?.close();r.end=new Date().toISOString();fs.writeFileSync(out,JSON.stringify(r,null,2));console.log(out)}
}
main().catch(e=>{console.error(e);process.exitCode=1})
