'use strict'
// Read-only. Never advance, overwrite, or create a run. Use only with trusted local checkpoints.
const fs=require('node:fs'),crypto=require('node:crypto'),v8=require('node:v8'),zlib=require('node:zlib')
const assert=require('node:assert/strict'),api=require('./build_v10')
const dir='run10_9119/',read=k=>fs.readFileSync(dir+k),json=k=>JSON.parse(read(k))
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const code=hash(Buffer.concat([Buffer.from(fs.readFileSync('v10/vault.js','utf8').split('function portable')[0]),...fs.readdirSync('v10').filter(x=>x.endsWith('.js')&&!['startup','lab','ui','dashboard','exchange','archive','console','vault','storage','acceleration'].includes(x.split('.')[0])).sort().map(f=>fs.readFileSync('v10/'+f))]))
const results=json('results.json')
assert.equal(code,results.code,'Research engine changed. Verify inside the frozen handoff copy.')
const gens=[0,1,2].map(i=>json('gen'+i+'.json')).sort((a,b)=>b.day-a.day)
for(const g of gens){assert.equal(code,g.code);assert.equal(hash(read(g.file)),g.hash)}
for(const d of results.milestones){
 const g=json('D'+d+'.json')
 assert.equal(g.code,code);assert.equal(hash(read('D'+d+'.bin')),g.hash)
}
const decode=b=>v8.deserialize(zlib.inflateRawSync(b,{maxOutputLength:128*1048576}))
const latest=gens[0],saved=decode(read(latest.file))
const {w,obs}=api.unpack(saved.state)
assert.equal(w.day,latest.day);assert.equal(w.day,results.history.at(-1).day)
assert.equal(obs.frames.at(-1).day,w.day)
assert.equal(obs.book.spent,results.history.at(-1).spent)
if(obs.pending)assert.equal(obs.pending.day+obs.pending.steps,w.day)
if(obs.twin&&obs.twin.history.length<obs.twin.main.length)assert.equal(obs.twin.seed.day+obs.twin.history.length,w.day)
const counts={},seen=new Set()
let tail=saved.tail,bytes=0
while(tail){
 assert.match(tail,/^[a-f0-9]{64}$/);assert(!seen.has(tail));seen.add(tail)
 const p=read(tail+'.part');assert.equal(hash(p),tail);bytes+=p.byteLength
 const {prev,rows}=decode(p)
 for(const r of rows)counts[r.type]=(counts[r.type]||0)+r.items.length
 tail=prev
}
assert.deepEqual(counts,obs.book.counter)
console.log(JSON.stringify({verified:true,code,day:w.day,generations:gens.map(x=>x.day),milestones:results.milestones,tail:saved.tail,blocks:seen.size,bytes,counts,activePapers:obs.book.papers.length,pending:obs.pending?.id,twin:obs.twin?.history.length,errors:results.errors},null,2))
