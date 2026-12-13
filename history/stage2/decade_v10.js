'use strict'
// Independent, bounded local runner. Immutable archives and recoverable checkpoints. No network.
const api=require('./build_v10'),fs=require('node:fs'),v8=require('node:v8'),zlib=require('node:zlib'),crypto=require('node:crypto'),path=require('node:path')
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
const {engine,recoverRun}=require('./runstore_v10'),code=engine()
const seed=+(process.argv[3]||9119),days=+(process.argv[2]||3650)
if(!Number.isSafeInteger(seed)||!Number.isSafeInteger(days)||days<0||days>365000)throw Error('Invalid seed or absolute target')
const suffix=process.argv[4]||''
if(!/^[A-Za-z0-9_-]{0,48}$/.test(suffix))throw Error('Invalid run label')
const dir='run10_'+seed+(suffix?'_'+suffix:'')
fs.mkdirSync(dir,{recursive:true})
const fn=n=>path.join(dir,n)
const encode=o=>zlib.deflateRawSync(v8.serialize(o),{level:1})
function commit(key,data){
 const name=fn(key),tmp=name+'.partial'
 fs.writeFileSync(tmp,data,{flush:true});fs.renameSync(tmp,name)
}
const read=name=>JSON.parse(fs.readFileSync(fn(name),'utf8'))
const stats=a=>{
 const x=a.slice().sort((u,v)=>u-v),n=x.length
 return {n,avg:x.reduce((i,j)=>i+j,0)/(n||1),p95:x[Math.floor(.95*n)],p99:x[Math.floor(.99*n)]}
}
const milestones=[0,30,90,365,1095,1825,3650]
let w=new api.World({size:0,seed}),o=new api.Observatory(w)
let data={seed,config:w.config(),code,version:process.version,history:[],errors:[],milestones:[]},tail=null
if(seed!==9119||suffix){
 const lock=fn('writer.lock')
 fs.writeFileSync(lock,String(process.pid),{flag:'wx',flush:true})
 process.once('exit',()=>{if(fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock)})
}
const latest=recoverRun(dir,seed,api)
if(latest){
 ;({w,obs:o,data,tail}=latest)
 if(latest.bad.length)console.warn('Rejected checkpoint(s)',latest.bad)
 if(seed===9119&&!suffix&&w.day<days)throw Error('Protected decade reference. Copy to run10_9119_branch and supply branch as the last argument.')
 console.log('Recovered',w.day,latest.segments,'cold segments')
}
if(!latest&&seed===9119&&!suffix)throw Error('Specify an output label for seed 9119, e.g. replica')
let times=[],plans=[],step0=w.day
function snapshot(){
 if(fs.statfsSync('.').bavail*fs.statfsSync('.').bsize<2**31)throw Error('磁盘空间不足')
 if(o.cold?.length){
  const page=encode({prev:tail,rows:o.cold})
  tail=digest(page);commit(tail+'.part',page);o.cold=[]
 }
 const b=o.book
 if(milestones.includes(w.day)&&!data.milestones.includes(w.day))data.milestones.push(w.day)
 if(times.length){
  global.gc?.()
  data.history.push({day:w.day,since:step0,days:stats(times),plans:stats(plans),rss:process.memoryUsage().rss,heap:process.memoryUsage().heapUsed,papers:b.papers.length+(b.counter.papers||0),active:b.papers.length,paths:b.paths.length+(b.counter.paths||0),methods:b.strategy,archived:{...b.counter},last:b.notes.at(-1)?.text,forecasts:b.models.length+(b.counter.models||0),spent:b.spent,balance:o.credit.balance,groups:w.animals.length})
  data.history.at(-1).methods=structuredClone(b.strategy)
 }
 const p=encode({state:api.pack(w,o,o.ids[0]),data,tail}),hash=digest(p)
 const slot='gen'+(data.history.length%3),file=slot+'-'+hash+'.bin'
 let old=null
 if(fs.existsSync(fn(slot+'.json')))try{old=read(slot+'.json')}catch{console.warn('Replacing invalid rolling head',slot)}
 commit(file,p);commit(slot+'.json',JSON.stringify({code,day:w.day,hash,file}))
 if(old&&old.file!==file&&new RegExp('^'+slot+'-[a-f0-9]{64}[.]bin$').test(old.file))fs.unlinkSync(fn(old.file))
 if(milestones.includes(w.day)){
  commit('D'+w.day+'.bin',p);commit('D'+w.day+'.json',JSON.stringify({day:w.day,hash,tail,code}))
 }
 commit('results.json',JSON.stringify(data,null,2))
 console.log(w.day,times.length,stats(times).avg.toFixed(1),'ms/day',b.seq,'papers',b.spent,'cost',Math.round(process.memoryUsage().rss/1048576),'MiB')
 times=[];plans=[];step0=w.day
}
async function run(){
 let stop=false
 if(+process.env.GRID_GUARD_PID===process.ppid){
  process.stdin.on('data',b=>{if(b.toString().includes('STOP'))stop=true})
  process.stdin.unref?.()
 }
if(!latest)snapshot()
while(w.day<days&&!stop){
 const t=performance.now()
 if(!o.pending&&o.frames.length>=10){
  try{o.plan()}catch(e){data.errors.push([w.day,e.message]);if(data.errors.length>3)throw e}
  plans.push(performance.now()-t)
 }
 o.step()
 for(const k of ['water','energy','carbon','nitrogen','mud','saltBudget'])if(!(Math.abs(w.ledger[k].error)<1e-4))throw Error(w.day+' '+k+' '+w.ledger[k].error)
 times.push(performance.now()-t)
 await new Promise(done=>setImmediate(done))
 if(stop||w.day%90===0||milestones.includes(w.day)||w.day%365===0||w.day===days||o.cold?.length>480)snapshot()
}
process.stdin.destroy()
if(stop)console.log('Safe checkpoint',w.day)
}
run().catch(e=>{console.error(e);process.exitCode=1})
// end of bounded driver
