'use strict'
// Guarded Edge file-origin tests. All writes are in a temporary browser profile, never the source run.
const fs=require('node:fs'),v8=require('node:v8'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const {chromium}=require('./.v8-browser/node_modules/playwright-core'),api=require('./build_v10')
const {pathToFileURL}=require('node:url'),path=require('node:path')
const sum=x=>crypto.createHash('sha256').update(x).digest('hex')
const id=Date.now(),output='recovery_v10_'+id+'.json',tmp=path.resolve('fixture_v10_'+id+'.gs10')
const report={start:new Date().toISOString(),tests:[],seed:9119}
function record(name,value){report.tests.push({name,value});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(name,JSON.stringify(value).slice(0,320))}
function fixture(){
 const folder='V10_FREEZE_9119/run10_9119/'
 const x=fs.readFileSync(folder+'D3650.bin')
 assert.equal(sum(x),'b6f309b4e653dd2f1bcb639b9eea19b24b1e380af56971a1b0508f52c0567ac2')
 const {state,tail}=v8.deserialize(z.inflateRawSync(x)),raw=fs.readFileSync(folder+tail+'.part')
 assert.equal(sum(raw),tail)
 // A deliberately short cold fixture plus the real pending forecast. Not a new decade run.
 state.science.cold=v8.deserialize(z.inflateRawSync(raw)).rows.slice(0,27)
 const compressed=z.gzipSync(api.portable({p:state,tail:null,coldBytes:0,limits:{days:30,seconds:180,memory:768,archiveMB:32}}))
 fs.writeFileSync(tmp,Buffer.concat([Buffer.from('GS10'+sum(compressed)),compressed]),{flag:'wx'})
 record('fixture',{compressed:compressed.length,source:sum(x),coldRows:state.science.cold.length,pending:state.science.pending.id})
}
async function main(){
 fixture();global.gc()
 const browser=await chromium.launch({channel:'msedge',headless:true})
 try{
  report.edge=browser.version()
  let pg
  const code=fs.readFileSync('grid_scientist_v10.html','utf8').split('<script>\n(()=>{\n').at(-1).split('// END SCIENCE ENGINE')[0]
  report.script=sum(code)
  async function fresh(){
   if(pg)await pg.context().close()
   pg=await browser.newPage()
   await pg.goto(pathToFileURL(path.resolve('v10/page.html')).href)
   await pg.evaluate(src=>{
   const u=URL.createObjectURL(new Blob([src],{type:'text/javascript'}))
   let worker,team=[],id=0
   const view={sel:10,layer:'earth'}
   window.send=(op,args={},ports=[])=>new Promise((ok,no)=>{
    const n=++id,timer=setTimeout(()=>no(Error('worker timeout '+op)),50000)
    worker.onmessage=e=>{
     if(e.data.id!==n)return
     clearTimeout(timer);if(e.data.error)no(Error(e.data.error));else ok(e.data)
    }
    worker.onerror=e=>{clearTimeout(timer);no(Error(e.message))}
    worker.postMessage({op,id:n,view,sel:10,...args},ports)
   })
   window.boot=async n=>{
    worker?.terminate();for(const t of team)t.terminate()
    worker=new Worker(u);team=[]
    const ports=[]
    for(let j=0;j<n;j++){
     const c=new MessageChannel(),w=new Worker(u)
     team.push(w);ports.push(c.port1);w.postMessage({op:'connect',port:c.port2},[c.port2])
    }
    const p=await send('init',{config:{seed:9119,size:0},warm:0,methods:{},ports},ports)
    return p.perf.workers
   }
   window.readFile=()=>send('restore',{file:document.querySelector('#read10').files[0]})
   window.attempt=async fn=>{try{await fn();return 'unexpected success'}catch(e){return e.message}}
   window.storage=(store,key,value)=>new Promise((ok,no)=>{
    const r=indexedDB.open('grid-scientist-v10')
    r.onsuccess=()=>{
     const db=r.result,tx=db.transaction(store,'readwrite'),s=tx.objectStore(store),q=value===undefined?s.get(key):s.put(value,key)
     tx.oncomplete=()=>{db.close();ok(q.result)};tx.onabort=()=>no(tx.error)
    }
   })
   window.fingerprint=async()=>{
    await send('save')
    const g=await storage('heads','manual')
    const hashes={}
    for(const [k,v] of g.index)(hashes[k]??=[]).push(v)
    return {day:g.day,hashes}
   }
  },code)
   await pg.setInputFiles('#read10',tmp)
  }
  await fresh()
  const state=await pg.evaluate(async()=>{
   await boot(0)
   const f=await readFile()
   const old=await storage('meta','bytes')
   await storage('meta','bytes',32*1048576)
   const refused=await attempt(()=>send('autosave')),status=(await send('status')).health
   const stopped=await attempt(()=>send('step',{auto:true}))
   const heads=(await send('archive')).result
   await storage('meta','bytes',old)
   const r=await send('autosave')
   return {day:f.world.day,pending:f.science.pending?.id,refused,stopped,unpublished:heads.length,retained:status.pending,afterRetry:r.health}
  })
  record('disk-pressure',state)
  assert.equal(state.unpublished,0);assert.equal(state.retained,27);assert.match(state.stopped,/磁盘预算/);assert.equal(state.afterRetry.pending,0)
  const cold=await pg.evaluate(async()=>{
   const {tail,hot}=(await send('bundle')).result
   let h=tail,items=['GSA1'],pages=0
   function add(data){
    const head=new DataView(new ArrayBuffer(4))
    head.setUint32(0,data.size??data.byteLength,true);items.push(head.buffer,data)
   }
   add(hot)
   while(h){const s=(await send('archive',{h})).result;add(s.page);h=s.prev;pages++}
   const file=new Blob(items)
   const d=await storage('meta','bytes')
   const bad=await attempt(()=>send('restore',{file:new Blob([file.slice(0,-1)])}))
   const before=await storage('meta','bytes')
   await send('restore',{file})
   const after=await storage('meta','bytes')
   const older=(await send('roots')).result
   const prev=(await send('archive')).result[0]
   await storage('heads','g2',{...prev,seq:prev.seq+1,key:'g2'})
   const rejected=await attempt(()=>send('save'))
   const restored=await send('load')
   return {d,before,after,pages,bad,rejected,roots:older.length,day:restored.world.day,skipped:restored.perf.health.fallback}
  })
  record('bundle-CAS',cold)
  assert(cold.d>0&&cold.before===cold.d&&cold.after===cold.d&&cold.pages===2&&cold.roots===1)
  assert.match(cold.rejected,/其他窗口/);assert.equal(cold.skipped.length,1);assert.match(cold.bad,/越界/)
  let first
  for(const n of [0,2,4]){
   await fresh()
   const result=await pg.evaluate(async n=>{
    const workers=await boot(n);await readFile()
    // Same pending experiment, no future frames supplied. Exercise completion and the next decision.
    let last,peak=0
    for(let j=0;j<6;j++){
     last=await send('step',{auto:true})
     peak=Math.max(peak,last.perf.health.estimated)
     if(j===2&&n===2){await send('save');await send('load')}
    }
    return {workers,peak,job:last.perf.job,mark:await fingerprint()}
   },n)
   const h=result.mark.hashes
   result.mark.pages=Object.fromEntries(Object.keys(h).sort().map(k=>[k,sum(h[k].join(''))]))
   delete result.mark.hashes
   const keys=Object.keys(result.mark.pages)
   result.mark.earth=sum(keys.filter(k=>k.startsWith('a.')).map(k=>result.mark.pages[k]).join(''))
   result.mark.all=sum(JSON.stringify(result.mark.pages))
   result.diff=first&&keys.filter(k=>first.pages[k]!==result.mark.pages[k])
   record('resume-'+n,result);assert.equal(result.workers,n+1);assert.equal(result.mark.day,3656)
   if(first)assert.deepEqual(result.diff,[])
   first=result.mark
  }
  report.success=true
 }finally{await browser.close()}
}
main().catch(e=>{report.failure=e.stack;console.error(e.stack);process.exitCode=1}).finally(()=>{
 if(fs.existsSync(tmp))fs.unlinkSync(tmp)
 report.end=new Date().toISOString()
 fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(output)
})
