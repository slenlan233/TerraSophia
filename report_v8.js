'use strict'
const {runs,negative}=require('./science_v8.json'),b=require('./balances_v8.json'),fs=require('node:fs')
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
const dist=a=>{const m=mean(a);return {n:a.length,m,sd:Math.sqrt(mean(a.map(x=>(x-m)**2)))}}
const out={chamber:[],patch:[],macro:runs.map(r=>[r.seed,r.report.macro.k,r.report.macro.gain,r.report.macro.passed]),temp:runs.map((r,i)=>[r.seed,!!r.temp,!!negative[i].temp])}
for(const noise of [0,.016,.5])for(const key of ['iid','ood']){
 const rows=b.runs.filter(x=>x.noise===noise)
 const ok=rows.filter(v=>v[key])
 const z={noise,key,pass:ok.length,transfer:ok.filter(x=>x.p.accepted).length,partialPass:rows.filter(r=>r.p.partial.passed).length,hidden:dist(ok.map(r=>r.p.concealed.rmse)),error:{},drift:{}}
 for(let method of ['persist','free','projected','network','joint','jointProjected']){
  z.error[method]=dist(ok.map(x=>x[key].scores[method].rmse))
  z.drift[method]=dist(ok.map(x=>x[key].scores[method].drift))
 }
 z.design=dist(ok.map(x=>x[key].d.rmse));z.random=dist(ok.map(x=>x[key].random.rmse))
 z.wins=ok.filter(x=>x[key].d.rmse<x[key].random.rmse).length
 z.netWins=ok.filter(x=>x[key].scores.network.rmse<x[key].scores.free.rmse).length
 out.chamber.push(z)
}
for(let j=0;j<4;j++){
 const s=runs.map(r=>r.scores[j])
 const z={h:s[0].h}
 for(const name of ['v6','v7','v8','mean','seasonal','raw']){
  const score=v=>(v.persist**2-v[name]**2)/(v.persist**2+v[name]**2+1e-10)
  const group=r=>Object.values(r.perField).filter(v=>v[name]!=null)
  z[name]={...dist(s.filter(r=>group(r).length).map(r=>mean(group(r).map(score)))),fail:s.flatMap(group).filter(v=>v[name]>1.01*v.persist+1e-9).length,count:s.flatMap(group).length}
  z[name].water=dist(s.map(r=>mean(['m','vapor'].map(k=>r.perField[k]).filter(v=>v[name]!=null).map(score))))
 }
 z.event=dist(s.map(r=>r.event.brier));z.eventBase=dist(s.map(r=>r.event.persist))
 out.patch.push(z)
}
fs.writeFileSync('report_v8.json',JSON.stringify(out,null,1))
console.log(out.chamber.map(x=>[x.noise,x.key,...Object.values(x.error).map(d=>d.m),x.drift.free.m,x.drift.network.m,x.design.m,x.random.m,x.wins,x.partialPass,x.netWins,x.hidden.m]))
console.log(out.patch.map(x=>[x.h,x.v6.m,x.v7.m,x.v8.m,x.v7.water.m,x.v8.water.m,x.raw.m,x.v8.fail,x.event.m,x.eventBase.m]),out.macro,out.temp)
