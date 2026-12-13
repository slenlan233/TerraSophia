const fs=require('fs'),os=require('os'),version=+process.argv[2]||8
const {World,Observatory,pack}=require('./build_v'+version)
const result={version,cpu:os.cpus()[0].model,node:process.version,seed:11908,rows:[],research:[]}
function measure(f,n=1){
 const times=[]
 for(let i=0;i<n;i++){let t=performance.now();f();times.push(+(performance.now()-t).toFixed(3))}
 return times
}
for(let size of [0,1,3]){
 const w=new World({seed:result.seed,size})
 for(let i=0;i<4;i++)w.step()
 const obs=new Observatory(w),days=measure(()=>w.step(),12)
 result.rows.push({size,days,fieldBytes:Object.values(w.a).reduce((n,x)=>n+x.byteLength,0),clone:measure(()=>w.clone(),8),snapshot:measure(()=>obs.snapshot(),5),last:w.timing})
}
const w=new World({seed:result.seed,size:0}),obs=new Observatory(w)
for(let i=0;i<32;i++)obs.step()
for(let name of ['detect_anomalies','fit_model','investigate_balance','trace_exchange','study_system','forecast_patch','plan_research']){
 let res
 let elapsed=measure(()=>res=obs.call(name,Object.fromEntries(require('./build_v'+version).toolSchema[name].map(k=>[k,({k:'m',days:96,i:obs.ids[0]})[k]]))))
 result.research.push({name,elapsed,ok:res.ok,error:res.error})
}
result.dataClone=measure(()=>structuredClone(pack(w,obs,0)),4)
result.bytes=require('v8').serialize(pack(w,obs,0)).length
fs.writeFileSync('profile_'+version+'_v9.json',JSON.stringify(result,null,2)); console.log(result)
