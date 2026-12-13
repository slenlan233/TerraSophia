'use strict'
// Trusted, frozen decade input. Independent, page-ordered GSA1 export. No database left behind.
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib'),{DatabaseSync}=require('node:sqlite')
const api=require('./V10_FREEZE_247159/build_v10'),{engine,sha,readBlob,unpackBytes}=require('./runstore_v10')
const dir='run10_247159_stage2',id=Date.now(),file='Decade_247159_D3650_'+id+'.gs10all'
const report={file,engine:engine('./V10_FREEZE_247159'),id}
const read=(f,h)=>unpackBytes(readBlob(dir,f),h)
async function write(){
 assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
 assert(!fs.existsSync(dir+'/writer.lock')&&!fs.existsSync(file))
 const meta=JSON.parse(readBlob(dir,'D3650.json'))
 assert.equal(meta.code,engine('./V10_FREEZE_247159'));report.head=meta.hash
 const {state,tail}=read('D3650.bin',meta.hash)
 assert.equal(state.day,3650);assert.equal(state.config.seed,247159);assert.equal(state.science.cold.length,0)
 const chain=[]
 let h=tail
 while(h){assert(!chain.includes(h)&&chain.length<128);chain.unshift(h);h=read(h+'.part',h).prev}
 const db=new DatabaseSync('')
 try{
  db.exec('CREATE TABLE blocks(id INTEGER PRIMARY KEY, hash TEXT, bytes BLOB);PRAGMA cache_size=-4096')
  const put=db.prepare('INSERT INTO blocks(hash,bytes) VALUES (?,?)')
  const counts={}
  let prev=null,coldBytes=0,n=0
  for(const key of chain){
   const rs=read(key+'.part',key).rows
   for(const x of rs)counts[x.type]=(counts[x.type]||0)+x.items.length
   for(let i=0;i<rs.length;i+=24){
    const raw=Buffer.from(api.portable({prev,rows:rs.slice(i,i+24)}))
    assert(raw.length<=64*1048576)
    const b=z.gzipSync(raw,{level:2})
    coldBytes+=b.length;prev=sha(b);n++
    assert(coldBytes<=256*1048576&&b.length<=32*1048576)
    put.run(prev,b)
   }
  }
  assert.deepEqual(counts,state.science.book.counter)
  global.gc()
  const hot=await api.pagedBackup10(state,{tail:prev,coldBytes,limits:{days:30,seconds:180,memory:512,archiveMB:1024}})
  const restored=await api.readPortable10(hot)
  assert.equal(restored.p.day,3650);assert.equal(restored.p.science.pending.id,729)
  assert.deepEqual(restored.p.science.book.counter,counts)
  Object.assign(report,{pages:n,coldBytes,counts,hot:hot.size})
  const tmp=file+'.partial',fd=fs.openSync(tmp,'wx')
  function emit(buf){for(let i=0;i<buf.length;)i+=fs.writeSync(fd,buf,i,buf.length-i)}
  function add(buf){const v=Buffer.alloc(4);v.writeUInt32LE(buf.length);emit(v);emit(buf)}
  try{
   emit(Buffer.from('GSA1'));add(Buffer.from(await hot.arrayBuffer()))
   for(const x of db.prepare('SELECT hash,bytes FROM blocks ORDER BY id DESC').iterate()){
    assert.equal(sha(x.bytes),x.hash);add(x.bytes)
   }
   fs.fsyncSync(fd)
  }finally{fs.closeSync(fd)}
  fs.renameSync(tmp,file)
  report.success=true
 }finally{db.close()}
}
write().catch(e=>{report.failure=e.stack;process.exitCode=1;console.error(e.stack.slice(0,460))}).finally(()=>{
 fs.writeFileSync('decadeExport_v10_'+id+'.json',JSON.stringify(report,null,2),{flag:'wx'})
 console.log(file,report.success)
})
