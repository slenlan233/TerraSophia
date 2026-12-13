'use strict'
// Stronger counterfactual: a single stationary timetable learned on the prior 64 worlds.
// Same start, shared pilot, same 40-unit cap, same sensor noise for identical intervals.
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10')
const {sha,engine}=require('./runstore_v10'),file='schedule_v10_'+Date.now()+'.json'
const rows=[],inputs=[null,{pool:1,ice:1,q:10,cloud:.2},{pool:2,soil:15,q:29,ice:0,cloud:5},{pool:35,ice:24,q:8,cloud:.5},{soil:48,pool:12,deep:74,ground:150,q:16},{pool:6,soil:24,q:4,cloud:1,ice:18}]
const fixed=[...Array.from({length:16},(_,i)=>[i,i+1,1,.002]),...[16,18,20,22].map(i=>[i,i+2,1,.002])]
const result={engine:engine(),script:sha(fs.readFileSync(__filename)),source:'operator_v10_1797107476869.json',pilot:32,limit:40,rows}
function err(estimated,real){
 const sum=new Map()
 for(const [edges,s] of [[estimated,1],[real,-1]])for(const e of edges){
  const k=e.from+'/'+e.to
  sum.set(k,(sum.get(k)||0)+s*e.value)
 }
 return [...sum.values()].reduce((s,v)=>s+Math.abs(v),0)/real.reduce((s,x)=>s+x.value,0)
}
function take(j){
 const seed=3057167+1237*j,w=new v.World({size:0,seed,preset:Math.floor(j/6)%4,instrument:j%3})
 w.day=(j*83+9)%365;w.assayStart=inputs[j%6]
 const ids=v.stationIds(w),a=ids[j%ids.length],b=ids[(j+9)%ids.length]
 const read=(ops)=>v.assayProgram(w,ops,99+ops[1][1]*25+ops[3][1])
 const raw=Array.from({length:8},(_,k)=>v.assayProgram(w,[['sample',a],['advance',3*k+1],['label'],['advance',1],['measure',.0001],['mean']],709+k))
 const learned=v.learnOperator(raw)
 const prior=[{operator:learned,id:1,day:w.day}]
 const all={}
 for(const k of ['fixed','operator','uniform']){
  // Reproduce the same label reduction as synthesize for every schedule.
  let windows=k==='fixed'?fixed:k==='operator'?v.planOperator(prior[0]).windows:
    Array.from({length:20},(_,i)=>[Math.round(i*1.2),Math.round((i+1)*1.2),1,.002])
  const readings=windows.map(([l,h,n,q])=>read([['sample',b],['advance',l],['label'],['advance',h-l],['measure',q],['mean']]))
  const fee=readings.reduce((s,x)=>s+x.cost,0);assert(fee<=40)
  const threshold=3*Math.sqrt(readings.reduce((s,x)=>s+x.uncertainty**2,0)*windows.length)
  const links=[],keys=['pool','deep','soil','q','ground','ice','cloud']
  for(let i=0;i<7;i++)for(let j=0;j<7;j++)if(i!==j){
   const value=readings.reduce((s,r)=>s+r.dye[i][j],0)
   if(value>threshold)links.push({from:keys[i],to:keys[j],value})
  }
  all[k]={windows,links,fee}
  if(k==='operator')assert.deepEqual(links,v.synthesize(b,read,{policy:k,prior,seed}).links)
 }
 const audit=[];v.sampleLabels(w,b,audit)
 const truth=audit.at(-1).links
 for(const r of Object.values(all))r.error=err(r.links,truth)
 rows.push({seed,phase:w.day,input:w.assayStart,site:a,target:b,raw,all,truth})
}
function stats(group){
 const diff=group.map(x=>x.all.operator.error-x.all.fixed.error)
 return {n:group.length,arms:Object.fromEntries(['uniform','fixed','operator'].map(k=>[k,group.reduce((s,x)=>s+x.all[k].error,0)/group.length])),
  schedules:new Set(group.map(x=>JSON.stringify(x.all.operator.windows))).size,wins:diff.filter(x=>x< -1e-12).length,ties:diff.filter(x=>Math.abs(x)<=1e-12).length,losses:diff.filter(x=>x>1e-12).length}
}
try{
 for(let j=0;j<96;j++)take(j)
 result.standard=stats(rows.filter(x=>!x.input))
 result.changed=stats(rows.filter(x=>x.input))
 console.log(result.standard,result.changed)
}catch(e){result.failure=e.stack;throw e}finally{fs.writeFileSync(file,JSON.stringify(result));console.log(file)}
