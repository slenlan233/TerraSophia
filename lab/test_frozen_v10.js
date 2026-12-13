'use strict'
// Only existing, trusted station archives. This audit never writes to a source run.
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),v=require('./build_v10'),{engine,sha}=require('./runstore_v10')
assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
const label=process.argv[2]||'shanhai31'
assert.match(label,/^[a-z0-9_-]{1,42}$/i)
const dbfile='station10_'+label+'.sqlite',db=new DatabaseSync(dbfile,{readOnly:true})
const config=JSON.parse(db.prepare('SELECT payload FROM config WHERE id=1').get().payload)
assert.equal(config.engine,engine())
const reports=db.prepare('SELECT log FROM samples ORDER BY seq').all().map(v=>JSON.parse(v.log))
db.close()
const result={label,config,verified:[],years:[],reports},max=(a,f)=>Math.max(...a.map(f))
const days=reports.filter(q=>q.days?.count)
let cursor=0
for(const q of days){assert.equal(q.day-q.days.count,cursor);cursor=q.day}
for(let y=1;y<=Math.ceil(cursor/365);y++){
 const rows=days.filter(q=>Math.ceil(q.day/365)===y),last=rows.at(-1)
 const sum=f=>rows.reduce((a,b)=>a+f(b),0)
 const weighted=k=>sum(r=>r[k]?r[k].count*r[k].mean:0)/Math.max(1,sum(r=>r[k]?.count||0))
 const ledger=Object.fromEntries(Object.keys(last.ledger).map(k=>[k,{abs:max(rows,r=>r.ledger[k].abs),relative:max(rows,r=>r.ledger[k].relative)}]))
 result.years.push({year:y,to:last.day,count:sum(q=>q.days.count),mean:weighted('days'),maxBatchP95:max(rows,q=>q.days.p95),maxBatchP99:max(rows,q=>q.days.p99),plans:sum(q=>q.plans?.count||0),meanPlan:weighted('plans'),rssMax:max(rows,q=>q.rss),hot:last.hotBytes,cold:last.chainBytes,papers:last.active+(last.archived.papers||0),spent:last.spent,groups:last.groups,ledger})
}
async function verify(file){
 const fd=fs.openSync(file,'r'),size=fs.fstatSync(fd).size,hash=crypto.createHash('sha256')
 let offset=0
 function read(n){
  assert.ok(n>0&&n<=96*1048576&&n+offset<=size)
  const buf=Buffer.allocUnsafe(n)
  for(let c=0;c<n;){let m=fs.readSync(fd,buf,c,n-c,null);assert(m>0);c+=m}
  offset+=n;hash.update(buf);return buf
 }
 const next=()=>read(read(4).readUInt32LE(0))
 try{
  assert.equal(read(4).toString(),'GSA1')
  const {p,state}=await v.open10(new Blob([next()]))
  const tail=state.tail||state.detached||null
  const q=reports.findLast(r=>r.day===p.day)
  assert.equal(q.tail,tail);const coldBytes=q.chainBytes
  assert.equal(p.config.seed,config.config.world.seed)
  const counts={}
  let h=tail,n=0,bytes=0
  while(h){
   const buf=next();assert.equal(sha(buf),h);bytes+=buf.length;n++
   const x=await v.decodeCold10(buf)
   for(const r of x.rows){assert(r.day<=q.day);counts[r.type]=(counts[r.type]||0)+r.items.length}
   h=x.prev
  }
  assert.equal(offset,size);assert.equal(bytes,coldBytes)
  const {w,obs}=v.unpack(p),b=obs.book,m=b.memory||{}
  assert.equal(w.day,q.day);assert.equal(obs.frames.at(-1).day,w.day);assert.equal(b.spent,q.spent)
  for(const k of new Set([...Object.keys(counts),...Object.keys(b.counter)]))assert.equal(counts[k]||0,b.counter[k]||0,k)
  const total=k=>(counts[k]||0)+(b[k]?.length||0)
  const hist={}
  for(const a of w.animals){const key=a.species??a.kind??a.type??a.sp??'group';hist[key]=(hist[key]||0)+1}
  const summary={schemaChecked:true,file,day:w.day,size,sha256:hash.digest('hex'),pages:n,coldBytes,counts,seq:b.seq,papers:total('papers'),hot:b.papers.length,paths:total('paths'),spent:b.spent,pending:!!obs.pending,frames:obs.frames.length,groups:w.animals.length,hist,cadence:{day:b.cadence?.day,supported:b.cadence?.supported,rank:b.cadence?.rank},memory:{cards:m.cards?.length,projects:m.projects?.length,seen:m.seen,retrieved:m.retrieved,uses:m.uses,shifts:m.shifts,examined:m.examined}}
  console.log(w.day,n,summary.papers,summary.spent,summary.paths,summary.memory)
  result.verified.push(summary)
 }finally{fs.closeSync(fd)}
}
async function main(){
 const files=fs.readdirSync('.').filter(k=>k.startsWith(dbfile+'-D')&&k.endsWith('.gs10all'))
 for(const file of files)await verify(file)
 assert(result.verified.some(v=>v.day===cursor))
 const name='frozen_v10_'+Date.now()+'.json'
 fs.writeFileSync(name,JSON.stringify(result,null,2),{flag:'wx'});console.log(name)
}
main().catch(e=>{console.error(e);process.exitCode=1})
