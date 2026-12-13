'use strict'
// Two pre-existing histories trained under distinct engine revisions. Independent test conditions.
// All arms and pulse windows are fixed before the hidden evaluator is called.
const fs=require('node:fs'),assert=require('node:assert/strict'),z=require('node:zlib')
const v=require('./build_v10'),v9=require('./build_v9'),old=require('./V10_FREEZE_247159/build_v10')
const {sha,engine,unpackBytes,readBlob}=require('./runstore_v10')
assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
const dir='methods3_v10_'+Date.now()
fs.mkdirSync(dir);console.log(dir)
const report={code:engine(),sha:sha(fs.readFileSync(__filename)),budget:76,histories:{},tests:[],domains:{},signed:false}
function save(){fs.writeFileSync(dir+'/summary.json',JSON.stringify(report,null,1),{flush:true})}
const sum=x=>x.reduce((a,b)=>a+b,0),mean=x=>sum(x)/x.length
const rng=s=>()=>((s=Math.imul(1664525,s)+1013904223>>>0)/4294967296)
function relative(obs,real){
 const x=new Map()
 for(const p of real)x.set(p.from+'>'+p.to,-p.value)
 for(const p of obs){const key=p.from+'>'+p.to;x.set(key,(x.get(key)||0)+p.value)}
 return sum([...x.values()].map(Math.abs))/sum(real.map(p=>p.value))
}
function water(seed,j){
 const w=new v.World({size:0,seed,preset:j%4,instrument:j%3})
 w.day=(j*43+35)%365
 w.testNoise=[1,3,7,18][j%4]
 const ids=v.stationIds(w),i=ids[(j*5)%ids.length]
 return {i,keys:['pool','deep','soil','q','ground','ice','cloud'],noise:w.testNoise,day:w.day,read:(ops,n)=>v.assayProgram(w,ops,n),
  answer(){const audit=[];v.sampleLabels(w,i,audit);return audit.at(-1).links}}
}
// Controlled four-pool reactive tracer column. Units are mg N, hours. Diurnal
// rates and paths differ from the water column, no imported physical coefficients.
function nutrient(seed,j){
 const r=rng(seed),keys=['A','B','C','D'],initial=keys.map(()=>1+r()*5),noise=[1,3,7,18][j%4]
 const edges=[[0,1],[1,2],[2,3],[3,0],[1,3],[2,0]].slice(0,4+(j%3)).map(([a,b])=>({a,b,k:(.009+.066*r())*(j%2?2:.3),phase:r()*6.28}))
 function simulate(start,end){
  const x=initial.slice(),real=edges.map(e=>({from:keys[e.a],to:keys[e.b],value:0}))
  let dye,before
  for(let t=0;t<end*6;t++){
   if(t===start*6){before=x.slice();dye=x.map((v,i)=>x.map((_,j)=>i===j?v:0))}
   const y=x.slice(),copy=dye?.map(row=>row.slice())
   edges.forEach(({a,b,k,phase},m)=>{
    const f=k*(1+.7*Math.sin(phase+t*Math.PI/72))/6,load=f*y[a]
    x[a]-=load;x[b]+=load;real[m].value+=load
    if(dye)dye.forEach((row,i)=>{const d=f*copy[i][a];row[a]-=d;row[b]+=d})
   })
  }
  assert(Math.abs(sum(initial)-sum(x))<1e-10)
  return {before,real,dye}
 }
 return {keys,i:0,noise,read(ops,nonce){
  const p=v.compileProgram(ops),{before,dye}=simulate(p.start,p.end),r=rng(seed+nonce*89981+67*p.start+433*p.end),sigma=noise*p.precision
  return {...p,ops,before,uncertainty:sigma/Math.sqrt(6),dye:dye.map(row=>row.map(x=>Math.max(0,x+sigma*(r()+r()-1))))}
 },answer:()=>simulate(0,24).real}
}

function prior(s){
 const root='run10_'+s+(s===9119?'':'_stage2')
 const meta=JSON.parse(readBlob(root,'D3650.json'))
 assert.equal(meta.code,engine('./V10_FREEZE_'+s))
 const state=unpackBytes(readBlob(root,'D3650.bin'),meta.hash).state
 return extract(s,state,meta.hash,meta.code)
}
function extract(s,state,digest,signature){
 const b=state.science.book,m=b.processes.findLast(x=>x.accepted&&x.law.passed)
 const p={methods:b.procedures.map(({id,context,teaching,operator,utility,windows,design})=>({id,context,teaching,operator,utility,windows,design})),law:m&&{passed:true,weights:m.law.weights},stats:b.strategy}
 report.histories[s]={hash:digest,engine:signature,day:state.day,priorCost:b.spent,active:p.methods.length,law:p.law,contexts:p.methods.map(t=>t.context),frozen:sha(Buffer.from(JSON.stringify(p)))}
 return p
}
const priors=[247159,9119].map(s=>[s,prior(s)])
const arms=['A','B','C','D','E','F','G','random','stage2','previousE','cheap48']
function run(arm,p,meter,seed,tape){
 const inherited='CDEF'.includes(arm)||arm==='previousE'
 const stats=structuredClone('EF'.includes(arm)||arm==='previousE'?p.stats:{})
 const methods=structuredClone(inherited?p.methods:[])
 const law='BDEF'.includes(arm)?p.law:null
 if(arm==='F'){
  const shuffle={low:'medium',medium:'high',high:'low'}
  for(const t of methods)t.context=shuffle[t.context]??t.context
  const copy=structuredClone(stats)
  for(const k of Object.keys(shuffle))stats[shuffle[k]]=copy[k]||{}
 }
 const keys=meter.keys,i=meter.i,noise=meter.noise
 const read=(ops,nonce)=>{
  const id=JSON.stringify([ops,nonce]),r=meter.read(ops,nonce)
  if(!tape[id])tape[id]=r
  assert.deepEqual(tape[id],r)
  return structuredClone(r)
 }
 let res
 if(arm==='cheap48')res=v9.synthesize(i,read,{policy:'cheap',budget:48,seed})
 else if(arm==='previousE')res=old.runAdaptive(i,read,stats,methods,noise,seed)
 else if(['G','random','stage2'].includes(arm))res=old.planSequential10(i,read,keys,[],seed,{fixed:arm==='G',random:arm==='random'})
 else res=v.sentinelStudy10(i,read,keys,methods,stats,noise,seed,law,['confirm','ages'].includes(process.argv[2]))
 const {total,cost,links,policy,context,loss,utility,windows,design,pick,tree}=res
 assert((total??cost)<=76&&cost<=60)
 if(arm==='G')assert.equal(total,76)
 return {total:total??cost,links,policy,context,loss,utility,windows,design,pick,tree}
}
// Locked, independent age panel. Transfer the public law summary and methods only.
async function ages(){
 const runs=[[730,"station10_shanhai31.sqlite-D730-1797161702458.gs10all","5080e6c3dfea9edccbb6e09bed6cdd07f0b4ad7c96058a2d74e08c6043ebc307"],[1825,"station10_shanhai31.sqlite-D1825-1797161881332.gs10all","50143f06f5d55f28f306dd5435ff2ca024be6689f38900c2a904c9b52acaeced"],[3650,"station10_shanhai31.sqlite-D3650-1797162183499.gs10all","205ce31e95b1c1611e4a0c923e3312a71b5b94d4fb41025358ff72fe410963c6"]]
 for(const [d,file,digest] of runs){
  const hash=require('node:crypto').createHash('sha256')
  for await (const chunk of fs.createReadStream(file))hash.update(chunk)
  assert.equal(hash.digest('hex'),digest)
  const fd=fs.openSync(file,'r')
  let hot
  try{
   const head=Buffer.alloc(8);assert.equal(fs.readSync(fd,head),8)
   assert.equal(head.toString('ascii',0,4),'GSA1')
   const n=head.readUInt32LE(4);assert(n<=96*1048576)
   hot=Buffer.alloc(n)
   for(let offset=0;offset<n;){const m=fs.readSync(fd,hot,offset,n-offset,null);assert(m>0);offset+=m}
  }finally{fs.closeSync(fd)}
  const {p}=await v.readPortable10(new Blob([hot]))
  assert.equal(p.day,d);assert.equal(p.config.seed,31042)
  const name='31042_D'+d
  priors.push([name,extract(name,p,digest,'1d8420821d186a1a21571f5ebdf7f136eae9c275240f4d32bdf9b8c9a2b999c3')])
 }
}
async function main(){
 if(process.argv[2]==='ages')await ages()
 report.panel=process.argv[2]||'dev'
for(const [domain,factory] of [['water',water],['nitrogen',nutrient],['offset',nutrient]]){
 for(let j=0;j<24;j++){
  const seed=(process.argv[2]==='ages'?1478032191:process.argv[2]==='confirm'?943177891:34177891)+j*8353+['water','nitrogen','offset'].indexOf(domain)*777719
  const meter=factory(seed,j+31),tape={},results={}
  if(domain==='offset'){
   const read=meter.read
   meter.read=(ops,n)=>{
    const r=read(ops,n)
    r.dye.forEach((row,l)=>row.forEach((x,k)=>{row[k]=Math.min(6,Math.max(0,x+(l===k?0:.001*(1+r.start/24))))}))
    return r
   }
  }
  for(const [s,history] of priors){
   const out=results[s]={}
   for(const a of arms)if(domain==='water'||!['previousE','cheap48'].includes(a))out[a]=run(a,history,meter,seed,tape)
  }
  const raw=z.gzipSync(JSON.stringify({domain,seed,results,tape})),name=domain+'_'+seed+'.before.gz'
  fs.writeFileSync(dir+'/'+name,raw,{flag:'wx'})
  const truth=meter.answer()
  const tests={domain,seed,noise:meter.noise,file:name,hash:sha(raw),truth,scores:{}}
  for(const [s,out] of Object.entries(results)){
   tests.scores[s]={}
   for(const [k,p] of Object.entries(out)){
    const error=relative(p.links,truth);assert(Number.isFinite(error))
    tests.scores[s][k]={error,cost:p.total,loss:p.loss,policy:p.policy,windows:p.windows.length}
   }
  }
  report.tests.push(tests);if(j%6===0)save()
 }
 const table=report.domains[domain]={}
 for(const [s] of priors){
  const rows=report.tests.filter(t=>t.domain===domain).map(t=>t.scores[s])
  const groups=table[s]={}
  for(const k of Object.keys(rows[0])){
   const errors=rows.map(t=>t[k].error),avg=mean(errors)
   const diff=rows.map(t=>t[k].error-t.G.error)
   const paired=x=>[x.filter(z=>z< -1e-10).length,x.filter(z=>Math.abs(z)<=1e-10).length,x.filter(z=>z>1e-10).length]
   groups[k]={avg,sd:Math.sqrt(mean(errors.map(x=>(x-avg)**2))),cost:mean(rows.map(t=>t[k].cost)),vsG:paired(diff),vsA:paired(rows.map(t=>t[k].error-t.A.error))}
  }
  console.log(domain,s,Object.values(groups).map(t=>(100*t.avg).toFixed(2)).join(' '))
 }
 save()
}
report.signed=true;save()
}
main().catch(e=>{report.error=e.message;save();console.error(e.stack);process.exitCode=1})
