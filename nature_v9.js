'use strict'
const fs=require('fs'),assert=require('assert/strict'),{World,fields}=require('./build_v9')
const seed=+(process.argv[2]||19029),years=+(process.argv[3]||20),size=+(process.argv[4]||0)
const w=new World({seed,size,preset:seed%4}),data={seed,years,size,history:[],max:{},min:{}}
for(let y=1;y<=years;y++){
 const time=[],start=performance.now()
 for(let j=1;j<=365;j++){
  const t=performance.now();w.step();time.push(performance.now()-t)
  for(const k of ['carbon','nitrogen','water','energy','mud','saltBudget']){
   const err=Math.abs(w.ledger[k].error/w.N);assert(err<1e-7,k+' '+err);data.max[k]=Math.max(data.max[k]||0,err)
  }
  for(const k of fields){
   let low=Infinity;for(const v of w.a[k])low=Math.min(low,v)
   assert(Number.isFinite(low),k)
   if(!['bed','air','pressure','meanT','subT','temp','u','v'].includes(k))assert(low>=-1e-8,k+' '+low)
   data.min[k]=Math.min(data.min[k]??Infinity,low)
  }
 }
 time.sort((a,b)=>a-b)
 data.history.push({year:y,mean:(performance.now()-start)/365,p95:time[346],p99:time[361],memory:process.memoryUsage(),timing:w.timing,row:w.series.at(-1),flows:w.food.flows})
 fs.writeFileSync('nature_v9_'+seed+'.json',JSON.stringify(data,null,2))
 console.log(seed,y,time[182])
}
