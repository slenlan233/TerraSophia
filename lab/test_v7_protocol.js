'use strict'
const assert=require('node:assert/strict')
const {World,Observatory,jsonTool,ResearchSession}=require('./build_v7')
async function run(){
 const w=new World({size:0,limited:true}),lab=new Observatory(w)
 for(let i=0;i<36;i++)lab.step()
 const ask=(name,args={})=>JSON.parse(jsonTool(lab,JSON.stringify({v:1,id:1,name,args})))
 assert.equal(ask('get_system').data,null)
 assert(ask('study_system').ok);assert(ask('get_system').data.invariant.closed.passed)
 for(const key of ['ground','geo','heat','ledger','law','diagnose','seasonName'])assert(!ask('define_variable',{ast:key}).ok)
 assert(!ask('observe_region',{i:lab.ids[0],secret:1}).ok)
 assert(!ask('define_variable',{ast:['constructor',0]}).ok)
 assert(!JSON.parse(jsonTool(lab,' '.repeat(10000))).ok)
 const body={name:'define_variable',args:{ast:['mul','g','m']}}
 let count=0
 const session=new ResearchSession(lab),hang=()=>new Promise(()=>{})
 const a=await session.run((read)=>{if(++count===1)throw Error('retry');assert(read('get_system').ok);return body})
 assert(a.ok&&count===2)
 let p=session.run(hang);session.cancel();await assert.rejects(p)
 count=0;p=session.run(()=>++count===1?hang():body)
 await Promise.resolve();session.pause();await assert.rejects(p)
 assert((await session.resume()).ok)
 let release
 p=session.run(()=>new Promise(r=>{release=r}),{retries:0})
 await Promise.resolve();lab.step();release(body);await assert.rejects(p)
 lab.budget=lab.book.spent;assert(!ask('get_system').ok)
 console.log('OK JSON, restricted tools, budget, retry, cancel, resume and stale decisions')
}
run().catch(e=>{console.error(e);process.exitCode=1})
