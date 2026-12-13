'use strict'
// An observer-only, one-shot exam after the last research day.
// Each arm gets the same world and number of topic decisions. No examiner scores are fed back.
const fs=require('node:fs'),assert=require('node:assert/strict')
const {World,Observatory,SymbolicScientist,stationIds,publicCell,forecastExam}=require('./build_v6')
class RandomTopics extends SymbolicScientist{
 constructor(seed){super();this.r=seed}
 plan(call){
  const pool=call('detect_anomalies',{})
  this.r=(Math.imul(this.r,1664525)+1013904223)>>>0
  return call('plan_research',{k:pool[Math.floor(pool.length*this.r/4294967296)].k})
 }
}
function trial(seed,mode,random){
 const w=new World({size:0,seed,mode})
 const o=new Observatory(w,random?new RandomTopics(seed^764531):new SymbolicScientist())
 for(let j=0;j<36;j++)o.step()
 for(let j=0;j<10;j++){
  const h=o.plan()
  assert(h&&h.id===j+1)
  for(let d=0;d<5;d++)o.step()
 }
 assert.equal(w.day,86)
 const held=stationIds(w,true)
 for(const i of held)assert(!publicCell(w,i)&&!o.call('observe_region',{i}).ok)
 for(const q of ['search_knowledge','get_fields','get_unknowns','get_trials','get_forecasts']){
  const t=o.dispatch(q)
  assert(!/"hold"|"holdRows"|"shadow"|"audits"|"sources"|"seed"|"law"/.test(JSON.stringify(t)),q)
 }
 const before=structuredClone(w.a)
 const exam=forecastExam(w,o)
 assert.deepEqual(w.a,before)
 assert(exam.results.length===18)
 return {seed,mode,policy:random?'random-topic':'ranked',topics:o.book.papers.map(p=>p.k),spent:o.book.spent-5,exam}
}
const cases=[]
for(const [seed,mode] of [[1023,0],[1405,1],[6123,2],[7784,2]]){
 const pair=[trial(seed,mode,false),trial(seed,mode,true)]
 assert.deepEqual(pair[0].exam.results.map(v=>v.base),pair[1].exam.results.map(v=>v.base))
 cases.push(...pair)
 console.log(seed,pair.map(v=>[v.spent,v.exam.coverage,v.exam.score]))
}
fs.writeFileSync('policy_results_v6.json',JSON.stringify(cases,null,2))
