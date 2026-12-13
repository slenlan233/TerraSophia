'use strict'
// This process owns truth. The transferred policy receives a measurement closure and
// a whitelisted summary of the former scientist. Test losses never enter that summary.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),z=require('node:zlib')
const {sha,readBlob,unpackBytes}=require('./runstore_v10')
const v=require('./V10_FREEZE_247159/build_v10'),v9=require('./build_v9'),v8=require('./build_v8')
const root='run10_247159_stage2',ages=[0,30,90,365,1095,1825,3650]
const names=['A','B','C','D','E'],mean=a=>a.reduce((s,x)=>s+x,0)/a.length
const average=x=>mean(x.map(v=>v.error))
const folder=process.argv[2]||'cycle_v10_'+Date.now()
assert.match(folder,/^cycle_v10_\d+$/)
fs.mkdirSync(folder,{recursive:true})
const at=f=>path.join(folder,f)
const stamp={protocol:sha(fs.readFileSync('CYCLE_PROTOCOL.md')),script:sha(fs.readFileSync(__filename)),node:process.version,source:247159,ages,versions:{}}
function atomic(f,data){const name=at(f);fs.writeFileSync(name+'.writing',data,{flush:true});fs.renameSync(name+'.writing',name)}
function extract(day){
 const meta=JSON.parse(readBlob(root,'D'+day+'.json'))
 const p=unpackBytes(readBlob(root,'D'+day+'.bin'),meta.hash)
 assert.equal(p.state.day,day);assert.equal(p.data.code,meta.code)
 assert.equal(meta.code,require("./runstore_v10").engine('./V10_FREEZE_247159'))
 const b=p.state.science.book,k=b.processes.findLast(x=>x.accepted&&x.law.passed)
 const methods=b.procedures.map(({id,design,windows,context,utility,operator,teaching})=>({id,design,windows,context,utility,operator,teaching}))
 const biota=Object.fromEntries(Object.keys(v.guilds).map(kind=>{
  const animals=p.state.animals.filter(a=>a.kind===kind)
  const moment=k=>animals.length?stats(animals.map(a=>a[k])):null
  return [kind,{groups:animals.length,motion:moment('trait'),cold:moment('cold'),maxGeneration:Math.max(0,...animals.map(a=>a.generation||0))}]
 }))
 const vegetation=Object.fromEntries(['g','f','sedge','legume','herb',...v.flora.map(f=>f.key),'pollinator','algae','grazer','fish','pike'].map(name=>{
  const arr=p.state.a[name]
  return [name,{occupied:arr.filter(x=>x>1e-6).length,meanCarbon:mean(arr)*(name==='g'?360:name==='f'?6400:1)}]
 }))
 // Human-facing descriptions only. Neither demographics nor raw knowledge reach the subjects.
 stamp.versions[day]={hash:meta.hash,sourceEngine:meta.code,net:k?.version||null,methods:methods.length,stats:b.strategy,biota,vegetation,spent:b.spent,
  pending:p.state.science.pending?.id,cold:b.counter,live:b.papers.length,paths:b.paths.length,forecasts:b.models.length}
 return {knowledge:k?{law:k.law,net:k.net}:null,methods,stats:b.strategy}
}
function linkError(real,links){
 const d={}
 for(const {from,to,value} of real)d[from+'>'+to]=-value
 for(const {from,to,value} of links){const k=from+'>'+to;d[k]=(d[k]||0)+value}
 return Object.values(d).reduce((s,x)=>s+Math.abs(x),0)/real.reduce((s,e)=>s+e.value,0)
}
const keys=['pool','deep','soil','q','ground','ice','cloud'],scale=[1,10,1,1,1000,10,1]
const mm=x=>keys.map((k,i)=>x[k]*scale[i])
function forecast(model,initial,commands){
 if(model===null)return commands.map(()=>({x:mm(initial),drift:null,overdraft:false}))
 assert.deepEqual(model.net.keys,keys)
 // Frozen solver pre-evaluates the unused scalar comparison branch before choosing network.
 return v.chamberRoll({...model,independent:[]},initial,commands,'network')
}
function measure(frozen,answers){
 let squared=0,n=0,drift=0,overdraft=0
 for(let j=0;j<answers.length;j++){
  const out=frozen[j],actual=mm(answers[j].after)
  if(out.overdraft)overdraft++
  if(out.drift!==null)drift+=out.drift*out.drift
  for(let k=0;k<keys.length;k++){squared+=(actual[k]-out.x[k])**2;n++}
 }
 return {error:Math.sqrt(squared/n),drift:frozen[0].drift===null?null:Math.sqrt(drift/answers.length),overdraft}
}
function inputs(rows){
 return Object.values(Object.groupBy(rows,r=>r.run)).map(g=>({initial:g[0].before,commands:g.map(r=>({inlet:r.inlet,outlet:r.command}))}))
}
const roll=(model,questions)=>questions.flatMap(({initial,commands})=>forecast(model,initial,commands))
function chooseColumn(fit,tune,knowledge){
 const law=v.inferBalance(fit),candidates={persistence:null}
 if(law.passed)candidates.local={law,net:v.fitNetwork(law,fit)}
 if(knowledge){
  candidates.carried=knowledge
  candidates.refit={law:knowledge.law,net:v.fitNetwork(knowledge.law,fit)}
 }
 const questions=inputs(tune),val=Object.entries(candidates).map(([key,m])=>({key,...measure(roll(m,questions),tune)})).sort((a,b)=>a.error-b.error)
 const choice=val[0].key
 return {choice,val,model:candidates[choice]}
}
function runSubject(prior,carry,points,read,noise,seed){
 const stats=structuredClone(carry==='E'?prior.stats:{}),methods=structuredClone('CDE'.includes(carry)?prior.methods:[])
 return points.map((i,n)=>{
  const packet=v.runAdaptive(i,read,stats,methods,noise,seed+137*n)
  const {design,windows,links,inherited,pick,tree,policy,context,utility,loss,total,cost}=packet
  assert(total<=76&&cost<=60);assert(Number.isFinite(loss))
  const id=(methods.at(-1)?.id||0)+1
  methods.push({id,design:design?.windows,windows,context,utility,teaching:packet.teaching,operator:packet.hold.length===8?v.learnOperator(packet.hold):null})
  if(methods.length>32)methods.shift()
  return {windows,links,inherited,pick,tree,policy,context,utility,loss,total,cost,teaching:packet.teaching,trained:design?.trained}
 })
}
function evaluate(j,prior){
 const seed=15321883+5569*j,preset=j%4,instrument=j%3
 const w=new v.World({size:0,seed,preset,instrument})
 if(j>=16){w.testNoise=12+6*(j%4);w.assayStart=[{pool:2,ice:1,q:9},{pool:23,ground:50,soil:18},{pool:1,soil:44,cloud:.75},{ice:16,q:28,soil:47}][j%4]}
 w.day=(73*j+19)%365
 const ids=v.stationIds(w)
 const points=Array.from({length:4},(_,l)=>ids[(7*j+11*l)%ids.length])
 const measurements=new Map()
 const read=(ops,n)=>{
  const key=JSON.stringify([ops,n])
  if(!measurements.has(key))measurements.set(key,v.assayProgram(w,ops,n))
  return structuredClone(measurements.get(key))
 }
 const controls={}
 for(const arm of ['fixed','random24','adaptive']){
  controls[arm]=points.map((i,n)=>{
   const d=v.planSequential10(i,read,keys,[],seed+137*n,{fixed:arm==='fixed',random:arm==='random24'})
   return {cost:d.cost,total:d.total,links:d.links,windows:d.windows}
  })
 }
 for(const policy of ['cheap','high','random','horizon']){
  controls[policy]=points.map((i,n)=>{
   const {cost,links,windows}=v9.synthesize(i,read,{policy,budget:40,seed:seed+137*n})
   assert(cost<=40)
   return {cost,total:cost,links,windows}
  })
 }
 controls.cheap24=points.map((i,n)=>{
  const {cost,links,windows}=v9.synthesize(i,read,{policy:'cheap',budget:48,seed:seed+137*n})
  return {cost,total:cost,links,windows}
 })
 const rows=v.experimentBatch(w,12,6,seed+701),fit=rows.filter(r=>r.run<8),tune=rows.filter(r=>r.run>=8)
 const locked={}
 for(const day of ages){
  const info=prior[day],subjects={}
  for(const group of names){
   const knowledge='BDE'.includes(group)?info.knowledge:null
   const trace=runSubject(info,group,points,read,instrument+1,seed)
   const column=chooseColumn(fit,tune,knowledge)
   subjects[group]={trace,column}
  }
  locked[day]=subjects
 }
 // All models and all actions are fixed. Only the evaluator has the hidden transfer record.
 const test=v.experimentBatch(w,10,12,seed+1739,0,true)
 const questions=inputs(test)
 for(const day of ages)for(const group of names){
  const c=locked[day][group].column
  c.prediction=roll(c.model,questions)
 }
 const lockedHash=sha(Buffer.from(JSON.stringify(locked)))
 const truth=[]
 controls.V8=points.map(i=>{
  const audit=[],raw=v.sampleLabels(w,i,audit)
  const links=v8.inferPassage(raw).at(-1).links
  truth.push(audit.at(-1).links);return {links,total:null}
 })
 function scorePath(a){a.forEach((r,n)=>{r.error=linkError(truth[n],r.links);assert(Number.isFinite(r.error))})}
 for(const a of Object.values(controls))scorePath(a)
 const summary={seed,mask:j>=16?'shift':'nominal',controls:{},ages:{}}
 for(const [k,a] of Object.entries(controls))summary.controls[k]={error:average(a),cost:k==='V8'?null:mean(a.map(q=>q.total))}
 for(const day of ages){
  const s=summary.ages[day]={}
  for(const group of names){
   const {trace,column}=locked[day][group]
   scorePath(trace)
   const forecast=measure(column.prediction,test);assert(Number.isFinite(forecast.error))
   s[group]={path:average(trace),cost:mean(trace.map(r=>r.total)),policies:trace.map(r=>r.policy),inherited:trace.filter(r=>r.inherited).length,column:forecast.error,drift:forecast.drift,overdraft:forecast.overdraft,choice:column.choice}
   if(!day)assert.deepEqual(s[group],s.A)
   assert.deepEqual(s.A,summary.ages[0].A)
  }
 }
 return {summary,lockedHash,settings:{seed,preset,instrument,phase:w.day,start:w.assayStart,noise:w.testNoise||instrument+1,points},controls,locked,truth,measurements:Array.from(measurements),rows,test}
}
function pairs(x){
 let state=484785
 const draw=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
 const bs=Array.from({length:2000},()=>mean(x.map(()=>x[Math.floor(draw()*x.length)]))).sort((a,b)=>a-b)
 return {delta:mean(x),interval:[bs[49],bs[1949]],wins:x.filter(v=>v< -1e-12).length,ties:x.filter(v=>Math.abs(v)<=1e-12).length,losses:x.filter(v=>v>1e-12).length}
}
function stats(x){const avg=mean(x);return {avg,sd:Math.sqrt(mean(x.map(v=>(v-avg)**2)))}}
function summarize(rows){
 const out={n:rows.length,groups:{},controls:{},contrasts:{}}
 for(const d of ages){
  const g=out.groups[d]={}
  for(const k of names){
   const values=rows.map(r=>r.ages[d][k])
   g[k]={path:stats(values.map(s=>s.path)),cost:stats(values.map(s=>s.cost)),column:stats(values.map(s=>s.column)),inherited:values.reduce((a,s)=>a+s.inherited,0),choices:Object.fromEntries(Object.entries(Object.groupBy(values,s=>s.choice)).map(([k,a])=>[k,a.length]))}
  }
 }
 for(const policy of Object.keys(rows[0].controls)){
  out.controls[policy]={path:stats(rows.map(r=>r.controls[policy].error)),cost:policy==='V8'?null:stats(rows.map(r=>r.controls[policy].cost))}
 }
 for(const [l,r,k] of [['E','A','path'],['E','D','path'],['C','A','path'],['B','A','column']]){
  out.contrasts[l+'-'+r+'-'+k]=pairs(rows.map(q=>q.ages[3650][l][k]-q.ages[3650][r][k]))
 }
 for(const k of ['fixed','cheap24','adaptive']){
  out.contrasts['E-'+k+'-path']=pairs(rows.map(q=>q.ages[3650].E.path-q.controls[k].error))
 }
 return out
}
function verifyHistory(){
  const x=require('./runstore_v10').recoverRun(root,247159,v)
  assert.equal(x.w.day,3650);assert(!x.bad.length)
  assert(!x.data.errors.length)
  stamp.archive={bytes:x.bytes,segments:x.segments,hash:x.tail}
 }
function main(){
 verifyHistory();global.gc?.()
 console.log(folder)
 const prior={}
 for(const day of ages){prior[day]=extract(day);global.gc?.()}
 if(fs.existsSync(at('protocol.json')))assert.deepEqual(JSON.parse(fs.readFileSync(at('protocol.json'))),JSON.parse(JSON.stringify(stamp)))
 else atomic('protocol.json',JSON.stringify(stamp,null,2))
 const rows=[]
 for(let j=0;j<32;j++){
  const name='world-'+j+'.json.gz'
  if(fs.existsSync(at(name))){
   const existing=JSON.parse(z.gunzipSync(fs.readFileSync(at(name))))
   assert.equal(existing.summary.seed,15321883+5569*j);rows.push(existing.summary);continue
  }
  const data=evaluate(j,prior)
  atomic(name,z.gzipSync(JSON.stringify(data),{level:2}));rows.push(data.summary)
  if((j+1)%4===0){console.log('held out',j+1);global.gc?.()}
 }
 const results={rows,all:summarize(rows),nominal:summarize(rows.slice(0,16)),shift:summarize(rows.slice(16))}
 atomic('results.json',JSON.stringify(results,null,2))
 console.log(JSON.stringify(results.all.contrasts))
}
try{main()}catch(e){atomic('failed-'+Date.now()+'.txt',e.stack);throw e}
