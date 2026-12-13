'use strict'
const archiveLimits={insights:8,thermal:6,papers:96,paths:10,eco:24,decisions:32,notes:48,netHistory:16,funding:32,procedures:32,processes:8,campaigns:16,models:64,trials:64,invalid:48}
function prune(lab,w){
 const b=lab.book
 const put=(type,items)=>{
  const cold=lab.cold??=[]
  b.counter[type]=(b.counter[type]||0)+items.length
  if(type==='papers')for(const p of items)catalog10(b,p,w.day)
  cold.push({type,day:w.day,items})
 }
 for(const [k,n] of Object.entries(archiveLimits))if(b[k]?.length>n)put(k,b[k].splice(0,b[k].length-n))
 if(lab.frames.length>400)put('frames',lab.frames.splice(0,lab.frames.length-400))
 // Withheld data are never offered to the policy. Only the latest pair is needed for prospective scoring.
 if(w.history.length>60)put('history',w.history.splice(0,w.history.length-60))
 if(w.series.length>730)put('series',w.series.splice(0,w.series.length-730))
}
function portable(v){
 return JSON.stringify(v,(k,x)=>{
  if(ArrayBuffer.isView(x)){
   const a=new Uint8Array(x.buffer,x.byteOffset,x.byteLength)
   let b=''
   if(!a.toBase64)for(let i=0;i<a.length;i+=8192)b+=String.fromCharCode(...a.subarray(i,i+8192))
   return {$type:x.constructor.name,bin:a.toBase64?a.toBase64():btoa(b)}
  }
  return x===Infinity?{$type:'free'}:x
 })
}
function unportable(v){
 return JSON.parse(v,(key,x)=>{
  if(!x?.$type)return x
  if(x.$type==='free')return Infinity
  const T={Float64Array,Float32Array,Uint8Array,Uint16Array,Uint32Array,Int32Array,Int16Array,Int8Array}
  check(Object.hasOwn(T,x.$type),'未知数组格式')
  return new T[x.$type]((Uint8Array.fromBase64?Uint8Array.fromBase64(x.bin):Uint8Array.from(atob(x.bin),i=>i.charCodeAt(0))).buffer)
 })
}
const sha10=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
const enc10=new TextEncoder(),dec10=new TextDecoder()
async function makePages(p,emit){
 let bytes=0
 const index=[]
 async function put(k,obj){
  const payload=enc10.encode(portable(obj))
  bytes+=payload.length;check(bytes<=128*1048576,'超过单代检查点 128 MiB 防线，请先导出科研资料')
  const hash=await sha10(payload)
  index.push([k,hash]);await emit(hash,payload)
 }
 const {science,a,history,series,...base}=p
 const {book,frames,twin,cold,...scienceMeta}=science
 const {main,alternate,hydrology,...twinMeta}=twin||{}
 await put('base',{...base,science:{...scienceMeta,twin:twin?{...twinMeta,main:[],alternate:[],hydrology:hydrology?{drift:hydrology.drift,external:hydrology.external,result:[]}:null}:null}})
 for(const [k,x] of Object.entries(a))await put('a.'+k,x)
 for(const [k,x] of Object.entries(book))if(x!==undefined)await put('b.'+k,x)
 for(const [k,x,n] of [['f',frames,16],['s',series,60],['h',history,1],['m',main,8],['t',alternate,8],['r',hydrology?.result,8]]){
  if(!x?.length)continue
  // Calendar aligned observations keep old pages byte-identical when the hot window slides.
  for(let j=0;j<x.length;){
   const count=n-((x[j]?.day||0)%n)
   await put(k,x.slice(j,j+count));j+=count
  }
 }
 return {index,bytes}
}
async function restorePages(manifest,get){
 let p
 for(const [k,h] of manifest.index){
  const data=await get(h)
  check(data&&await sha10(data)===h,'分块校验失败')
  const x=unportable(dec10.decode(data))
  if(k==='base'){p=x;p.a={};p.series=[];p.history=[];p.science.book={};p.science.frames=[];continue}
  const t=p.science.twin
  if(k.startsWith('a.'))p.a[k.slice(2)]=x
  else if(k.startsWith('b.'))p.science.book[k.slice(2)]=x
  else ({f:p.science.frames,s:p.series,h:p.history,m:t?.main,t:t?.alternate,r:t?.hydrology?.result})[k].push(...x)
 }
 check(p.day===manifest.day&&p.version===10,'存档日期或版本不符')
 return p
}
async function zip10(bytes){
 return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer())
}
async function inflate10(blob,max){
 const reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
 let total=0,parts=[]
 for(;;){
  const {value,done}=await reader.read();if(done)break
  total+=value.length
  if(total>max){await reader.cancel();throw Error('存档展开超限')}
  parts.push(value)
 }
 return new Blob(parts).text()
}
async function decodeCold10(page){
 check(page&&page.byteLength<=32*1048576,'冷档单段超限')
 const raw=await inflate10(new Blob([page]),64*1048576)
 const {prev,rows}=unportable(raw)
 check((prev===null||typeof prev==='string'&&/^[0-9a-f]{64}$/.test(prev))&&Array.isArray(rows)&&rows.length<=24,'冷档结构不符')
 for(const r of rows)check(typeof r.type==='string'&&Array.isArray(r.items)&&Number.isSafeInteger(r.day),'冷档记录不符')
 return {prev,rows}
}
function vaultDB(){
 return new Promise((yes,no)=>{
  const req=indexedDB.open('grid-scientist-v10',2)
  let blocked=false
  req.onblocked=()=>{blocked=true;no(Error('请关闭使用旧存档格式的其他窗口后重试'))}
  req.onupgradeneeded=e=>{
   if(blocked){req.transaction.abort();return}
   const db=req.result
   if(!e.oldVersion)for(const store of ['blocks','heads','archive'])db.createObjectStore(store)
   const meta=db.createObjectStore('meta'),roots=db.createObjectStore('roots')
   roots.createIndex('time','time')
   // Once per v1 DB. A cursor avoids materialising the archive in RAM.
   let bytes=0
   const cur=req.transaction.objectStore('archive').openCursor()
   cur.onsuccess=()=>{
    const c=cur.result
    if(c){bytes+=c.value.byteLength;c.continue()}else meta.put(bytes,'bytes')
   }
   const heads=req.transaction.objectStore('heads').getAll()
   heads.onsuccess=()=>{for(const g of heads.result)if(g.tail)roots.put(root10(g),g.tail)}
  }
  req.onerror=()=>no(req.error);req.onsuccess=()=>{
   const db=req.result
   db.onversionchange=()=>db.close()
   if(blocked)db.close();else yes(db)
  }
 })
}
const root10=({time,day,seed,tail,coldBytes})=>({time,day,seed,tail,coldBytes})
async function roots10(){
 const db=await vaultDB()
 try{return await new Promise((ok,no)=>{
  const r=db.transaction('roots').objectStore('roots').index('time').openCursor(null,'prev'),list=[]
  r.onerror=()=>no(r.error)
  r.onsuccess=()=>{
   const c=r.result
   if(!c||list.length>=40){ok(list);return}
   list.push(c.value);c.continue()
  }
 })}finally{db.close()}
}
// Serialize accounting with the actual writes, including unrelated worlds and duplicate imports.
// Never count navigator.storage.estimate() as available RAM or an exclusive disk reservation.
function write10(db,blocks,limit,finish){
 return new Promise((ok,no)=>{
  const tx=db.transaction(['meta','archive','heads','blocks','roots'],'readwrite',{durability:'strict'})
  const meta=tx.objectStore('meta'),store=tx.objectStore('archive'),entries=blocks.entries()
  let total,reason
  tx.oncomplete=()=>ok(total)
  tx.onabort=()=>no(reason||tx.error||Error('存档事务中止'))
  const safe=fn=>()=>{try{fn()}catch(e){reason=e;tx.abort()}}
  function next(){
   const it=entries.next()
   if(it.done){
    meta.put(total,'bytes')
    if(finish)finish(tx,safe)
    return
   }
   const [hash,x]=it.value,r=store.get(hash)
   r.onsuccess=safe(()=>{
    total+=x.byteLength-(r.result?.byteLength||0)
    check(total<=limit,'全库冷档已达磁盘预算，保留上一代进度，请导出或调整预算后重试')
    store.put(x,hash);next()
   })
  }
  const start=meta.get('bytes')
  start.onsuccess=safe(()=>{
   total=start.result
   check(Number.isSafeInteger(total)&&total>=0,'磁盘用量索引损坏')
   next()
  })
 })
}
function db10(db,k,key){
 return new Promise((yes,no)=>{
  const s=db.transaction(k).objectStore(k),r=key==null?s.getAll():s.get(key)
  r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error)
 })
}
const policy10={days:30,seconds:180,memory:512,archiveMB:1024}
const defaults10=()=>({limits:{...policy10},tail:null,coldBytes:0,last:null,at:Date.now(),writer:null,writes:0})
async function baseline10(state){
 let db
 try{
  db=await vaultDB()
  state.writer=revision10(await db10(db,'heads'))
  state.diskBytes=await db10(db,'meta','bytes')
 }catch(e){state.storageWarning=e.message}finally{db?.close()}
}
const revision10=heads=>Math.max(0,...heads.map(g=>Number.isSafeInteger(g?.seq)?g.seq:0))
async function validHead10(row){
 if(!row||!Array.isArray(row.index)||!Number.isSafeInteger(row.seq)||!row.index.every(x=>Array.isArray(x)&&typeof x[0]==='string'&&typeof x[1]==='string'))return false
 const {digest,...body}=row
 return await sha10(enc10.encode(JSON.stringify(body)))===digest
}
async function commit10(w,o,sel,state,manual=false){
 const db=await vaultDB()
 try{
  const rows=await db10(db,'heads'),prior=[]
  for(const g of rows)if(await validHead10(g))prior.push(g)
  const known=new Set(prior.flatMap(g=>g.index.map(v=>v[1])))
  const seq=revision10(rows)+1
  check(state.writer===seq-1||state.writer==null&&seq===1,'其他窗口已写入或初始读取失败，请先导出当前进度并核对版本')
  const fresh=new Map(),cold=new Map()
  let tail=state.tail,coldBytes=state.coldBytes
  const list=o.cold||[]
  for(let j=0;j<list.length;j+=24){
   const raw=enc10.encode(portable({prev:tail,rows:list.slice(j,j+24)}))
   check(raw.length<=64*1048576,'冷档展开超限')
   const block=await zip10(raw)
   check(block.length<=32*1048576,'冷档单段超限')
   tail=await sha10(block);cold.set(tail,block);coldBytes+=block.length
  }
  check(coldBytes<=state.limits.archiveMB*1048576,'归档达到所设磁盘预算，停止推进。请扩容后重试')
  const {index,bytes}=await makePages(pack(w,o,sel),async(h,x)=>{
   if(fresh.has(h))return
   if(known.has(h)&&!manual){
    const block=await db10(db,'blocks',h)
    if(block&&await sha10(block)===h)return
   }
   fresh.set(h,x)
  })
  const age=k=>state.fallback?.some(([bad])=>bad===k)?-1:prior.find(v=>v.key===k)?.seq||0
  const key=manual?'manual':['g0','g1','g2'].sort((a,b)=>age(a)-age(b))[0]
  const g={key,seq,day:w.day,time:Date.now(),seed:w.seed,limits:state.limits,bytes,coldBytes,tail,index}
  g.digest=await sha10(enc10.encode(JSON.stringify(g)))
  const keep=new Set([...prior.filter(h=>h.key!==key),g].flatMap(a=>a.index.map(v=>v[1])))
  const changed=fresh.size
  // Keep the existing on-disk hashes and strict transaction. IndexedDB copies the value on put.
  // Queue one hot page at a time, release its staging buffer and publish the head last.
  const diskBytes=await write10(db,cold,state.limits.archiveMB*1048576,(t,safe)=>{
   const heads=t.objectStore('heads'),pages=t.objectStore('blocks')
   const probe=heads.getAll()
   probe.onsuccess=safe(()=>{
    check(revision10(probe.result)===seq-1,'其他窗口已写入，请先导出当前进度并核对版本')
    const entries=fresh.entries()
    function nextPage(){
     const it=entries.next()
     if(!it.done){
      const [h,x]=it.value
      const request=pages.put(x,h)
      fresh.delete(h)
      request.onsuccess=safe(nextPage)
      return
     }
     for(const h of known)if(!keep.has(h))pages.delete(h)
     if(tail){
      const roots=t.objectStore('roots')
      if(state.tail&&tail!==state.tail)roots.delete(state.tail)
      roots.put(root10(g),tail)
     }
     heads.put(g,key)
    }
    nextPage()
   })
  })
  o.cold=[]
  Object.assign(state,{last:w.day,writer:seq,at:g.time,tail,coldBytes,diskBytes,bytes,writes:state.writes+1,changed,blocks:index.length,reason:null,fallback:[],storageWarning:null})
  return g.day
 }finally{db.close()}
}
async function recover10(key,expectedSeq){
 const db=await vaultDB()
 try{
  const heads=(await db10(db,'heads')).sort((a,b)=>(b?.seq||0)-(a?.seq||0))
  const errors=[]
  for(const g of heads){
   if(!g){errors.push(['?','清单缺失']);continue}
   if(key&&g.key!==key)continue
   check(expectedSeq==null||expectedSeq===g.seq,'此存档位已轮换，请重新列出存档')
   try{
    check(await validHead10(g),'清单校验失败')
    const p=await restorePages(g,h=>db10(db,'blocks',h))
    if(g.tail){const x=await db10(db,'archive',g.tail);check(x&&await sha10(x)===g.tail,'末段归档失效')}
    return {p,state:{...defaults10(),diskBytes:await db10(db,'meta','bytes'),writer:revision10(heads),tail:g.tail,coldBytes:g.coldBytes,limits:g.limits,last:g.day,bytes:g.bytes,fallback:errors}}
   }catch(e){errors.push([g.key,e.message])}
  }
  throw Error('未找到完整存档 '+JSON.stringify(errors))
 }finally{db.close()}
}
async function page10(h,summary=false){
 const db=await vaultDB()
 try{
  if(!h)return (await db10(db,'heads')).map(({key,day,seq,time,seed,bytes})=>({key,day,seq,time,seed,bytes}))
  const page=await db10(db,'archive',h)
  check(page&&await sha10(page)===h,'归档页校验失败')
  const {prev,rows}=await decodeCold10(page)
  if(summary){
   // A human-only lens. Never send complete papers, sensor frames or simulator
   // records to the UI for a timeline query.
   const logs=[]
   for(const row of rows)if(['papers','procedures','models','paths'].includes(row.type)){
    for(const x of row.items){
     if(logs.length>=160)break
     const k=row.type
     const rec={k,d:x.end??x.day,id:x.id}
     if(k==='papers')Object.assign(rec,{topic:x.k,train:x.public?.skill,check:x.hold?.skill,status:x.status})
     if(k==='procedures')Object.assign(rec,{policy:x.policy,parent:x.parent,utility:x.utility})
     if(k==='models')Object.assign(rec,{origin:x.origin,dt:x.dt,rmse:x.scores?.m?.rmse,base:x.scores?.m?.base})
     if(k==='paths')Object.assign(rec,{policy:x.policy,loss:x.loss,cost:x.total})
     logs.push(rec)
    }
   }
   return {prev,logs,start:rows[0]?.day,end:rows.at(-1)?.day,counts:rows.map(r=>[r.type,r.items.length])}
  }
  return {prev,rows:rows.map(({type,day,items})=>[type,day,items.length,items.map(x=>x.text||x.status||x.k||x.target||x.policy||x.day||'').join(' · ').slice(0,220)]),page}
 }finally{db.close()}
}
// Bounded portable pages use the same grouping as IndexedDB, including a separate
// tail of not-yet-committed rows. Range-read and authenticate each independent page.
async function pagedBackup10(p,state){
 const chunks=[],pages=[]
 let total=0
 const emit=async(h,x)=>{
  total+=x.length
  check(total<=128*1048576&&x.length<=32*1048576,'进度分页投影超限')
  const data=await zip10(x)
  pages.push([h,x.length,data.length])
  chunks.push(data)
 }
 const {index}=await makePages(p,emit)
 for(const row of p.science.cold||[]){
  const x=enc10.encode(portable(row));await emit(await sha10(x),x)
 }
 const meta=enc10.encode(JSON.stringify({day:p.day,tail:state.tail,coldBytes:state.coldBytes,limits:state.limits,index,pages}))
 const len=new DataView(new ArrayBuffer(4));len.setUint32(0,meta.length,true)
 check(meta.length<=1048576&&pages.length<=4096,'分页清单过长')
 const artifact=new Blob(['GSP2',await sha10(meta),len.buffer,meta,...chunks],{type:'application/octet-stream'})
 check(artifact.size<=96*1048576,'可移植进度超限')
 return artifact
}
async function backup10(w,o,sel,state){
 return pagedBackup10(pack(w,o,sel),state)
}
async function readPortable10(file){
 const header=await file.slice(0,68).text()
 if(header.startsWith('GS10')){
  const bytes=new Uint8Array(await file.slice(68).arrayBuffer())
  check(header==='GS10'+await sha10(bytes),'备份格式或校验无效')
  const raw=await inflate10(file.slice(68),128*1048576)
  check(!/["](?:__proto__|constructor|prototype)["]\s*:/.test(raw),'非法键')
  return unportable(raw)
 }
 check(header.startsWith('GSP2')&&file.size>=72,'未知的进度文件')
 const n=new DataView(await file.slice(68,72).arrayBuffer()).getUint32(0,true)
 check(n<=1048576&&72+n<=file.size,'进度清单超限')
 const meta=new Uint8Array(await file.slice(72,72+n).arrayBuffer())
 check('GSP2'+await sha10(meta)===header,'清单校验失败')
 const {index,day,pages,tail,coldBytes,limits}=JSON.parse(dec10.decode(meta))
 check(Array.isArray(index)&&index[0]?.[0]==='base'&&Array.isArray(pages)&&pages.length<=4096&&pages.length>=index.length)
 let position=72+n,total=0,j=0
 for(const [k] of index){
  check(typeof k==='string'&&/^(base|[fshmtr]|[ab]\.[a-zA-Z0-9_]+)$/.test(k)&&!/(?:__proto__|prototype|constructor)/.test(k),'分页字段不支持')
 }
 async function read(h){
  const [hash,len,size]=pages[j++]
  check(hash===h&&inRange(len,1,32*1048576)&&inRange(size,1,36*1048576)&&position+size<=file.size,'分页长度或顺序不符')
  total+=len;check(total<=128*1048576,'展开长度超过限额')
  const raw=await inflate10(file.slice(position,position+size),len)
  position+=size
  check(!/["](?:__proto__|constructor|prototype)["]\s*:/.test(raw),'非法键')
  const bytes=enc10.encode(raw);check(bytes.length===len,'分页长度不符')
  return bytes
 }
 const p=await restorePages({index,day},read)
 p.science.cold=[]
 while(j<pages.length){
  const h=pages[j][0],data=await read(h)
  check(await sha10(data)===h,'待归档记录损坏')
  p.science.cold.push(unportable(dec10.decode(data)))
 }
 check(position===file.size,'分页文件尾部多余数据')
 return {p,tail,coldBytes,limits}
}
// GSA1 stores a length-prefixed hot file and a sequence of authenticated cold segments,
// newest first. No restored state is published until every referenced segment is verified.
async function open10(file){
 const bundle=await file.slice(0,4).text()==='GSA1',source=file
 let cursor=4
 async function take(max){
  check(cursor+4<=source.size,'缺少归档段长度')
  const len=new DataView(await source.slice(cursor,cursor+4).arrayBuffer()).getUint32(0,true)
  cursor+=4
  check(len>0&&len<=max&&cursor+len<=source.size,'归档段越界')
  const blob=source.slice(cursor,cursor+len);cursor+=len
  return blob
 }
 if(bundle)file=await take(96*1048576)
 check(file.size<=96*1048576)
 const {p,tail,limits,coldBytes}=await readPortable10(file)
 check(p.version===10&&inRange(p.config.size,0,3)&&inRange(p.day,0,1e9),'无效版本')
 check(inRange(limits.days,1,3650)&&inRange(limits.seconds,10,86400)&&inRange(limits.memory,192,1024)&&inRange(limits.archiveMB,32,8192),'无效保护配置')
 check(inRange(coldBytes,0,8192*1048576)&&(!tail||/^[a-f0-9]{64}$/.test(tail)),'无效归档头')
 const count=sizes[p.config.size][0]*sizes[p.config.size][1];extendState10(p,count)
 check(inRange(p.sel,0,count-1)&&p.science.frames.at(-1).day===p.day&&p.science.frames.length<=400,'进度或坐标不符')
 for(const k of fields)check(p.a[k] instanceof Float64Array&&p.a[k].length===count&&p.a[k].every(Number.isFinite),'自然状态损坏')
 let nodes=0
 function audit(x,depth){
  check(++nodes<=5000000&&depth<60,'备份结构过大')
  if(typeof x==='string')check(!/<[a-z!/?>]|["'\u0000]/i.test(x),'备份文本包含不安全字符')
  if(!x||typeof x!=='object'||ArrayBuffer.isView(x))return
  for(const k of Object.keys(x)){
   check(!['__proto__','prototype','constructor'].includes(k)&&!/[<"'&]/.test(k),'备份字段无效')
   audit(x[k],depth+1)
  }
 }
 audit(p,0)
 if(bundle){
  check(coldBytes<=limits.archiveMB*1048576,'冷档超出预算')
  const db=await vaultDB()
  let h=tail,n=0,used=0,extra=0
  const pages=[]
  try{
   while(h){
    check(++n<=100000,'归档链过长')
    const blob=await take(32*1048576),bytes=new Uint8Array(await blob.arrayBuffer())
    used+=bytes.length
    check(used<=coldBytes&&await sha10(bytes)===h,'冷档校验失败')
    const old=await db10(db,'archive',h)
    extra+=bytes.length-(old?.byteLength||0)
    pages.push({h,offset:cursor-bytes.length,length:bytes.length})
    h=(await decodeCold10(bytes)).prev
   }
   check(cursor===source.size&&used===coldBytes,'归档长度不符')
   check(!p.science.cursor10||pages.some(x=>x.h===p.science.cursor10),'检索位置不属于当前归档链')
   const cap=limits.archiveMB*1048576
   check((await db10(db,'meta','bytes'))+extra<=cap,'导入后全库冷档将超限')
   // Verify the complete bundle first. Replay oldest first, with at most one segment in memory.
   // Content-addressed interrupted writes can be reused on retry. Never publish a partial root.
   for(let i=pages.length-1;i>=0;i--){
    const {h,offset,length}=pages[i]
    const x=new Uint8Array(await source.slice(offset,offset+length).arrayBuffer())
    check(await sha10(x)===h,'导入期间文件内容已改变')
    await write10(db,new Map([[h,x]]),cap,i===0?tx=>tx.objectStore('roots').put({tail,day:p.day,seed:p.config.seed,coldBytes,time:Date.now()},tail):null)
   }
  }finally{db.close()}
 }
 // An imported cursor is metadata, never an independent IndexedDB capability.
 if(!bundle)p.science.cursor10=null
 let available=bundle
 if(tail&&!bundle)try{available=!!await page10(tail)}catch{}
 return {p,state:{...defaults10(),limits,tail:available?tail:null,coldBytes:available?coldBytes:0,detached:!available&&tail}}
}
