'use strict'
// Trusted local archives only. Read in bounded blocks. No results written to the original runs.
const fs=require('node:fs'),assert=require('node:assert/strict'),v=require('./build_v10')
const {engine,readBlob,unpackBytes}=require('./runstore_v10')
const results={code:engine(),tests:[]},file='recall_v10_'+Date.now()+'.json'
assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
async function check(seed){
 const dir='run10_'+seed+(seed===9119?'':'_stage2'),read=f=>readBlob(dir,f)
 const meta=JSON.parse(read('D3650.json'));assert.equal(meta.code,engine('V10_FREEZE_'+seed))
 const old=unpackBytes(read('D3650.bin'),meta.hash),{w,obs:o}=v.unpack(old.state)
 assert.equal(w.day,3650);assert.equal(o.frames.at(-1).day,3650)
 const stat={seed,hash:meta.hash,spent:o.book.spent,hot:o.book.papers.length,seq:o.book.seq,rows:0,pages:0,totals:{}}
 const visited=new Set()
 const page=h=>{assert.match(h,/^[a-f0-9]{64}$/);assert(!visited.has(h)&&visited.size<256);visited.add(h)
  const b=unpackBytes(read(h+'.part'),h)
  for(const x of b.rows){stat.totals[x.type]=(stat.totals[x.type]||0)+x.items.length;assert(x.day<=3650)}
  return b
 }
 if(old.tail)do{stat.rows+=await v.recall10(o,old.tail,page,1);stat.pages++}while(o.cursor10)
 for(const [k,n] of Object.entries(stat.totals))assert.equal(n,o.book.counter[k])
 const m=o.book.memory
 assert(m.cards.length>0&&m.cards.length<=6*v.topics.length)
 for(const c of m.cards){assert(c.end<=3650&&c.disk&&c.k&&c.model);assert(!('hold'in c||'points'in c||'holdRows'in c||'test'in c))}
 const k=m.cards[0].k
 const reply=o.call('recall',{k});assert(reply.ok,reply.error)
 assert(reply.data.some(c=>c.id===m.cards[0].id))
 const n=m.cards.length
 await v.recall10(o,'future',async()=>({prev:null,rows:[{type:'papers',day:3651,items:[{id:0}]}]}))
 assert.equal(m.cards.length,n)
 const qr=o.call('derive_relation',{})
 stat.deduction=qr.ok?o.book.insight:qr.error
 const pre=o.book.spent
 for(let j=0;j<17;j++){
  if(!o.pending&&!o.fit10)o.plan(true)
  if(o.fit10&&w.day>=o.fit10.release){
   const f=o.fit10
   assert.equal(f.packet.frames.at(-1).day,f.cutoff)
   assert(!JSON.stringify(f.packet).match(/"holdRows"|"shadow"|"ledger"|"hold"|"geo"/))
   const fit=v.solveFit10(f.packet)
   assert.throws(()=>v.commitFit10(o,{...fit,day:-1}))
   v.commitFit10(o,fit)
  }
  o.step()
 }
 Object.assign(stat,{topic:k,day:w.day,cards:n,review:m.latest,uses:m.uses,projects:m.projects,recent:o.book.papers.slice(-3).map(p=>[p.id,p.k,p.end,p.status]),newCost:o.book.spent-pre})
 assert(w.day===3667&&stat.newCost>0&&stat.recent.at(-1)[2]>3650)
 results.tests.push(stat)
 console.log(file,seed,stat.rows,stat.pages,n,m.uses,stat.newCost)
}
;(async()=>{for(const s of [247159,9119]){await check(s);global.gc();fs.writeFileSync(file,JSON.stringify(results,null,2))}})().catch(e=>{console.error(e);process.exitCode=1})
