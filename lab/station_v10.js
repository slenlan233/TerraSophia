'use strict'
// Offline bounded host, for trusted local experiments. No network, no UI or scorer in the agent.
const fs=require('node:fs'),z=require('node:zlib'),v8=require('node:v8'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),api=require('./build_v10'),{sha,engine}=require('./runstore_v10')
const M=1048576,signature=engine()
function checkRun(yes,msg){if(!yes)throw Error(msg)}
function room(file){
 const s=fs.statfsSync(file)
 checkRun(s.bavail*s.bsize>2**31,'磁盘余量不足 2 GiB')
}
const encode=v=>z.deflateRawSync(v8.serialize(v),{level:1})
const decode=b=>v8.deserialize(z.inflateRawSync(b,{maxOutputLength:128*M}))
const measured=(xs)=>{
 if(!xs.length)return null
 const values=xs.slice().sort((a,b)=>a-b),pct=p=>values[Math.ceil(p*values.length)-1]
 return {count:xs.length,mean:values.reduce((a,b)=>a+b,0)/values.length,p95:pct(.95),p99:pct(.99)}
}
const safeInt=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
const tag=(day,cursor,h)=>sha(Buffer.from([signature,day,cursor||'-',h].join('/')))
class Station{
 constructor(file,config,{cap=1024}={}){
  checkRun(safeInt(cap,64,8192),'冷库限额 64..8192 MiB')
  this.cap=cap*M;this.rejected=[];this.file=file
  room('.')
  const db=this.db=new DatabaseSync(file)
  try{
   db.exec('PRAGMA busy_timeout=1500; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA wal_autocheckpoint=256; PRAGMA cache_size=-8192; PRAGMA temp_store=FILE; PRAGMA journal_size_limit=8388608')
   db.exec('CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY,payload TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS heads(seq INTEGER PRIMARY KEY, day INT, tail TEXT, hash TEXT, seal TEXT, hot BLOB);'+
    'CREATE TABLE IF NOT EXISTS cold(hash TEXT PRIMARY KEY, parent TEXT, packed BLOB, bytes INT, total INT);'+
    'CREATE TABLE IF NOT EXISTS catalog(kind TEXT, day INT, batch INT, n INT, hash TEXT, PRIMARY KEY(hash,batch));'+
    'CREATE INDEX IF NOT EXISTS lookup ON catalog(kind,day);'+
    'CREATE TABLE IF NOT EXISTS samples(seq INTEGER PRIMARY KEY,day INT,log TEXT)')
   const stamp=JSON.stringify({version:1,engine:signature,config})
   db.prepare('INSERT OR IGNORE INTO config VALUES(1,?)').run(stamp)
   checkRun(db.prepare('SELECT payload FROM config WHERE id=1').get().payload===stamp,'不同引擎、种子或负载须用不同目录标签')
   this.config=config
   this.seq=db.prepare('SELECT COALESCE(MAX(seq),0) AS n FROM heads').get().n
   this.bytes=db.prepare('SELECT COALESCE(SUM(bytes),0) AS n FROM cold').get().n
   this.tail=null;this.total=0
  }catch(e){db.close();throw e}
 }
 close(){this.db.close()}
 block(h){
  const page=this.db.prepare('SELECT * FROM cold WHERE hash=? AND length(packed)<=?').get(h,32*M)
  checkRun(page&&page.packed.length===page.bytes&&sha(page.packed)===h,'冷段校验失败')
  return page
 }
 walk(tail,visit){
  let n=0,count=0,h=tail
  while(h){
   checkRun(++n<=100000,'链超长')
   const x=this.block(h)
   if(visit)visit(x)
   count+=x.bytes;h=x.parent
  }
  return {count,n}
 }
 load(){
  const rows=this.db.prepare('SELECT seq, day, hash, seal, tail FROM heads ORDER BY seq DESC').all()
  if(!rows.length){
   checkRun(!this.bytes&&!this.db.prepare('SELECT 1 FROM samples LIMIT 1').get(),'缺失进度头，拒绝初始化')
   const w=new api.World(this.config.world),obs=new api.Observatory(w)
   this.baseDay=0
   return {w,obs}
  }
  for(const head of rows)try{
   const {seq,day,tail,hash,seal}=head
   checkRun(seal===tag(day,tail,hash),'清单校验失败')
   const packed=this.db.prepare('SELECT hot FROM heads WHERE seq=? AND length(hot)<=?').get(seq,96*M)?.hot
   checkRun(packed&&sha(packed)===hash,'热档校验失败')
   const state=decode(packed),counts={}
   checkRun(state.day===day&&state.config.seed===this.config.world.seed,'断点不匹配')
   const {count,n}=this.walk(tail,b=>{
    const x=api.unportable(z.gunzipSync(b.packed,{maxOutputLength:64*M}).toString())
    assert.equal(x.prev,b.parent)
    for(const row of x.rows)counts[row.type]=(counts[row.type]||0)+row.items.length
   })
   assert.deepEqual(counts,state.science.book.counter)
   const answer=api.unpack(state),o=answer.obs
   checkRun(o.frames.at(-1).day===day&&(!o.pending||o.pending.day+o.pending.steps===day),'研究时钟无效')
   if(o.twin&&o.twin.history.length<o.twin.main.length)assert.equal(o.twin.seed.day+o.twin.history.length,day)
   this.tail=tail;this.total=count;this.segments=n;this.baseDay=day;this.activeSeq=seq
   return answer
  }catch(e){this.rejected.push({seq:head.seq,error:e.message})}
  throw Error('没有可恢复的完整记录，保留原库。'+JSON.stringify(this.rejected))
 }
 save(w,o,stats={},beforeCommit){
  room('.')
  const start=performance.now(),db=this.db,seq=this.seq+1,day=w.day,rows=o.cold||[]
  checkRun(this.baseDay!=null&&day>=this.baseDay,'先恢复再写入')
  let tail=this.tail,total=this.total,added=0
  db.exec('BEGIN IMMEDIATE')
  try{
   assert.equal(db.prepare('SELECT COALESCE(MAX(seq),0) AS n FROM heads').get().n,this.seq,'其他进程已经更新此库')
   const put=db.prepare('INSERT INTO cold VALUES(?,?,?,?,?)'),index=db.prepare('INSERT INTO catalog VALUES(?,?,?,?,?)')
   for(let j=0;j<rows.length;j+=24){
    const batch=rows.slice(j,j+24),raw=Buffer.from(api.portable({prev:tail,rows:batch}))
    checkRun(raw.length<=64*M,'单段原文超限')
    const payload=z.gzipSync(raw,{level:2}),h=sha(payload)
    checkRun(payload.length<=32*M,'单段压缩超限')
    total+=payload.length
    const old=db.prepare('SELECT hash FROM cold WHERE hash=?').get(h)
    if(!old){
     added+=payload.length
     checkRun(this.bytes+added<=this.cap,'全库冷段达到上限，保留上一次提交')
     put.run(h,tail,payload,payload.length,total)
     batch.forEach((r,j)=>index.run(r.type,r.day,j,r.items.length,h))
    }else this.block(h)
    tail=h
   }
   const state=api.pack(w,o,o.ids[0]);state.science.cold=[]
   const payload=encode(state),h=sha(payload)
   checkRun(payload.length<=96*M,'热存档过大')
   db.prepare('INSERT INTO heads VALUES(?,?,?,?,?,?)').run(seq,day,tail,h,tag(day,tail,h),payload)
   // If two newer generations are damaged, do not evict the only valid previous one.
   db.prepare('DELETE FROM heads WHERE seq NOT IN (?, ?, ?)').run(seq,this.activeSeq||seq,Math.max(1,seq-1)===this.activeSeq?seq-2:seq-1)
   const mem=process.memoryUsage()
   const report={...stats,day,seq,from:this.baseDay,tail,chainBytes:total,archiveBytes:this.bytes+added,hotBytes:payload.length,
    rss:mem.rss,heap:mem.heapUsed,external:mem.external,groups:w.animals.length,active:o.book.papers.length,archived:{...o.book.counter},spent:o.book.spent,
    pending:o.pending?.id||null,stageMs:performance.now()-start,rejected:this.rejected}
   db.prepare('INSERT INTO samples VALUES(?,?,?)').run(seq,day,JSON.stringify(report))
   if(beforeCommit)beforeCommit()
   db.exec('COMMIT')
   this.seq=this.activeSeq=seq;this.tail=tail;this.total=total;this.baseDay=day;this.bytes+=added;this.rejected=[]
   o.cold=[]
   return {...report,saveMs:performance.now()-start}
  }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
 }
 // Backward lookup is human-side only. Read one compressed batch at a time.
 lookup(kind,start,end,limit=12){
  checkRun(safeInt(limit,1,50)&&safeInt(start,0,end)&&end<=365000,'查询范围无效')
  const rows=this.db.prepare('WITH RECURSIVE chain(h) AS (SELECT ? UNION ALL SELECT c.parent FROM cold c JOIN chain ON c.hash=chain.h WHERE c.parent IS NOT NULL) SELECT e.* FROM catalog e JOIN chain ON e.hash=chain.h WHERE kind=? AND day BETWEEN ? AND ? ORDER BY day DESC,batch DESC LIMIT ?').all(this.tail,kind,start,end,limit)
  return rows.map(v=>{
   const x=api.unportable(z.gunzipSync(this.block(v.hash).packed,{maxOutputLength:64*M}).toString()).rows[v.batch]
   assert.equal(x.type,v.kind);assert.equal(x.day,v.day)
   return {...v,items:x.items.slice(-4).map(q=>({id:q.id,day:q.day,topic:q.k||q.policy||q.target,status:q.status}))}
  })
 }
 async export(file,w,o){
  checkRun(!o.cold?.length&&w.day===this.baseDay,'导出前须完成提交')
  room('.')
  checkRun(!fs.existsSync(file),'禁止覆盖已有备份')
  const page=await api.pagedBackup10(api.pack(w,o,o.ids[0]),{tail:this.tail,coldBytes:this.total,limits:{days:30,seconds:180,memory:512,archiveMB:this.cap/M}})
  const hot=Buffer.from(await page.arrayBuffer())
  checkRun(hot.length<=96*M&&this.total<=this.cap,'超出浏览器导入限额')
  const temp=file+'.'+process.pid+'.partial',fd=fs.openSync(temp,'wx')
  const write=buf=>{let n=0;while(n<buf.length)n+=fs.writeSync(fd,buf,n,buf.length-n)}
  const append=buf=>{const bytes=Buffer.alloc(4);bytes.writeUInt32LE(buf.length);write(bytes);write(buf)}
  try{
   write(Buffer.from('GSA1'));append(hot)
   const r=this.walk(this.tail,page=>append(page.packed));assert.equal(r.count,this.total)
   fs.fsyncSync(fd)
  }finally{fs.closeSync(fd)}
  fs.renameSync(temp,file)
 }
}
module.exports={Station,measured,signature}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1})
async function main(){
 checkRun(+process.env.GRID_GUARD_PID===process.ppid,'请用 python -B guard_v10.py station_v10.js 启动')
 const [label,d='365',s='189781',mode='science',cmd='run',kind='papers',from='0',to='365000']=process.argv.slice(2)
 checkRun(/^[a-z0-9_-]{1,42}$/i.test(label)&&safeInt(+d,0,365000)&&safeInt(+s,1,4294967295)&&['science','nature','intensive'].includes(mode),'标签 1..42 个字母数字下划线，绝对日 0..365000，种子正整数，负载 science/nature/intensive')
 checkRun(['run','export','query'].includes(cmd),'run / export / query')
 const file='station10_'+label+'.sqlite',cfg={world:{seed:+s,size:+(process.env.GRID_SIZE||0),sub:8},mode}
 checkRun(safeInt(cfg.world.size,0,3),'GRID_SIZE=0..3')
 if(process.env.GRID_DIVERSE==='1')cfg.world.diverse=true
 const nest=Number(process.env.GRID_NEST||0)
 checkRun([0,2,4,8,16].includes(nest),'GRID_NEST=0,2,4,8,16')
 if(nest)cfg.world.nest=nest
 checkRun(cmd==='run'||fs.existsSync(file),'文件不存在')
 const st=new Station(file,cfg,{cap:+(process.env.GRID_COLD_MB||1024)})
 let stop=false,cpu
 process.stdin.on('data',b=>{if(b.toString().includes('STOP'))stop=true})
 process.stdin.unref?.()
 try{
  const {w,obs:o}=st.load()
  console.log(file,'day',w.day,'RAM guarded',st.rejected)
  if(cmd==='query')return console.log(JSON.stringify(st.lookup(kind,+from,+to)))
  if(cmd==='export')return await st.export(file+'-D'+w.day+'-'+Date.now()+'.gs10all',w,o)
  if(!st.seq){
   if(mode==='intensive')api.setCredits(o,{mode:'free'})
   st.save(w,o)
  }
  const n=Math.min(Number(process.env.GRID_CPU_LIMIT)||1,Number(process.env.GRID_PHYSICS)||1)
  checkRun(safeInt(n,1,8)&&['js','wasm','simd'].includes(process.env.GRID_BACKEND||'js'),'无效 CPU 配置')
  cpu=await require('./cpu_v10').createCPU(w,process.env.GRID_BACKEND||'js',n)
  const interval=+(process.env.GRID_INTERVAL||30)
  checkRun(safeInt(interval,1,60),'间隔 1..60 模拟日')
  let dt=[],plans=[],ledger={},lastSave=performance.now()
  while(w.day<+d&&!stop){
   const t=performance.now()
   if(mode!=='nature'&&!o.pending&&o.frames.length>=10){
    await api.recall10(o,st.tail,async h=>api.unportable(z.gunzipSync(st.block(h).packed,{maxOutputLength:64*M}).toString()))
    o.plan();plans.push(performance.now()-t)
   }
   if(mode==='intensive'&&o.frames.length>=16&&o.pending&&o.pending.steps===2){
    const extra=api.agenda(o).find(x=>x.score>.82)
    if(extra){
     const result=o.call(extra.name,extra.args);o.book.review[extra.name]=extra
     if(!result.ok)throw Error(result.error)
    }
   }
   // Passive observations use the same sampling, without a research agenda.
   await o.stepAsync(cpu)
   for(const k of ['water','energy','carbon','nitrogen','mud','saltBudget']){
    const q=w.ledger[k],e=Math.abs(q.error)
    if(!(e<1e-4))throw Error('账本超限 '+k+' D'+w.day)
    const a=ledger[k]??={abs:0,relative:0}
    a.abs=Math.max(a.abs,e);a.relative=Math.max(a.relative,e/Math.max(1,Math.abs(q.before),Math.abs(q.after)))
   }
   dt.push(performance.now()-t)
   await new Promise(ok=>setImmediate(ok))
   if(stop||w.day>=+d||dt.length>=interval||w.day%365===0||performance.now()-lastSave>120000||o.cold?.length>=144){
    const report=st.save(w,o,{days:measured(dt),plans:measured(plans),ledger,stop,cpu:cpu.stats()})
    console.log('Committed D'+w.day,report.days.mean.toFixed(1),'ms/day',report.days.p95.toFixed(1),'p95',report.saveMs.toFixed(1),'ms save',report.archiveBytes,'cold',stop?'SAFE STOP':'')
    dt=[];plans=[];ledger={};lastSave=performance.now()
   }
  }
 }finally{await cpu?.close();st.close();process.stdin.destroy()}
}
