'use strict'
// Recycle only the private area arrays of an evicted rollback point. No current
// state, portable save, scientific observation or earlier surviving point uses them.
function recycledWorld10(w,retired){
 if(!retired||retired.N!==w.N||retired===w)return w.clone()
 const a=retired.a
 for(const k of fields)check(a[k]!==w.a[k]&&a[k].buffer!==w.a[k].buffer&&a[k].length===w.N,'回溯缓冲区别名或长度无效')
 const z=Object.assign(Object.create(World.prototype),w)
 z.a=a;z.patch=structuredClone(w.patch);z.history=w.history.slice();z.scratch=null
 z.animals=w.animals.map(v=>({...v}));z.events=w.events.slice();z.series=w.series.slice()
 for(const k of fields)a[k].set(w.a[k])
 return z
}
function initializeWorld(config,warm,methods,notify){
 const w=new World(config)
 for(let i=0;i<(config.spin||0);i++){w.step();if(i%4===0)notify('自然演化',i+1,config.spin)}
 w.resources=config.resources;const obs=new Observatory(w);obs.book.procedures=config.prior||[];obs.book.methods=methods
 if(Object.keys(methods).length)obs.book.notes.push({day:w.day,text:'沿用 '+Object.keys(methods).length+' 个课题的搜索阶数'})
 for(let j=0;j<warm;j++){obs.step();if(j%4===0)notify('测站采样',j+1,warm)}
 if(warm>=10){notify('拟合候选方程与推演',warm,warm);obs.plan()}
 return pack(w,obs,obs.ids[Math.floor(obs.ids.length/2)])
}

if(typeof document==='undefined'&&typeof self!=='undefined'){
 let w,obs,branch,checkpoints=[],pool=[],seq=0,queue=Promise.resolve(),poolURL
 let vault=defaults10(),setupDay=0,fault=null
 // Conservative application estimate, not the OS commit size. Count large object graphs
 // once on creation. Weak keys do not keep old observations and frozen predictions alive.
 const costs=new WeakMap()
 function cost(x){
  if(!x||typeof x!=='object')return typeof x==='string'?24+x.length*2:8
  if(ArrayBuffer.isView(x))return x.byteLength+64
  if(costs.has(x))return costs.get(x)
  let n=64
  costs.set(x,n)
  for(const k in x)if(Object.hasOwn(x,k))n+=cost(x[k])+(Array.isArray(x)?8:24)
  costs.set(x,n)
  return n
 }
 function memoryMB(){
  const copies=5+checkpoints.length+(branch?2:0)
  let bytes=copies*(w.N*fields.length*8+w.animals.length*384)+w.N*w.history.length*8
  const count=rows=>(rows||[]).reduce((n,x)=>n+cost(x),0)
  const publicFrames=count(obs.frames)
  bytes+=cost(obs.fit10)+cost(obs.book.memory)+(analyst?22*1048576:0)+(pool.length>=2?w.N*8*(local10CPU.length+geo10CPU.length):0)
  bytes+=publicFrames*(1+(pool.length>=2?2:0))+count(obs.cold)+cost(obs.pending)
  for(const key of ['paths','models','processes','papers','campaigns','netHistory','latent','trials','eco','procedures','thermal'])bytes+=count(obs.book[key])
  const twins=new Set()
  for(const t of [obs.twin,...checkpoints.map(c=>c.science.twin)])if(t&&!twins.has(t.main)){
   twins.add(t.main)
   bytes+=cost(t.main)+cost(t.alternate)+cost(t.seed)+cost(t.hydrology)
  }
  return Math.ceil(48+pool.length*19+Math.max(bytes,vault.bytes||0)/1048576)
 }
 let pressure=null
 let dirty=false
 // The independent monitor permits only one unanswered ping.
 async function persist(sel,manual=false){
  check(!brokenDay,'未完成的物理步不能写入存档')
  self.postMessage({stage:'增量校验存档',j:w.day,n:manual?'手动':'自动'})
  try{
   const day=await commit10(w,obs,sel,vault,manual)
   dirty=false;fault=null;setupDay=day
   if(memoryMB()>=.92*vault.limits.memory)fault='估计占用仍超出保护阈值，请导出进度或调整设置'
   return day
  }
  catch(e){fault='存档未提交 · '+e.message;throw Error(fault)}
 }
 async function protect(sel){
  const p=vault.limits,initial=memoryMB(),warn=initial>=.76*p.memory
  if(warn){
   while(checkpoints.length>1)checkpoints.shift()
   while(pool.length>2&&memoryMB()>=.76*p.memory){
    pool.pop().close();pool.pop().close();cpu=null
   }
   if(pool.length&&memoryMB()>=.76*p.memory)configurePool()
   pressure={day:w.day,initial,threads:pool.length,after:memoryMB()}
  }
  if(w.day-setupDay>=p.days||Date.now()-vault.at>=p.seconds*1000||(obs.cold?.length||0)>=160||warn&&w.day-setupDay>=5||memoryMB()>=.92*p.memory){
   try{await persist(sel)}catch(e){return}
  }
  if(memoryMB()>=.92*p.memory)fault='达到应用估计预算的 92%，暂停推进。可导出后调整上限'
 }
 function health(){return {...vault,pressure,dirty,estimated:memoryMB(),pending:obs.cold?.length||0,fault}}
 let sent={},historyDay=-1,previousTwin,job=0,lastResearch=0,rankTime=0
 function resetMirror(){sent={};historyDay=-1;previousTwin=null}
 let cpu=null,analyst=null,mathTask=null,cpuMode='js',computeMs=0,brokenDay=false
 function configurePool(ports=[]){
  for(const worker of pool)worker.close()
  analyst?.close();analyst=null
  pool=ports||[]
  if(pool.length>=3)analyst=pool.pop()
  cpu=null;mathTask=null
 }
 function cpuForDay(){
  if(!cpu){
   const helpers=w.N>=12288?pool.map(port=>(z,list)=>new Promise((ok,no)=>{
    const timer=setTimeout(()=>no(Error('柱任务超时，请从最近完整存档恢复')),12000)
    port.onmessage=({data})=>{clearTimeout(timer);ok(data)}
    port.postMessage(z,list)
   })):[]
   cpu=makeCPU10(w,helpers,cpuMode,false)
  }
  return cpu
 }
 function issueMath(){
  const f=obs.fit10
  if(!f||mathTask?.ticket===f||!analyst)return
  const tag=++seq,port=analyst
  const task=mathTask={ticket:f,done:false,start:performance.now()}
  task.promise=new Promise(ok=>{
   const timer=setTimeout(()=>ok({error:'拟合超时'}),45000)
   port.onmessage=({data:r})=>{
    if(r.tag!==tag)return
    clearTimeout(timer);task.done=true;ok(r)
   }
   port.postMessage({type:'solve',packet:f.packet,tag})
  })
 }
 async function settleMath(){
  const f=obs.fit10
  if(!f)return
  issueMath()
  const st=performance.now(),r=mathTask?await mathTask.promise:{fit:solveFit10(f.packet)}
  if(!r.fit){configurePool();throw Error(r.error||'后台拟合未返回，保留任务')}
  computeMs=r.ms??performance.now()-st
  check(obs.fit10===f,'拟合版本已替换')
  commitFit10(obs,r.fit);mathTask=null
 }
 function taskInfo(){
  const f=obs.fit10
  return f?{k:f.k,cutoff:f.cutoff,due:f.release,reserve:f.reserve,done:!!mathTask?.done}:null
 }
 const ordinaryPrepare=prepareTwin
 let ready=null
 prepareTwin=function(world,lab,options){
  if(ready&&world===w&&lab===obs&&ready.day===w.day&&ready.i===options.i)return ready.seed
  return ordinaryPrepare(world,lab,options)
 }
 async function prepareParallel(i){
  const frames=obs.frames,book={defs:obs.book.defs,campaigns:obs.book.campaigns.slice(-1),papers:obs.book.papers.map(({id,model,stale,status,k,deps,test})=>({id,model,stale,status,k,deps,test:test&&{failed:test.failed}}))}
  const work=(worker,type)=>new Promise((ok,no)=>{
   const tag=++seq,alarm=setTimeout(()=>no(Error('模型搜索超时')),45000)
   worker.onmessage=({data:r})=>{if(r.tag!==tag)return;clearTimeout(alarm);r.error?no(Error(r.error)):ok(r.result)}
   // Local fits need 23 frames, but cycle/guide/clock must see the same horizon as serial fits.
   const m=type==='validate'?obs.book.processes.at(-1):null
   worker.postMessage({type,tag,frames,book:type==='fit'?book:null,mechanism:m&&{accepted:m.accepted,version:m.version,day:m.day,law:m.law,net:m.net}})
  })
  const [packet,calibration]=await Promise.all([work(pool[0],'fit'),work(pool[1],'validate')])
  const W=24,H=18,ox=clamp(i%w.W-12,0,Math.floor(.72*w.W)-1-W),oy=clamp(Math.floor(i/w.W)-9,0,w.H-H)
  const ids=[],pixels=[]
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const j=(oy+y)*w.W+ox+x
   if(!w.geo.water[j]){ids.push(j);pixels.push(y*W+x)}
  }
  const neighbors=ids.map((j,n)=>w.near(j).map(u=>ids.includes(u)?ids.indexOf(u):n))
  const inputs=ids.map(j=>obs.readings(j)),hydro=hydroPacket(frames,obs.book.processes.at(-1),calibration)
  ready={i,day:w.day,seed:cloneData({...packet,hydro,inputs,ids,neighbors,W,H,ox,oy,pixels,calibration})}
 }
 async function parallelRank(){
  if(!pool.length)return
  const t=performance.now(),b=obs.book,fs=obs.frames
  const frames=fs.map((f,j)=>j<fs.length-18?{day:f.day,global:f.global}:f)
  const papers=b.papers.map(({id,k,deps,end,status,stale,test,previous})=>({id,k,deps,end,status,stale,test:test&&{failed:test.failed},previous:previous&&{skill:previous.skill}}))
  const extra={gaps:b.gaps,campaigns:[{memory:b.campaigns.at(-1)?.memory}]}
  try{
   const tag=++seq
   const parts=await Promise.all(pool.map((worker,j)=>new Promise((resolve,reject)=>{
    const alarm=setTimeout(()=>reject(Error('选题超时')),15000)
    worker.onerror=()=>{clearTimeout(alarm);reject(Error('选题线程不可用'))}
    worker.onmessage=e=>{clearTimeout(alarm);if(e.data.tag===tag&&e.data.ranks)resolve(e.data.ranks);else reject(Error('选题失败'))}
    worker.postMessage({op:'rank',tag,frames,papers,extra,keys:topics.filter((_,i)=>i%pool.length===j)})
   })))
   obs.queue=parts.flat().sort((a,b)=>b.score-a.score||topics.indexOf(a.k)-topics.indexOf(b.k))
   obs.cacheDay=w.day
  }catch(e){configurePool(null,0);obs.cacheDay=-1}
  rankTime=performance.now()-t
 }
 function checkpoint(force=false){
  if(!force&&checkpoints.length&&checkpoints.at(-1).steps.length<8)return
  const limit=[5,4,3,2][w.size],science=obs.snapshot()
  const retired=checkpoints.length>=limit?checkpoints.shift():null
  checkpoints.push({w:recycledWorld10(w,retired?.w),science,tail:vault.tail,coldBytes:vault.coldBytes,steps:[]})
 }
 async function undo(){
  const cp=checkpoints.pop();check(cp,'还没有回溯点')
  cp.steps.pop();vault.tail=cp.tail;vault.coldBytes=cp.coldBytes;setupDay=cp.w.day
  w=cp.w.clone();obs=new Observatory(w);obs.restore(cp.science)
  cpu=null;mathTask=null;brokenDay=false
  for(const {auto,tail} of cp.steps){
   if(auto&&obs.fit10&&w.day>=obs.fit10.release)commitFit10(obs,solveFit10(obs.fit10.packet))
   if(auto&&!obs.pending&&!obs.fit10&&obs.frames.length>=10){
    if(obs.budget-obs.book.spent>=13)await recallBrowser10(obs,tail)
    obs.plan(true)
   }
   obs.step()
  }
  if(cp.steps.length)checkpoints.push(cp)
  branch=null;resetMirror()
 }
 function mirror(full,task,view,result){
  const b=obs.book,book={},t=obs.twin,now=w.day
  const sources={thermal:b.thermal,papers:b.papers,paths:b.paths,eco:b.eco,processes:b.netHistory,campaigns:b.campaigns,latent:b.latent,defs:b.defs,notes:b.notes,trials:b.trials,chases:b.chases||[],decisions:b.decisions,invalid:b.invalid,procedures:b.procedures}
  for(const [key,rows] of Object.entries(sources)){
   const last=rows.at(-1),stamp=[rows.length,last?.id,last?.version,last?.day,last?.start,last?.history?.length].join('/')
   if(!full&&sent[key]===stamp)continue
   sent[key]=stamp
   if(key==='papers'){
    book.stale=rows.filter(p=>p.stale).map(v=>v.id)
    book.papers=rows.slice(full?0:-1).map(({models,withoutRefs,...p})=>({...p,models:[]}))
   }else if(key==='paths'){
    book.paths=rows.slice(full?0:-1).map(({records,hold,trace,...p})=>({...p,trace:trace?.map(({gap,threshold})=>({gap,threshold})),programs:records.map(x=>x.ops).concat((p.comparison||[]).map(q=>q.coarse.ops))}))
   }else if(key==='eco')book.eco=rows.slice(-24).map(({rows,...p})=>p)
   else if(key==='processes')book.processes=rows.slice(full?0:-1).map(({net,version,day,partial,law,concealed,audit,accepted})=>({net,version,day,partial,law,concealed,audit,accepted}))
   else book[key]=rows.slice(-({notes:40,trials:25,decisions:10}[key]||120))
  }
  const modelStamp=b.models.length+'/'+b.models.at(-1)?.day
  if(full||sent.modelStamp!==modelStamp){book.models=b.models.slice(-12);sent.modelStamp=modelStamp}
  Object.assign(book,{counter:b.counter,strategy:b.strategy,seq:b.seq,blind:b.blind,spent:b.spent,funding:{length:b.funding.length},charges:b.charges,usage:b.usage,methods:b.methods})
  const mem=b.memory
  book.memory=mem?{cards:mem.cards.length,retrieved:mem.retrieved,examined:mem.examined,uses:mem.uses,projects:mem.projects.slice(-8),latest:mem.latest.slice(-6)}:null
  book.cadence=b.cadence&&{cutoff:b.cadence.cutoff,count:b.cadence.samples.length,rank:b.cadence.rank,supported:b.cadence.supported}
  book.ratio=b.ratio;book.insight=b.insights?.at(-1)
  let nextTwin
  if(t&&(full||previousTwin!==t)){
   const {main,alternate,seed,first,history,actual,hydrology}=t
   nextTwin={main,alternate,seed,first,history,actual,hydrology:hydrology&&{drift:hydrology.drift,external:hydrology.external,result:hydrology.result.map(v=>({event:v.event}))}}
  }
  previousTwin=t
  const history=w.history.filter(h=>h.day>historyDay)
  historyDay=w.history.at(-1)?.day??-1
  const world={day:now,patch:w.patch,history,series:full?w.series:w.series.slice(-1),animals:w.animals,events:w.events,trace:w.trace,food:w.food,sky:w.sky,ledger:w.ledger}
  if(full)Object.assign(world,w.config(),{W:w.W,H:w.H,N:w.N,geo:{water:w.geo.water,site:w.geo.site,porous:w.geo.porous,seaDist:w.geo.seaDist,z:w.geo.z,basin:w.geo.basin,lat:w.geo.lat,channel:w.geo.channel},sites:w.sites,land:w.land})
  const {holdRows,publicRows,...pending}=obs.pending||{}
  const science={fieldList:Object.keys(obs.readings(obs.ids[0])),book,credit:obs.credit,budget:obs.budget,waiting:obs.waiting,frames:{length:obs.frames.length},ids:obs.ids,queue:obs.queue,cacheDay:obs.cacheDay,last:obs.last,pending:obs.pending?pending:null}
  if(full||book.latent)science.audits=obs.audits
  if(full||book.chases)science.tracerAudit=obs.tracerAudit
  if(!t||nextTwin)science.twin=nextTwin||null
  const update=t&&!nextTwin?{actual:t.actual,first:t.first,last:t.history.at(-1),n:t.history.length}:null
  // Single-precision display planes, elevation retained at full precision for bed differences.
  const names='m g f leaf temp s ash fire flood pool snow fungus herb sedge pine broad annual reed bed'.split(' ').filter(k=>fields.includes(k))
  const layer=view.layer
  for(const k of [layer,...(view.focus||[]).slice(0,5),...(layer==='sky'||layer==='wind'?['u','v','cloud']:[]),...(layer==='classes'?['air','light','humid','flow','pressure']:[])])
   if(fields.includes(k)&&!names.includes(k))names.push(k)
  const selected=full&&task!=='undo'?result:view.sel
  world.selected=selected;world.point=Object.fromEntries(fields.map(k=>[k,w.a[k][selected]]))
  world.layer=layer;world.focus10=(view.focus||[]).join(',')
  const bytes=(names.length+1)*4*w.N,buffer=new ArrayBuffer(bytes)
  names.splice(names.indexOf('bed'),1)
  const a=world.a={bed:new Float64Array(buffer,0,w.N)};a.bed.set(w.a.bed)
  names.forEach((k,j)=>{a[k]=new Float32Array(buffer,(2+j)*4*w.N,w.N);a[k].set(w.a[k])})
  const perf={day:now,task,health:health(),physical:w.timing,bytes,cpu:cpu?.stats()||{threads:1,backend:'js'},fit:taskInfo(),mathMs:computeMs,analyst:!!analyst,workers:pool.length+1+Number(!!analyst),research:lastResearch,rank:rankTime,checkpoints:checkpoints.length,job}
  return {data:{full,world,science,perf,update},transfer:[buffer]}
 }
 function install(pack9){cpu=null;brokenDay=false;mathTask=null;({w,obs}=unpack(pack9));checkpoints=[];branch=null;resetMirror();lastResearch=rankTime=0}
 async function command(m){
  const {op,id}=m
  if(op==='kernel'){self.postMessage({id,result:await computeTest10()});return}
  if(op==='autosave'||op==='status'||op==='archive'||op==='roots'||op==='backup'||op==='bundle'||op==='nest'||op==='settings'||op==='save'){
   let result
   if(op==='archive')result=await page10(m.h,m.summary===true)
   if(op==='roots')result=await roots10()
   if(op==='nest')result=nestedPatch(w,m.i,m.n,6,!!m.open)
   if(op==='backup')result=await backup10(w,obs,m.sel,vault)
   if(op==='bundle')result={tail:vault.tail,hot:await backup10(w,obs,m.sel,vault)}
   if(op==='save'||op==='autosave')result=await persist(m.sel,op==='save')
   if(op==='settings'){
    const {days,seconds,memory,archiveMB}=m.options
    check(inRange(days,1,3650)&&inRange(seconds,10,86400)&&inRange(memory,192,1024)&&inRange(archiveMB,32,8192),'保护参数超出范围')
    vault.limits={days,seconds,memory,archiveMB};dirty=true
    if(fault)await persist(m.sel)
   }
   self.postMessage({id,result,health:health()});return
  }
  if(op==='connect'){m.port.onmessage=e=>{
   const z=e.data
   try{
    if(z.type==='columns'){const r=columns10(z);m.port.postMessage(r,[r.packet]);return}
    if(z.type==='solve'){const t=performance.now(),fit=solveFit10(z.packet);m.port.postMessage({fit,tag:z.tag,ms:performance.now()-t});return}
    if(z.type)m.port.postMessage({tag:z.tag,result:z.type==='fit'?compileFields({frames:z.frames,book:z.book},1,true):hindcast(z.frames,1,z.mechanism)})
    else m.port.postMessage({tag:z.tag,ranks:detect(z.frames,z.papers,z.extra,z.keys)})
   }catch(e){m.port.postMessage({tag:z.tag,error:e.message})}
  };return}
  if(op==='rank'){self.postMessage({tag:m.tag,ranks:detect(m.frames,m.papers,m.extra,m.keys)});return}
  if(op==='batch'||op==='stress'){const result=(op==='batch'?benchmark:stressTrial)(...m.args);self.postMessage({id,result});return}
  if(op==='export'){
   const text=JSON.stringify({config:w.config(),day:w.day,credit:obs.credit,ids:obs.ids,observations:obs.frames,book:obs.book,pending:obs.pending,tracerAudit:obs.tracerAudit,inversionAudits:obs.audits,twin:obs.twin})
   const data=new TextEncoder().encode(text);self.postMessage({id,result:data},[data.buffer]);return
  }

  let full=false,result
  const notify=(stage,j,n)=>self.postMessage({stage,j,n})
  const t=performance.now()
  if(op==='init'){
   configurePool(m.ports);cpuMode=m.backend||'js'
   const p=initializeWorld(m.config,m.warm,m.methods,notify)
   install(p);vault=defaults10();setupDay=w.day;result=p.sel;full=true
   await baseline10(vault)
  }else if(op==='load'||op==='restore'){
   const source=op==='restore'?await open10(m.file):m.legacy?{p:await database('grid-scientist-v'+m.legacy),state:defaults10()}:await recover10(m.key,m.seq)
   check(source.p,'此浏览器和本地来源没有对应存档');install(source.p);vault=source.state;fault=null;setupDay=w.day;full=true;result=source.p.sel;dirty=false
   if(vault.writer===null)await baseline10(vault)
  }else if(op==='undo'){await undo();full=true;dirty=true}
  else if(op==='think'||op==='discard'){
   check(!fault&&!brokenDay,'处于保护暂停')
   if(op==='discard'){cancelFit10(obs,'用户撤销未提交的拟合');mathTask=null;result={cancelled:true}}
   else{
    if(obs.fit10){
     notify('结算冻结拟合',obs.fit10.cutoff,w.day);await settleMath()
     result={action:'commit'}
    }else if(!obs.pending&&obs.frames.length>=10&&obs.book.spent+13<=obs.budget){
     await recallBrowser10(obs,vault.tail)
     obs.plan(true);issueMath();result=obs.fit10?{action:'fit'}:think10(obs,w)
    }else result=think10(obs,w)
   }
   if(!result.wait){dirty=true;checkpoints=[];lastResearch=performance.now()-t;await protect(m.view.sel)}
  }else if(op==='step'){
   check(!fault&&!brokenDay,fault||'上一步未完成，请从有效存档恢复')
   check(!obs.cold||obs.cold.length<512,'归档积压，请先存档')
   const auto=m.auto,stage={}
   checkpoint()
   stage.checkpoint=performance.now()-t
   if(auto&&obs.fit10){
    issueMath()
    if(w.day>=obs.fit10.release){notify('等待确定性提交',obs.fit10.cutoff,w.day);await settleMath()}
   }
   stage.barrier=performance.now()-t-stage.checkpoint
   if(auto&&!obs.pending&&!obs.fit10&&obs.frames.length>=10){
    const r0=performance.now()
    if(obs.budget-obs.book.spent>=13){
     job++;notify('筛选课题',w.day,job)
     await recallBrowser10(obs,vault.tail);await parallelRank()
     if(pool.length>=2){
      const chosen=agenda(obs).find(q=>(!w.limited||!['group_test','food_test'].includes(q.name))&&q.cost+13<=obs.budget-obs.book.spent&&q.score>.82)
      if(chosen?.name==='forecast_patch'){
       notify('并行拟合与回报检验',w.day,job)
       try{await prepareParallel(chosen.args.i)}catch{ready=null;configurePool()}
      }
     }
     notify('冻结研究输入',w.day,job)
    }
    try{obs.plan(true);issueMath()}catch(e){obs.book.notes.push({day:w.day,text:'暂缓本轮 · '+e.message})}
    ready=null;lastResearch=performance.now()-r0
   }
   checkpoints.at(-1).steps.push({auto,tail:vault.tail})
   const begin=performance.now()
   stage.plan=begin-t-stage.barrier-stage.checkpoint
   brokenDay=true
   try{await obs.stepAsync(cpuForDay());brokenDay=false}
   catch(e){fault='计算未完整提交，请恢复检查点 · '+e.message;throw Error(fault)}
   dirty=true;result={ms:performance.now()-begin,stage}
   const beforeStore=performance.now()
   await protect(m.view.sel)
   stage.protect=performance.now()-beforeStore
  }else if(op==='credit'){
   if(m.bonus||['mode','period','amount','cap'].some(k=>m.settings[k]!==obs.credit[k])){checkpoint(true);setCredits(obs,m.settings,m.bonus)}obs.waiting=obs.budget-obs.book.spent<13
   if(m.ports)configurePool(m.ports)
   if(m.backend&&m.backend!==cpuMode){cpuMode=m.backend;cpu=null}
  }else if(op==='edit'){
   checkpoint(true);w.intervene(m.i,m.key,.9,m.radius);obs.resample();branch=null
  }else if(op==='tool'){
   check(!fault&&(!obs.cold||obs.cold.length<512),fault||'归档积压')
   checkpoint(true);result=obs.dispatch(m.name,m.args);lastResearch=performance.now()-t
  }else if(op==='fork'||op==='advance'){
   checkpoint(true)
   if(op==='fork'){
    check(!w.limited);obs.charge(2);branch=new Branches(w,m.i,m.k);branch.intervene(m.key,m.value,m.radius)
   }else{
    check(branch,'请重新建立分支')
    const n=Math.min(m.days,16-branch.history.length)
    obs.charge(n*2);branch.simulate(n)
    if(branch.saved&&obs.book.trials.includes(branch.saved))Object.assign(branch.saved,branch.receipt())
    else{obs.logTrial({...branch.receipt(),spectator:true});branch.saved=obs.book.trials.at(-1)}
   }
   const k=globalTarget(branch.k)?'m':branch.k
   result={...branch.receipt(),reading:branch.read(),maps:[branch.a,branch.b].map(u=>{
    const data={};for(const i of u.disk(branch.i,10))data[i]=sense(u,i)[k];return data
   })}
  }
  if(op==='tool'||op==='credit'||op==='advance'||op==='fork'||op==='edit'){
   dirty=true;prune(obs,w)
   await protect(m.view.sel)
  }
  const tView=performance.now()
  const {data,transfer}=mirror(full,op,m.view,result)
  if(op==='step'){result.stage.mirror=performance.now()-tView;result.stage.worker=performance.now()-t}
  self.postMessage({id,result,...data},transfer)
 }
 self.onmessage=e=>{if(e.data.op==='pulse'){const port=e.data.port;port.onmessage=()=>port.postMessage(1);return}
  queue=queue.then(()=>command(e.data)).catch(err=>self.postMessage({id:e.data.id,error:err.message,health:w&&obs?health():undefined}))}
}
function database(name,data){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(name,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('saves')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('saves',data?'readwrite':'readonly'),s=tx.objectStore('saves')
   const op=data?s.put(data,'world'):s.get('world')
   tx.oncomplete=()=>{db.close();resolve(op.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
