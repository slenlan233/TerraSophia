'use strict'
const fs=require('node:fs'),v=require('./build_v10'),{engine}=require('./runstore_v10'),assert=require('node:assert/strict')
assert.equal(+process.env.GRID_GUARD_PID,process.ppid)
const report={engine:engine(),fixtures:[],worlds:[]},file='compass_v10_'+Date.now()+'.json'
const save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2))
for(const freq of [0,.041,.179,.821,.959,1.041,1.179]){
 const signal=t=>.25+.17*Math.sin(2*Math.PI*freq*t+.42)
 const daily=Array.from({length:80},(_,t)=>({t,y:signal(t)}))
 const s=v.harmonics10(daily);v.scheduleMeter10(s)
 for(let d=80;d<86;d++)v.admitSamples10(s,d,s.predicted.map(p=>signal(p.t)))
 report.fixtures.push({freq,s});save()
 console.log(file,freq,s.supported,s.rank[0].frequency)
 if(freq)assert(s.supported&&Math.abs(s.rank[0].frequency[0]-freq)<1e-4)
 else assert(!s.supported)
}
for(const mode of [0,1]){
 const w=new v.World({seed:31042,size:0,mode}),o=new v.Observatory(w)
 for(let i=0;i<75;i++)o.step()
 const proposal=v.agenda(o).find(q=>q.name==='install_gauge')
 assert(proposal)
 const p=o.call(proposal.name,proposal.args)
 assert.equal(p.cost,18);assert.equal(p.data.samples.length,0)
 assert(!o.call('install_gauge').ok)
 for(let i=0;i<3;i++){o.step();assert(o.call('get_gauge').data.samples.every(r=>r.t<=w.day))}
 const restored=v.unpack(v.unportable(v.portable(v.pack(w,o,o.ids[0]))))
 for(let i=0;i<3;i++){o.step();restored.obs.step()}
 const s=o.call('get_gauge').data
 assert.deepEqual(s,restored.obs.call('get_gauge').data)
 report.worlds.push({mode,seed:w.seed,expected:[w.law.period,...(mode?[1.035]:[])],s});save()
 console.log(mode,s.supported,s.rank[0].frequency.map(f=>1/f),s.rank[0].check)
 assert.equal(s.frozen,79);assert.equal(s.day,81)
}
