'use strict'
const localKeys=['m','temp','s','g','f','n','humid','dust','hardy','organic','snow','fire','flood',...species]
const globalKeys=['tide','deer','wolf']
const binaryKeys=['fire','flood',...species]
const topics=[...globalKeys,...localKeys]
const globalTarget=k=>globalKeys.includes(k)
const controls=['m','s','g','f','n','dust']
const titleOf=k=>pretty(k)+' · 次日'+(binaryKeys.includes(k)?'概率':'数值')
function sense(w,i){
 const a=w.a,b=w.geo,h=w.sky,v=w.flags(i)
 const out={day:w.day,z:b.z[i],tide:h.tide,wind:h.wind+.3*b.wx[i],rain:h.rain*(.74+.45*a.humid[i]+.24*b.wx[i])}
 for(const k of localKeys)if(a[k])out[k]=k==='fire'?+(a[k][i]>0):a[k][i]
 for(let j=0;j<3;j++)out[species[j]]=+(!!(v&(1<<j)))
 const ns=w.near(i)
 for(const k of ['m','s','temp','g','f','fire','dust','humid','hardy'])out['nb_'+k]=mean(ns.map(j=>a[k][j]))
 return out
}
function withHistory(now,old){
 const x={...now}
 for(const k of ['m','temp','s','g','n','humid','dust','tide','rain','f','deer','wolf'])if(k in x)x['lag_'+k]=(old||now)[k]
 return x
}
function globalObs(w){
 const {day,deer,wolf,tide,m,g,f,humid,fire}=w.series.at(-1)
 return {day,deer,wolf,tide,m,g,f,humid,fire}
}
function stationIds(w,hold){
 const r=rng(hold?78119:327581),pool=w.land.filter(i=>((i%w.W)/w.W>=.76)===hold)
 const n=hold?16:44,out=[]
 for(let step=0;step<n;step++){
  const special=step<4?pool.filter(i=>w.geo.site[i]):step<10?pool.filter(i=>w.geo.seaDist[i]<.11):[]
  const pick=choice(r,special.length?special:pool)
  if(!out.includes(pick))out.push(pick)
 }
 return out
}
function observeFrame(w,ids){return {day:w.day,global:globalObs(w),local:ids.map(i=>sense(w,i))}}
function localInput(a,prev,i){return {...withHistory(a.local[i],prev.local[i]),regional:withHistory(a.global,prev.global)}}
function toRows(frames,k){
 const rows=[]
 for(let j=0;j<frames.length-1;j++){
  const a=frames[j],b=frames[j+1],prev=frames[j-1]||a
  if(globalTarget(k))rows.push({x:withHistory(a.global,prev.global),y:b.global[k]})
  else for(let i=0;i<a.local.length;i++)rows.push({x:localInput(a,prev,i),y:b.local[i][k]})
 }
 return rows
}
function detect(frames,book){
 if(frames.length<3)return []
 const latest=frames.slice(-18),rank=[]
 for(const k of topics){
  const global=globalTarget(k),rows=toRows(global?frames:latest,k),vals=rows.map(r=>r.y),{sd}=moment(vals)
  if(sd<1e-7)continue
  const delta=rows.map(r=>r.y-r.x[k]),err=moment(delta).sd
  const signals=Object.keys(rows[0].x).filter(b=>b!=='day'&&b!=='regional'&&b!==k).map(b=>[b,corr(rows.map(r=>r.x[b]),delta)]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))
  const anomaly=Math.max(...delta.map(Math.abs))/(sd+.00001)
  let period=null,power=0
  if(global&&frames.length>=18){
   for(let lag=3;lag<=Math.min(55,Math.floor(vals.length*.6));lag++){
    const v=corr(vals.slice(lag),vals.slice(0,-lag))
    if(v>power+.006){power=v;period=lag}
   }
  }
  const past=book.filter(r=>r.k===k),last=past.at(-1)
  const uncertainty=last?.test?.failed?1.35:last?.status==='支持'?.36:last?1.17:1
  const cost=global?.75:1.2
  const value=(.47+Math.min(1.3,err/sd)+.22*Math.min(4,anomaly)+Math.abs(signals[0][1])+(power>.82?1.7:0))*uncertainty/cost
  const diversity=last&&last.status==='证据不足'?.53:1
  const recency=last?clamp((frames.at(-1).day-last.end)/38,.04,1):1
  const score=diversity*value*recency/(1+past.length*.32)*(global&&frames.length<24?.27:1)
  rank.push({k,score,period,power,err,sd,anomaly,signal:signals[0],reason:(period&&power>.82?'滞后 '+period+' 天相关 '+fmt(power,2)+'。':'')+'日变化与'+pretty(signals[0][0])+'的相关系数 '+fmt(signals[0][1],2)+'，最大变幅 '+fmt(anomaly,1)+'σ。'})
 }
 return rank.sort((a,b)=>b.score-a.score)
}
function learn(frames,k,book,manual=null){
 const global=globalTarget(k),binary=binaryKeys.includes(k),prior=book.filter(e=>e.k===k)
 const source=global?frames:frames.slice(-22)
 const rows=toRows(source,k)
 if(rows.length<8)throw Error('观测记录不足，请先推进时间')
 const level=Math.min(2,prior.filter(e=>e.status!=='支持'||e.test?.failed).length)
 const refs=[]
 for(const e of book.slice().reverse()){
  if(e.status==='支持'&&!e.stale&&!e.test?.failed&&(!global||globalTarget(e.k))&&e.k!==k&&!e.deps.length&&e.model.cost<7&&!refs.some(t=>t.k===e.k)){
   refs.push({...e,global:globalTarget(e.k)})
   if(refs.length===4)break
  }
 }
 const trials=book.filter(p=>p.k===k&&p.test?.training).slice(-5)
 const interventions=trials.flatMap(p=>p.test.training)
 const models=search(rows,{level,binary,offset:global||binary?null:k,periodic:global,exclude:binary?[k,'lag_'+k]:[],refs,interventions,maxTerms:level+3})
 const ablated=!manual&&refIds(models[0]).length?search(rows,{level,binary,offset:global||binary?null:k,periodic:global,exclude:binary?[k,'lag_'+k]:[],interventions,maxTerms:level+3})[0]:null
 if(manual){
  const model={terms:[manual.factor],beta:[manual.slope],c:manual.intercept,binary,cost:2,weight:null}
  model.err=mean(losses(model,rows.slice(Math.floor(rows.length*.76))));models.unshift(model)
 }
 return {k,models,ablated,used:interventions.length,n:rows.length,level,first:source[0].day,day:source.at(-1).day}
}
function proposal(h,frame,prev,ids,history){
 const {k,models}=h
 if(globalTarget(k))return null
 let best=null
 for(let j=0;j<ids.length;j++){
  const x=localInput(frame,prev,j)
  const base=models.map(m=>predict(m,x))
  for(const key of controls)for(const value of [.06,.45,.94]){
   if(Math.abs(x[key]-value)<.15||key===k)continue
   const modified={...x,[key]:value},effects=models.map((m,i)=>predict(m,modified)-base[i])
   const disagree=moment(effects).sd
   const count=history.filter(v=>v.key===key&&v.i===ids[j]).length
   const score=(disagree+.13*Math.abs(effects[0])+.00001*Math.abs(x[key]-value))/(1+count)
   if(!best||score>best.score)best={i:ids[j],key,value,before:x[key],score,disagree,forecast:effects[0],alternatives:effects}
  }
 }
 return best
}
class Branches{
 constructor(w,i,k){
  this.a=w.clone();this.b=w.clone();this.i=i;this.k=k;this.start=w.day;this.history=[];this.edits=[]
 }
 intervene(key,value,r){
  if(this.history.length)throw Error('实验已经开始')
  if(this.edits.length>=4)throw Error('每次分叉最多四项干预')
  this.b.intervene(this.i,key,value,r);this.b.record()
  this.edits.push({key,value,r})
 }
 read(){
  const get=w=>globalTarget(this.k)?globalObs(w)[this.k]:sense(w,this.i)[this.k]
  const a=get(this.a),b=get(this.b);return {day:this.a.day,a,b,diff:b-a}
 }
 simulate(n){
  if(this.history.length+n>16)throw Error('每次实验最多 16 天')
  for(let i=0;i<n;i++){this.a.step();this.b.step();this.history.push(this.read())}
  return this.read()
 }
 receipt(){return {i:this.i,k:this.k,start:this.start,edits:this.edits,history:this.history,cost:2*this.history.length}}
}
function blankBook(){return {papers:[],trials:[],spent:0,seq:0,invalid:[],totalSteps:0,notes:[]}}
const cloneData=x=>JSON.parse(JSON.stringify(x))
const toolSchema={
 observe_region:['i','radius'],observe_history:['days'],detect_anomalies:[],fit_model:['k'],register_hypothesis:['k','factor','slope','intercept'],
 predict:['id','i'],create_experiment:['i','k'],intervene:['key','value','radius'],simulate:['days'],measure:[],search_knowledge:[],plan_research:['k'],evaluate_hypothesis:['id']
}
function check(ok,msg='参数不在允许范围'){if(!ok)throw Error(msg)}
const inRange=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi
function applyBook(book,e){
 book.papers.push(e)
 for(const old of book.papers.slice(-50)){
  if(old.k===e.k&&old.status==='支持'&&!old.stale&&old.id!==e.id&&e.previous?.id===old.id&&e.previous.skill<-.15){
   old.stale=true
   for(const v of book.papers)if(v.deps.includes(old.id))v.stale=true
  }
 }
 if(e.status!=='支持'){
  for(const old of book.papers)if(old.k===e.k&&old.id!==e.id&&old.status==='支持'&&formula(old.model)===formula(e.model)){
   old.stale=true
   for(const v of book.papers)if(v.deps.includes(old.id))v.stale=true
  }
 }
 if(e.status==='失配')book.invalid.push({id:e.id,k:e.k,day:e.end,error:e.example})
 if(book.invalid.length>100)book.invalid.shift()
}
// The policy receives this fixed message protocol. No callbacks into the simulator.
class SymbolicScientist{
 plan(call){
  const shortlist=call('detect_anomalies',{})
  if(!shortlist.length)throw Error('暂无可研究的变化')
  return call('plan_research',{k:shortlist[0].k})
 }
}
class Observatory{
 #world
 #hidden
 #shadow
 #branch
 constructor(w,agent=new SymbolicScientist()){
  this.#world=w;this.agent=agent;this.ids=stationIds(w,false);this.#hidden=stationIds(w,true)
  this.frames=[observeFrame(w,this.ids)];this.#shadow=[observeFrame(w,this.#hidden)]
  this.book=blankBook();this.pending=null;this.budget=12000;this.last=null
 }
 snapshot(){
  return {frames:this.frames.slice(),shadow:this.#shadow.slice(),book:{...this.book,papers:this.book.papers.map(v=>({...v})),trials:this.book.trials.map(v=>({...v})),notes:this.book.notes.slice(),invalid:this.book.invalid.slice()},pending:structuredClone(this.pending),last:structuredClone(this.last)}
 }
 restore(buf){
  this.frames=buf.frames.slice();this.#shadow=buf.shadow.slice();this.book=structuredClone(buf.book);this.pending=structuredClone(buf.pending);this.last=structuredClone(buf.last)
  this.#branch=null
 }
 resample(){
  const w=this.#world
  w.record();this.frames[this.frames.length-1]=observeFrame(w,this.ids)
  this.#shadow[this.#shadow.length-1]=observeFrame(w,this.#hidden)
  if(this.pending){this.book.notes.push({day:w.day,k:this.pending.k,reason:'主世界干预，中止本轮验证'});this.pending=null}
  this.#branch=null
 }
 charge(n){check(this.book.spent+n<=this.budget,'本次世界研究预算已用尽');this.book.spent+=n}
 call(name,args={}){
  try{
   check(Object.hasOwn(toolSchema,name),'未知工具')
   check(args&&typeof args==='object'&&!Array.isArray(args)&&Object.keys(args).every(k=>toolSchema[name].includes(k)))
   const {i,radius=0,k,days=1,id,key,value}=args,w=this.#world
   if(toolSchema[name].includes('i'))check(inRange(i,0,w.N-1)&&!w.geo.water[i]&&i%w.W<w.W*.76,'需要西部公开区的陆地坐标')
   if(toolSchema[name].includes('k'))check(topics.includes(k))
   check(inRange(radius,0,3))
   const paper=this.book.papers.find(v=>v.id===id)
   if(toolSchema[name].includes('id'))check(paper,'未知理论')
   const fee=({fit_model:5,register_hypothesis:5,plan_research:6,create_experiment:2,simulate:2*days,observe_region:1+radius*radius})[name]??1
   check(inRange(days,1,name==='observe_history'?60:16))
   const before=this.book.spent;this.charge(fee)
   let data
   switch(name){
    case 'observe_region':data=w.disk(i,radius).filter(j=>!w.geo.water[j]&&j%w.W<w.W*.76).map(j=>({i:j,x:sense(w,j)}));break
    case 'observe_history':data={ids:this.ids,frames:this.frames.slice(-days)};break
    case 'detect_anomalies':data=detect(this.frames,this.book.papers);break
    case 'search_knowledge':data=this.book.papers.slice(-18).map(({example,points,hold,...e})=>e);break
    case 'fit_model':data=learn(this.frames,k,this.book.papers);break
    case 'register_hypothesis':{
     const {factor,slope,intercept}=args
     check(Object.hasOwn(globalTarget(k)?globalObs(w):sense(w,this.ids[0]),factor)&&[slope,intercept].every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))
     data=this.register(k,{factor,slope,intercept});break
    }
    case 'plan_research':data=this.register(k);break
    case 'evaluate_hypothesis':data={metric:paper.public,status:paper.status};break
    case 'predict':{
     const frame=this.frames.at(-2),index=this.ids.indexOf(i)
     data=predict(paper.model,globalTarget(paper.k)?withHistory(globalObs(w),frame?.global):{...withHistory(sense(w,i),frame?.local[index]),regional:withHistory(globalObs(w),frame?.global)});break
    }
    case 'create_experiment':this.#branch=new Branches(w,i,k);data=this.#branch.read();break
    case 'intervene':check(controls.includes(key)&&Number.isFinite(value)&&value>=0&&value<=1);check(this.#branch,'请先分叉')
     check(this.#branch.b.disk(this.#branch.i,radius).every(j=>j%w.W<w.W*.76),'超出公开区域')
     this.#branch.intervene(key,value,radius);data=this.#branch.read();break
    case 'simulate':check(this.#branch,'请先分叉');data=this.#branch.simulate(days)
     if(this.#branch.detail&&this.book.trials.includes(this.#branch.detail))Object.assign(this.#branch.detail,cloneData(this.#branch.receipt()))
     else{this.logTrial(this.#branch.receipt());this.#branch.detail=this.book.trials.at(-1)}
     break
    case 'measure':check(this.#branch,'请先分叉');data=this.#branch.read();break
   }
   return {ok:true,data:cloneData(data),cost:this.book.spent-before,remaining:this.budget-this.book.spent}
  }catch(e){return {ok:false,error:e.message,remaining:this.budget-this.book.spent}}
 }
 logTrial(t){this.book.trials.push(cloneData(t));if(this.book.trials.length>120)this.book.trials.shift()}
 dispatch(name,args){const result=this.call(name,args);if(!result.ok)throw Error(result.error);return result.data}
 plan(){return this.agent.plan(this.dispatch.bind(this))}

 register(k,manual=null){
  const w=this.#world,b=this.book
  check(!this.pending,'已有进行中的验证')
  check(this.frames.length>=10,'请先累积至少 10 天观测')
  const h=learn(this.frames,k,b.papers,manual),m=h.models[0]
  const candidate=detect(this.frames,b.papers).find(q=>q.k===k)
  const e={id:++b.seq,k,day:w.day,first:h.first,n:h.n,used:h.used,level:h.level,model:m,withoutRefs:h.ablated,models:h.models.slice(1,4),
   reason:manual?'人工登记':candidate?.reason||'手动指定课题',deps:refIds(m),
   scope:globalTarget(k)?'全域序列':'西部站点',status:'前瞻中',steps:0,publicRows:[],holdRows:[],phase:'预测已冻结'}
  if(!globalTarget(k)&&!manual){
   const action=proposal(h,this.frames.at(-1),this.frames.at(-2),this.ids,b.trials)
   this.charge(6)
   const branch=new Branches(w,action.i,k)
   branch.intervene(action.key,action.value,0)
   const prev=this.frames.at(-2).local[this.ids.indexOf(action.i)]
   const pair=[branch.a,branch.b].map(u=>({...withHistory(sense(u,action.i),prev),regional:withHistory(globalObs(u),this.frames.at(-2).global)}))
   branch.simulate(3)
   e.test={...action,...branch.receipt()};e.test.error=Math.abs(action.forecast-e.test.history[0].diff)
   e.test.training=pair.map((x,j)=>({x,y:e.test.history[0][j?'b':'a']}))
   e.test.failed=e.test.error>Math.max(.0001,2*Math.sqrt(m.err))&&e.test.error>Math.abs(e.test.history[0].diff)*.4
   this.logTrial(e.test);this.last=e.test
  }
  if(m.period)e.future=Array.from({length:5},(_,j)=>predict(m,{day:w.day+j}))
  this.pending=e
  return {id:e.id,k,model:m,reason:e.reason,test:e.test??null}
 }
 step(){
  const w=this.#world,frames=this.frames,shadow=this.#shadow,e=this.pending
  // The predictions are computed before the state transition, including withheld stations.
  const old=e?this.book.papers.findLast(p=>p.k===e.k&&p.status==='支持'&&!p.stale):null
  const forecasts=(history,ids)=>{
   const a=history.at(-1),b=history.at(-2)||a,global=globalTarget(e.k)
   return (global?[a.global]:a.local).map((row,j)=>{
    const x=global?withHistory(row,b.global):localInput(a,b,j)
    return {p:predict(e.model,x),na:e.withoutRefs?predict(e.withoutRefs,x):null,prior:old?predict(old.model,x):null,base:x[e.k],i:global?null:ids[j],day:w.day+1}
   })
  }
  const pub=e?forecasts(frames,this.ids):[],held=e&&!globalTarget(e.k)?forecasts(shadow,this.#hidden):[]
  w.step();this.book.totalSteps++
  frames.push(observeFrame(w,this.ids));shadow.push(observeFrame(w,this.#hidden))
  if(frames.length>112){frames.shift();shadow.shift()}
  if(!e)return
  const fill=(records,frame)=>records.map((v,j)=>({...v,y:(v.i===null?frame.global:frame.local[j])[e.k]}))
  e.publicRows.push(...fill(pub,frames.at(-1)));e.holdRows.push(...fill(held,shadow.at(-1)));e.steps++
  if(e.steps===5)this.finish()
 }
 finish(){
  const e=this.pending,binary=binaryKeys.includes(e.k),b=this.book
  const old=b.papers.findLast(p=>p.k===e.k&&p.status==='支持'&&!p.stale)
  if(e.withoutRefs)e.ablation=metric(e.publicRows.map(v=>({...v,p:v.na})),binary)
  if(old)e.previous={id:old.id,...metric(e.publicRows.map(v=>({...v,p:v.prior})),binary)}
  e.public=metric(e.publicRows,binary);e.hold=metric(e.holdRows,binary);e.end=this.#world.day
  const m=e.public
  e.status=m.skill===null||binary&&m.bal===null?'证据不足':m.skill>.09&&(!binary||m.bal>=.63)?'支持':m.skill<-.04?'失配':'未解'
  e.points=e.publicRows.slice(-this.ids.length).concat(e.holdRows.slice(-this.#hidden.length))
  e.example=e.publicRows.reduce((a,v)=>Math.abs(v.p-v.y)>Math.abs(a.p-a.y)?v:a)
  e.evidence=e.publicRows.map(({day,p,y,i,na})=>[day,p,y,i,na])
  if(e.future)e.multi=Math.sqrt(mean(e.publicRows.map((v,i)=>sq(e.future[i]-v.y))))
  delete e.publicRows;delete e.holdRows;delete e.phase
  applyBook(b,e);this.pending=null
 }
}
