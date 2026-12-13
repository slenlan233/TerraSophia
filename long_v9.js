const a=require('./build_v9'),fs=require('fs'),assert=require('assert/strict')
const years=+(process.argv[2]||1),period=+(process.argv[3]||0),seed=9119
const w=new a.World({size:0,seed}),o=new a.Observatory(w)
if(period)a.setCredits(o,{initial:0,amount:13,period,cap:13},0,true)
const data={seed,size:0,period,config:o.credit.mode,history:[]}
for(let y=1;y<=years;y++){
 const days=[],plans=[],errors=[]
 for(let j=1;j<=365;j++){
  let t=performance.now()
  if(!o.pending&&o.frames.length>=10){
   const n=o.book.decisions.length
   try{o.plan()}catch(e){errors.push([w.day,e.message])}
   if(n!==o.book.decisions.length)plans.push(performance.now()-t)
  }
  o.step()
  days.push(performance.now()-t)
 }
 function stats(v){v.sort((a,b)=>a-b);return {n:v.length,p95:v[Math.floor(v.length*.95)],p99:v[Math.floor(v.length*.99)],mean:v.reduce((s,v)=>s+v,0)/v.length}}
 const b=o.book
 data.history.push({y,days:stats(days),plans:stats(plans),errors,memory:process.memoryUsage(),frames:o.frames.length,papers:b.papers.length,spent:b.spent,remaining:o.credit.balance,methods:b.paths.length,decisions:b.decisions.slice(-3),notes:b.notes.slice(-5),supported:b.papers.filter(v=>v.status==='支持').length})
 fs.writeFileSync('long_v9_'+period+'.json',JSON.stringify(data,null,2))
 console.log(y,errors.length,b.papers.length,b.spent)
}
assert(data.history.every(y=>!y.errors.length))
