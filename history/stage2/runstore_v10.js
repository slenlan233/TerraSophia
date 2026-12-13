'use strict'
// For trusted local Node snapshots only. Validate all referenced blobs before promoting a head.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const v8=require('node:v8'),z=require('node:zlib'),assert=require('node:assert/strict')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const hash=/^[a-f0-9]{64}$/
function engine(base=__dirname){
 const dir=path.join(base,'v10')
 const ignored=new Set(['startup','lab','ui','dashboard','chronicle','exchange','archive','console','vault','storage','acceleration','watchdog'])
 const files=fs.readdirSync(dir).filter(x=>x.endsWith('.js')&&!ignored.has(x.split('.')[0])).sort()
 return sha(Buffer.concat([Buffer.from(fs.readFileSync(path.join(dir,'vault.js'),'utf8').split('function portable')[0]),...files.map(f=>fs.readFileSync(path.join(dir,f)))]))
}
function readBlob(dir,key){
 const target=path.join(dir,key),st=fs.lstatSync(target)
 assert(st.isFile()&&st.size>0&&st.size<=(key.endsWith('.json')?16384:96*1048576),'Unexpected file type or size')
 return fs.readFileSync(target)
}
function unpackBytes(buf,h){
 assert.equal(sha(buf),h,'Content hash does not match')
 return v8.deserialize(z.inflateRawSync(buf,{maxOutputLength:128*1048576}))
}
function recoverRun(dir,seed,api,read=k=>readBlob(dir,k),code=engine()){
 const bad=[],rows=[],files=fs.readdirSync(dir).filter(k=>/^gen[012]\.json$/.test(k))
 if(!files.length){
  if(fs.readdirSync(dir).some(k=>k.endsWith('.bin')||k==='results.json'))throw Error('Existing run has no rolling heads. Preserve it and recover from a milestone separately.')
  return null
 }
 for(const k of files){
  try{
   const g=JSON.parse(read(k))
   assert.match(g.hash,hash);assert.equal(g.file,k.slice(0,4)+'-'+g.hash+'.bin')
   assert(Number.isSafeInteger(g.day)&&g.day>=0)
   rows.push(g)
  }catch(e){bad.push([k,e.message])}
 }
 for(const g of rows.sort((a,b)=>b.day-a.day)){
  if(g.code!==code)throw Error('Research engine mismatch. Use a separate directory.')
  try{
   const x=unpackBytes(read(g.file),g.hash)
   assert.equal(x.data.code,code);assert.equal(x.data.seed,seed)
   assert.equal(x.state.config.seed,seed);assert.equal(x.state.day,g.day)
   const {w,obs}=api.unpack(x.state)
   assert.equal(obs.frames.at(-1).day,w.day)
   if(obs.pending)assert.equal(obs.pending.day+obs.pending.steps,w.day)
   if(obs.twin&&obs.twin.history.length<obs.twin.main.length)assert.equal(obs.twin.seed.day+obs.twin.history.length,w.day)
   if(w.day){assert.equal(x.data.history.at(-1).day,w.day);assert.equal(obs.book.spent,x.data.history.at(-1).spent)}
   let h=x.tail,bytes=0
   const seen=new Set(),counts={}
   while(h!==null){
    assert.match(h,hash);assert(!seen.has(h)&&seen.size<100000,'Bad archive chain');seen.add(h)
    const block=read(h+'.part')
    bytes+=block.length
    const {prev,rows}=unpackBytes(block,h)
    for(const r of rows)counts[r.type]=(counts[r.type]||0)+r.items.length
    h=prev
   }
   assert.deepEqual(counts,obs.book.counter)
   return {w,obs,data:x.data,tail:x.tail,bytes,segments:seen.size,bad}
  }catch(e){bad.push([g.file,e.message])}
 }
 throw Error('No intact checkpoint. Nothing written. '+JSON.stringify(bad))
}
module.exports={engine,readBlob,unpackBytes,recoverRun,sha}
