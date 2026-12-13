'use strict'
const allowance={mode:'renew',initial:24000,period:30,amount:800,cap:0}
function setCredits(lab,options={},bonus=0,initial=false){
 const r={...allowance,...options}
 check(['renew','fixed','free'].includes(r.mode)&&inRange(r.period,1,365000)&&[r.amount,r.initial,r.cap,bonus].every(n=>inRange(n,0,1e12)),'请检查整数预算和周期')
 const day=lab.frames.at(-1).day
 const remaining=initial?r.initial:lab.credit.balance
 r.balance=remaining+bonus;r.last=day
 if(r.cap&&r.mode==='renew')r.balance=Math.min(r.balance,r.cap)
 lab.credit=r;lab.budget=r.mode==='free'?Infinity:lab.book.spent+r.balance
 lab.book.funding.push({...r,day,bonus,spent:lab.book.spent})
 lab.revision++
}
function refill(lab,day){
 const r=lab.credit
 if(r.mode!=='renew')return
 const count=Math.floor((day-r.last)/r.period)
 if(count>0){
  r.balance=Math.min(r.cap||Number.MAX_SAFE_INTEGER,r.balance+r.amount*count)
  r.last+=count*r.period;lab.budget=lab.book.spent+r.balance
 }
}
// Rank questions from new observations relative to the last supporting study.
function agenda(lab){
 const b=lab.book,f=lab.frames,now=f.at(-1),n=f.length,day=now.day
 const prev=f.at(-2)||now
 const changes=now.local.map((x,j)=>Math.abs(x.soil-prev.local[j].soil)+Math.abs(x.pool-prev.local[j].pool))
 const i=lab.ids[changes.indexOf(Math.max(...changes))]
 const state=['temp','light','m','rain','g','pool'].map(k=>mean(now.local.map(x=>x[k])))
 const list=[]
 function offer(name,base,cost,ready,args={}){
  if(!ready)return
  const last=b.review[name],age=last?day-last.day:Infinity
  const shift=last?mean(state.map((x,j)=>Math.abs(x-last.state[j])/[5,5,.13,1,.05,4][j])):1
  const novelty=last?Math.min(1,age/22)*Math.min(1.5,shift+Math.log1p(age)/9):1
  const score=base*novelty/(1+cost/550)
  list.push({name,cost,score,shift,day,state,args})
 }
 const law=b.processes.at(-1),path=b.paths.at(-1),error=mean(Object.values(b.gaps))
 offer('install_gauge',1.1+clamp(moment(f.slice(-56).map(x=>x.global.tide)).sd*18),18,n>=56&&!b.cadence)
 offer('investigate_balance',2.5+clamp(mean(changes)/4)+(!law?.accepted?.35:0),312,n>=15)
 offer('derive_relation',2.4,28,law?.law?.passed&&law?.net&&b.insights?.at(-1)?.parent!==law.version)
 offer('research_paths',2+clamp(path?.gap||0)+(path?.parent!==law?.version?1:0),114,law?.law.passed,{i})
 offer('food_test',1.79+Math.abs(state[4]-.2),18,n>=10)
 offer('group_test',1.12+Math.abs(state[4]-.2),24,n>=10&&!lab.limited)
 offer('study_system',1.6+clamp(error),b.campaigns.length?22:182,n>=32)
 offer('infer_field',1.42+clamp(error),76,n>=13&&b.latent.length<8)
 offer('thermal_probe',1.23+(b.latent.some(p=>p.k==='temp')?.85:0),98,n>=13&&!lab.limited)
 offer('forecast_patch',1.89+clamp(error),190,n>=32&&(!lab.twin||lab.twin.main.length===lab.twin.history.length),{i,days:96})
 return list.sort((a,b)=>b.score-a.score)
}
// Host performs paired carbon removal on equal, isolated local samples.
// Analyst is given amounts before/after only, no access to consumption counters.
function ecoAssay(w,ids,target,dose=.75){
 check(dose===.75||dose===.35,'禁用的剂量')
 const keys=['algae','grazer','fish','pike','pollinator','seedBank',...(w.diverse?floraRich10:flora).map(p=>p.key),'legume','g','herb','sedge','fungus','soilC','anaerobe']
 const sample=(i,remove)=>{
  const c=Object.create(World.prototype)
  Object.assign(c,{diverse:w.diverse,day:w.day,W:1,H:1,N:1,land:[0],area:w.area,dx:w.dx,seed:w.seed,animals:[],geo:{},a:{},fixation:w.fixation,pollination:w.pollination,links:w.links})
  specimen10(c,w,i)
  if(remove)c.a[target][0]*=1-dose
  const values=()=>keys.map(k=>c.a[k][0]*(plantScale[k]||1))
  const before=values();biosphere(c,{respired:0,burnt:0,gross:0,fixed:0,deposition:0},0)
  return {before,after:values()}
 }
 return ids.filter(i=>publicCell(w,i)&&w.a[target][i]>1e-8).map(i=>({i,keys,a:sample(i,false),b:sample(i,true)}))
}
function inferFood(rows,target){
 if(!rows.length)return []
 return rows[0].keys.filter(k=>k!==target).map(k=>{
  const j=rows[0].keys.indexOf(k)
  const effects=rows.map(({a,b})=>b.after[j]-a.after[j])
  const {m,sd}=moment(effects)
  return {target,k,m,sd,n:effects.length,sign:m>0?'释放':'抑制',support:effects.filter(v=>v*m>0).length}
 }).filter(v=>Math.abs(v.m)>1e-9).sort((a,b)=>Math.abs(b.m)-Math.abs(a.m))
}
// The permitted survey returns detections and public locations only. A remote plot
// confirms a sign at a different dose. This does not identify a unique feeding path.
function foodTest(lab,w){
 const keys=['grazer','algae','fish','pike','pollinator','seedBank',...(w.diverse?floraRich10:flora).map(p=>p.key),'fungus','anaerobe','legume','g','sedge','herb','soilC']
 const census=keys.map(k=>({k,seen:lab.ids.filter(i=>publicCell(w,i)&&w.a[k][i]>1e-8)}))
 return chooseFood10(lab.book,census,w.day,w.W,(sites,k,dose)=>ecoAssay(w,sites,k,dose))
}
function chooseFood10(book,census,day,width,sample){
 const history=book.eco
 const scores=census.map(({k,seen})=>{
  const records=history.filter(e=>e.target===k),prior=records.at(-1)
  const conflict=prior?.effects.some(x=>!x.confirmed)||false
  const backlink=history.filter(e=>e.effects.some(x=>x.k===k&&x.confirmed)).length
  const score=Math.log1p(seen.length)*(1+.4*conflict+.3*Math.min(2,backlink))/(1+3*records.length)
  return {k,seen,score}
 }).sort((a,b)=>b.score-a.score)
 const {k,seen}=scores[0],sites=seen.slice().sort((a,b)=>a%width-b%width)
 const fit=sites.slice(0,9),border=fit.length?fit.at(-1)%width:0
 const checkIds=sites.filter(i=>i%width>border+1).slice(-9)
 const rows=sample(fit,k,.75),effects=inferFood(rows,k)
 const follow=effects.length?sample(checkIds,k,.35):[],rep=inferFood(follow,k)
 for(const q of effects){
  const v=rep.find(y=>y.k===q.k)
  q.retest=v?{m:v.m,n:v.n,support:v.support}:null
  q.confirmed=!!(v&&v.m*q.m>0&&v.n>=2&&q.n>=2&&q.support/q.n>=.75&&v.support/v.n>=.75)
 }
 const result={day,target:k,rows:[...rows,...follow],design:[{dose:.75,sites:fit},{dose:.35,sites:follow.map(r=>r.i)}],effects,scores:scores.map(v=>[v.k,v.score])}
 history.push(result)
 book.notes.push({day,text:'剂量干预 · '+pretty(k)+'，'+rows.length+' 对，'+effects.filter(q=>q.confirmed).length+' 个异地同号响应'})
 return result
}

// Group census is limited to public cells. Pair matched isolated plots using the same population IDs.
function groupTest(lab,w){
 const groups=new Map()
 for(const v of w.animals)if(publicCell(w,v.i)){
  if(!groups.has(v.i))groups.set(v.i,[])
  groups.get(v.i).push(v)
 }
 const history=lab.book.eco,keys=[...Object.keys(guilds),...Object.keys(plantScale)]
 const designs=Object.keys(guilds).map(k=>{
  const plots=[...groups].filter(([,values])=>values.some(v=>v.kind===k))
  return {k,plots,score:Math.sqrt(plots.length)/(1+history.slice(-12).filter(e=>e.target===k).length)}
 }).sort((x,y)=>y.score-x.score)
 const {k,plots}=designs[0]
 const measure=(i,animals,cut)=>{
  const c=Object.create(World.prototype)
  Object.assign(c,{diverse:w.diverse,day:w.day,W:1,H:1,N:1,land:[0],area:w.area,dx:w.dx,animals:[],geo:{},a:{},links:w.links,food:{flows:{}}})
  specimen10(c,w,i)
  c.animals=animals.filter(v=>!cut||v.kind!==k).map(v=>({...v,i:0}))
  const read=()=>keys.map(key=>plantScale[key]?c.a[key][0]*plantScale[key]:sum(c.animals.filter(v=>v.kind===key).map(v=>animalC(c,v))))
  const before=read()
  fauna(c,{respired:0},hash(w.seed^Math.imul(w.day+1,34117)))
  return {before,after:read()}
 }
 const rows=plots.slice(0,24).map(([i,v])=>({i,keys,a:measure(i,v,false),b:measure(i,v,true)}))
 const result={group:true,target:k,day:w.day,rows,effects:inferFood(rows,k),scores:designs.map(x=>[x.k,x.score])}
 history.push(result);lab.book.notes.push({day:w.day,text:'群落移除 · '+pretty(k)+'，'+rows.length+' 组'})
 return result
}
