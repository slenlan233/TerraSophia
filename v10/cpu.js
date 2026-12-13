'use strict'
// Production air kernel. Six resident increments followed by six state planes.
// One call per transport pass. No relaxed SIMD, fused multiply-add, or reassociation.
function airKernel10(N,vector){
 check(N>=2&&!(N%2)&&N<=49152)
 const leb=n=>n<128?[n]:[(n&127)|128,...leb(n>>>7)]
 const sec=(k,b)=>[k,...leb(b.length),...b],get=[32,0],step=vector?16:8
 // signed LEB for the positive loop bound
 const signed=n=>n<64?[n]:[(n&127)|128,...signed(n>>>7)]
 const load=k=>[...get,...(vector?[253,0]:[43]),3,...leb(k*N*8)]
 const op=k=>vector?[253,...leb(240+k)]:[160+k]
 const store=(k,v)=>[...get,...v,...(vector?[253,11]:[57]),3,...leb(k*N*8)]
 const mass=[...load(6),...load(0),...op(0)]
 const body=[1,1,127,3,64]
 for(const k of [10,11,9])body.push(...store(k,[...load(k),...load(6),...op(2),...load(k-6),...op(0),...mass,...op(3)]))
 body.push(...store(6,mass))
 for(const k of [7,8])body.push(...store(k,[...load(k),...load(k-6),...op(0)]))
 body.push(...get,65,step,106,34,0,65,...signed(N*8),73,13,0,11,11)
 const bytes=Uint8Array.from([0,97,115,109,1,0,0,0,...sec(1,[1,96,0,0]),...sec(2,[1,1,101,1,109,2,0,1]),...sec(3,[1,0]),...sec(7,[1,1,102,0,0]),...sec(10,[1,...leb(body.length),...body])])
 const pages=Math.ceil(N*96/65536),m=new WebAssembly.Memory({initial:pages,maximum:pages})
 const f=new WebAssembly.Instance(new WebAssembly.Module(bytes),{e:{m}}).exports.f
 const arrays=Array.from({length:12},(_,i)=>new Float64Array(m.buffer,i*N*8,N))
 const keys=['mass','q','cloud','air','u','v']
 const data=Object.fromEntries(keys.map((k,i)=>[k,arrays[i+6]]))
 return {buf:arrays.slice(0,6),f,begin(a){for(const k of keys)data[k].set(a[k]);return data},end(a){for(const k of keys)a[k].set(data[k])}}
}
const engines10=new WeakMap()
// The only horizontal stencil in vertical() addresses i +/- 1 inside this same row.
// Rows never cross a stripe. Use the same 8-row accounting blocks at every concurrency.
const write10CPU='dayLength waterN oxygen pool saltMass mass q light soil deep evap u v air cloud flow ice temp subT soilSalt ground upperMass upperT upperQ upperU upperV cirrus rockWater rockT basinHeat basinN basinSalt basinO dust meanT m snow s wetland aquifer vapor humid flood n organic'.split(' ')
const read10CPU='bed f leaf pine shrub broad riparian g legume basinDepth mineralN soilC rootCanopy'.split(' ')
const geo10CPU='lat water cap thermal heat porous z site'.split(' ')
const local10CPU=write10CPU.concat(read10CPU)
const zeroColumn10=()=>({seaN:0,leached:0,ocean:0,salt:0,seaHeat:0,exchange:0,sun:0,longwave:0,geo:0,bath:0,sensible:0,conduction:0,evap:0,open:0,shallow:0,uptake:0,cond:0,rain:0,snow:0,melt:0,freeze:0,infil:0,perc:0,rise:0,recharge:0,capillary:0,seep:0,source:0,removed:0,layerHeat:0,convected:0,upperCond:0,falling:0,leak:0,heatRock:0,basinMix:0,basinHeatFlux:0})
function stripe10(w,dt,d,start=0,end=w.N){
 const out=[]
 for(let i=start;i<end;i+=8*w.W){
  const row=zeroColumn10()
  vertical(w,row,dt,d,i,Math.min(end,i+8*w.W))
  out.push(row)
 }
 return out
}
function merge10(B,rows){
 for(const r of rows)for(const k in r)B[k]+=r[k]
}
function columns10(z){
 const t=performance.now(),w=z.cfg
 if(z.link){w.geo=z.link.geo;w.a=z.link.a}
 if(!w.a){
  w.a={};w.geo={}
  let offset=0
  for(const list of [local10CPU,geo10CPU])for(const k of list){
   ;(list===geo10CPU?w.geo:w.a)[k]=new Float64Array(z.packet,offset,w.N)
   offset+=w.N*8
  }
 }
 const rows=stripe10(w,z.dt,z.d)
 return {tag:z.tag,rows,ms:performance.now()-t,packet:z.packet}
}
function makeCPU10(w,workers=[],mode='js',shared=false){
 const N=w.N,W=w.W,count=Math.min(workers.length,Math.floor(w.H/8),8)
 let wasm=null,nativeError=''
 if(mode==='wasm'||mode==='simd'){
  try{wasm=airKernel10(N,mode==='simd')}catch(e){nativeError=e.message;mode='js'}
 }else mode='js'
 const jobs=[]
 const segments=Math.ceil(w.H/8)
 const canShare=shared&&typeof SharedArrayBuffer!=='undefined'&&count>1
 if(canShare){
  for(const k of local10CPU)if(!(w.a[k].buffer instanceof SharedArrayBuffer)){
   const a=new Float64Array(new SharedArrayBuffer(8*N));a.set(w.a[k]);w.a[k]=a
  }
 }
 let serial=0,day=-1,stat={},failed=false
 if(count>1)for(let j=0;j<count;j++){
  const begin=Math.floor(segments*j/count)*8*W,end=Math.min(N,Math.floor(segments*(j+1)/count)*8*W),n=end-begin
  const cfg={N:n,W,diverse:w.diverse,origin:begin/W,dx:w.dx,preset:w.preset,seed:w.seed,law:w.law,mode:w.mode,sealed:false,flatHeat:w.flatHeat,feedback:w.feedback,stratify:w.stratify}
  const link=canShare?{a:Object.fromEntries(local10CPU.map(k=>[k,w.a[k].subarray(begin,end)])),geo:Object.fromEntries(geo10CPU.map(k=>[k,w.geo[k].slice(begin,end)]))}:null
  const size=n*8*(local10CPU.length+geo10CPU.length)
  jobs.push({begin,end,cfg,worker:workers[j],link,packet:canShare?null:new ArrayBuffer(size),init:true})
 }
 const run=async(B,dt,d)=>{
  check(!failed,'柱计算池已停用，请恢复最近的完整断点')
  if(day!==w.day){day=w.day;stat={wait:0,copy:0,bytes:0,busy:0,critical:0,calls:0}}
  const t0=performance.now()
  const batch=jobs.map(j=>{
   const t=performance.now(),{begin,end,worker,cfg,packet}=j,n=end-begin,tag=++serial
   if(packet){
    let q=0
    for(const k of local10CPU)new Float64Array(packet,n*8*q++,n).set(w.a[k].subarray(begin,end))
    if(j.init)for(const k of geo10CPU)new Float64Array(packet,n*8*q++,n).set(w.geo[k].subarray(begin,end))
    stat.bytes+=packet.byteLength*2
   }
   const r=worker({type:'columns',cfg,tag,dt,d,packet,link:j.init?j.link:null},packet?[packet]:[])
   j.init=false;stat.copy+=performance.now()-t
   return r.then(ans=>{
    check(ans.tag===tag&&!ans.error&&ans.rows?.length===Math.ceil(n/W/8),ans.error||'柱任务结果无效')
    if(packet)j.packet=ans.packet
    return ans
   })
  })
  let rows
  try{rows=await Promise.all(batch)}catch(e){failed=true;throw e}
  const t2=performance.now()
  for(let k=0;k<jobs.length;k++){
   const j=jobs[k],n=j.end-j.begin
   if(j.packet)for(let i=0;i<write10CPU.length;i++)w.a[write10CPU[i]].set(new Float64Array(j.packet,n*8*i,n),j.begin)
   merge10(B,rows[k].rows)
   stat.busy+=rows[k].ms
  }
  stat.copy+=performance.now()-t2
  stat.wait+=performance.now()-t0;stat.critical+=Math.max(...rows.map(r=>r.ms));stat.calls++
 }
 const cpu={wasm,run:jobs.length?run:null,stats:()=>({...stat,threads:jobs.length||1,backend:mode,error:nativeError,shared:canShare})}
 engines10.set(w,cpu)
 return cpu
}
function runStages10(w,cpu){
 const it=physicsStages10(w,cpu)
 return (async()=>{for(const stage of it)await cpu.run(...stage)})()
}
