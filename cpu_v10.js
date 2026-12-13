'use strict'
// Worker-only data plane. No world clone, scientist, archive handle or scoring key in a column job.
const {Worker,isMainThread,parentPort}=require('node:worker_threads')
const v=require('./build_v10')
if(!isMainThread){
 let link
 parentPort.on('message',z=>{
  if(z.link)link=z.link
  try{parentPort.postMessage(v.columns10({...z,link}))}
  catch(e){parentPort.postMessage({tag:z.tag,error:e.message})}
 })
}
exports.createCPU=async(w,kind,n)=>{
 if(!process.env.GRID_GUARD_PID||!Number.isInteger(n)||n<1||n>Math.min(8,+process.env.GRID_CPU_LIMIT||1))throw Error('Requires bounded CPU allocation')
 const children=[]
 const run=Array.from({length:n===1?0:n},()=>{
  const child=new Worker(__filename,{resourceLimits:{maxOldGenerationSizeMb:40,maxYoungGenerationSizeMb:8}})
  children.push(child)
  let complete,dead=false
  child.on('message',r=>complete?.(null,r))
  const fail=e=>{dead=true;complete?.(e)}
  child.on('error',fail);child.on('exit',()=>fail(Error('Column worker lost')))
  return msg=>new Promise((ok,no)=>{
   if(dead||complete)return no(Error('Column worker unavailable'))
   const timer=setTimeout(()=>fail(Error('Column worker timeout')),10000)
   complete=(err,r)=>{clearTimeout(timer);complete=null;err?no(err):ok(r)}
   child.postMessage(msg)
  })
 })
 const close=()=>Promise.all(children.map(c=>c.terminate()))
 try{return Object.assign(v.makeCPU10(w,run,kind,true),{close})}
 catch(e){await close();throw e}
}
