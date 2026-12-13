'use strict'
// Policy statistics use independent, randomly stratified one-hour re-measurements.
// Neither the strategy nor the compiler receives the scoring fixture.
const arms=['cheap','horizon','plan','high','operator']
const designArms=['adaptive','fixed24']
function choosePlan(stats,context,prior=[]){
 const table=stats[context]||{},total=sum(Object.values(table).map(v=>v.n))
 const options=[...designArms,...arms].filter(k=>k!=='operator'||prior.some(p=>p.operator)).map(policy=>{
  const v=table[policy],bonus=.12*Math.sqrt(Math.log(total+2)/(v?.n||1))
  return {policy,n:v?.n||0,score:v?v.reward/v.n+bonus:2+bonus}
 }).sort((a,b)=>b.score-a.score)
 const previous=prior.filter(v=>v.context===context&&v.utility>0).sort((a,b)=>b.utility-a.utility)[0]
 return {options,policy:options[0].policy,parent:previous?.id||null}
}
// Bounded experiment language. No access to names, callbacks or loops supplied by the caller.
function validatePlan(t,depth=0){
 check(depth<=3&&Array.isArray(t),'决策深度超限')
 if(t[0]==='partition'){check(t.length===2&&arms.includes(t[1]));return 40}
 check(t.length===4&&t[0]==='ifGap'&&Number.isFinite(t[1])&&t[1]>=0)
 return 4+Math.max(validatePlan(t[2],depth+1),validatePlan(t[3],depth+1))
}
function runAdaptive(i,read,stats,prior,noise,seed,t=null){
 const context=noise<1.5?'low':noise<4?'medium':'high'
 const pick=choosePlan(stats,context,prior),trace=[]
 // A disagreement branch can change both the search algorithm and the precision.
 if(!t&&designArms.includes(pick.policy)){
  const packet=planSequential10(i,read,Object.keys(ports),prior,seed,{fixed:pick.policy==='fixed24'})
  recordPolicy10(stats,context,pick.policy,packet.policy,packet.utility)
  return {...packet,context,pick}
 }
 const leaf=p=>['partition',p]
 t=t||((pick.policy==='plan'||pick.policy==='horizon')?
  ['ifGap',.5*noise,leaf(pick.policy),leaf(pick.options.find(o=>o.policy!==pick.policy&&arms.includes(o.policy)).policy)]:leaf(pick.policy))
 check(validatePlan(t)<=44,'工作流成本超限')
 let node=t,fee=0
 while(node[0]==='ifGap'){
  const observed=read(operationsFor(i,0,24,1,.0001),61),gap=ambiguity(observed).gap
  fee+=observed.cost;trace.push({gap,threshold:node[1],observed})
  node=node[gap>node[1]?2:3]
 }
 const candidates=node[1]==='operator'?prior.filter(p=>p.context===context&&p.operator):[]
 const packet=synthesize(i,read,{policy:node[1],prior:candidates.length?candidates:prior,budget:40,seed})
 const r=rng(seed),hold=[],err=[],base=[]
 const parts=packet.records.filter(q=>packet.windows.some(([l,h])=>q.start===l&&q.end===h)).slice(-packet.windows.length)
 // Predict one-hour label fluxes from the frozen interval-average reconstruction.
 for(let j=0;j<8;j++){
  const h=j*3+Math.floor(3*r()),p=parts.find(v=>v.start<=h&&v.end>h)
  const v=read(operationsFor(i,h,h+1,1,.0001),701+j)
  fee+=v.cost;hold.push(v)
  v.dye.forEach((row,l)=>row.forEach((a,k)=>{
   if(l!==k){err.push(a-p.dye[l][k]/(p.end-p.start));base.push(a)}
  }))
 }
 const repeatError=rms8(err),loss=sum(err.map(Math.abs))/(sum(base)+.00001)
 const total=packet.cost+fee,utility=1-Math.min(2,loss)-.04*total/76
 recordPolicy10(stats,context,pick.policy,packet.policy,utility)

 return {...packet,total,repeatError,utility,context,pick,tree:t,trace,hold,loss}
}
function recordPolicy10(stats,context,selected,executed,utility){
 // The first posterior values the whole decision policy including its branch.
 // Keep separate action counts and utilities for evaluating the executed arm.
 const bucket=stats[context]??={},v=bucket[selected]??={n:0,reward:0}
 v.n++;v.reward+=utility
 const e=(v.actions??={})[executed]??={n:0,reward:0}
 e.n++;e.reward+=utility
}
// Context lookup only on previous measurements. Replayed cross-domain laws require a fresh closure check.
function sentinelStudy10(i,read,keys,prior,stats,noise,seed,law,cross=true){
 const context=noise<1.5?'low':noise<4?'medium':'high'
 const row=stats[context]||{}
 const score=k=>(row[k]?.reward||0)/(1+(row[k]?.n||0))
 const history=prior.filter(p=>p.context===context&&p.teaching?.length)
 const options=['fixed24','adaptive','hourly','sentinel'].map(policy=>({policy,n:row[policy]?.n||0,score:score(policy)}))
 const prefer=Math.exp(clamp(score('fixed24')-score('adaptive')+score('hourly')-score('sentinel'),-.6,.6))
 const conserved=!!(law?.passed&&Object.values(law.weights).length&&Object.values(law.weights).every(x=>Math.abs(x-1)<.06))
 const packet=planSequential10(i,read,keys,history,seed,{robust:true,conserved,prefer,cross})
 recordPolicy10(stats,context,packet.policy,packet.policy,packet.utility)
 return {...packet,context,pick:{policy:'先导观测',options}}
}
function pathStudy(lab,w,i){
 const b=lab.book,prior=b.procedures
 const id=Math.max(b.paths.at(-1)?.id||0,...prior.map(p=>p.id))+1
 const stats=structuredClone(b.strategy)
 const packet=sentinelStudy10(i,(ops,n)=>assayProgram(w,ops,n),Object.keys(ports),prior,stats,w.instrument+1,hash(w.day^i^id),b.processes.at(-1)?.law)
 const {utility,tree,repeatError,windows,policy,context,pick}=packet
 const method={id,teaching:packet.teaching,operator:packet.hold.length===8?learnOperator(packet.hold):null,design:packet.design?.windows,parent:packet.inherited||null,windows,tree,context,policy,programs:packet.records.map(v=>v.ops).concat((packet.comparison||[]).map(q=>q.coarse.ops)),utility,repeatError,day:w.day}
 lab.charge(packet.total,'methods')
 b.strategy=stats;prior.push(method)
 const result={...packet,id,day:w.day,i,parent:b.processes.at(-1)?.version}
 b.paths.push(result)
 b.notes.push({day:w.day,i,text:'示踪 #'+id+' · '+pick.policy+' → '+policy+' · '+windows.length+' 段，逐时留测相对差 '+pct(packet.loss)})
 return result
}
