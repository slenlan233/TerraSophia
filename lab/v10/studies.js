'use strict'
// All branches share day/cell-indexed disturbances. Spatial repeats are not independent worlds.
function doseSeries(w,obs,i,key,k,days=5){
 check(controls.includes(key)&&localKeys.includes(k)&&publicCell(w,i)&&!w.geo.water[i]&&inRange(days,1,12))
 const ids=[i,...obs.ids.filter(j=>j!==i).sort((a,b)=>w.distance(a,i)-w.distance(b,i)).slice(0,2)]
 const doses=[.05,.45,.9],cost=days*(1+ids.length*doses.length)
 obs.charge(cost)
 const samples=ids.map(j=>tile10(w,j)),series=[]
 const truth=[]
 for(let t=1;t<=days;t++){truth.push(samples.map(({z,p})=>{z.step();return sense(z,p)[k]}))}
 const paper=obs.book.papers.findLast(p=>p.k===k&&!p.stale)
 for(const value of doses){
  const trials=ids.map((j,n)=>{
   const {z:u,p}=tile10(w,j),x=obs.readings(j),old=obs.frames.at(-2)
   const input=y=>({...withHistory(y,old?.local[obs.ids.indexOf(j)]||x),regional:withHistory(obs.frames.at(-1).global,old?.global)})
   u.intervene(p,key,value,0)
   const changed=stampFeatures({...sense(u,p),x:x.x,y:x.y},obs.book.latent,obs.book.defs)
   const forecast=paper?predict(paper.model,input(changed))-predict(paper.model,input(x)):null
   const response=truth.map(a=>{u.step();return sense(u,p)[k]-a[n]})
   return {i:j,before:x[key],forecast,response}
  })
  series.push({value,trials,curve:truth.map((_,j)=>moment(trials.map(v=>v.response[j])))})
 }
 const all=series.flatMap(s=>s.trials)
 const error=paper?Math.sqrt(mean(all.map(t=>sq(t.forecast-t.response[0])))):null
 const zero=Math.sqrt(mean(all.map(t=>sq(t.response[0]))))
 const trial={domain:"fixed-sky-5x5",day:w.day,k,key,i,days,cost,series,paper:paper?.id??null,error,zero}
 if(paper){
  paper.dose={day:w.day,error,zero,key}
  paper.kind=zero<1e-6?'响应未辨明':error<.6*zero?'多点响应支持':error>zero?'剂量检验失配':'仅经验预测'
 }
 obs.logTrial(trial)
 return trial
}
function transfer(book){
 const out={...book.methods}
 for(const p of book.papers)if(!p.stale&&p.status==='支持'&&!p.test?.failed)out[p.k]=p.level
 return out
}
// Fixed common endpoint on the eastern network for every policy. No access to sealed scores in selection.
function stressTrial(seed,mode=1,methods={}){
 const w=new World({size:0,seed,mode}),obs=new Observatory(w)
 for(let j=0;j<30;j++)obs.step()
 obs.dispatch('infer_field')
 const raw=obs.frames.slice(-21).map(f=>({...f,local:f.local.map(x=>Object.fromEntries(Object.entries(x).filter(([k])=>!k.startsWith('phi'))))}))
 const keys=['temp','m','g','s'],designs=['线性','符号','符号 + Ψ','迁移阶数 + Ψ']
 const fits=designs.map((_,j)=>keys.map(k=>search(toRows(j<2?raw:obs.frames.slice(-21),k),{offset:k,level:j===3?methods[k]??1:j?1:0,maxTerms:5})[0]))
 const sealed=stationIds(w,true),get=()=>reframe(observeFrame(w,sealed),obs.book.latent,[]),rows=[get()]
 for(let j=0;j<6;j++){w.step();rows.push(get())}
 return {seed,mode,fields:obs.book.latent.map(x=>x.k),results:fits.map((ms,j)=>({policy:designs[j],metrics:Object.fromEntries(keys.map((k,r)=>[k,metric(toRows(rows,k).map(a=>({y:a.y,base:a.x[k],p:predict(ms[r],a.x)})),false)]))}))}
}

function pulse(w,i,mm,days){
 const {z:a,p}=tile10(w,i),b=a.clone()
 b.a.pool[p]+=mm
 const history=[]
 for(let t=1;t<=days;t++){
  a.step();b.step()
  const difference={}
  for(const k of ['soil','pool','temp','g','evap','drain'])difference[k]=sensor(b,p,k)-sensor(a,p,k)
  history.push({t,difference})
 }
 return {i,mm,day:w.day,history,domain:"fixed-sky-5x5"}
}
